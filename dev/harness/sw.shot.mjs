import {test} from '@playwright/test';import {open} from './helpers.mjs';
const W=+(process.env.AW||1280),H=+(process.env.AH||800);
test('swipe rows',async({page})=>{test.setTimeout(50000);await page.setViewportSize({width:W,height:H});await open(page);
 const state={schema:2,folders:[{id:'f',name:'해부',parentId:null,color:'none'},{id:'g',name:'하위',parentId:'f',color:'none'}],decks:[
  {id:'d1',name:'25-1_임종평_1교시',folderId:null,color:'none',description:''},{id:'d2',name:'25-1_임종평_2교시',folderId:null,color:'none',description:'설명 한 줄'},{id:'d3',name:'D3',folderId:null,color:'none',description:''},
  {id:'in1',name:'In1',folderId:'f',color:'none',description:''},{id:'in2',name:'In2',folderId:'g',color:'none',description:''}],
  cards:[{id:'c1',deckId:'d1',type:'basic',front:'q',back:'a'},{id:'c2',deckId:'in1',type:'basic',front:'q',back:'a'},{id:'c3',deckId:'in2',type:'basic',front:'q',back:'a'},{id:'c4',deckId:'in2',type:'basic',front:'q',back:'a'}],
  ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(800);
 await page.screenshot({path:`/home/claude/shots/sw-${W}-a.png`});
 await page.locator('.decktile').filter({hasText:'2교시'}).locator('.tile-more').click();await page.waitForTimeout(500);
 await page.screenshot({path:`/home/claude/shots/sw-${W}-b.png`});
 // swipe the folder with the mouse
 await page.mouse.click(5,H-5);await page.waitForTimeout(400);
 const f=await page.locator('.foldertile').first().boundingBox();await page.mouse.move(f.x+f.width*.6,f.y+f.height/2);await page.mouse.down();await page.mouse.move(f.x+f.width*.6-60,f.y+f.height/2+3,{steps:6});
 await page.screenshot({path:`/home/claude/shots/sw-${W}-c.png`});await page.mouse.move(f.x+f.width*.6-160,f.y+f.height/2+3,{steps:6});await page.mouse.up();await page.waitForTimeout(500);
 await page.screenshot({path:`/home/claude/shots/sw-${W}-d.png`});
 console.log('open rows',await page.locator('.more-open').count());
});
