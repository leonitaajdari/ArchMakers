// Buying, cancelling and failed payments (docs/flow-3.md, steps 2–6).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startSeededServer } from '../testing/flowHelpers.js';

const MAKER = 'druckwerk@archmakers.test';
let t;
let maker;
let id;
let simulate;
before(async () => {
  t = await startSeededServer();
  maker = await t.signedIn(MAKER);
  id = t.makerId('3d-druckwerk-berlin');
  ({ simulate } = await import('../services/plans/simulate.js'));
});
after(() => t.close());
// Every test starts with a fresh trial
beforeEach(() => {
  t.db.prepare('DELETE FROM subscriptions WHERE maker_id = ?').run(id);
  t.db
    .prepare("INSERT INTO subscriptions (maker_id, billing_period, status, current_period_start, current_period_end) VALUES (?, 'trial', 'trialing', datetime('now'), datetime('now', '+3 months', 'floor'))")
    .run(id);
});

const buy = (body = { billing_period: 'monthly' }) => maker.post('/api/maker/subscription', body);
const paidRows = () => t.db.prepare("SELECT * FROM subscriptions WHERE maker_id = ? AND billing_period <> 'trial' ORDER BY id").all(id);
const trialEnd = () => t.db.prepare("SELECT current_period_end AS e FROM subscriptions WHERE maker_id = ? AND billing_period = 'trial'").get(id).e;

test('two payments at the same moment: one 201, one 409, one paid row', async () => {
  const answers = await Promise.all([buy(), buy({ billing_period: 'yearly' })]);
  assert.deepEqual(answers.map((a) => a.status).sort(), [201, 409]);
  assert.equal(paidRows().length, 1);
});

test('price, dates and maker id in the body are ignored; the paid period starts when the trial ends', async () => {
  const other = t.makerId('architekturmodelle-hamburg-nord');
  const bought = await buy({ billing_period: 'monthly', price_cents: 1, maker_id: other, current_period_end: '2099-01-01 00:00:00' });
  assert.equal(bought.status, 201);
  const [row] = paidRows();
  assert.equal(row.price_cents, 2900);
  assert.equal(row.current_period_start, trialEnd());
  assert.ok(row.current_period_end < '2099');
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM subscriptions WHERE maker_id = ? AND billing_period <> 'trial'").get(other).n, 0);
});

test('refused payment, wrong choice, and no provider in production: nothing is saved', async () => {
  assert.equal((await buy({ billing_period: 'yearly', test_outcome: 'fail' })).status, 402);
  assert.equal((await buy({ billing_period: 'weekly' })).status, 400);
  assert.equal((await buy({})).body.fields.billing_period, 'Choose monthly or yearly.');
  const { env } = await import('../config/env.js');
  env.isProduction = true;
  try {
    assert.equal((await buy()).status, 503);
    assert.throws(() => simulate(MAKER, 'trial-ended'), /never runs in production/);
  } finally {
    env.isProduction = false;
  }
  assert.equal(paidRows().length, 0);
});

test('cancel keeps the end date; twice, or during a trial, is refused; buying again starts after the end', async () => {
  assert.equal((await maker.post('/api/maker/subscription/cancel')).status, 409); // only a trial
  await buy();
  const end = paidRows()[0].current_period_end;
  const cancelled = await maker.post('/api/maker/subscription/cancel');
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.plan.proUntil, end);
  assert.deepEqual([paidRows()[0].status, paidRows()[0].cancel_at_period_end, paidRows()[0].current_period_end], ['active', 1, end]);
  assert.equal((await maker.post('/api/maker/subscription/cancel')).status, 409);

  assert.equal((await buy()).status, 201);
  assert.equal(paidRows()[1].current_period_start, end);

  await maker.post('/api/maker/subscription/cancel');
  simulate(MAKER, 'period-ended');
  assert.equal((await maker.get('/api/maker/plan')).body.plan.level, 'free');
});

test('failed payment: paying in time continues the old period, paying late starts today', async () => {
  await buy();
  simulate(MAKER, 'payment-failed');
  let plan = (await maker.get('/api/maker/plan')).body.plan;
  assert.equal(plan.level, 'pro');
  assert.ok(plan.paymentProblem.payBy);
  assert.equal((await maker.post('/api/maker/subscription/cancel')).status, 409);
  assert.equal((await buy({ billing_period: 'monthly', test_outcome: 'fail' })).status, 402);
  assert.deepEqual((await maker.get('/api/maker/plan')).body.plan.paymentProblem, plan.paymentProblem); // the last day doesn't move

  const oldEnd = paidRows()[0].current_period_end;
  assert.equal((await buy()).status, 201);
  assert.deepEqual(paidRows().map((r) => r.status), ['expired', 'active']);
  assert.equal(paidRows()[1].current_period_start, oldEnd);

  simulate(MAKER, 'payment-failed');
  simulate(MAKER, 'grace-ended');
  plan = (await maker.get('/api/maker/plan')).body.plan;
  assert.deepEqual([plan.level, plan.paymentProblem], ['free', null]);
  const failedEnd = paidRows()[1].current_period_end;
  assert.equal((await buy()).status, 201);
  assert.ok(paidRows()[2].current_period_start > failedEnd);
  assert.equal((await maker.get('/api/maker/plan')).body.plan.level, 'pro');

  simulate(MAKER, 'renewed');
  assert.deepEqual(paidRows().map((r) => r.status), ['expired', 'expired', 'expired', 'active']);
});

test('the price follows the country of the listing: €9 and €90 in North Macedonia and Kosovo', async () => {
  try {
    for (const country of ['MK', 'XK']) {
      t.db.prepare('UPDATE makers SET country = ? WHERE id = ?').run(country, id);
      const { offers } = (await maker.get('/api/maker/plan')).body.plan;
      assert.deepEqual(offers.map((o) => [o.billingPeriod, o.priceCents]), [['monthly', 900], ['yearly', 9000]], country);
    }
    assert.equal((await buy({ billing_period: 'yearly', price_cents: 29000 })).status, 201);
    assert.equal(paidRows()[0].price_cents, 9000);
  } finally {
    t.db.prepare("UPDATE makers SET country = 'DE' WHERE id = ?").run(id);
  }
});

test('month ends: 31 January + 1 month is 28 February', async () => {
  const { periodEnd } = await import('../services/plans/subscriptionActions.js');
  assert.equal(periodEnd('2027-01-31 10:00:00', 'monthly'), '2027-02-28 10:00:00');
  assert.equal(periodEnd('2028-02-29 10:00:00', 'yearly'), '2029-02-28 10:00:00');
});

test('stats: visitors count, the owner, the admin and the claim form do not; Free is refused', async () => {
  const page = '/api/makers/3d-druckwerk-berlin';
  const admin = await t.signedIn('admin@archmakers.test');
  const lea = await t.signedIn('lea.hoffmann@archmakers.test');
  for (const client of [t.client(), lea, maker, admin]) assert.equal((await client.get(page)).status, 200);
  await t.client().get(`${page}?view=claim`);
  await t.sendRequest(lea, [id]);
  const { stats } = (await maker.get('/api/maker/stats')).body;
  assert.deepEqual([stats.month, stats.trial.requests, stats.trial.views], [{ requests: 1, views: 2 }, 1, 2]);

  simulate(MAKER, 'trial-ended');
  assert.equal((await maker.get('/api/maker/stats')).body.error, 'pro_only');
});

test('other roles and makers without a listing are refused', async () => {
  const waiting = t.client();
  await waiting.post('/api/auth/register-maker', { slug: 'laserschnitt-ehrenfeld', name: 'Jo', email: 'jo@archmakers.test', password: 'a-long-test-password' });
  for (const client of [await t.signedIn('lea.hoffmann@archmakers.test'), await t.signedIn('admin@archmakers.test'), waiting]) {
    for (const [method, url] of [['get', 'plan'], ['get', 'stats'], ['post', 'subscription'], ['post', 'subscription/cancel']]) {
      assert.equal((await client[method](`/api/maker/${url}`)).status, 403, url);
    }
  }
});
