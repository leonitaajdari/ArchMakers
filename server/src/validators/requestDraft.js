// Checks around "Draft with AI" (rule 19): what may go to the model, and
// whether its answer may be shown. Plain code, no AI.
import { cleanQuoteFields } from './quoteRequest.js';

export const MAX_NOTES = 500; // same limit as the notes field of the form
const MAX_DETAILS = 6;
const MAX_DETAIL_LENGTH = 200;
const CONTACT_MARKER = '[contact removed]';

// The form fields that help with a draft. The budget, the makers and the file stay out.
const SPEC_FIELDS = ['category', 'scale', 'deadline', 'delivery_method', 'material_colour', 'approximate_size'];
const TEXT_FIELDS = ['material_colour', 'approximate_size'];
const FIELD_MESSAGES = {
  category: 'Choose the type of model from the list.',
  scale: 'Enter the scale as a number from 1 to 10000, e.g. 200 for 1:200.',
  deadline: 'Choose a valid date.',
  delivery_method: 'Choose ship or pickup.',
};
const CATEGORY_NAMES = { '3d_printing': '3D printing', laser_cutting: 'Laser cutting', model_studio: 'Model-making studio' };

// ---- Before the call ----

const CONTACT_PATTERNS = [
  /[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+/g, // email
  /\b(?:https?:\/\/|www\.)\S+/gi, // link, so also private file links
  /(?:\+|\b00)[1-9](?:[\s()/-]*\d){7,13}\b/g, // +49 30 1234567
  /(?:\(0\d{2,4}\)|\b0\d{2,4})[\s/-]*\d(?:[\s/-]*\d){4,9}\b/g, // 030 1234567, (0171) 2345678
];

// Finds emails, links and phone numbers. It can't recognise names or street addresses.
export function removeContacts(text) {
  return CONTACT_PATTERNS.reduce((result, pattern) => result.replace(pattern, CONTACT_MARKER), text);
}

/**
 * Body: { notes, category?, scale?, deadline?, delivery_method?, material_colour?, approximate_size? }
 * Empty fields are left out. Any other key is ignored and never reaches the model.
 * @returns {{ value: { notes, specifications, contactRemoved } } | { fields: Record<string, string> }}
 */
export function validateDraftInput(body) {
  const input = body && typeof body === 'object' ? body : {};
  const errors = {};

  const notes = typeof input.notes === 'string' ? input.notes.trim() : '';
  if (!notes) errors.notes = 'Write a few rough notes first, then ask for a draft.';
  else if (notes.length > MAX_NOTES) errors.notes = `Use at most ${MAX_NOTES} characters.`;

  const cleaned = cleanQuoteFields(input);
  const filled = {};
  for (const name of SPEC_FIELDS) {
    const raw = input[name];
    if (raw === undefined || raw === null || raw === '') continue;
    if (TEXT_FIELDS.includes(name)) {
      if (typeof raw !== 'string' || raw.length > MAX_NOTES) errors[name] = `Use at most ${MAX_NOTES} characters.`;
      else if (cleaned[name] !== null) filled[name] = cleaned[name];
    } else if (cleaned[name] === null) errors[name] = FIELD_MESSAGES[name];
    else filled[name] = cleaned[name];
  }
  if (Object.keys(errors).length) return { fields: errors };

  // Written the way the form shows them, so the model doesn't have to translate codes
  const specifications = { ...filled };
  if (filled.category) specifications.category = CATEGORY_NAMES[filled.category];
  if (filled.scale) specifications.scale = `1:${filled.scale}`;
  for (const name of TEXT_FIELDS) if (filled[name]) specifications[name] = removeContacts(filled[name]);

  const safeNotes = removeContacts(notes);
  return { value: { notes: safeNotes, specifications, contactRemoved: safeNotes !== notes } };
}

// ---- After the call ----

const UNIT_NAMES = {
  inches: 'inch', '"': 'inch', '″': 'inch', feet: 'ft', '€': 'eur', euro: 'eur', euros: 'eur',
};
const NUMBER_WORDS = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12,
};
const NUMBER = new RegExp(
  '(\\d+(?:[.,]\\d+)*)(?:\\s*(mm|cm|dm|km|m²|m|inches|inch|"|″|feet|ft|kg|g|%|€|euros?|eur)(?![a-zäöüß]))?' +
    `|(?<![a-zäöüß])(${Object.keys(NUMBER_WORDS).join('|')})(?![a-zäöüß])`,
  'gi',
);
// Between the numbers of one measurement, "40 x 60 cm": the unit counts for both
const SAME_MEASUREMENT = /^\s*(?:x|×|\*|by|mal|-|–|to|bis)\s*$/i;

// "40 x 60 cm" → [{ value: 40, unit: 'cm', text: '40 cm' }, { value: 60, unit: 'cm', text: '60 cm' }]
export function findNumbers(text) {
  const found = [];
  for (const match of text.replace(/\b[23]D\b/gi, '').matchAll(NUMBER)) {
    const [whole, digits, rawUnit, word] = match;
    const unit = rawUnit ? (UNIT_NAMES[rawUnit.toLowerCase()] ?? rawUnit.toLowerCase()) : null;
    const value = word ? NUMBER_WORDS[word.toLowerCase()] : (Number(digits.replace(',', '.')) || digits);
    found.push({ value, unit, text: whole.trim(), start: match.index, end: match.index + whole.length, source: match.input });
  }
  for (let i = found.length - 2; i >= 0; i--) {
    const [current, next] = [found[i], found[i + 1]];
    if (!current.unit && next.unit && SAME_MEASUREMENT.test(current.source.slice(current.end, next.start))) {
      current.unit = next.unit;
      current.text += ` ${next.unit}`;
    }
  }
  return found.map(({ value, unit, text: shown }) => ({ value, unit, text: shown }));
}

const sameNumber = (a, b) => a.value === b.value && a.unit === b.unit;
const PRICE = /€|\beuros?\b|\beur\b/i;

/**
 * Checks the model's answer. Never trust it as it is:
 * - wrong shape or too long → unusable
 * - a number, unit or price the architect didn't give → unusable
 * - a number from the notes that is missing in the draft → added to the details
 * @returns {{ draft: { description: string, details: string[] } } | { problem: string }}
 */
export function checkDraft(answer, { notes, specifications, contactRemoved }) {
  if (!answer || typeof answer !== 'object') return { problem: 'no JSON object' };
  if (typeof answer.description !== 'string') return { problem: 'description is not text' };
  const list = answer.details_to_confirm;
  if (!Array.isArray(list) || !list.every((item) => typeof item === 'string')) return { problem: 'details are not a list of texts' };

  const description = answer.description.replaceAll(CONTACT_MARKER, '').trim();
  if (description === '') return { problem: 'empty description' };
  if (description.length > MAX_NOTES) return { problem: 'description too long' };
  if (list.some((item) => item.length > MAX_DETAIL_LENGTH)) return { problem: 'detail too long' };

  const given = [notes, ...Object.values(specifications)].join('\n');
  const givenNumbers = findNumbers(given);
  const draftNumbers = findNumbers(description);
  for (const number of draftNumbers) {
    const known = number.unit ? givenNumbers.some((g) => sameNumber(g, number)) : givenNumbers.some((g) => g.value === number.value);
    if (!known) return { problem: 'a number or unit the architect did not give' };
  }
  if (PRICE.test(description) && !PRICE.test(given)) return { problem: 'a price the architect did not give' };

  // What the model didn't mention, the site adds itself
  const modelDetails = list.map((item) => item.trim()).filter(Boolean);
  const mentioned = findNumbers(modelDetails.join('\n'));
  const own = [];
  for (const number of findNumbers(notes)) {
    if (draftNumbers.some((d) => sameNumber(d, number)) || mentioned.some((m) => m.value === number.value)) continue;
    const message = `Your notes say "${number.text}". The draft leaves it out.`;
    if (!own.includes(message)) own.push(message);
  }
  if (contactRemoved) own.push('Contact details or links in your notes were not sent to the AI and are not in the draft.');

  return { draft: { description, details: [...own, ...modelDetails].slice(0, MAX_DETAILS) } };
}
