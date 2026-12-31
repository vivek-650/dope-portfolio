"""
Photographs of small real things, made in Cycles.

    PH=<poly haven files> DEC=<decals> python props.py <out dir> <job> [job ...]

Objects and surfaces are Poly Haven scans (CC0); stones, doors, controls, keys
and the name plate are modelled here. Every picture keeps its own soft shadow.
"""
import math
import os
import random
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector

PH, DEC = os.environ["PH"], os.environ["DEC"]
OUT = sys.argv[1]
SPP = int(os.environ.get("SPP", 96))
SC = float(os.environ.get("SIZE", 1))


# ---------------------------------------------------------------------- studio
def studio(light="studio_small_08", power=1.0, turn=0.0, shadow=True, floor=0.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = SPP
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.03
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 8
    s.render.film_transparent = True
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.view_settings.view_transform = "Khronos PBR Neutral"
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    t = w.node_tree
    env = t.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(f"{PH}/hdri/{light}_2k.hdr")
    m = t.nodes.new("ShaderNodeMapping")
    c = t.nodes.new("ShaderNodeTexCoord")
    m.inputs["Rotation"].default_value[2] = math.radians(turn)
    t.links.new(c.outputs["Generated"], m.inputs[0])
    t.links.new(m.outputs[0], env.inputs[0])
    t.links.new(env.outputs[0], t.nodes["Background"].inputs[0])
    t.nodes["Background"].inputs[1].default_value = power
    if shadow:
        bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, floor))
        bpy.context.object.is_shadow_catcher = True
    return s


def softbox(at, to=(0, 0, 0), size=1.0, watts=30, color=(1, 1, 1)):
    d = bpy.data.lights.new("a", "AREA")
    d.energy, d.size, d.color = watts, size, color
    o = bpy.data.objects.new("a", d)
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)
    return o


def shoot(name, at, to, size, lens=85, ortho=None):
    s = bpy.context.scene
    d = bpy.data.cameras.new("c")
    d.lens, d.clip_start = lens, 0.001
    if ortho:
        d.type, d.ortho_scale = "ORTHO", ortho
    o = bpy.data.objects.new("c", d)
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)
    s.camera = o
    s.render.resolution_x, s.render.resolution_y = int(size[0] * SC), int(size[1] * SC)
    s.render.filepath = f"{OUT}/{name}.png"
    bpy.ops.render.render(write_still=True)
    print("shot", name)


def thing(name, keep=lambda n: True, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    """A scanned object, with everything hung on one empty."""
    with bpy.data.libraries.load(f"{PH}/models/{name}/{name}.blend") as (a, b):
        b.objects = [n for n in a.objects if n.startswith(name[:8]) and keep(n)]
    for o in list(b.objects):
        if o.type != "MESH":
            continue
        bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    e = bpy.data.objects.new("hang", None)
    bpy.context.collection.objects.link(e)
    out = []
    for o in b.objects:
        if o.type == "MESH":
            m = o.matrix_world.copy()
            o.parent = e
            o.matrix_world = m
            out.append(o)
    e.location, e.rotation_euler, e.scale = at, [math.radians(r) for r in rot], (scale,) * 3
    bpy.context.view_layer.update()
    return e, out


# ------------------------------------------------------------------- materials
def surface(name, color=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, coat=0.0, **more):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    for k, v in more.items():
        b.inputs[k.replace("_", " ")].default_value = v
    return m


def scanned(name, tex, scale=1.0, bump=1.0, tint=None, box=True, coords="Object", rough=0.0):
    """A photographed surface wrapped on by box projection, so nothing needs unwrapping."""
    m = surface(name)
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    co, mp = t.nodes.new("ShaderNodeTexCoord"), t.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale,) * 3
    t.links.new(co.outputs[coords], mp.inputs[0])

    def img(kind, data):
        d = f"{PH}/tex/{tex}"
        f = next((f"{d}/{kind}.{e}" for e in ("jpg", "png") if os.path.exists(f"{d}/{kind}.{e}")), None)
        n = t.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(f)
        if data:
            n.image.colorspace_settings.name = "Non-Color"
        if box:
            n.projection, n.projection_blend = "BOX", 0.2
        t.links.new(mp.outputs[0], n.inputs[0])
        return n

    col = img("Diffuse", False).outputs[0]
    if tint:
        mix = t.nodes.new("ShaderNodeMix")
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs[0].default_value = 1
        mix.inputs[7].default_value = (*tint, 1)
        t.links.new(col, mix.inputs[6])
        col = mix.outputs[2]
    t.links.new(col, b.inputs["Base Color"])
    r = t.nodes.new("ShaderNodeMath")
    r.inputs[1].default_value = rough
    t.links.new(img("Rough", True).outputs[0], r.inputs[0])
    t.links.new(r.outputs[0], b.inputs["Roughness"])
    bm = t.nodes.new("ShaderNodeBump")
    bm.inputs["Strength"].default_value = 0.6 * bump
    bm.inputs["Distance"].default_value = 0.002 * bump
    t.links.new(img("Displacement", True).outputs[0], bm.inputs["Height"])
    t.links.new(bm.outputs[0], b.inputs["Normal"])
    return m, col


def decal(m, file, color=None, rough=0.55, at=(0, 0), size=(1, 1), bump=0.0, axes="XZ", metal=None):
    """Lettering painted on (or cut into) a material, placed in object space."""
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    co, sep, comb = t.nodes.new("ShaderNodeTexCoord"), t.nodes.new("ShaderNodeSeparateXYZ"), t.nodes.new("ShaderNodeCombineXYZ")
    t.links.new(co.outputs["Object"], sep.inputs[0])
    for k, ax in enumerate(axes):
        a = t.nodes.new("ShaderNodeMapRange")
        a.clamp = False
        a.inputs[1].default_value, a.inputs[2].default_value = at[k] - size[k] / 2, at[k] + size[k] / 2
        t.links.new(sep.outputs[ax], a.inputs[0])
        t.links.new(a.outputs[0], comb.inputs[k])
    im = t.nodes.new("ShaderNodeTexImage")
    im.image, im.extension = bpy.data.images.load(f"{DEC}/{file}.png"), "CLIP"
    t.links.new(comb.outputs[0], im.inputs[0])
    old = b.inputs["Base Color"].links[0].from_socket if b.inputs["Base Color"].links else None
    mix = t.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    t.links.new(im.outputs[1], mix.inputs[0])
    if old:
        t.links.new(old, mix.inputs[6])
    else:
        mix.inputs[6].default_value = b.inputs["Base Color"].default_value
    if color:
        mix.inputs[7].default_value = (*color, 1)
    else:
        t.links.new(im.outputs[0], mix.inputs[7])
    t.links.new(mix.outputs[2], b.inputs["Base Color"])
    if bump:
        bm = t.nodes.new("ShaderNodeBump")
        bm.invert = True
        bm.inputs["Distance"].default_value = bump
        t.links.new(im.outputs[1], bm.inputs["Height"])
        t.links.new(bm.outputs[0], b.inputs["Normal"])
    if metal is not None:
        k = t.nodes.new("ShaderNodeMapRange")
        k.inputs[3].default_value, k.inputs[4].default_value = b.inputs["Metallic"].default_value, metal
        t.links.new(im.outputs[1], k.inputs[0])
        t.links.new(k.outputs[0], b.inputs["Metallic"])
    return im


def solid(name, outline, depth, mat, bevel=0.01, seg=4, at=(0, 0, 0), smooth=True):
    """An outline in XZ given some thickness (towards -Y is the front) and soft edges."""
    me, bm = bpy.data.meshes.new(name), bmesh.new()
    f = bm.faces.new([bm.verts.new((x, -depth / 2, z)) for x, z in outline])
    g = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[v for v in g["geom"] if isinstance(v, bmesh.types.BMVert)], vec=(0, depth, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments, b.limit_method, b.angle_limit = bevel, seg, "ANGLE", math.radians(40)
    me.materials.append(mat)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
        o.modifiers.new("n", "WEIGHTED_NORMAL")
    o.location = at
    return o


def rect(w, h, r=0.0, z0=0.0, n=8):
    if r <= 0:
        return [(-w / 2, z0), (w / 2, z0), (w / 2, z0 + h), (-w / 2, z0 + h)]
    out = []
    for cx, cz, a0 in ((w / 2 - r, z0 + r, -90), (w / 2 - r, z0 + h - r, 0), (-w / 2 + r, z0 + h - r, 90), (-w / 2 + r, z0 + r, 180)):
        out += [(cx + r * math.cos(math.radians(a0 + 90 * k / n)), cz + r * math.sin(math.radians(a0 + 90 * k / n))) for k in range(n + 1)]
    return out


def lathe(name, prof, mat, at=(0, 0, 0), rot=(0, 0, 0), n=96):
    me = bpy.data.meshes.new(name)
    v = [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z) for r, z in prof for k in range(n)]
    f = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(prof) - 1) for k in range(n)]
    me.from_pydata(v, [], f)
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    o.location, o.rotation_euler = at, [math.radians(r) for r in rot]
    bpy.context.collection.objects.link(o)
    b = o.modifiers.new("e", "EDGE_SPLIT")
    b.split_angle = math.radians(42)
    return o


def grass(n, box, seed=1, kinds=("grass_medium_01",), scale=(0.7, 1.2), wrap=None, lod="LOD0", names=("mid", "small", "tall", "tiny", "large")):
    """Tufts scattered in a box (x0, x1, y0, y1). `wrap` repeats them so the strip tiles."""
    src = []
    for k in kinds:
        _, o = thing(k, (lambda s: "geonodes" not in s and "geometry" not in s and lod in s and any(f"_{q}_" in s for q in names)) if k.endswith("01") else (lambda s: s[-2] == "_" and not s.endswith("_geo")), at=(0, 0, -50))
        src += o
    rnd = random.Random(seed)
    for _ in range(n):
        o = rnd.choice(src)
        x, y = rnd.uniform(box[0], box[1]), rnd.uniform(box[2], box[3])
        k = rnd.uniform(*scale)
        m = Matrix.Rotation(rnd.uniform(0, 6.28), 4, "Z") @ Matrix.Scale(k, 4)
        for dx in ((0,) if not wrap else (-wrap, 0, wrap)):
            c = o.copy()
            c.parent = None
            c.matrix_world = Matrix.Translation((x + dx, y, 0)) @ m
            bpy.context.collection.objects.link(c)


# ------------------------------------------------------------------------ road
def stone_outline(w=0.60, h=0.95, n=28):
    r = w / 2
    return [(-r, -0.05), (r, -0.05)] + [(r * math.cos(math.pi * k / n), h - r + r * math.sin(math.pi * k / n)) for k in range(n + 1)]


def stone(i):
    studio("hilly_terrain_01", 1.0, 150)
    softbox((-2.4, -2.6, 3.2), (0, 0, 0.4), 1.6, 190, (1, 0.95, 0.88))
    m, col = scanned("paint", "painted_plaster_wall", 1.7, 1.6, (1.22, 1.20, 1.13), rough=0.05)
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    co, sep = t.nodes.new("ShaderNodeTexCoord"), t.nodes.new("ShaderNodeSeparateXYZ")
    t.links.new(co.outputs["Object"], sep.inputs[0])
    noise = t.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = 7, 8
    t.links.new(co.outputs["Object"], noise.inputs["Vector"])

    def layer(color, lo, hi, wob, amount=1.0):
        """Paint above a height, or dirt below one, with a hand-made edge."""
        a = t.nodes.new("ShaderNodeMath")
        a.operation = "MULTIPLY_ADD"
        a.inputs[1].default_value = wob
        t.links.new(noise.outputs[0], a.inputs[0])
        t.links.new(sep.outputs["Z"], a.inputs[2])
        r = t.nodes.new("ShaderNodeMapRange")
        r.inputs[1].default_value, r.inputs[2].default_value, r.inputs[4].default_value = lo, hi, amount
        t.links.new(a.outputs[0], r.inputs[0])
        mix = t.nodes.new("ShaderNodeMix")
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs[7].default_value = (*color, 1)
        t.links.new(r.outputs[0], mix.inputs[0])
        t.links.new(b.inputs["Base Color"].links[0].from_socket, mix.inputs[6])
        t.links.new(mix.outputs[2], b.inputs["Base Color"])

    layer((1.0, 0.56, 0.02), 0.571, 0.574, 0.010)
    layer((0.42, 0.34, 0.24), 0.20, -0.02, 0.16, 0.85)
    decal(m, f"stone{i}", (0.012, 0.010, 0.009), at=(0, 0.475), size=(0.6, 0.95))
    o = solid("stone", stone_outline(), 0.20, m, 0.022, 5)
    d = o.modifiers.new("s", "SUBSURF")
    d.subdivision_type, d.levels, d.render_levels = "SIMPLE", 0, 0
    grass(26, (-0.42, 0.42, -0.24, -0.10), seed=3 + i, scale=(0.55, 0.95), names=("mid", "small", "tiny"))
    grass(16, (-0.44, 0.44, 0.02, 0.20), seed=30 + i, scale=(0.8, 1.2), names=("mid", "small", "tall"))
    shoot(f"stone{i}", (0.55, -4.6, 1.05), (0.0, 0, 0.455), (560, 700), 118)


for _i in range(7):
    globals()[f"job_stone{_i}"] = lambda i=_i: stone(i)


def job_road():
    """A length of country road that repeats: 9 m wide in the picture, tiled by the page."""
    L = 9.0
    studio("hilly_terrain_01", 1.0, 150, shadow=False)
    d = bpy.data.lights.new("sun", "SUN")  # even light, so the picture tiles without a seam
    d.energy, d.angle, d.color = 3.4, math.radians(6), (1, 0.94, 0.85)
    sun = bpy.data.objects.new("sun", d)
    sun.rotation_euler = (math.radians(38), math.radians(-24), 0)
    bpy.context.collection.objects.link(sun)
    m, _ = scanned("tar", "asphalt_04", 1 / 1.5, 2.0, (0.62, 0.61, 0.62))
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    co, sep = t.nodes.new("ShaderNodeTexCoord"), t.nodes.new("ShaderNodeSeparateXYZ")
    t.links.new(co.outputs["Object"], sep.inputs[0])
    # a worn white line, dashed: 2 m of paint, 4 m of nothing
    def between(sock, lo, hi, e):
        a = t.nodes.new("ShaderNodeMapRange"); a.inputs[1].default_value, a.inputs[2].default_value = lo - e, lo + e
        c = t.nodes.new("ShaderNodeMapRange"); c.inputs[1].default_value, c.inputs[2].default_value = hi + e, hi - e
        t.links.new(sock, a.inputs[0]); t.links.new(sock, c.inputs[0])
        k = t.nodes.new("ShaderNodeMath"); k.operation = "MULTIPLY"
        t.links.new(a.outputs[0], k.inputs[0]); t.links.new(c.outputs[0], k.inputs[1])
        return k.outputs[0]
    k = t.nodes.new("ShaderNodeMath"); k.operation = "MULTIPLY"
    t.links.new(between(sep.outputs["X"], 3.0, 6.0, 0.01), k.inputs[0])
    t.links.new(between(sep.outputs["Y"], -2.68, -2.55, 0.006), k.inputs[1])
    mix = t.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs[7].default_value = (0.72, 0.71, 0.68, 1)
    f = t.nodes.new("ShaderNodeMath"); f.operation = "MULTIPLY"; f.inputs[1].default_value = 0.82
    t.links.new(k.outputs[0], f.inputs[0]); t.links.new(f.outputs[0], mix.inputs[0])
    t.links.new(b.inputs["Base Color"].links[0].from_socket, mix.inputs[6]); t.links.new(mix.outputs[2], b.inputs["Base Color"])
    bpy.ops.mesh.primitive_plane_add(size=1)
    p = bpy.context.object
    p.data.materials.append(m)
    for v in p.data.vertices:
        v.co = (v.co.x * L * 3, -2.15 + v.co.y * 4.5, 0)
    soil, _ = scanned("soil", "worn_asphalt", 1 / 1.5, 3.0, (3.4, 2.5, 1.7))
    bpy.ops.mesh.primitive_plane_add(size=1)
    q = bpy.context.object
    q.data.materials.append(soil)
    for v in q.data.vertices:
        v.co = (v.co.x * L * 3, 0.42 + v.co.y * 1.0, -0.004)
    grass(900, (0, L, 0.18, 0.70), seed=9, scale=(0.45, 0.8), wrap=L, lod="LOD1", names=("mid", "small", "large", "tiny"))
    grass(900, (0, L, 0.68, 0.98), seed=11, scale=(0.7, 1.15), wrap=L, lod="LOD1", names=("mid", "small", "large"))
    grass(170, (0, L, 0.02, 0.18), seed=5, scale=(0.3, 0.5), wrap=L, lod="LOD1", names=("small", "tiny"))
    grass(44, (0, L, 0.5, 0.9), seed=7, scale=(0.6, 0.9), wrap=L, lod="LOD1", names=("tall",))
    e = math.radians(17)
    shoot("road", (L / 2, -14 * math.cos(e), 14 * math.sin(e) - 0.25), (L / 2, 0, -0.25), (3000, 600), ortho=L)


def job_books():
    studio("studio_small_08", 0.9, 40)
    softbox((-0.6, -1.2, 0.7), (0, 0, 0.08), 0.6, 26)
    want = {f"book{k:02d}" for k in (1, 13, 14, 17, 15)}
    e, o = thing("book_encyclopedia_set_01", lambda n: n[-6:] in want)
    z, rnd = 0.0, random.Random(4)
    for k, b in enumerate(o):
        th = b.dimensions.x
        b.parent = None
        r = (6, -7, 3, -12, 5)[k] + 180
        b.matrix_world = Matrix.Translation((0, 0, z + th / 2)) @ Matrix.Rotation(math.radians(r - 90), 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "Y")
        bpy.context.view_layer.update()
        c = sum((b.matrix_world @ Vector(v) for v in b.bound_box), Vector()) / 8
        b.matrix_world = Matrix.Translation(Vector((0, 0, z + th / 2)) - c) @ b.matrix_world
        z += th
    shoot("books", (0.10, -1.25, 0.40), (0, 0, z * 0.46), (760, 560), 92)


def job_diya():
    studio("photo_studio_loft_hall", 0.55, 120)
    softbox((-0.5, -0.6, 0.8), (0, 0, 0.1), 0.4, 3.4)
    e, o = thing("brass_diya_lantern", lambda n: "chain" not in n)
    bpy.context.view_layer.update()
    lo = min((x.matrix_world @ Vector(v)).z for x in o for v in x.bound_box)
    cx = sum((x.matrix_world @ Vector(v)).x for x in o[:1] for v in x.bound_box) / 8
    e.location = (-cx, 0, -lo)
    softbox((0, -0.02, 0.10), (0, 0, 0), 0.02, 0.12, (1, 0.55, 0.2))
    shoot("diya", (0.06, -0.78, 0.20), (0, 0, 0.066), (560, 600), 100)


def job_controls():
    """The pieces of a design system, as if they had come off a workbench."""
    studio("studio_small_08", 0.95, 30)
    softbox((-0.4, -0.5, 0.9), (0, 0, 0), 0.5, 7)
    wall = surface("shell", (0.80, 0.79, 0.77), 0.42, coat=0.15)
    red = surface("red", (0.36, 0.010, 0.014), 0.30, coat=0.6)
    ink = surface("ink", (0.020, 0.019, 0.022), 0.38, coat=0.2)
    steel = surface("steel", (0.72, 0.71, 0.70), 0.24, 1.0)

    def lay(o, x, y, z):  # author upright, then lie it on its back
        o.rotation_euler = (math.radians(-90), 0, 0)
        o.location = (x, y, z)
        return o

    decal(red, "send", (0.92, 0.90, 0.88), at=(0, 0.0), size=(0.165, 0.0707))
    lay(solid("b0", rect(0.210, 0.092, 0.030, -0.046), 0.016, wall, 0.004), -0.062, 0.058, 0.008)
    lay(solid("b1", rect(0.186, 0.068, 0.022, -0.034), 0.020, red, 0.006, 6), -0.062, 0.058, 0.022)
    # switch
    lay(solid("s0", rect(0.120, 0.062, 0.031, -0.031), 0.016, ink, 0.004), 0.132, 0.066, 0.008)
    lathe("s1", [(0.0, 0.034), (0.020, 0.034), (0.0245, 0.031), (0.0255, 0.026), (0.0255, 0.012)], wall, (0.161, 0.066, 0))
    # slider
    lay(solid("l0", rect(0.210, 0.010, 0.005, -0.005), 0.007, ink, 0.0015), -0.062, -0.042, 0.0035)
    lathe("l1", [(0.0, 0.026), (0.017, 0.026), (0.0205, 0.023), (0.0212, 0.018), (0.0212, 0.004)], steel, (-0.022, -0.042, 0))
    # knob
    k = lathe("k0", [(0.0, 0.040), (0.026, 0.040), (0.0295, 0.0375), (0.0305, 0.033), (0.033, 0.008), (0.037, 0.0), ], wall, (0.132, -0.052, 0))
    lay(solid("k1", rect(0.0035, 0.018, 0.0017, 0.006), 0.002, red, 0.0004), 0.132, -0.052, 0.0405).rotation_euler = (math.radians(-90), 0, math.radians(-38))
    shoot("controls", (0.05, -0.92, 0.66), (0.022, 0.006, 0.005), (860, 560), 88)


def door_wood(tint):
    return scanned("wood", "oak_veneer_01", 0.9, 0.7, tint, rough=-0.05)[0]


def job_doors():
    """Three frames with the light on inside, then each door on its own, square on, so the page can swing it."""
    W, H, G = 0.90, 2.05, 1.26
    tints = {"Admin": (0.92, 0.80, 0.66), "Client": (0.60, 0.50, 0.42), "Partner": (1.10, 1.02, 0.94)}
    studio("photo_studio_loft_hall", 0.75, 60)
    softbox((-2, -4, 4.2), (1.2, 0, 1), 2, 120)
    frame = surface("frame", (0.70, 0.68, 0.64), 0.45)
    room = surface("room", (0.62, 0.47, 0.34), 0.9)
    for k in range(3):
        x = k * G
        solid("jl", rect(0.075, H + 0.075, 0, 0), 0.16, frame, 0.006, at=(x - W / 2 - 0.0375, 0, 0))
        solid("jr", rect(0.075, H + 0.075, 0, 0), 0.16, frame, 0.006, at=(x + W / 2 + 0.0375, 0, 0))
        solid("jt", rect(W, 0.075, 0, H), 0.16, frame, 0.006, at=(x, 0, 0))
        solid("back", rect(W + 0.02, H + 0.05, 0, -0.01), 0.02, room, 0, at=(x, 0.95, 0))
        solid("rfl", [(-W / 2, 0), (W / 2, 0), (W / 2, 0.012), (-W / 2, 0.012)], 0.9, surface("f", (0.42, 0.28, 0.17), 0.5), 0, at=(x, 0.5, 0))
        softbox((x - 0.2, 0.35, H - 0.1), (x + 0.1, 0.8, 0.2), 0.25, 4.5, (1, 0.74, 0.46))
        for sx in (-1, 1):
            solid("side", rect(0.02, H + 0.05), 0.9, room, 0, at=(x + sx * (W / 2 + 0.02), 0.52, 0))
    shoot("doorways", (G, -9, 1.06), (G, 0, 1.06), (1260, 700), ortho=G * 2 + W + 0.40)
    for name, tint in tints.items():
        studio("photo_studio_loft_hall", 0.8, 60, shadow=False)
        softbox((-2.6, -2.2, 3.4), (0, 0, 1), 1.0, 130)
        w = door_wood(tint)
        solid("leaf", rect(W, H), 0.045, w, 0.003, at=(0, 0, 0))
        for z0, h in ((0.16, 0.74), (1.02, 0.60)):
            solid("lip", rect(W - 0.26, h, 0, z0), 0.075, w, 0.014, 4, at=(0, 0, 0))
            solid("cut", rect(W - 0.33, h - 0.07, 0, z0 + 0.035), 0.0765, surface("gap", (0.05, 0.032, 0.02), 0.8), 0.004, 2, at=(0, 0, 0))
            solid("inn", rect(W - 0.36, h - 0.10, 0, z0 + 0.05), 0.086, w, 0.020, 4, at=(0, 0, 0))
        plate = surface("brass", (0.42, 0.27, 0.11), 0.42, 1.0)
        decal(plate, f"door{name}", (0.03, 0.02, 0.012), at=(0, 1.80), size=(0.40, 0.1333), metal=0.0)
        solid("plate", rect(0.42, 0.135, 0.012, 1.7325), 0.054, plate, 0.002)
        steel = surface("s", (0.80, 0.58, 0.30), 0.22, 1.0)
        lathe("rose", [(0.0, 0.05), (0.024, 0.05), (0.028, 0.046), (0.028, 0.02)], steel, (W / 2 - 0.085, 0, 0.985), (90, 0, 0))
        lathe("knob", [(0.0, 0.115), (0.018, 0.113), (0.030, 0.104), (0.034, 0.090), (0.029, 0.076), (0.014, 0.066), (0.011, 0.045)], steel, (W / 2 - 0.085, 0, 0.985), (90, 0, 0))
        shoot(f"door{name}", (0, -6, H / 2), (0, 0, H / 2), (int(560 * W / H * 1), 560), ortho=H)


# ---------------------------------------------------------------- how I work
def on_back(name, keep=lambda n: True, **k):
    return thing(name, keep, rot=(-90, 0, 0), **k)


def lift(e, objs):
    bpy.context.view_layer.update()
    pts = [x.matrix_world @ Vector(v) for x in objs for v in x.bound_box]
    e.location.z -= min(p.z for p in pts)
    e.location.x -= (min(p.x for p in pts) + max(p.x for p in pts)) / 2
    e.location.y -= (min(p.y for p in pts) + max(p.y for p in pts)) / 2
    bpy.context.view_layer.update()


def job_watch():
    studio("studio_small_08", 1.0, 200)
    softbox((-0.16, 0.10, 0.34), (0, 0, 0), 0.16, 0.9)
    e, o = on_back("vintage_pocket_watch")
    lift(e, o)
    e.rotation_euler[2] = math.radians(-16)
    shoot("watch", (0.0, -0.20, 0.27), (0, 0.0, 0.004), (900, 760), 100)


def job_compass():
    """The body without its needle, straight down, and the needle alone: the page turns it."""
    for part in ("compass", "needle"):
        studio("studio_small_08", 1.0, 200, shadow=part == "compass")
        softbox((-0.20, 0.16, 0.24), (0, 0, 0), 0.12, 6.5)
        softbox((0.24, -0.16, 0.30), (0, 0, 0), 0.14, 2.5)
        e, o = thing("seadogs_compass", (lambda n: "needle" not in n) if part == "compass" else (lambda n: "needle" in n))
        shoot("compass" if part == "compass" else "needle", (0, 0.028, 0.6), (0, 0.028, 0), (900, 1000) if part == "compass" else (900, 1000), ortho=0.150)


def job_plate():
    studio("studio_small_03", 0.9, 60)
    softbox((-0.25, 0.20, 0.45), (0, 0, 0), 0.35, 2.2)
    m = surface("brass", (0.56, 0.34, 0.12), 0.30, 1.0, Anisotropic=0.6)
    t = m.node_tree
    n, mp, co = t.nodes.new("ShaderNodeTexNoise"), t.nodes.new("ShaderNodeMapping"), t.nodes.new("ShaderNodeTexCoord")
    mp.inputs["Scale"].default_value = (6, 1400, 1400)
    t.links.new(co.outputs["Object"], mp.inputs[0]); t.links.new(mp.outputs[0], n.inputs["Vector"])
    r = t.nodes.new("ShaderNodeMapRange")
    r.inputs[3].default_value, r.inputs[4].default_value = 0.20, 0.46
    t.links.new(n.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], t.nodes["Principled BSDF"].inputs["Roughness"])
    decal(m, "plate", (0.030, 0.018, 0.010), at=(0, 0), size=(0.152, 0.0855), bump=0.0006, metal=0.0)
    o = solid("plate", rect(0.152, 0.0855, 0.006, -0.04275), 0.0035, m, 0.0007, 4)
    o.rotation_euler, o.location = (math.radians(-90), 0, math.radians(-7)), (0, 0, 0.00175)
    steel = surface("screw", (0.70, 0.48, 0.22), 0.26, 1.0)
    dark = surface("slot", (0.02, 0.014, 0.01), 0.6)
    for sx in (-1, 1):
        for sy in (-1, 1):
            a = math.radians(-7)
            x, y = sx * 0.0695, sy * 0.0365
            p = (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), 0.0035)
            lathe("sc", [(0.0, 0.0011), (0.0016, 0.0010), (0.0027, 0.0004), (0.0029, 0)], steel, p, n=40)
            s = solid("sl", rect(0.0046, 0.0006, 0, -0.0003), 0.0006, dark, 0)
            s.rotation_euler, s.location = (math.radians(-90), 0, sx * 0.7 + sy), (p[0], p[1], p[2] + 0.00095)
    shoot("plate", (0.0, -0.20, 0.30), (0, 0.000, 0), (1100, 760), 68)


def job_page():
    studio("studio_small_08", 0.9, 200)
    softbox((-0.30, 0.25, 0.6), (0, 0, 0), 0.4, 3.2)
    m = surface("paper", (0.9, 0.89, 0.86), 0.8)
    decal(m, "page", at=(0, 0), size=(0.21, 0.28), axes="XY")
    me = bpy.data.meshes.new("page")
    n = 24
    me.from_pydata([(0.21 * (i / n - 0.5), 0.28 * (j / n - 0.5), 0.0004 + 0.010 * max(0, (i / n - 0.72) / 0.28) ** 2 * max(0, (0.45 - j / n) / 0.45) ** 1.5) for j in range(n + 1) for i in range(n + 1)], [], [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)])
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(m)
    o = bpy.data.objects.new("page", me)
    o.rotation_euler[2] = math.radians(8)
    bpy.context.collection.objects.link(o)
    e, objs = thing("round_spectacles", scale=0.86)
    lift(e, objs)
    e.location.x, e.location.y, e.location.z = -0.016, -0.030, 0.0012
    e.rotation_euler[2] = math.radians(-9)
    red = surface("pen", (0.40, 0.010, 0.014), 0.25, coat=0.8)
    tip = surface("tip", (0.75, 0.74, 0.73), 0.2, 1.0)
    pen = lathe("pen", [(0.0, 0.0), (0.0006, 0.001), (0.0022, 0.010), (0.0040, 0.016), (0.0045, 0.030), (0.0045, 0.118), (0.0040, 0.132), (0.0, 0.134)], red, n=40)
    pen.rotation_euler, pen.location = (math.radians(90), 0, math.radians(148)), (0.056, 0.030, 0.0050)
    lathe("ptip", [(0.0, -0.0004), (0.0008, 0.001), (0.0024, 0.010), (0.0041, 0.0158)], tip, n=40).matrix_world = pen.matrix_basis
    shoot("page", (0.0, -0.30, 0.46), (0.004, -0.012, 0), (1000, 900), 72)


def job_register():
    studio("studio_small_08", 0.95, 30)
    softbox((-1.4, -1.8, 2.0), (0, 0, 0.2), 1.0, 34)
    e, o = thing("CashRegister_01")
    e.rotation_euler[2] = math.radians(24)
    shoot("register", (0.0, -3.3, 1.25), (0.0, 0, 0.285), (900, 820), 108)


def job_clock():
    """The face alone, hands off, square on: the page adds the time in India."""
    studio("studio_small_08", 0.95, 200, shadow=False)
    softbox((-0.5, -1.2, 0.8), (0, 0, 0), 0.6, 9)
    thing("wall_clock", lambda n: "hand" not in n)
    bpy.context.view_layer.update()
    shoot("clock", (0, -3, 0), (0, 0, 0), (900, 900), ortho=0.336)


# ----------------------------------------------------------------- the games
def job_dartboard():
    studio("photo_studio_loft_hall", 0.8, 120, shadow=False)
    softbox((-0.6, -1.4, 1.0), (0, 0, 0), 0.7, 14)
    thing("dartboard")
    shoot("dartboard", (0, -3, 0), (0, 0, 0), (560, 560), ortho=0.462)


def keycap(x, mat, y=0.0, turn=0):
    me, bm = bpy.data.meshes.new("cap"), bmesh.new()
    rows = []
    for w, z, r in ((0.0180, 0.0, 0.0022), (0.0176, 0.003, 0.0024), (0.0138, 0.0086, 0.0030), (0.0128, 0.0094, 0.0032)):
        rows.append([bm.verts.new((px, py, z)) for px, py in rect(w, w, r, -w / 2, 6)])
    n = len(rows[0])
    for a, b in zip(rows[:-1], rows[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    c = bm.verts.new((0, 0, 0.0086))
    mid = [bm.verts.new((v.co.x * 0.55, v.co.y * 0.55, 0.0088)) for v in rows[-1]]
    for k in range(n):
        bm.faces.new((rows[-1][k], rows[-1][(k + 1) % n], mid[(k + 1) % n], mid[k]))
        bm.faces.new((mid[k], mid[(k + 1) % n], c))
    bm.to_mesh(me)
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(mat)
    o = bpy.data.objects.new("cap", me)
    o.location, o.rotation_euler = (x, y, 0.004), (0, 0, math.radians(turn))
    bpy.context.collection.objects.link(o)
    return o


def job_keys():
    studio("studio_small_08", 0.95, 30)
    softbox((-0.06, -0.05, 0.12), (0, 0, 0), 0.07, 0.10)
    for k, x in (("G", -0.0098), ("O", 0.0098)):
        m = surface(k, (0.78, 0.76, 0.72), 0.46)
        decal(m, f"key{k}", at=(0, 0), size=(0.0150, 0.0150), axes="XY", rough=0.5)
        keycap(x, m)
    solid("deck", rect(0.046, 0.026, 0.004, -0.013), 0.004, surface("d", (0.030, 0.029, 0.033), 0.4), 0.001).rotation_euler[0] = math.radians(-90)
    shoot("keys", (0.012, -0.118, 0.100), (0, -0.0006, 0.004), (640, 640), 92)


def job_button():
    studio("studio_small_08", 0.95, 30)
    softbox((-0.3, -0.35, 0.6), (0, 0, 0), 0.3, 2.6)
    ring = surface("ring", (0.74, 0.73, 0.72), 0.22, 1.0)
    red = surface("dome", (0.46, 0.008, 0.012), 0.16, coat=1.0)
    lathe("ring", [(0.034, 0.012), (0.036, 0.016), (0.041, 0.017), (0.047, 0.013), (0.050, 0.006), (0.051, 0.0)], ring)
    lathe("dome", [(0.0, 0.0335), (0.010, 0.0330), (0.020, 0.0300), (0.028, 0.0240), (0.0330, 0.0150), (0.0335, 0.0)], red)
    shoot("button", (0.0, -0.40, 0.30), (0, 0, 0.012), (640, 640), 105)


def job_shelf():
    """One oak board, square on; the page stretches the middle."""
    studio("studio_small_08", 1.0, 30, shadow=False)
    softbox((-1, -1.6, 1.6), (0, 0, 0), 1.4, 60)
    w, _ = scanned("oak", "oak_veneer_01", 1.0, 0.8, (1.05, 1.0, 0.95), rough=0.0)
    for nd in w.node_tree.nodes:
        if nd.type == "MAPPING":
            nd.inputs["Rotation"].default_value = (0, math.radians(90), 0)
    solid("board", rect(2.4, 0.026, 0.002, -0.013), 0.24, w, 0.0016, 3)
    e = math.radians(9)
    shoot("shelf", (0, -5 * math.cos(e), 5 * math.sin(e)), (0, 0, 0), (2400, 64), ortho=2.4)


for j in sys.argv[2:]:
    globals()[f"job_{j}"]()
