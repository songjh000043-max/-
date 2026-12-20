import {test} from '@playwright/test';import fs from 'fs';import * as H from './helpers.mjs';
const real=JSON.parse(fs.readFileSync('/tmp/uj/real.json','utf8'));const list=Array.isArray(real)?real:real.cards;
for(const [n,w,h] of [['desk',1280,600],['mobile',390,700]])test('scrollpick2 '+n,async({page})=>{await page.setViewportSize({width:w,height:h});await H.open(page);await H.newDeck(page,'s');
 const card={...list[0]};delete card.answer;delete card.correctIndex;delete card.correctIndices;delete card.correctAnswer;card.correctIndices=[0,2];
 const card2={...list[0],front:list[0].front+' (텍스트 선지)',options:Array.from({length:6},(_,i)=>'텍스트 선지 '+(i+1)+' '+'길게 '.repeat(12)),optionMedia:undefined,optionImages:undefined,correctIndices:[1,4]};delete card2.answer;
 await page.locator('[data-action="attach-file"]').click();await page.locator('#workFile').setInputFiles({name:'r.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([card,card2]))});await page.waitForTimeout(300);
 await H.commitAndStudy(page);await page.waitForTimeout(800);
 const sc=()=>page.evaluate(()=>({win:Math.round(scrollY),els:[...document.querySelectorAll('.study-question-body,.photo-mcq-options,.photo-mcq-media,.active-study>.question')].map(e=>e.className.split(' ')[0]+':'+Math.round(e.scrollTop)+'/'+(e.scrollHeight-e.clientHeight))}));
 for(const card of [0,1]){
  const ch=page.locator('[data-action="study-choice"]');const last=await ch.count()-1;await ch.nth(last).scrollIntoViewIfNeeded();console.log(n,card,'scrolled',JSON.stringify(await sc()));
  await ch.nth(last).click();await page.waitForTimeout(500);console.log(n,card,'after',JSON.stringify(await sc()));
  await page.locator('[data-action="study-skip"]').first().click().catch(()=>{});await page.waitForTimeout(600);
 }
});
