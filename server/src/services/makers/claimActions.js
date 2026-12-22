// Claiming a listing (docs/flow-2.md, steps 2 and 3). Like quoteActions.js, every
// change is ONE immediate transaction: it takes the write lock first, so two
// people can't both pass the check and then both change the listing.
import { connectDatabase } from '../../config/database.js';

const isUnique = (error) => error.code === 'SQLITE_CONSTRAINT_UNIQUE';

const findListing = (db, slug) =>
  db.prepare("SELECT id, listing_status AS status FROM makers WHERE slug = ? AND listing_status <> 'hidden'").get(slug);

const addClaim = (db, makerId, userId) =>
  db.prepare("INSERT INTO claims (maker_id, user_id, method) VALUES (?, ?, 'manual')").run(makerId, userId);

/**
 * A visitor claims a listing: account + claim together, so there is never a
 * maker account without a claim.
 * @returns {{ result: 'ok' | 'not_found' | 'claimed' | 'email_taken', userId?: number }}
 */
export function registerMakerWithClaim({ slug, email, name, passwordHash }) {
  const db = connectDatabase();
  try {
    return db
      .transaction(() => {
        const listing = findListing(db, slug);
        if (!listing) return { result: 'not_found' };
        if (listing.status !== 'unclaimed') return { result: 'claimed' };
        const userId = Number(
          db.prepare("INSERT INTO users (email, name, role, password_hash) VALUES (?, ?, 'maker', ?)").run(email, name, passwordHash)
            .lastInsertRowid,
        );
        addClaim(db, listing.id, userId);
        return { result: 'ok', userId };
      })
      .immediate();
  } catch (error) {
    if (isUnique(error)) return { result: 'email_taken' }; // everything rolled back
    throw error;
  }
}

/**
 * A maker who has no listing claims again, for example after a rejection.
 * @returns {{ result: 'ok' | 'has_listing' | 'pending' | 'not_found' | 'claimed' }}
 */
export function claimAgain({ slug, userId }) {
  const db = connectDatabase();
  return db
    .transaction(() => {
      if (db.prepare('SELECT 1 FROM makers WHERE owner_user_id = ?').get(userId)) return { result: 'has_listing' };
      if (db.prepare("SELECT 1 FROM claims WHERE user_id = ? AND status = 'pending'").get(userId)) return { result: 'pending' };
      const listing = findListing(db, slug);
      if (!listing) return { result: 'not_found' };
      if (listing.status !== 'unclaimed') return { result: 'claimed' };
      addClaim(db, listing.id, userId);
      return { result: 'ok' };
    })
    .immediate();
}

class Refused extends Error {} // thrown to undo a half-done transaction

/**
 * The admin approves a claim: the listing gets its one owner and its trial.
 * @returns {{ result: 'ok' | 'not_found' | 'decided' | 'claimed' }}
 */
export function approveClaim(claimId) {
  const db = connectDatabase();
  try {
    return db
      .transaction(() => {
        const claim = db.prepare('SELECT maker_id AS makerId, user_id AS userId FROM claims WHERE id = ?').get(claimId);
        if (!claim) return { result: 'not_found' };

        // 1. Decide the claim, but only if nobody did before
        const decided = db
          .prepare("UPDATE claims SET status = 'approved', decided_at = datetime('now') WHERE id = ? AND status = 'pending'")
          .run(claimId);
        if (decided.changes === 0) return { result: 'decided' };

        // 2. Give the listing its owner, but only if it has none
        const owned = db
          .prepare(
            `UPDATE makers SET owner_user_id = ?, listing_status = 'claimed', claimed_at = datetime('now'), updated_at = datetime('now')
             WHERE id = ? AND listing_status = 'unclaimed' AND owner_user_id IS NULL`,
          )
          .run(claim.userId, claim.makerId);
        if (owned.changes === 0) throw new Refused(); // undoes step 1 too

        // 3. Everyone else who claimed this listing is told no
        db.prepare(
          "UPDATE claims SET status = 'rejected', decided_at = datetime('now') WHERE maker_id = ? AND status = 'pending'",
        ).run(claim.makerId);

        // 4. Three free months of Pro, once per listing (Flow C step 1).
        // 'floor' keeps month ends right: 30 Nov + 3 months = 28 Feb, not 2 March.
        db.prepare(
          `INSERT INTO subscriptions (maker_id, billing_period, price_cents, status, current_period_start, current_period_end)
           SELECT @id, 'trial', 0, 'trialing', datetime('now'), datetime('now', '+3 months', 'floor')
           WHERE NOT EXISTS (SELECT 1 FROM subscriptions WHERE maker_id = @id)`,
        ).run({ id: claim.makerId });
        return { result: 'ok' };
      })
      .immediate();
  } catch (error) {
    // The unique owner_user_id also refuses a second listing for the same person
    if (error instanceof Refused || isUnique(error)) return { result: 'claimed' };
    throw error;
  }
}

/** @returns {{ result: 'ok' | 'not_found' | 'decided' }} */
export function rejectClaim(claimId) {
  const db = connectDatabase();
  const { changes } = db
    .prepare("UPDATE claims SET status = 'rejected', decided_at = datetime('now') WHERE id = ? AND status = 'pending'")
    .run(claimId);
  if (changes === 1) return { result: 'ok' };
  return { result: db.prepare('SELECT 1 FROM claims WHERE id = ?').get(claimId) ? 'decided' : 'not_found' };
}

// ---- Reading claims ----

export function getLatestClaim(userId) {
  const row = connectDatabase()
    .prepare(
      `SELECT c.id, c.status, c.created_at AS createdAt, c.decided_at AS decidedAt, m.name, m.slug, m.city
       FROM claims c JOIN makers m ON m.id = c.maker_id
       WHERE c.user_id = ? ORDER BY c.id DESC LIMIT 1`,
    )
    .get(userId);
  if (!row) return null;
  const { name, slug, city, ...claim } = row;
  return { ...claim, maker: { name, slug, city } };
}

// "https://www.modellbau.de/kontakt" → "modellbau.de"
function websiteDomain(website) {
  try {
    return new URL(website).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

const toAdminView = ({ claimantName, claimantEmail, id, status, createdAt, decidedAt, ...maker }) => ({
  id,
  status,
  createdAt,
  decidedAt,
  claimant: { name: claimantName, email: claimantEmail },
  maker,
  // A hint for the admin, not proof: the email address isn't verified
  emailMatchesWebsite: claimantEmail.split('@').pop().toLowerCase() === websiteDomain(maker.website),
});

const ADMIN_CLAIM = `SELECT c.id, c.status, c.created_at AS createdAt, c.decided_at AS decidedAt,
    u.name AS claimantName, u.email AS claimantEmail,
    m.name, m.slug, m.city, m.website, m.public_email AS publicEmail, m.phone
  FROM claims c JOIN users u ON u.id = c.user_id JOIN makers m ON m.id = c.maker_id`;

export const listPendingClaims = () =>
  connectDatabase().prepare(`${ADMIN_CLAIM} WHERE c.status = 'pending' ORDER BY c.id`).all().map(toAdminView);

export const getClaimForAdmin = (id) => toAdminView(connectDatabase().prepare(`${ADMIN_CLAIM} WHERE c.id = ?`).get(id));
