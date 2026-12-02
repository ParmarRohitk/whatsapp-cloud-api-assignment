'use strict';

const { loadConfig } = require('../src/config');
const { WhatsAppClient } = require('../src/whatsapp');
const { createRequestHandler } = require('../src/server');

let handler;

module.exports = (req, res) => {
  try {
    const requestUrl = new URL(req.url, 'http://localhost');
    const originalPath = requestUrl.searchParams.get('__vercel_path');
    if (originalPath !== null) {
      requestUrl.searchParams.delete('__vercel_path');
      req.url = `${originalPath.startsWith('/') ? originalPath : `/${originalPath}`}${requestUrl.search}`;
    }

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
