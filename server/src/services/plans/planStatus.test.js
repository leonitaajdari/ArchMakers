// Pro or Free, decided only by dates (docs/flow-3.md, step 1). Pure: no database rows needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planFrom } from './planStatus.js';

const row = (billing_period, status, start, end, extra = {}) => ({
  id: 1, billing_period, status, current_period_start: start, current_period_end: end, cancel_at_period_end: 0, payment_failed_at: null, ...extra,
});
const JAN = '2027-01-01 00:00:00';
const FEB = '2027-02-01 00:00:00';
const MAR = '2027-03-01 00:00:00';

test('no rows = Free; Pro up to the last second of a period, then Free', () => {
  assert.equal(planFrom([], JAN).isPro, false);
  const trial = [row('trial', 'trialing', JAN, FEB)];
  assert.equal(planFrom(trial, '2027-01-31 23:59:59').isPro, true);
  assert.equal(planFrom(trial, FEB).isPro, false);
  assert.equal(planFrom(trial, FEB).lastProEnd, FEB);
});

test('the offer appears in the last 14 days of the trial, unless a paid plan is waiting', () => {
  const trial = row('trial', 'trialing', JAN, FEB);
  assert.equal(planFrom([trial], '2027-01-17 00:00:00').trialEnding, false);
  assert.equal(planFrom([trial], '2027-01-19 00:00:00').trialEnding, true);
  const both = planFrom([trial, row('monthly', 'active', FEB, MAR)], '2027-01-19 00:00:00');
  assert.equal(both.trialEnding, false);
  assert.equal(both.current.billing_period, 'trial');
  assert.equal(both.next.billing_period, 'monthly');
  assert.equal(both.proUntil, MAR);
});

test('a cancelled plan stays Pro until its end', () => {
  const plan = [row('monthly', 'active', JAN, FEB, { cancel_at_period_end: 1 })];
  assert.equal(planFrom(plan, '2027-01-31 00:00:00').isPro, true);
  assert.equal(planFrom(plan, '2027-01-31 00:00:00').paidPlan, null); // can buy again
  assert.equal(planFrom(plan, FEB).isPro, false);
});

test('after a failed payment: Pro for exactly 7 days', () => {
  const failed = [row('monthly', 'past_due', JAN, FEB, { payment_failed_at: FEB })];
  assert.equal(planFrom(failed, '2027-02-07 00:00:00').isPro, true); // day 6
  assert.equal(planFrom(failed, '2027-02-07 00:00:00').paymentProblem.payBy, '2027-02-08 00:00:00');
  assert.equal(planFrom(failed, '2027-02-08 00:00:00').isPro, false);
  assert.equal(planFrom(failed, '2027-02-09 00:00:00').paymentProblem, null); // day 8: simply Free
});
