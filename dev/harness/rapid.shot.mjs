import {test,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
const Q='.active-study>.study-stage:not(.swipe-peek-stage)>.question';
test('rapid',async({page})=>{test.setTimeout(180000);await open(page);
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:fs.readFileSync('/home/claude/tools/big2.json')});await page.locator('#modalOK').click();await page.waitForTimeout(1200);
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="home"]').click();await page.waitForTimeout(400);
 await page.locator('[data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(1200);
 const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 const pos=()=>page.locator('.study-jump-open').first().innerText();
 await page.evaluate(()=>{window.__fr=[];let last=performance.now();const f=t=>{window.__fr.push(t-last);last=t;requestAnimationFrame(f)};requestAnimationFrame(f)});
 // 1) four quick taps on ›
 const b=await page.locator('.study-arrow [data-action="study-next"],.study-arrow [data-action="study-skip"]').first().boundingBox();
 const p0=await pos();for(let i=0;i<5;i++){await page.mouse.click(b.x+b.width/2,b.y+b.height/2);await page.waitForTimeout(120)}await page.waitForTimeout(2500);console.log('taps',p0,'->',await pos());
 // 2) three quick flicks
 const flick=()=>page.evaluate(async Q=>{const q=document.querySelector(Q);const mk=(x,y)=>new Touch({identifier:1,target:q,clientX:x,clientY:y});q.dispatchEvent(new TouchEvent('touchstart',{touches:[mk(320,300)],changedTouches:[mk(320,300)],bubbles:true,cancelable:true}));for(let i=1;i<=4;i++){await new Promise(r=>setTimeout(r,16));q.dispatchEvent(new TouchEvent('touchmove',{touches:[mk(320-60*i,302)],changedTouches:[mk(320-60*i,302)],bubbles:true,cancelable:true}))}q.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[mk(80,302)],bubbles:true}))},Q);
 const p1=await pos();const t0=Date.now();let n=0;while(n<3&&Date.now()-t0<4000){const before=await pos();await flick();for(let k=0;k<40&&(await pos())===before;k++)await page.waitForTimeout(25);n++}console.log('flicks',p1,'->',await pos(),'in',Date.now()-t0,'ms');
 // 3) rate known -> slides on
 await page.waitForTimeout(600);const cls=await page.locator(Q).getAttribute('class');if(cls.includes('mcq'))await page.locator(Q+' .choice').filter({hasNotText:'Altemeier'}).first().evaluate(e=>e.click());else await page.locator('[data-action="study-reveal"],[data-action="study-submit"],[data-action="cloze-all"]').first().evaluate(e=>e.click());await page.waitForTimeout(600);
 const p2=await pos();await page.evaluate(()=>window.__fr=[]);await page.locator('[data-rating="known"]').first().evaluate(e=>e.click());await page.waitForTimeout(150);const mid=await page.evaluate(()=>!!document.querySelector('.swipe-peek-stage')&&getComputedStyle(document.querySelector('.active-study>.study-stage>.question')).transform);await page.waitForTimeout(1200);
 const fr=await page.evaluate(()=>window.__fr);console.log('rate',p2,'->',await pos(),'slide mid',mid,'maxframe',Math.round(Math.max(...fr)));
 console.log('known stored',await page.evaluate(()=>0));
});
