import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('summaryshot',async({page})=>{test.setTimeout(90000);await page.setViewportSize({width:1280,height:800});await H.open(page);await H.newDeck(page,'요약');
 await H.basic(page,'q1','a1');await H.basic(page,'q2','a2');await H.commitAndStudy(page);await page.waitForTimeout(400);
 await page.locator('[data-action="study-submit"]').click();await page.locator('[data-rating="missed"]').click();await page.waitForTimeout(300);await page.locator('[data-action="study-next"]').click().catch(()=>{});
 await page.locator('[data-action="study-submit"]').click();await page.locator('[data-rating="known"]').click();await expect(page.getByRole('heading',{name:'학습 완료!'})).toBeVisible();await page.waitForTimeout(500);await H.shot(page,'summary');
});
