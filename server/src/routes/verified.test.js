// The Verified badge (rule 8; docs/flow-3.md, step 4b).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { photoForm, startSeededServer } from '../testing/flowHelpers.js';

let t;
let admin;
let maker;
let lea;
before(async () => {
  t = await startSeededServer();
  admin = await t.signedIn('admin@archmakers.test');
  maker = await t.signedIn('druckwerk@archmakers.test');
  lea = await t.signedIn('lea.hoffmann@archmakers.test');
});
after(() => t.close());
const URL = '/api/admin/makers/1/verified';
const badge = async () => (await t.client().get('/api/makers/3d-druckwerk-berlin')).body.maker.verified;

test('needs the approval and all four criteria, and disappears when one is lost', async () => {
  assert.equal((await admin.put(URL, { verified: true })).body.error, 'criteria_not_met');
  let last;
  for (let i = 0; i < 5; i++) last = (await maker.post('/api/maker/listing/photos', photoForm())).body.photo.id;
  assert.equal((await admin.put(URL, { verified: true })).status, 409); // no response rate yet = not met

  const { id } = (await t.sendRequest(lea, [1])).body;
  await maker.post(`/api/maker/requests/${id}/decline`, { reason: 'too_busy' }); // answered in time: 100%
  assert.equal(await badge(), false); // criteria alone are not enough
  const granted = await admin.put(URL, { verified: true });
  assert.equal(granted.status, 200);
  assert.deepEqual(granted.body.maker.criteria, { claimed: true, pro: true, photos: true, responseRate: true });
  assert.equal(await badge(), true);
  const listed = (await lea.get('/api/makers?category=3d_printing')).body.makers;
  assert.deepEqual(listed.map((m) => m.verified), listed.map((m) => m.id === 1));

  await maker.delete(`/api/maker/listing/photos/${last}`);
  assert.equal(await badge(), false);
  await maker.post('/api/maker/listing/photos', photoForm());
  assert.equal(await badge(), true);
  assert.equal((await admin.put(URL, { verified: false })).status, 200);
  assert.equal(await badge(), false);
});

test('refusals: wrong role, unknown or unclaimed listing, wrong value', async () => {
  for (const client of [maker, lea]) {
    assert.equal((await client.get('/api/admin/makers')).status, 403);
    assert.equal((await client.put(URL, { verified: true })).status, 403);
  }
  assert.equal((await admin.put('/api/admin/makers/999/verified', { verified: true })).status, 404);
  assert.equal((await admin.put(`/api/admin/makers/${t.makerId('laserschnitt-ehrenfeld')}/verified`, { verified: false })).status, 404);
  for (const verified of ['true', 1, undefined]) assert.equal((await admin.put(URL, { verified })).status, 400);
  assert.equal((await admin.get('/api/admin/makers')).body.makers.length, 3);
});

test('the admin list shows claimed listings with their criteria; refused changes save nothing', async () => {
  const listed = await admin.get('/api/admin/makers');
  assert.equal(listed.status, 200);
  assert.deepEqual(listed.body.makers.map((m) => m.city).sort(), ['Berlin', 'Hamburg', 'Leipzig']); // no unclaimed ones
  const hamburg = listed.body.makers.find((m) => m.city === 'Hamburg');
  assert.deepEqual([hamburg.approved, hamburg.verified, hamburg.photos], [false, false, []]);
  assert.deepEqual(hamburg.criteria, { claimed: true, pro: true, photos: false, responseRate: false });

  const approvals = () => t.db.prepare('SELECT id, is_verified FROM makers ORDER BY id').all();
  const before = approvals();
  const url = `/api/admin/makers/${hamburg.id}/verified`;
  assert.equal((await admin.put(url, { verified: true })).body.error, 'criteria_not_met');
  assert.equal((await admin.put(url, { verified: 'true' })).body.error, 'invalid_request');
  for (const client of [maker, lea]) assert.equal((await client.put(url, { verified: true })).body.error, 'wrong_role');
  assert.deepEqual(approvals(), before);
});
