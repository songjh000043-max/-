import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('sticky',async({page})=>{test.setTimeout(120000);await page.setViewportSize({width:1280,height:560});await H.open(page);
 for(const n of ['A','B','C','D','E']){await H.newDeck(page,n);await H.basic(page,'q'+n,'a');await page.locator('[data-action="work-commit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();await page.waitForTimeout(300)}
 await page.locator('#toast').evaluate(e=>e.style.display='none').catch(()=>{});
 await page.mouse.wheel(0,400);await page.waitForTimeout(400);await H.shot(page,'st-home');
 await page.locator('[data-action="select-mode"]').click();await page.waitForTimeout(300);await page.mouse.wheel(0,400);await page.waitForTimeout(400);await H.shot(page,'st-select');
 await page.locator('[data-action="select-mode"]').first().click();
 await page.setViewportSize({width:390,height:700});await page.waitForTimeout(300);await page.evaluate(()=>scrollTo(0,0));await page.mouse.wheel(0,500);await page.waitForTimeout(400);await H.shot(page,'st-mobile');
 await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(200);await H.shot(page,'st-mobile-top');
});
