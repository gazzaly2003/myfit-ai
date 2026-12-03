"""Build Miko, a red panda, in Blender and export models/miko.glb.

Version 3: matches the reference character. Chibi proportions (big round head,
short body), bright orange coat, white cheeks, white ears with brown insides,
big glossy eyes with two highlights, a wide open smile with a pink tongue,
cream belly, dark-brown paws and feet, and a thick ringed tail.

Rig names are unchanged, so the web app still binds every part: pivot_head,
pivot_ear_l/r, pivot_arm_l/r (raised paws at rest), pivot_leg_l/r, pivot_tail,
eye_/iris_/pupil_/shine_ (l and r), mouth and tongue.

Blender is Z-up and the character faces -Y. The GLB exporter converts to Y-up.
Run:  python3 build_miko.py -- <out.glb>   (needs the bpy module)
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
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.4
    if emissive is not None:
        bsdf.inputs["Emission Color"].default_value = hex_color(emissive)
        bsdf.inputs["Emission Strength"].default_value = 0.8
    MATS[name] = m
    return m


# Palette, sampled from the reference render
ORANGE = "#E0682E"        # coat
ORANGE_DARK = "#B9461F"   # legs, tail rust band
WHITE = "#FFF9F2"         # cheeks, muzzle, ear outsides
CREAM = "#F2DFC6"         # tail rings, paw pads
BELLY = "#ECEFE9"         # belly: pale, slightly cool
BROWN = "#3A1C10"         # feet, inner ears
PAW = "#4A2516"           # raised paws
DARK = "#1A0D08"          # nose, pupils
MOUTH = "#5A1F1A"         # open mouth
PINK = "#EF8E8E"          # tongue
EYE_WHITE = "#FFFFFF"
IRIS = "#3B2112"
SHINE = "#FFFFFF"


def add_part(name, loc, scale, mat, parent=None, rot=(0, 0, 0), fuzz=0.012, noise=0.09):
    """mat = (name, hex, roughness[, emissive[, fur, fur_noise]]) — fur overrides fuzz/noise when given.""" 
    """One smooth, lightly furry ellipsoid, parented to a pivot.

    Large parts get subdivision and fur displacement; small parts stay light.
    """
    if len(mat) > 5:
        fuzz, noise = mat[4], mat[5]
    big = max(scale) > 0.2
    seg, rings = (64, 36) if big else (20, 12)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=1, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(material(mat[0], mat[1], mat[2] if len(mat) > 2 else 0.75,
                                       mat[3] if len(mat) > 3 else None))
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


def add_cone(name, loc, scale, mat, parent=None, rot=(0, 0, 0), fuzz=0.005, noise=0.5):
    """A pointed shape (base at -z, tip at +z before scaling): used for cat ears."""
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=1, radius2=0.0, depth=2, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.data.materials.append(material(mat[0], mat[1], mat[2] if len(mat) > 2 else 0.75, None))
    bpy.ops.object.shade_smooth()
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

def _h(c):
    return "#%06x" % c

# Colours from the reference: soft grey-beige tabby with cream chest, pink ears and nose, big blue eyes
C_BODY, C_STRIPE, C_CREAM = _h(0xcdbfae), _h(0x8c7d72), _h(0xfaf1e6)
C_EAR, C_NOSE, C_IRIS, C_PUPIL = _h(0xf2a3ae), _h(0xe27f94), _h(0x3f8fd0), _h(0x14171c)
C_WHITE, C_SHINE, C_LINE = _h(0xfbfbf8), _h(0xffffff), _h(0x2a2623)
BODY = ("body", C_BODY, 0.9, None, 0.012, 0.16)
STRIPE = ("stripe", C_STRIPE, 0.9, None, 0.012, 0.16)
CREAM = ("cream", C_CREAM, 0.95, None, 0.012, 0.16)

# ---- Body: a sitting cat, a little taller than wide ----
add_part("body", (0, 0, 0.78), (0.36, 0.34, 0.46), BODY, root)
add_part("belly", (0, -0.2, 0.7), (0.22, 0.14, 0.3), CREAM, root)
for k in range(3):
    add_part(f"back_stripe_{k}", (0, 0.31, 0.92 + k * 0.13), (0.17, 0.03, 0.05), STRIPE, root, fuzz=0.005, noise=0.5)

# ---- Head: round, with cheeks, a cream muzzle and tabby forehead stripes ----
head = pivot("pivot_head", (0, 0, 1.2))
head.parent = root
add_part("head", (0, -0.02, 1.52), (0.46, 0.42, 0.42), BODY, head)
for side, x in (("l", -0.3), ("r", 0.3)):
    add_part(f"cheek_{side}", (x, -0.12, 1.4), (0.14, 0.13, 0.14), BODY, head)
add_part("muzzle", (0, -0.4, 1.38), (0.2, 0.14, 0.13), CREAM, head)
add_part("nose", (0, -0.53, 1.44), (0.06, 0.04, 0.04), ("nose", C_NOSE, 0.4), head, fuzz=0)
add_part("mouth", (0, -0.5, 1.34), (0.1, 0.02, 0.035), ("line", C_LINE, 0.5), head, fuzz=0)
add_part("tongue", (0, -0.52, 1.3), (0.06, 0.02, 0.04), ("pink", C_EAR, 0.45), head, fuzz=0)
add_part("forehead_stripe_0", (0, -0.4, 1.8), (0.03, 0.02, 0.09), STRIPE, head, fuzz=0.005, noise=0.5)
add_part("forehead_stripe_1", (-0.12, -0.38, 1.76), (0.025, 0.02, 0.08), STRIPE, head, fuzz=0.005, noise=0.5)
add_part("forehead_stripe_2", (0.12, -0.38, 1.76), (0.025, 0.02, 0.08), STRIPE, head, fuzz=0.005, noise=0.5)

# Soft pink blush on the cheeks
for side, x in (("l", -0.27), ("r", 0.27)):
    add_part(f"blush_{side}", (x, -0.36, 1.42), (0.08, 0.02, 0.055), ("blush", C_EAR, 0.8), head, fuzz=0)

# Big round blue eyes with a highlight
for side, x in (("l", -0.17), ("r", 0.17)):
    add_part(f"eye_{side}", (x, -0.4, 1.56), (0.15, 0.08, 0.17), ("eyewhite", C_WHITE, 0.12), head, fuzz=0)
    add_part(f"iris_{side}", (x, -0.46, 1.55), (0.12, 0.04, 0.14), ("iris", C_IRIS, 0.2), head, fuzz=0)
    add_part(f"pupil_{side}", (x, -0.49, 1.54), (0.055, 0.02, 0.07), ("pupil", C_PUPIL, 0.2), head, fuzz=0)
    add_part(f"shine_{side}", (x + 0.03, -0.51, 1.62), (0.04, 0.014, 0.04), ("shine", C_SHINE, 0.1, C_SHINE), head, fuzz=0)

# Pointed-looking ears with pink insides, tilted out
for side, sx in (("l", -1), ("r", 1)):
    ear = pivot(f"pivot_ear_{side}", (0.22 * sx, 0, 1.76))
    ear.parent = head
    add_cone(f"ear_{side}", (0.3 * sx, 0.0, 1.95), (0.15, 0.06, 0.2), BODY, ear, rot=(0, 0, -0.4 * sx))
    add_cone(f"earin_{side}", (0.3 * sx, -0.045, 1.92), (0.09, 0.03, 0.13), ("earin", C_EAR, 0.8), ear, rot=(0, 0, -0.4 * sx))

# Whiskers: three thin lines each side
for side, sx in (("l", -1), ("r", 1)):
    for j in range(3):
        add_part(f"whisker_{side}_{j}", (0.36 * sx, -0.5, 1.4 - 0.04 * j), (0.2, 0.006, 0.006),
                 ("line", C_LINE, 0.5), head, rot=(0, 0, 0.15 * sx * (j - 1)), fuzz=0)

# ---- Arms (front legs) and paws: the pivot is the shoulder, the arm hangs at rotation 0 ----
for side, sx in (("l", -1), ("r", 1)):
    arm = pivot(f"pivot_arm_{side}", (0.3 * sx, -0.05, 0.98))
    arm.parent = root
    add_part(f"arm_{side}", (0.3 * sx, -0.06, 0.84), (0.09, 0.09, 0.2), BODY, arm)
    add_part(f"paw_{side}", (0.3 * sx, -0.12, 0.66), (0.11, 0.12, 0.1), CREAM, arm)

# ---- Back legs: the thigh and a cream foot ----
for side, sx in (("l", -1), ("r", 1)):
    leg = pivot(f"pivot_leg_{side}", (0.2 * sx, 0, 0.34))
    leg.parent = root
    add_part(f"leg_{side}", (0.2 * sx, 0.0, 0.3), (0.16, 0.18, 0.14), BODY, leg)
    add_part(f"foot_{side}", (0.2 * sx, -0.08, 0.12), (0.15, 0.2, 0.07), CREAM, leg)

# ---- Long tail that rises from the back, with tabby rings ----
tail = pivot("pivot_tail", (0, 0.28, 0.32))
tail.parent = root
N = 16
for i in range(N):
    t = i / (N - 1)
    r = 0.085 - 0.03 * t
    add_part(f"tail_{i}", (0.15 + 0.45 * t, 0.3 + 0.1 * t, 0.3 + 0.8 * t), (r, r * 1.1, r),
             STRIPE if i % 3 == 1 else BODY, tail, fuzz=0.005, noise=0.5)

# ---- Body shape: a "Chubby" shape key on the body parts, the app blends it with the plan's progress.
# Basis = the fit cat; Chubby = rounder belly, body, cheeks and legs (shape keys export as morph targets).
CHUBBY = {"body": (1.18, 1.12, 1.16), "belly": (1.25, 1.18, 1.12), "cheek_l": (1.15, 1.15, 1.15),
          "cheek_r": (1.15, 1.15, 1.15), "leg_l": (1.12, 1.0, 1.12), "leg_r": (1.12, 1.0, 1.12), "head": (1.03, 1.02, 1.03)}
for name, (sx, sy, sz) in CHUBBY.items():
    obj = bpy.data.objects[name]
    obj.shape_key_add(name="Basis", from_mix=False)
    key = obj.shape_key_add(name="Chubby", from_mix=False)
    for v in key.data:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz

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
