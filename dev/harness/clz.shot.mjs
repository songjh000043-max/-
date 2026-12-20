import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('clz',async({page})=>{test.setTimeout(60000);await page.setViewportSize({width:1280,height:800});await H.open(page);await H.newDeck(page,'빈칸');await H.cloze(page,'간의 대식세포는 {{Kupffer cell}}이다');await H.commitAndStudy(page);await page.waitForTimeout(300);
 await page.locator('[data-action="cloze-all"]').first().click();await page.waitForTimeout(900);await page.screenshot({path:H.OUT+'clz.png'});
 await page.locator('[data-action="study-prev"],[data-action="study-skip"],[data-action="study-next"]').last().hover();await page.waitForTimeout(300);await page.locator('.study-arrow').last().screenshot({path:H.OUT+'clz-arrow.png'});
});
