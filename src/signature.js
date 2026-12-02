'use strict';

const crypto = require('node:crypto');

/**
 * Verify Meta's X-Hub-Signature-256 header.
 *
 * Meta signs the *raw* request body with HMAC-SHA256 using the App Secret and
 * sends it as `sha256=<hex>`. We recompute it and compare in constant time so
 * forged webhook calls are rejected.
 */
function verifySignature(rawBody, header, appSecret) {
  if (typeof header !== 'string' || !header.startsWith('sha256=')) return false;

  const expected = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const received = header.slice('sha256='.length);

  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Constant-time string comparison for tokens / API keys. */
function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Build a valid signature header (used by tests and the local simulator). */
function sign(rawBody, appSecret) {
  return 'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
}

module.exports = { verifySignature, safeEqual, sign };
