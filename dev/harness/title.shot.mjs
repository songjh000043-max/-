import {test} from '@playwright/test';import {open} from './helpers.mjs';
test('title',async({page})=>{await page.setViewportSize({width:1280,height:850});await open(page);
 const state={schema:2,folders:[],decks:[{id:'d1',name:'Titles',folderId:null,color:'none',description:''}],cards:[{id:'c1',deckId:'d1',type:'mcq',front:'45세 남자가 건강검진에서 간접빌리루빈 상승 소견을 보였다. 가장 가능성 높은 진단은?',options:['A','B','C'],correctIndex:1,note:'2025 족보 12번 · 강정현'},{id:'c2',deckId:'d1',type:'cloze',front:'담관염의 3징후는 {{발열}}, {{황달}}이다.',back:'',note:'담관염'},{id:'c3',deckId:'d1',type:'basic',front:'No title card',back:'A'}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(800);
 await page.locator('[data-nav="home"]').click();await page.waitForTimeout(400);await page.locator('.decktile [data-action="open-deck"]').first().click();await page.waitForTimeout(700);
 await page.locator('.cardrow').first().locator('..').screenshot({path:'/home/claude/shots/rows.png'});
 await page.locator('[data-nav="home"]').click().catch(()=>{});await page.waitForTimeout(600);if(await page.locator('#modalDiscard').isVisible())await page.locator('#modalDiscard').click();await page.waitForTimeout(400);
 await page.locator('[data-action="study"][data-mode="continue"]').first().click();await page.waitForTimeout(600);await page.locator('.study-jump-open').first().click();await page.waitForTimeout(700);await page.locator('.jump-panel').screenshot({path:'/home/claude/shots/jump.png'});
});
