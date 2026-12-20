import {test} from '@playwright/test';import {open,shot} from './helpers.mjs';
test('sx',async({page})=>{await page.setViewportSize({width:+(process.env.AW||1280),height:+(process.env.AH||800)});await open(page);
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=800;c.height=500;const g=c.getContext('2d');g.fillStyle='#dde';g.fillRect(0,0,800,500);g.fillStyle='#c33';g.fillRect(200,100,400,300);return c.toDataURL('image/png')});
 const exp='| 항목 | 내용 |\n|---|---|\n| 영어 이름 | Bulbasaur |\n| 종족값 | HP 45 | 공격 49 | 방어 49 | 특공 65 | 특방 65 | 스피드 45 |\n| 특성 | 심록 | HP가 1/3 이하일 때 풀 기술 1.5배 |\n| | 엽록소(숨김) | 맑을 때 스피드 2배 |\n| 진화 후 | 이상해풀 (레벨 16) |\n\n등에 커다란 씨앗을 지고 태어나며, 씨앗은 햇빛을 받아 몸과 함께 자란다.';
 const st={schema:2,folders:[],decks:[{id:'a',name:'포켓몬',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}],cards:[
  {id:'s1',deckId:'a',type:'image',front:'',back:'이상해씨',note:'1세대',frontMedia:['m'],explanation:exp},
  {id:'s2',deckId:'a',type:'text',front:'풀/독 타입 씨앗 포켓몬은?',back:'이상해씨',explanation:exp},
  {id:'s3',deckId:'a',type:'mcq',front:'이 포켓몬은?',options:['파이리','이상해씨','꼬부기','피카츄'],correctIndex:1,explanation:exp,frontMedia:['m']}],ratings:{},events:[],trash:[],media:{m:{data:png}},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await page.locator('[data-nav="home"]').click();
 await page.locator('[data-action="study"][data-mode="continue"]').first().click();await page.waitForTimeout(500);
 const q='.active-study>.study-stage:not(.swipe-peek-stage)>.question';
 await page.locator('[data-action="study-submit"]').click();await page.waitForTimeout(700);await shot(page,'sx-1');
 console.log('DOM',await page.evaluate(q=>{const d=e=>e.tagName.toLowerCase()+'.'+[...e.classList].join('.');const x=document.querySelector(q);return d(x)+'\n'+[...x.children].map(c=>' '+d(c)+'\n'+[...c.children].map(k=>'   '+d(k)).join('\n')).join('\n')},q));
 if(process.env.ALL){await page.locator('[data-action="study-rate"][data-rating="known"]').click();await page.waitForTimeout(500);await page.locator('[data-action="study-submit"]').click();await page.waitForTimeout(700);await shot(page,'sx-2');
  await page.locator('[data-action="study-rate"][data-rating="known"]').click();await page.waitForTimeout(500);await page.locator('[data-action="study-choice"][data-index]').first().evaluate(e=>e.click());await page.waitForTimeout(800);await shot(page,'sx-3')}
});
