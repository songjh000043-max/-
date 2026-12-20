// 튜토리얼 움직임 기록: 프레임마다 밝은 칸·링·말풍선 위치를 재서 한 프레임에 크게 튄 곳을 찾음. MOB=1
import {test,expect,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
if(process.env.MOB){const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d)}
test('anim',async({page})=>{test.setTimeout(120000);if(!process.env.MOB)await page.setViewportSize({width:1280,height:800});await open(page);
 await page.locator('#guide').click();await page.locator('#tour [data-tour="start"]').click();await page.waitForTimeout(800);
 await page.evaluate(()=>{window.__tl=[];const q=s=>{const e=document.querySelector(s);if(!e||getComputedStyle(e).display==='none')return null;const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)};const f=()=>{window.__tl.push({t:performance.now(),h:q('#tour .tour-hole'),r:q('#tour .tour-ring'),p:q('#tour .tour-tip'),title:document.querySelector('#tour .tour-tip h3')?.textContent});requestAnimationFrame(f)};requestAnimationFrame(f)});
 const touch=!!process.env.MOB,tap=s=>page.locator(s).first().evaluate(e=>e.click());
 const W=()=>touch?tap('.study-dock [data-action="study-submit"],.study-dock [data-action="study-retry-card"]'):page.keyboard.press('KeyW'),R=()=>touch?tap('[data-dock="known"] [data-action="study-rate"]'):page.keyboard.press('KeyR');
 for(const a of [W,W,W,R])  {await a();await page.waitForTimeout(1400)}
 await tap('.active-study>.study-stage:not(.swipe-peek-stage)>.question [data-action="study-choice"]');await page.waitForTimeout(1500);
 const tl=await page.evaluate(()=>window.__tl);let worst={h:0,r:0,p:0},big=[];
 for(let i=1;i<tl.length;i++)for(const k of ['h','r','p']){const a=tl[i-1][k],b=tl[i][k];if(!a||!b)continue;const d=Math.max(...a.map((v,j)=>Math.abs(v-b[j])));if(d>worst[k])worst[k]=d;if(d>50)big.push(k+' '+d+' @'+tl[i].title)}
 console.log('frames',tl.length,'worst',JSON.stringify(worst),'big',big.slice(0,10).join(' | '));
});
