// 둘러보기 walk-through: restores a library with 공유 드라이브-style 포켓몬 decks (NFD names like the real ones), starts the tour with ?,
// plays every step the way a person would, screenshots each, then checks the real library came back untouched.
// AW/AH = window size, MOB=1 = iPhone 13 emulation.  Shots: /home/claude/shots/tour/
import {test,expect,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
const W=+process.env.AW||1280,H=+process.env.AH||800,OUT='/home/claude/shots/tour/';fs.mkdirSync(OUT,{recursive:true});
if(process.env.MOB){const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d)}
const URL_=n=>'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/'+n+'.png';
const T=(r)=>'| 항목 | 내용 |\n|---|---|\n'+r+'\n| 종족값 | HP | 공격 | 방어 | 특수공격 | 특수방어 | 스피드 | 합계 |\n|  | 45 | 49 | 49 | 65 | 65 | 45 | 318 |';
const DEX=[[1,'이상해씨',1,T('| 분류 | 씨앗포켓몬 |\n| 타입 | 풀 / 독 |\n| 특성 | 심록 | HP가 1/3 이하일 때 풀 기술의 위력이 1.5배가 된다 |\n|  | 엽록소* | 맑을 때 스피드가 2배가 된다 |')],[1,'파이리',4,T('| 분류 | 도롱뇽포켓몬 |\n| 타입 | 불꽃 |')],[1,'리자드',5,T('| 타입 | 불꽃 |')],[1,'꼬부기',7,T('| 분류 | 꼬마거북포켓몬 |\n| 타입 | 물 |')],[1,'피카츄',25,T('| 분류 | 쥐포켓몬 |\n| 타입 | 전기 |\n| 특성 | 정전기 | 접촉 공격을 받으면 30% 확률로 상대를 마비시킨다 |\n|  | 피뢰침* | 전기 기술을 끌어와 무효로 하고 특수공격이 1랭크 오른다 |\n| 진화 후 | 라이츄 (천둥의돌 사용) |\n| 설명 | 볼의 전기 주머니에 전기를 모아 두었다가 위급할 때 방전한다. |')],[1,'이브이',133,T('| 타입 | 노말 |')],[1,'잠만보',143,T('| 분류 | 졸음포켓몬 |\n| 타입 | 노말 |')],[1,'뮤츠',150,T('| 분류 | 유전포켓몬 |\n| 타입 | 에스퍼 |')],[2,'루기아',249,T('| 분류 | 잠수포켓몬 |\n| 타입 | 에스퍼 / 비행 |')],[3,'레쿠쟈',384,T('| 분류 | 천공포켓몬 |\n| 타입 | 드래곤 / 비행 |')],[4,'아르세우스',493,T('| 분류 | 창조포켓몬 |\n| 타입 | 노말 |')],[5,'레시라무',643,T('| 분류 | 백양포켓몬 |\n| 타입 | 드래곤 / 불꽃 |')]];
function lib(){
 const decks=[{id:'my1',name:'내 덱 — 해부학',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual'}}],cards=[];
 for(let g=1;g<=5;g++)decks.push({id:'pk'+g,name:('포켓몬 '+g+'세대 한글').normalize('NFD'),folderId:null,color:'none',description:'',shared:true});
 DEX.forEach(([g,name,n,ex],i)=>cards.push({id:'pc'+i,deckId:'pk'+g,type:'image',front:'',back:name,frontMedia:[URL_(n)],backMedia:[],explanation:ex,note:g+'세대 · No.'+String(n).padStart(4,'0'),sourceId:'src'+i}));
 for(let i=0;i<3;i++)cards.push({id:'m'+i,deckId:'my1',type:'basic',front:'질문 '+i,back:'답 '+i,frontMedia:[],backMedia:[]});
 return {schema:2,folders:[],decks,cards,ratings:{m0:'known',m1:'missed'},events:[{id:'m0',rating:'known',time:Date.now()-60000,attemptId:'x0'}],trash:[],media:{},settings:{sort:'manual',layout:'grid',theme:'system',shortcuts:{}}}
}
const fingerprint=page=>page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('dailycards');r.onsuccess=()=>{const t=r.result.transaction('data','readonly').objectStore('data').get('v2:guest');t.onsuccess=()=>{const s=t.result;ok(JSON.stringify({decks:s.decks.map(d=>d.name),cards:s.cards.length,ratings:s.ratings,events:s.events.length,sessions:Object.keys(s.settings.sessions||{}),layout:s.settings.layout,shortcuts:s.settings.shortcuts,stars:s.cards.filter(c=>c.star).length}))}}}));
test('tour walk',async({page})=>{test.setTimeout(420000);
 await page.route('https://raw.githubusercontent.com/**',r=>{const n=r.request().url().split('/').pop();const f='/home/claude/work/poke/'+n;r.fulfill(fs.existsSync(f)?{status:200,contentType:'image/png',headers:{'access-control-allow-origin':'*'},body:fs.readFileSync(f)}:{status:404})});
 if(!process.env.MOB)await page.setViewportSize({width:1280,height:800});await open(page);
 const nav=async n=>{if(await page.locator('#menu').isVisible()){await page.locator('#menu').click();await page.waitForTimeout(350)}await page.locator('[data-nav="'+n+'"]').click()};
 await nav('settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(lib()))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await nav('home');if(!process.env.MOB)await page.setViewportSize({width:W,height:H});await page.waitForTimeout(600);
 const before=await fingerprint(page);
 let n=0;const shot=async name=>{await page.screenshot({path:OUT+(process.env.DARK?'dark':'')+(process.env.MOB?'mob':W)+'-'+String(++n).padStart(2,'0')+'-'+name.replace(/[^\p{L}\p{N}]+/gu,'_')+'.png'})};
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 if(process.env.DARK)await page.emulateMedia({colorScheme:'dark'});await page.locator('#guide').click();await expect(page.locator('#tour .tour-glass')).toBeVisible();await page.waitForTimeout(500);await shot('intro');
 await page.locator('#tour [data-tour="start"]').click();
 if(process.env.REC)await page.evaluate(()=>{window.__rec=[];const R=e=>{if(!e)return null;const r=e.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]};
  const f=()=>{const d=document.getElementById('tour');if(!d){window.__recDone=1;return}const tip=d.querySelector('.tour-tip'),ring=d.querySelector('.tour-ring'),hole=d.querySelector('.tour-hole'),gl=d.querySelector('.tour-glass'),cs=e=>getComputedStyle(e);
   const hb=cs(hole);window.__rec.push({t:Math.round(performance.now()),ti:(d.querySelector('.tour-tip h3')?.textContent||d.querySelector('.tour-card h2')?.textContent||d.querySelector('.tour-inline h3')?.textContent||'').slice(0,24),v:d.classList.contains('veiled')?1:0,g:gl.hidden?0:1,dl:d.classList.contains('in-dialog')?1:0,
    tp:tip.hidden?-1:+(+cs(tip).opacity).toFixed(2),tr:tip.style.transform,rd:cs(ring).display==='none'?0:1,ro:+(+cs(ring).opacity).toFixed(2),rr:R(ring),hd:hb.display==='none'?0:1,hr:R(hole),hbg:hb.backgroundColor,mi:cs(d.querySelector('.tour-mini')).display==='none'?0:1,route:document.querySelector('.active-study')?'S':document.querySelector('.summary-view')?'Y':'H'});requestAnimationFrame(f)};requestAnimationFrame(f)});
 const QS='.active-study>.study-stage:not(.swipe-peek-stage)>.question';
 const title=async()=>{for(let k=0;k<60;k++){const g=await page.locator('#tour .tour-glass:not([hidden])').count();if(g)return 'GLASS:'+(await page.locator('#tour .tour-card h2').textContent());const t=await page.locator('#tour:not(.in-dialog) .tour-tip:not([hidden]) h3, #tour .tour-tip:not([hidden]) .pill-title, .tour-inline h3').first().textContent({timeout:300}).catch(()=>null);if(t)return t;await page.waitForTimeout(100)}return null};
 const key=async k=>{await page.keyboard.press(k);await page.waitForTimeout(250)};const next=()=>page.locator('.tour-inline [data-tour="next"], #tour:not(.in-dialog) .tour-tip:not([hidden]) [data-tour="next"]').first().click();
 const tap=sel=>page.locator(sel).first().evaluate(e=>e.click()); // inside the lit spot
 let last='',same=0,practiceDone=false;
 for(let guard=0;guard<500;guard++){
  const t=await title();if(!t)break;if(t===last){if(++same>12){await shot('STUCK');throw Error('stuck at '+t)}await page.waitForTimeout(300);continue}
  same=0;last=t;if(process.env.STOP&&n>=+process.env.STOP)return;await page.waitForTimeout(450);await shot(t.replace('GLASS:','G '));
  const touch=!!process.env.MOB;
  const W_=touch?()=>tap('.study-dock [data-action="study-submit"],.study-dock [data-action="study-retry-card"],.study-dock [data-action="cloze-all"]'):()=>key('KeyW'),R_=touch?()=>tap('.dock-item[data-dock="known"] button,[data-dock="known"] [data-action="study-rate"]'):()=>key('KeyR'),E_=touch?()=>tap('[data-dock="missed"] [data-action="study-rate"]'):()=>key('KeyE');
  if(t.startsWith('GLASS:')){if(/실전|AI가|^GLASS:전설의 포켓몬 모의고사$/.test(t)){await page.locator('#tour [data-tour="start"]').click();continue}await page.locator('#tour [data-tour="finish"]').click();break}
  switch(t){
   case'첫 카드예요':case'정답이 나왔어요!':case'다시 정답 보기':case'실루엣':case'다음 카드':await W_();break;
   case'알았다면 → 암기 완료':if(!touch){await key('KeyW');await page.waitForTimeout(300);if(!await page.locator('.dock-item[data-dock="known"]').count())throw Error('W retried on the 암기 완료 step')}await R_();break;
   case'그림자가 걷혔어요':case'암기 완료':case'빈칸도 평가는 똑같아요':case'다 맞혔어요!':await R_();break;
   case'아깝게 틀렸어요':case'맞혔어도 헷갈렸다면':await E_();break;
   case'지금 몇 번째?':await page.locator('.study-jump-open').first().click();break;
   case'카드 목록':await page.waitForTimeout(500);if(process.env.DBG)console.log('DBG',await page.evaluate(()=>{const q=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return [s,Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),e.getClientRects().length]};return JSON.stringify([q('.jump-panel'),q('.jump-close'),q('#tour .tour-ring'),getComputedStyle(document.querySelector('#tour .tour-ring')).display,q('#tour [data-b=t]'),q('#tour .tour-hole')])}));await page.locator('.jump-close').first().click({timeout:4000});break;
   case'객관식':await tap(QS+' [data-action="study-choice"]');break;
   case'해설 접고 펴기':case'해설 펴기':case'다시 펴기':case'다시 접기':await key('KeyF');break;
   case'칸 크기 조절':{const b=await page.locator(QS+' .sx-split').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+40);await page.mouse.down();let worst=0;for(let k=1;k<=12;k++){await page.mouse.move(b.x+b.width/2-k*12,b.y+40);await page.waitForTimeout(60);const d=await page.evaluate(()=>{const r=document.querySelector('#tour .tour-ring').getBoundingClientRect(),c=document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question .sx-split').getBoundingClientRect();return Math.abs((r.left+r.right)/2-(c.left+c.right)/2)});worst=Math.max(worst,d)}console.log('ring vs bar worst px:',worst.toFixed(1));await page.mouse.up();await page.waitForTimeout(300);await shot('dragged');break}
   case'몰랐다면 → 다시 보기':await E_();break;
   case'빈칸':await tap(QS+' .blank:not(.revealed)');break;
   case'나머지는 한 번에':touch?await tap('.study-dock [data-action="cloze-all"]'):await key('KeyW');break;
   case'바뀌었어요!':await key('KeyS');await page.waitForTimeout(400);await key('KeyS');break;
   case'다른 스위치들':await page.locator('label:has([data-pref="random"])').click();break;
   case'방금 공부한 덱':await page.locator('.decktile[data-item-id="tut-d1"] h3').first().click();break;
   case'학습 모드':await page.locator('.decktile[data-item-id="tut-d1"] [data-action="study-mcq-pick"]').first().click();break;
   case'보기 몇 개로?':await page.waitForTimeout(300);await page.mouse.click(30,780);break;
   case'학습 서랍':await page.locator('.decktile[data-item-id="tut-d1"] [data-deck-field="name"]').first().click();break;
   case'덱 메뉴':await page.locator('.decktile[data-item-id="tut-d1"] [data-action="deck-random"]').first().click();break;
   case'② 붙여넣고 ③ 부탁 더하기':await page.locator('#modal [data-action="copy-ai-tips"]').click();break;
   case'새 덱이 생겼어요!':await page.locator('.layout-switch [data-value="grid"]').click();break;
   case'박스형':await page.waitForTimeout(400);await shot('grid');await page.locator('.layout-switch [data-value="list"]').click();break;
   case'검색':await page.locator('#globalSearch').fill('피카츄');break;
   case'결과 누르기':await page.locator('.search-results [data-action="study-card"]').first().click();break;
   case'돌아가기':await page.locator('.active-study [data-action="study-exit"]').first().click();break;
   case'메뉴':if(await page.locator('#menu').isVisible()){await page.locator('#menu').click();await page.waitForTimeout(400)}await page.locator('[data-nav="favorites"]').click();break;
   case'건너뛰기':touch?await tap('.study-arrow [data-action="study-skip"]'):await key('KeyT');break;
   case'이전 카드':touch?await tap('.study-arrow [data-action="study-prev"]'):await key('KeyQ');break;
   case'정답 → 평가':case'다음 카드로':case'마지막 카드':await W_();await page.waitForTimeout(500);await shot(t+' 2');await R_();break;
   case'즐겨찾기':touch?await tap('.head-star [data-action="star"]'):await key('KeyD');break;
   case'단축키가 불편하다면?':await page.locator('.head-star .key-bind').click();break;
   case'새 키를 눌러요':await key('KeyS');break;
   case'정답이 여러 개':for(let k=0;k<3;k++){await tap(QS+' [data-action="study-choice"]:not(.selected):not([aria-pressed="true"])');await page.waitForTimeout(200)}break;
   case'三 학습 옵션':await page.locator('.study-opts-toggle').click();break;
   case'모든 카드 객관식으로':case'보기가 생겼죠?':await page.locator('label:has([data-action="study-answer-mode"][data-mode="mcq"])').click();break;
   case'학습 완료!':await page.locator('.summary-view [data-action="study-exit"]').click();break;
   case'덱 줄을 눌러 보세요':await page.locator('.decktile[data-item-id="tut-d1"] h3').first().click();break;
   case'숨은 버튼':await page.locator('.decktile[data-item-id="tut-d1"] .tile-more').click();break;
   case'꾹 누르기':{const b=await page.locator('.decktile[data-item-id="tut-d1"]').boundingBox();await page.mouse.move(b.x+b.width*0.6,b.y+b.height/2);await page.mouse.down();await page.waitForTimeout(1000);await page.mouse.up();break}
   case'선택 바':await shot('select bar');await page.locator('.selectionbar [data-action="select-mode"]').first().click();break;
   case'새 덱':await page.locator('#newDeck').click();break;
   case'AI로 만들기':await page.locator('.deck-menu [data-action="deck-attach"]').click();break;
   case'① 형식을 복사해요':await page.locator('#modal .ai-step[data-step="1"] [data-action="copy-ai-format"]').click();break;
   case'④ AI 답을 넣으면 끝':await page.waitForTimeout(500);await shot('example');await page.locator('#modal [data-action="ai-paste-go"]').click();break;
   case'모의고사 가져오기':{const inView=await page.evaluate(()=>[...document.querySelectorAll('.shared-section [data-action="share-copy"]')].some(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1&&getComputedStyle(e).visibility!=='hidden'}));if(!inView){await page.locator('.shared-section .tile-more').first().click();await page.waitForTimeout(500);await shot('tray')}await page.evaluate(()=>[...document.querySelectorAll('.shared-section [data-action="share-copy"]')].find(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1})?.click());break}
   case'내 드라이브에 왔어요':await page.locator('.decktile').filter({hasText:'전설의 포켓몬 모의고사'}).locator('h3').first().click();break;
   case'시작!':await page.locator('.decktile').filter({hasText:'전설의 포켓몬 모의고사'}).locator('[data-action="study"][data-mode="continue"]').first().click();break;
   case'공유 드라이브':await page.locator('#nav [data-nav="shared"]').click();break;
   case'다시 되돌려요':await page.locator('.head-star .key-bind').click();await page.waitForTimeout(200);await key('KeyD');break;
   case'전설의 포켓몬 모의고사':{
    for(let c=0;c<14;c++){if(await page.locator('.summary-view').count())break;const ch=page.locator(QS+' [data-action="study-choice"]');
     if(await ch.count()){const need=await page.locator(QS+' .mcq-count').count()?3:1;for(let k=0;k<need;k++){await tap(QS+' [data-action="study-choice"]:not(.selected):not([aria-pressed="true"])');await page.waitForTimeout(150)}}else await W_();
     await page.waitForTimeout(350);if(c===1||c===3)await shot('practice '+c);await R_();await page.waitForTimeout(450)}
    practiceDone=true;break}
   default:if(await page.locator('.tour-inline [data-tour="next"], #tour:not(.in-dialog) .tour-tip:not([hidden]) [data-tour="next"]').count())await next();else{await shot('UNKNOWN');throw Error('no action for '+t)}
  }
 }
 if(process.env.REC){const r=await page.evaluate(()=>window.__rec);fs.writeFileSync('/home/claude/shots/tourrec-'+(process.env.MOB?'m':W)+'.json',JSON.stringify(r))}await page.waitForTimeout(900);await shot('after');
 await expect(page.locator('#tour')).toHaveCount(0);
 const after=await fingerprint(page);
 console.log('errors:',errors.slice(0,8));console.log('practice:',practiceDone);
 expect(after).toBe(before);
 await expect(page.locator('.decktile[data-item-id="tut-d1"]')).toHaveCount(0);
});
