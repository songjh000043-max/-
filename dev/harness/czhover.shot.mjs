import {test,expect} from '@playwright/test';import {open,newDeck,shot} from './helpers.mjs';
test('czhover',async({page})=>{await page.setViewportSize({width:1000,height:700});await open(page);await newDeck(page,'C');await page.locator('[data-action="write-cards"]').click();
 const row=page.locator('.bulk-card').first();await row.locator('[data-field="type"]').selectOption('cloze');await row.locator('.cz-editor').click();await page.keyboard.type('간의 {{대식세포}}는 {{Kupffer cell}} 이다');
 const c=row.locator('.cz-blank').nth(1);await c.scrollIntoViewIfNeeded();await c.hover();await page.waitForTimeout(400);const b=await row.locator('.cz-field').boundingBox();await page.screenshot({path:'/home/claude/shots/czhover.png',clip:{x:b.x-10,y:b.y-10,width:b.width+20,height:b.height+20}})});
