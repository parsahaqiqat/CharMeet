"""What every CharMeet generator shares: colour, type, files.

The idea, "Four faces": a call is a grid of faces. Four small cards (char is four), each with two punched eyes; the one
speaking lights up in Chartaab's orange and opens its mouth, everyone else waits in grey. Laid by hand, a little crooked.
Calls are watched in the dark, so the interface is dark first, with a light mode for the rest of the day.
"""
from __future__ import annotations

import json
import pathlib

from pen import n  # noqa: F401

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parent
REPO = ROOT.parent / "repo"
CHARTAAB = ROOT.parent.parent / "Chartaab" / "brand"

# ---------------------------------------------------------------- colour
SPEAK = "#FF5B23"         # whoever is speaking; the one action per screen. Ink on it.
SPEAK_INK = "#B83A0C"     # orange as text on white
SPEAK_LIGHT = "#FF8A5E"   # orange as text on dark
WAIT = "#DADCE1"          # everyone else: the waiting grey
WAIT_DARK = "#3A3C44"     # waiting faces on dark surfaces
INK = "#16171B"           # text, the faces' eyes
NIGHT = "#121316"         # the dark canvas (tests expect it exactly)
NIGHT_CARD = "#1B1C22"    # the card behind the faces, dark panels
NIGHT_RAISED = "#24262B"
PAPER = "#FFFFFF"
RAISED = "#F4F4F6"
LINE = "#E4E4E8"
MUTED = "#62646C"

DISPLAY = "IBM Plex Sans"
UI = "IBM Plex Sans"
NAME = "CharMeet"
NAME_FA = "چارمیت"
ENDORSE = "A Chartaab product"
ENDORSE_FA = "محصولی از چارتاب"


def svg(w, h, body, title, vb=None, defs="", extra=""):
    vb = vb or f"0 0 {n(w)} {n(h)}"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="{n(w)}" height="{n(h)}" role="img" aria-label="{title}"{extra}>'
            f"<title>{title}</title>{'<defs>' + defs + '</defs>' if defs else ''}{body}</svg>\n")


def write(rel, content):
    p = ROOT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(content, bytes):
        p.write_bytes(content)
    else:
        p.write_text(content, encoding="utf-8", newline="\n")
    return p


class Manifest:
    def __init__(self, name):
        self.name, self.items = name, []

    def add(self, collection, file, slug, name, description="", tags=()):
        self.items.append(dict(collection=collection, file=file, slug=slug, name=name, description=description, tags=list(tags)))

    def save(self):
        write(f"build/manifest/{self.name}.json", json.dumps(self.items, indent=1, ensure_ascii=False))
        print(f"{self.name}: {len(self.items)} assets")


class Renders:
    def __init__(self, name):
        self.name, self.jobs = name, []

    def add(self, svg_rel, png_rel, width, background=None):
        self.jobs.append(dict(svg=svg_rel, png=png_rel, width=width, background=background))

    def save(self):
        write(f"build/jobs/{self.name}.json", json.dumps(self.jobs, indent=0))
