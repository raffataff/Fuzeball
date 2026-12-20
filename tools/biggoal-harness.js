// Exercise the real game morph on each available Circuit skin.
// Run from the project root: node tools/biggoal-harness.js
'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert');
global.self=global.window=global;require('../vendor/three.bundle.js');
// Geometry and material wiring are under test; decoding images needs a DOM.
THREE.TextureLoader.prototype.load=function(_url,onLoad){
 const t=new THREE.Texture();queueMicrotask(()=>onLoad(t));return t;
};
const compressedTextureLoader={load:THREE.TextureLoader.prototype.load};
function extract(src,name){
 const start=src.indexOf('function '+name+'(');if(start<0)throw Error('Missing '+name);
 let depth=0;for(let i=src.indexOf('{',start);i<src.length;i++){
  if(src[i]==='{')depth++;if(src[i]==='}'&&--depth===0)return src.slice(start,i+1);
 }
 throw Error('Unbalanced '+name);
}
const models=fs.readFileSync('js/models.js','utf8'),fx=fs.readFileSync('js/fx.js','utf8');
const files=['assets/tables/circuit/fuzeball_table_circuit_worn.glb',
 'assets/tables/circuit/fuzeball_table_circuit_silver.glb',
 'assets/tables/circuit/fuzeball_table_circuit_solar_forge.glb'];
// This optional skin may be present in a workspace without being checked in.
const obsidian='assets/tables/circuit/fuzeball_table_circuit_obsidian.glb';
if(fs.existsSync(obsidian))files.push(obsidian);
const synaptic='assets/tables/circuit/fuzeball_table_circuit_synaptic_relic.glb';
if(fs.existsSync(synaptic))files.push(synaptic);
async function check(file){
 const bytes=fs.readFileSync(file);
 const g=await new Promise((resolve,reject)=>new THREE.GLTFLoader().setKTX2Loader(compressedTextureLoader).parse(
  bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'',resolve,reject));
  g.scene.updateMatrixWorld(true);
  const c={THREE,glbGoalGrow:[[],[]],glbGoalWall:[[],[]],shadowDirty(){},
   onm:o=>(o.name||'').toLowerCase(),console,goalFrames:[new THREE.Group(),new THREE.Group()],
   S:{time:0,eff:[{big:10},{big:10}]},PHY:{postRad:.6,bigGoalMult:1.5,bigGoalBack:.5},
   F:{goalH:10.2,goalHalf:11,goalDepth:9},lerp:(a,b,t)=>a+(b-a)*t};
  vm.createContext(c);vm.runInContext(extract(models,'registerBigGoalMeshes')+'\n'+extract(fx,'bigGoalUpdate'),c);
  for(const goal of c.goalFrames)goal.userData.front={scale:{},userData:{},morphTargetInfluences:[0]};
  c.registerBigGoalMeshes(g.scene,c.F,c.PHY);
  g.scene.updateMatrixWorld(true);
  const walls=c.glbGoalWall.flat();assert(walls.length>0,'end walls registered');
  const halo=g.scene.getObjectByName('goal_frame_silver_halo_inner_l');
  // Older Silver builds included a halo; current Silver omits it. If one
  // is present, verify it follows the frame without requiring it to exist.
  const before=halo&&new THREE.Box3().setFromObject(halo);
  const rim=g.scene.getObjectByName('forge_wall_rim');
  const rimBefore=rim&&rim.matrixWorld.clone();
  c.bigGoalUpdate(1);g.scene.updateMatrixWorld(true);
  if(rim)assert(rim.matrixWorld.equals(rimBefore),'the welded rim spans the widened goals');
  if(halo){const widened=new THREE.Box3().setFromObject(halo);
   assert(Math.abs(widened.max.z/before.max.z-1.5)<1e-5,'halo follows the goal');}
  for(const w of walls){
   assert(Number.isFinite(w.o.scale.z)&&Number.isFinite(w.o.position.z),'finite wall transform');
   const box=new THREE.Box3().setFromObject(w.o),has=v=>Math.min(Math.abs(box.min.z-v),Math.abs(box.max.z-v))<1e-4;
   assert(has(w.outer),'outer wall edge stays fixed');
   assert(has(w.inner+w.offset+w.sgn*5.5),'inner wall edge moves by the goal widening');
  }
  c.S.time=11;c.bigGoalUpdate(1);g.scene.updateMatrixWorld(true);
  for(const w of walls){const box=new THREE.Box3().setFromObject(w.o);assert(Math.abs((w.sgn>0?box.min.z:box.max.z)-w.inner-w.offset)<1e-5,'wall socket restored');}
  if(halo){const restored=new THREE.Box3().setFromObject(halo);
   assert(Math.abs(restored.max.z-before.max.z)<1e-5,'halo restored');}
  console.log('Big-goal harness: '+file+' widened and restored cleanly.');
}
(async()=>{for(const file of files)await check(file);})().catch(e=>{console.error(e);process.exitCode=1;});
