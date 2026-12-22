# Об'ємна літера «B» для секції «Anatomie d'une enseigne» (шари окремими об'єктами)
# і верстак із цеху, на який літера лягає в кінці секції.
import sys, importlib, math
sys.path.insert(0, r"e:/Dev/espace-enseigne/blender")
import lib
importlib.reload(lib)
from lib import *
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

clear_scene()
C = collection("Letter")

SIZE = 1.75          # кегль шрифту -> висота літери ~1.25 м
DEPTH = 0.14         # глибина корпусу (chant)

m_face = mat("M_L_Face", (0.95, 0.9, 0.82), 0.25, emit=(1.0, 0.8, 0.55), emit_strength=2.0, alpha=0.85)
m_alu = mat("M_L_Alu", (0.78, 0.78, 0.76), 0.32, 1.0)
m_back = mat("M_L_Back", (0.2, 0.2, 0.21), 0.6, 0.6)
m_led = mat("M_L_Led", (0.9, 0.9, 0.85), 0.3, emit=(1.0, 0.85, 0.6), emit_strength=6.0)
m_pcb = mat("M_L_Pcb", (0.9, 0.9, 0.88), 0.5)
m_wire = mat("M_L_Wire", (0.6, 0.06, 0.04), 0.5)
m_wire2 = mat("M_L_WireB", (0.03, 0.03, 0.03), 0.5)
m_psu = mat("M_L_Psu", (0.55, 0.56, 0.57), 0.35, 1.0)
m_label = mat("M_L_PsuLabel", (0.08, 0.08, 0.08), 0.6)
m_spacer = mat("M_L_Spacer", (0.8, 0.8, 0.78), 0.25, 1.0)

# --- 1. Лицьова панель з плексигласу (тонка) ---
face = text_mesh("LAYER_face", "B", SIZE, 0.006, C, m_face, m_face)
bx = bounds(face)
cx, cz = (bx[0] + bx[1]) / 2, (bx[4] + bx[5]) / 2
place(face, -cx, 0, -cz)
face.data.transform(__import__("mathutils").Matrix.Translation(Vector((0, -DEPTH / 2 - 0.006, 0))))

# --- 2. Chant en aluminium: бічні стінки + дно (один «короб») ---
ch = text_mesh("LAYER_chant", "B", SIZE, DEPTH / 2, C, m_back, m_alu, back_mat=m_back)
place(ch, -cx, 0, -cz)
bm = bmesh.new(); bm.from_mesh(ch.data)
# прибираємо лицьові грані: короб відкритий спереду, там стоїть плексиглас
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y < -0.9], context="FACES_ONLY")
for f in bm.faces:
    if abs(f.normal.y) < 0.9:
        f.material_index = 1  # стінки — алюміній
bm.to_mesh(ch.data); bm.free()
sol = ch.modifiers.new("solid", "SOLIDIFY")
sol.thickness = 0.008
sol.offset = 1

# --- 3. Modules LED: модулі всередині контуру + дроти по рядах ---
flat = text_mesh("TMP_flat", "B", SIZE, 0.0, C, m_face, m_face)
place(flat, -cx, 0, -cz)
bvh = BVHTree.FromObject(flat, bpy.context.evaluated_depsgraph_get())
fb = bounds(flat)
lb = Builder("LAYER_leds")
pitch_x, pitch_z = 0.085, 0.072
y_led = DEPTH / 2 - 0.02
z = fb[4] + 0.06
rows = 0
count = 0
while z < fb[5] - 0.04:
    xs = []
    x = fb[0] + 0.06
    while x < fb[1] - 0.04:
        # модуль ставимо лише там, де вся плата всередині літери
        ok = all(bvh.ray_cast(Vector((x + dx, -1, z + dz)), Vector((0, 1, 0)))[0] is not None
                 for dx in (-0.035, 0.035) for dz in (-0.02, 0.02))
        if ok:
            xs.append(x)
            lb.box(x, y_led, z, 0.07, 0.008, 0.026, m_pcb)
            for k in (-0.018, 0, 0.018):
                lb.box(x + k, y_led - 0.007, z, 0.011, 0.006, 0.011, m_led)
            count += 1
        x += pitch_x
    # дріт уздовж ряду між сусідніми модулями
    for a, b_ in zip(xs, xs[1:]):
        if b_ - a < pitch_x * 1.5:
            lb.box((a + b_) / 2, y_led + 0.002, z + 0.008, b_ - a - 0.07, 0.004, 0.004, m_wire)
            lb.box((a + b_) / 2, y_led + 0.002, z - 0.008, b_ - a - 0.07, 0.004, 0.004, m_wire2)
    rows += 1
    z += pitch_z
leds = lb.finish(C)

def inside(x, z, r=0.03):
    return all(bvh.ray_cast(Vector((x + dx, -1, z + dz)), Vector((0, 1, 0)))[0] is not None
               for dx in (-r, 0, r) for dz in (-r, 0, r))

# точки кріплення стійок: кути й середина, але лише всередині контуру літери
spacer_pts = []
for (tx, tz) in [(-1, 1), (1, 1), (-1, -1), (1, -1), (-1, 0), (1, 0)]:
    best = None
    for k in range(60):
        x = tx * (0.3 - k * 0.005)
        z = tz * (0.4 - k * 0.006)
        if inside(x, z):
            best = (x, z); break
    if best and all((best[0] - p[0]) ** 2 + (best[1] - p[1]) ** 2 > 0.02 for p in spacer_pts):
        spacer_pts.append(best)
stem_x = min(p[0] for p in spacer_pts)
bpy.data.objects.remove(flat, do_unlink=True)
print("LED modules:", count, "rows:", rows)

# --- 4. Alimentation: блок живлення за коробом ---
pb = Builder("LAYER_alim")
pb.box(0.0, DEPTH / 2 + 0.06, -0.05, 0.34, 0.05, 0.12, m_psu)
for k in range(9):  # ребра охолодження
    pb.box(-0.15 + k * 0.0375, DEPTH / 2 + 0.088, -0.05, 0.012, 0.008, 0.115, m_psu)
pb.box(0.0, DEPTH / 2 + 0.034, -0.05, 0.2, 0.002, 0.06, m_label)
pb.box(-0.19, DEPTH / 2 + 0.06, -0.05, 0.04, 0.03, 0.03, m_wire2)
pb.box(-0.19, DEPTH / 2 + 0.06, -0.05, 0.04, 0.03, 0.03, m_wire2)
pb.box(stem_x + 0.02, DEPTH / 2 + 0.03, 0.12, 0.012, 0.012, 0.3, m_wire)  # кабель уздовж стовбура літери
alim = pb.finish(C)

# --- 5. Entretoises de fixation: дистанційні стійки до стіни ---
sb = Builder("LAYER_entretoises")
print("spacers:", spacer_pts)
for (x, z) in spacer_pts:
    # циліндр уздовж Y: будуємо вздовж Z і повертаємо координати
    seg = 12; r = 0.018; y0 = DEPTH / 2 + 0.005; y1 = DEPTH / 2 + 0.16
    ring0 = [Vector((x + r * math.cos(t * 2 * math.pi / seg), y0, z + r * math.sin(t * 2 * math.pi / seg))) for t in range(seg)]
    ring1 = [Vector((p.x, y1, p.z)) for p in ring0]
    for i in range(seg):
        j = (i + 1) % seg
        sb.quad([ring0[j], ring0[i], ring1[i], ring1[j]], m_spacer)
    sb.box(x, y1 + 0.004, z, 0.06, 0.008, 0.06, m_spacer)   # фланець
spacers = sb.finish(C)

# --- верстак (cтіл у цеху) ---
m_top = mat("M_Bench_Top", (0.12, 0.12, 0.12), 0.45, 0.8)
m_leg = mat("M_Bench_Leg", (0.05, 0.16, 0.12), 0.5, 0.3)
m_wood = mat("M_Bench_Wood", (0.35, 0.25, 0.15), 0.8)
m_floor = mat("M_Workshop_Floor", (0.08, 0.08, 0.08), 0.55)
wb = Builder("BENCH")
W, Dp, H = 2.6, 1.3, 0.9
wb.box(0, 0, H - 0.03, W, Dp, 0.06, m_top)
for sx in (-1, 1):
    for sy in (-1, 1):
        wb.box(sx * (W / 2 - 0.08), sy * (Dp / 2 - 0.08), (H - 0.06) / 2, 0.07, 0.07, H - 0.06, m_leg)
    wb.box(sx * (W / 2 - 0.08), 0, 0.15, 0.06, Dp - 0.16, 0.05, m_leg)
wb.box(0, 0, 0.15, W - 0.16, 0.06, 0.05, m_leg)
wb.box(0, 0.1, 0.18, W - 0.3, Dp - 0.3, 0.025, m_wood)                     # нижня полиця
# лещата, рулетка, обрізки профілю — щоб стіл читався як робочий
wb.box(W / 2 - 0.3, -Dp / 2 + 0.15, H + 0.06, 0.18, 0.22, 0.12, m_leg)
wb.box(W / 2 - 0.3, -Dp / 2 + 0.02, H + 0.06, 0.22, 0.03, 0.1, m_top)
wb.box(-W / 2 + 0.35, Dp / 2 - 0.2, H + 0.01, 0.6, 0.12, 0.012, m_spacer)
wb.box(-W / 2 + 0.3, Dp / 2 - 0.35, H + 0.01, 0.45, 0.04, 0.03, m_spacer)
wb.cylinder_z(W / 2 - 0.25, Dp / 2 - 0.25, H, H + 0.04, 0.05, m_leg, 16)
wb.quad([Vector((-6, -5, 0)), Vector((6, -5, 0)), Vector((6, 5, 0)), Vector((-6, 5, 0))], m_floor)
bench = wb.finish(C)
bench.location.x = 0

layers = [face, ch, leds, alim, spacers]
# модифікатор solidify застосуємо під час експорту (export_apply=True)
export_glb(r"e:/Dev/espace-enseigne/public/models/letter.glb", layers + [bench])
print("exported")
