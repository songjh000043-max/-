import {test,expect} from '@playwright/test';import {open,newDeck,basic,shot} from './helpers.mjs';
test('descjump',async({page})=>{await page.setViewportSize({width:1280,height:720});await open(page);
 for(let i=1;i<=9;i++){await newDeck(page,'Deck '+i);await page.locator('#workDescription,[data-field="description"],textarea[placeholder="간단한 설명"]').first().fill(i%2?'설명 '+i+' 줄\n두 번째 줄':'짧은 설명 '+i);await basic(page,'Q'+i,'A');await page.locator('[data-action="work-commit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();}
 await page.locator('#toast').evaluate(el=>el.hidden=true);
 const log=async l=>console.log(l,await page.evaluate(()=>Math.round(scrollY)));
 await page.mouse.wheel(0,500);await page.waitForTimeout(500);await log('start');
 await page.evaluate(()=>{let last=scrollY;addEventListener('scroll',()=>{if(Math.abs(scrollY-last)>2)console.log('SCROLL',Math.round(last),'->',Math.round(scrollY),document.activeElement?.className);last=scrollY})});
 page.on('console',m=>console.log('LOG',m.text()));
 for(const [w,h] of [[1280,720],[390,844]]){await page.setViewportSize({width:w,height:h});
 for(const off of [-20,60,300]){for(const n of [2,5]){const d=page.locator('.deck-description').nth(n);await d.evaluate((el,off)=>{const r=el.getBoundingClientRect();scrollBy(0,r.top-off)},off);await page.waitForTimeout(300);const y0=await page.evaluate(()=>Math.round(scrollY));
  await d.click({force:true});await page.waitForTimeout(300);const y1=await page.evaluate(()=>Math.round(scrollY));await page.keyboard.type(' 가');await page.keyboard.press('Enter');await page.keyboard.type('나');await page.waitForTimeout(200);const y2=await page.evaluate(()=>Math.round(scrollY));await page.keyboard.press('Escape');await page.waitForTimeout(400);const y3=await page.evaluate(()=>Math.round(scrollY));console.log('W',w,'off',off,'n',n,y0,y1,y2,y3)}}}
 await page.locator('.layout-switch button').last().click();await page.waitForTimeout(800);
 for(const [w,h] of [[1280,720],[390,844]]){await page.setViewportSize({width:w,height:h});
 for(const off of [-10,60,300]){for(const n of [2,5]){const d=page.locator('.deck-description').nth(n);await d.evaluate((el,off)=>{const r=el.getBoundingClientRect();scrollBy(0,r.top-off)},off);await page.waitForTimeout(300);const y0=await page.evaluate(()=>Math.round(scrollY));
  await d.click({force:true});await page.waitForTimeout(300);const y1=await page.evaluate(()=>Math.round(scrollY));await page.keyboard.type(' 가');await page.keyboard.press('Enter');await page.keyboard.type('나');await page.waitForTimeout(200);const y2=await page.evaluate(()=>Math.round(scrollY));await page.keyboard.press('Escape');await page.waitForTimeout(400);const y3=await page.evaluate(()=>Math.round(scrollY));console.log('LIST W',w,'off',off,'n',n,y0,y1,y2,y3)}}}
});
