'use strict';
// demo.js: the demo build's runtime. tools/build-demo.js copies it to js/demo.js, loads it first and calls demoApply / demoCfg from config.js; never part of the full game
// the content is cut twice: CONFIG loses every entry not listed here (so no menu offers it) and the build leaves out the files only those entries use

// --- what the demo plays ---
const DEMO={
 wishlist:'',               // the Steam store page; '' until it is public (the button then reads COMING SOON TO STEAM)
 store:'fuzeball_demo_',    // localStorage prefix: the demo never reads or writes the full game's saves (same origin on localhost)
 tables:{classic:['wood','strike','sundayLeague']},   // table id -> the skins kept
 skinPitch:{sundayLeague:'cork'},   //
 rooms:['arcade'],
 league:{div:0,room:'arcade'},   // one season of this division only; every division and the cup play at its venue, in this room
 players:['manTank', 'manLeo','alienZargon','womanSasha','womanMaria','alienKang','rocko','mechaMan'],   // the first two are the first boot's red and blue
 trials:['distro','lastline','longball','onetwo','snap','keeper','frame','wall','fullset'],
 diffs:['rookie','pro'],    // AI difficulties offered; a saved one not listed plays the last
 locked:{btnDaily:'The Daily Challenge'},   // home card id -> what the Full Game screen names
 full:null,                 // counts of the full game, taken from CONFIG before the cut
 first:false                // no demo save yet (set by demoApply)
};

// --- storage: every key behind the demo prefix; a blocked localStorage (itch iframe, private mode) falls back to memory ---
(function(){
 if(typeof window!=='object')return;
 let ls=null;try{ls=window.localStorage;ls.getItem('x');}catch(e){ls=null;}
 const P=DEMO.store,mem=new Map();
 const raw=ls?{get:k=>ls.getItem(k),set:(k,v)=>ls.setItem(k,v),del:k=>ls.removeItem(k),n:()=>ls.length,at:i=>ls.key(i)}
  :{get:k=>mem.has(k)?mem.get(k):null,set:(k,v)=>mem.set(k,v),del:k=>mem.delete(k),n:()=>mem.size,at:i=>[...mem.keys()][i]};
 const keys=()=>{const o=[];for(let i=0;i<raw.n();i++){const k=raw.at(i);if(k&&k.startsWith(P))o.push(k.slice(P.length));}return o;};
 const shim={
  getItem:k=>raw.get(P+k),
  setItem:(k,v)=>{try{raw.set(P+k,String(v));}catch(e){mem.set(P+k,String(v));}},
  removeItem:k=>raw.del(P+k),
  clear:()=>keys().forEach(k=>raw.del(P+k)),
  key:i=>keys()[i]??null,
  get length(){return keys().length;}
 };
 try{Object.defineProperty(window,'localStorage',{value:shim,configurable:true});}catch(e){console.warn('demo: storage shim failed',e);}
})();

// --- the cut: called from config.js before cfg loads ---
function demoApply(C){
 const nSkins=Object.values(C.tables).reduce((n,t)=>n+Object.keys(t.skins).length,0);
 DEMO.full={tables:Object.keys(C.tables).length,skins:nSkins,rooms:Object.keys(C.rooms).length,pitches:Object.keys(C.pitches).length,
  players:C.playerModel.models.length,trials:C.trials.list.length};
 for(const t of Object.keys(C.tables)){
  const keep=DEMO.tables[t];if(!keep){delete C.tables[t];continue;}
  const T=C.tables[t];
  for(const s of Object.keys(T.skins))if(!keep.includes(s))delete T.skins[s];
  if(!T.skins[T.defSkin])T.defSkin=keep[0];
  for(const s in DEMO.skinPitch)if(T.skins[s])T.skins[s].pitch=DEMO.skinPitch[s];
 }
 const LD=C.league.divisions[DEMO.league.div];
 const lv={table:LD.table,skin:LD.skin,room:DEMO.league.room,pitch:DEMO.skinPitch[LD.skin]||LD.pitch};   // the division's own pitch may be cut
 for(const d of C.league.divisions)Object.assign(d,lv);
 Object.assign(C.league.cup,lv,{pitches:[lv.pitch]});
 for(const r of Object.keys(C.rooms))if(!DEMO.rooms.includes(r))delete C.rooms[r];
 for(const k in C.themeToRoom)C.themeToRoom[k]=DEMO.rooms[0];
 const amb=C.audioMix.ambience&&C.audioMix.ambience.rooms;
 if(amb)for(const r of Object.keys(amb))if(!C.rooms[r])delete amb[r];
 const pit=new Set(),rs=new Set();
 for(const T of Object.values(C.tables)){if(T.rods)rs.add(T.rods);for(const s of Object.values(T.skins)){if(s.pitch)pit.add(s.pitch);if(s.rods)rs.add(s.rods);}}
 for(const p of Object.keys(C.pitches))if(!pit.has(p))delete C.pitches[p];
 for(const k of Object.keys(C.rodSets))if(!rs.has(k))delete C.rodSets[k];
 const M=C.playerModel;
 M.models=DEMO.players.map(id=>M.models.find(m=>m.id===id)).filter(Boolean);
 M.default=M.models[0].id;
 C.trials.list=C.trials.list.filter(t=>DEMO.trials.includes(t.id));
 C.debug.roomEditor=false;C.debug.figEditor=false;C.debug.assistLog.on=false;
 DEMO.first=!localStorage.getItem('fuzeball_player');
}
// --- the player's settings after config.js has loaded and repaired them ---
function demoCfg(cfg){
 if(!CONFIG.tables[cfg.table])cfg.table=Object.keys(CONFIG.tables)[0];
 if(!CONFIG.rooms[cfg.room])cfg.room=DEMO.rooms[0];
 for(const t of Object.keys(cfg.skins||{}))if(!CONFIG.tables[t]||!CONFIG.tables[t].skins[cfg.skins[t]])delete cfg.skins[t];
 if(!CONFIG.pitches[cfg.pitch]){const T=CONFIG.tables[cfg.table],s=T.skins[cfg.skins[cfg.table]||T.defSkin];cfg.pitch=(s&&s.pitch)||Object.keys(CONFIG.pitches)[0];}
 if(DEMO.first&&DEMO.players[1]){cfg.modelRed=DEMO.players[0];cfg.modelBlue=DEMO.players[1];}
 const D=DEMO.diffs,dOk=d=>D.includes(d)?d:D[D.length-1];
 cfg.diffRed=dOk(cfg.diffRed);cfg.diffBlue=dOk(cfg.diffBlue);cfg.diff=cfg.diffRed;
}

// --- the Full Game screen and the locked home cards ---
function demoFullShow(what){
 const w=$('demoFullWhy');if(w)w.textContent=what+' is in the full game';
 if(typeof SCREENS!=='undefined'&&SCREENS.demoFull)SCREENS.demoFull.back=screenId();
 showScreen('demoFull');
}
function demoUi(){
 const F=DEMO.full||{},url=DEMO.wishlist;
 const lines=[
  'The Federation League: season after season, up three divisions to the Champions Cup',
  'The Daily Challenge, a new trial every day',
  (F.trials||36)+' Skill Trials, every drill on every rod',
  (F.players||25)+' players from across the galaxy',
  (F.rooms||4)+' venues, '+(F.tables||3)+' table shapes, '+(F.skins||14)+' table designs and '+(F.pitches||20)+' pitches'
 ];
 const el=document.createElement('div');el.id='demoFull';el.className='screen hidden';
 el.innerHTML='<button id="demoFullBack" class="optGear backBtn" title="Back">&#9664;</button>'
  +'<h2 class="scrTitle">FULL GAME</h2><div class="tagline" id="demoFullWhy"></div>'
  +'<div class="trnStub"><div class="panel demoPanel"><h3>In the full game</h3><ul class="demoList">'
  +lines.map(l=>'<li>'+l+'</li>').join('')+'</ul>'
  +'<div class="demoSteam">'+(url?'':'Coming soon to Steam')+'</div>'
  +'<div class="btnRow">'+(url?'<button class="btn" id="demoWish">Wishlist on Steam</button>':'')
  +'<button class="btn ghost" id="demoFullOk">Back</button></div></div></div>';
 document.body.appendChild(el);
 const st=document.createElement('style');
 st.textContent='.modeCard.demoLock{position:relative;opacity:.62}.modeCard.demoLock .sub{opacity:.8}'
  +'.demoTag{position:absolute;right:16px;top:50%;transform:translateY(-50%);z-index:1;font:600 11px var(--font-body);letter-spacing:.12em;color:#9fc3d6}'
  +'.demoPanel{max-width:620px;margin:0 auto}.demoList{margin:10px 0 14px 18px;padding:0;font:600 15px/1.6 var(--font-body)}'
  +'.demoSteam{font:600 14px var(--font-body);opacity:.8;margin-bottom:10px}.homeTicker i.demoVer{font-style:normal}';
 document.head.appendChild(st);
 SCREENS.demoFull={back:'home'};
 if(typeof NAV_SCREENS!=='undefined')NAV_SCREENS.demoFull={def:url?['demoWish']:['demoFullOk']};
 const back=()=>{Au.ui('back');backScreen();};
 $('demoFullBack').onclick=back;$('demoFullOk').onclick=back;
 if(url)$('demoWish').onclick=()=>{Au.ui();window.open(url,'_blank','noopener');};
 for(const id in DEMO.locked){
  const c=$(id);if(!c)continue;
  c.classList.remove('hidden');c.classList.add('demoLock');
  if(!c.querySelector('.demoTag'))c.insertAdjacentHTML('beforeend','<span class="demoTag">FULL GAME</span>');
  c.onclick=()=>{Au.init();Au.ui();demoFullShow(DEMO.locked[id]);};
 }
 demoLeague();
 for(const id of ['setDiffRed','setDiffBlue']){const sel=$(id);if(sel)for(const o of [...sel.options])if(!DEMO.diffs.includes(o.value))o.remove();}
 const v=document.querySelector('.homeTicker i');if(v){v.textContent='DEMO';v.classList.add('demoVer');}
 document.title='Fuzeball Demo';
 // dev keys off: the C overlay, the kick log, free roam, the F3 profiler (reserved keys, so no binding is lost)
 toggleDebug=()=>{};cycleKickLog=()=>{};toggleFreeRoam=()=>{};togglePerf=()=>{};
}
// --- the league: one season of one division, no Champions Cup ---
function demoLeague(){
 const dv=$('lgSetupDiv');if(!dv||typeof openSetup!=='function')return;
 const div=String(DEMO.league.div);
 for(const o of [...dv.options])if(o.value!==div)o.remove();
 const os=openSetup;openSetup=function(slot){os(slot);dv.value=div;};
 const lock=(id,what)=>{const b=$(id);if(b)b.onclick=()=>{Au.ui();demoFullShow(what);};};
 lock('lgNext','The next season');
 lock('lgCup','The Champions Cup');lock('lgSECup','The Champions Cup');
}
if(typeof window==='object')window.addEventListener('load',()=>{try{demoUi();}catch(e){console.error('demo: ui',e);}});
