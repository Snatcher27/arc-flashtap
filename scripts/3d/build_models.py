"""Build FlashTap's 3D models and hero still with Blender.

Outputs (paths relative to the repo root):
  public/3d/flashtap.glb  glTF binary, Draco off, modifiers applied. Nodes "Card" and "Coin".
  public/3d/hero.webp     1200x900 Eevee still of the same scene, transparent background.

Run with either:
  python3 scripts/3d/build_models.py            (Python with the `bpy` module: pip install bpy)
  blender -b -P scripts/3d/build_models.py      (the Blender app, headless)
or `npm run 3d:build`, which picks one of these (see scripts/3d/build.sh).

Units: 1 scene unit = 100 mm, so the card is 0.856 x 0.54 x 0.04 (85.6 x 54 x 4 mm).
Axes in the exported file (glTF, Y up): faces of the card and coin point to +Z, toward a default camera.
"""

import math
import os
import sys

import bpy  # noqa: I001  (bpy must load before bmesh and mathutils)
import bmesh
from mathutils import Euler, Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_DIR = os.path.join(ROOT, "public", "3d")
GLB_PATH = os.path.join(OUT_DIR, "flashtap.glb")
WEBP_PATH = os.path.join(OUT_DIR, "hero.webp")

LIME = "#C6F432"
BLACK = "#0A0A0A"
MARK_WHITE = "#FAFAFA"

CARD_W, CARD_H, CARD_T = 0.856, 0.54, 0.04
CARD_RADIUS = 0.05
EMBOSS = 0.004
COIN_R, COIN_T = 0.2, 0.05
COIN_RIDGES = 90

# FlashTap mark from public/brand/flashtap-mark.svg (viewBox units, y down).
MARK_TOP = [(41, 22), (80, 22), (76, 34), (37.6, 34)]
MARK_STEM = [(41, 22), (53, 22), (46, 47), (34, 47)]
MARK_BOLT = [(34, 47), (68, 47), (55, 61), (64, 61), (35, 88), (44, 64), (29, 64)]


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(value):
    value = value.lstrip("#")
    rgb = [srgb_to_linear(int(value[i : i + 2], 16) / 255) for i in (0, 2, 4)]
    return (*rgb, 1.0)


# ---------------------------------------------------------------- materials


def material(name, color, metallic=0.0, roughness=0.5, emission=0.0, coat=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = hex_rgba(color)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(color)
        bsdf.inputs["Emission Strength"].default_value = emission
    if coat:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.04
    return mat


# ---------------------------------------------------------------- mesh helpers


def new_object(name, bm, mat):
    mesh = bpy.data.meshes.new(name + "Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def prism(points, z0, depth):
    """Extrude a 2D outline (counter-clockwise, XY) from z0 to z0 + depth."""
    bm = bmesh.new()
    lo = [bm.verts.new((x, y, z0)) for x, y in points]
    hi = [bm.verts.new((x, y, z0 + depth)) for x, y in points]
    bm.faces.new(hi)
    bm.faces.new(list(reversed(lo)))
    n = len(points)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def ring(r_in, r_out, segments, z0, depth):
    bm = bmesh.new()
    loops = []
    for r, z in ((r_out, z0), (r_in, z0), (r_out, z0 + depth), (r_in, z0 + depth)):
        loops.append(
            [bm.verts.new((r * math.cos(2 * math.pi * i / segments), r * math.sin(2 * math.pi * i / segments), z)) for i in range(segments)]
        )
    bo, bi, to, ti = loops
    for i in range(segments):
        j = (i + 1) % segments
        bm.faces.new((to[i], to[j], ti[j], ti[i]))  # top
        bm.faces.new((bi[i], bi[j], bo[j], bo[i]))  # bottom
        bm.faces.new((bo[i], bo[j], to[j], to[i]))  # outer wall
        bm.faces.new((ti[i], ti[j], bi[j], bi[i]))  # inner wall
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def rounded_rect(w, h, r, seg=8):
    pts = []
    corners = [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]
    for cx, cy, start in corners:
        for k in range(seg + 1):
            a = math.radians(start + 90 * k / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def mark_outline(poly, size, cx, cy, mirror=False):
    """Map an SVG mark polygon (y down) into XY, `size` units tall, centred at (cx, cy)."""
    scale = size / (88 - 22)
    out = []
    for x, y in poly:
        u = (x - 54.5) * scale
        v = (55 - y) * scale
        out.append((cx + (-u if mirror else u), cy + v))
    if mirror:
        out.reverse()
    # make it counter-clockwise
    area = sum(out[i][0] * out[(i + 1) % len(out)][1] - out[(i + 1) % len(out)][0] * out[i][1] for i in range(len(out)))
    return out if area > 0 else list(reversed(out))


def add_mark(parts, mats, size, cx, cy, z0, depth, mirror=False, light="Mark", bolt="Bolt"):
    for poly, mat in ((MARK_TOP, mats[light]), (MARK_STEM, mats[light]), (MARK_BOLT, mats[bolt])):
        parts.append(new_object("part", prism(mark_outline(poly, size, cx, cy, mirror), z0, depth), mat))


def join(name, parts):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    obj.data.name = name + "Mesh"
    # Lay the slab upright: its +Z face turns to -Y (Blender front), which is +Z in glTF.
    obj.data.transform(Matrix.Rotation(math.radians(90), 4, "X"))
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    return obj


def apply_modifiers(obj):
    bpy.context.view_layer.objects.active = obj
    for mod in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)


# ---------------------------------------------------------------- models


def build_card(mats):
    body = new_object("CardBody", prism(rounded_rect(CARD_W, CARD_H, CARD_RADIUS), -CARD_T / 2, CARD_T), mats["CardBody"])
    bevel = body.modifiers.new("Bevel", "BEVEL")
    bevel.width = 0.006
    bevel.segments = 3
    bevel.limit_method = "ANGLE"
    bevel.angle_limit = math.radians(60)
    apply_modifiers(body)

    front = CARD_T / 2
    parts = [body]
    # Logo plate: lime rounded tile with the mark on it, top left.
    plate = 0.15
    plate_cx, plate_cy = -CARD_W / 2 + 0.07 + plate / 2, CARD_H / 2 - 0.07 - plate / 2
    tile = [(x + plate_cx, y + plate_cy) for x, y in rounded_rect(plate, plate, 0.035, 6)]
    parts.append(new_object("plate", prism(tile, front - 0.001, EMBOSS * 0.5 + 0.001), mats["Plate"]))
    add_mark(parts, mats, plate * 0.62, plate_cx - 0.003, plate_cy, front + EMBOSS * 0.5, EMBOSS * 0.6, light="Ink", bolt="Ink")

    # Wordmark beside the plate.
    parts.append(wordmark("FlashTap", 0.068, plate_cx + plate / 2 + 0.03, plate_cy - 0.024, front, mats["Mark"]))

    # Contactless waves, top right.
    wx, wy = CARD_W / 2 - 0.1, plate_cy
    for k, r in enumerate((0.022, 0.042, 0.062)):
        arc = []
        n = 10
        for i in range(n + 1):
            a = math.radians(-50 + 100 * i / n)
            arc.append((wx + (r + 0.006) * math.cos(a), wy + (r + 0.006) * math.sin(a)))
        for i in range(n, -1, -1):
            a = math.radians(-50 + 100 * i / n)
            arc.append((wx + (r - 0.006) * math.cos(a), wy + (r - 0.006) * math.sin(a)))
        parts.append(new_object("wave", prism(arc, front, EMBOSS * 0.6), mats["Mark"]))

    # Lime accent stripe along the bottom left.
    stripe = [(x - CARD_W / 2 + 0.07 + 0.14, y - CARD_H / 2 + 0.085) for x, y in rounded_rect(0.28, 0.026, 0.013, 4)]
    parts.append(new_object("stripe", prism(stripe, front, EMBOSS * 0.6), mats["Bolt"]))
    dot = [(x + 0.12, y - CARD_H / 2 + 0.085) for x, y in rounded_rect(0.026, 0.026, 0.013, 4)]
    parts.append(new_object("dot", prism(dot, front, EMBOSS * 0.6), mats["Mark"]))

    # Back: a large lime bolt so the card still reads as FlashTap when it turns.
    back_bolt = mark_outline(MARK_BOLT, 0.3, 0.0, 0.07, mirror=True)
    parts.append(new_object("backbolt", prism(back_bolt, -front - EMBOSS * 0.6, EMBOSS * 0.6), mats["Bolt"]))
    return join("Card", parts)


def wordmark(text, size, x, y, z, mat):
    curve = bpy.data.curves.new("wordmark", "FONT")
    curve.body = text
    curve.size = size
    curve.extrude = EMBOSS * 0.3
    curve.resolution_u = 3
    for path in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "C:/Windows/Fonts/arialbd.ttf",
    ):
        if os.path.exists(path):
            curve.font = bpy.data.fonts.load(path)
            break
    obj = bpy.data.objects.new("wordmark", curve)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = (x, y, z + EMBOSS * 0.3)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=bm.verts, edges=bm.edges)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return obj


def build_coin(mats):
    outline = []
    for i in range(COIN_RIDGES * 2):
        a = 2 * math.pi * i / (COIN_RIDGES * 2)
        r = COIN_R if i % 2 == 0 else COIN_R - 0.004
        outline.append((r * math.cos(a), r * math.sin(a)))
    body = new_object("CoinBody", prism(outline, -COIN_T / 2, COIN_T), mats["CoinBody"])
    parts = [body]
    h = COIN_T / 2
    for side in (1, -1):
        z0 = h if side > 0 else -h - EMBOSS
        parts.append(new_object("rim", ring(COIN_R - 0.034, COIN_R - 0.016, 96, z0, EMBOSS), mats["Bolt"]))
        # Black F bars and a lime bolt, so the whole mark reads against the silver face.
        mz = h - 0.0005 if side > 0 else -h - EMBOSS + 0.0005
        add_mark(parts, mats, 0.2, -0.004 * side, 0.0, mz, EMBOSS, mirror=side < 0, light="Ink")
    return join("Coin", parts)


# ---------------------------------------------------------------- scene


def look_at(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_area(name, loc, target, energy, size, color=(1, 1, 1)):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = energy
    data.size = size
    data.color = color
    obj = bpy.data.objects.new(name, data)
    obj.location = loc
    bpy.context.scene.collection.objects.link(obj)
    look_at(obj, target)
    return obj


def setup_render():
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.eevee.taa_render_samples = 64
    if hasattr(scene.eevee, "use_raytracing"):
        scene.eevee.use_raytracing = True
    scene.view_settings.view_transform = "Standard"  # keeps the lime true to #C6F432
    scene.view_settings.exposure = -1.6
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 82
    scene.render.filepath = WEBP_PATH

    world = bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    bg = nodes["Background"]
    # Soft studio gradient so the metal and gloss have something to reflect.
    coord = nodes.new("ShaderNodeTexCoord")
    sep = nodes.new("ShaderNodeSeparateXYZ")
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.55
    ramp.color_ramp.elements[0].color = (0.03, 0.03, 0.03, 1)
    ramp.color_ramp.elements[1].position = 0.95
    ramp.color_ramp.elements[1].color = (0.95, 0.94, 0.9, 1)
    links.new(coord.outputs["Generated"], sep.inputs[0])
    up = nodes.new("ShaderNodeMapRange")  # direction z in [-1, 1] -> [0, 1]
    up.inputs["From Min"].default_value = -1.0
    links.new(sep.outputs["Z"], up.inputs["Value"])
    links.new(up.outputs["Result"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.9

    add_area("Key", (-1.6, -1.8, 1.8), (0, 0, 0), 260, 1.6)
    add_area("Fill", (1.6, -0.2, -0.6), (0, 0, 0), 90, 2.0)
    add_area("LimeRim", (0.6, 1.6, 1.0), (0, 0.2, 0.1), 160, 1.2, (0.78, 0.96, 0.2))
    # Low left of the camera, where the coin's face reflects; the card's reflection points up-right, so it stays black.
    add_area("CoinLight", (-0.7, -2.4, -0.5), (0, 0, 0), 55, 2.2)
    add_area("Top", (0, -0.3, 2.2), (0, 0, 0), 80, 2.5)

    cam_data = bpy.data.cameras.new("Camera")
    cam_data.lens = 55
    cam = bpy.data.objects.new("Camera", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (0.55, -2.1, 0.55)
    look_at(cam, (-0.05, 0.1, 0.12))
    scene.camera = cam


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT_DIR, exist_ok=True)

    mats = {
        "CardBody": material("CardBody", BLACK, roughness=0.22, coat=1.0),
        "Bolt": material("Bolt", LIME, roughness=0.35, emission=0.1),
        "Plate": material("Plate", LIME, roughness=0.45),  # lime logo tile on the card
        "Mark": material("Mark", MARK_WHITE, roughness=0.4),
        "Ink": material("Ink", BLACK, roughness=0.25),
        "CoinBody": material("CoinBody", "#C9CDD3", metallic=1.0, roughness=0.34),
    }

    card = build_card(mats)
    coin = build_coin(mats)

    # Same layout the hero uses: coin at the origin, card tilted behind and above it.
    coin.location = (0, 0, 0)
    card.location = (-0.2, 0.32, 0.2)
    card.rotation_euler = Euler((math.radians(-14), math.radians(9), math.radians(24)))

    for o in bpy.context.selected_objects:
        o.select_set(False)
    card.select_set(True)
    coin.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=False,
        export_draco_mesh_compression_enable=False,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )

    # Render-only second coin, further back, face tipped up so it reflects the bright sky like the first coin.
    coin2 = coin.copy()
    bpy.context.scene.collection.objects.link(coin2)
    coin2.location = (0.42, 0.45, -0.22)
    coin2.rotation_euler = Euler((math.radians(-55), math.radians(-20), math.radians(-30)))
    # Where coin2's face reflects (up and behind, away from the card's reflection), so it reads silver too.
    add_area("Coin2Light", (-0.94, 1.71, 0.97), (0.42, 0.45, -0.22), 55, 2.2)

    setup_render()
    bpy.ops.render.render(write_still=True)

    for o in (card, coin):
        o.data.calc_loop_triangles()
        print(f"{o.name}: {len(o.data.loop_triangles)} triangles, {len(o.data.vertices)} vertices")
    print(f"built {GLB_PATH} ({os.path.getsize(GLB_PATH)} bytes), {WEBP_PATH} ({os.path.getsize(WEBP_PATH)} bytes)")


if __name__ == "__main__":
    main()
    sys.stdout.flush()
