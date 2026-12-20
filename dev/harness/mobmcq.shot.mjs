import {test} from '@playwright/test';import fs from 'fs';import * as H from './helpers.mjs';
const real=JSON.parse(fs.readFileSync('/tmp/uj/real.json','utf8'));const list=Array.isArray(real)?real:real.cards;
async function frames(page,name,click){await click();let t0=0;for(const t of [30,120,240,400,800]){await page.waitForTimeout(t-t0);t0=t;await page.screenshot({path:H.OUT+name+'-'+t+'.png'})}}
test('mobmcq',async({page})=>{test.setTimeout(90000);await page.setViewportSize({width:390,height:844});await H.open(page);await H.newDeck(page,'m');
 await H.mcq(page,'다음 중 옳은 것은? 길게 쓴 문제 문장이 두 줄 이상 넘어가도록 길게 씁니다.','첫째 선지\n둘째 선지\n셋째 선지\n넷째 선지','2',{explanation:'해설입니다. 둘째가 정답인 이유를 몇 줄로 길게 설명합니다. '.repeat(3)});
 await page.locator('[data-action="attach-file"]').click();await page.locator('#workFile').setInputFiles({name:'r.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([list[0]]))});await page.waitForTimeout(300);
 await H.commitAndStudy(page);await page.waitForTimeout(500);
 await frames(page,'mm-text',()=>page.locator('[data-action="study-choice"]').nth(0).click());
 await page.locator('[data-action="study-next"]').click();await page.waitForTimeout(800);
 await frames(page,'mm-photo',()=>page.locator('[data-action="study-choice"]').nth(0).click());
 await page.locator('[data-action="study-share"]').click();await page.waitForTimeout(300);await page.locator('#modal [data-share="ai"]').hover();await page.waitForTimeout(150);await H.shot(page,'share-hover');
});
