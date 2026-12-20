"""Blender 5.3, run via node tools/arena-shell.mjs. Coordinates are Blender Z up.
The inside follows the game's analytic bowl. The outside has its own fixed
Bezier profile. Only the flat deck bridges the two, with independent shape
keys in the master and a signed, dimensionless travel attribute in the GLBs.
"""
import bpy, bmesh, math
from pathlib import Path
from mathutils import Vector

OUT = Path(__file__).resolve().parent / 'build' / 'arena-curve'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.import_scene.gltf(filepath=str(OUT / 'standard.glb'))
scene = bpy.context.scene
# Keep the textured stand and baked frame references for the editable master.
for obj in list(scene.objects):
    if obj.type=='EMPTY' or obj.name.startswith(('arena_bowl','rod_','off_led','goal_net')):
        bpy.data.objects.remove(obj, do_unlink=True)
refs = list(scene.objects)
materials = ['arena_crease','arena_wall','arena_wall_outer','Gold','Metal2','Material','led']
mats = [bpy.data.materials[n] for n in materials]
RAMP, WALL, BODY, BRASS, DECK, INSERT, LED = range(7)
wood = Path(__file__).resolve().parents[1]/'assets/tables/arena/federation_finals/walnut_basecolor.png'
nodes = mats[DECK].node_tree
finish = nodes.nodes.get('Principled BSDF')
for name in ('Metallic','Roughness','Base Color'):
    for link in list(finish.inputs[name].links): nodes.links.remove(link)
finish.inputs['Metallic'].default_value=.12
finish.inputs['Roughness'].default_value=.32
tex = nodes.nodes.new('ShaderNodeTexImage')
tex.image=bpy.data.images.load(str(wood),check_existing=True)
nodes.links.new(tex.outputs['Color'],finish.inputs['Base Color'])
mats[DECK].diffuse_color=(.19,.068,.024,1)
verts, faces, slots, travel, lookup = [], [], [], [], {}
pi = math.pi

def vertex(p):
    x,y,h,w = p
    key = tuple(round(v,6) for v in (x,y,h))
    if key not in lookup:
        lookup[key] = len(verts)
        verts.append(key)
        travel.append(-w)  # Blender Y -> game -Z
    i = lookup[key]
    assert abs(travel[i]+w)<1e-5
    return i

def strip(a,b,slot):
    for i in range(len(a)-1):
        faces.append((a[i],a[i+1],b[i+1],b[i]))
        slots.append(slot)

# Parameter landmarks keep the deck spokes clear of the moving pocket,
# even when the mouth is 1.5 times its resting width.
parts = [(12,.245),(6,.29),(6,.36),(12,.50),(8,.61),(20,1)]
stations = []
last = 0
for k,(n,end) in enumerate(parts):
    for i in range(n):
        t = i/n
        stations.append((k,t,last+(end-last)*t))
    last = end
join = len(stations)
for i in range(25):
    stations.append((6,i/24,1))

def inside(st,d):
    # d is inward distance from the upper wall. A small tool radius
    # breaks the two rear corners, leaving planar sides and a flat back.
    k,t,_ = st
    r = .55 + max(0,-d)
    back, half = 69-d, 11-d
    if k==0: return back,(half-r)*t,t
    if k==1:
        a=t*pi/2
        return back-r+r*math.cos(a),half-r+r*math.sin(a),1
    if k==2: return back-r-(5-r)*t,half,1
    # Exact smooth union of two planes from arenaSD, postR = 4.
    if k==3: return 60-d+4*(1-t)**2,half+4*t*t,1
    if k==4: return 60-d,half+4+(7+d)*t,1-t
    if k==5:
        a=t*pi/2
        return 48+(12-d)*math.cos(a),22+(12-d)*math.sin(a),0
    return 48*(1-t),34-d,0

def outside(st,d):
    k,t,u = st
    if k==6:
        x=48*(1-t)
        return x,41-1.35*(x/48)**1.55-d,0
    # Cubic quarter end tangent to the crowned long rail.
    a,b,c,e = Vector((74.4,0)),Vector((74.4,25)),Vector((66,38.865)),Vector((48,39.65))
    v=1-u
    p=a*v**3+3*b*u*v*v+3*c*u*u*v+e*u**3
    tangent=((b-a)*v*v+2*(c-b)*u*v+(e-c)*u*u).normalized()
    return p.x-d*tangent.y,p.y+d*tangent.x,0

def ring(fn,d,h):
    return [(x,y,h,w) for x,y,w in (fn(st,d) for st in stations)]

def mirror(row,sx,sy):
    return [vertex((x*sx,y*sy,h,w*sy)) for x,y,h,w in row]

def bridge(rows,closed=False):
    for sx in (-1,1):
        for sy in (-1,1):
            ids=[mirror(row,sx,sy) for row,slot in rows]
            for i in range(0 if closed else 1,len(rows)):
                strip(ids[i-1],ids[i],rows[i][1])

def mix(a,b,t):
    return tuple(v+(u-v)*t for v,u in zip(a,b))

def cap(edge,slot):
    # A rectangular centre and a mapped grid under each goal, no triangle fan.
    # Split the last six side panels off the end to avoid a pole at the tangent.
    stop=join
    x0,y0,h,_=edge[stop+6]
    def level(j):
        return .22*j if j<=24 else 5.28+(y0-5.28)*(j-24)/(stop-24)
    rows=[]
    for i in range(1,19):
        x,y,_,_=edge[-i]
        rows.append(([(x,level(j)*y/y0,h,0) for j in range(stop+1)],slot))
    for i in range(7):
        rows.append(([edge[stop+6-i] if j==stop else mix((x0,level(j),h,0),p,i/6)
                      for j,p in enumerate(edge[:stop+1])],slot))
    bridge(rows)

def build():
    rows=[]
    for j in range(13):
        a=j*pi/24
        # Pitch meshes sit at -0.087, the net tray at -0.13.
        rows.append((ring(inside,4-4*math.sin(a),4-4*math.cos(a)-(.115 if not j else 0)),RAMP))
    for h,slot in [(5.12,WALL),(5.38,LED),(9.96,WALL)]:
        rows.append((ring(inside,0,h),slot))
    for j in range(1,6):
        a=j*pi/10
        rows.append((ring(inside,-.34*(1-math.cos(a)),9.96+.34*math.sin(a)),INSERT))
    # A truly planar rail. The brass roundover has no pickup travel.
    rows.append((ring(inside,-.52,10.3),DECK))
    rows.append((ring(outside,.67,10.3),DECK))
    rows.append((ring(outside,.46,10.3),DECK))
    for j in range(1,7):
        a=j*pi/12
        rows.append((ring(outside,.46*(1-math.sin(a)),9.84+.46*math.cos(a)),BRASS))
    for h,slot in [(6.07,BODY),(5.86,BRASS),(.09,BODY)]:
        rows.append((ring(outside,0,h),slot))
    for j in range(1,9):
        a=j*pi/16
        rows.append((ring(outside,3*(1-math.cos(a)),.09-3*math.sin(a)),BODY))
    bridge(rows)
    cap(rows[0][0],RAMP)
    cap(rows[-1][0],BODY)

def bearing(x):
    # The keeper rod crosses both curved walls. Fit annular seats along
    # their actual curves, so the stamina inserts have flush mounting faces.
    def y_at(fn,q):
        if q<48: return fn((6,1-q/48,1),0)[1]
        lo,hi=0,1
        for _ in range(24):
            mid=(lo+hi)/2
            if fn((5,mid,mid),0)[0]>q: lo=mid
            else: hi=mid
        return fn((5,mid,mid),0)[1]
    for fn,sign in [(inside,-1),(outside,1)]:
        rows=[]
        for r,d in [(.49,-.09),(.49,.13),(.55,.19),(1.24,.19),(1.32,.11),(1.32,-.09)]:
            row=[]
            for j in range(41):
                a=j*pi/20
                q=x+r*math.cos(a)
                row.append((q,y_at(fn,q)+sign*d,7.5+r*math.sin(a),0))
            rows.append((row,BRASS))
        bridge(rows,True)

def mesh_object(name):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    assert not mesh.validate(verbose=True)
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    for m in mats: mesh.materials.append(m)
    for p,s in zip(mesh.polygons,slots):
        p.material_index=s
        p.use_smooth=True
    attr=mesh.attributes.new('_GOAL_SLIDE','FLOAT','POINT')
    attr.data.foreach_set('value',travel)
    bm=bmesh.new()
    bm.from_mesh(mesh)
    assert all(e.is_manifold for e in bm.edges)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    for e in bm.edges:
        if e.calc_face_angle()>.60: e.smooth=False
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    uv=mesh.uv_layers.new(name='Arena')
    for p in mesh.polygons:
        for li in p.loop_indices:
            x,y,h=mesh.vertices[mesh.loops[li].vertex_index].co
            if p.material_index==BODY:
                if abs(p.center.x)<48:
                    u,v=.5+(-x if p.center.y>0 else x)*.0098,.137+(10-h)*.0173
                else:
                    u,v=.231+y*.0052,.465+(10-h)*.016
            elif p.material_index==DECK: u,v=x/55,y/55
            else: u,v=(x+y)/40,h/10
            uv.data[li].uv=(u,1-v)
    print(name,len(verts),'vertices',len(faces),'quads',flush=True)
    for a in [verts,faces,slots,travel,lookup]: a.clear()
    return obj

build()
for x in [7.5,22.5,37.5,52.5]: bearing(x)
bowl=mesh_object('arena_bowl')
# Independent diffuser, constant cross section all around the inner wall.
tube=[]
for i in range(16):
    a=pi*i/8
    tube.append((ring(inside,.27*math.cos(a),10.14+.27*math.sin(a)),LED))
bridge(tube,True)
lip=mesh_object('off_led_ring')
bpy.ops.object.select_all(action='DESELECT')
for o in [bowl,lip]: o.select_set(True)
bpy.context.view_layer.objects.active=bowl
bpy.ops.export_scene.gltf(filepath=str(OUT/'shell.glb'),use_selection=True,
    export_attributes=True,export_materials='PLACEHOLDER',export_yup=True)
def follow_bowl(key):
    driver=key.driver_add('value').driver
    driver.type='AVERAGE'
    target=driver.variables.new().targets[0]
    target.id=bowl
    target.data_path='data.shape_keys.key_blocks["'+key.name+'"].value'

for obj in [bowl,lip]:
    obj.shape_key_add(name='Basis',from_mix=False)
    for side,label in [(-1,'Left'),(1,'Right')]:
        key=obj.shape_key_add(name='Big Goal '+label,from_mix=False)
        key.value=0
        for v,w in zip(key.data,obj.data.attributes['_GOAL_SLIDE'].data):
            if side*v.co.x>0: v.co.y-=4.4*w.value
        if obj==lip: follow_bowl(key)
for o in refs:
    if o.name.startswith('goal_frame'):
        label='Left' if o.data.vertices[0].co.x<0 else 'Right'
        o.name='Frame reference '+label
        o.shape_key_add(name='Basis',from_mix=False)
        key=o.shape_key_add(name='Big Goal '+label,from_mix=False)
        key.value=0
        for v in key.data:
            v.co.y+=4.4*max(-1,min(1,v.co.y/9))
        follow_bowl(key)
bowl.active_shape_key_index=1
lip.select_set(False)
bpy.context.view_layer.update()
for area in bpy.context.screen.areas:
    if area.type=='PROPERTIES': area.spaces.active.context='DATA'
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.overlay.show_overlays=False
        space.shading.color_type='MATERIAL'
        space.region_3d.view_distance=150
        space.region_3d.view_location=(0,0,0)
        space.region_3d.view_rotation=Vector((.25,.55,-1)).to_track_quat('-Z','Y')
bpy.context.preferences.filepaths.file_preview_type='NONE'
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'Arena.blend'),compress=True)
