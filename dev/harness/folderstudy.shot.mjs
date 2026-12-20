import {test,expect} from '@playwright/test';import {open} from './helpers.mjs';
for(const [W,H,L] of [[1280,800,'grid'],[1280,800,'list'],[390,844,'grid']])test('folderstudy '+W+L,async({page})=>{await page.setViewportSize({width:1280,height:800});await open(page);
 const mk=(d,n)=>[...Array(n)].map((_,i)=>({id:d+i,deckId:d,type:'basic',front:d+' Q'+i,back:'A',frontMedia:[],backMedia:[]}));
 const state={schema:2,folders:[{id:'f',name:'소흡 2차 강화',parentId:null,color:'#4f8ff7'},{id:'g',name:'하위',parentId:'f',color:'none'}],decks:[{id:'a',name:'A 덱',folderId:'f',color:'#57c84d',description:''},{id:'b',name:'B 덱',folderId:'g',color:'#57c84d',description:''},{id:'r',name:'루트 덱',folderId:null,color:'#57c84d',description:''}],cards:[...mk('a',3),...mk('b',2),...mk('r',2)],ratings:{a0:'known',b1:'missed'},events:[],trash:[],media:{},settings:{sort:'manual',layout:L,theme:'system'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();
 await page.setViewportSize({width:W,height:H});await page.waitForTimeout(400);await page.screenshot({path:'/home/claude/shots/fs-home-'+W+L+'.png'});
 await page.locator('.foldertile').first().locator('.folder-open').click();await page.waitForTimeout(400);await page.screenshot({path:'/home/claude/shots/fs-in-'+W+L+'.png'});
 await page.locator('.folder-study-top').click();await expect(page.locator('.study-deck-name')).toHaveText('소흡 2차 강화');await page.waitForTimeout(300);await page.screenshot({path:'/home/claude/shots/fs-study-'+W+L+'.png'});
});
