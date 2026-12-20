import {test} from '@playwright/test';import * as H from './helpers.mjs';
const drag=async(page,loc,i,j,touch)=>{const a=await loc.nth(i).boundingBox(),b=await loc.nth(j).boundingBox();await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:8});await page.mouse.up();await page.waitForTimeout(300)};
const bits=loc=>loc.evaluateAll(bs=>bs.map(x=>x.checked?1:0).join(''));
test('unsel',async({page})=>{await H.open(page);for(const n of ['D1','D2','D3','D4']){await H.newDeck(page,n);await H.basic(page,n+' q','a');await page.locator('[data-action="work-commit"]').click();await page.waitForTimeout(400)}
 await page.locator('[data-action="layout"][data-value="list"]').click();await page.locator('#main [data-action="select-mode"]').click();await page.waitForTimeout(400);
 const home=page.locator('.decktile input[data-select]');await drag(page,home,0,3);console.log('HOME sel',await bits(home));await page.waitForTimeout(300);await drag(page,home,1,2);console.log('HOME unsel',await bits(home));
 await page.locator('#main [data-action="select-mode"]').first().click();await page.waitForTimeout(300);await page.locator('.decktile [data-action="open-deck"]').first().click();await page.waitForTimeout(400);
 for(const n of ['x','y','z'])await H.basic(page,n,'a');await page.locator('[data-action="select-mode"]').first().click();await page.waitForTimeout(400);
 const tg=page.locator('.work-target input[data-select="card"]');await tg.nth(0).scrollIntoViewIfNeeded();await page.evaluate(()=>scrollBy(0,150));await page.waitForTimeout(200);await drag(page,tg,0,3);console.log('TARGET sel',await bits(tg));await drag(page,tg,1,2);console.log('TARGET unsel',await bits(tg));
 await page.locator('[data-action="work-copy"]').first().click();await page.waitForTimeout(300);await page.locator('[data-action="shelf-deck"]').first().click();await page.waitForTimeout(300);
 const sh=page.locator('.shelf-tree input[data-copy-id]');console.log('SHELF n',await sh.count());});
