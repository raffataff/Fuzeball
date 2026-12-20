// node tools/page-run.js tools/arena-curve-check.js "reviewArena(true)"
// Render the real loaded skins and exercise pickup/expiry through the game.
'use strict';
window.reviewArena=async function(shots=false){
 cfg.table='arena';cfg.skins={arena:'standard'};cfg.pitch='pub_classic';
 await new Promise(r=>applyTable(r));startMatchNow('ai');
 await new Promise(r=>setTimeout(r,1200));
 const cam=new THREE.PerspectiveCamera(32,1600/1000,.3,1200);
 if(shots){renderer.setPixelRatio(1);renderer.setSize(1600,1000,false);}
 async function shot(name,pos,target){
  if(!shots)return;
  cam.position.set(...pos);cam.lookAt(...target);renderer.render(scene,cam);
  const data=await new Promise(r=>renderer.domElement.toBlob(r,'image/png'));
  await fetch('/__save/arena-curve/'+name+'.png',{method:'POST',body:data});
 }
 const checked={};
 function checkNet(g,i,s){
  const {cloth,arenaNet,wedge,legacyNet}=g.userData;
  if(!arenaNet||cloth!==arenaNet||[...wedge.parts,...legacyNet].some(o=>o.visible)
    ||!cloth.parts.every(o=>o.visible))throw Error('incorrect Arena net selection');
  const cord=cloth.parts[0],base=cord.userData.base,points=cord.geometry.attributes.position;
  for(const [height,speed,z] of [[5,140,0],[1.7,75,4],[7.5,200,-5]]){
   const n={sx:s,mesh:new THREE.Mesh(),v:new THREE.Vector3(s*speed,0,0),poke:0};
   n.mesh.position.set(s*62,height,z*g.scale.z);
   let peak=0;
   for(let tick=0;tick<90;tick++){
    netBallStep(i,n,1/240);
    if(tick%4!==3)continue;
    wedgeNetUpdate(1/60);
    for(let j=0;j<points.count;j++){
     const x=s*points.getX(j),shift=x-s*base[3*j];
     if(!Number.isFinite(x)||x>=F.goalDepth||(!cord.userData.pin[j]&&shift!==0))throw Error('net moved past wall or anchor');
     peak=Math.max(peak,shift);
    }
    if(!Number.isFinite(n.mesh.position.length())||Math.abs(n.mesh.position.x)+BALL_R>F.L/2+F.goalDepth)throw Error('ball escaped');
   }
   if(peak<.1)throw Error('missing impact response at height '+height);
   if(n.hit)wedgeNetRelease(n.hit,0);
   wedgeNetUpdate(3);
   if(!points.array.every((v,j)=>Math.abs(v-base[j])<1e-5))throw Error('cord failed to settle');
  }
 }
 for(const [sk,skin] of Object.entries(CONFIG.tables.arena.skins)){
  cfg.skins.arena=sk;cfg.pitch=skin.pitch||'pub_classic';
  await new Promise(r=>applyTable(r));await new Promise(r=>drawField(r));
  shSirenTick(.01);
  const root=skinGroups.arena[sk].children[0];
  if(!root?.userData.goalRamp||!pitchShown?.visible)throw Error(sk+' missing ramp or pitch');
  const walls=[],rails=[];
  root.traverse(o=>{
   if(!o.isMesh||!o.geometry.attributes._goal_slide)return;
   const box=o.geometry.boundingBox;
   if(box&&box.min.y===box.max.y)rails.push(o);
   if(box&&box.min.y>=ARENA.creaseR&&box.max.y<F.wallH)walls.push(o);
  });
  const ray=new THREE.Raycaster(),from=new THREE.Vector3(),dir=new THREE.Vector3();
  const probe=(x,y,z,dx,dy,dz,expected,meshes)=>{
   ray.set(from.set(x,y,z),dir.set(dx,dy,dz));
   const hit=ray.intersectObjects(meshes,false)[0];
   if(!hit||Math.abs(hit.distance-expected)>.001)throw Error(sk+' ray at '+from.toArray()+' expected '+expected+' got '+hit?.distance);
   checked[sk]=(checked[sk]||0)+1;
  };
  for(const mask of [0,2,1,3,0]){
   S.eff[0].big=mask&2?S.time+5:0;S.eff[1].big=mask&1?S.time+5:0;
   bigGoalUpdate();wedgeNetUpdate(0);scene.updateMatrixWorld(true);
   for(const [i,s] of [-1,1].entries()){
    const width=F.goalHalf*((mask>>i)&1?PHY.bigGoalMult:1);
    const g=goalFrames[i];
    if(g.scale.z*F.goalHalf!==width||g.userData.front.userData.ramp!==root.userData.goalRamp)throw Error('frame mismatch');
    if(mask===1||mask===2)checkNet(g,i,s);
    for(const sign of [-1,1]){
     for(const x of [64,66,68])probe(s*x,7,0,0,0,sign,width,walls);
     for(const z of [0,width*.5,width-1])probe(s*61,7,sign*z,s,0,0,8,walls);
     const [x,h,z]=CONFIG.show.siren.tables.arena,r=CONFIG.show.siren.r*1.3;
     for(let k=0;k<12;k++){
      const angle=k*Math.PI/6;
      probe(s*x+r*Math.cos(angle),h+1,sign*z+r*Math.sin(angle),0,-1,0,1,rails);
     }
    }
   }
   if(mask===2)await shot(sk+'-both-ends',[0,162,95],[0,2,0]);
   if(sk==='standard'&&(mask===0||mask===2)){
    await shot(mask?'Big-Goal':'Normal',[22,65,16],[60,5,0]);
    if(mask===0)await shot('Net-front',[25,19,13],[64,5,0]);
   }
  }
 }
 for(const table of ['classic','circuit','arena']){
  cfg.table=table;
  await new Promise(r=>applyTable(r));
  for(const g of goalFrames){
   const {cloth,wedge,arenaNet,legacyNet}=g.userData;
   const expected=table==='arena'?arenaNet:table==='classic'?wedge:null;
   if(cloth!==expected||arenaNet.parts[0].visible!==(cloth===arenaNet)
    ||wedge.parts[0].visible!==(cloth===wedge)||legacyNet[0].visible!==!cloth)throw Error('net leaked on switch to '+table);
  }
 }
 return checked;
};
