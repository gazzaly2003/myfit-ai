"""Build Miko, a red panda, in Blender and export models/miko.glb.

Blender is Z-up and the character faces -Y. The GLB exporter converts to Y-up,
so the character faces +Z, which is the direction a Three.js camera looks from.
Each body part is a separate mesh parented to a named pivot (empty), so the
web app can rotate arms, legs, head, ears and tail at run time.

Version 2 (realistic pass): red panda proportions, dark eye mask with a white
face, upright ears with white insides, a long ringed bushy tail, a dark belly
and a dark dorsal stripe, plus finer fur displacement.

Run:  blender -b --python build_miko.py -- <out.glb>
  or: python3 build_miko.py -- <out.glb>      (with the bpy module)
"""
import math
import sys
import bpy

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "miko.glb"

bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_color(h, a=1.0):
    h = h.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), a)


MATS = {}


def material(name, hexcol, rough=0.75, emissive=None):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = hex_color(hexcol)
    bsdf.inputs["Roughness"].default_value = rough
    # Fur sheen: a little specular so the coat catches light
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.35
    if emissive is not None:
        bsdf.inputs["Emission Color"].default_value = hex_color(emissive)
        bsdf.inputs["Emission Strength"].default_value = 0.6
    MATS[name] = m
    return m


# Palette (sRGB hex) based on a real red panda: rich rust coat, darker back,
# cream cheeks, white muzzle and forehead, dark brown eye mask and belly.
RUST = "#C65F2B"
RUST_LIGHT = "#D9753C"
RUST_DARK = "#7A3218"
BACK_DARK = "#5E2814"
CREAM = "#EED8BC"
WHITE = "#FAF1E6"
BROWN = "#2A170E"
MASK = "#3B1F12"
DARK = "#140B07"
MOUTH = "#4A1B17"
PINK = "#E98990"
EYE_WHITE = "#FFFFFF"
IRIS = "#5A3016"


def add_part(name, loc, scale, mat, parent=None, rot=(0, 0, 0), fuzz=0.012, noise=0.09):
    """Create one smooth, slightly furry ellipsoid and parent it to a pivot.

    Large parts get subdivision and fur displacement; small parts stay light.
    `loc` and `rot` are in world space (the parent's inverse matrix is applied).
    """
    big = max(scale) > 0.2
    seg, rings = (48, 30) if big else (16, 10)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(material(mat[0], mat[1], mat[2] if len(mat) > 2 else 0.75))
    bpy.ops.object.shade_smooth()
    if big:
        sub = obj.modifiers.new("Subdiv", "SUBSURF")
        sub.levels = 1
        sub.render_levels = 2
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=sub.name)
    if fuzz and big:
        tex = bpy.data.textures.new(name + "_noise", "CLOUDS")
        tex.noise_scale = noise
        disp = obj.modifiers.new("Fur", "DISPLACE")
        disp.texture = tex
        disp.strength = fuzz
        disp.mid_level = 0.5
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=disp.name)
    if parent is not None:
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_world.inverted()
    return obj


def pivot(name, loc):
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=loc, radius=0.12)
    p = bpy.context.active_object
    p.name = name
    return p


root = pivot("miko_root", (0, 0, 0))

# ---- Body: long, low torso (red pandas are long-bodied with short legs) ----
add_part("body", (0, 0, 0.98), (0.29, 0.6, 0.38), ("rust", RUST, 0.8), root)
# Darker back: a dorsal band over the top of the body
add_part("back", (0, 0.02, 1.24), (0.22, 0.5, 0.18), ("backdark", BACK_DARK, 0.8), root, fuzz=0.01)
# Dark belly, then a cream chest bib
add_part("belly", (0, 0.02, 0.8), (0.22, 0.46, 0.24), ("brown", BROWN, 0.85), root)
add_part("chest", (0, -0.34, 1.0), (0.22, 0.16, 0.3), ("white", WHITE, 0.85), root, rot=(0.25, 0, 0))

# ---- Head pivot at the neck ----
head = pivot("pivot_head", (0, 0, 1.5))
head.parent = root
# Skull: rounder than a cat, a bit flatter on top
add_part("head", (0, -0.02, 1.62), (0.36, 0.34, 0.33), ("rust", RUST_LIGHT, 0.8), head)
# Short tapered snout and white muzzle
add_part("snout", (0, -0.34, 1.52), (0.2, 0.2, 0.17), ("rust", RUST_LIGHT, 0.8), head)
add_part("muzzle", (0, -0.4, 1.46), (0.17, 0.16, 0.13), ("white", WHITE, 0.85), head)
# Cream cheeks that sweep down from the eyes
add_part("cheek_l", (-0.24, -0.16, 1.48), (0.16, 0.19, 0.16), ("cream", CREAM, 0.85), head)
add_part("cheek_r", (0.24, -0.16, 1.48), (0.16, 0.19, 0.16), ("cream", CREAM, 0.85), head)
# Dark eye masks: the signature red-panda face mark
add_part("mask_l", (-0.16, -0.27, 1.66), (0.13, 0.11, 0.12), ("mask", MASK, 0.8), head)
add_part("mask_r", (0.16, -0.27, 1.66), (0.13, 0.11, 0.12), ("mask", MASK, 0.8), head)
# White forehead blaze between the masks
add_part("blaze", (0, -0.26, 1.8), (0.13, 0.1, 0.12), ("white", WHITE, 0.85), head)
# Nose and mouth
add_part("nose", (0, -0.56, 1.5), (0.075, 0.05, 0.055), ("dark", DARK, 0.4), head, fuzz=0)
add_part("mouth", (0, -0.5, 1.39), (0.1, 0.035, 0.04), ("mouth", MOUTH, 0.5), head, fuzz=0)
add_part("tongue", (0, -0.52, 1.34), (0.05, 0.025, 0.035), ("pink", PINK, 0.45), head, fuzz=0)

# Big glossy eyes set in the masks: white ball, brown iris, pupil, two highlights
for side, x in (("l", -0.15), ("r", 0.15)):
    add_part(f"eye_{side}", (x, -0.33, 1.66), (0.11, 0.07, 0.12), ("eyewhite", EYE_WHITE, 0.2), head, fuzz=0)
    add_part(f"iris_{side}", (x, -0.39, 1.665), (0.085, 0.04, 0.09), ("iris", IRIS, 0.2), head, fuzz=0)
    add_part(f"pupil_{side}", (x, -0.42, 1.665), (0.04, 0.02, 0.05), ("pupil", DARK, 0.2), head, fuzz=0)
    add_part(f"shine_{side}", (x + 0.03, -0.44, 1.7), (0.018, 0.01, 0.018), ("shine", "#FFFFFF", 0.1, "#FFFFFF"), head, fuzz=0)

# Upright, pointed-round ears with white insides, tilted out
for side, sx in (("l", -1), ("r", 1)):
    ear = pivot(f"pivot_ear_{side}", (0.26 * sx, 0, 1.9))
    ear.parent = head
    add_part(f"ear_{side}", (0.3 * sx, 0.02, 2.0), (0.15, 0.06, 0.16), ("rust", RUST, 0.8), ear,
             rot=(0, 0, -0.45 * sx), fuzz=0.008)
    add_part(f"earin_{side}", (0.3 * sx, -0.03, 1.99), (0.09, 0.03, 0.1), ("cream", CREAM, 0.85), ear,
             rot=(0, 0, -0.45 * sx), fuzz=0)

# ---- Arms: pivot at the shoulder, cream paw with a dark pad ----
for side, sx in (("l", -1), ("r", 1)):
    arm = pivot(f"pivot_arm_{side}", (0.34 * sx, -0.1, 1.2))
    arm.parent = root
    add_part(f"arm_{side}", (0.38 * sx, -0.1, 0.98), (0.1, 0.1, 0.26), ("rustdark", RUST_DARK, 0.8), arm,
             rot=(0.12, 0, 0.1 * sx))
    add_part(f"paw_{side}", (0.41 * sx, -0.17, 0.74), (0.12, 0.14, 0.11), ("cream", CREAM, 0.85), arm)
    add_part(f"pad_{side}", (0.41 * sx, -0.26, 0.7), (0.05, 0.03, 0.05), ("dark", DARK, 0.6), arm, fuzz=0)

# ---- Legs: short, dark reddish-brown, with dark feet ----
for side, sx in (("l", -1), ("r", 1)):
    leg = pivot(f"pivot_leg_{side}", (0.2 * sx, 0, 0.55))
    leg.parent = root
    add_part(f"leg_{side}", (0.2 * sx, 0.02, 0.42), (0.14, 0.16, 0.22), ("rustdark", RUST_DARK, 0.8), leg)
    add_part(f"foot_{side}", (0.2 * sx, -0.06, 0.15), (0.14, 0.2, 0.09), ("brown", BROWN, 0.8), leg)

# ---- Long bushy ringed tail: a chain of segments on one pivot ----
# Fattest in the middle, tapering to a cream tip, with dark and cream rings.
tail = pivot("pivot_tail", (0, 0.44, 0.9))
tail.parent = root
N = 12
for i in range(N):
    t = i / (N - 1)
    r = 0.14 + 0.12 * math.sin(math.pi * min(1.0, t * 0.9 + 0.1)) - 0.04 * t
    y = 0.5 + 1.25 * t
    z = 0.92 - 0.42 * t + 0.05 * math.sin(math.pi * t)
    if i == N - 1:
        col = ("cream", CREAM, 0.85)               # cream tip
    elif i % 3 == 1:
        col = ("tailring", BROWN, 0.8)             # dark ring
    elif i % 3 == 2:
        col = ("cream", CREAM, 0.85)               # pale ring
    else:
        col = ("rustdark", RUST_DARK, 0.8)         # rust band
    add_part(f"tail_{i}", (0, y, z), (r * 0.95, r * 1.1, r * 0.95), col, tail, fuzz=0.025, noise=0.07)

# ---- Export the whole rig as one GLB (meshes and pivot empties) ----
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    export_yup=True,
    export_apply=False,
    export_materials="EXPORT",
    use_selection=False,
)
print("EXPORTED", OUT, "objects:", len(bpy.data.objects))
