// Maker side of Flow 1 (docs/flow-1.md) and declining (docs/flow-2.md, step 6).
// Mounted behind requireRole('maker') and requireListing.
// A maker works through their claimed listing (req.user.makerId), and only
// ever sees requests sent to that listing and their own quote.
import { Router } from 'express';
import { todayInBerlin } from '../validators/quoteRequest.js';
import { validateQuote } from '../validators/flowForms.js';
import { validateDecline } from '../validators/listing.js';
import { getMakerRequest, listMakerRequests } from '../services/requests/requestQueries.js';
import { declineRequest, submitQuote } from '../services/requests/quoteActions.js';
import { fail, notFound, parseId } from '../utils/fail.js';

const router = Router();

// Why an answer (quote or decline) isn't possible any more. All are 409.
const REFUSALS = {
  closed: ['request_closed', 'This request is closed: the architect already accepted a quote.'],
  already_quoted: ['already_quoted', 'You already sent a quote for this request.'],
  already_declined: ['already_declined', 'You already declined this request.'],
};
const refuse = (res, reason) => fail(res, 409, ...REFUSALS[reason]);

function whyClosed(request) {
  if (request.status !== 'open') return 'closed';
  if (request.myQuote) return 'already_quoted';
  if (request.myDecline) return 'already_declined';
  return null;
}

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
  const closed = whyClosed(request);
  if (closed) return refuse(res, closed);

  const { value, fields } = validateQuote(req.body, { today: todayInBerlin(), deadline: request.deadline });
  if (fields) return fail(res, 400, 'invalid_request', 'Please check the highlighted fields.', fields);

  const { result } = submitQuote({ requestId, makerId: req.user.makerId, ...value });
  if (result === 'not_found') return notFound(res);
  if (result !== 'ok') return refuse(res, result);

  res.status(201).json({ request: getMakerRequest(requestId, req.user.makerId) });
});

// POST /api/maker/requests/:id/decline — say no, with a reason.
router.post('/requests/:id/decline', (req, res) => {
  const requestId = parseId(req.params.id);
  const request = requestId && getMakerRequest(requestId, req.user.makerId);
  if (!request) return notFound(res);
  const closed = whyClosed(request);
  if (closed) return refuse(res, closed);

  const { value, fields } = validateDecline(req.body);
  if (fields) return fail(res, 400, 'invalid_request', 'Please check the highlighted fields.', fields);

  const { result } = declineRequest({ requestId, makerId: req.user.makerId, reason: value.reason });
  if (result === 'not_found') return notFound(res);
  if (result !== 'ok') return refuse(res, result);
  res.status(200).json({ request: getMakerRequest(requestId, req.user.makerId) });
});

export default router;
