import {test} from '@playwright/test';import {open} from './helpers.mjs';
test('wheel',async({page})=>{await page.setViewportSize({width:1280,height:800});await open(page);
 const state={schema:2,folders:[],decks:[{id:'d',name:'D',folderId:null,color:'none',description:''}],cards:[{id:'c2',deckId:'d',type:'basic',front:'q2',back:'a2'}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(600);await page.locator('[data-action="study"]').first().click();await page.waitForTimeout(800);
 await page.mouse.move(640,400);await page.mouse.wheel(0,300);await page.waitForTimeout(300);console.log('Y',await page.evaluate(()=>scrollY));
 await page.locator('[data-action="study-exit"]').click();await page.waitForTimeout(500);console.log('home overflow',await page.evaluate(()=>getComputedStyle(document.documentElement).overflow));
});
