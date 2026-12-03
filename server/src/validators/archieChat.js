// Checks the body of POST /api/archie before anything is sent to Claude.
import { cleanQuoteFields } from './quoteRequest.js';

export const MAX_MESSAGE_LENGTH = 2000; // characters per message
export const MAX_ARCHITECT_MESSAGES = 20; // per conversation

/**
 * Body: { messages: [{ role, content }], fields?: {...}, fileUploaded?: boolean }
 * Returns { value } when valid, or { error } with a short reason.
 */
export function validateArchieChat(body) {
  if (!body || typeof body !== 'object') return { error: 'Body must be a JSON object.' };
  const { messages, fields, fileUploaded } = body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return { error: 'messages must be a non-empty list.' };
  }
  if (messages.length > MAX_ARCHITECT_MESSAGES * 2 - 1) {
    return { error: `A conversation can have at most ${MAX_ARCHITECT_MESSAGES} messages from the architect.` };
  }

  const cleanMessages = [];
  for (const [index, message] of messages.entries()) {
    // The chat starts with the architect and then alternates: user, assistant, user, …
    const expectedRole = index % 2 === 0 ? 'user' : 'assistant';
    if (!message || message.role !== expectedRole) {
      return { error: `messages[${index}] must have role "${expectedRole}".` };
    }
    if (typeof message.content !== 'string' || message.content.trim() === '') {
      return { error: `messages[${index}].content must be non-empty text.` };
    }
    if (message.content.length > MAX_MESSAGE_LENGTH) {
      return { error: `messages[${index}] is longer than ${MAX_MESSAGE_LENGTH} characters.` };
    }
    cleanMessages.push({ role: message.role, content: message.content.trim() });
  }
  if (cleanMessages.length % 2 === 0) {
    return { error: 'The last message must be from the architect (role "user").' };
  }

  if (fileUploaded !== undefined && typeof fileUploaded !== 'boolean') {
    return { error: 'fileUploaded must be true or false.' };
  }

  return {
    value: {
      messages: cleanMessages,
      fields: cleanQuoteFields(fields),
      fileUploaded: fileUploaded === true,
    },
  };
}
