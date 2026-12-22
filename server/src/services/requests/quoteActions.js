// The actions that change a request's state (docs/flow-1.md, section 5; declining: docs/flow-2.md, step 6).
// Each runs as ONE immediate transaction: it takes the database's write lock at
// the start, so the "check, then change" in between can't be interleaved with
// another request doing the same thing. The UPDATEs also repeat their
// conditions (status = 'open', status = 'sent'), and migration 002 adds a
// unique index and a CHECK as a last safety net.
import { connectDatabase } from '../../config/database.js';

// Can this maker still answer? A maker answers once: sent → replied or sent → declined, never back.
function answerState(db, requestId, makerId) {
  const row = db
    .prepare(
      `SELECT q.status AS myStatus, r.status AS requestStatus
       FROM quote_request_recipients q JOIN quote_requests r ON r.id = q.quote_request_id
       WHERE q.quote_request_id = ? AND q.maker_id = ?`,
    )
    .get(requestId, makerId);
  if (!row) return 'not_found'; // not sent to this maker
  if (row.requestStatus !== 'open') return 'closed';
  if (row.myStatus === 'replied') return 'already_quoted';
  if (row.myStatus === 'declined') return 'already_declined';
  return 'ok';
}

/**
 * A maker sends their quote for a request they received.
 * @returns {{ result: 'ok' | 'not_found' | 'closed' | 'already_quoted' | 'already_declined' }}
 */
export function submitQuote({ requestId, makerId, priceCents, deliveryDate, message }) {
  const db = connectDatabase();
  return db
    .transaction(() => {
      const result = answerState(db, requestId, makerId);
      if (result !== 'ok') return { result };

      db.prepare(
        `UPDATE quote_request_recipients
         SET status = 'replied', price_cents = ?, delivery_date = ?, message = ?, responded_at = datetime('now')
         WHERE quote_request_id = ? AND maker_id = ? AND status = 'sent'`,
      ).run(priceCents, deliveryDate, message, requestId, makerId);
      return { result: 'ok' };
    })
    .immediate();
}

/**
 * A maker says no to a request they received. It stays open for the other makers.
 * @returns {{ result: 'ok' | 'not_found' | 'closed' | 'already_quoted' | 'already_declined' }}
 */
export function declineRequest({ requestId, makerId, reason }) {
  const db = connectDatabase();
  return db
    .transaction(() => {
      const result = answerState(db, requestId, makerId);
      if (result !== 'ok') return { result };
      db.prepare(
        `UPDATE quote_request_recipients
         SET status = 'declined', decline_reason = ?, responded_at = datetime('now')
         WHERE quote_request_id = ? AND maker_id = ? AND status = 'sent'`,
      ).run(reason, requestId, makerId);
      return { result };
    })
    .immediate();
}

/**
 * The architect who owns the request accepts one maker's quote (rule 18).
 * @returns {{ result: 'ok' | 'not_found' | 'quote_not_found' | 'already_accepted', acceptedMakerName?: string }}
 */
export function acceptQuote({ requestId, makerId, architectId }) {
  const db = connectDatabase();
  const acceptedMakerName = () =>
    db
      .prepare(
        `SELECT m.name FROM quote_request_recipients q JOIN makers m ON m.id = q.maker_id
         WHERE q.quote_request_id = ? AND q.accepted_at IS NOT NULL`,
      )
      .get(requestId)?.name;

  try {
    return db
      .transaction(() => {
        // 1. Is it the caller's own request? (ownership in the query)
        const request = db
          .prepare('SELECT status FROM quote_requests WHERE id = ? AND architect_id = ?')
          .get(requestId, architectId);
        if (!request) return { result: 'not_found' };

        // 2. Does this quote belong to this request, and did the maker actually send it?
        const quote = db
          .prepare('SELECT status FROM quote_request_recipients WHERE quote_request_id = ? AND maker_id = ?')
          .get(requestId, makerId);
        if (!quote || quote.status !== 'replied') return { result: 'quote_not_found' };

        // 3. Close the request, but only if it is still open. 0 changed rows = someone was first.
        const closed = db
          .prepare(
            `UPDATE quote_requests SET status = 'accepted', accepted_at = datetime('now')
             WHERE id = ? AND architect_id = ? AND status = 'open'`,
          )
          .run(requestId, architectId);
        if (closed.changes === 0) return { result: 'already_accepted', acceptedMakerName: acceptedMakerName() };

        // 4. Mark the chosen quote.
        db.prepare(
          `UPDATE quote_request_recipients SET accepted_at = datetime('now')
           WHERE quote_request_id = ? AND maker_id = ?`,
        ).run(requestId, makerId);
        return { result: 'ok' };
      })
      .immediate();
  } catch (error) {
    // The database's own rule (unique index) refused a second accepted quote.
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return { result: 'already_accepted', acceptedMakerName: acceptedMakerName() };
    }
    throw error;
  }
}
