import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('gname2',async({page})=>{await page.setViewportSize({width:1440,height:900});await H.open(page);await H.newDeck(page,'기본값');
 await H.mcq(page,'정답이 하나인 문제','하나\n둘\n셋\n넷','3');await H.commitAndStudy(page);await page.waitForTimeout(300);
 await page.locator('[data-action="study-choice"][data-index="0"]').click();await page.waitForTimeout(700);
 console.log('SW',await page.locator('.study-options [data-pref="gradingMode"]').count(),await page.locator('[data-action="study-rate"]').allTextContents());await H.shot(page,'gname2')});
