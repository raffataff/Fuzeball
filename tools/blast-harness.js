// boost blast harness. node tools/blast-harness.js
// slices the real collideRod + manBlast (physics.js) and runs them on live CONFIG: a boosted strike stamps the ball with its rod; that ball arriving at the top of its speed square into another team's man
// shatters him and flies on through at powerups.blast.keep; under the speed, glancing, the striker's own rod or team, no stamp or the switch off, it is an ordinary contact; then mutations that must each break it
'use strict';
const fs=require('fs'),vm=require('vm');
const NL=String.fromCharCode(10);
const rd=f=>fs.readFileSync(f,'utf8').split(String.fromCharCode(13)+NL).join(NL);
const slice=(src,from,to)=>{const a=src.indexOf(from);if(a<0)throw new Error('slice miss: '+from);
 const b=to?src.indexOf(to,a):-1;return src.slice(a,b<0?src.length:b);};
const PHYS=rd('js/physics.js');

const STUBS=[
"var S={time:0,eff:[{boost:-1,frozen:-1,big:-1},{boost:-1,frozen:-1,big:-1}],balls:[],lastTouch:-1,teamStats:null,shake:0};",
"var dbgLogRod=null;",
"var RNG={jit:function(){return 0.5;}};",
"var Au={kick:function(){}};",
"var LOG={frac:[],fx:[],note:[],rel:[]};",
"function spawnFracture(r,i){LOG.frac.push([r,i]);} function boostBlast(b,r,i){LOG.fx.push([r,i]);} function notice(t){LOG.note.push(t);}",
"function pinRelease(r,ext){LOG.rel.push(ext);r.pinB=null;}",
"function aimAssist(){} function wallAssist(){} function passFaceOK(){return true;} function shotSpray(){}",
"function shotConsume(r){if(r.shotOn){r.shotOn=false;r.shotPow=1;r.shotCtl=1;}}",
"function momContact(){} function msContact(){} function dbgHit(){} function isUserRod(){return false;}",
"function makeBall(){return null;} function syncBall(){} function fireCharge(){}",
"var STC=CONFIG.stats;function ST(r,k){return STC.base;} function stFat(){return 1;} function stAccFrac(){return 0;}"
].join(NL);

function boot(phys){
 const real=[
  slice(phys,'function manBlast(',NL+'// boost powers only a strike:'),
  slice(phys,'function boostSwing(',NL+'function collideRod('),
  slice(phys,'function collideRod(','function ballBall('),
  slice(phys,'function capSpeed(b,r,sweet,in2){',NL+'// a snake leaves low'),
  slice(rd('js/rods.js'),'function styleCfg(',NL+'function kickStyleCfg'),
  slice(rd('js/rods.js'),'function kickStyleCfg(r){',NL+'function passFaceOK('),
  slice(rd('js/rods.js'),'function holdCfg(r){',NL+'function kickRod('),
  slice(rd('js/stats.js'),'function stHit(r){',NL),
  slice(rd('js/stats.js'),'function stGrip(r){',NL),
  slice(rd('js/stats.js'),'function stCapFrac(r){',NL)
 ].join(NL);
 const ctx={console,Math,JSON,Date,Object,Array,Set,Map,parseFloat,parseInt,isNaN,localStorage:{getItem:()=>null,setItem:()=>{}}};
 ctx.globalThis=ctx;
 vm.runInNewContext([rd('js/core.js'),rd('js/config.js'),STUBS,real,
  ';globalThis.X={CONFIG:CONFIG,PWR:PWR,BALL_TYPES:BALL_TYPES,S:S,LOG:LOG,collideRod:collideRod,manBlast:manBlast};'].join(NL),ctx);
 if(!ctx.X||!ctx.X.CONFIG)throw new Error('export line did not run');
 return ctx.X;
}

let pass=0,fail=0;const fails=[];
const ok=(c,m)=>{if(c)pass++;else{fail++;fails.push(m);}};

function suite(X){
 const P=X.CONFIG.physics,B=X.PWR.blast,HZ=X.CONFIG.sim.hz,MV=X.BALL_TYPES.classic.maxV;
 const rod=(team,o)=>Object.assign({idx:team?5:2,x:0,team,role:'MID',baseZ:[0],removedUntil:[0],offset:0,maxOff:20,trnHidden:false,angle:0,angVel:0,vz:0,kickT:-1,kickStyle:null,
  kickDir:team===0?1:-1,cd:0,aimSweet:-1,kickHit:false,tcSpin:0,shotOn:false,shotPow:1,shotCtl:1,act:null,pinB:null,padAngleOn:false,pinMag:null,
  hold:{on:false,holdRest:X.CONFIG.kick.rest,holdGrip:X.CONFIG.kick.grip,carryMult:1,sideRest:X.CONFIG.kick.sideRest},stats:null},o||{});
 const reset=()=>{X.S.time=10;X.S.eff[0].boost=X.S.eff[1].boost=-1;X.LOG.frac.length=X.LOG.fx.length=X.LOG.note.length=X.LOG.rel.length=0;};
 // a ball flying along x at the man (z offset dz, heading tilted ang rad off the line), stamped by striker s; stepped through the rod at the sim's rate in 8 substeps
 function fly(sp,o){
  o=o||{};reset();
  const r=o.rod||rod(1),s=o.s===undefined?rod(0,{x:-30}):o.s,ang=o.ang||0;
  const b={m:{position:{x:-10,y:o.y||P.ballR,z:(o.dz||0)-Math.tan(ang)*10}},v:{x:sp*Math.cos(ang),y:0,z:sp*Math.sin(ang)},t:X.BALL_TYPES.classic,spin:0,didSplit:false,scored:false,bstR:s};
  let hit=false,arrive=0;const h=1/HZ/8;
  for(let i=0;i<4000&&b.m.position.x<10&&b.m.position.x>-12;i++){
   const v0=Math.hypot(b.v.x,b.v.y,b.v.z);X.collideRod(b,r);
   if(!hit&&Math.abs(Math.hypot(b.v.x,b.v.y,b.v.z)-v0)>1e-6){hit=true;arrive=v0;}
   b.m.position.x+=b.v.x*h;b.m.position.z+=b.v.z*h;
  }
  return {r,b,gone:r.removedUntil[0]>X.S.time,out:Math.hypot(b.v.x,b.v.y,b.v.z),arrive,vx:b.v.x};
 }

 // --- the blast ---
 ok(B.on&&B.at>0.9&&B.at<1&&B.keep<1,'the blast ships on, near the top of the speed, and the ball loses some going through');
 let o=fly(MV*0.98);
 ok(o.gone,'a stamped ball at 98% of maxV square into the man: he is gone');
 ok(Math.abs(o.r.removedUntil[0]-(X.S.time+B.out))<1e-9,'for powerups.blast.out seconds');
 ok(X.LOG.frac.length===1&&X.LOG.fx.length===1&&X.LOG.note.length===1&&X.LOG.note[0]===B.label,'he shatters once, with the effect and the notice');
 ok(o.vx>0&&Math.abs(o.out-o.arrive*B.keep)<1e-6,'the ball flies on through at keep of its speed');
 ok(o.b.m.position.x>=10,'and out the far side');
 o=fly(MV*0.98,{y:5.8});
 ok(o.gone&&o.vx>0,'into his leg above the boot: the same');
 o=fly(MV*0.9);
 ok(!o.gone&&X.LOG.frac.length===0&&o.vx<MV*0.9*0.5,'under the speed: an ordinary contact, the man stays and stops it');
 o=fly(MV*0.98,{s:null});
 ok(!o.gone,'no boosted striker stamped: no blast');
 const own=rod(1,{x:-30});o=fly(MV*0.98,{s:own});
 ok(!o.gone,'the striker\'s own team: no blast');
 B.own=true;o=fly(MV*0.98,{s:rod(1,{x:-30})});B.own=false;
 ok(o.gone,'unless blast.own');
 const self=rod(1);B.own=true;o=fly(MV*0.98,{rod:self,s:self});B.own=false;
 ok(!o.gone,'the striker\'s own rod: no blast, even with blast.own');
 B.on=false;o=fly(MV*0.98);B.on=true;
 ok(!o.gone,'blast.on false: no blast');
 o=fly(MV*0.98,{rod:rod(1,{removedUntil:[0],pinB:{pinMan:0}})});
 ok(o.gone&&X.LOG.rel.length===1&&X.LOG.rel[0]===true&&o.r.pinB===null,'a man holding a ball lets it go as he shatters');

 // --- square on: manBlast's own test ---
 const mb=(nx,nz,sp)=>{reset();const r=rod(1),b={v:{x:sp,y:0,z:0},t:X.BALL_TYPES.classic,bstR:rod(0,{x:-30})};return X.manBlast(b,r,0,nx,0,nz);};
 const c=Math.cos(Math.acos(B.straight)-0.05),s2=Math.sin(Math.acos(B.straight)-0.05),c2=Math.cos(Math.acos(B.straight)+0.05),s3=Math.sin(Math.acos(B.straight)+0.05);
 ok(mb(-1,0,MV*0.97)===true,'square on: blast');
 ok(mb(-c,s2,MV*0.97)===true,'just inside blast.straight: blast');
 ok(mb(-c2,s3,MV*0.97)===false,'just outside it (a glancing touch): no blast');
 ok(mb(1,0,MV*0.97)===false,'a ball going away from the man: no blast');
 ok(mb(-1,0,MV*B.at*0.999)===false&&mb(-1,0,MV*B.at*1.001)===true,'the line is exactly blast.at of the ball\'s maxV');
 {reset();const r=rod(1),b={v:{x:MV*0.97,y:0,z:0},t:X.BALL_TYPES.cannon,bstR:rod(0,{x:-30})};ok(X.manBlast(b,r,0,-1,0,0)===(MV*0.97>=B.at*X.BALL_TYPES.cannon.maxV),'it reads the ball\'s own maxV');}

 // --- the stamp ---
 const strike=(boost,o2)=>{reset();X.S.eff[0].boost=boost?99:-1;const r=rod(0,Object.assign({angle:0.05,angVel:20,kickT:0.02},o2||{}));
  const b={m:{position:{x:P.footBoxOff.y+0.9,y:P.ballR,z:0}},v:{x:o2&&o2.bv||0,y:0,z:0},t:X.BALL_TYPES.classic,spin:0,didSplit:false,scored:false,bstR:o2&&o2.prev||null};X.collideRod(b,r);return {b,r};};
 let t=strike(true);
 ok(t.b.bstR===t.r,'a boosted strike stamps the ball with its rod');
 t=strike(false);
 ok(t.b.bstR===null,'an unboosted one does not');
 t=strike(false,{prev:rod(1)});
 ok(t.b.bstR===null,'and any later touch clears the stamp');
 t=strike(true,{angVel:0,kickT:-1,angle:0,bv:-30});
 ok(t.b.bstR===null,'a boosted rod\'s touch that is no strike does not stamp');
 {reset();X.S.eff[0].boost=99;const r=rod(0,{angle:0.05,angVel:20,kickT:0.02});
  const b={m:{position:{x:-(P.prad+P.ballR)+0.1,y:5.8,z:0}},v:{x:60,y:0,z:0},t:X.BALL_TYPES.classic,spin:0,didSplit:false,scored:false,bstR:null};
  X.collideRod(b,r);
  ok(b.v.x!==60&&b.bstR===r,'the leg capsule stamps the same way');}
}

function run(phys){const X=boot(phys);pass=0;fail=0;fails.length=0;try{suite(X);}catch(e){fail++;fails.push('threw: '+e.message);}return {pass,fail,fails:fails.slice()};}
const base=run(PHYS);
console.log('blast harness: '+base.pass+' assertions, '+base.fail+' failing');
for(const f of base.fails)console.log('  FAIL '+f);

function mutate(from,to,label){
 if(!PHYS.includes(from)||from===to){console.log('  MUTATION ANCHOR DRIFTED: '+label);return {broke:false,drift:true};}
 let r;try{r=run(PHYS.replace(from,to));}catch(e){return {broke:true};}
 return {broke:r.fail>base.fail};
}
const MUT=[
 ['if(sp<B.at*b.t.maxV||','if(','any speed blasts'],
 ['||-(v.x*nx+v.y*ny+v.z*nz)<B.straight*sp)return false;',')return false;','a glancing touch blasts'],
 ['if(!B.on||s===r||(!B.own&&s.team===r.team))return false;','if(!B.on||s===r)return false;','the striker\'s team blasts its own men'],
 ['if(!B.on||s===r||(!B.own&&s.team===r.team))return false;','if(!B.on||(!B.own&&s.team===r.team))return false;','the striker blasts its own rod'],
 ['if(!B.on||s===r||(!B.own&&s.team===r.team))return false;','if(s===r||(!B.own&&s.team===r.team))return false;','the switch is ignored'],
 ['r.removedUntil[i]=S.time+B.out;','','the man stays'],
 ['v.x*=B.keep;v.y*=B.keep;v.z*=B.keep;','','the ball loses nothing'],
 ['if(r.pinB&&r.pinB.pinMan===i)pinRelease(r,true);','','a shattered man keeps his ball'],
 ['if(typeof spawnFracture===\'function\')spawnFracture(r,i);','','no shatter'],
 ['if(b.bstR&&manBlast(b,r,i,nx,ny,nz))continue;   // a top-speed','if(false)continue;   // a top-speed','the foot box never blasts'],
 ['    b.bstR=!trapping&&S.eff[r.team].boost>S.time&&boostSwing(r)?r:null;   // the boosted striker it leaves (manBlast)','    ','the foot never stamps'],
 ['    b.bstR=!trapping&&S.eff[r.team].boost>S.time&&boostSwing(r)?r:null;   // the boosted striker it leaves (manBlast)','    b.bstR=!trapping&&S.eff[r.team].boost>S.time&&boostSwing(r)?r:b.bstR;','a later touch keeps the stamp'],
 ['    b.bstR=!trapping&&S.eff[r.team].boost>S.time&&boostSwing(r)?r:null;   // the boosted striker it leaves (manBlast)','    b.bstR=!trapping&&S.eff[r.team].boost>S.time?r:null;','any boosted touch stamps'],
 ['   b.bstR=!trapping&&S.eff[r.team].boost>S.time&&boostSwing(r)?r:null;\n','   \n','the leg never stamps'],
 ['  if(b.bstR&&manBlast(b,r,i,nx,ny,nz))continue;\n','\n','the leg never blasts'],
];
let survived=0;
for(const [a,b,label] of MUT){const m=mutate(a,b,label);if(!m.broke){survived++;console.log('  SURVIVED: '+label+(m.drift?' (anchor)':''));}}
console.log('mutations: '+(MUT.length-survived)+'/'+MUT.length+' caught');
process.exit(base.fail||survived?1:0);
