# WhatsApp Cloud API Integration (WABA)

A small Node.js backend that integrates with **Meta's official WhatsApp Business Platform (Cloud API)**.
It can **send** WhatsApp messages and **receive** incoming messages and delivery statuses through a **webhook**.

- Only the official Graph API (`https://graph.facebook.com`) is used. No unofficial libraries, WhatsApp Web automation, or QR-code bots.
- **Zero runtime dependencies**: just Node.js (>= 20.12). Nothing to `npm install`.
- No secrets in the code. Everything comes from environment variables.

## Open-source tools used

| Tool | License | Used for |
|------|---------|----------|
| **Node.js** (built-in `node:test` runner, `fetch`, `http`, `crypto`) | MIT | Runtime, backend, and the automated test suite |
| **curl** | curl (MIT-style) | Verifying the webhook endpoints and the API manually |
| **cloudflared** (Cloudflare Tunnel) | Apache-2.0 | Exposing the local webhook over public HTTPS so Meta can reach it |

## Project structure

```
api/
  index.js              Root endpoint
  health.js             Health endpoint
  webhook.js            Meta webhook endpoint
  send.js               Authenticated send endpoint
  privacy-policy.js     Privacy policy page
  terms-of-service.js   Terms of service page
  data-deletion.js      Data deletion instructions
src/
  config.js       Loads/validates env vars
  vercel-handler.js Vercel function adapter
  whatsapp.js     Graph API client: sendText, sendTemplate, markAsRead, getPhoneNumber
  signature.js    X-Hub-Signature-256 (HMAC-SHA256) verification
  server.js       HTTP server: health, webhook, messaging, and legal pages
  legal-pages.js  Public privacy, terms, and data deletion pages
  index.js        Entry point
scripts/
  verify-setup.js Checks token + phone number ID against the Graph API
  send-test.js    Sends a real test message and prints Meta's response
test/
  integration.test.js  Tests against a mock Graph API and the Vercel handler
```

## Part 1: Meta setup (one time)

1. Go to <https://developers.facebook.com/apps> and click **Create App**. Choose the **Business** type (use case: *Connect with customers through WhatsApp*).
2. In the app dashboard open **WhatsApp > API Setup**. Meta auto-creates a **test WhatsApp Business Account (WABA)** and a **test phone number**.
3. Copy these values from that page:
   - **Phone number ID** -> `WHATSAPP_PHONE_NUMBER_ID`
   - **Temporary access token** (valid 24h) -> `WHATSAPP_ACCESS_TOKEN`
     (For anything longer-lived, create a **System User** token in Business Settings.)
4. Under **Send and receive messages > To**, add your own WhatsApp number as a **recipient** and confirm the code Meta sends you. A test number can only message verified recipients.
5. Go to **App settings > Basic** and copy the **App secret** -> `APP_SECRET`.

## Part 2: Run the backend

```bash
cp .env.example .env        # then fill in the values from Part 1
npm run verify              # proves the token + phone number ID are valid
npm start                   # starts the server on :3000
```

`.env` variables:

| Variable | Required | Description |
|----------|----------|-------------|
| `WHATSAPP_ACCESS_TOKEN` | yes | Token from API Setup |
| `WHATSAPP_PHONE_NUMBER_ID` | yes | Phone number ID from API Setup |
| `APP_SECRET` | yes | Used to verify webhook signatures |
| `WEBHOOK_VERIFY_TOKEN` | yes | Any random string you choose |
| `INTERNAL_API_KEY` | for `/send` | Protects the `/send` endpoint |
| `AUTO_REPLY` | no | `true` (default) echoes incoming text back |
| `GRAPH_API_VERSION` | no | Default `v23.0`; check Meta's changelog for the current version |
| `PORT` | no | Default `3000` |

## Deploy to Netlify

The repository includes a ready-to-use Netlify Server configuration (`netlify/server/index.mjs` and `netlify.toml`).

1. Set the required environment variables in Netlify:
   - `WHATSAPP_ACCESS_TOKEN`
   - `WHATSAPP_PHONE_NUMBER_ID`
   - `APP_SECRET`
   - `WEBHOOK_VERIFY_TOKEN`
   - `INTERNAL_API_KEY` (optional, enables `POST /send`)
   - `AUTO_REPLY` (`true` by default)
2. Ensure the site's project visibility is set to **Public** so Meta's servers can reach the webhook endpoints.
3. Once deployed, Netlify serves:
   - `GET /` — API overview and endpoint directory
   - `GET /health` — Health check endpoint (`{"status":"ok"}`)
   - `GET /webhook` and `POST /webhook` — Meta verification handshake and event processing
   - `POST /send` — Outbound message endpoint (text or template)
   - `GET /privacy-policy`, `GET /terms-of-service`, `GET /data-deletion` — Public compliance pages
4. In Meta App Dashboard:
   - **Callback URL**: `https://<your-domain>.netlify.app/webhook`
   - **Verify token**: matches `WEBHOOK_VERIFY_TOKEN`
   - **Privacy policy URL**: `https://<your-domain>.netlify.app/privacy-policy`
   - **Terms of service URL**: `https://<your-domain>.netlify.app/terms-of-service`
   - **User data deletion URL**: `https://<your-domain>.netlify.app/data-deletion`

## Deploy to Vercel

Import the repository into Vercel and add `WHATSAPP_ACCESS_TOKEN`,
`WHATSAPP_PHONE_NUMBER_ID`, `WEBHOOK_VERIFY_TOKEN`, and `APP_SECRET` under
**Project Settings > Environment Variables**. Add `INTERNAL_API_KEY` if you
want to enable `POST /send`. Redeploy after saving the variables.

The Vercel functions route `/`, `/health`, `/webhook`, `/send`,
`/privacy-policy`, `/terms-of-service`, and `/data-deletion` through
dedicated handlers in `api/`. Set Meta's Privacy Policy URL to
`https://<your-domain>/privacy-policy`, Terms of Service URL to
`https://<your-domain>/terms-of-service`, and User Data Deletion URL to
`https://<your-domain>/data-deletion`. Set Meta's webhook callback URL to the exact URL
`https://<your-domain>/webhook` (not the site root), and make sure its verify
token exactly matches `WEBHOOK_VERIFY_TOKEN` in Vercel. The root page and
`/health` can be used to confirm that the deployment is responding.

## Part 3: Expose the webhook and register it with Meta

```bash
cloudflared tunnel --url http://localhost:3000
```

It prints a public `https://<random>.trycloudflare.com` URL. Then in Meta's dashboard:

1. **WhatsApp > Configuration > Webhook > Edit**
2. **Callback URL**: `https://<random>.trycloudflare.com/webhook`
3. **Verify token**: the same value as `WEBHOOK_VERIFY_TOKEN`
4. Click **Verify and save**. Meta calls `GET /webhook` and the server echoes the challenge back.
5. Under **Webhook fields**, **subscribe** to `messages`.

## Part 4: Verify messaging (what to screenshot)

### a) Send a message through Meta's API

```bash
# Template message (works first, no 24h window needed)
npm run send -- 91XXXXXXXXXX

# Same thing through the HTTP endpoint with curl
curl -X POST http://localhost:3000/send \
  -H "x-api-key: $INTERNAL_API_KEY" -H "Content-Type: application/json" \
  -d '{"to":"91XXXXXXXXXX","template":"hello_world"}'
```

A successful response contains a message id:

```json
{ "messaging_product": "whatsapp",
  "contacts": [{ "input": "91XXXXXXXXXX", "wa_id": "91XXXXXXXXXX" }],
  "messages": [{ "id": "wamid.HBgM..." }] }
```

Then confirm the message arrived on the phone (**screenshot**).

### b) Confirm delivery

When the message is sent, delivered, and read, Meta posts **status** events to the webhook. The server log shows:

```
[status] id=wamid.HBgM... status=sent       to=********3210
[status] id=wamid.HBgM... status=delivered  to=********3210
[status] id=wamid.HBgM... status=read       to=********3210
```

### c) Receive an incoming message

Reply to the test number from your phone (e.g. "hello"). The webhook receives it, and the server marks it as read and auto-replies:

```
[incoming] from=********3210 id=wamid.... type=text body="hello"
[auto-reply] sent id=wamid....
```

Free-form text is allowed here because the user messaged first (24-hour customer service window).
Outside that window, only approved templates can be sent.

### d) Automated tests (no credentials needed)

```bash
npm test
```

Runs 10 tests with Node's built-in runner against a mock Graph API: webhook handshake, signature rejection, incoming message flow, status events, `/send` auth and validation, template payload, and error handling without leaking the token.

## Integration and testing explanation

**Sending.** `WhatsAppClient` posts JSON to `POST /{version}/{phone-number-id}/messages` with `Authorization: Bearer <token>`. Text messages use `type: "text"`; templates use `type: "template"` (Meta's test number ships with the approved `hello_world` template). API errors are surfaced with Meta's error code but never include the token.

**Receiving.** Meta first calls `GET /webhook` with `hub.mode`, `hub.verify_token`, and `hub.challenge`; the server returns the challenge only if the token matches. After that, Meta sends `POST /webhook` events. The server verifies the `X-Hub-Signature-256` header (HMAC-SHA256 of the raw body, keyed with the App Secret) using a constant-time comparison, returns `200` immediately so Meta does not retry, then processes the event asynchronously. Messages are marked as read and optionally auto-replied to; status updates (`sent`, `delivered`, `read`, `failed`) are logged.

**Security.**
- Secrets only via environment variables; `.env` is git-ignored; `.env.example` has placeholders.
- Webhook payloads are rejected unless correctly signed.
- `/send` requires an `x-api-key` and validates the recipient number format.
- Phone numbers are masked in logs; request bodies are size-limited.

**Testing approach.** Two layers: (1) the automated suite verifies all logic against a mock Graph API, and (2) the live steps above verify the real Meta setup end to end with `npm run verify`, `npm run send`, and the webhook round trip.

## About the author

Parmar Rohit K: Full Stack Developer and Team Leader, based in Surat, Gujarat, India.

I have 3+ years of experience building and shipping web products. I worked as a Team Leader at JBCodeApp (since December 2025) and previously worked there as a full stack developer (June 2023 to September 2025). I also take on freelance projects and do graphic design.

Tech stack: React, Next.js, Node.js, Laravel, WordPress/Elementor, MySQL, MongoDB, PostgreSQL and n8n for AI automation.

### Links

Portfolio: [rohit.prkdesign.site](https://rohit.prkdesign.site/)
Linkedin: [parmarrohitk](https://www.linkedin.com/in/parmar-rohit-k-2b747721b/)