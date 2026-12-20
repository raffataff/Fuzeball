"""Starport concourse fixtures. Executed by build_arcade_room.py before batching."""


def build_arcade_furniture():
    def count():
        return sum(len(face) - 2 for batch in ACC.values() for face in batch.F)

    before = count()

    def turned(mat, base, profile, n=16, cap=False):
        # Trace the section from foot to lip, then inwards for an open mouth.
        # Separate flat caps keep the side's radial normals at the rim.
        ring = [(math.cos(k * math.tau / n), math.sin(k * math.tau / n)) for k in range(n)]
        verts = [Vector((r * x, y, r * z)) for r, y in profile for x, z in ring]
        faces = []
        for i in range(0, len(verts) - n, n):
            for j in range(n):
                a, b = i + j, i + (j + 1) % n
                faces.append((a, a + n, b + n, b))
        parts = [(verts, faces, True)]
        if cap:
            parts.append((verts[-n:], [tuple(reversed(range(n)))], False))
        put(mat, base, parts)

    def block(mat, frame, pos, size, angle=0):
        put(mat, frame @ loc(*pos) @ rot_z(angle), p_box(*size))

    # The change kiosk faces +X. Form a folded steel shell with clipped
    # corners, recessed kick panel and a shallow chamfer below the crown.
    kiosk = loc(-248, FL, CZ) @ rot_y(90)
    corners = [(-14, -11), (14, -11), (16, -9), (16, 9),
               (14, 11), (-14, 11), (-16, 9), (-16, -9)]
    v = [Vector((x * f, h, z * f)) for h, f in ((2, 1), (66, 1), (68, .91))
         for x, z in corners]
    faces = [(i+j, i+j+8, i+(j+1)%8+8, i+(j+1)%8)
             for i in (0, 8) for j in range(8)]
    put('gun', kiosk, [(v, faces + [tuple(range(23, 15, -1))], False)])

    def panel(mat, x, y, depth, w, h, thickness):
        block(mat, kiosk, (x, y, depth), (w, h, thickness))

    panel('rubber', 0, 1, 0, 29, 2, 19)
    panel('rubber', 0, 39, 11, 26.5, 42, 1)
    panel('steel', 0, 39, 11.5, 25.4, 41, .7)
    panel('red', 0, 62, 11, 27.5, 3, .8)
    for side in (-1, 1):
        panel('brass', 13.5 * side, 37, 11, .65, 46, .6)
        for i in range(6):
            panel('rubber', side * 16, 51 + i * 1.55, 0, .24, .72, 11)
        for y in (20, 58):
            put('gun', kiosk @ loc(side * 11, y, 11.91) @ rot_x(90), p_cyl(.53, .24, 6))

    # Amber token slot, mint seven-segment readout, selection keys and
    # the folded lip of the return tray.
    panel('gun', 0, 52, 12, 17, 10, 1)
    panel('screen', 0, 52, 12.47, 14, 7, .25)
    panel('rubber', 0, 57, 13, 18, .65, 3)
    for sign in (-1, 1):
        for dy in (-2.3, 0, 2.3):
            panel('gun', sign * 2.25, 52 + dy, 12.63, 3.1, .63, .15)
        for dy in (-1, 1):
            panel('gun', sign * (2.25 - dy * 1.42), 52 + dy * 1.15, 12.63, .58, 1.8, .15)
    panel('gun', 7, 39, 12, 5, 9, 1)
    panel('brass', 7, 39, 12.7, 3.6, 7.6, 1)
    panel('rubber', 7, 39, 13.2, .75, 5.4, .2)
    panel('gun', -4, 39, 12, 11, 7, .9)
    for i, colour in enumerate(('red', 'cream', 'yellow')):
        put(colour, kiosk @ loc(i * 3.4 - 7.4, 39, 12.8) @ rot_x(90), p_cyl(1.27, 1.3, 10, 1.12))
    panel('rubber', 0, 24, 12, 14, 7.5, .75)
    panel('gun', 0, 20.8, 13.8, 15, 1, 4.3)
    for s in (-1, 1):
        panel('gun', s * 7, 22.7, 13.8, 1, 3, 4.3)
    panel('brass', 0, 21.4, 15.75, 15, 1.6, .6)
    for i in range(3):
        panel('door', 0, 8 + 2*i, 11, 18, .8, .7)

    # Spun wastebasket with a rubber boot, rolled hood and dark throat.
    bin_base = loc(-246, FL, 104)
    turned('rubber', bin_base, [(5.8, 0), (6.2, .45), (6.2, 1.5)])
    turned('steel', bin_base, [(6, 1.4), (6.55, 18.6), (7, 19.2)])
    turned('rubber', bin_base, [(7, 19), (7.1, 20.5), (6.2, 21.6),
                                (4.65, 21.6), (4.3, 21), (4.3, 16)], cap=True)
    turned('brass', bin_base, [(6.59, 17.3), (6.61, 18)])

    # Keep the slatted pallet; the shared Void boxes are fitted before the bake.
    for x in (-15, 0, 15):
        box('wood', (222+x, FL+1.5, 176), (5, 3, 36))
    for i in range(6):
        box('crate', (222, FL+3.5, 161+6*i), (36, 1, 5.4))
    # Wall-mounted cylinder with retaining strap, squeeze lever, dial,
    # instruction label and a short discharge hose.
    tank = loc(-60, FL, Z1-4.8)
    block('gun', tank, (0, 18, 3.9), (5, 24, 1.8))
    turned('red', tank, [(3.4, 4), (4.15, 5), (4.15, 27), (3.94, 28.6),
                          (3.2, 30), (1.45, 31), (1.45, 32.4)])
    turned('rubber', tank, [(4.2, 4), (4.28, 6)])
    turned('steel', tank, [(4.21, 11), (4.21, 12.5)])
    turned('brass', tank, [(1.55, 32), (1.55, 34.5)], 12, True)
    block('cream', tank, (0, 20, -3.97), (4.5, 8, .55))
    for i in range(3):
        block('red' if i == 0 else 'gun', tank, (0, 22.7 - i*1.8, -4.26),
              (3.72-i*.5, 1 if i == 0 else .42, .15))
    block('gun', tank, (2.7, 34.5, 0), (8.8, 1, 1.6), -8)
    block('red', tank, (2.7, 36.2, 0), (9, .8, 1.45), 9)
    put('steel', tank @ loc(0, 33, -2) @ rot_x(90), p_cyl(1.57, 1.7, 12))
    put('cream', tank @ loc(0, 33, -2.9) @ rot_x(90), p_cyl(1.17, .3, 12))
    block('gun', tank, (.27, 33.3, -3.13), (.23, 1.3, .2), -43)
    for x, y, h, angle in ((-3, 33, 4.5, 90), (-5.6, 31.9, 3.5, 38),
                           (-6.35, 25.3, 11, 0)):
        put('rubber', tank @ loc(x, y, 0) @ rot_z(angle), p_cyl(.65, h, 8))
    turned('gun', tank @ loc(-6.35, 0, 0), [(1.62, 14), (.91, 20)], 10)

    # Three takeaway cups with rolled lips and coloured sleeves.
    for x, z, colour in ((-60, Z0+3.5, 'blue'), (-24, Z0+3, 'red'), (X1-3.5, 48, 'blue')):
        cup = loc(x, SILL+3, z)
        turned('cream', cup, [(1.62, 0), (2.22, 4.5)], 12)
        turned(colour, cup, [(1.84, 1.2), (2.1, 3.15)], 12)
        turned('rubber', cup, [(2.32, 4.35), (2.32, 4.68), (2.04, 5.1)], 12, True)

    # Folded, double-sided leaves on a rosette in a glazed planter.
    pot = loc(104, SILL+3, Z0+3)
    turned('red', pot, [(2.8, 0), (3.85, 5), (4.15, 5.1), (4.15, 6.35), (3.46, 6.35)])
    turned('wood', pot, [(3.61, 5.9), (3.61, 6.16)], cap=True)
    for i in range(17):
        length = 6.5 - .29*i
        height = 8 + .43*i + .75*math.sin(i*3)
        verts = [Vector(p) for p in ((0, 5.85, 0), (-1.45, height-.42, length*.55),
                 (0, height+.22, length*.53), (1.45, height-.42, length*.55),
                 (0, height+.45+i*.14, length))]
        faces = [(0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)]
        put('plant', pot @ rot_y(137.5*i), [(verts, faces, False),
                                             (verts, [f[::-1] for f in faces], False)])
    print('arcade: %d furniture triangles' % (count() - before))


build_arcade_furniture()

