"""Art: the sign-in panel, the GitHub social preview and the README headers.

    python art.py -> art/*.svg, github/*.svg, build/jobs/art.json, build/manifest/art.json

A room of face cards in the dark, laid by hand; a few of them are talking, lit in the speaking orange.
"""
from __future__ import annotations

import random

from shapely import affinity

from cm import INK, NIGHT, PAPER, SPEAK, Manifest, Renders, n, svg, write
from logo import face, horizontal, path, stacked
from shape import Word


def crowd(w, h, t, x0=0, y0=0, seed=7, speakers=((2, 3), (5, 1), (4, 6)), dark=True, gap=None):
    """A grid of face cards filling w × h. speakers: (col, row) of the ones talking."""
    rnd = random.Random(seed)
    g = gap or t * .2
    cols, rows = int(w / (t + g)) + 1, int(h / (t + g)) + 1
    grey = "#2C2E35" if dark else "#DADCE1"
    out = ""
    for r in range(rows):
        for c in range(cols):
            cx = x0 + c * (t + g) + t / 2 + (t * .5 if r % 2 else 0) - t * .25
            cy = y0 + r * (t + g) + t / 2
            sp = (c, r) in speakers
            f = face(t, cx, cy, sp, "full", rnd.uniform(-4, 4))
            out += path(affinity.translate(f, 0, t * .03), "#000", ' fill-opacity=".35"') + path(f, SPEAK if sp else grey)
    return out


def fade(fid, x0, y0, w, h, stops, horizontal_=False):
    st = "".join(f'<stop offset="{o}" stop-color="#fff" stop-opacity="{a}"/>' for o, a in stops)
    dirn = 'x1="0" y1="0" x2="1" y2="0"' if horizontal_ else 'x1="0" y1="0" x2="0" y2="1"'
    return (f'<linearGradient id="{fid}g" {dirn}>{st}</linearGradient>'
            f'<mask id="{fid}" maskUnits="userSpaceOnUse" x="{x0}" y="{y0}" width="{w}" height="{h}"><rect x="{x0}" y="{y0}" width="{w}" height="{h}" fill="url(#{fid}g)"/></mask>')


def text(t, size, color, x, y, wght=500, font="IBMPlexSans[wdth,wght].ttf"):
    wd = Word(font, t, size, {"wght": wght, **({"wdth": 100} if "Plex" in font else {})}, keep_dots=True)
    return f'<path transform="translate({n(x)} {n(y)})" d="{wd.d}" fill="{color}"/>', wd.width


def panel(w=720, h=900):
    body = f'<rect width="{w}" height="{h}" fill="{NIGHT}"/><g mask="url(#pf)">{crowd(w + 80, h + 80, 96, -40, -20, speakers=((2, 6), (5, 4), (1, 8)))}</g>'
    return svg(w, h, body, "", defs=fade("pf", 0, 0, w, h, [(0, 0), (.36, 0), (.62, .85), (1, 1)]))


def social(w=1280, h=640):
    body, (bx0, by0, bx1, by1) = stacked("white")
    k = 330 / (by1 - by0)
    cx = 300
    logo = f'<g transform="translate({n(cx - (bx0 + bx1) / 2 * k)} {n(110 - by0 * k)}) scale({n(k)})">{body}</g>'
    t1, tw = text("Meetings on your own server", 30, "#F1F1F3", 0, 0)
    t1 = t1.replace('translate(0 0)', f'translate({n(cx - tw / 2)} 520)')
    defs = fade("sm", 600, 0, 680, h, [(0, 0), (.4, 1)], horizontal_=True)
    return svg(w, h, f'<rect width="{w}" height="{h}" fill="{NIGHT}"/><g mask="url(#sm)">{crowd(720, h + 60, 100, 600, -30, speakers=((2, 2), (4, 4), (1, 5)))}</g>{logo}{t1}', "CharMeet", defs=defs)


def readme(theme="light", w=1280, h=320):
    bg, fg, mut = (PAPER, INK, "#62646C") if theme == "light" else (NIGHT, "#F1F1F3", "#A4A6AD")
    body, (bx0, by0, bx1, by1) = horizontal("en", "color" if theme == "light" else "white")
    k = 420 / (bx1 - bx0)
    logo = f'<g transform="translate(64 {n(92 - by0 * k)}) scale({n(k)}) translate({n(-bx0)} 0)">{body}</g>'
    t1, _ = text("Meetings on your own server, in Persian and English", 24, mut, 64, 250)
    defs = fade("rm", w - 460, 0, 460, h, [(0, 0), (.5, 1)], horizontal_=True)
    return svg(w, h, f'<rect width="{w}" height="{h}" fill="{bg}"/><g mask="url(#rm)">{crowd(460, h + 40, 78, w - 460, -20, dark=theme == "dark", speakers=((2, 1), (4, 2)))}</g>{logo}{t1}', "CharMeet", defs=defs)


def main():
    m, r = Manifest("art"), Renders("art")
    write("art/sign-in-panel.svg", panel())
    r.add("art/sign-in-panel.svg", "art/sign-in-panel.png", 1440, None)
    m.add("art", "art/sign-in-panel.svg", "sign-in-panel", "Sign-in panel", "A room of face cards in the dark, a few talking; plain night at the top for the headline.", ["art"])
    m.add("art", "art/sign-in-panel.png", "sign-in-panel-png", "Sign-in panel, PNG", "1440 px wide.", ["art"])
    write("github/social-preview.svg", social())
    r.add("github/social-preview.svg", "github/social-preview.png", 1280, None)
    m.add("github", "github/social-preview.png", "social-preview", "GitHub social preview", "1280 × 640: Settings → Social preview.", ["github"])
    for t in ("light", "dark"):
        write(f"github/readme-header-{t}.svg", readme(t))
        r.add(f"github/readme-header-{t}.svg", f"github/readme-header-{t}.png", 1280, None)
        m.add("github", f"github/readme-header-{t}.png", f"readme-header-{t}", f"README header, {t}", "1280 × 320, for a <picture> with prefers-color-scheme.", ["github"])
    m.save()
    r.save()


if __name__ == "__main__":
    main()
