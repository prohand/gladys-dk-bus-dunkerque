import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults and no stop when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), { ...DEFAULT_CONFIG, entries: [] });
});

test('normalizeConfig parses the followed stops', () => {
  const config = normalizeConfig({ stops: 'GARE2A, 110R1A:C1' });
  assert.deepEqual(
    config.entries.map((entry) => entry.key),
    ['GARE2A', '110R1A-C1'],
  );
});

test('normalizeConfig coerces numeric strings coming from a form', () => {
  const config = normalizeConfig({
    approaching_minutes: '3',
    delay_threshold: '10',
    poll_frequency: '120',
  });
  assert.equal(config.approaching_minutes, 3);
  assert.equal(config.delay_threshold, 10);
  assert.equal(config.poll_frequency, 120);
});

test('normalizeConfig keeps the numbers within the manifest bounds', () => {
  const config = normalizeConfig({
    approaching_minutes: 0,
    delay_threshold: 999,
    poll_frequency: 'x',
  });
  assert.equal(config.approaching_minutes, 1);
  assert.equal(config.delay_threshold, 60);
  assert.equal(config.poll_frequency, DEFAULT_CONFIG.poll_frequency);
});

test('normalizeConfig ignores a stops value that is not a text', () => {
  assert.deepEqual(normalizeConfig({ stops: null }).entries, []);
});
