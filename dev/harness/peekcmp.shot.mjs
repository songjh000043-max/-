import {test,expect,devices} from '@playwright/test';import {open} from './helpers.mjs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
test('peekcmp',async({page})=>{await open(page);
 const cards=[{id:'a',deckId:'a',type:'basic',front:'짧은 문제',back:'B'},{id:'b',deckId:'a',type:'basic',front:'강화평가 #12 · 김승업 다음 이 자리 교수님과 정답 선지는? 조금 더 긴 문제로 줄바꿈을 확인합니다',back:'B2',note:'강화평가 출제 순서',source:'2026 소화와 흡수 2차 기본평가 순서 기준'},{id:'c',deckId:'a',type:'mcq',front:'45세 남자가 건강검진에서 간접빌리루빈 상승. 진단은?',options:['Dubin-Johnson syndrome','Crigler-Najjar syndrome type 1','Acute viral hepatitis',"Gilbert's syndrome",'Chronic viral hepatitis'],correctIndex:3,back:'해설'}];
 const st={schema:2,folders:[],decks:[{id:'a',name:'강화 순서',folderId:null,color:'none',description:'',studySettings:{shuffleChoices:true}}],cards,ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await page.waitForTimeout(500);
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="home"]').click();await page.waitForTimeout(300);
 await page.locator('[data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(700);
 const info=sel=>page.evaluate(sel=>{const q=document.querySelector(sel);if(!q)return null;const p=q.querySelector('.prompt'),r=p.getBoundingClientRect(),n=q.querySelector('.study-card-note');return {font:getComputedStyle(p).fontSize,h:Math.round(r.height),w:Math.round(r.width),note:n?.textContent,choices:[...q.querySelectorAll('.choice .choice-text')].map(x=>x.textContent.slice(0,8)).join('|')}},sel);
 for(let k=0;k<2;k++){
  const mid=await page.evaluate(async()=>{const q=document.querySelector('.active-study>.study-stage>.question');const mk=(x,y)=>new Touch({identifier:1,target:q,clientX:x,clientY:y});q.dispatchEvent(new TouchEvent('touchstart',{touches:[mk(300,300)],changedTouches:[mk(300,300)],bubbles:true,cancelable:true}));for(let i=1;i<=8;i++){await new Promise(r=>setTimeout(r,16));q.dispatchEvent(new TouchEvent('touchmove',{touches:[mk(300-200*i/8,302)],changedTouches:[mk(300-200*i/8,302)],bubbles:true,cancelable:true}))}return true});
  await page.waitForTimeout(200);const pk=await info('.swipe-peek-stage>.question');await page.screenshot({path:'/home/claude/shots/pk'+k+'.png'});
  await page.evaluate(()=>{const q=document.querySelector('.active-study>.study-stage>.question');const t=new Touch({identifier:1,target:q,clientX:100,clientY:302});q.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[t],bubbles:true}))});
  await page.waitForTimeout(900);const real=await info('.active-study>.study-stage>.question');console.log('peek',JSON.stringify(pk));console.log('real',JSON.stringify(real));await page.screenshot({path:'/home/claude/shots/rl'+k+'.png'});
 }
});
