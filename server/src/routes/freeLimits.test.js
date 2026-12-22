// Rule 7: a Free listing gets 3 requests a month (docs/flow-3.md, section 5), and Pro comes first.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startSeededServer } from '../testing/flowHelpers.js';

let t;
let lea;
let jonas;
let hamburg;
let simulate;
const FREE = 'hamburg-nord@archmakers.test';
before(async () => {
  t = await startSeededServer();
  lea = await t.signedIn('lea.hoffmann@archmakers.test');
  jonas = await t.signedIn('jonas.becker@archmakers.test');
  hamburg = await t.signedIn(FREE);
  ({ simulate } = await import('../services/plans/simulate.js'));
});
after(() => t.close());

const list = async () => (await lea.get('/api/makers?category=3d_printing&scale=200&budget=250_500')).body.makers.map((m) => m.id);
const missed = async () => (await hamburg.get('/api/maker/plan')).body.plan.requests.missed;

test('Pro first, then the limit: also with two architects at once, until next month or Pro', async () => {
  // Rename so that by name alone the Free maker would come first
  t.db.prepare("UPDATE makers SET name = '01 Modelle' WHERE id = 2").run();
  assert.deepEqual(await list(), [2, 1]);
  simulate(FREE, 'trial-ended');
  assert.deepEqual(await list(), [1, 2]);

  for (let i = 0; i < 2; i++) assert.equal((await t.sendRequest(lea, [2])).status, 201);
  assert.equal(await missed(), 0);

  // One place left, two architects at the same moment
  const files = () => fs.readdirSync(process.env.UPLOAD_DIR).length;
  const filesBefore = files();
  const race = await Promise.all([t.sendRequest(lea, [1, 2]), t.sendRequest(jonas, [2])]);
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 400]);
  const refused = race.find((r) => r.status === 400);
  assert.equal(refused.body.fields.makers, "01 Modelle isn't available right now. Choose another maker.");
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM quote_request_recipients WHERE maker_id = 2').get().n, 3);
  await new Promise((resolve) => setTimeout(resolve, 100)); // the refused file is removed in the background
  assert.equal(files(), filesBefore + 1);
  assert.deepEqual(await list(), [1]);

  // Missed: fits and went elsewhere. Not missed: too large a scale, or below the minimum order
  assert.equal((await t.sendRequest(lea, [1])).status, 201);
  assert.equal((await t.sendRequest(lea, [1], { scale: '60' })).status, 201); // Hamburg starts at 1:100
  assert.equal(await missed(), 1);
  t.db.prepare('UPDATE makers SET min_order_cents = 60000 WHERE id = 2').run();
  assert.equal(await missed(), 0);
  t.db.prepare('UPDATE makers SET min_order_cents = 50000 WHERE id = 2').run();
  assert.equal(await missed(), 1);

  // Requests already received stay answerable on Free
  const inbox = (await hamburg.get('/api/maker/requests')).body.requests;
  assert.equal((await hamburg.post(`/api/maker/requests/${inbox[0].id}/decline`, { reason: 'too_busy' })).status, 200);

  // A new month starts at zero
  t.db.prepare("UPDATE quote_request_recipients SET sent_at = datetime(sent_at, '-40 days') WHERE maker_id = 2").run();
  assert.deepEqual(await list(), [1, 2]);
  t.db.prepare("UPDATE quote_request_recipients SET sent_at = datetime(sent_at, '+40 days') WHERE maker_id = 2").run();
  assert.deepEqual(await list(), [1]);

  // Buying Pro lifts the limit straight away
  assert.equal((await hamburg.post('/api/maker/subscription', { billing_period: 'monthly' })).status, 201);
  assert.ok((await list()).includes(2));
  assert.equal(await missed(), 0);
  assert.equal((await t.sendRequest(lea, [2])).status, 201);
});
