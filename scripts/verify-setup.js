'use strict';

/**
 * Step 1 of verification: prove the access token + phone number ID are valid
 * by reading the phone number's details from the Graph API.
 *
 *   npm run verify
 */
const { loadConfig, loadDotEnv } = require('../src/config');
const { WhatsAppClient } = require('../src/whatsapp');

loadDotEnv();
const config = loadConfig();
const wa = new WhatsAppClient(config);

wa.getPhoneNumber()
  .then((info) => {
    console.log('OK - credentials are valid. Phone number details:');
    console.log(JSON.stringify(info, null, 2));
  })
  .catch((err) => {
    console.error(`FAILED - ${err.message}`);
    process.exitCode = 1;
  });
