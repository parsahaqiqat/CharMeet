"""Motion: the night card lands, four faces drop in one at a time, then one of them starts talking and lights up orange.
The loader passes the speaking orange from face to face. Animated SVG (SMIL), motion-spec.json, and
build/jobs/motion.json for frames.mjs (MP4, GIF).

Every animation starts at 0 and holds its first value until its moment (SMIL shows the final state before a late begin).
"""
from __future__ import annotations

import json

from shapely import affinity

from cm import INK, NIGHT_CARD, SPEAK, WAIT, Manifest, n, svg, write
from letters import DESC, H
from logo import GAP as LGAP, SIDE, card_poly, face, latin_shape, path

CARD_T = .3
DROP_AT, DROP, STEP = .3, .34, .14
LIGHT_AT, LIGHT = 1.15, .22
WORD_AT, WORD = 1.45, .4
T = 2.6


def kt(T_, *times):
    return ";".join(f"{min(max(t / T_, 0), 1):.4f}" for t in times)


def faces_geo(S, x0, y0):
    g, m = S * .035, S * .12
    t = (S - 2 * m - g) / 2
    rots = (-3, 2, 2.5, -2)
    out = []
    for i in range(4):
        cx = x0 + m + (i % 2) * (t + g) + t / 2
        cy = y0 + m + S * .02 + (i // 2) * (t + g) + t / 2
        out.append((face(t, cx, cy, False, "full", rots[i]), face(t, cx, cy, True, "full", rots[i]), i == 1, S * .3))
    return out


def scene(S=1024, x0=0, y0=0, T_=T):
    body = (f'<g opacity="0"><animate attributeName="opacity" dur="{T_}s" fill="freeze" keyTimes="0;{kt(T_, CARD_T)};1" values="0;1;1"/>'
            f'{path(card_poly(S, x0, y0), NIGHT_CARD)}</g>')
    for i, (quiet, talking, sp, lift) in enumerate(faces_geo(S, x0, y0)):
        b = DROP_AT + i * STEP
        drop = (f'<animateTransform attributeName="transform" type="translate" dur="{T_}s" fill="freeze" keyTimes="0;{kt(T_, b)};{kt(T_, b + DROP)};{kt(T_, b + DROP + .12)};1" '
                f'values="0 {n(-lift)};0 {n(-lift)};0 {n(lift * .04)};0 0;0 0" calcMode="spline" keySplines="0 0 1 1;.5 0 .9 .4;.2 .8 .2 1;0 0 1 1"/>'
                f'<animate attributeName="opacity" dur="{T_}s" fill="freeze" keyTimes="0;{kt(T_, b)};{kt(T_, b + .08)};1" values="0;0;1;1"/>')
        g = f'<g opacity="0">{drop}{path(quiet, WAIT)}'
        if sp:
            g += (f'<g opacity="0"><animate attributeName="opacity" dur="{T_}s" fill="freeze" keyTimes="0;{kt(T_, LIGHT_AT)};{kt(T_, LIGHT_AT + LIGHT)};1" values="0;0;1;1"/>'
                  f'{path(talking, SPEAK)}</g>')
        body += g + "</g>"
    return body


def lockup_anim():
    g, wd = latin_shape()
    b = g.bounds
    y = -H + (H + DESC - SIDE) / 2 - 40
    x = -SIDE - LGAP
    body = scene(SIDE, x, y)
    body += (f'<g opacity="0"><animate attributeName="opacity" dur="{T}s" fill="freeze" keyTimes="0;{kt(T, WORD_AT)};{kt(T, WORD_AT + WORD)};1" values="0;0;1;1"/>'
             f'<animateTransform attributeName="transform" type="translate" dur="{T}s" fill="freeze" keyTimes="0;{kt(T, WORD_AT)};{kt(T, WORD_AT + WORD)};1" values="-24 0;-24 0;0 0;0 0" calcMode="spline" keySplines="0 0 1 1;.2 .8 .2 1;0 0 1 1"/>'
             f'{path(g, INK)}</g>')
    pad = 60
    vb = (x - pad, y - pad, b[2] - x + 2 * pad, max(b[3], y + SIDE) - y + 2 * pad)
    return svg(1200, 1200 * vb[3] / vb[2], body, "CharMeet", vb=" ".join(n(v) for v in vb))


def symbol_anim():
    return svg(512, 512, scene(), "CharMeet", vb="-40 -40 1104 1104")


def loader(bg=None):
    """Busy: the speaking orange passes from face to face, round the four, again and again."""
    L = 1.6
    S = 1024
    out = path(card_poly(S), NIGHT_CARD)
    order = (0, 1, 3, 2)      # round the square
    for k, (quiet, talking, sp, lift) in enumerate(faces_geo(S, 0, 0)):
        slot = order.index(k)
        a, b = slot * L / 4, (slot + 1) * L / 4
        vals, keys = ("0;1;1;0;0", f"0;{kt(L, a + .06)};{kt(L, b - .06)};{kt(L, b)};1") if a == 0 else ("0;0;1;1;0;0", f"0;{kt(L, a)};{kt(L, a + .06)};{kt(L, b - .06)};{kt(L, b)};1")
        out += path(quiet, WAIT) + f'<g opacity="0"><animate attributeName="opacity" dur="{L}s" repeatCount="indefinite" keyTimes="{keys}" values="{vals}"/>{path(talking, SPEAK)}</g>'
    return svg(48, 48, out, "Loading", vb="0 0 1024 1024")


def main():
    m = Manifest("motion")
    write("motion/charmeet-meet.svg", lockup_anim())
    write("motion/charmeet-symbol-meet.svg", symbol_anim())
    write("motion/loader.svg", loader())
    spec = {"$description": "CharMeet motion. Only the loader loops. With reduced motion, show the end state.",
            "card": f"fades in over {CARD_T * 1000:.0f}ms",
            "faces": {"start": f"{DROP_AT * 1000:.0f}ms", "each": f"{DROP * 1000:.0f}ms", "stagger": f"{STEP * 1000:.0f}ms", "order": "reading order: in Persian start from the right"},
            "speaker": {"start": f"{LIGHT_AT * 1000:.0f}ms", "each": f"{LIGHT * 1000:.0f}ms", "what": "the grey face crossfades to orange and its mouth opens"},
            "word": {"start": f"{WORD_AT * 1000:.0f}ms", "each": f"{WORD * 1000:.0f}ms"},
            "in_the_app": {"speaker_change": "160ms (--motion-speak): the orange ring and the face's colour move to whoever is talking; never a pulse",
                           "admitted": "a guest's empty card fills grey over 180ms when the host lets them in, then the page moves into the call",
                           "toast": "rises 8px over 180ms, stays 6s or until its action; pauses on hover and focus",
                           "reduced_motion": "speaker changes and admission happen without movement; the loader shows four faces still, one lit"},
            "total": {"logo": f"{T}s", "loader_loop": "1.6s"}}
    write("motion/motion-spec.json", json.dumps(spec, indent=1) + "\n")
    write("build/jobs/motion.json", json.dumps([dict(kind="svg", src="motion/charmeet-meet.svg", out="motion/charmeet-meet", width=1200, bg="#FFFFFF", dur=T, fps=30),
                                                dict(kind="svg", src="motion/charmeet-symbol-meet.svg", out="motion/charmeet-symbol-meet", width=512, bg="#121316", dur=T, fps=30)], indent=0))
    for rel, slug, name, desc in [("motion/charmeet-meet.svg", "meet-svg", "The logo arrives", "Animated SVG: card, four faces, one starts talking, then the name. Plays once."),
                                  ("motion/charmeet-symbol-meet.svg", "symbol-meet-svg", "The symbol arrives", "The card alone, for splash and launch."),
                                  ("motion/loader.svg", "loader", "Loader", "The speaking orange passes round the four faces; for waits over 400 ms."),
                                  ("motion/motion-spec.json", "motion-spec", "motion-spec.json", "Timings, easing, and how the app shows speakers, admission and toasts.")]:
        m.add("motion", rel, slug, name, desc, ["motion"])
    for rel, slug, name in [("motion/charmeet-meet.mp4", "meet-mp4", "The logo arrives, MP4"), ("motion/charmeet-meet.gif", "meet-gif", "The logo arrives, GIF"),
                            ("motion/charmeet-symbol-meet.mp4", "symbol-meet-mp4", "The symbol arrives, MP4"), ("motion/charmeet-symbol-meet.gif", "symbol-meet-gif", "The symbol arrives, GIF")]:
        m.add("motion-video", rel, slug, name, "Rendered frame by frame from the SVG.", ["motion", "video"])
    m.save()


if __name__ == "__main__":
    main()
