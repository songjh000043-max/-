import {test,expect} from '@playwright/test';import {URL,OUT} from './helpers.mjs';
const AW=+process.env.AW||1280,AH=+process.env.AH||800;
test('dm',async({page})=>{await page.setViewportSize({width:AW,height:AH});await page.goto(URL);await expect(page.locator('#main h1')).toHaveText('홈');
 await page.locator('#newDeck').click();await page.locator('.deck-menu [data-action="deck-attach"]').click();await page.waitForTimeout(500);await page.screenshot({path:OUT+'dm-dlg-'+AW+'.png'});
 await page.waitForTimeout(10);await page.locator('#aiDeckName').fill('간담췌 AI');await page.locator('#aiPaste').fill('네\n```json\n[{"front":"Q1","back":"A1"},{"front":"Q2","back":"A2"}]\n```');await page.locator('#modal [data-action="ai-paste-go"]').click();
 await expect(page.locator('#modal')).not.toBeVisible();await page.waitForTimeout(500);await page.screenshot({path:OUT+'dm-done-'+AW+'.png'});
});
