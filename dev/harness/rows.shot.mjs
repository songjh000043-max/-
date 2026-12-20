import {test} from '@playwright/test';import {open,newDeck,shot} from './helpers.mjs';
test('rows',async({page})=>{await page.setViewportSize({width:1280,height:900});await open(page);await newDeck(page,'Rows');await page.locator('[data-action="write-cards"]').click();
 const row=page.locator('.bulk-card').first();await row.locator('[data-field="type"]').selectOption('mcq');await row.locator('[data-field="front"]').fill('다음 중 옳은 것은?');
 await row.locator('.cr-row').nth(0).locator('[data-cr-text]').fill('첫 번째 선지');await row.locator('.cr-row').nth(1).locator('[data-cr-text]').fill('두 번째 선지');await row.locator('.cr-row').nth(1).locator('[data-cr-correct]').click();
 await row.scrollIntoViewIfNeeded();await shot(page,'rows-composer');
 await row.locator('[data-action="bulk-detail"]').click();await page.waitForTimeout(400);await page.locator('.cr-field').scrollIntoViewIfNeeded();await shot(page,'rows-editor');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(300);await page.locator('.cr-field').scrollIntoViewIfNeeded();await shot(page,'rows-editor-m');});
