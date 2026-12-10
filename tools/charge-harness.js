// fireball charge harness. node tools/charge-harness.js
// slices the real fireCharge / chargeUpdate (balls.js) and collideRod / capSpeed (physics.js) and runs them on live CONFIG: a cold fireball warms by touches (one a man per `gap`, harder touches more),
// lights at full with a surge (never past maxV), burns `burn` s then goes out, drains when left alone, is struck harder alight; a held contact charges nothing; then mutations that must each break it
'use strict';
const fs=require('fs'),vm=require('vm');
const NL=String.fromCharCode(10);
const rd=f=>fs.readFileSync(f,'utf8').split(String.fromCharCode(13)+NL).join(NL);
const slice=(src,from,to)=>{const a=src.indexOf(from);if(a<0)throw new Error('slice miss: '+from);
 const b=to?src.indexOf(to,a):-1;return src.slice(a,b<0?src.length:b);};
const BALLS=rd('js/balls.js'),PHYS=rd('js/physics.js');

const STUBS=[
"var S={time:0,eff:[{boost:-1,frozen:-1,big:-1},{boost:-1,frozen:-1,big:-1}],balls:[],lastTouch:-1,teamStats:null,shake:0};",
"var dbgLogRod=null;",
"var RNG={jit:function(){return 0.5;}};",
"var LOG={note:[],au:[]};",
"var Au={kick:function(){},play:function(id,o){LOG.au.push(id);return false;}};",
"function notice(t){LOG.note.push(t);}",
"function aimAssist(){} function wallAssist(){} function passFaceOK(){return true;} function shotSpray(){}",
"function shotConsume(r){if(r.shotOn){r.shotOn=false;r.shotPow=1;r.shotCtl=1;}}",
"function momContact(){} function msContact(){} function dbgHit(){} function isUserRod(){return false;}",
"function makeBall(){return null;} function syncBall(){} function manBlast(){return false;}",
"var STC=CONFIG.stats;function ST(r,k){return STC.base;} function stFat(){return 1;} function stAccFrac(){return 0;}"
].join(NL);

function boot(balls,phys){
 const real=[
  slice(balls,'function fireCharge(',NL+'function cannonballUpdate('),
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
 const ctx={console,Math,JSON,Date,Object,Array,Set,Map,parseFloat,parseInt,isNaN,Infinity,localStorage:{getItem:()=>null,setItem:()=>{}}};
 ctx.globalThis=ctx;
 vm.runInNewContext([rd('js/core.js'),rd('js/config.js'),STUBS,real,
  ';globalThis.X={CONFIG:CONFIG,BALL_TYPES:BALL_TYPES,S:S,LOG:LOG,fireCharge:fireCharge,chargeUpdate:chargeUpdate,collideRod:collideRod,capSpeed:capSpeed};'].join(NL),ctx);
 if(!ctx.X||!ctx.X.CONFIG)throw new Error('export line did not run');
 return ctx.X;
}

let pass=0,fail=0;const fails=[];
const ok=(c,m)=>{if(c)pass++;else{fail++;fails.push(m);}};
const near=(a,b,e)=>Math.abs(a-b)<=(e===undefined?1e-9:e);

function suite(X){
 const T=X.BALL_TYPES.fire,C=T.charge,P=X.CONFIG.physics,HZ=X.CONFIG.sim.hz;
 const ball=(o)=>Object.assign({m:{position:{x:0,y:P.ballR,z:0}},v:{x:0,y:0,z:0},t:T,key:'fire',spin:0,didSplit:false,scored:false,fz:0,fcK:-1,fcT:0,fzT:0,bstR:null},o||{});
 const rod=(idx,o)=>Object.assign({idx,x:0,team:0,role:'MID',baseZ:[0],removedUntil:[0],offset:0,maxOff:20,trnHidden:false,angle:0,angVel:0,vz:0,kickT:-1,kickStyle:null,kickDir:1,cd:0,
  aimSweet:-1,kickHit:false,tcSpin:0,shotOn:false,shotPow:1,shotCtl:1,act:null,pinB:null,padAngleOn:false,pinMag:null,stats:null,
  hold:{on:false,holdRest:X.CONFIG.kick.rest,holdGrip:X.CONFIG.kick.grip,carryMult:1,sideRest:X.CONFIG.kick.sideRest}},o||{});
 const reset=()=>{X.S.time=5;X.S.balls.length=0;X.LOG.note.length=0;X.LOG.au.length=0;};

 ok(C&&!X.BALL_TYPES.classic.charge,'the fireball charges; a classic ball has no charge block');

 // --- a touch ---
 reset();let b=ball(),r=rod(3);
 X.fireCharge(b,r,0,20);
 ok(near(b.fz,C.per+20*C.perV),'a touch adds per + dv x perV');
 const f1=b.fz;X.S.time+=C.gap*0.5;X.fireCharge(b,r,0,20);
 ok(b.fz===f1,'the same man again inside gap adds nothing (one a touch, not a substep)');
 X.fireCharge(b,r,1,20);
 ok(near(b.fz,f1*2),'his neighbour at once does (a tic-tac between two men counts every touch)');
 X.S.time+=C.gap*1.1;X.fireCharge(b,r,1,20);
 ok(near(b.fz,f1*3),'and the same man past gap does');
 const hard=ball(),soft=ball();X.fireCharge(hard,rod(4),0,200);X.fireCharge(soft,rod(4),0,20);
 ok(hard.fz>soft.fz,'a harder touch charges more');
 const nTic=Math.ceil(1/(C.per+25*C.perV)),nStrike=Math.ceil(1/(C.per+200*C.perV));
 ok(nTic>=6&&nTic<=14&&nStrike>=3&&nStrike<=6,'about '+nTic+' tic-tac touches or '+nStrike+' strikes light it');

 // --- it lights ---
 reset();b=ball({fz:0.99,v:{x:100,y:0,z:0}});
 X.fireCharge(b,rod(2),0,50);
 ok(b.fz===1,'full: alight');
 ok(near(b.v.x,100*C.surge,1e-9),'the touch that lights it surges its speed by charge.surge');
 ok(near(b.fzT,X.S.time+C.burn),'it burns charge.burn seconds');
 ok(X.LOG.note.length===1&&X.LOG.note[0]===C.label&&X.LOG.au[0]==='fire_ignite','with the notice and its sound');
 const fast=ball({fz:0.99,v:{x:T.maxV*0.95,y:0,z:0}});X.fireCharge(fast,rod(2),0,50);
 ok(near(Math.hypot(fast.v.x,fast.v.y,fast.v.z),T.maxV,1e-9),'never surged past maxV');
 const sp0=b.v.x,n0=X.LOG.note.length;X.S.time+=1;X.fireCharge(b,rod(5),0,200);
 ok(b.fz===1&&b.v.x===sp0&&X.LOG.note.length===n0,'alight, touches change nothing (no second surge)');

 // --- over time ---
 reset();b=ball({fz:1,fzT:X.S.time+C.burn});X.S.balls.push(b);
 for(let t=0;t<C.burn-0.1;t+=1/HZ){X.S.time+=1/HZ;X.chargeUpdate(1/HZ);}
 ok(b.fz===1,'it stays alight through its burn');
 for(let t=0;t<0.2;t+=1/HZ){X.S.time+=1/HZ;X.chargeUpdate(1/HZ);}
 ok(b.fz===0&&b.fcK===-1,'then goes out, cold, to charge again');
 reset();b=ball({fz:1,fzT:Infinity});X.S.balls.push(b);X.S.time+=1000;X.chargeUpdate(1/HZ);
 ok(b.fz===1,'burn 0 (fzT Infinity) burns until it leaves play');
 reset();b=ball({fz:0.5,fcT:X.S.time});X.S.balls.push(b);
 for(let t=0;t<C.idle-0.1;t+=1/HZ){X.S.time+=1/HZ;X.chargeUpdate(1/HZ);}
 ok(b.fz===0.5,'a charge keeps while it is played');
 for(let t=0;t<1;t+=1/HZ){X.S.time+=1/HZ;X.chargeUpdate(1/HZ);}
 ok(b.fz<0.5&&b.fz>0.5-C.cool*1.2,'left alone past idle it drains at cool a second');
 for(let t=0;t<20;t+=1/HZ){X.S.time+=1/HZ;X.chargeUpdate(1/HZ);}
 ok(b.fz===0,'down to cold, never below');
 const cl={t:X.BALL_TYPES.classic,fz:0.5,fcT:0};X.S.balls.push(cl);X.chargeUpdate(1);
 ok(cl.fz===0.5,'a ball with no charge block is left alone');

 // --- alight it is struck harder ---
 const cap=(fz)=>{const bb=ball({fz,v:{x:T.maxV*0.95,y:0,z:0}});X.capSpeed(bb,rod(1,{stats:null}),false,0);return bb.v.x;};
 ok(cap(1)>cap(0.99)+1e-6,'alight, each contact\'s speed ceiling is higher (charge.cap)');

 // --- through the contact solver ---
 const touch=(hold)=>{reset();const rr=rod(6,{hold:{on:!!hold,holdRest:0,holdGrip:1,carryMult:1,sideRest:0}});
  if(hold)rr.act='retrieve';
  const bb=ball({m:{position:{x:P.footBoxOff.y+P.footBox.y+P.ballR-0.7,y:P.ballR,z:0}},v:{x:-30,y:0,z:0}});X.collideRod(bb,rr);return bb;};
 b=touch(false);
 ok(b.fz>0,'a boot touching a fireball charges it');
 const hr=rod(6);hr.hold={on:true,holdRest:0,holdGrip:1,carryMult:1,sideRest:0};
 reset();const hb=ball({m:{position:{x:P.footBoxOff.y+P.footBox.y+P.ballR-0.7,y:P.ballR,z:0}},v:{x:-30,y:0,z:0}});
 X.collideRod(hb,hr);
 ok(hb.fz===0||hr.hold.on===false,'a held contact charges nothing');
 reset();const lb=ball({m:{position:{x:-(P.prad+P.ballR)+0.1,y:5.8,z:0}},v:{x:60,y:0,z:0}});
 X.collideRod(lb,rod(6,{angle:0.05,angVel:20,kickT:0.02}));
 ok(lb.fz>0,'so does the leg above the boot');
}

function run(balls,phys){const X=boot(balls,phys);pass=0;fail=0;fails.length=0;try{suite(X);}catch(e){fail++;fails.push('threw: '+e.message);}return {pass,fail,fails:fails.slice()};}
const base=run(BALLS,PHYS);
console.log('charge harness: '+base.pass+' assertions, '+base.fail+' failing');
for(const f of base.fails)console.log('  FAIL '+f);

function mutate(file,from,to,label){
 const src=file==='b'?BALLS:PHYS;
 if(!src.includes(from)||from===to){console.log('  MUTATION ANCHOR DRIFTED: '+label);return {broke:false,drift:true};}
 let r;try{r=file==='b'?run(BALLS.replace(from,to),PHYS):run(BALLS,PHYS.replace(from,to));}catch(e){return {broke:true};}
 return {broke:r.fail>base.fail};
}
const MUT=[
 ['b','if(b.fz>=1||(k===b.fcK&&S.time-b.fcT<C.gap))return;','if(b.fz>=1)return;','every substep charges'],
 ['b','if(b.fz>=1||(k===b.fcK&&S.time-b.fcT<C.gap))return;','if(k===b.fcK&&S.time-b.fcT<C.gap)return;','a lit ball keeps charging'],
 ['b','const C=b.t.charge,k=r.idx*16+i;','const C=b.t.charge,k=r.idx*16;','neighbours count as one man'],
 ['b','b.fz=Math.min(1,b.fz+C.per+dv*C.perV);','b.fz=Math.min(1,b.fz+C.per);','a hard touch charges no more'],
 ['b','b.fzT=C.burn>0?S.time+C.burn:Infinity;','b.fzT=Infinity;','it never goes out'],
 ['b','s=sp>0?Math.min(C.surge,b.t.maxV/sp):1;','s=C.surge;','the surge passes maxV'],
 ['b','v.x*=s;v.y*=s;v.z*=s;','','no surge'],
 ['b','if(b.fz>=1){if(S.time>=b.fzT){b.fz=0;b.fcK=-1;}continue;}','if(b.fz>=1)continue;','the burn never ends'],
 ['b','if(b.fz>0&&S.time-b.fcT>C.idle)b.fz=','if(b.fz>0)b.fz=','a played ball drains'],
 ['b','b.fz=Math.max(0,b.fz-C.cool*dt);','b.fz=0;','it drains at once'],
 ['b',"if(typeof notice==='function')notice(C.label,1.2,b.t.trail);",'','no notice'],
 ['p','if(b.fz>=1&&b.t.charge)f+=b.t.charge.cap;','','alight, struck no harder'],
 ['p',"    if(b.t.charge&&!trapping)fireCharge(b,r,i,","    if(b.t.charge)fireCharge(b,r,i,",'a held boot charges it'],
 ['p',"    if(b.t.charge&&!trapping)fireCharge(b,r,i,","    if(false)fireCharge(b,r,i,",'the boot never charges'],
 ['p',"   if(b.t.charge&&!trapping)fireCharge(b,r,i,","   if(false)fireCharge(b,r,i,",'the leg never charges'],
];
let survived=0;
for(const [f,a,b,label] of MUT){const m=mutate(f,a,b,label);if(!m.broke){survived++;console.log('  SURVIVED: '+label+(m.drift?' (anchor)':''));}}
console.log('mutations: '+(MUT.length-survived)+'/'+MUT.length+' caught');
process.exit(base.fail||survived?1:0);
