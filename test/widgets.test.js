import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { busStop } from '../src/devices/busStop.js';
import { NEXT_DEPARTURES_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { normalizeConfig } from '../src/config.js';
import { createTestRuntime } from './helpers.js';

const gladys = createFakeGladys();
const config = normalizeConfig({ stops: 'GARE2A, LNPG1A' });
const widget = WIDGETS[NEXT_DEPARTURES_WIDGET];
const stopDevice = (index) => busStop.ids(gladys, config.entries[index]).device;

const getContent = (settings, runtime = createTestRuntime().runtime) =>
  widget.get(gladys, { settings, language: 'fr', units: 'metric', config, runtime });

test('the departure board is rendered exactly as sent', async () => {
  const content = await getContent({ stop: stopDevice(0) });
  // [] = nothing the core would drop, truncate or trim to the content budget.
  assert.deepEqual(validateWidgetContent(content), []);
  const list = content.components.find((component) => component.type === 'card-list');
  assert.deepEqual(
    list.items.map((item) => item.title),
    [
      'C1 → C1 GRANDE-SYNTHE PUYTHOUCK',
      'C2 → C2 LEFFRINCKOUCKE',
      'C3 → C3 FORT-MARDYCK',
      'C1 → C1 GRANDE-SYNTHE PUYTHOUCK',
    ],
  );
  assert.equal(list.items[0].subtitle.fr, 'dans 3 min · 07:03');
  assert.equal(list.items[1].badge.color, 'danger', 'cancelled');
  assert.equal(list.items[2].badge.text, '+7 min');
  assert.equal(list.items[2].badge.color, 'warning');
  assert.equal(list.items[3].badge.color, 'success', 'on time');
});

test('the live tile references a feature the integration publishes', async () => {
  const { runtime } = createTestRuntime();
  const featureIds = new Set(
    (await buildDiscoveredDevices(gladys, runtime, config)).flatMap((device) =>
      device.features.map((feature) => feature.external_id),
    ),
  );
  const content = await getContent({ stop: stopDevice(0) }, runtime);
  const liveTiles = content.components.filter((c) => c.device_feature);
  assert.equal(liveTiles.length, 1);
  assert.ok(featureIds.has(liveTiles[0].device_feature));
});

test('a quiet stop, an unset stop and an unreachable server are valid contents', async () => {
  const quiet = await getContent({ stop: stopDevice(1) });
  assert.deepEqual(validateWidgetContent(quiet), []);
  assert.match(quiet.components.find((c) => c.variant === 'body').text.en, /No departure/);

  const unset = await getContent({});
  assert.deepEqual(validateWidgetContent(unset), []);
  assert.match(unset.components[0].text.en, /Choose a followed stop/);

  const { runtime, server } = createTestRuntime();
  server.failure = new Error('network down');
  const down = await getContent({ stop: stopDevice(0) }, runtime);
  assert.deepEqual(validateWidgetContent(down), []);
  assert.match(down.components.find((c) => c.variant === 'body').text.en, /unavailable/);
});

test('every texts of the board exist in the four languages', async () => {
  const content = await getContent({ stop: stopDevice(0) });
  const button = content.components.find((c) => c.type === 'button');
  assert.deepEqual(Object.keys(button.label).sort(), ['de', 'en', 'es', 'fr']);
  const list = content.components.find((c) => c.type === 'card-list');
  assert.deepEqual(Object.keys(list.items[0].subtitle).sort(), ['de', 'en', 'es', 'fr']);
});

test('the refresh button reads the stop afresh and answers a short toast', async () => {
  const { runtime, server } = createTestRuntime();
  const content = await getContent({ stop: stopDevice(0) }, runtime);
  const { action } = content.components.find((c) => c.type === 'button');
  const toast = await widget.action(gladys, {
    actionKey: action.key,
    params: action.params,
    settings: {},
    config,
    runtime,
  });
  assert.ok(toast.en.length <= 200);
  assert.deepEqual(server.requests, ['GetStopMonitoring GARE2A', 'GetStopMonitoring GARE2A']);
});

test('an unknown widget action fails, so the user sees the error', async () => {
  const { runtime } = createTestRuntime();
  await assert.rejects(
    widget.action(gladys, { actionKey: 'unknown', params: {}, settings: {}, config, runtime }),
    /Unknown widget action/,
  );
  await assert.rejects(
    widget.action(gladys, {
      actionKey: 'refresh',
      params: { device: 'x' },
      settings: {},
      config,
      runtime,
    }),
    /no longer followed/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
