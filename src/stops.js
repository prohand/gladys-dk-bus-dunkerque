// -----------------------------------------------------------------------------
// Followed stops: the `stops` config field, and the DK'Bus stop catalog.
//
// The user lists the stop points to follow, by their DK'Bus code (e.g.
// `GARE1A`), each optionally restricted to one line (`GARE1A:C1`). A stop code
// designates ONE platform, one direction: "DUNKERQUE GARE" is `GARE1A` on one
// side of the street and `GARE1R` on the other. The `find_stops` action of the
// Configuration screen gives the codes from a stop name.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'stops' });

// DK'Bus codes are short upper-case alphanumeric strings (stops: `GARE1A`,
// lines: `C1`, `15`, `N2`); anything else is a typo.
const CODE = /^[A-Z0-9]{1,20}$/;

// The catalog changes with the timetables (a few times a year): one day is plenty.
const CATALOG_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Parse the `stops` config text into `[{ stop, line, key }]`, deduplicated.
 * Entries are separated by commas, semicolons, spaces or new lines;
 * `STOP:LINE` (or `STOP/LINE`) restricts the entry to one line. `key` is the
 * platform id of the device (`GARE1A` or `GARE1A-C1`): built from the DK'Bus
 * codes only, so it never changes while the entry stays.
 */
export function parseStopEntries(text) {
  const entries = [];
  const invalid = [];
  for (const raw of String(text ?? '').split(/[\s,;]+/)) {
    if (raw === '') {
      continue;
    }
    const [stop, line, ...rest] = raw.toUpperCase().split(/[:/]/);
    if (rest.length > 0 || !CODE.test(stop) || (line !== undefined && !CODE.test(line))) {
      invalid.push(raw);
      continue;
    }
    const key = line ? `${stop}-${line}` : stop;
    if (!entries.some((entry) => entry.key === key)) {
      entries.push({ stop, line: line ?? null, key });
    }
  }
  if (invalid.length > 0) {
    logger.warn(`Ignored invalid stop entries: ${invalid.join(', ')}`);
  }
  return entries;
}

/** Normalize a name for a forgiving search: no accents, no case, no punctuation. */
export function normalizeName(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

/**
 * Stop catalog (StopPointsDiscovery), fetched on demand and kept one day. A
 * failed fetch is not fatal: names fall back to the codes.
 */
export function createStopCatalog(siri, { now = () => Date.now() } = {}) {
  let stops = null;
  let fetchedAt = 0;
  let pending = null;

  async function load() {
    if (stops && now() - fetchedAt < CATALOG_TTL_MS) {
      return stops;
    }
    pending ??= siri
      .stopPoints()
      .then((list) => {
        stops = list;
        fetchedAt = now();
        return list;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  }

  return {
    load,

    /** Name of a stop code, or null when unknown / the catalog is unavailable. */
    nameOf(stopRef) {
      return stops?.find((stop) => stop.ref === stopRef)?.name ?? null;
    },

    /** Stops whose name or code contains the query, best matches first. */
    async search(query, limit = 12) {
      const needle = normalizeName(query);
      if (needle === '') {
        return [];
      }
      const list = await load();
      return list
        .filter((stop) => normalizeName(stop.name).includes(needle) || stop.ref.includes(needle))
        .sort((a, b) => {
          const aStarts = normalizeName(a.name).startsWith(needle) ? 0 : 1;
          const bStarts = normalizeName(b.name).startsWith(needle) ? 0 : 1;
          return (
            aStarts - bStarts ||
            (a.name ?? '').localeCompare(b.name ?? '') ||
            a.ref.localeCompare(b.ref)
          );
        })
        .slice(0, limit);
    },
  };
}
