// The site's own fixed checks for "Check my request" (docs/rules-and-flows.md,
// rule 16). They run before Archie and also when Archie is switched off.
// Plain code, no AI: rule 2 (required fields and file), rule 3 (deadline)
// and the file type from Flow A step 5.
import { checkQuoteRequest } from './quoteRequest.js';
import { CHECK_FIELDS } from '../services/archie/archieCheckSchema.js';

export const ALLOWED_FILE_TYPES = ['stl', 'obj', '3mf'];

const FIELD_LABELS = {
  category: 'type of model',
  scale: 'scale',
  deadline: 'deadline',
  budget_range: 'budget range',
};

// "site-model.STL" → "stl"; no dot → ""
export function fileExtension(name) {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
}

// "2026-12-15" → "Tuesday, 15 December 2026"
function formatDate(iso) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function checkFile(file) {
  if (!file || typeof file.name !== 'string' || file.name.trim() === '') {
    return { field: 'file', code: 'file_missing', message: 'Upload your 3D file (STL, OBJ or 3MF).' };
  }
  if (!ALLOWED_FILE_TYPES.includes(fileExtension(file.name.trim()))) {
    return {
      field: 'file',
      code: 'file_type',
      message: `"${file.name}" is not an STL, OBJ or 3MF file. Export the model in one of these formats.`,
    };
  }
  if (file.size === 0) {
    return { field: 'file', code: 'file_empty', message: `"${file.name}" is empty. Upload the file again.` };
  }
  return null;
}

/**
 * Runs the fixed checks on a filled quote request.
 *
 * @param {object} input
 * @param {object} input.fields  the form fields (cleaned again here)
 * @param {{ name: string, size: number } | null} input.file  the uploaded file, or null
 * @param {string} input.today   today in Berlin, "YYYY-MM-DD" (todayInBerlin)
 * @returns {{ fields: object, problems: { field: string, code: string, message: string }[], ok: boolean }}
 */
export function runFixedChecks({ fields, file, today }) {
  const checked = checkQuoteRequest({ fields, fileUploaded: true, today });
  const problems = [];

  const fileProblem = checkFile(file);
  if (fileProblem) problems.push(fileProblem);

  for (const name of checked.missingRequired) {
    // A deadline that is too early gets its own, clearer message below.
    if (name === 'deadline' && checked.deadlineTooEarly) continue;
    problems.push({ field: name, code: 'required_missing', message: `Add the ${FIELD_LABELS[name]}.` });
  }

  if (checked.deadlineTooEarly) {
    problems.push({
      field: 'deadline',
      code: 'deadline_too_early',
      message: `Makers need at least 3 working days. The earliest deadline is ${formatDate(checked.earliestDeadline)}.`,
    });
  }

  return { fields: checked.fields, problems, ok: problems.length === 0 };
}

// ---- Archie's part of the check ----

export const MAX_PROBLEMS = 5; // rule 16
const MAX_MESSAGE_LENGTH = 300;

/**
 * Cleans Archie's reply before the browser sees it: never trust the model's
 * output as it is. Keeps known fields only, one problem per field, at most 5.
 * Returns the list of problems ([] = ok), or null if the reply is unusable.
 */
export function cleanArchieReview(review) {
  if (!review || typeof review !== 'object' || !Array.isArray(review.problems)) return null;
  if (review.status === 'ok') return [];
  if (review.status !== 'needs_changes') return null;

  const problems = [];
  const seen = new Set();
  for (const problem of review.problems) {
    if (!problem || !CHECK_FIELDS.includes(problem.field) || seen.has(problem.field)) continue;
    const message = typeof problem.message === 'string' ? problem.message.trim().slice(0, MAX_MESSAGE_LENGTH) : '';
    if (message === '') continue;
    seen.add(problem.field);
    problems.push({ field: problem.field, message });
    if (problems.length === MAX_PROBLEMS) break;
  }
  return problems;
}
