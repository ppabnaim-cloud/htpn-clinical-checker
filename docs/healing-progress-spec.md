# Wound healing progress — specification

**Status: design only. No application code has been changed.**
Prepared for Dr Naim Bin Abdul Malek, HTPN. Decisions taken 6 December 2026: ulcer site is
required on a healing-pathway image, a visit with no scale is recorded and marked rather than
refused, and the measurements live in the existing case log.

---

## 1. What it measures

**Headline: percentage area reduction (PAR) between two dated photographs of the same wound.**

```
PAR = (area_baseline − area_now) / area_baseline × 100
```

Reported with the interval in days and, where the interval allows it, against the four-week
benchmark: **≥ 50 % area reduction at four weeks predicts healing at twelve** (Sheehan et al.,
*Diabetes Care*, 2003 — verify against the publisher's record before citing).

**Tissue composition change is secondary and descriptive.** Granulation and slough percentages
are proportions of the wound bed, and a proportion cannot show healing: a wound that halves in
area with an unchanged tissue mix reads as zero improvement, and granulation can rise while the
wound grows. They are shown under the headline, never as the score.

### What it must never say

| situation | behaviour |
|---|---|
| Either visit has no ruler scale | **No PAR.** Tissue change only, labelled "not a healing measure" |
| Change is inside measurement error | "Within measurement error" — never a number |
| Either segmentation is sparse | No PAR (the existing `lastTissue.sparse` test) |
| Interval too short to interpret | Print the interval; do not place it against the four-week benchmark |
| Slough as a headline | Never. Cross-validated Dice 0.495; the model card already says these are not reliable |

Epithelialisation is the best tissue-level healing signal and **the model cannot measure it** —
`LAYERS` holds granulation, slough, necrosis and peri-wound erythema only. It exists as a grader
tick. Do not imply otherwise.

---

## 2. The gate

### The gate bites at capture, not at comparison

`pxPerCm` is reset for every photograph (`dfu/index.html:2261` — "a scale belongs to one
photograph only"), and images are never stored. **A baseline photographed without a ruler can
never be given one.** There is no retrospective fix at any price, so a warning at week eight is
useless: the app has to make the omission unmissable at the moment it happens.

This makes the ruler a **protocol requirement that the app enforces**, in three places:

1. **At capture.** No scale on a healing-pathway image → the visit is still recorded, with
   `area_state = 'no_scale'` and a visible mark on the row. Never silently.
2. **At comparison.** Either visit not `area_state = 'measured'` → no PAR.
3. **Below the noise floor.** Suppress the number, say so.

### No fallback

Same camera distance cannot be assumed between visits, and inferring scale from anatomy is
guesswork. An "approximate" mode would become the number everyone quotes. There is none.

### Protocol note for graders

The ruler must lie **in the plane of the wound**. A ruler on the bed beside a plantar ulcer sits
at a different depth and yields a wrong scale that looks entirely valid.

### The noise floor is to be measured, not assumed

Segmentation Dice is 0.848, which implies boundary disagreement worth something like 10–15 % of
area — but that is an inference, not a measurement, and this project does not ship inferred
numbers as if they were measured. See §6.

---

## 3. Storage

**Measurements persist; pixels never do.** Twelve weeks of follow-up with no photograph retained
anywhere is a genuine strength of this design and worth stating in the thesis — most
longitudinal wound studies keep the images.

### Already in the case log, reusable as is

`case_id` · `when` · `image` · `grader` · `tissue` · `model_sha` · `app_build` ·
`wound_area_frac` · `body_site` (the DFU ulcer site already lands here from `ex.site`,
`dfu/index.html:6890`) · `outcome`

### New columns

| column | type | note |
|---|---|---|
| `photo_date` | date | the date the **photograph** was taken, not the date the row was typed |
| `area_cm2` | number \| null | computed today at line 2490 and then discarded |
| `px_per_cm` | number \| null | stored rather than a boolean: diagnostic when two visits disagree |
| `diam_cm` | number \| null | longest dimension |
| `area_state` | enum | `measured` \| `no_scale` \| `sparse` — mirrors the existing `ery_state` pattern |
| `side` | enum | `left` \| `right` — **does not exist anywhere today**, see below |
| `wound_label` | text | optional discriminator when one site carries more than one ulcer |
| `dressing` | enum | current dressing type |
| `healing_factors` | list | multi-select, semicolon-joined as `organisms` already is |
| `hba1c` | number \| null | optional |
| `hba1c_date` | date \| null | an HbA1c from eight months ago means something different from last week's |

`wound_area_frac` stays, but it is a fraction of the frame and is **not comparable between
visits**. It should not be used for PAR and the column header should say so.

### A case-log row is currently written only when an image has a grader and a grade

A healing measurement must be recorded regardless, so that trigger needs loosening.

---

## 4. Wound identity — the part with clinical consequence

`caseIdOf` derives a **patient** from the filename prefix. Diabetic foot patients commonly carry
more than one ulcer. As the app stands it would compare the left heel at visit 1 against the
right hallux at visit 2 and report healing: a wrong-site error wearing the clothes of a
measurement.

```
wound_id = case_id · side · body_site · wound_label?
```

Derived, not stored, so it cannot drift from the fields it is built from. Correcting a
mis-recorded site re-keys the wound, which is the right behaviour.

**`side` has to be added.** `SITE_DFU` lists *Heel*, *Hallux*, *Lesser toe* and so on with no
laterality at all. For a bilateral patient that is the wrong-site error above, undetectable after
the fact. This is the single most important new field in this specification.

`wound_label` covers the residual collision: two ulcers on different lesser toes of the same
foot share a site and a side.

**Site becomes required** for any image on a healing pathway. It is confirmed in the interface,
not inferred from a filename.

---

## 5. Backup stops being hygiene and becomes protocol

For a one-day grading session, "browser only, export at the end" is tolerable. For a twelve-week
follow-up it is not. Clearing the browser's site data does not lose a row — it **permanently
destroys that patient's baseline**, because the photograph is gone too and the scale cannot be
recovered. The wound can never be measured again from that point.

- Push to the Sheet **after every visit**, not at the end of a session.
- The app should warn when a wound holds an unexported baseline.

---

## 6. Validation, before any of this is quoted

Two small studies, in this order. Neither needs the twelve-week outcome.

**A · Test–retest, to establish the noise floor.** Photograph roughly twenty unchanged wounds
twice in the same sitting, both frames with a ruler. The spread of `area_cm2` across those pairs
gives the repeatability coefficient, and **that** sets the threshold under which the app says
"within measurement error". It replaces the inference in §2 with a measurement.

**B · Criterion agreement.** Compare `area_cm2` against a reference on roughly thirty wounds —
acetate planimetry, or the clinical `length × width × 0.785` approximation if planimetry is not
practical. Report Bland–Altman limits of agreement, not a correlation coefficient.

Only then does PAR against twelve-week healing become a study worth running.

---

## 7. Scope

**This is a second study, not a feature.** It carries its own reference standard (complete
healing at twelve weeks), its own sample size, its own ethics framing and its own validation
burden. The pooled severe-sign head and the two-grader agreement work are not finished.

The recommendation is to hold this specification and build after the current validation lands.

---

## 8. Open questions

- Dressing list — which dressings does HTPN actually stock? The dropdown should match the ward.
- Poor-healing factor list — needs clinical sign-off, the same as the six case definitions.
- Should a healing pathway be explicit (the grader marks a wound as followed up) or inferred
  from a second image arriving for an existing `wound_id`? Explicit is safer; inferred is less
  work for the grader.
- Is HbA1c captured per visit or per patient? Per visit duplicates; per patient loses the
  trajectory.
