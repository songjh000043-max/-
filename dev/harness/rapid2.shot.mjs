import {test} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
test('rapid2',async({page})=>{test.setTimeout(240000);await page.setViewportSize({width:1280,height:800});await open(page);
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles('/home/claude/work/rapid/huge.json');await page.locator('#modalOK').click();await page.waitForTimeout(4000);
 await page.locator('[data-nav="home"]').click();await page.waitForTimeout(800);
 await page.locator('[data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(1500);
 const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:+(process.env.CPU||2)});
 await page.evaluate(()=>{window.__lt=[];new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:'longtask'})});
 const pos=()=>page.evaluate(()=>document.querySelector('.study-position,.study-jump-open')?.textContent.trim());
 const out=[];const t0=Date.now();
 for(let k=0;k<+(process.env.N||40);k++){const b=page.locator('.study-arrow [data-action="study-skip"],.study-arrow [data-action="study-next"]').first();const bb=await b.boundingBox();await page.mouse.click(bb.x+bb.width/2,bb.y+bb.height/2);await page.waitForTimeout(k%5===4?700:+(process.env.GAP||130));out.push((Date.now()-t0)+':'+(await pos()))}
 await page.waitForTimeout(1500);out.push('end:'+(await pos()));
 console.log(out.join(' '));console.log('LT',JSON.stringify(await page.evaluate(()=>window.__lt.filter(x=>x[1]>60))));
});
