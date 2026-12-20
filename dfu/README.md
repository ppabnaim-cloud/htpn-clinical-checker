# Wound Vision — wound assessment prototype

## Two links, one application

| Link | Arm | Scale |
|---|---|---|
| `/dfu/` | Diabetic foot ulcer | Meggitt–Wagner, University of Texas |
| `/pi/`  | Pressure injury     | NPIAP |

The arm is fixed by the link you open. There is no wound-type toggle: every screen — the
assessment, the labelling, the training targets, the case log and the dashboard — filters to the
arm, and a model trained on one arm is refused on the other. Wagner and Texas grade a diabetic
foot ulcer; NPIAP stages a pressure injury. They are definitions of different things, so a Wagner
grade on a sacral sore is a category error rather than an approximation.

`/pi/` is a redirect to `/dfu/?arm=pi`. One codebase and one set of models serve both arms: the
segmentation model is 12 MB and the same file is shipped to either arm, so a second copy of the
application would mean two copies of the same models to version and deploy, and every fix landing
twice or not at all.

The same file is not the same as a model that works on both. The segmenter is FUSeg — diabetic
foot ulcers only — and on a pressure injury it does not find the wound; it returns a mask of
roughly the size it always returns, in the wrong place. Measured as a share of the frame against
the card's own `mean_predicted_area_frac` of 2.3 %: `pi_sloughy` 0.4 %, `pi_granulating` 1.0 %,
`pi_cavity` 1.7 %, against wounds filling a fifth of the photograph. Nothing in the size of those
numbers gives it away, so no threshold on the mask can catch it. `seg/metrics.json` therefore
records `applies_to_arm`, and the pressure-injury arm reports no area and refuses the healing
comparison rather than printing a confident wrong number.


A browser-based demonstrator for the Deep Learning Lab. A clinician photographs a
diabetic foot ulcer on a phone, the image is classified **on the device** by a transfer-learned convolutional
network, a Grad-CAM heatmap shows what the model looked at, the result is mapped onto the University of Texas
Diabetic Wound Classification, and the clinician records the ground truth (clinical grade/stage and tissue
culture & sensitivity) so that every case becomes a labelled training example for the next cycle.

Live path once deployed with the rest of this repository on Vercel: `https://<your-app>.vercel.app/dfu/`

> **What this is for.** A clinical decision support tool, built to bring detection and treatment forward so that
> fewer patients lose a limb and fewer are left permanently disabled. It supports the clinician's judgement rather
> than replacing it.
>
> **Where it stands.** Under evaluation. Trained so far on a small public dataset with weak (rule-derived) labels,
> with outcomes still to be studied. The app opens by stating this, and will not proceed until it is acknowledged.

## Four tabs

| Tab | What it shows |
|---|---|
| **Findings** | What the camera sees: signs of infection, tissue composition, infection verdict |
| **Grading** | What your examination adds: Wagner, Texas, NPIAP, and the NAG antibiotic |
| **Study team** | Labelling, mask drawing, training, the case log |
| **Dashboard** | Data readiness, class balance, training history |

Findings and Grading are open. The other two are behind a passcode, which is a mode switch
rather than a security control, and the app says so.

**Technical detail is a switch, not a tab.** It used to be a whole tab, "Assess (full)", saying
the same thing twice. With the audience settled as clinicians it is now a toggle on the study
team's mode bar, over whichever clinical tab you are on. Everything marked `.tech` still hides
by default, so the leak test guarantees exactly what it guaranteed before.

### Why Findings and Grading are separate

They are different questions asked at different moments. Findings is the photograph; Grading is
the patient. Nothing on the Grading tab reads a model:

    ruleWagner      pure function of the examination answers
    ruleTexas       pure function of the examination answers
    ruleInfection   pure function of the examination answers   (the antibiotic)
    ruleNpiap       pure function of the examination answers

That is worth stating plainly because it is easy to assume the opposite: **Wagner, Texas, NPIAP
and the antibiotic are not blocked on any model.** They work today on every image and would
work if every model in the app were deleted. The only bug they have ever had was the Texas
joint boundary, which was a definition error.

### What the findings rows can and cannot say

| finding | source |
|---|---|
| Granulation, Slough | trained tissue model |
| Necrosis | colour estimate |
| Peri-wound erythema | measured, a\* against the patient's own skin |
| Pus, Abscess, Wet gangrene | your examination, until a findings head is trained |

No public dataset labels pus, abscess, gangrene or bleeding — that was checked across DFUC
2020/2021/2022, DFUTissue, WoundTissue and LUTSeg. Those four can only come from HTPN labelling,
and abscess cannot be localised at all, being subsurface.

Every row names its source. That is a fact rather than a criticism, and it stays because of a
real case: on a heel ulcer the colour estimate reported *Slough — Not seen* over a plainly
purulent bed, and a clinician needs to know which rows are an estimate and which are a model.
The wording is neutral — `colour estimate · validation in progress`, `your examination supplies
this` — but the distinction is visible.

### The Assess pipeline

The audience is clinicians, so the split against Assess (full) is instrumentation, not
vocabulary: Wagner, Texas, IWGDF grades and the NAG regimen all belong on Assess, because the
reader is a prescriber. The research apparatus does not — it is noise at the bedside.

    signs of infection → tissue composition → infection verdict → antibiotic → grading

Three points about it are easy to undo by accident, so they are also commented in the source
above `renderPublic()`:

1. **Every row names its source, because the sources are not equally good.** Slough, necrosis
   and peri-wound erythema come from `tissueOf()` — a six-line threshold on Lab lightness,
   chroma and hue, not a model. Below L 30 hue carries no information, so a dark wound bed is
   called necrosis wholesale. Printing that as a flat *Present / Not seen* gave it more
   authority than the rows the examiner fills in himself, and it is the weaker of the two, so
   each row carries `colour rule · unvalidated` and the tissue line says `by colour,
   unvalidated`.

   Pus, abscess and wet gangrene have no detector, so they are asked as a three-way dropdown
   — not assessed, present, absent — which also makes *looked and found nothing* recordable,
   something a one-way Confirm button could not express.

   That is a statement about labels, not about what is learnable. The colour rule cannot
   separate them: pus occupies the same yellow hue window as slough, and wet gangrene the same
   dark, desaturated bucket as dry eschar. But a learned head is not a colour rule — an ImageNet
   embedding carries texture, gloss, margin and context, and purulent discharge and moist
   swollen gangrene differ from fibrinous slough and dry eschar on exactly those. Abscess is
   different in kind: the collection is subsurface, so a head predicts it from secondary signs
   rather than seeing it, and its row says *likely* rather than *present*.

   **They can be trained.** Step C already takes `feat:pus` and the rest as targets, building a
   `pus_present` / `pus_absent` problem out of the step B ticks. Keep a head from such a run
   and `runFeatHeads()` picks it up: that row then shows the model's call, its probability and
   the case count it learned from, as the dropdown's default. An answer the examiner gives
   always wins over it — a head trained on a few dozen local images is a prompt to look, not a
   finding.
2. **The verdict is the models', not a tally of the six signs.** Slough is present in nearly
   every chronic ulcer and is not itself a sign of infection, so letting the findings list
   drive the verdict would return "infected" for almost every photograph and put an antibiotic
   under it. The three confirmed signs do escalate, because pus, abscess and wet gangrene are
   cardinal.
3. **There are three verdict states, not two.** A model that declined to classify has not said
   "no infection", so an abstention reads *Not determined* rather than *No signs of infection*.
   Of the errors available here that is the one that costs a limb rather than a clinic visit.

### Tissue layers

The Tissue view has a layer picker — All tissue, Granulation, Slough, Necrosis, Peri-wound
redness — and shows one at a time. `tissueMap()` measures and keeps the class of every cell and
the redness of every peri-wound cell; `paintTissueLayer()` draws any one of them from that.

A single layer veils what it is *not*, rather than tinting what it is. Tinting slough-coloured
pixels slough colour is invisible, and the same for granulation on red granulation. The
composite keeps its legend colours and the opacity slider; a veiled layer carries its own alpha.

The peri-wound layer is per-cell: each cell is drawn by its a\* above the patient's own skin
further out, so it shows where the redness is and how strong, and means the same thing on any
skin tone.

### Where tissue classes come from

Two paths, and every row on screen names which one produced it.

**The colour rule** (`tissueOf`) is the default and the fallback: six thresholds on CIELAB
lightness, chroma and hue. It fails the way hand-written thresholds fail. On a real heel ulcer
it put 78 % of the bed in "other" and reported *Slough — Not seen* over a plainly sloughy,
purulent bed, because calling a pixel slough needs chroma above 15 and that bed was a pale,
desaturated cream-yellow. Below L 30 it has no hue information at all, so any dark bed becomes
necrosis wholesale. Rows produced this way say `colour rule · unvalidated`.

**A trained segmenter**, when `dfu/tissue/model.json` exists. `ml/train_tissue.py` trains a
multi-class MobileNetV2-UNet — the sibling of `train_segmentation.py`, same encoder, same four
skips — over five classes ordered background, gran, slough, necro, pale. The app loads it
beside the wound segmenter, and `tissueMap()` prefers it. Rows then say `tissue model · Dice
0.71`. No model is shipped, so the colour rule is what runs today; the load 404s silently and
nothing changes.

The peri-wound row stays on the colour rule either way: no tissue model has a peri-wound class,
and the redness measure is a comparison against the patient's own skin rather than a
classification.

#### The model trained so far

Trained on DFUTissue, 83 train / 21 held-out images, split by case, 3.3 minutes on four CPU
cores. Figures in `ml/results/dfutissue-tissue-metrics.json`.

| class | Dice | IoU | share of held-out pixels |
|---|---|---|---|
| background | 0.978 | 0.957 | 90.7 % |
| granulation | 0.774 | 0.631 | 6.1 % |
| slough | 0.564 | 0.393 | 3.2 % |
| necrosis | — | — | not labelled in this dataset |
| epithelial | — | — | not labelled in this dataset |

Macro Dice over the two scored classes: **0.669**.

On the heel ulcer that prompted this work, where the colour rule put 78 % of the bed in
"other" and reported *Slough — Not seen*:

| | granulation | slough | necrosis | other |
|---|---|---|---|---|
| colour rule | 6 % | **0 %** | 6 % | **78 %** |
| tissue model | 25 % | **57 %** | 6 % | 2 % |

Slough reads *Present* from the model; necrosis still reads *Present* from the colour rule,
which is what the per-class fallback is for.

Slough at 0.564 is the weaker of the two and is the class the public dataset has least of
(3.2 % of pixels). It is also the one that matters most here, since slough is what the colour
rule got wrong.

The weights ship in `dfu/tissue/` (12 MB, float16). DFUTissue carries no licence file and its
README asks only for citation, which is honoured in the app's model card and here:

> Dhar M.K. et al., *Wound Tissue Segmentation in Diabetic Foot Ulcer Images Using Deep
> Learning: A Pilot Study*, arXiv:2406.16012, 2024. github.com/uwm-bigdata/DFUTissueSegNet

Absence of a licence is not a grant of permission, so confirming reuse terms with the authors
remains worth doing before anything is published on the strength of this model.

#### Drawing masks on a phone

The five findings the app cannot localise — pus above all — have no pixel labels in any public
dataset, so every useful one has to be drawn. Step B has a **Draw the tissue map** panel for
that, and it is built for a phone, because that is the device the photograph was taken on.

A brush, not polygon vertices. Placing vertices with a finger is hopeless: the finger covers
the boundary it is placing, and a ragged wound bed needs dozens of points. Three things make
painting work where polygons do not:

- a **round brush** forgives imprecision;
- **Start from the model** seeds the canvas with the current tissue map, so the job is
  correction rather than drawing — the largest single saving available;
- the boundaries are **genuinely fuzzy**. The DFUTissue authors say so themselves: *"annotating
  wound tissues is challenging due to less defined boundaries and irregular shapes."* A couple
  of pixels at 224 sits inside normal inter-rater variability.

Paint and Move are separate modes rather than gestures, because telling a one-finger paint from
a one-finger pan by feel is what makes mobile annotation tools infuriating. Zoom is 1× / 2× / 3×.

Masks are stored at 224 px — the resolution the model trains at, so nothing is interpolated
between drawing and training — in IndexedDB, keyed the same way as the labels. **0 means "not
labelled", which is not the same as "Not wound".** A grader who paints the slough and stops has
said nothing about the rest of the frame, and that distinction has to survive to the trainer.

`Export all masks` writes one run-length-encoded NDJSON line per mask. The photographs are not
in it — they never leave the browser — so the export carries only the key, and
`ml/masks_to_png.py` matches them back against the originals:

    python ml/masks_to_png.py --ndjson wound-masks-2026-11-07.ndjson \
        --images /path/to/the/photographs --out /data/htpn-tissue

It prints the pixel share per class and the unpainted proportion of every mask, and warns on
any mask more than half unpainted, because those pixels will train as background whether or not
that is what the grader meant.

#### Training one

Public datasets with pixel-level tissue labels: [WoundTissue](https://github.com/akabircs/WoundTissue)
(147 images — granulation, necrosis, slough, maceration, tendon, bone),
[DFUTissue](https://arxiv.org/abs/2406.16012) (110 labelled DFU images; class lists differ
between papers, so check the release), and Toledo et al., VISAPP 2022 (222 images). Each carries
its own licence — read it and record which you used; `metrics.json` has a `data` field for it.

None of them labels pus, abscess, gangrene, peri-wound erythema or bleeding. Those stay findings
the clinician supplies, and are the gap an HTPN-labelled set would fill.

Mask palettes are not guessed. Run the inspector first:

    python ml/train_tissue.py --root /data/WoundTissue --inspect

which prints every distinct mask colour with its pixel share and the JSON key to use. Write the
mapping, then train:

    TF_USE_LEGACY_KERAS=1 python ml/train_tissue.py \
        --root /data/WoundTissue --palette ml/palettes/woundtissue.json --out dfu/tissue

A wrong palette trains a confident, wrong model in silence, which is the failure the inspector
exists to remove. The split is by case, not by image. Class weights are inverse pixel frequency,
because necrosis and epithelium are a few percent of pixels and an unweighted loss learns
"granulation everywhere" and scores well on accuracy — which is why the script reports per-class
Dice and macro Dice over the tissue classes, and never accuracy.

### Which question earns its place

Every question is tagged in `ASK` with the outputs that actually read it, audited against the
rule functions rather than the clinical narrative. Assess renders only questions some rule on
that screen reads, grouped by what they settle; the Study team tab renders all of them,
because that is what writes the case log.

| Question | Wagner | Texas | Antibiotic | Shown on Assess |
|---|:--:|:--:|:--:|---|
| Break in the skin | ✓ | ✓ | | yes |
| Depth on probing | ✓ | ✓ | ✓ | yes |
| Probe-to-bone | ✓ | | ✓ | yes |
| Abscess / osteomyelitis | ✓ | | ✓ | yes |
| Gangrene | ✓ | | ✓ | yes |
| Clinically infected | | ✓ | ✓ | yes |
| Ischaemic limb | | ✓ | ✓ | yes |
| Erythema extent | | | ✓ | yes, under *Antibiotic severity* |
| Systemic sepsis | | | ✓ | yes, under *Antibiotic severity* |
| Ulcer site | | | | **no — Study team only** |
| Outcome at follow-up | | | | **no — Study team only** |

Site and outcome are read by nothing: no rule, no grade, no antibiotic. Asking for them at the
bedside costs two answers and buys the screen nothing, so they are asked once, in step B of the
Study team tab. On the pressure injury arm the same audit leaves five staging questions for
NPIAP and one for the antibiotic.

Erythema extent and systemic signs settle neither Wagner nor Texas — they are what separates a
mild infection from a moderate or a severe one. They are grouped and labelled as that rather
than sitting in a grading list looking like grading.

The antibiotic panel appears with the verdict rather than waiting on the nine examination
questions below it. Severity cannot be read off a photograph — erythema extent, abscess and
systemic signs all need the patient — so when the verdict says infection the mild row is shown
provisionally and labelled as such. Escalating to moderate or severe only ever adds cover, so
provisional mild is the safe direction to be wrong in, and the questions correct it.

On the pressure injury arm no classifier has been trained, so the verdict there runs on the
confirmed signs alone and reads *Not determined* until one is.

`test/public-view-leaktest.py` keeps the split honest: it walks every rendered element on the
Assess tab while unlocked, fails on any of 28 instrumentation fragments, and fails if any
stage of the pipeline above has fallen out.

## What the demo shows (30 seconds)

| t (s) | Screen | Talking point |
|---|---|---|
| 0–7 | Disclaimer gate and image acquisition protocol | "Garbage in, garbage out. Standardised capture (distance, angle, lighting, scale, no identifiers) is a prerequisite, not an afterthought." |
| 7–11 | Capture / upload / sample | "Works from the phone camera in clinic. Nothing leaves the device — the model runs in the browser." |
| 11–17 | Infection and depth probabilities, Grad-CAM overlay | "Transfer learning from ImageNet; Grad-CAM shows the network is looking at the slough, not the background." |
| 17–22 | Texas classification grid | "AI proposes grade and infection stage; the clinician supplies ischaemia (ABPI/toe pressure) because a photo cannot." |
| 22–30 | Ground truth form and case log | "Culture & sensitivity and the clinician's class are the reference standard. Every logged case feeds the next training cycle — this is the data flywheel." |

The recorded walk-through is in `demo/dfu-demo.mp4` (26 s, phone viewport).

## Version 0.2 — train on your own data

The **Train on your data** tab turns the demonstrator into a small platform for the DrPH study:

| Source | How | Where the images go |
|---|---|---|
| Upload folder | Choose a folder whose sub-folders are classes (`wagner_0 … wagner_5`, `1A … 3D`, `infected / not_infected`) | Stay in the browser |
| Add per class | Name a class, add images from the phone gallery (works on iPhone, which has no folder upload) | Stay in the browser |
| Google Drive | OAuth client ID + Drive folder ID; sub-folders are classes; images are downloaded with `drive.readonly` scope | Downloaded into the browser only |
| Load Colab model | Select `model.json`, the `.bin` shards and `classes.json` exported by `ml/DFU_finetune_colab.ipynb` | n/a |

**In-browser transfer learning.** Each image is passed once through the frozen ImageNet MobileNetV2 backbone to obtain a
1,280-number embedding (with horizontal/vertical flip augmentation), a stratified 20 % is held out, and a new head
(dense 128 → dropout → softmax, class-weighted) is trained with TensorFlow.js. Sixty images train in about a minute on a
laptop. The result shows held-out accuracy, macro F1, a confusion matrix and per-class precision/recall, and can be
activated in the Assess tab (Grad-CAM works on it), saved on the device (IndexedDB) and downloaded.

**GPU fine-tuning.** `ml/DFU_finetune_colab.ipynb` fine-tunes a whole backbone (EfficientNetB0, DenseNet121,
InceptionV3, ResNet101V2 or MobileNetV2, the families named in the protocol) on Google Colab's free T4 GPU, using a
stratified 70/15/15 split, class weights, early stopping, and reports AUC, sensitivity, specificity, PPV, NPV, F1 and MCC
on the held-out test set. It exports a float16 TensorFlow.js model plus `classes.json` (class names, Grad-CAM layer,
input range, scheme, metrics) that the app loads directly.

The notebook has two label modes. `single` puts one softmax over the class folders, which suits Wagner grades, Texas
cells or infected/not. `dfu_multilabel` builds **two independent binary heads, infection and ischaemia**, and is the
mode for DFUC, whose four folders are really two co-occurring labels: 621 of its training images carry both. A four-way
softmax models that wrongly, treating "both" as unrelated to either. The two heads also span the Texas **stage** axis
exactly — neither is A, infection is B, ischaemia is C, both is D — so the notebook additionally reports exact-match
accuracy on the full stage. The Assess tab currently loads two-head models named grade and infection, so an
infection+ischaemia export needs the app's head names generalised before it will display; the metrics and the Grad-CAM
check in the notebook are valid regardless.

**Wagner as well as Texas.** The scheme toggle in the Assess tab shows either the Texas grid or the Meggitt–Wagner
ladder. For the demo model, Wagner is a mapping (superficial → 1, deep/extensive → 2, or 3 when infection is also
predicted). For a model trained on Wagner-named folders, the ladder shows the predicted grade directly. Wagner is
appearance-based, which suits an image-only model and a primary-care triage rule such as "refer at Wagner ≥ 2"; Texas
depth and stage need probe-to-bone, vascular assessment and microbiology, which the app collects in Step 3 rather than
pretending to infer.

**Data governance.** The DrPH protocol commits to an institution-hosted server under the PDPA 2010. Consumer Google Drive
is not that. Use the Drive option only for de-identified images; for study data, prefer the zip-upload path in the Colab
notebook under an institutional account, or run the notebook on an institutional GPU.

### Google Drive setup (one-off)

1. Google Cloud Console → create a project → **APIs & Services → Library** → enable **Google Drive API**.
2. **OAuth consent screen** → External (or Internal for a Workspace) → add your account as a test user.
3. **Credentials → Create credentials → OAuth client ID → Web application** → add the app's origin
   (e.g. `https://htpn-clinical-checker.vercel.app`) under *Authorised JavaScript origins*.
4. Paste the client ID and the Drive folder ID (the part of the folder URL after `/folders/`) into the app.

### Online GPU options

| Option | Cost | Notes |
|---|---|---|
| Google Colab (free) | Free | T4 GPU, session limits of a few hours; enough for a few thousand 224 px images with EfficientNetB0 |
| Google Colab Pro / Pro+ | About USD 10 / 50 per month | Longer sessions, faster GPUs (L4/A100), background execution |
| Kaggle Notebooks | Free | 30 GPU-hours per week (T4 ×2 or P100); dataset must be uploaded to Kaggle |
| Lightning AI Studios | Free tier, then pay-as-you-go | Persistent environment; GPU hours included monthly |
| Paperspace Gradient / RunPod / Vast.ai | Pay-as-you-go from about USD 0.2–0.5 per hour | Rent a GPU VM; you control where data lives |
| Institutional GPU (university HPC, MOH data centre) | Usually free to the study | The only option that clearly satisfies the PDPA/institution-hosted commitment |

## How it works

```
phone camera / gallery / sample  ─►  centre crop, 224×224
        │
        ▼
1 · SEGMENTATION — MobileNetV2-UNet trained on the FUSeg expert masks
        │  sigmoid mask ─► threshold ─► largest connected region
        │  outputs: wound outline, area (% of frame, or cm² if a ruler scale is set), longest dimension
        ▼
2 · CROP — wound bounding box, squared off, expanded 60 % on each side
        ▼
3 · CLASSIFICATION — MobileNetV2, two softhead outputs, trained on wound crops
        ├─ grade      : mild (Texas Grade 1-like) vs severe (Texas Grade 3-like)
        └─ infection  : none (Stage A) vs suspected (Stage B)
        │  Grad-CAM available as a sanity check, drawn only inside the crop it explains
        ▼
Texas cell = grade × (infection + clinician ischaemia)   ·   or Wagner grade
        ▼
ground truth form (clinician grade/stage, probe-to-bone, C&S organisms) ─► case log ─► CSV
```

### Why segmentation comes first

Grad-CAM was the original explainability mechanism, and measurement showed it does not work for this task.
On the 190 FUSeg validation images that carry expert masks:

| Setup | Median wound size in frame | Heat on wound vs chance | Hottest point inside wound |
|---|---|---|---|
| Whole photo | 1.3 % | 2.8× | 13 % of images |
| Cropped to the wound | 9.0 % | 3.1× | 47 % of images |
| Retrained on wound crops | 9.0 % | 1.8× | 21 % of images |

The cause is geometric. Grad-CAM reads the final 7×7 convolutional grid, so no cell resolves finer than about
2 % of the image, and the median ulcer is smaller than a single cell. Cropping improves it but does not fix it,
and a model retrained on crops legitimately spreads its attention onto the peri-wound skin, where erythema is a
real infection sign. Saliency maps are known to be unreliable localisers in medical imaging; this dataset
demonstrates it numerically.

So the app separates the two questions. **Segmentation answers "where"** and produces an outline and a
measurement a clinician can use serially. **Classification answers "what"**, on the cropped wound. Cropping also
raised severity accuracy from 84 % to 92.5 % and infection accuracy from 75 % to 81.5 %. Grad-CAM is retained
only as a check on whether the model is reading the wound or the room, and the app says so on screen.

Reproduce the audit with `ml/audit_gradcam.py`.

### Models shipped

| Path | Task | Size | Held-out performance |
|---|---|---|---|
| `model/` | whole-photo classifier (two heads) | 4.5 MB | severity AUC 0.93, infection AUC 0.81 |
| `model-roi/` | wound-crop classifier (two heads) | 4.5 MB | severity AUC 0.96 / 92.5 %, infection AUC 0.83 / 81.5 % |
| `seg/` | wound segmentation (MobileNetV2-UNet) | 12 MB | **diabetic foot ulcers only** — Dice 0.85 mean / 0.89 median, IoU 0.76, predicted centroid inside the true ulcer in 89 % of 190 held-out images. No area is reported in the pressure-injury arm |

All three are float16 TensorFlow.js models and run in the browser. Total first load is about 21 MB, cached
thereafter, and a full pass (segment, crop, classify, Grad-CAM) takes 2.5–4 s in a software renderer. A phone
GPU is faster. If the payload matters on mobile data, the segmentation decoder is the place to shrink first.

**Localisation, before and after.** Grad-CAM's hottest point landed inside the true ulcer in 13 % of held-out
images. The segmentation model's predicted centroid lands inside it in 89 %. That is the whole reason for the
change.

**Where it still fails.** Segmentation under-segments sloughy wounds with indistinct borders: on sample B the
model traces the upper wound bed and misses the yellow slough below it, reporting roughly a third of the true
area. Mean Dice of 0.85 means most images are good and some are not, so the outline is a clinician-checkable
proposal, not a measurement to trust unexamined.

### Dataset readiness dashboard

The Train tab counts every image you load, per class, against a target you choose: 100 per class as the
minimum at which a held-out split is still meaningful, 250 for a pilot, 400 for thesis-grade figures. Each class
gets a bar, a tick at the target, and a status in words as well as colour. Four tiles summarise total images,
class count, the smallest class and the imbalance ratio, and a verdict states plainly whether the set is
trainable, trainable-but-not-defensible, skewed, or ready.

Two deliberate framings. The verdict counts **images** but says so, and reminds you that the precision
calculations in `../docs/protocol-notes.html` are in **patients** — four photographs of one ulcer are not four
independent cases. And where a class falls below the minimum it suggests merging rather than collecting
forever, because Wagner 4 and 5 will not reach 100 each in a primary-care cohort.

### Three measured model improvements

Each was decided by measurement on the FUSeg validation split, not by assumption. Reproduce with
`ml/audit_improvements.py`; the coefficients ship in `model-roi/calibration.json`.

| Change | Effect |
|---|---|
| Test-time augmentation, 4 flipped views averaged | infection AUC 0.834 → 0.863, calibration slope 0.75 → 0.96 |
| Platt recalibration, depth head only | depth calibration slope 0.78 → 0.97, accuracy unchanged |
| Abstention below 70 % confidence | declining the least confident third raises accuracy on the rest from 83 % to 89 % |

**Why the depth head is recalibrated and the infection head is not.** Both heads were overconfident:
calibration slopes of 0.78 and 0.75 where 1.0 is ideal. Test-time augmentation alone fixed the
infection head, taking it to 0.96. Adding Platt scaling on top then cost accuracy, 0.835 down to
0.809 averaged over 20 disjoint half-splits, for no gain in Brier score, so the infection
coefficients are recorded in the file but deliberately left unapplied. A single half-split had
suggested the opposite; the 20-split average is the number to trust.

**Abstention is the safety change.** Before it, a photograph of a desk produced a confident Texas
code. Now the segmentation finds no wound, both heads land near 56 % confidence, and the app prints
"Declines to classify" with a referral prompt instead of a number. In a triage setting the fallback
of referring is safe, which is what makes declining preferable to guessing.

The cost is time: four classifier passes instead of one take a full pass to roughly 3.5–5 s in a
software renderer. A phone GPU is faster.

### On-screen interpretation

Every view carries two labelled sentences, because a heatmap or an outline that nobody can read is not
explainability. **How to read this** says what the pixels mean; **What this shows** gives the held-out figure
for that view. The Grad-CAM view also carries a colour legend, since the most common misreading is to take red
as a clinical sign. It is not: colour is the model's attention, so red means "this area counted most towards
the selected class", never infection, bleeding or erythema. The classification figures update when you switch
between the whole-photo and wound-crop models, so the stated error rate always belongs to the model in use.

### Wound measurement in centimetres

The segmentation model measures the wound in pixels. To convert to cm², tap **Set scale with the ruler**, enter
the real length of a segment of the paper ruler in the photograph, then tap its two ends. Area and longest
dimension are then reported in centimetres. Without a scale the app reports area as a percentage of the frame,
which is only comparable between photographs taken at the same distance — which is what the acquisition
protocol is for.

## Training data and labels — read this before presenting

* **Images:** the public Foot Ulcer Segmentation Challenge 2021 release (AZH Wound and Vascular Center; Wang C. et al.,
  *Fully automatic wound segmentation with deep convolutional neural networks*, Sci Rep 2020;10:21897;
  https://github.com/uwm-bigdata/wound-segmentation). 810 training and 200 validation photographs with expert wound masks.
  The three sample images in the app come from the validation split, which the model never trained on.
* **Labels are weak labels.** The dataset has masks but no Texas grades or culture results, so `ml/make_labels.py`
  derives proxies:
  * *severity*: wound area from the expert mask (> 2 % of the photo, or > 10 % black eschar, = severe; < 0.6 % with no
    slough or eschar = mild; the grey zone is left unlabelled);
  * *infection*: > 10 % of the wound bed yellow/green (slough or pus) or > 15 % black eschar = suspected; negligible
    slough and eschar = none. A peri-wound erythema rule was tried and dropped because healthy granulation is also red.
* **Held-out agreement with the weak labels** (`model/metrics.json`): severity head AUC 0.93 / accuracy 84 % (n = 107);
  infection head AUC 0.80 / accuracy 75 % (n = 157). These describe agreement with the proxy rules, **not** clinical
  accuracy. Sample A/B/C were chosen because the model's output on them matches their appearance; on the wider held-out
  set the model is wrong roughly one time in four for infection and one in six for severity.
* The ground-truth step in the app is precisely the mechanism intended to replace these proxies with clinician-adjudicated
  grades and culture-confirmed infection status.

## Reproducing the model

```bash
python -m venv venv && . venv/bin/activate
pip install -r ml/requirements.txt
git clone --depth 1 https://github.com/uwm-bigdata/wound-segmentation.git /tmp/ws
python ml/make_labels.py --root "/tmp/ws/data/Foot Ulcer Segmentation Challenge" --out /tmp/labels.json
TF_USE_LEGACY_KERAS=1 python ml/train_dfu.py --labels /tmp/labels.json --out dfu/model
```

To re-record the demo video:

```bash
(cd dfu && python -m http.server 8765) &
python ml/record_demo.py          # writes dfu/demo/dfu-demo.mp4
```

## Running locally

The app is static: `cd dfu && python -m http.server 8765`, then open http://127.0.0.1:8765/ (a phone on the same
network can use your machine's IP). Camera capture requires HTTPS or localhost, which Vercel provides.

## Files

| Path | Purpose |
|---|---|
| `index.html` | The whole app: disclaimer gate, capture, inference, Grad-CAM, Texas grid, ground truth, case log, model card |
| `model/` | whole-photo classifier, TensorFlow.js float16 |
| `model-roi/` | wound-crop classifier, TensorFlow.js float16 |
| `seg/` | wound segmentation model, TensorFlow.js float16 |
| `samples/` | Three held-out sample photographs (cropped, de-identified, from FUSeg 2021) |
| `vendor/tf.min.js` | TensorFlow.js 4.22.0 (Apache-2.0), vendored so the app has no runtime CDN dependency |
| `demo/` | Recorded walk-through video |
| `../ml/DFU_finetune_colab.ipynb` | GPU fine-tuning notebook (Drive or zip upload → TF.js export) |
| `../ml/train_segmentation.py` | trains the wound segmentation model on the FUSeg masks |
| `../ml/audit_gradcam.py` | reproduces the Grad-CAM localisation audit in the table above |
| `../docs/protocol-notes.html` | methods companion: sample size, label granularity, split design, labelling form |
| `../docs/how-it-works.html` | technical walk-through of the pipeline with diagrams |
| `../ml/` | Labelling, training/export and video-recording scripts |

## Roadmap for a real system (what the prototype is *not* yet)

1. Prospective, protocol-compliant image collection with clinician-adjudicated grades and culture results, split
   by patient rather than by image. See `../docs/protocol-notes.html` for the sample size and endpoint decisions.
2. Calibration (slope, intercept, Brier score) and an abstention threshold, neither of which the prototype has.
3. External validation in primary care, on Malaysian skin tones and on the camera hardware actually in clinics.
4. Server-side model registry and audit trail; integration with the clinical information system; MDA pathway.
