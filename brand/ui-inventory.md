# CharMeet portal: inventory and UX problems

Read from the repo at 5e443d3 (2026-11-29). Paths are relative to the repo; the frontend is `apps/portal/src/`. Font coverage was checked from the TTF cmaps, and the date outputs by running the portal's `Intl` calls in Node 24.

## 1. Constraints

### Theme validator (`packages/specimen/validate.mjs`, `pnpm design:validate`)
- **Manifest (:89-91):** `snapshot/manifest.json` needs `brand === 'chartaab'`, an integer version, and the sha256 of `tokens.css`. A new brand name means a Specimen export or a validator change.
- **Header (:18):** the CSS must contain `Chartaab design tokens, version N, from Specimen.` and stay at or under 250,000 bytes.
- **Selectors:** exactly `:root`, `[data-theme="light"]`, `[data-theme="dark"]`, and `:root:not([data-theme])` inside the only allowed at-rule, `@media (prefers-color-scheme: dark)`. So no `[dir=rtl]`, `:lang(fa)`, contrast or motion sets, and no `@font-face` in tokens.
- **Declarations:**
  - custom properties only, named `/^--[a-z0-9-]+$/`;
  - values must match `/^[\w\s#.,()%'"-]+$/`: no `/ + * : !`, so no `calc(a + b)` or `rgb(… / …)`;
  - no `url()`, `image()`, `expression()` or `attr()`, no `!important`, no duplicates.
- **Required in every mode** (or inherited from `:root`):
  - colors: `color-bg, -surface, -raised, -sunken, -line, -text, -muted, -accent, -on-accent, -accent-soft, -link, -focus`;
  - status: `status-{bad,ok,info,wait}-{text,bg}`;
  - other: `font-display, font-text, size-body, space-4, radius-large, motion-base`.
- **Hex only:** contrast colours must be 6-digit hex.
- **Contrast pairs** (light, dark, auto):

  | Pair | Minimum |
  |---|---|
  | text/bg, muted/surface, on-accent/accent | 4.5 |
  | link/surface, link/accent-soft | 4.5 |
  | info, bad, ok text/bg | 4.5 |
  | focus/surface | 3 |

- **References:** every `var()` in `styles.css` must be declared in styles.css or in the tokens' `:root`.

### End-to-end tests (`tests/e2e/`)
- **Body background:** exactly `rgb(255, 255, 255)` light and `rgb(18, 19, 22)` dark (foundation:28, persian:24, mcp:340).
- **`--cm-primary` must be `#ff5b23`** (foundation:31). A different accent means changing this test.
- **Page title:** exactly `CharMeet` (foundation:30).
- **No vendor name:** `main` never contains "jitsi" (foundation:29).
- **Headings:** an h1 inside `role=main` on every route, in both themes (foundation:161-167).
- **Storage:** localStorage keys `charmeet-theme` and `charmeet-language`.
- **Width:** no horizontal overflow at 360 px on the join page, admin, and MCP consent.
- **Persian:** the language toggle sets `lang="fa" dir="rtl"`. Its accessible name is `Language` in English.
- **Native confirms:** rotate and cancel use `window.confirm`, accepted through `page.once('dialog')`. The Persian cancel text must be exactly `از لغو این جلسه مطمئن هستید؟`. A custom modal needs test changes.
- **Controls:**
  - Theme and Language are `<select>` elements with values `dark` `light` `fa` `en`.
  - Overview tabs and the calendar's `All` stay `role=button`.
- **Class and element hooks:** `.account-row`, `.recovery code`, `.profile`; a `video` element appears with the preview.
- **Setup key:** stays a textbox named `Authenticator setup key`. A QR code can be added, not substituted.
- **MCP consent:**
  - one unchecked checkbox per scope (no select-all);
  - `Signed in as <username>` in one element;
  - the return address has `dir="ltr"`;
  - `Approve selected access` is disabled at first.
- **Join headings:** a guest sees `Meeting details` / `جزئیات جلسه` and never the title; a member sees the title.
- **Inputs accept typed values:**
  - Time zone: `Asia/Tehran`.
  - Starts and Ends: `2099-12-03T10:00`.
  - Codes accept Persian digits and 16 characters.
- **End-before-start error:** `زمان پایان جلسه باید بعد از زمان شروع آن باشد.`
- **Labels are found by name:**
  - sign-in and password: Username, Password, Current password, New password, Confirm new password, Verification code;
  - admin: Display name, Email, Temporary password, Confirm temporary password, Search accounts;
  - meeting form: Title, Time zone, Starts, Ends, Search members, Meeting link;
  - MCP: the scope labels.

### Platform
- **CSP** (`infra/Caddyfile:13`): `default-src 'self'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'`, plus X-Frame-Options DENY.
  - No external fonts, CDNs or images, and no inline script.
  - An embedded Jitsi on another origin needs a `frame-src` change.
- **Fonts and icons:** local TTFs in `apps/portal/public/fonts`. No favicon, SVG logo or web manifest.

### Persian and RTL today
- **Direction:** the language is stored in localStorage (default `en`). `<html lang dir>` is set after mount; `index.html` ships `lang="en"` with no `dir`.
- **Translation:** a flat dictionary in `i18n.ts`, which falls back to English silently.
- **Fonts:**
  - body: Vazirmatn;
  - headings and the wordmark: Alexandria first, which **has no ZWNJ (U+200C) or U+06C0**.
- **Bidi:** user data sits in `<bdi>`; links, codes, zones and email are `dir="ltr"`.
- **Digits:** Persian through `Intl`.
- **Dates are inconsistent:**
  - lists: `Dec 3, 2099, 6:30 AM` / `۳ دسامبر ۲۰۹۹، ۶:۳۰`;
  - sessions and audit: `12/3/2099, 6:30:00 AM` / `۲۰۹۹/۱۲/۳, ۶:۳۰:۰۰`;
  - MCP expiry in Persian: Solar Hijri `۱۴۷۸/۹/۱۳`;
  - native date inputs follow the browser's language.

## 2. Screens (file:line)

- **Routing** (main.tsx:46-68):
  - Every navigation is a full page load.
  - `/m/<slug>[/wait|/live]` is the public join page, rendered before auth resolves.
  - Loading shows the public header plus `Loading…`.
  - Unknown paths show `Page not found` with `Return home`.
- **Shell** (main.tsx:13-44):
  - skip link;
  - sidebar nav: Overview, Calendar, Settings, Administration;
  - profile and Sign out;
  - at 720 px and under, a menu button that pushes the content down.
- **Public header** (ui.tsx:42-51): the brand, a language toggle (`فا`/`EN`, named Language) and a theme toggle (Monitor icon).
- **Sign in** (account.tsx:35-61): the BrandCard beside the form. `Sign in`, `Enter your account details.`, Username, Password, the errors.
- **Two-factor step:** `Verification code` (6–16 characters), `Verify and sign in`, `Back to sign in`.
- **Forced password change:** labels the temporary password `Current password`; there is no sign-out.
- **Overview** (meetings.tsx:42-90):
  - h1 `Meeting overview`, with `New meeting` and `Schedule a meeting`;
  - tabs `Upcoming meetings`, `Your invitations`, `History`;
  - rows: glyph, title, time, a status pill (Scheduled, Starting, Active, Canceled, Ended), an arrow;
  - a side panel to open a meeting link;
  - a permanent notice that live video is in development.
- **New, schedule and edit** (meetings.tsx:135-240):
  - Title, Description, Meeting type, Time zone (free text over about 400 IANA ids), Starts and Ends (`datetime-local`);
  - the daylight-saving choice appears only after a failed submit;
  - guest access is on by default;
  - the member picker invites people and adds co-hosts.
- **Meeting details** (meetings.tsx:242-297):
  - the status, the title, the time and zone, the description;
  - the read-only link, `Open meeting page`, `Copy link`, `Calendar file`;
  - for owners, `Rotate link` and `Cancel meeting` (native confirms);
  - no people section.
- **Join page** (meetings.tsx:348-372):
  - `/wait` and `/live` render the same page;
  - members see the title, guests see `Meeting details`;
  - notices; `Sign in` or `Return home`;
  - the camera and microphone preview (meetings.tsx:302-346);
  - **no** guest name, request to join, waiting room, lobby or live room;
  - the decisions `WAIT_FOR_HOST`, `LOBBY_REQUIRED`, `DIRECT_PARTICIPANT` and `MODERATOR_DIRECT` are ignored.
- **Calendar** (meetings.tsx:96-124): a filtered list. Today, All, Previous, a date input, Next. The raw zone shows as the subtitle.
- **Settings** (account.tsx:166-241, mcp.tsx:52-74): Appearance (Theme, Language), Account, Change password, two-factor setup (key as text, recovery codes, Continue), MCP connections, Sessions.
- **Administration** (account.tsx:273-413): Create account, service status, Workspace policy (guest access), Audit (10 rows), and Accounts (search; per-row Disable/Enable, meeting creation, Reset password; pages).
- **MCP consent** (mcp.tsx:8-50): sits inside the workspace shell; 19 scope checkboxes, Approve, Deny, Switch account.
- **Shared states:** loading is text only; notices are info or error only. There is no modal, toast, table, menu, tooltip or skeleton.

## 3. Brand today
- **Symbol:** a 32 px orange tile with 3×2 dots of about 2.7 px in `--color-hole` (styles.css:96-97).
- **Wordmark:** "CharMeet" in Alexandria 700 at 19 px, always LTR, even in the Persian UI (ui.tsx:38).
- **BrandCard:** orange; its clipped corner mirrors in RTL, but the square corner's radius is physical (styles.css:112 vs :114). It holds a Clapperboard icon, 4×3 holes, and "Your meetings. Your infrastructure."

## 4. Icons (lucide)
- **In use:** LayoutGrid, CalendarDays, Settings2, ShieldCheck, LogOut, Globe2, Monitor, AlertCircle, Menu/X, Clapperboard, Video, VideoOff, ArrowUpRight, Plus, CalendarPlus, Link, Chevron left/right, Search, Clock3, ArrowRight, KeyRound, UserPlus.
- **Icons with more than one meaning:**
  - AlertCircle: info, success and error;
  - CalendarDays: four uses;
  - ShieldCheck: admin and two-factor;
  - Link: open and copy;
  - ArrowUpRight: same-tab links;
  - Video: two uses;
  - Monitor: the theme toggle.
- **Sizes:** 16 to 36 px, with three stroke widths.

## 5. Tokens
- **Aliases:** `--cm-*` in styles.css:4-26. `--cm-warning` is unused.
- **Missing aliases the spec asks for:** overlay, text-inverse, tile, tile-active-border, toolbar, lobby-pending, recording, font-mono, control-height, shadow (architecture doc :623-628).
- **Raw tokens used directly:** status backgrounds, `--color-hole`, spaces, radii, cut, hole, layout, icon, layer, motion.
- **Hard-coded values in styles.css:** color-mix percentages (73, 87, 84), letter-spacing (-.035/-.015/-.04/-.055em), breakpoints (1024, 720, 390), aspect ratios (1.08, 16/9), the physical brand-card radius.

## 6. UX problems, most important first
1. **The join page is a dead end:** no guest name, no request to join, no waiting state; `/wait` and `/live` are identical. Design a state for each join decision.
2. **The organizer has no Start or Join.** Add a primary `Start meeting`, disabled with a reason while unavailable.
3. **The guest page `Meeting details` shows no details,** and nothing says the host must approve. Add "The host will let you in" and what happens next.
4. **There's no waiting experience:** no refresh, countdown, host-arrived announcement or early-join window. Poll, show "Starts in 12 min", announce in `aria-live`.
5. **The preview asks for devices where you can't join.** Offer it only when joining is possible, and say why.
6. **Developer wording reaches users:** "Live conferencing is unavailable in this build." Use plain copy, and drop it from the guest page.
7. **Malformed links:** show sign-in or `Page not found`. Signed-in users briefly see `Sign in`. Route every `/m/*` to the join page; hold the buttons until auth resolves.
8. **Full reloads flash the public header and `Loading…`.** Use client routing, or a shell skeleton.
9. **The theme and direction flash on load.** Use an external boot script (the CSP blocks inline scripts).
10. **Mistranslation:** account status `Active` shows as `در حال برگزاری`. Use a separate key: `فعال`.
11. **Times use different zones:** the browser's in lists, the meeting's on the detail page. Always show viewer time with a zone label, plus the organizer's zone when it differs.
12. **Time zone entry is weak:** raw IANA ids, even in Persian. Use a searchable picker with localized names and offsets, plus a preference.
13. **The schedule form starts blank** and checks end-before-start only on the server. Default to the next half hour, keep the duration when the start changes, and check inline with the same message.
14. **The daylight-saving choice appears only after a failed submit.** Detect it as the user types.
15. **Detail hides the people and your role.** Add a People section and role badges.
16. **Cancel uses a native confirm** in the browser's language and doesn't mention invitees. Use a branded dialog that names the meeting and who it affects (needs test changes).
17. **Rotating the link doesn't explain the impact.** Say what breaks, then offer to copy the new link.
18. **Admin Disable and the meeting-creation toggle happen instantly,** even on yourself. Confirm, warn when it's you, and offer undo.
19. **Session and MCP revocation give no confirmation, and sessions show no device.** Use "Sign out this device", add "Sign out other sessions", and show device details.
20. **No success feedback** for account creation, policy saves and toggles; the .ics file is always named `charmeet.ics`. Use toasts, and name the file after the meeting.
21. **Success looks like info and never goes away.** Add info, success, warning and error variants; auto-dismiss success.
22. **Errors aren't tied to fields.** Add field-level messages and `aria-invalid`.
23. **Focus is lost** on sign-in to the code step, on setup, in forms, notices and the menu. Move it to the new heading or field.
24. **Deep links are lost at sign-in.** Keep any same-origin `next`, and redirect `/login` to `/home`.
25. **The overview tabs overlap,** and past meetings show "Scheduled". Define the tabs clearly, add role badges, show "Ended".
26. **`New meeting` isn't instant.** Make it a one-click "Meet now".
27. **Empty states are generic,** with no action. Give each tab its own copy and an action.
28. **The calendar is a filtered list.** Add a week strip with markers and time-only rows.
29. **Native date pickers ignore the app's language.** Use a localized picker or a Persian preview.
30. **Date formats and calendars are inconsistent.** Use one date utility, and let people choose Gregorian or Solar Hijri.
31. **The detail range repeats the date.** Use `formatRange`.
32. **The device preview is minimal:** one prompt for both devices, no meter, selectors or toggles. Build a pre-join card.
33. **Two-factor setup:** no QR code, codes can't be copied or downloaded, no saved check, no Cancel. Add all four.
34. **The forced password change doesn't explain itself.** Add an intro, a `Temporary password` label and sign-out.
35. **Sign-in basics:** add show password, autofocus, and code-format help.
36. **Account creation** has no confirm field or password generator. Add Generate, Copy and Reveal.
37. **The admin status panel is crowded.** Use separate cards, and an audit table with actor and target.
38. **Admin rows have three equal buttons.** Use a status pill, an overflow menu and role editing.
39. **The member picker is silent:** no spinner, no limit hints, and placeholder names. Add a hint, a spinner and the limits.
40. **The form's list of invitees is titled `Your invitations`.** Rename it "Invited members".
41. **`Link copied` never resets.** Use a short toast in `aria-live`.
42. **MCP consent sits inside the shell, and scopes aren't grouped.** Use a focused layout with Read / Change / Administration groups and helper text.
43. **The public toggles are ambiguous,** and the language toggle's name fails WCAG 2.5.3. Use a sun/moon/system control, and visible text that matches the name.
44. **The mobile menu pushes content, with no scrim, Escape or focus handling.** Make it a drawer.
45. **Translation gaps and stitched sentences** (`Signed in as <username>`, `Expires <date>`). Use placeholder messages, plus a CI check.
46. **The heading font lacks ZWNJ.** Use a display face with full Persian coverage, or put Vazirmatn first under `:lang(fa)`.
47. **Persian type gets no size adjustment.** Use 16 px or more for Persian body text, with more leading.
48. **LTR fields are left-aligned under Persian labels.** Align them to the end.
49. **Brand:** physical radius in RTL, dots of 2.7 px, no favicon or SVG logo.
50. **Low-level accessibility:** secondary button borders at 1.2:1; `aria-label` on a plain div; a 25 px brand target; tight padding at 390 px; no skip link on public pages; the link input is too strict.
