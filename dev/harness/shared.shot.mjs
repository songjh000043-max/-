import {test,expect,devices} from '@playwright/test';import {open} from './helpers.mjs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
test('shared',async({page})=>{await open(page);
 const st={schema:2,folders:[],decks:[{id:'s1',name:'The final test',folderId:null,color:'none',description:'',shared:true},{id:'s2',name:'00. 2026 소흡 2차 기본평가 아주 긴 제목',folderId:null,color:'#e57373',description:'',shared:true},{id:'m',name:'내 덱',folderId:null,color:'none',description:'설명'}],cards:[{id:'c1',deckId:'s1',type:'basic',front:'Q',back:'A'},{id:'c2',deckId:'s2',type:'basic',front:'Q',back:'A'}],ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await page.waitForTimeout(500);
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="home"]').click();await page.waitForTimeout(400);
 await page.screenshot({path:'/home/claude/shots/sh0.png'});const m=page.locator('.shared-section .decktile .tile-more').nth(1);if(await m.count()){await m.click();await page.waitForTimeout(300);await page.screenshot({path:'/home/claude/shots/sh1.png'})}
});
