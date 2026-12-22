import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Folder of the server project (server/), so relative paths work from anywhere
const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const nodeEnv = process.env.NODE_ENV ?? 'development';

// Signs the session cookie. A real value goes only in server/.env, never in git.
// Development falls back to a fixed, public value so a fresh clone works
// without a .env; production refuses to start without a real one.
const DEV_SESSION_SECRET = 'archmakers-dev-only-not-secret';
let sessionSecret = process.env.SESSION_SECRET?.trim() || null;
if (!sessionSecret) {
  if (nodeEnv === 'production') throw new Error('SESSION_SECRET must be set in production.');
  sessionSecret = DEV_SESSION_SECRET;
}

// All settings come from environment variables (server/.env), with safe defaults.
export const env = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port: Number(process.env.PORT ?? 3001),
  databasePath: path.resolve(serverRoot, process.env.DATABASE_PATH ?? 'data/archmakers.db'),
  // Optional. Empty means Archie is switched off. Never log or send this value.
  anthropicApiKey: process.env.ANTHROPIC_API_KEY?.trim() || null,
  // "Draft with AI" (docs/integrations.md). Uses the same key as Archie.
  aiDraft: {
    model: process.env.AI_DRAFT_MODEL?.trim() || 'claude-opus-5-5',
    timeoutMs: 8000,
  },
  sessionSecret,
  usingDevSessionSecret: sessionSecret === DEV_SESSION_SECRET,
  // Uploaded 3D files: private folder, never served as static files (rule 10)
  uploadDir: path.resolve(serverRoot, process.env.UPLOAD_DIR ?? 'uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 50),
  // Address of the website, for links in emails
  clientUrl: (process.env.CLIENT_URL?.trim() || 'http://localhost:5173').replace(/\/+$/, ''),
  // Emails (docs/integrations.md). Off unless switched on; services/email/mailer.js applies the rules.
  // Never log or send these values.
  email: {
    mode: process.env.EMAIL_MODE?.trim() || 'off',
    testTo: process.env.EMAIL_TEST_TO?.trim() || null,
    from: process.env.EMAIL_FROM?.trim() || null,
    resendApiKey: process.env.RESEND_API_KEY?.trim() || null,
  },
};
