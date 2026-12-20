import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('mscroll2',async({page})=>{await page.setViewportSize({width:+(process.env.AW||1280),height:+(process.env.AH||600)});await H.open(page);await H.newDeck(page,'스크롤');
 const opts=Array.from({length:8},(_,i)=>'선지 '+(i+1)+' 이것은 꽤 긴 선지 문장으로 줄바꿈이 생기도록 길게 씁니다 길게 길게').join('\n');
 await H.mcq(page,'다음 중 옳은 것을 모두 고르시오. '+'긴 발문 '.repeat(30),opts,'2,5,7',{explanation:'해설 '.repeat(40)});await H.commitAndStudy(page);await page.waitForTimeout(500);
 await page.locator('[data-action="study-choice"]').nth(6).scrollIntoViewIfNeeded();await page.mouse.wheel(0,60);await page.waitForTimeout(300);
 for(const i of [6,4]){await page.locator('[data-action="study-choice"]').nth(i).click();await page.waitForTimeout(300)}
 await page.evaluate(()=>{window.__log=[];const t0=performance.now();const tick=()=>{const el=document.querySelector('.active-study .choice[data-index="0"]'),b=document.querySelector('.study-question-body');if(el)window.__log.push(Math.round(performance.now()-t0)+':'+Math.round(el.getBoundingClientRect().top)+'/'+(b?Math.round(b.scrollTop)+'/'+b.clientWidth:'-'));if(performance.now()-t0<1000)requestAnimationFrame(tick)};requestAnimationFrame(tick)});
 const top0=await page.locator('[data-action="study-choice"][data-index="0"]').evaluate(e=>Math.round(e.getBoundingClientRect().top));
 page.on('console',m=>m.text().startsWith('DBG')&&console.log(m.text()));await page.locator('[data-action="study-choice"][data-index="0"]').click();await page.waitForTimeout(1100);console.log('TOP0',top0,'LOG',(await page.evaluate(()=>window.__log)).join(' '))});
