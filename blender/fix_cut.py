# Виправлення різу на ЧПК: bevel_factor у Blender працює лише на незамкнених сплайнах,
# тому контур «B» ділимо на три незамкнені криві (зовнішній контур + два отвори)
# і вирізаємо їх по черзі; шпиндель переходить з кривої на криву.
# Запуск: blender -b atelier.blend --python fix_cut.py  (зберігає atelier.blend)
import bpy

OUTER = (44, 78)
HOLES = [(80, 86), (87, 93)]

src = bpy.data.objects.get("W_cut")
if src is None:
    raise SystemExit("W_cut не знайдено (вже виправлено?)")
sp_ob = next(o for o in bpy.data.objects if any(c.type == "FOLLOW_PATH" for c in o.constraints))
coll = src.users_collection[0]


def length(s):
    pts = [p.co for p in s.bezier_points]
    return sum((pts[i] - pts[i - 1]).length for i in range(len(pts)))


def make(name, s):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = src.data.bevel_depth
    cu.bevel_resolution = src.data.bevel_resolution
    cu.resolution_u = src.data.resolution_u
    cu.fill_mode = src.data.fill_mode
    for m in src.data.materials:
        cu.materials.append(m)
    n = len(s.bezier_points)
    ns = cu.splines.new("BEZIER")
    ns.bezier_points.add(n)  # +1 точка: повтор першої, щоб замкнути контур без cyclic
    for i in range(n + 1):
        a = s.bezier_points[i % n]
        b = ns.bezier_points[i]
        b.co = a.co
        b.handle_left_type = "FREE"; b.handle_right_type = "FREE"
        b.handle_left = a.handle_left; b.handle_right = a.handle_right
    ns.use_cyclic_u = False
    cu.use_path = True
    cu.path_duration = 100
    cu.bevel_factor_mapping_end = "SPLINE"
    ob = bpy.data.objects.new(name, cu)
    coll.objects.link(ob)
    ob.location = src.location
    ob.rotation_euler = src.rotation_euler
    ob.scale = src.scale
    return ob


def key_factor(ob, f0, f1):
    d = ob.data
    d.bevel_factor_end = 0.0; d.keyframe_insert("bevel_factor_end", frame=f0)
    d.bevel_factor_end = 1.0; d.keyframe_insert("bevel_factor_end", frame=f1)
    ob.hide_render = True; ob.keyframe_insert("hide_render", frame=f0 - 1)
    ob.hide_render = False; ob.keyframe_insert("hide_render", frame=f0)


splines = sorted(src.data.splines, key=length, reverse=True)
outer = make("W_cut_outer", splines[0])
holes = [make(f"W_cut_hole{i}", s) for i, s in enumerate(splines[1:3])]
key_factor(outer, *OUTER)
for ob, (f0, f1) in zip(holes, HOLES):
    key_factor(ob, f0, f1)

# шпиндель: по одному FOLLOW_PATH на криву; активний лише один (впливи — сходинками)
for c in list(sp_ob.constraints):
    if c.type == "FOLLOW_PATH":
        sp_ob.constraints.remove(c)
spans = [(outer, OUTER)] + list(zip(holes, HOLES))
for k, (ob, (f0, f1)) in enumerate(spans):
    fp = sp_ob.constraints.new("FOLLOW_PATH")
    fp.name = f"FP_{ob.name}"
    fp.target = ob
    fp.use_curve_follow = False
    fp.use_fixed_location = True
    fp.offset_factor = 0.0; fp.keyframe_insert("offset_factor", frame=f0)
    fp.offset_factor = 1.0; fp.keyframe_insert("offset_factor", frame=f1)
    nxt = spans[k + 1][1][0] if k + 1 < len(spans) else None
    if k == 0:
        fp.influence = 1.0; fp.keyframe_insert("influence", frame=1)
    else:
        fp.influence = 0.0; fp.keyframe_insert("influence", frame=1)
        fp.influence = 0.0; fp.keyframe_insert("influence", frame=f0 - 1)
        fp.influence = 1.0; fp.keyframe_insert("influence", frame=f0)
    if nxt:
        fp.influence = 1.0; fp.keyframe_insert("influence", frame=nxt - 1)
        fp.influence = 0.0; fp.keyframe_insert("influence", frame=nxt)

# сходинкова інтерполяція для впливів і видимості
def constant(idblock):
    ad = idblock.animation_data
    if not ad or not ad.action:
        return
    act = ad.action
    curves = []
    if hasattr(act, "fcurves") and act.fcurves:
        curves = list(act.fcurves)
    else:
        for layer in getattr(act, "layers", []):
            for strip in layer.strips:
                for bag in strip.channelbags:
                    curves += list(bag.fcurves)
    for fc in curves:
        if "influence" in fc.data_path or "hide_render" in fc.data_path:
            for kp in fc.keyframe_points:
                kp.interpolation = "CONSTANT"
        else:
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR"


for ob in [sp_ob, outer] + holes:
    constant(ob)
    constant(ob.data) if ob.data and hasattr(ob.data, "animation_data") else None

bpy.data.objects.remove(src, do_unlink=True)

# перевірка: геометрія різу росте з кадрами
sc = bpy.context.scene
for f in (44, 60, 78, 83, 90, 96):
    sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    cnt = [len(o.evaluated_get(dg).to_mesh().vertices) if not o.hide_render else 0 for o in [outer] + holes]
    print(f, cnt, tuple(round(v, 3) for v in sp_ob.matrix_world.translation))
bpy.ops.wm.save_mainfile()
print("saved")
