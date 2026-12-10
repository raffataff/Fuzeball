'use strict';
// store-capsules.js: Steam / itch capsule art from key-art frames + the logo
//      node tools/store-capsules.js                writes tools/build/store/capsules/*.png
//      node tools/store-capsules.js header main    only names containing a word
// each capsule: cover-crop the art around its focus (fx, fy = 0..1 of the source), a dark wash where the logo sits, the logo on top
// needs sharp (run `npm i` in tools/ once)
const path=require('path'),sharp=require('sharp');
const ROOT=path.resolve(__dirname,'..'),OUT=path.join(ROOT,'tools/build/store/capsules');
const LOGO=path.join(ROOT,'assets/fuzeball_logo.png');   // FUZEBALL alone: the store name has no strapline
const D=path.join(ROOT,'tools/build/director');
const ART={
 walk:D+'/store1/key4k/s00_c0/frame_00001.jpg',
 wide:D+'/store1/key4k/s01_c3/frame_00001.jpg',
 gold:D+'/store1/key4k/s01_c2/frame_00001.jpg',
 fire:D+'/store_saucer/key4k/s00_c1/frame_00001.jpg',
 goldk:D+'/itch1/final/01_golden_strike/frame_00001.png',
 blastc:D+'/itch1/cover/cover_blast/frame_00001.png',
 table:D+'/itch1/final/04_arcade_table/frame_00001.png',
};
// logo: w = width as a share of the capsule, cx / cy = its centre; shade: 'bottom' | 'top' | 'left' | 'all' + strength; fade = [hex, start 0..1] down to the page colour; dir = itch/ instead of capsules/
const CAPS=[
 {name:'header_capsule',w:920,h:430,art:'walk',fx:.5,fy:.55,zoom:1,logo:{w:.66,cx:.5,cy:.68},shade:['bottom',.75]},
 {name:'small_capsule',w:462,h:174,art:'walk',fx:.5,fy:.5,zoom:1,logo:{w:.9,cx:.5,cy:.5},shade:['all',.55]},
 {name:'main_capsule',w:1232,h:706,art:'gold',fx:.55,fy:.5,zoom:1,logo:{w:.5,cx:.3,cy:.78},shade:['bottom',.7]},
 {name:'vertical_capsule',w:748,h:896,art:'gold',fx:.33,fy:.5,zoom:1,logo:{w:.88,cx:.5,cy:.17},shade:['top',.75]},
 {name:'library_capsule',w:600,h:900,art:'gold',fx:.33,fy:.5,zoom:1,logo:{w:.9,cx:.5,cy:.16},shade:['top',.75]},
 {name:'library_hero',w:3840,h:1240,art:'wide',fx:.5,fy:.55,zoom:1,logo:null,shade:null},
 {name:'page_background',w:1438,h:810,art:'wide',fx:.5,fy:.5,zoom:1,logo:null,shade:['all',.6],blur:6},
 {name:'itch_cover',w:630,h:500,art:'goldk',fx:.56,fy:.5,zoom:1,logo:{w:.78,cx:.5,cy:.83},shade:['bottom',.8]},
 {name:'itch_cover_blast',w:630,h:500,art:'blastc',fx:.5,fy:.5,zoom:1,logo:{w:.78,cx:.5,cy:.83},shade:['bottom',.8]},
 {name:'itch_banner',dir:'itch',w:960,h:300,art:'walk',fx:.5,fy:.3,zoom:1,logo:{w:.6,cx:.5,cy:.52},shade:['all',.35],fade:['#0D1F2E',.55]},
 {name:'itch_bg',dir:'itch',w:1920,h:1080,art:'table',fx:.5,fy:.5,zoom:1,logo:null,shade:['all',.55],blur:8,fade:['#07111C',.35]},
 {name:'itch_embed',dir:'itch',w:1280,h:800,art:'wide',fx:.5,fy:.5,zoom:1,logo:{w:.46,cx:.5,cy:.17},shade:['all',.45]},
];
const only=process.argv.slice(2);

async function logoBuf(){return sharp(LOGO).trim({threshold:1}).png().toBuffer();}
async function crop(src,c){
 const m=await sharp(src).metadata(),s=Math.max(c.w/m.width,c.h/m.height)*(c.zoom||1);
 const W=Math.round(m.width*s),H=Math.round(m.height*s);
 const l=Math.round(Math.min(W-c.w,Math.max(0,c.fx*W-c.w/2))),t=Math.round(Math.min(H-c.h,Math.max(0,c.fy*H-c.h/2)));
 let p=sharp(src).resize(W,H).extract({left:l,top:t,width:c.w,height:c.h});
 if(c.blur)p=p.blur(c.blur);
 return p.toBuffer();
}
// a vertical / horizontal black ramp as an SVG
function wash(c){
 const [k,a]=c.shade,id='g';
 const g=k==='bottom'?'x1="0" y1="0" x2="0" y2="1"':k==='top'?'x1="0" y1="1" x2="0" y2="0"':'x1="1" y1="0" x2="0" y2="0"';
 const fill=k==='all'?`fill="rgb(3,8,14)" fill-opacity="${a}"`:`fill="url(#${id})"`;
 return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${c.w}" height="${c.h}"><defs><linearGradient id="${id}" ${g}>
  <stop offset="0" stop-color="rgb(3,8,14)" stop-opacity="0"/><stop offset=".45" stop-color="rgb(3,8,14)" stop-opacity="${a*.35}"/><stop offset="1" stop-color="rgb(3,8,14)" stop-opacity="${a}"/></linearGradient></defs>
  <rect width="100%" height="100%" ${fill}/></svg>`);
}
// the page colour from fade[1] of the height down to solid at the bottom edge
function fade(c){
 const [col,y]=c.fade;
 return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${c.w}" height="${c.h}"><defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1">
  <stop offset="${y}" stop-color="${col}" stop-opacity="0"/><stop offset="1" stop-color="${col}" stop-opacity="1"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#f)"/></svg>`);
}
(async()=>{
 const lg=await logoBuf(),lm=await sharp(lg).metadata();
 for(const c of CAPS){
  if(only.length&&!only.some(w=>c.name.includes(w)))continue;
  const L=[];
  if(c.shade)L.push({input:wash(c)});
  if(c.fade)L.push({input:fade(c)});
  if(c.logo){
   const lw=Math.round(Math.min(c.w*c.logo.w,c.h*(c.logo.h||.9)*lm.width/lm.height)),lh=Math.round(lw*lm.height/lm.width);   // fits the height too
   const buf=await sharp(lg).resize(lw,lh).toBuffer();
   L.push({input:buf,left:Math.round(c.w*c.logo.cx-lw/2),top:Math.max(0,Math.min(c.h-lh,Math.round(c.h*c.logo.cy-lh/2)))});
  }
  const f=path.join(c.dir?path.join(OUT,'..',c.dir):OUT,c.name+'.png');
  await sharp(await crop(ART[c.art],c)).composite(L).png().toFile(f);
  console.log(c.name,c.w+'x'+c.h);
 }
 if(!only.length||only.some(w=>'library_logo'.includes(w))){
  // 1280x720 transparent: the logo fitted with a margin
  const lw=1200,lh=Math.round(lw*lm.height/lm.width),buf=await sharp(lg).resize(lw,lh).toBuffer();
  await sharp({create:{width:1280,height:720,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:buf,left:40,top:Math.round((720-lh)/2)}]).png().toFile(path.join(OUT,'library_logo.png'));
  console.log('library_logo 1280x720');
 }
})().catch(e=>{console.error(e);process.exit(1);});
