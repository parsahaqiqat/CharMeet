"""Guideline pages for Specimen: python guide.py -> guidelines/NN-slug.md (embeds: {{asset collection/slug}})."""
from cm import write

PAGES = [
("CharMeet", "Brand", """
CharMeet «چارمیت» is Chartaab's meeting workspace for teams that keep their calls on their own server. It covers scheduling, invitations, a waiting room, and calls in Persian and English.

{{asset logo/logo-en}}

## The idea: four faces

A call is a grid of faces. The mark is four small face cards on Chartaab's card, each with two punched eyes, laid by hand and a little crooked. The face that's speaking lights up in Chartaab's orange and opens its mouth; everyone else waits in grey.

- **People are face cards.** In the icons, the avatars and the waiting room, a person is a card with eyes.
- **Orange means someone is speaking, or the next step.** It marks the face and name of whoever is talking, and the one action that moves you forward on a screen. It means nothing else.
- **The interface is dark first.** Calls are watched in the dark, so the dark mode leads, and a light mode covers the rest of the day.

{{asset motion-video/meet-mp4}}

## What it keeps from Chartaab

- The pen. "Char" is Chartaab's own four letters. The M is CharWeave's W turned over. «چا» and «ر» are Chartaab's Persian pieces.
- The card with the clipped corner, under the faces and on every face.
- The orange, unchanged.
- The line **A Chartaab product** / **محصولی از چارتاب**.
"""),
("Logo", "Brand", """
{{asset logo/logo-en}}

The faces stand beside the name, about as tall as its letters.

{{asset logo/logo-fa}}

In Persian the card stands on the right, where a reader starts. The dots are orange, as Chartaab's are when they're not punched through a card.

{{asset logo/stacked}}

The stacked version holds both names. Use it for square spaces, and wherever English and Persian readers meet: the sign-in page, the README, slides.

{{asset logo/logo-en-white}}

On dark grounds the name turns white and the card gets a hairline rim, so its edge holds against the dark.

{{asset logo/logo-en-mono}}

The one-colour version is the faces alone, with the eyes punched through.

{{asset logo/endorsed-fa}}

## Clear space

{{asset logo/clear-space}}

Keep one face's width clear on every side.

## Don't

- Don't set the name in a font. It's drawn, in both scripts.
- Don't make more than one face orange. Only one person talks at a time.
- Don't straighten the faces in the full mark; the small marks are straight already.
- Don't put the Persian lockup's card on the left.
"""),
("Symbol and app icons", "Brand", """
{{asset logo/symbol}}

The symbol has three levels of detail:
- **Full:** laid by hand, with mouths and shadows. Use it at 64 px and up.
- **Small:** straight, eyes only, for 24 to 48 px. This is the version in the app's header.
- **Tiny:** four tiles with one lit, for 16 px.

{{asset logo/symbol-small}}

{{asset logo/symbol-tiny}}

| File | Where it goes |
|---|---|
| `icons/app/symbol.svg` | `apps/portal/public/brand/symbol.svg`, beside the name in the app |
| `icons/app/favicon.svg`, `favicon.ico` | `public/brand/favicon.svg` and `public/favicon.ico` |
| `icons/app/apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `maskable-512.png` | `public/brand/` |
| `icons/app/site.webmanifest` | `public/site.webmanifest` |

{{asset app-icons/apple-touch-icon}}

Home-screen icons show the night card on a light tile, so its clipped corner shows on any wallpaper.
"""),
("Colour", "Foundations", """
CharMeet keeps Chartaab's colours and adds the faces.

| Role | Light | Dark | Used for |
|---|---|---|---|
| `--color-accent` (`--cm-primary`) | #FF5B23 | #FF5B23 | The speaking orange: whoever is talking, and the one action per screen. Ink on it. |
| `--color-speak` | #FF5B23 | #FF5B23 | A speaker's face card, name tag and ring. |
| `--color-wait` | #DADCE1 | #3A3C44 | Everyone else's face card. |
| `--color-bg` | #FFFFFF | #121316 | The canvas. The tests expect exactly these two values. |
| `--color-surface` | #FFFFFF | #1B1C20 | Panels, cards. |
| `--color-tile` | #EDEEF1 | #24262B | A participant's tile. |
| `--color-stage` | #0B0C0E | #0B0C0E | A live call's stage, dark in both modes. |
| `--color-toolbar` | #1B1C22 | #1B1C22 | The call's controls. |
| `--color-recording` | #D92D3A | #F0545F | Recording, and nothing else. |
| `--color-link`, `--color-focus` | #B83A0C | #FF8A5E | Links and focus rings. |

The accent stays Chartaab's orange in both modes. The end-to-end tests check `--cm-primary` against #ff5b23, and a speaker must look the same in light and in dark.

## Status

Chartaab's four status colours stay: green for done, amber for waiting, red for errors, and blue for information. Every pair the snapshot validator checks, plus the screens' own pairs, is measured in `tokens/contrast.txt`. All of them pass.

{{asset data/contrast}}
"""),
("Type and Persian", "Foundations", """
**IBM Plex Sans** sets English. **Vazirmatn** sets Persian, titles included: Alexandria has no zero-width non-joiner, so a heading like «نمای کلی جلسه‌ها» lost a character. **IBM Plex Mono** sets links, codes and time zones. All three are local files, as the CSP requires.

## Persian

- **Size and spacing.** Persian body text is one step up, 16 px, with 1.8 leading (`--size-body-fa`, `--leading-fa`). styles.css applies them under `:lang(fa)`, because the token file can't hold a language selector.
- **Digits.** Persian digits everywhere in Persian. Links, usernames, codes and time-zone ids stay Latin, in `dir="ltr"` fields aligned to the end of the line.
- **Dates.** One date formatter for the whole app, and a setting for Solar Hijri or Gregorian; Persian starts on Solar Hijri. Today's mix of three formats and two calendars goes.
- **Sentences.** Sentences are whole sentences with placeholders, never fragments glued together. «با حساب nima وارد شده‌اید», not "Signed in as" + name.
- **Mirroring.** Chevrons and arrows flip. The camera, the microphone and the faces don't.
- **The name.** The header shows «چارمیت» in Persian and CharMeet in English.

{{asset fonts/vazirmatn}}
"""),
("Icons", "Foundations", """
{{asset icon-files/preview}}

There are 61 icons on a 24 px grid, with 1.75 px strokes and round ends. They replace every lucide icon the portal uses.

**The signature:** a person's head is a face card with Chartaab's clipped corner, never a circle. That applies to Account, Participants, Guest, Host, Co-host and the add and remove icons.

Some lucide icons meant several things. Each meaning now has its own icon:
- AlertCircle meant information, success and errors alike. Now: info, success, warning and error.
- CalendarDays meant four things. Now: the nav item, schedule, calendar file and cancel meeting.
- ShieldCheck meant both admin and two-factor.
- Link meant both open and copy.
- Globe2 meant both time zone and language.
- Monitor meant the theme.

Use 18 px in rows and buttons, 20 px in the sidebar and the call's controls, and 24 px in empty states.

{{asset icon-files/lucide-map}}
"""),
("Overview", "Product", """
{{asset screens/overview}}

- **The live meeting.** It leads the page with its faces, who is speaking, and Join.
- **Rows.** Each shows who's coming as faces, your role ("You're the organizer"), and how soon it starts. Invitations carry Accept and Decline right on the row.
- **Time zones.** Times always show their zone, the viewer's, and the organizer's when it's different. Today the list uses one zone and the detail page another.
- **Instant calls.** **Meet now** starts a call in one click; it no longer opens a form that asks for a title and a zone.
- **Your room.** A link of your own, with Copy.

{{asset screens/overview-fa}}

The Persian page mirrors everything: the sidebar, the active marker, the chevrons and the clipped corners. It uses Persian digits and the Solar Hijri date.
"""),
("Scheduling", "Product", """
{{asset screens/schedule}}

- **The start.** It defaults to the next free half hour.
- **The length.** Pick a length; the end follows the start, and changing the start keeps the length. An end before the start can't happen. If the server still rejects it, show its exact message.
- **The time zone.** A searchable list of city names with their UTC offsets, not raw ids. The daylight-saving question appears while the time is entered, not after a failed save.
- **Invitees.** Each gets a role, Invited or Co-host, set in place. The limits are stated: 50 people, 10 of them co-hosts.
- **Guest access.** The switch says what it means: you let each guest in from the waiting room.
"""),
("Meeting details", "Product", """
{{asset screens/meeting-fa}}

- **Start meeting** is the organizer's primary action. When calls aren't available yet, it's disabled with a reason; it never leads to a dead end.
- **The link** comes with Copy, and Copy confirms in a toast.
- **People.** Everyone in the meeting, with their role and your own.
- **Before you act.** Rotating the link and cancelling say what will happen before you do them.

{{asset screens/cancel-fa}}

Cancelling asks in a dialog that names the meeting and who it affects, in the interface's own language. The title keeps the exact sentence the tests look for, «از لغو این جلسه مطمئن هستید؟». The tests accept a native `confirm` today, so moving to this dialog means updating them.
"""),
("Joining and the waiting room", "Product", """
{{asset screens/join-guest}}

A guest sees **Meeting details**, never the title, as the tests require. The page shows:
- who's hosting, and the time in the guest's own zone;
- a field for their name;
- a camera and microphone check, with a level meter and device choices;
- **Ask to join**, and a line on what happens next.

{{asset screens/waiting-fa}}

In the waiting room, your face is the empty card. The page says the host has been told. It also says how many people are in and how long you've waited, announced in a live region as it changes.

Every join decision the server makes has its own state:
- ask, then wait, then admitted;
- denied;
- the meeting has ended;
- the meeting has expired.

Today the waiting and live pages show the same thing.

{{asset screens/phone-fa}}
"""),
("The call", "Product", """
{{asset screens/live-host}}

- **The speaker.** Whoever is speaking gets an orange ring, and their name tag shows a live microphone. The orange moves when someone else starts talking (160 ms, no pulse).
- **The waiting room** sits beside the call, with **Let in** and **Deny** for each person, plus **Let everyone in**.
- **Recording** has its own red and its own label.
- **The vendor.** The video service underneath is never named on screen; the tests check this.
"""),
("Calendar and settings", "Product", """
{{asset screens/calendar}}

The calendar shows a week strip with a mark for each meeting, and time-only rows for the chosen day. The page says which zone its times are in.

{{asset screens/settings-fa}}

Settings holds:
- theme and language, still as `<select>`s for the tests;
- the calendar system and the time zone;
- the account;
- two-factor sign-in;
- sessions by device, with **Sign out this device** and **Sign out everywhere else**.
"""),
("Security and administration", "Product", """
{{asset screens/two-factor}}

Two-factor setup adds a QR code beside the setup key. The key stays a textbox named "Authenticator setup key", for the tests. The recovery codes come with Copy and Download, and with a check that they were saved.

{{asset screens/admin}}

- **Accounts.** Each has a status pill and one menu per row. Disabling an account asks first and warns when it's your own.
- **Guest policy.** A switch with a plain label.
- **Recent changes.** Sentences with who changed what, and a link to view all.

{{asset screens/mcp-fa}}

MCP consent gets a focused page outside the workspace, so the nav can't abandon the request. It shows who is asking and the return address (LTR), with permissions grouped into Read, Change and Administration. Each checkbox starts unchecked, and there's no select-all, as the tests require. A line explains why Approve is disabled.
"""),
("Sign-in and first run", "Product", """
{{asset screens/sign-in-en}}

{{asset screens/sign-in-fa}}

Sign-in sits beside a room of faces in the dark, a few of them talking. The password field has a show toggle. Persian mirrors the page.

{{asset art/sign-in-panel}}

{{asset screens/empty}}

With no meetings, the overview says what will appear there and offers **Meet now** and **Schedule a meeting**.
"""),
("Motion", "Foundations", """
{{asset motion-video/meet-mp4}}

- **The logo.** The card lands, four faces drop in one at a time, then one starts talking and lights up orange; the name comes last. Play it once.
- **The loader.** It passes the speaking orange round the four faces. Show it for waits over 400 ms.

{{asset motion/loader}}

## In the app

- **Speaker changes** take 160 ms: the orange moves to whoever is talking.
- **Admission.** When a guest is let in, their empty card fills over 180 ms, then the page moves into the call.
- **Toasts** rise 8 px and stay for 6 seconds.
- **Reduced motion.** Everything happens in place.

{{asset motion/motion-spec}}
"""),
("GitHub", "Brand", """
{{asset github/social-preview}}

{{asset github/readme-header-light}}

The README header comes in light and dark, for a `<picture>` element with `prefers-color-scheme`.
"""),
("Hand-off", "Hand-off", """
The kit lives in `brand/` in the repository. Rebuild it with `bash brand/build/make.sh`, which needs Python with shapely, fontTools, uharfbuzz and segno, plus Node with Playwright and ffmpeg.

## What the pull request changes

- **The theme snapshot.** `packages/specimen/snapshot/tokens.css` and `manifest.json` are now Specimen's export of **CharMeet**. Every name Chartaab's export had is still there. The orange and the canvas colours are unchanged, so the tests that pin them still pass.
- **The snapshot scripts.** `packages/specimen/sync.mjs` and `validate.mjs` read the brand from the manifest. They accept `charmeet` (header "CharMeet design tokens, version N, from Specimen.") as well as `chartaab`, and the sync pulls from `/brands/charmeet`.
- **Fonts.** IBM Plex Sans and IBM Plex Mono are added to `apps/portal/public/fonts`, with their licences. Vazirmatn is already there.
- **`styles.css`.**
  - the Plex `@font-face` rules;
  - Persian size and leading under `:lang(fa)`;
  - `--cm-font-mono` and the new `--cm-*` names the architecture asks for;
  - the brand mark.
- **The brand component.** `brand.tsx` is new, with the wordmark in both scripts. `<Brand>` shows the faces and the name in the current language.
- **`public/` and `index.html`.** The first favicon, touch and web app icons, the manifest, and the icon sprite.
- **`brand/`** holds the whole kit.

## Left for the app

These are code changes, numbered as in `brand/ui-inventory.md`:

- **Replace lucide with the sprite** (`brand/icons/lucide-map.md`).
- **A state for each join decision, and the waiting room** (1 to 5).
- **Start for organizers** (2).
- **Times shown in a zone** (11, 12), and **one date formatter with a calendar setting** (29 to 31).
- **Schedule defaults** (13, 14).
- **People and roles on the detail page** (15).
- **A branded cancel dialog** (16; the tests need updating).
- **Confirm and undo for admin actions** (18).
- **Toasts and the four kinds of notice** (20, 21).
- **Field errors** (22) and **focus** (23).
- **Persian fixes** (10, 45 to 48).

Lift the components from `brand/ui/charmeet.css`. Each screen in `brand/screens/` shows the result.
"""),
]


def main():
    for i, (title, section, body) in enumerate(PAGES, 1):
        write(f"guidelines/{i:02d}-{title.lower().replace(' ', '-')}.md", f"---\ntitle: {title}\nsection: {section}\n---\n{body.strip()}\n")
    print(len(PAGES), "pages")


if __name__ == "__main__":
    main()
