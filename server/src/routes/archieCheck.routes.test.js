// Tests for POST /api/archie/check with Archie switched off (no API key):
// the fixed checks must always work on their own (rule 16).
// Starts the real Express app on a free port with a temporary database,
// signs in as a new architect (rule 17: Archie is for architects only),
// and calls the endpoint with fetch.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../testing/testServer.js';

let testServer;
let architect;
before(async () => {
  testServer = await startTestServer(); // also removes ANTHROPIC_API_KEY: no real Claude call
  architect = testServer.client();
  assert.equal((await architect.signUp()).status, 201);
});
after(() => testServer.close());

const check = (body) => architect.post('/api/archie/check', body);

// A deadline far enough ahead that the test never goes stale.
const fields = {
  category: 'laser_cutting',
  scale: 500,
  deadline: '2099-06-30',
  budget_range: '100_250',
  material_colour: 'greyboard',
  delivery_method: 'ship',
};
const file = { name: 'quartier-muenchen-1-500.obj', size: 2_500_000 };

test('complete request, Archie off → ok, says Archie was unavailable', async () => {
  const { status, body } = await check({ fields, file, lang: 'de' });
  assert.equal(status, 200);
  assert.deepEqual(body, { status: 'ok', problems: [], archie: 'unavailable' });
});

test('fixed problems are returned and Archie is skipped', async () => {
  const { status, body } = await check({ fields: { ...fields, scale: null }, file: null });
  assert.equal(status, 200);
  assert.equal(body.status, 'needs_changes');
  assert.equal(body.archie, 'skipped');
  assert.deepEqual(
    body.problems.map((p) => `${p.source}:${p.field}:${p.code}`),
    ['site:file:file_missing', 'site:scale:required_missing'],
  );
});

test('bad bodies get 400 with a reason', async () => {
  for (const body of [
    [],
    { fields: 'all of them' },
    { fields, file, lang: 'fr' },
    { fields, file: { name: 'a.stl', size: -1 } },
    { fields, file: { name: 'a.stl', size: '2 MB' } },
    { fields, file: { name: 'x'.repeat(256) + '.stl', size: 1 } },
  ]) {
    const result = await check(body);
    assert.equal(result.status, 400, JSON.stringify(body).slice(0, 80));
    assert.equal(result.body.error, 'invalid_request');
  }
});

test('chat with Archie off → 503 and the form still works', async () => {
  const { status, body } = await architect.post('/api/archie', { messages: [{ role: 'user', content: 'White model, 1:500' }] });
  assert.equal(status, 503);
  assert.deepEqual(body, { error: 'archie_disabled', message: 'Archie is not available right now. Please fill in the form yourself.' });
});
