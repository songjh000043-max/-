// 튜토리얼 전환 필름: 단계 넘어가는 순간을 짧은 간격으로 찍어 한 장에 이어 붙임 (/home/claude/shots/film-*.png). MOB=1, STEP=n (첫 학습 단계부터 n번 W/R)
import {test,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
if(process.env.MOB){const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d)}
test('film',async({page})=>{test.setTimeout(120000);if(!process.env.MOB)await page.setViewportSize({width:1280,height:800});await open(page);
 await page.locator('#guide').click();await page.locator('#tour [data-tour="start"]').click();await page.waitForTimeout(1500);
 const touch=!!process.env.MOB,tap=s=>page.locator(s).first().evaluate(e=>e.click());
 const acts=[()=>touch?tap('.study-dock [data-action="study-submit"]'):page.keyboard.press('KeyW'),()=>touch?tap('.study-dock [data-action="study-retry-card"]'):page.keyboard.press('KeyW'),()=>touch?tap('.study-dock [data-action="study-submit"]'):page.keyboard.press('KeyW'),()=>touch?tap('[data-dock="known"] [data-action="study-rate"]'):page.keyboard.press('KeyR')];
 const n=+process.env.STEP||0;for(let i=0;i<n;i++){await acts[i]();await page.waitForTimeout(1600)}
 const shots=[];await acts[n]();for(let k=0;k<14;k++){shots.push(await page.screenshot({scale:'css'}));await page.waitForTimeout(40)}
 fs.mkdirSync('/home/claude/shots/film',{recursive:true});shots.forEach((b,i)=>fs.writeFileSync('/home/claude/shots/film/'+i+'.png',b));
});
