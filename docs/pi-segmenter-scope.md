# Scoping a pressure-injury segmenter

**Status:** scope only. Nothing here is built. Written 20 December 2026, after v11.50 stopped the
app reporting an area in the pressure-injury arm.

## Why this is on the table

The outline model is FUSeg — 787 photographs of diabetic foot ulcers and nothing else. On a
pressure injury it does not find the wound; it returns a mask of roughly the size it always
returns, in the wrong place. Measured as a share of the frame against the card's own
`mean_predicted_area_frac` of 2.3 %: `pi_sloughy` 0.4 %, `pi_granulating` 1.0 %, `pi_cavity`
1.7 %, the healing pair 3.7 % and 2.3 % — against wounds filling a fifth of the photograph.

The pressure-injury arm is therefore assessment-only: tissue appearance and the clinician's own
staging, no geometry. This document asks what it would take to give it geometry back.

## The short answer

It is feasible, the public data exists, and the realistic target is **Dice ≈ 0.75** against
**0.85** for the current foot-ulcer model. The work is not the training. It is two things the
data brings with it: a **mask definition that does not match what this app measures**, and a
**non-commercial licence**. Both are decisions for you, not engineering problems.

## What public data actually exists

| Dataset | Wound types | Images | Pressure-injury images | Masks |
|---|---|---|---|---|
| **WOUNDSEG** (WSNet, WACV 2023) | 8 | 2,686 | **636** | binary, 384×384 |
| AZH Woundcare (FUSeg's source) | 1 — foot ulcer | 1,109 | 0 | binary |
| Medetec | 1 — foot ulcer | 607 | 0 | binary |

WOUNDSEG is the only usable source. Its 636 pressure-injury images are the second-largest class
in it, behind venous (690) and ahead of diabetic (441). For comparison, the current foot-ulcer
segmenter was trained on 787 images and reaches Dice 0.85, so 636 is the right order of magnitude.

**Annotation.** Three qualified wound specialists annotated 3,000 images collected June 2015 –
March 2019 using Django-labeller, reduced to 2,686 after two sanity checks. The paper reports an
**intra**-annotator agreement of ~0.95. Note that this is self-consistency, not agreement between
annotators — the paper gives no inter-rater figure, so how far three specialists agreed with each
other on these masks is unknown.

**Expected performance, with our architecture.** The paper reports Dice per wound type per
backbone. The relevant rows are the MobileNet ones, because that is what this app ships:

| Architecture, MobileNet backbone | Pressure | Diabetic |
|---|---|---|
| U-Net (what `ml/train_segmentation.py` builds) | **0.749** | 0.719 |
| LinkNet | 0.744 | 0.719 |
| FPN | 0.771 | 0.722 |

Their best result overall, with a far heavier ensemble, is IoU 0.713 / Dice 0.847. We would be
aiming at the MobileNet U-Net row: **Dice ≈ 0.75**.

## The problem that is not obvious

**WOUNDSEG masks include the peri-wound skin.** The paper is explicit: *"we requested experts to
include the peri-wound skin area, i.e., the tissue surrounding a wound."* The mean annotated area
for pressure injuries is 12.5 % of the frame.

This app does not measure that. It measures the wound bed, and three things downstream assume it:

1. **Area in cm²**, reported as the wound and compared across visits.
2. **`tissueMap()`**, which classifies every pixel *inside the mask* as granulation, slough,
   necrosis or pale. Feed it a mask that deliberately includes intact skin and the tissue
   percentages become partly a measure of the patient's skin — the exact failure the per-patient
   necrosis datum was built to stop in v11.48.
3. **The peri-wound erythema measure**, which compares a ring *outside* the mask against skin
   further out. If the mask already contains the peri-wound skin, the ring starts in the wrong
   place.

So a model trained on WOUNDSEG as released would hand back a number that is confidently wrong in a
new way: too large, and polluted with skin. That is not an improvement on refusing.

Three ways round it, in increasing order of cost:

- **Accept and relabel the output.** Report it as "wound and peri-wound area", never as wound
  area, and suppress the tissue percentages and erythema in this arm. Cheap, honest, and much less
  useful — it would not support a healing comparison worth the name.
- **Re-annotate the 636 to the wound bed.** Roughly 636 masks at perhaps 1–2 minutes each with the
  existing mask as a starting point: **15–20 hours** of specialist time. This is the option that
  produces something the app can actually use.
- **Train on our own images instead.** See below.

## The licence position

- **Code:** `github.com/subbareddy248/WSNET` is MIT, "Copyright (c) 2022 OOTA SUBBA REDDY". The
  licence text covers "the Software" and says nothing about data.
- **Data:** the Hugging Face mirror `subbareddyoota/wseg_dataset` declares **CC BY-NC 4.0** —
  attribution, **non-commercial**.

Non-commercial is the issue. Your DrPH work is plainly fine. A model trained on it, with the
weights shipped in a publicly reachable application, is a harder question: whether trained weights
are a derivative of the training data is legally unsettled, and the cautious reading is that they
are. A Ministry of Health service is not obviously commercial, but "not obviously" is not a basis
for publishing weights. This needs an answer from someone with authority to give one before any
WOUNDSEG-derived model goes on the public URL — the same care this project already takes with
DFUTissue, which ships no licence file at all and is kept out of the repository.

An alternative that sidesteps it entirely: **ask the authors for permission in writing** for this
specific use. They published the data to be used, and a named hospital asking for a named purpose
is a reasonable request.

## Three routes

### A — WOUNDSEG as released, relabelled output
Train on the 636 pressure images as annotated. Report "wound and peri-wound area" and disable the
tissue percentages in this arm.
**Effort:** 2–3 days. **Outcome:** Dice ≈ 0.75 against their mask definition; no usable tissue
composition; healing comparison of limited value. **Licence:** NC question unresolved.

### B — WOUNDSEG re-annotated to the wound bed *(recommended)*
Take the 636, re-annotate to the wound bed only, fine-tune from the existing FUSeg encoder rather
than from ImageNet — the low-level features transfer, and this is why the existing pipeline is
reusable almost unchanged.
**Effort:** 15–20 hours specialist annotation + 2–3 days engineering. **Outcome:** a model the app
can use as it stands, no downstream changes. **Licence:** NC question still applies; re-annotation
creates a derivative, it does not launder the images.

### C — HTPN's own images
Annotate pressure-injury photographs from the wound unit to the same standard. The unit is already
photographing these wounds with a ruler in frame.
**Effort:** 400–600 images to collect and annotate; several months at realistic clinic throughput,
plus the governance to use patient images for model training — a different and heavier
conversation than using them as de-identified demonstrations.
**Outcome:** the only route that gives Malaysian skin tones, our cameras and our wards, which is
the gap the study exists to measure. **Licence:** clean, and ours.

**B then C** is the sensible order: B gives a working arm in a fortnight, C replaces it with
something defensible and local, and B's annotation protocol is the one C reuses.

## What would change in the app

Little, if route B is taken, which is the argument for it.

- `ml/train_segmentation.py` already builds the right architecture. It needs a second data loader
  (WOUNDSEG's layout, 384×384 → 224) and an `--init` flag to start from the existing encoder.
- A second model folder, `seg-pi/`, with its own `metrics.json` carrying `applies_to_arm: "pi"`.
- Model loading picks the segmenter by arm instead of loading one. This is the only real change,
  and it is small: the v11.50 guard asks the loaded card which arm it covers, so once the right
  card is loaded the refusal lifts on its own. No refusal logic has to be found and undone.
- Payload: +12 MB, loaded only in the arm that needs it.
- The release checks added in v11.50 will need their expectations inverted for the PI arm, and
  should keep a check that an arm with *no* matching segmenter still refuses.

## What "good enough" has to mean

Dice is not the acceptance test. The app's claim is a measurement, so the test is the measurement:

1. **Dice ≥ 0.70** on a held-out pressure-injury split, and the predicted centroid inside the true
   wound in ≥ 85 % of cases — the two figures the current card reports, so they stay comparable.
2. **Area agreement**, not overlap: predicted cm² against ruler-measured cm² on a set of HTPN
   photographs, reported as Bland–Altman limits of agreement. A model can score Dice 0.75 and
   still be useless for tracking healing if its bias moves with wound size.
3. **Test–retest on the same wound**, two photographs minutes apart. This also settles the
   `HEAL_NOISE_PCT = 20` placeholder, which is currently a guess.
4. **Across skin tones.** The necrosis work in v11.48 found the app scoring a patient's skin as
   eschar because the threshold was a pale-skin constant. Segmentation can fail the same way and
   nobody would see it in a mean Dice. Report Dice stratified by peri-wound skin lightness.

Until 2 and 3 exist, the arm should report an area but not a healing percentage.

## Open questions

- Who can rule on CC BY-NC 4.0 for a Ministry of Health deployment?
- Who does the re-annotation, and against what written definition of the wound margin? Route B's
  value depends entirely on that definition matching what `tissueMap()` assumes.
- Is a pressure injury's area even the right measure? Depth and undermining matter more clinically
  and no photograph carries them. A defensible area may still be the wrong thing to track.

## Sources

- Oota S. R. et al. *WSNet: Towards an Effective Method for Wound Image Segmentation.* WACV 2023.
  Dataset statistics Table 1; per-type Dice Table 9; annotation protocol §3.
- `github.com/subbareddy248/WSNET` — code, MIT.
- `huggingface.co/datasets/subbareddyoota/wseg_dataset` — data, CC BY-NC 4.0.
- Wang C. et al. *Fully automatic wound segmentation with deep convolutional neural networks.*
  Sci Rep 2020;10:21897 — AZH / FUSeg, the current model's training data.
- `dfu/seg/metrics.json` — the current model's card.
