import {test} from '@playwright/test';import * as H from './helpers.mjs';
for(const [n,w,h] of [['desk',1280,900],['mobile',390,844]])test('trash '+n,async({page})=>{await page.setViewportSize({width:w,height:h});await H.open(page);
 await H.newDeck(page,'10. 김현기');for(const q of ['QA 첫 카드','QB','QC 대장 육아종 감별 {{크론병}} vs 결핵성 장염, 길게 써서 두 줄을 넘는지 확인하는 문장입니다 길게 길게','QD','QE','QF'])await H.basic(page,q,'ans');await H.commitAndStudy(page);
 await page.locator('[data-action="study-skip"]').click();await page.locator('[data-action="study-skip"]').click();
 await page.locator('[data-action="study-delete"]').click();await page.locator('#modalOK').click();await page.waitForTimeout(300);
 await page.locator('[data-action="study-exit"]').click();await page.waitForTimeout(300);
 // whole deck to trash too
 await H.newDeck(page,'생리학');await H.basic(page,'P1','a');await H.basic(page,'P2','a');await page.locator('[data-action="work-commit"]').click();await page.waitForTimeout(400);
 await page.evaluate(()=>{});
 if(w<851)await page.locator('#menu').click();await page.locator('#sidebar [data-nav="trash"]').click();await page.waitForTimeout(400);await H.shot(page,'trash-'+n);
});
