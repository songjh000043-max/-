import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('descnl',async({page})=>{test.setTimeout(120000);await page.setViewportSize({width:Number(process.env.AW||1280),height:800});await H.open(page);
 const descs=['','한 줄 설명','첫째 줄\n둘째 줄','강정현 교수님 문족\n2025, 2024 기출 포함\n사진 문제는 원본 그대로\n마지막은 빈칸 카드']
 for(const [i,n] of ['간담췌','위장관','소화기','소흡 2차 문족'].entries()){await H.newDeck(page,n);if(descs[i])await page.locator('#workDescription').fill(descs[i]);await H.basic(page,'q'+i,'a');await page.locator('[data-action="work-commit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();await page.waitForTimeout(300)}
 await page.locator('#toast').evaluate(e=>e.style.display='none');await page.evaluate(()=>scrollTo(0,280));await page.waitForTimeout(300);await H.shot(page,'dn-grid');
 await page.locator('.decktile').nth(3).locator('.deck-description').hover();await page.waitForTimeout(500);await H.shot(page,'dn-grid-hover');
 await page.locator('[data-action="layout"][data-value="list"]').click();await page.waitForTimeout(800);await page.mouse.move(5,700);await page.evaluate(()=>scrollTo(0,280));await page.waitForTimeout(300);await H.shot(page,'dn-list');
 console.log('ROWS',JSON.stringify(await page.locator('.deckgrid.library-list .decktile').evaluateAll(els=>els.map(e=>Math.round(e.getBoundingClientRect().height)))));
});
