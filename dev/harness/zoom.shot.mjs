import {test,expect} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
const OUT='/home/claude/shots/img/';const pic='data:image/jpeg;base64,'+fs.readFileSync('/home/claude/work/img/anat.jpg').toString('base64');
const state={schema:2,folders:[],decks:[{id:'d',name:'해부 땡시 사진',folderId:null,color:'none',description:''}],cards:[{id:'c1',deckId:'d',type:'image',front:'',back:'좌심실',frontMedia:['img'],note:'2024 해부 땡시 3번',explanation:'설명'}],ratings:{},events:[],trash:[],media:{img:{data:pic}},settings:{}};
test('zoom',async({page})=>{await page.setViewportSize({width:1280,height:800});await open(page);
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.locator('[data-nav="home"]').click();await page.locator('.decktile [data-action="study"][data-mode="continue"]').first().click();await page.waitForTimeout(700);
 const f=page.locator('.zoom-frame').first();const b=await f.boundingBox();console.log('frame',JSON.stringify(b));
 await page.mouse.move(b.x+b.width*.7,b.y+b.height*.3);for(let i=0;i<6;i++){await page.mouse.wheel(0,-120);await page.waitForTimeout(30)}
 console.log('zoomed',await f.getAttribute('data-zoom'),await f.evaluate(e=>e.firstElementChild.style.transform));await page.screenshot({path:OUT+'z1.png'});
 await page.mouse.down();await page.mouse.move(b.x+b.width*.5,b.y+b.height*.5,{steps:5});await page.mouse.up();console.log('panned',await f.evaluate(e=>e.firstElementChild.style.transform));
 console.log('viewer open?',await page.locator('.image-viewer,.iv,[class*=viewer]').count());
 const b2=await f.boundingBox();console.log('frame same',JSON.stringify(b2)===JSON.stringify(b));
 await page.mouse.dblclick(b.x+50,b.y+50);await page.waitForTimeout(300);console.log('reset',await f.getAttribute('data-zoom'),await f.evaluate(e=>e.firstElementChild.style.transform));
 await page.locator('[data-action="study-submit"]').first().click();await page.waitForTimeout(700);console.log('after reveal',JSON.stringify(await page.locator('.zoom-frame').first().boundingBox()));await page.screenshot({path:OUT+'z2.png'});
});
