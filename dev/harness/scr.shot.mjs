import {test} from '@playwright/test';import fs from 'fs';import {open} from './helpers.mjs';
const pic='data:image/jpeg;base64,'+fs.readFileSync('/home/claude/work/img/anat.jpg').toString('base64');
for(const [W,H] of [[1280,800],[1512,860],[1440,900],[1728,1000]])test('scroll '+W,async({page})=>{test.setTimeout(60000);await page.setViewportSize({width:W,height:H});await open(page);
 const state={schema:2,folders:[],decks:[{id:'d',name:'Check list 1 Axial skeleton (skull)',folderId:null,color:'none',description:''}],
  cards:[{id:'c1',deckId:'d',type:'image',front:'',back:'internal acoustic opening',explanation:'설명',frontMedia:['img'],note:'머리뼈정리.pdf 8쪽 · Anterior cranial fossa'},{id:'c2',deckId:'d',type:'basic',front:'q2',back:'a2'},{id:'c3',deckId:'d',type:'mcq',front:'Q3 문제 '.repeat(5),options:['a','b','c','d','e'],correctIndex:1,explanation:'해설'}],
  ratings:{},events:[],trash:[],media:{img:{data:pic}},settings:{}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(600);
 await page.locator('[data-action="study"][data-mode="continue"]').first().click();
 const m=()=>page.evaluate(()=>{const q=document.querySelector('.active-study>.study-stage>.question,.active-study .question');const se=document.scrollingElement;const over=[...document.querySelectorAll('.active-study *')].filter(e=>{const cs=getComputedStyle(e);return /(auto|scroll)/.test(cs.overflowY)&&e.scrollHeight>e.clientHeight+0}).map(e=>e.className.slice(0,40)+':'+(e.scrollHeight-e.clientHeight));return 'doc '+(se.scrollHeight-innerHeight)+' body '+(document.body.scrollHeight-innerHeight)+' | '+over.join(' ; ')});
 for(const step of ['c1','c1rev','c2','c2rev','c3','c3rev']){await page.waitForTimeout(700);console.log(W,step,await m());if(step.endsWith('rev'))await page.keyboard.press('KeyT');else await page.keyboard.press('KeyW')}
});
