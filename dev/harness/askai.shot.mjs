import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('askai',async({page})=>{test.setTimeout(60000);const W=Number(process.env.AW||1280);await page.setViewportSize({width:W,height:800});await H.open(page);
 await H.newDeck(page,'ai');await H.mcq(page,'질문','A\nB','1');await H.commitAndStudy(page);await page.waitForTimeout(400);await page.locator('.study-card-head').screenshot({path:H.OUT+'askai-head-'+W+'.png'});
 await page.locator('[data-action="study-share"]').click();await page.waitForTimeout(400);await page.locator('#modal').screenshot({path:H.OUT+'askai-share-'+W+'.png'});await page.keyboard.press('Escape');
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.waitForTimeout(500);await page.locator('.panel:has(.ai-target)').screenshot({path:H.OUT+'askai-set-'+W+'.png'});
});
