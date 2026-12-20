"""
build_arcade_sky.py  --  Fuzeball STARPORT ARCADE sky -> six cube faces (PNG masters)

    blender -b -P tools/build_arcade_sky.py -- [--res 2048] [--preview] [--verify] [--seed 11] [--samples 96]
    node tools/sky-encode.mjs tools/build/sky/arcade assets/rooms/arcade/sky/starport --size 1536

The arcade is a deck on an orbital starport. What the windows show (back wall = -z, right wall = +x):

    Rear bay     Kestrel ferry and pilot boats crossing the planet, habitat ring, berths 03/04
    Right bay    Atlas ice carrier above the freight quay, outer ring and berth 05

The menu looks down through a narrow band centred about 10 degrees below the horizon.
Use --layout then node tools/window-view.js to check coverage before rendering.
Use --blend to save an editable starport.blend in the masters folder instead of baking.
The stars, atmospheric halo and lens glow are added only in the cube bake.
The world is baked into the sky. No ship meshes or extra lights load at runtime.
Shared cube, star and tone machinery lives in tools/skylib.py.
"""
import bpy, os, sys, math
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import skylib as K

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None, flag=False):
    if name not in argv: return default
    if flag: return True
    return argv[argv.index(name) + 1]
RES     = int(arg('--res', 2048))
VERIFY  = arg('--verify', flag=True)
BLEND   = arg('--blend', flag=True)
PREVIEW = arg('--preview', flag=True)
SEED    = int(arg('--seed', 11))
SAMPLES = int(arg('--samples', 96))
NAME    = 'starport'
FACES   = arg('--faces', 'px,nx,py,ny,pz,nz').split(',')

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT  = os.path.join(ROOT, 'tools', 'build', 'sky', 'arcade')
os.makedirs(OUT, exist_ok=True)

# ---- the look (game space: X long axis, Y up, Z width; the near-side camera sits at +Z) --------
PLANET_DIR = K.unit((0.14, -0.755, -0.64))  # centre below the far bay, just to the right
PLANET_DEG = 48.0                           # angular radius, with the apex just below the horizon
SUN_DIR    = K.unit((-0.55, 0.62, -0.30))   # toward the sun: behind the far wall and to the left, 20 deg up: the planet's cap is lit, its night side runs off to the right
SEA_LEVEL  = 0.535
AIR_COLOR  = 0x62bcff
AIR_GLOW   = 0.64                           # linear radiance at the sunlit limb
AIR_HEIGHT = 0.55                           # angular falloff in degrees outside the limb
GAIN       = 0.85                           # planet brightness on screen (display-referred)
STARS      = 12500                           # at 2048
BLOOM      = 0.32
DIST       = 3000.0

sky = K.Sky(RES, SAMPLES, OUT, transparent=not VERIFY, clip_end=6000.0)
if VERIFY: sys.exit(0 if sky.verify() else 1)
sc = sky.scene
def bl(v): return Vector(K.game_to_bl(np.asarray(v, float)[None])[0])
ships_col = bpy.data.collections.new('ships'); sc.collection.children.link(ships_col)
planet_col = bpy.data.collections.new('planet'); sc.collection.children.link(planet_col)
decoy_col = bpy.data.collections.new('decoy'); sc.collection.children.link(decoy_col)

# ---- Cycles on the GPU -------------------------------------------------------------------------
sc.render.engine = 'CYCLES'
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for dt in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
        try:
            prefs.compute_device_type = dt; prefs.get_devices()
            if any(d.type == dt for d in prefs.devices):
                for d in prefs.devices: d.use = (d.type == dt)
                sc.cycles.device = 'GPU'; print('sky: rendering on', dt); break
        except TypeError: pass
except Exception as e: print('sky: GPU setup failed, CPU', e)
sc.cycles.samples = SAMPLES
try: sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
except Exception: pass
sc.cycles.max_bounces = 4
sc.cycles.film_exposure = 1.0

# ---- materials ---------------------------------------------------------------------------------
def pbr(name, hexc, rough=0.6, metal=0.0, emit=None, es=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = K.hexlin(hexc); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit is not None:
        b.inputs['Emission Color'].default_value = K.hexlin(emit); b.inputs['Emission Strength'].default_value = es
    return m
def weathered(name, hexc, rough=0.62, rust=1.0, grime=0.55):
    """Container and hull paint: a coarse tone shift, fine grime, rust patches (`rust` scales them, `grime` is their size). Object space = world space here, so the noise tells ships and containers apart."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links; b = N['Principled BSDF']
    tcn = N.new('ShaderNodeTexCoord')
    def noise(scale, detail, off):
        mp = N.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = off; L.new(tcn.outputs['Object'], mp.inputs['Vector'])
        n = N.new('ShaderNodeTexNoise'); n.noise_dimensions = '3D'; n.normalize = True
        n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = 0.6
        L.new(mp.outputs['Vector'], n.inputs['Vector']); return n.outputs['Fac']
    def rng_(fac, a, b_, lo, hi):
        r = N.new('ShaderNodeMapRange'); r.clamp = True; L.new(fac, r.inputs['Value'])
        r.inputs['From Min'].default_value = a; r.inputs['From Max'].default_value = b_; r.inputs['To Min'].default_value = lo; r.inputs['To Max'].default_value = hi
        return r.outputs['Result']
    def mix(fac, ca, cb):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; L.new(fac, x.inputs['Factor'])
        ins = [i for i in x.inputs if i.type == 'RGBA']
        for sock, c in ((ins[0], ca), (ins[1], cb)):
            if isinstance(c, (tuple, list)): sock.default_value = c
            else: L.new(c, sock)
        return [o for o in x.outputs if o.type == 'RGBA'][0]
    base = K.hexlin(hexc)
    coarse = noise(0.045, 2, (3.0, 1.0, 7.0)); fine = noise(grime, 5, (9.0, 4.0, 2.0))
    dim = tuple(c * 0.68 for c in base[:3]) + (1.0,)
    lit = tuple(min(1.0, c * 1.15) for c in base[:3]) + (1.0,)
    col = mix(rng_(coarse, 0.35, 0.65, 0.0, 1.0), lit, base)
    col = mix(rng_(fine, 0.42, 0.72, 0.0, 0.7 * min(1.0, 0.4 + rust)), col, dim)
    rust = rng_(fine, 0.60, 0.74, 0.0, rust)
    col = mix(rust, col, K.hexlin(0x5a2f1c))
    L.new(col, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = 0.15
    return m
# Materials are shared by the ships and port. Keep the emissive sources small:
# a few hot points against the black unlit undersides give the ships their scale.
MAT = {
    'porcelain': weathered('ceramic', 0xe0dfda, 0.38, 0.10, 0.42),
    'silver': weathered('silver', 0xa7b1bd, 0.46, 0.22, 0.68),
    'fire': weathered('vermilion', 0xe5481c, 0.41, 0.17, 0.36),
    'sign': pbr('illuminated enamel', 0xffa837, emit=0xff9a23, es=.18),
    'gold': weathered('safety', 0xffaa31, 0.48, 0.24, 0.65),
    'slate': weathered('graphite', 0x45546a, 0.53, 0.14, 0.83),
    'steel': pbr('steel', 0x8492a6, 0.32, 0.65),
    'brass': pbr('copper', 0xc17b48, 0.34, 0.53),
    'ink': pbr('carbon', 0x151f32, 0.4, 0.28),
    'glass': pbr('glazing', 0x102539, 0.16, 0.37, 0x155172, 0.32),
    'cabin': pbr('cabin', 0x201b17, emit=0xffbd70, es=2.1),
    'ice': pbr('running', 0x101820, emit=0x84e3ff, es=2.3),
    'lamp': pbr('flood', 0xcceeff, emit=0xbedfff, es=13),
    'amber': pbr('beacon', 0xff5b13, emit=0xff690e, es=7),
    'red': pbr('navigation', 0xff240b, emit=0xff200a, es=13),
    'ion': pbr('drive', 0x1b88ce, emit=0x248fff, es=4.5),
    'core': pbr('hot core', 0x64cfff, emit=0x6be9ff, es=11),
}

# Geometry is batched per finish. Local +X runs aft to bow, +Y is dorsal.
GEO = {}
RIGS = []
rng = np.random.default_rng(SEED)

class Rig:
    def __init__(self, kind, origin, yaw=0, pitch=0, roll=0, scale=1):
        self.kind = kind
        self.origin = np.array(origin)
        basis = Matrix.Rotation(math.radians(yaw), 3, 'Y') @ Matrix.Rotation(math.radians(pitch), 3, 'Z') @ Matrix.Rotation(math.radians(roll), 3, 'X')
        self.axes = np.array(basis) * scale
        self.lo = np.full(3, np.inf)
        self.hi = -self.lo
        RIGS.append(self)
        if BLEND:
            self.root = bpy.data.objects.new(kind, None)
            ships_col.objects.link(self.root)
            self.root.matrix_world = Matrix(K.game_to_bl(self.axes.T).T).to_4x4()
            self.root.location = bl(self.origin)

    def mesh(self, mat, pts, faces):
        points = np.asarray(pts) @ self.axes.T + self.origin
        self.lo = np.minimum(self.lo, points.min(axis=0))
        self.hi = np.maximum(self.hi, points.max(axis=0))
        verts, polys = GEO.setdefault((self if BLEND else None, mat), ([], []))
        start = len(verts)
        verts.extend(np.asarray(pts).tolist() if BLEND else K.game_to_bl(points).tolist())
        polys.extend(tuple(start + i for i in f) for f in faces)

    def box(self, mat, c, size, tilt=0):
        pts = np.array([(x,y,z) for x in (-1,1) for y in (-1,1) for z in (-1,1)]) * np.array(size) * 0.5
        if tilt:
            pts = pts @ np.array(Matrix.Rotation(math.radians(tilt), 3, 'Z')).T
        self.mesh(mat, pts + c, [(0,1,3,2), (4,6,7,5), (0,4,5,1), (2,3,7,6), (0,2,6,4), (1,5,7,3)])

    def loft(self, mat, sections):
        # Rings wound counterclockwise as seen from the bow.
        n = len(sections[0])
        faces = []
        for i in range(len(sections)-1):
            for k in range(n):
                a, b = i*n+k, i*n+(k+1)%n
                faces.append((a,b,b+n,a+n))
        end = (len(sections)-1)*n
        faces.extend([tuple(reversed(range(n))), tuple(range(end,end+n))])
        self.mesh(mat, np.vstack(sections), faces)

    def tube(self, mat, a, b, radius, end=None, n=10):
        axis = K.unit(np.subtract(b,a))
        u = K.unit(np.cross(axis, (0,1,0) if abs(axis[1]) < .9 else (1,0,0)))
        v = np.cross(axis,u)
        angle = (np.arange(n) * (2*math.pi/n))[:,None]
        ring = np.cos(angle)*u + np.sin(angle)*v
        self.loft(mat, [a + radius*ring, b + (radius if end is None else end)*ring])

    def hull(self, mat, profile, z=0):
        # A chamfered chine, broad flat sides for the ribbon windows and paint.
        yz = np.array([(1,.53),(.74,.88),(.39,1),(-.44,1),(-.91,.59),(-1,.24),
                       (-1,-.24),(-.91,-.59),(-.44,-1),(.39,-1),(.74,-.88),(1,-.53)])
        self.loft(mat, [[(x, y+h*dy, z+w*dz) for dy,dz in yz] for x,y,h,w in profile])

    def fin(self, mat, outline, z, depth):
        self.loft(mat, [[(x,y,z+d) for x,y in outline] for d in (-depth/2, depth/2)])

    def label(self, text, pos, size, mat='ink'):
        curve = bpy.data.curves.new(text, 'FONT')
        curve.body = text
        curve.size = size
        curve.space_character = 1.12
        curve.shear = .18
        curve.align_x = curve.align_y = 'CENTER'
        curve.materials.append(MAT[mat])
        obj = bpy.data.objects.new(text, curve)
        ships_col.objects.link(obj)
        if BLEND:
            obj.parent = self.root
            obj.location = pos
        else:
            obj.matrix_world = Matrix(K.game_to_bl(self.axes.T).T).to_4x4()
            obj.location = bl(self.origin + self.axes @ pos)


def engine(r, x, y, z, radius):
    """Recessed plasma face, radiating fins, nozzle skirt and heat bands."""
    def at(t): return (x+t*radius,y,z)
    for mat,a,b,w,v in [('steel',0,1,.94,.76), ('ink',-.05,.06,1,1),
                         ('ion',-.07,-.05,.83,.83), ('ink',-.09,-.07,.66,.66),
                         ('core',-.11,-.09,.52,.52), ('brass',.13,.25,.96,.95),
                         ('ink',.45,.92,.94,.94), ('ice',.57,.63,.96,.96)]:
        r.tube(mat,at(a),at(b),radius*w,radius*v,32)
    for a in np.arange(16)*math.pi/8:
        dy,dz = math.cos(a)*radius,math.sin(a)*radius
        r.tube('slate',(x-.14*radius,y+.95*dy,z+.95*dz),(x+.46*radius,y+.9*dy,z+.9*dz),radius*.092,n=6)


def windows(r, x, y, z, count, step, h, mat='cabin'):
    r.box('glass',(x+(count-1)*step/2,y,z),((count+.7)*step, h*1.8,.34))
    for i in range(count):
        if rng.random() < .16: continue
        r.box(mat if rng.random() < .86 else 'ice',(x+i*step,y,z+.2),(step*.58,h,.18))


def aerial(r, x, y, z, h):
    r.tube('steel',(x,y,z),(x,y+h,z),.42,.14)
    r.box('red',(x,y+h,z),(.64,.65,.64))
    r.box('slate',(x,y+h*.4,z),(2.6,.55,1))


def kestrel(r):
    # Fast inter-orbit ferry. Raised flight deck, split swept tail, outboard drives.
    r.hull('ink',[(-84,0,10,14),(-67,0,17,18),(30,0,15,18),(79,-3,9,13),(108,-5,2,4)])
    r.hull('slate',[(-68,-7,8,14),(-48,-9,11,15),(36,-8,8,14),(89,-6,4,8)])
    r.hull('porcelain',[(-65,8,7,16),(-28,9,10,18),(26,8,9,18),(58,5,6,15),(76,1,4,12)])
    r.hull('glass',[(42,7,5,14),(58,6,6,14.7),(78,-.5,4,11.8),(85,-2,3,9)])
    r.hull('porcelain',[(57,-3,6,16),(83,-4,5,12),(105,-5,3,6),(111,-5,1.5,3)])
    r.hull('porcelain',[(73,-4,5,14),(92,-5,5,10),(108,-5,2.8,5)])
    r.hull('fire',[(88,-6,2.9,11.4),(108,-5.6,2,5),(112,-5,1,3)])
    r.hull('slate',[(-44,16,3,11),(-21,18,5,9),(12,17,3,8),(34,14,2,5)])
    r.hull('porcelain',[(-30,21,2,6),(-19,22,3,6),(3,21,1,4)])
    aerial(r,-26,24,0,7)
    for side in (-1,1):
        # Wing root and stabiliser.
        r.fin('slate',[(-76,4),(-38,5),(-52,22),(-93,42),(-86,23)],side*12,3)
        r.fin('fire',[(-72,11),(-46,10),(-55,22),(-95,43),(-89,30)],side*12,3.5)
        r.fin('ink',[(-77,16),(-62,16),(-76,27),(-83,27)],side*12,3.62)
        r.fin('porcelain',[(-90,32),(-74,27),(-78,34),(-95,43)],side*12,3.7)
        r.hull('steel',[(-72,0,4,10),(-25,0,8,13),(17,1,3,5)],side*21)
        engine(r,-91,3,side*9.2,8.6)
        engine(r,-86,-10,side*7,6)
        # Low-slung pods leave the passenger deck exposed.
        z = side*31
        r.hull('ink',[(-76,-10,10,9),(-31,-9,11,10),(18,-8,5,5)],z)
        engine(r,-85,-10,z,10.5)
        r.hull('fire',[(-71,-10,11,10),(-65,-10,13,11),(-47,-10,13,11)],z)
        r.hull('porcelain',[(-45.8,-10,13,11),(-14,-9,11,10),(10,-9,8,7),(30,-8,2,2)],z)
        r.hull('slate',[(-70,-19,3,7),(-43,-20,5,8),(-7,-17,3,6)],z)
        r.box('lamp',(27,-8,z),(2,.85,2))
    # Service channels and livery on the near pod and passenger deck.
    r.box('ink',(-56,-9,42.1),(11,7,.6))
    for i in range(5):
        r.box('steel',(-60+2*i,-9,42.55),(.9,6,.42),-12)
    r.label('07',(-35,-9,42.4),9)
    r.box('amber',(-54,-15,41.5),(5,.65,.75))
    for x in (-26,-23,-20):
        r.box('fire',(x,-9,41.9),(1.7,10,.7),-22)
    r.box('steel',(-4,-11,40.2),(19,5,1))
    r.box('ink',(-4,-11,40.85),(16,3,.45))
    r.box('ice',(-5,-11,41.2),(12,.65,.3))
    for i in range(5):
        r.box('slate',(-45+i*6,11,17.8),(4,5,1.3),-26)
        r.box('cabin',(-46+i*6,10,18.6),(1,2,.6),-26)
    r.label('KESTREL',(11,11.2,18.18),6.2)
    windows(r,-29,5,18.25,28,2.9,1.3)
    windows(r,19,-2,18.25,12,2.9,1.1,'ice')
    r.box('fire',(3,1,18.5),(66,2.4,.6))
    for x in (36,40,44):
        r.box('fire',(x,3,17.8),(2,12,1.2),-28)
    for x in (49,55,61,67):
        r.box('ice',(x,7-(x-49)*.32,15.4-(x-49)*.11),(4.6,1.4,1),-16)
    for x in (76,79,82):
        r.box('fire',(x,-4,14.5-(x-76)*.2),(1.5,5,1),-20)
    for x in (-35,-29,-23,-17):
        r.box('steel',(x,20,8),(2.3,4,3),-24)
    for x in range(-61,44,5):
        r.box('slate',(x,-14,13),(3,3,2))
    r.tube('steel',(97,-5,0),(122,-5,0),.7,.22)
    r.box('red',(121,-5,0),(1,1,1))


def wheel(r):
    # Two pressure rings, inset observation galleries and a central docking spindle.
    def arc(mat, radius, z, depth, width, a, b, n=5):
        sections = []
        for t in np.linspace(a,b,n):
            sections.append([((radius+dr)*math.cos(t),(radius+dr)*math.sin(t),z+dz)
                             for dr,dz in [(-width,-depth),(-width,depth),(width,depth),(width,-depth)]])
        r.loft(mat, sections)

    for z in (-11,11):
        for i in range(32):
            a, step = i*math.pi/16, math.pi/16
            arc('slate',119,z,7,7,a,a+step)
            arc('gold' if i%8==0 else 'porcelain',121,z,8,6,a+.009,a+step-.009)
            arc('ink',118,z+8,1,2.8,a+.004,a+step-.004)
            arc('ice' if i%4==0 else 'cabin',118,z+9.2,.4,.9,a+.025,a+step-.025)
            arc('steel',105,z,2,1.5,a,a+step)
            if i%4==0:
                for s in (-1,1):
                    t = a+s*.1
                    r.tube('silver',(0,0,0),(116*math.cos(t),116*math.sin(t),z),2.6,1.6)
                r.tube('slate',(0,0,z),(116*math.cos(a),116*math.sin(a),z),2.6)
                r.tube('amber',(127*math.cos(a),127*math.sin(a),z),(130*math.cos(a),130*math.sin(a),z),1.25)
            t = a+.04
            r.tube('steel',(104*math.cos(t),104*math.sin(t),z),(116*math.cos(t),116*math.sin(t),z),1)
    for z,w,l,mat in [(-71,11,165,'steel'),(-32,24,65,'slate'),(-25,26,14,'porcelain'),
                      (11,26,14,'porcelain'),(28,19,12,'fire'),(49,15,21,'porcelain'),
                      (70,14,3,'ice'),(82,16,14,'slate'),(96,9,4,'cabin')]:
        r.tube(mat,(0,0,z),(0,0,z+l),w,n=32)
    for i in range(16):
        angle = i*math.pi/8
        dx, dy = math.cos(angle), math.sin(angle)
        r.tube('steel',(123*dx,123*dy,-18),(123*dx,123*dy,22),2.4)
        r.tube('slate',(123*dx,123*dy,18),(123*dx,123*dy,24),4)
        if i%2:
            r.tube('steel',(126*dx,126*dy,0),(145*dx,145*dy,0),1.1,.45)
            r.tube('red',(145*dx,145*dy,0),(147*dx,147*dy,0),1)
        r.tube('steel',(20*dx,20*dy,20),(12*dx,12*dy,66),1.4)
    r.tube('ink',(0,0,100),(0,0,101),7,n=24)
    r.tube('ice',(0,0,101),(0,0,102),4,n=24)

def atlas(r):
    # Long-haul ice carrier. Each pressure vessel rides in its own cradle.
    r.hull('ink',[(-175,0,17,20),(-136,0,24,23),(123,0,22,22),(162,1,13,17)])
    for side in (-1,1):
        z = side*22
        for y in (-20,21):
            r.tube('steel',(-148,y,z),(123,y,z),2.5)
            r.tube('brass',(-151,y*.85,z),(132,y*.85,z),1.35)
            for i in range(21):
                x = -133+12*i
                r.box('slate',(x,y,z),(3,7,7))
        for i in range(4):
            x = -88+i*49
            z = side*24
            # Domed end caps, necks, steel straps, separate shells.
            for a,b,w,v,mat in [(-23,-21,6,13,'steel'),(-21,-17,13,16,'silver'),
                                 (-17,17,16,16,'gold' if i in (0,3) else 'porcelain'),
                                 (17,21,16,13,'silver'),(21,23,13,6,'steel')]:
                r.tube(mat,(x+a,0,z),(x+b,0,z),w,v,32)
            for dx in (-15,15):
                r.tube('slate',(x+dx-1,0,z),(x+dx+1,0,z),16.55,n=32)
            r.tube('fire',(x-9,0,z),(x-6,0,z),16.3,n=32)
            if side>0:
                r.label('H'+str(i+1),(x+3,0,z+16.2),8)
                for j in range(3):
                    r.box('ink',(x+1,7+j*1.25,z+14.7-j*.7),(9-j*2,.6,.6))
            r.box('slate',(x-24,0,z),(4,45,24))
            r.box('steel',(x-24,0,z+side*12),(2,40,2))
            r.box('cabin',(x-24,12,z+side*13),(1.25,6,1))
            r.box('lamp',(x-22,23,z),(1.5,.8,1.8))
            for sign in (-1,1):
                r.tube('silver',(x-24,sign*18,z+side*11),(x+23,sign*18,z+side*11),1.3)
                r.tube('slate',(x-24,sign*6,z+side*12),(x-12,sign*18,z+side*11),1.6)
        for y in (-14,14):
            engine(r,-198,y,side*17,13.8)
            r.tube('slate',(-186,y,side*17),(-132,y,side*17),14.4,n=24)
            for j in range(7):
                x = -182+j*3.4
                r.tube('steel',(x,y,side*17),(x+1.3,y,side*17),15,n=24)
            r.tube('fire',(-155,y,side*17),(-144,y,side*17),15,n=24)
        r.hull('slate',[(-146,0,23,15),(-132,0,32,16),(-114,0,29,13)],side*19)
        r.hull('silver',[(-139,4,23,16),(-128,4,26,17),(-120,4,24,16)],side*19)
        r.box('fire',(-128,7,side*36),(9,16,1))
        r.box('ice',(-128,2,side*37),(6,1,1))
    r.hull('slate',[(-148,26,6,15),(-120,30,11,18),(-74,28,5,14),(33,21,4,12)])
    for i in range(6):
        x = -129+i*6
        r.box('steel',(x,38,0),(3,9,28),-22)
    aerial(r,-141,28,0,24)
    aerial(r,-121,40,0,21)
    r.hull('slate',[(86,0,24,31),(109,0,29,34),(158,0,25,29),(186,-5,13,19)])
    r.hull('gold',[(95,2,24,33),(107,1,27,36),(137,0,24,34),(148,0,22,31)])
    r.hull('porcelain',[(136,-2,22,33),(167,-2,19,31),(193,-5,11,22),(202,-4,6,14)])
    r.hull('ink',[(108,-12,9,37),(147,-12,8,35),(187,-9,5,26),(201,-6,3,16)])
    r.hull('silver',[(101,-22,6,29),(138,-22,7,29),(177,-16,4,19)])
    r.hull('porcelain',[(101,19,9,26),(117,24,11,28),(159,20,9,25),(187,9,5,15)])
    r.hull('glass',[(117,31,5,27),(147,30,6,27),(174,21,4,21)])
    r.hull('silver',[(110,35,3,28),(142,37,4,29),(167,29,2,24)])
    windows(r,118,31,27.6,9,3.7,2.1,'ice')
    windows(r,113,19,29.7,12,3.4,1.35)
    windows(r,117,-11,37.6,8,3.5,1.2)
    r.label('ATLAS',(119,4,36.5),7.7)
    for y in (-14,14):
        for i in range(4):
            r.box('silver',(-175+i*4,y+6,30.1),(2,6,1),-12)
        r.box('ink',(-168,y-1,31.4),(21,5,1))
        r.box('ice',(-167,y-1,32),(16,.85,.4))
    for x in range(144,171,5):
        r.box('slate',(x,3,33-(x-144)*.08),(2,11,1),-18)
    for x in (109,119,137):
        aerial(r,x,36,0,14 if x==119 else 8)
    for side in (-1,1):
        r.tube('steel',(185,0,side*12),(218,0,side*12),1,.5)
        r.box('amber',(218,0,side*12),(1.6,1.6,1.6))
    for i in range(24):
        x = -110+i*8
        r.box('slate',(x,-23,12),(7,6,25))
        if i%3==0: r.box('cabin',(x,-23,25),(4,1,1))


def launch(r):
    # A compact pilot boat, forked nose, amber rescue livery.
    r.hull('slate',[(-18,0,5,7),(-7,0,7,9),(12,0,5,7),(20,0,2,4)])
    r.hull('glass',[(-7,5,4,6),(3,5,5,6),(14,3,2,4)])
    r.hull('gold',[(-14,6,3,6),(-6,9,2,7),(5,9,1,6)])
    windows(r,-4,6,6.2,4,2.4,1.45,'ice')
    for side in (-1,1):
        z = side*9
        r.hull('gold',[(-17,0,5,4),(-7,0,6,5),(7,-1,5,4),(22,-3,2,2)],z)
        r.box('fire',(-6,0,z),(4,9,10.3))
        engine(r,-21,0,z,4.6)
        r.box('lamp',(22,-3,z),(1,1.1,2))
        r.fin('fire',[(-16,4),(-8,4),(-18,13),(-21,13)],z,1)
    aerial(r,-9,9,0,5)


def tower(r, number):
    # Berthing mast with exposed lifts between the two rails and an offset cab.
    for side in (-1,1):
        x = 11*side
        r.box('slate',(x,-65,0),(8,176,15))
        r.box('steel',(x,-63,8),(3,172,2))
        for j in range(8):
            y = 10-20*j
            r.box('gold' if j%3==0 else 'silver',(x,y,9),(7,15,2))
            r.box('ink',(x,y-4,10.2),(4,4,.75))
            r.box('amber',(x,y-4,10.7),(3,.8,.4))
            r.tube('steel',(x,y,0),(-x,y-20,0),1.5)
        aerial(r,x,28,0,16 if side==1 else 31)
    r.box('ink',(0,0,0),(35,39,24))
    r.box('sign',(0,0,12.1),(26,24,2))
    r.label(number,(0,0,13.4),17)
    for j in range(6):
        r.box('ink',(-10+4*j,-9,13.3),(2,4,.45),-28)
    r.hull('silver',[(-23,21,4,11),(-16,21,9,16),(16,21,9,16),(26,21,4,9)])
    r.box('slate',(0,21,0),(44,8,34))
    windows(r,-18,21,17.1,13,3,2.7)
    r.box('porcelain',(0,26,0),(46,2,36))
    for x in (-20,20):
        r.box('red',(x,28,0),(1.4,1.5,1.4))
    # Raised crane boom with a rigid service claw.
    # The freight berth swings its boom away from the carrier.
    direction = 1 if number == '05' else -1
    for end in (30,36):
        r.tube('gold',(0,end,0),(64*direction,end+12,0),1.5)
    for j in range(8):
        x,y = direction*j*8,30+j*1.5
        r.tube('steel',(x,y,0),(x+8*direction,y+7.5,0),.8)
        r.tube('steel',(x,y+6,0),(x+8*direction,y+1.5,0),.8)
    r.tube('steel',(61*direction,44,0),(61*direction,21,0),1.6)
    r.box('gold',(61*direction,20,0),(9,6,7))
    r.box('lamp',(61*direction,17,0),(3,1,3))


def quay(r, count):
    # The broken roofline leaves sightlines under the ships.
    r.box('ink',(0,-9,0),(count*24,13,20))
    for i in range(count):
        x = (i-(count-1)*.5)*24
        h = rng.choice([2,3,4,6])
        r.box('slate',(x,-3,0),(23.7,2*h,19))
        r.box('steel',(x,-6,10.1),(23,1,1))
        r.box('silver' if i%4 else 'gold',(x,-12,11),(20,5,2))
        r.box('ink',(x,-12,12),(14,3,.6))
        windows(r,x-7,-3,10,6,2.8,.8)
        r.tube('steel',(x-12,-15,0),(x+12,-30,0),1.5)
        r.tube('slate',(x-12,-30,0),(x+12,-15,0),1.3)
        r.box('slate',(x,-31,0),(24,3,14))
        if i in (0,count-1):
            r.box('slate',(x,-44,0),(15,95,18))
            for y in (-20,-43,-66):
                r.box('silver',(x,y,0),(17,13,20))
                r.box('amber',(x,y,10.3),(7,1,1))
        if i%3==0 and i not in (0,count-1):
            r.box('steel',(x,3,3),(1,13,1))
            r.box('amber',(x,10,3),(1.2,1.3,1.2))
        if i%5==2 and i not in (0,count-1):
            r.box('slate',(x,3,0),(15,9,12))
            windows(r,x-5,5,6.1,5,2.5,1)
            r.box('silver',(x,8,0),(16,1,13))


# Lines of sight through the rear and starboard bays (tools/window-view.js).
wheel(Rig('habitat',(-348,-87,-775), -31, 18, 26))
kestrel(Rig('Kestrel',(86,-53,-318), 20, 3, -9))
launch(Rig('pilot',(-60,-41,-314), 20, -13, -16, .74))
launch(Rig('pilot',(-104,-7,-540), 17, -8, -12, .56))
tower(Rig('berth 04',(199,-43,-232), -39, scale=.87),'04')
quay(Rig('approach',(277,-103,-175), -36),8)
quay(Rig('west quay',(-303,-98,-212), 26),9)
tower(Rig('berth 03',(-221,-60,-253), 36, scale=.73),'03')

atlas(Rig('Atlas',(468,-42,46),-61, 2, -10))
quay(Rig('freight quay',(355,-103,51), -90),14)
tower(Rig('berth 05',(355,-48,214),-119, scale=.80),'05')
launch(Rig('pilot',(275,-56,51),-52, 9, 11, .65))
launch(Rig('pilot',(450,29,156),-74, -14, -17))
wheel(Rig('outer ring',(740,-49,-502),-113, 33, 3, .58))


if '--layout' in argv:                          # tools/window-view.js reads this: where every piece sits, no render
    import json
    json.dump([{'kind': r.kind, 'lo': [round(float(x), 1) for x in r.lo], 'hi': [round(float(x), 1) for x in r.hi]} for r in RIGS if r.lo[0] < 1e8],
              open(os.path.join(OUT, 'layout.json'), 'w'))
    sys.exit(0)

for (rig, mname), (V, F) in GEO.items():
    me = bpy.data.meshes.new('geo_' + mname); me.from_pydata(V, [], F); me.update()
    o = bpy.data.objects.new('geo_' + mname, me); ships_col.objects.link(o); o.data.materials.append(MAT[mname])
    if rig:
        o.parent = rig.root
        o.name = rig.kind + ' - ' + mname

# ---- the planet: a unit sphere scaled up, procedural in object space --------------------------
R_P = DIST * math.sin(math.radians(PLANET_DEG))
bpy.ops.mesh.primitive_uv_sphere_add(segments=256, ring_count=128, radius=1.0, location=bl(PLANET_DIR) * DIST)
planet = bpy.context.active_object; planet.name = 'planet'; planet.scale = (R_P, R_P, R_P)
planet.rotation_euler = (math.radians(23), math.radians(18), math.radians(-35))   # the pole leans away from the camera: no ice cap in the window
bpy.ops.object.shade_smooth()
pm = bpy.data.materials.new('planet'); pm.use_nodes = True; planet.data.materials.append(pm)
nt = pm.node_tree; N = nt.nodes; L = nt.links
for n in list(N): N.remove(n)
def nn(t, **kw):
    n = N.new(t)
    for k, v in kw.items():
        if k.startswith('in_'): n.inputs[k[3:].replace('_', ' ')].default_value = v
        else: setattr(n, k, v)
    return n
tc = nn('ShaderNodeTexCoord')
def noise3(scale, detail, rough, off=(0, 0, 0), stretch=(1, 1, 1), distort=0.0, ntype='FBM'):
    mp = nn('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; mp.inputs['Location'].default_value = off
    L.new(tc.outputs['Object'], mp.inputs['Vector'])
    n = nn('ShaderNodeTexNoise', noise_dimensions='3D', normalize=True)
    try: n.noise_type = ntype
    except Exception: pass
    n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
    n.inputs['Distortion'].default_value = distort
    L.new(mp.outputs['Vector'], n.inputs['Vector'])
    return n.outputs['Fac']
def ramp(fac, stops):
    r = nn('ShaderNodeValToRGB'); el = r.color_ramp.elements
    while len(el) > 2: el.remove(el[-1])
    for i, (p, h) in enumerate(stops):
        e = el[i] if i < 2 else el.new(p)
        e.position = p; e.color = K.hexlin(h) if isinstance(h, int) else h
    L.new(fac, r.inputs['Fac']); return r.outputs['Color']
def mixc(fac, a, b):
    m = nn('ShaderNodeMix', data_type='RGBA', blend_type='MIX')
    L.new(fac, m.inputs['Factor'])
    ins = [i for i in m.inputs if i.type == 'RGBA']
    L.new(a, ins[0]); L.new(b, ins[1]); return [o for o in m.outputs if o.type == 'RGBA'][0]
def fmap(fac, a, b, lo=0.0, hi=1.0):
    m = nn('ShaderNodeMapRange', clamp=True); L.new(fac, m.inputs['Value'])
    m.inputs['From Min'].default_value = a; m.inputs['From Max'].default_value = b; m.inputs['To Min'].default_value = lo; m.inputs['To Max'].default_value = hi
    return m.outputs['Result']
def fadd(a, b):
    m = nn('ShaderNodeMath', operation='ADD', use_clamp=True); L.new(a, m.inputs[0]); L.new(b, m.inputs[1]); return m.outputs[0]
def shade(fac, col, k):
    """col darkened toward col * k by fac (a multiply mix)."""
    m = nn('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); L.new(fac, m.inputs['Factor'])
    ins = [i for i in m.inputs if i.type == 'RGBA']; L.new(col, ins[0]); ins[1].default_value = (k, k, k, 1.0)
    return [o for o in m.outputs if o.type == 'RGBA'][0]
def fmul(a, b):
    m = nn('ShaderNodeMath', operation='MULTIPLY'); L.new(a, m.inputs[0]); L.new(b, m.inputs[1]); return m.outputs[0]

# Broad continental shelves with narrow, broken coastlines and dry highlands.
continents = noise3(3.8, 6, 0.52, (2.1, 7.7, 3.3), (1.0, 1.25, 0.82), distort=0.48)
coast_detail = noise3(18.0, 5, 0.57, (7.0, 1.0, 4.0))
elevation = fadd(continents, fmap(coast_detail, 0.0, 1.0, -0.06, 0.06))
land = fmap(elevation, SEA_LEVEL - 0.004, SEA_LEVEL + 0.008)
land_color = ramp(elevation, [(SEA_LEVEL, 0x575444), (0.57, 0x665144), (0.66, 0x947d63), (0.80, 0xc6ad8b)])
ridge = noise3(9.5, 6, 0.59, (1.0, 6.0, 9.0), (0.85, 2.0, 1.2), distort=0.4, ntype='RIDGED_MULTIFRACTAL')
mountains = fmul(fmap(elevation, 0.55, 0.67), fmap(ridge, 0.27, 0.68))
land_color = mixc(mountains, land_color, ramp(ridge, [(0.20, 0x563c39), (0.77, 0xd2b697)]))
sea_color = ramp(elevation, [(0.28, 0x102234), (0.43, 0x123863), (0.495, 0x1b587b), (SEA_LEVEL, 0x4c8c88)])
col = mixc(land, sea_color, land_color)

# Stretched, warped cloud fronts and a finer layer of cirrus over the clear areas.
cloud_stretch = (1.2, 1.2, 1.7)
fronts = noise3(9.5, 8, 0.56, (7.0, 3.0, 5.0), cloud_stretch, distort=1.9)
cover = fmap(noise3(4.1, 3, 0.5, (3.0, 9.0, 2.0)), 0.27, 0.65, 0.16, 1.0)
front_opacity = fmul(fmap(fronts, 0.46, 0.62), cover)
cirrus = noise3(37.0, 5, 0.57, (2.0, 4.0, 6.0), (0.65, 1.0, 4.4), distort=0.65)
cloud = fadd(front_opacity, fmap(cirrus, 0.51, 0.72, 0.0, 0.23))
shadow_fronts = noise3(9.5, 8, 0.56, (7.022, 3.018, 4.98), cloud_stretch, distort=1.9)
shadow = fmul(fmap(shadow_fronts, 0.46, 0.62), cover)
col = shade(shadow, col, 0.68)
cloud_color = ramp(fronts, [(0.44, 0xa4b3bf), (0.57, 0xdce5ea), (0.66, 0xf5f5f2)])
col = mixc(cloud, col, cloud_color)
bsdf = nn('ShaderNodeBsdfPrincipled'); L.new(col, bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value = 0.78
bsdf.inputs['Specular IOR Level'].default_value = 0.06

# Night-side towns cluster on low land and disappear under cloud.
geo = nn('ShaderNodeNewGeometry')
sd = nn('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L.new(geo.outputs['Normal'], sd.inputs[0]); sd.inputs[1].default_value = tuple(bl(SUN_DIR))
night = fmap(sd.outputs['Value'], -0.20, 0.025, 1.0, 0.0)
settled = fmap(noise3(5.0, 3, 0.52, (9.1, 1.3, 4.4)), 0.47, 0.64)
towns = fmap(noise3(94.0, 3, 0.56, (3.0, 3.0, 9.0)), 0.61, 0.74, 0.0, 1.3)
lowland = fmul(land, fmap(elevation, 0.53, 0.65, 1.0, 0.12))
lights = fmul(fmul(towns, settled), fmul(lowland, fmul(night, fmap(cloud, 0.0, 0.8, 1.0, 0.08))))
bsdf.inputs['Emission Color'].default_value = K.hexlin(0xffc280)
L.new(lights, bsdf.inputs['Emission Strength'])

# View-angle haze on the surface, occluded by the dock in the same render pass.
view = nn('ShaderNodeVectorMath', operation='DOT_PRODUCT')
L.new(geo.outputs['Normal'], view.inputs[0]); L.new(geo.outputs['Incoming'], view.inputs[1])
slant = fmap(view.outputs['Value'], 0.0, 0.85, 1.0, 0.0)
fade = nn('ShaderNodeMath', operation='POWER'); L.new(slant, fade.inputs[0]); fade.inputs[1].default_value = 2.0
lit_air = fmap(sd.outputs['Value'], -0.20, 0.72, 0.02 * AIR_GLOW, AIR_GLOW)
air = nn('ShaderNodeEmission'); air.inputs['Color'].default_value = K.hexlin(AIR_COLOR)
L.new(lit_air, air.inputs['Strength'])
surface = nn('ShaderNodeMixShader')
L.new(fade.outputs[0], surface.inputs[0]); L.new(bsdf.outputs['BSDF'], surface.inputs[1]); L.new(air.outputs['Emission'], surface.inputs[2])
out = nn('ShaderNodeOutputMaterial'); L.new(surface.outputs['Shader'], out.inputs['Surface'])

for collection in list(planet.users_collection):
    collection.objects.unlink(planet)
planet_col.objects.link(planet)
# two suns, one direction: the ships' sun is blocked by everything (so a stack shades itself), the planet's sun by a decoy
# alone (so no ship shadow crawls across a world 3000 units below); the planet still bounces light back onto the ships
def make_sun(name, receivers, blockers, toward=None, energy=2.5, colour=0xfff1dc, size=0.5):
    d = bpy.data.lights.new(name, 'SUN'); d.energy = energy; d.angle = math.radians(size); d.color = K.hexlin(colour)[:3]
    o = bpy.data.objects.new(name, d); sc.collection.objects.link(o)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (-bl(SUN_DIR if toward is None else toward)).to_track_quat('-Z', 'Y')
    try:
        o.light_linking.receiver_collection = receivers
        if blockers is not None: o.light_linking.blocker_collection = blockers
    except Exception as e: print('sky: light linking unavailable', e)
    return o
_dm = bpy.data.meshes.new('decoy'); _dm.from_pydata([(0, 0, 0), (0.01, 0, 0), (0, 0.01, 0)], [], [(0, 1, 2)])
_do = bpy.data.objects.new('decoy', _dm); decoy_col.objects.link(_do); _do.location = (0, 0, -5000)
sun = make_sun('sun_ships', ships_col, None, energy=3.25, colour=0xffdfb4)
sun_planet = make_sun('sun_planet', planet_col, decoy_col)
# the dock's own floodlights, from the camera's side and above: without them the faces we see are all in shade
fill = make_sun('fill_ships', ships_col, None, K.unit((-0.33, 0.38, 0.85)), 0.94, 0xbedfff, 10.0)

# ---- the haze behind it all: a faint band, rendered on its own --------------------------------
node, link, math_, vmath, noise, mix_ = sky.node, sky.link, sky.math, sky.vmath, sky.noise, sky.mix
D, bg = sky.D, sky.bg
off = [tuple(rng.uniform(-50, 50, 3)) for _ in range(3)]
bn = K.unit((0.09, 0.94, -0.06))
x = math_('ADD', vmath('DOT_PRODUCT', D, tuple(bn)), math_('MULTIPLY', math_('SUBTRACT', noise(vmath('ADD', D, off[0]), 2.0, 4, 0.55).outputs['Fac'], 0.5), 0.25))
band = math_('EXPONENT', math_('MULTIPLY', math_('POWER', math_('DIVIDE', x, 0.43), 2.0), -1.0))
gas = noise(vmath('ADD', D, off[1]), 2.6, 7, 0.6)
dens_w = math_('MULTIPLY', math_('POWER', gas.outputs['Fac'], 2.4), band)
link(sky.ramp(dens_w, [(0.0, 0x030613), (0.18, 0x182747), (0.33, 0x535578), (0.55, 0xaf7a66)]), bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.35

if BLEND:
    sc.render.film_transparent = False
    sc.render.resolution_x, sc.render.resolution_y = 2400, 1000
    sc.render.image_settings.file_format = 'PNG'
    sky.cam.rotation_euler.x = math.radians(83)
    for mat in MAT.values():
        mat.diffuse_color = mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.clip_end = 6000
            space.shading.color_type = 'MATERIAL'
            space.overlay.show_overlays = False
            space.region_3d.view_perspective = 'CAMERA'
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'starport.blend'), compress=True)
    sys.exit(0)

def render_haze(f):
    for o in sc.objects:
        if o.type in {'MESH', 'FONT'}: o.hide_render = True
    sc.render.film_transparent = False; sc.render.engine = 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = 8
    return sky.render_face(f)
def render_scene(f):
    for o in sc.objects:
        if o.type in {'MESH', 'FONT'}: o.hide_render = False
    sc.render.film_transparent = True; sc.render.engine = 'CYCLES'
    bg.inputs['Strength'].default_value = 0.0
    r = sky.render_face(f, alpha=True)
    bg.inputs['Strength'].default_value = 0.35
    return r

# ---- numpy layers ------------------------------------------------------------------------------
def ang(dirs, v): return np.degrees(np.arccos(np.clip(dirs @ v, -1, 1)))
def sun_glow(dirs):
    a = ang(dirs, SUN_DIR)
    g = 0.55 * np.exp(-a / 1.1) + 0.08 * np.exp(-a / 6.0) + 0.012 * np.exp(-a / 22.0)
    g += 8.0 * (a < 0.42)
    return g[..., None] * np.array(K.hexlin(0xffeccf)[:3])
def atmosphere_glow(dirs):
    radius = math.radians(PLANET_DEG)
    # Lighting at the tangent point, continuous across all cubemap faces.
    sun_dot = (math.cos(radius) * (dirs @ SUN_DIR) - PLANET_DIR @ SUN_DIR) / math.sin(radius)
    lit = 0.02 + 0.98 * np.clip((sun_dot + 0.20) / 0.92, 0, 1)
    altitude = np.maximum(ang(dirs, PLANET_DIR) - PLANET_DEG, 0)
    glow = np.exp(-altitude / AIR_HEIGHT) * lit * AIR_GLOW
    return glow[..., None] * np.array(K.hexlin(AIR_COLOR)[:3])
def gblur(a, s):
    """Gaussian blur by FFT, zero-padded: a light on a face seam loses the half of its halo that belongs to the next face."""
    pad = int(s * 3.5) + 1
    a = np.pad(a, ((pad, pad), (pad, pad), (0, 0)))
    H, W = a.shape[:2]
    fy = np.fft.fftfreq(H)[:, None]; fx = np.fft.rfftfreq(W)[None, :]
    k = np.exp(-2 * (np.pi * s) ** 2 * (fx * fx + fy * fy))
    r = np.stack([np.fft.irfft2(np.fft.rfft2(a[..., c]) * k, s=(H, W)) for c in range(a.shape[2])], -1)
    return r[pad:-pad, pad:-pad]

rng2 = np.random.default_rng(SEED + 1)
stars = K.star_list(rng2, int(STARS * (RES / 2048) ** 2), bn, 0.32, 0.4, mag=(0.07, 0.03))
done = {}
for f in K.FACES:
    if f not in FACES: continue
    dirs = K.face_dirs(f, RES)
    lin = render_haze(f)
    lin = lin + sun_glow(dirs)
    rgba = render_scene(f)
    a = np.clip(rgba[..., 3], 0, 1)
    K.splat_stars(lin, f, stars, RES, mask=a)
    lin += atmosphere_glow(dirs) * GAIN
    lin = lin * (1 - a)[..., None] + rgba[..., :3] * GAIN
    s = RES / 2048.0
    bright = np.maximum(lin - 0.45, 0)
    lin = lin + BLOOM * (0.55 * gblur(bright, 3.0 * s) + 0.35 * gblur(bright, 11.0 * s) + 0.2 * gblur(bright, 38.0 * s))
    a8 = K.to_srgb8(lin, rng2)
    K.save_png(a8, os.path.join(OUT, '%s_%s.png' % (NAME, f))); done[f] = a8
    print('sky: wrote %s_%s.png' % (NAME, f))
if PREVIEW and len(done) == 6:
    K.save_png(K.cross(done, RES), os.path.join(OUT, '%s_cross.png' % NAME))
sky.cleanup()
print('sky: done')
