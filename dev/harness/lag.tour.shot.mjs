// 튜토리얼 가이드 지연 측정: 프레임마다 링 위치와 실제 버튼(정답 보기/다시 풀기/암기 완료/해설 바) 위치를 비교. MOB=1
import {test,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
if(process.env.MOB){const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d)}
test('lagtour',async({page})=>{test.setTimeout(120000);if(!process.env.MOB)await page.setViewportSize({width:1280,height:800});await open(page);
 await page.locator('#guide').click();await page.locator('#tour [data-tour="start"]').click();await page.waitForTimeout(1500);
 await page.evaluate(()=>{window.__tl=[];const R=e=>{if(!e)return null;const r=e.getBoundingClientRect();return r.width?[r.x,r.y,r.width,r.height].map(Math.round):null};
  const f=()=>{const ring=document.querySelector('#tour .tour-ring'),hole=document.querySelector('#tour .tour-hole');const c=a=>R(document.querySelector('.active-study:not(.swipe-peek-stage) '+a)?.closest('.study-control'));
   window.__tl.push({t:Math.round(performance.now()),title:document.querySelector('#tour .tour-tip h3')?.textContent,veil:document.querySelector('#tour').classList.contains('veiled'),ring:getComputedStyle(ring).display==='none'?null:R(ring),hole:R(hole),sub:c('[data-action="study-submit"]'),retry:c('[data-action="study-retry-card"]'),known:c('[data-dock="known"] [data-action="study-rate"]'),missed:c('[data-dock="missed"] [data-action="study-rate"]'),bar:R(document.querySelector('.sx-split'))});requestAnimationFrame(f)};requestAnimationFrame(f)});
 const touch=!!process.env.MOB,tap=s=>page.locator(s).first().evaluate(e=>e.click());
 const W=()=>touch?tap('.study-dock :is([data-action="study-submit"],[data-action="study-retry-card"])'):page.keyboard.press('KeyW');
 const seq=[W,W,W,()=>touch?tap('[data-dock="known"] [data-action="study-rate"]'):page.keyboard.press('KeyR'),()=>page.locator('.active-study .choice').first().click(),()=>page.keyboard.press('KeyF'),()=>page.keyboard.press('KeyF')];
 for(const a of seq){await a();await page.waitForTimeout(1300)}
 const tl=await page.evaluate(()=>window.__tl);fs.writeFileSync('/home/claude/shots/lagtour.json',JSON.stringify(tl));
});
