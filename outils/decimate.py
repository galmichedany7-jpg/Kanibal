import bpy, sys
argv = sys.argv[sys.argv.index('--') + 1:]
src, dst, faces, tex = argv[0], argv[1], int(argv[2]), int(argv[3])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
import bmesh
for o in meshes:   # soude les sommets en double (TRELLIS ne partage aucun sommet entre triangles)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(o.data); bm.free()
total = sum(len(o.data.polygons) for o in meshes)
for o in meshes:
    bpy.context.view_layer.objects.active = o
    target = faces * len(o.data.polygons) / max(1, total)
    while len(o.data.polygons) > target * 1.05:
        n = len(o.data.polygons)
        ratio = max(0.1, target / n)
        m = o.modifiers.new('dec', 'DECIMATE'); m.decimate_type = 'COLLAPSE'; m.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=m.name)
        if len(o.data.polygons) > n * 0.97:   # la réduction ne progresse plus : on n'insiste pas
            m = o.modifiers.new('dec', 'DECIMATE'); m.decimate_type = 'UNSUBDIV'; m.iterations = 2
            bpy.ops.object.modifier_apply(modifier=m.name)
            if len(o.data.polygons) > n * 0.97: break
# le jeu n'utilise que la couleur : on retire relief, rugosité, métal, émission
for mat in bpy.data.materials:
    if not mat.use_nodes: continue
    for node in mat.node_tree.nodes:
        if node.type != 'BSDF_PRINCIPLED': continue
        for name in ('Normal', 'Metallic', 'Roughness', 'Emission Color', 'Alpha'):
            inp = node.inputs.get(name)
            if inp:
                for link in list(inp.links): mat.node_tree.links.remove(link)
for img in list(bpy.data.images):
    if img.users == 0: bpy.data.images.remove(img)
for img in bpy.data.images:
    if img.size[0] > tex:
        img.scale(tex, tex)
    img.file_format = 'JPEG'
after = sum(len(o.data.polygons) for o in meshes)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=85, export_draco_mesh_compression_enable=False)
print('KANIBAL', total, '->', after)
