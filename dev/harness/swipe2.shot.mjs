import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:664}});
test('swipe2',async({page})=>{await H.open(page);await H.newDeck(page,'s');await H.basic(page,'Q1','A1');await H.basic(page,'Q2','A2');await H.basic(page,'Q3','A3');await H.commitAndStudy(page);await page.waitForTimeout(500);
 const pos=()=>page.locator('.study-jump-open').first().innerText();
 const swipe=(dx,steps=8,hold=0,keep=false)=>page.evaluate(async([dx,steps,hold,keep])=>{const q=document.querySelector('.active-study>.study-stage>.question');const mk=(x,y)=>new Touch({identifier:1,target:q,clientX:x,clientY:y});
  q.dispatchEvent(new TouchEvent('touchstart',{touches:[mk(200,300)],changedTouches:[mk(200,300)],bubbles:true,cancelable:true}));
  for(let i=1;i<=steps;i++){await new Promise(r=>setTimeout(r,16));q.dispatchEvent(new TouchEvent('touchmove',{touches:[mk(200+dx*i/steps,302)],changedTouches:[mk(200+dx*i/steps,302)],bubbles:true,cancelable:true}))}
  const mid=q.style.transform;if(hold)await new Promise(r=>setTimeout(r,hold));if(keep)return mid;
  q.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[mk(200+dx,302)],bubbles:true,cancelable:true}));return mid},[dx,steps,hold,keep]);
 console.log('start',await pos());
 const m=await swipe(-170,8,300,true);console.log('follow transform',m);await page.screenshot({path:'/home/claude/shots/sw-follow.png'});
 await page.evaluate(()=>{const q=document.querySelector('.active-study>.study-stage>.question');const t=new Touch({identifier:1,target:q,clientX:30,clientY:302});q.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[t],bubbles:true}))});
 await page.waitForTimeout(400);console.log('after small slow release',await pos(),JSON.stringify(await page.evaluate(()=>document.querySelector('.active-study>.study-stage>.question').style.transform)));
 await swipe(-160);await page.waitForTimeout(60);await page.screenshot({path:'/home/claude/shots/sw-out.png'});await page.waitForTimeout(260);await page.screenshot({path:'/home/claude/shots/sw-in.png'});await page.waitForTimeout(400);console.log('after next',await pos());
 await swipe(160);await page.waitForTimeout(600);console.log('after prev',await pos());
 await swipe(160);await page.waitForTimeout(600);console.log('prev at first (edge)',await pos());
 console.log('page scroll',await page.evaluate(()=>[document.documentElement.scrollHeight,innerHeight,getComputedStyle(document.documentElement).overflow]));
});
