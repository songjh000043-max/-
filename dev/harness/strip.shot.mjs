import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
const N=+(process.env.N||12),W=+(process.env.AW||1440),HH=+(process.env.AH||900);
test('strip',async({page})=>{await page.setViewportSize({width:W,height:HH});await H.open(page);await H.newDeck(page,'진행 칸');
 for(let i=1;i<=N;i++)await H.basic(page,'문제 '+i,'답 '+i);await H.commitAndStudy(page);
 // rate first 3: known, missed, known; skip 4th; then exit and press 학습 again
 for(const r of ['known','missed','known']){const pos=await page.locator('.study-position').textContent();await page.locator('[data-action="study-submit"]:visible,[data-action="study-reveal"]:visible').first().click();await page.locator('[data-action="study-rate"][data-rating="'+r+'"]').click();await page.waitForTimeout(250);if(await page.locator('.study-position').textContent()===pos)await page.locator('[data-action="study-next"]').click();await page.waitForTimeout(150)}
 await page.waitForTimeout(300);await H.shot(page,'strip-a-'+N+'-'+W);
 await page.locator('[data-action="study-skip"]').click().catch(()=>{});await page.locator('[data-action="study-exit"]').click();
 await page.locator('[data-action="study"][data-mode="continue"]').click();await page.waitForTimeout(400);
 console.log('POS',await page.locator('.study-position').textContent(),await page.locator('.prompt').first().textContent());await H.shot(page,'strip-b-'+N+'-'+W)});
