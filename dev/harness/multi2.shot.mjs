import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
for(const [v,[w,h]] of Object.entries({desk:[1280,720],mobile:[390,844]}))test('mm '+v,async({page})=>{await page.setViewportSize({width:w,height:h});await H.open(page);await H.newDeck(page,'다중');
 await H.mcq(page,'다음 중 옳은 것을 모두 고르시오.',Array.from({length:22},(_,i)=>'선지 '+(i+1)+' 설명이 조금 들어간 보기').join('\n'),'2, 6, 20');
 await H.commitAndStudy(page);await page.waitForTimeout(400);await H.shot(page,'mm-'+v+'-a');
 const sc=await page.evaluate(()=>{const el=[...document.querySelectorAll('.study-question-body,.active-study>.question')].find(e=>e.scrollHeight>e.clientHeight+2);if(el){el.scrollTop=400;return el.className}return 'win:'+(scrollTo(0,500),scrollY)});
 await page.waitForTimeout(200);const before=await page.evaluate(()=>[...document.querySelectorAll('.study-question-body,.active-study>.question')].map(e=>e.scrollTop).join(',')+'|'+scrollY);
 const vis=page.locator('.choice').nth(15);await vis.evaluate(e=>e.click());await page.waitForTimeout(300);
 const after=await page.evaluate(()=>[...document.querySelectorAll('.study-question-body,.active-study>.question')].map(e=>e.scrollTop).join(',')+'|'+scrollY);console.log('SCROLL',v,sc,before,after,await page.locator('.choice.wrong,.choice.right').count());
 await page.locator('[data-pref="gradingMode"][data-pref-scope="study-deck"]').evaluate(e=>e.click());await page.waitForTimeout(300);await H.shot(page,'mm-'+v+'-scrolled');console.log('TOGGLE',v,await page.locator('[data-pref="gradingMode"]').isChecked(),await page.locator('.choice.wrong,.choice.right').count());await H.shot(page,'mm-'+v+'-b')});
