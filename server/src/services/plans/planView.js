// Everything the "My plan" page shows (docs/flow-3.md, step 1).
import { countMissedRequests } from '../requests/requestQueries.js';
import { getVerification } from '../makers/verified.js';
import { isPaymentAvailable } from '../billing/testPayment.js';
import { utcNow } from '../../utils/time.js';
import { countRequestsThisMonth } from './freeLimit.js';
import { FREE_PHOTOS, FREE_REQUESTS_PER_MONTH, getPlanStatus } from './planStatus.js';
import { BILLING_PERIODS, nextPeriodStart, periodEnd, priceFor } from './subscriptionActions.js';

const toPeriod = (row) =>
  row && {
    billingPeriod: row.billing_period,
    priceCents: row.price_cents,
    startsAt: row.current_period_start,
    endsAt: row.current_period_end,
    cancelled: row.cancel_at_period_end === 1,
  };

export function getPlanView(makerId) {
  const now = utcNow();
  const plan = getPlanStatus(makerId, now);
  const start = nextPeriodStart(plan, now);
  return {
    level: plan.isPro ? 'pro' : 'free',
    current: toPeriod(plan.current),
    next: toPeriod(plan.next),
    proUntil: plan.proUntil,
    trialEnding: plan.trialEnding,
    paymentProblem: plan.paymentProblem,
    canCancel: plan.paidPlan !== null,
    canBuy: plan.paidPlan === null,
    payment: { available: isPaymentAvailable(), test: isPaymentAvailable() },
    // What each choice costs and which days it covers, so the page never calculates prices or dates
    offers: BILLING_PERIODS.map((billingPeriod) => ({
      billingPeriod,
      priceCents: priceFor(makerId, billingPeriod),
      startsAt: start,
      endsAt: periodEnd(start, billingPeriod),
    })),
    requests: {
      received: countRequestsThisMonth(makerId, now),
      missed: plan.isPro ? 0 : countMissedRequests(makerId, plan.lastProEnd, now),
      freeLimit: FREE_REQUESTS_PER_MONTH,
    },
    freePhotos: FREE_PHOTOS,
    verification: getVerification(makerId),
  };
}
