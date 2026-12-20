# Blender module for the three fictional Moon Base emergency bottles.
# Execute from build_moon_base.py after the airlock/ring pass, before light bake.
def polish_moon_extinguishers():
    bodies = SRC.get('moon_tank', [])
    if len(bodies) != 1:
        raise RuntimeError('Expected the original Moon Base bottle batch')
    mesh = bodies[0].data
    cylinders = []
    for polys in components(mesh):
        coords = [mesh.vertices[v].co for v in {v for p in polys for v in mesh.polygons[p].vertices}]
        lo = [min(p[i] for p in coords) for i in range(3)]
        hi = [max(p[i] for p in coords) for i in range(3)]
        if not (4.8 < hi[0] - lo[0] < 5.6 and 4.8 < hi[1] - lo[1] < 5.6 and
                abs(lo[2] - FY) < 0.20 and 21.5 < hi[2] - lo[2] < 22.5):
            raise RuntimeError('Unexpected Moon Base bottle dimensions; aborting the art pass')
        cylinders.append((Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2])), hi[2] - lo[2]))
        for p in polys:
            # Cylindrical wall and domed shoulder, not the planar underside.
            poly = mesh.polygons[p]
            if poly.center.z > FY + 0.2:
                poly.use_smooth = True
    if len(cylinders) != 3:
        raise RuntimeError('Expected three original Moon Base bottles')
    cylinders.sort(key=lambda pair: pair[0].y)

    mid = cylinders[1][0]
    inward = Vector((-mid.x, -mid.y, 0)).normalized()
    side = Vector((-inward.y, inward.x, 0))
    up = Vector((0, 0, 1))
    batches = {}

    def put(mat, vv, ff, smooth=()):
        vs, fs, ss = batches.setdefault(mat, ([], [], []))
        first = len(vs)
        vs.extend(vv)
        if not smooth:
            smooth = [False] * len(ff)
        fs.extend(tuple(first + i for i in f) for f in ff)
        ss.extend(smooth)

    def box(mat, center, size, ang=0):
        c, s = math.cos(ang), math.sin(ang)
        e0, e1 = inward * c + side * s, -inward * s + side * c
        x, y, z = (i * 0.5 for i in size)
        corners = ((-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z))
        faces = ((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7))
        put(mat, [center + e0*a + e1*b + up*d for a,b,d in corners], faces)

    def tube(mat, points, radii, steps=8):
        vv, ff, sm = [], [], []
        for k, (p, r) in enumerate(zip(points, radii)):
            axis = (points[min(k+1, len(points)-1)] - points[max(0,k-1)]).normalized()
            ref = side if abs(axis.dot(side)) < .92 else inward
            t = (ref - axis * axis.dot(ref)).normalized()
            w = axis.cross(t)
            for i in range(steps):
                a = i * 2 * math.pi / steps
                vv.append(p + r * (t * math.cos(a) + w * math.sin(a)))
        for j in range(len(points)-1):
            for i in range(steps):
                a, b = j*steps+i, j*steps+(i+1)%steps
                ff.append((a,b,b+steps,a+steps))
                sm.append(True)
        ff.extend((tuple(reversed(range(steps))), tuple(range(len(vv)-steps,len(vv)))))
        sm.extend((False,False))
        put(mat,vv,ff,sm)

    def wrap(mat, origin, radius, a, b, z0, z1, steps=5):
        vv = []
        for z in (z0,z1):
            for i in range(steps+1):
                angle = a + (b-a)*i/steps
                vv.append(origin + radius*(math.cos(angle)*inward + math.sin(angle)*side) + up*z)
        stride = steps+1
        put(mat,vv,[(i,i+1,i+1+stride,i+stride) for i in range(steps)],[True]*steps)

    # A horizontal stowage cradle and floor saddles, not floating accessories.
    # The cradle is on the shell side of the authored cylinder row.
    span = (cylinders[-1][0] - cylinders[0][0]).length
    box('steel', mid - 3.34*inward + up*11.25, (1.12, span+5.6, 1.25))
    for j in (-1,1):
        end = mid - 5.05*inward + side*j*(span/2+1.3)
        box('panel', end+up*7.6,(3.5,1.4,9.0))
        box('steel', end+up*.52,(4.9,3.25,1.0))
    def add_one(origin, top, index):
        # Foot boot, split retention hoop and cream identification decal.
        # The arc is split around a little latch with no coplanar overlaps.
        wrap('panel',origin,2.64,-math.pi,math.pi,0.15,1.12,12)
        wrap('steel',origin,2.658,-2.77,2.62,10.65,11.42,12)
        wrap('panel',origin,2.694,-0.28,0.28,10.54,11.49,3)
        wrap('suitwhite',origin,2.638,-0.56,0.50,13.05,17.20,5)
        wrap('door',origin,2.675,-0.56,0.50,16.37,17.20,5)
        for a in (-.32,-.10,.12):
            wrap('panel',origin,2.676,a,a+.074,14.12,15.93,1)
        wrap('tank',origin,2.677,-.36,.31,13.51,13.79,3)
        # Neck, collar and low-profile squeeze handle. Pegs, grips and stems
        # are only visual silhouettes in the game, not a functioning valve.
        def p(x,y,z):
            return origin + inward*x + side*y + up*z
        tube('steel',[p(0,0,top-.28),p(0,0,top+.53),p(0,0,top+1.02)],[1.17,1.17,.77],10)
        box('tank',p(-.12,0,top+1.24),(1.65,1.50,.54))
        box('steel',p( .48,0,top+1.62),(2.02,.82,.36),-.09)
        box('tank',p(1.23,0,top+2.18),(2.65,.69,.38),-.09)
        box('panel',p(2.27,-.06,top+2.16),(.65,.81,.46),-.09)
        tube('suitwhite',[p(-.43,-.68,top+1.34),p(-.43,-.95,top+1.34)],[.30,.30],7)
        # A short hose arcs away from the collar, lies against the shell side,
        # and ends in a dark stowed nozzle rather than floating off the bottle.
        sign = 1 if index != 1 else -1
        path = ((-.20,.66,top+1.20),(.54,1.51,top+1.22),(.94,2.33,top+.56),
                (.96,2.60,top-.62),(1.12,2.56,top-2.54),(1.40,2.23,top-5.35),(1.49,2.09,top-7.35))
        hose = [p(x,y*sign,z) for x,y,z in path]
        tube('panel',hose,[.24,.23,.23,.23,.22,.22,.22],7)
        tube('steel',[hose[-1]+up*.27,hose[-1]-up*.36,hose[-1]-up*.67],[.34,.34,.27],8)
        box('steel',p(1.20,2.22*sign,top-6.82),(.76,.70,.48),sign*.26)

    for i,(origin, height) in enumerate(cylinders):
        add_one(origin,height,i)
    triangles = 0
    for name,(points,faces,smooth) in batches.items():
        o = make_mesh('moon_emergency_' + name, points, faces, MATS[name])
        o.data.polygons.foreach_set('use_smooth', smooth)
        prop_attrs(o, R.SURF_TILE[KIND['moon_' + name]])
        triangles += sum(len(f)-2 for f in faces)
    print(f'moon: extinguisher hardware on {len(cylinders)} authored bottles, {triangles} detail triangles, {len(batches)} shared materials')

polish_moon_extinguishers()

