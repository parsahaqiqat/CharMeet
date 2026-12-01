"""CharMeet's logo files, outlined (plain filled shapes), and the web and app icons.

    python logo.py      -> logo/*.svg, icons/app/*.svg, build/jobs/logo.json, build/manifest/logo.json
    python logo.py ico  -> icons/app/favicon.ico (after render.mjs)

The symbol: four face cards on Chartaab's card, night. Each face has two punched eyes; the one speaking (top right, the
end a reader reaches last in English and first in Persian) is orange and has its mouth open; the others wait in grey.
Three levels of detail: full (laid by hand, a little crooked, mouths and shadows), small (24 to 48 px: straight, eyes
only) and tiny (16 px: four tiles, one lit).
"""
from __future__ import annotations

import math
import re

from shapely import affinity
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

from cm import CHARTAAB, ENDORSE, ENDORSE_FA, INK, NIGHT, NIGHT_CARD, PAPER, SPEAK, WAIT, Manifest, Renders, n, svg, write
from letters import DESC, H, W, persian, word
from outline import shape_d, stroke_shape
from shape import Word

GUIDE = "#7C93C9"
TILE_BG = "#EDEEF1"   # behind the card on touch and web app icons


def path(geom, fill, extra=""):
    return f'<path d="{shape_d(geom)}" fill="{fill}" fill-rule="evenodd"{extra}/>'


def card_poly(S=1024, x=0, y=0, rk=.06, ck=.22, steps=10):
    r, c = S * rk, S * ck

    def quad(p0, p1, p2):
        return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1])
                for t in (i / steps for i in range(1, steps + 1))]
    pts = [(x + r, y), (x + S - c, y), (x + S, y + c), (x + S, y + S - r)]
    pts += quad((x + S, y + S - r), (x + S, y + S), (x + S - r, y + S))
    pts += [(x + r, y + S)]
    pts += quad((x + r, y + S), (x, y + S), (x, y + S - r))
    pts += [(x, y + r)]
    pts += quad((x, y + r), (x, y), (x + r, y))
    return Polygon(pts)


SPEAKER = 1                    # top right
ROTS = (-3, 2, 2.5, -2)


def face(t, cx, cy, speak=False, level="full", rot=0):
    tile = card_poly(t, cx - t / 2, cy - t / 2, rk=.1, ck=.2)
    if level != "tiny":
        er = t * (.075 if level == "full" else .1)
        ey = cy - t * (.06 if level == "full" else .02)
        holes = [Point(cx - t * .17, ey).buffer(er, quad_segs=16), Point(cx + t * .17, ey).buffer(er, quad_segs=16)]
        if level == "full":
            if speak:
                mouth = affinity.scale(Point(cx, cy + t * .14).buffer(1, quad_segs=24), t * .12, t * .09).intersection(box(cx - t, cy + t * .14, cx + t, cy + t))
            else:
                mouth = box(cx - t * .1, cy + t * .17, cx + t * .1, cy + t * .215)
            holes.append(mouth)
        tile = tile.difference(unary_union(holes))
    return affinity.rotate(tile, rot, origin=(cx, cy)) if rot else tile


def faces(S=1024, x0=0, y0=0, level="full"):
    """The four faces as [(shape, is_speaker)] inside an S square."""
    g = S * .035
    m = S * .12
    t = (S - 2 * m - g) / 2
    out = []
    for i in range(4):
        cx = x0 + m + (i % 2) * (t + g) + t / 2
        cy = y0 + m + S * .02 + (i // 2) * (t + g) + t / 2
        out.append((face(t, cx, cy, i == SPEAKER, level, ROTS[i] if level == "full" else 0), i == SPEAKER))
    return out


def symbol(S=1024, mode="color", level="full", x0=0, y0=0):
    """mode: color (night card, grey faces, the speaker orange) | mono (ink faces, no card) | mono-white | rim (color with a
    hairline rim, for dark grounds)."""
    fs = faces(S, x0, y0, level)
    if mode in ("mono", "mono-white"):
        return path(unary_union([f for f, _ in fs]), INK if mode == "mono" else PAPER)
    card = card_poly(S, x0, y0)
    out = path(card, NIGHT_CARD)
    if mode == "rim":
        out += path(card.difference(card.buffer(-S * .012)), "#34363E")
    for f, sp in fs:
        if level == "full":
            out += path(affinity.translate(f, 0, S * .012), "#000000", ' fill-opacity=".35"')
        out += path(f, SPEAK if sp else WAIT)
    return out


# ---------------------------------------------------------------- words

def latin_shape():
    wd = word()
    return unary_union([stroke_shape(s, W) for _, s, _, _, _ in wd["letters"]]), wd


def persian_shape():
    pcs, fw = persian()
    letters = unary_union([stroke_shape(p["strokes"], W) for p in pcs.values()])
    dots = unary_union([Point(x, y).buffer(W / 2 + 3, quad_segs=16) for p in pcs.values() for x, y in p["dots"]])
    return letters, dots, fw


SIDE = 400       # the card beside the word
GAP = 80


def horizontal(lang="en", mode="color"):
    """The card beside the name. In Persian the card stands on the right, where a reader starts."""
    word_col = PAPER if mode in ("white", "mono-white") else INK
    sym_mode = {"color": "color", "white": "rim", "mono": "mono", "mono-white": "mono-white"}[mode]
    y = -H + (H + DESC - SIDE) / 2 - 40
    if lang == "en":
        g, wd = latin_shape()
        b = g.bounds
        body = symbol(SIDE, sym_mode, x0=-SIDE - GAP, y0=y) + path(g, word_col)
        return body, (-SIDE - GAP, y, b[2], max(b[3], y + SIDE))
    letters, dots, fw = persian_shape()
    b = unary_union([letters, dots]).bounds
    dot_col = word_col if mode != "color" else SPEAK
    body = path(letters, word_col) + path(dots, dot_col) + symbol(SIDE, sym_mode, x0=b[2] + GAP, y0=y)
    return body, (b[0], min(b[1], y), b[2] + GAP + SIDE, max(b[3], y + SIDE))


def stacked(mode="color"):
    """The card above both names, for square spaces and anything bilingual."""
    word_col = PAPER if mode == "white" else INK
    g, wd = latin_shape()
    letters, dots, fw = persian_shape()
    bl = g.bounds
    k = .92
    fa_dy = 430
    fa_dx = (bl[2] - fw * k) / 2
    fa = unary_union([letters, dots])
    letters = affinity.translate(affinity.scale(letters, k, k, origin=(0, 0)), fa_dx, fa_dy)
    dots = affinity.translate(affinity.scale(dots, k, k, origin=(0, 0)), fa_dx, fa_dy)
    side = SIDE * 1.3
    sx = (bl[0] + bl[2]) / 2 - side / 2
    sy = -H - 110 - side
    body = (symbol(side, "rim" if mode == "white" else "color", x0=sx, y0=sy) + path(g, word_col) + path(letters, word_col)
            + path(dots, SPEAK if mode == "color" else word_col))
    bb = unary_union([g, letters, dots]).bounds
    return body, (min(bb[0], sx), sy, max(bb[2], sx + side), bb[3])


def wordmark(lang="en", color=INK, dot=None):
    if lang == "en":
        g, wd = latin_shape()
        b = g.bounds
        return path(g, color), (b[0], -H, b[2], DESC)
    letters, dots, fw = persian_shape()
    b = unary_union([letters, dots]).bounds
    return path(letters, color) + path(dots, dot or color), b


def chartaab_symbol():
    s = (CHARTAAB / "logo" / "chartaab-symbol-plain.svg").read_text(encoding="utf-8")
    return re.sub(r"<title>.*?</title>", "", s.split(">", 1)[1].rsplit("</svg>", 1)[0])


def endorsement(color=INK, size=58, lang="en"):
    text, font = (ENDORSE, "Alexandria[wght].ttf") if lang == "en" else (ENDORSE_FA, "Vazirmatn[wght].ttf")
    w = Word(font, text, size, {"wght": 500}, keep_dots=True)
    sym = size * 1.08
    gap = size * .42
    y = sym / 2 + size * .72 / 2
    if lang == "en":
        return (f'<g transform="scale({n(sym / 512)})">{chartaab_symbol()}</g>'
                f'<path transform="translate({n(sym + gap)} {n(y)})" d="{w.d}" fill="{color}"/>'), sym + gap + w.width, sym
    return (f'<path transform="translate(0 {n(y)})" d="{w.d}" fill="{color}"/>'
            f'<g transform="translate({n(w.width + gap)} 0) scale({n(sym / 512)})">{chartaab_symbol()}</g>'), sym + gap + w.width, sym


def endorsed(lang="en", mode="color"):
    body, (x0, y0, x1, y1) = horizontal(lang, mode)
    eb, ew, eh = endorsement(PAPER if mode == "white" else INK, lang=lang)
    ex = x0 if lang == "en" else x1 - ew
    body += f'<g transform="translate({n(ex)} {n(y1 + 80)})">{eb}</g>'
    return body, (min(x0, ex), y0, max(x1, ex + ew), y1 + 80 + eh)


def clear_space():
    body, (x0, y0, x1, y1) = horizontal("en")
    c = SIDE * .3     # one face's width
    g = (f'<rect x="{n(x0 - c)}" y="{n(y0 - c)}" width="{n(x1 - x0 + 2 * c)}" height="{n(y1 - y0 + 2 * c)}" fill="none" stroke="{GUIDE}" stroke-width="3" stroke-dasharray="12 8"/>'
         f'<rect x="{n(x0 - c)}" y="{n(y0)}" width="{n(c)}" height="{n(c)}" fill="{GUIDE}" fill-opacity=".2"/>')
    return body + g, (x0 - c - 20, y0 - c - 20, x1 + c + 20, y1 + c + 20)


def tile(S=512, scale=.72, level="full", bg=TILE_BG):
    side = S * scale
    o = (S - side) / 2
    return f'<rect width="{S}" height="{S}" fill="{bg}"/>' + symbol(side, level=level, x0=o, y0=o)


def main():
    m, r = Manifest("logo"), Renders("logo")

    def save(rel, body, b, label="CharMeet", w=1200, pad=40):
        x0, y0, x1, y1 = b
        vb = (x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad)
        write(rel, svg(w, w * vb[3] / vb[2], body, label, vb=" ".join(n(v) for v in vb)))

    def out(coll, rel, slug, name, desc, tags, png_w=None, bg=None):
        m.add(coll, rel, slug, name, desc, tags)
        if png_w:
            pr = rel.replace(".svg", ".png")
            r.add(rel, pr, png_w, bg)
            m.add(coll + "-png", pr, slug + "-png", name + ", PNG", f"{png_w} px wide" + (", transparent." if bg is None else "."), tags)

    for lang, ln in (("en", "English"), ("fa", "Persian")):
        for mode, nm, desc, bg in [("color", "", "The four faces beside the name drawn in Chartaab's pen.", None),
                                   ("white", ", on dark", "White name; the card gets a hairline rim so it holds its edge on dark.", NIGHT),
                                   ("mono", ", one colour", "One colour: the faces alone, the eyes punched through.", None)]:
            body, b = horizontal(lang, mode)
            suffix = "" if mode == "color" else f"-{mode}"
            rel = f"logo/charmeet-{lang}{suffix}.svg"
            save(rel, body, b, "CharMeet" if lang == "en" else "چارمیت")
            out("logo", rel, f"logo-{lang}{suffix}", f"Logo, {ln}{nm}", desc + (" In Persian the card stands on the right, where a reader starts." if lang == "fa" else ""), ["logo", lang, mode], 1600, bg)
    for mode, bg in (("color", None), ("white", NIGHT)):
        body, b = stacked(mode)
        rel = f"logo/charmeet-stacked{'' if mode == 'color' else '-white'}.svg"
        save(rel, body, b, "CharMeet, چارمیت")
        out("logo", rel, f"stacked{'' if mode == 'color' else '-white'}", "Stacked, both names" + ("" if mode == "color" else ", on dark"),
            "The faces above CharMeet and «چارمیت», for square spaces and anything bilingual.", ["logo", "stacked"], 1200, bg)
    for lang in ("en", "fa"):
        for mode, color, bg in (("ink", INK, None), ("white", PAPER, NIGHT)):
            body, b = wordmark(lang, color, SPEAK if mode == "ink" and lang == "fa" else color)
            save(f"logo/charmeet-wordmark-{lang}-{mode}.svg", body, b, "CharMeet" if lang == "en" else "چارمیت")
            out("logo", f"logo/charmeet-wordmark-{lang}-{mode}.svg", f"wordmark-{lang}-{mode}", f"Wordmark, {'English' if lang == 'en' else 'Persian'}, {mode}",
                "The name alone." + (" «چا» and «ر» are Chartaab's own." if lang == "fa" else " Char is Chartaab's own four letters."), ["logo", "wordmark", lang], 1600, bg)
    for lang in ("en", "fa"):
        for mode, bg in (("color", None), ("white", NIGHT)):
            body, b = endorsed(lang, mode)
            rel = f"logo/charmeet-endorsed-{lang}{'' if mode == 'color' else '-white'}.svg"
            save(rel, body, b, "CharMeet, a Chartaab product", pad=50)
            out("logo", rel, f"endorsed-{lang}{'' if mode == 'color' else '-white'}", f"With the Chartaab line, {'English' if lang == 'en' else 'Persian'}" + ("" if mode == "color" else ", on dark"),
                "For sign-in, the README, documents.", ["logo", "endorsed", lang], 1600, bg)
    body, b = clear_space()
    save("logo/charmeet-clear-space.svg", body, b, "Clear space", pad=0)
    out("logo", "logo/charmeet-clear-space.svg", "clear-space", "Clear space", "Keep one face's width clear on every side.", ["logo", "rules"], 1600, "#FFFFFF")

    for slug, mode, level, name, desc, bg in [
        ("symbol", "color", "full", "Symbol", "Four faces on the night card; the one speaking is orange, its mouth open.", None),
        ("symbol-small", "color", "small", "Symbol, small", "Straight, eyes only: for 24 to 48 px.", None),
        ("symbol-tiny", "color", "tiny", "Symbol, tiny", "Four tiles, one lit: for 16 px.", None),
        ("symbol-on-dark", "rim", "full", "Symbol, on dark", "With a hairline rim, so the card keeps its edge on dark grounds.", NIGHT),
        ("symbol-mono", "mono", "full", "Symbol, one colour", "The faces alone in ink.", None),
        ("symbol-mono-white", "mono-white", "full", "Symbol, one colour, white", "The faces alone in white.", NIGHT)]:
        write(f"logo/charmeet-{slug}.svg", svg(512, 512, symbol(1024, mode, level), "CharMeet", vb="0 0 1024 1024"))
        out("logo", f"logo/charmeet-{slug}.svg", slug, name, desc, ["logo", "symbol"], 1024, bg)

    write("icons/app/symbol.svg", svg(512, 512, symbol(1024, level="small"), "CharMeet", vb="0 0 1024 1024"))
    write("icons/app/symbol-full.svg", svg(512, 512, symbol(1024), "CharMeet", vb="0 0 1024 1024"))
    write("icons/app/favicon.svg", svg(32, 32, symbol(1024, level="small"), "CharMeet", vb="0 0 1024 1024"))
    write("icons/app/favicon-tiny.svg", svg(16, 16, symbol(1024, level="tiny"), "CharMeet", vb="0 0 1024 1024"))
    write("icons/app/apple-touch-icon.svg", svg(180, 180, tile(180, .74), "CharMeet"))
    write("icons/app/icon-512.svg", svg(512, 512, tile(512, .72), "CharMeet"))
    write("icons/app/maskable-512.svg", svg(512, 512, tile(512, .56), "CharMeet"))
    for src, png, px in [("icons/app/apple-touch-icon.svg", "icons/app/apple-touch-icon.png", 180), ("icons/app/icon-512.svg", "icons/app/icon-512.png", 512),
                         ("icons/app/icon-512.svg", "icons/app/icon-192.png", 192), ("icons/app/maskable-512.svg", "icons/app/maskable-512.png", 512),
                         ("icons/app/favicon-tiny.svg", "icons/app/favicon-16.png", 16), ("icons/app/favicon.svg", "icons/app/favicon-32.png", 32),
                         ("icons/app/favicon.svg", "icons/app/favicon-48.png", 48)]:
        r.add(src, png, px, None)
    import json
    write("icons/app/site.webmanifest", json.dumps({
        "name": "CharMeet", "short_name": "CharMeet", "description": "A self-hosted meeting workspace by CharTaab.",
        "id": "/home", "start_url": "/home", "scope": "/", "display": "standalone", "background_color": "#121316", "theme_color": "#121316",
        "icons": [{"src": "/brand/icon-192.png", "sizes": "192x192", "type": "image/png"},
                  {"src": "/brand/icon-512.png", "sizes": "512x512", "type": "image/png"},
                  {"src": "/brand/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]}, indent=2) + "\n")
    for rel, slug, name, desc in [("icons/app/symbol.svg", "app-symbol", "In-app symbol", "The small faces beside the name in the app (public/brand/symbol.svg)."),
                                  ("icons/app/favicon.svg", "favicon-svg", "Favicon, SVG", "Eyes, no mouths, so it reads at 32 px."),
                                  ("icons/app/favicon.ico", "favicon-ico", "Favicon, ICO", "16, 32 and 48 px in one file."),
                                  ("icons/app/apple-touch-icon.png", "apple-touch-icon", "Apple touch icon", "180 px: the night card on a light tile."),
                                  ("icons/app/icon-512.png", "pwa-512", "Web app icon, 512", "For the web app manifest."),
                                  ("icons/app/icon-192.png", "pwa-192", "Web app icon, 192", "For the web app manifest."),
                                  ("icons/app/maskable-512.png", "maskable-512", "Maskable icon, 512", "Everything inside the safe zone."),
                                  ("icons/app/site.webmanifest", "webmanifest", "Web app manifest", "For public/: name, colours, icons.")]:
        m.add("app-icons", rel, slug, name, desc, ["icon"])
    m.save()
    r.save()


def pack_ico():
    from PIL import Image
    from cm import ROOT
    big = Image.open(ROOT / "icons/app/favicon-48.png").convert("RGBA")
    imgs = [Image.open(ROOT / f"icons/app/favicon-{px}.png").convert("RGBA") for px in (16, 32)]
    big.save(ROOT / "icons/app/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)], append_images=imgs)
    print("icons/app/favicon.ico")


if __name__ == "__main__":
    import sys
    pack_ico() if sys.argv[1:] == ["ico"] else main()
