"""
Build the two HTPN healing-pair demo images from the wound unit's originals.

The originals are NOT in this repository and must never be. They carry a printed
ruler whose label band holds the patient's name, I.C. number, the date of care and
the hospital's name. They are held offline by the custodian; this script records
exactly what was removed so the published files can be audited without them.

Why a ruler is in frame at all, when PROVENANCE.md says demo images carry none:
the Healing tab cannot measure anything without one. The graduations and numerals
are kept so a reader can set a scale; the label band is destroyed.

The fill is the ruler's own grey, NOT black. The tissue rule classifies V < 0.22 as
necrosis, so a black rectangle in frame is read by the model as dead tissue. Measured
on the earlier image: original 2.99 % of frame, black fill 2.46 %, grey fill 2.55 %.

Usage:  python docs/make-healing-pair.py --src /path/to/originals --out dfu/samples
"""
import argparse, os
from PIL import Image, ImageDraw

GREY = (214, 216, 219)          # the ruler's paper, sampled from the photographs

# (source file, output file, rectangles to destroy, what each rectangle holds)
JOBS = [
    ("earlier.jpg", "heal_dfu_day0.jpg", [
        ((488, 288, 1210, 332), "NAME, I.C NO and WOUND UNIT HOSPITAL KAJANG"),
        ((1145, 255, 1210, 332), "the 15 numeral, which the band clips"),
        ((955, 268, 1210, 332), "the handwritten date of care"),
        ((0, 55, 105, 110), "a sharps-container label; illegible, removed anyway"),
    ]),
    ("later.jpg", "heal_dfu_day21.jpg", [
        ((352, 816, 1330, 898), "Patient's Name, I.D. No., Date and the dressing branding"),
        ((1020, 790, 1330, 898), "the handwritten date, which rides up into the numerals"),
    ]),
]

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="folder holding the two originals")
    ap.add_argument("--out", default="dfu/samples")
    a = ap.parse_args()
    for src, out, rects in JOBS:
        im = Image.open(os.path.join(a.src, src)).convert("RGB")
        d = ImageDraw.Draw(im)
        for box, what in rects:
            d.rectangle(box, fill=GREY)
            print(f"  {out}: destroyed {box} - {what}")
        im.save(os.path.join(a.out, out), quality=90, optimize=True)
        print(f"wrote {out}  ({im.size[0]}x{im.size[1]})")
    print("\nEXIF is not copied: Pillow writes none unless asked. Verify with exiftool.")
