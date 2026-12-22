// Company pages and the maker's own listing (docs/flow-2.md, steps 1 and 4).
import { connectDatabase } from '../../config/database.js';
import { FREE_PHOTOS, getPlanStatus } from '../plans/planStatus.js';
import { photosOf } from './photos.js';
import { getResponseRate } from './responseRate.js';
import { getVerification } from './verified.js';

const db = () => connectDatabase();

const categoriesOf = (makerId) =>
  db().prepare('SELECT category FROM maker_categories WHERE maker_id = ? ORDER BY category').all(makerId).map((r) => r.category);
const materialsOf = (makerId) =>
  db().prepare('SELECT material FROM maker_materials WHERE maker_id = ? ORDER BY material').all(makerId).map((r) => r.material);


const DETAILS = `id, name, slug, city, website, description, scale_from AS scaleFrom, scale_to AS scaleTo,
  typical_lead_time_days AS leadTimeDays, offers_express AS offersExpress, price_level AS priceLevel,
  min_order_cents AS minOrderCents, languages`;

function getDetails(makerId) {
  const row = db().prepare(`SELECT ${DETAILS} FROM makers WHERE id = ?`).get(makerId);
  return {
    ...row,
    offersExpress: row.offersExpress === 1,
    languages: row.languages ? row.languages.split(',') : [],
    categories: categoriesOf(makerId),
    materials: materialsOf(makerId),
    responseRate: getResponseRate(makerId)?.percent ?? null,
  };
}

/** The public company page. Hidden and unknown listings are both null (→ 404). */
export function getPublicMaker(slug) {
  // Rule 9: an unclaimed page reads ONLY these fields, so the phone number and
  // email can't slip into the answer.
  const basic = db()
    .prepare("SELECT id, name, slug, city, website, listing_status AS status FROM makers WHERE slug = ? AND listing_status <> 'hidden'")
    .get(slug);
  if (!basic) return null;
  const { id, ...unclaimed } = basic;
  if (basic.status !== 'claimed') return { id, maker: { ...unclaimed, categories: categoriesOf(id) } };

  const { id: _id, ...details } = getDetails(id);
  const photos = photosOf(id);
  return {
    id,
    maker: {
      ...details,
      status: 'claimed',
      photos: getPlanStatus(id).isPro ? photos : photos.slice(0, FREE_PHOTOS), // extra photos wait for Pro
      verified: getVerification(id).verified,
    },
  };
}

/**
 * The stored file of a photo, if this person may see it. Photos over the Free
 * limit are shown only to their owner (who can delete them) and the admin.
 */
export function findPhotoFile({ slug, photoId, user }) {
  const photo = db()
    .prepare(
      `SELECT p.file_path AS storedName, p.maker_id AS makerId
       FROM maker_photos p JOIN makers m ON m.id = p.maker_id
       WHERE m.slug = ? AND m.listing_status = 'claimed' AND p.id = ?`,
    )
    .get(slug, photoId);
  if (!photo) return null;
  const allowed =
    user?.role === 'admin' ||
    user?.makerId === photo.makerId ||
    getPlanStatus(photo.makerId).isPro ||
    photosOf(photo.makerId).slice(0, FREE_PHOTOS).some((p) => p.id === photoId);
  return allowed ? photo.storedName : null;
}

// ---- The maker's own listing. makerId always comes from the session. ----

export function getOwnListing(makerId) {
  const { isPro } = getPlanStatus(makerId);
  return {
    ...getDetails(makerId),
    photoLimit: isPro ? null : FREE_PHOTOS,
    photos: photosOf(makerId).map((photo, i) => ({ ...photo, shown: isPro || i < FREE_PHOTOS })),
  };
}

export function updateListing(makerId, value) {
  const database = db();
  database
    .transaction(() => {
      database
        .prepare(
          `UPDATE makers SET scale_from = @scaleFrom, scale_to = @scaleTo, typical_lead_time_days = @leadTimeDays,
                  offers_express = @offersExpress, price_level = @priceLevel, min_order_cents = @minOrderCents,
                  languages = @languages, updated_at = datetime('now')
           WHERE id = @makerId`,
        )
        .run({
          makerId,
          scaleFrom: value.scaleFrom,
          scaleTo: value.scaleTo,
          leadTimeDays: value.leadTimeDays,
          offersExpress: value.offersExpress ? 1 : 0,
          priceLevel: value.priceLevel,
          minOrderCents: value.minOrderCents,
          languages: value.languages.join(',') || null,
        });
      database.prepare('DELETE FROM maker_categories WHERE maker_id = ?').run(makerId);
      database.prepare('DELETE FROM maker_materials WHERE maker_id = ?').run(makerId);
      const addCategory = database.prepare('INSERT INTO maker_categories (maker_id, category) VALUES (?, ?)');
      const addMaterial = database.prepare('INSERT INTO maker_materials (maker_id, material) VALUES (?, ?)');
      for (const category of value.categories) addCategory.run(makerId, category);
      for (const material of value.materials) addMaterial.run(makerId, material);
    })
    .immediate();
}

/** Counts and adds in one transaction, so two uploads at once can't pass the Free limit. Null = limit reached. */
export function addPhoto({ makerId, storedName, caption }) {
  const database = db();
  return database
    .transaction(() => {
      const count = photosOf(makerId).length;
      if (count >= FREE_PHOTOS && !getPlanStatus(makerId).isPro) return null;
      return database
        .prepare(
          `INSERT INTO maker_photos (maker_id, file_path, caption, sort_order)
           VALUES (@makerId, @storedName, @caption,
                   (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM maker_photos WHERE maker_id = @makerId))
           RETURNING id, caption`,
        )
        .get({ makerId, storedName, caption });
    })
    .immediate();
}

/** Deletes only a photo of this listing. Returns the stored file name, or null (→ 404). */
export function deletePhoto({ makerId, photoId }) {
  return (
    db().prepare('DELETE FROM maker_photos WHERE id = ? AND maker_id = ? RETURNING file_path AS storedName').get(photoId, makerId)
      ?.storedName ?? null
  );
}
