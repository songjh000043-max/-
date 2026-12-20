import {test} from '@playwright/test';import {open} from './helpers.mjs';
const W=+(process.env.AW||1280),H=+(process.env.AH||800);
test('tray anim',async({page})=>{test.setTimeout(60000);await page.setViewportSize({width:W,height:H});await open(page);
 const state={schema:2,folders:[{id:'f',name:'해부',parentId:null,color:'none'}],decks:[
  {id:'d1',name:'25-1_임종평_1교시',folderId:null,color:'none',description:''},{id:'d2',name:'25-1_임종평_2교시',folderId:null,color:'none',description:'설명 한 줄'},{id:'d3',name:'D3',folderId:null,color:'none',description:''}],
  cards:[{id:'c1',deckId:'d1',type:'basic',front:'q',back:'a'},{id:'c2',deckId:'d2',type:'basic',front:'q',back:'a'}],
  ratings:{c2:'missed'},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(800);
 const row=page.locator('.decktile').filter({hasText:'2교시'});
 if(process.env.DRAWER){await row.locator('.deck-total').click();await page.waitForTimeout(500)}
 await page.screenshot({path:`/home/claude/shots/tray-${W}-0.png`});
 const cdp=await page.context().newCDPSession(page);await cdp.send('Animation.enable');await cdp.send('Animation.setPlaybackRate',{playbackRate:.2});
 const probe=()=>page.evaluate(()=>{const t=[...document.querySelectorAll('.decktile')].find(x=>x.textContent.includes('2교시'));const r=s=>{const e=t.querySelector(s);if(!e)return '-';const b=e.getBoundingClientRect();return Math.round(b.x)+','+Math.round(b.y)+' '+Math.round(b.width)+'x'+Math.round(b.height)};return [r('.deck-intro'),r('.compact-progress'),r('.studybuttons'),r('.tile-more'),r('.row-actions'),r('.study-drawer')].join(' | ')});
 console.log('before',await probe());
 await row.locator('.tile-more').click();
 for(let i=0;i<8;i++){await page.waitForTimeout(150);console.log('open'+i,await probe());if(i==2)await page.screenshot({path:`/home/claude/shots/tray-${W}-1.png`})}
 await page.screenshot({path:`/home/claude/shots/tray-${W}-2.png`});
 await row.locator('.tile-more').click();
 for(let i=0;i<8;i++){await page.waitForTimeout(150);console.log('close'+i,await probe());if(i==2)await page.screenshot({path:`/home/claude/shots/tray-${W}-3.png`})}
});
