import express from 'express';
import session from 'express-session';
import { env } from './config/env.js';
import passport from './services/auth/passport.js';
import { SqliteSessionStore } from './services/auth/sqliteSessionStore.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import archieRoutes from './routes/archie.routes.js';
import makersRoutes from './routes/makers.routes.js';
import requestFileRoutes from './routes/requestFile.routes.js';
import requestsRoutes from './routes/requests.routes.js';
import makerRequestsRoutes from './routes/makerRequests.routes.js';

const app = express();

app.use(express.json());

// Sessions: the browser only gets a signed session id in a cookie.
app.use(
  session({
    name: 'archmakers.sid',
    secret: env.sessionSecret,
    store: new SqliteSessionStore(),
    resave: false, // don't save unchanged sessions
    saveUninitialized: false, // no cookie until someone signs in
    cookie: {
      httpOnly: true, // page scripts can't read it
      sameSite: 'lax', // not sent with form posts from other sites
      secure: env.isProduction, // HTTPS only in production
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    },
  }),
);
app.use(passport.initialize());
app.use(passport.session()); // fills req.user from the session

// ---- Open to everyone ----
app.use('/health', healthRoutes);
app.use('/api/auth', authRoutes); // register and login are open; logout and me check sign-in themselves

// ---- Everything else under /api needs a signed-in user (closed by default) ----
app.use('/api', requireAuth);
app.use('/api/archie', requireRole('architect'), archieRoutes); // rule 17

// Flow 1 (docs/flow-1.md). Each line says which role may use it.
app.use('/api/makers', requireRole('architect'), makersRoutes);
app.use('/api/requests', requireRole('architect', 'maker'), requestFileRoutes); // only GET /:id/file; rest falls through
app.use('/api/requests', requireRole('architect'), requestsRoutes);
app.use('/api/maker', requireRole('maker'), makerRequestsRoutes);

// Anything else: 404 as JSON
app.use((req, res) => {
  res.status(404).json({ error: 'not_found', message: 'Not found.' });
});

// Errors: bad JSON is the caller's fault (400); anything else is ours (500).
// Never send error details to the browser.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'invalid_json', message: 'The request body is not valid JSON.' });
  }
  console.error('Unexpected error:', err);
  res.status(500).json({ error: 'server_error', message: 'Something went wrong on our side. Please try again.' });
});

export default app;
