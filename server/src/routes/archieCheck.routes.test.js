// Tests for POST /api/archie/check with Archie switched off (no API key):
// the fixed checks must always work on their own (rule 16).
// Starts the real Express app on a free port and calls it with fetch.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

delete process.env.ANTHROPIC_API_KEY; // make sure no real Claude call can happen
const { default: app } = await import('../app.js');

let server;
let baseUrl;
before(async () => {
  server = app.listen(0); // 0 = any free port
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://localhost:${server.address().port}/api/archie/check`;
});
after(() => server.close());

const check = async (body) => {
  const response = await fetch(baseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
};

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
