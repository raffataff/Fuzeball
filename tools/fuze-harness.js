// Fuze meter harness. node tools/fuze-harness.js
// boots the real js/fuze.js (+ physics.js boostLive / boostSwing) on live CONFIG: what fills the meter and what doesn't, arming, spending on a strike only, the fizzle, a goal, the AI's arm; checks the hooks are wired; then mutations that must each break it
'use strict';
const fs=require('fs'),vm=require('vm');
const NL=String.fromCharCode(10);
const rd=f=>fs.readFileSync(f,'utf8').split(String.fromCharCode(13)+NL).join(NL);
const slice=(src,from,to)=>{const a=src.indexOf(from);if(a<0)throw new Error('slice miss: '+from);
 const b=to?src.indexOf(to,a):-1;return src.slice(a,b<0?src.length:b);};
const FUZE=rd('js/fuze.js'),PHYS=rd('js/physics.js');

const STUBS=[
"var S={time:10,phase:'play',score:[0,0],eff:[{boost:-1,frozen:-1,big:-1},{boost:-1,frozen:-1,big:-1}],seats:[],fuze:null,lastTouch:-1};",
"var LOG={au:[],note:[]};var H={diff:['pro','pro'],rv:0.5,ot:null};",
"var Au={play:function(id){LOG.au.push(id);return false;}};",
"function notice(t){LOG.note.push(t);}",
"function seatOf(r){return r.seat||null;} function isUserRod(r){return !!r.seat;}",
"function teamDiff(t){return H.diff[t];} function rngFor(){return function(){return H.rv;};}",
"function momOnTarget(){return H.ot;}",
"var SHC={board:{amber:0xf0b24a}};function shCss(c){return typeof c==='number'?'#'+c.toString(16).padStart(6,'0'):c;}",
"function teamCol(t){return t?'#2050d0':'#d02030';} function shLedCol(c){return c;}"
].join(NL);

function boot(fz,phys){
 const real=[fz,slice(phys,'function boostLive(',NL+'function collideRod(')].join(NL);
 const ctx={console,Math,JSON,Date,Object,Array,Set,Map,parseFloat,parseInt,isNaN,localStorage:{getItem:()=>null,setItem:()=>{}}};
 ctx.globalThis=ctx;
 vm.runInNewContext([rd('js/core.js'),rd('js/config.js'),STUBS,real,
  ';globalThis.X={CONFIG:CONFIG,cfg:cfg,S:S,LOG:LOG,H:H,fuzeStart,fuzeAdd,fuzeTick,fuzeArm,fuzeAiKick,fuzeArmed,fuzeUntil,fuzeContact,fuzePin,fuzeSave,fuzeWood,fuzeGoal,fuzeGoalKind,boostLive,fuzeLedOn,fuzeLed,fuzeLedDraw};'].join(NL),ctx);
 if(!ctx.X||!ctx.X.CONFIG)throw new Error('export line did not run');
 return ctx.X;
}

let pass=0,fail=0;const fails=[];
const ok=(c,m)=>{if(c)pass++;else{fail++;fails.push(m);}};

function suite(X){
 const C=X.CONFIG.fuze,FL=C.fill,S=X.S;
 const rod=(team,o)=>Object.assign({team,x:0,role:'MID',kickDir:team===0?1:-1,kickT:-1,kickStyle:null,shotOn:false,angVel:0,padAngleOn:false,pinMag:null,force:false,seat:null},o||{});
 const ball=o=>Object.assign({v:{x:0,y:0,z:0},bstR:null,fuR:null,fuc:null,fus:null,tc:null},o||{});
 const fresh=(o)=>{o=o||{};X.cfg.fuze=true;S.time=10;S.phase='play';S.score=[0,0];S.eff[0].boost=S.eff[1].boost=-1;S.seats=o.seats||[];
  X.LOG.au.length=X.LOG.note.length=0;X.H.diff=['pro','pro'];X.H.rv=0.5;X.H.ot=null;S.fuze=X.fuzeStart('roster');return S.fuze;};
 const strike=(r)=>{r.kickT=0.05;r.kickStyle='shoot';r.angVel=20*r.kickDir;return r;};
 const idle=(r)=>{r.kickT=-1;r.kickStyle=null;r.angVel=0;r.shotOn=false;return r;};

 // --- the gate ---
 ok(C.on&&X.cfg.fuze===true,'ships on, cfg default on');
 ok(X.fuzeStart('training')===null,'no meter in training (trials and the tutorial come through it)');
 X.cfg.fuze=false;ok(X.fuzeStart('roster')===null,'cfg.fuze off: no meter');
 let F=fresh();
 ok(F&&F.m[0]===0&&F.m[1]===0&&!F.arm[0]&&!F.arm[1],'a match starts empty and unarmed');

 // --- passes ---
 const gk=rod(0,{x:-52.5,role:'GK'}),df=rod(0,{x:-37.5,role:'DEF'}),md=rod(0,{x:-7.5,role:'MID'}),at=rod(0,{x:22.5,role:'ATT'}),bm=rod(1,{x:7.5});
 let b=ball();
 X.fuzeContact(b,strike(df),0,false,false);S.time+=0.4;X.fuzeContact(b,idle(md),1,false,false);
 ok(F.m[0]===FL.pass,'a swing taken by a teammate rod ahead is a pass');
 X.fuzeContact(b,idle(md),1,false,false);ok(F.m[0]===FL.pass,'the receiver touching again is not another pass');
 F=fresh();b=ball();X.fuzeContact(b,strike(md),0,false,false);S.time+=0.4;X.fuzeContact(b,idle(df),0,false,false);
 ok(F.m[0]===0,'a pass back to a rod behind does not count');
 F=fresh();b=ball();X.fuzeContact(b,strike(df),0,false,false);S.time+=C.passT+0.1;X.fuzeContact(b,idle(md),0,false,false);
 ok(F.m[0]===0,'past passT it is not a pass');
 F=fresh();b=ball();X.fuzeContact(b,strike(df),0,false,false);S.time+=0.2;X.fuzeContact(b,idle(bm),0,false,false);S.time+=0.2;X.fuzeContact(b,idle(md),0,false,false);
 ok(F.m[0]===0&&F.m[1]===0,'an opponent touch in between breaks it');
 F=fresh();b=ball();X.fuzeContact(b,idle(df),0,false,false);S.time+=0.3;X.fuzeContact(b,idle(md),0,false,false);
 ok(F.m[0]===0,'a ball that only bounced off a rod is not a pass');

 // --- tic-tac ---
 F=fresh();b=ball();idle(md);
 X.fuzeContact(b,md,1,false,true);S.time+=0.3;X.fuzeContact(b,md,2,false,true);
 ok(F.m[0]===FL.tictac,'side touches by two men of one rod: a tic-tac');
 S.time+=0.1;X.fuzeContact(b,md,2,false,true);ok(F.m[0]===FL.tictac,'the same man again is not');
 for(let k=0;k<6;k++){S.time+=0.3;X.fuzeContact(b,md,1+(k%2===0?0:1),false,true);}
 ok(F.m[0]===FL.tictac*C.ttMax,'at most ttMax a rally');
 X.fuzeContact(b,idle(bm),0,false,false);S.time+=0.2;X.fuzeContact(b,md,1,false,true);S.time+=0.2;X.fuzeContact(b,md,2,false,true);
 ok(F.m[0]===FL.tictac*(C.ttMax+1),'another rod touching starts a new rally');
 F=fresh();b=ball();X.fuzeContact(b,md,1,false,true);S.time+=C.ttGap+0.1;X.fuzeContact(b,md,2,false,true);
 ok(F.m[0]===0,'past ttGap it is not a tic-tac');
 F=fresh();b=ball();X.fuzeContact(b,md,1,false,false);S.time+=0.2;X.fuzeContact(b,md,2,false,false);
 ok(F.m[0]===0,'front touches are not tic-tac');

 // --- on target ---
 F=fresh();b=ball();X.H.ot={sx:1};
 X.fuzeContact(b,strike(at),0,false,false);S.time+=0.01;X.fuzeContact(b,at,0,false,false);
 ok(F.m[0]===FL.onTarget,'a swing on target, once per shotGap however many substeps touch');
 S.time+=C.shotGap+0.1;X.fuzeContact(b,at,0,false,false);ok(F.m[0]===FL.onTarget*2,'the next swing counts again');
 F=fresh();b=ball();X.H.ot={sx:-1};X.fuzeContact(b,strike(at),0,false,false);ok(F.m[0]===0,'toward its own goal: no');
 F=fresh();b=ball();X.H.ot={sx:1};X.fuzeContact(b,idle(at),0,false,false);ok(F.m[0]===0,'a passive deflection on target: no');

 // --- pins, saves, woodwork ---
 F=fresh();X.fuzePin(md,ball({v:{x:C.pinV+2,y:0,z:0}}));ok(F.m[0]===FL.pin,'a pin off a moving ball');
 S.time+=0.2;X.fuzePin(md,ball({v:{x:C.pinV+2,y:0,z:0}}));ok(F.m[0]===FL.pin,'once a pinGap a rod');
 X.fuzePin(md,ball({v:{x:C.pinV*0.5,y:0,z:0}}));S.time+=C.pinGap+0.1;X.fuzePin(md,ball({v:{x:C.pinV*0.5,y:0,z:0}}));
 ok(F.m[0]===FL.pin,'a still ball pinned: no');
 X.fuzeSave(1);ok(F.m[1]===FL.save,'a save fills the keeper\'s team');
 X.fuzeWood(ball({tc:{team:0}}));ok(F.m[0]===FL.pin+FL.wood,'the woodwork fills the shooter\'s team');
 S.phase='goal';X.fuzePin(md,ball({v:{x:50,y:0,z:0}}));X.fuzeContact(ball(),strike(df),0,false,true);ok(F.m[0]===FL.pin+FL.wood,'nothing fills outside play');

 // --- behind, full ---
 F=fresh();S.score=[0,C.behind.by];X.fuzeAdd(0,'pass');ok(Math.abs(F.m[0]-FL.pass*C.behind.mult)<1e-9,'a team behind by.by goals fills faster');
 X.fuzeAdd(1,'pass');ok(F.m[1]===FL.pass,'the team ahead does not');
 const seat={team:0};
 F=fresh({seats:[seat]});F.m[0]=C.max-1;X.fuzeAdd(0,'pass');
 ok(F.m[0]===C.max&&X.LOG.au.indexOf('fuze_ready')>=0&&X.LOG.note.indexOf('FUZE READY')>=0,'it caps at max, and a player\'s team hears and sees it fill');
 F=fresh();F.m[1]=C.max-1;X.fuzeAdd(1,'pass');ok(X.LOG.note.length===0,'an AI team fills without a notice');

 // --- arming ---
 const mdS=rod(0,{x:-7.5,seat}),atS=rod(0,{x:22.5,role:'ATT',seat}),other={team:0},atO=rod(0,{x:22.5,seat:other});
 F=fresh({seats:[seat]});F.m[0]=C.max-1;ok(!X.fuzeArm(seat)&&!F.arm[0],'not full: no arm');
 F.m[0]=C.max;S.eff[0].boost=S.time+5;ok(!X.fuzeArm(seat),'not while a boost runs');
 S.eff[0].boost=-1;S.phase='count';ok(!X.fuzeArm(seat),'not outside play');
 S.phase='play';ok(X.fuzeArm(seat)&&F.arm[0]&&F.arm[0].until===S.time+C.armT&&X.LOG.au.indexOf('fuze_arm')>=0,'full: armed for armT');
 ok(!X.fuzeArm(seat),'one arm at a time');
 ok(X.fuzeUntil(0)===F.arm[0].until&&X.fuzeUntil(1)===0,'the team glow reads the arm');
 ok(X.fuzeArmed(strike(atS)),'a strike by the seat\'s rod carries it');
 ok(!X.fuzeArmed(strike(atO)),'another seat\'s rod on the team does not');
 atS.kickStyle='pass';ok(!X.fuzeArmed(atS),'a pass swing does not');
 atS.kickStyle='pinPass';ok(!X.fuzeArmed(atS),'a pin pass does not');
 idle(atS);atS.padAngleOn=true;ok(X.fuzeArmed(atS),'a pad stick strike (no swing) does');
 strike(atS);ok(X.boostLive(atS),'boostLive: an armed strike is boosted');
 idle(atS);ok(!X.boostLive(atS),'boostLive: not a rod at rest');
 strike(mdS);
 // spend
 b=ball({bstR:atS});X.H.ot={sx:1};strike(atS);X.fuzeContact(b,atS,0,false,false);
 ok(F.m[0]===0&&F.arm[0].spent&&b.fuR===atS&&X.LOG.note.indexOf(C.label)>=0,'the strike spends it: meter empty, the ball marked');
 ok(F.log.n[0].onTarget===undefined,'the Fuze strike itself does not refill');
 ok(X.fuzeArmed(atS)&&!X.fuzeArmed(mdS),'the spending swing keeps it for keepT, no other rod');
 S.time+=C.keepT+0.01;X.fuzeTick();ok(!F.arm[0]&&F.m[0]===0&&F.log.fizz[0]===0,'then it ends, no fizzle');
 F=fresh({seats:[seat]});F.m[0]=C.max;X.fuzeArm(seat);b=ball({bstR:atS});X.fuzeContact(b,atS,0,true,false);
 ok(!F.arm[0].spent,'a trapping contact does not spend it');
 X.fuzeContact(ball({bstR:null}),atS,0,false,false);ok(!F.arm[0].spent,'a contact the boost did not power does not');
 X.fuzeContact(b,atO,0,false,false);ok(b.fuR===null,'another rod\'s touch clears the Fuze ball');
 // fizzle
 S.time+=C.armT+0.01;X.fuzeTick();
 ok(!F.arm[0]&&Math.abs(F.m[0]-C.max*C.fizzleKeep)<1e-9&&F.log.fizz[0]===1&&X.LOG.au.indexOf('fuze_fizzle')>=0,'unspent past armT: it fizzles to fizzleKeep');

 // --- goals ---
 F=fresh({seats:[seat]});F.m[0]=C.max;X.fuzeArm(seat);b=ball({fuR:atS});
 X.fuzeGoal(0,b);ok(!F.arm[0]&&F.m[0]===C.max,'a goal ends an unspent arm, the meter stays full');
 ok(F.m[1]===FL.conceded,'the team that conceded gets its share');
 ok(F.log.goals[0]===1&&X.fuzeGoalKind(0,b)&&!X.fuzeGoalKind(1,b),'a Fuze ball in is a Fuze goal for its team');

 // --- the AI ---
 const aiA=rod(1,{x:-22.5,role:'ATT'}),aiG=rod(1,{x:52.5,role:'GK'});
 F=fresh();F.m[1]=C.max;X.H.diff=['legend','legend'];X.H.rv=0.5;
 X.fuzeAiKick(aiA,'pass');ok(!F.arm[1],'AI: never on a pass');
 X.fuzeAiKick(aiG,'shoot');ok(!F.arm[1],'AI: not from the keeper');
 aiA.force=true;X.fuzeAiKick(aiA,'shoot');ok(!F.arm[1],'AI: not on the dead-ball push');
 aiA.force=false;X.fuzeAiKick(aiA,'shoot');ok(F.arm[1]&&F.arm[1].rod===aiA&&!F.arm[1].seat,'AI: arms its shot when full (legend)');
 ok(X.fuzeArmed(strike(aiA))&&!X.fuzeArmed(strike(rod(1,{x:-7.5}))),'AI: only that rod carries it');
 F=fresh();F.m[1]=C.max-1;X.H.diff=['legend','legend'];X.fuzeAiKick(aiA,'shoot');ok(!F.arm[1],'AI: not before it is full');
 F=fresh();F.m[1]=C.max;X.H.diff=['rookie','rookie'];X.H.rv=C.ai.use.rookie+0.01;X.fuzeAiKick(aiA,'shoot');ok(!F.arm[1],'AI: a draw over use holds it');
 F=fresh({seats:[{team:1}]});F.m[1]=C.max;X.H.diff=['legend','legend'];X.fuzeAiKick(aiA,'shoot'); ok(!F.arm[1],'AI: a team with a player waits for the player');

 // --- the LED boards ---
 const L=C.led,cols=27,rows=11,amb='#f0b24a';
 const pad=()=>{const o={rects:[]};o.cx={fillStyle:'',fillRect:(x,y,w,h)=>o.rects.push([o.cx.fillStyle,x,y,w,h])};return o;};
 F=fresh();S.phase='menu';ok(X.fuzeLedOn()===null,'LED: not in the menus');S.phase='play';ok(X.fuzeLedOn()===L,'LED: on in a match');
 F.m[0]=C.max/2;let e=X.fuzeLed(0,cols);
 ok(e.n===Math.round(cols/2)&&e.c==='#d02030','LED: half a meter lights half the row in the kit');
 let p=pad();X.fuzeLedDraw(p.cx,e,0,cols,rows);
 const lit=p.rects[p.rects.length-1];
 ok(p.rects[0][1]===0&&p.rects[0][3]===cols&&p.rects[0][2]===rows-L.rows&&p.rects[0][4]===L.rows,'LED: the whole track on the bottom rows');
 ok(lit[0]==='#d02030'&&lit[1]===cols-e.n&&lit[3]===e.n,'LED: red fills from the middle of the table (its board\'s right edge)');
 F.m[1]=C.max/4;e=X.fuzeLed(1,cols);p=pad();X.fuzeLedDraw(p.cx,e,1,cols,rows);
 ok(p.rects[p.rects.length-1][1]===0&&e.n===Math.round(cols/4),'LED: blue fills from its board\'s left edge');
 F.m[0]=0;e=X.fuzeLed(0,cols);p=pad();X.fuzeLedDraw(p.cx,e,0,cols,rows);ok(p.rects.length===1&&e.tr!==e.c,'LED: empty shows only the dim track');
 F.m[0]=C.max;const ks=new Set(),cs=new Set();for(let k=0;k<40;k++){S.time=10+k*0.05;const q=X.fuzeLed(0,cols);ks.add(q.k);cs.add(q.c);ok(q.n===cols,'LED: full lights the row');}
 ok(cs.has(amb)&&cs.size===2&&!cs.has('#d02030'),'LED: full blinks gold');
 F=fresh({seats:[{team:0}]});F.m[0]=C.max;X.fuzeArm(S.seats[0]);S.time+=C.armT/2;e=X.fuzeLed(0,cols);
 ok(e.n===Math.round(cols/2),'LED: an arm drains as it waits');
}

// --- the hooks (one line each where the module is called) ---
function wiring(){
 const cnt=(s,k)=>s.split(k).length-1;
 ok(cnt(PHYS,'boostLive(r)')>=5&&!/S\.eff\[r\.team\]\.boost>S\.time&&boostSwing\(r\)/.test(PHYS),'physics: every boosted test goes through boostLive');
 ok(cnt(PHYS,'if(S.fuze)fuzeContact(b,r,i,trapping,!!sb)')===2,'physics: both contact passes call fuzeContact');
 ok(cnt(PHYS,'if(S.fuze)fuzePin(r,b)')===1,'physics: the pin catch calls fuzePin');
 ok(/b\.fuR===s\?CONFIG\.fuze\.blastAt/.test(PHYS),'physics: a Fuze ball blasts at blastAt');
 ok(/boostLive\(r\)/.test(rd('js/boost.js'))&&/fuzeUntil\(t\)/.test(rd('js/boost.js')),'boost: the hit and the glow read the Fuze');
 ok(/if\(S\.fuze\)fuzeAiKick\(r,name\)/.test(rd('js/rods.js')),'rods: kickRod offers the AI its arm');
 const IN=rd('js/input.js');ok(/a==='fuze'/.test(IN)&&/just\[10\]&&S\.fuze\)fuzeArm\(s\)/.test(IN),'input: the binding and L3 arm');
 ok(/S\.fuze=typeof fuzeStart==='function'\?fuzeStart\(mode\):null/.test(rd('js/flow.js'))&&/if\(S\.fuze\)fuzeGoal\(team,b\)/.test(rd('js/flow.js')),'flow: match start and goal');
 const MO=rd('js/moments.js');ok(/fuzeGoalKind\(team,b\)\)return'fuze'/.test(MO)&&/fuzeSave\(sp\.team\)/.test(MO)&&/fuzeWood\(b\)/.test(MO),'moments: goal kind, save, woodwork');
 ok(/if\(S\.fuze\)fuzeTick\(\)/.test(rd('js/main.js')),'main: the tick');
 ok(/b\.fuR=b\.fuc=b\.fus=null/.test(rd('js/balls.js')),'balls: a hard set forgets the Fuze records');
 ok(/'js\/fuze\.js'/.test(rd('index.html')),'index.html loads it');
 const SW=rd('js/show.js');ok(/fuzeLedOn\(\)/.test(SW)&&/fz=fl\?fuzeLed\(i,cols\)/.test(SW)&&/if\(fz\)fuzeLedDraw\(d\.cx,fz,i,cols,B\.rows\)/.test(SW)&&/-\(fl\?fl\.lift:0\)/.test(SW),'show: the boards draw the meter and lift the text');
}

function run(fz,phys){const p0=pass,f0=fail,fl=fails.length;suite(boot(fz,phys));const r={pass:pass-p0,fail:fail-f0,msgs:fails.slice(fl)};pass=p0;fail=f0;fails.length=fl;return r;}

const base=run(FUZE,PHYS);
wiring();
pass+=base.pass;fail+=base.fail;fails.push(...base.msgs);

// --- mutations: each must break the suite ---
let killed=0,missed=0;
function mutate(name,file,a,b){
 const src=file==='phys'?PHYS:FUZE;
 if(src.indexOf(a)<0){missed++;console.log('  MUTATION ANCHOR LOST: '+name);return;}
 const m=src.replace(a,b);if(m===src){missed++;console.log('  MUTATION NO-OP: '+name);return;}
 let r;try{r=file==='phys'?run(FUZE,m):run(m,PHYS);}catch(e){r={fail:1};}
 if(r.fail>base.fail)killed++;else{missed++;console.log('  MUTATION SURVIVED: '+name);}
}
mutate('backward passes count','fz','(r.x-prev.r.x)*r.kickDir>0','true');
mutate('a man bouncing it alone is tic-tac','fz','q.i!==i&&','');
mutate('no tic-tac cap','fz','&&(b.fun||0)<FZC.ttMax','');
mutate('spending keeps the meter','fz','F.m[t]=0;b.fuR=r;','b.fuR=r;');
mutate('a fizzle costs nothing','fz','F.m[t]=FZC.max*FZC.fizzleKeep;','F.m[t]=FZC.max;');
mutate('passes carry the Fuze','fz',"(k==='pass'||k==='pinPass')",'false');
mutate('arms over a boost','fz','||S.eff[t].boost>S.time)return false;',')return false;');
mutate('AI spends a player team\'s meter','fz','||isUserRod(r)||fuzeHuman(t))return;','||isUserRod(r))return;');
mutate('a goal keeps the arm','fz','if(a&&!a.spent)F.arm[t]=null;','');
mutate('still pins count','fz','Math.hypot(b.v.x,b.v.z)<FZC.pinV','false');
mutate('no behind multiplier','fz','S.score[1-t]-S.score[t]>=B.by?B.mult:1','1');
mutate('any seat spends it','fz','if(a.seat?seatOf(r)!==a.seat:a.rod!==r)return false;','');
mutate('the Fuze strike refills','fz',' if(!spent){',' if(true){');
mutate('an opponent touch keeps the tic-tac chain','fz','b.fun=0;b.fus=null;','b.fun=0;');
mutate('both boards fill from the left','fz','t?0:cols-f.n','0');
mutate('LED full stays in the kit','fz','const c=hot?','const c=false?');
mutate('LED lights in the menus','fz',"&&S.phase!=='menu'?L:null",'?L:null');
mutate('LED meter ignores the arm\'s drain','fz',"const fr=a?(a.spent?0:clamp((a.until-S.time)/FZC.armT,0,1)):clamp(F.m[t]/FZC.max,0,1);\n const n=","const fr=clamp(F.m[t]/FZC.max,0,1);\n const n=");
mutate('boostLive ignores the Fuze','phys','||(!!S.fuze&&fuzeArmed(r))','');

console.log('fuze-harness: '+pass+' pass, '+fail+' fail; mutations '+killed+' killed, '+missed+' missed');
for(const m of fails)console.log('  FAIL '+m);
process.exit(fail||missed?1:0);
