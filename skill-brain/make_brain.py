# make_brain.py  (v2) — a stylized brain with thick folds, split into 5 clickable regions.
# Run in Blender's Scripting tab, or from a terminal:
#   blender --background --python make_brain.py
import bpy
import bmesh
import math
from mathutils import Vector, noise

# ---------------- SETTINGS (play with these!) ----------------
FOLD_FREQ  = 6.5    # how many folds: bigger = more, thinner folds
FOLD_DEPTH = 0.065  # how deep the grooves go
GROOVE_W   = 0.30   # fold roundness: smaller = flatter tops, thinner grooves
WIGGLE     = 0.30   # how curvy the folds are
DETAIL     = 0.25   # keep this fraction of triangles (lower = lighter file)


# ---------- PART 1: start from an empty scene ----------
def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh)


# ---------- PART 2: tiny math helpers ----------
def smoothstep(edge0, edge1, x):
    """0 below edge0, 1 above edge1, a smooth S-curve in between."""
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3 - 2 * t)

def groove(distance, width, depth):
    """How far to push a point in, given its distance to a groove line."""
    return -depth * (1 - smoothstep(0, width, distance))


# ---------- PART 3: the big anatomical grooves (lines on the brain) ----------
def sylvian_z(y):
    # Lateral fissure: separates the temporal lobe (below) from the rest.
    # Goes from front-bottom up toward the back.
    return -0.25 + (0.45 - y) * 0.47

def central_y(z):
    # Central sulcus: separates frontal (front) from parietal (back).
    return 0.18 - (z + 0.15) * 0.30

def occipital_y(z):
    # Separates the occipital lobe (very back).
    return -0.60 + z * 0.10


# ---------- PART 4: which region does a point belong to? ----------
def region_of(p):
    x, y, z = p
    if y < occipital_y(z):
        return "occipital"
    if z < sylvian_z(y) and y > -0.55:
        return "temporal"
    if y > central_y(z):
        return "frontal"
    return "parietal"


# ---------- PART 5: one hemisphere ----------
def make_hemisphere(name, side):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=1)
    hemi = bpy.context.active_object
    hemi.name = name
    hemi.location = (side * 0.36, 0, 0)
    hemi.scale = (0.60, 1.0, 0.72)
    bpy.ops.object.transform_apply(location=True, scale=True)

    sub = hemi.modifiers.new("Subdivide", "SUBSURF")
    sub.levels = 3
    bpy.ops.object.modifier_apply(modifier="Subdivide")

    mesh = hemi.data
    # Read every point's "outward direction" ONCE before moving anything.
    # (Reading it after each move makes Blender recalculate all of them = very slow.)
    normals = [v.normal.copy() for v in mesh.vertices]
    for v, normal in zip(mesh.vertices, normals):
        p = v.co.copy()

        # 5a. flatten the inner wall so both halves meet face to face
        if side * p.x < 0.02:
            p.x = side * 0.02
            v.co = p
            continue

        # 5b. folds: |noise| is 0 on thin wiggly lines -> those become grooves.
        #     The square root makes steep groove walls and ROUND fold tops.
        warp = noise.noise_vector(p * 1.4) * WIGGLE
        n = abs(noise.noise((p + warp) * FOLD_FREQ))
        roundness = math.sqrt(min(n / GROOVE_W, 1.0))
        push = -FOLD_DEPTH * (1 - roundness)

        # 5c. deeper grooves along the real anatomical lines (only on the outside)
        outer = smoothstep(0.15, 0.35, abs(p.x))
        if -0.40 < p.y < 0.50:
            push += groove(abs(p.z - sylvian_z(p.y)), 0.05, 0.10) * outer
        if p.z > sylvian_z(p.y):
            push += groove(abs(p.y - central_y(p.z)), 0.04, 0.06)
        push += groove(abs(p.y - occipital_y(p.z)), 0.04, 0.05)

        v.co = p + normal * push

    # 5d. soften, then make lighter
    sm = hemi.modifiers.new("Soften", "SMOOTH")
    sm.factor, sm.iterations = 0.5, 2
    bpy.ops.object.modifier_apply(modifier="Soften")
    dec = hemi.modifiers.new("Lighter", "DECIMATE")
    dec.ratio = DETAIL
    bpy.ops.object.modifier_apply(modifier="Lighter")
    return hemi


# ---------- PART 6: copy one region's faces into its own object ----------
def extract_region(sources, region, color):
    pieces = []
    for src in sources:
        bm = bmesh.new()
        bm.from_mesh(src.data)
        drop = [f for f in bm.faces if region_of(f.calc_center_median()) != region]
        bmesh.ops.delete(bm, geom=drop, context="FACES")
        mesh = bpy.data.meshes.new(f"{region}_{src.name}")
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.collection.objects.link(obj)
        pieces.append(obj)

    bpy.ops.object.select_all(action="DESELECT")
    for p in pieces:
        p.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = obj.data.name = "region_" + region
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(make_material(region, color))
    return obj


# ---------- PART 7: a material (color) ----------
def make_material(name, color):
    mat = bpy.data.materials.new("mat_" + name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = 0.45
    return mat


# ---------- PART 8: cerebellum with fine horizontal stripes ----------
def make_cerebellum(color):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=1,
                                         location=(0, -0.62, -0.52))
    cb = bpy.context.active_object
    cb.scale = (0.58, 0.34, 0.26)
    bpy.ops.object.transform_apply(location=True, scale=True)
    sub = cb.modifiers.new("Subdivide", "SUBSURF")
    sub.levels = 2
    bpy.ops.object.modifier_apply(modifier="Subdivide")

    normals = [v.normal.copy() for v in cb.data.vertices]
    for v, normal in zip(cb.data.vertices, normals):
        p = v.co.copy()
        wobble = noise.noise(p * 4) * 0.6
        stripe = abs(math.sin((p.z * 70) + wobble))          # 0 on thin lines
        push = -0.018 * (1 - smoothstep(0, 0.35, stripe))
        push += groove(abs(p.x), 0.05, 0.05)                  # middle split
        v.co = p + normal * push

    dec = cb.modifiers.new("Lighter", "DECIMATE")
    dec.ratio = 0.4
    bpy.ops.object.modifier_apply(modifier="Lighter")
    bpy.ops.object.shade_smooth()
    cb.name = cb.data.name = "region_cerebellum"
    cb.data.materials.append(make_material("cerebellum", color))
    return cb


# ---------- PART 9: brain stem (decoration) ----------
def make_stem():
    bpy.ops.mesh.primitive_cylinder_add(radius=0.12, depth=0.6,
                                        location=(0, -0.30, -0.72))
    stem = bpy.context.active_object
    stem.rotation_euler = (0.35, 0, 0)
    stem.name = stem.data.name = "stem"
    bpy.ops.object.shade_smooth()
    stem.data.materials.append(make_material("stem", (0.10, 0.35, 0.85)))
    return stem


# ---------- PART 10: the recipe ----------
REGION_COLORS = {
    "frontal":   (0.95, 0.55, 0.15),
    "parietal":  (0.20, 0.60, 0.95),
    "temporal":  (0.30, 0.85, 0.45),
    "occipital": (0.75, 0.35, 0.90),
}

def main(export_path):
    clear_scene()
    left = make_hemisphere("left", -1)
    right = make_hemisphere("right", +1)
    for region, color in REGION_COLORS.items():
        extract_region([left, right], region, color)
    bpy.data.objects.remove(left)
    bpy.data.objects.remove(right)
    make_cerebellum((0.95, 0.30, 0.35))
    make_stem()
    bpy.ops.export_scene.gltf(filepath=export_path, export_format="GLB")
    print("Exported:", export_path)


if __name__ == "__main__":
    import sys, os
    out = os.path.join(os.getcwd(), "brain.glb")
    if "--" in sys.argv:
        out = sys.argv[sys.argv.index("--") + 1]
    main(out)
