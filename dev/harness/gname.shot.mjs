import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
for(const [w,h] of [[1440,900],[390,844]])test('gname'+w,async({page})=>{await page.setViewportSize({width:w,height:h});await H.open(page);await H.newDeck(page,'기본값');
 await H.mcq(page,'다음 중 옳은 것을 모두 고르시오','하나\n둘\n셋\n넷','1,3');await H.commitAndStudy(page);await page.waitForTimeout(400);
 console.log('SW',w,await page.locator('.study-options [data-pref="gradingMode"]').isChecked());await H.shot(page,'gname-'+w)});
