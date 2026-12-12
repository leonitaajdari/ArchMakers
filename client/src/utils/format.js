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
