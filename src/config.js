// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it for you
// (`gladys.getConfig()`) and notifies you of every change through
// `gladys.onConfigUpdated()`.
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined`.
// -----------------------------------------------------------------------------

import { parseStopEntries } from './stops.js';

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  // Followed stop codes, e.g. "GARE1A, 110R1A:C1" (no default: the user's own).
  stops: '',
  // `bus_approaching` fires when a bus is due within this many minutes.
  approaching_minutes: 5,
  // `departure_delayed` fires when a departure is late by at least this many minutes.
  delay_threshold: 5,
  // Seconds between two reads of a stop. Gladys polls at most once a minute:
  // slower intervals are applied by skipping polls (see createPoller in
  // src/devices/index.js).
  poll_frequency: 60,
};

function boundedNumber(value, fallback, min, max) {
  const number = Number(value ?? fallback);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, number));
}

/**
 * Merge the user config with the defaults, and parse the followed stops.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const stops = typeof raw.stops === 'string' ? raw.stops : DEFAULT_CONFIG.stops;
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    stops,
    // Force the types (a form may send strings) and the manifest bounds.
    approaching_minutes: boundedNumber(
      raw.approaching_minutes,
      DEFAULT_CONFIG.approaching_minutes,
      1,
      30,
    ),
    delay_threshold: boundedNumber(raw.delay_threshold, DEFAULT_CONFIG.delay_threshold, 1, 60),
    poll_frequency: boundedNumber(raw.poll_frequency, DEFAULT_CONFIG.poll_frequency, 60, 3600),
    // `[{ stop, line, key }]`, parsed once per configuration.
    entries: parseStopEntries(stops),
  };
}
