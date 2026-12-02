'use strict';

const http = require('node:http');
const { verifySignature, safeEqual } = require('./signature');
const { legalPages } = require('./legal-pages');

const MAX_BODY_BYTES = 1_000_000;

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res, status, body, headers = {}) {
  const isJson = typeof body === 'object';
  res.writeHead(status, {
    'Content-Type': isJson ? 'application/json' : 'text/plain',
    ...headers,
  });
  res.end(isJson ? JSON.stringify(body) : body);
}

/** Mask phone numbers in logs: 919876543210 -> ********3210 */
function mask(number = '') {
  return number.length > 4 ? '*'.repeat(number.length - 4) + number.slice(-4) : number;
}

/**
 * Handle the events inside a verified webhook payload:
 *  - incoming user messages  -> log, mark as read, optionally auto-reply
 *  - status updates          -> sent / delivered / read / failed for messages we sent
 */
async function handleWebhookPayload(payload, { wa, config, logger }) {
  if (payload.object !== 'whatsapp_business_account') return;

  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};

      for (const msg of value.messages || []) {
        const text = msg.type === 'text' ? msg.text?.body : `[${msg.type}]`;
        logger.log(`[incoming] from=${mask(msg.from)} id=${msg.id} type=${msg.type} body=${JSON.stringify(text)}`);

        try {
          await wa.markAsRead(msg.id);
          if (config.autoReply && msg.type === 'text' && msg.text?.body) {
            const reply = await wa.sendText(msg.from, `You said: ${msg.text.body}`);
            logger.log(`[auto-reply] sent id=${reply.messages?.[0]?.id}`);
          }
        } catch (err) {
          logger.error(`[incoming] handler error: ${err.message}`);
        }
      }

      for (const status of value.statuses || []) {
        const failure = status.errors?.[0];
        logger.log(
          `[status] id=${status.id} status=${status.status} to=${mask(status.recipient_id)}` +
            (failure ? ` error=${failure.code}:${failure.title}` : '')
        );
      }
    }
  }
}

/**
 * Create the HTTP server.
 *
 * Routes:
 *   GET  /health   -> liveness probe
 *   GET  /webhook  -> Meta's one-time verification handshake
 *   POST /webhook  -> incoming messages + delivery statuses (signature verified)
 *   POST /send     -> send a text message (requires x-api-key)
 */
function createRequestHandler({ config, wa, logger = console }) {
  const pending = new Set(); // in-flight async webhook work, awaited by tests

  const handler = async (req, res, reqOptions = {}) => {
    const url = new URL(req.url, 'http://localhost');

    try {
      if (req.method === 'GET' && url.pathname === '/') {
        return send(res, 200, {
          name: 'WhatsApp Cloud API backend',
          endpoints: [
            '/health',
            '/webhook',
            '/send',
            '/privacy-policy',
            '/terms-of-service',
            '/data-deletion',
          ],
        });
      }

      if (req.method === 'GET' && url.pathname === '/health') {
        return send(res, 200, { status: 'ok' });
      }

      if (req.method === 'GET' && legalPages[url.pathname]) {
        return send(res, 200, legalPages[url.pathname], {
          'Content-Type': 'text/html; charset=utf-8',
        });
      }

      // --- Webhook verification handshake -------------------------------------------------
      if (req.method === 'GET' && url.pathname === '/webhook') {
        const mode = url.searchParams.get('hub.mode');
        const token = url.searchParams.get('hub.verify_token') || '';
        const challenge = url.searchParams.get('hub.challenge');

        if (mode === 'subscribe' && challenge && safeEqual(token, config.verifyToken)) {
          logger.log('[webhook] verification succeeded');
          return send(res, 200, challenge);
        }
        logger.warn('[webhook] verification failed');
        return send(res, 403, 'Forbidden');
      }

      // --- Incoming events ----------------------------------------------------------------
      if (req.method === 'POST' && url.pathname === '/webhook') {
        const raw = await readBody(req);

        if (!verifySignature(raw, req.headers['x-hub-signature-256'], config.appSecret)) {
          logger.warn('[webhook] rejected: invalid signature');
          return send(res, 401, 'Invalid signature');
        }

        let payload;
        try {
          payload = JSON.parse(raw.toString('utf8'));
        } catch {
          return send(res, 400, 'Invalid JSON');
        }

        // Acknowledge immediately: Meta retries if it does not get a 200 quickly.
        send(res, 200, 'EVENT_RECEIVED');

        const job = handleWebhookPayload(payload, { wa, config, logger })
          .catch((err) => logger.error(`[webhook] processing error: ${err.message}`))
          .finally(() => pending.delete(job));
        pending.add(job);

        const ctx = reqOptions?.context;
        if (ctx?.waitUntil) {
          try {
            ctx.waitUntil(job);
          } catch (e) {
            logger.error(`[webhook] waitUntil error: ${e.message}`);
          }
        }
        return;
      }

      // --- Outbound test endpoint ---------------------------------------------------------
      if (req.method === 'GET' && url.pathname === '/send') {
        return send(
          res,
          405,
          { error: 'Method not allowed', message: 'Use POST /send with JSON and the x-api-key header.' },
          { Allow: 'POST' }
        );
      }

      if (req.method === 'POST' && url.pathname === '/send') {
        if (!config.internalApiKey) {
          return send(res, 503, { error: '/send is disabled: set INTERNAL_API_KEY' });
        }
        if (!safeEqual(req.headers['x-api-key'] || '', config.internalApiKey)) {
          return send(res, 401, { error: 'Unauthorized' });
        }

        const raw = await readBody(req);
        let body;
        try {
          body = JSON.parse(raw.toString('utf8'));
        } catch {
          return send(res, 400, { error: 'Invalid JSON' });
        }

        const { to, text, template } = body;
        if (!to || !/^\d{8,15}$/.test(String(to))) {
          return send(res, 400, { error: '"to" must be digits only in international format, e.g. 919876543210' });
        }
        if (!text && !template) {
          return send(res, 400, { error: 'Provide "text" or "template"' });
        }

        try {
          let result;
          if (template) {
            if (typeof template === 'object') {
              result = await wa.sendTemplate(
                String(to),
                template.name || 'hello_world',
                template.language?.code || template.languageCode || 'en_US',
                template.components
              );
            } else {
              result = await wa.sendTemplate(String(to), String(template));
            }
          } else {
            result = await wa.sendText(String(to), String(text));
          }
          logger.log(`[send] to=${mask(String(to))} id=${result.messages?.[0]?.id}`);
          return send(res, 200, result);
        } catch (err) {
          logger.error(`[send] failed: ${err.message}`);
          return send(res, err.status && err.status < 500 ? 400 : 502, {
            error: err.message,
            details: err.apiError,
          });
        }
      }

      return send(res, 404, { error: 'Not found' });
    } catch (err) {
      logger.error(`[server] ${err.message}`);
      return send(res, err.status || 500, { error: err.status === 413 ? err.message : 'Internal error' });
    }
  };

  handler.idle = () => Promise.all([...pending]);
  return handler;
}

function createServer(options) {
  const handler = createRequestHandler(options);
  const server = http.createServer(handler);
  server.idle = handler.idle;
  return server;
}

module.exports = { createServer, createRequestHandler, handleWebhookPayload, mask };
