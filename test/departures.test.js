import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  catchableDepartures,
  createDepartureService,
  DEPARTURE_CACHE_MS,
  delayMinutes,
  describeDeparture,
  formatTime,
  minutesUntil,
  upcomingDepartures,
} from '../src/departures.js';
import { parseStopMonitoring } from '../src/siri.js';
import { GARE2A_VISITS, NOW, stopMonitoringXml } from './helpers.js';

const visits = parseStopMonitoring(stopMonitoringXml('GARE2A', GARE2A_VISITS));
const journeys = (list) => list.map((visit) => visit.journeyRef);

test('upcoming departures skip the departed ones, soonest first', () => {
  assert.deepEqual(journeys(upcomingDepartures(visits, { now: NOW })), [
    '1001',
    '1003',
    '1002',
    '1004',
  ]);
});

test('catchable departures also skip the cancelled ones', () => {
  assert.deepEqual(journeys(catchableDepartures(visits, { now: NOW })), ['1001', '1002', '1004']);
});

test('a line filter keeps that line only', () => {
  assert.deepEqual(journeys(upcomingDepartures(visits, { now: NOW, line: 'C1' })), [
    '1001',
    '1004',
  ]);
});

test('the walk to the stop skips the departures leaving too soon', () => {
  assert.deepEqual(journeys(catchableDepartures(visits, { now: NOW, afterMinutes: 5 })), [
    '1002',
    '1004',
  ]);
});

test('a bus announced at the stop a few seconds ago is still listed', () => {
  const justDue = NOW + 3 * 60_000 + 20_000;
  assert.equal(upcomingDepartures(visits, { now: justDue })[0].journeyRef, '1001');
  assert.notEqual(upcomingDepartures(visits, { now: justDue + 60_000 })[0].journeyRef, '1001');
});

test('minutes, delay and time are read like a departure board', () => {
  const [c1, , c3] = upcomingDepartures(visits, { now: NOW });
  assert.equal(minutesUntil(c1.expected, NOW), 3);
  assert.equal(minutesUntil(c1.expected, NOW + 10 * 60_000), 0, 'never negative');
  assert.equal(delayMinutes(c1), 1);
  assert.equal(delayMinutes(c3), 7);
  assert.equal(delayMinutes({ aimed: null, expected: c1.expected }), 0);
  assert.equal(formatTime(c3.expected), '07:12', 'Dunkerque time, whatever the container TZ');
  assert.equal(formatTime(null), '');
  assert.deepEqual(describeDeparture(c3, NOW), {
    line: 'C3',
    destination: 'C3 FORT-MARDYCK',
    minutes: 12,
    expected_time: '07:12',
    aimed_time: '07:05',
    delay_minutes: 7,
  });
});

test('the departure service caches a stop a few seconds and shares reads', async () => {
  const clock = { now: NOW };
  let reads = 0;
  const service = createDepartureService(
    {
      async stopMonitoring() {
        reads += 1;
        return visits;
      },
    },
    { now: () => clock.now },
  );
  await Promise.all([service.get('GARE2A'), service.get('GARE2A')]);
  assert.equal(reads, 1, 'concurrent reads share one request');
  clock.now += DEPARTURE_CACHE_MS - 1;
  await service.get('GARE2A');
  assert.equal(reads, 1, 'still cached');
  await service.get('GARE2A', { fresh: true });
  assert.equal(reads, 2, 'a fresh read bypasses the cache');
  clock.now += DEPARTURE_CACHE_MS;
  await service.get('GARE2A');
  assert.equal(reads, 3, 'expired');
});

test('a failed read is not cached', async () => {
  let fail = true;
  const service = createDepartureService({
    async stopMonitoring() {
      if (fail) {
        throw new Error('timeout');
      }
      return visits;
    },
  });
  await assert.rejects(service.get('GARE2A'), /timeout/);
  fail = false;
  assert.equal((await service.get('GARE2A')).length, visits.length);
});
