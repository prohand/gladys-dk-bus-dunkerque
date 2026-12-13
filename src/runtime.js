// -----------------------------------------------------------------------------
// Runtime: the services shared by every handler (SIRI client, stop catalog,
// departure cache, trigger trackers). index.js creates one; the tests create
// their own with a fake `fetch` and a fixed clock.
// -----------------------------------------------------------------------------

import { createSiriClient } from './siri.js';
import { createStopCatalog } from './stops.js';
import { createDepartureService } from './departures.js';
import { createDepartureTracker } from './tracker.js';

export function createRuntime({ fetch, now = () => Date.now() } = {}) {
  const siri = createSiriClient({ fetch });
  const trackers = new Map();
  return {
    now,
    siri,
    catalog: createStopCatalog(siri, { now }),
    departures: createDepartureService(siri, { now }),

    /** The trigger tracker of one followed stop (by device platform key). */
    trackerFor(key) {
      if (!trackers.has(key)) {
        trackers.set(key, createDepartureTracker());
      }
      return trackers.get(key);
    },

    /** Display name of a stop: catalog name, else the code. */
    stopName(stop) {
      return this.catalog.nameOf(stop) ?? stop;
    },
  };
}
