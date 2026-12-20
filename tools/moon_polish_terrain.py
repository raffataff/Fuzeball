# Lunar exterior relief; exec from build_moon_base.py after assigning ROLE
# materials, before the existing terrain and boulder UV passes.
# All coordinates below are game-space centimeters (game Z is -Blender Y).
def polish_moon_terrain():
    terrain = SRC.get('moon_terrain', [])
    if not terrain:
        raise RuntimeError('Moon horizon polish requires the authored terrain mesh')
    # Three distinct, worn impact forms. The two at -Z frame the normal
    # interior view and the third is caught by the reverse survey angle.
    # Each tuple is center, elliptical radii, twist, floor depth and rim height.
    craters = (
        (-190, -333, 66, 49, -0.36, 18.0, 7.4),
        ( 144, -396, 54, 43,  0.54, 15.5, 6.0),
        (-359,   99, 68, 55, -0.63, 18.0, 6.5),
    )

    def ease(a, b, v):
        t = min(1.0, max(0.0, (v - a) / (b - a)))
        return t * t * (3.0 - 2.0 * t)

    def displacement(x, y):
        z = -y
        # Preserve the dome skirt, airlock approach and the original outer edge.
        r = math.hypot(x, z)
        envelope = ease(236, 286, r) * (1 - ease(507, 567, r))
        if envelope <= 0:
            return 0.0
        value = 0.0
        for cx, cz, rx, rz, angle, depth, rim in craters:
            dx, dz = x - cx, z - cz
            u = (math.cos(angle) * dx + math.sin(angle) * dz) / rx
            v = (-math.sin(angle) * dx + math.cos(angle) * dz) / rz
            phi = math.atan2(v, u)
            rr = math.hypot(u, v) / (1.0 + 0.065 * math.sin(3 * phi + 0.4) + 0.037 * math.cos(5 * phi - 1.0))
            if rr >= 1.40:
                continue
            # Rounded floor, a low broken rim and a rolling ejecta skirt.
            bowl = -depth * (1.0 - ease(0.24, 0.94, rr))
            crown = rim * (ease(0.67, 0.96, rr) * (1 - ease(1.0, 1.39, rr)))
            crown *= 0.72 + 0.16 * math.sin(2 * phi - 0.6) + 0.12 * math.cos(5 * phi + 0.3)
            value += bowl + crown
        # Quiet, aperiodic ridge breaks on the far ridge instead of a uniform
        # scallop. Leave the existing high center, terrain limits, and Earth unobstructed.
        rel = ease(375, 482, r)
        phi = math.atan2(z, x)
        value += rel * (5.6 * math.sin(5 * phi + 0.3) + 3.7 * math.cos(9 * phi - 0.4)) * 0.71
        return value * envelope

    moved = 0
    for obj in terrain:
        for vert in obj.data.vertices:
            delta = displacement(vert.co.x, vert.co.y)
            if abs(delta) > 0.001:
                vert.co.z += delta
                moved += 1
        obj.data.update()
    # Keep already-authored boulders sitting at the same depth below the
    # surface; never drag a whole cluster by changing only a subset of faces.
    for obj in SRC.get('moon_boulder', []):
        mesh = obj.data
        for indexes in components(mesh):
            verts = {i for pi in indexes for i in mesh.polygons[pi].vertices}
            center = sum((mesh.vertices[i].co for i in verts), Vector()) / len(verts)
            delta = displacement(center.x, center.y)
            for i in verts:
                mesh.vertices[i].co.z += delta
        mesh.update()

    coords, polys = [], []
    for obj in terrain:
        base = len(coords)
        coords.extend(v.co.copy() for v in obj.data.vertices)
        polys.extend(tuple(base + vi for vi in f.vertices) for f in obj.data.polygons)
    bvh = BVHTree.FromPolygons(coords, polys)
    stones = (
        # Crater ejecta left: a paired ledge with a small outlier, not a line.
        (-158, -280, 12, 8, 7.8, -0.53), (-174, -281, 8.1, 5.0, 5.0, 0.28), (-164, -263, 5.5, 4.1, 3.0, 1.1),
        # Window right: fractured breccia just ahead of the main right rim.
        (117, -344, 15, 9.1, 11, 0.67), (132, -338, 9.5, 6.7, 5.5, 0.23), (107, -330, 6.2, 4.9, 4.2, -0.63),
        # Peripheral rim: keep the cluster nominally lower than the dome sill.
        (-306, 119, 11, 8.1, 7.6, 0.49), (-317, 127, 8.5, 5.2, 5.3, -0.39),
    )
    rock_V, rock_F = [], []
    rng = np.random.default_rng(SEED + 9127)
    planted = 0
    for x, z, rx, rz, height, turn in stones:
        ground, _, _, _ = bvh.ray_cast(Vector((x, -z, 135)), Vector((0, 0, -1)), 250)
        if ground is None:
            raise RuntimeError(f'Moon breccia cluster is outside authored ground: ({x},{z})')
        start = len(rock_V)
        count = 6
        # Follow the terrain at each individual footprint, keeping the entire
        # lower shoulder buried even on a steep crater edge.
        for ring, (spread, lift) in enumerate(((1.0, -0.30), (0.77, 0.50), (0.46, 0.83))):
            for i in range(count):
                a = i / count * 2 * math.pi + float(rng.uniform(-0.16, 0.16))
                u = rx * spread * math.cos(a) + ring * rx * .07
                v = rz * spread * math.sin(a) - ring * rz * .06
                bx = x + math.cos(turn) * u - math.sin(turn) * v
                by = -z + math.sin(turn) * u + math.cos(turn) * v
                at_ground, _, _, _ = bvh.ray_cast(Vector((bx, by, 135)), Vector((0, 0, -1)), 250)
                bh = at_ground.z if at_ground is not None else ground.z
                rock_V.append(Vector((bx, by, bh + height * (lift + float(rng.uniform(-0.10, 0.11))))))
        top = len(rock_V)
        rock_V.append(Vector((x + rx * .19, -z - rz * .13, ground.z + height)))
        for i in range(count):
            j = (i + 1) % count
            for r in (0, 1):
                a, b = start + r * count + i, start + r * count + j
                c, d = b + count, a + count
                rock_F.extend(((a, b, d), (b, c, d)) if i % 2 else ((a, b, c), (a, c, d)))
            rock_F.append((start + 2 * count + i, start + 2 * count + j, top))
        # Deliberately not capped underneath: the first ring is in the ground.
        planted += 1
    if rock_F:
        rocks = make_mesh('moon_terrain_breccia', rock_V, rock_F, MATS['terrain'])
        SRC.setdefault('moon_boulder', []).append(rocks)
    print(f'moon: horizon relief {len(craters)} craters, {moved} terrain vertices, {planted} planted rocks, {len(rock_F)} added triangles')
polish_moon_terrain()

