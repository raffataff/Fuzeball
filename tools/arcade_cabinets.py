"""Arcade hardware, executed in the room builder after the legacy GLB import."""


def add_arcade_hardware():
    # The source is a single mesh. Follow the four different fascia outlines
    # in game coordinates, keeping all the original vinyl, CRTs and marquees.
    # Each row has the two trim centres, metal, marquee lower/upper fastening
    # strips, control deck front edge, kick plate, and bottom-to-top contour.
    cabinets = (
        (-174.98, -134.53, 'brass', (-212.7, 63.7, 75.7), (-200.8, 21.5), -205.8,
         [(-205.1, -39.7), (-205.1, 10.9), (-200.4, 13.8), (-200.3, 22.5),
          (-213.0, 27.6), (-224.6, 53.7), (-212.1, 62.1), (-213.3, 76.6), (-226, 77.3)]),
        (-131.45, -85.15, 'steel', (-207.5, 64.6, 77.6), (-196.65, 17.1), -205.35,
         [(-205.1, -41.4), (-205.1, 6.4), (-196.1, 9.9), (-196.1, 17.6),
          (-211.5, 24.5), (-221.6, 55.3), (-206.6, 62.8), (-206.6, 78.4), (-218, 78.7)]),
        (-76.02, -29.96, 'brass', (-205.65, 63.45, 79.05), (-194.15, 16.6), -202.7,
         [(-201.55, -42.7), (-201.55, 5), (-199.8, 7.2), (-194.7, 8.2),
          (-193, 18.1), (-205.9, 21.8), (-208.5, 24.2), (-217, 56),
          (-204.2, 62.6), (-204.4, 79.6), (-205.6, 80.3), (-220, 76.0)]),
        (-21.63, 30.99, 'steel', (-209.25, 51.65, 65.7), (-194.25, 3.6), -202.3,
         [(-201, -42.6), (-201, -9.3), (-199.4, -7.4), (-193.6, -4.3),
          (-192.95, -3.3), (-192.95, 4.4), (-193.6, 5.5), (-210.8, 10.2),
          (-212.5, 12.2), (-222.1, 42), (-221.2, 44), (-207.7, 50.9),
          (-207.7, 66.2), (-208.4, 67.5), (-221, 67.7)]),
    )

    def moulding(z, path, metal):
        # Extrude a rolled T-moulding with a metal inlay. Miter adjacent
        # sections so the highlights remain continuous through each turn.
        points = [Vector((x, y, z)) for x, y in path]
        edges = [(b - a).normalized() for a, b in zip(points, points[1:])]
        normals = [Vector((e.y, -e.x, 0)) for e in edges]
        section = [(-0.66, -0.62), (-0.66, 0.27), (-0.36, 0.61),
                   (0.36, 0.61), (0.66, 0.27), (0.66, -0.62)]
        verts = []
        for i, p in enumerate(points):
            a, b = normals[max(i-1, 0)], normals[min(i, len(normals)-1)]
            miter = (a + b) / (1 + a.dot(b))
            verts.extend(p + miter * d + Vector((0, 0, w)) for w, d in section)
        for material, strips in (('gun', (0, 1, 3, 4)), (metal, (2,))):
            faces = [(j, j+6, j+7, j+1) for k in range(len(edges))
                     for s in strips for j in [k*6+s]]
            put(material, Matrix.Identity(4), [(verts, faces, False)])

    for left, right, metal, header, lip, base, contour in cabinets:
        centre, width = (left+right)/2, right-left-1.3
        for side in (left, right):
            moulding(side, contour, metal)
        x, low, high = header
        for y in (low, high):
            box('gun', (x, y, centre), (1.45, 1.08, width))
            box(metal, (x+0.7, y+0.22, centre), (0.23, 0.27, width))
            for side in (left+2.1, right-2.1):
                cyl('steel', (x+0.86, y-0.1, side), 0.31, 0.34, 6, axis='x')
        x, y = lip
        box('rubber', (x, y, centre), (1.58, 1.55, width))
        box(metal, (x+0.75, y+0.23, centre), (0.28, 0.39, width))
        box('rubber', (base, -37.5, centre), (1.18, 4.8, width))
        box('steel', (base+0.58, -35.7, centre), (0.42, 0.79, width))
        for dy in (-1.35, -0.25):
            box('gun', (base+0.56, -37.5+dy, centre), (0.38, 0.54, width-1.4))

    # Steel collars around the existing joystick shafts, aligned to deck pitch.
    for x, y, z, pitch in ((-207.17, 24.5, -142.74, -15), (-204.46, 21.24, -115.1, -18),
                           (-204.46, 21.24, -93.1, -18), (-199.93, 20.86, -39.37, -16),
                           (-202.23, 6.94, -0.38, -16), (-202.23, 6.94, 20.44, -16)):
        put('steel', loc(x, y, z) @ rot_z(pitch), p_cyl(0.95, 0.62, 10, 0.69))

    # The old vending cavity is open from x=-232 to -200. Position the
    # stock behind the original rounded surround and ahead of its old rails.
    def can(y, z, paint):
        frame = loc(-208, y, z)
        steps = 8
        circles = [(math.cos(math.tau*(i+0.5)/steps), math.sin(math.tau*(i+0.5)/steps))
                   for i in range(steps)]
        def rings(profile):
            return [Vector((r*c, h, r*s)) for h, r in profile for c, s in circles]
        quads = [(i, i+steps, (i+1)%steps+steps, (i+1)%steps) for i in range(steps)]
        shell = rings([(0, 2.86), (0.65, 3.24), (10.85, 3.24), (11.78, 2.76)])
        put(paint, frame, [(shell, [tuple(j+k*steps for j in q) for k in range(3)
                                    for q in quads], True)])
        rim = rings([(11.78, 2.87), (12.24, 2.87)])
        put('steel', frame, [(rim, quads, True), (rim, [tuple(reversed(range(8, 16)))], False)])
        # Printed lightning mark, inset within the flat forward facet.
        mark = [Vector((3.025, h, w)) for h, w in
                ((9.45, -0.94), (9.45, 0.35), (6.55, 1.14), (6.55, 0.33),
                 (2.25, 1.0), (5.42, -1.14), (5.42, -0.29))]
        put('cream', frame, [(mark, [(0, 1, 2, 3), (0, 3, 6), (6, 3, 4, 5)], False)])

    mid = 152.15
    for y, paints in ((-1.0, ('red', 'yellow', 'blue')), (17.2, ('blue', 'red', 'yellow')),
                      (35.4, ('yellow', 'blue', 'red'))):
        box('steel', (-216.7, y-0.51, mid), (29.8, 1.02, 58.8))
        box('gun', (-201.9, y-0.5, mid), (0.81, 2.02, 55.4))
        box('steel', (-201.6, y+0.57, mid), (0.58, 0.32, 55.4))
        for i in range(6):
            z = mid + (i-2.5)*8.63
            can(y, z, paints[i//2])
            box('cream', (-201.42, y-0.47, z), (0.22, 0.72, 3.2))
    for z in (124.2, 180.1):
        box('gun', (-204.2, 25.2, z), (3.5, 60.4, 2.7))
        box('screen', (-202.35, 25.2, z), (0.42, 56.3, 0.48))
    box('rubber', (-197.7, -37.6, mid), (1.4, 6.95, 54))
    for y in (-39.7, -38.3, -36.9, -35.5):
        box('gun', (-196.9, y, mid), (0.97, 0.58, 52), tilt=-24)
    box('steel', (-197.5, -34.0, mid), (1.66, 0.67, 54.5))


add_arcade_hardware()
