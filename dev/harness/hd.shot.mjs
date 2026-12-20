import {test} from '@playwright/test';import {open,newDeck,mcq,commitAndStudy,OUT} from './helpers.mjs';
const W=+(process.env.AW||1280),H=+(process.env.AH||760);
test('hd',async({page})=>{await page.setViewportSize({width:W,height:H});await open(page);await newDeck(page,'D');
 const long='다음 중 '+'환자의 증상과 검사 소견을 종합하여 가장 가능성이 높은 진단을 고르시오. '.repeat(+(process.env.REP||6));
 await mcq(page,long,['선지 하나 '.repeat(4),'선지 둘 '.repeat(4),'선지 셋 '.repeat(4),'선지 넷 '.repeat(4),'선지 다섯 '.repeat(4)].join('\n'),2,{explanation:'해설 '.repeat(200)});
 await commitAndStudy(page);await page.waitForTimeout(600);
 const R='.active-study>.study-stage:not(.swipe-peek-stage)>.question';
 if(process.env.GRADE)await page.locator(R+' [data-action="study-choice"]').nth(0).evaluate(e=>e.click());await page.waitForTimeout(900);
 const info=await page.evaluate(R=>{const h=document.querySelector(R+' .study-card-head');const out=[];for(let e=h.parentElement;e&&e!==document.body;e=e.parentElement){const cs=getComputedStyle(e);out.push((e.className||e.tagName).toString().slice(0,40)+' oy='+cs.overflowY+' sh='+e.scrollHeight+' ch='+e.clientHeight)}return out.join('\n')},R);console.log(info);console.log(await page.evaluate(R=>{const q=document.querySelector(R),b=q.querySelector('.study-question-body'),cq=getComputedStyle(q),cb=getComputedStyle(b);return 'Q '+cq.display+' rows='+cq.gridTemplateRows+' | B h='+cb.height+' minh='+cb.minHeight+' maxh='+cb.maxHeight+' flex='+cb.flex+' align='+cb.alignSelf+' gridrow='+cb.gridRow+' disp='+cb.display+' lastchild='+[...b.children].map(c=>c.className.toString().slice(0,18)+':'+Math.round(c.getBoundingClientRect().bottom)).join(' ')+' Bbottom='+Math.round(b.getBoundingClientRect().bottom)},R));
 // scroll the real scroller down then up in small steps, sampling head vs visible top each frame
 const res=await page.evaluate(async R=>{const h=document.querySelector(R+' .study-card-head');let sc=null;for(let e=h.parentElement;e;e=e.parentElement){if(e.scrollHeight>e.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(e).overflowY)){sc=e;break}}if(!sc)sc=document.scrollingElement;
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>r()));const log=[];const top=()=>sc===document.scrollingElement?document.querySelector('header').getBoundingClientRect().bottom:sc.getBoundingClientRect().top;
  for(let k=0;k<30;k++){sc.scrollTop+=25;await frame();log.push(Math.round(h.getBoundingClientRect().top-top()))}
  const up=[];for(let k=0;k<30;k++){sc.scrollTop-=25;await new Promise(r=>setTimeout(r,0));up.push(Math.round(h.getBoundingClientRect().top-top()));await frame()}
  return {sc:(sc.className||'').toString().slice(0,40),down:log.join(','),up:up.join(',')}},R);console.log(JSON.stringify(res));
 await page.evaluate(R=>{const h=document.querySelector(R+' .study-card-head');for(let e=h.parentElement;e;e=e.parentElement){if(e.scrollHeight>e.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(e).overflowY)){e.scrollTop=230;break}}},R);await page.waitForTimeout(300);await page.screenshot({path:OUT+'hd-'+W+(process.env.GRADE?'g':'')+'.png'});
});
