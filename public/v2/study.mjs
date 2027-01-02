
import {cardImageBlob} from './print-export.mjs';
import {earn as earnPoints} from './points.mjs';
import {timerTag,timerResult,timerPace} from './timer.mjs';
import {limitOf,limitTag,watchLimit,renew,rested} from './limit.mjs';
import {applySilhouettes} from './silhouette.mjs';
import {clone as copyData,studyCard,choiceCountOf,photoMasks,cardById} from './model.mjs';
import {linkedAnswer} from './pair.mjs';
import {grade,choiceOrder,id,answerIndices,answerText,answerNumbers,validAnswers,linkedEditPlan,applyLinkedEdits,optionNotesFor,resetDeck,sameAnswer} from './model.mjs';
import {validateCard,readImage,readMedia} from './editor.mjs';
import {photoSize} from './masks.mjs';
import {explanationHtml,tableFieldHead,textForAI,hasTable} from './table-text.mjs';
import {spreadShuffle,cardInfo,trashItems,restore,hash,normalizeText,linkedDeletePlan,linkedDeleteIds,choiceMarkerOnly,exportCards,exportFile,cardRefs,putMedia,folderDecks} from './model.mjs';
import {photos,isCold} from './photos.mjs';
import {$,esc,ib,icon,star,mediaImg,mediaUrl,cardPhoto,cardThumb,isWaiting,photosReady,coversReady,avKind,avUrl,avChip,typeNames,progressBar,counts,downloadJSON,openRun,todayDue} from './library-ui.mjs';
import {DUE_BATCH} from './review.mjs';
import {bindings,keyLabel,eventCode} from './shortcuts.mjs';
import {marksSvg} from './print-export.mjs';
import {clozeFieldHTML,needBlank} from './cloze-edit.mjs';
import {growChoices,leavesRow} from './choice-rows.mjs';
import {prefs,deckPrefs as prefsOfDeck,autoAdvanceFor,inlineAutoSwitches} from './workshop.mjs';
let autoTimer=0;
const backTo=ctx=>ctx.route==='favorites'||ctx.route==='study'&&ctx.session?.returnRoute==='favorites'&&!ctx.session.deckId?'favorites':ctx.route==='timer'||ctx.route==='study'&&ctx.session?.returnRoute==='timer'?'timer':'home'; // where 돌아가기 leads: a 즐겨찾기 / 타이머 run goes back to its own page (also a run continued from a 타이머 run's end screen)
export function cancelAuto(){clearTimeout(autoTimer);autoTimer=0}
const deckFor=(ctx,s=ctx.session)=>ctx.state.decks.find(d=>d.id===s?.deckId);
// Deck name (big) and its description (small) above the study card (user 2026-12-12); a favourites session is titled 즐겨찾기.
// 학습 모드 tag beside the title while a deck is studied as 객관식 / 주관식 / 실루엣 (2026-12-20): ✕ = back to the cards as made
// A plain label since 2026-12-23 (사용자 '학습 중간에는 주관식 모드 객관식 모드 그냥 못 바꾸게 하자'): the form is chosen where the study starts (the row's 기본 · 객관식 · 주관식 buttons), not here.
const modeTag=(ctx,s)=>{const d=deckFor(ctx,s);if(!d)return '';const st=prefsOfDeck(ctx.state,d),mcq=st.answerMode==='mcq',n=choiceCountOf(st),label=mcq?'객관식 모드 '+n+'지':st.answerMode==='text'?'주관식 모드':st.silhouette?'실루엣 모드':'';if(!label)return '';
 return '<span class="study-mode-tag" title="'+label+' · 바꾸려면 돌아가서 다시 시작해요"><span class="mt-long">'+label+'</span><span class="mt-short">'+(mcq?n+'지':label.replace(' 모드',''))+'</span></span>'};
const studyTitle=(ctx,s)=>{const d=deckFor(ctx,s),fo=s?.folderId?ctx.state.folders.find(f=>f.id===s.folderId):null,name=d?d.name:fo?fo.name:s?.deckId?'':s?.folderId?'폴더':s?.mode==='due'?'오늘 복습':'즐겨찾기',desc=d?String(d.description||'').trim():fo?'폴더 전체 학습 · 덱 '+folderDecks(ctx.state,fo.id).length+'개':'';if(!name)return '';const w=[...name].reduce((a,ch)=>a+(ch.charCodeAt(0)>255?1.7:1),0); /* a long title gets a smaller font instead of being cut (user 2026-12-15) */return '<div class="study-title"><h1 class="study-deck-name'+(w>36?' name-longer':w>22?' name-long':'')+'" title="'+esc(name)+'">'+esc(name)+'</h1>'+(desc?'<p class="study-deck-desc" title="'+esc(desc)+'">'+esc(desc)+'</p>':'')+'</div>'};
const storedCard=ctx=>cardById(ctx.state,ctx.session?.ids[ctx.session.i]);
const current=ctx=>studyCard(ctx.state,storedCard(ctx)); // as it is studied: a deck's 풀이 방식 / 실루엣 can show it as 객관식·주관식·shadow (model studyCard) — the stored card is untouched
// A newer copy of the library arrived mid-study (app.mjs adoptState): when the card on screen is gone or was changed, the session's card is prepared and drawn again.
export const studyCardKey=ctx=>JSON.stringify(current(ctx)||null);
export function refreshStudyCard(ctx,before){const s=ctx.session;if(!s||studyCardKey(ctx)===before)return;const cid=s.ids[s.i];if(cid)delete s.attempts[cid];prepare(ctx);ctx.draw()}
const copySession=s=>{const {busy,clock,prefOverride,photoOpen,jumpOpen,jumpEnter,jumpQuery,...rest}=s;return {...copyData(rest),visited:[...s.visited]}};
const selection=s=>Array.isArray(s.selectedIndices)?s.selectedIndices:Number.isInteger(s.selected)&&s.selected>=0?[s.selected]:[];
function capture(s){if(s.ids[s.i])s.attempts[s.ids[s.i]]={submitted:s.submitted,answer:s.answer,blanks:[...(s.blanks||[])],selected:s.selected,selectedIndices:[...selection(s)],opened:[...s.opened],rating:s.rating,ratingTrigger:s.ratingTrigger||'',attemptId:s.attemptId,choices:structuredClone(s.choices)}}
// 일괄 채점: MCQ answers are only recorded while studying; everything is graded together when the session reaches its end.
// 덱 설정 개별/일괄 = 학습 화면 '객관식 즉시 채점' 스위치. 일괄: 객관식은 선택만 기억하고 세션 끝에 한꺼번에 채점(gradeBatch → batchReviewView).
// 시험 모드 (deck gradingMode 'batch', 2026-12-17 user '개별·일괄 → 학습 모드·시험 모드, 시험 모드에선 빈칸·플래시카드도 주관식으로'):
// MCQ choices are only remembered; flash, 주관식/사진 and blank cards take a typed answer (blanks: one box each); all are graded when the session ends.
const EXAM_TYPES=new Set(['mcq','basic','text','image','cloze']);
const batchOf=(st,c)=>EXAM_TYPES.has(c?.type)&&prefs(st,st.decks.find(d=>d.id===c.deckId))?.gradingMode==='batch';
const clozeKeys=c=>[...String(c.front||'').matchAll(/\{\{([^{}]+)\}\}/g)].map(m=>m[1]);
const examGiven=(c,at)=>c.type==='mcq'?(Array.isArray(at?.selectedIndices)&&at.selectedIndices.length>0):c.type==='cloze'?(at?.blanks||[]).some(v=>String(v||'').trim()):!!String(at?.answer||'').trim();
function examRight(c,at){if(c.type==='mcq')return grade(c,at.selectedIndices);if(c.type==='text'||c.type==='image')return grade(c,at.answer);
 if(c.type==='basic')return [c.back,...(c.accepted||[])].flatMap(x=>String(x??'').split(/\r?\n/)).some(a=>sameAnswer(a,at.answer));
 const keys=clozeKeys(c);return keys.length>0&&keys.every((k,i)=>sameAnswer(k,(at.blanks||[])[i]))}
// 문제당 시간 제한 (limit.mjs keeps the time). s.late = the cards of this run whose time ran out: in 시험 모드 such a question stays shut, the end screen counts them.
const lateFor=(ctx,s,c)=>!!(c&&s.late?.includes(c.id)&&limitOf(ctx.state,s)&&batchOf(ctx.state,c)&&!s.submitted);
const timedOut=new Set(); // attempts whose answer was opened by the clock — only for the line under the card
const settled=new Set(); // attempts answered once: changing the answer afterwards is not timed any more (다시 풀기 is a new attempt)
const limitNow=ctx=>{const s=ctx.session;if(ctx.route!=='study'||!s||s.complete||ctx.sandbox)return null;const limit=limitOf(ctx.state,s),c=limit?current(ctx):null;if(!c)return null;
 if(c.type==='cloze'?s.submitted||s.opened.length>=cloze(ctx,c).count:s.submitted||s.rating)settled.add(s.attemptId);else if(c.type==='cloze'&&!s.opened.length&&settled.delete(s.attemptId))renew(s.attemptId); /* blanks covered again = from the start */
 return{aid:s.attemptId,limit,open:!settled.has(s.attemptId),locked:lateFor(ctx,s,c),hold:!!s.jumpOpen||!!ctx.studyOptsOpen}};
async function timeUp(ctx,x,runs){const s=ctx.session,c=current(ctx);if(!s||!c||s.attemptId!==x.aid||s.busy||sliding||slidePending||ctx.locked)return false;
 s.late=[...new Set([...(s.late||[]),c.id])];
 if(!batchOf(ctx.state,c)){timedOut.add(s.attemptId);await studyAction(ctx,{action:c.type==='mcq'?'study-reveal':c.type==='cloze'?'cloze-all':'study-submit'});return false}
 const empty=examEnd(ctx,s);if(empty)await studyAction(ctx,{action:'study-skip'});else if(!(ctx.swipeTo&&innerWidth<=850&&motionOK()&&await ctx.swipeTo(1,'study-skip')))await studyAction(ctx,{action:'study-skip'});
 if(runs>=3&&ctx.session===s&&!s.complete&&ctx.route==='study'){rested();await ctx.ask('잠시 멈췄어요','<p>손대지 않은 채 문제 3개의 시간이 끝났어요.</p>',{ok:'이어서 풀기'});return false} // nobody is there: the rest of the exam must not run out by itself
 return true}
export function bindLimit(ctx){const x=limitNow(ctx);if(x?.locked)for(const el of document.querySelectorAll('.active-study>.study-stage :is(#studyAnswer,.cloze-input)'))el.readOnly=true;
 document.querySelector('.active-study')?.classList.toggle('time-up',!!x?.locked);watchLimit(()=>limitNow(ctx),(y,runs)=>timeUp(ctx,y,runs).catch(e=>{ctx.fail?.(e);return false}))}
// a new limit put in while a question is open: that question gets the whole of it
export function limitChanged(ctx){const s=ctx.session;if(!s)return;renew(s.attemptId);const cid=s.ids[s.i];if(s.late)s.late=s.late.filter(id=>id!==cid)}
const NO_ANSWER='<span class="exam-blank none" title="안 쓴 답"></span>'; // an empty slot, not a struck-out wrong answer
const examMine=(c,s,all=false)=>c.type==='cloze'?clozeKeys(c).map((k,i)=>{const v=String((s.blanks||[])[i]||'').trim();return v?'<span class="exam-blank '+(all||sameAnswer(k,v)?'ok':'bad')+'">'+esc(v)+'</span>':NO_ANSWER}).join('<span class="exam-sep">·</span>'):esc(String(s.answer||'').trim())||NO_ANSWER;
// Answers written in 시험 모드 before the deck was switched to 학습 모드: 정답 보기 still grades them, so they are shown (uncoloured until the answer is out)
const keptMine=(c,s)=>'<p class="exam-mine"><span>내 답</span> '+(c.type==='cloze'?clozeKeys(c).map((_,i)=>{const v=String((s.blanks||[])[i]||'').trim();return v?'<span class="exam-blank">'+esc(v)+'</span>':NO_ANSWER}).join('<span class="exam-sep">·</span>'):esc(s.answer))+'</p>';
// folder / favorites sessions have no deck of their own: their 선지 섞기 switch covers every deck with a multiple-choice card in the session (user 2026-12-12)
const sessionMcqDecks=(st,s)=>{const byId=new Map(st.cards.map(c=>[c.id,c])),ids=new Set();for(const cid of s?.ids||[]){const c=byId.get(cid);if(c?.type==='mcq')ids.add(c.deckId)}return st.decks.filter(d=>ids.has(d.id))};
const effectivePrefs=ctx=>prefs(ctx.state,deckFor(ctx)||ctx.state.decks.find(d=>d.id===current(ctx)?.deckId));
// The card being studied (furthest) when another one is on screen, or -1
function resumeIndex(s){const i=s.furthest;return !s.complete&&Number.isInteger(i)&&i>=0&&i<s.ids.length&&i!==s.i?i:-1}
// The list of cards changes (deleted, gone after a sync, put in another order): the card being studied stays the same card, or becomes the one after it when it is gone
export function keepIds(s,ids){const f=s.furthest;if(Number.isInteger(f)){const has=new Set(ids),at=f<s.ids.length?ids.indexOf(s.ids[f]):Math.max(0,ids.length-1);s.furthest=at>=0?at:Math.min(s.ids.slice(0,f).filter(x=>has.has(x)).length,Math.max(0,ids.length-1))}s.ids=ids}
// One step to card j. The place being studied moves along only when the step starts from there, or from a card further on that was answered: looking around in either direction leaves it.
const answeredNow=new WeakMap(); // session → the card answered while it is on screen (an answer from an earlier visit does not count)
function stepTo(ctx,s,j){const f=Number.isInteger(s.furthest)?s.furthest:s.i,on=j>s.i&&(s.i===f||s.i>f&&answeredNow.get(s)===s.ids[s.i]);s.furthest=f;capture(s);s.i=j;s.jumping=!on;prepare(ctx);delete s.jumping}
function prepare(ctx){answeredNow.delete(ctx.session);const s=ctx.session,c=current(ctx),old=c&&s.attempts[c.id];Object.assign(s,old?copyData(old):{submitted:false,answer:'',blanks:[],selected:-1,selectedIndices:[],opened:[],rating:'',ratingTrigger:'',attemptId:id(),choices:c?.type==='mcq'?choiceOrder(c,effectivePrefs(ctx).shuffleChoices):[]});s.ratingTrigger=old?.ratingTrigger||'';s.selectedIndices=old?(Array.isArray(old.selectedIndices)?[...old.selectedIndices]:Number.isInteger(old.selected)&&old.selected>=0?[old.selected]:[]):[];s.selected=s.selectedIndices[0]??-1;s.complete=s.i>=s.ids.length;
 if(c?.type==='mcq'&&(!Array.isArray(s.choices)||s.choices.length!==(c.options||[]).length||s.choices.some(o=>o.index>=(c.options||[]).length||o.label!==c.options[o.index]))){s.choices=choiceOrder(c,effectivePrefs(ctx).shuffleChoices);s.selectedIndices=[];s.selected=-1;if(!old?.ratingTrigger)s.submitted=false} // 풀이 방식 changed since this attempt: new choices
 if(!Array.isArray(s.blanks))s.blanks=[];
 if(old&&old.ratingTrigger!=='memorized'&&!(batchOf(ctx.state,c)&&!old.submitted)&&(old.submitted||old.opened?.length||old.selectedIndices?.length||Number.isInteger(old.selected)&&old.selected>=0)){Object.assign(s,{submitted:false,answer:'',blanks:[],selected:-1,selectedIndices:[],opened:[],rating:'',ratingTrigger:'',attemptId:id()})} // coming back to a card whose answer was seen but not rated with 다시 보기/암기 완료 shows the question again (user 2026-12-13); its earlier result stays in the record
if(!s.jumping)s.furthest=Math.max(Number.isInteger(s.furthest)?s.furthest:0,Math.min(s.i,s.ids.length-1))} // furthest = where studying had got to (jumps to look around don't move it)
// Each card's colour in the study bar and strip: this session's result, otherwise what it was already checked as (any session — 오답 복습·처음부터 too; user 2026-12-11).
// 다음/건너뛰기 in an in-order ▶ 학습 session: cards already checked (before or during it) are passed over.
const skipsDone=s=>!s.random&&!!(s.deckId||s.folderId)&&(!s.mode||s.mode==='continue');
// Looking back at earlier cards, 다음 goes through them one by one: it used to jump straight to the card being studied (user 2026-12-30). 하던 카드 (study-resume) is the way back.
const lookingBack=s=>Number.isInteger(s.furthest)&&s.i<s.furthest;
function nextIndex(ctx,s){let j=s.i+1;if(skipsDone(s)&&!lookingBack(s))while(j<s.ids.length&&['known','missed'].includes(s.results[s.ids[j]]??ctx.state.ratings[s.ids[j]]))j++;return j}
function cardStatus(ctx,s,cid){const r=s.results[cid];if(r==='known'||r==='missed')return r;const old=ctx.state.ratings[cid];return old==='known'||old==='missed'?old:'fresh'}
const STATUS_NAME={known:'암기 완료',missed:'다시 보기',fresh:'미학습'};
// A square per card under the progress bar (blue/red/grey, current one ringed); numbers drop out when squares get small (CSS container query).
function cardStrip(ctx,s){const n=s.ids.length;return '<div class="card-strip'+(n>40?' dense':'')+'" style="--n:'+n+'" role="list" aria-label="카드별 진행">'+s.ids.map((cid,i)=>{const st=cardStatus(ctx,s,cid),label=(i+1)+'번 · '+STATUS_NAME[st]+(i===s.i?' · 지금 카드':'');
 return '<button type="button" role="listitem" class="cs-cell cs-'+st+(i===s.i?' current':'')+'" data-action="study-strip" data-index="'+i+'" title="'+label+'" aria-label="'+label+'"'+(i===s.i?' aria-current="true"':'')+'><span>'+(i+1)+'</span></button>'}).join('')+'</div>'}
function tick(s){if(s.clock){s.elapsedMs+=(Date.now()-s.clock);s.clock=Date.now()}}
const pendingSeen=new Set();
// Saves can wait (later ms, then a moment when nothing moves — app calm) so the heavy write — the whole library, photos included, into IndexedDB (~0.15s with
// 54MB) — does not land on the card slide (user 2026-12-18 '암기 완료·다시 보기 누르고 넘어갈 때 렉'). Hiding the app flushes them at once,
// and an older save never puts back an older study position over a newer one (saveSeq).
const laterWaits=new Set();let saveSeq=0,savedSeq=0;
function waitLater(ms,ctx){return new Promise(r=>{let t=0;const done=()=>{clearTimeout(t);laterWaits.delete(done);r()};laterWaits.add(done);t=setTimeout(()=>{if(ctx?.calm)ctx.calm().then(done);else done()},ms)})}
if(typeof document!=='undefined'){const flush=()=>{for(const f of [...laterWaits])f()};document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});addEventListener('pagehide',flush)}
// Studying writes one small note per answer; the library itself is written once, when the hands rest (2026-12-27 '정답 공개부터 옆으로 넘기고 하는 모든 부분에서 렉'):
// every answer used to copy the whole library (5,000 cards, 25,000 records) into IndexedDB, 30–50ms each — 0.1–0.4s on a busy computer — and then into the cloud. Flipping fast leaves
// no quiet moment, so it landed in the middle of the slides. Now answers gather here (held) and are written together: leaving the study, hiding the page, 20s without a touch, or 5 minutes at the
// next pause. The note (app.mjs noteHeld, the same one 기다리며 학습 uses) brings them back if the page dies before that.
const HOLD_IDLE=20e3,HOLD_MAX=300e3;let held=null;
function openHeld(ctx){let open;const gate=new Promise(r=>open=r),t0=performance.now(),h=held={list:[],ratings:{},events:new Map(),sessions:{},place:{},go:null,p:null};
 const eye=setInterval(()=>{const q=ctx.quietFor?.()??Infinity;if(q>=HOLD_IDLE||performance.now()-t0>=HOLD_MAX&&q>=1500)done()},1000),done=()=>{clearInterval(eye);laterWaits.delete(done);open()};laterWaits.add(done);h.go=done;
 h.p=gate.then(()=>{if(held===h)held=null;return ctx.mutate(state=>{const ix={};for(const f of h.list)f(state,false,ix)},{render:false,light:true})}).then(()=>{if(!held)ctx.noteHeld?.(null)});h.p.catch(()=>{});return h}
const running=new Set();
// A new session reads the saved record: run any save still waiting and let them all finish first.
// answers not in the library yet (one tapped while the others were being written)
export const answersWaiting=()=>!!held||running.size>0;
// 오프라인에서 온라인으로 (seat.mjs): what waited to be written is let go of with the rest of the offline study
export function forgetWaiting(){unsaved.length=0;pendingSeen.clear()}
export async function settleSaves(){for(const f of [...laterWaits])f();await Promise.allSettled([...running])}
// A save nobody waits for. Written where it is called, its error handler kept everything around it alive until the save was done — and answers are saved together when the study is left, so
// every card gone through stayed in memory with its whole screen and photos, about 1,100 elements a card, until a phone threw the page away (2026-12-28 '한참 공부 중인데 다시 로딩'). Here it holds only ctx.
function persistLater(ctx,o){persist(ctx,o).catch(err=>ctx.fail?.(err))}
function persist(...a){const p=persistNow(...a);running.add(p);p.then(()=>running.delete(p),()=>running.delete(p));return p}
// 학습 포인트 (2026-12-20): 카드를 평가하면 1점, 시험 모드는 맞으면 2점·틀리면 1점 — 한 번의 학습에서 카드마다 한 번만. 튜토리얼 연습은 제외.
const pointed=new WeakMap(),deckRun=new Map(); // deckRun: the deck's run under way — left and taken up again it is still the same run (2026-12-25)
function award(ctx,s,cid,n){if(ctx.sandbox||ctx.out||!s||!cid)return;let g=pointed.get(s);if(!g)pointed.set(s,g=new Set());if(s.deckId)deckRun.set(s.deckId,g);if(g.has(cid))return;g.add(cid);g.pts=(g.pts||0)+n;earnPoints(n,'study')}
// 암기 완료/다시 보기 whose save failed after the card had already moved on (keep): written again with this session's next save — the screen said 암기 완료 while the record stayed 봤음 for good.
const unsaved=[],rateSeq=new Map(); // rateSeq: saves can wait different times — an older answer never lands over a newer one on the same card
// Answers and places on their way to the disk: a page opened right after 학습 is drawn with them already in (app draw). It used to be drawn a second time when the save was done, ~0.4s later —
// a button pressed at that moment was swapped away under the finger and nothing happened (2026-12-26). Only for a drawn copy: the real write follows by itself, in its own order.
export const coming=new Map();
export function withComing(state){const ix={};for(const f of coming.values())f(state,true,ix);return state}
async function persistNow(ctx,{rating=null,draw=true,later=0,keep=false,hold=false}={}){
 const s=ctx.session;if(!s)return;const c=current(ctx);if(c)s.visited.add(c.id);if(rating&&c&&['known','missed'].includes(rating))award(ctx,s,c.id,1);capture(s);tick(s);
 const saved={...copySession(s),savedAt:Date.now()},deckId=s.deckId,aid=s.attemptId,seen=[...pendingSeen],again=unsaved.splice(0).filter(u=>u.s===s),has=(state,ix,cid)=>(ix.cards??=new Set(state.cards.map(x=>x.id))).has(cid),
  rate=(state,u,ix)=>{if(!has(state,ix,u.id))return;state.ratings[u.id]=u.rating;ix.at??=new Map(state.events.map((x,k)=>[x.attemptId,k]));const k=ix.at.get(u.aid);if(k!==undefined)state.events[k]={...state.events[k],rating:u.rating};else{ix.at.set(u.aid,state.events.length);state.events.push({id:u.id,rating:u.rating,time:u.time,attemptId:u.aid})}};pendingSeen.clear();const changed=!!(rating&&c)||!!(c&&!ctx.state.ratings[c.id])||!!deckId||seen.length>0||again.length>0; // attempt id taken now: the save may run after the session has already moved to the next card
 const place={at:saved}; // where the study stands; of the answers written together only the last one's is kept
 const seq=++saveSeq,change=(state,copy=false,ix={})=>{
  for(const u of again)rate(state,u,ix); // first, so a newer answer on the same card below wins
  for(const sid of seen)if(!state.ratings[sid]&&has(state,ix,sid))state.ratings[sid]='seen'; // cards passed while flipping quickly (saved together a moment later)
  if(c&&has(state,ix,c.id)){if(!state.ratings[c.id])state.ratings[c.id]='seen';if(rating&&(rateSeq.get(c.id)||0)<(copy?seq+1:seq)){if(!copy)rateSeq.set(c.id,seq);/* copy: the write itself may be under way, with this number already taken */rate(state,{id:c.id,rating,aid,time:now},ix)}}
  if(deckId&&place.at&&seq>=savedSeq&&state.decks.some(d=>d.id===deckId)){state.settings.sessions??={};state.settings.sessions[deckId]=place.at;if(!copy)savedSeq=seq}
 };let now=Date.now();
 if(changed)coming.set(seq,change);try{
 // answers of a study going on gather; whatever has to be written now (leaving, hiding …) takes them along in the same write
 const plain=!ctx.sandbox&&!ctx.bootStudy&&!ctx.waitStudy&&!ctx.out;if(changed&&plain&&(hold||held)){const h=held||openHeld(ctx);h.list.push(change);if(deckId){if(h.place[deckId])h.place[deckId].at=null;h.place[deckId]=place}
  if(hold){const was=k=>ctx.state.ratings[k]??null,put=(k,v)=>{h.ratings[k]=[h.ratings[k]?h.ratings[k][0]:was(k),v]},mark=u=>{put(u.id,u.rating);const e=h.events.get(u.aid);if(e)e.rating=u.rating;else if(!ctx.state.events.some(x=>x.attemptId===u.aid))h.events.set(u.aid,{id:u.id,rating:u.rating,time:u.time,attemptId:u.aid})};
   for(const u of again)mark(u);for(const k of seen)if(!was(k)&&!h.ratings[k])put(k,'seen');if(rating&&c)mark({id:c.id,rating,aid,time:now});else if(c&&!was(c.id)&&!h.ratings[c.id])put(c.id,'seen');
   if(deckId&&!ctx.state.decks.find(d=>d.id===deckId)?.lock)h.sessions[deckId]=[ctx.state.settings.sessions?.[deckId]?.savedAt??null,saved]; /* a locked deck's answers are never written open */
   ctx.noteHeld?.({ratings:h.ratings,events:[...h.events.values()],sessions:h.sessions})}
  else if(later)waitLater(later,ctx).then(h.go);else h.go();
  await h.p;if(draw&&ctx.session===s&&ctx.route==='study')ctx.draw();return}
 if(later)await waitLater(later,ctx); // let the next screen / card paint and slide in before the heavy write
 now=Date.now();
 if(changed)await ctx.mutate(state=>change(state),{render:false,light:true})}catch(e){if(ctx.session===s){unsaved.push(...again);if(keep&&rating&&c)unsaved.push({s,id:c.id,rating,aid,time:now})}for(const sid of seen)pendingSeen.add(sid);throw e}finally{coming.delete(seq)}
 if(draw&&ctx.session===s&&ctx.route==='study')ctx.draw()
}
// The first card shows before the session is saved (it used to wait for the save: ~90ms on a phone with a big library, 2026-12-23). Practice and
// 기다리며 학습 keep everything in memory — cheap, and their panels read the saved session right away — so those still save first.
// The first card's own photos are read before the screen opens (at most 120ms, usually a few): the card then knows their sizes on its very first frame —
// on a phone the question under a wide photo sat low for one frame and jumped up 180px (2026-12-23). Later cards were already read ahead (warmNeighbours).
async function warmFirst(ctx){const c=current(ctx);if(!c||typeof Image!=='function')return;await photosReady(ctx.state,comingRefs(ctx,8),{limit:400});await coversReady(ctx.state,[c],{limit:300});const jobs=[];
 for(const u of [...(c.frontMedia||[]).map((_,i)=>cardPhoto(ctx.state,c,i,{open:!!ctx.session?.submitted})),...(c.optionMedia||[]).flat().map(ref=>mediaUrl(ctx.state,ref))]){if(!u||isWaiting(u)||warmed.has(u))continue;const im=new Image();im.decoding='async';im.src=u;warmed.set(u,im);if(im.decode)jobs.push(im.decode().catch(()=>{}))}
 if(jobs.length)await Promise.race([Promise.all(jobs),new Promise(r=>setTimeout(r,120))]);coolOld()}
// 사진은 필요할 때만 (2026-12-25, photos.mjs): the photos of the cards about to come — this one, the next n in the order 다음 goes, the last two.
function comingRefs(ctx,n){const s=ctx.session,by=new Map(ctx.state.cards.map(c=>[c.id,c])),out=[];if(!s?.ids?.length)return out;const add=j=>{const c=by.get(s.ids[j]);if(c)out.push(...cardRefs(c).filter(r=>isCold(ctx.state.media?.[r])))};
 let j=Math.min(s.i,s.ids.length-1);for(let k=0;k<=n&&j<s.ids.length;k++){add(j);j=nextIndex(ctx,{...s,i:j})}add(s.i-1);add(s.i-2);return out}
// The deck that was opened: its photos come onto this device behind the study (so it can be studied without internet afterwards), and as many as fit are
// kept in memory in the order they will be seen, so ‹ › and jumps show them at once. One deck at a time; it goes on after the study is left.
let deckJob=0;
async function deckPhotos(ctx){const s=ctx.session,me=++deckJob,st=ctx.state;if(!s?.ids?.length)return;const by=new Map(st.cards.map(c=>[c.id,c])),refs=[...new Set([...s.ids.slice(s.i),...s.ids.slice(0,s.i)].flatMap(id=>by.has(id)?cardRefs(by.get(id)):[]))].filter(r=>isCold(st.media?.[r]));if(!refs.length)return;
 await Promise.all([photos.ready,new Promise(r=>setTimeout(r,700))]);const here=refs.filter(r=>photos.onDisk.has(r)&&!photos.has(r));
 for(let i=0;i<here.length&&me===deckJob&&ctx.session===s&&photos.room>.4;i+=16){await photos.load(here.slice(i,i+16),{strict:false});await new Promise(r=>setTimeout(r,30))}
 if(me===deckJob)await photos.download(refs,{go:()=>me===deckJob})}
async function openStudy(ctx){const s=ctx.session;deckPhotos(ctx).catch(e=>console.warn('deck photos',e));if(ctx.resumeAt){const k=s?.ids?.indexOf(ctx.resumeAt)??-1;ctx.resumeAt=null;if(k>=0&&!s.complete){if(k!==s.i){s.i=k;s.jumping=true;prepare(ctx);delete s.jumping}const was=s.deckId&&ctx.state.settings.sessions?.[s.deckId],f=was?.complete?-1:s.ids.indexOf(was?.ids?.[was.furthest]);s.furthest=f>=0?f:k}} /* after a reload: the card that was on screen (app backToStudy) */await warmFirst(ctx);if(ctx.session!==s)return;if(ctx.sandbox||ctx.bootStudy||ctx.waitStudy||ctx.out){await persist(ctx,{draw:false});ctx.go('study');return}ctx.go('study');persistLater(ctx,{draw:false,later:420,hold:true})}
export async function pauseStudy(ctx,{later=0}={}){cancelAuto();const s=ctx.session;if(!s||ctx.route!=='study')return;tick(s);s.clock=0;if(s.busy)return;await persist(ctx,{draw:false,later})}
// 랜덤 for a list of cards or ids: the deck position (deck neighbours stay apart) and the card itself (same answer · photo · topic stay apart) of each; `after` = ids just shown
const mixed=(ctx,list,after=[])=>{const at=new Map(ctx.state.cards.map((c,k)=>[c.id,k])),k=x=>at.get(x&&typeof x==='object'?x.id:x);return spreadShuffle(list,k,{after,card:x=>ctx.state.cards[k(x)]})};
export async function startDeckStudy(ctx,deckId,mode){await settleSaves();if(ctx.openDecks&&!await ctx.openDecks([deckId]))return;
 const deck=ctx.state.decks.find(d=>d.id===deckId);if(!deck)return ctx.toast('덱이 없어요.');const cards=ctx.state.cards.filter(c=>c.deckId===deckId),valid=new Set(cards.map(c=>c.id)),saved=ctx.state.settings.sessions?.[deckId],run=openRun(ctx.state,deckId);
 // ↺ 처음부터 with a run still under way (every card checked, so ▶ goes back to it): starting over would drop it — ask once
 if(mode==='restart'&&run){const pick=await ctx.ask(run.given?'풀던 시험이 있어요':'풀던 학습이 있어요','<p>'+run.total+'장 중 '+run.at+'번째까지 왔어요. '+(run.given?'새로 시작하면 쓴 답이 지워져요.':'새로 시작하면 첫 카드부터 다시 봐요. 학습 기록은 그대로예요.')+'</p>',{ok:'이어서',discard:'새로 시작'});if(!pick)return;if(pick===true)mode='continue'}
 // 오답 복습 takes the deck's place in 이어서 학습: an exam left in the middle would lose the answers written but not graded yet — ask once (2026-12-23)
 // The page was opened again in the middle of 오답 복습 (app backToStudy): the same run goes on as it was left — it used to begin anew with what was still wrong (2026-12-25)
 let again=mode==='missed'&&!!ctx.resumeAt&&saved?.mode==='missed'&&!saved.complete&&!saved.batchGraded;
 if(mode==='missed'&&!again&&saved&&!saved.complete&&!saved.batchGraded&&prefs(ctx.state,deck).gradingMode==='batch'){const n=Object.entries(saved.attempts||{}).filter(([id,a])=>valid.has(id)&&a&&!a.submitted&&(a.selectedIndices?.length||String(a.answer||'').trim()||(a.blanks||[]).some(v=>String(v||'').trim()))).length;
  if(n){const pick=await ctx.ask('풀던 시험이 있어요','<p>쓴 답 '+n+'개가 아직 채점되지 않았어요. 오답 복습을 시작하면 그 답이 지워져요.</p>',{ok:'시험 이어서',discard:'오답 복습'});if(!pick)return;if(pick===true){if(saved.mode==='missed')again=true;else mode='continue'}}}
 if((mode==='continue'||again)&&saved&&!saved.complete&&saved.ids?.slice(saved.i).some(x=>valid.has(x))){
  cancelAuto();const s=structuredClone(saved),previous=s.ids[s.i];if(again);else if(run||cards.every(c=>['known','missed'].includes(ctx.state.ratings[c.id])))s.mode='restart';else if(!s.mode||['restart','missed'].includes(s.mode))s.mode='continue'; /* a 처음부터 run resumes like 이어서 학습: at the first unchecked card — with none left, at the place it was left, every card in turn */keepIds(s,s.ids.filter(x=>valid.has(x)));s.i=s.ids.includes(previous)?s.ids.indexOf(previous):Math.min(saved.ids.slice(0,saved.i).filter(x=>valid.has(x)).length,s.ids.length-1);
  // The deck's 랜덤 setting changed since this session began: re-order the cards not studied yet (those already seen keep their places).
  {const want=!!prefs(ctx.state,deck).random,to=s.furthest>s.i?s.furthest+1:s.i; /* left while looking back: what was studied keeps its place */if(!!s.random!==want){const head=s.ids.slice(0,to),rest=s.ids.slice(to);if(want){rest.splice(0,rest.length,...mixed(ctx,rest,head))}else{const pos=new Map(cards.map((c,k)=>[c.id,k]));rest.sort((a,b)=>(pos.get(a)??0)-(pos.get(b)??0))}s.ids=[...head,...rest];s.random=want}
  // sessions shuffled an older way (before 2026-12-27 equal answers and topics were not looked at): the cards not reached yet are mixed once more
  else if(want&&(s.spread||0)<2&&s.ids.length-s.i>2){const to=Math.max(s.i,s.furthest||0)+1,head=s.ids.slice(0,to),rest=s.ids.slice(to);s.ids=[...head,...mixed(ctx,rest,head)]}if(s.random)s.spread=2}s.visited=new Set(s.visited||[]);s.attempts??={};if(!run&&!again)learnedFirst(ctx,s,cards);
  // 랜덤 was switched while this card was on screen and it was never answered: it doesn't get to stay first — reorder from here
  if(s.randomToggleCard){const tid=s.randomToggleCard;delete s.randomToggleCard;if(!(s.furthest>s.i)&&s.ids[s.i]===tid&&!['known','missed'].includes(ctx.state.ratings[tid])&&!s.results?.[tid]){const rest=s.ids.slice(s.i);if(s.random){rest.splice(0,rest.length,...mixed(ctx,rest,s.ids.slice(0,s.i+1)));if(rest.length>1&&rest[0]===tid){const j=1+Math.floor(Math.random()*(rest.length-1));[rest[0],rest[j]]=[rest[j],rest[0]]}}else{const pos=new Map(cards.map((c,k)=>[c.id,k]));rest.sort((a,b)=>(pos.get(a)??0)-(pos.get(b)??0))}s.ids=[...s.ids.slice(0,s.i),...rest];delete s.attempts[tid]}}if(deckRun.has(deckId))pointed.set(s,deckRun.get(deckId));s.clock=Date.now();s.busy=false;s.returnRoute=backTo(ctx)==='timer'?'timer':'home';ctx.session=s;ctx.folderId=deck.folderId;prepare(ctx);await openStudy(ctx);return
 }
 // '학습' resumes an unfinished session. With none, every card — those already checked (다시 보기/암기 완료) pulled to the front
 // in deck order, the rest after them (shuffled if 랜덤) — starting at the first unchecked card. Card order in the deck is untouched.
 const learned=c=>['known','missed'].includes(ctx.state.ratings[c.id]),fresh=cards.filter(c=>!learned(c));
 ctx.folderId=deck.folderId;
 if(mode==='continue'&&fresh.length&&fresh.length<cards.length){const want=!!prefs(ctx.state,deck).random,rest=want?mixed(ctx,fresh):[...fresh];
  if(!want){await startStudy(ctx,cards,mode,deckId,{preserveOrder:true,startAt:cards.findIndex(c=>!learned(c)),random:false});return} // card numbers stay the deck's (user 2026-12-11); 다음 skips cards already checked
  const done=cards.filter(learned);await startStudy(ctx,[...done,...rest],mode,deckId,{preserveOrder:true,startAt:done.length,random:want});return}
 // every card already checked (e.g. 객관식으로 on a finished deck): 'continue' passes over checked cards, so the run ended after one card — each card comes in turn instead
 await startStudy(ctx,mode==='missed'?cards.filter(c=>ctx.state.ratings[c.id]==='missed'):cards,mode==='continue'&&cards.length&&!fresh.length?'restart':mode,deckId)
}
// 폴더 전체 학습 (user 2026-12-12): every deck in the folder (sub-folders too) one after another, in library order.
// ▶ = like a deck's ▶ 학습: starts at the first card not yet checked and 다음 passes over checked ones; 'missed' = the folder's 오답 only.
// Not saved as a resumable session (sessions are kept per deck); ratings/events are recorded as usual.
export function folderCards(st,folderId){const order=new Map(folderDecks(st,folderId).map((d,i)=>[d.id,i]));return st.cards.filter(c=>order.has(c.deckId)).sort((a,b)=>order.get(a.deckId)-order.get(b.deckId))}
export async function startFolderStudy(ctx,folderId,mode='continue'){await settleSaves();if(ctx.openDecks&&!await ctx.openDecks(folderCards(ctx.state,folderId).map(c=>c.deckId)))return;
 const fo=ctx.state.folders.find(f=>f.id===folderId);if(!fo)return ctx.toast('폴더가 없어요.');const cards=folderCards(ctx.state,folderId),learned=c=>['known','missed'].includes(ctx.state.ratings[c.id]);
 if(mode==='missed'){const miss=cards.filter(c=>ctx.state.ratings[c.id]==='missed');if(!miss.length)return ctx.toast('이 폴더에는 오답이 없어요.');const random=!!ctx.state.settings.sessionRandom;await startStudy(ctx,random?mixed(ctx,miss):miss,'missed',null,{preserveOrder:true,random,folderId});return}
 if(!cards.length)return ctx.toast('이 폴더에는 카드가 없어요. 덱에 카드를 먼저 넣어 주세요.');const first=cards.findIndex(c=>!learned(c));
 if(first<0)return ctx.toast('폴더의 모든 카드를 학습했어요. 다시 하려면 폴더 초기화나 오답 복습을 쓰세요.');
 if(ctx.state.settings.sessionRandom){const done=cards.filter(learned),rest=mixed(ctx,cards.filter(c=>!learned(c)));await startStudy(ctx,[...done,...rest],'continue',null,{preserveOrder:true,startAt:done.length,random:true,folderId});return}
 await startStudy(ctx,cards,'continue',null,{preserveOrder:true,startAt:first,random:false,folderId})
}
// Resumed '학습': cards already checked move to the front (in the order they had), unchecked ones keep theirs after them;
// cards added to the deck since then join the end. Study continues at the first unchecked card.
// 시험 모드 has no ratings until the end: a question already answered counts as passed, so it resumes at the first unanswered one (all answered: the last)
function learnedFirst(ctx,s,cards){const isDone=x=>['known','missed'].includes(ctx.state.ratings[x]),byId=new Map(cards.map(c=>[c.id,c])),answered=x=>{const c=studyCard(ctx.state,byId.get(x)),at=s.attempts?.[x];return batchOf(ctx.state,c)&&!at?.submitted&&examGiven(c,at)};
 const startAt=ids=>{let last=-1;for(let i=0;i<ids.length;i++){if(isDone(ids[i]))continue;if(!answered(ids[i]))return i;last=i}return last};
 // in order: the deck's own order (numbers stay put), resume at the first card not yet checked
 if(!s.random&&(!s.mode||s.mode==='continue')){const ids=cards.map(c=>c.id),first=startAt(ids);if(first<0)return;s.ids=ids;s.i=first;s.furthest=first;return}
 const has=new Set(s.ids),order=[...s.ids,...cards.filter(c=>!has.has(c.id)).map(c=>c.id)];
 const done=order.filter(isDone),rest=order.filter(x=>!isDone(x));if(!rest.length)return;s.ids=[...done,...rest];
 // always the first card not yet checked (user 2026-12-11), even if the last visit had jumped further ahead
 s.i=startAt(s.ids);s.furthest=s.i}
export async function startStudy(ctx,cards,mode,deckId=null,{preserveOrder=false,startAt=0,random=null,restart=false,folderId=null}={}){await settleSaves();if(ctx.openDecks&&!await ctx.openDecks(cards.map(c=>c.deckId)))return;
 if(!cards.length)return ctx.toast('학습할 카드가 없어요.');cancelAuto();deckRun.delete(deckId);const deck=ctx.state.decks.find(d=>d.id===deckId);let ids=cards.map(x=>x.id);if(!preserveOrder&&(mode==='shuffle'||deck&&prefs(ctx.state,deck).random))ids=mixed(ctx,ids);
 ctx.session={ids,i:Math.min(startAt,ids.length-1),furthest:Math.min(startAt,ids.length-1),results:{},visited:new Set(),attempts:{},mode,deckId,random:random??(!preserveOrder&&(mode==='shuffle'||!!(deck&&prefs(ctx.state,deck).random))),spread:2,returnRoute:backTo(ctx),...(folderId?{folderId}:{}),elapsedMs:0,clock:Date.now(),before:deck?counts(ctx.state,deck.id).pct:null,complete:false,...(restart?{restart:true}:{})};
 prepare(ctx);await openStudy(ctx)
}
function scheduleAuto(ctx,r,trigger){cancelAuto();const s=ctx.session,c=current(ctx);if(r!=='known'||!c||!autoAdvanceFor(ctx.state,trigger))return;const attempt=s.attemptId;const delay=0;autoTimer=setTimeout(()=>{if(!document.hidden&&ctx.route==='study'&&ctx.session===s&&s.attemptId===attempt&&s.rating===r&&!s.busy&&autoAdvanceFor(ctx.state,trigger))studyAction(ctx,{action:'study-next'}).catch(ctx.fail)},delay)}
function timeLabel(ms){const seconds=Math.max(0,Math.floor((ms||0)/1000));return Math.floor(seconds/60)+'분 '+seconds%60+'초'}
// A question whose text holds a table (Markdown pipes or tab-separated rows, as in explanations) is drawn with the table (2026-12-17 '문제에도 표').
const stem=(html,plain)=>hasTable(plain)?'<div class="stem-rich">'+explanationHtml(plain)+'</div>':rich(html,plain);
const rich=(html,plain)=>{if(!html)return esc(plain);const t=document.createElement('template');t.innerHTML=html;const allowed=new Set(['B','STRONG','I','EM','U','S','STRIKE','SPAN','FONT','DIV','P','BR','UL','OL','LI','SUB','SUP','MARK']);for(const n of [...t.content.querySelectorAll('*')]){if(!allowed.has(n.tagName)){n.replaceWith(document.createTextNode(n.textContent||''));continue}const saved={color:n.style.color,backgroundColor:n.style.backgroundColor,fontWeight:n.style.fontWeight,fontStyle:n.style.fontStyle,textDecoration:n.style.textDecoration,fontSize:n.style.fontSize},fontColor=n.getAttribute('color');for(const a of [...n.attributes])n.removeAttribute(a.name);for(const [k,v] of Object.entries(saved))if(v)n.style[k]=v;if(fontColor)n.style.color=fontColor}return t.innerHTML};
export {rich};
// Lab values come from the card's own "labs" field (no guessing from the stem text).
// Items are split on line breaks, "; " and ", " (a comma inside 18,500 is kept), shown as a compact grid.
// Shown exactly as typed, line breaks included.
// Lab values fold away (user 2026-12-13 '랩 수치 같은 거는 접을 수 있게'); the open/closed choice is remembered on this device for every card.
const labsClosed=()=>{try{return localStorage.getItem('dc-labs-closed')==='1'}catch{return false}};
const labWide=l=>[...l].reduce((a,ch)=>a+(ch.charCodeAt(0)>255?1:.56),0); // rough width of one line in em
export function labPanel(text){const t=String(text||'').replace(/\r\n?/g,'\n').replace(/^\n+|\s+$/g,''),L=t.split('\n'),cols=L.length>3&&L.every(l=>labWide(l)<=13.5); /* four or more short lines stand in columns (2026-12-23): one per line took a third of the card */return t.trim()?'<details class="lab-fold"'+(labsClosed()?'':' open')+'><summary class="lab-fold-sum"><span>검사 수치</span><span class="lab-fold-chev" aria-hidden="true">▾</span></summary><div class="lab-panel" role="group" aria-label="검사 수치">'+(cols?'<div class="lab-cols">'+esc(t)+'</div>':esc(t))+'</div></details>':''}
// 검사 수치 접기/펼치기: 사진 접기처럼 높이가 부드럽게 (2026-12-14 사용자). 글씨 크기는 접힌 상태 기준으로 고정 — 펼쳐서 넘치면 카드 안에서 스크롤 (2026-12-15).
if(typeof document!=='undefined')document.addEventListener('click',e=>{const sum=e.target.closest?.('.lab-fold>summary');if(!sum)return;const det=sum.parentElement,panel=det.querySelector('.lab-panel');if(!panel?.animate||!motionOK())return;e.preventDefault();
 const running=det._labAnim;if(running){det._labAnim=null;running.cancel()}const opening=!det.open||det.classList.contains('lab-closing');det.classList.remove('lab-closing');
 if(opening){det.open=true;const h=panel.scrollHeight;const a=panel.animate([{height:'0px',opacity:0,overflow:'hidden',paddingTop:'0px',paddingBottom:'0px',marginTop:'0px'},{height:h+'px',opacity:1,overflow:'hidden'}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1)'});det._labAnim=a;a.onfinish=()=>{if(det._labAnim===a)det._labAnim=null}}
 else{const h=panel.offsetHeight;det.classList.add('lab-closing');const a=panel.animate([{height:h+'px',opacity:1,overflow:'hidden'},{height:'0px',opacity:0,overflow:'hidden',paddingTop:'0px',paddingBottom:'0px',marginTop:'0px'}],{duration:200,easing:'cubic-bezier(.4,0,.6,1)',fill:'forwards'});det._labAnim=a;a.onfinish=()=>{if(det._labAnim!==a)return;det._labAnim=null;det.classList.remove('lab-closing');det.open=false;a.cancel()}}},true);
if(typeof document!=='undefined')document.addEventListener('toggle',e=>{const d=e.target;if(!d?.classList?.contains('lab-fold'))return;try{localStorage.setItem('dc-labs-closed',d.open?'0':'1')}catch{}},true); // the text size never follows the fold: fitText always measures with 검사 수치 closed (user 2026-12-15)
// one photo of a card's side, as a card of its own: its marks and covers come along
const onePhoto=(c,side,ref,i)=>({...c,[side+'Media']:[ref],annotations:(c.annotations||[]).filter(a=>(a.side||'front')===side&&(a.imageIndex||0)===i).map(a=>({...a,imageIndex:0})),...(side==='front'&&photoMasks(c).length?{masks:photoMasks(c,i).map(m=>({...m,i:0}))}:{})});
// the covers of the question photo are off once the answer is on screen (빈칸: once every blank is open)
const uncovered=(s,c)=>c.type==='cloze'?!!s.submitted||(String(c.front||'').match(/\{\{[^{}]+\}\}/g)||[]).length<=(s.opened||[]).length:!!s.submitted;
function media(ctx,c,side='front',occlude=false,zoom=false){
 const refs=c[side+'Media']||[],s=ctx.session;
 if(zoom)return refs.map((ref,i)=>{const one=media(ctx,onePhoto(c,side,ref,i),side,occlude);return one&&mediaUrl(ctx.state,ref)?'<div class="zoom-frame">'+one+'</div>':one}).join('');
 return refs.map((ref,i)=>{const url=mediaUrl(ctx.state,ref);if(!url)return '';if(side==='front'&&photoMasks(c,i).length)return '<img class="covered-photo" src="'+esc(cardPhoto(ctx.state,c,i,{open:uncovered(s,c)}))+'" alt="카드 이미지"'+(/^data:/.test(url)?' data-size="'+photoSize(url).join('x')+'"':'')+'>';const marks=(c.annotations||[]).filter(a=>(a.side||'front')===side&&(a.imageIndex||0)===i),masks=occlude&&i===(c.maskImageIndex||0)?c.masks||[]:[];
 if(!marks.length&&!masks.length)return mediaImg(ctx.state,ref);
 return '<div class="imagewrap"><img src="'+esc(url)+'" alt="카드 이미지">'+marksSvg(marks)+masks.map((m,k)=>{const x=Math.max(0,Math.min(1,Number(m.x)||0)),y=Math.max(0,Math.min(1,Number(m.y)||0)),w=Math.max(0,Math.min(1-x,Number(m.w)||0)),h=Math.max(0,Math.min(1-y,Number(m.h)||0)),target=k===c.targetMask,shown=s.submitted&&target;return '<div class="mask '+(target?'target ':'')+(shown?'show':'')+'" style="left:'+x*100+'%;top:'+y*100+'%;width:'+w*100+'%;height:'+h*100+'%;border-radius:'+(m.shape==='ellipse'?'50%':'2px')+'"></div>'}).join('')+'</div>'}).join('')
}
// a covered blank is as wide as its answer (bold), so opening it does not reflow the sentence (user 2026-12-15: '20%인데 줄이 바뀌어')
// Every covered blank has the same width (user 2026-12-15 '빈칸 길이로 정답이 유추돼'): the answer is not in the covered button at all; opening animates to the answer's width.
// (Was a canvas estimate — on iPhone Safari it came out wider than the real text, so opening '간성뇌증' pulled the box up a line, user 2026-12-15.)
const blankWide=s=>[...s].reduce((a,ch)=>a+(ch.charCodeAt(0)>255?.95:.62),0); // an answer that fits the covered box keeps that box when opened, so the line does not move (2026-12-23)
function cloze(ctx,c){const t=String(c.front||''),toks=[],typing=batchOf(ctx.state,c)&&!ctx.session.submitted;let at=0,i=0;for(const m of t.matchAll(/\{\{([^{}]+)\}\}/g)){toks.push({t:t.slice(at,m.index)});const opened=ctx.session.opened.includes(i);if(typing){toks.push({b:'<input class="cloze-input" data-card="'+esc(c.id)+'" data-blank="'+i+'" value="'+esc((ctx.session.blanks||[])[i]||'')+'" aria-label="빈칸 '+(i+1)+' 답" autocomplete="off" autocapitalize="off" spellcheck="false"\u0001>'});i++;at=m.index+m[0].length;continue}toks.push({b:'<button type="button" class="blank '+(opened?'revealed':'')+'" data-action="cloze-one" data-index="'+i+'"'+(opened?(blankWide(m[1])<=3.6?' data-fits=""':''):' data-w=""\u0001')+' aria-pressed="'+opened+'" aria-label="'+(opened?'빈칸 '+(i+1)+' 다시 가리기':'빈칸 '+(i+1)+' 정답 보기')+'">'+(opened?esc(m[1]):'<span aria-hidden="true" class="blank-dots">\u200b</span>')+'</button>'});i++;at=m.index+m[0].length}toks.push({t:t.slice(at)});
 // room for the letters glued after a covered blank ('가', '를', '이다.'), so a box as long as the line still leaves them beside it
 toks.forEach((k,j)=>{if(!k.b)return;const suf=(toks[j+1]?.t||'').match(/^\S*/)[0],em=[...suf].reduce((a,ch)=>a+(ch.charCodeAt(0)>255?1.05:.62),0);k.b=k.b.replace('\u0001',suf?' style="--suf:'+(em+.3).toFixed(2)+'em"':'')});
 // a blank stays on one line with the letters touching it ('[ ],' / '[ ]이다.') — a line must never start with the comma after a blank (user screenshot 2026-12-13)
 let out='',word='',glued=false;const flush=()=>{if(word)out+=glued?'<span class="cz-word">'+word+'</span>':word;word='';glued=false};
 for(const k of toks){if(k.b){word+=k.b;glued=true;continue}for(const p of k.t.split(/(\s+)/)){if(!p)continue;if(/^\s+$/.test(p)){flush();out+=esc(p)}else word+=esc(p)}}flush();return{html:out,count:i}}
// phone, graded MCQ with a long explanation: the explanation folds behind a full-width '전체 해설 보기' bar right under the choices
// (user 2026-12-17 '해설 보기가 선지들 밑에 있어야지, 전체 해설 보기 정도로' — it used to sit in the card head where the type tag is)
// 사진 구조 맞히기 (user 2026-12-18): the answer comes up big under the photo, the explanation is a 해설 ▾ dropdown beside it (opening over
// the photo, so nothing moves). Before the answer is shown the row is already there (invisible) — the photo keeps one size throughout.
// 학습 모드 주관식 answer box is a per-device switch (localStorage, no saved data): off = the photo gets all the room.
// 플래시카드·주관식·사진 구조 맞히기 share one 주관식 screen (user 2026-12-19 '사진 구조처럼 합쳐 — 밑에 답만, 해설은 껐다 켰다'): stored types stay as they are.
export const viewType=c=>c&&(c.type==='text'||c.type==='basic')?'image':c?.type;
// With the answer box on, the cursor waits in it on every new card (user 2026-12-19 '넘겼을 때 커서가 그대로') — computer only (a phone would pop the keyboard each card).
// 시험 모드 too: the first box of a typed question (not while flipping through with the 이전/다음 keys — the next press would be typed into it).
function keepTyping(){if(matchMedia('(hover:none)').matches)return;const exam=innerWidth>850&&!!document.querySelector('.active-study .study-batch-next'),root='.active-study>.study-stage:not(.swipe-peek-stage) ';if(!typeBox()&&!exam||exam&&(flipKey||keyHold||document.querySelector('.jump-layer')))return;const a=document.querySelector(root+'#studyAnswer')||exam&&document.querySelector(root+'.cloze-input');if(!a||a.disabled||document.activeElement===a||document.querySelector('dialog[open]')||document.activeElement?.matches?.('input:not(#studyAnswer),textarea,[contenteditable=true]'))return;a.focus({preventScroll:true});const n=a.value.length;try{a.setSelectionRange(n,n)}catch{}}
// My typed answer against the closest right answer (back + 인정 답, case-insensitive): matching letters stay, wrong/extra ones are struck (user 2026-12-19 '맞은 부분 그대로 두고 틀린 부분만').
function mineDiff(c,typed){const t=String(typed||'').slice(0,240),low=x=>x.toLowerCase();const answers=[c.back,...(c.accepted||[])].flatMap(x=>String(x??'').split(/\r?\n/)).map(x=>x.trim()).filter(Boolean).map(x=>x.slice(0,240));
 if(!answers.length)return esc(t);let best=null;
 for(const a of answers){const A=low(a),T=low(t),n=T.length,m=A.length,L=Array.from({length:n+1},()=>new Uint16Array(m+1));for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i][j]=T[i]===A[j]?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);if(!best||L[0][0]>best.score)best={score:L[0][0],L,A}}
 const {L,A}=best,T=low(t),keep=new Array(t.length).fill(false);let i=0,j=0;while(i<t.length&&j<A.length){if(T[i]===A[j]){keep[i]=true;i++;j++}else if(L[i+1][j]>=L[i][j+1])i++;else j++}
 let out='',run='',state=null;const flush=()=>{if(run)out+=state?'<span class="mm-ok">'+esc(run)+'</span>':'<s class="mm-bad">'+esc(run)+'</s>';run=''};
 for(let k=0;k<t.length;k++){const ok=keep[k]||/\s/.test(t[k])&&state!==false;if(ok!==state){flush();state=ok}run+=t[k]}flush();return out}
function typeBox(){try{return localStorage.getItem('dc-type-answer')==='1'}catch{return false}}
let splitKey='F';const SPLIT_=()=>'<div class="sx-split" role="separator" aria-orientation="vertical" aria-label="해설 칸 크기 조절" title="끌어서 크기 조절"><button type="button" class="sx-fold" aria-label="해설 접기·펼치기" title="해설 접기·펼치기 · 단축키 '+esc(splitKey)+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><kbd>'+esc(splitKey)+'</kbd></button></div>';
// The longer the answer, the smaller it is written: a few words stay big ('답은 크게'), two or three sentences read like the question (2026-12-23).
export const answerSize=t=>{const n=[...String(t||'').trim()].length;return n>120?' ans-long':n>60?' ans-mid':''};
function imageAnswer(ctx,c,s,complete,exam,side=false){
 if(exam&&!s.submitted)return '';
 const exp=[c.explanation&&explanationHtml(c.explanation)].filter(Boolean).join(''),mine=String(s.answer||'').trim()?'<span class="img-mine '+(s.rating==='known'?'ok':'bad')+'"><span class="mine-lbl">✎ 내 답</span><span class="mine-txt">'+(s.rating==='known'?esc(s.answer):mineDiff(c,s.answer))+'</span><span class="mine-mark">'+(s.rating==='known'?'✓':'✕')+'</span></span>':'';
 if(!complete)return ''; // before the answer the photo takes all the room; revealing shrinks it and the answer takes its place (user 2026-12-18)
 return '<div class="img-answer-row"><span class="img-row-side"></span><span class="img-answer-main"><span class="img-answer-label">정답</span><strong class="img-answer'+answerSize(c.back)+(c.type==='basic'?' prompt flash-a':'')+'">'+rich(c.backHtml,c.back)+'</strong>'+mine+'</span><span class="img-row-side end">'+(exp&&!side?'<details class="exp-drop"><summary>해설'+(bindings(ctx.state.settings).explain?'<button type="button" class="exp-key" data-action="bind-shortcut" data-key-action="explain" aria-label="단축키 변경: 해설" title="클릭하여 단축키 변경"><kbd>'+esc(keyLabel(bindings(ctx.state.settings).explain))+'</kbd></button>':'')+'</summary><div class="exp-drop-body explanation-text">'+exp+'</div></details>':'')+'</span></div>'}
function answerDisplay(ctx,c,shown=''){return '<div class="answer">'+(c.type==='mcq'&&(c.back||c.explanation)?'<button type="button" class="exp-bar" data-action="study-exp-toggle"><span class="exp-more">전체 해설 보기 ▾</span><span class="exp-less">전체 해설 접기 ▴</span></button>':'')+'<p class="small muted">'+(c.type==='cloze'&&!String(c.back||'').trim()?'해설':'정답')+'<button type="button" class="exp-toggle" data-action="study-exp-toggle"><span class="exp-more">해설 보기 ▾</span><span class="exp-less">해설 접기 ▴</span></button></p><div>'+(c.type==='mcq'?'<span class="answer-main">'+esc(answerText(c))+'</span>'+(c.back?'<div class="explanation-text">'+(c.backHtml?rich(c.backHtml,c.back):explanationHtml(c.back))+'</div>':''):rich(c.backHtml,c.back))+'</div>'+media(ctx,c,'back')+shown+(c.explanation?'<div class="explanation-text" style="margin-top:8px">'+explanationHtml(c.explanation)+'</div>':'')+'</div>'}
// After grading, a photo MCQ shows choices beside the explanation; the picture folds above the choices (open state kept for the session).
// Question (stem) photos: every picture in the question opens the viewer; masks of occlusion cards are never shown this way.
function stemImages(){const q=document.querySelector('.active-study .question');if(!q||q.classList.contains('study-type-occlusion'))return [];return [...q.querySelectorAll('img')].filter(img=>!img.matches('.cover-over')&&!img.closest('.choice,.answer,.jump-layer'))}
// A photo that can not be read says so in its place (it was an empty card with a torn icon, 2026-12-23).
if(typeof document!=='undefined')document.addEventListener('error',e=>{const img=e.target;if(img?.tagName!=='IMG'||!img.closest('.active-study .question')||img.classList.contains('broken'))return;img.classList.add('broken');const n=document.createElement('span');n.className='img-broken';n.textContent='사진을 불러오지 못했어요';img.after(n)},true);
function openStemViewer(start){const imgs=stemImages();openImageViewer(imgs.map((img,i)=>({src:img.currentSrc||img.src,label:'문제 사진'+(imgs.length>1?' '+(i+1):'')})),start)}
if(typeof document!=='undefined')document.addEventListener('click',e=>{const img=e.target.closest?.('.active-study .question img');if(img?.closest('.answer-photo')){e.preventDefault();openImageViewer([{src:img.currentSrc||img.src,label:'사진'}]);return}if(!img||img.closest('.choice,.answer,.jump-layer,.zoom-frame'))return;const i=stemImages().indexOf(img);if(i<0)return;e.preventDefault();openStemViewer(i)});
// 사진 구조 맞히기: zoom right in the card, no click needed (user 2026-12-18 '굳이 클릭하지 않아도 카드 안에서 바로 확대'):
// trackpad pinch / ctrl+wheel zooms at the cursor, two-finger scroll or drag pans, double-click (or zooming back out) resets; phones pinch with two fingers
// and pan with one while zoomed. The frame clips the photo, so the card layout never changes. State lives on the element only
// (a new card or the answer reveal draws a fresh photo at 1×).
const ZOOM_MAX=6;
function zoomTarget(f){return f?.firstElementChild}
// Where the photo itself sits in the frame at 1× (a tall photo is letterboxed in a wide frame): panning stops at the photo's own edges,
// so a zoomed tall photo stays caught at the frame side instead of sliding away into the empty band (user 2026-12-18 '옆에 걸리게').
function zoomBounds(f){const img=f.querySelector('img'),z=f._z||{k:1,x:0,y:0};if(!img)return{x:0,y:0,w:f.clientWidth,h:f.clientHeight};
 if(f._b&&z.k>1)return f._b;const r=img.getBoundingClientRect(),fr=f.getBoundingClientRect(),bw=r.width/z.k,bh=r.height/z.k,left=(r.left-fr.left-z.x)/z.k,top=(r.top-fr.top-z.y)/z.k,nr=img.naturalWidth/img.naturalHeight;
 let b={x:left,y:top,w:bw,h:bh};if(nr>0&&bw>0&&bh>0&&getComputedStyle(img).objectFit==='contain'){if(bw/bh>nr){const cw=bh*nr;b={x:left+(bw-cw)/2,y:top,w:cw,h:bh}}else{const ch=bw/nr;b={x:left,y:top+(bh-ch)/2,w:bw,h:ch}}}
 return f._b=b}
const zoomLim=(v,k,c,s,W)=>{const a=k*c,b=k*(c+s);return b-a>=W?Math.min(-a,Math.max(W-b,v)):Math.min(W-b,Math.max(-a,v))};
function zoomSet(f,k,x,y,smooth=false){const t=zoomTarget(f);if(!t)return;const w=f.clientWidth,h=f.clientHeight;k=Math.min(ZOOM_MAX,Math.max(1,k));if(k<=1.001){k=1;x=0;y=0}else{const b=zoomBounds(f);x=zoomLim(x,k,b.x,b.w,w);y=zoomLim(y,k,b.y,b.h,h)}
 if(k===1)f._b=null;f._z={k,x,y};t.style.transformOrigin='0 0';t.style.transition=smooth?'transform .22s cubic-bezier(.2,.8,.2,1)':'';t.style.transform=k===1?'':'translate('+x+'px,'+y+'px) scale('+k+')';f.classList.toggle('is-zoomed',k>1);f.dataset.zoom=k>1?(Math.round(k*10)/10)+'×':''}
function zoomAt(f,factor,cx,cy){const z=f._z||{k:1,x:0,y:0},r=f.getBoundingClientRect(),px=cx-r.left,py=cy-r.top,k=Math.min(ZOOM_MAX,Math.max(1,z.k*factor)),s=k/z.k;zoomSet(f,k,px-(px-z.x)*s,py-(py-z.y)*s)}
if(typeof document!=='undefined'){
 // pinch (ctrl+wheel) zooms; a plain two-finger scroll pans the zoomed photo (user 2026-12-18 '두 손가락 올리내리면 확대돼서 불편, 잡고 동서남북으로')
 document.addEventListener('wheel',e=>{const f=e.target.closest?.('.active-study .zoom-frame');if(!f)return;const m=e.deltaMode===1?16:e.deltaMode===2?f.clientHeight:1;
  if(e.ctrlKey){e.preventDefault();zoomAt(f,Math.exp(-e.deltaY*m*.01),e.clientX,e.clientY);return}
  const z=f._z;if(!z||z.k<=1)return;e.preventDefault();let dx=e.deltaX*m,dy=e.deltaY*m;if(e.shiftKey&&!dx){dx=dy;dy=0}zoomSet(f,z.k,z.x-dx,z.y-dy)},{passive:false});
 document.addEventListener('dblclick',e=>{const f=e.target.closest?.('.active-study .zoom-frame');if(!f)return;e.preventDefault();if(f._z?.k>1)zoomSet(f,1,0,0,true);else zoomAt(f,2.5,e.clientX,e.clientY)});
 const pts=new Map();let drag=null,pinch=null;
 document.addEventListener('pointerdown',e=>{const f=e.target.closest?.('.active-study .zoom-frame');if(!f||e.button>0)return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY,f});
  const mine=[...pts.values()].filter(p=>p.f===f);
  if(mine.length===2){const [a,b]=mine;pinch={f,d:Math.hypot(a.x-b.x,a.y-b.y)||1,mx:(a.x+b.x)/2,my:(a.y+b.y)/2};drag=null;f.classList.add('is-grabbing')}
  else if(f._z?.k>1){drag={f,id:e.pointerId,x:e.clientX,y:e.clientY,z:{...f._z},moved:false};e.preventDefault();f.classList.add('is-grabbing')}},true);
 document.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){const f=e.target.closest?.('.active-study .zoom-frame');if(f){const b=zoomBounds(f),z=f._z||{k:1,x:0,y:0},r=f.getBoundingClientRect(),lx=(e.clientX-r.left-z.x)/z.k,ly=(e.clientY-r.top-z.y)/z.k,on=lx>=b.x&&lx<=b.x+b.w&&ly>=b.y&&ly<=b.y+b.h;f.classList.toggle('on-photo',on)}}
  const p=pts.get(e.pointerId);if(!p)return;p.x=e.clientX;p.y=e.clientY;
  if(pinch&&p.f===pinch.f){const mine=[...pts.values()].filter(q=>q.f===pinch.f);if(mine.length<2)return;const [a,b]=mine,d=Math.hypot(a.x-b.x,a.y-b.y)||1,mx=(a.x+b.x)/2,my=(a.y+b.y)/2;zoomAt(pinch.f,d/pinch.d,mx,my);const z=pinch.f._z;zoomSet(pinch.f,z.k,z.x+(mx-pinch.mx),z.y+(my-pinch.my));pinch.d=d;pinch.mx=mx;pinch.my=my;e.preventDefault();return}
  if(drag&&drag.id===e.pointerId){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>3)drag.moved=true;zoomSet(drag.f,drag.z.k,drag.z.x+dx,drag.z.y+dy);e.preventDefault()}},{passive:false,capture:true});
 const up=e=>{const p=pts.get(e.pointerId);if(!p)return;pts.delete(e.pointerId);if(pinch&&p.f===pinch.f&&[...pts.values()].filter(q=>q.f===pinch.f).length<2){pinch.f.classList.remove('is-grabbing');pinch=null}
  if(drag&&drag.id===e.pointerId){drag.f.classList.remove('is-grabbing');if(drag.moved){const f=drag.f;f._noClick=true;setTimeout(()=>{f._noClick=false},0)}drag=null}};
 document.addEventListener('pointerup',up,true);document.addEventListener('pointercancel',up,true);
 document.addEventListener('click',e=>{const f=e.target.closest?.('.active-study .zoom-frame');if(f?._noClick){e.stopPropagation();e.preventDefault()}},true);
 // an open 해설 dropdown closes on a tap anywhere outside it (user 2026-12-18 '해설 바깥 아무데나 누르면 해설 꺼지게')
 document.addEventListener('pointerdown',e=>{for(const d of document.querySelectorAll('.active-study details.exp-drop[open]'))if(!d.contains(e.target))setExpDrop(d,false)},true);
 document.addEventListener('click',e=>{const su=e.target.closest?.('.active-study details.exp-drop>summary');if(!su)return;e.preventDefault();if(e.target.closest('.exp-key'))return; /* the key chip changes the shortcut, it doesn't open 해설 (user 2026-12-19) */const d=su.parentElement;setExpDrop(d,!(d.open&&!d.dataset.closing))},true);
}
// Full-screen photo viewer: ←/→ or buttons to move, click the photo to see it at full size, Esc / background to close.
function openImageViewer(items,start=0){if(!items.length)return;document.querySelector('.image-viewer')?.remove();let i=start;const prevFocus=document.activeElement;
 const v=document.createElement('div');v.className='image-viewer';v.setAttribute('role','dialog');v.setAttribute('aria-modal','true');v.setAttribute('aria-label','사진 크게 보기');
 v.innerHTML='<div class="iv-stage"><img alt=""></div><div class="iv-bar"><button type="button" class="iv-prev" aria-label="이전 사진"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 6 8.5 12l6 6"/></svg></button><span class="iv-caption"></span><button type="button" class="iv-next" aria-label="다음 사진"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 6l6 6-6 6"/></svg></button></div><button type="button" class="iv-close" aria-label="닫기"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7l10 10M17 7 7 17"/></svg></button>';
 const img=v.querySelector('img'),cap=v.querySelector('.iv-caption'),stage=v.querySelector('.iv-stage');img.draggable=false;
 // Zoom with the mouse wheel / trackpad pinch (around the pointer), drag to move, double-click to reset; clicking the dark space around the photo closes.
 let s=1,tx=0,ty=0,w0=0,h0=0,label='';const MAX=8;
 const layout=()=>{const W=stage.clientWidth,H=stage.clientHeight,nw=img.naturalWidth||W,nh=img.naturalHeight||H,k=Math.min(W/nw,H/nh,nw<W*.5&&nh<H*.5?3:Infinity);w0=Math.max(1,nw*k);h0=Math.max(1,nh*k);img.style.width=w0+'px';img.style.height=h0+'px';apply()};
 const clamp=()=>{const W=stage.clientWidth,H=stage.clientHeight,mx=Math.max(0,(w0*s-W)/2),my=Math.max(0,(h0*s-H)/2);tx=Math.max(-mx,Math.min(mx,tx));ty=Math.max(-my,Math.min(my,ty))};
 const apply=()=>{if(s<=1.001){s=1;tx=0;ty=0}clamp();img.style.transform='translate(-50%,-50%) translate('+tx+'px,'+ty+'px) scale('+s+')';v.classList.toggle('zoomed',s>1);cap.textContent=label+(s>1?'  · '+Math.round(s*100)+'%':'')};
 const zoomAt=(ns,cx,cy)=>{ns=Math.max(1,Math.min(MAX,ns));const r=stage.getBoundingClientRect(),px=cx-r.left-r.width/2,py=cy-r.top-r.height/2,qx=(px-tx)/s,qy=(py-ty)/s;s=ns;tx=px-qx*s;ty=py-qy*s;apply()};
 const show=()=>{const x=items[i];s=1;tx=ty=0;label=x.label+(items.length>1?'  ('+(i+1)+'/'+items.length+')':'');img.alt=x.label;img.onload=layout;img.src=x.src||'';if(img.complete)layout();else apply();v.querySelector('.iv-prev').disabled=items.length<2;v.querySelector('.iv-next').disabled=items.length<2};
 const go=n=>{i=(i+n+items.length)%items.length;show()};
 const close=()=>{window.removeEventListener('keydown',key,true);window.removeEventListener('resize',layout);prevFocus?.focus?.({preventScroll:true});if(v.dataset.closing)return;v.dataset.closing='1';v.style.pointerEvents='none';const done=()=>v.remove();if(!motionOK()||!v.animate)return done();stage.animate?.([{transform:'none'},{transform:'scale(.96)'}],{duration:180,easing:'ease-in'});const an=v.animate([{opacity:1},{opacity:0}],{duration:180,easing:'ease-in'});an.onfinish=an.oncancel=done};
 const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close()}else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopImmediatePropagation();go(e.key==='ArrowLeft'?-1:1)}else if(e.key==='+'||e.key==='='||e.key==='-'){e.preventDefault();e.stopImmediatePropagation();const r=stage.getBoundingClientRect();zoomAt(s*(e.key==='-'?1/1.4:1.4),r.left+r.width/2,r.top+r.height/2)}else if(e.key==='0'){e.stopImmediatePropagation();s=1;apply()}else if(e.key==='Tab'){e.preventDefault();e.stopImmediatePropagation();const bs=[...v.querySelectorAll('button:not(:disabled)')],n=bs.indexOf(document.activeElement);bs[(n+(e.shiftKey?-1:1)+bs.length)%bs.length].focus()} /* Tab stays on the viewer's buttons */else if(!e.metaKey&&!e.ctrlKey)e.stopImmediatePropagation()};
 stage.addEventListener('wheel',e=>{e.preventDefault();const d=e.deltaMode===1?e.deltaY*16:e.deltaY;zoomAt(s*Math.exp(-d*(e.ctrlKey?.012:.0022)),e.clientX,e.clientY)},{passive:false});
 const pts=new Map();let moved=false,pinch=null,drag=null;
 stage.addEventListener('pointerdown',e=>{if(e.button>0)return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});moved=false;if(pts.size===2){const [a,b]=[...pts.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y)||1,s};drag=null}else if(e.target===img){drag={x:e.clientX,y:e.clientY,tx,ty};stage.setPointerCapture?.(e.pointerId)}});
 stage.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch&&pts.size===2){const [a,b]=[...pts.values()];zoomAt(pinch.s*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d,(a.x+b.x)/2,(a.y+b.y)/2);moved=true;return}if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)moved=true;if(s>1){tx=drag.tx+dx;ty=drag.ty+dy;apply()}}});
 const up=e=>{const d0=drag;pts.delete(e.pointerId);if(pts.size<2)pinch=null;if(!pts.size)drag=null;
  // not zoomed: a sideways swipe goes to the previous/next photo
  if(d0&&s<=1&&items.length>1&&e.type==='pointerup'){const dx=e.clientX-d0.x,dy=e.clientY-d0.y;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.4){moved=true;go(dx<0?1:-1)}}};stage.addEventListener('pointerup',up);stage.addEventListener('pointercancel',up);
 // click the photo: glide in (at the pointer) / glide back out
 const smooth=()=>{img.classList.add('iv-smooth');clearTimeout(img._smooth);img._smooth=setTimeout(()=>img.classList.remove('iv-smooth'),320)};
 img.addEventListener('dblclick',e=>e.preventDefault());
 // The click's target can't be trusted here: pressing on the photo captures the pointer to the stage, so the click lands on the stage
 // (that closed the viewer on a computer after zooming) — decide by where the pointer actually is.
 const onImg=e=>{const r=img.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom};
 v.addEventListener('click',e=>{e.stopPropagation();if(e.target.closest('.iv-close'))return close();if(e.target.closest('.iv-prev'))return go(-1);if(e.target.closest('.iv-next'))return go(1);const hit=e.target===img||(e.target===stage||e.target===v)&&onImg(e);if(hit&&!moved){smooth();if(s>1){s=1;apply()}else zoomAt(2.5,e.clientX,e.clientY);return}if(hit||moved){moved=false;return}if(e.target===stage||e.target===v||e.target.closest('.iv-bar')&&!e.target.closest('button,.iv-caption'))close()});
 window.addEventListener('keydown',key,true);window.addEventListener('resize',layout);document.body.append(v);show();v.querySelector('.iv-close').focus({preventScroll:true});
 if(motionOK())stage.animate?.([{opacity:0,transform:'scale(.94)'},{opacity:1,transform:'none'}],{duration:240,easing:'cubic-bezier(.2,.8,.2,1)'})}
export async function copyText(t){try{await navigator.clipboard.writeText(t);return true}catch{const ta=document.createElement('textarea');ta.value=t;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;top:0;left:0;opacity:0';document.body.append(ta);ta.select();let ok=false;try{ok=document.execCommand('copy')}catch{}ta.remove();return ok}}
const QUICK_TYPES=['basic','mcq','cloze','text','image'];
const photoFoldHtml=(s,photo,n)=>'<details class="photo-fold"'+(s.photoOpen?' open':'')+'><summary data-action="study-photo-fold"><span class="photo-fold-label">사진'+(n>1?' '+n+'장':'')+'</span><span class="photo-fold-hint"></span></summary><div class="photo-fold-body"><div class="stem-photo">'+photo+'<button type="button" class="stem-zoom" data-action="study-zoom-stem" aria-label="문제 사진 크게 보기" title="문제 사진 크게 보기">'+icon('search')+'</button></div></div></details>';
// the number of choices was changed after this card was answered: find the picked choices again by their words
function fitChoices(c,at){if(c?.type!=='mcq'||!at?.choices?.length||!at.selectedIndices?.length)return;const o=c.options||[];if(at.choices.length===o.length&&at.choices.every(x=>o[x.index]===x.label))return;
 at.selectedIndices=at.selectedIndices.map(i=>o.indexOf(at.choices.find(x=>x.index===i)?.label));at.selected=at.selectedIndices[0]??-1;at.choices=choiceOrder(c,false)}
// The exam questions of a session not graded yet. A question passed over because it was already checked before is not part of it.
function examCards(ctx,s,live=true){const byId=new Map(ctx.state.cards.map(c=>[c.id,c])),out=[];
 s.ids.forEach((cid,i)=>{const c=studyCard(ctx.state,byId.get(cid));if(!batchOf(ctx.state,c))return;const at=live&&i===s.i?s:s.attempts[cid];if(at?.submitted)return;const given=examGiven(c,at);if(!given&&!s.visited.has(cid)&&['known','missed'].includes(ctx.state.ratings[cid]))return;out.push({cid,c,i,at,given})});return out}
// How an exam works is said once, on its first question.
const examHint=(s,cls='')=>s.ids.slice(0,s.i).some(id=>s.visited.has(id))?'':'<p class="small muted mcq-batch-hint'+cls+'">시험 모드 · 끝까지 푼 뒤 한꺼번에 채점해요</p>';
// On the last card of an ungraded exam (the next step grades it): the places still empty; otherwise null.
function examEnd(ctx,s){if(!s||s.complete||s.batchGraded||nextIndex(ctx,s)<s.ids.length)return null;const list=examCards(ctx,s);return list.length?list.filter(x=>!x.given).map(x=>x.i):null}
let arrived=null; // a run of quick presses on 다음 문제 must not run on into 채점하기: the presses have to pause for a moment on the last card
const justArrived=s=>arrived?.s===s&&arrived.i===s.i&&performance.now()-arrived.t<450;
// Leaving a session whose place is not saved (폴더 전체·즐겨찾기) with answers not graded yet: ask. false = stay.
export async function leaveExam(ctx){const s=ctx.session;if(!s||s.deckId||s.complete||s.batchGraded)return true;const n=examCards(ctx,s).filter(x=>x.given).length;if(!n)return true;cancelAuto();
 const pick=await ctx.ask('푼 문제를 채점할까요?','<p>답한 '+n+'문제가 아직 채점되지 않았어요. 그냥 나가면 답이 사라져요.</p>',{ok:'채점하고 나가기',discard:'그냥 나가기',cancel:'계속 풀기'});
 if(!pick||ctx.session!==s)return false;if(pick!==true)return true;
 capture(s);await gradeBatch(ctx,s);if(ctx.session!==s)return false;ctx.toast(n+'문제를 채점했어요 · 정답 '+(s.batchReview||[]).filter(x=>s.results[x]==='known').length+'개');return true}
async function gradeBatch(ctx,s){const graded=[],review=[];
 for(const {cid,c,at,given} of examCards(ctx,s,false)){fitChoices(c,at);review.push(cid);if(!given)continue;
  const r=examRight(c,at)?'known':'missed';s.results[cid]=r;award(ctx,s,cid,r==='known'?2:1);Object.assign(at,{submitted:true,rating:r,ratingTrigger:'correct'});if(c.type==='cloze')at.opened=clozeKeys(c).map((_,k)=>k);graded.push([cid,r,at.attemptId||id()])}
 s.batchGraded=true;if(!review.length)return;s.batchReview=review;s.batchSeen=false;
 if(graded.length)await ctx.mutate(state=>{for(const [cid,r,att] of graded){if(!state.cards.some(x=>x.id===cid))continue;state.ratings[cid]=r;state.events.push({id:cid,rating:r,time:Date.now(),attemptId:att})}},{render:false})}
// 정오표: 오답·미응답 only (the two score boxes) — kept outside the session, which is saved
const batchOnly=new WeakMap();
function batchReviewView(ctx){const s=ctx.session,st=ctx.state,items=s.batchReview.map((cid,n)=>{const c=studyCard(st,st.cards.find(x=>x.id===cid));if(!c)return null;const at=s.attempts[cid]||{},mcq=c.type==='mcq',order=mcq?(at.choices?.length?at.choices:choiceOrder(c,false)).map(o=>o.index):[],sel=Array.isArray(at.selectedIndices)?at.selectedIndices:[],right=mcq?answerIndices(c):[],r=s.results[cid];const given=examGiven(c,at);return{c,n,no:s.ids.indexOf(cid)+1,mcq,at,order,sel,right,r,given,fixed:!mcq&&given&&r==='known'&&!examRight(c,at)}}).filter(Boolean);
 const ok=items.filter(x=>x.r==='known').length,answered=items.filter(x=>x.given).length,pct=items.length?Math.round(ok/items.length*100):0;
 const num=(x,list)=>list.length?list.map(i=>x.order.indexOf(i)+1).sort((a,b)=>a-b).join(', '):'—';
 const short=(t,n=38)=>{const v=String(t||'').replace(/\s+/g,' ').trim();return v.length>n?v.slice(0,n)+'…':v};
 const typed=x=>x.c.type==='cloze'?(x.at.blanks||[]).map(v=>String(v||'').trim()||'—').join(' / '):String(x.at.answer||'').trim();
 const rightText=c=>c.type==='mcq'?'':c.type==='cloze'?clozeKeys(c).join(' / '):[c.back,...(c.accepted||[])].map(v=>String(v||'').trim()).filter(Boolean).join(' / ');
 const stemText=c=>c.type==='cloze'?String(c.front||'').replace(/\{\{[^{}]+\}\}/g,'(    )'):String(c.front||'');
 const mark=x=>(x.r==='known'?'is-right':x.given?'is-wrong':'is-blank')+(x.fixed?' was-wrong':'');
 const table='<table class="batch-table"><thead><tr><th>#</th><th class="bt-q">문제</th><th>내 답</th><th>정답</th><th>결과</th></tr></thead><tbody>'+items.map(x=>'<tr class="'+mark(x)+'" data-action="study-batch-goto" data-index="'+x.n+'"><td class="bt-no">'+x.no+'</td><td class="bt-q">'+esc(short(stemText(x.c))||'(사진 문제)')+'</td><td class="bt-mine">'+(x.mcq?num(x,x.sel):esc(short(typed(x),18)||'—'))+'</td><td class="bt-right">'+(x.mcq?num(x,x.right):esc(short(rightText(x.c),18)))+'</td><td class="bt-res"><span class="bt-mark">'+(x.r==='known'?'O':x.given?'X':'미응답')+'</span></td></tr>').join('')+'</tbody></table>';
 const item=x=>{const c=x.c,exp=(x.mcq||c.type==='cloze'?[c.back,c.explanation]:[c.explanation]).map(v=>String(v||'').trim()).filter((v,i,a)=>v&&a.indexOf(v)===i).join('\n\n');
  const choices=x.mcq?'<ol class="bi-choices">'+x.order.map((oi,k)=>{const isR=x.right.includes(oi),isS=x.sel.includes(oi),ph=(c.optionMedia?.[oi]||[]).map(ref=>'<img src="'+esc(mediaUrl(st,ref)||'')+'" alt="선지 '+(k+1)+' 사진" loading="lazy">').join(''),label=ph&&choiceMarkerOnly(c.options[oi])?'':esc(c.options[oi]||'');return '<li class="'+(isR?'right':'')+(isS&&!isR?' wrong':'')+(isS?' picked':'')+'"><span class="bi-no">'+(k+1)+'</span><span class="bi-text">'+label+(ph?'<span class="bi-photos">'+ph+'</span>':'')+(String(c.optionNotes?.[oi]||'').trim()?'<small class="choice-note">'+esc(String(c.optionNotes[oi]).trim())+'</small>':'')+'</span>'+(isS?'<span class="bi-tag">내 답</span>':'')+'</li>'}).join('')+'</ol>'
   :'<div class="bi-typed '+(x.r==='known'?'right':x.given?'wrong':'')+'"><div class="bi-mine"><span>내 답</span> '+(c.type==='cloze'?examMine(c,x.at,x.fixed):x.given?esc(typed(x)):NO_ANSWER)+'</div>'+(x.given&&(x.r==='missed'||x.fixed)?'<button type="button" class="bi-fix" data-action="study-batch-fix" data-index="'+x.n+'" title="'+(x.fixed?'다시 오답으로':'이 답을 정답으로 바꿔요')+'">'+(x.fixed?'되돌리기':'맞은 걸로')+'</button>':'')+'</div>';
  const answer=x.mcq?esc(x.right.map(i=>(x.order.indexOf(i)+1)+'번'+(choiceMarkerOnly(c.options[i])?'':' '+c.options[i])).join(', ')):esc(rightText(c));
  return '<section class="batch-item panel '+mark(x)+'" id="batch-item-'+x.n+'"><div class="bi-q"><div class="bi-head"><b>'+x.no+'</b><span class="bi-result">'+(x.r==='known'?'정답':x.given?'오답':'미응답')+'</span>'+(x.r!=='known'&&s.late?.includes(c.id)?'<small class="bi-late">시간 초과</small>':'')+(String(c.note||'').trim()?'<small>'+esc(c.note)+'</small>':'')+'</div><div class="bi-prompt">'+(hasTable(stemText(c))?explanationHtml(stemText(c)):esc(stemText(c)))+'</div>'+((c.frontMedia||[]).length?'<div class="bi-photos stem">'+(c.frontMedia||[]).map((ref,i)=>photoMasks(c,i).length?cardThumb(st,c,i,'',{open:true,alt:'문제 사진'}):mediaUrl(st,ref)?'<img src="'+esc(mediaUrl(st,ref))+'" alt="문제 사진" loading="lazy">':'').join('')+'</div>':'')+(String(c.labs||'').trim()?'<div class="lab-panel">'+esc(c.labs)+'</div>':'')+choices+'</div><div class="bi-a"><p class="bi-answer"><span>정답</span> '+answer+'</p>'+(exp?'<div class="bi-exp">'+explanationHtml(exp)+'</div>':'<p class="small muted">해설이 없어요.</p>')+'</div></section>'};
 const only=batchOnly.get(s)||'',tile=(kind,n,cls,label)=>'<button type="button" class="batch-pick" data-action="study-batch-only" data-only="'+kind+'" aria-pressed="'+(only===kind)+'"'+(n||only===kind?'':' disabled')+' title="'+label+'만 보기 · 다시 누르면 전체"><strong'+cls+'>'+n+'</strong><span>'+label+'</span></button>';
 return '<div class="study stack batch-review'+(only?' only-'+only:'')+'"><div class="row between batch-head sticky-tools"><div><h1>시험 결과</h1><p class="muted">'+esc(deckFor(ctx)?.name||'학습')+' · '+items.length+'문제</p></div><div class="row batch-actions">'+(answered-ok?'<button class="with-icon" data-action="study-copy-missed" title="오답의 문제·정답·해설을 복사">'+icon('copy')+'오답 '+(answered-ok)+'장 복사</button>':'')+'<button class="primary" data-action="study-batch-done">마치기 →</button>'+gameToggle(ctx)+'</div></div>'
  +'<div class="batch-score"><div><strong class="blue">'+ok+'</strong><span>정답</span></div>'+tile('wrong',answered-ok,' class="red"','오답')+tile('blank',items.length-answered,'','미응답')+'<div><strong>'+pct+'%</strong><span>정답률</span></div></div>'
  +'<div class="panel batch-table-wrap">'+table+'</div>'+items.map(item).join('')+'<div class="row batch-foot"><button class="primary" data-action="study-batch-done">마치기 →</button></div></div>'}
// Sound/video on a card (2026-12-16 '문제 동영상이랑 음원 … 바로 재생'): the picture layout only ever sees pictures (imgView);
// sound/video get fixed-size slots (.av-slot) that mountAv fills with one live <audio>/<video> per card, so redrawing the same card
// (picking a choice, revealing) moves the element over instead of restarting it. Only the real card gets players — swipe stand-ins keep empty slots.
function imgView(ctx,c){if(!c)return c;const st=ctx.state,isAv=r=>!!avKind(st,r);if(![...(c.frontMedia||[]),...(c.backMedia||[])].some(isAv))return c;
 const v={...c},maps={};for(const side of ['front','back']){const m=new Map(),out=[];(c[side+'Media']||[]).forEach((r,i)=>{if(!isAv(r)){m.set(i,out.length);out.push(r)}});v[side+'Media']=out;maps[side]=m}
 if(Array.isArray(c.annotations))v.annotations=c.annotations.filter(a=>maps[a.side||'front'].has(a.imageIndex||0)).map(a=>({...a,imageIndex:maps[a.side||'front'].get(a.imageIndex||0)}));
 if(c.maskImageIndex!=null)v.maskImageIndex=maps.front.get(c.maskImageIndex)??0;if(photoMasks(c).length)v.masks=photoMasks(c).filter(m=>maps.front.has(m.i||0)).map(m=>({...m,i:maps.front.get(m.i||0)}));return v}
function avSlots(ctx,c,side){let first=true;return (c?.[side+'Media']||[]).map((ref,i)=>{const k=avKind(ctx.state,ref);if(!k)return '';const auto=first;first=false;return '<div class="av-slot av-'+k+'" data-av-key="'+esc(c.id+':'+side+':'+i)+'" data-av-ref="'+esc(ref)+'" data-av-kind="'+k+'" data-av-auto="'+(auto?1:0)+'" aria-label="'+(side==='front'?'문제':'정답')+' '+(k==='video'?'동영상':'음원')+'"></div>'}).join('')}
const avLive=new Map(),avPlayed=new Set();
export function mountAv(ctx){
 const slots=[...document.querySelectorAll('#main .active-study>.study-stage:not(.swipe-peek-stage) .av-slot[data-av-key]')],keep=new Set();
 for(const slot of slots){const key=slot.dataset.avKey;let el=avLive.get(key);
  if(!el){const url=avUrl(ctx.state,slot.dataset.avRef);if(!url)continue;el=document.createElement(slot.dataset.avKind==='video'?'video':'audio');el.className='av-el';el.controls=true;el.preload='auto';el.playsInline=true;el.setAttribute('playsinline','');el.src=url;avLive.set(key,el)}
  keep.add(key);slot.appendChild(el);
  if(!slot.querySelector('.av-tap')){const b=document.createElement('button');b.type='button';b.className='av-tap';b.innerHTML='<span aria-hidden="true">▶</span> 눌러서 재생';b.onclick=e=>{e.stopPropagation();slot.classList.remove('av-blocked');el.play().catch(()=>{})};slot.appendChild(b)}
  if(slot.dataset.avAuto==='1'&&!avPlayed.has(key)){avPlayed.add(key);for(const [k,o] of avLive)if(k!==key&&!o.paused)o.pause(); // the answer's sound/video takes over from the question's
   try{el.currentTime=0}catch{}const p=el.play();if(p?.catch)p.then(()=>slot.classList.remove('av-blocked'),()=>slot.classList.add('av-blocked'))} // the browser may refuse sound before a tap (iPhone): show a big play button
 }
 for(const [k,el] of avLive)if(!keep.has(k)){try{el.pause();el.removeAttribute('src');el.load()}catch{}avLive.delete(k);avPlayed.delete(k)}
}
// 컴퓨터: 공유·즐겨찾기·수정·삭제 live in the 三 bar with the switches (user 2026-12-19 '공유 삭제 편집 버튼들도 작대기 세개 안으로')
function optsActs(ctx,c,shared){const b=(a,ic,label,extra='')=>'<button type="button" class="opts-act'+(a==='study-delete'?' danger':'')+'" data-action="'+a+'" '+extra+'>'+icon(ic)+'<span>'+label+'</span></button>';
 return '<div class="opts-acts" role="group" aria-label="카드">'+b('study-share','share','공유','aria-haspopup="dialog" title="공유 · 사진 · AI용 복사 · JSON"')+(shared&&!ctx.sharedDrive?.isAdmin?'':b('study-edit','edit','수정','title="카드 빠른 수정"')+b('study-delete','trash','삭제','title="카드 삭제 (휴지통으로 이동)"'))+'</div>'}
function withActs(html,acts){return acts?html.replace(/<\/div>$/,acts+'</div>'):html}
// 옆에 게임창이 떠서 카드 칸이 좁을 때(app이 정함): 해설을 옆이 아니라 아래에 — 반쪽 창과 같은 배치
const splitNarrow=()=>typeof document!=='undefined'&&!!document.body?.classList?.contains('split-narrow');
// 학습 화면 옆 게임창 보이기/숨기기 — 게임 모드를 켠 컴퓨터 화면에서만. The only button for it (user 2026-12-26 '버튼이 왜 두개야. 하나로 통일해'): top row while studying, the same button in the corner of the finished screen and 정오표
const gameToggle=ctx=>ctx.gameSplit?.able?'<button type="button" class="study-game-toggle'+(ctx.gameSplit.shown?' on':'')+'" data-action="toggle-study-game" aria-pressed="'+!!ctx.gameSplit.shown+'" aria-label="'+(ctx.gameSplit.shown?'게임창 숨기기':'게임창 보이기')+'" title="'+(ctx.gameSplit.shown?'게임창 숨기기':'게임창 보이기')+'"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M14 5v14"/></svg><span>게임</span></button>':'';
// Finished screen. One black button: what is left to study, else the wrong cards, else home. 오답 뽑기 3개 and 초기화 / 홈 share a row each (2026-12-23).
function summaryView(ctx,s){const st=ctx.state,exam=s.batchReview?.length?s.batchReview.filter(x=>st.cards.some(y=>y.id===x)):null /* an exam counts what its 정오표 counts */,all=exam||s.ids,r=all.map(id=>s.results[id]).filter(Boolean),wrong=r.filter(v=>v==='missed').length,m=s.ids.filter(id=>s.results[id]==='missed').length,k=r.length-wrong,skipped=all.length-r.length,total=exam?all.length:r.length,pct=total?Math.round(k/total*100):0;
 const deck=deckFor(ctx),fo=!deck&&s.folderId?st.folders.find(f=>f.id===s.folderId):null,scope=deck?st.cards.filter(x=>x.deckId===deck.id):fo?folderCards(st,fo.id):null,isOpen=id=>!['known','missed'].includes(st.ratings[id]),live=new Set(st.cards.map(x=>x.id)),
  left=scope?scope.filter(x=>isOpen(x.id)).length:0,miss=scope?scope.filter(x=>st.ratings[x.id]==='missed').length:m,unseen=s.ids.some(id=>live.has(id)&&!s.results[id]&&(s.mode==='due'||isOpen(id))),done=!exam&&!unseen,after=deck?counts(st,deck.id).pct:null,pts=pointed.get(s)?.pts||0;
 // a card passed over because it was studied before is not 미학습: the four counts say where the cards stand now, the ring how this round went (2026-12-25)
 const stand=id=>s.results[id]||(isOpen(id)?'':st.ratings[id]),now=v=>all.filter(id=>stand(id)===v).length;
 const stats=exam?[['문제',all.length+'개'],['정답',k+'개','blue'],['오답',wrong+'개',wrong?'red':''],['미응답',skipped+'개']]:[['전체',all.length+'장'],['암기 완료',now('known')+'장','blue'],['오답',now('missed')+'장',now('missed')?'red':''],['미학습',all.length-now('known')-now('missed')+'장']];
 const line=(name,v)=>'<div class="row between"><span class="muted">'+name+'</span><strong>'+v+'</strong></div>',btn=(action,label,title='',cls='',extra='')=>'<button type="button" class="'+cls+'" data-action="'+action+'"'+extra+(title?' title="'+esc(title)+'"':'')+'>'+label+'</button>',row=(cls,list)=>list.length?'<div class="summary-acts '+cls+'">'+list.join('')+'</div>':'';
 const tm=deck?timerResult(ctx,deck.id):null,nextDeck=s.returnRoute==='timer'?tm?.next:null; // 타이머에서 온 학습: the list's next deck is one press away
 const main=left||s.mode==='due'&&todayDue(ctx).cards.some(x=>!s.results[x.id])?'left':nextDeck?'next':miss?'miss':'home',go=[],copy=[],end=[],deckId=deck?' data-id="'+esc(deck.id)+'"':'';
 if(s.mode==='due'){const n=todayDue(ctx).cards.filter(x=>!s.results[x.id]).length,k=Math.min(n,DUE_BATCH);if(n)go.push(btn('study-due','▶ 오늘 복습 계속 · '+k+'장','남은 오늘 복습 '+n+'장','primary study-left'))}
 if(left)go.push(deck?btn('study-deck-continue','▶ 이어서 학습 · '+left+'장','아직 학습하지 않은 카드 '+left+'장 — 첫 카드부터','primary study-left'):btn('study-folder-continue','▶ 폴더 학습 계속 · '+left+'장','폴더에서 아직 학습하지 않은 카드 '+left+'장','primary study-left'));
 if(nextDeck)go.push(btn('timer-next','<span class="tn-word">▶ 다음 덱</span><span class="tn-name ellipsis">'+esc(nextDeck.name)+'</span>','타이머에 담은 다음 덱 — '+nextDeck.name,(main==='next'?'primary ':'')+'timer-next',' data-id="'+esc(nextDeck.id)+'"'));
 if(miss){const cls=main==='miss'?'primary':'review-red';go.push(deck?btn('study-deck-missed','오답 복습 · '+miss+'장','이 덱에서 다시 보기(오답)로 표시된 카드 전체',cls):fo?btn('study-folder-missed','폴더 오답 복습 · '+miss+'장','폴더 안 모든 덱의 오답 카드',cls):btn('study-retry','이번 오답 복습 · '+miss+'장','',cls))}
 if(m)copy.push(btn('study-copy-missed',icon('copy')+'<span>오답 '+m+'장 복사</span>','이번 오답의 문제·정답·해설을 복사'));
 if(deck&&miss)copy.push(btn('missed-to-deck',icon('deckPlus')+'<span>오답으로 새 덱</span>','이 덱의 오답 '+miss+'장을 복사해 새 덱으로','',deckId),btn('missed-to-json',icon('json')+'<span>오답 JSON 복사</span>','이 덱의 오답 '+miss+'장을 JSON으로 복사','',deckId));
 end.push(deck?btn('study-reset-restart',icon('reset')+'<span>학습 기록 초기화하고 처음부터</span>','이 덱의 학습 기록을 지우고 첫 카드부터 다시'):btn('study-restart','↺ 처음부터 학습','첫 카드부터 다시 봐요 (학습 기록은 그대로)'),btn('study-exit',({timer:'타이머로 돌아가기',favorites:'즐겨찾기로 돌아가기'})[s.returnRoute]||'홈으로 돌아가기','',main==='home'?'primary':''));
 return '<div class="panel study summary-view stack">'+gameToggle(ctx)+'<div class="summary-title"><span class="summary-check'+(done?'':' plain')+'">✓</span><h1>'+(exam?'시험 끝':done?'학습 완료!':'여기까지 학습했어요')+'</h1><p class="muted">'+esc(deck?.name||(fo?fo.name+' · 폴더 전체 학습':s.folderId?'폴더 전체 학습':s.mode==='due'?'오늘 복습':'즐겨찾기 학습'))+'</p></div><div class="summary-ring" style="--correct:'+pct+'%;--wrong:'+(total?100-Math.round((total-wrong)/total*100):0)+'%"><div><strong>'+pct+'%</strong><small>'+(exam?'정답률':'이번 학습 정답률')+'</small></div></div><div class="summary-stats">'+stats.map(([name,v,cls])=>'<div><span>'+name+'</span><strong'+(cls?' class="'+cls+'"':'')+'>'+v+'</strong></div>').join('')+'</div>'+(exam?'<div class="batch-again-row"><button type="button" class="batch-again" data-action="study-batch-review" title="문제마다 내 답과 정답을 다시 봐요">정오표 다시 보기</button></div>':'')+line('이번 학습 시간',timeLabel(s.elapsedMs))+(s.late?.length?line('시간 초과',s.late.length+'문제'):'')+(tm?line('타이머 · 이 덱',tm.text):'')+(pts?line('받은 포인트','+'+pts+' P'):'')+(deck?line('전체 덱 암기율',s.before+'% → '+after+'%'):'')+row('go',go)+row('copies',copy)+row('end',end)+'</div>'}
// Several photos in one question: all of them in view at once, each with its own zoom button on its corner (2026-12-23).
function stemPhoto(ctx,c,photo){const zoom=k=>'<button type="button" class="stem-zoom" data-action="study-zoom-stem"'+(k==null?'':' data-index="'+k+'"')+' aria-label="문제 사진'+(k==null?'':' '+(k+1))+' 크게 보기" title="문제 사진 크게 보기">'+icon('search')+'</button>',refs=c.frontMedia||[],each=refs.length>1?refs.map((ref,i)=>media(ctx,onePhoto(c,'front',ref,i),'front')).filter(Boolean):[];
 return each.length>1?'<div class="stem-photo many" style="--n:'+each.length+'">'+each.map((h,k)=>'<div class="stem-one">'+h+zoom(k)+'</div>').join('')+'</div>':'<div class="stem-photo">'+photo+zoom()+'</div>'}
function studyViewBase(ctx){const s=ctx.session,c0=current(ctx),c=imgView(ctx,c0);if(!s)return '<div class="empty">학습이 끝났거나 닫혔어요. 홈에서 덱을 다시 열어 주세요.</div>';if(!c&&s.batchReview?.length&&!s.batchSeen)return batchReviewView(ctx);if(!c)return summaryView(ctx,s);
 const k=bindings(ctx.state.settings);splitKey=keyLabel(k.explain)||'F';const key=action=>'<button type="button" class="study-key key-bind'+(keyLabel(k[action]).length>3?' key-long':'')+'" data-action="bind-shortcut" data-key-action="'+action+'" aria-label="단축키 변경: '+esc(({previous:'이전 카드',next:'다음 카드',reveal:'정답 보기',missed:'다시 보기',known:'암기 완료',star:'즐겨찾기',resume:'하던 카드로 돌아가기',edit:'카드 수정',remove:'카드 삭제',explain:'해설'})[action])+'" title="클릭하여 단축키 변경"><kbd>'+esc(keyLabel(k[action]))+'</kbd></button>';
 const t=viewType(c),individual=false, /* no per-pick grading: a multi-answer question is graded the moment enough choices are picked (user 2026-12-11) */cl=t==='cloze'?cloze(ctx,c):null,complete=t==='cloze'?cl.count>0&&s.opened.length===cl.count:s.submitted;
 const need=t==='mcq'?answerIndices(c).length:0,picked=t==='mcq'?selection(s).length:0,countPill=need>1&&s.submitted?'<p class="mcq-count" title="정답 개수">정답 '+need+'개</p>' /* keeps its place once graded: the choices under it stay put (2026-12-23) */:need>1?'<p class="mcq-count'+(picked===need?' full':'')+'" aria-live="polite" aria-label="정답 '+need+'개 중 '+picked+'개 선택" title="선택한 개수 / 정답 개수"><small>선택</small>'+picked+'/'+need+'</p>':'',sharedCard=!!ctx.state.decks.find(d=>d.id===c.deckId)?.shared,photoChoices=t==='mcq'&&(c.options||[]).length>1&&(c.options||[]).every((_,i)=>(c.optionMedia?.[i]||[]).length), // every choice is a picture: show them as a grid
 photo=t==='mcq'?media(ctx,c,'front'):'',frontAv=avSlots(ctx,c0,'front'),hasVid=t==='mcq'&&!photo&&frontAv.includes('av-video'),vidSide=hasVid&&(!complete||typeof matchMedia==='function'&&matchMedia('(max-width:599px)').matches),vidAns=hasVid&&!vidSide, /* graded on a wide screen: the video tops the answer column */ /* a question video sits beside the stem and choices like a photo (2026-12-19 '빈 공간이 너무 많이 생겨') */photoMCQ=!!photo||vidSide,backPics=t==='image'&&complete?media(ctx,c,'back',false,true):'',keepPhoto=photoMCQ&&complete&&typeof matchMedia==='function'&&matchMedia('(max-width:599px),(max-width:850px) and (max-height:499px)').matches,photoFold=photoMCQ&&complete&&!keepPhoto, /* phone: after grading the photo stays beside the stem — same layout as before grading, only the answer line is added (2026-12-13 '글씨크기도 달라져') */centered=t==='basic'||t==='cloze',textOnly=centered&&!(c.frontMedia||[]).length&&!(t==='basic'&&s.submitted&&(c.backMedia||[]).length),choicePhotos=t==='mcq'&&(c.optionMedia||[]).some(x=>x?.length),fit=textOnly||t==='basic'||t==='text'||t==='image'||t==='mcq'&&(!photoMCQ||photoFold); // choice photos shrink with the text (CSS ties their height to --study-fit-font)
 const displayed=t==='basic'?c.front:t==='cloze'?String(c.front||'').replace(/\{\{[^{}]+\}\}/g,'빈칸'):c.front,short=String(displayed||'').trim().length<=55&&!String(displayed||'').includes('\n');
 let sideAnswer='',question='<div class="question panel'+(ctx.expOpenCard===c.id?' exp-open':'')+' study-type-'+t+(t==='image'&&!(c.frontMedia||[]).some(r=>mediaUrl(ctx.state,r))?' no-photo':'')+(fit?' study-fit':'')+(textOnly?' study-text-only':'')+(short?' study-short':'')+(c.silhouette&&t==='image'?' silhouette'+(complete?'':' sil-shadow'):'')+(photoMCQ&&!complete?' photo-mcq':t==='mcq'&&complete?' has-side-answer'+(photoFold?' photo-folded':keepPhoto?' photo-mcq photo-kept':''):'')+'"><div class="study-question-body"><div class="row between study-card-head"><span class="tag">'+typeNames[c.silhouette&&t==='image'?'silhouette':t]+(sharedCard?' · 공유':'')+'</span>'+(t==='image'&&cardInfo(c)?'<span class="card-note study-card-note head-note" title="'+esc(cardInfo(c))+'">'+esc(cardInfo(c))+'</span>':'')+(t==='mcq'&&(s.submitted||s.results[c.id])?'<p class="small muted mcq-edit-hint">'+(s.submitted?'선지를 다시 고르면 바로 다시 채점해요.':'답 고치는 중 · 정답 개수만큼 고르면 다시 채점해요.')+'</p>' /* in the head row, which is there before grading too: nothing below it moves (2026-12-23) */:'')+(true?'':'<div class="row study-card-actions">'+'<span class="study-share-control">'+ib('share','공유 · AI용 복사 · JSON 내보내기','study-share','aria-haspopup="dialog"')+'</span>'+'<span class="study-star-control">'+star('card',c)+'</span>'+(sharedCard&&!ctx.sharedDrive?.isAdmin?'':'<span class="study-edit-control">'+ib('edit','카드 빠른 수정','study-edit','')+'</span>'+'<span class="study-edit-control study-delete-control">'+ib('trash','카드 삭제 (휴지통으로 이동)','study-delete','')+'</span>')+'</div>')+'</div>'+(cardInfo(c)&&t!=='image'?'<p class="card-note study-card-note">'+esc(cardInfo(c))+'</p>':'')+(hasVid?'':frontAv);const backAv=complete?avSlots(ctx,c0,'back'):'';let backAvShown=!backAv;
 const exam=batchOf(ctx.state,c),ending=exam&&!s.submitted&&!!examEnd(ctx,s),enterHint='답을 쓰세요 · Enter = '+(ending?'채점하기':'다음 카드');
 // Flashcard: revealing keeps the question (smaller) and shows the answer under it.
 let sideExp=false;
 if(t==='basic'){question+=s.submitted?media(ctx,c,'front')+'<div class="study-text-stage flash-revealed"><div class="flash-q">'+stem(c.frontHtml,c.front)+'</div><div class="flash-answer"><span class="flash-answer-label">정답</span>'+media(ctx,c,'back')+(backAvShown=true,backAv)+'<div class="prompt flash-a">'+rich(c.backHtml,c.back)+'</div>'+flashExp(c)+'</div></div>':media(ctx,c,'front')+'<div class="study-text-stage"><div class="prompt">'+stem(c.frontHtml,c.front)+'</div>'+labPanel(c.labs)+'</div>';if(batchOf(ctx.state,c)){if(!s.submitted)question+='<input id="studyAnswer" aria-label="정답 입력" data-card="'+esc(c.id)+'" class="exam-answer" value="'+esc(s.answer)+'" placeholder="'+enterHint+'" autocomplete="off">'+examHint(s,' exam-hint');else if(s.ratingTrigger==='correct')question+='<p class="exam-mine '+(s.rating==='known'?'ok':'bad')+'"><span>내 답</span> '+examMine(c,s)+'</p>'}else if(typeBox()){if(!s.submitted)question+='<input id="studyAnswer" aria-label="정답 입력" data-card="'+esc(c.id)+'" class="exam-answer" value="'+esc(s.answer)+'" placeholder="답을 쓰고 Enter = 채점" autocomplete="off">';else if(String(s.answer||'').trim())question+='<p class="exam-mine '+(s.rating==='known'?'ok':'bad')+'"><span>내 답</span> '+esc(s.answer)+'</p>'}}
 else{question+=(photoFold?'':photoMCQ?'<div class="photo-mcq-layout'+(vidSide?' video-mcq':'')+(String(c.front||'').trim()||String(c.frontHtml||'').trim()?'':' no-stem')+'"><div class="photo-mcq-media">'+(vidSide?frontAv:stemPhoto(ctx,c,photo))+'</div><div class="photo-mcq-options">':(()=>{const f=media(ctx,c,'front',t==='occlusion',t==='image');return f&&backPics?'<div class="qa-photos"><div class="qa-side">'+f+'</div><div class="qa-side qa-back">'+backPics+'</div></div>':f})() /* question and answer photo side by side (one above the other on a phone), so they can be compared (2026-12-23) */)+(t==='cloze'?(batchOf(ctx.state,c)&&!s.submitted?'':'<div class="cloze-status"><span class="cloze-count" aria-live="polite">빈칸 '+s.opened.length+' / '+cl.count+'</span><span class="cloze-hint">'+(complete?'모든 빈칸을 확인했어요':'빈칸을 눌러 정답 확인')+'</span>'+'</div>')+'<div class="study-text-stage"><div class="prompt">'+cl.html+'</div>\u0002</div>':(t!=='occlusion'&&!String(c.front||'').trim()&&!String(c.frontHtml||'').trim()?'':'<div class="'+(c.type==='basic'&&complete?'flash-q sq-q':'prompt')+'">'+stem(c.frontHtml,c.front||'표시된 영역의 정답은?')+'</div>')+(t==='occlusion'?'':labPanel(c.labs))+(photoFold?photoFoldHtml(s,photo,(c.frontMedia||[]).length):''));
 if(t==='mcq')question+=(batchOf(ctx.state,c)&&!s.submitted?examHint(s):'')+countPill+(photoChoices?'<div class="choice-photo-grid">':'')+s.choices.map((o,i)=>'<button class="choice '+((s.submitted||individual&&selection(s).includes(o.index))&&answerIndices(c).includes(o.index)?'right':(s.submitted||individual)&&selection(s).includes(o.index)?'wrong':selection(s).includes(o.index)?'chosen':'')+'" data-action="study-choice" data-index="'+o.index+'" aria-pressed="'+selection(s).includes(o.index)+'"><b class="choice-no">'+(i+1)+'</b><span class="choice-text">'+((c.optionMedia?.[o.index]||[]).length&&choiceMarkerOnly(o.label)?'':esc(o.label))+((c.optionMedia?.[o.index]||[]).length?'<span class="choice-media">'+c.optionMedia[o.index].map((ref,k)=>'<span class="choice-img"><img src="'+esc(mediaUrl(ctx.state,ref)||'')+'" alt="선지 '+(i+1)+' 사진'+(k?' '+(k+1):'')+'" loading="lazy" draggable="false"><span class="choice-zoom" role="button" tabindex="-1" data-action="study-zoom" data-index="'+o.index+'" data-k="'+k+'" aria-label="선지 '+(i+1)+' 사진 크게 보기" title="크게 보기">'+icon('search')+'</span></span>').join('')+'</span>':'')+(s.submitted&&String(c.optionNotes?.[o.index]||'').trim()?'<small class="choice-note">'+esc(String(c.optionNotes[o.index]).trim())+'</small>':'')+'</span><span class="choice-copy" role="button" tabindex="-1" data-action="study-copy-choice" data-index="'+o.index+'" aria-label="선지 '+(i+1)+' 복사" title="선지 복사">'+icon('copy')+'</span></button>').join('')+(photoChoices?'</div>':'');
 if((t==='text'||t==='image')&&(exam||typeBox()&&(!s.submitted||String(s.answer||'').trim()))&&!(t==='image'&&s.submitted))question+='<input id="studyAnswer" aria-label="정답 입력" data-card="'+esc(c.id)+'"'+' value="'+esc(s.answer)+'" placeholder="'+(exam&&!s.submitted?enterHint:'답을 쓰고 Enter = 채점')+'" autocomplete="off" '+(s.submitted?'disabled':'')+'>';
 if(exam&&!s.submitted&&t!=='mcq')question+=examHint(s,' exam-hint');
 if(!exam&&(c.type==='cloze'?examGiven(c,s):['basic','text','image'].includes(c.type)&&!s.submitted&&!typeBox()&&String(s.answer||'').trim()))question+=c.type==='cloze'&&complete?'<p class="exam-mine"><span>내 답</span> '+examMine(c,s)+'</p>':keptMine(c,s);
 if(exam&&s.submitted&&t==='cloze'&&s.ratingTrigger==='correct')question+='<p class="exam-mine '+(s.rating==='known'?'ok':'bad')+'"><span>내 답</span> '+examMine(c,s)+'</p>';
 // 주관식 explanation beside the photo like 객관식 (user 2026-12-20 '사진이나 발문을 왼쪽으로 밀어내고 오른쪽에 쫙'), on wide screens; a bar between resizes both
 sideExp=t==='image'&&complete&&!!String(c.explanation||'').trim()&&!(exam&&!s.submitted)&&typeof innerWidth==='number'&&innerWidth>1099&&innerHeight>=580&&!splitNarrow();
 if(t==='image')question+=imageAnswer(ctx,c,s,complete,exam,sideExp)+(backPics&&!question.includes('class="qa-photos"')?media(ctx,c,'back'):'')+(sideExp?SPLIT_()+'<div class="sx-panel answer"><p class="small muted sx-label">해설</p><div class="explanation-text">'+explanationHtml(c.explanation)+'</div></div>':'');
 else if(complete&&t!=='occlusion'&&t!=='cloze'||t==='cloze'&&complete&&(c.back||c.explanation)||t==='occlusion'&&s.submitted&&c.back){const ba=backAvShown?'':backAv;backAvShown=true;if(t==='mcq'){sideAnswer=answerDisplay(ctx,c,photoFold&&photoMasks(c).length&&!(c.backMedia||[]).length?'<div class="answer-photo">'+photo+'</div>':'')+ba; /* a covered photo folds above the choices like any other: it is seen without its covers beside them, where a card's answer photo goes */if(vidAns)sideAnswer=sideAnswer.replace(/^(<div[^>]*>)/,'$1'+frontAv)}else if(t==='cloze'&&!exam)question=question.replace('\u0002',()=>answerDisplay(ctx,c)+ba) /* under the sentence, which stays in the middle (2026-12-23) */;else question+=answerDisplay(ctx,c)+ba}
 question=question.replace('\u0002','');
 if(!backAvShown)question+=backAv;
 if(photoMCQ&&!photoFold)question+='</div></div>';
 }

 if(sideExp)question=question.replace('<div class="question panel','<div class="question panel side-exp');
 // before the answer the question already wraps at the width it will have beside the explanation: revealing, folding (F) and unfolding never re-wrap it (user 2026-12-20 '발문 글자가 산만하게 움직여')
 else if(!complete&&!photoMCQ&&!hasVid&&!batchOf(ctx.state,c)&&(t==='mcq'||t==='image'&&String(c.explanation||'').trim()))question=question.replace('<div class="question panel','<div class="question panel sx-pre');
 question+='</div>'+(sideAnswer?SPLIT_():'')+sideAnswer+'</div>';
 const autoAdvance=autoAdvanceFor(ctx.state,s.ratingTrigger),stat=x=>cardStatus(ctx,s,x),gauge=s.deckId&&ctx.state.decks.some(d=>d.id===s.deckId)?ctx.state.cards.filter(x=>x.deckId===s.deckId).map(x=>x.id):s.ids /* the top gauge always shows the whole deck, whatever was started (오답 복습, 이어서…) — user 2026-12-12 */,known=gauge.filter(x=>stat(x)==='known').length,missed=gauge.filter(x=>stat(x)==='missed').length,posBtn='<button type="button" class="study-jump-open" data-action="study-jump-open" aria-haspopup="dialog" aria-expanded="'+!!s.jumpOpen+'" title="카드 목록 펼치기">'+icon('jump')+'<span class="study-position">'+(s.i+1)+' / '+s.ids.length+'</span></button>',
  desk=innerWidth>850 /* desktop (user 2026-12-15): ‹ › sit beside '3 / 23' up top, the card takes the freed width */,
  progress=progressBar({total:gauge.length,known,missed,fresh:gauge.length-known-missed},{compact:true})+(s.random?'':'<div class="strip-row">'+cardStrip(ctx,s)+'POSNAV</div>'); // 랜덤: no strip (its order means nothing) — the position button stays up top
 const button=(action,label,shortcut,cls='',extra='')=>'<div class="study-control"><button type="button" class="'+cls+'" data-action="'+action+'" '+extra+'><span class="study-button-label">'+label+'</span></button>'+key(shortcut)+'</div>';
 // Dock (user 2026-12-12): ‹ › sit on both sides of the card; below it only [정답 보기], then [다시 풀기][다시 보기 →][암기 완료 →] in the user's drag order (settings.dockOrder) — rating moves on at once.
 const go='<svg class="rate-go" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 6l6 6-6 6"/></svg>'; // same chevron as the › beside the card
 const arrow=(action,dir,shortcut,label,extra='')=>'<div class="study-control study-arrow'+(desk?' pos-arrow':'')+'"><button type="button" class="nav-arrow" data-action="'+action+'" aria-label="'+label+'" '+extra+'><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="'+(dir<0?'M14.5 6 8.5 12l6 6':'M9.5 6l6 6-6 6')+'"/></svg></button>'+key(shortcut)+'</div>';
 const prevA=arrow('study-prev',-1,'previous','이전 카드 · 꾹 누르면 연속 이동',!s.i?'disabled':''),nextA=arrow(s.rating?'study-next':'study-skip',1,'next',s.rating?'다음 카드 (지금 기록 그대로) · 꾹 누르면 연속 이동':'건너뛰기 (기록 없이 다음 카드) · 꾹 누르면 연속 이동'),backAt=resumeIndex(s),back=backAt<0?'':'<div class="study-control go-back"><button type="button" class="go-back-btn" data-action="study-resume" aria-label="하던 카드로 돌아가기 ('+(backAt+1)+'번)"><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="'+(backAt>s.i?'M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13':'M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11')+'"/></svg><span>하던 카드</span></button>'+key('resume')+'</div>', /* another card than the one being studied is on screen: one press back (user 2026-12-30). It stands outside ‹ ›, so they stay under the pointer */
  posNav=(s.random?'':back)+(desk?'<div class="pos-nav">'+prevA+posBtn+nextA+'</div>':posBtn)+(desk&&s.random?back:''); // on the side where the room is
 const canRetry=complete&&['mcq','basic','text','image','cloze'].includes(t),dockItem=(name,html)=>html.replace('<div class="study-control">','<div class="study-control dock-item" data-dock="'+name+'"><span class="dock-grip" aria-hidden="true" title="끌어서 순서 바꾸기"></span>'),
  rated={retry:canRetry?dockItem('retry',button(t==='cloze'?'cloze-all':'study-retry-card','<span class="rate-mark">↺</span><span class="rate-lbl">다시 풀기</span>','reveal','rate-retry','title="'+(t==='basic'?'정답을 가리고 문제부터 다시 풀기':t==='cloze'?'빈칸을 모두 다시 가리고 처음부터 다시 풀기':'선택과 채점을 지우고 이 문제를 처음부터 다시 풀기')+' · 끌어서 순서 바꾸기"')):'', /* 빈칸 카드의 '다시 가리기' is the same 다시 풀기 button in the same place (user 2026-12-12) */missed:dockItem('missed',button('study-rate','<span class="rate-mark">✕</span>다시 보기'+go,'missed','rate-missed'+(s.rating==='missed'&&s.ratingTrigger==='memorized'?' primary':''),'data-rating="missed"')),known:dockItem('known',button('study-rate','<span class="rate-mark">✓</span>암기 완료'+go,'known','rate-known'+(s.rating==='known'&&s.ratingTrigger==='memorized'?' primary':''),'data-rating="known"'))};
 const typeToggle=!complete&&!batchOf(ctx.state,c)&&(t==='text'||t==='image'||t==='basic'); // 주관식: answer box on/off (user 2026-12-19 '입력칸 껐다 켰다 — 사진을 크게')
 const middle=complete?dockOrder(ctx.state.settings).map(n=>rated[n]).join('') /* a quiz's own grading doesn't pre-select either button — only what the user pressed shows as chosen (user 2026-12-11) */:batchOf(ctx.state,c)&&!s.submitted?button('study-skip',ending?'채점하기':examGiven(c,s)||lateFor(ctx,s,c)?'다음 카드 →':'건너뛰기 →','reveal','study-reveal study-batch-next'+(ending||examGiven(c,s)?' primary':'')):(typeToggle?'<div class="study-control type-toggle-wrap"><button type="button" class="type-toggle'+(typeBox()?' on':'')+'" data-action="study-type-toggle" aria-pressed="'+typeBox()+'" title="답 입력칸 켜기/끄기 — 끄면 사진을 크게 봐요"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg><span>입력</span></button></div>':'')+button(t==='mcq'?'study-reveal':t==='cloze'?'cloze-all':'study-submit','정답 보기' /* one label for every card type (2026-12-13) */,'reveal','study-reveal');
 const feedback=complete?'<div class="study-feedback '+(s.rating==='known'?'blue':s.rating==='missed'?'red':'')+'">'+(s.rating==='known'?'정답입니다!'+(autoAdvance?' · 다음 카드로 이동':''):s.rating==='missed'?'오답입니다. 정답과 해설을 확인하세요.':timedOut.has(s.attemptId)?'시간이 다 됐어요. 학습 결과를 선택하세요.':'학습 결과를 선택하세요.')+'</div>':'';
 // 사진 구조 맞히기 on a computer (user 2026-12-18 '덱 제목·바·화살표를 카드 안으로 — 사진 공간을 키워'): the top row (back, deck name, gauge,
 // ‹ n/m ›, 三) is drawn inside the card's own head row, so the photo gets that height too.
 const pace=timerPace(ctx,s),topHtml='<div class="study-top"><div class="row between study-heading"><button data-action="study-exit" aria-label="돌아가기">←<span class="exit-word"> 돌아가기</span></button>'+studyTitle(ctx,s)+modeTag(ctx,s)+timerTag(ctx,s)+limitTag(limitNow(ctx))+(s.random?posNav:'')+(c?(k=>'<span class="study-star-control head-star'+(k?' keyed':'')+'">'+star('card',c)+k+'</span>')(key('star')):'')+gameToggle(ctx)+'<button type="button" class="study-opts-toggle" data-action="study-opts" aria-label="학습 옵션 (자동 이동·랜덤·선지 섞기·공유·수정·삭제)" aria-expanded="'+!!ctx.studyOptsOpen+'">'+icon('more')+'</button></div>'+progress.replace('POSNAV',posNav)+(!desk&&s.random&&back?'<div class="strip-row">'+back+'</div>':'')+pace+'</div>',photoTop=desk&&t==='image'&&(c.frontMedia||[]).some(r=>mediaUrl(ctx.state,r)),titleNote=photoTop&&!!cardInfo(c);
 // a computer shows one framed card for every card type (2026-12-20 '깔끔하지 않은 것들'): the top row (back, deck name, gauge, ‹ n/m ›, ☆, 三) is the card's
 // own top, the same on every card — it used to live inside the card only for photo cards and jumped by 30px between a photo card and the next one.
 // It never turns with the card (only the card's body does), so ‹ › stay under the pointer. A photo card's title sits right under the deck name (user 2026-12-19).
 const top=titleNote?topHtml.replace('</h1>','</h1><p class="study-title-note" title="'+esc(cardInfo(c))+'">'+esc(cardInfo(c))+'</p>'):topHtml;
 return '<div class="study stack active-study'+(desk?' framed':'')+(photoTop?' photo-top':'')+(titleNote?' has-title-note':'')+(ctx.studyOptsOpen?' opts-open':'')+(pace?' has-pace':'')+(back?' has-back':'')+'">'+top+withActs(inlineAutoSwitches(ctx.state,{deck:s.deckId&&deckFor(ctx)?(()=>{const ep=effectivePrefs(ctx),some=f=>s.ids.some(cid=>{const x=cardById(ctx.state,cid);return !!x&&f(x)});return {random:!!ep.random,shuffle:!!ep.shuffleChoices,mcq:some(x=>studyCard(ctx.state,x).type==='mcq'),modes:true,answerMode:ep.answerMode||'',silhouette:!!ep.silhouette,photo:some(x=>['basic','text','image'].includes(x.type)&&(x.frontMedia||[]).length)}})():(()=>{const ds=sessionMcqDecks(ctx.state,s);return {noRandom:true,sessionRandom:!!s.random,mcq:ds.length>0,shuffle:ds.length>0&&ds.every(d=>!!prefs(ctx.state,d).shuffleChoices)}})(),limit:limitOf(ctx.state,s) /* folder / 즐겨찾기 sessions get 카드 랜덤 too (user 2026-12-19 '여기 왜 카드 섞기 없지') */}),optsActs(ctx,c,sharedCard))+'<div class="study-stage">'+(desk?question:prevA+question+nextA)+'</div>'+'<div class="study-dock stack">'+feedback+'<div class="study-nav"><div class="study-middle'+(complete?' is-rated':'')+(typeToggle?' has-type-toggle':'')+'" style="--n:'+(complete?(canRetry?3:2):1)+'">'+middle+'</div></div></div></div>'
}

export function quickCardUpdate(card,values){
 const c=structuredClone(card);
 // 실루엣 is no card type any more (user 2026-12-21): saving a card made as 실루엣 makes it a plain 주관식 photo card — shadows are the deck's 실루엣으로 학습
 if(values.type==='silhouette')values={...values,type:'image'};delete c.silhouette;
 // 사진 구조 맞히기 is shown as 주관식 now (user 2026-12-19 '주관식으로 통일'): a 주관식 that keeps a question photo but has no question text (or was stored as image) stays 'image' — no stored type changes.
 if(values.type==='text'&&card.type==='basic')values={...values,type:'basic'}; // 플래시카드 is shown as 주관식 too (2026-12-19) — it keeps its own stored type
 if(values.type==='text'){const fmv=Array.isArray(values.frontMedia)?values.frontMedia:card.frontMedia||[],fv=typeof values.front==='string'?values.front:card.front||'';if(fmv.length&&(card.type==='image'||!fv.trim()))values={...values,type:'image'}}
 if(values.type&&values.type!==card.type){if(card.type==='occlusion'||!QUICK_TYPES.includes(values.type))throw Error('이 카드는 유형을 바꿀 수 없어요.');c.type=values.type} // options/answers stay stored when leaving MCQ, so switching back restores them
 for(const field of ['front','back','note','labs','explanation'])if(typeof values[field]==='string'&&values[field]!==String(card[field]||'')){c[field]=values[field];if(field==='front'||field==='back')c[field+'Html']=''}
 if(typeof values.note==='string'&&card.source){c.note=values.note;if(!c.note.trim())delete c.note;delete c.source} // the one 설명 field was filled with 설명 + 출처, so saving keeps them together in note (2026-12-13)
 if(!String(c.labs||'').trim())delete c.labs;
 for(const side of ['front','back'])if(Array.isArray(values[side+'Media'])&&JSON.stringify(values[side+'Media'])!==JSON.stringify(card[side+'Media']||[]))c[side+'Media']=[...values[side+'Media']];
 if(c.type==='mcq'){
  const options=String(values.options??(card.options||[]).join('\n')).split(/\r?\n/).map(x=>x.trim()).filter(Boolean),numbers=String(values.numbers??answerNumbers(card));
  if(options.length<2||!validAnswers({...c,options,correctNumbers:numbers}))throw Error('선지를 2개 이상 쓰고, 정답 선지의 번호를 눌러 주세요.');
  if(JSON.stringify(options)!==JSON.stringify(card.options)||JSON.stringify(answerIndices({...c,options,correctNumbers:numbers}))!==JSON.stringify(answerIndices(card))){
   c.options=options;const answers=answerIndices({...c,correctNumbers:numbers}).sort((a,b)=>a-b);delete c.correctNumbers;c.correctIndex=answers[0];if(answers.length>1)c.correctIndices=answers;else delete c.correctIndices
  }
 }
 if(c.type==='mcq'&&Array.isArray(values.optionMedia)){
  const n=(c.options||[]).length,norm=src=>Array.from({length:n},(_,i)=>(Array.isArray(src?.[i])?src[i]:[]).filter(r=>typeof r==='string'&&r)),om=norm(values.optionMedia);
  if(!om.some(l=>l.length))delete c.optionMedia;else if(JSON.stringify(om)!==JSON.stringify(norm(card.optionMedia)))c.optionMedia=om;
 }
 if(c.type==='mcq'&&Array.isArray(values.optionNotes)){const n=(c.options||[]).length,on=optionNotesFor({optionNotes:values.optionNotes},n);if(!on)delete c.optionNotes;else if(JSON.stringify(on)!==JSON.stringify(optionNotesFor(card,n)))c.optionNotes=on}
 if(['text','image'].includes(c.type)&&typeof values.accepted==='string'&&values.accepted!==(card.accepted||[]).join('\n'))c.accepted=values.accepted.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const f=String(c.front||'').trim(),b=String(c.back||'').trim(),fm=c.frontMedia||[],bm=c.backMedia||[];
 if(c.type==='basic'&&!b&&!bm.length)throw Error('정답을 입력하세요.');
 // 발문 is optional for 객관식·주관식 (user 2026-12-19 '입력 안 해도 되게')
 if(c.type==='image'&&!fm.length)throw Error('문제 사진을 넣어 주세요.');
 if(['text','image'].includes(c.type)&&!b&&!c.accepted?.length)throw Error('정답을 입력하세요.');
 if(c.type==='cloze'&&!/\{\{[^{}]+\}\}/.test(f))throw Error('빈칸을 하나 이상 입력하세요.');
 return c
}
// The light card form (study pencil and deck editing). Returns {updated, fresh} or null; fresh holds new photos by media key.
export async function quickCardForm(ctx,c,mediaState){
 const field=(key,label,value,rows=2,extra='')=>'<label for="quick-'+key+'">'+label+extra+'</label><textarea id="quick-'+key+'" rows="'+rows+'">'+esc(value||'')+'</textarea>';
 const wasMCQ=c.type==='mcq',typeLocked=!QUICK_TYPES.includes(c.type);let type=c.type;
 const explanation=wasMCQ?[...new Set([c.back,c.explanation].map(v=>String(v||'').trim()).filter(Boolean))].join('\n\n'):c.explanation;
 // Field values survive switching the card type inside the form.
 const draft={note:cardInfo(c),front:c.front||'',labs:c.labs||'',options:(c.options||[]).join('\n'),numbers:answerNumbers(c),back:wasMCQ?answerText(c):c.back||'',accepted:(c.accepted||[]).join('\n'),explanation:explanation||''};
 // Photos with drawn marks or masks are positioned on that exact image: change those in the deck editor.
 const photoLocked=c.type==='occlusion'||!!(c.masks||[]).length||!!(c.annotations||[]).length;
 const media={front:[...(c.frontMedia||[])],back:[...(c.backMedia||[])]},optMedia=(c.optionMedia||[]).map(x=>[...(x||[])]);let pasteSide='front';
 // Choice photos are keyed "opt-<n>" (n = position among the non-empty choice lines).
 // MCQ choices are edited as rows (user 2026-12-12 '선지 수정 불편, 답도 밀려'): each row carries its own text, ✓ correct, note and photos,
 // so inserting / deleting / dragging a choice never shifts the answer, note or photo onto another choice.
 const optNotes=[...(c.optionNotes||[])].map(x=>String(x??''));
 const parseNums=t=>String(t||'').split(/[^0-9]+/).filter(Boolean).map(n=>Number(n)-1);
 let rows=(c.options||[]).map((t,i)=>({text:choiceMarkerOnly(t)&&(optMedia[i]||[]).length&&/^사진 \d+$/.test(t)?'':String(t),note:optNotes[i]||'',media:optMedia[i]||[],correct:false}));
 for(const i of wasMCQ?answerIndices(c):[])if(rows[i])rows[i].correct=true;
 const rowsFromDraft=()=>{const old=kept(),lines=String(draft.options||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),nums=new Set(parseNums(draft.numbers));rows=lines.map((t,i)=>({text:t,note:old[i]?.note||'',media:old[i]?.media||[],correct:nums.has(i)}));while(rows.length<2)rows.push({text:'',note:'',media:[],correct:false})};
 if(type==='mcq')while(rows.length<2)rows.push({text:'',note:'',media:[],correct:false});
 const kept=()=>rows.filter(r=>String(r.text).trim()||r.media.length);
 const keptText=()=>kept().map((r,i)=>String(r.text).trim()||'사진 '+(i+1));
 const syncDraft=()=>{if(type!=='mcq')return;draft.options=keptText().join('\n');draft.numbers=kept().map((r,i)=>r.correct?i+1:0).filter(Boolean).join(', ')};
 const list=side=>side.startsWith('opt-')?(rows[Number(side.slice(4))]??={text:'',note:'',media:[],correct:false}).media:media[side];
 const optLines=()=>rows.map(r=>r.text);
 const sideLabel=()=>type==='mcq'?{front:'문제 사진',back:'해설 사진'}:{front:'문제 사진',back:'정답 사진'};
 const labelOf=side=>side.startsWith('opt-')?'선지 '+(Number(side.slice(4))+1)+' 사진':sideLabel()[side];
 const choiceRow=(r,i)=>'<div class="qchoice quick-opt-row quick-media-side'+(r.correct?' is-correct':'')+'" data-quick-side="opt-'+i+'" data-qc="'+i+'">'
  +'<span class="qc-grip" data-qc-grip title="끌어서 순서 바꾸기" aria-hidden="true"></span>'
  +'<button type="button" class="qc-correct" data-qc-correct aria-pressed="'+r.correct+'" title="'+(r.correct?'정답 (누르면 해제)':'정답으로 표시')+'" aria-label="선지 '+(i+1)+' 정답 표시"><span class="qc-no">'+(i+1)+'</span><svg class="qc-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg></button>'
  +'<div class="qc-main"><textarea class="qc-text" rows="1" data-qc-text placeholder="'+(r.media.length?'(사진 선지 · 글자 없어도 돼요)':'선지 '+(i+1))+'" aria-label="선지 '+(i+1)+'">'+esc(r.text)+'</textarea>'
  +'<textarea class="qc-note quick-onote" rows="1" data-qc-note placeholder="해설 (선택 · 답을 보면 선지 밑에 작게)" aria-label="선지 '+(i+1)+' 해설">'+esc(r.note)+'</textarea>'
  +'<div class="quick-media qc-media" data-quick-media="opt-'+i+'"></div></div>'
  +'<div class="qc-tools"><button type="button" class="qc-tool" data-qc-insert title="아래에 선지 추가" aria-label="선지 '+(i+1)+' 아래에 추가">+</button><button type="button" class="qc-tool qc-remove" data-qc-remove title="선지 삭제" aria-label="선지 '+(i+1)+' 삭제">×</button></div></div>';
 const choicesBlock=()=>'<div class="qchoices"><span class="quick-section-label">선지 <span class="small muted">번호 누르면 정답 ✓ · ⋮⋮ 끌어서 순서 · Enter 다음 선지</span></span><div class="qchoice-list">'+rows.map(choiceRow).join('')+'</div><div class="qchoice-add"><button type="button" class="with-icon" data-qc-add>+ 선지 추가</button><button type="button" class="quick-add-photo-choice" data-quick-add-photo-choice>+ 사진 선지</button></div></div>';
 const typePicker='<label for="quick-type">카드 유형</label><select id="quick-type" data-quick-type '+(typeLocked?'disabled':'')+'>'+(typeLocked?[c.type]:QUICK_TYPES.filter(t=>t!=='image'&&t!=='basic')).map(t=>'<option value="'+t+'" '+(t===(c.type==='image'||c.type==='basic'?'text':c.type)?'selected':'')+'>'+esc(typeNames[t])+'</option>').join('')+'</select>';
 const fields=()=>{const graded=type==='mcq',accepted=['text','image','silhouette'].includes(type),labsOK=!['cloze','occlusion'].includes(type);
  return field('note','카드 제목 (선택)',draft.note)+(type==='cloze'?'<label for="quick-front-editor">문제</label>'+clozeFieldHTML({id:'quick-front-editor',value:draft.front,src:'id="quick-front" rows="3"'}):'<div class="table-field">'+tableFieldHead(type==='image'||type==='silhouette'?'문제 (선택)':'문제','quick-front')+'<textarea id="quick-front" rows="3">'+esc(draft.front)+'</textarea></div>')+(labsOK?field('labs','검사 수치 (선택)',draft.labs,2,'<button type="button" class="quick-move-labs" data-quick-move-labs title="문제에서 드래그로 선택한 부분을 검사 수치로 옮겨요">선택한 부분 옮기기</button>'):'')+(graded?choicesBlock():field('back',type==='cloze'?'정답 보충 (선택)':'정답',draft.back,3))+(accepted?field('accepted','추가 인정 정답 (한 줄에 하나)',draft.accepted):'')+'<div class="table-field">'+tableFieldHead('해설','quick-explanation')+'<textarea id="quick-explanation" rows="3">'+esc(draft.explanation)+'</textarea></div>'};
 // in the deck editor: save what is written here and go on to the photo tools of 세부 편집 (표시·자르기) — detail says which photo
 let detail=null;const mark=side=>ctx.workshop&&!(type==='mcq'&&side==='back')?'<button type="button" class="photo-mark" data-quick-annotate="'+side+'"'+(photoLocked?'':' hidden')+'>표시·자르기</button>':'',lockedSide=c.annotations?.[0]?.side||'front';
 const photos=()=>'<div class="quick-photos"><span class="quick-section-label">사진</span>'+(photoLocked?(ctx.workshop?'<div class="quick-side-head"><span class="small muted">사진 위에 표시가 있어요</span>'+mark(lockedSide)+'</div>':'<p class="small muted">사진 위 표시나 가림막이 있는 카드는 덱 편집에서 사진을 바꿔 주세요.</p>'):['front','back'].map(side=>'<div class="quick-media-side" data-quick-side="'+side+'"><div class="quick-side-head"><span class="small muted">'+sideLabel()[side]+'</span>'+mark(side)+'</div><div class="quick-media" data-quick-media="'+side+'"></div></div>').join('')+'<p class="small muted quick-media-hint">사진을 붙여넣거나(Ctrl/⌘+V) 추가 버튼으로 넣을 수 있어요.</p>')+'</div>';
 const body='<div class="quick-card-form">'+typePicker+'<div class="quick-fields">'+fields()+'</div><div class="quick-photo-slot">'+photos()+'</div>'+(c.type==='occlusion'?'<p class="small muted">가림막 카드는 유형과 가림막이 그대로예요.</p>':'')+'</div>';
 const read=()=>{for(const el of document.querySelectorAll('#modalBody .quick-fields :is(textarea,input)[id^="quick-"]'))draft[el.id.slice(6)]=el.value;syncDraft()};
 const values=()=>{read();const v={};for(const el of document.querySelectorAll('#modalBody .quick-fields :is(textarea,input)[id^="quick-"]'))v[el.id.slice(6)]=el.value;v.type=type;
  if(['image','silhouette'].includes(type)&&!photoLocked&&!media.front.length)v.type='text'; // its photo was taken out: a plain 주관식 (it could not be saved at all)
  if(type==='mcq'){if(wasMCQ){if(v.explanation===explanation)delete v.explanation;else v.back=''}else v.back=''} // MCQ back = explanation slot; an old flashcard answer moves into the choices
  if(!photoLocked){v.frontMedia=[...media.front];v.backMedia=[...media.back]}if(type==='mcq'){v.options=draft.options;v.numbers=draft.numbers;v.optionMedia=kept().map(r=>[...r.media]);v.optionNotes=kept().map(r=>r.note||'')}return v};
 const updated=await ctx.ask('카드 빠른 수정',body,{ok:'저장',guard:true,onOpen:()=>{
  const form=$('.quick-card-form'),q=id=>form.querySelector('#quick-'+id),validate=()=>{for(const el of form.querySelectorAll('.quick-fields :is(textarea,input)'))el.setCustomValidity('');
   // each message sits on the box it is about; 발문 stays optional as long as the card has a photo (user 2026-12-19)
   try{const v=values();if(!['cloze','occlusion'].includes(type)&&!String(v.front||'').trim()&&!(photoLocked?c.frontMedia||[]:media.front).length&&!(type==='mcq'&&rows.some(r=>r.media.length)))throw Error('문제를 입력하거나 사진을 넣어 주세요.');quickCardUpdate(c,v)}
   catch(e){const m=e.message;((/선지/.test(m)?form.querySelector('[data-qc-text]'):/^정답/.test(m)?q('back'):null)||q('front')).setCustomValidity(m)}};
  form.addEventListener('invalid',e=>{const f=e.target.closest('.cz-field');if(f){e.preventDefault();needBlank(f)}},true); // the cloze source is hidden: the message goes under the editor
  const src=ref=>String(ref).startsWith('data:')?ref:mediaUrl(mediaState||ctx.state,ref);
  const paint=side=>{const box=form.querySelector('[data-quick-media="'+side+'"]');if(!box)return;box.innerHTML=list(side).map((ref,i)=>{const k=avKind(mediaState||ctx.state,ref);return '<span class="quick-thumb'+(k?' quick-av':'')+'">'+(k?avChip(k):'<img src="'+esc(src(ref)||'')+'" alt="'+labelOf(side)+' '+(i+1)+'">')+'<button type="button" class="quick-thumb-remove" data-quick-remove="'+side+'" data-index="'+i+'" aria-label="'+labelOf(side)+' '+(i+1)+' 삭제">×</button></span>'}).join('')+'<label class="quick-thumb quick-thumb-add" title="'+labelOf(side)+' 추가"><input type="file" accept="image/png,image/jpeg,image/webp,image/gif'+(side.startsWith('opt-')?'':',audio/*,video/*')+'" multiple data-quick-file="'+side+'"><span aria-hidden="true">+</span><span class="sr-only">'+labelOf(side)+' 추가</span></label>';const m=form.querySelector('[data-quick-annotate="'+side+'"]');if(m)m.hidden=!list(side).some(ref=>!avKind(mediaState||ctx.state,ref))};
  const add=async(side,files)=>{for(const f of files){try{list(side).push(await (side.startsWith('opt-')?readImage(f):readMedia(f)))}catch(e){ctx.toast(e.message)}}paint(side);syncDraft();validate()};
  const paintOptions=(focus)=>{const box=form.querySelector('.qchoice-list');if(!box)return;box.innerHTML=rows.map(choiceRow).join('');rows.forEach((_,i)=>paint('opt-'+i));growChoices(box);
   if(focus){const el=box.querySelector('[data-qc="'+focus.i+'"] [data-qc-'+(focus.field||'text')+']');if(el){el.focus({preventScroll:false});if(focus.at!=null)try{el.setSelectionRange(focus.at,focus.at)}catch{}}}};
  const rowOf=el=>Number(el.closest('[data-qc]')?.dataset.qc);
  const newRow=()=>({text:'',note:'',media:[],correct:false});
  const changed=()=>{syncDraft();validate()};
  // drag a row by its grip to reorder (the whole row moves: text, ✓, note, photos)
  form.addEventListener('pointerdown',e=>{const grip=e.target.closest('[data-qc-grip]');if(!grip||e.button!==0)return;e.preventDefault();let from=rowOf(grip);const box=form.querySelector('.qchoice-list');
   const move=ev=>{const items=[...box.querySelectorAll('[data-qc]')];let to=items.findIndex(x=>{const r=x.getBoundingClientRect();return ev.clientY<r.top+r.height/2});if(to<0)to=items.length-1;else if(to>from)to--;
    if(to!==from&&to>=0){rows.splice(to,0,rows.splice(from,1)[0]);from=to;paintOptions();box.querySelector('[data-qc="'+to+'"]')?.classList.add('qc-dragging')}};
   const up=()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);box.querySelector('.qc-dragging')?.classList.remove('qc-dragging');changed()};
   box.querySelector('[data-qc="'+from+'"]')?.classList.add('qc-dragging');addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',up)});
  form.addEventListener('keydown',e=>{const t=e.target;if(!t.matches?.('[data-qc-text]')||e.isComposing)return;const i=rowOf(t);
   if(e.key==='Enter'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();rows.splice(i+1,0,newRow());paintOptions({i:i+1});changed()}
   else if(e.key==='Backspace'&&!t.value&&!rows[i].media.length&&!rows[i].note&&rows.length>2){e.preventDefault();rows.splice(i,1);const j=Math.max(0,i-1);paintOptions({i:j,at:String(rows[j].text).length});changed()}
   else if((e.key==='ArrowDown'||e.key==='ArrowUp')&&!e.shiftKey&&leavesRow(t,e.key)){const j=i+(e.key==='ArrowDown'?1:-1);if(rows[j]){e.preventDefault();form.querySelector('[data-qc="'+j+'"] [data-qc-text]')?.focus()}}});
  // several lines pasted into one choice: split them into rows (circled ①… and "1." style markers dropped)
  form.addEventListener('paste',e=>{const t=e.target;if(!t.matches?.('[data-qc-text]'))return;const txt=e.clipboardData?.getData('text/plain')||'';if(!/\r?\n/.test(txt.trim()))return;e.preventDefault();
   const lines=txt.split(/\r?\n/).map(x=>x.replace(/^\s*(?:[\u2460-\u2473]|\(?\d{1,2}[.)]|[A-Ea-e][.)])\s*/,'').trim()).filter(Boolean),i=rowOf(t),cur=rows[i];
   const first=(t.value.slice(0,t.selectionStart)+lines[0]+t.value.slice(t.selectionEnd)).trim();cur.text=first;rows.splice(i+1,0,...lines.slice(1).map(x=>({...newRow(),text:x})));paintOptions({i:i+lines.length-1});changed()},true);
  if(!photoLocked){paint('front');paint('back')}paintOptions();
  form.addEventListener('click',e=>{
   const an=e.target.closest('[data-quick-annotate]');if(an){e.preventDefault();const side=an.dataset.quickAnnotate;detail={side,index:photoLocked?c.annotations?.[0]?.imageIndex??c.maskImageIndex??0:list(side).findIndex(ref=>!avKind(mediaState||ctx.state,ref))};$('#modalOK').click();if(form.closest('dialog')?.open)detail=null;return}
   if(e.target.closest('[data-quick-add-photo-choice]')){e.preventDefault();let n=rows.findIndex(r=>!String(r.text).trim()&&!r.media.length);if(n<0){rows.push(newRow());n=rows.length-1}paintOptions();changed();form.querySelector('[data-quick-file="opt-'+n+'"]')?.click();return}
   if(e.target.closest('[data-qc-add]')){e.preventDefault();rows.push(newRow());paintOptions({i:rows.length-1});changed();return}
   if(e.target.closest('[data-qc-insert]')){e.preventDefault();const i=rowOf(e.target);rows.splice(i+1,0,newRow());paintOptions({i:i+1});changed();return}
   if(e.target.closest('[data-qc-remove]')){e.preventDefault();const i=rowOf(e.target);rows.splice(i,1);while(rows.length<2)rows.push(newRow());paintOptions();changed();return}
   if(e.target.closest('[data-qc-correct]')){e.preventDefault();const i=rowOf(e.target);rows[i].correct=!rows[i].correct;paintOptions();changed();return}
   const rm=e.target.closest('[data-quick-remove]');if(rm){e.preventDefault();const side=rm.dataset.quickRemove;list(side).splice(Number(rm.dataset.index),1);paint(side);syncDraft();validate();return}
   if(e.target.closest('[data-quick-move-labs]')){e.preventDefault();const front=q('front'),a=front.selectionStart,b=front.selectionEnd,picked=front.value.slice(a,b).trim(),labsBox=q('labs');if(!picked){ctx.toast('문제에서 검사 수치 부분을 드래그로 선택하세요.');front.focus();return}
    {const before=front.value.slice(0,a),after=front.value.slice(b),lineCut=/(^|\n)[ \t]*$/.test(before)&&/^[ \t]*(\n|$)/.test(after),head=before.replace(/\s+$/,''),tail=after.replace(/^\s+/,'');front.value=head+(head&&tail?(lineCut?'\n':' '):'')+tail}
    labsBox.value=[labsBox.value.trim(),picked].filter(Boolean).join('\n');validate();labsBox.focus();return}
  });
  form.addEventListener('focusin',e=>{const side=e.target.closest?.('[data-quick-side]')?.dataset.quickSide;if(side)pasteSide=side;else if(['quick-back','quick-explanation'].includes(e.target.id))pasteSide='back';else if(e.target.id==='quick-front')pasteSide='front'});
  form.addEventListener('change',e=>{const side=e.target.dataset?.quickFile;if(side){add(side,[...e.target.files]);return}
   if(e.target.matches('[data-quick-type]')){read();const next=e.target.value,prev=type;type=next;
    if(next==='mcq'&&!draft.options.trim()&&draft.back.trim()){draft.options=draft.back.trim();draft.numbers='1'} // the old answer becomes choice 1
    if(prev==='mcq'&&next!=='mcq'&&!draft.back.trim()){try{draft.back=answerText({type:'mcq',options:draft.options.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),correctNumbers:draft.numbers})}catch{}}
    if(next==='mcq')rowsFromDraft();
    form.querySelector('.quick-fields').innerHTML=fields();form.querySelector('.quick-photo-slot').innerHTML=photos();if(!photoLocked){paint('front');paint('back')}paintOptions();validate();(form.querySelector('#quick-front-editor')||q('front')).focus({preventScroll:true})}});
  // Choice lines changed: relabel the per-choice photo rows (photos stay with their position).
  form.addEventListener('input',e=>{const t=e.target;if(t.matches?.('[data-qc-text]')){rows[rowOf(t)].text=t.value;syncDraft();t.closest('[data-qc]')?.querySelector('.qc-text')?.setAttribute('placeholder','선지 '+(rowOf(t)+1))}else if(t.matches?.('[data-qc-note]')){rows[rowOf(t)].note=t.value}});
  form.addEventListener('paste',e=>{if(photoLocked&&!pasteSide.startsWith('opt-'))return;const files=[...(e.clipboardData?.items||[])].filter(i=>i.kind==='file'&&i.type.startsWith('image/')).map(i=>i.getAsFile()).filter(Boolean);if(files.length){e.preventDefault();add(pasteSide,files)}});
  form.addEventListener('input',validate);validate();(form.querySelector('#quick-front-editor')||q('front')).focus({preventScroll:true})
 },readValues:()=>quickCardUpdate(c,values())});
 if(!updated)return null;
 // New photos become media keys before comparing and planning linked edits.
 const fresh={},key=async ref=>{if(!String(ref).startsWith('data:'))return ref;const k=await hash(ref);fresh[k]=ref;return k};for(const side of ['front','back']){const list=updated[side+'Media'];if(Array.isArray(list))updated[side+'Media']=await Promise.all(list.map(key))}
 if(Array.isArray(updated.optionMedia))updated.optionMedia=await Promise.all(updated.optionMedia.map(l=>Promise.all((l||[]).map(key))));
 const same=JSON.stringify(updated)===JSON.stringify(c);if(detail)return same?{detail}:{updated,fresh,detail};return same?null:{updated,fresh}
}
async function quickEdit(ctx,s,c){
 const r=await quickCardForm(ctx,c,ctx.state);if(!r)return;const {updated,fresh}=r;await settleSaves().catch(()=>{}); // answers still waiting go in before the edit; the window itself opens at once
 if(ctx.session!==s||ctx.route!=='study')return;
 const plan=linkedEditPlan(ctx.state,[{before:c,after:updated}],c.deckId,{includeShared:!!ctx.sharedDrive?.isAdmin}),targets=await ctx.chooseLinkedDecks(plan,c.deckId);if(targets===null||ctx.session!==s||ctx.route!=='study')return;
 const changed=['type','front','back','options','correctIndex','correctIndices','correctNumbers','accepted'].some(k=>JSON.stringify(c[k])!==JSON.stringify(updated[k]));
 if(changed){const attempt=s.attemptId;Object.assign(s,{submitted:false,answer:'',blanks:[],selected:-1,selectedIndices:[],opened:[],rating:'',ratingTrigger:'',attemptId:attempt,choices:updated.type==='mcq'?choiceOrder(updated,effectivePrefs(ctx).shuffleChoices):[]});capture(s)}
 await ctx.mutate(state=>{const i=state.cards.findIndex(x=>x.id===c.id);if(i<0||JSON.stringify(state.cards[i])!==JSON.stringify(c)||JSON.stringify(linkedEditPlan(state,[{before:c,after:updated}],c.deckId,{includeShared:!!ctx.sharedDrive?.isAdmin}))!==JSON.stringify(plan))throw Error('그사이 카드가 바뀌었어요. 다시 고쳐 주세요.');for(const [k,data] of Object.entries(fresh))putMedia(state,k,data);state.cards[i]={...updated,star:state.cards[i].star};const affected=applyLinkedEdits(state,plan,targets,validateCard);for(const id of affected)delete s.attempts[id];if(s.deckId){state.settings.sessions??={};state.settings.sessions[s.deckId]=copySession(s)}},{render:false,linked:linkedAnswer(plan,targets)});
 // the choices belong to the card as it is being studied (객관식으로 builds them for a 주관식 card): made from the stored card they came out empty
 if(changed&&ctx.session===s){const v=current(ctx);s.choices=v?.type==='mcq'?choiceOrder(v,effectivePrefs(ctx).shuffleChoices):[];capture(s)}
 ctx.toast('카드를 고쳤어요.')
}
// The card as plain text for an AI chat: question, labs, choices, answer, explanation; tables become Markdown tables.
// Copies right inside the tap (execCommand works where the async clipboard API is blocked).
function copyNow(t){const ta=document.createElement('textarea');ta.value=t;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;top:0;left:0;opacity:0';document.body.append(ta);ta.select();let ok=false;try{ok=document.execCommand('copy')}catch{}ta.remove();return ok}
const missedText=(st,cards)=>cards.map((c,k)=>'### '+(k+1)+'.\n'+cardForAI(st,c)).join('\n\n---\n\n');
// Flashcard explanation sits in the answer box under the answer, in small type (user 2026-12-12: 정답은 크게, 해설은 작게, 칸은 나누지 않게).
function flashExp(c){const x=String(c.explanation||'').trim();if(!x)return '';const short=x.length<=60&&!x.includes('\n')&&!x.includes('|')&&!x.includes('\t');return '<div class="flash-exp explanation-text'+(short?' is-short':'')+'">'+explanationHtml(x)+'</div>'}
export function cardForAI(st,c){const L=[],deck=st.decks.find(d=>d.id===c.deckId),has=i=>(c.optionMedia?.[i]||[]).length>0;
 L.push('['+(typeNames[c.type]||c.type)+(deck?' · '+deck.name:'')+']');if(String(c.note||'').trim())L.push('카드 제목: '+String(c.note).trim());
 if(c.type==='cloze'){const ans=[];const q=String(c.front||'').replace(/\{\{([^{}]+)\}\}/g,(m,x)=>{ans.push(x.trim());return '(  '+ans.length+'  )'});L.push('','문제:',textForAI(q),'','정답:',...ans.map((x,i)=>(i+1)+') '+x))}
 else{L.push('','문제:',textForAI(c.front)||'(사진 문제)');if(String(c.labs||'').trim())L.push('','검사 결과:',textForAI(c.labs));
  if(c.type==='mcq'){const o=c.options||[],ai=answerIndices(c);L.push('','선지:',...o.map((t,i)=>(i+1)+'. '+(has(i)&&choiceMarkerOnly(t)?'[사진]':String(t).trim()+(has(i)?' [사진]':''))+(String(c.optionNotes?.[i]||'').trim()?'\n   → '+String(c.optionNotes[i]).trim():'')));L.push('','정답: '+ai.map(i=>(i+1)+'번'+(o[i]&&!(has(i)&&choiceMarkerOnly(o[i]))?' ('+String(o[i]).trim()+')':'')).join(', '))}
  else{L.push('','정답:',textForAI(c.back)||'(사진 답)');if((c.accepted||[]).length)L.push('인정 정답: '+c.accepted.join(', '))}}
 const ex=c.type==='mcq'?[c.back,c.explanation].map(x=>String(x||'').trim()).filter((x,i,a)=>x&&a.indexOf(x)===i).join('\n\n'):String(c.explanation||'').trim();if(ex)L.push('','해설:',textForAI(ex));
 const photos=(c.frontMedia||[]).length+(c.backMedia||[]).length+(c.optionMedia||[]).reduce((n,l)=>n+(l?.length||0),0);if(photos)L.push('','(사진 '+photos+'장은 텍스트에 포함되지 않았어요)');
 return L.join('\n').replace(/\n{3,}/g,'\n\n').trim()}
function saveBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=String(name||'카드').replace(/[\\/:*?"<>|]+/g,' ').trim()+' 카드.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000)}
async function shareCard(ctx,c){if(!c)return;const shared=!!ctx.state.decks.find(d=>d.id===c.deckId)?.shared,deckName=ctx.state.decks.find(d=>d.id===c.deckId)?.name||'';let pick=null;
 const opt=(k,ic,title,sub)=>'<button type="button" class="share-option" data-share="'+k+'">'+icon(ic)+'<span><strong>'+title+'</strong><small>'+sub+'</small></span></button>';
 const body='<div class="share-options">'+opt('img-copy','image','사진으로 복사','PDF 문제지와 같은 양식(문제 | 정답·해설) 사진을 클립보드에')+opt('img-file','download','사진으로 저장','같은 양식의 PNG 사진 파일로 내려받기')+opt('ai','copy','문제·정답·해설 복사','AI 채팅에 바로 붙여넣기 좋은 글 형식 (표는 마크다운 표로)')+(shared?'<p class="small muted">공유 드라이브 카드는 JSON으로 내보낼 수 없어요.</p>':opt('json-copy','code','JSON 복사','이 카드 1장을 가져오기 형식(JSON)으로 클립보드에')+opt('json-file','download','JSON 파일로 저장','사진 포함 · 다른 덱에 다시 가져올 수 있어요'))+'</div>';
 const got=await ctx.ask('카드 공유 · 내보내기',body,{info:true,onOpen:()=>{for(const b of document.querySelectorAll('#modalBody [data-share]'))b.addEventListener('click',()=>{pick=b.dataset.share;
   // the clipboard write has to start inside the tap itself (Safari), so the picture is handed over as a promise right here
   if(pick==='img-copy'){const blob=photos.fill(ctx.state,cardRefs(c)).then(st=>cardImageBlob(st,c,{title:deckName}));let done;try{done=navigator.clipboard.write([new ClipboardItem({'image/png':blob})])}catch(e){done=Promise.reject(e)}pick={copy:done,blob}}
   document.getElementById('modal').close('ok')})},readValues:()=>pick});
 if(!got)return;const name=ctx.state.decks.find(d=>d.id===c.deckId)?.name||'카드';
 if(got?.copy){try{await got.copy;ctx.toast('카드를 사진으로 복사했어요.')}catch(e){console.warn(e);try{saveBlob(await got.blob,name);ctx.toast('사진 복사가 안 돼서 파일로 저장했어요.')}catch(err){ctx.toast('사진을 만들지 못했어요. ('+(err?.name||err?.message||'오류')+')')}}return}
 if(got==='img-file'){try{saveBlob(await cardImageBlob(await photos.fill(ctx.state,cardRefs(c)),c,{title:deckName}),name);ctx.toast('사진으로 저장했어요.')}catch(e){console.warn(e);ctx.toast(e?.missing?e.message:'사진을 만들지 못했어요. ('+(e?.name||e?.message||'오류')+')')}return}
 if(got==='ai'){ctx.toast(await copyText(cardForAI(ctx.state,c))?'문제·정답·해설을 복사했어요.':'복사하지 못했어요.')}
 else if(got==='json-copy'){ctx.toast(await copyText(JSON.stringify(exportFile([{name,cards:exportCards(await photos.fill(ctx.state,cardRefs(c)),[c.id])}]),null,2))?'JSON을 복사했어요.':'복사하지 못했어요.')}
 else if(got==='json-file'){downloadJSON(exportFile([{name,cards:exportCards(await photos.fill(ctx.state,cardRefs(c)),[c.id])}]),name+' 카드');ctx.toast('JSON 파일로 저장했어요.')}}
// Reveal / grading animation (FLIP): the question shrinks into place, choices slide to their new column, the answer and explanation ease in.
const motionOK=()=>typeof matchMedia==='function'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
// Cloze: a blank that opens (or closes) grows/shrinks to its new width instead of snapping, so the lines around it flow instead of jumping.
// 빈칸 열기/닫기 (2026-12-14 사용자 '켜질 때 다른 글자랑 겹치고 줄 바뀌면서 이상해'): every word and blank of the sentence is drawn by a light copy
// in a layer over the (transparent) real sentence; each copy goes from where it was to where it ends up — along its line when it stays on that line
// (or straight up/down when it only changes line), and when it would cut across other text to reach another line it fades out there and in at its new place.
// The blank being opened/closed is a box that grows/shrinks from its old rect to its new one, its colours easing over while the answer fades in/out.
let morph=null;const clearMorph=()=>{if(!morph)return;const m=morph;morph=null;clearTimeout(m.t);m.layer.remove();m.p.style.opacity=''};
function promptTokens(p){const out=[];let word=0;const r=document.createRange();const walk=n=>{for(const c of n.childNodes){
  if(c.nodeType===3){let i=0;for(const ch of c.data){const len=ch.length;if(/\s/.test(ch)){word++;i+=len;continue}r.setStart(c,i);r.setEnd(c,i+len);const b=r.getBoundingClientRect();if(b.width||b.height)out.push({k:'c',text:ch,node:c,word,x:b.left,y:b.top,w:b.width,h:b.height});i+=len}word++}
  else if(c.nodeType===1){if(c.matches('.blank[data-index]')){word++;const b=c.getBoundingClientRect(),cs=getComputedStyle(c);out.push({k:'b',el:c,idx:c.dataset.index,x:b.left,y:b.top,w:b.width,h:b.height,open:c.classList.contains('revealed'),bg:cs.backgroundColor,bc:cs.borderColor,split:c.getClientRects().length>1})}else walk(c)}}};
 walk(p);let line=0,prev=null;for(const t of out){if(prev&&t.y+t.h/2>prev.y+prev.h-2)line++;t.line=line;prev=t}
 if(morph&&morph.p===p&&morph.where.length===out.length)out.forEach((t,i)=>{const w=morph.where[i];if(!w)return;const b=w.g.getBoundingClientRect(),s=w.g.offsetHeight?b.height/w.g.offsetHeight:1;t.x=b.left+w.dx*s;t.y=b.top+w.dy*s;t.w*=s;t.h*=s}); // mid-motion: start from what is on screen
 return out}
function blankSnapshot(){const shots=(q=>q?shotsOf(q):[])(document.querySelector('.active-study>.study-stage>.question'));const box=el=>{const r=el.getBoundingClientRect(),cs=getComputedStyle(el);return{x:r.left,y:r.top,w:r.width,h:r.height,cw:r.width-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-parseFloat(cs.borderLeftWidth)-parseFloat(cs.borderRightWidth),lines:el.getClientRects().length===1&&r.height<parseFloat(cs.lineHeight)*1.6+parseFloat(cs.paddingTop)*2+4?1:2}};
 const p=document.querySelector('.active-study .study-type-cloze .prompt'),tokens=p?promptTokens(p):null;clearMorph();
 const snap=Object.fromEntries([...document.querySelectorAll('.active-study .blank[data-index]')].map(el=>[el.dataset.index,{...box(el),one:el.getClientRects().length===1,open:el.classList.contains('revealed'),node:wrapLike(styledClone(el),el)}]));
 if(p){const r=p.getBoundingClientRect();snap._prompt={x:r.left,y:r.top,w:r.width,h:r.height};snap._tokens=tokens}
 const ans=document.querySelector('.active-study>.study-stage>.question .answer, .active-study .study-question-body .answer');snap._answer=ans?ans.getBoundingClientRect():null;snap._shots=shots;return snap}
// a morph copy of a multi-line answer keeps the real line breaks (balanced/keep-all wrapping of the sentence) — its own box wrapped elsewhere and jumped at the end (user 2026-12-15 '간성뇌증 애니 이상해')
function wrapLike(copy,el){try{const lines=[];let cur='',top=null;const lh=parseFloat(getComputedStyle(el).lineHeight)||parseFloat(getComputedStyle(el).fontSize)||16;const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),rg=document.createRange();
 for(let t=w.nextNode();t;t=w.nextNode())for(let k=0;k<t.data.length;k++){rg.setStart(t,k);rg.setEnd(t,k+1);const r=[...rg.getClientRects()].find(x=>x.width>0);if(r&&top!==null&&r.top>top+lh/2){lines.push(cur);cur=''}if(r)top=r.top;cur+=t.data[k]}
 lines.push(cur);if(lines.length<2)return copy;copy.textContent=lines.map(l=>l.trim()).join('\n');copy.style.whiteSpace='pre'}catch{}return copy}
function blankMorph(from){const p=document.querySelector('.active-study .study-type-cloze .prompt'),old=from._tokens;if(!p?.animate||!old)return false;
 const now=promptTokens(p);if(now.length!==old.length||now.length>1500||now.some((t,i)=>t.k!==old[i].k||t.text!==old[i].text||t.split||old[i].split))return false;
 if(!now.some((t,i)=>t.k==='b'&&t.open!==old[i].open))return false;
 const host=p.closest('.question')||p.parentElement,layer=document.createElement('div');layer.className='blank-morph-layer';layer.setAttribute('aria-hidden','true');
 layer.style.cssText='position:absolute;left:0;top:0;width:0;height:0;margin:0;padding:0;border:0;z-index:2;pointer-events:none;overflow:visible';host.append(layer);
 const cb=layer.offsetParent||document.documentElement,hr=cb.getBoundingClientRect(),X=v=>v-hr.left-cb.clientLeft+cb.scrollLeft,Y=v=>v-hr.top-cb.clientTop+cb.scrollTop;
 const ease='cubic-bezier(.2,.8,.2,1)',anims=[],where=[],boxLayer=document.createElement('div'),wordLayer=document.createElement('div');layer.append(boxLayer,wordLayer);
 const at=(n,r,parent)=>{n.style.cssText+=';position:absolute;margin:0;left:'+X(r.x)+'px;top:'+Y(r.y)+'px;transform-origin:0 0;max-width:none';parent.append(n);return n};
 const sized=(n,r)=>{n.style.width=r.w+'px';n.style.height=r.h+'px';n.style.boxSizing='border-box';return n};
 // lead[i] = first letter of the piece letter i belongs to (same word, same line before and after)
 const lead=now.map(()=>-1);now.forEach((t,i)=>{if(t.k!=='c')return;const p_=now[i-1],q_=old[i-1],o=old[i];lead[i]=p_&&p_.k==='c'&&p_.word===t.word&&p_.line===t.line&&q_.line===o.line&&p_.node===t.node?lead[i-1]:i});
 // Nothing may overlap at any moment (2026-12-14 사용자 '글자끼리, 상자랑 글자도 겹치지 않게'). Pieces that keep their line-mates and whose lines keep
 // their order move straight from the old layout to the new one: on one line their left-to-right order holds at both ends, and between lines the
 // top-to-bottom order holds at both ends, so it holds all the way (every edge moves linearly with the same timing). Every other piece — one that
 // wraps away from its line, or a line that would merge into another — first fades out where it stands (nothing moves yet), and fades in at its
 // final place only once the others have arrived. So: out → move → in.
 const heads=now.map((t,i)=>t.k==='b'||lead[i]===i?i:-1).filter(i=>i>=0),moveOf={},cross=[],changing=i=>now[i].k==='b'&&now[i].open!==old[i].open;
 const width=i=>old[i].k==='b'?old[i].w:now.reduce((n,t,k)=>lead[k]===i?n+old[k].w:n,0);
 for(const i of heads){if(changing(i))continue;const d=now[i].line-old[i].line;(moveOf[old[i].line]??={})[d]=(moveOf[old[i].line][d]||0)+Math.max(1,width(i))}
 const target={};for(const L in moveOf){const t=moveOf[L];target[L]=+L+(+Object.keys(t).sort((x,y)=>t[y]-t[x]||Math.abs(x)-Math.abs(y))[0])}
 let last=-1;const lineOK={};for(const L of Object.keys(target).map(Number).sort((x,y)=>x-y)){lineOK[L]=target[L]>last;if(lineOK[L])last=target[L]}
 for(const i of heads)cross[i]=!changing(i)&&(!lineOK[old[i].line]||now[i].line!==target[old[i].line]);
 // Nothing disappears and nothing overlaps (2026-12-14 사용자 '두 줄 빈칸 상자가 사라졌다 다시 생겨' → '글자들이 사라지네, 안 사라지게'): pieces
 // that keep their line-mates go straight (they can't meet, see above). The opening/closing box, then every other piece (one that wraps to another
 // line, or one the box would touch), each takes the first path — straight, down-then-across, across-then-down — that never comes closer to anything
 // already placed than at the two ends. Only a piece with no such path fades out first and back in at the end (box/box clash: fade-out + grow).
 const R=(a,b,p)=>({x:a.x+(b.x-a.x)*p,y:a.y+(b.y-a.y)*p,w:a.w+(b.w-a.w)*p,h:a.h+(b.h-a.h)*p}),sep=(a,b)=>Math.max(a.x-b.x-b.w,b.x-a.x-a.w,a.y-b.y-b.h,b.y-a.y-a.h); // < 0 = overlapping
 const at_=(pts,p)=>{let k=1;while(k<pts.length-1&&pts[k].o<p)k++;const a=pts[k-1],b=pts[k];return R(a.r,b.r,b.o>a.o?Math.min(1,Math.max(0,(p-a.o)/(b.o-a.o))):1)},N=80,S=[...Array(N+1).keys()].map(k=>k/N);
 // A candidate = what is visible of a piece over the move: tracks of segments [t0,t1,rect at t0,rect at t1] (each edge moves linearly inside a
 // segment). Two candidates clash if their rects ever overlap — worked out exactly per segment (four linear inequalities), no sampling.
 let cid=0;const ubb=l=>{let x=1e9,y=1e9,X2=-1e9,Y2=-1e9;for(const r of l){x=Math.min(x,r.x);y=Math.min(y,r.y);X2=Math.max(X2,r.x+r.w);Y2=Math.max(Y2,r.y+r.h)}return{x,y,w:X2-x,h:Y2-y}};
 const segsOf=pts=>{const out=[];for(let k=1;k<pts.length;k++)if(pts[k].o>pts[k-1].o)out.push([pts[k-1].o,pts[k].o,pts[k-1].r,pts[k].r]);return out};
 const cand_=(tracks,extra)=>({id:cid++,tracks,bb:ubb(tracks.flatMap(t=>t.flatMap(s=>[s[2],s[3]]))),...extra});
 const rAt=(s,t)=>R(s[2],s[3],s[1]>s[0]?(t-s[0])/(s[1]-s[0]):0),sepAt=(P,Q,t)=>{let m=Infinity;for(const a of P.tracks)for(const s of a)if(s[0]<=t&&t<=s[1]){for(const b of Q.tracks)for(const z of b)if(z[0]<=t&&t<=z[1])m=Math.min(m,sep(rAt(s,t),rAt(z,t)));break}return m};
 const memo=new Map(),clash=(P,Q)=>{if(sep(P.bb,Q.bb)>=0)return false;const key=P.id<Q.id?P.id*1e6+Q.id:Q.id*1e6+P.id;let v=memo.get(key);if(v===undefined){v=clash_(P,Q);memo.set(key,v)}return v};
 const clash_=(P,Q)=>{const lim=Math.min(0,sepAt(P,Q,0),sepAt(P,Q,1))-.01; // never overlapping (unless they already do at the ends)
  for(const a of P.tracks)for(const s of a)for(const b of Q.tracks)for(const z of b){const t0=Math.max(s[0],z[0]),t1=Math.min(s[1],z[1]);if(t1-t0<1e-6)continue;
   const A0=rAt(s,t0),A1=rAt(s,t1),B0=rAt(z,t0),B1=rAt(z,t1);let lo=0,hi=1; // f(u)=f0+(f1-f0)u < lim on u∈[0,1]
   for(const [f0,f1] of [[A0.x-B0.x-B0.w,A1.x-B1.x-B1.w],[B0.x-A0.x-A0.w,B1.x-A1.x-A1.w],[A0.y-B0.y-B0.h,A1.y-B1.y-B1.h],[B0.y-A0.y-A0.h,B1.y-A1.y-A1.h]]){
    const d=f1-f0;if(Math.abs(d)<1e-9){if(f0>=lim){lo=1;hi=0;break}continue}const u=(lim-f0)/d;if(d>0)hi=Math.min(hi,u);else lo=Math.max(lo,u);if(hi-lo<1e-6)break}
   if(hi-lo>1e-6)return true}
  return false};
 // paths: straight / down-then-across / across-then-down, each run over all of the move or a part of it (first half, second half…)
 const WIN=[[0,1],[0,.55],[.45,1],[.6,1],[0,.4],[.25,.8],[.7,1],[0,.3],[.35,.75]];
 const paths=(o,r)=>{const dv=Math.abs(r.y-o.y)+Math.abs(r.h-o.h),dh=Math.abs(r.x-o.x)+Math.abs(r.w-o.w),c=Math.min(.85,Math.max(.15,dv/((dv+dh)||1)));
  const base=[[{o:0,r:o},{o:1,r}],[{o:0,r:o},{o:c,r:{x:o.x,y:r.y,w:o.w,h:r.h}},{o:1,r}],[{o:0,r:o},{o:1-c,r:{x:r.x,y:o.y,w:r.w,h:o.h}},{o:1,r}]];
  if(Math.abs(r.w-o.w)>1||Math.abs(r.h-o.h)>1){const c2=Math.min(.5,Math.max(.12,Math.abs(r.y-o.y)/((Math.abs(r.y-o.y)+Math.abs(r.x-o.x)+Math.abs(r.w-o.w)+Math.abs(r.h-o.h))||1))); // a box: shift first, then grow (or grow, then shift)
   base.push([{o:0,r:o},{o:c2,r:{x:o.x,y:r.y,w:o.w,h:o.h}},{o:1,r}],[{o:0,r:o},{o:c2,r:{x:r.x,y:o.y,w:o.w,h:o.h}},{o:1,r}],[{o:0,r:o},{o:1-c2,r:{x:o.x+(r.x-o.x)*0,y:o.y,w:r.w,h:r.h}},{o:1,r}])}
  return WIN.flatMap(([w0,w1])=>base.map(B=>{const q=B.map(x=>({o:w0+x.o*(w1-w0),r:x.r}));if(w0>0)q.unshift({o:0,r:o});if(w1<1)q.push({o:1,r});return q})).map(pts=>cand_([segsOf(pts)],{pts}))};
 // the moving copies are spans whose box can be a little taller than the letters' own boxes (fallback fonts): plan with what will be drawn
 const fonts=new Map(),font=el=>{if(!fonts.has(el)){const cs=getComputedStyle(el);fonts.set(el,'font-family:'+cs.fontFamily+';font-size:'+cs.fontSize+';font-weight:'+cs.fontWeight+';font-style:'+cs.fontStyle+';letter-spacing:'+cs.letterSpacing+';color:'+cs.color+';line-height:normal;white-space:pre')}return fonts.get(el)};
 const dH=(()=>{const t=now.find(t=>t.k==='c');if(!t)return 0;const s_=document.createElement('span');s_.textContent=t.text;s_.style.cssText=font(t.node.parentElement)+';position:absolute;visibility:hidden';wordLayer.append(s_);const h=s_.getBoundingClientRect().height;s_.remove();return Math.max(0,h-t.h)})();
 const rectOf=(arr,i)=>{if(arr[i].k==='b')return arr[i];let x=1e9,y=1e9,X2=-1e9,Y2=-1e9;for(let k=i;k<now.length&&lead[k]===i;k++){const t=arr[k];x=Math.min(x,t.x);y=Math.min(y,t.y);X2=Math.max(X2,t.x+t.w);Y2=Math.max(Y2,t.y+t.h)}return{x,y,w:X2-x,h:Y2-y+dH}};
 const pathOf={},boxPath={},flowOf={},cand={};const C=i=>cand[i]??=paths(rectOf(old,i),rectOf(now,i));
 // A word that wraps to another line and can't get there in the open flows like text: it slides off the end of its line (cut at the sentence's
 // edge) while the same word slides in at the start of the next one (or back the other way when the line gets roomier) — never gone, never on top.
 const pr=p.getBoundingClientRect(),EL=pr.left,ER=pr.right,W=ER-EL,clipX=(r,a,b)=>{const x=Math.max(a,r.x),x2=Math.min(b,r.x+r.w);return x2-x>.5?[{x,y:r.y,w:x2-x,h:r.h}]:[]};
 const lineDy=(i,L,useNew)=>{const d=heads.filter(k=>k!==i&&!cross[k]&&!changing(k)&&(useNew?now[k].line:old[k].line)===L).map(k=>rectOf(now,k).y-rectOf(old,k).y).sort((x,y)=>x-y);return d.length?d[d.length>>1]:null};
 const wraps=i=>!changing(i)&&now[i].line!==(target[old[i].line]??old[i].line);
 const flowCand=(i,fwd,w0=0,w1=1)=>{const o=rectOf(old,i),r=rectOf(now,i),shift=fwd?-W:W,u=r.x-o.x-shift,P=p=>Math.min(1,Math.max(0,(p-w0)/(w1-w0)));
  let d1=lineDy(i,old[i].line,false),d2=lineDy(i,now[i].line,true);if(d1==null)d1=d2??0;if(d2==null)d2=d1;
  // the two copies, cut where they cross the sentence's edges (each cut piece keeps its edges moving linearly)
  const clipTrack=pts=>{const out=[];for(const [t0,t1,a,b] of segsOf(pts)){const ts=[t0,t1];for(const [f0,f1] of [[a.x,b.x],[a.x+a.w,b.x+b.w]])for(const E of [EL,ER]){const d=f1-f0;if(Math.abs(d)>1e-9){const u=(E-f0)/d;if(u>0&&u<1)ts.push(t0+u*(t1-t0))}}
    ts.sort((x,y)=>x-y);for(let k=1;k<ts.length;k++){const s0=ts[k-1],s1=ts[k];if(s1-s0<1e-9)continue;const at=t=>R(a,b,(t-t0)/(t1-t0)),m=clipX(at((s0+s1)/2),EL,ER);if(!m.length)continue;
     const c0=clipX(at(s0),EL,ER)[0]??{...m[0],w:0,x:Math.min(Math.max(at(s0).x,EL),ER)},c1=clipX(at(s1),EL,ER)[0]??{...m[0],w:0,x:Math.min(Math.max(at(s1).x,EL),ER)};out.push([s0,s1,c0,c1])}}return out};
  const A0={...o},A1={x:o.x+u,y:o.y+d1,w:o.w,h:o.h},B0={x:r.x-u,y:r.y-d2,w:r.w,h:r.h};
  return cand_([clipTrack([{o:0,r:A0},{o:w0,r:A0},{o:w1,r:A1},{o:1,r:A1}]),clipTrack([{o:0,r:B0},{o:w0,r:B0},{o:w1,r:r},{o:1,r}])],{flow:{u,d1,d2,w0,w1}})};
 // Plan all of them together: every piece (and the opening/closing box) picks one candidate so that no two ever overlap — a small search that
 // always fills in the most constrained piece next and backs up when stuck (bounded, so it stays quick); what it can't fit falls back to fading.
 // Plan all of them together: every piece (and the opening/closing box) picks one candidate so that no two ever overlap — a small search with
 // forward checking that fills in the most constrained piece next and backs up when stuck; it starts from the natural plan (line-mates straight, a
 // word that leaves its line-mates flows) and is bounded in time; whatever can't be fitted fades instead.
 const vars=heads.slice(),opts=new Map(vars.map(i=>{if(changing(i)||(now[i].line===old[i].line&&!cross[i]))return[i,C(i)];
  const fwd=now[i].line>(target[old[i].line]??old[i].line)||(now[i].line===(target[old[i].line]??old[i].line)&&now[i].line>old[i].line),fl=[[0,1],[0,.55],[.45,1]].flatMap(([a,b])=>[flowCand(i,fwd,a,b),flowCand(i,!fwd,a,b)]);
  return[i,cross[i]?[...fl,...C(i)]:[...C(i),...fl]]})),pick=new Map(),dom=new Map(opts),T=performance.now()+12;let best=new Map(),stop=false;
 const nBox=m=>{let n=0;for(const k of m.keys())if(changing(k))n++;return n};
 const solve=()=>{if(nBox(pick)>nBox(best)||(nBox(pick)===nBox(best)&&pick.size>best.size))best=new Map(pick);if(pick.size===vars.length)return true;if(stop||performance.now()>T){stop=true;return false}
  let v=null;const boxesLeft=vars.some(i=>changing(i)&&!pick.has(i));for(const i of vars){if(pick.has(i)||(boxesLeft&&!changing(i)))continue;if(!v||dom.get(i).length<dom.get(v).length)v=i}
  for(const Q of dom.get(v)){pick.set(v,Q);const saved=[];let dead=false;
   for(const u of vars){if(pick.has(u))continue;const l=dom.get(u),f=l.filter(c=>!clash(Q,c));saved.push([u,l]);dom.set(u,f);if(!f.length){dead=true;break}}
   if(!dead&&solve())return true;for(const [u,l] of saved)dom.set(u,l);pick.delete(v);if(stop)return false}
  return false};
 if(!solve()){pick.clear();for(const [k,v] of best)pick.set(k,v);for(const i of vars)if(!pick.has(i)){const Q=opts.get(i).find(Q=>![...pick.values()].some(Z=>clash(Q,Z)));if(Q)pick.set(i,Q)}}
 for(const i of vars){const Q=pick.get(i);if(changing(i)){if(Q)boxPath[i]=Q;continue}if(Q){pathOf[i]=Q;if(Q.flow)flowOf[i]=Q;cross[i]=false}else cross[i]=true}
 const OUT=heads.some(i=>cross[i])||heads.some(i=>changing(i)&&!boxPath[i])?70:0,MOVE=200,IN_AT=OUT+MOVE-60,IN=150;
 let flowBox=null;const flowLayer=()=>{if(!flowBox){flowBox=document.createElement('div');const t=Y(pr.top)-400;flowBox.style.cssText='position:absolute;left:'+X(EL)+'px;top:'+t+'px;width:'+W+'px;height:'+(pr.height+800)+'px;overflow:hidden;pointer-events:none';flowBox.className='blank-flow';flowBox._t=t;wordLayer.append(flowBox)}return flowBox};
 const flow=(mk,i,o,r)=>{const f=flowOf[i].flow,box=flowLayer(),put=(n,q)=>{n.style.cssText+=';position:absolute;margin:0;left:'+(X(q.x)-X(EL))+'px;top:'+(Y(q.y)-box._t)+'px;max-width:none';box.append(n);return n};
  const a=put(mk(),o),b=put(mk(),r),opt={duration:MOVE,delay:OUT,easing:ease,fill:'both'},A='translate('+f.u+'px,'+f.d1+'px)',B='translate('+(-f.u)+'px,'+(-f.d2)+'px)';
  anims.push(a.animate([{offset:0,transform:'none'},{offset:f.w0,transform:'none'},{offset:f.w1,transform:A},{offset:1,transform:A}],opt),b.animate([{offset:0,transform:B},{offset:f.w0,transform:B},{offset:f.w1,transform:'none'},{offset:1,transform:'none'}],opt));return b};
 const slide=(n,i,r)=>{const G=rectOf(now,i),kf=pathOf[i].pts.map(q=>({offset:q.o,transform:'translate('+(q.r.x-G.x)+'px,'+(q.r.y-G.y)+'px) scale('+(G.h?q.r.h/G.h:1)+')'}));
  if(pathOf[i].pts.some(q=>Math.abs(q.r.x-G.x)>.5||Math.abs(q.r.y-G.y)>.5||Math.abs(q.r.h-G.h)>.5))anims.push(n.animate(kf,{duration:MOVE,delay:OUT,easing:ease,fill:'backwards'}))};
 const fadeOut=n=>anims.push(n.animate([{opacity:1},{opacity:0}],{duration:OUT,easing:'ease-out',fill:'forwards'}));
 const fadeIn=n=>anims.push(n.animate([{opacity:0},{opacity:1}],{duration:IN,delay:IN_AT,easing:'ease-out',fill:'backwards'}));
 now.forEach((r,i)=>{const o=old[i];
  if(r.k==='c'){if(lead[i]!==i)return;let j=i;const grp=[i];while(j+1<now.length&&lead[j+1]===i)grp.push(++j);
   const mk=()=>{const s=document.createElement('span');s.textContent=grp.map(k=>now[k].text).join('');s.style.cssText=font(r.node.parentElement);return s};const n=flowOf[i]?flow(mk,i,rectOf(old,i),rectOf(now,i)):at(mk(),r,wordLayer);
   for(const k of grp)where[k]={g:n,dx:now[k].x-r.x,dy:now[k].y-r.y,h:r.h};if(flowOf[i])return;
   if(cross[i]){const g=at(mk(),o,wordLayer);if(r.h)g.style.transform='scale('+o.h/r.h+')';fadeOut(g);fadeIn(n)}else slide(n,i,r);return}
  if(r.open===o.open){if(flowOf[i]){const n=flow(()=>sized(wrapLike(inertGhost(styledClone(r.el)),r.el),r),i,o,r);where[i]={g:n,dx:0,dy:0,h:r.h};return}
   const n=sized(at(wrapLike(inertGhost(styledClone(r.el)),r.el),r,boxLayer),r);where[i]={g:n,dx:0,dy:0,h:r.h};
   if(cross[i]){const g=sized(at(wrapLike(inertGhost(styledClone(r.el)),r.el),o,boxLayer),o);fadeOut(g);fadeIn(n)}else slide(n,i,r);return}
  // the blank that opens/closes: its box goes from the old rect to the new one with the others (or, when it changes line, the old box fades out
  // and the new one grows inside its own final place after the others have moved), colours easing over, the answer fading in/out inside
  const opening=r.open,cs=getComputedStyle(r.el),src=from[r.idx]?.node,pad=parseFloat(cs.paddingLeft)+parseFloat(cs.paddingRight)+parseFloat(cs.borderLeftWidth)+parseFloat(cs.borderRightWidth);
  const n=wrapLike(inertGhost(styledClone(r.el)),r.el);n.classList.remove('blank','revealed');n.classList.add('blank-morph-box');
  const inner=document.createElement('span'),textFrom=opening?n:(src?inertGhost(src.cloneNode(true)):null),cw=opening?r.w-pad:(from[r.idx]?.cw??o.w-pad),oneLine=opening?r.h<parseFloat(cs.lineHeight)*1.6+parseFloat(cs.paddingTop)*2+4:(from[r.idx]?.lines??1)===1;
  inner.style.cssText='display:block;width:'+Math.max(1,cw+.5)+'px'+(oneLine?';white-space:nowrap':textFrom?.textContent.includes('\n')?';white-space:pre':'');if(textFrom){inner.append(...textFrom.childNodes)}n.replaceChildren(inner);
  n.style.cssText+=';overflow:hidden;transform:none;box-sizing:border-box';
  const jump=!boxPath[i],start=jump?{x:r.x,y:r.y,w:Math.min(o.w,r.w),h:Math.min(o.h,r.h)}:o;at(n,start,boxLayer);where[i]={g:n,dx:0,dy:0,h:0};
  if(jump){if(src){const g=sized(at(inertGhost(src.cloneNode(true)),o,boxLayer),o);fadeOut(g)}fadeIn(n)}
  const t0=jump?IN_AT:OUT,dur=jump?IN+40:MOVE,pts=jump?[{o:0,r:start},{o:1,r}]:boxPath[i].pts,kf=pts.map(q=>({offset:q.o,left:X(q.r.x)+'px',top:Y(q.r.y)+'px',width:q.r.w+'px',height:q.r.h+'px'}));
  Object.assign(kf[0],{backgroundColor:o.bg,borderColor:o.bc});Object.assign(kf[kf.length-1],{backgroundColor:r.bg,borderColor:r.bc});
  anims.push(n.animate(kf,{duration:dur,delay:t0,easing:ease,fill:'both'}));
  anims.push(inner.animate(opening?[{opacity:0},{opacity:1}]:[{opacity:1},{opacity:0}],opening?{duration:140,delay:t0,easing:'ease-out',fill:'backwards'}:{duration:120,delay:jump?0:OUT,easing:'ease-out',fill:'both'}))});
 p.style.opacity='0'; // the real sentence (still clickable) waits underneath; layer and sentence swap in one step at the end
 const m=morph={layer,p,where,t:0};const done=()=>{if(morph===m)clearMorph()};m.t=setTimeout(done,IN_AT+IN+500);Promise.all(anims.map(a=>a.finished)).then(done,done);
 const ans=document.querySelector('.active-study>.study-stage>.question .answer, .active-study .study-question-body .answer');
 if(ans?.animate&&!from._answer)ans.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:240,easing:ease});
 const fb=document.querySelector('.active-study .study-dock .study-feedback');if(fb?.animate&&!from._answer&&ans)fb.animate([{opacity:0},{opacity:1}],{duration:150,easing:'ease-out'});
 return true}
function playBlanks(from){
 if(blankMorph(from))return;
 // the text block glides to where it settles (the explanation appearing/going below moves it) and the explanation eases in — no jumps
 const ease='cubic-bezier(.2,.8,.2,1)',p=document.querySelector('.active-study .study-type-cloze .prompt');
 const ans=document.querySelector('.active-study>.study-stage>.question .answer, .active-study .study-question-body .answer');
 if(ans?.animate&&!from._answer)ans.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:240,easing:ease});
 const fb=document.querySelector('.active-study .study-dock .study-feedback');if(fb?.animate&&!from._answer&&ans)fb.animate([{opacity:0},{opacity:1}],{duration:150,easing:'ease-out'});
 const running=[];
 for(const el of document.querySelectorAll('.active-study .blank[data-index]')){const o=from[el.dataset.index];if(!o||!o.one||o.open===el.classList.contains('revealed')||!el.animate)continue;
 const box=el.closest('.prompt');el.style.display='inline-block';el.style.maxWidth='100%';el.style.verticalAlign='baseline';const w=el.getBoundingClientRect().width,fitsLine=!box||w<box.clientWidth-4;
 if(!fitsLine||Math.abs(w-o.w)<2){el.style.display=el.style.maxWidth=el.style.verticalAlign='';continue}
 el.style.whiteSpace='nowrap';el.style.overflow='hidden';el.style.textOverflow='clip';
 const anim=el.animate([{width:o.w+'px'},{width:w+'px'}],{duration:200,easing:'cubic-bezier(.2,.8,.2,1)'});
 if(el.classList.contains('revealed'))el.animate([{color:'transparent'},{color:getComputedStyle(el).color}],{duration:140,easing:'ease-out'});
 running.push([el,anim])}
 // all blanks settle back to normal inline text together; if that reflows the lines, the text (and the explanation) glide the last bit instead of jumping
 if(running.length)Promise.all(running.map(([,a])=>a.finished.catch(()=>{}))).then(()=>{const parts=[p,document.querySelector('.active-study>.study-stage>.question .answer, .active-study .study-question-body .answer')].filter(Boolean),before=parts.map(e=>e.getBoundingClientRect().top);
  for(const [el] of running)for(const k of ['display','maxWidth','verticalAlign','whiteSpace','overflow','textOverflow'])el.style[k]='';
  parts.forEach((e,k)=>{const dy=before[k]-e.getBoundingClientRect().top;if(Math.abs(dy)>1&&e.isConnected)e.animate([{transform:'translateY('+dy+'px)'},{transform:'none'}],{duration:220,easing:ease})})})
 if(p?.animate&&from._prompt){const r=p.getBoundingClientRect(),dx=from._prompt.x-r.left,dy=from._prompt.y-r.top;if(Math.abs(dy)>1||Math.abs(dx)>1)p.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],{duration:260,easing:ease})} // measured after the blanks took their animated shape
}
// Parts of the card that keep their identity across reveal/grading (and back); each glides from where it was, whatever leaves fades where it was.
const REVEAL_PARTS=[['head','.study-question-body>.row.between'],['note','.study-card-note'],['labs','.lab-panel'],['count','.mcq-count'],['photo','.stem-photo'],['hint','.mcq-edit-hint'],['fphoto','.study-question-body>img'],['flashans','.flash-answer'],['sideans',':scope>.answer'],['bodyans','.study-question-body .answer']];
const GHOST_STYLE=['grid-template-columns','grid-column','justify-self','width','height','word-break','overflow-wrap','flex','align-items','justify-items','justify-content','font-size','font-weight','font-family','line-height','letter-spacing','color','background-color','border-top','border-right','border-bottom','border-left','border-radius','padding-top','padding-right','padding-bottom','padding-left','text-align','white-space','display','gap','box-shadow'];
// Copy with its look frozen inline, so it still looks right after it leaves the card (ghosts live on <body>).
// A leftover copy only for the fade: no actions, ids or classes that the app (or tests) look up.
const GHOST_DROP=['prompt','mcq-count','choice','stem-zoom','choice-zoom','mcq-edit-hint','study-card-note','lab-panel','study-question-body','stem-photo','flash-answer','flash-a','flash-q','answer'];
function inertGhost(el){for(const n of [el,...el.querySelectorAll('*')]){for(const a of ['data-action','data-index','id','role','tabindex','aria-label','aria-live'])n.removeAttribute(a);n.classList?.remove(...GHOST_DROP)}el.setAttribute('aria-hidden','true');el.inert=true;return el}
// Phone, a question without a photo: it opens under the answer and the question moves up to make room, instead of lying over the question (2026-12-23).
// false = no room for that (or a photo card, where it opens over the photo as asked 2026-12-18).
function dropUnder(d,b,open){const q=d.closest('.question'),row=d.closest('.img-answer-row'),box=row?.parentElement;if(!open&&!d.classList.contains('under'))return false;if(!q||!box)return false;const kids=[...box.children].filter(e=>e.getClientRects().length&&!e.matches('.study-card-head')&&!/absolute|fixed/.test(getComputedStyle(e).position)),D=260,ease='cubic-bezier(.4,0,.2,1)',at=()=>parseFloat(getComputedStyle(row).translate.split(' ')[1])||0;
 const move=y=>{const y0=at();for(const e of kids){e.getAnimations().forEach(a=>{if(a.id==='exp-under')a.cancel()});e.style.translate=y?'0 '+y+'px':'';if(motionOK()&&Math.abs(y-y0)>=1)e.animate([{translate:'0 '+y0+'px'},{translate:'0 '+y+'px'}],{duration:D,easing:ease,id:'exp-under'})}};
 const show=(from,to)=>b.animate([{opacity:from},{opacity:to}],{duration:open?D:D*.7,easing:'ease-out',fill:open?'none':'forwards'});
 if(!open){d.dataset.closing='1';move(0);const end=()=>{if(!d.dataset.closing)return;delete d.dataset.closing;d.open=false;d.classList.remove('under')};if(!motionOK()){end();return true}const a=show(+getComputedStyle(b).opacity,0);setTimeout(()=>{end();a.cancel()},D);return true}
 if(d.dataset.closing){delete d.dataset.closing;b.getAnimations().forEach(a=>a.cancel());move(+d.dataset.lift||0);if(motionOK())show(.3,1);return true}
 if(innerWidth>850||!q.classList.contains('no-photo')||kids.at(-1)!==row||q.scrollHeight>q.clientHeight+2)return false;
 d.classList.add('under');d.open=true;b.style.maxHeight='none';const qr=q.getBoundingClientRect(),head=q.querySelector('.study-card-head')?.getBoundingClientRect().bottom||qr.top,above=kids[0].getBoundingClientRect().top-head-8,below=qr.bottom-row.getBoundingClientRect().bottom-20,h=b.offsetHeight,room=Math.floor(above+below);
 if(room<Math.min(h,120)){d.classList.remove('under');d.open=false;return false}
 const use=Math.min(h,room),lift=-Math.max(0,Math.ceil(use-below));b.style.maxHeight=use+'px';d.dataset.lift=lift;move(lift);if(motionOK())show(0,1);return true}
// 해설 dropdown on photo cards opens upward out of its button and folds back down into it (user 2026-12-19 '해설 접고 필 때도 애니')
function setExpDrop(d,open){if(!d)return;const b=d.querySelector('.exp-drop-body'),now=d.open&&!d.dataset.closing;if(now===open)return;if(b&&dropUnder(d,b,open))return;if(open&&b){const q=d.closest('.question'),room=(d.closest('.img-answer-row')||d).getBoundingClientRect().top-Math.max(q?q.getBoundingClientRect().top+8:0,q?.querySelector('.study-card-head')?.getBoundingClientRect().bottom||0)-14;/* 8px over the answer row (taller than the button when the answer takes two lines) + 6px under the head row (its first line slid behind that row, user 2026-12-24 '해설 위쪽이 안 보인다') */b.style.maxHeight=Math.max(120,Math.round(room))+'px'} /* it opens upward: never taller than the room above it in the card — its top was cut off on a phone (user 2026-12-19) */if(!b||!motionOK()){delete d.dataset.closing;d.open=open;return}b.getAnimations().forEach(a=>a.cancel());
 if(open){delete d.dataset.closing;d.open=true;b.animate([{clipPath:'inset(100% 0 0 0 round 14px)',opacity:.4,transform:'translateY(8px)'},{clipPath:'inset(0 0 0 0 round 14px)',opacity:1,transform:'none'}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1)'});return}
 d.dataset.closing='1';b.animate([{clipPath:'inset(0 0 0 0 round 14px)',opacity:1,transform:'none'},{clipPath:'inset(100% 0 0 0 round 14px)',opacity:0,transform:'translateY(8px)'}],{duration:190,easing:'cubic-bezier(.4,0,.7,1)',fill:'forwards'}).finished.then(a=>{if(d.dataset.closing){delete d.dataset.closing;d.open=false}a.cancel()},()=>{})}
// 폰 객관식 '전체 해설 보기 / 접기': opening scrolls the explanation into view while it fades in; closing is the same backwards — it fades and the card scrolls
// back first, and only then is it taken out, so nothing jumps (it was removed at once and the card fell 165px in one frame, 2026-12-23).
function expFold(q,open){const set=on=>{q.classList.toggle('exp-open',on);q.classList.toggle('exp-folded',!on)},was=q.classList.contains('exp-open'),texts=()=>[...q.querySelectorAll(':scope>.answer .explanation-text')],an=q.querySelector(':scope>.answer');cancelAnimationFrame(q._expRaf||0);q._expTo=undefined;
 if(!motionOK()||!an?.animate){set(open);if(open)(an||q.querySelector('.explanation-text'))?.scrollIntoView({block:'nearest'});return}
 const from=q.scrollTop,op=was?texts().map(e=>+getComputedStyle(e).opacity)[0]??1:0;let to;for(const e of texts())e.getAnimations().forEach(x=>x.cancel());
 if(open){if(!was)q._expAt=from;set(true);q.scrollTop=from;const qr=q.getBoundingClientRect(),r=an.getBoundingClientRect(),below=r.bottom-qr.bottom+12;to=below>0?from+Math.min(below,r.top-qr.top-parseFloat(getComputedStyle(q).paddingTop)):from;to=Math.max(0,Math.min(q.scrollHeight-q.clientHeight,to))}
 else{set(false);to=Math.min(from,q._expAt??from,q.scrollHeight-q.clientHeight);set(true);q.scrollTop=from}
 const D=280,fade=texts().map(e=>e.animate([{opacity:op},{opacity:open?1:0}],{duration:open?D:D*.7,easing:'ease-out',fill:'both'})),t0=performance.now();q._expTo=open;
 const step=now=>{if(!q.isConnected)return;const t=Math.min(1,Math.max(0,(now-t0)/D)),k=t*t*(3-2*t);q.scrollTop=from+(to-from)*k;if(t<1){q._expRaf=requestAnimationFrame(step);return}q._expTo=undefined;if(!open)set(false);fade.forEach(a=>a.cancel())};q._expRaf=requestAnimationFrame(step)}
function styledClone(el){const out=el.cloneNode(true),src=[el,...el.querySelectorAll('*')].slice(0,160),dst=[out,...out.querySelectorAll('*')].slice(0,160);src.forEach((n,k)=>{const cs=getComputedStyle(n),d=dst[k];if(!d)return;for(const p of GHOST_STYLE)d.style.setProperty(p,cs.getPropertyValue(p));if(n.localName==='img')for(const p of ['margin-left','margin-right'])d.style.setProperty(p,cs.getPropertyValue(p)) /* a photo centred by its margins jumped to the left edge of the copy */});return out}
// The card's content is taller than the card (or scrolled): animations must stay clipped inside it.
// (the explanation panel scrolling on its own doesn't count — a long explanation used to switch every MCQ grading to the abrupt calm mode)
const overflowing=q=>[q,...q.querySelectorAll('.study-question-body,.photo-mcq-options,.photo-mcq-media,.photo-mcq-layout')].some(e=>e.scrollTop>0||e.scrollHeight>e.clientHeight+2);
// where the photo itself is drawn inside its <img> box (object-fit: contain centres it)
function imgContent(img){if(!img)return null;const r=img.getBoundingClientRect(),[sw,sh]=(img.dataset.size||'').split('x').map(Number),nw=img.naturalWidth||sw,nh=img.naturalHeight||sh;if(!r.width||!r.height)return null;if(!nw||!nh)return{x:r.left,y:r.top,w:r.width,h:r.height};const k=Math.min(r.width/nw,r.height/nh),w=nw*k,h=nh*k;return{x:r.left+(r.width-w)/2,y:r.top+(r.height-h)/2,w,h}}
// a choice's own pieces (number, answer text without its explanation, copy button): when the text keeps its size and line breaks they just ride along with the box
const choiceBits=el=>{const at=x=>{const r=x?.getBoundingClientRect();return r?.width?{x:r.left,y:r.top,w:r.width,h:r.height}:null},t=el.querySelector(':scope>.choice-text'),n=t?.firstChild;let label=null;if(n?.nodeType===3&&!t.querySelector('.choice-media')){const g=document.createRange();g.selectNodeContents(n);label=at(g);if(label)label.font=getComputedStyle(t).fontSize}return{no:at(el.querySelector(':scope>.choice-no')),label,copy:at(el.querySelector(':scope>.choice-copy'))}};
// 가림 칸 (user 2026-12-27 '전체 사진이 확 작아졌다가 커져', '순간이동을 하거나 이런 거 최대한 없애고'): answering swaps the covered picture for the open one, and a picture just put on the page
// is not drawn (and has no size) until it is read. So the picture that was on screen travels along: it lies exactly over the new one, moves with it, and only once the new one
// is ready its covers fade away. Nothing blinks and nothing changes size on its own, however slow the new picture is.
const shotsOf=(q,answer=false)=>[...q.querySelectorAll(answer?':scope>.answer .answer-photo img':'.study-question-body :is(.zoom-frame,.stem-photo,.stem-one)>img,.study-question-body>img')].filter(im=>!im.closest('.qa-back,.sx-panel,.sx-warm,.photo-fold:not([open])')&&!im.matches('.cover-over')).map(im=>({el:im,src:im.getAttribute('src'),covered:im.matches('.covered-photo'),box:imgContent(im)})).filter(x=>x.box);
const isRead=im=>new Promise(ok=>{const go=()=>(im.decode?im.decode():Promise.resolve()).then(ok,ok);im.complete&&im.naturalWidth?go():(im.addEventListener('load',go,{once:true}),im.addEventListener('error',ok,{once:true}));setTimeout(ok,1500)});
const pin=(el,o)=>{for(const [k,v] of Object.entries(o))el.style.setProperty(k,v,'important');return el};
function oldPicture(o,css){const g=o.el.isConnected?o.el.cloneNode():o.el;for(const a of ['style','loading','data-size','data-action','id'])g.removeAttribute(a);g.className='cover-over';g.alt='';g.setAttribute('aria-hidden','true');return pin(g,{position:'absolute',margin:'0','max-width':'none','max-height':'none','min-width':'0','min-height':'0','pointer-events':'none','z-index':'1',...css})}
const coversOff=(img,g)=>isRead(img).then(()=>{if(!g.isConnected)return;const a=g.animate([{opacity:1},{opacity:0}],{duration:220,easing:'ease-in-out',fill:'forwards'});return a.finished.catch(()=>{})}).then(()=>g.remove());
// → the old picture lying over img (null: nothing to change there)
function carryCover(img,o){if(!img||!o?.covered||!img.matches('.covered-photo')||o.src===img.getAttribute('src'))return null;const cs=getComputedStyle(img),full=img.parentElement.matches('.zoom-frame,.stem-photo:not(.many),.stem-one');
 const g=oldPicture(o,{left:full?'0':img.offsetLeft+'px',top:full?'0':img.offsetTop+'px',width:full?'100%':img.offsetWidth+'px',height:full?'100%':img.offsetHeight+'px','object-fit':'contain','border-radius':cs.borderRadius});img.after(g);coversOff(img,g);return g}
const flipFrom_=(a,b)=>({dx:a.x+a.w/2-b.x-b.w/2,dy:a.y+a.h/2-b.y-b.h/2,k:a.w/b.w}),flipKeys=({dx,dy,k})=>[{transform:'translate('+dx+'px,'+dy+'px) scale('+k+')'},{transform:'none'}],flipMoves=({dx,dy,k})=>Math.abs(dx)+Math.abs(dy)>1||Math.abs(k-1)>.005;
// the photos of a card that keep their place in it: each glides from where and how big it was, its covers fading on the way (from: which photo to begin with)
function carryPhotos(q,olds,D,ease,from=0){const out=[];shotsOf(q).forEach((n,i)=>{const o=olds?.[i];if(i<from||!o||n.el.style.transform)return;const over=carryCover(n.el,o),m=flipFrom_(o.box,n.box);if(!over&&o.src!==n.src||!flipMoves(m))return;
  const f=n.el.closest('.zoom-frame');f?.classList.add('img-flip');for(const e of [n.el,over])if(e){const a=e.animate(flipKeys(m),{duration:D,easing:ease});out.push(a);if(e===n.el&&f){const end=()=>f.classList.remove('img-flip');a.finished.then(end,end)}}});return out}
// 객관식: the question's photo folds away and the same photo stands in the answer column — it flies there (and back on 다시 풀기) instead of closing here and appearing there
function flyPhotos(q,f,revealed,D,ease){if(f.type!=='mcq')return false;const olds=revealed?f.shots:f.flown,news=shotsOf(q,revealed);if(!news.length||!olds.length||!news.every((n,i)=>olds[i]?.covered&&n.covered))return false;
 const seen=news[0].el.closest('.answer,.question').getBoundingClientRect(),cy=news[0].box.y+news[0].box.h/2;if(cy>Math.min(seen.bottom,innerHeight)||cy<seen.top)return false;
 news.forEach((n,i)=>{const o=olds[i],b=n.box,w=document.createElement('div'),img=n.el.cloneNode();w.className='reveal-ghost photo-fly';w.setAttribute('aria-hidden','true');Object.assign(w.style,{position:'fixed',left:b.x+'px',top:b.y+'px',width:b.w+'px',height:b.h+'px',margin:'0',zIndex:'41',pointerEvents:'none',transformOrigin:'50% 50%'});
  for(const a of ['loading','data-action'])img.removeAttribute(a);img.className='';pin(img,{display:'block',width:'100%',height:'100%','max-width':'none','max-height':'none',margin:'0','border-radius':'10px'});const g=oldPicture(o,{left:'0',top:'0',width:'100%',height:'100%','border-radius':'10px'});w.append(img,g);document.body.append(w);n.el.style.visibility='hidden';
  const a=w.animate(flipKeys(flipFrom_(o.box,b)),{duration:D,easing:ease}),off=coversOff(img,g);Promise.all([a.finished.catch(()=>{}),off,isRead(n.el)]).then(()=>{n.el.style.visibility='';w.remove()})});return true}
function revealSnapshot(c,s){if(!c||!['basic','mcq','text','image'].includes(c.type)||!motionOK())return null;const vt=viewType(c);const q=document.querySelector('.active-study>.study-stage>.question');if(!q)return null;const box=el=>{const r=el.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height}};
 const p=vt==='basic'&&s.submitted?q.querySelector('.flash-q'):q.querySelector('.prompt');
 const parts={};for(const [k,sel] of REVEAL_PARTS){const el=q.querySelector(sel);if(el&&!el.closest('details:not([open])')&&el.getBoundingClientRect().width)parts[k]={...box(el),node:styledClone(el),radius:getComputedStyle(el).borderRadius}}
 const bd=q.querySelector('.study-question-body');return{id:c.id,type:vt,sidePad:q.classList.contains('side-exp')&&bd?getComputedStyle(bd).paddingRight:null,imgRow:vt==='image'&&s.submitted?(()=>{const r=q.querySelector('.img-answer-row');if(!r)return null;const pa=r.parentElement,gn=styledClone(r);gn.querySelectorAll('.prompt,.img-answer').forEach(x=>x.classList.remove('prompt','img-answer'));return{h:r.getBoundingClientRect().height,box:box(r),node:gn,parent:pa&&pa!==q&&pa.classList[0]?'.'+pa.classList[0]:'.question',index:pa?[...pa.children].indexOf(r):0}})():null,backPics:vt==='image'&&s.submitted?[...q.querySelectorAll('.qa-back img')].map(im=>({src:im.currentSrc||im.src,...imgContent(im)})):[],imgC:vt==='image'?imgContent(q.querySelector('.study-question-body .zoom-frame img')):null,qbox:vt==='image'&&q.querySelector('.study-question-body>:is(.prompt,.sq-q)')?box(q.querySelector('.study-question-body>:is(.prompt,.sq-q)')):null,imgBox:vt==='image'&&q.querySelector('.study-question-body .zoom-frame,.study-question-body img')?box(q.querySelector('.study-question-body .zoom-frame,.study-question-body img')):null,submitted:!!s.submitted,overflow:overflowing(q),parts,shots:shotsOf(q),flown:shotsOf(q,true),sidePanel:(()=>{const el=q.querySelector('.study-question-body>.sx-panel');const r=el?.getBoundingClientRect();return r?.width?{x:r.left,y:r.top,w:r.width,h:r.height,node:styledClone(el),radius:getComputedStyle(el).borderRadius}:null})(),body:bd?box(bd):null,photoLayout:!!q.querySelector('.photo-mcq-layout'),fold:(()=>{const el=q.querySelector('.photo-fold:not([open])');if(!el?.getBoundingClientRect().width)return null;const node=el.cloneNode(true);node.querySelector('.photo-fold-body')?.remove();return{...box(el),node}})(),prompt:p?{...box(p),font:parseFloat(getComputedStyle(p).fontSize)||0,node:styledClone(p)}:null,choices:Object.fromEntries([...q.querySelectorAll('.choice[data-index]')].map(el=>[el.dataset.index,{...box(el),node:c.type==='mcq'?styledClone(el):null,...(c.type==='mcq'?choiceBits(el):{})}]))}}
const choiceEl=i=>document.querySelector('.active-study .choice[data-index="'+i+'"]');
// where the choice sits in the layout (animations' translate left out, so gliding/fading pieces don't count)
function layoutTop(el){let t=el.getBoundingClientRect().top;for(let p=el;p&&p!==document.body;p=p.parentElement){const m=getComputedStyle(p).transform;if(m&&m!=='none'){const v=m.match(/matrix(3d)?\(([^)]+)\)/);if(v){const n=v[2].split(',').map(Number);t-=v[1]?n[13]:n[5]}}}return t}
// phone: after a choice is picked, bring the whole choice list (1…5) into view inside the card (2026-12-12 '선지 12345가 화면에 다 들어오게')
function showAllChoices(){requestAnimationFrame(()=>requestAnimationFrame(()=>{const q=document.querySelector('.active-study>.study-stage>.question'),cs=q?[...q.querySelectorAll('.choice[data-index]')]:[];if(!cs.length||q.scrollHeight<=q.clientHeight+2)return;
 const qr=q.getBoundingClientRect(),head=q.querySelector('.study-card-head'),top0=qr.top+(head?head.getBoundingClientRect().height:0)+6,bottom0=qr.bottom-8,first=cs[0].getBoundingClientRect(),last=cs[cs.length-1].getBoundingClientRect();
 let dy=0;if(last.bottom-first.top>bottom0-top0)dy=first.top-top0;else if(first.top<top0)dy=first.top-top0;else if(last.bottom>bottom0)dy=last.bottom-bottom0;if(Math.abs(dy)>1)q.scrollBy({top:dy,behavior:'smooth'})}))}
function choiceTop(i){const el=choiceEl(i);return el?layoutTop(el):null}
// Scroll whatever holds the choice (card column, card, then the page) so the choice's top is back at `top`: no jump when picking or grading.
function keepChoiceAt(i,top){const el=choiceEl(i);if(!el)return;let delta=layoutTop(el)-top;if(Math.abs(delta)<1)return;
 for(let p=el.parentElement;p&&p!==document.body&&Math.abs(delta)>=1;p=p.parentElement){if(!/(auto|scroll)/.test(getComputedStyle(p).overflowY)||p.scrollHeight<=p.clientHeight)continue;const before=p.scrollTop;p.scrollTop+=delta;delta-=p.scrollTop-before}
 if(Math.abs(delta)>=1)window.scrollBy(0,delta)}
// Keep the picked choice in place while the card settles (text fitting, the explanation coming in) — about 0.9s, or until the user scrolls.
let holdStop=null;
function holdChoice(i,top){holdStop?.();let live=true;const t0=performance.now(),stop=()=>{live=false;for(const k of ['wheel','touchstart','keydown'])removeEventListener(k,stop,true)};holdStop=stop;
 for(const k of ['wheel','touchstart','keydown'])addEventListener(k,stop,{capture:true,passive:true});
 keepChoiceAt(i,top);const step=()=>{if(!live)return;keepChoiceAt(i,top);if(performance.now()-t0<900)requestAnimationFrame(step);else stop()};requestAnimationFrame(step)}
// One choice changing size (the question column narrows when the explanation comes in): its box glides and resizes smoothly
// (an empty box behind the text, so nothing is stretched or re-wrapped frame by frame) while the old text fades out and the new text fades in.
function morphChoice(el,o,D,ease,{clamp=false}={}){if(!o||!el.animate)return;const r=el.getBoundingClientRect();if(!r.width)return;
 // clamp: the column scrolls (can't let pieces spill sideways) — the old box starts no wider than the column
 if(clamp){const col=el.closest('.study-question-body')?.getBoundingClientRect();if(col){const maxW=Math.max(r.width,col.right-o.x-2);if(o.w>maxW)o={...o,w:maxW}}}
 const dx=o.x-r.left,dy=o.y-r.top;if(Math.abs(dx)+Math.abs(dy)+Math.abs(o.w-r.width)+Math.abs(o.h-r.height)<2)return;
 const cs=getComputedStyle(el),bl=parseFloat(cs.borderLeftWidth)||0,bt=parseFloat(cs.borderTopWidth)||0,box=document.createElement('span');box.className='choice-morph-box';box.setAttribute('aria-hidden','true');
 for(const p of ['background-color','background-image','border-top','border-right','border-bottom','border-left','border-radius','box-shadow','outline','outline-offset'])box.style.setProperty(p,cs.getPropertyValue(p));
 const kids=[...el.children];el.classList.add('choice-morphing');el.prepend(box);
 const a=box.animate([{left:(dx-bl)+'px',top:(dy-bt)+'px',width:o.w+'px',height:o.h+'px'},{left:-bl+'px',top:-bt+'px',width:r.width+'px',height:r.height+'px'}],{duration:D,easing:ease,fill:'both'});
 // Same text size and line breaks: number, text and copy button glide as they are (cross-fading the same words over each other showed them doubled) and only the explanation
 // under the text fades. Otherwise the old text is gone before the new one starts to show.
 const now=choiceBits(el),same=!!(o.label&&now.label&&o.label.font===now.label.font&&Math.abs(o.label.w-now.label.w)<1.5&&Math.abs(o.label.h-now.label.h)<1.5),notes=o.node?.querySelector('.choice-note');
 let og=null;if(o.node&&(!same||notes)){og=o.node.cloneNode(true);og.querySelectorAll('.choice-copy,.choice-zoom'+(same?'':',.choice-note')).forEach(x=>x.remove());if(same)for(const x of og.children){if(x.matches('.choice-text'))x.style.color='transparent';else x.style.visibility='hidden'}inertGhost(og);og.classList.add('choice-morph-old');Object.assign(og.style,{position:'absolute',left:(dx-bl)+'px',top:(dy-bt)+'px',width:o.w+'px',height:o.h+'px',margin:'0',pointerEvents:'none',background:'transparent',borderColor:'transparent',boxShadow:'none',boxSizing:'border-box'});el.append(og);
  og.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translate('+(-dx)*.6+'px,'+(-dy)*.6+'px)'}],{duration:D*.28,easing:'ease-out',fill:'forwards'})}
 if(same){const ride=(k,p,q)=>{if(k&&p&&q)k.animate([{transform:'translate('+(p.x-q.x)+'px,'+(p.y-q.y)+'px)'},{transform:'none'}],{duration:D,easing:ease})},at=x=>el.querySelector(':scope>'+x);
  ride(at('.choice-no'),o.no,now.no);ride(at('.choice-text'),o.label,now.label);ride(at('.choice-copy'),o.copy,now.copy);if(!notes)at('.choice-text')?.querySelector('.choice-note')?.animate([{opacity:0},{opacity:0,offset:.3},{opacity:1}],{duration:D,easing:'ease-out'})}
 else for(const k of kids)k.animate?.([{opacity:0,transform:'translate('+dx+'px,'+dy+'px)'},{opacity:0,offset:.3},{opacity:1,transform:'none'}],{duration:D,easing:ease});
 a.onfinish=a.oncancel=()=>{box.remove();og?.remove();el.style.transition='none';el.classList.remove('choice-morphing');void el.offsetWidth;el.style.transition=''}}
// Runs right after draw, before the next paint (2026-12-12: it used to wait one frame — the card-head pin then measured the un-fitted layout and
// the head row jumped up and slid back by itself). Pins are cleared first so nothing is measured with a pin offset in it.
// The explanation beside the question (wide screens) comes in as a curtain from the right, in step with the question side narrowing — laid out
// at its final width the whole time, so nothing in it re-wraps, and it never overlaps the choices (2026-12-20 '선지가 해설 위로 올라와').
const sideWide=()=>!splitNarrow()&&typeof matchMedia==='function'&&matchMedia('(min-width:1100px) and (min-height:580px)').matches&&!document.documentElement.classList.contains('sx-folded');
// While the reveal plays, pieces glide past the edge of the card's scrolling boxes: that alone made a scrollbar flash up and vanish, on cards that need no
// scrolling at all (2026-12-22 '스크롤이 필요없는 상황인데 애니 중간에 스크롤이 떴다 사라졌다'). Until the last piece has landed those boxes may not scroll —
// sideways never, up and down only when the finished card really is taller than its box. (the text fitting waits too: it would measure the moving pieces)
const scrollBoxes=q=>[q,q.querySelector('.study-question-body')].filter(e=>e&&/auto|scroll/.test(getComputedStyle(e).overflowY)); // (on a phone only the card itself scrolls)
const freeCard=q=>{q._still=null;for(const e of [q,...q.querySelectorAll('.reveal-still')])e.classList.remove('reveal-still','reveal-long')};
function stillCard(q,run,tall){for(const e of scrollBoxes(q)){e.classList.add('reveal-still');e.classList.toggle('reveal-long',tall.includes(e))}const mine=q._still={},end=()=>{if(q._still!==mine)return;freeCard(q);q._fitText?.()};
 Promise.allSettled(run.map(a=>a.finished)).then(end);setTimeout(end,1500)}
const rad=r=>String(r||'0px').split(' ')[0];
function sideIn(q,D,ease){if(!sideWide())return false;const el=q.querySelector(':scope.has-side-answer>.answer,:scope.side-exp>.study-question-body>.sx-panel');if(!el?.animate||!el.getBoundingClientRect().width)return false;const r=rad(getComputedStyle(el).borderRadius),w=el.getBoundingClientRect().width;
 el.animate([{clipPath:'inset(0 0 0 100% round '+r+')'},{clipPath:'inset(0 0 0 0 round '+r+')'}],{duration:D,easing:ease});
 q.querySelector(':scope>.sx-split,:scope>.study-question-body>.sx-split')?.animate([{opacity:0,transform:'translateX('+w+'px)'},{opacity:1,offset:.3},{opacity:1,transform:'none'}],{duration:D,easing:ease}); // the divider rides on the curtain's edge
 for(const c of el.children)c.animate([{opacity:0},{opacity:1}],{duration:Math.round(D*.45),easing:'ease-out'});return true}
function sideOut(o,D,ease){if(!o?.node)return;const g=inertGhost(o.node);g.classList.add('reveal-ghost');Object.assign(g.style,{position:'fixed',left:o.x+'px',top:o.y+'px',width:o.w+'px',height:o.h+'px',margin:'0',zIndex:'40',pointerEvents:'none',boxSizing:'border-box',overflow:'hidden'});document.body.append(g);const r=rad(o.radius);
 const a=g.animate([{clipPath:'inset(0 0 0 0 round '+r+')'},{clipPath:'inset(0 0 0 100% round '+r+')'}],{duration:D,easing:ease,fill:'forwards'});a.onfinish=a.oncancel=()=>g.remove()}
// The frame that first lays out the revealed card is the slow one (measured 33ms with a long question): the animations' clock started inside it, so the
// first frame that moved was already ~27% along the fast-start curve — a visible '툭' (user 2026-12-20 '아직 끊기는 거 같은데'). Hold every animation
// the reveal starts at its first keyframe until that frame is on screen, then start them together.
function playReveal(f,revealed,ms){const held=heldStart(()=>playRevealNow(f,revealed,ms)),q=document.querySelector('.active-study>.study-stage>.question.flipping');if(held&&q)Promise.allSettled(held.map(a=>a.finished)).then(()=>q.classList.remove('flipping'))}
function heldStart(start){if(typeof document.getAnimations!=='function'||typeof requestAnimationFrame!=='function'){start();return null}
 const before=new Set(document.getAnimations());start();const held=document.getAnimations().filter(a=>!before.has(a)&&a.playState!=='finished');if(!held.length)return held;
 for(const a of held){try{a.pause()}catch{}}let done=false;const go=()=>{if(done)return;done=true;const now=document.timeline?.currentTime;for(const a of held){try{if(a.playState==='paused'){if(now!=null)a.startTime=now-16;else a.play()}}catch{}}}; /* already one frame in: a plain play() shows the first keyframe for one or two frames more */
 requestAnimationFrame(()=>requestAnimationFrame(go));setTimeout(go,150);return held}
// 사진이 움직이는 곡선: a photo crosses a good part of the screen, and the reveal's usual curve took a sixth of that way in its very first frame — it looked like a jump. This one starts at once but gently.
const PHOTO_CURVE=[.3,.45,.2,1],photoEase='cubic-bezier('+PHOTO_CURVE+')';
// when (0–1 of its duration) the photo's curve has covered the share p of the way
function easeTime(p){if(!(p>0))return 0;let lo=0,hi=1;for(let i=0;i<20;i++){const u=(lo+hi)/2,v=1-u;if(3*v*v*u*PHOTO_CURVE[1]+3*v*u*u*PHOTO_CURVE[3]+u*u*u<p)lo=u;else hi=u}const u=lo,v=1-u;return 3*v*v*u*PHOTO_CURVE[0]+3*v*u*u*PHOTO_CURVE[2]+u*u*u}
// 누르면 바로 (user 2026-12-26 '답 공개 버튼 누르면 공개될 때까지 약간의 딜레이가 있는 거 같은데'): the answer used to wait for the question and the photo to move first (60–190ms, then a
// slow fade: half visible ~0.25s after the press). Nothing new waits any more: the answer, the explanation and the buttons start to show in the first frame that moves, and the moves are shorter.
function playRevealNow(f,revealed,ms=320){{const q=document.querySelector('.active-study>.study-stage>.question');if(!q)return;for(const el of document.querySelectorAll('.active-study [data-pin]')){el.dataset.pin='0';el.style.transform='';el.classList.remove('stuck')}const ease=f.type==='image'?photoEase:'cubic-bezier(.22,.75,.25,1)',D=f.type==='basic'?380:340;
 // 사진 구조 맞히기 (user 2026-12-18): the photo fills the card before the answer; revealing shrinks it smoothly (FLIP from its old box) and the
 // answer rises into the freed space below; 다시 풀기 plays it backwards (the photo grows back).
 if(f.type==='image'){freeCard(q);q._fitText?.();const fr=q.querySelector('.study-question-body .zoom-frame'),img=fr?.querySelector('img'),row=q.querySelector('.img-answer-row'),D2=ms;
  // 사진 구조 맞히기 · 주관식 (2026-12-21 '해설 켜진 상태 애니가 버벅, 처음 열면 항상'): the card is laid out at its final size at once and only
  // transform / opacity / clip-path move — the photo glides and scales from its old box (FLIP), the question glides, the answer row rises in,
  // the side explanation wipes in. It used to grow the answer row's height and the side padding frame by frame, which re-laid out the card and
  // re-drew the full-size photo at a new size on every frame (the first time, at a size the browser had not decoded yet: a long stall).
  const b=q.querySelector('.study-question-body'),pan=b?.querySelector(':scope>.sx-panel');
  if(revealed&&pan)sideIn(q,D2,ease);else if(!revealed&&f.sidePad&&b&&!pan)sideOut(f.sidePanel,D2,ease);
  // The question, the photo and the answer move as one block: the answer keeps its place under the question (or under the photo's bottom edge) all the way,
  // instead of fading in where it will end while the rest is still on its way there.
  const run=[],go=(el,k,o)=>{const a=el.animate(k,{easing:ease,...o});run.push(a);return a},tall=scrollBoxes(q).filter(e=>e.scrollHeight>e.clientHeight+2),long=tall.length>0,mid=r=>r.x+r.w/2;
  const over=img&&f.shots?.[0]?carryCover(img,f.shots[0]):null,qp=q.querySelector('.study-question-body>:is(.prompt,.sq-q)'),qr=qp?.getBoundingClientRect(),n=img&&f.imgC&&!img.style.transform&&!fr.classList.contains('is-zoomed')?imgContent(img):null;let lead=null;
  // Photo, question, answer from top to bottom and no room under the question yet: the question goes up ahead of the photo (Q) and the answer, already in its final place, shows as soon as it is clear of it.
  const Q=110,rr=revealed?row?.getBoundingClientRect():null,room0=rr?Math.max(0,Math.min(...[q,b].filter(e=>e&&getComputedStyle(e).overflowY!=='visible').map(e=>e.getBoundingClientRect().top+e.clientTop+e.clientHeight))-rr.bottom):0,
    qdy=rr&&qr&&f.qbox?f.qbox.y+f.qbox.h-qr.bottom:0,packed=!!(rr&&n&&qr&&f.qbox&&!tall.length&&qr.top>=n.y+n.h-2&&qr.bottom<=rr.top+2&&qdy>room0&&f.qbox.y+f.qbox.h>rr.top);
  if(qr&&f.qbox){const dx=mid(f.qbox)-(qr.left+qr.width/2),dy=f.qbox.y-qr.top;lead={dx,dy:f.qbox.y+f.qbox.h-qr.bottom};if(Math.abs(dx)+Math.abs(dy)>=1)go(qp,[{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],{duration:packed?Q:D2})}
  if(n){const k=f.imgC.w/n.w,dx=mid(f.imgC)-mid(n),dy=f.imgC.y+f.imgC.h/2-(n.y+n.h/2);if(!lead||qr.top<n.y+n.h-2)lead={dx,dy:f.imgC.y+f.imgC.h-n.y-n.h}; /* the answer follows whatever is right above it */
   if(Math.abs(dx)+Math.abs(dy)>1||Math.abs(k-1)>.005){fr.classList.add('img-flip');const ks=[{transform:'translate('+dx+'px,'+dy+'px) scale('+k+')'},{transform:'none'}],a=go(img,ks,{duration:D2}),end=()=>fr.classList.remove('img-flip');a.finished.then(end,end);if(over)go(over,ks,{duration:D2})}}
  run.push(...carryPhotos(q,f.shots,D2,ease,1)); // the other photos of the question move the same way
  const by=lead||{dx:0,dy:0},bk=q.querySelector('.qa-back');
  // The answer photo stays where it is and is uncovered by the question photo's edge as that makes room (covered by it again on 다시 풀기): the two never lie on top of each other.
  const wipe=(r,p)=>{if(!n||!p)return null;const [from,to]=[f.imgC,n],sm=revealed?to:from,side=p.x>=sm.x+sm.w-2,low=!side&&p.y>=sm.y+sm.h-2;if(!side&&!low)return null;const end=z=>side?z.x+z.w:z.y+z.h,cut=z=>end(z)+(side?p.x:p.y)-end(sm)-(side?r.x:r.y);return[from,to].map(z=>({clipPath:side?'inset(0 0 0 '+cut(z)+'px)':'inset('+cut(z)+'px 0 0 0)'}))};
  if(revealed&&bk){const r=bk.getBoundingClientRect(),w=wipe({x:r.left,y:r.top},imgContent(bk.querySelector('img')));if(w)go(bk,w,{duration:D2});go(bk,[{opacity:0},{opacity:1}],{duration:140,easing:'ease-out'})} // together with the answer line
  if(!revealed)for(const o of f.backPics||[]){const g=new Image();g.src=o.src;g.className='reveal-ghost';g.alt='';g.setAttribute('aria-hidden','true');Object.assign(g.style,{position:'fixed',left:o.x+'px',top:o.y+'px',width:o.w+'px',height:o.h+'px',maxWidth:'none',maxHeight:'none',margin:'0',zIndex:'4',pointerEvents:'none'});document.body.append(g);const w=wipe(o,o);if(w)g.animate(w,{duration:D2,easing:ease,fill:'forwards'});const a=g.animate([{opacity:1},{opacity:0}],{duration:160,easing:'ease-out',fill:'forwards'});a.finished.then(()=>g.remove(),()=>g.remove())}
  // The answer rises with the block above it, but never from under the card's bottom edge: there its letters were cut and seemed to grow for 0.2s (19px → 36px high,
  // user 2026-12-26 '애니 중간에 답 글씨 크기가 바뀌는 거 같은데'). Under a photo there is no such room at the start: the answer stands at its final height from the first frame (sideways it goes with the block)
  // and the shrinking photo is cut at the answer's top edge, so it shows at once and nothing lies over it.
  if(revealed&&row){const dy=long?0:Math.max(by.dy,10),under=packed||n&&fr&&f.imgC.y+f.imgC.h>rr.top&&n.y+n.h<=rr.top+2&&(!f.qbox||f.qbox.y+f.qbox.h<=rr.top),room=Math.min(dy,room0),stop=dy>0?1-room/dy:0,at=(k,y)=>({transform:'translate('+by.dx*k+'px,'+y+'px)'}),
    fast={duration:130,easing:'ease-out',...(packed&&{delay:Math.round(Q*easeTime(1-Math.max(0,rr.top-qr.bottom)/qdy)),fill:'backwards'})};
   if(under){const c={clipPath:'inset(-9999px -9999px '+(fr.getBoundingClientRect().bottom-(packed?qr.top:rr.top))+'px -9999px)'};go(fr,[c,c],{duration:D2})}
   for(const el of row.children){if(under)go(el,[at(1,0),{transform:'none'}],{duration:packed?Q:D2});else go(el,[{offset:0,...at(1,room)},...(stop>0&&stop<1?[{offset:stop,...at(1-stop,room)}]:[]),{offset:1,transform:'none'}],{duration:D2});go(el,[{opacity:0},{opacity:1}],fast)}}
  const pics=revealed&&!f.imgC?b?.querySelectorAll(':scope>img,:scope>.zoom-frame')||[]:[];for(const e of pics)go(e,[{opacity:0},{opacity:1}],{duration:150,delay:40,easing:'ease-in',fill:'backwards'}); /* the answer is a photo and the question had none: it stood there at once with the question still sliding across it */
  if(!revealed&&f.imgRow?.box){const o=f.imgRow.box,g=f.imgRow.node;g.setAttribute('aria-hidden','true');g.inert=true;g.classList.add('reveal-ghost');Object.assign(g.style,{position:'fixed',left:o.x+'px',top:o.y+'px',width:o.w+'px',height:o.h+'px',margin:'0',zIndex:'5',pointerEvents:'none',boxSizing:'border-box'});document.body.append(g);
   const a=g.animate([{opacity:1,transform:'none'},{opacity:0,offset:.45},{opacity:0,transform:'translate('+(-by.dx)+'px,'+Math.max(-by.dy,10)+'px)'}],{duration:D2,easing:ease,fill:'forwards'});a.finished.then(()=>g.remove(),()=>g.remove())}
  if(run.length)stillCard(q,run,tall);
  return}
 // When the card's content doesn't fit (many choices) or is scrolled, pieces gliding across a reflowed, clipped card overlap each other and can spill out of it,
 // and animating the column width throws away the scroll position — so that case uses the calm mode too (the picked choice is held in place by holdChoice).
 q._fitText?.(); /* size the text for the new layout first: the kept (pre-grading) size can overflow the narrower column and wrongly pick the calm mode */
 let carried=false; // the photo keeps its place in the card: it moves as the picture itself — by its box, a picture smaller than the box shrank and grew back (2026-12-27)
 const scrolled=f.overflow||overflowing(q),fly=flyPhotos(q,f,revealed,400,photoEase);if(!fly&&f.type==='mcq'){if(innerWidth<=850||scrolled)carryPhotos(q,f.shots,D,photoEase);else if(carried=!!f.parts.photo&&f.shots.length>0&&shotsOf(q).length===f.shots.length)carryPhotos(q,f.shots,D,ease);else shotsOf(q).forEach((x,i)=>carryCover(x.el,f.shots[i]))}if(fly&&!revealed)for(const x of f.parts.sideans?.node.querySelectorAll('.answer-photo')||[])x.style.visibility='hidden';
 // phones / narrow windows: the page itself scrolls and the layout reflows top-to-bottom, so moving pieces around looks chaotic — keep it calm: the card settles in place and new parts ease in
 if(innerWidth<=850||scrolled){const fade=(el,from,delay,dur=200)=>el?.animate?.([{opacity:0,transform:from},{opacity:1,transform:'none'}],{duration:dur,delay,easing:ease,fill:'backwards'});
  if(f.type!=='mcq'||f.photoLayout!==!!q.querySelector('.photo-mcq-layout'))q.animate?.([{opacity:.7},{opacity:1}],{duration:150,easing:'ease-out'}); /* a 객관식 card that keeps its layout: its new parts ease in one by one — the whole card, photo and all, blinked with them */
  if(f.type==='basic'&&!revealed){ // 다시 풀기: the reveal played backwards (user 2026-12-13) — explanation, then answer leave first, the small question fades as the big one comes back, head and photo glide home
   const gone=(o,dur,delay,to)=>{if(!o?.node)return null;const g=inertGhost(o.node);g.classList.add('reveal-ghost');Object.assign(g.style,{position:'fixed',left:o.x+'px',top:o.y+'px',width:o.w+'px',height:o.h+'px',margin:'0',zIndex:'40',pointerEvents:'none',boxSizing:'border-box'});document.body.append(g);const a=g.animate([{opacity:1,transform:'none'},{opacity:0,transform:to}],{duration:dur,delay,easing:ease,fill:'both'});a.onfinish=a.oncancel=()=>g.remove();return g};
   const ans=gone(f.parts.flashans,260,90,'translateY(12px) scale(.98)');ans?.querySelector('.flash-exp')?.animate?.([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(6px)'}],{duration:180,easing:ease,fill:'forwards'});
   gone(f.prompt,240,200,'translateY(6px)');
   const slideY=(el,o)=>{if(!el?.animate||!o)return;const dy=o.y-el.getBoundingClientRect().top;if(Math.abs(dy)>1)el.animate([{transform:'translateY('+dy+'px)'},{transform:'translateY('+dy+'px)',offset:.35},{transform:'none'}],{duration:560,easing:ease})};
   slideY(q.querySelector('.study-question-body>.row.between'),f.parts.head);
   {const im=q.querySelector('.study-question-body>img'),o=f.parts.fphoto;if(im?.animate&&o){const r=im.getBoundingClientRect();if(r.width){const k=o.w/r.width,from='translate('+(o.x-r.left)+'px,'+(o.y-r.top)+'px) scale('+k+')';im.style.transformOrigin='top left';im.animate([{transform:from},{transform:from,offset:.3},{transform:'none'}],{duration:600,easing:ease})}}} // the photo grows back from its small answer-time size, after the answer has gone
   fade(q.querySelector('.prompt'),'translateY(-8px) scale(.96)',320,320);return}
  if(f.type==='basic'){ // the block re-centres when the answer comes in: the head row and photo slide from where they were (no jump), then the question, answer and explanation ease in
   const slideY=(el,o)=>{if(!el?.animate||!o)return;const dy=o.y-el.getBoundingClientRect().top;if(Math.abs(dy)>1)el.animate([{transform:'translateY('+dy+'px)'},{transform:'none'}],{duration:260,easing:ease})};
   slideY(q.querySelector('.study-question-body>.row.between'),f.parts.head);slideY(q.querySelector('.study-question-body>img'),f.parts.fphoto);
   fade(q.querySelector(revealed?'.flash-q':'.prompt'),'translateY('+(f.prompt?Math.max(-40,Math.min(40,Math.round(f.prompt.y-(q.querySelector(revealed?'.flash-q':'.prompt')?.getBoundingClientRect().top||f.prompt.y)))):6)+'px)',0,220);fade(q.querySelector('.flash-answer'),'translateY(12px)',0);fade(q.querySelector('.flash-exp'),'translateY(6px)',40)} // the question, the answer and its explanation together
  // choices still glide to their new size inside the (scrolling) column, instead of jumping (on a phone they are pushed down by the explanations under them)
  if(f.type==='mcq'&&(innerWidth<=850?f.photoLayout===!!q.querySelector('.photo-mcq-layout'):!f.photoLayout&&!q.querySelector('.photo-mcq-layout')))q.querySelectorAll('.choice[data-index]').forEach(el=>morphChoice(el,f.choices[el.dataset.index],innerWidth<=850?240:320,ease,{clamp:true}));
  const sided=f.type==='mcq'&&innerWidth>850&&(revealed&&!f.parts.sideans?sideIn(q,320,ease):(!revealed&&f.parts.sideans&&!q.querySelector(':scope>.answer')&&sideWide()?(sideOut(f.parts.sideans,320,ease),true):false));
  for(const sel of ['.answer','.mcq-edit-hint','.photo-fold']){const el=q.querySelector(sel);if(el&&!(sided&&sel==='.answer'))fade(el,'translateY(8px)',0)}
  // 다시 풀기: the old answer (and its photo) went in a single frame; it fades where it stood, cut at the card's edges
  if(!revealed&&!sided&&f.type==='mcq')for(const o of [f.parts.sideans,f.parts.bodyans])if(o?.node){const v=q.getBoundingClientRect(),low=Math.min(v.bottom,document.querySelector('.study-dock')?.getBoundingClientRect().top||innerHeight,innerHeight);if(o.y>=low||o.y+o.h<=v.top)continue;
   const g=inertGhost(o.node);g.classList.add('reveal-ghost');Object.assign(g.style,{position:'fixed',left:o.x+'px',top:o.y+'px',width:o.w+'px',height:o.h+'px',margin:'0',zIndex:'5',pointerEvents:'none',boxSizing:'border-box',clipPath:'inset('+Math.max(0,v.top-o.y)+'px 0 '+Math.max(0,o.y+o.h-low)+'px 0)'});document.body.append(g);const a=g.animate([{opacity:1},{opacity:0}],{duration:170,easing:'ease-out',fill:'forwards'});a.finished.then(()=>g.remove(),()=>g.remove())}
  if(revealed)fade(document.querySelector('.study-dock .study-feedback'),'translateY(4px)',0,140);return}
 // the columns open up (nothing cut at their edges) but keep the width their scrollbar gutter leaves: without it everything grew ~15px and snapped back at the end
 for(const e of q.querySelectorAll('.study-question-body,.photo-mcq-options,.photo-mcq-media')){const cs=getComputedStyle(e);e.style.setProperty('--flip-pad',parseFloat(cs.paddingRight)+e.offsetWidth-e.clientWidth-parseFloat(cs.borderLeftWidth)-parseFloat(cs.borderRightWidth)+'px')}
 q.classList.add('flipping');setTimeout(()=>q.classList.remove('flipping'),1500); // normally ends with the last piece (playReveal)
 const glide=(el,o,{scale=false,yOnly=false}={})=>{if(!el?.animate||!o)return;const r=el.getBoundingClientRect();if(!r.width)return;const dx=yOnly?0:o.x-r.left,dy=yOnly&&Math.abs(o.y-r.top)<4?0:o.y-r.top,sx=scale?o.w/r.width:1,sy=scale?o.h/r.height:1;if(Math.abs(dx)+Math.abs(dy)<1&&Math.abs(sx-1)<.02&&Math.abs(sy-1)<.02)return;el.style.transformOrigin='top left';el.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+sx+','+sy+')'},{transform:'none'}],{duration:D,easing:ease})};
 const ghost=(o,to,dur=300)=>{if(!o?.node)return null;const g=inertGhost(o.node);g.classList.add('reveal-ghost');Object.assign(g.style,{position:'fixed',left:o.x+'px',top:o.y+'px',width:o.w+'px',height:o.h+'px',margin:'0',zIndex:'40',pointerEvents:'none',transformOrigin:'top left',boxSizing:'border-box'});document.body.append(g);
  const end=to?{transform:'translate('+(to.left-o.x)+'px,'+(to.top-o.y)+'px) scale('+Math.max(.05,to.width/o.w)+','+Math.max(.05,to.height/o.h)+')',opacity:0}:{transform:'translateY(6px) scale(.97)',opacity:0};
  const a=g.animate([{transform:'none',opacity:1},end],{duration:to?D:dur,easing:ease,fill:'forwards'});a.onfinish=a.oncancel=()=>g.remove();return g};
 // the photo folds up into its bar: cut from below while it fades, never squeezed (the letters in it went flat)
 const foldPhoto=(o,to)=>{const g=ghost(o);if(!g)return;for(const a of g.getAnimations()){a.onfinish=a.oncancel=null;a.cancel()}g.animate([{clipPath:'inset(0 0 0 0 round 12px)',transform:'none'},{clipPath:'inset(0 0 '+Math.max(0,o.h-to.height)+'px 0 round 12px)',transform:'translateY('+(to.top-o.y)+'px)'}],{duration:D,easing:ease,fill:'forwards'});const a=g.animate([{opacity:1},{opacity:0}],{duration:90,easing:'ease-out',fill:'forwards'});a.onfinish=a.oncancel=()=>g.remove()};
 // question text: flashcards cross-fade between the big and small question along one path (block centres stay aligned); other types glide/resize
 const target=f.type==='basic'?q.querySelector(revealed?'.flash-q':'.prompt'):q.querySelector('.prompt');
 const morph=f.type==='mcq'&&!f.photoLayout&&!q.querySelector('.photo-mcq-layout')&&q.querySelector('.choice[data-index]');
 const still=morph&&f.prompt&&target&&(()=>{const r=target.getBoundingClientRect();return Math.abs(r.left-f.prompt.x)+Math.abs(r.top-f.prompt.y)+Math.abs(r.width-f.prompt.w)+Math.abs(r.height-f.prompt.h)<3&&Math.abs((parseFloat(getComputedStyle(target).fontSize)||0)-f.prompt.font)<.5})(); // same wrap, same place: leave it alone
 if((f.type==='basic'||morph&&!still)&&f.prompt&&target?.animate){const r=target.getBoundingClientRect(),font=parseFloat(getComputedStyle(target).fontSize)||1,k=f.prompt.font?font/f.prompt.font:1,mid=f.type==='basic',ox=f.prompt.x+(mid?f.prompt.w/2:0),nx=r.left+(mid?r.width/2:0),org=mid?'top center':'top left';
  const g=inertGhost(f.prompt.node);g.classList.add('reveal-ghost');Object.assign(g.style,{position:'fixed',left:f.prompt.x+'px',top:f.prompt.y+'px',width:f.prompt.w+'px',height:'auto',margin:'0',zIndex:'40',pointerEvents:'none',transformOrigin:org,overflow:'visible'});document.body.append(g);
  const late=f.type==='basic'; // flashcards: the photo leads — the question text changes size only while it travels with it, never ahead of it (user 2026-12-12)
  const ga=g.animate(late?[{transform:'none',opacity:1},{opacity:1,offset:.3},{opacity:0,offset:.62},{transform:'translate('+(nx-ox)+'px,'+(r.top-f.prompt.y)+'px) scale('+k+')',opacity:0}]:[{transform:'none',opacity:1},{opacity:0,offset:.38},{transform:'translate('+(nx-ox)+'px,'+(r.top-f.prompt.y)+'px) scale('+k+')',opacity:0}],{duration:D,easing:ease,fill:'forwards'});ga.onfinish=ga.oncancel=()=>g.remove();
  target.style.transformOrigin=org;target.animate([{transform:'translate('+(ox-nx)+'px,'+(f.prompt.y-r.top)+'px) scale('+(1/k)+')',opacity:0},{opacity:0,offset:late?.4:.22},{opacity:1,offset:late?.8:.55},{transform:'none',opacity:1}],{duration:D,easing:ease})}
 if(morph)q.querySelectorAll('.choice[data-index]').forEach(el=>morphChoice(el,f.choices[el.dataset.index],D,ease));
 else{
  // multiple choice: first the question column settles (narrows smoothly, its text and choices reflow inside it), then the explanation comes in beside it
  const body=q.querySelector('.study-question-body'),br=body?.getBoundingClientRect();
    if(!f.photoLayout&&body?.animate&&f.body&&br&&Math.abs(f.body.w-br.width)>2&&!q.querySelector('.photo-mcq-layout')){body.animate([{width:f.body.w+'px'},{width:br.width+'px'}],{duration:D-80,easing:ease})}
  else if(f.photoLayout!==!!q.querySelector('.photo-mcq-layout')){
   // photo question folding away (or, on 다시 풀기, opening again): the question and the choices change columns — they fade out where they were, then in where they belong,
   // instead of flying across the card. The curtain of the explanation cuts the leaving ones off, so they never lie over it.
   const side=revealed&&sideWide()?q.querySelector(':scope.has-side-answer>.answer')?.getBoundingClientRect():null;
   for(const o of [f.prompt,f.fold,...Object.values(f.choices)]){if(!o?.node)continue;const g=inertGhost(o.node);g.classList.add('reveal-ghost');Object.assign(g.style,{position:'fixed',left:o.x+'px',top:o.y+'px',width:o.w+'px',height:o.h+'px',margin:'0',zIndex:'40',pointerEvents:'none',boxSizing:'border-box'});document.body.append(g);
    if(side?.width){const cut=x=>'inset(0 '+(o.x+o.w-x+18)+'px 0 0)';g.animate([{clipPath:cut(side.right)},{clipPath:cut(side.left)}],{duration:D,easing:ease,fill:'forwards'})}
    const a=g.animate([{opacity:1},{opacity:0}],{duration:80,easing:'ease-out',fill:'forwards'});a.onfinish=a.oncancel=()=>g.remove()}
   target?.animate?.([{opacity:0},{opacity:1}],{duration:130,delay:40,easing:'ease-out',fill:'backwards'});
   q.querySelectorAll('.choice[data-index]').forEach((el,k)=>el.animate?.([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:170,delay:40+k*8,easing:ease,fill:'backwards'}))}
  else{const slide=el=>{const o=el===target?f.prompt:f.choices[el.dataset.index];if(!o||!el.animate)return;const r=el.getBoundingClientRect(),dx=o.x-r.left,dy=o.y-r.top;if(Math.abs(dx)+Math.abs(dy)>1)el.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],{duration:D,easing:ease})};if(target)slide(target);q.querySelectorAll('.choice[data-index]').forEach(slide)}}
 const fade=(el,from,delay)=>el?.animate?.([{opacity:0,transform:from},{opacity:1,transform:'none'}],{duration:200,delay,easing:ease,fill:'backwards'});
 const sided=f.type==='mcq'&&(revealed&&!f.parts.sideans?sideIn(q,D,ease):!revealed&&f.parts.sideans&&!q.querySelector(':scope>.answer')&&sideWide()?(sideOut(f.parts.sideans,D,ease),true):false);
 const ENTER={flashans:['translateY(14px) scale(.98)',40],sideans:['translateX(24px)',0],bodyans:['translateY(8px)',0],hint:['translateY(-4px)',0],count:['translateY(-4px)',0],labs:['translateY(-4px)',0],photo:['scale(.96)',40],fphoto:['scale(.96)',20]};
 for(const [k,sel] of REVEAL_PARTS){if(sided&&k==='sideans')continue;const o=f.parts[k],found=q.querySelector(sel),el=found&&!found.closest('details:not([open])')&&found.getBoundingClientRect().width?found:null; // hidden (e.g. inside the closed photo fold) counts as gone
  if(k==='photo'&&(fly||carried))continue;
  if(o&&k==='photo'&&!el){const fold=q.querySelector('.photo-fold:not([open]) summary');if(fold){foldPhoto(o,fold.getBoundingClientRect());continue}}
  if(!o&&el&&k==='photo'&&f.fold){const r=el.getBoundingClientRect(),cut=Math.max(0,r.height-f.fold.h),from={clipPath:'inset(0 0 '+cut+'px 0 round 12px)',transform:'translateY('+(f.fold.y-r.top)+'px)'};el.animate?.([from,{clipPath:'inset(0 0 0 0 round 12px)',transform:'none'}],{duration:D,easing:ease});el.animate?.([{opacity:0},{opacity:0,offset:.2},{opacity:1,offset:.6},{opacity:1}],{duration:D});continue}
  if(o&&el)glide(el,o,{scale:k==='photo'||k==='fphoto',yOnly:k==='head'});else if(o)ghost(o);else if(el&&ENTER[k]){if(ENTER[k][0]==='grow'){const h=el.getBoundingClientRect().height;el.animate?.([{height:'0px',opacity:0,overflow:'hidden'},{height:h+'px',opacity:1,overflow:'hidden'}],{duration:280,easing:ease})}else fade(el,...ENTER[k])}}
 if(f.type==='basic'&&revealed)fade(q.querySelector('.flash-exp'),'translateY(6px)',70); // the explanation right after its answer
 fade(q.querySelector('.photo-fold'),'translateY(-4px)',f.parts.photo?60:0);if(revealed)fade(document.querySelector('.study-dock .study-feedback'),'translateY(6px)',0)}}
export async function studyAction(ctx,d,b,e){
 const s=ctx.session,c=current(ctx),a=d.action;if(!s||!a.startsWith('study-')&&!a.startsWith('cloze-')||a==='study-due')return false; // 오늘 복습 계속: app.mjs starts the next run
 // 자동 이동: the second click of a double click lands on a choice of the card that has only just come in under the pointer — it must not answer a card nobody has read.
 // Only a pointer on a choice within 0.3s of an automatic move: a choice tapped right after pressing 다음 still counts (2026-12-22), keys are aimed, and 정답 보기 right after 암기 완료 is how cards are flipped through.
 if(e&&!e.key&&a==='study-choice'&&arrived?.auto&&arrived.s===s&&arrived.i===s.i&&performance.now()-arrived.t<300)return true;
 // phone: the card is on its way out (a slide takes ~0.36s). A second tap on it un-answered it, so the move had nothing to move on from and the card stayed off screen — a blank page (2026-12-24).
 // Taps on the leaving card do nothing; 정답 보기 is meant for the card coming in, so it waits for it.
 if(sliding||slidePending){
  if(['study-choice','study-rate','study-retry-card','cloze-one'].includes(a))return true;
  if(['study-submit','study-reveal','cloze-all'].includes(a)){if(waitingTaps.has(a))return true;waitingTaps.add(a);try{while(sliding||slidePending)await new Promise(ok=>setTimeout(ok,8))}finally{waitingTaps.delete(a)}return ctx.session===s&&ctx.route==='study'?studyAction(ctx,d,b,e):true}}
 // the step past the last card grades the exam: with empty answers left it asks first (every way there: button, key, ›, swipe, 자동 이동)
 if(!s.busy&&!d.sure&&(a==='study-skip'||a==='study-next'&&s.rating)){const empty=examEnd(ctx,s);
  if(empty&&a==='study-skip'&&justArrived(s)){arrived.t=performance.now();return true} // still tapping
  if(empty?.length&&empty.some(i=>!limitOf(ctx.state,s)||!s.late?.includes(s.ids[i]))/* questions whose time is up cannot be filled in any more: nothing to ask about */){cancelAuto();const first=empty.find(i=>!limitOf(ctx.state,s)||!s.late?.includes(s.ids[i])),at=c?.id,shown=empty.slice(0,12).map(i=>i+1).join(', ')+(empty.length>12?' …':'')+'번',pick=await ctx.ask('채점할까요?','<p>안 푼 문제 '+empty.length+'개 ('+shown+')</p>',{ok:'첫 빈 문제로',discard:'그대로 채점'});
   if(!pick||ctx.session!==s||ctx.route!=='study'||current(ctx)?.id!==at)return true;
   return studyAction(ctx,pick===true?{action:'study-jump',index:first,resume:'1'}:{action:a,sure:'1'})}}
 if(a==='study-exit'&&!s.busy&&(!await leaveExam(ctx)||ctx.session!==s))return true;
 if(a==='study-choice'&&lateFor(ctx,s,c)){ctx.toast('시간이 끝난 문제라 답을 바꿀 수 없어요.');return true}
 if(['study-share','study-edit','study-delete'].includes(a)&&b?.closest?.('.study-options')){ctx.studyOptsOpen=false;document.querySelector('.active-study')?.classList.remove('opts-open');document.querySelector('.study-opts-toggle')?.setAttribute('aria-expanded','false')} // a card action from the 三 bar folds the bar
 if((a==='study-next'||a==='study-skip'||a==='study-prev')&&!d.hold&&b?.closest?.('.study-arrow')&&ctx.swipeTo&&innerWidth<=850&&motionOK()&&await ctx.swipeTo(a==='study-prev'?-1:1,a))return true; // taps in a row queue up and each plays its slide
 if(s.busy){ // still finishing the last step: moving on / rating waits its turn instead of being dropped (user 2026-12-13 '연속으로 잘 안 눌러져')
  if(!d.hold&&['study-next','study-skip','study-prev','study-rate','study-exit','study-jump','study-resume','study-strip'].includes(a)&&waitingActions<1){waitingActions++;try{await whenIdle(s)}finally{waitingActions--}return ctx.session===s&&ctx.route==='study'?studyAction(ctx,d,b,e):true}
  // the next card is on screen while the move to it is still being saved: a choice or 정답 보기 tapped right then was lost (in 시험 모드 the question ended up 미응답). It waits too —
  // only behind a move, once per button and only for the card it was tapped on, so a double tap never counts twice (2026-12-22)
  const tap=a+':'+(d.index??'');if(!d.hold&&MOVES.includes(busyWith)&&['study-choice','study-submit','study-reveal'].includes(a)&&!waitingTaps.has(tap)){const id=c?.id;waitingTaps.add(tap);try{await whenIdle(s)}finally{waitingTaps.delete(tap)}return ctx.session===s&&ctx.route==='study'&&current(ctx)?.id===id?studyAction(ctx,d,b,e):true}
  return true}
 const choiceAnchor=a==='study-choice'?choiceTop(d.index):null; // the picked choice stays where it was on screen, even when grading re-lays the card out
 const flipFrom=['study-reveal','study-submit','study-choice','study-retry-card'].includes(a)?revealSnapshot(c,s):null; // where the question/choices were, so revealing can glide them to their new places
 const blanksFrom=c?.type==='cloze'&&a.startsWith('cloze-')&&motionOK()?blankSnapshot():null;
 if(a==='study-copy-missed'){const ids=s.ids.filter(x=>s.results[x]==='missed'),cards=ids.map(x=>cardById(ctx.state,x)).filter(Boolean);if(!cards.length){ctx.toast('오답이 없어요.');return true}const text=missedText(ctx.state,cards);if(copyNow(text))ctx.toast('오답 '+cards.length+'장을 복사했어요.');else copyText(text).then(ok=>ctx.toast(ok?'오답 '+cards.length+'장을 복사했어요.':'복사하지 못했어요.'));return true} // AI 묻기·AI 선택은 없앰 (user 2026-12-13): 오답은 복사만
 if(a==='study-exp-toggle'){const q=document.querySelector('.active-study>.study-stage>.question'),open=!(q?._expTo??q?.classList.contains('exp-open'));ctx.expOpenCard=open?current(ctx)?.id:null;if(q)expFold(q,open);return true} // phone: a long explanation is folded so the card fits; this opens it (2026-12-12)
 if(a==='study-mcq-pick'||a==='study-mcq-custom')return false; // the app opens the 보기 개수 box
 if(a==='study-type-toggle'){const on=!typeBox();try{localStorage.setItem('dc-type-answer',on?'1':'0')}catch{}if(!on)s.answer='';const from=c&&!s.submitted?revealSnapshot(c,s):null;ctx.draw();if(from?.type==='image'){playReveal(from,false,180);if(on)document.querySelector('#studyAnswer')?.animate?.([{opacity:0},{opacity:1}],{duration:120,delay:60,easing:'ease-out',fill:'backwards'})}if(on)requestAnimationFrame(()=>document.querySelector('#studyAnswer')?.focus());return true}
 if(a==='study-opts'){ctx.studyOptsOpen=!ctx.studyOptsOpen;const root=document.querySelector('.active-study'),bar=root?.querySelector(':scope>.study-options'),open=ctx.studyOptsOpen;document.querySelector('.study-opts-toggle')?.setAttribute('aria-expanded',String(open));
  // closing keeps the bar's own look until it has folded up (it used to drop its styles first and flash at the top, user 2026-12-19)
  if(open)placeOpts();if(!bar||!motionOK()){root?.classList.toggle('opts-open',open);return true}bar.getAnimations().forEach(x=>x.cancel());
  if(open){root.classList.add('opts-open');bar.animate([{clipPath:'inset(0 0 100% 0 round 14px)',opacity:.6},{clipPath:'inset(0 0 0 0 round 14px)',opacity:1}],{duration:190,easing:'cubic-bezier(.2,.8,.2,1)'});[...bar.children].forEach((el,k)=>el.animate([{opacity:0,transform:'translateY(-4px)'},{opacity:1,transform:'none'}],{duration:150,delay:k*12,fill:'backwards',easing:'ease-out'}));return true}
  bar.animate([{clipPath:'inset(0 0 0 0 round 14px)',opacity:1},{clipPath:'inset(0 0 100% 0 round 14px)',opacity:.5}],{duration:180,easing:'cubic-bezier(.4,0,.6,1)',fill:'forwards'}).finished.then(x=>{if(!ctx.studyOptsOpen)document.querySelector('.active-study')?.classList.remove('opts-open');x.cancel()},()=>{});return true} // phone: the study switches live behind 三 (user 2026-12-12)
 if(a==='study-zoom-stem'){openStemViewer(Number(d.index)||0);return true}
 if(a==='study-batch-only'){const root=document.querySelector('.batch-review'),only=batchOnly.get(s)===d.only?'':d.only;batchOnly.set(s,only);for(const k of ['wrong','blank'])root?.classList.toggle('only-'+k,only===k);for(const x of root?.querySelectorAll('.batch-pick')||[])x.setAttribute('aria-pressed',String(x.dataset.only===only));return true} // no redraw: rows and questions are only hidden
 if(a==='study-side-fold'){sideFold();return true} // 해설 접기·펼치기 beside the question (bar chevron / F) — remembered on this device
 if(a==='study-share'){await shareCard(ctx,storedCard(ctx)||c);return true}
 if(a==='study-zoom'){const list=[];s.choices.forEach((o,i)=>(c?.optionMedia?.[o.index]||[]).forEach((ref,k)=>list.push({src:mediaUrl(ctx.state,ref),label:'선지 '+(i+1)+(s.choices[i]?.label&&!choiceMarkerOnly(s.choices[i].label)?' · '+s.choices[i].label:''),key:o.index+':'+k})));const at=Math.max(0,list.findIndex(x=>x.key===d.index+':'+(d.k||0)));openImageViewer(list,at);return true} // view only: no grading
 if(a==='study-copy-choice'){const o=s.choices.find(x=>String(x.index)===String(d.index)),text=String(o?.label??c?.options?.[Number(d.index)]??'').trim();if(text&&await copyText(text)){b?.classList.add('copied');setTimeout(()=>b?.classList.remove('copied'),900);ctx.toast('선지를 복사했어요')}else ctx.toast('복사하지 못했어요');return true} // copy only: no grading, no redraw
 if(a==='study-photo-fold'){const det=b?.closest('details'),body=det?.querySelector('.photo-fold-body');if(!det)return true;const opening=!det.open;s.photoOpen=opening;
  // open/close smoothly instead of the native jump (no redraw)
  if(!motionOK()||!body?.animate)return true;e?.preventDefault?.();
  if(opening){det.open=true;const h=body.scrollHeight;body.animate([{height:'0px',opacity:0,overflow:'hidden'},{height:h+'px',opacity:1,overflow:'hidden'}],{duration:280,easing:'cubic-bezier(.2,.8,.2,1)'})}
  else{const h=body.offsetHeight,an=body.animate([{height:h+'px',opacity:1,overflow:'hidden'},{height:'0px',opacity:0,overflow:'hidden'}],{duration:220,easing:'cubic-bezier(.4,0,.6,1)'});an.onfinish=()=>{det.open=false}}
  return true}
 if(a==='study-jump-open'||a==='study-jump-close'){if(jumpMoving)return true;cancelAuto();const opening=a==='study-jump-open',cells=stripCells().filter(x=>x.offsetParent); // phone hides the strip: just open the list
  // the strip's squares unfold sideways into the card list (and fold back into the strip on closing)
  if(cells.length&&motionOK()){jumpMoving=true;const done=()=>{jumpMoving=false};
   // not awaited: the app ignores taps while an action is still running, and the list must be usable at once
   if(opening){done();s.jumpOpen=true;s.jumpEnter=false;showJump(ctx,s);unfoldStrip(cells).catch(()=>{})}
   else foldStrip(cells).catch(()=>{}).finally(()=>{done();if(ctx.session===s&&s.jumpOpen){s.jumpOpen=false;s.jumpQuery='';showJump(ctx,s);document.querySelector('.study-jump-open')?.focus({preventScroll:true})}});return true}
  else{s.jumpOpen=opening;s.jumpEnter=s.jumpOpen;if(!s.jumpOpen)s.jumpQuery='';showJump(ctx,s);s.jumpEnter=false}
  if(!s.jumpOpen)document.querySelector('.study-jump-open')?.focus({preventScroll:true});return true}
 cancelAuto();const previous=copySession(s);s.busy=true;busyWith=a;let rated=null,paint=true,painted=false,autoSlide=null;
 const paintNow=()=>{painted=true;if(ctx.session!==s||ctx.route!=='study')return;ctx.draw();if(choiceAnchor!=null){if(innerWidth<=850)showAllChoices();else holdChoice(d.index,choiceAnchor)}if(flipFrom&&!!s.submitted!==flipFrom.submitted&&current(ctx)?.id===flipFrom.id)playReveal(flipFrom,!!s.submitted);if(blanksFrom&&current(ctx)?.id===c.id){document.querySelector('.active-study>.study-stage>.question')?._fitText?.();playBlanks(blanksFrom);if(motionOK())carryPhotos(document.querySelector('.active-study>.study-stage>.question'),blanksFrom._shots,260,'cubic-bezier(.2,.8,.2,1)')} /* same frame as the draw (text sized first): waiting a frame painted the new layout bare once — the flicker */if(rated)scheduleAuto(ctx,rated,s.ratingTrigger);if(['study-next','study-skip','study-prev','study-delete','study-jump','study-resume','study-strip'].includes(a))window.scrollTo(0,0)};
 try{
  if(a==='study-exit'){ // leave at once, save behind: waiting for the save (whole library to IndexedDB) first held the 돌아가기 tap ~0.3s (user 2026-12-18 '돌아가기 렉')
   const saving=persist(ctx,{draw:false,later:300});s.clock=0;ctx.session=null;const to=['favorites','timer'].includes(s.returnRoute)?s.returnRoute:'home';ctx.go(to); // the tiles already show the place being saved
   saving.catch(err=>{ctx.fail?.(err);if(ctx.route===to&&!ctx.session)ctx.draw()});return true}
  if(a==='study-restart'){let cards=s.ids.map(id=>cardById(ctx.state,id)).filter(Boolean);if(s.random)cards=mixed(ctx,cards,s.ids);await startStudy(ctx,cards,!s.mode||s.mode==='continue'?'restart':s.mode,s.deckId,{preserveOrder:true,restart:true,random:!!s.random,folderId:s.folderId||null});return true} // 'continue' would skip every card already rated: the run ended after one card
  // finished screen (deck): every card the deck has marked 다시 보기, and 'reset the deck's study record, then start over' (user 2026-12-11; replaces 처음부터 다시 보기)
  if(a==='study-deck-continue'){if(s.deckId)await startDeckStudy(ctx,s.deckId,'continue');return true}
  if(a==='study-deck-missed'){if(s.deckId)await startDeckStudy(ctx,s.deckId,'missed');return true}
  if(a==='study-folder-continue'||a==='study-folder-missed'){if(s.folderId)await startFolderStudy(ctx,s.folderId,a==='study-folder-missed'?'missed':'continue');return true} // finished screen of a folder session
  if(a==='study-reset-restart'){const deckId=s.deckId;if(!deckId)return true;s.busy=false;if(!await ctx.confirm('학습 기록 초기화하고 처음부터','이 덱의 학습 기록(암기 완료·다시 보기)을 지우고 첫 카드부터 다시 학습해요. 카드와 순서, 오답 통계의 틀린 횟수는 그대로예요.','초기화 후 시작'))return true;
   const b=await ctx.mutate(st=>resetDeck(st,deckId),{render:false});await startDeckStudy(ctx,deckId,'continue');
   ctx.toast('학습 기록을 초기화하고 처음부터 시작해요.',()=>ctx.mutate(st=>{const ids=new Set(st.cards.filter(c=>c.deckId===deckId).map(c=>c.id));for(const [k,v] of Object.entries(b?.ratings||{}))if(ids.has(k)&&!st.ratings[k])st.ratings[k]=v;for(const e of b?.events||[])if(ids.has(e.id))st.events.push(e)}));return true}
  if(a==='study-retry'){await startStudy(ctx,ctx.state.cards.filter(x=>s.results[x.id]==='missed'),s.mode==='due'?'due':'missed',s.deckId,{folderId:s.folderId||null});return true}
  if(a==='study-batch-done'){s.batchSeen=true;await persist(ctx,{draw:false});ctx.draw();window.scrollTo(0,0);return true}
  if(a==='study-batch-review'){s.batchSeen=false;await persist(ctx,{draw:false});ctx.draw();window.scrollTo(0,0);return true}
  if(a==='study-batch-fix'){ // 맞은 걸로 ⇄ 되돌리기: the same record gets the other rating (no new event, points stay as they were)
   const cid=s.batchReview?.[Number(d.index)],card=studyCard(ctx.state,cardById(ctx.state,cid)),at=s.attempts[cid],was=s.results[cid],r=was==='known'?'missed':'known';if(!card||card.type==='mcq'||!at?.submitted||!was||r==='missed'&&examRight(card,at))return true;
   s.results[cid]=r;at.rating=r;ctx.draw();document.querySelector('#batch-item-'+Number(d.index)+' .bi-fix')?.focus({preventScroll:true});
   await ctx.mutate(state=>{if(!state.cards.some(x=>x.id===cid))return;state.ratings[cid]=r;for(let i=state.events.length-1;i>=0;i--){const ev=state.events[i];if(ev.id===cid&&ev.attemptId===at.attemptId){ev.rating=r;break}}
    const saved=s.deckId&&state.settings.sessions?.[s.deckId];if(saved?.attempts?.[cid]?.attemptId===at.attemptId)state.settings.sessions[s.deckId]={...saved,results:{...saved.results,[cid]:r},attempts:{...saved.attempts,[cid]:{...saved.attempts[cid],rating:r}}}},{render:false});return true}
  if(a==='study-batch-goto'){const item=document.getElementById('batch-item-'+d.index),head=document.querySelector('.batch-head');if(item){if(head)item.style.scrollMarginTop=(parseFloat(getComputedStyle(head).top)||0)+head.offsetHeight+12-(parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)||0)+'px'; /* clear of the title row that stays on top (its height depends on the deck name) */item.scrollIntoView({behavior:'smooth',block:'start'})}return true}
  if(!c)return true;
  switch(a){
  case'study-edit':await quickEdit(ctx,s,storedCard(ctx)||c);if(ctx.session===s&&ctx.route==='study')ctx.draw();return true;
  case'study-delete':{
   // Confirm first; the card goes to the trash and the toast still offers an immediate undo.
   if(!await ctx.confirm('카드를 삭제할까요?','이 카드를 휴지통으로 옮겨요. 휴지통에서 다시 복구할 수 있어요.','휴지통으로')||ctx.session!==s||current(ctx)?.id!==c.id)return true;
   await settleSaves().catch(()=>{});const pos=s.i,cid=c.id;let entry=null;
   // Copies of this card in other decks (or its original): ask, like edits do, whether to delete them too.
   const delPlan=linkedDeletePlan(ctx.state,[cid],c.deckId,[],{includeShared:!!ctx.sharedDrive?.isAdmin}),delDecks=delPlan.length?await ctx.chooseLinkedDecks(delPlan,c.deckId,deckFor(ctx)?.name,{mode:'delete'}):[];if(delDecks===null||ctx.session!==s||current(ctx)?.id!==cid)return true;
   await ctx.mutate(state=>{entry=trashItems(state,[{kind:'card',id:cid},...linkedDeleteIds(state,delPlan,delDecks).map(id=>({kind:'card',id}))])},{render:false,linked:linkedAnswer([],[],delPlan,delDecks)});
   if(s.ids[s.i]===cid)capture(s);const exam=!!batchOf(ctx.state,c)&&!s.batchGraded,had={result:s.results[cid],attempt:s.attempts[cid]};
   const away=resumeIndex(s)>=0,was=s.furthest;keepIds(s,s.ids.filter((_,i)=>i!==pos));delete s.results[cid];delete s.attempts[cid];s.visited.delete(cid);if(exam&&s.ids.length&&s.i>=s.ids.length)s.i=s.ids.length-1; /* deleting the last question is not handing the exam in */s.jumping=away;prepare(ctx);delete s.jumping;
   ctx.toast('카드를 휴지통으로 옮겼어요.',async()=>{
    const here=ctx.session===s&&ctx.route==='study'&&!s.busy&&!s.ids.includes(cid);
    await ctx.mutate(state=>{restore(state,entry.id)},{render:!here});
    if(!here||ctx.session!==s)return;
    cancelAuto();capture(s);const at=Math.min(pos,s.ids.length);if(Number.isInteger(s.furthest)&&(at<s.furthest||at===s.furthest&&away&&pos!==was||at===s.ids.length&&!away&&was===pos))s.furthest=Math.min(s.furthest+1,s.ids.length);s.ids.splice(at,0,cid);s.i=at;s.jumping=true;if(had.result)s.results[cid]=had.result;if(had.attempt)s.attempts[cid]=had.attempt;if(exam&&!s.batchReview?.length)s.batchGraded=false;prepare(ctx);delete s.jumping;if(!s.clock)s.clock=Date.now();
    await persist(ctx);window.scrollTo(0,0)
   });
   break
  }
  case'study-reveal':if(c.type!=='mcq'||s.submitted||batchOf(ctx.state,c))return true;s.submitted=true;s.rating='';break;
  case'study-choice':{
   if(c.type!=='mcq')return true;arrived=null;
   const index=Number(d.index),needed=answerIndices(c).length,before=selection(s);
   if(!Number.isInteger(index)||index<0||index>=c.options.length)return true;
   const next=needed===1?[index]:before.includes(index)?before.filter(i=>i!==index):before.length<needed?[...before,index]:before;
   if(next.length===before.length&&next.every((v,i)=>v===before[i]))return true;
   if(batchOf(ctx.state,c)){s.selectedIndices=next;s.selected=next[0]??-1;s.submitted=false;s.rating='';break} // 일괄: just remember the choice
   s.selectedIndices=next;s.selected=next[0]??-1;s.submitted=next.length===needed;
   if(s.submitted)rated=grade(c,next)?'known':'missed';else s.rating='';
   // Partial revisions retain the last completed result until the answer is complete again.
   break
  }
  case'study-submit':if(batchOf(ctx.state,c)&&!s.submitted)return true; // 시험 모드: answers are shown only after the end-of-session grading
   if(s.submitted||c.type==='mcq'&&selection(s).length!==answerIndices(c).length)return true;s.answer=$('#studyAnswer')?.value??s.answer;s.submitted=true;if(c.type==='mcq'||['text','image'].includes(c.type)&&String(s.answer||'').trim())rated=grade(c,c.type==='mcq'?selection(s):s.answer)?'known':'missed';else if(c.type==='basic'&&String(s.answer||'').trim())rated=examRight(c,{answer:s.answer})?'known':'missed';break; // 학습 모드 주관식/사진: no input — reveal, then 다시 보기/암기 완료 (user 2026-12-18)
  case'cloze-one':if(batchOf(ctx.state,c)&&!s.submitted)return true;{const i=Number(d.index);s.opened=s.opened.includes(i)?s.opened.filter(x=>x!==i):[...s.opened,i];break}
  case'cloze-all':if(batchOf(ctx.state,c)&&!s.submitted)return true;{const n=cloze(ctx,c).count;s.opened=s.opened.length===n?[]:Array.from({length:n},(_,i)=>i);break}
  case'study-rate':if(!['known','missed'].includes(d.rating))return true;rated=d.rating;break;
  case'study-next':if(!s.rating)return true;stepTo(ctx,s,nextIndex(ctx,s));break;
  case'study-skip':stepTo(ctx,s,nextIndex(ctx,s));break;
  case'study-resume':{const i=resumeIndex(s);if(i<0)return true;s.jumpOpen=false;stepTo(ctx,s,i);break}
  case'study-strip':
  case'study-jump':{const i=Number(d.index);s.jumpOpen=false;s.jumpQuery='';if(!Number.isInteger(i)||i<0||i>=s.ids.length||i===s.i)break;capture(s);s.i=i;s.jumping=!d.resume;prepare(ctx);delete s.jumping;break}
  case'study-prev':if(s.i)stepTo(ctx,s,s.i-1);break;
  case'study-retry-card':{if(!['mcq','basic','text','image'].includes(c?.type)||!s.submitted)break;delete s.attempts[c.id];if(s.late)s.late=s.late.filter(x=>x!==c.id);Object.assign(s,{submitted:false,answer:'',selected:-1,selectedIndices:[],opened:[],rating:'',ratingTrigger:'',attemptId:id(),choices:c.type==='mcq'?choiceOrder(c,effectivePrefs(ctx).shuffleChoices):s.choices});break} // clean slate for this question; the next answer is graded and recorded again
  default:paint=false
  }
  if(['study-rate','study-choice','study-submit','study-reveal','cloze-one','cloze-all'].includes(a))answeredNow.set(s,c.id);
  if(rated){s.rating=rated;s.ratingTrigger=a==='study-rate'?'memorized':'correct';s.results[c.id]=rated}else if(!s.rating)s.ratingTrigger=''
  if(s.i!==previous.i)arrived={s,i:s.i,t:performance.now(),auto:!!d.auto};
  if(s.complete)await settleSaves(); // the finished screen counts from the saved record
  if(s.complete&&!s.batchGraded)await gradeBatch(ctx,s);
  // Paint first, save after: saving copies and writes the whole library (photos included) and on an iPhone that took long enough to show as a pause
  // between the swipe/tap and the new card (user 2026-12-13 '약간의 로딩 같은 게'). The session already holds the result, so the screen is right before the save ends.
  if(paint&&!s.complete&&!((rated==='known'||rated==='missed'&&s.ratingTrigger==='memorized')&&!document.hidden&&autoAdvanceFor(ctx.state,s.ratingTrigger))){paintNow();if(!document.hidden)await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)))} // let the new card reach the screen before the save's heavy copy runs
  const advance=paint&&!s.complete&&(rated==='known'||rated==='missed'&&s.ratingTrigger==='memorized')&&!document.hidden&&autoAdvanceFor(ctx.state,s.ratingTrigger);
  const lazy=!rated&&!s.complete&&(d.hold||['study-next','study-skip','study-prev','study-jump','study-resume','study-strip'].includes(a));
  if(advance){const last=nextIndex(ctx,s)>=s.ids.length;persistLater(ctx,{rating:rated,draw:false,keep:true,hold:!last,later:last?0:420});if(ctx.swipeTo&&innerWidth<=850&&motionOK()){cancelAuto();autoSlide=ctx.swipeTo(1,'study-next')}} // 다시 보기/암기 완료: the record is saved while the card already slides on, exactly like ›
  else if(lazy){const cur=current(ctx);if(cur){s.visited.add(cur.id);pendingSeen.add(cur.id)}saveSoon(ctx)} // just moving between cards: the position is saved a moment later, once — so cards can be flipped through back to back
  // 정답 공개·선지 선택·빈칸: the save (a copy of the library) used to start ~35ms after the tap, on the first frames of the reveal — an 85–130ms pause on a phone
  // (2026-12-23). It waits like 암기 완료's does and is not awaited (busy would hold the next tap); leaving study or hiding the app still saves at once.
  else if(!s.complete&&['study-reveal','study-choice','study-submit','study-retry-card','cloze-one','cloze-all'].includes(a)){ /* 다시 풀기 too (2026-12-27 '다시 풀기 누를 때 렉'): it alone still wrote the whole library at the press, with every answer that was waiting, and set off a cloud save */if(rated)persistLater(ctx,{rating:rated,draw:false,keep:true,hold:true,later:420});else{const cur=current(ctx);if(cur){s.visited.add(cur.id);pendingSeen.add(cur.id)}saveSoon(ctx)}}
  else await persist(ctx,{rating:rated,draw:false});if(s.complete)s.clock=0;
 }catch(err){if(ctx.session===s){for(const k of ['batchGraded','batchReview','batchSeen'])if(!(k in previous))delete s[k]; /* the exam was not graded after all: left set, the next try skipped grading and showed 0% */Object.assign(s,previous,{visited:new Set(previous.visited),clock:Date.now()});ctx.draw()}throw err}finally{s.busy=false;for(const r of idleWaiters.splice(0))r();setTimeout(()=>flushKey(ctx),0)}
 if(ctx.session===s&&ctx.route==='study'&&paint){
  // Auto-advance: go straight to the next card — no flash of the graded state or the 다시 보기/암기 완료 buttons.
  if((rated==='known'||rated==='missed'&&s.ratingTrigger==='memorized')&&!document.hidden&&autoAdvanceFor(ctx.state,s.ratingTrigger)){cancelAuto();if(autoSlide)await autoSlide;else await studyAction(ctx,{action:'study-next',auto:'1'}); /* the same turn as › (animateView) */return true}
  if(!painted)paintNow()}
 return true
}

export function examInput(ctx,x){const s=ctx.session;if(!s)return false;if(x.dataset?.card&&x.dataset.card!==s.ids[s.i])return true; // Enter moves on first and the box it left fires `change` late: that text is not the next card's answer
 answeredNow.set(s,s.ids[s.i]);
 if(x.id==='studyAnswer')s.answer=x.value;else if(x.classList?.contains('cloze-input')){(s.blanks||(s.blanks=[]))[Number(x.dataset.blank)]=x.value}else return false;
 if(s.deckId&&!ctx.sandbox)saveSoon(ctx); // what is being typed is kept too
 const c=current(ctx),b=document.querySelector('.study-batch-next');if(c&&b&&batchOf(ctx.state,c)){arrived=null;const on=examGiven(c,s),end=!!examEnd(ctx,s);b.classList.toggle('primary',on||end);const l=b.querySelector('.study-button-label');if(l)l.textContent=end?'채점하기':on?'다음 카드 →':'건너뛰기 →'}return true}
export async function studyChange(ctx,x){
 const s=ctx.session;if(s&&(x.id==='studyAnswer'||x.classList?.contains('cloze-input'))){examInput(ctx,x);return true}
 // 랜덤 순서 mid-study: the card on screen stays; only the cards after it are shuffled (or put back in deck order).
 // If this card is left unanswered and study is resumed later, it is shuffled in too (s.randomToggleCard, used by startDeckStudy).
 if(x.dataset.prefScope==='study-session'&&x.dataset.pref==='random'){ // a folder / 즐겨찾기 session: shuffle (or restore) the cards after the one on screen; remembered for the next folder study
  const value=x.checked;if(ctx.locked||!s||s.busy){x.checked=!value;return true}
  cancelAuto();capture(s);s.baseOrder??=[...s.ids];const to=Math.max(s.i,Math.min(s.furthest??s.i,s.ids.length-1))+1,head=s.ids.slice(0,to),rest=s.ids.slice(to); // looking back: what was studied keeps its place
 
  if(value)rest.splice(0,rest.length,...mixed(ctx,rest,head));else{const pos=new Map(s.baseOrder.map((id,k)=>[id,k]));rest.sort((a,b)=>(pos.get(a)??0)-(pos.get(b)??0))}
  s.ids=[...head,...rest];s.random=value;
  try{await ctx.mutate(state=>{state.settings.sessionRandom=value},{render:false})}catch(err){x.checked=!value;throw err}
  await persist(ctx,{draw:false});if(ctx.session===s&&ctx.route==='study')ctx.draw();ctx.toast(value?'다음 카드부터 랜덤으로 나와요.':'다음 카드부터 원래 순서로 나와요.');return true
 }
 if(x.dataset.prefScope==='study-deck'&&x.dataset.pref==='random'){
  const deck=deckFor(ctx),value=x.checked;if(ctx.locked||!s||s.busy||!deck){x.checked=!value;return true}
  cancelAuto();capture(s);const to=Math.max(s.i,Math.min(s.furthest??s.i,s.ids.length-1))+1,head=s.ids.slice(0,to),rest=s.ids.slice(to);
  if(value)rest.splice(0,rest.length,...mixed(ctx,rest,head));
  else{const pos=new Map(ctx.state.cards.map((c,k)=>[c.id,k]));rest.sort((a,b)=>(pos.get(a)??0)-(pos.get(b)??0))}
  s.ids=[...head,...rest];
  // back to in-order: every card returns to its deck number, the one on screen stays on screen
  if(!value&&(!s.mode||s.mode==='continue')){const cur=s.ids[s.i],ids=ctx.state.cards.filter(c=>c.deckId===deck.id).map(c=>c.id);if(ids.includes(cur)&&ids.length>=s.ids.length){const away=resumeIndex(s)>=0;keepIds(s,ids);s.i=ids.indexOf(cur);if(!away)s.furthest=s.i}}
  s.random=value;const c=current(ctx),answered=!!(s.submitted||s.rating||c?.type==='cloze'&&s.opened.length||s.results[c?.id]);
  if(c&&!answered)s.randomToggleCard=c.id;else delete s.randomToggleCard;
  try{await ctx.mutate(state=>{const d=state.decks.find(v=>v.id===deck.id);if(d)d.studySettings={...prefsOfDeck(state,d),random:value}},{render:false})}catch(err){x.checked=!value;throw err}
  await persist(ctx,{draw:false});if(ctx.session===s&&ctx.route==='study')ctx.draw();ctx.toast(value?'다음 카드부터 랜덤으로 나와요.':'다음 카드부터 덱 순서로 나와요.');return true
 }
 // 선지 섞기 mid-study: the question on screen re-orders its choices right away (and every question already seen in this session).
 if(x.dataset.prefScope==='study-deck'&&x.dataset.pref==='silhouette'){ // 실루엣 is a deck switch now (user 2026-12-20)
  const deck=deckFor(ctx),value=x.checked;if(ctx.locked||!s||s.busy||!deck){x.checked=!value;return true}
  try{await ctx.mutate(state=>{const d=state.decks.find(v=>v.id===deck.id);if(d)d.studySettings={...prefsOfDeck(state,d),silhouette:value}},{render:false})}catch(err){x.checked=!value;throw err}
  if(ctx.session===s&&ctx.route==='study')ctx.draw();ctx.toast(value?'사진 문제를 그림자로 가려요.':'실루엣을 껐어요.');return true
 }
 if(x.dataset.prefScope==='study-deck'&&x.dataset.pref==='shuffleChoices'){
  const deck=deckFor(ctx),value=x.checked,targets=deck?[deck.id]:sessionMcqDecks(ctx.state,s).map(d=>d.id);if(ctx.locked||!s||s.busy||!targets.length){x.checked=!value;return true}
  cancelAuto();
  try{await ctx.mutate(state=>{for(const id of targets){const d=state.decks.find(v=>v.id===id);if(d)d.studySettings={...prefsOfDeck(state,d),shuffleChoices:value}}},{render:false})}catch(err){x.checked=!value;throw err}
  const c=current(ctx),before=new Map([...document.querySelectorAll('.active-study .choice[data-index]')].map(el=>[el.dataset.index,el.getBoundingClientRect().top]));
  for(const [cid,at] of Object.entries(s.attempts||{})){const card=studyCard(ctx.state,cardById(ctx.state,cid));if(card?.type==='mcq'&&at)at.choices=choiceOrder(card,value)}
  if(c?.type==='mcq'){s.choices=choiceOrder(c,value);capture(s)}
  await persist(ctx,{draw:false});if(ctx.session!==s||ctx.route!=='study')return true;ctx.draw();
  // each choice glides from where it was to its new place
  if(motionOK())requestAnimationFrame(()=>{for(const el of document.querySelectorAll('.active-study .choice[data-index]')){const t=before.get(el.dataset.index);if(t==null||!el.animate)continue;const dy=t-el.getBoundingClientRect().top;if(Math.abs(dy)>1)el.animate([{transform:'translateY('+dy+'px)'},{transform:'none'}],{duration:380,easing:'cubic-bezier(.22,.75,.25,1)'})}});
  ctx.toast(value?'선지를 섞었어요.':'선지를 원래 순서로 돌렸어요.');return true
 }
 if(x.dataset.prefScope==='study-deck'&&x.dataset.pref==='gradingMode'){
  // Per deck, like the deck setting 일괄/개별: on = each choice is graded the moment it is picked.
  const c=current(ctx),deck=deckFor(ctx)||ctx.state.decks.find(d=>d.id===c?.deckId),mode=x.checked?'individual':'batch';
  if(ctx.locked||!s||s.busy||!deck){x.checked=!x.checked;return true}
  try{await ctx.mutate(state=>{const d=state.decks.find(v=>v.id===deck.id);if(d)d.studySettings={...prefsOfDeck(state,d),gradingMode:mode}},{render:false})}catch(err){x.checked=!x.checked;throw err}
  if(ctx.session===s&&ctx.route==='study')ctx.draw();return true
 }
 if(x.dataset.prefScope==='study'&&['autoCorrectQuiz','autoCorrectCard'].includes(x.dataset.pref)){
  const key=x.dataset.pref,value=x.checked,prior=prefs(ctx.state,null)[key];if(ctx.locked||!s){x.checked=prior;return true}
  if(s.busy){await whenIdle(s);if(ctx.session!==s||ctx.route!=='study'||ctx.locked)return true} // flipped while the answer was still being drawn: it used to snap back unsaid — now it waits that moment out
  cancelAuto();
  try{await ctx.mutate(state=>{state.settings[key]=value},{render:false})}catch(err){if(x.isConnected)x.checked=prefs(ctx.state,null)[key];throw err}
  if(ctx.session===s&&ctx.route==='study'){
   // Switched on while this quiz is already answered right: move on now, like it would have (user 2026-12-11)
   if(key==='autoCorrectQuiz'&&value&&s.submitted&&s.rating==='known'&&s.ratingTrigger==='correct'&&!s.busy&&current(ctx)){await studyAction(ctx,{action:'study-next'});if(motionOK())document.querySelector('.active-study>.study-stage>.question')?.animate?.([{opacity:.35,transform:'translateX(28px)'},{opacity:1,transform:'none'}],{duration:210,easing:'cubic-bezier(.2,.8,.2,1)'});return true}
   const feedback=document.querySelector('.study-feedback');if(feedback&&s.rating==='known')feedback.textContent='정답입니다!';
   for(const input of document.querySelectorAll('[data-pref-scope="study"]'))input.checked=prefs(ctx.state,null)[input.dataset.pref];
  }
  return true
 }
 return false
}
let flipKey=false,handlingKey=false,queuedKey=null;
function flushKey(ctx){if(!queuedKey||handlingKey||ctx.session?.busy)return;const e=queuedKey;queuedKey=null;if(performance.now()-e.t>1500||e.target?.dataset?.card&&e.target.dataset.card!==ctx.session?.ids[ctx.session.i])return; /* Enter in an answer box counts only for the card it was typed on */setTimeout(()=>studyKey(ctx,e).catch(err=>ctx.fail?.(err)),0)}
let keyDownAt=0;
export async function studyKey(ctx,e){
 if(ctx.route==='study'&&ctx.session?.jumpOpen&&e.key==='Escape'&&!document.querySelector('dialog[open]')){e.preventDefault();await studyAction(ctx,{action:'study-jump-close'});return}
 if(ctx.route==='study'&&ctx.session?.jumpOpen&&e.key==='Tab'&&!document.querySelector('dialog[open]')){const all=[...document.querySelectorAll('.jump-panel :is(input,button:not(:disabled))')].filter(x=>x.offsetParent),i=all.indexOf(document.activeElement),to=e.shiftKey?i<=0&&all.at(-1):(i<0||i===all.length-1)&&all[0];if(to){e.preventDefault();to.focus()}return} // Tab goes round inside the card list
 if(ctx.route==='study'&&ctx.session?.jumpOpen&&!e.target?.closest?.('input,textarea'))return; // the card list covers the card: R·E·W must not rate the card behind it
 if(e.repeat&&ctx.route==='study'&&ctx.session&&!ctx.locked&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!document.querySelector('dialog[open]')&&!e.target?.closest?.('input:not([type=checkbox]),textarea,select,[contenteditable=true]')){const k=bindings(ctx.state.settings),act=Object.keys(k).find(x=>k[x]===eventCode(e));if(act==='next'||act==='previous'){e.preventDefault();if(keyHold&&keyHold.code===holdCode(e)){keyHold.last=performance.now();if(keyHold.started)return;clearTimeout(keyHold.timer)}if(performance.now()-keyDownAt>=HOLD_WAIT-60)studyKeyRepeat(ctx,act==='next'?1:-1)}return}
 if(!e.repeat)keyDownAt=performance.now();
 if(ctx.route!=='study'||ctx.locked||!ctx.session||e.repeat||e.isComposing||e.keyCode===229||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]'))return;
 const target=e.target,typing=target?.closest?.('input:not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable=true]');
 // A clicked switch keeps focus; give it back to the page so shortcuts keep working (Space must not toggle the switch).
 if(target?.matches?.('.study-options input'))target.blur();
 const k=bindings(ctx.state.settings),c=current(ctx),s=ctx.session;
 if(target?.classList?.contains('cloze-input')&&e.key==='Enter'&&!e.isComposing){const all=[...document.querySelectorAll('.active-study>.study-stage:not(.swipe-peek-stage) .cloze-input')],k=all.indexOf(target);if(k>=0&&k<all.length-1){e.preventDefault();all[k+1].focus();return}} // a blank's Enter goes to the next blank, the last one to the next card
 if(typing&&!((target.id==='studyAnswer'||target.classList?.contains('cloze-input'))&&e.key==='Enter'&&!e.isComposing&&!s.submitted))return;
 let action=typing?'reveal':Object.keys(k).find(x=>k[x]===eventCode(e));
 const num=!action&&c?.type==='mcq'&&/^(?:Digit|Numpad)([1-9])$/.exec(eventCode(e)||'')?.[1];if(num&&num<=s.choices.length)action='choice'; // 1–9 pick that choice, unless the user gave the number to another shortcut
 if(!action||!c)return;
 if(!typing&&(action==='next'||action==='previous'))startKeyHold(ctx,e,action==='next'?1:-1);
 e.preventDefault();flipKey=action==='next'||action==='previous';if(handlingKey||s.busy){queuedKey={key:e.key,code:e.code,shiftKey:e.shiftKey,target:typing&&target.dataset.card===c.id?target:document.body,t:performance.now(),preventDefault(){}};return} /* pressed while the last step is still saving: keep it and run it right after, instead of dropping it (felt like a stutter) */handlingKey=true;
 try{
 if(action==='explain'){const root=document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)')||document,sp=root.querySelector('.sx-split');if(sp&&sp.offsetParent){sideFold();return}const d=root.querySelector('details.exp-drop');if(d){setExpDrop(d,!(d.open&&!d.dataset.closing));return}const t=root.querySelector('[data-action="study-exp-toggle"]');if(t)await studyAction(ctx,t.dataset,t,e);return}
 if(action==='star'){ctx.flipStar?.(c.id);ctx.mutate(state=>{const card=state.cards.find(x=>x.id===c.id);if(card)card.star=!card.star}).catch(err=>{if(ctx.route==='study')ctx.draw();ctx.fail?.(err)});return} // not awaited: the next key does not wait for the save
 const button=selector=>document.querySelector(selector);
 let b=action==='choice'?document.querySelectorAll('.active-study>.study-stage:not(.swipe-peek-stage) .choice')[num-1]:action==='edit'?button('[data-action="study-edit"]:not(:disabled)'):action==='remove'?button('[data-action="study-delete"]:not(:disabled)'):action==='reveal'?button('[data-action="study-reveal"]')||button('.study-batch-next')||button('[data-action="study-submit"]:not(:disabled)')||button('[data-action="cloze-all"]')||button('[data-action="study-retry-card"]'):action==='next'?button('[data-action="study-next"]:not(:disabled)')||button('[data-action="study-skip"]'):action==='previous'?button('[data-action="study-prev"]:not(:disabled)'):action==='resume'?button('[data-action="study-resume"]'):button('[data-action="study-rate"][data-rating="'+action+'"]:not(:disabled)');
 if(b)await studyAction(ctx,b.dataset,b,e)
 }finally{handlingKey=false;flipKey=false;flushKey(ctx)}
}

// Card navigator: every card of the session with thumbnail and a short line, searchable, jump in one tap.
const plainLine=v=>String(v||'').replace(/\s+/g,' ').trim();
// ── strip ⇄ card list animation ── (jumpMoving: module-level, never saved with the session)
let jumpMoving=false;
function stripCells(){return [...document.querySelectorAll('.active-study .card-strip .cs-cell')].map(el=>{const r=el.getBoundingClientRect(),cs=getComputedStyle(el);return{i:Number(el.dataset.index),r,bg:cs.backgroundColor,op:cs.opacity}})}
// where each card's row sits in the list; rows scrolled out of view land on the list's top/bottom edge and fade there
function listTargets(){const list=document.querySelector('.jump-list');if(!list)return null;const lr=list.getBoundingClientRect(),out=new Map();
 for(const b of list.querySelectorAll('.jump-item')){if(b.parentElement.hidden)continue;const r=b.parentElement.getBoundingClientRect() /* the row, which its button fills: asking inside a row off the screen would lay each one out (style.css .jump-list>li) */,inside=r.bottom>lr.top+4&&r.top<lr.bottom-4;out.set(Number(b.dataset.index),inside?{r,inside,el:b}:{r:{left:r.left,width:r.width,top:r.top<lr.top?lr.top:lr.bottom-10,height:10},inside:false,el:b})}return out}
function stripGhost(c){const g=document.createElement('div');g.className='strip-ghost';g.setAttribute('aria-hidden','true');g.textContent=c.i+1;Object.assign(g.style,{left:c.r.left+'px',top:c.r.top+'px',width:c.r.width+'px',height:c.r.height+'px',background:c.bg});document.body.append(g);return g}
const box=(r,extra={})=>({left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',...extra});
// the list lies over the card, so opening and closing it leaves the card as it stands: drawing and measuring it again was most of the wait (2026-12-28 '렉')
function showJump(ctx,s){const card=document.querySelector('#main>.active-study'),had=document.querySelector('.jump-layer');if(!card||!ctx.overStudy||!!had===!!s.jumpOpen)return ctx.draw();
 if(had)had.remove();else{card.insertAdjacentHTML('afterend',jumpPanel(ctx,s));bindStudyPanel(ctx)}for(const b of card.querySelectorAll('.study-jump-open'))b.setAttribute('aria-expanded',String(!!s.jumpOpen));ctx.overStudy()}
// the squares that fly: every one whose row is on screen, and of the others (they only fade at the list's edge) at most 30 — 160 boxes moving at once held each frame
function flyers(cells,targets){const all=cells.filter(c=>targets.has(c.i)),out=all.filter(c=>!targets.get(c.i).inside),k=Math.ceil(out.length/30)||1,keep=new Set(out.filter((_,i)=>i%k===0));return all.filter(c=>targets.get(c.i).inside||keep.has(c))}
async function unfoldStrip(cells){
 const layer=document.querySelector('.jump-layer'),panel=layer?.querySelector('.jump-panel'),targets=listTargets();if(!panel||!targets)return;
 const phone=innerWidth<=850,ease='cubic-bezier(.22,.8,.24,1)',from=phone?'translateY(48px)':'translateX(40px)';
 {const bd=layer.querySelector('.jump-backdrop');if(bd)bd.animate([{opacity:0},{opacity:getComputedStyle(bd).opacity}],{duration:260,easing:'ease-out'})}
 const pa=panel.animate([{transform:from,opacity:0},{transform:'none',opacity:1}],{duration:240,easing:ease});
 let k=0;const jobs=[pa.finished.catch(()=>{})];
 for(const c of flyers(cells,targets)){const t=targets.get(c.i);const g=stripGhost(c),delay=Math.min(k++*4,90);
  const an=g.animate([box(c.r,{borderRadius:'4px',opacity:Number(c.op)||1,color:'rgba(255,255,255,1)'}),box(t.r,{borderRadius:'14px',opacity:t.inside?.55:0,color:'rgba(255,255,255,0)',offset:.82}),box(t.r,{borderRadius:'14px',opacity:0,color:'rgba(255,255,255,0)'})],{duration:380,delay,easing:ease,fill:'both'});
  an.onfinish=an.oncancel=()=>g.remove();jobs.push(an.finished.catch(()=>{}));
  if(t.inside)t.el.animate([{opacity:0,transform:'translateX(-10px)'},{opacity:1,transform:'none'}],{duration:180,delay:delay+60,easing:ease,fill:'backwards'})}
 await Promise.race([Promise.all(jobs),new Promise(r=>setTimeout(r,1000))])}
async function foldStrip(cells){
 const layer=document.querySelector('.jump-layer'),panel=layer?.querySelector('.jump-panel'),targets=listTargets();if(!panel||!targets)return;
 const phone=innerWidth<=850,ease='cubic-bezier(.4,0,.2,1)',to=phone?'translateY(48px)':'translateX(40px)';
 const jobs=[];let k=0;
 for(const c of flyers(cells,targets)){const t=targets.get(c.i);const g=stripGhost(c),delay=Math.min(k++*4,80);
  const an=g.animate([box(t.r,{borderRadius:'14px',opacity:t.inside?.5:0,color:'rgba(255,255,255,0)'}),box(c.r,{borderRadius:'4px',opacity:1,color:'rgba(255,255,255,1)',offset:.85}),box(c.r,{borderRadius:'4px',opacity:0,color:'rgba(255,255,255,1)'})],{duration:320,delay,easing:'cubic-bezier(.22,.8,.24,1)',fill:'both'});
  an.onfinish=an.oncancel=()=>g.remove();jobs.push(an.finished.catch(()=>{}))}
 {const bd=layer.querySelector('.jump-backdrop');if(bd)bd.animate([{opacity:getComputedStyle(bd).opacity},{opacity:0}],{duration:240,easing:ease,fill:'forwards'})}
 await panel.animate([{transform:'none',opacity:1},{transform:to,opacity:0}],{duration:170,easing:ease,fill:'forwards'}).finished.catch(()=>{});
 layer.style.pointerEvents='none';return Promise.race([Promise.all(jobs),new Promise(r=>setTimeout(r,120))])}
// what the list's search looks through, made when something is typed: 300 cards' 해설 used to be written into the page each time the list opened (2026-12-28 '렉')
const jumpWords=c=>c?normalizeText([c.front,c.back,...(c.options||[]),c.note,c.labs,c.explanation,typeof c.source==='string'?c.source:c.source?.file].filter(Boolean).join(' ')):'';
function jumpPanel(ctx,s){
 const shortType={basic:'주관',image:'사진',mcq:'객관',text:'주관',cloze:'빈칸',occlusion:'가림'},resumeAt=Number.isInteger(s.furthest)&&s.furthest<s.ids.length?s.furthest:s.i,exam=new Map(s.batchGraded?[]:examCards(ctx,s).map(x=>[x.cid,x.given])),byId=new Map(ctx.state.cards.map(c=>[c.id,c])); // an exam not graded yet: which questions have an answer
 if(!s.batchGraded&&!skipsDone(s))for(const cid of s.ids.slice(s.i+1))if(!exam.has(cid)&&!s.attempts[cid]?.submitted&&batchOf(ctx.state,byId.get(cid)))exam.set(cid,false); // 처음부터·랜덤: a question still ahead belongs to it even when it was checked before
 const given=[...exam.values()].filter(Boolean).length;
 const items=s.ids.map((id,i)=>{const c=cardById(ctx.state,id);if(!c)return '';
  const front=c.type==='cloze'?String(c.front||'').replace(/\{\{[^{}]+\}\}/g,'＿＿'):c.front,ref=(c.frontMedia||[])[0],url=ref?mediaUrl(ctx.state,ref):'',text=plainLine(front)||(url?'사진':typeNames[c.type]);
  const r=s.results[id],status=exam.has(id)?exam.get(id)?'given':'open':r==='known'?'known':r==='missed'?'missed':s.visited?.has?.(id)?'seen':'';
  return '<li><button type="button" class="jump-item'+(i===s.i?' current':'')+(i===resumeAt&&i!==s.i?' resume-here':'')+'" data-action="study-jump" data-index="'+i+'"'+(i===s.i?' aria-current="true"':'')+'><span class="jump-num">'+(i+1)+'</span>'+(url&&(photoMasks(c,0).length||i===s.i||!studyCard(ctx.state,c).silhouette)?cardThumb(ctx.state,c,0,'jump-thumb',{alt:''}):url?'<img class="jump-thumb sil-thumb" loading="lazy" src="'+esc(url)+'" alt="">':'<span class="jump-thumb jump-thumb-type">'+shortType[c.type]+'</span>')+(()=>{const title=plainLine(cardInfo(c)); /* card title first and larger (user 2026-12-16) */return title?'<span class="jump-text has-title"><span class="jump-front jump-title">'+esc(title)+'</span><span class="jump-meta">'+esc(typeNames[c.type]+' · '+text)+'</span></span>':'<span class="jump-text"><span class="jump-front">'+esc(text)+'</span><span class="jump-meta">'+esc(typeNames[c.type])+'</span></span>'})()+'<span class="jump-dot '+status+'" title="'+(status==='known'?'암기 완료':status==='missed'?'오답':status==='seen'?'봤음':status==='given'?'답한 문제':status==='open'?'안 푼 문제':'안 봄')+'"></span></button></li>'}).join('');
 return '<div class="jump-layer'+(s.jumpEnter?' enter':'')+'"><div class="jump-backdrop" data-action="study-jump-close"></div><section class="jump-panel" role="dialog" aria-modal="true" aria-label="카드로 바로 이동"><div class="jump-head"><span class="jump-search-wrap">'+icon('search')+'<input id="jumpSearch" type="search" aria-label="카드 검색" placeholder="문제·정답·선지·카드 제목 검색" autocomplete="off" enterkeyhint="go" value="'+esc(s.jumpQuery||'')+'"></span><button type="button" class="jump-close" data-action="study-jump-close" aria-label="닫기"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7l10 10M17 7 7 17"/></svg></button></div>'+(resumeAt!==s.i?'<button type="button" class="jump-resume" data-action="study-jump" data-index="'+resumeAt+'" data-resume="1">↩ 하던 카드로 <span>'+(resumeAt+1)+'번</span></button>':'')+'<p class="jump-count" aria-live="polite" data-exam="'+(exam.size?' · 답한 문제 '+given+' · 안 푼 문제 '+(exam.size-given):'')+'"></p><ol class="jump-list">'+items+'</ol><p class="jump-empty" hidden>찾는 카드가 없어요.</p></section></div>'
}
let deskMQ=null;function watchDesk(ctx){if(deskMQ)return;deskMQ=matchMedia('(max-width:850px)');deskMQ.addEventListener('change',()=>{if(ctx.route==='study'&&ctx.session)ctx.draw?.()})}
export function studyView(ctx){watchDesk(ctx);const html=studyViewBase(ctx).replace(/ loading="lazy"/g,''),s=ctx.session; /* study photos load right away: a lazy photo was missing when the card was first measured, then popped in and the text jumped (2026-12-13 '사진 있는 문제 넘길 때마다 버벅') */return s&&s.jumpOpen&&!s.complete&&s.ids.length?html+jumpPanel(ctx,s):html}
// Phones: swipe the card sideways — left = next (or skip when not rated yet), right = previous.
export const DOCK_ITEMS=['retry','missed','known'];
export function dockOrder(settings){const o=(Array.isArray(settings?.dockOrder)?settings.dockOrder:[]).filter((x,i,a)=>DOCK_ITEMS.includes(x)&&a.indexOf(x)===i);return [...o,...DOCK_ITEMS.filter(x=>!o.includes(x))]}
// Drag a rated dock button sideways to reorder [다시 풀기][다시 보기][암기 완료]; the order is kept in settings.dockOrder (user 2026-12-12).
export function bindDockDrag(ctx){
 const mid=document.querySelector('.study-middle.is-rated');if(!mid||mid.dataset.dragBound)return;mid.dataset.dragBound='1';
 // Hint that the three buttons can be rearranged: the first few times they appear on this device they shuffle a little and a small label says so.
 try{const n=+(localStorage.getItem('dc-dock-hint')||0);if(n<3&&matchMedia('(hover:hover)').matches&&!matchMedia('(prefers-reduced-motion: reduce)').matches){localStorage.setItem('dc-dock-hint',String(n+1));
  const items=[...mid.querySelectorAll('.dock-item')];setTimeout(()=>{if(!mid.isConnected)return;items.forEach((x,i)=>x.animate?.([{transform:'none'},{transform:'translateX('+(i%2?5:-5)+'px)'},{transform:'translateX('+(i%2?-3:3)+'px)'},{transform:'none'}],{duration:620,delay:i*70,easing:'cubic-bezier(.3,.7,.3,1)'}));
   const tip=document.createElement('span');tip.className='dock-hint';tip.textContent='⇆ 끌어서 순서를 바꿀 수 있어요';mid.append(tip);tip.animate?.([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'},{opacity:1,transform:'none',offset:.85},{opacity:0,transform:'translateY(-2px)'}],{duration:2600,easing:'ease-out',fill:'forwards'}).finished.then(()=>tip.remove(),()=>tip.remove())},450)}}catch{}
 mid.addEventListener('pointerdown',e=>{
  const item=e.target.closest('.dock-item');if(!item||e.button!==0||e.target.closest('.study-key'))return;
  const items=[...mid.querySelectorAll('.dock-item')],from=items.indexOf(item),slots=items.map(x=>x.getBoundingClientRect().left),w=item.getBoundingClientRect().width,sx=e.clientX,sy=e.clientY;let drag=false,to=from;
  const place=()=>items.forEach((x,i)=>{if(x===item)return;let j=i;if(from<to&&i>from&&i<=to)j=i-1;else if(from>to&&i<from&&i>=to)j=i+1;x.style.transform=j===i?'':'translateX('+(slots[j]-slots[i])+'px)'});
  const move=ev=>{const dx=ev.clientX-sx;
   if(!drag){if(Math.abs(ev.clientY-sy)>10&&Math.abs(dx)<8)return done(ev,true);if(Math.abs(dx)<8)return;drag=true;try{item.setPointerCapture(ev.pointerId)}catch{}item.classList.add('dock-dragging');mid.classList.add('dock-sorting')}
   ev.preventDefault();const left=Math.max(slots[0]-slots[from],Math.min(slots[slots.length-1]-slots[from],dx));item.style.transform='translateX('+left+'px)';
   const center=slots[from]+left+w/2;to=slots.reduce((b,x,i)=>Math.abs(x+w/2-center)<Math.abs(slots[b]+w/2-center)?i:b,0);place()};
  const done=(ev,cancel)=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);if(!drag)return;
   const stop=c=>{c.stopPropagation();c.preventDefault()};addEventListener('click',stop,true);setTimeout(()=>removeEventListener('click',stop,true),0);
   if(cancel)to=from;item.classList.remove('dock-dragging');item.style.transition='transform .16s ease';item.style.transform=to===from?'':'translateX('+(slots[to]-slots[from])+'px)';
   setTimeout(()=>{const order=items.map(x=>x.dataset.dock);order.splice(to,0,order.splice(from,1)[0]);const full=[...order,...dockOrder(ctx.state.settings).filter(x=>!order.includes(x))];
    items.forEach(x=>{x.style.transition='none';x.style.transform=''});const moved=[...items];moved.splice(to,0,moved.splice(from,1)[0]);moved.forEach(x=>mid.append(x));mid.classList.remove('dock-sorting');requestAnimationFrame(()=>items.forEach(x=>x.style.transition=''));
    if(to!==from&&full.join()!==dockOrder(ctx.state.settings).join())ctx.mutate(state=>{state.settings.dockOrder=full},{render:false}).catch(()=>{})},170)};
  const up=ev=>done(ev,ev.type==='pointercancel');
  addEventListener('pointermove',move,{passive:false});addEventListener('pointerup',up);addEventListener('pointercancel',up);
 });
}
// The card head row (and the multi-answer count pill) follow the scroll (user 2026-12-12, twice). CSS sticky fails here: the
// question column / card have overflow auto|hidden even when they do not scroll, which traps sticky and the page scrolls instead.
// So we pin them by hand: shift = how far the visible top (app header, every clipping ancestor's top) is below the element's own spot.
let pinQueued=false;
function pinTick(){pinQueued=false;const head=document.querySelector('.active-study .study-card-head');if(!head){return}
 if(innerWidth<=850){for(const el of document.querySelectorAll('.active-study [data-pin]')){el.removeAttribute('data-pin');el.style.transform='';el.classList.remove('stuck')}return} // phone: the card is the only scroller, CSS sticky follows it without the one-frame lag that made the head row jump (2026-12-12 '들썩들썩')
 const header=document.querySelector('body>header,header');let vis=Math.max(0,header?header.getBoundingClientRect().bottom:0);
 for(let e=head.parentElement;e&&e!==document.body;e=e.parentElement){const cs=getComputedStyle(e);if(/(auto|scroll|hidden|clip)/.test(cs.overflowY))vis=Math.max(vis,e.getBoundingClientRect().top+e.clientTop)}
 const pin=(el,top,limit)=>{if(!el)return 0;const cur=parseFloat(el.dataset.pin||0)||0,r=el.getBoundingClientRect(),natural=r.top-cur,room=limit-(natural+r.height);let shift=Math.max(0,Math.min(top-natural-2,room));if(shift<1)shift=0; // 2px slack: the head's own top padding may tuck under the edge — at rest it used to sit pinned by ~2px and twitch when animations toggled the clipping
  if(Math.abs(shift-cur)>.5){el.dataset.pin=shift;el.style.transform=shift?'translateY('+shift+'px)':'';}el.classList.toggle('stuck',shift>0);return shift?r.height:0};
 // When the head's own nearest clipping box is the one that scrolls, CSS sticky (style.css) keeps it at the top with no lag — the hand pin
 // trailed the scroll by a frame, so scrolling up dropped the row ~20px and showed the question above it (user 2026-12-16 '위의 바가 흔들리고').
 // Only when an outer box scrolls instead (sticky would be trapped) do we pin by hand.
 let own=null;for(let e=head.parentElement;e&&e!==document.body;e=e.parentElement){if(/(auto|scroll|hidden|clip)/.test(getComputedStyle(e).overflowY)){own=e;break}}
 let outer=false;if(own)for(let e=own.parentElement;e&&e!==document.body;e=e.parentElement){if(e.scrollTop>0&&/(auto|scroll)/.test(getComputedStyle(e).overflowY)){outer=true;break}}
 const viaSticky=!!own&&own.scrollHeight>own.clientHeight+1&&!outer&&scrollY<=0; // an outer box (or the page) is scrolled: sticky in `own` cannot follow that, so the head is pinned by hand below (on top of the CSS sticky, which then has nothing to do)
 let hh=0;if(viaSticky){if(head.dataset.pin){head.removeAttribute('data-pin');head.style.transform=''}if(innerWidth>850){const t=-(parseFloat(getComputedStyle(own).paddingTop)||0)+'px';if(head.style.top!==t)head.style.top=t} /* sticky stops at the scroller's padding edge: pull it up to the real edge so no text shows above it */const st=own.scrollTop>0;head.classList.toggle('stuck',st);hh=st?head.getBoundingClientRect().height:0}
 else{const body=head.parentElement.getBoundingClientRect();hh=pin(head,vis,body.bottom)}
 // the count pill can sit in its own scroller (photo questions: the choices column scrolls by itself) — measure ITS clipping ancestors,
 // and keep it just under the head row when that is pinned or sits lower (2026-12-12 '스크롤 내렸는데 갑자기 안 따라와')
 const count=document.querySelector('.active-study .mcq-count');
 if(count&&innerWidth>850){let own2=null;for(let e=count.parentElement;e&&e!==document.body;e=e.parentElement){if(/(auto|scroll|hidden|clip)/.test(getComputedStyle(e).overflowY)){own2=e;break}}
  let out2=false;if(own2)for(let e=own2.parentElement;e&&e!==document.body;e=e.parentElement){if(e.scrollTop>0&&/(auto|scroll)/.test(getComputedStyle(e).overflowY)){out2=true;break}}
  if(own2&&own2.scrollHeight>own2.clientHeight+1&&!out2&&scrollY<=0){if(count.dataset.pin){count.removeAttribute('data-pin');count.style.transform=''}
   const t=((own2===own&&viaSticky?head.getBoundingClientRect().height:0)-(parseFloat(getComputedStyle(own2).paddingTop)||0)+4)+'px';if(count.style.position!=='sticky')count.style.position='sticky';if(count.style.top!==t)count.style.top=t;count.classList.toggle('stuck',own2.scrollTop>0);return}
  if(count.style.position==='sticky'){count.style.position='';count.style.top=''}}
 if(count){let top=Math.max(0,header?header.getBoundingClientRect().bottom:0);
  for(let e=count.parentElement;e&&e!==document.body;e=e.parentElement){const cs=getComputedStyle(e);if(/(auto|scroll|hidden|clip)/.test(cs.overflowY))top=Math.max(top,e.getBoundingClientRect().top+e.clientTop)}
  const hb=head.getBoundingClientRect();if(hb.bottom>top&&head.compareDocumentPosition(count)&Node.DOCUMENT_POSITION_FOLLOWING)top=hb.bottom;
  const box=count.parentElement.getBoundingClientRect();pin(count,top+4,box.bottom)}}
const queuePin=()=>{if(!pinQueued){pinQueued=true;requestAnimationFrame(pinTick)}};
let pinBound=false;
// Hold ‹ › (or keep the 이전/다음 key down): cards run by one after another — a short wait, then about 6 a second, a little faster
// the longer it is held (user 2026-12-12 '꾹 누르면 좌악 연속 이동'). Stops at the first/last card; never finishes the session by itself.
const HOLD_WAIT=380,HOLD_START=330,HOLD_FAST=210; // a held ‹ › plays the same card slide as one press, just a little quicker each card (2026-12-13 '꾹 눌러서 넘길 때도 애니메이션 그대로')
let holdCtx=null,holdTimer=0,holdSteps=0,holdDir=0,holdMoved=false,holdPtr=null;
function holdStep(dir,interval=HOLD_START){const ctx=holdCtx,s=ctx?.session;if(!s||ctx.route!=='study'||s.complete||document.querySelector('dialog[open]'))return 'stop';if(s.busy||sliding||slidePending)return 'wait';
 if(dir<0?s.i<=0:nextIndex(ctx,s)>=s.ids.length)return 'stop';
 const b=dir<0?document.querySelector('[data-action="study-prev"]:not(:disabled)'):document.querySelector('[data-action="study-next"]:not(:disabled)')||document.querySelector('.study-arrow [data-action="study-skip"]');if(!b)return 'stop';
 holdMoved=true;const slide=ctx.swipeTo&&innerWidth<=850&&motionOK()?ctx.swipeTo(dir,b.dataset.action,{dur:Math.max(150,interval-50),hold:true}):null;(slide?slide.then(ok=>ok?null:studyAction(ctx,{...b.dataset,hold:'1'},b)):studyAction(ctx,{...b.dataset,hold:'1'},b)).catch(err=>ctx.fail?.(err));return 'moved'} // a run saves once at the end, not on every card (each save copies and writes the whole library — that was the lag)
let holdFlush=0,sliding=false,waitingActions=0,busyWith='';const idleWaiters=[],waitingTaps=new Set(),MOVES=['study-next','study-skip','study-prev','study-rate'];
const whenIdle=s=>s?.busy?new Promise(r=>idleWaiters.push(r)):Promise.resolve();
let holdSince=0;
function saveSoon(ctx){clearTimeout(holdFlush);const t=Date.now();if(!holdSince||t-holdSince>9000)holdSince=t; /* never put off longer than 4s: at a steady pace (an exam answered card after card, typing) nothing was ever written, and a reload lost it all (2026-12-25) */holdFlush=setTimeout(()=>{const s2=ctx.session;if(!s2||ctx.route!=='study'){holdSince=0;return}if(s2.busy){saveSoon(ctx);return}holdSince=0;persistLater(ctx,{draw:false,later:1,hold:true})},Math.max(120,Math.min(1400,holdSince+4000-t)))} // a save writes the whole library (~0.15s with many photos): after a short pause in tapping it used to land right under the next taps (2026-12-18 '턱'); leaving study / hiding the app still saves at once
// Slides (‹ › taps, held arrows, 다시 보기/암기 완료) run one after another: a tap during a slide waits for it, then plays its own, a little quicker.
let slideChain=Promise.resolve(),slidePending=0;
function queueSlide(ctx,dir,action,opts={}){if(slidePending>=2)return Promise.resolve(true); // at most the running slide + one more: when the taps stop, the cards stop right there (user 2026-12-13 '누른 만큼 전부 다 갚지 말고')
 const quick=slidePending>0||sliding;slidePending++;
 const run=slideChain.then(async()=>{const s=ctx.session;if(!s||ctx.route!=='study'||s.complete)return true;const ok=await ctx.__slide?.(dir,action,{...opts,dur:opts.dur??(quick?190:250)});if(!ok&&ctx.session===s)await studyAction(ctx,opts.hold?{action,hold:'1'}:{action});return true}).finally(()=>{slidePending--});
 slideChain=run.catch(()=>{});return run}const holding=()=>document.documentElement.classList.contains('study-holding');
function stopHold(){clearTimeout(holdTimer);holdTimer=0;holdDir=0;document.documentElement.classList.remove('study-holding')}
// A run only goes on while the press is really still there (user 2026-12-18 '버튼 누르다 카드들이 멈추지 않고 넘어가'): a lost
// key-up (Korean IME, focus change) or button release can no longer leave it running — a held letter key must keep sending repeats.
const keyAlive=()=>keyHold&&(keyHold.code==='Shift'||/^(Control|Alt|Meta)/.test(keyHold.code)||performance.now()-keyHold.last<1100);
function runHold(dir,first,src='ptr'){stopHold();holdDir=dir;holdSteps=0;holdMoved=false;
 const tick=()=>{if(holdDir!==dir)return;if(src==='key'?!keyAlive():!holdPtr){stopHold();keyHold=null;return}const gap=Math.max(HOLD_FAST,HOLD_START-holdSteps*12),r=holdStep(dir,gap);if(r==='stop'){stopHold();return}if(r==='moved'){holdSteps++;document.documentElement.classList.add('study-holding')}holdTimer=setTimeout(tick,r==='wait'?25:gap)};
 holdTimer=setTimeout(tick,first)}
export function bindArrowHold(ctx){holdCtx=ctx;if(bindArrowHold.done)return;bindArrowHold.done=true;
 addEventListener('pointerdown',e=>{if(e.button!==0)return;const b=e.target.closest?.('.study-arrow [data-action="study-prev"],.study-arrow [data-action="study-next"],.study-arrow [data-action="study-skip"]');if(!b||b.disabled)return;
  const dir=b.dataset.action==='study-prev'?-1:1;holdPtr={id:e.pointerId};runHold(dir,HOLD_WAIT);
  const end=()=>{const moved=holdMoved&&holdSteps>0;holdPtr=null;stopHold();removeEventListener('pointerup',end,true);removeEventListener('pointercancel',end,true);
   if(moved){const eat=c=>{c.stopPropagation();c.preventDefault()};addEventListener('click',eat,true);setTimeout(()=>removeEventListener('click',eat,true),0)}}; // the release after a run is not one more step
  addEventListener('pointerup',end,true);addEventListener('pointercancel',end,true)},true);
 const quit=()=>{holdPtr=null;stopHold()};addEventListener('blur',quit);addEventListener('mouseup',quit,true);addEventListener('dragstart',quit,true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)quit()});
 addEventListener('pointermove',e=>{if(holdPtr&&e.pointerId===holdPtr.id&&e.buttons===0)quit()},true)}
// A held key that the OS does not repeat (Shift on a Mac, or a long key-repeat delay) still runs: our own timer starts the hold run after
// HOLD_WAIT unless the browser's repeats arrive first; key up or leaving the window ends it (2026-12-13 'Shift일 땐 연속으로 안 넘어가').
let keyHold=null;const holdCode=e=>/^Shift/.test(e.code||'')?'Shift':e.code;
function endKeyHold(){if(!keyHold)return;clearTimeout(keyHold.timer);if(keyHold.started)stopHold();keyHold=null}
function startKeyHold(ctx,e,dir){endKeyHold();holdCtx=ctx;const h={code:holdCode(e),started:false,last:performance.now()};keyHold=h;
 h.timer=setTimeout(()=>{if(keyHold!==h)return;h.started=true;runHold(dir,0,'key')},HOLD_WAIT);
 if(!startKeyHold.done){startKeyHold.done=true;addEventListener('keyup',k=>{if(keyHold&&holdCode(k)===keyHold.code)endKeyHold()},true);addEventListener('blur',endKeyHold);addEventListener('pointerdown',endKeyHold,true);
  addEventListener('keydown',k=>{if(keyHold&&holdCode(k)!==keyHold.code)endKeyHold()},true);document.addEventListener('visibilitychange',()=>{if(document.hidden)endKeyHold()})}}
// key held down: the browser repeats the key — take one step per HOLD tick (the first press itself is the normal single step)
let keyRepeatAt=0;
export function studyKeyRepeat(ctx,dir){holdCtx=ctx;const now=performance.now();if(now-keyRepeatAt<HOLD_START-20)return;keyRepeatAt=now;holdStep(dir)}
// 카드 제목·덱 이름이 잘리면 마우스를 올렸을 때 전체를 바로 아래에 보여 줌 (user 2026-12-19 '카드 제목 너무 길면 안 보여, 마우스 갖다대면 풀 네임')
let fullTip=null;const CUT='.active-study .study-title-note,.active-study .study-card-note,.active-study .study-deck-name,.active-study .study-deck-desc';
function hideFullTip(){fullTip?.remove();fullTip=null}
if(typeof document!=='undefined'){document.addEventListener('pointerover',e=>{if(e.pointerType==='touch')return;const el=e.target.closest?.(CUT);if(!el){if(fullTip&&!e.target.closest?.('.full-tip'))hideFullTip();return}if(fullTip?._for===el)return;hideFullTip();
 const full=el.dataset.full||el.getAttribute('title')||el.textContent.trim();el.dataset.full=full;el.removeAttribute('title');if(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1)return;
 const r=el.getBoundingClientRect(),t=document.createElement('div');t.className='full-tip';t.textContent=full;t._for=el;document.body.append(t);const w=t.getBoundingClientRect().width;t.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+'px';t.style.top=(r.bottom+6)+'px';fullTip=t;el.addEventListener('pointerleave',hideFullTip,{once:true})},true);addEventListener('scroll',hideFullTip,true);addEventListener('pointerdown',hideFullTip,true)}
// the 三 bar hangs right under 三 with its right edge on 三's right edge (it ran to the card's far edge, user 2026-12-19)
function placeOpts(){const root=document.querySelector('.active-study'),bar=root?.querySelector(':scope>.study-options'),t=root?.querySelector('.study-opts-toggle');if(!bar||!t||innerWidth<=850)return;const r=root.getBoundingClientRect(),b=t.getBoundingClientRect();const right=Math.max(0,Math.round(r.right-b.right));bar.style.right=right+'px';bar.style.setProperty('--opts-max',Math.max(240,Math.round(r.width)-right-8)+'px');bar.style.top=Math.round(b.bottom-r.top+8)+'px'}
// computer photo / 주관식 card: sized to fit, so it never scrolls — not even by a wheel or a restored scroll position (2026-12-19)
// (a card too long even at the smallest text is the one exception, `fit-over` from the text fitter: its end could not be reached at all, 2026-12-23)
const over=el=>!!el.closest('.question')?.classList.contains('fit-over');
function noCardScroll(){if(innerWidth<=850)return;for(const el of document.querySelectorAll('.active-study>.study-stage:not(.swipe-peek-stage)>.question.study-type-image,.active-study>.study-stage:not(.swipe-peek-stage)>.question.study-type-image>.study-question-body')){if(!over(el))el.scrollTop=0;if(!el._noScroll){el._noScroll=1;el.addEventListener('scroll',()=>{if(innerWidth>850&&el.scrollTop&&!over(el))el.scrollTop=0},{passive:true});el.addEventListener('wheel',e=>{if(innerWidth>850&&!over(el)&&!e.ctrlKey&&!e.defaultPrevented&&!e.target.closest?.('.exp-drop-body,.is-zoomed,.sx-panel'))e.preventDefault()},{passive:false})}}}
// The bar between the question and the explanation (객관식 and 주관식, wide screens): drag to resize; the share is kept on this device.
const SX_KEY='dc-side-split';
function sideTop(){const q=document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question.side-exp');if(!q)return;const b=q.querySelector('.study-question-body'),h=b?.querySelector('.study-card-head');if(!b||!h)return;b.style.setProperty('--sx-top',(h.offsetHeight?h.offsetTop+h.offsetHeight+8:0)+'px')}
if(typeof document!=='undefined'){
 try{const v=parseFloat(localStorage.getItem(SX_KEY));if(v>=.2&&v<=.7)document.documentElement.style.setProperty('--sxr',String(v));if(localStorage.getItem('dc-side-fold')==='1')document.documentElement.classList.add('sx-folded')}catch{}
 addEventListener('resize',()=>sideTop(),{passive:true});
 document.addEventListener('click',e=>{if(e.detail===0&&e.target.closest?.('.active-study .sx-fold'))sideFold()}); // keyboard Enter/Space on the chevron
 document.addEventListener('pointerdown',e=>{const bar=e.target.closest?.('.active-study .sx-split');barPress=!!bar;if(!bar||e.button>0)return;const onFold=!!e.target.closest('.sx-fold'),x0=e.clientX;let moved=false;const q=bar.closest('.question'),box=bar.parentElement;if(!q||!box)return;e.preventDefault();
  const cs=getComputedStyle(box),r0=box.getBoundingClientRect(),left=r0.left+parseFloat(cs.borderLeftWidth||0)+(box===q?parseFloat(cs.paddingLeft):0),right=r0.right-parseFloat(cs.borderRightWidth||0)-(box===q?parseFloat(cs.paddingRight):0),w=right-left;
  let v=null,raf=0;bar.setPointerCapture?.(e.pointerId);bar.classList.add('dragging');document.documentElement.classList.add('sx-dragging');
  const move=ev=>{if(!moved&&Math.abs(ev.clientX-x0)<4)return;moved=true;if(document.documentElement.classList.contains('sx-folded')){document.documentElement.classList.remove('sx-folded');try{localStorage.setItem('dc-side-fold','0')}catch{}}v=Math.max(.22,Math.min(.68,(right-ev.clientX)/w));if(!raf)raf=requestAnimationFrame(()=>{raf=0;for(const k of ['--sxr','--sxe'])q.style.setProperty(k,v.toFixed(4)); /* on the card while it is dragged: on the page's root every element was worked out again each frame */sideTop();q._fitText?.free();q._fitText?.()})};
  const up=()=>{bar.removeEventListener('pointermove',move);cancelAnimationFrame(raf);raf=0; /* a frame still waiting would put the share back on the card, and folding could no longer change it */if(!moved&&onFold&&!bar._upDone){bar._upDone=1;setTimeout(()=>{bar._upDone=0},50);sideFold()}bar.classList.remove('dragging');document.documentElement.classList.remove('sx-dragging');if(v!=null){document.documentElement.style.setProperty('--sxr',v.toFixed(4));for(const k of ['--sxr','--sxe'])q.style.removeProperty(k);fitTables(q);try{localStorage.setItem(SX_KEY,v.toFixed(4))}catch{}}};
  bar.addEventListener('pointermove',move);bar.addEventListener('pointerup',up,{once:true});bar.addEventListener('pointercancel',up,{once:true});bar.addEventListener('lostpointercapture',up,{once:true})},true);
}
// Folding / unfolding (F, the chevron). 2026-12-27 '해설 접었다 필 때 렉': the column's share was animated, so for 0.4s every frame worked the whole page's styles out again,
// laid the card out and drew the photo at a new size. Now the card is laid out once, as it will end up, and only the pieces move there (transform, clip-path), like the reveal does.
const SIDE_PARTS=':scope.has-side-answer>.answer,:scope.side-exp>.study-question-body>.sx-panel';
// The explanation is written at 17px; only one that would not fit its column goes back to the smaller size (2026-12-23).
// A table a little wider than its column is set tighter instead of getting a scroll bar of its own (2026-12-25).
const fitTables=root=>{for(const w of root?.querySelectorAll?.('.text-table-wrap')||[]){if(w.closest('.sx-warm'))continue;w.classList.remove('is-tight');if(!w.clientWidth||w.scrollWidth<=w.clientWidth+1)continue;w.classList.add('is-tight');if(w.scrollWidth>w.clientWidth+1)w.classList.remove('is-tight')/* far too wide: it scrolls either way, so it stays easy to read */}};
const sizeSide=parts=>{for(const el of parts)fitTables(el)};
// What the answer will add to the card on screen, for the text fitter (app): it is put in only while the size is measured, never painted, so the question already
// has the size it keeps when the answer comes (2026-12-23 — it shrank at that moment). 시험 모드 shows no answer here: nothing to make room for.
export function fitGhost(ctx){const s=ctx.session,c=imgView(ctx,current(ctx));if(!s||!c||s.submitted||batchOf(ctx.state,c))return null;const t=viewType(c),tpl=(html,into)=>({key:html,put(q){const box=q.querySelector(into),d=document.createElement('template');if(!box)return null;d.innerHTML=html;const n=[...d.content.childNodes];box.append(...n);return()=>n.forEach(x=>x.remove())}});
 if(t==='mcq'){const notes=(s.choices||[]).map(o=>[o.index,String(c.optionNotes?.[o.index]||'').trim()]).filter(x=>x[1]);
  return{mcq:true,key:notes.map(x=>x[1]).join('\n'),put(q){const out=[];for(const [i,x] of notes){const at=q.querySelector('.choice[data-index="'+i+'"]>.choice-text');if(!at)continue;const n=document.createElement('small');n.className='choice-note';n.textContent=x;at.append(n);out.push(n)}return()=>out.forEach(n=>n.remove())}}}
 if(t==='image'){const wide=innerWidth>1099&&innerHeight>=580&&!splitNarrow(),front=(c.frontMedia||[]).some(r=>mediaUrl(ctx.state,r)),back=!front&&(c.backMedia||[]).some(r=>mediaUrl(ctx.state,r));
  const html=imageAnswer(ctx,c,{...s,answer:'',submitted:true},true,false,wide);if(!back)return tpl(html,'.study-question-body');
  return{photo:true,key:html+(c.backMedia||[]).join(),put(q){const urls=c.backMedia.map(r=>mediaUrl(ctx.state,r)).filter(Boolean),out=tpl(html+urls.map(()=>'<img alt="" data-ghost>').join(''),'.study-question-body').put(q);q.querySelectorAll('img[data-ghost]').forEach((im,i)=>{im.src=urls[i]});return out}}} /* measured with the answer's own photo in it (a guessed 96px left the question 1–2px off, 2026-12-26) */
 if(t!=='cloze')return null;
 // every blank open, and (computer) the explanation under the sentence; a phone hides that while measuring and folds it when it is too long
 const words=clozeKeys(c);if((s.opened||[]).length>=words.length)return null;const exp=innerWidth>850&&(c.back||c.explanation)?tpl(answerDisplay(ctx,c),'.study-text-stage'):null;
 return{key:words.join('\n')+(exp?.key||''),put(q){const shut=[...q.querySelectorAll('.blank:not(.revealed)')].map(e=>{const kids=[...e.childNodes],w=words[Number(e.dataset.index)]||'';e.replaceChildren(w);e.classList.add('revealed');if(blankWide(w)<=3.6)e.dataset.fits='';return()=>{e.classList.remove('revealed');delete e.dataset.fits;e.replaceChildren(...kids)}}),out=exp?.put(q);return()=>{out?.();shut.forEach(f=>f())}}}}
// The width the question has beside the open explanation, in px (--sx-pw): before the answer and while folded it wraps at exactly that width,
// so revealing / folding / unfolding never re-wraps it. Called by the text fitter before it measures (app).
export function sxPre(q){if(!q)return;const side=q.classList.contains('sx-pre')||q.classList.contains('side-exp')||q.classList.contains('has-side-answer')&&!q.classList.contains('photo-folded')&&!q.classList.contains('photo-kept');
 if(!side||splitNarrow()||typeof matchMedia!=='function'||!matchMedia('(min-width:1100px) and (min-height:580px)').matches){q.style.removeProperty('--sx-pw');q.classList.remove('has-sx');return}
 const b=q.querySelector(':scope>.study-question-body');if(!b)return;const bs=getComputedStyle(b);if(bs.overflowY==='visible'&&q.style.getPropertyValue('--sx-pw')){q.classList.add('has-sx');return} /* mid-animation (.flipping): the gutter isn't there — keep the value */const cs=getComputedStyle(q),wc=q.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight),g=Math.max(0,b.offsetWidth-b.clientWidth-(parseFloat(bs.borderLeftWidth)||0)-(parseFloat(bs.borderRightWidth)||0)),r=parseFloat(cs.getPropertyValue('--sxr'))||.42;
 const w=(wc-18)*(1-r)-g-(q.classList.contains('study-type-mcq')?3:0);q.style.setProperty('--sx-g',g+'px');q.style.setProperty('--sx-pw',Math.max(120,Math.floor(w))+'px');q.classList.add('has-sx')}
const boxOf=el=>{const r=el.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height}};
// the card's pieces that move as they are; photos and choices have their own way of moving
function foldPieces(q){const out=[],own='.sx-panel,.sx-split,.answer,.choice[data-index],.zoom-frame,.stem-photo,.stem-one,img,.cover-over',walk=e=>{for(const x of e.children){if(x.matches(own))continue;if(x.matches('.study-card-head')||x.querySelector('.choice[data-index],.zoom-frame,.stem-photo,.stem-one'))walk(x);else out.push(x)}};const b=q.querySelector(':scope>.study-question-body');if(b)walk(b);return out}
function sideFold(){const h=document.documentElement,q=document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question'),on=!h.classList.contains('sx-folded'),panel=q?.querySelector(SIDE_PARTS),bar=q?.querySelector('.sx-split'),
  turn=()=>{h.classList.toggle('sx-folded',on);try{localStorage.setItem('dc-side-fold',on?'1':'0')}catch{}if(!q)return;freeCard(q);sideTop();q._fitText?.();fitTables(q)};
 if(!panel?.animate||!motionOK()||splitNarrow()){turn();return}
 const body=q.querySelector(':scope>.study-question-body'),was={body:body&&boxOf(body),panel:boxOf(panel),pad:getComputedStyle(panel).padding,at:panel.scrollTop,bar:bar&&boxOf(bar),shots:shotsOf(q),pieces:foldPieces(q).map(e=>[e,boxOf(e)]),choices:[...q.querySelectorAll('.choice[data-index]')].map(e=>[e,{...boxOf(e),node:styledClone(e),...choiceBits(e)}])};
 q._foldStop?.();
 heldStart(()=>{turn();
  const D=320,ease=q.classList.contains('study-type-image')?photoEase:'cubic-bezier(.22,.75,.25,1)',tall=scrollBoxes(q).filter(e=>e.scrollHeight>e.clientHeight+2),run=[],go=(el,k,o)=>{const a=el.animate(k,{duration:D,easing:ease,...o});run.push(a);return a};
  const moves=was.pieces.map(([e,o])=>{const r=boxOf(e);if(!r.w||!o.w)return null;const mid=Math.abs(r.w-o.w)>1&&getComputedStyle(e).textAlign==='center',dx=o.x-r.x+(mid?(o.w-r.w)/2:0),dy=o.y-r.y;return Math.abs(dx)+Math.abs(dy)>=1?[e,dx,dy]:null}).filter(Boolean),bx=bar&&was.bar?was.bar.x-boxOf(bar).x:0;
  for(const [e,dx,dy] of moves)go(e,[{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}]);
  run.push(...carryPhotos(q,was.shots,D,ease));for(const [e,o] of was.choices)morphChoice(e,o,D,ease,{clamp:tall.length>0});
  if(Math.abs(bx)>=1)go(bar,[{transform:'translateX('+bx+'px)'},{transform:'none'}]);
  // opening: the choices start as wide as they were, so the question's column must not cut them off at its new, narrower edge
  let back=()=>{};const room=!on&&q.classList.contains('has-side-answer')&&was.body?was.body.w-boxOf(body).w:0;if(room>1){const cs=getComputedStyle(body);pin(body,{'margin-right':parseFloat(cs.marginRight)-room+'px','padding-right':parseFloat(cs.paddingRight)+room+'px'});back=()=>{for(const k of ['margin-right','padding-right'])body.style.removeProperty(k)}}
  const curtain=(a,b)=>{const r=' round '+rad(getComputedStyle(panel).borderRadius);return[{clipPath:'inset(0 0 0 '+a+r+')'},{clipPath:'inset(0 0 0 '+b+r+')'}]};
  if(on&&was.panel.w){ // it leaves as it was, held where it stood, while the card under it already has its new layout
   const o=was.panel,css={position:'fixed',left:o.x+'px',top:o.y+'px',right:'auto',bottom:'auto',width:o.w+'px',height:o.h+'px','max-height':'none','min-height':'0',margin:'0',padding:was.pad,'box-sizing':'border-box',overflow:'hidden',opacity:'1','z-index':'6','content-visibility':'visible'};pin(panel,css);panel.scrollTop=was.at;
   const r=boxOf(panel);if(Math.abs(r.x-o.x)+Math.abs(r.y-o.y)>.5)pin(panel,{left:2*o.x-r.x+'px',top:2*o.y-r.y+'px'}); // (fixed to a box of the page, not to the window)
   back=()=>{for(const k of Object.keys(css))panel.style.removeProperty(k)};go(panel,curtain('0px','100%'),{fill:'forwards'});for(const c of panel.children)go(c,[{opacity:1},{opacity:0}],{duration:Math.round(D*.6),easing:'ease-in',fill:'forwards'})}
  else if(!on){go(panel,curtain('100%','0px'));for(const c of panel.children)go(c,[{opacity:0},{opacity:1}],{duration:Math.round(D*.45),easing:'ease-out'})}
  if(run.length)stillCard(q,run,tall);
  let live=true;const end=()=>{if(!live)return;live=false;if(q._foldStop===stop)q._foldStop=null;back();for(const a of run)try{a.cancel()}catch{}},stop=q._foldStop=end;Promise.allSettled(run.map(a=>a.finished)).then(end);setTimeout(end,1500)})}
// 해설 글자 미리 그리기 (user 2026-12-21 '해설 켜진 상태 애니가 처음 열면 항상 버벅'): the first time a Korean explanation is drawn, every one of its
// glyphs is rasterized in that one frame — a long stall right inside the answer animation (480ms measured with a table explanation, nothing the
// second time). While the question is read, a copy of the explanation is drawn once inside the card at 1/255 opacity, so its glyphs are ready.
let warmT=0;
export function warmGlyphs(ctx){clearTimeout(warmT);const s=ctx.session,c=current(ctx);if(!s||s.complete||s.submitted||!c||!String(c.explanation||'').trim())return;
 warmT=setTimeout(()=>{const q=document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question');if(!q||q.querySelector(':scope>.sx-warm')||ctx.session!==s||s.submitted||current(ctx)?.id!==c.id)return;
  const w=document.createElement('div');w.className='sx-warm';w.setAttribute('aria-hidden','true');w.inert=true;w.innerHTML='<div class="explanation-text">'+explanationHtml(c.explanation)+'</div>';q.append(w);setTimeout(()=>w.remove(),1200)},300)}
export function bindCardHead(){placeOpts();keepTyping();noCardScroll();sideTop();fitTables(document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question'));if(sideWide()&&!document.documentElement.classList.contains('sx-folded'))sizeSide(document.querySelectorAll('.active-study>.study-stage:not(.swipe-peek-stage)>.question.has-side-answer>.answer,.active-study>.study-stage:not(.swipe-peek-stage)>.question.side-exp>.study-question-body>.sx-panel'));
 { /* the top bar ends where the card squares end (the position button sits to their right) — user 2026-12-12 */ const st=document.querySelector('.active-study'),pos=st?.querySelector('.strip-row>.study-jump-open');if(st){if(pos)st.style.setProperty('--pos-w',(pos.getBoundingClientRect().width+parseFloat(getComputedStyle(pos.parentElement).columnGap||8))+'px');else st.style.removeProperty('--pos-w')}}
 if(!pinBound){pinBound=true;addEventListener('scroll',queuePin,{capture:true,passive:true});addEventListener('resize',queuePin,{passive:true})}
 queuePin();let n=0;const still=()=>{if(scrollY>0)return false;for(let e=document.querySelector('.active-study .study-card-head');e;e=e.parentElement)if(e.scrollTop>0)return false;return true} /* nothing scrolled: the row is where it belongs, no need to measure it on every frame of the reveal */;
 let away=false;const follow=()=>{if(n%5===0)away=!still();if(n===0||n===44||away)pinTick();if(++n<45)requestAnimationFrame(follow)};requestAnimationFrame(follow); // keep pinned through reveal/grading animations
}
// Photos of the cards around the current one are fetched and decoded ahead (while nothing else is happening), so the next card's
// photo is ready the moment it is drawn: no decode pause, no photo popping in after the text was sized (2026-12-13).
const warmed=new Map(),WARM=typeof matchMedia==='function'&&matchMedia('(hover:none)').matches?10:24;
// A photo read ahead is 2–6MB once it is drawn out: those around the card stay (now), the others go at once — the oldest first (2026-12-28 '한참 공부 중인데 튕김')
const coolOld=(now=new Set())=>{for(const [u,im] of warmed){if(warmed.size<=WARM)break;if(now.has(u))continue;warmed.delete(u);im.removeAttribute('src')}};
function cardUrls(state,c){if(!c)return [];const refs=[...(c.backMedia||[]),...(c.optionMedia||[]).flat()].filter(Boolean);return [...(c.frontMedia||[]).flatMap((_,i)=>photoMasks(c,i).length?[cardPhoto(state,c,i),cardPhoto(state,c,i,{open:true})] /* covered and answered: both ready */:[cardPhoto(state,c,i)]),...refs.map(r=>mediaUrl(state,r))].filter(u=>u&&!isWaiting(u))}
export function warmNeighbours(ctx){const s=ctx.session;if(!s||s.complete)return;const coming=comingRefs(ctx,10).filter(r=>!photos.has(r));if(coming.length)photos.load(coming,{strict:false}).then(()=>{if(ctx.session===s)warmNear(ctx)},()=>{});warmNear(ctx)}
function warmNear(ctx){const s=ctx.session;if(!s||s.complete)return;const at=[nextIndex(ctx,s),s.i-1,s.i,nextIndex(ctx,{...s,i:Math.min(s.ids.length-1,nextIndex(ctx,s))})];
 const late=coversReady(ctx.state,at.map(j=>j>=0&&j<s.ids.length?cardById(ctx.state,s.ids[j]):null));if(late)late.then(()=>{if(ctx.session===s)warmNear(ctx)}); // their labels are looked at first
 const now=new Set();for(const j of at){const c=j>=0&&j<s.ids.length?cardById(ctx.state,s.ids[j]):null;for(const u of cardUrls(ctx.state,c)){now.add(u);if(warmed.has(u)){const v=warmed.get(u);warmed.delete(u);warmed.set(u,v);continue}const im=new Image();im.decoding='async';im.src=u;im.decode?.().catch(()=>{});warmed.set(u,im)}}coolOld(now)}
// The neighbouring card rendered with the real study view on a copy of the session (nothing in the real session changes, except that an MCQ's
// shuffled order is decided now and kept, so the card opens with the same choice order the stand-in showed).
function neighbourCard(ctx,j){const s=ctx.session;if(!s||j<0||j>=s.ids.length)return null;let t;try{t=copyData(s)}catch{return null}
 const saved=ctx.session;let html='',ghost=null;try{ctx.session=t;capture(t);t.i=j;t.jumping=true;prepare(ctx);t.jumpOpen=false;html=studyViewBase(ctx);ghost=fitGhost(ctx)}catch(err){console.warn(err);return null}finally{ctx.session=saved}
 const cid=s.ids[j];if(!s.attempts[cid]&&t.choices?.length)s.attempts[cid]={submitted:false,answer:'',selected:-1,selectedIndices:[],opened:[],rating:'',ratingTrigger:'',attemptId:t.attemptId,choices:[...t.choices]};
 const box=document.createElement('div');box.innerHTML=html;const qn=box.querySelector('.study-stage>.question');if(!qn)return null;for(const e of [qn,...qn.querySelectorAll('[id]')])e.removeAttribute('id');for(const im of qn.querySelectorAll('img')){im.loading='eager';im.decoding='sync'}qn._ghost=ghost;return qn} // an off-screen lazy photo never loaded, so the stand-in showed an empty gap where the real card had its photo (2026-12-13)
// A light stand-in of the neighbouring card that rides right beside the real one while swiping (2026-12-12 '넘길 때 바로 옆에 다음 카드가 바로 뜨게').
function peekHTML(ctx,c){if(!c)return '<div class="peek-end"><b>✓</b><span>학습 완료</span></div>';const s=ctx.session,ord=c.type==='mcq'?(s.attempts?.[c.id]?.choices||(c.options||[]).map((_,k)=>k)):[];
 const front=c.type==='cloze'?esc(c.front||'').replace(/\{\{[^}]*\}\}/g,'<span class="peek-blank"></span>'):esc(c.front||'사진 카드'),img=(c.frontMedia||[])[0]?photoMasks(c,0).length?'<img class="peek-img" src="'+esc(cardPhoto(ctx.state,c,0))+'" alt="카드 이미지">':mediaImg(ctx.state,c.frontMedia[0],'peek-img'):'';
 return '<div class="peek-head"><span class="tag">'+typeNames[c.type]+'</span></div><div class="peek-body'+(c.type==='mcq'||c.type==='text'||c.type==='image'?'':' peek-center')+'">'+img+'<div class="peek-prompt">'+front+'</div>'+(c.type==='mcq'?'<div class="peek-choices">'+ord.map((k,n)=>'<div class="peek-choice"><span>'+(n+1)+'</span>'+esc((c.options||[])[k]||'')+'</div>').join('')+'</div>':'')+'</div>'}
// Flashcards: a tap on the card itself shows the answer, another tap shows the question again (user 2026-12-13)
let barPress=false; // the last press began on the explanation's bar: it slides away under the pointer, so its click lands on the card — folding the explanation also closed the answer (2026-12-26)
export function bindFlashTap(ctx){const q=document.querySelector('.active-study>.study-stage>.question.study-type-image.no-photo');if(!q||document.querySelector('.active-study #studyAnswer:not([disabled])'))return; // a 주관식 card without a photo: tap = 정답 ↔ 문제 (the answer box, when on, takes the taps)
if(batchOf(ctx.state,current(ctx))&&!ctx.session?.submitted)return; // 시험 모드: tapping must not show the answer before the end
 q.classList.add('flash-tap');
 q.addEventListener('click',e=>{const s=ctx.session,c=current(ctx);if(barPress||!s||s.busy||sliding||slidePending||s.complete||!['basic','text','image'].includes(c?.type)||e.target.closest('button,a,input,textarea,select,img,video,audio,.av-slot,summary,details,[data-action],[role=button],.stem-photo,[contenteditable]')||getSelection()?.toString())return;studyAction(ctx,{action:s.submitted?'study-retry-card':'study-submit'}).catch(ctx.fail)})}
// A table wider than the phone moves under the finger; turning the card took every sideways swipe, so its right side could not be reached (user 2026-12-24 '해설 볼 때 옆에 짤린다').
function sideScroller(el,q){for(;el&&el!==q;el=el.parentElement)if(el.scrollWidth-el.clientWidth>3&&/(auto|scroll)/.test(getComputedStyle(el).overflowX))return el;return null}
export function bindStudySwipe(ctx){ctx.swipeTo=null;{const idle=window.requestIdleCallback?f=>requestIdleCallback(f,{timeout:500}):f=>setTimeout(f,200);idle(()=>warmNeighbours(ctx))} /* on every device: it sat below the next line, so a computer never read a photo ahead — each one was measured as nothing, then popped in and the answer shrank (2026-12-26) */
 const q=document.querySelector('.active-study>.study-stage>.question'),wrap=q?.closest('.active-study');if(!q||!wrap||innerWidth>850&&!('ontouchstart' in window))return;let st=null,peek=null,peekDir=0,peekId=null;
 const handOver=()=>{const pq=peek?.querySelector('.question');ctx.peekFit=pq&&peekId?{id:peekId,style:pq.getAttribute('style')||''}:null}; // the real card starts with exactly the stand-in's fitted sizes
 // the card follows the finger sideways; the neighbour card rides right beside it. Past the threshold both slide one card over, then the real neighbour takes the stand-in's place.
 const GAP=14,blocked=()=>getSelection()?.toString()||document.querySelector('dialog[open],.image-viewer');
 const neighbour=dir=>{const s=ctx.session;if(!s)return undefined;if(dir>0){const j=nextIndex(ctx,s);return j<s.ids.length?cardById(ctx.state,s.ids[j]):null}return s.i?cardById(ctx.state,s.ids[s.i-1]):undefined};
 const built={},touchDevice=matchMedia('(hover:none)').matches;
 const placePeek=dir=>{if(peekDir===dir&&peek)return;if(peek){if(Object.values(built).some(b=>b.el===peek))peek.style.visibility='hidden';else peek.remove()}peek=null;peekDir=dir;peekId=null;const c=neighbour(dir);if(c===undefined)return;peekId=c?.id||null;
  const ready=built[dir];if(ready&&ready.id===peekId&&ready.el.isConnected){peek=ready.el;peek.style.visibility='';return} // built ahead while the card was resting
const w=wrap.getBoundingClientRect(),qr=q.getBoundingClientRect(),own=q.offsetParent===wrap,r=own?{left:w.left+wrap.clientLeft+q.offsetLeft,top:w.top+wrap.clientTop+q.offsetTop,width:q.offsetWidth,height:q.offsetHeight}:qr,j=dir>0?nextIndex(ctx,ctx.session):ctx.session.i-1; // untransformed size: a card already turned by the finger measures smaller, and the stand-in then got smaller text than the real card
  const real=c?neighbourCard(ctx,j):null; // the neighbour drawn exactly as it will open (same head row, text size and line breaks)
  if(real){peek=document.createElement('div');peek.className='study-stage swipe-peek-stage';peek.append(real);applySilhouettes(peek)}else{peek=document.createElement('div');peek.className='swipe-peek panel';peek.innerHTML=peekHTML(ctx,c)}
  peek.setAttribute('aria-hidden','true');peek.inert=true;peek.style.cssText='position:absolute;grid-area:auto;margin:0;left:'+(r.left-w.left-wrap.clientLeft)+'px;top:'+(r.top-w.top-wrap.clientTop)+'px;width:'+r.width+'px;height:'+r.height+'px;z-index:2;pointer-events:none;--fit:'+(getComputedStyle(q).getPropertyValue('--study-fit-font')||'17px');wrap.appendChild(peek);if(real){const fit=()=>{try{ctx.fitCard?.(real)}catch(err){console.warn(err)}};fit();real.addEventListener('load',fit,true)}built[dir]?.el!==peek&&built[dir]?.el.remove();built[dir]={id:peekId,el:peek}};
 // phones: build both neighbours while the card rests, hidden beside it — a swipe or ‹ › then only moves them (building one with a photo at the start of the slide was the stutter)
 const prebuild=(dirs=[1,-1])=>{if(!q.isConnected||st||peek||!dirs.length)return;if(sliding||ctx.session?.busy){setTimeout(()=>idleRun(()=>prebuild(dirs)),60);return} // still saving the last step: try again in a moment
  const dir=dirs[0];placePeek(dir);if(peek){peek.style.visibility='hidden';peek.style.transform=tf(dir>0?q.offsetWidth+GAP:-(q.offsetWidth+GAP))}peek=null;peekDir=0;peekId=null;if(dirs.length>1)idleRun(()=>prebuild(dirs.slice(1)))}; // one neighbour per idle moment, so no single task is long
 const idleRun=f=>window.requestIdleCallback?requestIdleCallback(f,{timeout:holding()?60:400}):setTimeout(f,holding()?0:150);if(touchDevice)idleRun(()=>prebuild());
 const tf=x=>{const w=q.offsetWidth||1,r=Math.max(-1,Math.min(1,x/w));return x?'perspective(1100px) translateX('+x+'px) rotateY('+(-r*24).toFixed(2)+'deg) scale('+(1-Math.abs(r)*.07).toFixed(3)+')':''}; // each card turns a little around its middle as it travels — a page-turn feel (user 2026-12-13 '약간 돌아가면서')
 const show=(dx,anim)=>{const w=q.offsetWidth;q.style.transform=tf(dx);if(peek){peek.style.transition=anim||'';peek.style.transform=tf(dx+(peekDir>0?w+GAP:-(w+GAP)))||'none'}};
 const reset=animate=>{q.classList.remove('swiping');if(animate){const t='transform .3s cubic-bezier(.2,.9,.3,1.12)';q.style.transition=t;show(0,t);const p=peek;setTimeout(()=>{q.style.transition='';if(p&&Object.values(built).some(b=>b.el===p))p.style.visibility='hidden';else p?.remove();if(peek===p){peek=null;peekDir=0}},280)}else{q.style.transform='';peek?.remove();peek=null;peekDir=0}};
 // the phone ‹ › buttons play the same two-card slide a finger swipe does (user 2026-12-13 '화살표로 넘길 때도 손가락으로 넘기는 것처럼')
 ctx.swipeTo=(dir,action,opts)=>queueSlide(ctx,dir,action,opts);
 ctx.__slide=(dir,action,{dur=250,hold=false}={})=>new Promise(done=>{const s=ctx.session;if(!s||st||sliding||!q.isConnected||dir>0&&(examEnd(ctx,s)?.length||examEnd(ctx,s)&&justArrived(s))){done(false);return}placePeek(dir);if(!peek){done(false);return}
  sliding=true;const w=q.offsetWidth;q.classList.add('swiping');q.style.transition='';show(0);peek.getBoundingClientRect();const t='transform '+dur+'ms cubic-bezier(.33,.75,.25,1)';q.style.transition=t;show(-dir*(w+GAP),t);
  setTimeout(async()=>{await whenIdle(s);handOver();ctx.swipeIn='peek';studyAction(ctx,hold?{action,hold:'1'}:{action}).catch(ctx.fail).finally(()=>{sliding=false;ctx.swipeIn=0;if(q.isConnected)reset(false);else{peek?.remove();peek=null}done(true)})},dur+10)});
 q.addEventListener('touchstart',e=>{const s=ctx.session;st=e.touches.length===1&&e.touches[0].clientX>=20/* the very edge is the phone's own 뒤로 swipe (2026-12-25) */&&s&&!sliding&&!e.target.closest('input,textarea,[contenteditable=true],.study-arrow,.av-slot,.zoom-frame.is-zoomed')&&!sideScroller(e.target,q)?{x:e.touches[0].clientX,y:e.touches[0].clientY,t:performance.now(),axis:'',dx:0}:null},{passive:true});
 q.addEventListener('touchmove',e=>{if(!st)return;if(e.touches.length>1){if(st.axis==='x')reset(true);st=null;return}const t=e.touches[0],dx=t.clientX-st.x,dy=t.clientY-st.y;
  if(!st.axis){if(Math.abs(dx)<9&&Math.abs(dy)<9)return;st.axis=Math.abs(dx)>Math.abs(dy)*1.2&&!blocked()?'x':'y';if(st.axis==='x'){q.classList.add('swiping');q.style.transition=''}}
  if(st.axis!=='x')return;if(e.cancelable)e.preventDefault();const dir=dx<0?1:-1;placePeek(dir);st.dx=dx;show(peek?dx:dx*.28)},{passive:false});
 const end=e=>{if(!st)return;const x=st;st=null;if(x.axis!=='x')return;const dx=x.dx,dt=performance.now()-x.t,s=ctx.session,w=q.offsetWidth||innerWidth;
  const fast=Math.abs(dx)>34&&Math.abs(dx)/dt>.45,go=e.type==='touchend'&&peek&&(Math.abs(dx)>=Math.min(110,w*.28)||fast)&&s&&ctx.route==='study'&&!blocked();
  if(!go){reset(true);return}
  if(dx<0&&examEnd(ctx,s)?.length){reset(true);studyAction(ctx,{action:s.rating?'study-next':'study-skip'}).catch(ctx.fail);return} // it will ask: the card springs back instead of leaving
  const dir=dx<0?1:-1,v=Math.abs(dx)/Math.max(dt,1),ms=Math.round(Math.max(130,Math.min(220,(w+GAP-Math.abs(dx))/Math.max(v,.9)))),t='transform '+ms+'ms cubic-bezier(.25,.8,.3,1)';q.style.transition=t;show(-dir*(w+GAP),t); // a quick flick finishes quickly, so the next card is ready for the next flick
  sliding=true;setTimeout(async()=>{await whenIdle(s);handOver();ctx.swipeIn='peek';studyAction(ctx,{action:dir>0?(s.rating?'study-next':'study-skip'):'study-prev'}).catch(ctx.fail).finally(()=>{sliding=false;ctx.swipeIn=0;if(q.isConnected)reset(false);else{peek?.remove();peek=null}})},ms+5)};
 q.addEventListener('touchend',end,{passive:true});q.addEventListener('touchcancel',end,{passive:true})}
export function bindStudyPanel(ctx){
 const s=ctx.session,input=document.getElementById('jumpSearch');if(!s||!input)return;
 const list=document.querySelector('.jump-list'),count=document.querySelector('.jump-count'),empty=document.querySelector('.jump-empty'),items=[...list.querySelectorAll('.jump-item')],words=new Map(),wordsOf=b=>{let w=words.get(b);if(w===undefined)words.set(b,w=jumpWords(cardById(ctx.state,s.ids[b.dataset.index])));return w};
 const apply=()=>{const terms=normalizeText(input.value).split(' ').filter(Boolean);let shown=0;for(const b of items){const ok=terms.every(t=>wordsOf(b).includes(t));b.parentElement.hidden=!ok;if(ok)shown++}count.textContent=terms.length?shown+'장 찾음 · 전체 '+items.length+'장':'전체 '+items.length+'장'+(count.dataset.exam||'');empty.hidden=shown>0;s.jumpQuery=input.value};
 input.addEventListener('input',apply);
 input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();items.find(b=>!b.parentElement.hidden)?.click()}});
 apply();
 const cur=list.querySelector('.jump-item.current');if(cur&&!input.value)cur.parentElement.scrollIntoView({block:'center'});
 if(s.jumpEnter!==false&&matchMedia('(hover:hover)').matches)input.focus({preventScroll:true});
}
// Keep the screen on while studying (2026-12-23: a phone went dark in the middle of a long 해설). Nothing is shown. The lock goes when the study
// screen is left, the tab is hidden, or nothing was touched for 5 minutes; the next tap or key takes it again. Unsupported or refused: nothing happens.
const AWAKE_MS=300000;let awake=null,awakeOn=false,awakeAsking=false,awakeTimer=0;
function dropAwake(){clearTimeout(awakeTimer);awakeTimer=0;const l=awake;awake=null;l?.release?.()?.catch?.(()=>{})}
async function touchAwake(){if(!awakeOn||document.hidden||!navigator.wakeLock?.request)return;clearTimeout(awakeTimer);awakeTimer=setTimeout(dropAwake,AWAKE_MS);if(awake||awakeAsking)return;
 awakeAsking=true;try{const l=await navigator.wakeLock.request('screen');if(!awakeTimer)l.release?.()?.catch?.(()=>{});else{awake=l;l.addEventListener?.('release',()=>{if(awake===l)awake=null})}}catch{}finally{awakeAsking=false}} // awakeTimer 0: left or hidden while it was being granted
export function keepAwake(on){if(on===awakeOn)return;awakeOn=on;if(on)touchAwake();else dropAwake()}
if(typeof document!=='undefined'){for(const t of ['pointerdown','keydown'])addEventListener(t,touchAwake,{capture:true,passive:true});document.addEventListener('visibilitychange',()=>{if(document.hidden)dropAwake();else touchAwake()})}
