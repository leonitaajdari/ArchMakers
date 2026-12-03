// Quote-request rules from docs/rules-and-flows.md, section 3:
// rule 2 (file, scale, deadline and budget range are required) and
// rule 3 (the deadline is at least 3 working days after today).
// Values match the CHECKs on quote_requests in 001_initial_schema.sql.

export const CATEGORIES = ['3d_printing', 'laser_cutting', 'model_studio'];
export const BUDGET_RANGES = ['under_100', '100_250', '250_500', 'over_500'];
export const DELIVERY_METHODS = ['ship', 'pickup'];
export const REQUIRED_FIELDS = ['category', 'scale', 'deadline', 'budget_range'];
export const MIN_WORKING_DAYS = 3;

const MAX_SCALE = 10000; // 1:10000 is already a regional model
const MAX_TEXT_LENGTH = 500;

// ---- Dates (all as "YYYY-MM-DD", no time zones) ----

const toDate = (iso) => new Date(`${iso}T00:00:00Z`);
const toIso = (date) => date.toISOString().slice(0, 10);
const addDays = (iso, days) => {
  const date = toDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
};

// Today's date in Berlin, e.g. "2026-12-03".
export function todayInBerlin(now = new Date()) {
  return now.toLocaleDateString('en-CA', { timeZone: 'Europe/Berlin' });
}

export function isValidIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && toIso(toDate(value)) === value;
}

// Easter Sunday (Gregorian calendar, anonymous algorithm).
function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// Public holidays in all of Germany (makers are in Germany first, business.md).
function germanPublicHolidays(year) {
  const easter = easterSunday(year);
  return new Set([
    `${year}-01-01`, // New Year
    addDays(easter, -2), // Good Friday
    addDays(easter, 1), // Easter Monday
    `${year}-05-01`, // Labour Day
    addDays(easter, 39), // Ascension Day
    addDays(easter, 50), // Whit Monday
    `${year}-10-03`, // German Unity Day
    `${year}-12-25`, // Christmas Day
    `${year}-12-26`, // Boxing Day
  ]);
}

export function isWorkingDay(iso) {
  const weekday = toDate(iso).getUTCDay(); // 0 = Sunday, 6 = Saturday
  if (weekday === 0 || weekday === 6) return false;
  return !germanPublicHolidays(Number(iso.slice(0, 4))).has(iso);
}

// The first allowed deadline: the 3rd working day after today.
export function earliestDeadline(today) {
  let date = today;
  let workingDays = 0;
  while (workingDays < MIN_WORKING_DAYS) {
    date = addDays(date, 1);
    if (isWorkingDay(date)) workingDays += 1;
  }
  return date;
}

export function isDeadlineAllowed(deadline, today) {
  return isValidIsoDate(deadline) && deadline >= earliestDeadline(today);
}

// ---- Fields ----

const cleanText = (value) => {
  if (typeof value !== 'string') return null;
  const text = value.trim().slice(0, MAX_TEXT_LENGTH);
  return text === '' ? null : text;
};
const oneOf = (value, allowed) => (allowed.includes(value) ? value : null);

/**
 * Keeps only known fields with allowed values; anything else becomes null.
 * Used both for fields sent by the browser and for fields Archie returns.
 */
export function cleanQuoteFields(input) {
  const fields = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const scale = fields.scale;
  return {
    category: oneOf(fields.category, CATEGORIES),
    scale: Number.isInteger(scale) && scale >= 1 && scale <= MAX_SCALE ? scale : null,
    deadline: isValidIsoDate(fields.deadline) ? fields.deadline : null,
    budget_range: oneOf(fields.budget_range, BUDGET_RANGES),
    material_colour: cleanText(fields.material_colour),
    approximate_size: cleanText(fields.approximate_size),
    delivery_method: oneOf(fields.delivery_method, DELIVERY_METHODS),
    notes: cleanText(fields.notes),
  };
}

/**
 * Checks a set of fields against rules 2 and 3.
 * A deadline that is too early is removed, so the form shows it as missing.
 */
export function checkQuoteRequest({ fields, fileUploaded, today }) {
  const cleaned = cleanQuoteFields(fields);
  const deadlineTooEarly = cleaned.deadline !== null && !isDeadlineAllowed(cleaned.deadline, today);
  if (deadlineTooEarly) cleaned.deadline = null;

  const missingRequired = REQUIRED_FIELDS.filter((name) => cleaned[name] === null);
  return {
    fields: cleaned,
    missingRequired,
    deadlineTooEarly,
    earliestDeadline: earliestDeadline(today),
    readyToSend: missingRequired.length === 0 && fileUploaded === true,
  };
}
