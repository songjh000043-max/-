import {test} from '@playwright/test';import {open} from './helpers.mjs';
for(const [W,H] of [[1600,900],[390,844]])test('pr'+W,async({page})=>{await page.setViewportSize({width:W,height:H});await open(page);
 const state={schema:2,folders:[{id:'f',name:'해부',parentId:null,color:'none'}],decks:[{id:'d1',name:'덱',folderId:null,color:'none',description:''}],cards:[],ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(500);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(600);
 console.log(W,await page.evaluate(()=>[...document.querySelectorAll('.library-list :is(.decktile,.foldertile)')].map(t=>{const c=getComputedStyle(t);return t.className.split(' ')[0]+' pr='+c.paddingRight+' pl='+c.paddingLeft+' h='+Math.round(t.getBoundingClientRect().height)+' disp='+c.display+' box='+c.boxSizing}).join(' | ')));
});
