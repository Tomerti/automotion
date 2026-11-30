# Link Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace `public/og.png` with the logo and the name, centred on dotted paper.

**Architecture:** `docs/brand/og/og.html` becomes one inline SVG, which the existing `render.mjs` screenshots to `public/og.png`. The alt text and the docs that describe the picture change with it.

**Tech Stack:** HTML, SVG, Playwright Chromium (already a dev dependency).

**Spec:** `docs/superpowers/specs/2026-11-30-link-preview-design.md`

## Global Constraints

- The picture's positions, sizes and colours are exactly those in the spec's Design section.
- `og:image:alt` is exactly "The AutoMotion logo: a start arrow into an accepting state with a self-loop".
- The image's URL and size (1200 × 630) don't change, and neither do `render.mjs`, `public/certificate-og.png`, the logo files and CLAUDE.md.

## Review Focus

Each is checked in Step 3, since this is a static picture that no unit test covers:

- Geist fails to load while rendering: the fallback font must not end up in the committed picture.
- An app crops to the middle square: the whole logo and name are inside x = 285 to 915, with room at the sides.
- The render also rewrites `certificate-og.png`: no change to it is committed.

---

### Task 1: The new preview

**Files:**
- Modify: `docs/brand/og/og.html`, `public/og.png` (rendered), `index.html`, `docs/brand/README.md`, `docs/screenshots/take.mjs`, `PROGRESS.md`

- [ ] **Step 1:** Run `npm ci` in the worktree, then check that the current alt text is the old one: `grep 'og:image:alt' index.html`.
- [ ] **Step 2:** Replace `og.html` with the spec's picture (Geist weights 500 and 700 from Google Fonts) and run `node docs/brand/og/render.mjs`.
- [ ] **Step 3:** Check the render: `og.png` is 1200 × 630 and matches the approved mockup pixel for pixel; Geist 500 and 700 have both loaded when `og.html` is opened in Chromium; its middle 630 × 630 square holds the whole logo and name; `git status --short public` lists only `og.png` (otherwise `git restore public/certificate-og.png`).
- [ ] **Step 4:** Change the alt text in `index.html`, and make the spec's edits to `docs/brand/README.md`, `docs/screenshots/take.mjs` and `PROGRESS.md` (Done entry, plus a Next item to upload `og.png` as the repo's social preview).
- [ ] **Step 5:** Run `npm run format:check`, `npm run lint`, `npm test` and `npm run build`: all pass. `dist/og.png` is identical to `public/og.png`, and `dist/index.html` has the new alt text.
- [ ] **Step 6:** Commit, push and open a draft PR.
