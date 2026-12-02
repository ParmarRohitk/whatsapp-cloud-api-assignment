'use strict';

/**
 * Minimal client for Meta's official WhatsApp Business Platform (Cloud API).
 * Talks only to https://graph.facebook.com - no unofficial libraries,
 * no WhatsApp Web automation, no QR-code sessions.
 */
class WhatsAppClient {
  constructor({
    accessToken,
    phoneNumberId,
    apiVersion = 'v23.0',
    baseUrl = 'https://graph.facebook.com',
    fetchImpl = globalThis.fetch,
  }) {
    if (!accessToken || !phoneNumberId) {
      throw new Error('accessToken and phoneNumberId are required');
    }
    this.accessToken = accessToken;
    this.phoneNumberId = phoneNumberId;
    this.root = `${baseUrl}/${apiVersion}`;
    this.fetch = fetchImpl;
  }

  async #call(method, path, body) {
    const res = await this.fetch(`${this.root}/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const e = data.error || {};
      // Never include the access token in error output.
      const err = new Error(
        `WhatsApp API ${res.status}: ${e.message || 'unknown error'}` +
          (e.code ? ` (code ${e.code})` : '')
      );
      err.status = res.status;
      err.apiError = e;
      throw err;
    }
    return data;
  }

  /** Send a free-form text message (only allowed inside the 24h customer-service window). */
  sendText(to, text) {
    return this.#call('POST', `${this.phoneNumberId}/messages`, {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { preview_url: false, body: text },
    });
  }

  /** Send an approved template. Meta's test number ships with `hello_world`. */
  sendTemplate(to, name = 'hello_world', languageCode = 'en_US', components) {
    return this.#call('POST', `${this.phoneNumberId}/messages`, {
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name,
        language: { code: languageCode },
        ...(components ? { components } : {}),
      },
    });
  }

  /** Mark an incoming message as read (shows blue ticks to the sender). */
  markAsRead(messageId) {
    return this.#call('POST', `${this.phoneNumberId}/messages`, {
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: messageId,
    });
  }

  /** Read the phone number's details - a cheap way to prove token + phone number ID work. */
  getPhoneNumber() {
    return this.#call(
      'GET',
      `${this.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,code_verification_status`
    );
  }
}

module.exports = { WhatsAppClient };
