'use strict';
// ===== roster: the Kick Off lobby =====
// two team columns of seat cards; a device joins a side (keyboard Space / pad A, or the chips under a column), picks its rods, and that's a player
// it only edits specs (S.roster = [{team, devs[], lockRole}]); flow.js turns them into live seats (js/seats.js) at kickoff, so a rematch keeps the line-up
// device rule: the first seat absorbs every unclaimed device, each later seat takes only the one it joined with, removed from whoever held it (rosAbsorb); back to one seat re-absorbs
// rods: lockRole null = AUTO, 'BACK' / 'FRONT' / one role = a pick; seatRoleSplit (seats.js) shares them out, the same call the match makes
// the panel re-renders from a signature diff (rosSig) on a rAF while open
const ROS={raf:0,kbdHeld:false,lastSig:'',seeded:false,home:-1,used:{}};

// ---- devices ----
function rosPads(){const p=(navigator.getGamepads?navigator.getGamepads():[])||[],o=[];
 for(let i=0;i<p.length&&i<CONFIG.seats.maxPads;i++)if(p[i])o.push('pad'+i);return o;}
function rosDevList(){return['kbd','mouse'].concat(rosPads());}
function rosDevOwner(tok){for(let i=0;i<S.roster.length;i++)if(S.roster[i].devs.indexOf(tok)>=0)return S.roster[i];return null;}
function rosFreeDevs(){return rosDevList().filter(t=>!rosDevOwner(t));}
// devices a new player can take off an existing one, only from a seat that still has one left; 'pad*' doesn't count
function rosTakeableDevs(){
 return rosDevList().filter(t=>{const o=rosDevOwner(t);
  return!!o&&o.devs.filter(x=>x!=='pad*').length>1;});
}
function rosDevName(t){return SEAT_DEV_NAME[t]||t;}
// 'pad*' is never shown (it means 'any pad plugged in later'); rosAbsorb adds the real padN alongside it
function rosDevLabel(s){return s.devs.filter(t=>t!=='pad*').map(rosDevName).join(' + ')||'—';}
// a lone seat holds everything (solo play); runs after every join/leave and tick, so a pad plugged in mid-lobby is picked up
// it also gets the catch-all 'pad*' (seats.js) for pads plugged in after kickoff; stripped once a second seat exists
function rosAbsorb(){
 if(S.roster.length!==1){S.roster.forEach(s=>{const i=s.devs.indexOf('pad*');if(i>=0)s.devs.splice(i,1);});return;}
 const s=S.roster[0];
 rosFreeDevs().forEach(t=>{if(s.devs.indexOf(t)<0)s.devs.push(t);});
 if(s.devs.indexOf('pad*')<0)s.devs.push('pad*');
}
function rosTeamCount(t){let n=0;for(let i=0;i<S.roster.length;i++)if(S.roster[i].team===t)n++;return n;}
function rosNextTeam(){return rosTeamCount(0)<=rosTeamCount(1)&&rosTeamCount(0)<CONFIG.seats.perTeam?0:1;}
function rosCanJoin(t){return S.roster.length<CONFIG.seats.max&&rosTeamCount(t)<CONFIG.seats.perTeam;}

// ---- rods ----
// a pick clashes when a teammate's pick overlaps it; it is open when it doesn't and every teammate still gets a rod
function rosPickClash(s,k){
 const R=seatSetRoles(k);
 return!!R&&S.roster.some(o=>o!==s&&o.team===s.team&&o.lockRole&&seatSetRoles(o.lockRole).some(x=>R.indexOf(x)>=0));
}
function rosPickOK(s,k){
 if(!k)return true;
 if(rosPickClash(s,k))return false;
 const was=s.lockRole;s.lockRole=k;
 const sp=seatRoleSplit(S.roster),ok=S.roster.every((o,i)=>o.team!==s.team||sp[i].length);
 s.lockRole=was;return ok;
}
// after a join or a side swap: a clashing pick goes back to AUTO (the later one), then the newest pair pick gives way until every seat has a rod
function rosFit(){
 S.roster.forEach((s,i)=>{if(s.lockRole&&S.roster.slice(0,i).some(o=>o.team===s.team&&o.lockRole&&seatSetRoles(o.lockRole).some(x=>seatSetRoles(s.lockRole).indexOf(x)>=0)))s.lockRole=null;});
 for(let g=0;g<8;g++){
  const sp=seatRoleSplit(S.roster),bad=S.roster.findIndex((s,i)=>!sp[i].length);
  if(bad<0)return;
  const t=S.roster[bad].team;let v=null;
  for(let i=S.roster.length-1;i>=0&&!v;i--){const o=S.roster[i];if(o.team===t&&o.lockRole&&seatSetRoles(o.lockRole).length>1)v=o;}
  if(!v)return;
  v.lockRole=null;
 }
}
function rosSetRole(s,k){
 k=k||null;
 if(s.lockRole===k||!rosPickOK(s,k))return;
 s.lockRole=k;rosRender();Au.ui();
}

// ---- join / leave ----
function rosJoin(team,dev){
 if(!rosCanJoin(team)||!dev)return null;
 S.roster.forEach(s=>{const i=s.devs.indexOf(dev);if(i>=0)s.devs.splice(i,1);});  // one device, one seat
 const s={team:team,devs:[dev],lockRole:null};
 S.roster.push(s);
 // a seat stripped of its last real device is gone; rosTakeableDevs already refuses that, so this is a backstop
 S.roster=S.roster.filter(x=>x.devs.filter(d=>d!=='pad*').length);
 rosAbsorb();rosFit();rosRender();Au.init();Au.ui();
 return s;
}
function rosLeave(s){
 const i=S.roster.indexOf(s);if(i<0)return;
 S.roster.splice(i,1);
 rosAbsorb();rosRender();Au.ui();             // 2→1 hands every device back to the survivor
}
// swapping sides isn't joining (only the per-team cap applies)
function rosSetTeam(s,t){
 if(s.team===t||rosTeamCount(t)>=CONFIG.seats.perTeam)return;
 s.team=t;
 rosFit();rosRender();Au.ui();
}

// ---- render ----
const ROS_PICKS=[['BACK','BACK 2','Keeper and defence'],['FRONT','FRONT 2','Midfield and attack']];
const ROS_ROLE_NAME={GK:'Keeper',DEF:'Defence',MID:'Midfield',ATT:'Attack'};
function rosSig(){
 return S.roster.map(s=>s.team+'/'+s.devs.join('+')+'/'+(s.lockRole||'*')).join('|')
  +'#'+rosFreeDevs().join(',')+'#'+rosTakeableDevs().join(',')
  +'#'+cfg.redName+'#'+cfg.blueName+'#'+cfg.diffRed+'#'+cfg.diffBlue
  +'#'+cfg.redColor+'#'+cfg.blueColor+'#'+(typeof NAV!=='undefined'?NAV.fam:'');
}
function rosEl(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;}
// the rod picker: AUTO, the two pairs over the four rods; a rod lit in the seat's colour is one it will hold, a teammate's carries their colour underneath
function rosPicker(s,sp,tint){
 const g=rosEl('div','rosPick'),mine=sp[S.roster.indexOf(s)];
 const opt=(k,lab,cls,tip)=>{
  const b=rosEl('button','rodOpt '+cls,lab),ok=rosPickOK(s,k);
  b.style.setProperty('--tc',tint);b.title=tip;
  if((s.lockRole||null)===(k||null))b.classList.add('on');
  if(!ok)b.classList.add('taken');
  b.onclick=()=>rosSetRole(s,k);
  g.appendChild(b);return b;
 };
 opt(null,'AUTO','rosAuto','Share the rods with your teammates');
 ROS_PICKS.forEach(([k,lab,tip])=>opt(k,lab,'rosPair',tip));
 SEAT_ROLES.forEach(role=>{
  const b=opt(role,role,'rosRod',ROS_ROLE_NAME[role]+' only');
  if(mine.indexOf(role)>=0){b.classList.add('mine');return;}
  const hi=sp.findIndex((h,i)=>S.roster[i].team===s.team&&h.indexOf(role)>=0);
  if(hi<0)return;
  const o=S.roster[hi];
  b.classList.add('mate');b.style.setProperty('--mc',seatTintHex(o.team,S.roster.filter(q=>q.team===o.team).indexOf(o)));
  b.title=ROS_ROLE_NAME[role]+' · P'+(hi+1);
 });
 return g;
}
function rosRender(){
 if(!$('rosSeats0'))return;
 const sp=seatRoleSplit(S.roster);
 for(let t=0;t<2;t++){
  const host=$('rosSeats'+t),col=t===0?cfg.redColor:cfg.blueColor;
  host.innerHTML='';host.classList.toggle('dense',rosTeamCount(t)>2);
  // cards carry the seat colour (seats.js), not the kit colour; `k` is the seat's index within the team
  let k=0;
  S.roster.forEach(s=>{
   if(s.team!==t)return;
   const sc=seatTintHex(t,k++);
   const d=rosEl('div','rosSeat');d.style.setProperty('--tc',sc);
   const top=rosEl('div','rosSeatTop');
   const dv=rosEl('span','rosDevs',rosDevLabel(s));dv.title=dv.textContent;
   const sw=rosEl('button','rosMini','⇄');sw.title=t===0?'Move to '+cfg.blueName:'Move to '+cfg.redName;
   sw.onclick=()=>rosSetTeam(s,1-s.team);
   const x=rosEl('button','rosMini','✕');x.title='Leave';
   x.onclick=()=>rosLeave(s);
   top.append(rosEl('span','rosP','P'+(S.roster.indexOf(s)+1)),dv,sw,x);
   d.append(top,rosPicker(s,sp,sc));host.appendChild(d);
  });
  // rods no player on this side holds
  const n=rosTeamCount(t);
  if(n){
   const held=new Set();S.roster.forEach((s,i)=>{if(s.team===t)sp[i].forEach(r=>held.add(r));});
   const ai=SEAT_ROLES.filter(r=>!held.has(r));
   if(ai.length)host.appendChild(rosEl('div','rosAi','AI plays '+ai.join(' · ')));
  }
  // join slot: every device you could join with; free ones first, then ones you'd take off another player (dimmed, named)
  const free=rosFreeDevs(),take=rosTakeableDevs();
  if(rosCanJoin(t)&&(free.length||take.length)){
   const j=rosEl('div','rosAdd');
   j.appendChild(rosEl('span','rosAddLab','+ Add a player'));
   const row=rosEl('div','rosAddDevs');
   const chip=(tok,steal)=>{
    const b=rosEl('button','rosDevBtn'+(steal?' take':''),rosDevName(tok));
    b.style.setProperty('--tc',col);
    b.title=steal?'Take from P'+(S.roster.indexOf(rosDevOwner(tok))+1):'Join with '+rosDevName(tok);
    b.onclick=()=>rosJoin(t,tok);
    row.appendChild(b);
   };
   free.forEach(tok=>chip(tok,false));
   take.forEach(tok=>chip(tok,true));
   j.appendChild(row);host.appendChild(j);
  }
  $('rosTag'+t).textContent=n?(n+(n>1?' PLAYERS':' PLAYER')):('AI · '+String(t===0?cfg.diffRed:cfg.diffBlue).toUpperCase());
  $('rosTag'+t).classList.toggle('ai',!n);
  const nm=$('rosName'+t);nm.textContent=t===0?cfg.redName:cfg.blueName;nm.style.color=col;
 }
 const h=document.querySelector('#menu .rosHint');
 if(h)h.innerHTML='Couch co-op: press '+(typeof padKeyHTML==='function'?padKeyHTML('A'):'<b>A</b>')+' on a controller'
  +(rosDevOwner('kbd')?'':' or <b>SPACE</b>')+' to join';
 $('btnStart').textContent=S.roster.length?'START MATCH':'WATCH AI MATCH';
 ROS.lastSig=rosSig();
}

// ---- live polling (only while the Kick Off screen is up) ----
// press-to-join needs raw device state (`keys`, input.js, is filled before its phase guards); pads are polled in rosPad
function rosTick(){
 // the screen being visible is the condition, not the router's current screen (startMatchNow calls hideScreens() without navigating)
 if(screenId()!=='menu'||$('menu').classList.contains('hidden')){ROS.raf=0;return;}
 const kb=!!(keys.Space||keys.Enter);
 if(kb&&!ROS.kbdHeld&&!rosDevOwner('kbd'))rosJoin(rosNextTeam(),'kbd');
 ROS.kbdHeld=kb;
 if(typeof NAV!=='undefined'&&NAV.kind==='pad'&&NAV.lastPad!=null)ROS.used[NAV.lastPad]=true;   // a pad steering the menu is the menu's, not a joiner
 rosAbsorb();
 const sg=rosSig();if(sg!==ROS.lastSig)rosRender(); // picks up pad hotplug, renames, difficulty changes
 ROS.raf=requestAnimationFrame(rosTick);
}
// pad join/leave: js/padnav.js owns menu pad polling and offers each A/B press here first (true = used); a button still down from the opening press isn't new
// a lone player holds every pad, so A on a pad that hasn't driven this menu (ROS.home / ROS.used) is a new player joining
function rosPad(i,b){
 const own=rosDevOwner('pad'+i),lone=own&&S.roster.length===1&&own.devs.filter(d=>d!=='pad*').length>1;
 const fresh=lone&&i!==ROS.home&&!ROS.used[i];
 ROS.used[i]=true;
 if(b===0)return(!own||fresh)&&!!rosJoin(rosNextTeam(),'pad'+i);   // A joins the emptier side
 // B leaves only if this pad is the seat's only real device; a solo player's B is Back (they leave with the ✕ button)
 if(b===1&&own&&own.devs.filter(d=>d!=='pad*').length===1){rosLeave(own);return true;}
 return false;
}
function rosterOpen(){
 // first visit this session: seed a red seat so a solo player can just hit START; once only (ROS.seeded), or leaving every seat for an AI-vs-AI match would be undone
 if(!ROS.seeded){ROS.seeded=true;if(!S.roster.length)S.roster.push({team:0,devs:['kbd'],lockRole:null});}
 ROS.home=typeof NAV!=='undefined'&&NAV.kind==='pad'&&NAV.lastPad!=null?NAV.lastPad:-1;ROS.used={};
 rosAbsorb();
 // prime the key edge from what's held now so a key still down from the opening press can't insta-join
 ROS.kbdHeld=!!(keys.Space||keys.Enter);
 rosRender();
 if(!ROS.raf)ROS.raf=requestAnimationFrame(rosTick);
}
function rosterClose(){if(ROS.raf){cancelAnimationFrame(ROS.raf);ROS.raf=0;}}
SCREENS.menu.onShow=rosterOpen;
SCREENS.menu.onHide=rosterClose;
SCREENS.menu.onPad=rosPad;
// the first match with a human at the table is offered the tutorial first (js/tutorial.js, once ever)
(function(){const b=$('btnStart');if(b)b.onclick=()=>{
 if(S.roster.length&&typeof tutOffer==='function'&&tutOffer(()=>startMatch('roster'),'Play match'))return;
 startMatch('roster');};})();
