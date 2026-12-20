import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('addtile',async({page})=>{test.setTimeout(90000);const W=Number(process.env.AW||1280);await page.setViewportSize({width:W,height:900});await H.open(page);
 await page.screenshot({path:H.OUT+'at-empty-'+W+'.png'});
 await page.locator('#newFolder').click();await page.locator('#itemName').fill('소흡 2차 강화');await page.locator('#modalOK').click();await page.waitForTimeout(400);await page.screenshot({path:H.OUT+'at-grid-'+W+'.png'});
 await page.locator('[data-action="layout"][data-value="list"]').click();await page.waitForTimeout(600);await page.screenshot({path:H.OUT+'at-list-'+W+'.png'});
 await page.locator('[data-action="layout"][data-value="grid"]').click();await page.waitForTimeout(400);await H.newDeck(page,'덱 하나');await H.basic(page,'q','a');await H.commitAndStudy(page);await page.locator('[data-action="study-exit"]').click();await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(500);await page.screenshot({path:H.OUT+'at-both-'+W+'.png'});
});
