// rounded-toe harness. node tools/toeround-harness.js
// slices the real collideRod (physics.js) and runs it with core.js on live CONFIG
// question: with CONFIG.physics.footRound on, does a ball off the foot's centre leave at an angle that builds smoothly from the middle to the edge (either kickDir), while a centred ball is met exactly where the flat face met it; each mutation must break an assertion
'use strict';
const fs=require('fs'),vm=require('vm');
const NL=String.fromCharCode(10);
const rd=f=>fs.readFileSync(f,'utf8').split(String.fromCharCode(13)+NL).join(NL);
const slice=(src,from,to)=>{const a=src.indexOf(from);if(a<0)throw new Error('slice miss: '+from);
 const b=to?src.indexOf(to,a):-1;return src.slice(a,b<0?src.length:b);};
const PH=rd('js/physics.js');
const parts={
 core:rd('js/core.js'),
 col:slice(PH,'function collideRod(',NL+'function sideTake('),
 side:slice(PH,'function sideTake(',NL+'function ballBall('),
 cap:slice(PH,'function capSpeed(b,r,sweet,in2){',NL+'function collideRod('),
 style:slice(rd('js/rods.js'),'function styleCfg(',NL+'function kickStyleCfg'),
 kstyle:slice(rd('js/rods.js'),'function kickStyleCfg(r){',NL+'function passFaceOK('),
 hold:slice(rd('js/rods.js'),'function holdCfg(r){',NL+'function kickRod('),
 hit:slice(rd('js/stats.js'),'function stHit(r){',NL),
 grip:slice(rd('js/stats.js'),'function stGrip(r){',NL),
 frac:slice(rd('js/stats.js'),'function stCapFrac(r){',NL)
};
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
  ';globalThis.X={CONFIG:CONFIG,BALL_TYPES:BALL_TYPES,collideRod:collideRod,footInside:footInside,footQuad:footQuad,footToe:footToe,ARM:ARM,FOOT_T:FOOT_T,ROD_H:ROD_H};'].join(NL),ctx);
 return ctx.X;
}

const mkRod=o=>Object.assign({idx:0,x:0,team:0,role:'MID',baseZ:[0],removedUntil:[0],offset:0,maxOff:20,trnHidden:false,
 angle:0,angVel:0,vz:0,kickT:-1,kickStyle:null,kickDir:1,cd:0,aiIQ:false,aimSweet:-1,kickHit:false,
 msSw:false,tcSpin:0,chg:-1,shotOn:false,shotPow:1,shotCtl:1,passTo:null,act:null,pinOn:false,pinPose:false,
 hold:{on:false,holdRest:0.01,holdGrip:0.6,carryMult:1},stats:null},o||{});

// a ball rolled at 60 u/s straight at a still foot, dz off the man's centre: its heading after (deg, + = toward +z) and how near the rod it came (dir-relative x)
function roll(X,dz,s){
 const P=X.CONFIG.physics,r=mkRod({kickDir:s});
 const b={m:{position:{x:s*12,y:P.ballR,z:dz}},v:{x:-60*s,y:0,z:0},t:X.BALL_TYPES.classic,spin:0,didSplit:false,scored:false};
 const dt=1/960;let touched=false,minX=1e9;
 for(let i=0;i<4000;i++){
  const vx=b.v.x,vz=b.v.z;X.collideRod(b,r);
  if(b.v.x!==vx||b.v.z!==vz)touched=true;
  b.m.position.x+=b.v.x*dt;b.m.position.z+=b.v.z*dt;minX=Math.min(minX,b.m.position.x*s);
  if(touched&&b.v.x*s>0&&b.m.position.x*s>8)break;
 }
 return {touched,a:Math.atan2(b.v.z,b.v.x*s)*180/Math.PI,minX};
}
// a still ball dz off the man's centre, 3.3 ahead of the rod on the pitch; the leg swings forward through it at 25 rad/s: its heading after (deg, + = toward +z)
function swing(X,dz,s){
 const P=X.CONFIG.physics,r=mkRod({kickDir:s,angle:-0.3*s,angVel:25*s});
 const b={m:{position:{x:s*3.3,y:P.ballR,z:dz}},v:{x:0,y:0,z:0},t:X.BALL_TYPES.classic,spin:0,didSplit:false,scored:false};
 const dt=1/1920;let touched=false;
 for(let i=0;i<2000&&r.angle*s<0.9;i++){
  r.angle+=r.angVel*dt;const vx=b.v.x,vz=b.v.z;X.collideRod(b,r);
  if(b.v.x!==vx||b.v.z!==vz)touched=true;
  b.m.position.x+=b.v.x*dt;b.m.position.z+=b.v.z*dt;b.m.position.y=P.ballR;b.v.y=0;
 }
 return {touched,a:Math.atan2(b.v.z,b.v.x*s)*180/Math.PI,sp:Math.hypot(b.v.x,b.v.z)};
}
// a still ball put at box-local (lx, u toe-ward, lz), one collideRod: how far it moved, box-local
function put(X,lx,u,lz,s){
 const P=X.CONFIG.physics,r=mkRod({kickDir:s}),sa=0,ca=1;
 const fx=r.x,fy=X.ROD_H-X.ARM*X.FOOT_T,bcx=fx+P.footBoxOff.y*s,bcy=fy-P.footBoxOff.x,ly=u*s;
 const b={m:{position:{x:bcx+ly,y:bcy-lx,z:lz}},v:{x:0,y:0,z:0},t:X.BALL_TYPES.classic,spin:0,didSplit:false,scored:false};
 X.collideRod(b,r);const p=b.m.position;
 return {du:(p.x-bcx)*s-u,dz:p.z-lz,moved:Math.hypot(p.x-bcx-ly,p.y-bcy+lx,p.z-lz)};
}

function suite(X,log){
 const R=[],ok=(name,c,info)=>R.push({name,ok:!!c,info});
 const P=X.CONFIG.physics,FR=P.footRound,B=P.footBox,reach=P.ballR*P.footBoxReach,f2=v=>v.toFixed(2);
 ok('footRound exists, on, sag a positive number',FR&&FR.on===true&&FR.sag>0,JSON.stringify(FR));
 const on=()=>{FR.on=true;},off=()=>{FR.on=false;};
 for(const s of [1,-1]){
  const tag='kickDir '+s+': ';
  off();const f0=roll(X,0,s),f10=roll(X,1.0,s),g0=swing(X,0,s),g5=swing(X,0.5,s);on();
  const r0=roll(X,0,s),r10=roll(X,1.0,s),w0=swing(X,0,s),w5=swing(X,0.5,s),wm5=swing(X,-0.5,s);
  ok(tag+'a centred ball leaves straight, rounded or flat',Math.abs(w0.a)<0.1&&Math.abs(g0.a)<0.1,'on '+f2(w0.a)+' off '+f2(g0.a));
  ok(tag+'...as fast as off the flat face',Math.abs(w0.sp-g0.sp)<1e-6,'on '+f2(w0.sp)+' off '+f2(g0.sp));
  ok(tag+'...and the rounded toe stops a rolled ball exactly where the flat face did',Math.abs(r0.minX-f0.minX)<1e-6,'on '+r0.minX.toFixed(4)+' off '+f0.minX.toFixed(4));
  ok(tag+'flat: a ball 0.5 off centre leaves straight',Math.abs(g5.a)<0.5,f2(g5.a)+' deg');
  ok(tag+'rounded: a ball 0.5 off centre leaves angled away from the middle',w5.a>1,f2(w5.a)+' deg');
  ok(tag+'rounded: mirrored, -0.5 leaves the other way',Math.abs(wm5.a+w5.a)<1e-6,f2(wm5.a)+' vs '+f2(w5.a));
  ok(tag+'rounded: a rolled ball at the corner (1.0) gets nearer the rod than on the flat face',r10.minX<f10.minX-0.1,'on '+f2(r10.minX)+' off '+f2(f10.minX));
  off();const f15=roll(X,1.5,s),f23=roll(X,2.3,s);on();const r15=roll(X,1.5,s),r23=roll(X,2.3,s);
  ok(tag+'rounded: one past the corner (1.5) meets the arc, nearer than the flat corner',r15.minX<f15.minX-0.2,'on '+f2(r15.minX)+' off '+f2(f15.minX));
  ok(tag+'rounded: one far past it (2.3) meets the crease, sag back',r23.minX<f23.minX-0.2,'on '+f2(r23.minX)+' off '+f2(f23.minX));
  const zs=[],as=[],fs=[];for(let z=0;z<=2.6;z+=0.1){const q=swing(X,z,s);if(!q.touched)break;zs.push(z);as.push(q.a);}
  off();for(const z of zs)fs.push(swing(X,z,s).a);on();
  let mono=true,jump=0,wider=true;for(let i=1;i<as.length;i++){if(zs[i]<=2.0+1e-9&&as[i]<as[i-1]-1e-9)mono=false;jump=Math.max(jump,as[i]-as[i-1]);if(zs[i]<=B.z+1e-9&&as[i]<=fs[i]+0.2)wider=false;}
  if(log&&s===1){console.log('   offset  '+zs.map(z=>z.toFixed(1).padStart(5)).join(''));console.log('   round   '+as.map(a=>a.toFixed(1).padStart(5)).join(''));console.log('   flat    '+fs.map(a=>a.toFixed(1).padStart(5)).join(''));}
  ok(tag+'rounded: the heading only grows from the middle out to 2.0 off',mono&&as.length>15,as.length+' touches');
  ok(tag+'rounded: every offset on the face (0.1..footBox.z) leaves wider than flat',wider);
  ok(tag+'rounded: no step of 0.1 turns it more than 12 deg',jump<12,'largest step '+f2(jump));
  // the sliver the arc cut off the box: a ball centred there is outside the foot, pushed out a little, sideways and forward
  const q=X.footQuad(),uT=(q[3]+q[5])/2,T=X.footToe(B.z),zz=1.0,rz=T.R-Math.sqrt(T.R*T.R-zz*zz);
  const sv=put(X,0,uT-rz*0.3,zz,s);
  ok(tag+'a ball centred in the cut-off sliver is outside: pushed out less than reach, to +z and forward',sv.moved<reach&&sv.dz>0&&sv.du>0,'moved '+f2(sv.moved)+' dz '+f2(sv.dz)+' du '+f2(sv.du));
  const o=[0,0,0],dp=X.footInside(0,(uT-0.1)*s,0.6,s,B.z,o);
  ok(tag+'a ball buried near the toe off centre leaves along the arc (toe-ward and to +z)',dp>0&&o[1]*s>0.5&&o[2]>0.1,'n '+o.map(f2).join(','));
 }
 on();return R;
}

let bad=0,total=0;
for(const t of suite(boot(),true)){total++;if(!t.ok){bad++;console.log('  FAIL  '+t.name+(t.info?'   ['+t.info+']':''));}else console.log('  ok    '+t.name+(t.info?'   ['+t.info+']':''));}
console.log('  '+(total-bad)+' passed, '+bad+' failed');

/* Mutations: each edits the REAL source and must fail at least one assertion above. */
const MUTS=[
 {n:'collideRod never uses the rounded toe',part:'col',from:'if(TOE.on&&footToeOut(',to:'if(false&&footToeOut('},
 {n:'the toe point ignores kickDir',part:'col',from:'cly=tc[1]*r.kickDir;',to:'cly=tc[1];'},
 {n:'the arc bends the wrong way along the rod',part:'core',from:'zc=lz/dist*T.R;',to:'zc=-lz/dist*T.R;'},
 {n:'the corners are not cut back',part:'core',from:'tc=-T.sag;zc=',to:'tc=0;zc='},
 {n:'the arc is centred on the face (no curve)',part:'core',from:'ct=px*T.nx+pu*T.nu+T.R,',to:'ct=px*T.nx+pu*T.nu+1e6,'},
 {n:'the sliver test ignores z',part:'core',from:'return t>-(T.R-Math.sqrt(T.R*T.R-z*z));',to:'return t>0;'},
 {n:'footInside keeps the flat toe',part:'core',from:'if(i===2&&T.on){',to:'if(false){'},
 {n:'the switch is ignored',part:'core',from:'T.on=!!(FR&&FR.on&&',to:'T.on=!!(FR&&'}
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
