"""Manifests for the screens, the UI stylesheet, the audit and the fonts. python kit.py"""
from cm import Manifest
from screens import SCREENS

NAMES = {
    "overview": ("Overview, dark", "The live meeting shows its faces and who is speaking; rows show who's coming, your role, and when it starts. Times carry their zone."),
    "overview-fa": ("Overview, Persian", "The same overview right to left: Persian digits, the Solar Hijri date, the clipped corners and the active marker mirrored."),
    "schedule": ("Schedule a meeting", "Starts at the next free half hour with a length to pick; the end follows the start; a readable time zone; invitees with roles in place."),
    "meeting-fa": ("Meeting details, Persian", "Start for the organizer, the link with Copy, the people and their roles, and link rotation and cancelling explained before they happen."),
    "cancel-fa": ("Cancelling, Persian", "A branded confirmation that names the meeting and who it affects, in Persian with Persian buttons, not the browser's dialog."),
    "join-guest": ("Joining as a guest", "Meeting details without the title, the guest's name, a camera and microphone check with device choices, and Ask to join."),
    "waiting-fa": ("The waiting room, Persian", "Your face is the empty card; the host has been told; how many are in and how long you've waited, announced as it changes."),
    "live-host": ("In the call, hosting", "Whoever is speaking lights up orange; the waiting room sits beside the call with Let in and Deny for each person."),
    "calendar": ("Calendar", "A week strip with a mark for each meeting, time-only rows for the chosen day, and the zone the times are in."),
    "settings-fa": ("Settings, Persian", "Theme and language, the calendar (Solar Hijri or Gregorian) and a time zone, the account, two-factor, and sessions by device."),
    "two-factor": ("Two-factor setup", "A QR code beside the setup key (still a textbox), the code, and recovery codes with Copy, Download and a saved check."),
    "admin": ("Administration", "Accounts with a status pill and one menu per row, the guest policy, and recent changes as sentences."),
    "mcp-fa": ("MCP consent, Persian", "A focused page outside the workspace: who is asking, the return address, permissions grouped into read, change and administration."),
    "sign-in-en": ("Sign in", "The form beside a room of faces in the dark, a few talking."),
    "sign-in-fa": ("Sign in, Persian", "The same page right to left, the panel on the left."),
    "empty": ("No meetings yet", "A first-run state that says what appears here and offers Meet now and Schedule a meeting."),
    "phone-fa": ("Phone, Persian", "The overview and the waiting room at 390 px, right to left, with targets of at least 44 px."),
}


def main():
    m = Manifest("kit")
    for s in SCREENS:
        t, d = NAMES[s["name"]]
        m.add("screens", f"screens/{s['name']}.png", s["name"], t, d, ["screen"])
    m.add("ui-kit", "ui/charmeet.css", "charmeet-css", "charmeet.css", "The components the screens are built from, on the token export and the --cm-* names. Plain CSS with logical properties.", ["css"])
    m.add("ui-kit", "ui-inventory.md", "ui-inventory", "UI inventory and audit", "The theme and test constraints, every screen and icon, and 50 UX problems with file and line.", ["audit"])
    for f, slug, name, desc in [("IBMPlexSans[wdth,wght].ttf", "ibm-plex-sans", "IBM Plex Sans, variable", "The interface and titles in English."),
                                ("Vazirmatn[wght].ttf", "vazirmatn", "Vazirmatn, variable", "Everything in Persian, titles included."),
                                ("IBMPlexMono-Regular.ttf", "ibm-plex-mono-regular", "IBM Plex Mono Regular", "Links, codes, time zones."),
                                ("IBMPlexMono-Medium.ttf", "ibm-plex-mono-medium", "IBM Plex Mono Medium", "Codes in fields.")]:
        m.add("fonts", f"fonts-src/{f}", slug, name, desc + " SIL Open Font License.", ["font"])
    m.save()


if __name__ == "__main__":
    main()
