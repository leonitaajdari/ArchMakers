// Checks the body of POST /api/archie/check before anything else runs.
import { cleanQuoteFields } from './quoteRequest.js';

export const LANGUAGES = ['en', 'de'];
const MAX_FILE_NAME_LENGTH = 255; // longest file name Windows and macOS allow

/**
 * Body: { fields: {...}, file?: { name, size } | null, lang?: 'en' | 'de' }
 * The file is only its name and size in bytes, not the file itself.
 * Returns { value } when valid, or { error } with a short reason.
 */
export function validateArchieCheck(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Body must be a JSON object.' };
  const { fields, file = null, lang = 'en' } = body;

  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
    return { error: 'fields must be an object.' };
  }
  if (!LANGUAGES.includes(lang)) return { error: 'lang must be "en" or "de".' };

  if (file !== null) {
    if (typeof file !== 'object' || Array.isArray(file)) return { error: 'file must be an object or null.' };
    if (typeof file.name !== 'string' || file.name.length > MAX_FILE_NAME_LENGTH) {
      return { error: `file.name must be text of at most ${MAX_FILE_NAME_LENGTH} characters.` };
    }
    if (!Number.isInteger(file.size) || file.size < 0) {
      return { error: 'file.size must be the size in bytes (a whole number, 0 or more).' };
    }
  }

  return {
    value: {
      fields: cleanQuoteFields(fields),
      file: file === null ? null : { name: file.name.trim(), size: file.size },
      lang,
    },
  };
}
