import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('stuckcreate',async({page})=>{test.setTimeout(90000);const W=Number(process.env.AW||1280);await page.setViewportSize({width:W,height:520});await H.open(page);
 await page.evaluate(()=>{});for(let i=0;i<14;i++){await page.locator('#newFolder').click();await page.locator('#itemName').fill('폴더 '+i);await page.locator('#modalOK').click();await page.waitForTimeout(200)}
 await page.evaluate(()=>scrollTo(0,500));await page.waitForTimeout(500);await page.screenshot({path:H.OUT+'sc-'+W+'.png'});
 const b=page.locator('[data-action="sticky-create"][data-kind="folder"]');await expect(b).toBeVisible();await b.click();await page.waitForTimeout(400);await page.screenshot({path:H.OUT+'sc-modal-'+W+'.png'});
});
