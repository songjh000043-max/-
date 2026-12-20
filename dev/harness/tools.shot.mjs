import {test} from '@playwright/test';import {open,newDeck} from './helpers.mjs';
for(const [w,h] of [[1280,800],[390,844]])test('tools'+w,async({page})=>{await page.setViewportSize({width:w,height:h});await open(page);await newDeck(page,'형식');await page.waitForTimeout(400);const t=page.locator('.unified-tools');await t.scrollIntoViewIfNeeded();await t.screenshot({path:'/home/claude/shots/tools'+w+'.png'});
 if(w<600){await page.locator('.unified-tools .tools-more').click();await page.waitForTimeout(300);await page.screenshot({path:'/home/claude/shots/toolsmenu.png'})}
 else{await page.locator('[data-action="attach-file"]').click();await page.waitForTimeout(500);await page.locator('#attachPanel').screenshot({path:'/home/claude/shots/attach.png'})}});
