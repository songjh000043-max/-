import {test} from '@playwright/test';import {open} from './helpers.mjs';
const W=+(process.env.AW||1280),H=+(process.env.AH||800);
test('dom3',async({page})=>{test.setTimeout(50000);await page.setViewportSize({width:W,height:H});await open(page);
 const state={schema:2,folders:[{id:'f',name:'해부',parentId:null,color:'none'},{id:'f2',name:'시종평',parentId:null,color:'none'},{id:'g',name:'하위',parentId:'f',color:'none'}],decks:[
  {id:'d1',name:'25-1_임종평_1교시',folderId:null,color:'none',description:''},{id:'d2',name:'25-1_임종평_2교시',folderId:null,color:'none',description:'설명 한 줄'},{id:'d3',name:'D3',folderId:null,color:'none',description:''},
  {id:'in1',name:'In1',folderId:'f',color:'none',description:''},{id:'in3',name:'In3',folderId:'f2',color:'none',description:''},{id:'in2',name:'In2',folderId:'g',color:'none',description:''}],
  cards:[...Array.from({length:1608},(_,i)=>({id:'z'+i,deckId:'in3',type:'basic',front:'q',back:'a'})),{id:'c1',deckId:'d1',type:'basic',front:'q',back:'a'},{id:'c2',deckId:'in1',type:'basic',front:'q',back:'a'},{id:'c3',deckId:'in2',type:'basic',front:'q',back:'a'},{id:'c4',deckId:'in2',type:'basic',front:'q',back:'a'}],
  ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(800);
 console.log(await page.evaluate(()=>{const t=document.querySelector('.decktile');const f=document.querySelector('.foldertile');const tree=(el,d=0)=>[...el.children].map(c=>' '.repeat(d)+c.tagName+'.'+String(c.className).slice(0,50)+'\n'+(d<4?tree(c,d+1):'')).join('');return tree(t)+'\n----\n'+tree(f)}));
});
