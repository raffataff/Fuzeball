'use strict';
/* ================= matchday objectives ================= */
// optional goals per league fixture and cup tie, paid in upgrade parts (CONFIG.league.objectives); gate S.lg.ob, set only for a played (not spectated) match
const LOB=CONFIG.league.objectives;

// --- the draw: kept on the save per fixture so the lobby, tape and match agree ---
function obKey(cup){return cup?'cup:'+LG.cup.season+':'+LG.cup.round:LG.season+':'+LG.round;}
function obIds(cup){
 if(!LOB||!LOB.on||!LG||(cup&&!LG.cup))return [];
 const k=obKey(cup);
 if(LG.obj&&LG.obj.k===k)return LG.obj.ids;
 const pool=Object.keys(LOB.list).filter(id=>!LOB.list[id].mom||MOM.on),ids=[],grp={};
 for(let i=pool.length;i>1;i--){const j=Math.floor(Math.random()*i),t=pool[i-1];pool[i-1]=pool[j];pool[j]=t;}
 for(const id of pool){if(ids.length>=LOB.per)break;const g=LOB.list[id].grp;if(g&&grp[g])continue;grp[g]=1;ids.push(id);}
 LG.obj={k,ids};saveLG();
 return ids;
}
function obN(id,cup){const n=LOB.list[id].n;return n?n[clamp(cup?LOB.cupTier:playerDiv(),0,n.length-1)]:0;}
function obLabel(id,cup){return LOB.list[id].label.replace('#',obN(id,cup));}
function obParts(n){return n+(n===1?' part':' parts');}

// --- the match ---
function obStart(){const cup=!!S.lg.cup;S.lg.ob={ids:obIds(cup).slice(),done:{},first:-1,trail:false,cup};}
function obMark(id){
 const o=S.lg.ob;if(o.done[id])return;o.done[id]=true;
 toast('Objective complete',obLabel(id,o.cup)+' · +'+obParts(LOB.list[id].parts),2.2);
}
// the scored ball, after S.score moved and before removeBall; the player is team 0
function obGoal(team,b){
 const o=S.lg.ob;
 if(o.first<0)o.first=team;
 if(S.score[1]>S.score[0])o.trail=true;
 if(team!==0)return;
 const g=msScorer(b,team);if(!g.rod||g.rod.team!==0)return;   // an own goal credits the other side's rod
 const G=MOM.goal,tc=b.tc,sh=b.shot,clean=sh&&sh.team===0&&!(tc&&tc.t>sh.t);
 const test={
  snake:()=>clean&&sh.snake,
  pinShot:()=>clean&&sh.pin,
  curler:()=>Math.abs(b.curl||0)*57.2958>G.curlDeg,
  screamer:()=>b.v.length()>G.spFast,
  longRange:()=>{const s=sh||tc;return !!s&&Math.hypot(F.L/2-s.x,s.z)>G.longDist;},
  midGoal:()=>g.role==='MID',
  defGoal:()=>g.role==='DEF',
  first:()=>o.first===0
 };
 for(const id of o.ids)if(test[id]&&test[id]())obMark(id);
}
// per sim step from msTick: the running counts
function obTick(){
 const o=S.lg.ob,st=S.stats;if(!st)return;
 for(const id of o.ids){
  if(o.done[id])continue;
  const v=id==='passes'?st.passes[0]:id==='onTarget'?st.onTarget[0]:id==='saves'?st.saves[0]:-1;
  if(v>=0&&v>=obN(id,o.cup))obMark(id);
 }
}
// full time, from lgRecord / cupRecord: settle the result-based ones and pay; a forfeit (ob cleared) pays nothing
function obEnd(){
 const o=S.lg&&S.lg.ob;if(!o)return null;
 if(S.score[0]>S.score[1]){
  if(o.ids.includes('comeback')&&o.trail)o.done.comeback=true;
  if(o.ids.includes('winBy')&&S.score[0]-S.score[1]>=obN('winBy',o.cup))o.done.winBy=true;
 }
 obTick();
 const res=o.ids.map(id=>({id,label:obLabel(id,o.cup),parts:LOB.list[id].parts,done:!!o.done[id]}));
 const paid=res.reduce((a,r)=>a+(r.done?r.parts:0),0);
 LG.teams[LG.playerId].up+=paid;
 if(!o.cup){
  if(!LG.obSea||LG.obSea.s!==LG.season)LG.obSea={s:LG.season,parts:0};
  LG.obSea.parts+=paid;
 }
 S.lg.obRes=res;S.lg.ob=null;
 return res;
}
// parts this season's league objectives paid (lgSeasonEarn); cup ties are paid after the summary
function obSeasonParts(){return (LG&&LG.obSea&&LG.obSea.s===LG.season)?LG.obSea.parts:0;}

// --- markup ---
// lobby / tape: the fixture's objectives; off = spectating
function obListHTML(off,cup){
 const ids=obIds(cup);if(!ids.length)return '';
 let h='<div class="lgObjHead">Objectives'+(off?'<em>None while spectating</em>':'')+'</div>';
 for(const id of ids)h+='<div class="lgObjRow'+(off?' off':'')+'"><span>'+obLabel(id,cup)+'</span><b>+'+LOB.list[id].parts+' '+ico('cog','icoInline')+'</b></div>';
 return h;
}
// full-time rewards strip lines
function obWinHTML(res){
 let h='';
 for(const r of res||[])h+='<span class="obRes'+(r.done?' ok':'')+'">'+(r.done?r.label+' · +'+r.parts+' upgrade '+(r.parts===1?'part':'parts'):'Missed · '+r.label)+'</span>';
 return h;
}
