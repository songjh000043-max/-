import {test,expect} from '@playwright/test';import {open,OUT} from './helpers.mjs';
const W=+(process.env.AW||390),H=+(process.env.AH||760);
test('rv',async({page})=>{await page.setViewportSize({width:W,height:H});await open(page);
 const long=(n)=>[...Array(n)].map((_,i)=>'해설 문장 '+(i+1)+' — 앞세로칸에는 가슴샘이 있는데 사춘기 이후 퇴화하여 지방조직으로 바뀐다.').join(' ');
 const mcq=(id,front,exp,notes)=>({id,deckId:'a',type:'mcq',front,back:exp,options:['가 – 지방조직','가 – 림프조직','나 – 지방조직','나 – 림프조직','다 – 림프조직'],optionNotes:notes?['오답. 가는 위세로칸이다.','오답.','정답. 성인에서는 퇴화한 가슴샘이 지방조직으로 바뀌어 있다.','오답. 부위는 맞지만 림프조직은 어린이의 가슴샘에 해당한다.','오답. 다는 심장 부위다.']:undefined,correctIndex:2});
 const st={schema:2,folders:[],decks:[{id:'a',name:'R',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual'}}],cards:[
  mcq('m1','가슴 옆면 방사선 사진에서 성인의 앞세로칸에 해당하는 부위와 주된 조직은?',long(4),true),
  mcq('m2','짧은 문제?','짧은 해설.',false),
  mcq('m3','긴 해설 문제: 다음 중 옳은 것은?',long(12),false),
  {id:'f1',deckId:'a',type:'basic',front:'플래시 문제?',back:'플래시 정답',explanation:long(3)},
  {id:'z',deckId:'a',type:'basic',front:'끝',back:'끝'}],ratings:{},events:[],trash:[],media:{},settings:{}};
 const nav=async t=>{if(W<851)await page.locator('#menu').click();await page.locator('nav button:has-text("'+t+'")').first().click()};
 await nav('설정');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await nav('홈');await page.locator('[data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(700);
 const R='.active-study>.study-stage:not(.swipe-peek-stage)>.question';
 const m=()=>page.evaluate(R=>{const q=document.querySelector(R),f=e=>e?getComputedStyle(e).fontSize:'-';return {fit:q.style.getPropertyValue('--study-fit-font'),prompt:f(q.querySelector('.prompt')),exp:f(q.querySelector('.explanation-text,.flash-exp')),note:f(q.querySelector('.choice-note')),folded:q.classList.contains('exp-folded')}},R);
 const out=[];
 for(let k=0;k<4;k++){const isMcq=await page.locator(R+' [data-action="study-choice"]').count();
  if(isMcq)await page.locator(R+' [data-action="study-choice"][data-index="1"]').evaluate(e=>e.click());else await page.locator('[data-action="study-submit"]').first().click();
  await page.waitForTimeout(900);const a=await m();
  await page.locator('[data-dock="missed"] button,[data-dock="missed"]').first().click();await page.waitForTimeout(900);
  await page.locator('[data-action="study-prev"]').first().evaluate(e=>e.click());await page.waitForTimeout(900);const b=await m();
  out.push(k+' graded '+JSON.stringify(a)+'\n  back   '+JSON.stringify(b));
  await page.locator('[data-action="study-next"],[data-action="study-skip"]').first().evaluate(e=>e.click());await page.waitForTimeout(800)}
 console.log(out.join('\n'));
});
