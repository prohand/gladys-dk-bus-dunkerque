// Test helpers: SIRI answers shaped like the DK'Bus (Ara) server's, and a fake
// `fetch` serving them. The tests never touch the network.

import { createRuntime } from '../src/runtime.js';

// Monday 14 December 2026, 07:00 in Dunkerque (06:00 UTC).
export const NOW = Date.parse('2026-12-14T06:00:00.000Z');

const at = (hhmm) => `2026-12-14T${hhmm}:00.000+01:00`;

function envelope(body) {
  return (
    "<?xml version='1.0' encoding='utf-8'?>\n" +
    '<S:Envelope xmlns:S="http://schemas.xmlsoap.org/soap/envelope/">\n<S:Body>\n' +
    body +
    '\n</S:Body>\n</S:Envelope>'
  );
}

/**
 * A GetStopMonitoring answer. Each visit: `{ journey, line, destination,
 * aimed: 'HH:MM', expected?: 'HH:MM', departureStatus?, cancelled? }`.
 */
export function stopMonitoringXml(stop, visits) {
  const body = visits
    .map(
      (visit) => `
		<siri:MonitoredStopVisit>
			<siri:RecordedAtTime>2026-12-14T06:59:00.000+01:00</siri:RecordedAtTime>
			<siri:ItemIdentifier>item-${visit.journey}</siri:ItemIdentifier>
			<siri:MonitoringRef>${stop}</siri:MonitoringRef>
			<siri:MonitoredVehicleJourney>
				<siri:LineRef>${visit.line}</siri:LineRef>
				<siri:FramedVehicleJourneyRef>
					<siri:DataFrameRef>2026-12-14</siri:DataFrameRef>
					<siri:DatedVehicleJourneyRef>${visit.journey}</siri:DatedVehicleJourneyRef>
				</siri:FramedVehicleJourneyRef>
				<siri:PublishedLineName>LINE ${visit.line}</siri:PublishedLineName>
				<siri:DestinationName>${visit.destination}</siri:DestinationName>
				<siri:Monitored>true</siri:Monitored>
				<siri:MonitoredCall>
					<siri:StopPointRef>${stop}</siri:StopPointRef>
					<siri:StopPointName>DUNKERQUE GARE</siri:StopPointName>
					<siri:VehicleAtStop>false</siri:VehicleAtStop>
					<siri:AimedArrivalTime>${at(visit.aimed)}</siri:AimedArrivalTime>
					<siri:ExpectedArrivalTime>${at(visit.expected ?? visit.aimed)}</siri:ExpectedArrivalTime>
					<siri:ArrivalStatus>${visit.cancelled ? 'cancelled' : 'onTime'}</siri:ArrivalStatus>
					<siri:AimedDepartureTime>${at(visit.aimed)}</siri:AimedDepartureTime>
					<siri:ExpectedDepartureTime>${at(visit.expected ?? visit.aimed)}</siri:ExpectedDepartureTime>
					<siri:DepartureStatus>${visit.cancelled ? 'cancelled' : (visit.departureStatus ?? 'onTime')}</siri:DepartureStatus>
				</siri:MonitoredCall>
			</siri:MonitoredVehicleJourney>
		</siri:MonitoredStopVisit>`,
    )
    .join('');
  return envelope(`<sw:GetStopMonitoringResponse xmlns:sw="http://wsdl.siri.org.uk" xmlns:siri="http://www.siri.org.uk/siri">
	<Answer>
		<siri:StopMonitoringDelivery version="2.0:FR-IDF-2.4">
			<siri:ResponseTimestamp>2026-12-14T07:00:00.000+01:00</siri:ResponseTimestamp>
			<siri:Status>true</siri:Status>
			<siri:MonitoringRef>${stop}</siri:MonitoringRef>${body}
		</siri:StopMonitoringDelivery>
	</Answer>
	<AnswerExtension/>
</sw:GetStopMonitoringResponse>`);
}

/** A StopPointsDiscovery answer: `[{ ref, name, lines }]`. */
export function stopPointsXml(stops) {
  const body = stops
    .map(
      (stop) => `
		<siri:AnnotatedStopPointRef>
			<siri:StopPointRef>${stop.ref}</siri:StopPointRef>
			<siri:Monitored>true</siri:Monitored>
			<siri:StopName>${stop.name}</siri:StopName>
			<siri:Lines>${stop.lines.map((line) => `<siri:LineRef>${line}</siri:LineRef>`).join('')}</siri:Lines>
		</siri:AnnotatedStopPointRef>`,
    )
    .join('');
  return envelope(`<sw:StopPointsDiscoveryResponse xmlns:sw="http://wsdl.siri.org.uk" xmlns:siri="http://www.siri.org.uk/siri">
	<Answer version="2.0:FR-IDF-2.4">
		<siri:Status>true</siri:Status>${body}
	</Answer>
</sw:StopPointsDiscoveryResponse>`);
}

export const CHECK_STATUS_XML =
  envelope(`<sw:CheckStatusResponse xmlns:sw="http://wsdl.siri.org.uk" xmlns:siri="http://www.siri.org.uk/siri">
	<Answer><siri:Status>true</siri:Status></Answer>
</sw:CheckStatusResponse>`);

export const FAULT_XML = envelope(
  `<S:Fault><faultcode>S:Client</faultcode><faultstring>Unknown requestor</faultstring></S:Fault>`,
);

// The stop catalog served by the fake server (real DK'Bus codes).
export const STOPS = [
  { ref: 'GARE2A', name: 'DUNKERQUE GARE', lines: ['C1', 'C2', 'C3', 'C4'] },
  { ref: 'GARE2R', name: 'DUNKERQUE GARE', lines: ['C1', 'C2', 'C3', 'C4'] },
  { ref: '110R1A', name: '110E RI', lines: ['C1', 'C3', 'F'] },
  { ref: 'LNPG1A', name: 'GARE LOON PLAGE', lines: ['23'] },
  { ref: 'PLAC1A', name: 'PLACE JEAN BART', lines: ['C1', 'C2'] },
];

// The next departures at GARE2A, seen at 07:00.
export const GARE2A_VISITS = [
  {
    journey: '1000',
    line: 'C4',
    destination: 'C4 MALO',
    aimed: '06:58',
    expected: '06:59',
    departureStatus: 'departed',
  },
  {
    journey: '1001',
    line: 'C1',
    destination: 'C1 GRANDE-SYNTHE PUYTHOUCK',
    aimed: '07:02',
    expected: '07:03',
  },
  {
    journey: '1002',
    line: 'C3',
    destination: 'C3 FORT-MARDYCK',
    aimed: '07:05',
    expected: '07:12',
  },
  {
    journey: '1003',
    line: 'C2',
    destination: 'C2 LEFFRINCKOUCKE',
    aimed: '07:08',
    cancelled: true,
  },
  { journey: '1004', line: 'C1', destination: 'C1 GRANDE-SYNTHE PUYTHOUCK', aimed: '07:15' },
];

/**
 * A fake `fetch` answering like the DK'Bus SIRI server. `visits` maps a stop
 * code to its visits; `requests` records the SIRI operation of every call.
 */
export function createFakeSiri({ visits = { GARE2A: GARE2A_VISITS }, stops = STOPS } = {}) {
  const server = {
    visits,
    stops,
    requests: [],
    failure: null,
    async fetch(url, { body }) {
      const operation = body.match(/<sw:(\w+)>/)[1];
      const stop = body.match(/<siri:MonitoringRef>([^<]*)</)?.[1];
      server.requests.push(stop ? `${operation} ${stop}` : operation);
      if (server.failure) {
        throw server.failure;
      }
      const ok = (text) => ({ ok: true, status: 200, text: async () => text });
      if (operation === 'GetStopMonitoring') {
        return ok(stopMonitoringXml(stop, server.visits[stop] ?? []));
      }
      if (operation === 'StopPointsDiscovery') {
        return ok(stopPointsXml(server.stops));
      }
      return ok(CHECK_STATUS_XML);
    },
  };
  return server;
}

/** A runtime on the fake server, with a settable clock. */
export function createTestRuntime(options) {
  const server = createFakeSiri(options);
  const clock = { now: NOW };
  const runtime = createRuntime({
    fetch: (...args) => server.fetch(...args),
    now: () => clock.now,
  });
  return { runtime, server, clock };
}
