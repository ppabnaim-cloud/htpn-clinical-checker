# Demo image provenance

Every image shipped in this folder, where it came from, and on what basis it is published.
A demo image in a public repository is a publication; nothing goes here without an answer
in both columns.

## Diabetic foot ulcer samples — FUSeg 2021, validation split

| File | FUSeg id | Outline agreement with the expert mask (Dice) |
|---|---|---|
| `small_leg_ulcer.jpg` | 0068 | 0.77 |
| `sloughy_heel_ulcer.jpg` | 0046 | 0.70 |
| `large_ankle_ulcer.jpg` | 0729 | 0.94 |
| `necrotic_forefoot_ulcer.jpg` | 0136 | 0.90 |
| `plantar_eschar_ulcer.jpg` | 0971 | 0.96 |

All five are from the **validation** split, so neither the segmentation model nor the
classifier was trained on them. Dice is measured with the component-merge rule the app
ships (largest region plus any region ≥ 10 % of it within 2.5 equivalent diameters).
0.70 is kept on purpose: a demo that shows only its best cases is an advertisement.

Source: FUSeg 2021 / AZH Wound and Vascular Center. Wang C. et al., *Sci Rep*
2020;10:21897. github.com/uwm-bigdata/wound-segmentation.

**Open question for the project owner:** confirm the FUSeg terms permit redistributing
these five images inside a public repository. If they do not, they come out and the demo
runs on locally loaded images instead.

`landscape_offcentre.jpg` and `portrait_phone.jpg` are 0729 and 0046 re-framed into 4:3
and 9:16 shapes with the wound off-centre. They exist to demonstrate that letterboxing
discards nothing at the edge of the frame. Derived images, same provenance.

## Pressure injury samples — HTPN wound unit

| File | Appearance |
|---|---|
| `pi_sloughy.jpg` | depth obscured by slough and eschar |
| `pi_granulating.jpg` | full-thickness wound with a granulating bed |
| `pi_cavity.jpg` | deep cavity with necrotic edging |

Source: wound unit, Hospital Tengku Permaisuri Norashikin, Kajang.

**Released for publication by** Dr Naim, as custodian of these images,
on 23 September 2026.

**De-identification performed before they were added:** no ruler, name or identity card
number in frame; no face, wristband or bed label; EXIF metadata absent (verified — no GPS,
no camera serial, no timestamp); a burned-in date and time was cropped from
`pi_granulating.jpg` and packaging labels were cropped from the other two.

These carry no expert mask, so no outline score is shown for them.

## Healing-pair samples — HTPN wound unit

| File | Appearance |
|---|---|
| `heal_dfu_day0.jpg` | a long lower-leg ulcer, bed largely slough and fibrin |
| `heal_dfu_day21.jpg` | the same wound three weeks later, bed red and granulating |

Source: wound unit, Hospital Tengku Permaisuri Norashikin, Kajang. The same patient on
two visits three weeks apart.

**Released for publication by** Dr Naim, as custodian of these images,
on 19 December 2026.

**De-identification performed before they were added:** the patient's name, I.C. number,
the handwritten date of care and the hospital's name were destroyed with an opaque fill
in every place they appear; a sharps-container label, already illegible, was removed as
well; no face, wristband or bed label is in frame; EXIF metadata absent (verified — the
uploads carried none and Pillow writes none). `docs/make-healing-pair.py` records every
rectangle that was destroyed and what each one held. The originals are held offline by
the custodian and are deliberately not in this repository.

**A documented exception to the no-ruler rule.** The rule above is that a demo image
carries no ruler, because a ruler is where the name and the I.C. number live. The Healing
tab cannot measure anything without one. So on these two the graduations and numerals are
kept and the label band is destroyed. This is the only place in this folder where a ruler
appears, and it is why the fill had to be applied rather than the image cropped.

**The fill is grey, not black.** The tissue rule reads `V < 0.22` as necrosis, so a black
rectangle in frame is read by the model as dead tissue. Measured on `heal_dfu_day0.jpg`:
the original segments to 2.99 % of frame, a black fill to 2.46 %, the grey fill shipped
here to 2.55 %. Redaction is therefore not free — it costs about 15 % of the measured
area even in its best form, and nothing measured on these two images belongs in a results
table.

**The later image cannot be measured, and that is why it is here.** The outline model
finds only 0.08 % of frame on `heal_dfu_day21.jpg`, against an obvious wound; the tissue
map comes back `sparse`, so `captureHealSlot()` records `area_state: 'sparse'` and the
comparison refuses the pair and names the reason. This was checked on the unredacted
original too, which fails the same way, so the redaction is not the cause. The pair is
shipped as a worked example of a refusal rather than of a result: a demo that only ever
succeeds teaches a reader to expect success, which is the wrong lesson for a tool whose
honest answer is often "not from this photograph". It is also a real failure case worth
keeping for the training backlog.

## What these images are for

They are demonstration images, shipped so the app has something to show on the pressure
injury arm. They are not study data and carry no expert mask, so nothing measured on them
belongs in a results table.

Note that publishing an image in this public repository is a different act from analysing
it inside the hospital: anyone on the internet can fetch these three files, and a file that
has been published cannot be recalled. That is why the de-identification above was done and
recorded, and why a fourth image should not be added here without the same treatment.

## Images previously shipped here and removed

Three files — `mild_plantar_ulcer.jpg`, `severe_infected_ulcer.jpg`, `deep_heel_ulcer.jpg` —
were captioned in the app as FUSeg images. They were not. Searching all 1,210 FUSeg images
at full resolution, the closest match to each differed by 60 to 70 mean pixel levels, where
an identical image differs by under 6. Their true source is unknown, and so are their
licence and their provenance. They were removed rather than re-captioned, and they
should not be restored.
