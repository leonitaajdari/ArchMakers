// The maker's own listing and photos (docs/flow-2.md, step 4) and rule 5's minimum order.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { photoForm, startSeededServer } from '../testing/flowHelpers.js';

let t;
let druckwerk;
let hamburg;
let lea;
before(async () => {
  t = await startSeededServer();
  druckwerk = await t.signedIn('druckwerk@archmakers.test');
  hamburg = await t.signedIn('hamburg-nord@archmakers.test');
  lea = await t.signedIn('lea.hoffmann@archmakers.test');
});
after(() => t.close());

const LISTING = {
  categories: ['3d_printing', 'laser_cutting'], scale_from: '50', scale_to: 500, materials: ['PLA', 'pla', ' White resin '],
  lead_time_days: '4', offers_express: true, price_level: 'high', min_order_eur: '200', languages: ['de', 'sq'],
};
const endPro = (makerId) => t.db.prepare("UPDATE subscriptions SET current_period_end = datetime('now', '-1 minute') WHERE maker_id = ?").run(makerId);
const storedPhotos = () => {
  const dir = path.join(process.env.UPLOAD_DIR, 'photos');
  return fs.existsSync(dir) ? fs.readdirSync(dir).length : 0;
};

test('saves my listing, shows it on the public page, and changes nobody else', async () => {
  const other = t.db.prepare("SELECT * FROM makers WHERE slug = 'architekturmodelle-hamburg-nord'").get();
  const saved = await druckwerk.put('/api/maker/listing', { ...LISTING, id: other.id, maker_id: other.id, name: 'Hacked', is_verified: 1 });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.listing.materials, ['PLA', 'White resin']);

  const page = (await t.client().get('/api/makers/3d-druckwerk-berlin')).body.maker;
  assert.equal(page.name, '3D-Druckwerk Berlin');
  assert.equal(page.verified, false);
  assert.deepEqual(
    [page.categories, page.scaleFrom, page.scaleTo, page.leadTimeDays, page.offersExpress, page.priceLevel, page.minOrderCents, page.languages],
    [['3d_printing', 'laser_cutting'], 50, 500, 4, true, 'high', 20000, ['de', 'sq']],
  );
  assert.deepEqual(t.db.prepare('SELECT * FROM makers WHERE id = ?').get(other.id), other);
});

test('refuses wrong fields and other roles', async () => {
  const bad = await druckwerk.put('/api/maker/listing', {
    categories: ['bridges'], scale_from: 500, scale_to: 50, materials: Array.from({ length: 21 }, (_, i) => `M${i}`),
    lead_time_days: 0, offers_express: 'yes', price_level: 'free', min_order_eur: -1, languages: ['xx'],
  });
  assert.equal(bad.status, 400);
  assert.deepEqual(Object.keys(bad.body.fields).sort(), [
    'categories', 'languages', 'lead_time_days', 'materials', 'min_order_eur', 'offers_express', 'price_level', 'scale_to',
  ]);
  assert.equal((await druckwerk.put('/api/maker/listing')).status, 400);
  for (const client of [lea, await t.signedIn('admin@archmakers.test')]) {
    assert.equal((await client.get('/api/maker/listing')).status, 403);
    assert.equal((await client.put('/api/maker/listing', LISTING)).status, 403);
  }
});

test('rule 5: a budget below the minimum order hides the maker and is refused', async () => {
  const id = t.makerId('3d-druckwerk-berlin'); // minimum order €200 from the first test
  const ids = async (budget) => (await lea.get(`/api/makers?category=3d_printing&scale=200&budget=${budget}`)).body.makers.map((m) => m.id);
  assert.ok(!(await ids('under_100')).includes(id));
  for (const budget of ['100_250', '250_500', 'over_500', '']) assert.ok((await ids(budget)).includes(id), budget);
  assert.equal((await lea.get('/api/makers?category=3d_printing&budget=1000')).status, 400);

  const refused = await t.sendRequest(lea, [id], { budget_range: 'under_100' });
  assert.equal(refused.status, 400);
  assert.match(refused.body.fields.makers, /doesn't take this budget/);
});

test('photos: real pictures only, only mine to delete, and 3 on Free', async () => {
  const text = await druckwerk.post('/api/maker/listing/photos', photoForm(new Blob(['this is really a text file']), 'model.jpg'));
  assert.equal(text.status, 400);
  assert.match(text.body.fields.photo, /not a JPG, PNG or WebP/);
  assert.equal((await druckwerk.post('/api/maker/listing/photos', new FormData())).status, 400);
  const tooBig = await druckwerk.post('/api/maker/listing/photos', photoForm(new Blob([Buffer.alloc(10 * 1024 * 1024 + 1)])));
  assert.match(tooBig.body.fields.photo, /larger than 10 MB/);
  assert.equal(storedPhotos(), 0);

  const photos = [];
  for (let i = 0; i < 4; i++) { // the trial is Pro, so 4 is fine
    const added = await druckwerk.post('/api/maker/listing/photos', photoForm(undefined, 'model.png', `Photo ${i}`));
    assert.equal(added.status, 201);
    photos.push(added.body.photo.id);
  }
  const url = (id, slug = '3d-druckwerk-berlin') => `/api/makers/${slug}/photos/${id}`;
  assert.equal((await t.client().get(url(photos[3]))).status, 200);
  assert.equal((await t.client().get(url(photos[0], 'architekturmodelle-hamburg-nord'))).status, 404); // another company's address

  assert.equal((await hamburg.delete(`/api/maker/listing/photos/${photos[0]}`)).status, 404);
  assert.equal((await lea.delete(`/api/maker/listing/photos/${photos[0]}`)).status, 403);

  endPro(t.makerId('3d-druckwerk-berlin'));
  assert.equal((await t.client().get('/api/makers/3d-druckwerk-berlin')).body.maker.photos.length, 3);
  assert.equal((await t.client().get(url(photos[3]))).status, 404); // kept, but not shown
  assert.equal((await druckwerk.get(url(photos[3]))).status, 200); // its owner can still see and delete it
  const refused = await druckwerk.post('/api/maker/listing/photos', photoForm());
  assert.deepEqual([refused.status, refused.body.error], [409, 'photo_limit']);
  assert.equal(storedPhotos(), 4); // the refused file was not kept

  for (const id of photos.slice(0, 2)) assert.equal((await druckwerk.delete(`/api/maker/listing/photos/${id}`)).status, 204);
  assert.equal(storedPhotos(), 2);
  // 2 photos left, two uploads at once: only one fits
  const race = await Promise.all([1, 2].map(() => druckwerk.post('/api/maker/listing/photos', photoForm())));
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
});

test('my listing: each maker reads their own, with the photo limit of their plan', async () => {
  const mine = await hamburg.get('/api/maker/listing');
  assert.equal(mine.status, 200);
  const { listing } = mine.body;
  assert.deepEqual(
    [listing.slug, listing.city, listing.scaleFrom, listing.scaleTo, listing.categories, listing.materials, listing.photoLimit, listing.photos],
    ['architekturmodelle-hamburg-nord', 'Hamburg', 100, 2000, ['3d_printing'], ['Grey PLA', 'White resin'], null, []],
  );
  assert.equal((await druckwerk.get('/api/maker/listing')).body.listing.slug, '3d-druckwerk-berlin');

  endPro(t.makerId('architekturmodelle-hamburg-nord'));
  assert.equal((await hamburg.get('/api/maker/listing')).body.listing.photoLimit, 3);
});

test('a photo is sent as a picture; refused deletes and listing changes leave everything as it was', async () => {
  const added = await hamburg.post('/api/maker/listing/photos', photoForm(undefined, 'model.png', 'Hafencity, 1:500'));
  const { id } = added.body.photo;
  const row = () => t.db.prepare('SELECT * FROM maker_photos WHERE id = ?').get(id);
  assert.deepEqual([row().maker_id, row().caption], [t.makerId('architekturmodelle-hamburg-nord'), 'Hafencity, 1:500']);

  const url = `/api/makers/architekturmodelle-hamburg-nord/photos/${id}`;
  const picture = await t.client().get(url);
  assert.equal(picture.status, 200);
  assert.equal(picture.headers.get('content-type'), 'image/png');
  assert.equal(picture.headers.get('x-content-type-options'), 'nosniff');

  const before = [row(), t.db.prepare('SELECT * FROM makers ORDER BY id').all()];
  assert.equal((await druckwerk.delete(`/api/maker/listing/photos/${id}`)).body.error, 'not_found');
  assert.equal((await lea.delete(`/api/maker/listing/photos/${id}`)).body.error, 'wrong_role');
  const filesBefore = storedPhotos();
  assert.equal((await lea.post('/api/maker/listing/photos', photoForm())).body.error, 'wrong_role');
  assert.equal(storedPhotos(), filesBefore);
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM maker_photos WHERE maker_id = ?').get(row().maker_id).n, 1);
  assert.equal((await hamburg.put('/api/maker/listing', { ...LISTING, scale_from: 0 })).status, 400);
  assert.equal((await lea.put('/api/maker/listing', LISTING)).status, 403);
  assert.deepEqual([row(), t.db.prepare('SELECT * FROM makers ORDER BY id').all()], before);

  assert.equal((await hamburg.delete(`/api/maker/listing/photos/${id}`)).status, 204);
  assert.equal(row(), undefined);
  assert.equal((await t.client().get(url)).status, 404);
});
