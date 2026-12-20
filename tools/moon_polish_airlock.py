"""Low-poly door joinery ; run after material setup, before the room bake."""


def polish_airlock(src, mats, kind, roomlib, g2b, at, cos_a, sin_a,
                   components, drop_faces, make_mesh, prop_attrs):
    # The authored outer door solid filled the opening in front of the leaf.
    # Remove that solid only, leaving the original leaf at r=173.75..175.25.
    doors = src.get('moon_door', [])
    matches = []
    for o in doors:
        me = o.data
        for faces in components(me):
            verts = {v for i in faces for v in me.polygons[i].vertices}
            xyz = [me.vertices[i].co for i in verts]
            r = [v.x * cos_a - v.y * sin_a for v in xyz]
            s = [-v.x * sin_a - v.y * cos_a for v in xyz]
            if (len(verts) == 8 and 171 < min(r) < 172 and 177 < max(r) < 178
                    and 20 < max(s) < 21 and -47 < min(v.z for v in xyz) < -46):
                matches.append((o, set(faces)))
    if len(matches) != 1:
        raise RuntimeError('Moon airlock: authored outer door solid not uniquely found')
    door, removed = matches[0]
    drop_faces(door, lambda f: f.index not in removed)

    batches = {}

    def box(mat, r0, r1, y0, y1, s0, s1):
        verts, faces = batches.setdefault(mat, ([], []))
        offset = len(verts)
        pts = ((r0,y0,s0), (r1,y0,s0), (r1,y1,s0), (r0,y1,s0),
               (r0,y0,s1), (r1,y0,s1), (r1,y1,s1), (r0,y1,s1))
        verts.extend(g2b(*at(*p)) for p in pts)
        faces.extend(tuple(offset+i for i in f) for f in
                     ((3,2,1,0), (4,5,6,7), (0,1,5,4),
                      (1,2,6,5), (2,3,7,6), (3,0,4,7)))

    # Narrow returns around the old opening; leave the visible face recessed.
    for s0, s1 in ((-19.3, -16.9), (16.9, 19.3)):
        box('panel', 171.3, 174.5, -43.8, -3.2, s0, s1)
    box('panel', 171.3, 174.5, -6.0, -3.2, -16.9, 16.9)
    box('panel', 171.3, 174.5, -43.8, -41.9, -16.9, 16.9)
    for s0, s1 in ((-16.9, -16.2), (16.2, 16.9)):
        box('steel', 172.5, 173.95, -41.9, -6, s0, s1)
    box('steel', 172.5, 173.95, -6.8, -6.0, -16.2, 16.2)
    box('steel', 172.5, 173.95, -41.9, -41.2, -16.2, 16.2)
    # Recessed seam and two shallow interlocking keeper blocks on the leaf.
    box('steel', 173.44, 173.78, -41.2, -6.8, -.42, .42)
    for y in (-34, -13):
        box('panel', 172.8, 173.82, y, y+2.5, -3.3, 3.3)
    # One compact jamb control, not another lamp. The original status fixture
    # stays untouched above the door and remains the sole amber spill source.
    box('panel', 169.7, 170.3, -24.2, -17.8, 18.35, 21.45)
    box('steel', 169.47, 169.75, -23.55, -18.45, 18.8, 21.0)
    box('tank', 169.34, 169.49, -20.15, -19.25, 19.2, 20.6)
    for y in (-22.85, -22.1):
        box('panel', 169.31, 169.48, y, y+.35, 19.35, 20.45)

    total = 0
    for role, (verts, faces) in batches.items():
        obj = make_mesh('moon_airlock_joinery_' + role, verts, faces, mats[role])
        title = mats[role].name
        if title in kind:
            prop_attrs(obj, roomlib.SURF_TILE[kind[title]])
        total += len(faces) * 2
    print(f'moon: recessed airlock ({total - 12} net triangles)')
