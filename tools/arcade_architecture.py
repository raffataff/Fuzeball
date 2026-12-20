"""Starport Arcade fittings. Executed in build_arcade_room.py before mesh assembly."""


def arcade_fittings():
    # Local +Z faces the room. All the stamped pieces land on existing solids,
    # so omit their buried backs. Give the perimeter a sloping highlight band.
    def stamp(frame, mat, x, y, z, w, h, depth, bevel, clip=0):
        def rim(d, t):
            u, v = w / 2 - d, h / 2 - d
            if clip:
                k = clip - .586 * d
                pts = [(-u+k,-v), (u-k,-v), (u,-v+k), (u,v-k),
                       (u-k,v), (-u+k,v), (-u,v-k), (-u,-v+k)]
            else:
                pts = [(-u,-v), (u,-v), (u,v), (-u,v)]
            return [Vector((a,b,t)) for a,b in pts]
        verts = rim(0, 0)
        n = len(verts)
        verts += rim(bevel, depth)
        faces = [(i, (i+1)%n, n+(i+1)%n, n+i) for i in range(n)]
        faces.append(tuple(range(n, 2*n)))
        put(mat, frame @ loc(x,y,z), [(verts, faces, False)])

    def stud(frame, x, y, z, r=.65, mat='steel'):
        # Tapered hex heads, only the exposed barrel and crown.
        parts = p_cyl(r, .42, 6, r*.82)
        put(mat, frame @ loc(x,y,z+.16) @ rot_x(90), [parts[0], parts[2]])

    # Pressure glazing. A raised rib on each original mullion runs under a
    # pair of wider cast shoes. The black strips are glazing seals.
    for bay_frame, half in ((loc(0,0,Z0), BX), (loc(X1,0,0) @ rot_y(-90), RZ)):
        mid = (SILL + HEAD)/2
        for edge in (-1, 1):
            stamp(bay_frame, 'door', edge*(half-.5), mid, -.1, 5.4, HEAD-SILL, 1.55, .85, 1.6)
            stamp(bay_frame, 'rubber', edge*(half-3), mid, -7, 1.7, HEAD-SILL-5, 1.8, .36)
            stamp(bay_frame, 'rubber', 0, mid+edge*((HEAD-SILL)/2-3), -7.2,
                  2*half-5, 1.7, 1.3, .3)
        stamp(bay_frame, 'door', 0, HEAD-1.6, -.12, 2*half-5.6, 3.4, 1.6, .6)
        stamp(bay_frame, 'gun', 0, SILL-.8, -.1, 2*half+4, 2.1, 5.8, .45)
        for i in range(1, NPANE):
            x = (half-3)*(2*i/NPANE-1)
            stamp(bay_frame, 'steel', x, mid, -GLASS_IN+2.1, 1.55, HEAD-SILL-10, .72, .35)
            for edge in (-1, 1):
                y = mid + edge*((HEAD-SILL)/2-5.7)
                stamp(bay_frame, 'door', x, y, -GLASS_IN+1.9, 5.4, 6.3, 3.1, 1.05, 1.6)
                stud(bay_frame, x, y, -GLASS_IN+5, .83, 'brass')

        # Return-air registers in the plinth below each shelf.
        for x in (-half*.66, 0, half*.66):
            stamp(bay_frame, 'gun', x, FL+12, -.1, 34, 8.8, 1.05, .62, 2)
            stamp(bay_frame, 'rubber', x, FL+12, .9, 29, 6.3, .28, .22)
            for dy in (-1.8, 0, 1.8):
                stamp(bay_frame, 'door', x, FL+12+dy, 1.1, 27, 1.15, .9, .38)

    # Dock hatch. Keep the lit lens, existing pull, and hazard sill exposed.
    door = loc(DX,0,Z0)
    for side in (-1, 1):
        x = side*29
        stamp(door, 'door', x, -2, 5.95, 5.8, 81, 1.4, .7, 2)
        stamp(door, 'rubber', side*25, -4, 2.9, 1.65, 71, 1.6, .35)
        for y in (-31, 23):
            stamp(door, 'steel', x, y, 7.25, 5.1, 8, .95, .55, 1.5)
            stud(door, x, y, 8.2, 1.05, 'gun')
        for y in (-41, 33):
            for i in range(4):
                stripe = door @ loc(side*(6+5*i),y,3.46) @ rot_z(-side*29)
                stamp(stripe, 'gun', 0, 0, 0, 2.2, 3, .16, .05)
    stamp(door, 'door', 0, 38, 5.95, 50, 5.6, 1.5, .65, 2.1)
    stamp(door, 'rubber', 0, 38, 7.4, 28, 2, .18, .1)
    stamp(door, 'brass', 0, 38, 7.52, 21, .88, .28, .15)
    stamp(door, 'gun', 0, -26, 2.92, 44, 20, .79, .7, 4.7)
    stamp(door, 'door', 0, -26, 3.65, 41, 17.4, .92, .75, 4.1)
    for y in (-31, -26, -21):
        stamp(door, 'gun', 0, y, 4.5, 29, 2.5, .53, .6, .95)
    for y in (-12.5, 4.5):
        stamp(door, 'gun', 17, y, 2.94, 8.1, 5, 1.9, .8, 1.4)
        stamp(door, 'brass', 17, y, 4.75, 4.2, 2, 1.65, .33)
    stamp(door, 'rubber', 17, -4, 5.8, 3.2, 13, .65, .49)
    # Annular retainer, leaving space for the glow card at z=5.
    for mat, r0, r1, z0, z1 in (('rubber',11,10,2.96,3.85), ('brass',10,8.74,3.84,4.39)):
        n = 24
        ring = [Vector((r*math.cos(i*math.tau/n), r*math.sin(i*math.tau/n), z))
                for r,z in ((r0,z0),(r1,z1)) for i in range(n)]
        faces = [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
        put(mat, door @ loc(0,14,0), [(ring, faces, True)])
    for i in range(8):
        a = i*math.tau/8
        stud(door, 7.6*math.cos(a), 14+7.6*math.sin(a), 4.3, .53, 'gun')

    # Caged berth lights. A shallow conical shade, ferrule and two guards
    # stay behind the lamp sample point and leave the downlight path open.
    for wall, direction, xs in ((Z0,1,(-236,-196,194,242)), (Z1,-1,(-14,134))):
        for x in xs:
            base = loc(x,0,wall) @ rot_y(0 if direction==1 else 180)
            stamp(base, 'gun', 0, 59.5, -.1, 8, 15, 1.8, .83, 2)
            for mat, y, r, top, height in (('gun',64.25,4.45,2.7,1.9),
                                             ('brass',56.35,2.85,3.48,1.25)):
                put(mat, base @ loc(0,y,5.6), p_cyl(r,height,12,top))
            for side in (-1,1):
                stamp(base, 'gun', side*2.7, 60.1, 6.7, .52, 7.45, 1.0, .12)

    # Flanged joists with bolted splice plates at the four cross runs.
    ceiling = loc(0,CEIL,0) @ rot_x(90)
    for x in (-175,-58,58,175):
        stamp(ceiling, 'door', x, 0, 9.85, 12, D_ROOM, 1.6, .6)
        stamp(ceiling, 'gun', x, 0, 11.35, 7, D_ROOM, .5, .36)
        for z in (-120,120):
            stamp(ceiling, 'gun', x, z, 11.2, 14, 15, 1.58, .8, 3.3)
            for side in (-1,1):
                stud(ceiling, x+side*4, z, 12.78, .92)
    for z in (-120,120):
        stamp(ceiling, 'door', 0, z, 6.95, W_ROOM, 8.4, 1.35, .65)
    for x in (-118,118):
        for z in (-70,70):
            for side in (-1,1):
                stamp(ceiling, 'steel', x, z+side*4.25, 1.1, 70, 1.35, 1.6, .33)
                stamp(ceiling, 'door', x+side*36.6, z, .7, 4.1, 10.6, 2.25, .75, 1.5)
    # Narrow trim around the original illuminated sign.
    for side in (-1,1):
        stamp(loc(0,76,Z0), 'brass', 0, side*15.4, 3.45, 153, 1.15, .68, .24)
        for y in (62,90):
            stud(loc(0,0,Z0), side*79, y, 3.7, .8, 'gun')


arcade_fittings()

