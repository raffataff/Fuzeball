// drag harness (CONFIG.ai.catch.drag). node tools/drag-harness.js
// slices the real drag block (dragDepth / dragEval / dragWant / dragLoose / dragStart / dragEnd / dragAim / dragStep) and the catch section around it (catchStep, catchEnd, hitAngle, ai.js) against live CONFIG
// question: a held ball with no shot open (or a loose one in tic-tac range, a man on it or not) is let go, stepped off, dragged along the row off the side of the foot, the leg goes back, the man slides onto it and the plain shot fires from the lift; each mutation must break an assertion
// the rod and ball here are kinematic (the rod drives its target accel-capped, a down face in the drag pushes the ball at the slide's speed): what the foot really does to the ball is the sim's, play it
'use strict';
const fs=require('fs'),vm=require('vm');
const NL=String.fromCharCode(10);
const rd=f=>fs.readFileSync(f,'utf8').split(String.fromCharCode(13)+NL).join(NL);
const slice=(src,from,to)=>{const a=src.indexOf(from);if(a<0)throw new Error('slice miss: '+from);
 const b=to?src.indexOf(to,a):-1;return src.slice(a,b<0?src.length:b);};
const AI=rd('js/ai.js'),RODS=rd('js/rods.js');
const CATCH=slice(AI,'// --- catch (CONFIG.ai.catch) ---',NL+'// the passive raise:');
const DRAG=slice(CATCH,'// --- drag (CONFIG.ai.catch.drag) ---',NL+'// a ball retrieve has pinned');
const parts={
 manLive:slice(AI,'function manLive(r,i){',NL+'function inFootRange('),
 catch:CATCH.split(DRAG).join(''),
 drag:DRAG
};
const stubs=[
 "var S={balls:[],time:0}; var rods=[]; var BGS={retEnd:0,retEnter:0}; var OUT=null,RNGV=0.1,HOLD=null,SHOT_CLR=3,PLANS=0,KICKS=[];",
 "function pinRelease(r){if(r.pinB)r.pinB.pinR=null;r.pinB=null;} function rngAi(){return function(){return RNGV;};}",
 "function kickRod(){} function strikeOn(){return true;} function sweepClips(){return false;} function passPick(){return null;}",
 "function shotEval(team,bx,bz){return {lanes:[],best:{tz:0,clr:1},goalX:team===0?F.L/2:-F.L/2,ox:bx,oz:bz};}",
 "function laneObs(){return [];} function fwdClr(team,x,z){return OUT?OUT(null,x,z):0;} function aimCone(){return 0;} function stAim(r,a){return a;}",
 "function backLimit(r,aT){return HOLD==null?aT:HOLD*r.kickDir;}",
 "function kickShotPlan(r,b){PLANS++;return {launch:{slide:r.slideV,x:b.m.position.x,z:b.m.position.z},ev:{lanes:[],best:{tz:0,clr:SHOT_CLR},goalX:F.L/2}};}",
 "function plannedKick(r,style,aim,launch,ev){KICKS.push({style,off:r.offset,ang:r.angle,bz:S.balls[0]?S.balls[0].m.position.z:0,bvz:S.balls[0]?S.balls[0].v.z:0});r.kickT=0;r.catSw=true;}",
 "function isUserRod(){return false;} function retrieveMan(r,bz){return {i:1,o:0};} function retrievePhase(r,ph){r.retPh=ph;}",
 "function stCd(){return 1;} function stReact(){return 1;} function aiR(r,a,b){return (a+b)/2;} function rodSpeedMult(){return 1;} function rodTopV(r){return 60;} function rodAcc(r){return 900;} function rodSeen(r){return {offset:r.offset,vz:r.vz||0,target:r.target,tgV:r.tgV||0};} function teamDiff(){return 'pro';}",
 (()=>{const s=rd('js/physics.js'),a=s.indexOf('function footBoxD('),b=s.indexOf(NL+'// the ball is under this man',a);return s.slice(a,b);})(),
].join(NL);

function boot(mut){
 const g=Object.assign({},parts);
 g.catch=g.catch.replace('function pinOutlet(r,bx,bz,obs,goalX,sl){','function pinOutlet(r,bx,bz,obs,goalX,sl){if(OUT)return OUT(r,bx,bz);');   // the lanes are scripted
 if(mut){const before=g[mut.part];g[mut.part]=before.split(mut.from).join(mut.to);
  if(g[mut.part]===before)throw new Error('mutation is a no-op (anchor drifted): '+mut.from);}
 const ctx={console,Math,JSON,Date,Object,Array,Set,Map,parseFloat,parseInt,isNaN,localStorage:{getItem:()=>null,setItem:()=>{}}};
 ctx.globalThis=ctx;
 vm.runInNewContext([rd('js/core.js'),rd('js/config.js'),stubs,g.manLive,g.catch,g.drag,
  ';globalThis.X={S,AIC,SWINGS,SHOT,F,BALL_R,FOOT_BOX,CAS,CAW,hitAngle,dragEval,dragWant,dragLoose,dragStart,catchStep,catchEnd,pinPlayStart,'+
  'set:function(o){if("out" in o)OUT=o.out;if("rng" in o)RNGV=o.rng;if("hold" in o)HOLD=o.hold;if("clr" in o)SHOT_CLR=o.clr;},kicks:function(){return KICKS;},plans:function(){return PLANS;},reset:function(){KICKS.length=0;PLANS=0;OUT=null;RNGV=0.1;HOLD=null;SHOT_CLR=3;}};'].join(NL),ctx);
 return ctx.X;
}

const dt=1/120,D={cd:1,aim:0.6},TOP=60,ACC=900;
// the red ATT (x 22.5, attacking +x): three men 18.5 apart, a ball held under the middle man (loose: lying at z, the leg at rest)
function world(X,opt){
 opt=opt||{};
 X.S.time=0;X.S.balls.length=0;X.reset();for(const k in X.CAW)delete X.CAW[k];for(const k in X.CAS)X.CAS[k]=0;
 const r=Object.assign({x:22.5,team:0,kickDir:1,role:'ATT',idx:0,aiIQ:true,baseZ:[-18.5,0,18.5],maxOff:11,removedUntil:[],offset:opt.off||0,target:opt.off||0,slideV:opt.sv||0,vz:0,angle:-0.6,angVel:0,raise:false,behindFlag:false,aiMan:-1,
  kickT:-1,cd:0,pinB:null,pinOn:true,pinPose:true,pinA:-0.6,pinFwd:false,act:'catch',catPh:'hold',catT:0,catMan:1,catCd:0,force:false,catSw:false,catSv:0,catSl:0,tapN:0,tapPk:null,dgCd:0},opt.over||{});
 const rel=opt.rel!=null?opt.rel:-2.0;
 const b={scored:false,pinMan:1,pinDz:0,pinDx:rel,m:{position:{x:22.5+rel,y:X.BALL_R,z:opt.z!=null?opt.z:r.baseZ[1]+r.offset}},v:{x:0,y:0,z:0,length(){return Math.hypot(this.x,this.y,this.z);}}};
 b.real=b;
 if(opt.loose){r.pinOn=false;r.pinPose=false;r.pinA=null;r.catPh=null;r.angle=0;}else{b.pinR=r;r.pinB=b;}
 X.S.balls.push(b);
 return {r,b};
}
// one step: the AI decides, then the rod drives its target (a drag or a brake is a speed command, as aiSlide takes it) and turns to its pose, then the ball moves
let CONTACT=true;
function step(X,r,b){
 X.S.time+=dt;
 X.catchStep(r,b,D);
 if(r.kickT>=0)return false;
 const d=r.target-r.offset,cmd=r.catPh==='drag'&&(r.dgPh==='drag'||r.dgPh==='back');
 const want=clamp(cmd?d/dt:Math.sign(d)*Math.min(Math.abs(d)/dt,Math.sqrt(2*ACC*Math.abs(d))),-TOP,TOP);
 r.slideV=clamp(want,r.slideV-ACC*dt,r.slideV+ACC*dt);r.offset=clamp(r.offset+r.slideV*dt,-r.maxOff,r.maxOff);
 const a0=r.angle;
 if(r.pinPose&&r.pinA!=null)r.angle+=(r.pinA-r.angle)*Math.min(1,35*dt);
 r.angVel=(r.angle-a0)/dt;
 const p=b.m.position,zm=r.baseZ[r.dgMan!=null?r.dgMan:1]+r.offset;
 if(r.pinB){p.z=zm+b.pinDz;b.v.z=0;return true;}
 p.z+=b.v.z*dt;
 const s=r.dgS||1,face=X.FOOT_BOX.z+X.BALL_R;
 if(CONTACT&&r.catPh==='drag'&&r.dgPh==='drag'&&(p.z-zm)*s<=face&&r.slideV*s>b.v.z*s){b.v.z=r.slideV;p.z=zm+s*face;}   // the down face pushes it
 return true;
}
function clamp(v,a,b){return v<a?a:v>b?b:v;}
// run until the rod fires or the catch ends; a log of what each phase looked like
function run(X,r,b,n){
 const L={ph:[],first:{},kick:null,end:null,dragN:0,v3:null};let last=null;
 for(let i=0;i<(n||600);i++){
  const go=step(X,r,b);
  const ph=r.catPh==='drag'?r.dgPh:null;
  if(ph!==last){L.ph.push(ph);if(ph&&!L.first[ph])L.first[ph]={off:r.offset,ang:r.angle,bz:b.m.position.z,tgt:r.target,t:X.S.time};last=ph;}
  if(ph==='drag'&&++L.dragN===3)L.v3=r.slideV*(r.dgS||1);               // the slide two steps into the drag
  if(ph==='back')L.backSv=r.slideV*(r.dgS||1);                          // the slide on the last step before the man goes over
  if(!go){L.kick=X.kicks()[0];break;}
  if(r.act!=='catch'){L.end=Object.keys(X.CAW).find(k=>k.startsWith('drag:'));break;}
 }
 return L;
}
function suite(X){
 const R=[],ok=(n,c,i)=>R.push({name:n,ok:!!c,info:i}),ev=(r,b)=>X.dragEval(r,b.m.position.x,b.m.position.z,[1,1],true);
 const DG=X.AIC.catch.drag,HT=X.AIC.catch.hit,open=X.SWINGS.shoot.open,cz=X.FOOT_BOX.z+X.BALL_R+X.AIC.clearMargin+DG.pad,end=DG.dist+DG.dragV*DG.rollT;
 ok('catch.drag exists and is on',DG&&DG.on&&DG.dist>0&&DG.dragV>0&&DG.lift<0);
 // --- where it goes ---
 {const {r,b}=world(X);X.set({out:(r_,x,z)=>z>3?open+DG.prep+0.5:-1});
  const pk=ev(r,b);ok('the lane opens to +z: dragged that way, judged where it ends up',pk&&pk.s===1&&Math.abs(pk.z-end)<1e-6,JSON.stringify(pk));
  X.set({out:(r_,x,z)=>z<-3?open+DG.prep+0.5:-1});
  const pk2=ev(r,b);ok('...to -z: the other way',pk2&&pk2.s===-1,JSON.stringify(pk2));
  X.set({out:()=>-1});ok('both shut: no drag',ev(r,b)===null);
  X.set({out:(r_,x,z)=>z>3?open+DG.prep-0.1:-1});ok('a lane under shoot.open + prep: no drag',ev(r,b)===null);
  X.set({out:(r_,x,z)=>z>3?open+DG.prep+3:open+DG.prep+3-DG.gain+0.2});ok('a lane barely better than where it is held (under gain): no drag',ev(r,b)===null);}
 {const {r,b}=world(X,{off:-6});X.set({out:(r_,x,z)=>z<-8?open+DG.prep+5:z>-6+end*0.5?open+DG.prep+2:open+DG.prep-1});
  const pk=ev(r,b);ok('the better lane is past the man\'s reach at the end: dragged the way he can follow',pk&&pk.s===1,JSON.stringify(pk));}
 {const {r,b}=world(X,{off:-11});X.set({out:(r_,x,z)=>z>-9?open+DG.prep+5:open+DG.prep-1});
  ok('at the end of its slide: no room to step off one way, nor to follow it the other',ev(r,b)===null);}
 {const {r,b}=world(X,{rel:5.5});X.set({out:(r_,x,z)=>z>3?open+5:-1,rng:0.01});ok('a depth the side of the foot does not square on (past tic-tac range): no drag',X.dragWant(r,b,1)===false);}
 {const L0=DG.lane,sh=(r_,x,z)=>z>3?-0.5:-1;
  {const {r,b}=world(X);X.set({out:sh,rng:0.01});DG.lane=true;ok('drag.lane: a held ball with both lanes shut is not dragged',X.dragWant(r,b,1)===false);}
  {const {r,b}=world(X);X.set({out:sh,rng:0.01});DG.lane=false;const w=X.dragWant(r,b,1);ok('drag.lane false: it is, toward the better lane',w===true&&r.dgPk&&r.dgPk.s===1,JSON.stringify(r.dgPk));}
  DG.lane=L0;}
 // --- the draw ---
 {const {r,b}=world(X);X.set({out:(r_,x,z)=>z>3?open+5:-1});const u=DG.share.pro;
  X.set({rng:u-0.01});ok('the draw under the share plays it',X.dragWant(r,b,1)===true);
  X.set({rng:0.999});ok('...drawn once a hold',X.dragWant(r,b,1)===true);
  X.pinPlayStart(r);ok('...a fresh hold draws again',X.dragWant(r,b,1)===false);
  X.set({rng:u-0.01});r.dgRoll=null;ok('held under minHold: not yet',X.dragWant(r,b,DG.minHold*0.5)===false);
  r.dgCd=X.S.time+1;r.dgRoll=null;ok('inside the cooldown: no drag',X.dragWant(r,b,1)===false);r.dgCd=0;
  r.force=true;r.dgRoll=null;ok('the dead-ball push: no drag',X.dragWant(r,b,1)===false);r.force=false;
  DG.on=false;r.dgRoll=null;const off=X.dragWant(r,b,1);DG.on=true;ok('drag.on false: no drag',off===false);}
 // --- a loose ball ---
 const LO=DG.loose,lane5=(r_,x,z)=>z>5?open+DG.prep+1:-1;
 ok('catch.drag.loose exists and is on',LO&&LO.on&&LO.maxV>0&&LO.every>0);
 {const {r,b}=world(X,{loose:true,off:-3,z:1});X.set({out:lane5,rng:0.01});
  ok('a loose ball between two men, a lane along the row: dragged by the man on the side it goes from',X.dragLoose(r,b)===true&&r.catPh==='drag'&&r.dgPh==='clear'&&r.dgS===1&&r.dgMan===1,r.dgPh+' '+r.dgS+' '+r.dgMan);}
 {const {r,b}=world(X,{loose:true,off:3,z:-1});X.set({out:(r_,x,z)=>z<-5?open+DG.prep+1:-1,rng:0.01});
  ok('...the other way, by the man on the other side of it',X.dragLoose(r,b)===true&&r.dgS===-1&&r.dgMan===1,r.dgS+' '+r.dgMan);}
 {const {r,b}=world(X,{loose:true,off:0,z:2});X.set({out:(r_,x,z)=>z>4?-0.5:-1,rng:0.01});
  ok('the ball at the side of a man\'s foot, both lanes shut: he drags it anyway, toward the better lane',X.dragLoose(r,b)===true&&r.dgS===1&&r.dgMan===1,r.catPh+' '+r.dgS+' '+r.dgMan);}
 {const {r,b}=world(X,{loose:true,off:0,z:2});X.set({out:(r_,x,z)=>z<0?-0.5:-1,rng:0.01});
  ok('...or the other way, stepping across it',X.dragLoose(r,b)===true&&r.dgS===-1&&r.dgMan===1,r.catPh+' '+r.dgS+' '+r.dgMan);}
 {const {r,b}=world(X,{loose:true,off:0,z:0});X.set({out:(r_,x,z)=>z>3?-0.5:-1,rng:0.01});
  ok('a ball in front of a man\'s foot: he steps off it and drags it',X.dragLoose(r,b)===true&&r.dgS===1&&r.dgMan===1,r.catPh+' '+r.dgS+' '+r.dgMan);}
 {const {r,b}=world(X,{loose:true,off:0,z:-2,over:{maxOff:30,removedUntil:[0,99,0]}});X.set({out:(r_,x,z)=>z>0?-0.5:-1,rng:0.01});
  ok('the man on it gone: the next live man that way drags it',X.dragLoose(r,b)===true&&r.dgS===1&&r.dgMan===0,r.catPh+' '+r.dgS+' '+r.dgMan);}
 {const {r,b}=world(X,{loose:true,off:-3,z:1});X.set({out:(r_,x,z)=>z>5?20:9,rng:0.01});ok('a shot open where it lies: not dragged (the kick)',X.dragLoose(r,b)===false);}
 {const {r,b}=world(X,{loose:true,off:-3,z:1});b.v.z=LO.maxV+1;X.set({out:lane5,rng:0.01});ok('rolling: not dragged',X.dragLoose(r,b)===false);}
 {const {r,b}=world(X,{loose:true,off:0,z:18.5+cz+0.5});X.set({out:()=>-1,rng:0.01});ok('beyond the last man: he drags it on toward the wall (no man stands on the far side of it)',X.dragLoose(r,b)===true&&r.dgS===1&&r.dgMan===2,r.dgS+' '+r.dgMan);}
 {const {r,b}=world(X,{loose:true,off:-3,z:1,rel:5.5});X.set({out:lane5,rng:0.01});ok('past tic-tac range: not dragged',X.dragLoose(r,b)===false);}
 {const {r,b}=world(X,{loose:true,off:-3,z:1});X.set({out:lane5,rng:0.999});
  ok('the draw over the share: not dragged, and not asked again for loose.every',X.dragLoose(r,b)===false&&Math.abs(r.dgLT-(X.S.time+LO.every))<1e-9);
  X.set({rng:0.01});ok('...even under the share inside that time',X.dragLoose(r,b)===false);
  X.S.time+=LO.every+0.01;ok('...then it is',X.dragLoose(r,b)===true);}
 {const {r,b}=world(X,{loose:true,off:-3,z:1});X.set({out:lane5,rng:0.01});LO.on=false;const off=X.dragLoose(r,b);LO.on=true;ok('loose.on false: not dragged',off===false);}
 {const {r,b}=world(X,{loose:true,off:-3,z:1});X.set({out:lane5,rng:0.01,clr:3});
  X.dragLoose(r,b);const L=run(X,r,b);const seq=L.ph.filter(Boolean).join('>');
  ok('a loose drag runs (clear, passed in its first step when the man already stands off it) > aim > drag > back > over and the plain shot fires',/^(clear>)?aim>drag>back>over$/.test(seq)&&L.kick&&L.kick.style==='shoot',seq+' '+L.end);
  ok('...the ball dragged the distance first',L.first.back&&L.first.back.bz-1>=DG.dist-1e-6,JSON.stringify(L.first.back));}
 {const {r,b}=world(X,{loose:true,off:0,z:0});X.set({out:(r_,x,z)=>z>3?-0.5:-1,rng:0.01,clr:3});
  X.dragLoose(r,b);const L=run(X,r,b);const seq=L.ph.filter(Boolean).join('>');
  ok('from in front of the foot with no lane open: steps off > aim > drag > back > over and the plain shot fires',seq==='clear>aim>drag>back>over'&&L.kick&&L.kick.style==='shoot',seq+' '+L.end);}
 // --- the move ---
 {const {r,b}=world(X,{sv:20});X.set({out:(r_,x,z)=>z>3?open+5:-1,clr:3});
  X.dragWant(r,b,1);X.dragStart(r,b,false);
  X.catchStep(r,b,D);
  ok('rest: a sliding rod keeps the pin while it stops',!!r.pinB&&r.dgPh==='rest');
  const L=run(X,r,b);
  const seq=L.ph.filter(Boolean).join('>');
  ok('the phases run rest > clear > aim > drag > back > over',seq==='rest>clear>aim>drag>back>over',seq);
  const a=X.hitAngle(-2.0);
  ok('clear: the man steps off to the side away from the drag',L.first.aim&&(L.first.aim.bz-(r.baseZ[1]+L.first.aim.off))>=cz-HT.tolZ-1e-6,JSON.stringify(L.first.aim));
  ok('aim: the foot is squared on the ball before the drag',L.first.drag&&Math.abs(L.first.drag.ang-a)<=HT.tolA+0.01,L.first.drag&&L.first.drag.ang+' vs '+a);
  ok('drag: the slide builds up (a soft first touch)',L.v3>0&&L.v3<DG.dragV*0.3,String(L.v3));
  ok('back: the ball has been dragged the distance',L.first.back&&L.first.back.bz>=DG.dist-1e-6,JSON.stringify(L.first.back));
  ok('back: the rod slides on behind the ball while the leg turns',L.backSv>=2,String(L.backSv));
  const k=L.kick;
  ok('the plain shot fires',k&&k.style==='shoot',JSON.stringify(k)+' end='+L.end);
  ok('...from the lift',k&&k.ang<=DG.lift+DG.upTol+1e-6,k&&String(k.ang));
  const aim=0.7,man=k?r.baseZ[1]+k.off:0;
  ok('...with the man on the ball, the aim offset taken',k&&Math.abs(man-(k.bz+k.bvz*DG.lead+aim))<=DG.alignZ+1e-6,k&&('man '+man.toFixed(2)+' ball '+k.bz.toFixed(2)));
  ok('...and the catch is over, with the cooldown set',r.act!=='catch'&&r.dgPh==null&&r.dgCd>X.S.time,r.act+' '+r.dgPh);}
 {const {r,b}=world(X,{over:{maxOff:30}});X.set({out:(r_,x,z)=>z>3?open+5:-1,clr:-5});
  X.dragWant(r,b,1);X.dragStart(r,b,false);const L=run(X,r,b);
  ok('the lane shut when it gets there: no shot, the ball left to the side catch at once',!L.kick&&L.end==='drag:shut'&&r.catCd===0,L.end+' cd='+r.catCd);}
 {const {r,b}=world(X,{over:{maxOff:8}});X.set({out:(r_,x,z)=>z>3?open+5:-1,clr:-5});
  X.dragWant(r,b,1);X.dragStart(r,b,false);const L=run(X,r,b);
  ok('the ball rolls out of the man\'s reach: let go to the side catch at once',!L.kick&&L.end==='drag:room'&&r.catCd===0,L.end+' cd='+r.catCd);}
 {const {r,b}=world(X);X.set({out:(r_,x,z)=>z>3?open+5:-1,hold:-0.3});
  X.dragWant(r,b,1);X.dragStart(r,b,false);const L=run(X,r,b);
  ok('the back guard holding the lift: no shot, given up',!L.kick&&L.end==='drag:held',L.end);}
 {const {r,b}=world(X);X.set({out:(r_,x,z)=>z>3?open+5:-1});CONTACT=false;
  X.dragWant(r,b,1);X.dragStart(r,b,false);const L=run(X,r,b);CONTACT=true;
  ok('the face never moves the ball: given up as stuck',!L.kick&&L.end==='drag:stuck',L.end);}
 {const {r,b}=world(X);X.set({out:(r_,x,z)=>z>3?open+5:-1});
  X.dragWant(r,b,1);X.dragStart(r,b,false);for(let i=0;i<6;i++)step(X,r,b);b.v.z=HT.bailV+5;const L=run(X,r,b);
  ok('knocked while the man steps off: let go (moved)',!L.kick&&L.end==='drag:moved',L.end);}
 {const {r,b}=world(X);X.set({out:(r_,x,z)=>z>3?open+5:-1});
  X.dragWant(r,b,1);X.dragStart(r,b,false);for(let i=0;i<6;i++)step(X,r,b);b.m.position.y=X.AIC.lowY+1;const L=run(X,r,b);
  ok('a ball off the table: let go (lifted)',!L.kick&&L.end==='drag:lifted',L.end);}
 return R;
}
// the hooks that play it: checked in the source
const src=[
 ['pinPlay: a held ball with no shot open may be dragged, before the tic-tac',AI.includes(' if(tap&&!open&&!mull&&!late&&dragWant(r,b,t))return 5;')&&AI.indexOf('dragWant(r,b,t))return 5;')<AI.indexOf('CA.tictac.first&&ttWant(')],
 ['catchStep: a 5 starts the drag',AI.includes('  if(v===5){dragStart(r,r.pinB,false);return;}')],
 ['catchPick: a loose ball may be dragged, before the loose tic-tac / hit',AI.indexOf(" if(dragLoose(r,best))return 'drag';")>=0&&AI.indexOf(" if(dragLoose(r,best))return 'drag';")<AI.indexOf(" if(hitLoose(r,best))return 'hit';")],
 ['catchLocked: ...inside the lockout as the loose hit is',AI.includes(" if((r.catCd||0)<=CA.cd-(LS?.cd??CA.cd)&&dragLoose(r,best))return 'drag';"+NL+" if((r.catCd||0)<=CA.cd-(LS?.cd??CA.cd)&&hitLoose(r,best))return 'hit';")],
 ['catchStep: a caught ball that died short may be dragged',AI.includes(" if(why==='stopped'&&dragLoose(r,best)){dragStep(r,best,D);return;}"+NL+" if(why==='stopped'&&hitLoose(r,best)){")],
 ['catchStep: the drag is routed before the pin hold',AI.indexOf(" if(r.catPh==='drag'){dragStep(r,best,D);return;}")>=0&&AI.indexOf(" if(r.catPh==='drag'){dragStep(r,best,D);return;}")<AI.indexOf(' if(r.pinB){'+NL+"   if(r.catPh==='behind'")],
 ['catchEnd clears the drag',AI.includes(' r.dgPh=null;r.dgPk=null;'+NL+' r.aiMan=-1;')],
 ['pinPlayStart: a fresh hold draws again',AI.includes('r.wkRoll=null;'+NL+' r.dgRoll=null;')],
 ['resetRodRotation clears the drag and its cooldown',RODS.includes('r.dgPh=null;r.dgPk=null;r.dgRoll=null;r.dgCd=0;r.dgLT=0;')],
 ['aiSlide: the step-off and squaring stop on the spot',RODS.includes("(r.catPh==='drag'&&(r.dgPh==='clear'||r.dgPh==='aim'))")]
];
let bad=0;
const X0=boot();
for(const t of suite(X0)){if(!t.ok)bad++;console.log((t.ok?'  ok   ':'  FAIL ')+t.name+(t.info&&!t.ok?'   ['+t.info+']':''));}
for(const [n,c] of src){if(!c)bad++;console.log((c?'  ok   ':'  FAIL ')+n);}
const MUT=[
 {n:'the side is ignored',part:'drag',from:'best={s,z,out,mi}',to:'best={s:1,z,out,mi}'},
 {n:'prep is ignored',part:'drag',from:'SWINGS.shoot.open+DG.prep',to:'SWINGS.shoot.open'},
 {n:'gain is ignored',part:'drag',from:'lane(z0)+DG.gain',to:'-1e9'},
 {n:'the room is not checked',part:'drag',from:'||Math.abs(z0-s*cz-r.baseZ[mi])>r.maxOff||',to:'||'},
 {n:'the depth is not checked',part:'drag',from:'&&rel<CA.side.aheadMin||!dragDepth(rel))return false;',to:'&&rel<CA.side.aheadMin)return false;'},
 {n:'the loose depth is not checked',part:'drag',from:'||rb.v.length()>LO.maxV||!dragDepth(rel))return false;',to:'||rb.v.length()>LO.maxV)return false;'},
 {n:'a rolling ball is dragged',part:'drag',from:'||rb.v.length()>LO.maxV',to:''},
 {n:'the loose switch is ignored',part:'drag',from:'if(!DG||!DG.on||!LO||!LO.on||',to:'if(!DG||!DG.on||!LO||'},
 {n:'the loose draw is made every step',part:'drag',from:'||(r.dgLT||0)>S.time',to:''},
 {n:'the loose draw ignores the share',part:'drag',from:'if(rngAi(r.idx)()>=dragU(LO.share,r))return false;',to:''},
 {n:'a ball a shot is open to is dragged',part:'drag',from:'gx,0)>=SWINGS.pinShot.open)return false;',to:'gx,0)>=1e9)return false;'},
 {n:'the wrong man pushes a loose ball',part:'drag',from:'[mn,mp]',to:'[mp,mn]'},
 {n:'a man on it only pushes it toward -z',part:'drag',from:'if(d<cz&&',to:'if(d<0&&'},
 {n:'a man on it only pushes it toward +z',part:'drag',from:'if(d>-cz&&',to:'if(d>0&&'},
 {n:'the farthest man pushes it toward +z',part:'drag',from:'d>r.baseZ[mp]+r.offset-p.z',to:'d<r.baseZ[mp]+r.offset-p.z'},
 {n:'the farthest man pushes it toward -z',part:'drag',from:'d<r.baseZ[mn]+r.offset-p.z',to:'d>r.baseZ[mn]+r.offset-p.z'},
 {n:'a man gone is picked to push it',part:'drag',from:'  if(!manLive(r,i))continue;'+NL+'  const d=',to:'  const d='},
 {n:'a loose ball needs a lane',part:'drag',from:'[mn,mp],LO.lane)',to:'[mn,mp],true)'},
 {n:'a held ball ignores drag.lane',part:'drag',from:'[b.pinMan,b.pinMan],DG.lane)',to:'[b.pinMan,b.pinMan],true)'},
 {n:'need is ignored',part:'drag',from:'need?Math.max(',to:'false?Math.max('},
 {n:'a loose drag waits for a pin to let go',part:'drag',from:"r.dgPh=loose?'clear':'rest'",to:"r.dgPh='rest'"},
 {n:'the draw is made every step',part:'drag',from:'if(r.dgRoll==null)',to:''},
 {n:'the draw ignores the share',part:'drag',from:'rngAi(r.idx)()<u',to:'true'},
 {n:'the cooldown is ignored',part:'drag',from:'||(r.dgCd||0)>S.time',to:''},
 {n:'minHold is ignored',part:'drag',from:'||t<DG.minHold',to:''},
 {n:'the switch is ignored',part:'drag',from:'if(!DG||!DG.on||',to:'if(!DG||'},
 {n:'a fresh hold keeps the draw',part:'catch',from:'r.wkRoll=null;'+NL+' r.dgRoll=null;',to:'r.wkRoll=null;'},
 {n:'the pin is let go while sliding',part:'drag',from:'if(Math.abs(r.slideV)>HT.restV&&r.dgT<HT.restT)return;',to:''},
 {n:'the man steps off toward the drag',part:'drag',from:'const o=p.z-s*cz-r.baseZ[mi];',to:'const o=p.z+s*cz-r.baseZ[mi];'},
 {n:'the foot is not squared',part:'drag',from:'r.pinA=r.dgA*dir;r.target=o;',to:'r.target=o;'},
 {n:'the slide does not build up',part:'drag',from:'Math.min(1,r.dgT/DG.ramp)',to:'1'},
 {n:'the drag stops short',part:'drag',from:'if(moved<DG.dist&&',to:'if(moved<DG.dist*0.3&&'},
 {n:'a stuck drag goes on',part:'drag',from:"if(moved<DG.dist*0.5){dragEnd(r,'stuck');return;}",to:''},
 {n:'the rod stops dead while the leg turns',part:'drag',from:'Math.max(0,rb.v.z*s-DG.sep)',to:'0'},
 {n:'an out-of-reach ball locks the catch out',part:'drag',from:"dragEnd(r,'room',0)",to:"dragEnd(r,'room')"},
 {n:'the leg is not waited for',part:'drag',from:'if((r.angle-up)*dir>DG.upTol)',to:'if(false)'},
 {n:'the guard is ignored',part:'drag',from:'DG.guard?backLimit(r,up,SHOT.pin.lerp):up',to:'up'},
 {n:'it fires before the man is on the ball',part:'drag',from:'if(Math.abs(r.baseZ[mi]+r.offset-pz)>DG.alignZ||r.cd>0)return;',to:'if(r.cd>0)return;'},
 {n:'the aim offset is dropped',part:'drag',from:'p.z+rb.v.z*DG.lead+r.dgAim',to:'p.z+rb.v.z*DG.lead'},
 {n:'the lane is not checked at the shot',part:'drag',from:'if(!shot||shot.ev.best.clr<Math.max(DG.open,laneMin(r)))return;',to:'if(!shot)return;'},
 {n:'a shut drag locks the catch out',part:'drag',from:"dragEnd(r,'shut',0)",to:"dragEnd(r,'shut')"},
 {n:'no cooldown after one',part:'drag',from:'r.dgCd=S.time+AIC.catch.drag.cd;',to:''},
 {n:'the kick is a pass',part:'drag',from:"plannedKick(r,'shoot'",to:"plannedKick(r,'pass'"},
 {n:'a knocked ball is not let go',part:'drag',from:'&&sp>HT.bailV)why=',to:'&&false)why='},
 {n:'a lifted ball is not let go',part:'drag',from:"else if(p.y>AIC.lowY)why='lifted';",to:''}
];
let missed=0;
for(const m of MUT){let c=false,d='';try{c=suite(boot(m)).some(t=>!t.ok);}catch(e){d=' THREW '+e.message;c=/no-op/.test(e.message)?false:true;}if(!c)missed++;console.log('  '+(c?'caught ':'MISSED ')+m.n+d);}
console.log('  mutations caught: '+(MUT.length-missed)+'/'+MUT.length);
process.exit(bad||missed?1:0);
