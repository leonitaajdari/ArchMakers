import { Router } from 'express';
import { formatToday } from '../services/archie/archiePrompt.js';
import { askArchie, isArchieConfigured } from '../services/archie/archieService.js';
import { validateArchieChat } from '../validators/archieChat.js';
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
  if (!reply) return res.status(502).json({ error: 'archie_failed', message: UNAVAILABLE });

  // Never trust the model's own check: apply rules 2 and 3 again on the server.
  const checked = checkQuoteRequest({ fields: reply.fields, fileUploaded: value.fileUploaded, today });

  res.status(200).json({
    message: reply.message,
    fields: checked.fields,
    missing_required: checked.missingRequired,
    ready_to_send: checked.readyToSend,
  });
});

export default router;
