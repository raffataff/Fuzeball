'use strict';
/* ================= league ================= */
const LGC=CONFIG.league,LG_ROLES=['GK','DEF','MID','ATT'],LG_KEYS=['spd','str','acc','ctl','rea','sta','iq'];
let LG=null;
// Maps a legacy theme key or any CONFIG.rooms id → CONFIG.rooms id (falls back to 'open').
function roomIdOf(v){return (v&&CONFIG.rooms[v])?v:((v&&CONFIG.themeToRoom[v])||'open');}
/* ---- venue (table + skin + room + pitch) ----------------------------------- */
let LGV=null;      // the player's own venue while a league/cup one is on the table (null = not held)
let lgVenueT=0;    // pending restore timer (see lgVenueExit)
function lgVenueHeld(){return LGV;}
function venueSnap(){return{table:cfg.table,room:cfg.room,pitch:cfg.pitch,skins:Object.assign({},cfg.skins)};}
// apply a venue: a SPEC (one `skin`) edits only that table's livery, a SNAPSHOT (a `skins` map) restores the lot; `opts.silent` skips the veil
function venueApply(v,onReady,opts){
 cfg.table=CONFIG.tables[v.table]?v.table:'classic';
 cfg.room=roomIdOf(v.room);
 if(v.pitch)cfg.pitch=v.pitch;
 if(v.skins)cfg.skins=Object.assign({},v.skins);
 else if(v.skin){cfg.skins=Object.assign({},cfg.skins);cfg.skins[cfg.table]=v.skin;}
 const work=done=>{
  let a=false,b=false,fired=false;
  const d=()=>{if(a&&b&&!fired){fired=true;done();}}; // latched: this gates a kickoff
  applyTable(()=>{a=true;d();});
  applyRoom(()=>{b=true;d();});
 };
 if(typeof venueLoad!=='function'){work(onReady||function(){});return;}
 venueLoad(work,Object.assign({label:'LOADING VENUE'},opts||{},{onDone:onReady}));
}
function lgVenueEnter(v,onReady,opts){
 if(lgVenueT){clearTimeout(lgVenueT);lgVenueT=0;}   // a restore was pending — we're staying in league land, so it's cancelled
 if(!LGV)LGV=venueSnap();
 venueApply(v,onReady,opts);
}
// restore deferred one tick so a return-to-lobby path's lgVenueEnter cancels it (see SCREENS.league.onHide)
function lgVenueExit(){
 if(!LGV||lgVenueT)return;
 lgVenueT=setTimeout(()=>{lgVenueT=0;const v=LGV;LGV=null;if(v)venueApply(v,null,{silent:true});},0);
}
// Hide hook: leaving the lobby or bracket for any other screen hands the venue back.
if(typeof SCREENS!=='undefined'){SCREENS.league.onHide=lgVenueExit;SCREENS.championsCup.onHide=lgVenueExit;}
// venue a division plays at: the save's frozen copy (LG.divs) wins over the config default; `theme` is the legacy key
function lgDivVenue(t){
 const d=(LG&&LG.divs&&LG.divs[t])||{},c=LGC.divisions[t]||{};
 // Existing Premier saves captured the old default pitch in their venue.
 // Upgrade only that original default combination; retain custom venues.
 const legacyPremier=t===2&&(d.table||c.table)==='classic'&&(d.skin||c.skin)==='premierLeague'&&roomIdOf(d.room||d.theme||c.room)==='arcade'&&d.pitch==='royal';
 return{table:d.table||c.table||'classic',
        skin:d.skin||c.skin||null,
        room:roomIdOf(d.room||d.theme||c.room||c.theme),
        pitch:legacyPremier?'premier_championship':(d.pitch||c.pitch||'grass1')};
}
// Cup venue: pitch drawn at random once and remembered on the tie so the bracket, tape and match agree.
function cupVenue(){
 const tie=(typeof cupPlayerTie==='function')?cupPlayerTie():null;
 let p=tie&&tie.pitch;
 if(!p){
  p=(CUP.pitches&&CUP.pitches.length)?CUP.pitches[Math.floor(Math.random()*CUP.pitches.length)]:CUP.pitch;
  if(tie){tie.pitch=p;saveLG();}
 }
 return{table:CUP.table,skin:CUP.skin||null,room:roomIdOf(CUP.room||CUP.theme),pitch:p};
}
function lgBlk(base){const b=base!=null?base:STC.base;const blk={};for(const k of LG_KEYS)blk[k]=b;return blk;}
function lgBld(base){return{GK:lgBlk(base),DEF:lgBlk(base),MID:lgBlk(base),ATT:lgBlk(base)};}
// Promotion floor-raise: lift every still-at-old-base stat toward the new tier's base.
function lgPromoteBoost(team,pos){const amt=pos===0?LGC.promoteBoost1:LGC.promoteBoost2,oldBase=LGC.divisions[team.div].base,g=[];
 for(const role of LG_ROLES){const st=team.bld[role];for(const k of LG_KEYS){if(st[k]<=oldBase){const from=st[k],to=Math.min(STC.max,from+amt);if(to>from){st[k]=to;g.push({role,key:k,from,to});}}}}
 return g;}
// Relegation penalty: knock relegateLose off every stat per role block (floored at relegateFloor).
function lgRelegatePenalty(team){const l=[];
 for(const role of LG_ROLES){const st=team.bld[role];for(const k of LG_KEYS){const from=st[k],to=Math.max(LGC.relegateFloor,from-LGC.relegateLose);if(to<from){st[k]=to;l.push({role,key:k,from,to});}}}
 return l;}
function lgBuildHTML(bld,plus){
 let h='';
 for(const role of LG_ROLES){
  h+='<div class="lgRole"><div class="lgRoleHead">'+role+'</div>';
  for(const k of LG_KEYS){
   const v=bld[role][k];
   h+='<div class="lgStat"><span class="sN">'+k.toUpperCase()+'</span><span class="pips"><b>'+'▮'.repeat(v)+'</b>'+'▯'.repeat(STC.max-v)+'</span>'+
    (plus?'<button class="sPlus" data-r="'+role+'" data-k="'+k+'">+</button>':'')+'</div>';
  }
  h+='</div>';
 }
 return h;
}
function playerDiv(){return LG.teams[LG.playerId].div;}
function saveLG(){
 LG.saved=Date.now();
 try{localStorage.setItem('fuzeball_league_'+LG.slot,JSON.stringify(LG));localStorage.setItem('fuzeball_league_slot',LG.slot);}catch(e){}
}
function loadLastSlot(){try{return parseInt(localStorage.getItem('fuzeball_league_slot'))||0;}catch(e){return 0;}}
function loadLG(slot){
 if(slot==null)slot=loadLastSlot();
 try{LG=JSON.parse(localStorage.getItem('fuzeball_league_'+slot)||'null');}catch(e){LG=null;}
 if(!LG){ // migration from old single key
  try{
   const old=JSON.parse(localStorage.getItem('fuzeball_league')||'null');
   if(old){
    LG=old;LG.slot=0;LG.playerId=0;LG.name='LEAGUE 1';LG.special=cfg.special;LG.power=cfg.power;
    LG.teams.forEach((t,i)=>{t.div=1;if(t.id==null)t.id=i;});
    saveLG();localStorage.removeItem('fuzeball_league');
    try{LG=JSON.parse(localStorage.getItem('fuzeball_league_0')||'null');}catch(e){LG=null;}
   }
  }catch(e){LG=null;}
 }
 if(LG){
  if(LG.slot==null)LG.slot=Math.max(0,slot||0);
  if(LG.playerId==null)LG.playerId=0;
  if(LG.name==null)LG.name='LEAGUE '+(LG.slot+1);
  if(LG.special==null)LG.special=cfg.special;
   if(LG.power==null)LG.power=cfg.power;
   if(LG.goals==null)LG.goals=LGC.goals; // old saves predate per-save goal target → config default
   if(LG.gameTime==null)LG.gameTime=0;   // old saves predate timed play → unlimited
   if(LG.control==null)LG.control='';    // old saves predate saved rod control → all rods
   // Fix invalid pitch values from old saves (e.g. 'royal' was a GLB name, not a pitch ID).
   if(LG.divs){
     const validPitches=Object.keys(CONFIG.pitches);
     for(let d of LG.divs){
       if(!d.pitch||!validPitches.includes(d.pitch)){
         d.pitch=(LGC.divisions[d.tier]&&LGC.divisions[d.tier].pitch)||'';
       }
       if(d.skin==null)d.skin=(LGC.divisions[d.tier]&&LGC.divisions[d.tier].skin)||null;
     }
   }
  const mids=CONFIG.playerModel.models.filter(m=>m.src).map(m=>m.id);
  const known=new Set(CONFIG.playerModel.models.map(m=>m.id));
  let migrated=false;
  if(LG.cup&&LG.cup.pool)LG.cup.pool.forEach(e=>{if(!known.has(e.model)){e.model=mids[Math.floor(Math.random()*mids.length)];migrated=true;}});
  LG.teams.forEach((t,i)=>{
   if(!t.model||!known.has(t.model)){t.model=i===LG.playerId?cfg.modelRed:mids[Math.floor(Math.random()*mids.length)];migrated=true;}
   if(t.id==null)t.id=i;
   if(t.div==null)t.div=1;
   if(t.up==null)t.up=0;
   if(t.w==null)t.w=0;if(t.l==null)t.l=0;if(t.gf==null)t.gf=0;if(t.ga==null)t.ga=0;if(t.p==null)t.p=0;
   // backfill stat keys added after this save (e.g. 'iq') to base so old saves don't render empty pips or read NaN
   if(t.bld)for(const role of LG_ROLES){const blk=t.bld[role];if(blk)for(const k of LG_KEYS)if(blk[k]==null){blk[k]=STC.base;migrated=true;}}
  });
  if(!LG.hist)LG.hist=[];
  if(trophyBackfill())migrated=true;   // honours record postdates this save
  if(!LG.divs){
   const allIds=LG.teams.map(t=>t.id);
   LG.divs=[{name:LGC.divisions[1].name,tier:1,teamIds:allIds,fixtures:LG.fixtures||[],results:LG.results||[],champ:LG.champ||null}];
  }
  if(migrated)saveLG();
 }
}
/* ---- season setup ---- */
function lgColDist(a,b){const pa=parseInt(a.slice(1),16),pb=parseInt(b.slice(1),16),dr=(pa>>16)-(pb>>16),dg=((pa>>8)&255)-((pb>>8)&255),db=(pa&255)-(pb&255);return Math.sqrt(dr*dr+dg*dg+db*db);}
function lgFixtures(ids){ // circle method over stable ids, single round robin
 const arr=ids.slice(),n=arr.length,rounds=[];
 for(let r=0;r<n-1;r++){
  const f=[];
  for(let i=0;i<n/2;i++){const a=arr[i],b=arr[n-1-i];f.push(r%2?[b,a]:[a,b]);}
  rounds.push(f);
  arr.splice(1,0,arr.pop());
 }
 return rounds;
}
function lgNewSeason(keep,opts,forceSlot){
 let teams,season=1;
if(keep&&LG){
   season=LG.season+1;
   const oldPd=playerDiv();
   const orders=[];for(let t=0;t<3;t++)orders[t]=lgOrderDiv(t);
   // Promotion (player's boost is applied in lgFinalize so the lobby squad already reflects it).
   for(let t=0;t<2;t++){
    orders[t].slice(0,LGC.promoteN).forEach((e,pi)=>{
     e.t.up+=pi===0?LGC.upPromote1:LGC.upPromote2;
     if(e.i!==LG.playerId)lgPromoteBoost(e.t,pi);
    });
   }
   if(orders[2][0])orders[2][0].t.up+=LGC.upChampTop;
   // Relegation (player's penalty already applied at season-end so the lobby shows it).
   for(let t=1;t<3;t++){
    for(const e of orders[t].slice(-LGC.relegateN)){
     if(e.i===LG.playerId)continue;
     lgRelegatePenalty(e.t);
    }
   }
   // Swap divisions
   const promotedIds=[[],[]];for(let t=0;t<2;t++)promotedIds[t]=orders[t].slice(0,LGC.promoteN).map(e=>e.i);
   const relegatedIds=[[],[]];for(let t=0;t<2;t++)relegatedIds[t]=orders[t+1].slice(-LGC.relegateN).map(e=>e.i);
   for(let t=0;t<2;t++){
    promotedIds[t].forEach(id=>{LG.teams[id].div=t+1;});
    relegatedIds[t].forEach(id=>{LG.teams[id].div=t;});
   }
   const pPromoted=oldPd<2&&promotedIds[oldPd].includes(LG.playerId);
   const pRelegated=oldPd>0&&relegatedIds[oldPd-1].includes(LG.playerId);
   // history row uses the OLD division; `cup` is stamped here because hist[N] is pushed only at the rollover out of N
   const porder=orders[oldPd];
   LG.hist.push({season:LG.season,
   divChamps:[orders[0][0]?orders[0][0].t.name:'',orders[1][0]?orders[1][0].t.name:'',orders[2][0]?orders[2][0].t.name:''],
   playerDiv:LGC.divisions[oldPd].name,
   playerPos:porder?porder.findIndex(e=>e.i===LG.playerId)+1:0,
   cup:(LG.cup&&LG.cup.done&&LG.cup.season===LG.season)?cupChampName():null,
   promoted:pPromoted,relegated:pRelegated});
   // AI spend
   for(let i=0;i<LG.teams.length;i++){if(i!==LG.playerId)lgAiSpend(LG.teams[i]);}
   teams=LG.teams;
  }else{
const names=LGC.names.slice();
   for(let i=names.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)),t=names[i];names[i]=names[j];names[j]=t;}
   const mids=CONFIG.playerModel.models.filter(m=>m.src).map(m=>m.id);
    const startDiv=opts&&opts.startDiv!=null?opts.startDiv:(LG?LG.teams[LG.playerId].div:1);
    const slot=forceSlot!=null?forceSlot:(LG?LG.slot:0);
    teams=[{id:0,name:(opts&&opts.teamName?opts.teamName:(LG&&LG.teams[LG.playerId]?LG.teams[LG.playerId].name:cfg.redName||'YOU')).toUpperCase(),
     col:opts&&opts.teamCol?opts.teamCol:(LG&&LG.teams[LG.playerId]?LG.teams[LG.playerId].col:cfg.redColor),
     bld:lgBld(LGC.divisions[startDiv].base),up:LGC.playerStart,
     model:opts&&opts.model?opts.model:(LG&&LG.teams[LG.playerId]?LG.teams[LG.playerId].model:cfg.modelRed),div:startDiv}];
   const pcol=teams[0].col;
   const need=[LGC.divSize,LGC.divSize,LGC.divSize];need[startDiv]--;
   let nextId=1;for(let t=0;t<3;t++){
    for(let j=0;j<need[t];j++){
     let col=LGC.cols[nextId%LGC.cols.length];
     if(lgColDist(col,pcol)<LGC.colClash){
      const safe=LGC.cols.filter(c=>lgColDist(c,pcol)>=LGC.colClash);
      col=safe.length?safe[Math.floor(Math.random()*safe.length)]:col;
     }
     const dconf=LGC.divisions[t];
     const team={id:nextId,name:names.pop(),col,bld:lgBld(dconf.base),
      up:Math.round(rand(dconf.aiBudget[0],dconf.aiBudget[1])),
      model:mids[Math.floor(Math.random()*mids.length)],div:t};
     lgAiSpend(team);teams.push(team);nextId++;
    }
   }
   LG={slot,name:opts&&opts.name?opts.name:(LG?LG.name:'LEAGUE '+(slot+1)),
    season:1,round:0,playerId:0,
    special:opts&&opts.special!=null?opts.special:(LG?LG.special:cfg.special),
    power:opts&&opts.power!=null?opts.power:(LG?LG.power:cfg.power),
    goals:opts&&opts.goals!=null?opts.goals:(LG?LG.goals:cfg.goals),
    gameTime:opts&&opts.gameTime!=null?opts.gameTime:(LG?LG.gameTime:(cfg.gameTime||0)),
    control:opts&&opts.control!=null?opts.control:(LG?LG.control:''),
    teams:[],divs:[],hist:[]};
  }
 for(const t of teams){t.w=0;t.l=0;t.gf=0;t.ga=0;t.p=0;}
 LG.teams=teams;LG.season=season;LG.round=0;
 const divs=[];for(let t=0;t<3;t++){
  const tids=teams.filter(te=>te.div===t).map(te=>te.id);
   divs.push({name:LGC.divisions[t].name,tier:t,teamIds:tids,fixtures:lgFixtures(tids),results:[],champ:null,
    table:LGC.divisions[t].table||'classic',skin:LGC.divisions[t].skin||null,
    room:roomIdOf(LGC.divisions[t].room),pitch:LGC.divisions[t].pitch||'grass1'});
 }
  LG.divs=divs;
  LG.seasonEnd=null;
  S.lgChampDone=false;saveLG();
}
/* ---- ratings + statistical sim (same stat weights spirit as live play) ---- */
function lgRodScore(st,w){let s=0,tw=0;for(const k in w){s+=(st[k]==null?STC.base:st[k])*w[k];tw+=w[k];}return s/tw;}
function lgOff(b){const R=LGC.rate;return R.offMix*lgRodScore(b.ATT,R.att)+(1-R.offMix)*lgRodScore(b.MID,R.mid);}
function lgDef(b){const R=LGC.rate;return R.defMix*lgRodScore(b.GK,R.gk)+(1-R.defMix)*lgRodScore(b.DEF,R.def);}
function lgTeamForm(ti){
 const pd=playerDiv(),d=LG.divs[pd];
 const out=[];
 for(let r=LG.round-1;r>=0&&out.length<5;r--){
  const fix=d.fixtures[r],res=d.results[r];
  for(let i=0;i<fix.length;i++){
   if(fix[i][0]===ti||fix[i][1]===ti){
    const home=fix[i][0]===ti,sc=res[i];
    out.unshift(home?sc[0]>sc[1]?'W':'L':sc[1]>sc[0]?'W':'L');
    break;
   }
  }
 }
 return out;
}
function lgSim(a,b){ // league fixture
 const A=LG.teams[a].bld,B=LG.teams[b].bld;
 return lgSimBlds(A,B,lgMins());
}
// sim two builds directly (cup entrants aren't LG.teams); `mins` = game-time limit (0 = race to goals)
// timed: a goal total from a triangular distribution over [simMinGoals, simMaxGoals], split by strength `p`, a tie settled by sudden death
function lgSimBlds(A,B,mins){
  const p=1/(1+Math.exp(-((lgOff(A)-lgDef(B))-(lgOff(B)-lgDef(A)))*LGC.simK)),cap=lgGoalCap();
  let ga=0,gb=0;
  if(!mins){while(ga<cap&&gb<cap){if(Math.random()<p)ga++;else gb++;}return[ga,gb];}
  const lo=LGC.simMinGoals,hi=LGC.simMaxGoals,roll=()=>lo+Math.floor(Math.random()*(hi-lo+1));
  const total=Math.round((roll()+roll())/2);   // triangular: varied across lo..hi, clustered mid
  for(let i=0;i<total&&ga<cap&&gb<cap;i++){if(Math.random()<p)ga++;else gb++;}
  while(ga===gb){if(Math.random()<p)ga++;else gb++;}   // golden goal — keeps it decisive
  return[ga,gb];
}
/* ---- upgrade economy ---- */
function lgCost(lvl){if(lvl>=STC.max)return Infinity;const i=lvl-STC.base;return i<0?1:LGC.cost[i]||1;}
function lgAiSpend(t){ // weighted-random spend, position-flavoured (CONFIG.league.spend)
 let guard=300;
 while(t.up>0&&guard-->0){
  const role=LG_ROLES[Math.floor(Math.random()*4)],w=LGC.spend[role],st=t.bld[role];
  let tot=0;for(const k in w){const c=lgCost(st[k]);if(st[k]<STC.max&&t.up>=c)tot+=w[k];}
  if(!tot)continue;
  let x=Math.random()*tot;
  for(const k in w){
   const c=lgCost(st[k]);if(st[k]>=STC.max||t.up<c)continue;
   x-=w[k];if(x<=0){st[k]++;t.up-=c;break;}
  }
 }
}
function lgApply(a,b,ga,gb){
 const A=LG.teams[a],B=LG.teams[b];
 A.gf+=ga;A.ga+=gb;B.gf+=gb;B.ga+=ga;
 if(ga>gb){A.w++;A.p+=3;A.up+=LGC.upWin;B.l++;B.up+=LGC.upLoss;
  if(a===LG.playerId&&gb===0)A.up+=LGC.upCleanSheet;}
 else{B.w++;B.p+=3;B.up+=LGC.upWin;A.l++;A.up+=LGC.upLoss;
  if(b===LG.playerId&&ga===0)B.up+=LGC.upCleanSheet;}
}
function lgOrder(){const a=LG.teams.map((t,i)=>({i,t}));a.sort((x,y)=>y.t.p-x.t.p||(y.t.gf-y.t.ga)-(x.t.gf-x.t.ga)||y.t.gf-x.t.gf);return a;}
function lgOrderDiv(tier){const a=LG.teams.map((t,i)=>({i,t})).filter(e=>e.t.div===tier);a.sort((x,y)=>y.t.p-x.t.p||(y.t.gf-y.t.ga)-(x.t.gf-x.t.ga)||y.t.gf-x.t.gf);return a;}
function lgPlayerFixture(){const pd=playerDiv(),R=LG.divs[pd].fixtures[LG.round];return R?R.find(f=>f[0]===LG.playerId||f[1]===LG.playerId):null;}
/* ---- figurine render image map ---- */
const RENDER_STEM={
 cyborg:'cyborg',deltaborg:'deltaborg',irnman:'irnman',mechaMan:'mechaman',stormer:'stormer',
 rocko:'rocko',manrichie:'richie',manDeano:'deano',manLeo:'leo',manTank:'tank',womanMaria:'maria',womanKimi:'kimi',
 womanTalia:'talia',womanTanya:'tanya',womanSasha:'sasha',womanSandy:'sandy',womanFaye:'faye',
 womanZaneesh:'zaneesh',alienTamirok:'tamirok',alienGrimlot:'grimlot',alienKatum:'katum',
 alienKodus:'kodus',alienZargon:'zargon',alienDrako:'drako',alienAda:'ada',alienZorloth:'zorloth',animalAzlar:'azlar',alienKang:'kang'};
function modelRender(id){const s=RENDER_STEM[id];return s?'assets/renders/render_'+s+'_cycles.png':null;}

const MASK_STEMS=new Set([
 'cyborg','deltaborg','irnman','mechaman','stormer','rocko','leo','tank','richie','deano','maria','kimi',
 'talia','tanya','sasha','sandy','faye','zaneesh','tamirok','grimlot','katum','kodus','zargon','drako','ada','zorloth','azlar','kang']);


function modelRenderMask(id){
 const s=RENDER_STEM[id];
 return (s&&MASK_STEMS.has(s))?'assets/renders/render_'+s+'_teammask.png':null;
}
// ---- silverware ----
// every division and the cup has a trophy, defined on the division and looked up by tier; art is found off the trophy id
function trophyDef(tier){
 if(tier==='cup')return (CUP&&CUP.trophy)||null;
 const d=LGC.divisions[tier];
 return (d&&d.trophy)||null;
}
// .webp with alpha, made from the .jpg renders by tools/trophy-alpha.mjs (the .jpg are on black)
function trophyImg(id,big){return 'assets/renders/render_trophy_'+id+(big?'_cycles':'_thumb')+'.webp';}
function trophyFig(tier,cls,big){
 const d=trophyDef(tier);if(!d)return '';
 return '<span class="troFig'+(cls?' '+cls:'')+'" style="--tc:'+(d.col||'var(--gold)')+'">'+ico('trophy')+
  '<img class="troImg" src="'+trophyImg(d.id,big)+'" alt="'+d.name+'" '+
  'onload="this.parentNode.classList.add(\'on\')" onerror="this.remove()"></span>';
}
// the honours record: LG.trophies is the one source of truth for what the player has won
function trophyList(){return (LG&&LG.trophies)||[];}
function trophyCount(id){let n=0;for(const t of trophyList())if(t.id===id)n++;return n;}
// Idempotent on (season,tier): lgFinalize is already guarded, but re-entry must never double-stamp.
function trophyAward(tier,season){
 const d=trophyDef(tier);if(!d||!LG)return;
 if(!LG.trophies)LG.trophies=[];
 if(LG.trophies.some(t=>t.season===season&&t.tier===tier))return;
 LG.trophies.push({season:season,tier:tier,id:d.id});
}
// backfill honours for older records: a hist row whose champion carries the player's name counts; an old cup title is stamped season 0
function trophyBackfill(){
 if(!LG||LG.trophies)return false;
 LG.trophies=[];
 const me=(LG.teams&&LG.teams[LG.playerId])?LG.teams[LG.playerId].name:null;
 if(me)for(const e of LG.hist||[]){
  const champs=e.divChamps||(e.champ?[null,null,e.champ]:[]);
  for(let t=0;t<champs.length;t++)if(champs[t]===me)trophyAward(t,e.season);
  if(e.cup===me)trophyAward('cup',e.season);
 }
 const cd=trophyDef('cup');
 if(cd){for(let i=trophyCount(cd.id);i<(LG.cupTitles||0);i++)LG.trophies.push({season:0,tier:'cup',id:cd.id});}
 return true;
}
/* ---- live-match bridge (flow.js/rods.js/ai.js read these) ---- */
function teamName(t){return S.lg?S.lg.names[t]:(t===0?cfg.redName:cfg.blueName);}
function teamCol(t){return S.lg?S.lg.cols[t]:(t===0?cfg.redColor:cfg.blueColor);}

function lgGoalCap(){return (LG&&LG.goals!=null)?LG.goals:(S.lg&&S.lg.cup?CUP.goals:LGC.goals);}
function lgMins(){return (LG&&LG.gameTime)||0;}   // match time limit in MINUTES (0 = unlimited)
function lgRulesLabel(){const m=lgMins();return (m?m+' MIN · TO ':'FIRST TO ')+lgGoalCap()+(LG&&LG.special?' · SPECIALS':'')+(LG&&LG.power?' · POWER-UPS':'');}


const LG_RULE_IDS={goals:'lgGoals',time:'lgGameTime',special:'lgSpecial',power:'lgPower'};
const CUP_RULE_IDS={goals:'cupGoals',time:'cupGameTime',special:'cupSpecial',power:'cupPower'};
function seedRuleCtls(ids){
 $(ids.goals).value=String(lgGoalCap());
 $(ids.time).value=String(lgMins());
 $(ids.special).checked=!!(LG&&LG.special);
 $(ids.power).checked=!!(LG&&LG.power);
}
// Writers go to LG, never to cfg — cfg is the quick-match preference and must survive a league.
function bindRuleCtls(ids){
 $(ids.goals).onchange=e=>{if(LG){LG.goals=+e.target.value;saveLG();}Au.ui();};
 $(ids.time).onchange=e=>{if(LG){LG.gameTime=+e.target.value;saveLG();}Au.ui();};
 $(ids.special).onchange=e=>{if(LG){LG.special=e.target.checked;saveLG();}Au.ui();};
 $(ids.power).onchange=e=>{if(LG){LG.power=e.target.checked;saveLG();}Au.ui();};
}
function goalTarget(){return S.lg?lgGoalCap():cfg.goals;}
function gameTimeLimit(){return (S.lg?lgMins():(cfg.gameTime||0))*60;}   // seconds; league/cup read the save's LG.gameTime, quick/AI read cfg.gameTime
// Skill trials pin their own difficulty and are tested first; medals must be comparable across players.
function teamDiff(t){
 if(S.trial&&S.trial.def&&S.trial.def.diff)return S.trial.def.diff;
 return S.lg?(S.lg.diff||LGC.baseDiff):(t===0?(cfg.diffRed||cfg.diff):(cfg.diffBlue||cfg.diff));
}
// pre-warm shatter GLBs for the next league/cup match's two figurines while in the lobby; takes model IDs (t.model / cupEnt().model), since cfg.modelRed/Blue aren't swapped until lgPlayMatch
function primeMatchExplosions(idA,idB){
 if(typeof ensureExplosionModel!=='function')return;
 for(const id of [idA,idB])if(id)ensureExplosionModel(id);
}

let TAPE_IMG={};
function primeMatchTape(idA,idB){
 const keep={};
 for(const id of [idA,idB]){

  for(const src of [id&&modelRender(id),id&&modelRenderMask(id)]){
   if(!src||keep[src])continue;
   if(TAPE_IMG[src]){keep[src]=TAPE_IMG[src];continue;}
   const im=new Image();im.src=src;keep[src]=im;
  }
 }
 TAPE_IMG=keep;                                       // anything not in the next match is dropped
}

function tapeDwell(cb){
 let t1=0,t2=0,armed=false;
 const arm=()=>{if(armed)return;armed=true;clearTimeout(t2);t1=setTimeout(cb,LGC.tapeT*1000);};
 const cap=(LGC.tapeReadyCap||0)*1000;
 if(cap>0){
  t2=setTimeout(arm,cap);

  const imgs=[].slice.call($('lgTapeBody').querySelectorAll('.lgFigImg'))
              .concat(Object.keys(TAPE_IMG).map(k=>TAPE_IMG[k]));
  Promise.all(imgs.map(im=>im&&im.decode?im.decode().catch(()=>0):0)).then(arm,arm);   // wait for tape portraits to decode before arming the dwell
 }else arm();
 return ()=>{clearTimeout(t1);clearTimeout(t2);armed=true;};
}

function tapeFig(col,src,mask,flip,name){
 const f=flip?' flip':'';
 if(!src)return '<div class="lgTapeFig" style="--tc:'+col+'"><div class="lgFigBox lgFigEmpty">?</div>'+
                '<div class="lgFigCap">'+name+'</div></div>';
 const tint=mask?'<div class="lgFigTint'+f+'" style="-webkit-mask-image:url('+mask+
                 ');mask-image:url('+mask+')"></div>':'';
 return '<div class="lgTapeFig" style="--tc:'+col+'">'+
   '<div class="lgFigBox">'+
    '<img src="'+src+'" class="lgFigImg'+f+'" alt="'+name+'">'+
    tint+
   '</div>'+
   '<div class="lgFigCap">'+name+'</div>'+
  '</div>';
}
function renderLgTape(op){
 const T=LG.teams,me=T[LG.playerId],them=T[op];
 const mo=CONFIG.playerModel.models.find(x=>x.id===me.model);
 const to=CONFIG.playerModel.models.find(x=>x.id===them.model);
 const offA=lgOff(me.bld),defA=lgDef(me.bld),offB=lgOff(them.bld),defB=lgDef(them.bld);
 const bar=(label,val,cls)=>'<div class="lgRateBar"><span class="'+cls+'">'+label+'</span><div class="lgRate"><div class="'+cls+'" style="width:'+(val/10*100|0)+'%"></div></div><span class="num">'+(val*10|0)/10+'</span></div>';
 const rA=modelRender(me.model),rB=modelRender(them.model);
 const kA=modelRenderMask(me.model),kB=modelRenderMask(them.model);
 
 const teamCard=(col,name,off,def,figHtml)=>
  '<div class="lgTapeTeam"><h2 style="color:'+col+'">'+name+'</h2>'+figHtml+bar('DEF',def,'def')+bar('OFF',off,'off')+'</div>';
 $('lgTapeBody').innerHTML=
  teamCard(me.col,me.name,offA,defA,tapeFig(me.col,rA,kA,false,mo?mo.name:'?'))+
  '<div class="lgTapeVs"><span>VS</span></div>'+
  teamCard(them.col,them.name,offB,defB,tapeFig(them.col,rB,kB,true,to?to.name:'?'));
 $('lgTapeRound').textContent='ROUND '+(LG.round+1)+' / '+LG.divs[playerDiv()].fixtures.length;
 const ob=$('lgTapeObj');if(ob)ob.innerHTML=typeof obListHTML==='function'?obListHTML($('lgControl').value==='watch'):'';
}
function lgPlayMatch(){
 const fx=lgPlayerFixture();if(!fx)return;
 const pid=LG.playerId,op=fx[0]===pid?fx[1]:fx[0],T=LG.teams;
 S.teamStats=[T[pid].bld,T[op].bld];
 const pdConf=LGC.divisions[playerDiv()];
 S.lg={op,diff:(pdConf&&pdConf.diff)||LGC.baseDiff,names:[T[pid].name,T[op].name],cols:[T[pid].col,T[op].col],rec:false,
        prevKit:{redColor:cfg.redColor,blueColor:cfg.blueColor,modelRed:cfg.modelRed,modelBlue:cfg.modelBlue,special:cfg.special,power:cfg.power}};
 const sel=$('lgControl').value;
 if(sel!=='watch'&&typeof obStart==='function')obStart();   // matchday objectives (js/lgobj.js)
 $('league').classList.add('hidden');
 cfg.redColor=T[pid].col;cfg.modelRed=T[pid].model;cfg.blueColor=T[op].col;cfg.modelBlue=T[op].model;cfg.special=LG.special;cfg.power=LG.power;
   document.documentElement.style.setProperty('--c0',cfg.redColor);
   document.documentElement.style.setProperty('--c1',cfg.blueColor);
  const start=()=>{S.lg.matchStart=S.time;rebuildRodMen();applyColors();startMatch(sel==='watch'?'ai':'red',sel&&sel!=='watch'?sel:null);};

 let tapeDone=!LGC.tape,modelDone=false,venueDone=false;
 const check=()=>{if(!(tapeDone&&modelDone&&venueDone))return;$('lgTape').classList.add('hidden');start();};
lgVenueEnter(lgDivVenue(playerDiv()),()=>{venueDone=true;check();},{silent:true});   // #lgTape is the loading screen
 loadPlayerModel(()=>{modelDone=true;check();});
 if(LGC.tape){
  renderLgTape(op);
  $('lgTape').classList.remove('hidden');
  const go=()=>{tapeDone=true;check();};
  const cancel=tapeDwell(go);
  $('lgTape').onclick=()=>{cancel();go();};
 }
}
function lgRecord(w){ 
 if(!LG||!S.lg||S.lg.rec)return;S.lg.rec=true;
 if(typeof obEnd==='function')obEnd();   // pays before the round moves on (js/lgobj.js)
 const prevRanks=[];for(let t=0;t<3;t++)prevRanks[t]=lgOrderDiv(t).map(e=>e.i);
 const pd=playerDiv(),pdiv=LG.divs[pd];
 const fx=lgPlayerFixture(),round=pdiv.fixtures[LG.round],res=[];
 for(const f of round){
  if(f===fx)res.push(f[0]===LG.playerId?[S.score[0],S.score[1]]:[S.score[1],S.score[0]]);
  else res.push(lgSim(f[0],f[1]));
 }
 round.forEach((f,i)=>lgApply(f[0],f[1],res[i][0],res[i][1]));
 pdiv.results[LG.round]=res;
 for(let t=0;t<3;t++){
  if(t===pd)continue;
  const d=LG.divs[t],fround=d.fixtures[LG.round],dres=[];
  for(const f of fround)dres.push(lgSim(f[0],f[1]));
  fround.forEach((f,i)=>lgApply(f[0],f[1],dres[i][0],dres[i][1]));
  d.results[LG.round]=dres;
 }
 for(let i=0;i<LG.teams.length;i++){if(i!==LG.playerId)lgAiSpend(LG.teams[i]);}
 LG.round++;
  if(LG.round>=pdiv.fixtures.length){
   for(let t=0;t<3;t++){const order=lgOrderDiv(t);LG.divs[t].champ=order[0].t.name;}
   if(!LG.seasonEnd)lgFinalize();
  }
 for(let t=0;t<3;t++){
  const newRank=lgOrderDiv(t).map(e=>e.i);
  for(let i=0;i<newRank.length;i++){const ti=newRank[i];LG.teams[ti].rankD=prevRanks[t].indexOf(ti)-i;}
 }
 saveLG();
}
function lgReturn(){$('lgSeasonEnd').classList.add('hidden');if(LG&&LG.seasonEnd){LG.seasonEnd.shown=true;saveLG();}gotoMenu();openLeague(true);} // win screen → lobby

function lgFinalize(){ // freeze final standings + promotion/relegation + apply player's relegation penalty
  const orders=[lgOrderDiv(0),lgOrderDiv(1),lgOrderDiv(2)];
  const promotedIds=[[],[]],relegatedIds=[[],[]];
  for(let t=0;t<2;t++)promotedIds[t]=orders[t].slice(0,LGC.promoteN).map(e=>e.i);
  for(let t=0;t<2;t++)relegatedIds[t]=orders[t+1].slice(-LGC.relegateN).map(e=>e.i);
  const divs=[];
  for(let t=0;t<3;t++){
   const promotedSet=new Set(t<2?promotedIds[t]:[]);   
   const dropSet=new Set(t>0?relegatedIds[t-1]:[]);    
   const champ=orders[t][0];
   divs.push({name:LGC.divisions[t].name,tier:t,champ:champ.t.name,champId:champ.i,
    order:orders[t].map((e,pi)=>({i:e.i,name:e.t.name,col:e.t.col,w:e.t.w,l:e.t.l,gf:e.t.gf,ga:e.t.ga,p:e.t.p,
     promoted:promotedSet.has(e.i),relegated:dropSet.has(e.i)}))});
  }
  const oldPd=playerDiv();
  const pOrder=orders[oldPd];
  const pPos=pOrder.findIndex(e=>e.i===LG.playerId)+1;
  const pPromoted=oldPd<2&&promotedIds[oldPd].includes(LG.playerId);
  const pRelegated=oldPd>0&&relegatedIds[oldPd-1].includes(LG.playerId);
   const pChamp=oldPd===2&&orders[2][0].i===LG.playerId;
   const pCup=oldPd===2&&pPos<=2; // Premier top 2 qualify for the Champions Cup
   const fate=pChamp?'champion':pPromoted?'promoted':pRelegated?'relegated':'stayed';

  let playerLosses=[],playerGains=[];
  if(pRelegated)playerLosses=lgRelegatePenalty(LG.teams[LG.playerId]);
  else if(pPromoted)playerGains=lgPromoteBoost(LG.teams[LG.playerId],pPos-1);
   LG.seasonEnd={season:LG.season,playerFate:fate,playerPos:pPos,playerDiv:oldPd,cupQualified:pCup,divs,playerLosses,playerGains,shown:false};
   // Silverware stamped here (not at the rollover the way hist is): this is when the season is decided.
   if(pPos===1)trophyAward(oldPd,LG.season);
  saveLG();
}
function lgSeasonEarn(){
  const pd=playerDiv(),dv=LG.divs[pd],pid=LG.playerId,se=LG.seasonEnd;
  let w=0,l=0,gf=0,ga=0,cs=0;
  for(let r=0;r<dv.results.length;r++){
   const fix=dv.fixtures[r],res=dv.results[r];
   for(let i=0;i<fix.length;i++){
    if(fix[i][0]===pid||fix[i][1]===pid){
     const home=fix[i][0]===pid,sc=res[i];
     const my=home?sc[0]:sc[1],opp=home?sc[1]:sc[0];
     gf+=my;ga+=opp;
     if(my>opp){w++;if(opp===0)cs++;}else l++;
    }
   }
  }
  const promoteBonus=se.playerFate==='promoted'?(se.playerPos===1?LGC.upPromote1:LGC.upPromote2):0;
  const champBonus=se.playerFate==='champion'?LGC.upChampTop:0,ob=typeof obSeasonParts==='function'?obSeasonParts():0;
  return {w,l,gf,ga,cs,ob,earned:w*LGC.upWin+l*LGC.upLoss+cs*LGC.upCleanSheet+promoteBonus+champBonus+ob,avail:LG.teams[pid].up};
}
// ---- the season-end screen ----
// one screen at 1280x800, no scrolling: the verdict (where you play next season) | your season's numbers, the three final tables top tier first, the squad's stats
function lgSEDot(c){return '<i class="lgSEDot" style="background:'+c+'"></i>';}
function lgSEGd(v){return (v>0?'+':v<0?'–':'')+Math.abs(v);}
function lgSEPts(n){return n+' pt'+(n===1?'':'s');}
// k = colour, word, next = next season, gap = how near the nearer line was; the emblem is the division's trophy (tro) or a glyph
function lgSEVerdict(se){
  const d=se.playerDiv,pos=se.playerPos,f=se.playerFate,o=se.divs.find(x=>x.tier===d).order,me=o[pos-1],gap=[];
  const cup=se.cupQualified==null?f==='champion':se.cupQualified,up=d<2?LGC.divisions[d+1].name:'',dn=d>0?LGC.divisions[d-1].name:'';
  if(f==='stayed'&&!cup){
   const hi=o[d<2?LGC.promoteN-1:1].p-me.p,lo=d>0?me.p-o[o.length-LGC.relegateN].p:1e9;
   if(hi<=lo)gap.push(hi?lgSEPts(hi)+(d<2?' off promotion':' off the Cup places'):d<2?'missed promotion on goal difference':'missed the Cup on goal difference');
   else gap.push(lo?lgSEPts(lo)+' clear of the drop':'stayed up on goal difference');
  }
  const cupLine=ico('trophy','icoInline')+'Qualified for the Champions Cup';
  if(f==='champion')return{k:'gold',word:'CHAMPIONS',next:cupLine,tro:d,gap};
  if(f==='promoted')return pos===1?{k:'gold',word:'CHAMPIONS',next:'▲ Promoted to '+up,nk:'pro',tro:d,gap}:{k:'pro',word:'PROMOTED',next:'▲ Up to '+up,glyph:ico('chev'),gap};
  if(f==='relegated')return{k:'rel',word:'RELEGATED',next:'▼ Down to '+dn,glyph:ico('chev','dn'),gap};
  if(cup)return{k:'gold',word:'RUNNERS-UP',next:cupLine,glyph:lgOrd(pos),gap};
  return{k:'stay',word:lgOrd(pos)+' PLACE',next:'Staying in '+LGC.divisions[d].name,glyph:lgOrd(pos),gap};
}
function lgSEBanner(se,v){
  const d=se.playerDiv,o=se.divs.find(x=>x.tier===d).order;
  return '<div class="lgSEBan '+v.k+'">'+
   (v.tro!=null?'<div class="lgSEEmb tro">'+trophyFig(v.tro,'troBig',true)+'</div>':'<div class="lgSEEmb"><span>'+v.glyph+'</span></div>')+
   '<div class="lgSEBanTx"><div class="lgSEWord">'+v.word+'</div><div class="lgSENext '+(v.nk||v.k)+'">'+v.next+'</div>'+
   '<div class="lgSEMeta">'+[LGC.divisions[d].name,lgOrd(se.playerPos)+' of '+o.length,lgSEPts(o[se.playerPos-1].p)].concat(v.gap).join(' · ')+'</div></div></div>';
}
function lgSETiles(r){
  const t=(k,v,s,c)=>'<div class="lgSETile'+(c?' '+c:'')+'"><span class="k">'+k+'</span><span class="v">'+v+'</span><span class="s">'+s+'</span></div>';
  return '<div class="lgSEPanel lgSETiles">'+t('RECORD',r.w+'–'+r.l,'won '+r.w+' · lost '+r.l)+t('GOALS',r.gf+'–'+r.ga,'difference '+lgSEGd(r.gf-r.ga))+
   t('CLEAN SHEETS',r.cs,'wins to nil')+t('PARTS EARNED','+'+r.earned+' '+ico('cog','icoInline'),(r.ob?r.ob+' from objectives · ':'')+r.avail+' to spend','gold')+'</div>';
}
// a division's final table, a line where promotion and relegation fall saying where those clubs go
function lgSETable(d,mine){
  const n=d.order.length,up=d.tier<2?LGC.divisions[d.tier+1].name:'',dn=d.tier>0?LGC.divisions[d.tier-1].name:'';
  let h='<div class="lgSEDiv'+(mine?' mine':'')+'"><div class="lgSEPH">'+d.name+(mine?'<em>Your division</em>':'')+'</div>'+
   '<div class="lgSETh"><span>#</span><span>TEAM</span><span>W</span><span>L</span><span>GD</span><span>PTS</span></div>';
  d.order.forEach((e,pi)=>{
   if(dn&&pi===n-LGC.relegateN)h+='<div class="lgSECap rel">▼ Relegated to '+dn+'</div>';
   h+='<div class="lgSETr'+(e.promoted?' pro':'')+(e.relegated?' rel':'')+(e.i===LG.playerId?' me':'')+'"><span class="pos">'+(pi?pi+1:trophyFig(d.tier,'troSm'))+'</span>'+
    '<span class="nm">'+lgSEDot(e.col)+'<b>'+e.name+'</b></span><span>'+e.w+'</span><span>'+e.l+'</span><span>'+lgSEGd(e.gf-e.ga)+'</span><span class="pts">'+e.p+'</span></div>';
   if(up&&pi===LGC.promoteN-1)h+='<div class="lgSECap pro">▲ Promoted to '+up+'</div>';
  });
  return h+'</div>';
}
// the squad's stats after the season; a cell promotion or relegation changed shows by how much
function lgSESquad(se){
  const b=LG.teams[LG.playerId].bld,rel=se.playerFate==='relegated',list=(rel?se.playerLosses:se.playerFate==='promoted'?se.playerGains:null)||[],ch={};
  let tot=0;for(const x of list){ch[x.role+x.key]=x.to-x.from;tot+=Math.abs(x.to-x.from);}
  let h='<span></span>'+LG_KEYS.map(k=>'<span class="h">'+k.toUpperCase()+'</span>').join('');
  for(const role of LG_ROLES){
   h+='<span class="r">'+role+'</span>';
   for(const k of LG_KEYS){const c=ch[role+k]||0;h+='<span class="c'+(c>0?' up':c<0?' dn':'')+'">'+b[role][k]+(c?'<i>'+(c>0?'+':'–')+Math.abs(c)+'</i>':'')+'</span>';}
  }
  const note=!list.length?'Stats change only on promotion or relegation':rel?'Relegation cost the squad '+tot+' points':'Promotion lifted '+list.length+' stats still at the old floor';
  return '<div class="lgSEPanel lgSESquad"><div class="lgSEPH">Squad<em class="'+(!list.length?'':rel?'rel':'pro')+'">'+note+'</em></div><div class="lgSESq">'+h+'</div></div>';
}
function renderLgSeasonEnd(){
  const se=LG.seasonEnd;if(!se)return;
  const cup=se.cupQualified==null?se.playerFate==='champion':se.cupQualified;
  $('lgSEBody').innerHTML=
   '<div class="lgSETitle">'+LG.name+'</div><div class="lgSESub">Season '+se.season+' · final standings</div>'+
   '<div class="lgSETop">'+lgSEBanner(se,lgSEVerdict(se))+lgSETiles(lgSeasonEarn())+'</div>'+
   '<div class="lgSEDivs">'+se.divs.slice().sort((a,b)=>b.tier-a.tier).map(d=>lgSETable(d,d.tier===se.playerDiv)).join('')+'</div>'+
   lgSESquad(se);
  $('lgSECup').classList.toggle('hidden',!cup);
  $('lgSEContinue').classList.toggle('ghost',cup);
}
function showSeasonEnd(){
  const se=LG.seasonEnd;
  $('win').classList.add('hidden');
  $('league').classList.add('hidden');
  hudShow(false);   // the last match's scoreboard and rod chips draw over it otherwise
  $('lgSeasonEnd').classList.remove('hidden');
  renderLgSeasonEnd();
  if(se&&(se.playerPos===1||se.playerFate==='promoted'||se.cupQualified))confetti(0);   // no shower for staying put or going down
  S.lgChampDone=true;
}
function lgWinContinue(){
  if(S.lg&&S.lg.cup){openCup();return;}
  if(LG&&LG.seasonEnd&&!LG.seasonEnd.shown){
    LG.seasonEnd.shown=true;saveLG();
    showSeasonEnd();
  }else lgReturn();
}
// ---- the Opponent panel (league lobby + cup) ----
// head: club name, record, figurine portrait; then DEF/OFF bars and rod stats; opens on your next opponent, a clicked club shows as 'Scout', your own as 'Your club'; pre = 'lg' | 'cup'
function lgOrd(n){return n+({1:'st',2:'nd',3:'rd'}[n>10&&n<14?0:n%10]||'th');}
function lgScoutFill(pre,t,rec,title){
 $(pre+'ScoutTitle').textContent=title;
 const nm=$(pre+'ScoutName');nm.textContent=t.name;nm.style.color=t.col;
 $(pre+'ScoutRec').innerHTML=rec;
 const m=CONFIG.playerModel.models.find(x=>x.id===t.model),fig=$(pre+'ScoutFig');
 fig.innerHTML=m?'<span class="figMug">'+ico('figure','icoInline')+'</span><span class="figCap">'+m.name+'</span>':'';
 if(m)mugImg(m,fig.querySelector('.figMug'),'figMugImg','hasMug');   // AFTER the innerHTML build, or the portrait is thrown away with it
 const bar=(k,v)=>'<div class="lgRateBar"><span class="'+k+'">'+k.toUpperCase()+'</span><div class="lgRate"><div class="'+k+'" style="width:'+(v/10*100|0)+'%"></div></div><span class="num">'+(v*10|0)/10+'</span></div>';
 $(pre+'ScoutBody').innerHTML=bar('def',lgDef(t.bld))+bar('off',lgOff(t.bld))+lgBuildHTML(t.bld,false);
 $(pre+'Scout').classList.remove('hidden');
}
function lgNextOpp(){const fx=lgPlayerFixture();return fx?(fx[0]===LG.playerId?fx[1]:fx[0]):-1;}
function renderLgScout(ti){
 const t=LG.teams[ti],pos=lgOrderDiv(t.div).findIndex(e=>e.i===ti)+1;
 let fh='';for(const c of lgTeamForm(ti))fh+='<span class="'+(c==='W'?'lgW':'lgL')+'">'+c+'</span>';
 lgScoutFill('lg',t,
  '<span class="lgScoutLine"><b>'+lgOrd(pos)+'</b> · '+t.w+'-'+t.l+' · <b>'+t.p+'</b> pts</span>'+
  '<span class="lgScoutLine">GF '+t.gf+' · GA '+t.ga+'</span>'+(fh?'<span class="lgScoutForm">'+fh+'</span>':''),
  ti===LG.playerId?'Your club':ti===lgNextOpp()?'Opponent':'Scout');
}
function renderLgHist(){
 if(!LG.hist||!LG.hist.length){$('lgHistPanel').classList.add('hidden');return;}
 $('lgHistPanel').classList.remove('hidden');
  const playerName=LG.teams[LG.playerId].name;
  const titles=trophyCount((trophyDef(2)||{}).id);
  
   const cups=trophyCount((trophyDef('cup')||{}).id);
   $('lgTitles').textContent=(titles?'· '+titles+'x Premier Champion':'')+(cups?(titles?' · ':'· ')+cups+'x Cup Winner':'');
   let h='<div class="row head"><span>Season</span><span>Division</span><span>Pos</span></div>';
   for(let i=LG.hist.length-1;i>=0;i--){
    const e=LG.hist[i];
    const pos=e.playerPos?e.playerPos+({1:'st',2:'nd',3:'rd'}[e.playerPos]||'th'):'—';
    h+='<div class="row"><span>S'+e.season+(e.cup===playerName?' '+ico('trophy','icoInline gold'):'')+'</span><span>'+(e.playerDiv||'')+'</span><span>'+pos+'</span></div>';
   }
 $('lgHist').innerHTML=h;
}
// ---- trophy cabinet ----
// reads LG.trophies, never the standings (a title survives a later relegation); cup first, then top division down
function renderLgCabinet(){
  const all=trophyList();
  $('lgCabinetPanel').classList.toggle('hidden',!all.length);
  if(!all.length)return;
  let h='';
  for(const tier of ['cup',2,1,0]){
   const won=all.filter(t=>t.tier===tier),d=trophyDef(tier);
   if(!won.length||!d)continue;
   // Backfilled cups carry season 0 (the old counter kept no year) — drop those; ×N carries the total.
   const yrs=won.map(t=>t.season).filter(s=>s>0).sort((a,b)=>a-b);
   const recent=yrs.slice(-3),ell=yrs.length>recent.length?'… ':'';
   h+='<div class="troCard" style="--tc:'+(d.col||'var(--gold)')+'">'+
    trophyFig(tier,'troMd')+
    '<span class="troCardTxt"><span class="troCardName">'+d.name+'</span>'+
    '<span class="troCardYrs">'+(recent.length?ell+'S'+recent.join(' · S'):won.length+' won')+'</span></span>'+
    (won.length>1?'<span class="troCardN">×'+won.length+'</span>':'')+'</div>';
  }
  $('lgCabinet').innerHTML=h;
}
/* ---- lobby UI ---- */
function openLeague(reveal){
 if(!LG)lgNewSeason(false,null,0);
  showScreen('league');   // hides menu/lgSlots + applies saved panel arrangement
  lgSetTab('season');     // always open on the next match, whatever tab was showing last time
  $('lgWipe').classList.add('hidden');   // overlay, so hideScreens() doesn't reach it

  lgVenueEnter(lgDivVenue(playerDiv()));
  if(LG.seasonEnd&&!LG.seasonEnd.shown){showSeasonEnd();return;} // a season just finished — show the summary first
  const pd=playerDiv(),dv=LG.divs[pd];
 if(dv.champ&&!S.lgChampDone){confetti(0);Au.goal('trophy');S.lgChampDone=true;}
 renderLeague(reveal);
 const fx=lgPlayerFixture();
 if(fx){const op=fx[0]===LG.playerId?fx[1]:fx[0];
  renderLgScout(op);
  primeMatchExplosions(LG.teams[LG.playerId].model,LG.teams[op].model); // warm both shatters now, while in the lobby
  primeMatchTape(LG.teams[LG.playerId].model,LG.teams[op].model);       // and both tape portraits, so the splash paints whole
 }
}
function renderLeague(reveal){
 const pd=playerDiv(),dv=LG.divs[pd];
 // Promotion/relegation banner from last hist entry
 let ban='';
 if(LG.hist.length){
  const last=LG.hist[LG.hist.length-1];
  if(last.promoted)ban='<div class="lgProRelBanner pro">▲ PROMOTED TO '+LGC.divisions[pd].name.toUpperCase()+' ▲</div>';
  else if(last.relegated)ban='<div class="lgProRelBanner rel">▼ RELEGATED TO '+LGC.divisions[pd].name.toUpperCase()+' ▼</div>';
  else if(LG.season>1)ban='<div class="lgProRelBanner stay">STAYED IN '+LGC.divisions[pd].name.toUpperCase()+'</div>';
 }
 $('lgSeasonTag').innerHTML=(ban||'')+'<span>'+dv.name+' · SEASON '+LG.season+(dv.champ?' · COMPLETE':' · ROUND '+(LG.round+1)+' / '+dv.fixtures.length)+'</span>';
  // Row hidden when neither applies; the 22px top margin leaves a gap hanging under the panels otherwise.
  const canNext=!!dv.champ,hasCup=!!cupCurrent();
  $('lgNext').classList.toggle('hidden',!canNext);
  $('lgCup').classList.toggle('hidden',!hasCup);
  $('lgCup').textContent=cupLive()?'Champions Cup':'Cup Result';
  $('lgBtnRow').classList.toggle('hidden',!canNext&&!hasCup);
 renderLgTable();renderLgFix();renderLgLast(reveal);renderLgSquad();renderLgHist();renderLgCabinet();
}
function renderLgTable(){
 const pd=playerDiv(),dv=LG.divs[pd];
 const hasPro=pd<2,hasRel=pd>0;
 let h='<span class="h">#</span><span class="h">TEAM</span><span class="h">▼</span><span class="h">W</span><span class="h">L</span><span class="h">GF</span><span class="h">GA</span><span class="h">PTS</span>';
 lgOrderDiv(pd).forEach((e,pi)=>{
  let rowCls='';
  if(hasPro&&pi<LGC.promoteN)rowCls=' class="lgProZone"';
  if(hasRel&&pi>=LGC.divSize-LGC.relegateN)rowCls=' class="lgRelZone"';
  const rd=e.t.rankD;
  let arrow=rd?'<span class="'+(rd>0?'lgUp':'lgDn')+'">'+(rd>0?'▲':'▼')+'</span>':'<span class="lgSt">–</span>';
  h+='<span class="num"'+(rowCls||'')+'>'+(pi+1)+'</span><span class="nm'+(e.i===LG.playerId?' me':'')+'" data-i="'+e.i+'"'+(rowCls||'')+'><i class="dot" style="background:'+e.t.col+'"></i>'+e.t.name+'</span>'+arrow+
   '<span class="num"'+(rowCls||'')+'>'+e.t.w+'</span><span class="num"'+(rowCls||'')+'>'+e.t.l+'</span><span class="num"'+(rowCls||'')+'>'+e.t.gf+'</span><span class="num"'+(rowCls||'')+'>'+e.t.ga+'</span><span class="num"'+(rowCls||'')+'>'+e.t.p+'</span>';
 });
 $('lgTable').innerHTML=h;
 $('lgTable').querySelectorAll('.nm').forEach(n=>{n.onclick=()=>{renderLgScout(+n.dataset.i);};});
}
// the head-to-head, one side each: club colour and standing; the opponent's side is clickable (and a pad stop) to return to the Opponent panel
function lgMatchHTML(a,b){
 const side=(x,c)=>'<div class="lgMs '+c+'"><span class="lgMsName" style="color:'+x.col+'">'+x.name+'</span><span class="lgMsMeta">'+x.meta+'</span></div>';
 return '<div class="lgMatch">'+side(a,'me')+'<span class="lgVs">VS</span>'+side(b,'op')+'</div>';
}
function renderLgFix(){
 const pd=playerDiv(),dv=LG.divs[pd],done=!!dv.champ,T=LG.teams,pid=LG.playerId;
 $('lgSettingsPanel').classList.toggle('hidden',done); // no match to configure once a division is complete

 seedRuleCtls(LG_RULE_IDS);
 $('lgControl').value=LG.control||''; // seed from the save's default so it survives reloads
 $('lgPlay').classList.toggle('hidden',done);
 $('lgControlRow').classList.toggle('hidden',done);
 if(done){
  $('lgObj').innerHTML='';
  const isPlayer=dv.champ===T[pid].name;
  $('lgFixture').innerHTML=ico('trophy','icoInline')+' <span style="color:'+(isPlayer?T[pid].col:'var(--gold)')+';font-size:18px">'+(isPlayer?'YOU ARE THE CHAMPION':dv.champ+' TAKE THE TITLE')+'</span>';
  $('lgRound').innerHTML='<div class="lgFixSm"><span></span><span class="lgVs">CHAMPIONS</span><span></span></div>';
  return;
 }
 const op=lgNextOpp(),order=lgOrderDiv(pd);
 const side=ti=>({name:T[ti].name,col:T[ti].col,meta:lgOrd(order.findIndex(e=>e.i===ti)+1)+' · '+T[ti].p+' pts'});
 $('lgFixture').innerHTML=lgMatchHTML(side(pid),side(op));
 lgObjRender();
 const os=$('lgFixture').querySelector('.lgMs.op');os.title='Show in the Opponent panel';os.onclick=()=>{renderLgScout(op);Au.ui();};
 let h='';
 for(const f of dv.fixtures[LG.round]){
  if(f[0]===pid||f[1]===pid)continue;
  h+='<div class="lgFixSm"><span>'+T[f[0]].name+'</span><span class="lgVs">v</span><span>'+T[f[1]].name+'</span></div>';
 }
 $('lgRound').innerHTML=h?'<div class="lgRoundHead">Also this round</div>'+h:'';
}
// the fixture's matchday objectives under the head-to-head (js/lgobj.js)
function lgObjRender(){const el=$('lgObj');if(el)el.innerHTML=typeof obListHTML==='function'?obListHTML($('lgControl').value==='watch'):'';}
function renderLgLast(reveal){
 const pd=playerDiv(),dv=LG.divs[pd],r=LG.round-1,res=r>=0?dv.results[r]:null;
 $('lgLastPanel').classList.toggle('hidden',!res);
 if(!res)return;
 const T=LG.teams,pid=LG.playerId;let h='';
 dv.fixtures[r].forEach((f,i)=>{
  const isPlayer=f[0]===pid||f[1]===pid;
  const cls='lgFixSm'+(isPlayer?' me':'')+(reveal?' lgRev'+(isPlayer?' pop':'')+'':'');
  const sty=reveal?' style="animation-delay:'+(i*.08)+'s"':'';
  h+='<div class="'+cls+'"'+sty+'><span>'+T[f[0]].name+'</span><b>'+res[i][0]+' – '+res[i][1]+'</b><span>'+T[f[1]].name+'</span></div>';
 });
 $('lgLast').innerHTML=h;
}

// --- squad tab cue: the parts count on both Squad tabs while at least one upgrade is affordable ---
function lgCheapest(t){let m=Infinity;for(const r of LG_ROLES)for(const k of LG_KEYS)m=Math.min(m,lgCost(t.bld[r][k]));return m;}
function lgTabCue(t){
 const n=t.up>=lgCheapest(t)?t.up:0;
 for(const id of ['lgTabBtnSquad','cupTabBtnSquad']){
  const b=$(id);if(!b)continue;
  let c=b.querySelector('.tabCue');
  if(!n){if(c)c.remove();b.removeAttribute('title');continue;}
  if(!c){c=document.createElement('span');c.className='tabCue';c.appendChild(document.createElement('b'));b.appendChild(c);}
  c.firstChild.textContent=n;b.title=n+(n===1?' part':' parts')+' to spend';
 }
}
function renderSquadInto(squadId,upId,again){
 const t=LG.teams[LG.playerId];
 $(upId).textContent=t.up;
 lgTabCue(t);
 $(squadId).innerHTML=lgBuildHTML(t.bld,true);
 $(squadId).querySelectorAll('.sPlus').forEach(b=>{
  const k=b.dataset.k,r=b.dataset.r,st=t.bld[r],v=st[k],cost=lgCost(v);
  b.textContent=v>=STC.max?'':'+'+cost;
  b.disabled=t.up<cost||v>=STC.max;
  b.onclick=()=>{
   if(t.up<cost||v>=STC.max)return;
    st[k]++;t.up-=cost;saveLG();Au.power();again();
  };
 });
}
function renderLgSquad(){renderSquadInto('lgSquad','lgUP',renderLgSquad);}
function renderCupSquad(){renderSquadInto('cupSquad','cupUP',renderCupSquad);}
/* ---- slots screen ---- */
function lgOrderFrom(data,tier){
 if(data.divs){
  const a=data.teams.map((t,i)=>({i,t})).filter(e=>e.t.div===tier);
  a.sort((x,y)=>y.t.p-x.t.p||(y.t.gf-y.t.ga)-(x.t.gf-x.t.ga)||y.t.gf-x.t.gf);
  return a;
 }
 const a=data.teams.map((t,i)=>({i,t}));
 a.sort((x,y)=>y.t.p-x.t.p||(y.t.gf-y.t.ga)-(x.t.gf-x.t.ga)||y.t.gf-x.t.gf);
 return a;
}
// a kit colour for thin lines and bars on the dark card: a dark kit is lifted toward white
function slotTint(hex){
 const n=parseInt(String(hex||'#6baabc').slice(1),16),r=n>>16,g=n>>8&255,b=n&255,l=(.299*r+.587*g+.114*b)/255,k=clamp((.4-l)*1.7,0,.6);
 return 'rgb('+Math.round(r+(255-r)*k)+','+Math.round(g+(255-g)*k)+','+Math.round(b+(255-b)*k)+')';
}
function slotAgo(ts){
 if(!ts)return '';
 const d=Math.floor((Date.now()-ts)/864e5);
 return d<=0?'today':d===1?'yesterday':d<31?d+' days ago':d<60?'last month':d<365?Math.floor(d/30)+' mo ago':d<730?'a year ago':'years ago';
}
// the silverware on a save, one figure a trophy with its count; cup first, then the top division down
function slotHonours(data){
 const by={},o=[];
 for(const t of data.trophies||[]){if(!by[t.tier]){by[t.tier]={tier:t.tier,n:0};o.push(by[t.tier]);}by[t.tier].n++;}
 const rank=e=>e.tier==='cup'?3:e.tier;
 o.sort((a,b)=>rank(b)-rank(a));
 return o.map(e=>'<span class="slotTro">'+trophyFig(e.tier,'',false)+(e.n>1?'<em>×'+e.n+'</em>':'')+'</span>').join('');
}
function renderSlots(){
 let h='';
 for(let s=0;s<LGC.slots;s++){
  let data=null;
  try{data=JSON.parse(localStorage.getItem('fuzeball_league_'+s)||'null');}catch(e){}
  const no='<span class="slotNo">Slot '+(s+1)+'</span>';
  if(data){
   const pid=data.playerId||0,me=data.teams[pid]||{},pd=me.div;
   if(pd==null)continue;
   const pdv=data.divs?data.divs[pd]:null,ord=pdv?lgOrderFrom(data,pd):[],pos=ord.findIndex(e=>e.i===pid)+1;
   const tot=pdv?pdv.fixtures.length:0,rd=data.round||0,done=tot>0&&rd>=tot;
   const col=me.col||'#6baabc',am=CONFIG.playerModel.models.find(m=>m.id===me.model),gd=(me.gf||0)-(me.ga||0);
   let cells='';for(let i=0;i<tot;i++)cells+='<i class="'+(i<rd?'on':i===rd?'now':'')+'"></i>';
   const hon=slotHonours(data),ago=slotAgo(data.saved);
   h+='<div class="lgSlotCard" data-slot="'+s+'" style="--tc:'+col+';--tl:'+slotTint(col)+'">'+
    '<div class="slotPhoto">'+no+
     '<span class="slotMug" data-m="'+(am?am.id:'')+'">'+ico('figure')+'</span>'+
     '<div class="slotLower"><b>'+(am?am.name:'')+'</b>'+(ago?'<i>Played '+ago+'</i>':'')+'</div>'+
    '</div>'+
    '<div class="slotBody">'+
     '<div class="slotTop"><div class="slotDiv"><b>'+(LGC.divisions[pd]?LGC.divisions[pd].name:'Pro League')+'</b><i>Season '+data.season+'</i></div>'+
      (pos&&rd?'<div class="slotPos'+(pos===1?' lead':'')+'"><b>'+lgOrd(pos)+'</b><i>of '+ord.length+'</i></div>':'')+'</div>'+
     '<div class="slotName">'+(me.name||'?')+'</div>'+
     '<div class="slotLeague">'+data.name+'</div>'+
     (tot?'<div class="slotProg"><span>'+(done?'Season complete':'Round '+(rd+1)+' of '+tot)+'</span><span class="slotCells">'+cells+'</span></div>':'')+
     '<div class="slotStats"><div><em>W–L</em><b>'+(me.w||0)+'–'+(me.l||0)+'</b></div><div><em>Pts</em><b>'+(me.p||0)+'</b></div>'+
      '<div><em>GD</em><b>'+(gd>0?'+':'')+gd+'</b></div></div>'+
     (hon?'<div class="slotHon">'+hon+'</div>':'')+
     '<div class="lgSlotBtnRow"><button class="miniBtn ctn">Continue</button><button class="miniBtn del">Delete</button></div>'+
    '</div></div>';
  }else{
   h+='<div class="lgSlotCard empty" data-slot="'+s+'">'+
    '<div class="slotPhoto">'+no+'<span class="slotMug"><span class="slotBig">'+(s+1)+'</span></span></div>'+
    '<div class="slotBody"><div class="slotEmptyLab">New League</div><div class="slotEmptySub">Empty slot</div></div>'+
    '</div>';
  }
 }
 const cards=$('lgSlotCards');cards.innerHTML=h;
 cards.querySelectorAll('.slotMug[data-m]').forEach(el=>mugImg(CONFIG.playerModel.models.find(m=>m.id===el.dataset.m),el,'slotMugImg','hasMug'));   // AFTER the innerHTML build
 cards.querySelectorAll('.lgSlotCard').forEach(card=>{
  const slot=+card.dataset.slot;
  card.onclick=e=>{
   const btn=e.target.closest('.miniBtn');
   if(btn&&btn.classList.contains('del')){
    e.stopPropagation();e.preventDefault();
    uiConfirm('DELETE LEAGUE?','Every season, trophy and upgrade on this save is lost','Delete',()=>{
     localStorage.removeItem('fuzeball_league_'+slot);
     renderSlots();
    });
    return;
   }
   if(btn&&btn.classList.contains('ctn')){
    e.stopPropagation();e.preventDefault();
    loadLG(slot);openLeague();
    return;
   }
   let data=null;
   try{data=JSON.parse(localStorage.getItem('fuzeball_league_'+slot)||'null');}catch(e){}
   if(data){loadLG(slot);openLeague();}
   else openSetup(slot);
  };
 });
}
function openSlots(){
 showScreen('lgSlots');
 renderSlots();
}
/* ---- setup form ---- */
/* ---- 3D figurine preview for setup form ---- */
// Customize's studio (czStudio, a narrower plinth) at the size of #lgSetupStage, drawn on change (no turntable)
let LSP={ready:false,W:0,H:0,dpr:1,scene:null,cam:null,root:null,m:null,mats:[],parts:null,lid:null,bs:1,
 init(){
  if(this.ready)return;
  this.dpr=Math.min(devicePixelRatio,2);
  this.scene=new THREE.Scene();this.parts=czStudio(this.scene,.8);
  this.cam=new THREE.PerspectiveCamera(CONFIG.playerModel.studio.fov,1,.1,200);
  this.root=new THREE.Group();this.root.rotation.y=czYaw(0);this.scene.add(this.root);
  this.ready=true;
 },
 load(modelId,col){
  this.init();
  const am=CONFIG.playerModel.models.find(m=>m.id===modelId)||CONFIG.playerModel.models[0];
  if(this.lid!==am.id){
   if(this.m){this.root.remove(this.m);this.m=null;this.mats=[];}
   const place=src=>{
    const g=src.clone(true);
    let box=new THREE.Box3().setFromObject(g),size=new THREE.Vector3();box.getSize(size);
    this.bs=3.4/(size.y||1);g.scale.setScalar(this.bs*tmScale(0));
    box=new THREE.Box3().setFromObject(g);const ctr=new THREE.Vector3();box.getCenter(ctr);
    g.position.x-=ctr.x;g.position.z-=ctr.z;g.position.y-=box.min.y;
    const tp=new Set(am.teamParts.map(s=>s.toLowerCase()));
    this.mats=[];g.traverse(ch=>{if(!ch.isMesh)return;const cm=ch.material.clone();ch.material=cm;if(tp.has(cm.name.toLowerCase()))this.mats.push(cm);});
    this.m=g;this.lid=am.id;this.root.add(g);
    this.paint(col);
   };
   const cached=typeof PV!=='undefined'&&PV.cache&&PV.cache[am.id];
   if(cached){if(typeof touchModelCache==='function')touchModelCache(PV.cacheOrder,am.id);place(cached);return;}
   newGLTF().load(am.src,gltf=>{
    if(typeof pvCachePut==='function')pvCachePut(am.id,gltf.scene);
    else if(typeof PV!=='undefined'&&PV.cache)PV.cache[am.id]=gltf.scene;
    place(gltf.scene);
   },undefined,()=>{
    const fb=typeof pvFallback==='function'?pvFallback():new THREE.Group();
    if(typeof pvCachePut==='function')pvCachePut(am.id,fb);
    else if(typeof PV!=='undefined'&&PV.cache)PV.cache[am.id]=fb;
    place(fb);
   });
  }else{this.paint(col);}
 },
 paint(col){
  const c=kitLin(col);   // linear for the sRGB preview renderer (world.js kitLin)
  this.mats.forEach(m=>{m.color.copy(c);applyTeamFinish(m,0,c,false);});
  czPaint(this.parts,c);
  this.draw();
 },
 // the camera fitted to the stage as it is laid out now, then one frame
 draw(){
  const st=$('lgSetupStage');if(!this.ready||!st)return;
  this.W=st.clientWidth;this.H=st.clientHeight;if(!this.W||!this.H)return;
  const S=CONFIG.playerModel.studio,d=czFrameD(this.cam,this.W,this.H,1,S.frameW*.8);
  this.cam.aspect=this.W/this.H;this.cam.updateProjectionMatrix();
  this.cam.position.set(0,S.look+Math.sin(S.pitch)*d,Math.cos(S.pitch)*d);this.cam.lookAt(0,S.look,0);
  PRV.draw(this.scene,this.cam,$('lgSetupFig'),this.W,this.H,this.dpr);
 }
};
function openSetup(slot){
 showScreen('lgSetup');
 $('lgSetupLgName').value='LEAGUE '+(slot+1);
 $('lgSetupName').value=cfg.redName||'RED';
 $('lgSetupLgName').maxLength=$('lgSetupName').maxLength=CONFIG.control.nameMaxLength;
 $('lgSetupGoals').value=String(cfg.goals||LGC.goals);
 $('lgSetupGameTime').value=String(cfg.gameTime||0);
 $('lgSetupSpecial').checked=cfg.special;
 $('lgSetupPower').checked=cfg.power;
 $('lgSetupControl').value=(LG&&LG.control)||''; // default rod control baked into this save (overridable in the lobby)
 $('lgSetupDiv').value='1';
 // the club's kit starts as Kick Off's team 1: figure cards, swatches and the mixer from Customize (js/customize.js)
 const kit={model:cfg.modelRed,col:cfg.redColor.toLowerCase()},pal=$('lgSetupPal'),pn=document.querySelector('.lgSetupKit');
 const setCol=hex=>{kit.col=hex.toLowerCase();show();};
 const mix=czMixBuild($('lgSetupMix'),'lsM',setCol);
 const show=()=>{
  const am=CONFIG.playerModel.models.find(m=>m.id===kit.model)||CONFIG.playerModel.models[0];
  czRosterMark($('lgSetupModels'),am.id);czSwatchMark(pal,kit.col);czMixSync('lsM',mix,kit.col);
  $('lgSetupFigName').textContent=am.name;$('lgSetupFigBlurb').textContent=am.blurb||'';
  if(pn)pn.style.setProperty('--tc',kit.col);
  LSP.load(am.id,kit.col);
 };
 czRoster($('lgSetupModels'),id=>{kit.model=id;show();});
 czSwatches(pal,setCol);
 requestAnimationFrame(show);   // the stage has its laid-out size once the screen is showing
 $('lgSetupCancel').onclick=()=>showScreen('lgSlots');
 $('lgSetupCreate').onclick=()=>{
  const opts={
   name:$('lgSetupLgName').value.trim().toUpperCase()||'LEAGUE '+(slot+1),
   teamName:($('lgSetupName').value||'YOU').toUpperCase(),
   teamCol:kit.col,
   model:kit.model,
   startDiv:+$('lgSetupDiv').value,
   goals:+$('lgSetupGoals').value,
   gameTime:+$('lgSetupGameTime').value,
   special:$('lgSetupSpecial').checked,
   power:$('lgSetupPower').checked,
   control:$('lgSetupControl').value
  };
  lgNewSeason(false,opts,slot);
  $('lgSetup').classList.add('hidden');
  openLeague();
 };
}

/* ============== CHAMPIONS CUP ================ */

function cupEnt(id,pool){
  if(id==='player'){const t=LG.teams[LG.playerId];return{id:'player',name:t.name,col:t.col,model:t.model,bld:t.bld};}
  const p=pool||(LG.cup&&LG.cup.pool)||[];
  return p.find(e=>e.id===id)||{id,name:'—',col:'#93a5c6',model:null,bld:lgBld(CUP.base)};
}
function cupRate(e){return lgOff(e.bld)+lgDef(e.bld);}   // seeding strength — the same two numbers the tape shows
function cupChampName(){const c=LG&&LG.cup&&LG.cup.champion;return c?(c==='player'?LG.teams[LG.playerId].name:cupEnt(c).name):null;}

function cupValid(){return !!(LG&&LG.cup&&LG.cup.roundsTies&&LG.cup.roundsTies.length);}

function cupLive(){return cupValid()&&!LG.cup.done&&LG.cup.season===LG.season;}
function cupCurrent(){return cupValid()&&LG.cup.season===LG.season;}
function cupMakePool(existing){ // generate the elite pool ONCE; persists on LG across seasons
  if(existing&&existing.length)return existing;
  const mids=CONFIG.playerModel.models.filter(m=>m.src).map(m=>m.id);
  const pcol=LG.teams[LG.playerId].col;
  const names=CUP.names.slice(),cols=CUP.cols.slice();
  for(let i=names.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)),t=names[i];names[i]=names[j];names[j]=t;}
  for(let i=cols.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)),t=cols[i];cols[i]=cols[j];cols[j]=t;}
  const pool=[];
  for(let n=0;n<CUP.poolSize;n++){
    let col=cols[n%cols.length];
    if(lgColDist(col,pcol)<LGC.colClash){const safe=cols.filter(c=>lgColDist(c,pcol)>=LGC.colClash);col=safe.length?safe[Math.floor(Math.random()*safe.length)]:col;}
    const team={id:'cup'+n,name:names[n]||('CUP TEAM '+(n+1)),col,
      model:mids[Math.floor(Math.random()*mids.length)],
      bld:lgBld(CUP.base),up:Math.round(rand(CUP.budget[0],CUP.budget[1]))};
lgAiSpend(team); // weighted-random spend → position-flavoured elite builds
    pool.push(team);
  }
  return pool;
}

function cupSeedOrder(n){
  let o=[0];
  while(o.length<n){const m=o.length*2-1,x=[];for(let i=0;i<o.length;i++){x.push(o[i]);x.push(m-o[i]);}o=x;}
  return o;
}
function cupCreate(){ // draw a fresh cup for this season's qualifier
  if(!LG)return;
  const pid=LG.playerId;
  const pool=cupMakePool((LG.cup&&LG.cup.pool)||null); // pool persists across championships
  const ids=pool.map(e=>e.id);
  for(let i=ids.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)),t=ids[i];ids[i]=ids[j];ids[j]=t;}
  const drawn=['player'].concat(ids.slice(0,CUP.drawSize)); // player + 7 of 12 (5 spares)
  // WHO you get is random; WHERE (cupSeedOrder over the ranked field) is not
  if(CUP.seeded===false)for(let i=drawn.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1)),t=drawn[i];drawn[i]=drawn[j];drawn[j]=t;}
  else drawn.sort((a,b)=>cupRate(cupEnt(b,pool))-cupRate(cupEnt(a,pool)));
  const seeds={};drawn.forEach((id,i)=>{seeds[id]=i+1;});   // rendered beside each name
  const slots=cupSeedOrder(drawn.length).map(s=>drawn[s]);
  const ties=[];for(let i=0;i<slots.length;i+=2)ties.push({a:slots[i],b:slots[i+1],res:null,played:false});
  // LG.cup assigned last, whole, so a throw above leaves the previous state intact
  LG.cup={season:LG.season,round:0,playerOut:false,done:false,champion:null,celeb:false,pool,seeds,roundsTies:[ties]};
  LG.teams[pid].up+=CUP.enterParts; // participation bonus
  if(LG.seasonEnd)LG.seasonEnd.shown=true; // don't re-pop the season summary on return
  saveLG();
}
function cupPlayerTie(){ // the player's current unplayed tie, or null
  if(!LG||!LG.cup||LG.cup.done)return null;
  const ties=LG.cup.roundsTies[LG.cup.round];
  return ties.find(t=>(t.a==='player'||t.b==='player')&&!t.played)||null;
}
function cupPlayTie(){
  const tie=cupPlayerTie();if(!tie)return;
  const oppId=tie.a==='player'?tie.b:tie.a;
  const pa=cupEnt('player'),pb=cupEnt(oppId);
  S.teamStats=[pa.bld,pb.bld];
  // prevKit is kit only (the venue is the cup session's); carried through consecutive ties
  const pk=(S.lg&&S.lg.prevKit)||{redColor:cfg.redColor,blueColor:cfg.blueColor,modelRed:cfg.modelRed,modelBlue:cfg.modelBlue,
            special:cfg.special,power:cfg.power};
  S.lg={cup:true,diff:CUP.diff||LGC.baseDiff,res:tie,names:[pa.name,pb.name],cols:[pa.col,pb.col],
        banner:'CHAMPIONS CUP · '+CUP.rounds[LG.cup.round],rec:false,prevKit:pk};
  const sel=$('cupControl').value;
  if(sel!=='watch'&&typeof obStart==='function')obStart();   // matchday objectives (js/lgobj.js)
  $('league').classList.add('hidden');$('championsCup').classList.add('hidden');
  cfg.redColor=pa.col;cfg.modelRed=pa.model;cfg.blueColor=pb.col;cfg.modelBlue=pb.model;
  // match rules come from the league (not CUP.*): a tie plays to the qualifying season's goal target, clock, special balls and power-ups
  cfg.special=LG.special;cfg.power=LG.power;
  document.documentElement.style.setProperty('--c0',cfg.redColor);
  document.documentElement.style.setProperty('--c1',cfg.blueColor);
  const start=()=>{S.lg.matchStart=S.time;rebuildRodMen();applyColors();startMatch(sel==='watch'?'ai':'red',sel&&sel!=='watch'?sel:null);};
  // same gate as lgPlayMatch, normally synchronous; cupVenue pins the pitch to this tie
  let tapeDone=!LGC.tape,modelDone=false,venueDone=false;
  const check=()=>{if(!(tapeDone&&modelDone&&venueDone))return;$('lgTape').classList.add('hidden');start();};
  lgVenueEnter(cupVenue(),()=>{venueDone=true;check();},{silent:true});   // #lgTape is the loading screen
  loadPlayerModel(()=>{modelDone=true;check();});
  if(LGC.tape){
    renderCupTape(oppId);
    $('lgTape').classList.remove('hidden');
    const go=()=>{tapeDone=true;check();};
    const cancel=tapeDwell(go);   // dwell starts once the portraits can paint (see tapeDwell)
    $('lgTape').onclick=()=>{cancel();go();};
  }
}
function renderCupTape(oppId){ // mirror renderLgTape but read cup entrants (not LG.teams)
  const me=cupEnt('player'),them=cupEnt(oppId);
  const mo=CONFIG.playerModel.models.find(x=>x.id===me.model);
  const to=CONFIG.playerModel.models.find(x=>x.id===them.model);
  const offA=lgOff(me.bld),defA=lgDef(me.bld),offB=lgOff(them.bld),defB=lgDef(them.bld);
  const bar=(label,val,cls)=>'<div class="lgRateBar"><span class="'+cls+'">'+label+'</span><div class="lgRate"><div class="'+cls+'" style="width:'+(val/10*100|0)+'%"></div></div><span class="num">'+(val*10|0)/10+'</span></div>';
  const rA=modelRender(me.model),rB=modelRender(them.model);
  const kA=modelRenderMask(me.model),kB=modelRenderMask(them.model);
  // Card markup is tapeFig(), shared with renderLgTape.
  const teamCard=(col,name,off,def,figHtml)=>
   '<div class="lgTapeTeam"><h2 style="color:'+col+'">'+name+'</h2>'+figHtml+bar('DEF',def,'def')+bar('OFF',off,'off')+'</div>';
  $('lgTapeBody').innerHTML=
   teamCard(me.col,me.name,offA,defA,tapeFig(me.col,rA,kA,false,mo?mo.name:'?'))+
   '<div class="lgTapeVs"><span>VS</span></div>'+
   teamCard(them.col,them.name,offB,defB,tapeFig(them.col,rB,kB,true,to?to.name:'?'));
  $('lgTapeRound').textContent=CUP.rounds[LG.cup.round];
  cupObjRender('lgTapeObj');
}
function cupWinnerOf(t){return t.res[0]>t.res[1]?t.a:t.b;}
// a tie's res is indexed by a/b, but the player is always team 0 in the live match, so orient the scoreline here
function cupTieRes(tie,pGoals,oGoals){return tie.a==='player'?[pGoals,oGoals]:[oGoals,pGoals];}
// Tree pairing shared by live play and the sim-ahead: winner of tie 2j meets winner of 2j+1.
function cupNextRound(ties){
  const w=ties.map(cupWinnerOf),nt=[];
  for(let i=0;i<w.length;i+=2)nt.push({a:w[i],b:w[i+1],res:null,played:false});
  return nt;
}
function cupAdvance(ties){ // sim the rest of the bracket from `ties`' winners down to one champion (stores ties)
  if(ties.length<2)return cupWinnerOf(ties[0]);
  let cur=cupNextRound(ties);
  for(;;){
    for(const t of cur){const ea=cupEnt(t.a),eb=cupEnt(t.b);t.res=lgSimBlds(ea.bld,eb.bld,lgMins());t.played=true;}
    LG.cup.roundsTies.push(cur);
    if(cur.length<2)return cupWinnerOf(cur[0]);
    cur=cupNextRound(cur);
  }
}
function awardCupWin(){
  const pid=LG.playerId;
  LG.teams[pid].up+=CUP.winParts;
  LG.cupTitles=(LG.cupTitles||0)+1;   // kept: old saves are backfilled from it, costs a byte
  // The cup is played in the gap between seasons, so the season it belongs to is the one on the cup itself.
  trophyAward('cup',(LG.cup&&LG.cup.season)||LG.season);
}
// `w` is accepted so flow.js can call cupRecord and lgRecord alike, but ignored: S.score is authoritative
function cupRecord(w){ // called by endMatch while S.lg.cup is live
  if(!LG||!LG.cup||!S.lg||!S.lg.cup||S.lg.rec)return;S.lg.rec=true;
  const cup=LG.cup,round=cup.round,ties=cup.roundsTies[round],tie=S.lg.res,pid=LG.playerId;
  if(typeof obEnd==='function')obEnd();   // pays before the round moves on (js/lgobj.js)
  tie.res=cupTieRes(tie,S.score[0],S.score[1]);tie.played=true;
  for(const t of ties){if(t===tie)continue;const ea=cupEnt(t.a),eb=cupEnt(t.b);t.res=lgSimBlds(ea.bld,eb.bld,lgMins());t.played=true;}
  const last=round>=CUP.rounds.length-1;
  let parts=0;
  if(cupWinnerOf(tie)!=='player'){       // eliminated → sim the remaining rounds to crown a champion
    cup.playerOut=true;
    cup.champion=last?cupWinnerOf(tie):cupAdvance(ties);   // beaten finalist: the team that beat us lifts it
    cup.round=cup.roundsTies.length-1;
    cup.done=true;
  }else if(last){                        // won the Final
    cup.champion='player';cup.done=true;parts=CUP.winParts;awardCupWin();   // awardCupWin does the credit
  }else{                                 // through to the next round
    cup.roundsTies.push(cupNextRound(ties));cup.round++;
    parts=CUP.tieParts||0;LG.teams[pid].up+=parts;
  }
  // Read by endMatch's win screen.
  S.lg.parts=parts;S.lg.champ=cup.done&&cup.champion==='player';
  // the trophy is stamped into LG.hist by lgNewSeason, not here (hist[N] is pushed at the rollover into N+1)
  saveLG();
}
/* ---- cup lobby UI (mirrors the league lobby panel-for-panel) ---- */
// Just the tree. Next-tie line and trophy shot have panels of their own (renderCupFix / cupResult).
function renderCupBracket(){
  const cup=LG.cup,sd=cup.seeds||{};
  let h='<div class="cupBracket">';
  for(let r=0;r<cup.roundsTies.length;r++){
    const ties=cup.roundsTies[r];
    h+='<div class="cupRound"><div class="cupRoundHead">'+CUP.rounds[r]+'</div>';
    for(const t of ties){
      const ea=cupEnt(t.a),eb=cupEnt(t.b);
      const aWon=t.res&&t.res[0]>t.res[1],bWon=t.res&&t.res[1]>t.res[0];
      const playerHere=(t.a==='player'||t.b==='player');
      // data-ent drives the scout click — same affordance as clicking a league standings row.
      const row=(ent,goals,won,isPlayer)=>
        '<div class="cupTeam'+(won?' win':'')+(isPlayer?' me':'')+'" data-ent="'+ent.id+'">'+
        '<span class="seed">'+(sd[ent.id]||'')+'</span>'+
        '<i class="dot" style="background:'+ent.col+'"></i>'+
        '<span class="nm">'+ent.name+'</span>'+
        (t.res?'<span class="sc">'+goals+'</span>':'<span class="sc"></span>')+'</div>';
      h+='<div class="cupTie'+(playerHere?' me':'')+'">'+
        row(ea,t.res?t.res[0]:0,aWon,t.a==='player')+
        row(eb,t.res?t.res[1]:0,bWon,t.b==='player')+'</div>';
    }
    h+='</div>';
  }
  h+='</div>';
  if(cup.done){
    const won=cup.champion==='player',ch=cupEnt(cup.champion);
    h+='<div class="cupResult '+(won?'win':'')+'">'+ico('trophy','icoInline')+' '+(won?'YOU ARE CHAMPION!':ch.name+' WIN THE CUP')+'</div>';
  }
  $('cupBracket').innerHTML=h;
  $('cupBracket').querySelectorAll('.cupTeam').forEach(n=>{n.onclick=()=>renderCupScout(n.dataset.ent);});
}
// Next Tie + Match Settings, the cup's twin of renderLgFix; both panels drop out once there's no tie left
function renderCupFix(){
  const sd=(LG.cup.seeds)||{},tie=cupPlayerTie(),me=cupEnt('player');
  $('cupFixturePanel').classList.toggle('hidden',!tie);
  $('cupSettingsPanel').classList.toggle('hidden',!tie);
  $('cupPlay').classList.toggle('hidden',!tie);
  $('cupControlRow').classList.toggle('hidden',!tie);
  $('cupObj').innerHTML='';
  seedRuleCtls(CUP_RULE_IDS);
  // Its OWN key, not LG.control: a lock picked for a league round shouldn't follow you into a final.
  $('cupControl').value=LG.cupControl!=null?LG.cupControl:(LG.control||''); // own key — a league-round lock shouldn't follow into a final
  if(!tie)return;
  const opp=cupEnt(tie.a==='player'?tie.b:tie.a);
  const side=e=>({name:e.name,col:e.col,meta:sd[e.id]?'Seed '+sd[e.id]:'Rating '+((cupRate(e)*10|0)/10)});
  $('cupFixture').innerHTML=lgMatchHTML(side(me),side(opp));
  cupObjRender('cupObj');
  const os=$('cupFixture').querySelector('.lgMs.op');os.title='Show in the Opponent panel';os.onclick=()=>{renderCupScout(opp.id);Au.ui();};
  primeMatchExplosions(me.model,opp.model); // warm both shatters now, while in the lobby
  primeMatchTape(me.model,opp.model);       // and both tape portraits, so the splash paints whole
}
function cupObjRender(id){const el=$(id);if(el)el.innerHTML=typeof obListHTML==='function'?obListHTML($('cupControl').value==='watch',true):'';}
// cup scout: entrants aren't LG.teams (no table, W/L, GF/GA, form); the record line is the seed + cup rating (`cupRate`)
function renderCupScout(id){
  if(!id)return;
  const e=cupEnt(id),sd=(LG.cup&&LG.cup.seeds)||{},tie=cupPlayerTie(),opp=tie&&(tie.a==='player'?tie.b:tie.a);
  lgScoutFill('cup',e,
    (sd[e.id]?'<span class="lgScoutLine"><b>Seed '+sd[e.id]+'</b></span>':'')+
    '<span class="lgScoutLine">Rating <b>'+((cupRate(e)*10|0)/10)+'</b></span>',
    id==='player'?'Your club':id===opp?'Opponent':'Scout');
}
// cup honours: this season's trophy is read off LG.cup and prepended (hist[N] is pushed after the cup); gated on cupCurrent() so a finished bracket isn't drawn twice
function renderCupHist(){
  const playerName=LG.teams[LG.playerId].name,rows=[];
  if(cupCurrent()&&LG.cup.done&&LG.cup.champion)rows.push({season:LG.cup.season,champ:cupChampName()});
  for(let i=LG.hist.length-1;i>=0;i--){const e=LG.hist[i];if(e.cup)rows.push({season:e.season,champ:e.cup});}
  $('cupHistPanel').classList.toggle('hidden',!rows.length);
  if(!rows.length)return;
  const cups=LG.cupTitles||0;
  $('cupTitles').textContent=cups?'· '+cups+'x Winner':'';
  let h='<div class="row head"><span>Season</span><span>Champion</span></div>';
  for(const r of rows){
    const mine=r.champ===playerName;
    h+='<div class="row"><span>S'+r.season+'</span><span'+(mine?' class="me"':'')+'>'+(mine?ico('trophy','icoInline gold')+' ':'')+r.champ+'</span></div>';
  }
  $('cupHist').innerHTML=h;
}
function renderCup(){
  if(!LG||!LG.cup)return;
  const cup=LG.cup,out=cup.done&&cup.playerOut;
  $('cupTitle').textContent=CUP.name;
  // Rules ride the subtitle as well as the settings panel; on a DECIDED cup the panel is gone.
  $('cupSub').textContent='SEASON '+cup.season+' · '+(cup.done?(out?'ELIMINATED':'COMPLETE'):CUP.rounds[cup.round])+' · '+lgRulesLabel();
  renderCupBracket();renderCupFix();renderCupSquad();renderCupHist();
  // Row hidden when Continue isn't visible, or its 22px top margin leaves a gap under the bracket.
  $('cupDone').classList.toggle('hidden',!cup.done);
  $('cupBtnRow').classList.toggle('hidden',!cup.done);
  // Lifting the cup is the biggest thing in the mode — fires once, latched on the save.
  if(cup.done&&cup.champion==='player'&&!cup.celeb){cup.celeb=true;saveLG();confetti(0);Au.goal('trophy');}
}
function openCup(){
  // overlays + the HUD aren't in the screen registry — taken down by hand before routing.
  $('lgSeasonEnd').classList.add('hidden');$('lgForfeit').classList.add('hidden');$('lgWipe').classList.add('hidden');
  $('pause').classList.add('hidden');$('win').classList.add('hidden');hudShow(false);
  showScreen('championsCup');   // applies this screen's saved panel arrangement (js/layout.js)
  cupSetTab('cup');             // always open on the tie, whatever tab was showing last time
  // Cup owns its own venue (same rule as the league lobby); the screen change above cancels the
  // restore, so walking league→cup doesn't free and re-fetch a room in between.
  lgVenueEnter(cupVenue());
  renderCup();
  // Open on the opponent so the scout panel isn't a click-to-discover surface most players never find.
  const tie=cupPlayerTie();
  if(tie)renderCupScout(tie.a==='player'?tie.b:tie.a);
  else if(LG.cup.champion)renderCupScout(LG.cup.champion);
}
function cupReturn(){gotoMenu();openLeague(true);}
function lgRestart(keep){
 lgNewSeason(keep);
 renderLeague();
 const fx=lgPlayerFixture();
 if(fx)renderLgScout(fx[0]===LG.playerId?fx[1]:fx[0]);
 Au.ui();
}
SCREENS.league.onHide=()=>{$('lgWipe').classList.add('hidden');};   // overlay — hideScreens() walks past it; covers Esc and the corner arrow
// lobby tabs: the ⊞ belongs to the tab it arranges (Squad has none); layApply re-runs on reveal (a hidden tab's wrap measures 0 wide)
const LG_TABS=['season','squad','club'];
function lgSetTab(t){
 if(LG_TABS.indexOf(t)<0)t='season';
 for(const k of LG_TABS){$('lgTab_'+k).classList.toggle('hidden',k!==t);$('lgTabBtn'+k[0].toUpperCase()+k.slice(1)).classList.toggle('on',k===t);}
 $('lgEditLayout').classList.toggle('hidden',t!=='season');
 $('lgClubEditLayout').classList.toggle('hidden',t!=='club');
 if(typeof layApply==='function'){if(t==='season')layApply('league');else if(t==='club')layApply('leagueClub');}
}
// the cup's tabs, same shape: Cup (bracket, tie, opponent), Squad, Club (rules + honours)
const CUP_TABS=['cup','squad','club'];
function cupSetTab(t){
 if(CUP_TABS.indexOf(t)<0)t='cup';
 for(const k of CUP_TABS){$('cupTab_'+k).classList.toggle('hidden',k!==t);$('cupTabBtn'+k[0].toUpperCase()+k.slice(1)).classList.toggle('on',k===t);}
 $('cupEditLayout').classList.toggle('hidden',t!=='cup');
 $('cupClubEditLayout').classList.toggle('hidden',t!=='club');
 if(typeof layApply==='function'){if(t==='cup')layApply('championsCup');else if(t==='club')layApply('cupClub');}
}
/* ---- bind ---- */
function bindLeague(){
  for(const k of LG_TABS)$('lgTabBtn'+k[0].toUpperCase()+k.slice(1)).onclick=()=>{lgSetTab(k);Au.ui('tab');};
  for(const k of CUP_TABS)$('cupTabBtn'+k[0].toUpperCase()+k.slice(1)).onclick=()=>{cupSetTab(k);Au.ui('tab');};
  // A first-ever match through the League is offered the tutorial first, same as Kick Off (js/tutorial.js).
  $('btnLeague').onclick=()=>{Au.init();Au.ui();if(typeof tutOffer==='function'&&tutOffer(openSlots,'Go to the League'))return;openSlots();};
  $('lgBack').onclick=()=>{showScreen('home');Au.ui('back');};
  // Corner ↺ always resets (confirm is because it's a thumb-width from Back and unlabelled).
  $('lgReset').onclick=()=>{$('lgWipe').classList.remove('hidden');Au.ui('open');};
  $('btnWipeCancel').onclick=()=>{$('lgWipe').classList.add('hidden');Au.ui('back');};
  $('btnWipe').onclick=()=>{$('lgWipe').classList.add('hidden');lgRestart(false);};
  $('lgNext').onclick=()=>lgRestart(true);
   $('lgPlay').onclick=lgPlayMatch;
   bindRuleCtls(LG_RULE_IDS);bindRuleCtls(CUP_RULE_IDS);
   $('lgControl').onchange=e=>{if(LG){LG.control=e.target.value;saveLG();lgObjRender();}Au.ui();};   // persist rod-control choice across reloads
   $('lgCup').onclick=openCup;
   $('btnWinContinue').onclick=lgWinContinue;
   $('lgSEContinue').onclick=lgReturn;
   $('lgSECup').onclick=()=>{if(!cupLive())cupCreate();openCup();};
   $('cupPlay').onclick=cupPlayTie;
   $('cupDone').onclick=cupReturn;   
   $('cupBack').onclick=cupReturn;
   // Own key, not LG.control: the cup is a different table with different stakes.
   $('cupControl').onchange=e=>{if(LG){LG.cupControl=e.target.value;saveLG();cupObjRender('cupObj');}Au.ui();};
   $('lgSlotsBack').onclick=()=>{showScreen('home');Au.ui('back');};
}
bindLeague();
