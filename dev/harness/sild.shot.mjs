import {test} from '@playwright/test';import {open} from './helpers.mjs';
test('sild',async({page})=>{await open(page);
 const r=await page.evaluate(async()=>{const mk=(bg,W,H)=>{const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');if(bg){g.fillStyle=bg;g.fillRect(0,0,W,H)}g.fillStyle='#c33';g.beginPath();g.moveTo(W/2,H*.13);g.lineTo(W*.82,H*.87);g.lineTo(W*.18,H*.87);g.fill();return c.toDataURL('image/png')};
  const out=[];for(const [W,H] of [[800,600],[2400,1800]]){const src=mk('#fafafa',W,H);const im=new Image();im.src=src;await im.decode();const c=document.createElement('canvas');const k=Math.min(1,1600/Math.max(W,H));c.width=Math.round(W*k);c.height=Math.round(H*k);const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,c.width,c.height);const d=g.getImageData(0,0,c.width,c.height).data;out.push([W,src.length,d[3],d[0],d[(c.width*c.height-1)*4+3]])}return out});console.log(JSON.stringify(r));
});
