import {test,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
test('nav',async({page})=>{test.setTimeout(180000);await open(page);
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:fs.readFileSync('/home/claude/tools/big2.json')});await page.locator('#modalOK').click();await page.waitForTimeout(1200);
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="home"]').click();await page.waitForTimeout(400);
 await page.locator('[data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(1200);
 const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:+(process.env.CPU||4)});
 await page.evaluate(()=>{window.__lt=[];window.__fr=[];let last=performance.now();const f=t=>{window.__fr.push([Math.round(t),Math.round(t-last)]);last=t;requestAnimationFrame(f)};requestAnimationFrame(f);new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:'longtask'})});
 const mode=process.env.MODE||'click';
 for(let k=0;k<6;k++){const typ=(await page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question').getAttribute('class')).match(/study-type-\w+/)[0]+((await page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question img').count())?'+img':'');
  const prof=k===4;if(prof){await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:200});await cdp.send('Profiler.start');await cdp.send('Tracing.start',{categories:'devtools.timeline,disabled-by-default-devtools.timeline',transferMode:'ReturnAsStream'}).catch(()=>{})}
  const t0=await page.evaluate(()=>performance.now());
  if(mode==='click'){const b=await page.locator('.study-arrow [data-action="study-next"],.study-arrow [data-action="study-skip"]').first().boundingBox();await page.mouse.click(b.x+b.width/2,b.y+b.height/2)}
  await page.waitForTimeout(900);if(prof){const {profile}=await cdp.send('Profiler.stop');fs.writeFileSync('/home/claude/nav.cpuprofile',JSON.stringify(profile))}
  const r=await page.evaluate(t0=>{const fr=window.__fr.filter(x=>x[0]>=t0);const lt=window.__lt.filter(x=>x[0]>=t0);return {max:Math.max(...fr.map(x=>x[1])),long:fr.filter(x=>x[1]>40).map(x=>(x[0]-Math.round(t0))+':'+x[1]).join(' '),lt:lt.map(x=>(x[0]-Math.round(t0))+':'+x[1]).join(' ')}},t0);
  console.log('from',typ,'maxframe',r.max,'| long frames',r.long,'| longtasks',r.lt)}
});
