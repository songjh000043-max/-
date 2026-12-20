import {test} from '@playwright/test';import {open} from './helpers.mjs';
test('enc2',async({page})=>{test.setTimeout(240000);await page.setViewportSize({width:1280,height:800});await open(page);
 await page.evaluate(()=>{const i=document.createElement('input');i.type='file';i.id='xf';document.body.append(i)});await page.locator('#xf').setInputFiles('/home/claude/work/rapid/huge.json');
 const r=await page.evaluate(async()=>{const M=await import('./model.mjs');const state=M.normalizeLibrary(JSON.parse(await document.getElementById('xf').files[0].text()));const out={};
  let t=performance.now();const c=structuredClone(state);out.structuredClone=performance.now()-t;
  t=performance.now();M.validate(state);out.validate=performance.now()-t;
  const db=await new Promise(r=>{const q=indexedDB.open('xx-test',1);q.onupgradeneeded=()=>q.result.createObjectStore('s');q.onsuccess=()=>r(q.result)});
  for(let k=0;k<3;k++){t=performance.now();const tx=db.transaction('s','readwrite');tx.objectStore('s').put({state,dirty:true},'k');const sync=performance.now()-t;await new Promise(r=>tx.oncomplete=r);out['idb'+k]=[Math.round(sync),Math.round(performance.now()-t)]}
  return out});
 console.log(JSON.stringify(r));
});
