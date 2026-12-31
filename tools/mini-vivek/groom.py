"""
Skin, brows, beard and hair. Colours are linear RGB. Distances on the face are
measured in eye-spacings from the eye line, because that is how the photo was read.
"""
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree

from human import INDEX, smooth
from tailor import normals

rng = np.random.default_rng(11)
SKIN = np.array([0.500, 0.262, 0.160])
HAIR = np.array([0.030, 0.0165, 0.0105])
B = lambda p: Vector((p[0], -p[2], p[1]))
F = lambda q: np.array([q.x, q.z, -q.y])


def noise(p, scale, seed=0):
    """Cheap smooth noise in -1..1: a few crossed sines."""
    r = np.random.default_rng(100 + seed)
    out = 0
    for _ in range(7):
        k = r.normal(size=3)
        k *= scale * r.uniform(0.6, 1.5) / np.linalg.norm(k)
        out = out + np.sin(p @ k + r.uniform(0, 6.28))
    return out / 4.2


class Face:
    """Face coordinates: u across, v up, both in eye-spacings; phi is the bearing round the head."""

    def __init__(self, h):
        self.d = 2 * h.eye[0]
        self.up = h.eye[1]
        self.c = np.array([0, h.eye[1] + 0.55 * self.d, h.eye[2] - 1.45 * self.d])

    def uv(self, p):
        return p[..., 0] / self.d, (p[..., 1] - self.up) / self.d

    def phi(self, p):
        return np.degrees(np.arctan2(p[..., 0], p[..., 2] - self.c[2]))

    def hairline(self, p):
        """Above 0 is scalp."""
        a = np.abs(self.phi(p))
        _, v = self.uv(p)
        line = np.interp(a, [0, 30, 44, 56, 66, 78, 90, 100, 112, 128, 150, 180], [1.10, 1.08, 0.98, 0.72, 0.34, -0.30, -0.28, 0.42, 0.30, -0.55, -1.15, -1.30])
        return v - line

    def beard(self, p):
        """0..1, thickest along the jaw and chin; cheeks and lips stay clear."""
        u, v = self.uv(p)
        a = np.abs(self.phi(p))
        x = np.abs(u)
        top = np.interp(x, [0, 0.30, 0.45, 0.62, 0.85, 1.05, 1.3], [-1.50, -1.46, -1.40, -1.26, -1.02, -0.62, -0.25])
        jaw = smooth(0.12, -0.26, v - top) * smooth(-2.60, -2.12, v)
        jaw *= np.where(a > 62, smooth(98, 78, a), 1)
        tache = smooth(0.62, 0.50, x) * smooth(-0.80, -0.87, v) * smooth(-1.09 - 0.16 * smooth(0.36, 0.50, x), -1.00 - 0.10 * smooth(0.36, 0.50, x), v) * smooth(0.01, 0.10, x)
        soul = smooth(0.17, 0.08, x) * smooth(-1.26, -1.31, v) * smooth(-1.52, -1.44, v) * 0.7
        side = smooth(0.0, 0.2, -0.05 - v) * smooth(60, 68, a) * smooth(86, 78, a) * smooth(-0.9, -0.6, v)
        front = p[..., 2] > self.c[2] - 0.15 * self.d
        return np.clip(np.maximum.reduce([jaw, tache * 0.8, soul, side * 0.9]), 0, 1) * front

    def brow(self, p):
        u, v = self.uv(p)
        x = np.abs(u)
        mid = np.interp(x, [0.18, 0.35, 0.62, 0.80, 1.00], [0.285, 0.335, 0.375, 0.350, 0.235])
        half = np.interp(x, [0.18, 0.30, 0.55, 0.80, 1.00], [0.050, 0.078, 0.072, 0.050, 0.015])
        return smooth(1.0, 0.55, np.abs(v - mid) / half) * smooth(0.15, 0.24, x) * smooth(1.04, 0.92, x) * (p[..., 2] > self.c[2])

    def lips(self, p):
        u, v = self.uv(p)
        x = np.abs(u) / 0.42
        ok = np.clip(1 - x, 0, 1)
        hi = -1.10 + 0.105 * ok ** 0.55 - 0.018 * np.exp(-((np.abs(u) / 0.05) ** 2))
        lo = -1.10 - 0.165 * ok ** 0.6
        return smooth(-0.015, 0.02, hi - v) * smooth(-0.015, 0.025, v - lo) * (x < 1) * (p[..., 2] > self.c[2])


def paint(h, face, p, n):
    """Skin colour anywhere on the body, before any hair is drawn."""
    u, v = face.uv(p)
    head = smooth(-3.0, -2.2, v) * (p[..., 2] > face.c[2] - 2 * face.d)
    c = np.broadcast_to(SKIN, p.shape).copy()
    c *= (1 + 0.045 * noise(p, 60) + 0.05 * noise(p, 260, 1) + 0.03 * noise(p, 900, 2))[..., None]
    c *= 0.94
    red = np.exp(-(((np.abs(u) - 0.62) / 0.32) ** 2 + ((v + 0.62) / 0.34) ** 2)) * 0.34 + np.exp(-((u / 0.24) ** 2 + ((v + 0.55) / 0.22) ** 2)) * 0.30
    ear = smooth(1.28, 1.42, np.abs(u)) * smooth(-0.95, -0.6, v) * smooth(0.6, 0.3, v)
    c = c * (1 - head * (red + ear * 0.3))[..., None] + np.array([0.50, 0.155, 0.095]) * (head * (red + ear * 0.3))[..., None]
    shade = np.exp(-(((np.abs(u) - 0.5) / 0.32) ** 2 + ((v + 0.20) / 0.10) ** 2)) * 0.10  # under the eyes
    shade = shade + np.exp(-(((np.abs(u) - 0.5) / 0.36) ** 2 + ((v - 0.15) / 0.05) ** 2)) * 0.22  # lid crease
    c *= (1 - head * shade)[..., None]
    lip = face.lips(p) * head * 0.85
    c = c * (1 - lip)[..., None] + np.array([0.385, 0.128, 0.098]) * lip[..., None]
    line = np.exp(-(((v + 1.10) / 0.022) ** 2)) * smooth(0.46, 0.38, np.abs(u)) * head
    c *= (1 - 0.62 * line)[..., None]
    stub = face.beard(p) * head
    c = c * (1 - 0.62 * stub)[..., None] + np.array([0.075, 0.042, 0.030]) * (0.62 * stub)[..., None]
    br = face.brow(p) * head
    c = c * (1 - 0.70 * br)[..., None] + HAIR * 1.3 * (0.70 * br)[..., None]
    hl = smooth(0.06, 0.26, face.hairline(p) + 0.05 * noise(p, 420, 5)) * head
    c = c * (1 - 0.94 * hl)[..., None] + HAIR * (0.94 * hl)[..., None]
    return np.clip(c, 0, 1)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)


def texture(h, face, tris, uv, v, n, size, path, hairs):
    """Rasterise the head's UVs to positions, paint, then draw every hair as a stroke."""
    pos = np.zeros((size, size, 3))
    nor = np.zeros((size, size, 3))
    hit = np.zeros((size, size), bool)
    for t in tris:
        a = uv[t] * [size, size]
        lo = np.maximum(np.floor(a.min(0) - 1.5).astype(int), 0)
        hi = np.minimum(np.ceil(a.max(0) + 1.5).astype(int), size - 1)
        xs, ys = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        q = np.stack([xs + 0.5, ys + 0.5], -1)
        e0, e1, e2 = a[1] - a[0], a[2] - a[0], q - a[0]
        det = e0[0] * e1[1] - e0[1] * e1[0]
        if abs(det) < 1e-12:
            continue
        s = (e2[..., 0] * e1[1] - e2[..., 1] * e1[0]) / det
        r = (e0[0] * e2[..., 1] - e0[1] * e2[..., 0]) / det
        eps = 1.2 / max(np.sqrt(abs(det)), 1)
        ok = (s >= -eps) & (r >= -eps) & (s + r <= 1 + eps)
        core = (s >= 0) & (r >= 0) & (s + r <= 1)
        yy, xx = ys[ok], xs[ok]
        take = core[ok] | ~hit[yy, xx]
        yy, xx, s, r = yy[take], xx[take], np.clip(s[ok][take], 0, 1)[:, None], np.clip(r[ok][take], 0, 1)[:, None]
        pos[yy, xx] = v[t[0]] * (1 - s - r) + v[t[1]] * s + v[t[2]] * r
        nor[yy, xx] = n[t[0]] * (1 - s - r) + n[t[1]] * s + n[t[2]] * r
        hit[yy, xx] = True
    col = np.broadcast_to(SKIN, pos.shape).copy()
    col[hit] = paint(h, face, pos[hit], nor[hit])
    im = Image.fromarray((srgb(col) * 255).astype(np.uint8))
    big = im.resize((size * 2, size * 2), Image.LANCZOS)
    yy, xx = np.nonzero(hit)
    tree = cKDTree(pos[hit])
    draw = ImageDraw.Draw(big, "RGBA")
    for path3, col3, alpha, wide in hairs:
        d, i = tree.query(path3)
        q = np.stack([xx[i], yy[i]], -1) * 2 + 1
        if d.max() > 0.01 or np.abs(np.diff(q, axis=0)).max() > 40:
            continue
        draw.line([tuple(k) for k in q], fill=(*(int(c * 255) for c in srgb(col3)), int(alpha * 255)), width=wide)
    big = big.resize((size, size), Image.LANCZOS)
    # bleed past the seams so mipmaps stay clean
    out, m = np.asarray(big).astype(float), hit.astype(float)
    acc = np.stack([gaussian_filter(out[..., k] * m, 6) for k in range(3)], -1)
    wgt = gaussian_filter(m, 6)[..., None]
    out = np.where(hit[..., None], out, np.where(wgt > 1e-3, acc / np.maximum(wgt, 1e-3), srgb(SKIN) * 255))
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(path, quality=88)


def sample(v, tris, n, mask, count):
    """Random points on a surface, denser where the mask is higher."""
    a, b, c = v[tris[:, 0]], v[tris[:, 1]], v[tris[:, 2]]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1) * mask((a + b + c) / 3)
    i = rng.choice(len(tris), count * 3, p=area / area.sum())
    r1, r2 = np.sqrt(rng.random(len(i)))[:, None], rng.random(len(i))[:, None]
    p = a[i] * (1 - r1) + b[i] * r1 * (1 - r2) + c[i] * r1 * r2
    nn = n[tris[i, 0]] * (1 - r1) + n[tris[i, 1]] * r1 * (1 - r2) + n[tris[i, 2]] * r1 * r2
    ok = rng.random(len(i)) < mask(p)
    return p[ok][:count], (nn / np.linalg.norm(nn, axis=1, keepdims=True))[ok][:count]


def ribbons(paths, wide, tint, bulge, out_from):
    """Flat tapering strips, lit as if they were round and part of one mass."""
    V, N, C, T = [], [], [], []
    for path, w, col in zip(paths, wide, tint):
        k = len(path)
        t = np.gradient(path, axis=0)
        t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
        o = path - out_from(path)
        o -= t * (o * t).sum(1, keepdims=True)
        o /= np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-9)
        tw = rng.normal(0, 0.35)
        side = np.cross(t, o) * np.cos(tw) + o * np.sin(tw)
        s = np.linspace(0, 1, k)
        ww = w * np.minimum(1, (0.55 + s * 3)) * np.sqrt(np.clip(1 - s ** 2.6, 0.02, 1))
        base = len(V) and sum(len(a) for a in V)
        V.append(np.stack([path - side * ww[:, None] / 2, path + side * ww[:, None] / 2], 1).reshape(-1, 3))
        nn = np.stack([o - side * bulge, o + side * bulge], 1).reshape(-1, 3)
        N.append(nn / np.linalg.norm(nn, axis=1, keepdims=True))
        shade = (0.62 + 0.38 * smooth(0, 0.35, s)) * (1 + 0.35 * smooth(0.5, 1, s))
        C.append(np.repeat(col[None] * shade[:, None], 2, 0))
        i = np.arange(k - 1) * 2 + base
        T.append(np.concatenate([np.stack([i, i + 1, i + 2], -1), np.stack([i + 1, i + 3, i + 2], -1)]))
    return np.concatenate(V), np.concatenate(N), np.concatenate(C), np.concatenate(T)


def comb(h, face, v, tris, n, count=2900, clumps=230):
    """Side parting on his right, swept over the top to the left, tucked round the ears."""
    d, c = face.d, face.c
    bvh = BVHTree.FromPolygons([B(p) for p in v], [tuple(t) for t in tris])
    scalp = lambda p: smooth(-0.02, 0.07, face.hairline(p) + 0.03 * noise(p, 500, 5)) * (1 + 1.4 * smooth(0.45, 0.10, face.hairline(p)))/2.4
    roots, rn = sample(v, tris, n, scalp, count + clumps)
    part = lambda z: np.interp(z, [c[2] - 0.2 * d, c[2] + 1.6 * d], [-0.42 * d, -0.66 * d])

    def grow(p, nn, jitter):
        r = (p - c) / np.linalg.norm(p - c)
        left = p[0] > part(p[2])
        rear = smooth(0.15, -0.55, r[2])
        front = smooth(0.35, 0.85, r[2])
        if left:
            length = d * (1.35 + 1.55 * smooth(0.0, 0.8, r[1]) + 0.35 * front) * (1 - 0.35 * rear)
            lift = d * (0.10 + 0.26 * smooth(0.2, 0.9, r[1]) + 0.12 * front)
            stop = -0.42 * (1 - rear) - 1.42 * rear
        else:
            length = d * (1.25 + 0.5 * smooth(0.2, 0.9, r[1])) * (1 - 0.15 * rear)
            lift = d * (0.10 + 0.15 * smooth(0.2, 0.8, r[1]))
            stop = -0.16 * (1 - rear) - 1.42 * rear
        length *= 1 + jitter[0] * 0.10
        lift *= 0.74 * (1 + np.clip(jitter[1], -1.6, 1.2) * 0.26)
        steps = 10
        q, path = p.copy(), [p - nn * 0.002]
        ds = length / steps
        dirn = None
        for k in range(1, steps + 1):
            s = k / steps
            r = (q - c) / np.linalg.norm(q - c)
            sgn = 1 if left else -1
            t = np.array([r[1] * sgn, -r[0] * sgn, 0.0])
            t[2] = -(0.30 + 0.35 * abs(r[0])) if left else -(0.55 + 0.35 * abs(r[0]))
            down = np.array([r[0] * 0.10, -1.0, -0.12 if r[2] > -0.3 else 0.10])
            w = np.clip(rear * 0.85 + 0.55 * smooth(0.55, 1.0, abs(r[0])) * smooth(0.2, 0.7, s), 0, 1)
            t = t * (1 - w) + down * w
            t -= r * (t @ r)
            t /= np.linalg.norm(t)
            t[0] += np.clip(jitter[2], -1.5, 1.5) * 0.06
            t[2] += np.clip(jitter[3], -1.5, 1.5) * 0.07
            dirn = t if dirn is None else dirn * 0.55 + t * 0.45
            dirn /= np.linalg.norm(dirn)
            q = q + dirn * ds
            if (q[1] - face.up) / d < stop:
                break
            near = bvh.find_nearest(B(q))
            g, gn = F(near[0]), F(near[1])
            want = lift * smooth(0, 0.32, s) * (1 - 0.55 * smooth(0.55, 1, s)) + 0.0025
            off = (q - g) @ gn
            q = q + gn * (want - off) * (0.75 if off < want else 0.45)
            path.append(q.copy())
        if len(path) < 4:
            return None
        path = np.array(path)
        for _ in range(2):  # iron out the steps
            path[1:-1] = path[1:-1] * 0.5 + (path[:-2] + path[2:]) * 0.25
        return CubicSpline(np.linspace(0, 1, len(path)), path)(np.linspace(0, 1, 9))

    guides = [g for g in (grow(p, k, rng.normal(size=4)) for p, k in zip(roots[:clumps], rn[:clumps])) if g is not None]
    gr = np.array([g[0] for g in guides])
    tree = cKDTree(gr)
    paths, wide, tint = [], [], []
    s = np.linspace(0, 1, 9)[:, None]
    for p, k in zip(roots[clumps:], rn[clumps:]):
        a = grow(p, k, rng.normal(size=4) * 0.8)
        if a is None:
            continue
        _, near = tree.query(p, k=3)
        same = [i for i in near if (guides[i][0][0] > part(guides[i][0][2])) == (p[0] > part(p[2]))]
        if same:
            g = guides[same[0]]
            pull = 0.62 * s ** 1.15
            a = a * (1 - pull) + (g + (a[0] - g[0]) * (0.55 - 0.30 * s)) * pull
        a = a + rng.normal(0, 0.0007, 3) * s
        paths.append(a)
        wide.append(rng.uniform(0.0022, 0.0042))
        warm = rng.random() ** 2.2
        tint.append(HAIR * rng.uniform(0.75, 1.35) + np.array([0.050, 0.024, 0.012]) * warm)
    return ribbons(paths, wide, tint, 0.55, lambda q: np.broadcast_to(c, q.shape))


def whiskers(h, face, v, tris, n):
    """Short beard, moustache and brows, as geometry and as strokes for the texture."""
    d = face.d
    strokes, paths, wide, tint = [], [], [], []
    p, k = sample(v, tris, n, lambda q: face.beard(q) ** 1.2, 5200)
    for i, (a, nn) in enumerate(zip(p, k)):
        u, vv = face.uv(a)
        tache = vv > -1.25 and abs(u) < 0.62
        way = np.array([np.sign(u) * (1.0 if tache else 0.25), -1.0 if not tache else -0.52, 0.10]) + rng.normal(0, 0.28, 3)
        way -= nn * (way @ nn)
        way /= np.linalg.norm(way)
        L = d * (rng.uniform(0.12, 0.20) if tache else rng.uniform(0.09, 0.17) * (0.70 + 0.75 * smooth(-1.5, -2.0, vv)))
        s = np.linspace(0, 1, 4)[:, None]
        path = (a + way * L * s + nn * (0.0004 + L * (0.40 if not tache else 0.20) * np.sin(s * 1.9) * 0.62))[[0, 2, 3]]
        col = HAIR * rng.uniform(0.9, 1.7) + np.array([0.016, 0.008, 0.005]) * rng.random() ** 2
        strokes.append((a + way * L * s * 0.9, col, 0.42, 2))
        if i % 5 < 3:
            paths.append(path)
            wide.append(rng.uniform(0.0009, 0.0015))
            tint.append(col)
    p, k = sample(v, tris, n, face.brow, 900)
    for i, (a, nn) in enumerate(zip(p, k)):
        u, vv = face.uv(a)
        x = abs(u)
        way = np.array([np.sign(u) * (0.35 + 0.8 * smooth(0.2, 0.5, x)), 0.85 * smooth(0.62, 0.2, x) - 0.55 * smooth(0.6, 0.95, x) + rng.normal(0, 0.15), 0])
        way -= nn * (way @ nn)
        way /= np.linalg.norm(way)
        L = d * rng.uniform(0.09, 0.15)
        s = np.linspace(0, 1, 4)[:, None]
        col = HAIR * rng.uniform(0.7, 1.3)
        strokes.append((a + way * L * s, col, 0.75, 2))
        if i % 2:
            paths.append(a + way * L * s + nn * (0.0006 + L * 0.18 * np.sin(s * 2.4)))
            wide.append(rng.uniform(0.0011, 0.0018))
            tint.append(col)
    c = face.c
    return strokes, ribbons(paths, wide, tint, 0.3, lambda q: np.broadcast_to(c, q.shape))
