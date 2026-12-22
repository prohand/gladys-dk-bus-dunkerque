# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-12-13

### Added

- First version of the DK'Bus Dunkerque integration, created from the Gladys JavaScript template.
- Real-time departures from the DK'Bus open data (SIRI feed of transport.data.gouv.fr, no account needed): one device per followed stop, optionally restricted to one line, with the minutes before the next departure, its line, destination, expected time and delay, and the minutes before the following one.
- "Find a stop" and "Test the connection" buttons in the Configuration screen.
- Scene triggers "Bus approaching", "Departure delayed" and "Departure cancelled", with configurable thresholds.
- Scene action "Get the next departure" (optional line and walk to the stop).
- Dashboard widget "Next departures": departure board of a followed stop, with delays, cancellations and a refresh button.
- Manifest, messages and documentation in English, French, German and Spanish; the integration is declared cloud-only and for France.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The template's demo devices (weather station, switch, light, plug, motion sensor, camera), the Open-Meteo example and their actions, scene entries and widget.

[Unreleased]: https://github.com/prohand/gladys-dk-bus-dunkerque/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-dk-bus-dunkerque/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-dk-bus-dunkerque/releases/tag/v1.1.0
