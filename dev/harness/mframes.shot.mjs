import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
const W=+(process.env.AW||1280),HH=+(process.env.AH||700),MULTI=process.env.MULTI==='1';
test('mframes',async({page})=>{await page.setViewportSize({width:W,height:HH});await H.open(page);await H.newDeck(page,'애니');
 const opts=Array.from({length:8},(_,i)=>'선지 '+(i+1)+' 이것은 꽤 긴 선지 문장으로 줄바꿈이 생기도록 길게 씁니다').join('\n');
 await H.mcq(page,'다음 중 옳은 것은? '+'발문 '.repeat(25),opts,MULTI?'2,5':'2',{explanation:'해설 '.repeat(60)});await H.mcq(page,'다음','A\nB','1');await H.commitAndStudy(page);await page.waitForTimeout(500);
 const freeze=async(tag)=>{for(const t of [0.15,0.4,0.7]){await page.evaluate(t=>{for(const a of document.getAnimations())if(a.effect?.getTiming){const d=a.effect.getComputedTiming().endTime||460;a.pause();a.currentTime=d*t}},t);await page.waitForTimeout(30);await page.screenshot({path:H.OUT+'mf-'+tag+'-'+W+'-'+Math.round(t*100)+'.png'})}
  await page.evaluate(()=>{for(const a of document.getAnimations())a.finish()});await page.waitForTimeout(150);await page.screenshot({path:H.OUT+'mf-'+tag+'-'+W+'-end.png'})};
 const pick=async i=>{await page.evaluate(i=>{document.querySelector('.active-study .choice[data-index="'+i+'"]').click()},i);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))};
 await page.screenshot({path:H.OUT+'mf-start-'+W+'.png'});
 if(MULTI)await page.evaluate(()=>document.querySelector('.active-study .choice[data-index="0"]').click()),await page.waitForTimeout(300);
 await pick(MULTI?3:0);await freeze('grade');
 await page.evaluate(()=>document.querySelector('[data-action="study-retry-card"]').click());await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await freeze('retry')});
