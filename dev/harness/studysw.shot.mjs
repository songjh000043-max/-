import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('studysw',async({page})=>{test.setTimeout(90000);await page.setViewportSize({width:1280,height:800});await H.open(page);await H.newDeck(page,'sw');
 for(let i=1;i<=4;i++)await H.mcq(page,'문제 '+i+' 옳은 것은?','가 선지\n나 선지\n다 선지\n라 선지','2');
 await H.commitAndStudy(page);await page.waitForTimeout(500);await H.shot(page,'sw-desk');
 const order=()=>page.locator('.choice .choice-text').allTextContents();const before=await order();
 await page.locator('[data-pref="shuffleChoices"]').evaluate(e=>e.click());await page.waitForTimeout(600);const after=await order();console.log('ORD',JSON.stringify(before),JSON.stringify(after));
 await page.locator('[data-pref="random"]').evaluate(e=>e.click());await page.waitForTimeout(500);console.log('POS',await page.locator('.study-position').textContent(),await page.locator('.prompt').textContent());
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(500);await H.shot(page,'sw-mob');
});
