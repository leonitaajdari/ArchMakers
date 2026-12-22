// Rule 7: a Free listing gets its first 3 requests per calendar month (UTC).
import { connectDatabase } from '../../config/database.js';
import { utcNow } from '../../utils/time.js';
import { FREE_REQUESTS_PER_MONTH, getProMakerIds } from './planStatus.js';

export function countRequestsThisMonth(makerId, now = utcNow()) {
  return connectDatabase()
    .prepare("SELECT COUNT(*) AS n FROM quote_request_recipients WHERE maker_id = ? AND strftime('%Y-%m', sent_at) = ?")
    .get(makerId, now.slice(0, 7)).n;
}

/** Which of these listings can't take another request this month? */
export function getFullMakerIds(makerIds, now = utcNow()) {
  const pro = getProMakerIds(makerIds, now);
  return new Set(makerIds.filter((id) => !pro.has(id) && countRequestsThisMonth(id, now) >= FREE_REQUESTS_PER_MONTH));
}
