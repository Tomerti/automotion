# Link preview: the logo and the name

A small change: a new `public/og.png`, the picture shown when someone shares the site's link.

## Why

Tomer doesn't like the current preview (a text column beside a cropped screenshot) and wants it to
use the logo we already have. He didn't say what bothers him about it. What we saw ourselves: the
logo is small, the text repeats the title and tagline that link cards usually show next to the
picture, and apps that crop the picture to a small square cut through both the text and the
screenshot.

## Goals

- The logo and the name are what you see, at full size and in the middle 630 × 630 square.
- The picture uses the existing brand: the logo as drawn, Geist, `#f76707`, `#1c2333` and the light
  dotted paper.

## Non-goals

- The logo, the favicon, the lockups, the page's title and description, and the certificate's
  preview (`public/certificate-og.png`) stay as they are.

## Approaches

Six mocked-up pictures, compared at full size and as a square crop:

1. **Logo and name, centred (picked by Tomer).** The clearest, and the square crop keeps both. The
   most conventional.
2. Giant logo, its start arrow coming in from the edge (Claude's recommendation). Bolder, but the
   name is small and missing from the square.
3. The name inside an accepting state, on orange. Echoes the logo instead of showing it.
4. A run in progress. Shows what the app does, but has the most detail, and the square cuts off two
   states.
5. The name on a tape. Uses the tape's font, and is small in the square.
6. A motion trail on the dark theme. The trail replaces the logo's start arrow.

## Design

The picture, as in the approved mockup (1200 × 630):

```
+--------------------------------------------------+
|  .    .    .    .    .    .    .    .    .    .  |
|                        /‾\                       |
|                    → ( ◎ )↙                      |
|                    AutoMotion                    |
|  .    .    .    .    .    .    .    .    .    .  |
+--------------------------------------------------+
```

- Background `#f3f5f0` with `#cfd6ca` dots of radius 1.7, 30 px apart (the first at 15, 15).
- The paths of `docs/brand/mark.svg`, without its tile, at 5.8×. The centre of its state is at
  (603, 312), so the whole logo, loop included, looks centred.
- The name is centred at x = 600, baseline y = 522, Geist 102 px, letter spacing −0.017 em: "Auto" at
  weight 700 in `#1c2333`, "Motion" at weight 500 in `#f76707`, as in the lockup.
- No tagline and no screenshot.

The files (Claude's calls):

- `docs/brand/og/og.html`: replaced with this picture as inline SVG. Geist still comes from Google
  Fonts (weights 500 and 700), as in the other brand sources.
- `public/og.png`: rendered by `node docs/brand/og/render.mjs`. It renders the certificate's preview
  too; if that file changes, the change is not committed.
- `index.html`: `og:image:alt` becomes "The AutoMotion logo: a start arrow into an accepting state
  with a self-loop". The image's URL and size stay the same.
- `docs/brand/README.md`: `og.png` is the logo and the name, with no screenshot. It is re-rendered
  after a change to the logo or to either page in `og/`, not after new screenshots.
- `docs/screenshots/take.mjs`: the comment no longer says to re-render the preview afterwards.
- `PROGRESS.md`: a Done entry, plus a Next item for the GitHub upload below. CLAUDE.md stays correct
  as it is.

## Checks

- `og.png` is 1200 × 630, and looks right at full size and as its middle square, in Geist rather
  than a fallback font.
- `certificate-og.png` is unchanged.
- `npm run format:check` and `npm run build` pass, and `dist/` has the new `og.png` and alt text.

## After it's live

- The repo's social preview on GitHub is a copy of `og.png` uploaded by hand, so Tomer needs to
  upload the new one (the repo's Settings → General → Social preview).
- Apps cache previews, so links may show the old picture for a while. The URL stays the same: a new
  file name wouldn't refresh cards that apps have already saved.

## Follow-ups added later

Tomer asked for the follow-ups from the first version to be fixed in the same PR:

- `render.mjs` stops with an error, before saving a page's picture, if a font it uses didn't load.
- `docs/screenshots/run.png` and its part of `take.mjs` are deleted, since only the old preview
  displayed it. The notes that mentioned it are fixed.
- `docs/brand/README.md` says the certificate's preview page has two copies of the logo.
