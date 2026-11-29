"""CharMeet's icon set: 24 px grid, 1.75 strokes with round ends, outlined to plain shapes.

The signature: people are face cards. A head is Chartaab's card, its top-right corner clipped, never a circle, so every
person in the interface is one of the four faces. Where one shape lies in front of another (a group, a slash), the one
behind stops a gap short.

    python icons.py -> icons/svg/*.svg, icons/icons.svg (sprite, ids cm-*), icons/icons.tsx, icons/lucide-map.md,
                       icons/preview.svg, build/manifest/icons.json
"""
from __future__ import annotations

import math

from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

from cm import INK, Manifest, Renders, n, svg, write
from outline import shape_d, stroke_shape

SW = 1.75
GAP = 1.4


def L(x1, y1, x2, y2):
    return [("M", x1, y1), ("L", x2, y2)]


def P(*pts, closed=False):
    s_ = [("M", *pts[0])] + [("L", *p) for p in pts[1:]]
    return s_ + [("L", *pts[0])] if closed else s_


def C(cx, cy, r):
    return [("A", cx, cy, r, 0, 360)]


def ARC(cx, cy, r, a0, a1):
    return [("A", cx, cy, r, a0, a1)]


def RR(x, y, w, h, r):
    return [("M", x + r, y), ("L", x + w - r, y), ("A", x + w - r, y + r, r, -90, 0), ("L", x + w, y + h - r), ("A", x + w - r, y + h - r, r, 0, 90),
            ("L", x + r, y + h), ("A", x + r, y + h - r, r, 90, 180), ("L", x, y + r), ("A", x + r, y + r, r, 180, 270)]


def CARD(x, y, w, h, r=1.4, c=None):
    """Chartaab's card: rounded, the top-right corner clipped."""
    c = min(w, h) * .32 if c is None else c
    return [("M", x + r, y), ("L", x + w - c, y), ("L", x + w, y + c), ("L", x + w, y + h - r), ("A", x + w - r, y + h - r, r, 0, 90),
            ("L", x + r, y + h), ("A", x + r, y + h - r, r, 90, 180), ("L", x, y + r), ("A", x + r, y + r, r, 180, 270)]


def CU(*segs):
    return list(segs)


def s(*strokes, lvl=0):
    return ("s", list(strokes), lvl)


def dot(cx, cy, r=1.1, lvl=0):
    return ("f", Point(cx, cy).buffer(r, quad_segs=16), lvl)


def fill(geom, lvl=0):
    return ("f", geom, lvl)


def knock(geom):
    return ("k", geom, 0)


def head(cx, cy, size):
    return CARD(cx - size / 2, cy - size / 2, size, size, r=1.2, c=size * .34)


def shoulders(cx, by, w, foot=20.5):
    return CU(("M", cx - w, foot), ("C", cx - w + .6, by + 2.2, cx - w * .45, by, cx, by), ("C", cx + w * .45, by, cx + w - .6, by + 2.2, cx + w, foot))


def person(cx=12, hy=7.6, hs=6.4, by=14.6, w=7):
    return [head(cx, hy, hs), shoulders(cx, by, w)]


SHIELD = CU(("M", 12, 3.5), ("L", 19, 6), ("L", 19, 11.5), ("C", 19, 15.9, 16, 19.2, 12, 20.5), ("C", 8, 19.2, 5, 15.9, 5, 11.5), ("L", 5, 6), ("L", 12, 3.5))
EYE = CU(("M", 2.5, 12), ("C", 4.6, 7.8, 8, 5.5, 12, 5.5), ("C", 16, 5.5, 19.4, 7.8, 21.5, 12), ("C", 19.4, 16.2, 16, 18.5, 12, 18.5), ("C", 8, 18.5, 4.6, 16.2, 2.5, 12))
CAL = [RR(4, 5.5, 16, 14.5, 2), L(4, 10, 20, 10), L(8.5, 3.5, 8.5, 7.5), L(15.5, 3.5, 15.5, 7.5)]
CAM = [RR(3, 7, 12.5, 10, 2.2), CU(("M", 15.5, 10.4), ("L", 20.5, 7.6), ("L", 20.5, 16.4), ("L", 15.5, 13.6))]
MIC = [RR(9, 3, 6, 11, 3), CU(("M", 5.5, 11), ("A", 12, 11, 6.5, 180, 0)), L(12, 17.5, 12, 21)]
DOOR = [P((5, 21), (5, 3.5), (15, 3.5), (15, 21)), L(3, 21, 21, 21)]


def wedge(cx, cy, r, frac):
    pts = [(cx, cy)] + [(cx + r * math.sin(2 * math.pi * frac * i / 40), cy - r * math.cos(2 * math.pi * frac * i / 40)) for i in range(41)]
    return Polygon(pts)


ICONS = {
    # navigation
    "overview": ("Overview", "LayoutGrid", [s(CARD(3.5, 3.5, 7.5, 7.5), CARD(3.5, 13, 7.5, 7.5), CARD(13, 13, 7.5, 7.5)),
                                            fill(Polygon([(14.4, 3.5), (18.3, 3.5), (20.5, 5.7), (20.5, 9.6), (19.6, 11), (14.4, 11), (13, 9.6), (13, 4.9)]))]),
    "calendar": ("Calendar", "CalendarDays (nav)", [s(*CAL)]),
    "settings": ("Settings", "Settings2", [s(L(4, 7, 12.5, 7), L(17.5, 7, 20, 7), C(15, 7, 2.2), L(4, 17, 6.5, 17), L(11.5, 17, 20, 17), C(9, 17, 2.2))]),
    "admin": ("Administration", "ShieldCheck (nav)", [s(SHIELD, P((9, 12), (11.2, 14.2), (15, 10.2)))]),
    "sign-out": ("Sign out", "LogOut", [s(P((10, 4), (5, 4), (5, 20), (10, 20)), L(9.5, 12, 20, 12), P((16.5, 8.5), (20, 12), (16.5, 15.5)))]),
    "menu": ("Menu", "Menu", [s(L(4, 7, 20, 7), L(4, 12, 20, 12), L(4, 17, 20, 17))]),
    "close": ("Close", "X", [s(L(6, 6, 18, 18), L(18, 6, 6, 18))]),
    "search": ("Search", "Search", [s(C(10.5, 10.5, 6.5), L(15.3, 15.3, 20, 20))]),
    "plus": ("Add", "Plus", [s(L(12, 5, 12, 19), L(5, 12, 19, 12))]),
    "check": ("Done", "", [s(P((5, 12.5), (10, 17.5), (19, 7)))]),
    "chevron-left": ("Previous", "ChevronLeft", [s(P((15, 6), (9, 12), (15, 18)))]),
    "chevron-right": ("Next", "ChevronRight", [s(P((9, 6), (15, 12), (9, 18)))]),
    "chevron-down": ("Open", "", [s(P((6, 9), (12, 15), (18, 9)))]),
    "arrow-right": ("Go", "ArrowRight", [s(L(4, 12, 20, 12), P((14, 6), (20, 12), (14, 18)))]),
    "open": ("Open in the app", "ArrowUpRight", [s(L(7, 17, 17, 7), P((9, 7), (17, 7), (17, 15)))]),
    "more": ("More actions", "", [dot(5.5, 12, 1.6), dot(12, 12, 1.6), dot(18.5, 12, 1.6)]),
    # meetings
    "meeting-new": ("New meeting", "Plus (New meeting)", [s(*CAM), s(L(9.25, 9.5, 9.25, 14.5), L(6.75, 12, 11.75, 12))]),
    "instant": ("Meet now", "Video (instant)", [s(*CAM), fill(Polygon([(9.6, 8.6), (7, 12.4), (9.2, 12.4), (8.6, 15.4), (11.6, 11.4), (9.4, 11.4), (10.2, 8.6)]))]),
    "schedule": ("Schedule a meeting", "CalendarPlus", [s(*CAL, L(12, 12.5, 12, 17.5), L(9.5, 15, 14.5, 15))]),
    "calendar-file": ("Calendar file", "CalendarDays (.ics)", [s(RR(5, 5.5, 14, 14.5, 2), L(8.5, 3.5, 8.5, 7.5), L(15.5, 3.5, 15.5, 7.5), L(12, 10, 12, 16.5), P((9.5, 14), (12, 16.5), (14.5, 14)))]),
    "cancel-meeting": ("Cancel meeting", "", [s(*CAL), s(L(9.5, 12.5, 14.5, 17.5), L(14.5, 12.5, 9.5, 17.5))]),
    "clock": ("Time", "Clock3", [s(C(12, 12, 8), P((12, 7.5), (12, 12), (15, 14)))]),
    "time-zone": ("Time zone", "Globe2 (zone)", [s(C(12, 12, 8.5), L(3.5, 12, 20.5, 12), CU(("M", 12, 3.5), ("C", 14.5, 6.1, 15.7, 8.9, 15.7, 12), ("C", 15.7, 15.1, 14.5, 17.9, 12, 20.5), ("C", 9.5, 17.9, 8.3, 15.1, 8.3, 12), ("C", 8.3, 8.9, 9.5, 6.1, 12, 3.5)))]),
    "language": ("Language", "Globe2 (language)", [s(P((3, 19.5), (7, 6.5), (11, 19.5)), L(4.5, 15, 9.5, 15),
                                                     CU(("M", 21, 10), ("L", 21, 13), ("A", 18.8, 13, 2.2, 0, 90), ("L", 15.2, 15.2), ("A", 15.2, 13, 2.2, 90, 180), ("L", 13, 11.8))), dot(17.6, 18.6, 1.15)]),
    "link": ("Meeting link", "Link", [s(CU(("M", 10, 14), ("C", 11.5, 15.6, 14.1, 15.6, 15.7, 14), ("L", 18.7, 11), ("C", 20.3, 9.4, 20.3, 6.8, 18.7, 5.3), ("C", 17.1, 3.7, 14.5, 3.7, 13, 5.3), ("L", 12, 6.3)),
                                            CU(("M", 14, 10), ("C", 12.5, 8.4, 9.9, 8.4, 8.3, 10), ("L", 5.3, 13), ("C", 3.7, 14.6, 3.7, 17.2, 5.3, 18.7), ("C", 6.9, 20.3, 9.5, 20.3, 11, 18.7), ("L", 12, 17.7)))]),
    "copy": ("Copy", "Link (copy)", [s(RR(9, 9, 11, 11, 2), lvl=1), s(RR(4, 4, 11, 11, 2))]),
    "rotate-link": ("Rotate link", "", [s(CU(("M", 19.5, 12), ("A", 12, 12, 7.5, 0, -150))), s(P((19.8, 6.3), (19.5, 12), (14, 11)), CU(("M", 4.5, 12), ("A", 12, 12, 7.5, 180, 30)), P((4.2, 17.7), (4.5, 12), (10, 13)))]),
    "video": ("Camera", "Video", [s(*CAM)]),
    "video-off": ("Camera off", "VideoOff", [s(*CAM), s(L(3.5, 3.5, 20.5, 20.5), lvl=1)]),
    "mic": ("Microphone", "", [s(*MIC)]),
    "mic-off": ("Microphone off", "", [s(*MIC), s(L(4, 4, 20, 20), lvl=1)]),
    "screen": ("Share screen", "Monitor (share)", [s(RR(3, 4.5, 18, 12, 2), L(9, 20.5, 15, 20.5), L(12, 16.5, 12, 20.5), L(12, 13.5, 12, 7.5), P((9.2, 10.2), (12, 7.4), (14.8, 10.2)))]),
    "hand": ("Raise hand", "", [s(CU(("M", 8, 13), ("L", 8, 6), ("C", 8, 4.6, 10.2, 4.6, 10.2, 6), ("L", 10.2, 11.5)), CU(("M", 10.2, 10.5), ("L", 10.2, 4.8), ("C", 10.2, 3.4, 12.4, 3.4, 12.4, 4.8), ("L", 12.4, 11)),
                                          CU(("M", 12.4, 10.5), ("L", 12.4, 5.8), ("C", 12.4, 4.4, 14.6, 4.4, 14.6, 5.8), ("L", 14.6, 11.5)), CU(("M", 14.6, 11), ("L", 14.6, 8.2), ("C", 14.6, 6.8, 16.8, 6.8, 16.8, 8.2), ("L", 16.8, 14.5), ("C", 16.8, 18.4, 14.3, 21, 11.5, 21), ("C", 8.6, 21, 7.3, 19.4, 5.5, 16.5), ("L", 4.6, 15), ("C", 3.9, 13.8, 5.6, 12.7, 6.5, 13.7), ("L", 8, 15.3)))]),
    "leave": ("Leave", "", [s(CU(("M", 3, 13.5), ("C", 7.8, 9.3, 16.2, 9.3, 21, 13.5), ("L", 19.6, 16.4), ("L", 16.2, 15.2), ("L", 15.8, 12.8), ("C", 13.3, 12, 10.7, 12, 8.2, 12.8), ("L", 7.8, 15.2), ("L", 4.4, 16.4), ("L", 3, 13.5)))]),
    "chat": ("Chat", "", [s(CU(("M", 6, 4.5), ("L", 15.5, 4.5), ("L", 20, 9), ("L", 20, 15), ("A", 18.5, 15, 1.5, 0, 90), ("L", 10, 16.5), ("L", 6, 20), ("L", 6, 16.5), ("L", 5.5, 16.5), ("A", 5.5, 15, 1.5, 90, 180), ("L", 4, 6), ("A", 5.5, 6, 1.5, 180, 270)))]),
    "record": ("Recording", "", [s(C(12, 12, 8)), dot(12, 12, 3.8)]),
    "door": ("Waiting room", "", [s(*DOOR, P((5, 3.5), (12.5, 5.5), (12.5, 20.8)), lvl=0), dot(10.6, 12.6, 1)]),
    "let-in": ("Let in", "", [s(*DOOR), s(L(8, 12.5, 20, 12.5), P((16.5, 9), (20, 12.5), (16.5, 16)), lvl=1)]),
    "deny": ("Deny entry", "", [s(*DOOR), s(C(17, 12.5, 4), L(14.3, 15.2, 19.7, 9.8), lvl=1)]),
    # people
    "person": ("Account", "", [s(*person())]),
    "people": ("Participants", "", [s(*person(12, 8.4, 6, 15.2, 5.6), lvl=1), s(head(5.2, 9.8, 4.4), CU(("M", 1.8, 18.5), ("C", 2.2, 15.9, 3.6, 14.4, 5.4, 14.4))),
                                                                       s(head(18.8, 9.8, 4.4), CU(("M", 22.2, 18.5), ("C", 21.8, 15.9, 20.4, 14.4, 18.6, 14.4)))]),
    "person-add": ("Add a person", "UserPlus", [s(head(10, 7.6, 6.2), CU(("M", 3, 20.5), ("C", 3.7, 16.6, 6.5, 14.6, 10, 14.6), ("C", 11.4, 14.6, 12.6, 14.9, 13.6, 15.5))), s(L(18.5, 13, 18.5, 20), L(15, 16.5, 22, 16.5))]),
    "person-remove": ("Remove a person", "", [s(head(10, 7.6, 6.2), CU(("M", 3, 20.5), ("C", 3.7, 16.6, 6.5, 14.6, 10, 14.6), ("C", 11.4, 14.6, 12.6, 14.9, 13.6, 15.5)), L(15.5, 16.5, 21.5, 16.5))]),
    "guest": ("Guest", "", [s(*[L(x0, y0, x1, y1) for x0, y0, x1, y1 in ((9.4, 4.4, 11.4, 4.4), (13.6, 4.4, 14.8, 5.6), (15.6, 7.2, 15.6, 9), (15.6, 11, 13.6, 11), (11.4, 11, 9.6, 11), (8.4, 9.6, 8.4, 7.6), (8.4, 5.8, 8.6, 4.8))],
                                   shoulders(12, 14.6, 7))]),
    "host": ("Host", "", [s(*person(10, 7.8, 6.2, 14.6, 6.6)), fill(Polygon([(18.5 + 3.6 * math.sin(math.radians(36 * i)) * (1 if i % 2 == 0 else .45), 6.5 - 3.6 * math.cos(math.radians(36 * i)) * (1 if i % 2 == 0 else .45)) for i in range(10)]))]),
    "co-host": ("Co-host", "", [s(*person(13.5, 8.4, 6, 15.2, 6), lvl=1), s(head(6, 9.8, 4.6), CU(("M", 2.4, 19), ("C", 2.8, 16.2, 4.3, 14.6, 6.2, 14.6)))]),
    # account and safety
    "key": ("Password", "KeyRound", [s(C(7.5, 15.5, 3.6), L(10.1, 13, 20, 3.5), L(17, 6.5, 19.5, 9), L(14.4, 9, 16.4, 11))]),
    "lock": ("Private", "", [s(RR(5, 10.5, 14, 10, 2), CU(("M", 8.5, 10.5), ("L", 8.5, 8), ("A", 12, 8, 3.5, 180, 360), ("L", 15.5, 10.5))), dot(12, 15.5, 1.3)]),
    "authenticator": ("Two-factor authentication", "ShieldCheck (2FA)", [s(RR(7, 3, 10, 18, 2.2), L(11, 17.6, 13, 17.6)), dot(9.8, 10.5, 1), dot(12, 10.5, 1), dot(14.2, 10.5, 1)]),
    "qr": ("Scan a code", "", [s(RR(4, 4, 6, 6, 1), RR(14, 4, 6, 6, 1), RR(4, 14, 6, 6, 1)), dot(15, 15, 1.1), dot(19, 15, 1.1), dot(17, 17, 1.1), dot(15, 19, 1.1), dot(19, 19, 1.1)]),
    "eye": ("Show password", "", [s(EYE, C(12, 12, 3))]),
    "eye-off": ("Hide password", "", [s(EYE, C(12, 12, 3)), s(L(4, 4, 20, 20), lvl=1)]),
    "download": ("Download", "", [s(L(12, 4, 12, 15), P((7.5, 10.5), (12, 15), (16.5, 10.5)), L(5, 19.5, 19, 19.5))]),
    "connection": ("MCP connections", "", [s(L(9, 3, 9, 7), L(15, 3, 15, 7), CU(("M", 6, 7), ("L", 18, 7), ("L", 18, 10), ("C", 18, 13.3, 15.3, 16, 12, 16), ("C", 8.7, 16, 6, 13.3, 6, 10), ("L", 6, 7)), L(12, 16, 12, 21))]),
    # appearance
    "sun": ("Light", "", [s(C(12, 12, 4), *[L(12 + 6.8 * c, 12 + 6.8 * d, 12 + 8.8 * c, 12 + 8.8 * d) for c, d in [(1, 0), (-1, 0), (0, 1), (0, -1), (.707, .707), (-.707, .707), (.707, -.707), (-.707, -.707)]])]),
    "moon": ("Dark", "", [s(CU(("M", 20, 14.6), ("C", 18.9, 18, 15.7, 20.4, 12, 20.4), ("C", 7.4, 20.4, 3.6, 16.6, 3.6, 12), ("C", 3.6, 8.3, 6, 5.1, 9.4, 4), ("C", 8.3, 9.8, 12.9, 15.6, 20, 14.6)))]),
    "theme-system": ("Follow the system", "Monitor (theme)", [s(C(12, 12, 8)), fill(wedge(12, 12, 8, .5))]),
    # feedback: four different marks, so a message never relies on colour
    "info": ("Information", "AlertCircle (info)", [s(C(12, 12, 8), L(12, 11, 12, 16)), dot(12, 8.2, 1.15)]),
    "success": ("Done, saved", "AlertCircle (success)", [s(C(12, 12, 8), P((8.4, 12.3), (11, 14.9), (15.8, 9.6)))]),
    "warning": ("Warning", "", [s(CU(("M", 12, 4.2), ("L", 20.8, 19.5), ("L", 3.2, 19.5), ("L", 12, 4.2)), L(12, 10, 12, 14)), dot(12, 16.8, 1.1)]),
    "error": ("Error", "AlertCircle (error)", [s(C(12, 12, 8), L(9.2, 9.2, 14.8, 14.8), L(14.8, 9.2, 9.2, 14.8))]),
}


def build(elements):
    layers = {}
    for kind, data, lvl in elements:
        if kind == "s":
            g = stroke_shape(data, SW, step=.25, res=12)
            cut = stroke_shape(data, SW + 2 * GAP, step=.25, res=12)
        elif kind == "f":
            g, cut = data, data.buffer(GAP)
        else:
            continue
        layers.setdefault(lvl, []).append((g, cut))
    out = []
    for lvl in sorted(layers):
        for g, _ in layers[lvl]:
            above = [c for l2 in layers if l2 > lvl for _, c in layers[l2]]
            out.append(g.difference(unary_union(above)) if above else g)
    geom = unary_union(out)
    for kind, data, _ in elements:
        if kind == "k":
            geom = geom.difference(data)
    return geom.simplify(.02)


def main():
    m, r = Manifest("icons"), Renders("icons")
    sprite, names = [], []
    for name, (label, lucide, els) in ICONS.items():
        d = shape_d(build(els))
        write(f"icons/svg/{name}.svg", svg(24, 24, f'<path d="{d}" fill="currentColor" fill-rule="evenodd"/>', label))
        sprite.append(f'<symbol id="cm-{name}" viewBox="0 0 24 24"><path d="{d}" fill="currentColor" fill-rule="evenodd"/></symbol>')
        names.append(name)
        m.add("icons", f"icons/svg/{name}.svg", name, label, f"Replaces lucide {lucide}." if lucide else "New: for the redesigned screens.", ["icon"])
    write("icons/icons.svg", '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">\n' + "\n".join(sprite) + "\n</svg>\n")
    union = " | ".join(f'"{x}"' for x in names)
    write("icons/icons.tsx", f"""// CharMeet's icons, from the sprite at /brand/icons.svg (copy brand/icons/icons.svg to apps/portal/public/brand/).
// Generated by brand/build/icons.py. Decorative by default; pass a label when the icon is the only content of a control.
// Directional icons (chevrons, arrows) take the existing .directional class so they flip in Persian.
export type IconName = {union};

export function Icon({{ name, size = 18, label, className }}: {{ name: IconName; size?: number; label?: string; className?: string }}) {{
  return (
    <svg width={{size}} height={{size}} className={{className}} role={{label ? "img" : undefined}} aria-label={{label}} aria-hidden={{label ? undefined : true}} focusable="false">
      <use href={{`/brand/icons.svg#cm-${{name}}`}} />
    </svg>
  );
}}
""")
    rows = "\n".join(f"| `{lu}` | `{nm}` | {lab} |" for nm, (lab, lu, _) in ICONS.items() if lu)
    new = ", ".join(f"`{nm}`" for nm, (lab, lu, _) in ICONS.items() if not lu)
    write("icons/lucide-map.md", f"""# Lucide to CharMeet

Every lucide icon the portal uses today, and the CharMeet icon that replaces it. Where one lucide icon meant several things
(AlertCircle for information, success and errors; CalendarDays for four things; ShieldCheck for administration and
two-factor; Link for opening and copying; Globe2 for time zone and language), each meaning has its own icon.

| lucide | CharMeet | Means |
|---|---|---|
{rows}

New, for the redesigned screens: {new}.

Sizes: 18 px in rows and buttons, 20 px in the sidebar and the call's controls, 24 px in empty states. Icons take the colour
of their text. Chevrons and arrows flip in Persian (`.directional`); camera, microphone, clock and the faces don't.
""")
    cols, cell = 8, 96
    rows_n = -(-len(names) // cols)
    body = f'<rect width="{cols * cell}" height="{rows_n * cell}" fill="#fff"/>'
    for i, name in enumerate(names):
        x, y = (i % cols) * cell, (i // cols) * cell
        d = shape_d(build(ICONS[name][2]))
        body += f'<g transform="translate({x + cell / 2 - 18} {y + 16}) scale(1.5)"><path d="{d}" fill="{INK}" fill-rule="evenodd"/></g>'
        body += f'<text x="{x + cell / 2}" y="{y + cell - 14}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#62646C">{name}</text>'
    write("icons/preview.svg", svg(cols * cell, rows_n * cell, body, "CharMeet icons"))
    r.add("icons/preview.svg", "icons/preview.png", cols * cell * 2, "#FFFFFF")
    for rel, slug, name, desc in [("icons/icons.svg", "sprite", "Icon sprite", "Every icon as a <symbol id=\"cm-name\">, for apps/portal/public/brand/."),
                                  ("icons/icons.tsx", "icons-tsx", "icons.tsx", "A React <Icon name> that reads the sprite."),
                                  ("icons/lucide-map.md", "lucide-map", "Lucide map", "Each lucide icon the portal uses and its replacement."),
                                  ("icons/preview.png", "preview", "All icons", "The whole set at 36 px.")]:
        m.add("icon-files", rel, slug, name, desc, ["icon"])
    m.save()
    r.save()
    print(len(names), "icons")


if __name__ == "__main__":
    main()
