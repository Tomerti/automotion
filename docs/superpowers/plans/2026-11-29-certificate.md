# All-lessons certificate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finishing the last of the seven lessons shows a certificate with the user's name and date, which one button shares as a LinkedIn post linking to a static certificate page.

**Architecture:** A pure data module (`ui/certificate/certificate.ts`: storage, link encode/parse, dates, share URL) and one SVG component (`Certificate.tsx`) are shared by a popup in the app (`CertificateDialog.tsx`, opened by the tutorial store) and a second Vite page (`certificate/index.html` → `src/certificatePage.tsx`) that renders the certificate from the URL hash. The page's `og:image` is a static 1200 × 630 PNG rendered from `docs/brand/og/`.

**Tech Stack:** TypeScript (strict, `noUncheckedIndexedAccess`), React 19, Zustand, Vite (multi-page), Vitest + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-29-certificate-design.md` (looks: `docs/superpowers/specs/2026-11-29-certificate/certificate.png` and `link-preview.png`).

## Global Constraints

- Copy, verbatim: popup title "All lessons complete!" (earned) / "Your certificate" (reopened); line "You finished all seven. Here's your certificate." (earned only); label "Name on the certificate"; note "Your name stays in your browser."; buttons "Share on LinkedIn", "Back to building", "View your certificate", "Open AutoMotion"; Share tooltip when disabled "Type your name first"; teaser "Finish all seven lessons to earn a certificate."; certificate text "AutoMotion certifies that", "has finished all seven lessons on finite automata"; empty-name placeholder "Your name"; page fallback "Finish all seven AutoMotion lessons to earn one".
- Share text, verbatim: `I finished all seven lessons of AutoMotion, a free playground for finite automata: DFAs, NFAs, ε-moves, converting and minimizing. 🎓`
- Certificate link: `https://tomerti.github.io/automotion/certificate/#n=<encodeURIComponent(name)>&d=<YYYY-MM-DD>`. Share URL: `https://www.linkedin.com/feed/?shareActive=true&text=<encodeURIComponent(text + ' ' + link)>`.
- Storage key `automotion:certificate` holding `{ name: string, date: string }`; best effort (every access in try/catch, like `lessonsDone.ts`).
- Name: trimmed, inner whitespace runs collapsed to one space, at most 40 code points.
- Date: local calendar day as `YYYY-MM-DD`; shown in English as `29 November 2026` regardless of locale.
- The certificate is always light (wrap it in `.av-theme-light`, which redeclares the light tokens); colours through `var(--av-…, #fallback)`.
- Analytics: new `AnalyticsEvent` members `'certificate'` and `'certificate-share'` only; never the name.
- No system share menu, no PNG of the certificate (spec: decided after the builder check).
- Every modal through `useModalDialog`; interactive elements keep stable `data-testid`s; hover styles in `@media (hover: hover)`.
- The page at `/automotion/certificate/` must not import lessons, the store or the editor.

## Review Focus

- A Hebrew (right-to-left) or mixed-script name renders in the right order on the certificate and round-trips through the link (Task 1 and Task 2 tests).
- Names with `&`, `#`, `=`, `%`, `+` or emoji survive `certificateUrl` → `parseCertificateHash` unchanged (Task 1 test).
- localStorage that throws: the popup still opens, Share still works, the date falls back to today (Task 1 and Task 3 tests).
- A whitespace-only name counts as empty: Share stays disabled, nothing is saved as a name (Task 3 test).
- The longest name (40 × "W") stays inside the certificate's inner border, and the page has no sideways scroll at 320 px (Task 5 e2e).

---

### Task 1: Certificate data

**Files:**
- Create: `src/ui/certificate/certificate.ts`, `src/ui/certificate/certificate.test.ts`
- Modify: `src/ui/tutorial/lessonsDone.ts` (+ `lessonsDone.test.ts`), `src/analytics.ts`

**Interfaces:**
- Produces (in `certificate.ts`, which imports nothing from `tutorial/` or `store/`):
  - `CERTIFICATE_KEY = 'automotion:certificate'`, `MAX_NAME_LENGTH = 40`, `CERTIFICATE_BASE = 'https://tomerti.github.io/automotion/certificate/'`, `SHARE_TEXT` (the verbatim share text).
  - `interface CertificateRecord { name: string; date: string }`
  - `cleanName(raw: string): string`
  - `todayIso(now?: Date): string` (local day)
  - `formatCertificateDate(iso: string): string` (fixed English month names, no `Intl`)
  - `loadCertificate(): CertificateRecord` (missing/corrupt → `{ name: '', date: '' }`)
  - `saveCertificateName(name: string): void` (stores `cleanName(name)`)
  - `ensureCertificateDate(today?: string): string` (keeps a stored date, else stores and returns `today ?? todayIso()`; returns `today` even when storage throws)
  - `certificateUrl(name: string, date: string): string`
  - `parseCertificateHash(hash: string): CertificateRecord | null`
  - `linkedInShareUrl(link: string): string`
- Produces (in `lessonsDone.ts`): `allLessonsFinished(done?: readonly LessonId[]): boolean` (default `finishedLessons()`).
- Produces (in `analytics.ts`): `AnalyticsEvent` gains `'certificate' | 'certificate-share'`.

- [ ] **Step 1: Write the failing tests** in `certificate.test.ts` and `lessonsDone.test.ts`:

```ts
it('cleans a name', () => {
  expect(cleanName('  Dana   Cohen ')).toBe('Dana Cohen');
  expect(cleanName('   ')).toBe('');
  expect([...cleanName('🎓'.repeat(50))]).toHaveLength(40); // code points, not UTF-16 units
});
it('formats dates in English whatever the locale', () => {
  expect(formatCertificateDate('2026-11-29')).toBe('29 November 2026');
  expect(formatCertificateDate('2027-01-03')).toBe('3 January 2027');
});
it('uses the local day', () => {
  expect(todayIso(new Date(2026, 10, 29, 23, 59))).toBe('2026-11-29');
});
it.each(['Dana Cohen', 'דנה כהן', 'A&B #1 = 100% + 🎓', 'Zoë'])('round-trips %s through the link', (name) => {
  const url = certificateUrl(name, '2026-11-29');
  expect(url.startsWith('https://tomerti.github.io/automotion/certificate/#n=')).toBe(true);
  expect(parseCertificateHash(new URL(url).hash)).toEqual({ name, date: '2026-11-29' });
});
it.each(['', '#', '#n=&d=2026-11-29', '#n=Dana', '#n=Dana&d=2026-02-30', '#n=Dana&d=29-11-2026',
  `#n=${'a'.repeat(41)}&d=2026-11-29`, '#n=%E0%A4%A&d=2026-11-29'])('rejects %s', (hash) => {
  expect(parseCertificateHash(hash)).toBeNull();
});
it('builds the LinkedIn URL with the text and the link', () => {
  const url = new URL(linkedInShareUrl('https://x.test/c#n=A&d=2026-11-29'));
  expect(url.origin + url.pathname).toBe('https://www.linkedin.com/feed/');
  expect(url.searchParams.get('shareActive')).toBe('true');
  expect(url.searchParams.get('text')).toBe(`${SHARE_TEXT} https://x.test/c#n=A&d=2026-11-29`);
});
it('keeps the first date and survives blocked storage', () => {
  expect(ensureCertificateDate('2026-11-29')).toBe('2026-11-29');
  expect(ensureCertificateDate('2026-12-01')).toBe('2026-11-29');
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  expect(ensureCertificateDate('2026-12-01')).toBe('2026-12-01');
  expect(loadCertificate()).toEqual({ name: '', date: '' });
  expect(() => saveCertificateName('Dana')).not.toThrow();
});
it('saves the cleaned name', () => {
  saveCertificateName('  Dana  Cohen ');
  expect(loadCertificate().name).toBe('Dana Cohen');
});
// lessonsDone.test.ts
it('is complete only with every lesson', () => {
  expect(allLessonsFinished(LESSON_IDS.slice(0, -1))).toBe(false);
  expect(allLessonsFinished([...LESSON_IDS])).toBe(true);
});
it('has seven lessons, as the certificate says', () => {
  expect(LESSON_IDS).toHaveLength(7);
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/ui/certificate/certificate.test.ts src/ui/tutorial/lessonsDone.test.ts`
Expected: FAIL (module / exports not found)

- [ ] **Step 3: Implement** the Interfaces above. `parseCertificateHash` reads `n` and `d` with `URLSearchParams` on the hash minus `#`, returns `null` for a malformed escape, an empty or over-long cleaned name, a name that differs from its cleaned form, or a date that isn't a real `YYYY-MM-DD` day (check by round-tripping through `new Date(y, m - 1, d)`). Add the two members to `AnalyticsEvent`.

- [ ] **Step 4: Run them and see them pass**

Run: `npx vitest run src/ui/certificate/certificate.test.ts src/ui/tutorial/lessonsDone.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/ui/certificate src/ui/tutorial/lessonsDone.ts src/ui/tutorial/lessonsDone.test.ts src/analytics.ts
git commit -m "feat(certificate): name, date, link and share URL"
```

### Task 2: The certificate drawing

**Files:**
- Create: `src/ui/certificate/Certificate.tsx`, `src/ui/certificate/certificate.css`, `src/ui/certificate/Certificate.test.tsx`

**Interfaces:**
- Consumes: `formatCertificateDate` (Task 1).
- Produces: `Certificate({ name, date }: { name: string; date: string }): React.JSX.Element`. One `<svg data-testid="certificate" viewBox="0 0 1040 544" role="img" aria-label="Certificate: <name or 'Your name'> finished all seven AutoMotion lessons">` wrapped in `<div className="av-theme-light av-certificate">`, width 100% of its container. Inside: `data-testid="certificate-name"` on the name, `data-testid="certificate-date"` on the date.

- [ ] **Step 1: Write the failing tests**

```tsx
it('shows the name, the date and the fixed text', () => {
  render(<Certificate name="Dana Cohen" date="2026-11-29" />);
  expect(screen.getByTestId('certificate-name')).toHaveTextContent('Dana Cohen');
  expect(screen.getByTestId('certificate-date')).toHaveTextContent('29 November 2026');
  const svg = screen.getByTestId('certificate');
  expect(svg).toHaveTextContent('AutoMotion certifies that');
  expect(svg).toHaveTextContent('has finished all seven lessons on finite automata');
  expect(svg.closest('.av-theme-light')).not.toBeNull();
});
it('shows a muted placeholder without a name', () => {
  render(<Certificate name="" date="2026-11-29" />);
  expect(screen.getByTestId('certificate-name')).toHaveTextContent('Your name');
  expect(screen.getByTestId('certificate-name')).toHaveAttribute('data-placeholder', 'true');
});
it('keeps a Hebrew name in order', () => {
  render(<Certificate name="דנה כהן" date="2026-11-29" />);
  expect(screen.getByTestId('certificate-name')).toHaveTextContent('דנה כהן');
  expect(screen.getByTestId('certificate-name')).toHaveAttribute('direction', 'rtl');
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/ui/certificate/Certificate.test.tsx` — Expected: FAIL

- [ ] **Step 3: Implement** to match `certificate.png` (spec, *Look*): double border, four corner accepting states, the rosette seal with ribbons and the ring text `accepted · 7 of 7 lessons ·` (a `textPath`, ids made unique with `useId`), "AutoMotion certifies that", the name (Geist 700) on one taken transition (start arrow → orange start state → orange arrow over the `#f7670733` band → green accepting state), the closing line and the date; content vertically balanced. Name direction: `direction="rtl"` when its first strong character is Hebrew/Arabic (`/^[^A-Za-z֐-ࣿ]*[֐-ࣿ]/`), else `ltr`. Shrink-to-fit: after layout, if `getComputedTextLength()` (guard: absent in jsdom) exceeds 760 user units, lower the font size proportionally.

- [ ] **Step 4: Run them and see them pass** — same command, Expected: PASS

- [ ] **Step 5: Commit** — `git commit -m "feat(certificate): the certificate drawing"`

### Task 3: The certificate popup

**Files:**
- Create: `src/ui/certificate/CertificateDialog.tsx`, `src/ui/certificate/CertificateDialog.test.tsx`

**Interfaces:**
- Consumes: Task 1 (`loadCertificate`, `saveCertificateName`, `ensureCertificateDate`, `cleanName`, `certificateUrl`, `linkedInShareUrl`, `MAX_NAME_LENGTH`), `track`, `Certificate` (Task 2), `useModalDialog`.
- Produces: `CertificateDialog({ mode, onClose }: { mode: 'earned' | 'view'; onClose: () => void }): React.JSX.Element`. Dialog `aria-label` = its title; name input `data-testid="certificate-name-input"`, `maxLength={MAX_NAME_LENGTH}`; Share `data-testid="certificate-share"`. `'earned'` shows confetti (reuse `FinishedCard`'s `CONFETTI` markup by moving it to an exported `Confetti` component in `FinishedCard.tsx`).

- [ ] **Step 1: Write the failing tests**

```tsx
it('earned: title, line, confetti, and the name fills the certificate', async () => {
  render(<CertificateDialog mode="earned" onClose={() => {}} />);
  const dialog = screen.getByRole('dialog', { name: 'All lessons complete!' });
  expect(dialog).toHaveTextContent("You finished all seven. Here's your certificate.");
  await userEvent.type(screen.getByTestId('certificate-name-input'), 'Dana Cohen');
  expect(screen.getByTestId('certificate-name')).toHaveTextContent('Dana Cohen');
  expect(loadCertificate().name).toBe('Dana Cohen');
});
it('view: its own title, no line', () => {
  render(<CertificateDialog mode="view" onClose={() => {}} />);
  expect(screen.getByRole('dialog', { name: 'Your certificate' })).not.toHaveTextContent('You finished all seven');
});
it('Share is disabled until a real name is typed', async () => {
  render(<CertificateDialog mode="earned" onClose={() => {}} />);
  const share = screen.getByTestId('certificate-share');
  expect(share).toBeDisabled();
  expect(share).toHaveAttribute('title', 'Type your name first');
  await userEvent.type(screen.getByTestId('certificate-name-input'), '   ');
  expect(share).toBeDisabled();
  expect(loadCertificate().name).toBe('');
});
it('Share opens LinkedIn with the link and counts it', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  const events = recordEvents();
  localStorage.setItem('automotion:certificate', JSON.stringify({ name: 'Dana', date: '2026-11-29' }));
  render(<CertificateDialog mode="view" onClose={() => {}} />);
  await userEvent.click(screen.getByTestId('certificate-share'));
  const url = new URL(open.mock.calls[0]![0] as string);
  expect(url.searchParams.get('text')).toContain('https://tomerti.github.io/automotion/certificate/#n=Dana&d=2026-11-29');
  expect(events).toEqual(['certificate', 'certificate-share']);
});
it('a click or tap outside leaves it open; Escape and Back to building close it', async () => {
  const onClose = vi.fn();
  render(<CertificateDialog mode="earned" onClose={onClose} />);
  const backdrop = screen.getByTestId('modal-backdrop');
  await userEvent.pointer({ keys: '[MouseLeft]', target: backdrop });
  await userEvent.pointer({ keys: '[TouchA]', target: backdrop });
  expect(onClose).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Back to building' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});
it('opens with blocked storage, dated today', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  render(<CertificateDialog mode="earned" onClose={() => {}} />);
  expect(screen.getByTestId('certificate-date')).toHaveTextContent(formatCertificateDate(todayIso()));
});
```

(`recordEvents()` from `src/test/goatcounter.ts` returns the array it fills.)

- [ ] **Step 2: Run them and see them fail** — `npx vitest run src/ui/certificate/CertificateDialog.test.tsx`, Expected: FAIL

- [ ] **Step 3: Implement.** On mount: `date = ensureCertificateDate()`, initial name from `loadCertificate()`, `track('certificate')`. Typing updates the shown name (raw, so the caret behaves) and calls `saveCertificateName`. Share: `window.open(linkedInShareUrl(certificateUrl(cleanName(name), date)), '_blank', 'noopener')`, then `track('certificate-share')`. Layout per the spec's popup mockup (title + close, line, certificate, label, input, note, actions with Share as `av-go`). No `onPointerDown` on the backdrop (see `RegexDialog.tsx` since PR #102).

- [ ] **Step 4: Run them and see them pass** — same command, plus `npx vitest run src/ui/tutorial` (Confetti move), Expected: PASS

- [ ] **Step 5: Commit** — `git commit -m "feat(certificate): the certificate popup"`

### Task 4: Wiring it into the lessons

**Files:**
- Modify: `src/ui/tutorial/tutorialStore.ts` (`finishLesson`, state), `src/ui/shell/App.tsx`, `src/ui/shell/ControlsDialog.tsx`, `src/ui/tutorial/FinishedCard.tsx`, `src/ui/tutorial/tutorial.css` or `App.css`
- Test: `src/ui/tutorial/tutorialStore.test.ts`, `src/ui/tutorial/TutorialCard.test.tsx`, `src/ui/shell/ControlsDialog.test.tsx`

**Interfaces:**
- Consumes: `allLessonsFinished` (Task 1), `ensureCertificateDate` (Task 1), `CertificateDialog` (Task 3).
- Produces: tutorial store state `certificate: 'earned' | 'view' | null` (initial `null`), `openCertificate(): void` (sets `'view'`), `closeCertificate(): void`. `finishLesson`: `const wasComplete = allLessonsFinished()` before `markLessonFinished`; if it is complete afterwards and wasn't before, call `ensureCertificateDate()` and set `{ certificate: 'earned', celebrating: null }` instead of `celebrating: lesson` (fanfare still plays).

- [ ] **Step 1: Write the failing tests**

```ts
// tutorialStore.test.ts
it('the finish that completes the set opens the certificate, not the lesson popup', () => {
  for (const id of LESSON_IDS) if (id !== 'share') markLessonFinished(id);
  startLesson('share');
  finishLesson();
  expect(tutorialStore.getState()).toMatchObject({ certificate: 'earned', celebrating: null });
  expect(loadCertificate().date).toBe(todayIso());
});
it('going over a lesson again afterwards shows the ordinary popup', () => {
  for (const id of LESSON_IDS) markLessonFinished(id);
  startLesson('nfa');
  finishLesson();
  expect(tutorialStore.getState().certificate).toBeNull();
  expect(tutorialStore.getState().celebrating?.id).toBe('nfa');
});
// TutorialCard.test.tsx (FinishedCard)
it('the tutorial popup teases the certificate until every lesson is done', () => {
  render(<FinishedCard lesson={BASICS} onClose={() => {}} />);
  expect(screen.getByTestId('certificate-teaser')).toHaveTextContent('Finish all seven lessons to earn a certificate.');
});
it('a lesson popup has no teaser', () => {
  render(<FinishedCard lesson={TEST_LESSON} onClose={() => {}} />);
  expect(screen.queryByTestId('certificate-teaser')).toBeNull();
});
// ControlsDialog.test.tsx
it('offers View your certificate once every lesson is finished, and opens it', async () => {
  for (const id of LESSON_IDS) markLessonFinished(id);
  const onClose = vi.fn();
  render(<ControlsDialog onClose={onClose} onStartLesson={() => {}} openOnLessons />);
  await userEvent.click(screen.getByTestId('view-certificate'));
  expect(onClose).toHaveBeenCalled();
  expect(tutorialStore.getState().certificate).toBe('view');
});
it('has no certificate button before that', () => {
  render(<ControlsDialog onClose={() => {}} onStartLesson={() => {}} openOnLessons />);
  expect(screen.queryByTestId('view-certificate')).toBeNull();
});
```

- [ ] **Step 2: Run them and see them fail** — `npx vitest run src/ui/tutorial src/ui/shell/ControlsDialog.test.tsx`, Expected: FAIL

- [ ] **Step 3: Implement.** Store state and `finishLesson` as in Interfaces. `App.tsx` renders `<CertificateDialog mode={certificate} onClose={closeCertificate} />` when `certificate` is set (selector returns the string: stable). `ControlsDialog`: under the lesson list, when `allLessonsFinished(done)`, a button "View your certificate" (`data-testid="view-certificate"`) that calls `onClose()` then `openCertificate()`. `FinishedCard`: for the tutorial, a `<p data-testid="certificate-teaser">` under the joke while `!allLessonsFinished()`.

- [ ] **Step 4: Run them and see them pass** — same command, then `npm test`, Expected: PASS

- [ ] **Step 5: Commit** — `git commit -m "feat(certificate): earned with the last lesson, reopened from the Lessons tab"`

### Task 5: The certificate page, its link preview, e2e and docs

**Files:**
- Create: `certificate/index.html`, `src/certificatePage.tsx`, `src/ui/certificate/CertificatePage.tsx` (+ `CertificatePage.test.tsx`), `docs/brand/og/certificate-og.html`, `public/certificate-og.png` (rendered), `e2e/certificate.spec.ts`
- Modify: `vite.config.ts`, `docs/brand/og/render.mjs`, `e2e/lessons.spec.ts`, `README.md`, `CLAUDE.md`, `PROGRESS.md`

**Interfaces:**
- Consumes: `parseCertificateHash`, `Certificate`, `startAnalytics`.
- Produces: `CertificatePage({ hash }: { hash: string }): React.JSX.Element` (`data-testid="certificate-page"`; fallback has `data-testid="certificate-fallback"`); "Open AutoMotion" is a link (`href="../"`) styled `av-go`.

- [ ] **Step 1: Write the failing tests**

```tsx
// CertificatePage.test.tsx
it('renders the certificate from the hash', () => {
  render(<CertificatePage hash="#n=Dana%20Cohen&d=2026-11-29" />);
  expect(screen.getByTestId('certificate-name')).toHaveTextContent('Dana Cohen');
  expect(screen.getByRole('link', { name: 'Open AutoMotion' })).toHaveAttribute('href', '../');
});
it('falls back without a valid certificate', () => {
  render(<CertificatePage hash="#n=&d=nope" />);
  expect(screen.getByTestId('certificate-fallback')).toHaveTextContent('Finish all seven AutoMotion lessons to earn one');
  expect(screen.queryByTestId('certificate')).toBeNull();
});
```

```ts
// e2e/certificate.spec.ts
test('the page shows a certificate from its link, and fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./certificate/#n=' + encodeURIComponent('W'.repeat(40)) + '&d=2026-11-29');
  const name = await page.getByTestId('certificate-name').boundingBox();
  const cert = await page.getByTestId('certificate').boundingBox();
  // inside the inner border: 15/1040 of the width in from each side
  expect(name!.x).toBeGreaterThan(cert!.x + cert!.width * (15 / 1040));
  expect(name!.x + name!.width).toBeLessThan(cert!.x + cert!.width * (1 - 15 / 1040));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
test('the page has its own link preview', async ({ page }) => {
  await page.goto('./certificate/');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://tomerti.github.io/automotion/certificate-og.png');
  await expect(page.getByTestId('certificate-fallback')).toBeVisible();
});
// e2e/lessons.spec.ts: extract the Share lesson walk into walkShareLesson(page), reuse it in the
// existing test, and add:
test('finishing the last lesson earns the certificate, and Share opens LinkedIn', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('automotion:lessons-done',
      JSON.stringify(['basics', 'arrange', 'nfa', 'epsilon', 'convert', 'minimize']));
  });
  await openApp(page, { clear: false });
  await walkShareLesson(page);            // ends by pressing the card's Finish
  const popup = page.getByRole('dialog', { name: 'All lessons complete!' });
  await popup.getByTestId('certificate-name-input').fill('Dana Cohen');
  const linkedIn = page.waitForEvent('popup');
  await popup.getByTestId('certificate-share').click();
  const url = new URL((await linkedIn).url());   // or stub window.open if LinkedIn redirects
  expect(url.searchParams.get('text')).toContain('/automotion/certificate/#n=Dana%20Cohen&d=');
});
```


- [ ] **Step 2: Run them and see them fail** — `npx vitest run src/ui/certificate/CertificatePage.test.tsx` and `npx playwright test e2e/certificate.spec.ts e2e/lessons.spec.ts`, Expected: FAIL

- [ ] **Step 3: Implement.**
  - `certificate/index.html`: same `<head>` basics as `index.html` (charset, viewport, favicon, `color-scheme`), title "AutoMotion certificate", `description` and `og:description` "Seven lessons on finite automata, from the first DFA to minimizing one.", `og:title` "I finished every AutoMotion lesson", `og:url` `https://tomerti.github.io/automotion/certificate/`, `og:image` `https://tomerti.github.io/automotion/certificate-og.png` (1200 × 630, alt "An AutoMotion certificate seal: I finished every AutoMotion lesson"), `twitter:card` `summary_large_image`; body `<div id="root">` and `<script type="module" src="/src/certificatePage.tsx">`.
  - `src/certificatePage.tsx`: imports `./ui/fonts`, `./ui/theme.css`, sets `data-theme` the way `main.tsx` does, calls `startAnalytics()`, renders `<CertificatePage hash={location.hash} />`. Centred column with a 16 px gutter; the certificate at `min(720px, 100%)`.
  - `vite.config.ts`: `build.rollupOptions.input = { main: 'index.html', certificate: 'certificate/index.html' }` (resolved paths); check `preloadFonts` still finds 6 font files and injects them into both pages.
  - `docs/brand/og/certificate-og.html`: the 1200 × 630 preview per `link-preview.png`; `render.mjs` renders both `og.html → public/og.png` and `certificate-og.html → public/certificate-og.png`. Run `node docs/brand/og/render.mjs` and commit the PNG.
  - Docs: README *Learn by doing* (a certificate after all seven lessons, shared to LinkedIn) and *Good to know* (the name stays in the browser except in a link the user shares); CLAUDE.md (`ui/certificate/`, the second page, `certificate-og.png` rendering); PROGRESS.md Done entry plus a Next item "Check a real LinkedIn post keeps the certificate link's `#` (text link and preview card)".

- [ ] **Step 4: Run everything** — `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build && npm run e2e`, Expected: all pass; `dist/certificate/index.html` exists.

- [ ] **Step 5: Commit** — `git commit -m "feat(certificate): the certificate page and its LinkedIn preview"`
