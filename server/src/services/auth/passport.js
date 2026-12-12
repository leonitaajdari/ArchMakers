// Passport setup: how to check an email + password, and what to keep in the session.
import passport from 'passport';
import { Strategy as LocalStrategy } from 'passport-local';
import { connectDatabase } from '../../config/database.js';
import { burnPasswordCheck, verifyPassword } from './password.js';

// The user as the rest of the app sees it. Never includes password_hash.
// Makers also get the id of the listing they own (null if they own none).
export function findUserById(id) {
  return (
    connectDatabase()
      .prepare(
        `SELECT u.id, u.email, u.name, u.role, m.id AS makerId, m.name AS makerName
         FROM users u
         LEFT JOIN makers m ON m.owner_user_id = u.id AND m.listing_status = 'claimed'
         WHERE u.id = ?`,
      )
      .get(id) ?? null
  );
}

passport.use(
  new LocalStrategy({ usernameField: 'email', passwordField: 'password' }, async (email, password, done) => {
    try {
      const row = connectDatabase().prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email.trim());
      if (!row) {
        await burnPasswordCheck(password);
        return done(null, false);
      }
      const ok = await verifyPassword(row.password_hash, password);
      return done(null, ok ? findUserById(row.id) : false);
    } catch (error) {
      return done(error);
    }
  }),
);

// Only the user id goes into the session. Each request loads the user again,
// so a changed role or a deleted account takes effect immediately.
passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser((id, done) => {
  try {
    done(null, findUserById(id) ?? false);
  } catch (error) {
    done(error);
  }
});

export default passport;
