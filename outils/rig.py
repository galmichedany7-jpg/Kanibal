"""Squelette automatique pour un personnage debout en pose A (Blender en arrière-plan).

Usage : blender -b --factory-startup --python outils/rig.py -- entree.glb sortie.glb

Le modèle doit déjà être réduit (outils/decimate.py). Le script :
  1. fusionne les morceaux en un seul maillage, posé au sol et centré ;
  2. place un squelette humain simple d'après la silhouette (mains repérées sur le maillage) ;
  3. donne à chaque sommet un poids selon sa distance aux os (les 3 plus proches) ;
  4. exporte un GLB avec peau (SkinnedMesh dans Three.js), sans animation : le jeu anime les os lui-même.
Noms des os : hips spine chest neck head, upperarm/forearm/hand.L|R, thigh/shin/foot.L|R.
"""
import bpy, bmesh, sys
from mathutils import Vector
from mathutils.geometry import intersect_point_line

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst = argv[0], argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

# ---------------------------------------------------------------- un seul maillage, pieds au sol, centré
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
xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
off = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, min(zs)))
for v in me.vertices: v.co -= off
H = max(zs) - min(zs)
# ramène à 1,8 m : le jeu remet à l'échelle de toute façon, mais les os restent lisibles
k = 1.8 / H
for v in me.vertices: v.co *= k
H = 1.8
V = [v.co.copy() for v in me.vertices]

def band(z0, z1):
    return [p for p in V if z0 * H <= p.z <= z1 * H]

torso = band(0.5, 0.9)
cy = sum(p.y for p in torso) / len(torso)

# ---------------------------------------------------------------- repères
J = {
    'hips': Vector((0, cy, 0.50 * H)), 'spine': Vector((0, cy, 0.60 * H)), 'chest': Vector((0, cy, 0.72 * H)),
    'neck': Vector((0, cy, 0.84 * H)), 'head': Vector((0, cy, 0.885 * H)), 'top': Vector((0, cy, 1.0 * H)),
}
for s, side in ((1, 'L'), (-1, 'R')):
    arm = [p for p in band(0.3, 0.8) if p.x * s > 0]
    tip = max(arm, key=lambda p: p.x * s)                  # bout de la main = sommet le plus écarté
    near = [p for p in arm if (p - tip).length < 0.08 * H]
    tip = sum(near, Vector()) / len(near)
    sh = Vector((s * 0.105 * H, cy, 0.81 * H))
    J['shoulder.' + side] = sh
    J['elbow.' + side] = sh.lerp(tip, 0.46)
    J['wrist.' + side] = sh.lerp(tip, 0.82)
    J['tip.' + side] = tip
    J['hip.' + side] = Vector((s * 0.055 * H, cy, 0.50 * H))
    J['knee.' + side] = Vector((s * 0.06 * H, cy, 0.27 * H))
    J['ankle.' + side] = Vector((s * 0.06 * H, cy, 0.05 * H))
    J['toe.' + side] = Vector((s * 0.06 * H, cy - 0.07 * H, 0.01 * H))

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

# ---------------------------------------------------------------- armature
arm_data = bpy.data.armatures.new('squelette')
rig = bpy.data.objects.new('squelette', arm_data)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
eb = {}
for name, h, t, parent in BONES:
    b = arm_data.edit_bones.new(name)
    b.head, b.tail = J[h], J[t]
    if parent:
        b.parent = eb[parent]
        b.use_connect = (eb[parent].tail - b.head).length < 1e-4
    eb[name] = b
segs = {name: (eb[name].head.copy(), eb[name].tail.copy()) for name, *_ in BONES}
bpy.ops.object.mode_set(mode='OBJECT')

# ---------------------------------------------------------------- poids : inverse de la distance aux os, 3 os max
groups = {name: body.vertex_groups.new(name=name) for name, *_ in BONES}
for i, p in enumerate(V):
    ds = []
    for name, (a, b) in segs.items():
        q, f = intersect_point_line(p, a, b)
        q = a if f < 0 else b if f > 1 else q
        d = (p - q).length
        if name.startswith('head'): d *= 0.8     # la tête et la capuche suivent la tête
        ds.append((d, name))
    ds.sort()
    best = ds[:3]
    ws = [1 / (d + 0.01) ** 4 for d, _ in best]
    tot = sum(ws)
    for (d, name), w in zip(best, ws):
        if w / tot > 0.02: groups[name].add([i], w / tot, 'REPLACE')

body.parent = rig
mod = body.modifiers.new('squelette', 'ARMATURE'); mod.object = rig

for img in bpy.data.images: img.file_format = 'JPEG'
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=85,
                          export_skins=True, export_animations=False, export_draco_mesh_compression_enable=False)
print('KANIBAL rig', len(V), 'sommets', len(BONES), 'os')
