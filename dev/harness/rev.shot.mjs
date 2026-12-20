import {test} from '@playwright/test';import {open} from './helpers.mjs';
// frames of reveal / fold animations: CASE=img|nop|mcq ; FOLD=1 also films the F fold/unfold
const W=+process.env.AW||1280,H=+process.env.AH||800,CASE=process.env.CASE||'img',OUT='/home/claude/shots/rev/';
test('rev',async({page})=>{test.setTimeout(120000);await page.setViewportSize({width:W,height:H});await open(page);
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=800;c.height=500;const g=c.getContext('2d');g.fillStyle='#dde';g.fillRect(0,0,800,500);g.fillStyle='#c33';g.fillRect(200,100,400,300);return c.toDataURL('image/png')});
 const exp='이상해씨는 풀/독 타입의 씨앗 포켓몬이다. 등의 씨앗은 태어날 때부터 있으며 햇빛을 받아 자란다.\n\n| 항목 | 값 |\n|---|---|\n| HP | 45 |\n| 공격 | 49 |';
 const cards={img:{id:'s1',deckId:'a',type:'image',front:'',back:'이상해씨',frontMedia:['m'],explanation:exp},
  nop:{id:'s1',deckId:'a',type:'text',front:'풀/독 타입의 씨앗 포켓몬으로, 등에 커다란 씨앗을 지고 태어나는 1번 포켓몬은?',back:'이상해씨',explanation:exp},
  mcq:{id:'s1',deckId:'a',type:'mcq',front:'다음 중 풀/독 타입이며 등에 커다란 씨앗을 지고 태어나서 햇빛을 받아 자라는, 관동 도감 1번 포켓몬으로 옳은 것은?',options:['파이리','이상해씨','꼬부기','피카츄','캐터피'],correctIndex:1,back:'',explanation:exp}};
 const st={schema:2,folders:[],decks:[{id:'a',name:'포켓몬',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}],cards:[cards[CASE]],ratings:{},events:[],trash:[],media:{m:{data:png}},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await page.locator('[data-nav="home"]').click();
 await page.locator('[data-action="study"][data-mode="continue"]').first().click();await page.waitForTimeout(700);
 const film=async(name,act)=>{await page.evaluate(act);await page.evaluate(()=>{window.__an=document.getAnimations();window.__an.forEach(a=>a.pause())});
  const card=await page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question').boundingBox();
  for(const t of [0,60,120,180,240,300,380,460,560,700]){await page.evaluate(t=>window.__an.forEach(a=>{try{a.currentTime=t}catch{}}),t);await page.waitForTimeout(30);await page.screenshot({path:OUT+CASE+'-'+name+'-'+String(t).padStart(3,'0')+'.png',clip:{x:card.x-4,y:card.y-60,width:card.width+8,height:card.height+64}})}
  await page.evaluate(()=>window.__an.forEach(a=>{try{a.play()}catch{}}));await page.waitForTimeout(800)};
 const sel=CASE==='mcq'?'.choice[data-index="0"]':'[data-action="study-submit"]';
 await film('open',`document.querySelector('${sel}').click()`);
 if(process.env.FOLD){await film('fold',()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'f',code:'KeyF',bubbles:true})));await film('unfold',()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'f',code:'KeyF',bubbles:true})))}
 await film('retry',()=>document.querySelector('[data-action="study-retry-card"]').click());
});
