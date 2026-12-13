// -----------------------------------------------------------------------------
// Device type: FOLLOWED STOP
//
// One device per entry of the `stops` config field: a DK'Bus stop point
// (`GARE1A`), optionally restricted to one line (`GARE1A:C1`). Read-only
// features describe the next catchable departure (minutes left, line,
// destination, time, delay) and the one after; they are refreshed by polling
// the SIRI StopMonitoring service.
//
// The poll also feeds the scene triggers (bus approaching, departure delayed,
// departure cancelled), see src/tracker.js.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { delayMinutes, formatTime, minutesUntil, upcomingDepartures } from '../departures.js';
import { TRIGGERS } from '../tracker.js';

const DEVICE_TYPE = 'stop';

const logger = createLogger({ name: DEVICE_TYPE });

// Feature keys: part of the external ids, so they are forever.
export const FEATURE = {
  NEXT_DEPARTURE: 'next-departure',
  NEXT_LINE: 'next-line',
  NEXT_DESTINATION: 'next-destination',
  NEXT_TIME: 'next-time',
  NEXT_DELAY: 'next-delay',
  FOLLOWING_DEPARTURE: 'following-departure',
};

// Shown in the text features when no departure is announced (night, end of
// service): a neutral sign, the feature names are not translated anyway.
export const NO_DEPARTURE = '-';

// An unchanged value (the same destination all day) is re-sent this often, so
// it stays recently dated in Gladys.
const HEARTBEAT_MS = 30 * 60 * 1000;

function minutesFeature(name, externalId, min, max) {
  return {
    name,
    external_id: externalId,
    category: DEVICE_FEATURE_CATEGORIES.DURATION,
    type: DEVICE_FEATURE_TYPES.DURATION.INTEGER,
    unit: DEVICE_FEATURE_UNITS.MINUTES,
    min,
    max,
    read_only: true,
    has_feedback: false,
    keep_history: false,
  };
}

function textFeature(name, externalId) {
  return {
    name,
    external_id: externalId,
    category: DEVICE_FEATURE_CATEGORIES.TEXT,
    type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
    min: 0,
    max: 0,
    read_only: true,
    has_feedback: false,
    keep_history: false,
  };
}

export const busStop = {
  key: DEVICE_TYPE,

  // Scene triggers this device fires (checked against the manifest by the tests).
  sceneTriggers: Object.values(TRIGGERS),

  /** External ids of the device of one followed entry. */
  ids(gladys, entry) {
    // `entry.key` is built from the DK'Bus codes only (`GARE1A`, `GARE1A-C1`):
    // the platform's own identifiers, stable for as long as the entry stays.
    return gladys.externalIds(DEVICE_TYPE, entry.key);
  },

  deviceName(entry, stopName) {
    const place = stopName && stopName !== entry.stop ? `${stopName} (${entry.stop})` : entry.stop;
    return entry.line ? `DK'Bus ${place} - line ${entry.line}` : `DK'Bus ${place}`;
  },

  buildDevice(gladys, entry, stopName) {
    const ids = this.ids(gladys, entry);
    return {
      name: this.deviceName(entry, stopName),
      external_id: ids.device,
      // Polled once a minute at most (the slowest pace Gladys schedules); the
      // user's own interval is applied by the poll dispatcher.
      should_poll: true,
      poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
      params: [
        { name: 'STOP_CODE', value: entry.stop },
        { name: 'LINE', value: entry.line ?? '' },
      ],
      features: [
        minutesFeature('Next departure', ids.feature(FEATURE.NEXT_DEPARTURE), 0, 1440),
        textFeature('Next line', ids.feature(FEATURE.NEXT_LINE)),
        textFeature('Next destination', ids.feature(FEATURE.NEXT_DESTINATION)),
        textFeature('Next departure time', ids.feature(FEATURE.NEXT_TIME)),
        minutesFeature('Next departure delay', ids.feature(FEATURE.NEXT_DELAY), -60, 240),
        minutesFeature('Following departure', ids.feature(FEATURE.FOLLOWING_DEPARTURE), 0, 1440),
      ],
    };
  },

  /**
   * The states of the device for a list of upcoming departures. Without a
   * departure, the numeric features keep their last value (there is no "no
   * value" state) and the text ones say so.
   */
  buildStates(gladys, entry, departures, now) {
    const ids = this.ids(gladys, entry);
    const [next, following] = departures.filter((visit) => !visit.cancelled);
    const text = (feature, value) => ({
      device_feature_external_id: ids.feature(feature),
      text: value || NO_DEPARTURE,
    });
    const number = (feature, value) => ({
      device_feature_external_id: ids.feature(feature),
      state: value,
    });
    if (!next) {
      return [
        text(FEATURE.NEXT_LINE, NO_DEPARTURE),
        text(FEATURE.NEXT_DESTINATION, NO_DEPARTURE),
        text(FEATURE.NEXT_TIME, NO_DEPARTURE),
      ];
    }
    const states = [
      number(FEATURE.NEXT_DEPARTURE, minutesUntil(next.expected, now)),
      text(FEATURE.NEXT_LINE, next.line),
      text(FEATURE.NEXT_DESTINATION, next.destination),
      text(FEATURE.NEXT_TIME, formatTime(next.expected)),
      number(FEATURE.NEXT_DELAY, delayMinutes(next)),
    ];
    if (following) {
      states.push(number(FEATURE.FOLLOWING_DEPARTURE, minutesUntil(following.expected, now)));
    }
    return states;
  },

  /** Read the stop, publish the states that changed, fire the new events. */
  async onPoll(gladys, runtime, entry, config) {
    const visits = await runtime.departures.get(entry.stop);
    const now = runtime.now();
    const departures = upcomingDepartures(visits, { now, line: entry.line });
    logger.debug(`${entry.key}: ${departures.length} upcoming departure(s)`);

    await gladys.publishChangedStates(this.buildStates(gladys, entry, departures, now), {
      heartbeat: HEARTBEAT_MS,
    });

    const events = runtime.trackerFor(entry.key).update(departures, {
      now,
      device: this.ids(gladys, entry).device,
      stopName: runtime.stopName(entry.stop),
      approachingMinutes: config.approaching_minutes,
      delayThreshold: config.delay_threshold,
    });
    for (const { key, data } of events) {
      logger.info(`${entry.key}: ${key} (line ${data.line})`);
      await gladys.publishSceneEvent(key, data);
    }
  },
};
