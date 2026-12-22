// Rule 6: the share of requests a maker answered (quote or decline) within
// 48 hours, over the last 90 days. Calculated each time, never stored.
import { connectDatabase } from '../../config/database.js';
import { utcNow } from '../../utils/time.js';

/**
 * Left out, because the maker can't be blamed for them:
 *   - unanswered requests still inside their 48 hours
 *   - unanswered requests the architect closed within those 48 hours
 * @returns {{ percent: number, answered: number, total: number } | null} null = nothing to count yet
 */
export function getResponseRate(makerId, now = utcNow()) {
  const { answered, total } = connectDatabase()
    .prepare(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(q.responded_at IS NOT NULL AND q.responded_at <= datetime(q.sent_at, '+48 hours')), 0) AS answered
       FROM quote_request_recipients q
       JOIN quote_requests r ON r.id = q.quote_request_id
       WHERE q.maker_id = @makerId
         AND q.sent_at > datetime(@now, '-90 days')
         AND (q.responded_at IS NOT NULL
              OR (datetime(q.sent_at, '+48 hours') <= @now
                  AND (r.accepted_at IS NULL OR r.accepted_at > datetime(q.sent_at, '+48 hours'))))`,
    )
    .get({ makerId, now });
  return total === 0 ? null : { percent: Math.round((answered / total) * 100), answered, total };
}
