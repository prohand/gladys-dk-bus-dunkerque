// -----------------------------------------------------------------------------
// SDK wiring: every handler of the integration, registered on a Gladys client.
//
// index.js calls it with the real client before connect(); the tests call it
// with the SDK's fake Gladys and a runtime on a fake SIRI server, to drive the
// whole integration the way Gladys does (test/app.test.js).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { buildDiscoveredDevices, createPoller } from './devices/index.js';
import { ACTIONS } from './actions.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS, refreshWidgets } from './widgets.js';
import { t } from './i18n.js';

const logger = createLogger({ name: 'dkbus' });

/**
 * Register the handlers (before connect()).
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {ReturnType<typeof import('./runtime.js').createRuntime>} runtime
 */
export function registerIntegration(gladys, runtime) {
  // Current configuration (hot-reloaded via onConfigUpdated).
  let config = normalizeConfig();

  // Last connection status reported to Gladys, so a poll only reports a change.
  let connected = null;

  async function reportConnection(ok, err) {
    if (ok === connected) {
      return;
    }
    connected = ok;
    if (ok) {
      await gladys.setConnectionStatus(true);
      return;
    }
    logger.error('DK’Bus real-time server unreachable', err);
    await gladys.setConnectionStatus(
      false,
      t(
        'DK’Bus real-time server unreachable, retrying at the next refresh.',
        'Serveur temps réel DK’Bus injoignable, nouvel essai au prochain rafraîchissement.',
        'DK’Bus-Echtzeitserver nicht erreichbar, neuer Versuch bei der nächsten Aktualisierung.',
        'Servidor en tiempo real de DK’Bus inaccesible, nuevo intento en la próxima actualización.',
      ),
    );
  }

  async function publishDevices() {
    await gladys.publishDiscoveredDevices(await buildDiscoveredDevices(gladys, runtime, config));
  }

  // --- Discovery: Gladys asks for the list of devices --------------------------
  gladys.onScanRequest(async () => {
    logger.info('onScanRequest -> publishing the followed stops');
    await publishDevices();
  });

  // --- Polling: Gladys asks to refresh a device --------------------------------
  const pollDevice = createPoller();
  gladys.onPoll(async (device) => {
    try {
      if (!(await pollDevice(gladys, runtime, device, config))) {
        logger.debug(`onPoll skipped (not due or not followed) for ${device.external_id}`);
        return;
      }
    } catch (err) {
      await reportConnection(false, err).catch(() => {});
      throw err;
    }
    await reportConnection(true);
  });

  // --- Manifest actions: buttons in the Configuration screen -------------------
  for (const [actionKey, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(actionKey, (fields) => handler(gladys, { fields, config, runtime }));
  }

  // --- Scene actions -----------------------------------------------------------
  // Scene TRIGGERS need no handler: the polls fire them (src/devices/busStop.js).
  for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, config, runtime }));
  }

  // --- Dashboard widgets -------------------------------------------------------
  for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, config, runtime }));
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(gladys, { actionKey, params, settings, config, runtime }),
    );
  }

  // --- Configuration updated by the user ---------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('onConfigUpdated -> new configuration received');
    config = normalizeConfig(newConfig);
    // A new stop shows up in the Discovery tab (upsert by external_id).
    await publishDevices();
    refreshWidgets(gladys);
  });

  // --- Connection lifecycle ----------------------------------------------------
  gladys.on('connected', async () => {
    try {
      config = normalizeConfig(await gladys.getConfig());
      await publishDevices();
      // Nudges sent while the socket was down were dropped: re-sync dashboards.
      refreshWidgets(gladys);
      connected = null;
      await reportConnection(true);
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
      await gladys
        .setConnectionStatus(
          false,
          t(
            'Initialization failed, check the integration logs.',
            "L'initialisation a échoué, consultez les logs de l'intégration.",
            'Initialisierung fehlgeschlagen, prüfen Sie die Protokolle der Integration.',
            'La inicialización falló, consulte los registros de la integración.',
          ),
        )
        .catch(() => {});
    }
  });
}
