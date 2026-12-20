import {test} from '@playwright/test';import * as H from './helpers.mjs';
test('mcount',async({page})=>{await page.setViewportSize({width:1280,height:800});await H.open(page);await H.newDeck(page,'m');await H.mcq(page,'두 개 고르시오','A\nB\nC\nD','1, 3');await H.commitAndStudy(page);
 await H.shot(page,'mcount-0');await page.locator('[data-action="study-choice"]').nth(0).click();await page.waitForTimeout(300);await H.shot(page,'mcount-1');
 console.log(JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('.mcq-count')].map(e=>e.textContent+'|'+e.closest('button')?.dataset.action))))});
