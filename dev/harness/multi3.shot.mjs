import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('multi3',async({page})=>{await page.setViewportSize({width:1440,height:900});await H.open(page);await H.newDeck(page,'다중');
 await H.mcq(page,'옳은 것을 모두 고르시오','하나\n둘\n셋\n넷','1,3',{explanation:'하나와 셋이 정답인 이유'});await H.mcq(page,'두번째','A\nB','2');await H.commitAndStudy(page);await page.waitForTimeout(300);
 await page.locator('[data-action="study-choice"][data-index="0"]').click();await page.waitForTimeout(300);await H.shot(page,'multi3-a');
 await page.locator('[data-action="study-choice"][data-index="1"]').click();await page.waitForTimeout(900);await H.shot(page,'multi3-b')});
