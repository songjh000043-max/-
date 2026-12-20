import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
const W=+(process.env.AW||1280),HH=+(process.env.AH||760);
test('align',async({page})=>{await page.setViewportSize({width:W,height:HH});await H.open(page);await H.newDeck(page,'정렬');
 await H.basic(page,'간경변 환자에서 복수가 생기는 기전 세 가지는?','문맥압 항진, 저알부민혈증, 이차성 고알도스테론증');
 await H.basic(page,'짧은 질문?','짧은 답');
 await H.cloze(page,'간세포암의 가장 중요한 위험인자는 {{만성 B형 간염과 C형 간염에 의한 간경변}}이며, 종양표지자는 {{AFP}}이다.');
 await H.commitAndStudy(page);await page.waitForTimeout(400);
 for(const tag of ['b1','b2','c']){await H.shot(page,'al-'+tag+'-q-'+W);
  if(tag==='c')await page.locator('[data-action="cloze-all"]').click();else await page.locator('[data-action="study-submit"]').click();
  await page.waitForTimeout(700);await H.shot(page,'al-'+tag+'-a-'+W);if(tag!=='c'){await page.locator('[data-action="study-rate"][data-rating="known"]').click();await page.waitForTimeout(600)}}
});
