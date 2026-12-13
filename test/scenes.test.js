import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { TRIGGER_DATA_KEYS } from '../src/tracker.js';
import { busStop } from '../src/devices/busStop.js';
import { normalizeConfig } from '../src/config.js';
import { createTestRuntime } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const config = normalizeConfig({ stops: 'GARE2A, GARE2A:C3, LNPG1A' });
const declarationOf = (list, key) => manifest[list].find((entry) => entry.key === key);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

const run = (fields, runtime) =>
  SCENE_ACTIONS.get_next_departure(createFakeGladys(), { fields, config, runtime });
const deviceOf = (index) => busStop.ids(createFakeGladys(), config.entries[index]).device;

test('every trigger carries exactly the keys its declaration keeps', () => {
  // The core keeps the `fields` keys (filters) and the `variables` keys
  // (exposed to the scene): any other key would be silently dropped.
  for (const [key, dataKeys] of Object.entries(TRIGGER_DATA_KEYS)) {
    const trigger = declarationOf('scene_triggers', key);
    assert.ok(trigger, `trigger "${key}" is declared`);
    assert.deepEqual(
      [...dataKeys].sort(),
      [...keysOf(trigger.fields), ...keysOf(trigger.variables)].sort(),
      `trigger "${key}"`,
    );
  }
});

test('the fired events only carry primitives, the device being an external id', async () => {
  const gladys = createFakeGladys();
  const { runtime } = createTestRuntime();
  await busStop.onPoll(gladys, runtime, config.entries[0], config);
  assert.ok(gladys.fake.sceneEvents.length > 0);
  for (const { data } of gladys.fake.sceneEvents) {
    for (const [key, value] of Object.entries(data)) {
      assert.ok(value === null || typeof value !== 'object', `data.${key} must be a primitive`);
    }
    assert.equal(data.device, deviceOf(0));
  }
});

test('get_next_departure returns the next catchable departure', async () => {
  const { runtime, server } = createTestRuntime();
  const outputs = await run({ device: deviceOf(0) }, runtime);
  assert.deepEqual(outputs, {
    found: true,
    line: 'C1',
    destination: 'C1 GRANDE-SYNTHE PUYTHOUCK',
    minutes: 3,
    expected_time: '07:03',
    delay_minutes: 1,
  });
  const declared = keysOf(declarationOf('scene_actions', 'get_next_departure').outputs);
  assert.deepEqual(Object.keys(outputs).sort(), [...declared].sort());
  assert.deepEqual(server.requests, ['GetStopMonitoring GARE2A'], 'a live read');
});

test('get_next_departure honours the walk and the line', async () => {
  const { runtime } = createTestRuntime();
  const walking = await run({ device: deviceOf(0), walking_minutes: 5 }, runtime);
  assert.equal(walking.line, 'C3');
  const c1 = await run({ device: deviceOf(0), line: ' c1 ', walking_minutes: 5 }, runtime);
  assert.equal(c1.expected_time, '07:15');
  const deviceLine = await run({ device: deviceOf(1), line: 'C1' }, runtime);
  assert.equal(deviceLine.line, 'C3', 'the line of the device wins');
});

test('get_next_departure reports a quiet stop through its outputs', async () => {
  const { runtime } = createTestRuntime();
  const outputs = await run({ device: deviceOf(2) }, runtime);
  assert.equal(outputs.found, false);
  assert.equal(outputs.minutes, -1);
});

test('get_next_departure fails on a device that is no longer followed', async () => {
  const { runtime } = createTestRuntime();
  await assert.rejects(
    run({ device: 'ext:test-integration:stop:OLD1A' }, runtime),
    /not a followed/,
  );
});

test('get_next_departure fires no scene event', async () => {
  const gladys = createFakeGladys();
  const { runtime } = createTestRuntime();
  await SCENE_ACTIONS.get_next_departure(gladys, {
    fields: { device: deviceOf(0) },
    config,
    runtime,
  });
  assert.equal(gladys.fake.sceneEvents.length, 0);
});
