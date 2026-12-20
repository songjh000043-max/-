import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
const W=+(process.env.AW||1280),HH=+(process.env.AH||700),LONG=process.env.LONG!=='0';
test('jank',async({page})=>{await page.setViewportSize({width:W,height:HH});await H.open(page);await H.newDeck(page,'버벅');
 const opts=Array.from({length:LONG?8:5},(_,i)=>'선지 '+(i+1)+(LONG?' 이것은 꽤 긴 선지 문장으로 줄바꿈이 생기도록 길게 씁니다':'')).join('\n');
 await H.mcq(page,'옳은 것을 모두 고르시오. '+(LONG?'발문 '.repeat(25):''),opts,'2,4,5',{explanation:'해설'});await H.commitAndStudy(page);await page.waitForTimeout(600);
 const log=await page.evaluate(async()=>{const out=[];const q=()=>document.querySelector('.active-study>.question');const el=()=>document.querySelector('.active-study .choice[data-index="0"]');
  const snap=t=>{const e=el(),qq=q(),b=document.querySelector('.study-question-body');return t+':'+Math.round(e?.getBoundingClientRect().top)+'/'+(qq?getComputedStyle(qq).getPropertyValue('--study-fit-font')+'/'+getComputedStyle(qq).opacity:'')+'/'+Math.round(b?.scrollTop??-1)+'/'+scrollY};
  out.push(snap('pre'));el().click();out.push(snap('sync'));for(let k=0;k<8;k++){await new Promise(r=>requestAnimationFrame(r));out.push(snap('f'+k))}return out.join(' ')});
 console.log('LOG',W,log)});
