// GET /api/makers?category=&scale=&budget= — architect only.
// The makers an architect can choose on the request form (rule 5: claimed,
// offers the category, works at the scale, and takes orders in this budget),
// Pro makers first (Flow C step 4).
import { Router } from 'express';
import { BUDGET_RANGES, CATEGORIES } from '../validators/quoteRequest.js';
import { listMakersForArchitect } from '../services/requests/requestQueries.js';
import { fail } from '../utils/fail.js';

const router = Router();

router.get('/', (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const scaleText = typeof req.query.scale === 'string' ? req.query.scale.trim() : '';
  const fields = {};
  if (!CATEGORIES.includes(category)) fields.category = 'Choose the type of model first.';
  if (scaleText !== '' && !/^[1-9]\d{0,4}$/.test(scaleText)) fields.scale = 'Enter the scale as a number, e.g. 200 for 1:200.';
  const budget = req.query.budget || null; // optional: not chosen yet
  if (budget !== null && !BUDGET_RANGES.includes(budget)) fields.budget_range = 'Choose a budget range.';
  if (Object.keys(fields).length) return fail(res, 400, 'invalid_request', 'Please check the highlighted fields.', fields);

  res.status(200).json({ makers: listMakersForArchitect({ category, scale: scaleText ? Number(scaleText) : null, budget }) });
});

export default router;
