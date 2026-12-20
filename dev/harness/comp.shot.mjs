import {test} from '@playwright/test';import {open,newDeck,basic} from './helpers.mjs';
test('comp',async({page})=>{await page.emulateMedia({reducedMotion:'no-preference'});await open(page);await newDeck(page,'D');
for(let i=0;i<4;i++)await basic(page,'Q'+i,'A'+i);
await page.waitForTimeout(500);
for(const mode of ['top','scrolled']){
await page.locator('[data-action="write-cards"]').click();await page.waitForTimeout(700);
if(mode==='top')await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(200);
await page.evaluate(()=>{window.__log=[];const t0=performance.now();const tick=()=>{const c=document.querySelector('#inlineComposer'),p=document.querySelector('[data-group="card"]'),r=document.querySelector('.cardrow');window.__log.push([Math.round(performance.now()-t0),c?Math.round(c.getBoundingClientRect().height):-1,p?Math.round(p.getBoundingClientRect().top):-1,r?Math.round(r.getBoundingClientRect().top):-1,Math.round(scrollY)]);if(performance.now()-t0<900)requestAnimationFrame(tick)};requestAnimationFrame(tick)});
await page.locator('[data-action="write-cards"]').click();await page.waitForTimeout(1000);
console.log(mode,JSON.stringify(await page.evaluate(()=>window.__log)));}
});
