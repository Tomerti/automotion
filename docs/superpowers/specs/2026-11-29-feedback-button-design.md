# Feedback button and repo link (2026-11-29)

## Why

People using the site have no way to report a bug or suggest an idea: the only pointer is the
README's "Open an issue", which site users never see. Most AutoMotion bugs depend on one
automaton (a wrong minimization, a messy Tidy, a regex that built the wrong DFA), and a report
without it usually can't be reproduced; people who file once rarely come back to answer
"can you send the automaton?". So a bug report should be able to carry the automaton.

The top bar's GitHub icon goes to `github.com/Tomerti` (the profile). Visitors expect a
product's GitHub icon to open its repo (code, stars, issues), and the profile is one click from
the repo, not the other way round.

## Goals

- A Send feedback button, reachable on every screen size, with **Report a bug** and
  **Suggest an idea**.
- A bug report can include a link to the automaton on screen, so it can be reproduced.
- Reports arrive in a consistent shape (issue templates), with the app version and browser.
- The GitHub icon opens `https://github.com/Tomerti/automotion`.

## Non-goals

- No account-free path: feedback goes through GitHub issues only (decided by Tomer). No form
  service, no mailto, no backend.
- No screenshots, console logs or stored state attached.
- No GoatCounter event for feedback.

## Anti-goals

- Nothing about the automaton leaves the browser unless the person sees the choice and presses
  Continue. The README's promise ("nothing you type or draw is sent") must stay true apart from
  that explicit choice.
- No always-on hint or banner pointing at the button (see the "no persistent tip UI" preference).

## Approaches considered

- **A. Menu only:** the button opens a two-item menu, each item opening a prefilled GitHub issue.
  Cheapest, but bug reports carry no automaton.
- **B. Dialog:** both items go through a dialog with an "include a link to the automaton" box.
  Reproducible bugs, but an extra step for ideas.
- **C. Plain link** to GitHub's template chooser. Almost no code, no version or browser, an extra
  page.

**Chosen: A's menu with B's dialog for bugs only.** Ideas don't need the automaton, so they go
straight to GitHub; bug reports, where the automaton matters, get the dialog.

## Design

### Top bar

- A new icon button (speech bubble, Lucide-style outline like the other icons) in the
  `av-tool-group`, between Controls and GitHub: `aria-label="Send feedback"`,
  `title="Send feedback"`, `aria-haspopup="menu"`. It opens a popover menu built like
  `ThemeMenu` (`usePopover`, `onMenuKeyDown`, `focusFirstItem`, `av-popover av-menu av-menu-end`)
  with two `menuitem`s: **Report a bug** and **Suggest an idea**.
- On a phone (≤ 760 px) the tool group already shares the first row with the name; the extra
  icon must still fit at 320 px without wrapping that row.
- The GitHub link's `href` becomes `https://github.com/Tomerti/automotion`; its `aria-label` and
  `title` become "AutoMotion on GitHub".

### Suggest an idea

Opens (new tab, `noopener`) the idea template with the version and browser filled in.

### Report a bug dialog

Opened by Report a bug; goes through `useModalDialog`, rendered once in `App` and opened through
a small store like `regexDialogStore`.

```
Report a bug
You'll describe it on GitHub (you need an account).
[✓] Include a link to "Parity" so the bug can be seen
[Cancel]                          [Continue to GitHub]
```

- The box names the active automaton and starts ticked. It is not shown when there is no active
  automaton or it has no states.
- The share link is built with `shareUrl` (`location.origin + location.pathname`, as Share link
  does) **when the dialog opens**, not on Continue: Safari and iOS block a `window.open` that
  follows an `await`, so Continue must open GitHub synchronously. Continue is disabled while the
  box is ticked and the link is still being built (milliseconds). If building it fails, the box is
  not shown.
- Continue opens the bug template with version, browser and (if ticked) the link, and closes the
  dialog.
- A GitHub new-issue URL longer than 8,000 characters is not sent with the link in it: the share
  link is copied to the clipboard instead (started in the same click), the issue's automaton field
  says "Too long for the address bar: paste the link AutoMotion copied (or use Share link).", and a
  toast says "Link copied: paste it into the report", or, if the copy fails, "Could not copy the
  link: use Share link" (error). The issue page can't be changed once open, hence one note for
  both. While the box is ticked and the link is known to be too long, the dialog says so before
  Continue: "Too long to fill in on GitHub: it will be copied for you to paste."
- Escape, Cancel and a backdrop click close it (like the other non-input dialogs).
- Works while a trace is open and on lesson (read-only) automata: sharing never edits.

### Crash screen

`ErrorBoundary` gets a third button, **Report this bug**, which opens the bug template with
version and browser (no dialog and no automaton link: the app is broken at that point, and the
saved data can still be exported with the button next to it).

### Issue templates (repo)

`.github/ISSUE_TEMPLATE/bug.yml` and `idea.yml` (GitHub issue forms), plus `config.yml` keeping
blank issues allowed. Field ids are a contract with the app, which prefills them by query
parameter (`?template=bug.yml&version=…&browser=…&automaton=…`):

- `bug.yml`: `what` (what happened, required), `expected` (what you expected), `steps` (steps to
  reproduce), `automaton` (link to the automaton), `version`, `browser`. Label `bug`.
- `idea.yml`: `idea` (required), `why` (what it would help with), `version`, `browser`.
  Label `enhancement`.

### Version and browser

- The version comes from `package.json` at build time (Vite `define`, e.g. `__APP_VERSION__`,
  declared for TypeScript); it is the same in tests.
- The browser is `navigator.userAgent`.

### Where the code goes

- A pure module (e.g. `ui/shell/feedback.ts`) builds the issue URLs: template, fields, the length
  check. Unit-tested without the DOM.
- The menu, the dialog and its store in `ui/shell/`; the crash button in `ErrorBoundary.tsx`.

### Docs

- README: _Good to know_ says a bug report can include a link to the automaton, only when the box
  is ticked; _Development_'s "Found a bug" line mentions the in-app button.
- CLAUDE.md: a line under `ui/shell/` for the feedback menu, the dialog and that the templates'
  field ids are a contract with `feedback.ts`.
- PROGRESS.md: the task, ticked off when done.

## Testing

- Unit: URL building (fields encoded, template chosen, link included or left out, the 8,000-char
  fallback).
- Component: the menu (opens, keyboard, items), the dialog (box shown/hidden, names the automaton,
  Continue opens the right URL with and without the link, the long-link fallback, Escape/Cancel),
  the crash screen's button, the GitHub link's href.
- e2e: from the top bar, Report a bug → Continue opens a `github.com/Tomerti/automotion/issues/new`
  page whose URL carries `template=bug.yml` and a share link that opens the same automaton; Suggest
  an idea opens `template=idea.yml`. The popup is intercepted, nothing is loaded from GitHub. On a
  phone viewport the button is visible and the first row doesn't wrap.

## Left to the builder

The icon's exact drawing, the dialog's CSS (reuse `av-modal` / `av-confirm` styles), the store's
shape, and test file layout.
