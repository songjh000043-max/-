import {test} from '@playwright/test';import * as H from './helpers.mjs';
test('selbar',async({page})=>{const W=+(process.env.AW||1280),Hh=+(process.env.AH||800);await page.setViewportSize({width:W,height:Hh});await H.open(page);await H.newDeck(page,'덱 A');await H.basic(page,'Q','A');
 await page.locator('[data-action="work-commit"]').click();await page.waitForTimeout(600);
 await page.locator('#main [data-action="select-mode"]').first().click();await page.waitForTimeout(400);await page.locator('.decktile input[data-select]').first().check({force:true});await page.waitForTimeout(300);
 await page.locator('.selectionbar [data-action="bulk-move"]').hover();await page.waitForTimeout(200);
 await H.shot(page,'selbar-'+W);
});
