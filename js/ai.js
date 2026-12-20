'use strict';
/* ================= AI ================= */
// --- reaction latency ---
// the AI sees the ball a beat late, from a ring buffer of recent states
const REACT_LEN=Math.max(1,Math.ceil(AIC.reactMax*SIM.hz)+1);
// this rod's own seeded random stream
function aiR(r,a,b){return rngR(rngAi(r.idx),a,b);}
function ensureHist(b){
 let h=b.hist;
 if(!h){h=b.hist=new Array(REACT_LEN);for(let i=0;i<REACT_LEN;i++)h[i]={x:0,y:0,z:0,vx:0,vy:0,vz:0};b.histW=0;}
 return h;
}
// record the ball's state, once per sim step; a rod contact that jolts it is a strike (b.jl*: the state before it, when, whose)
function ballRecord(b){const h=ensureHist(b),p=b.m.position,v=b.v,J=AIC.jolt;
 if(J&&b.histW>0&&b.tchT!=null&&S.time-b.tchT<=1.5/SIM.hz){const q=h[(b.histW-1)%REACT_LEN];
  if(Math.hypot(v.x-q.vx,v.y-q.vy,v.z-q.vz)>J.v){const P=b.jlP||(b.jlP={x:0,y:0,z:0,vx:0,vy:0,vz:0});
   P.x=q.x;P.y=q.y;P.z=q.z;P.vx=q.vx;P.vy=q.vy;P.vz=q.vz;b.jlT=S.time-1/SIM.hz;b.jlTm=b.tchTm;b.jlN=(b.jlN|0)+1;}}
 const s=h[b.histW%REACT_LEN];s.x=p.x;s.y=p.y;s.z=p.z;s.vx=v.x;s.vy=v.y;s.vz=v.z;b.histW++;}
function recordBalls(){for(const b of S.balls)ballRecord(b);}
// refill the history after a teleport so the delayed view snaps to the new spot
function primeBallHist(b){const h=ensureHist(b),p=b.m.position,v=b.v;
 for(let i=0;i<REACT_LEN;i++){const s=h[i];s.x=p.x;s.y=p.y;s.z=p.z;s.vx=v.x;s.vy=v.y;s.vz=v.z;}b.histW=REACT_LEN;b.jlT=null;b.tchT=null;}
// how long this rod takes to see an opponent's strike (CONFIG.ai.jolt)
function joltRT(r){return (DIFFS[teamDiff(r.team)].rt||0)*stReact(r);}
// proxy holding the ball's delayed state; .real is the true ball
// inside joltRT of an opponent's strike the rod still sees the ball carrying on as it was before it
function aiView(r,b,delay){
 const pv=r.pv||(r.pv={m:{position:new THREE.Vector3()},v:new THREE.Vector3(),real:null,scored:false});
 pv.real=b;pv.scored=b.scored;
 const J=AIC.jolt;
 if(J&&byTeam(J.on,r.team)&&b.jlT!=null&&b.jlTm!==r.team&&S.time-b.jlT<joltRT(r)){
  const P=b.jlP,a=S.time-b.jlT,hw=F.W/2-BALL_R;
  pv.m.position.set(clamp(P.x+P.vx*a,-F.L/2,F.L/2),P.y,clamp(P.z+P.vz*a,-hw,hw));pv.v.set(P.vx,P.vy,P.vz);
  return pv;
 }
 const h=b.hist,avail=Math.min(b.histW|0,REACT_LEN);
 if(delay>0&&h&&avail>0){
  const back=clamp(Math.round(delay*SIM.hz),0,avail-1),s=h[(b.histW-1-back)%REACT_LEN];
  pv.m.position.set(s.x,s.y,s.z);pv.v.set(s.vx,s.vy,s.vz);
 }else{pv.m.position.copy(b.m.position);pv.v.copy(b.v);}
 return pv;
}
// --- seeing the other team's rods (CONFIG.ai.rodView) ---
const RODV_LEN=Math.ceil(0.6*SIM.hz)+1;
function rodRecord(){for(const r of rods){let h=r.rvH;if(!h){h=r.rvH=new Float64Array(RODV_LEN*4);r.rvW=0;}const k=(r.rvW%RODV_LEN)*4;h[k]=r.offset;h[k+1]=r.vz||0;h[k+2]=r.target;h[k+3]=r.tgV||0;r.rvW++;}}
// rod r2 as team sees it: {offset, vz, target, tgV}; its own team sees it live (the object is reused per rod)
function rodSeen(r2,team){
 const V=AIC.rodView,s=r2.rvS||(r2.rvS={offset:0,vz:0,target:0,tgV:0});
 if(r2.team===team||!V||!byTeam(V.on,team)||!(r2.rvW>0)){s.offset=r2.offset;s.vz=r2.vz||0;s.target=r2.target;s.tgV=r2.tgV||0;return s;}
 const back=clamp(Math.round((DIFFS[teamDiff(team)].rt||0)*V.k*SIM.hz),0,Math.min(r2.rvW,RODV_LEN)-1),h=r2.rvH,k=((r2.rvW-1-back)%RODV_LEN)*4;
 const o=h[k],a=Math.abs(h[k+1])*back/SIM.hz*V.lead,tg=clamp(h[k+2],-r2.maxOff,r2.maxOff);
 s.offset=o+clamp(tg-o,-a,a);s.vz=h[k+1];s.target=h[k+2];s.tgV=h[k+3];
 return s;
}
function teamRods(t){const a=[];for(const r of rods)if(r.team===t)a.push(r);return a;}
// a man is live unless a cannonball removed him
function manLive(r,i){return!(r.removedUntil[i]&&r.removedUntil[i]>S.time);}
// could a live foot touch this ball? back = raise-sweep depth
function inFootRange(r,b,back){
 back=(back===undefined)?AIC.footRangeBack:back;
 const dir=r.team===0?1:-1,rel=(b.m.position.x-r.x)*dir;
 if(rel>AIC.underFootFront||rel<-back)return false;
 const hz=FOOT_BOX.z+BALL_R+AIC.clearMargin,bz=b.m.position.z;
 for(let i=0;i<r.baseZ.length;i++){if(!manLive(r,i))continue;if(Math.abs(bz-(r.baseZ[i]+r.offset))<hz)return true;}
 return false;
}
// --- foot-box geometry ---
// distance from a ball to man i's foot box at angle a, same transform as collideRod
const _fb={nx:0,ny:0,cwx:0,cwy:0},_fbA=[0,0];
function footBoxDist(r,a,i,px,py,pz,foff){
 const dir=r.kickDir,sa=Math.sin(a),ca=Math.cos(a);
 const offx=FOOT_BOX_OFF.x,offy=FOOT_BOX_OFF.y*dir;
 const fx=r.x+sa*ARM*FOOT_T,fy=ROD_H-ca*ARM*FOOT_T;
 const bcx=fx+offx*sa+offy*ca,bcy=fy-offx*ca+offy*sa,fz=r.baseZ[i]+(foff===undefined?r.offset:foff);
 const dxw=px-bcx,dyw=py-bcy,dzw=pz-fz;
 const lx=dxw*sa-dyw*ca,ly=dxw*ca+dyw*sa,lz=dzw;                       // world → box-local
 const c=footClamp(lx,ly,dir||1,_fbA),clx=c[0],cly=c[1],clz=clamp(lz,-FOOT_BOX.z,FOOT_BOX.z);
 const cdx=lx-clx,cdy=ly-cly,cdz=lz-clz;
 const d=Math.sqrt(cdx*cdx+cdy*cdy+cdz*cdz);
 if(d<1e-4){_fb.nx=dir;_fb.ny=0;}else{_fb.nx=(cdx*sa+cdy*ca)/d;_fb.ny=(-cdx*ca+cdy*sa)/d;}
 _fb.nz=d<1e-4?0:cdz/d;
 _fb.cwx=bcx+clx*sa+cly*ca;_fb.cwy=bcy-clx*ca+cly*sa;
 return d;
}
// --- sweep guard ---
// would rotating from a0 to a1 shove the ball toward our own goal?
function sweepClips(r,b,a0,a1){
 const SW=AIC.sweep;
 if(!SW||!SW.on||a0===a1)return false;
 const n=Math.max(2,SW.samples|0),dir=r.kickDir,reach=BALL_R*FOOT_BOX_REACH+SW.pad;
 const p0=b.m.position,step=SW.sweepT/(n-1);
 const w=(a1>a0)?1:-1;                                 // angular direction of the ease; only its SIGN is used
 for(let s=0;s<n;s++){
  const a=a0+(a1-a0)*(s/(n-1)),t=step*s;
  // move the ball along the arc too
  const px=p0.x+b.v.x*t,py=p0.y+b.v.y*t,pz=p0.z+b.v.z*t;
  for(let i=0;i<r.baseZ.length;i++){
   if(!manLive(r,i))continue;
   if(Math.abs(pz-(r.baseZ[i]+r.offset))>FOOT_BOX.z+reach)continue;    // cheap z reject before the transform
   if(footBoxDist(r,a,i,px,py,pz)>reach)continue;                      // this sample never touches the ball
   if(_fb.nx*dir>=-SW.pushDot)continue;                                // impulse goes upfield / sideways / down — safe
   // boot velocity for a unit rotation; only its sign matters
   if((-(_fb.cwy-ROD_H)*w)*_fb.nx+((_fb.cwx-r.x)*w)*_fb.ny<=0)continue; // boot retreating — no shove
   return true;                                                        // this catch would knock the ball back
  }
 }
 return false;
}
// would turning the leg back from where it is to a1 (rod-local, dir-relative) knock the ball toward our goal? walked in short arcs (sweepClips samples a fixed few)
function legBack(r,b,a1){
 const dir=r.kickDir;
 for(let a=r.angle*dir;a>a1;a-=0.15)if(sweepClips(r,b,a*dir,Math.max(a1,a-0.15)*dir))return true;
 return false;
}
// a swing from a leg posed forward sets off, or drops back, through a ball lying under it (KS: the curve, default swings.shoot): refused past its first target or ai.swingFromA
function kickBack(r,b,KS){
 KS=KS||SWINGS.shoot;const t=Math.min(KS.windup>0?KS.windupA:KS.strikeA,AIC.swingFromA),a=r.angle*r.kickDir,bb=b.real||b;
 if(a<=AIC.catch.recv.fwdMin||a<=t)return false;
 if(legBack(r,bb,t))return true;
 for(let x=a;x>t;x-=0.1)if(footHolds(r,bb,x*r.kickDir))return true;   // a swing that quick knocks back a ball it only clips at the side, too
 return false;
}
// is the ball in reach of a live foot at angle a?
function footHolds(r,b,a){
 const p=b.m.position,reach=BALL_R*FOOT_BOX_REACH;
 for(let i=0;i<r.baseZ.length;i++){
  if(!manLive(r,i))continue;
  if(Math.abs(p.z-(r.baseZ[i]+r.offset))>FOOT_BOX.z+reach)continue;
  if(footBoxDist(r,a,i,p.x,p.y,p.z)<=reach)return true;
 }
 return false;
}
// --- strike gate ---
// predicts whether a boot is on the ball while an aimed swing's power window is open (reach, face, centre); the curve is rods.js swingA
// scratch result, no allocation on the kick path
const _sp={ok:false,d:1e9,face:0,dz:0,t:0,man:-1};
function strikeProbe(r,b,name){
 const SG=AIC.strikeGate,KS=styleCfg(name);
 const reach=BALL_R*FOOT_BOX_REACH,zReach=FOOT_BOX.z+reach;
 const n=Math.max(2,SG.samples|0),dir=r.kickDir;
 // skip the windup, the boot moves away from the ball there
 const t0=Math.max(KS.windup,KS.powFrom-SG.lead),t1=Math.max(t0,Math.min(KS.drop,KS.powTo+SG.lag));
 const a0=r.angle/(dir||1);                          // the swing starts from where the rod IS — kickRod's kickA0
 const p=b.m.position,v=b.v,room=r.target-r.offset;
 // exact integral of the exponential friction
 const fr=(p.y<=BALL_R+SG.groundY)?PHY.floorFric:PHY.airFric;
 _sp.ok=false;_sp.d=1e9;_sp.face=0;_sp.dz=0;_sp.t=0;_sp.man=-1;
 for(let s=0;s<n;s++){
  const t=t0+(t1-t0)*(n>1?s/(n-1):0);
  const k=fr>1e-6?(1-Math.exp(-fr*t))/fr:t;
  const px=p.x+v.x*k, pz=p.z+v.z*k;
  const py=Math.max(BALL_R,p.y+v.y*t-0.5*GRAV*t*t);  // ballistic in y, floored — a rolling ball can't sink
  const a=(swingA(KS,t,a0)??0)*dir;                 // rod-local → world, exactly as updateRods writes it
  // lead the slide by the rod's velocity, clamped to the room left to r.target
  const lead=SG.slideLead?clamp(r.slideV*t,Math.min(0,room),Math.max(0,room)):0;
  const foff=r.offset+lead;
  for(let i=0;i<r.baseZ.length;i++){
   if(!manLive(r,i))continue;
   const dz=pz-(r.baseZ[i]+foff);
   if(Math.abs(dz)>zReach+1)continue;                // cheap z reject before the transform
   const d=footBoxDist(r,a,i,px,py,pz,foff);
   const face=_fb.nx*dir;
   const ok=d<=reach+SG.pad && face>=SG.faceDot && Math.abs(dz)<=zReach*SG.zFrac;
   // keep a valid contact, else the closest sample
   if((ok&&!_sp.ok)||(ok===_sp.ok&&d<_sp.d)){_sp.ok=ok;_sp.d=d;_sp.face=face;_sp.dz=dz;_sp.t=t;_sp.man=i;}
  }
 }
 return _sp;
}
// the gate; probes the real ball since reach is physics, not perception
function strikeOn(r,bv,name){
 const SG=AIC.strikeGate;
 if(!SG||!SG.on)return true;
 const b=(SG.useReal&&bv&&bv.real)?bv.real:bv;
 if(!b||b.scored)return false;
 if(b.v.length()>SG.maxBallSpeed){                    // too quick to be PLACED by a soft, aimed swing
  if(dbgLogRod===r)dbgRod(r,'GATE:'+(style||'pass').toUpperCase(),'refused — ball at '+b.v.length().toFixed(0)+'u/s > maxBallSpeed '+SG.maxBallSpeed);
  return false;
 }
 const c=strikeProbe(r,b,name);
 if(!c.ok&&dbgLogRod===r)dbgRod(r,'GATE:'+(style||'pass').toUpperCase(),
  'refused — d='+c.d.toFixed(2)+'/'+(BALL_R*FOOT_BOX_REACH+SG.pad).toFixed(2)
  +' face='+c.face.toFixed(2)+'/'+SG.faceDot+' dz='+c.dz.toFixed(2)
  +'/'+((FOOT_BOX.z+BALL_R*FOOT_BOX_REACH)*SG.zFrac).toFixed(2)+' at t='+c.t.toFixed(3)+' man='+c.man);
 return c.ok;
}
// --- back guard (CONFIG.ai.backGuard) ---
// last word on an AI rod's back-lift and slide; BGS tallies feed tools/backswing-soak.js
const BGS={lift:0,slide:0,lane:0,retEnter:0,retPin:0,retShot:0,retDrop:0,retEnd:0,retLoose:0};   // ret*: the retrieve action's own tallies
// walk the back-swing to aT at offset off against every ball, now and at arrival; null = clear, else the last safe angle
function backHit(r,aT,off,rate){
 const G=AIC.backGuard,a0=r.angle,dir=r.kickDir,k=rate||KICK.raiseLerp;
 const reach=BALL_R*FOOT_BOX_REACH+G.pad,zr=FOOT_BOX.z+reach,ms2=G.maxSpeed*G.maxSpeed;
 const n=clamp(Math.ceil(Math.abs(aT-a0)/G.arcStep),2,G.maxSamples),fMax=G.easeTo;   // the ease never quite arrives: stop at fMax of the way
 let hit=n+1;                                          // first sample index that touches a ball; n+1 = none
 for(const b of S.balls){
  if(b.scored)continue;
  const p=b.m.position,v=b.v;
  if(p.y>G.maxY||v.x*v.x+v.y*v.y+v.z*v.z>ms2)continue;
  let near=false;                                      // cheap reject: no man within reach of this ball's z lane at all
  for(let i=0;i<r.baseZ.length&&!near;i++)if(manLive(r,i)&&Math.abs(p.z-(r.baseZ[i]+off))<=zr+Math.abs(v.z)*G.sweepT)near=true;
  if(!near)continue;
  for(let s=0;s<hit;s++){
   const f=fMax*s/n,a=a0+(aT-a0)*f,t=-Math.log(1-f)/k;
   const px=p.x+v.x*t,py=Math.max(BALL_R,p.y+v.y*t),pz=p.z+v.z*t;
   let touch=false;
   for(let i=0;i<r.baseZ.length&&!touch;i++){
    if(!manLive(r,i))continue;
    const fz=r.baseZ[i]+off;
    let d=1e9;
    if(Math.abs(pz-fz)<=zr){d=footBoxDist(r,a,i,px,py,pz,off);if(d<=reach&&(d<G.deepD||_fb.nx*dir<G.backDot))touch=true;}
    if(!touch&&t>0&&Math.abs(p.z-fz)<=zr){d=footBoxDist(r,a,i,p.x,p.y,p.z,off);if(d<=reach&&(d<G.deepD||_fb.nx*dir<G.backDot))touch=true;}   // …and where it is now
   }
   if(touch){hit=s;break;}
  }
 }
 if(hit>n)return null;
 return hit===0?a0:a0+(aT-a0)*(fMax*(hit-1)/n);
}
// ease rate of the safe-raise lift: the keeper's own, the others' shared one
function srLerp(r){const SR=AIC.safeRaise;return r.role==='GK'&&SR.gkLerp?SR.gkLerp:SR.lerp;}
// a keeper never lifts out of the way of a ball in front of it that is going in
function srGoingIn(r,b){
 const G=AIC.safeRaise.gkIn,dir=r.team===0?1:-1,p=b.m.position,v=-b.v.x*dir;
 if(!G.on||r.role!=='GK'||(p.x-r.x)*dir<=G.rel||v<=G.v)return false;
 return Math.abs(p.z+b.v.z*Math.abs(p.x-(dir>0?-F.L/2:F.L/2))/v)<F.goalHalf+BALL_R;
}
// angle updateRods may ease toward instead of aT; stamps r.lhT when it holds a lift
function backLimit(r,aT,rate,own){
 const G=AIC.backGuard;
 if(!G||!G.on||!G.lift||r.kickT>=0||(seatOf(r)&&!own)||(aT-r.angle)*r.kickDir>=0)return aT;   // own: a human's leg coming back from the forward pin (r.fwdOut) is held clear too
 const h=backHit(r,aT,r.offset,rate);
 if(h===null)return aT;
 BGS.lift++;r.lhT=G.holdT;r.bgT=S.time;
 return h;
}
// would sliding o0 to o1 shove a ball behind the boot? (contact, or the lane while lifted)
function slideBlocked(r,o0,o1){
 const G=AIC.backGuard;
 if(!G||!G.on||!G.slide||o1===o0||r.kickT>=0||r.pinB||r.act==='catch'||r.act==='wall'||(r.act==='retrieve'&&r.retPh==='pin')||(r.force&&r.role!=='GK')||seatOf(r))return false;
 const dir=r.kickDir,reach=BALL_R*FOOT_BOX_REACH+G.pad,zr=FOOT_BOX.z+reach;
 for(const b of S.balls){
  if(b.scored)continue;
  const p=b.m.position;
  if(p.y>G.maxY||(p.x-r.x)*dir>G.behindRel)continue;
  for(let i=0;i<r.baseZ.length;i++){
   if(!manLive(r,i))continue;
   if(Math.abs(p.z-(r.baseZ[i]+o1))>zr)continue;
   const d1=footBoxDist(r,r.angle,i,p.x,p.y,p.z,o1);
   if(d1>reach||(d1>=G.deepD&&_fb.nx*dir>=G.backDot))continue;
   if(d1<footBoxDist(r,r.angle,i,p.x,p.y,p.z,o0)-1e-4){BGS.slide++;r.bgT=S.time;return true;}
  }
 }
 if(G.lane&&(r.raise||r.act==='safeRaise'||r.angle*dir<-0.05)){
  const aT=KICK.raiseA*dir;
  if(backHit(r,aT,o1)!==null&&backHit(r,aT,o0)===null){BGS.lane++;r.bgT=S.time;return true;}
 }
 return false;
}
// --- wall pop (CONFIG.ai.wallPop) ---
// a still ball on the side wall beside an end man's foot: off (step clear, let it drop, tilt the foot past it), in (slide back into it: physics.js wallPinch pops it along the wall), out (stand still while it rolls clear: a slide pressing on pinches it again)
function wallPopEnd(r,cd){
 r.act=null;r.wpPh=null;r.pinPose=false;r.pinA=null;r.wpUntil=S.time+(cd||0);r.aiMan=-1;
}
// the man whose foot face meets a wall ball no foot can get over, in the strip no pin holds; -1 if none
function wallPopMan(r,b){
 const W=AIC.wallPop,p=b.m.position,rel=(p.x-r.x)*r.kickDir;
 if(ARENA_ON||!KICK.wallPinch.on||b.pinR||Math.hypot(b.v.x,b.v.z)>=W.maxV||Math.abs(p.z)<F.W/2-BALL_R-W.tol||p.y>=WALL_H||rel<W.relMin||rel>W.relMax)return -1;
 let bi=-1,be=1e9;
 for(let i=0;i<r.baseZ.length;i++){
  if(!manLive(r,i))continue;
  const e=Math.abs(p.z-(r.baseZ[i]+clamp(p.z-r.baseZ[i],-r.maxOff,r.maxOff)));
  if(e<be){be=e;bi=i;}
 }
 return be>FOOT_BOX.z&&be<FOOT_BOX.z+BALL_R+W.tol?bi:-1;
}
// which way it pops: back (behind split or past fwdMax), else forward
function wallPopBack(rel){ const W=AIC.wallPop;return rel<W.split||rel>=W.fwdMax; }
// the leg angle that puts the foot's centre lead past the ball, away from the pop
function wallPopAngle(r,rel){
 const W=AIC.wallPop,A=ARM*FOOT_T+FOOT_BOX_OFF.x,B=FOOT_BOX_OFF.y,t=wallPopBack(rel)?rel+W.lead:rel-W.lead;
 return clamp(Math.asin(clamp(t/Math.hypot(A,B),-1,1))-Math.atan2(B,A),-W.maxA,W.maxA)*r.kickDir;
}
function wallPopStep(r,best){
 const W=AIC.wallPop,b=best.real||best,p=b.m.position,dt=1/SIM.hz,s=Math.sign(p.z)||1,rel=(p.x-r.x)*r.kickDir,i=r.wpMan;
 r.actT+=dt;r.raise=false;r.behindFlag=false;r.aiMan=-1;
 if(r.wpPh==='out'){r.target=r.offset;if(rel<W.relMin||rel>W.relMax||b.v.length()<0.3||r.actT>W.abortT)wallPopEnd(r,0);return;}   // then the rail pin or retrieve takes it
 if(r.wpPh==='in'&&b.tchT>r.wpT0&&b.tchTm===r.team&&Math.abs(b.v.x)>0.5){r.wpPh='out';r.target=r.offset;return;}
 if(!manLive(r,i)||r.actT>W.abortT||b.pinR||Math.abs(p.z)<F.W/2-BALL_R-W.tol-1||p.y>=WALL_H||rel<W.relMin-1||rel>W.relMax+1||(r.wpPh!=='in'&&Math.hypot(b.v.x,b.v.z)>W.bailV)){wallPopEnd(r,W.cd);return;}
 if(r.wpPh==='off'){
  r.target=clamp(p.z-s*(FOOT_BOX.z+BALL_R+W.gap)-r.baseZ[i],-r.maxOff,r.maxOff);
  const clear=Math.abs(p.z-(r.baseZ[i]+r.offset))>FOOT_BOX.z+BALL_R;   // z-clear: the leg turns without touching it
  if(clear){r.pinPose=true;r.pinOn=false;r.pinA=wallPopAngle(r,rel);}
  const set=clear&&Math.abs(r.target-r.offset)<0.05&&Math.abs(r.slideV)<1&&Math.abs(r.angle-r.pinA)<0.05&&p.y<BALL_R+0.2&&b.v.length()<W.maxV;
  r.wpT=set?r.wpT+dt:0;
  if(r.wpT>=W.dropT){r.wpPh='in';r.wpT=0;r.wpT0=S.time;}
  return;
 }
 const P=KICK.wallPinch,go=clamp(Math.abs(W.land[wallPopBack(rel)?0:1]-rel)/(W.roll*P.k),P.minV+0.5,W.inV);   // the slide whose pop rolls to its landing spot
 const v=Math.min(go,Math.abs(r.slideV)+AIC.slide.cmdTol*0.9);   // ramped inside cmdTol, so aiSlide drives it as a speed (a jump from rest it doubles)
 r.target=r.offset+s*v*dt;                          // the pinch reads the slide it stops
 r.wpT+=dt;
 if(r.wpT>W.inT)wallPopEnd(r,W.cd);
}
// --- retrieve action (CONFIG.ai.retrieve) ---
// slow ball behind the heel: side, lift, over, pin; a failed pin swings the shot from the lift on an open lane (the drop) or steps clear
function retrieveEnd(r,cd){
 BGS.retEnd++;
 if(r.pinB)pinRelease(r);
 r.pinOn=false;r.pinPose=false;r.pinA=null;r.pinFwd=false;
 r.act=null;r.retPh=null;r.retMan=-1;r.retDir=0;r.retZ=null;r.retCd=cd||0;r.retFl=false;
 r.aiMan=-1;                                           // free the man-index hysteresis for the ordinary re-pick
}
// man nearest the ball's z and the offset that reaches it; null if none can
function retrieveMan(r,bz,reach=AIC.retrieve.reach){
 let bi=-1,bo=0,be=1e9;
 for(let i=0;i<r.baseZ.length;i++){
  if(!manLive(r,i))continue;
  const o=clamp(bz-r.baseZ[i],-r.maxOff,r.maxOff),e=Math.abs(bz-(r.baseZ[i]+o));
  if(e<be){be=e;bi=i;bo=o;}
 }
 return(bi<0||be>reach)?null:{i:bi,o:bo};
}
function retrievePhase(r,ph){
 if(ph==='drop')BGS.retDrop++;
 r.retPh=ph;r.retT=0;
 if(dbgLogRod===r)dbgRod(r,'RETRIEVE','-> '+ph);
}
// one frame of a live retrieve
function retrieveStep(r,best,D){
 const RT=AIC.retrieve,P=SHOT.pin,dir=r.kickDir,dt=1/SIM.hz,ball=best.real||best;
 const live=r.retPh==='over'||r.retPh==='pin'||r.retPh==='drop'||r.retPh==='clear'||S.time<(r.retKnow||0);
 const p=(live?ball:best).m.position,bz=p.z,rel=(p.x-r.x)*dir;
 r.raise=false;r.behindFlag=false;r.aiMan=-1;
 r.retT+=dt;
 const cz=FOOT_BOX.z+BALL_R+AIC.clearMargin+RT.sideMargin;
 if(r.retPh==='clear'){
  if(r.pinB)pinRelease(r);
  r.pinOn=false;r.pinPose=false;r.pinA=null;
  r.raise=true;
  r.target=clearOffset(r,bz,cz,0)??r.offset;
  if(!inLaneZ(r,bz,cz-RT.sideMargin))retrieveEnd(r,RT.cd);
  return;
 }
 const mn=retrieveMan(r,bz);
 if(!mn){retrieveEnd(r,RT.cd);return;}                  // slid out of reach (the ball rolled to a wall)
 if(r.retPh==='side'){
  if(inLaneZ(r,bz,cz)){
   if(!r.retDir){
    // committed once, away from the man on the ball (the near side crosses the lane)
    const nm=nearestMan(r,bz),away=(nm>=0&&r.baseZ[nm]+r.offset-bz<0)?-1:1;
    if(clearOffset(r,bz,cz,away)!=null)r.retDir=away;
    else{r.retDir=-away;if(rel>=RT.crossRel)r.retFl=true;}   // past the slide stop: the other way, a ball a passing boot reaches crossed with the leg up and forward
   }
   if(r.retFl){r.pinOn=true;r.pinPose=true;r.pinA=AIC.catch.recv.lift.angle*dir;}   // a re-seat or a crossing: the leg up and forward while the man steps clear, so either way is free
   const o=clearNear(r,bz,cz,r.retDir);
   if(o==null){retrieveEnd(r,RT.cd);return;}           // nowhere to stand clear of it
   r.retZ=o;r.target=o;
   if(r.retT>RT.liftT){retrieveEnd(r,RT.cd);}
   return;
  }
  if(r.retZ==null)r.retZ=r.offset;
  r.retFl=false;r.pinOn=false;r.pinPose=false;r.pinA=null;
  retrievePhase(r,'lift');
 }
 if(r.retPh==='lift'){
  // ball rolled back into the lane before the boot was up: start over
  if(r.angle*dir>-0.3&&inLaneZ(r,bz,cz-RT.sideMargin)){retrievePhase(r,'side');r.retDir=0;return;}
  r.raise=true;r.target=handOn(r,'arc')?arcTo(r,bz,cz,mn.o):(r.retZ!=null)?r.retZ:r.offset;
  if(backHit(r,KICK.raiseA*dir,mn.o)===null)retrievePhase(r,'over');   // the boot is over the ball at the spot we want to stand
  else if(r.retT>RT.liftT){retrieveEnd(r,RT.cd);return;}
  else return;
 }
 if(r.retPh==='over'){
  r.raise=true;r.target=mn.o;
  const early=arcDrop(r,mn.o,RT.alignZ);
  if(early||(Math.abs(mn.o-r.offset)<=RT.alignZ&&Math.abs(r.slideV)<=RT.slideV)){
   const dz=bz-r.baseZ[mn.i]-(early?r.hd.p1:r.offset);   // early: judged where the slide lands
   const pin=RT.pin&&P.on&&p.y<=BALL_R+P.yTol&&rel>=P.back&&rel<=P.front
             &&Math.abs(dz)<=pinSideReach(p)&&footAngle(rel,false,dz,p.y)!=null;
   r.retMan=mn.i;r.retHold=0;
   if(!pin&&retrieveLoose(r,best))return;              // no pin reaches it: the tap or the tic-tac before the drop's shot
   retrievePhase(r,pin?'pin':'drop');
  }else if(r.retT>RT.overT){retrievePhase(r,'clear');return;}
  else return;
 }
 if(r.retPh==='pin'){
  r.raise=false;r.pinOn=true;r.pinPose=true;r.pinA=r.angle;
  if(!r.pinB){
   r.retMan=mn.i;r.target=mn.o;
   const dz=bz-r.baseZ[mn.i]-r.offset;
   const pose=footAngle(rel,false,dz,p.y);
   // Keep the current pose armed while the sole approaches the ball.
   if(pose!=null&&Math.abs(dz)<=pinSideReach(p)&&Math.abs(r.slideV)<=RT.slideV*(handOn(r,'arc')?AIC.hand.arc.slideV:1))
    r.pinA+=clamp(pose*dir-r.angle,-RT.pinLead,RT.pinLead);
   if(r.retT>RT.pinT)retrievePhase(r,'drop');
   return;
  }
  r.retMan=r.pinB.pinMan;
  if(AIC.catch.on&&AIC.catch.roles.includes(r.role)){retrieveHold(r);return;}   // caught: held by the catch like every pinned ball
  if(!r.retHold)BGS.retPin++;
  r.retHold+=dt;
  // the keeper plays it where it sits: the pin pass to a mate ahead when it has one (as its plain kick, ai.pass.gk), else the pin shot
  let v=0;
  r.target=r.offset;r.pcWhy='keeper';
  if(r.retHold>=RT.settleT&&r.cd<=0){
   const pk=AIC.pass.on&&AIC.pass.roles.includes('GK')?pinPassPlan(r,ball,true):null;
   if(pk){r.catPk=pk;r.catSv=pk.slide||0;r.catHold=SWINGS.pinPass.slideT;r.pcWhy='keeper-pass';v=2;}else v=1;
  }
  if(v){
   const f=pinFire(r,best,D,v);                         // the pin shot: releases the pin, pulls back, strikes through
   if(f>0){BGS.retShot++;retrieveEnd(r,RT.cd);}
   else if(f<0){
    r.target=r.offset;
    if(!laneShut(r,ball))retrievePhase(r,'drop');
   }
  }
  return;
 }
 if(r.retPh==='drop'){
  if(laneShut(r,ball)){
   r.raise=true;r.target=r.offset;
   retrievePhase(r,r.pinB?'pin':'clear');
   return;
  }
  if(r.pinB)pinRelease(r);
  r.pinOn=false;r.pinPose=false;r.pinA=null;
  r.raise=true;r.target=mn.o;                           // the lift holds over the ball until the swing: a leg lowered through it would kick it with no swing
  const shot=r.cd<=0?kickShotPlan(r,ball):null;
  if(!shot||shot.ev.best.clr<laneMin(r)){if(r.retT>RT.dropT)retrievePhase(r,'clear');return;}
  retrieveEnd(r,RT.cd);BGS.retShot++;
  plannedKick(r,'shoot',null,shot.launch,shot.ev);
  r.cd=D.cd*stCd(r)*aiR(r,AIC.cdSlow[0],AIC.cdSlow[1]);
 }
}
// nearest slide offset where no live foot is within cz of bz; prefer (-1/0/+1) limits the side
function clearOffset(r,bz,cz,prefer){
 let best=null,bd=1e9;
 const cand=[r.maxOff,-r.maxOff];
 for(let i=0;i<r.baseZ.length;i++){if(!manLive(r,i))continue;cand.push(bz-r.baseZ[i]+cz,bz-r.baseZ[i]-cz);}
 for(const o of cand){
  if(o<-r.maxOff||o>r.maxOff)continue;
  if(prefer&&(o-r.offset)*prefer<=0)continue;                 // wrong side of the ball
  let ok=true;
  for(let j=0;j<r.baseZ.length;j++){if(!manLive(r,j))continue;if(Math.abs(bz-(r.baseZ[j]+o))<cz-.01){ok=false;break;}}
  if(ok){const d=Math.abs(o-r.offset);if(d<bd){bd=d;best=o;}}
 }
 return best;
}
// clearOffset toward prefer, else the nearest clear either side
function clearNear(r,bz,cz,prefer){return clearOffset(r,bz,cz,prefer)??(prefer?clearOffset(r,bz,cz,0):null);}
// the live man nearest bz, -1 = none
function nearestMan(r,bz){
 let m=-1,d=1e9;
 for(let i=0;i<r.baseZ.length;i++){if(!manLive(r,i))continue;const e=Math.abs(bz-(r.baseZ[i]+r.offset));if(e<d){d=e;m=i;}}
 return m;
}
// z of the live foot nearest bz (where the ball is actually held)
function nearestFootZ(r,bz){const m=nearestMan(r,bz);return m<0?null:r.baseZ[m]+r.offset;}
// is any live foot within cz of lane z lz?
function inLaneZ(r,lz,cz){
 for(let i=0;i<r.baseZ.length;i++){if(!manLive(r,i))continue;if(Math.abs(lz-(r.baseZ[i]+r.offset))<cz)return true;}
 return false;
}
// --- hand arc (CONFIG.ai.hand.arc): the slide and the leg overlap in a pin approach ---
// the furthest offset from here toward o1 that keeps every live foot cz off lane bz (here, if one is already that near and heading in)
function laneStop(r,bz,cz,o1){
 const o0=r.offset,s=Math.sign(o1-o0);let stop=o1;
 if(!s)return o0;
 for(let i=0;i<r.baseZ.length;i++){if(!manLive(r,i))continue;
  const c=bz-r.baseZ[i],e=c-s*cz;
  if(Math.abs(c-o0)<cz){if((c-o0)*s>0)return o0;continue;}
  if((e-o0)*s>=0&&(stop-e)*s>0)stop=e;
 }
 return stop;
}
// the slide toward a pin's spot while the leg is not up yet: held outside the ball's lane, or where it stands with the arc off
function arcTo(r,bz,cz,o1){return handOn(r,'arc')?laneStop(r,bz,cz+AIC.hand.arc.lane,o1):r.offset;}
// the leg may start down onto a ball before the man is over it: his slide lands on spot o (within tol) inside arc.lead
function arcDrop(r,o,tol){
 const A=AIC.hand.arc,h=r.hd;
 return !!h&&handOn(r,'arc')&&h.t<h.T&&h.T-h.t<=handBy(A.lead,r)&&Math.abs(r.offset-o)<=A.dropZ&&Math.abs(h.p1-o)<=tol;
}
// the teammate behind us about to play ball b forward through us, or null (defences only, behind us and in reach, inside the mate's slide range)
function laneMate(r,b){
 const CL=AIC.clearLane,dir=r.team===0?1:-1,bx=b.m.position.x;
 if(CL.roles&&CL.roles.indexOf(r.role)<0)return null;
 let m=null,md=1e9;
 for(const o of rods){
  if(o===r||o.team!==r.team)continue;
  if((r.x-o.x)*dir<CL.mateBack)continue;                 // must sit behind us, not level or ahead
  if((bx-o.x)*dir<-AIC.footRangeBack)continue;           // ball must be on OUR side of it (within its own back-reach)
  const d=Math.abs(bx-o.x);
  if(d>CL.mateReach)continue;
  if(d<md){md=d;m=o;}
 }
 if(!m)return null;
 for(const o of rods){if(o.team===r.team)continue;if(Math.abs(bx-o.x)<md)return null;}   // an opponent is closer — not ours to clear for
 const bz=b.m.position.z;                                 // …and the mate can actually slide onto it
 if(bz<m.baseZ[0]-m.maxOff-CL.zPad||bz>m.baseZ[m.baseZ.length-1]+m.maxOff+CL.zPad)return null;
 return m;
}
// pick the evade slide direction once and commit it (r.evadeDir) so it can't dither
// real z-drift: step opposite it; otherwise take the minimum-travel escape (clearOffset, prefer 0)
function evadeDir(r,b,cz,vzGate){
 if(r.evadeDir)return r.evadeDir;
 const bz=b.m.position.z;
 let d=0;
 if(Math.abs(b.v.z)>vzGate)d=b.v.z>0?-1:1;
 else{
  const o=clearOffset(r,bz,cz,0);
  if(o!=null&&Math.abs(o-r.offset)>1e-4)d=o>r.offset?1:-1;
  else{const fz=nearestFootZ(r,bz);d=(fz!==null&&bz>fz)?-1:1;}
 }
 return r.evadeDir=d||1;
}
// the live threat: the ball nearest this team's own goal
function focusBall(t){
 const gx=t===0?-F.L/2:F.L/2;let fb=null,bd=1e9;
 for(const b of S.balls){if(b.scored)continue;const d=Math.abs(b.m.position.x-gx);if(d<bd){bd=d;fb=b;}}
 return fb;
}
// only AIC.hands rods per team move; the rest hold their lane
// the active pair is nearest the threat in x, on a commit timer; human-held rods are always forced in
function pickActiveRods(dt){
  for(let t=0;t<2;t++){
   S.pairCd[t]-=dt;
   const tr=teamRods(t);
   const forced=[];
   for(let i=0;i<S.seats.length;i++){
    const s=S.seats[i];if(s.team!==t)continue;
    const hr=seatRod(s);if(hr&&tr.indexOf(hr)>=0&&forced.indexOf(hr)<0)forced.push(hr);
   }
   const n=Math.min(Math.max(AIC.hands,forced.length),tr.length);
   const cur=S.active[t]||[];
   const valid=cur.length===n&&cur.every(r=>tr.indexOf(r)>=0)&&forced.every(r=>cur.indexOf(r)>=0);
   if(S.pairCd[t]>0&&valid)continue;
   const fb=focusBall(t),bx=fb?fb.m.position.x:(t===0?F.L/2:-F.L/2);
   const dir=t===0?1:-1;
   const ranked=tr.slice().sort((a,b)=>{
    const behindA=Math.max(0,(a.x-bx)*dir);
    const behindB=Math.max(0,(b.x-bx)*dir);
    const penaltyA=behindA>10?behindA*10:0;
    const penaltyB=behindB>10?behindB*10:0;
    return (Math.abs(a.x-bx)+penaltyA)-(Math.abs(b.x-bx)+penaltyB);
   });
   const pick=forced.slice();
   for(const r of ranked){if(pick.length>=n)break;if(pick.indexOf(r)<0)pick.push(r);}
   S.active[t]=pick;S.pairCd[t]=AIC.pairCommit;
  }
 }
function isActiveRod(r){const a=S.active[r.team];return!a||!a.length||a.indexOf(r)>=0;}
// live opposing men between the ball at bx and target x tx; built once per scan
function laneObs(team,bx,tx,v0,look){
 return laneObsAt(team,bx,tx,v0,0,look);
}
// a row's offset when a ball at speed v0 reaches it, and the reach it is widened by (CONFIG.ai.laneLook); off = offset + vz x flight without it. look: true / false forces it, else laneLook.on for every lane (mode 'aim': only where a plain kick aims)
function rowLook(r2,ahead,v0,team,look){
 const LL=AIC.laneLook;
 const q=rodSeen(r2,team);
 if(!v0||!LL||!(look??(byTeam(LL.on,team)&&LL.mode!=='aim')))return [q.offset+(v0?q.vz*ahead/v0:0),0];
 const ms=rodTopV(r2),t=ahead/v0+LL.windup;
 return [q.offset+clamp(clamp(q.target,-r2.maxOff,r2.maxOff)-q.offset,-ms*t,ms*t),ms*LL.reach*Math.max(0,t-LL.lat)];
}
function laneObsAt(team,bx,tx,v0,windup,look){
 const dir=team===0?1:-1,GA=AIC.gapAim,obs=[];
 for(const r2 of rods){
  if(r2.team===team&&r2.act!=='recv')continue;
  if((r2.x-bx)*dir<=GA.minAhead||(r2.x-tx)*dir>=0)continue;
  const q=rodSeen(r2,team),lk=windup?[q.offset+(v0?q.vz*(r2.x-bx)*dir/v0:0),0]:rowLook(r2,(r2.x-bx)*dir,v0,team,look);
  let off=lk[0];
  if(windup){
   const target=clamp(q.target,-r2.maxOff,r2.maxOff);
   off=clamp(off+q.vz*windup,Math.min(q.offset,target),Math.max(q.offset,target));
  }
  for(let i=0;i<r2.baseZ.length;i++){
   if(!manLive(r2,i))continue;
   const z=r2.baseZ[i]+off;
   const base=r2.baseZ[i];
   obs.push(windup?{x:r2.x,z,z0:base+q.offset,lo:base-r2.maxOff,hi:base+r2.maxOff}:{x:r2.x,z,r:lk[1]});
  }
 }
 return obs;
}
// Clearance from a blocker or its projected span during the shot.
function lineClr(obs,bx,bz,tx,tz,drift=0){
 let clr=1e9;const denom=(tx-bx)||1e-3;
 for(const o of obs){
  const t=(o.x-bx)/denom,lz=bz+(tz-bz)*t;
  let d=Math.abs(lz-o.z);
  if(o.z0!=null){
   const follow=clamp(o.z0+drift,o.lo,o.hi);
   d=Math.max(Math.min(o.z0,o.z,follow)-lz,lz-Math.max(o.z0,o.z,follow),0);
  }
  d-=AIC.gapAim.blockR+(o.r||0);
  if(d<clr)clr=d;
 }
 return clr;
}
// the heading (rad) a swing from rod r can place a ball on, off straight ahead; 0 = no limit
function aimCone(r,pass){
 const K=AIC.aimCone;
 if(!K||!K.on)return 0;
 if(pass)return AIC.catch.steer.standing;
 return K.shot==null?0:assistAng(r,false)+K.shot;
}
// --- pass steer (CONFIG.ai.catch.steer) ---
// a table of [x, y] points read at x, linear between them and held at its ends; inv reads it from y back to x
function tabAt(T,x,inv){
 const a=inv?1:0,b=inv?0:1;
 if(x<=T[0][a])return T[0][b];
 for(let i=1;i<T.length;i++)if(x<=T[i][a])return T[i-1][b]+(T[i][b]-T[i-1][b])*(x-T[i-1][a])/(T[i][a]-T[i-1][a]);
 return T[T.length-1][b];
}
// the heading (rad) a sweep of swings.pinPass.steer.at leaves a ball on for a slide of v u/s (linear between the measured points); the sign follows v
function steerHeading(v){const h=tabAt(SWINGS.pinPass.steer.table,Math.abs(v));return v<0?-h:h;}
// the slide (u/s, unsigned) that leaves on heading h; null when the table stops short of it
function steerSlide(h){
 const T=SWINGS.pinPass.steer.table,a=Math.abs(h);
 return a>T[T.length-1][1]+1e-6?null:tabAt(T,a,true);
}
// the heading the pin pass leaves on for a slide of v: the table at its own sweep (the boot's speed goes as 1/strike, the slide's share is the same)
function pinSteer(v){return Math.atan(Math.tan(steerHeading(v))*SWINGS.pinPass.strike/SWINGS.pinPass.steer.at);}
// the slide a pass from rod r can hold toward side s (+1 / -1): its top speed, pinPass.steer.vMax, and what the room left to its end lets it hold for pinPass.slideT
function steerV(r,s){
 const room=s>0?r.maxOff-r.offset:r.offset+r.maxOff;
 return Math.max(0,Math.min(SWINGS.pinPass.steer.vMax,rodTopV(r),room/SWINGS.pinPass.slideT));
}
// how far off straight (rad) a pass from a pin can leave toward side s
function steerReach(r,s){const ST=AIC.catch.steer;return Math.max(ST.standing,pinSteer(steerV(r,s)));}
// --- run-up for a free pass (CONFIG.ai.catch.steer.free) ---
// a ball a free pass can run at: slow, ahead of the rod by more than the foot's side reaches
function freeBall(r,best){
 const ST=AIC.catch.steer,FR=ST.free;
 if(!ST.on||!FR.on)return false;
 const b=best.real||best,p=b.m.position,rel=(p.x-r.x)*r.kickDir;
 return rel>=FR.relMin&&rel<=FR.relMax&&b.v.length()<=FR.maxBall&&p.y<AIC.lowY;
}
// the fastest slide man mi can run toward side s at a ball resting at bz and still have the room: back off, run up to speed, meet the ball, carry on for the hold and brake; 0 = none
function runV(r,mi,bz,s){
 const ST=AIC.catch.steer,FR=ST.free,a=rodAcc(r),oc=bz-r.baseZ[mi];
 for(let v=Math.min(SWINGS.pinPass.steer.vMax,rodTopV(r));v>=FR.vMin;v-=FR.vStep){
  const os=oc-s*(v*SWINGS.pass.meet+v*v/(2*a)+FR.back),oe=oc+s*(v*(SWINGS.pass.slideT-SWINGS.pass.meet)+v*v/(2*a));
  if(Math.abs(os)<=r.maxOff&&Math.abs(oe)<=r.maxOff)return v;
 }
 return 0;
}
// the mass of the ball lying at (x,z), the one a free pass is planned off
function runMass(x,z){
 let m=BALL_TYPES.classic.mass,bd=1e9;
 for(const b of S.balls){if(b.scored)continue;const p=b.m.position,d=Math.abs(p.x-x)+Math.abs(p.z-z);if(d<bd){bd=d;m=b.t.mass;}}
 return m;
}
// how far off straight (rad) the run-up's swing can turn a ball of mass m: the boot's corner turns it, a heavy ball less (free.reach, linear between the measured points), plus the pass assist
function runReach(r,m){return tabAt(AIC.catch.steer.free.reach,m)+assistAng(r,true);}
// how far off straight (rad) a free pass from rod r can leave toward side s off a ball of mass m resting at bz: what the swing reaches when any man has the room to run, never past what a receiver holds (free.thMax)
function freeReach(r,bz,s,m){
 const FR=AIC.catch.steer.free;let v=0;
 for(let i=0;i<r.baseZ.length;i++)if(manLive(r,i))v=Math.max(v,runV(r,i,bz,s));
 return Math.max(FR.standing,v>0?Math.min(FR.thMax,runReach(r,m)):0);
}
// which man runs at a ball resting at bz for a pass on heading th, and how fast (steeper, faster: the slide adds a little turn; the fire step sets the heading); null when none can
function runPlan(r,bz,th){
 const ST=AIC.catch.steer,FR=ST.free,s=th<0?-1:1,a=rodAcc(r);
 let best=null;
 for(let i=0;i<r.baseZ.length;i++){
  if(!manLive(r,i))continue;
  const vm=runV(r,i,bz,s);if(vm<=0)continue;
  const v=steerSlide(Math.min(Math.abs(th),steerHeading(vm)));if(!v||v<FR.vMin)continue;
  const R=v*SWINGS.pass.meet+v*v/(2*a)+FR.back,os=bz-r.baseZ[i]-s*R,cost=Math.abs(os-r.offset);
  if(!best||cost<best.cost)best={mi:i,s,v,R,os,cost};
 }
 return best;
}
// gap-aware shot evaluation: score target z's across the goal mouth by clearance to the nearest blocker; `obs` can be passed in when scanning many z's
// cone: only the lanes within that heading of straight ahead are scanned, and a lane that misses the mouth is covered
function shotEval(team,bx,bz,obs,cone){
 const dir=team===0?1:-1,goalX=dir>0?F.L/2:-F.L/2,GA=AIC.gapAim;
 const span=F.goalHalf*AIC.aimGoalZ;
 if(!obs)obs=laneObs(team,bx,goalX);
 const n=GA.samples,lanes=[],w=cone?Math.abs(goalX-bx)*Math.tan(Math.min(cone,1.4)):0;
 const lo=cone?bz-w:-span,hi=cone?bz+w:span;
 for(let s=0;s<n;s++){
  const tz=n>1?lo+(hi-lo)*(s/(n-1)):(lo+hi)/2;
  let clr=lineClr(obs,bx,bz,goalX,tz);
  if(cone)clr=Math.min(clr,span-Math.abs(tz));
  lanes.push({tz,clr});
 }
 let best=lanes[0];
 for(const l of lanes){if(l.clr>best.clr+1e-3||(Math.abs(l.clr-best.clr)<=1e-3&&Math.abs(l.tz)<Math.abs(best.tz)))best=l;}
 return {lanes,best,goalX,ox:bx,oz:bz};
}
// z-gap past the opposing row directly in front of the ball
function fwdClr(team,bx,bz,sl,v0,look){
 const dir=team===0?1:-1,GA=AIC.gapAim;
 let row=null,rd=1e9;
 for(const o of rods){
  if(o.team===team)continue;
  const ahead=(o.x-bx)*dir;
  if(ahead<=GA.minAhead)continue;
  if(ahead<rd){rd=ahead;row=o;}
 }
 if(!row)return 1e3;                                   // nothing between us and the goal
 let d=1e9;
 const lz=bz+(sl||0)*rd,lk=rowLook(row,rd,v0,team,look);        // where a ball leaving at slope sl (z per unit of x) crosses that row, and where the row is by then (ball at speed v0)
 for(let i=0;i<row.baseZ.length;i++){if(!manLive(row,i))continue;d=Math.min(d,Math.abs(lz-(row.baseZ[i]+lk[0])));}
 return (d===1e9?1e3:d)-GA.blockR-lk[1];
}
// best pass from (bx,bz): each live man ahead scored on clear + onward shot, minus a nearness preference; null if nothing beats pass.minClear
function passEval(r,bx,bz,mode,launch){
 const P=AIC.pass,dir=r.team===0?1:-1,cone=aimCone(r,true),steer=!!mode&&AIC.catch.steer.on,gk=r.role==='GK'&&P.gk&&P.gk.on?P.gk:null;
 const pinLaunch=mode==='pin'&&launch;
 const FR=AIC.catch.steer.free,runMin=mode==='run'?Math.max(FR.standing,steerHeading(FR.vMin)):0,fm=steer&&mode!=='pin'?runMass(bx,bz):0;
 let best=null;const per=[];
 for(let ri=0;ri<rods.length;ri++){
  const o=rods[ri];
  if(o===r||o.team!==r.team)continue;
  const ahead=(o.x-r.x)*dir;
  if(ahead<P.minAhead||ahead>P.maxAhead)continue;
  const obs=laneObs(r.team,bx,o.x),run=Math.max(1,(o.x-bx)*dir);
  for(let i=0;i<o.baseZ.length;i++){
   if(!manLive(o,i))continue;
   const tz=o.baseZ[i]+o.offset;
   const th=Math.atan2(tz-bz,run);
   if(runMin&&Math.abs(th)<runMin)continue;
   if(gk){if(Math.abs(th)>gk.maxTh)continue;}                     // the keeper does not run at the ball: the man nearest straight ahead
   else if(!pinLaunch&&steer){if(Math.abs(th)>(mode==='pin'?steerReach(r,th<0?-1:1):freeReach(r,bz,th<0?-1:1,fm)))continue;}
   else if(!pinLaunch&&cone&&Math.abs(th)>cone)continue;
   const endZ=launch?kickLine(r,launch,o.x,tz,true):tz;
   if(launch&&(Math.abs(endZ-tz)>P.receiveZ||Math.abs(endZ)>F.W/2-BALL_R))continue;
   const clr=lineClr(obs,bx,bz,o.x,endZ);
   if(clr<P.minClear)continue;
   const onward=gk?0:shotEval(r.team,o.x,tz,undefined,aimCone(o)).best.clr;
   const score=gk?Math.min(clr,gk.clrCap)*P.wClear-Math.abs(th)*gk.wTh:clr*P.wClear+onward*P.wOnward-ahead*P.wDist;
   if(!best||score>best.score)best={rod:o,man:i,x:o.x,z:tz,clr,onward,score,th};
   if(!per[ri]||score>per[ri].score)per[ri]={rod:o,man:i,x:o.x,z:tz,score};
  }
 }
 if(best)best.cands=per.filter(Boolean);                       // the best man of every rod with a lane: the ones to get ready
 return best;
}
// cached wrapper, the scan above is the priciest thing the AI does; runs on a cadence (pass.every)
function passPick(r,bx,bz,mode){
 const P=AIC.pass;
 if(!P.on)return null;
 if((r.passEvT||0)>0&&r.passEvMode===mode)return r.passEv;
 r.passEvT=P.every;r.passEvMode=mode;
 return r.passEv=passEval(r,bx,bz,mode);
}

// Predict the first boot contact with the slide the AI will hold during the swing.
function kickLaunch(r,view,name,slide){
 const b=view.real||view,p=b.m.position,v=b.v,dir=r.kickDir,KS=styleCfg(name);
 if(b.scored||p.y>AIC.lowY)return null;
 const pinned=b.pinR===r,intoRail=Math.abs(p.z)>=F.W/2-BALL_R&&p.z*v.z>0;
 const vx0=pinned?0:v.x,vy0=pinned?0:v.y,vz0=pinned?(intoRail?0:v.z*SHOT.pin.carryOut):v.z;
 const dt=1/SIM.hz,a0=r.angle*dir,reach=BALL_R*FOOT_BOX_REACH;
 const fr=p.y<=BALL_R+AIC.strikeGate.groundY?PHY.floorFric:PHY.airFric,grip=stGrip(r);
 const maxV=rodTopV(r);
 const acc=rodAcc(r)*dt;
 slide=clamp(slide,-maxV,maxV);
 let off=r.offset,sv=r.slideV,angle=r.angle;
 const end=Math.max(KS.strike,KS.powTo),speed=Math.hypot(vx0,vy0,vz0);
 for(let t=dt;t<=end+dt;t+=dt){
  const a1=(swingA(KS,t,a0)??0)*dir,w=(a1-angle)/dt;
  const want=(clamp(off+slide*dt,-r.maxOff,r.maxOff)-off)/dt;
  const off1=clamp(off+clamp(want,sv-acc,sv+acc)*dt,-r.maxOff,r.maxOff);
  sv=(off1-off)/dt;
  const sub=clamp(Math.ceil(Math.max(speed,Math.abs(w)*ARM+Math.abs(sv))*dt/PHY.subTravel),PHY.subMin,PHY.subMax);
  for(let i=1;i<=sub;i++){
   const f=i/sub,time=t-dt+dt*f,decay=Math.exp(-fr*time),k=fr>0?(1-decay)/fr:time;
   const x=p.x+vx0*k,z=p.z+vz0*k,y=Math.max(BALL_R,p.y+vy0*time-0.5*GRAV*time*time);
   const vy=y>BALL_R?vy0-GRAV*time:0;
   const a=lerp(angle,a1,f),o=lerp(off,off1,f);
   for(let j=0;j<r.baseZ.length;j++){
    const dz=z-r.baseZ[j]-o;
    if(!manLive(r,j)||Math.abs(dz)>FOOT_BOX.z+reach)continue;
    const d=footBoxDist(r,a,j,x,y,z,o);
    if(d>reach)continue;
    const {nx,ny,nz,cwx,cwy}=_fb;
    const cx=(ROD_H-cwy)*w,cy=(cwx-r.x)*w,vx=vx0*decay,vz=vz0*decay;
    const vn=(vx-cx)*nx+(vy-cy)*ny+(vz-sv*KICK.slidePush)*nz;
    if(vn>=0)continue;
    const pow=t>=KS.powFrom&&t<KS.powTo,rest=pow?KS.restPower:KS.rest;
    const SW=KICK.sweetSpot,rel=(x-r.x)*dir;
    const sweet=SW.on&&Math.abs(dz)<FOOT_BOX.z*SW.zFrac&&rel>SW.xMin&&rel<SW.xMax;
    const sideSpeed=Math.abs(nz)>=KICK.sideDot&&KICK.sideRest>rest?Math.min(0,Math.max(vx*nx+vy*ny+vz*nz,vn)):0;
    let impulse=-(1+rest)*(vn-sideSpeed)/b.t.mass*stHit(r);
    impulse*=KS.pow??1;                                    // the swing's own trim, as the first contact takes it
    if(w*dir>0&&S.eff[r.team].boost>S.time)impulse*=KICK.boostHitMult;
    if(sweet)impulse*=1+SW.strBase+SW.strAcc*stAccFrac(r);
    const carry=nx*dir<-KICK.rearDot?sv*KICK.rearCarry:sv;
    const forward=(lerp(vx+nx*(impulse-sideSpeed),cx,grip)-nx*KICK.sideRest*sideSpeed)*dir;
    const lateral=lerp(vz+nz*(impulse-sideSpeed),carry,grip)-nz*KICK.sideRest*sideSpeed;
    if(forward<=0)return null;
    return {x:x+nx*(reach-d),z:z+nz*(reach-d),heading:Math.atan2(lateral,forward),forward,w:w*dir,slide,face:nx*dir};
   }
  }
  angle=a1;off=off1;
 }
 return null;
}

function kickLine(r,launch,x,z,pass){
 const dx=(x-launch.x)*r.kickDir,wanted=Math.atan2(z-launch.z,dx);
 let heading=launch.heading+assistTurn(r,launch.heading,wanted,launch.forward,pass);
 const W=AIC.wallPlay;
 if(W.on&&F.W/2-Math.abs(launch.z)-BALL_R<=W.gap&&launch.w>=W.minW&&launch.forward*Math.cos(heading)/Math.cos(launch.heading)>=W.minVX){
  const side=launch.z>0?-1:1;
  heading=side*Math.max(heading*side,clamp(wanted*side,W.minAng,W.maxAng));
 }
 return launch.z+dx*Math.tan(heading);
}

function pinPassPlan(r,b,still){
 const ST=AIC.catch.steer,P=AIC.pass;
 if(!ST.on&&!still)return null;
 const slides=ST.on?[0,-steerV(r,-1),steerV(r,1)]:[0];
 let best=null;
 for(const slide of slides){
  const launch=kickLaunch(r,b,'pinPass',slide);
  if(!launch||launch.forward<SWINGS.passAssist.minVX||!passFaceOK(r,launch.face*r.kickDir))continue;
  const pick=passEval(r,launch.x,launch.z,'pin',launch);
  if(pick&&(!best||pick.score>best.score))best={...pick,slide:launch.slide};
 }
 return best;
}

// the plain kick's plan: where the boot meets the ball at the slide the rod has, and the lanes from there
function kickShotPlan(r,b){
 const launch=kickLaunch(r,b,'shoot',r.slideV);
 if(!launch)return null;
 const on0=r.shotOn,ctl0=r.shotCtl;
 r.shotOn=true;r.shotCtl=SWINGS.shoot.ctl;                          // the aim assist the shot will have
 const {x,z}=launch,goalX=r.kickDir*F.L/2,dx=Math.abs(goalX-x);
 const obs=laneObs(r.team,x,goalX,SWINGS.shoot.v),span=F.goalHalf*AIC.aimGoalZ,LL=AIC.laneLook;
 const shoot=r.role==='ATT',aim=r.aimEv&&AIC.gapAim.gap;
 const n=aim?AIC.gapAim.samples:1,lanes=[];
 const rk=n>1&&LL&&LL.mode==='aim'&&byTeam(LL.on,r.team),obsA=rk?laneObs(r.team,x,goalX,SWINGS.shoot.v,true):null;   // mode 'aim': the lane is chosen by where the rows can get to, and gated as before
 let best=null,bestGoal=-Infinity,bestRank=-Infinity;
 for(let i=0;i<n;i++){
  const target=n>1?lerp(-span,span,i/(n-1)):0;
  const tz=kickLine(r,launch,goalX,target,false);
  const goal=Math.min(lineClr(obs,x,z,goalX,tz),span-Math.abs(tz));
  const clr=shoot?goal:fwdClr(r.team,x,z,(tz-z)/Math.max(1,dx),SWINGS.shoot.v);
  const lane={tz,clr,target};
  lanes.push(lane);
  if(rk){const rank=shoot?Math.min(lineClr(obsA,x,z,goalX,tz),span-Math.abs(tz)):fwdClr(r.team,x,z,(tz-z)/Math.max(1,dx),SWINGS.shoot.v,true);if(!best||rank>bestRank){best=lane;bestRank=rank;}continue;}
  if(!best||clr>best.clr+1e-3||Math.abs(clr-best.clr)<=1e-3&&goal>bestGoal){best=lane;bestGoal=goal;}
 }
 r.shotOn=on0;r.shotCtl=ctl0;
 return {launch,ev:{lanes,best,goalX,ox:x,oz:z}};
}

function loosePassPlan(r,view,minScore){
 const b=view.real||view,p=b.m.position,P=AIC.pass;
 if(!P.on||!P.roles.includes(r.role)||kickBack(r,view,SWINGS.pass))return null;
 if(b.v.length()<=AIC.strikeGate.maxBallSpeed){
  const launch=kickLaunch(r,b,'pass',r.slideV);
  if(launch&&passFaceOK(r,launch.face*r.kickDir)&&launch.forward>=SWINGS.passAssist.minVX){
   const pick=passEval(r,launch.x,launch.z,undefined,launch);
   if(pick&&pick.score>minScore)return {pick,launch};
  }
 }
 if(r.role!=='GK'&&freeBall(r,view)){
  const pick=passPick(r,p.x,p.z,'run');
  if(pick&&pick.score>minScore&&runStart(r,view,pick))return false;
 }
 return null;
}

function plannedKick(r,style,aim,launch,ev){
 if(ev)r.aimEv=ev;
 const KS=styleCfg(style);
 kickRod(r,style,aim);
 r.clOn=false;
 r.catSw=true;r.catSv=launch.slide;r.catHold=Math.max(KS.strike,KS.powTo);   // the slide holds until the boot has swept through: both swings outlast their power window
 r.catAim=ev;
 r.target=r.offset+launch.slide/SIM.hz;
}
// --- catch (CONFIG.ai.catch) ---
const CAS={snake:0,enter:0,front:0,behind:0,side:0,meet:0,meetOk:0,tap:0,tapOk:0,tapFail:0,retHold:0,keep:0,back:0,pin:0,hand:0,shot:0,pass:0,steer:0,run:0,runFire:0,recv:0,recvPin:0,reseat:0,fwdCarry:0,fwdTap:0,fwdWork:0,carryFirst:0,tapFirst:0,stoppedFetch:0,stoppedHit:0,fetch:0,fetchOk:0,ahead:0,hit:0,hitLoose:0,hitHit:0,hitSent:0,hitOk:0,fwdBrake:0,fwdLift:0,thru:0,thruOk:0,behindOk:0,take:0,puPlay:0,puWide:0,puFake:0,puFire:0,puMiss:0,rdyWait:0,rdyPass:0,lost:0,flip:0,tt:0,ttGo:0,ttTouch:0,ttLook:0,ttCommit:0,ttStraight:0,ttCut:0,ttShot:0,ttCatch:0,ttGate:0,ttLat:0,ttGoLat:0,ttLoose:0,ttRoll:0,ttSetupToward:0,ttSetupAway:0,ttSetupShot:0,ttThru:0,ttThPlan:0,ttSoft:0,ttSoftRoom:0,ttFwd:0,under:0,underFetch:0,underOff:0,laneLate:0,drag:0,dragHold:0,dragLoose:0,dragOn:0,dragShot:0,spKick:0,spTt:0,spShot:0,spBack:0};   // soak tallies (tools/catch-soak.js)
// the way forward from a ball at (bx,bz) leaving at slope sl (z gained per unit of x, 0 = dead ahead): ATT the line to goal and the mouth, everyone else the gap past the row in front
function pinOutlet(r,bx,bz,obs,goalX,sl){
 sl=sl||0;
 if(r.role!=='ATT')return fwdClr(r.team,bx,bz,sl,r.pinB?SWINGS.pinShot.v:SWINGS.shoot.v);
 const tz=bz+Math.abs(goalX-bx)*sl;
 return Math.min(lineClr(obs,bx,bz,goalX,tz),F.goalHalf*AIC.aimGoalZ-Math.abs(tz));
}
// slide speed a carry reaches
function pinCarryV(r){return rodTopV(r)*SHOT.pin.carry;}
// slope a push leaves on when the rod slides at sv: none below minV, or when there is no slide left to keep going through the swing
function pushSlope(r,sv){
 const P=AIC.catch.push,OP=AIC.catch.open&&AIC.catch.open[r.role];
 if(!P.on||(OP&&OP.push===false)||Math.abs(sv)<P.minV)return 0;
 return (sv>0?r.maxOff-r.offset:r.offset+r.maxOff)>=P.room?SWINGS.pinShot.slideK*sv:0;
}
// the way forward for a push at slide sv from (bx,bz): it leaves from `drift` of slide ahead, on the slope pushSlope gives; -1e9 = no push at this speed
function snakeRoom(r,z,dir){
 const off=r.offset+z-r.pinB.m.position.z;
 return Math.min(r.maxOff-dir*off,F.W/2-BALL_R-dir*z);
}
function pushOutlet(r,bx,bz,sv,obs,goalX){
 if(r.pcSn){
  const SN=AIC.catch.snake;
  if(sv&&snakeRoom(r,bz,Math.sign(sv))<Math.abs(sv)*SWINGS.snake.spin)return -1e9;
  const z=bz+SWINGS.snake.slideDrift*sv,tz=z+Math.abs(goalX-bx)*SWINGS.snake.slideK*sv;
  const span=r.role==='ATT'?F.goalHalf*AIC.aimGoalZ:F.W/2-BALL_R;
  return Math.min(lineClr(obs,bx,z,goalX,tz,SN.follow*sv),span-Math.abs(tz));
 }
 const sl=pushSlope(r,sv);
 return sl?pinOutlet(r,bx,bz+SWINGS.pinShot.slideDrift*sv,obs,goalX,sl):-1e9;
}
// --- lane gate (CONFIG.ai.lanes) ---
// the least clearance a kick from rod r may leave through; -Infinity = no gate (off, a role off the list, the dead-ball push)
function laneMin(r){const LN=AIC.lanes;return(!LN||!LN.on||r.force||LN.roles.indexOf(r.role)<0)?-Infinity:LN.clear;}
// --- kick worth (CONFIG.ai.kickWorth) ---
// a plain kick fires on an open lane, a ball that can't be kept, a threat or a contested ball, or once the rod has held it long enough
const KWS={open:0,fast:0,threat:0,opp:0,wait:0,hold:0};   // soak tallies: why a plain kick went (hold = frames held)
function kickWorth(r,best,shot){
 const KW=AIC.kickWorth;
 if(!KW||!KW.on||r.force||KW.roles.indexOf(r.role)<0)return true;
 const rb=best.real||best,p=rb.m.position,v=rb.v;
 if(shot&&shot.ev.best.clr>=SWINGS.shoot.open){KWS.open++;return true;}
 if(v.length()>=KW.ctrlV){KWS.fast++;return true;}
 if(-v.x*r.kickDir>KW.threat){KWS.threat++;return true;}
 for(const o of rods)if(o.team!==r.team&&Math.abs(o.x-p.x)<KW.oppX){KWS.opp++;return true;}
 if(S.time-(r.kwS??-9)>KW.gap)r.kwT0=S.time;
 r.kwS=S.time;
 if(S.time-r.kwT0<(KW.wait[teamDiff(r.team)]??KW.wait.pro)*(r.aiIQ?1:KW.dumb)){KWS.hold++;return false;}
 r.kwS=-9;KWS.wait++;
 return true;
}
// a catch timing (settleT / holdT) for this rod's difficulty (catch.byDiff)
function catchT(r,k){const CA=AIC.catch;return byTeam(CA.byDiff[teamDiff(r.team)]?.[k]??CA[k],r.team);}
// a straight kick at ball b would run into the row ahead (ATT: the line to goal and the mouth); the real ball, like strikeOn: where the kick goes is physics, not perception
function laneShut(r,b){const m=laneMin(r);if(m===-Infinity)return false;const p=(b.real||b).m.position,gx=r.kickDir>0?F.L/2:-F.L/2;return pinOutlet(r,p.x,p.z,laneObs(r.team,p.x,gx,SWINGS.shoot.v),gx,0)<m;}
// --- the pull (CONFIG.ai.catch.push.play): r.puPh sell|burst|stop, r.puS the burst's side (toward the middle), r.puO the offset the sell started at, r.puD its length, r.puT the phase clock, r.puN plays this hold
// a held ball with no lane: whether to play the pull (drawn once a hold, any hold past holdT: catch.late) and how wide to take it first; fw = a forward hold the snake shoots (play.fwd); true = a play owns the slide
function puWant(r,b,late,fw){
 const P=AIC.catch.push,PL=P.play;
 if(r.puPh)return true;
 const fl=Array.isArray(PL.fwd?.[0])?PL.fwd[r.team]:PL.fwd;   // a role list, or [[red], [blue]] (byTeam read ['ATT'] as a pair: blue never pulled)
 if(!P.on||!PL||!PL.on||PL.roles.indexOf(r.role)<0||(fw&&(fl||[]).indexOf(r.role)<0)||r.force||(r.puN|0)>=PL.tries)return false;
 const d=teamDiff(r.team);
 if(r.puRoll==null){const u=byTeam(PL.use,r.team)[d];r.puRoll=rngAi(r.idx)()<((u&&typeof u==='object'?u[r.role]:u)||0);}
 if(!r.puRoll&&!late)return false;
 const z=b.m.position.z,reach=w=>w*z+Math.min(w>0?r.maxOff-r.offset:r.offset+r.maxOff,F.W/2-BALL_R-1-w*z);   // how far from the middle on side w the ball can be taken
 const w=reach(1)>=reach(-1)?1:-1,zw=reach(w);
 if(zw<PL.wide)return false;
 const wz=w*z,fake=wz>=PL.wide&&rngAi(r.idx)()<(PL.fake[d]||0),tw=Math.min(zw,Math.max(PL.wide,wz+(fake?PL.sellD:0)));   // the width it sells out to
 r.puS=-w;r.puO=r.offset;r.puT=0;r.puN=(r.puN|0)+1;CAS.puPlay++;
 if(tw>wz+0.5){r.puPh='sell';r.puD=tw-wz;CAS[fake?'puFake':'puWide']++;}
 else r.puPh='burst';
 return true;
}
// one frame of the pull: the sell takes the ball out to its width; the burst runs it back toward the middle at the slide that lands it by the near post and fires (true) once the line it would leave on gets there (a snake hold: the snake's line)
// with no man well inside it; out of time or room, or past where the near post can be reached, the rod stops
function puStep(r,b,dt,now){
 const P=AIC.catch.push,PL=P.play,s=r.puS,p=b.m.position;
 r.puT+=dt;
 if(r.puPh==='stop'){r.target=r.offset;if(Math.abs(r.slideV)<=AIC.catch.fireV)r.puPh=null;return false;}
 if(r.puPh==='sell'){
  r.target=r.puO-s*r.puD;
  if(Math.abs(r.offset-r.target)>0.3&&r.puT<PL.sellT)return false;
  r.puPh='burst';r.puT=0;
 }
 const sn=r.pcSn,SN=AIC.catch.snake,sv=r.slideV,dx=Math.abs((r.kickDir>0?F.L/2:-F.L/2)-p.x),c=sn?SWINGS.snake.slideDrift+SWINGS.snake.slideK*dx:SWINGS.pinShot.slideDrift+SWINGS.pinShot.slideK*dx,post=-s*(p.z+sv*c),mv=sn?PL.fwdMinV:P.minV;   // where the line it would leave on reaches the goal, out from the middle on the ball's side
 if(s*sv>=mv&&post>=PL.post[0]&&post<=PL.post[1]&&now>=(byTeam(PL.clear,r.team)[r.role]??PL.clear)&&(sn||pushSlope(r,sv)))return true;
 const room=s>0?r.maxOff-r.offset:r.offset+r.maxOff;
 if(r.puT>=PL.burstT||room<P.room||-s*p.z<PL.post[0]){r.puPh='stop';r.puT=0;r.target=r.offset;CAS.puMiss++;return false;}
 r.target=r.offset+s*clamp((-s*p.z-PL.aim)/c,mv,rodTopV(r)*PL.burst)*dt;
 return false;
}
// rods.js: x the rod's top speed for a rod bursting with a held ball (in place of shots.pin.carry), kept through the swing the burst fires; 0 = none
function pushBurst(r){return (r.puPh==='burst'&&r.pinB)||(r.puB&&r.kickT>=0)?AIC.catch.push.play.burst:0;}
// a ball held under a forward leg is shot with the snake (CONFIG.ai.catch.snake): the role, the depth it is held at, and a draw once a hold
function snakeHold(r,b){
 const SN=AIC.catch.snake;
 if(!SN||!SN.on||SN.roles.indexOf(r.role)<0||b.pinDx<SHOT.pin.fwdBack||b.pinDx>SHOT.pin.fwdFront)return false;
 if(r.pcSnD==null){const u=SN.use[teamDiff(r.team)];r.pcSnD=u==null||u>=1||rngAi(r.idx)()<u;}
 return r.pcSnD;
}
// Score each reachable z for shooting there, standing or moving. A known opening takes priority during a snake setup.
function pinTarget(r,b,obs,goalX,fwd=false){
 const CA=AIC.catch,SN=CA.snake,W=CA.recv.walk,snake=r.pcSn,p=b.m.position,mi=b.pinMan,cv=pinCarryV(r);
 const lo=Math.max(-F.W/2+BALL_R+1,r.baseZ[mi]-r.maxOff+b.pinDz,r.pcZ0-CA.slideMax,p.z-CA.range);
 const hi=Math.min(F.W/2-BALL_R-1,r.baseZ[mi]+r.maxOff+b.pinDz,r.pcZ0+CA.slideMax,p.z+CA.range);
 const n=Math.max(2,(snake?SN.samples:CA.samples)|0);
 const here=fwd?(snake?pushOutlet(r,p.x,p.z,0,obs,goalX):pinOutlet(r,p.x,p.z,obs,goalX,0)):0;
 let bz=p.z,bs=-1e9,opens=false,walkScore=-Infinity;
 r.pcOut=-1e9;
 if(fwd)r.pcWalkZ=null;
 if(hi<=lo)return bz;
 for(let i=0;i<=n;i++){
  const z=i<n?lo+(hi-lo)*(i/(n-1)):r.pcTz;
  if(z==null||z<lo||z>hi)continue;
  const move=Math.abs(z-p.z),reverse=fwd&&(z-p.z)*r.pcFwdDir<0;
  let oo;
  if(snake){
   if(move<CA.arrive)continue;
   const side=Math.sign(z-p.z);
   const speed=Math.max(0,Math.min(cv*CA.recv.carry,snakeRoom(r,z,side)/SWINGS.snake.spin));
   const still=pushOutlet(r,p.x,z,0,obs,goalX);
   oo=SN.brake?still:Math.max(still,pushOutlet(r,p.x,z,side*speed,obs,goalX));
  }else{
   const o=pinOutlet(r,p.x,z,obs,goalX);
   const op=fwd||move<CA.arrive?-1e9:pushOutlet(r,p.x,z,z>p.z?cv:-cv,obs,goalX);
   oo=Math.max(o,op);
  }
  const clear=oo>=(snake?SWINGS.snake.open:SWINGS.pinShot.open);
  const s=oo+CA.centrePull*(Math.abs(p.z)-Math.abs(z))-CA.travelCost*move+(i===n?CA.flipGain:0);
  if(fwd){
   // Try a short carry in the playable area even if the defender covers it now.
   if(move>=W.minMove&&move<=W.reach&&(r.role!=='ATT'||Math.abs(z)<=F.goalHalf*AIC.aimGoalZ)){
    const score=s+(reverse?CA.flipGain:0);
    if(score>walkScore){walkScore=score;r.pcWalkZ=z;}
   }
   if(reverse&&(!clear||S.time<r.pcTurnT))continue;
   if(move<(clear?CA.arrive:W.minMove))continue;
   if(!clear&&Math.abs(p.z)-Math.abs(z)<W.minMove&&oo-here<W.laneGain)continue;
  }
  const opening=(snake||fwd)&&clear;
  if((opening&&!opens)||(opening===opens&&s>bs)){bs=s;bz=z;r.pcOut=oo;opens=opening;}
 }
 return bz;
}
// a new hold; a re-pin of the ball this rod just lost (catch.keep) is the same possession: its tries, draws and age carry on
function pinPlayStart(r){
 const b=r.pinB,p=b.m.position,K=AIC.catch.keep,wk=r.tapWk;
 r.pcZ0=p.z;r.pcTz=null;r.pcEv=0;r.pcOut=-1e9;r.pcDir=0;r.pcRdy=0;r.pcFwdN=0;r.pcBrk=0;r.pcSgn=0;r.pcTurnT=0;r.pcFwdDir=0;r.pcWalkZ=null;r.pcSn=false;r.pcLn=0;r.pcRm=0;r.puPh=null;r.puB=false;r.tapWk=false;
 if(K&&K.on&&r.pkB===b&&S.time-r.pkT<=K.t&&(wk||Math.abs(p.z-r.pkZ)<=K.d)){r.pcAge=r.pkAge;CAS.keep++;return;}   // a work tap's re-pin is the same hold, however far it rolled
 r.pcAge=0;r.pcWalkN=0;r.ttRoll=null;r.pcSnD=null;r.puN=0;r.puRoll=null;r.wkRoll=null;
 r.dgRoll=null;
}
function forwardPinCarry(r,b,z){
 r.pcTz=z;r.pcFwdDir=Math.sign(z-b.m.position.z);r.pcTurnT=S.time+AIC.catch.recv.walk.turnT;CAS.fwdCarry++;
 r.target=clamp(z-b.pinDz-r.baseZ[b.pinMan],-r.maxOff,r.maxOff);
 return 0;
}
// Re-evaluate the carry and tap lanes for a back pin.
function pinCarryEval(r,b,obs,goalX,tap){
 const CA=AIC.catch,p=b.m.position;
 if(r.pcEv>0)return;
 r.pcEv=CA.reEval;
 const tz=pinTarget(r,b,obs,goalX);
 let nz=Math.abs(tz-p.z)<CA.arrive?null:tz;                        // nowhere better than here: hold, look again next time
 if(nz!=null){
  const sg=Math.sign(nz-p.z);
  if(r.pcTz!=null&&r.pcSgn&&sg!==r.pcSgn&&S.time<r.pcTurnT)nz=r.pcTz;   // it turns round only after it has been going this way a while
  else if(sg!==r.pcSgn){r.pcSgn=sg;r.pcTurnT=S.time+CA.turnT;}
 }
 r.pcTz=nz;
 r.tapPk=(tap&&(r.tapN|0)<CA.tap.maxChain&&r.pcOut<SWINGS.pinShot.open)?tapEval(r,b,obs,goalX):null;
}
// Finish each forward carry before looking again. Return null when there's no carry or handoff to play.
function forwardPinPlay(r,b,obs,goalX,tap,mull){
 const CA=AIC.catch,RV=CA.recv,p=b.m.position;
 if(r.pcTz!=null){
  if(Math.abs(r.pcTz-p.z)>=CA.arrive||Math.abs(r.slideV)>CA.fireV){
   r.target=clamp(r.pcTz-b.pinDz-r.baseZ[b.pinMan],-r.maxOff,r.maxOff);
   return 0;
  }
  r.pcTz=null;r.pcEv=0;
 }
 if(r.pcEv>0)return null;
 r.pcEv=CA.reEval;
 const z=pinTarget(r,b,obs,goalX,true);
 const carry=z!==p.z,clear=carry&&r.pcOut>=(r.pcSn?SWINGS.snake.open:SWINGS.pinShot.open);
 const pk=tap&&RV.tap.on&&RV.lift.on&&(r.tapN|0)<CA.tap.maxChain?tapEval(r,b,obs,goalX,true):null;
 if(pk&&(!clear||(!r.pcSn&&RV.tap.first&&pk.out>=SWINGS.pinShot.open))){
  r.tapPk=pk;CAS.fwdTap++;return 3;
 }
 if(!carry||(!clear&&mull))return null;
 return forwardPinCarry(r,b,z);
}
// A pinned ball: 0 = hold or carry, 1 = shoot, 2 = pass, 3 = tap, 4 = start a tic-tac.
// r.catSv keeps the chosen slide speed through the swing.
function pinPlay(r,best,t,dt,tap){
 const CA=AIC.catch,PS=AIC.pass,RV=CA.recv,b=r.pinB,p=b.m.position,goalX=r.kickDir>0?F.L/2:-F.L/2,sv=r.slideV;
 const fwd=r.angle*r.kickDir>RV.fwdMin,fwdTap=fwd&&RV.tap.on&&RV.lift.on&&RV.tap.first;
 const sn=r.pcSn=fwd&&snakeHold(r,b),SN=CA.snake;
 r.pcEv-=dt;r.target=r.offset;r.catSv=0;r.catSl=0;r.catHold=0;
 r.pkB=b;r.pkT=S.time;r.pkZ=p.z;r.pkAge=(r.pcAge||0)+t;             // what catch.keep reads if this pin is lost
 if(t<catchT(r,'settleT'))return 0;
 const mull=fwd&&t<RV.settleT&&!r.force;                            // a forward pin is carried a while before anything is played: the AI is looking for a lane
 const late=r.pkAge>=catchT(r,'holdT')||r.force,LT=CA.late,work=late&&!r.force&&!!(LT&&byTeam(LT.moves,r.team));   // work: a late hold plays a move, whatever the draws
 const obs=sn?laneObsAt(r.team,p.x,goalX,SWINGS.snake.v,SWINGS.snake.spin):laneObs(r.team,p.x,goalX,SWINGS.pinShot.v);
 const still=Math.abs(sv)<=CA.fireV,planted=still||(fwd&&!late&&RV.fwdBrake);
 const sl=sn?SWINGS.snake.slideK*sv:planted?0:pushSlope(r,sv);
 const now=!sn&&planted?pinOutlet(r,p.x,p.z,obs,goalX,0):pushOutlet(r,p.x,p.z,sv,obs,goalX);
 const clear=sn?(late?SN.lateClear:SWINGS.snake.open):SWINGS.pinShot.open;
 const open=now>=clear;
 if(r.puPh&&fwd&&!sn){r.puPh=null;CAS.puMiss++;}                    // the ball slipped out of the snake's reach mid-pull
 if((!late||work)&&(!fwd||(sn&&!mull))&&(r.puPh||!open)&&puWant(r,b,work,fwd)){   // the pull owns the slide and the shot while it runs (from a forward hold: fired as the snake)
  if(!puStep(r,b,dt,now))return 0;
  r.pcWhy=fwd?'snakePull':'pull';r.catSv=sv;r.catSl=sl;if(sn)r.catHold=SWINGS.snake.spin+SWINGS.snake.follow;CAS.puFire++;return 1;
 }
 if(sn&&sv&&!open&&pushOutlet(r,p.x,p.z,0,obs,goalX)>=clear)return 0;  // brake in an open lane before considering a tap
 if(fwd&&!open&&!late){
  if(!mull&&t-dt<RV.settleT)r.pcEv=0;
  const play=forwardPinPlay(r,b,obs,goalX,tap&&!mull,mull);
  if(play!=null)return play;
 }
 const OP=open&&CA.open?CA.open[r.role]:null;
 if(tap&&!open&&!mull&&!late&&dragWant(r,b,t))return 5;            // the drag: along the row off the foot's side to a lane, the shot from the lift
 if(tap&&!open&&!mull&&CA.tictac.first&&ttWant(r,b,t,obs,goalX,work))return 4;
 const passRole=PS.roles.includes(r.role);
 let pk=null;
 if((!open||OP)&&!mull&&PS.on){
  pk=fwd||!passRole?passPick(r,p.x,p.z,'pin'):pinPassPlan(r,b,still);
 }
 const canPass=pk&&passRole&&(!fwd||strikeOn(r,best,'pinPass'));
 let v=0;
 if(mull){}
 else if(open){
  if(canPass&&OP&&pk.score>now*OP.k+OP.b){v=2;r.pcWhy='open-pass';}
  else{v=1;r.pcWhy=sl?'push':'open';}
 }
 else if(canPass&&(late||pk.score>now*PS.shotBias+PS.bias)){v=2;r.pcWhy=late?'late-pass':'pass';}
 else if(late){
  const lnow=(still||sn||sl)?now:pinOutlet(r,p.x,p.z,obs,goalX,0);
  if(!sn&&(r.force||!LT||byTeam(LT.shot,r.team))&&lnow>=laneMin(r)){v=1;r.pcWhy=r.force?'force':'late';}
  else if(LT&&LT.stuckT!=null&&!r.force&&r.pkAge>=catchT(r,'holdT')+LT.stuckT&&(r.pcTz==null||still)){v=1;r.pcWhy='stuck';CAS.stuck=(CAS.stuck|0)+1;}   // nothing worked it (or a carry that can't get there): shot anyway, not a wait for the whistle
  else if(!r.pcLn){r.pcLn=1;CAS.laneLate++;}
 }
 if(pk&&(!open||v===2))recvReady(r,pk.cands);                      // the mates it could pass to get their pose up and a man on the lane
 if(v&&fwd&&(!sn||SN.brake)&&!still&&!late&&RV.fwdBrake){v=0;if(!r.pcBrk){r.pcBrk=1;CAS.fwdBrake++;}}   // a swing play from under a forward leg lets the ball go: not while it is carried at speed (it would roll away); the carry arrives first. The snake keeps its slide
 if(v&&tap&&fwdTap&&!late&&(v===2||RV.tap.open)&&(r.tapN|0)<CA.tap.maxChain){
  r.tapPk=tapEval(r,b,obs,goalX,true);
  if(r.tapPk&&r.tapPk.out>=SWINGS.pinShot.open){CAS.fwdTap++;return 3;}
 }
 if(v===2&&!late){
  // a pass with the lane shut comes after the carry and the tap (a forward leg has to re-seat the ball for a swing play as well)
  if(!fwd&&!open&&CA.carryFirst){
   pinCarryEval(r,b,obs,goalX,tap);
   if(r.tapPk||r.pcTz!=null){v=0;if(!r.pcFwdN){r.pcFwdN=1;CAS[r.tapPk?'tapFirst':'carryFirst']++;}}
  }
  // and a pass waits a moment for its receiver to be ready, holding still (a carry would start the slide that reads as a push lane)
  if(v===2&&!recvReadyNow(pk)){
   if((r.pcRdy=(r.pcRdy||0)+dt)<CA.recv.ready.wait){if(r.pcRdy<=dt*1.5)CAS.rdyWait++;return 0;}
  }else if(v===2)CAS.rdyPass++;
 }
 if(v){
  if(v===2){
   r.catSv=pk.slide||0;r.catHold=SWINGS.pinPass.slideT;
   if(r.catSv)CAS.steer++;
   r.catPk=pk;return 2;
  }
  if(sn){r.catSv=sv;r.catSl=sl;r.catHold=SWINGS.snake.spin+SWINGS.snake.follow;}   // the snake carries the slide until it strikes, then the rod brakes
  else if(sl){r.catSv=sv;r.catSl=sl;}
  return 1;
 }
 if(fwd){
  const WK=RV.tap.work,wkOk=tap&&!open&&!r.force&&WK&&WK.on&&t>=WK.wait;
  if(late&&!r.force){
   if(r.pcRm&&r.pcTz==null&&work&&wkOk&&(r.tapPk=workTap(r,b,obs,goalX)))return 3;   // room made: roll it before any carry back in
   const fp=forwardPinPlay(r,b,obs,goalX,tap,mull);
   if(fp!=null)return fp;
   if(work&&wkOk&&(r.tapPk=workTap(r,b,obs,goalX)))return 3;        // a late hold rolls it on whatever the draw
   const mz=work&&wkOk&&(r.wkN|0)<WK.chain?tapRoomZ(r,b,obs,goalX,true):null;
   if(mz!=null){r.pcRm=1;CAS.tapRoom=(CAS.tapRoom|0)+1;return forwardPinCarry(r,b,mz);}   // jammed at the stop: out wide first
   return 0;
  }
  if(!mull&&wkOk&&workDraw(r)&&(r.tapPk=workTap(r,b,obs,goalX)))return 3;
  if(!mull&&!open&&!r.force&&r.pcWalkZ!=null&&r.pcWalkN<RV.walk.tries&&S.time>=r.pcTurnT){
   r.pcWalkN++;
   return forwardPinCarry(r,b,r.pcWalkZ);
  }
  return 0;
 }
 pinCarryEval(r,b,obs,goalX,tap);
 if(r.tapPk)return 3;
 if(tap&&r.pcTz==null&&r.pcOut<SWINGS.pinShot.open&&ttWant(r,b,t,obs,goalX,work))return 4;   // nothing opens a lane by carrying or tapping: work the ball between two men until one does
 if(tap&&r.pcTz==null&&(r.tapN|0)<CA.tap.maxChain&&r.pcOut<SWINGS.pinShot.open&&S.time>=(r.tapCd||0)){const mz=tapRoomZ(r,b,obs,goalX,false);if(mz!=null){r.pcTz=mz;if(!r.pcRm){r.pcRm=1;CAS.tapRoom=(CAS.tapRoom|0)+1;}}}   // the tap jammed at the stop: out wide first
 if(r.pcTz!=null){
  const mi=b.pinMan,cz=clamp(r.pcTz,r.pcZ0-CA.slideMax,r.pcZ0+CA.slideMax);
  r.target=clamp(cz-b.pinDz-r.baseZ[mi],-r.maxOff,r.maxOff);
  const dn=Math.sign(r.target-r.offset);
  if(dn&&r.pcDir&&dn!==r.pcDir)CAS.flip++;                          // turned round mid-carry
  if(dn)r.pcDir=dn;
 }
 return 0;
}
// the goal lanes with the aim point on the line the shot leaves on: aimAssist bends toward it, so it never pulls a judged lane back toward the middle
function pinAim(r,b,sl){
 sl=sl||0;
 const p=b.m.position,ev=shotEval(r.team,p.x,p.z),dr=(r.pcSn?SWINGS.snake:SWINGS.pinShot).slideDrift;
 ev.best={tz:p.z+(sl?dr*r.catSv:0)+Math.abs(ev.goalX-p.x)*sl,clr:ev.best.clr};
 return ev;
}
// play a pinned ball: 1 = swing started, 0 = not yet (mid-swing), -1 = the strike gate says the boot would miss
function pinFire(r,best,D,v){
 if(r.kickT>=0)return 0;
 if(v===2){
  r.target=r.offset+r.catSv/SIM.hz;
  kickRod(r,'pinPass',{x:r.catPk.x,z:r.catPk.z});
 }
 else if(r.pcSn)snakeFire(r);
 else{
  if(r.catSv)r.target=r.offset+r.catSv*AIC.catch.push.lead;       // the strike gate has to see the slide carrying on through the swing
  if(!strikeOn(r,best,'pinShot'))return -1;
  r.catAim=pinAim(r,r.pinB,r.catSl||0);
  r.aimEv=r.catAim;
  kickRod(r,'pinShot');
 }
 if(v===2)CAS.pass++;else if(r.pcSn)CAS.snake++;else CAS.shot++;
 CAW['fire:'+r.pcWhy]=(CAW['fire:'+r.pcWhy]||0)+1;
 r.catSw=true;                                                    // the rod keeps its slide speed through the swing, or stands still (aiUpdate)
 r.pkB=null;                                                      // played: the possession is over
 r.puB=r.puPh==='burst';r.puPh=null;                              // a burst keeps its speed through the swing (pushBurst)
 r.cd=D.cd*stCd(r)*aiR(r,AIC.cdSlow[0],AIC.cdSlow[1]);
 return 1;
}
// the snake from under a forward leg (shots.js shotSnakeFire, rods.js snakeStep): the ball let go with its slide, the man rolls over the top of the rod onto it from behind; swings.snake, trims and all
function snakeFire(r){
 r.target=r.offset+r.catSv/SIM.hz;
 r.catAim=pinAim(r,r.pinB,r.catSl||0);r.aimEv=r.catAim;
 pinRelease(r,false,SWINGS.snake.carry);
 kickRod(r,'snake');
}
const CAW={};   // why a catch ended
// the run-up for a free pass (r.act='run'): back off to the far side of the ball, slide at it, fire on the step whose predicted launch (kickLaunch, the pass assist) crosses the mate: the boot's corner meeting the ball off-centre turns it, not the slide
// phases: back (to the start, settled) -> run (slide, fire); r.rnS side, r.rnV slide, r.rnMan the man, r.rnTh the heading planned; the swing then holds the slide like a pin pass (catSw)
function runStart(r,best,pk){
 const FR=AIC.catch.steer.free;
 if(!freeBall(r,best)||r.force||(r.rnCd||0)>S.time||Math.abs(pk.th)<=FR.standing)return false;
 const p=(best.real||best).m.position;
 if(Math.abs(p.x-(r.kickDir>0?-F.L/2:F.L/2))<AIC.catch.steer.ownGoal)return false;
 const pl=runPlan(r,p.z,pk.th);
 if(!pl)return false;
 r.act='run';r.actT=0;r.rnPh='back';r.rnMan=pl.mi;r.rnS=pl.s;r.rnV=pl.v;r.rnTh=pk.th;r.rnPk=pk;CAS.run++;
 recvReady(r,pk.cands);
 return true;
}
// the mate to pass to when the run arrives: the one planned for, where he stands now, else the best pick now; either must still be near the heading the run was planned on and have a clear lane
function runMate(r,p){
 const FR=AIC.catch.steer.free,PS=AIC.pass,dir=r.kickDir,pl=r.rnPk,list=[];
 if(pl&&manLive(pl.rod,pl.man))list.push({rod:pl.rod,man:pl.man,x:pl.rod.x,z:pl.rod.baseZ[pl.man]+pl.rod.offset});
 const q=passPick(r,p.x,p.z,'free');if(q)list.push(q);
 for(const m of list){
  const th=Math.atan2(m.z-p.z,Math.max(1,(m.x-p.x)*dir));
  if(Math.abs(th-r.rnTh)>FR.thTol)continue;
  if(lineClr(laneObs(r.team,p.x,m.x),p.x,p.z,m.x,m.z)<PS.minClear)continue;
  return m;
 }
 return null;
}
function runEnd(r,why){
 const FR=AIC.catch.steer.free;
 CAW['run:'+why]=(CAW['run:'+why]||0)+1;
 r.act=null;r.rnPh=null;r.rnCd=S.time+FR.cd;r.target=r.offset;r.aiMan=-1;
}
// one step; 1 = the pass swing started
function runStep(r,best,D,dt){
 const FR=AIC.catch.steer.free,b=best.real||best,p=b.m.position,dir=r.kickDir,rel=(p.x-r.x)*dir;
 r.actT+=dt;r.raise=false;r.behindFlag=false;
 if(r.rnPk&&r.rnPk.rod)recvReady(r,[{rod:r.rnPk.rod,man:r.rnPk.man,z:r.rnPk.rod.baseZ[r.rnPk.man]+r.rnPk.rod.offset}]);   // the mate stays ready through the run
 if(r.actT>FR.abortT||rel<FR.relMin-0.5||rel>FR.relMax+1||b.v.length()>FR.maxBall*2||p.y>AIC.lowY||!manLive(r,r.rnMan)||Math.abs(p.x-(dir>0?-F.L/2:F.L/2))<AIC.catch.steer.ownGoal){runEnd(r,'gone');return 0;}
 const s=r.rnS,v=r.rnV,mi=r.rnMan,a=rodAcc(r);
 const os=p.z-r.baseZ[mi]-s*(v*SWINGS.pass.meet+v*v/(2*a)+FR.back);
 r.aiMan=mi;
 if(r.rnPh==='back'){
  if(Math.abs(os)>r.maxOff){runEnd(r,'room');return 0;}
  r.target=os;
  if(Math.abs(r.offset-os)<FR.settle&&Math.abs(r.slideV)<FR.settleV)r.rnPh='run';
  else return 0;
 }
 r.target=r.offset+s*v*dt;
 const pred=s*((r.baseZ[mi]+r.offset+r.slideV*SWINGS.pass.meet)-(p.z+b.v.z*SWINGS.pass.meet));   // how far past the ball the man is by the time the boot gets there
 if(pred>FR.fireMax){runEnd(r,'late');return 0;}
 const L=kickLaunch(r,b,'pass',s*v);
 if(!L||L.forward<SWINGS.passAssist.minVX||!passFaceOK(r,L.face*dir))return 0;   // not off the front of the boot yet: the pass assist skips a side clip
 const pk=runMate(r,p);
 if(!pk){runEnd(r,'mate');return 0;}
 if(Math.abs(kickLine(r,L,pk.x,pk.z,true)-pk.z)>FR.land)return 0;   // the corner too far round (a later step turns it less), or too square (it runs on to late)
 kickRod(r,'pass',{x:pk.x,z:pk.z});
 r.catSw=true;r.catSv=s*v;r.catHold=SWINGS.pass.slideT;r.catAim=null;
 r.cd=D.cd*stCd(r)*aiR(r,AIC.cdSlow[0],AIC.cdSlow[1]);
 CAS.runFire++;
 return 1;
}
// receiving a pass (CONFIG.ai.catch.recv, r.act='recv'): the rod a pass is aimed at holds a forward pin pose while it is in flight, with the man on the ball's line, so the ball is pinned under the leg where the front pin holds it (rel -0.8)
// and the catch plays it; armed by kickRod for every pass (recvArm), over when it is pinned, taken, through, or the flight is over
function recvArm(from,aim){
 const RV=AIC.catch.recv;
 if(!RV||!RV.on)return;
 let rx=null;
 for(const q of rods)if(q.team===from.team&&q!==from&&Math.abs(q.x-aim.x)<0.5){rx=q;break;}
 if(rx){rx.rvT0=S.time;rx.rvFl=Math.abs(rx.x-from.x)/kickStyleCfg(from).v;rx.rvUntil=S.time+rx.rvFl+RV.pad+RV.grace;rx.rvZ=aim.z;rx.rvReady=false;rx.rvRestT=0;}
}
// a holder looking at passing gets the mates it could pass to ready, on the lane it is looking at: the pose up and a man on it, held while it keeps looking (RV.ready.hold)
function recvReady(from,cands){
 const RV=AIC.catch.recv,RD=RV.ready;
 if(!RV.on||!RD.on||!cands)return;
 for(const c of cands){
  const q=c.rod;
  if(!q||q===from||q.team!==from.team||RV.roles.indexOf(q.role)<0||isUserRod(q))continue;
  if(((q.rvUntil||0)>S.time&&!q.rvReady)||(q.rvCd||0)>S.time)continue;   // a pass is already on its way to him, or he could not get onto a lane a moment ago
  q.rvReady=true;q.rvUntil=S.time+RD.hold;q.rvZ=c.z;q.rvFl=RD.wait;q.rvLaneT=S.time;
 }
}
// the ball lies in reach of another rod of the team (its foot or its heel): the team has it to play, whoever touched it last
function recvOwn(r,p){
 const RD=AIC.catch.recv.ready;
 if(!RD.feet)return false;
 for(const h of rods){
  if(h.team!==r.team)continue;
  const rel=(p.x-h.x)*h.kickDir;
  if(rel>=RD.ownBack&&rel<=RD.ownFront)return true;
 }
 return false;
}
// the team has the ball behind this rod: the rod stands ready for it, the pose up and a man on the ball's lane, instead of being left raised; at any speed, a pass is pinged fast
// a lane a holder is looking at (recvReady) keeps its say; a human on the team holding finesse and kick (recvAsk) gets it ready for any ball coming up at it, whoever touched it last, straight after a kick that let it go
function recvPossess(r,best){
 const RV=AIC.catch.recv,RD=RV.ready,PS=AIC.pass;
 if(!RV.on||!RD.on||RV.roles.indexOf(r.role)<0||r.force||((r.rvUntil||0)>S.time&&!r.rvReady))return;
 const b=best.real||best,p=b.m.position,ahead=(r.x-p.x)*r.kickDir;
 const ask=recvAsk(r.team)&&b.v.x*r.kickDir>=RD.trackV;
 if(!ask&&(!RD.possession||(r.rvCd||0)>S.time))return;
 if(ahead<PS.minAhead||ahead>RD.reach||p.y>(ask?RV.maxY:AIC.lowY))return;
 if(!ask&&(b.v.x*r.kickDir<-RD.awayV||(RD.maxBall>0&&b.v.length()>RD.maxBall)||(S.lastTouch!==r.team&&!recvOwn(r,p))))return;
 if(S.time-(r.rvLaneT||-9)>=RD.hold)r.rvZ=p.z;
 r.rvReady=true;r.rvUntil=S.time+RD.hold;r.rvFl=RD.wait;
}
// a human seat of this team holds finesse and kick (shots.js shotRecvAsk): its mates take a ball coming up at them
function recvAsk(t){
 const ss=S.seats;if(!ss)return false;
 for(let i=0;i<ss.length;i++)if(ss[i].team===t&&ss[i].rcvAsk)return true;
 return false;
}
// is the mate a pin pass is for ready: his pose up and a man on the lane (or nothing the holder could wait for: a rod a human holds, one busy with something else)
function recvReadyNow(pk){
 const RV=AIC.catch.recv,RD=RV.ready;
 if(!RV.on||!RD.on||!pk)return true;
 const q=pk.rod;
 if(RV.roles.indexOf(q.role)<0||isUserRod(q)||(q.act&&q.act!=='recv'))return true;
 return q.act==='recv'&&!!q.rvReady&&Math.abs(q.angle*q.kickDir-RV.angle)<RD.tol&&Math.abs(q.baseZ[pk.man]+q.offset-pk.z)<RD.zTol;
}
// a kick that is not a pass (a clearance, a shot): the mates ahead are not receiving it, they let go of the pose and go back up so it can go through; none is readied again for RD.release
function recvRelease(from){
 const RV=AIC.catch.recv,RD=RV.ready,GK=AIC.pass.gk;
 if(!RV.on||!RD.on)return;
 for(const q of rods){
  if(q.team!==from.team||q===from||!q.rvReady)continue;
  if(from.role==='GK'&&GK&&GK.on){const fb=recvBall(q);if(fb&&fb.v.x*q.kickDir>=RD.trackV&&fb.m.position.y<=RV.maxY)continue;}   // a ball is already running at it from the keeper: it takes it, a lift now would be across its path
  q.rvUntil=0;q.rvCd=S.time+RD.release;
 }
}
// the keeper has no pass and is about to kick plain: a mate standing ready ahead is given gk.readyT to get a man onto the lane (the pass is looked for again every step), then it is let go and the kick waits, at most gk.clearT more, for the mates in the lane to lift out of it
function gkHold(r,bp,speed,dt){
 const GK=AIC.pass.gk;
 let blocked=false,ready=false;
 if(GK&&GK.on&&r.role==='GK'&&!r.force&&speed<=GK.maxBall){
  for(const q of rods){
   const ahead=(q.x-r.x)*r.kickDir;
   if(q.team!==r.team||ahead<=0||ahead>GK.reach||isUserRod(q))continue;
   if(q.act==='recv'&&q.rvReady)ready=true;
   if(q.angle*q.kickDir>GK.clearA&&inLaneZ(q,bp.z,GK.laneZ))blocked=true;
  }
 }
 if(!blocked&&!ready){r.gkWaitT=0;r.gkClearT=0;return false;}
 if(ready&&(r.gkWaitT=(r.gkWaitT||0)+dt)<GK.readyT){r.passEvT=0;return true;}
 if(!blocked)return false;
 recvRelease(r);
 return(r.gkClearT=(r.gkClearT||0)+dt)<GK.clearT;
}
function recvEnd(r,why){
 CAW['recv:'+why]=(CAW['recv:'+why]||0)+1;
 if(!r.pinB){r.pinOn=false;r.pinPose=false;r.pinA=null;}
 r.act=null;r.rvUntil=0;r.rvReady=false;r.rvRestT=0;r.aiMan=-1;
 if(why==='reach')r.rvCd=S.time+AIC.catch.recv.ready.cd;
}
// the ball a pass in flight toward this rod: the one coming at it fastest from behind
function recvBall(r){
 let bb=null,bv=1;const to=AIC.catch.recv.angle>0?SHOT.pin.fwdFront:0;   // a forward pose takes the ball once it has rolled under the man to the foot
 for(const b of S.balls){if(b.scored)continue;const vf=b.v.x*r.kickDir,rel=(b.m.position.x-r.x)*r.kickDir;if(rel<to&&vf>bv){bv=vf;bb=b;}}
 return bb;
}
function recvStart(r){
 const RV=AIC.catch.recv;
 if(!RV||!RV.on||RV.roles.indexOf(r.role)<0||r.force||(r.rvUntil||0)<=S.time)return false;
 r.act='recv';r.actT=0;r.rvMan=-1;CAS.recv++;
 return true;
}
// a ball the leg has just stopped dead (the front touch kills a pass in one step): slow and against the leg, inside the pin's window, its centre under a foot, so the pin takes it on the next physics step
function recvRest(r){
 const P=SHOT.pin,fwd=AIC.catch.recv.angle>0;
 for(const b of S.balls){
  if(b.scored||b.pinR)continue;
  const p=b.m.position,rel=(p.x-r.x)*r.kickDir;
  if(!(fwd?rel>P.fwdBack&&rel<P.fwdFront:rel>P.back&&rel<P.front)||p.y>BALL_R+P.yTol||Math.hypot(b.v.x,b.v.z-r.vz)>P.capV)continue;
  for(let i=0;i<r.baseZ.length;i++)if(manLive(r,i)&&Math.abs(p.z-(r.baseZ[i]+r.offset))<=FOOT_BOX.z)return true;   // off his line the pin never takes it (catch.under does)
 }
 return false;
}
// one frame; the pose and the man are the action's; a pinned ball goes to the catch's hold. Until the pass has been struck (grace) the man waits where the pass was aimed
function recvStep(r,best,D,dt){
 const RV=AIC.catch.recv,dir=r.kickDir,zl=F.W/2-BALL_R,since=S.time-r.rvT0;
 r.actT+=dt;r.raise=false;r.behindFlag=false;
 if(r.force){recvEnd(r,'force');return;}                              // the whistle is close: the dead-ball push plays it
 if(r.pinB){CAS.recvPin++;r.act='catch';r.catPh='front';r.catT=0;r.rvUntil=0;r.rvReady=false;return;}
 const b=recvBall(r),late=!!b&&-(b.m.position.x-r.x)*dir<=b.v.x*dir*RV.liftT;   // late: the ball is closer than a lift takes, so the pose stays until it has arrived
 if(r.rvReady&&b&&b.v.x*dir>=RV.ready.trackV&&b.m.position.y<=RV.maxY)r.rvUntil=Math.max(r.rvUntil||0,S.time+RV.ready.arrive);
 if((r.rvUntil||0)<=S.time){recvEnd(r,r.rvReady?'idle':'time');return;}
 if(r.rvReady){                                                       // no pass yet: pose up, the man on the lane the holder is looking at, or on the line of a ball already coming at it
  let za=r.rvZ,tAr=RV.ready.reachT;
  const run=b&&b.v.x*dir>=RV.ready.trackV&&b.m.position.y<=RV.maxY;
  if(run){tAr=Math.max(0,-(b.m.position.x-r.x)*dir/Math.max(b.v.x*dir,5));za=b.m.position.z+b.v.z*tAr;}
  const m=catchMan(r,clamp(za,-zl,zl),tAr);
  if(m){r.rvMan=m.i;r.rvO=m.o;}
  if(r.rvMan<0){recvEnd(r,'reach');return;}
  const o=clamp(r.rvO,-r.maxOff,r.maxOff);
  r.aiMan=r.rvMan;r.target=!run&&AIC.calm.ready&&S.time-(r.rvLaneT||-9)>=RV.ready.hold?calmGo(r,o,dt):o;   // standing ready for a team ball far off is calm; a lane the holder looks at, or a ball on its way, is taken at once
  r.pinOn=true;r.pinPose=true;r.pinA=RV.angle*dir;
  return;
 }
 let za=r.rvZ,tAr=r.rvFl||0.3;
 if(b){
  const p=b.m.position,rel=(p.x-r.x)*dir,vf=b.v.x*dir;
  if(since>=RV.grace&&S.lastTouch!==r.team){recvEnd(r,'taken');return;}
  if(p.y>RV.maxY&&!late){recvEnd(r,'through');return;}
  tAr=Math.max(0,-rel/Math.max(vf,5));za=p.z+b.v.z*tAr;
 }else if(since>=RV.grace){
  if(!recvRest(r)||S.time-(r.rvRestT||(r.rvRestT=S.time))>=RV.rest){recvEnd(r,'through');return;}
  r.target=r.offset;r.pinOn=true;r.pinPose=true;r.pinA=RV.angle*dir;   // stopped against the leg: held for the pin
  return;
 }
 const m=catchMan(r,clamp(za,-zl,zl),tAr);
 if(m){r.rvMan=m.i;r.rvO=m.o;}
 if(r.rvMan<0){recvEnd(r,'reach');return;}
 r.aiMan=r.rvMan;r.target=clamp(r.rvO,-r.maxOff,r.maxOff);
 r.pinOn=true;r.pinPose=true;r.pinA=RV.angle*dir;
}
// a ball held under a FORWARD leg (the receiving pose) is behind the foot: a swing would sweep the boot back through it, or miss it. It is carried and tapped as it is; to play it with a swing it is let go and retrieve re-pins it from behind
function reseat(r){
 CAS.reseat++;
 if(r.pinB&&AIC.catch.fetch.on&&r.pinB.pinDx>AIC.catch.fetch.aheadMin){aheadStart(r);return;}   // held ahead of the rod, not under it: the man slides away, lowers and comes back to it
 if(AIC.catch.recv.lift.on){fliftStart(r,'retrieve');return;}
 reseatGo(r);
}
function reseatGo(r){
 const RV=AIC.catch.recv;
 catchEnd(r,0,'reseat');
 r.act='retrieve';r.actT=0;r.retDir=0;r.retZ=null;r.retMan=-1;BGS.retEnter++;
 r.retFl=RV.lift.on&&r.angle*r.kickDir>RV.fwdMin;r.retKnow=S.time+RV.lift.know;   // the leg stays up while the man steps clear; the rod just held the ball, so it reads the real one
 retrievePhase(r,'side');
}
// leaving a forward pin (catPh 'flift', recv.lift): the leg turns up and forward and the pin lets go by itself; the ball stays put after a re-seat (braked first) or leaves at carryOut of a tap's slide
function fliftStart(r,next){
 r.catPh='flift';r.catT=0;r.flNext=next;r.flMan=r.aiMan;CAS.fwdLift++;
}
function fliftStep(r){
 const CA=AIC.catch,FL=CA.recv.lift,dir=r.kickDir,tap=r.flNext==='tap';
 r.pinOn=true;r.pinPose=true;r.aiMan=r.flMan;
 if(r.pinB){
  if(r.catT>FL.abortT){pinRelease(r);}                              // it never let go: the old way
  else{
   r.target=tap?clamp(r.offset+r.tapS*CA.tap.run,-r.maxOff,r.maxOff):r.offset;
   if(!tap&&Math.abs(r.slideV)>FL.restV)r.pinA=r.angle;             // still sliding: hold the pose until it has stopped
   else r.pinA=FL.angle*dir;
   return;
  }
 }
 r.target=r.offset;r.pinA=FL.angle*dir;
 if(r.angle*dir<FL.done&&r.catT<=FL.abortT)return;
 if(tap)tapSide(r,false);else if(r.flNext==='hit')hitGo(r);else reseatGo(r);
}
function catchEnd(r,cd,why){
 if(why)CAW[why]=(CAW[why]||0)+1;
 if(r.tapPend){CAS.tapFail++;r.tapPend=false;}                    // a tap that never ended in a pin
 if(r.ttOn){r.ttOn=false;r.ttPh=null;r.ttCd=S.time+AIC.catch.tictac.cd;}
 if(r.catPh==='under')r.unCd=S.time+AIC.catch.under.cd;
 if(r.pinB)pinRelease(r);
 r.pinOn=false;r.pinPose=false;r.pinA=null;r.pinFwd=false;r.ftPh=null;r.puPh=null;r.unPh=null;r.spK=false;
 r.act=null;r.catPh=null;r.catMan=-1;r.catCd=cd||0;
 r.tapN=0;r.wkN=0;r.tapWk=false;r.tapPk=null;r.catCush=false;r.catDeep=false;r.tapF=false;r.catFwd=false;r.rvRestT=0;r.hPh=null;r.tapHit=false;
 r.dgPh=null;r.dgPk=null;
 r.aiMan=-1;                                                      // free the man-index hysteresis for the ordinary re-pick
}
// the man that can stand under a ball arriving at za in tAr s, and the slide offset that does it; null if none can
const _cm={i:-1,o:0};
function catchMan(r,za,tAr){
 const CA=AIC.catch,sp=rodTopV(r)*CA.slideUse;
 let be=1e9;_cm.i=-1;
 for(let i=0;i<r.baseZ.length;i++){
  if(!manLive(r,i))continue;
  const o=clamp(za-r.baseZ[i],-r.maxOff,r.maxOff),e=Math.abs(za-(r.baseZ[i]+o));
  if(e>CA.zTol||Math.abs(o-r.offset)>sp*tAr+CA.zTol)continue;
  if(e<be){be=e;_cm.i=i;_cm.o=o;}
 }
 return _cm.i<0?null:_cm;
}
// tap: a neighbouring man the held ball could be sent to, and the way forward from where it will end up (the receiving man drifts along with it): {j,s,out} or null
// any: a work tap (catch.recv.tap.work): the neighbour with the best lane takes it, open or not; free: slide room toward him not asked (tapRoomZ)
function tapEval(r,b,obs,goalX,walk,any,free){
 const CA=AIC.catch,TP=CA.tap,p=b.m.position,mi=b.pinMan,zl=F.W/2-BALL_R-1;
 const fb=r.angle*r.kickDir>CA.recv.fwdMin?TP.fwd:null;              // a forward leg holds the ball further back and nearer the pivot
 if(!TP||!TP.on||S.time<(r.tapCd||0)||TP.roles.indexOf(r.role)<0||(fb?(b.pinDx<fb.min||b.pinDx>SHOT.pin.fwdFront):((b.pinDx<TP.relMin||b.pinDx>TP.relMax)&&!(TP.deep&&TP.deep.on&&b.pinDx>=TP.deep.min&&b.pinDx<=TP.deep.max))))return null;
 if((walk||any)&&(!CA.side.on||footAngle(b.pinDx,b.pinDx>CA.side.aheadMin)==null))return null;
 const here=walk?pinOutlet(r,p.x,p.z,obs,goalX,0):0;
 let best=null;
 for(let s=-1;s<=1;s+=2){
  const j=mi+s;
  if(j<0||j>=r.baseZ.length||!manLive(r,j))continue;
  const zB=r.baseZ[j]+r.offset,d=(zB-p.z)*s;
  if(d<TP.minD||d>TP.maxD||(!free&&(s>0?r.maxOff-r.offset:r.offset+r.maxOff)<TP.room))continue;
  const z=clamp(zB+s*TP.drift,-zl,zl),out=pinOutlet(r,p.x,z,obs,goalX,0);
  const progress=walk&&(Math.abs(p.z)-Math.abs(z)>=CA.recv.walk.centreGain||
    (out>=laneMin(r)&&out-here>=CA.recv.walk.laneGain));
  if((out>=SWINGS.pinShot.open||progress||any)&&(!best||out>best.out))best={j:j,s:s,out:out,work:!!any&&out<SWINGS.pinShot.open&&!progress};
 }
 return best;
}
// a forward hold with nothing to play rolls the ball to a neighbour's forward foot (catch.recv.tap.work): the defence has to move, and the ball never sits long enough to die
function workTap(r,b,obs,goalX){
 const W=AIC.catch.recv.tap.work;
 if(!W||!W.on||!AIC.catch.recv.tap.on||(r.wkN|0)>=W.chain)return null;
 return tapEval(r,b,obs,goalX,false,true);
}
// a tap refused only for slide room toward the neighbour (the rod at its stop): the ball z to carry it out to first (catch.tap.make); null = none
function tapRoomZ(r,b,obs,goalX,any){
 const TP=AIC.catch.tap,pk=TP.make?tapEval(r,b,obs,goalX,false,any,true):null;
 if(!pk)return null;
 const room=pk.s>0?r.maxOff-r.offset:r.offset+r.maxOff,back=pk.s>0?r.offset+r.maxOff:r.maxOff-r.offset,need=TP.room+TP.make-room;
 return room<TP.room&&back>=need?b.m.position.z-pk.s*need:null;
}
// once a hold: whether a stuck forward hold works the ball with taps before the walk
function workDraw(r){
 const W=AIC.catch.recv.tap.work;
 if(r.wkRoll==null){const u=typeof W.share==='number'?W.share:W.share[teamDiff(r.team)];r.wkRoll=u!=null&&rngAi(r.idx)()<u;}
 return r.wkRoll;
}
function tapStart(r){
 const pk=r.tapPk,RV=AIC.catch.recv,b=r.pinB;r.tapPk=null;
 r.catT=0;r.tapS=pk.s;r.tapJ=pk.j;r.tapWk=!!pk.work;
 if(b&&hitOk(r,b)){hitStart(r,b);return;}                            // the man's side knocks it along the row
 r.catPh='tap';
 r.tapF=!!(RV.lift.on&&b&&r.angle*r.kickDir>RV.fwdMin);             // under a forward leg: it lets go by turning up
}
// the ball is away: the rod brakes and the receiving man takes it as a side catch
function tapSide(r,deep){
 r.pinOn=false;r.tapF=false;r.catFwd=!!r.tapAhead;r.tapAhead=false;   // the receiver pins it as usual (shot-ready), or under a forward leg when it rolls ahead of the rod; the pose is let go by the side phase's next frame: dropping it now would swing the boot forward through the ball
 r.target=r.offset;
 r.catPh='side';r.catMan=r.tapJ;r.catSg=r.tapS;r.catCush=false;r.catT=0;r.tapPend=true;CAS.tap++;r.tbEv=0;r.catDeep=deep;
 r.spK=false;r.spRl=null;r.spEv=0;                                   // side.play: drawn afresh for this roll
 if(r.tapWk){r.wkN=(r.wkN|0)+1;CAS.fwdWork++;}else r.tapN=(r.tapN|0)+1;   // a work tap has its own chain (recv.tap.work.chain)
}
// one frame of the tap: the rod runs along the row with the ball still pinned, lets go at speed (it leaves at carryOut of the slide), brakes, and the receiving man takes it as a side catch
function tapStep(r,best){
 const CA=AIC.catch,TP=CA.tap,b=r.pinB,s=r.tapS;
 if(b&&!r.force&&r.catT>TP.abortT)r.tapCd=S.time+TP.failCd;         // it never got up to speed: the next pin plays something else
 if(!b||r.force||r.catT>TP.abortT){catchEnd(r,CA.cd,!b?'tap:lost':r.force?'tap:force':'tap:time');return;}
 r.pinOn=true;r.pinPose=true;r.pinA=r.angle;r.aiMan=b.pinMan;
 r.target=clamp(r.offset+s*TP.run,-r.maxOff,r.maxOff);
 if(r.slideV*s<TP.releaseV*pinCarryV(r))return;
 const ahead=b.pinDx>CA.side.aheadMin;                                 // held ahead of the rod (a fetch): the leg is already clear of it, so it lets go as it is and the next man takes it under a forward leg
 if(r.tapF&&!ahead){fliftStart(r,'tap');return;}                    // the leg turns up and the pin lets go while the rod runs on
 const deep=b.pinDx<CA.side.back;
 r.tapAhead=ahead;
 pinRelease(r);
 tapSide(r,deep);
}
// hit: the tap proper (CONFIG.ai.catch.hit). The man's SIDE knocks a ball along the row to a neighbour, from whatever depth the foot reaches it: the leg turns, forward or back, to the angle that puts the foot box's face on the ball
// the angle (rod-local) that centres the foot box's face on a ball rel ahead of the rod, null if it cannot be squared within `fit` of the face
function hitAngle(rel){
 let best=0,bs=1e9;
 for(let a=-1.3;a<=1.3;a+=0.02){
  const sa=Math.sin(a),ca=Math.cos(a),fx=sa*ARM*FOOT_T,fy=ROD_H-ca*ARM*FOOT_T,bcx=fx+FOOT_BOX_OFF.x*sa+FOOT_BOX_OFF.y*ca,bcy=fy-FOOT_BOX_OFF.x*ca+FOOT_BOX_OFF.y*sa;
  const dx=rel-bcx,dy=BALL_R-bcy,lx=dx*sa-dy*ca,u=dx*ca+dy*sa,sc=Math.max(Math.abs(lx)/FOOT_BOX.x,Math.abs(u)/footHalfW(lx,u));
  if(sc<bs){bs=sc;best=a;}
 }
 return bs<=AIC.catch.hit.fit?best:null;
}
// z the man stands at to run at a ball bz (the neighbour is on the s side): off it by the foot's reach and the run-up
function hitStand(r,mi,bz,s){
 const HT=AIC.catch.hit;
 return bz-s*(FOOT_BOX.z+BALL_R+AIC.clearMargin+HT.pad+HT.runUp)-r.baseZ[mi];
}
// room to step off the ball and run at it, with the neighbour still clear of it where the man stands (the rod carries him toward it)
function hitFits(r,mi,j,s,bz){
 const HT=AIC.catch.hit,cz=FOOT_BOX.z+BALL_R+AIC.clearMargin+HT.pad,o0=hitStand(r,mi,bz,s),o1=bz-s*(FOOT_BOX.z+BALL_R)-r.baseZ[mi]+s*HT.brakeD;
 return Math.abs(o0)<=r.maxOff&&Math.abs(o1)<=r.maxOff&&(r.baseZ[j]+o0-bz)*s>=cz+HT.jGap;
}
// is this held ball one to knock along the row with the side: at a depth the neighbour can take it and the foot reaches, room to step off and run at it; then by chance
function hitOk(r,b){
 const CA=AIC.catch,HT=CA.hit;
 if(!HT||!HT.on||HT.roles.indexOf(r.role)<0)return false;
 const p=b.m.position,rel=b.pinDx,s=r.tapS,mi=b.pinMan;
 if(r.angle*r.kickDir>CA.recv.fwdMin&&rel<CA.side.aheadMin&&!CA.recv.lift.on)return false;   // flush under a forward leg it can only be let go by turning up
 let ok=false;
 for(const bd of HT.bands)if(rel>=bd[0]&&rel<=bd[1])ok=true;
 if(!ok||hitAngle(rel)==null||!hitFits(r,mi,r.tapJ,s,p.z))return false;
 return rngAi(r.idx)()<HT.share;
}
function hitStart(r,b){
 const CA=AIC.catch;
 r.hMan=b.pinMan;r.hA=null;r.hDeep=b.pinDx<CA.side.back;r.hAhead=b.pinDx>CA.side.aheadMin;r.tapHit=true;r.hUp=false;CAS.hit++;
 if(r.angle*r.kickDir>CA.recv.fwdMin&&!r.hAhead){fliftStart(r,'hit');return;}   // flush under a forward leg: it lets go by turning up
 r.catPh='hit';r.hPh='rest';r.hT=0;
}
// the leg is up and the ball let go at rest: the man steps off it
function hitGo(r){r.catPh='hit';r.hPh='clear';r.hT=0;}
// a loose ball lying at rest between two men with no shot open is knocked to the neighbour whose lane is open, or worked as a tic-tac (also one against a foot where no pin reaches); decided once a LS.every
// own: retrieve's unpinnable ball, the leg already up over it: a man on it steps off with the leg up, and an open shot leaves it to the kick only past retrieve.ctl
function hitLoose(r,best,own){
 const CA=AIC.catch,HT=CA.hit,LS=HT.loose,rb=best.real||best,p=rb.m.position,dir=r.kickDir,rel=(p.x-r.x)*dir,gx=dir>0?F.L/2:-F.L/2,cz=FOOT_BOX.z+BALL_R+AIC.clearMargin+HT.pad,zl=F.W/2-BALL_R-1;
 if(!HT.on||!LS||!LS.on||HT.roles.indexOf(r.role)<0||(!own&&(r.htT||0)>S.time)||p.y>=AIC.lowY||rb.v.length()>LS.maxV||hitAngle(rel)==null)return false;
 let band=false;
 for(const bd of HT.bands)if(rel>=bd[0]&&rel<=bd[1])band=true;      // the plain hit: a depth the neighbour can catch it at; the tic-tac works any depth the foot squares
 const FE=CA.fetch,fetchable=FE&&FE.on&&FE.roles.indexOf(r.role)>=0&&rel>=FE.near&&rel<=SHOT.pin.fwdFront;
 let lo=-1,on=false;
 for(let i=0;i<r.baseZ.length;i++){
  if(!manLive(r,i))return false;                                    // a man gone: the row is not what the lanes assume
  const z=r.baseZ[i]+r.offset;
  if(Math.abs(p.z-z)<cz)on=true;
  if(z<p.z)lo=i;
 }
 if(on&&!own&&(fetchable||rel<0))return false;                       // a man on it: the fetch's ahead, the retrieve's behind
 if(lo<0||lo>=r.baseZ.length-1)return false;                         // it lies outside the men: nobody to send it to
 const obs=laneObs(r.team,p.x,gx,SWINGS.shoot.v);
 if(pinOutlet(r,p.x,p.z,obs,gx,0)>=SWINGS.pinShot.open&&(!own||rngAi(r.idx)()>=AIC.retrieve.ctl))return false;   // a shot is open where it lies: that is the kick's
 let bs=null;
 for(let s=-1;s<=1;s+=2){
  const mi=s>0?lo:lo+1,j=mi+s;
  if((on&&!own)||!band||!hitFits(r,mi,j,s,p.z))continue;
  const out=pinOutlet(r,p.x,clamp(r.baseZ[j]+hitStand(r,mi,p.z,s)+s*CA.tap.drift,-zl,zl),obs,gx,0);
  if(out>=SWINGS.pinShot.open&&(!bs||out>bs.out))bs={mi,j,s,out};
 }
 const tp=ttLoose(r)?ttPick(r,p,rel,[[lo,1],[lo+1,-1]],obs,gx):null;   // the pair it lies between, worked as a tic-tac
 if(!bs&&!tp)return false;
 r.htT=S.time+LS.every;
 if(!own&&rngAi(r.idx)()>=LS.share)return false;
 const tt=!!tp&&(!bs||rngAi(r.idx)()<AIC.catch.tictac.share);
 r.tapN=0;r.pinA=r.angle;r.catFwd=false;
 if(tt){r.ttPk=tp;ttStart(r,true);r.hUp=on&&!own;if(r.hUp)CAS.ttFoot=(CAS.ttFoot||0)+1;return true;}
 r.tapS=bs.s;r.tapJ=bs.j;r.hMan=bs.mi;r.hA=null;r.hDeep=rel<CA.side.back;r.hAhead=rel>CA.side.aheadMin;r.tapHit=true;r.hUp=false;r.hPh='clear';r.hT=0;
 CAS.hitLoose++;
 return true;
}
// one frame of a hit; phases (r.hPh): rest (the slide stops and the ball is let go at rest) -> clear (the man steps off it, away from the neighbour) -> aim (the leg turns to square the foot onto it) -> run (he slides into it)
// -> out (the rod brakes while the ball leaves; once it is clear the neighbour takes it as a side catch)
function hitStep(r,best){
 const CA=AIC.catch,HT=CA.hit,dir=r.kickDir,dt=1/SIM.hz,rb=best.real||best,p=rb.m.position,s=r.tapS,mi=r.hMan,rel=(p.x-r.x)*dir,cz=FOOT_BOX.z+BALL_R+AIC.clearMargin+HT.pad;
 const gap=(p.z-(r.baseZ[mi]+r.offset))*s,sp=Math.hypot(rb.v.x,rb.v.z),oc=clamp(hitStand(r,mi,p.z,s),-r.maxOff,r.maxOff),lo=HT.bands[0][0]-1,hi=HT.bands[HT.bands.length-1][1]+1;
 let why=null;
 r.hT+=dt;
 if(rb.scored)why='scored';else if(p.y>AIC.lowY)why='lifted';else if(r.force)why='force';else if(r.catT>HT.abortT)why='time';
 else if(r.hPh==='rest'&&!r.pinB)why='lost';
 else if((r.hPh==='clear'||r.hPh==='aim')&&(sp>HT.bailV||rel<lo||rel>hi))why='moved';
 else if((r.hPh==='clear'||r.hPh==='aim')&&Math.abs(hitStand(r,mi,p.z,s))>r.maxOff)why='room';
 if(why){catchEnd(r,CA.cd,'hit:'+why);return;}
 r.aiMan=mi;r.pinFwd=false;
 if(r.hPh==='rest'){                                               // still pinned: the slide stops, then it is let go at rest
  r.pinOn=true;r.pinPose=true;r.pinA=r.angle;r.target=r.offset;
  if(Math.abs(r.slideV)>HT.restV&&r.hT<HT.restT)return;
  pinRelease(r);r.hPh='clear';r.hT=0;
 }
 r.pinOn=false;r.pinPose=true;                                     // the leg holds where it is until it is turned
 if(r.hPh==='clear'){
  if(r.hUp&&inLaneZ(r,p.z,cz)){                                      // a ball lying against a foot: the leg goes up away from it before any man slides off it
   const la=(rel>0?-1:1)*HT.loose.lift;
   r.pinA=la*dir;r.target=r.angle*dir*Math.sign(la)>=HT.loose.liftGo?oc:r.offset;
   return;
  }
  r.target=oc;
  if(gap<cz)return;
  r.hA=hitAngle(rel);
  if(r.hA==null){catchEnd(r,CA.cd,'hit:reach');return;}
  r.hPh='aim';r.hT=0;
 }
 if(r.hPh==='aim'){
  r.pinA=r.hA*dir;r.target=oc;
  if((Math.abs(r.angle-r.pinA)>HT.tolA||Math.abs(r.angVel)>HT.tolW||Math.abs(r.offset-oc)>HT.tolZ||Math.abs(r.slideV)>HT.restV)&&r.hT<HT.aimT)return;
  r.hPh='run';r.hT=0;
 }
 if(r.hPh==='run'){
  r.pinA=r.hA*dir;r.target=clamp(r.offset+s*HT.runV*dt,-r.maxOff,r.maxOff);
  if(gap<=FOOT_BOX.z+BALL_R+HT.contact&&rb.v.z*s>HT.hitV){r.hPh='out';r.hT=0;CAS.hitHit++;}
  else{if(r.hT>HT.runT)catchEnd(r,CA.cd,'hit:miss');return;}
 }
 r.pinA=r.hA*dir;r.target=r.offset;                                // out: the rod brakes and the ball leaves
 if(gap>=cz+HT.clearOut||r.hT>HT.outT){
  if(rb.v.z*s<HT.hitV*0.5){catchEnd(r,CA.cd,'hit:stuck');return;}
  if(r.ttOn){ttGo(r,rb);return;}                                    // the first touch of a tic-tac: the neighbour bounces it back, not catches it
  r.tapAhead=r.hAhead;CAS.hitSent++;tapSide(r,r.hDeep);
 }
}
// --- drag (CONFIG.ai.catch.drag) ---
// a depth the side of a foot squares onto: the tic-tac's (ttPick)
function dragDepth(rel){return rel>=SHOT.pin.back&&rel<=SHOT.pin.fwdFront&&hitAngle(rel)!=null;}
// a share given as a number or by difficulty
function dragU(v,r){return typeof v==='number'?v:v[teamDiff(r.team)];}
// the way a ball at (x,z) is dragged along the row and the lane where it ends up: {s,z,out,mi} (z: dist plus the roll-on while the leg goes back); men[0] / men[1] push it toward -z / +z
// the side with the better lane; with need only one whose lane opens (prep, gain); null if none
function dragEval(r,x,z0,men,need){
 const DG=AIC.catch.drag,gx=r.kickDir>0?F.L/2:-F.L/2,zl=F.W/2-BALL_R-1,cz=FOOT_BOX.z+BALL_R+AIC.clearMargin+DG.pad;
 const obs=laneObs(r.team,x,gx,SWINGS.shoot.v),lane=z=>r.role==='ATT'?pinOutlet(r,x,z,obs,gx,0):fwdClr(r.team,x,z,0,SWINGS.shoot.v);
 const min=need?Math.max(SWINGS.shoot.open+DG.prep,lane(z0)+DG.gain):-Infinity;
 let best=null;
 for(let s=-1;s<=1;s+=2){
  const mi=men[s>0?1:0],z=z0+s*(DG.dist+DG.dragV*DG.rollT);
  if(mi<0||mi>=r.baseZ.length||!manLive(r,mi)||Math.abs(z)>zl||Math.abs(z0-s*cz-r.baseZ[mi])>r.maxOff||Math.abs(z-r.baseZ[mi])>r.maxOff-SWINGS.shoot.aim.max)continue;   // room to stand off it, and to get onto it at the end
  const out=lane(z);
  if(out>=min&&(!best||out>best.out))best={s,z,out,mi};
 }
 return best;
}
// a held ball with no shot open may be dragged: drawn once a hold (drag.lane: only while a side opens a lane)
function dragWant(r,b,t){
 const CA=AIC.catch,DG=CA.drag,rel=b.pinDx;
 if(!DG||!DG.on||DG.roles.indexOf(r.role)<0||t<DG.minHold||r.force||(r.dgCd||0)>S.time)return false;
 if(r.angle*r.kickDir>CA.recv.fwdMin&&rel<CA.side.aheadMin||!dragDepth(rel))return false;   // flush under a forward leg it is let go only by turning up
 if(r.dgRoll==null){const u=dragU(DG.share,r);r.dgRoll=u!=null&&rngAi(r.idx)()<u;}
 return !!r.dgRoll&&!!(r.dgPk=dragEval(r,b.m.position.x,b.m.position.z,[b.pinMan,b.pinMan],DG.lane));
}
// a loose (unpinned) ball in tic-tac range with no shot open where it lies: the nearest man that can stand off it on the side it goes from drags it (drag.loose), drawn once a loose.every
function dragLoose(r,best){
 const CA=AIC.catch,DG=CA.drag,LO=DG&&DG.loose,rb=best.real||best,p=rb.m.position,rel=(p.x-r.x)*r.kickDir,gx=r.kickDir>0?F.L/2:-F.L/2;
 if(!DG||!DG.on||!LO||!LO.on||DG.roles.indexOf(r.role)<0||r.force||r.pinB||(r.dgCd||0)>S.time||(r.dgLT||0)>S.time||p.y>=AIC.lowY||rb.v.length()>LO.maxV||!dragDepth(rel))return false;
 if(pinOutlet(r,p.x,p.z,laneObs(r.team,p.x,gx,SWINGS.shoot.v),gx,0)>=SWINGS.pinShot.open)return false;   // a shot is open where it lies: that is the kick's
 const cz=FOOT_BOX.z+BALL_R+AIC.clearMargin+DG.pad;
 let mn=-1,mp=-1;                                                   // the men that push it toward -z / +z: the nearest on the other side of it, or a man on it (he steps off either way)
 for(let i=0;i<r.baseZ.length;i++){
  if(!manLive(r,i))continue;
  const d=r.baseZ[i]+r.offset-p.z;
  if(d<cz&&(mp<0||d>r.baseZ[mp]+r.offset-p.z))mp=i;
  if(d>-cz&&(mn<0||d<r.baseZ[mn]+r.offset-p.z))mn=i;
 }
 const pk=dragEval(r,p.x,p.z,[mn,mp],LO.lane);
 if(!pk)return false;
 r.dgLT=S.time+LO.every;
 if(rngAi(r.idx)()>=dragU(LO.share,r))return false;
 r.dgPk=pk;dragStart(r,rb,true);CAS.dragLoose++;
 return true;
}
function dragStart(r,b,loose){
 const pk=r.dgPk;r.dgPk=null;
 r.catPh='drag';r.dgPh=loose?'clear':'rest';r.dgT=0;r.catT=0;r.dgS=pk.s;r.dgMan=pk.mi;r.dgA=null;r.dgZ0=b.m.position.z;r.dgAim=null;
 r.pinA=r.angle;r.catFwd=false;r.tapN=0;
 if(!loose)CAS.dragHold++;                                         // a loose start is counted by dragLoose
}
function dragEnd(r,why,cd){r.dgCd=S.time+AIC.catch.drag.cd;catchEnd(r,cd??AIC.catch.cd,'drag:'+why);}
// the z the man stands off the ball so the boot's corner sends it at the lane: the plain kick's aim (swings.shoot.aim)
function dragAim(r,D,x,z){
 const AM=SWINGS.shoot.aim,gx=r.kickDir>0?F.L/2:-F.L/2,dx=Math.max(8,Math.abs(gx-x)),acc=stAim(r,D.aim!=null?D.aim:0.6),gm=F.goalHalf*AIC.aimGoalZ;
 let gz=0;
 if(AIC.gapAim.gap&&r.aiIQ&&acc>=AM.minAcc){const ev=shotEval(r.team,x,z,undefined,aimCone(r));r.aimEv=ev;gz=clamp(ev.best.tz,-gm,gm);}
 return clamp(-((gz-z)/dx)*AM.gain,-AM.max,AM.max);
}
// one frame of a drag (the real ball: every phase follows a contact); phases (r.dgPh): rest (a held ball: the slide stops, the ball let go at rest) -> clear (the man steps off it, away from the way it goes)
// -> aim (the side of the foot squared on it: hitAngle) -> drag (he slides into it and pushes it along the row) -> back (the rod drops behind the ball, the leg turns back to lift) -> over (he slides onto it, the leg up) -> the plain shot from the lift
function dragStep(r,best,D){
 const CA=AIC.catch,DG=CA.drag,HT=CA.hit,dir=r.kickDir,dt=1/SIM.hz,rb=best.real||best,p=rb.m.position,s=r.dgS,mi=r.dgMan,rel=(p.x-r.x)*dir;
 const cz=FOOT_BOX.z+BALL_R+AIC.clearMargin+DG.pad,gap=(p.z-(r.baseZ[mi]+r.offset))*s,sp=Math.hypot(rb.v.x,rb.v.z),lo=CA.tictac.offMin,hi=CA.tictac.offMax;
 let why=null;
 r.dgT+=dt;
 if(rb.scored)why='scored';else if(p.y>AIC.lowY)why='lifted';else if(r.force)why='force';else if(r.catT>DG.abortT)why='time';
 else if(r.dgPh==='rest'&&!r.pinB)why='lost';else if(!manLive(r,mi))why='man';else if(rel<lo||rel>hi)why='off';
 else if((r.dgPh==='clear'||r.dgPh==='aim')&&sp>HT.bailV)why='moved';
 if(why){dragEnd(r,why);return;}
 r.aiMan=mi;r.pinFwd=false;
 if(r.dgPh==='rest'){                                              // still pinned: the slide stops, then it is let go at rest
  r.pinOn=true;r.pinPose=true;r.pinA=r.angle;r.target=r.offset;
  if(Math.abs(r.slideV)>HT.restV&&r.dgT<HT.restT)return;
  pinRelease(r);r.dgPh='clear';r.dgT=0;
 }
 r.pinOn=false;r.pinPose=true;                                     // the leg holds where it is until it is turned
 if(r.dgPh==='clear'){
  const o=p.z-s*cz-r.baseZ[mi];
  if(Math.abs(o)>r.maxOff){dragEnd(r,'room');return;}
  r.target=o;
  if(gap<cz-HT.tolZ)return;
  r.dgA=hitAngle(rel);
  if(r.dgA==null){dragEnd(r,'reach');return;}
  r.dgPh='aim';r.dgT=0;
 }
 if(r.dgPh==='aim'){
  const o=clamp(p.z-s*cz-r.baseZ[mi],-r.maxOff,r.maxOff);
  r.pinA=r.dgA*dir;r.target=o;
  if((Math.abs(r.angle-r.pinA)>HT.tolA||Math.abs(r.angVel)>HT.tolW||Math.abs(r.offset-o)>HT.tolZ||Math.abs(r.slideV)>HT.restV)&&r.dgT<HT.aimT)return;
  r.dgPh='drag';r.dgT=0;r.dgZ0=p.z;
 }
 if(r.dgPh==='drag'){                                              // a speed command that builds up over ramp: the face meets the ball softly and pushes it
  r.pinA=r.dgA*dir;r.target=clamp(r.offset+s*DG.dragV*Math.min(1,r.dgT/DG.ramp)*dt,-r.maxOff,r.maxOff);
  const moved=(p.z-r.dgZ0)*s;
  if(moved<DG.dist&&gap<cz+DG.lose&&r.dgT<DG.dragT)return;
  if(moved<DG.dist*0.5){dragEnd(r,'stuck');return;}
  r.dgPh='back';r.dgT=0;CAS.dragOn++;
 }
 const up=DG.lift*dir;
 r.pinA=DG.guard?backLimit(r,up,SHOT.pin.lerp):up;
 if(r.dgPh==='back'){                                              // the rod slides on slower than the ball, the gap opens, the leg turns back
  r.target=clamp(r.offset+s*Math.max(0,rb.v.z*s-DG.sep)*dt,-r.maxOff,r.maxOff);
  if((r.angle-up)*dir>DG.upTol){if(r.dgT>DG.backT)dragEnd(r,'held',0);return;}
  r.dgPh='over';r.dgT=0;
 }
 if(r.dgAim==null)r.dgAim=dragAim(r,D,p.x,p.z);
 const pz=p.z+rb.v.z*DG.lead+r.dgAim,o=clamp(pz-r.baseZ[mi],-r.maxOff,r.maxOff);
 if(Math.abs(pz-r.baseZ[mi]-o)>DG.alignZ){dragEnd(r,'room',0);return;}   // ended a step: the ball rolling along the row is the side catch's at once
 r.target=o;
 if(r.dgT>DG.overT){dragEnd(r,'shut',0);return;}
 if(Math.abs(r.baseZ[mi]+r.offset-pz)>DG.alignZ||r.cd>0)return;
 const shot=kickShotPlan(r,rb);
 if(!shot||shot.ev.best.clr<Math.max(DG.open,laneMin(r)))return;
 dragEnd(r,'shot');CAS.dragShot++;
 plannedKick(r,'shoot',null,shot.launch,shot.ev);
 r.cd=D.cd*stCd(r)*aiR(r,AIC.cdSlow[0],AIC.cdSlow[1]);
}
// a ball retrieve has pinned goes to the catch's hold (catchStep → pinPlay): one hold and one set of limits however the ball was caught
function retrieveHold(r){
 BGS.retEnd++;BGS.retPin++;CAS.retHold++;
 r.act='catch';r.actT=0;r.retPh=null;r.retMan=-1;r.retDir=0;r.retZ=null;r.retCd=AIC.retrieve.cd;r.retFl=false;
 r.catPh='hold';r.catT=0;r.catMan=r.pinB.pinMan;r.catFwd=false;r.tapPend=false;CAS.pin++;
 pinPlayStart(r);
}
// a ball retrieve can't pin, the boot clear above it: the catch's loose tap or tic-tac (hitLoose own) takes it, the man stepping off with the leg up
function retrieveLoose(r,best){
 if(!AIC.catch.on||!AIC.catch.roles.includes(r.role)||r.pinB||r.force||backHit(r,r.angle,r.offset)!==null||!hitLoose(r,best,true))return false;
 BGS.retEnd++;BGS.retLoose++;CAS.enter++;CAS.hit++;
 r.act='catch';r.actT=0;r.retPh=null;r.retMan=-1;r.retDir=0;r.retZ=null;r.retCd=AIC.retrieve.cd;r.retFl=false;
 r.catPh='hit';r.catT=0;r.pinOn=false;
 return true;
}
// side: the first man a ball rolling along the row runs into, if it is one to receive (CONFIG.ai.catch.side); r.catMan is that man, r.catSg the way it rolls
function sidePick(r,best){
 const SD=AIC.catch.side,p=best.m.position,v=best.v,rel=(p.x-r.x)*r.kickDir,sp=Math.abs(v.z);
 const tune=AIC.catch.byDiff[teamDiff(r.team)];
 const ahead=rel>0;                                                    // ahead of the rod it is a forward foot that comes down on it, behind a back one
 if(!SD||!SD.on||rel<SHOT.pin.back||rel>SD.fwdFront||Math.abs(v.x)>SD.maxVX||sp<SD.minV||sp>(tune?.sideV??SD.maxV)||(sp>SD.pinV&&!SD.through)||footAngle(rel,ahead)==null)return false;
 const sg=Math.sign(v.z);
 let bi=-1,bd=1e9;
 for(let i=0;i<r.baseZ.length;i++){
  if(!manLive(r,i))continue;
  const d=(r.baseZ[i]+r.offset-p.z)*sg;                           // z still to roll before it reaches this man
  if(d>=SD.near&&d<=SD.far&&d<bd){bd=d;bi=i;}
 }
 const tMin=sp>SD.maxV?(tune?.sideTMin??SD.tMin):SD.tMin;
 if(bi<0||bd/sp<tMin||bd/sp>SD.tMax)return false;
 r.catMan=bi;r.catSg=sg;r.catCush=false;r.catFwd=ahead;
 return true;
}
// is this ball taken under a forward leg (held, carried, tapped: the AI keeping it under control) or pinned as usual, ready to shoot? Not when a shot is open where it will be; the rest by chance
function takeFwd(r,bx,bz){
 const CA=AIC.catch,TK=CA.recv.take,gx=r.kickDir>0?F.L/2:-F.L/2;
 if(!TK||!TK.on||!CA.recv.on||!CA.recv.lift.on||TK.roles.indexOf(r.role)<0)return false;
 if(pinOutlet(r,bx,bz,laneObs(r.team,bx,gx,SWINGS.shoot.v),gx,0)>=SWINGS.pinShot.open)return false;
 CAS.take++;
 return rngAi(r.idx)()<TK.share;
}
// the pose angle (rod-local) at which a man's foot comes down onto a ball lying rel ahead of the rod (fwd: a forward leg, else a back one), side.topGap above it: what the pin holds (physics.js footUnder)
// null = no pose puts the foot on top of it (under the rod the shin meets it first)
const FA_R={x:0,kickDir:1,angle:0},FA_P={x:0,y:0,z:0},FA_D=[0,0];
function footAngle(rel,fwd,dz=0,y=BALL_R){
 const s=fwd?1:-1,R=BALL_R*FOOT_BOX_REACH+AIC.catch.side.topGap,st=0.03;
 FA_P.x=rel;FA_P.y=y;FA_P.z=dz;
 const gap=a=>{FA_R.angle=a;return footBoxD(FA_R,FA_P,0,FA_D)-R;};
 let m=s*1.45;                                                  // from high up, the leg is lowered until the foot reaches the ball
 while(s*m>0.25&&gap(m)>0)m-=s*st;
 if(gap(m)>0)return null;
 let lo=m+s*st,hi=m;
 for(let k=0;k<12;k++){const c=(lo+hi)/2;if(gap(c)>0)lo=c;else hi=c;}
 gap(lo);
 const down=Math.abs(dz)>FOOT_BOX.z?SHOT.pin.wallDown:SHOT.pin.down;
 return FA_D[0]>=down?lo:null;
}
// the pose angle (rod-local, negative = back; fwd: tilted forward) that holds the leg legD from a ball rel ahead of the rod: clear of it (the leg hits at BALL_R + PRAD) but inside the pin's reach,
// so the catch is the same width across the man whatever the ball's depth, and a leg that is already down never blocks it
function sideAngle(rel,fwd){
 const SD=AIC.catch.side,wy=BALL_R-ROD_H,top=fwd&&rel>=SD.aheadMin,D=top?BALL_R+PRAD+SD.topGap:SD.legD,bD=BALL_R*FOOT_BOX_REACH+SD.boxGap;
 const dist=m=>{const dx=Math.sin(m)*ARM,dy=-Math.cos(m)*ARM,t=clamp((rel*dx+wy*dy)/(ARM*ARM),0,1);return Math.hypot(rel-dx*t,BALL_R-(ROD_H+dy*t));};
 const clear=m=>dist(m)>D&&(top||(_saR.angle=m,footBoxD(_saR,_saP,0,_saN)>bD));   // a ball rolling under the man passes the foot box too
 _saP.x=rel;_saP.y=BALL_R;
 let lo=fwd?1.4:-1.4,hi=fwd?0.1:-0.2;                           // lo is tilted far from the ball, hi nearly upright (close)
 if(top){                                                       // a ball lying ahead: the leg is lowered from above until it touches the top of it, the foot sitting on it; out of its reach it stays up
  const up=AIC.catch.recv.lift.angle;
  let m=up;
  while(m>0.2&&dist(m)>D)m-=0.03;
  if(dist(m)>D)return up;
  lo=Math.min(m+0.03,up);hi=m;
 }
 for(let k=0;k<(top?8:14);k++){
  const m=(lo+hi)/2;
  if(clear(m))lo=m;else hi=m;
 }
 return (lo+hi)/2;
}
const _saR={x:0,kickDir:1,angle:0},_saP={x:0,y:0,z:0},_saN=[0,0];
// one frame of a side catch: the men up while it rolls in, the pin pose just before it arrives; once pinned, catchStep carries on from there
// it reads the real ball, not the delayed view: this is a reflex, and after a tap the view still shows the ball held. The pin judges the ball's speed against the rod's, so a quick ball (a tap) is cushioned: the rod runs along with it so it arrives slowly
function sideStep(r,best,D){
 const SD=AIC.catch.side,CA=AIC.catch,TB=CA.tap.back,dir=r.kickDir,dt=1/SIM.hz,rb=best.real||best,p=rb.m.position,v=rb.v,rel=(p.x-r.x)*dir,sp=Math.abs(v.z),sg=r.catSg,deep=r.catDeep;
 const ahead=(r.baseZ[r.catMan]+r.offset-p.z)*sg;                // z left to roll before the man (negative = rolled past)
 const bv=v.z*sg,cl=bv-r.slideV*sg;                              // the ball's speed along the roll, and how fast it closes on the man
 const front=r.catFwd?(r.tapPend?SHOT.pin.fwdFront:SD.fwdFront):SD.front;
 let why=null;
 if(rb.scored)why='scored';else if(p.y>AIC.lowY)why='lifted';else if(r.force)why='force';else if(r.catT>SD.abortT)why='time';
 else if(rel<(deep?CA.tap.deep.back:SHOT.pin.back)-1||rel>front+1||Math.abs(v.x)>SD.maxVX*2)why='off';
 else if(sp<SD.minV*0.5)why='slow';else if(ahead<-SD.passed)why='past';
 if(why){catchEnd(r,why==='past'||why==='slow'?0:CA.cd,'side:'+why);return;}   // rolled on or died: the next man (or retrieve) can have it at once
 r.aiMan=r.catMan;
 const tA=ahead/Math.max(cl,1);
 if(r.spK){sideShot(r,best,rb,D,tA);return;}
 if(sidePlay(r,best,rb,rel,ahead,cl,D))return;
 if(r.tapPend&&TB&&TB.on&&!deep&&!r.catFwd&&!r.catCush&&(r.tapN|0)<CA.tap.maxChain&&ahead-TB.contact>=TB.tMin*bv&&(r.tbEv=(r.tbEv||0)-dt)<=0){   // a tap on its way, still far enough off for the men to go down: has the receiving man's lane shut?
  r.tbEv=TB.every;
  const goalX=dir>0?F.L/2:-F.L/2;
  if(backEval(r,p,laneObs(r.team,p.x,goalX,SWINGS.shoot.v),goalX)){r.catPh='back';r.catT=0;r.tapN++;r.bkRev=false;CAS.back++;backStep(r,best);return;}
 }
 const difficulty=teamDiff(r.team),cushionV=CA.byDiff[difficulty]?.sideV??SD.cushionV;
 const quick=SD.cushion&&cl>SD.pinV&&bv<=cushionV&&bv<=rodTopV(r)+SD.pinV+SD.cushionSlack&&(sg>0?r.maxOff-r.offset:r.offset+r.maxOff)>=SD.cushionRoom;   // too quick to pin as it is, but the rod can run along with it
 if(!r.catCush&&quick&&ahead<=Math.min(SD.cushionT*Math.max(cl,1),SD.cushionD))r.catCush=true;
 r.target=r.catCush?clamp(r.offset+sg*Math.max(0,bv-SD.cushionW)*dt,-r.maxOff,r.maxOff):r.offset;   // cushioned: run along with it; else it rolls to the man
 const fa=footAngle(rel,r.catFwd);
 if(fa!=null&&(r.catCush||cl<=SD.pinV)&&tA<=SD.dropT){r.pinOn=true;r.pinPose=true;r.pinFwd=r.catFwd;r.pinA=fa*dir;}
 else catchUp(r);
}
// side.play: a tapped ball rolling to a forward leg, clear of every foot and far enough off for the leg to come down first: the receiver goes down to shoot it, or the pair works it as a tic-tac (each drawn once a roll)
function sidePlay(r,best,rb,rel,ahead,cl,D){
 const PL=AIC.catch.side.play,dt=1/SIM.hz,p=rb.m.position,cz=FOOT_BOX.z+BALL_R+AIC.clearMargin;
 if(!PL||!PL.on||!r.tapPend||!r.catFwd||(r.spEv=(r.spEv||0)-dt)>0)return false;
 r.spEv=PL.every;
 if((ahead-cz)/Math.max(cl,1)<PL.lowT)return false;
 for(let i=0;i<r.baseZ.length;i++)if(manLive(r,i)&&Math.abs(p.z-(r.baseZ[i]+r.offset))<cz)return false;   // a foot over it: coming down would hit it
 if(!r.spRl){const d=teamDiff(r.team),u=rngAi(r.idx),sh=s=>typeof s==='number'?s:s[d]||0;r.spRl=[u()<sh(PL.kick),u()<sh(PL.tt)];}
 const R=SWINGS.reach,gx=r.kickDir>0?F.L/2:-F.L/2;
 if(r.spRl[0]&&rel>R.inFrontMin&&rel<R.inFrontMax&&pinOutlet(r,p.x,r.baseZ[r.catMan]+r.offset,laneObs(r.team,p.x,gx,SWINGS.shoot.v),gx,0)>=SWINGS.shoot.open){
  r.spK=true;r.catCush=false;CAS.spKick++;
  sideShot(r,best,rb,D,ahead/Math.max(cl,1));
  return true;
 }
 if(r.spRl[1]&&ttRoll(r,best)){r.tapPend=false;r.catPh='tictac';CAS.spTt++;return true;}
 return false;
}
// the receiver down for a tapped ball: the leg waits at play.angle, the shot swings once the boot meets it face on with the lane open; shut while there is still time to go back up, the pin takes it
function sideShot(r,best,rb,D,tA){
 const SD=AIC.catch.side,PL=SD.play,dt=1/SIM.hz,p=rb.m.position,gx=r.kickDir>0?F.L/2:-F.L/2;
 r.pinOn=false;r.pinPose=true;r.pinFwd=false;r.pinA=PL.angle*r.kickDir;r.target=r.offset;
 if(r.cd<=0&&!kickBack(r,rb)){
  const shot=kickShotPlan(r,rb);
  if(shot&&shot.ev.best.clr>=Math.max(SWINGS.shoot.open,laneMin(r))&&strikeOn(r,best,'shoot')){
   r.tapPend=false;catchEnd(r,AIC.catch.cd,'side:shot');CAS.spShot++;
   plannedKick(r,'shoot',null,shot.launch,shot.ev);
   r.cd=D.cd*stCd(r)*aiR(r,AIC.cdSlow[0],AIC.cdSlow[1]);
   return;
  }
 }
 if(tA>SD.dropT+PL.lowT&&(r.spEv=(r.spEv||0)-dt)<=0){
  r.spEv=PL.every;
  if(pinOutlet(r,p.x,r.baseZ[r.catMan]+r.offset,laneObs(r.team,p.x,gx,SWINGS.shoot.v),gx,0)<SWINGS.shoot.open){r.spK=false;CAS.spBack++;}
 }
}
// the men up while the ball is on its way: back and over for a pin as usual, forward and up for a forward leg (nothing of it is near a ball that rolls under the rod)
function catchUp(r){
 const fw=r.catFwd;
 r.pinOn=false;r.pinPose=!!fw;r.pinFwd=false;r.pinA=fw?AIC.catch.recv.lift.angle*r.kickDir:null;r.raise=!fw;
}
// tap back: the ball rolling to man j has lost his lane, and the man it came from has one open where it would come back to (the rod runs along with it on the way)
function backEval(r,p,obs,goalX){
 const CA=AIC.catch,TP=CA.tap,j=r.catMan,s=r.catSg,i=j-s,zl=F.W/2-BALL_R-1;
 if(i<0||i>=r.baseZ.length||!manLive(r,i)||(p.z-(r.baseZ[i]+r.offset))*s<TP.back.clear)return false;   // nobody to go back to, or the ball is still on top of him
 if((s>0?r.offset+r.maxOff:r.maxOff-r.offset)<TP.room)return false;                                     // no slide left to run that way
 if(pinOutlet(r,p.x,clamp(r.baseZ[j]+r.offset+s*TP.drift,-zl,zl),obs,goalX,0)>=SWINGS.pinShot.open)return false;
 return pinOutlet(r,p.x,clamp(r.baseZ[i]+r.offset-s*TP.drift,-zl,zl),obs,goalX,0)>=SWINGS.pinShot.open;
}
// one frame of a tap back: the men go down once the ball is clear of the man it left, the man it is rolling to slides into it as it arrives (a down man bounces it), and once it is away and clear of him
// the man it came from takes it as a side catch
function backStep(r,best){
 const CA=AIC.catch,TB=CA.tap.back,SD=CA.side,dir=r.kickDir,dt=1/SIM.hz,rb=best.real||best,p=rb.m.position,v=rb.v,rel=(p.x-r.x)*dir,j=r.catMan,s=r.catSg,i=j-s;
 const ahead=(r.baseZ[j]+r.offset-p.z)*s,clearI=(p.z-(r.baseZ[i]+r.offset))*s>=TB.clear;
 let why=null;
 if(rb.scored)why='scored';else if(p.y>AIC.lowY)why='lifted';else if(r.force)why='force';else if(r.catT>TB.abortT)why='time';
 else if(rel<SD.back-1||rel>SD.front+1)why='off';else if(ahead<-TB.passed)why='through';
 if(why){catchEnd(r,CA.cd,'back:'+why);return;}
 r.aiMan=j;r.pinOn=false;
 r.raise=!clearI;                                                 // down only once the ball is clear of the man it left
 r.pinPose=clearI;r.pinA=clearI?Math.asin(clamp((rel-FOOT_BOX_OFF.y)/(ARM+FOOT_BOX_OFF.x),-0.95,0.95))*dir:null;   // ...with the boot square onto it (its box centred on the ball's depth): the corner of an upright boot knocks it backward
 if(v.z*s<-1)r.bkRev=true;
 if(r.bkRev&&ahead>=TB.clear){r.catPh='side';r.catMan=i;r.catSg=-s;r.catCush=false;r.catT=0;return;}
 r.target=(!r.bkRev&&clearI&&ahead<=TB.runD)?clamp(r.offset-s*TB.runV*dt,-r.maxOff,r.maxOff):r.offset;
}
// meet: a slow ball no man will roll into (CONFIG.ai.catch.meet): the nearest man ahead of it in its roll that can stand on its z, with no man already on it; r.catMan is that man, r.catSg the way he goes (toward the ball)
function meetPick(r,best){
 const MT=AIC.catch.meet,SD=AIC.catch.side,p=best.m.position,v=best.v,rel=(p.x-r.x)*r.kickDir,sp=Math.abs(v.z),sg=Math.sign(v.z);
 if(!MT||!MT.on||rel<SHOT.pin.back||rel>SD.fwdFront||Math.abs(v.x)>SD.maxVX||sp<MT.minV||sp>MT.maxV||footAngle(rel,rel>0)==null)return false;
 let bi=-1,bd=1e9;
 for(let i=0;i<r.baseZ.length;i++){
  if(!manLive(r,i))continue;
  const ahead=(r.baseZ[i]+r.offset-p.z)*sg;
  if(Math.abs(ahead)<MT.clear)return false;                       // a man is on it: the lift would clip it
  const o=clamp(p.z-r.baseZ[i],-r.maxOff,r.maxOff),d=Math.abs(o-r.offset);
  if(ahead>0&&Math.abs(p.z-(r.baseZ[i]+o))<=MT.zTol&&d<=MT.far&&d<bd){bd=d;bi=i;}   // a man behind it would have to chase it, and pushes it
 }
 if(bi<0)return false;
 r.catMan=bi;r.catSg=-sg;r.catCush=false;r.catFwd=rel>0;
 return true;
}
// one frame of a meet: the men up and the man slides to the ball, fast while far and closing at closeV when near (the planned braking), the pin pose just before he is there; once pinned, catchStep carries on
function meetStep(r,best){
 const MT=AIC.catch.meet,SD=AIC.catch.side,CA=AIC.catch,dir=r.kickDir,dt=1/SIM.hz,rb=best.real||best,p=rb.m.position,v=rb.v,rel=(p.x-r.x)*dir,m=r.catMan;
 const d=p.z-(r.baseZ[m]+r.offset),e=d<0?-1:1,dist=Math.abs(d),o=clamp(p.z-r.baseZ[m],-r.maxOff,r.maxOff);
 let why=null;
 if(rb.scored)why='scored';else if(p.y>AIC.lowY)why='lifted';else if(r.force)why='force';else if(r.catT>MT.abortT)why='time';
 else if(rel<SHOT.pin.back-1||rel>SD.fwdFront+1||Math.abs(v.x)>SD.maxVX*2)why='off';
 else if(Math.abs(p.z-(r.baseZ[m]+o))>MT.zTol+1)why='range';else if(d*r.catSg<-MT.passed)why='miss';
 if(why){catchEnd(r,CA.cd,'meet:'+why);return;}
 r.aiMan=m;
 const bu=v.z*e,u=Math.max(0,MT.closeV+bu),mu=Math.min(rodTopV(r)*MT.use,Math.sqrt(u*u+2*MT.brake*Math.max(0,dist-MT.slow)));
 r.target=clamp(r.offset+e*mu*dt,-r.maxOff,r.maxOff);
 const tA=Math.max(0,dist-FOOT_BOX.z)/Math.max(r.slideV*e-bu,1);
 const fa=footAngle(rel,r.catFwd);
 if(fa!=null&&tA<=MT.dropT){r.pinOn=true;r.pinPose=true;r.pinFwd=r.catFwd;r.pinA=fa*dir;r.raise=false;}
 else catchUp(r);
}
// is this ball one to catch: 'side' (rolling along the row), 'meet' (a slow one along the row no man will roll into), 'front' (running at the rod from upfield), 'thru' (the same, let through under a forward leg), 'behind' (coming up from the rod behind: pinned at the heel for retrieve, or held in the receiving pose, r.catFwd) or null; r.catMan / r.catO are the man and offset for it
function catchPick(r,best){
 const CA=AIC.catch,dir=r.kickDir,p=best.m.position,v=best.v,rel=(p.x-r.x)*dir,vf=v.x*dir,zl=F.W/2-BALL_R,smart=!CA.iqGate||r.aiIQ;
 let ph,A,c,tAr;
 if(dragLoose(r,best))return 'drag';                               // a loose ball in tic-tac range may be dragged along the row, the shot from the lift
 if(hitLoose(r,best))return 'hit';                                  // a ball lying between two men is knocked to the one with the lane
 if(!smart)return fetchPick(r,best)?'fetch':null;                   // the iq roll gates the rest; taking a loose ball is for every rod
 if(ttRollFirst(r,best)&&ttRoll(r,best))return 'tictac';            // a ball rolling along the row is played on as it comes, no pin first
 if(sidePick(r,best))return 'side';
 if(meetPick(r,best))return 'meet';
 if(ttRoll(r,best))return 'tictac';
 const tune=CA.byDiff[teamDiff(r.team)];
 if(rel>0){
  A=CA.front;c=-vf;
   if(rel<A.near||rel>A.far||c<A.minClose||c>(tune?.frontMaxClose??A.maxClose))return fetchPick(r,best)?'fetch':null;
  tAr=rel/c;ph='front';
 }else{
  A=CA.behind;c=vf;
   if(-rel<A.near||-rel>A.far||c<A.minClose||c>(tune?.behindMaxClose??A.maxClose))return null;
  tAr=(-rel-A.stop)/c;ph='behind';
 }
 if(tAr>A.tMax||tAr<0.05)return null;
 const m=catchMan(r,clamp(p.z+v.z*tAr,-zl,zl),tAr);
 if(!m)return null;
 const TH=CA.recv.take.thru,rb=best.real||best,cr=-rb.v.x*dir;     // the real ball: the leg has to land on it, not on where the view thinks it is
 if(ph==='front'&&TH&&TH.on&&cr>=TH.minV&&cr<=TH.maxV&&Math.abs(rb.v.z)<=TH.maxVZ&&rb.m.position.y<AIC.lowY&&rel>=TH.near&&rel<=TH.far&&takeFwd(r,p.x,r.baseZ[m.i]+m.o)){r.catMan=m.i;r.catO=m.o;r.catFwd=true;return 'thru';}
 const TB=CA.recv.take.behind,fb=ph==='behind'&&TB&&TB.on&&takeFwd(r,r.x+dir*TB.stop,r.baseZ[m.i]+m.o);   // a ball from behind held in the receiving pose, as a pass is
 if(sweepClips(r,best,r.angle,(fb?CA.recv.angle:ph==='front'?SHOT.pin.angle:A.angle)*dir))return null;   // the pose itself must not shove the ball
 r.catMan=m.i;r.catO=m.o;r.catFwd=fb;
 return ph;
}
// inside the re-entry lockout (catch.cd): a ball rolling along the row, or one lying still once hit.loose.cd of it has run (else the held kick, ai.kickWorth.wait, fires first)
function catchLocked(r,best){
 const CA=AIC.catch,LS=CA.hit.loose;
 if((r.catCd||0)<=CA.cd-(LS?.cd??CA.cd)&&dragLoose(r,best))return 'drag';
 if((r.catCd||0)<=CA.cd-(LS?.cd??CA.cd)&&hitLoose(r,best))return 'hit';
 return ttRoll(r,best)?'tictac':null;
}
// one frame of a ball let through: the leg is up and forward while it rolls under the rod and comes down onto it as it passes under the pivot (the real ball: the leg has to land when it is there)
function thruStep(r,best){
 const CA=AIC.catch,RV=CA.recv,TH=RV.take.thru,dir=r.kickDir,rb=best.real||best,p=rb.m.position,v=rb.v,rel=(p.x-r.x)*dir,vf=v.x*dir,zl=F.W/2-BALL_R;
 let why=null;
 if(rb.scored)why='scored';else if(p.y>AIC.lowY)why='lifted';else if(r.force)why='force';else if(r.catT>TH.abortT)why='time';
 else if(rel<TH.catchRel-TH.past)why='past';else if(vf>1&&rel>CA.front.near)why='away';else if(v.length()<CA.restV&&rel>SHOT.pin.front+0.3)why='stopped';
 if(why){catchEnd(r,CA.cd,'thru:'+why);return;}
 const c=Math.max(2,-vf),tAr=Math.max(0,(rel-TH.catchRel)/c);
 const m=catchMan(r,clamp(p.z+v.z*tAr,-zl,zl),tAr);
 if(m){r.catMan=m.i;r.catO=m.o;}                                   // re-aim as the ball's line firms up; no man can make it = stay on the last
 r.aiMan=r.catMan;
 r.target=clamp(r.catO,-r.maxOff,r.maxOff);
 if(tAr<=TH.dropT){r.pinOn=true;r.pinPose=true;r.pinA=RV.angle*dir;}
 else catchUp(r);
}
// fetch (CONFIG.ai.catch.fetch): a loose ball lying ahead of the rod that no shot is open to is taken from above under a forward leg
// phases (r.ftPh): clear (the man slides off the ball's z, the leg down so nothing sweeps it) -> up (the leg goes up and forward over it) -> over (the man slides onto its z) -> down (the leg comes down onto it and the pin catches it)
function fetchPick(r,best,covered=false){
 const CA=AIC.catch,FE=CA.fetch,rb=best.real||best,p=rb.m.position,rel=(p.x-r.x)*r.kickDir,gx=r.kickDir>0?F.L/2:-F.L/2;
 if(!FE||!FE.on||FE.roles.indexOf(r.role)<0||(r.ftCd||0)>S.time||rel<FE.near||rel>SHOT.pin.fwdFront||p.y>=AIC.lowY||rb.v.length()>FE.maxV)return false;
 if(!covered){
  if(pinOutlet(r,p.x,p.z,laneObs(r.team,p.x,gx,SWINGS.shoot.v),gx,0)>=SWINGS.pinShot.open)return false;
 }
 if(!retrieveMan(r,p.z))return false;
 r.catFwd=false;r.ftPh=null;
 return true;
}

// Outer figures can press down with the edge of the foot even at their slide limit.
function wallPinPlan(r,b){
 const P=SHOT.pin,p=b.m.position,rel=(p.x-r.x)*r.kickDir,fwd=rel>0;
 if(!P.on||b.scored||b.outWall||b.pinR||p.y>BALL_R+P.yTol||F.W/2-Math.abs(p.z)>2*BALL_R)return null;
 if(fwd?(rel<P.fwdBack||rel>P.fwdFront):(rel<P.back||rel>P.front))return null;
 const man=retrieveMan(r,p.z,pinSideReach(p));
 if(!man)return null;
 const dz=Math.abs(p.z-r.baseZ[man.i]-man.o);
 if(dz<=AIC.retrieve.reach)return null;
 const pose=footAngle(rel,fwd,dz,p.y);
 return pose==null?null:{i:man.i,o:man.o,pose};
}

function fetchStep(r,best){
 const CA=AIC.catch,FE=CA.fetch,RV=CA.recv,dir=r.kickDir,rb=best.real||best,p=rb.m.position,bz=p.z,rel=(p.x-r.x)*dir,cz=FOOT_BOX.z+BALL_R+AIC.clearMargin+FE.clearPad;
 const rail=r.catPh==='rail',fwd=!rail||rel>0;
 let why=null;
 if(rb.scored)why='scored';else if(p.y>(rail?BALL_R+SHOT.pin.yTol:AIC.lowY))why='lifted';else if(r.force)why='force';else if(rb.v.length()>FE.bailV)why='moved';
 else if(!rail&&(rel<FE.near-1||rel>SHOT.pin.fwdFront+1))why='off';else if(r.catT>FE.abortT)why='time';
 const mn=why?null:rail?wallPinPlan(r,rb):retrieveMan(r,bz);
 if(!why&&!mn)why='reach';
 if(why){catchEnd(r,CA.cd,'fetch:'+why);return;}
 const lift=fwd?RV.lift.angle:KICK.raiseA;
 const up=rail?Math.sign(lift)*Math.max(Math.abs(lift),Math.abs(mn.pose)+FE.upTol):lift;
 if(!r.ftPh){r.ftPh='clear';r.ftT=0;}
 r.ftT+=1/SIM.hz;
 if(r.ftPh==='clear'){
  r.pinOn=false;r.pinPose=false;r.pinFwd=false;r.pinA=null;
  if(inLaneZ(r,bz,cz)){
   const o=clearOffset(r,bz,cz,0);
   if(o==null){catchEnd(r,CA.cd,'fetch:room');return;}
   r.target=o;r.aiMan=-1;return;
  }
  r.ftPh='up';r.ftT=0;
 }
 if(r.ftPh==='up'){
  r.pinOn=true;r.pinPose=true;r.pinFwd=fwd;r.pinA=up*dir;r.target=arcTo(r,bz,cz,mn.o);r.aiMan=-1;
  if(inLaneZ(r,bz,cz-0.2)){r.ftPh='clear';return;}                  // it rolled into the lane before the leg was up
  if((up-r.angle*dir)*Math.sign(up)>FE.upTol&&r.ftT<FE.downT)return;
  r.ftPh='over';r.ftT=0;
 }
 if(r.ftPh==='over'){
  r.pinOn=true;r.pinPose=true;r.pinFwd=fwd;r.pinA=up*dir;r.target=mn.o;r.aiMan=mn.i;
  const align=rail?Math.abs(r.offset-mn.o):Math.abs(bz-(r.baseZ[mn.i]+r.offset));
  if((align>FE.alignZ||Math.abs(r.slideV)>FE.slideV)&&!arcDrop(r,mn.o,FE.alignZ))return;
  r.ftPh='down';r.ftT=0;
 }
 const fa=rail?mn.pose:footAngle(rel,true);
 r.pinOn=true;r.pinPose=true;r.pinFwd=fwd;r.pinA=(fa==null?lift:fa)*dir;r.target=mn.o;r.aiMan=mn.i;
 if(r.ftT>FE.downT||fa==null)catchEnd(r,CA.cd,'fetch:nopin');
}

function wallPinStep(r,best){
 const b=r.pinB;
 if(!b){fetchStep(r,best);return;}
 const CA=AIC.catch,FE=CA.fetch,man=b.pinMan;
 const z=Math.sign(b.pinDz)*(F.W/2-3*BALL_R);
 r.pinOn=true;r.pinPose=true;r.pinA=r.angle;r.aiMan=man;
 r.target=clamp(z-r.baseZ[man]-b.pinDz,-r.maxOff,r.maxOff);
 if(r.catT>FE.abortT||r.force){catchEnd(r,CA.cd,'rail:time');return;}
 if(Math.abs(r.target-r.offset)>FE.alignZ||Math.abs(r.slideV)>FE.railV)return;
 catchEnd(r,r.pinFwd?0:CA.cd,'rail:infield');   // let go infield: retrieve re-pins it from behind, fetch from above
}
// ahead (catPh 'ahead'): a ball held under a forward leg AHEAD of the rod is played with a swing: the rod stops, the ball is let go at rest, the man slides off its z with the leg up, the leg comes down at rest, and the man slides back onto it: the boot is behind it
// phases (r.ahPh): rest -> side -> down -> back; the ordinary swing takes it from there (the kick path, nothing here fires)
function aheadStart(r){
 r.catPh='ahead';r.ahPh='rest';r.ahT=0;r.catT=0;CAS.ahead++;
}
function aheadStep(r,best){
 const CA=AIC.catch,FE=CA.fetch,RV=CA.recv,dir=r.kickDir,rb=best.real||best,p=rb.m.position,bz=p.z,rel=(p.x-r.x)*dir,cz=FOOT_BOX.z+BALL_R+AIC.clearMargin+FE.clearPad;
 r.ahT+=1/SIM.hz;
 let why=null;
 // Finish the step-off even under the dead-ball push: the boot must get behind the ball to swing.
 if(rb.scored)why='scored';else if(p.y>AIC.lowY)why='lifted';else if(r.ahT>FE.aheadT)why='time';
 else if(r.ahPh!=='rest'&&(rb.v.length()>FE.bailV||rel<FE.near-1||rel>SHOT.pin.fwdFront+1))why='moved';
 const mn=why?null:retrieveMan(r,bz);
 if(!why&&!mn)why='reach';
 if(why){catchEnd(r,CA.cd,'ahead:'+why);return;}
 if(r.ahPh==='rest'){                                              // still pinned: stop, then let it go at rest
  r.pinOn=true;r.pinPose=true;r.pinA=r.angle;r.target=r.offset;r.aiMan=r.pinB?r.pinB.pinMan:-1;
  if(r.pinB&&Math.abs(r.slideV)>RV.lift.restV&&r.ahT<RV.lift.abortT)return;
  if(r.pinB)pinRelease(r);
  r.ahPh='side';r.ahT=0;
 }
 if(r.ahPh==='side'){                                              // off its z, the leg up and forward so nothing of it is near the ball
  r.pinOn=false;r.pinPose=true;r.pinFwd=false;r.pinA=RV.lift.angle*dir;r.aiMan=-1;
  if(inLaneZ(r,bz,cz)){
   const o=clearOffset(r,bz,cz,0);
   if(o==null){catchEnd(r,CA.cd,'ahead:room');return;}
   r.target=o;return;
  }
  r.target=r.offset;r.ahPh='down';r.ahT=0;
 }
 if(r.ahPh==='down'){                                              // the leg comes down at rest, clear of the ball
  r.pinOn=false;r.pinPose=false;r.pinA=null;r.target=arcTo(r,bz,cz,mn.o);r.aiMan=-1;
  if(r.angle*dir>FE.downA&&r.ahT<FE.downWait)return;
  r.ahPh='back';r.ahT=0;
 }
 r.pinOn=false;r.pinPose=false;r.pinA=null;r.target=mn.o;r.aiMan=mn.i;                 // back: onto the ball's z with the boot down, behind it
 if(Math.abs(bz-(r.baseZ[mn.i]+r.offset))<=FE.alignZ){r.ftCd=S.time+FE.cd;catchEnd(r,CA.cd,'ahead:done');}
}
// under (CONFIG.ai.catch.under): a slow ball under a forward leg, not pinned, that the leg cannot come down past without knocking it back
function underPick(r,best){
 const U=AIC.catch.under,rb=best.real||best,p=rb.m.position,rel=(p.x-r.x)*r.kickDir;
 if(!U||!U.on||rb.scored||rb.pinR||(r.unCd||0)>S.time||r.angle*r.kickDir<U.minA||p.y>AIC.lowY||rb.v.length()>U.maxV||rel<0||rel>SHOT.pin.fwdFront)return false;
 return legBack(r,rb,0);
}
// phases (r.unPh): up (the leg goes on up and forward, away from the ball) -> fetch 'over' (a pin from above reaches it), else off (the man steps off its line, the leg up) -> down (the leg comes down beside it, the man still) -> let go
function underStep(r,best){
 const CA=AIC.catch,U=CA.under,FE=CA.fetch,RV=CA.recv,dir=r.kickDir,rb=best.real||best,p=rb.m.position,bz=p.z,rel=(p.x-r.x)*dir,cz=FOOT_BOX.z+BALL_R+AIC.clearMargin+FE.clearPad;
 let why=null;
 if(rb.scored)why='scored';else if(p.y>AIC.lowY)why='lifted';else if(r.force)why='force';else if(rb.v.length()>FE.bailV)why='moved';else if(r.catT>U.abortT)why='time';
 if(why){catchEnd(r,CA.cd,'under:'+why);return;}
 r.aiMan=-1;
 if(!r.unPh)r.unPh='up';
 if(r.unPh!=='down'){r.pinOn=true;r.pinPose=true;r.pinFwd=true;r.pinA=RV.lift.angle*dir;}
 if(r.unPh==='up'){
  r.target=r.offset;
  if(r.angle*dir<RV.lift.angle-FE.upTol&&r.catT<FE.downT)return;
  if(S.time-(r.unT||-9)>=U.retryT&&rel>=SHOT.pin.fwdBack&&rel<=SHOT.pin.fwdFront&&footAngle(rel,true)!=null&&retrieveMan(r,bz)){
   r.unT=S.time;r.unPh=null;r.catPh='fetch';r.ftPh='over';r.ftT=0;r.catT=0;CAS.underFetch++;fetchStep(r,best);return;
  }
  r.unPh='off';
 }
 if(r.unPh==='off'){
  if(inLaneZ(r,bz,cz)){const o=clearOffset(r,bz,cz,0);if(o!=null){r.target=o;return;}}
  r.unPh='down';r.unD=r.catT;
 }
 r.pinOn=false;r.pinPose=false;r.pinA=null;r.pinFwd=false;r.target=r.offset;
 if(r.angle*dir>FE.downA&&r.catT-r.unD<FE.downWait)return;
 CAS.underOff++;catchEnd(r,CA.cd,'under:off');
}
// --- tic-tac (CONFIG.ai.catch.tictac) ---
// a setting for this rod: its own (byRole) or the common one
function ttVal(r,k){
 const B=AIC.catch.tictac.byRole[r.role];
 return B&&B[k]!=null?B[k]:AIC.catch.tictac[k];
}
// two neighbouring men with room between their faces for the ball
function ttRoom(r,lo){
 return lo>=0&&lo+1<r.baseZ.length&&manLive(r,lo)&&manLive(r,lo+1)&&r.baseZ[lo+1]-r.baseZ[lo]-2*(FOOT_BOX.z+BALL_R)>=ttVal(r,'room');
}
// slides (u/s, signed) a strike can be made at, up to the rod's top speed
function ttSlides(r){
 const top=rodTopV(r)*0.97,a=[];
 for(const w of AIC.catch.tictac.strike.w){if(w>top)continue;a.push(w);if(w)a.push(-w);}
 return a;
}
// the pair a ball at p (depth rel) is worked between, from each [man, side] that could knock it first: the one with the better lanes at the middle of the gap, null if none fits
function ttPick(r,p,rel,cs,obs,goalX){
 const T=AIC.catch.tictac,ws=ttSlides(r);
 if(rel<SHOT.pin.back||rel>SHOT.pin.fwdFront||hitAngle(rel)==null)return null;
 let best=null;
 for(const c of cs){
  const mi=c[0],s=c[1],j=mi+s;
  if(!ttRoom(r,Math.min(mi,j))||!hitFits(r,mi,j,s,p.z))continue;
  const zm=(r.baseZ[mi]+r.baseZ[j])/2+r.offset;
  let v=-1e9;
  for(const w of ws)v=Math.max(v,pinOutlet(r,p.x,zm,obs,goalX,SWINGS.pinShot.rollK*w));
  v-=0.01*Math.abs(zm);                                             // level lanes: toward the middle
  if(!best||v>best.v)best={s,j,mi,v};
 }
 return best;
}
// a stuck pin may start a tic-tac, once per hold by chance
function ttWant(r,b,t,obs,goalX,late){
 const T=AIC.catch.tictac;
 if(!T||!T.on||T.roles.indexOf(r.role)<0||t<T.minHold||r.force||(r.ttCd||0)-(late?T.cdTime-T.cd:0)>S.time)return false;
 if(r.ttRoll==null)r.ttRoll=rngAi(r.idx)()<T.share;
 if(!r.ttRoll&&!late)return false;
 return !!(r.ttPk=ttPick(r,b.m.position,b.pinDx,[[b.pinMan,-1],[b.pinMan,1]],obs,goalX));
}
// a ball lying between two men is one to start from: the rod is free, and the cooldown is over
function ttLoose(r){
 const T=AIC.catch.tictac;
 return !!(T&&T.on&&T.loose&&T.roles.indexOf(r.role)>=0&&!r.force&&(r.ttCd||0)<=S.time);
}
// a ball rolling along the row under the rod, where no foot can come down on it, is worked from where it is: the man it rolls to squares his foot onto it and slides into it, the man it came from takes it back
function ttRoll(r,best){
 const T=AIC.catch.tictac,RL=T.roll,rb=best.real||best,p=rb.m.position,v=rb.v,rel=(p.x-r.x)*r.kickDir,sp=Math.abs(v.z),sg=v.z>0?1:-1,fz=FOOT_BOX.z+BALL_R+T.margin;
 if(!T.on||!RL||!RL.on||T.roles.indexOf(r.role)<0||r.force||(r.ttCd||0)>S.time||p.y>=AIC.lowY)return false;
 if(Math.abs(v.x)>AIC.catch.side.maxVX||sp<RL.minV||sp>RL.maxV||rel<SHOT.pin.back||rel>SHOT.pin.fwdFront||(RL.under&&footAngle(rel,rel>0)!=null))return false;   // under: only a ball no foot can come down on (else any the side catch left)
 const a=hitAngle(rel);
 if(a==null)return false;
 let lo=-1;
 for(let i=0;i<r.baseZ.length;i++)if(r.baseZ[i]+r.offset<p.z)lo=i;
 if(!ttRoom(r,lo))return false;                                     // between two live men with room to work it
 const zl=r.baseZ[lo]+r.offset+fz,zh=r.baseZ[lo+1]+r.offset-fz;
 if(p.z<zl||p.z>zh||(sg>0?zh-p.z:p.z-zl)/sp<RL.tMin)return false;   // on a man's foot, or too near the face it rolls to for the foot to square up
 r.catMan=sg>0?lo+1:lo;r.ttLo=lo;r.ttSg=sg;r.tapS=sg;r.ttA=a;r.ttRel=rel;r.ttPh='bounce';r.ttOn=true;
 r.ttN=0;r.ttT=0;r.ttEv=0;r.ttDead=0;r.ttGo=false;r.ttSq=0;r.ttDec=-1;r.ttSfN=-1;r.ttSfR=-1;r.ttPlN=-1;r.ttPcN=-1;r.ttSetup=null;r.hPh=null;r.pinOn=false;
 CAS.tt++;CAS.ttRoll++;
 return true;
}
// whether a ball rolling along the row goes to the roll-in before the side catch: drawn once a roll.every while it rolls
function ttRollFirst(r,best){
 const RL=AIC.catch.tictac.roll,rb=best.real||best;
 if(!RL||!RL.first||Math.abs(rb.v.z)<RL.minV)return false;
 if(S.time>=(r.ttRlT||0)){r.ttRlT=S.time+RL.every;r.ttRlOk=rngAi(r.idx)()<RL.first;}
 return !!r.ttRlOk;
}
// the first touch is a hit; ttGo takes over once the ball is away
function ttStart(r,loose){
 const pk=r.ttPk;r.ttPk=null;
 r.tapS=pk.s;r.tapJ=pk.j;r.catT=0;
 r.hMan=pk.mi;r.hA=null;r.hDeep=false;r.hAhead=!loose&&!!r.pinB&&r.pinB.pinDx>AIC.catch.side.aheadMin;r.tapHit=false;r.hUp=false;
 r.ttOn=true;r.ttLo=Math.min(pk.mi,pk.j);r.ttN=0;r.ttT=0;r.ttSg=pk.s;r.ttEv=0;r.ttDead=0;r.ttGo=false;r.ttSq=0;r.ttDec=-1;r.ttSfN=-1;r.ttSfR=-1;r.ttPlN=-1;r.ttPcN=-1;r.ttSetup=null;
 CAS.tt++;
 if(loose)CAS.ttLoose++;
 if(!loose&&r.pinB&&!r.hAhead&&r.angle*r.kickDir>AIC.catch.recv.fwdMin){CAS.ttFwd++;fliftStart(r,'hit');return;}   // under a forward leg: it lets go by turning up, then the man steps off
 r.catPh='hit';r.hPh=loose?'clear':'rest';r.hT=0;
}
function ttGo(r,rb){
 r.catPh='tictac';r.ttPh='bounce';r.ttN=1;r.ttT=0;r.catT=0;r.ttSg=r.tapS;r.ttEv=0;r.hPh=null;r.pinOn=false;CAS.ttGo++;
 r.ttA=r.hA;r.ttRel=(rb.m.position.x-r.x)*r.kickDir;               // squared on the depth it was hit at; ttStep follows the ball's depth between touches
}
// end it as a side catch for the man the ball is rolling to
function ttCatch(r,f,sg,why){
 const T=AIC.catch.tictac;
 CAW['tt:'+why]=(CAW['tt:'+why]||0)+1;CAS.ttCatch++;
 if(r.ttPh==='strike')r.target=r.offset;
 r.ttOn=false;r.ttPh=null;r.ttCd=S.time+(why==='time'||why==='touches'?T.cdTime:T.cd);
 r.catPh='side';r.catMan=f;r.catSg=sg;r.catCush=false;r.catFwd=(r.ttRelNow||0)>=AIC.catch.side.aheadMin;r.catDeep=false;r.catT=0;r.tapPend=false;r.tbEv=0;   // a rally in front of the pivot is taken under a forward leg
}
// the opposing men a ball struck in t s will meet: each row where its target is heading, as far as it can slide by then (laneObs uses the slide speed, which flips every few steps)
function ttObs(team,bx,tx,t){
 const dir=team===0?1:-1,GA=AIC.gapAim,obs=[];
 for(const r2 of rods){
  if(r2.team===team&&r2.act!=='recv')continue;
  if((r2.x-bx)*dir<=GA.minAhead||(r2.x-tx)*dir>=0)continue;
  const q=rodSeen(r2,team),tt=t+(r2.x-bx)*dir/SWINGS.shoot.v,m=rodTopV(r2)*tt,dz=clamp(q.target+(q.tgV||0)*AIC.catch.tictac.strike.tgtLead*tt-q.offset,-m,m);
  for(let i=0;i<r2.baseZ.length;i++){if(r2.removedUntil[i]&&r2.removedUntil[i]>S.time)continue;obs.push({x:r2.x,z:r2.baseZ[i]+q.offset+dz,own:r2.team===team});}
 }
 return obs;
}
// the way forward for a strike leaving (bx,bz) at slope sl, the rows read by ttObs: ATT the line to goal and the mouth, the rest the gap past the opposing row in front
function ttOutlet(r,bx,bz,obs,gx,sl){
 if(r.role==='ATT')return pinOutlet(r,bx,bz,obs,gx,sl);
 let rx=1e9,d=1e9;
 for(const o of obs)if(!o.own)rx=Math.min(rx,(o.x-bx)*r.kickDir);
 if(rx===1e9)return 1e3;
 for(const o of obs)if(!o.own&&(o.x-bx)*r.kickDir-rx<0.01)d=Math.min(d,Math.abs(bz+sl*rx-o.z));
 return d-AIC.gapAim.blockR;
}
// man f brakes, waits d, ramps to slide w and is at speed when the ball (cz, ST.gap short of his centre) gets there at t; d < 0 = too late
const _tp={zc:0,t:0,cz:0,d:0,z0:0};
function ttPlan(r,f,p,v,w,offset=r.offset,v0=r.slideV){
 const ST=AIC.catch.tictac.strike,A=rodAcc(r),sg=v.z>0?1:-1;
 const z0=r.baseZ[f]+offset+v0*Math.abs(v0)/(2*A),zc=z0+w*Math.abs(w)/(2*A)+w*ST.settle;
 _tp.z0=z0;_tp.zc=zc;_tp.cz=zc-sg*ST.gap;_tp.t=(_tp.cz-p.z)/v.z;_tp.d=_tp.t-(Math.abs(v0)+Math.abs(w))/A-ST.settle;
 return _tp;
}
// live: the leg is back; setup: preview from a new offset after the rod has stopped
function ttOpts(r,rb,live,setup=null,slide=null){
 const CA=AIC.catch,T=CA.tictac,ST=T.strike,p=rb.m.position,v=rb.v,sg=v.z>0?1:-1,f=sg>0?r.ttLo+1:r.ttLo,gx=r.kickDir>0?F.L/2:-F.L/2,sp=Math.abs(v.z),c=FOOT_BOX.z+BALL_R+T.margin-ST.gap,a=[];
 for(const w of ttSlides(r)){
  if(slide!=null&&w!==slide)continue;
  if(w*sg>0&&Math.abs(w)>sp*ST.pushMax)continue;                    // a slide with the ball: it has to overtake the man
  const q=setup?ttPlan(r,f,p,v,w,setup.offset,0):ttPlan(r,f,p,v,w),oc=q.zc-r.baseZ[f];
  if(!(q.d>=(setup?setup.ready:0)))continue;
  if(!live){
   const ts=((q.z0-sg*ST.gap-p.z)*sg-c)/Math.max(sp,1),tt=ts<=q.d?ts:q.t-c/Math.max(sp-w*sg,1);
   if(setup?tt<ST.tilt+setup.ready:(!(tt>=ST.tilt)||tt>ST.tilt+ST.late))continue;
  }
  if(Math.abs(oc)>r.maxOff-0.3||Math.abs(oc+w*SWINGS.pinShot.slideT)>r.maxOff)continue;   // room for the slide to go on through the swing
  if(setup&&Math.abs(q.cz)>F.W/2-BALL_R)continue;
  let clr=ttOutlet(r,p.x,q.cz,ttObs(r.team,p.x,gx,q.t),gx,SWINGS.pinShot.rollK*w);
  if(!live)clr=Math.min(clr,ttOutlet(r,p.x,q.cz,ttObs(r.team,p.x,gx,q.t+ST.guard),gx,SWINGS.pinShot.rollK*w));
  a.push({w,f,t:q.t,d:q.d,cz:q.cz,clr,tz:q.cz+Math.abs(gx-p.x)*SWINGS.pinShot.rollK*w});
 }
 return a;
}
function ttBest(a){let b=null;for(const o of a)if(!b||o.clr>b.clr)b=o;return b;}
// While the ball crosses the gap, compare standing still with shifts that finish in time for a backswing.
function ttSetupPick(r,rb,sg,fz,clearance){
 const T=AIC.catch.tictac,ST=T.strike,P=T.setup,p=rb.m.position,v=rb.v,sp=Math.abs(v.z);
 if(!P||Math.abs(v.x)>AIC.catch.side.maxVX||
    (r.ttPlN===r.ttN&&r.ttPlT)||(r.ttPcN===r.ttN&&r.ttPcT))return null;
 const A=rodAcc(r),brake=Math.abs(r.slideV)/A;
 const trail=sg>0?r.ttLo:r.ttLo+1,over=Math.max(0,r.slideV*sg-sp);
 if((p.z-r.baseZ[trail]-r.offset)*sg<fz+P.clear+over*over/(2*A))return null;
 const from=r.offset+r.slideV*brake/2,room=Math.max(0,r.maxOff-T.lungeRoom);
 const speed=Math.min(P.speed,sp*P.share,rodTopV(r));
 const still=ttBest(ttOpts(r,rb,false,{offset:from,ready:brake}));
 let best=null,bestClearance=Math.max(clearance,still?still.clr+P.gain:-Infinity);
 for(const direction of [-sg,sg]){
  for(const distance of P.distance){
   const offset=clamp(from+direction*distance,-room,room),shift=(offset-from)*direction;
   if(shift<P.distance[0]*0.5)continue;
   const travel=shift<=speed*speed/A?2*Math.sqrt(shift/A):shift/speed+speed/A;
   const ready=brake+travel+ST.look;
   const shot=ttBest(ttOpts(r,rb,false,{offset,ready}));
   if(shot&&shot.clr>bestClearance){best={offset,direction};bestClearance=shot.clr;}
  }
 }
 return best;
}
// The backswing commits the direction. A closing lane goes to the catch instead of reversing into the ball.
function ttStrike(r,rb,best,D,sp,sg){
 const CA=AIC.catch,T=CA.tictac,ST=T.strike,dir=r.kickDir,dt=1/SIM.hz,p=rb.m.position,v=rb.v,rel=(p.x-r.x)*dir,f=r.ttMan,gx=dir>0?F.L/2:-F.L/2;
 const zm=r.baseZ[f]+r.offset,gap=(zm-p.z)*sg,sa=sideAngle(rel,false)*dir;
 const w=r.ttW;
 r.ttSt+=dt;
 r.pinPose=true;r.pinA=sa;r.aiMan=f;
 if(r.ttSt>ST.abortT){ttCatch(r,f,sg,'slow');return;}
 if(!r.ttGo){
  const cur=ttOpts(r,rb,true,null,w)[0];
  if(!cur){ttCatch(r,f,sg,'plan');return;}
  r.ttClr=cur.clr;r.ttTz=cur.tz;
  if(cur.d<=dt*1.5){
   if(cur.clr<Math.max(ST.go-ttEase(r),laneMin(r))){ttCatch(r,f,sg,'shut');return;}
   r.ttGo=true;r.ttGoT=S.time;
  }
 }
 r.target=r.ttGo?clamp(r.offset+w*dt,-r.maxOff,r.maxOff):r.offset;
 const cs=sp-r.slideV*sg,fire=gap-cs*SWINGS.pinShot.meet<=ST.gap;
 if(r.ttGo&&((r.ttEv-=dt)<=0||fire)){
  r.ttEv=ST.look;
  const tc=Math.max(0,gap-ST.gap)/Math.max(sp-w*sg,1),cz=p.z+v.z*tc;
  const clr=ttOutlet(r,p.x,cz,ttObs(r.team,p.x,gx,tc),gx,SWINGS.pinShot.rollK*w);
  if(clr<Math.max(ST.drop,laneMin(r))){ttCatch(r,f,sg,'shut');return;}
  r.ttClr=clr;r.ttTz=cz+Math.abs(gx-p.x)*SWINGS.pinShot.rollK*w;
 }
 if(!r.ttGo||!fire)return;
 if(Math.abs(r.angle-sa)>ST.tolA){ttCatch(r,f,sg,'pose');return;}
 r.target=clamp(r.offset+w*CA.push.lead,-r.maxOff,r.maxOff);          // the gate has to see the slide go on
 if(!strikeOn(r,best,'pinShot')){r.target=clamp(r.offset+w*dt,-r.maxOff,r.maxOff);CAS.ttGate++;return;}
 r.catSv=w;r.catHold=SWINGS.pinShot.slideT;
 r.catAim={best:{tz:r.ttTz,clr:r.ttClr},lanes:[],goalX:gx,ox:p.x,oz:p.z};r.aimEv=r.catAim;
 kickRod(r,'pinShot');
 r.catSw=true;r.cd=D.cd*stCd(r)*aiR(r,AIC.cdSlow[0],AIC.cdSlow[1]);
 CAS.ttShot++;CAS.ttLat+=S.time-r.ttFound;CAS.ttGoLat+=S.time-r.ttGoT;
 if(r.ttSetup)CAS.ttSetupShot++;
 catchEnd(r,CA.cd,w?'tt:cut':'tt:straight');
}
// how much less clearance a rally this old settles for: none while it is young, ST.ease at maxT
function ttEase(r){
 const T=AIC.catch.tictac,ST=T.strike;
 return ST.ease*clamp((r.ttT-ST.patient)/Math.max(0.1,T.maxT-ST.patient),0,1);
}
// the slide that sends a ball arriving at s back at v off a squared foot's side face (collideRod's foot box: the slide's push and the grip, plus the ball's own approach at kick.sideRest); never away from it, so a still face is the softest
function ttTouchU(r,b,s,v,vm){
 const g=stGrip(r),k=(1-g)*KICK.slidePush/((b.t&&b.t.mass)||1)+g;
 return clamp((v-KICK.sideRest*s)/k,0,vm);
}
// once a trip, as the ball sets off for a man: the speed his touch sends it on at (0 = the rally's pace). Soft enough for the run beyond the other man when the trip after is to be let through (decided here for that), or now and then for the rhythm
function ttTrip(r,sg){
 const T=AIC.catch.tictac,TH=T.thru,SF=T.soft,g=sg>0?r.ttLo:r.ttLo+1,n=g-sg;
 r.ttPcN=r.ttPlN;r.ttPcT=r.ttPlT;r.ttPlN=-1;                         // the plan made for this trip moves up, for its let-through
 if(TH&&TH.on&&TH.roles.indexOf(r.role)>=0&&n>=0&&n<r.baseZ.length&&manLive(r,n)){
  const vr=TH.slow*(Math.abs(r.baseZ[n]-r.baseZ[g])-2*(FOOT_BOX.z+BALL_R+T.margin))/TH.run;   // the quickest ball the foot squares up again for once it is through
  if(vr>TH.minV){r.ttPlN=r.ttN+1;r.ttPlT=rngAi(r.idx)()<TH.share;if(r.ttPlT){CAS.ttThPlan++;return vr;}}
 }
 if(SF&&SF.on&&r.ttN>=SF.from&&rngAi(r.idx)()<(SF.share[r.role]||0)){CAS.ttSoft++;return lerp(SF.v[0],SF.v[1],rngAi(r.idx)());}
 return 0;
}
// one frame of a tic-tac; phases (r.ttPh): bounce (the ball worked between men ttLo and ttLo+1, the lanes read each way, each touch at the rally's pace or soft: ttTrip) -> strike, or thru (let past the man it is rolling to, which makes the pair him and the next man)
function ttStep(r,best,D){
 const CA=AIC.catch,T=CA.tictac,ST=T.strike,SQ=T.square,TH=T.thru,dir=r.kickDir,dt=1/SIM.hz,rb=best.real||best,p=rb.m.position,v=rb.v,rel=(p.x-r.x)*dir,lo=r.ttLo,hi=lo+1,sp=Math.abs(v.z),sg=v.z>0?1:-1,fz=FOOT_BOX.z+BALL_R+T.margin;
 let why=null;
 r.ttT+=dt;r.ttRelNow=rel;
 if(rb.scored)why='scored';else if(p.y>AIC.lowY)why='lifted';else if(r.force)why='force';
 else if(!manLive(r,lo)||!manLive(r,hi))why='man';
 else if(rel<T.offMin||rel>T.offMax||Math.abs(v.x)>T.maxVX)why='off';
 else if(r.ttPh!=='thru'&&(p.z<r.baseZ[lo]+r.offset-ST.past||p.z>r.baseZ[hi]+r.offset+ST.past))why='through';
 if(why){catchEnd(r,CA.cd,'tt:'+why);return;}
 r.aiMan=lo;r.pinOn=false;
 if(sp<T.deadV){if((r.ttDead+=dt)>T.deadT){catchEnd(r,0,'tt:dead');return;}}else r.ttDead=0;
 if(sp>T.minV&&sg!==r.ttSg){
  if(r.ttPh!=='bounce'){ttCatch(r,sg>0?hi:lo,sg,'flip');return;}
  r.ttSg=sg;r.ttN++;r.ttEv=0;r.ttSetup=null;CAS.ttTouch++;
  if(r.ttN>T.maxTouch){ttCatch(r,sg>0?hi:lo,sg,'touches');return;}
 }
 if(r.ttPh==='bounce'&&r.ttT>T.maxT){ttCatch(r,sg>0?hi:lo,sg,'time');return;}
 if(r.ttPh==='bounce'&&SQ&&SQ.on){                                  // the foot follows the ball's depth while it is between the faces, so a creeping ball does not end the rally
  if((r.ttSq=(r.ttSq||0)-dt)<=0&&sp>T.minV){
   r.ttSq=SQ.every;
   const near=Math.min(p.z-(r.baseZ[lo]+r.offset+fz),r.baseZ[hi]+r.offset-fz-p.z),a=hitAngle(rel);
   if(a==null){ttCatch(r,sg>0?hi:lo,sg,'drift');return;}
   if(near>=SQ.farT*sp)r.ttA+=clamp(a-r.ttA,-SQ.step,SQ.step);
  }
 }else if(r.ttPh==='bounce'&&Math.abs(rel-r.ttRel)>T.drift){ttCatch(r,sg>0?hi:lo,sg,'drift');return;}
 if(r.ttPh==='bounce'&&ST.on&&sp>T.minV&&r.ttN>=ST.warm&&(r.ttEv-=dt)<=0){
  r.ttEv=ST.look;CAS.ttLook++;
  const o=ttBest(ttOpts(r,rb,false)),clearance=Math.max(SWINGS.pinShot.open+ST.prep-ttEase(r),laneMin(r));
  if(o&&o.clr>=clearance){
   r.ttPh='strike';r.ttMan=o.f;r.ttW=o.w;r.ttGo=false;r.ttFound=S.time;r.ttSt=0;r.ttEv=0;
   CAS.ttCommit++;CAS[o.w?'ttCut':'ttStraight']++;
  }else if(!r.ttSetup){
   r.ttSetup=ttSetupPick(r,rb,sg,fz,clearance);
   if(r.ttSetup)CAS[r.ttSetup.direction===sg?'ttSetupAway':'ttSetupToward']++;
  }
 }
 if(r.ttPh==='bounce'&&!r.ttSetup&&TH&&TH.on&&TH.roles.indexOf(r.role)>=0&&sp>Math.max(T.minV,TH.minV||0)&&r.ttDec!==r.ttN){   // once a trip to a man with another beyond him: let it through?
  const f=sg>0?hi:lo,n=f+sg,ts=((r.baseZ[f]+r.offset-p.z)*sg-fz)/Math.max(sp,1);
  if(ts<=TH.lead){
   r.ttDec=r.ttN;
   if(ts>=TH.min&&n>=0&&n<r.baseZ.length&&manLive(r,n)&&((r.baseZ[n]-r.baseZ[f])*sg-2*fz)/Math.max(sp,1)>=TH.run&&hitAngle(rel)!=null&&(r.ttPlN===r.ttN?r.ttPlT:r.ttPcN===r.ttN?r.ttPcT:rngAi(r.idx)()<TH.share)){   // a trip planned at the touch before (ttTrip) is not drawn again
    r.ttPh='thru';r.ttThruF=f;r.ttThruN=n;CAS.ttThru++;
   }
  }
 }
 if(r.ttPh==='strike'){ttStrike(r,rb,best,D,sp,sg);return;}
 if(r.ttPh==='thru'){                                                 // the leg is back and the man stands: the ball rolls under him, and once it is clear the foot squares up for the next man
  const f=r.ttThruF;
  r.aiMan=f;r.pinPose=true;r.pinA=sideAngle(rel,false)*dir;r.target=r.offset;
  if((p.z-(r.baseZ[f]+r.offset))*sg>=TH.past){r.ttLo=Math.min(f,r.ttThruN);r.ttPh='bounce';r.ttEv=0;r.ttSfN=-1;}   // the next man's touch is decided afresh
  return;
 }
 r.pinPose=true;r.pinA=r.ttA*dir;
 const hv=T.homeV,hm=clamp(-(r.baseZ[lo]+r.baseZ[hi])/2,-r.maxOff+T.lungeRoom,r.maxOff-T.lungeRoom),stay=hv&&r.ttN>0?clamp(hm-r.offset,-hv*dt,hv*dt):0;   // waiting, the rod drifts to where the pair is centred on the goal (from the first touch: before it, a slow ball rolling the same way would never reach the face)
 if(sp<T.minV){r.target=r.offset;return;}
 const f=sg>0?hi:lo,zf=r.baseZ[f]+r.offset,dist=(zf-sg*fz-p.z)*sg,tw=-sg,SF=T.soft;   // dist: the ball's run left before it meets his face
 const vf=rodTopV(r)*ttVal(r,'pace'),A=rodAcc(r),cur=r.slideV*tw;
 if(r.ttSfN!==r.ttN){r.ttSfN=r.ttN;r.ttSfV=ttTrip(r,sg);}
 let vm=r.ttSfV?ttTouchU(r,rb,sp,r.ttSfV,vf):vf;                      // a soft touch: the slide that sends it back at ttSfV
 const ramp=Math.max(0,vm-cur)/A,tc=dist/(sp+Math.max(0,cur)),lunge=dist<0.2||tc<=ramp+T.lunge;
 if(lunge&&vm>0&&(tw>0?r.maxOff-r.offset:r.offset+r.maxOff)<T.lungeRoom*0.25*vm/vf){   // no slide left to go into it: the face stands (a still face returns sideRest of the ball's speed), or a ball that would die is handed over
  if(!(SF&&SF.on&&SF.room&&KICK.sideRest*sp>=SF.minOut)){ttCatch(r,f,sg,'room');return;}
  vm=0;if(r.ttSfR!==r.ttN){r.ttSfR=r.ttN;CAS.ttSoftRoom++;}
 }
 const MT=T.meet,far=!lunge&&MT&&sp<MT.v&&dist>0&&dist/Math.max(sp,0.1)>MT.t;   // a slow ball far off is gone to: the face slides toward it so it closes at meet.v
 if(!lunge&&r.ttSetup){
  const P=T.setup,d=r.ttSetup.offset-r.offset;
  const speed=Math.min(P.speed,sp*P.share,vf,Math.sqrt(2*A*Math.abs(d)),Math.abs(d)/dt);
  r.target=r.offset+Math.sign(d)*speed*dt;
  return;
 }
 r.target=lunge?clamp(r.offset+tw*vm*dt,-r.maxOff,r.maxOff):far?clamp(r.offset+tw*clamp(MT.v-sp,0,vf)*dt,-r.maxOff,r.maxOff):r.offset+stay;   // slide into it, toward where it came from
}
// one frame of a live catch: pose and slide ahead of the ball, then (caught) carry and play it, or (behind) hand the stopped ball to retrieve; a side catch is sideStep until it pins, a meet is meetStep, a tap is tapStep until it lets go, a tap back is backStep, a fetch is fetchStep, an under is underStep
// flift is the leg turning up and forward to let a ball go from a forward pin
function catchStep(r,best,D){
 const CA=AIC.catch,dir=r.kickDir,dt=1/SIM.hz,p=best.m.position,rel=(p.x-r.x)*dir,vf=best.v.x*dir,sp=best.v.length(),zl=F.W/2-BALL_R;
 r.catT+=dt;r.raise=false;r.behindFlag=false;
 if(r.catPh==='drag'){dragStep(r,best,D);return;}
 if(r.catPh==='tictac'){ttStep(r,best,D);return;}
 if(r.catPh==='tap'){tapStep(r,best);return;}
 if(r.catPh==='flift'){fliftStep(r);return;}
 if(r.catPh==='ahead'){aheadStep(r,best);return;}
 if(r.catPh==='hit'){hitStep(r,best);return;}
 if(r.catPh==='rail'){wallPinStep(r,best);return;}
 if(r.pinB){
   if(r.catPh==='behind'&&!r.catFwd){CAS.hand++;catchEnd(r,0,'handed');return;}
  if(r.catPh!=='hold'){if(r.catPh==='meet')CAS.meetOk++;if(r.catPh==='thru')CAS.thruOk++;if(r.catPh==='behind')CAS.behindOk++;if(r.catPh==='fetch')CAS.fetchOk++;r.catPh='hold';r.catT=0;CAS.pin++;pinPlayStart(r);if(r.tapPend){CAS.tapOk++;r.tapPend=false;if(r.tapHit){CAS.hitOk++;r.tapHit=false;}}}
  r.pinOn=true;r.pinPose=true;r.pinA=r.angle;                     // frozen where it caught
  r.aiMan=r.pinB.pinMan;
  let v=pinPlay(r,best,r.catT,dt,true);
  const FC=AIC.force,fwd=r.angle*dir>CA.recv.fwdMin,dl=!v&&FC.on&&fwd&&r.catT>=catchT(r,'settleT')?deadLeft(r.pinB,r.pcSn):Infinity;
  if(dl<FC.tapLeft&&!r.force){                                       // the whistle is near: roll it to the next man before a blind snake or a re-seat
   const gx=dir>0?F.L/2:-F.L/2,p=r.pinB.m.position;
   if((r.tapPk=workTap(r,r.pinB,laneObs(r.team,p.x,gx,SWINGS.pinShot.v),gx))){tapStart(r);return;}
  }
  if(dl<(r.pcSn?FC.left:FC.reseatLeft)){
   // Re-seating takes longer and can lose the live-zone grace when the foot steps off.
   if(!r.pcSn){reseat(r);return;}
   r.pcWhy='force';v=1;
  }
  if(!v&&fwd&&r.pcWalkN&&r.pcTz==null&&r.catT>=catchT(r,'holdT')){reseat(r);return;}  // the sideways setup stayed covered; look for an outlet with the boot behind the ball
  if(v===3){tapStart(r);return;}
  if(v===4){ttStart(r);return;}
  if(v===5){dragStart(r,r.pinB,false);return;}
  if((v===1||v===2)&&fwd&&!(v===1&&r.pcSn)){reseat(r);return;}   // a shot from under a forward leg is the snake, anything else re-seats
  if(v){const f=pinFire(r,best,D,v);if(f){if(f<0)CAS.lost++;catchEnd(r,CA.cd,f<0?'gate':v===2?'passed':r.pcSn?'snake':'shot');}}
  return;
 }
 if(r.catPh==='hold'){CAS.lost++;catchEnd(r,CA.cd,'knocked');return;}
 if(r.catPh==='side'){sideStep(r,best,D);return;}
 if(r.catPh==='meet'){meetStep(r,best);return;}
 if(r.catPh==='back'){backStep(r,best);return;}
 if(r.catPh==='thru'){thruStep(r,best);return;}
 if(r.catPh==='fetch'){fetchStep(r,best);return;}
 if(r.catPh==='under'){underStep(r,best);return;}
 const front=r.catPh==='front',A=front?CA.front:CA.behind;
 // the ball is gone: scored, high, stopped short, running off, past us, or too long
 let why=null;
 if(best.scored)why='scored';else if(p.y>CA.liftY)why='lifted';else if(r.force)why='force';else if(r.catT>CA.abortT)why='time';
 else if(front){if(rel<SHOT.pin.back-1)why='past';else if(vf>1&&rel>A.near)why='away';else if(sp<CA.restV&&rel>SHOT.pin.front+0.3)why='stopped';}
 else{if(rel>(r.catFwd?SHOT.pin.fwdFront:-0.5))why='past';else if(sp<CA.restV&&!(r.catFwd&&recvRest(r)&&S.time-(r.rvRestT||(r.rvRestT=S.time))<CA.recv.rest))why='slow';else if(vf<-1)why='away';}
 if(why==='stopped'&&fetchPick(r,best)){r.catPh='fetch';r.catT=0;r.ftPh=null;CAS.fetch++;CAS.stoppedFetch++;fetchStep(r,best);return;}   // it died short of the leg and lies ahead: take it from above
 if(why==='stopped'&&dragLoose(r,best)){dragStep(r,best,D);return;}
 if(why==='stopped'&&hitLoose(r,best)){r.catPh='hit';r.catT=0;CAS.stoppedHit++;hitStep(r,best);return;}   // ...too near for that: worked from where it lies
 if(why){catchEnd(r,CA.cd,why);return;}
 const c=Math.max(2,front?-vf:vf),tAr=Math.max(0,((front?rel:-rel)-(front?0:r.catFwd?CA.recv.take.behind.stop:A.stop))/c);   // a ball from behind that has rolled under the rod to the forward foot has arrived
 const m=catchMan(r,clamp(p.z+best.v.z*tAr,-zl,zl),tAr);
 if(m){r.catMan=m.i;r.catO=m.o;}                                   // re-aim as the ball's line firms up; no man can make it = stay on the last
 r.aiMan=r.catMan;
 r.target=clamp(r.catO,-r.maxOff,r.maxOff);
 if(tAr<=CA.poseT){r.pinOn=true;r.pinPose=true;r.pinFwd=!!r.catFwd&&CA.recv.angle>0;r.pinA=(r.catFwd?CA.recv.angle:front?SHOT.pin.angle:A.angle)*dir;}else{r.pinOn=false;r.pinPose=false;r.pinFwd=false;r.pinA=null;}
}
// the passive raise: one rod, one frame, no hand on it; shared by benched rods, AI-off rods in training/trials, and a rod just switched onto
// only decides the angle (never r.target); returns the raise state it settled on
function rodHoldRaise(r){
 let bb=null,bd=1e9;
 for(const b of S.balls){if(b.scored)continue;const d=Math.abs(b.m.position.x-r.x);if(d<bd){bd=d;bb=b;}}
 if(!bb){r.raise=false;r.behindFlag=false;return false;}
 const rel=(bb.m.position.x-r.x)*(r.team===0?1:-1);
 if(inFootRange(r,bb,AIC.underFootBack)||(r.lhT>0&&inFootRange(r,bb))){r.raise=false;r.behindFlag=false;}   // ball at the feet (or the back guard holding the lift): never swing back through it
 else if(r.behindFlag){r.raise=true;if(rel>SWINGS.reach.overFootOffset+SWINGS.reach.overFoot)r.behindFlag=false;}   // evade's raise, held until the ball is well past
 else r.raise=false;
 return r.raise;
}
// auto-switch hand-over gate: true = don't give this seat this rod yet (it only withholds)
// releases when stopped, rebounding, out wide, already past or at the feet; maxHold caps it; off in training when the team's AI is off
function autoHoldRod(s,r,b){
 const H=CTRL.handover;
 if(!H||!H.on||!s||!r||!b)return false;
 if(H.roles.indexOf(r.role)<0)return false;                 // not a protected rod
 let hold=false;
 if(seatRod(s)!==r&&!(S.trn&&(r.trnHidden||!S.trn.ai[r.team]))){
  const dir=r.team===0?1:-1,bp=b.m.position;
  const closing=-b.v.x*dir;                                 // >0 = ball running at OUR own goal
  const rel=(bp.x-r.x)*dir;                                 // ball in front of (+) / behind (−) this rod
  // rear limit is -H.behind, not 0: a hard shot can step past the boot between two ticks
  const wide=Math.abs(bp.z-clamp(bp.z,r.baseZ[0]-r.maxOff,r.baseZ[0]+r.maxOff)); // z distance outside its slide range
  // only once the switch would hand this rod over (its zone, else the nearest in x), so the maxHold clock starts when you'd have got it
  const zi=zonePick(s,b);let wins=zi>=0&&s.rods[zi]===r;
  if(zi<0){const d0=Math.abs(bp.x-r.x);wins=true;for(let i=0;i<s.rods.length&&wins;i++)if(s.rods[i]!==r&&Math.abs(bp.x-s.rods[i].x)<d0)wins=false;}
  hold=wins&&closing>H.closing&&rel>-H.behind&&wide<=H.reach;
 }
 if(!hold){if(s.holdRod===r){s.holdRod=null;s.holdT=0;}return false;}  // save over (or never on) — release, and re-arm on the next attack
 if(s.holdRod!==r){s.holdRod=r;s.holdT=S.time;}             // gate just armed — start the clock
 const w=S.time-s.holdT<H.maxHold;                          // …and never withhold past the cap
 if(w&&S.asl)aslHit(r,'gkHold');
 return w;
}
// --- goal cover (CONFIG.ai.cover) ---
// the keeper and the defender share the mouth: a man's shadow is the stretch of goal line his body hides from the shot point
const CVB=new Float64Array(6),CVS=new Float64Array(6);
function coverMate(r){const want=r.role==='GK'?'DEF':'GK';for(const o of rods)if(o.team===r.team&&o.role===want)return o;return null;}
// writes each live man's shadow into CVB from slot k, returns the next free slot
function coverMen(r,o,ox,oz,gx,k){
 const t0=(r.x-ox)/(gx-ox||1e-3);
 if(t0<=0)return k;                             // behind the shot point: hides nothing
 const t=Math.max(t0,AIC.cover.tMin),h=AIC.gapAim.blockR/t;
 for(let i=0;i<r.baseZ.length;i++){if(!manLive(r,i))continue;const c=oz+(r.baseZ[i]+o-oz)/t;CVB[k*2]=c-h;CVB[k*2+1]=c+h;k++;}
 return k;
}
// sum of squared open gaps across the mouth [-m,m] (even gaps and more cover both score lower), plus a little for shadows that overlap
function coverGap(k,m){
 for(let a=0;a<k;a++){const l=CVB[a*2],h=CVB[a*2+1];let b=a-1;while(b>=0&&CVS[b*2]>l){CVS[b*2+2]=CVS[b*2];CVS[b*2+3]=CVS[b*2+1];b--;}CVS[b*2+2]=l;CVS[b*2+3]=h;}
 let x=-m,s=0,ov=0;
 for(let a=0;a<k&&x<m;a++){
  const l=CVS[a*2],h=CVS[a*2+1];
  if(l>x){const g=Math.min(l,m)-x;s+=g*g;}else if(x>-m)ov+=Math.max(0,Math.min(x,h,m)-Math.max(l,-m));
  if(h>x)x=h;
 }
 return (x<m?s+(m-x)*(m-x):s)+AIC.cover.overlap*ov;
}
// best slide offsets for `mine` (one or both of keeper/DEF) with `hold`'s men fixed at offset ho; the result array is reused
// the short line is held by a fitted rod (ws = its weight share), or by `hold` where it stands when ht (a human mate; a busy AI one never holds it); in a pair, handing it over costs short.swap, the mate crossing it short.side (both read off where the pair stands now)
function coverFit(ox,oz,gx,mine,hold,ho,ws,ht){
 const CV=AIC.cover,SH=CV.short,sh=SH&&SH.on,m=F.goalHalf*CV.mouth,n=mine.length,o=[0,0],bo=[0,0],gz=clamp(oz,-m,m);
 let lh='',ch='';
 const tag=()=>{let d=hold&&ht?shortOff(hold,ho,ox,oz,gx,gz,1e9):1e9,jh=-1;for(let j=0;j<n;j++){const e=shortOff(mine[j],o[j],ox,oz,gx,gz,1e9);if(e<d){d=e;jh=j;}}
  ch=n>1&&jh>=0?mine[jh].role+(shortSide(mine[1-jh],o[1-jh],ox,oz,gx,gz)<0?'-':'+'):'';return d;};
 const cost=()=>{
  let k=hold?coverMen(hold,ho,ox,oz,gx,0):0;
  for(let j=0;j<n;j++)k=coverMen(mine[j],o[j],ox,oz,gx,k);
  let c=coverGap(k,m);
  for(let j=0;j<n;j++)c+=CV.travel*Math.abs(o[j]-mine[j].target);
  if(sh){c+=shortCost(tag(),SH.cover*(ws==null?1:ws));if(lh&&ch)c+=ch[0]!==lh[0]?SH.swap:ch!==lh?SH.side:0;}
  return c;
 };
 const m0=mine[0].maxOff,m1=n>1?mine[1].maxOff:0,st=CV.grid,p=[0,0];
 if(sh&&n>1){o[0]=clamp(mine[0].target,-m0,m0);o[1]=clamp(mine[1].target,-m1,m1);tag();lh=ch;}
 let best=1e9;
 for(let a=-m0;a<=m0+1e-6;a+=st){o[0]=a;
  for(let b=-m1;b<=m1+1e-6;b+=st){o[1]=b;const c=cost();if(c<best){best=c;bo[0]=a;bo[1]=b;}}
 }
 // the grid is too coarse to see the cost valley the pair already sits in, so polish from the current slots too and keep the better
 const polish=(a0,b0)=>{
  p[0]=a0;p[1]=b0;o[0]=a0;o[1]=b0;let pc=cost();
  for(let s=st/2;s>=CV.refine;s/=2)for(let rep=0;rep<2;rep++)for(let j=0;j<n;j++)for(let sg=-1;sg<=1;sg+=2){
   o[0]=p[0];o[1]=p[1];o[j]=clamp(p[j]+sg*s,-mine[j].maxOff,mine[j].maxOff);
   const c=cost();if(c<pc){pc=c;p[j]=o[j];}
  }
  if(pc<best){best=pc;bo[0]=p[0];bo[1]=p[1];}
 };
 polish(bo[0],bo[1]);
 polish(clamp(mine[0].target,-m0,m0),n>1?clamp(mine[1].target,-m1,m1):0);
 return bo;
}
// the live man whose shadow sits nearest the middle of the mouth
function coverMan(r,o,ox,oz,gx){
 const t=Math.max((r.x-ox)/(gx-ox||1e-3),AIC.cover.tMin);let bi=-1,bd=1e9;
 for(let i=0;i<r.baseZ.length;i++){if(!manLive(r,i))continue;const d=Math.abs(oz+(r.baseZ[i]+o-oz)/t);if(d<bd){bd=d;bi=i;}}
 return bi;
}
// how far from the ball-to-goal line this rod can afford to stand: the slide it can still make before the ball gets to its boot
function coverReach(r,relFront){
 const CV=AIC.cover,E=AIC.defend.engage;
 if(relFront<=E)return CV.reachMax;
 const T=(relFront-E)/Math.max(Math.hypot(r.aiBVX,r.aiBVZ),CV.vFloor);   // a ball at rest still gets there, slowly
 return Math.min(CV.reachMax,DIFFS[teamDiff(r.team)].speed*CV.slide*CV.speedMul*Math.max(0,T-CV.slack));
}
// --- foresee (CONFIG.ai.foresee) ---
function foreD(r){const FS=AIC.foresee;return FS&&FS.on?FS.byDiff[teamDiff(r.team)]:null;}
// s this rod carries its late view of the ball on by
function foreLag(r,FD){const D=DIFFS[teamDiff(r.team)];return FD.see*((D.reactDelay||0)+D.react)*stReact(r);}
// a z past a side wall folded back off it
function foreWall(z){
 if(!AIC.foresee.wall)return z;
 const hw=F.W/2-BALL_R,k=CONFIG.physics.wallRest;
 for(let n=0;n<2;n++){if(z>hw)z=hw-(z-hw)*k;else if(z<-hw)z=-hw+(-hw-z)*k;}
 return clamp(z,-hw,hw);
}
// z the ball rolls in t s at vz, slowing on the floor
function foreRun(vz,t){const c=CONFIG.physics.floorFric;return c>0?vz*(1-Math.exp(-c*t))/c:vz*t;}
// where this rod reads a ball seen at z, vz to cross it, due in tta s (<= 0: not coming): carried on to now, then led to the crossing
function foreZ(r,z,vz,tta,predL){
 const FD=foreD(r);
 if(!FD)return tta>0&&tta<AIC.ttaMax?z+vz*tta*predL:z;
 const FS=AIC.foresee,lag=foreLag(r,FD);
 if(!(tta>0))return foreWall(z+foreRun(vz,lag));
 const tN=Math.max(0,tta-lag),run=foreRun(vz,tta);
 const w=predL*lerp(1,FD.farK,clamp((tN-FS.near)/Math.max(1e-3,FD.far-FS.near),0,1));   // a long look is a looser guess
 const h=Math.atan2(r.aiBVZ,r.aiBVX||1e-6);   // one draw per seen heading, whichever smoothing asks
 if(r.fsH==null||Math.abs(Math.atan2(Math.sin(h-r.fsH),Math.cos(h-r.fsH)))>FS.turn){r.fsH=h;r.fsE=rngR(rngAi(r.idx),-1,1);}
 return foreWall(z+run*w+r.fsE*FD.err*stErr(r)*Math.abs(run*w));
}
// the man to stand on pz: the aim error left once the rod has slid for T s, then the slide it takes; [man, offset], man -1 = none live
function foreMan(r,pz,T){
 const P=AIC.foresee.pick,reach=rodTopV(r)*P.reachK*T;
 let bi=-1,bo=0,be=1e9,ho=0,he=1e9;
 for(let i=0;i<r.baseZ.length;i++){
  if(!manLive(r,i))continue;
  const off=clamp(pz-r.baseZ[i],-r.maxOff,r.maxOff),got=r.offset+clamp(off-r.offset,-reach,reach);
  const e=Math.abs(pz-(r.baseZ[i]+got))+P.slideCost*Math.abs(off-r.offset);
  if(e<be){be=e;bi=i;bo=off;}
  if(i===r.aiMan){he=e;ho=off;}
 }
 if(r.aiMan>=0&&r.aiMan!==bi&&he-be<AIC.manHyst)return [r.aiMan,ho];
 return [bi,bo];
}
// the keeper's / DEF's read of the ball's z (CONFIG.ai.cover.track): a lighter smoothing than the reaction's, led by the lag that leaves (and, with flight on, by where a shot fired now would cross this rod)
function coverEye(r,b,D,tta,predL,relFront,dt){
 const TK=AIC.cover.track,p=b.m.position,inc=tta>0&&(foreD(r)||tta<AIC.ttaMax);
 if(!TK||!TK.on)return foreZ(r,r.aiBZ,r.aiBVZ,tta,predL);
 const tr=D.react*stReact(r)*TK.react,k=1-Math.exp(-dt/Math.max(.01,tr));
 if(r.aiTZ==null){r.aiTZ=p.z;r.aiTVZ=b.v.z;}
 r.aiTZ=lerp(r.aiTZ,p.z,k);r.aiTVZ=lerp(r.aiTVZ,b.v.z,k);
 if(inc)return TK.inc?foreZ(r,r.aiTZ,r.aiTVZ,tta,predL):foreZ(r,r.aiBZ,r.aiBVZ,tta,predL);   // coming at the rod: where it crosses (the lag is in tta's own clock)
 const lag=(D.reactDelay||0)*stReact(r)+tr;
 return r.aiTZ+r.aiTVZ*(lag*TK.lead+Math.max(0,relFront)/TK.shotV*TK.carry*TK.flight)*predL;
}
// rods.js: the AI hand's slide speed and acceleration multiplier, cover.slide while this keeper / DEF covers the goal with nothing else on, calm.v on a calm rod
function coverSlide(r,uSeat){return uSeat?1:(r.cvOn&&!r.act&&r.kickT<0?AIC.cover.slide:1)*(r.clOn?lerp(1,AIC.calm.v,r.clC):1);}
// --- calm (CONFIG.ai.calm) ---
// how far the play is from this rod: 0 = in it (tracks the ball's z), 1 = far off (stands its ground)
function calmK(r,b){
 const CM=AIC.calm;
 if(!CM||!CM.on||!b)return 0;
 const dir=r.team===0?1:-1,rel=(b.m.position.x-r.x)*dir,d=Math.abs(rel),R=rel<0?CM.behind:S.lastTouch===r.team?CM.own:CM.guard&&(r.role==='GK'||r.role==='DEF')?CM.guard:CM.ahead;
 let c=clamp((d-R[0])/(R[1]-R[0]),0,1);
 const cl=-Math.sign(rel)*b.v.x*dir;                 // >0 = closing on the rod
 if(c>0&&cl>0)c*=clamp((d/cl-CM.t[0])/(CM.t[1]-CM.t[0]),0,1);
 return c;
}
// the slide a standing rod takes for a wanted offset o: a calm one smooths it and sets off only once it is CM.dead out, a busy one takes it as it is
function calmGo(r,o,dt){
 const CM=AIC.calm,c=r.clC;
 if(!(S.time>r.clAt&&S.time-r.clAt<dt*1.5)){r.clT=r.target;r.clMv=false;}   // first call since an action owned the slide: start from where it is heading
 r.clAt=S.time;
 if(!(c>0)){r.clT=o;r.clMv=false;return o;}
 r.clOn=true;
 r.clT=lerp(r.clT,o,1-Math.exp(-dt/(CM.tau*c)));
 if(!r.clMv&&Math.abs(r.clT-r.target)>CM.dead*c)r.clMv=true;
 else if(r.clMv&&Math.abs(o-r.clT)<CM.settle){r.clMv=false;r.clT=o;return o;}   // caught up: the last bit, then it stands
 return r.clMv?r.clT:r.target;
}
// --- reading the holder (CONFIG.ai.read) ---
// per defending team: the hold it sees, its plan (set | bait | jump), the fitted keeper / DEF offsets, and what it learned of the opponent's shots
const RD=[{},{}],RDW={c:[],w:[],of:[],ln:[]};
const RDS={holds:0,shots:0,baits:0,jumps:0,tells:0,jostles:0,jT:0,jMv:0,jRev:0};   // soak tallies; jT / jMv / jRev = seconds, slide (u) and turns of the fitted rods against jostle.roles holds
function readReset(){
 const M=AIC.read.mem;
 for(let t=0;t<2;t++)RD[t]={mem:{tz:new Float64Array(M.bins),mv:new Float64Array(3),hs:0,hn:0,n:0},
  hr:null,t0:0,lost:0,bx:0,bz:0,bvz:0,ph:'set',commit:false,bait:false,bk:-1,jumpAt:Infinity,jT:0,tellT:-1,fitT:0,off:{},jo:{},jt:{},live:false,
  rh:null,rb:null,rt0:0,rz0:0,rjl:0,swT:-1,swS:false};
 for(const k in RDS)RDS[k]=0;
}
// the opposing rod (team u) holding a ball in this state, or null
function readHolder(u,x,y,z,vx){
 const H=AIC.read.hold;
 if(y>AIC.lowY||Math.abs(vx)>H.vx)return null;
 const d=u===0?1:-1;
 for(const o of rods){if(o.team!==u||o.trnHidden||H.roles.indexOf(o.role)<0)continue;const rel=(x-o.x)*d;if(rel>H.rel[0]&&rel<H.rel[1])return o;}
 return null;
}
// a learned count's pull on a prior: 1 = no lean, scaled by how much this difficulty uses it
function readLean(c,i,use){
 const a=AIC.read.mem.prior,n=c.length;let s=0;for(let k=0;k<n;k++)s+=c[k];
 return 1+((c[i]+a)/(s+n*a)*n-1)*use;
}
function readBin(tz,n){return clamp(Math.floor((tz/(F.goalHalf*AIC.read.onGoal)*0.5+0.5)*n),0,n-1);}
// a shot left a hold: where it was going, which way it was carried first, how long it was held
function readLearn(rd,b,gx){
 const RC=AIC.read,M=rd.mem,P=b.jlP,p=b.m.position,v=b.v,hw=F.W/2;
 let tz=p.z+v.z/v.x*(gx-p.x);
 if(Math.abs(tz)>hw)tz=Math.sign(tz)*(2*hw-Math.abs(tz));   // one bank off the wall
 if(Math.abs(tz)>F.goalHalf*RC.onGoal)return;
 const dc=RC.mem.decay;
 for(let i=0;i<M.tz.length;i++)M.tz[i]*=dc;
 for(let i=0;i<3;i++)M.mv[i]*=dc;
 M.tz[readBin(tz,M.tz.length)]+=1;
 const d=P.z-rd.rz0;M.mv[d<-RC.moveTol?0:d>RC.moveTol?2:1]+=1;
 M.hs=M.hs*dc+(S.time-rd.rt0);M.hn=M.hn*dc+1;M.n++;RDS.shots++;
}
// the keeper's / DEF's fitted offset while a hold is read, else undefined
function readOff(r){const rd=RD[r.team];return rd.live?rd.off[r.idx]:undefined;}
// --- the short line (CONFIG.ai.cover.short): ball to the nearest point of the mouth, held by the keeper or the DEF ---
// d, or nearer: how far this rod's nearest live man at offset o stands off the line from (bx,bz) to (gx,gz)
function shortOff(r,o,bx,bz,gx,gz,d){
 const t=(r.x-bx)/(gx-bx||1e-3);
 if(t<=0||t>1)return d;
 const zl=bz+(gz-bz)*t;
 for(let i=0;i<r.baseZ.length;i++)if(manLive(r,i))d=Math.min(d,Math.abs(zl-r.baseZ[i]-o));
 return d;
}
// which side of its own short-line point the rod's nearest live man stands (signed u; 0 off the line's span)
function shortSide(r,o,bx,bz,gx,gz){
 const t=(r.x-bx)/(gx-bx||1e-3);if(t<=0||t>1)return 0;
 const zl=bz+(gz-bz)*t;let d=1e9;
 for(let i=0;i<r.baseZ.length;i++)if(manLive(r,i)){const e=r.baseZ[i]+o-zl;if(Math.abs(e)<Math.abs(d))d=e;}
 return d<1e8?d:0;
}
function shortCost(d,w){return d<1e8?w*Math.max(0,d-AIC.cover.short.tol):0;}
// best slide offsets for `mine` against every shot the hold can become, weighted; the other rows stand where they are
function readFit(rd,t,mine){
 const RC=AIC.read,dif=teamDiff(t),M=rd.mem,use=RC.mem.use[dif]||0,hr=rd.hr,gx=t===0?-F.L/2:F.L/2,dg=Math.sign(gx-rd.bx)||1;
 const B=AIC.gapAim.blockR,sf=RC.soft,hw=F.W/2-BALL_R;
 // where the holder can strike from: the holding man's reach around the ball
 let mi=0,md=1e9;for(let i=0;i<hr.baseZ.length;i++){const d=Math.abs(hr.baseZ[i]+hr.offset-rd.bz);if(d<md){md=d;mi=i;}}
 const lo=Math.max(-hw,hr.baseZ[mi]-hr.maxOff+(rd.bz-hr.baseZ[mi]-hr.offset)),hi=Math.min(hw,hr.baseZ[mi]+hr.maxOff+(rd.bz-hr.baseZ[mi]-hr.offset));
 const C=RDW.c,W=RDW.w,OF=RDW.of;C.length=0;W.length=0;OF.length=0;
 const nT=RC.targets,mb=M.tz.length;
 let ws=0;
 for(let j=0;j<RC.moves.length;j++){
  const sz=clamp(rd.bz+RC.moves[j],lo,hi),mv=RC.moves[j];
  let pm=RC.moveP[j]*readLean(M.mv,mv<-RC.moveTol?0:mv>RC.moveTol?2:1,use);
  for(let k=0;k<nT;k++){
   const tz=(nT>1?k/(nT-1)*2-1:0)*F.goalHalf*RC.aim,bn=readBin(tz,mb);
   let w=pm*RC.tzP[k]*readLean(M.tz,bn,use);
   if(rd.bait&&bn===rd.bk)w*=rd.ph==='bait'?RC.bait.leave:rd.ph==='jump'?RC.bait.take:1;
   C.push(sz,tz);W.push(w);ws+=w;
  }
 }
 // the rows already standing in the way: every man not being fitted, either team
 const n=W.length;
 for(let c=0;c<n;c++){
  const sz=C[c*2],tz=C[c*2+1];let op=1;
  for(const o of rods){
   if(o===hr||o.trnHidden||mine.indexOf(o)>=0||(o.x-rd.bx)*dg<RC.minAhead||(gx-o.x)*dg<0)continue;
   const zl=sz+(tz-sz)*(o.x-rd.bx)/(gx-rd.bx);
   for(let i=0;i<o.baseZ.length;i++){if(!manLive(o,i))continue;op*=1-clamp((B+sf-Math.abs(zl-o.baseZ[i]-o.offset))/(2*sf),0,1);}
  }
  OF.push(op*W[c]/(ws||1));
 }
 const LN=RDW.ln;LN.length=0;
 for(let c=0;c<n;c++){const sz=C[c*2],tz=C[c*2+1];for(const o of mine)LN.push(sz+(tz-sz)*(o.x-rd.bx)/(gx-rd.bx));}
 const nm=mine.length,o=[0,0],bo=[0,0],an=[0,0];
 for(let j=0;j<nm;j++)an[j]=mine[j].target-(rd.jo[mine[j].idx]||0);   // slide is costed from the last fit, not the jostled spot
 // the short line: a keeper / DEF not being fitted holds it where it stands
 const SH=AIC.cover.short,sh=SH&&SH.on,gh=F.goalHalf*AIC.cover.mouth,sgz=clamp(rd.bz,-gh,gh);let sfd=1e9;
 if(sh)for(const q of rods)if(q.team===t&&(q.role==='GK'||q.role==='DEF')&&!q.trnHidden&&mine.indexOf(q)<0)sfd=shortOff(q,q.offset,rd.bx,rd.bz,gx,sgz,sfd);
 const cost=tr=>{
  let s=0;
  for(let c=0;c<n;c++){let op=OF[c];if(op<1e-6)continue;
   for(let j=0;j<nm;j++){const r=mine[j],zl=LN[c*nm+j];
    if((r.x-rd.bx)*dg<RC.minAhead)continue;
    for(let i=0;i<r.baseZ.length;i++){if(!manLive(r,i))continue;op*=1-clamp((B+sf-Math.abs(zl-r.baseZ[i]-o[j]))/(2*sf),0,1);}}
   s+=op;}
  if(sh){let d=sfd;for(let j=0;j<nm;j++)if((mine[j].x-rd.bx)*dg>=RC.minAhead)d=shortOff(mine[j],o[j],rd.bx,rd.bz,gx,sgz,d);s+=shortCost(d,SH.read);}
  if(tr)for(let j=0;j<nm;j++)s+=RC.travel*Math.abs(o[j]-an[j]);
  return s;
 };
 const m0=mine[0].maxOff,m1=nm>1?mine[1].maxOff:0,st=RC.grid;
 let best=1e9;
 for(let a=-m0;a<=m0+1e-6;a+=st){o[0]=a;
  for(let b=-m1;b<=m1+1e-6;b+=st){o[1]=b;const c=cost(true);if(c<best){best=c;bo[0]=a;bo[1]=b;}}}
 const p=[bo[0],bo[1]];
 for(let s=st/2;s>=RC.refine;s/=2)for(let rep=0;rep<2;rep++)for(let j=0;j<nm;j++)for(let sg=-1;sg<=1;sg+=2){
  o[0]=p[0];o[1]=p[1];o[j]=clamp(p[j]+sg*s,-mine[j].maxOff,mine[j].maxOff);
  const c=cost(true);if(c<best){best=c;p[j]=o[j];}
 }
 // --- the jostle: a fresh spot per rod when its timer runs out, drawn by how well it covers with the mate where it stands ---
 const JO=RC.jostle,amp=JO&&byTeam(JO.on,t)&&rd.ph==='set'&&!rd.swS&&JO.roles.indexOf(hr.role)>=0?JO.amp[dif]||0:0;
 if(amp>0){
  const R=rngFor('jostle',t),JW=RDW.jw||(RDW.jw=[]),ev=JO.every[dif]||JO.every.pro;
  for(let j=0;j<nm;j++){const r=mine[j],k=r.idx;
   if(S.time<(rd.jt[k]||0))continue;
   for(let q=0;q<nm;q++)o[q]=clamp(p[q]+(rd.jo[mine[q].idx]||0),-mine[q].maxOff,mine[q].maxOff);
   const cur=o[j];let cm=1e9;JW.length=0;
   for(let q=0;q<JO.n;q++){const u=(q/(JO.n-1)*2-1)*amp,z=clamp(p[j]+u,-r.maxOff,r.maxOff);
    if(Math.abs(z-cur)<JO.step)continue;
    o[j]=z;const c=cost(false);JW.push(c,u);if(c<cm)cm=c;}
   let s=0;for(let q=0;q<JW.length;q+=2){JW[q]=Math.exp(-(JW[q]-cm)/JO.slack);s+=JW[q];}
   let x=R()*s;for(let q=0;q<JW.length;q+=2){x-=JW[q];if(x<=0||q===JW.length-2){rd.jo[k]=JW[q+1];break;}}
   rd.jt[k]=S.time+rngR(R,ev[0],ev[1]);RDS.jostles++;
  }
 }else for(let j=0;j<nm;j++)rd.jo[mine[j].idx]=0;
 // a refit can hand the short line to the other rod under a standing jostle: the rod nearest it in the fit goes back on its fit
 if(sh&&amp>0){
  let d=sfd,bj=-1,bd=sfd;
  for(let j=0;j<nm;j++){const r=mine[j];if((r.x-rd.bx)*dg<RC.minAhead)continue;
   d=shortOff(r,clamp(p[j]+(rd.jo[r.idx]||0),-r.maxOff,r.maxOff),rd.bx,rd.bz,gx,sgz,d);
   const e=shortOff(r,p[j],rd.bx,rd.bz,gx,sgz,1e9);if(e<bd){bd=e;bj=j;}}
  if(d>SH.tol&&bj>=0)rd.jo[mine[bj].idx]=0;
 }
 for(let j=0;j<nm;j++){const r=mine[j];rd.off[r.idx]=clamp(p[j]+(rd.jo[r.idx]||0),-r.maxOff,r.maxOff);}
}
// once a step: learn from the real ball, then read the hold the keeper sees and keep the plan
function readTick(dt){
 const RC=AIC.read;
 if(!RC)return;
 if(!RD[0].mem)readReset();
 for(let t=0;t<2;t++){
  if(!byTeam(RC.on,t)){RD[t].live=false;RD[t].hr=null;continue;}
  const rd=RD[t],u=1-t,gx=t===0?-F.L/2:F.L/2,dg=gx>0?1:-1,dif=teamDiff(t);
  // --- memory: the real ball ---
  if(rd.rh&&rd.rb&&!rd.rb.scored&&(rd.rb.jlN|0)!==rd.rjl&&rd.rb.jlTm===u&&rd.rb.v.x*dg>RC.shotV&&S.time-rd.rt0>=RC.hold.minT)readLearn(rd,rd.rb,gx);
  let rb=null,rh=null;
  for(const b of S.balls){if(b.scored)continue;const p=b.m.position;rh=readHolder(u,p.x,p.y,p.z,b.v.x);if(rh){rb=b;break;}}
  if(rh!==rd.rh||rb!==rd.rb){rd.rh=rh;rd.rb=rb;rd.rt0=S.time;rd.rz0=rb?rb.m.position.z:0;}
  if(rb)rd.rjl=rb.jlN|0;
  // --- the hold as the keeper sees it ---
  let g=null,d=null;for(const o of rods)if(o.team===t){if(o.role==='GK')g=o;else if(o.role==='DEF')d=o;}
  if(!g||S.phase!=='play'){rd.live=false;rd.hr=null;continue;}
  const D=DIFFS[dif];let vh=null;
  for(const b of S.balls){if(b.scored)continue;const pv=aiView(g,b,(D.reactDelay||0)*stReact(g)),p=pv.m.position;
   vh=readHolder(u,p.x,p.y,p.z,pv.v.x);if(vh){rd.bx=p.x;rd.bz=p.z;rd.bvz=pv.v.z;break;}}
  if(!vh){if(rd.hr&&(rd.lost+=dt)<RC.hold.grace)vh=rd.hr;else{rd.hr=null;rd.live=false;continue;}}
  else rd.lost=0;
  const R=rngFor('read',t);
  if(vh!==rd.hr){
   rd.hr=vh;rd.t0=S.time;rd.tellT=-1;rd.commit=false;rd.fitT=0;rd.off={};rd.jo={};rd.jt={};rd.swT=-1;rd.swS=false;RDS.holds++;
   const BT=RC.bait,M=rd.mem;
   rd.bait=R()<(BT.p[dif]||0);rd.ph=rd.bait?'bait':'set';rd.bk=-1;rd.jumpAt=Infinity;
   if(rd.bait){
    // bait the lane they like best: a draw over the aim bins as learned
    const use=RC.mem.use[dif]||0,n=M.tz.length;let s=0;const w=[];
    for(let i=0;i<n;i++){w[i]=readLean(M.tz,i,use);s+=w[i];}
    let x=R()*s;rd.bk=n-1;for(let i=0;i<n;i++){x-=w[i];if(x<=0){rd.bk=i;break;}}
    rd.jumpAt=rd.t0+(M.hn>0.5?M.hs/M.hn:BT.t0)*rngR(R,BT.at[0],BT.at[1]);RDS.baits++;
   }
  }
  if(S.time-rd.t0<RC.hold.minT){rd.live=false;continue;}
  // --- the tell, seen a reaction later ---
  const hr=rd.hr,tell=hr.kickT>=0||Math.abs(hr.angVel||0)>RC.tell.w||Math.abs(rd.bvz)>RC.tell.vz;
  if(tell&&rd.tellT<0){rd.tellT=S.time;RDS.tells++;}
  if(hr.kickT>=0){if(rd.swT<0)rd.swT=S.time;}else rd.swT=-1;
  const sw=rd.swT>=0&&S.time-rd.swT>=joltRT(g);if(sw&&!rd.swS)rd.fitT=0;rd.swS=sw;   // a swing seen: the jostle stops on the fit
  const seen=rd.tellT>=0&&S.time-rd.tellT>=joltRT(g);
  if(rd.ph==='bait'&&(seen||S.time>=rd.jumpAt)){rd.ph='jump';rd.jT=S.time;rd.fitT=0;RDS.jumps++;}
  else if(rd.ph==='jump'&&S.time-rd.jT>RC.bait.hold){rd.ph='set';rd.bait=false;rd.fitT=0;}
  if(rd.ph==='set'&&seen&&!rd.commit){rd.commit=true;rd.fitT=0;}   // the tell: refit at once
  // --- fit the keeper and the DEF it can move ---
  const dirT=t===0?1:-1,mine=[];
  for(const o of [g,d])if(o&&!o.trnHidden&&!isUserRod(o)&&isActiveRod(o)&&!o.act&&!o.force&&(o===g||(rd.bx-o.x)*dirT>RC.defAhead))mine.push(o);
  for(const o of [g,d])if(o&&mine.indexOf(o)<0)delete rd.off[o.idx];
  if(!mine.length){rd.live=false;continue;}
  if((rd.fitT-=dt)<=0){rd.fitT=RC.every;readFit(rd,t,mine);}
  rd.live=true;
  if(RC.jostle&&RC.jostle.roles.indexOf(hr.role)>=0){RDS.jT+=dt;
   for(const o of mine){RDS.jMv+=Math.abs(o.vz||0)*dt;const sg=Math.abs(o.vz||0)>2?Math.sign(o.vz):0;if(sg&&o.rdSg&&sg!==o.rdSg)RDS.jRev++;if(sg)o.rdSg=sg;}}
 }
}
// z this keeper/DEF man takes to share the goal with its mate; NaN when this rod is the one playing the ball (or has no mate to share with)
// the DEF covers once the ball is cover.defAhead out in front of it (an ATT's hold sits 11-16 ahead); nearer, or behind, it is its to play, so it stays on the ball's z
function coverZ(r,bzp,relFront,dt){
 const CV=AIC.cover,SH=CV.short,E=AIC.defend.engage,dir=r.team===0?1:-1,gk=r.role==='GK',mate=coverMate(r);
 if(!mate||mate.trnHidden){r.cvM=0;return NaN;}
 const g=gk?r:mate,d=gk?mate:r,bx=r.aiBX,gx=dir>0?-F.L/2:F.L/2;
 const relD=(bx-d.x)*dir,dEng=relD>CV.defAhead||readOff(d)!==undefined,gEng=(bx-g.x)*dir>E;
 const wide=r.cvW=gk&&Math.abs(r.aiBZ-clamp(r.aiBZ,g.baseZ[0]-g.maxOff,g.baseZ[0]+g.maxOff))>CV.gkWide;   // out beyond the keeper's slide: the DEF takes it, the keeper holds the goal
 if(gk?!gEng&&!wide:!dEng){r.cvM=0;return NaN;}
 const close=-r.aiBVX*dir,shot=clamp((close-CV.shotV[0])/(CV.shotV[1]-CV.shotV[0]),0,1),s=Math.max(clamp((relD-CV.defAhead)/CV.blend+1,0,1),shot),ox=lerp(d.x+dir*CV.nomAhead,bx,s),oz=bzp*lerp(CV.nomZ,1,s);   // real ball once it is out in front or flying at goal, else an assumed shot point
 const pair=dEng&&gEng&&!isUserRod(mate)&&!mate.act&&!mate.force&&isActiveRod(mate),mode=pair?2:1;
 if(r.cvM!==mode||(r.cvT-=dt)<=0){
  r.cvM=mode;r.cvT=CV.every;
  if(pair){const o=coverFit(ox,oz,gx,[g,d],null,0,s);g.cvO=o[0];d.cvO=o[1];mate.cvM=2;mate.cvT=CV.every;}
  else r.cvO=coverFit(ox,oz,gx,[r],mate,mate.offset,s,isUserRod(mate)&&(!gk||dEng))[0];   // a mate off the plan counts where it stands, not where it is heading
 }
 const ro=readOff(r);let co=ro===undefined?r.cvO:ro;   // a read hold: stand against the shots it can become (CONFIG.ai.read)
 // the short line from a real shot point: a keeper whose DEF is not on it right now stands on it
 if(gk&&ro===undefined&&SH&&SH.on&&s>0.5){
  const m=F.goalHalf*CV.mouth,gz=clamp(oz,-m,m),t=(r.x-ox)/((gx-ox)||1e-3);
  if(t>0&&t<=1&&shortOff(d,d.offset,ox,oz,gx,gz,1e9)>SH.back){const lo=oz+(gz-oz)*t-r.baseZ[0];co=clamp(clamp(co,lo-SH.tol,lo+SH.tol),-r.maxOff,r.maxOff);}
 }
 let z;
 if(gk)z=r.baseZ[0]+co;
 else{
  const mi=coverMan(r,co,ox,oz,gx);
  r.aiMan=r.cvMan=mi;                           // man selection keeps this man, so the rod lands on the fitted offset
  z=r.baseZ[mi]+co;
 }
 // the line a rod falls back to as the ball nears: to the goal centre for a ball at rest, the ball's own line for one flying at goal (not one going past the post)
 const iz=bzp*(1-clamp((r.x-bx)/((gx-bx)||1e-3),0,1));
 let ln=iz,zc=0,fo=0;
 if(shot>0){
  const k=r.aiBVZ/r.aiBVX*DIFFS[teamDiff(r.team)].pred*stPred(r),zg=r.aiBZ+k*(gx-bx);   // its read of the shot along the heading it sees: where it crosses the goal line, and this rod
  zc=r.aiBZ+k*(r.x-bx);fo=clamp((F.goalHalf+BALL_R+CV.gkPost-Math.abs(zg))/CV.gkPost,0,1);
  ln=lerp(iz,bzp,shot*fo);
 }
 const Rb=coverReach(r,relFront),R=gk&&!dEng?(wide?lerp(CV.reachMax,Rb,shot):Math.min(Rb,CV.playReach)):Rb;   // a wide ball is no reason to stay on its line, unless it is flying at the goal
 const cz=ln+clamp((z-ln)*CV.mix,-R,R);
 if(!gk||!(shot>0)||!CV.gkFollow)return cz;
 return lerp(cz,zc,shot*CV.gkFollow*fo);   // a shot going in: the keeper goes for it
}
 function aiUpdate(dt){
  recordBalls();               // snapshot every ball's true state this step so rods can read it delayed
  rodRecord();                 // and every rod's, for the other team's delayed look (CONFIG.ai.rodView)
  pickActiveRods(dt);
  readTick(dt);                // the keeper and DEF read a held ball (CONFIG.ai.read)
  const Dred=DIFFS[teamDiff(0)];
  const Dblue=DIFFS[teamDiff(1)];
  const GA=AIC.gapAim,FC=AIC.force;
  for(const r of rods){
   if(isUserRod(r))continue;
   r.raiseKeep=false;                     // an inherited raise (js/seats.js) dies the moment the AI has the rod back
   r.force=false;                         // set below once the rod has its ball; slideBlocked reads it
   r.cvOn=false;                          // covering the goal this step (rods.js slides it at cover.slide)
   r.clOn=false;r.clC=0;                  // calm this step (calmGo), and how calm
   // training: a hidden rod or an AI-off team never chases or swings
   // TRN.lift[team] picks flat obstacle (false) or the passive raise (true)
   if(S.trn&&(r.trnHidden||!S.trn.ai[r.team])){
    if(r.act==='retrieve')retrieveEnd(r,0);
    else if(r.act==='catch')catchEnd(r,0);
    else if(r.act==='wall')wallPopEnd(r,0);
    r.act=null;r.aimEv=null;r.target=r.offset;
    if(!r.trnHidden&&S.trn.lift&&S.trn.lift[r.team])rodHoldRaise(r);
    else{r.raise=false;r.behindFlag=false;}
    continue;
   }
   r.aimEv=null;                          // cleared each frame; set only while gap-aiming (debug + hold read it)
   // how many men are still on the pitch (a cannonball can remove them); none = out of the aim/kick logic
   let liveN=0;for(let i=0;i<r.baseZ.length;i++)if(manLive(r,i))liveN++;
   if(!liveN){if(r.act==='retrieve')retrieveEnd(r,0);else if(r.act==='catch')catchEnd(r,0);else if(r.act==='wall')wallPopEnd(r,0);r.raise=false;r.behindFlag=false;r.act=null;continue;}
   // --- post-kick hold-evade (CONFIG.ai.heldFwd) ---
   // after a kick a slow ball in the drop-sweep window keeps the rod forward and slides the men away; re-aim and re-kick are suppressed until it leaves
   const HF=AIC.heldFwd;
   if(HF.on&&(r.heldFwd||r.evadeHold>0)){
    let hb=null,hd=1e9;const hdir=r.team===0?1:-1;
    for(const b of S.balls){if(b.scored)continue;const rel=(b.m.position.x-r.x)*hdir;
     if(rel<-HF.xBack||rel>HF.xFront)continue;
     const ad=Math.abs(rel);if(ad<hd){hd=ad;hb=b;}}
    if(hb&&hb.v.length()<HF.maxSpeed){
     const cz=FOOT_BOX.z+BALL_R+HF.zMargin,bz=hb.m.position.z;
     const fh=FC.on&&deadzoneMult(hb.cur)===1&&deadLeft(hb)<FC.left,push=fh&&inLaneZ(r,bz,cz);   // forced: keep sliding away while still over the ball, whatever the budget says
     if(!r.evadeSpent||push){
      r.evadeHold=(r.evadeHold||0)+dt;                          // latch: persists past the swing's completion so re-aim can't re-grab the ball
      if(r.evadeHold<HF.abortT||push){                          // within the budget → slide AWAY + suppress re-aim/kick
       const prefer=evadeDir(r,hb,cz,AIC.evade.vz);                    // committed once per latch — genuinely no dither
       const o=clearNear(r,bz,cz,prefer);
       if(o!=null)r.target=o;
       r.aiMan=-1;                                              // free man-index hysteresis for the post-release re-pick
       if(dbgLogRod===r)dbgRod(r,'HELD-ESC','rel='+((hb.m.position.x-r.x)*hdir).toFixed(1)+' tgt='+r.target.toFixed(1)+' t='+r.evadeHold.toFixed(1));
       continue;
      }
      r.evadeSpent=true;                                        // budget spent: stop pinning, drop when z-clear, let the dead-ball redrop relieve it
      if(dbgLogRod===r)dbgRod(r,'HELD-SPENT','evade budget spent — releasing to dead-ball');
     }else if(fh&&r.kickT>=0)continue;                          // forced and clear of the ball: let the swing drop before going back to it
     // spent: fall through to the normal path
    }else{r.evadeHold=0;r.evadeSpent=false;r.evadeDir=0;}       // ball left the x-window / sped up → rearm (fresh direction next time)
   }
   if(!isActiveRod(r)){
    if(dbgLogRod===r)dbgRod(r,'BENCH');
    if(r.act==='retrieve')retrieveEnd(r,0);          // benched mid-retrieve: let go of the pin and the lift
    else if(r.act==='catch')catchEnd(r,0);
    else if(r.act==='run')runEnd(r,'benched');
    else if(r.act==='recv')recvEnd(r,'benched');
    else if(r.act==='wall')wallPopEnd(r,0);
    // lane-holding means don't aim/kick; raise stays live on the bench or a rod fresh off a serve sits in the ball's path
    rodHoldRaise(r);
    continue;
  }   // a resting hand: hold its lane, block passively
   const D=r.team===0?Dred:Dblue;
   let best=null,bd=1e9;
   for(const b of S.balls){if(b.scored)continue;
    const d=Math.abs(b.m.position.x-r.x);if(d<bd){bd=d;best=b;}}
   if(!best){r.target=0;r.raise=false;r.behindFlag=false;continue;}
   // from here 'best' is a delayed proxy (real ball at .real); nearest-ball selection above stays live
   best=aiView(r,best,(D.reactDelay||0)*stReact(r));
   const k=1-Math.exp(-dt/Math.max(.02,D.react*stReact(r)));   // rea stat + stamina fade
   const predL=D.pred*stPred(r);                               // iq stat scales trajectory anticipation
  r.aiBX=lerp(r.aiBX,best.m.position.x,k);
  r.aiBZ=lerp(r.aiBZ,best.m.position.z,k);
  r.aiBVX=lerp(r.aiBVX,best.v.x,k);
  r.aiBVZ=lerp(r.aiBVZ,best.v.z,k);
  // aim error drifts toward a fresh target instead of snapping
  r.aiErrT-=dt;
  if(r.aiErrT<=0){const R=rngAi(r.idx);r.aiErrT=rngR(R,AIC.errEvery[0],AIC.errEvery[1]);r.aiErrTarget=rngR(R,-D.err,D.err)*stErr(r);r.aiGoalZ=rngR(R,-1,1);r.aiIQ=R()<clamp((D.iq||0)*stIQ(r),0,1);}
  r.aiErr=lerp(r.aiErr,r.aiErrTarget,Math.min(1,AIC.errLerp*dt));
  const dir=r.team===0?1:-1,eK=1-(r.clC=calmK(r,best));   // a calm rod has no aim error or aim bend
  const tta=r.aiBVX!==0?(r.x-r.aiBX)/r.aiBVX:-1;
  let pz=foreZ(r,r.aiBZ,r.aiBVZ,tta,predL);   // where it crosses this rod (CONFIG.ai.foresee)
  pz+=r.aiErr*eK;
  // goal targeting: aim at a spot in the mouth (tight when accurate, sprayed when not) and shift the man to the side that sends it there; clamped small so the foot connects
  const bp0=best.m.position;
  const relFront=(bp0.x-r.x)*dir;               // ball ahead(+)/behind(−) this rod, dir-relative
  const force=r.force=FC.on&&relFront>-DEAD.live.back&&relFront<DEAD.live.ahead&&deadzoneMult(best.real.cur)===1&&deadLeft(best.real)<FC.left;   // the whistle is close and the ball is in this rod's reach (not a dead zone): stop deliberating and play it
  const DEF=AIC.defend,CV=AIC.cover;
  const gd=r.role==='GK'||r.role==='DEF',cbz=gd?coverEye(r,best,D,tta,predL,relFront,dt):0;   // read every step, so it is current when the cover takes over
  const cvz=(CV.on&&!force&&gd&&bp0.y<AIC.lowY)?coverZ(r,cbz,relFront,dt):NaN;
  if(cvz===cvz){
   r.cvOn=true;
   const cmt=r.aiIQ||r.cvW||(CV.short&&byTeam(CV.short.commit,r.team)&&readOff(r)!==undefined);   // a keeper never half-chases a ball it can't reach, nor half-holds a read fit
   pz=lerp(cbz+r.aiErr*eK,cvz,cmt?1:CV.dumbBias[teamDiff(r.team)]);   // cover: split the mouth with the other of keeper/DEF
  }else if(DEF.on && (r.role==='GK'||r.role==='DEF') && bp0.y<AIC.lowY && relFront>DEF.engage){
   // --- defending an incoming ball ---
   // sit on the ball-to-own-goal line so GK and DEF cover the shot at two depths
   const ogx=dir>0?-F.L/2:F.L/2;                 // this rod's OWN goal x
   const bzp=foreZ(r,r.aiBZ,r.aiBVZ,tta,predL);   // predicted ball z (smoothed)
   const t=clamp((r.x-r.aiBX)/((ogx-r.aiBX)||1e-3),0,1); // fraction ball→goal at this rod's x
   const iz=bzp*(1-t);                           // z where the ball→goal-centre line crosses this rod
   pz=lerp(pz,iz,DEF.lineBias*(r.aiIQ?1:DEF.dumbBias)); // smart rods commit; dumb rods only lean in
  }else if(bp0.y<AIC.lowY){
   // --- attacking / clearing: angle the strike toward the opponent goal ---
   const goalX=dir>0?F.L/2:-F.L/2, dx=Math.max(8,Math.abs(goalX-bp0.x)), acc=stAim(r,D.aim!=null?D.aim:0.6);
   const spray=(r.aiGoalZ||0)*(1-acc)*F.goalHalf*SWINGS.shoot.aim.spread;
   let gz;
   if(GA.gap&&r.aiIQ&&acc>=SWINGS.shoot.aim.minAcc){
    // smart + accurate: steer at the widest open lane, with reduced spray on top
    const ev=shotEval(r.team,bp0.x,bp0.z,undefined,aimCone(r));r.aimEv=ev;
    gz=clamp(ev.best.tz+spray*SWINGS.shoot.aim.sprayMix,-F.goalHalf*AIC.aimGoalZ,F.goalHalf*AIC.aimGoalZ);
   }else{
    gz=clamp(spray,-F.goalHalf*AIC.aimGoalZ,F.goalHalf*AIC.aimGoalZ); // old centre + full spray
   }
   pz+=clamp(-((gz-bp0.z)/dx)*SWINGS.shoot.aim.gain,-SWINGS.shoot.aim.max,SWINGS.shoot.aim.max)*eK;
  }
  if(force)pz=bp0.z;                            // square up on the ball, no aim bend or drifting error
  if(r.role==='GK')pz=clamp(pz,-F.goalHalf-AIC.gkPad,F.goalHalf+AIC.gkPad);
  const bp=best.m.position;
   const relReal=(bp.x-r.x)*dir;           // depth in the rod's delayed view
  const speed=best.v.length();
  const approach=best.v.x*dir;            // >0 = ball closing on this rod's front face (read by clearLane/evade)
  // x-distance from the ball to this rod's own goal line
  const ownGx=dir>0?-F.L/2:F.L/2;
  const goalDist=Math.abs(bp.x-ownGx);
  const slow=speed<AIC.slowSpeed;
   // --- alignment against the ball as seen by the rod (skips removed men) ---
  const mz=nearestFootZ(r,bp.z),dz=Math.abs(bp.z-mz);
  const overFoot=relReal>(SWINGS.reach.overFootOffset-SWINGS.reach.overFoot) && relReal<(SWINGS.reach.overFootOffset+SWINGS.reach.overFoot); // ball in the forward-offset feet zone (mostly in front of the men, not behind)
  const inFront=relReal>SWINGS.reach.inFrontMin&&relReal<SWINGS.reach.inFrontMax;// ball ahead within a forward swing
  // wall-hug rescue: a wall ball beyond the outermost man's range is still in capsule reach, so count it aligned and swing it loose
  const wallHug=Math.abs(bp.z)>F.W/2-SWINGS.reach.wallReach && Math.abs(r.offset)>r.maxOff-SWINGS.reach.wallSlack
                && (bp.z-mz)*r.offset>0 && dz<SWINGS.reach.wallReach;
  const aligned=dz<(slow?SWINGS.reach.alignSlow:SWINGS.reach.alignFast)||wallHug||(force&&dz<FC.align);
  // --- raise latch: evade's raise (behindFlag) is held until the ball reaches the feet or is well past ---
  // footStuck (full back-reach) vetoes back-swing actions; latchStuck (tight under-foot reach) drops the latch
  const footStuck=inFootRange(r,best);
  // ...or the back guard is holding this rod's lift with a ball in reach
  const latchStuck=inFootRange(r,best,AIC.underFootBack)||(r.lhT>0&&footStuck);
  if(latchStuck){r.raise=false;r.behindFlag=false;}   // ball right at the feet: drop, never swing back through it
  else if(r.behindFlag){r.raise=true;if(overFoot||relReal>SWINGS.reach.overFootOffset+SWINGS.reach.overFoot)r.behindFlag=false;}
  else r.raise=false;
  // --- lane-clear action (r.act='lane') ---
  // make way for a teammate behind us about to hit the ball forward through our row; runs before safeRaise/evade
  // slides out of the corridor, then lifts once the back-swing can't clip; releases at CL.release, a struck ball holds it open until CL.passed
  const CL=AIC.clearLane;
  if(r.act==='lane'){
   r.actT+=dt;
   const struck=approach>CL.throughV;
   if(relReal>(struck?CL.passed:CL.release)||bp.y>AIC.lowY||r.actT>CL.abortT||(!struck&&!laneMate(r,best))){
    r.act=null;r.laneDir=0;r.laneCd=CL.cd;
   }
  }else if(CL.on&&!r.act&&(r.laneCd||0)<=0&&bp.y<AIC.lowY&&relReal<CL.behind&&relReal>-CL.nearBall&&laneMate(r,best)){
   r.act='lane';r.actT=0;r.laneDir=0;
  }
  if(r.act==='lane'){
   const cz=FOOT_BOX.z+BALL_R+CL.laneMargin,blocked=inLaneZ(r,bp.z,cz);
   r.raise=false;                          // the men stay down: the slide clears z
   r.behindFlag=false;                     // the action owns the angle — no latch to release
   if(blocked){
    if(!r.laneDir){const o0=clearOffset(r,bp.z,cz,0);r.laneDir=(o0!=null&&o0>=r.offset)?1:-1;} // committed once, like evadeDir
    const o=clearNear(r,bp.z,cz,r.laneDir);
    if(o!=null)r.target=o;
   }else r.target=r.offset;                 // already out of the corridor: hold, don't drift off our spot
   r.aiMan=-1;                              // free the man-index hysteresis for the re-pick on handover
   if(dbgLogRod===r)dbgRod(r,'ACT:lane','rel='+relReal.toFixed(1)+' appr='+approach.toFixed(1)+' tgt='+r.target.toFixed(1)+' blk='+(blocked?1:0)+' lift='+(r.raise?1:0));
   continue;                                // we own target + man: no re-aim, no kick
  }
  // --- wall pop (CONFIG.ai.wallPop) ---
  // owns target, man and pose while it runs
  if(r.act==='wall'){wallPopStep(r,best);if(r.act==='wall')continue;}
  else if(AIC.wallPop.on&&!r.act&&r.kickT<0&&!r.pinB&&S.time>=(r.wpUntil||0)){
   const wm=wallPopMan(r,best.real||best);
   if(wm>=0){r.act='wall';r.actT=0;r.wpPh='off';r.wpT=0;r.wpMan=wm;r.wpT0=S.time;wallPopStep(r,best);if(r.act==='wall')continue;}
  }
  // --- catch (CONFIG.ai.catch) ---
  // a ball running at the rod from upfield or from the rod behind: pin it, carry it to a way forward, play it; owns r.target, the pose and the man
  const CA=AIC.catch;
  if(r.catSw){
   if(r.kickT>=0){
    r.target=r.offset+(r.catHold&&r.kickT>=r.catHold?0:(r.catSv||0))*dt;
    r.aimEv=r.catAim;
    continue;
   }
   r.catSw=false;r.catSv=0;r.catHold=0;r.catAim=null;r.puB=false;
  }
  if(r.act==='run'){runStep(r,best,D,dt);if(r.act==='run'||r.kickT>=0)continue;}   // the run-up for a free pass owns target + man
  // Keep renewing the ready pose while possession qualifies, including once the rod is already waiting.
  if((!r.act||(r.act==='recv'&&r.rvReady))&&r.kickT<0&&!r.pinB)recvPossess(r,best);
  if(r.act==='recv'||(!r.act&&r.kickT<0&&!r.pinB&&(r.rvUntil||0)>S.time&&recvStart(r))){recvStep(r,best,D,dt);if(r.act==='recv')continue;}   // a pass is coming at this rod: the pin pose, the man on its line
  if(r.act==='catch')catchStep(r,best,D);
  else if(CA.on&&!r.act&&!force&&r.kickT<0&&!r.pinB&&goalDist>CA.ownGoalGuard&&CA.roles.indexOf(r.role)>=0){
   const bc=best.real||best;
   const rail=(r.catCd||0)<=0&&CA.fetch.on&&CA.fetch.roles.includes(r.role)&&bc.v.length()<=CA.fetch.maxV&&wallPinPlan(r,bc);
   let ph=null;
   if(rail){r.ftPh=null;ph='rail';}
   else if(bp.y<AIC.lowY)ph=underPick(r,best)?'under':(r.catCd||0)<=0?catchPick(r,best):catchLocked(r,best);
   if(ph){r.act='catch';r.actT=0;r.catPh=ph;r.catT=0;CAS.enter++;CAS[ph]=(CAS[ph]||0)+1;catchStep(r,best,D);}
  }
  if(r.act==='catch'){
   if(dbgLogRod===r)dbgRod(r,'ACT:catch/'+r.catPh,'rel='+relReal.toFixed(1)+' spd='+speed.toFixed(0)+' t='+r.catT.toFixed(2)+' pin='+(r.pinB?1:0)+' tgt='+r.target.toFixed(1));
   continue;                                // we own target + man + pose: no re-aim, no kick
  }
  // --- retrieve (CONFIG.ai.retrieve) ---
  // slow ball behind the heel; runs before safeRaise/evade and owns r.target, r.raise and the man
  const RT=AIC.retrieve;
  let retRan=false;
  if(r.act==='retrieve'){
   r.actT+=dt;
   // hand back once the ball speeds up, lifts, enters the kick zone, slips out of reach, or it runs too long
   const rSpeed=S.time<(r.retKnow||0)?(best.real||best).v.length():speed;   // right after a re-seat the delayed view still shows the ball carried
   if(!RT.on||bp.y>AIC.lowY||(rSpeed>=RT.bailSpeed&&!r.pinB)||approach>RT.bailApproach||relReal>RT.exitRel||relReal<-RT.backMax-1.2)retrieveEnd(r,RT.cd);
   else{
    if(r.actT>RT.abortT&&r.retPh!=='clear'){
     if(laneShut(r,best))retrievePhase(r,'clear');
     else retrieveEnd(r,RT.cd);
    }
    if(r.act==='retrieve'){retrieveStep(r,best,D);retRan=true;}
   }
  }else if(RT.on&&!force&&!r.act&&(r.retCd||0)<=0&&r.kickT<0&&bp.y<AIC.lowY&&speed<RT.maxSpeed&&approach<=RT.maxApproach
           &&relReal<RT.enterRel&&relReal>-RT.backMax&&retrieveMan(r,bp.z)){
   r.act='retrieve';r.actT=0;r.retDir=0;r.retZ=null;r.retMan=-1;r.retFl=false;BGS.retEnter++;retrievePhase(r,'side');
   retrieveStep(r,best,D);retRan=true;
  }
  if(retRan)continue;
  const SR=AIC.safeRaise;
  // keeper gets a longer safe-raise window in front: the ball loiters further out for a keeper
  const srFront=SR.front+(r.role==='GK'?(SR.gkFront||0):0);
  const srIn=srGoingIn(r,best);
  // --- safe-raise action (r.act='safeRaise') ---
  // a slow sideways ball behind the rod, not far enough back for the raise latch: ease to SR.angle while a man slides in behind it
  if(r.act==='safeRaise'){
   r.actT+=dt;
   // footStuck bail: the ball drifted into the back-swing reach, so drop instead of sweeping through it; a ball come to the boot is the kick gate's, which swings from the lift (a drop, the time-out's too, would kick it with no swing)
   const srAhead=(overFoot||inFront)&&aligned;
   if((footStuck&&!srAhead)||srIn||relReal<=SR.back||relReal>=srFront||speed>SR.maxSpeed||Math.abs(best.v.x)>=SR.maxVX||bp.y>AIC.lowY||(r.actT>SR.abortT&&!srAhead)){r.act=null;r.raise=false;r.behindFlag=false;}
   else{r.raise=false;r.behindFlag=false;}         // the action owns the angle while it holds
  }else if(SR.on&&(r.aiIQ||(SR.gkAlways&&r.role==='GK'))&&!r.act&&!srIn&&bp.y<AIC.lowY&&relReal>SR.back&&relReal<srFront&&Math.abs(best.v.x)<SR.maxVX&&speed<SR.maxSpeed&&!footStuck){
   r.act='safeRaise';r.actT=0;r.raise=false;r.behindFlag=false;
  }
  // lift depth follows the ball (deep behind, shallow in front); backLimit holds it short of a hit
  if(r.act==='safeRaise')r.srA=(relReal<SR.behindRel?SR.angleBehind:SR.angle)*r.kickDir;
  // --- evade action (r.act='evade') ---
  // a slow ball stuck behind a man (not held or lifting): slide the men away until it's out of foot range
  // direction opposite the ball's z-drift, else its side; skips man-selection and kick
  const EV=AIC.evade;
  // maxApproach: evade wants a settled ball, not one rolling in
  if(r.act==='evade'){
   r.actT+=dt;
   const evCleared=!inFootRange(r,best);
   const evBail=overFoot||inFront||r.behindFlag||speed>=EV.maxSpeed||approach>EV.maxApproach
                ||bp.y>AIC.lowY||r.actT>EV.abortT||relReal>-(EV.behindDead-0.5);
   if(evCleared||evBail){
    r.act=null;r.evadeDir=0;r.evadeCd=EV.cd;
   }
  }else if(EV.on&&!r.act&&!r.behindFlag&&(r.evadeCd||0)<=0&&!overFoot&&!inFront&&bp.y<AIC.lowY&&speed<EV.maxSpeed&&approach<=EV.maxApproach&&inFootRange(r,best)&&relReal<-EV.behindDead){
   r.act='evade';r.actT=0;r.evadeDir=0;      // fresh direction, committed on the first frame below
  }
  // kick-log trace (C then L): one line per action change
  if(dbgLogRod===r)dbgRod(r,'ACT:'+(r.act||(r.raise?'raise':'-')),
   'rel='+relReal.toFixed(1)+' dz='+dz.toFixed(2)+' spd='+speed.toFixed(0)+' ownGoalD='+goalDist.toFixed(1)+' appr='+approach.toFixed(1));
  if(r.act==='evade'){
   r.raise=false;r.behindFlag=false;
   const cz=FOOT_BOX.z+BALL_R+AIC.clearMargin,bz=bp.z;
   const prefer=evadeDir(r,best,cz,EV.vz);     // committed for the whole action — no per-frame flip
   const o=clearNear(r,bz,cz,prefer);
   if(o!=null)r.target=o;
   r.aiMan=-1;                                 // free the man-index hysteresis for the next re-pick
   continue;                                   // don't re-align onto the ball or kick this frame
  }
  // --- man selection ---
  // always runs so the rod is already at the strike z; removed men are skipped
  let bi=-1,bo=0,be=1e9;
  if(r.cvOn&&r.role==='DEF'&&r.cvMan>=0&&manLive(r,r.cvMan)){bi=r.cvMan;bo=clamp(pz-r.baseZ[bi],-r.maxOff,r.maxOff);}   // a covering DEF stands the man the fit shaded with (the other one is 24 u of slide away)
  else if(foreD(r))[bi,bo]=foreMan(r,pz,tta>0?tta:AIC.foresee.pick.T0);   // the man who can get there (CONFIG.ai.foresee.pick)
  else for(let i=0;i<r.baseZ.length;i++){
   if(!manLive(r,i))continue;
   const off=clamp(pz-r.baseZ[i],-r.maxOff,r.maxOff);
   const err=Math.abs(pz-(r.baseZ[i]+off));
   if(err<be){be=err;bi=i;bo=off;}
  }
  if(!foreD(r)&&r.aiMan>=0&&r.aiMan<r.baseZ.length&&r.aiMan!==bi&&manLive(r,r.aiMan)){
   const po=clamp(pz-r.baseZ[r.aiMan],-r.maxOff,r.maxOff);
   const pe=Math.abs(pz-(r.baseZ[r.aiMan]+po));
   if(pe-be<AIC.manHyst){bi=r.aiMan;bo=po;}
  }
  r.aiMan=bi;
  bo=calmGo(r,bo,dt);
  if(Math.abs(bo-r.target)>AIC.retargetDead)r.target=bo;
  // --- foot-trap break ---
  // drop a raised rod when a slow ball is pinned at a foot; the raise latch takes priority
  if(r.raise&&!r.behindFlag&&bp.y<AIC.lowY&&speed<AIC.footTrapSlow&&dz<AIC.footTrapZ)r.raise=false;
  // --- sweet-spot wait ---
  // a smart rod with the ball inbound through the inFront window holds its swing until the overFoot arrival
  const wait=r.aiIQ&&!overFoot&&inFront&&tta>0&&tta<SWINGS.reach.waitTta&&Math.abs(r.aiBVX)>SWINGS.reach.waitMinVX;
   const canKick=r.kickT<0 && (r.cd<=0||force) && (!r.act||r.act==='safeRaise') && (overFoot||inFront||force) && aligned && bp.y<AIC.lowY && (force||!wait) && !kickBack(r,best);
   const shot=canKick?kickShotPlan(r,best):null;
   if(shot)r.aimEv=shot.ev;
    // The delayed view starts the decision. A normal swing needs a forward contact on the live ball.
    const canShoot=shot&&shot.ev.best.clr>=laneMin(r);
   if(dbgLogRod===r)dbgKickGate(r,{fired:!!canShoot,overFoot,inFront,aligned,low:bp.y<AIC.lowY,wait,shut:!!shot&&!canShoot,noContact:canKick&&!shot,rel:relReal,dz,speed,act:r.act});
  if(canKick){
   const PS=AIC.pass,gkp=r.role==='GK'&&PS.gk&&PS.gk.on&&speed<=PS.gk.maxBall;
     const pass=PS.onKick&&(gkp||!canShoot||r.aiIQ)?loosePassPlan(r,best,gkp||!canShoot?-Infinity:shot.ev.best.clr*PS.shotBias+PS.bias):null;   // a pass beats an open shot by the margin pinPlay asks
    if(pass===false)continue;
    const pk=pass?.pick;
     if(!pk&&(!canShoot||!kickWorth(r,best,shot))){
     if(CA.on&&(r.catCd||0)<=0&&goalDist>CA.ownGoalGuard&&CA.roles.includes(r.role)&&fetchPick(r,best,true)){
      r.act='catch';r.actT=0;r.catPh='fetch';r.catT=0;CAS.enter++;CAS.fetch++;catchStep(r,best,D);
     }
     continue;
   }
    if(pk&&dbgLogRod===r)dbgRod(r,'PASS','→ '+pk.rod.role+' z='+pk.z.toFixed(1)+' pc='+pk.clr.toFixed(1)+' on='+pk.onward.toFixed(1)+' shotClr='+(r.aimEv?r.aimEv.best.clr.toFixed(1):'-'));
    if(pk||!gkHold(r,bp,speed,dt)){
     if(pk)plannedKick(r,'pass',{x:pk.x,z:pk.z},pass.launch,r.aimEv);
      else plannedKick(r,'shoot',null,shot.launch,shot.ev);
    r.gkWaitT=0;r.gkClearT=0;
    r.cd=D.cd*stCd(r)*(slow?aiR(r,AIC.cdSlow[0],AIC.cdSlow[1]):aiR(r,AIC.cdFast[0],AIC.cdFast[1])); // rea stat trims recovery
   }
  }
 }
}
