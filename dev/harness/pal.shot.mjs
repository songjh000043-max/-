import {test} from '@playwright/test';import * as H from './helpers.mjs';
test('pal',async({page})=>{await H.open(page);await H.newDeck(page,'색');await page.waitForTimeout(300);
 const st=()=>page.evaluate(()=>({on:[...document.querySelectorAll('#main .palette .on')].map(e=>e.dataset.color||e.id),pick:document.querySelector('#pickColor')?.value,outline:getComputedStyle(document.querySelector('#main .swatch.on')||document.body).outlineStyle}));
 console.log('A',JSON.stringify(await st()));await page.locator('#main .swatch').nth(2).click();await page.waitForTimeout(300);console.log('B',JSON.stringify(await st()));await page.locator('#main .palette').screenshot({path:H.OUT+'pal.png'})});
