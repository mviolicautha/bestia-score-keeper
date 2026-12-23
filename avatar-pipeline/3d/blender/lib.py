"""
Attrezzi comuni per modellare i pezzi 3D in Blender (0 crediti, tutto da codice).

Assi: nel codice si ragiona come nell'app (x a destra, y in alto, z verso chi guarda) e P() converte in Blender.
Pezzi della testa: unità della testa (cima y = 0,476), le stesse di characters3d.ts. Vestiti: metri, corpo in T-pose.
Colori: un colore per vertice, già moltiplicato per l'ombra di contatto (AO) calcolata da Cycles.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "..", ".cache")
HEAD_AT, HEAD_SCALE = Vector((0, 1.54, 0)), 0.338


def P(x, y, z):
    return Vector((x, -z, y))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load(name):
    """Importa un .glb decodificato (decode.mjs) e restituisce gli oggetti nuovi."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(CACHE, f"{name}.glb"))
    new = [o for o in bpy.data.objects if o not in before]
    for o in [o for o in new if o.name.startswith("Icosphere")]:
        new.remove(o)
        bpy.data.objects.remove(o)
    return new


def smoothstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def lerp_table(table, x, soft=True):
    """Interpolazione (morbida o dritta) tra punti (x, valore) ordinati."""
    if x <= table[0][0]:
        return table[0][1]
    for (x0, v0), (x1, v1) in zip(table, table[1:]):
        if x <= x1:
            t = (x - x0) / (x1 - x0)
            t = t * t * (3 - 2 * t) if soft else t
            return v0 + (v1 - v0) * t
    return table[-1][1]


def srgb(hex_):
    c = [int(hex_[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def material(name, rough=0.85, metal=0.0, alpha=1.0, color=None):
    """Materiale che legge il colore dai vertici (o tinta fissa se `color`)."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if color:
        b.inputs["Base Color"].default_value = (*srgb(color), alpha)
    else:
        a = m.node_tree.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "Color"
        m.node_tree.links.new(a.outputs["Color"], b.inputs["Base Color"])
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED"
    return m


def add(name, bm, mat, smooth=True):
    """bmesh -> oggetto."""
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = smooth
    return o


def grid(rows, close_u=False, close_v=False):
    """Superficie da righe di punti (tutte lunghe uguali)."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in rows]
    n, m = len(vs), len(vs[0])
    for i in range(n if close_v else n - 1):
        for j in range(m if close_u else m - 1):
            q = [vs[i][j], vs[i][(j + 1) % m], vs[(i + 1) % n][(j + 1) % m], vs[(i + 1) % n][j]]
            if len(set(q)) == 4:
                bm.faces.new(q)
    return bm


def cap(bm, ring_first=True, ring_last=True, m=None):
    """Chiude con un tappo il primo e l'ultimo anello di una grid chiusa in u."""
    bm.verts.ensure_lookup_table()
    n = len(bm.verts)
    if ring_first:
        bm.faces.new([bm.verts[i] for i in range(m)])
    if ring_last:
        bm.faces.new([bm.verts[i] for i in range(n - m, n)])
    return bm


def catmull(points, n):
    pts = [Vector(p) for p in points]
    pts = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    out = []
    segs = len(pts) - 3
    for k in range(n + 1):
        t = k / n * segs
        i = min(segs - 1, int(t))
        t -= i
        a, b, c, d = pts[i : i + 4]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    return out


def tube(points, radius, n=24, sides=10, flat=1.0, normal=None, caps=True):
    """
    Tubo lungo una curva; `radius`: numero o funzione di t (0..1). `flat` < 1 schiaccia la sezione lungo `normal`
    (ciocche, cinghie).
    """
    c = catmull(points, n)
    r = radius if callable(radius) else (lambda t: radius)
    rows, up = [], Vector(normal) if normal else None
    for i, p in enumerate(c):
        d = (c[min(n, i + 1)] - c[max(0, i - 1)]).normalized()
        if up is None:
            up = d.orthogonal()
        a = (up - d * up.dot(d)).normalized()
        if not normal:
            up = a
        b = d.cross(a)
        k = max(1e-4, r(i / n))
        rows.append([p + (a * math.cos(s) * flat + b * math.sin(s)) * k for s in (2 * math.pi * j / sides for j in range(sides))])
    bm = grid(rows, close_u=True)
    return cap(bm, m=sides) if caps else bm


def lathe(profile, at=(0, 0, 0), axis=(0, 1, 0), sides=32, sx=1.0, sz=1.0):
    """Solido di rotazione: profilo (raggio, altezza) attorno ad `axis` (assi dell'app)."""
    rows = [[Vector((max(r, 1e-5) * math.cos(a) * sx, max(r, 1e-5) * math.sin(a) * sz, h)) for a in (2 * math.pi * j / sides for j in range(sides))] for r, h in profile]
    bm = grid(rows, close_u=True)
    q = Vector((0, 0, 1)).rotation_difference(P(*axis).normalized())
    bmesh.ops.transform(bm, matrix=Matrix.Translation(P(*at)) @ q.to_matrix().to_4x4(), verts=bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    return bm


def merge(*bms):
    out = bmesh.new()
    for b in bms:
        me = bpy.data.meshes.new("tmp")
        b.to_mesh(me)
        b.free()
        out.from_mesh(me)
        bpy.data.meshes.remove(me)
    return out


def cut_field(bm, f, keep_positive=True):
    """Taglia la superficie lungo f(v) = 0 (bordo liscio, non a scalini) e tiene la parte positiva."""
    bmesh.ops.triangulate(bm, faces=bm.faces)
    val = {v: f(v) for v in bm.verts}
    for v in val:
        if abs(val[v]) < 1e-6:
            val[v] = 1e-6
    for e in [e for e in bm.edges if val[e.verts[0]] * val[e.verts[1]] < 0]:
        a, b = e.verts
        t = val[a] / (val[a] - val[b])
        _, nv = bmesh.utils.edge_split(e, a, min(0.98, max(0.02, t)))
        val[nv] = 0.0
    zero = [v for v in bm.verts if val.get(v, 1) == 0.0]
    bmesh.ops.connect_verts(bm, verts=zero)
    sign = 1 if keep_positive else -1
    dead = [fc for fc in bm.faces if sum(val[v] for v in fc.verts) * sign < 0]
    bmesh.ops.delete(bm, geom=dead, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bmesh.ops.dissolve_degenerate(bm, dist=4e-4 if len(bm.verts) and max(v.co.length for v in bm.verts) > 1 else 1e-5, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    return bm


def apply(o, *mods):
    """Applica modificatori: (tipo, {parametri})."""
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)
    for kind, kw in mods:
        m = o.modifiers.new(kind, kind)
        for k, v in kw.items():
            setattr(m, k, v)
        bpy.ops.object.modifier_apply(modifier=m.name)
    return o


def paint(o, color):
    """Colore di base per vertice: tinta (hex) o funzione(co in assi app, normale) -> rgb lineare."""
    me = o.data
    at = me.color_attributes.get("Color") or me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    fixed = srgb(color) if isinstance(color, str) else None
    for v, d in zip(me.vertices, at.data):
        d.color = (*(fixed or color(Vector((v.co.x, v.co.z, -v.co.y)), v.normal)), 1)
    me.color_attributes.active_color = at
    me.color_attributes.render_color_index = me.color_attributes.active_color_index
    return o


def bake_ao(objs, blockers=(), strength=0.75, tint=(0.42, 0.30, 0.38), distance=0.12, samples=48):
    """Ombra di contatto nei colori dei vertici: scurisce verso `tint`, non verso il nero (più vicino al 2D)."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = samples
    sc.cycles.device = "CPU"
    if not sc.world:
        sc.world = bpy.data.worlds.new("w")
    sc.world.light_settings.distance = distance
    hidden = [o for o in sc.objects if o.type == "MESH" and o not in objs and o not in blockers and not o.hide_render]
    for o in hidden:
        o.hide_render = True
    for o in objs:
        me = o.data
        base = [tuple(d.color) for d in me.color_attributes["Color"].data]
        ao = me.color_attributes.new("AO", "FLOAT_COLOR", "POINT")
        me.color_attributes.active_color = ao
        for x in bpy.context.selected_objects:
            x.select_set(False)
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
        val = [d.color[0] for d in me.color_attributes["AO"].data]
        # Un giro di media coi vicini: toglie la grana.
        near = [[] for _ in val]
        for e in me.edges:
            a, b = e.vertices
            near[a].append(b)
            near[b].append(a)
        val = [(v + sum(val[k] for k in n)) / (1 + len(n)) for v, n in zip(val, near)]
        me.color_attributes.remove(me.color_attributes["AO"])
        col = me.color_attributes["Color"]
        for d, b, v in zip(col.data, base, val):
            k = 1 - (1 - min(1, v)) * strength
            d.color = (*(b[i] * (tint[i] + (1 - tint[i]) * k) for i in range(3)), 1)
        me.color_attributes.active_color = col
    for o in hidden:
        o.hide_render = False


def export(objs, path):
    for x in bpy.context.selected_objects:
        x.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_apply=False, export_animations=False,
        export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_image_format="AUTO", export_skins=True, export_def_bones=False,
    )
    tris = sum(len(p.vertices) - 2 for o in objs if o.type == "MESH" for p in o.data.polygons)
    print("PARTI", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs if o.type == "MESH"})
    print("EXPORT", os.path.basename(path), tris, "triangoli", os.path.getsize(path) // 1024, "KB")


def surface(o):
    """Per appoggiare i pezzi sulla pelle: (x, y) dell'app -> punto e normale davanti."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.transform(o.matrix_world)
    tree = BVHTree.FromBMesh(bm)
    bm.free()

    def front(x, y, lift=0.0):
        hit = tree.ray_cast(P(x, y, 3), Vector((0, 1, 0)))
        if hit[0] is None:
            hit = tree.find_nearest(P(x, y, 0.3))
        return hit[0] + hit[1] * lift, hit[1]

    front.tree = tree
    return front


def preview(path, centre, size, angles=(0, 40, 90, 180), res=560):
    """Anteprima da più lati: una PNG per lato."""
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.view_settings.view_transform = "Standard"
    if not sc.world:
        sc.world = bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    bg = next(n for n in sc.world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.62, 0.72, 0.86, 1)
    bg.inputs[1].default_value = 0.75
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle = 2.6, 0.3
    for o in (cam, sun):
        sc.collection.objects.link(o)
    sc.camera = cam
    cam.data.type, cam.data.ortho_scale = "ORTHO", size
    sc.render.resolution_x = sc.render.resolution_y = res
    for i, a in enumerate(angles):
        r = math.radians(a)
        cam.location = P(*centre) + Vector((math.sin(r), -math.cos(r), 0)) * 6
        cam.rotation_euler = (math.pi / 2, 0, r)
        sun.rotation_euler = (math.radians(48), 0, r + 0.55)
        sc.render.filepath = f"{path}_{i}.png"
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)
    bpy.data.objects.remove(sun)


def image_material(name, path, rough=0.9):
    """Stoffa stampata: immagine (con le UV del pezzo) per il colore dei vertici, che porta l'ombra (base bianca)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Roughness"].default_value = rough
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(path)
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    return m


def run_testa(pieces):
    """Riga di comando dei file di pezzi per la testa: -- <uscita> <anteprime|-> [pezzo …]"""
    args = sys.argv[sys.argv.index("--") + 1 :]
    dest, shots, wanted = args[0], args[1], args[2:] or list(pieces)
    reset()
    head = next(o for o in load("head") if o.type == "MESH")
    head["testa"] = 1
    skin = surface(head)
    made = {}
    for name in wanted:
        objs = pieces[name](skin)
        solid = [o for o in objs if o.name.split(".")[0] != "lenti"]
        bake_ao(solid, [head] + [o for o in solid], distance=0.25)
        export(objs, os.path.join(dest, f"{name}.glb"))
        made[name] = objs
        if shots != "-":
            for n, os_ in made.items():
                for o in os_:
                    o.hide_render = n != name
            preview(os.path.join(shots, name), (0, 0.08, 0), 1.5)
    if shots != "-" and len(made) > 1:
        for os_ in made.values():
            for o in os_:
                o.hide_render = False
        preview(os.path.join(shots, "tutti"), (0, 0.08, 0), 1.5)
