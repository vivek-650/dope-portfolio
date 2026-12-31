"""Shrinks a Poly Haven studio HDRI (CC0) to the small one the site lights itself with."""
import sys

import bpy
import numpy as np

src, out = sys.argv[1:3]
im = bpy.data.images.load(src)
w, h = im.size
px = np.empty(w * h * 4, np.float32)
im.pixels.foreach_get(px)
px = px.reshape(h, w, 4)[::-1, :, :3]
W, H = 256, 128
k = w // W
px = px[: H * k, : W * k].reshape(H, k, W, k, 3).mean((1, 3))
px = np.minimum(px, 30)
m = px.max(-1)
e = np.ceil(np.log2(np.maximum(m, 1e-9)))
rgbe = np.zeros((H, W, 4), np.uint8)
rgbe[..., :3] = np.clip(px / (2.0 ** e)[..., None] * 255.5, 0, 255)
rgbe[..., 3] = np.clip(e + 128, 0, 255)
rgbe[m < 1e-6] = 0
with open(out, "wb") as f:
    f.write(b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n" % (H, W) + rgbe.tobytes())
