// Architect side of Flow 1 (docs/flow-1.md). Mounted with requireRole('architect'),
// so every handler here already knows req.user is a signed-in architect.
import { Router } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { todayInBerlin } from '../validators/quoteRequest.js';
import { validateNewRequest } from '../validators/flowForms.js';
import { validateDraftInput } from '../validators/requestDraft.js';
import { removeStoredFile, uploadModelFile } from '../services/uploads.js';
import {
  countRequestsToday,
  createRequest,
  findMatchingMakers,
  getArchitectRequest,
  listArchitectRequests,
} from '../services/requests/requestQueries.js';
import { acceptQuote } from '../services/requests/quoteActions.js';
import { draftRequestNotes, DraftUnavailableError } from '../services/requestDraft/requestDraftService.js';
import { notifyQuoteAccepted } from '../services/email/quoteAcceptedEmail.js';
import { fail, notFound, parseId } from '../utils/fail.js';

const router = Router();
const MAX_REQUESTS_PER_DAY = 10; // rule 4

// Rule 4: checked before the upload, so a blocked request never writes a file.
function limitRequestsPerDay(req, res, next) {
  if (countRequestsToday(req.user.id) >= MAX_REQUESTS_PER_DAY) {
    return fail(res, 429, 'daily_limit', `You've sent ${MAX_REQUESTS_PER_DAY} requests today. Try again tomorrow.`);
  }
  next();
}

// Runs multer and turns its errors into our 400 shape.
function receiveFile(req, res, next) {
  uploadModelFile(req, res, (err) => {
    if (!err) return next();
    if (req.file) removeStoredFile(req.file.filename);
    if (err instanceof multer.MulterError) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? `The file is larger than ${env.maxUploadMb} MB. Export a lighter version of the model.`
          : 'Upload one 3D file in the "file" field.';
      return fail(res, 400, 'invalid_request', 'Please check the highlighted fields.', { file: message });
    }
    next(err);
  });
}

// POST /api/requests — create a request and send it to 1–5 makers.
router.post('/', limitRequestsPerDay, receiveFile, (req, res) => {
  const { value, fields } = validateNewRequest(req.body, req.file, todayInBerlin());
  const problems = fields ?? {};

  // Rule 5: every chosen maker must be claimed and match category, scale and minimum order.
  if (!problems.makers && !problems.category && !problems.scale) {
    const matching = new Set(findMatchingMakers({ category: value.category, scale: value.scale }).map((m) => m.id));
    if (!value.makerIds.every((id) => matching.has(id))) {
      problems.makers = `One of the chosen makers doesn't offer this type of model at 1:${value.scale}. Choose from the list.`;
    } else if (!problems.budget_range) {
      const inBudget = new Set(
        findMatchingMakers({ category: value.category, scale: value.scale, budget: value.budget_range }).map((m) => m.id),
      );
      if (!value.makerIds.every((id) => inBudget.has(id))) {
        problems.makers = "One of the chosen makers doesn't take this budget. Choose from the list.";
      }
    }
  }

  if (Object.keys(problems).length) {
    if (req.file) removeStoredFile(req.file.filename); // nothing saved, so don't keep the file
    return fail(res, 400, 'invalid_request', 'Please check the highlighted fields.', problems);
  }

  let created;
  try {
    created = createRequest(req.user.id, value, req.file); // architect_id always from the session
  } catch (error) {
    removeStoredFile(req.file.filename);
    throw error;
  }
  if (created.fullMakerName) {
    removeStoredFile(req.file.filename);
    return fail(res, 400, 'invalid_request', 'Please check the highlighted fields.', {
      makers: `${created.fullMakerName} isn't available right now. Choose another maker.`, // rule 7
    });
  }
  res.status(201).json({ id: created.id });
});

// POST /api/requests/draft — "Draft with AI" (rule 19). Suggests a text for the
// notes field of the unsaved form. Saves nothing and sends nothing to makers.
router.post('/draft', async (req, res) => {
  const { value, fields } = validateDraftInput(req.body);
  if (fields) return fail(res, 400, 'invalid_request', 'Please check the highlighted fields.', fields);

  try {
    res.status(200).json({ draft: await draftRequestNotes(value) });
  } catch (error) {
    if (!(error instanceof DraftUnavailableError)) throw error;
    console.error(`AI draft unavailable: ${error.message}`);
    fail(res, 503, 'draft_unavailable', 'AI drafting is unavailable right now. You can still edit and submit your request.');
  }
});

// GET /api/requests — my requests only.
router.get('/', (req, res) => {
  res.status(200).json({ requests: listArchitectRequests(req.user.id) });
});

// GET /api/requests/:id — my request with all quotes. Someone else's id → 404.
router.get('/:id', (req, res) => {
  const requestId = parseId(req.params.id);
  const request = requestId && getArchitectRequest(requestId, req.user.id);
  if (!request) return notFound(res);
  res.status(200).json({ request });
});

// POST /api/requests/:id/quotes/:makerId/accept — accept one quote (rule 18).
router.post('/:id/quotes/:makerId/accept', (req, res) => {
  const requestId = parseId(req.params.id);
  const makerId = parseId(req.params.makerId);
  if (!requestId) return notFound(res);
  if (!makerId) return notFound(res, "This quote isn't on your request.");

  const { result, acceptedMakerName } = acceptQuote({ requestId, makerId, architectId: req.user.id });
  if (result === 'not_found') return notFound(res);
  if (result === 'quote_not_found') return notFound(res, "This quote isn't on your request.");
  if (result === 'already_accepted') {
    const who = acceptedMakerName ? ` from ${acceptedMakerName}` : '';
    return fail(res, 409, 'already_accepted', `You already accepted a quote${who} for this request.`);
  }
  res.status(200).json({ request: getArchitectRequest(requestId, req.user.id) });

  // The acceptance is saved. Not awaited: the architect doesn't wait for the
  // email provider, and notifyQuoteAccepted handles its own errors.
  notifyQuoteAccepted(requestId);
});

export default router;
