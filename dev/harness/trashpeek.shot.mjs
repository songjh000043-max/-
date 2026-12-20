import {test} from '@playwright/test';import * as H from './helpers.mjs';
for(const [n,w,h] of [['desk',1280,900],['mob',390,844]])test('trashpeek '+n,async({page})=>{test.setTimeout(90000);await page.setViewportSize({width:w,height:h});await H.open(page);
 await H.newDeck(page,'10. 김현기');await H.mcq(page,'궤양성 대장염의 특징으로 옳은 것은?','전층성 염증\n직장부터 연속적 병변\n비건락성 육아종','2',{explanation:'| 구분 | 크론 | UC |\n|---|---|---|\n| 깊이 | 전층 | 점막 |'});await H.basic(page,'QB','AB');await H.commitAndStudy(page);
 await page.locator('[data-action="study-delete"]').click();await page.locator('#modalOK').click();await page.waitForTimeout(300);await page.locator('[data-action="study-exit"]').click();await page.waitForTimeout(300);
 if(w<851)await page.locator('#menu').click();await page.locator('#sidebar [data-nav="trash"]').click();await page.waitForTimeout(400);
 await page.locator('.trash-body').first().click();await page.waitForTimeout(500);await H.shot(page,'tp-'+n);
});
