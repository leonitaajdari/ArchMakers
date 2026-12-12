# Brand book v1 — ArchMakers

![Brand sheet](brand/brand-sheet.png)

## Name

**ArchMakers** = **Arch**itecture + **Makers**: the place where architects find the makers who build their models (3D print shops, laser-cutting shops and model-making studios).

- Clear for strangers: the name says what the product is.
- Works in English and in Germany ("Arch" and "Maker" are common in both).
- Leaves room to grow beyond 3D printing.

### Availability check (15 November 2026)

| Check | Result |
|---|---|
| archmakers.com | Not found in the .com registry, so it looks **free**. Confirm at a registrar and buy it soon |
| Instagram @archmakers | ❌ **Taken.** Instagram showed "Username is not available" when checked in the app on 15 November 2026. Backup handle: **to be chosen** (candidates: @archmakers.studio, @getarchmakers, @archmakers.hq, @archmakers.de) |
| Similar names | Some similar names exist, such as "Archimakers" (a Revit studio in Lisbon) and "Makers of Architecture" (an architecture firm in New Zealand). They're different names in a different business, but keep the spelling exactly **ArchMakers** |

Names considered and rejected: Maquette Map (didn't feel right), plus many names whose .com was taken (Maketa, Scalehaus, Formfind, Modelscout, Volumo, Scalebar, Jury Day, and others).

## Tagline

**Find who builds your model.**

German version: *Finden Sie, wer Ihr Modell baut.*

## Logo

An **arch made of horizontal layers**, the way a 3D printer builds a model layer by layer. It's architecture and making in one simple shape. The wordmark is set in Space Grotesk Bold, with "arch" in Ink and "makers" in Burgundy on light backgrounds, or "arch" in Light and "makers" in Rose on dark backgrounds.

| File | Use |
|---|---|
| `brand/logo-light.svg` / `.png` | Logo for light backgrounds (transparent) |
| `brand/logo-dark.svg` / `.png` | Logo for dark backgrounds (transparent) |
| `brand/logo-on-paper.svg` / `.png` | Logo with Light background |
| `brand/logo-on-ink.svg` / `.png` | Logo with Ink background |
| `brand/icon.svg` / `.png` | Arch icon only (favicon, map markers) |
| `brand/icon-app.svg` / `.png` | Square app / social profile icon |
| `brand/brand-sheet.png` | The one-page brand sheet (source: `brand-sheet.html`) |

Rules: don't stretch, rotate or recolour the logo. Keep clear space around it at least half the arch's width. Minimum size is 24 px high for the icon and 120 px wide for the full logo.

## Mascot: Archie

**Archie** is a little arch built from 3D-print layers, with legs, arms and a friendly face. He runs between workshops to find the right maker for you.

| File | Use |
|---|---|
| `brand/archie.svg` / `.png` | Archie waving (light mode): welcome screens, empty states, social posts |
| `brand/archie-search.svg` / `.png` | Archie with a magnifying glass (light mode): search, loading, "finding makers…" |
| `brand/archie-dark.svg` / `.png` | Archie waving, dark mode version |
| `brand/archie-search-dark.svg` / `.png` | Archie searching, dark mode version |

How Archie talks (short, helpful, never silly when someone is stressed):
- "Archie found 5 makers near Munich who can deliver by Friday."
- "No makers match yet. Try a bigger area or a later date."

Archie is for *friendly moments* (onboarding, empty states, loading, social media). He never appears on error messages about payments or complaints.

## Colours (Burgundy palette)

Warm, elegant and distinctive, like a boutique model studio. Designed to work in **light and dark mode**.

| Name | Hex | Use |
|---|---|---|
| **Ink** | `#241D22` | Text in light mode, background in dark mode, Archie's legs and arms |
| **Burgundy** | `#843F55` | Main brand colour in **light mode**: logo, Archie, primary buttons, links |
| **Rose** | `#A0687A` | Brand colour in **dark mode** (a lighter burgundy so it stays readable on Ink) |
| **Light** | `#F5F0EE` | Background in light mode, text in dark mode |
| **Blush** | `#DFD2D1` | Soft backgrounds, filter chips, cards, borders |
| **Mauve** | `#97868B` | Secondary text, icons, dividers |

### Light and dark mode

| | Light mode | Dark mode |
|---|---|---|
| Background | Light `#F5F0EE` | Ink `#241D22` |
| Text | Ink `#241D22` | Light `#F5F0EE` |
| Brand (logo, Archie, lines, large text) | Burgundy `#843F55` | Rose `#A0687A` |
| Brand small text (links, labels, icons) | Burgundy `#843F55` | Light plum `#C995A6` |
| Button fill (white label) | Burgundy `#843F55` | Deep rose `#9A6475` |
| Chips / cards | Blush `#DFD2D1` | `#3A3036` |
| Logo file | `logo-light.svg` | `logo-dark.svg` |
| Archie file | `archie.svg` | `archie-dark.svg` |

Contrast (checked, WCAG AA: 4.5:1 for normal text, 3:1 for large text and icons): Burgundy on Light ≈ 6.6:1, fine for everything. Rose on Ink ≈ 3.7:1 is fine for the logo, Archie, lines and large headings, but **not for small text**, so dark mode uses Light plum for links, labels and icons (≈ 6.5:1 on Ink, 5.0:1 on chips). White labels on Rose are 4.4:1, just short, so dark-mode buttons use Deep rose (white ≈ 4.7:1). Body text always uses Ink on Light or Light on Ink. Button labels are white. In code: `--brand`, `--brand-text`, `--brand-fill` in `client/src/styles/tokens.css`.

Starting palette: "Burgundy — Luxury Architecture" (`#241D22`, `#843F55`, `#F5F0EE`, `#DFD2D1`, `#97868B`), with Rose `#A0687A` added for dark mode.

## Fonts

| Font | Use | Weights |
|---|---|---|
| **Space Grotesk** | Headings, logo, numbers | Bold 700, Medium 500 |
| **Inter** | Body text, forms, buttons, UI | Regular 400, Semibold 600 |

Both are free on Google Fonts.

## Tone of voice

**Precise · Helpful · Calm**

We talk like a good colleague in the studio the night before a jury: exact details, no hype, no panic. Archie adds a little warmth, but never jokes when someone is under deadline pressure.

- ✅ **Sounds like us:** "Archie found three makers near Berlin who print 1:200 in white resin and can deliver by Friday."
- ❌ **Not us:** "OMG!!! 🚀 The BEST 3D printing deals EVER — click NOW before they're gone!!!"

Writing rules:
- Lead with the facts architects care about: scale, material, city, delivery date.
- Use short sentences and no exclamation marks.
- Write in German for German users and English everywhere else. Use "Sie" in German.
