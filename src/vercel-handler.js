'use strict';

const { loadConfig } = require('./config');
const { WhatsAppClient } = require('./whatsapp');
const { createRequestHandler } = require('./server');

let appHandler;

function getAppHandler() {
  if (!appHandler) {
    const config = loadConfig();
    const wa = new WhatsAppClient(config);
    appHandler = createRequestHandler({ config, wa });
  }
  return appHandler;
}

function createVercelHandler(pathname) {
  return (req, res) => {
    try {
      const requestUrl = new URL(req.url || '/', 'http://localhost');
      req.url = `${pathname}${requestUrl.search}`;
      return getAppHandler()(req, res);
    } catch (err) {
      console.error(`[vercel] ${err.message}`);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Server configuration error', details: err.message }));
    }
  };
}

module.exports = { createVercelHandler };
