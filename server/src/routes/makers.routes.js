// GET /api/makers?category=&scale= — architect only.
// The makers an architect can choose on the request form (rule 5: claimed,
// offers the category, and works at the scale).
import { Router } from 'express';
import { CATEGORIES } from '../validators/quoteRequest.js';
import { findMatchingMakers } from '../services/requests/requestQueries.js';
import { fail } from '../utils/fail.js';

const router = Router();

router.get('/', (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const scaleText = typeof req.query.scale === 'string' ? req.query.scale.trim() : '';
  const fields = {};
  if (!CATEGORIES.includes(category)) fields.category = 'Choose the type of model first.';
  if (scaleText !== '' && !/^[1-9]\d{0,4}$/.test(scaleText)) fields.scale = 'Enter the scale as a number, e.g. 200 for 1:200.';
  if (Object.keys(fields).length) return fail(res, 400, 'invalid_request', 'Please check the highlighted fields.', fields);

  res.status(200).json({ makers: findMatchingMakers({ category, scale: scaleText ? Number(scaleText) : null }) });
});

export default router;
