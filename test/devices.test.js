import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  buildDiscoveredDevices,
  createPoller,
  findFollowedStop,
  SCENE_TRIGGER_KEYS,
} from '../src/devices/index.js';
import { busStop, FEATURE, NO_DEPARTURE } from '../src/devices/busStop.js';
import { normalizeConfig } from '../src/config.js';
import { TRIGGERS } from '../src/tracker.js';
import { createTestRuntime } from './helpers.js';

const config = normalizeConfig({ stops: 'GARE2A, GARE2A:C1, LNPG1A' });

test('one device per followed stop, named after the DK’Bus catalog', async () => {
  const gladys = createFakeGladys();
  const { runtime } = createTestRuntime();
  const devices = await buildDiscoveredDevices(gladys, runtime, config);
  assert.deepEqual(
    devices.map((device) => device.name),
    [
      "DK'Bus DUNKERQUE GARE (GARE2A)",
      "DK'Bus DUNKERQUE GARE (GARE2A) - line C1",
      "DK'Bus GARE LOON PLAGE (LNPG1A)",
    ],
  );
  assert.deepEqual(
    devices.map((device) => device.external_id),
    [
      'ext:test-integration:stop:GARE2A',
      'ext:test-integration:stop:GARE2A-C1',
      'ext:test-integration:stop:LNPG1A',
    ],
    'external ids are built from the DK’Bus codes only',
  );
});

test('without the catalog, the devices are named after their codes', async () => {
  const gladys = createFakeGladys();
  const { runtime, server } = createTestRuntime();
  server.failure = new Error('network down');
  const devices = await buildDiscoveredDevices(gladys, runtime, config);
  assert.equal(devices[0].name, "DK'Bus GARE2A");
});

test('no stop configured, no device and no request', async () => {
  const gladys = createFakeGladys();
  const { runtime, server } = createTestRuntime();
  assert.deepEqual(await buildDiscoveredDevices(gladys, runtime, normalizeConfig()), []);
  assert.equal(server.requests.length, 0);
});

test('Gladys accepts the discovery payload', async () => {
  // The SDK fake checks the payload like the host API does: external_id
  // prefix, known category/type/unit, poll_frequency, feature columns.
  const gladys = createFakeGladys();
  const { runtime } = createTestRuntime();
  await gladys.publishDiscoveredDevices(await buildDiscoveredDevices(gladys, runtime, config));
  assert.equal(gladys.fake.discoveredDevices.length, 3);
});

test('every feature carries the columns Gladys needs to create it', async () => {
  // Gladys stores these columns NOT NULL: a missing one fails only when the
  // user clicks "Add" (HTTP 422 "t_device_feature.min cannot be null").
  const gladys = createFakeGladys();
  const { runtime } = createTestRuntime();
  for (const device of await buildDiscoveredDevices(gladys, runtime, config)) {
    assert.ok(DEVICE_POLL_FREQUENCIES.EVERY_MINUTES === device.poll_frequency);
    assert.equal(device.should_poll, true, 'the older cores poll only with should_poll');
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name ?? feature.external_id}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min must be a finite number`);
      assert.ok(Number.isFinite(feature.max), `${where}: max must be a finite number`);
      assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
      assert.equal(feature.read_only, true, `${where}: read_only`);
      assert.equal(feature.has_feedback, false, `${where}: has_feedback`);
    }
  }
});

test('a poll publishes the next departures of the stop', async () => {
  const gladys = createFakeGladys();
  const { runtime } = createTestRuntime();
  const entry = config.entries[0];
  await busStop.onPoll(gladys, runtime, entry, config);
  const ids = busStop.ids(gladys, entry);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.NEXT_DEPARTURE)), 3);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.NEXT_LINE)), 'C1');
  assert.equal(
    gladys.fake.lastState(ids.feature(FEATURE.NEXT_DESTINATION)),
    'C1 GRANDE-SYNTHE PUYTHOUCK',
  );
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.NEXT_TIME)), '07:03');
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.NEXT_DELAY)), 1);
  assert.equal(
    gladys.fake.lastState(ids.feature(FEATURE.FOLLOWING_DEPARTURE)),
    12,
    'the cancelled C2 is skipped',
  );
});

test('a poll restricted to one line only sees that line', async () => {
  const gladys = createFakeGladys();
  const { runtime } = createTestRuntime();
  const entry = config.entries[1];
  await busStop.onPoll(gladys, runtime, entry, config);
  const ids = busStop.ids(gladys, entry);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.FOLLOWING_DEPARTURE)), 15);
  assert.ok(gladys.fake.sceneEvents.every(({ data }) => data.line === 'C1'));
});

test('a quiet stop says so in its text features', async () => {
  const gladys = createFakeGladys();
  const { runtime } = createTestRuntime();
  const entry = config.entries[2];
  await busStop.onPoll(gladys, runtime, entry, config);
  const ids = busStop.ids(gladys, entry);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.NEXT_LINE)), NO_DEPARTURE);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.NEXT_DEPARTURE)), undefined);
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('a poll fires the scene triggers, once per journey', async () => {
  const gladys = createFakeGladys();
  const { runtime } = createTestRuntime();
  const entry = config.entries[0];
  await busStop.onPoll(gladys, runtime, entry, config);
  const fired = gladys.fake.sceneEvents.map(({ key, data }) => `${key} ${data.line}`);
  assert.deepEqual(fired, [
    `${TRIGGERS.BUS_APPROACHING} C1`,
    `${TRIGGERS.DEPARTURE_CANCELLED} C2`,
    `${TRIGGERS.DEPARTURE_DELAYED} C3`,
  ]);
  assert.equal(gladys.fake.sceneEvents[0].data.device, busStop.ids(gladys, entry).device);
  assert.equal(gladys.fake.sceneEvents[0].data.stop_name, 'GARE2A', 'catalog not loaded yet');

  await busStop.onPoll(gladys, runtime, entry, config);
  assert.equal(gladys.fake.sceneEvents.length, 3, 'the same journeys fire nothing new');
});

test('the triggers follow the configured thresholds', async () => {
  const gladys = createFakeGladys();
  const { runtime } = createTestRuntime();
  const strict = normalizeConfig({ stops: 'GARE2A', approaching_minutes: 2, delay_threshold: 10 });
  await busStop.onPoll(gladys, runtime, strict.entries[0], strict);
  assert.deepEqual(
    gladys.fake.sceneEvents.map(({ key }) => key),
    [TRIGGERS.DEPARTURE_CANCELLED],
  );
});

test('every trigger key is fired by the device', () => {
  assert.deepEqual([...SCENE_TRIGGER_KEYS].sort(), Object.values(TRIGGERS).sort());
});

test('the poller reads a stop at the refresh interval of the config', async () => {
  const gladys = createFakeGladys();
  const { runtime, server, clock } = createTestRuntime();
  const pollDevice = createPoller();
  const everyThreeMinutes = normalizeConfig({ stops: 'GARE2A', poll_frequency: 180 });
  const device = { external_id: busStop.ids(gladys, everyThreeMinutes.entries[0]).device };

  assert.equal(await pollDevice(gladys, runtime, device, everyThreeMinutes), true);
  for (let minute = 1; minute < 3; minute += 1) {
    clock.now += DEVICE_POLL_FREQUENCIES.EVERY_MINUTES;
    assert.equal(await pollDevice(gladys, runtime, device, everyThreeMinutes), false);
  }
  // Gladys' tick may land a little early: the read is still due.
  clock.now += DEVICE_POLL_FREQUENCIES.EVERY_MINUTES - 50;
  assert.equal(await pollDevice(gladys, runtime, device, everyThreeMinutes), true);
  assert.equal(server.requests.length, 2);
});

test('the poller retries a failed read at the next poll', async () => {
  const gladys = createFakeGladys();
  const { runtime, server, clock } = createTestRuntime();
  const pollDevice = createPoller();
  const device = { external_id: busStop.ids(gladys, config.entries[0]).device };
  server.failure = new Error('network down');
  await assert.rejects(pollDevice(gladys, runtime, device, config), /network down/);
  server.failure = null;
  clock.now += DEVICE_POLL_FREQUENCIES.EVERY_MINUTES;
  assert.equal(await pollDevice(gladys, runtime, device, config), true);
});

test('the poller ignores a device that is no longer followed', async () => {
  const gladys = createFakeGladys();
  const { runtime, server } = createTestRuntime();
  const pollDevice = createPoller();
  assert.equal(
    await pollDevice(gladys, runtime, { external_id: 'ext:test-integration:stop:OLD1A' }, config),
    false,
  );
  assert.equal(server.requests.length, 0);
});

test('two devices of the same stop share one read', async () => {
  const gladys = createFakeGladys();
  const { runtime, server } = createTestRuntime();
  await busStop.onPoll(gladys, runtime, config.entries[0], config);
  await busStop.onPoll(gladys, runtime, config.entries[1], config);
  assert.deepEqual(server.requests, ['GetStopMonitoring GARE2A']);
});

test('findFollowedStop routes an external_id back to its entry', () => {
  const gladys = createFakeGladys();
  for (const entry of config.entries) {
    assert.equal(findFollowedStop(gladys, config, busStop.ids(gladys, entry).device), entry);
  }
  assert.equal(findFollowedStop(gladys, config, 'does-not-exist'), undefined);
});
