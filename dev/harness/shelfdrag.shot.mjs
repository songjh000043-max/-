import {test,expect} from '@playwright/test';import {open,newDeck,basic,shot} from './helpers.mjs';
test('shelfdrag',async({page})=>{await page.setViewportSize({width:1280,height:800});await open(page);await newDeck(page,'Source');for(const q of ['A','B','C'])await basic(page,q,q+'!');
 await page.locator('[data-action="work-commit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();
 await newDeck(page,'Target');await page.locator('[data-action="work-copy"]').first().click();await page.locator('[data-action="shelf-deck"]').click();
 page.on('console',m=>console.log('LOG',m.text()));
 await page.evaluate(()=>{for(const t of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','gotpointercapture'])document.addEventListener(t,e=>{if(t!=='pointermove')console.log(t,e.target.className||e.target.tagName,scrollY)},true)});
 await page.waitForTimeout(1200);await shot(page,'shelf-open');for(let k=0;k<2;k++){const hh=page.locator('[data-transfer-kind]').first();await hh.scrollIntoViewIfNeeded();await page.waitForTimeout(300);const handle=page.locator('[data-transfer-kind]').first(),drop=page.locator('.work-target');const a=await handle.boundingBox(),b=await drop.boundingBox();console.log('box',JSON.stringify(a),JSON.stringify(b));
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+40,{steps:15});console.log('ghost',await page.locator('.transfer-ghost').count());await page.mouse.up();await page.waitForTimeout(300);console.log('rows after',k,await page.locator('.cardrow').count())}
});
