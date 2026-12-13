// -----------------------------------------------------------------------------
// Departures: what the SIRI visits mean for a traveller.
//
// One read of a stop serves every surface (devices, scene action, widget):
// the answers are cached a few seconds per stop, so a stop followed for two
// lines, plus an open dashboard, still costs one request per poll.
// -----------------------------------------------------------------------------

// The network runs on Dunkerque time, whatever the timezone of the container.
export const NETWORK_TIME_ZONE = 'Europe/Paris';

// Short enough to stay "real time", long enough to share one read between the
// devices of the same stop polled in the same minute.
export const DEPARTURE_CACHE_MS = 20_000;

// A bus announced at the stop a few seconds ago may still be boarding.
const BOARDING_GRACE_MS = 30_000;

const MINUTE_MS = 60_000;

const timeFormat = new Intl.DateTimeFormat('fr-FR', {
  timeZone: NETWORK_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** `HH:MM`, Dunkerque time. */
export function formatTime(date) {
  return date ? timeFormat.format(date) : '';
}

/** Whole minutes left before `date`, never negative (0 = due now). */
export function minutesUntil(date, now) {
  return Math.max(0, Math.floor((date.getTime() - now) / MINUTE_MS));
}

/** Delay announced by the real-time data, in minutes (negative = early). */
export function delayMinutes(visit) {
  if (!visit.aimed || !visit.expected) {
    return 0;
  }
  return Math.round((visit.expected.getTime() - visit.aimed.getTime()) / MINUTE_MS);
}

/**
 * The departures still to come, soonest first, cancelled ones included (the
 * widget shows them). `line` keeps one line only; `afterMinutes` skips those
 * leaving too soon to be caught (the walk to the stop).
 */
export function upcomingDepartures(visits, { now, line = null, afterMinutes = 0 }) {
  const earliest = afterMinutes > 0 ? now + afterMinutes * MINUTE_MS : now - BOARDING_GRACE_MS;
  return visits
    .filter((visit) => visit.expected)
    .filter((visit) => visit.departureStatus !== 'departed')
    .filter((visit) => line === null || visit.line === line)
    .filter((visit) => visit.expected.getTime() >= earliest)
    .sort((a, b) => a.expected.getTime() - b.expected.getTime());
}

/** The departures a traveller can take: upcoming and not cancelled. */
export function catchableDepartures(visits, options) {
  return upcomingDepartures(visits, options).filter((visit) => !visit.cancelled);
}

/** Flat description of a departure, for scene variables and outputs. */
export function describeDeparture(visit, now) {
  return {
    line: visit.line ?? '',
    destination: visit.destination ?? '',
    minutes: minutesUntil(visit.expected, now),
    expected_time: formatTime(visit.expected),
    aimed_time: formatTime(visit.aimed ?? visit.expected),
    delay_minutes: delayMinutes(visit),
  };
}

/**
 * Cached reader of the stop visits. `get(stop, { fresh: true })` bypasses the
 * cache (manual refresh). Concurrent reads of the same stop share one request;
 * a failed read is not cached.
 */
export function createDepartureService(siri, { now = () => Date.now() } = {}) {
  const cache = new Map();

  return {
    async get(stop, { fresh = false } = {}) {
      const cached = cache.get(stop);
      if (!fresh && cached && now() - cached.at < DEPARTURE_CACHE_MS) {
        return cached.visits;
      }
      const visits = siri.stopMonitoring(stop);
      cache.set(stop, { at: now(), visits });
      try {
        return await visits;
      } catch (err) {
        if (cache.get(stop)?.visits === visits) {
          cache.delete(stop);
        }
        throw err;
      }
    },

    clear() {
      cache.clear();
    },
  };
}
