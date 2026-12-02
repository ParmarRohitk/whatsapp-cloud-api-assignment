'use strict';

const REQUIRED = [
  'WHATSAPP_ACCESS_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
  'WEBHOOK_VERIFY_TOKEN',
  'APP_SECRET',
];

/**
 * Load .env into process.env (Node >= 20.12 built-in, no dotenv needed).
 * Silently ignored when the file does not exist (e.g. in CI or production).
 */
function loadDotEnv(path = '.env') {
  try {
    process.loadEnvFile(path);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

/**
 * Read and validate configuration from environment variables.
 * Secrets are never hard-coded; they only come from the environment.
 */
function loadConfig(env = process.env) {
  const missing = REQUIRED.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}. ` +
        'Copy .env.example to .env and fill them in.'
    );
  }

  return {
    accessToken: String(env.WHATSAPP_ACCESS_TOKEN || '').trim(),
    phoneNumberId: String(env.WHATSAPP_PHONE_NUMBER_ID || '').trim(),
    verifyToken: String(env.WEBHOOK_VERIFY_TOKEN || '').trim(),
    appSecret: String(env.APP_SECRET || '').trim(),
    // Optional: protects POST /send. If unset, /send is disabled.
    internalApiKey: String(env.INTERNAL_API_KEY || '').trim(),
    apiVersion: String(env.GRAPH_API_VERSION || 'v23.0').trim(),
    baseUrl: String(env.GRAPH_API_BASE || 'https://graph.facebook.com').trim(),
    port: Number(env.PORT) || 3000,
    autoReply: String(env.AUTO_REPLY || 'true').toLowerCase() === 'true',
  };
}

module.exports = { loadConfig, loadDotEnv, REQUIRED };
