// The maker's plan (docs/flow-3.md). Mounted under /api/maker, behind requireRole('maker')
// and requireListing. The listing always comes from the session: ids, prices and dates in
// the body are never read.
import { Router } from 'express';
import { getPlanStatus } from '../services/plans/planStatus.js';
import { getPlanView } from '../services/plans/planView.js';
import { getStats } from '../services/plans/stats.js';
import { BILLING_PERIODS, buyPro, cancelPro } from '../services/plans/subscriptionActions.js';
import { fail } from '../utils/fail.js';

const router = Router();

// GET /api/maker/plan
router.get('/plan', (req, res) => {
  res.status(200).json({ plan: getPlanView(req.user.makerId) });
});

// GET /api/maker/stats — Pro only.
router.get('/stats', (req, res) => {
  const plan = getPlanStatus(req.user.makerId);
  if (!plan.isPro) return fail(res, 403, 'pro_only', 'Monthly stats are part of Pro.');
  res.status(200).json({ stats: getStats(req.user.makerId, plan) });
});

// POST /api/maker/subscription — pay for a period. Also used after a failed payment.
router.post('/subscription', (req, res) => {
  const { billing_period: billingPeriod, test_outcome: testOutcome = 'success' } = req.body ?? {};
  const fields = {};
  if (!BILLING_PERIODS.includes(billingPeriod)) fields.billing_period = 'Choose monthly or yearly.';
  if (!['success', 'fail'].includes(testOutcome)) fields.test_outcome = 'Choose succeeds or fails.';
  if (Object.keys(fields).length) return fail(res, 400, 'invalid_request', 'Please check the highlighted fields.', fields);

  const { result } = buyPro({ makerId: req.user.makerId, billingPeriod, testOutcome });
  if (result === 'unavailable') return fail(res, 503, 'payment_unavailable', "Payment isn't available yet.");
  if (result === 'already_paid') return fail(res, 409, 'already_paid', 'You already have a paid plan.');
  if (result === 'refused') return fail(res, 402, 'payment_refused', "The payment didn't go through. Nothing was charged.");
  res.status(201).json({ plan: getPlanView(req.user.makerId) });
});

// POST /api/maker/subscription/cancel
router.post('/subscription/cancel', (req, res) => {
  const { result } = cancelPro(req.user.makerId);
  if (result !== 'ok') return fail(res, 409, 'nothing_to_cancel', 'There is no paid plan to cancel.');
  res.status(200).json({ plan: getPlanView(req.user.makerId) });
});

export default router;
