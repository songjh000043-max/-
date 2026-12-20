import {test} from '@playwright/test';import {open} from './helpers.mjs';
const W=+(process.env.AW||1280),H=+(process.env.AH||800),L=process.env.L||'grid';
test('grid drag',async({page})=>{test.setTimeout(50000);await page.setViewportSize({width:W,height:H});await open(page);
 const state={schema:2,folders:[{id:'f',name:'해부',parentId:null,color:'none'}],decks:[{id:'d1',name:'25-1_임종평_1교시',folderId:null,color:'none',description:'설명 하나'},{id:'d2',name:'D2 덱',folderId:null,color:'#4c9be8',description:''},{id:'d3',name:'D3',folderId:null,color:'none',description:''}],
  cards:[{id:'c1',deckId:'d1',type:'basic',front:'q',back:'a'}],ratings:{},events:[],trash:[],media:{},settings:{layout:L}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(800);
 const t=page.locator('.decktile').first();const b=await t.boundingBox();await page.screenshot({path:`/home/claude/shots/gd-${L}-0.png`});
 await page.mouse.move(b.x+b.width/2,b.y+20);await page.mouse.down();await page.mouse.move(b.x+b.width/2+40,b.y+50,{steps:5});await page.mouse.move(b.x+b.width/2+180,b.y+60,{steps:8});await page.waitForTimeout(300);
 await page.screenshot({path:`/home/claude/shots/gd-${L}-1.png`});await page.mouse.up();
});
