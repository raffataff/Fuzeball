// From the project root: node tools/upgrade_void_lamps.cjs original.glb [output.glb]
// Use - for binary stdin. Output defaults to the game asset.
const fs=require('node:fs');
const path='assets/rooms/void/fuzeball_room_void.glb';
const file=fs.readFileSync(process.argv[2]==='-'?0:(process.argv[2]||path)), end=20+file.readUInt32LE(12);
const j=JSON.parse(file.subarray(20,end)), bin=file.subarray(end+8);
function data(i){
 const a=j.accessors[i],v=j.bufferViews[a.bufferView];
 const Type=({5123:Uint16Array,5126:Float32Array,5125:Uint32Array})[a.componentType];
 const values=new Type(bin.buffer,bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.type==='VEC3'?(a.count-1)*v.byteStride/4+3:a.count);
 return a.type==='VEC3'?values.filter((_,k)=>k%(v.byteStride/4)<3):values;
}

// Match only the known original batches. Keep the KTX2 payloads and unrelated props intact.
const steel=j.meshes[7].primitives[0], paint=j.meshes[4].primitives[0];
function retained(p){
 const a=data(p.attributes.POSITION), i=data(p.indices);
 return i.filter(n=>Math.abs(a[3*n])<=70||a[3*n+2]>=-42);
}
const keep=retained(steel);
if(keep.length!==768||data(steel.indices).length!==1272||retained(paint).length||data(paint.indices).length!==1044)
 throw Error('Expected original Void export. No changes written.');
data(steel.indices).set(keep);
j.accessors[steel.indices].count=keep.length;

const add=(a,b)=>a.map((v,i)=>v+b[i]), mul=(a,n)=>a.map(v=>v*n);
const sub=(a,b)=>add(a,mul(b,-1)), unit=a=>mul(a,1/Math.hypot(...a));
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const groups={};
function frame(origin,Z=[0,0,1]){
 const X=unit(cross([0,1,0],Z)),Y=cross(Z,X);
 const world=([x,y,z])=>add(origin,add(mul(X,x),add(mul(Y,y),mul(Z,z))));
 function solid(m,A,B,sideUV,sideNormals){
  let g=groups[m]??={pos:[],normal:[],uv:[],idx:[]};
  function face(points,optic=false,uvs,normals){
   const [a,b,c]=points, u=unit(sub(b,a)), n=unit(cross(u,sub(c,a))), v=cross(n,u);
   const k=g.pos.length/3;
   for(const [i,p] of points.entries()){
    g.pos.push(...p);g.normal.push(...(normals?.[i]??n));
    if(uvs)g.uv.push(...uvs[i]);
    else if(optic){
     const q=sub(p,origin);
     const dot=axis=>axis.reduce((t,x,i)=>t+x*q[i],0);
     const x=dot(X),y=dot(Y);
     g.uv.push(.5+(x-2.78*Math.round(x/2.78))/2.17,.5+(y-Math.sign(y)*1.085)/1.56);
    }else for(const axis of [u,v])g.uv.push(axis.reduce((t,x,i)=>t+x*p[i],0)/9);
   }
   for(let i=2;i<points.length;i++)g.idx.push(k,k+i-1,k+i);
  }
  A=A.map(world);B=B.map(world);
  face([...A].reverse());face(B,m==='lens'||m==='ice');
  A.forEach((a,i)=>{
   const k=(i+1)%A.length;
   face([a,A[k],B[k],B[i]],false,sideUV?.(i),sideNormals&&[sideNormals[i],sideNormals[k],sideNormals[k],sideNormals[i]]);
  });
 }
 function rod(m,a,b,r,count=12){
  const z=unit(sub(b,a)),x=unit(cross(Math.abs(z[1])>.95?[1,0,0]:[0,1,0],z)),y=cross(z,x);
  const ring=p=>Array.from({length:count},(_,i)=>{
   const t=2*Math.PI*i/count;
   return add(p,add(mul(x,r*Math.cos(t)),mul(y,r*Math.sin(t))));
  });
  // Radial normals on the tube, with a clean break to each end cap.
  // Keep the little hex fasteners faceted.
  const A=ring(a), B=ring(b);
  const outward=(m==='silver'&&count===6)?null:A.map(p=>unit(sub(world(p),world(a))));
  const repeats=Math.max(1,Math.round(2*Math.PI*r/12)), length=Math.hypot(...sub(b,a))/13;
  const start=.173*a[0]+.081*a[1]+.137*a[2];
  solid(m,A,B,i=>{
   const u=i/count*repeats,v=(i+1)/count*repeats;
   return [[u,start],[v,start],[v,start+length],[u,start+length]];
  },outward);
 }
 function box(m,p,[w,h,d],r=0){
  const ring=z=>{
   let pts=[];
   for(let i=0;i<4;i++)for(let k=0;k<=(r?3:0);k++){
    const t=(i+k/3)*Math.PI/2;
    pts.push(add(p,[(i===0||i===3?1:-1)*(w/2-r)+r*Math.cos(t),
      (i<2?1:-1)*(h/2-r)+r*Math.sin(t),z]));
   }
   return pts;
  };
  // Smooth the rounded perimeter, not the front/back panel edges.
  const smooth=r>=.14&&m!=='lens'&&m!=='ice';
  const base=ring(-d/2), front=ring(d/2);
  const normals=smooth?base.map((p,i)=>{
   const ang=(Math.floor(i/4)+(i%4)/3)*Math.PI/2;
   return unit(sub(world(add(p,[Math.cos(ang),Math.sin(ang),0])),world(p)));
  }):null;
  let u=[0];
  for(let i=0;i<base.length;i++)u.push(u.at(-1)+Math.hypot(...sub(base[(i+1)%base.length],base[i]))/9);
  solid(m,base,front,smooth?i=>[[u[i],0],[u[i+1],0],[u[i+1],d/9],[u[i],d/9]]:null,normals);
 }
 return {box,rod};
}

function post({box,rod},s){
 const tube=(m,a,b,r)=>rod(m,[0,a,0],[0,b,0],r,16);
 box('rubber',[0,-43.73,0],[8.8,.54,8.8]);
 box('steel',[0,-43.1,0],[9,.72,9],.28);
 for(const x of [-3.65,3.65])for(const z of [-3.65,3.65])
  rod('silver',[x,-42.8,z],[x,-42.34,z],.43,6);
 tube('steel',-42.8,-37,3.45);
 tube('dark',-37,-36,3.68);
 tube('paint',-36,-9,2.58);
 for(const k of [-1,1]){
  rod('steel',[k*3.85,-42.8,0],[k*2,-35,0],.62,6);
  rod('steel',[0,-42.8,k*3.85],[0,-35,k*2],.62,6);
 }
 tube('dark',-32,-30.9,2.65);
 tube('dark',-30,-29.35,2.65);
 box('dark',[0,-21,2.49],[3.1,11,.45],.45);
 box('steel',[0,-21,2.77],[2.55,10.35,.2],.3);
 for(let i=0;i<4;i++)box('dark',[0,-22+i*1.27,2.9],[1.8,.46,.15]);
 box('amber',[0,-24.5,2.91],[1.75,.9,.18],.15);
 function collar(y,r){
  tube('steel',y-2.7,y+.7,r);
  tube('dark',y-2.8,y-2.12,r+.1);
  tube('amber',y-1.7,y-.42,r+.09);
  tube('rubber',y+.7,y+1.5,r-.32);
  box('steel',[s*r,y-1,0],[1.5,2.5,2.65],.25);
  rod('silver',[s*r,y-1,1.3],[s*r,y-1,1.88],.62,6);
  rod('dark',[s*(r+.5),y-1,0],[s*(r+1.35),y+3,0],.4,8);
  rod('amber',[s*(r+1.35),y+3,0],[s*(r+1.7),y+4.65,0],.56,8);
 }
 collar(-9,3);tube('steel',-8,16,2);collar(16,2.46);
 tube('silver',17,34,1.45);tube('dark',30.8,32,1.87);tube('paint',32,34.5,2.13);
 const cable=[[-40,-3.3],[-36,-4.15],[-13,-3.55],[-8,-3.75],[-4,-5.1],[1,-4.7],
  [5,-2.85],[13,-2.85],[17,-3.12],[21,-4.3],[26,-4.15],[30,-2.28],[35,-2.28],[38,-.5]];
 for(let i=1;i<cable.length;i++)rod('rubber',[0,...cable[i-1]],[0,...cable[i]],.34,7);
 for(const [y,z] of [[-27,-3.05],[-14,-3.1],[11,-2.4],[29,-2.1]])
  box('steel',[0,y,z],[1.35,1.1,1.82],.18);
 box('steel',[0,34.8,0],[5.8,1.55,4.6],.37);
 for(const k of [-1,1]){
  box('paint',[k*2.38,36.97,0],[1.06,5.36,4.5],.48);
  rod('dark',[k*2.85,38,0],[k*3.16,38,0],1.48);
  rod('silver',[k*3.15,38,0],[k*3.57,38,0],.91,6);
 }
 rod('steel',[-2.42,38,0],[2.42,38,0],1.05);
}

function head({box,rod},s){
 box('steel',[0,0,-.24],[9.44,5.54,3.54],.58);
 box('dark',[0,0,-1.91],[8.92,5.06,.44],.44);
 box('steel',[0,0,-2.33],[3.12,3.52,.62],.36);
 rod('dark',[0,0,-2.62],[0,0,-2.87],1.22,16);
 rod('silver',[0,0,-2.86],[0,0,-3.04],.91,16);
 for(const a of [-1,1]){
  for(let i=0;i<5;i++)box('steel',[a*(1.88+i*.56),0,-2.43],[.17,4.68-i*.12,.91-i*.06]);
  box('dark',[a*4.71,0,-.24],[.12,4.32,2.81]);
  rod('paint',[a*4.72,0,-.27],[a*4.98,0,-.27],1.08);
  rod('steel',[a*4.97,0,-.27],[a*5.09,0,-.27],.79);
  rod('silver',[a*5.08,0,-.27],[a*5.23,0,-.27],.43,6);
  for(const b of [-1,1])for(let i=0;i<3;i++)
   box('steel',[a*4.79,b*(1.28+i*.29),-.27],[.09,.12,2.19]);
 }
 box('rubber',[0,0,1.47],[9.79,5.79,.27],.57);
 box('paint',[0,0,1.83],[10,6,.62],.62);
 box('rubber',[0,0,2.14],[9.05,5.05,.12],.47);
 box('silver',[0,0,2.21],[8.79,4.79,.09],.4);
 box('dark',[0,0,2.27],[8.53,4.53,.10],.34);
 for(const x of [-2.78,0,2.78])for(const y of [-1.085,1.085]){
  box('silver',[x,y,2.37],[2.59,1.98,.17],.34);
  box('steel',[x,y,2.46],[2.37,1.76,.09],.29);
  box(s>0?'ice':'lens',[x,y,2.56],[2.15,1.54,.18],.25);
  for(const a of [-1,1])box('silver',[x+a*1.105,y,2.6],[.13,.51,.15]);
 }
 for(const a of [-1,1]){
  for(const b of [-1,1]){
   rod('dark',[a*4.57,b*2.57,2.13],[a*4.57,b*2.57,2.19],.195,10);
   rod('silver',[a*4.57,b*2.57,2.18],[a*4.57,b*2.57,2.31],.134,6);
  }
  box('steel',[a*4.68,0,2.49],[.32,.48,.76]);
  box('amber',[a*4.72,-1.43,2.18],[.21,.58,.12],.08);
 }
 rod('steel',[-4.72,0,2.84],[4.72,0,2.84],.082,10);
 box('paint',[0,2.91,2.11],[9.75,.19,1.85]);
 box('amber',[0,2.79,2.96],[9.75,.15,.16]);
}
for(const s of [-1,1]){
 const base=[84*s,0,-54], center=[78*s,40,-48], aim=unit([-44*s,-40,48]);
 post(frame(base),s);
 head(frame(center,aim),s);
 const {rod}=frame([0,0,0]), pivot=add(base,[0,38,0]), socket=sub(center,mul(aim,2.95));
 rod('steel',pivot,socket,.95);
 rod('amber',add(mul(pivot,.45),mul(socket,.55)),socket,1.02);
}

const parts=[bin];let offset=bin.length;
function view(bytes,target){
 const id=j.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length,target})-1;
 const pad=(4-bytes.length%4)%4;
 parts.push(bytes,Buffer.alloc(pad));offset+=bytes.length+pad;
 return id;
}
// Tileable brushed grain and small chips shared by the painted and machined surfaces.
const {crc32,deflateSync}=require('node:zlib');
function uint(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function chunk(tag,bytes){
 const body=Buffer.concat([Buffer.from(tag),bytes]);
 return Buffer.concat([uint(bytes.length),body,uint(crc32(body))]);
}
let seed=249;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const S=256, TAU=Math.PI*2;
const pixels=Buffer.alloc((S+1)*S), color=Buffer.alloc((S+1)*S);
const rough=Buffer.alloc((S*3+1)*S), normal=Buffer.alloc((S*3+1)*S);
const fields=new Float32Array(S*S), relief=new Float32Array(S*S);
const sampler=(j.samplers??=[]).push({wrapS:10497,wrapT:10497,magFilter:9729,minFilter:9987})-1;
function makeMap(pixels,name,rgb=false){
 const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
  chunk('IHDR',Buffer.concat([uint(S),uint(S),Buffer.from([8,rgb?2:0,0,0,0])])),
  chunk('IDAT',deflateSync(pixels,{level:9})),chunk('IEND',Buffer.alloc(0))]);
 const source=j.images.push({bufferView:view(png),mimeType:'image/png',name})-1;
 return j.textures.push({source,sampler})-1;
}
// Shared tile for the entire rig: broken longitudinal scuffs, fine brushed
// grain and oxidized pinholes. Periodic coordinates keep the seams clean.
const brush=Array.from({length:S},()=>rand()*2-1);
const marks=Array.from({length:82},()=>({
 x:rand()*S,y:rand()*S,xr:.35+rand()*2.3,yr:1+rand()**2*34,
 sheen:rand(),bend:(rand()-.5)*.14
}));
const wrap=d=>d-S*Math.round(d/S);
const byte=v=>Math.max(0,Math.min(255,Math.round(v)));
for(let y=0;y<S;y++)for(let x=0;x<S;x++){
 const i=y*S+x, U=x*TAU/S,V=y*TAU/S;
 const clouds=.55*Math.sin(3*U+Math.cos(2*V))+ .28*Math.sin(7*U+3*V)+.17*Math.cos(5*U-8*V);
 const grain=(brush[x]*.7+brush[(x+S-1)%S]*.3)*(.64+.36*Math.cos(4*V+5*U));
 let chip=0,score=0;
 for(const m of marks){
  const dy=wrap(y-m.y),dx=wrap(x-m.x-m.bend*dy);
  const d=(dx/m.xr)**2+(dy/m.yr)**2;
  if(d<2.7){
   const strength=Math.exp(-1.9*d);
   if(m.sheen>.46)score=Math.max(score,strength);
   else chip=Math.max(chip,strength);
  }
 }
 const pitting=rand()-.5;
 fields[i]=.84+.16*clouds+.055*grain-.35*chip-.29*score+.09*pitting;
 relief[i]=.45*clouds+.61*grain-.79*score-.58*chip+.23*pitting;
 color[y*(S+1)+x+1]=byte(222+17*clouds+10*grain+39*score-60*chip+11*pitting);
}
const height=(x,y)=>relief[((y+S)%S)*S+(x+S)%S];
for(let y=0;y<S;y++)for(let x=0;x<S;x++){
 const o=y*(3*S+1)+1+3*x;
 rough[o]=255;rough[o+1]=byte(255*fields[y*S+x]);rough[o+2]=255;
 const nx=(height(x-1,y)-height(x+1,y))*.44;
 const ny=(height(x,y+1)-height(x,y-1))*.44;
 const n=unit([nx,ny,1]);
 for(let k=0;k<3;k++)normal[o+k]=byte(127.5*(n[k]+1));
}
const index=makeMap(color,'void_fixture_worn_brushed_color');
const roughness=makeMap(rough,'void_fixture_worn_brushed_roughness',true);
const normalMap=makeMap(normal,'void_fixture_worn_brushed_normal',true);
// Prismatic reflector with a central hot spot and Fresnel rings.
for(let y=0;y<256;y++)for(let x=0;x<256;x++){
 const r=Math.hypot(x-127.5,y-127.5)/128;
 pixels[y*257+x+1]=Math.min(255,148+104*Math.exp(-1.9*r*r)+15*Math.sin(42*r)+10*Math.cos(82*r)+22*Math.exp(-25*r*r));
}
const optics=makeMap(pixels,'void_fixture_reflector');
function accessor(values,n=3){
 if(!values.every(Number.isFinite))throw Error('Invalid geometry');
 const arr=n===1?new Uint16Array(values):new Float32Array(values);
 const a={bufferView:view(Buffer.from(arr.buffer),n===1?34963:34962),
  componentType:n===1?5123:5126,type:['','SCALAR','VEC2','VEC3'][n],count:arr.length/n};
 if(n===3){
  const lanes=[0,1,2].map(k=>arr.filter((_,i)=>i%3===k));
  a.min=lanes.map(v=>Math.min(...v));a.max=lanes.map(v=>Math.max(...v));
 }
 return j.accessors.push(a)-1;
}
const palette={
 paint:[.035,.17,.305,.24,.58],steel:[.24,.30,.365,.71,.54],
 silver:[.67,.73,.79,.85,.39],dark:[.052,.071,.089,.43,.69],
 rubber:[.019,.023,.029,.04,.76],amber:[1,.41,.043,.23,.4],
 lens:[1,.8,.55,0,.24],ice:[.47,.86,1,0,.24]
};
j.meshes[4].primitives.shift();
j.meshes[3].primitives=[];
for(const [m,g] of Object.entries(groups)){
 const [r,b,c,metallicFactor,roughnessFactor]=palette[m],lit=m==='lens'||m==='ice';
 const mat={name:'void_fixture_'+m,pbrMetallicRoughness:{baseColorFactor:[r,b,c,1],metallicFactor,roughnessFactor}};
 if(lit){
  mat.emissiveFactor=m==='ice'?[.43,.89,1]:[1,.76,.48];
  mat.emissiveTexture={index:optics};
  mat.pbrMetallicRoughness.baseColorTexture={index:optics};
  mat.extensions={KHR_materials_emissive_strength:{emissiveStrength:1.65}};
 }
 else {
  mat.pbrMetallicRoughness.baseColorTexture={index};
  if(m!=='rubber'&&m!=='amber'){
   mat.pbrMetallicRoughness.metallicRoughnessTexture={index:roughness};
   mat.normalTexture={index:normalMap,scale:m==='paint'?.85:m==='steel'?.56:.34};
  }
 }
 if(g.pos.length/3>65535||Math.max(...g.idx)>=g.pos.length/3)throw Error('Index overflow');
 j.meshes[lit?3:4].primitives.push({attributes:{POSITION:accessor(g.pos),NORMAL:accessor(g.normal),TEXCOORD_0:accessor(g.uv,2)},
  indices:accessor(g.idx,1),material:j.materials.push(mat)-1,mode:4});
}
j.buffers[0].byteLength=offset;
const json=Buffer.from(JSON.stringify(j)),pad=Buffer.alloc((4-json.length%4)%4,32);
const header=Buffer.from(file.subarray(0,20));
header.writeUInt32LE(json.length+pad.length,12);
header.writeUInt32LE(28+json.length+pad.length+offset,8);
const bh=Buffer.from(file.subarray(end,end+8));bh.writeUInt32LE(offset);
const result=Buffer.concat([header,json,pad,bh,...parts]);
if(result.length!==result.readUInt32LE(8))throw Error('Length mismatch');
fs.writeFileSync(process.argv[3]||path,result);

