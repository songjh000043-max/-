import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
for(const [W,HH] of [[390,700],[1280,600]])test('mscroll'+W,async({page})=>{await page.setViewportSize({width:W,height:HH});await H.open(page);await H.newDeck(page,'스크롤');
 const opts=Array.from({length:8},(_,i)=>'선지 '+(i+1)+' 이것은 꽤 긴 선지 문장으로 줄바꿈이 생기도록 길게 씁니다 길게 길게').join('\n');
 await H.mcq(page,'다음 중 옳은 것을 모두 고르시오. '+'긴 발문 '.repeat(30),opts,'2,5,7',{explanation:'해설 '.repeat(40)});await H.commitAndStudy(page);await page.waitForTimeout(500);
 const pos=async()=>page.evaluate(()=>{const els=[document.scrollingElement,...document.querySelectorAll('.active-study *')].filter(e=>e.scrollTop>0);return els.map(e=>(e.className||e.tagName).toString().slice(0,30)+':'+Math.round(e.scrollTop)).join(' | ')||'0'});
 const last=page.locator('[data-action="study-choice"]').nth(6);await last.scrollIntoViewIfNeeded();await page.mouse.wheel(0,60);await page.waitForTimeout(300);
 for(const i of [6,4,0]){const before=await pos();const box0=await page.locator('[data-action="study-choice"]').nth(i).boundingBox();await page.locator('[data-action="study-choice"]').nth(i).click();await page.waitForTimeout(700);const box1=await page.locator('[data-action="study-choice"]').nth(i).boundingBox();console.log('W',W,'pick',i,'before',before,'after',await pos(),'y',Math.round(box0.y),'->',Math.round(box1.y))}
 await H.shot(page,'mscroll-'+W)});
