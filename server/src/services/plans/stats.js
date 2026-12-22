// Page views and the Pro stats (docs/flow-3.md, step 2).
import { connectDatabase } from '../../config/database.js';
import { utcNow } from '../../utils/time.js';

/** Adds 1 to today's count. The owner and the admin don't count. */
export function countPageView(makerId, user) {
  if (user?.role === 'admin' || user?.makerId === makerId) return;
  connectDatabase()
    .prepare(
      `INSERT INTO maker_page_views (maker_id, day, views) VALUES (?, date('now'), 1)
       ON CONFLICT (maker_id, day) DO UPDATE SET views = views + 1`,
    )
    .run(makerId);
}

function totalsSince(makerId, since) {
  const db = connectDatabase();
  return {
    requests: db.prepare('SELECT COUNT(*) AS n FROM quote_request_recipients WHERE maker_id = ? AND sent_at >= ?').get(makerId, since).n,
    views: db.prepare('SELECT COALESCE(SUM(views), 0) AS n FROM maker_page_views WHERE maker_id = ? AND day >= ?').get(makerId, since.slice(0, 10)).n,
  };
}

/** Numbers only: no names of architects or other makers. */
export function getStats(makerId, plan, now = utcNow()) {
  const trial = plan.current?.billing_period === 'trial' ? plan.current.current_period_start : null;
  return {
    month: totalsSince(makerId, `${now.slice(0, 7)}-01 00:00:00`),
    trial: trial && { since: trial, ...totalsSince(makerId, trial) },
  };
}
