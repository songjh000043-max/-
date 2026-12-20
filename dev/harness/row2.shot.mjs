import {test} from '@playwright/test';import {open} from './helpers.mjs';
const W=+(process.env.AW||1600),H=+(process.env.AH||900);
test('rows2',async({page})=>{test.setTimeout(60000);await page.setViewportSize({width:W,height:H});await open(page);
 const state={schema:2,folders:[{id:'f',name:'해부',parentId:null,color:'none'}],decks:[{id:'d1',name:'Check list 1 Axial skeleton',folderId:null,color:'none',description:''},{id:'d2',name:'Check list 2 Shoulder',folderId:null,color:'none',description:''},{id:'d3',name:'Check list 3 Upper limb',folderId:null,color:'none',description:''}],
  cards:[{id:'c1',deckId:'d1',type:'basic',front:'q',back:'a'},{id:'c2',deckId:'d2',type:'basic',front:'q',back:'a'},{id:'c3',deckId:'d1',type:'basic',front:'q',back:'a'}],ratings:{c1:'known'},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(800);
 const t=page.locator('.decktile').first();await t.locator('.compact-progress').click();await page.waitForTimeout(400);await page.screenshot({path:'/home/claude/shots/r2-open.png'});
 await page.locator('.decktile').nth(1).locator('.tile-more').click();await page.waitForTimeout(450);await page.screenshot({path:'/home/claude/shots/r2-tray.png'});
 await page.mouse.click(5,H-5);await page.waitForTimeout(400);
 const b=await page.locator('.decktile').nth(2).boundingBox();await page.mouse.move(b.x+b.width*.3,b.y+b.height/2);await page.mouse.down();await page.waitForTimeout(250);await page.screenshot({path:'/home/claude/shots/r2-hold.png'});await page.mouse.move(b.x+b.width*.3,b.y+b.height/2-30,{steps:6});await page.mouse.move(b.x+b.width*.3,b.y+b.height/2-70,{steps:6});await page.waitForTimeout(150);await page.screenshot({path:'/home/claude/shots/r2-drag.png'});await page.mouse.up();await page.waitForTimeout(500);
 const c=await page.locator('.decktile').nth(1).boundingBox();await page.mouse.move(c.x+c.width*.3,c.y+c.height/2);await page.mouse.down();await page.waitForTimeout(700);await page.mouse.up();await page.waitForTimeout(500);console.log('selectMode',await page.locator('.selectionbar').count());await page.screenshot({path:'/home/claude/shots/r2-select.png'});
});
