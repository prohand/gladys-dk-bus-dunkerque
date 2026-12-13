import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDepartureTracker, TRIGGERS } from '../src/tracker.js';
import { upcomingDepartures } from '../src/departures.js';
import { parseStopMonitoring } from '../src/siri.js';
import { GARE2A_VISITS, NOW, stopMonitoringXml } from './helpers.js';

const options = (now) => ({
  now,
  device: 'ext:test:stop:GARE2A',
  stopName: 'DUNKERQUE GARE',
  approachingMinutes: 5,
  delayThreshold: 5,
});
const departuresAt = (now, visits = GARE2A_VISITS) =>
  upcomingDepartures(parseStopMonitoring(stopMonitoringXml('GARE2A', visits)), { now });

test('each journey fires each trigger once', () => {
  const tracker = createDepartureTracker();
  const first = tracker.update(departuresAt(NOW), options(NOW));
  assert.deepEqual(
    first.map(({ key, data }) => `${key} ${data.line}`),
    [
      `${TRIGGERS.BUS_APPROACHING} C1`,
      `${TRIGGERS.DEPARTURE_CANCELLED} C2`,
      `${TRIGGERS.DEPARTURE_DELAYED} C3`,
    ],
  );
  assert.deepEqual(tracker.update(departuresAt(NOW), options(NOW)), [], 'nothing new');

  // 07:08: the C3 (expected 07:12) is now approaching too.
  const later = NOW + 8 * 60_000;
  assert.deepEqual(
    tracker
      .update(departuresAt(later), options(later))
      .map(({ key, data }) => `${key} ${data.line}`),
    [`${TRIGGERS.BUS_APPROACHING} C3`],
  );
});

test('the event data describes the departure', () => {
  const tracker = createDepartureTracker();
  const events = tracker.update(departuresAt(NOW), options(NOW));
  const delayed = events.find(({ key }) => key === TRIGGERS.DEPARTURE_DELAYED);
  assert.deepEqual(delayed.data, {
    device: 'ext:test:stop:GARE2A',
    stop_name: 'DUNKERQUE GARE',
    line: 'C3',
    destination: 'C3 FORT-MARDYCK',
    delay_minutes: 7,
    aimed_time: '07:05',
    expected_time: '07:12',
    minutes: 12,
  });
  const cancelled = events.find(({ key }) => key === TRIGGERS.DEPARTURE_CANCELLED);
  assert.deepEqual(Object.keys(cancelled.data).sort(), [
    'aimed_time',
    'destination',
    'device',
    'line',
    'stop_name',
  ]);
});

test('a journey that left the list is forgotten', () => {
  const tracker = createDepartureTracker();
  const c1 = GARE2A_VISITS.filter((visit) => visit.journey === '1001');
  assert.equal(tracker.update(departuresAt(NOW, c1), options(NOW)).length, 1);
  tracker.update([], options(NOW));
  assert.equal(
    tracker.update(departuresAt(NOW, c1), options(NOW)).length,
    1,
    'the same journey seen again fires again',
  );
});
