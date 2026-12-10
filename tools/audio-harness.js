// audio-harness.js: headless tests for js/audio.js (samples, routing, room, crowd, stand-ins, menu music). Run: node tools/audio-harness.js
// boots three.js + core.js + config.js + audio.js in one vm against a MOCK WebAudio that records every node and connection, so routing is checked as a graph (does this sound reach the UI bus? through a panner? into the room?); the pure DSP (auVox, auIR, auClaps) is measured on its real output
// every assertion also runs against MUTANTS of audio.js; each must break one, and a drifted anchor reports itself
'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const ROOT=path.resolve(__dirname,'..'),rd=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
const THREESRC=rd('vendor/three.bundle.js'),CORE=rd('js/core.js'),CFG=rd('js/config.js'),AUDIO=rd('js/audio.js');
const MF=require('./build_audio_manifest.js');

/* ---- mock WebAudio ------------------------------------------------------------------------ */
function mockAudio(made){
 const P=v=>({value:v,setValueAtTime(x){this.value=x;},linearRampToValueAtTime(x){this.value=x;},
  exponentialRampToValueAtTime(x){this.value=x;},setTargetAtTime(x,t,tc){this.value=x;this.target=x;this.tc=tc;}});
 function node(kind,o){const n=Object.assign({kind,conns:[],off:false,
  connect(t){this.conns.push(t);return t;},
  disconnect(t){if(t)this.conns=this.conns.filter(x=>x!==t);else{this.conns=[];this.off=true;}}},o);made.push(n);return n;}
 return function Ctx(){
  this.currentTime=10;this.sampleRate=48000;this.destination=node('dest');
  this.createGain=()=>node('gain',{gain:P(1)});
  this.createBiquadFilter=()=>node('biquad',{type:'lowpass',frequency:P(350),Q:P(1),gain:P(0)});
  this.createOscillator=()=>node('osc',{type:'sine',frequency:P(440),start(){},stop(){}});
  this.createBufferSource=()=>node('src',{buffer:null,loop:false,playbackRate:P(1),start(t,off){this.at=t;this.startedAt=t;this.started=true;},stop(t){this.stopAt=t;this.stopped=true;}});
  this.createStereoPanner=()=>node('pan',{pan:P(0)});
  this.createConvolver=()=>node('conv',{buffer:null,normalize:true});
  this.createDynamicsCompressor=()=>node('comp',{threshold:P(0),knee:P(0),ratio:P(1),attack:P(0),release:P(0)});
  this.createBuffer=(ch,len,sr)=>({numberOfChannels:ch,length:len,sampleRate:sr,duration:len/sr,
   _d:[...Array(ch)].map(()=>new Float32Array(len)),getChannelData(i){return this._d[i];},copyToChannel(a,i){this._d[i].set(a);}});
 };
}
const reach=(a,b,seen=new Set())=>{if(a===b)return true;if(!a||seen.has(a))return false;seen.add(a);return a.conns.some(n=>reach(n,b,seen));};
const path2=(a,b,kind,seen=new Set())=>{   // is there a path a→b that passes a node of `kind`?
 if(!a||seen.has(a))return false;seen.add(a);
 return a.conns.some(n=>(n.kind===kind&&reach(n,b))||path2(n,b,kind,seen));};

function boot(src){
 const made=[],timers=[];
 const ctx={console,Math,Object,Array,Float32Array,Float64Array,Uint16Array,Uint32Array,Int32Array,Uint8Array,Int8Array,Int16Array,
  Uint8ClampedArray,Symbol,Map,Set,WeakMap,JSON,Number,String,Boolean,Error,TypeError,Date,parseInt,parseFloat,isFinite,isNaN,Promise,
  performance:{now:()=>0},setTimeout:(f,ms)=>{timers.push({f,ms});return timers.length;},
  addEventListener(){},document:{addEventListener(){},hidden:false,hasFocus:()=>true}};
 ctx.self=ctx.window=ctx.globalThis=ctx;vm.createContext(ctx);
 vm.runInContext(THREESRC,ctx);
 ctx.window.AudioContext=mockAudio(made);
 for(const [f,s] of [['js/core.js',CORE],['js/config.js',CFG],['js/audio.js',src]])new vm.Script(s,{filename:f}).runInContext(ctx);
 new vm.Script('globalThis.__a={Au,AUSND,AUC,AUMIX,AU_UI,AU_STING,AUREACT,CONFIG,cfg};').runInContext(ctx);
 // a camera behind the red goal-end, looking down the table: +x on screen is the ball moving right
 const cam=new ctx.THREE.PerspectiveCamera(55,1.6,1,700);cam.position.set(0,60,120);cam.lookAt(0,0,0);cam.updateMatrixWorld(true);
 ctx.camera=cam;
 ctx.S={phase:'play',balls:[]};
 ctx.activeRoom=ctx.__a.CONFIG.rooms.saucer;
 return Object.assign(ctx.__a,{ctx,made,timers});
}
const buf=(A,secs)=>{const b=new A.ctx.window.AudioContext().createBuffer(2,Math.round(48000*(secs||.2)),48000);return b;};
const ball=(x,z,key)=>({m:{position:{x,y:2,z}},key:key||'classic'});

/* ---- DSP measures --------------------------------------------------------------------------- */
const rms=(a,i0,i1)=>{let s=0;for(let i=i0;i<i1;i++)s+=a[i]*a[i];return Math.sqrt(s/Math.max(1,i1-i0));};
const db=x=>20*Math.log10(x||1e-12);
const hfRatio=(a,i0,i1)=>{let e=0,d=0;for(let i=i0+1;i<i1;i++){e+=a[i]*a[i];const q=a[i]-a[i-1];d+=q*q;}return d/Math.max(1e-12,e);};
function envSpec(a,sr){   // amplitude envelope at 100 Hz → power in a band of modulation frequencies
 const hop=sr/100,n=Math.floor(a.length/hop),e=new Float64Array(n);
 for(let k=0;k<n;k++){let s=0;for(let i=0;i<hop;i++)s+=Math.abs(a[k*hop+i]);e[k]=s/hop;}
 const m=e.reduce((x,y)=>x+y,0)/n;for(let k=0;k<n;k++)e[k]-=m;
 return (f0,f1)=>{let p=0;for(let f=f0;f<=f1;f+=.25){let re=0,im=0;for(let k=0;k<n;k++){const w=2*Math.PI*f*k/100;re+=e[k]*Math.cos(w);im+=e[k]*Math.sin(w);}p+=re*re+im*im;}return p;};}
const drain=g=>{while(!g.step(8192));return g;};
// energy between f0 and f1 Hz (a Goertzel every 25 Hz over the whole signal)
function band(a,sr,f0,f1){let p=0;for(let f=f0;f<=f1;f+=25){const w=2*Math.PI*f/sr,c=2*Math.cos(w);let s1=0,s2=0;
 for(let i=0;i<a.length;i++){const s=a[i]+c*s1-s2;s2=s1;s1=s;}p+=s1*s1+s2*s2-c*s1*s2;}return p;}

/* ---- the suite: returns failure messages ------------------------------------------------------ */
function suite(src,verbose){
 const fails=[];let pass=0;
 const ok=(name,c,x)=>{if(c)pass++;else fails.push(name+(x!==undefined?'  ('+JSON.stringify(x)+')':''));};
 let A;try{A=boot(src);}catch(e){return{fails:['boot: '+e.message],pass};}
 const {ctx,Au,AUSND,AUC,AUMIX,AU_UI,AU_STING,AUREACT,CONFIG,cfg}=A;
 try{
 /* 1. pure helpers */
 {const r=ctx.auRng(5),s=ctx.auRng(5);let same=true,inr=true;for(let i=0;i<200;i++){const a=r(),b=s();if(a!==b)same=false;if(!(a>=0&&a<1))inr=false;}
  ok('auRng is deterministic per seed',same);ok('auRng stays in [0,1)',inr);}
 {let last=-1,rep=0;const used=new Set(),r=ctx.auRng(9);
  for(let i=0;i<3000;i++){const k=ctx.auPick(3,last,r());if(k===last)rep++;used.add(k);last=k;}
  ok('round-robin never plays the same take twice running',rep===0,rep);ok('round-robin uses every take',used.size===3,[...used]);
  const firsts=new Set();for(let i=0;i<200;i++)firsts.add(ctx.auPick(4,-1,i/200));
  ok('with no previous take every take can come first',firsts.size===4,[...firsts]);
  ok('a single take is always take 0',ctx.auPick(1,0,.7)===0);}
 {const j={loop_start_sample:360000,loop_end_sample:3240000,sample_rate:48000},pts=(j,d)=>JSON.stringify(ctx.auLoopPts(j,d));
  ok('a track\'s sidecar gives its loop in seconds',pts(j,67.5)==='[7.5,67.5]',pts(j,67.5));
  ok('no sidecar loops the whole track',pts(null,30)==='[0,30]');
  ok('a sidecar past the end of the file is ignored',pts(j,40)==='[0,40]');
  ok('a backwards sidecar is ignored',pts({loop_start_sample:9,loop_end_sample:3,sample_rate:1},20)==='[0,20]');}
 ok('auLin interpolates',Math.abs(ctx.auLin([[0,0],[1,10]],.25)-2.5)<1e-9);
 ok('auLin clamps past the end',ctx.auLin([[0,0],[1,10]],3)===10);
 /* 2. pan follows the screen */
 {const r=ctx.auPanOf(ball(0,40)),l=ctx.auPanOf(ball(0,-40)),c=ctx.auPanOf(ball(0,0));
  // camera at +z looking at the origin: world +x is screen RIGHT
  const R=ctx.auPanOf(ball(40,0)),L=ctx.auPanOf(ball(-40,0));
  ok('a ball on the right of the screen pans right',R>.2,R);ok('…and on the left pans left',L<-.2,L);
  ok('a centred ball is centred',Math.abs(c)<.02,c);ok('depth alone barely pans',Math.abs(r)<.1&&Math.abs(l)<.1,[r,l]);
  ok('a position with no numbers is centred',ctx.auPanOf({x:NaN,y:0,z:0})===0);
  const far=ctx.auPanOf(ball(5000,0));ok('pan is clamped to ±1',far<=1&&far>0.9,far);}
 /* 3. the room impulse */
 {const sr=48000,Ap=Object.assign({},AUMIX.reverb.def,AUMIX.reverb.rooms.pub),ir=ctx.auIR(sr,Ap,3),L=ir[0],pre=Math.floor(sr*Ap.pre);
  ok('impulse length = pre + 1.1 × decay',L.length===pre+Math.ceil(sr*Ap.decay*1.1),L.length);
  let z=true;for(let i=0;i<pre;i++)if(L[i]!==0)z=false;ok('nothing before the pre-delay',z);
  const w=Math.floor(sr*.06),t1=pre+Math.floor(sr*.05),t2=pre+Math.floor(sr*Ap.decay*.8),
   want=-60*(.8*Ap.decay-.05)/Ap.decay,got=db(rms(L,t2,t2+w))-db(rms(L,t1,t1+w));
  ok('the tail falls at the room\'s RT60',Math.abs(got-want)<3,{got:+got.toFixed(1),want:+want.toFixed(1)});
  ok('the tail darkens as it goes',hfRatio(L,t2,t2+w)<hfRatio(L,t1,t1+w)*.5,[hfRatio(L,t1,t1+w),hfRatio(L,t2,t2+w)]);
  const again=ctx.auIR(sr,Ap,3)[0];let id=true;for(let i=0;i<L.length;i+=97)if(again[i]!==L[i])id=false;ok('impulse is deterministic',id);
  let c=0,ea=0,eb=0;const R=ir[1];for(let i=t1;i<t2;i++){c+=L[i]*R[i];ea+=L[i]*L[i];eb+=R[i]*R[i];}
  ok('the two ears are decorrelated',Math.abs(c/Math.sqrt(ea*eb))<.3,c/Math.sqrt(ea*eb));
  const sal=ctx.auIR(sr,Object.assign({},AUMIX.reverb.def,AUMIX.reverb.rooms.saucer),3)[0];
  ok('a bigger room rings longer',sal.length>L.length*1.5,[sal.length,L.length]);}
 /* 4. the synthesized crowd */
 {const sr=24000,g=drain(ctx.auVox({sr,secs:4,voices:24,seed:11,xf:.5})),L=g.L,R=g.R;
  let fin=true,pk=0;for(let i=0;i<L.length;i++){if(!isFinite(L[i])||!isFinite(R[i]))fin=false;pk=Math.max(pk,Math.abs(L[i]),Math.abs(R[i]));}
  ok('bed is finite',fin);ok('bed is normalised to 0.9',Math.abs(pk-.9)<1e-3,pk);ok('bed is not silent',rms(L,0,L.length)>.05,rms(L,0,L.length));
  ok('the loop is exactly its length (the overrun is folded into the start)',L.length===sr*4,L.length);
  let md=0;for(let i=1;i<L.length;i++)md+=Math.abs(L[i]-L[i-1]);md/=L.length-1;
  ok('the loop seam is as smooth as anywhere else',Math.abs(L[L.length-1]-L[0])<5*md&&Math.abs(R[R.length-1]-R[0])<5*md,{seam:Math.abs(L[L.length-1]-L[0]),md});
  let c=0,ea=0,eb=0;for(let i=0;i<L.length;i++){c+=L[i]*R[i];ea+=L[i]*L[i];eb+=R[i]*R[i];}
  ok('the room is spread across both ears',c/Math.sqrt(ea*eb)<.9,c/Math.sqrt(ea*eb));
  const one=drain(ctx.auVox({sr,secs:8,voices:1,groups:1,seed:4,xf:.2})),sp=envSpec(one.L,sr),syl=sp(3,7),fast=sp(14,30);
  ok('one voice speaks in syllables (3-7 Hz modulation)',syl>3*fast,{syl,fast});
  // inside a phrase the level keeps DIPPING between syllables (a drone only dips at phrase edges)
  const hop=240,e=[];for(let k=0;k+hop<=one.L.length;k+=hop){let t=0;for(let i=0;i<hop;i++)t+=Math.abs(one.L[k+i]);e.push(t/hop);}
  const gm=Math.max(...e);let act=0,dip=0;for(let k=15;k<e.length-15;k++){const lm=Math.max(...e.slice(k-15,k+15));if(lm<.2*gm)continue;act++;if(e[k]<.3*lm)dip++;}
  ok('…and dips between them',dip/act>.22,dip/act);}
 {const sr=24000,mk=v=>drain(ctx.auVox({sr,seed:3,voices:6,shape:{len:.8,jit:0,env:[[0,1],[.8,1]],vow:[[0,v]],pit:[[0,1]]}})).L;
  // ee has its second formant up at 2240 Hz, oo down at 900: compare the two regions in each
  const i=mk('i').slice(2000),u=mk('u').slice(2000),ri=band(i,sr,2000,2500)/band(i,sr,800,1000),ru=band(u,sr,2000,2500)/band(u,sr,800,1000);
  ok('the vowel filters shape the voices (ee has its energy high, oo low)',ri>4*ru,{ee:ri,oo:ru});}
 {const sr=24000,sh=AUREACT.ooh,g=drain(ctx.auVox({sr,seed:31,shape:sh,voices:sh.voices,lift:sh.lift})).L,n=g.length,w=Math.floor(sr*.05);
  let best=0,at=0;for(let k=0;k+w<n;k+=w){const r=rms(g,k,k+w);if(r>best){best=r;at=k/sr;}}
  ok('an ooh swells from nothing',rms(g,0,Math.floor(sr*.02))<best*.2);ok('…peaks early on',at>.15&&at<.9,at);ok('…and dies away',rms(g,n-w,n)<best*.15);
  ok('the reaction lasts its shape',n===Math.floor(sr*sh.len),n);}
 {const g=ctx.auClaps({sr:24000,seed:47,secs:3,people:30,env:[[0,1],[3,1]]}),L=g.L;
  let on=0,prev=0;const w=48;for(let k=0;k+w<L.length;k+=w){const r=rms(L,k,k+w);if(r>prev*3&&r>.05)on++;prev=r;}
  ok('applause is many separate claps',on>60,on);}
 /* 5. the graph */
 cfg.sound=true;cfg.ambience=true;Au.init();
 ok('init built the buses',!!(Au.mg&&Au.cb&&Au.ub&&Au.sum));
 ok('menus reach the output',reach(Au.ub,Au.sum));ok('the crowd reaches the output through the room band-limit',path2(Au.cb,Au.sum,'biquad'));
 ok('music reaches the output on a bus of its own',reach(Au.mu,Au.sum)&&Au.mu!==Au.ub&&Au.mu!==Au.mg&&Au.mu!==Au.cb);
 ok('a room was applied at init',Au.rv&&Au.rv.id==='saucer',Au.rv&&Au.rv.id);
 const osc=()=>A.made.filter(n=>n.kind==='osc').length,srcs=()=>A.made.filter(n=>n.kind==='src').length;
 {const o0=osc();Au.kick(60,{},ball(40,0));
  ok('with no recording the kick is synthesized',osc()>o0);
  const lastSrc=A.made.filter(n=>n.kind==='src').pop();
  ok('…panned by the ball',path2(lastSrc,Au.mg,'pan'));
  ok('…and sent into the room',reach(lastSrc,Au.rv.f));}
 ok('an unknown id plays nothing',Au.play('no_such_sound')===false);
 {const recorded=buf(A);Au.bank.ball_post=[recorded];Au.bank.ball_post_classic=[recorded];
  Au.ctx.currentTime+=1;const o0=osc(),s0=srcs();Au.post(60,{freqs:[523,832,1290,1900]},ball(40,0));
  const rings=A.made.filter(n=>n.kind==='osc').slice(o0),sources=A.made.filter(n=>n.kind==='src').slice(s0);
  ok('post hits use the original synthesized ring even with recorded takes loaded',rings.length===4&&sources.every(n=>n.buffer!==recorded));
  ok('the synthesized post is panned and sent into the room',rings.every(n=>path2(n,Au.mg,'pan')&&reach(n,Au.rv.f)));
  delete Au.bank.ball_post;delete Au.bank.ball_post_classic;}
 {const b1=buf(A),b2=buf(A),b3=buf(A),bh=buf(A),bf=buf(A);Au.bank.ball_kick=[b1,b2,b3];Au.bank.ball_kick_hard=[bh];Au.bank.ball_kick_fire=[bf];
  const fired=()=>A.made.filter(n=>n.kind==='src').pop().buffer;
  Au.ctx.currentTime+=1;const o0=osc();Au.kick(30,{},ball(0,0));
  ok('a recorded kick replaces the synthesized one',osc()===o0&&[b1,b2,b3].includes(fired()));
  Au.ctx.currentTime+=1;Au.kick(88,{},ball(0,0));ok('a hard hit plays the _hard take',fired()===bh);
  const bl0=AUSND.ball_kick.balls;AUSND.ball_kick.balls=false;
  Au.ctx.currentTime+=1;Au.kick(30,{},ball(0,0,'fire'));ok('balls:false: a fireball plays the shared take',[b1,b2,b3].includes(fired()));
  Au.ctx.currentTime+=1;Au.kick(88,{},ball(0,0,'fire'));ok('…and the shared hard take',fired()===bh);
  AUSND.ball_kick.balls=true;
  Au.ctx.currentTime+=1;Au.kick(30,{},ball(0,0,'fire'));ok('a fireball plays its own take',fired()===bf);
  Au.ctx.currentTime+=1;Au.kick(88,{},ball(0,0,'fire'));ok('…and its own take for a hard hit with no hard set of its own',fired()===bf);
  const bfh=buf(A);Au.bank.ball_kick_hard_fire=[bfh];Au.ctx.currentTime+=1;Au.kick(88,{},ball(0,0,'fire'));ok('…its own hard set when it has one',fired()===bfh);
  Au.ctx.currentTime+=1;Au.kick(30,{},ball(0,0,'fire'));ok('…never for a soft touch',fired()===bf);delete Au.bank.ball_kick_hard_fire;AUSND.ball_kick.balls=bl0;
  let last=null,rep=0;for(let i=0;i<60;i++){Au.ctx.currentTime+=1;Au.kick(20,{},ball(0,0));const f=fired();if(f===last)rep++;last=f;}
  ok('recorded kicks never repeat a take back to back',rep===0,rep);
  Au.ctx.currentTime+=1;const s0=srcs();Au.kick(20,{},ball(0,0));Au.kick(20,{},ball(0,0));
  ok('the voice gate holds back a second kick in the same instant',srcs()===s0+1,srcs()-s0);
  const v0=A.made.filter(n=>n.kind==='gain').length;Au.ctx.currentTime+=1;Au.kick(5,{},ball(0,0));
  const gSoft=A.made.filter(n=>n.kind==='gain')[v0].gain.value;Au.ctx.currentTime+=1;Au.kick(60,{},ball(0,0));
  const gHard=A.made.filter(n=>n.kind==='gain')[v0+3].gain.value;
  ok('a soft touch is quieter than a firm one',gSoft<gHard*.6,[gSoft,gHard]);
  delete Au.bank.ball_kick;delete Au.bank.ball_kick_hard;delete Au.bank.ball_kick_fire;}
 // Sound Lab takes keep the lab's balance: at the speed a take was rendered at it plays at lab.gain x its trim
 {const D=AUSND.ball_kick,G=AUMIX.lab.gain,j0=D.volJ;D.volJ=0;Au.bank.ball_kick=[buf(A)];Au.bank.ball_kick_hard=[buf(A)];
  const g=p=>{Au.ctx.currentTime+=1;Au.play('ball_kick',{p,src:ball(0,0)});return A.made.filter(n=>n.kind==='src').pop().conns[0].gain.value/Au.vol;};
  ok('every Sound Lab hit and loop is marked lab',['ball_kick','ball_wall','ball_floor','ball_post','ball_goal','ball_drop','rod_bump','rod_spin',...AUMIX.loops.roll.ids,...AUMIX.loops.slide.ids].every(id=>AUSND[id].lab));
  ok('a lab kick at its render speed plays at lab.gain',Math.abs(g(D.pAt*D.pRef)-G*D.vol)<1e-9,[g(D.pAt*D.pRef),G]);
  ok('…and its hard set at its own render speed',Math.abs(g(D.pAtHard*D.pRef)-G*D.vol)<1e-9,g(D.pAtHard*D.pRef));
  ok('…a harder hit than the render is louder still',g(D.pRef)>G*D.vol*1.02,g(D.pRef));
  D.volJ=j0;delete Au.bank.ball_kick;delete Au.bank.ball_kick_hard;}
 // venue variants: a sound with `by` plays <id>_<tableId> / <id>_<pitchId> where that set exists
 {const bw=buf(A),ba=buf(A),bf=buf(A),bc=buf(A),bx=buf(A),t0=cfg.table,p0=cfg.pitch;
  Au.bank.ball_wall=[bw];Au.bank.ball_wall_arena=[ba];Au.bank.ball_floor=[bf];Au.bank.ball_floor_cork=[bc];Au.bank.ball_floor_arena=[bx];
  const fired=()=>A.made.filter(n=>n.kind==='src').pop().buffer,hit=id=>{Au.ctx.currentTime+=1;Au.play(id,{p:40,src:ball(0,0)});return fired();};
  cfg.table='classic';cfg.pitch='royal';
  ok('a table sound on a table with no set of its own plays the base take',hit('ball_wall')===bw);
  cfg.table='arena';ok('…and the table\'s own take on that table',hit('ball_wall')===ba);
  {const bk=buf(A);Au.bank.ball_wall_cannon=[bk];Au.ctx.currentTime+=1;Au.play('ball_wall',{p:40,src:ball(0,0,'cannon')});
   ok('a ball type\'s own wall take beats the table\'s',fired()===bk);ok('…and other balls keep the table\'s',hit('ball_wall')===ba);delete Au.bank.ball_wall_cannon;}
  ok('a pitch sound ignores the table',hit('ball_floor')===bf);
  cfg.pitch='cork';ok('…and follows the pitch',hit('ball_floor')===bc);
  delete Au.bank.ball_floor;ok('a venue set plays even with no base take',hit('ball_floor')===bc);
  cfg.pitch='royal';ok('…and elsewhere the sound is synthesized again',Au.play('ball_floor',{p:40,src:ball(0,0)})===false);
  for(const k of ['ball_wall','ball_wall_arena','ball_floor_cork','ball_floor_arena'])delete Au.bank[k];cfg.table=t0;cfg.pitch=p0;}
 {Au.ctx.currentTime+=1;const o0=osc();Au.ui('back');
  const o=A.made.filter(n=>n.kind==='osc').slice(o0);
  ok('a menu sound is synthesized with no recording',o.length>0);ok('…and lands on the menu bus',o.every(n=>reach(n,Au.ub))&&!o.some(n=>reach(n,Au.mg)));
  const o1=osc();Au.ui('click');ok('two menu sounds in the same instant: the first wins',osc()===o1);
  Au.ctx.currentTime+=1;const f0=osc();Au.ui('nonsense');ok('an unknown menu kind still clicks',osc()-f0===AU_UI.click.length*4,osc()-f0);
  Au.ctx.currentTime+=1;Au.bank.ui_move=[buf(A)];const s0=srcs();Au.ui('move');const s=A.made.filter(n=>n.kind==='src').pop();
  ok('a recorded menu sound plays on the menu bus',srcs()===s0+1&&reach(s,Au.ub)&&!reach(s,Au.mg));delete Au.bank.ui_move;}
 {Au.ctx.currentTime+=1;Au.exc=0;const s0=srcs();Au.react('roar');
  ok('no recording and no stand-in yet: a reaction is skipped, not faked',srcs()===s0&&Au.exc===0);
  Au.syn.crowd_roar=buf(A,2);Au.react('roar');const s=A.made.filter(n=>n.kind==='src').pop();
  ok('the stand-in roar plays on the crowd bus',srcs()===s0+1&&reach(s,Au.cb));ok('…and lifts the room',Au.exc>.99,Au.exc);
  ok('…and sends into the room',reach(s,Au.rv.c));
  Au.ctx.currentTime+=1;cfg.ambience=false;const s1=srcs();Au.react('roar');ok('crowd off: no reactions',srcs()===s1);cfg.ambience=true;}
 {Au.ctx.currentTime+=5;Au.exc=0;delete Au.syn.crowd_roar;const o0=osc();Au.goal('goal');   // no roar: the lift must come from the goal itself (the LEDs read it)
  ok('a goal plays the brass stinger',osc()-o0===AU_STING.goal.brass.length*2,osc()-o0);ok('…and the room goes up',Au.exc===1);
  const fr=A.made.filter(n=>n.kind==='osc').slice(o0).map(n=>n.frequency.value);
  ok('…ending higher than it starts (not a sad trombone)',Math.max(...fr.slice(-4))>fr[0],fr);
  Au.ctx.currentTime+=5;Au.exc=0;const o1=osc();Au.goal('trophy');
  ok('a trophy is the gold: bells',A.made.filter(n=>n.kind==='osc').slice(o1).some(n=>n.frequency.value>2000));ok('…with no roar',Au.exc===0,Au.exc);}
 /* 6. the room */
 {const old=Au.rv;ctx.activeRoom=CONFIG.rooms.open;Au.tick(1/60);
  ok('a room change builds a new reverb',Au.rv!==old&&Au.rv.id==='open');
  ok('Void\'s crowd is band-limited like a comms feed',Au.cLp.frequency.value===AUMIX.reverb.rooms.open.crowdLp,Au.cLp.frequency.value);
  ok('each room has its own impulse',Au.irs.open&&Au.irs.saucer&&Au.irs.open!==Au.irs.saucer);
  const t=A.timers.pop();t.f();ok('the old room is let go once its tail is done',old.f.off&&old.c.off);
  ok('the bed feeds the new room',reach(Au.bed.g,Au.rv.c)&&!Au.bed.g.conns.some(n=>reach(n,old.c)&&!reach(n,Au.rv.c)));
  ctx.activeRoom=CONFIG.rooms.saucer;Au.tick(1/60);
  const b=buf(A,1);Au.bank.ir_moon=[b];ctx.activeRoom=CONFIG.rooms.moon;Au.tick(1/60);
  ok('a recorded impulse plays at its own level, unnormalized',Au.rv.id==='moon'&&Au.rv.f.buffer===b&&Au.rv.f.normalize===false&&Au.rv.c.normalize===false,[Au.rv.f.normalize,Au.rv.c.normalize]);
  delete Au.bank.ir_moon;ctx.activeRoom=CONFIG.rooms.saucer;Au.tick(1/60);
  ok('a generated impulse is normalized',Au.rv.f.buffer===Au.irs.saucer&&Au.rv.f.normalize===true&&Au.rv.c.normalize===true,Au.rv.f.normalize);}
 /* 6b. the room ambience */
 {const m=Au.amb,AMB=AUMIX.ambience,want=AMB.rooms[Au.rv.id],b=buf(A,1);
  m.tr[want]=b;ctx.S.phase='play';Au.tick(1/60);const s=m.src;
  ok('the room ambience plays in a match',!!s&&m.cur===want);
  ok('…on the ambience bus',!!s&&reach(s,Au.ab)&&!reach(s,Au.mg)&&!reach(s,Au.mu)&&!reach(s,Au.cb));
  ctx.S.phase='menu';Au.tick(1/60);
  ok('…and not in the menus',!!s&&s.stopAt>0&&!m.src);
  ctx.S.phase='play';}
 /* 7. the bed */
 {Au.syn.crowd_bed_calm=buf(A,1);Au.syn.crowd_bed_wild=buf(A,1);Au.bedSync();const B=Au.bed,cl=B.layers.find(l=>l.t==='calm'),wl=B.layers.find(l=>l.t==='wild');
  ok('the stand-in bed has a calm and a wild layer',!!(cl&&wl)&&B.layers.length===2);
  Au.exc=0;ctx.S.balls=[];for(let i=0;i<300;i++){Au.exc=0;Au.tick(1/60);}
  ok('a quiet room is the calm layer',cl.g.gain.value>.95&&wl.g.gain.value<.25,[cl.g.gain.value,wl.g.gain.value]);
  ok('the bed is audible in a match',B.g.gain.value>AUC.volLo*.9,B.g.gain.value);
  for(let i=0;i<120;i++){Au.exc=1;Au.tick(1/60);}
  ok('a big moment is the wild layer',wl.g.gain.value>.95&&cl.g.gain.value<.05,[cl.g.gain.value,wl.g.gain.value]);
  const x=B.x;B.x=.5;Au.exc=.38;Au.bedTick(0);   // hold at the midpoint: equal power, not equal gain
  const e=cl.g.gain.value**2+wl.g.gain.value**2;ok('the crossfade is equal-power',Math.abs(e-1)<.02,e);B.x=x;
  for(let i=0;i<600;i++){Au.exc=0;Au.tick(1/60);}const quiet=B.ten;
  ctx.S.balls=[ball(CONFIG.table.L/2-4,0)];for(let i=0;i<180;i++){Au.exc=0;Au.tick(1/60);}
  ok('a ball in an attacking third builds tension',B.ten>.6&&quiet<.01,[quiet,B.ten]);
  ok('…which the crowd can be heard building on',B.x>AUC.base+.1,B.x);
  ctx.S.phase='menu';for(let i=0;i<120;i++)Au.tick(1/60);ok('no crowd in the menus',B.g.gain.value===0,B.g.gain.value);ctx.S.phase='play';ctx.S.balls=[];}
 /* 7b. the rest of the recorded ids */
 {Au.ctx.currentTime+=5;Au.bank.ball_goal=[buf(A)];const G=AUSND.ball_goal,on=G.on,s0=srcs();Au.goalIn(ball(55,0));ok('ball_goal on:false plays nothing',on!==false||srcs()===s0,srcs()-s0);
  G.on=true;Au.ctx.currentTime+=5;const sg=srcs();Au.goalIn(ball(55,0));G.on=on;
  ok('the ball dropping into the goal plays its take, panned',srcs()===sg+1&&path2(A.made.filter(n=>n.kind==='src').pop(),Au.mg,'pan'));
  const s1=srcs();Au.drop(ball(0,0));ok('recorded-only sounds are silent without a file',srcs()===s1);delete Au.bank.ball_goal;}
 /* 7c. the menu music */
 {const m=Au.mx,b=buf(A,4),MU=AUMIX.music,live=()=>A.made.filter(n=>n.kind==='src'&&n.buffer===b);
  ctx.S.phase='menu';Au.tick(1/60);ok('no track decoded: nothing plays',live().length===0);
  m.tr.menu={buf:b,ls:1,le:3};
  ctx.S.phase='play';Au.tick(1/60);ok('no match track decoded: no music in a match',live().length===0);
  ctx.introLeft=false;ctx.S.phase='menu';Au.tick(1/60);ok('…nor behind the intro',live().length===0);
  ctx.introLeft=true;Au.tick(1/60);const s=live()[0];
  ok('the menus play the track',live().length===1&&s.started===true);
  ok('…on the music bus',!!s&&reach(s,Au.mu)&&!reach(s,Au.mg)&&!reach(s,Au.ub));
  ok('…the intro once, then its loop',!!s&&s.loop===true&&s.loopStart===1&&s.loopEnd===3,s&&[s.loop,s.loopStart,s.loopEnd]);
  ok('…at the configured level',!!m.g&&Math.abs(m.g.gain.value-MU.vol)<1e-9,m.g&&m.g.gain.value);
  Au.tick(1/60);ok('one voice, not one a frame',live().length===1,live().length);
  const g=m.g,t=Au.ctx.currentTime;ctx.S.phase='count';Au.tick(1/60);
  ok('a match fades it out and stops it',!!g&&g.gain.target===0&&!!s&&Math.abs(s.stopAt-t-MU.fadeOut)<1e-6,[g&&g.gain.target,s&&s.stopAt]);
  ctx.S.phase='menu';Au.tick(1/60);ok('back in the menus it starts again from the top',live().length===2&&live()[1]!==s,live().length);
  cfg.volMusic=.5;Au.mix();ok('the Music slider sets its bus (square curve)',Math.abs(Au.mu.gain.value-.25)<1e-9,Au.mu.gain.value);cfg.volMusic=1;Au.mix();
  // the match track: its own loop, the match level, ducked in pause, faded out by the full-time board
  m.tr.match={buf:b,ls:2,le:3};ctx.S.phase='play';Au.tick(1/60);const t2=Au.ctx.currentTime,menu=live()[1];
  ok('a match stops the menu track and plays the match track',live().length===3&&menu.stopAt>t2&&reach(live()[2],Au.mu)&&live()[2].loopStart===2,live().length);
  const mm=live()[2];ok('…at the match level',!!m.g&&Math.abs(m.g.gain.value-MU.matchVol)<1e-9,m.g&&m.g.gain.value);
  ctx.S.phase='pause';Au.tick(1/60);ok('pause ducks it, it does not stop',!!m.g&&Math.abs(m.g.gain.target-MU.matchVol*MU.duck)<1e-9&&!(mm.stopAt>0),m.g&&m.g.gain.target);
  ctx.S.phase='play';Au.tick(1/60);ok('…and back up',Math.abs(m.g.gain.target-MU.matchVol)<1e-9,m.g&&m.g.gain.target);
  ctx.S.phase='win';Au.tick(1/60);ok('the full-time board fades the match track out',mm.stopAt>0&&!m.src,mm.stopAt);
  ctx.S.phase='play';Au.tick(1/60);const mt=live()[3];ok('the next match starts its track',live().length===4&&!!mt&&mt.started===true,live().length);
  const trn=ctx.S.trn;ctx.S.trn={};Au.tick(1/60);ok('training gets no music: the match track stops',!!mt&&mt.stopAt>0,mt&&mt.stopAt);ctx.S.trn=trn;
  // the music key steps through the match tracks; the next one plays once it has landed
  {const l=Au.musicList(),b2=buf(A,4),asked=[],fw=Au.musicFetch;Au.musicFetch=(k,f)=>{asked.push(k+':'+f);};
   ok('there is more than one match track to step through',l.length>1,l.length);
   m.mi=0;m.tr.match={buf:b,ls:2,le:3,f:l[0].f};ctx.S.phase='menu';Au.tick(1/60);
   ok('the music key does nothing in the menus',Au.musicNext()===null&&m.mi===0&&!asked.length,[m.mi,asked]);
   ctx.S.phase='play';ctx.S.trn={};ok('…nor in training',Au.musicNext()===null&&m.mi===0);ctx.S.trn=trn;
   Au.tick(1/60);const cur=m.src,e=Au.musicNext();
   ok('in a match it picks the next track and asks for it',!!e&&e.i===1&&e.n===l.length&&m.mi===1&&asked.join()==='match:'+l[1].f,[e,asked]);
   ok('…names it for the toast',!!e&&e.name===(l[1].name||l[1].f),e&&e.name);
   ok('…and keeps the pick',cfg.musicMatch===l[1].f,cfg.musicMatch);
   Au.tick(1/60);ok('the old track plays on until the new one lands',!!cur&&m.src===cur&&!(cur.stopAt>0));
   ok('a track stepped past while it loaded is dropped',Au.musicLand('match',l[0].f,b2,null)===false&&m.tr.match.buf===b);
   ok('the picked track lands',Au.musicLand('match',l[1].f,b2,null)===true&&m.tr.match.buf===b2);
   const t=Au.ctx.currentTime;Au.tick(1/60);const nw=A.made.filter(n=>n.kind==='src'&&n.buffer===b2);
   ok('…then the old one fades out and the new one starts',Math.abs(cur.stopAt-t-MU.fadeOut)<1e-6&&nw.length===1&&nw[0].started&&m.src===nw[0],[cur.stopAt,nw.length]);
   ok('…at the match level, from its top',!!m.g&&Math.abs(m.g.gain.value-MU.matchVol)<1e-9&&nw[0].loopStart===0,m.g&&m.g.gain.value);
   Au.tick(1/60);ok('…once',A.made.filter(n=>n.kind==='src'&&n.buffer===b2).length===1);
   ctx.S.phase='pause';ok('the key works in pause',!!Au.musicNext()&&m.mi===2);
   ctx.S.phase='replay';ok('…and in the goal replay',!!Au.musicNext()&&m.mi===3%l.length);
   ctx.S.phase='play';while(m.mi!==0&&asked.length<20)Au.musicNext();ok('the last track wraps round to the first',m.mi===0&&asked.length===l.length,asked.length);
   cfg.musicMatch=l[l.length-1].f;asked.length=0;Au.musicLoad();
   ok('a new session starts on the track picked last',m.mi===l.length-1&&asked.includes('match:'+l[l.length-1].f),[m.mi,asked]);
   cfg.musicMatch='music/gone.ogg';Au.musicLoad();ok('a pick no longer listed falls back to the first',m.mi===0);
   const M0=MU.match;MU.match=[l[0]];ok('one track: nothing to step to',Au.musicNext()===null);
   MU.match='music/x.ogg';ok('a single file still reads as a list',Au.musicList().length===1&&Au.musicList()[0].f==='music/x.ogg');
   MU.match=M0;cfg.musicMatch='';m.mi=0;Au.musicFetch=fw;}
  m.tr.menu=null;m.tr.match=null;}
 /* 7. loops: the roll, the rods (audioMix.loops) */
 {const LP=AUMIX.loops,at=LP.roll.at,K=at.length,w=new Float32Array(K),RI=LP.roll.ids;
  ok('loop speed: vMin is 0, vRef is 1, clamped',ctx.auLpN(LP.roll.vMin,LP.roll)===0&&ctx.auLpN(LP.roll.vRef,LP.roll)===1&&ctx.auLpN(1e4,LP.roll)===1&&ctx.auLpN(-5,LP.roll)===0);
  ok('the roll has speed points between slow and fast',K>=3&&at.every((a,i)=>!i||a>at[i-1]),at);
  ctx.auXf(0,at,w);ok('a slow ball plays the slowest loop alone',w[0]===1&&w.slice(1).every(x=>x===0),[...w]);
  ctx.auXf(1,at,w);ok('a fast ball plays the fastest loop alone',w[K-1]===1&&w.slice(0,-1).every(x=>x===0),[...w]);
  let ep=true,mono=true,p1=-1;for(let n=at[0];n<=at[K-1];n+=.005){ctx.auXf(n,at,w);let e=0,c=0;for(let i=0;i<K;i++){e+=w[i]*w[i];c+=i*w[i]*w[i];}if(Math.abs(e-1)>1e-6)ep=false;if(c<p1-1e-9)mono=false;p1=c;}
  ok('the crossfade keeps the power',ep);ok('…and moves one way',mono);
  ok('one layer is always the whole sound',ctx.auXf(.5,[0],new Float32Array(1))[0]===1);
  {const C={vMin:10,vRef:90,bend:1},g=C.vMin+.25*(C.vRef-C.vMin);
   ok('a take plays at rate 1 at the speed it was rendered at',Math.abs(ctx.auLpRate(g,C,.25)-1)<1e-12&&Math.abs(ctx.auLpRate(g,Object.assign({},C,{bend:0}),.25)-1)<1e-12);
   ok('bend 1 is tape speed, bend 0 never re-pitches',Math.abs(ctx.auLpRate(2*g,C,.25)-2)<1e-9&&ctx.auLpRate(2*g,Object.assign({},C,{bend:0}),.25)===1);
   ok('…heard only between vMin and vRef',Math.abs(ctx.auLpRate(1e4,C,.25)-C.vRef/g)<1e-9&&Math.abs(ctx.auLpRate(0,C,.25)-C.vMin/g)<1e-9);}
  const vox=()=>[...Au.lp.values()].filter(V=>V.on).length,srcOf=(V,p)=>V.parts[p].ls,run=(n,f)=>{for(let i=0;i<n;i++){if(f)f();Au.tick(1/60);}};
  ctx.S.phase='play';const s0=srcs();run(10,()=>Au.rollFeed(0,40,{},ball(30,0)));
  ok('no roll files: the ball rolls in silence',srcs()===s0&&vox()===0);
  for(const id of RI)Au.bank[id]=[buf(A,2)];
  const gAt=a=>LP.roll.vMin+a*(LP.roll.vRef-LP.roll.vMin);
  run(6,()=>Au.rollFeed(0,gAt(at[0]),{},ball(30,0)));
  const V=Au.lp.get('ball'),L=V&&V.on&&srcOf(V,'roll');
  ok('a rolling ball starts every roll loop',!!L&&L.length===K&&L.every(l=>l.s.loop&&l.s.started),L&&L.length);
  ok('…each lab take levelled to lab.gain at its own point on the speed line',!!L&&L.every((l,i)=>Math.abs(l.v*Math.pow(at[i],LP.roll.curve)-AUMIX.lab.gain*AUSND[RI[i]].vol)<1e-9),L&&L.map(l=>l.v));
  ok('…panned by the ball, into the effects bus and the room',!!L&&path2(L[0].s,Au.mg,'pan')&&reach(L[0].s,Au.rv.f));
  ok('…the ball on the right pans right',!!V&&V.pn.pan.value>.1,V&&V.pn.pan.value);
  ok('…gain, rate and pan glide to each frame\'s value, never step',!!L&&L.every(l=>l.g.gain.tc>=LP.glide&&l.s.playbackRate.tc>=LP.glide)&&V.pn.pan.tc>=LP.glide,L&&L.map(l=>[l.g.gain.tc,l.s.playbackRate.tc]));
  const gs=()=>L.map(l=>l.g.gain.value),slow=gs();
  ok('slow: the slowest loop is the louder',slow[0]>slow[1]*2,slow);
  run(60,()=>Au.rollFeed(0,LP.roll.vRef,{},ball(30,0)));const fast=gs(),rF=L[K-1].s.playbackRate.value;
  ok('fast: the fastest loop is the louder',fast[K-1]>fast[K-2]*2,fast);ok('…louder than the slow roll',fast[K-1]>slow[0],[slow,fast]);
  {let ok1=true;for(let i=0;i<K;i++){run(90,()=>Au.rollFeed(0,gAt(at[i]),{},ball(30,0)));const g=gs();if(!(g[i]===Math.max(...g)&&Math.abs(L[i].s.playbackRate.value-1)<1e-9))ok1=false;}
   ok('at each point\'s speed its own take leads, unpitched (the lab\'s modes stay put)',ok1);}
  run(60,()=>Au.rollFeed(0,LP.roll.vRef,{roll:{rate:.62}},ball(30,0)));
  ok('a heavy ball plays the roll slower',L[K-1].s.playbackRate.value<rF*.7,[L[K-1].s.playbackRate.value,rF]);
  run(90);ok('the ball stops: the loops fade and stop',vox()===0&&L.every(l=>l.s.stopped));
  run(20,()=>{ctx.S.phase='menu';Au.rollFeed(0,80,{},ball(0,0));});ok('nothing loops in the menus',vox()===0);ctx.S.phase='play';
  for(const id of LP.scrape.ids)Au.bank[id]=[buf(A,2)];run(6,()=>Au.rollFeed(1,50,{},ball(0,30)));
  ok('along a wall the scrape plays, not the roll',!!V.on&&srcOf(V,'scrape').length===LP.scrape.ids.length&&V.parts.roll.lvl===0);
  run(90);
  const rc={roll:{floor:{vol:.3,freq:250,freqScale:5,q:.7}}};Au.rl=[Au.mkRoll(),Au.mkRoll()];run(6,()=>Au.rollFeed(0,60,rc,ball(0,0)));
  ok('with roll loops the synthesized roll stays silent',Au.rl[0].g.gain.value===0,Au.rl[0].g.gain.value);
  const keep=RI.map(id=>Au.bank[id]);for(const id of RI)delete Au.bank[id];run(6,()=>Au.rollFeed(0,60,rc,ball(0,0)));
  ok('…and plays when there are none',Au.rl[0].g.gain.value>0,Au.rl[0].g.gain.value);
  Au.rl=null;RI.forEach((id,i)=>Au.bank[id]=keep[i]);run(90);
  {const cs=buf(A,2),p0=cfg.pitch;Au.bank[RI[1]+'_cork']=[cs];cfg.pitch='cork';run(6,()=>Au.rollFeed(0,10,{},ball(30,0)));
   const CL=V.on&&srcOf(V,'roll');
   ok('on a pitch with its own roll the loop plays that pitch\'s take',!!CL&&CL[1].s.buffer===cs&&CL[2].s.buffer===Au.bank[RI[2]][0]);
   run(90);cfg.pitch=p0;delete Au.bank[RI[1]+'_cork'];}
  // rods
  ctx.seatOf=r=>r.human?{}:null;
  const rod=(o)=>Object.assign({pivot:{position:{x:22.5,y:7.5,z:0}},vz:0,angVel:0,offset:0,prevOffset:0,maxOff:10,vzH:[0,0,0,0]},o);
  const hr=rod({human:true,vz:60,vzH:[60,60,60,60]});const r0=srcs();run(5,()=>Au.rodFeed(hr));
  ok('no rod files: rods slide in silence',srcs()===r0&&!Au.lp.get(hr));
  for(const id of LP.slide.ids)Au.bank[id]=[buf(A,1)];Au.bank.rod_spin=[buf(A,1)];Au.bank.rod_bump=[buf(A,.2)];
  run(5,()=>Au.rodFeed(hr));const HV=Au.lp.get(hr);
  ok('a sliding rod starts its slide loops',!!HV&&HV.on&&srcOf(HV,'slide').length===LP.slide.ids.length);
  ok('…panned by the rod',!!HV&&HV.pn.pan.value>.05,HV&&HV.pn.pan.value);const hl=HV.parts.slide.lvl;
  const ar=rod({vz:60,vzH:[60,60,60,60]});run(5,()=>Au.rodFeed(ar));const AV=Au.lp.get(ar);
  ok('an AI rod slides quieter than a player\'s',!!AV&&AV.parts.slide.lvl<hl*.7,[AV&&AV.parts.slide.lvl,hl]);
  const tr=rod({human:true,vz:2000,vzH:[2000,0,0,0]});run(5,()=>Au.rodFeed(tr));ok('a hard set is not a slide',!Au.lp.get(tr)||!Au.lp.get(tr).on);
  const sp=rod({human:true,angVel:45});run(5,()=>Au.rodFeed(sp));ok('a fast turn plays the spin',!!Au.lp.get(sp)&&Au.lp.get(sp).parts.spin.lvl>0);
  {const P=Au.lp.get(sp).parts.spin,r=P.ls&&P.ls[0].s.playbackRate.value;ok('…pitched up with the turn (its whoosh scales with it)',r>1.05,r);}
  const kick=rod({human:true,angVel:8});run(5,()=>Au.rodFeed(kick));ok('a slow turn does not',!Au.lp.get(kick)||!(Au.lp.get(kick).parts.spin&&Au.lp.get(kick).parts.spin.lvl>0));
  const bumps=()=>A.made.filter(n=>n.kind==='src'&&n.buffer===Au.bank.rod_bump[0]).length;
  const bb=rod({human:true,offset:10,prevOffset:9.6,vz:48,vzH:[48,48,48,48]});let b0=bumps();Au.ctx.currentTime+=1;Au.rodFeed(bb);
  ok('arriving at the end of the travel bumps',bumps()===b0+1);
  b0=bumps();Au.ctx.currentTime+=1;Au.rodFeed(rod({human:true,offset:10,prevOffset:10,vz:0,vzH:[48,0,0,0]}));ok('…once, not while it rests there',bumps()===b0);
  b0=bumps();Au.ctx.currentTime+=1;Au.rodFeed(rod({human:true,offset:-10,prevOffset:-9.6,vz:-48,vzH:[-48,-48,-48,-48]}));ok('…at either end',bumps()===b0+1);
  b0=bumps();Au.ctx.currentTime+=1;Au.rodFeed(rod({human:true,offset:9.97,prevOffset:9.9,vz:5,vzH:[5,5,4,3]}));ok('…not for a gentle arrival',bumps()===b0);
  const mid=(LP.bump.min+LP.bump.aiMin)/2,mv=[mid,mid,mid,mid];b0=bumps();Au.ctx.currentTime+=1;Au.rodFeed(rod({offset:10,prevOffset:9.6,vz:mid,vzH:mv}));
  ok('an AI rod needs a harder arrival to bump',bumps()===b0);Au.ctx.currentTime+=1;Au.rodFeed(rod({human:true,offset:10,prevOffset:9.6,vz:mid,vzH:mv}));ok('…than a player does',bumps()===b0+1);
  const g0=A.made.length;Au.ctx.currentTime+=1;Au.rodFeed(rod({human:true,offset:10,prevOffset:9.6,vz:70,vzH:[70,70,70,70]}));const gh=A.made.slice(g0).find(n=>n.kind==='gain').gain.value;
  const g1=A.made.length;Au.ctx.currentTime+=1;Au.rodFeed(rod({offset:10,prevOffset:9.6,vz:70,vzH:[70,70,70,70]}));const ga=A.made.slice(g1).find(n=>n.kind==='gain').gain.value;
  ok('an AI rod bumps quieter',ga<gh*.8,[ga,gh]);
  Au.setOn(false);ok('the sound switch stops every loop',vox()===0);
  for(const k of [...LP.roll.ids,...LP.scrape.ids,...LP.slide.ids,...LP.spin.ids,'rod_bump'])delete Au.bank[k];
  delete ctx.seatOf;}
 }catch(e){fails.push('threw: '+(e.stack||e.message).split('\n').slice(0,3).join(' | '));}
 return{fails,pass};
}

/* ---- static checks: every id the code asks for exists, every sound has a source ------------- */
function staticChecks(){
 const fails=[];let pass=0;const ok=(n,c,x)=>{if(c)pass++;else fails.push(n+(x!==undefined?'  ('+JSON.stringify(x)+')':''));};
 const A=boot(AUDIO),{AUSND,AU_UI,AU_STING,AUREACT,CONFIG}=A;
 const js=fs.readdirSync(path.join(ROOT,'js')).filter(f=>f.endsWith('.js')).map(f=>[f,rd('js/'+f)]);
 for(const [f,s] of js){
  for(const m of s.matchAll(/Au\.ui\('([a-z]+)'\)/g))ok(f+': Au.ui(\''+m[1]+'\') has a sound',!!(AU_UI[m[1]]&&AUSND['ui_'+m[1]]));
  for(const m of s.matchAll(/Au\.goal\('([a-z]+)'\)/g))ok(f+': Au.goal(\''+m[1]+'\') has a stinger',!!(AU_STING[m[1]]&&AUSND['sting_'+m[1]]));
  for(const m of s.matchAll(/Au\.react\('([a-z]+)'/g))ok(f+': Au.react(\''+m[1]+'\') has a crowd sound',!!AUSND['crowd_'+m[1]]);}
 for(const m of AUDIO.matchAll(/this\.play\('([a-z_]+)'[,)]/g))ok('audio.js plays \''+m[1]+'\', a configured sound',!!AUSND[m[1]]);
 for(const id in AUSND){const D=AUSND[id];if(D.syn===false)continue;
  const has=id.startsWith('ui_')?!!AU_UI[id.slice(3)]:id.startsWith('sting_')?!!AU_STING[id.slice(6)]:
   id.startsWith('crowd_bed_')?true:id.startsWith('crowd_')?(!!AUREACT[id.slice(6)]||id==='crowd_applause'):
   id==='ball_post'?AUDIO.includes('post(p,aC,src)'):AUDIO.includes("'"+id+"'");
  ok(id+' has a synthesized stand-in (or is marked syn:false)',has);}
 for(const id in AUSND){const b=AUSND[id].bus;ok(id+' is on a real bus',b==='fx'||b==='crowd'||b==='ui',b);
  const g=AUSND[id].gate;if(g)ok(id+' gates on a configured voice cap',!!CONFIG.audioMix.voices[g],g);}
 // the manifest builder
 ok('manifest: take numbers are stripped',MF.idOf('assets/audio/table/ball_kick_02.ogg')==='ball_kick');
 ok('manifest: a single take has no number',MF.idOf('ui_move.wav')==='ui_move');
 ok('manifest: names are case-folded',MF.idOf('Crowd_Roar_1.OGG')==='crowd_roar');
 ok('manifest: a sound is valid',MF.validId('crowd_roar',CONFIG));
 ok('manifest: a ball-type variant is valid',MF.validId('ball_kick_fire',CONFIG));
 ok('manifest: a hard variant is valid',MF.validId('ball_kick_hard',CONFIG));
ok('manifest: a ball type\'s hard variant is valid',MF.validId('ball_kick_hard_cannon',CONFIG)&&!MF.validId('ball_kick_hard_cork',CONFIG));
 ok('manifest: a table variant of a table sound is valid',MF.validId('rod_bump_arena',CONFIG)&&MF.validId('ball_scrape_circuit',CONFIG));
 ok('manifest: a pitch variant of a pitch sound is valid',MF.validId('ball_roll_slow_cork',CONFIG)&&MF.validId('ball_floor_champions_green',CONFIG));
 ok('manifest: a venue variant of the wrong kind is not',!MF.validId('ball_wall_cork',CONFIG)&&!MF.validId('ball_roll_slow_arena',CONFIG)&&!MF.validId('ball_kick_arena',CONFIG));
 ok('manifest: a room impulse is valid',MF.validId('ir_saucer',CONFIG));
 ok('manifest: an impulse for no room is not',!MF.validId('ir_garage',CONFIG));
 // the impulses on disk carry the Sound Lab's level (tools/soundlab/spec.js irTake): one at the ceiling would play ~30 dB too wet unnormalized
 {const d=path.join(ROOT,'assets/audio/ir');for(const f of fs.existsSync(d)?fs.readdirSync(d).filter(f=>/^ir_\w+\.wav$/i.test(f)):[]){const b=fs.readFileSync(path.join(d,f));let pk=0;
  for(let i=44;i+1<b.length;i+=2)pk=Math.max(pk,Math.abs(b.readInt16LE(i)));
  ok(f+' is at the lab\'s level, not the ceiling',pk/32768<Math.pow(10,-3/20),db(pk/32768).toFixed(1)+' dBFS');}}
 // a speed point with no take leaves a hole in its part's crossfade: every loop id has its base take (node tools/soundlab-render.mjs)
 {const mf=JSON.parse(rd('assets/audio/manifest.json')).sounds,L=CONFIG.audioMix.loops;
  for(const k in L)if(L[k]&&L[k].ids){ok('loops.'+k+' has an `at` for every id',L[k].at.length===L[k].ids.length,L[k].at);
   for(const id of L[k].ids)ok(id+' has a take on disk',!!(mf[id]&&mf[id].length));}}
 ok('manifest: a typo is not',!MF.validId('ball_kik',CONFIG)&&!MF.validId('ball_kick_soft',CONFIG));
 {const r=MF.build([path.join(ROOT,'assets/audio/b/ball_kick_02.ogg'),path.join(ROOT,'assets/audio/a/ball_kick_01.ogg'),path.join(ROOT,'assets/audio/oops.ogg')],CONFIG);
  ok('manifest: takes are grouped and sorted',JSON.stringify(r.sounds)==='{"ball_kick":["a/ball_kick_01.ogg","b/ball_kick_02.ogg"]}',r.sounds);
  ok('manifest: an unknown name is reported, not shipped',r.bad.length===1&&r.bad[0]==='oops.ogg',r.bad);}
 // the menu track on disk
 {const M=CONFIG.audioMix.music,f=path.join(ROOT,'assets/audio',M.menu),j=f.replace(/\.\w+$/,'.loop.json');
  ok('the menu track exists',fs.existsSync(f),M.menu);
  const sc=fs.existsSync(j)&&JSON.parse(fs.readFileSync(j,'utf8'));
  ok('…with its loop sidecar, the intro before the loop',!!sc&&sc.loop_start_sample>0&&sc.loop_end_sample>sc.loop_start_sample,sc);
  const r=MF.build([f],CONFIG);
  ok('manifest: music is listed as music, not as a sound or a bad name',r.music.length===1&&!r.bad.length&&!Object.keys(r.sounds).length,r);}
 // the match tracks on disk
 for(const e of A.Au.musicList()){const f=path.join(ROOT,'assets/audio',e.f),j=f.replace(/\.\w+$/,'.loop.json');
  ok('the match track '+e.f+' exists',fs.existsSync(f));ok(e.f+' has a name for the toast',!!e.name);
  const sc=fs.existsSync(j)&&JSON.parse(fs.readFileSync(j,'utf8'));
  ok(e.f+' has its loop sidecar',!!sc&&sc.loop_end_sample>sc.loop_start_sample,sc);}
 return{fails,pass};
}

/* ---- run ------------------------------------------------------------------------------------ */
const base=suite(AUDIO),st=staticChecks();
console.log('\naudio harness');
for(const f of base.fails.concat(st.fails))console.log('  FAIL  '+f);
console.log('  '+(base.pass+st.pass)+' passed, '+(base.fails.length+st.fails.length)+' failed');

function mutate(find,repl,name){
 // line endings in js/ are mixed and git may flip them: an anchor written with \r\n matches either
 if(AUDIO.indexOf(find)<0&&find.includes('\r\n')){find=find.split('\r\n').join('\n');repl=repl.split('\r\n').join('\n');}
 if(AUDIO.indexOf(find)<0)return{name,err:'anchor not found — the mutation has drifted off the source'};
 const m=AUDIO.split(find).join(repl);if(m===AUDIO)return{name,err:'mutant is identical to the source'};
 return{name,src:m};}
const MUTS=[
 mutate("if(this.ctx&&AUSND.ball_goal.on!==false)this.play('ball_goal'","if(this.ctx)this.play('ball_goal'",'ball_goal plays though switched off'),
 mutate("// Keep the original synthesized ring even when Sound Lab post takes are loaded.","if(this.play('ball_post',{p,src})){this.exc=Math.min(1,this.exc+.25);return;}",'recorded post takes replace the original ring'),
 mutate('let k=Math.floor(r*(n-1));if(k>=last)k++;return k;','return Math.floor(r*n)%n;','round-robin may repeat a take'),
 mutate('return Math.max(-1,Math.min(1,_auV.x/h));}','return Math.max(-1,Math.min(1,-_auV.x/h));}','pan is mirrored'),
 mutate('k=6.9078/T,','k=3.4539/T,','the impulse decays at half the room\'s rate'),
 mutate('d[i]=lp/Math.sqrt(a/(2-a))*','d[i]=lp*','darkening the tail also shortens it'),
 mutate('if(xf>0){oL=L.slice(0,len);','if(false){oL=L.slice(0,len);','the loop seam is not crossfaded'),
 mutate('a=v.on?4*v.sy*(1-v.sy):0;','a=v.on?1:0;','voices drone instead of speaking in syllables'),
 mutate('y+=yy*FG[q];','y+=x*FG[q];','the vowel filters are bypassed'),
 mutate("this.dst=this.ub;\r\n  for(const n of P)","this.dst=this.mg;\r\n  for(const n of P)",'menu sounds land on the effects bus'),
 mutate('if(D.gate&&o.gate!==false&&!this.vgate(D.gate,buf.duration/rt))return true;','','recorded takes skip the voice gate'),
 mutate("else if(bt&&this.has(id+'_'+bt))use=id+'_'+bt;","else if(false);",'ball-type takes are ignored'),
mutate("if(bt&&hd&&this.has(id+'_hard_'+bt))use=id+'_hard_'+bt;","if(false);",'a ball type\'s hard set is ignored'),
 mutate("bt=D.balls!==false&&key&&","bt=key&&",'balls:false still plays the ball type\'s take'),
 mutate('l===lo?Math.cos(u*Math.PI/2):l===hi?Math.sin(u*Math.PI/2):0','l===lo?1-u:l===hi?u:0','the bed crossfade is equal-gain'),
 mutate('clamp(C.base+this.exc+B.ten*C.tension,0,1)','clamp(C.base+this.exc,0,1)','tension never reaches the crowd'),
 mutate("react(kind,at){\r\n  if(!this.ctx||!cfg.ambience)return;","react(kind,at){\r\n  if(!this.ctx)return;",'reactions ignore the crowd switch'),
 mutate('this.cLp.frequency.setTargetAtTime(A.crowdLp||20000,t,.05);','','rooms never band-limit the crowd'),
 mutate('if(pn){n.connect(pn);pn.connect(bus);}else n.connect(bus);','n.connect(bus);','nothing is panned'),
 mutate("if(!this.play('sting_'+k))this.sting(k);","",'no stinger at all'),
 mutate("if(k==='goal'){this.exc=1;","if(k==='goal'){",'a goal does not lift the room'),
 mutate('if(ok)this.exc=Math.min(1,this.exc+(D.exc||0));','','reactions do not lift the room'),
 mutate('B.lvl+=((live?lerp(C.volLo,C.volHi,B.x):0)-B.lvl)','B.lvl+=((lerp(C.volLo,C.volHi,B.x))-B.lvl)','the crowd plays in the menus'),
 mutate('if(!A||!A.on||!cfg.sound||!this.inMatch())return null;','if(!A||!A.on||!cfg.sound)return null;','the room ambience plays in the menus'),
 mutate("if(typeof S==='undefined'||S.trn||S.trial||S.tut||S.photo)return null;","if(typeof S==='undefined')return null;",'training, trials and the tutorial get music'),
 mutate("if(S.phase==='pause'||S.phase==='replay')return{tr:'match',duck:true};","if(S.phase==='pause'||S.phase==='replay')return{tr:'match',duck:false};",'pause does not duck the match track'),
 mutate("return typeof introLeft==='undefined'||introLeft?{tr:'menu',duck:false}:null;","return {tr:'menu',duck:false};",'the music starts behind the intro'),
 mutate('s.loop=true;s.loopStart=d.ls;s.loopEnd=d.le;','s.loop=true;','the intro loops with the body'),
 mutate('g.connect(this.mu);s.onended','g.connect(this.ub);s.onended','music lands on the menu-sound bus'),
 mutate('this.ub.connect(this.sum);this.mu.connect(this.sum);','this.ub.connect(this.sum);','music never reaches the output'),
 mutate("set(this.mu,v('volMusic'));",'','the Music slider does nothing'),
 mutate('m.src.stop(t+M.fadeOut);','','the music is never stopped after its fade'),
 mutate('if(tr&&!m.src){','if(tr){','a new music voice every frame'),
 mutate('return a>=0&&b>a&&b<=dur+.01?','return a>=0?','a sidecar past the end of the file is trusted'),
 mutate('m.mi=(m.mi+1)%l.length;','m.mi=m.mi+1;','the music key runs off the end of the list'),
 mutate("if(!m||l.length<2||!w||w.tr!=='match')return null;",'if(!m||l.length<2)return null;','the music key steps the list in the menus and training'),
 mutate('||m.src.buffer!==d.buf','','a landed track never replaces the one playing'),
 mutate("if(!b||(k==='match'&&(this.musicList()[this.mx.mi]||{}).f!==f))return false;",'if(!b)return false;','a track stepped past still lands'),
 mutate('cfg.musicMatch=e.f;','','the pick is not kept'),
 mutate('this.mx.mi=i<0?0:i;','this.mx.mi=0;','a new session forgets the pick'),
 mutate("if(!m.tr.match||m.tr.match.f!==e.f)this.musicFetch('match',e.f);",'','the next track is never fetched'),
 mutate('w[i-1]=Math.cos(u*Math.PI/2);w[i]=Math.sin(u*Math.PI/2);','w[i-1]=1-u;w[i]=u;','the loop crossfade is equal-gain'),
 mutate('l.s.playbackRate.setTargetAtTime(auLpRate(P.spd,C,l.at)*rt,t,gl);','l.s.playbackRate.setTargetAtTime(rt,t,gl);','the speed never moves the loop rate'),
 mutate('C.vRef,v))/Math.max(1e-6,g),C.bend??1);}','C.vRef,v))/Math.max(1e-6,g),1);}','every take plays at tape speed'),
 mutate('const g=C.vMin+at*(C.vRef-C.vMin);return','const g=C.vMin+.5*(C.vRef-C.vMin);return','a take is pitched as if rendered mid-line'),
 mutate('if(!any){this.lpStop(V);continue;}','','loops are never stopped'),
 mutate('sp=live?P.want:0,u=auLpN(sp,C)','sp=P.want,u=auLpN(sp,C)','loops play in the menus'),
 mutate('V.pn=c.createStereoPanner?c.createStereoPanner():null;','V.pn=null;','loops are not panned'),
 mutate('Math.abs(r.offset)>=end&&Math.abs(r.prevOffset)<end){','Math.abs(r.offset)>=end){','a rod resting at the end keeps bumping'),
 mutate("if(vz<L.vzCap)this.lpFeed(r,'slide',vz,src,ai?L.slide.ai??1:1);","if(vz<L.vzCap)this.lpFeed(r,'slide',vz,src,1);",'AI rods slide as loud as a player'),
 mutate('if(vz<L.vzCap)this.lpFeed','this.lpFeed','a hard set plays as a slide'),
 mutate('P.rt=rt||1;','P.rt=1;','a ball type never changes the roll rate'),
 mutate('if(im>=(ai?B.aiMin??B.min:B.min)&&','if(im>=B.min&&','AI rods bump as easily as a player'),
 mutate("sp=live&&!this.lpHas(k?'scrape':'roll')?r.want:0,","sp=live?r.want:0,",'the synthesized roll plays over the recorded loops'),
 mutate("return k&&this.has(id+'_'+k)?id+'_'+k:id;},",'return id;},','venue sets are ignored'),
 mutate("by==='pitch'?cfg.pitch:by==='table'?cfg.table:null",'by?cfg.table:null','a pitch sound follows the table'),
 mutate('else if(this.has(vi))use=vi;','else if(this.has(id))use=id;','one-shots ignore the venue'),
 mutate('const u=this.vid(id);if(!this.has(u))return;','const u=id;if(!this.has(u))return;','loops ignore the venue'),
 mutate('*lv(n)*lab;','*lv(n);','lab takes ignore the shared gain'),
 mutate("use.startsWith(id+'_hard')&&D.pAtHard!=null?D.pAtHard:D.pAt","D.pAt",'a hard set is levelled as a soft one'),
 mutate('/Math.pow(Math.max(.05,at),P.C.curve||1):1;',':1;','loop takes are not levelled at their own speed'),
 mutate("nz=!this.has('ir_'+id);",'nz=true;','a recorded impulse is normalized (~30 dB too dry)'),
 mutate('l.g.gain.setTargetAtTime(P.lvl*P.w[i]*l.v*this.vol,t,gl);','l.g.gain.value=P.lvl*P.w[i]*l.v*this.vol;','loop gains step once a frame'),
 mutate('gl=Math.max(AUMIX.loops.glide||0,dt/3);','gl=0;','loops never glide'),
];
let caught=0;console.log('\nmutations (each must fail something):');
for(const M of MUTS){
 if(M.err){console.log('  DRIFT   '+M.name+' — '+M.err);continue;}
 const r=suite(M.src);if(r.fails.length){caught++;console.log('  caught  '+M.name+'  ('+r.fails.length+' failed)');}
 else console.log('  MISSED  '+M.name);}
console.log('mutations caught: '+caught+'/'+MUTS.length);
process.exit(base.fails.length+st.fails.length===0&&caught===MUTS.length?0:1);
