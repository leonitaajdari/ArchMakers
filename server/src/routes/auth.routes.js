// Sign-up, sign-in, sign-out and "who am I" (docs/flow-1.md, section 6).
import { Router } from 'express';
import { connectDatabase } from '../config/database.js';
import passport, { findUserById } from '../services/auth/passport.js';
import { hashPassword } from '../services/auth/password.js';
import { requireAuth } from '../middleware/auth.js';
import { getLatestClaim, registerMakerWithClaim } from '../services/makers/claimActions.js';
import { fail, notFound } from '../utils/fail.js';
import { validateLogin, validateRegister } from '../validators/account.js';

const router = Router();

const invalid = (res, fields) =>
  res.status(400).json({ error: 'invalid_request', message: 'Please check the highlighted fields.', fields });

// What the browser gets back about the signed-in user
const publicUser = (user) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  maker: user.makerId ? { id: user.makerId, name: user.makerName } : null,
});

// req.login is Passport's callback API; this lets us `await` it.
const logIn = (req, user) => new Promise((resolve, reject) => req.login(user, (err) => (err ? reject(err) : resolve())));

// POST /api/auth/register — anyone. Always creates an architect (rule in flow-1.md, section 1).
router.post('/register', async (req, res) => {
  const { value, fields } = validateRegister(req.body);
  if (fields) return invalid(res, fields);

  const passwordHash = await hashPassword(value.password);
  let id;
  try {
    id = connectDatabase()
      .prepare("INSERT INTO users (email, name, role, password_hash) VALUES (?, ?, 'architect', ?)")
      .run(value.email, value.name, passwordHash).lastInsertRowid;
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({
        error: 'email_taken',
        message: 'An account with this email already exists.',
        fields: { email: 'An account with this email already exists. Sign in instead.' },
      });
    }
    throw error;
  }

  const user = findUserById(id);
  await logIn(req, user); // signed in straight after sign-up
  res.status(201).json({ user: publicUser(user) });
});

// POST /api/auth/register-maker — anyone. Claims a listing and creates the maker
// account in one step (docs/flow-2.md, step 2). The only way to get the role
// 'maker'; a `role` in the body is ignored. Until the admin approves, the
// account owns no listing and can't open any request.
router.post('/register-maker', async (req, res) => {
  const { value, fields } = validateRegister(req.body);
  if (fields) return invalid(res, fields);

  // Hash first: hashing is async, and a better-sqlite3 transaction must not wait.
  const passwordHash = await hashPassword(value.password);
  const slug = typeof req.body.slug === 'string' ? req.body.slug : '';
  const { result, userId } = registerMakerWithClaim({ slug, email: value.email, name: value.name, passwordHash });
  if (result === 'not_found') return notFound(res, 'Company not found.');
  if (result === 'claimed') return fail(res, 409, 'already_claimed', 'This listing has already been claimed.');
  if (result === 'email_taken') {
    return fail(res, 409, 'email_taken', 'An account with this email already exists.', {
      email: 'An account with this email already exists. Use another email, or sign in.',
    });
  }

  const user = findUserById(userId);
  await logIn(req, user);
  res.status(201).json({ user: publicUser(user), claim: getLatestClaim(userId) });
});

// POST /api/auth/login — anyone.
router.post('/login', (req, res, next) => {
  const { value, fields } = validateLogin(req.body);
  if (fields) return invalid(res, fields);
  req.body = value; // Passport reads email and password from req.body

  passport.authenticate('local', async (err, user) => {
    if (err) return next(err);
    if (!user) {
      // Same message for an unknown email and a wrong password,
      // so nobody can find out which emails have an account.
      return res.status(401).json({ error: 'wrong_credentials', message: 'Email or password is wrong.' });
    }
    try {
      await logIn(req, user); // Passport starts a fresh session here (stops session fixation)
      res.status(200).json({ user: publicUser(user) });
    } catch (error) {
      next(error);
    }
  })(req, res, next);
});

// POST /api/auth/logout — signed in.
router.post('/logout', requireAuth, (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    req.session.destroy(() => {
      res.clearCookie('archmakers.sid');
      res.status(204).end();
    });
  });
});

// GET /api/auth/me — signed in. The front end calls this on page load.
router.get('/me', requireAuth, (req, res) => {
  res.status(200).json({ user: publicUser(req.user) });
});

export default router;
