import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('trashanim',async({page})=>{test.setTimeout(90000);await page.setViewportSize({width:1280,height:860});await H.open(page);
 await H.newDeck(page,'휴지통 덱');for(const n of ['첫째','둘째','셋째','넷째'])await H.basic(page,n+' 카드 문제',n+' 답');await H.commitAndStudy(page);
 for(let i=0;i<3;i++){await page.locator('[data-action="study-delete"]').click();await page.locator('#modalOK').click();await page.waitForTimeout(350)}
 await page.locator('[data-action="study-exit"]').click();await page.waitForTimeout(300);await page.locator('#sidebar [data-nav="trash"]').click();await page.waitForTimeout(500);
 // per-frame log of the rows' tops while acting
 const track=async(label,act)=>{await page.evaluate(()=>{window.__f=[];const t0=performance.now();const tick=()=>{const rows=[...document.querySelectorAll('.trash-row')].map(r=>Math.round(r.getBoundingClientRect().top));const d=document.querySelector('.trash-detail');window.__f.push(Math.round(performance.now()-t0)+':'+rows.join(',')+(d?'|d'+Math.round(d.getBoundingClientRect().height):''));if(performance.now()-t0<700)requestAnimationFrame(tick)};requestAnimationFrame(tick)});
  await act();await page.waitForTimeout(750);console.log(label,(await page.evaluate(()=>window.__f)).filter((_,i)=>i%3===0).join('  '))};
 await track('EXPAND',()=>page.locator('.trash-body').first().click());
 await track('COLLAPSE',()=>page.locator('.trash-body').first().click());
 await track('RESTORE',()=>page.locator('[data-action="restore"]').first().click());
 await track('PURGE',async()=>{await page.locator('[data-action="purge"]').first().click();await page.locator('#modalOK').click()});
});
