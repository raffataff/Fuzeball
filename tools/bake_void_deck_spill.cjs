// Void deck bake: append one small KTX2 atlas to the existing live room GLB.
// node tools/bake_void_deck_spill.cjs input.glb scratch-output.glb
// Never overwrites its input. Existing meshes, fixture art and light settings stay intact.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {deflateSync,crc32}=require('node:zlib');
const assert=require('node:assert/strict');
const [input,output]=process.argv.slice(2).map(x=>path.resolve(x));
if(!input||!output||input===output)throw new Error('Pass separate input and scratch output GLB paths.');
const file=fs.readFileSync(input), end=20+file.readUInt32LE(12);
const j=JSON.parse(file.subarray(20,end)), bin=file.subarray(end+8);
assert.equal(file.toString('ascii',0,4),'glTF');
assert.equal(j.buffers.length,1);
assert(!j.images.some(x=>x.name==='void_deck_baked_spill_contact'),'Deck already baked; use the original input.');
const deck=j.nodes.find(n=>n.name==='room_void_deck');
assert(deck&&!deck.matrix&&!deck.translation&&!deck.rotation&&!deck.scale,'Unexpected deck transform');
const deckPrim=j.meshes[deck.mesh].primitives[0], deckMat=j.materials[deckPrim.material];
assert.equal(deckMat.name,'void_deck');
assert(!deckMat.emissiveTexture&&!deckMat.occlusionTexture&&!deckPrim.attributes.TEXCOORD_1,'Existing deck surface channels not safe to replace.');

function read(i){
 const a=j.accessors[i],v=j.bufferViews[a.bufferView],n=a.type==='VEC3'?3:1;
 const lanes={5126:[4,'readFloatLE'],5123:[2,'readUInt16LE'],5125:[4,'readUInt32LE'],5121:[1,'readUInt8']};
 const [size,method]=lanes[a.componentType],off=(v.byteOffset||0)+(a.byteOffset||0), stride=v.byteStride||size*n;
 const output=Array(a.count);
 for(let k=0;k<a.count;k++)output[k]=n===1?bin[method](off+k*stride):[0,1,2].map(c=>bin[method](off+k*stride+c*size));
 return output;
}
const verts=read(deckPrim.attributes.POSITION);
assert.equal(verts.length,24,'Unexpected authoring mesh; review bake mapping.');
const bounds=[[0,2].map(k=>Math.min(...verts.map(v=>v[k]))),[0,2].map(k=>Math.max(...verts.map(v=>v[k])))];
assert.deepEqual(bounds,[[-100,-66],[100,66]]);
const deckY=Math.max(...verts.map(v=>v[1]));
const N=248,B=4,W=512,H=256;
const dx=200/N,dz=132/N;
const gx=i=>-100+(i+.5)*dx,gz=i=>-66+(i+.5)*dz;
const support=new Float32Array(N*N);

// Clip baked occluders to their actual lower faces; the airborne cage, top
// panels and struts do not paint big stamps on the deck under their silhouettes.
function cut(points,h,below){
 const out=[];
 for(let k=0;k<points.length;k++){
  const a=points[k],b=points[(k+1)%points.length],p=below?a[1]<=h:a[1]>=h,q=below?b[1]<=h:b[1]>=h;
  if(p)out.push(a);
  if(p!==q){const t=(h-a[1])/(b[1]-a[1]);out.push([a[0]+(b[0]-a[0])*t,h,a[2]+(b[2]-a[2])*t]);}
 }
 return out;
}
function triangle(a,b,c,amount){
 const cross=(A,B,x,z)=>(B[0]-A[0])*(z-A[2])-(B[2]-A[2])*(x-A[0]);
 const area=cross(a,b,c[0],c[2]);
 if(Math.abs(area)<.0001)return;
 const xs=[a[0],b[0],c[0]],zs=[a[2],b[2],c[2]];
 const loX=Math.max(0,Math.floor((Math.min(...xs)+100)/dx)), hiX=Math.min(N-1,Math.ceil((Math.max(...xs)+100)/dx));
 const loZ=Math.max(0,Math.floor((Math.min(...zs)+66)/dz)), hiZ=Math.min(N-1,Math.ceil((Math.max(...zs)+66)/dz));
 const sign=Math.sign(area);
 for(let z=loZ;z<=hiZ;z++)for(let x=loX;x<=hiX;x++){
  const X=gx(x),Z=gz(z);
  if(sign*cross(a,b,X,Z)>=0&&sign*cross(b,c,X,Z)>=0&&sign*cross(c,a,X,Z)>=0)
   support[z*N+x]=Math.max(support[z*N+x],amount);
 }
}
const included=new Set(['room_void_crate','room_void_paint','room_void_rubber','room_void_steel']);
let clipped=0,accepted=0;
for(const n of j.nodes)if(included.has(n.name)){
 assert(!n.matrix&&!n.translation&&!n.rotation&&!n.scale,'Unexpected prop transforms; review ground coordinates.');
 for(const p of j.meshes[n.mesh].primitives){
  const pos=read(p.attributes.POSITION),idx=read(p.indices);
  for(let k=0;k<idx.length;k+=3){
   const v=idx.slice(k,k+3).map(i=>pos[i]);
   const low=Math.min(...v.map(x=>x[1])), high=Math.max(...v.map(x=>x[1]));
   if(low>deckY+4.1||high<deckY-.9)continue;
   const poly=cut(cut(v,deckY+4.1,true),deckY-.9,false);
   if(poly.length<3)continue;
   clipped++;
   const amount=Math.max(.26,Math.min(1,1-(low-deckY)/4.8));
   for(let i=1;i<poly.length-1;i++){triangle(poly[0],poly[i],poly[i+1],amount);accepted++;}
  }
 }
}
assert(accepted>40&&support.some(x=>x>.75),'No low geometry found for contact bake.');
function blur(src,sx,sz){
 const kernel=s=>{const r=Math.ceil(s*3),a=Array.from({length:2*r+1},(_,k)=>Math.exp(-.5*((k-r)/s)**2)),n=a.reduce((sum,v)=>sum+v,0);return [r,a.map(v=>v/n)];};
 const [rx,kx]=kernel(sx),[rz,kz]=kernel(sz),tmp=new Float32Array(src.length),out=new Float32Array(src.length);
 for(let z=0;z<N;z++)for(let x=0;x<N;x++){
  let w=0;for(let k=-rx;k<=rx;k++){if(x+k>=0&&x+k<N)w+=src[z*N+x+k]*kx[k+rx];}tmp[z*N+x]=w;
 }
 for(let z=0;z<N;z++)for(let x=0;x<N;x++){
  let w=0;for(let k=-rz;k<=rz;k++){if(z+k>=0&&z+k<N)w+=tmp[(z+k)*N+x]*kz[k+rz];}out[z*N+x]=w;
 }
 return out;
}
const sharp=blur(support,1.1/dx,1.1/dz),soft=blur(support,3.45/dx,3.45/dz);
const px=Buffer.alloc((W*3+1)*H);
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const byte=x=>Math.max(0,Math.min(255,Math.round(x*255)));
function rgb(x){return x<=.0031308?12.92*x:1.055*Math.pow(x,1/2.4)-.055;}
for(let z=0;z<H;z++)for(let x=0;x<W;x++){
 const tx=Math.max(0,Math.min(N-1,(x%256)-B)),tz=Math.max(0,Math.min(N-1,z-B)),i=tz*N+tx;
 const X=gx(tx),Z=gz(tz);
 const contact=.21*sharp[i]+.22*soft[i];
 const p=z*(W*3+1)+1+3*x;
 if(x>=256){
  const ao=byte(1-contact);px[p]=px[p+1]=px[p+2]=ao;
 }else{
  const sum=[0,0,0];
  for(const s of [-1,1]){
   const along=s*X-72,u=(along*.9-(Z+45)*.43)/39,v=(along*.43+(Z+45)*.9)/24;
   const weight=(1-smooth(.14,1.14,Math.hypot(u,v)))**1.4*(1-1.75*contact);
   const tint=s<0?[.063,.034,.018]:[.025,.052,.080];
   for(let k=0;k<3;k++)sum[k]+=.80*tint[k]*weight;
  }
  for(let k=0;k<3;k++)px[p+k]=byte(rgb(sum[k]));
 }
}
function crcChunk(type,data){
 const head=Buffer.alloc(4),tail=Buffer.alloc(4),payload=Buffer.concat([Buffer.from(type),data]);
 head.writeUInt32BE(data.length);tail.writeUInt32BE(crc32(payload));return Buffer.concat([head,payload,tail]);
}
const ih=Buffer.alloc(13);ih.writeUInt32BE(W);ih.writeUInt32BE(H,4);ih[8]=8;ih[9]=2;
const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),crcChunk('IHDR',ih),crcChunk('IDAT',deflateSync(px)),crcChunk('IEND',Buffer.alloc(0))]);
const basisDir=path.dirname(require.resolve('@gpu-tex-enc/basis/package.json'));
const plat=process.platform==='win32'?'win32':process.platform==='darwin'?'darwin':'linux';
const machine=process.arch==='arm64'?'arm64':'x64';
const exe=path.join(basisDir,'bin',plat+'-'+machine,plat==='win32'?'basisu.exe':'basisu');
assert(fs.existsSync(exe),'basisu is missing; install tools dependencies.');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'void-deck-basis-'));
let ktx;
try{
 const src=path.join(tmp,'deck.png'),dst=path.join(tmp,'deck.ktx2');
 fs.writeFileSync(src,png);
 // Linear storage keeps the AO tile linear. glTF's emissive slot requests
 // sRGB sampling for the color tile; the atlas uses ordinary sRGB RGB values.
 execFileSync(exe,['-ktx2','-uastc','-uastc_level','1','-linear','-mipmap','-file',src,'-output_file',dst],{stdio:'pipe'});
 ktx=fs.readFileSync(dst);
}finally{
 for(const n of ['deck.png','deck.ktx2']){const p=path.join(tmp,n);if(fs.existsSync(p))fs.unlinkSync(p);}
 fs.rmdirSync(tmp);
}
let off=bin.length;const chunks=[bin];
function append(bytes,target){
 const pad=Buffer.alloc((4-bytes.length%4)%4);
 const view={buffer:0,byteOffset:off,byteLength:bytes.length};
 if(target)view.target=target;
 const id=j.bufferViews.push(view)-1;chunks.push(bytes,pad);off+=bytes.length+pad.length;return id;
}
const normals=read(deckPrim.attributes.NORMAL);
// Only the top receives the effect; vertical fascia and underside point at
// the neutral near-center foreground edge well clear of all fixtures.
const uv=new Float32Array(verts.flatMap((v,i)=>normals[i][1]>.95?
 [(v[0]+100)/200,(v[2]+66)/132]:[.5,.96]));
const uvview=append(Buffer.from(uv.buffer),34962);
deckPrim.attributes.TEXCOORD_1=j.accessors.push({bufferView:uvview,componentType:5126,type:'VEC2',count:verts.length,min:[0,0],max:[1,1]})-1;
const im=j.images.push({bufferView:append(ktx),mimeType:'image/ktx2',name:'void_deck_baked_spill_contact'})-1;
const sampler=(j.samplers??=[]).push({wrapS:33071,wrapT:33071,magFilter:9729,minFilter:9987})-1;
const tex=j.textures.push({sampler,extensions:{KHR_texture_basisu:{source:im}}})-1;
const texture=tile=>({index:tex,texCoord:1,extensions:{KHR_texture_transform:{offset:[(tile*256+B)/W,B/H],scale:[N/W,N/H]}}});
deckMat.emissiveFactor=[1,1,1];deckMat.emissiveTexture=texture(0);
deckMat.occlusionTexture={...texture(1),strength:.72};
if(!j.extensionsUsed.includes('KHR_texture_transform'))j.extensionsUsed.push('KHR_texture_transform');
j.buffers[0].byteLength=off;
const json=Buffer.from(JSON.stringify(j)),pad=Buffer.alloc((4-json.length%4)%4,32);
const header=Buffer.from(file.subarray(0,20));header.writeUInt32LE(json.length+pad.length,12);
header.writeUInt32LE(28+json.length+pad.length+off,8);
const bh=Buffer.from(file.subarray(end,end+8));bh.writeUInt32LE(off);
const result=Buffer.concat([header,json,pad,bh,...chunks]);
assert.equal(result.length,result.readUInt32LE(8));
fs.writeFileSync(output,result,{flag:'wx'});
console.log({sourceBytes:file.length,outputBytes:result.length,atlasBytes:ktx.length,clipped,accepted,contactPixels:support.filter(x=>x>0).length});


