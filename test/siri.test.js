import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStopMonitoringRequest,
  createSiriClient,
  decodeXml,
  parseStopMonitoring,
  parseStopPointsDiscovery,
  REQUESTOR_REF,
  SIRI_ENDPOINT,
  xmlText,
} from '../src/siri.js';
import { FAULT_XML, GARE2A_VISITS, STOPS, stopMonitoringXml, stopPointsXml } from './helpers.js';

test('parseStopMonitoring reads every visit of the answer', () => {
  const visits = parseStopMonitoring(stopMonitoringXml('GARE2A', GARE2A_VISITS));
  assert.equal(visits.length, GARE2A_VISITS.length);
  const [, c1] = visits;
  assert.equal(c1.journeyRef, '1001');
  assert.equal(c1.stopRef, 'GARE2A');
  assert.equal(c1.stopName, 'DUNKERQUE GARE');
  assert.equal(c1.line, 'C1');
  assert.equal(c1.destination, 'C1 GRANDE-SYNTHE PUYTHOUCK');
  assert.equal(c1.aimed.toISOString(), '2026-12-14T06:02:00.000Z');
  assert.equal(c1.expected.toISOString(), '2026-12-14T06:03:00.000Z');
  assert.equal(c1.cancelled, false);
  assert.equal(visits[0].departureStatus, 'departed');
  assert.equal(visits[3].cancelled, true);
});

test('parseStopMonitoring returns no visit for a quiet stop', () => {
  assert.deepEqual(parseStopMonitoring(stopMonitoringXml('GARE2A', [])), []);
});

test('a SOAP fault or a refused request throws', () => {
  assert.throws(() => parseStopMonitoring(FAULT_XML), /Unknown requestor/);
  const refused =
    '<Answer><siri:Status>false</siri:Status><siri:ErrorCondition><siri:ErrorText>Unknown stop</siri:ErrorText></siri:ErrorCondition></Answer>';
  assert.throws(() => parseStopMonitoring(refused), /Unknown stop/);
});

test('parseStopPointsDiscovery reads the codes, names and lines', () => {
  const stops = parseStopPointsDiscovery(stopPointsXml(STOPS));
  assert.deepEqual(stops, STOPS);
});

test('XML entities are decoded', () => {
  assert.equal(decodeXml('A &amp; B &lt;C&gt; &#233;&#x E9;'), 'A & B <C> é&#x E9;');
  assert.equal(
    xmlText('<siri:StopName>L&apos;ESPLANADE</siri:StopName>', 'StopName'),
    "L'ESPLANADE",
  );
  assert.equal(xmlText('<a/>', 'StopName'), null);
});

test('the StopMonitoring request carries the open-data key and escapes the stop', () => {
  const xml = buildStopMonitoringRequest('A<B', { now: new Date(0), messageId: 'm1' });
  assert.match(xml, new RegExp(`<siri:RequestorRef>${REQUESTOR_REF}</siri:RequestorRef>`));
  assert.match(xml, /<siri:MonitoringRef>A&lt;B<\/siri:MonitoringRef>/);
  assert.match(xml, /<sw:GetStopMonitoring>/);
});

test('the client posts to the DK’Bus endpoint and reports HTTP errors', async () => {
  const calls = [];
  const client = createSiriClient({
    fetch: async (url, options) => {
      calls.push({ url, options });
      return { ok: false, status: 503, text: async () => '' };
    },
  });
  await assert.rejects(client.stopMonitoring('GARE2A'), /HTTP 503/);
  assert.equal(calls[0].url, SIRI_ENDPOINT);
  assert.equal(calls[0].options.method, 'POST');
  assert.match(calls[0].options.headers['Content-Type'], /text\/xml/);
});

test('the client parses the answers', async () => {
  const client = createSiriClient({
    fetch: async (url, { body }) => ({
      ok: true,
      status: 200,
      text: async () =>
        body.includes('StopPointsDiscovery')
          ? stopPointsXml(STOPS)
          : stopMonitoringXml('GARE2A', GARE2A_VISITS),
    }),
  });
  assert.equal((await client.stopPoints()).length, STOPS.length);
  assert.equal((await client.stopMonitoring('GARE2A')).length, GARE2A_VISITS.length);
});
