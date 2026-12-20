import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('nocolor',async({page})=>{test.setTimeout(60000);await page.setViewportSize({width:1280,height:800});await H.open(page);
 await page.locator('#newFolder').click();await page.waitForTimeout(300);await page.locator('#modal').screenshot({path:H.OUT+'nc-folder-modal.png'});await page.locator('#itemName').fill('색 없는 폴더');await page.locator('#modalOK').click();await page.waitForTimeout(300);
 await H.newDeck(page,'색없음 덱');await page.waitForTimeout(300);await page.locator('.palette').first().screenshot({path:H.OUT+'nc-deck-palette.png'});
 await H.basic(page,'1','a');for(const n of [2,3,4,5,6])await H.basic(page,String(n),'a');await H.commitAndStudy(page);await page.waitForTimeout(400);
 await page.locator('.strip-row').screenshot({path:H.OUT+'nc-strip.png'});await page.locator('[data-action="study-submit"],[data-action="study-reveal"]').first().click();await page.waitForTimeout(600);
 await page.locator('.study-feedback,.study-feedback-row').first().screenshot({path:H.OUT+'nc-retry.png'}).catch(()=>{});await page.screenshot({path:H.OUT+'nc-study.png'});
 await page.locator('[data-action="study-exit"]').click();await page.waitForTimeout(400);await page.locator('[data-nav="home"],#brand').first().click();await page.waitForTimeout(400);await page.screenshot({path:H.OUT+'nc-home.png'});
});
