// Loads server/.env (if it exists) before any other module reads process.env.
// index.js imports this file first; imports run in order.
//
// Why not `node --env-file-if-exists=.env`? On Windows, Node 24 then also
// watches the whole server/ folder in `--watch` mode, so every SQLite write
// in data/ restarted the API in the middle of a request.
// Tests import app.js directly and never read a developer's .env.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const envFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile); // never overwrites variables already set
