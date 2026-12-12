// Field checks for Flow 1 forms (docs/flow-1.md, section 4).
// Each returns { value, fields }: `fields` maps a field name to the message shown
// under it, or is null when everything is fine.
import { checkQuoteRequest, isValidIsoDate } from './quoteRequest.js';
import { runFixedChecks } from './requestCheck.js';

export const MAX_MAKERS = 5; // rule 4
export const MAX_TEXT = 500;
export const MAX_PRICE_EUR = 100_000;

const done = (value, fields) => ({ value, fields: Object.keys(fields).length ? fields : null });
const str = (value) => (typeof value === 'string' ? value.trim() : '');

// "1,2,5" or ["1","2"] → [1, 2, 5]; null if anything isn't a positive whole number
export function parseMakerIds(input) {
  const parts = Array.isArray(input) ? input : str(input).split(',');
  const ids = parts.map((part) => String(part).trim()).filter((part) => part !== '');
  if (!ids.every((id) => /^[1-9]\d{0,9}$/.test(id))) return null;
  return [...new Set(ids.map(Number))];
}

/**
 * New quote request (multipart form). Reuses the rule 2–3 and file checks
 * from "Check my request", so both always agree.
 * @param {object} body  text fields from the form (all strings)
 * @param {{ originalname: string, size: number } | undefined} file  from multer
 * @param {string} today  "YYYY-MM-DD" in Berlin
 */
export function validateNewRequest(body, file, today) {
  const input = body ?? {};
  const raw = {
    category: str(input.category),
    scale: /^\d{1,6}$/.test(str(input.scale)) ? Number(str(input.scale)) : null,
    deadline: str(input.deadline),
    budget_range: str(input.budget_range),
    delivery_method: str(input.delivery_method) || 'ship',
    material_colour: str(input.material_colour),
    approximate_size: str(input.approximate_size),
    notes: str(input.notes),
  };

  const fields = {};
  const fixed = runFixedChecks({
    fields: raw,
    file: file ? { name: file.originalname, size: file.size } : null,
    today,
  });
  for (const problem of fixed.problems) fields[problem.field] ??= problem.message;

  if (!['ship', 'pickup'].includes(raw.delivery_method)) fields.delivery_method = 'Choose ship or pickup.';
  for (const name of ['material_colour', 'approximate_size', 'notes']) {
    if (raw[name].length > MAX_TEXT) fields[name] = `Use at most ${MAX_TEXT} characters.`;
  }

  const makerIds = parseMakerIds(input.makerIds);
  if (!makerIds || makerIds.length === 0) fields.makers = 'Choose at least one maker.';
  else if (makerIds.length > MAX_MAKERS) fields.makers = `Choose at most ${MAX_MAKERS} makers.`;

  const { fields: cleaned } = checkQuoteRequest({ fields: raw, fileUploaded: true, today });
  return done({ ...cleaned, delivery_method: raw.delivery_method, makerIds: makerIds ?? [] }, fields);
}

/**
 * A maker's quote (JSON). Price in whole euros, saved in cents.
 * @param {object} body  { price_eur, delivery_date, message? }
 * @param {{ today: string, deadline: string }} dates
 */
export function validateQuote(body, { today, deadline }) {
  const input = body && typeof body === 'object' ? body : {};
  const fields = {};

  const priceText = String(input.price_eur ?? '').trim();
  const price = /^\d{1,7}$/.test(priceText) ? Number(priceText) : null;
  if (price === null) fields.price_eur = 'Enter the price in whole euros, e.g. 340.';
  else if (price < 1 || price > MAX_PRICE_EUR) fields.price_eur = `Enter a price between €1 and €${MAX_PRICE_EUR.toLocaleString('en')}.`;

  const date = str(input.delivery_date);
  if (!isValidIsoDate(date)) fields.delivery_date = 'Choose a delivery date.';
  else if (date <= today) fields.delivery_date = 'The delivery date must be after today.';
  else if (date > deadline) fields.delivery_date = `The architect needs the model by ${deadline}. Choose that date or earlier.`;

  const message = str(input.message);
  if (message.length > MAX_TEXT) fields.message = `Use at most ${MAX_TEXT} characters.`;

  return done({ priceCents: price === null ? null : price * 100, deliveryDate: date, message: message || null }, fields);
}
