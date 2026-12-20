'use strict';
// ================= sweet-spot guide (player aid) =================
// an overlay of the KICK sweet-spot zone (dir-relative x band KICK.sweetSpot.xMin..xMax by the foot's z-centre FOOT_BOX.z x zFrac) where a clean strike earns the power/aim bonus (collideRod); toggled with B / controller ○
// shown for the rod held by the seat that toggled it (one mesh set, so whoever presses B takes it); not the C debug layer
// mirrors the analytic test in physics.js: a flat zone per live man following the slide and kick direction; a pool, not tied to rod objects, so a buildRods rebuild can't leave it stale
let ssOn=false,ssGroup=null,ssBoxes=[],ssW=0,ssCxOff=0,ssZ=0,ssMat=null,ssSeat=null;
function buildSweetGuide(){
 if(ssGroup)return;
 const SW=KICK.sweetSpot;
 ssW=SW.xMax-SW.xMin; ssCxOff=(SW.xMin+SW.xMax)/2; ssZ=FOOT_BOX.z*SW.zFrac*2;
 ssGroup=new THREE.Group();ssGroup.visible=false;scene.add(ssGroup);
 let maxMen=1;for(const r of rods)if(r.baseZ.length>maxMen)maxMen=r.baseZ.length;
 const geo=new THREE.BoxGeometry(ssW,0.06,ssZ),eg=new THREE.EdgesGeometry(geo);
 ssMat=new THREE.MeshBasicMaterial({color:0xffe14d,transparent:true,opacity:.26,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending});
 const em=new THREE.LineBasicMaterial({color:0xfff29a,transparent:true,opacity:.8});
 for(let i=0;i<maxMen;i++){
  const g=new THREE.Group();
  g.add(new THREE.Mesh(geo,ssMat));
  g.add(new THREE.LineSegments(eg,em));
  g.visible=false;ssGroup.add(g);ssBoxes.push(g);
 }
}
// `seat` = who asked: a second player pressing B takes the guide rather than turning the first player's off; pressing again while you hold it turns it off
function toggleSweetGuide(seat){
 buildSweetGuide();
 const s=seat||S.seats[0]||null;
 if(ssOn&&ssSeat&&s&&ssSeat!==s){ssSeat=s;if(typeof toast==='function')toast('SWEET SPOT','P'+(S.seats.indexOf(s)+1),0.8);}
 else{ssOn=!ssOn;ssSeat=ssOn?s:null;if(typeof toast==='function')toast('SWEET SPOT',ssOn?'on':'off',0.8);}
 ssGroup.visible=ssOn;
 if(typeof Au!=='undefined'&&Au.ui)Au.ui();
}
function sweetGuideUpdate(){
 if(!ssGroup)return;
 // seats are rebuilt every match, so a held reference goes stale: self-heal to the primary seat
 if(ssSeat&&S.seats.indexOf(ssSeat)<0)ssSeat=null;
 const ar=(ssOn&&(S.phase==='play'||S.phase==='count'||S.phase==='goal'))?seatRod(ssSeat||S.seats[0]):null;
 if(!ar){for(const g of ssBoxes)g.visible=false;return;}
 ssMat.opacity=.20+.10*(0.5+0.5*Math.sin(S.time*4)); // gentle pulse so it reads as a live target
 const dir=ar.kickDir,cx=ar.x+ssCxOff*dir;
 for(let i=0;i<ssBoxes.length;i++){
  const live=i<ar.baseZ.length&&!(ar.removedUntil[i]&&ar.removedUntil[i]>S.time);
  ssBoxes[i].visible=live;
  if(live)ssBoxes[i].position.set(cx,0.05,ar.baseZ[i]+ar.offset);
 }
}

// ================= kick guide =================
// Cross-section of the boot sweep at ball-centre height. The two teams share the same local profile.
const kgCache=new Map(),kgPt=new THREE.Vector3();
function kgProfile(start,end,y){
 const key=[start,end,y].join(':');
 if(kgCache.has(key))return kgCache.get(key);
 const toe=footToe(FOOT_BOX.z),reach=BALL_R*FOOT_BOX_REACH,half=FOOT_BOX.z+reach;
 const kgFoot={x:0,kickDir:1,angle:0},probe={x:0,y,z:0},dn=[0,0];
 const limit=ARM*FOOT_T+FOOT_BOX_OFF.x+FOOT_BOX.x+FOOT_BOX.y+Math.abs(FOOT_BOX_OFF.y)+reach;
 const mid=clamp(0,start,end),seed=(ROD_H-y)*Math.tan(mid);
 function inside(x,z){
  probe.x=x;probe.z=z;
  const dist=a=>{kgFoot.angle=a;return footBoxD(kgFoot,probe,0,dn,toe);};
  if(dist(start)<=reach||dist(end)<=reach)return true;
  let l=start,h=end;
  for(let j=0;j<12;j++){
   const t=(h-l)/3,d=dist(l+t),e=dist(h-t);
   if(Math.min(d,e)<=reach)return true;
   if(d<e)h-=t;else l+=t;
  }
  return false;
 }
 function edge(z,x){
  let a=seed;
  for(let j=0;j<11;j++){const m=(a+x)/2;if(inside(m,z))a=m;else x=m;}
  return a;
 }
 const rows=[];
 for(let i=0;i<=8;i++){
  const z=half*Math.sin(i*Math.PI/16);
  if(!inside(seed,z))break;
  rows.push({z,l:edge(z,-limit),h:edge(z,limit)});
 }
 if(kgCache.size>=32)kgCache.clear();
 kgCache.set(key,rows);return rows;
}
// Run the chosen button swing against one isolated ball. A glancing pass can touch again on the next substep.
function kgHeading(r,b,i,name){
 const sw=styleCfg(name),dir=r.kickDir,a0=r.angle*dir,dt=1/SIM.hz,end=sw.spin||sw.strike;
 const p=b.m.position.clone(),v=b.v.clone(),ball={m:{position:p},v,t:b.t,spin:b.spin,fz:b.fz};
 const q={x:r.x,team:r.team,role:r.role,kickDir:dir,kickStyle:name,baseZ:[r.baseZ[i]],removedUntil:[0],
  stats:{str:ST(r,'str'),acc:ST(r,'acc'),ctl:ST(r,'ctl')},angle:r.angle,offset:r.pivot.position.z,
  passTo:name==='pinPass'?shotPinPassAim(r):name==='pass'&&shotsOn()?shotPassTarget(r):null};
 shotArm(q,sw);
 if(b.pinR===r){
  const H=r.vzH;if(H)v.z=(H[0]+H[1]+H[2]+H[3])/4;
  pinRelease({pinB:ball},false,sw.carry);
 }
 const rail=F.W/2-BALL_R;
 swing:for(let t=dt;t<end+dt;t+=dt){
  const a=q.angle,o=q.offset,to=(sw.spin?snakeA:swingA)(sw,t,a0)*dir;
  const off=clamp(o+r.slideV*dt,-r.maxOff,r.maxOff);
  q.kickT=t;q.angVel=(to-a)/dt;q.vz=(off-o)/dt;
  const speed=Math.max(v.length(),Math.abs(q.angVel)*ARM+Math.abs(q.vz));
  const n=clamp(Math.ceil(speed*dt/PHY.subTravel),PHY.subMin,PHY.subMax),h=dt/n;
  for(let j=1;j<=n;j++){
   q.angle=lerp(a,to,j/n);q.offset=lerp(o,off,j/n);
   v.y-=GRAV*h;p.addScaledVector(v,h);
   const drag=Math.exp(-(p.y<BALL_R?PHY.floorFric:PHY.airFric)*h);
   v.x*=drag;v.z*=drag;
   if(p.y<BALL_R){p.y=BALL_R;v.y=-v.y*PHY.floorRest;if(v.y<PHY.floorRestCut)v.y=0;}
   if(Math.abs(p.z)>rail){if(p.z*v.z>0)v.z*=-PHY.wallRest;p.z=clamp(p.z,-rail,rail);}
   collideRod(ball,q,ballNearRail(p)?PHY.railPush*h:Infinity,true);
   v.clampLength(0,b.t.maxV);
   if(q.kickHit&&Math.abs(p.z-q.baseZ[0]-q.offset)>FOOT_BOX.z+BALL_R*FOOT_BOX_REACH)break swing;
  }
 }
 return q.kickHit&&v.x*dir>0?Math.atan2(v.z,v.x*dir):null;
}
function hudKickGuide(alpha){
 if(S.freeRoam||S.redit||S.figEd)return;
 const pad=CONFIG.hud.kickGuide.near*BALL_R,half=FOOT_BOX.z+BALL_R*FOOT_BOX_REACH;
 for(const s of S.seats){
  const r=seatRod(s);
  if(!r||r.trnHidden||r.kickT>=0||(ssOn&&r===seatRod(ssSeat||S.seats[0])))continue;
  const pow=shotPowHeld(r),name=r.pinB?(r.pinFwd?'snake':!pow&&shotPinPassOn(r)?'pinPass':'pinShot'):pow?'shoot':'pass';
  const sw=styleCfg(name),start=sw.spin?0:r.angle*r.kickDir;
  if((sw.spin&&!shotSnakeOn())||start>=sw.strikeA||start< -Math.PI/2)continue;
  for(const b of S.balls){
   if(b.scored||b.outWall||(b.pinR&&b.pinR!==r)||(r.pinB&&r.pinB!==b))continue;
   const p=b.m.position,x=(p.x-r.x)*r.kickDir;
   if(p.y>AIC.lowY||Math.abs(x)>ARM+half+pad)continue;
   for(let i=0;i<r.baseZ.length;i++){
    const mz=r.baseZ[i]+r.pivot.position.z,z=Math.abs(p.z-mz);
    if(z>=half+pad||!manLive(r,i))continue;
    const rows=kgProfile(start,sw.strikeA,p.y);
    if(rows.length<2)continue;
    let j=1;while(j<rows.length-1&&rows[j].z<z)j++;
    const a=rows[j-1],c=rows[j],f=clamp((z-a.z)/(c.z-a.z),0,1);
    const gap=Math.max(z-c.z,lerp(a.l,c.l,f)-x,x-lerp(a.h,c.h,f));
    if(gap>=pad)continue;
    // Use the solver at the curved edge too, where a straight segment cuts the contour short.
    const th=z<=half&&gap<.05?kgHeading(r,b,i,name):null;
    kgDraw(r,mz,p,rows,th,alpha*(1-Math.max(0,gap)/pad));
   }
  }
 }
}
function kgDraw(r,mz,p,rows,th,alpha){
 const X=HUD.x,u=HUD.u,dir=r.kickDir,live=th!=null,last=rows.length-1;
 const point=(x,z)=>{
  kgPt.set(x,p.y,z).project(camera);
  return [(1+kgPt.x)*HUD.W/2,(1-kgPt.y)*HUD.H/2];
 };
 const at=(x,z)=>point(r.x+dir*x,mz+z);
 const stroke=(path,w,col)=>{X.lineWidth=w*u;X.strokeStyle=col;X.stroke(path);};
 const rim=(path,w,col)=>{stroke(path,w+2,'rgba(2,15,22,.78)');stroke(path,w,col);};
 const corners=new Path2D(),area=new Path2D(),axis=new Path2D();
 X.save();X.globalAlpha=alpha;X.lineCap='butt';
 for(const side of [1,-1]){
  const from=side===1?'l':'h',to=side===1?'h':'l';
  if(side===1)area.moveTo(...at(rows[0].l,0));
  for(const row of rows)area.lineTo(...at(row[from],side*row.z));
  for(let i=last;i>=0;i--)area.lineTo(...at(rows[i][to],side*rows[i].z));
  for(const key of ['l','h']){
   const end=rows[last];
   corners.moveTo(...at(lerp(end[key],(end.l+end.h)/2,.28),side*end.z));
   for(let i=last;i>=Math.ceil(last*.6);i--)corners.lineTo(...at(rows[i][key],side*rows[i].z));
  }
 }
 area.closePath();
 if(live){X.fillStyle='rgba(81,255,192,.08)';X.fill(area);}
 stroke(area,1,live?'rgba(129,255,209,.47)':'rgba(233,243,250,.22)');
 rim(corners,3,live?'#79ffcd':'#c0cdd3');
 const tip=rows[0].h;
 axis.moveTo(...at(rows[0].l-.3,0));axis.lineTo(...at(rows[0].l+.65,0));
 if(!live||Math.abs(th)>.12){axis.moveTo(...at(tip-.5,0));axis.lineTo(...at(tip+.42,0));}
 rim(axis,2.1,'#fff');
 if(live){
  const len=BALL_R*CONFIG.hud.kickGuide.line;
  const along=d=>point(p.x+dir*Math.cos(th)*d,p.z+Math.sin(th)*d);
  const [x,y]=along(BALL_R*1.12),[ex,ey]=along(BALL_R+len),w=Math.hypot(ex-x,ey-y);
  X.translate(x,y);X.rotate(Math.atan2(ey-y,ex-x));
  const line=new Path2D(),head=new Path2D();
  line.moveTo(0,0);line.lineTo(w-6*u,0);
  X.lineCap='round';X.setLineDash([.5*u,6*u]);rim(line,2.8,'#fff');X.setLineDash([]);
  head.moveTo(w-9*u,-5*u);head.lineTo(w,0);head.lineTo(w-9*u,5*u);
  rim(head,3.2,'#fff');
 }
 X.restore();
}
