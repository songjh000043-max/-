import {test} from '@playwright/test';
import {open} from './helpers.mjs';
test('shrink',async({page})=>{await open(page);
 const r=await page.evaluate(async()=>{const E=await import('/v2/editor.mjs');const c=document.createElement('canvas');c.width=4000;c.height=3000;const g=c.getContext('2d');for(let i=0;i<4000;i+=7){g.fillStyle='hsl('+(i%360)+',70%,'+(30+i%50)+'%)';g.fillRect(i,(i*13)%3000,90,400)}
  const blob=await new Promise(ok=>c.toBlob(ok,'image/png'));const f=new File([blob],'a.png',{type:'image/png'});const out=await E.readImage(f);const im=new Image();im.src=out;await im.decode();
  const small=new File([await new Promise(ok=>{const s=document.createElement('canvas');s.width=s.height=50;s.toBlob(ok,'image/png')})],'b.png',{type:'image/png'});const o2=await E.readImage(small);
  return{inKB:Math.round(f.size/1024),outKB:Math.round(out.length*.75/1024),w:im.naturalWidth,h:im.naturalHeight,type:out.slice(5,15),smallKept:o2.startsWith('data:image/png')}});
 console.log(JSON.stringify(r))});
