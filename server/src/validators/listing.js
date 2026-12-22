// Field checks for the listing, photo and decline forms (docs/flow-2.md, section 4).
// Same shape as flowForms.js: { value, fields }.
import { CATEGORIES } from './quoteRequest.js';

export const PRICE_LEVELS = ['low', 'medium', 'high'];
export const LANGUAGES = ['de', 'en', 'sq', 'mk'];
export const DECLINE_REASONS = ['too_busy', 'outside_scales', 'budget_too_low', 'other'];
export const MAX_CAPTION = 120;
const MAX_MATERIALS = 20;
const MAX_MATERIAL = 60;

const done = (value, fields) => ({ value, fields: Object.keys(fields).length ? fields : null });
const isBlank = (value) => value === undefined || value === null || String(value).trim() === '';

// "200" or 200 → 200; anything that isn't a whole number from min to max → null
function wholeNumber(value, min, max) {
  const text = String(value ?? '').trim();
  if (!/^\d{1,7}$/.test(text)) return null;
  const number = Number(text);
  return number >= min && number <= max ? number : null;
}

// Every item must be on the fixed list. Not an array, or an unknown item → null
const listFrom = (value, allowed) =>
  Array.isArray(value) && value.every((item) => allowed.includes(item)) ? [...new Set(value)] : null;

export function validateListing(body) {
  const input = body && typeof body === 'object' ? body : {};
  const fields = {};

  const categories = listFrom(input.categories, CATEGORIES);
  if (!categories?.length) fields.categories = 'Choose at least one type of model.';

  const scaleFrom = wholeNumber(input.scale_from, 1, 10_000);
  const scaleTo = wholeNumber(input.scale_to, 1, 10_000);
  if (scaleFrom === null) fields.scale_from = 'Enter a number from 1 to 10000, e.g. 50 for 1:50.';
  if (scaleTo === null) fields.scale_to = 'Enter a number from 1 to 10000, e.g. 1000 for 1:1000.';
  if (scaleFrom !== null && scaleTo !== null && scaleFrom > scaleTo) {
    fields.scale_to = `Enter ${scaleFrom} or more: "from" can't be higher than "to".`;
  }

  let materials = [];
  if (!isBlank(input.materials)) {
    if (!Array.isArray(input.materials) || !input.materials.every((m) => typeof m === 'string')) {
      fields.materials = 'Enter materials separated by commas.';
    } else {
      // "PLA" and "pla" are the same material: keep the first spelling
      const byName = new Map();
      for (const name of input.materials.map((m) => m.trim()).filter(Boolean)) {
        if (!byName.has(name.toLowerCase())) byName.set(name.toLowerCase(), name);
      }
      materials = [...byName.values()];
      if (materials.length > MAX_MATERIALS) fields.materials = `Enter at most ${MAX_MATERIALS} materials.`;
      else if (materials.some((m) => m.length > MAX_MATERIAL)) fields.materials = `Use at most ${MAX_MATERIAL} characters for each material.`;
    }
  }

  const leadTimeDays = isBlank(input.lead_time_days) ? null : wholeNumber(input.lead_time_days, 1, 365);
  if (leadTimeDays === null && !isBlank(input.lead_time_days)) fields.lead_time_days = 'Enter whole days from 1 to 365.';

  const minOrder = isBlank(input.min_order_eur) ? null : wholeNumber(input.min_order_eur, 0, 100_000);
  if (minOrder === null && !isBlank(input.min_order_eur)) fields.min_order_eur = 'Enter whole euros from 0 to 100,000.';

  const priceLevel = isBlank(input.price_level) ? null : input.price_level;
  if (priceLevel !== null && !PRICE_LEVELS.includes(priceLevel)) fields.price_level = 'Choose low, medium or high.';

  const languages = isBlank(input.languages) ? [] : listFrom(input.languages, LANGUAGES);
  if (!languages) fields.languages = 'Choose languages from the list.';

  const offersExpress = input.offers_express ?? false;
  if (typeof offersExpress !== 'boolean') fields.offers_express = 'Choose yes or no.';

  return done(
    {
      categories, scaleFrom, scaleTo, materials, leadTimeDays, offersExpress, priceLevel, languages,
      minOrderCents: minOrder === null ? null : minOrder * 100,
    },
    fields,
  );
}

export function validateDecline(body) {
  const reason = body?.reason;
  return DECLINE_REASONS.includes(reason) ? done({ reason }, {}) : done(null, { reason: 'Choose a reason.' });
}

// What the picture really is, from its first bytes. A renamed text file gives null.
export function pictureType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}
