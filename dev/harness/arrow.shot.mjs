import {test,expect,devices} from '@playwright/test';import * as H from './helpers.mjs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
test('arrow',async({page})=>{await H.open(page);await H.newDeck(page,'s');await H.basic(page,'Q1','A1');await H.basic(page,'Q2','A2');await H.commitAndStudy(page);await page.waitForTimeout(500);
 await page.locator('.study-arrow [data-action="study-skip"],.study-arrow [data-action="study-next"]').first().tap();await page.waitForTimeout(170);await page.screenshot({path:'/home/claude/shots/arr-mid.png'});
 await page.waitForTimeout(600);console.log('pos',await page.locator('.study-jump-open').first().innerText(),await page.locator('.prompt').first().innerText());
 await page.locator('.study-arrow [data-action="study-prev"]').first().tap();await page.waitForTimeout(700);console.log('pos2',await page.locator('.study-jump-open').first().innerText());
});
