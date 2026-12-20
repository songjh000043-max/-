import {test,expect} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
test('dom',async({page})=>{await page.setViewportSize({width:+process.env.AW||1280,height:800});await open(page);
 const lib=JSON.parse(fs.readFileSync(process.env.LIB||'/home/claude/work/sweep-lib.json','utf8'));if(process.env.GRID)lib.settings.layout='grid';
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(lib))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.locator('[data-nav="home"]').click();await page.waitForTimeout(600);
 console.log(await page.evaluate(new Function(process.env.JS)));
});
