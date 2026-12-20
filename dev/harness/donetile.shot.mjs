import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
for(const [v,w,h] of [['desk',1280,800],['mob',390,844]])test('donetile '+v,async({page})=>{await page.setViewportSize({width:w,height:h});await H.open(page);
 await H.newDeck(page,'다 한 덱');await H.basic(page,'Q','A');await H.commitAndStudy(page);await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await page.waitForTimeout(500);await page.locator('[data-action="study-exit"]').click();
 if(w<851)await page.locator('#menu').click().catch(()=>{});await page.locator('[data-nav="home"]').first().click().catch(()=>{});await page.waitForTimeout(300);
 await H.newDeck(page,'남은 덱');await H.basic(page,'Q1','A');await H.basic(page,'Q2','A');await page.locator('[data-action="work-commit"]').click();await page.waitForTimeout(600);
 await page.locator('#toast').evaluate(el=>el.hidden=true).catch(()=>{});await page.locator('.deckgrid').screenshot({path:H.OUT+'done-grid-'+v+'.png'});
 await page.locator('[data-action="layout"][data-value="list"]').click();await page.waitForTimeout(500);await page.locator('.deckgrid').screenshot({path:H.OUT+'done-list-'+v+'.png'})});
