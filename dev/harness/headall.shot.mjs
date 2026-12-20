import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
for(const [W,HH] of [[1440,900],[1280,700],[1000,700],[1600,1000],[390,844]])
test('headall '+W+'x'+HH,async({page})=>{test.setTimeout(60000);await page.setViewportSize({width:W,height:HH});await H.open(page);await H.newDeck(page,'h');
 const opts=Array.from({length:5},(_,i)=>'선지 '+(i+1)+' '+'설명이 이어지는 문장 '.repeat(5)).join('\n');
 await H.mcq(page,'PBC에 관한 설명 중 맞는 것을 모두 고르시오. '+'배경 '.repeat(20),opts,'1, 2, 4',{explanation:'해설 '.repeat(120)});await H.commitAndStudy(page);await page.waitForTimeout(400);
 for(const i of [0,2,4])await page.locator('.choice').nth(i).evaluate(e=>e.click());await page.waitForTimeout(1200);
 const r=await page.evaluate(async()=>{const head=document.querySelector('.study-card-head');const anc=[];for(let e=head.parentElement;e&&e!==document.documentElement;e=e.parentElement){const cs=getComputedStyle(e);if(e.scrollHeight>e.clientHeight+2&&/(auto|scroll)/.test(cs.overflowY))anc.push(e)}
  const sc=anc[0];if(sc)sc.scrollTop=250;else scrollTo(0,250);await new Promise(r=>setTimeout(r,300));
  const hb=document.querySelector('header').getBoundingClientRect().bottom;const vis=Math.max(hb,sc?sc.getBoundingClientRect().top:0);return {scroller:sc?sc.className:'window',headTop:Math.round(head.getBoundingClientRect().top),visTop:Math.round(vis),winY:scrollY}});
 console.log('R',W,HH,JSON.stringify(r));await page.screenshot({path:H.OUT+'headall-'+W+'.png'});
});
test('headrest',async({page})=>{await page.setViewportSize({width:1440,height:900});await H.open(page);await H.newDeck(page,'h');await H.mcq(page,'짧은 문제','A\nB\nC','1');await H.commitAndStudy(page);await page.waitForTimeout(400);await page.locator('.choice').nth(1).evaluate(e=>e.click());await page.waitForTimeout(1300);
 console.log('REST',await page.evaluate(()=>{const h=document.querySelector('.study-card-head');return h.className+' pin='+(h.dataset.pin||0)}))});
