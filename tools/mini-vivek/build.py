"""
Builds the small Vivek: a real human base mesh shaped to his photo, clothes
draped with a cloth solver, groomed hair and beard, soft baked shading.

    git clone --depth 1 https://github.com/makehumancommunity/makehuman   # CC0 base mesh
    pip install bpy numpy scipy pillow
    MAKEHUMAN=./makehuman python tools/mini-vivek/build.py cloth denim    # once each for
    MAKEHUMAN=./makehuman python tools/mini-vivek/build.py cloth tee      # the three pieces;
    MAKEHUMAN=./makehuman python tools/mini-vivek/build.py cloth shirt    # run them together
    MAKEHUMAN=./makehuman python tools/mini-vivek/build.py figure
    npx gltfpack -i <work>/vivek-raw.glb -o public/models/vivek.glb -cc -kn -km -vp 14 -vn 10 -vc 8 -vtf

Writes public/models/vivek-face.jpg and src/components/mini/measure.json too.
"""
import json
import os
import pickle
import struct
import sys


import bpy  # first: it brings bmesh and mathutils with it
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import ConvexHull, cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import groom  # noqa: E402
import human  # noqa: E402
import tailor  # noqa: E402
from human import INDEX, ORDER, PARENT, SOLE, smooth  # noqa: E402
from tailor import make, normals, read, relax  # noqa: E402

ROOT = os.path.join(HERE, "../..")
WORK = os.environ.get("WORK", "/tmp/mini-vivek")
LINEN, TEE, DENIM = np.array([0.475, 0.400, 0.325]), np.array([0.400, 0.245, 0.155]), np.array([0.030, 0.042, 0.072])


def tri(faces):
    return np.array([t for q in faces for t in ((q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1))])


def edges_open(faces):
    seen = {}
    for q in faces:
        for i in range(len(q)):
            a, b = q[i], q[(i + 1) % len(q)]
            seen.setdefault((min(a, b), max(a, b)), []).append((a, b))
    return [e[0] for e in seen.values() if len(e) == 1]


def tree_of(v, faces):
    return BVHTree.FromPolygons([Vector(groom.B(p)) for p in v], [tuple(f) for f in faces])


def closest(tree, p):
    q, n, _, _ = tree.find_nearest(Vector(groom.B(p)))
    return groom.F(q), groom.F(n)


def tuck(inner, outer_v, outer_f, gap, reach=0.05):
    """Whatever is worn underneath stays underneath."""
    t = tree_of(outer_v, outer_f)
    v = inner.copy()
    for i, p in enumerate(v):
        q, n = closest(t, p)
        d = (p - q) @ n
        if -gap < d < reach and np.linalg.norm(p - q) < reach:
            v[i] = p - n * (d + gap)
    return v


def lining(v, faces, depth, pick):
    """Turn the open edges in, so cloth has a thickness where you can see it."""
    n = normals(v, faces)
    e = [(a, b) for a, b in edges_open(faces) if pick(v[a]) and pick(v[b])]
    ids = sorted({i for x in e for i in x})
    mp = {i: len(v) + k for k, i in enumerate(ids)}
    v2 = np.concatenate([v, v[ids] - n[ids] * depth])
    return v2, [list(f) for f in faces] + [[b, a, mp[a], mp[b]] for a, b in e]


def part(name, v, faces, color, w, uv=None, n=None, moods=None, ao=0.85):
    t = faces if isinstance(faces, np.ndarray) else tri(faces)
    return dict(name=name, v=np.asarray(v, float), t=t, n=normals(v, t) if n is None else n, c=np.broadcast_to(color, v.shape).copy(), w=w, uv=uv, moods=moods, ao=ao)


def merge(name, parts):
    out, base = dict(name=name, moods=None, uv=None, ao=parts[0]["ao"]), 0
    t = []
    for p in parts:
        t.append(p["t"] + base)
        base += len(p["v"])
    out.update({k: np.concatenate([p[k] for p in parts]) for k in ("v", "n", "c", "w")}, t=np.concatenate(t))
    return out


def stiff(bone, count):
    w = np.zeros((count, len(ORDER)))
    w[:, INDEX[bone]] = 1
    return w


def tube(path, r, sides=8, flat=1.0, up=(0, 1, 0)):
    path = np.asarray(path, float)
    t = np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    a = np.cross(t, np.array(up, float))
    a /= np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)
    b = np.cross(a, t)
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    v = (path[:, None] + (a[:, None] * np.cos(ang)[None, :, None] + b[:, None] * np.sin(ang)[None, :, None] * flat) * r).reshape(-1, 3)
    f = [[i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j] for i in range(len(path) - 1) for j in range(sides)]
    f += [list(range(sides))[::-1], [(len(path) - 1) * sides + j for j in range(sides)]]
    return outward(v, f, np.repeat(path, sides, 0))


def outward(v, f, inside):
    return (v, f) if (normals(v, f) * (v - inside)).sum() > 0 else (v, [q[::-1] for q in f])


def lathe(profile, centre, axis, sides=28):
    """Spin (radius, height) pairs round an axis."""
    axis = np.array(axis, float) / np.linalg.norm(axis)
    a = np.cross(axis, [0, 1, 0.01])
    a /= np.linalg.norm(a)
    b = np.cross(axis, a)
    ang = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    v = np.concatenate([np.array(centre) + axis * h + (a * np.cos(ang)[:, None] + b * np.sin(ang)[:, None]) * r for r, h in profile])
    f = [[i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j] for i in range(len(profile) - 1) for j in range(sides)]
    hs = [x for _, x in profile]
    return outward(v, f, np.tile(np.array(centre) + axis * (min(hs) + max(hs)) / 2, (len(v), 1)))


# ---------------------------------------------------------------------- clothes
def weave_uv(h, v):
    """Unrolled round the trunk, the arms and the legs. One unit is a hand's width of cloth."""
    ang = np.arctan2(v[:, 0], v[:, 2] - 0.0)
    uv = np.stack([ang * 0.16, v[:, 1]], -1)
    b = h.bones
    for s, x in (("L", 1), ("R", -1)):
        way = b[f"hand{s}"] - b[f"upperArm{s}"]
        way = way / np.linalg.norm(way)
        q = v - b[f"upperArm{s}"]
        k = q @ way
        side = np.cross(way, [0, 0, 1])
        on = (k > 0.03) & (v[:, 0] * x > 0.2)
        uv[on] = np.stack([np.arctan2(q[on] @ side, q[on][:, 2]) * 0.06, k[on]], -1)
        leg = (v[:, 1] < 0.86) & (v[:, 0] * x > 0)
        c = b[f"lowerLeg{s}"]
        uv[leg] = np.stack([np.arctan2(v[leg][:, 0] - c[0], v[leg][:, 2] - c[2]) * 0.08, v[leg][:, 1]], -1)
    return uv / 0.16


def thin(v, faces, ratio):
    o = make("thin", v, faces)
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = ratio
    out = read(o)
    bpy.data.objects.remove(o)
    return out[0], [list(q) for q in out[1]]


def creases(h, v, f, kind):
    """The finer folds the solver is too coarse to find: round the elbow, down the drape, behind the knee."""
    n, b = normals(v, f), h.bones
    amp = np.zeros(len(v))
    ridge = lambda x: 1 - np.abs(np.sin(x)) * 1.6
    if kind == "shirt":
        for s, x in (("L", 1), ("R", -1)):
            way = b[f"hand{s}"] - b[f"upperArm{s}"]
            t = (v - b[f"upperArm{s}"]) @ way / (way @ way)
            on = smooth(0.2, 0.24, v[:, 0] * x)
            amp += on * 0.0032 * ridge(t * 27 + v[:, 2] * 30 * x + 3.4 * groom.noise(v, 17, 3)) * smooth(0.10, 0.34, t) * (0.65 + 0.35 * groom.noise(v, 30, 4))
        ang = np.arctan2(v[:, 0], v[:, 2])
        trunk = smooth(0.24, 0.17, np.abs(v[:, 0]))
        amp += trunk * 0.0036 * ridge(ang * 6.5 + (1.4 - v[:, 1]) * 2.4 * np.sign(v[:, 0]) + 1.5 * groom.noise(v, 9, 5)) * smooth(1.52, 1.05, v[:, 1])
        amp += trunk * 0.0030 * ridge(v[:, 1] * 30 + np.abs(v[:, 0]) * 46 + 1.2 * groom.noise(v, 14, 6)) * np.exp(-(((v[:, 1] - 1.36) / 0.10) ** 2)) * smooth(0.08, 0.15, np.abs(v[:, 0]))
    elif kind == "tee":
        amp += 0.0022 * ridge(v[:, 1] * 16 + np.abs(v[:, 0]) * 30 + 1.6 * groom.noise(v, 12, 7)) * smooth(1.55, 1.3, v[:, 1])
    else:
        knee = np.exp(-(((v[:, 1] - 0.57) / 0.075) ** 2)) * (0.45 + 0.55 * smooth(0.02, -0.04, v[:, 2]))
        stack = smooth(0.30, 0.13, v[:, 1])
        hip = np.exp(-(((v[:, 1] - 0.93) / 0.06) ** 2)) * smooth(0.0, 0.08, v[:, 2])
        amp += 0.0040 * ridge(v[:, 1] * 62 + v[:, 0] * 18 + 1.8 * groom.noise(v, 20, 8)) * np.maximum.reduce([knee, stack, hip * 0.8])
    return v + n * amp[:, None]


def shirt_parts(h, v, f, w):
    b = h.bones
    v, f = np.asarray(v), [list(q) for q in f]
    parts = []
    # the front edges are doubled over, where the buttons and holes go
    e = edges_open(f)
    front = sorted({i for x in e for i in x if abs(v[i][0]) < 0.16 and v[i][2] > 0.02 and v[i][1] < 1.60 + SOLE and v[i][1] > 0.92})
    ft = cKDTree(v[front])
    d, _ = ft.query(v)
    n = normals(v, f)
    v = v + n * (0.0028 * smooth(0.0185, 0.0155, d))[:, None]
    v = creases(h, v, f, "shirt")
    v, f = thin(v, f, 0.36)
    front = sorted({i for x in edges_open(f) for i in x if abs(v[i][0]) < 0.16 and v[i][2] > 0.02 and v[i][1] < 1.60 + SOLE and v[i][1] > 0.92})
    # sleeve ends, rolled back once
    cuff = [(a, c) for a, c in edges_open(f) if abs(v[a][0]) > 0.3 and abs(v[c][0]) > 0.3]
    ids = sorted({i for x in cuff for i in x})
    prof = [(0.0055, 0.004), (0.0105, -0.003), (0.0120, -0.018), (0.0115, -0.034), (0.0020, -0.038)]
    cv, cf = [v[ids]], []
    mp = {i: k for k, i in enumerate(ids)}
    for o, a in prof:
        ring = []
        for i in ids:
            s = "L" if v[i][0] > 0 else "R"
            way = b[f"hand{s}"] - b[f"upperArm{s}"]
            way = way / np.linalg.norm(way)
            q = v[i] - b[f"upperArm{s}"]
            out = q - way * (q @ way)
            out /= np.linalg.norm(out)
            wob = 1 + 0.25 * np.sin(np.arctan2(out[2], out @ np.cross(way, [0, 0, 1])) * 3 + (1.0 if s == "L" else 2.2))
            ring.append(v[i] + out * o * wob + way * a * wob)
        cv.append(np.array(ring))
    m = len(ids)
    for k in range(len(prof)):
        cf += [[k * m + mp[a], k * m + mp[c], (k + 1) * m + mp[c], (k + 1) * m + mp[a]] for a, c in cuff]
    cv = np.concatenate(cv)
    parts.append(part("shirt", cv, cf, LINEN * 1.02, tailor.bind(h, cv)))
    v, f = lining(v, f, 0.006, lambda p: abs(p[0]) < 0.3)
    parts.append(part("shirt", v, f, LINEN, tailor.bind(h, v, blur=4, faces=f)))
    body = tree_of(v, f)

    # collar: a stand round the neck, folded over into two points
    c = np.array([0, 0, h.bones["neck"][2] - 0.012])
    skin = tree_of(h.v, [h.faces[i] for i in h.groups["body"]])
    ring = np.array([p for p in v if p[1] > 1.54 + SOLE and abs(p[0]) < 0.14 and np.hypot(p[0], p[2] - c[2]) < 0.16])
    ang = np.arctan2(ring[:, 0], ring[:, 2] - c[2])
    # the highest cloth at each bearing is the neckline
    bins = np.linspace(-np.pi, np.pi, 61)
    line = []
    for lo, hi in zip(bins[:-1], bins[1:]):
        k = (ang >= lo) & (ang < hi)
        if k.any():
            i = np.nonzero(k)[0][np.argmax(ring[k][:, 1])]
            line.append([ang[i], *ring[i]])
    line = np.array(line)
    line = line[np.abs(line[:, 0]) > 0.35]
    line[:, 0] = np.where(line[:, 0] > 0, line[:, 0] - np.pi, line[:, 0] + np.pi)  # 0 at the back
    line = line[np.argsort(line[:, 0])]
    lim = np.pi - min(-line[0, 0], line[-1, 0])  # where the opening starts
    neck = lambda q: np.array([np.interp(q, line[:, 0], line[:, k]) for k in (1, 2, 3)])
    us = np.linspace(-1, 1, 71) * (np.pi - lim)
    rows = []
    profile = [(0.0, 0.0), (0.018, 0.000), (0.032, 0.003), (0.0365, 0.0075), (0.033, 0.0125)]
    for q in us:
        a = np.pi + q  # 0 is the back of the neck
        dirn = np.array([np.sin(a), 0, np.cos(a)])
        base = (neck(q - 0.09) + neck(q) * 2 + neck(q + 0.09)) / 4
        fr = smooth(np.pi * 0.42, np.pi - lim, abs(q))
        tall = 1 - 0.30 * fr
        base = base - np.array([0, 0.006, 0])
        # the stand leans in to meet the neck
        mid = np.array([0, base[1] + 0.03, c[2]])
        hit = skin.ray_cast(groom.B(mid), groom.B(dirn))
        room = max(0.0, np.hypot(base[0], base[2] - c[2]) - (0.075 if hit[0] is None else np.hypot(groom.F(hit[0])[0], groom.F(hit[0])[2] - c[2])) - 0.012)
        row = [base + np.array([0, y * tall + room * 0.35 * k, 0]) + dirn * (o - room * 0.72 * k) for (y, o), k in zip(profile, (0, 0.5, 0.95, 1.0, 0.92))]
        L = 0.046 + 0.046 * fr ** 2.2 + room * 0.75
        out = dirn * (0.62 - 0.10 * fr) + np.array([0, -0.80, 0]) + np.array([np.sin(a), 0, 0]) * 0.75 * fr ** 2
        out /= np.linalg.norm(out)
        for k in range(1, 6):
            p = row[4] + out * L * k / 5
            s, sn = closest(body, p)
            gap = (p - s) @ sn
            if gap < 0.0085:
                p = p + sn * (0.0085 - gap)
            row.append(p)
        rows.append(row)
    g = np.array(rows)
    for _ in range(4):  # press the fall flat
        g[1:-1, 5:] = g[1:-1, 5:] * 0.5 + (g[:-2, 5:] + g[2:, 5:]) * 0.25
    for row in g:
        for k in range(5, 10):
            s, sn = closest(body, row[k])
            gap = (row[k] - s) @ sn
            if -0.012 < gap < 0.007:
                row[k] += sn * (0.007 - gap)
    a, m = g.shape[:2]
    cv = g.reshape(-1, 3)
    cf = [[i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j] for i in range(a - 1) for j in range(m - 1)]
    chk = normals(cv, cf)
    mid = cv - np.array([0, 0, c[2]])
    if (chk[a // 2 * m + 1:a // 2 * m + 3] * mid[a // 2 * m + 1:a // 2 * m + 3])[:, [0, 2]].sum() > 0:
        cf = [q[::-1] for q in cf]
    cv, cf = lining(cv, cf, -0.0022, lambda p: True)
    parts.append(part("shirt", cv, cf, LINEN * 1.04, tailor.bind(h, cv)))

    # chest pocket on his left
    xs, ys = np.linspace(-1, 1, 13), np.linspace(-1, 1, 13)
    pk = np.zeros((13, 13, 3))
    for i, x in enumerate(xs):
        for j, y in enumerate(ys):
            low = 0.020 * (1 - abs(x)) if y < 0 else 0
            X, Y = 0.108 + x * 0.041, 1.415 + SOLE + y * 0.050 - low * (-y)
            hit = body.ray_cast(Vector((X, -0.6, Y)), Vector((0, 1, 0)))
            edge = max(abs(x), abs(y)) > 0.99
            pk[i, j] = groom.F(hit[0]) + groom.F(hit[1]) * (0.0002 if edge else 0.0034)
    pv = pk.reshape(-1, 3)
    pf = [[i * 13 + j, (i + 1) * 13 + j, (i + 1) * 13 + j + 1, i * 13 + j + 1] for i in range(12) for j in range(12)]
    parts.append(part("shirt", pv, pf, LINEN * 0.985, tailor.bind(h, pv)))
    shirt = merge("shirt", parts)
    shirt["uv"] = weave_uv(h, shirt["v"])

    buttons = []
    for y in np.linspace(1.50, 1.02, 5) + SOLE:
        line = np.array([v[i] for i in front if v[i][0] < 0])
        p = line[np.argmin(np.abs(line[:, 1] - y))] - np.array([0.0085, 0, 0])
        hit = body.ray_cast(Vector((p[0], -0.6, p[1])), Vector((0, 1, 0)))
        if hit[0] is None:
            continue
        q, nn = groom.F(hit[0]), groom.F(hit[1])
        bv, bf = lathe([(0.0001, 0.0022), (0.0034, 0.0022), (0.0046, 0.0032), (0.0058, 0.0030), (0.0062, 0.0014), (0.0058, 0)], q + nn * 0.0008, nn, 16)
        buttons.append(part("buttons", bv, bf, np.array([0.70, 0.62, 0.52]), tailor.bind(h, bv)))
    return shirt, merge("buttons", buttons)


# ------------------------------------------------------------------------ shoes
def shoes(h):
    out, socks = [], []
    for s, sx in (("L", 1), ("R", -1)):
        w = h.w[:, INDEX[f"foot{s}"]] + h.w[:, INDEX[f"lowerLeg{s}"]]
        ids = [i for i in h.body if w[i] > 0.5 and h.v[i][1] < 0.135 + SOLE]
        p = h.v[ids].copy()
        ankle = h.bones[f"foot{s}"]
        z0, z1 = p[:, 2].min(), p[:, 2].max()
        L = z1 - z0
        bm = bmesh.new()
        for a, b in ((0, 0.42), (0.25, 0.60), (0.42, 0.80), (0.60, 1.01)):
            q = p[(p[:, 2] >= z0 + a * L) & (p[:, 2] <= z0 + b * L)]
            hull = ConvexHull(q)
            vs = {i: bm.verts.new(groom.B(q[i])) for i in hull.vertices}
            for t, eq in zip(hull.simplices, hull.equations):
                a_, b_, c_ = (q[i] for i in t)
                t = t if np.cross(b_ - a_, c_ - a_) @ eq[:3] > 0 else t[::-1]
                bm.faces.new([vs[i] for i in t])
        me = bpy.data.meshes.new("shoe")
        bm.to_mesh(me)
        o = bpy.data.objects.new("shoe", me)
        bpy.context.scene.collection.objects.link(o)
        r = o.modifiers.new("r", "REMESH")
        r.mode, r.voxel_size = "VOXEL", 0.0055
        m = o.modifiers.new("s", "SMOOTH")
        m.factor, m.iterations = 0.6, 10
        v, f = read(o)
        bpy.data.objects.remove(o)
        n = normals(v, f)
        v = v + n * 0.010
        v[:, 1] = np.maximum(v[:, 1], SOLE * 0.8)
        rim = 0.108 + SOLE - 0.020 * smooth(z0 + 0.02, z0 + 0.30 * L, v[:, 2]) + 0.030 * smooth(z0 + 0.30 * L, z0 + 0.42 * L, v[:, 2])
        o = make("cut", v, f)
        keep = v[:, 1] < rim
        f = [q for q in f if all(keep[i] for i in q)]
        ids2 = sorted({i for q in f for i in q})
        mp = {i: k for k, i in enumerate(ids2)}
        v, f = v[ids2], [[mp[i] for i in q] for q in f]
        bpy.data.objects.remove(o)
        v = relax(v, f, 2)
        v, f = lining(v, f, 0.007, lambda q: q[1] > 0.06)
        t = (v[:, 2] - z0) / L
        leather = np.array([0.72, 0.70, 0.67])
        v, f = thin(v, f, 0.42)
        t = (v[:, 2] - z0) / L
        c = np.tile(leather, (len(v), 1))
        heel = smooth(0.12, 0.08, t) * smooth(0.055 + SOLE, 0.062 + SOLE, v[:, 1])
        c = c * (1 - heel)[:, None] + np.array([0.16, 0.012, 0.016]) * heel[:, None]
        toe = np.exp(-(((t - 0.74) / 0.012) ** 2)) * 0.25
        c *= (1 - toe)[:, None]
        up = part("shoes", v, f, leather, stiff(f"foot{s}", len(v)))
        up["c"] = c
        body = tree_of(v, f)
        foot = [up]
        # sole: the footprint, a little wider, with a soft edge
        q = v[v[:, 1] < 0.055 + SOLE][:, [0, 2]]
        hull = q[ConvexHull(q).vertices]
        cx = hull.mean(0)
        ang = np.linspace(0, 2 * np.pi, 56, endpoint=False)
        qa = np.arctan2(*(q - cx).T[::-1])
        qr = np.linalg.norm(q - cx, axis=1)
        near = lambda a: np.abs(np.angle(np.exp(1j * (qa - a)))) < 0.09
        r = np.array([qr[near(a)].max() for a in ang])
        for _ in range(3):
            r = np.roll(r, 1) * 0.25 + r * 0.5 + np.roll(r, -1) * 0.25
        ring = cx + np.stack([r * np.cos(ang), r * np.sin(ang)], -1)
        rows = [(0.0, -0.006), (0.0015, -0.001), (0.004, 0.0015), (0.028, 0.0030), (0.034, 0.0018), (0.0360, -0.004)]
        sv = np.concatenate([np.stack([*(ring + (ring - cx) / np.linalg.norm(ring - cx, axis=1, keepdims=True) * g).T, np.full(56, y)], -1)[:, [0, 2, 1]] for y, g in rows])
        sf = [[i * 56 + j, (i + 1) * 56 + j, (i + 1) * 56 + (j + 1) % 56, i * 56 + (j + 1) % 56] for i in range(5) for j in range(56)] + [list(range(56))]
        foot.append(part("shoes", sv, sf, np.array([0.80, 0.78, 0.74]), stiff(f"foot{s}", len(sv))))
        for k in range(5):
            tt = 0.44 + k * 0.058
            pts = []
            for x in np.linspace(-1, 1, 11):
                hit = body.ray_cast(Vector((ankle[0] + sx * 0.010 * (tt - 0.4) * 4 + x * 0.021, -(z0 + tt * L + 0.006 * (1 - x * x)), 0.4)), Vector((0, 0, -1)))
                if hit[0] is not None:
                    pts.append(groom.F(hit[0]) + groom.F(hit[1]) * (0.0022 if abs(x) < 0.95 else -0.001))
            if len(pts) > 4:
                lv, lf = tube(pts, 0.0032, 6, 0.7)
                foot.append(part("shoes", lv, lf, np.array([0.80, 0.78, 0.75]), stiff(f"foot{s}", len(lv))))
        out += foot
        # socks, for when the shoes come off
        fs = [h.faces[i] for i in h.groups["body"] if all((w[j] > 0.5) and h.v[j][1] < 0.19 + SOLE for j in h.faces[i])]
        ii = sorted({i for q in fs for i in q})
        mp = {i: k for k, i in enumerate(ii)}
        sv, sf = h.v[ii], [[mp[i] for i in q] for q in fs]
        sv = relax(sv, sf, 7)
        sv = sv + normals(sv, sf) * 0.006
        socks.append(part("socks", sv, sf, np.array([0.62, 0.60, 0.57]), tailor.bind(h, sv)))
    return merge("shoes", out), merge("socks", socks)


def headphones(h, face):
    d, up, z = face.d, face.up, face.c[2] + 0.02 * face.d
    black, pad, steel = np.array([0.022, 0.021, 0.024]), np.array([0.012, 0.011, 0.012]), np.array([0.42, 0.41, 0.42])
    parts = []
    hx, hy, y0 = 1.62 * d, 2.18 * d, up - 0.10 * d
    a = np.linspace(-0.06, np.pi + 0.06, 41)
    arc = np.stack([hx * np.cos(a), y0 + hy * np.sin(a), np.full(41, z)], -1)
    v, f = tube(arc, 0.017, 14, 0.34, up=(0, 0, 1))
    parts.append(part("phones", v, f, black, stiff("head", len(v))))
    inner = arc[7:-7] - (arc[7:-7] - [0, y0, z]) * 0.035
    v, f = tube(inner, 0.015, 12, 0.42, up=(0, 0, 1))
    parts.append(part("phones", v, f, pad, stiff("head", len(v))))
    for s in (1, -1):
        c, ax = np.array([s * 1.44 * d, up - 0.22 * d, z]), np.array([s, 0.05, 0])
        R = 0.66 * d
        for prof, col in (
            ([(R * 0.45, -0.004), (R * 0.80, -0.006), (R * 0.98, 0.001), (R, 0.007), (R * 0.93, 0.013)], pad),
            ([(R * 0.94, 0.011), (R * 1.0, 0.014), (R * 0.99, 0.024), (R * 0.86, 0.031), (R * 0.84, 0.032)], black),
            ([(R * 0.84, 0.0315), (R * 0.80, 0.0335), (R * 0.40, 0.0345), (0.0001, 0.0345)], steel),
        ):
            v, f = lathe(prof, c, ax, 32)
            parts.append(part("phones", v, f, col, stiff("head", len(v))))
    return merge("phones", parts)


# --------------------------------------------------------------------- assembly
def shade(parts, skip=("socks", "phones")):
    """Soft contact shading: Cycles ambient occlusion, baked into the vertex colours."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 96
    sc.cycles.use_denoising = False
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.light_settings.distance = 0.16
    sc.render.bake.target = "VERTEX_COLORS"
    objs = []
    for p in parts:
        if p["name"] in skip:
            continue
        o = make(p["name"], p["v"], [tuple(t) for t in p["t"].tolist()])
        o.data.normals_split_custom_set_from_vertices([groom.B(k) for k in p["n"]])
        a = o.data.color_attributes.new("ao", "FLOAT_COLOR", "POINT")
        o.data.color_attributes.active_color = a
        o.data.materials.append(bpy.data.materials.new("m"))
        objs.append((o, p))
    for o, p in objs:
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type="AO")
        buf = np.empty(len(o.data.vertices) * 4)
        o.data.color_attributes["ao"].data.foreach_get("color", buf)
        ao = np.clip(buf.reshape(-1, 4)[:, :1], 0, 1)
        ao = relax(ao, p["t"].tolist(), 1)
        k = p["ao"]
        p["c"] = p["c"] * (1 - k + k * ao ** 1.15)
    for o, _ in objs:
        bpy.data.objects.remove(o)


def write_glb(parts, h, path):
    blob, views, acc = bytearray(), [], []

    def add(a, comp, kind, target=None):
        a = np.ascontiguousarray(a)
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": a.nbytes, **({"target": target} if target else {})})
        blob.extend(a.tobytes())
        x = {"bufferView": len(views) - 1, "componentType": comp, "count": len(a), "type": kind}
        if kind == "VEC3":
            x.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        acc.append(x)
        return len(acc) - 1

    f32 = np.float32
    nodes = []
    for b in ORDER:
        base = h.bones[PARENT[b]] if PARENT[b] else np.zeros(3)
        nodes.append({"name": b, "translation": (h.bones[b] - base).astype(float).round(6).tolist()})
    for i, b in enumerate(ORDER):
        if PARENT[b]:
            nodes[INDEX[PARENT[b]]].setdefault("children", []).append(i)
    ibm = np.tile(np.eye(4, dtype=f32), (len(ORDER), 1, 1))
    for i, b in enumerate(ORDER):
        ibm[i, 3, :3] = -h.bones[b]
    skin = {"joints": list(range(len(ORDER))), "skeleton": 0, "inverseBindMatrices": add(ibm.reshape(-1, 16), 5126, "MAT4")}
    meshes, mats, roots = [], [], [0]
    for p in parts:
        w = p["w"]
        top = np.argsort(-w, 1)[:, :4]
        tw = np.take_along_axis(w, top, 1)
        tw /= tw.sum(1, keepdims=True)
        at = {
            "POSITION": add(p["v"].astype(f32), 5126, "VEC3", 34962), "NORMAL": add(p["n"].astype(f32), 5126, "VEC3", 34962),
            "COLOR_0": add(np.clip(np.concatenate([p["c"], np.ones((len(p["c"]), 1))], 1), 0, 1).astype(f32), 5126, "VEC4", 34962),
            "JOINTS_0": add(top.astype(np.uint16), 5123, "VEC4", 34962), "WEIGHTS_0": add(tw.astype(f32), 5126, "VEC4", 34962),
        }
        if p["uv"] is not None:
            at["TEXCOORD_0"] = add(p["uv"].astype(f32), 5126, "VEC2", 34962)
        prim = {"attributes": at, "indices": add(p["t"].astype(np.uint32).ravel(), 5125, "SCALAR", 34963), "material": len(mats)}
        mesh = {"name": p["name"], "primitives": [prim]}
        if p["moods"]:
            prim["targets"] = [{"POSITION": add(p["moods"][m].astype(f32), 5126, "VEC3")} for m in human.MOODS]
            mesh["extras"] = {"targetNames": list(human.MOODS)}
            mesh["weights"] = [0.0] * len(human.MOODS)
        mats.append({"name": p["name"], "doubleSided": True})
        meshes.append(mesh)
        roots.append(len(nodes))
        nodes.append({"name": p["name"], "mesh": len(meshes) - 1, "skin": 0})
    g = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": roots}], "nodes": nodes, "meshes": meshes, "materials": mats, "skins": [skin], "accessors": acc, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}
    j = json.dumps(g).encode()
    j += b" " * (-len(j) % 4)
    blob += b"\0" * (-len(blob) % 4)
    with open(path, "wb") as o:
        o.write(struct.pack("<III", 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack("<II", len(j), 0x4E4F534A) + j + struct.pack("<II", len(blob), 0x004E4942) + blob)


def skin_part(h, name, face_ids, paint=None, uv_box=None):
    """A piece of the bare body, with its own UVs (and seams split) when it has a texture."""
    key, v, uv, faces = {}, [], [], []
    for i in face_ids:
        q = []
        for a, b in zip(h.faces[i], h.uvs[i]):
            k = (a, b) if uv_box else a
            if k not in key:
                key[k] = len(v)
                v.append(a)
                uv.append(b)
            q.append(key[k])
        faces.append(q)
    return np.array(v), np.array(uv), faces


def figure():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    h = human.load()
    cloth = {k: pickle.load(open(f"{WORK}/{k}.pkl", "rb")) for k in ("denim", "tee", "shirt")}
    face = groom.Face(h)
    all_n = normals(h.v, [h.faces[i] for i in h.groups["body"]])
    parts = []

    # ---- clothes, inside out
    sv, sf, sw = cloth["shirt"]
    tv, tf, tw = cloth["tee"]
    dv, df, dw = cloth["denim"]
    sv, tv, dv = np.asarray(sv), np.asarray(tv), np.asarray(dv)
    for _ in range(2):
        tv = relax(tuck(tv, sv, sf, 0.007), tf, 1)
    tv = tuck(tv, sv, sf, 0.006)
    dv = tuck(dv, tv, tf, 0.006, 0.04)
    dv = tuck(dv, sv, sf, 0.017, 0.05)
    shirt, buttons = shirt_parts(h, sv, sf, sw)
    tv, dv = creases(h, tv, tf, "tee"), creases(h, dv, df, "denim")
    tv = tuck(tv, sv, sf, 0.010)
    rib = np.array([tv[i] for x in edges_open(tf) for i in x if tv[i][1] > 1.56 + SOLE and abs(tv[i][0]) < 0.11])
    turn = np.arctan2(rib[:, 0], rib[:, 2] - h.bones["neck"][2])
    grid = np.linspace(-np.pi, np.pi, 49)
    rib = np.array([rib[np.argsort(np.abs(np.angle(np.exp(1j * (turn - a)))))[:4]].mean(0) for a in grid])
    for _ in range(3):
        rib[1:-1] = rib[1:-1] * 0.5 + (rib[:-2] + rib[2:]) * 0.25
    rv, rf = tube(rib, 0.0095, 10, 0.30, up=(0, 0.35, 1))
    over, hem = tree_of(sv, sf), sv[:, 1].min()

    def under(v, n, above, swing):
        """Which points the shirt covers, seen from the side and a little around it."""
        hid = np.zeros(len(v), bool)
        for i in np.nonzero(v[:, 1] > hem + above)[0]:
            out = np.array([n[i][0], 0, n[i][2]])
            k = np.linalg.norm(out)
            if k > 0.2:
                turns = [np.array([out[0] * np.cos(q) + out[2] * np.sin(q), 0, out[2] * np.cos(q) - out[0] * np.sin(q)]) / k for q in swing]
                hid[i] = all(over.ray_cast(groom.B(v[i] - o * 0.01), groom.B(o), 0.12)[0] is not None for o in turns)
        return hid

    # nobody ever sees the tee deep under the shirt, and it would only poke through
    gone = under(tv, normals(tv, tf), 0.0, (-0.9, -0.4, 0, 0.4, 0.9)) & (tv[:, 1] < 1.42)
    tf = [q for q in tf if not all(gone[i] for i in q)]
    left = sorted({i for q in tf for i in q})
    new = {i: k for k, i in enumerate(left)}
    tv, tf = tv[left], [[new[i] for i in q] for q in tf]
    tv, tf = lining(tv, tf, 0.005, lambda p: True)
    tf = [list(q) for q in tf] + [[k + len(tv) for k in q] for q in rf]
    tv = np.concatenate([tv, rv])
    tee = part("tee", tv, tf, TEE, tailor.bind(h, tv, blur=4, faces=tf), uv=weave_uv(h, tv))
    dv, df = lining(dv, df, 0.006, lambda p: p[1] < 0.3)
    shoe, sock = shoes(h)
    st = tree_of(shoe["v"], shoe["t"].tolist())
    for i in np.nonzero(dv[:, 1] < 0.24)[0]:  # the hem breaks over the shoe
        q, k = closest(st, dv[i])
        gap = (dv[i] - q) @ k
        if gap < 0.007:
            dv[i] += k * (0.007 - gap)
    # what the shirt hides is taken in, so a raised knee cannot push through it
    dn = normals(dv, df)
    hid = under(dv, dn, 0.035, (-0.5, 0, 0.5))
    deep = relax(hid.astype(float)[:, None], df, 3)
    dv = dv - dn * 0.011 * deep
    denim = part("denim", dv, df, DENIM, tailor.bind(h, dv, blur=4, faces=df), uv=weave_uv(h, dv))
    fade = np.exp(-(((dv[:, 1] - 0.80) / 0.17) ** 2)) * smooth(0.02, 0.10, dv[:, 2]) + 0.8 * np.exp(-(((dv[:, 1] - 0.55) / 0.06) ** 2)) * smooth(0.02, 0.08, dv[:, 2])
    denim["c"] = denim["c"] * (1 + 0.55 * fade + 0.16 * groom.noise(dv, 40))[:, None]
    shirt["c"] *= (1 + 0.035 * groom.noise(shirt["v"], 25))[:, None]
    parts += [shirt, buttons, tee, denim, shoe, sock]

    # ---- skin
    size = 1024
    box = (0.640, 0.145, 0.360, 0.680)  # the head's corner of the MakeHuman UV map
    mid = {i: h.vt[h.uvs[i]].mean(0) for i in h.groups["body"]}
    inbox = lambda m: m[0] > box[0] and box[1] < m[1] < box[1] + box[3]
    head_ids = [i for i in h.groups["body"] if inbox(mid[i])]
    vi, ui, hf = skin_part(h, "head", head_ids, uv_box=box)
    huv = (h.vt[ui] - [box[0], box[1]]) / [box[2], box[3]]
    huv[:, 1] = 1 - huv[:, 1]
    ht = tri(hf)
    hv, hn = h.v[vi], all_n[vi]
    ribs = groom.whiskers(h, face, hv, ht, hn)
    os.makedirs(f"{ROOT}/public/models", exist_ok=True)
    groom.texture(h, face, ht, huv, hv, hn, size, f"{ROOT}/public/models/vivek-face.jpg", ribs[0])
    moods = lambda idx: {m: h.moods[m][idx] for m in human.MOODS}
    head = part("head", hv, ht, np.ones(3), h.w[vi], uv=huv, n=hn, moods=moods(vi), ao=0.75)
    parts.append(head)

    along = lambda i: np.mean([(h.v[j] - h.bones["upperArmL" if h.v[j][0] > 0 else "upperArmR"]) @ (h.bones["handL" if h.v[j][0] > 0 else "handR"] - h.bones["upperArmL" if h.v[j][0] > 0 else "upperArmR"]) for j in h.faces[i]]) / np.sum((h.bones["handL"] - h.bones["upperArmL"]) ** 2)
    limb = h.w[:, [INDEX[n] for n in INDEX if n[:-1] in ("lowerArm", "hand") or n[:-2] in ("thumb", "index", "middle", "ring", "pinky")]].sum(1)
    trunk = h.w[:, [INDEX[n] for n in ("chest", "neck", "head")]].sum(1)
    heads = set(head_ids)
    bare, cave = [], []
    for i in h.groups["body"]:
        if i in heads:
            continue
        q = h.faces[i]
        if all(trunk[j] > 0.5 for j in q) and (mid[i][0] > 0.74 and mid[i][1] < 0.14 or (mid[i][0] < 0.16 and 0.53 < mid[i][1] < 0.65)):
            cave.append(i)
        elif all(limb[j] > 0.5 for j in q) and along(i) > 0.50:
            bare.append(i)
        elif all(trunk[j] > 0.6 for j in q) and not any(tailor.neckline(h.v[q], 1.560, 1.600)) and max(abs(h.v[j][0]) for j in q) < 0.13:
            bare.append(i)
    vi, _, bf = skin_part(h, "skin", bare)
    skin = part("skin", h.v[vi], bf, np.ones(3), h.w[vi], n=all_n[vi], ao=0.8)
    skin["c"] = groom.paint(h, face, h.v[vi], all_n[vi])
    tips = np.zeros(len(vi))
    for s in "LR":
        for f in ("index", "middle", "ring", "pinky", "thumb"):
            tips = np.maximum(tips, h.w[vi][:, INDEX[f"{f}3{s}"]])
    knuckle = np.exp(-((h.w[vi][:, [INDEX[f"{f}2{s}"] for f in ("index", "middle", "ring", "pinky") for s in "LR"]].max(1) - 0.5) / 0.2) ** 2)
    skin["c"] = skin["c"] * (1 - 0.12 * knuckle)[:, None] * (1 - np.array([0.0, 0.10, 0.12]) * tips[:, None])
    parts.append(skin)
    vi, _, cf = skin_part(h, "cave", cave)
    parts.append(part("mouth", h.v[vi], cf, np.array([0.115, 0.022, 0.022]), h.w[vi], n=all_n[vi], moods=moods(vi), ao=0.9))

    # ---- hair
    near = cKDTree(hv)
    rv, rn, rc, rt = ribs[1]
    # a whole hair moves with the skin at its root, or it stretches when he talks
    away, k = near.query(rv)
    pair = np.concatenate([rt[:, [0, 1]], rt[:, [1, 2]]])
    _, strand = connected_components(coo_matrix((np.ones(len(pair)), pair.T), (len(rv), len(rv))), False)
    order = np.lexsort((away, strand))
    first = order[np.r_[True, np.diff(strand[order]) > 0]]
    k = k[first][strand]
    parts.append(part("beard", rv, rt, rc, head["w"][k], n=rn, moods={m: d[k] for m, d in head["moods"].items()}, ao=0.5))
    parts[-1]["c"] = rc
    rv, rn, rc, rt = groom.comb(h, face, hv, ht, hn)
    parts.append(part("hair", rv, rt, rc, stiff("head", len(rv)), n=rn, ao=0.75))
    parts[-1]["c"] = rc
    parts.append(headphones(h, face))

    shade(parts)
    write_glb(parts, h, f"{WORK}/vivek-raw.glb")
    pickle.dump((parts, h.bones), open(f"{WORK}/figure.pkl", "wb"))
    eye = [h.v[sorted({j for i in h.groups[g] for j in h.faces[i]})] for g in ("helper-l-eye",)][0]
    json.dump({
        "top": float(max(p["v"][:, 1].max() for p in parts if p["name"] == "hair")),
        "bones": {b: h.bones[b].round(5).tolist() for b in ORDER},
        "eye": {"at": eye.mean(0).round(5).tolist(), "r": round(float((eye.max(0) - eye.min(0))[1] / 2), 5)},
        "gap": round(float(face.d), 5), "brow": round(float(face.up + 0.33 * face.d), 5),
        "front": round(float(hv[np.abs(hv[:, 0]) < 0.004][:, 2].max()), 5),
        "ear": np.round([1.33 * face.d, face.up + 0.02 * face.d, face.c[2] + 0.05 * face.d], 5).tolist(),
    }, open(f"{ROOT}/src/components/mini/measure.json", "w"), indent=1)
    for p in parts:
        print(p["name"], len(p["v"]), len(p["t"]))
    print("total", sum(len(p["t"]) for p in parts))


if __name__ == "__main__":
    os.makedirs(WORK, exist_ok=True)
    if sys.argv[1] == "cloth":
        bpy.ops.wm.read_factory_settings(use_empty=True)
        pickle.dump(tailor.dress(human.load(), sys.argv[2]), open(f"{WORK}/{sys.argv[2]}.pkl", "wb"))
    else:
        figure()
