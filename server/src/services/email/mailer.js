// Decides IF an email may leave and WHO gets it. Every email goes through sendEmail().
//
//   EMAIL_MODE=off         (default) nothing is sent
//   EMAIL_MODE=test        everything goes to EMAIL_TEST_TO, never to the account's address
//   EMAIL_MODE=production  goes to the account's address, only together with NODE_ENV=production
//
// If a setting is missing the email is blocked. It never falls back to the account's address.
import { env } from '../../config/env.js';
import { sendWithResend } from './resend.js';

let transport = sendWithResend;

/** Tests swap the real provider for a fake one. Returns a function that puts the old one back. */
export function useEmailTransport(fake) {
  const previous = transport;
  transport = fake;
  return () => {
    transport = previous;
  };
}

// One plain address. Refuses "a@x.de, b@y.de", so test mode can't reach a second inbox.
const isOneAddress = (value) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value ?? '');

/** What is wrong with the email settings, or null. Names settings, never their values. */
export function emailProblem({ mode, testTo, from, resendApiKey } = env.email, isProduction = env.isProduction) {
  if (mode === 'off') return null;
  if (mode !== 'test' && mode !== 'production') return 'EMAIL_MODE must be off, test or production';
  if (mode === 'production' && !isProduction) return 'EMAIL_MODE=production also needs NODE_ENV=production';
  if (mode === 'test' && !isOneAddress(testTo)) return 'EMAIL_TEST_TO must be one email address';
  if (!from) return 'EMAIL_FROM is empty';
  if (!resendApiKey) return 'RESEND_API_KEY is empty';
  return null;
}

/**
 * @param {{ to: string, subject: string, text: string, html: string, idempotencyKey: string }} message
 * @returns {Promise<{ status: 'off' } | { status: 'blocked', reason: string } | { status: 'accepted', id: string | null }>}
 * Throws EmailDeliveryError if the provider fails.
 */
export async function sendEmail({ to, subject, text, html, idempotencyKey }) {
  if (env.email.mode === 'off') return { status: 'off' };
  const problem = emailProblem();
  if (problem) return { status: 'blocked', reason: problem };

  const recipient = env.email.mode === 'production' ? to : env.email.testTo;
  // Built field by field: a cc or bcc on the incoming message is dropped here.
  const { id } = await transport({ from: env.email.from, to: recipient, subject, text, html, idempotencyKey });
  return { status: 'accepted', id };
}
