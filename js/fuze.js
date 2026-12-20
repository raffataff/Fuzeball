'use strict';
// ================= FUZE: a meter each team fills with skilled play =================
// full, an arm turns the next strike (never a pass) into boost's power hit (physics.js boostLive) that shatters men sooner; the armed team's boots glow as boost's do (boost.js boostGlow)
// gate S.fuze (fuzeStart from startMatchNow): null in training, trials and the tutorial, or with cfg.fuze off; tuning in CONFIG.fuze

const FZC=CONFIG.fuze;

// --- the match ---
function fuzeStart(mode){
 if(!FZC||!FZC.on||!cfg.fuze||mode==='training')return null;
 return{m:[0,0],arm:[null,null],pin:new Map(),ot:new Map(),full:[-9,-9],
  log:{n:[{},{}],spent:[0,0],fizz:[0,0],goals:[0,0]}};   // tallies: fills by kind, spends, fizzles, Fuze goals
}
function fuzeHuman(t){return S.seats.some(s=>s.team===t);}
function fuzeAdd(t,k){
 const F=S.fuze,v=FZC.fill[k];if(t<0||!(v>0))return;
 F.log.n[t][k]=(F.log.n[t][k]||0)+1;
 if(F.arm[t])return;
 const B=FZC.behind,was=F.m[t];
 F.m[t]=Math.min(FZC.max,was+v*(S.score[1-t]-S.score[t]>=B.by?B.mult:1));
 if(was<FZC.max&&F.m[t]>=FZC.max){
  F.full[t]=S.time;Au.play('fuze_ready');
  if(fuzeHuman(t)){const k=fuzeKey();notice('FUZE READY'+(k?' · '+k:''),1.1,FZC.hud.ready);}
 }
}
// once a sim step (main.js): an arm past its time fizzles, a spent one ends
function fuzeTick(){
 const F=S.fuze;
 for(let t=0;t<2;t++){
  const a=F.arm[t];if(!a||a.until>S.time)continue;
  F.arm[t]=null;
  if(!a.spent){F.m[t]=FZC.max*FZC.fizzleKeep;F.log.fizz[t]++;Au.play('fuze_fizzle');}
 }
}

// --- arming ---
// a player's press (input.js: the fuze binding, pad L3): any rod that seat holds spends it
function fuzeArm(s){
 const F=S.fuze;if(!s||S.phase!=='play')return false;
 const t=s.team;
 if(F.arm[t]||F.m[t]<FZC.max||S.eff[t].boost>S.time)return false;   // not while a picked-up boost runs: the two don't stack
 F.arm[t]={seat:s,rod:null,until:S.time+FZC.armT,spent:false};
 Au.play('fuze_arm');
 return true;
}
// an AI team arms as it fires a shot (rods.js kickRod): the swing went through the lane gate already; a team with a player waits for the player's press
function fuzeAiKick(r,name){
 const F=S.fuze,t=r.team,A=FZC.ai;
 if(F.arm[t]||F.m[t]<FZC.max||S.phase!=='play'||r.force||isUserRod(r)||fuzeHuman(t))return;
 if(A.styles.indexOf(name)<0||A.roles.indexOf(r.role)<0||S.eff[t].boost>S.time)return;
 const u=byTeam(A.use,t),p=u?u[teamDiff(t)]||0:0;
 if(!(p>0)||rngFor('fuze',t)()>=p)return;
 F.arm[t]={seat:null,rod:r,until:S.time+FZC.armT,spent:false};
 Au.play('fuze_arm');
}
function fuzeStrike(r){const k=r.kickStyle;return!((r.kickT>=0||r.shotOn)&&(k==='pass'||k==='pinPass'));}
// does this rod's contact carry the Fuze (physics.js boostLive, before boostSwing)
function fuzeArmed(r){
 const a=S.fuze.arm[r.team];if(!a||a.until<=S.time)return false;
 if(a.spent)return a.rod===r;   // the rest of the spending swing
 if(a.seat?seatOf(r)!==a.seat:a.rod!==r)return false;
 return fuzeStrike(r);
}
// the arm's end time for the team's glow (boost.js boostGlow), 0 = none
function fuzeUntil(t){const a=S.fuze.arm[t];return a?a.until:0;}

// --- contact (physics.js collideRod, both passes, after b.bstR) ---
// spends an arm on the strike it powered, then credits passes, tic-tac bounces and shots on target; b.fuR = the Fuze striker until another rod touches
function fuzeContact(b,r,i,trap,side){
 if(S.phase!=='play')return;
 const F=S.fuze,t=r.team,a=F.arm[t],prev=b.fuc;
 if(b.fuR&&b.fuR!==r)b.fuR=null;
 let spent=false;
 if(a&&!a.spent&&!trap&&b.bstR===r&&fuzeArmed(r)){
  a.spent=true;a.rod=r;a.until=S.time+FZC.keepT;F.m[t]=0;b.fuR=r;spent=true;F.log.spent[t]++;
  notice(FZC.label,1.1,FZC.hud.ready);
 }
 const sw=r.kickT>=0||(typeof msStroke==='function'&&msStroke(r));
 if(!prev||prev.r!==r){b.fun=0;b.fus=null;}   // another rod's touch ends the rally: tic-tac bounces counted per rod rally
 if(!spent){
  if(prev&&prev.sw&&prev.team===t&&prev.r!==r&&S.time-prev.t<FZC.passT&&(!FZC.fwdPass||(r.x-prev.r.x)*r.kickDir>0))fuzeAdd(t,'pass');
  const q=b.fus;
  if(side&&!trap&&q&&q.r===r&&q.i!==i&&S.time-q.t<FZC.ttGap&&(b.fun||0)<FZC.ttMax){b.fun=(b.fun||0)+1;fuzeAdd(t,'tictac');}
  if(sw&&typeof momOnTarget==='function'){
   const ot=momOnTarget(b);
   if(ot&&ot.sx===(t===0?1:-1)){const l=F.ot.get(r);if(l==null||S.time-l>FZC.shotGap){F.ot.set(r,S.time);fuzeAdd(t,'onTarget');}}
  }
 }
 if(side)b.fus={r:r,i:i,t:S.time};
 b.fuc={team:t,r:r,sw:sw,t:S.time};
}
// the pin's catch (physics.js pinUpdate), before it stops the ball: only off a moving ball, once a pinGap a rod
function fuzePin(r,b){
 if(S.phase!=='play'||Math.hypot(b.v.x,b.v.z)<FZC.pinV)return;
 const F=S.fuze,l=F.pin.get(r);if(l!=null&&S.time-l<FZC.pinGap)return;
 F.pin.set(r,S.time);fuzeAdd(r.team,'pin');
}
// moments.js: a keeper save, the woodwork (the last toucher's team)
function fuzeSave(t){fuzeAdd(t,'save');}
function fuzeWood(b){const t=b.tc?b.tc.team:S.lastTouch;if(t>=0)fuzeAdd(t,'wood');}
// flow.js goalLand: an unspent arm ends with the meter still full; the team that conceded gets its share
function fuzeGoal(team,b){
 const F=S.fuze;
 if(b.fuR&&b.fuR.team===team)F.log.goals[team]++;
 for(let t=0;t<2;t++){const a=F.arm[t];if(a&&!a.spent)F.arm[t]=null;}
 fuzeAdd(1-team,'conceded');
}
function fuzeGoalKind(team,b){return!!(b.fuR&&b.fuR.team===team);}

// --- the table's LED boards (show.js shBoardsTick): each team's meter on its own board's bottom rows, filling from the middle of the table ---
function fuzeLedOn(){const L=FZC.led;return L&&L.on&&S.phase!=='menu'?L:null;}
function fuzeDim(c,k){const n=parseInt(c.slice(1),16),f=v=>Math.round(v*k).toString(16).padStart(2,'0');return'#'+f(n>>16&255)+f(n>>8&255)+f(n&255);}
// what board t shows: dots lit (n), their colour, the track's colour, and a key that changes only when the drawing does
function fuzeLed(t,cols){
 const F=S.fuze,L=FZC.led,a=F.arm[t],hot=!!a||F.m[t]>=FZC.max,tc=shLedCol(teamCol(t));
 const fr=a?(a.spent?0:clamp((a.until-S.time)/FZC.armT,0,1)):clamp(F.m[t]/FZC.max,0,1);
 const n=Math.round(fr*cols),lo=hot&&Math.sin(S.time*FZC.hud.pulse*6.2832)<0;
 const c=hot?fuzeDim(shCss(SHC.board.amber),lo?L.dim:1):tc,tr=fuzeDim(tc,L.track);
 return{n,c,tr,k:n+c+tr};
}
function fuzeLedDraw(cx,f,t,cols,rows){
 const r=FZC.led.rows,y=rows-r;
 cx.fillStyle=f.tr;cx.fillRect(0,y,cols,r);
 if(f.n){cx.fillStyle=f.c;cx.fillRect(t?0:cols-f.n,y,f.n,r);}
}

// --- HUD (hud.js, after hudBoard): a bar under each half of the board ---
function fuzeKey(){
 if(typeof inputKind==='function'&&inputKind()==='pad')return typeof NAV!=='undefined'&&NAV.fam==='ps'?'L3':'LS';
 if(typeof bindList!=='function')return'';
 const l=bindList('fuze');return l.length?bindLabel(l[0]):'';
}
function fuzeHud(al){
 const bd=HUD.bd;if(!bd||cfg.scoreboard===false)return;
 const X=HUD.x,u=HUD.u,T=HUD.t,H=FZC.hud,F=S.fuze,cx=HUD.W/2,h=H.h*u,y=bd.y0+bd.hW+bd.kl+H.gap*u;
 const gold=hudCol(H.ready),fL=hudF(H.lab*u),trL=1.4*u;
 for(let t=0;t<2;t++){
  const s=t?1:-1,xi=cx+s*75*u,a=F.arm[t],full=F.m[t]>=FZC.max;
  const ex=yy=>t?bd.xo1+bd.kl-(yy-bd.y0+bd.kl)*bd.tn-4*u:bd.xo0-bd.kl+(yy-bd.y0+bd.kl)*bd.tn+4*u;
  const e0=ex(y),e1=ex(y+h),len=Math.abs(e0-xi);
  if(!(len>10*u))continue;
  X.save();X.globalAlpha=al;
  X.beginPath();X.moveTo(xi,y);X.lineTo(e0,y);X.lineTo(e1,y+h);X.lineTo(xi,y+h);X.closePath();
  X.fillStyle='rgba(6,16,26,.88)';X.fill();
  X.strokeStyle='rgba(255,255,255,.14)';X.lineWidth=u;X.stroke();
  X.save();X.clip();
  const fr=a?(a.spent?0:clamp((a.until-S.time)/FZC.armT,0,1)):clamp(F.m[t]/FZC.max,0,1);
  const pul=(a||full)?.72+.28*Math.sin(T*H.pulse*6.2832):1,fl=hC(1-(S.time-F.full[t])/.5);   // a white flash as it fills
  X.fillStyle=(a||full)?hudA(gold,pul):hudTeam(t).c;
  const w=(len+h*bd.tn)*fr;X.fillRect(t?xi:xi-w,y,w,h);
  if(fl>0){X.fillStyle=hudA('#ffffff',.6*fl);X.fillRect(Math.min(xi,e0)-h,y,len+h*2,h);}
  X.restore();
  if((a||full)&&fuzeHuman(t)){
   const k=fuzeKey(),txt=a?'FUZE ARMED':'FUZE READY'+(k?' · '+k:'');
   X.font=fL;X.fillStyle=gold;hudT(txt,xi,y+h+(H.lab*.5+4)*u,t?-1:1,trL);
  }
  X.restore();
 }
}
