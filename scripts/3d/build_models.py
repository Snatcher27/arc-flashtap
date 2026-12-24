"""Build FlashTap's 3D models and the hero poster with Blender.

Outputs (paths relative to the repo root):
  public/3d/flashtap.glb  glTF binary, Draco off, modifiers applied. Nodes "Phone" and "Coin", both at the origin.
  public/3d/hero.webp     1200x900 Eevee still of the hero's first frame, transparent background.

The hero layout (phone sizes, where the two phones, the coin, the rings and the camera sit, and what the screens
show) comes from lib/heroScene.json, which the three.js scene reads too, so the poster equals heroPose(0).
The poster's screens are drawn with Pillow from the same items lib/heroScreens.js draws on a canvas.

Run with either:
  python3 scripts/3d/build_models.py            (Python with `bpy` and `pillow`: pip install bpy pillow)
  blender -b -P scripts/3d/build_models.py      (the Blender app, headless; its Python needs Pillow too)
or `npm run 3d:build`, which picks one of these (see scripts/3d/build.sh).

Units: 1 scene unit = 100 mm, so the phone is 0.72 x 1.48 x 0.08 (72 x 148 x 8 mm).
Axes in the exported file (glTF, Y up): the phone's screen and the coin's face point to +Z, toward a default camera.
"""

import json
import math
import os
import sys
import tempfile

import bpy  # noqa: I001  (bpy must load before bmesh and mathutils)
import bmesh
from mathutils import Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_DIR = os.path.join(ROOT, "public", "3d")
GLB_PATH = os.path.join(OUT_DIR, "flashtap.glb")
WEBP_PATH = os.path.join(OUT_DIR, "hero.webp")
with open(os.path.join(ROOT, "lib", "heroScene.json")) as f:
    LAYOUT = json.load(f)

LIME = "#C6F432"
BLACK = "#0A0A0A"
EXPOSURE = -1.6  # with the Standard view transform this keeps the lime close to #C6F432

EMBOSS = 0.004
COIN_R, COIN_T = 0.2, 0.05
COIN_RIDGES = 90

# FlashTap mark from public/brand/flashtap-mark.svg (viewBox units, y down).
MARK_TOP, MARK_STEM, MARK_BOLT = ([tuple(p) for p in poly] for poly in LAYOUT["mark"])
# Check mark points, as in lib/heroScreens.js.
CHECK = [(-0.45, 0.02), (-0.13, 0.33), (0.47, -0.3)]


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


def add_mark(parts, mats, size, cx, cy, z0, depth, mirror=False, light="Ink", bolt="Bolt"):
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


def by_normal(obj, front, side, back):
    """Give the faces of a slab (lying in XY, front +Z) the front, side or back material by their normal."""
    mesh = obj.data
    mesh.materials.clear()
    for m in (front, side, back):
        mesh.materials.append(m)
    for poly in mesh.polygons:
        z = poly.normal.z
        poly.material_index = 0 if z > 0.9 else (2 if z < -0.9 else 1)


def build_phone(mats):
    """A generic slab phone: black glass front, graphite frame, thin bezel, a pill speaker slot and side keys.
    The screen is its own flat face with material `Screen` and 0..1 UVs (u left to right, v bottom to top in Blender,
    top to bottom in glTF) so three.js can draw on it with a CanvasTexture."""
    P, S = LAYOUT["phone"], LAYOUT["screen"]
    w, h, t = P["w"], P["h"], P["t"]
    body = new_object("PhoneBody", prism(rounded_rect(w, h, P["radius"], 12), -t / 2, t), mats["Glass"])
    bevel = body.modifiers.new("Bevel", "BEVEL")
    bevel.width = 0.014
    bevel.segments = 4
    bevel.limit_method = "ANGLE"
    bevel.angle_limit = math.radians(60)
    apply_modifiers(body)
    by_normal(body, mats["Glass"], mats["Frame"], mats["PhoneBack"])
    parts = [body]

    # Screen: one flat face just above the glass.
    sw, sh, sy = S["w"], S["h"], S["y"]
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    verts = [bm.verts.new((x, y + sy, t / 2 + 0.0006)) for x, y in rounded_rect(sw, sh, S["radius"], 10)]
    face = bm.faces.new(verts)
    for loop in face.loops:
        x, y = loop.vert.co.x, loop.vert.co.y - sy
        loop[uv].uv = ((x + sw / 2) / sw, (y + sh / 2) / sh)
    bmesh.ops.triangulate(bm, faces=[face])
    parts.append(new_object("Screen", bm, mats["Screen"]))

    # Pill speaker slot on the top bezel, and a power key and volume key on the sides.
    top = sh / 2 + sy + (h / 2 - 0.014 - (sh / 2 + sy)) / 2
    slot = [(x, y + top) for x, y in rounded_rect(0.12, 0.011, 0.0055, 4)]
    parts.append(new_object("speaker", prism(slot, t / 2, 0.0008), mats["Speaker"]))
    for x, y, length in ((w / 2, 0.3, 0.17), (-w / 2, 0.36, 0.26)):
        key = [(px + x, py + y) for px, py in rounded_rect(0.008, length, 0.0039, 4)]
        parts.append(new_object("key", prism(key, -0.014, 0.028), mats["Frame"]))
    phone = join("Phone", parts)
    phone.data.uv_layers["UVMap"].active_render = True
    return phone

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


# ---------------------------------------------------------------- poster screens (Pillow)


def draw_screen(name, path, scale=2):
    """Draw a screen of heroScene.json with Pillow, like lib/heroScreens.js does on a canvas, at `scale` x size."""
    from PIL import Image, ImageDraw, ImageFont

    colors = LAYOUT["colors"]
    rgb = lambda c: tuple(int(colors.get(c, c).lstrip("#")[i : i + 2], 16) for i in (0, 2, 4))  # noqa: E731
    fonts = {}

    def font(weight, size):
        names = {600: "Inter-SemiBold.otf", 700: "Inter-Bold.otf", 800: "Inter-ExtraBold.otf"}
        key = (weight, size)
        if key not in fonts:
            for path_ in (f"/usr/share/fonts/opentype/inter/{names[weight]}", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"):
                if os.path.exists(path_):
                    fonts[key] = ImageFont.truetype(path_, size * scale)
                    break
            else:
                fonts[key] = ImageFont.load_default(size * scale)
        return fonts[key]

    W, H = LAYOUT["screen"]["px"]
    screen = LAYOUT["screens"][name]
    img = Image.new("RGB", (W * scale, H * scale), rgb(screen["bg"]))
    d = ImageDraw.Draw(img)
    k = scale

    def rrect(x, y, w, h, r, c):
        d.rounded_rectangle((x * k, y * k, (x + w) * k, (y + h) * k), radius=r * k, fill=rgb(c))

    for kind, *a in screen["items"]:
        if kind == "header":
            rrect(40, 84, 56, 56, 16, "lime")
            s = 36 / 66
            for poly in LAYOUT["mark"]:
                d.polygon([((68 + (x - 54.5) * s) * k, (112 + (y - 55) * s) * k) for x, y in poly], fill=rgb("black"))
            d.text((110 * k, 123 * k), "FlashTap", font=font(800, 30), fill=rgb(a[0]), anchor="ls")
        elif kind == "text":
            text, x, y, size, weight, c = a
            d.text((x * k, y * k), text, font=font(weight, size), fill=rgb(c), anchor="ms")
        elif kind == "rrect":
            rrect(*a)
        elif kind == "circle":
            cx, cy, r, c = a
            d.ellipse(((cx - r) * k, (cy - r) * k, (cx + r) * k, (cy + r) * k), fill=rgb(c))
        elif kind == "check":
            cx, cy, size, width, c = a
            pts = [((cx + x * size) * k, (cy + y * size) * k) for x, y in CHECK]
            d.line(pts, fill=rgb(c), width=round(width * k), joint="curve")
            for px, py in (pts[0], pts[-1]):
                rr = width * k / 2
                d.ellipse((px - rr, py - rr, px + rr, py + rr), fill=rgb(c))
        elif kind == "waves":
            cx, cy, c = a
            for i, bar in enumerate((16, 32, 24, 12)):
                rrect(cx - 22 + i * 12, cy - bar / 2, 7, bar, 3.5, c)
    img.save(path)
    return path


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


# glTF (Y up) to Blender (Z up): the exporter applies the inverse of this.
TO_BLENDER = Matrix.Rotation(math.radians(90), 4, "X")


def gltf_matrix(position=(0, 0, 0), rotation=(0, 0, 0), scale=1.0):
    """three.js-style transform (XYZ Euler in degrees) as a glTF-space matrix."""
    x, y, z = (math.radians(v) for v in rotation)
    rot = Matrix.Rotation(x, 4, "X") @ Matrix.Rotation(y, 4, "Y") @ Matrix.Rotation(z, 4, "Z")
    return Matrix.Translation(Vector(position)) @ rot @ Matrix.Scale(scale, 4)


def to_blender(m):
    return TO_BLENDER @ m @ TO_BLENDER.inverted()


def smooth(a, b, x):
    s = min(1.0, max(0.0, (x - a) / (b - a)))
    return s * s * (3 - 2 * s)


def frame0_rings(merchant, payer):
    """Rings of heroPose(0) in lib/heroMotion.js: emitted 0.6 s and 0.2 s ago, 1 s to cross. Same maths as there."""
    R = LAYOUT["rings"]
    start = merchant @ Vector(R["from"])
    end = payer @ Vector(R["to"])
    d = (end - start).normalized()
    c = (Vector(LAYOUT["camera"]["position"]) - start.lerp(end, 0.5)).normalized()
    side = (c - d * d.dot(c)).normalized()
    a = math.radians(R["towardCamera"])
    axis = (d * math.cos(a) + side * math.sin(a)).normalized()
    rot = Vector((0, 0, 1)).rotation_difference(axis).to_matrix().to_4x4()
    out = []
    for q in (0.6, 0.2):
        opacity = smooth(0, 0.12, q) * (1 - smooth(0.3, 1, q))
        radius = R["radius"][0] + (R["radius"][1] - R["radius"][0]) * q
        out.append((Matrix.Translation(start.lerp(end, q)) @ rot @ Matrix.Scale(radius, 4), opacity))
    return out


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
    scene.view_settings.exposure = EXPOSURE
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 86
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

    add_area("Key", (-2.2, -3.2, 2.6), (0, 0, 0.3), 420, 2.2)
    add_area("Fill", (2.6, -2.4, 0.4), (0, 0, 0.3), 160, 2.4)
    add_area("LimeRim", (0.0, 2.4, 1.6), (0, 0, 0.4), 260, 2.0, (0.78, 0.96, 0.2))
    add_area("Top", (0, -0.6, 3.2), (0, 0, 0), 120, 3.0)

    cam_data = bpy.data.cameras.new("Camera")
    cam_data.sensor_fit = "VERTICAL"
    cam_data.angle = math.radians(LAYOUT["camera"]["fov"])
    cam = bpy.data.objects.new("Camera", cam_data)
    scene.collection.objects.link(cam)
    cam.location = TO_BLENDER @ Vector(LAYOUT["camera"]["position"])
    look_at(cam, TO_BLENDER @ Vector(LAYOUT["camera"]["target"]))
    scene.camera = cam


def screen_material(name, image_path):
    """Unlit screen for the poster: the Pillow image as emission, bright enough to cancel the render exposure."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    uv = nodes.new("ShaderNodeUVMap")
    uv.uv_map = "UVMap"
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(image_path)
    tex.interpolation = "Cubic"
    emit = nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 2 ** -EXPOSURE
    out = nodes.new("ShaderNodeOutputMaterial")
    links.new(uv.outputs["UV"], tex.inputs["Vector"])
    links.new(tex.outputs["Color"], emit.inputs["Color"])
    links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def ring_material(opacity):
    mat = material("Ring", LIME, roughness=0.35, emission=0.6)
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Alpha"].default_value = opacity
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "BLENDED"
    return mat


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(OUT_DIR, exist_ok=True)

    mats = {
        "Glass": material("PhoneGlass", BLACK, roughness=0.18, coat=1.0),
        "Frame": material("PhoneFrame", "#2A2B2E", metallic=1.0, roughness=0.32),
        "PhoneBack": material("PhoneBack", "#151515", roughness=0.45, coat=0.5),
        "Speaker": material("Speaker", "#26272A", roughness=0.6),
        "Screen": material("Screen", "#FFFFFF", roughness=0.2),
        "Bolt": material("Bolt", LIME, roughness=0.35, emission=0.1),
        "Ink": material("Ink", BLACK, roughness=0.25),
        "CoinBody": material("CoinBody", "#C9CDD3", metallic=1.0, roughness=0.34),
    }

    phone = build_phone(mats)
    coin = build_coin(mats)

    # The GLB holds one phone and one coin at the origin; the hero places and clones them (lib/heroMotion.js).
    for o in bpy.context.selected_objects:
        o.select_set(False)
    phone.select_set(True)
    coin.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_draco_mesh_compression_enable=False,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )
    tris = {}
    for o in (phone, coin):
        o.data.calc_loop_triangles()
        tris[o.name] = (len(o.data.loop_triangles), len(o.data.vertices))

    # Poster = heroPose(0): both phones, the coin above the payer phone, two rings on their way, screens drawn by Pillow.
    tmp = tempfile.mkdtemp(prefix="flashtap-screens-")
    poses = {name: gltf_matrix(p["position"], p["rotation"]) for name, p in LAYOUT["phones"].items()}
    payer = phone.copy()
    payer.data = phone.data.copy()
    bpy.context.scene.collection.objects.link(payer)
    for obj, name, state in ((phone, "merchant", "requesting"), (payer, "payer", "pay")):
        obj.matrix_world = to_blender(poses[name])
        slot = obj.data.materials.find("Screen")
        obj.data.materials[slot] = screen_material(f"Screen-{state}", draw_screen(state, os.path.join(tmp, f"{state}.png")))
    C = LAYOUT["coin"]
    anchor = poses["payer"] @ Vector(C["anchor"])  # above the payer phone, facing the camera, tipped back
    coin.matrix_world = to_blender(gltf_matrix(anchor, (C["tilt"], 0, 0), C["scale"]))

    for m, opacity in frame0_rings(poses["merchant"], poses["payer"]):
        bpy.ops.mesh.primitive_torus_add(major_radius=1, minor_radius=LAYOUT["rings"]["tube"], major_segments=72, minor_segments=12)
        torus = bpy.context.active_object
        torus.data.transform(Matrix.Rotation(math.radians(90), 4, "X"))  # lie in glTF XY, like three's TorusGeometry
        torus.matrix_world = to_blender(m)
        torus.data.materials.append(ring_material(opacity))
        bpy.ops.object.shade_smooth()

    setup_render()
    bpy.ops.render.render(write_still=True)

    for name, (t, v) in tris.items():
        print(f"{name}: {t} triangles, {v} vertices")
    print(f"built {GLB_PATH} ({os.path.getsize(GLB_PATH)} bytes), {WEBP_PATH} ({os.path.getsize(WEBP_PATH)} bytes)")


if __name__ == "__main__":
    main()
    sys.stdout.flush()
