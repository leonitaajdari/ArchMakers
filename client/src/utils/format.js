// Labels and formats shown on screen. Values match the database CHECKs
// (server/src/db/migrations/001_initial_schema.sql).

export const CATEGORY_LABELS = {
  '3d_printing': '3D printing',
  laser_cutting: 'Laser cutting',
  model_studio: 'Model-making studio',
};

export const BUDGET_LABELS = {
  under_100: 'Under €100',
  '100_250': '€100–250',
  '250_500': '€250–500',
  over_500: 'Over €500',
};

export const DELIVERY_LABELS = { ship: 'Shipping', pickup: 'Pickup' };
export const PRICE_LEVEL_LABELS = { low: 'Low', medium: 'Medium', high: 'High' };
export const LANGUAGE_LABELS = { de: 'German', en: 'English', sq: 'Albanian', mk: 'Macedonian' };
export const DECLINE_LABELS = {
  too_busy: 'Too busy',
  outside_scales: 'Outside my scales',
  budget_too_low: 'Budget too low',
  other: 'Other',
};

// 29500 → "€295"
export const formatEuro = (cents) =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100);

// "2026-12-16" → "Wed, 16 Dec 2026"
export const formatDate = (iso) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

// Today as "YYYY-MM-DD" in Berlin, the same day the server uses
export const todayInBerlin = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Berlin' });

// Whole days from today to a date: turnaround shown next to a delivery date
export function daysFromToday(iso) {
  const ms = Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${todayInBerlin()}T00:00:00Z`);
  return Math.round(ms / 864e5);
}

export function inDays(iso) {
  const days = daysFromToday(iso);
  if (days === 0) return 'today';
  if (days === 1) return 'in 1 day';
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

export const scaleLabel = (scale) => `1:${scale}`;

// "1:50–1:500", or null when the maker hasn't filled in the scales yet
export const scaleRange = ({ scaleFrom, scaleTo }) => (scaleFrom && scaleTo ? `${scaleLabel(scaleFrom)}–${scaleLabel(scaleTo)}` : null);

// A saved moment, "2026-12-16 23:30:00" in UTC, as a date in Berlin: "Thu, 17 Dec 2026"
const momentOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Berlin' };
const parseMoment = (utc) => new Date(`${utc.replace(' ', 'T')}Z`);
export const formatMoment = (utc) => parseMoment(utc).toLocaleDateString('en-GB', momentOptions);
export const formatMomentTime = (utc) =>
  parseMoment(utc).toLocaleString('en-GB', { ...momentOptions, hour: '2-digit', minute: '2-digit' });
export const isPast = (utc) => parseMoment(utc) < new Date();

// Rule 6, calculated by the API
export const rateLabel = (percent) => (percent === null ? 'No response rate yet' : `Answers ${percent}% of requests within 48 hours`);

// What became of a request, as the maker sees it
export const OUTCOME_LABELS = {
  new: 'New: send your quote',
  waiting: 'Quote sent',
  accepted: 'Accepted',
  not_selected: 'Not selected',
  declined: 'Declined',
};

// Rule 6: 48 hours to answer. Later still works, but lowers the response rate.
export const replyByText = (request) =>
  isPast(request.replyBy) ? `The 48 hours ended ${formatMomentTime(request.replyBy)}` : `Reply by ${formatMomentTime(request.replyBy)}`;
