'use strict';

/**
 * Integration tests using Node's built-in test runner (node:test, open source, no install needed).
 *
 * A mock "Graph API" HTTP server stands in for graph.facebook.com so the whole flow
 * (webhook in -> handler -> outbound API call) is exercised without real credentials.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { loadConfig } = require('../src/config');
const { WhatsAppClient } = require('../src/whatsapp');
const { createServer } = require('../src/server');
const { sign, verifySignature } = require('../src/signature');

const ENV = {
  WHATSAPP_ACCESS_TOKEN: 'test-token',
  WHATSAPP_PHONE_NUMBER_ID: '1234567890',
  WEBHOOK_VERIFY_TOKEN: 'verify-me',
  APP_SECRET: 'app-secret',
  INTERNAL_API_KEY: 'internal-key',
};

const silent = { log() {}, warn() {}, error() {} };

function listen(server) {
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`))
  );
}

/** Fake graph.facebook.com: records every request and returns a canned success. */
async function startMockGraph({ failWith } = {}) {
  const calls = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString();
      calls.push({
        method: req.method,
        url: req.url,
        auth: req.headers.authorization,
        body: raw ? JSON.parse(raw) : null,
      });
      res.setHeader('Content-Type', 'application/json');
      if (failWith) {
        res.statusCode = failWith.status;
        return res.end(JSON.stringify({ error: failWith.error }));
      }
      res.end(
        JSON.stringify({
          messaging_product: 'whatsapp',
          contacts: [{ input: '919876543210', wa_id: '919876543210' }],
          messages: [{ id: 'wamid.TEST123' }],
          success: true,
        })
      );
    });
  });
  const url = await listen(server);
  return { url, calls, close: () => new Promise((r) => server.close(r)) };
}

async function setup(mockOpts) {
  const graph = await startMockGraph(mockOpts);
  const config = loadConfig({ ...ENV, GRAPH_API_BASE: graph.url });
  const wa = new WhatsAppClient(config);
  const app = createServer({ config, wa, logger: silent });
  const url = await listen(app);
  return {
    graph,
    config,
    url,
    app,
    close: async () => {
      await new Promise((r) => app.close(r));
      await graph.close();
    },
  };
}

function incomingTextPayload(body = 'hello bot') {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WABA_ID',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              contacts: [{ profile: { name: 'Tester' }, wa_id: '919876543210' }],
              messages: [{ from: '919876543210', id: 'wamid.IN1', type: 'text', text: { body } }],
            },
          },
        ],
      },
    ],
  };
}

// ---------------------------------------------------------------------------------------------

test('signature: accepts a correct HMAC and rejects wrong / malformed ones', () => {
  const body = Buffer.from('{"a":1}');
  assert.equal(verifySignature(body, sign(body, 's'), 's'), true);
  assert.equal(verifySignature(body, sign(body, 'other'), 's'), false);
  assert.equal(verifySignature(body, 'sha256=abc', 's'), false);
  assert.equal(verifySignature(body, undefined, 's'), false);
  assert.equal(verifySignature(Buffer.from('{"a":2}'), sign(body, 's'), 's'), false);
});

test('config: fails fast when required secrets are missing', () => {
  assert.throws(() => loadConfig({}), /WHATSAPP_ACCESS_TOKEN/);
});

test('Vercel functions: route endpoints and preserve webhook query parameters', async () => {
  const keys = {
    WHATSAPP_ACCESS_TOKEN: 'test-token',
    WHATSAPP_PHONE_NUMBER_ID: '1234567890',
    WEBHOOK_VERIFY_TOKEN: 'verify-me',
    APP_SECRET: 'app-secret',
    INTERNAL_API_KEY: '',
  };
  const previous = Object.fromEntries(Object.keys(keys).map((key) => [key, process.env[key]]));
  Object.assign(process.env, keys);

  try {
    const cases = [
      {
        functionPath: '../api/index',
        request: '/',
        verify: async (res) => {
          assert.equal(res.status, 200);
          assert.deepEqual(await res.json(), {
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
        },
      },
      {
        functionPath: '../api/health',
        request: '/',
        verify: async (res) => {
          assert.equal(res.status, 200);
          assert.deepEqual(await res.json(), { status: 'ok' });
        },
      },
      {
        functionPath: '../api/webhook',
        request: '/?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=123',
        verify: async (res) => {
          assert.equal(res.status, 200);
          assert.equal(await res.text(), '123');
        },
      },
      {
        functionPath: '../api/send',
        method: 'POST',
        request: '/',
        verify: async (res) => {
          assert.equal(res.status, 503);
          assert.match(await res.text(), /INTERNAL_API_KEY/);
        },
      },
      ...[
        ['../api/privacy-policy', 'Privacy Policy'],
        ['../api/terms-of-service', 'Terms of Service'],
        ['../api/data-deletion', 'User Data Deletion'],
      ].map(([functionPath, title]) => ({
        functionPath,
        request: '/',
        verify: async (res) => {
          assert.equal(res.status, 200);
          assert.match(res.headers.get('content-type'), /text\/html/);
          assert.match(await res.text(), new RegExp(`<h1>${title}</h1>`));
        },
      })),
    ];

    for (const route of cases) {
      const app = http.createServer(require(route.functionPath));
      const url = await listen(app);
      try {
        const res = await fetch(`${url}${route.request}`, {
          method: route.method || 'GET',
        });
        await route.verify(res);
      } finally {
        await new Promise((resolve) => app.close(resolve));
      }
    }
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('GET /webhook: returns the challenge only for the correct verify token', async () => {
  const t = await setup();
  try {
    const ok = await fetch(`${t.url}/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=987`);
    assert.equal(ok.status, 200);
    assert.equal(await ok.text(), '987');

    const bad = await fetch(`${t.url}/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=987`);
    assert.equal(bad.status, 403);
  } finally {
    await t.close();
  }
});

test('POST /webhook: rejects a request with a missing or invalid signature', async () => {
  const t = await setup();
  try {
    const body = JSON.stringify(incomingTextPayload());

    const noSig = await fetch(`${t.url}/webhook`, { method: 'POST', body });
    assert.equal(noSig.status, 401);

    const badSig = await fetch(`${t.url}/webhook`, {
      method: 'POST',
      body,
      headers: { 'X-Hub-Signature-256': sign(body, 'wrong-secret') },
    });
    assert.equal(badSig.status, 401);

    await t.app.idle();
    assert.equal(t.graph.calls.length, 0, 'no outbound API calls for unsigned events');
  } finally {
    await t.close();
  }
});

test('POST /webhook: incoming text is acknowledged, marked read and auto-replied via Meta API', async () => {
  const t = await setup();
  try {
    const body = JSON.stringify(incomingTextPayload('hello bot'));
    const res = await fetch(`${t.url}/webhook`, {
      method: 'POST',
      body,
      headers: { 'X-Hub-Signature-256': sign(body, ENV.APP_SECRET), 'Content-Type': 'application/json' },
    });
    assert.equal(res.status, 200);
    await t.app.idle();

    assert.equal(t.graph.calls.length, 2);

    const [read, reply] = t.graph.calls;
    assert.equal(read.url, '/v23.0/1234567890/messages');
    assert.deepEqual(read.body, { messaging_product: 'whatsapp', status: 'read', message_id: 'wamid.IN1' });

    assert.equal(reply.auth, 'Bearer test-token');
    assert.equal(reply.body.to, '919876543210');
    assert.equal(reply.body.type, 'text');
    assert.equal(reply.body.text.body, 'You said: hello bot');
  } finally {
    await t.close();
  }
});

test('POST /webhook: status updates are accepted without triggering outbound calls', async () => {
  const t = await setup();
  try {
    const payload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              value: {
                statuses: [{ id: 'wamid.OUT1', status: 'delivered', recipient_id: '919876543210' }],
              },
            },
          ],
        },
      ],
    };
    const body = JSON.stringify(payload);
    const res = await fetch(`${t.url}/webhook`, {
      method: 'POST',
      body,
      headers: { 'X-Hub-Signature-256': sign(body, ENV.APP_SECRET) },
    });
    assert.equal(res.status, 200);
    await t.app.idle();
    assert.equal(t.graph.calls.length, 0);
  } finally {
    await t.close();
  }
});

test('POST /send: requires the API key, validates input, and returns Meta response', async () => {
  const t = await setup();
  try {
    const wrongMethod = await fetch(`${t.url}/send`);
    assert.equal(wrongMethod.status, 405);
    assert.equal(wrongMethod.headers.get('allow'), 'POST');
    assert.match((await wrongMethod.json()).message, /POST \/send/);

    const noKey = await fetch(`${t.url}/send`, { method: 'POST', body: '{}' });
    assert.equal(noKey.status, 401);

    const badNumber = await fetch(`${t.url}/send`, {
      method: 'POST',
      headers: { 'x-api-key': 'internal-key' },
      body: JSON.stringify({ to: 'not-a-number', text: 'hi' }),
    });
    assert.equal(badNumber.status, 400);

    const ok = await fetch(`${t.url}/send`, {
      method: 'POST',
      headers: { 'x-api-key': 'internal-key' },
      body: JSON.stringify({ to: '919876543210', text: 'Hello from the API' }),
    });
    assert.equal(ok.status, 200);
    const json = await ok.json();
    assert.equal(json.messages[0].id, 'wamid.TEST123');

    const sent = t.graph.calls.at(-1);
    assert.equal(sent.body.text.body, 'Hello from the API');
    assert.equal(sent.auth, 'Bearer test-token');
  } finally {
    await t.close();
  }
});

test('POST /send: template messages use the hello_world payload shape', async () => {
  const t = await setup();
  try {
    const res = await fetch(`${t.url}/send`, {
      method: 'POST',
      headers: { 'x-api-key': 'internal-key' },
      body: JSON.stringify({ to: '919876543210', template: 'hello_world' }),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(t.graph.calls.at(-1).body.template, { name: 'hello_world', language: { code: 'en_US' } });
  } finally {
    await t.close();
  }
});

test('POST /send: supports template as an object with components and custom language', async () => {
  const t = await setup();
  try {
    const res = await fetch(`${t.url}/send`, {
      method: 'POST',
      headers: { 'x-api-key': 'internal-key' },
      body: JSON.stringify({
        to: '919876543210',
        template: {
          name: 'shipping_update',
          language: { code: 'en' },
          components: [{ type: 'body', parameters: [{ type: 'text', text: '12345' }] }],
        },
      }),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(t.graph.calls.at(-1).body.template, {
      name: 'shipping_update',
      language: { code: 'en' },
      components: [{ type: 'body', parameters: [{ type: 'text', text: '12345' }] }],
    });
  } finally {
    await t.close();
  }
});

test('Netlify server: handles root, health, webhook verification, and legal routes', async () => {
  const keys = {
    WHATSAPP_ACCESS_TOKEN: 'test-token',
    WHATSAPP_PHONE_NUMBER_ID: '1234567890',
    WEBHOOK_VERIFY_TOKEN: 'verify-me',
    APP_SECRET: 'app-secret',
  };
  const previous = Object.fromEntries(Object.keys(keys).map((key) => [key, process.env[key]]));
  Object.assign(process.env, keys);

  const { default: server } = await import('../netlify/server/index.mjs');
  const url = await listen(server);
  try {
    const root = await fetch(`${url}/`);
    assert.equal(root.status, 200);
    assert.deepEqual(await root.json(), {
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

    const health = await fetch(`${url}/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'ok' });

    const webhook = await fetch(`${url}/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=789`);
    assert.equal(webhook.status, 200);
    assert.equal(await webhook.text(), '789');

    const privacy = await fetch(`${url}/privacy-policy`);
    assert.equal(privacy.status, 200);
    assert.match(await privacy.text(), /Privacy Policy/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('POST /send: surfaces Meta API errors without leaking the access token', async () => {
  const t = await setup({
    failWith: { status: 400, error: { message: 'Recipient phone number not in allowed list', code: 131030 } },
  });
  try {
    const res = await fetch(`${t.url}/send`, {
      method: 'POST',
      headers: { 'x-api-key': 'internal-key' },
      body: JSON.stringify({ to: '919876543210', text: 'hi' }),
    });
    assert.equal(res.status, 400);
    const text = await res.text();
    assert.match(text, /131030/);
    assert.doesNotMatch(text, /test-token/);
  } finally {
    await t.close();
  }
});

test('client: getPhoneNumber calls the GET endpoint with the right fields', async () => {
  const graph = await startMockGraph();
  try {
    const wa = new WhatsAppClient({
      accessToken: 't',
      phoneNumberId: '42',
      baseUrl: graph.url,
    });
    await wa.getPhoneNumber();
    assert.equal(graph.calls[0].method, 'GET');
    assert.match(graph.calls[0].url, /^\/v23\.0\/42\?fields=display_phone_number/);
  } finally {
    await graph.close();
  }
});
