// Claiming a listing (docs/flow-2.md, steps 1–3).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startSeededServer } from '../testing/flowHelpers.js';

const GIESING = 'modellwerkstatt-muenchen-giesing';
const EHRENFELD = 'laserschnitt-ehrenfeld';
let t;
let admin;
before(async () => {
  t = await startSeededServer();
  admin = await t.signedIn('admin@archmakers.test');
});
after(() => t.close());

async function claim(slug, email, extra = {}) {
  const client = t.client();
  const response = await client.post('/api/auth/register-maker', { slug, email, name: 'Petra Wagner', password: 'a-long-test-password', ...extra });
  return { client, response };
}

test('an unclaimed page is open and never contains the phone number or email', async () => {
  const response = await t.client().get(`/api/makers/${GIESING}`);
  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(response.body.maker).sort(), ['categories', 'city', 'name', 'slug', 'status', 'website']);
  assert.doesNotMatch(JSON.stringify(response.body), /99998123|info@/);
  assert.equal((await t.client().get('/api/makers/no-such-company')).status, 404);
});

test('a hidden listing is not found, and can not be claimed', async () => {
  t.db.prepare("INSERT INTO makers (name, slug, city, listing_status) VALUES ('Hidden', 'hidden-one', 'Berlin', 'hidden')").run();
  assert.equal((await t.client().get('/api/makers/hidden-one')).status, 404);
  assert.equal((await claim('hidden-one', 'hidden@archmakers.test')).response.status, 404);
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM users WHERE email = 'hidden@archmakers.test'").get().n, 0);
});

test('claim form: role in the body is ignored; field errors; a taken email saves nothing', async () => {
  const { client, response } = await claim(EHRENFELD, 'role-test@archmakers.test', { role: 'admin', maker_id: 1, status: 'approved' });
  assert.equal(response.status, 201);
  assert.equal(response.body.user.role, 'maker');
  assert.equal(response.body.user.maker, null);
  assert.equal(response.body.claim.status, 'pending');
  assert.equal((await client.get('/api/admin/claims')).status, 403);

  // A waiting maker sees only their own claim
  assert.equal((await client.get('/api/claims/mine')).body.claim.maker.slug, EHRENFELD);
  for (const url of ['/api/maker/requests', '/api/maker/listing']) {
    const refused = await client.get(url);
    assert.equal(refused.status, 403);
    assert.equal(refused.body.error, 'no_listing');
  }
  const again = await client.post('/api/claims', { slug: GIESING });
  assert.deepEqual([again.status, again.body.error], [409, 'claim_pending']);

  const bad = (await claim(EHRENFELD, 'not-an-email', { password: 'short' })).response;
  assert.equal(bad.status, 400);
  assert.deepEqual(Object.keys(bad.body.fields).sort(), ['email', 'password']);

  const claims = () => t.db.prepare('SELECT COUNT(*) AS n FROM claims').get().n;
  const before = claims();
  const taken = (await claim(EHRENFELD, 'lea.hoffmann@archmakers.test')).response;
  assert.equal(taken.status, 409);
  assert.ok(taken.body.fields.email);
  assert.equal(claims(), before);
});

test('two claims on one listing approved at the same moment: one owner, one trial', async () => {
  const people = [await claim(GIESING, 'first@modellwerkstatt-giesing.test'), await claim(GIESING, 'second@gmx.test')];
  const pending = (await admin.get('/api/admin/claims')).body.claims.filter((c) => c.maker.slug === GIESING);
  assert.deepEqual(pending.map((c) => c.emailMatchesWebsite), [true, false]);

  const answers = await Promise.all(pending.map((c) => admin.post(`/api/admin/claims/${c.id}/approve`)));
  assert.deepEqual(answers.map((a) => a.status).sort(), [200, 409]);

  const maker = t.db.prepare('SELECT id, owner_user_id AS owner, listing_status AS status FROM makers WHERE slug = ?').get(GIESING);
  assert.equal(maker.status, 'claimed');
  const winner = answers.find((a) => a.status === 200).body.claim;
  assert.equal(t.db.prepare('SELECT email FROM users WHERE id = ?').get(maker.owner).email, winner.claimant.email);
  assert.deepEqual(t.db.prepare('SELECT status FROM claims WHERE maker_id = ? ORDER BY status').all(maker.id).map((c) => c.status), ['approved', 'rejected']);
  assert.deepEqual(t.db.prepare('SELECT status FROM subscriptions WHERE maker_id = ?').all(maker.id), [{ status: 'trialing' }]);

  // The winner gets in without signing in again; the other can claim another listing, but not this one
  const [won, lost] = people[0].response.body.user.email === winner.claimant.email ? people : [...people].reverse();
  assert.equal((await won.client.get('/api/maker/requests')).status, 200);
  assert.equal((await won.client.post('/api/claims', { slug: EHRENFELD })).body.error, 'has_listing');
  assert.equal((await lost.client.post('/api/claims', { slug: GIESING })).body.error, 'already_claimed');
  assert.equal((await lost.client.post('/api/claims', {})).status, 400);
  assert.equal((await lost.client.post('/api/claims', { slug: 'nope' })).status, 404);
  assert.equal((await lost.client.post('/api/claims', { slug: EHRENFELD })).status, 201);
});

test('a decided claim stays decided; other roles are refused', async () => {
  const [next] = (await admin.get('/api/admin/claims')).body.claims;
  const architect = await t.signedIn('lea.hoffmann@archmakers.test');
  const maker = await t.signedIn('druckwerk@archmakers.test');
  for (const client of [architect, maker]) {
    assert.equal((await client.get('/api/admin/claims')).status, 403);
    assert.equal((await client.post(`/api/admin/claims/${next.id}/approve`)).status, 403);
  }
  assert.equal((await architect.get('/api/claims/mine')).status, 403);
  assert.equal((await admin.post('/api/claims', { slug: EHRENFELD })).status, 403);

  assert.equal((await admin.post(`/api/admin/claims/${next.id}/reject`)).body.claim.status, 'rejected');
  for (const action of ['approve', 'reject']) {
    assert.equal((await admin.post(`/api/admin/claims/${next.id}/${action}`)).status, 409);
  }
  assert.equal((await admin.post('/api/admin/claims/99999/approve')).status, 404);
  assert.equal((await admin.post('/api/admin/claims/abc/reject')).status, 404);
});

test('refused decisions change nothing; a rejected claim leaves the listing free; claiming again is saved', async () => {
  const { client, response } = await claim(EHRENFELD, 'mia@laserschnitt.test');
  assert.equal(response.status, 201);
  const { claim: pending, user } = response.body;
  const claimRow = () => t.db.prepare('SELECT * FROM claims WHERE id = ?').get(pending.id);
  const listing = () => t.db.prepare('SELECT * FROM makers WHERE slug = ?').get(EHRENFELD);
  const [claimBefore, listingBefore] = [claimRow(), listing()];
  assert.deepEqual([claimBefore.status, claimBefore.user_id, claimBefore.maker_id], ['pending', user.id, listingBefore.id]);

  for (const stranger of [client, await t.signedIn('lea.hoffmann@archmakers.test'), await t.signedIn('druckwerk@archmakers.test')]) {
    for (const action of ['approve', 'reject']) {
      const refused = await stranger.post(`/api/admin/claims/${pending.id}/${action}`);
      assert.deepEqual([refused.status, refused.body.error], [403, 'wrong_role']);
    }
  }
  assert.deepEqual([claimRow(), listing()], [claimBefore, listingBefore]);

  // A company that already has an owner can't be claimed, and no account is created
  const taken = (await claim('3d-druckwerk-berlin', 'late@archmakers.test')).response;
  assert.deepEqual([taken.status, taken.body.error], [409, 'already_claimed']);
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM users WHERE email = 'late@archmakers.test'").get().n, 0);

  assert.equal((await admin.post(`/api/admin/claims/${pending.id}/reject`)).status, 200);
  assert.equal(claimRow().status, 'rejected');
  assert.ok(claimRow().decided_at);
  assert.deepEqual(listing(), listingBefore); // still unclaimed, no owner
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM subscriptions WHERE maker_id = ?').get(listingBefore.id).n, 0);

  const again = await client.post('/api/claims', { slug: EHRENFELD, user_id: 1 });
  assert.equal(again.status, 201);
  const saved = t.db.prepare('SELECT user_id, maker_id, status FROM claims WHERE id = ?').get(again.body.claim.id);
  assert.deepEqual(saved, { user_id: user.id, maker_id: listingBefore.id, status: 'pending' });
  assert.equal((await client.post('/api/claims', { slug: EHRENFELD })).body.error, 'claim_pending');
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM claims WHERE user_id = ?').get(user.id).n, 2);
});
