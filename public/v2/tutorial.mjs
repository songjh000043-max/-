// 둘러보기 (tutorial) — user 2026-12-20: '처음 켜면 뒤가 비치는 회색 화면, QWER에 손가락을 올려놓고… 카드를 직접 풀어 보며 하나하나'.
// It runs in a SANDBOX: ctx.state is swapped for a practice library (cards built from the 공유 드라이브 포켓몬 decks when this account has
// them, else from built-in text cards) and app mutate() keeps every change in memory only — nothing is saved, synced or recorded.
// The real library comes back untouched when the tour ends or is skipped. Started on first open and from the ? button.
// KEEP IN STEP: when a feature, button, shortcut or screen changes, update the steps below (CLAUDE.md §2).
import {flashWord} from './library-ui.mjs';
import * as M from './model.mjs';
import {bindings,keyLabel,eventCode} from './shortcuts.mjs';

const SHARED_NAME='전설의 포켓몬 모의고사',SH='tut-sh',EX_NAME='진화 퀴즈 (AI 예시)',DONE_KEY='dc-tour-done',D1='tut-d1',D3='tut-d3',F1='tut-f1';
// what an AI answers with (step ④ puts it in the paste box): a short JSON of three cards
const EXAMPLE=JSON.stringify([{type:'text',front:'피카츄에게 천둥의 돌을 쓰면?',back:'라이츄'},{type:'mcq',front:'이브이에게 물의 돌을 쓰면?',options:['샤미드','쥬피썬더','부스터'],correctIndex:0},{type:'cloze',front:'꼬부기는 레벨 16에 {{어니부기}}로 진화한다.'}],null,2);
const NFC=v=>String(v??'').normalize('NFC').trim();
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const touch=()=>matchMedia('(hover:none)').matches||innerWidth<=850;
const wide=()=>innerWidth>1099&&innerHeight>=580;
const slim=()=>innerWidth<=850; // the rows of a phone: one big button, nothing to rename in place
const noSplit=()=>touch()||!wide(); // off: steps this screen never has, so they are not counted either
const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
const $=s=>document.querySelector(s);
const Q='.active-study>.study-stage:not(.swipe-peek-stage)>.question';

// ── practice library ────────────────────────────────────────────────────────────────────────────
// The 공유 드라이브 has '포켓몬 N세대 한글' decks (photo → 이름, an explanation table); the tour borrows the photos of a few well-known ones
// (generations 1–5 only, never said to the user) by name. Text fallbacks keep the tour whole without them.
const dexNo=n=>{const m=NFC(n).match(/No\.\s*\d+/);return m?'도감 '+m[0]:''}; // the card title keeps the number only (which generation it is from is not the point)
function pokedex(real){
 const decks=new Set(real.decks.filter(d=>/^포켓몬 [1-5]세대 한글$/.test(NFC(d.name))).map(d=>d.id)),map=new Map();
 for(const c of real.cards){if(!decks.has(c.deckId))continue;const n=NFC(c.back);if(n&&!map.has(n)&&(c.frontMedia||[]).length)map.set(n,c)}
 return map
}
export function buildTourState(real){
 const s=M.empty(),dex=pokedex(real),now=Date.now();
 s.settings={...s.settings,layout:'list',sort:'manual',autoCorrectQuiz:false,theme:real.settings?.theme,dockOrder:real.settings?.dockOrder,shortcuts:structuredClone(real.settings?.shortcuts||{}),gradingIndividual:true,tutorial:true};
 const deck=(id,name,description,folderId=null)=>{s.decks.push({id,name,folderId,color:'none',description,createdAt:now,star:false,studySettings:{random:false,gradingMode:'individual',shuffleChoices:false}})};
 s.folders.push({id:F1,name:'스타팅 모음',parentId:null,color:'none',createdAt:now,star:false});
 deck(D1,'포켓몬 첫걸음','튜토리얼용 연습 덱');deck(D3,'1세대 스타팅','폴더 안의 덱',F1);
 // the closing 모의고사 sits in the 공유 드라이브: the tour copies it to 내 드라이브 and opens it from there (user 2026-12-20)
 s.decks.push({id:SH,name:SHARED_NAME,folderId:null,color:'none',description:'튜토리얼 마지막 · 10문제',createdAt:now,star:false,shared:true,studySettings:{random:false,gradingMode:'individual',shuffleChoices:false}});
 const media=ref=>{if(typeof ref==='string'&&!/^https?:/i.test(ref)&&real.media?.[ref])s.media[ref]=real.media[ref];return ref};
 const base={front:'',back:'',frontHtml:'',backHtml:'',frontMedia:[],backMedia:[],explanation:'',note:'',options:[],correctIndex:0,accepted:[],source:{},masks:[],annotations:[],maskImageIndex:0,targetMask:0,star:false};
 const card=(id,deckId,o)=>{s.cards.push({...base,id,deckId,...o})};
 // a photo card when the 공유 드라이브 has the picture, otherwise a short text question with the same answer
 const photo=(id,deckId,name,fallback,extra={})=>{const c=dex.get(name);if(c)card(id,deckId,{type:'image',back:name,frontMedia:c.frontMedia.slice(0,1).map(media),explanation:c.explanation||'',note:dexNo(c.note),...extra});else{const {silhouette,...rest}=extra;card(id,deckId,{type:'text',front:fallback,back:name,...rest})}};
 // 포켓몬 첫걸음 — every kind of card once, in the order the tour teaches them
 photo('tut-1',D1,'피카츄','볼에 전기 주머니가 있고 꼬리가 번개 모양인 노란 포켓몬은?',{explanation:dex.get('피카츄')?.explanation||'| 항목 | 내용 |\n|---|---|\n| 타입 | 전기 |\n| 진화 | 천둥의 돌 → 라이츄 |'});
 const charm=dex.get('파이리');
 card('tut-2',D1,{type:'mcq',front:'파이리가 레벨 16이 되면 무엇으로 진화할까요?',frontMedia:charm?charm.frontMedia.slice(0,1).map(media):[],options:['리자드','리자몽','꼬부기','이상해풀'],correctIndex:0,explanation:'| 단계 | 포켓몬 | 진화 레벨 |\n|---|---|---|\n| 1 | 파이리 | |\n| 2 | 리자드 | 16 |\n| 3 | 리자몽 | 36 |\n\n리자몽은 불꽃 / 비행 타입이에요.'});
 photo('tut-3',D1,'이상해씨','등에 씨앗을 지고 태어나는 풀 / 독 타입 스타팅 포켓몬은?'); // 실루엣 is the deck's 실루엣으로 맞히기 now, no card type (2026-12-21)
 card('tut-4',D1,{type:'cloze',front:'{{이브이}}에게 물의 돌을 쓰면 {{샤미드}}로 진화한다.',explanation:'불꽃의 돌 → 부스터, 천둥의 돌 → 쥬피썬더'});
 card('tut-5',D1,{type:'text',front:'잉어킹은 레벨 20이 되면 무엇으로 진화할까요?',back:'갸라도스',explanation:'물 / 비행 타입. 튀어 오르기만 하던 잉어킹이 사나운 갸라도스가 돼요.'});
 photo('tut-6',D1,'꼬부기','등에 단단한 등껍질을 지고 있는 물 타입 스타팅 포켓몬은?');
 card('tut-7',D1,{type:'mcq',front:'풀 타입 스타팅 포켓몬을 모두 고르세요.',options:['이상해씨','치코리타','나무지기','파이리','꼬부기'],correctIndex:0,correctIndices:[0,1,2],explanation:'모부기·주리비얀도 풀 타입 스타팅이에요.'});
 photo('tut-8',D1,'잠만보','길을 막고 잠들어 있는 경우가 많은 거대한 노말 타입 포켓몬은?');
 // 전설의 포켓몬 10제 — the closing practice, a little harder
 photo('leg-1',SH,'뮤츠','뮤의 유전자로 만들어진 에스퍼 타입 전설의 포켓몬은?');
 photo('leg-2',SH,'루기아','바다의 신이라 불리는 은빛 전설의 포켓몬은?');
 card('leg-3',SH,{type:'mcq',front:'그란돈과 맞서며 바다를 넓혔다는 전설의 포켓몬은?',options:['가이오가','레쿠쟈','라티오스','루기아'],correctIndex:0,explanation:'그란돈(땅)과 가이오가(물)의 싸움을 레쿠쟈(드래곤 / 비행)가 멈춰요.'});
 photo('leg-4',SH,'레쿠쟈','그란돈과 가이오가의 싸움을 멈춘 하늘의 전설 포켓몬은?');
 card('leg-5',SH,{type:'cloze',front:'시간을 다스리는 {{디아루가}}, 공간을 다스리는 {{펄기아}}, 반전세계에 사는 {{기라티나}}',explanation:'디아루가 강철 / 드래곤 · 펄기아 물 / 드래곤 · 기라티나 고스트 / 드래곤'});
 card('leg-6',SH,{type:'mcq',front:'기라티나의 타입은?',options:['고스트 / 드래곤','에스퍼 / 비행','강철 / 드래곤','물 / 드래곤'],correctIndex:0});
 photo('leg-7',SH,'레시라무','진실을 추구한다는 하얀 드래곤 / 불꽃 타입 전설의 포켓몬은?');
 card('leg-8',SH,{type:'text',front:'썬더·파이어와 함께 ‘전설의 새’로 불리는 얼음 타입 포켓몬은?',back:'프리져',explanation:'프리져 얼음 / 비행 · 썬더 전기 / 비행 · 파이어 불꽃 / 비행'});
 card('leg-9',SH,{type:'mcq',front:'1세대 ‘전설의 새’를 모두 고르세요.',options:['프리져','썬더','파이어','칠색조','루기아'],correctIndex:0,correctIndices:[0,1,2],explanation:'칠색조와 루기아는 2세대 전설이에요.'});
 photo('leg-10',SH,'아르세우스','모든 포켓몬을 만들었다고 전해지는 알파 포켓몬은?');
 photo('st-1',D3,'이상해씨','풀 / 독 타입 스타팅 포켓몬은?');card('st-2',D3,{type:'text',front:'불꽃 타입 1세대 스타팅 포켓몬은?',back:'파이리'});card('st-3',D3,{type:'text',front:'물 타입 1세대 스타팅 포켓몬은?',back:'꼬부기'});
 return M.normalizeLibrary(s)
}

// ── words for keys / buttons ────────────────────────────────────────────────────────────────────
const NAMES={reveal:'정답 보기',next:'다음 ›',previous:'이전 ‹',known:'암기 완료',missed:'다시 보기',explain:'해설',star:'즐겨찾기 ☆'};
function keyOf(ctx,a){const b=bindings(ctx.state.settings);return b[a]?keyLabel(b[a]):''}
function fill(ctx,html){ // {reveal} → <kbd>W</kbd> on a computer, the button's name on a phone
 if(touch())html=html.replace(/\{(known|missed)\} — <b>[^<]*<\/b>(를 눌러요)?/g,'{$1}를 눌러요').replace(/\{(next|previous)\}(를|로)/g,(_,a,j)=>'{'+a+'}'+(j==='를'?'을':'으로')); // the button already says its name
 return html.replace(/\{(reveal|next|previous|known|missed|explain|star|resume)\}/g,(_,a)=>touch()?'<b class="tour-btn">'+NAMES[a]+'</b>':'<kbd class="tour-key">'+esc(keyOf(ctx,a))+'</kbd>')
}

// ── steps ───────────────────────────────────────────────────────────────────────────────────────
function steps(ctx,api){
 const s=()=>ctx.session,cur=()=>s()?.ids?.[s().i],sub=()=>!!s()?.submitted,res=id=>s()?.results?.[id],study=()=>ctx.route==='study'&&!!s();
 const on=id=>study()&&cur()===id,deck=id=>ctx.state.decks.find(d=>d.id===id),card=id=>ctx.state.cards.find(c=>c.id===id);
 const vis=q=>{for(const e of document.querySelectorAll(q))if(e.getClientRects().length&&!e.closest('.swipe-peek-stage'))return e;return null};
 // a home step that points into a deck row's drawer: the drawer is open and its start buttons are at the given step ('' = the three buttons) — ‹ 이전 closes drawers, Esc folds the step
 const rowAt=(id,step='')=>{if(!id||ctx.route!=='home')return;const stale=ctx.studyOpen!==id||(ctx.stepKey===id?ctx.stepMode:'')!==step;if(!stale)return;ctx.studyOpen=id;ctx.moreOpen=null;if(step){ctx.stepKey=id;ctx.stepMode=step}else ctx.stepKey=null;api.draw()};
 // one ring around several things (all the choices): a stand-in with the union of their boxes
 const group=q=>{const els=[...document.querySelectorAll(q)].filter(e=>e.getClientRects().length&&!e.closest('.swipe-peek-stage'));if(!els.length)return null;
  return {__id:q,getClientRects:()=>[1],getBoundingClientRect(){const r=els.map(e=>e.getBoundingClientRect()),l=Math.min(...r.map(b=>b.left)),t=Math.min(...r.map(b=>b.top)),R=Math.max(...r.map(b=>b.right)),B=Math.max(...r.map(b=>b.bottom));return {left:l,top:t,right:R,bottom:B,width:R-l,height:B-t}}}};
 const split=()=>!!vis(Q+' .sx-split'),folded=()=>document.documentElement.classList.contains('sx-folded');
 const fold=()=>(folded()?'f':'o')+(document.querySelector(Q+' details.exp-drop[open]')?'d':'')+(document.querySelector(Q+'.exp-open')?'x':'');
const exDeck=()=>ctx.state.decks.find(d=>d.name===EX_NAME),exCard=()=>ctx.state.cards.find(c=>c.deckId===exDeck()?.id&&/피카츄/.test(c.front)),exTile=()=>'.decktile:not([data-recent])[data-item-id="'+(exDeck()?.id||'none')+'"]';
const dlg=()=>!!document.querySelector('#modal[open]'),origStar=()=>ctx.sandbox?.origStar||'KeyS',trial=()=>origStar()==='KeyS'?'KeyG':'KeyS';
 const rated=id=>!!res(id)&&cur()!==id,photoCard=id=>card(id)?.type==='image',sxr=()=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sxr'))||.42;
 // what to press: the 정답 보기 / 다시 풀기 button in the dock, a rating button, the choices, the arrows
 const REV=()=>vis('.study-dock [data-action="study-submit"]')||vis('.study-dock [data-action="cloze-all"]')||vis('.study-dock [data-action="study-retry-card"]')||vis('.study-dock'),
  RETRY=()=>vis('.dock-item[data-dock="retry"]')||REV(),DOCK=()=>vis('.study-dock'),KNOWN=()=>vis('.dock-item[data-dock="known"]')||DOCK(),MISSED=()=>vis('.dock-item[data-dock="missed"]')||DOCK(),
  CHOICES=()=>group(Q+' .choice')||vis(Q),OPTS=()=>vis('.study-opts-toggle'),
  KS='.dock-item[data-dock="known"]',MS='.dock-item[data-dock="missed"]',RS='.study-dock :is([data-action="study-submit"],[data-action="cloze-all"])',revThenKnown=()=>sub()?KNOWN():REV(),RK=()=>sub()?['known']:['reveal'],RKo=t=>!!t.closest(sub()?KS:RS);
 return [
  {id:'intro',glass:'intro'},
  {id:'keys',glass:'keys'},
  {chap:'카드 학습',card:'tut-1',target:REV,allow:['reveal'],title:'첫 카드예요',text:()=>photoCard('tut-1')?'사진 속 포켓몬의 이름을 떠올려 보세요. 생각났다면 {reveal}를 눌러 정답을 확인해요.':'문제를 읽고 답을 떠올려 보세요. 생각났다면 {reveal}를 눌러 정답을 확인해요.',done:()=>on('tut-1')&&sub()},
  {chap:'카드 학습',card:'tut-1',target:RETRY,allow:['reveal'],title:'정답이 나왔어요!',text:()=>(wide()&&card('tut-1')?.explanation?'해설은 오른쪽 칸에 펼쳐져요. ':'')+'{reveal}를 한 번 더 누르면 <b>다시 풀기</b> — 문제로 돌아가요. 눌러 보세요.',done:()=>on('tut-1')&&!sub()},
  {chap:'카드 학습',card:'tut-1',target:REV,allow:['reveal'],title:'다시 정답 보기',text:'좋아요. 이번엔 {reveal}로 다시 정답을 열어요.',done:()=>on('tut-1')&&sub()},
{chap:'카드 학습',card:'tut-1',target:KNOWN,allow:['known'],only:KS,title:'알았다면 → 암기 완료',text:'맞혔다면 {known} — <b>암기 완료</b>. 누르는 순간 다음 카드로 넘어가요.',done:()=>rated('tut-1')},
  {chap:'카드 학습',card:'tut-2',target:CHOICES,allow:['choice'],title:'객관식',text:touch()?'답이라고 생각하는 선지를 눌러요. 누르는 즉시 채점돼요.':'답이라고 생각하는 선지를 마우스로 눌러요. 누르는 즉시 채점되고 해설이 떠요.',done:()=>on('tut-2')&&sub()},
  {chap:'카드 학습',card:'tut-2',off:noSplit,skip:()=>touch()||!split(),target:()=>vis(Q+' .sx-split'),allow:['explain'],title:()=>folded()?'해설 펴기':'해설 접고 펴기',text:()=>folded()?'해설이 접혀 있어요. {explain}를 누르면 오른쪽에 펼쳐져요. 눌러 보세요.':'해설이 길거나 방해되면 {explain}를 눌러 접어요. 눌러 보세요.',snap:fold,done:a=>fold()!==a},
  {chap:'카드 학습',card:'tut-2',off:noSplit,skip:()=>touch()||!split(),target:()=>vis(Q+' .sx-split'),allow:['explain'],title:()=>folded()?'다시 펴기':'다시 접기',text:'한 번 더 {explain}! 가운데 바의 작은 화살표 버튼을 눌러도 똑같아요.',snap:fold,done:a=>fold()!==a},
{chap:'카드 학습',card:'tut-2',off:noSplit,skip:()=>touch()||!split(),enter:()=>{if(folded())press(vis(Q+' .sx-fold'))},target:()=>vis(Q+' .sx-split'),allow:[],only:'.sx-split',title:'칸 크기 조절',text:'가운데 세로 바를 잡고 좌우로 <b>살짝 끌어 보세요</b>. 문제 칸과 해설 칸의 크기가 바뀌고, 정한 크기는 이 기기에 기억돼요.',snap:sxr,done:a=>!document.documentElement.classList.contains('sx-dragging')&&Math.abs(sxr()-a)>.0005},
{chap:'카드 학습',card:'tut-2',target:MISSED,allow:['missed'],only:MS,title:()=>res('tut-2')==='known'?'맞혔어도 헷갈렸다면':'몰랐다면 → 다시 보기',text:()=>(res('tut-2')==='known'?'맞혔어요! 그래도 <b>찍었거나 헷갈렸다면</b> 맞힌 문제라도 {missed} — <b>다시 보기</b>를 눌러요.':'아쉬워요. 틀렸거나 몰랐다면 {missed} — <b>다시 보기</b>.')+' 오답으로 남아서 나중에 <b>오답 복습</b>으로 모아 풀 수 있어요. 눌러 보세요.',done:()=>rated('tut-2')},
  {chap:'카드 학습',card:'tut-3',target:REV,allow:['reveal'],title:'다음 카드',text:'{reveal}로 정답을 확인해요.',done:()=>on('tut-3')&&sub()},
{chap:'카드 학습',card:'tut-3',target:KNOWN,allow:['known'],only:KS,title:'암기 완료',skip:()=>rated('tut-3'),text:'{known}로 넘어가요.',done:()=>rated('tut-3')},
{chap:'카드 학습',card:'tut-4',target:()=>vis(Q+' .prompt')||group(Q+' .blank, '+Q+' .cz-word')||vis(Q),allow:['blank'],only:'.blank',title:'빈칸',text:'빈칸 카드예요. 가려진 빈칸 <b>하나</b>를 눌러 열어 보세요.',done:()=>on('tut-4')&&(s().opened?.length||0)>=1},
  {chap:'카드 학습',card:'tut-4',target:()=>vis('.study-dock [data-action="cloze-all"]')||REV(),allow:['reveal'],only:RS,title:'나머지는 한 번에',text:'하나씩 열어도 되고, {reveal}를 누르면 남은 빈칸이 <b>한 번에</b> 열려요. 눌러 보세요.',done:()=>on('tut-4')&&(s().opened?.length||0)>=2},
{chap:'카드 학습',card:'tut-4',target:KNOWN,allow:['known'],only:KS,title:'빈칸도 평가는 똑같아요',text:'{known}로 넘어가요.',done:()=>rated('tut-4')},
  {chap:'카드 학습',card:'tut-5',target:()=>vis('[data-action="study-skip"]')||vis('[data-action="study-next"]'),allow:['next'],title:'건너뛰기',text:'이 카드는 잠깐 미뤄 볼까요? {next}를 누르면 평가하지 않고 다음 카드로 넘어가요.',done:()=>on('tut-6')},
  {chap:'카드 학습',card:'tut-6',target:()=>vis('[data-action="study-prev"]'),allow:['previous'],title:'이전 카드',text:'방금 카드가 신경 쓰이면 {previous}로 돌아가요.',done:()=>on('tut-5')},
{chap:'카드 학습',card:'tut-5',target:revThenKnown,allow:RK,only:RKo,title:'정답 → 평가',text:'{reveal}로 정답을 보고 {known}로 넘어가요. 앞 카드를 여러 장 보다가 풀던 곳으로 한 번에 돌아가려면 위쪽 <b>하던 카드</b>'+(touch()?'':' {resume}')+'를 눌러요.',done:()=>rated('tut-5')},
  {chap:'카드 학습',card:'tut-6',target:()=>vis('.head-star')||OPTS(),allow:['star','opts'],title:'즐겨찾기',text:()=>(vis('.head-star')?'마음에 드는 카드는 {star}로 즐겨찾기 ★.':'마음에 드는 카드는 오른쪽 위 <b>三</b> 안의 <b>☆</b>로 즐겨찾기.')+' 왼쪽 메뉴의 <b>즐겨찾기</b>에 모여서 따로 풀 수 있어요.',done:()=>!!card('tut-6')?.star},
{chap:'카드 학습',card:'tut-6',enter:()=>{if(ctx.studyOptsOpen)press(OPTS())},off:touch,skip:()=>touch()||!vis('.head-star .key-bind'),target:()=>vis('.head-star .key-bind'),allow:['bind'],only:'.head-star .key-bind',title:'단축키가 불편하다면?',text:()=>'화면에 보이는 키는 눌러서 바꿀 수 있어요. 즐겨찾기 ☆ 아래의 작은 <kbd class="tour-key">'+esc(keyOf(ctx,'star'))+'</kbd> 키를 <b>마우스로</b> 눌러 보세요.',done:()=>!!document.querySelector('.capturing')},
{chap:'카드 학습',card:'tut-6',off:touch,skip:()=>touch(),target:()=>vis('.head-star'),allow:['bind','any'],only:'#__none',title:'새 키를 눌러요',text:()=>'이제 키보드에서 <kbd class="tour-key">'+esc(keyLabel(trial()))+'</kbd>를 눌러 보세요.',snap:()=>JSON.stringify(bindings(ctx.state.settings)),done:a=>!document.querySelector('.capturing')&&JSON.stringify(bindings(ctx.state.settings))!==a},
{chap:'카드 학습',card:'tut-6',off:touch,skip:()=>touch(),target:()=>vis('.head-star'),allow:['star'],only:'#__none',title:'바뀌었어요!',text:'이제 즐겨찾기는 {star}예요. 눌러서 ★를 <b>껐다가</b>, 한 번 더 눌러 다시 <b>켜</b> 보세요. 정답 보기·이전·다음·해설… 화면에 보이는 키는 모두 이렇게 바꿀 수 있어요.',done:()=>{const on=!!card('tut-6')?.star;if(!on)T.mem.off=true;return !!T.mem.off&&on}},
{chap:'카드 학습',card:'tut-6',off:touch,skip:()=>touch()||!vis('.head-star .key-bind'),target:()=>vis('.head-star .key-bind'),allow:['bind'],only:'.head-star .key-bind',title:'다시 되돌려요',text:()=>'이번엔 원래대로! 화면의 <kbd class="tour-key">'+esc(keyOf(ctx,'star'))+'</kbd> 키를 마우스로 누르고, 키보드에서 <kbd class="tour-key">'+esc(keyLabel(origStar()))+'</kbd>를 눌러요. <b>설정 → 학습 단축키</b>에서 한꺼번에 보거나 <b>기본값 복원</b>도 돼요.',done:()=>!document.querySelector('.capturing')&&bindings(ctx.state.settings).star===origStar()},
{chap:'카드 학습',card:'tut-6',target:revThenKnown,allow:RK,only:RKo,title:'다음 카드로',text:'{reveal} → {known}로 넘어가요.',done:()=>rated('tut-6')},
  {chap:'카드 학습',card:'tut-7',target:CHOICES,allow:['choice'],title:'정답이 여러 개',text:'정답이 여러 개인 문제예요. <b>선택 0/3</b>이 다 찰 때까지 고르면 그때 채점돼요.',done:()=>on('tut-7')&&sub()},
{chap:'카드 학습',card:'tut-7',target:()=>res('tut-7')==='known'?KNOWN():MISSED(),allow:()=>res('tut-7')==='known'?['known']:['missed'],only:()=>res('tut-7')==='known'?KS:MS,title:()=>res('tut-7')==='known'?'다 맞혔어요!':'아깝게 틀렸어요',text:()=>res('tut-7')==='known'?'{known}로 넘어가요.':'하나라도 틀리면 오답이에요. {missed}로 오답에 남기고 넘어가요.',done:()=>study()&&cur()==='tut-8'},
{chap:'학습 옵션',card:'tut-8',enter:()=>{if(ctx.studyOptsOpen)press(OPTS())},target:OPTS,allow:['opts'],only:'.study-opts-toggle',title:'三 학습 옵션',text:'오른쪽 위 <b>三</b>을 눌러 보세요. 학습 옵션이 숨어 있어요.',done:()=>!!ctx.studyOptsOpen},
{chap:'학습 옵션',card:'tut-8',enter:()=>{if(!ctx.studyOptsOpen)press(OPTS())},target:()=>vis('label:has([data-pref="random"])')||vis('.active-study .study-options'),allow:['opts'],only:'label:has([data-pref="random"])',title:'다른 스위치들',text:'<b>객관식/주관식 정답 시 자동 이동</b>, <b>선지 섞기</b>, 공유·수정·삭제도 여기 있어요. 랜덤 순서와 선지 섞기는 덱마다 기억돼요. <b>카드 랜덤 순서</b>를 켜 보세요 — 다음 카드부터, 정답이나 주제가 같은 카드끼리 떨어지게 섞여요.',snap:()=>!!deck(D1)?.studySettings?.random,done:a=>!!deck(D1)?.studySettings?.random!==a},
{chap:'학습 옵션',card:'tut-8',enter:()=>{if(ctx.studyOptsOpen)press(OPTS())},target:()=>vis('.active-study .study-jump-open'),allow:['jump'],only:'.study-jump-open',title:'지금 몇 번째?',text:()=>'<b>'+((s()?.i??0)+1)+' / '+(s()?.ids?.length||0)+'</b> — 덱에서 지금 몇 번째 카드인지예요. 이 숫자를 눌러 보세요.',done:()=>!!s()?.jumpOpen},
  {chap:'학습 옵션',card:'tut-8',target:()=>vis('.jump-close'),extra:'.jump-panel',place:'left',nomini:true,allow:['jump'],only:'.jump-close',title:'카드 목록',text:()=>'덱의 모든 카드가 나와요. 줄을 누르면 그 카드로 바로 가고, 위 칸에서 검색도 돼요.'+(touch()?'':' ({previous} / {next}를 <b>꾹 누르고</b> 있으면 카드가 빠르게 넘어가요)')+' 지금은 오른쪽 위 <b>✕</b>로 닫아요.',done:()=>!s()?.jumpOpen},
{chap:'학습 옵션',card:'tut-8',target:revThenKnown,allow:RK,only:RKo,title:'마지막 카드',text:'{reveal}로 정답을 보고 {known}로 넘어가면 이 덱은 끝이에요.',done:()=>study()&&!!s().complete},
  {chap:'학습 완료',target:()=>vis('.summary-view [data-action="study-exit"]'),allow:['exit'],only:'.summary-view [data-action="study-exit"]',title:'학습 완료!',text:'맞힌 수와 걸린 시간이 정리돼요. <b>오답 복습</b>으로 틀린 카드만 다시 풀고, 오답만 새 덱으로 만들거나 복사할 수도 있어요. 이제 <b>홈으로 돌아가기</b>를 눌러 홈을 둘러봐요. (공부하다 그냥 나가도 하던 곳은 저장돼요)',done:()=>ctx.route==='home'},
  {chap:'홈',target:'.decktile:not([data-recent])[data-item-id="'+D1+'"]',extra:'.recent-study',allow:['any'],only:t=>!!t.closest('.decktile:not([data-recent])[data-item-id="'+D1+'"]')&&!t.closest('button,[data-action],input,.row-actions'),title:'방금 공부한 덱',text:'맨 위 <b>최근 학습</b>엔 방금 공부한 덱이 떠요. 아래 목록과 똑같은 줄이라, 눌러서 바로 이어서 풀 수 있어요. 내일부터는 그 아래 <b>오늘 복습</b> 한 줄에 잊을 때가 된 카드가 모여요. 이제 아래 <b>포켓몬 첫걸음</b> 줄을 눌러 보세요.',done:()=>!!document.querySelector('.decktile:not([data-recent])[data-item-id="'+D1+'"].study-open')},
  {chap:'홈',off:slim,skip:slim,target:()=>vis('.decktile:not([data-recent])[data-item-id="'+D1+'"] [data-deck-field="name"]')||vis('.decktile:not([data-recent])[data-item-id="'+D1+'"]'),extra:'.decktile:not([data-recent])[data-item-id="'+D1+'"]',allow:['any'],only:t=>!!t.closest('.decktile:not([data-recent])[data-item-id="'+D1+'"] [data-deck-field]')||!!t.closest('.deck-inline-input'),title:'펼쳐진 학습 버튼',text:()=>'<b>▶ 이어서 학습 · ↺ 처음부터 학습 · 오답 복습</b>이 펼쳐졌어요.'+(document.querySelector('.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-what[data-mode="continue"]:disabled')?' 다 푼 덱이라 <b>이어서 학습</b>은 꺼져 있어요.':'')+' 열린 줄에서는 제목·설명을 그 자리에서 고칠 수 있어요. <b>제목</b>을 한 번 눌러 보세요.',done:()=>!!document.querySelector('.deck-inline-input'),leave:()=>document.querySelector('.deck-inline-input')?.blur()},
  {chap:'홈',next:true,off:()=>!slim(),skip:()=>!slim(),target:()=>vis('.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-go')||vis('.decktile:not([data-recent])[data-item-id="'+D1+'"]'),extra:'.decktile:not([data-recent])[data-item-id="'+D1+'"]',allow:['any'],only:'#__none',title:'펼쳐진 학습 버튼',text:()=>'<b>▶ 이어서 학습 · ↺ 처음부터 학습 · 오답 복습</b>이 펼쳐졌어요.'+(document.querySelector('.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-what[data-mode="continue"]:disabled')?' 다 푼 덱이라 <b>이어서 학습</b>은 꺼져 있어요.':'')+' 이름과 설명은 줄 끝 <b>三</b>의 <b>편집</b>에서 고쳐요.'},
  {chap:'홈',enter:()=>rowAt(D1),target:()=>vis('.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-opts')||vis('.decktile:not([data-recent])[data-item-id="'+D1+'"]'),extra:'.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-drawer',allow:['any'],only:'[data-action="deck-random"]',title:'학습 설정',text:'줄 오른쪽 끝의 <b>시험 모드 · 랜덤 · 시간 제한 · 초기화</b>는 이 덱의 학습 설정이에요. <b>시간 제한</b>은 문제마다 풀 시간을 정해요. <b>랜덤</b>을 눌러 보세요 — 아까 켠 카드 랜덤 순서가 꺼져요.',snap:()=>!!deck(D1)?.studySettings?.random,done:a=>!!deck(D1)?.studySettings?.random!==a},
  {chap:'홈',enter:()=>rowAt(D1),target:()=>vis('.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-what[data-mode="restart"]')||vis('.decktile:not([data-recent])[data-item-id="'+D1+'"]'),extra:'.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-drawer',allow:['any'],only:t=>!!t.closest('.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-what[data-mode="restart"]'),title:'무엇을 풀까',text:'학습은 <b>무엇을</b> 풀지부터 골라요 — 이어서 · 처음부터 · 오답만. <b>↺ 처음부터 학습</b>을 눌러 보세요.',done:()=>!!document.querySelector('.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-go.is-stepped')},
  {chap:'홈',enter:()=>rowAt(D1,'restart'),target:()=>vis('.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-go.is-stepped .study-how')||vis('.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-go')||vis('.decktile:not([data-recent])[data-item-id="'+D1+'"]'),extra:'.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-drawer',allow:['any'],only:t=>!!t.closest('.decktile:not([data-recent])[data-item-id="'+D1+'"] [data-action="study-mcq-pick"]')||!!t.closest('.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-go:not(.is-stepped) .study-what[data-mode="restart"]'),title:'어떻게 풀까',text:()=>'누른 칸 오른쪽으로 <b>방식</b>이 나와요. <b>원본 모드</b>는 카드를 만든 그대로, <b>객관식 모드</b>는 고른 개수만큼의 선지 중에서 골라요(주관식 카드도요).'+(document.querySelector('.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-how [data-as="text"]')?' <b>주관식 모드</b>는 객관식도 선지 없이 답을 떠올려요.':'')+(document.querySelector('.decktile:not([data-recent])[data-item-id="'+D1+'"] .study-how [data-as="silhouette"]')?' <b>실루엣 모드</b>는 문제 사진을 그림자만 남기고 맞혀요.':'')+' 카드는 그대로예요. 방식은 학습 중에는 바꿀 수 없으니 여기서 골라요. <b>객관식 모드</b>를 눌러 보세요.',done:()=>!!document.querySelector('.mcq-pick:not(.closing)')},
  {chap:'홈',target:()=>vis('.mcq-pick:not(.closing)'),allow:['any'],only:'#__none',place:'right',title:'선지 몇 개로?',text:'<b>4 · 5 · 15</b>지선다나 <b>직접 입력</b>(2~30개)을 고르면 바로 시작해요. 학습 화면 위에는 <b>객관식 모드 5지</b>라고 표시돼요. 지금은 연습이니 <b>바깥을 눌러 닫아요</b>.',done:()=>!document.querySelector('.mcq-pick:not(.closing)')},
  {chap:'홈',target:'.decktile:not([data-recent])[data-item-id="'+D1+'"] .tile-more',allow:['any'],only:'.tile-more',title:'숨은 버튼',text:'줄 끝의 <b>三</b>을 눌러 보세요.'+(touch()?' (줄을 왼쪽으로 밀어도 돼요)':' (트랙패드로 줄을 왼쪽으로 밀어도 돼요)'),done:()=>!!document.querySelector('.decktile:not([data-recent])[data-item-id="'+D1+'"].more-open')},
  {chap:'홈',next:true,target:()=>vis('.decktile:not([data-recent])[data-item-id="'+D1+'"] .row-actions')||vis('.decktile:not([data-recent])[data-item-id="'+D1+'"]'),extra:'.decktile:not([data-recent])[data-item-id="'+D1+'"]',allow:['any'],only:'#__none',title:'덱 메뉴',text:()=>'<b>편집</b> · 복사 · 복제 · '+(vis('.decktile.more-open [data-action="deck-ai-fix"]')?'AI로 고치기 · ':'')+'타이머 · 색상 · <b>오답 통계</b>(문제마다 틀린 횟수) · <b>내보내기</b>(PDF 문제지 · JSON · 오답만 새 덱) · 잠그기(비밀번호로 암호화) · 삭제가 다 여기 있어요.',leave:()=>{const r=document.querySelector('.decktile.more-open');if(r)ctx.setRowOpen?.(r,false)}},
  {chap:'홈',target:'.decktile:not([data-recent])[data-item-id="'+D1+'"]',allow:['any'],only:t=>!t.closest('button,[data-action],input'),title:'꾹 누르기',text:touch()?'이 줄을 <b>꾹</b> 누르고 있다가 떼면 선택 모드가 돼요. (누른 채 움직이면 순서 바꾸기)':'이 줄을 <b>꾹</b> 누르고 있으면 색이 차오르며 선택 모드가 돼요. (그냥 끌면 순서 바꾸기)',done:()=>!!ctx.selectMode},
  {chap:'홈',target:()=>vis('.selectionbar [data-action="select-mode"]')||vis('.selectionbar'),allow:['any'],only:'.selectionbar [data-action="select-mode"]',title:'선택 바',text:'체크칸을 누른 채 위아래로 끌면 여러 개가 쭉 골라져요. 고른 것은 복사 · 복제 · 이동 · 새 폴더로 묶기 · 합쳐서 새 덱 · 내보내기 · 삭제를 한 번에 해요. 지금은 오른쪽 끝 <b>✕</b>를 눌러 선택을 끝내요.',done:()=>!ctx.selectMode},
  {id:'ai',glass:'ai'},
  {chap:'AI로 카드 만들기',target:'#newDeck',allow:['any'],only:'#newDeck',title:'새 덱',text:'<b>새 덱</b>을 눌러요.',done:()=>!!document.querySelector('.deck-menu:not(.closing)')},
  {chap:'AI로 카드 만들기',target:()=>vis('.deck-menu [data-action="deck-attach"]'),extra:'.deck-menu:not(.closing)',allow:['any'],only:'[data-action="deck-attach"]',title:'AI로 만들기',text:'<b>AI로 만들기</b>를 눌러요. (한 장씩 쓰려면 아래 <b>직접 만들기</b>)',done:dlg,leave:()=>{if(!dlg()&&document.querySelector('.deck-menu:not(.closing)'))press(document.querySelector('#newDeck'))}},
  {chap:'AI로 카드 만들기',inDialog:true,allow:['any'],skip:()=>!dlg(),focus:'#modal .ai-step[data-step="1"]',only:'#modal .ai-step[data-step="1"] [data-action="copy-ai-format"]',clicked:'#modal [data-action="copy-ai-format"]',title:'① 형식을 복사해요',text:'AI는 Flash의 카드 형식(<b>JSON</b>)을 몰라요. <b>복사</b>를 누르면 그 형식 설명과 ‘이걸로 카드 만들어 줘’ 부탁이 한꺼번에 복사돼요. 눌러 보세요.',done:()=>!!T?.clicked},
  {chap:'AI로 카드 만들기',inDialog:true,allow:['any'],skip:()=>!dlg(),focus:'#modal .ai-step[data-step="2"], #modal .ai-step[data-step="3"]',only:'#modal [data-action="copy-ai-tips"]',clicked:'#modal [data-action="copy-ai-tips"]',title:'② 붙여넣고 ③ 부탁 더하기',text:'② 복사한 글을 ChatGPT·Claude·Gemini 같은 AI의 <b>새 채팅</b>에 붙여넣고, 카드로 만들 <b>강의안 PDF나 사진</b>을 같이 보내요. ③ ‘한 카드에는 개념 하나만’ 같은 부탁을 덧붙이면 카드가 더 좋아져요 — <b>전부 복사</b>를 누르면 부탁 글이 통째로 복사돼요.',done:()=>!!T?.clicked},
  {chap:'AI로 카드 만들기',inDialog:true,allow:['any'],skip:()=>!dlg(),focus:'#modal .ai-step[data-step="4"]',only:'#modal [data-action="ai-paste-go"]',enter:()=>{const n=document.querySelector('#modal #aiDeckName'),t=document.querySelector('#modal #aiPaste');if(n&&!n.value)n.value=EX_NAME;if(t&&!t.value){t.value=EXAMPLE;t.rows=9;t.classList.add('tour-example')}},title:'④ AI 답을 넣으면 끝',text:'AI는 이렇게 <b>JSON 코드</b>로 답해요 — 예시를 칸에 넣어 뒀어요. 실제로는 AI 답을 통째로 복사해 이 칸에 붙여넣기만 하면 바로 새 덱이 돼요. 지금은 <b>넣기</b>를 눌러 보세요.',done:()=>ctx.state.decks.some(d=>d.name===EX_NAME)},
  {chap:'AI로 카드 만들기',target:()=>vis('.layout-switch [data-value="grid"]'),extra:'.deckgrid .decktile:last-child',allow:['any'],only:'.layout-switch [data-value="grid"]',title:'새 덱이 생겼어요!',text:'붙여넣은 JSON이 그대로 덱이 됐어요(맨 아래). AI가 JSON·ZIP <b>파일</b>로 줬다면 그 창 아래 칸에 올리거나 <b>홈 화면에 끌어다 놓아도</b> 돼요. 있던 덱의 수정본이면 그 덱이 고쳐져요. 이제 <b>박스형</b> 버튼을 눌러 보기를 바꿔 봐요.',done:()=>ctx.state.settings.layout==='grid'},
  {chap:'홈',target:()=>vis('.layout-switch [data-value="list"]'),extra:'.deckgrid',allow:['any'],only:'.layout-switch [data-value="list"]',title:'박스형',text:'덱이 큼직한 카드로 보여요. 폴더도 덱처럼 끌어서 정리하고, 폴더째로 <b>▶ 학습</b>할 수 있어요. 편집·색상·삭제 같은 나머지 버튼은 상자 오른쪽 위 <b>三</b> 안에 있어요. 다시 <b>목록형</b>을 눌러 돌아가요.',done:()=>ctx.state.settings.layout==='list'},
  {chap:'AI로 카드 고치기',target:()=>vis(exTile()+' .tile-more')||vis(exTile()),allow:['any'],only:t=>!!t.closest(exTile()+' .tile-more'),title:'카드를 한꺼번에 고치려면',text:'다 만든 카드도 AI에게 맡겨 한 번에 고치거나 지울 수 있어요. 방금 만든 덱의 <b>三</b>을 눌러요. (덱 여러 개는 <b>선택</b>으로 골라 ✦ — 덱 사이로 카드를 옮길 수도 있어요)',done:()=>!!document.querySelector(exTile()+'.more-open')||!!document.querySelector('.tile-pop')},
  {chap:'AI로 카드 고치기',target:()=>vis(exTile()+' [data-action="deck-export"]')||vis(exTile()),extra:exTile,allow:['any'],only:'[data-action="deck-export"]',title:'내보내기',text:'<b>내보내기</b>를 눌러요. PDF 문제지·JSON도 여기서 받아요.',done:dlg},
  {chap:'AI로 카드 고치기',inDialog:true,allow:['any'],skip:()=>!dlg(),focus:'#modal [data-export="fix"]',only:'#modal [data-export="fix"]',title:'AI로 고치기',text:'맨 위 <b>AI로 고치기</b>를 눌러요. (덱 편집 화면에도 같은 버튼이 있어요)',done:()=>!!document.querySelector('#modal[open] #fixAsk')},
  {chap:'AI로 카드 고치기',inDialog:true,allow:['any'],skip:()=>!dlg(),focus:'#modal .fix-steps .ai-step[data-step="1"], #modal .fix-steps .ai-step[data-step="2"]',only:'#modal #fixAsk, #modal [data-idea], #modal #fixCopy',clicked:'#modal #fixCopy',title:'① 부탁 적고 ② 복사',text:'고칠 내용을 적거나 아래 버튼으로 고르고 <b>복사</b>를 눌러요. 부탁과 <b>카드 내용</b>이 한 번에 복사돼서 AI 채팅에 붙여넣기만 하면 돼요.',done:()=>!!T?.clicked},
  {chap:'AI로 카드 고치기',inDialog:true,allow:['any'],skip:()=>!dlg(),focus:'#modal .fix-steps .ai-step[data-step="4"]',only:'#modal #fixPaste',enter:()=>{const t=document.querySelector('#modal #fixAnswer'),c=exCard();if(t&&c&&!t.value){t.value=JSON.stringify([{id:c.id,explanation:'피카츄 → 라이츄. 전기 타입의 돌 진화'}],null,1);t.dispatchEvent(new Event('input',{bubbles:true}))}},title:'④ AI 답 넣기',text:'AI는 고친 카드만 이렇게 답해요 — 예시를 넣어 뒀어요. 실제로는 AI 답을 통째로 복사해 오면 돼요. <b>바뀌는 내용 보기</b>를 눌러요.',done:()=>!!document.querySelector('#modal[open] .fix-list')},
  {chap:'AI로 카드 고치기',inDialog:true,allow:['any'],skip:()=>!dlg(),focus:'#modal .fix-item',only:'#modal #modalOK',title:'보고 나서 고치기',text:'무엇이 바뀌고 지워지는지 먼저 보여 줘요. 마음에 안 드는 카드는 체크를 풀면 돼요. 위의 <b>고치기</b>를 누르면 끝 — 학습 기록은 그대로예요.',done:()=>!!exCard()?.explanation},
  {chap:'홈',target:()=>vis('#globalSearch')||vis('header .searchbar'),allow:['any'],only:'#globalSearch, header .searchbar',title:'검색',text:'검색창에 <b>피카츄</b>를 입력해 보세요. 문제·정답·선지·해설·카드 제목까지 찾아요.',done:()=>ctx.route==='search'&&/피카/.test(ctx.query||'')},
  {chap:'홈',target:()=>vis('.search-results [data-action="study-card"]'),allow:['any'],only:'.search-results [data-action="study-card"]',title:'결과 누르기',text:'결과의 카드를 누르면 학습 화면의 <b>그 카드</b>로 바로 가요. 위의 <b>▶ 학습</b>은 결과의 카드만 모아 풀어요. 지금은 카드를 눌러 보세요.',done:()=>ctx.route==='study'},
  {chap:'홈',target:()=>vis('.active-study [data-action="study-exit"]'),allow:['exit'],only:'.active-study [data-action="study-exit"]',title:'돌아가기',text:'찾던 카드예요. 왼쪽 위 <b>←</b>(돌아가기)를 누르면 보던 검색 결과로 가요.',done:()=>ctx.route!=='study'},
  {chap:'홈',target:()=>{const f=document.querySelector('[data-nav="favorites"]'),r=f?.getBoundingClientRect();return f&&r.width&&r.left>=0&&getComputedStyle(f).visibility!=='hidden'&&!f.closest('[inert]')?f:vis('#menu')},allow:['any'],only:'#menu, [data-nav="favorites"]',title:'메뉴',text:'<b>즐겨찾기</b> · <b>공유 드라이브</b> · <b>타이머</b>(시작하면 걸린 시간과 진도를 재요) · <b>휴지통</b>(지운 건 원래 자리로) · <b>설정</b>(단축키·게임 모드·백업). 로그인하면 기기끼리 자동으로 맞춰지고, 실수했으면 <b>이전 기록 불러오기</b>로 되돌려요. <b>즐겨찾기</b>를 눌러 아까 ☆한 카드를 찾아봐요.',done:()=>ctx.route==='favorites'},
  {chap:'공유 드라이브',off:()=>innerWidth<=850,skip:()=>innerWidth<=850,target:()=>vis('#nav [data-nav="shared"]'),allow:['any'],only:'#nav [data-nav="shared"]',title:'공유 드라이브',text:'이제 마지막이에요. 다른 사람이 공유한 덱은 왼쪽 메뉴의 <b>공유 드라이브</b>에 있어요. 눌러 보세요.',done:()=>ctx.route==='home'&&ctx.drive==='shared'},
  {chap:'공유 드라이브',enter:()=>{if(!(ctx.route==='home'&&ctx.drive==='shared'))press(document.querySelector('#nav [data-nav="shared"]'))},target:()=>{const c=[...document.querySelectorAll('.tile-pop [data-action="share-copy"],.shared-section [data-action="share-copy"]')].find(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1&&getComputedStyle(e).visibility!=='hidden'});return c||vis('.shared-section .decktile .tile-more')},allow:['any'],only:'.shared-section [data-action="share-copy"], .tile-pop [data-action="share-copy"], .shared-section .tile-more',title:'모의고사 가져오기',text:()=>'누구나 볼 수 있게 공유된 덱이에요. 그대로 학습해도 되고, 기록은 나만 봐요. <b>'+SHARED_NAME+'</b>의 <b>복사</b>를 눌러 내 드라이브로 가져와요'+(innerWidth<=850?' (<b>三</b>을 누르면 나와요)':ctx.state.settings.layout==='grid'?' (☆ 왼쪽 아이콘)':'')+'. 복사본은 내 덱이라 고치고 더할 수 있어요.',done:()=>!!(()=>ctx.state.decks.find(x=>!x.shared&&x.name.startsWith(SHARED_NAME)))(),leave:()=>{const d=ctx.state.decks.find(x=>!x.shared&&x.name.startsWith(SHARED_NAME));if(d&&d.name!==SHARED_NAME)ctx.mutate?.(st=>{const x=st.decks.find(y=>y.id===d.id);if(x)x.name=SHARED_NAME},{render:true}).catch(()=>{})}},
  {id:'practice',glass:'practice'},
  {chap:'모의고사',target:()=>{const d=(()=>ctx.state.decks.find(x=>!x.shared&&x.name.startsWith(SHARED_NAME)))();return d&&vis('.decktile:not([data-recent])[data-item-id="'+d.id+'"]')},allow:['any'],only:t=>!t.closest('button,[data-action],input,.row-actions'),title:'내 드라이브에 왔어요',text:'<b>'+SHARED_NAME+'</b> 줄을 눌러 열어요.',done:()=>{const d=(()=>ctx.state.decks.find(x=>!x.shared&&x.name.startsWith(SHARED_NAME)))();return !!d&&!!document.querySelector('.decktile:not([data-recent])[data-item-id="'+d.id+'"].study-open')}},
  {chap:'모의고사',enter:()=>rowAt((()=>ctx.state.decks.find(x=>!x.shared&&x.name.startsWith(SHARED_NAME)))()?.id),target:()=>{const d=(()=>ctx.state.decks.find(x=>!x.shared&&x.name.startsWith(SHARED_NAME)))();return d&&(vis('.decktile:not([data-recent])[data-item-id="'+d.id+'"] .study-what[data-mode="continue"]')||vis('.decktile:not([data-recent])[data-item-id="'+d.id+'"]'))},allow:['any'],only:t=>{const d=(()=>ctx.state.decks.find(x=>!x.shared&&x.name.startsWith(SHARED_NAME)))();return !!d&&!!t.closest('.decktile:not([data-recent])[data-item-id="'+d.id+'"] .study-what[data-mode="continue"]')},title:'시작!',text:'<b>▶ 이어서 학습</b>을 눌러요.',done:()=>{const d=(()=>ctx.state.decks.find(x=>!x.shared&&x.name.startsWith(SHARED_NAME)))();return ctx.route==='study'||!!d&&!!document.querySelector('.decktile:not([data-recent])[data-item-id="'+d.id+'"] .study-go.is-stepped')}},
  {chap:'모의고사',skip:()=>ctx.route==='study',enter:()=>rowAt((()=>ctx.state.decks.find(x=>!x.shared&&x.name.startsWith(SHARED_NAME)))()?.id,'continue'),target:()=>{const d=(()=>ctx.state.decks.find(x=>!x.shared&&x.name.startsWith(SHARED_NAME)))();return d&&(vis('.decktile:not([data-recent])[data-item-id="'+d.id+'"] .study-go.is-stepped .study-how [data-as=""]')||vis('.decktile:not([data-recent])[data-item-id="'+d.id+'"] .study-go')||vis('.decktile:not([data-recent])[data-item-id="'+d.id+'"]'))},allow:['any'],only:t=>{const d=(()=>ctx.state.decks.find(x=>!x.shared&&x.name.startsWith(SHARED_NAME)))();return !!d&&(!!t.closest('.decktile:not([data-recent])[data-item-id="'+d.id+'"] .study-how [data-as=""]')||!!t.closest('.decktile:not([data-recent])[data-item-id="'+d.id+'"] .study-go:not(.is-stepped) .study-what[data-mode="continue"]'))},title:'원본 모드',text:'<b>원본 모드</b>를 누르면 카드를 만든 그대로, 모의고사가 시작돼요. 이제 도움말 없이 풀어 봐요.',done:()=>ctx.route==='study'&&!!s()&&s().deckId===(()=>ctx.state.decks.find(x=>!x.shared&&x.name.startsWith(SHARED_NAME)))()?.id},
  {chap:'모의고사',free:true,tip:true,title:SHARED_NAME,text:'막히면 {reveal} · 알면 {known} · 모르면 {missed}',done:()=>ctx.route!=='study'||!!s()?.complete},
  {id:'final',glass:'final'}
 ]
}

// ── engine ──────────────────────────────────────────────────────────────────────────────────────
let T=null,bypass=false,pressing=false;
const allowOf=st=>{const a=typeof st?.allow==='function'?st.allow():st?.allow;return a||[]};
// only: the one thing this step lets you click (a selector, or a test on the clicked element) — everything else is held back
const onlyOk=(st,t)=>{const o=typeof st?.only==='function'&&st.only.length===0?st.only():st?.only;if(!o)return true;if(typeof o==='function')return !!o(t);return !!t.closest?.(o)};
// light ↔ dark at any moment of the tour (2026-12-28 '튜토리얼 중간에도 다크라이트는 언제든지 바꿀 수 있게'): in every bubble and on every full page; what was chosen stays after the tour
const THEME='<button type="button" class="tour-theme" data-tour="theme" aria-label="라이트 · 다크 바꾸기" title="라이트 · 다크 바꾸기"><svg class="to-dark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 3A9 9 0 1 0 21 12C12 19 5 12 12 3Z"/></svg><svg class="to-light" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg></button>';
function press(el){if(!el)return;bypass=true;try{el.click()}finally{bypass=false}} // the tour's own clicks pass the step filter
export function initTour(ctx,api){
 let starting=false,autoTried=false;
 const start=async({auto=false}={})=>{
  if(T||starting||ctx.locked||!ctx.ready||ctx.sandbox||ctx.bootStudy||ctx.waitStudy)return;starting=true;
  try{
   if(!await api.prepare())return;await api.settle(); // the real study position and every pending save are written first
   if(T||ctx.locked||ctx.sandbox)return;
   ctx.sandbox={state:ctx.state,route:ctx.route,folderId:ctx.folderId,drive:ctx.drive,sharedDrive:ctx.sharedDrive,drafts:ctx.drafts,origStar:bindings(ctx.state.settings).star||'KeyD'};
   ctx.sharedDrive={isAdmin:false,practice:true};ctx.drafts=structuredClone(ctx.drafts??[]); // nothing in the tour can reach the real 공유 드라이브 or the real 임시 저장
   ctx.session=null;ctx.suspendedStudy=null;ctx.selectMode=false;ctx.selected?.clear?.();ctx.studyOpen=null;ctx.moreOpen=null;ctx.folderId=null;ctx.drive='mine';ctx.studyOptsOpen=false;
   ctx.state=buildTourState(ctx.sandbox.state);ctx.sandbox.theme=ctx.state.settings.theme;document.documentElement.classList.add('tour-on');
   T={i:-1,dir:1,list:steps(ctx,api),auto,timers:[],missing:0,cur:{},mem:{},saved:[]};buildDom();api.route('home');go(0)
  }finally{starting=false}
 };
 // done: remember it was seen · now: no waiting (an account switch or a restore is replacing the library) · silent: no toast, stay put
 const end=async({done=true,silent=false,now=false}={})=>{
  if(!T&&!ctx.sandbox)return;const t=T;T=null;if(t?.list[t.i]?.inDialog){const m=document.querySelector('#modal[open]');try{m?.close()}catch{}}
  if(t){t.timers.forEach(clearTimeout);cancelAnimationFrame(t.raf);clearInterval(t.poll);t.unpress?.();for(const x of t.held||[])x.inert=false;t.dom?.remove()}coach(false);clearTimeout(coach.t);
  document.documentElement.classList.remove('tour-on');clearDialogBox();
  if(done)try{localStorage.setItem(DONE_KEY,'1')}catch{}
  const sb=ctx.sandbox;if(!sb)return;ctx.session=null;ctx.suspendedStudy=null;
  if(!now){try{await api.settle()}catch{}} // practice saves still on their way land in the practice library
  if(ctx.sandbox!==sb)return;const practice=ctx.state;ctx.sandbox=null;ctx.state=sb.state;if(ctx.sharedDrive?.practice)ctx.sharedDrive=sb.sharedDrive;ctx.drafts=sb.drafts;ctx.work=null;ctx.session=null;ctx.studyOptsOpen=false;ctx.selectMode=false;ctx.selected?.clear?.();ctx.studyOpen=null;ctx.moreOpen=null;
  if(now)return;
  ctx.folderId=sb.route==='home'&&(sb.folderId===null||ctx.state.folders.some(f=>f.id===sb.folderId))?sb.folderId:null;ctx.drive=sb.drive||'mine';
  // a brand-new library (no deck or card of its own yet): the 모의고사 copied in the tour is kept for real (user 2026-12-20 — not for accounts already in use)
  let kept=false;try{kept=await keepMock(practice)}catch(e){console.warn(e)}
  {const t=practice?.settings?.theme;if(t&&t!==sb.theme&&t!==ctx.state.settings.theme)api.setTheme?.(t)?.catch?.(()=>{});else api.applyTheme?.()}api.route('home');api.loadShared?.();
  if(!silent||kept)api.toast?.(kept?'‘'+SHARED_NAME+'’를 내 드라이브에 넣어 두었어요. 튜토리얼은 ? 버튼으로 언제든 다시 할 수 있어요.':'튜토리얼은 오른쪽 위 ? 버튼으로 언제든 다시 할 수 있어요.')
 };
 async function keepMock(practice){
  const copy=practice?.decks?.find(d=>!d.shared&&d.name.startsWith(SHARED_NAME));if(!copy||!ctx.mutate)return false;
  const real=ctx.state,shared=new Set(real.decks.filter(d=>d.shared).map(d=>d.id));
  if(real.decks.some(d=>!d.shared)||real.folders.some(f=>!f.shared)||real.cards.some(c=>!shared.has(c.deckId)))return false; // an account already in use: nothing is added
  const cards=practice.cards.filter(c=>c.deckId===copy.id).map(c=>{const x=structuredClone(c);delete x.sourceId;delete x.linkedRoot;delete x.origin;x.star=false;return x});if(!cards.length)return false;
  const refs=new Set(cards.flatMap(c=>[...(c.frontMedia||[]),...(c.backMedia||[]),...(c.optionMedia||[]).flat()]));
  await ctx.mutate(st=>{if(st.decks.some(d=>d.id===copy.id))return;const d=structuredClone(copy);d.name=SHARED_NAME;delete d.sourceId;d.folderId=null;d.star=false;d.shared=false;delete d.shared;st.decks.push(d);st.cards.push(...cards.filter(c=>!st.cards.some(o=>o.id===c.id)));for(const r of refs)if(practice.media?.[r]&&!st.media[r])st.media[r]=structuredClone(practice.media[r])});
  return true}
 ctx.startTour=start;ctx.endTour=end;ctx.tourActive=()=>!!T;

 function buildDom(){
  const d=document.createElement('div');d.id='tour';
  d.innerHTML='<div class="tour-hole"></div><div class="tour-ring"></div><div class="tour-block" data-b="t"></div><div class="tour-block" data-b="b"></div><div class="tour-block" data-b="l"></div><div class="tour-block" data-b="r"></div><div class="tour-block" data-b="h"></div><div class="tour-mini" aria-hidden="true"></div><div class="tour-tip" role="dialog" aria-live="polite" hidden></div><div class="tour-glass" hidden></div>';
  document.body.append(d);T.dom=d;
  d.addEventListener('pointerdown',e=>{if(e.target.closest('.tour-block'))nudge()});
  d.addEventListener('click',onTourClick);
  const down=()=>{pressing=true},up=()=>{pressing=false};addEventListener('pointerdown',down,true);addEventListener('pointerup',up,true);addEventListener('pointercancel',up,true);addEventListener('blur',up);T.unpress=()=>{removeEventListener('pointerdown',down,true);removeEventListener('pointerup',up,true);removeEventListener('pointercancel',up,true);removeEventListener('blur',up);pressing=false};
  T.raf=requestAnimationFrame(place);T.poll=setInterval(check,140);T.mv={}
 }
 function onTourClick(e){const b=e.target.closest('[data-tour]');if(!b||!T)return;e.preventDefault();e.stopPropagation();const k=b.dataset.tour;
   if(k==='theme'){if(e.detail){b.blur();T.dom.querySelector('.tour-glass [data-tour="start"],.tour-glass [data-tour="finish"]')?.focus({preventScroll:true})} /* Enter and Space go on being the tour's */api.setTheme?.(document.documentElement.dataset.theme==='dark'?'light':'dark')?.catch?.(()=>{})}else if(k==='next'||k==='start')advance();else if(k==='back')back();else if(k==='skip')askSkip();else if(k==='skip-yes'||k==='finish')end({done:true});else if(k==='close')end({silent:true}).then(()=>document.querySelector('#guide')?.focus({preventScroll:true}));else if(k==='skip-no')render();else if(k==='guide'){end({done:false,silent:true}).then(()=>{document.querySelector('#guide')?.focus({preventScroll:true});api.guide?.()})}else if(k==='practice-skip')go(T.list.findIndex(s=>s.id==='final'))}
 // while a full-window step is up, the page behind it takes no keys and no Tab
 function hold(on){for(const x of T.held||[])x.inert=false;T.held=on?[...document.body.children].filter(x=>x!==T.dom&&!x.inert&&!x.matches('script,style,dialog,#toast,.float-tip')):[];for(const x of T.held)x.inert=true}
 function go(i){
  if(!T)return;hold(false);const prev=T.list[T.i];try{prev?.leave?.()}catch{}if(prev)api.hideToast?.(); // the last step's message would sit on the next thing to press
  T.i=i;const st=T.list[i];if(!st){end();return}
  T.ready=false;T.missing=0;T.clicked=false;T.mem={};T.peek=null;const me=T;
  (async()=>{
   if(st.skip?.()){go(i+T.dir);return}
   if(st.card&&ctx.route==='home'&&!ctx.session)await api.startDeckStudy(D1,'continue').catch(()=>{});
   if(st.card&&ctx.route==='study'&&ctx.session&&!ctx.session.complete){const k=ctx.session.ids.indexOf(st.card);if(k>=0&&k!==ctx.session.i)await api.studyAction({action:'study-jump',index:String(k)}).catch(()=>{})}
   if(st.enter){try{await st.enter()}catch(e){console.warn(e)}}
   if(T!==me||T.i!==i)return;
   if(st.skip?.()){go(i+T.dir);return} // the screen it needs did not come (a narrow window, a phone)
   const tg=target(st);if(tg&&(ctx.route!=='study'||!document.querySelector('.active-study'))){const b=tg.getBoundingClientRect(),top=(document.querySelector('header')?.getBoundingClientRect().bottom||60)+12;if(b.top<top||b.bottom>innerHeight-16)tg.scrollIntoView({block:'center',behavior:motion()?'smooth':'auto'})} // home rows below the fold come into view first
   if(!st.glass&&!st.inDialog)try{T.saved[i]={state:structuredClone(ctx.state),session:ctx.session?structuredClone(ctx.session):null,opts:!!ctx.studyOptsOpen,route:ctx.route,drive:ctx.drive}}catch{T.saved[i]=null} // what ‹ 이전 puts back
   T.snap=st.snap?.();T.revisit=false;if(T.dir<0&&st.done){try{T.revisit=!!st.done(T.snap)}catch{}} // back on a step already done: it waits for 다음
   render();T.ready=true;T.dir=1
  })()
 }
 function advance(){if(!T)return;T.dir=1;go(T.i+1)}
 // ‹ 이전 (Backspace): back to the step before, as long as it is on the same screen (a card can not be un-rated, a closed window not reopened)
 const screenOf=st=>!st?'':st.glass?'g-'+st.glass:st.inDialog?'dialog':st.card?'study':st.chap==='학습 완료'?'summary':st.tip?'practice':'home';
 function prevIndex(){if(!T)return -1;const cur=T.list[T.i];let j=T.i-1;while(j>=0){const st=T.list[j];let sk=false;try{sk=!!st.skip?.()}catch{}if(!sk)break;j--}
  if(j<0)return -1;const a=screenOf(cur),b=screenOf(T.list[j]);return a===b||b==='g-keys'&&a==='study'||b==='g-intro'&&a==='g-keys'?j:-1}
 // ‹ 이전 also puts the practice cards back as they were when that step began (an answer un-seen, a rating un-done, a switch back off)
 async function back(){const j=prevIndex();if(j<0||!T.ready)return;const sv=T.saved[j],me=T;T.ready=false;
  if(sv){try{await api.settle()}catch{}if(T!==me)return;const theme=ctx.state.settings.theme;ctx.state=structuredClone(sv.state);ctx.state.settings.theme=theme;ctx.session=sv.session?structuredClone(sv.session):null;ctx.studyOptsOpen=sv.opts;ctx.studyOpen=null;ctx.stepKey=null;ctx.moreOpen=null;ctx.selectMode=false;ctx.selected?.clear?.();
   document.querySelector('.deck-inline-input')?.blur();if(sv.route!==ctx.route||sv.drive!==ctx.drive){ctx.drive=sv.drive;api.route(sv.route)}else api.draw()}
  T.dir=-1;go(j)}
 function check(){
  if(!T||!T.ready)return;const st=T.list[T.i];if(st?.inDialog&&!document.querySelector('#modal[open]')){T.ready=false;advance();return} // the window was closed early: on to the home steps
  if(!st||st.glass||!st.done||T.revisit)return;
  let ok=false;try{ok=st.done(T.snap)}catch{}
  if(ok){T.ready=false;const me=T,i=T.i;T.peek=peekNext();const t=setTimeout(()=>{if(T===me&&T.i===i)advance()},st.tip?250:340);T.timers.push(t);T.dom.querySelector('.tour-tip')?.classList.add('done')}
 }
 // the step after this one, when it is on the same screen: the guide heads there the moment this step is done (no beat of waiting on the old spot)
 function peekNext(){let j=T.i+1,n;while((n=T.list[j])){let sk=false;try{sk=!!n.skip?.()}catch{}if(!sk)break;j++}return n&&!n.glass&&!n.inDialog&&!n.free&&screenOf(n)===screenOf(T.list[T.i])&&!n.enter?n:null}
 function target(st){if(!st?.target)return null;const t=typeof st.target==='function'?st.target():document.querySelector(st.target);return t&&t.getClientRects().length?t:null}
 const counted=st=>T.list.filter(s=>!s.glass&&(s===st||!s.off?.())); // the steps that make up n / total
 function render(){
  if(!T)return;const st=T.list[T.i],tip=T.dom.querySelector('.tour-tip'),glass=T.dom.querySelector('.tour-glass');
  T.dom.classList.toggle('free',!!st.free);T.dom.classList.toggle('as-tip',!!st.tip);
  if(st.glass){hold(true);T.dom.classList.add('glassy');glass.hidden=false;tip.hidden=true;glass.innerHTML=glassHTML(st.glass);glass.querySelector('.tour-card')?.insertAdjacentHTML('beforeend',THEME);if(st.glass==='final'&&motion())confetti(glass);if(motion())glass.querySelector('.tour-card')?.animate([{opacity:0,transform:'translateY(10px) scale(.985)'},{opacity:1,transform:'none'}],{duration:380,easing:'cubic-bezier(.2,.8,.2,1)'});requestAnimationFrame(()=>glass.querySelector('[data-tour="start"],[data-tour="finish"]')?.focus({preventScroll:true}));return}
  T.dom.classList.remove('glassy');glass.hidden=true;glass.innerHTML='';tip.hidden=false;tip.classList.remove('done');
  clearDialogBox();T.dom.classList.toggle('in-dialog',!!st.inDialog);if(st.inDialog){dialogBox(st);return}
  T.dom.querySelector('.tour-mini').innerHTML=miniKb(allowOf(st));T.dom.querySelector('.tour-mini')._ak=allowOf(st).join();
  const act=counted(st),n=act.indexOf(st)+1,text=typeof st.text==='function'?st.text():st.text,title=typeof st.title==='function'?st.title():st.title;
  tip.classList.toggle('pill',!!st.tip);
  if(st.tip){tip.innerHTML='<span class="tour-chap">'+esc(st.chap||'')+'</span><b class="pill-title">'+esc(title||'')+'</b><span class="pill-text">'+fill(ctx,String(text||''))+'</span>'+THEME+'<button type="button" class="tour-skip" data-tour="practice-skip">끝내기</button>';if(motion())tip.animate([{opacity:0,transform:tip.style.transform+' translateY(-8px)'},{opacity:1,transform:tip.style.transform}],{duration:300,easing:'ease-out'});return} // the practice: one slim line at the top, out of the card's way
  const was=!tip.hidden&&!!tip.querySelector('h3')&&!tip.classList.contains('pill'),h0=was?tip.offsetHeight:0;
  tip.innerHTML='<div class="tour-head"><span class="tour-chap">'+esc(st.chap||'')+'</span><span class="tour-count">'+n+' / '+act.length+'</span>'+THEME+'<button type="button" class="tour-skip" data-tour="skip">튜토리얼 건너뛰기</button></div><h3>'+esc(title||'')+'</h3><p class="tour-text">'+fill(ctx,String(text||'').replace('{K}',esc(keyOf(ctx,'star'))))+'</p>'
   +footHTML(st)
   +'<div class="tour-progress" aria-hidden="true"><i style="width:'+Math.round(n/act.length*100)+'%"></i></div>';
  if(!motion())return;
  if(was){const h1=tip.offsetHeight;if(Math.abs(h1-h0)>1)tip.animate([{height:h0+'px'},{height:h1+'px'}],{duration:220,easing:'cubic-bezier(.2,.8,.2,1)'}); // the bubble stays; the new words come in where the old ones were
   for(const el of tip.querySelectorAll('h3,.tour-text,.tour-foot'))el.animate([{opacity:.3},{opacity:1}],{duration:200,easing:'ease-out'})}
  else tip.animate([{opacity:0},{opacity:1}],{duration:220,easing:'ease-out'})
 }
 // the bottom row: ‹ 이전 (Backspace) · 다음 → (Enter) or 'try it' dots
 function footHTML(st){const bk=prevIndex()>=0?'<button type="button" class="tour-back" data-tour="back" title="이전 단계'+(touch()?'':' · Backspace')+'">‹ 이전</button>':'',next=st.next||T.revisit;
  return next?'<div class="tour-foot">'+bk+'<span class="tour-gap"></span>'+(touch()?'':'<small class="tour-enter">Enter</small>')+'<button type="button" class="primary tour-next" data-tour="next">다음 →</button></div>'
   :'<div class="tour-foot wait">'+bk+'<span class="tour-wait" aria-hidden="true"><i></i><i></i><i></i></span><small>직접 해 보세요</small></div>'}
 // steps inside a window (새 덱 → 파일 첨부): the window sits above everything, so the guide box goes inside it, next to a ring on the part it talks about
 function clearDialogBox(){document.querySelectorAll('.tour-inline').forEach(e=>e.remove());document.querySelectorAll('.tour-focus').forEach(e=>e.classList.remove('tour-focus'))}
 // the callout sits right under the part it talks about (not pinned over the window), with an arrow up to it
 function dialogBox(st){const body=document.querySelector('#modalBody');if(!body)return;const act=counted(st),n=act.indexOf(st)+1,text=typeof st.text==='function'?st.text():st.text;
  const fs=st.focus?[...document.querySelectorAll(st.focus)]:[],f=fs[fs.length-1]||null,f0=fs[0]||null,box=document.createElement(f?.tagName==='LI'?'li':'div');box.className='tour-inline';box.setAttribute('role','note');
  box.innerHTML='<div class="tour-head"><span class="tour-chap">'+esc(st.chap||'')+'</span><span class="tour-count">'+n+' / '+act.length+'</span>'+THEME+'<button type="button" class="tour-skip" data-tour="skip">튜토리얼 건너뛰기</button></div><h3>'+esc(st.title||'')+'</h3><p class="tour-text">'+fill(ctx,String(text||''))+'</p>'+footHTML(st);
  box.addEventListener('click',onTourClick);if(f&&!f.closest('.modal-heading'))f.after(box);else{box.classList.add('top');body.prepend(box)}
  if(f){fs.forEach(x=>x.classList.add('tour-focus'));let sc=f.parentElement;while(sc&&sc!==document.body&&!(/(auto|scroll)/.test(getComputedStyle(sc).overflowY)&&sc.scrollHeight>sc.clientHeight))sc=sc.parentElement;if(sc===document.body)sc=null;const head=sc?.querySelector('.modal-heading')?.offsetHeight||0;
   requestAnimationFrame(()=>{if(!sc)return;const r=sc.getBoundingClientRect(),a=f0.getBoundingClientRect(),b=box.getBoundingClientRect(),room=r.height-head-24,top=a.top-r.top-head-14;
    const want=b.bottom-a.top<=room?sc.scrollTop+top:sc.scrollTop+(b.bottom-r.bottom)+16; // the part and its callout together, else the callout in full
    if(Math.abs(want-sc.scrollTop)>2)sc.scrollTo({top:Math.max(0,want),behavior:motion()?'smooth':'auto'})})}
  if(motion())box.animate([{opacity:0,transform:'translateY(-6px)'},{opacity:1,transform:'none'}],{duration:240,easing:'ease-out'})}
 function nudgeBox(){const b=document.querySelector('.tour-inline');if(!b)return;b.classList.remove('nudge');void b.offsetWidth;b.classList.add('nudge');let h=b.querySelector('.tour-hint');if(!h){h=document.createElement('p');h.className='tour-hint';b.querySelector('.tour-text')?.after(h)}h.textContent='테두리 친 곳을 눌러 보세요'}
 // the end: a short shower of paper (quiet greys, a little green) — gone in three seconds
 function confetti(box){const c=document.createElement('div');c.className='tour-confetti';c.setAttribute('aria-hidden','true');const cols=['var(--ink)','#8e8e93','#c7c7cc','#d1d1d6','var(--good)'];
  c.innerHTML=Array.from({length:42},(_,i)=>'<i style="left:'+(Math.random()*100).toFixed(1)+'%;background:'+cols[i%cols.length]+';width:'+(5+Math.random()*6|0)+'px;height:'+(8+Math.random()*8|0)+'px;animation-delay:'+(Math.random()*.5).toFixed(2)+'s;animation-duration:'+(1.6+Math.random()*1.2).toFixed(2)+'s;--r:'+((Math.random()*2-1)*540|0)+'deg;--dx:'+((Math.random()*2-1)*80|0)+'px"></i>').join('');
  box.prepend(c);setTimeout(()=>c.remove(),3400)}
 function askSkip(){const tip=T.list[T.i]?.inDialog&&document.querySelector('.tour-inline')||T.dom.querySelector('.tour-tip');tip.innerHTML='<h3>튜토리얼을 건너뛸까요?</h3><p class="tour-text">연습한 내용은 사라지고 내 자료는 그대로예요. 오른쪽 위 <b>?</b> 버튼으로 언제든 다시 할 수 있어요.</p><div class="tour-foot"><button type="button" data-tour="skip-no">계속하기</button><button type="button" class="primary" data-tour="skip-yes">튜토리얼 건너뛰기</button></div>'}
 // the coach column's little keyboard: every bound key, the ones this step asks for lit (a pressed key flashes)
 const SHORT={reveal:'정답',previous:'이전',next:'넘기기',known:'암기',missed:'다시 보기',explain:'해설',star:'즐겨찾기'};
 function miniKb(allow){const b=bindings(ctx.state.settings),by={};for(const [a,c] of Object.entries(b))if(c&&SHORT[a])by[c]=a;
  const k=L=>{const code='Key'+L,a=by[code];return '<span class="mk'+(a?' on':'')+(a&&allow.includes(a)?' want':'')+'" data-code="'+code+'"><b>'+L+'</b>'+(a?'<small>'+SHORT[a]+'</small>':'')+'</span>'};
  const other=Object.entries(by).filter(([c])=>!/^Key[QWERTASDFG]$/.test(c)).map(([c,a])=>'<span class="mk on'+(allow.includes(a)?' want':'')+'" data-code="'+c+'"><b>'+esc(keyLabel(c))+'</b><small>'+SHORT[a]+'</small></span>').join('');
  return '<div class="mk-row">'+[...'QWERT'].map(k).join('')+'</div><div class="mk-row r2">'+[...'ASDFG'].map(k).join('')+'</div>'+(other?'<div class="mk-row">'+other+'</div>':'')}
 function glassHTML(kind){
  const b=bindings(ctx.state.settings),lab={reveal:'정답 보기',previous:'이전',next:'넘기기',known:'암기 완료',missed:'다시 보기',explain:'해설',star:'즐겨찾기'},byKey={};for(const [a,code] of Object.entries(b))if(code&&lab[a])byKey[code]=a;
  const key=k=>{const a=byKey['Key'+k];return '<span class="kb-key'+(a?' on k-'+a:'')+'"><b>'+k+'</b>'+(a?'<small>'+esc(lab[a]).replace('\n','<br>')+'</small>':'')+'</span>'};
  const elsewhere=Object.entries(byKey).filter(([code])=>!/^Key[QWERTASDFG]$/.test(code)).map(([code,a])=>'<span><kbd>'+esc(keyLabel(code))+'</kbd> '+esc(lab[a].replace('\n',' / '))+'</span>').join('');
  const kb=(small)=>'<div class="kb'+(small?' small':'')+'" aria-hidden="true"><div class="kb-row">'+[...'QWERT'].map(key).join('')+'</div><div class="kb-row r2">'+[...'ASDFG'].map(key).join('')+'</div>'+(elsewhere?'<div class="kb-else">'+elsewhere+'</div>':'')+'</div>';
  const brow=x=>'<p class="tour-eyebrow"><span>'+x+'</span></p>';
  // first what Flash is (name, what a card does), only then the keys (user 2026-12-27: '튜토리얼 딱 들어갔는데 왼손? 이건 뭔소리지 … 일단 Flash구나, 이 앱은 이런 느낌은 있어야')
  if(kind==='intro'){let seen=false;try{seen=!!localStorage.getItem(DONE_KEY)}catch{} // ? on a device that has had the tour: 사용설명서 is as easy to reach as the tour
   const fc=(face,say)=>'<li><span class="fc" aria-hidden="true"><span>'+face+'</span></span><b>'+say+'</b></li>';
   return '<div class="tour-card intro"><div class="flash-hero"><h2>'+flashWord()+'</h2><p>눈 깜빡할 새 외웠다</p></div><p class="tour-lead">카드를 넘기며 외우는 앱이에요.</p><ol class="flash-loop">'+fc('번개 뒤에<br>오는 소리는?','떠올리고')+fc('<strong>천둥</strong>','확인하고')+fc('<em>✕ 다시 보기</em><em>✓ 암기 완료</em>','모르는 것만 다시')+'</ol><p class="tour-lead ai">강의안만 있으면 <b>카드는 AI가 만들어 줘요</b></p><div class="tour-actions">'+(seen?'<button type="button" class="big" data-tour="guide">사용설명서</button>':'<button type="button" class="ghost" data-tour="skip-yes">건너뛰기</button>')+'<button type="button" class="primary big" data-tour="start">'+(seen?'튜토리얼 다시 하기':'5분만 해 보기')+' →</button></div><p class="tour-safe">포켓몬 퀴즈로 연습해요.'+(ctx.sandbox?.state?.decks?.some(d=>!d.shared)?' 내 자료와 기록은 그대로예요.':'')+'</p>'+(seen?'<button type="button" class="link" data-tour="close">닫기</button>':'<button type="button" class="link" data-tour="guide">사용설명서 보기</button>')+'</div>'}
  if(kind==='keys'){const qwer=['previous','reveal','missed','known'].every((a,i)=>b[a]==='Key'+'QWER'[i]);
   return '<div class="tour-card keys">'+brow(touch()?'카드 한 장에 두 번':'카드 한 장에 키 두 번')+(touch()?'<h2>버튼 세 개면 충분해요</h2><p class="tour-lead">정답을 보고, 외웠으면 <b>암기 완료</b>, 아직이면 <b>다시 보기</b>.</p><div class="tour-phone" aria-hidden="true"><span class="ph-card">?</span><span class="ph-btn">정답 보기</span><span class="ph-row"><span class="ph-no">✕ 다시 보기</span><span class="ph-ok">✓ 암기 완료</span></span></div>':'<h2>'+(qwer?'Q W E R이면 충분해요':'내 단축키면 충분해요')+'</h2><p class="tour-lead">{reveal}로 정답을 보고, 외웠으면 {known}, 아직이면 {missed}.<br>왼손을 올려 두면 마우스 없이 계속 넘길 수 있어요.</p>'.replace(/\{(\w+)\}/g,(_,a)=>'<kbd class="tour-key">'+esc(keyOf(ctx,a))+'</kbd>')+kb(false))+'<div class="tour-actions"><button type="button" class="ghost" data-tour="back">‹ 뒤로</button><button type="button" class="primary big" data-tour="start">'+(touch()?'시작하기 →':'시작하기 <kbd class="tour-key">'+esc(keyOf(ctx,'reveal'))+'</kbd>')+'</button></div></div>'}
  if(kind==='practice')return '<div class="tour-card">'+brow('마지막 단계')+'<h2>'+SHARED_NAME+'</h2><p class="tour-lead">방금 내 드라이브로 가져온 모의고사를 <b>직접 열어서</b> 풀어 봐요. 이번엔 도움말 없이! 주관식·객관식·빈칸이 섞인 10문제예요.</p>'+(touch()?'':kb(true))+'<div class="tour-actions"><button type="button" class="ghost" data-tour="practice-skip">모의고사 건너뛰기</button><button type="button" class="primary big" data-tour="start">좋아요 →</button></div></div>';
  if(kind==='ai')return '<div class="tour-card ai">'+brow('카드 만들기')+'<h2>카드는 AI가 만들어요</h2><p class="tour-lead">강의안과 카드 형식을 AI에게 같이 주면 카드를 써 줘요.<br>그 답을 붙여넣으면 바로 덱이 돼요.</p><ol class="tour-flow"><li><b>① 형식 복사</b><span>Flash 카드 형식</span></li><li><b>② AI에 붙여넣기</b><span>+ 강의안 PDF·사진</span></li><li><b>③ AI가 답해요</b><span>카드를 JSON 코드로</span></li><li><b>④ 붙여넣기</b><span>그 순간 새 덱 완성</span></li></ol><div class="tour-actions"><button type="button" class="primary big" data-tour="start">직접 해 보기 →</button></div></div>';
  const mk=ctx.state.decks.find(d=>!d.shared&&d.name.startsWith(SHARED_NAME))?.id,s=mk&&(ctx.session?.deckId===mk?ctx.session:ctx.state.settings.sessions?.[mk]),ids=s?.ids||[],r=ids.map(id=>s.results?.[id]),known=r.filter(x=>x==='known').length,tried=r.filter(Boolean).length;
  return '<div class="tour-card final">'+brow('튜토리얼 완료')+'<h2>'+(tried?(known>=8?'대단해요! ':known>=5?'좋아요! ':'수고했어요! ')+'모의고사 '+ids.length+'문제 중 '+known+'개 정답':'이제 내 덱으로 시작해요')+'</h2>'+(tried?'<p class="tour-lead">이제 내 덱으로 시작해요. 튜토리얼은 오른쪽 위 <b>?</b>로 언제든 다시 할 수 있어요.</p>':'<p class="tour-lead">아래 기능은 필요할 때 찾아보세요.</p>')+'<ul class="tour-more"><li><b>시험 모드</b><span>덱 줄을 누르면 오른쪽 끝에 있어요. 끝까지 풀고 한꺼번에 채점</span></li><li><b>PDF 문제지</b><span>덱 메뉴 → 내보내기. 문제 옆에 정답·해설, 풀어 볼 땐 정답 맨 뒤에</span></li><li><b>몇 장만 AI로 고치기</b><span>덱 편집에서 카드를 선택한 뒤 ‘AI로 고치기’</span></li><li><b>오답만 모으기</b><span>학습 완료 화면에서 새 덱으로 · 폴더 줄의 오답 복습은 하위 폴더까지</span></li><li><b>불러오는 동안 학습</b><span>설정에서 덱을 정해 두면 접속하는 동안 바로</span></li><li><b>두 기기로 열기</b><span>어디에 저장할지 물어봐요. 다른 쪽은 오프라인이 되어 저장되지 않아요</span></li><li><b>학습하며 게임</b><span>설정의 게임 모드를 켜면 카드 옆에 게임창. 위쪽 줄의 버튼으로 접고 펴요</span></li><li><b>타이머</b><span>오늘 볼 덱을 담으면 덱마다 걸린 시간을 재고, 목표 시간이나 목표 시각(오후 6시까지)을 넣으면 남은 시간도 보여요. 덱에서 나가 있으면 쉰 시간도 재요</span></li><li><b>휴지통</b><span>지운 카드·덱은 원래 자리로 복구</span></li></ul><div class="tour-actions"><button type="button" class="link" data-tour="guide">사용설명서</button><button type="button" class="primary big" data-tour="finish">내 덱으로 →</button></div></div>'
 }
 // coach mode (study steps on a wide window): the left menu folds away and the card makes room on the right for the bubble, so it never covers the card
 let sideAdded=false,coachOn=false;
 function coach(on){const html=document.documentElement;if(on===coachOn)return;coachOn=on;html.classList.toggle('tour-coach',on);
  if(on&&!html.classList.contains('side-hidden')){html.classList.add('side-hidden');sideAdded=true}else if(!on&&sideAdded){html.classList.remove('side-hidden');sideAdded=false}
  clearTimeout(coach.t);coach.t=setTimeout(()=>{if(ctx.route==='study')api.draw()},330)} // the card is re-fitted once the menu has moved
 const isStudy=st=>ctx.route==='study'&&!st.free&&!st.glass;
 // the lit part (the whole study screen on study steps, else the target) and a ring on the thing to press; both follow the app every frame
 function place(){
  if(!T)return;T.raf=requestAnimationFrame(place);check();const st=T.list[T.i];if(!st||!T.dom)return;
  const want=!!(isStudy(st)&&innerWidth>=1100&&innerHeight>=560);if(want!==coachOn)coach(want);
  T.dom.classList.toggle('track',pressing); // a finger or the mouse is down (dragging the bar): the ring follows exactly, no easing
  const mini=T.dom.querySelector('.tour-mini');{const on=coachOn&&!st.glass&&!st.nomini&&!matchMedia('(hover:none)').matches&&!!document.querySelector('.active-study'),v=coachOn&&!matchMedia('(hover:none)').matches?'display:grid;top:'+Math.round((document.querySelector('header')?.getBoundingClientRect().bottom||64)+16)+'px'+(on?'':';opacity:0;visibility:hidden'):'display:none';if(mini._css!==v){mini._css=v;mini.style.cssText=v}if(on){const ak=allowOf(st).join();if(mini._ak!==ak){mini._ak=ak;mini.innerHTML=miniKb(allowOf(st))}}}
  if(st.glass||st.inDialog||T.dom.querySelector('.tour-tip').hidden){T.cur.hole=T.cur.ring=null;T.mv={};T.dom.classList.remove('veiled');return}
  const hole=T.dom.querySelector('.tour-hole'),ring=T.dom.querySelector('.tour-ring'),tip=T.dom.querySelector('.tour-tip'),W=innerWidth,H=innerHeight;
  const box=(el,pad)=>{if(!el)return null;const b=el.getBoundingClientRect();if(!b.width&&!b.height||b.bottom<0||b.top>H||b.right<0||b.left>W)return null;const x=Math.max(2,b.left-pad),y=Math.max(2,b.top-pad);return {x,y,w:Math.max(0,Math.min(W-2,b.right+pad)-x),h:Math.max(0,Math.min(H-2,b.bottom+pad)-y)}};
  // study steps light only the control to press (the rest of the screen is grey); a step that is done already points at the next step's target
  const pst=T.peek||st,t=target(pst),study=isStudy(st),ft=t?(study?(t.closest?.('.study-control')||t):t):null,fb=ft?box(ft,study?6:(pst.pad??8)):null,exs=typeof pst.extra==='function'?pst.extra():pst.extra,ex=exs&&box(document.querySelector(exs),0);
  const region=ex&&fb?(()=>{const x=Math.min(fb.x,ex.x),y=Math.min(fb.y,ex.y);return {x,y,w:Math.max(fb.x+fb.w,ex.x+ex.w)-x,h:Math.max(fb.y+fb.h,ex.y+ex.h)-y}})():fb,focus=fb,id=t?(t.__id||ft):null; // a panel the step talks about (the card list) is lit too
  if(!t&&T.ready&&st.target&&!st.free){if(++T.missing>50){T.missing=-1e9;advance();return}}else T.missing=0; // a target that never shows (screen size, a feature that is not there) is passed over
  const blocks=T.dom.querySelectorAll('.tour-block'),css=(el,v)=>{if(el._css!==v){el._css=v;el.style.cssText=v}};
  // motion: the guide sits exactly on its target every frame, so it moves with the button, bar or card as the app animates them (no catching up);
  // a new target is reached by one short eased glide that ends on the live box (it may still be moving); when the target is gone (a screen change)
  // the guide fades out where it is and fades back in on the next target once it has settled — it never wanders across the screen looking for it
  const now=performance.now(),dt=Math.min(80,now-(T.lt||now));T.lt=now;const kk=motion()?1-Math.exp(-dt/85):1;
  const glide=(key,tgt,exact)=>{if(!tgt)return T.cur[key]||null;const c=T.cur[key];if(!c||exact||kk>=1){T.cur[key]={...tgt};return T.cur[key]}for(const p in tgt){const d=tgt[p]-c[p];c[p]=Math.abs(d)<.35?tgt[p]:c[p]+d*kk}return c};
  const veil=T.mv.veil;
  const follow=(key,live)=>{const m=T.mv[key]||(T.mv[key]={});if(!live)return T.cur[key]||null;
   if(!T.cur[key]||veil){T.cur[key]={...live};m.id=id;m.tr=null;return T.cur[key]}
   if(id!==m.id){m.id=id;const c=T.cur[key],d=Math.hypot(live.x-c.x,live.y-c.y)+Math.abs(live.w-c.w)+Math.abs(live.h-c.h);m.tr=motion()&&d>2?{from:{...c},t0:now,dur:Math.min(330,Math.max(180,160+d*.2))}:null}
   if(m.tr&&!pressing){const p=Math.min(1,(now-m.tr.t0)/m.tr.dur),e=1-Math.pow(1-p,3),f=m.tr.from;T.cur[key]={x:f.x+(live.x-f.x)*e,y:f.y+(live.y-f.y)*e,w:f.w+(live.w-f.w)*e,h:f.h+(live.h-f.h)*e};if(p>=1)m.tr=null}
   else{m.tr=null;T.cur[key]={...live}}return T.cur[key]};
  if(st.free){T.mv.veil=false;T.mv.lost=0;T.dom.classList.remove('veiled')}else{const lost=!region;if(lost){T.mv.lost=T.mv.lost||now;if(!veil&&now-T.mv.lost>(t?450:90))T.mv.veil=true}
   else{T.mv.lost=0;if(!T.cur.hole&&!veil)T.mv.veil=true; // the first frame of a step after a full-screen page: fade in, not slide in
    if(T.mv.veil){const k=Math.round(region.x)+','+Math.round(region.y)+','+Math.round(region.w)+','+Math.round(region.h);if(k===T.mv.k)T.mv.same=(T.mv.same||0)+1;else{T.mv.k=k;T.mv.same=0;T.mv.at=T.mv.at||now}
     if(T.mv.same>=2||now-(T.mv.at||now)>260){T.mv.veil=false;T.mv.at=0;T.mv.same=0}}}
   T.dom.classList.toggle('veiled',!!T.mv.veil)}
  const fx=v=>Math.round(v*10)/10;
  if(st.free){css(hole,'display:none');css(ring,'display:none');for(const k of blocks)css(k,'display:none');T.cur.hole=null;T.cur.ring=null}
  else{const R=follow('hole',region)||{x:W/2,y:H/2,w:0,h:0},G=focus?follow('ring',focus):null;
   css(hole,'display:block;transform:translate('+fx(R.x)+'px,'+fx(R.y)+'px);width:'+fx(R.w)+'px;height:'+fx(R.h)+'px');hole.classList.add('quiet');
   css(ring,G?'display:block;transform:translate('+fx(G.x)+'px,'+fx(G.y)+'px);width:'+fx(G.w)+'px;height:'+fx(G.h)+'px':'display:none');
   const set=(k,v)=>css(T.dom.querySelector('[data-b="'+k+'"]'),'display:block;'+v);
   set('t','left:0;top:0;width:100%;height:'+R.y+'px');set('b','left:0;top:'+(R.y+R.h)+'px;width:100%;bottom:0');set('l','left:0;top:'+R.y+'px;width:'+R.x+'px;height:'+R.h+'px');set('r','left:'+(R.x+R.w)+'px;top:'+R.y+'px;right:0;height:'+R.h+'px');
   set('h',(st.next&&!st.touch?'':'display:none;')+'left:'+R.x+'px;top:'+R.y+'px;width:'+R.w+'px;height:'+R.h+'px')} // an info step: the lit part is to look at, not to press
  // the bubble: in the coach column, else next to the thing to press (never on top of it), else a corner
  const tw=tip.offsetWidth,th=tip.offsetHeight,m=12,F=(study?focus:region)||region;let x,y;
  const clampX=v=>Math.min(Math.max(8,v),W-tw-8),clampY=v=>Math.min(Math.max(8,v),H-th-8),hit=(px,py,q)=>q&&px<q.x+q.w&&px+tw>q.x&&py<q.y+q.h&&py+th>q.y;
  if(st.tip){x=(W-tw)/2;y=Math.max(6,((document.querySelector('header')?.getBoundingClientRect().height||60)-th)/2)}
  else if(coachOn&&st.place!=='left'){x=W-tw-16;const mb=mini.style.display==='none'?0:mini.getBoundingClientRect().bottom+12;y=Math.min(H-th-8,Math.max(mb,clampY(F?F.y+F.h/2-th/2:H/2-th/2)))}
  else if(!F){if(T.cur.tip){x=T.cur.tip.x;y=T.cur.tip.y}else{x=(W-tw)/2;y=(H-th)/2}} // the next screen is still coming in: stay put rather than drift to the middle
  else if(study&&W<=850){x=(W-tw)/2;const bottom=H-th-8,top=8;y=!hit(x,bottom,F)?bottom:!hit(x,top,F)?top:clampY(F.y-th-m)} // phone study: the bubble sits on the bottom (or top) edge, never over the question
  else{const cx=F.x+F.w/2-tw/2,list=st.place==='right'?[[F.x+F.w+m,F.y]]:st.place==='left'?[[(ex?ex.x:F.x)-tw-m,F.y]]:[];
   list.push([cx,F.y+F.h+m],[cx,F.y-th-m],[F.x+F.w+m,F.y+F.h/2-th/2],[F.x-tw-m,F.y+F.h/2-th/2]);
   const ok=list.map(([px,py])=>[clampX(px),clampY(py)]).find(([px,py])=>!hit(px,py,F));
   if(ok)[x,y]=ok;else{x=clampX(W-tw-16);y=clampY(W<=850?8:F.y+F.h-th-16)}} // a target filling the screen: a corner of it
  const P=glide('tip',{x,y},false),v=fx(P.x)+','+fx(P.y);if(tip._at!==v){tip._at=v;tip.style.transform='translate('+v.replace(',','px,')+'px)'}
 }
 function nudge(act){if(!T)return;const tip=T.dom.querySelector('.tour-tip');if(!tip||tip.hidden)return;tip.classList.remove('nudge');void tip.offsetWidth;tip.classList.add('nudge');
  const st=T.list[T.i],w=allowOf(st).filter(a=>NAMES[a]);let hint=tip.querySelector('.tour-hint');if(!hint){hint=document.createElement('p');hint.className='tour-hint';tip.querySelector('.tour-text')?.after(hint)}
  hint.innerHTML=st.next?'읽어 보고 '+(touch()?'':'<kbd class="tour-key">Enter</kbd> 또는 ')+'<b>다음</b>을 눌러요':w.length&&act?fill(ctx,'지금은 '+w.slice(0,2).map(a=>'{'+a+'}').join(' 또는 ')+'를 눌러 보세요'):'안내한 곳을 눌러 보세요'}
 // keys: study keys other than the ones this step teaches are held back (so the practice stays on track); Enter = 다음
 addEventListener('keydown',e=>{
  if(!T)return;const st=T.list[T.i];if(!st)return;
  if(st.inDialog&&document.querySelector('#modal[open]')&&!document.querySelector('.capturing')&&!e.target.closest?.('input,textarea,select,[contenteditable="true"],[contenteditable="plaintext-only"]')){if(e.key==='Enter'&&(st.next||T.revisit)){e.preventDefault();e.stopImmediatePropagation();advance()}else if(e.key==='Backspace'){e.preventDefault();e.stopImmediatePropagation();back()}return}
  {const c=eventCode(e),el=c&&T.dom?.querySelector('.tour-mini [data-code="'+c+'"]');if(el){el.classList.remove('hit');void el.offsetWidth;el.classList.add('hit')}}if(document.querySelector('.capturing')||document.querySelector('dialog[open]'))return;if(e.target.closest?.('input:not([type=checkbox]),textarea,select,[contenteditable="true"],[contenteditable="plaintext-only"]'))return;
  if(st.glass){if(e.key==='Enter'&&e.target.closest?.('.tour-glass button')){e.stopImmediatePropagation();return} /* the focused button does its own thing */if(e.key==='Escape'&&st.glass==='intro'){e.preventDefault();e.stopImmediatePropagation();const at=T.dom.querySelector('[data-tour="close"],[data-tour="skip-yes"]');end({done:true,silent:at?.dataset.tour==='close'}).then(()=>document.querySelector('#guide')?.focus({preventScroll:true}));return}if(st.glass==='keys'&&!e.repeat&&eventCode(e)&&eventCode(e)===bindings(ctx.state.settings).reveal){e.preventDefault();e.stopImmediatePropagation();advance();return} /* the page asks for this very key */if(st.glass==='keys'&&e.key==='Backspace'){e.preventDefault();e.stopImmediatePropagation();back();return}if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();T.dom.querySelector('[data-tour="start"],[data-tour="finish"]')?.click()}else if(e.key!=='Tab'&&e.key!=='Escape'){const code=eventCode(e);if(code){e.preventDefault();e.stopImmediatePropagation()}}return}
  if((st.next||T.revisit)&&e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();advance();return}
  if(e.key==='Backspace'&&!st.glass){e.preventDefault();e.stopImmediatePropagation();back();return}
  if(!T.ready&&!st.free){const c=eventCode(e);if(c){e.preventDefault();e.stopImmediatePropagation()}return} // between two steps nothing slips through
  if(st.free||allowOf(st).includes('any'))return;
  const code=eventCode(e);if(!code)return;const b=bindings(ctx.state.settings),act=Object.keys(b).find(k=>b[k]===code);
  if(!act){if(code==='Enter'||code==='Space'||/^(?:Digit|Numpad)[1-9]$/.test(code)){e.preventDefault();e.stopImmediatePropagation()}return}
  const allow=allowOf(st);if(allow.includes(act))return;e.preventDefault();e.stopImmediatePropagation();nudge(act)
 },true);
 // clicks on study buttons that are not this step's lesson are held back the same way
 const logical=el=>{const a=el.dataset?.action;if(['study-submit','study-retry-card','cloze-all','study-reveal'].includes(a))return 'reveal';if(a==='cloze-one'||el.classList.contains('blank'))return 'blank';if(a==='study-rate')return el.dataset.rating==='known'?'known':'missed';if(a==='study-next'||a==='study-skip')return 'next';if(a==='study-prev')return 'previous';if(a==='study-resume')return 'resume';if(a==='star')return 'star';if(a==='study-choice')return 'choice';if(a==='bind-shortcut')return 'bind';if(a==='study-opts')return 'opts';if(a==='study-exit')return 'exit';if(a==='study-jump-open'||a==='study-jump-close'||a==='study-jump'||a==='study-strip')return 'jump';if(a==='direct-create'||a==='edit-deck'||a==='open-deck')return 'direct';if(a&&(a.startsWith('study-')||a.startsWith('cloze-')))return 'card';return null};
 document.addEventListener('click',e=>{
  if(!T||bypass)return;const st=T.list[T.i];if(!st||st.glass||st.free||e.target.closest?.('#tour,.tour-inline'))return;if(!T.ready){e.preventDefault();e.stopImmediatePropagation();return}const allow=allowOf(st);
  if(!onlyOk(st,e.target)&&!(e.target.closest?.('#modal')&&!st.inDialog)){e.preventDefault();e.stopImmediatePropagation();const el=e.target.closest?.('[data-action],.blank');if(st.inDialog)nudgeBox();else nudge(el?logical(el):e.target.closest?.('.question.flash-tap')?'reveal':null);return} // only the thing the step points at
  if(st.clicked&&e.target.closest?.(st.clicked))T.clicked=true;
  if(allow.includes('any'))return;
  const el=e.target.closest?.('[data-action],.blank');if(el){const act=logical(el);if(act&&!allow.includes(act)){e.preventDefault();e.stopImmediatePropagation();nudge(act);return}}
  else if(e.target.closest?.('.question.flash-tap')&&!allow.includes('reveal')){e.preventDefault();e.stopImmediatePropagation();nudge('reveal');return} // a tap on a 주관식 card flips it (= 정답 보기 / 다시 풀기)
  const sw=e.target.closest?.('[data-pref]');if(sw&&!allow.includes(sw.dataset.pref==='silhouette'?'silhouette':'opts')){e.preventDefault();e.stopImmediatePropagation();nudge()}
 },true);
 // the first time this device opens the app (never under automated tests) the tour starts by itself, on 홈
 const auto=()=>{if(autoTried)return;try{if(localStorage.getItem(DONE_KEY)||navigator.webdriver)return}catch{return}autoTried=true;
  const tryStart=(n=0)=>{if(T||ctx.sandbox)return;if(ctx.ready&&!ctx.locked&&ctx.route==='home'&&!document.querySelector('dialog[open]')&&!document.querySelector('main .boot-state'))start({auto:true}).catch(()=>{});else if(n<60)setTimeout(()=>tryStart(n+1),500)};setTimeout(tryStart,700)};
 if(!['f-flash.web.app','f-flash.firebaseapp.com','daily-cards-8fe0b.web.app','daily-cards-8fe0b.firebaseapp.com'].includes(location.hostname))window.__dcTourGo=t=>{if(!T)return false;const i=T.list.findIndex(x=>x.id===t||x.title===t);if(i<0)return false;T.dir=1;go(i);return true}; // tests: jump to a step
 return {start,end,auto}
}
