// Admin only: mounted with requireRole('admin') in app.js, so every route here is closed to others.
import { Router } from 'express';
import { approveClaim, getClaimForAdmin, listPendingClaims, rejectClaim } from '../services/makers/claimActions.js';
import { listClaimedMakers, setVerified } from '../services/makers/verified.js';
import { fail, notFound, parseId } from '../utils/fail.js';

const router = Router();

// ---- Claims (docs/flow-2.md, step 3) ----

router.get('/claims', (req, res) => {
  res.status(200).json({ claims: listPendingClaims() });
});

const decide = (action) => (req, res) => {
  const claimId = parseId(req.params.id);
  const { result } = claimId ? action(claimId) : { result: 'not_found' };
  if (result === 'not_found') return notFound(res, 'Claim not found.');
  if (result === 'decided') return fail(res, 409, 'already_decided', 'This claim was already decided.');
  if (result === 'claimed') return fail(res, 409, 'already_claimed', 'This listing has already been claimed.');
  res.status(200).json({ claim: getClaimForAdmin(claimId) });
};

router.post('/claims/:id/approve', decide(approveClaim));
router.post('/claims/:id/reject', decide(rejectClaim));

// ---- Verified badge (docs/flow-3.md, step 4b) ----

router.get('/makers', (req, res) => {
  res.status(200).json({ makers: listClaimedMakers() });
});

router.put('/makers/:id/verified', (req, res) => {
  const makerId = parseId(req.params.id);
  if (!makerId) return notFound(res, 'Company not found.');
  const verified = req.body?.verified;
  if (typeof verified !== 'boolean') {
    return fail(res, 400, 'invalid_request', 'Please check the highlighted fields.', { verified: 'Choose yes or no.' });
  }
  const { result, maker } = setVerified(makerId, verified);
  if (result === 'not_found') return notFound(res, 'Company not found.');
  if (result === 'criteria') return fail(res, 409, 'criteria_not_met', "This listing doesn't meet all four criteria yet.");
  res.status(200).json({ maker });
});

export default router;
