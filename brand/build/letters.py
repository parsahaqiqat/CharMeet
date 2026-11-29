"""CharMeet and «چارمیت» drawn with Chartaab's pen: round-ended monoline strokes from lines and circle arcs.

Latin: C, h, a, r and t are Chartaab's own, e is PageSplice's, and the M is CharWeave's W turned over.
Persian: «چا» and «ر» are Chartaab's own pieces; «میت» is new, in the same measures (teeth T, stroke W, corner R).

Units: baseline y=0, y down. Stroke segments: ("M", x, y) ("L", x, y) ("A", cx, cy, r, deg0, deg1) (0 = right, 90 = down).
"""
from __future__ import annotations

import math

H = 270          # ascender, Chartaab's alef
W = 48           # stroke
R = 44           # corner radius on the centre line
XH = 168         # Latin x-height
CAP = 252
DESC = 92
GAP = 26
T = 150          # Persian teeth
DOT_UP = -T - 66
DOT_DN = 66
DOT_STEP = 62
FA_GAP = 46      # air between Persian pieces

TOP_X = -XH + W / 2
TOP_A = -H + W / 2
TOP_C = -CAP + W / 2
FOOT = -W / 2
BOWL = (XH + 8) / 2 - W / 2
CY = -XH / 2
M_STEP = 66


def glyph(ch, x):
    dots = []
    if ch == "C":
        Rc = (H - 18) / 2 - W / 2
        cx, cy = x + Rc, -(H - 18) / 2 + 4
        s = [[("A", cx, cy, Rc, -44, -316)]]
        right = cx + Rc * math.cos(math.radians(44))
    elif ch == "h":
        ra = 58
        s = [[("M", x, TOP_A), ("L", x, FOOT)], [("M", x, TOP_X + ra), ("A", x + ra, TOP_X + ra, ra, 180, 360), ("L", x + 2 * ra, FOOT)]]
        right = x + 2 * ra
    elif ch == "a":
        cx = x + BOWL
        s = [[("A", cx, CY, BOWL, 0, 360)], [("M", cx + BOWL, TOP_X), ("L", cx + BOWL, FOOT)]]
        right = cx + BOWL
    elif ch == "r":
        ra = 56
        s = [[("M", x, TOP_X), ("L", x, FOOT)], [("M", x, TOP_X + ra), ("A", x + ra, TOP_X + ra, ra, 180, 270), ("L", x + ra + 18, TOP_X)]]
        right = x + ra + 18
    elif ch == "M":
        a = M_STEP
        s = [[("M", x, FOOT), ("L", x + a, TOP_C), ("L", x + 2 * a, FOOT), ("L", x + 3 * a, TOP_C), ("L", x + 4 * a, FOOT)]]
        right = x + 4 * a
    elif ch == "e":
        cx = x + BOWL
        s = [[("M", cx - BOWL, CY), ("L", cx + BOWL, CY), ("A", cx, CY, BOWL, 0, -306)]]
        right = cx + BOWL
    elif ch == "t":
        s = [[("M", x + 32, TOP_A + 40), ("L", x + 32, -20 - R), ("A", x + 32 + R, -20 - R, R, 180, 90), ("L", x + 32 + R + 10, -20)],
             [("M", x, TOP_X), ("L", x + 88, TOP_X)]]
        right = x + 88
    else:
        raise ValueError(ch)
    return s, right, dots


KERN = {("r", "M"): -8, ("M", "e"): -6, ("e", "e"): 0, ("e", "t"): -6}


def word(text="CharMeet", gap=GAP):
    out, x, prev = [], W / 2, None
    for ch in text:
        if prev is not None:
            x += KERN.get((prev, ch), 0)
        s, right, dots = glyph(ch, x)
        out.append((ch, s, dots, x - W / 2, right + W / 2))
        x = right + W + gap
        prev = ch
    return dict(letters=out, width=out[-1][4])


# ---------------------------------------------------------------- Persian

def piece_r():
    """ر (Chartaab's): down from tooth height, then a quarter turn into a tail under the line."""
    r = 96
    x = r + 20
    s = [("M", x, -T * .92 + W / 2), ("L", x, -24), ("A", x - r, -24, r, 0, 90), ("L", 0, -24 + r)]
    return dict(strokes=[s], dots=[], left=0, right=x)


def piece_cha():
    """چا (Chartaab's): the alef, the joint, then چ up to its right end and back over the top in a hooked head."""
    a, xr, yr = 0, 300, -T * .62
    rb = -yr
    body = [("M", a, -H + W / 2), ("L", a, -R), ("A", a + R, -R, R, 180, 90), ("L", xr - rb, 0), ("A", xr - rb, -rb, rb, 90, 0)]
    rh = 64
    hx = xr - rh
    head = [("M", xr, yr), ("A", hx, yr, rh, 0, -180), ("L", hx - rh, yr + 26)]
    cx = xr - rb * .9
    dots = [(cx - DOT_STEP / 2, DOT_DN), (cx + DOT_STEP / 2, DOT_DN), (cx, DOT_DN + DOT_STEP * .87)]
    return dict(strokes=[body, head], dots=dots, left=a, right=xr)


def piece_mit():
    """میت, new: ت's cup on the left with its horn, ی's tooth with two dots under it, م's round head on the right
    sitting on the line where the stroke begins. Two dots over the cup."""
    cup = 196                     # ت: from its horn to ی's tooth
    yx = cup                      # ی's tooth
    mr = 40                       # م's head, on the centre line
    mx = yx + 54 + mr             # م's centre
    base = [("M", 0, -T * .72 + W / 2), ("L", 0, -R), ("A", R, -R, R, 180, 90), ("L", mx, 0)]
    tooth = [("M", yx, -T * .78 + W / 2), ("L", yx, -6)]
    head = [("A", mx, -mr, mr, 90, 450)]
    dots = [(cup * .46 - DOT_STEP / 2, DOT_UP), (cup * .46 + DOT_STEP / 2, DOT_UP), (yx - DOT_STEP / 2 + 6, DOT_DN), (yx + DOT_STEP / 2 + 6, DOT_DN)]
    return dict(strokes=[base, tooth, head], dots=dots, left=0, right=mx + mr)


def shift(p, dx):
    out = dict(p)
    out["strokes"] = [[(seg[0], seg[1] + dx, *seg[2:]) for seg in s] for s in p["strokes"]]
    out["dots"] = [(x + dx, y) for x, y in p["dots"]]
    out["left"], out["right"] = p["left"] + dx, p["right"] + dx
    return out


def persian(gap=FA_GAP):
    """The pieces in visual order, left to right: میت ر چا. Returns (pieces, width)."""
    order = [("mit", piece_mit()), ("r", piece_r()), ("cha", piece_cha())]
    out, x = {}, W / 2
    for name, p in order:
        q = shift(p, x - p["left"])
        out[name] = q
        x = q["right"] + W + gap
    return out, x - gap - W / 2
