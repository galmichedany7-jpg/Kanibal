"""Squelette automatique pour un personnage en robe, debout, bras écartés (Blender en arrière-plan).

Usage : blender -b --factory-startup --python outils/rig.py -- entree.glb sortie.glb

Le modèle doit déjà être réduit (outils/decimate.py). Le script :
  1. fusionne les morceaux en un seul maillage soudé (ombrage lisse), posé au sol et centré ;
  2. place un squelette d'après la silhouette : mains, aisselles et bas de la robe sont repérés sur le maillage ;
  3. pèse chaque sommet selon la partie du corps à laquelle il appartient (tête, tronc, bras, jambes, robe),
     puis lisse les poids le long du maillage : une manche ne tire plus la robe, une jambe ne tire plus l'autre ;
  4. exporte un GLB avec peau (SkinnedMesh dans Three.js), sans animation : le jeu anime les os lui-même (characters.js).
Os : hips spine chest neck head, upperarm/forearm/hand.L|R, thigh/shin/foot.L|R,
     et la robe : skirt.FL|FR|BL|BR (hanche → genou) puis hem.FL|FR|BL|BR (genou → ourlet).
"""
import bpy, bmesh, sys, math
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst = argv[0], argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

# ---------------------------------------------------------------- un seul maillage soudé, pieds au sol, centré, 1,8 m
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in bpy.context.scene.objects: o.select_set(o in meshes)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if len(meshes) > 1: bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
for o in list(bpy.context.scene.objects):
    if o is not body: bpy.data.objects.remove(o)
me = body.data
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
loose = [v for v in bm.verts if not v.link_faces]
bmesh.ops.delete(bm, geom=loose, context='VERTS')
# doublures cachées sous la robe (jamais visibles, elles perceraient le tissu en marchant) : on les retire
from mathutils.bvhtree import BVHTree
z0 = min(v.co.z for v in bm.verts); h = max(v.co.z for v in bm.verts) - z0
tree = BVHTree.FromBMesh(bm); hidden = []
dirs = [Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))) for e in (-0.25, 0.1, 0.6) for a in [i * math.pi / 8 for i in range(16)]]
for f in bm.faces:
    c = f.calc_center_median(); u = (c.z - z0) / h
    if not 0.125 < u < 0.56: continue
    if all(d.dot(f.normal) <= 0.05 or tree.ray_cast(c + f.normal * 0.002 * h, d)[0] for d in dirs): hidden.append(f)
# seulement les grandes nappes : une petite tache cachée derrière la ceinture laisserait un trou visible
left, keep = set(hidden), []
while left:
    comp, front = [], [left.pop()]
    while front:
        f = front.pop(); comp.append(f)
        for e in f.edges:
            for g in e.link_faces:
                if g in left: left.discard(g); front.append(g)
    if len(comp) >= 25: keep += comp
hidden = keep
bmesh.ops.delete(bm, geom=hidden, context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
print('KANIBAL faces cachées retirées', len(hidden))
bm.to_mesh(me); bm.free()
if me.has_custom_normals:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
for p in me.polygons: p.use_smooth = True
me.set_sharp_from_angle(angle=math.radians(62))

xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
off = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, min(zs)))
k = 1.8 / (max(zs) - min(zs))
for v in me.vertices: v.co = (v.co - off) * k
V = [v.co.copy() for v in me.vertices]
near = [[] for _ in V]
for e in me.edges:
    a, b = e.vertices; near[a].append(b); near[b].append(a)

def slab(z0, z1): return [p for p in V if z0 <= p.z <= z1]
def sstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def mean(l): return sum(l) / len(l)

# ---------------------------------------------------------------- repères sur la silhouette
cy = mean([p.y for p in slab(0.95, 1.45) if abs(p.x) < 0.2])
# entre le bras et le corps, il y a un vide : on le cherche tranche par tranche, l'aisselle est la plus haute
gaps = {1: {}, -1: {}}
for s in (1, -1):
    hand = max((p for p in slab(0.5, 1.4)), key=lambda p: p.x * s)
    z = min(p.z for p in slab(0.5, 1.4) if (p - hand).length < 0.16) + 0.02
    while z < 1.40:
        xsl = sorted(p.x * s for p in slab(z - 0.02, z + 0.02) if 0.12 < p.x * s < 0.5)
        axis = 0.185 + (hand.x * s - 0.185) * (1.43 - z) / (1.43 - hand.z)      # où passe le bras à cette hauteur
        best = max(((b - a, (a + b) / 2) for a, b in zip(xsl, xsl[1:]) if axis - 0.17 < (a + b) / 2 < axis + 0.01), default=(0, 0))
        if best[0] > 0.022: gaps[s][round(z, 2)] = best[1]
        z += 0.02
hem = 0.12
while hem < 0.5:   # bas de la robe : première tranche nettement plus profonde que des jambes
    sl = slab(hem - 0.01, hem + 0.01)
    if sl and any(abs(p.x) < 0.03 for p in sl) and max(p.x for p in sl) - min(p.x for p in sl) > 0.36: break
    hem += 0.01

J = {n: Vector((0, cy, z)) for n, z in dict(hips=0.93, spine=1.06, chest=1.24, neck=1.49, head=1.575, top=1.8).items()}
pit = {}
for s, side in ((1, 'L'), (-1, 'R')):
    arm = [p for p in slab(0.5, 1.4) if p.x * s > 0]
    tip = max(arm, key=lambda p: p.x * s)
    low = [p for p in arm if (p - tip).length < 0.16 and p.x * s > 0.24]
    tip = min(low, key=lambda p: p.z); tip = (tip + max(low, key=lambda p: p.x * s)) / 2      # bout des doigts
    pit[s] = max(gaps[s]) if gaps[s] else 1.25
    sh = Vector((s * 0.185, cy, 1.43))
    J['shoulder.' + side] = sh
    J['elbow.' + side] = sh.lerp(tip, 0.45) + Vector((0, 0.012, 0))
    J['wrist.' + side] = sh.lerp(tip, 0.78)
    J['tip.' + side] = tip
    foot = [p for p in slab(0, hem - 0.02) if p.x * s > 0]
    ax, ay = mean([p.x for p in foot if p.z > 0.09]), mean([p.y for p in foot if p.z > 0.09])
    J['hip.' + side] = Vector((s * 0.095, cy, 0.90))
    J['knee.' + side] = Vector((s * 0.105, cy - 0.015, 0.49))
    J['ankle.' + side] = Vector((ax, ay, 0.085))
    J['toe.' + side] = Vector((ax, min(p.y for p in foot), 0.02))
for q in ('FL', 'FR', 'BL', 'BR'):
    sx, sy = (1 if q[1] == 'L' else -1), (-1 if q[0] == 'F' else 1)
    J['sk0.' + q] = Vector((sx * 0.06, cy + sy * 0.05, 0.95))
    J['sk1.' + q] = Vector((sx * 0.11, cy + sy * 0.13, 0.52))
    J['sk2.' + q] = Vector((sx * 0.13, cy + sy * 0.16, hem))

BONES = [  # nom, tête, queue, parent
    ('hips', 'hips', 'spine', None), ('spine', 'spine', 'chest', 'hips'), ('chest', 'chest', 'neck', 'spine'),
    ('neck', 'neck', 'head', 'chest'), ('head', 'head', 'top', 'neck'),
]
for side in 'LR':
    BONES += [
        ('upperarm.' + side, 'shoulder.' + side, 'elbow.' + side, 'chest'),
        ('forearm.' + side, 'elbow.' + side, 'wrist.' + side, 'upperarm.' + side),
        ('hand.' + side, 'wrist.' + side, 'tip.' + side, 'forearm.' + side),
        ('thigh.' + side, 'hip.' + side, 'knee.' + side, 'hips'),
        ('shin.' + side, 'knee.' + side, 'ankle.' + side, 'thigh.' + side),
        ('foot.' + side, 'ankle.' + side, 'toe.' + side, 'shin.' + side),
    ]
for q in ('FL', 'FR', 'BL', 'BR'):
    BONES += [('skirt.' + q, 'sk0.' + q, 'sk1.' + q, 'hips'), ('hem.' + q, 'sk1.' + q, 'sk2.' + q, 'skirt.' + q)]

arm_data = bpy.data.armatures.new('squelette')
rig = bpy.data.objects.new('squelette', arm_data)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
eb = {}
for name, h, t, parent in BONES:
    b = arm_data.edit_bones.new(name)
    b.head, b.tail = J[h], J[t]
    if parent: b.parent = eb[parent]
    eb[name] = b
bpy.ops.object.mode_set(mode='OBJECT')

# ---------------------------------------------------------------- poids par partie du corps
def chain(v, stops):
    """stops : [(os, début, largeur du fondu)] le long d'une chaîne ; renvoie {os: poids}"""
    w = {stops[0][0]: 1.0}
    for name, at, half in stops[1:]:
        f = sstep(at - half, at + half, v)
        for n in w: w[n] *= 1 - f
        w[name] = f
    return w

def arm_part(p):
    """part du bras (0..1) et poids le long du bras"""
    s = 1 if p.x > 0 else -1; side = 'L' if s > 0 else 'R'
    sh, tip = J['shoulder.' + side], J['tip.' + side]
    d = tip - sh; L = d.length; f = (p - sh).dot(d) / L
    a = sstep(-0.055, 0.10, f) * sstep(0.10, 0.20, p.x * s) if p.z < 1.53 else 0.0     # fondu large sur l'épaule
    e, w = (J['elbow.' + side] - sh).length, 0.78 * L
    return a, chain(f, [('upperarm.' + side, 0, 0), ('forearm.' + side, e, 0.07), ('hand.' + side, w, 0.035)])

def skirt_part(p):
    ang_x = sstep(-0.09, 0.09, p.x)                     # 1 = gauche
    ang_y = sstep(-0.09, 0.09, p.y - cy)                # 1 = dos
    low = sstep(0.62, 0.42, p.z) if p.z > 0 else 1
    out = {}
    for q in ('FL', 'FR', 'BL', 'BR'):
        w = (ang_x if q[1] == 'L' else 1 - ang_x) * (1 - ang_y if q[0] == 'F' else ang_y)
        out['skirt.' + q] = w * (1 - low); out['hem.' + q] = w * low
    return out

def add(dst_w, src_w, f):
    if f <= 0: return
    for n, w in src_w.items():
        if w > 0: dst_w[n] = dst_w.get(n, 0) + w * f

# les jambes : on remonte depuis les pieds, de proche en proche, sans passer à la robe
legs = {i for i, p in enumerate(V) if p.z < hem - 0.012}; front = list(legs)
while front:
    i = front.pop()
    for j in near[i]:
        p = V[j]; an = J['ankle.L' if p.x > 0 else 'ankle.R']
        if j not in legs and p.z < hem + 0.1 and Vector((p.x - an.x, p.y - an.y)).length < 0.07: legs.add(j); front.append(j)

# sous l'aisselle, manche et robe sont séparées : chaque sommet suit le germe le plus proche EN MARCHANT SUR LE MAILLAGE
import heapq
part = [arm_part(p) for p in V]; share = [a for a, _ in part]
under = {i for i, p in enumerate(V) if i not in legs and p.z < pit[1 if p.x > 0 else -1] - 0.02}
dist, heap = {}, []
for i in under:
    x = abs(V[i].x)
    if x > 0.33 and V[i].z > 0.6: heap.append((0.0, i, 1.0))
    elif x < 0.15 or V[i].z < 0.6: heap.append((0.0, i, 0.0))
heapq.heapify(heap)
while heap:
    d, i, lab = heapq.heappop(heap)
    if i in dist: continue
    dist[i] = d; share[i] = lab
    for j in near[i]:
        if j in under and j not in dist: heapq.heappush(heap, (d + (V[i] - V[j]).length, j, lab))
for i in under - set(dist): share[i] = float(abs(V[i].x) > 0.26 and V[i].z > 0.68)

W = []; region = []
for i, p in enumerate(V):
    w = {}; r = 'robe'
    s = 1 if p.x > 0 else -1; side = 'L' if s > 0 else 'R'
    if i in legs:
        foot = sstep(0.12, 0.07, p.z)
        w = {'shin.' + side: 1 - foot, 'foot.' + side: foot}; r = 'jambe'
    else:
        a, aw = share[i], part[i][1]
        # tronc : la nuque et la capuche suivent la tête, l'encolure fond vers la poitrine
        tz = p.z - 0.25 * max(0, abs(p.x) - 0.09)
        tw = chain(tz, [('hips', 0, 0), ('spine', 1.05, 0.08), ('chest', 1.24, 0.09), ('neck', 1.49, 0.04), ('head', 1.56, 0.035)])
        cloth = sstep(0.97, 0.80, p.z)                  # sous la ceinture : la robe
        base = {}
        add(base, tw, 1 - cloth); add(base, skirt_part(p), cloth)
        add(w, base, 1 - a); add(w, aw, a)
        r = 'bras' if a > 0.5 else 'tete' if p.z > 1.56 else 'robe'
    W.append(w); region.append(r)

# lissage le long du maillage ; les jambes sous la robe restent nettes
for _ in range(3):
    N = []
    for i, w in enumerate(W):
        if region[i] == 'jambe' or not near[i]: N.append(w); continue
        m = {}
        add(m, w, 0.5)
        nb = [j for j in near[i] if region[j] != 'jambe'] or [i]
        for j in nb: add(m, W[j], 0.5 / len(nb))
        N.append(m)
    W = N

groups = {name: body.vertex_groups.new(name=name) for name, *_ in BONES}
for i, w in enumerate(W):
    best = sorted(w.items(), key=lambda kv: -kv[1])[:4]
    tot = sum(x for _, x in best)
    for n, x in best:
        if x / tot > 0.01: groups[n].add([i], x / tot, 'REPLACE')

body.parent = rig
mod = body.modifiers.new('squelette', 'ARMATURE'); mod.object = rig
for img in bpy.data.images: img.file_format = 'JPEG'
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=90,
                          export_skins=True, export_animations=False, export_draco_mesh_compression_enable=False)
print('KANIBAL rig', len(V), 'sommets', len(BONES), 'os · ourlet', round(hem, 2), '· aisselles', pit, '· bras', region.count('bras'), 'jambes', region.count('jambe'))
