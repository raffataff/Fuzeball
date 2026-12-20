'use strict';
// ================= physics (the core, treat carefully) =================
function physics(dt){
 if(dt<=0||!S.balls.length)return;
 pinUpdate();   // catch / release pinned balls before the substeps so a release this step is simulated this step
 // adaptive substepping keeps per-step travel under ~subTravel; friction is exp(k*h) per substep; the foot counts as a fast mover (~2.3u a step)
 let vmax=0;
 for(const b of S.balls){
  const speed=b.v.length();
  if(speed>vmax)vmax=speed;
  b.railStep=ballNearRail(b.m.position);
 }
 for(const r of rods){const fs=Math.abs(r.angVel)*ARM+Math.abs(r.vz);if(fs>vmax)vmax=fs;}
 const sub=clamp(Math.ceil(vmax*dt/PHY.subTravel),PHY.subMin,PHY.subMax),h=dt/sub;
 perfSub(sub);   // profiler (perf.js): substeps actually run
 // rod pose at the start of this step: angle - angVel*dt (angVel/vz stay the step average the impulse wants)
 for(const r of rods){r.sA0=r.angle-r.angVel*dt;r.sO0=r.offset-r.vz*dt;r.sA1=r.angle;r.sO1=r.offset;}
 for(let s=0;s<sub;s++){
  const f=(s+1)/sub;
  for(const r of rods){r.angle=lerp(r.sA0,r.sA1,f);r.offset=lerp(r.sO0,r.sO1,f);}
  for(let bi=S.balls.length-1;bi>=0;bi--){const b=S.balls[bi];if(b)stepBall(b,h);}   // a goal can end the match and clear every ball mid-loop
  for(let i=0;i<S.balls.length;i++)for(let j=i+1;j<S.balls.length;j++){
   const a=S.balls[i],b=S.balls[j];
   if(!ballBall(a,b))continue;
   if(!a.scored)staticClamp(a);
   if(!b.scored)staticClamp(b);
  }
 }
 for(const r of rods){r.angle=r.sA1;r.offset=r.sO1;}   // restore the exact end-of-step pose for render/AI
 for(const b of S.balls){
  const sp=b.v.length();
  if(S.stats&&sp>S.stats.topSpeed)S.stats.topSpeed=sp;
  b.m.rotation.z-=b.v.x*dt/BALL_R;
  b.m.rotation.x+=b.v.z*dt/BALL_R;
  if(b.light)b.light.position.copy(b.m.position);
  b.trailT-=dt;
  if(b.trailT<=0&&sp>CONFIG.fx.trailSpeed){b.trailT=.022;spawnTrail(b);}
  rollProbe(b);   // sustained-contact audio (see below) — position-only, reads the settled state
  momStep(b);     // moments.js: re-arm the on-target projection off the settled velocity, and
                  // resolve a save the keeper made during this step now the outcome is known
 }
 if(S.stats&&S.lastTouch>=0&&S.phase==='play')S.stats.poss[S.lastTouch]+=dt;
 msTick(dt);   // matchstats.js: territory (ball position by third) + the rally clock
}
// ================= THE PIN (CONFIG.shots.pin) =================
// a ball pressed under a tilted man is carried with the rod: a constraint, not a contact (stepBall hands it to pinBallStep, skipping the solver)
// the input half is shots.js shotPinInput; one ball per rod (r.pinB <-> b.pinR); nothing here allocates
function pinUpdate(){
 const P=SHOT.pin;if(!P||!P.on)return;
 const W=P.assist&&P.assist.on&&P.assist.roll&&P.assist.roll.on?P.assist.roll:null;
 for(const r of rods){
  const pb=r.pinB;
  if(pb){
   // let go when the hand does, a swing starts, the ball leaves play, or the rod turns off the pin
   if(!r.pinOn||r.kickT>=0||pb.scored||S.balls.indexOf(pb)<0||Math.abs(r.angle-r.pinAt)>P.releaseA)pinRelease(r);
   continue;
  }
  if(!r.pinOn||r.kickT>=0)continue;
  const la=r.angle*r.kickDir;
  const pa=(r.pinPose&&r.pinA!=null)?r.pinA:(r.pinMag!=null?r.pinMag:null);   // the pose, or the stick settling onto a ball (shots.js shotStickPin)
  const posed=pa!=null?Math.abs(r.angle-pa)<P.capA:(la>=P.band[0]&&la<=P.band[1]);
  if(!posed)continue;
  const fwd=la>0,back=fwd?P.fwdBack:P.back,front=fwd?P.fwdFront:P.front;   // a leg leaning forward reaches ahead of the rod, one tilted back behind it
  for(const b of S.balls){
   if(b.scored||b.pinR||b.outWall)continue;
   const p=b.m.position,rel=(p.x-r.x)*r.kickDir;
   if(rel<back||rel>front||p.y>BALL_R+P.yTol)continue;
   if(Math.hypot(b.v.x,b.v.z-r.vz)>(W&&Math.abs(b.v.x)<=W.maxVX&&isUserRod(r)?Math.max(P.capV,W.capV):P.capV))continue;   // too quick to hold (a player's foot, back or forward, takes a ball rolling along the row quicker: shots.pin.assist.roll)
   for(let i=0;i<r.baseZ.length;i++){
    if(r.removedUntil[i]&&r.removedUntil[i]>S.time)continue;
    const mz=r.baseZ[i]+r.offset;
    if(!footUnder(r,p,mz))continue;
    if(ARENA_ON||Math.abs(p.z)>=F.W/2-BALL_R){
     const floor=pinSurfaceY(p.x,p.z);
     if(floor===null||Math.abs(p.y-floor)>P.touch)continue;
    }
    if(S.fuze)fuzePin(r,b);   // js/fuze.js: a pin off a moving ball
    r.pinB=b;r.pinAt=pa!=null?pa:r.angle;
    b.pinR=r;b.pinMan=i;b.pinDx=rel;b.pinDz=p.z-mz;
    b.v.set(0,0,r.vz);b.spin=0;b.pinVx=0;b.pinVz=r.vz;b.pinPx=p.x;b.pinPz=p.z;
    if(S.trial)trialTouch(r);   // a catch is a touch: it starts a trial's clock (js/trials.js)
    break;
   }
   if(r.pinB)break;
  }
 }
}
// distance from a man's foot box (collideRod's own shape) to a point; dn[0] = how far down the box-to-point direction points (1 = the point is straight below), dn[1] = how far the point is beyond the foot's side
function footBoxD(r,p,mz,dn,toe){
 const sa=Math.sin(r.angle),ca=Math.cos(r.angle),fx=r.x+sa*ARM*FOOT_T,fy=ROD_H-ca*ARM*FOOT_T,offy=FOOT_BOX_OFF.y*r.kickDir;
 const bcx=fx+FOOT_BOX_OFF.x*sa+offy*ca,bcy=fy-FOOT_BOX_OFF.x*ca+offy*sa,dxw=p.x-bcx,dyw=p.y-bcy,lz=p.z-mz;
 const lx=dxw*sa-dyw*ca,ly=dxw*ca+dyw*sa,c=footClamp(lx,ly,r.kickDir||1,_fbC);
 let z=clamp(lz,-FOOT_BOX.z,FOOT_BOX.z);
 if(toe&&toe.on&&footToeOut(toe,c[0],c[1]*r.kickDir,z)){
  const t=footToeClamp(toe,lx,ly*r.kickDir,lz);c[0]=t[0];c[1]=t[1]*r.kickDir;z=t[2];
 }
 const cdx=lx-c[0],cdy=ly-c[1],cdz=lz-z;
 const d=Math.sqrt(cdx*cdx+cdy*cdy+cdz*cdz);
 dn[0]=d>1e-4?(cdx*ca-cdy*sa)/d:0;dn[1]=Math.abs(cdz);
 return d;
}
const _fbC=[0,0];
// --- wall pinch (CONFIG.kick.wallPinch) ---
// a ball against a side wall is an obstacle: a foot slides no deeper than touching it, and the slide it stops squeezes the ball out along x, away from the box's centre
function wallPinch(r,o0,o1,dt){
 const P=KICK.wallPinch;
 if(!P||!P.on||ARENA_ON||o1===o0||r.trnHidden)return o1;
 const s=o1<o0?-1:1,zl=F.W/2-BALL_R,R=BALL_R*FOOT_BOX_REACH+0.01,c=Math.abs(o1-o0)/dt;
 const sa=Math.sin(r.angle),ca=Math.cos(r.angle),offy=FOOT_BOX_OFF.y*r.kickDir;
 const bcx=r.x+sa*ARM*FOOT_T+FOOT_BOX_OFF.x*sa+offy*ca,bcy=ROD_H-ca*ARM*FOOT_T-FOOT_BOX_OFF.x*ca+offy*sa;
 for(const b of S.balls){
  if(b.scored||b.outWall||b.pinR)continue;
  const p=b.m.position;
  if(p.z*s<zl-P.tol||p.y>=WALL_H+BALL_R||Math.abs(p.x-r.x)>ARM+BALL_R+2)continue;
  const dxw=p.x-bcx,dyw=p.y-bcy,lx=dxw*sa-dyw*ca,ly=dxw*ca+dyw*sa,fc=footClamp(lx,ly,r.kickDir||1,_fbC),dxy=Math.hypot(lx-fc[0],ly-fc[1]);
  if(dxy>=R)continue;
  const reach=FOOT_BOX.z+Math.sqrt(R*R-dxy*dxy);   // ball centre to man centre along z where the face touches it
  for(let i=0;i<r.baseZ.length;i++){
   if(r.removedUntil[i]&&r.removedUntil[i]>S.time)continue;
   const lim=p.z-s*reach-r.baseZ[i];
   if((o1-lim)*s<=0)continue;
   o1=(o0-lim)*s>0?o0:lim;                          // already overlapping (a stale press): no deeper
   if(c<P.minV)continue;
   const sx=Math.abs(dxw)>1e-3?Math.sign(dxw):-r.kickDir,v=Math.min(P.max,P.k*c);
   if(b.v.x*sx<v)b.v.x=sx*v;
   if(p.y<BALL_R+0.1&&b.v.y<v*P.up)b.v.y=v*P.up;
   if(b.v.z*s>0)b.v.z=0;
   if(v>KICK.sndFrom)Au.kick(v,b.t.audio?.kick,b);
   momContact(b,r);msContact(b,r);S.lastTouch=r.team;b.tchT=S.time;b.tchTm=r.team;
   if(S.trial)trialTouch(r);
  }
 }
 return o1;
}
// the ball is under this man when the sole or its rail-side edge touches from above
const PIN_DN=[0,0];
// The rail supports an off-centre pin where the foot can still press from above.
function pinSideReach(p){
 const P=SHOT.pin;
 if(F.W/2-Math.abs(p.z)>2*BALL_R)return FOOT_BOX.z;
 return FOOT_BOX.z+BALL_R*FOOT_BOX_REACH*Math.sqrt(1-P.wallDown*P.wallDown);
}

function footUnder(r,p,mz){
 if(Math.abs(p.z-mz)>pinSideReach(p))return false;
 const P=SHOT.pin,d=footBoxD(r,p,mz,PIN_DN);
 return d>1e-4&&d<=BALL_R*FOOT_BOX_REACH+P.touch&&PIN_DN[0]>=(PIN_DN[1]>0?P.wallDown:P.down);
}

function pinSurfaceY(x,z){
 if(!ARENA_ON)return BALL_R;
 const gh0=F.goalHalf*(S.eff[0].big>S.time?PHY.bigGoalMult:1);
 const gh1=F.goalHalf*(S.eff[1].big>S.time?PHY.bigGoalMult:1);
 const d=-arenaSD(x,z,gh0,gh1),cr=ARENA.creaseR;
 if(d<BALL_R-1e-6)return null;
 if(cr<=BALL_R||d>=cr)return BALL_R;
 return cr-Math.sqrt(Math.max(0,(cr-BALL_R)**2-(cr-d)**2));
}
// one substep of a pinned ball; false = let go (it's stepped normally this substep)
// breaks on an outside velocity change (another ball) or position change (re-drop, syncBall), measured against what this wrote
function pinBallStep(b,h){
 const r=b.pinR,P=SHOT.pin,p=b.m.position,v=b.v;
 if(Math.abs(v.x-b.pinVx)+Math.abs(v.z-b.pinVz)+Math.abs(v.y)>P.breakV){pinRelease(r,true);return false;}
 if(Math.abs(p.x-b.pinPx)+Math.abs(p.z-b.pinPz)>1){pinRelease(r,true);return false;}
 const tz=r.baseZ[b.pinMan]+r.offset+b.pinDz,zl=F.W/2-BALL_R,cz=clamp(tz,-zl,zl);
 if(Math.abs(cz-tz)>P.zSlip){pinRelease(r);return false;}      // squeezed into a side wall: it slips out
 const tx=r.x+r.kickDir*b.pinDx,ty=pinSurfaceY(tx,cz);
 if(ty===null||ty>BALL_R+P.yTol){pinRelease(r);return false;}
 v.set((tx-p.x)/h,0,(cz-p.z)/h);p.set(tx,ty,cz);b.spin=0;
 b.pinVx=v.x;b.pinVz=v.z;b.pinPx=p.x;b.pinPz=p.z;
 return true;
}
// let go: ext = something else already moved it (keep that velocity), else it keeps carryOut (or k) of the slide; a player's rod's slide over the last four steps, since a mouse or pad moves it once a frame
function pinRelease(r,ext,k){
 const b=r.pinB;r.pinB=null;
 if(!b)return;
 b.pinR=null;
 if(ext)return;
 const H=r.vzH,p=b.m.position;
 const vz=(H&&isUserRod(r)?(H[0]+H[1]+H[2]+H[3])/4:b.v.z)*(k!=null?k:SHOT.pin.carryOut);
 const intoRail=Math.abs(p.z)>=F.W/2-BALL_R&&p.z*vz>0;
 b.v.set(0,0,intoRail?0:vz);
}
// ================= contact AUDIO gating =================
// an impact is an event, a roll is a state (js/audio.js); hitFresh is the event half: the surface must have been clear for PHY.contactHold and the hit hard enough
// timestamps, not countdowns (S.time only advances between sim steps); k indexes b.cT: 0 floor/net roof, 1 wall, 2 ball-vs-ball
function hitFresh(b,k,imp,min){
 // -1e9, not 0: 'never touched' must read as long ago or the first contact is swallowed
 const t=b.cT||(b.cT=[-1e9,-1e9,-1e9]);   // lazy init covers a ball built before balls.js gained the field
 const fresh=S.time-t[k]>PHY.contactHold;
 t[k]=S.time;                    // stamp on EVERY contact, fired or not — that is what holds the gate shut
 return fresh&&imp>min;
}
// rollProbe is the state half: position-only, runs once per frame on the settled state, never writes p or v
// Au.rollFeed takes a max; the bowl's curved walls feed from arenaContact (arena.js)
function rollProbe(b){
 if(b.scored)return;
 const p=b.m.position,v=b.v,eps=PHY.contactEps,aC=b.t.audio;
 if(p.y<BALL_R+eps)Au.rollFeed(0,Math.hypot(v.x,v.z),aC,b);             // floor — both tables
 if(ARENA_ON||p.y>=WALL_H+BALL_R)return;
 const zl=F.W/2-BALL_R,xl=F.L/2-BALL_R;
 if(Math.abs(p.z)>zl-eps)Au.rollFeed(1,Math.hypot(v.x,v.y),aC,b);       // side wall: travel is x/y
 else if(Math.abs(p.x)>xl-eps)Au.rollFeed(1,Math.hypot(v.z,v.y),aC,b);  // end wall: travel is z/y
}
// is the ball past the line somewhere other than the mouth? (wide of a post, over the bar, under the pitch, behind the net)
// the caller latches it (b.noGoal, cleared once back in front of the line); kept apart from b.overBar, which drives the net roof
function notMouth(p,gh){
 return Math.abs(p.z)>=gh||p.y>=F.goalH||p.y<=-BALL_R||Math.abs(p.x)>F.L/2+F.goalDepth;
}
// has this ball left the cabinet? a lofted ball outside a wall would re-enter its height band and be clamped back onto the pitch
// latch the crossing: walls and floor stop reaching for it and physStep whistles; cleared when back inside both planes; PHY.wallEscape false restores the old behaviour
function wallLatch(b){
 if(b.scored||!PHY.wallEscape){b.outWall=0;return;}
 const p=b.m.position,zl=F.W/2-BALL_R,xl=F.L/2-BALL_R,ew=ENDWALL_H||WALL_H;
 if(Math.abs(p.z)<=zl&&Math.abs(p.x)<=xl){b.outWall=0;return;}   // back inside — walls live again
 if(b.outWall)return;
 if(Math.abs(p.z)>zl){if(p.y>=WALL_H+BALL_R)b.outWall=1;return;}          // over a side rail
 const gh=F.goalHalf*(S.eff[p.x>0?0:1].big>S.time?PHY.bigGoalMult:1);
 if(Math.abs(p.z)>=gh&&p.y>=ew+BALL_R)b.outWall=1;                        // over an end wall
}
// the rim: a ball that cleared a wall comes down on the drawn top of it (PHY.rimW thick, rounded) and rolls off either side, instead of sinking through
// a wall is a vertical half-line (its core) inflated by rimW/2: below the cap that is the old wall plane exactly, above it the ball meets a curve
function rimSeg(b,ax,az,bx,bz,r,yc){
 const p=b.m.position,v=b.v,sx=bx-ax,sz=bz-az,t=clamp(((p.x-ax)*sx+(p.z-az)*sz)/(sx*sx+sz*sz),0,1),rr=BALL_R+r;
 const dx=p.x-ax-sx*t,dz=p.z-az-sz*t,dy=Math.max(p.y-yc,0),d2=dx*dx+dy*dy+dz*dz;
 if(d2>=rr*rr)return;
 if(d2<1e-8){p.y=yc+rr;if(v.y<0)v.y=0;return;}   // dead on the core: lift it onto the top
 const d=Math.sqrt(d2),nx=dx/d,ny=dy/d,nz=dz/d,pen=rr-d;
 p.x+=nx*pen;p.y+=ny*pen;p.z+=nz*pen;
 const vn=v.x*nx+v.y*ny+v.z*nz;
 if(vn>=0)return;
 const e=1+PHY.wallRest+(PHY.floorRest-PHY.wallRest)*ny,k=ny>.5?1:0;   // the wall's bounce on the face, the floor's on the top
 v.x-=e*vn*nx;v.y-=e*vn*ny;v.z-=e*vn*nz;
 if(hitFresh(b,k,-vn,k?PHY.floorHitSnd:PHY.wallHitSnd))Au.wall(k?-vn*.5:-vn,b.t.audio?.wall,b,k);
}
function rimLand(b){
 const r=PHY.rimW/2,yc=WALL_H-r;
 if(b.m.position.y>=yc+BALL_R+r)return;
 const zm=F.W/2+r,xm=F.L/2+r;
 for(let s=-1;s<=1;s+=2){
  rimSeg(b,-xm,s*zm,xm,s*zm,r,yc);   // side wall
  const gh=F.goalHalf*(S.eff[s>0?0:1].big>S.time?PHY.bigGoalMult:1);
  rimSeg(b,s*xm,gh+r,s*xm,zm,r,yc);rimSeg(b,s*xm,-zm,s*xm,-gh-r,r,yc);   // end wall, either side of the mouth
 }
}
function stepBall(b,h){
 const p=b.m.position,v=b.v;
 // safety: a non-finite state re-drops the ball instead of poisoning the sim
 if(!isFinite(p.x)||!isFinite(p.y)||!isFinite(p.z)||!isFinite(v.x)||!isFinite(v.y)||!isFinite(v.z)){
  if(b.pinR)pinRelease(b.pinR,true);
  p.set(rngR(RNG.nan,-5,5),PHY.redropY,rngR(RNG.nan,-8,8));v.set(0,0,0);b.spin=0;syncBall(b);return;}
 if(b.pinR&&pinBallStep(b,h))return;   // pinned: carried by its rod, outside the contact solver (see THE PIN)
 // knuckleball: periodically re-kick the side-spin to a random value (energy-safe)
 if(b.t.knuckle){
  b.knuckT-=h;
  if(b.knuckT<=0){const K=b.t.knuckle,KR=RNG.knuck;b.knuckT=rngR(KR,K.every[0],K.every[1]);
   b.spin=clamp(b.spin+rngR(KR,-K.kick,K.kick),-K.max,K.max);}
 }
 // spin/Magnus: rotate the horizontal velocity by a small angle (no energy added)
 if(b.spin){
  const a=clamp(b.spin*PHY.spinTurn*h,-PHY.spinMax,PHY.spinMax),cs=Math.cos(a),sn=Math.sin(a),vx=v.x,vz=v.z;
  v.x=vx*cs-vz*sn;v.z=vx*sn+vz*cs;
  b.curl+=a;   // moments.js: total heading change since the last swing — this IS how much the ball
               // visibly bent, which raw b.spin is not (see the curlDeg note in CONFIG.moments.goal)
  b.spin*=Math.exp(-PHY.spinDecay*h);
  if(Math.abs(b.spin)<PHY.spinCut)b.spin=0;
 }
 v.y-=GRAV*h;
 p.x+=v.x*h;p.y+=v.y*h;p.z+=v.z*h;
 if(!ARENA_ON){
  wallLatch(b);              // decide, once, whether this ball is still inside the cabinet
  if(p.y<BALL_R&&!b.outWall){
   p.y=BALL_R;
   if(v.y<0){if(hitFresh(b,0,-v.y,PHY.floorHitSnd))Au.wall(Math.abs(v.y)*.5,b.t.audio?.wall,b,1);v.y=-v.y*PHY.floorRest;if(v.y<PHY.floorRestCut)v.y=0;}
   const f=Math.exp(-PHY.floorFric*h);v.x*=f;v.z*=f;
  }else{const f=Math.exp(-PHY.airFric*h);v.x*=f;v.z*=f;}
  const zl=F.W/2-BALL_R;
  // the clamp is positional, only the bounce is gated on arrival (a boot pressing a ball into the wall leaves it never 'arriving', see staticClamp)
  if(Math.abs(p.z)>zl&&p.y<WALL_H+BALL_R&&!b.outWall){
   const sz=p.z>0?1:-1;
   // gated on a fresh contact + PHY.wallHitSnd; a ball riding the wall is a roll (rollProbe)
   if(v.z*sz>0){const im=Math.abs(v.z);v.z=-v.z*PHY.wallRest;if(hitFresh(b,1,im,PHY.wallHitSnd)){Au.wall(im,b.t.audio?.wall,b,0);spawnMark(b,0,0,-sz,im);}}   // the tap AND the scuff ride the same fresh-contact gate
   p.z=sz*zl;
  }
  if(b.outWall)rimLand(b);
  if(!b.scored){
   // ENDWALL_H>0 (walled tables, e.g. circuit): each end is one solid wall with the mouth inset; 0 = classic, the wall only flanks the mouth
   const xl=F.L/2-BALL_R,ew=ENDWALL_H||WALL_H;
   if(p.x>xl){
    const gh=F.goalHalf*(S.eff[0].big>S.time?PHY.bigGoalMult:1);
    if(p.x>F.L/2&&notMouth(p,gh))b.noGoal=1;                                                    // past the line but not in the opening: no goal (see notMouth)
    if(Math.abs(p.z)<gh&&(p.y<F.goalH||!ENDWALL_H)){
     if(p.x>F.L/2&&p.y>=F.goalH)b.overBar=1;                                                    // sailed OVER the bar → a lob, never a goal (net roof below catches it)
     else if(b.overBar!==1&&b.noGoal!==1&&p.y<F.goalH&&p.x>F.L/2+BALL_R){onGoal(0,b);return;}}   // goal ONLY under the bar, whole ball over the line, in through the mouth
    else if(p.y<ew+BALL_R&&!b.outWall){if(v.x>0){const im=Math.abs(v.x);v.x=-v.x*PHY.wallRest;if(hitFresh(b,1,im,PHY.wallHitSnd)){Au.wall(im,b.t.audio?.wall,b,0);spawnMark(b,-1,0,0,im);}}p.x=xl;}   // clamp always, bounce on arrival — same reason as the side walls above
   }else if(p.x<-xl){
    const gh=F.goalHalf*(S.eff[1].big>S.time?PHY.bigGoalMult:1);
    if(p.x<-F.L/2&&notMouth(p,gh))b.noGoal=-1;
    if(Math.abs(p.z)<gh&&(p.y<F.goalH||!ENDWALL_H)){
     if(p.x<-F.L/2&&p.y>=F.goalH)b.overBar=-1;
     else if(b.overBar!==-1&&b.noGoal!==-1&&p.y<F.goalH&&p.x<-F.L/2-BALL_R){onGoal(1,b);return;}}
    else if(p.y<ew+BALL_R&&!b.outWall){if(v.x<0){const im=Math.abs(v.x);v.x=-v.x*PHY.wallRest;if(hitFresh(b,1,im,PHY.wallHitSnd)){Au.wall(im,b.t.audio?.wall,b,0);spawnMark(b,1,0,0,im);}}p.x=-xl;}
   }
   if(b.overBar===1&&p.x<F.L/2)b.overBar=0; else if(b.overBar===-1&&p.x>-F.L/2)b.overBar=0;      // rolled back in FRONT of the line → live again
   if(b.noGoal===1&&p.x<F.L/2)b.noGoal=0; else if(b.noGoal===-1&&p.x>-F.L/2)b.noGoal=0;         // same for the mouth latch
  }else{
   const bx=F.L/2+F.goalDepth-BALL_R;
   if(p.x>bx&&v.x>0){p.x=bx;v.x*=-PHY.behindDamp;}
   if(p.x<-bx&&v.x<0){p.x=-bx;v.x*=-PHY.behindDamp;}
   const zn=F.goalHalf*PHY.behindZ;
   if(p.z>zn&&v.z>0){p.z=zn;v.z*=-PHY.behindDamp;}
   if(p.z<-zn&&v.z<0){p.z=-zn;v.z*=-PHY.behindDamp;}
  }
 }else{
  const gh0=F.goalHalf*(S.eff[0].big>S.time?PHY.bigGoalMult:1);
  const gh1=F.goalHalf*(S.eff[1].big>S.time?PHY.bigGoalMult:1);
  hStep=h;
  if(b.scored){
   const bx=F.L/2+F.goalDepth-BALL_R;
   if(p.x>bx&&v.x>0){p.x=bx;v.x*=-PHY.behindDamp;}
   if(p.x<-bx&&v.x<0){p.x=-bx;v.x*=-PHY.behindDamp;}
   const zn=F.goalHalf*PHY.behindZ;
   if(p.z>zn&&v.z>0){p.z=zn;v.z*=-PHY.behindDamp;}
   if(p.z<-zn&&v.z<0){p.z=-zn;v.z*=-PHY.behindDamp;}
  }else{
   const sd=arenaSD(p.x,p.z,gh0,gh1); // pocket is open at all heights → lob over the bar can drop in
   if(!PHY.wallEscape||sd<=0)b.outWall=0;
   else if(!b.outWall&&p.y>=F.wallH+BALL_R)b.outWall=1;
   const contacted=b.outWall||arenaSurface(b,sd,gh0,gh1);
   if(p.y<BALL_R&&!b.outWall){
    p.y=BALL_R;
    if(v.y<0){if(hitFresh(b,0,-v.y,PHY.floorHitSnd))Au.wall(Math.abs(v.y)*.5,b.t.audio?.wall,b,1);v.y=-v.y*PHY.floorRest;if(v.y<PHY.floorRestCut)v.y=0;}
    const f=Math.exp(-PHY.floorFric*h);v.x*=f;v.z*=f;
   }else if(!contacted){const f=Math.exp(-PHY.airFric*h);v.x*=f;v.z*=f;}
   // goal detection: the mouth latch does the work (see notMouth)
   if(p.x>F.L/2){
    if(notMouth(p,gh0))b.noGoal=1;
    else if(b.noGoal!==1&&b.overBar!==1&&p.x>F.L/2+BALL_R){onGoal(0,b);return;}
    if(p.y>=F.goalH&&Math.abs(p.z)<gh0)b.overBar=1;                                             // lob over the bar — the net roof reads this flag
   }else if(p.x<-F.L/2){
    if(notMouth(p,gh1))b.noGoal=-1;
    else if(b.noGoal!==-1&&b.overBar!==-1&&p.x<-F.L/2-BALL_R){onGoal(1,b);return;}
    if(p.y>=F.goalH&&Math.abs(p.z)<gh1)b.overBar=-1;
   }
   if(b.overBar===1&&p.x<F.L/2)b.overBar=0; else if(b.overBar===-1&&p.x>-F.L/2)b.overBar=0;
   if(b.noGoal===1&&p.x<F.L/2)b.noGoal=0; else if(b.noGoal===-1&&p.x>-F.L/2)b.noGoal=0;
  }
 }
 const x=p.x,y=p.y,z=p.z;
 if(!b.scored)goalFrameCollide(b,h);
 b.railStep=b.railStep||ballNearRail(p);
 let pushLeft=!b.scored&&!b.outWall&&b.railStep?PHY.railPush*h:Infinity;
 for(const r of rods){
  if(Math.abs(p.x-r.x)>ARM+BALL_R+2)continue;
  pushLeft=collideRod(b,r,pushLeft);
 }
 if(!b.scored&&(!ARENA_ON||p.x!==x||p.y!==y||p.z!==z))staticClamp(b);
 if(!b.scored&&(p.y<-8||Math.abs(p.x)>F.L/2+F.goalDepth+8||Math.abs(p.z)>F.W/2+10)){outOfBounds(b);return;}
 // hard clamp at maxV
 const mv=b.t.maxV,sp2=v.x*v.x+v.y*v.y+v.z*v.z;
 if(sp2>mv*mv){const k=mv/Math.sqrt(sp2);v.multiplyScalar(k);}
}
// Keep the correction limit for the whole tick as a strike leaves the rail.
function ballNearRail(p){
 const depth=2*BALL_R+(ARENA_ON?Math.max(BALL_R,ARENA.creaseR):BALL_R);
 if(p.y<(ARENA_ON?F.wallH:WALL_H)+BALL_R&&Math.abs(p.z)>=F.W/2-depth)return true;
 if(Math.abs(p.x)<F.L/2-depth||p.y>=(ARENA_ON?F.wallH:ENDWALL_H||WALL_H)+BALL_R)return false;
 const gh=F.goalHalf*(S.eff[p.x>0?0:1].big>S.time?PHY.bigGoalMult:1);
 return Math.abs(p.z)>=gh;
}

function arenaSurface(b,sd,gh0,gh1,settle){
 const p=b.m.position,d=-sd,cr=ARENA.creaseR;
 if(cr>BALL_R&&d<cr&&p.y<cr){
  const u=cr-d,w=cr-p.y,r=Math.hypot(u,w),pen=r-(cr-BALL_R);
  if(pen<=0)return false;
  const g=arenaGrad(p.x,p.z,gh0,gh1);
  arenaContact(b,pen,-g.x*u/r,w/r,-g.z*u/r,settle);
  return true;
 }
 if(d>=BALL_R||p.y>=F.wallH+BALL_R)return false;
 const g=arenaGrad(p.x,p.z,gh0,gh1);
 arenaContact(b,BALL_R-d,-g.x,0,-g.z,settle);
 return true;
}

// A foot can push into the cabinet after the ball's wall contact.
function staticClamp(b){
 if(b.outWall)return;
 const p=b.m.position,v=b.v;
 if(ARENA_ON&&p.y<F.wallH+BALL_R){
  const gh0=F.goalHalf*(S.eff[0].big>S.time?PHY.bigGoalMult:1);
  const gh1=F.goalHalf*(S.eff[1].big>S.time?PHY.bigGoalMult:1);
  arenaSurface(b,arenaSD(p.x,p.z,gh0,gh1),gh0,gh1,true);
 }
 if(p.y<BALL_R){p.y=BALL_R;if(v.y<0)v.y=0;}
 if(ARENA_ON)return;
 const zl=F.W/2-BALL_R;
 if(p.y<WALL_H+BALL_R){
  if(p.z>=zl){p.z=zl;if(v.z>0)v.z=0;}
  else if(p.z<=-zl){p.z=-zl;if(v.z<0)v.z=0;}
 }
 const xl=F.L/2-BALL_R,ew=ENDWALL_H||WALL_H;
 if(p.y<ew+BALL_R){
  // mouth test mirrors stepBall's: a ball in the opening is on its way in
  if(p.x>xl){const gh=F.goalHalf*(S.eff[0].big>S.time?PHY.bigGoalMult:1);
   if(!(Math.abs(p.z)<gh&&(p.y<F.goalH||!ENDWALL_H))){p.x=xl;if(v.x>0)v.x=0;}}
  else if(p.x<-xl){const gh=F.goalHalf*(S.eff[1].big>S.time?PHY.bigGoalMult:1);
   if(!(Math.abs(p.z)<gh&&(p.y<F.goalH||!ENDWALL_H))){p.x=-xl;if(v.x<0)v.x=0;}}
 }
}
// solid round posts and crossbar plus a solid net roof, both goals; a ball lobbed over the bar lands on the roof and re-drops
function goalFrameCollide(b,h){
 const p=b.m.position,v=b.v,pr=PHY.postRad+BALL_R,e=1+PHY.postRest,GH=F.goalH,GD=F.goalDepth;
 // early-out: nothing here can touch a ball more than a post-radius inside either line (pure cost cut)
 if(Math.abs(p.x)<F.L/2-pr)return;
 for(let sx=-1;sx<=1;sx+=2){
  const gh=F.goalHalf*(S.eff[sx>0?0:1].big>S.time?PHY.bigGoalMult:1),gx=sx*F.L/2;
  // uprights: vertical cylinders at (gx, ±gh), y∈[0,goalH]
  if(p.y<GH+pr)for(let sz=-1;sz<=1;sz+=2){
   const dx=p.x-gx,dz=p.z-sz*gh,dd=Math.hypot(dx,dz);
   if(dd<pr&&dd>1e-4){const nx=dx/dd,nz=dz/dd;p.x+=nx*(pr-dd);p.z+=nz*(pr-dd);
    const vn=v.x*nx+v.z*nz;if(vn<0){v.x-=e*vn*nx;v.z-=e*vn*nz;Au.post(-vn,b.t.audio?.post,b);momWood(b,-vn,0);}}
  }
  // crossbar: horizontal cylinder along z at (gx, goalH), z∈[-gh,gh]
  if(Math.abs(p.z)<gh+pr){
   const dx=p.x-gx,dy=p.y-GH,dd=Math.hypot(dx,dy);
   if(dd<pr&&dd>1e-4){const nx=dx/dd,ny=dy/dd;p.x+=nx*(pr-dd);p.y+=ny*(pr-dd);
    const vn=v.x*nx+v.y*ny;if(vn<0){v.x-=e*vn*nx;v.y-=e*vn*ny;Au.post(-vn,b.t.audio?.post,b);momWood(b,-vn,1);}}
  }
  // net roof: an over-the-bar lob (b.overBar) is caught at any depth below the roofline, others keep the thin band
  const xin=sx>0?(p.x>gx&&p.x<gx+GD):(p.x<gx&&p.x>gx-GD);
  const roofSolid=sx>0?(b.overBar===1||b.noGoal===1):(b.overBar===-1||b.noGoal===-1);
  const roof=typeof wedgeRoofHeight==='function'?wedgeRoofHeight(sx,p.x):GH;
   if(xin&&Math.abs(p.z)<gh&&v.y<0&&(roofSolid?p.y<roof+BALL_R:(p.y>=roof&&p.y<roof+BALL_R))){
   p.y=roof+BALL_R;if(hitFresh(b,0,-v.y,PHY.floorHitSnd))Au.wall(Math.abs(v.y)*.4,b.t.audio?.wall,b,1);
   v.y=-v.y*PHY.floorRest;if(v.y<PHY.floorRestCut)v.y=0;
   const f=Math.exp(-PHY.floorFric*h);v.x*=f;v.z*=f;
  }
 }
}
// PER-CONTACT SPEED CEILING (CONFIG.kick.cap)
// the impulse bounce exceeds maxV and stepBall's clamp flattened every strike to one speed; so each contact has its own ceiling (stronger rods aim higher) with a knee easing into it
// it only bounds what a boot adds, never slows a faster ball; stepBall's maxV clamp stays the last word (cap.max > 1 so the best strikes reach maxV)
function capSpeed(b,r,sweet,in2){
 const C=KICK.cap;
 if(!C.on)return true;
 const v=b.v,sp2=v.x*v.x+v.y*v.y+v.z*v.z,lo=b.t.maxV*C.min*C.knee;
 if(sp2<=lo*lo)return true;         // under the lowest knee any contact could have: skips the stat reads on passive touches
 const sf=stCapFrac(r);let f=C.base+(sf<0?C.strLow:C.str)*sf;
 if(sweet)f+=C.sweet;
 if(r.shotOn)f+=C.shot*(r.shotPow-1);   // the swing's own power trim: a pass lowers the ceiling, a shot raises it
 if(r.kickStyle)f+=kickStyleCfg(r).cap||0;   // the swing's own ceiling (pin shot, snake): every contact of the swing, not just the first (which spends the trim)
 if(boostLive(r))f+=C.boost;
 if(b.fz>=1&&b.t.charge)f+=b.t.charge.cap;   // a fireball alight
 const cap=b.t.maxV*clamp(f,C.min,C.max),knee=cap*C.knee;
 if(sp2<=knee*knee)return true;
 const sp=Math.sqrt(sp2),span=cap-knee;
 let out=knee+span*(1-Math.exp(-(sp-knee)/span));
 const inSp=Math.sqrt(in2);
 if(out<inSp)out=Math.min(sp,inSp);     // the cap limits what this contact ADDED, never the speed it arrived with
 const k=out/sp;v.x*=k;v.y*=k;v.z*=k;   // components, not multiplyScalar: collideRod writes b.v by hand and the harnesses stub it as a plain object
 // keep: a re-hit (clipped, arriving at about the speed it leaves at, still going the way it came) keeps the heading it came on at the scaled speed and lift, and aims nothing
 const v0=C.keep&&b.v0;
 if(!v0||k>=1||inSp<out*C.held||v0.x*v.x+v0.z*v.z<=0)return true;
 const hs=Math.sqrt(v.x*v.x+v.z*v.z),h0=Math.sqrt(v0.x*v0.x+v0.z*v0.z);
 if(h0>1e-6){v.x=v0.x*hs/h0;v.z=v0.z*hs/h0;}
 return false;
}
// a snake leaves low: its contact turns the ball's climb down to swings.snake.loft above the pitch, a rotation in the vertical plane (no energy)
function snakeLoft(b){
 const L=SWINGS.snake.loft,v=b.v,h=Math.hypot(v.x,v.z);
 if(L==null||h<1e-6||v.y<=h*Math.tan(L))return;
 const sp=Math.hypot(h,v.y),k=sp*Math.cos(L)/h;
 v.x*=k;v.z*=k;v.y=sp*Math.sin(L);
}
// boost blast (powerups.blast): b.bstR is the boosted rod whose strike the ball left; arriving at the top of its speed square into another team's man (n = man to ball), he is gone and it carries on through
function manBlast(b,r,i,nx,ny,nz){
 const B=PWR.blast,s=b.bstR,v=b.v;
 if(!B.on||s===r||(!B.own&&s.team===r.team))return false;
 const sp=Math.hypot(v.x,v.y,v.z);
 if(sp<(S.fuze&&b.fuR===s?CONFIG.fuze.blastAt:B.at)*b.t.maxV||-(v.x*nx+v.y*ny+v.z*nz)<B.straight*sp)return false;
 r.removedUntil[i]=S.time+B.out;(r.rmBlast||(r.rmBlast=[]))[i]=r.removedUntil[i];   // the replay tells a blast from a cannonball by this stamp
 if(r.pinB&&r.pinB.pinMan===i)pinRelease(r,true);
 v.x*=B.keep;v.y*=B.keep;v.z*=B.keep;
 if(typeof spawnFracture==='function')spawnFracture(r,i);
 if(typeof boostBlast==='function')boostBlast(b,r,i);
 if(typeof notice==='function')notice(B.label,1.2,'#fff04d');
 return true;
}
// a boosted strike: a picked-up boost, or an armed Fuze (js/fuze.js) on this rod
function boostLive(r){return(S.eff[r.team].boost>S.time||(!!S.fuze&&fuzeArmed(r)))&&boostSwing(r);}
// boost powers only a strike: a kick or a player shot while the leg turns forward, or the pad stick swinging it faster than kick.boostSwingW; a pin, tap, slide or bounce is an ordinary touch
function boostSwing(r){
 const w=r.angVel*r.kickDir;
 return w>0&&(r.kickT>=0||r.shotOn||(r.padAngleOn&&r.pinMag==null&&w>KICK.boostSwingW));
}
function collideRod(b,r,pushLeft=Infinity,preview=false){
 if(r.trnHidden)return pushLeft;
 const p=b.m.position;
// ---- foot box (priority) ----
    const bz=FOOT_BOX.z,offx=FOOT_BOX_OFF.x,offy=FOOT_BOX_OFF.y*r.kickDir;
    const reach=BALL_R*FOOT_BOX_REACH;
    const SW=KICK.sweetSpot,TOE=footToe(bz);
   const footHit=new Set();
   for(let i=0;i<r.baseZ.length;i++){
    if(r.removedUntil[i]&&r.removedUntil[i]>S.time)continue;
    const fz=r.baseZ[i]+r.offset;
    if(Math.abs(p.z-fz)>(bz+reach)+1)continue;
    const sa=Math.sin(r.angle),ca=Math.cos(r.angle);
     const fx=r.x+sa*ARM*FOOT_T,fy=ROD_H-ca*ARM*FOOT_T;
    const bcx=fx+offx*sa+offy*ca,bcy=fy-offx*ca+offy*sa;
   // world → box-local
   const dxw=p.x-bcx,dyw=p.y-bcy,dzw=p.z-fz;
   const lx=dxw*sa-dyw*ca,ly=dxw*ca+dyw*sa,lz=dzw;
   const fc=footClamp(lx,ly,r.kickDir);let clx=fc[0],cly=fc[1],clz=clamp(lz,-bz,bz);
   if(TOE.on&&footToeOut(TOE,clx,cly*r.kickDir,clz)){const tc=footToeClamp(TOE,lx,ly*r.kickDir,lz);clx=tc[0];cly=tc[1]*r.kickDir;clz=tc[2];}   // the box's point is in the sliver the rounded toe cut off
   const cdx=lx-clx,cdy=ly-cly,cdz=lz-clz;
   let d=Math.sqrt(cdx*cdx+cdy*cdy+cdz*cdz);
    if(d>reach)continue;
    footHit.add(i);
    // world-space normal & closest point
    let nx,ny,nz;
    if(d<1e-4){   // centre inside the foot: out through the nearest face (d<0 = depth)
     const dep=footInside(lx,ly,lz,r.kickDir,bz,_fiO),on=_fiO;
     if(dep<0){nx=r.kickDir;ny=0;nz=0;}
     else{nx=on[0]*sa+on[1]*ca;ny=-on[0]*ca+on[1]*sa;nz=on[2];d=-dep;clx=lx+on[0]*dep;cly=ly+on[1]*dep;clz=lz+on[2]*dep;}
    }else{nx=(cdx*sa+cdy*ca)/d;ny=(-cdx*ca+cdy*sa)/d;nz=cdz/d;}
    if(!preview&&b.bstR&&manBlast(b,r,i,nx,ny,nz))continue;   // a top-speed boosted shot straight into him: he shatters and it flies on
    const push=Math.min(reach-d,pushLeft);
    p.x+=nx*push;p.y+=ny*push;p.z+=nz*push;
    pushLeft-=push;
   const cwx=bcx+clx*sa+cly*ca,cwy=bcy-clx*ca+cly*sa,cwz=fz+clz;
   const cvx=-(cwy-ROD_H)*r.angVel,cvy=(cwx-r.x)*r.angVel,cvz=r.vz;
   // cvz is scaled and cvx/cvy aren't: the swing transfers in full, the slide only pushes (CONFIG.kick.slidePush)
   const vn=(b.v.x-cvx)*nx+(b.v.y-cvy)*ny+(b.v.z-cvz*KICK.slidePush)*nz;
   if(vn<0){
     // tracer only: the ball's own normal speed before the impulse; free when the tracer is off
     const dbgBN=(dbgLogRod===r)?(b.v.x*nx+b.v.y*ny+b.v.z*nz):0;
     const ks=kickStyleCfg(r);
     const pow=r.kickT>=ks.powFrom&&r.kickT<ks.powTo;
     // hold contact: while ai.js has a retrieve lowering live, the boot is a dead sticky surface (rest 0, big grip so b.v follows the contact point); no sweet bonus or aim-assist; holdCfg (rods.js) returns the block or null
     const HLD=holdCfg(r),trapping=!!HLD;
     const rest=trapping?HLD.holdRest:(pow?ks.restPower:(r.kickT>=0?ks.rest:KICK.rest));
    // sweet spot: struck in the foot's narrow z-centre and a tight forward x band (dir-relative); lz = z offset from the foot, relR = how far ahead of the rod
    const relR=(p.x-r.x)*r.kickDir;
    const sweet=!trapping&&SW.on&&Math.abs(lz)<bz*SW.zFrac&&relR>SW.xMin&&relR<SW.xMax;
    const in2=b.v.x*b.v.x+b.v.y*b.v.y+b.v.z*b.v.z;   // speed ARRIVING, for the ceiling's floor (capSpeed)
    const V0=b.v0||(b.v0={x:0,y:0,z:0});V0.x=b.v.x;V0.y=b.v.y;V0.z=b.v.z;   // ...and its velocity, for the ceiling's keep
    const sb=sideTake(b,nx,ny,nz,vn,rest,HLD);   // the ball's own approach into a side face, handed back after the grip (sideGive)
    let jm=-(1+rest)*(vn-sb)/b.t.mass;
    if(boostLive(r))jm*=KICK.boostHitMult;
    jm*=stHit(r);
    // an armed swing (js/shots.js shotArm): r.shotOn is the whole contract
    if(r.shotOn)jm*=r.shotPow;
    if(sweet)jm*=1+SW.strBase+SW.strAcc*stAccFrac(r);
    b.v.x+=nx*jm;b.v.y+=ny*jm;b.v.z+=nz*jm;
    const g=trapping?clamp(HLD.holdGrip,0,1):stGrip(r);
    b.v.x=lerp(b.v.x,cvx,g);b.v.z=lerp(b.v.z,(nx*r.kickDir<-KICK.rearDot&&!r.pinPose)?cvz*KICK.rearCarry:cvz,g);if(sb)sideGive(b,nx,ny,nz,sb,HLD);   // the back of a man does not carry a ball along with the slide
    const hit=trapping||capSpeed(b,r,sweet,in2),aim=hit&&!trapping;   // per-contact speed ceiling (see the banner above); a held contact is exempt; hit false = a re-hit, which aims and jitters nothing
    if(r.kickStyle==='snake')snakeLoft(b);
    const tang=cvx*(-nz)+cvz*nx;
    b.spin=clamp(b.spin+tang*KICK.spinGain,-KICK.spinClamp,KICK.spinClamp);
    // Total Control: the user rod's swerve line (r.tcSpin) bends the shot on contact
    if(r.tcSpin&&cfg.padControlMode==='total'&&isUserRod(r))
     b.spin=clamp(b.spin+r.tcSpin*KICK.tcSpinGain,-KICK.spinClamp,KICK.spinClamp);
    // tiny imperfection prevents pixel-perfect side-to-side oscillations; a re-hit adds none, or it piles up over the swing
    // seeded on its own stream: it draws per man per substep, so sharing would tie other consumers to the contact count
    if(hit&&!preview){const jit=Math.abs(jm)*FOOT_JITTER,JR=RNG.jit;b.v.x+=(JR()-.5)*jit;b.v.y+=(JR()-.5)*jit*.3;b.v.z+=(JR()-.5)*jit;}
    // the assists bend a swing only (its power window, or the first contact of an armed swing: a Total Control swing has kickT<0), player and AI alike; a block or a touch goes where it goes
    // passFaceOK (rods.js): a side/back clip is a deflection, so the pass assist skips it
    if(aim&&(pow||r.shotOn)){aimAssist(b,r,!passFaceOK(r,nx));wallAssist(b,r,!passFaceOK(r,nx));}   // the wall: after the aim, before the spray (stats.js)
    // One isolated boot and ball for the HUD. Preserve repeated contacts, skip spray, RNG, effects and match events.
    if(preview){shotConsume(r);r.kickHit=true;return pushLeft;}
    if(r.shotOn){shotSpray(b,r);shotConsume(r);}
    const fsh=typeof feelShakeOn==='function'&&feelShakeOn();   // js/feel.js owns the shake: the old one stays off
    if(sweet){if(!fsh)S.shake=Math.min(1,S.shake+SW.shake);r.aimSweet=i;}
    if(-vn>KICK.sndFrom){Au.kick(-vn,b.t.audio?.kick,b);
     if(-vn>KICK.hardHit&&!fsh){S.shake=Math.min(1,S.shake+(-vn)/KICK.shakeDiv);}}
    if(aim&&typeof feelHit==='function')feelHit(b,r,Math.hypot(b.v.x-V0.x,b.v.y-V0.y,b.v.z-V0.z),sweet,nx,ny,nz);   // hitstop, shake, sparks, the kick's body
    momContact(b,r);msContact(b,r);S.lastTouch=r.team;b.tchT=S.time;b.tchTm=r.team;   // moments.js contact record (reads the previous one, so first); matchstats keeps its own
    if(S.trial)trialTouch(r);                             // a trial's clock starts on your side's first touch (js/trials.js)
    if(typeof boostTouch==='function')boostTouch(b,r,trapping);   // js/boost.js: a boosted strike's flash, sparks and comet
    b.bstR=!trapping&&boostLive(r)?r:null;   // the boosted striker it leaves (manBlast)
    if(S.fuze)fuzeContact(b,r,i,trapping,!!sb);   // js/fuze.js: spends an armed Fuze, credits the play
    if(b.t.charge&&!trapping)fireCharge(b,r,i,Math.hypot(b.v.x-V0.x,b.v.y-V0.y,b.v.z-V0.z));   // the fireball warms up (js/balls.js)
    if(r.kickT>=0&&!r.kickHit){r.kickHit=true;if(dbgLogRod===r)dbgHit(r,i,true,pow,sweet,-vn,b,
     {bn:dbgBN,fn:cvx*nx+cvy*ny+cvz*nz,sw:Math.hypot(cvx,cvy),sl:cvz,w:r.angVel,jm:jm,kt:r.kickT,rest:rest});}  // debug: mark first contact of this swing
    if(b.t.splits&&!b.didSplit&&-vn>KICK.splitVel&&S.balls.length<KICK.splitMax){
     b.didSplit=true;
     const nb=makeBall('split');nb.didSplit=true;
     nb.m.position.copy(p);nb.m.position.z+=(p.z>0?-KICK.splitSep:KICK.splitSep);syncBall(nb);
     const vx=b.v.x,vz=b.v.z,cs=Math.cos(KICK.splitAng),sn=Math.sin(KICK.splitAng);
     nb.v.set(vx*cs-vz*sn,b.v.y,vx*sn+vz*cs);
     b.v.set(vx*cs+vz*sn,b.v.y,-vx*sn+vz*cs);
     notice('SPLIT',1.2,BALL_TYPES.split.trail);Au.power();
    }
   }
  }
 if(preview)return pushLeft;
 // ---- leg capsule (pivot to foot) and head capsule (pivot up, physics.head): where the foot box missed ----
 const HD=PHY.head,RL=BALL_R+PRAD,RH=HD?BALL_R+HD.r:0,RM=Math.max(RL,RH);
 const tLeg=footLegT();
 for(let i=0;i<r.baseZ.length;i++){
  if(footHit.has(i))continue;
  if(r.removedUntil[i]&&r.removedUntil[i]>S.time)continue;
  const pz=r.baseZ[i]+r.offset;
  if(Math.abs(p.z-pz)>RM+1)continue;
  const sa=Math.sin(r.angle),ca=Math.cos(r.angle);
  const ax=r.x,ay=ROD_H;
  const dx=sa*ARM,dy=-ca*ARM;
  const wx=p.x-ax,wy=p.y-ay,t=clamp((wx*dx+wy*dy)/(ARM*ARM),0,tLeg);
  let cx=ax+dx*t,cy=ay+dy*t,R=RL;
  const cz=pz;
  let nx=p.x-cx,ny=p.y-cy,nz=p.z-cz;
  let d=Math.sqrt(nx*nx+ny*ny+nz*nz);
  if(HD){   // the deeper of the two contacts wins
   const hx=-dx*HD.len/ARM,hy=-dy*HD.len/ARM,th=clamp((wx*hx+wy*hy)/(HD.len*HD.len),0,1),qx=ax+hx*th,qy=ay+hy*th,ex=p.x-qx,ey=p.y-qy,dh=Math.sqrt(ex*ex+ey*ey+nz*nz);
   if(RH-dh>R-d){cx=qx;cy=qy;R=RH;nx=ex;ny=ey;d=dh;}
  }
  if(d>R)continue;
  if(d<1e-4){nx=r.kickDir;ny=0;nz=0;d=1;}else{nx/=d;ny/=d;nz/=d;}
  if(b.bstR&&manBlast(b,r,i,nx,ny,nz))continue;
  const cvx=-(cy-ay)*r.angVel,cvy=(cx-ax)*r.angVel,cvz=r.vz;
  const rvx=b.v.x-cvx,rvy=b.v.y-cvy,rvz=b.v.z-cvz*KICK.slidePush;
  const vn=rvx*nx+rvy*ny+rvz*nz;
  const push=Math.min(R-d,pushLeft);
  p.x+=nx*push;p.y+=ny*push;p.z+=nz*push;
  pushLeft-=push;
  if(vn<0){
    const dbgBN=(dbgLogRod===r)?(b.v.x*nx+b.v.y*ny+b.v.z*nz):0;
    const ks=kickStyleCfg(r);
    const pow=r.kickT>=ks.powFrom&&r.kickT<ks.powTo;
    const HLD=holdCfg(r),trapping=!!HLD;
    const dead=KICK.capDeadPosed&&(r.pinPose||r.pinOn);   // a posed rod's leg is the catch: dead and gripping, as the foot
    const rest=trapping?HLD.holdRest:(pow?ks.restPower:(dead?(r.kickT>=0?ks.rest:KICK.rest):KICK.capRest));
    const in2=b.v.x*b.v.x+b.v.y*b.v.y+b.v.z*b.v.z;   // speed ARRIVING, for the ceiling's floor (capSpeed)
    const V0=b.v0||(b.v0={x:0,y:0,z:0});V0.x=b.v.x;V0.y=b.v.y;V0.z=b.v.z;
    const sb=sideTake(b,nx,ny,nz,vn,rest,HLD);   // the ball's own approach into a side face, handed back after the grip (sideGive)
    let jm=-(1+rest)*(vn-sb)/b.t.mass;
    if(boostLive(r))jm*=KICK.boostHitMult;
    jm*=stHit(r);
    if(r.shotOn)jm*=r.shotPow;
    b.v.x+=nx*jm;b.v.y+=ny*jm;b.v.z+=nz*jm;
    const g=trapping?clamp(HLD.holdGrip,0,1):(dead?stGrip(r):KICK.capGrip);
    b.v.x=lerp(b.v.x,cvx,g);b.v.z=lerp(b.v.z,(nx*r.kickDir<-KICK.rearDot&&!r.pinPose)?cvz*KICK.rearCarry:cvz,g);if(sb)sideGive(b,nx,ny,nz,sb,HLD);
    const aim=!trapping&&capSpeed(b,r,false,in2);
    if(r.kickStyle==='snake')snakeLoft(b);
    const tang=cvx*(-nz)+cvz*nx;
    b.spin=clamp(b.spin+tang*KICK.spinGain,-KICK.spinClamp,KICK.spinClamp);
    // Total Control: the user rod's swerve line (r.tcSpin) bends the shot on contact
    if(r.tcSpin&&cfg.padControlMode==='total'&&isUserRod(r))
     b.spin=clamp(b.spin+r.tcSpin*KICK.tcSpinGain,-KICK.spinClamp,KICK.spinClamp);
    if(aim&&(pow||r.shotOn)){aimAssist(b,r,true);wallAssist(b,r,true);}   // a swing only, as the foot; never the pass assist
    if(r.shotOn){shotSpray(b,r);shotConsume(r);}
   if(-vn>KICK.sndFrom){Au.kick(-vn,b.t.audio?.kick,b);
    if(-vn>KICK.hardHit&&!(typeof feelShakeOn==='function'&&feelShakeOn())){S.shake=Math.min(1,S.shake+(-vn)/KICK.shakeDiv);}}
   if(aim&&typeof feelHit==='function')feelHit(b,r,Math.hypot(b.v.x-V0.x,b.v.y-V0.y,b.v.z-V0.z),false,nx,ny,nz);
   momContact(b,r);msContact(b,r);S.lastTouch=r.team;b.tchT=S.time;b.tchTm=r.team;
   if(S.trial)trialTouch(r);
   if(typeof boostTouch==='function')boostTouch(b,r,trapping);
   b.bstR=!trapping&&boostLive(r)?r:null;
   if(S.fuze)fuzeContact(b,r,i,trapping,!!sb);
   if(b.t.charge&&!trapping)fireCharge(b,r,i,Math.hypot(b.v.x-V0.x,b.v.y-V0.y,b.v.z-V0.z));
   if(r.kickT>=0&&!r.kickHit){r.kickHit=true;if(dbgLogRod===r)dbgHit(r,i,false,pow,false,-vn,b,
    {bn:dbgBN,fn:cvx*nx+cvy*ny+cvz*nz,sw:Math.hypot(cvx,cvy),sl:cvz,w:r.angVel,jm:jm,kt:r.kickT,rest:rest});}
   if(b.t.splits&&!b.didSplit&&-vn>KICK.splitVel&&S.balls.length<KICK.splitMax){
    b.didSplit=true;
    const nb=makeBall('split');nb.didSplit=true;
    nb.m.position.copy(p);nb.m.position.z+=(p.z>0?-KICK.splitSep:KICK.splitSep);syncBall(nb);
    const vx=b.v.x,vz=b.v.z,cs=Math.cos(KICK.splitAng),sn=Math.sin(KICK.splitAng);
    nb.v.set(vx*cs-vz*sn,b.v.y,vx*sn+vz*cs);
    b.v.set(vx*cs+vz*sn,b.v.y,-vx*sn+vz*cs);
    notice('SPLIT',1.2,BALL_TYPES.split.trail);Au.power();
   }
  }
 }
 return pushLeft;
}
// side face (CONFIG.kick.sideRest): the ball's own approach (no more than its speed against the man, vn) is taken out before the contact (returned, <0) and given back after the grip at sideRest, so neither the grip nor the ball's mass eats the rebound; the slide's push is left as it was
function sideTake(b,nx,ny,nz,vn,rest,HLD){
 if(Math.abs(nz)<KICK.sideDot)return 0;
 const sr=HLD?(HLD.sideRest||0):KICK.sideRest,bn=Math.max(b.v.x*nx+b.v.y*ny+b.v.z*nz,vn);   // a man sliding away with the ball (a cushion) bounces only what it closes at
 if(sr<=rest||bn>=0)return 0;   // sideRest at or under rest = off; a ball already leaving the face keeps its speed
 b.v.x-=nx*bn;b.v.y-=ny*bn;b.v.z-=nz*bn;
 return bn;
}
function sideGive(b,nx,ny,nz,bn,HLD){
 const e=-(HLD?(HLD.sideRest||0):KICK.sideRest)*bn;
 b.v.x+=nx*e;b.v.y+=ny*e;b.v.z+=nz*e;
}
function ballBall(a,b){
 const pa=a.m.position,pb=b.m.position;
 let dx=pb.x-pa.x,dy=pb.y-pa.y,dz=pb.z-pa.z;
 const R=BALL_R*2,d2=dx*dx+dy*dy+dz*dz;
 if(d2>R*R||d2<1e-6)return;
 const d=Math.sqrt(d2);dx/=d;dy/=d;dz/=d;
 const push=(R-d)/2;
 pa.x-=dx*push;pa.y-=dy*push;pa.z-=dz*push;
 pb.x+=dx*push;pb.y+=dy*push;pb.z+=dz*push;
 const ma=a.t.mass,mb=b.t.mass,e=PHY.ballRest;
 const van=a.v.x*dx+a.v.y*dy+a.v.z*dz,vbn=b.v.x*dx+b.v.y*dy+b.v.z*dz;
 if(van-vbn<=0)return true;
 const van2=((ma-e*mb)*van+(1+e)*mb*vbn)/(ma+mb);
 const vbn2=((mb-e*ma)*vbn+(1+e)*ma*van)/(ma+mb);
 a.v.x+=(van2-van)*dx;a.v.y+=(van2-van)*dy;a.v.z+=(van2-van)*dz;
 b.v.x+=(vbn2-vbn)*dx;b.v.y+=(vbn2-vbn)*dy;b.v.z+=(vbn2-vbn)*dz;
 // both balls must be fresh and both timers are stamped either way (a pile would machine-gun); the heavier ball owns the timbre
 const cl=van-vbn,fa=hitFresh(a,2,cl,PHY.ballHitSnd),fb=hitFresh(b,2,cl,PHY.ballHitSnd);
 if(fa&&fb)Au.wall(cl*2,(ma>=mb?a:b).t.audio?.wall,ma>=mb?a:b,2);
 return true;
}
