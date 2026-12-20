import {test} from '@playwright/test';import fs from 'fs';import * as H from './helpers.mjs';
const real=JSON.parse(fs.readFileSync('/tmp/uj/real.json','utf8'));const list=Array.isArray(real)?real:real.cards;const big=list[0].frontMedia?.[0]||list[0].image||list[0].images?.[0];
for(const [n,w,h] of [['desk',1280,800],['mobile',390,844],['half',960,950]])test('flashphoto '+n,async({page})=>{await page.setViewportSize({width:w,height:h});await H.open(page);await H.newDeck(page,'사진 플래시');
 const cards=[{type:'basic',front:'이 육안 사진에서 보이는 질환과 가장 특징적인 소견은?',back:'궤양성 대장염 — 직장부터 연속적인 점막 병변, 위용종(pseudopolyp)',frontMedia:[big],explanation:'| 구분 | 크론병 | 궤양성 대장염 |\n|---|---|---|\n| 분포 | 도약 | 연속 |\n| 깊이 | 전층 | 점막 |'}];
 await page.locator('[data-action="attach-file"]').click();await page.locator('#workFile').setInputFiles({name:'f.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(cards))});await page.waitForTimeout(300);await H.commitAndStudy(page);await page.waitForTimeout(700);await H.shot(page,'fp-'+n+'-q');
 await page.locator('[data-action="study-submit"]').click();await page.waitForTimeout(90);await H.shot(page,'fp-'+n+'-mid');await page.waitForTimeout(700);await H.shot(page,'fp-'+n+'-a');
 console.log(n,'overflow',await page.evaluate(()=>{const b=document.querySelector('.active-study .study-question-body');return b.scrollHeight-b.clientHeight}));
});
