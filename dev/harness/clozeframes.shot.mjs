import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
const W=+(process.env.AW||1280),HH=+(process.env.AH||800);
async function composer(page){await page.waitForTimeout(400);if(!await page.locator('#inlineComposer').count())await page.locator('[data-action="write-cards"]').click();await page.locator('[data-action="bulk-detail"]').first().click();await expect(page.locator('#cardType')).toBeVisible()}
async function saveCard(page){await page.locator('[data-action="save-card"]').click();await page.locator('[data-action="bulk-save"]').click();await page.locator('#modalOK').click();await expect(page.locator('#workName')).toBeVisible()}
test('clozeframes',async({page})=>{test.setTimeout(90000);await page.setViewportSize({width:W,height:HH});await H.open(page);await H.newDeck(page,'해설');
 await composer(page);await page.locator('#cardType').selectOption('cloze');await page.locator('#frontEditor').fill('간세포암의 종양표지자는 {{AFP}}이고 위험인자는 {{B형 간염과 C형 간염에 의한 간경변}}이다.');await page.locator('#explanation').fill('AFP는 간세포암에서 상승한다. B형 간염은 간경변 없이도 간세포암을 일으킬 수 있다. '.repeat(3));await saveCard(page);
 await composer(page);await page.locator('#frontEditor').fill('간경변에서 복수가 생기는 기전은?');await page.locator('#backEditor').fill('문맥압 항진과 저알부민혈증');await page.locator('#explanation').fill('문맥압이 올라가면 정수압이 증가하고, 알부민이 낮으면 교질삼투압이 떨어져 복수가 고인다. '.repeat(2));await saveCard(page);
 await H.commitAndStudy(page);await page.waitForTimeout(500);
 const run=async(label,sel)=>{const log=await page.evaluate(async sel=>{const q=()=>document.querySelector('.active-study .prompt'),a=()=>document.querySelector('.active-study .answer');const out=[];const snap=t=>{const p=q(),an=a();const pr=p?.getBoundingClientRect(),ar=an?.getBoundingClientRect();out.push(t+':'+(pr?Math.round(pr.top):'-')+'/'+(ar?Math.round(ar.top)+'@'+(+getComputedStyle(an).opacity).toFixed(2):'-'))};snap('pre');document.querySelector(sel).click();for(let k=0;k<30;k++){await new Promise(r=>requestAnimationFrame(r));if(k%3===0)snap('f'+k)}return out.join(' ')},sel);console.log(label,log)};
 await run('CLOZE','[data-action="cloze-all"]');
 await page.evaluate(()=>document.querySelector('[data-action="study-rate"][data-rating="known"]').click());await page.waitForTimeout(900);
 await run('FLASH','[data-action="study-submit"]');
});
