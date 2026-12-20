import {test} from '@playwright/test';import * as H from './helpers.mjs';
for(const [n,w,h] of [['desk',1280,560],['mobile',390,700]])test('scrollpick '+n,async({page})=>{await page.setViewportSize({width:w,height:h});await H.open(page);await H.newDeck(page,'s');
 const opts=Array.from({length:9},(_,i)=>'선지 '+(i+1)+' 길게 써서 여러 줄이 되도록 만드는 선지 문장입니다 '+'가나다라 '.repeat(6)).join('\n');
 await H.mcq(page,'다중 정답 문제: 옳은 것을 모두 고르시오. '+'긴 발문 '.repeat(30),opts,'2, 7');await H.commitAndStudy(page);await page.waitForTimeout(500);
 const sc=()=>page.evaluate(()=>{const els=['.study-question-body','.photo-mcq-options','.active-study>.question'].map(s=>document.querySelector(s)).filter(Boolean);return {win:scrollY,els:els.map(e=>e.className.split(' ')[0]+':'+e.scrollTop+'/'+(e.scrollHeight-e.clientHeight))}});
 console.log(n,'start',JSON.stringify(await sc()));
 await page.locator('[data-action="study-choice"]').nth(6).scrollIntoViewIfNeeded();console.log(n,'scrolled',JSON.stringify(await sc()));
 await page.locator('[data-action="study-choice"]').nth(6).click();await page.waitForTimeout(400);console.log(n,'after click',JSON.stringify(await sc()));await H.shot(page,'sp-'+n);
});
