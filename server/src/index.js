import './loadEnvFile.js'; // must stay first: reads server/.env
import app from './app.js';
import { env } from './config/env.js';
import { emailProblem } from './services/email/mailer.js';
import { connectDatabase, closeDatabase } from './config/database.js';

// Connect to SQLite first; if that fails, don't start the server
connectDatabase();

if (env.usingDevSessionSecret) {
  console.warn('SESSION_SECRET is not set: using the development-only value. Set it in server/.env for anything real.');
}

// Says which mode is on, never an address or a key
if (emailProblem()) console.warn(`Emails are blocked: ${emailProblem()}. See docs/integrations.md.`);
else console.log(`Emails: ${env.email.mode}`);

const server = app.listen(env.port, () => {
  console.log(`ArchMakers API running on http://localhost:${env.port} (${env.nodeEnv})`);
  console.log(`Health check: http://localhost:${env.port}/health`);
});

// Close the database cleanly when the server stops (Ctrl+C)
function shutdown() {
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
