// A pass from behind to a teammate standing at rest (the leg down) vs one raised forward to pin it. Run from a terminal:
//      node tools/page-run.js tools/restrecv-soak.js "rrAll()"
//      rrRest({ri:5,man:1,vs:[20,45,80],dzs:[0,1,2]})     // the man at rest: arrival speed, how fast it comes back off his heel, where it stops, then a back pin (side-step + finesse + raise, the assist settles him over it)
//      rrFwd({ri:5,man:1,vs:[20,45,80],leads:[0.4,0.15]}) // finesse + kick pressed `lead` s before the ball reaches the heel: pinned / through / back / loose
// the seat holds the receiving rod, every other man is off the table; the shot step runs every 2 sim steps (a 60 fps frame) like main.js
'use strict';
(function(){
 const FIX=1/SIM.hz,FIN='ControlRight',KICK_K='Space',RZ='ShiftLeft';
 if(typeof Au!=='undefined'){Au.init=function(){};if(Au.ctx){try{Au.ctx.suspend();}catch(e){}}}
 let st=0;
 function step(n){for(let i=0;i<n;i++){if((st++)%2===0)shotSeatsUpdate(2*FIX);userControlUpdate(FIX);updateRods(FIX);physics(FIX);S.time+=FIX;for(const q of S.balls)q.cur.copy(q.m.position);}}
 function press(c){keys[c]=true;bindPress(c);}
 function lift(c){keys[c]=false;bindRelease(c);}
 function setup(seed,ri){
  S.seedNext=seed;startMatchNow('red');clearBalls();S.phase='play';S.goalT=0;S.countT=0;resetRodRotation();
  if(typeof NAV!=='undefined')NAV.root=null;
  for(const k of Object.keys(keys))keys[k]=false;
  const s=S.seats[0],si=s.rods.indexOf(rods[ri]);if(si>=0)s.ctrl=si;
  rods.forEach(q=>{q.offset=0;q.target=0;q.vz=0;q.slideV=0;q.prevOffset=0;q.iPrevOff=0;q.pivot.position.z=0;q.aiErrT=1e9;q.rvUntil=0;q.rvReady=false;});
  for(const q of rods)if(q!==rods[ri])for(let i=0;i<q.baseZ.length;i++)q.removedUntil[i]=1e9;
  S.lastSwitch=-9;st=0;step(10);
  return s;
 }
 function ballAt(r,man,dist,v,dz){
  const b=makeBall('classic'),z=clamp(r.baseZ[man]+r.offset+dz,-F.W/2+BALL_R,F.W/2-BALL_R);
  b.m.position.set(r.x-r.kickDir*dist,BALL_R,z);b.v.set(r.kickDir*v,0,0);syncBall(b);return b;
 }
 const relOf=(b,r)=>(b.m.position.x-r.x)*r.kickDir;
 const dzOf=(b,r,man)=>b.m.position.z-(r.baseZ[man]+r.offset);
 // the man at rest; once the ball is still (or `wait` s after the touch) he steps aside and pins it from the back
 function rrRest(o){
  o=Object.assign({ri:5,man:1,vs:[10,20,30,45,60,80,100,130,160],dzs:[0,1,2,2.6],dist:24,wait:0.9,pinT:2,seed:1,pin:true},o||{});
  const a0=cfg.auto,P=SHOT.pin,out=[];cfg.auto=false;
  try{
   for(const v of o.vs)for(const dz of o.dzs){
    setup(o.seed,o.ri);
    const r=rods[o.ri],b=ballAt(r,o.man,o.dist,v,dz);
    let vIn=null,tT=null,vBack=0,vSide=0,yMax=0,res=null;
    for(let i=0;i<Math.round(3*SIM.hz);i++){
     const pv=b.v.x*r.kickDir;step(1);
     const rel=relOf(b,r);
     if(vIn==null&&rel>-6)vIn=pv;
     if(tT==null&&vIn!=null&&b.v.x*r.kickDir<pv-1)tT=S.time;   // the first touch: the ball loses x speed
     if(tT!=null){vBack=Math.max(vBack,-b.v.x*r.kickDir);vSide=Math.max(vSide,Math.abs(b.v.z));yMax=Math.max(yMax,b.m.position.y-BALL_R);}
     if(rel>6){res='thru';break;}
     if(tT!=null&&(b.v.length()<0.5||S.time-tT>o.wait))break;
     if(vIn==null&&i>Math.round(2.5*SIM.hz)){res='short';break;}
    }
    const row={v,dz,vIn:vIn==null?null:+vIn.toFixed(0),vBack:+vBack.toFixed(1),vSide:+vSide.toFixed(1),yMax:+yMax.toFixed(2),rel:+relOf(b,r).toFixed(2),bdz:+dzOf(b,r,o.man).toFixed(2),still:+b.v.length().toFixed(1)};
    row.win=row.rel>=P.back&&row.rel<=P.front;   // a back pin's depth window
    row.tt=row.rel>=-4.4;                        // a depth hitAngle squares (tic-tac / hit)
    if(res){row.res=res;out.push(row);continue;}
    if(o.pin){
     // step off to the side the ball isn't on (toward the middle when it's square), then finesse + raise; the assist raises the leg and settles him back over it
     const sd=Math.abs(row.bdz)>0.3?-Math.sign(row.bdz):(r.baseZ[o.man]+r.offset>0?1:-1),off=FOOT_BOX.z+BALL_R+0.4;
     const want=clamp(r.offset+sd*Math.max(0,off-Math.abs(row.bdz)),-r.maxOff,r.maxOff);
     const t0=S.time;
     for(let k=0;k<Math.round(0.5*SIM.hz)&&Math.abs(r.offset-want)>0.1;k++){r.target=clamp(r.offset+Math.sign(want-r.offset)*Math.min(Math.abs(want-r.offset),rodSlideMax(r,S.seats[0])*FIX),-r.maxOff,r.maxOff);step(1);}
     keys[FIN]=true;step(2);press(RZ);
     let tp=null;
     for(let k=0;k<Math.round(o.pinT*SIM.hz);k++){step(1);if(r.pinB===b){tp=S.time-t0;break;}if(b.v.length()>15||Math.abs(relOf(b,r))>9)break;}
     lift(RZ);lift(FIN);
     row.pin=tp!=null;row.pinT=tp==null?null:+tp.toFixed(2);if(!row.pin)row.after=`rel ${relOf(b,r).toFixed(1)} dz ${dzOf(b,r,o.man).toFixed(1)} v ${b.v.length().toFixed(0)}`;
    }
    out.push(row);
   }
  }finally{cfg.auto=a0;lift(FIN);lift(RZ);lift(KICK_K);}
  return out;
 }
 // finesse + kick pressed `lead` s before the ball reaches the heel (the receive: the leg goes forward, the man onto its line)
 function rrFwd(o){
  o=Object.assign({ri:5,man:1,vs:[10,20,30,45,60,80,100,130,160],dzs:[0,1.5],leads:[0.5,0.3,0.2,0.12,0.06],dist:24,T:2,seed:1},o||{});
  const a0=cfg.auto,out=[];cfg.auto=false;
  try{
   for(const lead of o.leads)for(const v of o.vs)for(const dz of o.dzs){
    setup(o.seed,o.ri);
    const r=rods[o.ri],b=ballAt(r,o.man,o.dist,v,dz);
    let pT=null,vIn=null,res=null,aAt=null;
    for(let i=0;i<Math.round(o.T*SIM.hz);i++){
     const rel=relOf(b,r),vx=b.v.x*r.kickDir;
     if(pT==null&&vx>0&&(-rel-3)/vx<=lead){pT=S.time;keys[FIN]=true;press(KICK_K);}
     step(1);
     if(vIn==null&&relOf(b,r)>-6){vIn=vx;aAt=r.angle*r.kickDir;}
     if(r.pinB===b){res='pin';break;}
     const rl=relOf(b,r);
     if(rl>9&&b.v.x*r.kickDir>2){res='thru';break;}
     if(rl<-9&&b.v.x*r.kickDir<-2){res='back';break;}
     if(pT==null&&i>Math.round(1.8*SIM.hz))break;
    }
    lift(KICK_K);lift(FIN);
    out.push({lead,v,dz,vIn:vIn==null?null:+vIn.toFixed(0),aAt:aAt==null?null:+aAt.toFixed(2),res:res||(b.v.length()<2?'loose':'moving'),rel:+relOf(b,r).toFixed(1),bv:+b.v.length().toFixed(0)});
   }
  }finally{cfg.auto=a0;lift(FIN);lift(KICK_K);}
  return out;
 }
 function rrAll(o){o=o||{};return {rest:rrRest(o.rest),fwd:rrFwd(o.fwd)};}
 window.rrRest=rrRest;window.rrFwd=rrFwd;window.rrAll=rrAll;
})();
