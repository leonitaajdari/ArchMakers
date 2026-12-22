# Integrations — ArchMakers v1

The outside services ArchMakers uses. The back end calls Resend and Claude, the browser never does. Google Fonts is the one service the browser loads itself, and it has no key.

| Service | For | Used by | Without it |
|---|---|---|---|
| [Resend](#mail) | Email | Flow 1, step 5 | The quote is still accepted, no email arrives |
| [Claude API](#ai-drafting) | Draft with AI | Flow 1, step 2: `/requests/new` | The form says drafting is unavailable and works as normal |
| [Claude API](#ai-archie) | Archie | API only: no screen calls it yet | The request form works as normal |
| [Google Fonts](#google-fonts) | Inter and Space Grotesk | Every page | The browser shows its own fonts |

**No other service is needed for the three flows** (checked on 22 December 2026). Why: [the audit](#audit-does-a-flow-need-another-service).

**Where the settings go.** Locally: in `server/.env`, which git ignores. In deployment: as environment variables in the host's own settings, never in a file in the repository. No host is chosen yet. Never use a `VITE_` name for a key: Vite puts those values into the browser code.

## Mail

| | |
|---|---|
| **Trigger** | An architect accepts a quote (`POST /api/requests/:id/quotes/:makerId/accept`, Flow 1 step 5) and the acceptance is saved |
| **Email** | "You accepted the quote from [maker]": model, price, delivery date, how to contact the maker, link to the request. English, plain text and HTML |
| **Recipient** | The architect who owns the request, read from `users.email`. Nothing sent by the browser can change it. In test mode it is replaced by `EMAIL_TEST_TO` |
| **Provider** | [Resend](https://resend.com/docs/api-reference/emails/send-email), called with Node's `fetch` |
| **Code** | `server/src/services/email/`: `quoteAcceptedEmail.js` (text, trigger), `mailer.js` (who may get it), `resend.js` (the call) |

### Settings

Set them in `server/.env` (ignored by git), then restart the server. `server/.env.example` lists them without values.

| Variable | Meaning |
|---|---|
| `EMAIL_MODE` | `off` (default), `test` or `production` |
| `EMAIL_TEST_TO` | Your test inbox, exactly one address. Used only in `test` mode |
| `EMAIL_FROM` | Sender, e.g. `ArchMakers <name@your-domain>` |
| `RESEND_API_KEY` | Resend key. "Sending access" is enough |
| `CLIENT_URL` | Address of the website for the link in the email. Default `http://localhost:5173` |

| Mode | Who gets the email |
|---|---|
| `off` | Nobody |
| `test` | Only `EMAIL_TEST_TO`, whoever is signed in. No CC or BCC |
| `production` | The account's address, and only if `NODE_ENV=production` is set too. **Not used yet** |

If a setting is missing or wrong, the email is blocked and the log names the setting. It never falls back to the account's address.

**Before production:** verify a sending domain in Resend, and confirm account addresses first. Sign-up doesn't check yet that an address belongs to the person.

### If delivery fails

- The accepted quote stays accepted and the architect sees no error. The page shows the same information as the email.
- The server waits at most 5 seconds for Resend, in the background, and doesn't try again. If the server stops during those seconds, the email can be lost.
- The log shows the request number and a short reason, e.g. `failed, http_403 validation_error`. It never shows an address, the email's text or the key.
- **Repeated requests:** only the first accept succeeds, a repeat gets 409 and sends nothing. The call also carries an `Idempotency-Key` for this acceptance, so Resend would not send the same one twice within 24 hours.

### Send a test email

1. Create a [Resend](https://resend.com) account **with the address of your test inbox**, and an API key with "Sending access".
2. In `server/.env`, set `EMAIL_MODE=test`, `EMAIL_TEST_TO` (your test inbox), `EMAIL_FROM=ArchMakers <onboarding@resend.dev>` and `RESEND_API_KEY`. Resend's `onboarding@resend.dev` sender only delivers to the address of your own Resend account. For any other inbox, verify a domain and send from it.
3. Run `npm run migrate`, then `npm run dev`. The API log must say `Emails: test`.
4. Follow [`flow-1.md`](flow-1.md), section 10, steps 1–4: send a request as Lea, quote as 3D-Druckwerk Berlin, then accept the quote as Lea.
5. **Accepted by Resend?** The API log says `Email quote-accepted, request N: accepted by provider (id …)`.
6. **Arrived?** Check the test inbox, and its spam folder, for "You accepted the quote from 3D-Druckwerk Berlin". These are two checks: Resend can accept an email that never arrives.
7. Set `EMAIL_MODE=off` again.

### Automated tests

`npm test` runs `server/src/services/email/quoteAcceptedEmail.test.js` with a fake sender. The test server removes all email settings, and any call to a non-local address fails that file.


## AI (Archie)

| | |
|---|---|
| **Provider** | [Claude API](https://platform.claude.com/docs), package `@anthropic-ai/sdk`, model `claude-opus-5-5` |
| **Purpose** | `POST /api/archie` turns a chat into form fields (rule 15). `POST /api/archie/check` looks for problems in a filled request (rule 16) |
| **Flow step** | Optional help in Flow A, steps 5 and 6 ([`rules-and-flows.md`](rules-and-flows.md)). [`flow-1.md`](flow-1.md) leaves Archie out of the form, so only the two endpoints exist |
| **Who** | Signed-in architects only (rule 17): 401 signed out, 403 for other roles, before Claude is called |
| **What is sent** | The chat, the form fields, and the file's name and size. Never the 3D file itself |
| **Code** | `server/src/services/archie/`, `server/src/routes/archie.routes.js` |

### Settings

| Variable | Meaning |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API key. Empty = Archie is switched off |

**Setup:** create a key in the Claude Console, add credit and set a monthly spend limit (planned in [`business.md`](business.md)). There is no free test mode: every real call costs money.

### If Claude is unavailable

| Case | Chat | Check |
|---|---|---|
| No key | 503 "Archie is not available right now. Please fill in the form yourself." | 200 with the site's own checks, `archie: "unavailable"` |
| Claude fails, or gives no usable answer | 502 with the same message | The same |

Nothing is saved by these endpoints, so a failure can't lose a request. The log shows the status and Claude's reason, never the key or the chat.

**To fix before a screen uses Archie:**
- Our code sets no time limit. The SDK waits up to 10 minutes per try and tries 3 times.
- The limit of 5 checks per request (rule 16) is not enforced yet.

### Try it (one paid call)

1. Set `ANTHROPIC_API_KEY` in `server/.env` and run `npm run dev`.
2. Sign in as Lea on http://localhost:5173 ([`flow-1.md`](flow-1.md), section 10).
3. In the browser console, run:

```js
await fetch('/api/archie', { method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ messages: [{ role: 'user', content: 'A white competition model, 1:500' }] }) }).then((r) => r.json())
```

The answer has a `message` and `fields` with the scale 500. Remove the key and restart: the same call gives 503.

`npm test` removes the key first, so it never calls Claude.

## Google Fonts

| | |
|---|---|
| **Purpose** | The brand fonts Inter and Space Grotesk, on every page |
| **Code** | The `<link>` tags in `client/index.html` |
| **Settings** | None: no account, no key |
| **Check** | Browser developer tools, Network: requests to `fonts.googleapis.com` and `fonts.gstatic.com` |
| **If it fails** | The browser uses `system-ui` (`tokens.css`). Everything still works |

Each visitor's browser contacts Google, so Google sees their IP address. **Decide before launch** whether to host the two fonts ourselves, which would remove this service.

## Audit: does a flow need another service?

All three flows are built. The audit read the code of each.

| Flow | Result | How the steps are covered |
|---|---|---|
| [Flow 1](flow-1.md): request, quote, accept | Complete | Files: the server's own private folder. Confirmation: Resend. Payment is outside ArchMakers (rule 11) |
| [Flow 2](flow-2.md): claim, complete, reply | Complete | The admin checks each claim by hand. Photos: the server's own folder. New requests appear in the inbox |
| [Flow 3](flow-3.md): trial, Pro, cancel | Complete in development. **Nobody can buy Pro in production** | A test payment stands in for the provider, as the flow document says |

| Candidate | Which step | Decision |
|---|---|---|
| **File storage** | Flow 1, steps 2 and 3: upload and download the 3D file | Not needed. Files get a random name in `UPLOAD_DIR` (default `server/uploads/`) and are only sent by `GET /api/requests/:id/file`, to the architect who sent the request and the makers it was sent to. No signed links, because the server checks access on every download |
| **Payment** | Flow 3, steps 4a and 6: pay for Pro | Not added. Flow 3, section 9 leaves choosing and connecting a provider out. In production the page says "Payment isn't available yet.", the API gives 503 and nothing is saved |
| **Maps, addresses** | None | A listing has a city and a country as text. No step uses an address, a distance or a map |
| **SMS, phone codes** | Flow B, step 3 names a phone code as one option | Not needed. Flow 2 uses the check by hand. SMS notifications are ruled out for v1 |
| **File preview** | None | The maker downloads the file and opens it in their own program |
| **More emails** | Flow A, steps 7, 9 and 11; Flow B, steps 3 and 5; Flow C, step 6 | Resend can send them, so no new service. Not built: the flow documents leave them out |

### Open before launch

1. **Payment provider for Pro.** `rules-and-flows.md` (Flow C, step 4) says makers pay through a provider. `flow-3.md` leaves it out. **Decided on 22 December 2026: the test payment stays for now**, so nobody can buy Pro in production yet. The provider we choose later must work for a business based in North Macedonia ([`business.md`](business.md)).
2. **Where files and the database live.** Both are on the server's own disk, so the host needs a disk that survives a restart and a new deployment, and backups. `business.md` names Netlify/Vercel, and `stack.md` names file storage such as Supabase Storage for later. Decide the host first: it decides whether file storage is needed.
3. **Deleting files after 60 days** (rule 10) is not built. It needs a scheduled task on our server, not a service.

## AI drafting

| | |
|---|---|
| **What it does** | Turns rough notes into a clearer text for the makers and lists details a maker may still need, such as dimensions, units, quantity or material. It only suggests ([`rules-and-flows.md`](rules-and-flows.md), rule 19) |
| **Where** | `/requests/new`, **Draft with AI** under "Notes for the makers". Signed-in architects only |
| **Endpoint** | `POST /api/requests/draft`. Saves nothing. `POST /api/requests` still does all checks and the saving |
| **Provider** | [Claude API](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) by Anthropic, through `@anthropic-ai/sdk`, with a fixed JSON format (`output_config.format`) |
| **Model** | `claude-opus-5-5`, the same as Archie. ID and JSON format checked in Anthropic's docs on 22 December 2026. Anthropic lists it as a legacy model, retired not sooner than 22 September 2027 |
| **Code** | `server/src/services/requestDraft/` (`draftPrompt.js`, `claudeDraft.js` the call, `requestDraftService.js` the time limit), `server/src/validators/requestDraft.js` (checks before and after), `client/src/components/quotes/DraftWithAi.jsx` |

### Settings

Set them in `server/.env`, then restart the server.

| Variable | Meaning |
|---|---|
| `ANTHROPIC_API_KEY` | Claude key, shared with Archie. Empty = AI drafting is unavailable, the form works as normal |
| `AI_DRAFT_MODEL` | Model ID. Empty = `claude-opus-5-5`. A model newer than 5.5 can return JSON that doesn't match the format; the server then shows the "unavailable" message |

### What is sent to Claude

- **Sent:** the notes, and the filled fields type of model, scale, deadline, delivery, material and colour, size.
- **Never sent:** the 3D file or its name, budget, chosen makers, account id, name or email.
- Email addresses, links and phone numbers typed into the notes, material or size are replaced with `[contact removed]` first. **Limit:** names and street addresses typed into the notes are not recognised and are sent.
- Notes are limited to 500 characters. Invalid input gets 400 and never reaches Claude.

### Checks on the answer

The server refuses an answer with the wrong shape or length, or with a number, unit or price the architect didn't give. A number from the notes that the draft leaves out is added to "Details to confirm". The page shows everything as plain text. **Limit:** these checks compare numbers and units, not meaning, so the architect still has to read the draft.

### Waiting and failures

- **Waiting:** "Writing a draft… You can keep editing." A second click does nothing.
- **Time limit:** 8 seconds, no automatic retry, and the call to Claude is cancelled. The browser itself stops after 12 seconds if our server doesn't answer.
- **Any failure** (no key, timeout, provider error, rate limit, unusable answer): "AI drafting is unavailable right now. You can still edit and submit your request." with **Try again**. The form keeps its values.
- **Form changed while waiting:** the draft appears with a warning that it may not match. It is never applied by itself.
- The API log shows a short reason and Anthropic's request id, e.g. `AI draft unavailable: timeout`. It never shows the notes, the draft or the key.
- There is no limit yet on how many drafts one architect can ask for. Each one is a paid call.

### Try it

1. Put `ANTHROPIC_API_KEY` in `server/.env`. Run `npm run migrate`, then `npm run dev`.
2. Sign in as Lea ([`flow-1.md`](flow-1.md), section 10) and open **New request**.
3. Choose 3D printing and scale 200. Write in the notes: `housing block for jury, 1:500, base 40 x 60 cm, walls min 1,5 mm, white`.
4. Click **Draft with AI**. Expect a clearer text with the same measurements, and the scale conflict (1:200 or 1:500) under "Details to confirm". The notes don't change until you click **Use this draft**.
5. **Without AI:** empty `ANTHROPIC_API_KEY`, restart, click **Draft with AI**: the "unavailable" message appears. Fill in the rest, upload an `.stl`, choose a maker and send. The request is saved with your own notes.

### Automated tests

`npm test` runs `server/src/routes/requestDraft.test.js` and `server/src/validators/requestDraft.test.js` with a fake provider: valid draft, 401 and 403, invalid input, timeout, provider errors, malformed and invented output. They also check that refused requests never call the provider and that a draft saves no request. Any call to a non-local address fails the file.
