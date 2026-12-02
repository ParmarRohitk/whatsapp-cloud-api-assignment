'use strict';

const { loadConfig } = require('../src/config');
const { WhatsAppClient } = require('../src/whatsapp');
const { createRequestHandler } = require('../src/server');

let handler;

module.exports = (req, res) => {
  try {
    if (!handler) {
      const config = loadConfig();
      const wa = new WhatsAppClient(config);
      handler = createRequestHandler({ config, wa });
    }

    return handler(req, res);
  } catch (err) {
    console.error(`[vercel] ${err.message}`);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Server configuration error', details: err.message }));
  }
};
