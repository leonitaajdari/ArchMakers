// Shared helper for route tests: starts the real app on a free port with a
// fresh, temporary SQLite database, and gives a small fetch wrapper that
// keeps the session cookie like a browser would.
// node --test runs every test file in its own process, so each file gets its own database.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// `env`: extra settings for one test file, e.g. a fake API key. Set after the real ones are removed.
export async function startTestServer({ env = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'archmakers-test-'));
  process.env.DATABASE_PATH = path.join(dir, 'test.db'); // must be set before app.js is loaded
  process.env.UPLOAD_DIR = path.join(dir, 'uploads'); // test uploads never land in server/uploads
  delete process.env.ANTHROPIC_API_KEY; // no real Claude calls in tests
  delete process.env.AI_DRAFT_MODEL;
  // No real emails in tests, even if the terminal has these variables set
  for (const name of ['EMAIL_MODE', 'EMAIL_TEST_TO', 'EMAIL_FROM', 'RESEND_API_KEY', 'CLIENT_URL']) delete process.env[name];

  Object.assign(process.env, env);
  const { connectDatabase, closeDatabase } = await import('../config/database.js');
  const { runMigrations } = await import('../db/migrate.js');
  const db = connectDatabase();
  const log = console.log;
  console.log = () => {}; // keep the migration messages out of the test output
  runMigrations(db);
  console.log = log;

  const { default: app } = await import('../app.js');
  const server = app.listen(0); // 0 = any free port
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://localhost:${server.address().port}`;

  return {
    baseUrl,
    db,
    client: () => createClient(baseUrl),
    async close() {
      await new Promise((resolve) => server.close(resolve));
      closeDatabase();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

// One "browser": remembers its own session cookie between calls.
function createClient(baseUrl) {
  let cookie = null;
  async function call(method, url, body) {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    let payload;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const response = await fetch(baseUrl + url, { method, headers, body: payload });
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    const type = response.headers.get('content-type') ?? '';
    const data = type.includes('application/json') ? await response.json() : await response.text();
    return { status: response.status, headers: response.headers, body: data };
  }
  return {
    get: (url) => call('GET', url),
    post: (url, body) => call('POST', url, body),
    put: (url, body) => call('PUT', url, body),
    delete: (url) => call('DELETE', url),
    // Signs up a new architect and keeps the session
    signUp: (overrides = {}) =>
      call('POST', '/api/auth/register', {
        email: `architect-${Math.random().toString(36).slice(2)}@archmakers.test`,
        name: 'Test Architect',
        password: 'a-long-test-password',
        ...overrides,
      }),
    signIn: (email, password) => call('POST', '/api/auth/login', { email, password }),
  };
}
