"""Cuts the combined "Addy + Download button" PNG into separate layers.

    python cut-button.py path/to/artwork.png [debug-sheet.png]

Writes layers/*.webp and embeds them in index.html between the ART markers.
Needs numpy, scipy, pillow, opencv-python-headless. All coordinates are pixels
of the original 2172 x 724 picture. Only needed if the artwork changes.
"""
import base64, io, json, os, re, sys
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.interpolate import splprep, splev
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

src = np.array(Image.open(sys.argv[1]).convert('RGBA')).astype(float)
rgb, alpha = src[..., :3], np.clip((src[..., 3] - 60) / 185, 0, 1)
H, W = alpha.shape
Y, X = np.mgrid[:H, :W]
EDGE = 393            # top edge of the button


def spline(points, s=3, n=900):
    p = np.array(points + [points[0]], float)
    t, _ = splprep(p.T, s=s, per=True)
    return np.array(splev(np.linspace(0, 1, n), t)).T


def fill(curve):
    m = np.zeros((H * 4, W * 4), np.uint8)
    cv2.fillPoly(m, [np.round(np.array(curve) * 4 + 1.5).astype(np.int32)], 255)
    return cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA) / 255.


def snap(curve, reach=8, where=None):
    """Moves an outline onto the real edge of the transparent picture."""
    q = curve[:-1]
    tan = np.roll(q, -3, 0) - np.roll(q, 3, 0)
    nrm = np.stack([tan[:, 1], -tan[:, 0]], 1) / np.maximum(np.linalg.norm(tan, axis=1), 1e-6)[:, None]
    area = np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1])
    if area < 0:
        nrm = -nrm                                   # always point outwards
    red = nd.gaussian_filter(alpha * 255, .7)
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


def clean_edge(img, a, r=2):
    """Edge pixels take the colour just inside, so no navy background fringe remains."""
    core = shrink(a, r)
    idx = nd.distance_transform_edt(~core, return_distances=False, return_indices=True)
    return img[idx[0], idx[1]]


smooth = blur(rgb, 1.5)

# ---------------------------------------------------------------- outlines
HAIR = shape([(992, 16), (1002, 13), (1015, 13), (1035, 20), (1050, 33), (1060, 50), (1061, 70), (1074, 64), (1082, 56), (1086, 48), (1090, 47),
              (1098, 58), (1103, 78), (1100, 98), (1090, 115), (1070, 135), (1052, 155), (1040, 175), (1032, 192), (1010, 186), (980, 173),
              (950, 158), (934, 140), (927, 120), (930, 97), (940, 80), (958, 65), (978, 54), (995, 44), (1003, 33), (1001, 22)], 1, 4, lambda x, y: y < 88)
LOCK = shape([(1061, 70), (1074, 64), (1082, 56), (1086, 48), (1090, 47), (1098, 58), (1103, 78), (1100, 98), (1090, 115), (1070, 135), (1052, 155),
              (1040, 175), (1032, 192), (1018, 182), (1005, 165), (997, 145), (996, 125), (1003, 108), (1018, 92), (1040, 79)], 1, 4,
             lambda x, y: (y < 88) & (x > 1066))
# the chin (y > 393) is not in the picture, it follows the curve of the hood
HEAD = fill(snap(spline([(927, 131), (900, 138), (870, 151), (840, 174), (818, 205), (805, 240), (801, 275), (806, 310), (818, 342), (838, 375),
                         (865, 405), (900, 432), (945, 449), (1000, 456), (1060, 457), (1115, 449), (1160, 430), (1195, 405), (1222, 384),
                         (1242, 365), (1262, 343), (1280, 315), (1292, 285), (1298, 250), (1297, 215), (1290, 185), (1272, 152), (1245, 125),
                         (1210, 105), (1175, 92), (1140, 87), (1105, 91), (1060, 100), (1015, 105), (960, 118)], 6), 8,
                 lambda x, y: ((x < 922) & (y < 336)) | ((x > 1110) & (y < 255)) | ((x > 1268) & (y > 292) & (y < 335))))
FACE = shape([(1042, 233), (1010, 226), (975, 219), (940, 222), (905, 238), (885, 265), (877, 300), (880, 335), (892, 364), (916, 393), (950, 418),
              (1000, 436), (1050, 441), (1100, 434), (1145, 417), (1183, 392), (1215, 362), (1237, 325), (1246, 285), (1240, 245), (1222, 212),
              (1195, 190), (1160, 180), (1135, 180), (1105, 188), (1078, 204), (1058, 222)], 4, 0)
hand_line = shape([(1286, 273), (1290, 265), (1300, 262), (1311, 266), (1318, 273), (1323, 280), (1325, 265), (1327, 240), (1333, 229), (1341, 226.5),
                   (1350, 230), (1356, 241), (1356, 266), (1365, 248), (1374, 234), (1388, 227), (1399, 233), (1402, 243), (1397, 257), (1387, 273),
                   (1399, 262), (1412, 256), (1423, 257), (1430, 266), (1428, 278), (1415, 290), (1401, 300), (1415, 297), (1428, 299), (1434, 308),
                   (1431, 316), (1420, 323), (1400, 330), (1388, 343), (1375, 351), (1358, 355.5), (1354, 357), (1347, 364), (1339, 369),
                   (1328, 356), (1313, 337), (1303, 318), (1300, 300), (1292, 287)], 1, 0)
touching = (X < 1301) | ((Y > 306) & (X < 1348)) | (Y > 350)
HAND = np.where(touching, hand_line, alpha * grow(hand_line, 4))
SLEEVE_IN = fill(spline([(1262, 343), (1280, 328), (1292, 313), (1300, 306), (1330, 316), (1360, 334), (1373, 354), (1378, 375), (1373, 394), (1355, 410),
                         (1325, 427), (1290, 446), (1250, 465), (1215, 465), (1195, 440), (1200, 410), (1225, 383), (1245, 362)], 2))
SLEEVE = SLEEVE_IN * np.where((Y < 388) & ~grow(HAND, 2) & ~grow(HEAD, 2), alpha, 1)
CUFF = shape([(1302, 312), (1330, 322), (1356, 338), (1369, 356), (1373, 376), (1367, 388), (1356, 390), (1343, 378), (1326, 356), (1310, 332)], 2, 0)
GRIP = shape([(753.5, 386), (756, 377), (761, 369), (770, 362), (780, 358.5), (786, 357), (798, 350.5), (812, 347.5), (826, 348), (832, 348.5),
              (838, 347), (846, 346), (856, 349), (864, 355), (872, 362), (882, 363.5), (891, 367), (897, 374), (899, 383), (895, 391), (886, 396),
              (876, 396), (870, 395), (869, 404), (864, 412), (855, 416), (846, 414.5), (839, 408), (836, 416), (829, 422), (820, 424),
              (811, 420), (804, 412), (799, 405.5), (795, 412), (788, 416.5), (780, 417.5), (770, 413), (763, 404), (758, 394)], 1, 3,
             lambda x, y: (y < 385) & (x < 815))

# ---------------------------------------------------------------- head
head_b = HEAD > .02
head = rgb.copy()
seam = X < np.interp(Y, [100, 192, 222], [1026, 1032, 1040])
hidden = grow(HAIR, 5)
for side in (seam, ~seam):
    healed = heal(rgb, hidden, head_b & side & (Y < 226))
    head = np.where((hidden & side & head_b)[..., None], healed, head)
dout, dface = nd.distance_transform_edt(HEAD > .5), nd.distance_transform_edt(FACE < .5)
rim = (HEAD > .5) & (FACE < .5)
t = np.where(rim, dout / np.maximum(dout + dface, 1e-6), 0)
under = (grow(GRIP, 5) | (Y > EDGE - 5) | (grow(HAND, 4) & (X > 1270))) & head_b


def profile(mask):
    out = np.full((24, 3), np.nan)
    for i in range(24):
        m = mask & rim & ~under & (np.abs(t - (i + .5) / 24) < .04)
        if m.any():
            out[i] = rgb[m].mean(0)
    ok = ~np.isnan(out[:, 0])
    return np.stack([np.interp(np.arange(24), np.nonzero(ok)[0], out[ok, k]) for k in range(3)], 1)


left, right, side = profile((X < 900) & (Y > 326) & (Y < 345)), profile((X > 1190) & (Y > 352)), profile((X > 1250) & (Y > 240) & (Y < 256))
low = np.clip((X - 840) / 340, 0, 1)
ti = np.clip(t * 24 - .5, 0, 22.999)
lo, fr = ti.astype(int), (ti - ti.astype(int))[..., None]
pick = lambda p: p[lo] * (1 - fr) + p[lo + 1] * fr
low = (low * low * (3 - 2 * low))[..., None]
band = np.where(((Y < 330) & (X > 1200))[..., None], pick(side), (1 - low) * pick(left) + low * pick(right))
head = np.where((under & rim)[..., None], band, head)
chin = rgb.copy()
border = (FACE > .5) & ~shrink(FACE, 2) & (Y > EDGE - 5)
chin[border] = [176, 92, 206]
face_unknown = (under | (Y > EDGE - 16)) & ~border
head = np.where(((under | (Y > EDGE - 16)) & (FACE > .5))[..., None], heal(chin, face_unknown, FACE > .5), head)
blushL = ((X - 957) / 23.) ** 2 + ((Y - 385.5) / 14.) ** 2
features = (ellipse(974, 328.5, 52, 50) | ellipse(1157, 285, 52, 52) | ellipse(1074, 359, 52, 46) | ellipse(960, 266, 36, 25) | ellipse(1136, 222, 36, 21))
blush = (blushL < 1.35) | (((X - 1199) * .93 - (Y - 331) * -.37) ** 2 / 24 ** 2 + ((X - 1199) * .37 + (Y - 331) * .93) ** 2 / 17 ** 2 < 1)
base = np.where((FACE > .5)[..., None], blur(head, 1.5), head)
bare = heal(base, features | grow(blush, 4), FACE > .5)
soft = nd.gaussian_filter((features & ~grow(blush, 1)).astype(float), 1.2)[..., None] * (features & ~blush)[..., None]
head = head * (1 - soft) + bare * soft
cheek = nd.gaussian_filter((blushL < 1).astype(float), .8)[..., None] * (Y > EDGE - 17)[..., None] * .85
head = head * (1 - cheek) + np.array([250, 92, 170.]) * cheek

# ---------------------------------------------------------------- hair
pink = heal(rgb, grow(LOCK, 4), HAIR > .02)
tuck = shrink(HAIR, 4) & grow(np.clip(HAIR - LOCK, 0, 1), 18) & (X < 1062)
pink_a = np.maximum(np.where((X < 1064) & ~((X > 1038) & (Y > 100)), np.clip(HAIR - LOCK, 0, 1), 0), nd.gaussian_filter(grow(tuck, 1).astype(float), .8) * (HAIR > .9))
pink = np.where((LOCK > .02)[..., None], pink, rgb)

# ---------------------------------------------------------------- arm
sleeve = heal(rgb, grow(HEAD, 4) | (Y > EDGE - 4) | grow(HAND, 4) | (CUFF > .4), SLEEVE_IN > .02)
dark = np.array([30, 0, 92.])
cuff = np.where((grow(HAND, 4) | (Y > EDGE - 4))[..., None], dark, rgb)
cuff_a = nd.gaussian_filter((CUFF > .4).astype(float), .7)[..., None]
sleeve = sleeve * (1 - cuff_a) + cuff * cuff_a
rim_line = (SLEEVE_IN > .4) & ~shrink(SLEEVE_IN, 4) & (X > 1300) & (Y < 408) & ((Y > EDGE - 5) | grow(HAND, 4))
ra = nd.gaussian_filter(rim_line.astype(float), .9)[..., None]
sleeve = sleeve * (1 - ra) + np.array([160, 40, 250.]) * ra

# ---------------------------------------------------------------- button
button = rgb.copy()
for y in range(388, 440):                       # wipe the fingers and their shadow, row by row
    a, b = rgb[y, 728:738].mean(0), rgb[y, 914:924].mean(0)
    f = np.clip((np.arange(738, 914) - 738) / 176., 0, 1)[:, None]
    button[y, 738:914] = a * (1 - f) + b * f
for y in range(388, 397):                       # the edge where the mascot touched the button
    a, b = rgb[y, 715:738].mean(0), rgb[y, 1395:1415].mean(0)
    mid = button[402, 738:1395]
    f = np.linspace(0, 1, 1395 - 738)[:, None]
    button[y, 738:1395] = (a * (1 - f) + b * f) * .6 + (mid * .3 + 255 * .7) * .4
button_a = np.clip((src[..., 3] - 150) / 85, 0, 1)
button_a[:, 738:1395] = np.where(np.arange(H)[:, None] < 420, button_a[:, 728:729], button_a[:, 738:1395])
button_a[:380] = 0

# ---------------------------------------------------------------- little shout marks
marks_l = alpha * ((X < 766) & (Y > 245) & (Y < 352) & (X > 640) & ~grow(GRIP, 3))
marks_r = alpha * (((X > 1345) & (Y < 221)) | ((X > 1434) & (Y < 250)))

layers = {
    'button': (clean_edge(button, button_a, 1), button_a),
    'head': (clean_edge(head, HEAD), HEAD),
    'hairPink': (clean_edge(pink, HAIR), pink_a),
    'hairPurple': (clean_edge(rgb, LOCK), LOCK),
    'sleeve': (clean_edge(sleeve, SLEEVE, 1), SLEEVE),
    'hand': (clean_edge(rgb, HAND), HAND),
    'grip': (clean_edge(rgb, GRIP), GRIP),
    'marksLeft': (rgb, marks_l),
    'marksRight': (rgb, marks_r),
}
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
art, sheet = {}, []
for name, (c, a) in layers.items():
    ys, xs = np.nonzero(a > .02)
    x0, y0, x1, y1 = xs.min() - 2, ys.min() - 2, xs.max() + 3, ys.max() + 3
    im = Image.fromarray(np.clip(np.dstack([c, a * 255])[y0:y1, x0:x1] + .5, 0, 255).astype(np.uint8))
    buf = io.BytesIO(); im.save(buf, 'WEBP', quality=92, alpha_quality=100, method=6)
    open(os.path.join(here, 'layers', name + '.webp'), 'wb').write(buf.getvalue())
    art[name] = [int(x0), int(y0), int(x1 - x0), int(y1 - y0), 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()]
    sheet.append(im)
    print(name, art[name][:4], len(buf.getvalue()))
page = os.path.join(here, 'index.html')
if os.path.exists(page):
    html = open(page, encoding='utf-8').read()
    rows = ',\n'.join('    %s: %s' % (k, json.dumps(v)) for k, v in art.items())
    html, n = re.subn(r'(/\* ART-START \*/).*?(/\* ART-END \*/)', lambda m: m[1] + '\n' + rows + '\n    ' + m[2], html, flags=re.S)
    assert n == 1, 'ART markers not found'
    open(page, 'w', encoding='utf-8').write(html)
if len(sys.argv) > 2:
    s = Image.new('RGBA', (1300, 720), (215, 235, 215, 255))
    for im, p in zip(sheet, [(0, 0), (0, 300), (520, 300), (680, 300), (820, 300), (1030, 300), (520, 520), (700, 520), (900, 520)]):
        s.alpha_composite(im, p)
    s.convert('RGB').save(sys.argv[2])
