import { Router } from 'express';
import { formatToday } from '../services/archie/archiePrompt.js';
import { askArchie, isArchieConfigured, reviewRequest } from '../services/archie/archieService.js';
import { validateArchieChat } from '../validators/archieChat.js';
import { validateArchieCheck } from '../validators/archieCheck.js';
import { cleanArchieReview, runFixedChecks } from '../validators/requestCheck.js';
import { checkQuoteRequest, todayInBerlin } from '../validators/quoteRequest.js';

const router = Router();

const UNAVAILABLE = 'Archie is not available right now. Please fill in the form yourself.';

// POST /api/archie — Archie reads the chat and fills the quote-request fields.
// Body: { messages: [{ role, content }], fields?, fileUploaded? }
// Reply: { message, fields, missing_required, ready_to_send }
router.post('/', async (req, res) => {
  if (!isArchieConfigured()) {
    return res.status(503).json({ error: 'archie_disabled', message: UNAVAILABLE });
  }

  const { value, error } = validateArchieChat(req.body);
  if (error) return res.status(400).json({ error: 'invalid_request', message: error });

  const now = new Date();
  const today = todayInBerlin(now);

  let reply;
  try {
    reply = await askArchie({
      messages: value.messages,
      fields: value.fields,
      fileUploaded: value.fileUploaded,
      today: formatToday(now),
    });
  } catch (err) {
    // Log the status and Anthropic's reason (e.g. "credit balance is too low"),
    // never the key or the chat.
    const reason = err.error?.error?.message ?? err.message;
    console.error('Archie request failed:', err.status ?? '', err.name, '-', reason);
    return res.status(502).json({ error: 'archie_failed', message: UNAVAILABLE });
  }
  // Declined, cut off, or an answer without a message: nothing usable to show
  if (typeof reply?.message !== 'string') return res.status(502).json({ error: 'archie_failed', message: UNAVAILABLE });

  // Never trust the model's own check: apply rules 2 and 3 again on the server.
  const checked = checkQuoteRequest({ fields: reply.fields, fileUploaded: value.fileUploaded, today });

  res.status(200).json({
    message: reply.message,
    fields: checked.fields,
    missing_required: checked.missingRequired,
    ready_to_send: checked.readyToSend,
  });
});

// POST /api/archie/check — "Check my request" (rule 16). Only warns, never blocks.
// Body: { fields, file?: { name, size } | null, lang?: 'en' | 'de' }
// Reply: { status: 'ok' | 'needs_changes', problems: [{ field, message, source, code? }],
//          archie: 'checked' | 'skipped' | 'unavailable' }
router.post('/check', async (req, res) => {
  const { value, error } = validateArchieCheck(req.body);
  if (error) return res.status(400).json({ error: 'invalid_request', message: error });

  const now = new Date();
  const fixed = runFixedChecks({ fields: value.fields, file: value.file, today: todayInBerlin(now) });

  // 1. The site's own checks. If they fail, fix those first: Archie isn't asked
  //    (saves a paid call and avoids two messages about the same field).
  if (!fixed.ok) {
    const problems = fixed.problems.map((p) => ({ ...p, source: 'site' }));
    return res.status(200).json(checkReply(problems, 'skipped'));
  }

  // 2. Archie. If it's off or fails, the fixed checks passed and that is the answer.
  if (!isArchieConfigured()) return res.status(200).json(checkReply([], 'unavailable'));

  let problems = null;
  try {
    const review = await reviewRequest({ fields: fixed.fields, file: value.file, lang: value.lang, today: formatToday(now) });
    problems = cleanArchieReview(review);
  } catch (err) {
    const reason = err.error?.error?.message ?? err.message;
    console.error('Archie check failed:', err.status ?? '', err.name, '-', reason);
  }
  if (problems === null) return res.status(200).json(checkReply([], 'unavailable'));

  res.status(200).json(checkReply(problems.map((p) => ({ ...p, source: 'archie' })), 'checked'));
});

function checkReply(problems, archie) {
  return { status: problems.length === 0 ? 'ok' : 'needs_changes', problems, archie };
}

export default router;
