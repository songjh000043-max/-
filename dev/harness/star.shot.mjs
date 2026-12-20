import {test} from '@playwright/test';import {open} from './helpers.mjs';
test('star',async({page})=>{test.setTimeout(240000);await page.setViewportSize({width:1280,height:800});await open(page);
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles('/home/claude/work/rapid/huge.json');await page.locator('#modalOK').click();await page.waitForTimeout(5000);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(1500);
 await page.evaluate(()=>{window.__lt=[];new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt.push([Math.round(e.startTime-(window.__t0||0)),Math.round(e.duration)])}).observe({type:'longtask'})});
 for(let r=0;r<4;r++){await page.evaluate(()=>{window.__lt=[];window.__t0=performance.now();document.querySelector('.decktile [data-action="star"]').click()});await page.waitForTimeout(1500);console.log('star LT',JSON.stringify(await page.evaluate(()=>window.__lt)))}
});
