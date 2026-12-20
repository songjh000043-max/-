import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('mscroll3',async({page})=>{await page.setViewportSize({width:+(process.env.AW||1280),height:+(process.env.AH||600)});await H.open(page);await H.newDeck(page,'스크롤');
 const opts=Array.from({length:8},(_,i)=>'선지 '+(i+1)+' 이것은 꽤 긴 선지 문장으로 줄바꿈이 생기도록 길게 씁니다 길게 길게').join('\n');
 await H.mcq(page,'다음 중 옳은 것을 모두 고르시오. '+'긴 발문 '.repeat(30),opts,'2,5,7',{explanation:'해설 '.repeat(40)});await H.commitAndStudy(page);await page.waitForTimeout(500);
 await page.locator('[data-action="study-choice"]').nth(6).scrollIntoViewIfNeeded();await page.mouse.wheel(0,60);await page.waitForTimeout(300);
 for(const i of [6,4]){await page.locator('[data-action="study-choice"]').nth(i).click();await page.waitForTimeout(300)}
 const info=()=>page.evaluate(()=>{const el=document.querySelector('.active-study .choice[data-index="0"]');const out=['top '+Math.round(el.getBoundingClientRect().top)+' winY '+scrollY];for(let p=el.parentElement;p;p=p.parentElement)if(p.scrollHeight>p.clientHeight+1)out.push((p.className||p.tagName).toString().slice(0,40)+' st='+Math.round(p.scrollTop)+' max='+(p.scrollHeight-p.clientHeight)+' ov='+getComputedStyle(p).overflowY);return out.join(' | ')});
 page.on('console',m=>m.text().startsWith('DBG')&&console.log(m.text()));console.log('BEFORE',await info());await page.locator('[data-action="study-choice"][data-index="0"]').evaluate(e=>e.click());await page.waitForTimeout(1200);console.log('AFTER',await info());await H.shot(page,'mscroll3-'+(process.env.AW||1280))});
