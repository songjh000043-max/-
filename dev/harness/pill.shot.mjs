import {test,expect} from '@playwright/test';import fs from 'fs';
import {open} from './helpers.mjs';
const png='data:image/png;base64,'+fs.readFileSync('/home/claude/shots/fs-home-1280grid.png').toString('base64');
const long=i=>'선지 '+(i+1)+' — 간경변 환자에서 복수와 함께 나타나는 검사 소견으로 알부민 감소, 프로트롬빈 시간 연장, 혈소판 감소가 동반되는 경우를 설명하는 긴 문장';
const cards=[{id:'m1',deckId:'a',type:'mcq',front:'다음 중 옳은 것을 모두 고르시오. '+'긴 발문 '.repeat(30),back:'',options:[...Array(9)].map((_,i)=>long(i)),correctIndices:[0,2,4]},
 {id:'m2',deckId:'a',type:'mcq',front:'사진 보고 옳은 것 두 개',back:'',frontMedia:['img'],options:[...Array(8)].map((_,i)=>long(i)),correctIndices:[1,3]}];
const st={schema:2,folders:[],decks:[{id:'a',name:'Fav deck',folderId:null,color:'none',description:''}],cards,ratings:{},events:[],trash:[],media:{img:{data:png}},settings:{}};
for(const [W,H] of [[1280,800],[1000,640],[390,760],[1440,900]])test('pill '+W,async({page})=>{test.setTimeout(90000);await page.setViewportSize({width:1280,height:800});await open(page);
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.setViewportSize({width:W,height:H});await page.locator('[data-nav="home"]').evaluate(e=>e.click());await page.waitForTimeout(300);
 await page.locator('.decktile [data-action="study"][data-mode="continue"]').click();await page.waitForTimeout(800);
 for(const k of [0,1]){
  if(k===1){await page.locator('[data-action="study-skip"],[data-action="study-next"]').first().evaluate(e=>e.click());await page.waitForTimeout(800)}
  await page.locator('[data-action="study-choice"]').first().evaluate(e=>e.click());await page.waitForTimeout(1300);
  const report=async tag=>console.log(W,'card',k,tag,JSON.stringify(await page.evaluate(()=>{const c=document.querySelector('.mcq-count');if(!c)return 'none';const r=c.getBoundingClientRect();const hb=document.querySelector('header').getBoundingClientRect().bottom;const h=document.querySelector('.study-card-head').getBoundingClientRect();
   const sc=[...document.querySelectorAll('.active-study *')].filter(e=>e.scrollHeight>e.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(e).overflowY)).map(e=>e.className.split(' ')[0]+':'+e.scrollTop+'/'+(e.scrollHeight-e.clientHeight));
   return {countTop:Math.round(r.top),headBottom:Math.round(h.bottom),hdr:Math.round(hb),winY:scrollY,maxY:document.documentElement.scrollHeight-innerHeight,sc}})));
  await report('start');
  // scroll every scroller and the page down
  const ch=await page.evaluate(()=>{const sc=[...document.querySelectorAll('.active-study *')].find(e=>e.scrollHeight>e.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(e).overflowY));const r=(sc||document.querySelector('.study-choices,.question')).getBoundingClientRect();return {x:r.left+r.width/2,y:Math.min(innerHeight-120,Math.max(r.top,0)+Math.min(r.height,innerHeight)/2)}});await page.mouse.move(ch.x,ch.y);for(let j=0;j<4;j++){await page.mouse.wheel(0,150);await page.waitForTimeout(150);await report('wheel'+j)}await page.screenshot({path:'/home/claude/shots/pill-'+W+'-'+k+'.png'});
  await page.screenshot({path:'/home/claude/shots/pill-'+W+'-'+k+'.png'});
  await page.evaluate(()=>{scrollTo(0,0);for(const e of document.querySelectorAll('.active-study *'))e.scrollTop=0});await page.waitForTimeout(300);
 }
});
