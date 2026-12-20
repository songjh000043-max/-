// no-photo 주관식 reveal: where the question sits frame by frame (EXP=1 adds an explanation)
import {test} from '@playwright/test';import {open} from './helpers.mjs';
const W=+process.env.AW||1280,H=+process.env.AH||800;
test('np',async({page})=>{await page.setViewportSize({width:W,height:H});await open(page);
 const lib={schema:2,folders:[],decks:[{id:'d',name:'외과',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual'}}],cards:[{id:'c1',deckId:'d',type:'text',front:'심각한 약물 불응성 서행성 변비의 수술은?',back:'아전결장절제술',frontMedia:[],backMedia:[],explanation:process.env.EXP?'| 항목 | 내용 |\n|---|---|\n| 수술 | 아전결장절제술 + 회장직장문합 |\n| 적응증 | 서행성 변비, 약물 불응 |':''}],ratings:{},events:[],trash:[],media:{},settings:{}};
 if(await page.locator('#menu').isVisible())await page.locator('#menu').click();await page.locator('[data-nav="settings"]').click();
 await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(lib))});await page.locator('#modalOK').click();await page.waitForTimeout(400);
 await page.locator('[data-nav="home"]').click();await page.waitForTimeout(300);
 await page.evaluate(()=>{const b=[...document.querySelectorAll('[data-action="study"]')][0];b?.click()});await page.waitForTimeout(900);
 if(!await page.locator('.active-study').count()){await page.locator('.decktile h3').first().click();await page.waitForTimeout(400);await page.locator('.study-drawer [data-action="study"]').first().click();await page.waitForTimeout(900)}
 const Q='.active-study>.study-stage:not(.swipe-peek-stage)>.question';
 for(const round of ['reveal','retry']){
  const p=page.evaluate(Q=>new Promise(ok=>{const out=[],t0=performance.now();const f=()=>{const q=document.querySelector(Q+' .study-question-body>:is(.prompt,.sq-q)');const a=document.querySelector(Q+' .img-answer-row');const k0=0;const kids=[...document.querySelector(Q+' .study-question-body').children].map(e=>e.className.split(' ')[0]+(getComputedStyle(e).position==='absolute'?'(abs)':'')).join(',');if(out.length<3||out.length==20)out.push(kids);out.push(Math.round(performance.now()-t0)+':'+(q?Math.round(q.getBoundingClientRect().top):'-')+'/'+(a?Math.round(a.getBoundingClientRect().top)+'h'+Math.round(a.getBoundingClientRect().height):'-'));if(performance.now()-t0<900)requestAnimationFrame(f);else ok(out)};f()}),Q);
  await page.keyboard.press('KeyW');const r=await p;console.log(round,r.filter((_,i)=>i<8||i%6==0).join(' '));await page.waitForTimeout(300);await page.screenshot({path:'/home/claude/shots/np-'+round+(process.env.EXP?'-exp':'')+'.png'})}
});
