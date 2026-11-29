---
title: Hand-off
section: Hand-off
---
The kit lives in `brand/` in the repository. Rebuild it with `bash brand/build/make.sh`, which needs Python with shapely, fontTools, uharfbuzz and segno, plus Node with Playwright and ffmpeg.

## What the pull request changes

- **The theme snapshot.** `packages/specimen/snapshot/tokens.css` and `manifest.json` are now Specimen's export of **CharMeet**. Every name Chartaab's export had is still there. The orange and the canvas colours are unchanged, so the tests that pin them still pass.
- **The snapshot scripts.** `packages/specimen/sync.mjs` and `validate.mjs` read the brand from the manifest. They accept `charmeet` (header "CharMeet design tokens, version N, from Specimen.") as well as `chartaab`, and the sync pulls from `/brands/charmeet`.
- **Fonts.** IBM Plex Sans and IBM Plex Mono are added to `apps/portal/public/fonts`, with their licences. Vazirmatn is already there.
- **`styles.css`.**
  - the Plex `@font-face` rules;
  - Persian size and leading under `:lang(fa)`;
  - `--cm-font-mono` and the new `--cm-*` names the architecture asks for;
  - the brand mark.
- **The brand component.** `brand.tsx` is new, with the wordmark in both scripts. `<Brand>` shows the faces and the name in the current language.
- **`public/` and `index.html`.** The first favicon, touch and web app icons, the manifest, and the icon sprite.
- **`brand/`** holds the whole kit.

## Left for the app

These are code changes, numbered as in `brand/ui-inventory.md`:

- **Replace lucide with the sprite** (`brand/icons/lucide-map.md`).
- **A state for each join decision, and the waiting room** (1 to 5).
- **Start for organizers** (2).
- **Times shown in a zone** (11, 12), and **one date formatter with a calendar setting** (29 to 31).
- **Schedule defaults** (13, 14).
- **People and roles on the detail page** (15).
- **A branded cancel dialog** (16; the tests need updating).
- **Confirm and undo for admin actions** (18).
- **Toasts and the four kinds of notice** (20, 21).
- **Field errors** (22) and **focus** (23).
- **Persian fixes** (10, 45 to 48).

Lift the components from `brand/ui/charmeet.css`. Each screen in `brand/screens/` shows the result.
