// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`).
//
// `get_next_departure`: read a followed stop LIVE and return the next
// departure a traveller can still catch, as scene outputs — "at 7:40, tell me
// when the next C1 leaves", "if the bus is late, send a message".
//
// The rules that matter:
//   - `fields` arrive RESOLVED (scene variables substituted, defaults applied);
//     the `device` field is the chosen device external_id;
//   - resolve the declared `outputs` (scalars only); throwing fails this action
//     only. "No departure" is not a failure: `found: false` lets the scene
//     author gate the following actions;
//   - never fire a scene event from an action (a scene bound to that event
//     would loop through the integration): this action publishes nothing.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { catchableDepartures, describeDeparture } from './departures.js';
import { findFollowedStop } from './devices/index.js';

const logger = createLogger({ name: 'scenes' });

const NOT_FOUND = {
  found: false,
  line: '',
  destination: '',
  minutes: -1,
  expected_time: '',
  delay_minutes: 0,
};

export const SCENE_ACTIONS = {
  async get_next_departure(gladys, { fields, config, runtime }) {
    logger.info(`Scene action get_next_departure <- ${fields.device}`);
    const entry = findFollowedStop(gladys, config, fields.device);
    if (!entry) {
      throw new Error(`${fields.device} is not a followed DK'Bus stop`);
    }
    // The line of the device wins; else the optional line field of the action.
    const typedLine = String(fields.line ?? '')
      .trim()
      .toUpperCase();
    const line = entry.line ?? (typedLine === '' ? null : typedLine);
    const afterMinutes = Math.max(0, Number(fields.walking_minutes ?? 0) || 0);

    const visits = await runtime.departures.get(entry.stop, { fresh: true });
    const now = runtime.now();
    const [next] = catchableDepartures(visits, { now, line, afterMinutes });
    if (!next) {
      return { ...NOT_FOUND };
    }
    const { destination, minutes, expected_time, delay_minutes } = describeDeparture(next, now);
    return {
      found: true,
      line: next.line ?? '',
      destination,
      minutes,
      expected_time,
      delay_minutes,
    };
  },
};
