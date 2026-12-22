# Будує стилізовану нічну вулицю півдня Франції: 7 фасадів + 2 крайні будинки,
# бруківку, тротуари, ліхтарі-консолі та шість вигаданих вивісок.
# Запуск у Blender: exec(open(r"e:/Dev/espace-enseigne/blender/build_street.py", encoding="utf-8").read())
import sys, importlib, math, random
sys.path.insert(0, r"e:/Dev/espace-enseigne/blender")
import lib
importlib.reload(lib)
from lib import *
import bmesh
from mathutils import Vector

random.seed(7)
clear_scene()
C = collection("Street")

# ---------- матеріали (базові кольори; у Three.js підмінюються процедурними текстурами) ----------
M = dict(
    stone=mat("M_Stone", (0.56, 0.48, 0.38), 0.9),
    stone_pale=mat("M_StonePale", (0.66, 0.6, 0.5), 0.9),
    ochre=mat("M_Plaster_Ochre", (0.6, 0.38, 0.17), 0.95),
    rose=mat("M_Plaster_Rose", (0.58, 0.4, 0.33), 0.95),
    terra=mat("M_Plaster_Terra", (0.5, 0.24, 0.14), 0.95),
    sand=mat("M_Plaster_Sand", (0.62, 0.53, 0.38), 0.95),
    sh_sage=mat("M_Shutter_Sage", (0.26, 0.34, 0.27), 0.7),
    sh_blue=mat("M_Shutter_Slate", (0.26, 0.31, 0.33), 0.7),
    sh_olive=mat("M_Shutter_Olive", (0.33, 0.32, 0.18), 0.7),
    sh_grey=mat("M_Shutter_Grey", (0.42, 0.4, 0.37), 0.7),
    sh_oxblood=mat("M_Shutter_Oxblood", (0.3, 0.08, 0.06), 0.7),
    wood_ox=mat("M_Wood_Oxblood", (0.22, 0.04, 0.035), 0.55),
    wood_dark=mat("M_Wood_Dark", (0.07, 0.055, 0.045), 0.6),
    wood_green=mat("M_Wood_Green", (0.05, 0.12, 0.09), 0.55),
    iron=mat("M_Iron", (0.03, 0.03, 0.03), 0.5, 0.7),
    alu=mat("M_Alu", (0.75, 0.75, 0.74), 0.3, 1.0),
    glass=mat("M_Glass", (0.02, 0.025, 0.025), 0.04, 0.0),
    win_lit=mat("M_WinLit", (0.2, 0.15, 0.1), 0.9, emit=(1.0, 0.62, 0.3), emit_strength=1.0),
    win_dark=mat("M_WinDark", (0.03, 0.025, 0.02), 0.9),
    roof=mat("M_Roof", (0.42, 0.19, 0.11), 0.85),
    genoise=mat("M_Genoise", (0.5, 0.25, 0.14), 0.85),
    cobble=mat("M_Cobble", (0.16, 0.14, 0.12), 0.25),
    sidewalk=mat("M_Sidewalk", (0.42, 0.38, 0.33), 0.6),
    curb=mat("M_Curb", (0.5, 0.47, 0.42), 0.6),
    awn_stripe=mat("M_Awning_Stripe", (0.5, 0.1, 0.07), 0.9),
    awn_green=mat("M_Awning_Green", (0.12, 0.22, 0.15), 0.9),
    lantern=mat("M_Lantern", (0.3, 0.25, 0.15), 0.3, emit=(1.0, 0.7, 0.35), emit_strength=3.0),
    silhouette=mat("M_Silhouette", (0.05, 0.04, 0.035), 1.0),
    void_int=mat("M_Interior_Votre", (0.04, 0.035, 0.03), 0.95),
)

GH = 4.4      # висота першого (торгового) поверху
FH = 3.2      # висота житлового поверху
T = 0.45      # товщина фасадної стіни
DEPTH = 9.0   # глибина будинку (видно лише зверху й збоку)

statics = []   # об'єкти, що не змінюються
signs = []     # вивіски й інтерактивні частини


def interior_mats(key):
    return (mat("M_Interior_" + key, (0.32, 0.25, 0.18), 0.9),
            mat("M_InteriorLight_" + key, (0.9, 0.8, 0.6), 0.5, emit=(1.0, 0.8, 0.55), emit_strength=4.0))


def quoins(b, x, z0, z1, m, side):
    """Кутові камені (chaînes d'angle) — характерна деталь кам'яних будинків Німа."""
    z = z0
    big = True
    while z < z1 - 0.1:
        h = min(0.36, z1 - z)
        w = 0.62 if big else 0.4
        cx = x + side * w / 2
        b.box(cx, -0.03, z + h / 2, w, 0.06, h - 0.03, m, skip=("+y",))
        z += h
        big = not big


def window_column(b, wx, z0, ww, wh, spec, floor_idx, balcony, lit):
    """Віконний проріз з відкосами, склом, рамою, підвіконням, віконницями та, за потреби, балконом."""
    wall = spec["wall"]
    # скло й рама у глибині
    b.box(wx, 0.3, z0 + wh / 2, ww, 0.04, wh, M["glass"], skip=("+y",))
    fr = spec.get("frame", M["wood_dark"])
    b.box(wx, 0.27, z0 + wh / 2, 0.06, 0.05, wh, fr)
    b.box(wx, 0.27, z0 + wh * 0.62, ww, 0.05, 0.05, fr)
    # кімната за склом (освітлена чи темна)
    b.box(wx, 0.9, z0 + wh / 2, ww + 0.6, 0.05, wh + 0.4, M["win_lit"] if lit else M["win_dark"], skip=("+y",))
    # кам'яне підвіконня й перемичка
    b.box(wx, -0.06, z0 - 0.06, ww + 0.3, 0.2, 0.12, spec.get("trim", wall))
    if spec.get("keystone"):
        b.box(wx, -0.04, z0 + wh + 0.18, ww + 0.24, 0.1, 0.32, spec.get("trim", wall))
        b.box(wx, -0.08, z0 + wh + 0.2, 0.22, 0.12, 0.4, spec.get("trim", wall))
    # віконниці: відкриті (лежать на стіні) або зачинені (у прорізі)
    sh = spec.get("shutter")
    if sh is not None:
        closed = random.random() < spec.get("closed", 0.2) and not lit
        if closed:
            for s in (-1, 1):
                b.box(wx + s * ww / 4, 0.12, z0 + wh / 2, ww / 2 - 0.02, 0.05, wh - 0.04, sh)
        else:
            for s in (-1, 1):
                cx = wx + s * (ww / 2 + ww / 4 + 0.02)
                b.box(cx, -0.05, z0 + wh / 2, ww / 2, 0.05, wh, sh, skip=("+y",))
                for k in range(3):  # поперечки віконниці
                    b.box(cx, -0.085, z0 + 0.2 + k * (wh - 0.4) / 2, ww / 2 - 0.02, 0.025, 0.08, sh, skip=("+y",))
    # балкон із кованими ґратами
    if balcony:
        bw = ww + 0.7
        b.box(wx, -0.3, z0 - 0.08, bw, 0.6, 0.14, spec.get("trim", wall))
        b.box(wx, -0.58, z0 + 0.95, bw - 0.04, 0.04, 0.04, M["iron"])
        b.box(wx, -0.58, z0 + 0.12, bw - 0.04, 0.03, 0.03, M["iron"])
        for side in (-1, 1):
            b.box(wx + side * (bw / 2 - 0.02), -0.3, z0 + 0.95, 0.04, 0.6, 0.04, M["iron"])
        n = int(bw / 0.12)
        for i in range(n + 1):
            x = wx - bw / 2 + 0.03 + i * (bw - 0.06) / n
            b.box(x, -0.58, z0 + 0.5, 0.018, 0.018, 0.9, M["iron"])


def upper_floors(b, x0, w, spec):
    wall = spec["wall"]
    nf = spec["floors"]
    cols = spec["cols"]
    ww = spec.get("ww", 1.1)
    top = GH + nf * FH
    margin = spec.get("margin", 0.9)
    span = w - 2 * margin
    centers = [x0 + margin + span * (i + 0.5) / cols for i in range(cols)]
    for f in range(nf):
        zf = GH + f * FH
        balc_floor = f in spec.get("balconies", [])
        wh = 2.25 if balc_floor else spec.get("wh", 1.75)
        sill = 0.12 if balc_floor else 0.6
        z0 = zf + sill
        z1 = z0 + wh
        # простінки між вікнами
        edges = [x0] + sum([[c - ww / 2, c + ww / 2] for c in centers], []) + [x0 + w]
        for i in range(0, len(edges), 2):
            a, c = edges[i], edges[i + 1]
            if c - a > 0.01:
                b.box((a + c) / 2, T / 2, zf + FH / 2, c - a, T, FH, wall, skip=("+y",))
        for c in centers:
            # під вікном і над вікном
            if sill > 0.01:
                b.box(c, T / 2, zf + sill / 2, ww, T, sill, wall, skip=("+y",))
            b.box(c, T / 2, (z1 + zf + FH) / 2, ww, T, zf + FH - z1, wall, skip=("+y",))
            lit = random.random() < spec.get("lit", 0.3)
            window_column(b, c, z0, ww, wh, spec, f, balc_floor, lit)
        # міжповерховий пояс
        if spec.get("bands", True):
            b.box(x0 + w / 2, -0.05, zf + 0.04, w, 0.12, 0.16, spec.get("trim", wall))
    # карниз і дах з генуезою (génoise) — черепичний карниз Провансу
    trim = spec.get("trim", wall)
    b.box(x0 + w / 2, -0.06, top + 0.1, w + 0.02, 0.14, 0.2, trim)
    if spec.get("roof", "genoise") == "genoise":
        for k in range(3):
            b.box(x0 + w / 2, -0.12 - k * 0.12, top + 0.27 + k * 0.13, w + 0.04, 0.24, 0.12, M["genoise"])
        rz = top + 0.66
        b.quad([Vector((x0 - 0.05, -0.55, rz)), Vector((x0 + w + 0.05, -0.55, rz)),
                Vector((x0 + w + 0.05, DEPTH * 0.5, rz + 2.6)), Vector((x0 - 0.05, DEPTH * 0.5, rz + 2.6))], M["roof"], 1.0)
        b.box(x0 + w / 2, -0.55, rz - 0.04, w + 0.1, 0.08, 0.08, M["roof"])
    else:  # класичний пласкодахий будинок з високим карнизом і аттиком
        b.box(x0 + w / 2, -0.2, top + 0.32, w + 0.1, 0.4, 0.28, trim)
        b.box(x0 + w / 2, 0.1, top + 0.95, w, 0.2, 1.0, wall)
        b.box(x0 + w / 2, -0.05, top + 1.5, w + 0.05, 0.3, 0.12, trim)
    # бокові стіни (видно, коли сусіди різної висоти)
    for sx in (x0 + 0.01, x0 + w - 0.01):
        b.box(sx, DEPTH / 2, top / 2, 0.02, DEPTH, top, wall)
    if spec.get("quoins"):
        quoins(b, x0, GH, top, trim, +1)
        quoins(b, x0 + w, GH, top, trim, -1)
    return top


def shopfront(b, x0, w, spec, key):
    """Торговий поверх: глибока вітрина з інтер'єром, двері, фриз під вивіску."""
    wall = spec["wall"]
    m_int, m_light = interior_mats(key) if key != "votre" else (M["void_int"], M["void_int"])
    op0, op1 = x0 + spec.get("pier", 0.55), x0 + w - spec.get("pier", 0.55)
    oz0, oz1 = 0.15, spec.get("open_h", 3.05)
    # пілони та фриз
    b.box(x0 + (op0 - x0) / 2, T / 2, GH / 2, op0 - x0, T, GH, wall, skip=("+y",))
    b.box(op1 + (x0 + w - op1) / 2, T / 2, GH / 2, x0 + w - op1, T, GH, wall, skip=("+y",))
    b.box((op0 + op1) / 2, T / 2, (oz1 + GH) / 2, op1 - op0, T, GH - oz1, wall, skip=("+y",))
    style = spec.get("front", "stone")
    if style == "wood":
        # традиційна дерев'яна «devanture en applique»
        wm = spec.get("wood", M["wood_ox"])
        b.box(x0 + w / 2, -0.09, oz1 + 0.45, w - 0.3, 0.18, 0.95, wm)          # фриз-короб під літери
        b.box(x0 + w / 2, -0.2, oz1 + 0.98, w - 0.1, 0.4, 0.12, wm)            # верхній карниз
        for px in (x0 + 0.25, x0 + w - 0.25):
            b.box(px, -0.1, oz1 / 2 + 0.3, 0.42, 0.2, oz1 + 0.6, wm)          # бічні пілястри
        for px in (op0 + 0.05, op1 - 0.05):
            b.box(px, 0.05, (oz0 + oz1) / 2, 0.12, 0.12, oz1 - oz0, wm)
    elif style == "modern":
        b.box(x0 + w / 2, -0.04, oz1 + 0.45, w - 0.6, 0.08, 0.9, M["alu"])
    # стрічковий карниз над першим поверхом
    b.box(x0 + w / 2, -0.08, GH - 0.1, w, 0.2, 0.2, spec.get("trim", wall))
    # вітрина з глибиною: цоколь, скло, рама, двері
    door_w = 1.05
    dx = spec.get("door", 0.72)
    door_c = op0 + (op1 - op0) * dx
    b.box((op0 + op1) / 2, 0.25, oz0 + 0.3, op1 - op0, 0.3, 0.6, spec.get("plinth", M["wood_dark"]))
    fr = spec.get("frame", M["wood_dark"])
    for gx0, gx1 in ((op0, door_c - door_w / 2), (door_c + door_w / 2, op1)):
        if gx1 - gx0 > 0.2:
            b.box((gx0 + gx1) / 2, 0.38, (oz0 + 0.6 + oz1) / 2, gx1 - gx0, 0.03, oz1 - oz0 - 0.6, M["glass"])
            nm = max(1, int((gx1 - gx0) / 1.4))
            for i in range(nm + 1):
                b.box(gx0 + (gx1 - gx0) * i / nm, 0.35, (oz0 + oz1) / 2, 0.07, 0.07, oz1 - oz0, fr)
    b.box(door_c, 0.42, (oz0 + oz1) / 2 - 0.1, door_w, 0.04, oz1 - oz0 - 0.2, M["glass"])
    b.box(door_c, 0.38, oz1 - 0.15, door_w + 0.1, 0.1, 0.3, fr)
    b.box(door_c, 0.38, oz0 + 0.08, door_w + 0.1, 0.1, 0.16, fr)
    # інтер'єр
    D = 3.6
    yb = 0.45
    b.box((op0 + op1) / 2, yb + D, (oz0 + oz1 + 0.3) / 2, op1 - op0 + 0.6, 0.1, oz1 - oz0 + 0.6, m_int)
    b.quad([Vector((op0 - 0.3, yb, oz0)), Vector((op1 + 0.3, yb, oz0)), Vector((op1 + 0.3, yb + D, oz0)), Vector((op0 - 0.3, yb + D, oz0))], m_int)
    b.quad([Vector((op0 - 0.3, yb + D, oz1 + 0.3)), Vector((op1 + 0.3, yb + D, oz1 + 0.3)), Vector((op1 + 0.3, yb, oz1 + 0.3)), Vector((op0 - 0.3, yb, oz1 + 0.3))], m_int)
    for sx, sgn in ((op0 - 0.3, 1), (op1 + 0.3, -1)):
        if sgn > 0:
            b.quad([Vector((sx, yb + D, oz0)), Vector((sx, yb, oz0)), Vector((sx, yb, oz1 + 0.3)), Vector((sx, yb + D, oz1 + 0.3))], m_int)
        else:
            b.quad([Vector((sx, yb, oz0)), Vector((sx, yb + D, oz0)), Vector((sx, yb + D, oz1 + 0.3)), Vector((sx, yb, oz1 + 0.3))], m_int)
    if key != "votre":
        # світлові панелі на стелі та прості меблі: прилавок і полиці
        for i in range(3):
            lx = op0 + (op1 - op0) * (i + 0.5) / 3
            b.box(lx, yb + D * 0.45, oz1 + 0.27, 0.9, 0.5, 0.04, m_light)
        b.box((op0 + op1) / 2 - 0.5, yb + D * 0.55, oz0 + 0.5, (op1 - op0) * 0.45, 0.7, 1.0, spec.get("counter", M["wood_dark"]))
        for k in range(3):
            b.box((op0 + op1) / 2, yb + D - 0.25, oz0 + 0.9 + k * 0.6, op1 - op0 - 0.4, 0.35, 0.04, M["wood_dark"])
    return (op0, op1, oz1)


def awning(b, x0, x1, z, m, depth=1.5, drop=0.55):
    """Маркіза: похиле полотно з волановим краєм."""
    b.quad([Vector((x0, 0.0, z)), Vector((x1, 0.0, z)), Vector((x1, -depth, z - drop)), Vector((x0, -depth, z - drop))], m, 1.0)
    b.quad([Vector((x1, 0.01, z - 0.01)), Vector((x0, 0.01, z - 0.01)), Vector((x0, -depth + 0.01, z - drop - 0.01)), Vector((x1, -depth + 0.01, z - drop - 0.01))], m, 1.0)
    n = int((x1 - x0) / 0.32)
    for i in range(n):
        a = x0 + i * (x1 - x0) / n
        c = a + (x1 - x0) / n
        mid = (a + c) / 2
        y = -depth - 0.005
        b.quad([Vector((a, y, z - drop)), Vector((c, y, z - drop)), Vector((c, y, z - drop - 0.22)), Vector((mid, y, z - drop - 0.3)), ][:3] + [Vector((a, y, z - drop - 0.22))], m, 1.0)
    b.box(x0 + 0.02, -depth / 2, z - drop / 2, 0.03, depth, 0.03, M["iron"])
    b.box(x1 - 0.02, -depth / 2, z - drop / 2, 0.03, depth, 0.03, M["iron"])


def lantern(b, x, z):
    """Настінний ліхтар-консоль."""
    b.box(x, -0.25, z + 0.35, 0.04, 0.5, 0.04, M["iron"])
    b.box(x, -0.5, z, 0.2, 0.2, 0.32, M["lantern"])
    b.box(x, -0.5, z + 0.2, 0.28, 0.28, 0.06, M["iron"])
    b.box(x, -0.5, z - 0.19, 0.14, 0.14, 0.06, M["iron"])


# ---------- специфікації будинків ----------
specs = [
    dict(key="filler_l", w=7.0, wall=M["sand"], trim=M["stone_pale"], floors=4, cols=3, shutter=M["sh_grey"], closed=0.5, lit=0.25, balconies=[1], front="stone", quoins=True),
    dict(key="boulangerie", w=7.5, wall=M["stone"], trim=M["stone_pale"], floors=3, cols=3, shutter=M["sh_sage"], lit=0.3, balconies=[0], keystone=True, quoins=True, front="wood", wood=M["wood_ox"], door=0.5),
    dict(key="cafe", w=6.5, wall=M["ochre"], trim=M["stone_pale"], floors=2, cols=2, shutter=M["sh_blue"], lit=0.5, balconies=[0, 1], ww=1.2, roof="flat", front="stone", door=0.2),
    dict(key="pharmacie", w=7.0, wall=M["stone_pale"], trim=M["stone"], floors=3, cols=3, shutter=M["sh_grey"], closed=0.4, lit=0.2, keystone=True, front="modern", frame=M["alu"], plinth=M["alu"], door=0.35, counter=M["alu"]),
    dict(key="votre", w=6.5, wall=M["rose"], trim=M["stone_pale"], floors=2, cols=2, shutter=M["sh_olive"], closed=0.7, lit=0.0, balconies=[0], front="stone", door=0.75),
    dict(key="optique", w=6.0, wall=M["stone_pale"], trim=M["stone_pale"], floors=3, cols=2, shutter=None, lit=0.35, ww=1.4, roof="flat", front="modern", frame=M["iron"], plinth=M["iron"], bands=False, door=0.8),
    dict(key="restaurant", w=7.0, wall=M["terra"], trim=M["sand"], floors=2, cols=3, shutter=M["sh_oxblood"], lit=0.6, balconies=[0], front="wood", wood=M["wood_green"], door=0.25),
    dict(key="fleuriste", w=6.5, wall=M["stone"], trim=M["stone_pale"], floors=3, cols=2, shutter=M["sh_olive"], lit=0.35, keystone=True, quoins=True, front="stone", door=0.3),
    dict(key="filler_r", w=7.0, wall=M["ochre"], trim=M["stone_pale"], floors=3, cols=3, shutter=M["sh_sage"], closed=0.5, lit=0.3, balconies=[1], roof="flat", front="stone"),
]

# Розставляємо так, щоб «ваш» фасад стояв точно в центрі (x = 0)
xs = []
acc = 0.0
for s in specs:
    xs.append(acc)
    acc += s["w"]
vi = [s["key"] for s in specs].index("votre")
shift = -(xs[vi] + specs[vi]["w"] / 2)
xs = [x + shift for x in xs]

info = {}
for s, x0 in zip(specs, xs):
    b = Builder("FACADE_" + s["key"])
    w = s["w"]
    top = upper_floors(b, x0, w, s)
    op = shopfront(b, x0, w, s, s["key"])
    info[s["key"]] = dict(x0=x0, w=w, top=top, op=op)
    # маркізи
    if s["key"] == "cafe":
        awning(b, op[0] + 0.1, op[0] + 2.4, op[2] + 0.05, M["awn_stripe"], 1.4, 0.5)
    if s["key"] == "fleuriste":
        awning(b, op[0] + 0.05, op[1] - 0.05, op[2] + 0.05, M["awn_green"], 1.6, 0.6)
    if s["key"] == "restaurant":
        awning(b, op[1] - 2.0, op[1] - 0.05, op[2] + 0.05, M["awn_green"], 1.2, 0.45)
    statics.append(b.finish(C))

# ліхтарі-консолі на межах будинків
lb = Builder("LANTERNS")
for i in (1, 3, 5, 7, 8):
    lantern(lb, xs[i] - 0.0, 5.3)
statics.append(lb.finish(C))
lantern_pos = [(xs[i], -0.5, 5.3) for i in (1, 3, 5, 7, 8)]

# ---------- земля: бруківка, бордюр, тротуари ----------
X0, X1 = xs[0] - 30, xs[-1] + specs[-1]["w"] + 30
g = Builder("GROUND")
g.quad([Vector((X0, -11.5, 0)), Vector((X1, -11.5, 0)), Vector((X1, -2.6, 0)), Vector((X0, -2.6, 0))], M["cobble"])
g.box((X0 + X1) / 2, -1.3, 0.075, X1 - X0, 2.6, 0.15, M["sidewalk"], skip=("-z",))
g.box((X0 + X1) / 2, -2.68, 0.06, X1 - X0, 0.16, 0.14, M["curb"], skip=("-z",))
g.box((X0 + X1) / 2, -13.0, 0.075, X1 - X0, 3.0, 0.15, M["sidewalk"], skip=("-z",))
g.box((X0 + X1) / 2, -11.42, 0.06, X1 - X0, 0.16, 0.14, M["curb"], skip=("-z",))
statics.append(g.finish(C))

# ---------- силуети дальніх дахів (дають глибину небу) ----------
sb = Builder("SKYLINE")
x = X0
while x < X1:
    w = random.uniform(5, 11)
    h = random.uniform(15, 23)
    y = random.uniform(16, 26)
    sb.box(x + w / 2, y, h / 2, w, 6, h, M["silhouette"])
    if random.random() < 0.35:
        sb.box(x + w * 0.3, y, h + 0.8, 0.5, 0.5, 1.6, M["silhouette"])  # димарі
    x += w
# дзвіниця вдалині — силует, а не конкретна пам'ятка
sb.box(14, 34, 14, 3.2, 3.2, 28, M["silhouette"])
sb.box(14, 34, 29.5, 2.2, 2.2, 3, M["silhouette"])
statics.append(sb.finish(C))

# ================= ВИВІСКИ =================

def fascia_center(key):
    i = info[key]
    return i["x0"] + i["w"] / 2, i["op"][2] + 0.5

# 1. Boulangerie — lettres boîtiers, кожна літера окремим об'єктом
cx, cz = fascia_center("boulangerie")
face = mat("M_SignFace_Boul", (1.0, 0.75, 0.4), 0.4, emit=(1.0, 0.72, 0.35), emit_strength=6.0)
side = mat("M_SignSide_Boul", (0.75, 0.6, 0.35), 0.3, 1.0)
t = text_mesh("TMP_boul", "BOULANGERIE", 0.62, 0.05, C, face, side)
place(t, cx, -0.32, cz - 0.24)
# розбиваємо на окремі літери (з'єднані компоненти)
bm = bmesh.new(); bm.from_mesh(t.data)
bm.verts.ensure_lookup_table()
parts = []
seen = set()
for v in bm.verts:
    if v.index in seen:
        continue
    stack = [v]; comp = []
    seen.add(v.index)
    while stack:
        a = stack.pop(); comp.append(a.index)
        for e in a.link_edges:
            o = e.other_vert(a)
            if o.index not in seen:
                seen.add(o.index); stack.append(o)
    parts.append(comp)
bm.free()
# об'єднуємо компоненти, які належать одній літері (за перекриттям по X)
def xr(comp):
    xs_ = [t.data.vertices[i].co.x for i in comp]
    return min(xs_), max(xs_)
parts.sort(key=lambda c: xr(c)[0])
letters = []
for comp in parts:
    a, b_ = xr(comp)
    if letters and a < letters[-1][1] - 0.01:
        letters[-1][0].extend(comp); letters[-1][1] = max(letters[-1][1], b_)
    else:
        letters.append([list(comp), b_])
for li, (comp, _) in enumerate(letters):
    bm = bmesh.new(); bm.from_mesh(t.data)
    keep = set(comp)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index not in keep], context="VERTS")
    me = bpy.data.meshes.new("SIGN_boul_L%02d" % li)
    bm.to_mesh(me); bm.free()
    for m_ in t.data.materials:
        me.materials.append(m_)
    ob = bpy.data.objects.new("SIGN_boul_L%02d" % li, me)
    C.objects.link(ob)
    bx = bounds(ob)
    set_origin(ob, Vector(((bx[0] + bx[1]) / 2, (bx[2] + bx[3]) / 2, (bx[4] + bx[5]) / 2)))
    signs.append(ob)
bpy.data.objects.remove(t, do_unlink=True)
print("boulangerie letters:", len(letters))

# 2. Café — caisson lumineux + drapeau
cx, cz = fascia_center("cafe")
i = info["cafe"]
cb = Builder("SIGN_cafe_caisson")
body = mat("M_Caisson_Body", (0.04, 0.06, 0.05), 0.5, 0.6)
cb.box(cx + 0.4, -0.12, cz, 3.2, 0.22, 0.78, body, skip=("-y",))
cb.plane_y(cx + 0.4 - 1.56, cx + 0.4 + 1.56, cz - 0.35, cz + 0.35, -0.235, mat("M_Caisson_Cafe", (1, 0.9, 0.7), 0.5, emit=(1, 0.9, 0.7), emit_strength=3.0), uv01=True)
signs.append(cb.finish(C, origin=(cx + 0.4, -0.24, cz)))
db = Builder("SIGN_cafe_drapeau")
dx_ = i["x0"] + 0.55
dz = GH + 0.9
dr = mat("M_Drapeau_Cafe", (1, 0.9, 0.7), 0.5, emit=(1, 0.9, 0.7), emit_strength=3.0)
db.box(dx_, -0.85, dz, 0.16, 0.86, 0.86, body, skip=("-x", "+x"))
# обидві сторони з UV 0..1
db.quad([Vector((dx_ - 0.08, -0.42, dz - 0.43)), Vector((dx_ - 0.08, -1.28, dz - 0.43)), Vector((dx_ - 0.08, -1.28, dz + 0.43)), Vector((dx_ - 0.08, -0.42, dz + 0.43))], dr, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
db.quad([Vector((dx_ + 0.08, -1.28, dz - 0.43)), Vector((dx_ + 0.08, -0.42, dz - 0.43)), Vector((dx_ + 0.08, -0.42, dz + 0.43)), Vector((dx_ + 0.08, -1.28, dz + 0.43))], dr, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
db.box(dx_, -0.2, dz + 0.5, 0.05, 0.4, 0.05, M["iron"])
db.box(dx_, -0.2, dz - 0.5, 0.05, 0.4, 0.05, M["iron"])
signs.append(db.finish(C, origin=(dx_, -0.85, dz)))

# 3. Pharmacie — LED-хрест на кронштейні + літери
i = info["pharmacie"]
px = i["x0"] + i["w"] - 0.55
pz = GH + 1.35
S = 1.0          # габарит хреста
a = S / 3        # ширина плеча
d = 0.16         # товщина корпусу
cy_ = -1.05      # винос від стіни
cross_body = mat("M_Cross_Body", (0.08, 0.09, 0.09), 0.4, 0.7)
cross_led = mat("M_Cross_LED", (0.0, 0.3, 0.1), 0.3, emit=(0.1, 1.0, 0.35), emit_strength=4.0)
xb = Builder("SIGN_pharma_cross")
# контур хреста в площині YZ (12 вершин)
h = S / 2; q = a / 2
outline = [(-q, -h), (q, -h), (q, -q), (h, -q), (h, q), (q, q), (q, h), (-q, h), (-q, q), (-h, q), (-h, -q), (-q, -q)]
for sgn in (-1, 1):
    pts = [Vector((px + sgn * d / 2, cy_ + u, pz + v)) for (u, v) in outline]
    if sgn < 0:
        pts = list(reversed(pts))
    uvs = [((p.y - (cy_ - h)) / S if sgn > 0 else 1 - (p.y - (cy_ - h)) / S, (p.z - (pz - h)) / S) for p in pts]
    verts = [xb.bm.verts.new(p) for p in pts]
    f = xb.bm.faces.new(verts)
    f.material_index = xb._mi(cross_led)
    for k, loop in enumerate(f.loops):
        loop[xb.uv].uv = uvs[k]
for k in range(len(outline)):
    u0, v0 = outline[k]; u1, v1 = outline[(k + 1) % len(outline)]
    xb.quad([Vector((px - d / 2, cy_ + u0, pz + v0)), Vector((px - d / 2, cy_ + u1, pz + v1)), Vector((px + d / 2, cy_ + u1, pz + v1)), Vector((px + d / 2, cy_ + u0, pz + v0))], cross_body)
# фаска-рамка навколо LED-поля
signs.append(xb.finish(C, origin=(px, cy_, pz)))
kb = Builder("PHARMA_bracket")
kb.box(px, -0.3, pz + 0.56, 0.06, 0.6, 0.06, M["iron"])
kb.box(px, (cy_ - 0.0) / 2 - 0.2, pz + 0.56, 0.04, abs(cy_) + 0.2, 0.04, M["iron"])
kb.box(px, -0.05, pz + 0.3, 0.2, 0.1, 0.8, M["iron"])
kb.box(px, cy_, pz + 0.53, 0.05, 0.05, 0.08, M["iron"])
statics.append(kb.finish(C))
cx, cz = fascia_center("pharmacie")
pf = mat("M_SignFace_Pharma", (1, 1, 1), 0.4, emit=(0.85, 1.0, 0.9), emit_strength=4.0)
pt = text_mesh("SIGN_pharma_letters", "PHARMACIE", 0.5, 0.06, C, pf, M["alu"])
place(pt, cx - 0.5, -0.12, cz - 0.2)
signs.append(pt)

# 4. Optique — неон на прозорій підкладці + неонові окуляри
cx, cz = fascia_center("optique")
neon = mat("M_Neon_Optique", (1.0, 0.35, 0.3), 0.2, emit=(1.0, 0.3, 0.28), emit_strength=8.0)
nt = text_tubes("SIGN_optique_neon", "optique", 0.72, 0.016, C, neon)
place(nt, cx + 0.45, -0.16, cz - 0.2)
# окуляри з двох кілець і перемички
bpy.ops.mesh.primitive_torus_add(major_radius=0.2, minor_radius=0.016, major_segments=40, minor_segments=8, location=(cx - 1.55, -0.16, cz + 0.05), rotation=(math.radians(90), 0, 0))
g1 = bpy.context.active_object
bpy.ops.mesh.primitive_torus_add(major_radius=0.2, minor_radius=0.016, major_segments=40, minor_segments=8, location=(cx - 0.95, -0.16, cz + 0.05), rotation=(math.radians(90), 0, 0))
g2 = bpy.context.active_object
for g_ in (g1, g2):
    for c_ in g_.users_collection:
        c_.objects.unlink(g_)
    C.objects.link(g_)
    g_.data.materials.append(neon)
bpy.ops.object.select_all(action="DESELECT")
for o_ in (nt, g1, g2):
    o_.select_set(True)
bpy.context.view_layer.objects.active = nt
bpy.ops.object.join()
nt = bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
nb = Builder("SIGN_optique_plate")
bp = mat("M_Neon_Backplate", (0.6, 0.65, 0.65), 0.05, alpha=0.25)
nb.box(cx - 0.05, -0.08, cz + 0.1, 3.6, 0.03, 0.95, bp)
for sx in (-1.7, 1.6):
    for sz in (-0.35, 0.55):
        nb.cylinder_z(cx + sx, -0.04, cz + sz, cz + sz + 0.04, 0.03, M["alu"])
signs.append(nt)
statics.append(nb.finish(C))

# 5. Restaurant — affichage dynamique: LED-банер на фризі + вертикальний екран у вітрині
cx, cz = fascia_center("restaurant")
i = info["restaurant"]
rb = Builder("SIGN_resto_banner")
rb.box(cx, -0.1, cz, 3.9, 0.18, 0.66, body, skip=("-y",))
rb.plane_y(cx - 1.88, cx + 1.88, cz - 0.28, cz + 0.28, -0.195, mat("M_Banner_Resto", (0.05, 0.05, 0.05), 0.3, emit=(1, 0.6, 0.2), emit_strength=3.0), uv01=True)
signs.append(rb.finish(C, origin=(cx, -0.2, cz)))
op = i["op"]
rs = Builder("SIGN_resto_screen")
sx_ = op[0] + 1.0
rs.box(sx_, 0.62, 1.75, 1.0, 0.08, 1.72, body)
rs.plane_y(sx_ - 0.46, sx_ + 0.46, 0.93, 2.57, 0.575, mat("M_Screen_Resto", (0.05, 0.05, 0.05), 0.3, emit=(1, 0.7, 0.4), emit_strength=3.0), uv01=True)
rs.box(sx_, 0.62, 0.5, 0.3, 0.3, 0.8, M["iron"])
signs.append(rs.finish(C, origin=(sx_, 0.57, 1.75)))

# 6. Fleuriste — vitrophanie на вітрині + adhésif на фризі
i = info["fleuriste"]
op = i["op"]
fb = Builder("SIGN_fleur_vitro")
fb.plane_y(op[0] + 0.05, op[1] - 0.05, 0.78, op[2] - 0.02, 0.355, mat("M_Vitro_Fleur", (1, 1, 1), 0.6, alpha=0.9), uv01=True)
signs.append(fb.finish(C, origin=((op[0] + op[1]) / 2, 0.355, 1.9)))
cx, cz = fascia_center("fleuriste")
ff = Builder("SIGN_fleur_fascia")
ff.plane_y(cx - 2.4, cx + 2.4, cz - 0.3, cz + 0.36, -0.005, mat("M_Adhesif_Fleur", (1, 1, 1), 0.6, alpha=0.9), uv01=True)
signs.append(ff.finish(C, origin=(cx, -0.005, cz)))

# ---------- якорі для runtime-вивісок ----------
cx, cz = fascia_center("votre")
anchors = [empty("ANCHOR_votre", (cx, -0.02, cz), C)]
# логотип Espace Enseigne — світлова панель на правому крайньому будинку
i = info["filler_r"]
lg = Builder("SIGN_logo")
lw, lh = 3.8, 3.8 / 2.346
lx, lz = i["x0"] + i["w"] / 2, GH + FH * 1.0 + 0.4
lg.box(lx, -0.08, lz + lh / 2, lw + 0.3, 0.12, lh + 0.3, M["iron"], skip=("-y",))
lg.plane_y(lx - lw / 2, lx + lw / 2, lz, lz + lh, -0.145, mat("M_Logo", (1, 1, 1), 0.5, emit=(1, 1, 1), emit_strength=3.0), uv01=True)
signs.append(lg.finish(C, origin=(lx, -0.145, lz + lh / 2)))
for k, p in enumerate(lantern_pos):
    anchors.append(empty("LANTERN_%d" % k, p, C))
for key, v in info.items():
    anchors.append(empty("SHOP_" + key, (v["x0"] + v["w"] / 2, 0, v["op"][2]), C))

print("facades:", {k: (round(v["x0"], 2), v["w"], round(v["top"], 2)) for k, v in info.items()})
print("objects:", len(statics), "static,", len(signs), "signs")
