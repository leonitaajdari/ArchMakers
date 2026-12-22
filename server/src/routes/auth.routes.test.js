// Test 2 — a signed-out request to a protected endpoint is refused with 401
// (docs/flow-1.md, section 5: every /api route is closed by default).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../testing/testServer.js';

let t;
before(async () => {
  t = await startTestServer();
});
after(() => t.close());

const SIGNED_OUT = { error: 'not_signed_in', message: 'Please sign in to continue.' };

test('signed out: GET /api/requests returns 401 and no data', async () => {
  const response = await t.client().get('/api/requests'); // a client with no session cookie
  assert.equal(response.status, 401);
  assert.deepEqual(response.body, SIGNED_OUT);
});

test('signed out: every other protected endpoint returns 401 too', async () => {
  const anonymous = t.client();
  const calls = [
    ['GET', '/api/auth/me'],
    ['POST', '/api/auth/logout'],
    ['GET', '/api/makers?category=3d_printing'],
    ['POST', '/api/requests'],
    ['GET', '/api/requests/1'],
    ['GET', '/api/requests/1/file'],
    ['POST', '/api/requests/1/quotes/1/accept'],
    ['GET', '/api/maker/requests'],
    ['GET', '/api/maker/requests/1'],
    ['POST', '/api/maker/requests/1/quote'],
    ['POST', '/api/archie/check'],
    ['GET', '/api/claims/mine'],
    ['POST', '/api/claims'],
    ['GET', '/api/admin/claims'],
    ['POST', '/api/admin/claims/1/approve'],
    ['POST', '/api/admin/claims/1/reject'],
    ['GET', '/api/maker/listing'],
    ['PUT', '/api/maker/listing'],
    ['POST', '/api/maker/listing/photos'],
    ['DELETE', '/api/maker/listing/photos/1'],
    ['POST', '/api/maker/requests/1/decline'],
    ['GET', '/api/maker/plan'],
    ['GET', '/api/maker/stats'],
    ['POST', '/api/maker/subscription'],
    ['POST', '/api/maker/subscription/cancel'],
    ['GET', '/api/admin/makers'],
    ['PUT', '/api/admin/makers/1/verified'],
    ['GET', '/api/an-endpoint-nobody-made-yet'], // closed by default, even when it doesn't exist
  ];
  for (const [method, url] of calls) {
    const response = await anonymous[method.toLowerCase()](url, method === 'GET' ? undefined : {});
    assert.equal(response.status, 401, `${method} ${url}`);
    assert.deepEqual(response.body, SIGNED_OUT, `${method} ${url}`);
  }
});

test('open endpoints stay open: /health, register, register-maker, login and a company page answer without a session', async () => {
  const anonymous = t.client();
  assert.equal((await anonymous.get('/health')).status, 200);
  assert.equal((await anonymous.post('/api/auth/login', { email: 'nobody@archmakers.test', password: 'wrong-password' })).status, 401);
  assert.equal((await anonymous.post('/api/auth/register', {})).status, 400); // reached the route: field errors, not 401
  assert.equal((await anonymous.post('/api/auth/register-maker', {})).status, 400);
  assert.equal((await anonymous.get('/api/makers/no-such-company')).status, 404);
});
