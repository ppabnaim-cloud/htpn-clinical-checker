# Wound Vision — image prompts for a five-slide carousel

For generating the tab illustrations in ChatGPT, then assembling the carousel elsewhere.
Palette and subject matter are taken from the app as built (v11.39).

---

## Four rules before you paste anything

1. **Generate all five in one ChatGPT conversation, in order.** Image models hold style across a
   thread far better than across five separate chats. If slide 3 drifts, say *"keep the exact
   style of the previous image"* rather than re-pasting the style block.
2. **No text in the images.** Every image model still mangles words, and a carousel with
   "Findngs" in it is worse than no label. Each prompt below ends with an instruction to render
   no text; put your titles on afterwards in Canva, Figma or PowerPoint, where you control the
   typeface.
3. **No realistic wounds.** A photoreal diabetic foot ulcer on a public carousel reads as
   patient material and will stop people scrolling for the wrong reason. Every prompt below
   asks for an *abstract organic shape* standing in for the wound. This is also why none of
   these images can be mistaken for a real case.
4. **Pick one aspect ratio and keep it.** 4:5 portrait (1080 × 1350) for LinkedIn and
   Instagram; 1:1 if your template is square. State it in every prompt.

---

## The style block — paste this at the top of all five, unchanged

> Create a clean, modern medical-technology illustration in a flat vector style with soft
> depth. Aspect ratio 4:5 portrait.
>
> Palette, use these exactly: deep navy background #0B1F3A with a subtle darker navy #11294a
> gradient; primary accent teal #1CB8A0; secondary deeper teal #0F8C7A; one warm accent amber
> #F4A623 used sparingly; off-white #EEF3F8 for surfaces and cards; soft mid-blue #5A7290 for
> secondary detail.
>
> Style: generous negative space, rounded 14px corners on every panel, thin 1.5px line work,
> soft long shadows, no gradients inside shapes other than the background, no gloss, no
> neon, no glow effects, no circuit-board or "AI brain" clichés, no stock-photo realism.
> Calm and clinical, the visual language of a well-made medical device interface.
>
> Absolutely no text, no letters, no numbers, no labels, no watermarks anywhere in the image.
>
> Subject:

Then add **one** of the five subject paragraphs below.

---

## Slide 1 — Findings

> A smartphone held upright in a simplified hand, seen straight on. On its screen, an abstract
> organic rounded shape in muted clay and soft rose stands in for a wound on skin, with a clean
> teal outline traced precisely around its edge. Inside the outline, three soft translucent
> colour regions overlap like a heat map: teal, amber and deep blue. Below the phone, three
> small rounded pill-shaped buttons float in a row, the middle one highlighted in teal, with no
> writing on them. Thin teal measurement ticks run along one edge of the shape. The feeling is
> a camera that has just understood what it is looking at.

## Slide 2 — Grading

> A floating off-white card panel on the navy background, seen at a slight three-quarter angle.
> On it, a vertical ladder of five rounded horizontal bars of increasing length, the third one
> highlighted in teal and lifted slightly forward with a soft shadow, the others in pale blue.
> To the right, a second shorter ladder of four bars in deeper teal, suggesting a parallel
> scale. A simplified hand with one extended finger reaches in from the lower right to touch the
> highlighted bar. Small rounded chips float around the card edges. The feeling is a judgement
> being made from a fixed set of defined options, not a free opinion.

## Slide 3 — Healing

> Two rounded off-white card panels side by side on the navy background, connected by a slim
> teal arrow pointing from left to right. On the left card, an abstract organic rounded shape in
> muted clay, fairly large. On the right card, the same shape clearly smaller, about half the
> area, in a healthier soft pink, with more teal tone inside it. A thin ruler with evenly spaced
> tick marks lies beside each shape at the same scale. Below the arrow, a simple horizontal
> progress bar, about half filled in teal, with a small amber dot marking a point along it. A
> faint calendar grid motif sits behind both cards. The feeling is the same wound measured twice
> and getting smaller.

## Slide 4 — Study team

> Two simplified human figures in flat style, shown from the shoulders up, facing the same
> object from opposite sides, one on the left and one on the right, rendered in two
> distinguishable tones of teal. Between them floats a single rounded card showing an abstract
> organic wound shape. Each figure has a thin line reaching toward the card, and each line ends
> in its own small set of tick-box squares, kept clearly separate from the other's — the two
> sets do not touch. A soft dashed vertical divider runs between the two figures to show they
> cannot see each other's marks. The feeling is two independent expert readings of the same
> image.

## Slide 5 — Dashboard

> A large rounded off-white card floating on the navy background, seen straight on, containing a
> clean grid of rows. Each row has a small coloured square on the left and a horizontal progress
> bar to the right, filled to different lengths — some nearly full in teal, two clearly short
> and filled in amber, one empty. To the right of the grid, three small rounded stat tiles
> stacked vertically, each containing a simple abstract glyph: a circle, an upward sloping line,
> a pie segment. Thin connecting lines link the tiles to the grid. The composition should read
> as a calm, well-organised control panel. The feeling is knowing exactly where the collection
> stands and which part is behind.

---

## Carousel order and the line each slide carries

The images are the backdrop; this is the argument they sit under. Add the words yourself.

| Slide | Title | The one sentence under it |
|---|---|---|
| 1 | Findings | It reads the photograph and reports what it can see — the wound outline, the tissue mix, and a measurement once a ruler is in frame. |
| 2 | Grading | Clinical decision support — Meggitt–Wagner and University of Texas classification. |
| 3 | Healing | Two photographs of the same wound, before and after the dressing, let the app estimate how the healing is progressing. |
| 4 | Study team | Restricted access. For appointed graders and administrators, who label images and match them with ground truth to improve the training data. |
| 5 | Dashboard | Restricted access. For appointed graders and administrators, tracking how much of each class has been collected against its target. |

The live band has a sixth card, Antibiotic, since v11.96. Its picture was not generated from a prompt and uses no
other artwork: `docs/make-antibiotic-picture.py` draws it. It is not in the five downloadable slides.

These captions are kept in step with `dfu/showcase.html`, which carries the same five lines on
the live band, and with `docs/make-carousel-slides.py`, which burns them into the slides. When
one changes, all three change — they drifted apart once already and the slides spent a week
carrying wording the page had dropped.

Two things worth saying on whichever slide carries the disclaimer: **it runs entirely on the
device and no image is uploaded**, and **it is decision support, under evaluation, not a
diagnosis**. Both are true of the app as built and both are what a reviewer will look for.

### A stronger option than illustration alone
A carousel of five generated images looks like every other product carousel. The version that
earns attention alternates: a generated image for the idea, then a **real screenshot** of the
tab doing the thing. The app is live and the screenshots can be captured from it directly.
