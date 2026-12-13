// -----------------------------------------------------------------------------
// Scene triggers fired from the departures of a followed stop.
//
// A poll returns the same departures minute after minute: the tracker remembers
// which journey already fired which trigger, so every event is fired ONCE per
// journey (a transition, never a stream: the core admits 300 events/minute).
// A journey that leaves the list (departed) is forgotten, which keeps the
// memory bounded.
// -----------------------------------------------------------------------------

import { describeDeparture } from './departures.js';

// Trigger keys, as declared in the manifest `scene_triggers` field. Keys are
// forever: scenes store them.
export const TRIGGERS = {
  BUS_APPROACHING: 'bus_approaching',
  DEPARTURE_DELAYED: 'departure_delayed',
  DEPARTURE_CANCELLED: 'departure_cancelled',
};

// The `data` keys each trigger carries: `device` (the filter field) plus the
// declared `variables`. The core drops any other key; the tests check this
// list against the manifest.
export const TRIGGER_DATA_KEYS = {
  [TRIGGERS.BUS_APPROACHING]: [
    'device',
    'stop_name',
    'line',
    'destination',
    'minutes',
    'expected_time',
    'delay_minutes',
  ],
  [TRIGGERS.DEPARTURE_DELAYED]: [
    'device',
    'stop_name',
    'line',
    'destination',
    'delay_minutes',
    'aimed_time',
    'expected_time',
    'minutes',
  ],
  [TRIGGERS.DEPARTURE_CANCELLED]: ['device', 'stop_name', 'line', 'destination', 'aimed_time'],
};

function pick(source, keys) {
  return Object.fromEntries(keys.map((key) => [key, source[key]]));
}

export function createDepartureTracker() {
  const fired = {
    [TRIGGERS.BUS_APPROACHING]: new Set(),
    [TRIGGERS.DEPARTURE_DELAYED]: new Set(),
    [TRIGGERS.DEPARTURE_CANCELLED]: new Set(),
  };

  function fireOnce(events, key, journeyRef, details) {
    if (fired[key].has(journeyRef)) {
      return;
    }
    fired[key].add(journeyRef);
    events.push({ key, data: pick(details, TRIGGER_DATA_KEYS[key]) });
  }

  return {
    /**
     * Compare the upcoming departures (cancelled ones included) with what
     * already fired; resolve the new events `[{ key, data }]`.
     */
    update(departures, { now, device, stopName, approachingMinutes, delayThreshold }) {
      const events = [];
      for (const visit of departures) {
        const details = { device, stop_name: stopName, ...describeDeparture(visit, now) };
        if (visit.cancelled) {
          fireOnce(events, TRIGGERS.DEPARTURE_CANCELLED, visit.journeyRef, details);
          continue;
        }
        if (details.minutes <= approachingMinutes) {
          fireOnce(events, TRIGGERS.BUS_APPROACHING, visit.journeyRef, details);
        }
        if (details.delay_minutes >= delayThreshold) {
          fireOnce(events, TRIGGERS.DEPARTURE_DELAYED, visit.journeyRef, details);
        }
      }
      const current = new Set(departures.map((visit) => visit.journeyRef));
      for (const refs of Object.values(fired)) {
        for (const ref of refs) {
          if (!current.has(ref)) {
            refs.delete(ref);
          }
        }
      }
      return events;
    },
  };
}
