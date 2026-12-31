"""
Sculpts and rigs the mini Vivek figure, then writes a skinned GLB.

Everything is a signed distance field: soft volumes blended together, meshed
with marching cubes, decimated, coloured per vertex and bound to a skeleton.

    pip install numpy scipy scikit-image trimesh fast-simplification
    python tools/mini-vivek/build.py /tmp/vivek-raw.glb
    npx gltfpack -i /tmp/vivek-raw.glb -o public/models/vivek.glb -cc -kn -km -vp 14 -vn 10 -vc 8

Y is up, +Z is the way he faces, +X is his left. He stands about 1.95 units tall.
"""
import json
import struct
import sys

import numpy as np
import trimesh
from scipy.ndimage import map_coordinates
from skimage.measure import marching_cubes

F = np.float32
rng = np.random.default_rng(7)


# ---------------------------------------------------------------- sdf helpers
def length(v):
    return np.sqrt((v * v).sum(-1))


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def ellipsoid(p, c, r):
    q = p - np.array(c, F)
    r = np.array(r, F)
    k0 = length(q / r)
    k1 = length(q / (r * r))
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)


def capsule(p, a, b, ra, rb=None):
    """Tapered capsule: radius goes from ra at a to rb at b."""
    rb = ra if rb is None else rb
    a, b = np.array(a, F), np.array(b, F)
    ab = b - a
    t = np.clip(((p - a) @ ab) / max(float(ab @ ab), 1e-9), 0, 1)
    return length(p - a - t[..., None] * ab) - (ra + (rb - ra) * t)


def rbox(p, c, half, r):
    q = np.abs(p - np.array(c, F)) - (np.array(half, F) - r)
    return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r


def etorus(p, c, rx, rz, tube, tilt=0.0):
    """Horizontal elliptical ring. `tilt` lifts its back edge."""
    q = p - np.array(c, F)
    y = q[..., 1] + q[..., 2] * tilt
    k = np.sqrt((q[..., 0] / rx) ** 2 + (q[..., 2] / rz) ** 2)
    d = (k - 1.0) * min(rx, rz)
    return np.sqrt(d * d + y * y) - tube


def puck(p, c, axis, radius, half, r):
    """Rounded cylinder around an arbitrary axis."""
    q = p - np.array(c, F)
    ax = np.array(axis, F) / np.linalg.norm(axis)
    h = q @ ax
    rad = np.sqrt(np.maximum((q * q).sum(-1) - h * h, 0))
    dx, dy = rad - (radius - r), np.abs(h) - (half - r)
    return np.minimum(np.maximum(dx, dy), 0) + np.sqrt(np.maximum(dx, 0) ** 2 + np.maximum(dy, 0) ** 2) - r


def triangle(p, a, b, c, r):
    """A flat triangle with some body to it."""
    a, b, c = (np.array(v, F) for v in (a, b, c))
    n = np.cross(b - a, c - a)
    n = n / np.linalg.norm(n)
    inside = np.ones(p.shape[:-1], bool)
    edge = np.full(p.shape[:-1], 9.0, F)
    for u, v in ((a, b), (b, c), (c, a)):
        inside &= ((p - u) @ np.cross(n, v - u)) > 0
        edge = np.minimum(edge, capsule(p, u, v, 0.0))
    return np.where(inside, np.abs((p - a) @ n), edge) - r


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def mirror(p):
    q = p.copy()
    q[..., 0] = np.abs(q[..., 0])
    return q


# ------------------------------------------------------------------- skeleton
ARM = np.deg2rad(38)
SHO, ELB_L, WRI_L = np.array([0.178, 0.925, 0.0]), 0.195, 0.185
ADIR = np.array([np.sin(ARM), -np.cos(ARM), 0.0])
ELB = SHO + ADIR * ELB_L
WRI = ELB + ADIR * WRI_L
HIP, KNE, ANK = np.array([0.095, 0.47, 0.0]), np.array([0.108, 0.285, 0.012]), np.array([0.112, 0.095, 0.0])


HAND = 1.18  # slightly big hands read better at a small size


def hand_to_rest(v, side):
    """Hand space (hanging straight down, thumb forward) to the A-pose."""
    v = np.array(v, float) * HAND
    s, c = np.sin(ARM), np.cos(ARM)
    x, y = v[..., 0], v[..., 1]
    out = np.stack([x * c - y * s, x * s + y * c, v[..., 2]], -1) + WRI
    out[..., 0] *= side
    return out


# finger joints, in left-hand space: base, knuckle, tip
FINGERS = {
    "index": ([-0.004, -0.066, 0.036], [-0.007, -0.098, 0.039], [-0.011, -0.133, 0.040], 0.0132),
    "thumb": ([-0.010, -0.024, 0.038], [-0.022, -0.050, 0.064], [-0.028, -0.086, 0.079], 0.0152),
    "rest": ([-0.004, -0.068, -0.0125], [-0.007, -0.100, -0.0125], [-0.011, -0.134, -0.0125], 0.0128),
}

BONES = [("hips", None, [0, 0.50, 0]), ("spine", "hips", [0, 0.62, 0]), ("chest", "spine", [0, 0.80, 0]),
         ("neck", "chest", [0, 1.03, -0.01]), ("head", "neck", [0, 1.14, 0.0])]
for n, s in (("L", 1), ("R", -1)):
    m = np.array([s, 1, 1])
    BONES += [(f"upperArm{n}", "chest", SHO * m), (f"lowerArm{n}", f"upperArm{n}", ELB * m), (f"hand{n}", f"lowerArm{n}", WRI * m)]
    for f, (a, b, _, _) in FINGERS.items():
        BONES += [(f"{f}1{n}", f"hand{n}", hand_to_rest(a, s)), (f"{f}2{n}", f"{f}1{n}", hand_to_rest(b, s))]
    BONES += [(f"upperLeg{n}", "hips", HIP * m), (f"lowerLeg{n}", f"upperLeg{n}", KNE * m), (f"foot{n}", f"lowerLeg{n}", ANK * m)]
BI = {b[0]: i for i, b in enumerate(BONES)}


# --------------------------------------------------------------------- shapes
HC = np.array([0, 1.475, -0.005], F)  # skull centre
HR = np.array([0.326, 0.350, 0.330], F)


def sd_face(p):
    m = mirror(p)
    d = ellipsoid(p, HC, HR)
    d = smin(d, ellipsoid(p, [0, 1.338, 0.035], [0.236, 0.244, 0.264]), 0.12)
    return smin(d, ellipsoid(m, [0.142, 1.312, 0.160], [0.108, 0.100, 0.110]), 0.10)  # cheeks


def sd_head(p):
    m = mirror(p)
    d = sd_face(p)
    ear = ellipsoid(m, [0.330, 1.385, -0.012], [0.046, 0.086, 0.058])
    ear = smax(ear, -ellipsoid(m, [0.372, 1.392, 0.016], [0.028, 0.052, 0.034]), 0.02)
    d = smin(d, ear, 0.03)
    nose = smin(ellipsoid(p, [0, 1.350, 0.324], [0.029, 0.026, 0.034]), capsule(p, [0, 1.42, 0.306], [0, 1.36, 0.322], 0.016, 0.022), 0.03)
    d = smin(d, smin(nose, ellipsoid(m, [0.021, 1.343, 0.314], [0.017, 0.016, 0.022]), 0.012), 0.022)
    d = smin(d, capsule(p, [0, 0.98, -0.015], [0, 1.24, -0.01], 0.103), 0.05)
    return d


def beard_mask(p, soft=0.022):
    """1 where the beard grows: sideburns, along the jaw, round the chin. Cheeks and lips stay clear."""
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    a = np.rad2deg(np.arctan2(x, z + 0.02))
    top = np.interp(a, [0, 6, 12, 18, 26, 40, 55, 68, 78, 95], [1.226, 1.207, 1.196, 1.212, 1.206, 1.200, 1.214, 1.262, 1.440, 1.460])
    front = smooth(98, 86, a)
    burn = np.maximum(smooth(73, 79, a), smooth(1.30, 1.25, y))  # the sideburn is a narrow strip
    return smooth(soft, -soft, y - top) * front * burn * smooth(1.055, 1.085, y)


def sd_beard(p):
    m = mirror(p)
    a = np.arctan2(p[..., 0], p[..., 2] + 0.02)
    grain = 0.0030 * np.sin(a * 58 + 5 * np.sin(p[..., 1] * 34)) + 0.0018 * np.sin(a * 97 - p[..., 1] * 90)
    chin = smooth(1.24, 1.14, p[..., 1]) * smooth(1.2, 0.3, np.abs(a))
    thick = -0.024 + beard_mask(p, 0.020) * (0.0335 + 0.0125 * chin)
    d = sd_face(p) - thick + grain * smooth(-0.004, 0.012, thick)
    # moustache: parts under the nose, drops at the corners of the mouth
    q = m + np.stack([0 * a, 0.0022 * np.sin(m[..., 0] * 260), 0 * a], -1)
    mo = capsule(q, [0.010, 1.309, 0.333], [0.046, 1.301, 0.324], 0.0095, 0.0105)
    mo = smin(mo, capsule(q, [0.046, 1.301, 0.324], [0.080, 1.272, 0.302], 0.0105, 0.0060), 0.010)
    return smin(d, mo, 0.008)


def polar(theta, phi, lift=1.0):
    """Point over the skull. theta 0 is the forehead, 90 is his left ear; phi is down from the crown."""
    t, f = np.deg2rad(theta), np.deg2rad(phi)
    n = np.array([np.sin(t) * np.sin(f), np.cos(f), np.cos(t) * np.sin(f)])
    return HC + n * HR * lift


def direction(theta, phi):
    t, f = np.deg2rad(theta), np.deg2rad(phi)
    return np.array([np.sin(t) * np.sin(f), np.cos(f), np.cos(t) * np.sin(f)])


PART = [(-33, 60), (-37, 50), (-44, 41), (-56, 33), (-76, 27)]  # front to crown, on his right


def hair_locks():
    """A side part. Big tapered locks fan out of it: across to his left, and back over his right ear."""
    locks, strands = [], []

    def comb(a, b, c, r, lift, flick=0.0, root=0.55, tip=0.006, lines=(-0.55, 0.0, 0.55), full=0.42):
        """A lock from a to c by way of b, each (theta, phi). lift is how far its middle stands off the skull."""
        A, B, C = (direction(*k) for k in (a, b, c))
        n = 13
        pts, rad = [], []
        for i in range(n):
            t = i / (n - 1)
            d = (1 - t) ** 2 * A + 2 * t * (1 - t) * B + t * t * C
            d = d / np.linalg.norm(d)
            h = (1 - t) ** 2 * lift[0] + 2 * t * (1 - t) * lift[1] + t * t * lift[2]
            out = np.array([d[0], 0, d[2]])
            pts.append(HC + d * HR * h + out * flick * t ** 4)
            grow = root + (1 - root) * np.sin(min(t / full, 1) * np.pi / 2)
            fade = np.sqrt(max(1 - max((t - full) / (1 - full), 0) ** 2.0, 0))
            rad.append(max(r * grow * fade, tip))
        pts, rad = np.array(pts), np.array(rad)
        locks.append((pts, rad))
        # raised strands that follow the lock
        tan = np.gradient(pts, axis=0)
        nor = (pts - HC) / np.linalg.norm(pts - HC, axis=1, keepdims=True)
        side = np.cross(tan, nor)
        side /= np.linalg.norm(side, axis=1, keepdims=True)
        for k in lines:
            up = np.sqrt(1 - k * k) * 0.97
            strands.append((pts + side * (rad * k)[:, None] + nor * (rad * up)[:, None], np.clip(rad * 0.16, 0.003, 0.011)))

    # Across the forehead and down past the left temple. The first one is the quiff.
    comb((-30, 59), (28, 56), (77, 94), 0.050, (1.02, 1.13, 1.08), flick=0.03)
    comb((-31, 53), (26, 44), (88, 99), 0.066, (1.02, 1.24, 1.07), flick=0.05)
    comb((-37, 45), (30, 32), (101, 103), 0.070, (1.02, 1.25, 1.07), flick=0.04)
    comb((-46, 38), (42, 18), (117, 108), 0.070, (1.02, 1.21, 1.06), flick=0.03)
    comb((-60, 31), (80, 8), (134, 114), 0.070, (1.02, 1.16, 1.05), flick=0.02)
    comb((-82, 26), (165, 14), (152, 118), 0.070, (1.02, 1.12, 1.04), flick=0.02)
    # Back over the right ear.
    comb((-37, 60), (-56, 74), (-78, 97), 0.040, (1.00, 1.06, 1.05), flick=0.015)
    comb((-43, 51), (-72, 70), (-94, 100), 0.052, (1.00, 1.08, 1.05), flick=0.03)
    comb((-52, 42), (-88, 66), (-112, 107), 0.058, (1.00, 1.09, 1.05), flick=0.02)
    comb((-68, 34), (-108, 62), (-130, 114), 0.060, (1.00, 1.09, 1.04), flick=0.02)
    comb((-92, 28), (-132, 58), (-148, 118), 0.062, (1.00, 1.09, 1.04), flick=0.02)
    # Down the back in two layers.
    for k, th in enumerate((164, 180, 196, 211)):
        comb((th - 6, 14), (th - 2, 60), (th, 122 + (k % 2) * 6), 0.060, (1.02, 1.10, 1.03), flick=0.012)
    for k, th in enumerate((172, 189, 205)):
        comb((th - 8, 12), (th - 4, 50), (th, 104 + (k % 2) * 6), 0.050, (1.06, 1.17, 1.08), flick=0.02)
    return locks, strands


LOCKS, STRANDS = hair_locks()


def sd_hair(p):
    # Cap: the skull pushed outwards, open over the face so the forehead stays bare.
    cap = ellipsoid(p, HC + np.array([0, 0.018, -0.014], F), HR * np.array([1.05, 1.075, 1.06], F))
    face = ellipsoid(p, [-0.012, 1.36, 0.31], [0.340, 0.318, 0.36])
    cap = smax(cap, -face, 0.04)
    cap = smax(cap, 1.405 - p[..., 1] - 0.42 * np.maximum(-p[..., 2] - 0.02, 0), 0.04)
    d = cap
    for group, k in ((LOCKS, 0.014), (STRANDS, 0.012)):
        for pts, rad in group:
            lo, hi = pts.min(0) - rad.max() - 0.06, pts.max(0) + rad.max() + 0.06
            mask = np.all((p > lo) & (p < hi), -1)
            q = p[mask]
            if not len(q):
                continue
            e = np.full(len(q), 9.0, F)
            for i in range(len(pts) - 1):
                e = np.minimum(e, capsule(q, pts[i], pts[i + 1], rad[i], rad[i + 1]))
            d[mask] = smin(d[mask], e, k)
    # the parting itself: a narrow valley down to the scalp
    line = [HC + direction(*k) * HR for k in PART]
    for i in range(len(line) - 1):
        for h, r in ((1.03, 0.008), (1.09, 0.013), (1.15, 0.020), (1.22, 0.030), (1.30, 0.045)):
            a, b = HC + (line[i] - HC) * h, HC + (line[i + 1] - HC) * h
            d = smax(d, -capsule(p, a, b, r), 0.008)
    return d


def sleeve_t(p):
    return (mirror(p) - SHO.astype(F)) @ ADIR.astype(F)


def sd_body(p):
    d = ellipsoid(p, [0, 0.615, 0.004], [0.205, 0.215, 0.166])
    return smin(d, ellipsoid(p, [0, 0.845, -0.004], [0.204, 0.176, 0.152]), 0.10)


def sd_tee(p):
    d = sd_body(p)
    d = smax(d, 0.478 - p[..., 1], 0.02)
    # only the front ever shows, so pull the rest in where the shirt can cover it
    low = smooth(0.97, 0.90, p[..., 1])
    d = d + low * (0.05 * smooth(0.115, 0.16, np.abs(p[..., 0])) + 0.04 * smooth(0.04, -0.02, p[..., 2]))
    neck = etorus(p, [0, 1.000, 0.006], 0.122, 0.122, 0.0135, tilt=0.34)
    d = smin(d, neck, 0.012)
    d = d + 0.0028 * np.sin(p[..., 1] * 60 + p[..., 0] * 46) * smooth(0.72, 0.56, p[..., 1])
    return smax(d, -capsule(p, [0, 0.99, 0.02], [0, 1.25, -0.01], 0.104), 0.012)


def opening(y):
    """Half the gap between the two sides of the open shirt."""
    return np.interp(y, [0.44, 0.62, 0.80, 0.94, 1.00], [0.104, 0.086, 0.070, 0.066, 0.060])


CUFF = ELB_L + 0.070  # sleeves are turned up below the elbow


def sd_shirt(p):
    m = mirror(p)
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    t = sleeve_t(p)
    body = sd_body(p)
    loose = 0.022 + 0.020 * smooth(0.74, 0.46, y)
    gap = np.abs(x) - opening(y)
    front = smooth(-0.01, 0.03, z)
    placket = smooth(0.036, 0.030, gap) * front
    outer = body - loose - 0.0045 * placket
    # chest pocket, his left
    foot = 0.752 + 0.016 * np.clip(np.abs(x - 0.158) / 0.045, 0, 1)
    pocket = smooth(0.003, -0.003, np.abs(x - 0.158) - 0.045) * smooth(0.003, -0.003, y - 0.862) * smooth(-0.003, 0.003, y - foot) * front
    outer = outer - 0.0065 * pocket - 0.0025 * pocket * smooth(0.842, 0.846, y)
    # linen creases
    outer = outer + 0.0045 * np.sin(y * 52 + x * 30 + 2.4 * np.sin(z * 14 + x * 9)) * smooth(0.80, 0.60, y) * (1 - placket) * smooth(0.25, 0.05, np.abs(t))
    # hollow only behind the opening, so nothing can tear when an arm lifts
    hollow = np.maximum(np.maximum(body + 0.006, gap - 0.022), 0.02 - z)
    shell = smax(outer, -hollow, 0.006)
    tail = 0.440 + 0.034 * smooth(0.11, 0.22, np.abs(x))  # shirt tails
    shell = smax(shell, tail - y, 0.010)
    # sleeves
    crease = 0.0055 * np.sin(t * 88 + z * 26 + x * 14) * smooth(0.08, 0.16, t) * smooth(0.30, 0.22, t)
    s = capsule(m, SHO, ELB, 0.088, 0.076)
    s = smin(s, capsule(m, ELB, SHO + ADIR * CUFF, 0.076, 0.070), 0.03) + crease
    s = smax(s, t - CUFF, 0.01)
    d = smin(shell, s, 0.045)
    roll = puck(m, SHO + ADIR * (CUFF - 0.012), ADIR, 0.076, 0.024, 0.012)
    d = smin(d, roll, 0.006)
    # cut it open down the front
    d = np.where(z > -0.02, smax(d, -gap, 0.012), d)
    # collar: a band behind the neck and two points in front
    band = etorus(p, [0, 1.012, -0.004], 0.138, 0.130, 0.024, tilt=0.30)
    band = smax(band, 0.055 - np.where(z > 0, m[..., 0], 9.0), 0.012)
    leaf = triangle(m, [0.060, 1.012, 0.128], [0.148, 1.030, 0.030], [0.134, 0.884, 0.176], 0.0125)
    d = smin(d, smin(band, leaf, 0.020), 0.007)
    return smax(d, -capsule(p, [0, 0.985, 0.0], [0, 1.25, -0.01], 0.112), 0.010)


def button_spots():
    out = []
    zs = np.linspace(0.32, 0.05, 541)
    for y in (0.885, 0.775, 0.665, 0.555):
        x = -(opening(y) + 0.017)
        ray = np.stack([np.full_like(zs, x), np.full_like(zs, y), zs], -1).astype(F)
        out.append([x, y, zs[np.argmax(sd_shirt(ray) < 0)]])
    return out


BUTTONS = button_spots()


def sd_buttons(p):
    d = np.full(p.shape[:-1], 9.0, F)
    for x, y, z in BUTTONS:
        n = np.array([x * 0.9, 0.0, z])
        c = np.array([x, y, z + 0.002])
        b = puck(p, c, n, 0.0125, 0.0055, 0.004)
        d = np.minimum(d, b)
    return d


def sd_pants(p):
    m = mirror(p)
    d = ellipsoid(p, [0, 0.490, 0.0], [0.190, 0.098, 0.150])
    leg = smin(capsule(m, HIP, KNE, 0.092, 0.080), capsule(m, KNE, ANK + [0, 0.035, 0], 0.080, 0.080), 0.03)
    leg = leg + 0.0045 * np.sin(p[..., 1] * 95 + p[..., 2] * 24) * smooth(0.25, 0.17, p[..., 1])
    d = smin(d, leg, 0.035)
    a = np.arctan2(m[..., 0] - ANK[0], p[..., 2])
    cuff = etorus(m, [ANK[0], 0.108, ANK[2]], 0.050, 0.052, 0.022) + 0.0016 * np.cos(a * 26)
    return smin(d, cuff, 0.012)


def sd_socks(p):
    m = mirror(p)
    x = ANK[0]
    d = capsule(m, [x, 0.12, -0.002], [x, 0.075, 0.0], 0.052, 0.054)
    d = smin(d, capsule(m, [x, 0.070, 0.0], [x + 0.008, 0.062, 0.112], 0.053, 0.050), 0.03)
    return smax(d, 0.022 - p[..., 1], 0.012)


def sd_slides(p):
    m = mirror(p)
    x = ANK[0]
    # a foot-shaped sole
    w = 0.060 + 0.010 * np.sin(np.clip((p[..., 2] + 0.07) / 0.24, 0, 1) * np.pi * 0.9)
    q = np.stack([(m[..., 0] - x - 0.004 - 0.05 * np.maximum(p[..., 2], 0)) / w * 0.066, p[..., 1], p[..., 2]], -1)
    d = rbox(q, [0, 0.0165, 0.040], [0.066, 0.0165, 0.128], 0.016)
    shell = capsule(m, [x, 0.070, 0.0], [x + 0.008, 0.062, 0.112], 0.053, 0.050)
    strap = np.maximum(np.abs(shell - 0.009) - 0.009, np.abs(p[..., 2] - 0.068) - 0.038)
    strap = np.maximum(strap, 0.012 - p[..., 1])
    return smin(d, strap, 0.010)


def sd_phones(p):
    """Only for match time, so they are made to sit over the hair."""
    m = mirror(p)
    q = p - np.array([0, 1.455, -0.02], F)
    k = np.sqrt((q[..., 0] / 0.418) ** 2 + (q[..., 1] / 0.492) ** 2)
    ring = (k - 1.0) * 0.44
    band = np.sqrt(np.maximum(np.abs(q[..., 2]) - 0.020, 0) ** 2 + ring ** 2) - 0.0165
    band = np.maximum(band, 1.46 - p[..., 1])
    c, ax = np.array([0.428, 1.400, -0.012]), np.array([1.0, -0.06, 0.05])
    cup = puck(m, c, ax, 0.092, 0.030, 0.020)
    pad = puck(m, c - ax * 0.040, ax, 0.084, 0.026, 0.024)
    return np.minimum(band, smin(cup, pad, 0.006))


def hand_space(p):
    m = mirror(p) - WRI.astype(F)
    s, c = np.sin(ARM), np.cos(ARM)
    return np.stack([m[..., 0] * c + m[..., 1] * s, -m[..., 0] * s + m[..., 1] * c, m[..., 2]], -1) / HAND


def sd_hands(p):
    h = hand_space(p)
    d = capsule(h, [0, 0.110, 0], [0, -0.02, 0], 0.034, 0.028)
    palm = rbox(h, [-0.002, -0.044, 0.003], [0.023, 0.036, 0.049], 0.022)
    d = smin(d, palm, 0.022)
    for name, (a, b, c, r) in FINGERS.items():
        zs = [0.0125, -0.0125, -0.037] if name == "rest" else [a[2]]
        for i, z in enumerate(zs):
            dz = z - a[2]
            short = [-0.004, 0.002, 0.020][i] if name == "rest" else 0
            A, B, C = (np.array(v) + [0, 0, dz] for v in (a, b, c))
            C = C + [0, short, 0]
            f = np.minimum(capsule(h, A, B, r, r), capsule(h, B, C, r, r * 0.92))
            d = smin(d, f, 0.007 if name != "thumb" else 0.018)
    return d * HAND


# -------------------------------------------------------------------- colours
def srgb(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


SKIN, SKIN2 = srgb("#c98b62"), srgb("#b9644a")
HAIR, HAIR2 = srgb("#1c120e"), srgb("#3f281b")
BEARD = srgb("#251812")
LINEN, LINEN2 = srgb("#bda68d"), srgb("#957e67")
TEE, TEE2 = srgb("#a37352"), srgb("#8c6045")
PANT, PANT2 = srgb("#3d4358"), srgb("#2c3144")
WHITE = srgb("#fbf7f2")
BLACK = srgb("#1d1c22")
YELL = srgb("#ffc21a")


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[:, None]


def col_head(v):
    m = np.abs(v[:, 0])
    cheek = np.exp(-(((m - 0.185) / 0.066) ** 2 + ((v[:, 1] - 1.318) / 0.040) ** 2)) * (v[:, 2] > 0.1)
    ear = np.exp(-(((m - 0.375) / 0.03) ** 2 + ((v[:, 1] - 1.39) / 0.06) ** 2))
    nose = np.exp(-((v[:, 0] / 0.045) ** 2 + ((v[:, 1] - 1.35) / 0.035) ** 2)) * (v[:, 2] > 0.3)
    c = mix(np.tile(SKIN, (len(v), 1)), np.tile(SKIN2, (len(v), 1)), np.clip(cheek * 0.38 + ear * 0.45 + nose * 0.28, 0, 1))
    # stubble: the soft edge the beard fades into
    lip = np.exp(-((v[:, 0] / 0.085) ** 2 + ((v[:, 1] - 1.300) / 0.022) ** 2)) * (v[:, 2] > 0.2)
    corner = np.exp(-(((m - 0.088) / 0.022) ** 2 + ((v[:, 1] - 1.235) / 0.034) ** 2)) * (v[:, 2] > 0.2)
    stubble = np.clip(beard_mask(v, 0.046) * 0.9 + lip * 0.45 + corner * 0.35, 0, 0.82) * (m < 0.315)
    return mix(c, np.tile(BEARD, (len(v), 1)), stubble)


def col_hair(v):
    # brown where the light catches the crown of the sweep
    r = (v - HC) / HR
    lift = np.linalg.norm(r, axis=1)
    band = np.exp(-(((v[:, 1] - 1.775) / 0.070) ** 2)) * smooth(1.10, 1.24, lift)
    return mix(np.tile(HAIR, (len(v), 1)), np.tile(HAIR2, (len(v), 1)), band * 0.75)


def col_shirt(v):
    t = sleeve_t(v.astype(F))
    x, y, z = v[:, 0], v[:, 1], v[:, 2]
    gap = np.abs(x) - opening(y)
    seam = np.exp(-((gap - 0.034) / 0.0035) ** 2) * (z > 0.03) * (y < 0.96)
    foot = 0.752 + 0.016 * np.clip(np.abs(x - 0.158) / 0.045, 0, 1)
    box = np.maximum(np.maximum(np.abs(x - 0.158) - 0.045, y - 0.862), foot - y)
    pocket = np.exp(-(box / 0.0040) ** 2) * (z > 0.03)
    inner = smooth(0.004, -0.004, sd_body(v.astype(F)) - 0.006)
    cuff = np.exp(-((t - CUFF + 0.036) / 0.005) ** 2) * (np.abs(x) > 0.2)
    return mix(np.tile(LINEN, (len(v), 1)), np.tile(LINEN2, (len(v), 1)), np.clip(np.maximum.reduce([seam * 0.8, pocket, inner * 0.8, cuff]), 0, 1))


def col_tee(v):
    rib = smooth(0.968, 0.975, v[:, 1] + 0.34 * v[:, 2] - 0.03)
    return mix(np.tile(TEE, (len(v), 1)), np.tile(TEE2, (len(v), 1)), rib * 0.6)


def col_pants(v):
    return mix(np.tile(PANT, (len(v), 1)), np.tile(PANT2, (len(v), 1)), smooth(0.135, 0.128, v[:, 1]))


def col_socks(v):
    return np.tile(WHITE, (len(v), 1))


def col_slides(v):
    top = smooth(0.034, 0.040, v[:, 1])
    return mix(np.tile(BLACK, (len(v), 1)), np.tile(YELL, (len(v), 1)), top)


def flat(c):
    return lambda v: np.tile(c, (len(v), 1))


# -------------------------------------------------------------------- weights
def weights_of(v, pairs):
    w = np.zeros((len(v), len(BONES)))
    for bone, val in pairs:
        w[:, BI[bone]] += val
    return w


def rigid(bone):
    return lambda v: weights_of(v, [(bone, np.ones(len(v)))])


def w_head(v):
    n = smooth(1.16, 1.08, v[:, 1])
    return weights_of(v, [("head", 1 - n), ("neck", n)])


def w_torso(v, arms=True):
    q = v.astype(F)
    t = sleeve_t(q)
    m = mirror(q)
    # a point follows the arm only if the sleeve, not the body, is what it sits on
    body = sd_body(q) - 0.022
    arm = np.minimum(capsule(m, SHO, ELB, 0.088, 0.076), capsule(m, ELB, WRI, 0.076, 0.070))
    own = np.maximum(smooth(-0.030, 0.030, body - arm), smooth(0.13, 0.17, t) * (arm < body))
    a = smooth(-0.030, 0.085, t) * own if arms else np.zeros(len(v))
    low = smooth(ELB_L - 0.045, ELB_L + 0.045, t)
    ch, hp = smooth(0.66, 0.86, v[:, 1]), smooth(0.66, 0.52, v[:, 1])
    sp = np.clip(1 - ch - hp, 0, 1)
    out = [("hips", hp * (1 - a)), ("spine", sp * (1 - a)), ("chest", ch * (1 - a))]
    for n, side in (("L", v[:, 0] >= 0), ("R", v[:, 0] < 0)):
        out += [(f"upperArm{n}", a * (1 - low) * side), (f"lowerArm{n}", a * low * side)]
    return weights_of(v, out)


def w_legs(v):
    y = v[:, 1]
    leg = smooth(0.545, 0.425, y) * smooth(-0.01, 0.055, np.abs(v[:, 0]))
    leg = np.maximum(leg, smooth(0.40, 0.36, y))
    low = smooth(KNE[1] + 0.05, KNE[1] - 0.05, y)
    out = [("hips", 1 - leg)]
    for n, side in (("L", v[:, 0] >= 0), ("R", v[:, 0] < 0)):
        out += [(f"upperLeg{n}", leg * (1 - low) * side), (f"lowerLeg{n}", leg * low * side)]
    return weights_of(v, out)


def w_foot(v):
    return weights_of(v, [("footL", (v[:, 0] >= 0) * 1.0), ("footR", (v[:, 0] < 0) * 1.0)])


def w_hands(v):
    h = hand_space(v.astype(F))
    y, z = h[:, 1], h[:, 2]
    # the thumb owns everything forward of the palm's edge
    ta, tb = np.array(FINGERS["thumb"][0]), np.array(FINGERS["thumb"][1])
    d_thumb = np.minimum(capsule(h, *FINGERS["thumb"][:2], 0.0152), capsule(h, *FINGERS["thumb"][1:3], 0.0152))
    d_index = np.minimum(capsule(h, *FINGERS["index"][:2], 0.0132), capsule(h, *FINGERS["index"][1:3], 0.0132))
    td = (tb - ta) / np.linalg.norm(tb - ta)
    along = (h - ta) @ td
    is_t = smooth(0.012, -0.002, d_thumb) * smooth(-0.004, 0.016, along) * (d_thumb < d_index)
    t2 = smooth(0.026, 0.040, along)
    f = smooth(-0.058, -0.074, y) * (1 - is_t)
    f2 = smooth(-0.092, -0.106, y)
    idx = smooth(0.0225, 0.0285, z)
    fore = smooth(0.012, 0.030, y)
    parts = {"lowerArm": fore, "hand": (1 - is_t - f) * (1 - fore), "thumb1": is_t * (1 - t2), "thumb2": is_t * t2,
             "index1": f * idx * (1 - f2), "index2": f * idx * f2, "rest1": f * (1 - idx) * (1 - f2), "rest2": f * (1 - idx) * f2}
    out = []
    for n, side in (("L", v[:, 0] >= 0), ("R", v[:, 0] < 0)):
        out += [(k + n, val * side) for k, val in parts.items()]
    return weights_of(v, out)


# -------------------------------------------------------------------- meshing
def build(name, sdf, lo, hi, step, faces, color, weights, ao=0.55, extra=None):
    lo, hi = np.array(lo, float), np.array(hi, float)
    n = np.ceil((hi - lo) / step).astype(int) + 1
    axes = [lo[i] + np.arange(n[i]) * step for i in range(3)]
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1).astype(F)
    field = sdf(grid)
    v, f, _, _ = marching_cubes(field, 0.0)
    v = v * step + lo
    m = trimesh.Trimesh(v, f[:, ::-1], process=True)
    m = trimesh.Trimesh(*__import__("fast_simplification").simplify(m.vertices.astype(F), m.faces, target_count=faces), process=True)
    v, f = np.asarray(m.vertices), np.asarray(m.faces)

    g = np.stack(np.gradient(field, step), -1)
    idx = ((v - lo) / step).T
    nrm = np.stack([map_coordinates(g[..., i], idx, order=1, mode="nearest") for i in range(3)], -1)
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-6)
    face_n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if (face_n * nrm[f[:, 0]]).sum() < 0:
        f = f[:, ::-1]

    # ambient occlusion from the field itself, plus any part that sits on top
    occ = np.zeros(len(v))
    for i, h in enumerate((0.012, 0.028, 0.055, 0.095)):
        q = (v + nrm * h).astype(F)
        d = map_coordinates(field, ((q - lo) / step).T, order=1, mode="nearest")
        if extra is not None:
            d = np.minimum(d, extra(q))
        occ += np.clip(h - d, 0, None) / h * 0.62 ** i
    shade = np.clip(1 - ao * occ / 2.0, 0.32, 1)
    c = np.clip(color(v) * shade[:, None], 0, 1)
    w = np.clip(weights(v), 0, None)
    w /= w.sum(1, keepdims=True)
    print(f"{name:9s} {len(v):6d} verts {len(f):6d} tris")
    return dict(name=name, v=v, n=nrm, c=c, w=w, f=f)


# ------------------------------------------------------------------------ glb
def write_glb(path, parts):
    buf, views, acc = bytearray(), [], []

    def add(arr, ctype, kind, target=None, bounds=False, norm=False):
        while len(buf) % 4:
            buf.append(0)
        raw = arr.tobytes()
        views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(raw), **({"target": target} if target else {})})
        buf.extend(raw)
        a = {"bufferView": len(views) - 1, "componentType": ctype, "count": len(arr), "type": kind}
        if bounds:
            a["min"], a["max"] = arr.min(0).tolist(), arr.max(0).tolist()
        if norm:
            a["normalized"] = True
        acc.append(a)
        return len(acc) - 1

    nodes = []
    for name, parent, pos in BONES:
        base = np.array(BONES[BI[parent]][2], float) if parent else np.zeros(3)
        nodes.append({"name": name, "translation": (np.array(pos, float) - base).tolist()})
    for i, (_, parent, _) in enumerate(BONES):
        if parent:
            nodes[BI[parent]].setdefault("children", []).append(i)
    ibm = np.tile(np.eye(4, dtype=F), (len(BONES), 1, 1))
    for i, b in enumerate(BONES):
        ibm[i, 3, :3] = -np.array(b[2], F)  # column major
    skin = {"joints": list(range(len(BONES))), "skeleton": 0, "inverseBindMatrices": add(ibm.reshape(-1, 16), 5126, "MAT4")}
    meshes, mats, roots = [], [], [0]
    for p in parts:
        order = np.argsort(-p["w"], 1)[:, :4]
        w = np.take_along_axis(p["w"], order, 1)
        w /= w.sum(1, keepdims=True)
        attrs = {
            "POSITION": add(p["v"].astype(F), 5126, "VEC3", 34962, True),
            "NORMAL": add(p["n"].astype(F), 5126, "VEC3", 34962),
            "COLOR_0": add(p["c"].astype(F), 5126, "VEC3", 34962),
            "JOINTS_0": add(np.pad(order.astype(np.uint16), ((0, 0), (0, 0))), 5123, "VEC4", 34962),
            "WEIGHTS_0": add(w.astype(F), 5126, "VEC4", 34962),
        }
        ind = add(p["f"].reshape(-1).astype(np.uint32), 5125, "SCALAR", 34963)
        mats.append({"name": p["name"], "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 0.8}})
        meshes.append({"name": p["name"], "primitives": [{"attributes": attrs, "indices": ind, "material": len(mats) - 1}]})
        nodes.append({"name": "m_" + p["name"], "mesh": len(meshes) - 1, "skin": 0})
        roots.append(len(nodes) - 1)
    doc = {"asset": {"version": "2.0", "generator": "mini-vivek"}, "scene": 0, "scenes": [{"nodes": roots}], "nodes": nodes,
           "meshes": meshes, "materials": mats, "skins": [skin], "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(buf)}]}
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    buf += b"\0" * (-len(buf) % 4)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(buf)))
        fh.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        fh.write(struct.pack("<II", len(buf), 0x004E4942) + bytes(buf))


SPECS = {
    "head": (sd_head, [-.44, .94, -.40], [.44, 1.88, .40], .010, 7000, col_head, w_head, .50, sd_hair),
    "hair": (sd_hair, [-.52, 1.06, -.54], [.52, 2.08, .54], .0070, 24000, col_hair, rigid("head"), .60, None),
    "beard": (sd_beard, [-.40, 1.02, -.12], [.40, 1.50, .42], .0058, 9000, flat(BEARD), rigid("head"), .45, None),
    "shirt": (sd_shirt, [-.46, .41, -.27], [.46, 1.12, .27], .0060, 19000, col_shirt, w_torso, .55, None),
    "tee": (sd_tee, [-.26, .45, -.21], [.26, 1.07, .21], .0075, 3600, col_tee, lambda v: w_torso(v, False), .45, sd_shirt),
    "buttons": (sd_buttons, [-.16, .52, .06], [-.05, .92, .26], .0022, 1000, flat(WHITE), lambda v: w_torso(v, False), .3, None),
    "pants": (sd_pants, [-.24, .06, -.19], [.24, .62, .19], .0075, 6000, col_pants, w_legs, .55, None),
    "socks": (sd_socks, [-.20, .0, -.09], [.20, .20, .19], .0065, 2400, col_socks, w_foot, .45, None),
    "slides": (sd_slides, [-.22, -.01, -.12], [.22, .15, .20], .0050, 4200, col_slides, w_foot, .45, None),
    "phones": (sd_phones, [-.50, 1.27, -.15], [.50, 1.99, .13], .0062, 7000, flat(BLACK), rigid("head"), .40, None),
    "hands": (sd_hands, [.24, .36, -.10], [.60, .80, .14], .0038, 7000, flat(SKIN), w_hands, .50, sd_shirt),
}


def run(name):
    sdf, lo, hi, step, faces, col, w, ao, extra = SPECS[name]
    p = build(name, sdf, lo, hi, step, faces, col, w, ao, extra)
    if name == "hands":  # sculpted once, mirrored
        flipx = np.array([-1, 1, 1])
        v, n = p["v"] * flipx, p["n"] * flipx
        w2 = p["w"].copy()
        for b in BI:
            if b.endswith("L"):
                w2[:, BI[b[:-1] + "R"]], w2[:, BI[b]] = p["w"][:, BI[b]], 0
        k = len(p["v"])
        p.update(v=np.vstack([p["v"], v]), n=np.vstack([p["n"], n]), c=np.vstack([p["c"], p["c"]]), w=np.vstack([p["w"], w2]), f=np.vstack([p["f"], p["f"][:, ::-1] + k]))
    return p


if __name__ == "__main__":
    from multiprocessing import Pool
    with Pool(4) as pool:
        done = pool.map(run, SPECS, chunksize=1)
    write_glb(sys.argv[1], done)
    print("wrote", sys.argv[1])
