'use strict';
// ===== shots harness: node tools/shots-harness.js =====
// boots core + config + rng + js/shots.js in one vm against stubs (kickRod, gpDown, sweepClips, passPick); no three.js, DOM or browser
// it asserts the data as well as the code (a pass threshold no trigger can reach, an incomplete swing block), checked from live CONFIG
// MUTATIONS at the bottom rewrite one decision each in the real source and the suite must fail for every one; mutate() refuses a no-op mutant so a drifted anchor reports itself

const fs=require('fs'),vm=require('vm'),path=require('path');
const ROOT=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(ROOT,f),'utf8').replace(/\r\n/g,'\n');

let pass=0,fail=0;const fails=[];
function ok(c,msg){if(c)pass++;else{fail++;fails.push(msg);}}
function eq(a,b,msg,eps){const e=eps==null?1e-9:eps;ok(typeof a==='number'&&Math.abs(a-b)<=e,msg+' (got '+a+', want '+b+')');}

/* ---- the sandbox ------------------------------------------------------------------------- */
function build(srcShots){
 const rec={kicks:[]};
 const ctx={console,Math,Date,JSON,Object,Array,String,Number,Boolean,Map,Set,isNaN,isFinite,
  localStorage:{getItem:()=>null,setItem(){},removeItem(){}},
  // kickRod is the real one (rods.js): its last call records the swing
  seatOf(){return null;},recvArm(){},recvRelease(){},pinRelease(r){r.pinB=null;},
  stExertKick(r){r.banked=r.shotExert;},
  msKick(r){rec.kicks.push({style:r.kickStyle,curve:vm.runInContext('SWINGS',ctx)[r.kickStyle],pass:r.passTo,pow:r.shotPow,ctl:r.shotCtl,on:r.shotOn,ex:r.banked,a0:r.kickA0});},   // curve: the swing its name plays
  gpDown(gp,i){const b=gp.buttons[i];return!!b&&(b.pressed||b.value>0.5);},
  sweepClips(){return ctx.__clip;},          // flipped per test
  // shotPassPick walks the real rods with ai.js's lane primitives, so the harness supplies those plus a tiny rod table
  passPick(){return ctx.__pass;},
  laneObs(){return ctx.__obs||[];},
  lineClr(){return ctx.__clr==null?9:ctx.__clr;},
  manLive(){return true;},
  rods:[],
  Au:{ui(){},beep(){}},
  // a live ball is not optional: shotPullCap and shotPassTarget iterate S.balls, so an empty table makes the guard and the pass silently no-op
  S:{balls:[{m:{position:{x:24,y:1.9,z:0}},v:{x:0,y:0,z:0},scored:false}],time:0},
  __clip:false,__pass:null,__rec:rec};
 ctx.globalThis=ctx;ctx.window=ctx;
 vm.createContext(ctx);
 vm.runInContext(read('js/core.js'),ctx,{filename:'core.js'});
 vm.runInContext(read('js/config.js'),ctx,{filename:'config.js'});
 vm.runInContext(read('js/rng.js'),ctx,{filename:'rng.js'});
 vm.runInContext(srcShots,ctx,{filename:'shots.js'});
 {const R=read('js/rods.js'),a=R.indexOf('function styleCfg('),b=R.indexOf('\nfunction passFaceOK('),c=R.indexOf('function kickRod('),d=R.indexOf('\nfunction resetRodRotation(');
  if(a<0||b<a||c<0||d<c)throw new Error('rods.js slice miss: styleCfg / kickRod');
  vm.runInContext(R.slice(a,R.indexOf('\n}',a)+2)+'\n'+R.slice(c,d),ctx,{filename:'rods.js'});}
 // top-level const/let are LEXICAL, not context properties: hand them out, or every threshold reads NaN and passes
 vm.runInContext('globalThis.__c={SHOT,KICK,SWINGS,AIC,cfg,PHY,RNG,rngSeed,'+
  'shotsOn,shotTrigD,shotAxis,shotPadAxis,shotAxisTrack,shotChordWait,shotPadRead,shotInNew,'+
  'shotArm,shotDisarm,shotConsume,shotReset,shotPullCap,shotTrackMult,shotPassTarget,shotFire,shotSpray,shotPadUpdate};',ctx,{filename:'export.js'});
 ctx.__c.rngSeed(12345);
 return ctx;
}

// a rod with every field shots.js touches, in the state buildRods leaves it
function rod(over){
 const r={idx:0,x:22.5,team:0,role:'ATT',kickDir:1,angle:0,offset:0,maxOff:12,baseZ:[0],men:[{}],
  removedUntil:[],kickT:-1,kickStyle:null,passTo:null,passEv:null,passEvT:0,
  raise:false,padAngleOn:false,padAngleTarget:0,kickA0:0,
  shotOn:false,shotPow:1,shotCtl:1,shotTrack:1,shotExert:1};
 return Object.assign(r,over||{});
}
// a gamepad whose two triggers sit at given depths (raw travel 0..1); a = buttons held
function pad(lt,rt,a){
 const b=[];for(let i=0;i<17;i++)b.push({pressed:false,value:0});
 b[6]={pressed:lt>0.1,value:lt};b[7]={pressed:rt>0.1,value:rt};
 if(a)for(const i of a)b[i]={pressed:true,value:1};
 return {buttons:b,axes:[0,0,0,0]};
}
const seat=()=>({team:0,devs:['pad*'],rods:[],ctrl:0,tcMult:1,padRaise:false,shotRod:null,padPrev:{}});

/* ---- the suite ---------------------------------------------------------------------------- */
function run(src){
 pass=0;fail=0;fails.length=0;
 const ctx=build(src),C=ctx.__c,SH=C.SHOT,MD=SH.mod,SW=C.SWINGS;
 const rec=ctx.__rec;

 /* ===== 1. THE DATA ===== */
 ok(SH.on===true||SH.on===false,'shots.on is a boolean');
 ok(!SH.charge,'there is no charged shot: shots.charge is gone');
 ok(!SW.shoot.charge,'...and so is swings.shoot.charge');
 ok(!SW.kick&&!SW.soft&&!SW.power,'there is no regular kick and nothing to blend: pass and shoot only');
 for(const id of ['pass','shoot']){
  const A=SW[id];
  for(const k of ['windup','windupA','strike','strikeA','hold','drop','powFrom','powTo','rest','restPower','pow','ctl','exert'])
   ok(Number.isFinite(A[k]),'swings.'+id+'.'+k+' is a number: the block is complete');
  ok(A.strike>A.windup,'swings.'+id+': strike after windup');
  ok(A.hold>=A.strike,'swings.'+id+': hold at or after strike');
  ok(A.drop>A.hold,'swings.'+id+': drop after hold');
 }
 const rate=a=>a.strikeA/(a.strike-a.windup);
 ok(rate(SW.shoot)>rate(SW.pass),'the shot is a FASTER swing than the pass');
 ok(SW.shoot.pow>SW.pass.pow,'...and hits harder');
 ok(SW.shoot.ctl<=SW.pass.ctl,'power costs control');
 ok(SW.shoot.exert>=SW.pass.exert,'a shot never costs LESS stamina than a pass');
 ok(MD.dead>0&&MD.dead<0.5,'trigger deadzone is sane');
 ok(MD.powAt>MD.dead&&MD.powAt<1,'power is a depth a trigger reaches');
 ok(MD.softTrack<1&&MD.hardTrack>1,'axis stick-tracking straddles 1');
 ok(MD.directLerp>0,'directLerp is a usable rate for padAngleLerp 0');
 // LT alone bottoms the axis at exactly -1, so the pass threshold must lie in [-1, 0)
 ok(SH.mod.fwdAt>=-1&&SH.mod.fwdAt<0,'pass threshold is reachable and never neutral');
 // the aim assist bends a pass by CONFIG.swings.passAssist.bend and no further; pick is that budget as a multiple of the assist
 ok(SW.passAssist.pick>0&&SW.passAssist.pick<3,'pass bend budget is a lining-up requirement, not a guided missile');
 {const deg=SW.passAssist.bend*SW.passAssist.pick*180/Math.PI;
  ok(deg>5&&deg<25,'...which is '+deg.toFixed(0)+' degrees off-line: enough to offer, tight enough to aim');
  const lat=Math.tan(SW.passAssist.bend*SW.passAssist.pick)*30;
  ok(lat>3&&lat<12,'...about '+lat.toFixed(1)+' units of lateral slack over a 30-unit MID to ATT ball');}
 ok(SW.spray>=0&&SW.spray<0.6,'spray is a nudge, not a coin toss');

 /* ===== 2. THE AXIS ===== */
 eq(C.shotAxis(0,0),0,'axis: nothing held is neutral');
 eq(C.shotAxis(1,0),-1,'axis: LT alone is full finesse');
 eq(C.shotAxis(0,1),1,'axis: RT alone is full power');
 eq(C.shotAxis(1,1),0,'axis: BOTH held cancels to neutral');
 eq(C.shotAxis(0.5,1),0.5,'axis: partial LT eats half the power');
 eq(C.shotTrigD(pad(0,0),6),0,'trigger: rest reads 0');
 eq(C.shotTrigD(pad(MD.dead,0),6),0,'trigger: exactly at the deadzone reads 0');
 eq(C.shotTrigD(pad(1,0),6),1,'trigger: full travel reads 1');
 ok(C.shotTrigD(pad(MD.dead+(1-MD.dead)/2,0),6)>0.49&&C.shotTrigD(pad(MD.dead+(1-MD.dead)/2,0),6)<0.51,
  'trigger: travel past the deadzone is RESCALED to 0..1, not offset');
 eq(C.shotPadAxis(pad(0,1)),1,'shotPadAxis reads a pad');

 /* ===== 3. THE PRESS WAITS FOR ITS TRIGGER ===== */
 {const o=C.shotInNew(),rd=(lt,rt)=>C.shotPadRead(o,pad(lt,rt),false);
  rd(0,0);rd(0,0.3);ok(C.shotChordWait(o,0),'A waits for an RT on its way down: pressed together they are the shot');
  ok(!C.shotChordWait(o,SH.mod.chord),'...no longer than mod.chord');
  rd(0,0.3);ok(!C.shotChordWait(o,0),'...nor for one resting short of powAt');
  rd(0,0.9);ok(!C.shotChordWait(o,0),'...nor once it is there');
  rd(0,0.2);ok(!C.shotChordWait(o,0),'...nor for one on its way up');
  rd(0,0);ok(!C.shotChordWait(o,0),'A alone is the pass at once');}

 /* ===== 4. ARMING ===== */
 {const r=rod();
  C.shotArm(r,null);
  ok(r.shotOn&&r.shotPow===1&&r.shotCtl===1&&r.shotExert===1,'arm: with no swing it is IDENTITY (pow/ctl/exert all 1)');
  C.shotArm(r,SW.shoot);
  eq(r.shotPow,SW.shoot.pow,'arm: the shot carries its own trim');
  eq(r.shotCtl,SW.shoot.ctl,'arm: ...and its control');
  eq(r.shotExert,SW.shoot.exert,'arm: ...and books its exertion');
  C.shotArm(r,SW.pass);
  eq(r.shotExert,SW.pass.exert,'arm: a pass books its own');
  eq(r.shotPow,SW.pass.pow,'arm: and its own trim');
  C.shotDisarm(r);
  ok(!r.shotOn&&r.shotPow===1&&r.shotCtl===1,'disarm clears everything physics reads');
  C.shotArm(r,SW.shoot);C.shotConsume(r);
  ok(!r.shotOn,'ONE CONTACT SPENDS THE SHOT');
  r.shotTrack=2.6;C.shotArm(r,SW.shoot);C.shotReset(r);
  ok(!r.shotOn&&r.shotTrack===1,'reset clears arming and tracking');
  const f=rod({kickT:0.01,kickStyle:'shoot'});C.shotArm(f,SW.shoot);C.shotReset(f);
  ok(f.shotOn&&f.shotPow===SW.shoot.pow,'a shot in flight keeps its trims when the seat lets the rod go');
  for(const [st,cv] of [['pinPass',SW.pinPass],['snake',SW.snake]]){const g=rod({kickT:0.01,kickStyle:st});C.shotArm(g,cv);C.shotReset(g);
   ok(g.kickStyle===st&&g.shotOn&&g.shotPow===cv.pow,'...a pin pass or snake in flight keeps its own swing too: '+st);}
 }

 /* ===== 5. FIRING ===== */
 {const r=rod();rec.kicks.length=0;ctx.__pass=null;
  C.shotFire(r,false);
  let k=rec.kicks[0];
  ok(k&&k.style==='pass'&&k.curve===SW.pass&&k.pass===null,'A KICK IS THE PASS, with no mate ahead too (it leaves unaimed)');
  eq(k.pow,SW.pass.pow,'...armed with the pass trim');
  eq(k.ex,SW.pass.exert,'...and its stamina, booked before the swing');
  r.kickT=-1;rec.kicks.length=0;
  C.shotFire(r,true);
  k=rec.kicks[0];
  ok(k.style==='shoot'&&k.curve===SW.shoot&&k.on,'POWER + KICK IS THE SHOT, on swings.shoot itself');
  eq(k.pow,SW.shoot.pow,'...armed with the shot trim');
  eq(k.ex,SW.shoot.exert,'...and its stamina');
  rec.kicks.length=0;C.shotConsume(r);
  C.shotFire(r,true);
  ok(rec.kicks.length===0,'a swing already in flight cannot be re-fired');
  ok(!r.shotOn,'...nor re-armed');
  const ai=rod({idx:2});rec.kicks.length=0;
  ctx.kickRod(ai,'shoot',null);
  eq(rec.kicks[0].pow,SW.shoot.pow,'an AI shot (a bare kickRod) is the very same swing');
  // a real teammate 25 ahead, so shotPassPick walks live geometry: the point of it is WHICH receiver it refuses
  const mate=rod({idx:1,x:r.x+25,role:'ATT',baseZ:[0]}),aimWas=SW.passAssist.aim;
  ctx.rods.length=0;ctx.rods.push(r,mate);SW.passAssist.aim=true;   // the pick itself, whatever the shipped switch says
  const kick=shoot=>{r.kickT=-1;rec.kicks.length=0;C.shotFire(r,shoot);return rec.kicks[0];};
  k=kick(false);
  ok(k.style==='pass'&&k.pass&&k.pass.x===mate.x,'the pass is aimed at a teammate the ball can actually be turned toward');
  ok(kick(true).pass===null,'a shot is never aimed at a teammate');
  const far=Math.tan(SW.passAssist.bend*SW.passAssist.pick)*25+4;
  mate.offset=far;
  ok(kick(false).pass===null,'a receiver too far off-line is REFUSED ('+far.toFixed(1)+'u square)');
  mate.offset=Math.tan(SW.passAssist.bend*SW.passAssist.pick)*25-1;
  ok(!!kick(false).pass,'...while one just inside the budget still is');
  mate.offset=0;ctx.__clr=0;                       // every lane blocked
  k=kick(false);
  ok(k.style==='pass'&&k.pass===null,'no clear lane: still the pass, aimed at nobody');
  ctx.__clr=null;ctx.rods.length=0;SW.passAssist.aim=aimWas;
 }

 /* ===== 6. HOLDING POWER WINDS NOTHING UP ===== */
 {const r=rod(),s=seat();rec.kicks.length=0;C.cfg.padControlMode='classic';
  for(let i=0;i<90;i++)C.shotPadUpdate(1/60,pad(0,1,[2]),s,r,false);   // RT + X held for 1.5 s
  ok(rec.kicks.length===0,'RT + X held fires nothing');
  ok(!r.shotOn&&r.shotPow===1,'...and arms nothing: a contact meanwhile is an ordinary touch');
  ok(r.angle===0,'...and authors no pull-back');
  C.shotPadUpdate(1/60,pad(0,0),s,r,false);
  ok(rec.kicks.length===0,'letting go fires nothing either');
  for(let i=0;i<30;i++)C.shotPadUpdate(1/60,pad(1,1),s,r,true);       // Total Control chord
  ok(!r.shotOn&&rec.kicks.length===0,'Total Control: the chord banks nothing for a stick swing');
 }

 /* ===== 7. TOTAL CONTROL TRACKING ===== */
 {const r=rod(),s=seat();
  eq(C.shotTrackMult(rod()),1,'stick tracking is 1 with no trigger held');
  C.shotPadUpdate(1/60,pad(1,0),s,r,true);
  eq(r.shotTrack,MD.softTrack,'LT makes the rod HEAVY, so a flick cannot become a hard hit');
  C.shotPadUpdate(1/60,pad(0,1),s,r,true);
  eq(r.shotTrack,MD.hardTrack,'RT makes it SNAP, so your flick speed arrives intact');
  C.shotPadUpdate(1/60,pad(1,1),s,r,true);
  eq(r.shotTrack,1,'both held tracks normally');
  C.shotPadUpdate(1/60,pad(1,0),s,r,false);
  eq(r.shotTrack,1,'classic never bends the stick tracking');
 }

 /* ===== 8. THE SWEEP GUARD (the back pin's turn back) ===== */
 {const r=rod();
  ok(Math.abs(C.shotPullCap(r,0,-1.2)+1.2)<1e-9,'clear sweep returns the full target');
  ctx.__clip=true;eq(C.shotPullCap(r,0,-1.2),0,'clipped sweep returns the start angle');ctx.__clip=false;
 }

 /* ===== 9. SPRAY ===== */
 {const r=rod();r.shotOn=true;r.shotCtl=1;
  const b={v:{x:40,y:2,z:5}};const before=JSON.stringify(b.v);
  C.shotSpray(b,r);
  ok(JSON.stringify(b.v)===before,'full control sprays nothing at all');
  r.shotCtl=0;
  let maxDev=0,speedOK=true;
  for(let i=0;i<400;i++){
   const bb={v:{x:40,y:2,z:5}};const s0=Math.hypot(bb.v.x,bb.v.z),h0=Math.atan2(bb.v.z,bb.v.x);
   C.shotSpray(bb,r);
   const s1=Math.hypot(bb.v.x,bb.v.z);
   if(Math.abs(s1-s0)>1e-9)speedOK=false;
   let d=Math.atan2(bb.v.z,bb.v.x)-h0;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;
   maxDev=Math.max(maxDev,Math.abs(d));
   if(Math.abs(bb.v.y-2)>1e-12)speedOK=false;
  }
  ok(speedOK,'SPRAY IS A PURE HORIZONTAL ROTATION: it adds no energy and never touches v.y');
  ok(maxDev<=SW.spray+1e-9,'spray stays inside its configured bound');
  ok(maxDev>SW.spray*0.7,'...and actually reaches most of it over 400 draws');
  C.rngSeed(999);const a1={v:{x:40,y:0,z:0}};C.shotSpray(a1,r);
  C.rngSeed(999);const a2={v:{x:40,y:0,z:0}};C.shotSpray(a2,r);
  ok(a1.v.z===a2.v.z,'spray is SEEDED: the same seed sprays the same way');
  C.rngSeed(12345);
 }

 /* ===== 10. THE OFF SWITCH ===== */
 {const wasOn=SH.on;SH.on=false;
  const r=rod({shotOn:true,shotPow:2}),s=seat();
  C.shotPadUpdate(1/60,pad(0,1),s,r,false);
  ok(!r.shotOn,'shots off: the pad update RESETS and does nothing');
  eq(C.shotPadAxis(pad(0,1)),0,'shots off: the axis is flat');
  eq(C.shotTrackMult(rod({shotTrack:2.6})),1,'shots off: stick tracking is untouched');
  rec.kicks.length=0;const r2=rod();C.shotFire(r2,true);
  ok(rec.kicks[0].style==='shoot'&&rec.kicks[0].curve===SW.shoot&&rec.kicks[0].pow===SW.shoot.pow,
   'shots off: still pass / shoot');
  rec.kicks.length=0;const r3=rod();C.shotFire(r3,false);
  ok(rec.kicks[0].style==='pass'&&rec.kicks[0].pass===null,'shots off: the pass is never aimed');
  SH.on=wasOn;}

 return {pass,fail,fails:fails.slice()};
}

/* ---- mutations: one decision each, and the suite must NOTICE ---- */
const SRC=read('js/shots.js');
function mutate(find,repl,name){
 if(SRC.indexOf(find)<0)return{name,err:'anchor not found: the mutation has drifted off the source'};
 const m=SRC.split(find).join(repl);
 if(m===SRC)return{name,err:'mutant is identical to the source'};   // a no-op mutant scores a free point forever
 return{name,src:m};
}
const MUTS=[
 mutate('function shotAxis(lt,rt){return clamp(rt-lt,-1,1);}',
        'function shotAxis(lt,rt){return clamp(rt+lt,-1,1);}','the chord does not cancel'),
 mutate('return (o.pw>o.pwl&&o.pw<SHOTC.mod.powAt)||','return ','A never waits for RT, so a chord passes'),
 mutate("kickRod(r,shoot?'shoot':'pass',","kickRod(r,'pass',",'power + kick passes'),
 mutate('shotsOn()&&!shoot?shotPassTarget(r):null','shotsOn()?shotPassTarget(r):null','a shot is aimed at a teammate'),
 mutate("if(!(r.kickT>=0))shotDisarm(r);",'shotDisarm(r);','letting the rod go strips the shot in flight'),
 mutate("if(!(r.kickT>=0))shotDisarm(r);","if(!(r.kickT>=0))shotDisarm(r);else r.kickStyle='pass';",'letting the rod go swaps the swing in flight for a pass'),
 mutate('  if(clip)break;\n  best=a;','  best=a;','the sweep guard ignores sweepClips'),
 mutate('function shotConsume(r){if(r.shotOn)shotDisarm(r);}','function shotConsume(r){}','a swing applies to every contact, not one'),
 mutate(' const a=SWINGS.spray*(1-clamp(r.shotCtl,0,1));',
        ' const a=SWINGS.spray*clamp(r.shotCtl,0,1);','spray scales with control instead of against it'),
 mutate(' r.shotPow=SW?SW.pow:1;',' r.shotPow=1;','arming ignores the swing trim'),
 mutate('   if(bend>maxBend)continue;','   if(false)continue;',
        'the player passes at a receiver the assist could never turn the ball toward'),
 mutate(' if(r.kickT>=0)return;                       // a swing in flight',' if(r.kickT>=0){shotArm(r,SWINGS.shoot);return;}                       // a swing in flight','a swing already in flight can be re-armed'),
 mutate(' r.shotTrack=I.TC?shotAxisTrack(I.mt!=null?I.mt:I.m):1;',' r.shotTrack=shotAxisTrack(I.mt!=null?I.mt:I.m);','classic bends the stick tracking'),
];

/* ---- go ---- */
const base=run(SRC);
console.log('\n=== shots harness ===');
console.log('assertions: '+base.pass+' passed, '+base.fail+' failed');
if(base.fail){for(const f of base.fails)console.log('  FAIL  '+f);}
console.log('\n--- mutations (each must BREAK the suite) ---');
let mOK=0;
for(const m of MUTS){
 if(m.err){console.log('  BROKEN  '+m.name+' — '+m.err);continue;}
 let r;
 try{r=run(m.src);}catch(e){r={fail:99,pass:0};}
 if(r.fail>0){mOK++;console.log('  caught  ('+r.fail+' assertions)  '+m.name);}
 else console.log('  MISSED  '+m.name+' — the suite cannot tell');
}
console.log('\nmutations caught: '+mOK+'/'+MUTS.length);
process.exit(base.fail===0&&mOK===MUTS.length?0:1);
