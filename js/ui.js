'use strict';
/* ================= UI wiring ================= */
// fill the Skin dropdown from the current table's skins; the row hides when there's only one
function refreshSkinSelect(){
 const sel=$('setSkin');if(!sel)return;
 const T=CONFIG.tables[cfg.table]||CONFIG.tables.classic;
 const skins=T.skins||{};
 sel.innerHTML='';
 for(const [sid,sdef] of Object.entries(skins)){
  const o=document.createElement('option');o.value=sid;o.textContent=(sdef.name||sid);sel.appendChild(o);
 }
 sel.value=(typeof curSkin==='function')?curSkin(cfg.table):(T.defSkin||Object.keys(skins)[0]||'');
 if(sel.parentElement)sel.parentElement.style.display=Object.keys(skins).length>1?'':'none';
}
function bindUI(){
 // populate the table and location dropdowns from the CONFIG registries (a new entry needs no HTML edit)
 const tableSel=$('setTable');tableSel.innerHTML='';
 for(const [tid,tdef] of Object.entries(CONFIG.tables)){const o=document.createElement('option');o.value=tid;o.textContent=(tdef.name||tid).toUpperCase();tableSel.appendChild(o);}
 const roomSel=$('setRoom');roomSel.innerHTML='';
 for(const [rid,rdef] of Object.entries(CONFIG.rooms)){const o=document.createElement('option');o.value=rid;o.textContent=rdef.name||rid;roomSel.appendChild(o);}
 $('setDiffRed').value=cfg.diffRed;$('setDiffBlue').value=cfg.diffBlue;$('setGoals').value=cfg.goals;$('setGameTime').value=String(cfg.gameTime||0);$('setRoom').value=cfg.room;$('setReflect').checked=cfg.reflections;
 $('setTable').value=cfg.table||'classic';
 refreshSkinSelect();
 $('setSpecial').checked=cfg.special;$('setPower').checked=cfg.power;if($('setFuze'))$('setFuze').checked=cfg.fuze!==false;$('setReplay').checked=cfg.replay;
 $('setAuto').checked=cfg.auto;
 $('nameRed').value=cfg.redName;$('nameBlue').value=cfg.blueName;
 $('nameRed').maxLength=$('nameBlue').maxLength=CONFIG.control.nameMaxLength;
 $('setDiffRed').onchange=e=>{cfg.diffRed=e.target.value;cfg.diff=cfg.diffRed;saveCfg();};
 $('setDiffBlue').onchange=e=>{cfg.diffBlue=e.target.value;saveCfg();};
 $('setGoals').onchange=e=>{cfg.goals=+e.target.value;saveCfg();};
 $('setGameTime').onchange=e=>{cfg.gameTime=+e.target.value;saveCfg();};
 // every venue control hands its work to venueLoad (js/flow.js): staged behind the loading veil and warmed with renderer.compile()
 $('setRoom').onchange=e=>{cfg.room=e.target.value;venueLoad(d=>applyRoom(d),{label:'LOADING ROOM'});saveCfg();};
  // mirror of the Options > Display 'Reflections' box: moving one of a preset's four heavy knobs flips it to 'custom'; reflections re-decides the room's env (a PMREM pass), so it's staged like a room change
  $('setReflect').onchange=e=>{cfg.reflections=e.target.checked;cfg.gfxPreset='custom';
   venueLoad(d=>{applyRoom(d);refreshBallReflect();},{label:'REFLECTIONS'});
   if($('optReflect2'))$('optReflect2').checked=e.target.checked;if($('optPreset'))$('optPreset').value='custom';saveCfg();};
  $('setTable').onchange=e=>{cfg.table=e.target.value;venueLoad(d=>applyTable(d),{label:'LOADING TABLE'});refreshSkinSelect();saveCfg();};
  $('setSkin').onchange=e=>{const s=e.target.value;
   if(typeof selectSkin==='function')venueLoad(d=>selectSkin(cfg.table,s,d),{label:'LOADING SKIN'});};
  // populate pitch select from the CONFIG.pitches registry
  const pitchSel=$('setPitch');
  pitchSel.innerHTML='';
  for(const [pid,pdef] of Object.entries(CONFIG.pitches)){
    const opt=document.createElement('option');opt.value=pid;opt.textContent=pdef.name;pitchSel.appendChild(opt);
  }
  pitchSel.value=cfg.pitch;
  // a pitch is its own GLB (CONFIG.pitches[id].glb): drawField takes an onReady and the veil stays up until it's resident
  pitchSel.onchange=e=>{cfg.pitch=e.target.value;
   venueLoad(d=>{if(typeof drawField==='function')drawField(d);else d();},{label:'LOADING PITCH'});saveCfg();};
 $('setSpecial').onchange=e=>{cfg.special=e.target.checked;saveCfg();};
 $('setPower').onchange=e=>{cfg.power=e.target.checked;saveCfg();};
 if($('setFuze'))$('setFuze').onchange=e=>{cfg.fuze=e.target.checked;saveCfg();};
 $('setReplay').onchange=e=>{cfg.replay=e.target.checked;saveCfg();};
 $('setAuto').onchange=e=>{cfg.auto=e.target.checked;saveCfg();};
 // the roster header picks the name up on its own next tick (rosSig diff)
 $('nameRed').oninput=e=>{cfg.redName=(e.target.value||'RED').toUpperCase();refreshKitUI();saveCfg();};
 $('nameBlue').oninput=e=>{cfg.blueName=(e.target.value||'BLUE').toUpperCase();refreshKitUI();saveCfg();};
 // landing screen (#home) to the rest of the game; LEAGUE/TRAINING bind themselves in their own files; Au.init() rides the first gesture here (WebAudio needs one)
 $('btnKickOff').onclick=()=>{Au.init();Au.ui();showScreen('menu');};
 $('btnHomeOptions').onclick=()=>{Au.init();openOptions('home');};
 $('menuBack').onclick=()=>{showScreen('home');Au.ui('back');};
 $('menuTabBtnTeam').onclick=()=>{menuSetTab('team');Au.ui('tab');};
 $('menuTabBtnRules').onclick=()=>{menuSetTab('rules');Au.ui('tab');};
 menuSetTab('team');
 // the old mode cards are gone: side, rod and who's AI are per-seat now (js/roster.js)
 $('btnResume').onclick=()=>togglePause();
 // a trial restarts through its own reset, not startMatch (it would leave a half-set-up trial); trialReset also re-seeds from S.seed so a retry is comparable
 $('btnRestart').onclick=()=>{
  if(S.trial&&typeof trialRestart==='function'){togglePause();trialRestart();return;}
  startMatch(S.mode,S.rodLockRole);
 };
 $('btnPauseMenu').onclick=()=>{
  if(S.lg){
   if(S.lg.matchStart&&S.time-S.lg.matchStart<CONFIG.league.graceT){gotoMenu();return;}
    // goalTarget(), not CUP.goals/league.goals: the goal target belongs to the league save (LG.goals)
    $('lgForfeit').classList.remove('hidden');$('lgForfeitMsg').innerHTML='Recorded as a 0–'+goalTarget()+' loss';Au.ui();
  }
  else gotoMenu();
 };
  $('btnForfeit').onclick=()=>{
    // #lgForfeit is an overlay, so hideScreens() won't take it down
    $('lgForfeit').classList.add('hidden');
    // gotoMenu tears the match down and restores the kit/table from S.lg.prevKit; cupRecord/lgRecord run first (both read S.lg, which gotoMenu clears)
    const fl=goalTarget();
    if(S.lg&&S.lg.cup){S.score=[0,fl];S.lg.ob=null;cupRecord(1);gotoMenu();openCup();}
    else{S.score=[0,fl];S.lg.ob=null;lgRecord(1);gotoMenu();openLeague();}
  };
 $('btnForfeitCancel').onclick=()=>{$('lgForfeit').classList.add('hidden');togglePause();};
 $('winTabMatch').onclick=()=>{msWinTab('match');Au.ui('tab');};   // post-match sheet tabs (js/matchstats.js)
 $('winTabRods').onclick=()=>{msWinTab('rods');Au.ui('tab');};
 $('btnRematch').onclick=()=>startMatch(S.mode,S.rodLockRole);
 $('btnWinMenu').onclick=()=>gotoMenu();
 refreshKitUI();
 bindOptions();
}
// Kick Off tabs: each owns its own .panelWrap and ⊞ button (the hidden tab's is hidden); layApply re-runs on reveal
function menuSetTab(t){
 const team=t!=='rules';
 $('menuTab_team').classList.toggle('hidden',!team);
 $('menuTab_rules').classList.toggle('hidden',team);
 $('menuTabBtnTeam').classList.toggle('on',team);
 $('menuTabBtnRules').classList.toggle('on',!team);
 $('menuEditLayout').classList.toggle('hidden',!team);
 $('menuRulesEditLayout').classList.toggle('hidden',team);
 if(typeof layApply==='function')layApply(team?'menu':'menuRules');
}
// in-game yes/no in place of confirm() (no pad, blocks the loop); Cancel is the default focus and what B/Esc press
let uiConfirmFn=null;
function uiConfirm(title,msg,ok,fn){
 $('uiConfirmTitle').textContent=title;$('uiConfirmMsg').textContent=msg;$('uiConfirmOk').textContent=ok||'OK';
 uiConfirmFn=fn;$('uiConfirm').classList.remove('hidden');Au.ui('open');
}
function uiConfirmClose(){$('uiConfirm').classList.add('hidden');uiConfirmFn=null;}
$('uiConfirmOk').onclick=()=>{const f=uiConfirmFn;uiConfirmClose();Au.ui();if(f)f();};
$('uiConfirmCancel').onclick=()=>{uiConfirmClose();Au.ui('back');};