import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadConfig, loadDotEnv } = require('../../src/config.js');
const { WhatsAppClient } = require('../../src/whatsapp.js');
const { createRequestHandler } = require('../../src/server.js');

loadDotEnv();

let cachedHandler = null;

function getHandler() {
  if (!cachedHandler) {
    const config = loadConfig();
    const wa = new WhatsAppClient({
      accessToken: config.accessToken,
      phoneNumberId: config.phoneNumberId,
      apiVersion: config.apiVersion,
      baseUrl: config.baseUrl,
    });
    cachedHandler = createRequestHandler({ config, wa });
  }
  return cachedHandler;
}

let getContext;
try {
  ({ getContext } = await import('@netlify/server'));
} catch {
  // outside Netlify server environment
}

const server = http.createServer((req, res) => {
  try {
    let context;
    if (getContext) {
      try {
        context = getContext();
      } catch {
        // outside request lifecycle
      }
    }
    const handler = getHandler();
    return handler(req, res, { context });
  } catch (err) {
    console.error(`[netlify-server] ${err.message}`);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Server configuration error', details: err.message }));
  }
});

export default server;
