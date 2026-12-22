// /health and the account endpoints (docs/flow-1.md, section 6): what works, what is
// refused, and that a refused request changes nothing in the database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../testing/testServer.js';

const PASSWORD = 'archmakers-dev'; // dev seed password
const NEW_PASSWORD = 'a-long-test-password';
const SIGNED_OUT = { error: 'not_signed_in', message: 'Please sign in to continue.' };

let t;
before(async () => {
  t = await startTestServer();
  const { seedDevData } = await import('../db/seed.js');
  await seedDevData(t.db);
});
after(() => t.close());

const count = (table) => t.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
const cookieOf = (response) => response.headers.get('set-cookie')?.split(';')[0];

test('register: creates an architect, hashes the password and signs in', async () => {
  const client = t.client();
  const response = await client.post('/api/auth/register', {
    email: '  Mira.Vogel@Archmakers.test ', name: ' Mira Vogel ', password: NEW_PASSWORD, role: 'admin', id: 1,
  });
  assert.equal(response.status, 201);
  const { user } = response.body;
  assert.deepEqual(user, { id: user.id, email: 'mira.vogel@archmakers.test', name: 'Mira Vogel', role: 'architect', maker: null });

  const row = t.db.prepare('SELECT email, name, role, password_hash AS hash FROM users WHERE id = ?').get(user.id);
  assert.deepEqual([row.email, row.name, row.role], ['mira.vogel@archmakers.test', 'Mira Vogel', 'architect']);
  assert.match(row.hash, /^\$argon2id\$/);
  assert.deepEqual((await client.get('/api/auth/me')).body, { user });
});

test('register: wrong fields and a taken email are refused, no account and no session', async () => {
  const good = { email: 'new@archmakers.test', name: 'New Person', password: NEW_PASSWORD };
  const usersBefore = count('users');
  const sessionsBefore = count('sessions');
  for (const [change, field] of [
    [{ email: 'not-an-email' }, 'email'],
    [{ name: '  ' }, 'name'],
    [{ name: 'x'.repeat(101) }, 'name'],
    [{ password: 'too-short' }, 'password'],
    [{ password: 'x'.repeat(129) }, 'password'],
  ]) {
    const response = await t.client().post('/api/auth/register', { ...good, ...change });
    assert.equal(response.status, 400, JSON.stringify(change).slice(0, 60));
    assert.equal(response.body.error, 'invalid_request');
    assert.deepEqual(Object.keys(response.body.fields), [field]);
  }
  const taken = await t.client().post('/api/auth/register', { ...good, email: 'LEA.Hoffmann@archmakers.test' });
  assert.deepEqual([taken.status, taken.body.error], [409, 'email_taken']);
  assert.ok(taken.body.fields.email);
  assert.equal(count('users'), usersBefore);
  assert.equal(count('sessions'), sessionsBefore);
});

test('a body that is not JSON is refused with 400', async () => {
  const response = await fetch(`${t.baseUrl}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email": "lea',
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, 'invalid_json');
});

test('login: returns the user with their role, and the session works', async () => {
  for (const [email, role, maker] of [
    ['lea.hoffmann@archmakers.test', 'architect', null],
    ['druckwerk@archmakers.test', 'maker', '3D-Druckwerk Berlin'],
    ['admin@archmakers.test', 'admin', null],
  ]) {
    const client = t.client();
    const response = await client.signIn(email.toUpperCase(), PASSWORD); // upper or lower case doesn't matter
    assert.equal(response.status, 200);
    assert.deepEqual(Object.keys(response.body.user).sort(), ['email', 'id', 'maker', 'name', 'role']); // no password hash
    assert.deepEqual([response.body.user.email, response.body.user.role], [email, role]);
    assert.equal(response.body.user.maker?.name ?? null, maker);
    assert.match(response.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
    assert.deepEqual((await client.get('/api/auth/me')).body, response.body);
  }
});

test('login: wrong password and unknown email get the same 401; missing fields 400; no session', async () => {
  const sessionsBefore = count('sessions');
  const wrong = { error: 'wrong_credentials', message: 'Email or password is wrong.' };
  for (const [email, password] of [['lea.hoffmann@archmakers.test', 'not-the-password'], ['nobody@archmakers.test', PASSWORD]]) {
    const client = t.client();
    const response = await client.signIn(email, password);
    assert.equal(response.status, 401);
    assert.deepEqual(response.body, wrong);
    assert.equal(cookieOf(response), undefined);
    assert.equal((await client.get('/api/auth/me')).status, 401);
  }
  const empty = await t.client().post('/api/auth/login', {});
  assert.equal(empty.status, 400);
  assert.deepEqual(Object.keys(empty.body.fields).sort(), ['email', 'password']);
  assert.equal(count('sessions'), sessionsBefore);
});

test('logout: the session is deleted on the server, so the old cookie is worthless', async () => {
  const client = t.client();
  const cookie = cookieOf(await client.signIn('lea.hoffmann@archmakers.test', PASSWORD));
  const other = t.client(); // the same person on a second device stays signed in
  await other.signIn('lea.hoffmann@archmakers.test', PASSWORD);
  const sessionsBefore = count('sessions');

  const response = await client.post('/api/auth/logout');
  assert.equal(response.status, 204);
  assert.equal(count('sessions'), sessionsBefore - 1);
  const replay = await fetch(`${t.baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
  assert.equal(replay.status, 401);
  assert.equal((await other.get('/api/auth/me')).status, 200);

  const again = await client.post('/api/auth/logout');
  assert.equal(again.status, 401);
  assert.deepEqual(again.body, SIGNED_OUT);
});

test('me: returns only the signed-in user; a deleted account is signed out at once', async () => {
  const client = t.client();
  const { user } = (await client.signUp({ name: 'Short Visit' })).body;
  const me = await client.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.deepEqual(me.body, { user });

  t.db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
  const gone = await client.get('/api/auth/me');
  assert.equal(gone.status, 401);
  assert.deepEqual(gone.body, SIGNED_OUT);
});

// Last on purpose: it closes the database connection.
test('/health: 200 while the database answers, 503 when it does not', async () => {
  const visitor = t.client();
  const healthy = await visitor.get('/health');
  assert.equal(healthy.status, 200);
  assert.deepEqual(healthy.body, { status: 'ok', database: 'connected' });

  const { closeDatabase } = await import('../config/database.js');
  closeDatabase();
  const broken = await visitor.get('/health');
  assert.equal(broken.status, 503);
  assert.deepEqual(broken.body, { status: 'error', database: 'disconnected' });
});
