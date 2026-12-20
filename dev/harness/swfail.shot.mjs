import {test,expect,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
test('swfail',async({page})=>{await open(page);const errs=[];page.on('pageerror',e=>errs.push('PE '+e.stack));page.on('console',m=>{if(m.type()==='error')errs.push('CE '+m.text())});
 const cards=[];for(let i=0;i<4;i++)cards.push({id:'m'+i,deckId:'a',type:i%2?'basic':'mcq',front:'Q'+i,back:'B'+i,options:['a','b','c'],correctIndex:1});
 const st={schema:2,folders:[],decks:[{id:'a',name:'D',folderId:null,color:'none',description:''}],cards,ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await page.waitForTimeout(500);
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="home"]').click();await page.waitForTimeout(300);
 await page.locator('[data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(600);
 const swipe=dx=>page.evaluate(async dx=>{const q=document.querySelector('.active-study>.study-stage>.question');const mk=(x,y)=>new Touch({identifier:1,target:q,clientX:x,clientY:y});q.dispatchEvent(new TouchEvent('touchstart',{touches:[mk(200,300)],changedTouches:[mk(200,300)],bubbles:true,cancelable:true}));for(let i=1;i<=8;i++){await new Promise(r=>setTimeout(r,16));q.dispatchEvent(new TouchEvent('touchmove',{touches:[mk(200+dx*i/8,302)],changedTouches:[mk(200+dx*i/8,302)],bubbles:true,cancelable:true}))}q.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[mk(200+dx,302)],bubbles:true,cancelable:true}))},dx);
 for(let k=0;k<3;k++){await swipe(-170);await page.waitForTimeout(700);console.log('toast',await page.locator('#toast').evaluate(e=>e.hidden?'':e.textContent))}
 await swipe(170);await page.waitForTimeout(700);console.log('toast',await page.locator('#toast').evaluate(e=>e.hidden?'':e.textContent));
 console.log(errs.join('\n'));
});
