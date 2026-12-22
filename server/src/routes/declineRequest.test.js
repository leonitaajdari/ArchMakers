// Declining a request (docs/flow-2.md, step 6): a maker answers once, and only while it is open.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { deliveryDate, startSeededServer } from '../testing/flowHelpers.js';

let t;
let lea;
let druckwerk;
let hamburg;
before(async () => {
  t = await startSeededServer();
  lea = await t.signedIn('lea.hoffmann@archmakers.test');
  druckwerk = await t.signedIn('druckwerk@archmakers.test');
  hamburg = await t.signedIn('hamburg-nord@archmakers.test');
});
after(() => t.close());
const quote = { price_eur: 340, delivery_date: deliveryDate };

test('decline once; the architect sees the reason; the other maker can still quote', async () => {
  const { id } = (await t.sendRequest(lea, [1, 2])).body;
  const url = `/api/maker/requests/${id}`;
  assert.equal((await druckwerk.post(`${url}/decline`, {})).body.fields.reason, 'Choose a reason.');
  assert.equal((await druckwerk.post(`${url}/decline`, { reason: 'bored' })).status, 400);

  const declined = await druckwerk.post(`${url}/decline`, { reason: 'too_busy' });
  assert.equal(declined.status, 200);
  assert.equal(declined.body.request.outcome, 'declined');

  assert.equal((await druckwerk.post(`${url}/quote`, quote)).body.error, 'already_declined');
  assert.equal((await druckwerk.post(`${url}/decline`, { reason: 'other' })).body.error, 'already_declined');
  assert.equal((await hamburg.post(`${url}/quote`, quote)).status, 201);
  assert.equal((await hamburg.post(`${url}/decline`, { reason: 'other' })).body.error, 'already_quoted');
  // The other maker's decline is not visible to this maker
  assert.doesNotMatch(JSON.stringify((await hamburg.get(url)).body), /too_busy|Druckwerk/);

  const seen = (await lea.get(`/api/requests/${id}`)).body.request.quotes.find((q) => q.makerId === 1);
  assert.deepEqual([seen.status, seen.declineReason], ['declined', 'too_busy']);
  assert.equal((await lea.post(`/api/requests/${id}/quotes/1/accept`)).status, 404); // nothing to accept

  assert.equal((await lea.post(`/api/requests/${id}/quotes/2/accept`)).status, 200);
  assert.equal((await druckwerk.get(url)).body.request.outcome, 'declined'); // not "not selected"
});

test('not my request → 404, wrong role → 403, closed → 409, and a quote and decline at once → one answer', async () => {
  const { id } = (await t.sendRequest(lea, [1])).body;
  assert.equal((await hamburg.post(`/api/maker/requests/${id}/decline`, { reason: 'other' })).status, 404);
  assert.equal((await lea.post(`/api/maker/requests/${id}/decline`, { reason: 'other' })).status, 403);

  const both = await Promise.all([
    druckwerk.post(`/api/maker/requests/${id}/quote`, quote),
    druckwerk.post(`/api/maker/requests/${id}/decline`, { reason: 'other' }),
  ]);
  assert.equal(both.filter((r) => r.status === 409).length, 1);

  const second = (await t.sendRequest(lea, [1, 2])).body.id;
  await hamburg.post(`/api/maker/requests/${second}/quote`, quote);
  await lea.post(`/api/requests/${second}/quotes/2/accept`);
  const late = await druckwerk.post(`/api/maker/requests/${second}/decline`, { reason: 'other' });
  assert.deepEqual([late.status, late.body.error], [409, 'request_closed']);
});
