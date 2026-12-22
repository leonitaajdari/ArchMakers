// Development command: plays what a payment provider and the calendar would do
// (docs/flow-3.md, step 6). It moves the dates of ONE listing's plan, because
// waiting three months for a trial to end is no way to test.
//
//   npm run plan:simulate -- <maker email or slug> <event>
//
// Refuses to run in production.
import { fileURLToPath } from 'node:url';
import { connectDatabase, closeDatabase } from '../../config/database.js';
import { env } from '../../config/env.js';
import { addDays, addSeconds, secondsBetween, utcNow } from '../../utils/time.js';
import { findPaidPlan, GRACE_DAYS, getPlanStatus, getSubscriptionRows } from './planStatus.js';
import { periodEnd } from './subscriptionActions.js';

// Shifts every date of the listing's plan, so all periods keep their length and order
function shift(db, makerId, seconds) {
  const save = db.prepare(
    'UPDATE subscriptions SET current_period_start = ?, current_period_end = ?, payment_failed_at = ? WHERE id = ?',
  );
  for (const row of getSubscriptionRows(makerId)) {
    save.run(
      addSeconds(row.current_period_start, seconds),
      addSeconds(row.current_period_end, seconds),
      row.payment_failed_at && addSeconds(row.payment_failed_at, seconds),
      row.id,
    );
  }
}
const moveEndTo = (db, makerId, row, moment) => shift(db, makerId, secondsBetween(row.current_period_end, moment));

function need(row, what) {
  if (!row) throw new Error(`This listing has no ${what}.`);
  return row;
}
const trialOf = (makerId) => need(getSubscriptionRows(makerId).find((r) => r.billing_period === 'trial'), 'trial');
const paidPlanOf = (makerId) => need(findPaidPlan(getSubscriptionRows(makerId), utcNow()), 'paid plan that renews');

export const EVENTS = {
  'trial-ending': (db, id) => moveEndTo(db, id, trialOf(id), addDays(utcNow(), 10)),
  'trial-ended': (db, id) => moveEndTo(db, id, trialOf(id), addSeconds(utcNow(), -60)),
  // The provider charged the next period successfully
  renewed(db, id) {
    const row = paidPlanOf(id);
    const now = utcNow();
    moveEndTo(db, id, row, now);
    db.prepare("UPDATE subscriptions SET status = 'expired' WHERE id = ?").run(row.id);
    db.prepare(
      `INSERT INTO subscriptions (maker_id, billing_period, price_cents, status, current_period_start, current_period_end)
       VALUES (?, ?, ?, 'active', ?, ?)`,
    ).run(id, row.billing_period, row.price_cents, now, periodEnd(now, row.billing_period));
  },
  // The provider could not charge the next period
  'payment-failed'(db, id) {
    const row = paidPlanOf(id);
    const now = utcNow();
    moveEndTo(db, id, row, now);
    db.prepare("UPDATE subscriptions SET status = 'past_due', payment_failed_at = ? WHERE id = ?").run(now, row.id);
  },
  'grace-ended'(db, id) {
    const row = need(getSubscriptionRows(id).find((r) => r.status === 'past_due'), 'failed payment');
    shift(db, id, secondsBetween(row.payment_failed_at, addDays(utcNow(), -GRACE_DAYS)) - 60);
  },
  // A cancelled plan reaches its last day
  'period-ended'(db, id) {
    const last = getSubscriptionRows(id).filter((r) => r.billing_period !== 'trial' && r.status === 'active').at(-1);
    moveEndTo(db, id, need(last, 'paid plan'), addSeconds(utcNow(), -60));
  },
};

export function simulate(who, event) {
  if (env.isProduction) throw new Error('plan:simulate never runs in production.');
  if (!Object.hasOwn(EVENTS, event ?? '')) throw new Error(`Choose an event: ${Object.keys(EVENTS).join(', ')}`);
  const db = connectDatabase();
  const maker = db
    .prepare('SELECT m.id, m.name FROM makers m LEFT JOIN users u ON u.id = m.owner_user_id WHERE m.slug = @who OR u.email = @who')
    .get({ who: who ?? '' });
  if (!maker) throw new Error('No listing with this owner email or slug.');
  db.transaction(() => EVENTS[event](db, maker.id)).immediate();
  const plan = getPlanStatus(maker.id);
  return `${maker.name}: ${event}. Now on ${plan.isPro ? `Pro until ${plan.proUntil} UTC` : 'Free'}.`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    console.log(simulate(process.argv[2], process.argv[3]));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    closeDatabase();
  }
}
