import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
test('swipe',async({page})=>{await H.open(page);await H.newDeck(page,'s');await H.basic(page,'Q1','A1');await H.basic(page,'Q2','A2');await H.commitAndStudy(page);await page.waitForTimeout(400);
 const swipe=(dx)=>page.evaluate(dx=>{const q=document.querySelector('.active-study>.question');const mk=(x,y)=>new Touch({identifier:1,target:q,clientX:x,clientY:y});q.dispatchEvent(new TouchEvent('touchstart',{touches:[mk(200,400)],changedTouches:[mk(200,400)],bubbles:true}));q.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[mk(200+dx,405)],bubbles:true}))},dx);
 await swipe(-150);await expect(page.locator('.study-position')).toHaveText('2 / 2');console.log('next ok');await swipe(150);await expect(page.locator('.study-position')).toHaveText('1 / 2');console.log('prev ok');
});
