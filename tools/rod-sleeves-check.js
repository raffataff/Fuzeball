// node tools/page-run.js tools/rod-sleeves-check.js "checkRodSleeves()"
'use strict';
window.checkRodSleeves=async function(){
 const check=(ok,msg)=>{if(!ok)throw Error(msg);};
 cfg.table='classic';cfg.skins={classic:'wood'};cfg.walkout='off';
 await new Promise(r=>applyTable(r));
 startMatchNow('red');
 if(S.show?.walk)walkSkip();
 const lit=(...expected)=>{
  fxUpdate(1/60);
  for(const r of rods){
   const on=expected.includes(r);
   check(r.sleeves&&r.sleeveHalo,'missing sleeves on rod '+r.idx);
   check((r.sleeves.material.emissiveIntensity>0)===on&&r.sleeveHalo.visible===on,'wrong light on rod '+r.idx+' in '+S.phase);
   if(on){
    const color=new THREE.Color(seatCol(seatOf(r)));
    check(r.sleeves.material.emissive.equals(color),'wrong seat colour on rod '+r.idx);
    check(r.sleeveHalo.material.uniforms.tint.value.equals(color.multiplyScalar(CONFIG.fx.rodSleeves.halo)),'wrong halo on rod '+r.idx);
   }
  }
 };
 lit(rods[3]);
 S.phase='play';
 for(const [i,idx] of [0,1,3,5].entries()){
  for(const event of ['keydown','keyup'])dispatchEvent(new KeyboardEvent(event,{code:'Digit'+(i+1)}));
  lit(rods[idx]);
 }
 S.phase='pause';lit(rods[5]);
 S.photo={hideMarks:true};lit();S.photo=null;
 S.phase='replay';lit();
 S.phase='play';S.seats=[];lit();
 S.seats=[makeSeat(0,['kbd'],'BACK'),makeSeat(0,['mouse'],'FRONT')];seatBindRods();lit(rods[1],rods[3]);
 S.seats.reverse();lit(rods[1],rods[3]);
 S.seats=[soloSeat(0),makeSeat(1,['pad0'])];seatBindRods();lit(rods[3],rods[4]);
 seatStep(S.seats[1],1);lit(rods[3],rods[6]);

 const sets=new Set(),original=rods.map(r=>r.sleeves);
 let minWall=Infinity,minStop=Infinity;
 for(const [table,T] of Object.entries(CONFIG.tables))for(const skin in T.skins){
  const key=rodSetKey(table,skin);
  if(sets.has(key))continue;
  sets.add(key);cfg.skins[table]=skin;
  await new Promise(r=>loadRodSet(key,r));reskinRods(table);
  lit(rods[3],rods[6]);
  for(const r of rods){
   const tag=key+' rod '+r.idx,m=r.sleeves;
   check(rodSets[key][r.men.length]&&r.rodModel,tag+' missing model');
   check(m===original[r.idx]&&m.parent===r.pivot&&m.count===r.men.length+1,tag+' incorrect mounting');
   m.geometry.computeBoundingBox();
   for(const side of [-1,1]){
    const off=side*r.maxOff;
    r.pivot.position.z=off;r.pivot.rotation.z=side*1.2;
    r.rodModel.rotation.y=side>0?0:Math.PI;r.pivot.updateMatrixWorld(true);
    const stops=[];
    r.rodModel.traverse(o=>{if(o.isMesh&&/^Cylinder[LR]/i.test(o.name))stops.push(new THREE.Box3().setFromObject(o,true));});
    check(stops.length===2,tag+' missing stops');
    stops.sort((a,b)=>a.min.z-b.min.z);
    for(let i=0;i<m.count;i++){
     const mat=new THREE.Matrix4();m.getMatrixAt(i,mat);
     const box=m.geometry.boundingBox.clone().applyMatrix4(mat.premultiply(m.matrixWorld));
     const lo=i?off+r.baseZ[i-1]:stops[0].max.z,hi=i<r.men.length?off+r.baseZ[i]:stops[1].min.z;
     check(box.min.z>lo&&box.max.z<hi,tag+' sleeve outside gap '+i);
     minWall=Math.min(minWall,F.W/2-Math.max(Math.abs(box.min.z),Math.abs(box.max.z)));
     minStop=Math.min(minStop,box.min.z-stops[0].max.z,stops[1].min.z-box.max.z);
    }
   }
  }
 }
 check(minWall>0&&minStop>0,'full-travel clearance');
 return {sets:[...sets],sleeves:rods.reduce((n,r)=>n+r.sleeves.count,0),minWall,minStop};
};
