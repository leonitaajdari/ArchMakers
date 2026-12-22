# Flow 1: Request, quote, accept

**In one sentence:** an architect sends a quote request with a 3D file to up to 5 makers, each maker sends a price and a delivery date, and the architect accepts one quote.

This flow is Flow A (steps 4–10) and Flow B (steps 5–6) from [`rules-and-flows.md`](rules-and-flows.md). Without it, ArchMakers is only a list. Everything here goes through the API and is saved in SQLite. Sign-up, sign-in and roles come first, because every step needs a signed-in user.

---

## 1. Actors and roles

| Actor | Role in `users.role` | How the account is created |
|---|---|---|
| Visitor | none | Sees the landing page, sign-up and sign-in only |
| Architect | `architect` | Signs up at `/sign-up`. Sign-up **always** creates an architect. Any `role` sent by the browser is ignored |
| Maker | `maker` | Only by owning a **claimed listing** (`makers.owner_user_id`). Claiming (Flow B steps 1–4) is not part of this flow, so maker accounts come from the dev seed |
| Admin | `admin` | Seed only. Not part of this flow: signs in and sees "Access denied" on flow pages |

The "printing provider" in the assignment is our **maker**.

## 2. Who can see what

A request is visible only to the architect who sent it and to the makers that architect selected (rows in `quote_request_recipients`, rules 4 and 10). There is no public list of requests.

| Who | Request details | Download the 3D file | Quotes |
|---|:-:|:-:|---|
| The architect who sent it | ✅ | ✅ | All quotes on the request |
| A maker it was sent to | ✅ | ✅ (until the file is deleted) | **Only their own** quote, plus the outcome: waiting, accepted or not selected |
| Any other architect or maker | 404 | 404 | 404 |
| Admin | 403 | 403 | 403 |
| Signed out | 401 | 401 | 401 |

A maker never sees another maker's price, delivery date or name on the same request. Outside your own scope the answer is 404 ("not found"), not 403, so the API never confirms that someone else's request exists.

## 3. Steps

| # | Actor | Screen | Endpoint | Rules | Saved result |
|---|---|---|---|---|---|
| 1 | Visitor → Architect | Sign up `/sign-up` or sign in `/sign-in` | `POST /api/auth/register`, `POST /api/auth/login` | Role is always `architect` on sign-up; email unique | `users` row with `password_hash` (Argon2id), `sessions` row |
| 2 | Architect | New request `/requests/new`: 3D file, category, scale, deadline, budget, delivery, optional material, size and notes. Then pick 1–5 makers from the list that matches the category and scale | `GET /api/makers?category=&scale=`, `POST /api/requests` | 2, 3, 4, 5 (category and scale), file type | `quote_requests` row with status `open`; 1–5 `quote_request_recipients` rows with status `sent`; file in `server/uploads/` |
| 3 | Maker | Inbox `/maker/requests`, then the request `/maker/requests/:id`; downloads the file | `GET /api/maker/requests`, `GET /api/maker/requests/:id`, `GET /api/requests/:id/file` | 10 (only recipients see it) | — |
| 4 | Maker | Quote form on the same page: price, delivery date, message | `POST /api/maker/requests/:id/quote` | Request is `open`; maker is a recipient; one quote per maker | Recipient row: status `replied`, `price_cents`, `delivery_date`, `message`, `responded_at` |
| 5 | Architect | My requests `/requests`, then `/requests/:id` lists all quotes. **Accept** opens a confirm dialog | `GET /api/requests`, `GET /api/requests/:id`, `POST /api/requests/:id/quotes/:makerId/accept` | Only the owner; the quote is on this request and replied; only one accepted quote | `quote_request_recipients.accepted_at` set on one row; `quote_requests.status = 'accepted'` and `accepted_at` |
| 6 | Maker | Inbox shows **Accepted** or **Not selected** | `GET /api/maker/requests` | — | — |

After step 5 the architect contacts the maker directly. Price, payment and delivery are agreed between them (rule 11), so the flow ends at `accepted`. There is no payment and no "waiting for payment" state.

**Turnaround:** a quote holds a **delivery date** (`delivery_date`, Flow B step 6). The screens show it as a date plus "in N days" from today.

## 4. Fields

**Quote request**

| Field | Required | Check |
|---|:-:|---|
| 3D file | ✅ | STL, OBJ or 3MF; at most 50 MB; not empty |
| Category | ✅ | `3d_printing`, `laser_cutting` or `model_studio` |
| Scale | ✅ | Whole number 1–10000 (1:200 is saved as `200`) |
| Deadline | ✅ | A date at least 3 working days after today, German public holidays excluded (rule 3) |
| Budget range | ✅ | `under_100`, `100_250`, `250_500` or `over_500` |
| Makers | ✅ | 1 to 5 different makers, each claimed and matching the category and scale (rules 4 and 5) |
| Delivery | | `ship` (default) or `pickup` |
| Material and colour, size, notes | | Text, at most 500 characters each |

**Quote**

| Field | Required | Check |
|---|:-:|---|
| Price | ✅ | Whole euros, 1 to 100,000. Saved in cents |
| Delivery date | ✅ | A date after today and not after the request's deadline |
| Message | | Text, at most 500 characters |

**Account**

| Field | Required | Check |
|---|:-:|---|
| Email | ✅ | Valid email, unique (case does not matter) |
| Password | ✅ | 10 to 128 characters |
| Name | ✅ | 1 to 100 characters |

## 5. Business rules and how they are enforced

| Rule | Where the back end enforces it | Status | Message the screen shows |
|---|---|:-:|---|
| Only signed-in users use the API | Guard on all of `/api`; only register and login are open | 401 | Redirect to sign-in |
| Each endpoint has one role | `requireRole('architect')` or `requireRole('maker')` | 403 | API: "Access denied. This is only for architects." Page: "Access denied" with a link to your start page |
| An architect sees only their own requests | `WHERE id = ? AND architect_id = <signed-in user>` in the query | 404 | "Request not found." |
| A maker sees only requests sent to them | `JOIN quote_request_recipients … WHERE maker_id = <their listing>` | 404 | "Request not found." |
| Only the owning architect accepts, and the quote belongs to the request | Request looked up with `architect_id = me`; quote looked up with `quote_request_id = ? AND maker_id = ? AND status = 'replied'` | 404 | "This quote isn't on your request." |
| **A request ends with exactly one accepted quote** | In one transaction: `UPDATE quote_requests SET status = 'accepted' … WHERE id = ? AND architect_id = ? AND status = 'open'`. If no row changed, another accept won: 409. A unique index on `quote_request_recipients (quote_request_id) WHERE accepted_at IS NOT NULL` stops a second accepted quote in the database itself | 409 | "You already accepted a quote for this request." |
| A maker quotes only while the request is open, and only once | Recipient row must exist (else 404); request `open` and row `sent` (else 409) | 404 / 409 | "This request is closed." / "You already sent a quote." |
| Rules 2–3: required fields, deadline | Same validators as the Archie check (`validators/quoteRequest.js`, `validators/requestCheck.js`) | 400 | Message under the field, e.g. "Makers need at least 3 working days. The earliest deadline is [date]." (the real date is filled in) |
| Rule 4: 1–5 makers, 10 requests per day | Count in the request; count of today's requests in the database ("today" is the calendar day in UTC). Checked before the upload, so a refused request never saves a file | 400 / 429 | "Choose 1 to 5 makers." / "You've sent 10 requests today. Try again tomorrow." |
| Rule 5: makers must match | Each maker id is checked: listing `claimed`, offers the category, scale within its range | 400 | "One of the chosen makers doesn't work at this scale." |
| Rule 10: file is confidential | Files are never served as static files. The download checks owner or recipient first | 404 | "File not found." |
| The acting user comes from the session | Ids such as `architect_id`, `user_id` or `role` in a request body are ignored | — | — |

Every error has the same JSON shape: `{ "error": "code", "message": "…", "fields": { "scale": "…" } }`. `fields` only appears on 400.

## 6. API

| Method | Path | Role | Ownership or visibility check | Success | Errors |
|---|---|---|---|---|---|
| GET | `/health` | anyone | — | 200 | 503 |
| POST | `/api/auth/register` | anyone | role forced to `architect` | 201 user + session cookie | 400, 409 email taken |
| POST | `/api/auth/login` | anyone | — | 200 user + session cookie | 400, 401 wrong email or password |
| POST | `/api/auth/logout` | signed in | own session | 204 | 401 |
| GET | `/api/auth/me` | signed in | — | 200 user (+ listing for makers) | 401 |
| POST | `/api/archie`, `/api/archie/check` | architect | — | 200 (as before) | 400, 401, 403, 502, 503 |
| GET | `/api/makers?category=&scale=` | architect | claimed listings only | 200 list | 400, 401, 403 |
| POST | `/api/requests` (multipart) | architect | saved with `architect_id = me` | 201 `{ id }` | 400, 401, 403, 429 |
| POST | `/api/requests/draft` | architect | — (unsaved form, nothing is saved) | 200 `{ draft }` | 400, 401, 403, 503 |
| GET | `/api/requests` | architect | `architect_id = me` | 200 list | 401, 403 |
| GET | `/api/requests/:id` | architect | `architect_id = me` | 200 request + all quotes | 401, 403, 404 |
| POST | `/api/requests/:id/quotes/:makerId/accept` | architect | owner; quote on this request and replied; request open | 200 request | 401, 403, 404, 409 |
| GET | `/api/requests/:id/file` | architect or maker | owner, or a maker it was sent to | 200 file download | 401, 403, 404 |
| GET | `/api/maker/requests` | maker | `maker_id = my listing` | 200 list + own quote + outcome | 401, 403 |
| GET | `/api/maker/requests/:id` | maker | recipient row exists | 200 request + own quote + outcome | 401, 403, 404 |
| POST | `/api/maker/requests/:id/quote` | maker | recipient row exists | 201 own quote | 400, 401, 403, 404, 409 |

**Closed by default:** the sign-in guard sits in front of everything under `/api`. Only `/api/auth/register` and `/api/auth/login` are on the allow-list. `/health` is mounted before the guard. A new route is protected unless someone adds it to the list on purpose.

## 7. Screens

| Path | Who | States |
|---|---|---|
| `/sign-up`, `/sign-in` | signed out | field errors, wrong password, email taken, server unreachable |
| `/requests` | architect | loading, empty ("No requests yet"), error, list (long names wrap) |
| `/requests/new` | architect | loading makers, no matching makers, field errors, upload error, sending; AI draft: writing, review, form changed, unavailable |
| `/requests/:id` | architect | loading, not found, no quotes yet, quotes, accept dialog, accepted, 409 conflict |
| `/maker/requests` | maker | loading, empty inbox, error, list with outcome |
| `/maker/requests/:id` | maker | loading, not found, quote form with field errors, quote sent, closed |
| any flow page | wrong role | "Access denied" with a link to the right start page |

Header links follow the role: signed out → Sign in, Sign up; architect → My requests, New request; maker → Inbox; admin → none.

## 8. Automated tests

Run with `npm test` from the repository root.

| File | What it proves |
|---|---|
| `server/src/routes/acceptQuote.test.js` | **The most important rule.** Two makers quote on one open request, then two accepts for different quotes are sent at the same moment (`Promise.all`), five times in a row. Every time: one 200, one 409 "You already accepted a quote from … for this request.", the request is `accepted`, and exactly one quote has `accepted_at` in the database. A second test writes a second `accepted_at` directly in SQL and checks that the database refuses it. |
| `server/src/routes/auth.routes.test.js` | **Signed out is refused.** `GET /api/requests` without a session gives 401 "Please sign in to continue." and no data. The same for every other protected endpoint, including one that doesn't exist. `/health`, register and login stay open. |
| `server/src/services/email/quoteAcceptedEmail.test.js` | **The confirmation email** ([`integrations.md`](integrations.md)), with a fake sender: sent once after a saved accept, never after a refused one, only to the test inbox in test mode, and a failed email changes nothing about the accepted quote. |
| `server/src/routes/requestDraft.test.js`, `server/src/validators/requestDraft.test.js` | **"Draft with AI"** ([`integrations.md`](integrations.md)), with a fake provider: a draft saves nothing, refused requests never call the provider, a timeout or unusable answer gives the "unavailable" message, and measurements and units are kept. |
| `server/src/routes/flow1.routes.test.js` | **Every Flow 1 endpoint**: what it returns and saves, wrong role, someone else's request, wrong fields, the daily limit, a second or late quote, and that a refused request changes nothing. |
| `server/src/routes/account.routes.test.js` | **`/health` and accounts**: sign-up, sign-in, sign-out and "who am I", with their refusals, and 503 when the database is gone. |
| `server/src/routes/archie.routes.test.js`, `server/src/routes/archieCheck.routes.test.js` | **Archie** with a fake Claude, and switched off: answers are checked again, and every kind of failure gives the documented fallback. |

Every API test starts the real app on a free port with a new, temporary database and the dev seed, so it never touches `server/data/archmakers.db` or `server/uploads/`.

## 9. Out of scope

Payment (rule 11), declining a request, messages between architect and maker, complaints, emails (except the accept confirmation, see [`integrations.md`](integrations.md)), the 48-hour response rate, the Free limit of 3 requests per month, the 60-day file deletion, claiming a listing, Archie's chat and check in the form (only "Draft with AI" for the notes, rule 19), rate limiting of sign-in attempts and email verification.

## 10. Try it

From the repository root:

```bash
npm install
npm run migrate   # creates the database and adds the test users below (development only)
npm run dev       # http://localhost:5173
```

**Test logins (development seed only, not real accounts).** All use the password `archmakers-dev`.

| Role | Email | Listing |
|---|---|---|
| Architect | `lea.hoffmann@archmakers.test` | — |
| Architect (second, to test that data is separate) | `jonas.becker@archmakers.test` | — |
| Maker | `druckwerk@archmakers.test` | 3D-Druckwerk Berlin (3D printing, 1:50–1:1000) |
| Maker | `hamburg-nord@archmakers.test` | Architekturmodelle Hamburg Nord (3D printing, 1:100–1:2000) |
| Maker | `krasniqi@archmakers.test` | Modellbau Krasniqi-Dervishaj GmbH, Leipzig (laser cutting and model studio, 1:50–1:500) |
| Admin | `admin@archmakers.test` | — |

The companies are made up for testing. `.test` addresses can never receive email.

1. Sign up as a new architect, or sign in as Lea.
2. **New request**: upload an `.stl`, choose 3D printing, 1:200, a deadline at least 3 working days away, a budget, and tick 3D-Druckwerk Berlin and Architekturmodelle Hamburg Nord.
3. Sign out. Sign in as `druckwerk@…`, open the request in the inbox, download the file, send a quote. Do the same as `hamburg-nord@…`.
4. Sign in as the architect again, open the request and accept one quote.
5. Sign in as each maker: one sees **Accepted**, the other **Not selected**.

**Try to break it** (each is refused):

- Signed out, open http://localhost:5173/requests: sent to sign-in. Open http://localhost:5173/api/requests: 401.
- As a maker, open `/requests/new`: Access denied (the API gives 403). As admin, open any flow page: Access denied.
- As Jonas, open Lea's request (`/requests/<id>`) or its file (`/api/requests/<id>/file`): 404. As Krasniqi (not chosen), open `/maker/requests/<id>`: 404.
- Open the same request in two tabs, accept a quote in one, then accept another quote in the second: 409 "You already accepted a quote from …".
- Choose a deadline 2 days away, or (as a maker) a delivery date after the deadline: a message under the field.

## 11. Verified

On 12 December 2026, from a fresh clone of `flow-1-auth-quotes` with no `.env`, using only the three commands above:

- The whole flow above in the browser, plus every refusal in the list, with a screenshot of each step: [`flow-1-evidence.pdf`](flow-1-evidence.pdf).
- Database after the walkthrough: the request is `accepted`, exactly one of its two quotes has `accepted_at`, passwords are stored as `$argon2id$` hashes, and the uploaded file is stored under a random name. A direct SQL update that sets a second `accepted_at` is refused by the unique index.
- `npm test`: 24 of 24 pass.
- Every text on the ten flow screens measured at 4.5:1 or more against its real background, in light and dark mode (lowest 4.72:1: white on the burgundy button in dark mode). At 360px nothing scrolls sideways; the forms work with the keyboard alone.
