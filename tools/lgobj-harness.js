// matchday objectives harness (js/lgobj.js, CONFIG.league.objectives). node tools/lgobj-harness.js
// boots the real lgobj.js on live CONFIG with a stub league; every mutation must break an assertion
'use strict';
const fs=require('fs'),vm=require('vm');
const NL=String.fromCharCode(10);
const rd=f=>fs.readFileSync(f,'utf8').split(String.fromCharCode(13)+NL).join(NL);
const OB=rd('js/lgobj.js');
const stubs=[
 "var S={lg:null,score:[0,0],stats:null};var LG=null;var TOASTS=[];",
 "function toast(m,s){TOASTS.push(s);} function saveLG(){LG.savedN=(LG.savedN||0)+1;} function playerDiv(){return LG.div;}",
 "function msScorer(b,team){const s=b.mss;const own=!!(b.msc&&b.msc.sw&&b.msc.team===1-team);return{rod:s?s.rod:null,role:s?s.role:'',own};}"
].join(NL);

function boot(mut){
 let src=OB;
 if(mut){const b=src;src=src.split(mut.from).join(mut.to);if(src===b)throw new Error('mutation is a no-op (anchor drifted): '+mut.from);}
 const ctx={console,Math,JSON,Object,Array,String,localStorage:{getItem:()=>null,setItem:()=>{}}};ctx.globalThis=ctx;
 vm.runInNewContext([rd('js/core.js'),rd('js/config.js'),stubs,src,
  ';globalThis.X={get S(){return S;},set LG(v){LG=v;},get LG(){return LG;},TOASTS,MOM,F,LOB,obIds,obStart,obGoal,obTick,obEnd,obSeasonParts,obListHTML,obWinHTML,obN};'].join(NL),ctx);
 return ctx.X;
}
function league(X,ids,div){X.LG={season:3,round:4,div:div||0,playerId:0,teams:[{up:0}],obj:{k:'3:4',ids:ids}};}
function cupMatch(X,ids,div){league(X,[],div);X.LG.cup={season:3,round:1};X.LG.obj={k:'cup:3:1',ids};X.S.score=[0,0];X.S.stats={passes:[0,0],onTarget:[0,0],saves:[0,0]};X.S.lg={cup:true};X.obStart();X.TOASTS.length=0;}
function match(X,ids,div){league(X,ids,div);X.S.score=[0,0];X.S.stats={passes:[0,0],onTarget:[0,0],saves:[0,0]};X.S.lg={};X.obStart();X.TOASTS.length=0;}
// a goal: who struck (sh), who touched last (tc), the rod credited
function goal(X,team,o){
 o=o||{};const rod={team:o.rodTeam!=null?o.rodTeam:team},sh=o.sh===null?null:Object.assign({team,snake:false,pin:false,x:o.x!=null?o.x:40,z:0,t:1},o.sh||{});
 const b={v:{length:()=>o.sp||40},curl:o.curl||0,shot:sh,tc:o.tc||sh,mss:{rod,role:o.role||'ATT'},msc:o.msc||{sw:true,team}};
 X.S.score[team]++;X.obGoal(team,b);
}
function suite(X){
 const R=[],ok=(n,c,i)=>R.push({name:n,ok:!!c,info:i}),L=X.LOB;
 ok('objectives config exists and is on',L&&L.on&&L.per>=1&&Object.keys(L.list).length>=L.per);
 for(const id in L.list){const e=L.list[id];ok('entry '+id+' has a label, parts and a group',e.label&&e.parts>0&&e.grp,JSON.stringify(e));
  if(e.label.includes('#'))ok('entry '+id+' with # has n for every tier',Array.isArray(e.n)&&e.n.length===3&&e.n.every(v=>v>0));}
 // the draw
 {let dup=0,cnt=0,grp=0;
  for(let i=0;i<200;i++){X.LG={season:1,round:i,div:0,playerId:0,teams:[{up:0}]};const ids=X.obIds();
   if(ids.length!==L.per)cnt++;if(new Set(ids).size!==ids.length)dup++;if(new Set(ids.map(id=>L.list[id].grp)).size!==ids.length)grp++;}
  ok('every draw holds `per` objectives',cnt===0,cnt);
  ok('no objective twice, no two from one group',dup===0&&grp===0,dup+'/'+grp);}
 {X.LG={season:1,round:0,div:0,playerId:0,teams:[{up:0}]};const a=X.obIds().slice(),n=X.LG.savedN;const b=X.obIds();
  ok('the draw is kept on the save for the fixture (same ids, no new save)',JSON.stringify(a)===JSON.stringify(b)&&X.LG.savedN===n);
  X.LG.round=1;const c=X.obIds();ok('a new round draws again',X.LG.obj.k==='1:1'&&c.length===L.per);}
 {const on=X.MOM.on;X.MOM.on=false;let bad=0;
  for(let i=0;i<100;i++){X.LG={season:1,round:i,div:0,playerId:0,teams:[{up:0}]};if(X.obIds().some(id=>L.list[id].mom))bad++;}
  X.MOM.on=on;ok('moments off: nothing that needs them is drawn',bad===0,bad);}
 // goals
 {match(X,['snake','first']);goal(X,0,{sh:{snake:true}});
  ok('a clean snake goal completes the snake, and scoring first completes first',X.S.lg.ob.done.snake&&X.S.lg.ob.done.first&&X.TOASTS.length===2);
  ok('one part reads singular in the toast',L.list.first.parts!==1||X.TOASTS.some(t=>/Score first · \+1 part$/.test(t)),X.TOASTS.join('|'));}
 {match(X,['snake']);goal(X,0,{sh:{snake:true,t:1},tc:{team:1,t:2}});
  ok('a snake touched after the strike does not count',!X.S.lg.ob.done.snake);}
 {match(X,['pinShot']);goal(X,0,{sh:{pin:true}});ok('a pin shot goal counts',X.S.lg.ob.done.pinShot);}
 {match(X,['snake','midGoal']);goal(X,1,{sh:{snake:true},role:'MID'});
  ok('the opponent\'s goals complete nothing of ours',!X.S.lg.ob.done.snake&&!X.S.lg.ob.done.midGoal);}
 {match(X,['midGoal']);goal(X,0,{role:'MID',msc:{sw:true,team:1},rodTeam:1});
  ok('an own goal by their MID is not our midfield goal',!X.S.lg.ob.done.midGoal);}
 {match(X,['midGoal','defGoal']);goal(X,0,{role:'MID'});
  ok('a MID goal completes midGoal, not defGoal',X.S.lg.ob.done.midGoal&&!X.S.lg.ob.done.defGoal);
  goal(X,0,{role:'MID'});ok('...a second MID goal does not toast again',X.TOASTS.length===1);}
 {match(X,['midGoal']);goal(X,1,{role:'MID',rodTeam:0,msc:{sw:false,team:0}});
  ok('our MID\'s strike deflected into our own goal is not a goal of ours',!X.S.lg.ob.done.midGoal);}
 {match(X,['screamer','curler']);goal(X,0,{sp:X.MOM.goal.spFast+1,curl:(X.MOM.goal.curlDeg-1)/57.2958});
  ok('a screamer that barely curled: screamer only',X.S.lg.ob.done.screamer&&!X.S.lg.ob.done.curler);}
 {match(X,['longRange']);goal(X,0,{x:X.F.L/2-X.MOM.goal.longDist+1});ok('a short goal is not from distance',!X.S.lg.ob.done.longRange);
  goal(X,0,{x:X.F.L/2-X.MOM.goal.longDist-1});ok('...a long one is',X.S.lg.ob.done.longRange);}
 {match(X,['first']);goal(X,1);goal(X,0);ok('conceding first loses "score first"',!X.S.lg.ob.done.first);}
 // the running counts
 {match(X,['passes'],1);const n=X.obN('passes');X.S.stats.passes[0]=n-1;X.obTick();const a=!X.S.lg.ob.done.passes;X.S.stats.passes[0]=n;X.obTick();
  ok('passes: done at n for the tier, not before, toasted once',a&&X.S.lg.ob.done.passes&&X.TOASTS.length===1&&n===L.list.passes.n[1]);
  X.obTick();ok('...and toasted once only',X.TOASTS.length===1);}
 {match(X,['saves']);X.S.stats.saves[1]=9;X.obTick();ok('the other keeper\'s saves are not ours',!X.S.lg.ob.done.saves);}
 // full time
 {match(X,['comeback','winBy'],0);goal(X,1);goal(X,0);goal(X,0);goal(X,0);goal(X,0);
  const res=X.obEnd(),win=X.obN('winBy');
  ok('trailing then winning completes the comeback',res.find(r=>r.id==='comeback').done);
  ok('winBy reads the final margin',res.find(r=>r.id==='winBy').done===(3>=win));
  ok('the parts are paid to the player and banked for the season',X.LG.teams[0].up===L.list.comeback.parts+(3>=win?L.list.winBy.parts:0)&&X.obSeasonParts()===X.LG.teams[0].up);
  ok('the match gate is cleared and the result kept for the board',X.S.lg.ob===null&&X.S.lg.obRes===res);}
 {match(X,['comeback','winBy'],2);goal(X,1);goal(X,0);goal(X,1);const res=X.obEnd();
  ok('a loss completes neither result objective and pays nothing',!res.some(r=>r.done)&&X.LG.teams[0].up===0);}
 {match(X,['first','passes']);goal(X,0);X.S.lg.ob=null;ok('a forfeit (gate cleared) pays nothing',X.obEnd()===null&&X.LG.teams[0].up===0);}
 // the cup
 {league(X,['first']);ok('no cup on the save: the cup draws nothing',X.obIds(true).length===0);
  X.LG.cup={season:3,round:1};const c=X.obIds(true);ok('a cup tie draws under its own key',c.length===L.per&&X.LG.obj.k==='cup:3:1');}
 {cupMatch(X,['passes','winBy'],0);const n=X.obN('passes',true);
  ok('a cup tie reads the cup tier\'s n, not the player\'s division',X.S.lg.ob.cup&&n===L.list.passes.n[L.cupTier]&&n!==L.list.passes.n[0]);
  X.S.stats.passes[0]=n;X.obTick();goal(X,0);goal(X,0);goal(X,0);goal(X,0);goal(X,0);const res=X.obEnd(),paid=L.list.passes.parts+L.list.winBy.parts;
  ok('a cup tie pays the parts',res.every(r=>r.done)&&X.LG.teams[0].up===paid,X.LG.teams[0].up);
  ok('...but not into the league season\'s bank',X.obSeasonParts()===0);}
 {league(X,[],0);X.LG.cup={season:3,round:1};X.LG.obj={k:'cup:3:1',ids:['onTarget']};const h=X.obListHTML(false,true);
  ok('the cup list shows the cup tier\'s n',h.includes('Put '+L.list.onTarget.n[L.cupTier]+' shots'));}
 {league(X,['first']);X.LG.obSea={s:2,parts:9};ok('last season\'s objective parts are not this season\'s',X.obSeasonParts()===0);}
 // markup
 {league(X,['first','passes'],0);const h=X.obListHTML(false),w=X.obListHTML(true);
  ok('the list shows labels with n filled in and parts',h.includes('Score first')&&h.includes('Complete '+L.list.passes.n[0]+' passes')&&h.includes('+'+L.list.first.parts));
  ok('spectating dims the list and says why',w.includes(' off')&&w.includes('spectating'));
  const b=X.obWinHTML([{label:'Score first',parts:1,done:true},{label:'Win from behind',parts:3,done:false}]);
  ok('the full-time lines say what paid and what was missed',b.includes('Score first · +1')&&b.includes('Missed · Win from behind'));}
 return R;
}
// the one-line hooks
const src=[
 ['goalLand hands the scored ball over after the score moves','S.score[team]+=val;S.kickTeam=1-team;   // the team that conceded kicks off'+NL+' if(S.lg&&S.lg.ob)obGoal(team,b);','js/flow.js'],
 ['msTick runs the counts','if(S.lg&&S.lg.ob)obTick();','js/matchstats.js'],
 ['a played (not spectated) league match starts them',"if(sel!=='watch'&&typeof obStart==='function')obStart();",'js/league.js'],
 ['lgRecord pays',"if(typeof obEnd==='function')obEnd();   // pays before the round moves on (js/lgobj.js)"+NL+" const prevRanks",'js/league.js'],
 ['cupRecord pays',"tie=S.lg.res,pid=LG.playerId;"+NL+"  if(typeof obEnd==='function')obEnd();",'js/league.js'],
 ['a played (not spectated) cup tie starts them',"const sel=$('cupControl').value;"+NL+"  if(sel!=='watch'&&typeof obStart==='function')obStart();",'js/league.js'],
 ['the cup lobby and tape show them',"cupObjRender('cupObj');",'js/league.js'],
 ['the cup tape shows them',"cupObjRender('lgTapeObj');",'js/league.js'],
 ['the cup lobby has the slot','id="cupObj"','index.html'],
 ['a cup forfeit clears the gate before recording','S.lg.ob=null;cupRecord(1);','js/ui.js'],
 ['the season total includes them','+promoteBonus+champBonus+ob,','js/league.js'],
 ['a forfeit clears the gate before recording','S.lg.ob=null;lgRecord(1);','js/ui.js'],
 ['the full-time strip lists them',"obWinHTML(S.lg.obRes)",'js/flow.js'],
 ['moments mark a pin shot','pin:sw&&r.kickStyle===\'pinShot\'','js/moments.js'],
 ['index.html loads it after league.js',"'js/league.js','js/lgobj.js',",'index.html']
];
let bad=0;
for(const t of suite(boot())){if(!t.ok)bad++;console.log((t.ok?'  ok   ':'  FAIL ')+t.name+(t.info!=null&&!t.ok?'   ['+t.info+']':''));}
for(const [n,s,f] of src){const ok=rd(f).includes(s);if(!ok)bad++;console.log((ok?'  ok   ':'  FAIL ')+n);}
const MUT=[
 {n:'groups ignored',from:'if(g&&grp[g])continue;',to:''},
 {n:'the draw is not kept',from:'if(LG.obj&&LG.obj.k===k)return LG.obj.ids;',to:''},
 {n:'moments-only objectives drawn with moments off',from:"!LOB.list[id].mom||MOM.on",to:'true'},
 {n:'a touched snake counts',from:'&&!(tc&&tc.t>sh.t)',to:''},
 {n:'the opponent\'s goals count',from:'if(team!==0)return;',to:''},
 {n:'no comeback tracking',from:'if(S.score[1]>S.score[0])o.trail=true;',to:''},
 {n:'first goal by anyone',from:'first:()=>o.first===0',to:'first:()=>o.first>=0'},
 {n:'counts off by one',from:'v>=obN(id,o.cup)',to:'v>obN(id,o.cup)'},
 {n:'counts read both teams',from:"st.saves[0]",to:"st.saves[1]"},
 {n:'repeat toasts',from:'if(o.done[id])return;o.done[id]=true;',to:'o.done[id]=true;'},
 {n:'winBy paid on a loss',from:'if(S.score[0]>S.score[1]){',to:'if(true){'},
 {n:'nothing paid',from:'LG.teams[LG.playerId].up+=paid;',to:''},
 {n:'the gate survives full time',from:'S.lg.obRes=res;S.lg.ob=null;',to:'S.lg.obRes=res;'},
 {n:'season bank not keyed to the season',from:'LG.obSea&&LG.obSea.s===LG.season',to:'LG.obSea'},
 {n:'n ignores the tier',from:'n[clamp(cup?LOB.cupTier:playerDiv(),0,n.length-1)]',to:'n[0]'},
 {n:'the cup reads the player\'s division',from:'cup?LOB.cupTier:playerDiv()',to:'playerDiv()'},
 {n:'the cup shares the league key',from:"cup?'cup:'+LG.cup.season+':'+LG.cup.round:",to:''},
 {n:'a tie plays as a league match',from:'const cup=!!S.lg.cup;',to:'const cup=false;'},
 {n:'cup parts banked to the season',from:'if(!o.cup){',to:'if(true){'},
 {n:'always plural',from:"n===1?' part':' parts'",to:"' parts'"}
];
let missed=0;
for(const m of MUT){let c=false,d='';try{c=suite(boot(m)).some(t=>!t.ok);}catch(e){c=true;d=' (threw)';}if(!c)missed++;console.log('  '+(c?'caught ':'MISSED ')+m.n+d);}
console.log('  failed: '+bad+'   mutations caught: '+(MUT.length-missed)+'/'+MUT.length);
process.exitCode=bad||missed?1:0;
