import {test,devices} from '@playwright/test';import {open} from './helpers.mjs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
test('blank',async({page})=>{await open(page);const state={schema:2,folders:[],decks:[{id:'d1',name:'빈칸',folderId:null,color:'none',description:''}],cards:[{id:'c1',deckId:'d1',type:'cloze',front:'TIPS는 간을 우회시켜 {{간성뇌증}}을 유발하므로, {{간성뇌증 병력이 있거나 간기능이 매우 나쁜(Child-Pugh C)}} 환자에서는 {{시행하지}} 않는다.',back:''}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(800);
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="home"]').click();await page.waitForTimeout(400);await page.locator('[data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(900);
 const q=page.locator('.active-study .question').first();await q.screenshot({path:'/home/claude/shots/bl0.png'});
 await page.locator('.blank[data-index="1"]').evaluate(e=>e.click());for(let i=1;i<4;i++){await page.waitForTimeout(110);await q.screenshot({path:'/home/claude/shots/bl'+i+'.png'})}await page.waitForTimeout(600);await q.screenshot({path:'/home/claude/shots/bl4.png'});
});
