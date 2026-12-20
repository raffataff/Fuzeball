"""Bake Classic hardware onto the existing GLBs without re-encoding their textures.
blender -b --factory-startup -P tools/build_classic_trim.py
Reads untrimmed models from tools/build/classic-original/ or -- <source folder>.
Stages the new GLBs in tools/build/classic/ for review before installation.
"""
import bpy, bmesh, json, struct, sys
from pathlib import Path
from math import pi, sin, cos
from collections import defaultdict


root=Path(__file__).resolve().parents[1]
source=Path(sys.argv[sys.argv.index('--')+1]) if '--' in sys.argv else root/'tools/build/classic-original'
if not source.is_dir():
    raise FileNotFoundError('Pass -- <folder of original Classic GLBs> to the Blender command')
out=root/'tools/build/classic'
out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
brass,gold,iron,green,shadow,bone,rubber,oak,smoke=[bpy.data.materials.new(n) for n in
    ('brass','gold','iron','green','shadow','bone','rubber','oak','smoke')]
section='rail'
def mesh(name,verts,faces,material):
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts,[],faces)
    me.update()
    ob=bpy.data.objects.new(name,me)
    s.collection.objects.link(ob)
    ob['section']=section
    me.materials.append(material)
    return ob
def finish(ob,rad,grain=0,flip=False):
    me=ob.data
    bm=bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    if me.materials[0] in (oak,smoke):
        uv=me.uv_layers.new()
        for p in me.polygons:
            for li in p.loop_indices:
                x,y,z=me.vertices[me.loops[li].vertex_index].co
                u,v=((x,y) if abs(p.normal.z)>.6 else (x if abs(p.normal.y)>.6 else y,z))
                if flip and (abs(p.normal.z)>.6 or flip=='post'): u,v=v,u
                uv.data[li].uv=(u/80+.41,v/44+.26+grain*.137)
    if rad:
        bevel=ob.modifiers.new('Soft edges','BEVEL')
        bevel.width=rad
        bevel.segments=2 if rad>.11 else 1
        bevel.limit_method='ANGLE'
        bevel.angle_limit=.42
        bevel.harden_normals=True
        ob.modifiers.new('Face weighting','WEIGHTED_NORMAL')
    return ob
def poly(name,pts,a,b,mat,rad=.03,axis='y',grain=0,flip=False):
    def vertex(u,v,w):
        return (u,w,v) if axis=='y' else (w,u,v) if axis=='x' else (u,v,w)
    n=len(pts)
    verts=[vertex(x,y,w) for w in [a,b] for x,y in pts]
    faces=[tuple(range(n)),tuple(range(n,2*n))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    return finish(mesh(name,verts,faces,mat),rad,grain,flip)
def rect(x,y,w,h,c=0):
    a=w*.5
    b=h*.5
    if c: return [(x+i,y+j) for i,j in [(-a+c,-b),(a-c,-b),(a,-b+c),(a,b-c),(a-c,b),(-a+c,b),(-a,b-c),(-a,-b+c)]]
    return [(x-a,y-b),(x+a,y-b),(x+a,y+b),(x-a,y+b)]
def box(name,xyz,dim,m,r=.035,grain=0,flip=False):
    x,y,z=xyz
    w,d,h=dim
    return poly(name,rect(x,y,w,d),z-h/2,z+h/2,m,r,'z',grain,flip)
def disc(name,x,z,d,r,h,m,axis='y',n=10,bevel=.017,ang=0):
    return poly(name,[(x+r*cos(2*pi*i/n+ang),z+r*sin(2*pi*i/n+ang)) for i in range(n)],d-h/2,d+h/2,m,bevel,axis)
def bolt(x,z,side,face,r=.32,axis='y'):
    # The underside is buried. Model the sloping head and use a flat socket on its face.
    def ring(radius,depth,n):
        pts=[]
        for i in range(n):
            t=2*pi*i/n+x*.8
            u,v,w=x+radius*r*cos(t),z+radius*r*sin(t),side*(face+depth)
            pts.append((u,w,v) if axis=='y' else (w,u,v) if axis=='x' else (u,v,w))
        return pts if (axis=='y')==(side<0) else pts[::-1]
    n=10
    verts=ring(1,-.024,n)+ring(.74,.105,n)
    faces=[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    mesh('Brass screw',verts,faces+[tuple(range(n,n*2))],gold)
    mesh('Hex socket',ring(.38,.122,6),[tuple(range(6))],iron)
def hoop(x,y,z,r0,r1,h,m):
    n=20
    verts=[(x+r*cos(t*2*pi/n),d,z+r*sin(t*2*pi/n)) for d,r in [(y-h/2,r0),(y-h/2,r1),(y+h/2,r1),(y+h/2,r0)] for t in range(n)]
    faces=[(i*n+j,i*n+(j+1)%n,((i+1)%4)*n+(j+1)%n,((i+1)%4)*n+j) for i in range(4) for j in range(n)]
    finish(mesh('Turned ferrule',verts,faces,m),0)
def angle(a,b,outer,inner,length,z0,z1,m,bevel):
    # rolled L section wrapping a 2-unit radius corner
    def path(r):
        return [(61-length,35+r)]+[(61+r*sin(pi*i/24),35+r*cos(pi*i/24)) for i in range(13)]+[(61+r,35-length)]
    pts=path(outer)+path(inner)[::-1]
    poly('Corner casting',[(a*x,b*y) for x,y in pts],z0,z1,m,bevel,'z')
def lozenge(x,y,w,d):
    return [(x-w,y),(x,y-d),(x+w,y),(x,y+d)]
for sign in [-1,1]:
    section="rail"
    # Crown, with a rolled outer lip and a flush sight line.
    box('Rail lip',(0,sign*35.83,10.93),(113.8,3.24,.53),smoke,.13,sign)
    box('Rail crown',(0,sign*35.79,11.48),(114,3.53,.85),oak,.29,sign)
    box('Rail stringing',(0,sign*37.49,11.30),(113.96,.16,.155),brass,.042)
    for y in (34.33,37.00):
        box('Ebony stringing',(0,sign*y,11.902),(113.9,.145,.034),shadow,.011)
        box('Maple core',(0,sign*y,11.924),(113.86,.072,.019),bone,.005)
    for i in range(-3,4):
        x=i*15
        poly('Sight surround',lozenge(x,sign*35.78,2.12,.98),11.88,11.95,smoke,.025,'z')
        poly('Sight rim',lozenge(x,sign*35.78,1.72,.73),11.949,11.98,brass,.012,'z')
        poly('Sight',lozenge(x,sign*35.78,1.31,.52),11.978,12.01,bone if i else green,.012,'z')
    section='bearing'
    # Slim flanged bearing seats. Leave both the front and rear lenses clear.
    for i in range(8):
        x=i*15-52.5
        hoop(x,sign*37.08,7.5,1.80,2.33,.38,iron)
        hoop(x,sign*37.275,7.5,1.88,2.13,.14,brass)
        for hand in (-1,1):
            pts=[(x+hand*u,7.5+v) for u,v in [(1.45,1.68),(3.23,.97),(3.75,.48),(3.75,-.48),(3.23,-.97),(1.45,-1.68),(1.91,-.38),(1.91,.38)]]
            poly('Bearing ears',pts,sign*36.87,sign*37.2,iron,.09)
            bolt(x+hand*2.92,7.5,sign,37.21,.46)
    section='case'
    # Two-step waist moulding and the lower return.
    for z,h,ext,m,r in [(-1.11,1.13,.54,smoke,.145),(-.97,.21,.61,brass,.048),(-8.82,1.2,.58,smoke,.16),(-9.47,.42,.33,iron,.08)]:
        box('Long return',(0,sign*(36.95+ext*.5),z),(114,ext+.1,h),m,r)
        box('End return',(sign*(62.95+ext*.5),0,z),(ext+.1,62,h),m,r,sign)
    # Sculpted valance between the posts
    for half,depth,axis in [(56,35.6,'y'),(30,61.6,'x')]:
        pts=[(-half,-8.9),(half,-8.9),(half,-15.8)]
        pts.extend([(half-u*17,-10.75-5.05*(1-u)**3) for u in [i/12 for i in range(1,13)]])
        pts.extend([(-half+u*17,-10.75-5.05*(1-u)**3) for u in [i/12 for i in range(12,-1,-1)]])
        poly('Curved apron',pts,sign*(depth-1.6),sign*(depth+.7),smoke,.18,axis)
    section='badge'
    # Enamel nameplate and inlaid lines on the drawer face.
    for w,h,d,th,m in [(26.6,6.43,37.0,.42,iron),(25.86,5.8,37.4,.20,brass),(25.15,5.15,37.58,.18,green)]:
        poly('Maker plate',rect(0,-5.02,w,h,1.35),sign*d,sign*(d+th),m,.065)
    font=bpy.data.curves.new('Raised letters','FONT')
    font.body='FUZEBALL'
    font.font=bpy.data.fonts.load('C:/Windows/Fonts/georgiab.ttf',check_existing=True)
    font.align_x='CENTER'
    font.align_y='CENTER'
    font.size=3.6
    font.space_character=1.24
    font.extrude=.055
    font.resolution_u=2
    font.bevel_depth=0
    font.bevel_resolution=1
    obj=bpy.data.objects.new('Foundry mark',font)
    s.collection.objects.link(obj)
    obj['section']=section
    font.materials.append(gold)
    obj.location=(0,sign*37.795,-5.13)
    obj.rotation_euler=(pi/2,0,pi if sign>0 else 0)
    for side in [-1,1]:
        section="badge"
        bolt(11.15*side,-5,sign,37.77,.36)
        section='flourish'
        for z,l in [(-4.52,32),(-5.46,26)]:
            poly('Pinstripe',[(side*x,z+v) for x,v in [(14,-.155),(14+l,0),(14,.155)]],sign*36.88,sign*37.11,brass,.015)
        section='wall_end_trim_'+('l' if side<0 else 'r')+('_near' if sign<0 else '_far')
        # Matching rails along either side of the mouth.
        box('End lip',(side*61.78,20.98*sign,10.95),(3.24,19.98,.5),smoke,.13)
        box('End crown',(side*61.79,20.98*sign,11.48),(3.53,20.03,.85),oak,.29,side,True)
        box('End stringing',(side*63.49,sign*20.98,11.3),(.16,20.03,.155),brass,.042)
        for x in (60.56,63):
            box('Ebony stringing',(side*x,sign*21,11.902),(.145,19.83,.034),shadow,.011)
            box('Maple core',(side*x,sign*21,11.924),(.072,19.8,.019),bone,.005)
        for yy in (16,26):
            poly('End sight',lozenge(side*61.78,sign*yy,.89,1.84),11.88,11.95,smoke,.024,'z')
            poly('End maple',lozenge(side*61.78,sign*yy,.53,1.23),11.944,11.99,bone,.018,'z')
        section="guard"
        # Blackened wraparound corner guards with banded courses
        a,b=side,sign
        angle(a,b,2.68,1.54,3.75,-9.31,11.27,iron,.13)
        angle(a,b,2.78,1.97,4.52,-9.96,-8.25,iron,.17)
        angle(a,b,2.86,2.69,4.45,-8.84,-8.46,brass,.047)
        angle(a,b,2.85,2.51,4.33,-1.51,-.61,brass,.075)
        angle(a,b,2.93,1.54,4.5,10.26,11.47,brass,.11)
        cap=[(56.47,34),(60,34),(60,30.47),(63.89,30.47)]+[(61+2.89*cos(t*pi/24),35+2.89*sin(t*pi/24)) for t in range(13)]+[(56.47,37.89)]
        poly('Guard cap',[(x*a,y*b) for x,y in cap],11.13,12.15,iron,.19,'z')
        for x,y in [(58,35.79),(61.79,32)]: bolt(x*a,y*b,1,12.14,.39,'z')
        disc('Corner coin',61.46*a,35.46*b,12.15,1.23,.13,brass,'z',32,.04)
        disc('Corner enamel',61.46*a,35.46*b,12.215,.96,.065,green,'z',32,.022)
        poly('Star',lozenge(61.46*a,35.46*b,.55,.75),12.242,12.28,gold,.01,'z')
        for h in [7.53,1.94,-5.02]:
            bolt(58.65*a,h,b,37.68,.53)
            bolt(32.65*b,h,a,63.68,.53,'x')
        section="sockets"
        # Collars around existing posts. Keep the mounting centres and floor unchanged.
        for z,w,h,m,r in [(-10.45,7.66,2.7,iron,.34),(-11.94,7.03,.58,brass,.11),(-14.03,6.45,3.83,smoke,.32),(-15.86,6.46,.6,iron,.1),(-16.32,5.95,.43,brass,.07),(-40.22,5.33,.54,brass,.1),(-41.97,5.52,3.08,iron,.23),(-43.73,5.2,.5,rubber,.08)]:
            box('Post socket',(58*a,32*b,z),(w,w,h),m,r,side,'post')

# Bring the crown down to the existing LED and collision height (11).
def height(z):
    return z if z<=10 else 10+(z-10)/1.905

deps=bpy.context.evaluated_depsgraph_get()
geometry=[]
for ob in s.objects:
    obj=ob.evaluated_get(deps)
    me=obj.to_mesh()
    mat=me.materials[0].name
    uv=me.uv_layers.active
    transform=obj.matrix_world
    rot=transform.to_3x3()
    corners=[]
    for loop in me.loops:
        x,y,z=transform @ me.vertices[loop.vertex_index].co
        normal=rot @ me.corner_normals[loop.index].vector
        if z>10: normal.z*=1.905
        normal.normalize()
        u,v=uv.data[loop.index].uv if uv else (0,0)
        corners.append((x,height(z),-y,normal.x,normal.z,-normal.y,u,1-v))
    geometry.append((ob['section'],mat,[corners[k] for tri in me.loop_triangles if tri.area>1e-9 for k in tri.loops]))
    obj.to_mesh_clear()

# Linear colours for the bead, fasteners, castings, enamel, inlay, crown and apron.
palettes={
 'wood':[(.58,.305,.102),(.89,.545,.202),(.053,.061,.062),(.008,.048,.037),(.89,.67,.38),(1,.72,.44),(.35,.2,.13)],
 'sundayLeague':[(.38,.24,.12),(.86,.64,.32),(.055,.104,.094),(.019,.078,.068),(.91,.82,.57),(.79,.73,.61),(.08,.135,.116)],
 'proLeague':[(.39,.47,.56),(.86,.9,.95),(.07,.085,.10),(.023,.035,.052),(.54,.63,.76),(.045,.05,.062),(.035,.04,.049)],
 'strike':[(.55,.016,.012),(.93,.94,.97),(.041,.05,.067),(.19,.007,.005),(.72,.045,.014),(.035,.042,.056),(.03,.033,.044)],
 'championship':[(.54,.288,.084),(.9,.56,.18),(.09,.048,.036),(.18,.025,.017),(.8,.64,.39),(.18,.068,.02),(.05,.02,.012)],
 'alienTech':[(.32,.41,.18),(.62,.84,.25),(.073,.085,.065),(.08,.13,.048),(.57,.73,.2),(.065,.08,.06),(.05,.06,.04)]
}

def fit_existing_trim(doc,data):
    # The runtime moves wall_end meshes in world coordinates. Bake the Pro rail offsets
    # and give each of Alien Tech's engraved end strips an independent pivot.
    for node in list(doc['nodes']):
        name=node['name']
        if name.startswith('pro_inner_rail') and abs(node['translation'][0])>50:
            node['name']='wall_end_'+name
            offset=node.pop('translation')
            for p in doc['meshes'][node['mesh']]['primitives']:
                a=doc['accessors'][p['attributes']['POSITION']]
                v=doc['bufferViews'][a['bufferView']]
                for k in range(a['count']):
                    i=v['byteOffset']+a.get('byteOffset',0)+k*v['byteStride']
                    pt=struct.unpack_from('<3f',data,i)
                    struct.pack_into('<3f',data,i,*(u+w for u,w in zip(pt,offset)))
                for key in ('min','max'): a[key]=[u+w for u,w in zip(a[key],offset)]
        if name!='alien_decor_alien_engraved_top': continue
        p=doc['meshes'][node['mesh']]['primitives'][0]
        base={k:doc['accessors'][i] for k,i in p['attributes'].items()}
        a=base['POSITION']
        v=doc['bufferViews'][a['bufferView']]
        assert a['count']==24 and v['byteStride']==32
        # Keep the two long sides, then reuse the first quad's local indices for each end.
        idx=doc['accessors'][p['indices']]
        idx['count']=12
        quad=len(doc['accessors'])
        doc['accessors'].append(dict(idx,count=6))
        for first in (0,8,12,16,20):
            count=4 if first else 8
            attrs={}
            for key,src in base.items():
                dst=dict(src,count=count,byteOffset=src.get('byteOffset',0)+first*32)
                if key=='POSITION':
                    pts=[struct.unpack_from('<3f',data,v['byteOffset']+dst['byteOffset']+k*32) for k in range(count)]
                    dst.update(min=list(map(min,zip(*pts))),max=list(map(max,zip(*pts))))
                attrs[key]=len(doc['accessors'])
                doc['accessors'].append(dst)
            if not first:
                p['attributes']=attrs
                continue
            label='wall_end_engraving_'+str(first//4)
            doc['scenes'][doc.get('scene',0)]['nodes'].append(len(doc['nodes']))
            doc['nodes'].append(dict(name=label,mesh=len(doc['meshes'])))
            doc['meshes'].append(dict(name=label,primitives=[dict(p,attributes=attrs,indices=quad)]))

def bake(skin,palette):
    file='fuzeball_table_classic_'+skin+'.glb'
    raw=(source/file).read_bytes()
    length=struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:20+length])
    data=bytearray(raw[28+length:])
    assert not any(n.get('name','').startswith('classic_trim_') for n in doc['nodes']), 'Supply the original GLBs'
    fit_existing_trim(doc,data)
    bespoke=skin in ('championship','alienTech')
    if not bespoke:
        # Seat the profiled rails into the original wall tops without touching the bearing holes.
        seen=set()
        for node in doc['nodes']:
            if not node['name'].startswith(('wall_side_','wall_end_')): continue
            for p in doc['meshes'][node['mesh']]['primitives']:
                i=p['attributes']['POSITION']
                if i in seen: continue
                seen.add(i)
                a=doc['accessors'][i]
                v=doc['bufferViews'][a['bufferView']]
                assert a['componentType']==5126
                offset=v.get('byteOffset',0)+a.get('byteOffset',0)+4
                def cut(y): return y if y<10 else 10+.48*(y-10)
                for k in range(a['count']):
                    j=offset+k*v.get('byteStride',12)
                    struct.pack_into('<f',data,j,cut(struct.unpack_from('<f',data,j)[0]))
                a['min'][1]=cut(a['min'][1])
                a['max'][1]=cut(a['max'][1])
    shell=next(m for m in doc['materials'] if m['name'] in ('shell_wall','Championship | figured walnut','alien_refined_shell'))
    if skin=='wood':
        surface=shell['pbrMetallicRoughness']
        surface.pop('metallicRoughnessTexture',None)
        surface.update(baseColorFactor=[1,.76,.55,1],metallicFactor=0,roughnessFactor=.465)
        shell['normalTexture']['scale']=.23
    if skin in ('championship','sundayLeague','alienTech'):
        shell.setdefault('extras',{})['goalFloor']=True
    colors=dict(zip(['brass','gold','iron','green','bone','oak','smoke'],palette))
    colors.update(shadow=(.008,.006,.005),rubber=(.012,.012,.014))
    batches=defaultdict(list)
    for section,mat,verts in geometry:
        if bespoke and section!='bearing': continue
        if section=='sockets' and skin!='wood': continue
        if section=='flourish' and skin not in ('wood','sundayLeague'): continue
        if section=='badge' and skin=='strike': continue
        # Each end moves independently. The oak and inlay batches share the same endpoints.
        if section.startswith('wall_end_'):
            batch=section+('_oak' if skin=='wood' and mat in ('oak','smoke') else '')
        elif mat in ('brass','gold','iron'): batch='hardware'
        elif mat in ('oak','smoke') and skin=='wood': batch='timber'
        else: batch='paint'
        color=bytes([round(t*255) for t in colors[mat]]+[255])
        batches[batch].extend((v,color) for v in verts)

    def accessor(blob,count,kind,ctype,**extra):
        data.extend(bytes(-len(data)%4))
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=len(blob)))
        data.extend(blob)
        doc['accessors'].append(dict(bufferView=len(doc['bufferViews'])-1,componentType=ctype,count=count,type=kind,**extra))
        return len(doc['accessors'])-1
    def floats(values,dim,**kwargs):
        return accessor(b''.join(struct.pack('<'+'f'*dim,*v) for v in values),len(values),'VEC'+str(dim),5126,**kwargs)
    materials={}
    for batch,items in batches.items():
        moving=batch.startswith('wall_end_')
        name=batch if moving else 'classic_trim_'+batch
        finish='timber' if batch.endswith('_oak') else 'end' if moving else batch
        if finish not in materials:
            pbr=dict(roughnessFactor=.315 if finish=='hardware' else .41,metallicFactor=.88 if finish=='hardware' else 0)
            m=dict(name='Classic | '+finish,pbrMetallicRoughness=pbr)
            if finish=='timber':
                pbr['baseColorTexture']=shell['pbrMetallicRoughness']['baseColorTexture']
                m['extras']={'goalFloor':palette[5]}
            if finish=='paint' and skin in ('proLeague','strike'):
                m['extras']={'goalFloor':[.13,.15,.18] if skin=='proLeague' else [.105,.1,.113]}
            materials[finish]=len(doc['materials'])
            doc['materials'].append(m)
        indices={}
        order=[indices.setdefault(v,len(indices)) for v in items]
        pos=[v[:3] for v,c in indices]
        norm=[v[3:6] for v,c in indices]
        attrs=dict(POSITION=floats(pos,3,min=list(map(min,zip(*pos))),max=list(map(max,zip(*pos)))),
                   NORMAL=floats(norm,3),COLOR_0=accessor(b''.join(c for _,c in indices),len(indices),'VEC4',5121,normalized=True))
        if finish=='timber': attrs['TEXCOORD_0']=floats([v[6:] for v,c in indices],2)
        fmt,component=('H',5123) if len(indices)<65536 else ('I',5125)
        idx=accessor(struct.pack('<%d%s'%(len(order),fmt),*order),len(order),'SCALAR',component)
        doc['scenes'][doc.get('scene',0)]['nodes'].append(len(doc['nodes']))
        doc['nodes'].append(dict(name=name,mesh=len(doc['meshes'])))
        doc['meshes'].append(dict(name=name,primitives=[dict(attributes=attrs,indices=idx,material=materials[finish])]))
    data.extend(bytes(-len(data)%4))
    doc['buffers'][0]['byteLength']=len(data)
    js=json.dumps(doc,separators=(',',':')).encode()
    js+=b' '*(-len(js)%4)
    size=28+len(js)+len(data)
    (out/file).write_bytes(struct.pack('<4sIII4s',b'glTF',2,size,len(js),b'JSON')+js+struct.pack('<I4s',len(data),b'BIN\0')+data)
    print(file,len(batches),'draws,',sum(len(t)//3 for t in batches.values()),'triangles,',size-len(raw),'new bytes')
for skin,palette in palettes.items(): bake(skin,palette)

