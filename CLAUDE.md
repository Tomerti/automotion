# AutoMotion

Visualize finite automata (DFA, NFA): build them, draw them, and step through their run on a word,
NFA → DFA conversion and DFA minimization. Static site, no backend; live at
https://tomerti.github.io/automotion/.

- Stack: TypeScript (strict, `noUncheckedIndexedAccess`), React 19, Vite, custom SVG renderer, elkjs,
  Zustand + immer, zod, Vitest + fast-check + Testing Library, Playwright.
- Design spec (binding when behavior is unclear): `docs/superpowers/specs/2026-10-28-automotion-design.md`.
- Track tasks in `PROGRESS.md`: tick items off when they're done and add follow-up tasks as they come up.
- The link-preview images `public/og.png` and `public/certificate-og.png` are rendered from `docs/brand/og/og.html`
  and `certificate-og.html` by `node docs/brand/og/render.mjs`.

## Commands

- `npm run dev`: dev server (Vite `base` is `/automotion/`, so open `http://localhost:5173/automotion/`)
- `npm test`: all unit/component tests once. One file: `npx vitest run src/core/run.test.ts`; one test by
  name: `npx vitest run -t "stuck run"`
- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run format` (CI runs `npm run format:check`)
- `npm run e2e`: Playwright (Chromium) against a production build served by `vite preview` on port 4173.
  First time: `npx playwright install chromium`. One spec: `npx playwright test e2e/convert.spec.ts`.
- CI runs all of the above, then compiles the LaTeX that `e2e/latex-samples.spec.ts` exports with pdflatex
  (there is no TeX locally, so LaTeX output is only checked there), and deploys to GitHub Pages from `master`.

## Architecture

`core/` is pure TypeScript with no React and imports none of the other folders; `layout/` imports only
`core/`. Nothing outside `ui/` imports `ui/`.

### `src/core/`

- `model.ts`: one `Automaton` type for DFAs and NFAs (`kind` selects the rules). States carry their own
  `x`/`y`. At most one `Transition` per (from, to) pair, holding all its `symbols`. `EPSILON = 'ε'` never
  appears in `alphabet`; the symbol type is `Sym` (not `Symbol`). `starts`: at most one on a DFA, any
  number on an NFA; `startStates(a)` ignores stale ids.
- `validate.ts` returns `Issue[]` and never throws; the UI disables actions with the reason instead.
  An incomplete DFA blocks a run, but minimization and the NFA → DFA kind switch skip it via `ignoringIncomplete`.
- `edit.ts`: every edit is a pure `Automaton → Automaton` function. There is no alphabet editor:
  `store.edit` keeps `alphabet` in sync with the transitions.
- `run.ts`, `subset.ts`, `minimize.ts` compute a whole process eagerly into an immutable trace of step
  snapshots (`trace.ts`); each has a `can*` guard returning a user-facing reason or `null`.
  `subsetConstruction` throws past `MAX_DFA_STATES` (64).
- `regex.ts`: parser (never throws) and minimal-parentheses printer. A symbol is one code point other
  than `| + * ( ) , \`, ε, ∅ and whitespace; `\eps`/`\emptyset` normalise to ε/∅. Parse-error offsets are
  UTF-16 offsets into the normalised text. `regexToDfa.ts` goes regex → Thompson NFA (`thompson.ts`) →
  subset construction → Hopcroft → relabel, with no trace; `store/regexActions.ts` lays out and inserts the result.
- `geometry.ts`: how the diagram is drawn, as pure math (radius, curves and automatic bends, loops,
  start arrows, label spots). The canvas, exports and the layout's scoring all use it, so change it here.
- `testing/fixtures.ts` (`fixture()`: ids equal labels) and `testing/arbitraries.ts` (fast-check
  generators) back the property tests; `testing/language.ts` compares languages on all short words.

### `src/layout/`

`layoutAutomaton` (Tidy, walkthrough results) builds several candidate layouts per connected part and keeps
the cheapest by `layoutCost`, measured on the curves the canvas draws. The cost weights were tuned on
`samples.ts` and `layout.test.ts` guards them: rerun it after touching costs or candidates.
It runs in a Web Worker (`layoutClient.ts`) loaded by dynamic `import()`, so elk (~1.5 MB) stays out of
the main bundle; `layout.worker.ts` must assign `self.onmessage` after its imports, because
`elk.bundled.js` claims it inside a worker. Without workers (jsdom tests) it runs on the page.
The canvas imports `aesthetics.ts` statically (`newArrowBend`), so `aesthetics.ts` must not import elk.

### `src/store/`

- One Zustand store (`store.ts`). `useAppStore` selectors must return stable references (see its doc
  comment) or React 19 loops.
- The editing lock lives here: `edit`, `checkpoint` and undo/redo do nothing while a trace is open.
- `automata` is kept most recently edited first and saved in that order (the app reopens on the last
  edited one): edits, undo/redo, creating and adding move one to the front; switching doesn't.
- `openTrace` (`traceActions.ts`) bumps `traceKey`, which `App` keys the player on.
- Never saved: the clipboard, `lessonIds` (the running lesson's automata) and `readOnly` (lesson automata,
  which refuse every edit unless `sameStructure` in `core/edit.ts` holds, so moves, Tidy and runs still work).

### `src/analytics.ts`

GoatCounter, loaded only on `tomerti.github.io` (dev, tests and e2e send nothing). `track()` takes only the
fixed `AnalyticsEvent` names, never anything the user typed or named. `store/` and `ui/` may import it,
`core/` and `layout/` don't. Tests stub it with `recordEvents()` (`src/test/goatcounter.ts`).

### `src/persistence/`

- localStorage keys: `automotion:v1` (autosave), `automotion:lessons-done`, `automotion:certificate`.
- Several tabs: each saves the whole list, so `useAutosave` first merges in what the others saved
  (`mergeSaved.ts`), also when they save and when the tab is shown. Tabs still overwrite each other when
  saves are a few ms apart, so the autosave adds each automaton's and deletion's revision (`revs`,
  `deleted`; other readers ignore them). The newest always wins, and a tab that knows of something newer
  saves it again. Missing never means deleted. Changes are told by object identity, so `adoptSaved` must
  keep unchanged objects. A lesson's automaton must never have an id that could be saved.
- If two tabs edit the same automaton before either hears of the other's save, one edit is lost. A
  save that overwrote another is only repaired while a tab that knows the newer copy stays open.
- JSON file format `{ format: "automotion", version, automata }` (`CURRENT_VERSION` 2). Every load goes
  through `migrate()` and the zod schema; only the autosave load repairs dangling start/accepting
  ids and arrows, imports and share links stay strict. Bump the version and extend `migrate()` for any format change.
- Keep the legacy paths: files tagged `"automaton-vis"` (`LEGACY_FORMAT`) and `migrateLegacyKeys()`
  (old `automaton-vis:*` keys), from before the 2026-10-29 rename.
- `shareLink.ts`: one automaton in the URL hash (`#a=`), deflate-raw + base64url; `decodeShare` caps
  inflation at `MAX_SHARE_BYTES` against crafted links.
- LaTeX: `latexImport.ts` reads TikZ leniently; `latexText.ts` holds the conventions shared with the
  writer (`ui/canvas/exportLatex.ts`), including the `% AutoMotion …` comments that round-trip kind, name
  and `mergedFrom`. Change both sides together.
- There are no built-in examples; e2e specs import `e2e/fixtures/automata.json`.

### `src/ui/`

- `canvas/Diagram.tsx` renders an automaton as SVG from props. Its `data-testid`s and `data-*`
  attributes are a contract used by tests, e2e and export. Thumbnails and the tutorial's
  `GoalPicture` are their own SVGs so those ids stay unique.
- `canvas/useCanvasEditing.ts` holds all editing gestures; pointer capture starts only once a drag
  crosses 3 px, so double-clicks keep their real target. It must not import the tutorial store (Tidy
  reports to lessons through the Toolbar's `noteTidied`).
- `player/`: the generic `TracePlayer` plus one view per trace kind (`TraceView` switches on `kind`).
- `shell/`: confirmations use `askConfirm()` (`confirmStore.ts`), never `window.confirm`. Every modal goes
  through `useModalDialog` (it also stops iOS dragging the page under a popup).
- `shell/feedback.ts` opens GitHub issue forms; its query fields are the `id`s in
  `.github/ISSUE_TEMPLATE/*.yml` (`feedback.test.ts` checks them). Safari blocks a `window.open` that
  follows an `await`, so build anything it needs (the share link) before.
- Every letter shortcut goes through `shell/shortcut.ts` (`isCtrlLetter`, `shortcutLetter`), which handles
  non-Latin layouts (Hebrew Ctrl+A is `ש`).
- Hover styles go inside `@media (hover: hover)`, so taps don't leave them stuck.
- A text input rewritten as it's typed (`\eps` → ε) takes its `onChange` from `useRewritingChange.ts`,
  which keeps the caret in place.
- Tutorial: `tutorial/engine.ts` (the `Lesson`/`StepSpec` types; step pacing is documented there),
  `tutorial/lessons/` (one file per lesson, ordered by `index.ts`). Lesson texts mark keys `[Shift]`,
  states `«even»` and words to type in backticks; `lessons/index.test.ts` caps their length.
- `certificate/` (spec `2026-11-29-certificate-design.md`): `certificateData.ts` imports nothing from the
  lessons or the store, and `Certificate.tsx` is always light. Vite builds a second page,
  `certificate/index.html` (`src/certificatePage.tsx`), where shared links land.

Interactive elements have stable `data-testid`s and accessible names that e2e relies on: keep them when
restyling. Tests are colocated as `*.test.ts(x)`; Playwright specs live in `e2e/`.

### Licenses

The build writes `licenses.txt` (`licenses/plugin.ts`): the licenses of all runtime dependencies, fonts
included, plus those copied by hand into `licenses/` (Lucide). Copying in someone else's icon or code
means adding its license there.

### Theme, fonts and export

- A picture's frame (`exportFrame`, `canvas/exportDiagram.ts`) fits `diagramBounds` (`core/geometry.ts`),
  never `getBBox`: its size comes from the automaton alone. Anything new the diagram draws goes in there.
- Theme tokens are in `ui/theme.css`. Diagram colors must go through CSS custom properties with plain
  fallbacks: SVG/PNG export resolves `var()` against a hidden `.av-theme-light` probe, so exports always
  use the light palette.
- Names and prose are Geist; input symbols (tape, typed word, edge labels, tutorial words) are IBM Plex
  Mono (`--av-font-symbol`). Neither has Greek, so ε is in the system font.
- Fonts are self-hosted (`@fontsource/*`, imported by `ui/fonts.ts`); `main.tsx` waits for
  `firstScreenFonts` and the `preloadFonts` plugin in `vite.config.ts` preloads them. A weight added or
  dropped goes in all three.
- Exports (`canvas/exportDiagram.ts`) embed those same files, only the scripts drawn (`canvas/embedFont.ts`,
  `FONT_FILES`); nothing goes to Google Fonts. If a diagram font or weight changes, update `embedFont.ts`,
  `EDGE_LABEL_CHAR_WIDTH` (`core/geometry.ts`) and the glyph ink table in `core/label.ts`.
- State labels sit on the alphabetic baseline at `labelBaselineOffset` (`core/label.ts`), not
  `dominant-baseline: central` (which left `q₀` ~3 px low); edge labels do use `central`.
