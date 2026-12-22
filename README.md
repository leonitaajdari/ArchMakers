# ArchMakers

**A website where architects find 3D printing, laser-cutting and model-making companies that do architecture work, and request quotes from up to five of them with one form.**

Project by **Leonita Ajdari**, Rapid AI Development course.
- **Weekend 1:** idea, business and brand, before any code.
- **Weekend 2:** landing page, back end, data model.
- **Weekend 3:** sign-in with roles, and Flow 1: an architect sends one request with a 3D file to up to 5 makers, the makers reply with a price and a delivery date, and the architect accepts exactly one quote.
- **Weekend 4:** Flow 2: a maker claims a listing, the admin approves it, and the maker completes it and answers or declines requests. Flow 3: the free Pro trial, stats, paying for Pro (test payment only), cancelling, and the Verified badge.

## Run it (three commands)

You need [Node.js](https://nodejs.org) 22.9 or newer. After cloning, run these from the repository folder:

```bash
npm install
npm run migrate
npm run dev
```

1. **`npm install`** installs the dependencies for the root, `client/` and `server/`.
2. **`npm run migrate`** creates the SQLite database `server/data/archmakers.db` and its tables, and adds test users for every role (development only).
3. **`npm run dev`** starts both servers:
   - Website: http://localhost:5173
   - API health check: http://localhost:3001/health, which returns `{"status":"ok","database":"connected"}`

Stop both with `Ctrl+C`. No `.env` file is needed. Run the tests with `npm test`.

### Test logins (development only)

All use the password `archmakers-dev`. They are made-up test accounts, created by `npm run migrate`.

| Role | Email |
|---|---|
| Architect | `lea.hoffmann@archmakers.test`, `jonas.becker@archmakers.test` |
| Maker | `druckwerk@archmakers.test`, `hamburg-nord@archmakers.test`, `krasniqi@archmakers.test` |
| Admin | `admin@archmakers.test` |

`npm run migrate` also adds two unclaimed listings to claim: `/makers/modellwerkstatt-muenchen-giesing` and `/makers/laserschnitt-ehrenfeld`.

You can also sign up: a new account is always an architect. A maker account is created by claiming a listing. Flows 2 and 3 have their own walkthroughs in section 10 of [`docs/flow-2.md`](docs/flow-2.md) and [`docs/flow-3.md`](docs/flow-3.md). How to walk through Flow 1 and how to try to break it: [`docs/flow-1.md`](docs/flow-1.md), section 10. Screenshots of every step and every refusal: [`docs/flow-1-evidence.pdf`](docs/flow-1-evidence.pdf).

## Docs

| File | Contents |
|---|---|
| [`docs/business.md`](docs/business.md) | Parts 1–4: problem, big picture, market, business model and price |
| [`docs/brand-book.md`](docs/brand-book.md) | Part 5: name, tagline, logo, colours, fonts, tone of voice, Archie the mascot |
| [`docs/brand/`](docs/brand/) | Logo files, Archie, one-page brand sheet |
| [`docs/rules-and-flows.md`](docs/rules-and-flows.md) | Part 6: users and roles, main flows, business rules, what v1 will not do |
| [`docs/stack.md`](docs/stack.md) | Weekend 2: tech stack (React + Vite, Express, SQLite) and why |
| [`docs/data-model.md`](docs/data-model.md) | Weekend 2: tables, relationships, ER diagram, migrations |
| [`docs/flow-1.md`](docs/flow-1.md) | Weekend 3: Flow 1 (request → quote → accept), who sees what, rules, API, test logins |
| [`docs/integrations.md`](docs/integrations.md) | Weekend 4: the confirmation email (Resend) and "Draft with AI" (Claude), their settings and how to test them |
| [`docs/flow-2.md`](docs/flow-2.md) | Weekend 4: Flow 2 (claim → approve → complete → reply or decline) |
| [`docs/flow-3.md`](docs/flow-3.md) | Weekend 4: Flow 3 (trial → stats → pay → cancel, Verified badge) |
| [`docs/flow-1-evidence.pdf`](docs/flow-1-evidence.pdf) | Weekend 3: proof of Flow 1, with a screenshot of every step, the refusals (signed out, wrong role, someone else's data, broken rule), the database check and the test run (31 pages) |
| [`CLAUDE.md`](CLAUDE.md) | Project rules and commands for working with Claude |

![Brand sheet](docs/brand/brand-sheet.png)

## Credits

The idea came from conversations with my cousin, an architect in Germany. The business decisions are mine. The docs, logo and brand sheet were drafted with help from Claude (AI) and then reviewed and edited by me.
