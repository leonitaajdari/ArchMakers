# Rules and flows — ArchMakers v1

ArchMakers is a directory of 3D printing, laser-cutting and model-making companies ("makers") for architects. Architects search for free and send one quote request to up to 5 makers. Makers list themselves for free and can upgrade to **Pro**. ArchMakers never handles money between architects and makers.

---

## 1. Users and roles

| Role | Who | Account needed? |
|---|---|---|
| **Visitor** | Anyone browsing the site | No |
| **Architect** | Architects, studios and architecture students who request quotes | Yes (email login) |
| **Maker (unclaimed)** | A company we listed from public business information, not yet claimed | — (no login) |
| **Maker (Free)** | A company that claimed its listing | Yes |
| **Maker (Pro)** | A claimed company paying for Pro | Yes |
| **Admin** | The ArchMakers team (me) | Yes, admin account |

### Who can do what

| Action | Visitor | Architect | Maker Free | Maker Pro | Admin |
|---|:-:|:-:|:-:|:-:|:-:|
| Search and filter makers, view maker pages | ✅ | ✅ | ✅ | ✅ | ✅ |
| Read guide pages | ✅ | ✅ | ✅ | ✅ | ✅ |
| Send a quote request | ❌ (asked to log in) | ✅ | ❌ | ❌ | ✅ (testing) |
| See own requests and replies in the inbox | — | ✅ | — | — | ✅ |
| Accept one quote on own request (rule 18) | — | ✅ | — | — | — |
| Claim a listing | ✅ (starts claim) | — | — | — | ✅ approves |
| Edit own company page | — | — | ✅ | ✅ | ✅ |
| Photos in gallery | — | — | max 3 | unlimited | — |
| Receive quote requests | — | — | first 3 per month | unlimited | — |
| Reply to / decline requests | — | — | ✅ | ✅ | — |
| "Verified" badge (if criteria met) | — | — | ❌ | ✅ | ✅ grants/removes |
| Monthly stats (views, requests) | — | — | ❌ | ✅ | ✅ |
| Shown at top of its category | — | — | ❌ | ✅ | — |
| Add, hide or remove any listing | — | — | — | — | ✅ |
| Handle complaints and removal requests | — | — | — | — | ✅ |

**For now (Weekend 3):** the admin's "testing" access to quote requests is not built. In [`flow-1.md`](flow-1.md) only architects send, see and accept requests, and the admin gets "Access denied" (403).

---

## 2. The three most important flows

### Flow A — Architect finds makers and requests quotes

1. The architect opens ArchMakers and searches by **category** (3D printing, laser cutting or model-making studio) and **city or region**.
2. They filter by scale (e.g. 1:200), material, typical lead time, express option and price level.
3. They open maker pages to see photos of real architecture models, services, location and response rate.
4. They tick **up to 5 makers** and click **Request quotes**.
5. They fill in the form: **3D file** (STL, OBJ or 3MF), **scale**, **material and colour**, **size**, **deadline**, **budget range**, delivery or pickup, and notes.
   - **Optional: describe it to Archie.** Instead of filling every field by hand, the architect can describe the model in a short chat ("a white competition model, 1:500, for next Friday, around €300"). Archie asks short follow-up questions and fills in the form fields. The architect reviews and can change every field before sending. The 3D file is always uploaded in the form, not in the chat.
   - **Optional: draft the notes with AI.** The architect writes rough notes for the makers and clicks **Draft with AI**. They get a clearer text and a list of details to confirm, and then use, edit or discard it (rule 19).
6. The site runs a **basic file check** (file opens, size and units look right, warns about walls that are too thin at the chosen scale). The architect fixes the file or confirms "send anyway".
   - **Optional: ask Archie to check the request.** The architect clicks **Check my request**. Archie reads the whole form and answers either "Your request looks complete" or a short list of points to look at, each linked to its field (for example: "A whole city block at 1:50 would be about 6 m wide. Did you mean 1:500?"). The architect changes what they want, or sends anyway (rule 16).
7. If they aren't logged in, they enter their email and confirm it with a one-time link. That creates their architect account.
   - **For now (Weekend 3):** sign-up and sign-in use email and password, and the architect signs in before filling the form. The one-time link needs an email provider and comes later. Public sign-up always creates an **architect** account. Maker accounts exist only through a claimed listing (Flow B).
8. The request is sent. Archie shows: "Your request went to 5 makers. Most reply within 48 hours."
9. Each maker gets an email plus the request in their inbox. Replies arrive in the architect's **ArchMakers inbox** and by email.
10. The architect compares the replies and **accepts one quote** in the inbox. The other makers see "Not selected". Then the architect contacts the chosen maker **directly** (payment and delivery happen between them). A request can have only one accepted quote. The architect also gets a confirmation by email with the price, the delivery date and the maker's contact ([`integrations.md`](integrations.md)). See [`flow-1.md`](flow-1.md).
11. **7 days later** the architect gets one short email: "Did you order? From whom?" (one click to answer).

### Flow B — Maker claims a listing and replies to requests

1. A maker finds their company page (from our outreach email, Instagram DM or a Google search), marked **"Unclaimed: is this your company?"**
2. They click **Claim this listing** and create an account.
3. They prove it's their company: either an email from the company's own domain, or a code sent to the phone number on their public website or Google listing. If neither works, the admin checks by hand.
   - **For now:** the admin checks every claim by hand. Domain email and phone codes need a mail and a phone service. See [`flow-2.md`](flow-2.md).
4. The listing becomes **claimed (Free)**. They edit their details: categories, scales, materials, lead time, express yes or no, price level, minimum order value, languages, and photos (max 3 on Free).
5. When a matching quote request arrives, they get an email and see it in their inbox.
6. They open the request, download the file, and either:
   - **reply** with a price, delivery date and a short message, or
   - **decline** with one click and a reason ("too busy", "outside my scales", "budget too low", "other").
7. Replying or declining within **48 hours** keeps their response rate high. Silence lowers it.

### Flow C — Maker upgrades to Pro (and cancels)

1. Every newly claimed maker gets **Pro free for 3 months**, starting when the admin approves the claim, once per listing.
2. Near the end of the trial, the maker sees their stats ("You received 14 requests and 230 page views") and an offer to keep Pro.
3. They choose **monthly** (€29 in Germany / €9 in North Macedonia and Kosovo) or **yearly** (two months free).
4. They pay through the payment provider. Pro is active immediately: top position in its category, unlimited photos and requests, stats, and the Verified badge once its criteria are met.
5. **Cancel:** in account settings, one click on "Cancel Pro". Pro stays active until the end of the paid period, then the listing becomes Free. It isn't deleted.
6. If a payment fails, the maker gets an email and **7 days** to fix it before falling back to Free.
   - **For now:** no payment provider is chosen, and this email isn't built yet. In development a test payment takes the provider's place, and the warning appears on the site instead of by email. In production nobody can buy Pro yet. See [`flow-3.md`](flow-3.md).

---

## 3. Business rules

1. **Architects never pay.** Searching, viewing and sending quote requests are always free.
2. **A quote request must include** a 3D file, a scale, a deadline and a budget range. Requests without them can't be sent.
3. **The deadline must be at least 3 working days** after the request. Shorter deadlines are rejected with a message explaining why.
4. **One request goes to at most 5 makers.** An architect can send at most **10 requests per day**, to stop spam.
5. **Makers only receive matching requests**: the request must fit their categories, scales and minimum order value.
6. **Makers must reply or decline within 48 hours.** The response rate shown on their page counts the last 90 days.
7. **Free makers receive their first 3 requests per month.** Later requests that month go to other matching makers (a Free maker at the limit isn't shown to architects until the next month), and the Free maker sees "You missed 4 requests. Upgrade to Pro."
8. **"Verified" requires all of:** a claimed listing, an active Pro plan, at least 5 photos of real architecture work, and a response rate of at least 80%. If any of these is lost, the badge disappears automatically.
9. **Unclaimed listings show only public business information** (name, city, website, services). Any company can ask to be removed, and we remove it within **48 hours**.
10. **Uploaded files are confidential:** only the makers the request was sent to can download them. Files are **deleted 60 days** after the request.
11. **No payments through ArchMakers in v1.** Price, payment, delivery and refunds are agreed directly between architect and maker, and ArchMakers isn't part of that contract.
12. **Pro is paid in advance and can be cancelled anytime**, effective at the end of the current period. There are no refunds for a partly used month.
13. **Reviews and complaints:** an architect can report a maker after a reply. A maker with **3 confirmed complaints in 6 months** loses the Verified badge, and the admin can hide the listing.
14. **Makers may not ask architects to pay outside their own business** (for example, fake deposits). Breaking this rule removes the maker immediately.
15. **Archie only prepares the request.** Archie never states or guesses prices, delivery times or which maker is best, never asks for payment details or passwords, and never sends a request by itself. The site checks every field Archie fills (rules 2 and 3) before the request can be sent. If Archie is unavailable, the form works as normal.
16. **Archie's request check only warns.** When the architect clicks **Check my request**:
    - The site first runs its own fixed checks: rules 2 and 3, and the file type (STL, OBJ or 3MF). These always run, even without Archie.
    - Archie then reads the filled fields and the file's name, type and size (not the 3D model itself) and looks for what a maker would ask about: scale and size that don't fit together, a material that doesn't fit the category (greyboard for 3D printing), notes that contradict a field (notes say "pickup", delivery says "ship"), and missing details such as colour or size.
    - The answer is "Your request looks complete" or **at most 5 points**, each linked to one field, in the language of the form.
    - Archie never changes a field during the check, never blocks sending, and never judges the design itself. Rule 15 still applies: no prices, delivery times or "best maker".
    - At most **5 checks per request**, to keep the Claude API cost predictable. If Archie is unavailable, only the fixed checks are shown.
17. **Only signed-in architects can use Archie** (chat and check), because Archie belongs to the request form and every call costs money.
18. **One accepted quote per request.** Only the architect who sent the request can accept, only a quote a maker actually sent for that request, and only while the request is open. Once a quote is accepted, the request is closed: no more quotes and no second acceptance.
19. **"Draft with AI" only suggests.** It rewrites the architect's notes and lists missing or conflicting details. The filled form fields are the source of truth. It never invents a specification, promises a price or delivery time, uses the 3D file, or sends the request. Only the notes field changes, and only after the architect clicks **Use this draft**. If the AI is slow or unavailable, the form works as normal. Signed-in architects only. Details: [`integrations.md`](integrations.md).

---

## 4. What version 1 will NOT do

- ❌ **No payments between architects and makers.** No checkout, no commission on orders, no refunds through ArchMakers.
- ❌ **No deadline or quality guarantee.** We show response rates and photos, but the contract is between architect and maker.
- ❌ **No instant prices.** Makers reply with their own quotes.
- ❌ **No automatic file repair.** We only warn about problems.
- ❌ **No construction 3D printing** (printing real buildings). That's a different customer, for later.
- ❌ **No maker listings in North Macedonia and Kosovo yet.** Germany first, Balkans in phase 2.
- ❌ **No public star reviews** (only complaints to the admin in v1).
- ❌ **No mobile app** (the website works on phones).
- ❌ **No Viber/WhatsApp/SMS notifications** (email only).
- ❌ **No languages other than German and English.**
