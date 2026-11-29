---
title: Type and Persian
section: Foundations
---
**IBM Plex Sans** sets English. **Vazirmatn** sets Persian, titles included: Alexandria has no zero-width non-joiner, so a heading like «نمای کلی جلسه‌ها» lost a character. **IBM Plex Mono** sets links, codes and time zones. All three are local files, as the CSP requires.

## Persian

- **Size and spacing.** Persian body text is one step up, 16 px, with 1.8 leading (`--size-body-fa`, `--leading-fa`). styles.css applies them under `:lang(fa)`, because the token file can't hold a language selector.
- **Digits.** Persian digits everywhere in Persian. Links, usernames, codes and time-zone ids stay Latin, in `dir="ltr"` fields aligned to the end of the line.
- **Dates.** One date formatter for the whole app, and a setting for Solar Hijri or Gregorian; Persian starts on Solar Hijri. Today's mix of three formats and two calendars goes.
- **Sentences.** Sentences are whole sentences with placeholders, never fragments glued together. «با حساب nima وارد شده‌اید», not "Signed in as" + name.
- **Mirroring.** Chevrons and arrows flip. The camera, the microphone and the faces don't.
- **The name.** The header shows «چارمیت» in Persian and CharMeet in English.

{{asset fonts/vazirmatn}}
