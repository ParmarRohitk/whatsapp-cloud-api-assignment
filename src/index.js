'use strict';

const { loadConfig, loadDotEnv } = require('./config');
const { WhatsAppClient } = require('./whatsapp');
const { createServer } = require('./server');

loadDotEnv();
const config = loadConfig();

const wa = new WhatsAppClient({
  accessToken: config.accessToken,
  phoneNumberId: config.phoneNumberId,
  apiVersion: config.apiVersion,
  baseUrl: config.baseUrl,
});

createServer({ config, wa }).listen(config.port, () => {
  console.log(`WhatsApp Cloud API backend listening on :${config.port}`);
  console.log('  GET  /health');
  console.log('  GET  /webhook   (Meta verification)');
  console.log('  POST /webhook   (incoming messages + statuses)');
  console.log(`  POST /send      (${config.internalApiKey ? 'enabled' : 'disabled - set INTERNAL_API_KEY'})`);
});
