// -----------------------------------------------------------------------------
// Entry point of the DK'Bus Dunkerque integration.
//
// Role of this file: start the integration. It only:
//   1. instantiates the SDK (connection, auth, reconnection: handled for you);
//   2. registers the event handlers BEFORE connect() (src/app.js);
//   3. connects; the 'connected' handler publishes the followed stops.
//
// The Gladys supervisor provides GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN
// and GLADYS_INTEGRATION_SELECTOR: `new GladysIntegration()` reads them.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { registerIntegration } from './src/app.js';
import { createRuntime } from './src/runtime.js';

const gladys = new GladysIntegration();
registerIntegration(gladys, createRuntime());

// --- Graceful shutdown -------------------------------------------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

// --- Startup -----------------------------------------------------------------
logger.info("Starting the DK'Bus Dunkerque integration...");
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
