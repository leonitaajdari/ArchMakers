// Buying and cancelling Pro (docs/flow-3.md, steps 4–6).
import { connectDatabase } from '../../config/database.js';
import { utcNow } from '../../utils/time.js';
import { chargeTestPayment, isPaymentAvailable } from '../billing/testPayment.js';
import { getSubscriptionRows, planFrom } from './planStatus.js';

// In cents, by the listing's country (Flow C step 3). The only place a price comes
// from: a price sent by the browser is never read.
const PRICES = {
  DE: { monthly: 29_00, yearly: 290_00 },
  MK: { monthly: 9_00, yearly: 90_00 },
  XK: { monthly: 9_00, yearly: 90_00 },
};
export const BILLING_PERIODS = ['monthly', 'yearly'];

export const priceFor = (makerId, billingPeriod) =>
  PRICES[connectDatabase().prepare('SELECT country FROM makers WHERE id = ?').get(makerId).country][billingPeriod];

// 'floor' keeps month ends right: 31 Jan + 1 month = 28 Feb, not 3 March.
export const periodEnd = (start, billingPeriod) =>
  connectDatabase()
    .prepare("SELECT datetime(?, ?, 'floor') AS end")
    .get(start, billingPeriod === 'yearly' ? '+12 months' : '+1 month').end;

// When a new paid period would begin:
//   payment problem → where the unpaid period ended (the 7 days are part of the new period)
//   on Pro          → when everything already granted ends, so no free day is lost
//   on Free         → now
export function nextPeriodStart(plan, now) {
  if (plan.paymentProblem) return plan.current.current_period_end;
  return plan.proUntil ?? now;
}

/**
 * Check, pay and save in ONE immediate transaction, so two clicks at once can't
 * pay twice: the second one waits, then finds the paid plan.
 * (A real provider answers later, by webhook. This will then need a "payment
 * started" row, because a transaction must not stay open during a network call.)
 * @returns {{ result: 'ok' | 'unavailable' | 'already_paid' | 'refused' }}
 */
export function buyPro({ makerId, billingPeriod, testOutcome }) {
  if (!isPaymentAvailable()) return { result: 'unavailable' };
  const db = connectDatabase();
  return db
    .transaction(() => {
      const now = utcNow();
      const plan = planFrom(getSubscriptionRows(makerId), now);
      if (plan.paidPlan) return { result: 'already_paid' };
      if (!chargeTestPayment({ outcome: testOutcome })) return { result: 'refused' }; // nothing saved

      const start = nextPeriodStart(plan, now);
      // The new row takes over from a row whose payment failed
      db.prepare("UPDATE subscriptions SET status = 'expired' WHERE maker_id = ? AND status = 'past_due'").run(makerId);
      db.prepare(
        `INSERT INTO subscriptions (maker_id, billing_period, price_cents, status, current_period_start, current_period_end)
         VALUES (?, ?, ?, 'active', ?, ?)`,
      ).run(makerId, billingPeriod, priceFor(makerId, billingPeriod), start, periodEnd(start, billingPeriod));
      return { result: 'ok' };
    })
    .immediate();
}

/** Rule 12: Pro stays until the end of the paid period. Dates and status don't change. */
export function cancelPro(makerId) {
  const db = connectDatabase();
  return db
    .transaction(() => {
      const { paidPlan } = planFrom(getSubscriptionRows(makerId), utcNow());
      if (!paidPlan) return { result: 'nothing_to_cancel' };
      db.prepare('UPDATE subscriptions SET cancel_at_period_end = 1 WHERE id = ?').run(paidPlan.id);
      return { result: 'ok' };
    })
    .immediate();
}
