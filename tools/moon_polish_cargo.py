"""Fit the two authored Void cargo boxes onto the Moon Base bench."""
# Extracted from the grounded components of room_void_crate in the shipped Void
# asset, keeping its UVs and normals. One 96x96 copy of the original colour
# atlas keeps Moon Base inside its existing 16-million-texel budget.
for role in ('moon_visor', 'moon_suitwhite'):
    for o in SRC.pop(role, []):
        bpy.data.objects.remove(o, do_unlink=True)

seats = []
for o in SRC['moon_steel']:
    me = o.data
    doomed = set()
    for fs in components(me):
        vs = {v for i in fs for v in me.polygons[i].vertices}
        ps = [me.vertices[i].co for i in vs]
        if (len(vs) == 32 and all(-52 < p.x < -26 and 148 < p.y < 163
                                  and -34.02 < p.z < -31.78 for p in ps)):
            doomed.update(fs)
            seats.append(o)
    if doomed:
        drop_faces(o, lambda f: f.index not in doomed)
if len(seats) != 2:
    raise RuntimeError('Moon cargo: expected both authored helmet seats')

before_boxes = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'tools', 'art_sources', 'moon_void_cases.glb'))
boxes = sorted((o for o in bpy.data.objects if o not in before_boxes and o.type == 'MESH'),
               key=lambda o: o.name)
if [o.name for o in boxes] != ['void_box_1', 'void_box_2']:
    raise RuntimeError('Moon cargo: expected two extracted Void meshes')

atlas = next(n.image for n in boxes[0].data.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE')
atlas.name = 'moon_void_crate_albedo'
IMGS.append(atlas)
crate_mat = tex_mat('moon_voidcrate', atlas, vcol=True, rough=0.82)
# The source uses two-sided cardboard flaps; preserve both sides on the open box.
crate_mat.use_backface_culling = False
for o, (r, side, width, yaw) in zip(boxes, ((149.82, 56.85, 12.4, -.20), (142.92, 72.38, 9.8, .25))):
    # Imported meshes are already normalized to a centered footprint at z=0.
    span = max(o.dimensions.x, o.dimensions.y)
    if span <= 0:
        raise RuntimeError('Moon cargo: invalid crate footprint')
    o.data.transform(Matrix.Rotation(AIRLOCK + yaw, 4, 'Z') @ Matrix.Scale(width / span, 4))
    o.data.transform(Matrix.Translation(g2b(*at(r, -33.99, side))))
    o.matrix_world = Matrix.Identity(4)
    o.data.materials.clear()
    o.data.materials.append(crate_mat)
    if col not in o.users_collection:
        col.objects.link(o)
    for collection in list(o.users_collection):
        if collection != col:
            collection.objects.unlink(o)
print('moon: two original Void cargo meshes fitted to the bench')

