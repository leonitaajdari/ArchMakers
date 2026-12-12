// Calls the Claude API for Archie. Only the server talks to Claude; the API key
// never reaches the browser (docs/stack.md, CLAUDE.md).
import Anthropic from '@anthropic-ai/sdk';
import { env } from '../../config/env.js';
import { buildSystemPrompt } from './archiePrompt.js';
import { archieSchema } from './archieSchema.js';
import { ARCHIE_CHECK_RULES, buildCheckMessage } from './archieCheckPrompt.js';
import { archieCheckSchema } from './archieCheckSchema.js';

const MODEL = 'claude-opus-5-5';

// No key in server/.env → no client, and Archie is switched off.
const client = env.anthropicApiKey ? new Anthropic({ apiKey: env.anthropicApiKey }) : null;

export const isArchieConfigured = () => client !== null;

/**
 * Sends the chat so far to Claude and returns Archie's reply:
 * { message, fields, missing_required, ready_to_send }.
 * Returns null if Claude declined or the reply was cut off.
 * The route must check the input first and the fields again afterwards.
 *
 * @param {object} input
 * @param {{ role: 'user' | 'assistant', content: string }[]} input.messages  chat so far, ending with the architect
 * @param {object} input.fields        the form fields filled so far
 * @param {boolean} input.fileUploaded set by the server from the form, never by Archie
 * @param {string} input.today         e.g. "Thursday, 2026-12-03" (formatToday)
 */
export async function askArchie({ messages, fields, fileUploaded, today }) {
  if (!client) throw new Error('Archie is not configured (ANTHROPIC_API_KEY is empty)');

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema: archieSchema },
    },
    system: buildSystemPrompt({ today, fileUploaded, fields }),
    messages,
  });

  // Check why Claude stopped before reading the reply.
  if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens') return null;

  const text = response.content.find((block) => block.type === 'text')?.text;
  return text ? JSON.parse(text) : null;
}

/**
 * "Check my request" (rule 16): Claude reads a filled request and returns
 * { status: 'ok' | 'needs_changes', problems: [{ field, message }] }.
 * Returns null if Claude declined or the reply was cut off.
 * Call it only after the fixed checks passed; the route cleans the reply.
 *
 * @param {object} input
 * @param {object} input.fields  the cleaned form fields
 * @param {{ name: string, size: number }} input.file
 * @param {'en' | 'de'} input.lang
 * @param {string} input.today   e.g. "Thursday, 2026-12-03" (formatToday)
 */
export async function reviewRequest({ fields, file, lang, today }) {
  if (!client) throw new Error('Archie is not configured (ANTHROPIC_API_KEY is empty)');

  // beta endpoint only for `fallbacks`: if Opus 5.5's safety filter wrongly
  // declines, Anthropic re-runs the request on its recommended fallback model.
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: {
      effort: 'low',
      format: { type: 'json_schema', schema: archieCheckSchema },
    },
    system: ARCHIE_CHECK_RULES,
    messages: [{ role: 'user', content: buildCheckMessage({ fields, file, lang, today }) }],
  });

  if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens') return null;

  const text = response.content.find((block) => block.type === 'text')?.text;
  return text ? JSON.parse(text) : null;
}
