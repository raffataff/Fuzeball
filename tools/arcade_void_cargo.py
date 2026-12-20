"""Fit the same two Void cardboard boxes used on Moon Base to Arcade's pallet corner."""
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'tools', 'art_sources', 'moon_void_cases.glb'))
boxes = sorted((o for o in bpy.data.objects if o not in before and o.type == 'MESH'), key=lambda o: o.name)
if [o.name for o in boxes] != ['void_box_1', 'void_box_2']:
    raise RuntimeError('Arcade cargo: expected two shared Void box meshes')
atlas = next(n.image for n in boxes[0].data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE')
atlas.name = 'arcade_void_crate_albedo'
IMGS.append(atlas)
material = tex_mat('arcade_voidcrate', atlas, vcol=True, rough=0.82)
material.use_backface_culling = False  # the open cardboard flaps have two visible sides
# Open box on the deck; closed box seated on the original slatted pallet.
for o, (x, y, z, width, yaw) in zip(boxes, ((193, FL + .01, 186, 20, -14),
                                         (222, FL + 4.01, 176, 28, 8))):
    span = max(o.dimensions.x, o.dimensions.y)
    if span <= 0:
        raise RuntimeError('Arcade cargo: invalid footprint')
    o.data.transform(Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Scale(width / span, 4))
    o.data.transform(Matrix.Translation(g2b(x, y, z)))
    o.matrix_world = Matrix.Identity(4)
    o.data.materials.clear()
    o.data.materials.append(material)
    if col not in o.users_collection:
        col.objects.link(o)
    for collection in list(o.users_collection):
        if collection != col:
            collection.objects.unlink(o)
set_active(*boxes)
bpy.ops.object.join()
crate = bpy.context.object
crate.name = 'room_arcade_voidcrate'
OBJS.append(crate)
print('arcade: fitted the original open and closed Void boxes')

