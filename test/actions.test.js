import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ACTIONS } from '../src/actions.js';
import { normalizeConfig } from '../src/config.js';
import { createTestRuntime } from './helpers.js';

const gladys = createFakeGladys();
const LANGUAGES = ['de', 'en', 'es', 'fr'];

test('find_stops lists the matching stops with their codes and lines', async () => {
  const { runtime } = createTestRuntime();
  const message = await ACTIONS.find_stops(gladys, {
    fields: { query: 'Dunkerque gare' },
    runtime,
  });
  assert.deepEqual(Object.keys(message).sort(), LANGUAGES);
  assert.match(message.fr, /GARE2A: DUNKERQUE GARE \[C1, C2, C3, C4\]/);
  assert.match(message.fr, /GARE2R/);
  assert.doesNotMatch(message.fr, /LNPG1A/);
});

test('find_stops says when nothing matches, or the query is too short', async () => {
  const { runtime, server } = createTestRuntime();
  const none = await ACTIONS.find_stops(gladys, { fields: { query: 'Lille' }, runtime });
  assert.match(none.en, /No DK'Bus stop matches "Lille"/);
  const short = await ACTIONS.find_stops(gladys, { fields: { query: 'g' }, runtime });
  assert.match(short.en, /at least 2 letters/);
  assert.equal(server.requests.length, 1, 'a short query costs no request');
});

test('test_connection checks the server and every followed stop', async () => {
  const { runtime, server } = createTestRuntime();
  const config = normalizeConfig({ stops: 'GARE2A, GARE2A:C1, ZZZ9' });
  const message = await ACTIONS.test_connection(gladys, { config, runtime });
  assert.deepEqual(Object.keys(message).sort(), LANGUAGES);
  assert.equal(
    message.en,
    "DK'Bus real-time server reachable. GARE2A: 4 departure(s) announced · GARE2A (C1): 2 departure(s) announced · ZZZ9: unknown code",
  );
  assert.ok(server.requests.includes('CheckStatus'));
});

test('test_connection reminds to fill in the stops', async () => {
  const { runtime } = createTestRuntime();
  const message = await ACTIONS.test_connection(gladys, { config: normalizeConfig(), runtime });
  assert.match(message.fr, /Aucun arrêt suivi/);
});

test('test_connection fails when the server is down, so the user sees why', async () => {
  const { runtime, server } = createTestRuntime();
  server.failure = new Error('network down');
  await assert.rejects(
    ACTIONS.test_connection(gladys, { config: normalizeConfig({ stops: 'GARE2A' }), runtime }),
    /network down/,
  );
});
