'use strict';
/* ================= three.js world ================= */
let renderer,scene,camera,dirLight,hemiLight;
// room state: activeRoom, baked env cache ('syn:id' / 'glb:id'), curLeds (CONFIG.leds + room override), shared PMREM baker
let activeRoom=null,roomEnvCache={},pmremGen=null,curLeds=CONFIG.leds;
const teamMat=[null,null],teamGlow=[null,null];
let fieldMesh,pitchShadowCaster,fieldTexCache={},wallMat,ledMat,goalFrames=[],goalLights=[],netMats=[],groundMesh,primTable=null;
const fxLightPool=[];   // resident spare PointLights; effect glows borrow from here so the scene's light count never changes
// the procedural led material from buildTable; disposeTableSkin falls back to it. Never disposed
let primLedMat=null;
// Per goal [left, right]: the cavity spans the mouth, the end walls pin their outer edges.
let glbGoalGrow=[[],[]],glbGoalWall=[[],[]];
let rods=[],indicators=[],dropRing,pinRings=[];   // indicators: one held-rod marker per seat, pinRings one pinned-ball ring per seat (fx.js drives them)
let rodCustomMats=[]; // {mat, team, isGlow} — rod GLB materials detached from teamMat/teamGlow via cloneWithMaps
let rodsDressedFor=null; // rod-set key the rods currently wear (reskinRods skips a no-op switch)
let railLeds=null;
let sprites=[],spriteTex,particles,pGeo,pData=[];
let smokePuffs=[],dustRing;   // explosion smoke pool + its ground dust ring — spawned and driven by js/fx.js
let playerModel=[null,null]; const playerTeamMats=[{},{}]; const playerHairParts=[new Set(),new Set()]; const modelCache={}; const modelCacheOrder=[]; // LRU key order, most-recent at end

// --- figurine template cache (LRU) ---
// caps a cache to CONFIG.playerModel.cacheMax, evicting entries not in `protect`
function touchModelCache(order,id){const k=order.indexOf(id);if(k>=0)order.splice(k,1);order.push(id);}
function cacheModelTemplate(cache,order,id,scene){cache[id]=scene;touchModelCache(order,id);}
// free a template's GPU buffers and textures; only when no clone shares them
function disposeModelTemplate(root){
 if(!root||!root.traverse)return;
 root.traverse(c=>{if(!c.isMesh)return;
  if(c.geometry&&c.geometry.dispose)c.geometry.dispose();
  const mats=Array.isArray(c.material)?c.material:[c.material];
  for(const m of mats){if(!m)continue;
   for(const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','bumpMap','alphaMap','displacementMap','lightMap']){const t=m[k];if(t&&t.dispose)t.dispose();}
   if(m.dispose)m.dispose();}});
}
// evict LRU entries past the cap; dispose:true frees the GPU too (unsafe while clones share the template)
function capModelCache(cache,order,protect,dispose){
 const cap=(CONFIG.playerModel&&CONFIG.playerModel.cacheMax)||6;
 for(let i=0;i<order.length&&order.length>cap;){
  const id=order[i];
  if(protect&&protect.has(id)){i++;continue;}
  order.splice(i,1);
  const scene=cache[id];delete cache[id];
  if(dispose)disposeModelTemplate(scene);
 }
}

// --- shared offscreen preview renderer (PRV) ---
// one WebGL context for the turntable, thumbnails and league preview; callers blit into their own 2D canvas (never give those a webgl context)
// the buffer only grows and callers render into a sub-viewport (top-left, y = bh - height) so nothing reallocates or flips
const PRV={r:null,bw:0,bh:0,w:0,h:0,dpr:0,scratch:null,
 get(){
  if(PRV.r)return PRV.r;
  PRV.r=new THREE.WebGLRenderer({antialias:true,alpha:true});
  PRV.r.setPixelRatio(1);                    // we hand it device pixels directly
  PRV.r.outputColorSpace=THREE.SRGBColorSpace;
  applyToneMapping(PRV.r,false);   // same grade as the game, or previews lie about the finish
  PRV.r.setScissorTest(true);                // so clear() only touches the active sub-viewport
  return PRV.r;
 },
 // render scene into the top-left ww x hh of the shared buffer; returns [ww,hh] in device px, or null
 frame(scene,cam,w,h,dpr){
  if(!w||!h)return null;
  dpr=dpr||1;
  const r=PRV.get(),ww=Math.max(1,Math.round(w*dpr)),hh=Math.max(1,Math.round(h*dpr));
  if(ww>PRV.bw||hh>PRV.bh){                  // grow only — never shrink, so interleaved callers don't thrash
   PRV.bw=Math.max(PRV.bw,ww);PRV.bh=Math.max(PRV.bh,hh);
   r.setSize(PRV.bw,PRV.bh,false);
  }
  const y=PRV.bh-hh;                         // GL origin is bottom-left; put our region at the top
  r.setViewport(0,y,ww,hh);r.setScissor(0,y,ww,hh);
  r.render(scene,cam);
  PRV.w=w;PRV.h=h;PRV.dpr=dpr;               // last-drawn size, for memLog
  return [ww,hh];
 },
 // blit into a 2D target at its backing-store size, 1:1
 draw(scene,cam,target,w,h,dpr){
  if(!target)return;
  const d=PRV.frame(scene,cam,w,h,dpr);if(!d)return;
  const ww=d[0],hh=d[1];
  if(target.width!==ww||target.height!==hh){target.width=ww;target.height=hh;}
  const ctx=target.getContext('2d');if(!ctx)return;
  ctx.clearRect(0,0,ww,hh);
  ctx.drawImage(PRV.r.domElement,0,0,ww,hh,0,0,ww,hh);   // source rect = our sub-viewport
 },
 // same, into a scratch canvas as a PNG data URL (thumbnails, studio snapshot)
 dataURL(scene,cam,w,h,dpr){
  const d=PRV.frame(scene,cam,w,h,dpr);if(!d)return null;
  const ww=d[0],hh=d[1];
  if(!PRV.scratch)PRV.scratch=document.createElement('canvas');
  const s=PRV.scratch;if(s.width!==ww||s.height!==hh){s.width=ww;s.height=hh;}
  const ctx=s.getContext('2d');ctx.clearRect(0,0,ww,hh);
  ctx.drawImage(PRV.r.domElement,0,0,ww,hh,0,0,ww,hh);
  return s.toDataURL('image/png');
 }
};

// tone mapping rolls off light above 1.0 (needed for emissive strength); changing it recompiles; CONFIG.render.toneMapping:'none' restores the old look
const TONEMAP={none:THREE.NoToneMapping,linear:THREE.LinearToneMapping,reinhard:THREE.ReinhardToneMapping,
  cineon:THREE.CineonToneMapping,aces:THREE.ACESFilmicToneMapping,agx:THREE.AgXToneMapping,neutral:THREE.NeutralToneMapping};
function toneMapMode(){const R=(typeof CONFIG!=='undefined'&&CONFIG.render)||{};
 const m=TONEMAP[R.toneMapping];return m===undefined?THREE.ACESFilmicToneMapping:m;}
function applyToneMapping(r,recompile){
 if(!r)return;
 const R=(typeof CONFIG!=='undefined'&&CONFIG.render)||{};
 const tm=toneMapMode(),ex=(R.exposure===undefined?1:R.exposure);
 const changed=(r.toneMapping!==tm);
 r.toneMapping=tm;r.toneMappingExposure=ex;              // exposure is a uniform — free to change any time
 if(changed&&recompile&&scene)scene.traverse(o=>{const m=o.material;if(!m)return;
  (Array.isArray(m)?m:[m]).forEach(x=>{if(x)x.needsUpdate=true;});});
}
function initThree(){
 renderer=new THREE.WebGLRenderer({canvas:$('game'),antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 renderer.setSize(innerWidth,innerHeight);
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=shadowMapType();
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 applyToneMapping(renderer,false);   // set before any material exists, so nothing needs recompiling
 scene=new THREE.Scene();
 camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,1,700);
 camera.position.set(0,92,86);camera.lookAt(0,0,2);
 hemiLight=new THREE.HemisphereLight(0xcdd9ff,0x1c1610,2.67);scene.add(hemiLight); // colours/intensity set per-room by applyRoom
 dirLight=new THREE.DirectionalLight(0xffffff,3.3);
 dirLight.position.set(45,100,35);dirLight.castShadow=true;
 // bias/normalBias fight shadow acne; the box is rotated to the table, see the extents comment in config.js before tightening it
 // map size, filter and bias come from the active quality tier
 const SH=shadowQ();
 dirLight.shadow.mapSize.setScalar(SH.mapSize||2048);
 dirLight.shadow.bias=SH.bias;dirLight.shadow.normalBias=SH.normalBias;dirLight.shadow.radius=SH.radius;
 const sc=dirLight.shadow.camera;sc.left=SH.left;sc.right=SH.right;sc.top=SH.top;sc.bottom=SH.bottom;sc.far=SH.far;
 _dispShadowQ=shadowQLevel();   // the light now matches this tier — applyDisplay's first run has nothing to do
 scene.add(dirLight);
 // shadow-map freeze: autoUpdate off, shadowDirty() marks it stale when casters move
 renderer.shadowMap.autoUpdate=(SH.autoUpdate===true);
 if(!renderer.shadowMap.autoUpdate)renderer.shadowMap.needsUpdate=true;
 teamMat[0]=new THREE.MeshStandardMaterial({color:kitLin(cfg.redColor),roughness:.45,metalness:.15});
 teamMat[1]=new THREE.MeshStandardMaterial({color:kitLin(cfg.blueColor),roughness:.45,metalness:.15});
 teamGlow[0]=new THREE.MeshStandardMaterial({color:kitLin(cfg.redColor),emissive:kitLin(cfg.redColor),emissiveIntensity:.55,roughness:.4});
  teamGlow[1]=new THREE.MeshStandardMaterial({color:kitLin(cfg.blueColor),emissive:kitLin(cfg.blueColor),emissiveIntensity:.55,roughness:.4});
  buildTable();buildArenaTable();buildGround();buildFxPools();buildFxLightPool();buildRoomLightPool();buildBallReflect();
  scene.environment=bakeSyntheticEnv((CONFIG.rooms.open||CONFIG.rooms[cfg.room]).env);   // seed a neutral reflection env so metals aren't black before applyRoom runs
  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderDirty();});
  applyDisplay();   // apply saved Display settings (render scale / shadows) at boot
}

// shadow-map filter: PCF = 5 Vogel-disk taps of hardware 2x2 PCF, `radius` texels wide (r186 dropped PCFSoft: 'pcfsoft' is an alias)
const SHADOW_TYPES={pcfsoft:THREE.PCFShadowMap,pcf:THREE.PCFShadowMap,basic:THREE.BasicShadowMap,
 vsm:THREE.VSMShadowMap};
// active shadow tuning: CONFIG.render.shadow plus .quality.<low|high> overrides, resolved once for initThree and applyDisplay
const SHADOW_BASE={bias:-0.0002,normalBias:0.35,radius:1,left:-76,right:76,top:46,bottom:-46,far:260,
 type:'pcf',mapSize:2048,autoUpdate:false};
function shadowQLevel(){return (typeof cfg!=='undefined'&&cfg.shadowQuality==='high')?'high':'low';}
function shadowQ(){
 const S=(typeof CONFIG!=='undefined'&&CONFIG.render&&CONFIG.render.shadow)||{};
 return Object.assign({},SHADOW_BASE,S,(S.quality&&S.quality[shadowQLevel()])||{});
}
function shadowMapType(){const k=String(shadowQ().type||'pcf').toLowerCase();
 const t=SHADOW_TYPES[k];return t===undefined?THREE.PCFShadowMap:t;}
// ===== KTX2 / BASIS TEXTURES =====
// stays compressed in VRAM (~4x smaller) and transcodes in a worker; loader and transcoder come from the same three release (vendor/README.md)
// every GLTFLoader must come from newGLTF() or a required KHR_texture_basisu file throws; encode with tools/ktx2-encode.mjs
let _ktx2=null,_ktx2Tried=false;
function ktx2Support(){
 if(!renderer||!renderer.extensions)return null;
 const e=renderer.extensions;
 return{astc:!!e.has('WEBGL_compressed_texture_astc'),bptc:!!e.has('EXT_texture_compression_bptc'),
        s3tc:!!e.has('WEBGL_compressed_texture_s3tc'),etc2:!!e.has('WEBGL_compressed_texture_etc'),
        etc1:!!e.has('WEBGL_compressed_texture_etc1'),pvrtc:!!e.has('WEBGL_compressed_texture_pvrtc')};
}
// the one shared KTX2Loader; lazy because detectSupport() needs the renderer
function ktx2Loader(){
 if(_ktx2Tried)return _ktx2;
 _ktx2Tried=true;
 if(typeof THREE.KTX2Loader!=='function'||!renderer){
  console.warn('KTX2Loader unavailable — KTX2 textures will not load. Check vendor/KTX2Loader.js and vendor/WorkerPool.js.');
  return _ktx2=null;
 }
 const s=ktx2Support();
 // no supported compressed format means every KTX2 texture will fail (black models)
 if(s&&!(s.astc||s.bptc||s.s3tc||s.etc2||s.etc1||s.pvrtc))
  console.warn('KTX2: this GPU exposes NO compressed texture format — KTX2 assets cannot be transcoded here.');
 try{
  _ktx2=new THREE.KTX2Loader().setTranscoderPath('vendor/basis/').detectSupport(renderer);
  console.log('KTX2 ready — GPU formats: '+Object.keys(s||{}).filter(k=>s[k]).join(', '));
 }catch(e){console.warn('KTX2Loader init failed',e);_ktx2=null;}
 return _ktx2;
}
/* THE ONLY WAY TO MAKE A GLTFLoader IN THIS PROJECT. See the block above. */
function newGLTF(){
 const g=new THREE.GLTFLoader();
 const k=ktx2Loader();
 if(k)g.setKTX2Loader(k);
 return g;
}

// mark the shadow map stale when a caster moves or is rebuilt; also marks the frame dirty for the idle gate
function shadowMapDrop(sh){
 if(!sh)return;
 if(sh.map){sh.map.dispose();sh.map=null;}
 if(sh.mapPass){sh.mapPass.dispose();sh.mapPass=null;}
}
function shadowDirty(){if(renderer&&!renderer.shadowMap.autoUpdate)renderer.shadowMap.needsUpdate=true;renderDirty();}

// ===== IDLE-RENDER GATE (the menus) =====
// throttles menu rendering: a change buys `settle` seconds at full rate, the floor is `hz` so a missed hook self-heals
// renderDirty() (via shadowDirty) marks a change; never skips live phases, the room editor, photo mode, free roam or the debug overlay
let _idleT=1e9,_idleAcc=0;
const _idleCam=new THREE.Vector3(),_idleQuat=new THREE.Quaternion();
function renderDirty(){_idleT=0;}
function renderIdleSkip(rdt){
 const I=(CONFIG.render&&CONFIG.render.idle)||{};
 if(I.on===false||!renderer||!camera)return false;
 if((I.phases||['menu']).indexOf(S.phase)<0)return false;
 if(S.redit||S.photo||S.freeRoam||S.figEd)return false;
 if(typeof dbgOn!=='undefined'&&dbgOn)return false;
 // the frame profiler (M) needs real frames, so don't skip while it's on
 if(typeof PERF!=='undefined'&&PERF&&PERF.on)return false;
 // epsilon compare, not equality: the camera lerp asymptotes and an exact compare never settles
 // camEps is in world units, camRotEps in quaternion components, both a fraction of a pixel of motion
 const P=camera.position,Q=camera.quaternion,
       E=I.camEps===undefined?0.01:I.camEps, R=I.camRotEps===undefined?1e-4:I.camRotEps;
 if(Math.abs(P.x-_idleCam.x)>E||Math.abs(P.y-_idleCam.y)>E||Math.abs(P.z-_idleCam.z)>E||
    Math.abs(Q.x-_idleQuat.x)>R||Math.abs(Q.y-_idleQuat.y)>R||
    Math.abs(Q.z-_idleQuat.z)>R||Math.abs(Q.w-_idleQuat.w)>R){
  _idleCam.copy(P);_idleQuat.copy(Q);renderDirty();
 }
 // not testing shadowMap.needsUpdate: with shadows off three never clears it, so every frame would read dirty
 _idleT+=rdt;
 if(_idleT<(I.settle===undefined?0.4:I.settle)){_idleAcc=0;return false;}
 const hz=I.hz===undefined?4:I.hz;
 if(hz<=0)return true;                        // 0 = hold the last frame indefinitely
 _idleAcc+=rdt;
 if(_idleAcc>=1/hz){_idleAcc=0;return false;}
 return true;
}

// display settings (Options > Display), applied live: renderScale scales dpr, shadows toggles the pass (recompiles once, only on change), shadowQuality swaps map size, filter, bias and casters
let _dispShadows=true;   // matches initThree's shadowMap.enabled=true starting state
let _dispShadowQ=null;   // set by initThree to the tier the light was built with
function applyDisplay(){
 if(!renderer)return;
 const rs=clamp(cfg.renderScale||1,0.4,1);
 renderer.setPixelRatio(Math.min(devicePixelRatio,2)*rs);
 renderer.setSize(innerWidth,innerHeight);
 renderDirty();   // the drawing buffer was just resized — the held idle frame is the wrong size
 let recompile=false,redraw=false;
 const sh=cfg.shadows!==false;
 if(pitchShadowCaster)pitchShadowCaster.visible=sh;
 if(sh!==_dispShadows){
  renderer.shadowMap.enabled=sh;
  if(dirLight)dirLight.castShadow=sh;
  _keyDirSh=null;   // Display owns castShadow now; drop the room latch so the next applyRoom re-decides
  _dispShadows=sh;recompile=true;redraw=true;
 }
 const q=shadowQLevel();
 if(q!==_dispShadowQ){
  const S=shadowQ(),t=shadowMapType();
  if(dirLight&&dirLight.shadow){
   const d=dirLight.shadow;
   // throw the map away when size or type changes (three only allocates it, and VSM's mapPass, when null)
   if(d.mapSize.x!==S.mapSize||renderer.shadowMap.type!==t){
    d.mapSize.setScalar(S.mapSize);
    shadowMapDrop(d);
   }
   // plain uniforms, no redraw or recompile; radius is the blur half-width in texels for both PCF and VSM
   d.bias=S.bias;d.normalBias=S.normalBias;d.radius=S.radius;
  }
  for(const t in roomShadowPool)for(const l of roomShadowPool[t])if(l.shadow){l.shadow.radius=S.roomRadius||1;l.shadow.needsUpdate=true;}
  if(renderer.shadowMap.type!==t){renderer.shadowMap.type=t;recompile=true;}
  // Low casts the silhouette mesh only, High every part
  refreshShadowCasters();
  _dispShadowQ=q;redraw=true;
 }
 // the map is frozen, so a discarded or newly enabled one needs this to redraw
 if(redraw)renderer.shadowMap.needsUpdate=true;
 if(recompile&&scene)scene.traverse(o=>{const m=o.material;if(!m)return;
  (Array.isArray(m)?m:[m]).forEach(mm=>{if(mm)mm.needsUpdate=true;});});
}

// scene fog and the room's air (Options > Display > Atmosphere, js/haze.js), applied live; fog is a shader define, so only turning it on or off recompiles
let _dispFog=true;   // matches the starting state (cfg.atmos defaults to high)
function applyFog(){
 if(!scene)return;
 const on=(typeof hazeLevel==='function'?hazeLevel():cfg.atmos)!=='off', rm=activeRoom||CONFIG.rooms.open||CONFIG.rooms[cfg.room];
 if(on){
  const f=rm.fog||[200,430];
  // rebuilt rather than mutated: turning fog back on finds scene.fog null
  if(scene.fog){scene.fog.color.set(rm.bg);scene.fog.near=f[0];scene.fog.far=f[1];}
  else scene.fog=new THREE.Fog(rm.bg,f[0],f[1]);
 }else scene.fog=null;
 if(typeof hazeApply==='function')hazeApply();
 renderDirty();
 if(on!==_dispFog){
  scene.traverse(o=>{const m=o.material;if(!m)return;
   (Array.isArray(m)?m:[m]).forEach(mm=>{if(mm)mm.needsUpdate=true;});});
  _dispFog=on;
 }
}

// reflection env-maps (PMREM): scene.environment feeds every MeshStandardMaterial
// bakeSyntheticEnv: the room's `env` spec; bakeGlbEnv: baked from the room's backdrop GLB
function pmrem(){return pmremGen||(pmremGen=new THREE.PMREMGenerator(renderer));}
// fromScene returns a render target, which leaks if only its texture is freed
// the target is stashed on the texture and envDispose() is the only way to free a cached env
function envKeep(rt){const t=rt&&rt.texture;if(t){if(!t.userData)t.userData={};t.userData.__pmremRT=rt;}return t||null;}   // PMREM's internal target texture can arrive without userData
function envDispose(tex){
 if(!tex)return;
 const rt=tex.userData&&tex.userData.__pmremRT;
 if(rt&&rt.dispose)rt.dispose();   // frees the framebuffer AND its texture
 else if(tex.dispose)tex.dispose();
}
// --- baked-env residency (LRU) ---
// the bake (~6MB) outlives its room GLB so room toggles don't re-bake; cap is rooms x 2 (glb: and syn: slots), see roomenv-harness
// free through envDispose(), never tex.dispose(); memLog lists cached bakes
const envOrder=[];   // roomEnvCache keys, least-recently-used first
function touchEnv(k){const i=envOrder.indexOf(k);if(i>=0)envOrder.splice(i,1);envOrder.push(k);}
// evict bakes past the cap, LRU first; counts non-kept entries like pruneSkins/pruneRooms
function pruneEnvs(keepKey){
 const cap=Math.max(1,((CONFIG.tableAssets||{}).cacheEnvs)||4);
 const extra=Math.max(0,cap-1);
 let n=0;for(const k of envOrder)if(k!==keepKey)n++;
 for(let i=0;i<envOrder.length&&n>extra;){
  const k=envOrder[i];
  if(k===keepKey){i++;continue;}
  if(roomEnvCache[k])envDispose(roomEnvCache[k]);
  delete roomEnvCache[k];envOrder.splice(i,1);n--;
  console.log('room env freed: '+k);
 }
}
function bakeSyntheticEnv(spec){
 if(!renderer)return null;
 const es=new THREE.Scene();
 es.add(new THREE.Mesh(new THREE.BoxGeometry(560,320,560),                       // dark room shell
  new THREE.MeshBasicMaterial({color:(spec&&spec.shell)||0x3b4766,side:THREE.BackSide})));
 if(spec&&spec.panels)for(const p of spec.panels){                               // [hex,x,y,z,w,h] coloured glow panels
  const m=new THREE.Mesh(new THREE.PlaneGeometry(p[4],p[5]),new THREE.MeshBasicMaterial({color:p[0],side:THREE.DoubleSide}));
  m.position.set(p[1],p[2],p[3]);m.lookAt(0,0,0);es.add(m);
 }
 const tex=envKeep(pmrem().fromScene(es,0.02,1,1200));                           // sigma small; near/far cover the 560-unit shell
 es.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});
 return tex;
}
// bake from the room model: reparent the backdrop into an isolated scene, bake, move it back (synchronous)
function bakeGlbEnv(group){
 if(!renderer||!group)return null;
 const parent=group.parent,vis=group.visible;
 const es=new THREE.Scene();
 es.add(new THREE.HemisphereLight(0xffffff,0x898989,Math.PI));
 group.visible=true;es.add(group);                                              // move out of the main scene (Object3D has one parent)
 // hide transparent meshes for the bake, they bake as white blobs
 const hidden=[];
 group.traverse(o=>{const ms=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];
  if(o.visible&&ms.some(m=>m&&(m.transmission>0||m.transparent))){hidden.push(o);o.visible=false;}});
 const tex=envKeep(pmrem().fromScene(es,0.04,1,1200));
 for(const o of hidden)o.visible=true;                                          // restore
 if(parent)parent.add(group);else scene.add(group);                             // move it back
 group.visible=vis;
 return tex;
}

// per-room switches for the two key lights and the image-based light; off means visible=false (a zero-intensity light still costs); latched so re-applying a room is free
let _keyHemi=null,_keyDir=null,_keyDirSh=null,_keyIbl=null;
function applyRoomKeyLights(rm){
 const hOn=!(rm&&rm.hemi&&rm.hemi.on===false);
 const dOn=!(rm&&rm.dir&&rm.dir.on===false);
 // the sun casts unless the room says otherwise, and never while the Display shadow toggle is off
 const dSh=dOn&&!(rm&&rm.dir&&rm.dir.shadow===false)&&cfg.shadows!==false;
 const iblOn=!(rm&&rm.ibl===false);
 let moved=false;
 if(hemiLight&&hOn!==_keyHemi){hemiLight.visible=hOn;_keyHemi=hOn;moved=true;}
 if(dirLight&&dOn!==_keyDir){dirLight.visible=dOn;_keyDir=dOn;moved=true;}
 if(dirLight&&dSh!==_keyDirSh){dirLight.castShadow=dSh;_keyDirSh=dSh;moved=true;}
 if(iblOn!==_keyIbl){_keyIbl=iblOn;moved=true;}
 if(!iblOn)scene.environment=null;   // setRoomEnv re-sets it when the room allows one
 if(moved){
  scene.traverse(o=>{const m=o.material;if(!m)return;
   (Array.isArray(m)?m:[m]).forEach(mm=>{if(mm)mm.needsUpdate=true;});});
  shadowDirty();
 }
}
// does this room allow an image-based light?
function roomIblOn(rm){return !(rm&&rm.ibl===false);}
// local ball reflections: a shared cube camera rides the lead ball into a low-res cube used as envMap on every ball; knobs in CONFIG.ballReflect
let ballCubeRT=null,ballCube=null,ballReflN=0;
function buildBallReflect(){
 if(!renderer||ballCubeRT)return;
 const R=CONFIG.ballReflect;
 ballCubeRT=new THREE.WebGLCubeRenderTarget(R.res,{format:THREE.RGBAFormat,type:THREE.HalfFloatType,colorSpace:THREE.LinearSRGBColorSpace,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
 ballCubeRT.isXRRenderTarget=true;   // r153+ skips tone mapping into a render target; the XR flag keeps it, so the ball sees the room tone-mapped as on screen
 ballCube=new THREE.CubeCamera(R.near,R.far,ballCubeRT);
}
function ballReflectOn(){return !!(renderer&&ballCubeRT&&cfg.reflections&&CONFIG.ballReflect.on);}
// set or clear the cube envMap under a ball (needsUpdate only on a real change); authored envMapIntensity is stashed and restored when clearing
function setBallEnv(b,env){
 b.m.traverse(o=>{if(!o.isMesh)return;const ms=Array.isArray(o.material)?o.material:[o.material];
  for(const m of ms){if(!m||m.envMap===env)continue;
   if(m.userData.baseEnvI===undefined)m.userData.baseEnvI=m.envMapIntensity;
   m.envMap=env;m.envMapIntensity=env?CONFIG.ballReflect.intensity:m.userData.baseEnvI;m.needsUpdate=true;}});
}
function applyBallEnv(b){setBallEnv(b,ballReflectOn()?ballCubeRT.texture:null);}   // called from makeBall
function refreshBallReflect(){if(!ballCubeRT)return;const env=ballReflectOn()?ballCubeRT.texture:null;for(const b of S.balls)setBallEnv(b,env);} // Options toggle
// a few faces a step, so the cost is even across frames; three re-filters the cube (PMREM) only once the sixth face is in
let ballCubeF=0;
function ballCubeFaces(n){
 const C=ballCube,rt=ballCubeRT,tx=rt.texture;
 if(C.coordinateSystem!==renderer.coordinateSystem){C.coordinateSystem=renderer.coordinateSystem;C.updateCoordinateSystem();}
 C.updateMatrixWorld();
 const r0=renderer.getRenderTarget(),f0=renderer.getActiveCubeFace(),l0=renderer.getActiveMipmapLevel(),mu=tx.mipmapsAutoUpdate;
 for(let k=0;k<n&&ballCubeF<6;k++,ballCubeF++){
  tx.mipmapsAutoUpdate=ballCubeF===5?mu:false;   // mipmaps once, after the last face
  renderer.setRenderTarget(rt,ballCubeF,0);if(!renderer.autoClear)renderer.clearDepth();
  renderer.render(scene,C.children[ballCubeF]);
 }
 tx.mipmapsAutoUpdate=mu;renderer.setRenderTarget(r0,f0,l0);
 if(ballCubeF>=6){ballCubeF=0;tx.needsPMREMUpdate=true;}
}
function updateBallReflect(){
 if(!ballReflectOn()||!S.balls.length)return;
 if(S.phase!=='play'&&S.phase!=='goal'&&S.phase!=='count')return;               // only while live balls are the visible reflectors
 const R=CONFIG.ballReflect;
 if(++ballReflN%R.every)return;
 let lead=S.balls[0],bd=1e30;                                                   // lead = ball nearest the camera (its reflection is the one the player sees)
 for(const b of S.balls){const d=b.m.position.distanceToSquared(camera.position);if(d<bd){bd=d;lead=b;}}
 // suppress the shadow pass while the cube renders (autoUpdate alone isn't enough); needsUpdate goes back to the main render
 const sa=renderer.shadowMap.autoUpdate,sn=renderer.shadowMap.needsUpdate;
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;
 const vis=lead.m.visible;lead.m.visible=false;                                 // don't let the ball reflect itself
 if(!ballCubeF)ballCube.position.copy(lead.m.position);                         // one place for a whole turn of faces
 ballCubeFaces(clamp(Math.round(R.faces||6),1,6));
 lead.m.visible=vis;renderer.shadowMap.autoUpdate=sa;renderer.shadowMap.needsUpdate=sn;
}

// Round sections meet on the inside mitre. The exposed quarter of each joint is spherical.
function goalFrameGeometry(){
 const H=F.goalH,W=F.goalHalf,R=PHY.postRad,N=48,L=2*(H+W);
 const pos=[],normal=[],uv=[],open=[],feet=[],groups=[[],[],[],[]];
 for(const s of [-1,1]){
  let prev;
  // The ring travels up one upright and returns along half the bar. UVs follow the full arch.
  function ring(d,mat,turn=0,groove=0,stripe=false){
   const start=pos.length/3,bar=turn===1,a=turn*Math.PI/2;
   if(d<=1.01)feet.push({start,d});
   for(let k=0;k<=N;k++){
    const t=(k/N-.5)*2*Math.PI,x=-Math.cos(t),out=Math.sin(t),r=R*(1-groove);
    let y=bar?H+r*out:d,z=bar?W-(d-H):W+r*out;
    if(d===H){
     const q=r*out;
     y=H+(q<0?q:q*Math.sin(a));z=W+(q<0?q:q*Math.cos(a));
    }
    pos.push(x*r,y,s*z);normal.push(x,out*Math.sin(a),s*out*Math.cos(a));
    uv.push(s<0?d/L:1-d/L,k/N-.5);
    // Translate whole posts and fittings, stretching only the plain centre of the crossbar.
    open.push(0,0,s*(d===H+W?0:W*(PHY.bigGoalMult-1)));
    if(!k||prev===undefined)continue;
    const channel=stripe&&Math.abs(k-.5-N/2)<1;
    const idx=groups[channel?3:mat],p=prev+k-1,q=start+k-1;
    const face=(i,j,l)=>s>0?idx.push(i,l,j):idx.push(i,j,l);
    if(d===H&&turn>0){
     if(k<=N/2)continue;
     if(k!==N/2+1)face(p,q,p+1);
     if(k!==N)face(q,q+1,p+1);
    }else{face(p,q,p+1);face(q,q+1,p+1);}
   }
   prev=start;
  }
  // Turned ferrules, enamel sockets and flush inlay. Recess the parting lines inside the contact radius.
  ring(0,1);ring(.22,1);ring(.28,2,0,.035);ring(.66,2);ring(.78,3);ring(.93,1);
  ring(.97,2,0,.03);ring(1.01,1);
  ring(H-1.55,0,0,0,true);ring(H-1.5,2,0,.03);ring(H-1.38,1);ring(H-1.26,3);
  ring(H-.86,2);ring(H-.80,2,0,.035);ring(H-.74,1);ring(H,1);
  for(let j=1;j<=12;j++)ring(H,1,j/12);
  ring(H+.74,1,1);ring(H+.80,2,1,.035);ring(H+.86,2,1);ring(H+1.26,2,1);
  ring(H+1.38,3,1);ring(H+1.5,1,1);ring(H+1.55,2,1,.03);ring(H+1.6,1,1);
  ring(H+W,0,1,0,true);
 }
 const geo=new THREE.BufferGeometry(),attr=(a,n)=>new THREE.Float32BufferAttribute(a,n);
 geo.setAttribute('position',attr(pos,3));geo.setAttribute('normal',attr(normal,3));geo.setAttribute('uv',attr(uv,2));
 geo.morphTargetsRelative=true;geo.morphAttributes.position=[attr(open,3)];
 let offset=0;groups.forEach((g,i)=>{geo.addGroup(offset,g.length,i);offset+=g.length;});
 geo.userData.feet=feet;geo.userData.segments=N;
 geo.setIndex(groups.flat());return geo;
}

// Trace each socket around the actual bowl fillet. Keep the collar visible above the slope.
function seatGoalPosts(front){
 const ramp=front.userData.ramp,geo=front.geometry,pos=geo.attributes.position;
 const ray=new THREE.Raycaster(),sx=Math.sign(front.parent.position.x),{feet,segments}=geo.userData;
 ray.ray.direction.set(0,-1,0);
 let floor;
 for(const {start,d} of feet){
  if(d===0)floor=[];
  for(let k=0;k<=segments;k++){
   const i=start+k;
   if(d===0&&ramp){
    const dz=Math.sign(pos.getZ(i))*F.goalHalf*(front.parent.scale.z-1);
    ray.ray.origin.set(sx*(F.L/2+pos.getX(i)),F.goalH,sx*(pos.getZ(i)+dz));
    floor[k]=ray.intersectObject(ramp,false)[0]?.point.y||0;
   }
   pos.setY(i,d+(floor[k]||0));
  }
 }
 pos.needsUpdate=true;
}

function goalFrameMaterials(){
 const make=(metalness,roughness)=>new THREE.MeshStandardMaterial({metalness,roughness});
 const finish=[make(.28,.29),make(.74,.25),make(.42,.33),make(.32,.23)];
 finish.sleeve=finish[0];return finish;
}

function selectGoalFrame(front,style,skin){
 const m=front.material,[sleeve,metal,enamel,inlay,light]=style;
 const ramp=skin?.children[0]?.userData.goalRamp||null;
 if(front.userData.ramp!==ramp){
  front.userData.ramp=ramp;
  seatGoalPosts(front);
 }
 m[0]=skin?.userData.frameFinish||m.sleeve;
 m.sleeve.color.setHex(sleeve);m[1].color.setHex(metal);m[2].color.setHex(enamel);
 m[3].color.setHex(inlay);m[3].emissive.setHex(inlay);m[3].emissiveIntensity=light;
}

function buildTable(){
 // primitive table lives in primTable so a loaded GLB table can hide it wholesale (see models.js)
 primTable=new THREE.Group();scene.add(primTable);tableGroups.classic=primTable;
 const fieldMat=new THREE.MeshStandardMaterial({roughness:.85});
 fieldMesh=new THREE.Mesh(new THREE.PlaneGeometry(F.L,F.W),fieldMat);
 fieldMesh.rotation.x=-Math.PI/2;fieldMesh.receiveShadow=true;primTable.add(fieldMesh);
 // Put a solid deck just below the visible pitch, including on skins with a stand or an open underside.
 const deckDepth=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false,shadowSide:THREE.FrontSide});
 pitchShadowCaster=new THREE.Mesh(new THREE.BoxGeometry(F.L,0.3,F.W),deckDepth);
 pitchShadowCaster.position.y=-0.35;
 pitchShadowCaster.castShadow=true;
 primTable.add(pitchShadowCaster);
  // load only the active pitch's texture, the rest on demand via drawField > loadPitchTex
  // skipped when the pitch has a GLB (the JPEG would be a wasted download)
  if(!(CONFIG.pitches[cfg.pitch]&&CONFIG.pitches[cfg.pitch].glb))
   loadPitchTex(cfg.pitch,tex=>{if(tex&&fieldMesh){fieldMesh.material.map=tex;fieldMesh.material.needsUpdate=true;}});
 wallMat=new THREE.MeshStandardMaterial({color:0xb89466,roughness:.6,metalness:.1});
 const body=new THREE.Mesh(new THREE.BoxGeometry(F.L+10,10,F.W+10),wallMat);
 body.position.y=-5.2;body.receiveShadow=true;primTable.add(body);
 const legG=new THREE.BoxGeometry(4,34,4);
 [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(s=>{const l=new THREE.Mesh(legG,wallMat);l.position.set(s[0]*(F.L/2-2),-27,s[1]*(F.W/2-2));primTable.add(l);});
 const swG=new THREE.BoxGeometry(F.L+10,F.wallH+2,3);
 [-1,1].forEach(s=>{const w=new THREE.Mesh(swG,wallMat);w.position.set(0,(F.wallH+2)/2-1,s*(F.W/2+1.5));w.castShadow=true;w.receiveShadow=true;primTable.add(w);});
 const edge=F.goalHalf+PHY.postRad,segW=F.W/2-edge;
 const ewG=new THREE.BoxGeometry(3,F.wallH+2,segW);
 [-1,1].forEach((sx,gi)=>{[-1,1].forEach(sz=>{
  const w=new THREE.Mesh(ewG,wallMat);w.position.set(sx*(F.L/2+1.5),(F.wallH+2)/2-1,sz*(edge+segW/2));
  w.castShadow=true;primTable.add(w);
  glbGoalWall[gi].push({o:w,inner:sz*edge,outer:sz*F.W/2,sgn:sz,origin:w.position.z});
 });});
 ledMat=primLedMat=new THREE.MeshStandardMaterial({color:0x81f1ff,emissive:0x81f1ff,emissiveIntensity:1.1,roughness:.4});
 const netTex=makeNetTex(),finish=goalFrameMaterials();
 [-1,1].forEach((sx,i)=>{
  const g=new THREE.Group();g.position.x=sx*F.L/2;
  const GH=F.goalH,GHW=F.goalHalf,GD=F.goalDepth;
  const front=new THREE.Mesh(goalFrameGeometry(),finish);
  front.name='goal_mouth';front.rotation.y=sx<0?Math.PI:0;front.castShadow=front.receiveShadow=true;
  g.add(front);g.userData.front=front;
  // net: one team-tinted material per goal (applyColors); the roof is a solid collider (goalFrameCollide)
  const netM=new THREE.MeshStandardMaterial({color:kitLin(i?cfg.blueColor:cfg.redColor),map:netTex,transparent:true,opacity:.85,roughness:.9,side:THREE.DoubleSide,depthWrite:false});
  vfxNetPatch(netM);   // the goal ripple + glow ride this material's shader (js/vfx.js)
  netMats.push(netM);
  g.userData.net=buildGoalNet(g,sx*GD,GHW,GH,netM);   // swept cage; panels collected so bigGoalUpdate can taper the back
  g.userData.legacyNet=g.userData.net;
  buildWedgeNet(g,sx,GHW,GH,GD);
  const gl=new THREE.PointLight(0xffffff,0,70*CONFIG.fx.lightReach,0);gl.position.set(sx*5,GH+7,0);g.add(gl);goalLights.push(gl);
  goalFrames.push(g);scene.add(g);});
 tablePrimObjs.classic=primTable.children.filter(c=>c.isMesh&&c!==fieldMesh&&c!==pitchShadowCaster);  // procedural fallback (hidden when a skin GLB is shown)
}

// --- rod selection LEDs ---
function buildRailLeds(){
 const C=CONFIG.fx.railLeds,count=2*RODDEFS.length;
 const lathe=profile=>new THREE.LatheGeometry(
  profile.map(([r,y])=>new THREE.Vector2(r*C.radius,y*C.radius)),C.segments);
 const bezelGeo=lathe([[.94,-.16],[1,-.10],[1,.035],[.96,.085],[.84,.105],[.76,.102],[.72,.065]]);
 const lensGeo=lathe([[.755,.052],[.755,.081],[.70,.126],[.58,.164],[.4,.177],[.19,.185],[0,.186]]);
 const bezelMat=new THREE.MeshStandardMaterial({color:C.bezel,metalness:.6,roughness:.32});
 const offMat=new THREE.MeshStandardMaterial({color:C.glass,metalness:.1,roughness:.24});
 const group=new THREE.Group();
 group.name='Rod selection LEDs';
 const bezels=new THREE.InstancedMesh(bezelGeo,bezelMat,count);
 const off=new THREE.InstancedMesh(lensGeo,offMat,count);
 const on=[cfg.redColor,cfg.blueColor].map((color,team)=>{
  const mat=offMat.clone();
  mat.emissive.copy(kitLin(color));
  mat.emissiveIntensity=C.glow;
  const lenses=new THREE.InstancedMesh(lensGeo,mat,RODDEFS.length);
  lenses.name='Team '+(team+1)+' lit LED lenses';
  return lenses;
 });
 bezels.name='LED bezels';off.name='Unlit LED lenses';
 for(const lenses of [off,...on]){
  lenses.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  lenses.frustumCulled=false;   // the active subset can jump to the other end of the table
 }
 group.add(bezels,off,...on);
 const mounts=Array.from({length:count},()=>new THREE.Matrix4());
 return {group,bezels,off,on,mounts,table:null,held:-1};
}

function railLedsApply(id,hasSkin){
 const parent=tableGroups[id];
 if(!parent||(!hasSkin&&id!=='classic')){
  if(railLeds)railLeds.group.visible=false;
  return;
 }
 const C=CONFIG.fx.railLeds,assembly=railLeds||(railLeds=buildRailLeds());
 assembly.group.visible=true;
 if(assembly.table===id)return;
 parent.add(assembly.group);
 assembly.table=id;
 const mount=new THREE.Object3D();
 for(let i=0;i<RODDEFS.length;i++){
  const x=RODDEFS[i].x;
  const rim=id==='arena'?C.arena[Math.abs(x)]:null;
  const z=rim?rim[0]:F.W/2+C.flatInset;
  const y=rim?rim[1]:CONFIG.tables[id].wallH;
  const tilt=rim?Math.atan(rim[2]):0;
  for(let team=0;team<2;team++){
   const side=team?-1:1,index=2*i+team;   // Team 1 uses the near rail, at positive Z
   mount.position.set(x,y,side*z);
   mount.rotation.x=-side*tilt;
   mount.updateMatrix();
   assembly.mounts[index].copy(mount.matrix);
   assembly.bezels.setMatrixAt(index,mount.matrix);
  }
 }
 assembly.bezels.instanceMatrix.needsUpdate=true;
 assembly.bezels.computeBoundingSphere();
 assembly.held=-1;
 railLedsUpdate(false);
}

function railLedsUpdate(show){
 const assembly=railLeds;
 if(!assembly||!assembly.group.visible)return false;
 let held=0;
 if(show)for(const seat of S.seats){
  const rod=seatRod(seat);
  if(rod)held|=1<<(2*rod.idx+rod.team);
 }
 if(held===assembly.held)return true;
 assembly.held=held;
 const {off,on,mounts}=assembly;
 off.count=on[0].count=on[1].count=0;
 for(let i=0;i<mounts.length;i++){
  const lenses=(held&(1<<i))?on[i%2]:off;
  lenses.setMatrixAt(lenses.count++,mounts[i]);
 }
 off.instanceMatrix.needsUpdate=on[0].instanceMatrix.needsUpdate=on[1].instanceMatrix.needsUpdate=true;
 renderDirty();
 return true;
}

// --- procedural goal net ---
// one cross-section (netProfile) swept to the rear plane plus a back cap, so top creases can be rounded (CONFIG.goalNet.bevel); one geometry, 2 draws per goal
function makeNetTex(){
 const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
 x.clearRect(0,0,64,64);x.strokeStyle='rgba(255,255,255,.85)';x.lineWidth=1.5;
 for(let k=-64;k<=64;k+=10){x.beginPath();x.moveTo(k,0);x.lineTo(k+64,64);x.stroke();
  x.beginPath();x.moveTo(k,64);x.lineTo(k+64,0);x.stroke();}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
// cage outline as [z,y] pairs; hw/gh = half-width/height here; r and n come from the caller so both profiles have matching point counts
function netProfile(hw,gh,r,n){
 const p=[[-hw,0]];
 if(r<=1e-4)p.push([-hw,gh],[hw,gh]);                          // r=0 → the original hard corner
 else{p.push([-hw,gh-r]);                                      // up the −z wall to where the round starts
  for(let k=1;k<=n;k++){const t=k/n*Math.PI/2;p.push([-(hw-r)-r*Math.cos(t),gh-r+r*Math.sin(t)]);}
  for(let k=n;k>=1;k--){const t=k/n*Math.PI/2;p.push([(hw-r)+r*Math.cos(t),gh-r+r*Math.sin(t)]);}
  p.push([hw,gh-r]);}                                          // …and back down the +z wall
 p.push([hw,0]);return p;
}
// one merged net panel; `base` is the vertex array bigGoalUpdate tapers against
function netGeo(pos,uv,idx,mat){
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geo.setIndex(idx);geo.computeVertexNormals();
 const m=new THREE.Mesh(geo,mat);m.userData.base=Float32Array.from(pos);return m;
}
// sweep the profile from the goal line to the rear plane at bx*backInset; adds both meshes to g
function buildGoalNet(g,bx,ghw,gh,mat){
 const GN=CONFIG.goalNet,cell=GN.cell,r=clamp(GN.bevel.r,0,Math.min(ghw,gh)*.5),n=Math.max(1,GN.bevel.segs|0),
       BX=bx*GN.backInset,bw=ghw*GN.backInset,                 // rear plane: same inset on depth and width
       fp=netProfile(ghw,gh,r,n),bp=netProfile(bw,gh,r,n),P=fp.length;
 // shell: one quad per profile segment; u follows real profile length, v is a shared sweep depth
 const pos=[],uv=[],idx=[],rv=Math.abs(BX)/cell;let u=0,o=0;
 for(let k=0;k<P;k++){const j=(k+1)%P,a=fp[k],b=fp[j],c=bp[j],d=bp[k],
   u2=u+Math.hypot(b[0]-a[0],b[1]-a[1])/cell;
  pos.push(0,a[1],a[0], 0,b[1],b[0], BX,c[1],c[0], BX,d[1],d[0]);
  uv.push(u,0, u2,0, u2,rv, u,rv);idx.push(o,o+1,o+2,o,o+2,o+3);o+=4;u=u2;}
 const shell=netGeo(pos,uv,idx,mat);g.add(shell);
 // back cap: the rear profile is convex, so fan it off the first point; planar UVs keep the cell size
 const cp=[],cu=[],ci=[];
 for(let k=0;k<P;k++){cp.push(BX,bp[k][1],bp[k][0]);cu.push(bp[k][0]/cell,bp[k][1]/cell);}
 for(let k=1;k<P-1;k++)ci.push(0,k,k+1);
 const cap=netGeo(cp,cu,ci,mat);g.add(cap);
 return [shell,cap];
}

// stand-in backdrop for a room with no GLB (missing, or still downloading): a ground plane only
function buildGround(){
 groundMesh=new THREE.Mesh(new THREE.PlaneGeometry(900,900),new THREE.MeshStandardMaterial({color:0x3b4253,roughness:1}));
 groundMesh.rotation.x=-Math.PI/2;groundMesh.position.y=-44;scene.add(groundMesh); // hidden when a room backdrop is shown (applyRoom)
}

function loadPlayerModel(onReady){
  let remaining=2;
  const done=()=>{if(--remaining===0)onReady();};
  [0,1].forEach(team=>{
   const am=activeModel(team);
   const teamParts=new Set(am.teamParts.map(s=>s.toLowerCase()));
   const hairParts=new Set((am.hairParts||[]).map(s=>s.toLowerCase()));
   const useCache=(scene)=>{
    playerModel[team]=scene.clone(true);
    playerTeamMats[team]={};
    playerHairParts[team]=hairParts;
    markShadowCasters(playerModel[team]);   // decide silhouette casters ONCE, here — not per clone
    playerModel[team].traverse(child=>{
     if(!child.isMesh)return;
     const name=child.material.name.toLowerCase();
     if(!teamParts.has(name))return;
     const mat=child.material.clone();
     mat.color.copy(kitLin(team===0?cfg.redColor:cfg.blueColor));
     playerTeamMats[team][name]=mat;
    });
    done();
   };
  if(modelCache[am.id]){touchModelCache(modelCacheOrder,am.id);useCache(modelCache[am.id]);return;}
  newGLTF().load(am.src,
   gltf=>{cacheModelTemplate(modelCache,modelCacheOrder,am.id,gltf.scene);useCache(gltf.scene);
    // evict old templates (ref-drop only, live clones may share them); the two active figurines are protected
    capModelCache(modelCache,modelCacheOrder,new Set([activeModel(0).id,activeModel(1).id]),false);},
   undefined,
   ()=>{console.warn('player model load failed for team '+team);done();}
  );
 });
}

// measure a template's sub-meshes and stamp each one's size as a fraction of the whole (casterFrac, CONFIG.render.shadow.quality); non-casters are still drawn
function markShadowCasters(root){
 if(!root)return;
 const parts=[];root.traverse(o=>{if(o.isMesh)parts.push(o);});
 if(!parts.length)return;
 const v=new THREE.Vector3(),whole=new THREE.Box3().setFromObject(root).getSize(v).length();
 let big=null,bigD=-1;
 parts.forEach(o=>{
  const d=new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).length();
  o.userData._shFrac=whole>1e-6?d/whole:1;o.userData._shBig=false;
  if(d>bigD){bigD=d;big=o;}
 });
 if(big)big.userData._shBig=true;   // never leave a figurine with no shadow at all
 parts.forEach(o=>{o.castShadow=partCasts(o);});
}

// does this sub-mesh go into the shadow pass? follows the active shadow quality; 0 = every part
function partCasts(o){
 const frac=shadowQ().casterFrac;
 if(!(frac>0)||o.userData._shBig)return true;
 return (o.userData._shFrac||1)>=frac;
}

// re-decide casters on every man on the table after a Shadow quality change (draw list only, no recompile)
function refreshShadowCasters(){
 const redo=g=>{if(g)g.traverse(c=>{if(c.isMesh&&c.userData._shFrac!==undefined)c.castShadow=partCasts(c);});};
 playerModel.forEach(redo);            // the templates too, so the next clone starts out right
 rods.forEach(r=>r.men.forEach(redo));
 shadowDirty();
}

function makePlayer(team){
  if(!playerModel[team]){
   const g=new THREE.Group();
   const head=new THREE.Mesh(new THREE.SphereGeometry(1.25,12,10),teamMat[team]);head.position.y=2.1;
   const torso=new THREE.Mesh(new THREE.BoxGeometry(3.1,5.4,2.2),teamMat[team]);torso.position.y=-2.5;
   const foot=new THREE.Mesh(new THREE.BoxGeometry(1.8,3.6,1.5),teamMat[team]);foot.position.y=-6.9;
   [head,torso,foot].forEach(m=>{m.castShadow=true;g.add(m);});
   return g;
  }
  const g=playerModel[team].clone(true);
  g.scale.setScalar(activeModel(team).scale);   // the sizer's fit; the Customize scale is menu-only
  g.traverse(child=>{
   if(!child.isMesh)return;
   const name=child.material.name.toLowerCase();
   if(playerTeamMats[team][name])child.material=playerTeamMats[team][name];
   else if(playerHairParts[team].has(name)){
    child.material=child.material.clone();
    const sw=CONFIG.playerModel.hairSwatches;
    child.material.color.set(sw[Math.floor(Math.random()*sw.length)]);
   }
   child.castShadow=partCasts(child);   // sized by markShadowCasters, gated by the quality tier
  });
  return g;
}

// --- held-rod sleeves: one instanced draw per pivot, shared profile ---
let sleeveGeometry=null,sleeveHaloMat=null,sleeveHaloGeo=null;
function buildSleeveGeometry(){
 const C=CONFIG.fx.rodSleeves;
 // Half profile, from the centre of the diffuser out to the machined lip: radius, distance, finish, emission.
 const half=[
  [1,0,C.glass,.8],[1,.30,C.glass,.8],[1,.342,C.glass,.42],[1,.364,C.glass,1],
  [.98,.374,C.trim,0],[1.07,.382,C.trim,0],[1.07,.403,C.trim,0],
  [1.065,.41,C.steel,0],[1.065,.426,C.steel,0],[1.04,.434,C.trim,0],
  [1.04,.464,C.trim,0],[1,.478,C.steel,0],[.86,.5,C.steel,0],[.68,.5,C.trim,0]
 ];
 const profile=half.slice(1).reverse().map(([r,y,c,e])=>[r,-y,c,e]).concat(half);
 const geo=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r*C.radius,y)),C.segments);
 const uv=geo.attributes.uv,colors=[],col=new THREE.Color();
 for(let i=0;i<uv.count;i++){
  const [,,finish,light]=profile[i%profile.length];
  col.setHex(finish);colors.push(col.r,col.g,col.b);
  uv.setY(i,light);
 }
 geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 return geo;
}

// Keep a narrow highlight for dark kits without washing out the seat colour.
function sleeveShader(sh){
 sh.fragmentShader=shRep(sh.fragmentShader,'#include <emissivemap_fragment>',`
  vec3 axis=viewMatrix[2].xyz;
  vec3 radial=vViewPosition-axis*dot(axis,vViewPosition);
  float face=clamp(dot(normal,radial)/max(length(radial),.001),0.,1.);
  float core=smoothstep(.83,1.,face);
  float peak=max(emissive.r,max(emissive.g,emissive.b));
  totalEmissiveRadiance=vUv.y*(totalEmissiveRadiance*(.28+.72*face*face)
    +vec3(peak*.15*core*core));
 `,'rod sleeve');
}

// A soft, depth-tested fringe on the held shaft. Keep the strip facing the camera through a kick.
function sleeveHalo(mesh){
 const C=CONFIG.fx.rodSleeves;
 if(!sleeveHaloGeo){
  sleeveHaloGeo=new THREE.PlaneGeometry(C.radius*7,1);
  sleeveHaloMat=new THREE.ShaderMaterial({
   uniforms:{tint:{value:new THREE.Color()}},
   transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
   vertexShader:`
    varying vec2 edge;
    void main(){
     vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,position.y,0.,1.);
     vec3 side=cross(modelViewMatrix[1].xyz,-p.xyz);
     p.xyz+=position.x*side/max(length(side),.001);
     edge=uv*2.-1.;
     gl_Position=projectionMatrix*p;
    }`,
   fragmentShader:`
    varying vec2 edge;
    uniform vec3 tint;
    void main(){
     float a=1.-smoothstep(.28,1.,abs(edge.y));
     gl_FragColor=vec4(tint,a*exp(-5.*edge.x*edge.x));
    }`
  });
 }
 const halo=new THREE.InstancedMesh(sleeveHaloGeo,sleeveHaloMat.clone(),mesh.count);
 halo.instanceMatrix=mesh.instanceMatrix;halo.visible=false;
 mesh.add(halo);return halo;
}

function fitRodSleeves(r,model){
 const C=CONFIG.fx.rodSleeves,z=r.baseZ;
 if(!r.sleeves){
  if(!sleeveGeometry)sleeveGeometry=buildSleeveGeometry();
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.64,roughness:.26,
   emissiveIntensity:0});
  mat.defines.USE_UV='';mat.onBeforeCompile=sleeveShader;
  r.sleeves=new THREE.InstancedMesh(sleeveGeometry,mat,z.length+1);
  r.sleeves.name='Rod selection sleeves';
  r.sleeves.rotation.x=Math.PI/2;r.pivot.add(r.sleeves);
  r.sleeveHalo=sleeveHalo(r.sleeves);
 }
 // Measure the skin's rubber stops before parenting the GLB. A flipped handle must fit either way.
 const wall=F.W/2-r.maxOff,space=z[z.length-1]+C.shoulder+C.minBand+C.gap;
 let limit=wall;
 if(model)model.traverse(o=>{
  if(!o.isMesh||!/^Cylinder[LR]/i.test(o.name))return;
  const box=new THREE.Box3().setFromObject(o);
  const inside=Math.min(Math.abs(box.min.z),Math.abs(box.max.z));
  const outside=Math.max(Math.abs(box.min.z),Math.abs(box.max.z));
  // Only move a tight stop on this clone, never the source model or the slide limit.
  const shift=Math.max(0,Math.min(space-inside,wall-outside-C.wallGap));
  o.position.z+=Math.sign(o.position.z)*shift;
  limit=Math.min(limit,inside+shift);
 });
 const mesh=r.sleeves,m=new THREE.Matrix4();
 mesh.count=0;
 function band(a,b){
  const len=Math.min(b-a,C.length,(b-a+2*C.shoulder)*C.span);
  if(len<=0)return;
  m.makeScale(1,len,1).setPosition(0,(a+b)/2,0);
  mesh.setMatrixAt(mesh.count++,m);
 }
 band(-limit+C.gap,z[0]-C.shoulder);
 for(let i=1;i<z.length;i++)band(z[i-1]+C.shoulder,z[i]-C.shoulder);
 band(z[z.length-1]+C.shoulder,limit-C.gap);
 mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
 r.sleeveHalo.count=mesh.count;r.sleeveHalo.computeBoundingSphere();
}

// handle-collar z: wallClear past the outer wall face even at full slide
function rodCollar(maxOff){return F.W/2+3+CONFIG.rods.wallClear+maxOff;}

function buildRods(){
 const tid=(CONFIG.tables[cfg.table]?cfg.table:'classic');   // active table → picks the rod set
 RODDEFS.forEach((d,idx)=>{
  const sp=d.men===2?CONFIG.rods.spacing.two:d.men===3?CONFIG.rods.spacing.three:CONFIG.rods.spacing.other;
   let maxOff=(F.W-CONFIG.rods.margin-(d.men-1)*sp)/2;
   if(d.slideCap!=null)maxOff=Math.min(maxOff,d.slideCap);
   else if(d.role==='GK')maxOff=Math.min(maxOff,CONFIG.rods.gkSlide); // keeper stays in its area → shorter rod
  const pivot=new THREE.Group();pivot.position.set(d.x,ROD_H,0);scene.add(pivot);
  const baseZ=[],men=[];
  for(let i=0;i<d.men;i++){const bz=(i-(d.men-1)/2)*sp;baseZ.push(bz);
    const p=makePlayer(d.team);p.position.z=bz;p.position.y=manY(d.team);if(d.team===1)p.rotation.y=Math.PI;pivot.add(p);men.push(p);}
    const r={idx,x:d.x,team:d.team,role:d.role,men,baseZ,maxOff,pivot,handle:null,collar:null,rodBar:null,rodModel:null,
     offset:0,target:0,slideV:0,angle:0,prevAngle:0,prevOffset:0,angVel:0,vz:0,
     kickT:-1,kickStyle:null,kickDir:d.team===0?1:-1,raise:false,raiseKeep:false,kickHold:false,padAngleTarget:0,padAngleOn:false,tcSpin:0,cd:0,exert:0,aiMan:-1,
     // player shot verbs (js/shots.js): shotOn/Pow/Ctl = what the next contact is worth (all physics reads)
     shotOn:false,shotPow:1,shotCtl:1,shotTrack:1,shotExert:1,
     // the player's hold, in the shape holdCfg's consumers read; mutated in place
     hold:{on:false,holdRest:KICK.rest,holdGrip:KICK.grip,carryMult:1,sideRest:KICK.sideRest},
    behindFlag:false,act:null,actT:0,laneDir:0,laneCd:0,
     passTo:null,passEv:null,passEvT:0,
     aiErr:0,aiErrT:0,aiErrTarget:0,aiBX:0,aiBZ:0,aiBVX:0,aiBVZ:0,aiTZ:null,aiTVZ:0,aiGoalZ:0,
     // match stats (js/matchstats.js): msSw = one-attempt-per-swing latch, msB/msBFor = stat bucket cached against its S.stats
     msSw:false,msB:null,msBFor:null,
     removedUntil:[]};
    rods.push(r);
    dressRod(r,tid);                                  // hang the rod's hardware visual (GLB set or primitive)
  });
  rodsDressedFor=(typeof rodSetKey==='function')?rodSetKey(tid):'_shared';
  refreshRodCustomMats();
 }

// (re)build one rod's hardware on its pivot: the table's GLB rod if it has this size, else the primitive; also the table-switch reskin
function dressRod(r,tid){
 // detach, don't dispose: GLB clones and the primitives share geometry and materials
 if(r.rodModel){r.pivot.remove(r.rodModel);r.rodModel=null;}
 if(r.rodBar){r.pivot.remove(r.rodBar);r.rodBar=null;}
 if(r.handle){r.pivot.remove(r.handle);r.handle=null;}
 if(r.collar){r.pivot.remove(r.collar);r.collar=null;}
 const rodModel=makeRodModel(r.men.length,r.team,tid);   // GLB rod if the set has this size, else null
 fitRodSleeves(r,rodModel);
 if(rodModel){r.pivot.add(rodModel);r.rodModel=rodModel;return;}
 // primitive fallback; bar reaches collar+cap each end, handle hides the near tip
 const collar=rodCollar(r.maxOff);
 const hl=CONFIG.rods.handleLen,cl=CONFIG.rods.collarLen,cap=CONFIG.rods.capOut;
 const rodM=new THREE.MeshStandardMaterial({color:0xe5e9ee,roughness:.25,metalness:.9});
 const bumpMat=new THREE.MeshStandardMaterial({color:0x4f5662,roughness:.7,metalness:.2});
 const shaftRadius=CONFIG.rods.fallbackShaftRadius;
 const rodMesh=new THREE.Mesh(new THREE.CylinderGeometry(shaftRadius,shaftRadius,2*(collar+cl+cap),10),rodM);
 rodMesh.rotation.x=Math.PI/2;rodMesh.castShadow=true;r.pivot.add(rodMesh);r.rodBar=rodMesh;
 const hg=new THREE.Group();
 const hb=new THREE.Mesh(new THREE.CylinderGeometry(1.4,1.4,hl,12),teamMat[r.team]);hb.rotation.x=Math.PI/2;hg.add(hb);
 const knob=new THREE.Mesh(new THREE.BoxGeometry(.9,.9,2.6),teamGlow[r.team]);knob.position.x=1.6;hg.add(knob);
 hg.position.z=collar+hl/2;r.pivot.add(hg);
 // collar: the stopper opposite the handle; the bar tip pokes `cap` past it.
 const cm=new THREE.Mesh(new THREE.CylinderGeometry(1.1,1.1,cl,12),bumpMat);
 cm.rotation.x=Math.PI/2;cm.position.z=-(collar+cl/2);cm.castShadow=true;r.pivot.add(cm);
 r.handle=hg;r.collar=cm;
}

// rebuild rodCustomMats (rod GLB team-colour materials); run after any dressRod pass
function refreshRodCustomMats(){
 rodCustomMats=[];
 rods.forEach(r=>{if(r.rodModel&&r.rodModel.userData.teamClones)
  r.rodModel.userData.teamClones.forEach(c=>rodCustomMats.push({mat:c.mat,team:r.rodModel.userData.team,isGlow:c.isGlow}));});
}

// swap every rod's hardware to the rod set of tableId's selected skin (applyTable / selectSkin); visual only
function reskinRods(tableId){
 if(!rods.length)return;                                  // rods not built yet (early applyTable) — buildRods dresses them
 const tid=(CONFIG.tables[tableId]?tableId:'classic');
 const key=(typeof rodSetKey==='function')?rodSetKey(tid):'_shared';
 if(rodsDressedFor===key)return;
 rodsDressedFor=key;
 rods.forEach(r=>dressRod(r,tid));
 refreshRodCustomMats();
 if(typeof applyColors==='function')applyColors();        // paint + finish the new materials
}

// one lumpy smoke puff drawn on a canvas at boot; three handed out round-robin, border feathered
function makeSmokeTex(){
 const N=128,cv=document.createElement('canvas');cv.width=cv.height=N;
 const c=cv.getContext('2d');
 // five fat blobs, dense in the middle and off-centre; more would average back into a plain disc
 for(let i=0;i<5;i++){
  const a=rand(0,Math.PI*2),d=rand(N*.05,N*.16),x=N/2+Math.cos(a)*d,y=N/2+Math.sin(a)*d,r=rand(N*.2,N*.28);
  const g=c.createRadialGradient(x,y,r*.15,x,y,r);
  g.addColorStop(0,'rgba(255,255,255,.85)');
  g.addColorStop(.45,'rgba(255,255,255,.42)');
  g.addColorStop(1,'rgba(255,255,255,0)');
  c.fillStyle=g;c.fillRect(0,0,N,N);
 }
 // feather ONLY the last few pixels, or the mask sands the ragged edge straight back off
 const m=c.createRadialGradient(N/2,N/2,N*.4,N/2,N/2,N*.5);
 m.addColorStop(0,'rgba(0,0,0,1)');m.addColorStop(1,'rgba(0,0,0,0)');
 c.globalCompositeOperation='destination-in';c.fillStyle=m;c.fillRect(0,0,N,N);
 return new THREE.CanvasTexture(cv);
}
function buildFxPools(){
 const cv=document.createElement('canvas');cv.width=64;cv.height=64;
 const c=cv.getContext('2d');
 const gr=c.createRadialGradient(32,32,2,32,32,30);
 gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.4,'rgba(255,255,255,.5)');gr.addColorStop(1,'rgba(255,255,255,0)');
 c.fillStyle=gr;c.fillRect(0,0,64,64);
 spriteTex=new THREE.CanvasTexture(cv);
 for(let i=0;i<CONFIG.fx.spriteCount;i++){
  const m=new THREE.SpriteMaterial({map:spriteTex,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false});
  const s=new THREE.Sprite(m);s.visible=false;s.userData={life:0};scene.add(s);sprites.push(s);}
 pGeo=new THREE.BufferGeometry();
 const pos=new Float32Array(pCount*3),col=new Float32Array(pCount*3);
 for(let i=0;i<pCount;i++){pos[i*3+1]=-999;pData.push({vx:0,vy:0,vz:0,life:0});}
 pGeo.setAttribute('position',new THREE.BufferAttribute(pos,3));
 pGeo.setAttribute('color',new THREE.BufferAttribute(col,3));
 particles=new THREE.Points(pGeo,new THREE.PointsMaterial({size:1.5,vertexColors:true,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false}));
 particles.frustumCulled=false;scene.add(particles);
 dropRing=new THREE.Mesh(new THREE.RingGeometry(2,3.4,32),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,side:THREE.DoubleSide}));
 dropRing.rotation.x=-Math.PI/2;dropRing.position.y=.15;scene.add(dropRing);
 // held-rod markers, one per seat (CONFIG.seats.max); resident, shared geometry, one material each for the seat colour
 const indGeo=new THREE.ConeGeometry(1.7,3.4,4);
 indicators=[];
 for(let i=0;i<CONFIG.seats.max;i++){
  const m=new THREE.Mesh(indGeo,new THREE.MeshBasicMaterial({color:0xffffff}));
  m.rotation.x=Math.PI;m.visible=false;scene.add(m);indicators.push(m);
 }
 // pinned-ball rings, one per seat: a unit ring (outer radius 1) that fx.js only scales and moves
 const pinGeo=new THREE.RingGeometry(SHOT.pin.mark.inner,1,40);
 pinRings=[];
 for(let i=0;i<CONFIG.seats.max;i++){
  const m=new THREE.Mesh(pinGeo,new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));
  m.rotation.x=-Math.PI/2;m.visible=false;m.userData={a:0,x:0,z:0,col:null};scene.add(m);pinRings.push(m);
 }
 // --- explosion smoke (CONFIG.fx.smoke; fx.js smokeBurst / smokeUpdate) ---
 // normal blending (additive can only brighten), toneMapped:false; resident like the other pools
 const SM=CONFIG.fx.smoke;
 if(SM&&SM.on){
  const stex=[makeSmokeTex(),makeSmokeTex(),makeSmokeTex()];
  for(let i=0;i<SM.count;i++){
   const m=new THREE.SpriteMaterial({map:stex[i%stex.length],transparent:true,opacity:0,
     blending:THREE.NormalBlending,depthWrite:false,toneMapped:false});
   const s=new THREE.Sprite(m);
   s.visible=false;
   s.renderOrder=-1;      // drawn under the additive fire, so the flames read THROUGH the cloud
   s.userData={life:0,max:0,wait:0,vx:0,vz:0,size:1,alpha:0,spin:0};
   scene.add(s);smokePuffs.push(s);
  }
  if(SM.ring&&SM.ring.on){
   // a unit ring (outer radius 1); smokeBurst only scales it
   dustRing=new THREE.Mesh(new THREE.RingGeometry(.58,1,48),
    new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false,
      side:THREE.DoubleSide,toneMapped:false}));
   dustRing.rotation.x=-Math.PI/2;dustRing.position.y=SM.ring.y;
   dustRing.visible=false;dustRing.renderOrder=-1;scene.add(dustRing);
  }
 }
 buildMarkPool();   // wall scuffs — one batched mesh of its own (js/marks.js)
 vfxBuild();        // GPU particle pools: sparks, confetti, blasts (js/vfx.js)
 if(typeof contactBuild==='function')contactBuild();   // contact shadows under boots and balls (js/contact.js)
}

// ===== fx light pool =====
// the light count is baked into every shader, so effects borrow from a fixed set of PointLights (intensity 0) instead of adding one; sized by CONFIG.fx.lightPool
// a glow has no distance falloff (decay 0), only the window to `dist` x fx.lightReach: inverse-square puts a hot spot under a light riding the ball
function buildFxLightPool(){
 const n=(CONFIG.fx&&CONFIG.fx.lightPool)||0;
 for(let i=0;i<n;i++){const l=new THREE.PointLight(0xffffff,0,40,0);l.visible=true;l._fxFree=true;scene.add(l);fxLightPool.push(l);}
}
// borrow a resident fx light (colour and falloff set, intensity 0 for the caller); null when exhausted
function fxLightGet(color,dist){
 for(const l of fxLightPool){if(!l._fxFree)continue;
  l._fxFree=false;l.color.set(color);l.distance=(dist||40)*CONFIG.fx.lightReach;l.intensity=0;return l;}
 return null;
}
// return a borrowed light (intensity 0, marked free); never scene.remove it, that changes the light count
function fxLightPut(l){if(!l)return;l.intensity=0;l._fxFree=true;}

// --- authored room lights (rooms.<id>.lights) ---
// the second pool, for the same reason; sized per type from every room's lights plus roomLightPool.pad spares only when the room editor is on
// authored lights are three.js physical units (candela, falloff d^-decay windowed to dist), like a GLB's KHR_lights_punctual (transfer in models.js)
const roomLightPool={point:[],spot:[],dir:[]};
function rlpNeed(){
 const P=(CONFIG.render&&CONFIG.render.roomLightPool)||{};
 const cap=P.max===undefined?12:P.max;
 const n={point:0,spot:0,dir:0};
 for(const id in CONFIG.rooms){
  const c={point:0,spot:0,dir:0};
  // count a room's lights per type and how many want to cast; the plain pool needs whatever the shadow budget can't absorb
  const w={point:0,spot:0,dir:0};
  ((CONFIG.rooms[id]||{}).lights||[]).forEach(L=>{const t=rlpType(L);if(c[t]===undefined)return;
   c[t]++;if(rlpWantsShadow(L))w[t]++;});
  const shN=rlpShadowNeed();
  for(const t in c)c[t]=Math.max(0,c[t]-Math.min(w[t],shN[t]||0));
  for(const t in n)if(c[t]>n[t])n[t]=c[t];
 }
 // editor headroom, only for a build with the room editor on
 const on=!!(CONFIG.debug&&CONFIG.debug.roomEditor);
 const P2=(P.pad&&typeof P.pad==='object')?P.pad:{point:P.pad,spot:P.pad,dir:P.pad};
 for(const t in n){const pad=on?(P2[t]===undefined?4:P2[t]):0;n[t]=Math.min(n[t]+pad,cap);}
 return n;
}
function rlpType(L){const t=(L&&L.type)||'point';return t==='spot'?'spot':(t==='dir'||t==='directional')?'dir':'point';}
function rlpWantsShadow(L){return !!(L&&L.shadow);}
// the shadow sub-pool: castShadow is a shader parameter so these are created casting and stay that way
// sized from CONFIG.render.roomLightPool.shadow, a deliberate budget (a point light is six passes)
const roomShadowPool={point:[],spot:[],dir:[]};
function rlpShadowNeed(){
 const P=(CONFIG.render&&CONFIG.render.roomLightPool)||{},S=P.shadow||{};
 const cap=P.max===undefined?12:P.max,n={point:0,spot:0,dir:0};
 for(const t in n)n[t]=Math.min(Math.max(0,S[t]||0),cap);
 return n;
}
function buildRoomLightPool(){
 const n=rlpNeed();
 for(let i=0;i<n.point;i++){const l=new THREE.PointLight(0xffffff,0,100);rlpAdd('point',l);}
 for(let i=0;i<n.spot;i++){const l=new THREE.SpotLight(0xffffff,0,100,0.6,0.4,2);rlpAdd('spot',l);}
 for(let i=0;i<n.dir;i++){const l=new THREE.DirectionalLight(0xffffff,0);rlpAdd('dir',l);}
 const sh=rlpShadowNeed(),SM=((CONFIG.render&&CONFIG.render.shadow)||{}).roomMapSize||1024;
 for(let i=0;i<sh.point;i++){const l=new THREE.PointLight(0xffffff,0,100);rlpAdd('point',l,true,SM);}
 for(let i=0;i<sh.spot;i++){const l=new THREE.SpotLight(0xffffff,0,100,0.6,0.4,2);rlpAdd('spot',l,true,SM);}
 for(let i=0;i<sh.dir;i++){const l=new THREE.DirectionalLight(0xffffff,0);rlpAdd('dir',l,true,SM);}
 const tot=n.point+n.spot+n.dir,tsh=sh.point+sh.spot+sh.dir;
 if(tot||tsh)console.log('room light pool: '+n.point+' point, '+n.spot+' spot, '+n.dir+' dir'
  +(tsh?'  |  shadow-casting: '+sh.point+' point, '+sh.spot+' spot, '+sh.dir+' dir':''));
}
// every pooled light keeps its own target in the scene or its matrix never updates
function rlpAdd(t,l,cast,mapSize){
 l.visible=true;l.intensity=0;l.castShadow=!!cast;l._rlFree=true;
 if(cast&&l.shadow){
  l.shadow.mapSize.setScalar(mapSize||1024);
  // Point PCF compares perspective cube depths. The spot bias left a
  // visible gap beneath figurine boots at overhead point-light distances.
  l.shadow.bias=t==='point'?-0.000004:-0.0005;
  l.shadow.normalBias=t==='point'?0.005:0.1;
  // a free shadow slot must not cost a pass: castShadow stays true, per-light autoUpdate/needsUpdate skips it
  l.shadow.autoUpdate=false;l.shadow.needsUpdate=false;
  if(l.shadow.camera&&l.shadow.camera.isPerspectiveCamera){l.shadow.camera.near=1;l.shadow.camera.far=600;}}
 scene.add(l);
 if(l.target){l.target.position.set(0,0,0);scene.add(l.target);}
 (cast?roomShadowPool:roomLightPool)[t].push(l);
}
// borrow a slot; falls back to a plain slot when the shadow budget is spent
function rlpGet(t,wantShadow){
 if(wantShadow){for(const l of roomShadowPool[t])if(l._rlFree){l._rlFree=false;
  if(l.shadow){l.shadow.autoUpdate=true;l.shadow.needsUpdate=true;}   // in use: follow the global freeze
  return l;}}
 for(const l of roomLightPool[t])if(l._rlFree){l._rlFree=false;return l;}
 return null;
}
function rlpFreeAll(){
 for(const t in roomLightPool)for(const l of roomLightPool[t]){l.intensity=0;l._rlFree=true;}
 for(const t in roomShadowPool)for(const l of roomShadowPool[t]){l.intensity=0;l._rlFree=true;
  if(l.shadow){l.shadow.autoUpdate=false;l.shadow.needsUpdate=false;}}
}
// --- room light shadow fit (CONFIG.render.shadow.room) ---
// three makes a spot's shadow camera 2 x angle wide: a wide beam spreads the map over the room (a 1.5 rad spot drew ~2.6 u a texel on the table)
const _rsfA=new THREE.Vector3(),_rsfV=new THREE.Vector3();
function rlpShadowFit(l,L){
 const sh=l.shadow;if(!sh)return;
 const R=((CONFIG.render&&CONFIG.render.shadow)||{}).room||{};
 sh.intensity=L.shadowInt!==undefined?L.shadowInt:(R.int===undefined?1:R.int);
 sh.radius=shadowQ().roomRadius||1;
 if(l.isPointLight){
  // Keep only a small filtering footprint at the sole. Raise the cube
  // camera's near plane for overhead fixtures so its depth precision is put
  // where players are, while low and very short-range point lights keep 1.
  const near=Math.min(4,Math.max(1,(l.position.y-22)*0.1),l.distance>0?Math.max(1,l.distance*0.25):4);
  if(sh.camera.near!==near){sh.camera.near=near;sh.camera.updateProjectionMatrix();}
  const depth=Math.hypot(Math.abs(l.position.x)+F.L/2,Math.abs(l.position.y),Math.abs(l.position.z)+F.W/2);
  // Perspective depth error grows roughly with distance squared. Cap the
  // world-space displacement across the pitch to under half a millimetre.
  sh.bias=-Math.min(0.000004,0.035*near/Math.max(1,depth*depth));
  sh.normalBias=0.005;sh.radius=Math.min(sh.radius,1.45);
  sh.needsUpdate=true;
  return;
 }
 if(!l.isSpotLight){sh.focus=1;return;}
 const hx=F.L/2+(R.padX||0),hz=F.W/2+(R.padZ||0),top=R.top===undefined?18:R.top;
 _rsfA.copy(l.target.position).sub(l.position).normalize();
 let half=0;
 for(const x of [-hx,hx])for(const y of [-1,top])for(const z of [-hz,hz]){
  _rsfV.set(x,y,z).sub(l.position).normalize();half=Math.max(half,Math.acos(clamp(_rsfV.dot(_rsfA),-1,1)));}
 half=Math.min(l.angle,R.maxHalf||1.4,half*(R.margin||1));
 sh.focus=half/l.angle;
 const tex=2*Math.tan(half)*l.position.length()/sh.mapSize.x;   // u a texel at the table centre
 sh.normalBias=tex*(R.nb===undefined?0.6:R.nb);sh.bias=R.bias===undefined?-0.0002:R.bias;
 sh.needsUpdate=true;
}
// drive the pool from one room's lights: a full re-drive, so it never disagrees with the spec list
function applyAuthoredLights(rm){
 rlpFreeAll();
 const list=(rm&&rm.lights)||[];
 const assigned=applyAuthoredLights.assigned=new WeakMap();
 let over=0,short=0;
 list.forEach(L=>{
  const t=rlpType(L),want=rlpWantsShadow(L),l=rlpGet(t,want);
  assigned.set(L,l); // runtime-only: editor can report the slot actually received
  if(!l){over++;return;}
  if(want&&!l.castShadow)short++;   // shadow budget spent — it still lights, it just cannot cast
  const p=L.pos||[0,60,0];
  l.position.set(p[0]||0,p[1]||0,p[2]||0);
  l.color.set(L.color===undefined?0xffffff:L.color);
  l.intensity=L.int===undefined?1:L.int;
  if(t!=='dir'){l.distance=L.dist===undefined?0:L.dist;l.decay=L.decay===undefined?2:L.decay;}
  if(t==='spot'){l.angle=L.angle===undefined?0.6:L.angle;l.penumbra=L.penumbra===undefined?0.4:L.penumbra;}
  if(l.target){const k=L.look||[0,0,0];l.target.position.set(k[0]||0,k[1]||0,k[2]||0);l.target.updateMatrixWorld();}
  if(l.castShadow)rlpShadowFit(l,L);
 });
 if(over)console.warn('room lights: '+over+' over the pool — raise CONFIG.render.roomLightPool.pad/max');
 if(short)console.warn('room lights: '+short+' asked to cast shadows past the budget — lit but not casting.'
  +' Raise CONFIG.render.roomLightPool.shadow (one extra render pass each; SIX for a point light).');
 return list.length-over;
}

// the pitch group currently parented into the table, so applyTable can re-parent it when the table changes
let pitchShown=null;
// lazy pitch-texture loader/cache (only the JPG fallback path uses it)
function loadPitchTex(pid,cb){
  if(fieldTexCache[pid]){if(cb)cb(fieldTexCache[pid]);return;}
  const pdef=CONFIG.pitches[pid];
  if(!pdef){if(cb)cb(null);return;}
  new THREE.TextureLoader().load('assets/'+pdef.tex,tex=>{
   tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;fieldTexCache[pid]=tex;if(cb)cb(tex);
  },undefined,()=>{console.warn('pitch texture missing (assets/'+pdef.tex+')');if(cb)cb(null);});
}
// show the selected pitch (fetch its GLB if needed, evict the rest); same shape as applyRoom: show, load, show again
// inactive pitches are detached, not hidden (renderer.compile uploads every reachable material); onReady fires once resident
function drawField(onReady){
  const id=CONFIG.pitches[cfg.pitch]?cfg.pitch:Object.keys(CONFIG.pitches)[0];
  const pdef=CONFIG.pitches[id];
  if(!pdef){if(onReady)onReady();return;}
  const host=()=>(fieldMesh&&fieldMesh.parent)||primTable;
  const show=()=>{
   const table=host();
   if(pitchShadowCaster.parent!==table)table.add(pitchShadowCaster);
   const g=(typeof pitchGroups!=='undefined')?pitchGroups[id]:null;
   const on=!!(g&&g.children.length);
   if(typeof pitchGroups!=='undefined')
    for(const pid in pitchGroups){const gg=pitchGroups[pid];if(!gg)continue;
     if(pid===id&&on){if(gg.parent!==table)table.add(gg);gg.visible=true;pitchShown=gg;}
     else if(gg.parent){gg.parent.remove(gg);if(pitchShown===gg)pitchShown=null;}}
   if(fieldMesh)fieldMesh.visible=!on;             // the shared plane stands in until the GLB is here
   shadowDirty();
   return on;
  };
  const on=show();
  const wantGlb=(typeof pitchHasGlb==='function')?pitchHasGlb(id):!!pdef.glb;
  if(wantGlb&&typeof ensurePitch==='function'){
   ensurePitch(id,()=>{
    // fallbackTex only if the GLB didn't land (dressing the plane meanwhile is a second download)
    if(!show())fallbackTex(id);
    if(typeof prunePitches==='function')prunePitches(id);
    if(onReady)onReady();
   });
   return;
  }
  fallbackTex(id);
  if(typeof prunePitches==='function')prunePitches(null);
  if(onReady)onReady();
}
/* The no-GLB / 404 path: the shared plane wearing the pitch's JPEG. */
function fallbackTex(id){
  if(!fieldMesh)return;
  loadPitchTex(id,tex=>{
   if(cfg.pitch!==id)return;                       // switched again while this loaded — newer call wins
   if(!tex)return;
   fieldMesh.material.map=tex;fieldMesh.material.needsUpdate=true;renderDirty();
   for(const k in fieldTexCache){if(k!==id&&fieldTexCache[k]){   // keep only the active pitch's image
    if(fieldTexCache[k].dispose)fieldTexCache[k].dispose();delete fieldTexCache[k];}}
  });
}

// Offline RGBE captures share the existing PMREM cache. Use the synthetic
// environment on missing assets/older browsers, and keep room loads independent.
const offlineRoomProbes={
 arcade:{file:'js/arcade-light-probe.js',key:'__fzArcadeProbe',gain:0.9},
 saucer:{file:'js/saucer-light-probe.js',key:'__fzSaucerProbe',gain:0.82},
 open:{file:'js/void-light-probe.js',key:'__fzVoidProbe',gain:0.88}
};
const offlineProbeState=Object.create(null);
function ensureRoomProbe(id,done){
 const spec=offlineRoomProbes[id];
 if(!spec||typeof DecompressionStream==='undefined'){done();return;}
 const state=offlineProbeState[id]||(offlineProbeState[id]={data:null,wait:null,failed:false});
 if(state.data||state.failed){done();return;}
 if(state.wait){state.wait.push(done);return;}
 state.wait=[done];
 const script=document.createElement('script');
 script.src=spec.file;
 let ended=false;
 const finish=data=>{
  if(ended)return;ended=true;
  clearTimeout(timeout);script.remove();
  state.data=data;state.failed=!data;
  delete globalThis[spec.key];
  const wait=state.wait;state.wait=null;
  for(const cb of wait)cb();
 };
 const timeout=setTimeout(()=>finish(null),3000);
 script.onerror=()=>finish(null);
 script.onload=async()=>{
  try{
   const bytes=Uint8Array.from(atob(globalThis[spec.key]),c=>c.charCodeAt(0));
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
   const raw=new Uint8Array(await new Response(stream).arrayBuffer());
   if(raw.length!==256*128*4)throw Error('Unexpected room probe size');
   finish(raw);
  }catch(e){finish(null);}
 };
 document.head.appendChild(script);
}
function bakeRoomProbe(id,input){
 const n=input.length,data=new Uint16Array(n),gain=offlineRoomProbes[id].gain;
 // Keep chrome neutral under the bar’s very warm gas-giant panorama; preserve the HDR peaks.
 const saucer=id==='saucer',voidDeck=id==='open';
 const voidFill=[0.039,0.047,0.059];
 for(let i=0;i<n;i+=4){
  const scale=input[i+3]?Math.pow(2,input[i+3]-136)*gain:0;
  const luma=saucer?(0.2126*input[i]+0.7152*input[i+1]+0.0722*input[i+2])*scale:0;
  const neutral=saucer?0.045*Math.max(0,1-luma*2):0;
  for(let c=0;c<3;c++){
   const rad=input[i+c]*scale;
   // The open sky is darker than the old reflector cards. Keep a low sky
   // fill in the cube so the metal reads without dimming the playable pitch.
   const skyLift=voidDeck?voidFill[c]*(0.36+0.64*clamp((i/(4*256)-34)/59,0,1))*Math.max(0,1-rad*2):0;
   data[i+c]=THREE.DataUtils.toHalfFloat(saucer?rad*0.78+luma*0.22+neutral:rad+skyLift);
  }
  data[i+3]=0x3c00;
 }
 const tex=new THREE.DataTexture(data,256,128,THREE.RGBAFormat,THREE.HalfFloatType);
 tex.colorSpace=THREE.LinearSRGBColorSpace;
 tex.mapping=THREE.EquirectangularReflectionMapping;
 tex.minFilter=tex.magFilter=THREE.LinearFilter;tex.needsUpdate=true;
 try{return envKeep(pmrem().fromEquirectangular(tex));}finally{tex.dispose();}
}

// pick the room's reflection env (synthetic or baked from the GLB), cache and install it; re-run when the room, its loaded state or cfg.reflections changes
function setRoomEnv(id,rm){
 if(!renderer||!scene)return;
 // rooms.<id>.ibl:false = no image-based light and no bake
 if(!roomIblOn(rm)){scene.environment=null;return;}
 const glbReady=!!(roomGroups[id]&&roomGroups[id].children.length);
 const wantGlb=!!(cfg.reflections&&rm.reflect);
 const gk='glb:'+id, sk='syn:'+id;
 // a cached GLB bake is usable before the GLB is back; glbReady only decides whether we can bake
 let key=(wantGlb&&(glbReady||roomEnvCache[gk]))?gk:sk;
 const probe=offlineProbeState[id];
 if(cfg.reflections&&probe&&probe.data){
  const pk='probe:'+id;
  try{
   if(!roomEnvCache[pk])roomEnvCache[pk]=bakeRoomProbe(id,probe.data);
   if(roomEnvCache[pk])key=pk;
  }catch(e){probe.data=null;probe.failed=true;}
 }
 if(!roomEnvCache[key]&&key===gk){
  if(glbReady)roomEnvCache[gk]=bakeGlbEnv(roomGroups[id]);
  if(!roomEnvCache[gk])key=sk;                            // never baked, or the bake failed
 }
 if(!roomEnvCache[key])roomEnvCache[key]=bakeSyntheticEnv(rm.env);
 if(roomEnvCache[key]){scene.environment=roomEnvCache[key];touchEnv(key);}
 pruneEnvs(key);
}
// rooms.<id>.sky.rot (degrees about y) / .int (brightness); applies only to a texture background
function skyView(rm){const S=(rm&&rm.sky)||{};
 scene.backgroundIntensity=S.int===undefined?1:S.int;
 scene.backgroundRotation.set(0,(S.rot||0)*Math.PI/180,0);}
// apply the selected room: backdrop colour, fog, lighting, LED mood, reflection env, backdrop geometry; onReady fires once its GLB is resident (sync if cached)
function applyRoom(onReady){
 const id=CONFIG.rooms[cfg.room]?cfg.room:'open';
 const rm=CONFIG.rooms[id];activeRoom=rm;
 // sky (rooms.<id>.sky, models.js ensureSky): a resident one goes on at once, else the flat bg holds; set before pruneSkies
 const wantSky=(typeof roomHasSky==='function')&&roomHasSky(id);
 scene.background=(wantSky&&skyCache[id])||new THREE.Color(rm.bg);skyView(rm);
 applyFog();                                            // honours cfg.atmos; reads THIS room's near/far and air
 if(hemiLight&&rm.hemi){hemiLight.color.set(rm.hemi.sky);hemiLight.groundColor.set(rm.hemi.ground);hemiLight.intensity=rm.hemi.int;}
 if(dirLight&&rm.dir){dirLight.color.set(rm.dir.color);dirLight.intensity=rm.dir.int;if(rm.dir.pos)dirLight.position.set(rm.dir.pos[0],rm.dir.pos[1],rm.dir.pos[2]);
  dirLight.shadow.intensity=rm.dir.shadowInt===undefined?1:rm.dir.shadowInt;}
 applyRoomKeyLights(rm);
 // LED mood: room override over CONFIG.leds; a 'hold' idle seeds the strip colour, 'rainbow' is per-frame
 curLeds=Object.assign({},CONFIG.leds,rm.led||{});
 if(curLeds.idle!=='rainbow'&&ledMat){const c=(rm.led&&rm.led.color)||0x81f1ff;ledMat.color.set(c);if(ledMat.emissive)ledMat.emissive.set(c);}
 // is a backdrop GLB worth waiting for? roomHasGlb is false for no glb and for a 404'd file
 const wantGlb=(typeof roomHasGlb==='function')?roomHasGlb(id):!!rm.glb;
 // show the active backdrop, hide the rest; the shared ground stands in when it isn't on screen; async paths check live() so a stale room can't re-show props
 const live=()=>activeRoom===rm;
 const show=()=>{
  if(!live())return;
  shadowDirty();   // room/backdrop/props swapped, and the glb + props both land async
  const on=!!(roomGroups[id]&&roomGroups[id].children.length);
  for(const rid in roomGroups){if(roomGroups[rid])roomGroups[rid].visible=(rid===id&&on);}
  const fill=!on&&rm.backdrop!==false;   // backdrop:false = a TRUE void (bg + fog only), no stand-in
  // props are a separate group per room (js/props.js), not parented to the backdrop (its children.length decides the ground fallback)
  if(typeof propGroups!=='undefined')for(const pid in propGroups)propGroups[pid].visible=(pid===id);
  if(groundMesh)groundMesh.visible=fill;
 };
 show();setRoomEnv(id,rm);
 applyAuthoredLights(rm);                                // rooms.<id>.lights — pooled, so no recompile
 if(typeof buildRoomProps==='function')buildRoomProps(id,rm,show);
 // onReady fires once, when both the backdrop and the sky are resident
 const wantProbe=!!offlineRoomProbes[id]&&cfg.reflections&&roomIblOn(rm);
 const waitForProbe=wantProbe&&id==='arcade'; // existing Arcade readiness contract
 let wait=waitForProbe?3:2;const ready=()=>{if(--wait===0&&onReady)onReady();};
 if(wantProbe)ensureRoomProbe(id,()=>{if(live()){setRoomEnv(id,rm);renderDirty();}if(waitForProbe)ready();});
 if(wantSky&&typeof ensureSky==='function'){
  ensureSky(id,t=>{
   if(t&&live()){scene.background=t;renderDirty();}          // switched away meanwhile → leave it cached
   if(typeof pruneSkies==='function')pruneSkies(live()?id:null);
   ready();
  });
 }else{
  if(typeof pruneSkies==='function')pruneSkies(null);
  ready();
 }
 if(wantGlb&&typeof ensureRoom==='function'){
  ensureRoom(id,()=>{                                    // GLB resident: reveal it + upgrade env to the real reflection bake
   if(live()){show();setRoomEnv(id,rm);if(typeof pruneRooms==='function')pruneRooms(id);}
   else if(typeof pruneRooms==='function')pruneRooms(CONFIG.rooms[cfg.room]?cfg.room:'open');   // landed after we left: free it
   ready();
  });
 }else{
  if(typeof pruneRooms==='function')pruneRooms(null);
  ready();
 }
}
// kit colour for a material: THREE.Color reads the hex as sRGB (colour management on), the colour HUD and CSS show
function kitLin(hex){return new THREE.Color(hex);}
function applyColors(){
 const K=[kitLin(cfg.redColor),kitLin(cfg.blueColor)];
 for(let t=0;t<2;t++){
  teamMat[t].color.copy(K[t]);
  for(const mat of Object.values(playerTeamMats[t]))mat.color.copy(K[t]);
  teamGlow[t].color.copy(K[t]);teamGlow[t].emissive.copy(K[t]);
  netMats[t].color.copy(K[t]);
  if(typeof railLeds!=='undefined'&&railLeds)railLeds.on[t].material.emissive.copy(K[t]);
 }
 for(const c of rodCustomMats){c.mat.color.copy(K[c.team]);if(c.isGlow)c.mat.emissive.copy(K[c.team]);c.mat.needsUpdate=true;}
 document.documentElement.style.setProperty('--c0',cfg.redColor);
 document.documentElement.style.setProperty('--c1',cfg.blueColor);
 applyFinish();drawField();
 renderDirty();   // kit/finish change: nothing MOVED, so shadowDirty never fires for it
}

// surface finish (metalness, roughness, emissive) from Customize, pushed onto every live team material
function applyFinish(){
  const K=[kitLin(cfg.redColor),kitLin(cfg.blueColor)];   // linear, like the colour itself (see kitLin)
  for(let t=0;t<2;t++){
    applyTeamFinish(teamMat[t],t,K[t],false);
    applyTeamFinish(teamGlow[t],t,null,true);
    for(const mat of Object.values(playerTeamMats[t]))applyTeamFinish(mat,t,K[t],false);
  }
  for(const c of rodCustomMats)applyTeamFinish(c.mat,c.team,c.isGlow?null:K[c.team],c.isGlow);
}

// swap the men meshes on built rods for the current figurine
function rebuildRodMen(){
 rods.forEach((r,ri)=>{
  const d=RODDEFS[ri];
  r.men.forEach(m=>r.pivot.remove(m));
  const men=[];
  for(let i=0;i<r.baseZ.length;i++){
   const p=makePlayer(d.team);p.position.z=r.baseZ[i];p.position.y=manY(d.team);
   if(d.team===1)p.rotation.y=Math.PI;r.pivot.add(p);men.push(p);
  }
  r.men=men;
 });
 shadowDirty();   // every caster on the table was just replaced
}

/* Load a freshly-selected figurine and refresh everything already on the table. */
function reloadPlayerModel(onReady){
  playerModel=[null,null];playerTeamMats[0]={};playerTeamMats[1]={};playerHairParts[0]=new Set();playerHairParts[1]=new Set();
  loadPlayerModel(()=>{applyColors();if(rods.length)rebuildRodMen();
   if(typeof ensureExplosionModel==='function'){ensureExplosionModel(activeModel(0).id);ensureExplosionModel(activeModel(1).id);} // pull in the newly-picked figurine's shatter GLB
   if(onReady)onReady();});
}
