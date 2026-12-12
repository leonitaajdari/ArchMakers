// Keeps express-session sessions in the `sessions` table (migration 002),
// so people stay signed in when the dev server restarts.
// express-session calls get / set / destroy / touch; each one ends by calling cb.
import session from 'express-session';
import { connectDatabase } from '../../config/database.js';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// Date → "2026-12-12 18:00:00" (UTC), the same format as datetime('now')
const toSqlTime = (date) => date.toISOString().replace('T', ' ').slice(0, 19);

function expiresAt(sess) {
  const expires = sess?.cookie?.expires;
  return toSqlTime(expires ? new Date(expires) : new Date(Date.now() + ONE_DAY_MS));
}

export class SqliteSessionStore extends session.Store {
  get(sid, cb) {
    try {
      const row = connectDatabase()
        .prepare("SELECT sess FROM sessions WHERE sid = ? AND expires_at > datetime('now')")
        .get(sid);
      cb(null, row ? JSON.parse(row.sess) : null);
    } catch (error) {
      cb(error);
    }
  }

  set(sid, sess, cb) {
    try {
      const db = connectDatabase();
      db.prepare(
        `INSERT INTO sessions (sid, sess, expires_at) VALUES (?, ?, ?)
         ON CONFLICT (sid) DO UPDATE SET sess = excluded.sess, expires_at = excluded.expires_at`,
      ).run(sid, JSON.stringify(sess), expiresAt(sess));
      // Tidy up while we're here: expired sessions are useless (index on expires_at)
      db.prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')").run();
      cb?.(null);
    } catch (error) {
      cb?.(error);
    }
  }

  destroy(sid, cb) {
    try {
      connectDatabase().prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
      cb?.(null);
    } catch (error) {
      cb?.(error);
    }
  }

  touch(sid, sess, cb) {
    try {
      connectDatabase().prepare('UPDATE sessions SET expires_at = ? WHERE sid = ?').run(expiresAt(sess), sid);
      cb?.(null);
    } catch (error) {
      cb?.(error);
    }
  }
}
