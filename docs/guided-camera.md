# Guided camera

"Take photo" on Findings, Grading and Healing opens it, on the foot arm, when the browser offers a
camera. Otherwise, and always from one button inside it, the phone's own camera opens as before.
The pressure injury arm is unchanged. From v11.83. Measured on 31 December 2026.

## The four signals

| Signal | How | Limit |
|---|---|---|
| Light | The reading the app already refuses dark photographs on (`docs/photo-light.md`) | 50 |
| Shiny spot | Share of the middle of the picture that is pure white | 10 %, a working limit |
| Focus | How much fine detail one more blur would remove, 0 to 1 | 0.30, measured below |
| Distance | Whether the app's own outline is whole, large enough (150 cells) and inside the oval | the app's existing limit |
| Angle | **Not measured.** A phone knows its own tilt, not how the wound lies | by eye |

Distance does not say nearer or further. A wound photographed too close breaks into small pieces in the
outline and looks the same as one too far away, so the advice is "Fit the whole wound in the oval". It can
also say "good" about a wound that is too close. It is a prompt, never a refusal.

## Why 0.30 for blur

29 public photographs (FUSeg validation, every seventh) were blurred six ways and outlined again by the
app. Each outline was compared with the expert's. On the unblurred photographs the mean overlap (Dice) was
0.68; under the strongest blur it was 0.06. The table uses the 24 whose outline was good to begin with
(Dice 0.5 or more) and counts how often blur cost more than 0.1.

| Focus reading | Readings | Outline clearly worse |
|---|---|---|
| under 0.15 | 25 | 25 |
| 0.15 to 0.20 | 25 | 19 |
| 0.20 to 0.25 | 37 | 23 |
| 0.25 to 0.30 | 9 | 8 |
| 0.30 to 0.35 | 16 | 2 |
| 0.35 to 0.40 | 11 | 3 |
| 0.40 to 0.50 | 21 | 3 |

Below 0.30: 75 of 96 (78 %). Above: 8 of 48 (17 %). Unblurred, the lowest reading was 0.57 in 66 FUSeg
photographs and 0.59 in the app's 14 samples, so none would be stopped.

## What this does not show
- The blur was made by computer. No nurse, no ward and no real phone was involved.
- Several readings come from each photograph, so they are not independent.
- A camera frame is smaller than a photograph from the phone's own camera. The AI reads a smaller copy still,
  so it loses nothing, but the picture is not for printing large.

## Needs an approved source
How far to stand, which ruler to use, how to position the foot and whether to clean the wound first. The app
says nothing about these.

## Privacy
The view, the photograph and the faint copy stay in memory until the camera closes. Nothing is saved to the
phone or sent. On Healing the faint copy is the first photograph while the page is open. At a later visit the
nurse has to choose the last photograph, because the app keeps none.

Checks: `node docs/guided-camera-check.mjs`

## Found on a real iPhone (31 December 2026, fixed in v11.86)

- An iPhone zooms the page in on a field with text under 16px and leaves it zoomed. The camera then ran
  off both sides and the shutter went under the browser's bar. Fields are now 16px on touch screens, and
  the camera always covers what is really visible, whatever the zoom.
- Pointed at a wall it said "press the button". It now says no wound was found. The outline can miss a
  real wound, so the photograph can still be taken.
- Held sideways, the picture shrank to a strip. It now sits beside the buttons.
