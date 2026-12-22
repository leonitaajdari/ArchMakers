// Database queries for Flow 1. Every query that returns a request takes the
// signed-in user's id or listing id and filters on it in SQL, so someone
// else's request simply isn't found (→ 404). Never trust an id from the browser alone.
import { connectDatabase } from '../../config/database.js';

const db = () => connectDatabase();

// ---- Makers an architect can choose (rule 5: category and scale must match) ----

export function findMatchingMakers({ category, scale }) {
  return db()
    .prepare(
      `SELECT m.id, m.name, m.city, m.scale_from AS scaleFrom, m.scale_to AS scaleTo,
              m.typical_lead_time_days AS leadTimeDays, m.offers_express AS offersExpress,
              m.price_level AS priceLevel
       FROM makers m
       JOIN maker_categories c ON c.maker_id = m.id AND c.category = @category
       WHERE m.listing_status = 'claimed'
         AND (@scale IS NULL OR ((m.scale_from IS NULL OR m.scale_from <= @scale)
                             AND (m.scale_to   IS NULL OR m.scale_to   >= @scale)))
       ORDER BY m.name`,
    )
    .all({ category, scale: scale ?? null });
}

// ---- Architect side ----

export function countRequestsToday(architectId) {
  return db()
    .prepare("SELECT COUNT(*) AS n FROM quote_requests WHERE architect_id = ? AND date(created_at) = date('now')")
    .get(architectId).n;
}

export function createRequest(architectId, value, file) {
  const database = db();
  return database.transaction(() => {
    const { lastInsertRowid } = database
      .prepare(
        `INSERT INTO quote_requests (architect_id, category, file_path, file_name, scale, material_colour,
                                     approximate_size, deadline, budget_range, delivery_method, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        architectId, value.category, file.filename, file.originalname, value.scale, value.material_colour,
        value.approximate_size, value.deadline, value.budget_range, value.delivery_method, value.notes,
      );
    const addRecipient = database.prepare('INSERT INTO quote_request_recipients (quote_request_id, maker_id) VALUES (?, ?)');
    for (const makerId of value.makerIds) addRecipient.run(lastInsertRowid, makerId);
    return Number(lastInsertRowid);
  })();
}

const REQUEST_COLUMNS = `r.id, r.category, r.scale, r.deadline, r.budget_range AS budgetRange,
  r.delivery_method AS deliveryMethod, r.material_colour AS materialColour,
  r.approximate_size AS approximateSize, r.notes, r.file_name AS fileName,
  (r.file_deleted_at IS NULL) AS fileAvailable, r.status, r.accepted_at AS acceptedAt, r.created_at AS createdAt`;

export function listArchitectRequests(architectId) {
  return db()
    .prepare(
      `SELECT ${REQUEST_COLUMNS},
              (SELECT COUNT(*) FROM quote_request_recipients q WHERE q.quote_request_id = r.id) AS makerCount,
              (SELECT COUNT(*) FROM quote_request_recipients q WHERE q.quote_request_id = r.id AND q.status = 'replied') AS quoteCount,
              (SELECT m.name FROM quote_request_recipients q JOIN makers m ON m.id = q.maker_id
                WHERE q.quote_request_id = r.id AND q.accepted_at IS NOT NULL) AS acceptedMakerName
       FROM quote_requests r
       WHERE r.architect_id = ?
       ORDER BY r.created_at DESC, r.id DESC`,
    )
    .all(architectId);
}

// The architect's own request with every maker it went to and all quotes.
export function getArchitectRequest(requestId, architectId) {
  const request = db()
    .prepare(`SELECT ${REQUEST_COLUMNS} FROM quote_requests r WHERE r.id = ? AND r.architect_id = ?`)
    .get(requestId, architectId);
  if (!request) return null;
  request.quotes = db()
    .prepare(
      `SELECT q.maker_id AS makerId, m.name AS makerName, m.city AS makerCity, q.status,
              q.price_cents AS priceCents, q.delivery_date AS deliveryDate, q.message,
              q.responded_at AS respondedAt, q.accepted_at AS acceptedAt,
              -- public business information (rule 9), shown so the architect can contact the maker
              m.public_email AS makerEmail, m.website AS makerWebsite
       FROM quote_request_recipients q JOIN makers m ON m.id = q.maker_id
       WHERE q.quote_request_id = ?
       ORDER BY (q.status = 'replied') DESC, q.price_cents, m.name`,
    )
    .all(requestId);
  return request;
}

// The accepted quote with the owner's account address, for the confirmation email.
// Server-side only: never send this row to a browser.
export function getAcceptedQuote(requestId) {
  return db()
    .prepare(
      `SELECT r.id AS requestId, r.category, r.scale, r.accepted_at AS acceptedAt,
              u.email AS architectEmail, u.name AS architectName,
              q.price_cents AS priceCents, q.delivery_date AS deliveryDate,
              m.name AS makerName, m.public_email AS makerEmail, m.website AS makerWebsite
       FROM quote_requests r
       JOIN users u ON u.id = r.architect_id
       JOIN quote_request_recipients q ON q.quote_request_id = r.id AND q.accepted_at IS NOT NULL
       JOIN makers m ON m.id = q.maker_id
       WHERE r.id = ?`,
    )
    .get(requestId);
}

// ---- Maker side: only rows where this listing is a recipient ----

// What the maker sees about the result, without anything about other makers
function outcome(row) {
  if (row.requestStatus === 'accepted') return row.myAcceptedAt ? 'accepted' : 'not_selected';
  return row.myStatus === 'replied' ? 'waiting' : 'new';
}

const MAKER_COLUMNS = `${REQUEST_COLUMNS}, r.status AS requestStatus, u.name AS architectName,
  q.status AS myStatus, q.price_cents AS myPriceCents, q.delivery_date AS myDeliveryDate,
  q.message AS myMessage, q.responded_at AS myRespondedAt, q.accepted_at AS myAcceptedAt, q.sent_at AS sentAt`;

const toMakerView = (row) => {
  if (!row) return null;
  const { myStatus, myPriceCents, myDeliveryDate, myMessage, myRespondedAt, myAcceptedAt, requestStatus, ...request } = row;
  return {
    ...request,
    outcome: outcome(row),
    myQuote:
      myStatus === 'replied'
        ? { priceCents: myPriceCents, deliveryDate: myDeliveryDate, message: myMessage, respondedAt: myRespondedAt }
        : null,
  };
};

export function listMakerRequests(makerId) {
  return db()
    .prepare(
      `SELECT ${MAKER_COLUMNS}
       FROM quote_request_recipients q
       JOIN quote_requests r ON r.id = q.quote_request_id
       JOIN users u ON u.id = r.architect_id
       WHERE q.maker_id = ?
       ORDER BY q.sent_at DESC, r.id DESC`,
    )
    .all(makerId)
    .map(toMakerView);
}

export function getMakerRequest(requestId, makerId) {
  return toMakerView(
    db()
      .prepare(
        `SELECT ${MAKER_COLUMNS}
         FROM quote_request_recipients q
         JOIN quote_requests r ON r.id = q.quote_request_id
         JOIN users u ON u.id = r.architect_id
         WHERE q.quote_request_id = ? AND q.maker_id = ?`,
      )
      .get(requestId, makerId),
  );
}

// ---- File access (rule 10): the owner, or a maker the request was sent to ----

export function findFileForUser(requestId, user) {
  return (
    db()
      .prepare(
        `SELECT r.file_path AS storedName, r.file_name AS fileName
         FROM quote_requests r
         WHERE r.id = @requestId AND r.file_deleted_at IS NULL
           AND (r.architect_id = @userId
                OR EXISTS (SELECT 1 FROM quote_request_recipients q
                           WHERE q.quote_request_id = r.id AND q.maker_id = @makerId))`,
      )
      .get({ requestId, userId: user.role === 'architect' ? user.id : -1, makerId: user.makerId ?? -1 }) ?? null
  );
}
