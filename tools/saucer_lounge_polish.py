# Geometry-only insert for the two Saucer Bar cocktail tables.
# Load these definitions into build_saucer_room.py's globals before ctable(),
# then call polish_saucer_lounge_table(M, top) in place of its old table body.
def polish_saucer_lounge_table(M, top):
    import math

    # Cast Art Deco plinth: same floor footprint, with a broader lower
    # pedestal, overhung brass foot trim and a distinct flared shoulder.
    put('dark', M, p_lathe([[(14.15,0), (14.75,.56),
                             (14.64,1.58), (13.86,2.15), (12.4,2.42)]], 12, False))
    put('brass', M, p_lathe([[(14.68,1.33),(14.9,1.51),(14.9,2.07),
                              (14.48,2.41),(13.85,2.48)]], 12, False))
    put('steel', M, p_lathe([[(13.78,2.44), (13.3,2.99), (10.44,3.72),
                              (9.18,4.18), (6.80,5.04),
                              (5.10,6.24), (4.60,7.81),(4.60,9.0)]], 12, False))
    put('brass', M, p_lathe([[(5.29,6.23),(5.19,6.85),(4.92,7.08),
                              (4.67,7.18)]], 12, False))

    # Knife-cut shaft flutes rather than a narrow smooth rod. A quartered
    # brass tongue catches the warm room light in each recessed channel.
    z0, z1 = 8.4, top - 10.4
    V, faces = [], []
    for z, scale in ((z0, 1.06),(z0+1.25,1.0),(z1-1.10,.86),(z1,.92)):
        for i in range(24):
            angle = 2*math.pi*i/24
            r = scale*(3.72 if i%3==1 else 4.45)
            V.append(Vector((math.cos(angle)*r, math.sin(angle)*r, z)))
    for j in range(3):
        for i in range(24):
            a,b=j*24+i,j*24+(i+1)%24
            faces.append((a,b,b+24,a+24))
    put('steel', M, [(V, faces, False)])
    for angle in (15,105,195,285):
        pivot = M @ rotz(angle)
        for z in (z0+3.48,):
            put('brass',pivot @ loc(3.99,0,z),p_box(0.82,0.88,3.9))
    put('steel', M, p_lathe([[(4.0,z1-.28),(4.18,z1+1.01),(5.3,top-7.45),
                             (6.84,top-5.61),(8.28,top-4.83),
                             (8.40,top-3.61),(6.65,top-3.35)]], 12, False))
    put('brass', M, p_lathe([[(6.25,top-6.14),(6.47,top-5.91),
                              (6.42,top-5.62),(6.19,top-5.45)]], 12, False))

    # Original surface height and maximum 20.55cm radius. The same timber
    # material now has a chamfered shoulder and a stout stepped guard apron.
    put('wood', M, p_lathe([[(6.15,top-3.48),(16.9,top-3.48),
                             (18.4,top-3.25),(19.47,top-2.77),
                             (20.02,top-1.91),(20.26,top-.73),
                             (19.60,top),(0,top)]], 24))
    put('dark', M, p_lathe([[(19.40,top-2.92),(19.92,top-2.70),
                             (20.18,top-2.29),(20.20,top-1.80)]], 24))
    put('brass', M, p_lathe([[(20.13,top-1.99),
                              (20.55,top-1.49),(20.55,top-.93),
                              (20.12,top-.54)]], 24))


