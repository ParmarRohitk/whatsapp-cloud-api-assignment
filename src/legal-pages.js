'use strict';

const CONTACT_EMAIL = 'arnsales03@gmail.com';
const EFFECTIVE_DATE = 'December 2, 2026';

function page(title, description, content) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${description}">
  <title>${title} | WA Cloud API Assignment</title>
  <style>
    :root { color-scheme: light; font-family: system-ui, sans-serif; color: #17212b; background: #f5f7f8; }
    body { margin: 0; line-height: 1.65; }
    header, main, footer { box-sizing: border-box; width: min(100% - 2rem, 780px); margin-inline: auto; }
    header { padding: 1.5rem 0 0.75rem; }
    nav { display: flex; flex-wrap: wrap; gap: 1rem; }
    main { background: white; border: 1px solid #dfe5e8; border-radius: 12px; margin-block: 1rem; padding: clamp(1.25rem, 4vw, 2.5rem); }
    h1, h2 { line-height: 1.25; }
    h1 { margin-top: 0; }
    a { color: #075e54; }
    footer { color: #52616b; font-size: 0.9rem; padding: 0.5rem 0 2rem; }
  </style>
</head>
<body>
  <header>
    <strong>WA Cloud API Assignment</strong>
    <nav aria-label="Legal">
      <a href="/privacy-policy">Privacy</a>
      <a href="/terms-of-service">Terms</a>
      <a href="/data-deletion">Data deletion</a>
    </nav>
  </header>
  <main>
    <h1>${title}</h1>
    <p><strong>Effective date:</strong> ${EFFECTIVE_DATE}</p>
    ${content}
  </main>
  <footer>
    <p>Operator: WA Cloud API Assignment. Contact: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>
  </footer>
</body>
</html>`;
}

const legalPages = Object.freeze({
  '/privacy-policy': page(
    'Privacy Policy',
    'How WA Cloud API Assignment processes WhatsApp message and webhook data.',
    `<p>WA Cloud API Assignment ("we", "us") is operated by WA Cloud API Assignment. This policy explains how this service handles information when you communicate with its WhatsApp Business number or use its API.</p>
    <h2>Information processed</h2>
    <p>To deliver WhatsApp messaging and webhook features, the service may process phone numbers, WhatsApp profile details included in webhook events, message content, message identifiers, and delivery or read status events. The service also uses API credentials supplied by its operator; those credentials are not requested from message senders.</p>
    <h2>How information is used</h2>
    <p>Information is used to receive and respond to WhatsApp messages, send messages requested by the operator, mark incoming messages as read, and troubleshoot delivery or service errors.</p>
    <h2>Storage and service providers</h2>
    <p>This application does not maintain user accounts or an application database. Webhook data is processed by the service, and incoming message text and event details may appear in operational logs. Phone numbers are masked in the application's logs, but other message content may be logged. Hosting providers such as Netlify provide hosting and may retain platform logs under their own policies. Meta processes WhatsApp messages and related data under Meta's terms and privacy policies.</p>
    <p>We do not sell personal information. We do not use these pages to set advertising cookies or run analytics.</p>
    <h2>Security and retention</h2>
    <p>We use reasonable measures appropriate to this small service, including protected server configuration and webhook signature verification. No internet service can guarantee absolute security. Data is retained only as needed for service operation and troubleshooting; hosting-provider log retention is subject to that provider's policies.</p>
    <h2>Your choices and contact</h2>
    <p>You may stop messaging the WhatsApp number at any time. To ask about information handled by this operator or request its deletion, follow the <a href="/data-deletion">data deletion instructions</a> or email <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>. Meta and hosting providers such as Netlify may separately hold data under their own policies; requests about their records must be made to those providers.</p>
    <h2>Changes</h2>
    <p>We may update this policy when the service or applicable requirements change. The effective date above identifies the current version.</p>`
  ),
  '/terms-of-service': page(
    'Terms of Service',
    'Terms for using WA Cloud API Assignment WhatsApp messaging services.',
    `<p>These terms apply to use of the WA Cloud API Assignment service, operated by WA Cloud API Assignment ("we", "us"). By using the service, you agree to these terms. If you do not agree, do not use it.</p>
    <h2>Permitted use</h2>
    <p>You may use the service only for lawful communications and with the necessary rights, permissions, and recipient consent. You must follow applicable laws, WhatsApp Business and Meta policies, and any restrictions that apply to your WhatsApp account.</p>
    <p>You must not use the service to send unsolicited or unlawful messages, impersonate another person, harass or harm anyone, bypass platform safeguards, or interfere with the service. You are responsible for the content and recipients of messages sent using credentials or API access under your control.</p>
    <h2>Credentials and availability</h2>
    <p>Keep access tokens, API keys, and other credentials confidential. You are responsible for activity performed with your credentials and should notify the operator if you believe they have been exposed.</p>
    <p>The service is provided on an as-available basis. WhatsApp message delivery, platform availability, and third-party services are controlled in part by Meta, hosting providers such as Netlify, and other infrastructure providers; we do not guarantee uninterrupted operation or delivery.</p>
    <h2>Disclaimers and liability</h2>
    <p>To the extent permitted by applicable law, the service is provided without warranties beyond those that cannot legally be excluded. Nothing in these terms limits liability or consumer rights that cannot be limited under applicable law.</p>
    <h2>Suspension and changes</h2>
    <p>We may suspend access where necessary to protect the service, comply with law or platform requirements, or address misuse. We may change or discontinue features and update these terms; continued use after updated terms are published means you accept them to the extent permitted by law.</p>
    <h2>Governing law and contact</h2>
    <p>These terms are governed by the laws of India, subject to mandatory rights and protections under applicable law. For questions about these terms, contact <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>`
  ),
  '/data-deletion': page(
    'User Data Deletion',
    'Instructions for requesting deletion of data handled by WA Cloud API Assignment.',
    `<p>To request deletion of information handled by WA Cloud API Assignment, email <a href="mailto:${CONTACT_EMAIL}?subject=WhatsApp%20data%20deletion%20request">${CONTACT_EMAIL}</a> with the subject <strong>WhatsApp data deletion request</strong>.</p>
    <h2>Include in your request</h2>
    <ul>
      <li>The WhatsApp phone number in international format associated with the message.</li>
      <li>Approximate message dates or message IDs, if available.</li>
      <li>Enough information for us to verify that you are authorized to make the request. Do not email access tokens, passwords, or app secrets.</li>
    </ul>
    <h2>What happens next</h2>
    <p>This application does not maintain user accounts or an application database. It processes webhook data to operate the messaging features, and some incoming message text or event details may be present in operational logs. We will review verified requests and delete information under our control where applicable. Some copies may remain for a limited time in hosting-provider logs or backups according to the provider's retention policies, or where retention is required by law.</p>
    <p>Meta separately processes WhatsApp account and message data. This operator cannot delete data from Meta's systems; use Meta or WhatsApp's own privacy and account controls for those requests.</p>
    <p>For questions about this process, contact <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>`
  ),
});

module.exports = { legalPages };
