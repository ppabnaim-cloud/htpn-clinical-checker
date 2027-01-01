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
| `plantar_granulating_ulcers.jpg` | 0971 | 0.96 |

`plantar_granulating_ulcers.jpg` was shipped until 20 December 2026 as
`plantar_eschar_ulcer.jpg`, captioned "plantar eschar" with the alt text "a plantar ulcer
with black eschar". There is no eschar in the frame. It is a forefoot sole carrying two
separate granulating ulcers with callused margins, and the app reads it as 95 % granulation,
which matches the photograph. The name was noticed while checking a necrosis change against
it — the file was the control that should read no necrosis, and it did, which is when the
caption stopped making sense. FUSeg id 0971 is unchanged, so the identity of the image is
not in doubt; only the three places this project described it were wrong.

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

**Not offered in the app since v11.97.** Dr Naim asked for the pair to come off the Healing tab, because
a demo that never reaches a result does not show what the tab does. The failure itself has not been
fixed: the outline can still come out far too small on a clean, red, granulating wound. The files stay
here because the release checks use them as that failure case and the patient page's example shows them.

## What these images are for

They are demonstration images, shipped so the app has something to show on the pressure
injury arm. They are not study data and carry no expert mask, so nothing measured on them
belongs in a results table.

Note that publishing an image in this public repository is a different act from analysing
it inside the hospital: anyone on the internet can fetch these files, and a file that
has been published cannot be recalled. That is why the de-identification above was done and
recorded, and why a fourth image should not be added here without the same treatment.

## Pressure-injury healing pair — HTPN wound unit

| File | Appearance |
|---|---|
| `heal_pi_day0.jpg` | two sacral pressure injuries, both beds covered in dark eschar inside a red rim |
| `heal_pi_day42.jpg` | the same two injuries six weeks later, eschar gone, both beds granulating |

Source: wound unit, Hospital Tengku Permaisuri Norashikin, Kajang. The same patient on two
visits forty-two days apart (the interval is in the filenames; the actual dates are not, and
were destroyed).

**Released for publication by** Dr Naim, as custodian of these images, on 20 December 2026.

**These arrived already redacted, and the redaction was not sufficient.** Both printed cards
carry a patient-name field that someone had covered by hand before the images reached this
project. On `heal_pi_day0.jpg` the ascenders of the handwriting stood clear above the patch
and the date field leaked past its own; on `heal_pi_day42.jpg` a stroke of the name survived
beside the box. Patching over another patch leaves the result only as good as the patch
underneath, so neither was extended. The entire card below the graduations is destroyed
instead — on the first that is *Name, First name*, *SV No. / Date of birth*, *Date* and
*wound localization*, on the second *Patient Name* and *Date* — together with the dressing
branding and the printed strapline.

**Both carried a burnt-in date and time to the second** (`2025/11/27 16:29:18` and
`2026/01/08 10:52:43`). A timestamp is identifying: with a ward's dressing record it pins
the episode to one patient. Both are destroyed.

**Both are cropped** to remove the clinician's gloved hands, the soiled bed linen and the
perineal anatomy beyond the wound margin. The sacrum is an intimate site and the frame is
reduced to the wound and the skin around it.

The card is located photometrically rather than by a fixed rectangle, because it is tilted
in both frames; `docs/make-healing-pair.py` carries the method, every rectangle destroyed,
and what each one held. EXIF metadata absent (verified — the uploads carried none and Pillow
writes none). The originals are held offline by the custodian and are deliberately not in
this repository.

**The same exception to the no-ruler rule** applies as for the foot-ulcer pair, and for the
same reason: the graduations are kept so a scale can be set, and the label band is destroyed.
The fill is the card's own white rather than black, because the tissue rule reads very dark
pixels as necrosis.

**Neither image can be measured, and that is why they are here.** This pair is not a
demonstration of a healing measurement. It is the demonstration of a refusal, and of a
different one from the foot-ulcer pair above. There the later photograph would not segment
and the tissue map came back `sparse`. Here both photographs segment perfectly happily and
the result is still worthless: the segmentation model is FUSeg, 787 diabetic foot ulcers and
nothing else, and on a pressure injury it returns a mask of roughly the size it always
returns, in the wrong place. Measured as a share of the frame against `seg/metrics.json`'s
own `mean_predicted_area_frac` of 2.3 %: `pi_sloughy.jpg` 0.4 %, `pi_granulating.jpg` 1.0 %,
`pi_cavity.jpg` 1.7 %, this pair 3.7 % and 2.3 % — against wounds that fill a fifth of the
photograph. `pi_granulating.jpg` is a sacral injury covering most of its frame and comes back
as a few scattered cells.

Nothing in the size of those numbers gives the failure away, which is why no threshold could
catch it and why the app now refuses by wound type instead: `seg/metrics.json` records
`applies_to_arm: "dfu"`, `captureHealSlot()` records `area_state: 'untrained_arm'`, and the
comparison refuses the pair and says that no ruler and no re-shoot will help.

**Read this pair by eye.** The clinical change between the two photographs is real and
obvious — full-thickness eschar in November, granulating beds in January — and the app can
describe none of it numerically. That is the lesson the pair is here to teach.

## The ruler scales stored on the four healing samples

The Healing tab's **Load the demo pair** button (pressure injury side only since v11.97) sets each photograph's scale the way a
clinician sets it, by two points on the printed ruler, rather than by a px/cm number
nobody can check. Those two points are stored in the `HEAL_DEMO` table in `dfu/index.html`
as `scale: "x1,y1,x2,y2,cm"`, in the photograph's own pixels:

| file | points | graduations | cm | px/cm (source) |
|---|---|---|---|---|
| `heal_dfu_day0.jpg` | (527,280) → (911,280) | 0 → 9 | 9 | 42.67 |
| `heal_dfu_day21.jpg` | (431,806) → (1255,787) | 1 → 18 | 17 | 48.48 |
| `heal_pi_day0.jpg` | (89,70) → (692,120) | 1 cm tick → 15 cm tick | 14 | 43.22 |
| `heal_pi_day42.jpg` | (63,89) → (767,111) | 5 → 13 | 8 | 88.04 |

They used to be stored as `data-scale` attributes on the Findings gallery tiles, which made
that gallery the demo's data source. At Dr Naim's request the two diabetic-foot tiles — H and
I — were taken off the sample row in v11.65: they are the healing pair, and the Healing tab
offers them itself, so showing them a second time among the single-image samples invited them
to be used as something they are not. Had the scales stayed on the tiles, removing the tiles
would have removed the demo. Both arms' pairs are therefore described in `HEAL_DEMO`, whether
or not their tiles are shown. The pressure-injury pair is still listed in the PI gallery.

**How they were read, and how they were checked.** A first attempt measured the tick pitch
by autocorrelation and returned implausible figures (210 and 250 px/cm); it was abandoned.
Each pair above was instead read off two named graduations by eye, then **drawn back onto
the photograph and inspected at both endpoints** to confirm the line lands on the
graduations it claims. A stored scale that is wrong can therefore be seen, by drawing it,
and not only recomputed.

`pxPerCm` in the app is in viewer pixels, not source pixels, so the loader multiplies by
`fit.scale`. Dropping that multiply is a clean factor of 12.8 on `heal_dfu_day0.jpg`: it
prints 3.6 cm² for a wound the length of a shin, which is wrong but not obviously absurd.
`docs/release-check.mjs` therefore asserts the measured area falls in 20–80 cm², a band
read off the ruler rather than off the model.

**These scales are for the demonstration only.** The images are redacted, and the redaction
costs about 15 % of the measured area (above), so no figure the demo prints — 38.0 cm² on
the first foot-ulcer photograph as this is written — belongs in a results table.

## Why that figure changed from 45.9 to 38.0 cm²

Dr Naim's screen read 22.93 cm² for the first foot-ulcer photograph where this machine read
45.85 cm², on the same build and the same stored scale. The scale was never the explanation.
`VIEW` is a constant, nothing in the app reads `devicePixelRatio`, and none of the four
healing samples carries an EXIF orientation tag (checked: JFIF `APP0` only, no `APP1`), so
`pxPerCm` is 11.947 on every device that opens the page. His figure required a genuinely
smaller mask, which his tissue percentages — granulation 60 / slough 30 / necrosis 4 against
31 / 23 / 3 here — independently agreed with.

The cause was the resize that produces the model's 224 px input. `segment()` handed that
reduction to `drawImage` without setting `imageSmoothingEnabled` or `imageSmoothingQuality`,
so the filter was whatever the device chose. Measured on this photograph, with nothing else
altered:

| filter | mask | measured area |
|---|---|---|
| nearest neighbour | 724 px | 20.29 cm² |
| box average | 1356 px | 38.00 cm² |
| Chrome's default | 1636 px | 45.85 cm² |

A 2.26× spread on one wound, from one unspecified line. Setting `imageSmoothingQuality` to
`'high'` would not have fixed it: that value is implementation-defined too, so it pins the
request and not the result. The filter is therefore computed in JavaScript now, as a box
average — which is what PIL's `Image.BILINEAR` does on a reduction, and so what
`ml/train_segmentation.py` fed the model while it learned. 45.85 cm² was never the
trained-for answer; it was Chrome's answer.

Two consequences worth stating plainly. Any area this app measured before v11.58 was a
browser-dependent number and is not comparable with one measured after it. And the remaining
gap to Dr Naim's 22.93 cm² is not closed by this: a box average does not reproduce his
figure either, so the filter his device used is not yet identified, only shown to be the kind
of thing that can produce it.

### The classifier and the embeddings, pinned the same way (v11.59)

`segment()` was not the only model input resized by whoever wrote the browser. `cropCanvas()`
feeds the grade and infection heads, and on the first foot-ulcer photograph that crop is a
7.1× reduction — 1600×1030 of source into 224×144 of input — so those classifications carried
the device as well. Pinning it moved, on that photograph:

| output | browser default | pinned box average |
|---|---|---|
| infection | 0.475 | 0.360 |
| grade, deep or extensive | 0.776 | 0.696 |

That is the readout changing, not a rounding. `embed()`, which makes the 1280-d vectors for the
study classifier, is pinned for a stronger reason: those vectors are stored and trained on, so
an unpinned filter writes the device into the training set itself.

Where a crop *enlarges* rather than reduces, there is no source footprint to average and the
pinned path is not used: `drawReducedRect` falls back to `drawImage` with the smoothing flags
set explicitly, which does not make two devices agree but is the honest best when there is
nothing to average. Sample I's ROI is such a case — 110 source pixels enlarged to 224 — and
`docs/release-check.mjs` asserts it takes that path rather than silently replicating pixels.
So the device-independence claim holds for reductions, which is every ordinary photograph, and
not for a wound so small in frame that its crop must be enlarged.

**That change also moved the tissue percentages, which was not noticed when it shipped.**
`tissueMap()` runs the tissue model on `cropCanvas()`, so pinning the classifier crop pinned the
tissue model's input with it. Measured on the same machine, from the two commits:

| Sample H | v11.58 | v11.59 |
|---|---|---|
| granulation | 34.14 % | 31.93 % |
| slough | 20.43 % | **9.37 %** |
| necrosis | 3.98 % | 3.76 % |
| other | 38.50 % | 51.92 % |

Reported slough halved. The v11.59 note said only that the classifier probabilities had moved.

## The viewer canvas (v11.60)

`tissueMap()` does `getImageData` on `$('imgCanvas')` — the 448 px letterbox — and counts
granulation, slough and necrosis from those pixels. That draw was therefore a clinical input
wearing the clothes of a display draw, and on the demo photograph it is a 3.57× reduction, also
left to the browser. It is now pinned too. On this machine the effect is small, granulation
31.56 → 31.93 % and necrosis 3.98 → 3.76 %, because Chrome's reduction was already close to an
average. The size of the change here is not the point; its absence on another device is.

The pinned path ends in `putImageData`, which ignores the canvas transform and writes raw pixels
at an offset, so the letterbox geometry is asserted directly: the first and last non-black rows
of the viewer must equal `fit.oy` and `fit.oy + fit.dh - 1`. Shifting that offset by a single
pixel was red-proved and is worth recording, because the failure is not subtle in effect even
though it is invisible on screen — with `drawReducedRect` shared by all three call sites, a
one-pixel shift took the measured area from 38.00 to 69.14 cm².

### What the pinning costs

Averaging in JavaScript is not free. Measured on the development machine, per photograph:

| | `drawImage` | pinned |
|---|---|---|
| viewer reduction, 1600×1030 | 1.4 ms | 22 ms |
| viewer reduction, 4032×3024 | 6.4 ms | 77 ms |
| segmenter reduction, 4032×3024 | — | 58 ms |

So a 12 Mpx photograph costs roughly 135 ms of extra pixel work, against five to ten seconds of
inference. A phone is slower than this machine, but the ratio does not change: the filter is a
rounding error beside the models it feeds.

## Images previously shipped here and removed

Three files — `mild_plantar_ulcer.jpg`, `severe_infected_ulcer.jpg`, `deep_heel_ulcer.jpg` —
were captioned in the app as FUSeg images. They were not. Searching all 1,210 FUSeg images
at full resolution, the closest match to each differed by 60 to 70 mean pixel levels, where
an identical image differs by under 6. Their true source is unknown, and so are their
licence and their provenance. They were removed rather than re-captioned, and they
should not be restored.

## Use in the patient record example

`dfu/patient/?demo` shows `heal_dfu_day0.jpg` and `heal_dfu_day21.jpg` as an example record. No
further image was added. The dates shown are relative to today, and the dressing log, danger sign
and plan are invented. The page carries the banner "Example only. Not a real record."
