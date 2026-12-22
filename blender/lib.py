# Допоміжні функції для процедурного моделювання в Blender (bpy + bmesh).
# Уся геометрія будується у світових координатах (метри, Z вгору, фасади дивляться в -Y).
import bpy
import bmesh
import math
from mathutils import Vector, Matrix

ROOT = r"e:/Dev/espace-enseigne"
FONT_PATH = ROOT + "/public/fonts/BricolageDisplay.ttf"

# ---------- сцена ----------

def clear_scene():
    """Повністю очищає сцену, щоб скрипт можна було запускати повторно."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for b in list(coll):
            if b.users == 0:
                coll.remove(b)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def collection(name):
    c = bpy.data.collections.get(name)
    if not c:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c


# ---------- матеріали ----------

def mat(name, color=(0.5, 0.5, 0.5), rough=0.8, metal=0.0, emit=None, emit_strength=0.0, alpha=1.0):
    """Створює або повертає Principled-матеріал. Three.js потім підмінює їх за назвою."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit is not None:
        bsdf.inputs["Emission Color"].default_value = (*emit, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
    m.diffuse_color = (*color, 1.0)
    return m


# ---------- накопичувач геометрії ----------

class Builder:
    """Збирає багато простих примітивів в один bmesh, щоб на фасад було мало draw calls."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.mats = []

    def _mi(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def box(self, cx, cy, cz, sx, sy, sz, m, uv_scale=1.0, skip=()):
        """Паралелепіпед за центром і розмірами. skip — які грані не створювати ('-y', '+z' ...)."""
        hx, hy, hz = sx / 2, sy / 2, sz / 2
        v = [Vector((cx + dx * hx, cy + dy * hy, cz + dz * hz)) for dx in (-1, 1) for dy in (-1, 1) for dz in (-1, 1)]
        # індекси вершин: (dx,dy,dz) -> i = ((dx>0)*4 + (dy>0)*2 + (dz>0))
        def V(dx, dy, dz):
            return v[(dx > 0) * 4 + (dy > 0) * 2 + (dz > 0)]
        faces = {
            "-y": [V(-1, -1, -1), V(1, -1, -1), V(1, -1, 1), V(-1, -1, 1)],
            "+y": [V(1, 1, -1), V(-1, 1, -1), V(-1, 1, 1), V(1, 1, 1)],
            "-x": [V(-1, 1, -1), V(-1, -1, -1), V(-1, -1, 1), V(-1, 1, 1)],
            "+x": [V(1, -1, -1), V(1, 1, -1), V(1, 1, 1), V(1, -1, 1)],
            "+z": [V(-1, -1, 1), V(1, -1, 1), V(1, 1, 1), V(-1, 1, 1)],
            "-z": [V(-1, 1, -1), V(1, 1, -1), V(1, -1, -1), V(-1, -1, -1)],
        }
        mi = self._mi(m)
        for key, pts in faces.items():
            if key in skip:
                continue
            self.quad(pts, mi, uv_scale)

    def quad(self, pts, mi, uv_scale=1.0, uvs=None):
        verts = [self.bm.verts.new(p) for p in pts]
        f = self.bm.faces.new(verts)
        f.material_index = mi if isinstance(mi, int) else self._mi(mi)
        f.normal_update()
        n = f.normal
        for i, loop in enumerate(f.loops):
            if uvs:
                loop[self.uv].uv = uvs[i]
            else:
                loop[self.uv].uv = world_uv(loop.vert.co, n, uv_scale)
        return f

    def plane_y(self, x0, x1, z0, z1, y, m, facing=-1, uv01=False):
        """Вертикальна площина в площині XZ (для екранів, вітрин, наліпок). facing=-1 — дивиться в -Y."""
        if facing < 0:
            pts = [Vector((x0, y, z0)), Vector((x1, y, z0)), Vector((x1, y, z1)), Vector((x0, y, z1))]
            uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
        else:
            pts = [Vector((x1, y, z0)), Vector((x0, y, z0)), Vector((x0, y, z1)), Vector((x1, y, z1))]
            uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
        return self.quad(pts, self._mi(m), 1.0, uvs if uv01 else None)

    def cylinder_z(self, cx, cy, z0, z1, r, m, seg=10):
        mi = self._mi(m)
        ring0 = [Vector((cx + r * math.cos(a), cy + r * math.sin(a), z0)) for a in [i * 2 * math.pi / seg for i in range(seg)]]
        ring1 = [Vector((p.x, p.y, z1)) for p in ring0]
        for i in range(seg):
            j = (i + 1) % seg
            self.quad([ring0[i], ring0[j], ring1[j], ring1[i]], mi)
        verts = [self.bm.verts.new(p) for p in ring1]
        f = self.bm.faces.new(verts)
        f.material_index = mi

    def finish(self, coll, origin=None):
        me = bpy.data.meshes.new(self.name)
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=0.0005)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        for p in me.polygons:
            p.use_smooth = False
        ob = bpy.data.objects.new(self.name, me)
        coll.objects.link(ob)
        if origin is not None:
            set_origin(ob, Vector(origin))
        return ob


def world_uv(co, n, s=1.0):
    """Кубічна проєкція UV у світовому масштабі: 1 UV = s метрів. Текстури тайляться однаково на всіх фасадах."""
    ax = max(range(3), key=lambda i: abs(n[i]))
    if ax == 0:
        return (co.y / s * (1 if n.x > 0 else -1), co.z / s)
    if ax == 1:
        return (co.x / s * (-1 if n.y > 0 else 1), co.z / s)
    return (co.x / s, co.y / s)


def set_origin(ob, world_point):
    """Переносить pivot об'єкта в задану точку, не зсуваючи геометрію."""
    offset = world_point - ob.location
    ob.data.transform(Matrix.Translation(-offset))
    ob.location = world_point


# ---------- текст ----------

_font = None

def font():
    global _font
    if _font is None:
        _font = bpy.data.fonts.load(FONT_PATH, check_existing=True)
    return _font


def text_mesh(name, body, size, extrude, coll, face_mat, side_mat, align="CENTER", bevel=0.0, back_mat=None):
    """Об'ємний текст -> меш. Лицьові грані (нормаль у -Y після повороту) отримують face_mat."""
    cu = bpy.data.curves.new(name + "_curve", "FONT")
    cu.body = body
    cu.font = font()
    cu.size = size
    cu.extrude = extrude
    cu.bevel_depth = bevel
    cu.align_x = align
    cu.align_y = "BOTTOM_BASELINE"
    cu.resolution_u = 6
    tmp = bpy.data.objects.new(name + "_tmp", cu)
    coll.objects.link(tmp)
    # Текст лежить у XY; ставимо вертикально, лицем у -Y
    tmp.rotation_euler = (math.radians(90), 0, 0)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    me.transform(tmp.matrix_world)
    bpy.data.objects.remove(tmp, do_unlink=True)
    bpy.data.curves.remove(cu)
    me.materials.clear()
    me.materials.append(side_mat)
    me.materials.append(face_mat)
    if back_mat:
        me.materials.append(back_mat)
    for p in me.polygons:
        if p.normal.y < -0.9:
            p.material_index = 1
        elif back_mat and p.normal.y > 0.9:
            p.material_index = 2
        else:
            p.material_index = 0
    # UV лиця 0..1 по габариту тексту (щоб шейдер міг робити градієнти/заливку)
    xs = [v.co.x for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    x0, x1, z0, z1 = min(xs), max(xs), min(zs), max(zs)
    uvl = me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uvl.data[li].uv = ((co.x - x0) / max(1e-6, x1 - x0), (co.z - z0) / max(1e-6, z1 - z0))
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


def text_tubes(name, body, size, radius, coll, m, align="CENTER"):
    """Неонові трубки: контури гліфів як криві з bevel -> меш."""
    cu = bpy.data.curves.new(name + "_curve", "FONT")
    cu.body = body
    cu.font = font()
    cu.size = size
    cu.align_x = align
    cu.align_y = "BOTTOM_BASELINE"
    cu.resolution_u = 4
    tmp = bpy.data.objects.new(name + "_tmp", cu)
    coll.objects.link(tmp)
    tmp.rotation_euler = (math.radians(90), 0, 0)
    bpy.context.view_layer.update()
    # Конвертуємо текст у криву, щоб дати їй об'єм трубки
    bpy.ops.object.select_all(action="DESELECT")
    tmp.select_set(True)
    bpy.context.view_layer.objects.active = tmp
    bpy.ops.object.convert(target="CURVE")
    crv = bpy.context.view_layer.objects.active
    crv.data.dimensions = "3D"   # лише 3D-крива дає повну круглу трубку
    crv.data.fill_mode = "FULL"
    crv.data.bevel_depth = radius
    crv.data.bevel_resolution = 2
    crv.data.extrude = 0.0
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(crv.evaluated_get(dg))
    me.transform(crv.matrix_world)
    data = crv.data
    bpy.data.objects.remove(crv, do_unlink=True)
    try:
        bpy.data.curves.remove(data)
    except Exception:
        pass
    me.materials.clear()
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


def place(ob, dx=0, dy=0, dz=0):
    ob.data.transform(Matrix.Translation(Vector((dx, dy, dz))))
    return ob


def bounds(ob):
    xs = [v.co.x for v in ob.data.vertices]
    ys = [v.co.y for v in ob.data.vertices]
    zs = [v.co.z for v in ob.data.vertices]
    return (min(xs), max(xs), min(ys), max(ys), min(zs), max(zs))


def empty(name, loc, coll):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    e.empty_display_size = 0.3
    coll.objects.link(e)
    return e


def export_glb(path, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_extras=True,
        export_cameras=False,
        export_lights=False,
    )
