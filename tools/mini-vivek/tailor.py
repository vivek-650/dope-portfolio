"""
Clothes. Each piece starts as the skin underneath, is let out, cut open where it
should be, and dropped onto the body with Blender's cloth solver, so the folds
are real folds. Open linen shirt, tan tee, dark denim, white trainers.
"""

import bpy  # first: it brings bmesh and mathutils with it
import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.spatial import cKDTree

from human import INDEX, SOLE, smooth

Z = lambda v: [(a, -c, b) for a, b, c in v]  # figure space -> Blender (Z up)


def back(co):
    co = np.asarray(co)
    return np.stack([co[:, 0], co[:, 2], -co[:, 1]], -1)


def make(name, v, faces):
    m = bpy.data.meshes.new(name)
    m.from_pydata(Z(v), [], faces)
    m.shade_smooth()
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    return o


def read(o):
    m = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    co = np.empty(len(m.vertices) * 3)
    m.vertices.foreach_get("co", co)
    return back(co.reshape(-1, 3)), [tuple(p.vertices) for p in m.polygons]


def piece(h, keep):
    """Body faces whose corners all pass `keep`, reindexed."""
    ok = keep(h.v)
    f = [h.faces[i] for i in h.groups["body"] if all(ok[j] for j in h.faces[i])]
    ids = sorted({i for q in f for i in q})
    mp = {i: k for k, i in enumerate(ids)}
    return np.array(ids), h.v[ids].copy(), [[mp[i] for i in q] for q in f]


def normals(v, faces):
    n = np.zeros_like(v)
    for q in faces:
        k = np.cross(v[q[2]] - v[q[0]], v[q[-1]] - v[q[1]])
        n[list(q)] += k
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def relax(v, faces, times, hold=None):
    """Even out muscles before cutting cloth from skin."""
    a = np.array([(q[i], q[(i + 1) % len(q)]) for q in faces for i in range(len(q))])
    a = np.unique(np.sort(a, 1), axis=0)
    deg = np.bincount(a.ravel(), minlength=len(v))[:, None]
    for _ in range(times):
        s = np.zeros_like(v)
        np.add.at(s, a[:, 0], v[a[:, 1]])
        np.add.at(s, a[:, 1], v[a[:, 0]])
        n = v * 0.4 + s / np.maximum(deg, 1) * 0.6
        if hold is not None:
            n[hold] = v[hold]
        v = n
    return v


def drop_hem(v, faces, below, to, flare, steps):
    """Extend the open edge under `below` down to height `to`."""
    count = {}
    for q in faces:
        for i in range(len(q)):
            e = (q[i], q[(i + 1) % len(q)])
            count[tuple(sorted(e))] = count.get(tuple(sorted(e)), 0) + 1
    edge = [(a, b) for q in faces for a, b in ((q[i], q[(i + 1) % len(q)]) for i in range(len(q))) if count[tuple(sorted((a, b)))] == 1 and v[a][1] < below and v[b][1] < below and abs(v[a][0]) < 0.3]
    ring = sorted({i for e in edge for i in e})
    c = v[ring].mean(0)
    v = list(v)
    faces = [list(q) for q in faces]
    start = {i: v[i].copy() for i in ring}
    for s in range(1, steps + 1):
        t = s / steps
        cur = {}
        for i in ring:
            q = start[i]
            out = np.array([q[0] - c[0], 0, q[2] - c[2]])
            p = np.array([q[0], q[1] + (to(q) - q[1]) * t, q[2]]) + out / max(np.linalg.norm(out), 1e-6) * flare * t
            cur[i] = len(v)
            v.append(p)
        for a, b in edge:
            faces.append([b, a, cur[a], cur[b]])
        edge = [(cur[a], cur[b]) for a, b in edge]
        ring = [cur[i] for i in ring]
        start = {cur[i]: start[i] for i in start}
    return np.array(v), faces


def fall(o, body_obj, pin, frames, grow, push=None, *, stiff=8.0, bend=0.35, mass=0.25, damp=6.0, quality=9):
    g = o.vertex_groups.new(name="pin")
    for i, k in enumerate(pin):
        if k > 0:
            g.add([i], float(k), "REPLACE")
    if push is not None:
        o.shape_key_add(name="rest")
        k = o.shape_key_add(name="push")
        for i, (x, y, z) in enumerate(Z(push)):
            if x or y or z:
                k.data[i].co = o.data.vertices[i].co + Vector((x, y, z))
        for f, x in ((4, 0.0), (int(frames * 0.6), 1.0)):
            k.value = x
            k.keyframe_insert("value", frame=f)
    m = o.modifiers.new("cloth", "CLOTH")
    s = m.settings
    s.quality = quality
    s.mass = mass
    s.air_damping = 1.5
    s.tension_stiffness = s.compression_stiffness = stiff
    s.shear_stiffness = stiff * 0.6
    s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = s.shear_damping = damp
    s.bending_damping = 0.5
    s.vertex_group_mass = "pin"
    s.shrink_min = -grow
    m.collision_settings.collision_quality = 4
    m.collision_settings.distance_min = 0.004
    m.point_cache.frame_start = 1
    m.point_cache.frame_end = frames
    sc = bpy.context.scene
    sc.frame_end = frames
    for f in range(1, frames + 1):
        sc.frame_set(f)
    v, faces = read(o)
    bpy.data.objects.remove(o)
    return v, faces


def solid(name, v, faces):
    o = make(name, v, faces)
    m = o.modifiers.new("c", "COLLISION")
    o.collision.thickness_outer = 0.004
    o.collision.cloth_friction = 18
    return o


def divide(v, faces, n=1):
    o = make("d", v, faces)
    m = o.modifiers.new("s", "SUBSURF")
    m.subdivision_type = "CATMULL_CLARK"
    m.levels = m.render_levels = n
    m.boundary_smooth = "PRESERVE_CORNERS"
    out = read(o)
    bpy.data.objects.remove(o)
    return out


def cut_front(v, faces, gap):
    """Open the front: slice along two lines, throw away the strip between them."""
    o = make("cut", v, faces)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for s in (1, -1):
        front = [f for f in bm.faces if f.calc_center_median().y < 0.02 and abs(f.calc_center_median().x) < 0.16]
        geom = set(front) | {e for f in front for e in f.edges} | {q for f in front for q in f.verts}
        a, b = gap  # half width at the collar, extra per unit of height below it
        no = Vector((s, 0, b)).normalized()
        bmesh.ops.bisect_plane(bm, geom=list(geom), plane_co=Vector((s * a, 0, 1.55)), plane_no=no, dist=1e-5)
    kill = []
    for f in bm.faces:
        c = f.calc_center_median()
        if c.y < 0.02 and abs(c.x) < gap[0] + (1.55 - c.z) * gap[1] - 1e-5:
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0015)
    bm.to_mesh(o.data)
    bm.free()
    out = read(o)
    bpy.data.objects.remove(o)
    return out


def bind(h, v, legs=1.0, k=6, blur=0, faces=None):
    """Skin weights borrowed from the nearest bits of body."""
    ids = h.body
    d, i = cKDTree(h.v[ids]).query(v, k=k)
    q = 1 / np.maximum(d, 1e-4) ** 2
    w = (h.w[ids][i] * q[..., None]).sum(1) / q.sum(1, keepdims=True)
    if legs < 1:
        for n in ("upperLegL", "upperLegR", "lowerLegL", "lowerLegR"):
            j = INDEX[n]
            w[:, INDEX["hips"]] += w[:, j] * (1 - legs)
            w[:, j] *= legs
    if blur:
        w = relax(w, faces, blur)
    return w / w.sum(1, keepdims=True)


def ray(tree, p, d):
    hit = tree.ray_cast(Vector((p[0], -p[2], p[1])), Vector((d[0], -d[2], d[1])))
    return None if hit[0] is None else (np.array([hit[0].x, hit[0].z, -hit[0].y]), np.array([hit[1].x, hit[1].z, -hit[1].y]))


def neckline(p, front, rear):
    """Below a slanted ring round the neck: `front` is its height at the throat, `rear` at the nape."""
    front, rear = front + SOLE, rear + SOLE
    t = np.clip((p[:, 2] + 0.07) / 0.17, 0, 1)
    return p[:, 1] < rear + (front - rear) * t


def stand_in(h, keep, ratio):
    """A lighter body for the cloth to land on."""
    _, v, f = piece(h, keep)
    o = make("light", v, f)
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = ratio
    v, f = read(o)
    bpy.data.objects.remove(o)
    return solid("body", v, f)


def dress(h, which):
    b = h.bones
    span = lambda s: (h.v - b[f"upperArm{s}"]) @ (b[f"hand{s}"] - b[f"upperArm{s}"]) / np.linalg.norm(b[f"hand{s}"] - b[f"upperArm{s}"]) ** 2
    elbow = np.linalg.norm(b["lowerArmL"] - b["upperArmL"]) / np.linalg.norm(b["handL"] - b["upperArmL"])
    along = np.where(h.v[:, 0] > 0, span("L"), span("R"))
    is_arm = h.w[:, [INDEX[n] for n in INDEX if n[:-1] in ("upperArm", "lowerArm", "hand") or n[:-2] in ("thumb", "index", "middle", "ring", "pinky")]].sum(1) > 0.5

    if which == "denim":
        waist, ankle = 1.075 + SOLE, 0.088
        body = stand_in(h, lambda p: (p[:, 1] < 1.2) & ~is_arm, 0.5)
        _, v, f = piece(h, lambda p: (p[:, 1] < waist) & (p[:, 1] > ankle + SOLE - 0.02) & ~is_arm)
        v = relax(v, f, 6)
        low = smooth(0.62, 0.15, v[:, 1])
        v = v + normals(v, f) * (0.010 + 0.017 * low)[:, None]
        v, f = divide(v, f)
        v, f = fall(make("denim", v, f), body, smooth(waist - 0.06, waist - 0.02, v[:, 1]), 30, 0.03, stiff=14, bend=0.55, mass=0.3, quality=6)
        return v, f, bind(h, v, blur=3, faces=f)

    body = stand_in(h, lambda p: (p[:, 1] > 0.80) & (p[:, 1] < 1.72) & (~is_arm | (along < 0.9)), 0.45)
    if which == "tee":
        _, v, f = piece(h, lambda p: (p[:, 1] > 0.985) & (~is_arm | (along < 0.16)) & neckline(p, 1.592, 1.640))
        v = relax(v, f, 8)
        v = v + normals(v, f) * 0.010
        v, f = drop_hem(v, f, 1.10, lambda p: 0.950, 0.006, 2)
        v, f = divide(v, f)
        pin = np.maximum(~neckline(v, 1.572, 1.620), smooth(0.17, 0.2, np.abs(v[:, 0])))
        v, f = fall(make("tee", v, f), body, pin, 24, 0.035, stiff=10, bend=0.25, quality=6)
        return v, f, bind(h, v, legs=0.25, blur=2, faces=f)

    # shirt: sleeves pushed up below the elbow, open all the way down
    end = elbow + (1 - elbow) * 0.74
    ids, v, f = piece(h, lambda p: (p[:, 1] > 0.985) & np.where(is_arm, along < end, neckline(p, 1.590, 1.645)))
    a = along[ids] * is_arm[ids]
    v = relax(v, f, 7)
    # cloth spans the small of the back and the seat, it does not follow them in
    low = (v[:, 2] < 0) & (np.abs(v[:, 0]) < 0.075) & (v[:, 1] < 1.35)
    for i in np.nonzero(low)[0]:
        side = (np.abs(np.abs(v[:, 0]) - 0.085) < 0.02) & (np.abs(v[:, 1] - v[i, 1]) < 0.02) & (v[:, 2] < 0)
        if side.any():
            v[i, 2] = min(v[i, 2], v[side, 2].mean() - 0.004)
    v = v + normals(v, f) * (0.022 + 0.004 * smooth(0.2, 0.6, a))[:, None]
    v, f = drop_hem(v, f, 1.10, lambda p: 0.935 - 0.02 * abs(p[2]) / 0.12, 0.018, 3)
    v, f = cut_front(v, f, (0.050, 0.055))
    v, f = divide(v, f, 2)
    pin = (~neckline(v, 1.565, 1.622)).astype(float)
    way = {s: (b[f"hand{s}"] - b[f"upperArm{s}"]) for s in "LR"}
    reach = np.where(v[:, 0] > 0, (v - b["upperArmL"]) @ way["L"], (v - b["upperArmR"]) @ way["R"]) / (way["L"] @ way["L"])
    cuff = smooth(end - 0.05, end - 0.015, reach) * (np.abs(v[:, 0]) > 0.3)
    push = np.where(v[:, :1] > 0, -way["L"], -way["R"]) * (cuff * 0.20)[:, None]
    v, f = fall(make("shirt", v, f), body, np.maximum(pin, cuff), 36, 0.055, push, stiff=5, bend=0.035, mass=0.18, damp=3, quality=6)
    return v, f, bind(h, v, legs=0.35, blur=3, faces=f)
