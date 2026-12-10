// foot-exit harness. node tools/footexit-harness.js
// slices the real collideRod (physics.js) and footInside (core.js) and runs them on live CONFIG
// question: does a ball whose centre ends up inside the foot box leave through the nearest face (side, heel, toe, either kickDir) instead of always forward; each mutation must break an assertion
'use strict';
const fs=require('fs'),vm=require('vm');
const NL=String.fromCharCode(10);
const rd=f=>fs.readFileSync(f,'utf8').split(String.fromCharCode(13)+NL).join(NL);
const slice=(src,from,to)=>{const a=src.indexOf(from);if(a<0)throw new Error('slice miss: '+from);
 const b=to?src.indexOf(to,a):-1;return src.slice(a,b<0?src.length:b);};
const PH=rd('js/physics.js'),CO=rd('js/core.js');
const parts={
 core:CO,
 col:slice(PH,'function collideRod(','function ballBall('),
 cap:slice(PH,'function capSpeed(b,r,sweet,in2){',NL+'function collideRod('),
 side:slice(PH,'function sideTake(',NL+'function ballBall('),
 style:slice(rd('js/rods.js'),'function styleCfg(',NL+'function kickStyleCfg'),
 kstyle:slice(rd('js/rods.js'),'function kickStyleCfg(r){',NL+'function passFaceOK('),
 hold:slice(rd('js/rods.js'),'function holdCfg(r){',NL+'function kickRod('),
 hit:slice(rd('js/stats.js'),'function stHit(r){',NL),
 grip:slice(rd('js/stats.js'),'function stGrip(r){',NL),
 frac:slice(rd('js/stats.js'),'function stCapFrac(r){',NL)
};
parts.col=parts.col.slice(0,parts.col.indexOf(NL+'function sideTake('));
const stubs=[
"var S={time:0,eff:[{boost:-1,frozen:-1,big:-1},{boost:-1,frozen:-1,big:-1}],balls:[],lastTouch:-1,teamStats:null,shake:0};",
"var dbgLogRod=null;","var RNG={jit:function(){return 0.5;}};","var Au={kick:function(){}};",
"function aimAssist(){} function wallAssist(){} function passFaceOK(){return true;} function shotSpray(){} function boostSwing(){return false;}",
"function shotConsume(r){if(r.shotOn){r.shotOn=false;r.shotPow=1;r.shotCtl=1;}}",
"function momContact(){} function msContact(){} function dbgHit(){} function isUserRod(){return true;}",
"function makeBall(){return null;} function syncBall(){} function notice(){}",
"var SHOTC=CONFIG.shots;","var STC=CONFIG.stats;","function ST(r,k){return STC.base;}",
"function stFat(){return 1;} function stAccFrac(){return 0;}"
].join(NL);

function boot(mut){
 const g=Object.assign({},parts);
 if(mut){const before=g[mut.part];g[mut.part]=before.split(mut.from).join(mut.to);
  if(g[mut.part]===before)throw new Error('mutation is a no-op (anchor drifted): '+mut.from);}
 const ctx={console,Math,JSON,Date,Object,Array,Set,Map,parseFloat,parseInt,isNaN,localStorage:{getItem:()=>null,setItem:()=>{}}};
 ctx.globalThis=ctx;
 vm.runInNewContext([g.core,rd('js/config.js'),stubs,g.col,g.side,g.cap,g.style,g.kstyle,g.hold,g.hit,g.grip,g.frac,
  ';globalThis.X={CONFIG:CONFIG,BALL_TYPES:BALL_TYPES,collideRod:collideRod,footInside:footInside,ARM:ARM,FOOT_T:FOOT_T,ROD_H:ROD_H};'].join(NL),ctx);
 return ctx.X;
}

const mkRod=o=>Object.assign({idx:0,x:0,team:0,role:'MID',baseZ:[0],removedUntil:[0],offset:0,maxOff:20,trnHidden:false,
 angle:0,angVel:0,vz:0,kickT:-1,kickStyle:null,kickDir:1,cd:0,aiIQ:false,aimSweet:-1,kickHit:false,
 msSw:false,tcSpin:0,chg:-1,shotOn:false,shotPow:1,shotCtl:1,passTo:null,act:null,pinOn:false,pinPose:false,
 hold:{on:false,holdRest:0.01,holdGrip:0.6,carryMult:1},stats:null},o||{});

// a still ball put at box-local (lx down the leg, u toward the toe, lz along the rod); one collideRod; where it went and its velocity, box-local
function inside(X,lx,u,lz,o){
 const P=X.CONFIG.physics,r=mkRod(o),s=r.kickDir,sa=Math.sin(r.angle),ca=Math.cos(r.angle);
 const fx=r.x+sa*X.ARM*X.FOOT_T,fy=X.ROD_H-ca*X.ARM*X.FOOT_T,offx=P.footBoxOff.x,offy=P.footBoxOff.y*s;
 const bcx=fx+offx*sa+offy*ca,bcy=fy-offx*ca+offy*sa,ly=u*s;
 const b={m:{position:{x:bcx+lx*sa+ly*ca,y:bcy-lx*ca+ly*sa,z:lz}},v:{x:0,y:0,z:0},t:X.BALL_TYPES.classic,spin:0,didSplit:false,scored:false};
 const p0={x:b.m.position.x,y:b.m.position.y,z:b.m.position.z};
 X.collideRod(b,r);
 const p=b.m.position,dx=p.x-bcx,dy=p.y-bcy;
 return {du:(dx*ca+dy*sa)*s-u,dlx:(dx*sa-dy*ca)-lx,dz:p.z-lz,vx:b.v.x*s,vz:b.v.z,moved:Math.hypot(p.x-p0.x,p.y-p0.y,p.z-p0.z)};
}

function suite(X){
 const R=[],ok=(name,c,info)=>R.push({name,ok:!!c,info});
 const P=X.CONFIG.physics,B=P.footBox,reach=P.ballR*P.footBoxReach,near=(a,b,t)=>Math.abs(a-b)<=t,f2=v=>v.toFixed(3);
 const o=[0,0,0];
 // ---- footInside on its own ----------------------------------------------------------------------------
 ok('a point outside the section is not inside',X.footInside(0,B.y+0.5,0,1,B.z,o)<0);
 ok('a point past the z face is not inside',X.footInside(0,0,B.z+0.1,1,B.z,o)<0);
 let dp=X.footInside(0,0,B.z-0.2,1,B.z,o);
 ok('near the +z face: depth to it, normal +z',near(dp,0.2,1e-9)&&o[2]===1&&o[0]===0&&o[1]===0,'depth '+f2(dp)+' n '+o.join(','));
 dp=X.footInside(0,0,-(B.z-0.2),1,B.z,o);
 ok('near the -z face: normal -z',near(dp,0.2,1e-9)&&o[2]===-1);
 for(const s of [1,-1]){
  dp=X.footInside(0,-0.9*s,0,s,B.z,o);
  ok('kickDir '+s+': near the heel the normal points back (ly against kickDir)',dp>0&&dp<0.3&&o[1]*s<-0.9&&o[2]===0,'depth '+f2(dp)+' n '+o.map(f2).join(','));
  dp=X.footInside(0,0.9*s,0,s,B.z,o);
  ok('kickDir '+s+': near the toe the normal points forward',dp>0&&dp<0.3&&o[1]*s>0.9,'depth '+f2(dp)+' n '+o.map(f2).join(','));
 }
 dp=X.footInside(B.x-0.1,0,0,1,B.z,o);
 ok('near the sole: normal down the leg (+lx), depth 0.1',near(dp,0.1,1e-9)&&near(o[0],1,1e-9),'depth '+f2(dp)+' n '+o.map(f2).join(','));
 // ---- collideRod: a buried ball leaves by the nearest face, out to reach --------------------------------
 for(const s of [1,-1]){
  let q=inside(X,0,0,B.z-0.2,{kickDir:s});
  ok('kickDir '+s+': a ball buried by the side face goes out sideways to reach',near(q.dz,0.2+reach,1e-6)&&near(q.du,0,1e-6),'dz '+f2(q.dz)+' du '+f2(q.du));
  q=inside(X,0,-0.9,0,{kickDir:s});
  ok('kickDir '+s+': a ball buried by the heel goes out backward, not forward',q.du<-reach&&near(q.dz,0,1e-6),'du '+f2(q.du));
  q=inside(X,0,0.9,0,{kickDir:s});
  ok('kickDir '+s+': a ball buried by the toe goes out forward',q.du>reach&&near(q.dz,0,1e-6),'du '+f2(q.du));
 }
 let q=inside(X,0,0,B.z-0.2,{angle:0.6,kickDir:1});
 ok('a turned leg: a ball buried by the side face still goes out along z only',near(q.dz,0.2+reach,1e-6)&&q.moved<0.2+reach+1e-6,'dz '+f2(q.dz)+' moved '+f2(q.moved));
 for(const s of [1,-1]){
  const hd=X.footInside(0,-0.9*s,0,s,B.z,o);q=inside(X,0,-0.9,0,{angle:0.6*s,kickDir:s});
  ok('kickDir '+s+', a turned leg: a ball buried by the heel goes out through the heel face',near(q.moved,hd+reach,1e-6)&&q.du<-(hd+reach)*0.97,'du '+f2(q.du)+' moved '+f2(q.moved));
 }
 // ---- the velocity follows the face it left by ----------------------------------------------------------
 q=inside(X,0,0,B.z-0.2,{vz:30});
 ok('a man sliding into a ball buried by its side face pushes it along the rod',q.vz>5&&Math.abs(q.vx)<1e-6,'vz '+f2(q.vz)+' vx '+f2(q.vx));
 q=inside(X,0,0.8,0,{angVel:20,kickDir:1});
 ok('a leg turning forward through a ball buried by the toe kicks it forward',q.vx>5,'vx '+f2(q.vx));
 q=inside(X,0,-0.9,0,{angVel:20,kickDir:1});
 ok('...but one buried by the heel is not kicked forward',q.vx<=1e-6,'vx '+f2(q.vx));
 return R;
}

let bad=0,total=0;
for(const t of suite(boot())){total++;if(!t.ok){bad++;console.log('  FAIL  '+t.name+(t.info?'   ['+t.info+']':''));}else console.log('  ok    '+t.name+(t.info?'   ['+t.info+']':''));}
console.log('  '+(total-bad)+' passed, '+bad+' failed');

/* Mutations: each edits the REAL source and must fail at least one assertion above. */
const MUTS=[
 {n:'a buried ball always goes forward (the old fallback)',part:'col',from:'if(dep<0){nx=r.kickDir;',to:'if(true){nx=r.kickDir;'},
 {n:'the push ignores the depth',part:'col',from:'nz=on[2];d=-dep;',to:'nz=on[2];d=0;'},
 {n:'the normal is not turned to world space',part:'col',from:'nx=on[0]*sa+on[1]*ca;ny=-on[0]*ca+on[1]*sa;',to:'nx=on[1];ny=-on[0];'},
 {n:'the edge normals are not turned outward',part:'core',from:'if((mx-ax)*nx+(mu-au)*nu>0){nx=-nx;nu=-nu;}',to:''},
 {n:'the z faces are never nearest',part:'core',from:'let bd=bz-Math.abs(lz);',to:'let bd=1e18;'},
 {n:'the normal ignores kickDir',part:'core',from:'o[1]=nu*s;',to:'o[1]=nu;'},
 {n:'outside the section counts as inside',part:'core',from:'))return -1;',to:'))return 0.5;'}
];
let missed=0;
for(const m of MUTS){
 let broke;
 try{broke=suite(boot(m)).filter(t=>!t.ok).map(t=>t.name);}catch(e){console.log('  MUTATION ERROR '+m.n+': '+e.message);missed++;continue;}
 if(broke.length)console.log('  caught  '+m.n+'   ['+broke.length+' fail]');
 else{missed++;console.log('  MISSED  '+m.n);}
}
console.log('  '+(MUTS.length-missed)+' of '+MUTS.length+' mutations caught');
process.exit(bad||missed?1:0);
