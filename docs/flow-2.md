# Flow 2: Claim, complete, reply

**In one sentence:** a maker claims their company listing, the admin approves the claim, the maker fills in what they offer, and then replies to or declines the quote requests that match.

This flow is Flow B (steps 1–7) from [`rules-and-flows.md`](rules-and-flows.md), "Maker claims a listing and replies to requests". Without it, maker accounts exist only in the dev seed. Receiving a request and sending a quote (Flow B steps 5–6) already work in [`flow-1.md`](flow-1.md) and are reused here, not built again.

**Status:** built and tested. "New" in the API table marks endpoints added with this flow.

| | |
|---|---|
| **User goal** | The maker controls their own company page and gets requests they can really do |
| **Starting conditions** | The company has a listing with `listing_status = 'unclaimed'`. The maker has the link to its page (outreach email, Instagram DM or Google). An admin account exists |
| **Complete when** | The listing is `claimed` and owned by the maker, its details are saved, and the maker has replied to or declined a matching request |

---

## 1. Actors and roles

| Actor | Role in `users.role` | How the account is created |
|---|---|---|
| Visitor | none | Opens a company page and starts a claim |
| Maker, waiting | `maker`, owns no listing | Created together with a claim. `makers.owner_user_id` is still empty, so the account can't see any request |
| Maker | `maker`, owns a claimed listing | The same account after the admin approves the claim |
| Admin | `admin` | Seed only. Approves or rejects claims |
| Architect | `architect` | Can view company pages. Can't claim: the roles table gives claiming to visitors, so an architect who also runs a workshop uses a second email |

`/sign-up` still always creates an architect. The claim form is the only way to get a maker account.

## 2. Who can see what

| Who | Company page | Claim | Edit the listing and photos | Requests |
|---|---|---|---|---|
| Signed out | ✅ unless hidden | Can start one | 401 | 401 |
| Architect | ✅ unless hidden | 403 | 403 | Their own only (Flow 1) |
| Maker, waiting | ✅ unless hidden | Their own only | 403 | 403 |
| Maker with a listing | ✅ unless hidden | Their own only | **Their own listing only** | Only requests sent to their listing |
| Admin | ✅ unless hidden | All pending claims | 403 in this flow | 403 |

- An **unclaimed** page shows only name, city, website and services (rule 9). The phone number and email in the database are not sent.
- A **hidden** listing gives 404, the same as one that doesn't exist.
- The maker endpoints have no listing id in the address. The listing always comes from the session (`owner_user_id = me`), so there is no id to change to reach someone else's listing.
- **Admin sees a claimant's name and email.** This is the only new cross-role access. The roles table allows it ("Claim a listing: admin approves"). The back end checks the role `admin` and that the claim exists.

## 3. Steps

| # | Flow B | Actor | Screen | Endpoint | Rules | Saved result |
|---|:-:|---|---|---|---|---|
| 1 | 1 | Visitor | Company page `/makers/:slug` | `GET /api/makers/:slug` | 9 | — |
| 2 | 2 | Visitor → Maker, waiting | Claim form `/makers/:slug/claim`, then `/maker/claim` | `POST /api/auth/register-maker`, `GET /api/claims/mine`, `POST /api/claims` | One pending claim per account | `users` row (role `maker`), `claims` row `pending`, `sessions` row |
| 3 | 3 | Admin | Claims `/admin/claims` | `GET /api/admin/claims`, `POST /api/admin/claims/:id/approve`, `POST /api/admin/claims/:id/reject` | A listing has one owner | Claim decided; listing `claimed` with an owner; 3-month trial |
| 4 | 4 | Maker | My listing `/maker/listing` | `GET` and `PUT /api/maker/listing`, `POST /api/maker/listing/photos`, `DELETE /api/maker/listing/photos/:photoId` | Photo limit | `makers`, `maker_categories`, `maker_materials`, `maker_photos` |
| 5 | 5 | Maker | Inbox `/maker/requests` | `GET /api/maker/requests` (exists) | 5, 10 | — |
| 6 | 6 | Maker | Request `/maker/requests/:id` | `GET /api/maker/requests/:id`, `GET /api/requests/:id/file`, `POST /api/maker/requests/:id/quote` (exist), `POST /api/maker/requests/:id/decline` | 10, 18 | Recipient row `replied` or `declined` |
| 7 | 7 | Maker | My listing and company page | `GET /api/maker/listing`, `GET /api/makers/:slug` | 6 | — (calculated) |

Every signed-in step gives 401 when signed out (the page redirects to sign-in and comes back) and 403 for the wrong role ("Access denied" page). The steps below list only what is specific to them.

### Step 1: Find the company page

- **Who and whose data:** anyone. Public data of one listing.
- **Screen:** `/makers/:slug`, opened from a link we sent or from Google. An unclaimed page is marked **"Unclaimed: is this your company?"** with a **Claim this listing** button. Architects, admins and makers who already own a listing see the mark without the button.
- **Endpoint:** `GET /api/makers/:slug`, open without sign-in. The existing `GET /api/makers?category=&scale=` stays for architects only.
- **Input:** the slug in the address.
- **Response:** `{ maker }` with name, slug, city, website, categories and status. A claimed listing adds description, scales, materials, lead time, express, price level, minimum order, languages, photos and response rate.
- **Saved:** nothing.
- **Back end enforces:** hidden listings are not found; an unclaimed listing returns only the rule 9 fields.
- **Success:** the company page. **Failures:** unknown or hidden slug → 404 "Company not found."; server unreachable → error with **Try again**.

### Step 2: Claim the listing and create an account

- **Who and whose data:** a visitor, for one unclaimed listing. After this step, a waiting maker sees only their own claim.
- **Screen:** `/makers/:slug/claim`, from **Claim this listing**. It repeats the company name and city, then asks for name, email and password. After sending, `/maker/claim` shows "We're checking your claim for Modellbau Krasniqi-Dervishaj GmbH" and explains that we contact the company on its public phone number or email.
- **Endpoint:** `POST /api/auth/register-maker`. It creates the account and the claim together, so an account without a claim can't appear. `GET /api/claims/mine`, feeds the status page.
- **Input:** `{ slug, name, email, password }`. A `role`, `maker_id` or `status` in the body is ignored.
- **Response:** 201 `{ user, claim }`. `user.maker` is `null` until approval.
- **Saved, in one transaction:** `users` row with role `maker`; `claims` row with method `manual`, status `pending`. Then a session, as in Flow 1 sign-up.
- **Back end enforces:** the same account checks as sign-up; the listing exists and is `unclaimed`. Several people may have a pending claim on one listing. The admin decides who is right.
- **Success:** the status page. **Failures:** wrong fields → 400 under each field; email in use → 409 under the email field; listing claimed meanwhile → 409 "This listing has already been claimed."; unknown or hidden listing → 404.
- **Claiming again:** a maker whose claim was rejected signs in and claims from a company page with one click, without a new account: `POST /api/claims` with `{ slug }`, 201 `{ claim }`. It refuses a second pending claim (409 "You already have a claim waiting.") and a maker who owns a listing (409 "Your account already has a listing.").

### Step 3: Prove it's their company

- **Who and whose data:** the admin, for every pending claim.
- **Screen:** `/admin/claims`, from the new header link **Claims**, which is also the admin's start page. Each claim shows the company, its website, public email and phone, the claimant's name and email, the date, and whether the email's domain is the same as the website's. That match is a hint, not proof, because the address isn't verified. The admin contacts the company outside the app, then clicks **Approve** or **Reject** and confirms in a dialog.
- **Endpoints:** `GET /api/admin/claims`, `POST /api/admin/claims/:id/approve`, `POST /api/admin/claims/:id/reject`.
- **Input:** the claim id in the address.
- **Response:** 200 `{ claims }`, or 200 `{ claim }` after a decision.
- **Saved on approve, in one immediate transaction:**
  1. `claims.status` changes from `pending` to `approved`, `decided_at` is set.
  2. `makers` gets `owner_user_id`, `listing_status = 'claimed'` and `claimed_at`, only if it is still `unclaimed`.
  3. Other pending claims on the same listing become `rejected`.
  4. A `trial` subscription for 3 months is added if this listing never had one (Flow C step 1).
- **Saved on reject:** `claims.status = 'rejected'` and `decided_at`. The listing doesn't change.
- **Back end enforces:** only `pending → approved` and `pending → rejected`. A decided claim can't be changed.
- **Success:** the claim leaves the list. The maker's status page shows "Approved" with a link to **My listing**, or "We couldn't confirm this claim" with a way to claim again. **Failures:** unknown claim → 404; already decided, for example in a second tab → 409 "This claim was already decided."

### Step 4: Complete the listing

- **Who and whose data:** the maker, for their own listing only.
- **Screen:** `/maker/listing`, from the status page or the header link **My listing**. A form with the current values and a photo section below it.
- **Endpoints:** `GET /api/maker/listing`, `PUT /api/maker/listing`, `POST /api/maker/listing/photos` (multipart), `DELETE /api/maker/listing/photos/:photoId`. Pictures are shown through `GET /api/makers/:slug/photos/:photoId` and public.
- **Input:** the fields in section 4. Name, city and website are shown but not editable, because the claim was checked against them.
- **Response:** 200 `{ listing }`; 201 `{ photo }` for an upload; 204 for a deleted photo.
- **Saved:** one transaction updates `makers` (with `updated_at`) and replaces the rows in `maker_categories` and `maker_materials`. A photo adds a `maker_photos` row and a file with a random name in `server/uploads/photos/`, separate from the confidential 3D files.
- **Back end enforces:** field checks; the photo must really be a JPG, PNG or WebP (first bytes, not only the name); at most 3 photos on Free. During the trial the maker is on Pro, so the limit doesn't apply yet. Count and insert run in one transaction.
- **Success:** "Your listing is saved." The company page shows it at once. **Failures:** 400 under each field; a fourth photo on Free → 409 "Free listings can show 3 photos. Delete one, or upgrade to Pro."; someone else's photo id → 404 "Photo not found."; no claimed listing yet → 403 (existing `no_listing` check), and the page sends the maker to `/maker/claim`.

### Step 5: Receive a matching request

- **Who and whose data:** the maker, only requests sent to their listing.
- **Screen:** `/maker/requests` (exists). New in this flow: a request without an answer shows "Reply by" with the time 48 hours after it was sent.
- **Endpoint:** `GET /api/maker/requests`, **exists**. It gains the outcome `declined`.
- **Input:** none. **Response:** as in Flow 1. **Saved:** nothing.
- **Back end enforces:** rule 10, as today. **Rule 5 becomes complete:** the minimum order value counts as well as category and scale. A maker matches when the top of the budget range is at least their minimum order ("Over €500" has no top). This is checked where the architect chooses makers: `GET /api/makers` gets an optional `budget`, and `POST /api/requests` checks again.
- **Success:** the inbox list. **Failures:** empty inbox and error with **Try again** (both exist); an architect who picked a maker outside the budget gets 400 under **Makers**.
- **Dependency:** Flow B also promises an email. It isn't built yet ([`integrations.md`](integrations.md)), so the request appears only in the inbox.

### Step 6: Reply or decline

- **Who and whose data:** the maker, one request sent to them, and only their own answer.
- **Screen:** `/maker/requests/:id` (exists), from the inbox. The quote form stays as it is. New below it: **Decline this request** with the reasons, sent with one click.
- **Endpoints:** view, file and quote **exist** and work as in Flow 1. `POST /api/maker/requests/:id/decline` is new.
- **Input:** `{ reason }`: `too_busy`, `outside_scales`, `budget_too_low` or `other`.
- **Response:** 200 `{ request }` with outcome `declined`.
- **Saved:** the recipient row changes from `sent` to `declined`, with `decline_reason` and `responded_at`.
- **Back end enforces:** the maker is a recipient; the request is `open`; the row is still `sent`. A maker answers once: `sent → replied` or `sent → declined`, never back. The request stays open for the other makers.
- **Success:** the maker sees "You declined this request." The architect sees **Declined** and the reason on `/requests/:id`. **Failures:** missing or unknown reason → 400; not sent to this maker → 404 "Request not found."; closed → 409 "This request is closed: the architect already accepted a quote."; answered before → 409 "You already sent a quote for this request." or "You already declined this request."

### Step 7: Keep the response rate high

- **Who and whose data:** the maker sees their own rate. Everyone sees it on the claimed company page.
- **Screen:** `/maker/listing` and `/makers/:slug`: "Answers 86% of requests within 48 hours". With nothing to count yet: "No response rate yet".
- **Endpoints:** part of `GET /api/maker/listing` and `GET /api/makers/:slug`. No input. Nothing is saved: the rate is calculated each time from `quote_request_recipients`.
- **How it is calculated (rule 6):** of the requests sent to the maker in the last 90 days, the share answered (quote or decline) within 48 hours. Left out: unanswered requests still inside their 48 hours, and unanswered requests the architect closed within those 48 hours, because the maker could no longer answer.
- **Failures:** the same as steps 1 and 4.

## 4. Fields

**Claim**

| Field | Required | Check |
|---|:-:|---|
| Listing | ✅ | Slug of an unclaimed listing |
| Name, email, password | ✅ | As for sign-up in `flow-1.md`, section 4 |

**Listing**

| Field | Required | Check |
|---|:-:|---|
| Categories | ✅ | 1 to 3 of `3d_printing`, `laser_cutting`, `model_studio` |
| Scale from, scale to | ✅ | Whole numbers 1–10000, from ≤ to (50 and 1000 for 1:50–1:1000) |
| Materials | | At most 20 different names, 60 characters each |
| Typical lead time | | Whole days, 1–365 |
| Express | | Yes or no (default no) |
| Price level | | `low`, `medium` or `high` |
| Minimum order value | | Whole euros, 0 to 100,000. Saved in cents |
| Languages | | From a fixed list: `de`, `en`, `sq`, `mk` |

**Photo**

| Field | Required | Check |
|---|:-:|---|
| Picture | ✅ | JPG, PNG or WebP; at most 10 MB; not empty |
| Caption | | At most 120 characters |

**Decline**

| Field | Required | Check |
|---|:-:|---|
| Reason | ✅ | Too busy, Outside my scales, Budget too low, Other |

## 5. Business rules and how they are enforced

| Rule | Where the back end enforces it | Status | Message the screen shows |
|---|---|:-:|---|
| Maker accounts come only from a claim | Role is set to `maker` only in `register-maker`; a `role` in the body is ignored | — | — |
| Only makers claim | `requireRole('maker')` on `/api/claims` | 403 | "Access denied. This is only for makers." |
| Only the admin decides | `requireRole('admin')` on everything under `/api/admin` | 403 | "Access denied. This is only for admins." |
| **A listing gets exactly one owner** | One immediate transaction: `UPDATE makers … WHERE id = ? AND listing_status = 'unclaimed' AND owner_user_id IS NULL`. If no row changed: 409. `owner_user_id` is also unique, so one account can't own two listings | 409 | "This listing has already been claimed." |
| A claim is decided once | `UPDATE claims … WHERE id = ? AND status = 'pending'` | 409 | "This claim was already decided." |
| One pending claim per account | Checked in the transaction that adds the claim | 409 | "You already have a claim waiting." |
| Makers edit only their own listing | Listing id from the session; photos looked up with `id = ? AND maker_id = <their listing>` | 404 | "Photo not found." |
| No listing yet | Existing `no_listing` check on `/api/maker` | 403 | Redirect to `/maker/claim` |
| Rule 5: matching requests only | Category, scale and minimum order in `findMatchingMakers`, also checked when the request is sent | 400 | "One of the chosen makers doesn't take this budget. Choose from the list." |
| Rule 6: response rate | Calculated from sent and answered times | — | — |
| Rule 9: unclaimed pages show public information only | The query for an unclaimed listing reads only those fields | — | — |
| One answer per request, only while open | Request `open` and row `sent`, in one immediate transaction | 409 | "This request is closed…" / "You already declined this request." |
| Free limit of 3 photos | Count and insert in one transaction | 409 | "Free listings can show 3 photos. Delete one, or upgrade to Pro." |

Errors use the shape from Flow 1: `{ "error": "code", "message": "…", "fields": { … } }`.

## 6. API

| Method | Path | Status | Role | Ownership or visibility check | Success | Errors |
|---|---|---|---|---|---|---|
| GET | `/api/makers/:slug` | new | anyone | not hidden | 200 maker | 404 |
| GET | `/api/makers/:slug/photos/:photoId` | new | anyone | photo belongs to this listing; not hidden | 200 picture | 404 |
| POST | `/api/auth/register-maker` | new | anyone | role forced to `maker`; listing unclaimed | 201 user + claim + session cookie | 400, 404, 409 |
| GET | `/api/claims/mine` | new | maker | `user_id = me` | 200 latest claim or `null` | 401, 403 |
| POST | `/api/claims` | new | maker | owns no listing; no pending claim | 201 claim | 400, 401, 403, 404, 409 |
| GET | `/api/admin/claims` | new | admin | pending claims | 200 list | 401, 403 |
| POST | `/api/admin/claims/:id/approve` | new | admin | claim pending; listing unclaimed | 200 claim | 401, 403, 404, 409 |
| POST | `/api/admin/claims/:id/reject` | new | admin | claim pending | 200 claim | 401, 403, 404, 409 |
| GET | `/api/maker/listing` | new | maker | `owner_user_id = me` | 200 listing | 401, 403 |
| PUT | `/api/maker/listing` | new | maker | `owner_user_id = me` | 200 listing | 400, 401, 403 |
| POST | `/api/maker/listing/photos` (multipart) | new | maker | my listing; photo limit | 201 photo | 400, 401, 403, 409 |
| DELETE | `/api/maker/listing/photos/:photoId` | new | maker | photo is on my listing | 204 | 401, 403, 404 |
| GET | `/api/makers?category=&scale=&budget=` | exists, `budget` new | architect | claimed listings only | 200 list | 400, 401, 403 |
| GET | `/api/maker/requests`, `/api/maker/requests/:id` | exists, outcome `declined` new | maker | recipient row exists | 200 | 401, 403, 404 |
| POST | `/api/maker/requests/:id/quote` | exists | maker | recipient row exists | 201 | 400, 401, 403, 404, 409 |
| POST | `/api/maker/requests/:id/decline` | new | maker | recipient row exists; request open; not answered | 200 request | 400, 401, 403, 404, 409 |
| GET | `/api/requests/:id/file` | exists | architect or maker | owner or recipient | 200 file | 401, 403, 404 |

**Closed by default stays.** Three routes are opened on purpose: `/api/auth/register-maker`, `/api/makers/:slug` and its photos. The two `/api/makers` routes are mounted before the sign-in guard.

**Data model:** no migration. `makers`, `claims`, `maker_categories`, `maker_materials`, `maker_photos`, `subscriptions` and the decline columns all exist since migration 001. The dev seed gets two unclaimed test listings, added only when missing, so running it again doesn't undo a claim.

## 7. Screens

| Path | Who | States |
|---|---|---|
| `/makers/:slug` | everyone | loading, not found, error, unclaimed, claimed, no photos yet, many photos |
| `/makers/:slug/claim` | signed out, or maker without a listing | loading, field errors, email taken, already claimed, sending |
| `/maker/claim` | maker | loading, pending, approved, rejected, error |
| `/admin/claims` | admin | loading, empty ("No claims waiting"), error, list, confirm dialog, 409 conflict |
| `/maker/listing` | maker with a listing | loading, error, field errors, saving, saved, photo upload error, photo limit |
| `/maker/requests` | maker | as in Flow 1, plus "Reply by" and **Declined** |
| `/maker/requests/:id` | maker | as in Flow 1, plus decline, reason missing, declined |
| `/requests/:id` | architect | as in Flow 1, plus the reason next to **Declined** |

Header links: maker with a listing → Inbox, My listing; maker without one → My claim; admin → Claims.

## 8. Automated tests

In the style of `acceptQuote.test.js` (real app, temporary database).

| File | What it proves |
|---|---|
| `server/src/routes/claims.test.js` | **The most important rule.** Two people claim one listing and both claims are approved at the same moment: one 200, one 409, one owner, one trial. Also: `role: "admin"` in the claim form still creates a maker, and a waiting maker gets 403 on the inbox |
| `server/src/routes/makerListing.test.js` | A maker can't delete another maker's photo (404), the fourth photo on Free is refused, and an unclaimed page never contains the phone number or email |
| `server/src/routes/declineRequest.test.js` | Decline once, then a quote → 409; a maker who didn't get the request → 404; a closed request → 409 |
| `server/src/services/makers/responseRate.test.js` | Answered at 47 and 49 hours, still waiting, closed early, older than 90 days, no requests |
| `server/src/routes/unreadableRequests.test.js` | A photo upload that breaks off, a broken address and too much JSON give 4xx with a message, never 500, and save nothing |
| `server/src/routes/auth.routes.test.js` | Extended: every new protected endpoint gives 401 when signed out |

## 9. Out of scope

Emails (new request, claim decided), proof by domain email or phone code, editing the name, city, website or description, adding or hiding listings, removal requests (rule 9), searching the directory, the Free limit of 3 requests per month and everything about Pro ([`flow-3.md`](flow-3.md)), complaints, and the 60-day file deletion.

**Dependencies:** steps 5–6 need Flow 1. The email in step 5 and domain-email proof in step 3 can use Resend ([`integrations.md`](integrations.md)) but aren't built. Phone codes need a phone service.

## 10. Try it

Test logins are in [`flow-1.md`](flow-1.md), section 10. All use `archmakers-dev`.

1. Signed out, open the page of an unclaimed test listing. Claim it with a new `.test` email.
2. Sign in as `admin@archmakers.test`, open **Claims** and approve it.
3. Sign in as the new maker. Set 3D printing, 1:50–1:500 and a minimum order of €200, and add a photo.
4. Sign in as Lea. Start a request for 3D printing at 1:200: with "Under €100" the new maker is not in the list, with "€250–500" it is. Send the request to the new maker and to 3D-Druckwerk Berlin.
5. As the new maker, decline with "Too busy". As Druckwerk, send a quote.
6. As Lea, see one quote and one **Declined: too busy**.

**Try to break it** (each is refused):

- Signed out, open `/maker/listing`: sent to sign-in. `GET /api/maker/listing`: 401.
- As Lea, open `/admin/claims`: Access denied. The API gives 403.
- As a maker whose claim is waiting, open `/api/maker/requests`: 403.
- Approve the same claim in two tabs: the second gets 409.
- As Hamburg Nord, decline a request sent only to other makers: 404.
- Decline a request, then send a quote for it: 409.
- Upload a text file renamed to `.jpg`: a message under the field.

## 11. Verified

On 22 December 2026, from a fresh clone with no `.env` file (settings came from the terminal), using the front end's production build and a new database:

- Steps 1–7 in the browser, with a reload after each saving step: claim, approval, listing, photo, quote, decline and response rate were still there.
- Refusals: signed out 401, a waiting maker on the inbox 403, an architect or maker on the admin claims 403, a request sent to other makers 404, a quote after declining 409.
- With a minimum order of €200 the new maker is missing from the list at "Under €100" and shown at "€250–500".
- At 375, 768 and 1440 px no flow screen scrolls sideways and no control is covered.
