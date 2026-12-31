"""
The body under the clothes: MakeHuman's CC0 base mesh, shaped to look like Vivek,
put into the figure's rest pose and bound to its small skeleton.

Y is up, +Z is the way he faces, +X is his left. Units: he stands 1.93 tall.
"""
import json
import os

import numpy as np
from scipy.interpolate import PchipInterpolator

DATA = os.path.join(os.environ.get("MAKEHUMAN", "/home/user/makehumancommunity/makehuman"), "makehuman/data")
HEIGHT = 1.93
SOLE = 0.022  # his trainers lift him this much
ARM = np.deg2rad(38)  # how far the arms hang out from the body at rest
HEAD = 1.24  # a touch bigger than life: at 200px a true-size head has no face
HAND = 1.10

# (target file, amount). The first block is build, the rest is his face.
SHAPE = [
    ("macrodetails/caucasian-male-young", 0.62), ("macrodetails/asian-male-young", 0.22), ("macrodetails/african-male-young", 0.16),
    ("macrodetails/universal-male-young-averagemuscle-averageweight", 0.62), ("macrodetails/universal-male-young-averagemuscle-minweight", 0.38),
    ("head/head-oval", 0.55), ("head/head-scale-horiz-decr", 0.42), ("head/head-scale-vert-incr", 0.10),
    ("nose/nose-scale-vert-decr", 0.30), ("nose/nose-trans-up", 0.25), ("nose/nose-point-width-incr", 0.30), ("nose/nose-scale-horiz-incr", 0.10), ("nose/nose-flaring-incr", 0.15),
    ("mouth/mouth-trans-up", 0.45), ("mouth/mouth-scale-horiz-decr", 0.10), ("mouth/mouth-lowerlip-height-incr", 0.20),
    ("chin/chin-height-incr", 0.25), ("neck/neck-scale-horiz-incr", 0.10),
    *[(f"eyes/{e}-eye-{n}", k) for e in "lr" for n, k in (("scale-incr", 0.45), ("height2-incr", 0.40), ("height1-incr", 0.2), ("height3-incr", 0.2), ("bag-decr", 0.9), ("bag-height-decr", 0.4))],
    *[(f"ears/{e}-ear-{n}", k) for e in "lr" for n, k in (("wing-decr", 0.25), ("scale-decr", 0.10))],
]
MOODS = {
    "blink": [("eye-left-closure", 1), ("eye-right-closure", 1)],
    "wide": [("eye-left-opened-up", 0.8), ("eye-right-opened-up", 0.8)],
    "browUp": [("eyebrows-left-up", 1), ("eyebrows-right-up", 1)],
    "browDown": [("eyebrows-left-down", 1), ("eyebrows-right-down", 1)],
    "worry": [("eyebrows-left-inner-up", 1), ("eyebrows-right-inner-up", 1)],
    "open": [("mouth-open", 1)],
    "smile": [("mouth-corner-puller", 1)],
    "oh": [("mouth-pursing", 0.8), ("mouth-open", 0.35)],
}


def rot(axis, a):
    x, y, z = np.asarray(axis, float) / np.linalg.norm(axis)
    c, s = np.cos(a), np.sin(a)
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s],
                     [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s],
                     [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])


def between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v = np.cross(a, b)
    n = np.linalg.norm(v)
    return np.eye(3) if n < 1e-9 else rot(v, np.arctan2(n, a @ b))


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def read_obj(path):
    v, vt, faces, uvs, groups, g = [], [], [], [], {}, None
    for line in open(path):
        k = line.split()
        if not k:
            continue
        if k[0] == "v":
            v.append([float(x) for x in k[1:4]])
        elif k[0] == "vt":
            vt.append([float(x) for x in k[1:3]])
        elif k[0] == "g":
            g = k[1]
            groups.setdefault(g, [])
        elif k[0] == "f":
            c = [x.split("/") for x in k[1:]]
            groups.setdefault(g, []).append(len(faces))
            faces.append([int(x[0]) - 1 for x in c])
            uvs.append([int(x[1]) - 1 if len(x) > 1 and x[1] else 0 for x in c])
    return np.array(v), np.array(vt), faces, uvs, groups


def target(name):
    out = {}
    for line in open(os.path.join(DATA, "targets", name + ".target")):
        k = line.split()
        if len(k) == 4 and k[0][0] != "#":
            out[int(k[0])] = [float(x) for x in k[1:]]
    return np.fromiter(out.keys(), int), np.array(list(out.values()), float).reshape(-1, 3)


# our bone -> the MakeHuman bones whose weights it takes
def bone_map():
    m = {"hips": ["root", "pelvis.L", "pelvis.R", "spine05"], "spine": ["spine04", "spine03"], "chest": ["spine02", "spine01", "breast.L", "breast.R"], "neck": ["neck01", "neck02"]}
    for s in "LR":
        m["chest"] += [f"clavicle.{s}", f"shoulder01.{s}"]
        m[f"upperArm{s}"] = [f"upperarm01.{s}", f"upperarm02.{s}"]
        m[f"lowerArm{s}"] = [f"lowerarm01.{s}", f"lowerarm02.{s}"]
        m[f"hand{s}"] = [f"wrist.{s}"] + [f"metacarpal{i}.{s}" for i in range(1, 5)]
        for i, f in enumerate(("thumb", "index", "middle", "ring", "pinky"), 1):
            for j in (1, 2, 3):
                m[f"{f}{j}{s}"] = [f"finger{i}-{j}.{s}"]
        m[f"upperLeg{s}"] = [f"upperleg01.{s}", f"upperleg02.{s}"]
        m[f"lowerLeg{s}"] = [f"lowerleg01.{s}", f"lowerleg02.{s}"]
        m[f"foot{s}"] = [f"foot.{s}"] + [f"toe{i}-{j}.{s}" for i in range(1, 6) for j in range(1, 4)]
    return m


HEADS = {"hips": "spine05", "spine": "spine04", "chest": "spine02", "neck": "neck01", "head": "neck03"}
PARENT = {"hips": None, "spine": "hips", "chest": "spine", "neck": "chest", "head": "neck"}
ORDER = ["hips", "spine", "chest", "neck", "head"]
for _s in "LR":
    for _b, _p, _h in (("upperArm", "chest", "upperarm01"), ("lowerArm", "upperArm", "lowerarm01"), ("hand", "lowerArm", "wrist")):
        ORDER.append(_b + _s)
        PARENT[_b + _s] = _p if _p == "chest" else _p + _s
        HEADS[_b + _s] = f"{_h}.{_s}"
    for _i, _f in enumerate(("thumb", "index", "middle", "ring", "pinky"), 1):
        for _j in (1, 2, 3):
            ORDER.append(f"{_f}{_j}{_s}")
            PARENT[f"{_f}{_j}{_s}"] = f"hand{_s}" if _j == 1 else f"{_f}{_j - 1}{_s}"
            HEADS[f"{_f}{_j}{_s}"] = f"finger{_i}-{_j}.{_s}"
    for _b, _p, _h in (("upperLeg", "hips", "upperleg01"), ("lowerLeg", "upperLeg", "lowerleg01"), ("foot", "lowerLeg", "foot")):
        ORDER.append(_b + _s)
        PARENT[_b + _s] = _p if _p == "hips" else _p + _s
        HEADS[_b + _s] = f"{_h}.{_s}"
INDEX = {n: i for i, n in enumerate(ORDER)}


class Human:
    pass


def load():
    v, vt, faces, uvs, groups = read_obj(os.path.join(DATA, "3dobjs/base.obj"))
    for name, k in SHAPE:
        i, d = target(name)
        v[i] += d * k
    rig = json.load(open(os.path.join(DATA, "rigs/default.mhskel")))
    joint = lambda n: v[rig["joints"][n]].mean(0)
    head_of = lambda mh: joint(rig["bones"][mh]["head"])

    raw = json.load(open(os.path.join(DATA, "rigs/default_weights.mhw")))["weights"]
    w = np.zeros((len(v), len(ORDER)))
    used = set()
    for b, src in bone_map().items():
        for s in src:
            for i, k in raw.get(s, []):
                w[i, INDEX[b]] += k
            used.add(s)
    for s, pairs in raw.items():  # everything left is face, jaw and tongue
        if s not in used:
            for i, k in pairs:
                w[i, INDEX["head"]] += k
    # helper meshes (eyes, teeth, tongue) carry no body weights: they ride the head
    w[w.sum(1) == 0, INDEX["head"]] = 1
    w /= w.sum(1, keepdims=True)

    bones = {b: head_of(HEADS[b]) for b in ORDER}
    moods = {}
    for m, parts in MOODS.items():
        d = np.zeros_like(v)
        for n, k in parts:
            for race, r in (("caucasian", 0.62), ("asian", 0.22), ("african", 0.16)):
                i, dv = target(f"expression/units/{race}/{n}")
                d[i] += dv * k * r
        moods[m] = d

    def turn(names, pivot, R, weight=None):
        """Rotate everything hanging off `names` about a point."""
        nonlocal v
        k = w[:, [INDEX[n] for n in names]].sum(1) if weight is None else weight
        moved = (v - pivot) @ R.T + pivot
        v = v + (moved - v) * k[:, None]
        for n in names:
            bones[n] = (bones[n] - pivot) @ R.T + pivot
        for m in moods:
            moods[m] += (moods[m] @ R.T - moods[m]) * k[:, None]

    # ---- rest pose: straight arms 38 degrees out, palms in, thumbs forward; straight legs
    for s, x in (("L", 1), ("R", -1)):
        arm = [b for b in ORDER if b.endswith(s) and (b.startswith(("upperArm", "lowerArm", "hand")) or b[:-2] in ("thumb", "index", "middle", "ring", "pinky"))]
        want = np.array([x * np.sin(ARM), -np.cos(ARM), 0.0])
        turn(arm, bones[f"upperArm{s}"].copy(), between(bones[f"lowerArm{s}"] - bones[f"upperArm{s}"], want))
        rest = [b for b in arm if not b.startswith("upperArm")]
        turn(rest, bones[f"lowerArm{s}"].copy(), between(bones[f"hand{s}"] - bones[f"lowerArm{s}"], want))
        hand = [b for b in rest if not b.startswith("lowerArm")]
        # which way does the palm face? the knuckle row runs index -> pinky, along -Z when thumbs are forward
        row = lambda: bones[f"pinky1{s}"] - bones[f"index1{s}"]
        flat = lambda a: a - want * (a @ want)
        a, b = flat(row()), np.array([0, 0, -1.0])
        ang = np.arctan2(np.cross(a, b) @ want, a @ b)
        elbow, wrist = bones[f"lowerArm{s}"].copy(), bones[f"hand{s}"].copy()
        t = np.clip(((v - elbow) @ want) / np.linalg.norm(wrist - elbow), 0, 1)
        part = w[:, [INDEX[n] for n in rest]].sum(1)
        near = part > 1e-4
        for q in range(12):  # the forearm twists along its length, like a real one
            R = rot(want, ang / 12)
            k = np.where(near, part * smooth(0.12, 0.98, t), 0)
            moved = (v - wrist) @ R.T + wrist
            v = v + (moved - v) * k[:, None]
        for n in hand[1:]:
            bones[n] = (bones[n] - wrist) @ rot(want, ang).T + wrist
        turn(hand, wrist, between(bones[f"middle1{s}"] - wrist, want))
        # fingers: straighten each one so a curl of 0 is an open hand
        for f in ("index", "middle", "ring", "pinky"):
            for j in (1, 2):
                chain = [f"{f}{q}{s}" for q in range(j, 4)]
                d = bones[f"{f}{j + 1}{s}"] - bones[f"{f}{j}{s}"]
                aim = want + np.array([0, 0, {"index": 0.05, "middle": 0.0, "ring": -0.04, "pinky": -0.10}[f]])
                turn(chain, bones[f"{f}{j}{s}"].copy(), between(d, aim))
        leg = [f"upperLeg{s}", f"lowerLeg{s}", f"foot{s}"]
        d = bones[f"lowerLeg{s}"] - bones[f"upperLeg{s}"]
        turn(leg, bones[f"upperLeg{s}"].copy(), between(d, np.array([x * 0.035, -1, 0.01])))
        d = bones[f"foot{s}"] - bones[f"lowerLeg{s}"]
        turn(leg[1:], bones[f"lowerLeg{s}"].copy(), between(d, np.array([x * 0.01, -1, -0.03])))

    # ---- proportions
    k = smooth(0, 1, w[:, INDEX["head"]] + 0.5 * w[:, INDEX["neck"]])
    p = bones["head"].copy()
    v = v + (v - p) * (HEAD - 1) * k[:, None]
    for m in moods:
        moods[m] = moods[m] * (1 + (HEAD - 1) * k[:, None])
    for s in "LR":
        names = [f"hand{s}"] + [f"{f}{j}{s}" for f in ("thumb", "index", "middle", "ring", "pinky") for j in (1, 2, 3)]
        k = w[:, [INDEX[n] for n in names]].sum(1)
        p = bones[f"hand{s}"].copy()
        v = v + (v - p) * (HAND - 1) * k[:, None]
        for n in names:
            bones[n] = p + (bones[n] - p) * HAND

    body = sorted({i for f in groups["body"] for i in faces[f]})
    # ---- his face, measured off the photo: heights are in eye-spacings from the eye line
    eye = joint("joint-l-eye") if "joint-l-eye" in rig["joints"] else v[sorted({i for f in groups["helper-l-eye"] for i in faces[f]})].mean(0)
    d, up = 2 * eye[0], eye[1]
    face = smooth(0, 0.9, w[:, INDEX["head"]] + w[:, INDEX["neck"]] * 0.4)
    was = np.array([-3.4, -2.31, -1.90, -1.30, -0.86, -0.3, 0.25, 1.4, 2.16, 2.6]) * d
    now = np.array([-3.4, -2.05, -1.66, -1.10, -0.70, -0.27, 0.25, 1.24, 1.80, 2.2]) * d
    curve = PchipInterpolator(was, now, extrapolate=True)
    inside = (v[:, 1] - up > was[0]) & (v[:, 1] - up < was[-1])
    v[inside, 1] += ((curve(v[inside, 1] - up) + up) - v[inside, 1]) * face[inside]

    lo, hi = v[body, 1].min(), v[body, 1].max()
    scale = HEIGHT / (hi - lo)
    mid = np.array([0, lo - SOLE / scale, bones["hips"][2]])
    v = (v - mid) * scale
    bones = {b: (q - mid) * scale for b, q in bones.items()}
    moods = {m: d * scale for m, d in moods.items()}

    h = Human()
    h.eye = np.array([d / 2 * scale, (up - mid[1]) * scale, (eye[2] - mid[2]) * scale])
    h.v, h.vt, h.faces, h.uvs, h.groups, h.w, h.bones, h.moods, h.body = v, vt, faces, uvs, groups, w, bones, moods, np.array(body)
    h.joint = lambda n: h.v[rig["joints"][n]].mean(0)
    return h


if __name__ == "__main__":
    h = load()
    for b in ("hips", "spine", "chest", "neck", "head", "upperArmL", "lowerArmL", "handL", "index1L", "index2L", "index3L", "thumb1L", "thumb2L", "upperLegL", "lowerLegL", "footL"):
        print(b, h.bones[b].round(4))
    head = h.v[h.body][h.v[h.body][:, 1] > h.bones["head"][1]]
    print("head box", head.min(0).round(3), head.max(0).round(3))
