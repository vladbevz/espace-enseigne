# Ролик «L'atelier» (10,5 с, 24 fps): аркуш алюмінію -> фрезерування -> згин -> зварювання -> LED -> готова літера.
# Усе змодельовано тут; це 3D-рендер, а не зйомка, і на сайті він так і підписаний.
import sys, importlib, math, random
sys.path.insert(0, r"e:/Dev/espace-enseigne/blender")
exec(open(r"e:/Dev/espace-enseigne/blender/build_letter.py", encoding="utf-8").read(), {"__name__": "__main__"})
import lib
from lib import *
import bpy, bmesh
from mathutils import Vector, Euler

random.seed(3)
SIZE = 1.75   # той самий кегль, що й у build_letter.py
scn = bpy.context.scene
W = collection("Workshop")
L = bpy.data.collections["Letter"]

FPS = 24
scn.render.fps = FPS
scn.frame_start, scn.frame_end = 1, 252
SHOTS = dict(sheet=(1, 36), mill=(37, 96), bend=(97, 140), weld=(141, 184), led=(185, 216), done=(217, 252))

def key(obj, path, frame, value, index=-1):
    if index >= 0:
        getattr(obj, path)[index] = value
    else:
        setattr(obj, path, value)
    obj.keyframe_insert(data_path=path, frame=frame, index=index)

def emissive(name, color, strength):
    return mat(name, (0.02, 0.02, 0.02), 0.5, emit=color, emit_strength=strength)

m_conc = mat("W_Concrete", (0.09, 0.085, 0.08), 0.6)
m_wall = mat("W_Wall", (0.07, 0.065, 0.06), 0.9)
m_steel = mat("W_Steel", (0.5, 0.5, 0.5), 0.35, 1.0)
m_paint = mat("W_MachineGreen", (0.04, 0.13, 0.1), 0.45, 0.2)
m_paint2 = mat("W_MachineAmber", (0.55, 0.3, 0.05), 0.45, 0.2)
m_dark = mat("W_Dark", (0.02, 0.02, 0.02), 0.5, 0.5)
m_sheet = mat("W_AluSheet", (0.82, 0.82, 0.8), 0.22, 1.0)
m_lamp = emissive("W_Lamp", (1.0, 0.72, 0.42), 12.0)
m_cut = emissive("W_Cut", (1.0, 0.55, 0.2), 25.0)

# ---------- пол, стіна з профнастилу, підвісні лампи ----------
b = Builder("W_room")
b.quad([Vector((-8, -10, 0)), Vector((34, -10, 0)), Vector((34, 12, 0)), Vector((-8, 12, 0))], m_conc)
for i in range(170):
    x = -8 + i * 0.25
    b.box(x, 6, 3.5, 0.12, 0.06, 7, m_wall)
    b.box(x + 0.125, 6.05, 3.5, 0.13, 0.04, 7, m_wall)
b.finish(W)
lb = Builder("W_lamps")
for x in (-1.5, 2.5, 7.5, 13.5, 19.5, 24):
    for y in (-1.5, 2.5):
        lb.box(x, y, 4.2, 0.5, 0.5, 0.06, m_dark)
        lb.box(x, y, 4.16, 0.42, 0.42, 0.02, m_lamp)
        lb.box(x, y, 5.5, 0.02, 0.02, 2.6, m_dark)
lb.finish(W)
for x in (-1.5, 2.5, 7.5, 13.5, 19.5, 24):
    ld = bpy.data.lights.new("W_area_%s" % x, "AREA")
    ld.energy = 260; ld.size = 0.8; ld.color = (1.0, 0.78, 0.55)
    lo = bpy.data.objects.new(ld.name, ld); W.objects.link(lo)
    lo.location = (x, 0.5, 4.0)

# ---------- 1–2. ЧПК-стіл 3,80 × 2,20 м з порталом ----------
cnc = Builder("W_cnc")
cnc.box(0, 0, 0.42, 3.8, 2.2, 0.84, m_paint)                 # станина
cnc.box(0, 0, 0.86, 3.7, 2.1, 0.04, m_dark)                  # вакуумний стіл
for i in range(18):
    cnc.box(-1.8 + i * 0.212, 0, 0.881, 0.01, 2.08, 0.002, m_steel)
for sx in (-1, 1):
    cnc.box(sx * 1.95, 0, 0.95, 0.1, 2.3, 0.12, m_steel)      # рейки
cnc.finish(W)
gantry = Builder("W_gantry")
gantry.box(0, 0.24, 1.55, 4.2, 0.28, 0.3, m_paint2)   # балка порталу трохи позаду шпинделя
for sx in (-1, 1):
    gantry.box(sx * 2.0, 0.24, 1.2, 0.18, 0.4, 0.75, m_paint2)
g_ob = gantry.finish(W, origin=(0, 0, 1.2))
carr = Builder("W_spindle")
carr.box(0, -0.22, 1.5, 0.32, 0.16, 0.5, m_dark)
carr.cylinder_z(0, -0.22, 1.05, 1.27, 0.07, m_steel, 16)
carr.cylinder_z(0, -0.22, 0.9, 1.05, 0.012, m_steel, 8)
sp_ob = carr.finish(W, origin=(0, -0.22, 0.9))

sheet = Builder("W_sheet")
sheet.box(0, 0, 0.0015, 2.0, 1.25, 0.003, m_sheet)
sh_ob = sheet.finish(W, origin=(0, 0, 0))
key(sh_ob, "location", 1, Vector((-3.2, 0, 0.885)))
key(sh_ob, "location", 30, Vector((0, 0, 0.885)))

# контур літери, що «вирізається» світною лінією
cu = bpy.data.curves.new("W_cut_text", "FONT")
cu.body = "B"; cu.font = font(); cu.size = SIZE; cu.align_x = "CENTER"; cu.align_y = "CENTER"
tmp = bpy.data.objects.new("W_cut_tmp", cu); W.objects.link(tmp)
bpy.ops.object.select_all(action="DESELECT")
tmp.select_set(True); bpy.context.view_layer.objects.active = tmp
bpy.ops.object.convert(target="CURVE")
cut = bpy.context.view_layer.objects.active
cut.name = "W_cut"
cut.data.dimensions = "3D"
cut.data.bevel_depth = 0.006
cut.data.materials.clear(); cut.data.materials.append(m_cut)
cut.location = (0, 0, 0.892)
cut.data.bevel_factor_mapping_end = "SPLINE"
cut.data.bevel_factor_end = 0.0
cut.data.keyframe_insert("bevel_factor_end", frame=44)
cut.data.bevel_factor_end = 1.0
cut.data.keyframe_insert("bevel_factor_end", frame=92)
# шпиндель біжить по тому ж контуру
cut.data.use_path = True
cut.data.path_duration = 100
fp = sp_ob.constraints.new("FOLLOW_PATH")
fp.target = cut
fp.use_curve_follow = False
fp.use_fixed_location = True
fp.offset_factor = 0.0
fp.keyframe_insert("offset_factor", frame=44)
fp.offset_factor = 1.0
fp.keyframe_insert("offset_factor", frame=92)
sp_ob.location = (0, 0, 0.012)
cl = g_ob.constraints.new("COPY_LOCATION")
cl.target = sp_ob; cl.use_x = False; cl.use_z = False
# стружка-іскри біля фрези
spark_m = emissive("W_Spark", (1.0, 0.55, 0.15), 40.0)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.0035, segments=6, ring_count=4, location=(0, 0, -50))
spark = bpy.context.active_object; spark.name = "W_spark_inst"; spark.data.materials.append(spark_m)
spark.scale = (1, 1, 3)

def sparks(name, loc, frame0, frame1, count, speed, parent=None):
    bpy.ops.mesh.primitive_ico_sphere_add(radius=0.02, subdivisions=1, location=loc)
    em = bpy.context.active_object; em.name = name
    em.hide_render = False
    if parent:
        em.parent = parent
        em.location = loc
    ps = em.modifiers.new(name + "_ps", "PARTICLE_SYSTEM").particle_system.settings
    ps.count = count; ps.frame_start = frame0; ps.frame_end = frame1; ps.lifetime = 14; ps.lifetime_random = 0.6
    ps.normal_factor = speed; ps.factor_random = speed * 0.8
    ps.render_type = "OBJECT"; ps.instance_object = spark; ps.particle_size = 1.0; ps.size_random = 0.5
    ps.use_rotations = True; ps.rotation_mode = "VEL"
    ps.effector_weights.gravity = 1.0
    em.show_instancer_for_render = False
    em.show_instancer_for_viewport = False
    return em

mill_sparks = sparks("W_mill_sparks", (0, 0, 0), 44, 92, 260, 0.9, parent=None)
cl2 = mill_sparks.constraints.new("COPY_LOCATION"); cl2.target = sp_ob

# ---------- 3. Листозгинальний прес (presse plieuse) ----------
PX = 8.0
pr = Builder("W_press")
for sx in (-1, 1):
    pr.box(PX + sx * 1.6, 0.3, 1.4, 0.25, 1.4, 2.8, m_paint)          # бокові станини
pr.box(PX, 0.0, 0.45, 3.1, 0.45, 0.9, m_paint)                        # нижня балка
pr.box(PX, -0.05, 0.94, 3.0, 0.12, 0.08, m_steel)                     # матриця
pr.box(PX, 0.3, 2.65, 3.4, 0.9, 0.3, m_paint)                         # верх
pr.box(PX - 1.2, -0.45, 2.0, 0.4, 0.06, 0.25, m_dark)                 # пульт
pr.box(PX - 1.2, -0.48, 2.0, 0.3, 0.01, 0.15, emissive("W_Screen", (0.9, 0.6, 0.25), 4.0))
pr.finish(W)
ram = Builder("W_ram")
ram.box(PX, 0.0, 1.85, 3.0, 0.3, 0.7, m_paint)
ram.box(PX, -0.05, 1.42, 2.95, 0.05, 0.16, m_steel)                   # пуансон
ram_ob = ram.finish(W, origin=(PX, 0, 1.85))
key(ram_ob, "location", 100, Vector((PX, 0, 1.85)))
key(ram_ob, "location", 112, Vector((PX, 0, 1.62)))
key(ram_ob, "location", 128, Vector((PX, 0, 1.55)))
key(ram_ob, "location", 138, Vector((PX, 0, 1.8)))
for half, sgn in (("A", -1), ("B", 1)):
    s = Builder("W_strip" + half)
    s.box(PX, sgn * 0.09 - 0.05, 0.0, 2.2, 0.18, 0.003, m_sheet)
    o = s.finish(W, origin=(PX, -0.05, 0.0))
    o.location = (PX, -0.05, 0.98)
    key(o, "rotation_euler", 112, Euler((0, 0, 0)))
    key(o, "rotation_euler", 128, Euler((sgn * math.radians(48), 0, 0)))

# ---------- 4. Зварювання корпусу літери ----------
WX = 14.0
wt = Builder("W_weldtable")
wt.box(WX, 0, 0.42, 1.8, 1.2, 0.84, m_dark)
wt.box(WX, 0, 0.86, 1.8, 1.2, 0.04, m_steel)
wt.finish(W)
chant = bpy.data.objects["LAYER_chant"]
chant_w = chant.copy(); chant_w.data = chant.data.copy(); chant_w.name = "W_chant_weld"
W.objects.link(chant_w)
for mo in list(chant_w.modifiers):
    pass
chant_w.location = (WX, 0, 0.88 + 0.07)
chant_w.rotation_euler = (math.radians(-90), 0, 0)  # лежить дном донизу
torch = Builder("W_torch")
torch.cylinder_z(0, 0, 0.0, 0.32, 0.02, m_dark, 10)
torch.cylinder_z(0, 0, -0.06, 0.0, 0.012, m_steel, 10)
t_ob = torch.finish(W, origin=(0, 0, -0.06))
t_ob.location = (WX + 0.15, -0.36, 1.06)
t_ob.rotation_euler = (math.radians(35), math.radians(-20), 0)
key(t_ob, "location", 141, Vector((WX + 0.2, -0.38, 1.08)))
key(t_ob, "location", 184, Vector((WX - 0.12, -0.38, 1.08)))
arc_m = emissive("W_Arc", (0.75, 0.85, 1.0), 60.0)
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.012, location=(0, 0, 0))
arc = bpy.context.active_object; arc.name = "W_arc"; arc.data.materials.append(arc_m)
arc.parent = t_ob; arc.location = (0, 0, -0.07)
al = bpy.data.lights.new("W_arc_light", "POINT"); al.energy = 120; al.color = (0.75, 0.85, 1.0); al.shadow_soft_size = 0.02
alo = bpy.data.objects.new("W_arc_light", al); W.objects.link(alo); alo.parent = t_ob; alo.location = (0, 0, -0.08)
# мерехтіння дуги (звичайне, не стробоскоп: рендер, а не інтерфейс)
for f in range(141, 185, 2):
    al.energy = 60 + random.random() * 140
    al.keyframe_insert("energy", frame=f)
weld_sparks = sparks("W_weld_sparks", (0, 0, -0.07), 141, 182, 500, 1.6, parent=t_ob)

# ---------- 5–6. Монтаж LED і готова літера на верстаті ----------
BX = 20.0
bench = bpy.data.objects["BENCH"]
bench.hide_viewport = False; bench.hide_render = False
bench.location = (BX, 0, 0)
for n in ("LAYER_face", "LAYER_chant", "LAYER_leds", "LAYER_alim", "LAYER_entretoises"):
    o = bpy.data.objects[n]
    o.location = (BX, 0, 0.9 + 0.075)
    o.rotation_euler = (math.radians(-90), 0, 0)   # літера лежить лицем угору
bpy.data.objects["LAYER_alim"].hide_render = True
bpy.data.objects["LAYER_entretoises"].hide_render = True
# LED загоряються рядами: поріг по Z літери анімований
led_m = bpy.data.materials["M_L_Led"]
nt = led_m.node_tree
bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
tc = nt.nodes.new("ShaderNodeTexCoord")
sep = nt.nodes.new("ShaderNodeSeparateXYZ")
cmp_ = nt.nodes.new("ShaderNodeMath"); cmp_.operation = "GREATER_THAN"
mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = 14.0
nt.links.new(tc.outputs["Object"], sep.inputs[0])
nt.links.new(sep.outputs["Z"], cmp_.inputs[0])
nt.links.new(cmp_.outputs[0], mul.inputs[0])
nt.links.new(mul.outputs[0], bsdf.inputs["Emission Strength"])
# згаслий модуль — темний, інакше на білій платі не видно, що ряди загоряються
bsdf.inputs["Base Color"].default_value = (0.05, 0.045, 0.04, 1)
thr = cmp_.inputs[1]
thr.default_value = 0.6
thr.keyframe_insert("default_value", frame=188)
thr.default_value = -0.6
thr.keyframe_insert("default_value", frame=212)
face = bpy.data.objects["LAYER_face"]
face_m = bpy.data.materials["M_L_Face"]
fb_ = next(n for n in face_m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
face.hide_render = True
face.keyframe_insert("hide_render", frame=216)
face.hide_render = False
face.keyframe_insert("hide_render", frame=217)
key(face, "location", 217, Vector((BX, 0, 1.4)))
key(face, "location", 226, Vector((BX, 0, 0.9 + 0.075)))
fb_.inputs["Emission Strength"].default_value = 0.0
fb_.inputs["Emission Strength"].keyframe_insert("default_value", frame=226)
fb_.inputs["Emission Strength"].default_value = 6.0
fb_.inputs["Emission Strength"].keyframe_insert("default_value", frame=238)
ll = bpy.data.lights.new("W_letter_glow", "AREA"); ll.energy = 0; ll.size = 0.7; ll.color = (1.0, 0.78, 0.5)
llo = bpy.data.objects.new("W_letter_glow", ll); W.objects.link(llo); llo.location = (BX, 0, 1.25)
llo.rotation_euler = (math.radians(180), 0, 0)
ll.keyframe_insert("energy", frame=226)
ll.energy = 90
ll.keyframe_insert("energy", frame=238)

# ---------- камери: по одній на план, перемикання маркерами ----------
def camera(name, frames, p0, p1, t0, t1, lens=40):
    cd = bpy.data.cameras.new(name); cd.lens = lens
    cd.dof.use_dof = True; cd.dof.aperture_fstop = 2.8
    co = bpy.data.objects.new(name, cd); W.objects.link(co)
    tg = bpy.data.objects.new(name + "_target", None); W.objects.link(tg)
    cd.dof.focus_object = tg
    tc_ = co.constraints.new("TRACK_TO"); tc_.target = tg; tc_.track_axis = "TRACK_NEGATIVE_Z"; tc_.up_axis = "UP_Y"
    key(co, "location", frames[0], Vector(p0)); key(co, "location", frames[1], Vector(p1))
    key(tg, "location", frames[0], Vector(t0)); key(tg, "location", frames[1], Vector(t1))
    m = scn.timeline_markers.new(name, frame=frames[0]); m.camera = co
    return co

camera("CAM_sheet", SHOTS["sheet"], (-2.6, -2.6, 1.7), (-1.6, -2.4, 1.5), (-1.0, 0, 0.9), (0, 0, 0.88), 35)
camera("CAM_mill", SHOTS["mill"], (0.9, -1.3, 1.45), (0.6, -1.0, 1.25), (0.0, 0.05, 0.9), (0.0, 0.0, 0.9), 45)
camera("CAM_bend", SHOTS["bend"], (PX + 1.5, -2.1, 1.85), (PX + 1.1, -1.8, 1.7), (PX + 0.2, -0.05, 1.0), (PX, -0.05, 1.0), 32)
camera("CAM_weld", SHOTS["weld"], (WX + 0.7, -0.9, 1.35), (WX + 0.45, -0.75, 1.3), (WX, 0, 0.98), (WX - 0.05, 0, 0.98), 50)
camera("CAM_led", SHOTS["led"], (BX + 0.02, -0.05, 2.25), (BX + 0.02, -0.03, 1.95), (BX, 0, 0.96), (BX, 0, 0.96), 40)
camera("CAM_done", SHOTS["done"], (BX + 0.55, -0.95, 1.4), (BX + 0.85, -1.45, 1.65), (BX, 0, 0.97), (BX, 0, 0.97), 40)

# ---------- ключове світло для кожного плану (верх преса перекриває стельові лампи) ----------
def key_light(name, loc, target, energy, size=1.2, color=(1.0, 0.8, 0.6)):
    ld = bpy.data.lights.new(name, "AREA"); ld.energy = energy; ld.size = size; ld.color = color
    lo = bpy.data.objects.new(name, ld); W.objects.link(lo); lo.location = loc
    tg = bpy.data.objects.new(name + "_t", None); W.objects.link(tg); tg.location = target
    c = lo.constraints.new("TRACK_TO"); c.target = tg; c.track_axis = "TRACK_NEGATIVE_Z"; c.up_axis = "UP_Y"
    return lo

key_light("K_mill", (1.6, -1.9, 2.4), (0, 0, 0.9), 160)
key_light("K_mill_rim", (-2.2, 1.6, 1.8), (0, 0, 0.9), 90, 2.0, (0.9, 0.75, 0.6))
key_light("K_bend", (PX + 0.7, -1.9, 1.9), (PX, -0.05, 1.0), 180)
key_light("K_bend_back", (PX - 0.6, 1.2, 1.4), (PX, -0.05, 1.0), 70, 1.5, (1.0, 0.6, 0.3))
key_light("K_weld", (WX + 1.0, -1.2, 2.0), (WX, 0, 0.95), 60)
key_light("K_led", (BX + 0.8, -0.8, 2.3), (BX, 0, 0.95), 50)
# кромка «B» на столі верстата за вирізом не потрібна — ховаємо до початку фрезерування
cut.hide_render = True; cut.keyframe_insert("hide_render", frame=43)
cut.hide_render = False; cut.keyframe_insert("hide_render", frame=44)
# метал менш дзеркальний, щоб не «чорнів» у темному цеху
for mn in ("W_AluSheet",):
    bs = next(n for n in bpy.data.materials[mn].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bs.inputs["Roughness"].default_value = 0.38
    bs.inputs["Metallic"].default_value = 0.75

# ---------- світ і рендер ----------
world = scn.world or bpy.data.worlds.new("World")
scn.world = world
try:
    world.use_nodes = True
except Exception:
    pass
bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs[0].default_value = (0.05, 0.038, 0.028, 1)
bg.inputs[1].default_value = 1.0

try:
    scn.render.engine = "BLENDER_EEVEE"
except TypeError as e:
    print("engine:", e)
ee = scn.eevee
for attr, val in (("taa_render_samples", 20), ("use_raytracing", False), ("use_shadows", True)):
    if hasattr(ee, attr):
        setattr(ee, attr, val)
scn.render.resolution_x, scn.render.resolution_y = 1280, 800
scn.render.resolution_percentage = 100
scn.view_settings.view_transform = "AgX"
try:
    scn.view_settings.look = "AgX - Medium High Contrast"
except Exception:
    pass
scn.render.filepath = r"e:/Dev/espace-enseigne/blender/render/atelier_"
scn.render.image_settings.file_format = "PNG"
scn.frame_set(60)
bpy.ops.wm.save_as_mainfile(filepath=r"e:/Dev/espace-enseigne/blender/atelier.blend")
print("atelier ready")

# різ по черзі (контур, потім отвори): bevel_factor працює лише на незамкнених сплайнах
exec(open(r"e:/Dev/espace-enseigne/blender/fix_cut.py", encoding="utf-8").read())
