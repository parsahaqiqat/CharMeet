---
title: Colour
section: Foundations
---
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
