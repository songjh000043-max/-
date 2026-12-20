import {test} from '@playwright/test';import {open} from './helpers.mjs';
const W=+(process.env.AW||1280),H=+(process.env.AH||800);
test('ovf',async({page})=>{test.setTimeout(50000);await page.setViewportSize({width:W,height:H});await open(page);
 const state={schema:2,folders:[{id:'f',name:'해부',parentId:null,color:'none'},{id:'f2',name:'시종평',parentId:null,color:'none'},{id:'g',name:'하위',parentId:'f',color:'none'}],decks:[
  {id:'d1',name:'25-1_임종평_1교시',folderId:null,color:'none',description:''},{id:'d2',name:'25-1_임종평_2교시',folderId:null,color:'none',description:'설명 한 줄'},{id:'d3',name:'D3',folderId:null,color:'none',description:''},
  {id:'in1',name:'In1',folderId:'f',color:'none',description:''},{id:'in3',name:'In3',folderId:'f2',color:'none',description:''},{id:'in2',name:'In2',folderId:'g',color:'none',description:''}],
  cards:[...Array.from({length:1608},(_,i)=>({id:'z'+i,deckId:'in3',type:'basic',front:'q',back:'a'})),{id:'c1',deckId:'d1',type:'basic',front:'q',back:'a'},{id:'c2',deckId:'in1',type:'basic',front:'q',back:'a'},{id:'c3',deckId:'in2',type:'basic',front:'q',back:'a'},{id:'c4',deckId:'in2',type:'basic',front:'q',back:'a'}],
  ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(800);
 for(const where of ['home','folder']){if(where==='folder'){await page.locator('.foldertile .folder-open').first().click();await page.waitForTimeout(800)}
 const r=await page.evaluate(()=>{const H=innerHeight,out=[];for(const el of document.querySelectorAll('body *')){const b=el.getBoundingClientRect();if(b.bottom+scrollY>H+1&&b.height>0&&getComputedStyle(el).position!=='fixed')out.push(el.tagName+'.'+String(el.className).slice(0,40)+' b'+Math.round(b.bottom+scrollY)+' h'+Math.round(b.height))}return{doc:document.documentElement.scrollHeight,body:document.body.scrollHeight,H,out:out.slice(0,12)}});console.log(where,JSON.stringify(r,null,1))}
});
