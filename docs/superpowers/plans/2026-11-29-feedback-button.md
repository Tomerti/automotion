# Feedback Button and Repo Link Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Send feedback menu in the top bar (Report a bug through a small dialog that can attach a share link to the automaton on screen; Suggest an idea straight to GitHub), a Report this bug button on the crash screen, GitHub issue templates, and the GitHub icon pointing at the repo.

**Architecture:** A pure module `ui/shell/feedback.ts` builds GitHub new-issue URLs from the issue-form field ids (a contract with `.github/ISSUE_TEMPLATE/*.yml`). `FeedbackMenu` (a `ThemeMenu`-style popover) and `BugReportDialog` (a `useModalDialog` modal opened through a tiny zustand store, mounted once in `App`) use it, and so does `ErrorBoundary`. The app version reaches the code through a Vite `define`.

**Tech Stack:** TypeScript strict, React 19, Zustand, Vite, Vitest + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-29-feedback-button-design.md`

## Global Constraints

- Repo URL: `https://github.com/Tomerti/automotion`; new issues: `https://github.com/Tomerti/automotion/issues/new?template=<bug|idea>.yml&<field>=<value>…`
- Max new-issue URL length with the link in it: 8,000 characters (`MAX_ISSUE_URL = 8000`).
- Copy, exactly: menu button `aria-label`/`title` "Send feedback"; menu items "Report a bug", "Suggest an idea"; dialog title "Report a bug"; body "You’ll describe it on GitHub (you need an account)."; box "Include a link to “<name>” so the bug can be seen"; buttons "Cancel", "Continue to GitHub"; crash button "Report this bug"; GitHub link `aria-label`/`title` "AutoMotion on GitHub".
- Fallback field text: "Too long for the address bar: paste the link AutoMotion copied (or use Share link)."; toasts "Link copied: paste it into the report" and (error) "Could not copy the link: use Share link".
- Every GitHub page opens with `window.open(url, '_blank', 'noopener')` (as `CertificateDialog` does), synchronously inside the click.
- Nothing about the automaton is sent unless the box is ticked and Continue pressed. No GoatCounter event.
- Interactive elements keep accessible names; hover styles only inside `@media (hover: hover)`; dialogs go through `useModalDialog`.
- Run `npm run format` before each commit (CI runs `format:check`).

## Review Focus

1. **Safari/iOS popup blocking:** `window.open` after an `await` is blocked. The share link is built when the dialog opens; Continue never awaits before `window.open`. (Task 2 test: Continue is disabled until the link is ready, then one click calls `window.open` with no further waiting.)
2. **Names and links with URL-special or non-Latin characters** (`a&b #1 “x”`, Hebrew `זוגי`): fields must round-trip through `URLSearchParams`. (Task 1 test.)
3. **A huge automaton:** the URL would pass 8,000 chars. Fallback note, clipboard copy and toast. (Task 2 test.)
4. **A read-only lesson automaton, or a trace open:** the dialog must still work, since sharing never edits. (Task 2 test with `readOnly` set and a trace open.)
5. **A 320 px phone with a long automaton name:** the fourth icon must not push the tool group onto its own row. (Task 5 e2e.)

---

### Task 1: Issue URLs, version, and issue templates

**Files:**
- Create: `src/ui/shell/feedback.ts`, `src/ui/shell/feedback.test.ts`, `src/env.d.ts`
- Create: `.github/ISSUE_TEMPLATE/bug.yml`, `.github/ISSUE_TEMPLATE/idea.yml`, `.github/ISSUE_TEMPLATE/config.yml`
- Modify: `vite.config.ts` (add `define`)

**Interfaces:**
- Produces (from `feedback.ts`):
  - `REPO_URL = 'https://github.com/Tomerti/automotion'`
  - `MAX_ISSUE_URL = 8000`
  - `TOO_LONG_NOTE: string` (the fallback field text above)
  - `issueUrl(template: 'bug' | 'idea', fields: Record<string, string>): string`: `version` and `browser` are added automatically (`__APP_VERSION__`, `navigator.userAgent`); caller fields come after them; empty values are left out.
  - `bugReportUrl(automaton?: string): string`: `issueUrl('bug', automaton ? { automaton } : {})`
  - `ideaUrl(): string`
  - `fitsInIssueUrl(url: string): boolean`: `url.length <= MAX_ISSUE_URL`
- Produces: global `__APP_VERSION__: string` (declared in `src/env.d.ts`, defined in `vite.config.ts` from `package.json`'s `version`; Vitest shares the config, so tests see it too).

- [ ] **Step 1: Write the failing tests** in `feedback.test.ts`:

```ts
import bugYml from '../../../.github/ISSUE_TEMPLATE/bug.yml?raw';
import ideaYml from '../../../.github/ISSUE_TEMPLATE/idea.yml?raw';
import pkg from '../../../package.json';

const params = (url: string) => new URL(url).searchParams;

it('a bug report opens the bug template with version and browser', () => {
  const url = bugReportUrl();
  expect(url.startsWith('https://github.com/Tomerti/automotion/issues/new?')).toBe(true);
  expect(params(url).get('template')).toBe('bug.yml');
  expect(params(url).get('version')).toBe(pkg.version);
  expect(params(url).get('browser')).toBe(navigator.userAgent);
  expect(params(url).has('automaton')).toBe(false);
});
it('an idea opens the idea template', () => {
  expect(params(ideaUrl()).get('template')).toBe('idea.yml');
});
it('fields survive URL-special and non-Latin characters', () => {
  const link = 'https://tomerti.github.io/automotion/#a=x_y-Z&b=1 “x” זוגי';
  expect(params(bugReportUrl(link)).get('automaton')).toBe(link);
});
it('the 8,000-character limit', () => {
  expect(fitsInIssueUrl('x'.repeat(8000))).toBe(true);
  expect(fitsInIssueUrl('x'.repeat(8001))).toBe(false);
});
it.each([
  ['bug', bugYml, ['what', 'expected', 'steps', 'automaton', 'version', 'browser']],
  ['idea', ideaYml, ['idea', 'why', 'version', 'browser']],
])('the %s template has every field the app fills in', (_, yml, ids) => {
  for (const id of ids) expect(yml).toMatch(new RegExp(`^\\s+id: ${id}$`, 'm'));
});
```

(If importing `package.json` needs `resolveJsonModule`, compare against `__APP_VERSION__` matching `/^\d+\.\d+\.\d+$/` instead.)

- [ ] **Step 2: Run them and check they fail.** Run `npx vitest run src/ui/shell/feedback.test.ts`. Expected: FAIL (module and templates missing).

- [ ] **Step 3: Implement.**
  - `vite.config.ts`: `define: { __APP_VERSION__: JSON.stringify(<package.json version>) }`, reading it with `readFileSync` + `JSON.parse`. `src/env.d.ts`: `declare const __APP_VERSION__: string;`.
  - `feedback.ts` as in Interfaces, with `URLSearchParams` for the query.
  - Issue forms (GitHub issue-form YAML, `name`, `description`, `title` prefix `[Bug]: ` / `[Idea]: `, `labels: [bug]` / `[enhancement]`, both labels exist on the repo). `bug.yml`: `what` (textarea, required, "What happened?"), `expected` (textarea, "What did you expect?"), `steps` (textarea, "Steps to reproduce"), `automaton` (input, "Link to the automaton"), `version` (input, "AutoMotion version"), `browser` (input, "Browser"). `idea.yml`: `idea` (textarea, required, "Your idea"), `why` (textarea, "What would it help with?"), `version`, `browser`. `config.yml`: `blank_issues_enabled: true`.

- [ ] **Step 4: Run the tests and check they pass**, plus `npm run typecheck` and `npm run lint`. Expected: PASS, no errors.

- [ ] **Step 5: Commit.** `git add` the files above, then `git commit -m "feat: GitHub issue templates and the URLs that prefill them"`.

---

### Task 2: Report a bug dialog

**Files:**
- Create: `src/ui/shell/bugReportStore.ts`, `src/ui/shell/BugReportDialog.tsx`, `src/ui/shell/BugReportDialog.test.tsx`
- Modify: `src/ui/shell/App.tsx` (mount `<BugReportDialog />` next to `<RegexDialog />`), `src/ui/shell/App.css` (dialog styles, reusing `av-modal` / `av-confirm`)

**Interfaces:**
- Consumes: `bugReportUrl`, `fitsInIssueUrl`, `TOO_LONG_NOTE` (Task 1); `shareUrl` (`persistence/shareLink.ts`); `toast` (`toastStore.ts`); `useModalDialog`.
- Produces: `openBugReport(): void`, `closeBugReport(): void`, `useBugReport` (zustand, `{ open: boolean }`, shaped like `regexDialogStore.ts`); `BugReportDialog(): JSX.Element | null`.

Behavior: the dialog reads the active automaton once at mount. The box shows only if it exists with ≥ 1 state; it starts ticked. A `useEffect` builds `shareUrl(a, location.origin + location.pathname)` into state (`'pending' | string | 'failed'`); `'failed'` hides the box. Continue is disabled while ticked and `'pending'`. On Continue: if ticked, `url = bugReportUrl(link)`; if that doesn't fit, start `navigator.clipboard.writeText(link)` (toast on resolve or reject), `url = bugReportUrl(TOO_LONG_NOTE)`; then `window.open(url, '_blank', 'noopener')` and `closeBugReport()`, all before any `await`. Cancel, Escape and a backdrop press close it. `role="dialog"`, `aria-modal`, labelled by the title; buttons carry `data-focus-stop`.

- [ ] **Step 1: Write the failing tests** in `BugReportDialog.test.tsx`. Stub `window.open` with `vi.spyOn(window, 'open').mockReturnValue(null)`, set state with `resetAppStore({ automata: [parity], activeId: parity.id })`, call `openBugReport()` and render `<BugReportDialog />`:
  - `it('names the automaton and starts ticked')`: checkbox named `Include a link to “Parity” so the bug can be seen` is checked.
  - `it('Continue opens the bug template with the link')`: wait until Continue is enabled, click it, then (no further waiting) `open` was called once with a URL whose `automaton` param starts with `location.origin + location.pathname + '#a='` and decodes (`decodeShare`) to an automaton with Parity's states, with `'_blank', 'noopener'`. The dialog is gone.
  - `it('Continue is disabled until the link is ready')`: `vi.spyOn(shareLink, 'shareUrl')` (`import * as shareLink`, as `ErrorBoundary.test.tsx` spies on `download`) returning a promise the test resolves. Continue is disabled while pending; after resolving it is enabled.
  - `it('no box when the link cannot be built')`: the same spy rejects → no checkbox, Continue enabled and opens the plain bug URL.
  - `it('unticked, the link is left out')`: untick, Continue, `automaton` param absent.
  - `it('no box for an empty automaton or none')`: with a 0-state automaton, and with `activeId: null`, no checkbox; Continue opens the plain bug URL.
  - `it('a link too long for the URL is copied instead')`: an automaton of 400 states with long names (so `fitsInIssueUrl` fails); stub `navigator.clipboard.writeText` resolving; Continue → `automaton` param equals `TOO_LONG_NOTE`, `writeText` got the share link, toast "Link copied: paste it into the report". With `writeText` rejecting: toast "Could not copy the link: use Share link".
  - `it('works on a read-only automaton with a trace open')`: `readOnly: [parity.id]` and a trace open (`openTrace`/store `trace` set as other tests do); Continue still opens with the link.
  - `it('Cancel, Escape and the backdrop close it')`: each closes; `open` not called.

- [ ] **Step 2: Run them and check they fail.** Run `npx vitest run src/ui/shell/BugReportDialog.test.tsx`. Expected: FAIL (module missing).

- [ ] **Step 3: Implement** `bugReportStore.ts`, `BugReportDialog.tsx`, the mount in `App.tsx`, and the CSS.

- [ ] **Step 4: Run the tests and check they pass**, plus `npm test`, `npm run typecheck` and `npm run lint`. Expected: all PASS.

- [ ] **Step 5: Commit** with `git commit -m "feat: Report a bug dialog that can attach the automaton"`.

---

### Task 3: Feedback menu and the repo link in the top bar

**Files:**
- Create: `src/ui/shell/FeedbackMenu.tsx`, `src/ui/shell/FeedbackMenu.test.tsx`
- Modify: `src/ui/shell/icons.tsx` (add `FeedbackIcon`, a speech bubble on the shared `Icon` 20-unit grid), `src/ui/shell/TopBar.tsx` (menu between Controls and GitHub; GitHub `href` → `REPO_URL`, label and title "AutoMotion on GitHub")

**Interfaces:**
- Consumes: `ideaUrl`, `REPO_URL` (Task 1); `openBugReport` (Task 2); `usePopover`, `onMenuKeyDown`, `focusFirstItem` (`usePopover.ts`).
- Produces: `FeedbackMenu(): JSX.Element`, built like `ThemeMenu` (`av-menu-anchor`, `av-popover av-menu av-menu-end`, `role="menu"` `aria-label="Feedback"`, items `role="menuitem"`).

- [ ] **Step 1: Write the failing tests** in `FeedbackMenu.test.tsx`:
  - `it('opens a menu with the two items, first one focused')`: click "Send feedback" → `aria-expanded="true"`, menuitems "Report a bug" and "Suggest an idea", "Report a bug" has focus; ArrowDown moves to "Suggest an idea".
  - `it('Report a bug opens the dialog')`: click it → `useBugReport.getState().open` is true, menu closed.
  - `it('Suggest an idea opens the idea template')`: `window.open` called with `ideaUrl()`'s template (`template=idea.yml`), `'_blank', 'noopener'`; menu closed.
  - `it('Escape closes the menu and gives focus back')`.
  - In a top-bar test (add to `App.test.tsx` or a new `TopBar.test.tsx`, whichever renders `TopBar` more simply): `it('the GitHub icon opens the repo')`: link named "AutoMotion on GitHub" has `href` `https://github.com/Tomerti/automotion`.

- [ ] **Step 2: Run them and check they fail.** Run `npx vitest run src/ui/shell/FeedbackMenu.test.tsx`. Expected: FAIL.

- [ ] **Step 3: Implement** `FeedbackIcon`, `FeedbackMenu`, and the `TopBar` changes.

- [ ] **Step 4: Run the tests and check they pass**, plus `npm test`, `npm run typecheck` and `npm run lint`. Expected: all PASS. The e2e selectors `getByRole('button', { name: 'Controls' })` and `/^Theme:/` are unchanged.

- [ ] **Step 5: Commit** with `git commit -m "feat: Send feedback menu; the GitHub icon opens the repo"`.

---

### Task 4: Report this bug on the crash screen

**Files:**
- Modify: `src/ui/shell/ErrorBoundary.tsx`, `src/ui/shell/ErrorBoundary.test.tsx`

**Interfaces:**
- Consumes: `bugReportUrl` (Task 1).

- [ ] **Step 1: Write the failing test** `it('Report this bug opens the bug template')`: render `<ErrorBoundary><Boom /></ErrorBoundary>` and click "Report this bug". `window.open` gets a URL with `template=bug.yml` and no `automaton` param, plus `'_blank', 'noopener'`. The Export and Reload buttons are still there.

- [ ] **Step 2: Run it and check it fails.** Run `npx vitest run src/ui/shell/ErrorBoundary.test.tsx`. Expected: FAIL.

- [ ] **Step 3: Implement** the third button after Reload (the existing `.av-crash button + button` margin applies).

- [ ] **Step 4: Run the tests and check they pass.** Expected: PASS.

- [ ] **Step 5: Commit** with `git commit -m "feat: Report this bug on the crash screen"`.

---

### Task 5: End-to-end check and docs

**Files:**
- Create: `e2e/feedback.spec.ts`
- Modify: `src/ui/shell/App.css` (only if the phone row test fails: lower `.av-switcher-name`'s `max-width` in the ≤ 760 px block), `README.md`, `CLAUDE.md`, `PROGRESS.md`

- [ ] **Step 1: Write the e2e tests.** Before clicking, block the network with `page.context().route('https://github.com/**', r => r.abort())`, and catch the popup with `page.waitForEvent('popup')`, reading `popup.url()` (the request is aborted, so nothing loads from GitHub).
  - `test('Report a bug opens a prefilled issue whose link opens the same automaton')`: import `FIXTURES` and open "Ends in ab (NFA)". Then Send feedback → Report a bug → Continue to GitHub. The popup URL starts with `https://github.com/Tomerti/automotion/issues/new?` and has `template=bug.yml`. Its `automaton` param, opened in a fresh context (as in `share-link.spec.ts`), shows `state-q_3`.
  - `test('Suggest an idea opens the idea template')`.
  - `test('on a 320 px phone the feedback button shares the first row')`: with viewport 320 × 568, rename the automaton to a 40-character name. The "Send feedback" button's bounding-box `y` equals the "Controls" button's, and both sit above the toolbar's first button.

- [ ] **Step 2: Run them.** Run `npm run build && npx playwright test e2e/feedback.spec.ts`. Expected: PASS. If the phone test fails, apply the CSS fix and rerun.

- [ ] **Step 3: Update the docs.**
  - **README.md:** in _Good to know_, one bullet: "**Feedback.** Send feedback (top bar) opens a GitHub issue; a bug report includes a link to your automaton only if you leave its box ticked." In _Development_, change "Found a bug or have an idea? [Open an issue]…" to mention the in-app Send feedback button.
  - **CLAUDE.md:** in `src/ui/`, under `shell/`, one line: "`FeedbackMenu` (Report a bug → `BugReportDialog`, Suggest an idea) and the crash screen open GitHub issue forms through `feedback.ts`, whose field ids must match `.github/ISSUE_TEMPLATE/*.yml`. The share link is built when the dialog opens: Safari blocks `window.open` after an `await`."
  - **PROGRESS.md:** a dated "Done" section (2026-11-29) listing the menu, the dialog, the crash button, the templates and the repo link.

- [ ] **Step 4: Run the full check.** Run `npm run format && npm run typecheck && npm run lint && npm test && npm run e2e`. Expected: all pass.

- [ ] **Step 5: Commit** with `git commit -m "test: feedback e2e; docs for the feedback button"`.
