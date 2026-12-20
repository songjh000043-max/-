import {test} from '@playwright/test';import fs from 'fs';import * as H from './helpers.mjs';
const real=JSON.parse(fs.readFileSync('/tmp/uj/real.json','utf8'));const list=Array.isArray(real)?real:real.cards;
async function frames(page,name,click){const shots=[];await page.evaluate(()=>{window.__f=[]});await click();for(const t of [16,90,180,300,700]){await page.waitForTimeout(t-(shots.at(-1)||0));shots.push(t);await page.screenshot({path:H.OUT+name+'-'+t+'.png'})}}
test('frames',async({page})=>{test.setTimeout(90000);await page.setViewportSize({width:1280,height:800});await H.open(page);await H.newDeck(page,'f');
 await H.basic(page,'궤양성 대장염에서 가장 흔히 침범하는 부위는?','직장 (rectum)');await H.basic(page,'크론병과 궤양성 대장염을 감별할 때 병리 소견에서 가장 중요한 차이점 세 가지를 설명하시오. 긴 문제는 두 줄 이상으로 넘어갑니다.','크론병은 전층성 염증·비건락성 육아종·도약 병변, 궤양성 대장염은 점막에 국한된 연속 병변');
 await H.mcq(page,'다음 중 옳은 것은? 길게 쓴 문제 문장','첫째 선지\n둘째 선지\n셋째 선지\n넷째 선지','2',{explanation:'해설입니다. 둘째가 정답인 이유.'});
 await page.locator('[data-action="attach-file"]').click();await page.locator('#workFile').setInputFiles({name:'r.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([list[0]]))});await page.waitForTimeout(300);
 await H.commitAndStudy(page);await page.waitForTimeout(500);
 await frames(page,'fr-flash',()=>page.locator('[data-action="study-submit"]').click());
 await frames(page,'fr-flashback',()=>page.keyboard.press('Space'));await page.locator('[data-action="study-skip"]').click();await page.waitForTimeout(500);await frames(page,'fr-long',()=>page.locator('[data-action="study-submit"]').click());await page.locator('[data-action="study-skip"]').click();await page.waitForTimeout(500);
 await frames(page,'fr-mcq',()=>page.locator('[data-action="study-choice"]').nth(0).click());
 await page.locator('[data-action="study-next"]').click();await page.waitForTimeout(900);
 await frames(page,'fr-pmcq',()=>page.locator('[data-action="study-choice"]').nth(0).click());
});
