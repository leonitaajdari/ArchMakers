// Flow 1 endpoints (docs/flow-1.md, sections 2, 4, 5 and 6): what each one returns and
// saves, who is refused, and that a refused request changes nothing.
// Two accepts at the same moment: acceptQuote.test.js. Signed out (401): auth.routes.test.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startTestServer } from '../testing/testServer.js';
import { earliestDeadline, todayInBerlin } from '../validators/quoteRequest.js';

const PASSWORD = 'archmakers-dev'; // dev seed password
const FILE_TEXT = 'solid wettbewerb-gruenau';
const plusDays = (iso, days) => new Date(Date.parse(iso) + days * 864e5).toISOString().slice(0, 10);
const today = todayInBerlin(); // dates relative to today, so the tests never go stale
const deliveryDate = earliestDeadline(today);
const deadline = plusDays(deliveryDate, 7);
const QUOTE = { price_eur: 340, delivery_date: deliveryDate, message: 'White resin, sanded.' };

let t, berlin, hamburg, leipzig, admin;
let id; // listing ids by city
before(async () => {
  t = await startTestServer({ env: { MAX_UPLOAD_MB: '1' } }); // small, so the size limit can be tested quickly
  const { seedDevData } = await import('../db/seed.js');
  await seedDevData(t.db);
  const signedIn = async (email) => {
    const client = t.client();
    assert.equal((await client.signIn(email, PASSWORD)).status, 200);
    return client;
  };
  berlin = await signedIn('druckwerk@archmakers.test');
  hamburg = await signedIn('hamburg-nord@archmakers.test');
  leipzig = await signedIn('krasniqi@archmakers.test');
  admin = await signedIn('admin@archmakers.test');
  const listing = (slug) => t.db.prepare('SELECT id FROM makers WHERE slug = ?').get(slug).id;
  id = {
    berlin: listing('3d-druckwerk-berlin'),
    hamburg: listing('architekturmodelle-hamburg-nord'),
    leipzig: listing('modellbau-krasniqi-dervishaj'),
  };
});
after(() => t.close());

// Every test uses its own new architects, so the daily limit and the lists never mix
async function newArchitect() {
  const client = t.client();
  const response = await client.signUp();
  assert.equal(response.status, 201);
  return Object.assign(client, { id: response.body.user.id });
}

// overrides: a field set to null is left out of the form
function send(client, overrides = {}, file = new File([FILE_TEXT], 'Wettbewerb-Grünau.stl')) {
  const form = new FormData();
  const fields = { category: '3d_printing', scale: '200', deadline, budget_range: '250_500', makerIds: `${id.berlin},${id.hamburg}`, ...overrides };
  for (const [name, value] of Object.entries(fields)) if (value !== null) form.append(name, value);
  if (file) form.append('file', file);
  return client.post('/api/requests', form);
}
async function newRequest(client, overrides) {
  const response = await send(client, overrides);
  assert.equal(response.status, 201);
  return response.body.id;
}
const requestRow = (requestId) => t.db.prepare('SELECT * FROM quote_requests WHERE id = ?').get(requestId);
const recipientRows = (requestId) =>
  t.db.prepare('SELECT * FROM quote_request_recipients WHERE quote_request_id = ? ORDER BY maker_id').all(requestId);
const savedCounts = () => ({
  requests: t.db.prepare('SELECT COUNT(*) AS n FROM quote_requests').get().n,
  recipients: t.db.prepare('SELECT COUNT(*) AS n FROM quote_request_recipients').get().n,
});
const storedFiles = () => fs.readdirSync(process.env.UPLOAD_DIR).length;
// A refused upload is deleted in the background, so give it a moment
async function assertStoredFiles(expected) {
  for (let i = 0; i < 100 && storedFiles() !== expected; i++) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(storedFiles(), expected, 'no refused file stays on the server');
}
function assertRefused(response, status, error, label) {
  assert.equal(response.status, status, label);
  assert.equal(response.body.error, error, label);
}

// ---- GET /api/makers ----

test('makers: only claimed listings that match the category and scale', async () => {
  const architect = await newArchitect();
  const cities = async (query) => {
    const response = await architect.get(`/api/makers?${query}`);
    assert.equal(response.status, 200);
    return response.body.makers.map((maker) => maker.city).sort();
  };
  assert.deepEqual(await cities('category=3d_printing&scale=200'), ['Berlin', 'Hamburg']);
  assert.deepEqual(await cities('category=3d_printing&scale=60'), ['Berlin']); // Hamburg starts at 1:100
  assert.deepEqual(await cities('category=laser_cutting'), ['Leipzig']);
  assert.deepEqual(await cities('category=laser_cutting&scale=5000'), []);

  const [maker] = (await architect.get('/api/makers?category=laser_cutting')).body.makers;
  assert.deepEqual([maker.id, maker.name, maker.scaleFrom, maker.scaleTo], [id.leipzig, 'Modellbau Krasniqi-Dervishaj GmbH', 50, 500]);
  assert.doesNotMatch(JSON.stringify(maker), /@|owner/); // no account data

  t.db.prepare("UPDATE makers SET listing_status = 'hidden' WHERE id = ?").run(id.leipzig);
  try {
    assert.deepEqual(await cities('category=laser_cutting'), []);
  } finally {
    t.db.prepare("UPDATE makers SET listing_status = 'claimed' WHERE id = ?").run(id.leipzig);
  }
});

test('makers: a wrong filter is refused with 400, other roles with 403', async () => {
  const architect = await newArchitect();
  for (const [query, field] of [['', 'category'], ['category=casting', 'category'], ['category=3d_printing&scale=1:200', 'scale']]) {
    const response = await architect.get(`/api/makers?${query}`);
    assertRefused(response, 400, 'invalid_request', query);
    assert.deepEqual(Object.keys(response.body.fields), [field]);
  }
  for (const client of [berlin, admin]) assertRefused(await client.get('/api/makers?category=3d_printing'), 403, 'wrong_role');
});

// ---- POST /api/requests ----

test('create: saves the request for the signed-in architect, its makers and the file', async () => {
  const architect = await newArchitect();
  const filesBefore = storedFiles();
  const response = await send(architect, {
    material_colour: 'White resin', approximate_size: '40 x 60 cm', notes: 'Two copies', delivery_method: 'pickup',
    architect_id: '1', status: 'accepted', // ignored: these never come from the browser
  });
  assert.equal(response.status, 201);
  assert.deepEqual(Object.keys(response.body), ['id']);

  const row = requestRow(response.body.id);
  assert.deepEqual(
    [row.architect_id, row.category, row.scale, row.deadline, row.budget_range, row.delivery_method, row.material_colour, row.approximate_size, row.notes, row.status],
    [architect.id, '3d_printing', 200, deadline, '250_500', 'pickup', 'White resin', '40 x 60 cm', 'Two copies', 'open'],
  );
  assert.deepEqual(recipientRows(row.id).map((r) => [r.maker_id, r.status]), [[id.berlin, 'sent'], [id.hamburg, 'sent']]);

  assert.equal(row.file_name, 'Wettbewerb-Grünau.stl');
  assert.match(row.file_path, /^[0-9a-f-]{36}\.stl$/); // random name on the server
  assert.equal(fs.readFileSync(path.join(process.env.UPLOAD_DIR, row.file_path), 'utf8'), FILE_TEXT);
  assert.equal(storedFiles(), filesBefore + 1);
});

test('create: every broken rule is refused under its field, and nothing is saved', async () => {
  const architect = await newArchitect();
  const before = savedCounts();
  const filesBefore = storedFiles();
  const stl = (content, name = 'model.stl') => new File([content], name);
  for (const [overrides, field, file] of [
    [{}, 'file', null], // rule 2
    [{}, 'file', stl('x', 'model.pdf')],
    [{}, 'file', stl('')],
    [{}, 'file', stl(new Uint8Array(1024 * 1024 + 1))], // over MAX_UPLOAD_MB
    [{ category: null }, 'category'],
    [{ scale: null }, 'scale'],
    [{ scale: '1:200' }, 'scale'],
    [{ deadline: null }, 'deadline'],
    [{ deadline: plusDays(earliestDeadline(today), -1) }, 'deadline'], // rule 3
    [{ budget_range: 'cheap' }, 'budget_range'],
    [{ delivery_method: 'drone' }, 'delivery_method'],
    [{ notes: 'x'.repeat(501) }, 'notes'],
    [{ makerIds: null }, 'makers'], // rule 4: 1 to 5
    [{ makerIds: '1,2,3,4,5,6' }, 'makers'],
    [{ makerIds: String(id.leipzig) }, 'makers'], // rule 5: offers no 3D printing
    [{ makerIds: `${id.berlin},${id.hamburg}`, scale: '60' }, 'makers'], // rule 5: Hamburg starts at 1:100
    [{ makerIds: '99999' }, 'makers'],
  ]) {
    const label = `${field}: ${JSON.stringify(overrides).slice(0, 60)} ${file?.name ?? ''}`;
    const response = await send(architect, overrides, file);
    assertRefused(response, 400, 'invalid_request', label);
    assert.deepEqual(Object.keys(response.body.fields), [field], label);
  }
  assert.deepEqual(savedCounts(), before);
  await assertStoredFiles(filesBefore);
});

test('create: makers and admins are refused, and nothing is saved', async () => {
  const before = savedCounts();
  const filesBefore = storedFiles();
  for (const client of [berlin, admin]) assertRefused(await send(client), 403, 'wrong_role');
  assert.deepEqual(savedCounts(), before);
  assert.equal(storedFiles(), filesBefore);
});

test('create: the 11th request on one day is refused (rule 4), the next day works again', async () => {
  const architect = await newArchitect();
  for (let i = 0; i < 10; i++) await newRequest(architect, { makerIds: String(id.berlin) });
  const before = savedCounts();
  const filesBefore = storedFiles();
  assertRefused(await send(architect), 429, 'daily_limit');
  assert.deepEqual(savedCounts(), before);
  assert.equal(storedFiles(), filesBefore);

  assert.equal((await send(await newArchitect())).status, 201); // the limit is per architect
  t.db.prepare("UPDATE quote_requests SET created_at = datetime('now', '-1 day') WHERE architect_id = ?").run(architect.id);
  assert.equal((await send(architect)).status, 201);
});

// ---- GET /api/requests and /api/requests/:id ----

test('my requests: list and detail show only my own', async () => {
  const [owner, other] = [await newArchitect(), await newArchitect()];
  const first = await newRequest(owner);
  const second = await newRequest(owner, { makerIds: String(id.berlin) });
  const foreign = await newRequest(other);
  assert.equal((await hamburg.post(`/api/maker/requests/${first}/quote`, QUOTE)).status, 201);

  const list = await owner.get('/api/requests');
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.requests.map((r) => [r.id, r.makerCount, r.quoteCount, r.status]), [[second, 1, 0, 'open'], [first, 2, 1, 'open']]);
  assert.deepEqual((await other.get('/api/requests')).body.requests.map((r) => r.id), [foreign]);
  assert.deepEqual((await (await newArchitect()).get('/api/requests')).body, { requests: [] });

  const detail = await owner.get(`/api/requests/${first}`);
  assert.equal(detail.status, 200);
  assert.deepEqual([detail.body.request.id, detail.body.request.scale, detail.body.request.fileName], [first, 200, 'Wettbewerb-Grünau.stl']);
  assert.ok(!('file_path' in detail.body.request) && !JSON.stringify(detail.body).includes(requestRow(first).file_path));
  assert.deepEqual(
    detail.body.request.quotes.map((q) => [q.makerId, q.status, q.priceCents, q.deliveryDate, q.message]),
    [[id.hamburg, 'replied', 34000, deliveryDate, QUOTE.message], [id.berlin, 'sent', null, null, null]],
  );

  // Someone else's request looks exactly like one that doesn't exist
  const notMine = await other.get(`/api/requests/${first}`);
  assertRefused(notMine, 404, 'not_found');
  for (const address of ['99999', 'abc', '0']) assert.deepEqual((await owner.get(`/api/requests/${address}`)).body, notMine.body);
  for (const client of [berlin, admin]) {
    assertRefused(await client.get('/api/requests'), 403, 'wrong_role');
    assertRefused(await client.get(`/api/requests/${first}`), 403, 'wrong_role');
  }
});

// ---- GET /api/requests/:id/file ----

test('file: the owner and the chosen makers can download it, nobody else (rule 10)', async () => {
  const owner = await newArchitect();
  const requestId = await newRequest(owner, { makerIds: String(id.berlin) });
  const url = `/api/requests/${requestId}/file`;
  for (const client of [owner, berlin]) {
    const response = await client.get(url);
    assert.equal(response.status, 200);
    assert.equal(response.body, FILE_TEXT);
    assert.match(response.headers.get('content-disposition'), /^attachment; .*Wettbewerb-Gr%C3%BCnau\.stl/);
  }

  for (const client of [await newArchitect(), hamburg]) {
    const response = await client.get(url);
    assertRefused(response, 404, 'not_found');
    assert.ok(!JSON.stringify(response.body).includes(FILE_TEXT));
  }
  assertRefused(await admin.get(url), 403, 'wrong_role');
  assertRefused(await owner.get('/api/requests/99999/file'), 404, 'not_found');

  // After the 60 days nobody gets it any more, also not the owner
  t.db.prepare("UPDATE quote_requests SET file_deleted_at = datetime('now') WHERE id = ?").run(requestId);
  for (const client of [owner, berlin]) assertRefused(await client.get(url), 404, 'not_found');
});

// ---- GET /api/maker/requests and /api/maker/requests/:id ----

test('maker inbox: only requests sent to me, and never another maker\'s quote', async () => {
  const architect = await newArchitect();
  const both = await newRequest(architect);
  const onlyBerlin = await newRequest(architect, { makerIds: String(id.berlin) });
  assert.equal((await berlin.post(`/api/maker/requests/${both}/quote`, { ...QUOTE, price_eur: 777 })).status, 201);

  const inbox = async (client) => {
    const response = await client.get('/api/maker/requests');
    assert.equal(response.status, 200);
    return new Map(response.body.requests.map((r) => [r.id, r]));
  };
  const berlinInbox = await inbox(berlin);
  assert.deepEqual([berlinInbox.get(both).outcome, berlinInbox.get(both).myQuote.priceCents], ['waiting', 77700]);
  assert.deepEqual([berlinInbox.get(onlyBerlin).outcome, berlinInbox.get(onlyBerlin).myQuote], ['new', null]);
  const hamburgInbox = await inbox(hamburg);
  assert.ok(hamburgInbox.has(both) && !hamburgInbox.has(onlyBerlin));
  assert.ok(!(await inbox(leipzig)).has(both));

  const detail = await hamburg.get(`/api/maker/requests/${both}`);
  assert.equal(detail.status, 200);
  assert.deepEqual([detail.body.request.id, detail.body.request.architectName, detail.body.request.outcome], [both, 'Test Architect', 'new']);
  assert.equal(detail.body.request.myQuote, null);
  assert.doesNotMatch(JSON.stringify([detail.body, hamburgInbox.get(both)]), /77700|Druckwerk/);

  assertRefused(await hamburg.get(`/api/maker/requests/${onlyBerlin}`), 404, 'not_found');
  assertRefused(await hamburg.get('/api/maker/requests/abc'), 404, 'not_found');
  for (const client of [architect, admin]) {
    assertRefused(await client.get('/api/maker/requests'), 403, 'wrong_role');
    assertRefused(await client.get(`/api/maker/requests/${both}`), 403, 'wrong_role');
  }
});

test('a maker account without a claimed listing is refused with 403', async () => {
  const requestId = await newRequest(await newArchitect());
  const owner = t.db.prepare('SELECT owner_user_id AS id FROM makers WHERE id = ?').get(id.berlin).id;
  t.db.prepare('UPDATE makers SET owner_user_id = NULL WHERE id = ?').run(id.berlin);
  try {
    assertRefused(await berlin.get('/api/maker/requests'), 403, 'no_listing');
    assertRefused(await berlin.get(`/api/maker/requests/${requestId}`), 403, 'no_listing');
    assertRefused(await berlin.post(`/api/maker/requests/${requestId}/quote`, QUOTE), 403, 'no_listing');
  } finally {
    t.db.prepare('UPDATE makers SET owner_user_id = ? WHERE id = ?').run(owner, id.berlin);
  }
  assert.ok(recipientRows(requestId).every((r) => r.status === 'sent'));
});

// ---- POST /api/maker/requests/:id/quote ----

test('quote: saves my price, date and message, on my row only', async () => {
  const requestId = await newRequest(await newArchitect());
  const response = await berlin.post(`/api/maker/requests/${requestId}/quote`, { ...QUOTE, maker_id: id.hamburg, accepted_at: today });
  assert.equal(response.status, 201);
  assert.equal(response.body.request.outcome, 'waiting');
  assert.deepEqual(
    [response.body.request.myQuote.priceCents, response.body.request.myQuote.deliveryDate, response.body.request.myQuote.message],
    [34000, deliveryDate, QUOTE.message],
  );
  const [mine, other] = recipientRows(requestId);
  assert.deepEqual([mine.maker_id, mine.status, mine.price_cents, mine.delivery_date, mine.accepted_at], [id.berlin, 'replied', 34000, deliveryDate, null]);
  assert.ok(mine.responded_at);
  assert.deepEqual([other.status, other.price_cents], ['sent', null]);
});

test('quote: wrong fields, wrong maker, wrong role, twice and too late are refused; nothing changes', async () => {
  const architect = await newArchitect();
  const requestId = await newRequest(architect, { makerIds: String(id.berlin) });
  const url = `/api/maker/requests/${requestId}/quote`;
  const untouched = recipientRows(requestId);
  for (const [change, field] of [
    [{ price_eur: 0 }, 'price_eur'],
    [{ price_eur: 100_001 }, 'price_eur'],
    [{ price_eur: '12.50' }, 'price_eur'],
    [{ delivery_date: undefined }, 'delivery_date'],
    [{ delivery_date: today }, 'delivery_date'],
    [{ delivery_date: plusDays(deadline, 1) }, 'delivery_date'],
    [{ message: 'x'.repeat(501) }, 'message'],
  ]) {
    const response = await berlin.post(url, { ...QUOTE, ...change });
    assertRefused(response, 400, 'invalid_request', JSON.stringify(change).slice(0, 60));
    assert.deepEqual(Object.keys(response.body.fields), [field]);
  }
  assertRefused(await hamburg.post(url, QUOTE), 404, 'not_found'); // not sent to Hamburg
  for (const client of [architect, admin]) assertRefused(await client.post(url, QUOTE), 403, 'wrong_role');
  assert.deepEqual(recipientRows(requestId), untouched);

  assert.equal((await berlin.post(url, QUOTE)).status, 201);
  const quoted = recipientRows(requestId);
  assertRefused(await berlin.post(url, { ...QUOTE, price_eur: 1 }), 409, 'already_quoted');
  assert.deepEqual(recipientRows(requestId), quoted);

  const closed = await newRequest(architect);
  assert.equal((await berlin.post(`/api/maker/requests/${closed}/quote`, QUOTE)).status, 201);
  assert.equal((await architect.post(`/api/requests/${closed}/quotes/${id.berlin}/accept`)).status, 200);
  const rows = recipientRows(closed);
  assertRefused(await hamburg.post(`/api/maker/requests/${closed}/quote`, QUOTE), 409, 'request_closed');
  assert.deepEqual(recipientRows(closed), rows);
});

// ---- POST /api/requests/:id/quotes/:makerId/accept ----

test('accept: refused for everyone else and for a quote that does not exist, then saved once', async () => {
  const [owner, other] = [await newArchitect(), await newArchitect()];
  const requestId = await newRequest(owner);
  const url = (makerId) => `/api/requests/${requestId}/quotes/${makerId}/accept`;
  assert.equal((await berlin.post(`/api/maker/requests/${requestId}/quote`, QUOTE)).status, 201);
  const state = () => [requestRow(requestId), recipientRows(requestId)];
  const open = state();

  assertRefused(await other.post(url(id.berlin)), 404, 'not_found');
  for (const client of [berlin, admin]) assertRefused(await client.post(url(id.berlin)), 403, 'wrong_role');
  assertRefused(await owner.post(url(id.hamburg)), 404, 'not_found'); // Hamburg hasn't sent a quote
  assertRefused(await owner.post(url(id.leipzig)), 404, 'not_found'); // not on this request
  assert.deepEqual(state(), open);

  const accepted = await owner.post(url(id.berlin));
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.request.status, 'accepted');
  assert.deepEqual(accepted.body.request.quotes.filter((q) => q.acceptedAt).map((q) => q.makerId), [id.berlin]);
  const saved = state();
  assert.equal(saved[0].status, 'accepted');
  assert.deepEqual(saved[1].map((r) => r.accepted_at !== null), [true, false]);

  assertRefused(await owner.post(url(id.berlin)), 409, 'already_accepted');
  assert.deepEqual(state(), saved);
  const outcome = async (client) => (await client.get(`/api/maker/requests/${requestId}`)).body.request.outcome;
  assert.deepEqual([await outcome(berlin), await outcome(hamburg)], ['accepted', 'not_selected']);
});
