// node tools/page-run.js --log tools/goal-frame-check.js "goalFrameCheck(true)"
'use strict';
window.goalFrameCheck=async function(shots=false){
 const results={},ray=new THREE.Raycaster(),v=new THREE.Vector3();
 cfg.table='classic';cfg.skins={classic:'wood'};cfg.pitch='pub_classic';
 await new Promise(r=>applyTable(r));startMatchNow('ai');
 await new Promise(r=>setTimeout(r,1500));
 renderer.setPixelRatio(1);renderer.setSize(1080,660,false);
 const cam=new THREE.PerspectiveCamera(32,1080/660,.3,1200);
 async function shot(name,pos,target){
  if(!shots)return;
  cam.position.set(...pos);cam.lookAt(...target);renderer.render(scene,cam);
  const data=await new Promise(r=>renderer.domElement.toBlob(r,'image/png'));
  await fetch('/__save/post-review/'+name+'.png',{method:'POST',body:data});
 }
 for(const [id,t] of Object.entries(CONFIG.tables))for(const [sk,skin] of Object.entries(t.skins)){
  const key=id+'-'+sk,check=(ok,msg)=>{if(!ok)throw Error(key+' '+msg);};
  cfg.table=id;cfg.skins[id]=sk;cfg.pitch=skin.pitch||'pub_classic';
  await new Promise(r=>applyTable(r));await new Promise(r=>drawField(r));
  const group=skinGroups[id][sk],walls=[],headers=[];
  check(group?.visible&&group.children.length,'missing table');
  group.traverseVisible(o=>{
   if(!o.isMesh)return;
   const n=o.name+' '+o.parent.name;
   check(!/goal_(frame_[lr]\d|post|crossbar)/.test(n),'old frame visible '+n);
   if(n.includes('wall_end'))walls.push(o);
   if(n.includes('goal_frame_header'))headers.push(o);
  });
  check(t.collision==='bowl'||walls.length>=4,'missing end walls');
  check(!t.endWall||headers.length>=2,'missing headers');
  let probes=0;
  for(const mask of [0,1,2,3,0]){
   S.eff[0].big=mask&2?S.time+5:0;S.eff[1].big=mask&1?S.time+5:0;
   bigGoalUpdate();wedgeNetUpdate(0);scene.updateMatrixWorld(true);
   for(const [gi,g] of goalFrames.entries()){
    const front=g.userData.front,s=gi?1:-1,w=F.goalHalf*((mask>>gi)&1?PHY.bigGoalMult:1),r=PHY.postRad,x=s*F.L/2;
    check(front.visible&&front.material[0].isMaterial,'missing frame');
    const box=new THREE.Box3().setFromObject(front,true);
    check(Math.abs(box.max.y-F.goalH-r)<1e-4&&Math.abs(box.min.z+w+r)<1e-4&&Math.abs(box.max.z-w-r)<1e-4,'wrong frame size');
    check(t.collision==='bowl'?box.min.y>0&&box.min.y<3.5:box.min.y===0,'bad seat '+box.min.y);
    // Cast into the drawn surface, then place a real ball partly inside the same contact.
    function probe(center,direction){
     const start=center.clone().addScaledVector(direction,4);
     ray.set(start,direction.clone().negate());
     const hit=ray.intersectObject(front,false)[0];
     check(hit&&Math.abs(hit.distance-(4-r))<.002,'missed surface '+center.toArray());
     const b={m:{position:center.clone().addScaledVector(direction,r+BALL_R-.05)},v:new THREE.Vector3()};
     goalFrameCollide(b,1/120);
     check(Math.abs(hit.point.distanceTo(b.m.position)-BALL_R)<.002,'ball misses frame '+center.toArray());
     probes++;
    }
    for(const sz of [-1,1]){
     const center=new THREE.Vector3(x,6,sz*w);
     probe(center,new THREE.Vector3(-s,0,0));probe(center,new THREE.Vector3(0,0,-sz));
     probe(center,new THREE.Vector3(-s,0,-sz).normalize());
    }
    for(const z of [-w/2,0,w/2]){
     const center=new THREE.Vector3(x,F.goalH,z);
     probe(center,new THREE.Vector3(-s,0,0));probe(center,new THREE.Vector3(0,-1,0));
    }
    ray.set(v.set(x-s*4,4,0),new THREE.Vector3(s,0,0));
    check(!ray.intersectObjects([front,...walls,...headers],false).length,'blocked opening');
    for(const o of walls){
     box.setFromObject(o,true);if((box.min.x+box.max.x)*s<0)continue;
     const inner=Math.min(Math.abs(box.min.z),Math.abs(box.max.z));
     check(inner>=w+r-.001,o.name+' cuts into upright '+inner);
    }
    for(const o of headers){
     box.setFromObject(o,true);check(box.min.y>=F.goalH+r-.001,o.name+' cuts into bar');
    }
   }
   if(mask===2&&['wood','silverCircuit','heliosRunners'].includes(sk))await shot(key+'-wide',[26,24,16],[61,4,0]);
  }
  await shot(key,[32,20,14],[61,5,0]);
  if(['wood','silverCircuit','heliosRunners'].includes(sk))await shot(key+'-rear',[89,18,14],[62,5,0]);
  results[key]=probes;console.log('[run] '+key+' passed');
 }
 return results;
};
