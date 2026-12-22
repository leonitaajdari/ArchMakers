// The only file that talks to Resend (docs/integrations.md, Mail).
// One POST with Node's built-in fetch: https://resend.com/docs/api-reference/emails/send-email
import { env } from '../../config/env.js';

const RESEND_URL = 'https://api.resend.com/emails';
const TIMEOUT_MS = 5000;

// `reason` is safe to log. Resend's own error text is not: it can contain email addresses.
export class EmailDeliveryError extends Error {
  constructor(reason) {
    super(reason);
    this.name = 'EmailDeliveryError';
    this.reason = reason;
  }
}

/**
 * Hands one message to Resend. "Accepted" means Resend took it, not that it reached the inbox.
 * @returns {Promise<{ id: string | null }>} Resend's id for the message
 */
export async function sendWithResend({ from, to, subject, text, html, idempotencyKey }, timeoutMs = TIMEOUT_MS) {
  let response;
  let body;
  try {
    response = await fetch(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.email.resendApiKey}`,
        'Content-Type': 'application/json',
        'User-Agent': 'archmakers-server/0.1', // Resend answers 403 without one
        'Idempotency-Key': idempotencyKey, // same key within 24 hours = not sent twice
      },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
      signal: AbortSignal.timeout(timeoutMs), // also covers reading the answer
    });
    body = await response.json().catch((error) => {
      if (error.name === 'TimeoutError') throw error;
      return null; // the answer wasn't JSON
    });
  } catch (error) {
    throw new EmailDeliveryError(error.name === 'TimeoutError' ? 'timeout' : 'network_error');
  }
  if (!response.ok) {
    const code = /^[a-z_]{1,60}$/.test(body?.name) ? body.name : 'unknown_error';
    throw new EmailDeliveryError(`http_${response.status} ${code}`);
  }
  return { id: body?.id ?? null };
}
