'use strict';

/**
 * Step 2 of verification: send a real message through Meta's API and print the response.
 *
 *   npm run send -- 919876543210              # hello_world template (works first, no 24h window needed)
 *   npm run send -- 919876543210 "Hi there"   # free-form text (only after the user messaged you in the last 24h)
 *
 * A successful response contains a message id (wamid.…), which is what you screenshot.
 */
const { loadConfig, loadDotEnv } = require('../src/config');
const { WhatsAppClient } = require('../src/whatsapp');

const [to, ...rest] = process.argv.slice(2);
if (!to) {
  console.error('Usage: npm run send -- <recipient-number-with-country-code> ["text message"]');
  process.exit(1);
}

loadDotEnv();
const wa = new WhatsAppClient(loadConfig());
const text = rest.join(' ');

(text ? wa.sendText(to, text) : wa.sendTemplate(to))
  .then((res) => {
    console.log('Meta API response:');
    console.log(JSON.stringify(res, null, 2));
  })
  .catch((err) => {
    console.error(`FAILED - ${err.message}`);
    process.exit(1);
  });
