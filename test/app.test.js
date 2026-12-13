// The whole integration driven the way Gladys drives it: the SDK's fake
// Gladys calls the registered handlers, a fake SIRI server answers.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerIntegration } from '../src/app.js';
import { createTestRuntime } from './helpers.js';

async function start(config = { stops: 'GARE2A, LNPG1A:23' }) {
  const gladys = createFakeGladys({ config });
  const { runtime, server, clock } = createTestRuntime();
  registerIntegration(gladys, runtime);
  await gladys.connect();
  return { gladys, server, clock };
}

const deviceId = 'ext:test-integration:stop:GARE2A';

test('on connection, the followed stops are published and the status is OK', async () => {
  const { gladys } = await start();
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => device.external_id),
    [deviceId, 'ext:test-integration:stop:LNPG1A-23'],
  );
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.ok(gladys.fake.widgetRefreshes.includes('next_departures'));
});

test('a poll publishes the states and fires the scene triggers', async () => {
  const { gladys } = await start();
  const [device] = gladys.fake.discoveredDevices;
  assert.deepEqual(await gladys.fake.poll(device), { success: true });
  assert.equal(gladys.fake.lastState(`${deviceId}:next-departure`), 3);
  assert.equal(gladys.fake.sceneEvents.length, 3);
  assert.equal(gladys.fake.sceneEvents[0].data.stop_name, 'DUNKERQUE GARE');
});

test('a failed poll reports the server unreachable, the next success clears it', async () => {
  const { gladys, server, clock } = await start();
  const [device] = gladys.fake.discoveredDevices;
  server.failure = new Error('network down');
  assert.equal((await gladys.fake.poll(device)).success, false);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.ok(gladys.fake.connectionStatus.message.fr);
  server.failure = null;
  clock.now += 60_000;
  assert.deepEqual(await gladys.fake.poll(device), { success: true });
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('the manifest actions answer under their button', async () => {
  const { gladys } = await start();
  const found = await gladys.fake.action('find_stops', { query: 'loon' });
  assert.equal(found.success, true);
  assert.match(found.data.message.en, /LNPG1A: GARE LOON PLAGE \[23\]/);
  assert.equal((await gladys.fake.action('test_connection', {})).success, true);
});

test('the scene action and the widget are served', async () => {
  const { gladys } = await start();
  const scene = await gladys.fake.sceneAction('get_next_departure', { device: deviceId });
  assert.equal(scene.success, true);
  assert.equal(scene.data.outputs.line, 'C1');
  assert.equal(scene.data.outputs.found, true);

  const widget = await gladys.fake.widgetGet('next_departures', { settings: { stop: deviceId } });
  assert.equal(widget.success, true);
  const { content } = widget.data;
  assert.ok(content.components.some((component) => component.type === 'card-list'));
});

test('a config update publishes the new stop list', async () => {
  const { gladys } = await start();
  await gladys.fake.configUpdated({ stops: 'GARE2R' });
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => device.external_id),
    ['ext:test-integration:stop:GARE2R'],
  );
});
