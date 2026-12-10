'use strict';
// logo-cut.js: assets/fuzeball_logo.png (the game's and the store's logo) from the master render, without the TOTAL CONTROL strapline
//      node tools/logo-cut.js
// clears the strapline's box (each column from where the wordmark ends) and a stray spark under the F, trims, 2048 wide
// needs sharp (run `npm i` in tools/ once)
const path=require('path'),sharp=require('sharp');
const ROOT=path.resolve(__dirname,'..'),SRC=path.join(ROOT,'assets/fuzeball_render_tc_cycles_2K.png'),OUT=path.join(ROOT,'assets/fuzeball_logo.png');
const BOX={x0:1150,x1:2700,y0:1300,gap:6};   // strapline columns; a row the wordmark still covers; transparent rows that end the wordmark
const FLOOR=1560;                              // the F's corner ends at row 1543: below this only a spark
(async()=>{
 const {data,info}=await sharp(SRC).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const W=info.width,H=info.height,a=(x,y)=>data[(y*W+x)*4+3];
 for(let x=BOX.x0;x<BOX.x1;x++){
  let y=BOX.y0,run=0;
  for(;y<H&&run<BOX.gap;y++)run=a(x,y)>8?0:run+1;
  for(;y<H;y++)data[(y*W+x)*4+3]=0;
 }
 for(let y=FLOOR;y<H;y++)for(let x=0;x<W;x++)data[(y*W+x)*4+3]=0;
 const t=await sharp(data,{raw:info}).trim({threshold:1}).png().toBuffer({resolveWithObject:true});
 await sharp(t.data).resize(2048).png({compressionLevel:9}).toFile(OUT);
 console.log('wrote',path.relative(ROOT,OUT),'from a',t.info.width+'x'+t.info.height,'crop');
})();
