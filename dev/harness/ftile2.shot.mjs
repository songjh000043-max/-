import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('ftile2',async({page})=>{test.setTimeout(60000);await page.setViewportSize({width:Number(process.env.AW||1280),height:700});await H.open(page);
 for(const n of ['2학기 소화기내과 정리','순환기']){await page.locator('#main [data-action="direct-create"][data-kind="folder"]').click();await page.locator('#itemName').fill(n);await page.locator('#modalOK').click();await page.waitForTimeout(400)}
 await page.locator('#toast').evaluate(e=>e.style.display='none');await H.shot(page,'ft2');await page.locator('[data-action="layout"][data-value="list"]').click();await page.waitForTimeout(600);await H.shot(page,'ft2-list');
});
