#!/usr/bin/env python3
"""Five carousel slides, 1080x1350, from the same photographs the showcase band uses.

    DM_FONTS=/path/to/dm-fonts python3 docs/make-carousel-slides.py

Needs the four DM font files (DM Serif Display 400, DM Sans 400/500/700) in DM_FONTS; the
CSS at fonts.googleapis.com names the .ttf URLs. Everything else is in the repository.

Two things here are not decoration:

  * The scrim reaches full opacity BEFORE the text starts, not at the bottom edge. The
    Findings frame is a brightly lit phone exactly where the title sits, and a scrim that
    eases all the way down leaves white type on a white screen.
  * Contrast is measured off the painted pixels under every line, BEFORE the type is drawn.
    Measuring afterwards samples the white glyphs and reports a confident 1.00:1 for every
    slide, which is what the first version of this script did.

The photographs are generated illustrations from December 2026, not clinical images. No real
patient or staff member appears in any of them.
"""
from PIL import Image, ImageDraw, ImageFont
import os, glob
SRC='docs/media/carousel/src/'
F=os.environ.get('DM_FONTS','.fonts/')
OUT='docs/media/carousel/'
W,H=1080,1350                                  # 4:5, the portrait LinkedIn and Instagram size

ttf=lambda p,s: ImageFont.truetype(p,s)
SERIF=[p for p in glob.glob(F+'*.ttf') if os.path.getsize(p)>60000][0]
SANS=sorted([p for p in glob.glob(F+'*.ttf') if os.path.getsize(p)<60000])
SANS_R,SANS_M,SANS_B=SANS[0],SANS[1],SANS[2]   # 400 / 500 / 700 by file order from the CSS

SLIDES=[
 dict(f='findings', n=1, kicker='01', title='Findings',
      body='It reads the photograph and reports what it can see — the wound outline, '
           'the tissue mix, and a measurement once a ruler is in the frame.',
      base='#0A1C36', cx=0.47, cy=0.44, zoom=0.92),
 dict(f='grading', n=2, kicker='02', title='Grading',
      body='The clinician grades it. Meggitt–Wagner and University of Texas, applied as '
           'published rather than predicted by a model.',
      base='#286E8C', cx=0.54, cy=0.46, zoom=0.92),
 dict(f='healing', n=3, kicker='03', title='Healing',
      body='Two dated photographs and one ruler give the percentage area reduction between '
           'them, read against the four-week benchmark.',
      base='#0D7256', cx=0.50, cy=0.43, zoom=0.92),
 dict(f='team', n=4, kicker='04', title='Study team',
      body='Two graders read every image independently, and the model is not run while they '
           'do it — what gets measured is agreement, not anchoring.',
      base='#524086', cx=0.50, cy=0.46, zoom=0.92),
 dict(f='dashboard', n=5, kicker='05', title='Dashboard',
      body='Readiness per class against a target, so a starved stratum is visible instead of '
           'hidden inside a healthy-looking total.',
      base='#7A3B4E', cx=0.47, cy=0.42, zoom=0.92),
]
FOOT='Runs on the device · no photograph is uploaded · decision support, under evaluation'
hx=lambda h: tuple(int(h[i:i+2],16) for i in (1,3,5))

def wrap(d,text,font,maxw):
    out,line=[],''
    for word in text.split():
        t=(line+' '+word).strip()
        if d.textlength(t,font=font)<=maxw: line=t
        else: out.append(line); line=word
    if line: out.append(line)
    return out

def crop(im,cx,cy,zoom):
    sw,sh=im.size; w=sw*zoom; h=w*5/4
    if h>sh: h=sh; w=h*4/5
    l=max(0,min(sw-w,cx*sw-w/2)); t=max(0,min(sh-h,cy*sh-h/2))
    return im.crop((int(l),int(t),int(l+w),int(t+h))).resize((W,H),Image.LANCZOS)

for s in SLIDES:
    im=crop(Image.open(SRC+s['f']+'.jpg').convert('RGB'),s['cx'],s['cy'],s['zoom'])
    base=hx(s['base'])
    # A scrim, not a flat bar: the type needs a dark field but the photograph should still be
    # a photograph underneath it. Two stops, eased, over the bottom 56%.
    # Two scrims, not one. The bottom one has to carry white type over whatever the photograph
    # happens to be doing there — on the Findings frame that is a brightly lit phone — so it
    # reaches full opacity before the text starts rather than at the very bottom edge. The top
    # one is slight, and exists only so the wordmark is readable on a pale ceiling.
    scrim=Image.new('RGBA',(W,H),(0,0,0,0)); px=scrim.load()
    tstart=int(H*0.40); tfull=int(H*0.735)
    for y in range(tstart,H):
        if y>=tfull: a=252
        else:
            k=(y-tstart)/(tfull-tstart); a=int(252*(k**1.25))
        for x in range(W): px[x,y]=(*base,a)
    head=int(H*0.175)
    for y in range(0,head):
        a=int(150*(1-y/head)**1.2)
        for x in range(W): px[x,y]=(*base,a)
    tint=Image.new('RGBA',(W,H),(*base,54))
    im=Image.alpha_composite(Image.alpha_composite(im.convert('RGBA'),tint),scrim).convert('RGB')
    d=ImageDraw.Draw(im)

    # wordmark, top left
    d.text((72,66),'Wound Vision',font=ttf(SANS_B,31),fill=(255,255,255))
    d.text((72,106),'Deep Learning Lab · HTPN',font=ttf(SANS_R,21),fill=(255,255,255,200))
    # slide number, top right
    num=f"{s['kicker']} / 05"
    fnum=ttf(SANS_M,23)
    d.text((W-72-d.textlength(num,font=fnum),70),num,font=fnum,fill=(255,255,255))

    ft=ttf(SERIF,88); fb=ttf(SANS_R,33); ff=ttf(SANS_R,19)
    lines=wrap(d,s['body'],fb,W-150)
    block=116+len(lines)*46
    ytop=H-96-block
    rows=[(ytop,ft)]
    yy=ytop+116
    for _ in lines: rows.append((yy,fb)); yy+=46
    rows.append((H-60,ff))
    # Measured BEFORE a single glyph is drawn. Sampling afterwards reads the white type itself
    # and reports a confident 1.00:1 for every slide, which is what the first run did.
    def lin(v):
        v/=255
        return v/12.92 if v<=0.04045 else ((v+0.055)/1.055)**2.4
    worst=99; px2=im.load()
    for (ry,fnt) in rows:
        for y2 in range(max(0,ry), min(H, ry+fnt.size), 3):
            for x2 in range(72, W-72, 19):
                r,g,b=px2[x2,y2]
                L=.2126*lin(r)+.7152*lin(g)+.0722*lin(b)
                worst=min(worst, 1.05/(L+0.05))
    # now the type
    y=ytop
    d.text((72,y),s["title"],font=ft,fill=(255,255,255)); y+=116
    for ln in lines:
        d.text((72,y),ln,font=fb,fill=(240,245,250)); y+=46
    d.text((72,H-60),FOOT,font=ff,fill=(226,234,242))

    # Contrast measured off the painted pixels under each line of type, not assumed from the
    # scrim's alpha. Sampled across the text column at the x-height of every row.
    p=f"{OUT}{s['n']:02d}-{s['title'].lower().replace(' ','-')}.png"
    im.save(p,'PNG',optimize=True)
    flag='' if worst>=4.5 else '   <-- BELOW 4.5:1'
    print(f"{os.path.basename(p):22s} {im.size}  {round(os.path.getsize(p)/1024):>4} KB   "
          f"worst white-on-background {worst:.2f}:1{flag}")
