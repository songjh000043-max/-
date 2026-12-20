import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
async function frames(page,name,times){await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await page.evaluate(()=>{window.__a=document.getAnimations();window.__a.forEach(a=>a.pause())});
 for(const t of times){await page.evaluate(t=>window.__a.forEach(a=>{a.currentTime=t}),t);await page.screenshot({path:H.OUT+name+'-'+String(t).padStart(3,'0')+'.png'})}await page.evaluate(()=>window.__a.forEach(a=>a.play()))}
test('jumpfly',async({page})=>{test.setTimeout(120000);await page.setViewportSize({width:Number(process.env.AW||1280),height:800});await H.open(page);await H.newDeck(page,'jf');
 await page.locator('[data-action="attach-file"]').click();await page.locator('#workFile').setInputFiles({name:'j.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(Array.from({length:22},(_,i)=>({front:'문제 '+(i+1)+' 내용입니다',back:'답 '+(i+1)}))))});await page.waitForTimeout(300);
 await H.commitAndStudy(page);await page.waitForTimeout(400);
 for(let i=0;i<8;i++){await page.locator('[data-action="study-submit"]').click({timeout:4000});await page.locator('[data-rating="'+(i%3?'missed':'known')+'"]').click({timeout:4000});await page.waitForTimeout(250)}
 await page.waitForTimeout(400);await H.shot(page,'jf-before');
 const click=page.locator('.strip-row .study-jump-open').evaluate(e=>e.click());await frames(page,'jf-open',[0,120,240,380,560]);await page.waitForTimeout(800);await H.shot(page,'jf-opened');
 await page.locator('.jump-close').evaluate(e=>e.click());await frames(page,'jf-close',[0,100,200,320]);await page.waitForTimeout(800);await H.shot(page,'jf-closed');
});
