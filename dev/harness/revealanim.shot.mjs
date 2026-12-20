import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
const W=+(process.env.AW||1280),HH=+(process.env.AH||800);
async function composer(page){await page.waitForTimeout(400);if(!await page.locator('#inlineComposer').count())await page.locator('[data-action="write-cards"]').click();await page.locator('[data-action="bulk-detail"]').first().click();await expect(page.locator('#cardType')).toBeVisible()}
async function saveCard(page){await page.locator('[data-action="save-card"]').click();await page.locator('[data-action="bulk-save"]').click();await page.locator('#modalOK').click();await expect(page.locator('#workName')).toBeVisible()}
test('revealanim',async({page})=>{test.setTimeout(90000);await page.setViewportSize({width:W,height:HH});await H.open(page);await H.newDeck(page,'해설');
 await composer(page);await page.locator('#frontEditor').fill('간경변에서 복수가 생기는 기전은?');await page.locator('#backEditor').fill('문맥압 항진과 저알부민혈증');await page.locator('#explanation').fill('문맥압이 올라가면 정수압이 증가하고, 알부민이 낮으면 교질삼투압이 떨어져 복수가 고인다. '.repeat(2));await saveCard(page);
 await composer(page);await page.locator('#cardType').selectOption('cloze');await page.locator('#frontEditor').fill('간세포암의 종양표지자는 {{AFP}}이고 위험인자는 {{B형 간염}}이다.');await page.locator('#explanation').fill('AFP는 간세포암에서 상승한다. B형 간염은 간경변 없이도 간세포암을 일으킬 수 있다.');await saveCard(page);
 await H.commitAndStudy(page);await page.waitForTimeout(500);
 const sample=async(tag)=>{const out=[];for(const t of [0.1,0.3,0.55,0.8]){await page.evaluate(t=>{for(const a of document.getAnimations()){const d=a.effect?.getComputedTiming?.().endTime||400;a.pause();a.currentTime=d*t}},t);await page.waitForTimeout(40);await page.screenshot({path:H.OUT+'ra-'+tag+'-'+Math.round(t*100)+'.png'})}await page.evaluate(()=>{for(const a of document.getAnimations())a.finish()});await page.waitForTimeout(100);await page.screenshot({path:H.OUT+'ra-'+tag+'-end.png'});
  console.log('ANIMS',tag,await page.evaluate(()=>document.getAnimations().length))};
 const nextFrame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await page.evaluate(()=>document.querySelector('[data-action="study-submit"]').click());await nextFrame();await sample('flash');
 await page.evaluate(()=>document.querySelector('[data-action="study-rate"][data-rating="known"]').click());await page.waitForTimeout(900);
 await page.evaluate(()=>document.querySelector('[data-action="cloze-all"]').click());await nextFrame();await sample('cloze');
});
