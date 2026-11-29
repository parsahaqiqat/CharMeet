# CharMeet theme

The portal loads the published CharMeet export from Specimen before its component styles. CharMeet is a sub-brand of Chartaab in Specimen: its export keeps every Chartaab token name and adds CharMeet's own (the faces, the call's stage, Persian type sizes). `sync.mjs` takes CharMeet by default; `SPECIMEN_BRAND=chartaab` takes the parent's tokens instead, and `validate.mjs` accepts either. The component styles map portal semantics to the exported colors, typography, spacing, borders, radii and motion. The official light and dark modes and the automatic system mode are in the same snapshot. The portal uses IBM Plex Sans for English, Vazirmatn for Persian, and IBM Plex Mono for codes and links. The bundled fonts include their SIL Open Font Licenses in the portal's `public/fonts` directory.

The snapshot's manifest records its source, version, ETag and SHA-256 checksum. A build validates the manifest, CSS, portal token references, and contrast for core colors in both themes without reaching Specimen.

## Refresh a snapshot

1. Run the refresh on a trusted maintainer machine. Supply a read-only credential through the process environment or point `SPECIMEN_API_KEY_FILE` to a private file outside the checkout. Keep credential values out of the repository, example configuration, build arguments, and logs.
2. Run `pnpm design:sync`. It discovers the published CharMeet version, sends the current ETag when applicable, and validates the CSS. A changed export is written to an ignored staging directory.
3. Review the CSS changes, published source version, and redistribution permission before copying the staged `tokens.css` and `manifest.json` together into `packages/specimen/snapshot/`.
4. Run `pnpm design:validate`, the production build, and the portal browser checks. Review both explicit themes, automatic mode, contrast, and Persian layout before committing the snapshot.
