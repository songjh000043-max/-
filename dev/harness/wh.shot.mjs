import {test} from '@playwright/test';import {open} from './helpers.mjs';
const W=+(process.env.AW||1280),H=+(process.env.AH||800);
test('wh',async({page})=>{test.setTimeout(50000);await page.setViewportSize({width:W,height:H});await open(page);
 const state={schema:2,folders:[{id:'f',name:'해부',parentId:null,color:'none'},{id:'f2',name:'시종평 아주 긴 폴더 이름이 여기까지 계속 이어집니다 정말 길어요',parentId:null,color:'none'},{id:'g',name:'하위',parentId:'f',color:'none'}],decks:[
  {id:'d1',name:'25-1_임종평_1교시',folderId:null,color:'none',description:''},{id:'d2',name:'25-1_임종평_2교시',folderId:null,color:'none',description:'설명 한 줄'},{id:'d3',name:'D3',folderId:null,color:'none',description:''},
  {id:'in1',name:'In1',folderId:'f',color:'none',description:''},{id:'in3',name:'In3',folderId:'f2',color:'none',description:''},{id:'in2',name:'In2',folderId:'g',color:'none',description:''}],
  cards:[...Array.from({length:1608},(_,i)=>({id:'z'+i,deckId:'in3',type:'basic',front:'q',back:'a'})),{id:'c1',deckId:'d1',type:'basic',front:'q',back:'a'},{id:'c2',deckId:'in1',type:'basic',front:'q',back:'a'},{id:'c3',deckId:'in2',type:'basic',front:'q',back:'a'},{id:'c4',deckId:'in2',type:'basic',front:'q',back:'a'}],
  ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(800);
 await page.screenshot({path:`/home/claude/shots/wh-${W}-0.png`});
 const r=await page.locator('.foldertile').nth(1).boundingBox();await page.mouse.move(r.x+r.width*.5,r.y+r.height/2);
 await page.evaluate(()=>{const m=document.querySelector('#main');m.innerHTML=m.innerHTML});// stale target like after a redraw
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(500);
 for(let i=0;i<4;i++){await page.mouse.wheel(30,0);await page.waitForTimeout(16)}
 await page.screenshot({path:`/home/claude/shots/wh-${W}-1.png`});
 await page.waitForTimeout(500);await page.screenshot({path:`/home/claude/shots/wh-${W}-2.png`});
 console.log('open',await page.locator('.foldertile').nth(1).evaluate(t=>t.className), await page.evaluate(()=>document.documentElement.scrollHeight+'/'+innerHeight));
 for(let i=0;i<6;i++){await page.mouse.wheel(-40,0);await page.waitForTimeout(16)}await page.waitForTimeout(500);
 console.log('after',await page.locator('.foldertile').nth(1).evaluate(t=>t.className));
});
