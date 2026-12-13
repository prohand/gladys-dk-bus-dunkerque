# DK'Bus Dunkerque

Real-time next departures of the **DK'Bus** buses (the network of the Communauté urbaine de Dunkerque, France) at your stops, in Gladys: minutes before the next bus, line, destination, delay, cancellations.

The integration reads the DK'Bus **real-time open data** (SIRI feed published on the [French national access point transport.data.gouv.fr](https://transport.data.gouv.fr/datasets/offre-de-transports-reseau-dk-bus-de-la-communaute-urbaine-de-dunkerque-gtfs)). No account, no key: Gladys only needs Internet access.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **DK'Bus Dunkerque** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration.

1. **Find the code of your stops.** Type a stop name (e.g. `Gare`) in the **Find a stop** button: the integration answers with the matching codes and their lines, for example `GARE2A: DUNKERQUE GARE [C1, C2, C3, C4]`. A stop has **one code per direction** (`GARE2A` on one side of the street, `GARE2R` on the other): pick the one of the direction you take.
2. **Stops to follow**: list the codes, separated by commas, for example `GARE2A, 110R1A`. Add `:LINE` to follow a single line at that stop: `GARE2A:C1`. Each entry becomes a device.
3. Adjust if needed:
   - **"Bus approaching" notice**: the scene trigger fires when a bus is due within this many minutes (5 by default);
   - **Delay threshold**: minimum delay, in minutes, of the "Departure delayed" trigger (5 by default);
   - **Refresh interval**: how often each stop is read, in seconds (60 by default, one minute minimum).
4. Save, then click **Test the connection**: the integration checks the real-time server and every followed stop (`unknown code` points at a typo).

## Usage

Open the **Discovery** tab: every followed stop shows up there, add it. Its features, updated at every refresh:

| Feature              | Content                                        |
| -------------------- | ---------------------------------------------- |
| Next departure       | minutes before the next departure you can take |
| Next line            | line of that departure (`C1`, `15`…)           |
| Next destination     | its destination                                |
| Next departure time  | its expected time (`07:03`), Dunkerque time    |
| Next departure delay | its delay in minutes (negative when early)     |
| Following departure  | minutes before the departure after it          |

Cancelled departures are skipped for "next departure". When no bus is announced any more (at night), the texts show `-` and the minutes keep their last value.

## Scenes and dashboards

**Scene triggers** (can be filtered by stop):

- **Bus approaching**: a bus is due at the stop within the configured number of minutes. Variables: stop name, line, destination, minutes before departure, expected time, delay.
- **Departure delayed**: a departure is late by at least the configured threshold. Variables: stop name, line, destination, delay, scheduled time, expected time, minutes before departure.
- **Departure cancelled**: an announced departure is cancelled. Variables: stop name, line, destination, scheduled time.

Each bus fires each event only once.

**Scene action** — **Get the next departure**: reads a followed stop live and returns the next departure you can still catch. Fields: the stop, a line (optional), the walk to the stop (buses leaving sooner are skipped). Outputs: `found` (departure found), line, destination, minutes, expected time, delay. Example: "at 7:30 on weekdays, if the next C1 is more than 5 minutes late, send me a message".

**Dashboard widget** — **Next departures**: choose a followed stop in its settings. It shows the minutes before the next bus (live), the list of the next departures with their delay or cancellation, and a **Refresh** button.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-dk-bus-dunkerque/issues).

This integration is neither published nor endorsed by DK'Bus or the Communauté urbaine de Dunkerque; the times come from their open data, without warranty.
