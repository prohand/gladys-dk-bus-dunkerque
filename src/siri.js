// -----------------------------------------------------------------------------
// DK'Bus real-time client: SIRI 2.0 (French profile) over SOAP.
//
// DK'Bus publishes its real-time data in open data through the French national
// access point (transport.data.gouv.fr, resource "Données temps réel SIRI"),
// served by enRoute's Ara server. The access key (RequestorRef) is the public
// `open-data` one: no account, nothing secret. Only the SOAP flavour accepts
// it (SIRI Lite answers 401), hence the small XML envelopes below.
//
// Services used:
//   - GetStopMonitoring   : the next visits at one stop point (the core data);
//   - StopPointsDiscovery : every stop point with its name and lines (search);
//   - CheckStatus         : is the server up (connection test).
//
// The answers are parsed with a few namespace-agnostic regular expressions: the
// documents are flat and machine-generated, and the integration keeps the SDK
// as its only runtime dependency.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto';
import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'siri' });

export const SIRI_ENDPOINT = 'https://ara-api.enroute.mobi/dkbus/siri';
export const REQUESTOR_REF = 'open-data';
const SIRI_VERSION = '2.0:FR-IDF-2.4';
const REQUEST_TIMEOUT_MS = 15_000;

// --- XML helpers ---------------------------------------------------------------

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeXml(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const code =
        entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[entity.toLowerCase()] ?? match;
  });
}

export function escapeXml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Inner XML of every `<prefix:tag ...>...</prefix:tag>` element, whatever the
// namespace prefix. The SIRI elements we read never nest inside themselves.
export function xmlBlocks(xml, tag) {
  const re = new RegExp(
    `<(?:[\\w-]+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`,
    'g',
  );
  return [...xml.matchAll(re)].map((match) => match[1]);
}

// Trimmed, decoded text of the first `tag` element, or null.
export function xmlText(xml, tag) {
  const [block] = xmlBlocks(xml, tag);
  if (block === undefined) {
    return null;
  }
  const text = decodeXml(block.replace(/<[^>]*>/g, '')).trim();
  return text === '' ? null : text;
}

// --- Requests ------------------------------------------------------------------

function envelope(body) {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<S:Envelope xmlns:S="http://schemas.xmlsoap.org/soap/envelope/" ' +
    'xmlns:sw="http://wsdl.siri.org.uk" xmlns:siri="http://www.siri.org.uk/siri">' +
    `<S:Body>${body}</S:Body></S:Envelope>`
  );
}

function requestHeader(now, messageId) {
  return (
    `<siri:RequestTimestamp>${now.toISOString()}</siri:RequestTimestamp>` +
    `<siri:RequestorRef>${REQUESTOR_REF}</siri:RequestorRef>` +
    `<siri:MessageIdentifier>${messageId}</siri:MessageIdentifier>`
  );
}

export function buildCheckStatusRequest({ now = new Date(), messageId = randomUUID() } = {}) {
  return envelope(
    `<sw:CheckStatus><Request>${requestHeader(now, messageId)}</Request>` +
      '<RequestExtension/></sw:CheckStatus>',
  );
}

export function buildStopPointsDiscoveryRequest({
  now = new Date(),
  messageId = randomUUID(),
} = {}) {
  return envelope(
    `<sw:StopPointsDiscovery><Request>${requestHeader(now, messageId)}</Request>` +
      '<RequestExtension/></sw:StopPointsDiscovery>',
  );
}

export function buildStopMonitoringRequest(
  stopRef,
  { now = new Date(), messageId = randomUUID(), maximumStopVisits = 10 } = {},
) {
  return envelope(
    '<sw:GetStopMonitoring>' +
      `<ServiceRequestInfo>${requestHeader(now, messageId)}</ServiceRequestInfo>` +
      `<Request version="${SIRI_VERSION}">` +
      `<siri:RequestTimestamp>${now.toISOString()}</siri:RequestTimestamp>` +
      `<siri:MessageIdentifier>${messageId}</siri:MessageIdentifier>` +
      `<siri:MonitoringRef>${escapeXml(stopRef)}</siri:MonitoringRef>` +
      `<siri:MaximumStopVisits>${maximumStopVisits}</siri:MaximumStopVisits>` +
      '</Request><RequestExtension/></sw:GetStopMonitoring>',
  );
}

// --- Responses -----------------------------------------------------------------

/**
 * Throw when the document is a SOAP fault or a SIRI answer with
 * `Status=false` (unknown stop, refused requestor...).
 */
export function assertSiriSuccess(xml) {
  const fault = xmlText(xml, 'faultstring');
  if (fault) {
    throw new Error(`DK'Bus SIRI fault: ${fault}`);
  }
  const status = xmlText(xml, 'Status');
  if (status === 'false') {
    const reason =
      xmlText(xml, 'ErrorText') ?? xmlText(xml, 'Description') ?? 'request refused by the server';
    throw new Error(`DK'Bus SIRI error: ${reason}`);
  }
}

function parseDate(text) {
  if (!text) {
    return null;
  }
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Turn a GetStopMonitoring answer into a list of visits, in the server order.
 * Times are Date objects (null when absent).
 */
export function parseStopMonitoring(xml) {
  assertSiriSuccess(xml);
  return xmlBlocks(xml, 'MonitoredStopVisit').map((visit) => {
    const call = xmlBlocks(visit, 'MonitoredCall')[0] ?? visit;
    const departureStatus = xmlText(call, 'DepartureStatus');
    const arrivalStatus = xmlText(call, 'ArrivalStatus');
    const line = xmlText(visit, 'LineRef');
    const aimed = parseDate(
      xmlText(call, 'AimedDepartureTime') ?? xmlText(call, 'AimedArrivalTime'),
    );
    const expected =
      parseDate(xmlText(call, 'ExpectedDepartureTime') ?? xmlText(call, 'ExpectedArrivalTime')) ??
      aimed;
    return {
      journeyRef:
        xmlText(visit, 'DatedVehicleJourneyRef') ??
        xmlText(visit, 'ItemIdentifier') ??
        `${line}|${aimed?.toISOString() ?? ''}`,
      stopRef: xmlText(visit, 'MonitoringRef') ?? xmlText(call, 'StopPointRef'),
      stopName: xmlText(call, 'StopPointName'),
      line,
      lineName: xmlText(visit, 'PublishedLineName'),
      destination: xmlText(visit, 'DestinationName') ?? xmlText(call, 'DestinationDisplay'),
      aimed,
      expected,
      departureStatus,
      vehicleAtStop: xmlText(call, 'VehicleAtStop') === 'true',
      cancelled:
        departureStatus === 'cancelled' ||
        arrivalStatus === 'cancelled' ||
        xmlText(visit, 'Cancellation') === 'true',
    };
  });
}

/** Turn a StopPointsDiscovery answer into `[{ ref, name, lines }]`. */
export function parseStopPointsDiscovery(xml) {
  assertSiriSuccess(xml);
  return xmlBlocks(xml, 'AnnotatedStopPointRef')
    .map((stop) => ({
      ref: xmlText(stop, 'StopPointRef'),
      name: xmlText(stop, 'StopName'),
      lines: xmlBlocks(stop, 'LineRef')
        .map((line) => decodeXml(line).trim())
        .filter(Boolean),
    }))
    .filter((stop) => stop.ref);
}

// --- Client --------------------------------------------------------------------

/**
 * SIRI client. `fetch` is looked up at call time by default, so the tests can
 * mock `globalThis.fetch` or pass their own implementation.
 */
export function createSiriClient({ endpoint = SIRI_ENDPOINT, fetch: fetchImpl } = {}) {
  async function post(body) {
    const doFetch = fetchImpl ?? globalThis.fetch;
    const response = await doFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/xml; charset=utf-8' },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`DK'Bus SIRI server answered HTTP ${response.status}`);
    }
    return response.text();
  }

  return {
    async checkStatus() {
      const xml = await post(buildCheckStatusRequest());
      assertSiriSuccess(xml);
      return true;
    },

    async stopPoints() {
      logger.debug('StopPointsDiscovery');
      return parseStopPointsDiscovery(await post(buildStopPointsDiscoveryRequest()));
    },

    async stopMonitoring(stopRef) {
      logger.debug(`GetStopMonitoring ${stopRef}`);
      return parseStopMonitoring(await post(buildStopMonitoringRequest(stopRef)));
    },
  };
}
