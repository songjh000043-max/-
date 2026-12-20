import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('reorder-after-add',async({page})=>{test.setTimeout(150000);await page.setViewportSize({width:1400,height:900});await H.open(page);
 await H.newDeck(page,'B덱');for(const t of ['B1','B2','B3'])await H.basic(page,t,'x');await page.locator('[data-action="work-commit"]').click();await page.waitForTimeout(500);
 await H.newDeck(page,'A덱');for(const t of ['A1','A2'])await H.basic(page,t,'y');
 await page.locator('[data-action="work-copy"]').click();await page.waitForTimeout(500);await page.locator('[data-action="shelf-deck"]').first().click();await page.waitForTimeout(200);
 for(const t of ['B1','B2'])await page.locator('[data-source-row]').filter({hasText:t}).locator('input[data-copy-id]').check();
 {const src=page.locator('[data-source-row]').filter({hasText:'B1'}).locator('[data-transfer-kind=source]'),sb=await src.boundingBox(),tgt=await page.locator('.work-target [data-item-kind=card]').nth(1).boundingBox();await page.mouse.move(sb.x+sb.width/2,sb.y+sb.height/2);await page.mouse.down();await page.mouse.move(sb.x-20,sb.y,{steps:4});await page.mouse.move(tgt.x+100,tgt.y+tgt.height-4,{steps:12});await page.mouse.up();await page.waitForTimeout(800)}
 const order=()=>page.locator('.work-target [data-item-kind=card] h3').allTextContents();console.log('after add',JSON.stringify(await order()));
 const rows=page.locator('.work-target [data-item-kind=card]');const g=rows.nth(2).locator('[data-drag-kind=card]');const gb=await g.boundingBox(),last=await rows.nth(3).boundingBox();
 await page.mouse.move(gb.x+gb.width/2,gb.y+gb.height/2);await page.mouse.down();await page.mouse.move(gb.x+5,gb.y+20,{steps:4});await page.mouse.move(gb.x+5,last.y+last.height-5,{steps:10});await page.mouse.up();await page.waitForTimeout(600);
 console.log('after drag1',JSON.stringify(await order()));
 const g2=rows.nth(0).locator('[data-drag-kind=card]'),b2=await g2.boundingBox(),last2=await rows.nth(3).boundingBox();
 await page.mouse.move(b2.x+b2.width/2,b2.y+b2.height/2);await page.mouse.down();await page.mouse.move(b2.x+5,b2.y+20,{steps:4});await page.mouse.move(b2.x+5,last2.y+last2.height-5,{steps:10});await page.mouse.up();await page.waitForTimeout(600);
 console.log('after drag2',JSON.stringify(await order()));await H.shot(page,'reorder');
});
