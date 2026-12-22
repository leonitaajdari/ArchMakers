// The Verified badge (rule 8): the admin's approval AND all four criteria.
// Calculated each time, so the badge disappears by itself when one is lost.
import { connectDatabase } from '../../config/database.js';
import { getPlanStatus } from '../plans/planStatus.js';
import { photosOf } from './photos.js';
import { getResponseRate } from './responseRate.js';

export const VERIFIED_PHOTOS = 5;
export const VERIFIED_RATE = 0.8;

// ---- Admin side: claimed listings with their criteria (docs/flow-3.md, step 4b) ----

const toAdminView = (maker) => ({ ...maker, photos: photosOf(maker.id), ...getVerification(maker.id) });

// A few small queries per listing (N+1). Fine for one admin and SQLite in the same
// process; with hundreds of listings this page needs paging.
export const listClaimedMakers = () =>
  connectDatabase()
    .prepare("SELECT id, name, slug, city FROM makers WHERE listing_status = 'claimed' ORDER BY name")
    .all()
    .map(toAdminView);

/**
 * Granting needs all four criteria at this moment; removing is always possible.
 * @returns {{ result: 'ok' | 'not_found' | 'criteria', maker?: object }}
 */
export function setVerified(makerId, verified) {
  const db = connectDatabase();
  return db
    .transaction(() => {
      const maker = db.prepare("SELECT id, name, slug, city FROM makers WHERE id = ? AND listing_status = 'claimed'").get(makerId);
      if (!maker) return { result: 'not_found' };
      if (verified && !Object.values(getVerification(makerId).criteria).every(Boolean)) return { result: 'criteria' };
      db.prepare('UPDATE makers SET is_verified = ? WHERE id = ?').run(verified ? 1 : 0, makerId);
      return { result: 'ok', maker: toAdminView(maker) };
    })
    .immediate();
}

/** @returns {{ approved: boolean, verified: boolean, criteria: { claimed, pro, photos, responseRate } } | null} */
export function getVerification(makerId) {
  const maker = connectDatabase()
    .prepare(
      `SELECT listing_status AS status, is_verified AS approved,
              (SELECT COUNT(*) FROM maker_photos p WHERE p.maker_id = m.id) AS photos
       FROM makers m WHERE m.id = ?`,
    )
    .get(makerId);
  if (!maker) return null;
  const rate = getResponseRate(makerId);
  const criteria = {
    claimed: maker.status === 'claimed',
    pro: getPlanStatus(makerId).isPro,
    photos: maker.photos >= VERIFIED_PHOTOS,
    // the exact share, not the rounded percent: 79.6% is not 80%
    responseRate: rate !== null && rate.answered / rate.total >= VERIFIED_RATE,
  };
  const approved = maker.approved === 1;
  return { approved, criteria, verified: approved && Object.values(criteria).every(Boolean) };
}
