import {test} from '@playwright/test';import {open} from './helpers.mjs';
// real-time per-frame log of prompt / first choice / side panel during reveal, fold, unfold, retry. CASE=img|nop|mcq
const W=+process.env.AW||1280,H=+process.env.AH||800,CASE=process.env.CASE||'mcq';
test('revlog',async({page})=>{test.setTimeout(120000);await page.setViewportSize({width:W,height:H});await open(page);
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=800;c.height=500;const g=c.getContext('2d');g.fillStyle='#dde';g.fillRect(0,0,800,500);g.fillStyle='#c33';g.fillRect(200,100,400,300);return c.toDataURL('image/png')});
 const exp='이상해씨는 풀/독 타입의 씨앗 포켓몬이다. 등의 씨앗은 태어날 때부터 있으며 햇빛을 받아 자란다.\n\n| 항목 | 값 |\n|---|---|\n| HP | 45 |\n| 공격 | 49 |';
 const cards={img:{id:'s1',deckId:'a',type:'image',front:'',back:'이상해씨',frontMedia:['m'],explanation:exp},
  nop:{id:'s1',deckId:'a',type:'text',front:'풀/독 타입의 씨앗 포켓몬으로, 등에 커다란 씨앗을 지고 태어나는 1번 포켓몬은?',back:'이상해씨',explanation:exp},
  mcq:{id:'s1',deckId:'a',type:'mcq',front:'다음 중 풀/독 타입이며 등에 커다란 씨앗을 지고 태어나서 햇빛을 받아 자라는, 관동 도감 1번 포켓몬으로 옳은 것은?',options:['파이리','이상해씨','꼬부기','피카츄','캐터피'],correctIndex:1,back:'',explanation:exp}};
 const st={schema:2,folders:[],decks:[{id:'a',name:'포켓몬',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}],cards:[cards[CASE]],ratings:{},events:[],trash:[],media:{m:{data:png}},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await page.locator('[data-nav="home"]').click();
 await page.locator('[data-action="study"][data-mode="continue"]').first().click();await page.waitForTimeout(700);
 const run=async(name,act)=>{const log=await page.evaluate(async act=>{const out=[];const Q=()=>document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question');
   const r=el=>{if(!el)return null;const b=el.getBoundingClientRect();return [Math.round(b.left),Math.round(b.top),Math.round(b.width),Math.round(b.height)]};
   const t0=performance.now();(0,eval)(act);await new Promise(res=>{const f=()=>{const q=Q();const p=q?.querySelector('.study-question-body>:is(.prompt,.sq-q)');const lines=p?Math.round(p.getBoundingClientRect().height/parseFloat(getComputedStyle(p).lineHeight||20)):0;
     out.push({t:Math.round(performance.now()-t0),p:r(p),lines,c:r(q?.querySelector('.choice[data-index="0"]')),s:r(q?.querySelector(':scope>.answer,.sx-panel'))});if(performance.now()-t0<800)requestAnimationFrame(f);else res()};requestAnimationFrame(f)});return out},act);
  let maxGap=0,prev=null;for(const e of log){if(prev)maxGap=Math.max(maxGap,e.t-prev.t);prev=e}
  const ls=[...new Set(log.map(e=>e.lines))];console.log(name,'frames',log.length,'maxFrameGap',maxGap,'promptLines',ls.join('/'),'promptW',[...new Set(log.map(e=>e.p?.[2]))].slice(0,8).join(','));await page.waitForTimeout(500)};
 const sel=CASE==='mcq'?'.choice[data-index="0"]':'[data-action="study-submit"]';
 await run('open',`document.querySelector('${sel}').click()`);
 await run('fold',`document.dispatchEvent(new KeyboardEvent('keydown',{key:'f',code:'KeyF',bubbles:true}))`);
 await run('unfold',`document.dispatchEvent(new KeyboardEvent('keydown',{key:'f',code:'KeyF',bubbles:true}))`);
 await run('retry',`document.querySelector('[data-action="study-retry-card"]').click()`);
});
