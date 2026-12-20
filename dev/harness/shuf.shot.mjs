import {test,expect} from '@playwright/test';
import {open} from './helpers.mjs';
const N=30;const cards=[...Array(N)].map((_,i)=>({id:'m'+i,deckId:'a',type:'mcq',front:'Q'+i,options:['A','B','C','D','E'],correctIndex:i%5}));
const st={schema:2,folders:[],decks:[{id:'a',name:'Shuf',folderId:null,color:'none',description:'',studySettings:{shuffleChoices:true,random:false,gradingMode:'individual'}}],cards,ratings:{},events:[],trash:[],media:{},settings:{autoCorrectQuiz:false}};
test('shuf',async({page})=>{test.setTimeout(120000);await page.setViewportSize({width:1280,height:800});await open(page);
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.locator('[data-nav="home"]').evaluate(e=>e.click());await page.locator('.decktile [data-action="study"][data-mode="continue"]').click();await page.waitForTimeout(600);
 const pos=[];const orders=[];
 for(let k=0;k<N;k++){const ord=await page.locator('.choice[data-index]').evaluateAll(els=>els.map(e=>+e.dataset.index));orders.push(ord.join(''));pos.push(ord.indexOf(k%5));
  // answer wrong first then grade view
  const wrongIdx=ord.find(x=>x!==k%5);await page.locator('.choice[data-index="'+wrongIdx+'"]').evaluate(e=>e.click());await page.waitForTimeout(250);
  const ord2=await page.locator('.choice[data-index]').evaluateAll(els=>els.map(e=>+e.dataset.index));if(ord2.join('')!==ord.join(''))console.log('ORDER CHANGED AFTER GRADE',k,ord.join(''),ord2.join(''));
  await page.locator('[data-action="study-next"],[data-action="study-skip"]').first().evaluate(e=>e.click());await page.waitForTimeout(300)}
 console.log('correct displayed positions',pos.join(','));console.log('orders',orders.join(' '));
});
