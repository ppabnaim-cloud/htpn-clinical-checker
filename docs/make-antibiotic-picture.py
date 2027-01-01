#!/usr/bin/env python3
"""The Antibiotic slide on Home: an original 3D picture, drawn from nothing by this script.

    pip install mitsuba numpy pillow
    python3 docs/make-antibiotic-picture.py [--draft] [--out dfu/showcase]

No photograph, stock picture or other artwork goes into it, so nobody else holds rights in it.
It shows a disc test: bacteria growing on a dish, paper discs carrying antibiotics, and a clear
zone where one works. One disc has no zone, because that one does not. It is an illustration,
not a laboratory result, and it names no medicine.
"""
import sys, os, tempfile
import numpy as np, mitsuba as mi
from PIL import Image, ImageFilter
mi.set_variant('scalar_rgb')
from mitsuba import ScalarTransform4f as T
DRAFT = '--draft' in sys.argv
OUT = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else 'dfu/showcase'
TMP = tempfile.mkdtemp(); rng = np.random.default_rng(7)
lin = lambda h: [float(((int(h[i:i+2], 16) / 255 + .055) / 1.055) ** 2.4) for i in (1, 3, 5)]

def lathe(name, prof, n=128):
    """A solid of revolution about z, from (radius, z) points, as a smooth mesh."""
    p = np.array(prof, float); d = np.gradient(p, axis=0); nr, nz = d[:, 1], -d[:, 0]
    l = np.hypot(nr, nz) + 1e-9; nr, nz = nr / l, nz / l
    a = np.linspace(0, 2 * np.pi, n + 1); c, s = np.cos(a), np.sin(a); m = len(p)
    v = np.stack([np.outer(p[:, 0], c), np.outer(p[:, 0], s), np.outer(p[:, 1], np.ones(n + 1))], -1).reshape(-1, 3)
    w = np.stack([np.outer(nr, c), np.outer(nr, s), np.outer(nz, np.ones(n + 1))], -1).reshape(-1, 3)
    f = [(i*(n+1)+j, i*(n+1)+j+1, (i+1)*(n+1)+j+1) for i in range(m-1) for j in range(n)] + \
        [(i*(n+1)+j, (i+1)*(n+1)+j+1, (i+1)*(n+1)+j) for i in range(m-1) for j in range(n)]
    path = f'{TMP}/{name}.ply'
    with open(path, 'w') as o:
        o.write(f'ply\nformat ascii 1.0\nelement vertex {len(v)}\n' + ''.join(f'property float {k}\n' for k in ('x','y','z','nx','ny','nz')) + f'element face {len(f)}\nproperty list uchar int vertex_indices\nend_header\n')
        o.writelines('%.6f %.6f %.6f %.5f %.5f %.5f\n' % (*x, *y) for x, y in zip(v, w)); o.writelines('3 %d %d %d\n' % t for t in f)
    return path
q = np.linspace(0, np.pi / 2, 40)
cap  = lathe('cap',  [(.5, -.06), (.515, -.05), (.515, .5)] + [(.515 * np.cos(t), .5 + .515 * np.sin(t)) for t in q[1:]])
body = lathe('body', [(.485 * np.sin(t), -.75 - .485 * np.cos(t)) for t in q] + [(.485, 0), (.485, .1)])
rim  = lathe('rim',  [(2.05, -.16), (2.12, -.17), (2.16, -.12), (2.16, .22), (2.14, .26), (2.10, .26), (2.08, .22), (2.06, .0)])
disc = lathe('disc', [(0, .05), (.19, .05), (.205, .045), (.21, .03), (.21, 0)], 64)
gloss = lambda h: {'type': 'plastic', 'diffuse_reflectance': {'type': 'rgb', 'value': lin(h)}, 'int_ior': 1.5, 'nonlinear': True}
matt  = lambda h: {'type': 'twosided', 'b': {'type': 'diffuse', 'reflectance': {'type': 'rgb', 'value': lin(h)}}}
def put(path, to, b): return {'type': 'ply', 'filename': path, 'to_world': to, 'bsdf': b}

# ── the growth on the dish, painted here ──
N = 1400; y, x = np.mgrid[0:N, 0:N] / N * 4.2 - 2.1
spots = [(-.98, .78, .62), (.72, 1.0, .46), (1.12, -.42, .66), (-.1, -1.2, .50), (-1.22, -.52, .0), (.02, .06, .40)]
def noise(s): return np.array(Image.fromarray((rng.random((s, s)) * 255).astype('uint8')).resize((N, N), Image.BICUBIC)) / 255 - .5
grow = np.ones((N, N)); edge = noise(40) * .05
for a, b, r in spots:
    if r: grow *= np.clip((np.hypot(x - a, y - b) + edge - r) / .07, 0, 1)
tex = .5 * noise(700) + .35 * noise(260) + .25 * noise(24)
agar, lawn = np.array([178, 104, 44.]), np.array([240, 222, 178.])
img = agar + (lawn - agar) * (grow * (.86 + .34 * tex))[..., None]
Image.fromarray(np.clip(img, 0, 255).astype('uint8')).save(f'{TMP}/dish.png')
Image.fromarray(((np.hypot(x, y) < 2.08) * 255).astype('uint8')).save(f'{TMP}/round.png')

def light(o, t, w, h, e): return {'type': 'rectangle', 'to_world': T().look_at(origin=o, target=t, up=[0, 0, 1]) @ T().scale([w, h, 1]), 'emitter': {'type': 'area', 'radiance': {'type': 'rgb', 'value': e}}}
def dish(at):
    o = {'plate': {'type': 'rectangle', 'to_world': at @ T().scale([2.1, 2.1, 1]), 'bsdf': {'type': 'mask', 'opacity': {'type': 'bitmap', 'filename': f'{TMP}/round.png', 'raw': True},
             'b': {'type': 'plastic', 'diffuse_reflectance': {'type': 'bitmap', 'filename': f'{TMP}/dish.png'}, 'nonlinear': True}}},
         'rim': put(rim, at, {'type': 'twosided', 'b': {'type': 'roughplastic', 'alpha': .08, 'diffuse_reflectance': {'type': 'rgb', 'value': lin('#DCE8EA')}}})}
    return o
def capsule(k, at, a='#12A08C', b='#F7F4EC'): return {f'c{k}a': put(cap, at, gloss(a)), f'c{k}b': put(body, at, gloss(b))}
def render(objs, cam, size, spp, rgba):
    s = mi.load_dict({'type': 'scene', 'integrator': {'type': 'path', 'max_depth': 7, 'hide_emitters': rgba}, **objs,
        'sensor': {'type': 'perspective', 'fov': cam[2], 'fov_axis': 'smaller', 'to_world': T().look_at(origin=cam[0], target=cam[1], up=[0, 0, 1]),
                   'film': {'type': 'hdrfilm', 'width': size[0], 'height': size[1], 'pixel_format': 'rgba' if rgba else 'rgb', 'rfilter': {'type': 'gaussian'}},
                   'sampler': {'type': 'multijitter', 'sample_count': spp}}})
    a = np.array(mi.render(s)); c = np.clip(a[..., :3], 0, None)
    if rgba: al = np.clip(a[..., 3:], 0, 1); c = np.where(al > .003, c / np.maximum(al, .003), 0)
    c = np.clip(c * 1.02, 0, 1); c = np.where(c <= .0031308, 12.92 * c, 1.055 * c ** (1 / 2.4) - .055)
    if rgba: c = np.concatenate([c, al], -1)
    return Image.fromarray((c * 255 + .5).astype('uint8'), 'RGBA' if rgba else 'RGB')
k = .5 if DRAFT else 1
lights = {'key': light([-5, -7, 8], [0, 0, 1], 2.6, 2.6, [9.5, 9, 8.3]), 'fill': light([8, -6, 3], [0, 0, 1], 2, 3, [3.2, 3.5, 4]), 'strip': light([3.2, -12.5, 7.5], [0, -1, .5], .7, 2.2, [15, 15, 15]), 'env': {'type': 'constant', 'radiance': {'type': 'rgb', 'value': .34}}}

# ── in front: the dish and the capsules, cut out ──
face = T().translate([-.1, .6, 2.25]) @ T().rotate([0, 0, 1], -14) @ T().rotate([1, 0, 0], 64)
def at(p, yaw, tilt, s): return T().translate(p) @ T().rotate([0, 1, 0], tilt) @ T().rotate([1, 0, 0], yaw) @ T().scale(s)
front = {**dish(face), **lights}
for i, (a, b, r) in enumerate(spots): front[f'd{i}'] = put(disc, face @ T().translate([a, b, .0]), matt('#F6F4EE'))
front.update(capsule(0, at([1.35, -1.5, .85], 12, 52, .80)))
front.update(capsule(1, at([-1.15, -1.7, .30], -8, -64, .80), '#C8463C'))
front.update(capsule(2, at([.28, -2.1, -.25], 10, 78, .74), '#0B2A4A'))
render(front, ([0, -13, 3.1], [0, 0, 1.75], 24), (int(900 * k), int(1000 * k)), 64 if DRAFT else 400, True).save(f'{TMP}/pop.png')

# ── behind: a laboratory bench, out of focus ──
bottle = lathe('bottle', [(0, 0), (.55, 0), (.6, .05), (.6, 1.3), (.5, 1.55), (.25, 1.7), (.25, 2.0)], 64); lid = lathe('lid', [(.3, 1.9), (.3, 2.25), (0, 2.25)], 64)
back = {'bench': {'type': 'rectangle', 'to_world': T().scale([20, 20, 1]), 'bsdf': matt('#CFC6BA')},
        'wall': {'type': 'rectangle', 'to_world': T().translate([0, 7, 0]) @ T().rotate([1, 0, 0], 90) @ T().scale([20, 20, 1]), 'bsdf': matt('#B9AFA3')},
        'shelf': {'type': 'cube', 'to_world': T().translate([0, 6.2, 5.2]) @ T().scale([9, .8, .09]), 'bsdf': matt('#8D8175')},
        'window': light([-5.5, 5.5, 5.5], [0, 0, 1], 1.5, 2.6, [7, 7, 6.6]), **lights}
for i, (px, py, pz, s, h) in enumerate([(-2.9, 4, 0, 1.25, '#7A3E12'), (-1.2, 4.9, 0, 1.0, '#E9E4DA'), (2.7, 4.2, 0, 1.4, '#1C7F74'), (1.0, 5.1, 0, .95, '#7A3E12'), (-2.2, 6, 5.3, .8, '#E9E4DA'), (-.6, 6, 5.3, .8, '#7A3E12'), (1.1, 6, 5.3, .8, '#1C7F74'), (2.8, 6, 5.3, .8, '#E9E4DA')]):
    t = T().translate([px, py, pz]) @ T().scale(s); back[f'b{i}'] = put(bottle, t, gloss(h)); back[f'l{i}'] = put(lid, t, gloss('#F2EFE8'))
g = render(back, ([0, -11, 4.2], [0, 0, 2.9], 30), (int(900 * k), int(1200 * k)), 48 if DRAFT else 160, False).filter(ImageFilter.GaussianBlur(11 * k))
# the slide's own colour over it, as on the other five
a = np.asarray(g, float) / 255; tint = np.array([138, 75, 18]) / 255
a = .62 * a * (.62 + .38 * tint / tint.max()) + .22 * tint; Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).resize((900, 1200), Image.LANCZOS).save(f'{OUT}/antibiotic.webp', quality=82, method=6)
p = Image.open(f'{TMP}/pop.png'); p = p.crop(p.getbbox()); p.save(f'{OUT}/pop-antibiotic.webp', quality=88, method=6)
print(p.size, [f'{f} {os.path.getsize(f"{OUT}/{f}") // 1024} KB' for f in ('antibiotic.webp', 'pop-antibiotic.webp')])
