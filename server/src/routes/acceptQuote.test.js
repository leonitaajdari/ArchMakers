// Test 1 — the most important rule (rule 18, docs/flow-1.md):
// an open request ends up with exactly ONE accepted quote, even when two
// different quotes are accepted at the same moment.
//
// Real app + temporary database + seed users. Two makers quote, then two
// accept calls for different quotes are sent together with Promise.all.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../testing/testServer.js';
import { earliestDeadline, todayInBerlin } from '../validators/quoteRequest.js';

const PASSWORD = 'archmakers-dev'; // dev seed password (docs/flow-1.md, section 10)
const ROUNDS = 5; // repeat the race a few times, so a lucky ordering can't hide a bug

let t;
let architect;
let makers;
let deadline;
let deliveryDate;

before(async () => {
  t = await startTestServer();
  const { seedDevData } = await import('../db/seed.js');
  await seedDevData(t.db);

  const signedIn = async (email) => {
    const client = t.client();
    assert.equal((await client.signIn(email, PASSWORD)).status, 200);
    return client;
  };
  architect = await signedIn('lea.hoffmann@archmakers.test');
  makers = [await signedIn('druckwerk@archmakers.test'), await signedIn('hamburg-nord@archmakers.test')];

  // Dates relative to today, so the test never goes stale
  const earliest = earliestDeadline(todayInBerlin());
  const plusDays = (iso, days) => new Date(Date.parse(iso) + days * 864e5).toISOString().slice(0, 10);
  deadline = plusDays(earliest, 14);
  deliveryDate = plusDays(earliest, 7);
});
after(() => t.close());

// Architect sends a request to makers 1 and 2; both send a quote. Returns the request id.
async function openRequestWithTwoQuotes() {
  const form = new FormData();
  const fields = { category: '3d_printing', scale: '200', deadline, budget_range: '250_500', makerIds: '1,2' };
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append('file', new Blob(['solid wettbewerb']), 'wettbewerb-leipzig.stl');

  const created = await architect.post('/api/requests', form);
  assert.equal(created.status, 201);
  const id = created.body.id;

  const prices = [340, 295];
  for (const [i, maker] of makers.entries()) {
    const quote = await maker.post(`/api/maker/requests/${id}/quote`, { price_eur: prices[i], delivery_date: deliveryDate });
    assert.equal(quote.status, 201);
  }
  return id;
}

test('two competing accepts on different quotes: one 200, one 409, one accepted quote saved', async () => {
  for (let round = 1; round <= ROUNDS; round++) {
    const id = await openRequestWithTwoQuotes();

    // Both accepts leave the "browser" at the same time
    const [first, second] = await Promise.all([
      architect.post(`/api/requests/${id}/quotes/1/accept`),
      architect.post(`/api/requests/${id}/quotes/2/accept`),
    ]);

    const statuses = [first.status, second.status].sort();
    assert.deepEqual(statuses, [200, 409], `round ${round}: got ${statuses}`);
    const loser = first.status === 409 ? first : second;
    assert.equal(loser.body.error, 'already_accepted');
    assert.match(loser.body.message, /You already accepted a quote from .+ for this request\./);

    // What is saved in the database
    const request = t.db.prepare('SELECT status, accepted_at FROM quote_requests WHERE id = ?').get(id);
    assert.equal(request.status, 'accepted');
    assert.ok(request.accepted_at);

    const accepted = t.db
      .prepare('SELECT maker_id FROM quote_request_recipients WHERE quote_request_id = ? AND accepted_at IS NOT NULL')
      .all(id);
    assert.equal(accepted.length, 1, `round ${round}: exactly one accepted quote`);

    // The quote the 200 answer reports as accepted is the one in the database
    const winner = first.status === 200 ? first : second;
    const winnerAccepted = winner.body.request.quotes.filter((q) => q.acceptedAt).map((q) => q.makerId);
    assert.deepEqual(winnerAccepted, [accepted[0].maker_id]);
  }
});

test('the database itself refuses a second accepted quote (safety net under the code)', async () => {
  const id = await openRequestWithTwoQuotes();
  assert.equal((await architect.post(`/api/requests/${id}/quotes/1/accept`)).status, 200);

  // Skip the app entirely and try to mark the other quote as accepted in SQL
  assert.throws(
    () =>
      t.db
        .prepare("UPDATE quote_request_recipients SET accepted_at = datetime('now') WHERE quote_request_id = ? AND maker_id = 2")
        .run(id),
    /UNIQUE constraint failed/,
  );
});
