"""CharMeet's tokens (DTCG 2025.10) for Specimen, and a local CSS copy for the screens.

    python tokens.py -> tokens/charmeet.{foundations,light,dark}.tokens.json, tokens/charmeet.css, tokens/contrast.txt

Specimen exports these as tokens.css; that export is what the portal's snapshot holds (packages/specimen/snapshot), so the
app keeps reading a checked Specimen export, now of CharMeet. Every name Chartaab's export has is kept, so styles.css
finds everything it reads. What changes:
  - the accent stays Chartaab's orange in both modes (the e2e tests expect --cm-primary #ff5b23): the speaking orange
  - new: --color-speak, --color-wait, --color-tile, --color-stage, --color-toolbar, --color-overlay, --color-recording,
    --font-mono, --size-body-fa and --leading-fa (styles.css applies those two under :lang(fa); a token file can't)
  - type: IBM Plex Sans for Latin, Vazirmatn for Persian (both local files; the CSP allows nothing else). Vazirmatn
    has the ZWNJ that Alexandria lacks, so Persian headings keep every character
  - the canvas stays exactly #ffffff and #121316, as the tests expect
Values avoid / + * : ! because the snapshot validator refuses them.
"""
from __future__ import annotations

import json

from cm import INK, LINE, MUTED, NIGHT, NIGHT_RAISED, PAPER, RAISED, SPEAK, SPEAK_INK, SPEAK_LIGHT, WAIT, WAIT_DARK, Manifest, write

GREEN, GREEN_SOFT, GREEN_INK = "#1E9E5A", "#E1F5EA", "#13703F"
AMBER, AMBER_SOFT, AMBER_INK = "#F2A100", "#FFF3D6", "#855700"
RED, RED_SOFT, RED_INK = "#D92D3A", "#FCE5E7", "#A91E2A"
BLUE, BLUE_SOFT, BLUE_INK = "#2F6FDB", "#E4EDFC", "#1F55B5"


def colour(hexv, desc=None):
    h = hexv.lstrip("#").lower()
    t = {"$type": "color", "$value": {"colorSpace": "srgb", "components": [round(int(h[i:i + 2], 16) / 255, 4) for i in (0, 2, 4)], "hex": "#" + h}}
    if desc:
        t["$description"] = desc
    return t


def px(v, d=None):
    t = {"$type": "dimension", "$value": {"value": v, "unit": "px"}}
    if d:
        t["$description"] = d
    return t


def ms(v, d=None):
    t = {"$type": "duration", "$value": {"value": v, "unit": "ms"}}
    if d:
        t["$description"] = d
    return t


def num(v, d=None):
    t = {"$type": "number", "$value": v}
    if d:
        t["$description"] = d
    return t


def bez(p, d=None):
    t = {"$type": "cubicBezier", "$value": p}
    if d:
        t["$description"] = d
    return t


def shadow(a, y, blur, d=None):
    t = {"$type": "shadow", "$value": {"color": {"colorSpace": "srgb", "components": [0, 0, 0], "alpha": a, "hex": "#000000"},
                                       "offsetX": {"value": 0, "unit": "px"}, "offsetY": {"value": y, "unit": "px"},
                                       "blur": {"value": blur, "unit": "px"}, "spread": {"value": 0, "unit": "px"}}}
    if d:
        t["$description"] = d
    return t


foundations = {
    "$description": "CharMeet, a Chartaab product: four faces. The one speaking lights up in Chartaab's orange; everyone else waits in grey.",
    "palette": {
        "orange": {"base": colour(SPEAK, "The speaking orange: whoever is talking, and the one action per screen. Ink on it."),
                   "soft": colour("#FFE6DC"), "print": colour("#FF8A5E"), "ink": colour(SPEAK_INK, "Orange as text on white."), "light": colour(SPEAK_LIGHT, "Orange as text on dark.")},
        "wait": {"light": colour(WAIT, "Waiting faces on light."), "dark": colour(WAIT_DARK, "Waiting faces on dark.")},
        "ink": colour(INK, "Text, the faces' eyes."), "paper": colour(PAPER), "raised": colour(RAISED), "line": colour(LINE), "muted": colour(MUTED),
        "faint": colour("#B8BAC1"), "steel": colour("#2E3036"),
        "green": {"base": colour(GREEN), "soft": colour(GREEN_SOFT), "ink": colour(GREEN_INK)},
        "amber": {"base": colour(AMBER), "soft": colour(AMBER_SOFT), "ink": colour(AMBER_INK)},
        "red": {"base": colour(RED), "soft": colour(RED_SOFT), "ink": colour(RED_INK)},
        "blue": {"base": colour(BLUE), "soft": colour(BLUE_SOFT), "ink": colour(BLUE_INK)},
        "series": {f"{i + 1}": colour(c) for i, c in enumerate(["#FF5B23", "#16171B", "#1A9C8C", "#3D6FD8", "#8A63D2", "#B08A1E"])},
        "night": {"ground": colour(NIGHT), "raised": colour("#1B1C20"), "line": colour("#2C2E33"), "text": colour("#F1F1F3"), "muted": colour("#A4A6AD"),
                  "card": colour("#1B1C22", "The card behind the faces."), "stage": colour("#0B0C0E", "A live call's stage, in either mode.")},
    },
    "font": {
        "display": {"$type": "fontFamily", "$value": ["IBM Plex Sans", "Vazirmatn", "Tahoma", "sans-serif"], "$description": "Titles, at 600. Persian falls to Vazirmatn."},
        "text": {"$type": "fontFamily", "$value": ["IBM Plex Sans", "Vazirmatn", "Tahoma", "sans-serif"], "$description": "The interface; Persian in Vazirmatn."},
        "mono": {"$type": "fontFamily", "$value": ["IBM Plex Mono", "ui-monospace", "Cascadia Mono", "Consolas", "monospace"], "$description": "Links, codes, time zones."},
        "weight": {"regular": {"$type": "fontWeight", "$value": 400}, "medium": {"$type": "fontWeight", "$value": 500},
                   "semibold": {"$type": "fontWeight", "$value": 600}, "bold": {"$type": "fontWeight", "$value": 700}},
    },
    "size": {"caption": px(12), "small": px(13), "body": px(15), "body-fa": px(16, "Persian body text: one step up, applied under :lang(fa)."),
             "body-large": px(17), "title-4": px(19), "title-3": px(23), "title-2": px(29), "title-1": px(37), "display": px(54), "hero": px(76)},
    "leading": {"tight": num(1.2), "ui": num(1.5), "long": num(1.7), "fa": num(1.8, "Persian body text, so dots and marks have room.")},
    "space": {f"{k}": px(v) for k, v in {1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64, 24: 96}.items()},
    "radius": {"small": px(6), "medium": px(10), "large": px(14), "pill": px(999)},
    "cut": {"$description": "Chartaab's clipped corner: the face cards, the brand card, the waiting room's card.", "small": px(10), "medium": px(16), "large": px(28)},
    "hole": {"small": px(8), "medium": px(12), "large": px(18), "gap": px(6)},
    "face": {"$description": "A face card: the people in a meeting.", "small": px(22), "medium": px(32), "large": px(52), "gap": px(6)},
    "layout": {"page": px(1240), "measure": px(700), "sidebar": px(240), "top-bar": px(60), "row": px(56), "target": px(44), "control": px(44)},
    "shadow": {"card": shadow(.10, 10, 24), "menu": shadow(.14, 8, 24), "dialog": shadow(.22, 20, 48)},
    "breakpoint": {"compact": px(720), "wide": px(1024), "page": px(1240)},
    "layer": {"bar": num(20), "menu": num(40), "scrim": num(49), "dialog": num(50), "toast": num(60)},
    "icon": {"small": px(16), "medium": px(20), "large": px(24), "feature": px(40)},
    "motion": {"fast": ms(120), "base": ms(180), "punch": ms(260), "stagger": ms(200), "slide": ms(320),
               "speak": ms(160, "The speaking orange passing to the next face."),
               "ease": bez([0.2, 0.8, 0.2, 1]), "ease-punch": bez([0.3, 1.6, 0.5, 1])},
}

SEM = {
    "light": dict(bg=PAPER, surface=PAPER, raised=RAISED, sunken="#ECECEF", line=LINE, text=INK, muted=MUTED, faint="#B8BAC1",
                  accent=SPEAK, on_accent=INK, accent_soft="#FFE6DC", link=SPEAK_INK, focus=SPEAK_INK, hole="#2E3036", chad=SPEAK,
                  speak=SPEAK, wait=WAIT, tile="#EDEEF1", stage="#0B0C0E", toolbar="#1B1C22", overlay=NIGHT, recording=RED,
                  ok_bg=GREEN_SOFT, ok_mark=GREEN, ok_text=GREEN_INK, wait_bg=AMBER_SOFT, wait_mark=AMBER, wait_text=AMBER_INK,
                  bad_bg=RED_SOFT, bad_mark=RED, bad_text=RED_INK, info_bg=BLUE_SOFT, info_mark=BLUE, info_text=BLUE_INK),
    "dark": dict(bg=NIGHT, surface="#1B1C20", raised=NIGHT_RAISED, sunken="#0D0E10", line="#2C2E33", text="#F1F1F3", muted="#A4A6AD", faint="#55575E",
                 accent=SPEAK, on_accent=INK, accent_soft="#3A2117", link=SPEAK_LIGHT, focus=SPEAK_LIGHT, hole="#08090A", chad=SPEAK,
                 speak=SPEAK, wait=WAIT_DARK, tile="#24262B", stage="#0B0C0E", toolbar="#1B1C22", overlay="#000000", recording="#F0545F",
                 ok_bg="#15301F", ok_mark="#3DBE76", ok_text="#86E0AA", wait_bg="#33280F", wait_mark=AMBER, wait_text="#FFCF66",
                 bad_bg="#3A171B", bad_mark="#F0545F", bad_text="#FF9AA1", info_bg="#16243D", info_mark="#5B8FEA", info_text="#9DBDF7"),
}
DESC = dict(accent="The speaking orange. Ink on it.", speak="Whoever is talking: their face card, their name.", wait="Everyone else's face card.",
            tile="A participant's video tile.", stage="A live call's stage: dark in both modes.", toolbar="The call's controls.",
            overlay="Behind dialogs; use with color-mix for transparency.", recording="Recording, and only recording.")


def mode(name):
    c = SEM[name]
    col = {k.replace("_", "-"): colour(v, DESC.get(k)) for k, v in c.items() if k.split("_")[0] not in ("ok", "wait", "bad", "info") or k == "wait"}
    col["status"] = {s: {"bg": colour(c[f"{s}_bg"]), "mark": colour(c[f"{s}_mark"]), "text": colour(c[f"{s}_text"])} for s in ("ok", "wait", "bad", "info")}
    return {"$description": f"CharMeet, {name} mode.", "color": col}


def flatten(prefix, node, out):
    for k, v in node.items():
        if k.startswith("$"):
            continue
        if isinstance(v, dict) and "$value" in v:
            out.append((f"{prefix}-{k}", v))
        elif isinstance(v, dict):
            flatten(f"{prefix}-{k}", v, out)


def css_value(t):
    v, typ = t["$value"], t.get("$type")
    if typ == "color":
        return v["hex"]
    if typ in ("dimension", "duration"):
        return f'{v["value"]:g}{v["unit"]}'
    if typ == "fontFamily":
        return ", ".join(f'"{f}"' if " " in f or f[0].isupper() else f for f in v)
    if typ == "cubicBezier":
        return f"cubic-bezier({', '.join(f'{x:g}' for x in v)})"
    if typ == "shadow":
        return f'0px {v["offsetY"]["value"]}px {v["blur"]["value"]}px 0px #000000{round(v["color"]["alpha"] * 255):02x}'
    return f"{v:g}" if isinstance(v, (int, float)) else str(v)


def color_block(name, ind="  "):
    out = []
    flatten("--color", mode(name)["color"], out)
    return "\n".join(f"{ind}{k}: {css_value(v)};" for k, v in out)


def build_css():
    out = []
    for g in ("palette", "font", "size", "leading", "space", "radius", "cut", "hole", "face", "layout", "shadow", "breakpoint", "layer", "icon", "motion"):
        flatten(f"--{g}", foundations[g], out)
    root = "\n".join(f"  {k}: {css_value(v)};" for k, v in out)
    return (f"/*\n * CharMeet design tokens, version 0, local preview of the Specimen export.\n */\n:root {{\n{root}\n{color_block('light')}\n}}\n\n"
            f"[data-theme=\"light\"] {{\n{color_block('light')}\n}}\n\n[data-theme=\"dark\"] {{\n{color_block('dark')}\n}}\n\n"
            f"@media (prefers-color-scheme: dark) {{\n  :root:not([data-theme]) {{\n{color_block('dark', '    ')}\n  }}\n}}\n")


def lum(h):
    h = h.lstrip("#")[:6]
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    v = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]


def ratio(a, b):
    x, y = sorted((lum(a), lum(b)), reverse=True)
    return (x + 0.05) / (y + 0.05)


def contrast():
    lines, failed = [], 0
    for name, c in SEM.items():
        # the snapshot validator's pairs first, then the ones the screens add
        pairs = [("text", "bg", 4.5), ("muted", "surface", 4.5), ("on_accent", "accent", 4.5), ("link", "surface", 4.5), ("link", "accent_soft", 4.5),
                 ("focus", "surface", 3), ("info_text", "info_bg", 4.5), ("bad_text", "bad_bg", 4.5), ("ok_text", "ok_bg", 4.5),
                 ("wait_text", "wait_bg", 4.5), ("muted", "raised", 4.5), ("text", "raised", 4.5), ("text", "tile", 4.5), ("accent", "surface", 3)]
        for fg, bg, need in pairs:
            r = ratio(c[fg], c[bg])
            ok = r >= need
            failed += not ok
            lines.append(f"{name:5} {fg:10} on {bg:12} {r:5.2f}:1  needs {need}  {'pass' if ok else 'FAIL'}")
    lines.append("On a face card: ink eyes on the waiting grey and on the speaking orange are marks, not text.")
    return lines, failed


def main():
    docs = {"foundations": foundations, "light": mode("light"), "dark": mode("dark")}
    for k, d in docs.items():
        write(f"tokens/charmeet.{k}.tokens.json", json.dumps(d, indent=1, ensure_ascii=False) + "\n")
    css = build_css()
    for bad in ("/", "+", "*", "!"):
        assert not any(bad in line.split(":", 1)[1] for line in css.splitlines() if line.strip().startswith("--")), f"a value contains {bad}"
    write("tokens/charmeet.css", css)
    lines, failed = contrast()
    write("tokens/contrast.txt", "\n".join(lines) + "\n")
    print("\n".join(l for l in lines if "FAIL" in l) or "contrast: all pass")
    if failed:
        raise SystemExit(f"{failed} pairs fail")
    m = Manifest("tokens")
    for k in docs:
        m.add("data", f"tokens/charmeet.{k}.tokens.json", f"tokens-{k}", f"charmeet.{k}.tokens.json", "DTCG 2025.10. Also published as Specimen tokens.", ["tokens"])
    m.add("data", "tokens/contrast.txt", "contrast", "contrast.txt", "The snapshot validator's pairs and the screens' own, measured, light and dark.", ["accessibility"])
    m.save()


if __name__ == "__main__":
    main()
