# CLAUDE.md — ArchMakers

## Project overview

ArchMakers is a website where architects find 3D printing, laser-cutting and model-making companies that do architecture work, and request quotes from up to five of them with one form. Architects use it for free. Makers list themselves for free and can upgrade to Pro. ArchMakers never handles money between architects and makers.

Current state (Weekend 4): the landing page, sign-in pages and the Flow 1 screens (React Router), and an Express API with `GET /health`, sign-up/sign-in/sign-out (`/api/auth/*`, Passport + Argon2, session cookie), and Archie (`POST /api/archie`, `POST /api/archie/check`, architects only). Every `/api` route needs a signed-in user, except register, register-maker, login, the public company page `GET /api/makers/:slug` and its photos. Migrations 001 to 003, plus a development seed. Flow 1 (`docs/flow-1.md`: an architect sends a request, makers quote, the architect accepts one) works end to end; its endpoints are under `/api/requests`, `/api/makers` and `/api/maker`. Flow 2 (`docs/flow-2.md`: claim a listing, admin approval, edit the listing, decline) and Flow 3 (`docs/flow-3.md`: trial, Pro, stats, cancel, Verified) work too, with `/api/claims` and `/api/admin`. Paying for Pro is a test payment in development and switched off in production: no payment provider is chosen yet.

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
│   ├── flow-1.md, flow-2.md, flow-3.md  # steps, rules, API, screens; test logins in flow-1.md
│   └── brand/              # official logo and Archie files
├── client/                 # front end (React + Vite)
│   └── src/
│       ├── App.jsx         # routes and who may open them (RequireRole)
│       ├── pages/          # HomePage, SignIn, SignUp, AccessDenied, NotFound, MakerPage, ClaimPage; architect/, maker/ and admin/ flow screens
│       ├── components/     # layout/, landing/, ui/ (Field, States, ConfirmDialog, Skeleton: loading shapes, lazyPage: pages downloaded when opened), auth/ (RequireRole, RequireListing), quotes/, makers/, plans/
│       ├── api/            # client.js: the only place that calls the API (fetch + error shape)
│       ├── context/        # AuthContext.jsx: who is signed in
│       ├── hooks/, utils/  # useApiData (loading/error/data), labels and date/price formats
│       ├── content/        # tagline and pitch, word for word from docs
│       ├── styles/         # tokens.css (brand colours, fonts), global.css, app.css (flow screens)
│       └── assets/         # logo and Archie SVGs copied from docs/brand
└── server/                 # back end (Express)
    ├── data/               # archmakers.db, created automatically, never committed
    └── src/
        ├── index.js, app.js, loadEnvFile.js (reads server/.env; see the comment for why not --env-file)
        ├── config/         # env.js (settings), database.js (SQLite connection)
        ├── routes/         # one *.routes.js per area; flow tests next to them
        ├── middleware/     # auth.js: requireAuth (401), requireRole (403); requireListing.js: maker with a claimed listing
        ├── services/       # archie/: prompts, schemas, Claude calls; auth/: Passport, Argon2, SQLite session store; email/: confirmation email, sending rules, Resend; requestDraft/: "Draft with AI" prompt, Claude call, time limit; requests/, makers/ (claims, listing, response rate, Verified), plans/ (Pro or Free, limits, stats), billing/ (test payment)
        ├── validators/     # quoteRequest.js (rules 2–3), requestCheck.js (rule 16), account.js, archieChat.js, archieCheck.js; *.test.js next to them (npm test)
        ├── testing/        # testServer.js: real app + temporary database for route tests
        └── db/             # migrate.js, seed.js (dev test users) + migrations/001… to 003…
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
- `npm test` runs **all** automated tests (109, all in `server/`; what they prove: section 8 of each flow doc). On a clean clone run `npm install` first (Node 22.9 or newer). Nothing else is needed: no `.env`, no keys, no `npm run migrate`, no running server. Every test file makes its own temporary database and upload folder and deletes them afterwards. Mail and AI are faked, so no test sends an email or calls Claude.
- A new endpoint needs a test that it works and a test that it refuses (status, error code, and nothing changed in the database).
- `npm run plan:simulate -- <maker email or slug> <event>` moves one listing's plan in time (never in production). Events: `trial-ending`, `trial-ended`, `renewed`, `payment-failed`, `grace-ended`, `period-ended`.

No `.env` files are needed: the defaults are in `server/.env.example` and `client/.env.example`. Without `SESSION_SECRET` the server uses a public development-only value and prints a warning; in production it refuses to start.

Archie (the quote-request assistant, `docs/rules-and-flows.md` rule 15) uses the Claude API. Its key, `ANTHROPIC_API_KEY`, is optional and goes only in `server/.env`. Never put it in client code, a `VITE_` variable, a commit or a chat. Without the key the app runs normally and Archie is switched off. "Draft with AI" in the request form (rule 19) uses the same key; its model is `AI_DRAFT_MODEL`. Details: `docs/integrations.md`. Tests use a fake provider.

Emails (one so far: the confirmation after accepting a quote) go through Resend and are off by default. In development use only `EMAIL_MODE=test`, which sends everything to `EMAIL_TEST_TO`. Settings and steps: `docs/integrations.md`. Tests use a fake sender.

A schema change is a new file, `server/src/db/migrations/004_….sql`. Never edit an existing one, then update `docs/data-model.md`, `docs/data-model.dbml` and `docs/data-model.png`.

## Rules for Claude

- **Read docs/ before you change anything.**
- Follow the existing architecture and brand book (`docs/brand-book.md`; colours and fonts live in `client/src/styles/tokens.css`).
- Do not introduce undocumented features. Check `docs/rules-and-flows.md`, including "What version 1 will NOT do".
- Keep the code simple and maintainable.
- Do not modify unrelated files.
- Never commit database files, environment secrets, or `node_modules`.
- Keep the documentation consistent with the implementation.
