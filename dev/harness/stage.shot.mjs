import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('stage',async({page})=>{test.setTimeout(90000);await page.setViewportSize({width:Number(process.env.AW||1280),height:Number(process.env.AH||800)});await H.open(page);await H.newDeck(page,'stage');
 await H.mcq(page,'객관식 질문입니다. 가장 알맞은 것은?','첫째\n둘째\n셋째\n넷째','2');await H.basic(page,'둘째 문제','답2');await H.commitAndStudy(page);await page.waitForTimeout(500);const W=process.env.AW||1280;
 await page.screenshot({path:H.OUT+'st-'+W+'-before.png'});await page.locator('[data-action="study-reveal"]').click();await page.waitForTimeout(900);await page.screenshot({path:H.OUT+'st-'+W+'-after.png'});
 const known=page.locator('.dock-item[data-dock="known"]'),retry=page.locator('.dock-item[data-dock="retry"]');const a=await known.boundingBox(),b=await retry.boundingBox();
 await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();for(let i=1;i<=12;i++){await page.mouse.move(a.x+a.width/2-(a.x-b.x)*i/12,a.y+a.height/2);await page.waitForTimeout(16)}await page.screenshot({path:H.OUT+'st-'+W+'-drag.png'});await page.mouse.up();await page.waitForTimeout(400);
 console.log('ORDER',await page.locator('.dock-item').evaluateAll(e=>e.map(x=>x.dataset.dock).join()),await page.locator('.prompt').first().innerText());await page.screenshot({path:H.OUT+'st-'+W+'-dropped.png'});
});
