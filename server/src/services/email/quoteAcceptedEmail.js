// The confirmation an architect gets after accepting a quote (docs/integrations.md, Mail).
import { env } from '../../config/env.js';
import { getAcceptedQuote } from '../requests/requestQueries.js';
import { sendEmail } from './mailer.js';

// Same words and formats as the website (client/src/utils/format.js)
const CATEGORY_LABELS = {
  '3d_printing': '3D printing',
  laser_cutting: 'Laser cutting',
  model_studio: 'Model-making studio',
};
const formatEuro = (cents) =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100);
const formatDate = (iso) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });

// Names come from users: without this, a name containing HTML would become part of the email.
const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

// Email programs can't read tokens.css, so the brand colours are repeated here (docs/brand-book.md).
const INK = '#241d22';
const BURGUNDY = '#843f55';
const LIGHT = '#f5f0ee';

/** Turns one accepted quote (getAcceptedQuote) into subject, plain text and HTML. */
export function buildQuoteAcceptedEmail(quote, clientUrl = env.clientUrl) {
  const maker = quote.makerName.replace(/\s+/g, ' ').trim(); // a subject must stay on one line
  const greeting = quote.architectName ? `Hello ${quote.architectName},` : 'Hello,';
  const intro = `You accepted the quote from ${maker}. Your request is now closed.`;
  const facts = [
    ['Model', `${CATEGORY_LABELS[quote.category]}, 1:${quote.scale}`],
    ['Price', formatEuro(quote.priceCents)],
    ['Delivery', formatDate(quote.deliveryDate)],
  ];
  // Public business information of the listing (rule 9), the same as on the request page
  const contact = [quote.makerEmail, quote.makerWebsite].filter(Boolean);
  const nextStep = `Contact ${maker} directly to arrange payment and delivery. ArchMakers is not part of that agreement.`;
  const link = `${clientUrl}/requests/${quote.requestId}`;
  const linkLabel = `View request #${quote.requestId}`;

  const text = [
    greeting,
    intro,
    facts.map(([label, value]) => `${label}: ${value}`).join('\n'),
    ['What to do next', nextStep, ...contact].join('\n'),
    `${linkLabel}:\n${link}`,
    'ArchMakers',
  ].join('\n\n');

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:24px 16px;background:${LIGHT};color:${INK};font-family:Inter,Arial,sans-serif;font-size:16px;line-height:1.5">
<div style="max-width:560px;margin:0 auto;overflow-wrap:anywhere">
<p style="font-weight:700">arch<span style="color:${BURGUNDY}">makers</span></p>
<p>${escapeHtml(greeting)}</p>
<p>${escapeHtml(intro)}</p>
<p>${facts.map(([label, value]) => `${label}: <strong>${escapeHtml(value)}</strong>`).join('<br>')}</p>
<h1 style="font-size:20px;margin:24px 0 8px">What to do next</h1>
<p>${escapeHtml(nextStep)}</p>
${contact.length ? `<p>${contact.map(escapeHtml).join('<br>')}</p>\n` : ''}<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;background:${BURGUNDY};color:#ffffff;text-decoration:none">${escapeHtml(linkLabel)}</a></p>
</div>
</body>
</html>`;

  return { subject: `You accepted the quote from ${maker}`, text, html };
}

/**
 * Call only after acceptQuote() returned 'ok', so the acceptance is already saved.
 * Never throws: a failed email must not turn a saved acceptance into an error.
 */
export async function notifyQuoteAccepted(requestId) {
  try {
    // Who gets it comes from the database (the owner of the request), never from the browser.
    const quote = getAcceptedQuote(requestId);
    const result = await sendEmail({
      to: quote.architectEmail,
      ...buildQuoteAcceptedEmail(quote),
      // Names this one event, so the provider won't send it twice. The time keeps keys
      // different when a development database is deleted and ids start at 1 again.
      idempotencyKey: `quote-accepted/${requestId}/${quote.acceptedAt.replace(/\D/g, '')}`,
    });
    if (result.status === 'accepted') console.log(`Email quote-accepted, request ${requestId}: accepted by provider (id ${result.id})`);
    if (result.status === 'blocked') console.warn(`Email quote-accepted, request ${requestId}: not sent, ${result.reason}`);
  } catch (error) {
    // Only a short reason: no address, no content, no key.
    console.error(`Email quote-accepted, request ${requestId}: failed, ${error.reason ?? error.name}`);
  }
}
