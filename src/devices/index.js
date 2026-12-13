// -----------------------------------------------------------------------------
// Device registry.
//
// The integration has one device type, the followed stop (./busStop.js): one
// device per entry of the `stops` config field. This module turns the config
// into the discovery payload and routes Gladys' polls back to the right entry.
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { busStop } from './busStop.js';

const logger = createLogger({ name: 'devices' });

export const DEVICE_BLUEPRINTS = [busStop];

// Every scene trigger key the devices fire: each one must be declared in the
// manifest `scene_triggers` field, or the core answers 404 (see the tests).
export const SCENE_TRIGGER_KEYS = DEVICE_BLUEPRINTS.flatMap((bp) => bp.sceneTriggers ?? []);

/**
 * Build the discovery payload: one device per followed stop. The stop names
 * come from the DK'Bus catalog; when it cannot be read, the devices are named
 * after their codes (the name only matters when the user adds the device).
 */
export async function buildDiscoveredDevices(gladys, runtime, config) {
  if (config.entries.length > 0) {
    try {
      await runtime.catalog.load();
    } catch (err) {
      logger.warn(`Stop catalog unavailable, devices named after their codes: ${err.message}`);
    }
  }
  return config.entries.map((entry) =>
    busStop.buildDevice(gladys, entry, runtime.catalog.nameOf(entry.stop)),
  );
}

/** The followed entry behind a device external_id, or undefined. */
export function findFollowedStop(gladys, config, externalId) {
  return config.entries.find((entry) => busStop.ids(gladys, entry).device === externalId);
}

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 120 s interval does not slip to 180 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

/**
 * Create the `onPoll` dispatcher: route the poll to the followed stop, at the
 * refresh interval the user chose (`poll_frequency` config, in seconds).
 *
 * Gladys polls the devices once a minute at most (DEVICE_POLL_FREQUENCIES),
 * read when the device is created; a slower interval of the config is applied
 * here by skipping the polls in between, so the user can change it at any
 * time without re-creating the devices.
 *
 * Resolves `true` when the stop was read, `false` when the poll was skipped
 * (not due, or a device no longer in the config). A read that throws is
 * retried at the next poll.
 */
export function createPoller() {
  const lastReads = new Map();
  return async function pollDevice(gladys, runtime, device, config) {
    const entry = findFollowedStop(gladys, config, device.external_id);
    if (!entry) {
      return false;
    }
    const now = runtime.now();
    const lastRead = lastReads.get(device.external_id);
    if (
      lastRead !== undefined &&
      now - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await busStop.onPoll(gladys, runtime, entry, config);
    lastReads.set(device.external_id, now);
    return true;
  };
}
