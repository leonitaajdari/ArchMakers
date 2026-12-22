// Is a listing on Pro or Free right now? (docs/flow-3.md, steps 1 and 6)
// Nothing is stored and no nightly job is needed: the dates in `subscriptions`
// decide, every time someone asks.
import { connectDatabase } from '../../config/database.js';
import { addDays, utcNow } from '../../utils/time.js';

export const FREE_PHOTOS = 3;
export const FREE_REQUESTS_PER_MONTH = 3; // rule 7
export const GRACE_DAYS = 7; // Flow C step 6
const TRIAL_ENDING_DAYS = 14;

// When a period stops giving Pro. A failed payment adds 7 days from the failure.
function accessEnd(row) {
  if (row.status !== 'past_due' || !row.payment_failed_at) return row.current_period_end;
  const graceEnd = addDays(row.payment_failed_at, GRACE_DAYS);
  return graceEnd > row.current_period_end ? graceEnd : row.current_period_end;
}

// A paid plan that will go on: not cancelled, no payment problem, not over yet.
// It may also still be waiting for the trial to end.
export const findPaidPlan = (rows, now) =>
  rows.find((r) => r.billing_period !== 'trial' && r.status === 'active' && !r.cancel_at_period_end && r.current_period_end > now) ?? null;

/**
 * Pure calculation, so tests can pass any rows and any moment.
 * @param {object[]} rows  all `subscriptions` rows of ONE listing
 * @param {string} now     "YYYY-MM-DD HH:MM:SS" in UTC
 */
export function planFrom(rows, now) {
  // `expired` = the next row took over
  const live = rows
    .filter((row) => row.status !== 'expired' && accessEnd(row) > now)
    .sort((a, b) => a.current_period_start.localeCompare(b.current_period_start));
  const current = live.filter((row) => row.current_period_start <= now).at(-1) ?? null;
  const next = live.find((row) => row.current_period_start > now) ?? null;
  const ends = live.map(accessEnd).sort();
  const pastEnds = rows.map(accessEnd).filter((end) => end <= now).sort();

  return {
    isPro: current !== null,
    current,
    next,
    proUntil: current ? ends.at(-1) : null, // includes a paid period waiting behind the trial
    lastProEnd: pastEnds.at(-1) ?? null,
    paidPlan: findPaidPlan(rows, now),
    paymentProblem:
      current?.status === 'past_due' ? { failedAt: current.payment_failed_at, payBy: accessEnd(current) } : null,
    trialEnding: current?.billing_period === 'trial' && !next && current.current_period_end <= addDays(now, TRIAL_ENDING_DAYS),
  };
}

export const getSubscriptionRows = (makerId) =>
  connectDatabase().prepare('SELECT * FROM subscriptions WHERE maker_id = ? ORDER BY id').all(makerId);

export const getPlanStatus = (makerId, now = utcNow()) => planFrom(getSubscriptionRows(makerId), now);

// The same for many listings with one query, instead of one query per listing (N+1).
export function getProMakerIds(makerIds, now = utcNow()) {
  const rows = connectDatabase()
    .prepare('SELECT * FROM subscriptions WHERE maker_id IN (SELECT value FROM json_each(?))')
    .all(JSON.stringify(makerIds));
  return new Set(makerIds.filter((id) => planFrom(rows.filter((row) => row.maker_id === id), now).isPro));
}
