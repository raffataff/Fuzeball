// For Saucer Bar: use captureRoomProbe('saucer') in step 1; pass js/saucer-light-probe.js saucer in step 2.
// For Void: use captureRoomProbe('open') and pass js/void-light-probe.js open.
// Regenerate after intentional room fixture, sky, or room-lighting changes:
// 1. node tools/page-run.js tools/capture-arcade-probe.js "captureArcadeProbe()" > capture.json
// 2. node tools/capture-arcade-probe.js capture.json
if(typeof window==='undefined')(()=>{
const fs=require('node:fs'),z=require('node:zlib');
const input=process.argv[2],room=process.argv[4]||'arcade',output=process.argv[3]||('js/'+(room==='open'?'void':room)+'-light-probe.js');
const names={arcade:['Starport Arcade','__fzArcadeProbe'],saucer:['Saucer Bar','__fzSaucerProbe'],open:['Void','__fzVoidProbe']};
if(!Object.hasOwn(names,room))throw Error('Unsupported room: '+room);
if(!input)throw Error('Usage: node tools/capture-arcade-probe.js capture.json [output.js] [arcade|saucer|open]');
const o=JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,''));
const src=Buffer.from(o.rgbe,'base64'),W=o.width>>1,H=o.height>>1;
if(W!==256||H!==128||src.length!==o.width*o.height*4||o.gtOne<(room==='open'?6:50))throw Error('Invalid HDR capture');
const out=Buffer.alloc(W*H*4);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const rgb=[0,0,0];
 // Average in linear radiance, not in the shared-exponent encoding.
 for(let v=0;v<2;v++)for(let u=0;u<2;u++){
  const i=((2*y+v)*o.width+2*x+u)*4,f=src[i+3]?2**(src[i+3]-138):0;
  for(let c=0;c<3;c++)rgb[c]+=src[i+c]*f;
 }
 const m=Math.max(...rgb),i=(y*W+x)*4;if(m<1e-8)continue;
 const e=Math.floor(Math.log2(m))+1;
 for(let c=0;c<3;c++)out[i+c]=Math.floor(rgb[c]*2**(8-e));out[i+3]=e+128;
}
const b=z.deflateSync(out,{level:9});
fs.writeFileSync(output,'// Generated '+names[room][0]+' RGBE reflection capture. See tools/capture-arcade-probe.js.\nglobalThis.'+names[room][1]+'="'+b.toString('base64')+'";\n');
console.log(`${room} probe ${W} x ${H}, ${b.length} compressed bytes`);
})();
else {
// Run with tools/page-run.js; capture the actual room shell and visible sky,
// excluding the table/players so they don't reflect a baked copy of themselves.
window.captureRoomProbe=async function(id='arcade'){
 if(id!=='arcade'&&id!=='saucer'&&id!=='open')throw Error('Unsupported room: '+id);
 cfg.reflections=false; // avoid recursively capturing the previously installed probe
 await new Promise(done=>{cfg.room=id;applyRoom(done);});
 if(!roomGroups[id]?.children.length||!skyCache[id])throw Error(id+' and its sky must be loaded');
 if(!renderer.extensions.has('EXT_color_buffer_float'))throw Error('HDR render targets unavailable');
 const s=new THREE.Scene();
 s.add(roomGroups[id].clone(true));
 s.background=skyCache[id];
 s.backgroundRotation.copy(scene.backgroundRotation);
 s.backgroundIntensity=id==='arcade'?1.3:scene.backgroundIntensity;
 s.environment=scene.environment;
 const owned=[];
 s.traverse(o=>{
  if(!o.isMesh)return;
  const remap=m=>{
   const emitter=id==='arcade'?/^arcade_(tube|lamp|screen|doorlt)$/:id==='open'?/^void_(fixture_(lens|ice)|lens)$/:/^saucer_(lamp|neon|tealglow|glow)$/;
   if(!emitter.test(m.name)||!m.emissive)return m;
   const copy=m.clone();
   // Match the radiance contrast of fluorescents without changing their visible materials.
   copy.emissiveIntensity*=m.name==='arcade_tube'?2.5:id==='saucer'&&m.name==='saucer_lamp'?1.65:id==='open'?2.0:1.25;
   owned.push(copy);return copy;
  };
  o.material=Array.isArray(o.material)?o.material.map(remap):remap(o.material);
 });
 // Reuse motive/source placement. Live shadows are not re-rendered for the probe.
 scene.traverseVisible(o=>{
  if(!o.isLight||o.intensity<=0)return;
  const light=o.clone(false);light.castShadow=false;
  if(o.target){light.target.position.copy(o.target.getWorldPosition(new THREE.Vector3()));s.add(light.target);}
  s.add(light);
 });
 const cube=new THREE.WebGLCubeRenderTarget(128,{type:THREE.HalfFloatType,format:THREE.RGBAFormat,colorSpace:THREE.LinearSRGBColorSpace,generateMipmaps:false,minFilter:THREE.LinearFilter});
 const camera=new THREE.CubeCamera(1,1200,cube);
 camera.position.set(0,15,0);
 const W=512,H=256,original=renderer.getRenderTarget();
 camera.update(renderer,s);
 const rt=new THREE.WebGLRenderTarget(W,H,{depthBuffer:false});
 const plane=new THREE.PlaneGeometry(2,2);
 const mat=new THREE.ShaderMaterial({
  uniforms:{env:{value:cube.texture}},depthTest:false,depthWrite:false,toneMapped:false,
  vertexShader:'varying vec2 pos;void main(){pos=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'uniform samplerCube env;varying vec2 pos;void main(){float phi=(pos.x-.5)*6.28318530718;float v=(pos.y-.5)*3.14159265359;vec3 dir=vec3(cos(phi)*cos(v),sin(v),sin(phi)*cos(v));vec3 rgb=max(textureCube(env,dir).rgb,vec3(0.));float hi=max(rgb.r,max(rgb.g,rgb.b));if(hi<1e-8){gl_FragColor=vec4(0.);return;}float e=floor(log2(hi))+1.;gl_FragColor=vec4(floor(clamp(rgb*exp2(8.-e),0.,255.))/255.,(e+128.)/255.);}'
 });
 const screen=new THREE.Scene();screen.add(new THREE.Mesh(plane,mat));
 renderer.setRenderTarget(rt);renderer.render(screen,new THREE.Camera());
 const pixels=new Uint8Array(W*H*4);renderer.readRenderTargetPixels(rt,0,0,W,H,pixels);
 renderer.setRenderTarget(original);rt.dispose();cube.dispose();plane.dispose();mat.dispose();owned.forEach(m=>m.dispose());
 let str='';for(let i=0;i<pixels.length;i+=8192)str+=String.fromCharCode(...pixels.subarray(i,i+8192));
 let gtOne=0,max=0;for(let i=0;i<pixels.length;i+=4){
  const f=2**(pixels[i+3]-136),m=Math.max(pixels[i],pixels[i+1],pixels[i+2])*f;
  if(m>1)gtOne++;max=Math.max(m,max);
 }
 if(gtOne<(id==='open'?6:50)||!Number.isFinite(max))throw Error('Missing HDR highlights: '+gtOne+'/'+max);
 return {width:W,height:H,gtOne,max,rgbe:btoa(str)};
};
window.captureArcadeProbe=()=>window.captureRoomProbe('arcade');

}

