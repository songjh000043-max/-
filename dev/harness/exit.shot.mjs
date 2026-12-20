import {test} from '@playwright/test';import {open} from './helpers.mjs';
test('exit',async({page})=>{test.setTimeout(240000);await page.setViewportSize({width:1280,height:800});await open(page);
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles('/home/claude/work/rapid/huge.json');await page.locator('#modalOK').click();await page.waitForTimeout(4000);
 await page.locator('[data-nav="home"]').click();await page.waitForTimeout(800);
 for(let r=0;r<3;r++){await page.locator('[data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(1500);
 await page.evaluate(()=>{window.__lt=[];new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt.push([Math.round(e.startTime-window.__t0),Math.round(e.duration)])}).observe({type:'longtask'});window.__t0=performance.now()});
 const t=await page.evaluate(()=>new Promise(res=>{const t0=performance.now();window.__t0=t0;document.querySelector('[data-action="study-exit"]').click();const chk=()=>{if(document.querySelector('.decktile')&&!document.querySelector('.active-study'))res(Math.round(performance.now()-t0));else requestAnimationFrame(chk)};chk()}));
 await page.waitForTimeout(1200);console.log('exit→home',t,'ms LT',JSON.stringify(await page.evaluate(()=>window.__lt)))}
});
