// Maker side of Flow 1 (docs/flow-1.md). Mounted with requireRole('maker').
// A maker works through their claimed listing (req.user.makerId), and only
// ever sees requests sent to that listing and their own quote.
import { Router } from 'express';
import { todayInBerlin } from '../validators/quoteRequest.js';
import { validateQuote } from '../validators/flowForms.js';
import { getMakerRequest, listMakerRequests } from '../services/requests/requestQueries.js';
import { submitQuote } from '../services/requests/quoteActions.js';
import { fail, notFound, parseId } from '../utils/fail.js';

const router = Router();

// A maker account without a claimed listing can't receive requests.
router.use((req, res, next) => {
  if (!req.user.makerId) {
    return fail(res, 403, 'no_listing', 'Your account has no claimed listing yet, so it cannot receive requests.');
  }
  next();
});

// GET /api/maker/requests — my inbox.
router.get('/requests', (req, res) => {
  res.status(200).json({ requests: listMakerRequests(req.user.makerId) });
});

// GET /api/maker/requests/:id — a request sent to me, with my own quote only.
router.get('/requests/:id', (req, res) => {
  const requestId = parseId(req.params.id);
  const request = requestId && getMakerRequest(requestId, req.user.makerId);
  if (!request) return notFound(res);
  res.status(200).json({ request });
});

// POST /api/maker/requests/:id/quote — send my quote.
router.post('/requests/:id/quote', (req, res) => {
  const requestId = parseId(req.params.id);
  const request = requestId && getMakerRequest(requestId, req.user.makerId);
  if (!request) return notFound(res);
  // Say "closed" before complaining about fields: fixing the fields wouldn't help.
  if (request.status !== 'open') return fail(res, 409, 'request_closed', 'This request is closed: the architect already accepted a quote.');
  if (request.myQuote) return fail(res, 409, 'already_quoted', 'You already sent a quote for this request.');

  const { value, fields } = validateQuote(req.body, { today: todayInBerlin(), deadline: request.deadline });
  if (fields) return fail(res, 400, 'invalid_request', 'Please check the highlighted fields.', fields);

  const { result } = submitQuote({ requestId, makerId: req.user.makerId, ...value });
  if (result === 'not_found') return notFound(res);
  if (result === 'closed') return fail(res, 409, 'request_closed', 'This request is closed: the architect already accepted a quote.');
  if (result === 'already_quoted') return fail(res, 409, 'already_quoted', 'You already sent a quote for this request.');

  res.status(201).json({ request: getMakerRequest(requestId, req.user.makerId) });
});

export default router;
