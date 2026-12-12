# CLAUDE.md — ArchMakers

## Project overview

ArchMakers is a website where architects find 3D printing, laser-cutting and model-making companies that do architecture work, and request quotes from up to five of them with one form. Architects use it for free. Makers list themselves for free and can upgrade to Pro. ArchMakers never handles money between architects and makers.

Current state (Weekend 3, in progress): one landing page and an Express API with `GET /health`, sign-up/sign-in/sign-out (`/api/auth/*`, Passport + Argon2, session cookie), and Archie (`POST /api/archie`, `POST /api/archie/check`, architects only). Every `/api` route except register and login needs a signed-in user. Migrations 001 and 002, plus a development seed. Flow 1 (`docs/flow-1.md`: request, quote, accept) is being built; its endpoints and screens don't exist yet.

## Technology stack

| Part | Technology |
|---|---|
| Front end | React 19 + Vite 6 (`client/`) |
| Back end | Node.js (22.9+) + Express 5 (`server/`) |
| Database | SQLite via `better-sqlite3`, plain SQL migrations |
| Dev tooling | npm, `concurrently` (runs both servers) |

Details and reasons: `docs/stack.md`.

## Folder structure

```
ArchMakers/
├── CLAUDE.md, README.md
├── package.json            # root scripts: install, migrate, dev
├── docs/                   # source of truth: business, brand book, rules, stack, data model
│   └── brand/              # official logo and Archie files
├── client/                 # front end (React + Vite)
│   └── src/
│       ├── pages/          # HomePage.jsx = the landing page
│       ├── components/     # layout/, landing/, ui/ (+ empty folders for later)
│       ├── content/        # tagline and pitch, word for word from docs
│       ├── styles/         # tokens.css (brand colours, fonts), global.css
│       └── assets/         # logo and Archie SVGs copied from docs/brand
└── server/                 # back end (Express)
    ├── data/               # archmakers.db, created automatically, never committed
    └── src/
        ├── index.js, app.js
        ├── config/         # env.js (settings), database.js (SQLite connection)
        ├── routes/         # health, auth, archie (*.routes.js)
        ├── middleware/     # auth.js: requireAuth (401), requireRole (403)
        ├── services/       # archie/: prompts, schemas, Claude calls; auth/: Passport, Argon2, SQLite session store
        ├── validators/     # quoteRequest.js (rules 2–3), requestCheck.js (rule 16), account.js, archieChat.js, archieCheck.js; *.test.js next to them (npm test)
        ├── testing/        # testServer.js: real app + temporary database for route tests
        └── db/             # migrate.js, seed.js (dev test users) + migrations/001…, 002…
```

Empty folders with `.gitkeep` (controllers, services, middleware, …) are reserved for later parts.

## Commands

Run these from the repository root:

```bash
npm install        # installs root, client and server dependencies
npm run migrate    # creates server/data/archmakers.db, runs the migrations and (in development) adds the test users
npm run dev        # front end http://localhost:5173 + API http://localhost:3001/health
```

Other commands:
- `npm run build` builds the front end.
- `npm run dev --prefix client` or `npm run dev --prefix server` runs one side only.
- `npm run seed` adds the test users again (never in production). Logins: `docs/flow-1.md`, section 10.
- `npm test` runs the server tests (24, including the two Flow 1 tests in `docs/flow-1.md` section 8).

No `.env` files are needed: the defaults are in `server/.env.example` and `client/.env.example`. Without `SESSION_SECRET` the server uses a public development-only value and prints a warning; in production it refuses to start.

Archie (the quote-request assistant, `docs/rules-and-flows.md` rule 15) uses the Claude API. Its key, `ANTHROPIC_API_KEY`, is optional and goes only in `server/.env`. Never put it in client code, a `VITE_` variable, a commit or a chat. Without the key the app runs normally and Archie is switched off.

A schema change is a new file, `server/src/db/migrations/002_….sql`. Never edit `001`, then update `docs/data-model.md`, `docs/data-model.dbml` and `docs/data-model.png`.

## Rules for Claude

- **Read docs/ before you change anything.**
- Follow the existing architecture and brand book (`docs/brand-book.md`; colours and fonts live in `client/src/styles/tokens.css`).
- Do not introduce undocumented features. Check `docs/rules-and-flows.md`, including "What version 1 will NOT do".
- Keep the code simple and maintainable.
- Do not modify unrelated files.
- Never commit database files, environment secrets, or `node_modules`.
- Keep the documentation consistent with the implementation.
