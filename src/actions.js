// -----------------------------------------------------------------------------
// Manifest actions: buttons of the Configuration screen (manifest `actions`).
//
//   - find_stops      : search the DK'Bus stops by name, to get their codes;
//   - test_connection : check the real-time server and the followed stops.
//
// The resolved multi-language message is shown under the button; a thrown
// error is shown too.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { upcomingDepartures } from './departures.js';
import { t, tf } from './i18n.js';

const logger = createLogger({ name: 'actions' });

// Keep the answer readable under a button.
const MAX_RESULTS = 12;
const MAX_CHECKED_STOPS = 10;

function describeStop(stop) {
  const lines = stop.lines.length > 0 ? ` [${stop.lines.join(', ')}]` : '';
  return `${stop.ref}: ${stop.name ?? '?'}${lines}`;
}

export const ACTIONS = {
  async find_stops(gladys, { fields, runtime }) {
    const query = String(fields.query ?? '').trim();
    logger.info(`Action find_stops <- "${query}"`);
    if (query.length < 2) {
      return t(
        'Type at least 2 letters of the stop name.',
        "Tapez au moins 2 lettres du nom de l'arrêt.",
        'Geben Sie mindestens 2 Buchstaben des Haltestellennamens ein.',
        'Escriba al menos 2 letras del nombre de la parada.',
      );
    }
    const stops = await runtime.catalog.search(query, MAX_RESULTS);
    if (stops.length === 0) {
      return tf(
        (lang) =>
          ({
            en: `No DK'Bus stop matches "${query}".`,
            fr: `Aucun arrêt DK'Bus ne correspond à « ${query} ».`,
            de: `Keine DK'Bus-Haltestelle passt zu „${query}“.`,
            es: `Ninguna parada de DK'Bus coincide con «${query}».`,
          })[lang],
      );
    }
    const list = stops.map(describeStop).join(' · ');
    return tf(
      (lang) =>
        ({
          en: `${stops.length} stop(s), one code per direction: ${list}`,
          fr: `${stops.length} arrêt(s), un code par sens : ${list}`,
          de: `${stops.length} Haltestelle(n), ein Code pro Richtung: ${list}`,
          es: `${stops.length} parada(s), un código por sentido: ${list}`,
        })[lang],
    );
  },

  async test_connection(gladys, { config, runtime }) {
    logger.info('Action test_connection');
    await runtime.siri.checkStatus();
    const header = t(
      "DK'Bus real-time server reachable.",
      'Serveur temps réel DK’Bus joignable.',
      'DK’Bus-Echtzeitserver erreichbar.',
      'Servidor en tiempo real de DK’Bus accesible.',
    );
    const entries = config.entries.slice(0, MAX_CHECKED_STOPS);
    if (entries.length === 0) {
      return tf(
        (lang) =>
          `${header[lang]} ${
            {
              en: 'No stop followed yet: fill in the "Stops to follow" field.',
              fr: 'Aucun arrêt suivi : remplissez le champ « Arrêts à suivre ».',
              de: 'Noch keine Haltestelle: Füllen Sie das Feld „Zu verfolgende Haltestellen“ aus.',
              es: 'Ninguna parada seguida: rellene el campo «Paradas a seguir».',
            }[lang]
          }`,
      );
    }
    // Without the catalog, a code cannot be told unknown: just read the stops.
    let catalogLoaded = true;
    try {
      await runtime.catalog.load();
    } catch (err) {
      catalogLoaded = false;
      logger.warn(`Stop catalog unavailable: ${err.message}`);
    }
    const now = runtime.now();
    const reports = [];
    for (const entry of entries) {
      const label = entry.line ? `${entry.stop} (${entry.line})` : entry.stop;
      if (catalogLoaded && runtime.catalog.nameOf(entry.stop) === null) {
        reports.push({ label, unknown: true });
        continue;
      }
      const visits = await runtime.departures.get(entry.stop, { fresh: true });
      const count = upcomingDepartures(visits, { now, line: entry.line }).length;
      reports.push({ label, count });
    }
    const words = {
      en: ['unknown code', 'departure(s) announced'],
      fr: ['code inconnu', 'passage(s) annoncé(s)'],
      de: ['unbekannter Code', 'Abfahrt(en) angekündigt'],
      es: ['código desconocido', 'salida(s) anunciada(s)'],
    };
    return tf(
      (lang) =>
        `${header[lang]} ${reports
          .map(({ label, unknown, count }) =>
            unknown ? `${label}: ${words[lang][0]}` : `${label}: ${count} ${words[lang][1]}`,
          )
          .join(' · ')}`,
    );
  },
};
