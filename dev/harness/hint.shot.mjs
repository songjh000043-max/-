import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('hint',async({page})=>{test.setTimeout(60000);await page.setViewportSize({width:1280,height:800});await H.open(page);await H.newDeck(page,'hint');await H.basic(page,'q','a');await H.commitAndStudy(page);await page.waitForTimeout(300);
 await page.locator('[data-action="study-submit"],[data-action="study-reveal"]').first().click();await page.waitForTimeout(1300);await page.locator('.study-dock').screenshot({path:H.OUT+'hint-a.png'});
 await page.locator('.dock-item[data-dock="retry"]').hover();await page.waitForTimeout(400);await page.locator('.study-dock').screenshot({path:H.OUT+'hint-b.png'});
});
