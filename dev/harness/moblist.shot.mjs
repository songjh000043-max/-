import {test} from '@playwright/test';import * as H from './helpers.mjs';
test('moblist',async({page})=>{await page.setViewportSize({width:+(process.env.AW||390),height:844});await H.open(page);
 for(const [n,d] of [['소화기 질환 증상 소아의 위장관 질환','강정현 교수 문족 + 강의 핵심'],['02. 강창무',''],['03. 고흥 (3)','간담췌']]){await H.newDeck(page,n);await H.basic(page,'Q','A');await page.locator('[data-action="work-commit"]').click();await page.waitForTimeout(400);if(d){await page.locator('[data-deck-field="description"]').last().click().catch(()=>{});}}
 await page.locator('#toast').evaluate(el=>el.hidden=true).catch(()=>{});
 await H.shot(page,'ml-grid');await page.locator('[data-action="layout"][data-value="list"]').click();await page.waitForTimeout(500);await H.shot(page,'ml-list');
 console.log(await page.evaluate(()=>[...document.querySelectorAll('.library-list .decktile')].map(t=>Math.round(t.getBoundingClientRect().height)).join(',')));
});
