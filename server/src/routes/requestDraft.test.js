// "Draft with AI" (docs/integrations.md, rule 19): real app + temporary database,
// but a FAKE provider. Any call to a non-local address fails this file.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../testing/testServer.js';

const UNAVAILABLE = {
  error: 'draft_unavailable',
  message: 'AI drafting is unavailable right now. You can still edit and submit your request.',
};
const NOTES = 'competition model leipzig, 40 x 60 cm, 2 copies, white, windows must be readable';
const DESCRIPTION = 'White competition model in Leipzig, 40 x 60 cm, 2 copies. The windows must be readable.';
const body = { notes: NOTES, category: '3d_printing', scale: 200, deadline: '2099-06-30', delivery_method: 'ship' };

let t, env, restore, architect, maker;
let calls; // what the fake provider received
let answer; // how it replies
let externalCalls = 0;
const realFetch = globalThis.fetch;

before(async () => {
  globalThis.fetch = (url, options) => {
    if (String(url).startsWith('http://localhost:')) return realFetch(url, options);
    externalCalls++;
    throw new Error('A test tried to call a real provider');
  };
  t = await startTestServer();
  ({ env } = await import('../config/env.js'));
  const { useDraftProvider } = await import('../services/requestDraft/requestDraftService.js');
  restore = useDraftProvider((input, options) => {
    calls.push({ input, signal: options.signal });
    return answer(options);
  });
  const { seedDevData } = await import('../db/seed.js');
  await seedDevData(t.db);
  architect = t.client();
  maker = t.client();
  await architect.signIn('lea.hoffmann@archmakers.test', 'archmakers-dev');
  await maker.signIn('druckwerk@archmakers.test', 'archmakers-dev');
});

after(async () => {
  restore?.();
  await t?.close();
  globalThis.fetch = realFetch;
  assert.equal(externalCalls, 0, 'no test may call a real provider');
});

beforeEach((ctx) => {
  calls = [];
  answer = async () => ({ description: DESCRIPTION, details_to_confirm: ['Which material: resin or PLA?'] });
  env.anthropicApiKey = 'fake-key-for-tests';
  env.aiDraft.timeoutMs = 2000;
  ctx.mock?.method(console, 'error', () => {});
});

const draft = (input = body, client = architect) => client.post('/api/requests/draft', input);
const savedRequests = () => t.db.prepare('SELECT COUNT(*) AS n FROM quote_requests').get().n;

test('a valid draft is returned and nothing is saved', async () => {
  const before = savedRequests();
  const response = await draft();
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { draft: { description: DESCRIPTION, details: ['Which material: resin or PLA?'] } });
  assert.equal(calls.length, 1);
  assert.equal(savedRequests(), before);
});

test('only the notes and the print specifications reach the provider', async () => {
  await draft({
    ...body,
    notes: `${NOTES}. Call 030 1234567 or +49 171 2345678, lea@example.com, https://files.example.com/x?key=1`,
    budget_range: '250_500', makerIds: [1], file: 'secret.stl', email: 'lea@example.com', userId: 7,
  });
  const { notes, specifications } = calls[0].input;
  assert.deepEqual(Object.keys(calls[0].input).sort(), ['notes', 'specifications']);
  assert.deepEqual(specifications, { category: '3D printing', scale: '1:200', deadline: '2099-06-30', delivery_method: 'ship' });
  assert.ok(notes.startsWith(NOTES), 'measurements are untouched');
  assert.doesNotMatch(notes, /1234567|2345678|@|example\.com/);
});

test('signed out → 401, maker → 403, and the provider is never called', async () => {
  assert.equal((await draft(body, t.client())).status, 401);
  assert.equal((await draft(body, maker)).status, 403);
  assert.equal(calls.length, 0);
});

test('invalid input → 400 with the field, and the provider is never called', async () => {
  for (const [input, field] of [
    [{}, 'notes'],
    [{ ...body, notes: '   ' }, 'notes'],
    [{ ...body, notes: ['a'] }, 'notes'],
    [{ ...body, notes: 'x'.repeat(501) }, 'notes'],
    [{ ...body, scale: 0 }, 'scale'],
    [{ ...body, category: 'casting' }, 'category'],
    [{ ...body, deadline: '2026-02-31' }, 'deadline'],
    [{ ...body, material_colour: 'x'.repeat(501) }, 'material_colour'],
  ]) {
    const response = await draft(input);
    assert.equal(response.status, 400);
    assert.deepEqual(Object.keys(response.body.fields), [field]);
  }
  assert.equal(calls.length, 0);
});

test('timeout: 503 within the limit, and the upstream call is cancelled', async () => {
  env.aiDraft.timeoutMs = 50;
  answer = () => new Promise(() => {}); // never answers, even after the cancel
  const start = Date.now();
  const response = await draft();
  assert.equal(response.status, 503);
  assert.deepEqual(response.body, UNAVAILABLE);
  assert.ok(Date.now() - start < 1500);
  assert.equal(calls[0].signal.aborted, true);
});

test('missing key → 503 without calling the provider', async () => {
  env.anthropicApiKey = null;
  assert.deepEqual((await draft()).body, UNAVAILABLE);
  assert.equal(calls.length, 0);
});

test('provider errors and rate limits → 503, with nothing private in the log', async (ctx) => {
  const log = ctx.mock.method(console, 'error', () => {});
  for (const status of [429, 500, 401]) {
    answer = async () => {
      throw Object.assign(new Error(`Your credit balance is too low. secret: ${NOTES} fake-key-for-tests`), { status, requestID: 'req_test' });
    };
    const response = await draft();
    assert.equal(response.status, 503);
    assert.deepEqual(response.body, UNAVAILABLE);
  }
  const lines = log.mock.calls.map((call) => call.arguments.join(' ')).join('\n');
  assert.match(lines, /429 credit balance too low req_test/);
  assert.doesNotMatch(lines, /secret|leipzig|fake-key/);
});

test('malformed or invented output is never shown', async () => {
  const good = { description: DESCRIPTION, details_to_confirm: [] };
  for (const bad of [
    null,
    'text',
    {},
    { ...good, description: 42 },
    { ...good, description: ' ' },
    { ...good, description: 'x'.repeat(501) },
    { ...good, details_to_confirm: 'none' },
    { ...good, details_to_confirm: [{ text: 'a' }] },
    { ...good, details_to_confirm: ['x'.repeat(201)] },
    { ...good, description: 'White model, 40 x 60 mm, 2 copies.' }, // unit changed
    { ...good, description: 'White model, 40 x 60 x 15 cm, 2 copies.' }, // invented height
    { ...good, description: 'White model, three copies.' }, // invented quantity
    { ...good, description: 'White model, 2 copies for €60.' }, // price
  ]) {
    answer = async () => bad;
    const response = await draft();
    assert.equal(response.status, 503, JSON.stringify(bad));
    assert.deepEqual(response.body, UNAVAILABLE);
  }
  answer = async () => JSON.parse('{"description": "cut o');
  assert.equal((await draft()).status, 503);
});

test('a measurement the draft leaves out is listed for review', async () => {
  answer = async () => ({ description: 'White competition model in Leipzig, 40 x 60 cm.', details_to_confirm: [] });
  const { body: result } = await draft();
  assert.deepEqual(result.draft.details, ['Your notes say "2". The draft leaves it out.']);
});

test('the Claude call: request format, cut-off answers and cancelling (fetch is faked)', async (ctx) => {
  const { draftWithClaude } = await import('../services/requestDraft/claudeDraft.js');
  const reply = (stop_reason, text) =>
    Response.json({ id: 'msg_1', type: 'message', role: 'assistant', model: 'm', stop_reason, content: [{ type: 'text', text }], usage: {} });
  let respond = async () => reply('end_turn', '{"description":"a","details_to_confirm":[]}');
  const fake = ctx.mock.method(globalThis, 'fetch', (url, options) => respond(options));
  const input = { notes: NOTES, specifications: { scale: '1:200' } };
  const signal = new AbortController().signal;

  assert.deepEqual(await draftWithClaude(input, { signal }), { description: 'a', details_to_confirm: [] });
  const [url, options] = fake.mock.calls[0].arguments;
  assert.equal(new URL(url).hostname, 'api.anthropic.com');
  const sent = JSON.parse(options.body);
  assert.equal(sent.model, 'claude-opus-5-5');
  assert.equal(sent.output_config.format.type, 'json_schema');
  assert.ok(sent.messages[0].content.includes(NOTES));
  assert.ok(!options.body.includes('fake-key'), 'the key is only in the header');

  respond = async () => reply('max_tokens', '{"description":"cut o');
  assert.equal(await draftWithClaude(input, { signal }), null);

  fake.mock.resetCalls();
  respond = async () => Response.json({ type: 'error', error: { type: 'rate_limit_error', message: 'slow down' } }, { status: 429 });
  await assert.rejects(draftWithClaude(input, { signal }), { status: 429 });
  assert.equal(fake.mock.callCount(), 1, 'no automatic retry');

  const controller = new AbortController();
  respond = ({ signal: upstream }) =>
    new Promise((_, reject) => upstream.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
  const pending = draftWithClaude(input, { signal: controller.signal });
  setTimeout(() => controller.abort(), 20);
  await assert.rejects(pending, { name: /Abort|Error/ });
});
