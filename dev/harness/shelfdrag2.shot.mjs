import {test,expect} from '@playwright/test';import {open,newDeck,basic,shot} from './helpers.mjs';
test('shelfdrag2',async({page})=>{await page.setViewportSize({width:1440,height:860});await open(page);
 for(const [n,list] of [['Source',['A','B','C','D','E']],['Target',['T1','T2','T3','T4','T5','T6']]]){await newDeck(page,n);for(const q of list)await basic(page,q,q+'!');await page.locator('[data-action="work-commit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();}
 await page.reload();await expect(page.locator('#main h1')).toBeVisible();
 const tile=page.locator('.decktile').filter({hasText:'Target'});await tile.getByRole('button',{name:'덱 편집'}).first().click();await page.waitForTimeout(600);
 await page.locator('[data-action="work-copy"]').first().click();await page.waitForTimeout(900);await page.locator('[data-action="shelf-deck"]').first().click();await page.waitForTimeout(400);
 page.on('console',m=>console.log('LOG',m.text()));
 await page.evaluate(()=>{for(const t of ['pointerdown','pointerup','pointercancel','lostpointercapture','dragstart'])document.addEventListener(t,e=>console.log(t,e.target.className?.baseVal??e.target.className,scrollY),true)});
 for(let k=0;k<2;k++){const h=page.locator('.shelf-card [data-transfer-kind]').nth(k);await h.scrollIntoViewIfNeeded();await page.waitForTimeout(200);const a=await h.boundingBox(),rows=page.locator('.work-target .cardrow'),b=await rows.nth(2).boundingBox();
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:4});console.log('ghost',await page.locator('.transfer-ghost').count());await page.mouse.up();await page.waitForTimeout(400);console.log('rows after',k,await rows.count());await shot(page,'sd2-'+k)}
});
