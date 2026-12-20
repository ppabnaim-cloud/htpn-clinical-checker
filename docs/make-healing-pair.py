"""
Build the HTPN healing-pair demo images from the wound unit's originals.

There are two pairs: a diabetic foot ulcer three weeks apart, and a sacral
pressure injury six weeks apart. The originals are NOT in this repository and
must never be. They carry printed rulers whose label bands hold the patient's
name, I.C. number or date of birth, the date of care, and in one case the
hospital's name. They are held offline by the custodian; this script records
exactly what was removed so the published files can be audited without them.

Why a ruler is in frame at all, when PROVENANCE.md says demo images carry none:
the Healing tab cannot measure anything without one. The graduations and numerals
are kept so a reader can set a scale; the label band is destroyed.

The fill is the paper's own grey or white, NOT black. The tissue rule classifies
V < 0.22 as necrosis, so a black rectangle in frame is read by the model as dead
tissue. Measured on the earlier foot image: original 2.99 % of frame, black fill
2.46 %, grey fill 2.55 %.

The pressure-injury pair needed more than rectangles. Both cards had already been
redacted by hand before they reached this project, and both redactions were short:
the ascenders of the handwritten name stood clear above the patch on one, and a
stroke of it survived on the other. Patching over someone else's patch would leave
the result only as good as the patch underneath, so the whole card below the
graduations is destroyed instead. The card is found photometrically rather than by
a fixed rectangle - it is tilted in both frames - by taking the bright, nearly
colourless run in each column, median-smoothing the top and bottom edges across
columns to drop outliers, and filling from a fraction of the card's height
downwards. That fraction keeps the graduations and takes the printed fields, the
strapline and the dressing branding with one pass.

Both pressure-injury frames also carried a burnt-in date and time to the second.
With a ward's dressing record a timestamp pins the episode, so both are destroyed.
Both are cropped as well, to drop the clinician's hands, the soiled sheets and the
perineal anatomy beyond the wound margin.

Usage:  python docs/make-healing-pair.py --src /path/to/originals --out dfu/samples
"""
import argparse, os, statistics
from PIL import Image, ImageDraw

GREY = (214, 216, 219)          # the foot-ulcer ruler's paper, sampled from the photographs
PAPER_SCHUELKE = (236, 237, 239)
PAPER_MSWCP = (238, 238, 238)
SHEET = (226, 226, 224)         # the bed linen the burnt-in timestamp sits on


def card_edges(im, x0, x1, y0, y1, win=31):
    """Top and bottom of the card in each column, smoothed across columns.

    Bright and nearly colourless finds paper and rejects the blue gloves, which are
    bright but strongly coloured. Printed ticks are dark, so the card is not one
    contiguous run and min/max is taken instead; a median across neighbouring
    columns then drops the stray highlight on skin that would otherwise drag the
    bottom edge down and hang a white streak off the card.
    """
    px = im.load()
    top, bot = {}, {}
    for x in range(x0, x1):
        ys = []
        for y in range(y0, y1):
            r, g, b = px[x, y]
            mx, mn = max(r, g, b), min(r, g, b)
            if mx / 255.0 > 0.62 and (0 if mx == 0 else (mx - mn) / mx) < 0.17:
                ys.append(y)
        if ys:
            top[x], bot[x] = min(ys), max(ys)
    xs = sorted(top)

    def smooth(d):
        return {x: int(statistics.median(d[xs[j]]
                for j in range(max(0, i - win // 2), min(len(xs), i + win // 2 + 1))))
                for i, x in enumerate(xs)}
    return xs, smooth(top), smooth(bot)


def destroy_card_below(im, region, frac, fill, keep_bottom=0.0):
    """Fill the card from `frac` of its height downwards, keeping the graduations."""
    xs, top, bot = card_edges(im, *region)
    d = ImageDraw.Draw(im)
    n = 0
    for x in xs:
        h = bot[x] - top[x]
        if h < 40:
            continue
        a, b = top[x] + int(frac * h), bot[x] - int(keep_bottom * h)
        if b > a:
            d.line([(x, a), (x, b)], fill=fill, width=1)
            n += b - a
    return n


# (source, output, rectangles, what each holds, card pass, crop)
JOBS = [
    ("earlier.jpg", "heal_dfu_day0.jpg", [
        ((488, 288, 1210, 332), "NAME, I.C NO and WOUND UNIT HOSPITAL KAJANG"),
        ((1145, 255, 1210, 332), "the 15 numeral, which the band clips"),
        ((955, 268, 1210, 332), "the handwritten date of care"),
        ((0, 55, 105, 110), "a sharps-container label; illegible, removed anyway"),
    ], None, None),
    ("later.jpg", "heal_dfu_day21.jpg", [
        ((352, 816, 1330, 898), "Patient's Name, I.D. No., Date and the dressing branding"),
        ((1020, 790, 1330, 898), "the handwritten date, which rides up into the numerals"),
    ], None, None),
    ("pi_earlier.jpg", "heal_pi_day0.jpg", [
        ((523, 283, 678, 309), "octenilin(R) wound, left on the card above the fill line"),
        ((1081, 303, 1168, 337), "the schulke wordmark, likewise"),
        ((1000, 1090, 1360, 1145), "the burnt-in date and time, 2025/11/27 16:29:18"),
    ], dict(region=(398, 1192, 232, 470), frac=0.24, fill=PAPER_SCHUELKE),
       (380, 200, 1120, 1010)),
    ("pi_later.jpg", "heal_pi_day42.jpg", [
        ((0, 110, 540, 218), "Wound Measuring Ruler and its strapline, left of the fill line"),
        ((1000, 1090, 1360, 1145), "the burnt-in date and time, 2026/01/08 10:52:43"),
    ], dict(region=(2, 1598, 0, 365), frac=0.30, fill=PAPER_MSWCP, keep_bottom=0.22),
       (250, 0, 1330, 1090)),
]

CARD_HOLDS = {
    "heal_pi_day0.jpg": "Name, First name; SV No. / Date of birth; Date; wound localization; "
                        "schuelke.com - the hand-written name among them, whose ascenders "
                        "stood above the redaction this image arrived with",
    "heal_pi_day42.jpg": "Patient Name and Date, the hand-written name among them, a stroke of "
                         "which survived the redaction this image arrived with",
}

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="folder holding the originals")
    ap.add_argument("--out", default="dfu/samples")
    a = ap.parse_args()
    for src, out, rects, card, crop in JOBS:
        path = os.path.join(a.src, src)
        if not os.path.exists(path):
            print(f"  {out}: SKIPPED, no {src} in {a.src}")
            continue
        im = Image.open(path).convert("RGB")
        if card:
            n = destroy_card_below(im, card["region"], card["frac"], card["fill"],
                                   card.get("keep_bottom", 0.0))
            print(f"  {out}: destroyed {n} px of card below {card['frac']:.0%} of its height "
                  f"- {CARD_HOLDS.get(out, 'the printed fields')}")
        d = ImageDraw.Draw(im)
        for box, what in rects:
            d.rectangle(box, fill=(card["fill"] if card and box[1] < 1000 else
                                   SHEET if card else GREY))
            print(f"  {out}: destroyed {box} - {what}")
        if crop:
            im = im.crop(crop)
            print(f"  {out}: cropped to {crop} - clinician's hands, soiled linen and the "
                  f"perineal anatomy beyond the wound margin")
        im.save(os.path.join(a.out, out), quality=92, optimize=True)
        print(f"wrote {out}  ({im.size[0]}x{im.size[1]})")
    print("\nEXIF is not copied: Pillow writes none unless asked. Verify with exiftool.")
