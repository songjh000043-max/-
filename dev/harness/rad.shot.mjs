import {test,expect} from '@playwright/test';import {URL,OUT} from './helpers.mjs';
test('rad',async({page})=>{await page.setViewportSize({width:1280,height:700});await page.goto(URL);await expect(page.locator('#main h1')).toHaveText('홈');
 const st={schema:2,folders:[{id:'f1',name:'A',parentId:null,color:'none'},{id:'f2',name:'B',parentId:null,color:'none'}],decks:[{id:'d1',name:'D1',folderId:null,color:'none',description:''},{id:'d2',name:'D2',folderId:null,color:'none',description:''}],cards:[],ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(600);
 console.log(await page.evaluate(()=>['.foldergrid.library-list','.foldertile:first-child','.foldertile:last-child','.deckgrid.library-list','.decktile:first-child','.decktile:last-child'].map(s=>{const e=document.querySelector(s);const c=getComputedStyle(e);return s+' r='+c.borderRadius+' ov='+c.overflow+' bd='+c.borderTopWidth}).join('\n')));
});
