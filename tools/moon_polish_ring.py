"""Recessed dome-ring fixtures using the existing Moon Base material batches."""


def dress_moon_ring():
    batches = {}

    def face(role, pts, target):
        vertices, faces = batches.setdefault(role, ([], []))
        q = [g2b(*p) for p in pts]
        if (q[1] - q[0]).cross(q[2] - q[0]).dot(g2b(*target)) < 0:
            q.reverse()
        i = len(vertices)
        vertices.extend(q)
        faces.append(tuple(range(i, i + len(q))))

    def arc(role, center, width, low, high, front, back, n=3, outward_lips=True):
        def p(r, y, t):
            return (r * math.cos(t), y, r * math.sin(t))

        edges = [center + (i / n - .5) * width / WALL_R for i in range(n + 1)]
        for i, (a, b) in enumerate(zip(edges, edges[1:])):
            t = (a + b) / 2
            face(role, [p(front, low, a), p(front, low, b), p(front, high, b), p(front, high, a)],
                 (-math.cos(t), 0, -math.sin(t)))
            if not outward_lips:
                continue
            for y, sign in ((low, -1), (high, 1)):
                face(role, [p(front, y, a), p(front, y, b), p(back, y, b), p(back, y, a)], (0, sign, 0))
            for k, s in ((a, -1), (b, 1)):
                if (s < 0 and i == 0) or (s > 0 and i == n - 1):
                    face(role, [p(front, low, k), p(back, low, k), p(back, high, k), p(front, high, k)],
                         (-s * math.sin(k), 0, s * math.cos(k)))

    for i in range(18):
        t = math.tau * (i + .5) / 18
        if abs((t - AIRLOCK + math.pi) % math.tau - math.pi) < DOOR_HALF + .12:
            continue
        # The lens is behind both rails, in front of the recessed backing plate.
        arc('panel', t, 33.0, -31.0, -27.0, WALL_R - .48, WALL_R + .30)
        arc('steel', t, 30.5, -30.65, -29.90, WALL_R - 1.32, WALL_R - .43)
        arc('steel', t, 30.5, -28.12, -27.37, WALL_R - 1.32, WALL_R - .43)
        arc('strip', t, 27.8, -29.78, -28.24, WALL_R - .76, WALL_R - .48, outward_lips=False)
        for sign in (-1, 1):
            arc('steel', t + sign * 15.1 / WALL_R, 1.4, -30.08, -27.98,
                WALL_R - 1.32, WALL_R - .44, n=1)
        # Change the existing bake source from a continuous ring to the centres
        # and ends of the cassettes. Total energy is close to the old strip.
        for side in (-10.5, 0., 10.5):
            a = t + side / WALL_R
            LAMPS.append((((WALL_R - 2.1) * math.cos(a), -29.08,
                           (WALL_R - 2.1) * math.sin(a)), 0xdfe8ff, 72))
        if i % 3 != 1:
            continue
        # A handful of access panels below the light, with shadow seams, inset
        # ventilation and metal captive screws at actual playable eye level.
        arc('steel', t, 19.0, -39.3, -33.2, WALL_R - .57, WALL_R + .14, n=2)
        arc('panel', t, 17.6, -38.85, -33.65, WALL_R - .69, WALL_R - .55, n=2)
        for y in (-37.6, -36.7, -35.8):
            arc('steel', t, 8.0, y, y + .29, WALL_R - .80, WALL_R - .68, n=2, outward_lips=False)
        for sign in (-1, 1):
            a = t + sign * 7.0 / WALL_R
            for y in (-38.0, -34.6):
                # Tiny hex crown; no occluded back or extra material.
                r = WALL_R - .84
                pts = [(r * math.cos(a + .49 * math.cos(k * math.tau / 6) / r),
                        y + .49 * math.sin(k * math.tau / 6),
                        r * math.sin(a + .49 * math.cos(k * math.tau / 6) / r)) for k in range(6)]
                face('steel', pts, (-math.cos(a), 0, -math.sin(a)))

    for role, (vertices, faces) in batches.items():
        o = make_mesh('moon_ring_detail_' + role, vertices, faces, MATS[role])
        if role in ('panel', 'steel'):
            prop_attrs(o, R.SURF_TILE[KIND['moon_' + role]])


dress_moon_ring()
