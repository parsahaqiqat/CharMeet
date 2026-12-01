"""Puts the kit into the product repository clone (../../repo) on the checked-out branch. Refuses to run on main.

    python dropin.py           the scripts, fonts, styles, brand component, public files and brand/
    (the snapshot itself comes from Specimen: run `pnpm design:sync` with a read-only key, then copy the staged files)

What it changes in the app (the theme layer only; the screens are for the team to build from brand/):
  packages/specimen/validate.mjs, sync.mjs, README.md   read the brand from the manifest; accept charmeet as well as chartaab
  apps/portal/public/fonts/IBMPlex*                     the English interface and mono faces (Vazirmatn is already there)
  apps/portal/src/styles.css                            Plex @font-face, Persian size under :lang(fa), the new --cm-* names, the brand
  apps/portal/src/brand.tsx (new), ui.tsx               the wordmark in both scripts; <Brand> shows the faces and the name
  apps/portal/public/, index.html                       favicon, touch and web app icons, manifest, the icon sprite
  brand/                                                the whole kit
"""
from __future__ import annotations

import re
import shutil
import subprocess

from shapely.ops import unary_union

from cm import REPO, ROOT
from logo import latin_shape, persian_shape
from outline import shape_d

SKIP = {"_check", "_frames", "__pycache__", "node_modules", "board-v1", "board-v2"}
PORTAL = REPO / "apps" / "portal"
SPEC = REPO / "packages" / "specimen"
FONTS = [("IBMPlexSans[wdth,wght].ttf", "IBMPlexSans-Variable.ttf"), ("IBMPlexMono-Regular.ttf", "IBMPlexMono-Regular.ttf"),
         ("IBMPlexMono-Medium.ttf", "IBMPlexMono-Medium.ttf"), ("IBMPlexSans-OFL.txt", "IBMPlexSans-OFL.txt"), ("IBMPlexMono-OFL.txt", "IBMPlexMono-OFL.txt")]


def copy(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, dst)


def edit(path, pairs, what):
    t = path.read_text(encoding="utf-8")
    for old, new in pairs:
        if new in t:
            continue
        if t.count(old) != 1:
            raise SystemExit(f"{path.name}: couldn't find the place for {what}; the file has changed. Look at it by hand.")
        t = t.replace(old, new)
    path.write_text(t, encoding="utf-8", newline="\n")


VALIDATE = [
    ("export const sha256 = value => createHash('sha256').update(value).digest('hex')\n",
     "export const sha256 = value => createHash('sha256').update(value).digest('hex')\n"
     "// Brands whose Specimen export this portal accepts, and the name each export's header uses.\n"
     "export const brands = { chartaab: 'Chartaab', charmeet: 'CharMeet' }\n"),
    ("export function checkCss(css, version) {\n  if (Buffer.byteLength(css) > 250000 || !css.includes(`Chartaab design tokens, version ${version}, from Specimen.`)) {",
     "export function checkCss(css, version, brand = 'chartaab') {\n  if (!Object.hasOwn(brands, brand) || Buffer.byteLength(css) > 250000 || !css.includes(`${brands[brand]} design tokens, version ${version}, from Specimen.`)) {"),
    ("if (manifest.brand !== 'chartaab' || !Number.isInteger(manifest.version) || manifest.sha256 !== sha256(css)) throw new Error('Specimen snapshot checksum mismatch.')\n  checkCss(css, manifest.version)",
     "if (!Object.hasOwn(brands, manifest.brand) || !Number.isInteger(manifest.version) || manifest.sha256 !== sha256(css)) throw new Error('Specimen snapshot checksum mismatch.')\n  checkCss(css, manifest.version, manifest.brand)"),
    ("  await checkPortal(checkCss(css, manifest.version))\n  console.log(`Chartaab v${manifest.version} snapshot verified.`)",
     "  await checkPortal(checkCss(css, manifest.version, manifest.brand))\n  console.log(`${brands[manifest.brand]} v${manifest.version} snapshot verified.`)"),
]

SYNC = [
    ("import { checkCss, readSnapshot, sha256 } from './validate.mjs'\n",
     "import { brands, checkCss, readSnapshot, sha256 } from './validate.mjs'\n"),
    ("const base = 'https://specimen.ariaashrafi.com/api/v1/brands/chartaab'\n",
     "// CharMeet's own tokens, a sub-brand of Chartaab in Specimen. Set SPECIMEN_BRAND=chartaab to take the parent's instead.\n"
     "const brand = process.env.SPECIMEN_BRAND ?? 'charmeet'\n"
     "if (!Object.hasOwn(brands, brand)) throw new Error(`Unknown brand: ${brand}`)\n"
     "const base = `https://specimen.ariaashrafi.com/api/v1/brands/${brand}`\n"),
    ("record.status === 'published' && record.brand === 'chartaab' &&", "record.status === 'published' && record.brand === brand &&"),
    ("  if (!active) throw new Error('Missing published Chartaab version.')", "  if (!active) throw new Error(`Missing published ${brands[brand]} version.`)"),
    ("  console.log(`The verified Chartaab v${version} snapshot is current.`)\n} else {", "  console.log(`The verified ${brands[brand]} v${version} snapshot is current.`)\n} else {"),
    ("  checkCss(css, version)\n", "  checkCss(css, version, brand)\n"),
    ("    brand: 'chartaab', version, source: base + '/tokens.css',", "    brand, version, source: base + '/tokens.css',"),
    ("    console.log(`The verified Chartaab v${version} snapshot is current.`)\n    process.exit(0)", "    console.log(`The verified ${brands[brand]} v${version} snapshot is current.`)\n    process.exit(0)"),
    ("  console.log(`Staged Chartaab v${version} snapshot for review at ${stage}`)", "  console.log(`Staged ${brands[brand]} v${version} snapshot for review at ${stage}`)"),
]

STYLES = [
    ("@font-face { font-family: Vazirmatn; src: url('/fonts/Vazirmatn.ttf') format('truetype'); font-weight: 100 900; font-display: swap; }\n",
     "@font-face { font-family: Vazirmatn; src: url('/fonts/Vazirmatn.ttf') format('truetype'); font-weight: 100 900; font-display: swap; }\n"
     "@font-face { font-family: 'IBM Plex Sans'; src: url('/fonts/IBMPlexSans-Variable.ttf') format('truetype'); font-weight: 100 700; font-stretch: 85% 100%; font-display: swap; }\n"
     "@font-face { font-family: 'IBM Plex Mono'; src: url('/fonts/IBMPlexMono-Regular.ttf') format('truetype'); font-weight: 400; font-display: swap; }\n"
     "@font-face { font-family: 'IBM Plex Mono'; src: url('/fonts/IBMPlexMono-Medium.ttf') format('truetype'); font-weight: 500; font-display: swap; }\n"),
    ("  --cm-motion-duration: var(--motion-fast);\n}",
     "  --cm-motion-duration: var(--motion-fast);\n"
     "  --cm-font-mono: var(--font-mono);\n"
     "  --cm-speak: var(--color-speak);\n"
     "  --cm-wait: var(--color-wait);\n"
     "  --cm-tile: var(--color-tile);\n"
     "  --cm-call-stage: var(--color-stage);\n"
     "  --cm-toolbar: var(--color-toolbar);\n"
     "  --cm-overlay: color-mix(in srgb, var(--color-overlay) 55%, transparent);\n"
     "  --cm-recording: var(--color-recording);\n"
     "  --cm-control-height: var(--layout-control);\n"
     "  --cm-text-inverse: var(--palette-night-text);\n}\n"
     "html:lang(fa) body { font-size: var(--size-body-fa); line-height: var(--leading-fa); }"),
    (".brand-symbol { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-1); align-items: center; inline-size: var(--space-8); padding: var(--space-2); background: var(--cm-primary); border-radius: var(--radius-small); }\n"
     ".brand-symbol b, .brand-card-holes b {",
     ".brand-symbol { display: block; inline-size: 28px; block-size: 28px; }\n"
     ".brand-word { display: block; inline-size: auto; block-size: 17px; color: var(--cm-text); }\n"
     ".brand-word.fa { block-size: 26px; }\n"
     ".brand-card-holes b {"),
]

UI = [
    ("import { translate, type Language, type Theme } from './i18n'\n", "import { translate, type Language, type Theme } from './i18n'\nimport { Wordmark } from './brand'\n"),
    ("  const { t } = usePreferences()\n  return <a className=\"brand\" href=\"/home\" aria-label={t('CharMeet home')}>\n"
     "    <span className=\"brand-symbol\" aria-hidden=\"true\"><b/><b/><b/><b/><b/><b/></span>\n    <span dir=\"ltr\">CharMeet</span>\n  </a>",
     "  const { language, t } = usePreferences()\n  return <a className=\"brand\" href=\"/home\" aria-label={t('CharMeet home')}>\n"
     "    <img className=\"brand-symbol\" src=\"/brand/symbol.svg\" alt=\"\" width={28} height={28} />\n    <Wordmark language={language} />\n  </a>"),
]

HEAD = [("    <meta name=\"color-scheme\" content=\"light dark\">\n",
         "    <meta name=\"color-scheme\" content=\"light dark\">\n"
         "    <meta name=\"theme-color\" content=\"#ffffff\" media=\"(prefers-color-scheme: light)\">\n"
         "    <meta name=\"theme-color\" content=\"#121316\" media=\"(prefers-color-scheme: dark)\">\n"
         "    <link rel=\"icon\" href=\"/favicon.ico\" sizes=\"16x16 32x32 48x48\">\n"
         "    <link rel=\"icon\" href=\"/brand/favicon.svg\" type=\"image/svg+xml\" sizes=\"any\">\n"
         "    <link rel=\"apple-touch-icon\" href=\"/brand/apple-touch-icon.png\" sizes=\"180x180\">\n"
         "    <link rel=\"manifest\" href=\"/site.webmanifest\">\n")]

README = [("# Chartaab theme\n\nThe portal loads the published Chartaab export from Specimen before its component styles.",
           "# CharMeet theme\n\nThe portal loads the published CharMeet export from Specimen before its component styles. CharMeet is a sub-brand of Chartaab in Specimen: its export keeps every Chartaab token name and adds CharMeet's own (the faces, the call's stage, Persian type sizes). `sync.mjs` takes CharMeet by default; `SPECIMEN_BRAND=chartaab` takes the parent's tokens instead, and `validate.mjs` accepts either."),
          ("2. Run `pnpm design:sync`. It discovers the published Chartaab version,", "2. Run `pnpm design:sync`. It discovers the published CharMeet version,")]

NOTICE = [("Alexandria and Vazirmatn are distributed under the SIL Open Font License 1.1.",
           "Alexandria, IBM Plex Sans, IBM Plex Mono and Vazirmatn are distributed under\nthe SIL Open Font License 1.1.")]


def brand_tsx():
    trim = lambda d: re.sub(r"(\d+\.\d)\d", r"\1", d)
    g, _ = latin_shape()
    bl = g.bounds
    letters, dots, fw = persian_shape()
    bf = unary_union([letters, dots]).bounds
    return f"""// The CharMeet wordmark, drawn in Chartaab's pen, in English and in Persian «چارمیت». Generated by brand/build/dropin.py.
// The name takes the colour of the text around it; the Persian dots are the speaking orange, as Chartaab's are.
import type {{ Language }} from './i18n'

const LATIN = '{trim(shape_d(g))}'
const PERSIAN = '{trim(shape_d(letters))}'
const PERSIAN_DOTS = '{trim(shape_d(dots))}'

export function Wordmark({{ language }}: {{ language: Language }}) {{
  return language === 'fa'
    ? <svg className="brand-word fa" viewBox="{bf[0] - 6:.0f} {bf[1] - 6:.0f} {bf[2] - bf[0] + 12:.0f} {bf[3] - bf[1] + 12:.0f}" aria-hidden="true">
        <path d={{PERSIAN}} fill="currentColor" fillRule="evenodd" /><path d={{PERSIAN_DOTS}} fill="var(--cm-speak)" />
      </svg>
    : <svg className="brand-word" viewBox="{bl[0] - 6:.0f} -276 {bl[2] - bl[0] + 12:.0f} 300" aria-hidden="true">
        <path d={{LATIN}} fill="currentColor" fillRule="evenodd" />
      </svg>
}}
"""


def main():
    branch = subprocess.run(["git", "-C", str(REPO), "branch", "--show-current"], capture_output=True, text=True).stdout.strip()
    if branch in ("main", "master", ""):
        raise SystemExit(f"The repo is on '{branch}'. Switch to the brand-kit branch first.")
    edit(SPEC / "validate.mjs", VALIDATE, "the brand list")
    edit(SPEC / "sync.mjs", SYNC, "the brand")
    edit(SPEC / "README.md", README, "the theme notes")
    edit(REPO / "NOTICE", NOTICE, "the font licences")
    for src, dst in FONTS:
        copy(ROOT / "fonts-src" / src, PORTAL / "public" / "fonts" / dst)
    edit(PORTAL / "src" / "styles.css", STYLES, "the theme")
    (PORTAL / "src" / "brand.tsx").write_text(brand_tsx(), encoding="utf-8", newline="\n")
    edit(PORTAL / "src" / "ui.tsx", UI, "<Brand>")
    edit(PORTAL / "index.html", HEAD, "the head links")
    pub = PORTAL / "public"
    for f in ("symbol.svg", "favicon.svg", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "maskable-512.png"):
        copy(ROOT / "icons" / "app" / f, pub / "brand" / f)
    copy(ROOT / "icons" / "icons.svg", pub / "brand" / "icons.svg")
    copy(ROOT / "icons" / "app" / "favicon.ico", pub / "favicon.ico")
    copy(ROOT / "icons" / "app" / "site.webmanifest", pub / "site.webmanifest")
    dst = REPO / "brand"
    if dst.exists():
        shutil.rmtree(dst)
    count = 0
    for src in ROOT.rglob("*"):
        rel = src.relative_to(ROOT)
        if src.is_dir() or SKIP & set(rel.parts) or rel.name.startswith("_"):
            continue
        copy(src, dst / rel)
        count += 1
    print(f"drop-ins and brand/ ({count} files) written into {REPO} on {branch}")


if __name__ == "__main__":
    main()
