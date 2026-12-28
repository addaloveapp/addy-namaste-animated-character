"""Cuts the AddaLove artwork into animatable layers and writes src/addy/addyArt.js.

    python cut-layers.py path/to/artwork.png [debug-sheet.png]

Needs numpy, scipy, pillow, opencv-python-headless. All coordinates are pixels
of the original 1448 x 1086 artwork. Only needed if the artwork changes.
"""
import base64, io, json, os, sys
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.interpolate import splprep, splev
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

rgb = np.array(Image.open(sys.argv[1]).convert('RGB')).astype(float)
H, W = rgb.shape[:2]
Y, X = np.mgrid[:H, :W]


def spline(points, s=3, n=900):
    p = np.array(points + [points[0]], float)
    t, _ = splprep(p.T, s=s, per=True)
    return np.array(splev(np.linspace(0, 1, n), t)).T


def fill(curve):
    m = np.zeros((H * 4, W * 4), np.uint8)
    cv2.fillPoly(m, [np.round(np.array(curve) * 4 + 1.5).astype(np.int32)], 255)
    return cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA) / 255.


def snap(curve, reach=8, where=None):
    """Moves an outline onto the nearest strong bright-inside / dark-outside edge."""
    q = curve[:-1]
    tan = np.roll(q, -3, 0) - np.roll(q, 3, 0)
    nrm = np.stack([tan[:, 1], -tan[:, 0]], 1) / np.maximum(np.linalg.norm(tan, axis=1), 1e-6)[:, None]
    area = np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1])
    if area < 0:
        nrm = -nrm                                   # always point outwards
    red = nd.gaussian_filter(rgb[..., 0], .7)
    steps = np.arange(-reach, reach + .01, .25)
    pos = q[:, None] + nrm[:, None] * steps[None, :, None]
    val = nd.map_coordinates(red, [pos[..., 1], pos[..., 0]], order=1)
    drop = (val[:, :-4] - val[:, 4:]) * np.exp(-(steps[2:-2] / reach) ** 2)
    best = drop.argmax(1)
    off = np.where(drop.max(1) > 25, steps[2:-2][best], 0.)
    if where is not None:
        off = np.where(where(q[:, 0], q[:, 1]), off, 0.)
    off = nd.gaussian_filter1d(nd.median_filter(off, 15, mode='wrap'), 3, mode='wrap')
    return q + nrm * (off - .4)[:, None]


def shape(points, s=3, reach=5, where=None):
    c = spline(points, s)
    return fill(snap(c, reach, where) if reach else c)


def grow(m, r):
    return cv2.dilate((m > .5).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1,) * 2)) > 0


def shrink(m, r):
    return cv2.erode((m > .5).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1,) * 2)) > 0


def ellipse(cx, cy, rx, ry):
    return ((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2 < 1


def blur(img, r):
    return np.stack([nd.gaussian_filter(img[..., k], r) for k in range(3)], -1)


def heal(img, unknown, domain):
    """Smoothly fills `unknown` from the known pixels around it, inside `domain` only."""
    u = unknown & domain
    ids = -np.ones((H, W), int)
    ys, xs = np.nonzero(u)
    n = len(ys)
    ids[ys, xs] = np.arange(n)
    diag, rhs, rows, cols = np.full(n, 1e-6), np.zeros((n, 3)), [], []
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        inside = domain[ys + dy, xs + dx]
        k = ids[ys + dy, xs + dx]
        diag += inside
        free = inside & (k >= 0)
        rows.append(np.nonzero(free)[0]); cols.append(k[free])
        fixed = inside & (k < 0)
        rhs[fixed] += img[ys + dy, xs + dx][fixed]
    r, c = np.concatenate(rows), np.concatenate(cols)
    A = coo_matrix((np.r_[diag, -np.ones(len(r))], (np.r_[np.arange(n), r], np.r_[np.arange(n), c])), shape=(n, n)).tocsc()
    out = img.copy()
    out[ys, xs] = np.stack([spsolve(A, rhs[:, k]) for k in range(3)], 1)
    return out


def clean_edge(img, alpha, r=2):
    """Edge pixels take the colour just inside, so no navy background fringe remains."""
    core = shrink(alpha, r)
    idx = nd.distance_transform_edt(~core, return_distances=False, return_indices=True)
    return img[idx[0], idx[1]]


smooth = blur(rgb, 1.5)

# ---------------------------------------------------------------- outlines
HAIR = shape([(650, 38), (661, 33), (675, 31), (700, 39), (721, 57), (732, 80), (734, 99), (748, 92), (755, 82), (757, 71), (760, 69), (772, 83),
              (780, 107), (776, 133), (762, 157), (742, 177), (727, 197), (718, 215), (706, 226), (690, 221), (660, 209), (637, 195), (622, 177),
              (615, 155), (618, 132), (628, 114), (645, 97), (664, 81), (671, 65), (668, 51), (660, 43)], 1)
LOCK = shape([(734, 101), (748, 92), (755, 82), (757, 71), (760, 69), (772, 83), (780, 107), (776, 133), (762, 157), (742, 177), (727, 197),
              (718, 215), (706, 226), (696, 218), (685, 200), (680, 180), (681, 158), (688, 139), (700, 122), (716, 109)], 1, 4, lambda x, y: ((x > 740) & (y < 135)))
OUTER = spline([(616, 165), (585, 172), (555, 185), (524, 210), (500, 243), (484, 285), (479, 330), (484, 375), (499, 412), (524, 445), (553, 468),
                (580, 481), (620, 493), (665, 500), (705, 501), (745, 500), (790, 494), (835, 481), (882, 454), (917, 430), (942, 405), (965, 365),
                (977, 318), (977, 272), (964, 228), (938, 188), (900, 158), (855, 139), (805, 133), (770, 138), (735, 146), (700, 152), (655, 159)], 6)
OUTER = snap(OUTER, 16, lambda x, y: ((x < 612) | (x > 782)) & ((y < 425) | ((x < 552) & (y < 470)) | (x > 872)))
HEAD = fill(OUTER)
SLEEVE = shape([(885, 454), (905, 447), (930, 433), (948, 422), (960, 420), (976, 432), (992, 455), (1002, 482), (1009, 508), (1007, 526), (996, 539),
                (975, 545), (948, 547), (922, 546), (903, 541), (885, 530), (870, 512), (860, 490), (862, 470)], 3, 6, lambda x, y: (x > 905) & ((x < 958) | (y > 488)))
MOUTH_OF_CUFF = shape([(962, 424), (976, 437), (989, 458), (999, 482), (1006, 508), (1003, 524), (994, 529), (980, 522), (966, 506), (955, 484),
                       (951, 460), (953, 440)], 2, 0)
HAND = shape([(962, 420), (971, 408), (984, 396), (991, 386), (997, 376), (1007, 372), (1016, 376), (1019.5, 386), (1017, 397), (1013, 406),
              (1019, 409), (1035, 407.5), (1055, 405), (1066, 408), (1071, 416), (1068, 424), (1075, 431), (1074, 441), (1062, 449), (1060, 459),
              (1050, 467), (1034, 475), (1016, 481), (997, 485), (986, 486), (975, 493), (963, 498), (957, 487), (952, 467), (952, 448), (956, 432)], 1, 4, lambda x, y: (x > 990) | (y < 415))
GRIP = shape([(555.5, 486), (561, 477), (572, 468), (588, 463.5), (605, 463), (622, 466), (636, 474), (645, 485), (651, 491), (658, 496.5),
              (662, 505), (660, 512), (654, 515.5), (645, 512.5), (639, 510), (636, 519), (628, 523), (619, 521), (614, 515), (611, 522), (602, 526),
              (593, 522), (587, 513), (578, 516.5), (569, 512), (563, 502), (561, 492)], 1, 3)
BODY = shape([(690, 455), (760, 440), (840, 440), (876, 450), (892, 480), (898, 515), (905, 543), (918, 559), (937, 576), (960, 587), (985, 593.5),
              (1010, 595.5), (1035, 593), (1060, 592.5), (1083, 597), (1104, 610), (1119, 630), (1125, 655), (1121, 680), (1118, 682), (1112, 669), (1099, 659),
              (1083, 659.5), (1068, 669), (1054, 689), (1038, 715), (1018, 737), (995, 754), (962, 767), (925, 772), (885, 764), (830, 725), (770, 675),
              (712, 612), (678, 550), (664, 505), (670, 475)], 3, 6, lambda x, y: x > 912)
PANEL = fill([(560, 478), (660, 506), (700, 526), (800, 568), (900, 610), (944, 630), (972, 650), (986, 684), (972, 790), (560, 790)])
head_b, body_b = HEAD > .02, BODY > .02

# ---------------------------------------------------------------- head
head = rgb.copy()
# hood underneath the hair, healed separately on the pink and the purple side
seam = X < np.interp(Y, [140, 226, 255], [698, 706, 712])
hidden = grow(HAIR, 5)
for side in (seam, ~seam):
    healed = heal(rgb, hidden, head_b & side & (Y < 262))
    head = np.where((hidden & side & head_b)[..., None], healed, head)
# lower rim underneath the gripping hand: blend the rim profile from both sides of the hand
FACE = shape([(713, 268), (690, 263), (660, 256), (630, 257), (600, 266), (572, 287), (555, 322), (553, 362), (563, 402), (580, 434), (602, 463),
              (640, 480), (680, 488), (720, 488), (770, 482), (820, 466), (860, 443), (895, 408), (918, 365), (924, 320), (914, 278), (890, 243),
              (855, 224), (812, 218), (775, 226), (742, 246)], 4, 0)
dout = nd.distance_transform_edt(HEAD > .5)
dface = nd.distance_transform_edt(FACE < .5)
rim = (HEAD > .5) & (FACE < .5)
t = np.where(rim, dout / np.maximum(dout + dface, 1e-6), 0)
under = grow(GRIP, 4) & head_b


def profile(mask):
    out = np.zeros((24, 3))
    for i in range(24):
        m = mask & rim & (np.abs(t - (i + .5) / 24) < .04)
        out[i] = rgb[m].mean(0) if m.any() else np.nan
    ok = ~np.isnan(out[:, 0])
    return np.stack([np.interp(np.arange(24), np.nonzero(ok)[0], out[ok, k]) for k in range(3)], 1)


left = profile((X < 600) & (Y > 432) & ~under & (dout + dface < 60) & (X > 528))
right = profile((X > 670) & (X < 690) & (Y > 480))
mix = np.clip((X - 556) / 112, 0, 1)[..., None]
ti = np.clip(t * 24 - .5, 0, 22.999)
lo, fr = ti.astype(int), (ti - ti.astype(int))[..., None]
band = (1 - mix) * (left[lo] * (1 - fr) + left[lo + 1] * fr) + mix * (right[lo] * (1 - fr) + right[lo + 1] * fr)
head = np.where((under & rim)[..., None], band, head)
face_dom = shrink(FACE, 2)
head = np.where((under & (FACE > .5))[..., None], heal(rgb, under | ~face_dom, FACE > .5), head)
# bare skin: eyes, brows and mouth are redrawn as live SVG on top
features = (ellipse(647.5, 374, 51, 52) | ellipse(833, 333.5, 51, 53) | ellipse(747, 405, 52, 50)
            | ellipse(631, 309, 36, 25) | ellipse(814, 263, 36, 21))
blush = ellipse(630, 436, 25, 15) | (((X - 875) * .93 - (Y - 380) * -.37) ** 2 / 24 ** 2 + ((X - 875) * .37 + (Y - 380) * .93) ** 2 / 17 ** 2 < 1)
bare = heal(smooth, features | grow(blush, 4), FACE > .5)
soft = nd.gaussian_filter((features & ~grow(blush, 1)).astype(float), 1.2)[..., None] * (features & ~blush)[..., None]
head = head * (1 - soft) + bare * soft

# ---------------------------------------------------------------- hair
pink = heal(rgb, grow(LOCK, 4), HAIR > .02)
tuck = shrink(HAIR, 4) & grow(np.clip(HAIR - LOCK, 0, 1), 18) & (X < 736)      # continues behind the purple lock
pink_a = np.maximum(np.where((X < 738) & ~((X > 712) & (Y > 130)), np.clip(HAIR - LOCK, 0, 1), 0), nd.gaussian_filter(grow(tuck, 1).astype(float), .8) * (HAIR > .9))
pink = np.where((LOCK > .02)[..., None], pink, rgb)

# ---------------------------------------------------------------- body and tail
hidden = grow(HEAD, 5) | grow(SLEEVE, 5) | (PANEL > 0) | ellipse(790, 552, 84, 76)
body = heal(rgb, hidden, body_b)
body = np.where(hidden[..., None] & body_b[..., None], body, rgb)
tail_a = BODY * np.clip((X - 902) / 34, 0, 1)
body_a = BODY * np.clip((956 - X) / 12, 0, 1)

# ---------------------------------------------------------------- arm
sleeve = rgb.copy()
gap = grow(HAND, 3)
inner = np.array([30, 0, 104.]) + np.clip((Y - 420) / 110, 0, 1)[..., None] * np.array([6, 0, 20.])
sleeve = np.where((gap & (MOUTH_OF_CUFF > .3))[..., None], inner, sleeve)
edge = (SLEEVE > 0) & (MOUTH_OF_CUFF <= .3) & gap & (X > 958)
sleeve = np.where(edge[..., None], np.array([176, 48, 255.]), sleeve)
sleeve_a = SLEEVE * np.clip((X - 862) / 26, 0, 1)

layers = {
    'hairPink': (clean_edge(pink, HAIR), pink_a),
    'hairPurple': (clean_edge(rgb, LOCK), LOCK),
    'head': (clean_edge(head, HEAD), HEAD),
    'body': (clean_edge(body, BODY), body_a),
    'tail': (clean_edge(body, BODY), tail_a),
    'sleeve': (clean_edge(sleeve, SLEEVE, 1), sleeve_a),
    'hand': (clean_edge(rgb, HAND), HAND),
    'grip': (clean_edge(rgb, GRIP), GRIP),
}
art, sheet, size = {}, [], 0


def glow(name, alpha, box, spread):
    """Neon light around a part, stored small because it is only a blur."""
    global size
    x0, y0, x1, y1 = box
    pad = np.zeros((H + 400, W + 400)); pad[200:200 + H, 200:200 + W] = alpha
    a = np.clip(nd.gaussian_filter(pad, spread) * .75 + nd.gaussian_filter(pad, spread / 3) * .5, 0, 1)[y0 + 200:y1 + 200, x0 + 200:x1 + 200]
    f = np.clip((np.mgrid[y0:y1, x0:x1][1] - 640) / 200, 0, 1)[..., None]
    c = (1 - f) * np.array([255, 40, 205.]) + f * np.array([150, 45, 255.])
    im = Image.fromarray(np.dstack([c, a * 255]).astype(np.uint8)).resize(((x1 - x0) // 4, (y1 - y0) // 4), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'WEBP', quality=80, method=6); size += buf.tell()
    art[name] = dict(x=x0, y=y0, width=x1 - x0, height=y1 - y0, href='data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode())


glow('headGlow', np.maximum(HEAD, HAIR), (400, -40, 1060, 580), 20)
glow('tailGlow', BODY * (X > 880), (840, 500, 1190, 840), 16)
for name, (c, a) in layers.items():
    ys, xs = np.nonzero(a > .01)
    x0, y0, x1, y1 = xs.min() - 2, ys.min() - 2, xs.max() + 3, ys.max() + 3
    im = Image.fromarray(np.clip(np.dstack([c, a * 255])[y0:y1, x0:x1] + .5, 0, 255).astype(np.uint8))
    buf = io.BytesIO(); im.save(buf, 'WEBP', quality=92, alpha_quality=100, method=6)
    size += buf.tell()
    art[name] = dict(x=int(x0), y=int(y0), width=int(x1 - x0), height=int(y1 - y0),
                     href='data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode())
    sheet.append(im)

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'addy', 'addyArt.js')
os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, 'w') as f:
    f.write('// Generated by tools/cut-layers.py from the original Addy artwork. Do not edit by hand.\n'
            '// Each layer keeps its position in the 1448 x 1086 artwork.\nexport const ART = ' + json.dumps(art, indent=2) + ';\n')
print({k: (v['width'], v['height']) for k, v in art.items()}, size // 1024, 'KB')
if len(sys.argv) > 2:
    s = Image.new('RGBA', (1300, 1000), (225, 235, 225, 255))
    for im, p in zip(sheet, [(0, 0), (150, 0), (0, 210), (520, 0), (520, 360), (780, 360), (960, 360), (780, 500)]):
        s.alpha_composite(im, p)
    s.convert('RGB').save(sys.argv[2])
