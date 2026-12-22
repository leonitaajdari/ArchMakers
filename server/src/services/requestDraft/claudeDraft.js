// The Claude call for "Draft with AI". Only the server talks to Claude;
// the key never reaches the browser (docs/integrations.md, AI drafting).
import Anthropic from '@anthropic-ai/sdk';
import { env } from '../../config/env.js';
import { buildDraftMessage, DRAFT_RULES, draftSchema } from './draftPrompt.js';

/**
 * @param {{ notes: string, specifications: object }} input
 * @param {{ signal: AbortSignal }} options  cancels the call to Claude when the time is up
 * @returns {Promise<unknown>} Claude's JSON, not checked yet
 */
export async function draftWithClaude(input, { signal }) {
  // No automatic retry: it could not finish inside the time limit, and the architect can try again.
  const client = new Anthropic({ apiKey: env.anthropicApiKey, maxRetries: 0 });
  const response = await client.messages.create(
    {
      model: env.aiDraft.model,
      max_tokens: 2000,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: draftSchema } },
      system: DRAFT_RULES,
      messages: [{ role: 'user', content: buildDraftMessage(input) }],
    },
    { signal },
  );

  // Anything but a normal end (declined, cut off) means the JSON can't be trusted.
  if (response.stop_reason !== 'end_turn') return null;
  const text = response.content.find((block) => block.type === 'text')?.text;
  return text ? JSON.parse(text) : null;
}
