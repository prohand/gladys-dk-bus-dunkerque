import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStopCatalog, normalizeName, parseStopEntries } from '../src/stops.js';
import { createSiriClient } from '../src/siri.js';
import { createFakeSiri } from './helpers.js';

test('parseStopEntries reads codes, optional lines and separators', () => {
  assert.deepEqual(parseStopEntries('gare2a, 110R1A:c1;PLAC1A/C2\nLNPG1A'), [
    { stop: 'GARE2A', line: null, key: 'GARE2A' },
    { stop: '110R1A', line: 'C1', key: '110R1A-C1' },
    { stop: 'PLAC1A', line: 'C2', key: 'PLAC1A-C2' },
    { stop: 'LNPG1A', line: null, key: 'LNPG1A' },
  ]);
});

test('parseStopEntries drops duplicates and invalid entries', () => {
  assert.deepEqual(parseStopEntries('GARE2A gare2a GARE2A:C1:X GARE-2A :C1 GARE2A:'), [
    { stop: 'GARE2A', line: null, key: 'GARE2A' },
  ]);
  assert.deepEqual(parseStopEntries(undefined), []);
  assert.deepEqual(parseStopEntries(''), []);
});

test('normalizeName ignores accents, case and punctuation', () => {
  assert.equal(normalizeName('Église  St-Éloi'), 'EGLISE ST ELOI');
});

function catalogOnFakeServer() {
  const server = createFakeSiri();
  const clock = { now: 0 };
  const siri = createSiriClient({ fetch: (...args) => server.fetch(...args) });
  return { server, clock, catalog: createStopCatalog(siri, { now: () => clock.now }) };
}

test('the catalog search matches names and codes, best matches first', async () => {
  const { catalog } = catalogOnFakeServer();
  const byName = await catalog.search('gare');
  assert.deepEqual(
    byName.map((stop) => stop.ref),
    ['LNPG1A', 'GARE2A', 'GARE2R'],
    'names starting with the query first',
  );
  assert.deepEqual(
    (await catalog.search('plac1')).map((stop) => stop.ref),
    ['PLAC1A'],
  );
  assert.deepEqual(await catalog.search('  '), []);
  assert.equal(catalog.nameOf('GARE2A'), 'DUNKERQUE GARE');
  assert.equal(catalog.nameOf('NOPE'), null);
});

test('the catalog is fetched once a day, concurrent loads sharing one request', async () => {
  const { server, clock, catalog } = catalogOnFakeServer();
  await Promise.all([catalog.load(), catalog.load()]);
  await catalog.search('gare');
  assert.equal(server.requests.length, 1);
  clock.now += 25 * 60 * 60 * 1000;
  await catalog.load();
  assert.equal(server.requests.length, 2);
});

test('a failed catalog load is retried at the next call', async () => {
  const { server, catalog } = catalogOnFakeServer();
  server.failure = new Error('network down');
  await assert.rejects(catalog.load(), /network down/);
  assert.equal(catalog.nameOf('GARE2A'), null);
  server.failure = null;
  await catalog.load();
  assert.equal(catalog.nameOf('GARE2A'), 'DUNKERQUE GARE');
});
