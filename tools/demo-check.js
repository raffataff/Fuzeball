'use strict';
// demo-check.js: runs in a built demo: the cut CONFIG, the locked cards, every kept skin and player loaded, an AI match played; missing files show as [404] on stderr
//      node tools/build-demo.js --no-zip
//      node tools/page-run.js --root=tools/build/demo/web --log tools/demo-check.js "demoCheck()"
globalThis.demoCheck=async function(o){
 o=o||{};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const cbWait=(fn,ms)=>new Promise(r=>{let d=false;const go=()=>{if(!d){d=true;r();}};try{fn(go);}catch(e){console.error('demoCheck',e);go();}setTimeout(go,ms||20000);});
 const R={errors:[]};
 addEventListener('error',e=>R.errors.push(String(e.message||e)));
 R.cut={tables:Object.keys(CONFIG.tables),skins:Object.keys(CONFIG.tables.classic.skins),rooms:Object.keys(CONFIG.rooms),pitches:Object.keys(CONFIG.pitches),
  players:CONFIG.playerModel.models.map(m=>m.id),trials:CONFIG.trials.list.map(t=>t.id).length,full:DEMO.full};
 R.cfg={table:cfg.table,room:cfg.room,pitch:cfg.pitch,red:cfg.modelRed,blue:cfg.modelBlue};
 R.storage=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i));
 R.dev={roomedit:typeof reditToggle,figedit:typeof figEd,assists:typeof aslToggle};
 // --- the locked cards ---
 showScreen('home');
 const lg=$('btnLeague');R.leagueLocked=lg.classList.contains('demoLock');lg.click();R.leagueOpens=screenId();
 R.why=$('demoFullWhy').textContent;$('demoFullBack').click();R.backTo=screenId();
 $('btnDaily').click();R.dailyOpens=screenId();showScreen('home');
 // --- every skin, every player ---
 cfg.replay=false;cfg.tutSeen=true;cfg.fpsCap=0;
 const P=CONFIG.playerModel.models.map(m=>m.id);
 for(const sk of R.cut.skins){
  cfg.table='classic';cfg.skins.classic=sk;cfg.pitch=CONFIG.tables.classic.skins[sk].pitch||cfg.pitch;
  await cbWait(ensureMatchAssets);
  if(typeof drawField==='function')await cbWait(drawField);
  console.log('[run] skin '+sk+' loaded');
 }
 for(let i=0;i<P.length;i+=2){
  cfg.modelRed=P[i];cfg.modelBlue=P[i+1]||P[0];
  await cbWait(ensureMatchAssets);rebuildRodMen();applyColors();
  if(typeof ensureExplosionModel==='function')await Promise.all([0,1].map(t=>cbWait(d=>ensureExplosionModel(activeModel(t).id,d))));
  console.log('[run] players '+cfg.modelRed+' '+cfg.modelBlue);
 }
 // --- a match, stepped by hand ---
 startMatchNow('ai');
 let t=performance.now();
 for(let i=0;i<(o.steps||2400);i++){t+=1000/60;loop(t);if(i%300===0)await wait(0);}
 R.match={phase:S.phase,time:+S.time.toFixed(1),score:S.score&&S.score.slice?S.score.slice():S.score};
 // --- screens the demo keeps ---
 for(const id of ['menu','training','trials','customize','options'])R['show_'+id]=showScreen(id);
 R.trialRows=document.querySelectorAll('[data-trial]').length;
 showScreen('home');
 return R;
};
