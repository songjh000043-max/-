import {test} from '@playwright/test';import {open,newDeck} from './helpers.mjs';
test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
test('learn',async({page})=>{await open(page);await newDeck(page,'설정 보기');await page.waitForTimeout(500);const el=page.locator('.work-learning').first();await el.scrollIntoViewIfNeeded();await el.screenshot({path:'/home/claude/shots/learn.png'})});
