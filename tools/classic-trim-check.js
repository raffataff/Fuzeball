// node tools/page-run.js --size=1440x960 tools/classic-trim-check.js "classicTrimCheck(true)"
'use strict';
window.classicTrimCheck=async function(shots=false){
 const result={},check=(ok,msg)=>{if(!ok)throw Error(msg);};
 cfg.table='classic';cfg.skins={classic:'wood'};cfg.pitch='pub_classic';
 await new Promise(r=>applyTable(r));
 startMatchNow('ai');
 await new Promise(r=>setTimeout(r,1600));
 renderer.setPixelRatio(1);renderer.setSize(1440,960);
 const cam=new THREE.PerspectiveCamera(34,1.5,.3,1200);
 async function shot(name,pos,target){
  if(!shots)return;
  cam.position.set(...pos);cam.lookAt(...target);renderer.render(scene,cam);
  const data=await new Promise(r=>renderer.domElement.toBlob(r,'image/png'));
  await fetch('/__save/classic-check/'+name+'.png',{method:'POST',body:data});
 }
 for(const sk of [...Object.keys(CONFIG.tables.classic.skins),'wood']){
  await new Promise(r=>selectSkin('classic',sk,r));
  const group=skinGroups.classic[sk],wedges=goalFrames.map(g=>g.userData.wedge);
  check(group.getObjectByName('classic_trim_hardware'),sk+' missing trim');
  check(rodHoleMeshes.length===8,sk+' lost stamina lenses');
  check(wedges.every(w=>w.active&&w.parts.every(m=>m.visible)),sk+' missing net components');
  check(railLeds.group.visible&&railLeds.bezels.count===16,sk+' missing selection lights');
  const moving=glbGoalWall.map(list=>list.filter(w=>w.o.userData.skinKey==='classic/'+sk&&/^wall_end_(trim_|engraving_|pro_inner_rail)/.test(w.o.name)));
  check(wedges.every(w=>w.deck.material.userData.goalFloor),sk+' missing cabinet floor finish');
  const expected={wood:4,proLeague:6,premierLeague:0,alienTech:2}[sk]??2;
  check(moving.every(a=>a.length===expected),sk+' wrong moving trim count');
  for(const [left,right] of [[0,0],[0,1],[1,0],[1,1],[0,0]]){
   S.eff[0].big=right?S.time+10:0;S.eff[1].big=left?S.time+10:0;
   bigGoalUpdate(1);wedgeNetUpdate(0);
   scene.updateMatrixWorld(true);
   for(const [gi,w] of wedges.entries()){
    const scale=[left,right][gi]?PHY.bigGoalMult:1,dir=gi?1:-1;
    const deck=new THREE.Box3().setFromObject(w.deck,true);
    check(Math.abs(deck.max.y)<1e-5&&deck.min.y<=-1,sk+' floor height');
    check(Math.abs((gi?deck.min.x:-deck.max.x)-F.L/2)<1e-4,sk+' floor seam');
    check(deck.max.z>F.goalHalf*scale&&deck.min.z< -F.goalHalf*scale,sk+' narrow floor');
    check((gi?deck.max.x:-deck.min.x)>F.L/2+w.D,sk+' short floor');
    for(const end of moving[gi]){
     const box=new THREE.Box3().setFromObject(end.o,true);
     const inner=Math.min(Math.abs(box.min.z),Math.abs(box.max.z));
     check(inner>=F.goalHalf*scale+PHY.postRad-.001&&inner<F.goalHalf*scale+PHY.postRad+.6,sk+' trim over mouth');
    }
    for(const t of [.08,.52,.96])for(const edge of [-.96,0,.96]){
     const ray=new THREE.Raycaster(new THREE.Vector3(dir*(F.L/2+t*w.D),3,edge*w.hw*scale),new THREE.Vector3(0,-1,0));
     const hit=ray.intersectObject(w.deck,false)[0];
     check(hit&&Math.abs(hit.point.y)<1e-5,sk+' hole in floor');
    }
   }
   if(!left&&right&&['proLeague','alienTech'].includes(sk))await shot(sk+'-wide',[37,25,25],[62,3,0]);
   if(sk==='wood'&&!result.wood&&!left){
    await shot(right?'wide':'goal',[37,25,25],[62,3,0]);
    if(!right)await shot('outside',[89,16,27],[62,3,0]);
   }
  }
  if(!result[sk]){
   await shot(sk,[56,80,181],[0,-9,0]);
   if(sk!=='wood')await shot(sk+'-goal',[37,25,25],[62,3,0]);
  }
  result[sk]={floor:wedges[0].deck.material.name,trim:moving.flat().length,lenses:rodHoleMeshes.length};
  console.log('[run] '+sk+' passed');
 }
 S.phase='goal';
 for(const [gi,sx] of [[0,-1],[1,1]]){
  const b=makeBall('classic');b.m.position.set(61.7*sx,2,0);b.v.set(92*sx,0,0);
  netBallStart(gi,b);
  let dent=0;
  for(let i=0;i<90;i++){
   netBallUpdate(1/60);wedgeNetUpdate(1/60);
   check(b.m.position.y>=BALL_R-.0001,'ball below deck');
   for(const hit of goalFrames[gi].userData.wedge.hits)dent=Math.max(dent,Math.abs(hit.a));
   if(i===6&&gi===1)await shot('score',[40,19,18],[64,3,0]);
  }
  check(dent>.1&&Math.abs(b.m.position.y-BALL_R)<.02,'ball failed to hit and settle');
  netBallReset();
 }
 // Arena shares the rope net but hides the side braces. Switching must release Classic finishes.
 cfg.table='arena';cfg.pitch='champions_green';
 await new Promise(r=>applyTable(r));
 for(const g of goalFrames){
  const w=g.userData.wedge;
  check(w.active&&!w.brace.visible&&w.deck.visible&&!w.deck.material.userData.goalFloor,'stale Classic net');
 }
 await shot('arena',[37,25,25],[62,3,0]);
 cfg.table='classic';cfg.pitch='pub_classic';
 await new Promise(r=>applyTable(r));
 for(const g of goalFrames){
  const w=g.userData.wedge;
  check(w.deck.position.y===0&&w.deck.visible&&w.brace.visible&&w.deck.material.userData.goalFloor,'missing Classic deck after Arena');
 }
 return result;
};
