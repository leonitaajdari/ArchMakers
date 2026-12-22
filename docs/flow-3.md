# Flow 3: Trial, Pro, cancel

**In one sentence:** a maker starts with 3 free months of Pro, sees what it brought them, chooses a paid plan, and can cancel at any time without losing the listing.

This flow is Flow C (steps 1–6) from [`rules-and-flows.md`](rules-and-flows.md), "Maker upgrades to Pro (and cancels)". It is how ArchMakers earns money. Architects never pay (rule 1), and money between architects and makers stays outside the site (rule 11).

**Status:** built and tested. "New" in the API table marks endpoints added with this flow.

| | |
|---|---|
| **User goal** | The maker decides, with real numbers, whether Pro is worth paying for, and can leave without risk |
| **Starting conditions** | The maker owns a claimed listing ([`flow-2.md`](flow-2.md)). The 3-month trial was added when the claim was approved |
| **Complete when** | The maker has a paid Pro period, or has cancelled and falls back to Free on the date shown, with the listing still online |

---

## 1. Actors and roles

| Actor | Role in `users.role` | Part in this flow |
|---|---|---|
| Maker (Pro) | `maker` | Owns a claimed listing with a trial or paid period running today |
| Maker (Free) | `maker` | Owns a claimed listing without one. **Free and Pro are not roles.** They are calculated from `subscriptions` on every request |
| Admin | `admin` | Grants or removes approval for the Verified badge |
| Architect, visitor | `architect`, none | See the result: order of makers, badge, photos. Never see plans, payments or stats |
| Payment provider | — | Not chosen yet ([`stack.md`](stack.md)). In development a **test payment** takes its place |

## 2. Who can see what

| Who | Plan and payment state | Stats | Buy or cancel | Verified badge |
|---|---|---|---|---|
| The maker who owns the listing | Their own | Their own, only while on Pro | Their own | Their own criteria |
| Any other maker | Never | Never | Never | Badge only |
| Architect or visitor | 403 / 401 | 403 / 401 | 403 / 401 | Badge only |
| Admin | 403 in this flow | 403 in this flow | 403 | Criteria of claimed listings; grants and removes |

- The maker endpoints have no listing or subscription id in the address or body. The listing comes from the session, so another maker's plan can't be asked for.
- **Cross-role access:** the admin sees the four Verified criteria of a listing. The roles table allows it ("Verified badge: admin grants/removes"). The back end checks the role `admin` and that the listing is claimed.

## 3. Steps

| # | Flow C | Actor | Screen | Endpoint | Rules | Saved result |
|---|:-:|---|---|---|---|---|
| 1 | 1 | Maker | My plan `/maker/plan` | `GET /api/maker/plan` | 7 | Trial row, saved in Flow 2 step 3 |
| 2 | 2 | Maker | Stats and offer on the same page | `GET /api/maker/stats` | Stats are Pro only | `maker_page_views` counts |
| 3 | 3 | Maker | Choose monthly or yearly, same page | none: front end only | — | — |
| 4a | 4 | Maker | Payment, same page | `POST /api/maker/subscription` | 12 | `subscriptions` row `active` |
| 4b | 4 | Admin | Verified `/admin/makers` | `GET /api/admin/makers`, `PUT /api/admin/makers/:id/verified` | 8 | `makers.is_verified` |
| 5 | 5 | Maker | **Cancel Pro**, same page | `POST /api/maker/subscription/cancel` | 12 | `cancel_at_period_end = 1` |
| 6 | 6 | Maker | Payment problem on the same page | `POST /api/maker/subscription` | 12 | `past_due`, then a new period or Free |

Every step gives 401 when signed out (the page redirects to sign-in and comes back) and 403 for the wrong role ("Access denied" page). A maker without a claimed listing gets the existing 403 `no_listing` and is sent to `/maker/claim`. The steps below list only what is specific to them.

### Step 1: Start with 3 free months

- **Who and whose data:** the maker, their own listing's plan.
- **Screen:** `/maker/plan`, from the new header link **My plan**: "Pro, free until Fri, 12 Mar 2027", and what Free and Pro include.
- **Endpoint:** `GET /api/maker/plan`. The trial itself is created when the claim is approved (Flow 2 step 3), once per listing.
- **Input:** none.
- **Response:** `{ plan }`: `pro` or `free`; trial, monthly or yearly; end date; cancelled or not; next period; payment problem and its last day; prices for this listing's country; requests received and missed this month; Verified criteria.
- **Saved:** nothing.
- **Back end enforces:** dates decide, so no nightly job is needed. A listing is on Pro today if one of its periods has started and not ended, or if a payment failed less than 7 days ago.
- **Success:** the plan. **Failures:** server unreachable → error with **Try again**.

### Step 2: See the stats and the offer

- **Who and whose data:** the maker, numbers of their own listing. No names of architects or other makers.
- **Screen:** `/maker/plan`: "You received 14 requests and 230 page views." In the last 14 days of the trial the offer **Keep Pro** moves to the top and a line in the inbox links to it. A Free maker sees "You missed 4 requests. Upgrade to Pro." instead of stats.
- **Endpoint:** `GET /api/maker/stats`, Pro only.
- **Input:** none.
- **Response:** `{ stats }`: requests and page views this month, and since the trial started while it runs.
- **Saved:** opening `/makers/:slug` adds 1 to that listing's count for the day. Views by the owner and the admin don't count. Only the number is stored, nothing about the visitor. **This needs migration 003** (section 6).
- **Back end enforces:** a Free maker can't read stats.
- **Success:** the numbers, also when they are 0. **Failures:** Free → 403 "Monthly stats are part of Pro."; stats fail to load → an error in that section only, the plan still works.

### Step 3: Choose monthly or yearly

- **Who and whose data:** the maker, prices for their own country.
- **Screen:** `/maker/plan`, two options:

| Country of the listing | Monthly | Yearly (two months free) |
|---|---|---|
| Germany | €29 | €290 |
| North Macedonia, Kosovo (phase 2) | €9 | €90 |

- **Endpoint:** none. Front end only: the prices came with `GET /api/maker/plan`.
- **Input:** one option. **Saved:** nothing.
- **Success:** a summary with the price, the first day and the last day of the period. During a trial the first day is the day the trial ends, so no free day is lost. **Failure:** nothing chosen → "Choose monthly or yearly."

### Step 4: Pay, and Pro is active

**4a. Payment**

- **Who and whose data:** the maker, their own listing's subscription.
- **Screen:** the summary with **Pay and keep Pro**. In development a box says "Test payment. No money moves." with the choice *succeeds* or *fails*. There are no card fields: a real provider will use its own page.
- **Endpoint:** `POST /api/maker/subscription`.
- **Input:** `{ billing_period }`: `monthly` or `yearly`. In development also `test_outcome`. A price, date or maker id in the body is ignored.
- **Response:** 201 `{ plan }`.
- **Saved:** a new `subscriptions` row, `active`, with the price in cents. It starts today if the maker is on Free, otherwise when the current period ends.
- **Back end enforces:** the price comes from the listing's country; a second paid plan isn't possible while one runs or is waiting to start. Check and insert run in one immediate transaction.
- **Success:** "Pro is active until …". Straight away: first in its category for architects, no photo limit, no request limit, and stats. **Failures:** no option → 400; payment refused → 402 "The payment didn't go through. Nothing was charged." and nothing is saved; paid plan exists → 409 "You already have a paid plan."; no provider in production → 503 "Payment isn't available yet."

**4b. Verified badge**

- **Who and whose data:** the admin, claimed listings and their criteria.
- **Screen:** `/admin/makers`, from the new header link **Makers**. Each listing shows its photos and the four criteria: claimed, Pro, at least 5 photos, response rate of at least 80%. The admin looks at whether the photos show real architecture work, then grants or removes approval.
- **Endpoints:** `GET /api/admin/makers` and `PUT /api/admin/makers/:id/verified`.
- **Input:** `{ verified }`: `true` or `false`.
- **Response:** 200 `{ makers }` or 200 `{ maker }`.
- **Saved:** `makers.is_verified`, which means "the admin approved".
- **Back end enforces:** approval can be granted only while all four criteria hold, and removed at any time. **The badge shows only while the approval and all four criteria hold**, so it disappears by itself when one is lost. A trial counts as Pro. No response rate yet counts as not met.
- **Success:** the badge appears on the company page and in the architect's list. The maker's plan page shows which criteria are still missing. **Failures:** criteria not met → 409 "This listing doesn't meet all four criteria yet."; unknown or unclaimed listing → 404.

### Step 5: Cancel

- **Who and whose data:** the maker, their own subscription.
- **Screen:** **Cancel Pro** on `/maker/plan`, which is the account settings page for the plan. One click, without a confirm dialog, as Flow C says.
- **Endpoint:** `POST /api/maker/subscription/cancel`. **Input:** none.
- **Response:** 200 `{ plan }`.
- **Saved:** `cancel_at_period_end = 1` on the paid row. `status` stays `active` and the dates don't change.
- **Back end enforces:** only a paid plan that isn't cancelled yet. No refund for a partly used period (rule 12).
- **Success:** "Pro is cancelled. You keep it until Mon, 12 Apr 2027, then your listing becomes Free." After that date the listing stays online with the Free limits. A maker who changes their mind can buy again; the new period starts when the current one ends. **Failures:** a trial, Free, payment problem or already cancelled → 409 "There is no paid plan to cancel." A trial ends by itself and costs nothing.

### Step 6: A payment fails

- **Who and whose data:** the maker, their own subscription. The failure itself is reported by the payment provider, not by a user.
- **Screen:** `/maker/plan` and a line in the inbox: "Your payment on 12 April failed. Pay by 19 April to keep Pro." with **Pay now**.
- **Endpoint:** `POST /api/maker/subscription`, the same as step 4a.
- **Saved when it fails:** the row becomes `past_due` and gets `payment_failed_at`. **When the maker pays in time:** a new `active` row starts where the old period ended, and the old row becomes `expired`. The 7 days are part of the new period, not extra.
- **Back end enforces:** Pro stays for exactly 7 days after `payment_failed_at`, then the listing is Free. Paying later starts a new period that day.
- **Success:** the warning disappears. **Failures:** the payment fails again → 402, and the last day doesn't move.
- **Dependency:** Flow C also promises an email, which isn't built yet ([`integrations.md`](integrations.md)). Automatic renewal needs the payment provider. Until then a development command simulates a renewal, a failed payment and the end of a period.

## 4. Fields

| Field | Required | Check |
|---|:-:|---|
| Billing period | ✅ | `monthly` or `yearly` |
| Test outcome | | `success` (default) or `fail`. Read only with the test payment, never in production |
| Verified (admin) | ✅ | `true` or `false` |

**What Free and Pro mean in the back end**

| | Free | Pro (trial, paid, or within 7 days of a failed payment) |
|---|---|---|
| New quote requests | First 3 in a calendar month (UTC, like the daily limit in Flow 1) | Unlimited |
| Photos | 3. Extra photos from a Pro period are kept but not shown, and come back with Pro | Unlimited |
| Place in the architect's list | After Pro makers, by name | Before Free makers, by name |
| Stats | — | ✅ |
| Verified badge | — | With approval and all criteria |

## 5. Business rules and how they are enforced

| Rule | Where the back end enforces it | Status | Message the screen shows |
|---|---|:-:|---|
| Only the owning maker sees or changes a plan | `requireRole('maker')`; listing id from the session | 403 | "Access denied. This is only for makers." |
| Only the admin approves Verified | `requireRole('admin')` | 403 | "Access denied. This is only for admins." |
| One trial per listing | Added in the approval transaction only if the listing has no subscription | — | — |
| **Paying twice is impossible** | One immediate transaction checks for a paid row that isn't cancelled and hasn't ended, then inserts | 409 | "You already have a paid plan." |
| The price is never taken from the browser | Price table on the server, by `makers.country` | — | — |
| Pro is given only after a successful payment | The row is inserted after the payment step succeeds. Without a provider in production nothing is inserted | 402 / 503 | "The payment didn't go through. Nothing was charged." / "Payment isn't available yet." |
| Rule 12: cancel at the end of the period | Only `cancel_at_period_end` changes | 409 | "There is no paid plan to cancel." |
| 7 days after a failed payment | Calculated from `payment_failed_at` on every request | — | "Pay by [date] to keep Pro." |
| Rule 7: 3 requests a month on Free | A Free maker who got 3 requests this month is left out of `GET /api/makers`. `POST /api/requests` counts again inside its transaction, so two architects at once can't pass the limit | 400 | "[Maker] isn't available right now. Choose another maker." |
| Rule 7: "You missed 4 requests" | Calculated: requests sent this month after the limit was reached that fit the listing's category, scale and minimum order, and didn't go to it. Only the number is returned | — | "You missed 4 requests. Upgrade to Pro." |
| Rule 8: Verified | Approval and four criteria, calculated each time | 409 | "This listing doesn't meet all four criteria yet." |
| Stats are Pro only | Plan check in the endpoint | 403 | "Monthly stats are part of Pro." |

Requests a maker already received stay in the inbox and can be answered after a fall back to Free. Errors use the shape from Flow 1.

## 6. API

| Method | Path | Status | Role | Ownership or visibility check | Success | Errors |
|---|---|---|---|---|---|---|
| GET | `/api/maker/plan` | new | maker | my listing | 200 plan | 401, 403 |
| GET | `/api/maker/stats` | new | maker | my listing, on Pro | 200 stats | 401, 403 |
| POST | `/api/maker/subscription` | new | maker | my listing; no paid plan running | 201 plan | 400, 401, 402, 403, 409, 503 |
| POST | `/api/maker/subscription/cancel` | new | maker | my listing; paid plan not cancelled | 200 plan | 401, 403, 409 |
| GET | `/api/admin/makers` | new | admin | claimed listings | 200 list with criteria | 401, 403 |
| PUT | `/api/admin/makers/:id/verified` | new | admin | claimed listing; criteria hold when granting | 200 maker | 400, 401, 403, 404, 409 |
| GET | `/api/makers?category=&scale=&budget=` | exists, changed | architect | Pro first; Free makers at their limit left out; adds `verified` | 200 list | 400, 401, 403 |
| POST | `/api/requests` | exists, changed | architect | also checks the Free limit | 201 `{ id }` | 400, 401, 403, 429 |
| GET | `/api/makers/:slug` | from Flow 2, changed | anyone | counts the view; adds `verified`; 3 photos on Free | 200 maker | 404 |
| POST | `/api/maker/listing/photos` | from Flow 2 | maker | Free limit already checked there | 201 photo | 400, 401, 403, 409 |

**Data model:** `subscriptions` and `makers.is_verified` exist since migration 001 and are enough for plans, cancelling, failed payments and the badge. Page views have no place yet, and `data-model.md` says they are added when this feature is built:

| Migration | Change |
|---|---|
| `003_maker_page_views.sql` | New `STRICT` table `maker_page_views`: `maker_id` (FK → `makers.id`, delete cascades), `day` (`YYYY-MM-DD`, UTC), `views` (INTEGER, more than 0). Primary key: `maker_id` + `day`. Changes no existing table |

A real payment provider will need its own migration for the provider's ids. That is not part of this flow.

**How `subscriptions.status` is used**

| Change | When |
|---|---|
| none → `trialing` | The claim is approved (Flow 2) |
| none → `active` | A payment succeeds. A new row each time; the trial row isn't changed |
| `active` → `past_due` | A renewal payment fails |
| `past_due` → `expired` | The maker paid again; the new row takes over |
| `active` → `expired` | A renewal succeeds and the next row takes over |

A period that is over counts as ended whatever its status says, so nothing depends on a job running on time.

## 7. Screens

| Path | Who | States |
|---|---|---|
| `/maker/plan` | maker with a listing | loading, error, trial, trial ending, Free, Free with missed requests, choose a plan, paying, payment refused, active, cancelled, payment problem, payment not available |
| `/admin/makers` | admin | loading, empty, error, list with criteria, criteria not met, many listings and long names |
| `/maker/requests` | maker | as before, plus one line for "trial ending" or "payment problem" |
| `/makers/:slug` | everyone | as in Flow 2, plus the Verified badge |
| `/requests/new` | architect | as in Flow 1, plus Pro makers first and the Verified badge |

Header links: maker → Inbox, My listing, My plan; admin → Claims, Makers. Archie never appears on payment errors (brand book).

## 8. Automated tests

In the style of `acceptQuote.test.js`.

| File | What it proves |
|---|---|
| `server/src/routes/subscription.test.js` | **The most important rule.** Two payments at the same moment: one 201, one 409, one paid row. A price in the body is ignored. A refused payment saves nothing. Paying during the trial starts when the trial ends. Cancelling keeps the end date |
| `server/src/services/plans/planStatus.test.js` | Pro or Free on the last second of a period, 6 and 8 days after a failed payment, after cancelling, and with a paid period waiting behind a trial |
| `server/src/routes/freeLimits.test.js` | The fourth request in a month is refused, also with two architects at once; it works again next month and on Pro; the "missed" number is right |
| `server/src/routes/verified.test.js` | Approval without criteria → 409; the badge disappears when the fifth photo is deleted; a maker calling the admin endpoint → 403 |
| `server/src/routes/auth.routes.test.js` | Extended: every new endpoint gives 401 when signed out |

## 9. Out of scope

Choosing and connecting a payment provider, invoices and VAT, refunds (rule 12), changing between monthly and yearly in the middle of a period, emails, stats for the admin, complaints and rule 13, and the admin editing a listing's plan.

**Dependencies:** Flow 2 (claim, trial, photos, company page, response rate). The payment provider for real payments and renewals. The email in step 6 can use Resend but isn't built.

## 10. Try it

Test logins are in [`flow-1.md`](flow-1.md), section 10. All use `archmakers-dev`. `npm run plan:simulate` is the development command from step 6; it refuses to run in production.

1. Sign in as `druckwerk@archmakers.test` and open **My plan**: Pro, free until the trial's end date.
2. Simulate "trial ending": the stats and the offer are at the top.
3. Choose yearly: €290, starting when the trial ends. Pay with the test payment.
4. Click **Cancel Pro**: the end date stays, and the page says the listing becomes Free after it.
5. As Hamburg Nord, buy monthly, simulate a failed renewal, and pay within the 7 days.
6. As Krasniqi, simulate the end of the trial. As Lea, send that listing 3 requests. It is then missing from the list, and after a fourth matching request to another maker, Krasniqi's plan page says "You missed 1 request."
7. As the admin, grant Verified to a listing that meets all four criteria. As its maker, delete photos until 4 are left: the badge is gone.

**Try to break it** (each is refused):

- Signed out: `GET /api/maker/plan` gives 401. As Lea: 403.
- Pay with the outcome *fails*: 402, and the plan hasn't changed.
- Pay in two tabs: the second gets 409.
- Send `price_cents: 1` with the payment: the saved price is still 2900.
- As a Free maker, open `/api/maker/stats`: 403.
- Cancel during the trial, or twice: 409.
- As a maker, call the Verified endpoint for your own listing: 403.

## 11. Verified

On 22 December 2026, in the same run as [`flow-2.md`](flow-2.md), section 11, with `plan:simulate` for the dates:

- Steps 1–6 in the browser: trial, stats and offer, yearly plan, refused and successful test payment, Verified, cancel, failed payment paid in time, and the fall back to Free after 7 days. Paying and cancelling were checked again after a reload.
- Refusals: plan signed out 401, as architect or admin 403, stats on Free 403, cancel during the trial and twice 409.
- The Verified badge appeared after the admin's approval and disappeared when the fifth photo was deleted.
- On Free, the listing was gone from the architect's list after 3 requests, and the plan page said "You missed 1 request".
