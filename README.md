# DK'Bus Dunkerque

Real-time next departures of the DK'Bus buses (Dunkerque, France) at your stops, in Gladys: one device per followed stop (minutes before the next bus, line, destination, delay), scene triggers (bus approaching, departure delayed or cancelled), a "next departure" scene action and a departure-board dashboard widget.

_Prochains passages en temps réel des bus DK'Bus à vos arrêts de Dunkerque, dans Gladys._

Data: the DK'Bus real-time open data (SIRI feed, public `open-data` key) published on the [French national access point](https://transport.data.gouv.fr/datasets/offre-de-transports-reseau-dk-bus-de-la-communaute-urbaine-de-dunkerque-gtfs). No account needed. Not affiliated with DK'Bus.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: first version, awaiting its first release. Follow the progress in the [issues](https://github.com/prohand/gladys-dk-bus-dunkerque/issues).

## Install

From Gladys: **Integrations** → external integrations store → **DK'Bus Dunkerque** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-dk-bus-dunkerque · Open in a codespace: https://codespaces.new/prohand/gladys-dk-bus-dunkerque

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-dk-bus-dunkerque:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
