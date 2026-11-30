# Certificate for finishing every lesson

## Why

Finishing all seven lessons (Basics, Arrange, NFAs, ε-moves, Convert, Minimize, Share) currently ends
with the same popup as any one lesson. Tomer wants a cute certificate as the reward for the whole set,
one the user can choose to share as a LinkedIn post. It gives the Lessons tab's ✓ list a finish line,
and every shared post shows AutoMotion to the poster's network.

## Goals

- Finishing the last unfinished lesson (in any order) shows a certificate with the user's name and
  the date, in the finish popup.
- One **Share on LinkedIn** button opens a LinkedIn post, ready to publish, that links to the
  certificate.
- The certificate can be opened again later.

## Non-goals and anti-goals

- **Not a "Licenses & certifications" profile entry** (Tomer's call): it's a post.
- **Not full-screen.** It lives in the usual 600 px popup.
- **No backend.** AutoMotion stays a static site; the name never leaves the browser except inside the
  link the user chooses to share. Nothing typed goes to analytics.
- **No step the user would skip.** No "download, then attach" (too many steps) and no paste (LinkedIn's
  post editor doesn't accept pasted images: Tomer checked).
- Not proof of anything: there are no accounts, so it is a keepsake, not a verifiable credential.
- No certificate for Basics alone (a one-minute tutorial; its popup already celebrates).

## Approaches

LinkedIn builds a post's preview from the linked page's `og:image`, read by a crawler that runs no
JavaScript and drops the URL's `#…` part, so a static site can't show each user's name in the preview.

- **A. One static preview picture for everyone; the link carries the name to the page (chosen).**
  The post shows a designed preview (the poster's own name and photo already sit above it on
  LinkedIn); whoever clicks through sees that person's certificate, rendered from the link's hash.
  One click, no server.
- B. A small stateless function (Cloudflare/Vercel) drawing a personal preview per link. Nicer posts,
  but a second deploy, names passing through a server (the README's privacy line would change), and
  LinkedIn's preview cache to fight. Declined.
- C. Download the PNG and attach it to the post, or add it to the profile's certifications. Rejected:
  a step too many, and not a post.

## The design

### Look

- **Certificate:** `2026-11-29-certificate/certificate.png`. Light surface (`--av-surface` #fcfcfa)
  inside a double border (2 px and 1 px ink, rounded), a small double-ringed accepting state in each
  inner corner (orange `#d9480f` on `#fff0e1`). Centred, top to bottom: the **seal** (a scalloped
  orange rosette with two ribbon tails; a dotted ring; "accepted · 7 of 7 lessons ·" set around it
  in IBM Plex Mono; the AutoMotion mark in the middle), "AutoMotion certifies that" (muted), the
  **name** large in Geist 700, then **one transition under the name, as a run has just taken it**:
  start arrow → orange start state (`#fff0e1` fill) → orange arrow over the highlighter band
  (`#f7670733`) → green accepting state (double circle, `#1c7a47` on `#e3f3ea`); the name sits on it as
  its label. Then "has finished all seven lessons on finite automata" and the date
  ("29 November 2026", muted). No verdict pill. The mockup's content sits high: balance it vertically.
- **Link preview (1200 × 630):** `2026-11-29-certificate/link-preview.png`. The same double border
  and corner states on the same light surface (no dot grid). Left column: the AutoMotion lockup,
  "I finished every AutoMotion lesson" (Geist 600, two lines), the same taken transition (start
  state to accepting state, no label), and "Seven lessons on finite automata, from the first DFA to
  minimizing one." (muted). Right: the seal, upright, modest in size.
- The certificate is always in the light palette, also in the dark theme (like exports). The popup
  around it follows the theme.
- It must hold names in any script, Hebrew included (right to left), and long names: the name
  shrinks to fit the width; the box caps it at 40 characters.

### When it appears

- `finishLesson` marks the lesson finished as today. If that finish completes the set (every
  `LESSON_IDS` entry finished, and it wasn't complete before), the finish popup becomes the
  **certificate popup** instead of the joke: title "All lessons complete!", the line "You finished
  all seven. Here's your certificate.", the certificate, then the name box. Confetti and fanfare as
  now.
- Later finishes (going over a lesson again) show the ordinary lesson popup.
- A click or tap outside the popup leaves it open (like the welcome and From regex since PR #102):
  it holds a name being typed and shows once. Escape, the close button and Back to building close it.
- **Getting back to it:** once every lesson is finished, the Controls dialog's Lessons tab shows a
  **View your certificate** button that opens the same popup without confetti, titled "Your
  certificate" and without the "You finished all seven" line.
- **The teaser:** the Basics finish popup adds one line under its joke, "Finish all seven lessons to
  earn a certificate.", while the set isn't complete. (A popup line, not a persistent hint.)

### The name and date

- Name box labelled "Name on the certificate", with "Your name stays in your browser until you share
  it on LinkedIn." under it (Share puts the link, name included, in LinkedIn's `?text=`). It fills
  the certificate as it's typed. Empty: the certificate shows a muted "Your name" and Share is
  disabled, its tooltip saying "Type your name first".
- Saved under a new key `automotion:certificate` as `{ name, date }` (best effort, like
  `lessonsDone.ts`; storage may be blocked). `date` (ISO `YYYY-MM-DD`) is set the first time the
  set is complete. Someone who finished every lesson before this ships gets the date the
  certificate is first opened.
- The date is shown in English, "29 November 2026", whatever the browser locale (the UI is English).

### Share on LinkedIn

- Opens LinkedIn's post editor in a new tab with the text written:
  "I finished all seven lessons of AutoMotion, a free playground for finite automata: DFAs, NFAs,
  ε-moves, converting and minimizing. 🎓" followed by the certificate link. The pre-filled text uses
  `https://www.linkedin.com/feed/?shareActive=true&text=…`, which LinkedIn doesn't document; if it
  stops working, fall back to the official `https://www.linkedin.com/sharing/share-offsite/?url=…`
  (link only, no text).
- Always the LinkedIn URL, never the system share menu (decided after the builder check: lessons
  need a mouse and keyboard, so certificates are earned on computers, where `navigator.canShare`
  would open the OS share menu instead of LinkedIn). No PNG of the certificate is made.
- **The certificate link:** `https://tomerti.github.io/automotion/certificate/#n=<name>&d=<YYYY-MM-DD>`
  (URL-encoded). The hash never reaches a server or GoatCounter. Checked on 2026-11-29: an
  AutoMotion `#a=…` share link clicked from a LinkedIn message kept its hash. Once the page is live,
  check a real post too (its preview card as well as its text link). If a post drops the hash, the
  fallback is `?n=…&d=…` with GoatCounter skipped on that page, and a README caveat; that's a new
  decision for Tomer, not the builder's.

### The certificate page (`/automotion/certificate/`)

- A second page of the static site with its own `<head>`: `og:image` the link preview
  (`certificate-og.png`, 1200 × 630), `og:title` "I finished every AutoMotion lesson", a matching
  description and `twitter:card` `summary_large_image`.
- It renders the certificate from the hash (the same component as the popup, so they never differ)
  and an **Open AutoMotion** button to the app. A missing or invalid hash (bad date, empty or
  over-long name) shows the preview's layout instead: "Finish all seven AutoMotion lessons to earn
  one" with Open AutoMotion.
- The page loads no lessons or editor code.
- It works on phones (most clicks come from the LinkedIn app): the certificate scales down to the
  screen's width with a 16 px gutter and no sideways scroll.

### Analytics

Two new fixed events in `AnalyticsEvent`: `certificate` (the certificate popup opens) and
`certificate-share` (Share on LinkedIn is pressed). Never the name.

## Constraints

- One certificate component, used by the popup and the page, so they never differ. It is shown in
  the page, not exported, so a Hebrew name simply falls back to a system Hebrew face (Geist has none).
- The link preview PNG is rendered like `public/og.png`: an HTML source in `docs/brand/og/` and a
  `render.mjs` run, committed to `public/`.
- Vite builds two pages (`index.html` and `certificate/index.html`); `preloadFonts` must keep
  working for both.
- Existing contracts: `data-testid`s and accessible names on everything interactive; every modal
  through `useModalDialog`; hover styles in `@media (hover: hover)`; colors from theme tokens with
  plain fallbacks.

## Left to the builder

- Component and file names, and how the popup variant is wired into `FinishedCard`.
- Exact spacing, the seal's size in the popup, and the name's shrink-to-fit rule.
- How the page is bootstrapped (React or plain DOM), as long as it shares the certificate component.
- Tests: unit (storage, link encode/decode and validation, the "completes the set" rule), component
  (popup states, disabled Share), e2e (finishing the last lesson shows the certificate; Share opens
  the LinkedIn URL with the link; the page renders a certificate from a hash and the fallback without
  one).
- Docs: README (*Learn by doing* and *Good to know*), CLAUDE.md, PROGRESS.md.
