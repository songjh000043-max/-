import {test,expect,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
const OUT='/home/claude/shots/a2/';fs.mkdirSync(OUT,{recursive:true});
test('audit2',async({page})=>{test.setTimeout(120000);await open(page);
 const cards=[];for(let i=0;i<6;i++)cards.push({id:'m'+i,deckId:'b',type:'mcq',front:'일괄 문제 '+i+' 간접빌리루빈 상승의 원인은?',options:['A 선지','B 선지','C 선지','D 선지'],correctIndex:1,back:'해설 '+i});
 cards.push({id:'t0',deckId:'a',type:'text',front:'Charcot triad 세 가지는?',back:'발열, 우상복부 통증, 황달'});
 cards.push({id:'z0',deckId:'a',type:'cloze',front:'담관염의 3징후는 {{발열}}, {{우상복부 통증}}, {{황달}}이다.'});
 cards.push({id:'f0',deckId:'a',type:'basic',front:'Q',back:'A'});
 const st={schema:2,folders:[],decks:[{id:'a',name:'혼합 덱 이름이 아주 길어서 한 줄에 다 안 들어가는 경우',folderId:null,color:'none',description:'설명 한 줄',studySettings:{gradingMode:'individual'}},{id:'b',name:'일괄 덱',folderId:null,color:'none',description:'',studySettings:{gradingMode:'batch'}}],cards,ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await page.waitForTimeout(500);
 await page.locator('#menu').click();await page.waitForTimeout(400);await page.locator('[data-nav="home"]').click();await page.waitForTimeout(300);
 const shot=async n=>{await page.screenshot({path:OUT+n+'.png'})};
 await page.locator('.decktile').nth(0).locator('[data-action="study"][data-mode="continue"]').evaluate(e=>e.click());await page.waitForTimeout(700);await shot('01-text');
 await page.locator('.study-opts-toggle').click();await page.waitForTimeout(300);await shot('02-opts');await page.locator('.study-opts-toggle').click();await page.waitForTimeout(200);
 await page.locator('.study-jump-open').first().click();await page.waitForTimeout(700);await shot('03-jump');
 console.log('jump',JSON.stringify(await page.evaluate(()=>{const p=document.querySelector('.jump-panel,.study-jump-panel,[class*=jump-panel]');const r=p?.getBoundingClientRect();return p?[p.className,Math.round(r.top),Math.round(r.bottom),innerHeight,getComputedStyle(p).position]:null})));
 await page.locator('.jump-panel button[aria-label*="닫기"], .jump-panel .icon').first().click().catch(()=>{});await page.waitForTimeout(700);
 const inp=page.locator('.active-study input[type=text],.active-study textarea').first();if(await inp.count()){await inp.fill('발열');await shot('04-text-typed')}
 await page.locator('[data-action="study-skip"]').first().evaluate(e=>e.click());await page.waitForTimeout(600);await shot('05-cloze');
 await page.locator('[data-action="study-exit"]').evaluate(e=>e.click());await page.waitForTimeout(500);
 await page.locator('.decktile').nth(1).locator('[data-action="study"][data-mode="continue"]').evaluate(e=>e.click());await page.waitForTimeout(600);
 for(let i=0;i<6;i++){await page.locator('[data-action="study-choice"]').first().evaluate(e=>e.click());await page.waitForTimeout(200);const n=page.locator('.study-batch-next,[data-action="study-next"],[data-action="study-skip"]').first();await n.evaluate(e=>e.click());await page.waitForTimeout(400)}
 await page.waitForTimeout(600);await shot('06-batch');
 console.log('batch scroll',JSON.stringify(await page.evaluate(()=>{scrollTo(0,99999);const out=[scrollY,document.documentElement.scrollHeight,innerHeight,getComputedStyle(document.documentElement).overflowY,document.body.dataset.route];for(const e of document.querySelectorAll('main *')){if(e.scrollHeight>e.clientHeight+5&&['auto','scroll'].includes(getComputedStyle(e).overflowY))out.push(e.className.slice(0,30))}return out})));
});
