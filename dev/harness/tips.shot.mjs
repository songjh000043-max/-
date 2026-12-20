import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('tips',async({page,context})=>{test.setTimeout(60000);const W=Number(process.env.AW||1280),Hh=Number(process.env.AH||900);await page.setViewportSize({width:W,height:Hh});await context.grantPermissions(['clipboard-read','clipboard-write']);await H.open(page);
 await page.locator('#newDeck').click();await page.locator('[data-action="deck-attach"]').click();await page.waitForTimeout(500);
 const st=page.locator('#modal .ai-step[data-step="3"]');await st.scrollIntoViewIfNeeded();await st.screenshot({path:H.OUT+'tips-'+W+'.png'});
 await page.locator('#modal [data-action="copy-ai-tips"]').click();await page.waitForTimeout(300);
 const clip=await page.evaluate(()=>navigator.clipboard.readText());console.log('CLIP',clip.length,clip.slice(0,40),'…',clip.slice(-30));
 console.log('TOAST',await page.locator('#toast').innerText());
});
