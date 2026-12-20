import {test,expect} from '@playwright/test';import {open} from './helpers.mjs';
test('fold2',async({page})=>{await page.setViewportSize({width:1280,height:800});await open(page);
 const st={schema:2,folders:[],decks:[{id:'a',name:'x',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual'}}],cards:[{id:'s1',deckId:'a',type:'mcq',front:'Q',options:['a','b'],correctIndex:0,explanation:'exp text'}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await page.locator('[data-nav="home"]').click();
 await page.locator('[data-action="study"][data-mode="continue"]').first().click();await page.locator('[data-action="study-choice"]').first().evaluate(e=>e.click());await page.waitForTimeout(600);
 const f=page.locator('.active-study .sx-fold'),b=await f.boundingBox();await page.mouse.click(b.x+b.width/2,b.y+b.height/2);await page.waitForTimeout(500);console.log('FOLDED',await page.evaluate(()=>document.documentElement.className));
 await page.mouse.click(b.x+b.width/2,b.y+b.height/2);await page.waitForTimeout(100);const b2=await f.boundingBox();await page.mouse.click(b2.x+b2.width/2,b2.y+b2.height/2);await page.waitForTimeout(500);console.log('CLICK2',await page.evaluate(()=>document.documentElement.className));
 await page.keyboard.press('KeyF');await page.waitForTimeout(500);console.log('F',await page.evaluate(()=>document.documentElement.className));
});
