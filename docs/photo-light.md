# Too dark to read: where the limit comes from

Applies to the diabetic foot arm of Wound Vision from v11.72. Measured on 30 December 2026.

## The fault

Dead tissue is recognised by being dark and drained of colour. A badly lit photograph is dark and
drained of colour all over. Dimmed copies of wounds with no dead tissue were therefore reported as
"Necrosis or eschar: Present", with no warning.

## What is measured

The lightness (CIE L\*, 0 black to 100 white) that only the brightest 1 % of the photograph exceeds,
with black padding left out. Below **50**, the AI is not run on that photograph.

The brightest part is used because it shows the light and not the patient. A ruler, paper, a dressing
or the shine on wet skin is bright in any well-lit photograph, whatever the colour of the skin. The
obvious alternative, how dark the picture is on the whole, measures the skin as well: with the middle
(median) lightness and a limit of 45, 40 of the 200 FUSeg validation photographs would have been
turned away although nothing was wrong with them.

## Why 50

Each photograph was darkened by 1 to 5 stops, halving the light each time, and read again by the
app's own outline and tissue code. 37 foot photographs were used, most of them public (FUSeg) and a few
local ones read offline: 24 of them had no necrosis reading
to begin with, and the table is about those 24. "False" means the app now reported necrosis (5 % of
the wound bed or more).

| Brightest 1 % of the photograph | Readings with an outline | False necrosis |
|---|---|---|
| under 40 | 41 | 31 (76 %) |
| 40 to 50 | 13 | 7 (54 %) |
| 50 to 60 | 16 | 2 (13 %) |
| 60 to 70 | 7 | 1 (14 %) |
| 70 to 80 | 13 | 1 (8 %) |

Together: 38 of 54 (70 %) below the limit, 4 of 36 (11 %) above it. Readings from one photograph are
related to each other, so these are not independent observations.

## The dim warning, 50 to 70

From v11.73 a photograph between 50 and 70 is still read, but its necrosis row says "Photo is dim, check
by eye. Shadow can look like dead tissue." In the table above that band holds 3 of the 4 false readings
left over the limit. As taken, 0 of the 1,010 FUSeg and 8 of the 160 Medetec photographs fall in it.
From v11.74 the referral note carries the same caution under its wound bed figures. Healing does not.

## How often an ordinary photograph is turned away

| Photographs, as taken | Number | Turned away | Lowest value |
|---|---|---|---|
| FUSeg | 1,010 | 0 | 71.7 |
| Medetec foot ulcers | 160 | 0 | 60.7 |
| The app's own samples | 14 | 0 | 62.4 |
| FUSeg, cropped tight so the wound fills half the frame | 181 | 5 (3 %) | 44 |

The last row is the known cost: a very close photograph with nothing bright in it can be turned away
although the light is adequate. That is why the message asks for a ruler or white paper in view.

## What this does not show

- The darkness was simulated. A real dark photograph also has noise, blur and the phone's own
  brightening, and none of these was tested.
- It does not remove the fault, it catches most of it. A dim photograph just above the limit can
  still give a false necrosis reading, and the figure can still be too high where some necrosis is real.
- Few photographs of dark skin were available. The rule was built not to depend on skin colour and one
  artificial very dark example is in the release check, but this has not been shown on a proper sample.
- Blur, glare and coloured light are not checked.
- The pressure injury arm has the same weakness and is not changed.

The check is `node docs/release-check.mjs --only toodark`.
