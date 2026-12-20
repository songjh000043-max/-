import {test,expect,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
if(process.env.MOB){const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d)}
test('modes',async({page})=>{test.setTimeout(90000);const M=!!process.env.MOB,W=+process.env.AW||1280,T=M?'mob':String(W);if(!M)await page.setViewportSize({width:1280,height:800});await open(page);
 const lib=JSON.parse(fs.readFileSync('/home/claude/work/sweep-lib.json','utf8'));for(let i=0;i<14;i++)lib.cards.push({id:'x'+i,deckId:'d1',type:'text',front:'추가 '+i,back:'장기 '+i,frontMedia:[],backMedia:[]});
 const nav=async n=>{if(await page.locator('#menu').isVisible()){await page.locator('#menu').click();await page.waitForTimeout(350)}await page.locator('[data-nav="'+n+'"]').click();await page.waitForTimeout(600)};
 await nav('settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(lib))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 if(!M)await page.setViewportSize({width:W,height:800});await nav('home');await page.addStyleTag({content:'#toast{display:none!important}'});
 const sh=n=>page.screenshot({path:'/home/claude/shots/modes-'+T+'-'+n+'.png'});
 await page.locator('.decktile[data-item-id="d1"] h3').first().click();await page.waitForTimeout(500);await sh(1);
 await page.locator('.decktile[data-item-id="d1"] [data-action="study-mcq-pick"]').first().click();await page.waitForTimeout(400);await sh(2);
 await page.locator('.mcq-pick [data-count="15"]').click();await page.waitForTimeout(1200);await sh(3);
 await page.locator('.active-study [data-action="study-exit"]').first().click();await page.waitForTimeout(700);
 await page.locator('.layout-switch [data-value="grid"]').first().evaluate(e=>e.click());await page.waitForTimeout(600);await sh(4);
});
