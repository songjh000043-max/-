import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('striphover',async({page})=>{test.setTimeout(60000);await page.setViewportSize({width:900,height:600});await H.open(page);await H.newDeck(page,'h');
 for(const q of ['a','b','c'])await H.basic(page,q,'x');await H.commitAndStudy(page);await page.waitForTimeout(400);
 await page.locator('[data-action="study-submit"]').click();await page.locator('[data-rating="missed"]').click();await page.waitForTimeout(600);
 const cells=page.locator('.cs-cell');const col=async i=>cells.nth(i).evaluate(e=>getComputedStyle(e).backgroundColor+' '+getComputedStyle(e).opacity+' '+getComputedStyle(e).filter);
 const before=[await col(0),await col(2)];await cells.nth(0).hover();await page.waitForTimeout(300);const h0=await col(0);await cells.nth(2).hover();await page.waitForTimeout(300);const h2=await col(2);
 console.log('HV',JSON.stringify({before,h0,h2}));await page.screenshot({path:H.OUT+'striphover.png',clip:{x:200,y:60,width:500,height:120}});
});
