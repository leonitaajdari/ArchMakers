// "Draft with AI" (rule 19): asks the provider for a draft, with a time limit,
// and checks the answer. It never saves anything.
import { env } from '../../config/env.js';
import { checkDraft } from '../../validators/requestDraft.js';
import { draftWithClaude } from './claudeDraft.js';

let provider = draftWithClaude;

/** Tests swap Claude for a fake one. Returns a function that puts the old one back. */
export function useDraftProvider(fake) {
  const previous = provider;
  provider = fake;
  return () => {
    provider = previous;
  };
}

// `reason` is safe to log: never the notes, the draft or the key.
export class DraftUnavailableError extends Error {
  constructor(reason) {
    super(reason);
    this.name = 'DraftUnavailableError';
  }
}

// The provider's own message can repeat what was sent, so it is not logged.
// The request id finds the full message in the Claude Console.
function safeReason(error) {
  const type = error.error?.error?.type; // Anthropic's error code, e.g. "rate_limit_error"
  const lowCredit = /credit balance/i.test(error.message ?? '') && 'credit balance too low';
  return [error.name, error.status, type, lowCredit, error.requestID].filter(Boolean).join(' ');
}

/**
 * @param {{ notes: string, specifications: object, contactRemoved: boolean }} input  from validateDraftInput
 * @returns {Promise<{ description: string, details: string[] }>}
 * Throws DraftUnavailableError for every kind of failure.
 */
export async function draftRequestNotes({ notes, specifications, contactRemoved }) {
  if (!env.anthropicApiKey) throw new DraftUnavailableError('ANTHROPIC_API_KEY is empty');

  const controller = new AbortController();
  let timer;
  const timeLimit = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new DraftUnavailableError('timeout'));
      controller.abort(); // cancels the call to Claude
    }, env.aiDraft.timeoutMs);
  });

  let answer;
  try {
    // Whichever comes first, so the architect never waits longer than the limit
    answer = await Promise.race([provider({ notes, specifications }, { signal: controller.signal }), timeLimit]);
  } catch (error) {
    if (error instanceof DraftUnavailableError) throw error;
    throw new DraftUnavailableError(safeReason(error));
  } finally {
    clearTimeout(timer);
  }

  const { draft, problem } = checkDraft(answer, { notes, specifications, contactRemoved });
  if (problem) throw new DraftUnavailableError(`unusable answer: ${problem}`);
  return draft;
}
