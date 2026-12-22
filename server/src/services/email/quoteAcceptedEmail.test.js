// The confirmation email after accepting a quote (docs/integrations.md, Mail).
// Real app + temporary database, but a FAKE mail sender. On top of that, any call to
// a non-local address fails the test, so nothing here can reach Resend.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../../testing/testServer.js';
import { earliestDeadline, todayInBerlin } from '../../validators/quoteRequest.js';

const TEST_INBOX = 'test-inbox@example.com';
const ACCOUNT = 'lea.hoffmann@archmakers.test';

let t, env, mailer, resend, template;
let architect, maker, deadline, deliveryDate, restoreTransport;
let sent; // what the fake sender received
let failWith; // set to an Error to make the fake sender fail
let externalCalls = 0;
const realFetch = globalThis.fetch;

before(async () => {
  globalThis.fetch = (url, options) => {
    if (String(url).startsWith('http://localhost:')) return realFetch(url, options);
    externalCalls++;
    throw new Error('A test tried to call a real provider');
  };
  t = await startTestServer(); // sets the test environment, so everything else is imported after it
  ({ env } = await import('../../config/env.js'));
  mailer = await import('./mailer.js');
  resend = await import('./resend.js');
  template = await import('./quoteAcceptedEmail.js');
  const { seedDevData } = await import('../../db/seed.js');
  await seedDevData(t.db);

  restoreTransport = mailer.useEmailTransport(async (message) => {
    sent.push(message);
    if (failWith) throw failWith;
    return { id: 'fake-id' };
  });

  architect = t.client();
  maker = t.client();
  await architect.signIn(ACCOUNT, 'archmakers-dev');
  await maker.signIn('druckwerk@archmakers.test', 'archmakers-dev');
  const plusDays = (iso, days) => new Date(Date.parse(iso) + days * 864e5).toISOString().slice(0, 10);
  deliveryDate = earliestDeadline(todayInBerlin());
  deadline = plusDays(deliveryDate, 7);
});

after(async () => {
  restoreTransport?.();
  await t?.close();
  globalThis.fetch = realFetch;
  assert.equal(externalCalls, 0, 'no test may call a real provider');
});

beforeEach(() => {
  sent = [];
  failWith = null;
  env.isProduction = false;
  Object.assign(env.email, {
    mode: 'test',
    testTo: TEST_INBOX,
    from: 'ArchMakers <sender@example.com>',
    resendApiKey: 'fake-key-for-tests',
  });
});

// The daily limit is 10 requests per architect; earlier ones are moved to yesterday.
async function newRequest({ withQuote = true } = {}) {
  t.db.prepare("UPDATE quote_requests SET created_at = datetime('now', '-1 day')").run();
  const form = new FormData();
  const fields = { category: '3d_printing', scale: '200', deadline, budget_range: '250_500', makerIds: '1' };
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append('file', new Blob(['solid test']), 'wettbewerb-leipzig.stl');
  const { status, body } = await architect.post('/api/requests', form);
  assert.equal(status, 201);
  if (withQuote) {
    const quote = await maker.post(`/api/maker/requests/${body.id}/quote`, { price_eur: 340, delivery_date: deliveryDate });
    assert.equal(quote.status, 201);
  }
  return body.id;
}
const accept = (id, client = architect) => client.post(`/api/requests/${id}/quotes/1/accept`);
const savedStatus = (id) => t.db.prepare('SELECT status FROM quote_requests WHERE id = ?').get(id).status;

// Collects the server's log lines during one test
function captureLogs(ctx) {
  const lines = [];
  for (const level of ['log', 'warn', 'error']) ctx.mock.method(console, level, (...args) => lines.push(args.join(' ')));
  return lines;
}
async function waitForLog(lines, pattern) {
  for (let i = 0; i < 100 && !lines.some((line) => pattern.test(line)); i++) await new Promise((r) => setTimeout(r, 10));
  assert.match(lines.join('\n'), pattern);
}

test('accepting a quote sends one confirmation, to the test inbox instead of the account', async (ctx) => {
  const logs = captureLogs(ctx);
  const id = await newRequest();
  assert.equal(sent.length, 0, 'nothing is sent before the quote is accepted');
  // A recipient sent by the browser is ignored
  const response = await architect.post(`/api/requests/${id}/quotes/1/accept`, { to: 'x@example.org', email: 'x@example.org' });
  assert.equal(response.status, 200);

  await waitForLog(logs, /accepted by provider/);
  assert.equal(sent.length, 1);
  const [message] = sent;
  assert.deepEqual(Object.keys(message).sort(), ['from', 'html', 'idempotencyKey', 'subject', 'text', 'to']);
  assert.equal(message.to, TEST_INBOX);
  assert.ok(!JSON.stringify(message).includes(ACCOUNT));
  assert.equal(message.subject, 'You accepted the quote from 3D-Druckwerk Berlin');
  for (const expected of ['Hello Lea Hoffmann,', '1:200', '€340', 'druckwerk@archmakers.test', `http://localhost:5173/requests/${id}`]) {
    assert.ok(message.text.includes(expected), `text contains ${expected}`);
    assert.ok(message.html.includes(expected), `html contains ${expected}`);
  }
  assert.match(message.idempotencyKey, new RegExp(`^quote-accepted/${id}/\\d{14}$`));
  assert.doesNotMatch(logs.join('\n'), /@|fake-key/, 'no address or key in the logs');
});

test('a rejected or repeated accept sends nothing', async () => {
  const id = await newRequest();
  const jonas = t.client();
  await jonas.signIn('jonas.becker@archmakers.test', 'archmakers-dev');
  assert.equal((await accept(id, t.client())).status, 401); // signed out
  assert.equal((await accept(id, maker)).status, 403); // wrong role
  assert.equal((await accept(id, jonas)).status, 404); // someone else's request
  assert.equal((await accept(await newRequest({ withQuote: false }))).status, 404); // no quote yet
  assert.equal(sent.length, 0);

  assert.equal((await accept(id)).status, 200);
  assert.equal((await accept(id)).status, 409); // the same request again
  assert.equal(sent.length, 1, 'only the first accept sends');
});

test('an accept that is rolled back by the database sends nothing', async (ctx) => {
  captureLogs(ctx);
  const id = await newRequest();
  t.db.exec(`CREATE TEMP TRIGGER break_accept BEFORE UPDATE OF accepted_at ON quote_request_recipients
             BEGIN SELECT RAISE(ABORT, 'broken on purpose'); END`);
  try {
    assert.equal((await accept(id)).status, 500);
  } finally {
    t.db.exec('DROP TRIGGER break_accept');
  }
  assert.equal(savedStatus(id), 'open');
  assert.equal(sent.length, 0);
});

test('missing or unsafe settings: the quote is accepted, no email leaves', async (ctx) => {
  const logs = captureLogs(ctx);
  const cases = [
    [{ mode: 'off' }, null],
    [{ testTo: null }, /EMAIL_TEST_TO/],
    [{ testTo: `${TEST_INBOX}, ${ACCOUNT}` }, /EMAIL_TEST_TO/], // two addresses
    [{ from: null }, /EMAIL_FROM/],
    [{ resendApiKey: null }, /RESEND_API_KEY/],
    [{ mode: 'live' }, /EMAIL_MODE/], // unknown mode
    [{ mode: 'production' }, /NODE_ENV/], // production mode on a development server
  ];
  const good = { ...env.email };
  for (const [change, warning] of cases) {
    Object.assign(env.email, good, change);
    logs.length = 0;
    const id = await newRequest();
    assert.equal((await accept(id)).status, 200);
    if (warning) await waitForLog(logs, warning);
    assert.equal(savedStatus(id), 'accepted');
    assert.equal(sent.length, 0, JSON.stringify(Object.keys(change)));
  }
});

test('a provider failure keeps the acceptance and logs a safe reason', async (ctx) => {
  const logs = captureLogs(ctx);
  for (const [error, reason] of [
    [new resend.EmailDeliveryError('http_500 application_error'), /failed, http_500 application_error/],
    [new Error(`secret detail about ${ACCOUNT}`), /failed, Error$/m],
  ]) {
    failWith = error;
    const id = await newRequest();
    const response = await accept(id);
    assert.equal(response.status, 200);
    assert.equal(response.body.request.status, 'accepted');
    await waitForLog(logs, reason);
    assert.equal(savedStatus(id), 'accepted');
  }
  assert.equal(sent.length, 2);
  assert.doesNotMatch(logs.join('\n'), /secret detail|@|fake-key/);
});

test('only full production mode uses the account address, and never a cc or bcc', async () => {
  const message = { to: ACCOUNT, cc: 'c@example.org', bcc: 'b@example.org', subject: 's', text: 't', html: 'h', idempotencyKey: 'k' };
  await mailer.sendEmail(message);
  env.email.mode = 'production';
  env.isProduction = true;
  await mailer.sendEmail(message);
  assert.deepEqual(sent.map((m) => m.to), [TEST_INBOX, ACCOUNT]);
  for (const m of sent) assert.ok(!('cc' in m) && !('bcc' in m));
});

test('names are escaped in the HTML', () => {
  const { html, subject } = template.buildQuoteAcceptedEmail({
    requestId: 7, category: 'laser_cutting', scale: 50, priceCents: 120000, deliveryDate: '2027-01-15',
    architectName: '<img src=x>', makerName: 'Krasniqi & "Söhne"\n<script>', makerEmail: null, makerWebsite: '"><a href=x>',
  });
  assert.ok(!/<img|<script|<a href=x/.test(html));
  assert.ok(html.includes('Krasniqi &amp; &quot;Söhne&quot; &lt;script&gt;'));
  assert.ok(!subject.includes('\n'));
});

test('the Resend call: request format, safe error reasons and a time limit (fetch is faked)', async (ctx) => {
  const message = { from: 'a@example.com', to: TEST_INBOX, subject: 's', text: 't', html: 'h', idempotencyKey: 'quote-accepted/1/2' };
  let answer = async () => Response.json({ id: 'abc' });
  const fake = ctx.mock.method(globalThis, 'fetch', (url, options) => answer(options));

  assert.deepEqual(await resend.sendWithResend(message), { id: 'abc' });
  const [url, options] = fake.mock.calls[0].arguments;
  assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(options.headers['Idempotency-Key'], 'quote-accepted/1/2');
  assert.ok(options.headers['User-Agent']);
  assert.deepEqual(JSON.parse(options.body), { from: 'a@example.com', to: [TEST_INBOX], subject: 's', text: 't', html: 'h' });

  answer = async () => Response.json({ name: 'validation_error', message: `only ${ACCOUNT}` }, { status: 403 });
  await assert.rejects(resend.sendWithResend(message), { message: 'http_403 validation_error' });

  answer = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(resend.sendWithResend(message), { message: 'network_error' });

  // A provider that never answers. The interval keeps the test alive while it waits.
  const keepAlive = setInterval(() => {}, 1000);
  answer = ({ signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  try {
    await assert.rejects(resend.sendWithResend(message, 20), { message: 'timeout' });
  } finally {
    clearInterval(keepAlive);
  }
});
