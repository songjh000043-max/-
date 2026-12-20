import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('ftile',async({page})=>{test.setTimeout(60000);await page.setViewportSize({width:1280,height:700});await H.open(page);
 await page.locator('#main [data-action="direct-create"][data-kind="folder"]').click();await page.locator('#itemName').fill('2학기 소화기');await page.locator('#modalOK').click();await page.locator('.foldertile .folder-open').click();await page.waitForTimeout(300);await H.newDeck(page,'d');await H.basic(page,'q','a');await page.locator('[data-action="work-commit"]').click();await page.waitForTimeout(800);await H.shot(page,'ftile');
 await page.locator('#toast').evaluate(e=>e.style.display='none');await H.shot(page,'ftile-in');await page.locator('[data-action="reset-folder"]').click().catch(()=>{});await page.waitForTimeout(400);await H.shot(page,'ftile-confirm');
});
