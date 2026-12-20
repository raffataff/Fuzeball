# Saucer Bar hatch art, invoked at the original wheel/porthole section by
# build_saucer_room.py. Reuses its hatch-local Mh frame and material batches.
def polish_saucer_hatch():
    import math

    def corner_path(hx, lo, hi, r, samples=3):
        corners = ((hx-r,lo+r,-90), (hx-r,hi-r,0),
                   (-hx+r,hi-r,90), (-hx+r,lo+r,180))
        out = []
        for x,z,start in corners:
            for i in range(samples + 1):
                a = math.radians(start + 90*i/samples)
                out.append((x + r*math.cos(a),z + r*math.sin(a)))
        return out

    def seal(mat, profile):
        # Section rows proceed from the outer skirt along the face and back
        # into the door rebate. Each row wraps the real softened leaf corners.
        V, F = [], []
        rings = []
        for hx, lo, hi, r, depth in profile:
            row = list(range(len(V), len(V)+16))
            rings.append(row)
            V.extend(Vector((x,depth,z)) for x,z in corner_path(hx,lo,hi,r))
        for a,b in zip(rings[:-1], rings[1:]):
            for i in range(len(a)):
                j=(i+1)%len(a)
                F.append((a[i],a[j],b[j],b[i]))
        put(mat,Mh,[(V,F,False)])

    # Rebate sits behind the inner lip. Keep this trim below the depth of
    # the original yellow striped rails and honor the existing threshold.
    seal('steel', [(34.4,2.2,123.8,4.8,-1.55),
                   (33.8,2.8,123.2,4.4,-3.12),
                   (32.5,4.1,121.9,3.6,-3.12),
                   (32.2,4.4,121.6,3.4,-2.45)])
    seal('dark', [(32.95,3.65,122.35,4.0,-2.90),
                  (32.48,4.12,121.88,3.7,-3.25),
                  (31.68,4.92,121.08,3.0,-3.18),
                  (31.55,5.05,120.95,2.9,-2.36)])

    # Vintage handwheel: dished backplate and visible hub, with three sturdy
    # tapered-looking spokes and a stand-off ring that reads as a real grip.
    wheel = Mh @ loc(0,-3.2,52) @ rotx(90)
    put('dark',wheel,p_cyl(7.0,1.25,18,cz=.23))
    put('steel',wheel,p_lathe([[(5.7,.68),(5.7,1.04),(5.2,1.38),
                               (3.7,1.38),(3.5,1.08),(3.5,.54)]],18))
    put('brass',wheel,p_cyl(3.25,3.4,14,cz=1.85))
    put('steel',wheel @ loc(0,0,3.75),p_cyl(1.35,.68,6))
    for a in (90,210,330):
        spoke = wheel @ rotz(a)
        put('steel',spoke @ loc(6.25,0,2.25),p_box(9.65,1.66,1.36,.29))
        put('brass',spoke @ loc(10.73,0,2.27),p_cyl(1.30,1.40,9))
    put('brass',wheel @ loc(0,0,2.78),p_torus(11.15,1.45,24,5))

    # Proud machined bezel with a recessed dark inner liner and inset lens.
    # Reuse the single teal indicator, instead of adding a second light.
    port = Mh @ loc(0,-2.7,91) @ rotx(90)
    put('steel',port,p_lathe([[(11.4,.1),(11.4,.44),(11.1,1.04),
                              (10.34,1.58),(8.52,1.58),(8.1,1.18),(8.1,.10)]],24))
    put('brass',port,p_lathe([[(10.36,1.58),(10.16,2.18),(9.61,2.44),
                              (8.76,2.44),(8.43,2.18),(8.28,1.55)]],24))
    put('dark',port,p_lathe([[(8.43,2.18),(8.10,1.83),(8.06,.78),
                             (7.54,.48),(0,.48)]],24))
    put('tealglow',port @ loc(3.4,-.2,.63),p_cyl(.88,.26,8))
    for a in (30,150,270):
        t=math.radians(a)
        put('steel',port @ loc(9.2*math.cos(t),9.2*math.sin(t),2.58),p_cyl(.48,.36,6))

    # A contrasting pivoting latch silhouette on the right-hand jamb, tied
    # visually to discreet latch receivers further down the frame.
    latch = Mh @ loc(23.9,-3.40,69)
    put('dark',latch,p_rbox(9.8,1.36,20.1,.92,1))
    put('steel',latch @ loc(0,-.99,0),p_rbox(8.1,1.05,17.65,.8,1))
    put('brass',latch @ loc(-1.38,-2.09,4.02) @ rotx(90),p_cyl(2.13,1.65,12))
    put('dark',latch @ loc(-1.38,-3.05,4.02) @ rotx(90),p_cyl(.81,.45,8))
    # Offset bridge and lowered finger grip, with a visible negative space.
    put('brass',latch,p_tube([(-1.38,-2.40,4.02),(.35,-4.40,2.95),
                              (2.41,-4.64,-2.12),(3.43,-4.02,-5.0)],.84,7))
    grip = latch @ loc(2.45,-4.61,-2.50) @ roty(-20)
    put('dark',grip,p_cyl(1.02,4.72,9))
    put('brass',grip @ loc(0,0,-2.28),p_cyl(1.08,.56,9))
    put('steel',Mh @ loc(30.90,-3.84,68.8),p_rbox(4.2,2.2,9.15,.50,1))
    for hz in (24.0,45.0,99.0,110.0):
        put('steel',Mh @ loc(32.15,-3.85,hz),p_box(4.4,2.1,3.45,.32))
        put('brass',Mh @ loc(30.72,-5.00,hz),p_box(1.35,.55,2.25,.14))
    print('saucer: polished hatch gasket, three-spoke handwheel, inspection bezel, and jamb latch')

polish_saucer_hatch()

