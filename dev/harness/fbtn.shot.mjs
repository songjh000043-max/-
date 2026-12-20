import {test} from '@playwright/test';import {open} from './helpers.mjs';
const W=+(process.env.AW||1280),H=+(process.env.AH||800);
test('fbtn',async({page})=>{test.setTimeout(50000);await page.setViewportSize({width:W,height:H});await open(page);
 const state={schema:2,folders:[{id:'f',name:'해부',parentId:null,color:'none'},{id:'f2',name:'시종평',parentId:null,color:'none'},{id:'g',name:'하위',parentId:'f',color:'none'}],decks:[
  {id:'d1',name:'25-1_임종평_1교시',folderId:null,color:'none',description:''},{id:'d2',name:'25-1_임종평_2교시',folderId:null,color:'none',description:'설명 한 줄'},{id:'d3',name:'D3',folderId:null,color:'none',description:''},
  {id:'in1',name:'In1',folderId:'f',color:'none',description:''},{id:'in3',name:'In3',folderId:'f2',color:'none',description:''},{id:'in2',name:'In2',folderId:'g',color:'none',description:''}],
  cards:[...Array.from({length:1608},(_,i)=>({id:'z'+i,deckId:'in3',type:'basic',front:'q',back:'a'})),{id:'c1',deckId:'d1',type:'basic',front:'q',back:'a'},{id:'c2',deckId:'in1',type:'basic',front:'q',back:'a'},{id:'c3',deckId:'in2',type:'basic',front:'q',back:'a'},{id:'c4',deckId:'in2',type:'basic',front:'q',back:'a'}],
  ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(800);
 await page.screenshot({path:`/home/claude/shots/fbtn-${W}.png`});
 const info=await page.evaluate(()=>[...document.querySelectorAll('.foldertile,.decktile')].slice(0,3).map(t=>({cls:t.className,h:t.offsetHeight,kids:[...t.children].map(k=>k.className+':'+Math.round(k.getBoundingClientRect().left)+','+Math.round(k.getBoundingClientRect().top))})));console.log(JSON.stringify(info,null,1));
});
