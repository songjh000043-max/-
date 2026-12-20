import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('qrows',async({page})=>{test.setTimeout(60000);const W=Number(process.env.AW||1280);await page.setViewportSize({width:W,height:900});await H.open(page);await H.newDeck(page,'q');
 await H.mcq(page,'PBC에 관한 설명 중 맞는 것을 모두 고르시오.','AMA가 진단에 중요하다\nALP, GGT 상승을 동반한다\n1차 치료로 면역억제제를 쓴다\n남성에서 더 많다','1, 2');await H.commitAndStudy(page);await page.waitForTimeout(300);
 await page.locator('[data-action="study-edit"]').click();await page.waitForTimeout(500);await page.locator('.qchoice').nth(1).hover();await page.locator('#modal').screenshot({path:H.OUT+'qrows-'+W+'.png'});
 await page.locator('.qchoices').screenshot({path:H.OUT+'qrows-list-'+W+'.png'});
});
