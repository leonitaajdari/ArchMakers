// A maker's own claims (docs/flow-2.md, step 2). Mounted with requireRole('maker').
// The first claim is made together with the account: POST /api/auth/register-maker.
import { Router } from 'express';
import { claimAgain, getLatestClaim } from '../services/makers/claimActions.js';
import { fail, notFound } from '../utils/fail.js';

const router = Router();

// GET /api/claims/mine — my latest claim, or null.
router.get('/mine', (req, res) => {
  res.status(200).json({ claim: getLatestClaim(req.user.id) });
});

// POST /api/claims — claim another listing after a rejection.
router.post('/', (req, res) => {
  const slug = req.body?.slug;
  if (typeof slug !== 'string' || slug === '') {
    return fail(res, 400, 'invalid_request', 'Open a company page to claim it.', { slug: 'Choose a company.' });
  }
  const { result } = claimAgain({ slug, userId: req.user.id });
  if (result === 'not_found') return notFound(res, 'Company not found.');
  if (result === 'has_listing') return fail(res, 409, 'has_listing', 'Your account already has a listing.');
  if (result === 'pending') return fail(res, 409, 'claim_pending', 'You already have a claim waiting.');
  if (result === 'claimed') return fail(res, 409, 'already_claimed', 'This listing has already been claimed.');
  res.status(201).json({ claim: getLatestClaim(req.user.id) });
});

export default router;
