'use strict';
// build-demo.js: the web demo (itch.io HTML5) as a folder + zip, content cut by tools/demo/demo.js (DEMO)
//      node tools/build-demo.js            writes tools/build/demo/web/ and tools/build/demo/fuzeball-demo-web.zip
//      node tools/build-demo.js --dry      lists what would be dropped, writes nothing
//      node tools/build-demo.js --no-zip
// what goes: CONFIG entries the demo cuts lose their files (any path only the cut entries name); registry folders (tables, rods, rooms, pitches, renders, music) keep only what the cut CONFIG names
// the dev tools (room editor, figurine sizer, assist ledger) are left out; the C / L / F / F3 keys are stubbed by demo.js
const fs=require('fs'),path=require('path'),vm=require('vm'),cp=require('child_process');
const ROOT=path.resolve(__dirname,'..'),OUTD=path.join(ROOT,'tools/build/demo'),OUT=path.join(OUTD,'web'),ZIP=path.join(OUTD,'fuzeball-demo-web.zip');
const DEMO_SRC=path.join(__dirname,'demo/demo.js');
const arg=process.argv.slice(2),DRY=arg.includes('--dry'),NOZIP=arg.includes('--no-zip');
const DEV_JS=['js/roomedit.js','js/figedit.js','js/assists.js'];
const TOP=['index.html','css','js','vendor','fonts','assets','favicon.ico','favicon.svg','favicon-96x96.png','apple-touch-icon.png','site.webmanifest','web-app-manifest-192x192.png','web-app-manifest-512x512.png'];
// folders whose files must be named by the cut CONFIG to ship
const REG=['assets/tables/','assets/rooms/','assets/pitches/','assets/renders/','assets/audio/music/'];
// files the game no longer loads (kept in assets/ as masters)
const UNUSED=['assets/fuzeball_render_tc_cycles_2K.png'];
const SKIP=/\.(blend\d?|psd|kra|xcf|bak)$/i;
// itch's HTML5 limits: files in the zip, unpacked bytes, one file
const ITCH={files:1000,bytes:500*1024*1024,file:200*1024*1024};

const rd=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
const lines=s=>s.split(/\r?\n/),eolOf=s=>/\r\n/.test(s)?'\r\n':'\n';
// insert `code` before the first line starting with `anchor`; a moved anchor stops the build
function insertBefore(src,anchor,code,what){
 const L=lines(src),i=L.findIndex(l=>l.startsWith(anchor));
 if(i<0)throw new Error('config.js anchor lost ('+what+'): '+anchor);
 L.splice(i,0,code);return L.join(eolOf(src));
}
function patchConfig(src){
 src=insertBefore(src,'// =========== Persisted player settings','demoApply(CONFIG);   // demo build: tools/demo/demo.js','cut');
 return insertBefore(src,'// Migrate the legacy single `diff`','demoCfg(cfg);saveCfg();   // demo build','cfg');
}
function patchIndex(src){
 const stamp=new Date().toISOString().slice(0,16).replace(/[-:T]/g,'');
 let n=0;const rep=(re,to)=>{const s=src.replace(re,to);if(s===src)throw new Error('index.html anchor lost: '+re);src=s;n++;};
 rep(/var BUILD='[^']*';/,"var BUILD='demo"+stamp+"';");
 rep(/'vendor\/three\.bundle\.js',/,"'vendor/three.bundle.js','js/demo.js',");
 for(const f of DEV_JS)rep(new RegExp("'"+f.replace(/[./]/g,'\\$&')+"',?"),'');
 rep(/<title>[^<]*<\/title>/,'<title>Fuzeball Demo</title>');
 return src;
}
// CONFIG as the game builds it: core + config (+ the demo cut) in a sandbox
function loadConfig(cut){
 const c={console:{log(){},warn(){},error(){}},document:{},navigator:{},setTimeout(){},addEventListener(){}};
 c.window=c;c.globalThis=c;vm.createContext(c);
 let s='';
 if(cut)s+=fs.readFileSync(DEMO_SRC,'utf8')+'\n;\n';
 s+=rd('js/core.js')+'\n;\n'+(cut?patchConfig(rd('js/config.js')):rd('js/config.js'))+'\n;\nglobalThis.__C=CONFIG;globalThis.__cfg=cfg;'+(cut?'globalThis.__D=DEMO;':'');
 vm.runInContext(s,c);
 return {C:c.__C,cfg:c.__cfg,D:c.__D};
}
// every asset path a CONFIG names: 'assets/...' strings, folder + file pairs, pitch textures
function refsOf(C){
 const out=new Set(),ext=/\.(glb|gltf|png|jpe?g|webp|ktx2|ogg|wav|mp3|json)$/i;
 const add=p=>out.add(p.replace(/\\/g,'/').replace(/^\.\//,''));
 // a folder holds for everything nested under it (a table's folder for its skins)
 (function walk(o,seen,up){
  if(!o||typeof o!=='object'||seen.has(o))return;seen.add(o);
  const folder=typeof o.folder==='string'?o.folder:up;
  for(const [k,v] of Object.entries(o)){
   if(typeof v==='string'){
    if(v.startsWith('assets/'))add(v);
    else if(k==='tex'&&ext.test(v))add('assets/'+v);
    else if(folder&&ext.test(v))add(folder+v);
    else if(/^(music|sfx|ui|ambience|ir)\//.test(v)&&ext.test(v))add('assets/audio/'+v);
   }else if(typeof v==='object')walk(v,seen,folder);
  }
 })(C,new Set(),null);
 return out;
}
const under=(f,r)=>f===r||(r.endsWith('/')?f.startsWith(r):f.startsWith(r+'/')||f.startsWith(r+'.')||f.startsWith(r+'_'));
function walkFiles(rel,acc){
 const abs=path.join(ROOT,rel),st=fs.statSync(abs);
 if(st.isDirectory()){for(const n of fs.readdirSync(abs))walkFiles(rel?rel+'/'+n:n,acc);}
 else acc.push({f:rel,size:st.size});
 return acc;
}
const MB=b=>(b/1048576).toFixed(1)+' MB';

(function main(){
 const full=loadConfig(false),cut=loadConfig(true),D=cut.D;
 const fullRefs=refsOf(full.C),keepRefs=refsOf(cut.C);
 const dropRefs=[...fullRefs].filter(r=>!keepRefs.has(r));
 // figurine render stems (league.js RENDER_STEM): a cut player's renders and explosion go too
 const stemSrc=rd('js/league.js').match(/const RENDER_STEM=\{([\s\S]*?)\};/);
 const STEM={};if(stemSrc)for(const m of stemSrc[1].matchAll(/(\w+):'(\w+)'/g))STEM[m[1]]=m[2];
 const keptIds=new Set(cut.C.playerModel.models.map(m=>m.id)),keptStems=new Set([...keptIds].map(i=>STEM[i]).filter(Boolean));
 const dropStems=Object.entries(STEM).filter(([id])=>!keptIds.has(id)).map(([,s])=>s);
 const keptPitch=new Set(Object.keys(cut.C.pitches));
 // a folder keeps all it holds only when CONFIG names nothing inside it (a rod set); otherwise it is just the base of the files named (a table's skins, the pitches)
 const keepList=[...keepRefs].filter(r=>!r.endsWith('/')||![...keepRefs].some(o=>o!==r&&o.startsWith(r)));
 const why=new Map();
 function verdict(f){
  if(SKIP.test(f))return 'source file';
  if(DEV_JS.includes(f))return 'dev tool';
  if(UNUSED.includes(f))return 'unused';
  if(f.startsWith('assets/')){
   let m=f.match(/^assets\/pitches\/lines\/(src\/)?(\w+)\.png$/);if(m)return m[1]?'source file':keptPitch.has(m[2])?null:'cut pitch lines';
   if(f.startsWith('assets/audio/music/'))return null;   // the track pass below
   if(keepList.some(r=>under(f,r)))return null;
   const d=dropRefs.find(r=>under(f,r));if(d)return 'cut: '+d;
   m=f.match(/^assets\/animations\/([a-z]+)_explosion\.glb$/i);if(m&&dropStems.includes(m[1]))return 'cut player';
   if(f.startsWith('assets/renders/')){
    m=f.match(/^assets\/renders\/render_([A-Za-z]+)_(cycles|teammask)\.png$/);if(m&&keptStems.has(m[1]))return null;
    if(/^assets\/renders\/render_trophy_\w+\.webp$/.test(f))return null;
    return 'render not used';
   }
   if(/^assets\/rods\/[^/]+\.glb$/.test(f))return null;   // the stock rods every set borrows from
   if(REG.some(r=>f.startsWith(r)))return 'not named by the demo';
   if(f.startsWith('assets/rods/'))return 'cut rod set';
  }
  return null;
 }
 const files=[];for(const t of TOP)if(fs.existsSync(path.join(ROOT,t)))walkFiles(t,files);
 const ship=[],drop=[];
 for(const x of files){const v=verdict(x.f);if(v){drop.push(x);why.set(x.f,v);}else ship.push(x);}
 // music the cut CONFIG doesn't play (keep each track's .loop.json)
 const tracks=new Set([...keepRefs].filter(r=>r.startsWith('assets/audio/music/')).map(r=>r.replace(/\.\w+$/,'')));
 for(let i=ship.length-1;i>=0;i--){const f=ship[i].f;if(f.startsWith('assets/audio/music/')&&!tracks.has(f.replace(/(\.loop)?\.\w+$/,''))){why.set(f,'track not played');drop.push(ship.splice(i,1)[0]);}}
 // missing: a kept path with no file
 const have=new Set(files.map(x=>x.f));
 const missing=keepList.filter(r=>!have.has(r)&&!files.some(x=>under(x.f,r)));

 const sum=a=>a.reduce((n,x)=>n+x.size,0);
 console.log('demo: '+Object.keys(cut.C.tables).map(t=>t+' ['+Object.keys(cut.C.tables[t].skins).join(', ')+']').join(' ')
  +' · rooms '+Object.keys(cut.C.rooms).join(', ')+' · pitches '+[...keptPitch].join(', ')+' · '+cut.C.playerModel.models.length+' players · '+cut.C.trials.list.length+' trials');
 console.log('ship '+ship.length+' files, '+MB(sum(ship))+' · dropped '+drop.length+' files, '+MB(sum(drop)));
 const byWhy={};for(const x of drop){const w=why.get(x.f).replace(/: .*/,'');byWhy[w]=(byWhy[w]||0)+x.size;}
 console.log('dropped by reason: '+Object.entries(byWhy).map(([w,b])=>w+' '+MB(b)).join(' · '));
 if(missing.length)console.log('named by CONFIG but not on disk (the game falls back or warns): '+missing.join(', '));
 const big=[...ship].sort((a,b)=>b.size-a.size).slice(0,8);
 console.log('largest: '+big.map(x=>x.f.replace(/^assets\//,'')+' '+MB(x.size)).join(' · '));
 if(ship.length>ITCH.files)console.warn('WARNING: '+ship.length+' files, itch takes '+ITCH.files);
 if(sum(ship)>ITCH.bytes)console.warn('WARNING: '+MB(sum(ship))+' unpacked, itch takes '+MB(ITCH.bytes));
 for(const x of ship)if(x.size>ITCH.file)console.warn('WARNING: '+x.f+' is over itch\'s per-file limit');
 if(DRY){
  for(const x of drop)console.log('  - '+x.f+'  ('+why.get(x.f)+')');
  if(arg.includes('--refs'))for(const r of keepList)console.log('  keeps '+r);
  return;
 }

 fs.rmSync(OUT,{recursive:true,force:true});
 for(const x of ship){
  const to=path.join(OUT,x.f);fs.mkdirSync(path.dirname(to),{recursive:true});
  if(x.f==='index.html')fs.writeFileSync(to,patchIndex(rd(x.f)));
  else if(x.f==='js/config.js')fs.writeFileSync(to,patchConfig(rd(x.f)));
  else fs.copyFileSync(path.join(ROOT,x.f),to);
 }
 fs.copyFileSync(DEMO_SRC,path.join(OUT,'js/demo.js'));
 console.log('wrote '+path.relative(ROOT,OUT));
 if(NOZIP)return;
 // Windows' own tar writes zips with forward slashes (PowerShell 5's Compress-Archive writes backslashes, which itch's unpacker can't read)
 fs.rmSync(ZIP,{force:true});
 const tar=process.platform==='win32'?path.join(process.env.SystemRoot||'C:\\Windows','System32','tar.exe'):'zip';
 const r=process.platform==='win32'?cp.spawnSync(tar,['-a','-c','-f',ZIP,...fs.readdirSync(OUT)],{cwd:OUT,stdio:'inherit'}):cp.spawnSync('zip',['-qr',ZIP,'.'],{cwd:OUT,stdio:'inherit'});
 if(r.status!==0){console.error('zip failed');process.exit(1);}
 console.log('wrote '+path.relative(ROOT,ZIP)+' ('+MB(fs.statSync(ZIP).size)+')');
})();
