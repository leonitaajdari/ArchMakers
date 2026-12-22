// Archie switched ON with a FAKE Claude (rules 15–17, docs/integrations.md).
// The fake sits where the server calls the internet, so our own code (prompt, answer
// handling, checks) really runs. Archie switched off: archieCheck.routes.test.js.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../testing/testServer.js';

const UNAVAILABLE = { error: 'archie_failed', message: 'Archie is not available right now. Please fill in the form yourself.' };
const realFetch = globalThis.fetch;
let t, architect, maker;
let calls; // what the fake Claude received
let answer; // how it replies

before(async () => {
  // Must be in place before app.js loads: the Claude client keeps the fetch it finds then
  globalThis.fetch = (url, options) => {
    if (String(url).startsWith('http://localhost:')) return realFetch(url, options);
    assert.equal(new URL(url).hostname, 'api.anthropic.com');
    calls.push(JSON.parse(options.body));
    return answer();
  };
  t = await startTestServer({ env: { ANTHROPIC_API_KEY: 'fake-key-for-tests' } });
  const { seedDevData } = await import('../db/seed.js');
  await seedDevData(t.db);
  architect = t.client();
  maker = t.client();
  assert.equal((await architect.signIn('lea.hoffmann@archmakers.test', 'archmakers-dev')).status, 200);
  assert.equal((await maker.signIn('druckwerk@archmakers.test', 'archmakers-dev')).status, 200);
});
after(async () => {
  await t?.close();
  globalThis.fetch = realFetch;
});
beforeEach((ctx) => {
  calls = [];
  answer = async () => { throw new Error('this test must not reach Claude'); };
  ctx.mock?.method(console, 'error', () => {});
});

const says = (reply, stop_reason = 'end_turn') => async () =>
  Response.json({
    id: 'msg_1', type: 'message', role: 'assistant', model: 'm', stop_reason, usage: {},
    content: [{ type: 'text', text: typeof reply === 'string' ? reply : JSON.stringify(reply) }],
  });
const failsWith = (status) => async () =>
  Response.json(
    { type: 'error', error: { type: 'api_error', message: 'broken on purpose' } },
    { status, headers: { 'x-should-retry': 'false' } }, // the SDK would otherwise wait and try again
  );
const timesOut = async () => { throw new DOMException('timed out', 'TimeoutError'); };

const chat = { messages: [{ role: 'user', content: 'A white competition model, 1:500' }], fileUploaded: true };
const fields = { category: 'laser_cutting', scale: 500, deadline: '2099-06-30', budget_range: '100_250', material_colour: 'greyboard', delivery_method: 'ship' };
const check = { fields, file: { name: 'quartier-muenchen.obj', size: 2_500_000 }, lang: 'en' };

test('chat: returns the filled fields, checked again by the server', async () => {
  // Claude claims the request is ready, but the deadline breaks rule 3 and the budget doesn't exist
  answer = says({
    message: 'Which budget do you have?', missing_required: [], ready_to_send: true,
    fields: { ...fields, deadline: '2020-01-01', budget_range: 'a_lot', price: 300 },
  });
  const response = await architect.post('/api/archie', chat);
  assert.equal(response.status, 200);
  assert.equal(response.body.message, 'Which budget do you have?');
  assert.equal(response.body.fields.scale, 500);
  assert.deepEqual([response.body.fields.deadline, response.body.fields.budget_range], [null, null]);
  assert.ok(!('price' in response.body.fields));
  assert.deepEqual(response.body.missing_required, ['deadline', 'budget_range']);
  assert.equal(response.body.ready_to_send, false);

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].messages, chat.messages);
  assert.ok(!JSON.stringify(calls[0]).includes('lea.hoffmann'), 'no account data goes to Claude');

  answer = says({ message: 'All filled in.', fields, missing_required: [], ready_to_send: false });
  assert.equal((await architect.post('/api/archie', chat)).body.ready_to_send, true);
});

test('chat: wrong input is refused with 400 before Claude is asked', async () => {
  const user = { role: 'user', content: 'Hello' };
  for (const body of [
    {},
    { messages: [] },
    { messages: [{ role: 'assistant', content: 'Hello' }] },
    { messages: [{ role: 'user', content: '  ' }] },
    { messages: [{ role: 'user', content: 'x'.repeat(2001) }] },
    { messages: [user, { role: 'assistant', content: 'Hi' }] }, // Archie can't have the last word
    { messages: Array.from({ length: 41 }, (_, i) => (i % 2 ? { role: 'assistant', content: 'Hi' } : user)) },
    { messages: [user], fileUploaded: 'yes' },
  ]) {
    const response = await architect.post('/api/archie', body);
    assert.equal(response.status, 400, JSON.stringify(body).slice(0, 80));
    assert.equal(response.body.error, 'invalid_request');
  }
  assert.equal(calls.length, 0);
});

test('signed out → 401 and wrong role → 403 on both endpoints, and Claude is never asked', async () => {
  for (const [url, body] of [['/api/archie', chat], ['/api/archie/check', check]]) {
    const signedOut = await t.client().post(url, body);
    assert.deepEqual([signedOut.status, signedOut.body.error], [401, 'not_signed_in'], url);
    const wrongRole = await maker.post(url, body);
    assert.deepEqual([wrongRole.status, wrongRole.body.error], [403, 'wrong_role'], url);
  }
  assert.equal(calls.length, 0);
});

const BROKEN = [
  ['provider error', failsWith(500)],
  ['no credit', failsWith(400)],
  ['timeout', timesOut],
  ['declined', says('{}', 'refusal')],
  ['cut off', says('{"message":"cut o', 'max_tokens')],
  ['not JSON', says('Sure, here you go!')],
  ['JSON without the expected fields', says({})],
];

test('chat: when Claude fails or gives no usable answer → 502, "fill in the form yourself"', async () => {
  for (const [name, reply] of BROKEN) {
    answer = reply;
    const response = await architect.post('/api/archie', chat);
    assert.equal(response.status, 502, name);
    assert.deepEqual(response.body, UNAVAILABLE, name);
  }
});

test('check: Archie\'s points are returned, limited to known fields', async () => {
  answer = says({ status: 'needs_changes', problems: [{ field: 'scale', message: 'Did you mean 1:50?' }, { field: 'price', message: '€300' }] });
  const response = await architect.post('/api/archie/check', check);
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    status: 'needs_changes', archie: 'checked', problems: [{ field: 'scale', message: 'Did you mean 1:50?', source: 'archie' }],
  });
  assert.equal(calls.length, 1);

  answer = says({ status: 'ok', problems: [] });
  assert.deepEqual((await architect.post('/api/archie/check', check)).body, { status: 'ok', problems: [], archie: 'checked' });
});

test('check: a problem the site finds itself is answered without asking Claude', async () => {
  const response = await architect.post('/api/archie/check', { ...check, file: null });
  assert.deepEqual([response.status, response.body.archie, response.body.problems[0].code], [200, 'skipped', 'file_missing']);
  assert.equal(calls.length, 0);
});

test('check: when Claude fails, the site\'s own checks are the answer (never an error)', async () => {
  for (const [name, reply] of BROKEN) {
    answer = reply;
    const response = await architect.post('/api/archie/check', check);
    assert.equal(response.status, 200, name);
    assert.deepEqual(response.body, { status: 'ok', problems: [], archie: 'unavailable' }, name);
  }
});
