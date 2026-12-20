import {test,expect} from '@playwright/test';import {URL,OUT} from './helpers.mjs';
test('cfm',async({page})=>{await page.setViewportSize({width:+process.env.AW||1280,height:+process.env.AH||800});await page.goto(URL);await expect(page.locator('#main h1')).toHaveText('홈');
 const st={schema:2,folders:[],decks:[{id:'d1',name:'Deck one',folderId:null,color:'none',description:''}],cards:[{id:'a',deckId:'d1',type:'basic',front:'Q',back:'A'}],ratings:{},events:[],trash:[],media:{},settings:{layout:'grid'}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(500);await page.screenshot({path:OUT+'cfm-home.png',clip:{x:200,y:70,width:1080,height:200}});
 await page.locator('.decktile [data-action="delete"]').click();await page.waitForTimeout(400);await page.screenshot({path:OUT+'cfm-del.png'});
});
