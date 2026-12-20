import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('fhead',async({page})=>{test.setTimeout(60000);await page.setViewportSize({width:1280,height:800});await H.open(page);
 await page.locator('#newFolder').click();await page.locator('#itemName').fill('소흡 2차 강화');await page.locator('#modalOK').click();await page.waitForTimeout(300);
 await page.locator('[data-action="open-folder"]').first().click();await page.waitForTimeout(500);
 await page.screenshot({path:H.OUT+'fhead.png',clip:{x:200,y:60,width:1080,height:220}});
 console.log(await page.evaluate(()=>{const h=document.querySelector('main h1');const p=h?.parentElement;return p?.outerHTML.slice(0,600)}));
});
