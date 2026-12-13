// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`): `next_departures`.
//
// The departure board of one followed stop, chosen in the widget settings:
// a live tile (minutes before the next bus, device-bound so it follows the
// published states), the list of the next departures with their delay or
// cancellation, and a refresh button.
//
// Each entry of WIDGETS is keyed by the widget `key` and exposes:
//   - get(gladys, { settings, language, units, config, runtime }): the content,
//     registered by index.js with `gladys.onWidgetGet(key, ...)`;
//   - action(gladys, { actionKey, params, settings, config, runtime }): a
//     tapped `button`, registered with `gladys.onWidgetAction`.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { delayMinutes, formatTime, minutesUntil, upcomingDepartures } from './departures.js';
import { busStop, FEATURE } from './devices/busStop.js';
import { findFollowedStop } from './devices/index.js';
import { t, tf } from './i18n.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const NEXT_DEPARTURES_WIDGET = 'next_departures';

// Keys of the `button` actions the content declares.
const ACTIONS = { REFRESH: 'refresh' };

// A `list` card-list shows at most 8 rows.
const MAX_ROWS = 8;

// The departures move every minute.
const TTL_SECONDS = 60;

function truncate(text, max) {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

function inMinutes(minutes) {
  if (minutes === 0) {
    return t('now', 'maintenant', 'jetzt', 'ahora');
  }
  return tf(
    (lang) =>
      ({
        en: `in ${minutes} min`,
        fr: `dans ${minutes} min`,
        de: `in ${minutes} Min.`,
        es: `en ${minutes} min`,
      })[lang],
  );
}

function badgeOf(visit) {
  if (visit.cancelled) {
    return {
      text: t('Cancelled', 'Supprimé', 'Entfällt', 'Cancelado'),
      color: WIDGET_COLORS.DANGER,
    };
  }
  const delay = delayMinutes(visit);
  if (delay >= 2) {
    return { text: `+${delay} min`, color: WIDGET_COLORS.WARNING };
  }
  if (delay <= -2) {
    return { text: `${delay} min`, color: WIDGET_COLORS.INFO };
  }
  return { text: t('On time', "À l'heure", 'Pünktlich', 'A tiempo'), color: WIDGET_COLORS.SUCCESS };
}

function departureRow(visit, now) {
  const when = inMinutes(minutesUntil(visit.expected, now));
  const time = formatTime(visit.expected);
  return {
    title: truncate(`${visit.line ?? '?'} → ${visit.destination ?? '?'}`, 60),
    subtitle: tf((lang) => `${when[lang]} · ${time}`),
    badge: badgeOf(visit),
  };
}

function message(text) {
  return { type: 'text', variant: 'body', text };
}

const CHOOSE_A_STOP = t(
  'Choose a followed stop in the widget settings.',
  'Choisissez un arrêt suivi dans les réglages du widget.',
  'Wählen Sie in den Widget-Einstellungen eine verfolgte Haltestelle.',
  'Elija una parada seguida en los ajustes del widget.',
);

export const WIDGETS = {
  [NEXT_DEPARTURES_WIDGET]: {
    async get(gladys, { settings, config, runtime }) {
      logger.debug(`onWidgetGet <- ${NEXT_DEPARTURES_WIDGET} ${settings?.stop}`);
      const entry = findFollowedStop(gladys, config, settings?.stop);
      if (!entry) {
        return { ttl_seconds: TTL_SECONDS, components: [message(CHOOSE_A_STOP)] };
      }
      const ids = busStop.ids(gladys, entry);
      const title = truncate(
        entry.line
          ? `${runtime.stopName(entry.stop)} · ${entry.line}`
          : runtime.stopName(entry.stop),
        40,
      );
      const components = [
        { type: 'text', variant: 'heading', text: title },
        // Device-bound: live, follows the published states without a re-pull.
        {
          type: 'value',
          label: t('Next bus', 'Prochain bus', 'Nächster Bus', 'Próximo bus'),
          icon: 'clock',
          device_feature: ids.feature(FEATURE.NEXT_DEPARTURE),
        },
      ];

      let departures;
      try {
        const visits = await runtime.departures.get(entry.stop);
        departures = upcomingDepartures(visits, { now: runtime.now(), line: entry.line });
      } catch (err) {
        logger.warn(`Widget read of ${entry.stop} failed: ${err.message}`);
        components.push(
          message(
            t(
              'DK’Bus real-time data is unavailable right now.',
              'Les données temps réel DK’Bus sont indisponibles pour le moment.',
              'Die DK’Bus-Echtzeitdaten sind derzeit nicht verfügbar.',
              'Los datos en tiempo real de DK’Bus no están disponibles ahora.',
            ),
          ),
        );
      }
      if (departures && departures.length === 0) {
        components.push(
          message(
            t(
              'No departure announced at this stop right now.',
              'Aucun passage annoncé à cet arrêt pour le moment.',
              'Derzeit keine Abfahrt an dieser Haltestelle angekündigt.',
              'Ninguna salida anunciada en esta parada por ahora.',
            ),
          ),
        );
      } else if (departures) {
        const now = runtime.now();
        components.push({
          type: 'card-list',
          display: 'list',
          items: departures.slice(0, MAX_ROWS).map((visit) => departureRow(visit, now)),
        });
      }
      // `params` are declared HERE and sent back as-is (never user input).
      components.push({
        type: 'button',
        label: t('Refresh', 'Actualiser', 'Aktualisieren', 'Actualizar'),
        icon: 'refresh-cw',
        style: 'secondary',
        action: { key: ACTIONS.REFRESH, params: { device: ids.device } },
      });
      return { ttl_seconds: TTL_SECONDS, components };
    },

    // After a successful action the core drops the cached content and every
    // open dashboard refetches it: reading the stop afresh is enough.
    async action(gladys, { actionKey, params, config, runtime }) {
      logger.info(`onWidgetAction <- ${NEXT_DEPARTURES_WIDGET}.${actionKey}`);
      if (actionKey !== ACTIONS.REFRESH) {
        // Throwing acks the action as failed: the message reaches the user.
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const entry = findFollowedStop(gladys, config, params.device);
      if (!entry) {
        throw new Error('This stop is no longer followed');
      }
      await runtime.departures.get(entry.stop, { fresh: true });
      return t(
        'Departures refreshed',
        'Passages actualisés',
        'Abfahrten aktualisiert',
        'Salidas actualizadas',
      );
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget NOW (on a config
 * change, and after every (re)connection, since nudges sent while
 * disconnected are dropped). Rate-limited core-side to 1 per 10 s per widget.
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
