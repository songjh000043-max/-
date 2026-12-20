import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('head',async({page})=>{test.setTimeout(90000);const W=Number(process.env.AW||1280),Hh=Number(process.env.AH||700);await page.setViewportSize({width:W,height:Hh});await H.open(page);await H.newDeck(page,'head');
 const long=Array.from({length:7},(_,i)=>'아주 긴 선지 '+(i+1)+' '+'설명이 길게 이어지는 문장입니다 '.repeat(4)).join('\n');
 await H.mcq(page,'2023 80번 PBC에 관한 설명 중 맞는 것을 모두 고르시오. '+'배경 설명 '.repeat(30),long,'2',{explanation:'해설 '.repeat(80)});await H.commitAndStudy(page);await page.waitForTimeout(500);
 const scroll=async(n)=>page.evaluate(()=>{const q=document.querySelector('.active-study>.study-stage>.question');const b=q.querySelector('.study-question-body');for(const el of [b,q])if(el.scrollHeight>el.clientHeight+2){el.scrollTop=400;return el.className}window.scrollTo(0,500);return 'window'});
 console.log('SC',await scroll());await page.waitForTimeout(300);await page.screenshot({path:H.OUT+'head-'+W+'-a.png'});
 await page.evaluate(()=>{document.querySelectorAll('.active-study [class]').forEach(e=>e.scrollTop=0);scrollTo(0,0)});await page.locator('.choice').nth(0).evaluate(e=>e.click());await page.waitForTimeout(900);console.log('SC2',await scroll());await page.waitForTimeout(300);await page.screenshot({path:H.OUT+'head-'+W+'-b.png'});
});
