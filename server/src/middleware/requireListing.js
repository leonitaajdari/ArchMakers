import { fail } from '../utils/fail.js';

// A maker account without a claimed listing (claim still waiting or rejected)
// can't use anything under /api/maker.
export function requireListing(req, res, next) {
  if (req.user.makerId) return next();
  fail(res, 403, 'no_listing', 'Your account has no claimed listing yet, so it cannot receive requests.');
}
