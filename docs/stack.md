# Tech stack — ArchMakers v1

Weekend 2, part 1. These choices are based on [`business.md`](business.md) and [`rules-and-flows.md`](rules-and-flows.md): a directory of makers, quote requests sent to up to 5 makers, an inbox, claimed listings, Pro plans and an admin. There are no payments between architects and makers in v1.

## Main stack

| Layer | Technology | Why |
|---|---|---|
| **Front end** | **React + Vite** | React lets the repeated parts of the site (maker cards, filters, the quote form, Archie messages) be built once as components and reused on every page. Vite makes it quick to start and run during development. |
| **Back end** | **Node.js + Express** | Express is a small, well-known way to build the API that enforces the business rules (max 5 makers, 3-working-day deadline, 10 requests per day, Free vs Pro limits). It uses JavaScript, the same language as the front end. |
| **Database** | **SQLite** (with `better-sqlite3`) | A relational database stored in one local file (`server/data/archmakers.db`), so it handles the connected data (makers, quote requests, replies) with no database server to install. |

### Change: PostgreSQL → SQLite (Weekend 2, part 3)

Part 1 planned PostgreSQL. The Weekend 2 assignment asks for a local SQLite database, so v1 uses SQLite. Both are relational and use SQL, so the data model stays the same. If ArchMakers later needs many users writing at the same time or hosted backups, the data can move to PostgreSQL (e.g. Supabase). Prisma is dropped for now: `better-sqlite3` with plain SQL is enough for this stage.

## Supporting tools (proposed, to confirm)

| Need | Tool | Why |
|---|---|---|
| Sending emails (login links, new requests, replies, follow-ups) | **Resend** | Already planned in `business.md`, and its free plan covers launch. In use since Weekend 4 for the accepted-quote confirmation ([`integrations.md`](integrations.md)), called with Node's `fetch`. Rejected: **the `resend` package** (one more dependency for a single POST, and its docs show no time limit setting) and **Nodemailer over SMTP** (one more dependency and connection settings, with no benefit here). |
| Uploaded 3D files (STL, OBJ, 3MF) | Local `uploads/` folder in development, then file storage (e.g. Supabase Storage) | Files must stay private and be deleted after 60 days (rule 10). |
| Archie, the quote-request assistant | **Claude API** (`@anthropic-ai/sdk`, model `claude-opus-5-5`), called only from the server | Turns the architect's description into the quote-request fields (Flow A, step 5; rule 15) and checks a filled request before it is sent (Flow A, step 6; rule 16). Structured outputs keep the reply in a fixed JSON format, and the server checks the fields again. The API key lives only in `server/.env` (`ANTHROPIC_API_KEY`), never in the front end. Without a key, Archie is switched off and the form works as normal. Since Weekend 4 the same key and SDK also run "Draft with AI" ([`integrations.md`](integrations.md), model set by `AI_DRAFT_MODEL`). Rejected for it: **`claude-opus-5-6`** (same price, but its JSON may not match the format) and **`claude-haiku-5-5`** (much cheaper, but a second model whose quality we would have to judge). |

## Sign-in and Flow 1 (Weekend 3)

Decided for [`flow-1.md`](flow-1.md). Each choice lists the two options that were rejected.

| Need | Chosen | Rejected, and why |
|---|---|---|
| Sign-in | **Passport.js** (`passport` 0.7, `passport-local` 1.0) with **express-session** 1.19. The session id lives in an `httpOnly`, `SameSite=Lax` cookie, so page scripts can't read it and other sites can't send it with a form post. Passport starts a new session on sign-in, which stops session fixation | **JWT in localStorage**: any script on the page can read it, and sign-out can't cancel it. **Better Auth**: brings its own user and session tables, which clash with our `users` table |
| Passwords | **`@node-rs/argon2`** 2.2 (Argon2id). The library makes the salt, keeps its settings inside the stored hash and compares in constant time. Our code only calls `hash()` and `verify()`. It ships prebuilt for Windows, so no compiler is needed | **bcrypt** 6: needs a native build and only uses the first 72 bytes of a password. **bcryptjs** 3: pure JavaScript, slower for the same safety |
| Where sessions are kept | **A small store on our own `sessions` table** in SQLite, so you stay signed in when the dev server restarts | **better-sqlite3-session-store**: not updated since 2022. **The built-in memory store**: every saved file signs you out, and express-session warns against it |
| File upload | **multer** 2.5, saving to `server/uploads/` with a random file name and a 50 MB limit. Files are only sent through the download endpoint after an access check | **busboy by hand**: more code to explain. **Base64 inside JSON**: a third bigger and held in memory |
| Pages in the front end | **react-router** 8.5 | **A hand-made router**: more code and no route guards. **TanStack Router**: heavier setup |
| Front end → API | **Vite dev proxy** for `/api`, so the browser sees one address and the cookie works without CORS | **CORS with credentials**: more settings to get right |

`SESSION_SECRET` signs the session cookie. It goes only in `server/.env`, never in git. When it is missing in development, the server uses a fixed dev-only value and prints a warning, so a fresh clone works without a `.env` and you stay signed in across restarts. In production the server does not start without a real secret.

## Not in v1

No payment between architects and makers, no mobile app and no SMS (see `rules-and-flows.md`, section 4). The payment provider for Pro plans gets decided later.
