// 사이트 전체 점검: 실제와 비슷한 라이브러리를 복원하고 주요 화면을 차례로 찍음. AW/AH 창 크기, MOB=1 폰, DARK=1 다크.
// 결과: /home/claude/shots/sweep/<tag>-NN-이름.png
import {test,expect,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
if(process.env.MOB){const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d)}
const W=+process.env.AW||1280,H=+process.env.AH||800,TAG=(process.env.MOB?'mob':W+'x'+H)+(process.env.DARK?'-dark':''),OUT='/home/claude/shots/sweep/';fs.mkdirSync(OUT,{recursive:true});
const img=n=>'data:image/png;base64,'+fs.readFileSync('/home/claude/work/poke/'+n+'.png').toString('base64');
const TABLE='| 항목 | 내용 |\n|---|---|\n| 타입 | 전기 |\n| 진화 | 피츄 → 피카츄 → 라이츄 |\n| 특성 | 정전기 | 접촉하면 30% 확률로 마비 |\n|  | 피뢰침* | 전기 기술을 끌어당김 |';
function lib(){
 const media={};const ref=n=>{media['p'+n]={data:img(n)};return 'p'+n};
 const folders=[{id:'f1',name:'소화기내과 2차',parentId:null,color:'none'},{id:'f2',name:'간·담도',parentId:'f1',color:'#57c84d'}];
 const decks=[
  {id:'d1',name:'전 유형 연습 덱',folderId:null,color:'none',description:'모든 카드 유형이 한 번씩 · 표 해설 · 검사 수치',studySettings:{gradingMode:'individual'}},
  {id:'d2',name:'13. 김현기 — 간질환 환자의 접근 및 혈액검사의 해석',folderId:'f1',color:'#57c84d',description:'이현웅 교수님 · 2026 기본평가\n두 번째 줄 설명',studySettings:{gradingMode:'individual'}},
  {id:'d3',name:'담석',folderId:'f2',color:'none',description:'',studySettings:{gradingMode:'batch'}},
  {id:'sh1',name:'공유 — 해부학 사진',folderId:null,color:'none',description:'모두에게 공유된 덱',shared:true}];
 const c=(id,deckId,o)=>({id,deckId,type:'basic',front:'',back:'',frontMedia:[],backMedia:[],...o});
 const cards=[
  c('c1','d1',{type:'image',back:'피카츄',accepted:['Pikachu'],frontMedia:[ref(25)],explanation:TABLE,note:'도감 No.0025'}),
  c('c2','d1',{type:'mcq',front:'파이리가 레벨 16이 되면 무엇으로 진화할까요?',options:['리자드','리자몽','꼬부기','이상해풀'],correctIndex:0,optionNotes:['정답','리자드의 다음 진화','물 타입 스타팅','이상해씨의 최종 진화'],explanation:'파이리 → 리자드(16) → 리자몽(36)',note:'진화 퀴즈'}),
  c('c3','d1',{type:'mcq',front:'풀 타입 스타팅 포켓몬을 모두 고르세요.',options:['이상해씨','치코리타','나무지기','파이리','꼬부기'],correctIndices:[0,1,2],explanation:'1~3세대 풀 타입 스타팅'}),
  c('c4','d1',{type:'cloze',front:'{{피카츄}}는 {{천둥의 돌}}을 쓰면 {{라이츄}}로 진화한다.'}),
  c('c5','d1',{type:'text',front:'잉어킹은 레벨 20이 되면 무엇으로 진화할까요?',back:'갸라도스',accepted:['Gyarados'],explanation:'물/비행 타입'}),
  c('c6','d1',{type:'image',back:'이상해씨',frontMedia:[ref(1)],silhouette:true}),
  c('c7','d1',{type:'mcq',front:'45세 남자. 다음 검사 결과에서 가장 가능성 높은 진단은?',labs:'AST 34 U/L\nALT 41 U/L\nT.bil 2.8 mg/dL\nD.bil 0.4 mg/dL\nHb 14.1 g/dL',options:['Crigler-Najjar syndrome',"Gilbert's syndrome",'Acute viral hepatitis','Dubin-Johnson syndrome'],correctIndex:1,explanation:'금식 때 악화되는 경미한 간접빌리루빈 상승 → 길버트 증후군',note:'2026 기본평가 67번'}),
  c('c8','d1',{type:'basic',front:'Charcot triad?',back:'발열, 우상복부 통증, 황달',explanation:'Reynolds pentad = triad + 저혈압·의식 저하'}),
  ...[0,1,2,3,4].map(i=>c('e'+i,'d2',{type:'basic',front:'간 질문 '+i,back:'답 '+i,star:i===1})),
  ...[0,1,2].map(i=>c('g'+i,'d3',{type:'mcq',front:'담석 문제 '+i,options:['가','나','다'],correctIndex:i})),
  c('s1','sh1',{type:'image',back:'꼬부기',frontMedia:[ref(7)]}),c('s2','sh1',{type:'image',back:'파이리',frontMedia:[ref(4)]})];
 const now=Date.now();
 return {schema:2,folders,decks,cards,ratings:{e0:'known',e1:'missed',e2:'known',g0:'missed'},events:[{id:'e0',rating:'known',time:now-3600e3,attemptId:'a0'},{id:'e1',rating:'missed',time:now-3500e3,attemptId:'a1'}],
  trash:[{id:'t1',deletedAt:now-86400e3,folders:[],decks:[],cards:[{item:c('x1','d2',{front:'지운 카드 하나',back:'답'}),index:2,pos:3}],ratings:{},events:[]}],media,settings:{sort:'manual',layout:'list',theme:'system',shortcuts:{}}};
}
test('sweep',async({page})=>{test.setTimeout(240000);page.setDefaultTimeout(6000);
 if(!process.env.MOB)await page.setViewportSize({width:1280,height:800});await open(page);
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const nav=async n=>{if(await page.locator('#menu').isVisible()){await page.locator('#menu').click();await page.waitForTimeout(350)}await page.locator('[data-nav="'+n+'"]').click();await page.waitForTimeout(700)};
 await nav('settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(lib()))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 if(!process.env.MOB)await page.setViewportSize({width:W,height:H});
 if(process.env.DARK)await page.emulateMedia({colorScheme:'dark'});
 await page.addStyleTag({content:'#toast{display:none!important}'});
 let n=0;const shot=async name=>{await page.waitForTimeout(450);await page.screenshot({path:OUT+TAG+'-'+String(++n).padStart(2,'0')+'-'+name+'.png'})};
 const ev=sel=>page.locator(sel).first().evaluate(e=>e.click());const touch=!!process.env.MOB;
 await nav('home');await shot('home-list');
 await ev('.decktile[data-item-id="d1"] h3');await shot('drawer');
 await ev('.decktile[data-item-id="d1"] .tile-more');await shot('tray');await page.keyboard.press('Escape');await page.mouse.click(5,H-5).catch(()=>{});
 await ev('.layout-switch [data-value="grid"]');await shot('home-grid');await ev('.layout-switch [data-value="list"]');
 await ev('[data-action="open-folder"][data-id="f1"]').catch(()=>ev('.decktile[data-item-id="f1"] .folder-open'));await shot('folder');
 await nav('shared');await shot('shared');
 await page.locator('#globalSearch').fill('피카츄');await page.waitForTimeout(500);await shot('search');
 await nav('favorites');await shot('favorites');
 await nav('trash');await shot('trash');
 await nav('settings');await shot('settings');await page.evaluate(()=>scrollTo(0,99999));await shot('settings-bottom');
 await nav('home');await nav('home');await ev('#newDeck');await shot('newdeck-menu');await ev('.deck-menu [data-action="deck-attach"]');await shot('ai-dialog');await page.keyboard.press('Escape');await page.waitForTimeout(500);
 await ev('.decktile[data-item-id="d1"] [data-action="open-deck"]');await page.waitForTimeout(800);await shot('workshop');
 await ev('[data-action="write-cards"]');await page.waitForTimeout(600);await shot('composer');await ev('[data-action="write-cards"]');await page.waitForTimeout(500);
 await ev('[data-action="work-copy"]');await page.waitForTimeout(600);await shot('shelf');
 await nav('home');await nav('home');if(await page.locator('#modal[open]').count()){await page.locator('#modal [data-action],#modalDiscard').first().click().catch(()=>{});await page.locator('#modalDiscard').click().catch(()=>{});await page.waitForTimeout(500);await nav('home')}
 await ev('.decktile[data-item-id="d1"] [data-action="study"][data-mode="continue"]');await page.waitForTimeout(900);
 const QS='.active-study>.study-stage:not(.swipe-peek-stage)>.question';
 const W_=()=>touch?ev('.study-dock :is([data-action="study-submit"],[data-action="study-retry-card"],[data-action="cloze-all"])'):page.keyboard.press('KeyW');
 const R_=async()=>{if(!await page.locator('[data-dock="known"] [data-action="study-rate"]').count())return;touch?await ev('[data-dock="known"] [data-action="study-rate"]'):await page.keyboard.press('KeyR')};
 for(let k=1;k<=8;k++){const ty=await page.locator(QS).first().getAttribute('class');await shot('study'+k+'-q');
  if(/study-type-mcq/.test(ty)){const multi=await page.locator(QS+' .mcq-count').count();for(let j=0;j<(multi?3:1);j++){await ev(QS+' [data-action="study-choice"]:not(.selected):not([aria-pressed="true"])');await page.waitForTimeout(200)}}else await W_();
  await page.waitForTimeout(700);await shot('study'+k+'-a');
  if(k===1){if(touch)await ev('.study-opts-toggle');else await page.locator('.study-opts-toggle').click();await shot('study-opts');await page.locator('.study-opts-toggle').first().evaluate(e=>e.click());await page.waitForTimeout(400)}
  if(k===2){await page.locator('.active-study .study-jump-open').first().evaluate(e=>e.click());await shot('jump');await ev('.jump-close');await page.waitForTimeout(400)}
  if(k===3){if(await page.locator('[data-action="study-edit"]').count()){if(!await page.locator('[data-action="study-edit"]').first().isVisible())await ev('.study-opts-toggle');await ev('[data-action="study-edit"]');await shot('quick-edit');await page.keyboard.press('Escape');await page.waitForTimeout(500)}}
  await R_();await page.waitForTimeout(800)}
 await shot('summary');
 console.log('errors',JSON.stringify(errors.slice(0,10)));
});
test('sweep2',async({page})=>{test.setTimeout(240000);page.setDefaultTimeout(6000);
 if(!process.env.MOB)await page.setViewportSize({width:1280,height:800});await open(page);
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const nav=async n=>{if(await page.locator('#menu').isVisible()){await page.locator('#menu').click();await page.waitForTimeout(350)}await page.locator('[data-nav="'+n+'"]').click();await page.waitForTimeout(700)};
 await nav('settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(JSON.parse(fs.readFileSync('/home/claude/work/sweep-lib.json','utf8'))))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 if(!process.env.MOB)await page.setViewportSize({width:W,height:H});
 if(process.env.DARK)await page.emulateMedia({colorScheme:'dark'});
 await page.addStyleTag({content:'#toast{display:none!important}'});
 let n=40;const shot=async name=>{await page.waitForTimeout(450);await page.screenshot({path:OUT+TAG+'-'+String(++n).padStart(2,'0')+'-'+name+'.png'})};
 const ev=sel=>page.locator(sel).first().evaluate(e=>e.click());const touch=!!process.env.MOB;const esc=async()=>{await page.keyboard.press('Escape');await page.waitForTimeout(450)};
 await nav('home');await ev('[data-action="select-mode"]');await ev('.decktile[data-item-id="d1"] input[type=checkbox]').catch(()=>{});await shot('select-bar');await ev('[data-action="select-mode"]');await page.waitForTimeout(400);
 await ev('.decktile[data-item-id="d1"] [data-action="deck-export"]');await shot('export-chooser');await esc();
 await ev('.decktile[data-item-id="d1"] [data-action="pick-color"]');await shot('color-pop');await page.mouse.click(5,H-5);await page.waitForTimeout(300);
 await page.locator('#guide').click();await page.waitForTimeout(600);if(await page.locator('#tour').count()){await shot('tour-intro');await page.locator('#tour [data-tour="guide"]').first().evaluate(e=>e.click()).catch(()=>{});await page.waitForTimeout(800)}await shot('guide');await esc();if(await page.locator('#tour').count()){await page.keyboard.press('Escape')}
 await nav('home');await ev('[data-action="open-folder"][data-id="f1"]');await page.waitForTimeout(500);await ev('[data-action="open-folder"][data-id="f2"]');await page.waitForTimeout(500);await shot('subfolder');
 await ev('.decktile[data-item-id="d3"] [data-action="study"][data-mode="continue"]');await page.waitForTimeout(900);
 for(let k=0;k<3;k++){if(!await page.locator('.active-study [data-action="study-choice"]').count())break;await shot('exam'+k);await ev('.active-study [data-action="study-choice"]');await page.waitForTimeout(300);await ev('.study-dock [data-action="study-skip"]');await page.waitForTimeout(700)}
 await shot('exam-results');await page.evaluate(()=>scrollTo(0,99999));await shot('exam-results-bottom');
 await ev('[data-action="study-batch-done"]').catch(()=>{});await page.waitForTimeout(700);await shot('exam-summary');
 await nav('favorites');await ev('[data-action="star-study"]');await page.waitForTimeout(800);await shot('fav-study');
 if(!touch){await ev('.study-opts-toggle');await page.waitForTimeout(400)}
 await ev('[data-action="study-share"]');await shot('share-dialog');await esc();
 console.log('errors',JSON.stringify(errors.slice(0,10)));
});
test('sweep3',async({page})=>{test.setTimeout(200000);page.setDefaultTimeout(6000);
 if(!process.env.MOB)await page.setViewportSize({width:1280,height:800});await open(page);
 const nav=async n=>{if(await page.locator('#menu').isVisible()){await page.locator('#menu').click();await page.waitForTimeout(350)}await page.locator('[data-nav="'+n+'"]').click();await page.waitForTimeout(700)};
 await nav('settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:fs.readFileSync('/home/claude/work/sweep-lib.json')});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 if(!process.env.MOB)await page.setViewportSize({width:W,height:H});if(process.env.DARK)await page.emulateMedia({colorScheme:'dark'});
 await page.addStyleTag({content:'#toast{display:none!important}'});
 let n=60;const shot=async name=>{await page.waitForTimeout(450);await page.screenshot({path:OUT+TAG+'-'+String(++n).padStart(2,'0')+'-'+name+'.png'})};
 const ev=sel=>page.locator(sel).first().evaluate(e=>e.click());const esc=async()=>{await page.keyboard.press('Escape');await page.waitForTimeout(450)};
 await nav('home');await ev('#newFolder');await shot('new-folder');await esc();
 await ev('.decktile[data-item-id="d1"] [data-action="delete"]');await shot('confirm-delete');await ev('#modal .modal-cancel');await page.waitForTimeout(400);
 await ev('.decktile[data-item-id="d1"] [data-action="reset-deck"]').catch(()=>{});await shot('confirm-reset');await esc();
 await ev('.decktile[data-item-id="d1"] [data-action="open-deck"]');await page.waitForTimeout(800);await ev('[data-action="edit-card"]');await page.waitForTimeout(600);await shot('edit-card');await esc();
 await ev('[data-action="work-export"]');await shot('work-export');await esc();
 await nav('home');await page.waitForTimeout(400);if(await page.locator('#modal[open]').count()){await ev('#modalDiscard');await page.waitForTimeout(500)}await shot('after-leave');
});
