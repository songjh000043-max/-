import {test} from '@playwright/test';import * as H from './helpers.mjs';
for(const [n,w,h] of [['desk',1280,800],['mobile',390,844]])test('empty '+n,async({page})=>{await page.setViewportSize({width:w,height:h});await H.open(page);await H.shot(page,'empty-'+n+'-grid');
 await page.locator('[data-action="layout"][data-value="list"]').click();await page.waitForTimeout(400);await H.shot(page,'empty-'+n+'-list');
 await page.locator('[data-action="empty-create"][data-kind="folder"]').click();await page.waitForTimeout(500);await H.shot(page,'empty-'+n+'-afterfolder');
});
