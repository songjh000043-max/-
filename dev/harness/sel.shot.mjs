import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('sel',async({page})=>{await page.setViewportSize({width:1440,height:900});await H.open(page);await H.newDeck(page,'선택');
 for(let i=1;i<=14;i++)await H.basic(page,'문제 '+i+' 긴 설명이 들어가는 카드','답 '+i);
 await page.locator('[data-action="work-commit"]').click();await page.waitForTimeout(400);await page.locator('[data-action="open-deck"]').first().click();await page.waitForTimeout(500);
 await page.locator('[data-action="select-mode"]').first().click();await page.waitForTimeout(300);
 const info=await page.evaluate(()=>{const out=[];for(const el of document.querySelectorAll('#main *')){const cs=getComputedStyle(el);if(/(auto|scroll)/.test(cs.overflowY)&&el.scrollHeight>el.clientHeight+2)out.push(el.className+' h'+el.clientHeight+' sh'+el.scrollHeight)}return {scrollers:out,doc:document.documentElement.scrollHeight,win:innerHeight,bar:document.querySelector('.selectionbar')?.parentElement?.className}});console.log(JSON.stringify(info));
 await H.shot(page,'sel-1');
});
