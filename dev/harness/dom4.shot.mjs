import {test,expect} from '@playwright/test';import {URL,OUT} from './helpers.mjs';
test('dom4',async({page})=>{await page.setViewportSize({width:1280,height:800});await page.goto(URL);await expect(page.locator('#main h1')).toHaveText('홈');
 const now=Date.now();const st={schema:2,folders:[{id:'sf',name:'공유 폴더',parentId:null,color:'none',shared:true}],decks:[{id:'d1',name:'D',folderId:null,color:'none',description:''},{id:'s1',name:'Shared S',folderId:'sf',color:'none',description:'',shared:true}],cards:[{id:'a0',deckId:'d1',type:'basic',front:'Q',back:'A'},{id:'a1',deckId:'d1',type:'basic',front:'Q',back:'A'},{id:'c1',deckId:'s1',type:'basic',front:'Q',back:'A'}],ratings:{a0:'known'},events:[{id:'a0',rating:'known',time:now-60000}],trash:[],media:{},settings:{layout:'list'}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(500);
 console.log(await page.evaluate(()=>document.querySelector('.recent-study .progress-track').outerHTML));
 await page.evaluate(()=>document.querySelector('[data-nav="shared"]').click());await page.waitForTimeout(500);
 console.log(await page.evaluate(()=>document.querySelector('.foldertile').outerHTML.slice(0,2500)));
});
