import {test} from '@playwright/test';import {open} from './helpers.mjs';
test('rate',async({page})=>{test.setTimeout(240000);await page.setViewportSize({width:+(process.env.AW||1280),height:+(process.env.AH||800)});await open(page);
 await page.locator('[data-nav="settings"]').click().catch(async()=>{await page.locator('#menu').click();await page.locator('[data-nav="settings"]').click()});await page.locator('#backupFile').setInputFiles('/home/claude/work/rapid/huge.json');await page.locator('#modalOK').click();await page.waitForTimeout(4000);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(800);
 await page.locator('[data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(1500);
 await page.evaluate(()=>{window.__lt=[];window.__fr=[];let last=performance.now();const f=t=>{if(window.__t0)window.__fr.push([Math.round(t-window.__t0),Math.round(t-last)]);last=t;requestAnimationFrame(f)};requestAnimationFrame(f);new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt.push([Math.round(e.startTime-(window.__t0||0)),Math.round(e.duration)])}).observe({type:'longtask'})});
 for(let r=0;r<4;r++){await page.evaluate(()=>{window.__lt=[];window.__fr=[];window.__t0=performance.now();document.querySelector('[data-action="study-submit"],[data-action="study-reveal"]')?.click()});await page.waitForTimeout(500);
  await page.evaluate(()=>{window.__lt=[];window.__fr=[];window.__t0=performance.now();document.querySelector('.dock-item [data-action="study-rate"][data-rating="'+(Math.random()<.5?'known':'missed')+'"]').click()});await page.waitForTimeout(1200);
  console.log('LT',JSON.stringify(await page.evaluate(()=>window.__lt)),'bigframes',JSON.stringify(await page.evaluate(()=>window.__fr.filter(f=>f[1]>40))))}
});
