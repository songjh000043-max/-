import {test,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
test('dbg',async({page})=>{test.setTimeout(120000);await open(page);
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:fs.readFileSync('/home/claude/tools/big.json')});await page.locator('#modalOK').click();await page.waitForTimeout(1200);
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="home"]').click();await page.waitForTimeout(300);
 await page.locator('[data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(900);
 console.log(await page.evaluate(()=>{const q=document.querySelector('.active-study>.study-stage>.question');const r=[q.className,q.scrollHeight,q.clientHeight,getComputedStyle(q).paddingBottom,getComputedStyle(q).display];q.style.paddingBottom='76px';r.push(q.scrollHeight,q.clientHeight);q.style.removeProperty('padding-bottom');return JSON.stringify(r)}));
});
