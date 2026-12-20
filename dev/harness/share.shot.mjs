import {test} from '@playwright/test';import * as H from './helpers.mjs';
for(const [n,w,h] of [['desk',1280,800],['mobile',390,844]])test('share '+n,async({page})=>{await page.setViewportSize({width:w,height:h});await H.open(page);
 await H.newDeck(page,'소화기');await H.mcq(page,'가장 흔한 부위는?','직장\n회장\n공장','1',{explanation:'| 구분 | 크론 | UC |\n|---|---|---|\n| 침범 | 전층 | 점막 |'});
 await page.locator('[data-action="select-mode"]').first().click();await page.waitForTimeout(400);await H.shot(page,'share-'+n+'-ws');await page.locator('[data-action="select-mode"]').first().click();
 await H.commitAndStudy(page);await page.waitForTimeout(300);await H.shot(page,'share-'+n+'-study');await page.locator('[data-action="study-share"]').click();await page.waitForTimeout(300);await H.shot(page,'share-'+n+'-dialog');
});
