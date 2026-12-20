import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('listcompact',async({page})=>{test.setTimeout(120000);await page.setViewportSize({width:Number(process.env.AW||1280),height:800});await H.open(page);
 const descs=['','짧은 설명','소화기내과 강정현 교수님 문족 + 강의록 강조점 정리. 2025, 2024 기출 포함하고 사진 문제는 원본 사진 그대로 넣었음. 마지막 부분은 빈칸 카드로 핵심 질환명 위주로 만들었고 단답 몇 개 추가']
 for(const [i,n] of ['간담췌','위장관','소흡 2차 문족'].entries()){await H.newDeck(page,n);if(descs[i]){const d=page.locator('#workDescription');if(await d.count())await d.fill(descs[i])}await H.basic(page,'q'+i,'a');await page.locator('[data-action="work-commit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();await page.waitForTimeout(300)}
 await page.locator('[data-action="layout"][data-value="list"]').click();await page.waitForTimeout(700);await page.locator('#toast').evaluate(e=>e.style.display='none');
 await page.evaluate(()=>scrollTo(0,300));await page.waitForTimeout(300);await H.shot(page,'list-desk');
 const rows=await page.locator('.deckgrid.library-list .decktile').evaluateAll(els=>els.map(e=>Math.round(e.getBoundingClientRect().height)));console.log('ROWS',JSON.stringify(rows));
 await page.locator('.deckgrid.library-list .decktile').nth(2).locator('.deck-description').hover();await page.waitForTimeout(500);await H.shot(page,'list-desk-hover');
});
