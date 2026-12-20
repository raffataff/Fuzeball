// From project root: node tools/arena-shell.mjs [--install]
// Refit the shipped skins without re-encoding their textures, stands or goals.
// Editable master and staged GLBs live in tools/build/arena-curve.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {prune} from '@gltf-transform/functions';

const dir='assets/tables/arena/', out='tools/build/arena-curve/';
const blender=process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
fs.mkdirSync(out,{recursive:true});
const file=id=>'fuzeball_table_arena_'+id+'.glb';
const run=(cmd,...args)=>execFileSync(cmd,args,{stdio:'inherit'});
run(process.execPath,'tools/ktx2-decode.mjs',dir+file('standard'),out+'standard.glb');
run(blender,'-b','--factory-startup','--python-exit-code','1','-P','tools/arena_shell.py');
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const shell=await io.read(out+'shell.glb');
const node=(doc,name)=>doc.getRoot().listNodes().find(n=>n.getName().startsWith(name));
const skins=['standard','helios','federation'];

// Federation's old smart-projected atlas is tied to the old triangles.
// Rewrap its original club artwork and match the baked enamel and hardware.
function federation(doc,materials){
 const colors=[[36,76,72],[19,51,62],[255,255,255],[180,140,63],[25,33,34],[89,54,30],[209,184,126]];
 const linear=x=>(x/255<=.04045?x/3294.6:((x/255+.055)/1.055)**2.4);
 materials.forEach((m,i)=>{
  m.setBaseColorTexture(null).setMetallicRoughnessTexture(null).setNormalTexture(null)
   .setBaseColorFactor([...colors[i].map(linear),1]).setMetallicFactor([.12,.18,.12,.82,.55,.12,.2][i])
   .setRoughnessFactor([.41,.3,.38,.28,.34,.45,.36][i]);
 });
 const logo=doc.createTexture('Club fascia').setMimeType('image/png')
  .setImage(fs.readFileSync(dir+'federation_finals/fascia_source.png'));
 materials[2].setBaseColorTexture(logo);
}

function wrap(p,slot,skin){
 if(skin==='standard'||slot>2)return;
 const uv=p.getAttribute('TEXCOORD_0'),pos=p.getAttribute('POSITION');
 for(let i=0;i<uv.getCount();i++){
  const [x,y,z]=pos.getElement(i,[]);
  if(slot===2){
   // The long panels meet the two returns at split UV seams.
   const side=uv.getElement(i,[])[1]<.4;
   const t=side?x/96:z/79.3;
   const u=skin==='helios'?(side?.5+.96*t:1+.04*t):(side?1+2*t:.5+t);
   uv.setElement(i,[u,Math.min(.998,(9.85-y)/12.76)]);
  }else if(skin==='helios'){
   uv.setElement(i,[(x+z)/55,1-y/9.96]);
  }
 }
}

for(const skin of skins){
 const doc=await io.read(dir+file(skin)),root=doc.getRoot(),buffer=root.listBuffers()[0];
 const materials=root.listMaterials(),bowl=node(doc,'arena_bowl');
 const finishes=(skin==='helios'?[0,0,1,2,3,4,5]:[0,1,2,3,4,5,6]).map(i=>materials[i]);
 if(skin==='standard'){
  const wood=doc.createTexture('Rail walnut').setMimeType('image/png')
   .setImage(fs.readFileSync(dir+'federation_finals/walnut_basecolor.png'));
  finishes[4].setBaseColorTexture(wood).setBaseColorFactor([1,1,1,1])
   .setMetallicRoughnessTexture(null).setMetallicFactor(.12).setRoughnessFactor(.32);
 }
 if(skin==='federation')federation(doc,finishes);
 for(const child of bowl.listChildren())if(/^rod_(bearing|hole)_arc_/.test(child.getName()))child.dispose();
 for(const name of ['arena_bowl','off_led_ring']){
  const mesh=node(doc,name).getMesh(),old=mesh.listPrimitives();
  const ringMat=old[0].getMaterial();
  for(const p of old)p.dispose();
  for(const [slot,src] of node(shell,name).getMesh().listPrimitives().entries()){
   const copy=a=>doc.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setBuffer(buffer);
   const p=doc.createPrimitive().setMaterial(name==='arena_bowl'?finishes[slot]:ringMat);
   for(const key of src.listSemantics())p.setAttribute(key,copy(src.getAttribute(key)));
   p.setIndices(copy(src.getIndices()));
   if(name==='arena_bowl')wrap(p,slot,skin);
   mesh.addPrimitive(p);
  }
 }
 await doc.transform(prune({keepAttributes:true,keepLeaves:true}));
 const stage=out+skin+'-shell.glb';
 await io.write(stage,doc);
 run(process.execPath,'tools/build_stamina_arc.mjs',stage,out+'new-'+file(skin));
}
if(process.argv.includes('--install')){
 for(const id of skins)fs.copyFileSync(out+'new-'+file(id),dir+file(id));
}
