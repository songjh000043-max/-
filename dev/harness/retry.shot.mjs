import {test,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
test('retry',async({page})=>{test.setTimeout(120000);await open(page);
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:fs.readFileSync('/home/claude/tools/big2.json')});await page.locator('#modalOK').click();await page.waitForTimeout(1200);
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="home"]').click();await page.waitForTimeout(400);
 await page.locator('[data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(900);
 for(let k=0;k<6;k++){const c=await page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question').getAttribute('class');if(c.includes('study-type-basic')&&!c.includes('img'))break;await page.locator('.study-arrow [data-action="study-skip"],.study-arrow [data-action="study-next"]').first().evaluate(e=>e.click());await page.waitForTimeout(800)}
 await page.locator('[data-action="study-submit"]').first().evaluate(e=>e.click());await page.waitForTimeout(900);
 await page.locator('[data-action="study-retry-card"]').first().evaluate(e=>e.click());for(let i=0;i<4;i++){await page.screenshot({path:'/home/claude/shots/rt'+i+'.png'});await page.waitForTimeout(130)}
});
