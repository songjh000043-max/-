
import {bindTooltips} from './tooltips.mjs';
import * as M from './model.mjs';
import {flashWord,todayDue,$,esc,icon,ib,attrs,star,paletteHTML,bindPalette,syncPalette,pickedColor,choosePalette,library,canEdit,trashPicks,trashPickBar,trashCardFull,deckManager,searchView,favorites,favoriteCards,FAV_SORTS,trashView,typeNames,pathName,waitUrl,downloadJSON,downloadZip,downloadText,downloadCSV,rememberFolder,resultsLeft,moreResults,resultCards,studyCount,selectionBar,trashBar,STUDY_WHATS} from './library-ui.mjs';
import {SHORTCUTS,bindings,keyLabel,validCode,assignShortcut,eventCode} from './shortcuts.mjs';
import {changes as pairChanges,apply as pairApply,words as pairWords,nameOf as pairName,isPair,linkedAnswer} from './pair.mjs';
import {makeWorkshop,commitWorkshop,copyCards,workshopView,prefs,workshopChanged,workshopLinkedPlan,workshopStale,newDeckDraft,writtenRows,syncWorkshopStars,syncWorkshopPrefs,touchWorkshopPref,aiSteps,AI_TIPS,commitState,workSelectionBar,workInfo,workMatches,workCount} from './workshop.mjs';
import {bindDrag} from './drag.mjs';
import {bindTableTools} from './table-text.mjs';
import {bindDragSelect} from './drag-select.mjs';
import {bindShelf,shelfAction,shelfInput,shelfChange,historySnapshot,pushHistory,initShelf,stageTransfer} from './shelf.mjs';
import {initAccount} from './account.mjs';
import {backupFile,readBackup} from './storage.mjs';
import {photos,isCold} from './photos.mjs';
import {unpackFiles} from './pack-ui.mjs';
import {vault} from './vault.mjs';
import {makeVaultUI} from './vault-ui.mjs';
import {writePack} from './pack.mjs';
import {printDecks} from './print-export.mjs';
import {AI_FORMAT_PROMPT,AI_ASK,AI_GUIDE} from './ai-format.mjs';
import {initBack} from './back.mjs';
import {fixCards,fixText,answerCards,answerJSON,reviewList,kindOf,fixGuideHTML,deckLabels,splitByDeck,cardMoves,fixParts,partNames,fileGroups,updateTarget,onlyChanges} from './ai-fix.mjs';
import {keepIds,studyView,startStudy,studyAction,studyChange,studyKey,startDeckStudy,settleSaves,answersWaiting,forgetWaiting,bindFlashTap,startFolderStudy,cancelAuto,pauseStudy,leaveExam,mountAv,examInput,bindStudyPanel,bindStudySwipe,bindDockDrag,bindCardHead,bindLimit,limitChanged,warmGlyphs,bindArrowHold,quickCardForm,cardForAI,copyText,sxPre,studyCardKey,refreshStudyCard,fitGhost,keepAwake,coming,withComing} from './study.mjs';
import {applySilhouettes} from './silhouette.mjs';
import {coverUrl,coverMark,coverMasks,coverReady,learnCovers,markOf} from './masks.mjs';
import {missWindow,missCSV} from './misses.mjs';
import {uploadCard,uploading} from './upload-card.mjs';
import * as reports from './reports.mjs';
import {initTour} from './tutorial.mjs';
import * as points from './points.mjs';
import * as timer from './timer.mjs';
import * as limit from './limit.mjs';
import {pickBody,bindPick,pickValues,pickOne} from './deck-pick.mjs';
import {_setGames,_setGameUser,_setGameCloud,loadGames,games,gameMode,setGameMode,setGameAccount,pickGame,gameView,showGame,hideGame,closeGame,backGame,setGameHooks,PANE,clampPane,paneWidth,setPaneWidth,paneHidden,setPaneHidden,paneView} from './games-host.mjs';
import {validateCard,editorView,openEditor,editorAction,editorChange,editorInput,editorPaste,editorCopy,draftsView,draftBar,bulkView,openBulk,bulkAction,bulkInput,bulkPaste,importData,importDeckFiles,discardUnchangedBulk,importSummaryText,reviewItems,saveRows,saveHint,takeWriting,focusBulk,nextBulkCard} from './editor.mjs';
import {pdfView,openPDF,pdfAction,pdfChange,pdfInput,resumePDFDraft,savePDFDraft} from './pdf.mjs';
// Release stamp: must match sw.js CACHE (dc2-release-N), index.html ?v=N and style.css --dc-css-release (checked by npm test).
// An iPhone kept serving an old style.css with new scripts (2026-12-12: every new layout looked broken) — if the stylesheet
// on the page is not this release's, load it again bypassing every cache.
export const RELEASE=567;
{const v=getComputedStyle(document.documentElement).getPropertyValue('--dc-css-release').trim(),link=document.querySelector('link[rel="stylesheet"][href*="style.css"]');if(link&&v!==String(RELEASE))link.href='./style.css?v='+RELEASE+'&r='+Date.now()}
const main=$('#main'),dialog=$('#modal');
// The home list's own tiles. 최근 학습 shows one of them a second time (data-recent, library-ui.mjs recentStudy): that row is left out of the order, the
// selection and the list's motion, and anything that looks a row up by its id says which of the two it means (rowOfId).
const TILES='.foldertile:not([data-recent]),.decktile:not([data-recent])',rowKey=t=>t.dataset.rowKey||t.dataset.itemId,
 rowOfId=(sel,id,from=null)=>main.querySelector(sel+(from?.closest?.('[data-recent]')?'[data-recent]':':not([data-recent])')+'[data-item-id="'+CSS.escape(id)+'"]');
const ctx={state:M.empty(),route:'home',drive:'mine',folderId:null,deckId:null,query:'',filters:{kind:'all',type:'',rating:'',color:'',star:false},selectMode:false,selected:new Set(),trashSelected:new Set(),draftSelected:new Set(),draftSelectMode:false,visible:[],drafts:[],editing:null,bulk:null,pdf:null,session:null,suspendedStudy:null,locked:true,ready:false};
// 잠금 덱 (vault.mjs): whatever becomes ctx.state is the readable form; what is stored or sent is always vault.raw / vault.seal of it.
{let library=ctx.state;Object.defineProperty(ctx,'state',{enumerable:true,configurable:true,get:()=>library,set(s){library=vault.open(s)}})}
const sealed=async s=>(await vault.seal(s)).raw;
let accountHooks,db,writeQueue=Promise.resolve(),toastTimer,rendering=false,accountKey='v2:guest';
// iPhone Safari sometimes never answers an open request (neither success nor error): give up after 12 s so the caller can try again or say so (2026-12-24)
function openDB(){return new Promise((yes,no)=>{let late=false;const t=setTimeout(()=>{late=true;no(Error('기기 저장소가 응답하지 않아요.'))},12000),ok=d=>{clearTimeout(t);if(late)d.close();else yes(d)},r=indexedDB.open('dailycards',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('data'))r.result.createObjectStore('data')};r.onsuccess=()=>ok(r.result);r.onerror=()=>{clearTimeout(t);no(r.error)}})}
// Photos live in their own entries ('m:'+hash) on this device; a saved library keeps its media map empty plus the list of keys
// (user 2026-12-18 '기기 안 사진 보관 방식 바꿔서 진행' — every save used to rewrite all ~54MB of photos, ~0.13s frozen each time).
// A photo's key is the hash of its data, so an entry never changes: it is written once and read back when the library is read.
// The cloud format, card data and study records are unchanged. The first split keeps the old whole copy under ':before-photo-split'.
const MEDIA_ENTRY='m:',onDisk=photos.onDisk,splitChecked=new Set();
const isHolder=v=>v&&typeof v==='object'&&!Array.isArray(v)&&Array.isArray(v.cards)&&v.media&&typeof v.media==='object'&&!Array.isArray(v.media);
function holders(v,depth=0,out=[]){if(!v||typeof v!=='object'||depth>4)return out;if(isHolder(v)){out.push(v);return out}for(const x of Array.isArray(v)?v:Object.values(v))if(x&&typeof x==='object')holders(x,depth+1,out);return out}
// a copy of v where every library's media map is emptied (only the objects on the way are copied; nothing else is cloned)
function stripMedia(v,found,depth=0){if(!v||typeof v!=='object'||depth>4)return v;if(isHolder(v)){const keys=Object.keys(v.media);if(!keys.length&&!v.__mediaKeys)return v;found.push(v.media);return{...v,media:{},__mediaKeys:keys}}
 if(Array.isArray(v)){let changed=false;const a=v.map(x=>{const y=x&&typeof x==='object'?stripMedia(x,found,depth+1):x;if(y!==x)changed=true;return y});return changed?a:v}
 let out=null;for(const k of Object.keys(v)){const x=v[k];if(x&&typeof x==='object'){const y=stripMedia(x,found,depth+1);if(y!==x){out??={...v};out[k]=y}}}return out||v}
// the keys of a saved library's photos
const mediaRefs=h=>{const keys=new Set(Array.isArray(h.__mediaKeys)?h.__mediaKeys:[]);for(const c of [...h.cards,...(Array.isArray(h.trash)?h.trash.flatMap(e=>Array.isArray(e?.cards)?e.cards.map(r=>r?.item).filter(Boolean):[]):[])])for(const k of M.cardRefs(c))keys.add(k);for(const k of keys)if(M.isLink(k))keys.delete(k);return keys}; // a picture given by its internet address is not a stored photo (2026-12-25: 425 listed them and every cloud save stopped at '이미지 ID 오류')
// 2026-12-24 ('평생 로딩'): with a 471MB library, reading every photo at the start took more memory than an iPhone gives a page, so it was reloaded again
// and again. Since 2026-12-25 (사용자 '사진은 필요할 때만 받기') the start reads the text only: a stored photo is {cold:true} in the library and its data
// is brought when something needs it (photos.mjs: memory → this device → the server).
// iPhone Safari keeps a page that was left (another address in the same tab) frozen as it stands. What it was reading or writing never ended, and the app opened next in that tab waited for the
// storage for good: '학습 자료를 불러오는 중' ('평생 로딩', made to happen in the iPhone simulator 2026-12-28; tests/webkit/simulator.mjs). Letting it finish does not work there, dropping it does:
// what is under way when the page is put away is dropped and done again when the page comes back; nothing new is started in between. A page that is closed or reloaded ends its writes by itself.
const under=new Set();let away=null,comeBack=null;
function inStore(mode,fill,why){const go=()=>new Promise((ok,no)=>{const t=db.transaction('data',mode);let left=false,out;const me=()=>{left=true;try{t.abort()}catch{}},fail=e=>{under.delete(me);if(left)ok(Promise.resolve(away).then(go));else no(t.error||(e.type==='abort'&&why.abort?.())||Error(why.text))};under.add(me);
  t.oncomplete=()=>{under.delete(me);ok(typeof out==='function'?out():out)};t.onabort=fail;t.onerror=e=>{if(!left)fail(e)};try{out=fill(t.objectStore('data'),t)}catch(e){under.delete(me);throw e}});return away?away.then(go):go()}
window.addEventListener('pagehide',e=>{if(!e.persisted||away)return;away=new Promise(r=>comeBack=r);keepNote();for(const stop of [...under])stop()});
// back again: the writes go on. The app was opened anew in this tab meanwhile (뒤로 가기 to the old page) — that one took the answers and may have more by now: this page is read afresh, it writes nothing.
const TAB='dc-tab-start',tabStart=Date.now()+'-'+Math.random();const tabMark=()=>{try{return sessionStorage.getItem(TAB)}catch{return null}};
window.addEventListener('pageshow',()=>{if(!away)return;if(tabMark()!==tabStart&&tabMark()!==null){location.reload();return}away=null;comeBack();try{localStorage.removeItem(LEFT)}catch{}});
// the answers not in the library yet, put where writing ends at once; the next start hands them to the note it looks for anyway (takeBootNote)
const LEFT='dc-left-note';let noteNow=null;
function keepNote(){try{const bs=ctx.bootStudy,n=noteNow||(bs&&!wasOut()?[bs.key,bootDelta(bs.base,ctx.state)]:null);if(n?.[1])localStorage.setItem(LEFT,JSON.stringify({key:n[0],note:{delta:n[1],at:Date.now()}}))}catch(e){console.warn('note while leaving',e)}}
async function leftNote(){let n=null;try{n=JSON.parse(localStorage.getItem(LEFT)||'null')}catch{}if(n?.key&&n.note?.delta)await storeOnce(n.key+PEND,n.note);try{localStorage.removeItem(LEFT)}catch{}}
const readTx=ask=>inStore('readonly',ask,{text:'기기 저장소를 읽지 못했어요.'});
const readRaw=key=>readTx(os=>{const r=os.get(key);return()=>r.result});
async function readOnce(key){const value=await readRaw(key);for(const h of holders(value)){for(const k of mediaRefs(h))h.media[k]??={cold:true};delete h.__mediaKeys}return value}
const reopen=async()=>{try{db?.close()}catch{}db=await openDB()};
const photoDisk={ready:null,async read(keys){const ask=()=>readTx(os=>{const all=keys.map(k=>[k,os.get(MEDIA_ENTRY+k)]);return()=>new Map(all.map(([k,r])=>[k,r.result]).filter(([,v])=>v))});try{return await ask()}catch(e){await reopen();return ask()}},
 async write(k,v){const put=()=>inStore('readwrite',os=>{os.put(v,MEDIA_ENTRY+k)},{text:'기기에 사진을 저장하지 못했어요.'});try{return await put()}catch(e){if(e?.name==='QuotaExceededError')throw e;await reopen();return put()}},
 async remove(keys){await inStore('readwrite',os=>{for(const k of keys)os.delete(MEDIA_ENTRY+k)},{text:'기기의 사진을 지우지 못했어요.'})}};photos.attachDisk(photoDisk);M.packed.disk=onDisk;
// photos nobody uses any more leave this device (2026-12-27: a 묶음 brings thousands): only the named keys, and only when no library kept here — the
// open one, other accounts', drafts, copies made before a restore — nor a card file waiting in a deck being edited names them.
// waits: those that were on this device alone (S-032) — their encrypted copy stays under the old name (vault.mjs keepLink)
async function sweepPhotos(keys,waits=[]){const left=new Set(keys);const spare=o=>{for(const h of holders(o))for(const k of mediaRefs(h))left.delete(k)};
 const files=async list=>{for(const d of list||[])for(const a of d?.attachments||[])if(left.size&&a?.file&&/\.(json|txt)$/i.test(a.name||a.file.name||''))for(const k of (await a.file.text()).match(/\b[a-f0-9]{64}\b/g)||[])left.delete(k)};
 if(!left.size||!db)return 0;for(const k of Object.keys(ctx.state.media||{}))left.delete(k);if(!left.size)return 0;
 for(const k of await readTx(os=>{const r=os.getAllKeys();return()=>r.result})){if(!left.size)return 0;if(typeof k==='string'&&(k.startsWith(MEDIA_ENTRY)||k.startsWith(PART)))continue;const v=await readRaw(k);spare(v);if(Array.isArray(v))await files(v)}
 for(const o of [ctx.state,ctx.work?.workshop,ctx.work?.state,ctx.work?.bulk,ctx.drafts])spare(o);for(const r of ctx.work?.bulk?.rows||[])for(const k of M.cardRefs(r))left.delete(k);await files([...(ctx.drafts||[]),ctx.work?.workshop]);
 for(const k of waits)if(left.has(k)&&await vault.keepLink(k))left.delete(k);
 if(left.size)await photos.drop([...left]);return left.size}
// 영구 삭제: the photos only the purged cards had
async function purgeTrash(ids,o){const had=Object.keys(ctx.state.media||{});await mutate(s=>M.purge(s,ids||s.trash.map(e=>e.id)),o);const gone=had.filter(k=>!ctx.state.media[k]);if(gone.length)setTimeout(()=>sweepPhotos(gone).catch(e=>console.warn('sweep',e)),1500)}
// which photos this device has (their keys only)
const knowDisk=()=>readTx(os=>{const r=os.getAllKeys(IDBKeyRange.bound(MEDIA_ENTRY,'m;',false,true));return()=>r.result}).then(keys=>{for(const k of keys)onDisk.add(k.slice(MEDIA_ENTRY.length));if(ctx.route==='settings'&&ctx.ready)draw()},e=>console.warn('photo keys',e));
// pieces of the newest save that have come in so far (remote.mjs bring): kept until that save is stored whole, so a page that is thrown away in the middle goes on from there
const PART='part:',partWaits=new Set();
ctx.parts={many:hashes=>readTx(os=>{const all=hashes.map(h=>[h,os.get(PART+h)]);return()=>new Map(all.map(([h,r])=>[h,r.result]).filter(([,v])=>typeof v==='string'))}),
 put(h,text){const p=inStore('readwrite',os=>{os.put(text,PART+h)},{text:'piece'}).catch(e=>console.warn('piece not kept',e?.name||e)).finally(()=>partWaits.delete(p));partWaits.add(p);return p},
 async clear(){await Promise.allSettled([...partWaits]);await inStore('readwrite',os=>{os.delete(IDBKeyRange.bound(PART,PART+'~'))},{text:'pieces'})}};
async function read(key){try{return await readOnce(key)}catch(e){await reopen();return readOnce(key)}}
function storeOnce(key,value){return inStore('readwrite',(os,t)=>{const found=[],slim=stripMedia(value,found),fresh=new Set();
 for(const m of found)for(const [k,v] of Object.entries(m))if(!onDisk.has(k)&&!fresh.has(k)&&typeof v?.data==='string'){fresh.add(k);os.put(v,MEDIA_ENTRY+k)} // only photos this device has not stored yet; one that is not in memory has nothing to write
 if(key===accountKey&&found.length&&!splitChecked.has(key)){splitChecked.add(key);const g=os.get(key);g.onsuccess=()=>{const old=g.result;if(old&&holders(old).some(h=>Object.keys(h.media).length&&!h.__mediaKeys)){const b=os.getKey(key+':before-photo-split');b.onsuccess=()=>{if(b.result===undefined)os.put(old,key+':before-photo-split');os.put(slim,key)}}else os.put(slim,key)}}
 else os.put(slim,key);
 const undo=()=>splitChecked.delete(key);t.addEventListener('abort',undo);t.addEventListener('error',undo);return()=>{for(const k of fresh)onDisk.add(k)}},{text:'기기 저장에 실패했어요.',abort:()=>Object.assign(Error('기기 저장이 중단됐어요.'),{name:'IDBAbort'})})}
// iPhone Safari drops the IndexedDB connection after the app sleeps or under storage pressure; the next write then aborts without an error object,
// which showed up as '하지 못했어요. 한 번 더 해 보고, 안 되면 앱을 새로고침해 주세요' on every card change (2026-12-13). Reopen the database once and write again before giving up.
// a library is stored in its sealed form whoever asks; a deck being edited (:drafts) stays on this device only and is dropped by 지금 잠그기
const closedCopy=v=>isHolder(v)?vault.raw(v):isHolder(v?.state)?{...v,state:vault.raw(v.state)}:v;
async function store(key,value){if(!key.endsWith(':drafts'))value=closedCopy(value);const note=key===accountKey&&!mutating&&!ctx.locked;if(note)await calm(8000,true);/* the cloud save's own notes: each writes the whole library once more, 30–60ms. They wait for a still moment on every screen, and what the cloud save works out next (its lists, as long again) waits for another one — a change being made lets them through at once (mutate) */try{const r=await storeOnce(key,value);if(note)await calm(4000,true);return r}catch(e){console.warn('IndexedDB write failed, reopening',e);try{db?.close()}catch{}try{db=await openDB();return await storeOnce(key,value)}catch(e2){throw e2 instanceof Error&&e2.message?e2:Error('기기 저장소에 저장하지 못했어요'+(e2?.name?' ('+e2.name+')':'')+'. 앱을 새로고침해 보세요.')}}}
// The message at the bottom glides up and fades in, and glides down and fades out (2026-12-13 '스르륵').
let toastOut=0;function hideToast(){const el=$('#toast');clearTimeout(toastTimer);if(el.hidden||el.classList.contains('leaving'))return;el.classList.add('leaving');clearTimeout(toastOut);toastOut=setTimeout(()=>{if(el.classList.contains('leaving')){el.hidden=true;el.classList.remove('leaving')}},260)}
// Never over something to press: the message sits above whatever is fixed to the bottom edge (학습 버튼 줄, 덱 편집·가져오기 시트…), measured each time.
function placeToast(el){const H=innerHeight,bars=new Set(main.querySelectorAll('.study-dock'));let lift=0;
 if(!document.documentElement.classList.contains('tour-on')){for(const x of [.15,.5,.85])for(const e of document.elementsFromPoint(innerWidth*x,H-6)){if(el.contains(e))continue;for(let n=e;n&&n!==document.body;n=n.parentElement)if(['fixed','sticky'].includes(getComputedStyle(n).position))bars.add(n)}
  for(const b of bars){const r=b.getBoundingClientRect();if(r.height&&r.top<H&&r.bottom>H-90&&r.top>H*.2)lift=Math.max(lift,H-r.top,b.offsetHeight)}}
 el.style.setProperty('--toast-lift',(lift?Math.round(lift)+10:0)+'px')}
function toast(message,undo,label='실행 취소'){clearTimeout(toastTimer);clearTimeout(toastOut);const el=$('#toast'),was=!el.hidden&&!el.classList.contains('leaving');el.classList.remove('leaving');el.replaceChildren(document.createTextNode(message));if(undo){const b=document.createElement('button');b.textContent=label;b.onclick=async()=>{hideToast();try{await undo()}catch(e){fail(e)}};el.append(b)}
 if(!was){el.hidden=false;el.classList.remove('entering');void el.offsetWidth;el.classList.add('entering')}liftToast(el);placeToast(el);toastTimer=setTimeout(hideToast,undo?5000:4000)}
// a window (dialog) sits in the top layer above everything: while one is open the message joins the top layer too (as a popover), so it shows over the window (2026-12-20: 파일 첨부 창의 알림이 창 뒤에 떴음)
function liftToast(el){if(!el.showPopover)return;const d=document.querySelector('dialog[open]');try{if(el.matches(':popover-open'))el.hidePopover();if(d){if(el.parentElement!==d)d.append(el); /* inside the window, or the open window makes it inert (실행 취소 could not be pressed) */if(!el.hasAttribute('popover'))el.setAttribute('popover','manual');el.showPopover()}else{el.removeAttribute('popover');if(el.parentElement!==document.body)document.body.append(el)}}catch{}}
$('#toast').addEventListener('click',e=>{if(e.target.closest('button'))return;hideToast()});
document.addEventListener('close',e=>{const el=$('#toast');if(e.target instanceof HTMLDialogElement&&e.target.contains(el)){try{if(el.matches(':popover-open'))el.hidePopover()}catch{}el.removeAttribute('popover');document.body.append(el)}},true); // the window closed with a message still up: the message stays, back on the page // tap a message to dismiss it (2026-12-13)
// the device is full: the browser's own English text is replaced only where it is shown (account.mjs reads the original error)
const noSpace=e=>e?.name==='QuotaExceededError';
function fail(e){console.error(e);if(e?.name==='AbortError'&&!e.message)return;reports.noteFault(e); /* a cancelled animation (Safari rejects .finished with an empty AbortError) is not a failure */if(noSpace(e))return toast('기기 저장 공간이 꽉 차서 저장하지 못했어요. 설정에서 백업을 내보낸 뒤 공간을 비워 주세요.');
 if(!e?.message||/^(Type|Reference|Range|Syntax)Error$/.test(e.name||''))return toast('하지 못했어요. 한 번 더 해 보고, 안 되면 알려 주세요.',()=>{openReport()},'오류 신고'); /* a fault of the site itself, not a message meant for the reader */toast(e.message)}
// the write itself copies them at once (storeOnce runs before this returns): a copy of our own first only doubled the wait at every letter written in a deck (2026-12-28 '렉')
function persistDrafts(){return store(accountKey+':drafts',ctx.drafts)}
// A working copy of the library for a change. Photos (media) are big strings that never change in place, so they are shared instead of
// copied (each entry object is still new): copying every photo on every card change made saving slow on photo-heavy decks (2026-12-13).
function cloneState(st){if(!st||typeof st!=='object'||!st.media||typeof st.media!=='object')return structuredClone(st);const out={};for(const k of Object.keys(st))out[k]=k==='media'?Object.fromEntries(Object.entries(st.media).map(([h,v])=>[h,v&&typeof v==='object'?{...v}:v])):M.clone(st[k]);M.keepWords(st.cards,out.cards);return out}
// A study record: only ratings · events · settings are copied; cards, decks, folders, media and trash are the very same objects, so fn must not
// change them (study.mjs persistNow only). Copying ~6,000 cards was most of each save — about 50ms on a phone, felt as a hitch (2026-12-23).
// The records already there and the other decks' places are shared too (2026-12-26: copying 25,000 records was another 20ms of every save): fn puts a new
// object in their place, it never changes one.
const lightState=st=>({...st,ratings:{...st.ratings},events:[...st.events],settings:{...st.settings,...(st.settings.sessions?{sessions:{...st.settings.sessions}}:{})}});
// 학습 중 저장은 화면이 가만히 있을 때 (2026-12-26 '계속 중간에 툭툭 끊기는'): writing the library holds the page ~20–50ms, and at a fixed time after a tap that landed in the
// next card's animation. It waits until nothing on the card moves and nothing was touched for a moment — 1.5s at most; a hidden page, or a change the user is waiting for, goes at once.
const calmWaits=new Set();let mutating=0;
const moving=()=>document.getAnimations?.().some(a=>a.playState==='running'&&Number.isFinite(a.effect?.getComputedTiming().endTime));
function calm(max=1500,anywhere=false){const off=()=>!anywhere&&!ctx.session;if(off()||document.hidden)return Promise.resolve();const t0=performance.now();return new Promise(ok=>{let t=0;const go=()=>{clearTimeout(t);calmWaits.delete(go);ok()},look=()=>{const now=performance.now();if(document.hidden||off()||now-t0>=max||now-lastInteraction>=350&&!activePointers.size&&!moving())go();else t=setTimeout(look,50)};calmWaits.add(go);look()})}
document.addEventListener('visibilitychange',()=>{if(document.hidden)for(const go of [...calmWaits])go()});
// 저장보다 화면 먼저 (user 2026-12-26 '다른 부분에도 이런 딜레이가 없는지 조사해서 싹다 없애'): ☆, 랜덤, 시험 모드, 정렬, 복제, 옮기기, 삭제, 복구 showed only after the whole library was written.
// The lists are now drawn from the changed copy just before it is written. ctx.state itself changes only once the write is done, exactly as before, so nothing unsaved is ever taken for saved;
// a write that fails puts the old screen back. ready: runs right before that draw (clearing the ticks), shown: right after it (the glide from the old places). first:false: wait for the save.
// unsaved: a change is on screen but not in ctx.state yet. Whatever reads the state to go on (starting a study, opening the deck editor) waits for it with landed() — 시험 모드 ON and ▶ right after it would start with the old setting and write that back.
// the library a drag began with may have taken in this device's own save since (the screen shows a change ~0.4s before it is stored): still the same lists.
// Without this a deck grabbed right after another change was let go of without a word (2026-12-27)
const grewInto=new WeakMap();ctx.sameLists=was=>{for(let x=was,i=0;x&&i<20;x=grewInto.get(x),i++)if(x===ctx.state)return true;return false};
let unsaved=0;const landed=async()=>{if(unsaved)await writeQueue.catch(()=>{})};
let withAnswers=false,draws=0;const DRAW_FIRST=new Set(['study','home','search','favorites','trash','settings']);
function drawAhead(next){const now=ctx.state;ctx.state=next;try{draw();return draws}catch(e){console.warn('draw ahead',e);return 0}finally{ctx.state=now}}
const painted=()=>new Promise(r=>{const t=setTimeout(r,60);requestAnimationFrame(()=>setTimeout(()=>{clearTimeout(t);r()},0))});
// 오프라인 (seat.mjs): another device saves. Studying goes on here in memory only; the library itself cannot be edited, so nothing written by hand is ever thrown away.
// Cards copied from the 공유 드라이브 into my own decks: their photos come onto this device at once, not only when they are saved — the drive may drop them meanwhile (2026-12-28)
function keepCopied(was,now){const had=new Set(was.cards.map(c=>c.id)),sh=new Set(now.decks.filter(d=>d.shared).map(d=>d.id)),refs=new Set();if(!sh.size)return;for(const c of now.cards)if(!had.has(c.id)&&!sh.has(c.deckId))for(const k of M.cardRefs(c))if(isCold(now.media[k])&&!onDisk.has(k)&&!photos.listed('mine',k))refs.add(k);if(refs.size)photos.download([...refs]).then(r=>{if(r.lost&&navigator.onLine)console.warn('copied photos not received yet',r.lost)}).catch(e=>console.warn('copied photos',e))}
photos.onLost=n=>toast('사진 '+n+'장은 이 기기에도 서버에도 없어서 빼고 저장했어요. 그 카드의 글과 기록은 그대로예요.');
const inMemory=()=>ctx.sandbox||ctx.bootStudy||ctx.waitStudy||ctx.out||null,OUT_EDIT='지금은 오프라인이라 덱과 카드는 고칠 수 없어요. 위의 ‘여기에 저장하기’를 누르면 고칠 수 있어요.';
const slimItem=({studySettings,star,...x})=>JSON.stringify(x),libraryChanged=(a,b)=>['folders','decks','cards'].some(k=>a[k].length!==b[k].length||a[k].some((x,i)=>x!==b[k][i]&&(x.id!==b[k][i].id||slimItem(x)!==slimItem(b[k][i]))))||a.trash.length!==b.trash.length;
// 공유 드라이브를 내 드라이브처럼 (관리자, 2026-12-28): on its page new things are made in it; toShared is on while something is being made there (mutate → adoptShared)
let toShared=false;const inShared=()=>ctx.route==='home'&&curDrive()==='shared'&&!!ctx.sharedDrive?.isAdmin&&!ctx.sandbox,inDrive=async fn=>{const was=toShared;toShared=inShared();try{return await fn()}finally{toShared=was}};
// 공유 드라이브에 올린 덱과 내 원본 (pair.mjs): what the admin changed in one of the two is offered for the other, once, when the page is quiet again. The change itself is saved by then.
// linked: decks the window about linked cards has just asked about ({asked, chosen, kept}) — a deck chosen there gets the rest of the change in the same save, one left out is not asked about again.
let pairing=null;function pairSoon(before,after,linked){if(pairing?.key!==accountKey){clearTimeout(pairing?.t);pairing={key:accountKey,first:before,steps:[],keep:new Set(),kept:new Set()}}const p=pairing;p.steps.push([before,after,linked]);clearTimeout(p.t);p.t=setTimeout(()=>askPair(p),500)}
const pairWait=()=>dialog.open||ctx.dragActive||ctx.work||ctx.locked||mutating||ctx.sandbox||['study','deck','editor','bulk','pdf','game'].includes(ctx.route)||typedIn(document.activeElement);
async function askPair(p){try{for(const [a,b,l] of p.steps.splice(0)){for(const d of l?.kept||[])p.kept.add(d);for(const c of pairChanges(a,b,{noRemove:new Set(l?.kept)}))if(!l?.asked.includes(c.to))p.keep.add(pairName(c))}
  if(!p.keep.size){if(pairing===p)pairing=null;return}if(pairWait()){p.t=setTimeout(()=>askPair(p),400);return}
  pairing=null;if(p.key!==accountKey||!ctx.sharedDrive?.isAdmin)return;const all=s=>pairChanges(p.first,s,{keep:p.keep,noRemove:p.kept});
  for(const up of [true,false]){const list=all(ctx.state).filter(d=>d.up===up);if(!list.length)continue;const w=pairWords(list);
   if(await ask(w.title,'<p><b>'+esc(w.names.join(', '))+'</b>'+(w.more?' 외 '+w.more+'개':'')+' '+w.kind+'에서 바꾼 것: <b>'+esc(w.what)+'</b></p><p>'+(up?'공유 드라이브에 올려 둔 '+w.kind+'에도 똑같이 바꿔요. <b>모두에게 바로 보여요.</b>'+(w.gone?' 지운 카드 '+w.gone+'장은 모두에게서 지워져요.':''):'내 드라이브의 원본 '+w.kind+'에도 똑같이 바꿔요.')+'</p>',{ok:w.ok,cancel:w.no})!==true||p.key!==accountKey)continue;
   await mutate(s=>pairApply(s,all(s).filter(d=>d.up===up),validateCard),{paired:true});if(!up)toast('내 드라이브에도 반영했어요.')}
 }catch(e){console.warn('pair',e);toast((e?.message||'반영하지 못했어요.')+' 고친 쪽은 저장돼 있어요.')}}
async function mutate(fn,{render=true,allowShared=false,light=false,first=true,mirror=false,paired=false,linked=null,ready,shown}={}){const top=toShared;
 if(ctx.locked)throw Error('자료를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.');
 const key=accountKey;mutating++;for(const go of [...calmWaits])go();
 const job=writeQueue.catch(()=>{}).then(async()=>{if(key!==accountKey||ctx.locked)throw Error('계정이 바뀌었어요.');const expected=ctx.state,sb=inMemory();
  if(sb){const next=light?lightState(expected):cloneState(expected),result=await fn(next);M.validate(next);if(inMemory()!==sb||ctx.state!==expected)return result;if(sb===ctx.out&&!light&&!allowShared&&libraryChanged(expected,next))throw Error(OUT_EDIT);ctx.state=next;if(sb===ctx.bootStudy)noteBootStudy();if(render){ready?.();draw();shown?.()}return result} // 둘러보기: the practice library lives in memory only — never stored, synced or pushed to the 공유 드라이브
  let next=light?lightState(expected):cloneState(expected);const result=await fn(next),pairs=!light&&!allowShared&&!paired&&!!ctx.sharedDrive?.isAdmin;if(pairs&&linked?.chosen.length){const go=pairChanges(expected,next,{noRemove:new Set(linked.kept)}).filter(d=>linked.chosen.includes(d.to));if(go.length)pairApply(next,go,validateCard)}points.stamp(next);timer.stamp(next);if(!allowShared&&ctx.sharedDrive?.isAdmin)M.adoptShared(next,new Set([...expected.folders,...expected.decks].map(x=>x.id)),top);M.validate(next);const touchedShared=!allowShared&&(M.sharedChanged(expected,next)||!!ctx.sharedDrive?.isAdmin&&M.sharedReordered(expected,next));if(touchedShared&&!ctx.sharedDrive?.isAdmin)throw Error(M.SHARED_LOCKED);if(ctx.state!==expected||ctx.locked||key!==accountKey)throw Error('그사이 자료가 바뀌었어요. 다시 해 주세요.');
  const out=light?[]:vault.leaving(next,expected);if(out.length&&!await ask('일반 덱으로 나가요','<p>잠금 덱의 카드 '+out.length.toLocaleString('ko-KR')+'장이 잠그지 않은 덱에 들어가요. 그 카드는 암호화가 풀려 서버에 그대로 저장돼요.</p>',{ok:'그래도 넣기'}))throw Error('넣지 않았어요. 바뀐 것은 없어요.');
  let ahead=0,made=null;if(render&&first&&!document.hidden&&!ctx.work&&DRAW_FIRST.has(ctx.route)){ready?.();ahead=drawAhead(next);if(ahead){unsaved++;shown?.();if(pendingActions)await painted()}} /* only behind a pressed button: the server's copy is never taken in meanwhile */
  try{if(ahead&&(ctx.state!==expected||ctx.locked||key!==accountKey))throw Error('그사이 자료가 바뀌었어요. 다시 해 주세요.');made=await vault.seal(next,expected);next=made.open;if(ctx.sync)await ctx.sync.persistLocal(made.raw,vault.raw(expected),{mirror});else await store(key,made.raw)}catch(e){if(ahead&&key===accountKey&&!ctx.locked)draw();throw e}finally{if(ahead)unsaved--}
  if(made.gone.length){const waits=made.gone.filter(k=>ctx.sync?.photoWaits?.(k));setTimeout(()=>sweepPhotos(made.gone,waits).catch(e=>console.warn('sweep',e)),1500);}
  grewInto.set(expected,next);ctx.state=next;if(render&&(!ahead||ahead!==draws)){if(!ahead)ready?.();draw();if(!ahead)shown?.()}if(!mirror)ctx.sync?.changed();if(pairs)pairSoon(expected,next,linked);if(next.cards.length>expected.cards.length)keepCopied(expected,next);if(touchedShared)pushShared(sharedCount(next)<sharedCount(expected)?'delete':'');return result}).finally(()=>{mutating--});writeQueue=job;return job
}
// 잠금 덱: read what is still closed though its key is here (first: these decks before the others), and put right what two devices left in the wrong form
async function settleVault({first=null}={}){const before=ctx.state;if(vault.waiting(before).length){await vault.prepare(before,{first});const job=writeQueue.catch(()=>{}).then(()=>{ctx.state=vault.open(vault.raw(ctx.state))});writeQueue=job;await job}
 if(vault.loose(ctx.state)&&!ctx.locked&&!inMemory())await mutate(()=>{},{render:false})}
// copies of the library kept on this device (before a merge, before a restore …) still have a deck's words from before it was locked: they are encrypted there too
async function sealOldCopies(ids,lock){const keys=(await readTx(os=>{const r=os.getAllKeys();return()=>r.result})).filter(k=>typeof k==='string'&&!k.startsWith(MEDIA_ENTRY)&&!k.startsWith(PART)&&k!==accountKey&&k!=='vault:keys'&&!k.endsWith(':drafts'));
 for(const k of keys)try{const v=await readRaw(k);let hit=false;for(const h of holders(v)){const decks=[...(h.decks||[]),...(h.trash||[]).flatMap(e=>(e.decks||[]).map(r=>r.item))].filter(d=>d&&ids.has(d.id)&&!d.lock);if(!decks.length||h.schema!==2)continue;for(const d of decks)d.lock=structuredClone(lock);
   h.media={...Object.fromEntries((h.__mediaKeys||[]).map(x=>[x,{cold:true}])),...h.media};const r=(await vault.seal(h)).raw;Object.assign(h,{cards:r.cards,trash:r.trash,settings:r.settings,media:r.media});delete h.__mediaKeys;hit=true}if(hit)await storeOnce(k,v)}catch(e){console.warn('old copy',k,e)}}
let vaultT=0;const vaultSoon=()=>{clearTimeout(vaultT);vaultT=setTimeout(async()=>{if(!vault.size||!vault.waiting(ctx.state).length&&!vault.loose(ctx.state))return;try{const had=vault.waiting(ctx.state).length;await settleVault();if(!had||dialog.open||ctx.dragActive)return;if(ctx.route==='study'){if(ctx.session&&!ctx.session.busy)refreshStudyCard(ctx,null)}else if(!ctx.work&&!typedIn(document.activeElement))draw()}catch(e){console.warn('vault settle',e)}},0)};
const vaultUI=makeVaultUI({ctx,ask:(...a)=>ask(...a),toast:(...a)=>toast(...a),draw:()=>draw(),mutate,settle:settleVault,landed:()=>landed(),closeDialog:()=>closeDialog(),persistDrafts:()=>persistDrafts(),sealOldCopies,sweep:keys=>sweepPhotos(keys),reload:()=>location.reload()});
ctx.openDecks=ids=>vaultUI.openDecks(ids);
// 타이머: its list, goal and times ride in the library (timer.stamp in mutate) — a change made on its page is saved at once, so the other devices get it with the next sync
// timer.mjs has already put it on this device by itself; the copy inside the library (what the other devices get) waits for a still moment, so it is not written in the frame that shows the press (2026-12-28 '렉')
let timerDue=false;function syncTimer(){if(ctx.locked||inMemory()||timerDue)return;timerDue=true;painted().then(()=>calm(3000,true)).then(()=>{timerDue=false;sendTimer()})}
function sendTimer(){if(ctx.locked||inMemory())return;mutate(()=>{},{render:false,light:true}).catch(e=>console.warn('timer sync',e))}
const runTimer=()=>{timer.pause(false);if(timer.follow(ctx))syncTimer()}; // a run opened from the 타이머 page: a 일시정지 left on ends, and the first one is the start
const timerAlive=()=>new Set([...ctx.state.decks.map(x=>x.id),...(ctx.state.trash||[]).flatMap(t=>(t.decks||[]).map(r=>r.item?.id))]); // a deck in the 휴지통 keeps its row: restored, it comes back with its time
let stopCapture=null,cancelDrag=null,cancelShelf=null;
let lastInteraction=performance.now(),pendingActions=0;const activePointers=new Set();
const touchUI=()=>{lastInteraction=performance.now()};
window.addEventListener('pointerdown',e=>{activePointers.add(e.pointerId);touchUI()},{capture:true,passive:true});
for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,e=>{activePointers.delete(e.pointerId);touchUI()},{capture:true,passive:true});
for(const type of ['keydown','input','click','focus'])window.addEventListener(type,touchUI,true);
const sortAnimations=new Set();
function cancelSortAnimation(){for(const animation of sortAnimations)animation.cancel();sortAnimations.clear()}
// 박스형 ↔ 목록형: every tile takes its new size at once and glides from its old place while its contents fade in (stretching it squashed the words).
function animateLibraryLayout(previous){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 for(const el of main.querySelectorAll(TILES)){
  const now=el.getBoundingClientRect(),prior=previous.get(el.dataset.itemKind+':'+el.dataset.itemId);
  if(!prior||!now.width||!now.height||Math.max(now.bottom,prior.bottom)<-40||Math.min(now.top,prior.top)>innerHeight+80)continue;
  const dx=prior.left-now.left,dy=prior.top-now.top;
  el.animate?.([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],{id:'library-sort',duration:300,easing:'cubic-bezier(.2,.8,.2,1)'});
  for(const child of el.children)child.animate?.([{opacity:.35},{opacity:1}],{duration:260,easing:'ease-out'});
 }
 const sw=main.querySelector('.layout-switch');if(sw){const to=sw.classList.contains('is-list')?'translateX(calc(100% + 2px))':'translateX(0)',from=to==='translateX(0)'?'translateX(calc(100% + 2px))':'translateX(0)';sw.animate?.([{transform:from},{transform:to}],{duration:260,easing:'cubic-bezier(.3,1.3,.5,1)',pseudoElement:'::before'})}
}
function animateLibrarySort(previous){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 let index=0;
 for(const el of main.querySelectorAll(TILES)){
  const now=el.getBoundingClientRect(),prior=previous.get(el.dataset.itemKind+':'+el.dataset.itemId);
  if(!prior||Math.max(now.bottom,prior.bottom)<0||Math.min(now.top,prior.top)>innerHeight+80)continue;
  const dx=prior.left-now.left,dy=prior.top-now.top;if(Math.abs(dx)<.5&&Math.abs(dy)<.5)continue;
  // FLIP: start at the actual previous location, not an arbitrary entrance offset.
  const animation=el.animate?.([{transform:'translate('+dx+'px,'+dy+'px)',opacity:1},{transform:'translate(0,0)',opacity:1}],{id:'library-sort',duration:250,delay:Math.min(index++*8,24),fill:'backwards',easing:'cubic-bezier(.22,.8,.25,1)'});
  if(animation){sortAnimations.add(animation);animation.finished.then(()=>sortAnimations.delete(animation),()=>sortAnimations.delete(animation))}
 }
}
// A drag or other immediate interaction uses the final layout, not animated coordinates.
// On the study screen the entering motion is only held while the finger is down: cancelling it there moved the button out from under the pointer (it was still 36px lower), so the release landed on the card and the click was lost — 돌아가기 pressed right after opening a deck did nothing.
// The other pages do the same for a press on a button, link or field; a press that can start a drag (a tile, its title, a folder's name) still jumps to the final layout first.
main.addEventListener('pointerdown',e=>{const study=ctx.route==='study',press=!study&&e.target.closest?.('button:not(.folder-open),a,input,select,textarea,label')&&!e.target.closest('[data-drag-kind]');if(!press)cancelSortAnimation();if(!study&&!press){cancelViewMotion();return}
 const all=()=>[...viewAnimations,...sortAnimations];for(const a of all()){const t=a.currentTime;a.pause();if(t!=null)a.currentTime=t} /* setting the time pauses it at once: a plain pause lets one more frame slip by */
 const go=()=>{removeEventListener('pointerup',go,true);removeEventListener('pointercancel',go,true);setTimeout(()=>{for(const a of all())if(a.playState==='paused')a.play()},0)};
 addEventListener('pointerup',go,true);addEventListener('pointercancel',go,true)},{capture:true});
function resetTransientUI(){
 cancelSortAnimation();cancelViewMotion();touchUI();activePointers.clear();cancelDrag?.();cancelShelf?.();stopCapture?.();
 setSidebar(false);
 // Cancel a closing shelf animation so its awaited promise cannot leave the panel inert.
 for(const el of main.querySelectorAll('.shelf-panel,.shelf-divider,.work-split'))for(const anim of el.getAnimations?.()||[])anim.cancel();
}
const workRoutes=['deck','editor','bulk','pdf'];
const active=()=>ctx.work&&workRoutes.includes(ctx.route)?ctx.work:ctx;
// Coming back to the home list (e.g. 돌아가기 from studying) returns to the same scroll position in the same folder.
// One spot per drive: 홈 (내 드라이브) and 공유 드라이브 (its own menu item since 2026-12-19) each come back where they were left.
const homeSpots={},curDrive=()=>ctx.drive==='shared'?'shared':'mine';
// A card or deck opened from the search results goes back (← 돌아가기, ← 덱 목록, 저장) to those results: same words, filters and scroll place. A menu goes to its own page.
let searchBack=null;const leftSearch=()=>({query:ctx.query,folder:ctx.folderId,y:window.scrollY});
function goBack(){const back=searchBack,studied=ctx.route==='study';if(!back){route('home');return}ctx.query=$('#globalSearch').value=back.query;$('#clearSearch').hidden=false;ctx.folderId=back.folder;route('search');window.scrollTo(0,back.y);
 if(studied&&ctx.filters.rating)settleSaves().catch(()=>{}).then(()=>{if(ctx.route==='search')draw()})} // the last answer is saved just after leaving: the 학습 상태 filter then takes it in
// ▶ 학습 on the search results (2026-12-23): a run without a deck is named 즐겨찾기 in study.mjs; this one says what it is, and its last screen goes back to the results
const searchRuns=new WeakSet();
function searchStudyText(html){const s=ctx.session;if(!s||s.deckId||s.folderId)return html;if(searchBack?.study)searchRuns.add(s);if(!searchRuns.has(s))return html;
 html=html.replace('title="즐겨찾기">즐겨찾기</h1>','title="검색 결과">검색 결과</h1>').replace('>즐겨찾기 학습</p>','>검색 결과 학습</p>');return searchBack?.study?html.replace('>홈으로 돌아가기</button>','>검색 결과로 돌아가기</button>'):html}
// the next 60 results are added a little before the end of the page is reached
let moreRows=null;
function bindMoreResults(){moreRows?.disconnect();moreRows=null;const panel=['search','favorites'].includes(ctx.route)&&main.querySelector('.result-list');if(!panel||!resultsLeft(ctx))return;
 moreRows=new IntersectionObserver(es=>{if(!es.some(e=>e.isIntersecting))return;moreRows.disconnect();panel.insertAdjacentHTML('beforeend',moreResults(ctx));if(resultsLeft(ctx))moreRows.observe(panel.lastElementChild)},{rootMargin:'1200px 0px'});const eye=moreRows;eye.observe(panel.lastElementChild);
 if(ctx.resultRows.n<60)setTimeout(()=>{if(moreRows!==eye||!panel.isConnected||ctx.resultRows.n>=60)return;eye.disconnect();panel.insertAdjacentHTML('beforeend',moreResults(ctx));if(resultsLeft(ctx))eye.observe(panel.lastElementChild)},250)} // a letter brings one windowful; the rest of the 60 comes when the typing pauses
function route(r){if(r==='game'&&!gameMode()||r==='reports'&&!ctx.sharedDrive?.isAdmin)r='home';if(r==='reports')setTimeout(loadReports,0);if(r!=='study'&&!workRoutes.includes(r))searchBack=null;if(r!=='search'&&!searchBack)ctx.filters={kind:'all',type:'',rating:'',color:'',star:false}; /* a filter left on hid results the next time, off screen on a phone (2026-12-24) */ if(ctx.route!==r){ctx.moreOpen=null;ctx.studyOpen=null;ctx.stepKey=null} /* a row tray never stays open across pages */ if(ctx.route==='home'&&r!=='home')homeSpots[curDrive()]={folder:ctx.folderId,y:drawerY??window.scrollY};if(!['settings','trash','favorites','drafts','timer','reports'].includes(r))ctx.suspendedStudy=null;if(ctx.route==='study'&&r!=='study'){cancelAuto();if(ctx.session){ctx.session.clock=0}}cancelDrag?.();cancelShelf?.();stopCapture?.();if(ctx.work&&!workRoutes.includes(r)){ctx.work.persistDrafts().catch(fail);ctx.work=null}if(r==='favorites')ctx.resultRows=null;ctx.route=r;ctx.selectMode=false;ctx.selected.clear();ctx.trashSelected.clear();ctx.draftSelected.clear();ctx.draftSelectMode=false;setSidebar(false);if(r!=='search'){ctx.query='';$('#globalSearch').value='';$('#clearSearch').hidden=true}draw();window.scrollTo(0,r==='home'&&homeSpots[curDrive()]?.folder===ctx.folderId?homeSpots[curDrive()].y:0)}
let themePending=null,themeShown=null,themeTurn=0,themeWait=0;
function applyTheme(){if(!ctx.ready)return;const t=themePending?.key===accountKey&&!ctx.locked?themePending.value:ctx.state.settings.theme;const dark=t==='dark'||t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches,root=document.documentElement;try{localStorage.setItem('dc2-theme-hint',dark?'dark':'light')}catch{}
 const paint=()=>{root.dataset.theme=dark?'dark':'light';document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#1a1a1c':'#ffffff');const toggle=$('#theme');toggle.setAttribute('aria-checked',String(dark));toggle.title=dark?'라이트 모드로 전환':'다크 모드로 전환'};
 if(themeShown===dark){if(!themeWait)paint();return}
 // The whole screen changes at once: colour transitions are off for the switch (each part had its own length, so titles and bars flipped
 // before their background) and the old and new picture cross-fade as one where the browser can.
 const first=themeShown===null,turn=++themeTurn,off=()=>{if(turn===themeTurn)root.classList.remove('theme-switching')};themeShown=dark;root.classList.add('theme-switching');
 if(!first&&document.startViewTransition&&!document.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches){themeWait=turn;const v=document.startViewTransition(()=>{if(themeWait===turn)themeWait=0;paint()});v.ready.catch(()=>{});v.finished.then(off,off)}
 else{themeWait=0;paint();requestAnimationFrame(()=>requestAnimationFrame(off))}}
async function setTheme(value){if(ctx.locked)return;if(themePending?.key===accountKey)return;const token={key:accountKey,value};themePending=token;applyTheme();try{await mutate(s=>s.settings.theme=value,{render:false})}finally{if(themePending===token)themePending=null;applyTheme()}}
// Keep a single indicator and the same menu buttons for the entire app lifetime.
let navMotion=null;
function positionNavCursor(root,move){
 const cursor=root.querySelector('.nav-cursor'),active=root.querySelector('[data-nav].active');
 if(!cursor)return;
 if(!active){navMotion?.cancel();navMotion=null;cursor.hidden=true;return}
 const top=active.offsetTop,height=active.offsetHeight,transform='translateY('+top+'px)',visible=!cursor.hidden;
 if(visible&&cursor.style.transform===transform&&cursor.style.height===height+'px')return;
 // Read the currently painted location, not the previous destination. This
 // also works when a new menu is clicked while the old animation is running.
 const from=visible?cursor.getBoundingClientRect():null,rootTop=root.getBoundingClientRect().top;
 navMotion?.cancel();navMotion=null;
 cursor.style.transform=transform;cursor.style.height=height+'px';cursor.hidden=false;
 if(move&&from&&from.height>0&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&Math.abs(from.top-rootTop-top)>.1){
  const animation=cursor.animate?.([{transform:'translateY('+(from.top-rootTop)+'px)',height:from.height+'px'},{transform,height:height+'px'}],{id:'nav-cursor-slide',duration:210,easing:'cubic-bezier(.35,0,.22,1)',fill:'none'});
  if(animation){navMotion=animation;animation.finished.then(()=>{if(navMotion===animation)navMotion=null},()=>{if(navMotion===animation)navMotion=null})}
 }
}
// 학습 포인트: 사이드바 메뉴 아래 한 줄 (points.mjs — 학습하면 쌓이고 게임·테마에 씀)
function pointsChip(){let el=document.getElementById('pointsChip');if(!el){el=document.createElement('div');el.id='pointsChip';el.className='points-chip';el.title='학습 포인트 — 카드를 학습하면 쌓여요 (학습 모드 1점 · 시험 모드 정답 2점, 오답 1점)';el.innerHTML='<span>학습 포인트</span><b></b>';$('#nav').after(el)}const b=el.querySelector('b'),v=points.balance()+' P';if(b.textContent!==v){const first=!b.textContent;b.textContent=v;if(!first)b.animate?.([{transform:'scale(1.25)'},{transform:'none'}],{duration:260,easing:'ease-out'})}}
// 오류 신고 (reports.mjs): under the points, on every screen's menu
const ROUTE_NAMES={home:'홈',deck:'덱 편집',search:'검색',favorites:'즐겨찾기',trash:'휴지통',timer:'타이머',settings:'설정',game:'게임',drafts:'임시 저장',editor:'카드 쓰기',bulk:'카드 확인',pdf:'PDF 가져오기',study:'학습',reports:'신고함'};
function openReport(start=''){const c=ctx.route==='study'&&ctx.session?M.cardById(ctx.state,ctx.session.ids?.[ctx.session.i]):null;return reports.reportWindow({ask,toast,reports:()=>ctx.sandbox?null:ctx.sharedDrive?.reports||null,where:(ctx.drive==='shared'&&ctx.route==='home'?'공유 드라이브':ROUTE_NAMES[ctx.route]||ctx.route)+(c?' · '+({mcq:'객관식',text:'주관식',image:'주관식(사진)',cloze:'빈칸',basic:'기본',occlusion:'사진 가리기'}[c.type]||c.type):''),app:RELEASE},start)}
function reportChip(){if(document.getElementById('reportChip'))return;const b=document.createElement('button');b.id='reportChip';b.type='button';b.innerHTML=icon('info')+'<span>오류 신고</span>';b.onclick=()=>{setSidebar(false);openReport().catch(fail)};(document.getElementById('pointsChip')||$('#nav')).after(b)}
// what could not be sent before goes now; the admin is told how many new ones there are
let reportsAt=0;
async function reportsSoon(){const r=ctx.sharedDrive?.reports;if(!r||ctx.sandbox||Date.now()<(ctx.quotaUntil||0)||Date.now()-reportsAt<60000)return;reportsAt=Date.now();try{const n=await reports.sendWaiting(r);if(n)toast('적어 둔 신고 '+n+'건을 보냈어요.')}catch(e){console.warn('reports',e)}
 if(!ctx.sharedDrive?.isAdmin)return;try{const was=reports.box.count;reports.box.count=await r.fresh();nav(false);if(reports.box.count>was&&ctx.route!=='reports'&&ctx.route!=='study')toast('새 신고가 '+reports.box.count+'건 있어요.',()=>navigateMenu('reports'),'보기')}catch(e){console.warn('reports count',e?.message)}}
async function loadReports(){const r=ctx.sharedDrive?.reports,b=reports.box;if(!r||b.loading)return;b.loading=true;b.error='';if(ctx.route==='reports')draw();try{b.rows=await r.list();b.count=b.rows.filter(x=>x.status!=='done').length}catch(e){console.warn('reports',e);b.error='신고를 불러오지 못했어요: '+(e?.message||'인터넷 연결을 확인해 주세요.')}finally{b.loading=false;if(ctx.route==='reports')draw();else nav(false)}}
points.onChange(()=>{pointsChip();const pill=document.querySelector('.game-page .points-pill');if(pill)pill.textContent=points.balance()+' P';const sp=document.getElementById('pointsNow');if(sp)sp.textContent=points.balance()+' P'});
function nav(place=true){
 const root=$('#nav'),items=[['home','home','홈'],['shared','users','공유 드라이브'],['favorites','star','즐겨찾기'],['timer','clock','타이머'],['trash','trash','휴지통'],['settings','settings','설정']];
 if(!root.querySelector('.nav-cursor')){
  root.innerHTML='<span class="nav-cursor" aria-hidden="true" hidden></span>'+items.map(([r,i,label])=>'<button type="button" data-nav="'+r+'" '+(r==='home'?'data-drop-folder=""':'')+'>'+icon(i)+'<span>'+label+'</span></button>').join('');
  if('ResizeObserver' in window){const observer=new ResizeObserver(()=>positionNavCursor(root,false));observer.observe(root);for(const b of root.querySelectorAll('[data-nav]'))observer.observe(b)}
 }
 {const gb=root.querySelector('[data-nav="game"]'),want=gameMode();if(want&&!gb){const b=document.createElement('button');b.type='button';b.dataset.nav='game';b.innerHTML=icon('sparkle')+'<span>게임</span>';root.querySelector('[data-nav="settings"]').before(b)}else if(!want&&gb)gb.remove()} // 게임 모드를 켰을 때만
 {const rb=root.querySelector('[data-nav="reports"]'),want=!!ctx.sharedDrive?.isAdmin&&!ctx.sandbox;if(want&&!rb){const b=document.createElement('button');b.type='button';b.dataset.nav='reports';b.innerHTML=icon('info')+'<span>신고함</span>';root.querySelector('[data-nav="settings"]').before(b)}else if(!want){rb?.remove();reports.forget()}} // the admin only (reports.mjs)
 pointsChip();reportChip();
 const prior=root.querySelector('[data-nav].active')?.dataset.nav;
 const favoriteCount=ctx.state.cards.filter(c=>c.star).length+ctx.state.folders.filter(f=>f.star).length;
 for(const button of root.querySelectorAll('[data-nav]')){
  const r=button.dataset.nav,active=r==='shared'?ctx.route==='home'&&ctx.drive==='shared':r==='home'?ctx.route==='home'&&ctx.drive!=='shared':ctx.route===r,count=r==='favorites'?favoriteCount:r==='drafts'?ctx.drafts.length:r==='reports'?reports.box.count:0;
  button.classList.toggle('active',active);if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  const badge=button.querySelector('small');
  if(count){const small=badge||button.appendChild(document.createElement('small'));if(small.textContent!==String(count))small.textContent=String(count)}
  else badge?.remove()
 }
 const go=()=>positionNavCursor(root,prior!==(ctx.route==='home'&&ctx.drive==='shared'?'shared':ctx.route));if(place)go();return go
}
let lastView=null;
const viewAnimations=new Set();
function cancelViewMotion(){for(const animation of viewAnimations)animation.cancel();viewAnimations.clear()}
const SOFT='cubic-bezier(.3,.45,.2,1)'; // 선택 켜기/끄기 moves whole lists: with the steeper curve most of the way was gone in one frame
function motion(el,frames,id,duration,delay=0){
 if(!el?.animate)return;
 const animation=el.animate(frames,{id,duration,delay,fill:delay?'backwards':'auto',easing:id?.startsWith('selection')?SOFT:'cubic-bezier(.2,.75,.25,1)'});
 viewAnimations.add(animation);animation.finished.then(()=>viewAnimations.delete(animation),()=>viewAnimations.delete(animation))
}
// Any list change inside the same page (delete, move, reorder, add, restore, sort) glides: items that stay slide to their new place, new ones fade in.
const ITEM_SEL='.work-target [data-item-kind="card"][data-item-id],.trash-row,.resultrow'; // home tiles have their own sort/drag/layout motion
const itemKey=el=>el.dataset.itemId?el.dataset.itemKind+':'+el.dataset.itemId:el.classList.contains('trash-row')?'trash:'+el.dataset.trash:el.classList.contains('empty-create')?'empty-create':'row:'+(el.querySelector('[data-id],[data-trash-check],[data-select]')?.getAttribute('data-id')||el.querySelector('[data-select]')?.dataset.select||el.textContent.slice(0,40));
// Trash motion: rows and their opened details always slide open/closed through their real height (incl. padding/border),
// so the rows below move with them — never jump. A draw that follows such a slide skips the list FLIP (ctx.noFlip).
const trashMotion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches&&!!document.body.animate;
const boxOf=el=>{const cs=getComputedStyle(el);return{height:el.offsetHeight+'px',paddingTop:cs.paddingTop,paddingBottom:cs.paddingBottom,marginTop:cs.marginTop,marginBottom:cs.marginBottom,borderBottomWidth:cs.borderBottomWidth,opacity:1}};
const flat={height:'0px',paddingTop:'0px',paddingBottom:'0px',marginTop:'0px',marginBottom:'0px',borderBottomWidth:'0px',opacity:0};
function slideClose(el,ms=260){if(!el)return Promise.resolve();el.style.overflow='hidden';const a=el.animate([boxOf(el),flat],{duration:ms,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'});return a.finished.catch(()=>{})}
function slideOpen(el,{from=null,ms=300}={}){if(!el)return;const to=boxOf(el),start=from?{...to,height:from+'px'}:flat;el.style.overflow='hidden';const a=el.animate([start,to],{duration:ms,easing:'cubic-bezier(.2,.8,.2,1)'});a.onfinish=a.oncancel=()=>{el.style.overflow=''}}
// Before entries leave the trash (restore / purge / empty): their rows, open details and any date group left empty fold away first.
async function foldTrashEntries(ids){if(!trashMotion()||ctx.route!=='trash')return;const set=new Set(ids),els=[];
 for(const row of main.querySelectorAll('.trash-row')){const id=row.dataset.trash;if(!set.has(id))continue;els.push(row);const det=document.getElementById('trash-detail-'+id);if(det)els.push(det)}
 for(const list of main.querySelectorAll('.trash-list')){const rows=[...list.querySelectorAll('.trash-row')];if(rows.length&&rows.every(r=>els.includes(r))){els.push(list);const h=list.previousElementSibling;if(h?.matches('.trash-day'))els.push(h)}}
 const top=els.filter(e=>!els.some(o=>o!==e&&o.contains(e)));if(!top.length)return;
 await Promise.all(top.map(el=>slideClose(el)));ctx.noFlip=true}
function captureItems(){const els=[...main.querySelectorAll(ITEM_SEL)];if(!els.length||els.length>220)return null;const y=scrollY,m=new Map();for(const el of els){const r=el.getBoundingClientRect();if(r.width)m.set(itemKey(el),{x:r.left,y:r.top+y})}return m}
function flipItems(old){if(!old||ctx.dragActive)return;const els=[...main.querySelectorAll(ITEM_SEL)];if(els.length>220)return;const y=scrollY,seen=v=>v>y-160&&v<y+innerHeight+60;let fresh=0;const added=[];
 for(const el of els){const k=itemKey(el),o=old.get(k);if(!o){added.push(el);continue}const r=el.getBoundingClientRect(),dx=o.x-r.left,dy=o.y-(r.top+y);if(Math.abs(dx)>1||Math.abs(dy)>1){if(seen(o.y))motion(el,[{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],'item-move',280);else if(seen(r.top+y))motion(el,[{opacity:0},{opacity:1}],'item-enter',240)}} // from outside the screen it fades in: flying up through the others only made a jumble (2026-12-24)
 if(old.size&&added.length&&added.length<=30)for(const el of added){motion(el,[{opacity:0,transform:'scale(.97) translateY(6px)'},{opacity:1,transform:'none'}],'item-enter',240);fresh++}}
// 선택 켜기/끄기 (홈 · 검색 · 즐겨찾기 · 휴지통): the box takes room inside each row, so what a row holds is noted before the draw and slides to its new place with the list.
const SELECT_ROUTES=['home','search','favorites','trash'],rowParts=t=>{const m=new Map(),add=(k,e)=>{if(e&&!m.has(k)&&e.getClientRects().length)m.set(k,e)};[...(t.querySelector('.folder-open')?.children||[])].forEach((e,i)=>add('f'+i,e));for(const q of ['.deck-title-group>h3','.deck-total','.deck-description','.result-open','.progress-track','.trash-kind','.trash-body'])add(q,t.querySelector(q));if(!t.closest('.library-list'))for(const b of t.querySelectorAll('button[data-action]:not(.folder-open,.result-open)'))add('b-'+b.dataset.action+(b.dataset.mode||''),b);return m};
// 선택 끄기: the tick box, the picked colour and whatever else a row loses stay for the length of the motion and fade, instead of being gone at once (2026-12-27).
const LOSES=['input[data-select],input[data-trash-check]','.folder-buttons','.folder-study','.folder-missed','.trash-peek'],rowLost=t=>{const r=t.getBoundingClientRect(),out=[];for(const q of LOSES)for(const e of t.querySelectorAll(q)){if(q!==LOSES[0]&&e.parentElement.closest('.folder-buttons,.folder-study')||!e.getClientRects().length)continue;const b=e.getBoundingClientRect();out.push({q,el:e,on:!!e.checked,x:b.left-r.left,y:b.top-r.top,w:b.width,h:b.height})}
 const on=out[0]?.on,c=on&&getComputedStyle(t);return{parts:out,look:on?{backgroundColor:c.backgroundColor,boxShadow:c.boxShadow}:null,edge:on&&!!t.closest('.library-list,.resultrow,.cardrow')}};
const fadeLost=(t,lost,ms)=>fadeRead(t,lost,ms)();
// what a row looks like now is read here; the function given back changes it — many rows are all read before the first one changes (2026-12-28 '렉')
function fadeRead(t,lost,ms=220){const live=lost.parts.filter(p=>![...t.querySelectorAll(p.q)].some(e=>e.getClientRects().length)),cs=getComputedStyle(t),still=(live.length||lost.edge)&&cs.position==='static',look=lost.look&&{backgroundColor:cs.backgroundColor,boxShadow:cs.boxShadow},come=[];
 for(const q of LOSES.slice(1))for(const e of t.querySelectorAll(q))if(!lost.parts.some(p=>p.q===q)&&!e.parentElement.closest('.folder-buttons,.folder-study'))come.push([e,getComputedStyle(e).opacity]);
 return()=>{if(live.length||lost.edge){if(still)t.style.position='relative';
  const put=(g,css,quick=.45)=>{g.inert=true;g.setAttribute('aria-hidden','true');g.style.cssText+=';position:absolute;margin:0;transform:none;pointer-events:none;'+css;t.append(g);const a=g.animate({opacity:0},{id:'selection-leave',duration:ms*quick, /* gone before the title slides over its place */easing:'ease-out',fill:'forwards'});a.finished.catch(()=>{}).finally(()=>g.remove())};
  for(const p of live){let g=p.el;if(p.q===LOSES[0]){g=document.createElement('i');g.className='tick-leaving'+(p.on?' on':'')}put(g,'left:'+p.x+'px;top:'+p.y+'px;width:'+p.w+'px;height:'+p.h+'px')}
  if(lost.edge){const g=document.createElement('i');g.className='edge-leaving';put(g,'left:0;top:0;bottom:0;width:3px',.8)}}
 if(look)motion(t,[lost.look,look],'selection-look',ms);
 for(const [e,o] of come)motion(e,[{opacity:0},{opacity:0,offset:.35},{opacity:o}],'selection-part',ms+60)}}
const selectRows=()=>[...main.querySelectorAll(TILES+',.resultrow')].slice(0,200).map(t=>[t.dataset.itemId||t.dataset.trash||t.querySelector('.result-open')?.dataset.id,t]);
function captureSelect(){if(!SELECT_ROUTES.includes(ctx.route)||lastView?.route!==ctx.route||lastView.selectMode===ctx.selectMode||matchMedia('(prefers-reduced-motion: reduce)').matches)return null;const st=main.querySelector('.sticky-tools'),bar=st?.querySelector('.selectionbar');
 const rows=new Map(selectRows().map(([id,t])=>[id,[t.getBoundingClientRect(),t]]).filter(([,[r]])=>r.bottom>-300&&r.top<innerHeight+300).map(([id,[r,t]])=>[id,{h:r.height,top:r.top,in:r.top-t.parentElement.getBoundingClientRect().top,at:new Map([...rowParts(t)].map(([k,e])=>{const b=e.getBoundingClientRect();return[k,[b.left-r.left,b.top-r.top,b.width]]})),lost:rowLost(t)}]));
 const tools=st?.querySelector('.toolbar'),tr=tools?.getClientRects().length?[tools.offsetTop,tools.offsetWidth,tools.offsetHeight]:null;
 return{y:scrollY,h:st?.getBoundingClientRect().height,tools,tr,bar,top:bar?.offsetTop,w:bar?.offsetWidth,bh:bar?.offsetHeight,rows}}
function animateSelect(old,on,lists){const st=main.querySelector('.sticky-tools'),bar=st?.querySelector('.selectionbar');
 const leaveBar=(el,top,w,h0,h1,quick=false)=>{const g=document.createElement('div');g.className='bar-leaving';g.inert=true;g.setAttribute('aria-hidden','true');g.style.cssText='top:'+top+'px;width:'+w+'px';for(const x of el.querySelectorAll('[id]'))x.removeAttribute('id');g.append(el);st.append(g);const a=g.animate([{opacity:1,height:h0+'px'},...(quick?[{opacity:0,offset:.3}]:[]),{opacity:0,height:h1+'px'}],{duration:220,easing:SOFT,fill:'forwards'});a.finished.catch(()=>{}).finally(()=>g.remove())};
 if(st&&old.h){const h=st.getBoundingClientRect().height,tools=st.querySelector('.toolbar'),swap=on&&!!tools&&!tools.getClientRects().length; // a phone's bar takes the tool row's place, a computer's opens under it
  if(on&&!swap&&bar){const cs=getComputedStyle(bar);motion(bar,[{opacity:0,height:0,paddingTop:0,paddingBottom:0,marginTop:0,marginBottom:0,borderWidth:0,overflow:'hidden'},{opacity:1,height:bar.offsetHeight+'px',paddingTop:cs.paddingTop,paddingBottom:cs.paddingBottom,marginTop:cs.marginTop,marginBottom:cs.marginBottom,borderWidth:cs.borderTopWidth,overflow:'hidden'}],'selection-enter',220)} /* the bar opens downward under 선택 (user 2026-12-20) */
  else{st.style.position='static';const gap=(st.nextElementSibling?.getBoundingClientRect().top??0)-st.getBoundingClientRect().bottom,marginBottom=Math.max(0,gap)+'px';st.style.position='';motion(st,[{height:old.h+'px',marginBottom},{height:h+'px',marginBottom}],on?'selection-enter':'selection-exit',220);if(on&&bar)motion(bar,swap?[{opacity:0},{opacity:0,offset:.15},{opacity:1}]:[{opacity:0},{opacity:1}],'selection-enter',220);if(swap&&old.tr)leaveBar(old.tools,old.tr[0],old.tr[1],old.tr[2],old.tr[2],true); /* two lines of writing in one place: one goes, then the other comes */if(!on&&old.bar&&old.bh&&!old.tr&&tools)motion(tools,[{opacity:0},{opacity:0,offset:.3},{opacity:1}],'selection-tools',200)}
  if(!on&&old.bar)leaveBar(old.bar,old.top,old.w,old.bh,old.top+old.bh>h+4?0:old.bh,!old.tr&&!!tools)} // closing plays the opening backwards
 const now=selectRows().filter(([id])=>old.rows.has(id));
 for(const [,t] of now)if(t.matches('.trash-row'))t.style.contentVisibility='visible'; // just drawn, these would still give their reserved height instead of the real one
 for(const [id,t] of now){const h0=old.rows.get(id).h,h1=t.offsetHeight;if(Math.abs(h1-h0)>1)motion(t,[{height:h0+'px'},{height:h1+'px'}],'selection-tile',220)}
 if(scrollY!==old.y)window.scrollTo(0,old.y); // at the very bottom the shorter page pulled the view up at once; now it follows the folding bar
 // rows above the view that got taller or shorter (a phone's search results re-wrap): the first row in view keeps its place
 const first=now.find(([id])=>old.rows.get(id).top>0),shift=first&&old.y>0?first[1].getBoundingClientRect().top-first[1].parentElement.getBoundingClientRect().top-old.rows.get(first[0]).in:0;if(Math.abs(shift)>1){const y0=scrollY;window.scrollTo(0,old.y+shift);const d=scrollY-y0;for(const [k,v] of lists)lists.set(k,v-d)}
 for(const f of now.map(([id,t])=>fadeRead(t,old.rows.get(id).lost)))f();
 const moves=[];for(const [id,t] of now){const r=t.getBoundingClientRect(),at=old.rows.get(id).at;for(const [k,e] of rowParts(t)){const o=at.get(k);if(!o)continue;const b=e.getBoundingClientRect();moves.push([e,o[0]-(b.left-r.left),o[1]-(b.top-r.top),k==='.progress-track'&&b.width-o[2]>2?[o[2],b.width]:null])}}
 for(const [e,dx,dy,w] of moves){ // (a bar that gets shorter does so at once: the buttons coming back stand where it was)
  if(Math.abs(dx)>1||Math.abs(dy)>1)motion(e,[{translate:dx+'px '+dy+'px'},{translate:'0px 0px'}],'selection-shift',220);if(w)motion(e,[{width:w[0]+'px'},{width:w[1]+'px'}],'selection-bar',220)}}
function animateView(oldSelectionRects=new Map(),oldItems=null,oldSelect=null){
 const session=ctx.session,route=ctx.route,study=route==='study',folder=ctx.folderId;
 const key=route+':'+(study?(session?.complete?'end':session?(session.i+':'+session.ids[session.i]):'end'):route==='deck'?ctx.deckId||ctx.work?.deckId||'new':route==='home'?folder||'root':'');
 const now={key,route,selectMode:route==='deck'&&ctx.work?ctx.work.selectMode:route==='drafts'?ctx.draftSelectMode:ctx.selectMode,session:study?session:null,index:study?session?.i:null,revealed:study&&!!session?.submitted,folder,path:route==='home'?M.folderPath(ctx.state,folder).map(f=>f.id):[]};
 const prior=lastView;lastView=now;const noFlip=ctx.noFlip;ctx.noFlip=false;
 if(!prior||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const changed=key!==prior.key||study&&session!==prior.session;
 if(!changed){
  if(now.selectMode===prior.selectMode&&!noFlip)flipItems(oldItems);
  if(now.selectMode!==prior.selectMode){
   if(oldSelect)animateSelect(oldSelect,now.selectMode,oldSelectionRects);
   if(now.selectMode){
    const bar=!oldSelect&&main.querySelector('.selectionbar');if(bar){const h=bar.offsetHeight,cs=getComputedStyle(bar);motion(bar,[{opacity:0,height:0,paddingTop:0,paddingBottom:0,marginTop:0,marginBottom:0,borderWidth:0,overflow:'hidden'},{opacity:1,height:h+'px',paddingTop:cs.paddingTop,paddingBottom:cs.paddingBottom,marginTop:cs.marginTop,marginBottom:cs.marginBottom,borderWidth:cs.borderTopWidth,overflow:'hidden'}],'selection-enter',220)} /* the bar opens downward under 선택 (user 2026-12-20) */
    for(const el of main.querySelectorAll('input[data-select],input[data-draft-check],input[data-trash-check]'))motion(el,[{opacity:0,scale:'.8'},{opacity:0,scale:'.8',offset:.3},{opacity:1,scale:'1'}],'selection-check',200) /* once the title has made room */
   }
   for(const el of main.querySelectorAll('.foldergrid,.deckgrid,.work-target,.panel:has(.resultrow)')){
    const key=selectionMotionKey(el),old=oldSelectionRects.get(key);if(old===undefined)continue;const dy=old-el.getBoundingClientRect().top;
    if(Math.abs(dy)>2)motion(el,[{transform:'translateY('+dy+'px)'},{transform:'translateY(0)'}],now.selectMode?'selection-list-enter':'selection-list-exit',220)
   }
  }
  // (reveal/grading motion lives in study.mjs playReveal)
  return
 }
 if(study&&prior.route==='study'&&!session?.complete){
  const back=session===prior.session&&now.index<prior.index;
  if(ctx.swipeIn){ctx.swipeIn=0;return} // a swipe: the stand-in (drawn exactly like the real card) already slid into place, so the real card just takes its spot
  const turn=main.querySelector('.active-study.framed>.study-stage>.question>.study-question-body')||main.querySelector('.question'); // a computer's framed card: only the body turns, the frame and its top row stay put
  if(document.documentElement.classList.contains('study-holding')){motion(turn,[{opacity:.45,transform:'perspective(1100px) translateX('+(back?-26:26)+'px) rotateY('+(back?7:-7)+'deg)'},{opacity:1,transform:'none'}],back?'study-card-previous':'study-card-next',190);return} // holding ‹ › (desktop): the same turn as one press, a bit quicker
  motion(turn,[{opacity:.45,transform:'perspective(1100px) translateX('+(back?-26:26)+'px) rotateY('+(back?7:-7)+'deg)'},{opacity:1,transform:'perspective(1100px) translateX(0) rotateY(0)'}],back?'study-card-previous':'study-card-next',260); // the next card turns in a little, like the swipe (2026-12-13)
  return
 }
 if(study){
  // Open the card like a short lift into focus; the controls stay in their final layout.
  const card=main.querySelector('.question')||main.querySelector('.summary-view'),framedTop=main.querySelector('.active-study.framed>.study-top');
  motion(card,[{opacity:.22,transform:'translateY(22px) scale(.965)'},{opacity:1,transform:'translateY(0) scale(1)'}],'study-enter',260);
  if(framedTop&&card){const c=card.getBoundingClientRect(),t=framedTop.getBoundingClientRect();framedTop.style.transformOrigin='50% '+Math.round(c.top+c.height/2-t.top)+'px'; // the card's top row rises with the card as one piece (same centre), no seam
   motion(framedTop,[{opacity:.22,transform:'translateY(22px) scale(.965)'},{opacity:1,transform:'translateY(0) scale(1)'}],'study-enter-top',260)}
  for(const el of main.querySelectorAll((framedTop?'':'.study-heading,.active-study>.study-top>.compact-progress,')+'.active-study>.study-options,.study-dock'))motion(el,[{opacity:.35},{opacity:1}],'study-enter-controls',200);
  return
 }
 if(route==='home'&&prior.route==='home'&&folder!==prior.folder){
  const back=folder===null||prior.path.includes(folder);
  // Keep motion within the mobile content gutter, even if the viewport is resized mid-animation.
  const frames=[{opacity:.5,transform:back?'translateX(max(-16px, -2vw))':'translateX(min(16px, 2vw))'},{opacity:1,transform:'translateX(0)'}];
  for(const el of main.querySelectorAll(':scope > .home-heading,:scope > .toolbar,:scope > .selectionbar,:scope > .foldergrid,:scope > .deckgrid'))motion(el,frames,back?'folder-exit':'folder-enter',200);
  return
 }
 // Moving between the menu pages (홈 · 즐겨찾기 · 임시 저장 · 휴지통 · 설정) glides sideways in the menu's direction,
 // the page's blocks following one another a little (2026-12-13 '즐찾, 임시저장 같은 데로 이동할 때 스무스하게').
 const MENU=['home','favorites','timer','trash','game','settings'];
 if(MENU.includes(route)&&MENU.includes(prior.route)&&route!==prior.route){
  const dir=MENU.indexOf(route)>MENU.indexOf(prior.route)?1:-1,kids=[...main.children].filter(el=>!el.matches('.tile-pop,script,template')&&el.getClientRects().length);
  kids.forEach((el,i)=>motion(el,[{opacity:0,transform:'translateX('+(dir*(28+Math.min(i,4)*8))+'px)'},{opacity:1,transform:'translateX(0)'}],'menu-enter',210+Math.min(i,4)*15)); // lower blocks start a little farther out: they follow one another without a standing pause (a delayed start made a still frame that clicks landed in)
  return
 }
 if(route==='home'||route==='deck'){
  const back=route==='home';
  // Only move ordinary content, never a parent of a fixed drawer or sticky study dock.
  const targets=route==='home'?main.querySelectorAll(':scope > .home-heading,:scope > .toolbar,:scope > .foldergrid,:scope > .deckgrid'):main.querySelectorAll('.work-name,.work-meta,.work-learning,.work-card-heading');
  const frames=[{opacity:.55,transform:'translateY('+(back?-8:10)+'px)'},{opacity:1,transform:'translateY(0)'}];
  if(targets.length)for(const el of targets)motion(el,frames,route==='home'?'library-enter':'deck-enter',200);
  else motion(main,[{opacity:.55},{opacity:1}],'deck-enter',200);
  return
 }
 motion(main,[{opacity:.65},{opacity:1}],'view-enter',160)
}
function finishBoot(){ctx.ready=true;main.removeAttribute('aria-busy');main.inert=ctx.locked}
function showBootError(message){if(ctx.ready)return;ctx.locked=true;main.inert=false;main.removeAttribute('aria-busy');main.innerHTML='<section class="boot-state panel" role="status"><h2>자료를 불러오지 못했어요</h2><p class="muted">'+esc(message)+'</p><a class="boot-retry" href="./">다시 연결하기</a></section>';bootPanel()} // this device's copy can still be studied
// Nothing on the loading screen moved for 12 s (a connection or the device's storage that never answers): say so, with a way out. Goes away when it moves again.
function bootWatch(){let was='',since=performance.now();const id=setInterval(()=>{if(ctx.ready&&!ctx.bootStudy){clearInterval(id);return}const box=main.querySelector('.boot-state');if(!box||document.hidden||box.querySelector('.boot-retry,.boot-choice')){since=performance.now();return}
 const now=(box.querySelector('.boot-pct')?.textContent||'')+'|'+(box.querySelector(':scope>p')?.textContent||'')+'|'+$('#syncStatus').textContent;if(now!==was){was=now;since=performance.now();box.querySelector('.boot-help')?.remove();return}
 if(performance.now()-since<12000||box.querySelector('.boot-help'))return;(box.querySelector('.boot-bar~.boot-pct')||box.querySelector(':scope>p')).insertAdjacentHTML('afterend','<div class="boot-help"><p class="small muted">연결이 평소보다 오래 걸려요.</p><button type="button">다시 연결하기</button></div>');box.querySelector('.boot-help button').onclick=()=>location.reload()},1000)}
const selectionMotionKey=el=>(el.closest('.shared-section')?'shared-':'')+(el.classList.contains('foldergrid')?'folders':el.classList.contains('deckgrid')?'decks':el.classList.contains('work-target')?'work-target':el.classList.contains('trash-list')?'trash:'+el.previousElementSibling?.textContent:'results'); // 휴지통 has a list per day
// 선택 모드: a pick changes only the ticks, the rows' look and the bar's count and buttons. The page itself stays, so colour and tick glide (style.css)
// and a slide over a hundred rows costs one repaint a frame — every pick used to draw the whole page again (2026-12-27 '선택을 누를 때 애니').
let pickDue=false;
const pickBar=w=>w?workSelectionBar(w):ctx.route==='trash'?trashBar(ctx.trashSelected.size):ctx.route==='drafts'?draftBar(ctx.draftSelected):selectionBar(ctx);
function pickChanged(){if(pickDue)return;pickDue=true;queueMicrotask(()=>{pickDue=false;const w=ctx.route==='deck'?ctx.work:null,bar=main.querySelector('.selectionbar');if(!bar||!(w?w.selectMode:ctx.route==='drafts'?ctx.draftSelectMode:ctx.selectMode)){draw();return}
 const set=w?w.selected:ctx.selected;for(const b of main.querySelectorAll('input[data-select],input[data-trash-check],input[data-draft-check]')){const d=b.dataset,on=d.select?set.has(d.select+':'+d.id):d.trashCheck!==undefined?ctx.trashSelected.has(d.trashCheck):ctx.draftSelected.has(d.draftCheck);if(b.checked!==on)b.checked=on;b.closest('.cardrow,.draft-row')?.classList.toggle('picked',on)}
 const t=document.createElement('template');t.innerHTML=pickBar(w);const now=[...t.content.querySelectorAll('strong,button')],old=[...bar.querySelectorAll('strong,button')];
 if(now.length!==old.length)bar.replaceChildren(...t.content.firstElementChild.childNodes);else old.forEach((x,i)=>{const n=now[i];if(x.tagName==='STRONG'){if(x.textContent!==n.textContent)x.textContent=n.textContent}else if(x.disabled!==n.disabled)x.disabled=n.disabled});
 const go=main.querySelector('.search-study');if(go)go.textContent=studyCount(ctx)})}
// ── 불러오는 동안 학습 (2026-12-20 사용자 '학습 자료 불러오는 동안 내가 지정한 덱을 학습할 수 있게, 위에 %바') ─────────────────────
// While the account is fetching the newest save, the boot screen offers the deck picked in 설정 (kept per device): it opens from this
// device's own copy, in memory only (like the tutorial sandbox — nothing is stored or synced yet), with a slim % line at the top that
// mirrors the boot bar. When the newest save is in, what was studied is merged into it (M.mergeStates: base = the device copy it
// started from) and saved and synced as a normal change; the session goes on on the same card. Leaving the study shows the boot screen.
const BOOT_DECK='dc-boot-deck',LAST_ACCOUNT='dc-last-account';
// 접속하자마자 (2026-12-21 '모바일에서 학습을 준비 중일 때 바로 학습하기가 안 떠'): the offer used to wait for Firebase to load and the
// sign-in to be confirmed (seconds on a phone). The last signed-in account is remembered on this device, so its copy is read from the
// device right away; if the sign-in turns out to be another account, what was studied is simply not merged (setAccount checks the key).
let earlyRead=null;
function earlyBootOffer(){let key='';try{key=localStorage.getItem(LAST_ACCOUNT)||''}catch{}if(!key)return;
 const job=read(key);earlyRead={key,job}; // the sign-in takes the same copy: a big library is read from the device once, not twice
 job.then(async r=>{if(!r?.state||ctx.ready||bootLocal)return;const st=r.state.schema===2?r.state:await M.migrateLegacy(r.state);if(ctx.ready||bootLocal||!st?.decks)return;bootLocal={key,state:st};bootPanel();resumeBoot()}).catch(e=>console.warn('early boot offer',e))}
// A photo that was on its way is there (or cannot be had): the quiet box in its place becomes the photo. The study card measures itself again on the
// photo's load (bindMobileStudy). Sound and video have another shape than a picture, so the screen is drawn again for those.
let avT=0;
photos.hear((k,v)=>{const imgs=document.querySelectorAll('img[src$="#cold-'+CSS.escape(k)+'"]');const cover=u=>markOf(u);if(!v){for(const i of imgs){const n=cover(i.src);i.src=n===null?waitUrl(k,true):waitUrl(k,true).replace('#cold-',coverMark(n)+'#cold-')}return}
 if(!/^data:image\//i.test(v.data)){if(imgs.length){clearTimeout(avT);avT=setTimeout(()=>{if(!ctx.dragActive&&!ctx.session?.busy)draw()},30)}return}
 const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;for(const i of imgs){const n=cover(i.src);if(n!==null&&!coverReady(v.data,coverMasks(n))){learnCovers(v.data,coverMasks(n)).then(()=>photos.tell(k,v));continue}i.src=n===null?v.data:coverUrl(v.data,n);if(!calm)i.animate?.([{opacity:.25},{opacity:1}],{duration:200,easing:'ease-out'})}
 if(imgs.length&&ctx.route==='study')applySilhouettes(main)});
window.addEventListener('online',()=>photos.retry());
let bootLocal=null,bootNode=null,bootObs=null,bootMerge=null,bootPendKey='';
// 2026-12-22 ('학습하다 갑자기 튕기면서 로딩 화면'): what is studied while it loads lived only in memory — a reload (iPhone memory, a pull
// down) lost it. Now the answers (평가·기록·이어서 학습 위치) are also noted on the device, and put back the next time: into the study
// while it loads, or into the newest save once it is in. A card someone changed in between keeps the newer answer.
const PEND=':boot-pending',evKey=e=>e.id+'|'+e.time+'|'+e.attemptId;let pendT=0;
function bootDelta(base,st){const r={},ss={},b=base.ratings||{},c=st.ratings||{},seen=new Set((base.events||[]).map(evKey)),bs=base.settings?.sessions||{},cs=st.settings?.sessions||{};
 for(const k of new Set([...Object.keys(b),...Object.keys(c)]))if(b[k]!==c[k])r[k]=[b[k]??null,c[k]??null];
 for(const k of new Set([...Object.keys(bs),...Object.keys(cs)]))if(JSON.stringify(bs[k])!==JSON.stringify(cs[k]))ss[k]=[bs[k]?.savedAt??null,cs[k]??null];
 const ev=(st.events||[]).filter(e=>!seen.has(evKey(e)));return Object.keys(r).length||ev.length||Object.keys(ss).length?{ratings:r,events:ev,sessions:ss}:null}
function applyDelta(st,d){let n=0;st.ratings??={};st.events??=[];st.settings.sessions??={};
 for(const [k,[was,now]] of Object.entries(d.ratings||{}))if((st.ratings[k]??null)===was){if(now===null)delete st.ratings[k];else st.ratings[k]=now;n++}
 const have=new Set(st.events.map(evKey));for(const e of d.events||[])if(!have.has(evKey(e))){st.events.push(e);n++}
 const ss=st.settings.sessions;for(const [k,[was,now]] of Object.entries(d.sessions||{}))if(st.decks.some(x=>x.id===k)&&(ss[k]?.savedAt??null)===was){if(now===null)delete ss[k];else ss[k]=now;n++}
 return n}
// offline before this reload (account.mjs): answers given while it loads count only if it turns out to be online, so nothing is noted for a next time
const wasOut=()=>{try{return sessionStorage.getItem('dc-seat-out')==='1'}catch{return false}};
function noteBootStudy(){clearTimeout(pendT);pendT=setTimeout(()=>{const bs=ctx.bootStudy;if(!bs||wasOut())return;let d=null;try{d=bootDelta(bs.base,ctx.state)}catch(e){console.warn('boot note',e);return}
 if(d)store(bs.key+PEND,{delta:d,at:Date.now()}).catch(e=>console.warn('boot note',e))},300)}
// 학습 중 답은 이 메모로 먼저 (study.mjs held): a few hundred bytes instead of the whole library, written between two frames. null: they are in the library now.
let heldNote=null,heldT=0,heldJob=Promise.resolve();
// the side box must not say 클라우드에 저장됨 while answers wait on this device; the button stays usable and sends them at once (account.mjs paints it again after the write)
const waitsHere=()=>{const l=$('#syncStatus'),b=$('#syncPush');if(!ctx.sync||l.textContent!=='저장 완료')return;l.textContent='이 기기에 저장됨 · 쉬거나 나가면 클라우드로';l.dataset.tone='neutral';b.disabled=false;b.classList.remove('is-saved');b.title='';const t=b.querySelector('span');if(t)t.textContent='클라우드에 저장'};
ctx.noteHeld=d=>{const key=accountKey;if(d)waitsHere();heldNote=[key,d];noteNow=d?heldNote:null;if(heldT)return;heldT=setTimeout(()=>{heldT=0;const [k,v]=heldNote;heldNote=null;heldJob=heldJob.then(()=>storeOnce(k+PEND,v&&{delta:v,at:Date.now()})).catch(e=>{console.warn('study note',e);if(d)settleSaves().catch(()=>{}) /* no note, no waiting: the library is written now, and a full device is told */})},d?150:0)};
ctx.quietFor=()=>activePointers.size||moving()?0:performance.now()-lastInteraction;
// a note put back from last time, on a copy; nothing changes if it does not fit
async function takeBootNote(key,st){try{const p=await read(key+PEND);if(!p?.delta)return null;const t=cloneState(st);if(!applyDelta(t,p.delta))return 0;M.validate(t);return t}catch(e){console.warn('boot note restore',e);return null}}
const bootDeckId=()=>{try{return localStorage.getItem(BOOT_DECK)||''}catch{return ''}};
const bootDecks=st=>(st?.decks||[]).filter(d=>!d.shared&&st.cards.some(c=>c.deckId===d.id));
const bootDeckName=()=>{const d=bootDecks(ctx.state).find(x=>x.id===bootDeckId());return d?[...M.folderPath(ctx.state,d.folderId).map(f=>f.name),d.name].join(' › '):'정하지 않음'};
function bootPanel(){const box=main.querySelector('.boot-state');if(!box||!bootLocal)return;box.querySelector('.boot-study')?.remove();
 const list=bootDecks(bootLocal.state);if(!list.length)return;const want=list.find(d=>d.id===bootDeckId()),resume=!!ctx.bootStudy&&!!(ctx.session||want&&ctx.state.settings.sessions?.[want.id]);
 const opts=list.map(d=>'<option value="'+esc(d.id)+'"'+(d.id===want?.id?' selected':'')+'>'+esc(d.name)+'</option>').join('');
 box.insertAdjacentHTML('beforeend','<div class="boot-study"><p class="boot-study-lead">기다리는 동안 학습할 수 있어요</p>'+(want?'<button type="button" class="primary" data-boot-study="'+esc(want.id)+'">▶ '+esc(want.name)+(resume?' 이어서 학습':' 학습하며 기다리기')+'</button>':'')+'<label class="boot-pick"><span>'+(want?'다른 덱':'덱 고르기')+'</span><select data-boot-pick><option value="">'+(want?'바꾸기…':'학습할 덱…')+'</option>'+opts+'</select></label><small>'+(wasOut()?'이 기기는 오프라인이라 여기서 푼 건 저장되지 않아요.':'여기서 푼 기록은 최신 기록을 다 받으면 그대로 합쳐져요.')+'</small></div>');
 box.querySelector('[data-boot-study]')?.addEventListener('click',e=>startBootStudy(e.currentTarget.dataset.bootStudy));
 box.querySelector('[data-boot-pick]')?.addEventListener('change',e=>{const id=e.target.value;if(!id)return;try{localStorage.setItem(BOOT_DECK,id)}catch{}startBootStudy(id)})}
function bootLine(pct,done){let el=$('#bootLine');if(!el){el=document.createElement('div');el.id='bootLine';el.setAttribute('role','progressbar');el.setAttribute('aria-valuemin','0');el.setAttribute('aria-valuemax','100');el.innerHTML='<i></i><span></span>';document.body.append(el)}
 const p=Math.max(0,Math.min(100,pct|0));el.setAttribute('aria-valuenow',p);el.firstChild.style.width=p+'%';el.lastChild.textContent=done?'최신 기록을 다 불러왔어요':'최신 기록 불러오는 중 · '+p+'%';el.classList.toggle('done',!!done);
 if(done){clearTimeout(el._t);el._t=setTimeout(()=>{el.classList.add('leaving');setTimeout(()=>el.remove(),320)},1400)}}
function watchBootNode(){bootObs?.disconnect();if(!bootNode)return;const read=()=>{if(!ctx.bootStudy)return;const t=bootNode.querySelector('.boot-pct')?.textContent;if(t)bootLine(parseInt(t,10)||0);
  bootAsk()}; // the boot hit a wall and asks 다시 시도 / 이 기기 기록으로: asked on top of the card, the study goes on
 bootObs=new MutationObserver(read);bootObs.observe(bootNode,{subtree:true,childList:true,characterData:true,attributes:true});read()}
// 2026-12-21 ('학습하다 잠깐 팅기더니 로딩 바로 가'): a hiccup in the download used to throw the study back to the loading screen.
// Now the question waits on a small card at the top; while studying, it tries again by itself every 20 s (not when the day's quota is out).
let bootAskT=0;
function bootAsk(){const ask=ctx.bootStudy&&ctx.route==='study'&&bootNode?.querySelector('.boot-choice');let el=$('#bootAsk');document.getElementById('bootLine')?.classList.toggle('asking',!!ask);
 if(!ask){clearTimeout(bootAskT);bootAskT=0;el?.remove();return}const why=(ask.querySelector('.boot-err')?.textContent||'').replace(/^최신 기록을 받지 못했어요\s*·\s*/,'').replace(/\.$/,''),quota=/사용량/.test(why);
 if(!el){el=document.createElement('div');el.id='bootAsk';el.setAttribute('role','alert');document.body.append(el);el.addEventListener('click',e=>{const b=e.target.closest('[data-ask]');if(!b)return;clearTimeout(bootAskT);bootAskT=0;bootNode?.querySelector('.boot-choice [data-boot="'+b.dataset.ask+'"]')?.click()})}
 el.innerHTML='<p><b>최신 기록을 아직 못 받았어요</b><span>'+esc(why)+(quota?'':' · 잠시 뒤 다시 받아요')+'</span></p><div><button type="button" class="primary" data-ask="retry">다시 시도</button>'+(ask.querySelector('[data-boot=local]')?'<button type="button" data-ask="local">이 기기 기록으로</button>':'')+'</div>';
 if(!quota&&!bootAskT)bootAskT=setTimeout(()=>{bootAskT=0;if(document.hidden||!navigator.onLine){bootAsk();return}bootNode?.querySelector('.boot-choice [data-boot=retry]')?.click()},20000)}
// the page was thrown away in the middle of a study (an iPhone short of memory does that): the same card is back at once, with the loading line on top of it, instead of
// the loading screen (2026-12-27 '한참 공부 중인데 다시 로딩'). Only a deck, only right after, and not while something else was already pressed.
function resumeBoot(){let o=null;try{o=JSON.parse(sessionStorage.getItem(IN_STUDY))}catch{}if(!o?.deck||!bootLocal||o.key!==bootLocal.key||Date.now()-o.t>6*3600e3||backStop||ctx.ready||ctx.bootStudy)return;
 const x=bootDecks(bootLocal.state).find(d=>d.id===o.deck);if(!x||x.lock)return;startBootStudy(o.deck,{back:true,mode:o.mode==='missed'?'missed':'continue',card:o.card||null}).catch(e=>{ctx.resumeAt=null;console.warn('back to the study',e)})}
async function startBootStudy(id,{back:again=false,mode='continue',card=null}={}){if(!bootLocal||ctx.sandbox)return;
 if(ctx.bootStudy){if(ctx.session&&ctx.session.deckId===id){route('study');return}}
 else{const key=bootLocal.key,src=bootLocal.state,back=wasOut()?null:await takeBootNote(key,src);if(ctx.bootStudy||ctx.ready||bootLocal?.key!==key)return;
  const st=M.normalizeLibrary(back||cloneState(src));if(back&&!again)toast('지난번에 기다리며 푼 기록을 이어서 불러왔어요.');bootNode=main.querySelector('.boot-state');ctx.bootStudy={key,base:back?M.normalizeLibrary(cloneState(src)):st /* a change is made on a copy: this one stays as it is */,deckId:id};timer.setAccount(key); /* 타이머: this account's list already counts while its deck is studied during the load */ctx.state=st;ctx.drafts=[];
  ctx.locked=false;ctx.ready=true;main.removeAttribute('aria-busy');main.inert=false;watchBootNode()}
 ctx.bootStudy.deckId=id;if(!again)try{localStorage.setItem(BOOT_DECK,id)}catch{}
 ctx.resumeAt=card;try{await startDeckStudy(ctx,id,mode)}finally{ctx.resumeAt=null}}
// the boot screen comes back whenever the study is left before the newest save is in
main.addEventListener('change',e=>{if(e.target.dataset?.tdCheck){trashTick(e.target);return}if(e.target.id==='gameModeSwitch'){setGameMode(e.target.checked);nav();toast(e.target.checked?'게임 모드를 켰어요. 왼쪽 메뉴의 게임에서 시작해요.':'게임 모드를 껐어요.');return}if(e.target.id==='gamePick'){pickGame(e.target.value);draw();return}});
// 기다리며 학습 — 동기화 중에도 (user 2026-12-21 '다른 로딩들도 다 넣어'): 클라우드에 저장 · 이전 기록 불러오기 · 자동 동기화가 화면을 잠그는 동안에도
// 접속 때처럼 덱을 풀 수 있다. 지금 자료의 복사본으로 메모리에서만 풀고(저장·동기화 없음), 잠금이 풀리면 그동안 들어온 자료(불러온 기록이면 그것)에
// M.mergeStates(base = 시작할 때의 자료)로 합쳐 평소처럼 저장한다. 학습은 같은 카드에서 그대로 이어진다. 학습을 나가면 화면은 다시 잠긴 채 이 칸이 뜬다.
let waitT=0,waitObs=null;
const waitDeck=list=>list.find(d=>d.id===bootDeckId())||(()=>{const ss=ctx.state.settings.sessions||{};return list.filter(d=>ss[d.id]?.savedAt).sort((a,b)=>ss[b.id].savedAt-ss[a.id].savedAt)[0]})()||null;
const syncText=()=>($('#syncStatus')?.textContent||'').trim();
function waitOffer(){$('#waitStudy')?.remove();if(!ctx.ready||ctx.sandbox||ctx.bootStudy||!ctx.sync||!(ctx.locked||ctx.waitStudy))return;
 const list=bootDecks(ctx.waitStudy?.base||ctx.state);if(!list.length)return;const cur=ctx.waitStudy&&ctx.session?.deckId,want=list.find(d=>d.id===cur)||waitDeck(list);
 const opts=list.map(d=>'<option value="'+esc(d.id)+'">'+esc(d.name)+'</option>').join('');
 document.body.insertAdjacentHTML('beforeend','<div id="waitStudy" class="wait-study" role="status"><p class="boot-study-lead">기다리는 동안 학습할 수 있어요</p><small class="wait-status"></small>'+(want?'<button type="button" class="primary" data-wait-study="'+esc(want.id)+'">▶ '+esc(want.name)+(ctx.waitStudy&&(cur===want.id||ctx.state.settings.sessions?.[want.id])?' 이어서 학습':' 학습하며 기다리기')+'</button>':'')+'<label class="boot-pick"><span>'+(want?'다른 덱':'덱 고르기')+'</span><select data-wait-pick><option value="">'+(want?'바꾸기…':'학습할 덱…')+'</option>'+opts+'</select></label><small>여기서 푼 기록은 저장이 끝나면 그대로 합쳐져요.</small></div>');
 const box=$('#waitStudy');box.querySelector('[data-wait-study]')?.addEventListener('click',e=>startWaitStudy(e.currentTarget.dataset.waitStudy).catch(fail));
 box.querySelector('[data-wait-pick]').addEventListener('change',e=>{const id=e.target.value;if(id)startWaitStudy(id).catch(fail)});waitWatch()}
// the sync's own status line (sidebar) shown in the offer and on the slim line at the top while studying
function waitWatch(){waitObs?.disconnect();const el=$('#syncStatus');const paint=()=>{const t=syncText();const w=$('#waitStudy .wait-status');if(w)w.textContent=t;if(ctx.waitStudy)waitLine(t)};paint();if(el){waitObs=new MutationObserver(paint);waitObs.observe(el,{subtree:true,childList:true,characterData:true})}}
function waitLine(text,done){let el=$('#bootLine');if(!el){el=document.createElement('div');el.id='bootLine';el.setAttribute('role','status');el.innerHTML='<i></i><span></span>';document.body.append(el)}
 el.classList.toggle('busy',!done);el.classList.toggle('done',!!done);el.firstChild.style.width=done?'100%':'';el.lastChild.textContent=done?'저장이 끝났어요 — 푼 기록도 합쳤어요':(text||'저장 · 동기화 중');
 if(done){clearTimeout(el._t);el._t=setTimeout(()=>{el.classList.add('leaving');setTimeout(()=>el.remove(),320)},1400)}}
async function startWaitStudy(id){if(ctx.sandbox||ctx.bootStudy||!ctx.ready)return;
 if(!ctx.waitStudy){if(!ctx.locked||!ctx.sync)return;const real=ctx.state,copy=M.normalizeLibrary(cloneState(real));ctx.waitStudy={key:accountKey,base:real,start:copy,incoming:null};ctx.state=copy;ctx.locked=false}
 else if(ctx.session&&ctx.session.deckId===id){$('#waitStudy')?.remove();route('study');return}
 $('#waitStudy')?.remove();main.inert=false;waitWatch();await startDeckStudy(ctx,id,'continue')}
// every draw while studying-while-waiting: outside the study the screen waits (as it did) with the offer on top
function waitFrame(){if(!ctx.waitStudy){return}if(ctx.route==='study'){main.inert=false;$('#waitStudy')?.remove();return}main.inert=true;if(!$('#waitStudy'))queueMicrotask(waitOffer)}
// the lock is over: what was studied goes into what is there now (the pulled copy, or the same copy)
async function endWaitStudy(){const ws=ctx.waitStudy;if(!ws||ws.ending)return;ws.ending=true;await settleSaves().catch(()=>{});await writeQueue.catch(()=>{});if(ctx.waitStudy!==ws)return;
 const studied=ctx.state,target=ws.incoming||ws.base;ctx.waitStudy=null;waitObs?.disconnect();waitObs=null;$('#waitStudy')?.remove();
 let merged=null;if(studied!==ws.start){try{merged=M.normalizeLibrary(M.mergeStates(await sealed(ws.base),await sealed(studied),await sealed(target)));M.validate(merged)}catch(e){console.warn('wait study merge',e);merged=null}}
 ctx.state=target;points.absorb(ctx.state);timer.absorb(ctx.state);const se=ctx.session,keepCards=st=>{if(!se||!Array.isArray(se.ids))return;const ok=new Set(st.cards.map(c=>c.id)),cur=se.ids[se.i];keepIds(se,se.ids.filter(id=>ok.has(id)));se.i=Math.max(0,se.ids.indexOf(cur));if(!se.ids.length){ctx.session=null;if(ctx.route==='study')route('home')}};
 main.inert=false;if(merged){keepCards(merged);try{await mutate(st=>{for(const k of Object.keys(st))delete st[k];Object.assign(st,merged)},{render:ctx.route!=='study'});waitLine('',true)}catch(e){console.warn(e);$('#bootLine')?.remove();toast('기다리며 푼 기록을 합치지 못했어요: '+(e?.message||e))}}
 else{keepCards(ctx.state);$('#bootLine')?.remove();if(ctx.route!=='study')draw()}}
// the cards that still exist, on the same card (or the one after it when that is gone); a finished session stays finished
function fitSession(se,st){if(!se||!Array.isArray(se.ids))return false;const ok=new Set(st.cards.map(c=>c.id)),cur=se.ids[se.i],done=se.i>=se.ids.length,before=se.ids.slice(0,se.i).filter(id=>ok.has(id)).length;keepIds(se,se.ids.filter(id=>ok.has(id)));
 se.i=done?se.ids.length:ok.has(cur)?se.ids.indexOf(cur):Math.min(before,Math.max(0,se.ids.length-1));return !!se.ids.length}
// ── 한 번에 한 기기 (사용자 2026-12-27, seat.mjs · account.mjs) ──
// the question, on both screens at once. Its own window, so whatever is open under it (a card being written …) stays as it is
let seatBox=null;
function seatAsk(o,act){const was=seatBox;seatBox=null;if(was){was.close();was.remove()}if(!o)return;const tab=o.name==='다른 창',d=seatBox=document.createElement('dialog');d.id='seatAsk';d.setAttribute('aria-labelledby','seatAskTitle');
 d.innerHTML='<h2 id="seatAskTitle" tabindex="-1" autofocus>'+(tab?'어느 창에 저장할까요?':'어느 기기에 저장할까요?')+'</h2><p>'+(tab?'두 창':'두 기기')+'에서 열려 있어요. 고르지 않은 쪽은 <b>오프라인</b>이 되고, 그동안 푼 건 <b>저장되지 않아요</b>.</p><div class="seat-pick"><button type="button" data-seat="here"><b>이 '+esc(tab?'창':act.me)+'</b><span>여기에 저장</span></button><button type="button" data-seat="there"><b>'+esc(o.name)+'</b><span>그쪽에 저장</span></button></div><p class="small muted">지금까지 저장한 기록은 그대로예요.</p>';
 d.addEventListener('cancel',e=>e.preventDefault());d.addEventListener('click',e=>{const b=e.target.closest('[data-seat]');if(!b||d.dataset.done)return;d.dataset.done='1';b.classList.add('chosen');for(const x of d.querySelectorAll('button'))x.disabled=true;Promise.resolve(act[b.dataset.seat]()).finally(()=>setTimeout(()=>{if(seatBox===d){delete d.dataset.done;for(const x of d.querySelectorAll('button'))x.disabled=false}},5000))});document.body.append(d);d.addEventListener('close',()=>{if(seatBox===d)d.showModal()}); /* 뒤로 가기 or Esc cannot leave it unanswered: opening waits for the answer */d.showModal()}
// the strip under the top bar: there as long as nothing is saved here
let seatT=0;
function seatBar(kind,text='',sub=''){clearTimeout(seatT);let el=$('#seatBar');const c=document.documentElement.classList;c.toggle('seat-out',kind==='out'||kind==='wait');if(!kind){el?.remove();sizeDrawer();return}
 if(!el){el=document.createElement('div');el.id='seatBar';el.setAttribute('role','status');el.innerHTML='<i aria-hidden="true"></i><p><b></b><span></span></p><button type="button">여기에 저장하기</button>';el.querySelector('button').onclick=()=>ctx.sync?.takeSeat?.();header.after(el)}
 el.dataset.kind=kind;el.querySelector('b').textContent=text;el.querySelector('span').textContent=sub;el.querySelector('button').hidden=kind!=='out'||!ctx.sync;sizeDrawer();if(kind==='on')seatT=setTimeout(()=>seatBar(''),3200)}
const seatHooks={bootBox:()=>bootNode||main.querySelector('.boot-state'),seatAsk,
 seatOut(o){seatAsk(null);cancelAuto();seatBar('out','오프라인 · 저장 안 됨','지금은 '+o.name+'에만 저장돼요');if(ctx.work)toast('지금은 오프라인이에요. 고치던 내용은 이 기기에 임시 저장돼 있어요.')},
 seatTaking(o){if(ctx.ready&&!ctx.bootStudy)seatBar('wait',o?o.name+'에서 하던 것 저장하는 중':'이어서 할 기록 받는 중','끝나면 여기서 이어져요')},
 seatWait(){if(ctx.ready)seatBar('wait','연결을 기다리는 중','연결되면 여기서 이어서 해요')},
 seatDone(){seatAsk(null);const k=$('#seatBar')?.dataset.kind;if(k&&k!=='on')seatBar('')},
 // what was studied while out is gone; the page is what the other device left, at the place it left
 takeNote:(k,s)=>takeBootNote(k,s),
 holding:()=>answersWaiting()||unsaved>0||mutating>0,
 async seatOn(s,opened){cancelAuto();for(let n=0;n<4;n++){await settleSaves().catch(()=>{});await writeQueue.catch(()=>{});if(!answersWaiting()&&!mutating)break} /* the last offline answer ends in memory too, before anything is kept again */
  forgetWaiting();const se=ctx.session,study=ctx.route==='study';ctx.out=null;opened?.();s=M.normalizeLibrary(s);if(ctx.sandbox){ctx.sandbox.state=s;seatBar('on','온라인','지금부터 푼 건 여기에 저장돼요');return}
  ctx.state=s;points.absorb(s);timer.absorb(s);ctx.suspendedStudy=null;ctx.session=null;seatBar('on','온라인','지금부터 푼 건 여기에 저장돼요');vaultSoon();
  if(study){const id=se?.deckId,place=id&&s.settings.sessions?.[id];if(place&&!place.complete&&s.cards.some(c=>c.deckId===id))await startDeckStudy(ctx,id,'continue');else if(se?.folderId&&s.folders.some(f=>f.id===se.folderId))await startFolderStudy(ctx,se.folderId,se.mode==='missed'?'missed':'continue');if(!ctx.session)route('home')}
  else if(['home','search','favorites','trash','settings','timer','reports'].includes(ctx.route)&&!dialog.open)draw()}};
function bootScreen(){if(!bootNode)return false;main.replaceChildren(bootNode);bootNode.hidden=false;$('#bootLine')?.remove();bootAsk();bootPanel();return true}
// 학습 화면 옆 게임창 (2026-12-21): 게임 모드 + 컴퓨터 화면에서만. 카드 칸이 좁으면 split-narrow — 해설이 카드 아래로
let menuWide=null; // the side menu's width, read before a page change touches anything: asked in the middle of it, the page about to go was worked out once more (2026-12-28 '렉')
function splitNarrowNow(){if(!ctx.gameSplit?.shown)return false;const side=document.documentElement.classList.contains('side-hidden')?0:menuWide??$('#sidebar').offsetWidth,w=innerWidth-side-48;return w-PANE.bar-Math.min(paneWidth(),Math.max(PANE.min,w-PANE.bar-PANE.card))<700}
function syncSplit(){const able=ctx.route==='study'&&winWide>850&&!ctx.sandbox&&!ctx.bootStudy&&!ctx.waitStudy&&gameMode();ctx.gameSplit={able,shown:able&&!paneHidden()};const c=document.body.classList;c.toggle('study-split',ctx.gameSplit.shown);c.toggle('split-narrow',splitNarrowNow());if(ctx.gameSplit.shown)document.documentElement.style.setProperty('--sgw',paneWidth()+'px')}
const splitChanged=()=>{if(ctx.route==='study'&&ctx.gameSplit?.shown&&!document.documentElement.classList.contains('sg-dragging')&&document.body.classList.contains('split-narrow')!==splitNarrowNow()){draw();return true}return false};
if('ResizeObserver' in window)new ResizeObserver(()=>{if(ctx.gameSplit?.shown)requestAnimationFrame(splitChanged)}).observe(main); // window or left menu resized
function setSplitWidth(n){const bar=main.querySelector('.study-game-resizer'),pane=main.querySelector('.study-game-pane');if(!bar||!pane)return null;const room=pane.getBoundingClientRect().right-main.querySelector(':scope>*').getBoundingClientRect().left-PANE.bar-PANE.card,w=clampPane(Math.min(n,Math.max(PANE.min,room)));
 document.documentElement.style.setProperty('--sgw',w+'px');bar.setAttribute('aria-valuenow',w);const q=main.querySelector('.active-study>.study-stage>.question');q?._fitText?.free();q?._fitText?.();return w} // the card's text follows the bar in the same frame
main.addEventListener('pointerdown',e=>{const bar=e.target.closest?.('.study-game-resizer');if(!bar||e.button>0)return;e.preventDefault();const html=document.documentElement,x0=e.clientX,w0=main.querySelector('.study-game-pane').getBoundingClientRect().width;let want=w0,w=null,raf=0;
 bar.setPointerCapture?.(e.pointerId);bar.classList.add('dragging');html.classList.add('sg-dragging');
 const apply=()=>{raf=0;w=setSplitWidth(want)??w},move=ev=>{want=w0+x0-ev.clientX;if(!raf)raf=requestAnimationFrame(apply)};
 const up=()=>{for(const t of ['pointerup','pointercancel','lostpointercapture'])bar.removeEventListener(t,up);bar.removeEventListener('pointermove',move);if(raf){cancelAnimationFrame(raf);apply()}bar.classList.remove('dragging');html.classList.remove('sg-dragging');if(w!=null){setPaneWidth(w);if(!splitChanged()&&ctx.route==='study')bindCardHead()}};
 bar.addEventListener('pointermove',move);for(const t of ['pointerup','pointercancel','lostpointercapture'])bar.addEventListener(t,up)});
main.addEventListener('keydown',e=>{if(!e.target.matches?.('.study-game-resizer')||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();e.stopPropagation();const w=setSplitWidth(paneWidth()+(e.key==='ArrowLeft'?20:-20));if(w!=null){setPaneWidth(w);if(!splitChanged())bindCardHead()}}); // the bar's own arrows, not ‹ › of the cards
function draw(){
 if(!ctx.ready||rendering)return;
 if(coming.size&&!withAnswers&&ctx.route!=='study'&&!ctx.work){const now=ctx.state;withAnswers=true;ctx.state=withComing(lightState(now));try{return draw()}finally{ctx.state=now;withAnswers=false}} // answers of the study just left are still being written: every page counts them from its first draw (study.mjs `coming`)
 draws++;keepAwake(ctx.route==='study');noteStudy();noteGame();if(ctx.bootStudy&&ctx.route!=='study'){bootScreen();return}waitFrame();if(ctx.bootStudy&&bootNode&&!$('#bootLine'))bootLine(parseInt(bootNode.querySelector('.boot-pct')?.textContent,10)||0);if(ctx.bootStudy)queueMicrotask(bootAsk);cancelSortAnimation();cancelViewMotion();dockObserver?.disconnect();cancelDrag?.();cancelShelf?.();rendering=true;
 try{noteRowHeights();const moved=document.body.dataset.route!==ctx.route;menuWide=moved&&ctx.route==='study'&&winWide>850?$('#sidebar').offsetWidth:null;document.body.dataset.route=ctx.route;applyTheme();const navCursor=nav(!moved);syncSearchBox();ctx.visible=[];if(ctx.folderId!==null&&!ctx.state.folders.some(x=>x.id===ctx.folderId))ctx.folderId=null;
 const selectionRects=new Map((moved?[]:[...main.querySelectorAll('.foldergrid,.deckgrid,.work-target,.panel:has(.resultrow)')]).map(el=>[selectionMotionKey(el),el.getBoundingClientRect().top]));const itemRects=moved||ctx.route==='study'?null:captureItems(),selectBefore=captureSelect();
 syncSplit();menuWide=null;timer.beat();const flying=moved&&ctx.route==='study'?timer.lift():null;if(timer.follow(ctx))syncTimer();if(ctx.route==='study'&&timer.noteEnd(ctx))syncTimer(); /* 타이머: the time is cut where the card / deck / page changes, and a deck studied to its end gets its ✓ */let html;if(ctx.route==='home')html=library(ctx);else if(ctx.route==='deck')html=ctx.work?workshopView(ctx.work):deckManager(ctx);else if(ctx.route==='search')html=searchView(ctx);else if(ctx.route==='favorites')html=favorites(ctx);else if(ctx.route==='trash')html=trashView(ctx);else if(ctx.route==='timer')html=timer.timerView(ctx);else if(ctx.route==='settings')html=settings();else if(ctx.route==='reports')html=reports.reportsView();else if(ctx.route==='game')html=gameView();else if(ctx.route==='drafts')html=draftsView(ctx);else if(ctx.route==='editor')html=editorView(active());else if(ctx.route==='bulk')html=bulkView(active());else if(ctx.route==='pdf')html=pdfView(active());else if(ctx.route==='study')html=searchStudyText(studyView(ctx));else html=library(ctx);const oldProgress=ctx.route==='study'&&main.querySelector('.active-study')?Object.fromEntries([...main.querySelectorAll('.progress-track span')].map(el=>[el.className,el.style.width])):null;const SCROLLERS=['.work-target','.shelf-tree','.photo-mcq-options','.study-question-body','.question.has-side-answer>.answer','.active-study>.study-stage>.question'],cardKey=ctx.route==='study'&&ctx.session?ctx.session.ids[ctx.session.i]:'';const keptScroll=(moved?[]:SCROLLERS).map(sel=>[sel,main.querySelector(sel)?.scrollTop||0]),keptStudy=main.dataset.studyCard||'',keptFit=main.querySelector('.active-study>.study-stage>.question')?.style.cssText||'';{const pane=ctx.gameSplit.shown&&main.querySelector(':scope>.study-game-pane'),bar=pane&&main.querySelector(':scope>.study-game-resizer');if(bar){for(const n of [...main.childNodes])if(n!==pane&&n!==bar)n.remove();bar.insertAdjacentHTML('beforebegin',html)} /* the game beside the card stays in the page untouched: only the card side is drawn again (no blink, no pause/resume per card) */else main.innerHTML=html+(ctx.gameSplit.shown?paneView():'')}if(ctx.bootStudy&&bootNode){bootNode.hidden=true;main.append(bootNode)} /* the account still writes its progress into the boot box: it stays in the page, hidden */main.dataset.studyCard=cardKey;if(moved){if(winWide<=850)sizeDrawer(); /* the phone's top bar is lower while studying: its height is known before the page is drawn, not one frame later */navCursor();if(flying&&ctx.session&&!ctx.session.complete)timer.land(flying)} /* both measure: asked before the new page was in, they worked out the whole page about to be thrown away (2026-12-28 '렉') */giveRowHeights();
 // same card redrawn (e.g. picking one of several answers): keep the fitted text/photo sizes from the start, so no frame is drawn at the default size before fitText runs (that showed as a stutter)
 if(cardKey&&cardKey===keptStudy&&keptFit){const nq=main.querySelector('.active-study>.study-stage>.question');if(nq)nq.style.cssText=keptFit}for(const [sel,top] of keptScroll){if(!top)continue;if(!sel.startsWith('.work')&&!sel.startsWith('.shelf')&&(!cardKey||cardKey!==keptStudy))continue;const el=main.querySelector(sel);if(el)el.scrollTop=top}bindWorkshopSticky();bindStickyTools();bindMoreResults();markClampedDescriptions();mountAv(ctx);ctx.fitOpenRows?.();if(ctx.moreOpen){const t=ctx.moreOpen==='tools'?main.querySelector('.unified-tools.more-open'):main.querySelector('.more-open[data-item-id="'+CSS.escape(ctx.moreOpen)+'"]');if(t)tileMenu(t)}if(ctx.route==='study'){applySilhouettes(main,main.dataset.studyCard||'');bindMobileStudy();bindStudyPanel(ctx);bindStudySwipe(ctx);bindFlashTap(ctx);bindDockDrag(ctx);bindCardHead();bindLimit(ctx);warmGlyphs(ctx);bindArrowHold(ctx);if(oldProgress&&!matchMedia('(prefers-reduced-motion: reduce)').matches)for(const el of main.querySelectorAll('.progress-track span')){const from=oldProgress[el.className]||'0%',to=el.style.width;if(from!==to)el.animate?.([{width:from},{width:to}],{duration:220,easing:'cubic-bezier(.2,.75,.25,1)'})}}if(ctx.route==='deck'&&ctx.work){bindWorkPalette();bindAttachDrop(ctx.work)}if(ctx.route==='game'||ctx.gameSplit.shown)showGame().catch(fail);else hideGame();animateView(selectionRects,itemRects,selectBefore)
 }finally{rendering=false;touchBack();const t=$('#toast');if(!t.hidden)placeToast(t)}
}
function item(s,k,id){return (k==='folder'?s.folders:k==='deck'?s.decks:s.cards).find(x=>x.id===id)}
function selected(){return [...ctx.selected].map(key=>{const p=key.indexOf(':');return{kind:key.slice(0,p),id:key.slice(p+1)}}).filter(x=>item(ctx.state,x.kind,x.id))}
async function leaveWorkshop(){
 const w=ctx.work;if(!w)return true;if(w.leaving)return false;
 if(w.committing||w.pdf?.busy||w.attachmentBusy){toast('처리 중인 작업을 마친 후 이동하세요.');return false}
 w.leaving=true;
 try{
  await w.waitForMutations();if(ctx.work!==w)return false;
  discardUnchangedBulk(w);
  // Drafts save themselves; leaving only asks whether to keep the changes in the deck.
  const choice=!workshopChanged(w)?'discard':await ask('변경사항을 저장할까요?','<p>저장하지 않으면 이번에 바꾼 내용이 사라져요. 이미 저장된 덱과 카드는 그대로예요.</p>',{ok:'저장',discard:'저장 안 함'});
  if(!choice||ctx.work!==w)return false;
  if(choice===true){w.leaving=false;try{await workshopAction(w,{action:'work-commit'})}catch(err){fail(err)}return !ctx.work}
  if(choice==='discard'&&!workshopChanged(w)){ // nothing to lose: leave at once, the empty draft is cleared behind
   const key=accountKey;w.discarding=true;ctx.drafts=ctx.drafts.filter(x=>x.id!==w.workshop.id);if(ctx.work===w)ctx.work=null;persistDrafts().catch(err=>{if(accountKey===key)fail(err)});return true}
  if(choice==='discard'){
   const prior=ctx.drafts,key=accountKey;
   w.discarding=true;ctx.drafts=prior.filter(x=>x.id!==w.workshop.id);
   try{await persistDrafts()}catch(err){if(accountKey===key){ctx.drafts=prior;w.discarding=false}throw err}
   if(ctx.work===w)ctx.work=null;
   return accountKey===key;
  }
  if(ctx.route==='pdf')await savePDFDraft(w);
  if(ctx.route==='editor'&&w.bulkDetail!==undefined&&w.bulk&&w.editing){w.bulk.rows[w.bulkDetail]=structuredClone(w.editing);w.drafts=w.drafts.filter(x=>x.id!==w.editing.id);delete w.bulkDetail;w.editing=null}
  await w.persistDrafts();if(ctx.work!==w)return false;ctx.work=null;return true
 }finally{w.leaving=false}
}
// Folder name changes right where it is written (user 2026-12-20 '이렇게까지 본격적으로 뜰 필요 있을까'): the tray's 이름 button or the
// folder's own name in the path above. An input laid exactly over the text — the text sits inside a button, which can't hold a caret.
function renameFolderInline(id,el){const f=item(ctx.state,'folder',id);if(!f||!canEdit(ctx,f)||ctx.locked||!el?.isConnected||document.querySelector('.folder-rename'))return;
 const r=el.getBoundingClientRect(),cs=getComputedStyle(el),inp=document.createElement('input');inp.className='folder-rename';inp.maxLength=120;inp.value=f.name;inp.setAttribute('aria-label','폴더 이름');
 Object.assign(inp.style,{left:r.left+scrollX-4+'px',top:r.top+scrollY+r.height/2+'px',height:r.height+4+'px',font:cs.font,letterSpacing:cs.letterSpacing});const fit=()=>{el.textContent=inp.value||'\u00a0';inp.style.width=el.getBoundingClientRect().width+8+'px'};
 document.body.appendChild(inp);el.style.visibility='hidden';fit();inp.addEventListener('input',fit);inp.focus();inp.select();let done=false;
 const finish=async save=>{if(done)return;done=true;const v=inp.value.replace(/\s+/g,' ').trim();inp.remove();el.textContent=f.name;el.style.visibility='';
  if(save&&v&&v!==f.name){try{await mutate(s=>{const y=item(s,'folder',id);if(y)y.name=M.uniqueName(s,'folder',v,y.parentId,id)})}catch(e){fail(e)}}};
 inp.addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Enter'){e.preventDefault();finish(true)}else if(e.key==='Escape'){e.preventDefault();finish(false)}});
 inp.addEventListener('blur',()=>finish(true))} // placed in the page, so it scrolls along with the name and under the bars at the top (a phone's keyboard scrolls the page; that used to end the edit)
// Colour right from the tray / tile: a small palette next to the button, the pick applies at once (user 2026-12-20).
function colorPop(btn,kind,id){document.querySelector('.color-pop')?.remove();const x=item(ctx.state,kind,id);if(!x||!canEdit(ctx,x))return;const cur=x.color||M.NO_COLOR,pop=document.createElement('div');pop.className='color-pop';pop.setAttribute('role','dialog');pop.setAttribute('aria-label','색상');
 pop.innerHTML=['none',...M.PALETTE].map(c=>'<button type="button" class="cp-swatch'+(c==='none'?' cp-none':'')+(String(cur).toLowerCase()===c.toLowerCase()?' on':'')+'" data-c="'+c+'" '+(c==='none'?'':'style="--c:'+c+'"')+' aria-label="'+(c==='none'?'색상 없음':c)+'"></button>').join('');
 document.body.appendChild(pop);const r=btn.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight;
 pop.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px';pop.style.top=(r.bottom+h+10>innerHeight?r.top-h-8:r.bottom+8)+'px';
 const close=()=>{pop.classList.add('closing');setTimeout(()=>pop.remove(),130);document.removeEventListener('pointerdown',off,true);document.removeEventListener('keydown',esc_,true)},off=e=>{if(!pop.contains(e.target)&&!btn.contains(e.target))close()},esc_=e=>{if(e.key==='Escape')close()};
 document.addEventListener('pointerdown',off,true);document.addEventListener('keydown',esc_,true);addEventListener('scroll',close,{once:true,passive:true});
 pop.onclick=async e=>{const s=e.target.closest('.cp-swatch');if(!s)return;close();const c=s.dataset.c==='none'?M.NO_COLOR:s.dataset.c;if(String(c).toLowerCase()===String(cur).toLowerCase())return;try{await mutate(st=>{const y=item(st,kind,id);if(y)y.color=M.color(c,cur)})}catch(err){fail(err)}}}
function openFolder(id){ctx.folderId=id||null;route('home')}
function openDeck(id){if(ctx.work?.deckId===id){route('deck');return}const d=item(ctx.state,'deck',id);if(!d)return toast('덱을 찾지 못했어요.');if(d.shared&&!ctx.sharedDrive?.isAdmin)return toast(M.SHARED_LOCKED);const from=[ctx.deckId,ctx.folderId];ctx.deckId=id;ctx.folderId=d.folderId;return openWorkshop(id).then(()=>{if(!ctx.work)[ctx.deckId,ctx.folderId]=from})}
// Forms opened with {guard:true} (카드 수정): closing with changes asks first (user 2026-12-13 '수정 사항이 있는데 나가면 수정하지 않고 나가겠습니까').
let modalGuard=null;const modalFormState=()=>{const b=$('#modalBody');return [...b.querySelectorAll('input:not([type=file]),textarea,select')].map(x=>x.type==='checkbox'||x.type==='radio'?x.checked:x.value).join('\u0001')+'|'+[...b.querySelectorAll('[contenteditable="true"],[contenteditable="plaintext-only"]')].map(x=>x.textContent).join('\u0001')+'|'+[...b.querySelectorAll('img')].map(i=>i.src.length+':'+i.src.slice(-40)).join(',')};
function askLeave(){if(dialog.querySelector('.leave-bar'))return;const bar=document.createElement('div');bar.className='leave-bar';bar.setAttribute('role','alertdialog');bar.innerHTML='<p><b>수정한 내용이 있어요.</b><br>저장하지 않고 나갈까요?</p><div class="row"><button type="button" class="leave-stay">계속 수정</button><button type="button" class="danger leave-go">수정하지 않고 나가기</button></div>';
 bar.querySelector('.leave-stay').onclick=()=>{bar.classList.add('leaving');setTimeout(()=>bar.remove(),180)};bar.querySelector('.leave-go').onclick=()=>{modalGuard=null;dialog.close('cancel')};dialog.querySelector('#modalForm').append(bar);bar.querySelector('.leave-stay').focus({preventScroll:true})}
dialog.addEventListener('cancel',e=>{if(modalGuard?.()){e.preventDefault();askLeave()}});
dialog.addEventListener('click',e=>{const button=e.target.closest('button[type="button"][value]');if(!button||!dialog.open)return;if(button.value==='cancel'&&modalGuard?.()){e.preventDefault();askLeave();return}if(button.value==='cancel'||button.value==='discard'&&button.id==='modalDiscard'&&!button.hidden){e.preventDefault();dialog.close(button.value)}});
// Closing a window or a menu puts the keyboard back where it was opened from; when that button is hidden or gone by then, on the same row's 三.
const focusable=el=>!!el?.isConnected&&!el.closest('[inert]')&&!(el.closest('.library-list .row-actions')&&!el.closest('.more-open'))&&el.checkVisibility?.({visibilityProperty:true})!==false;
const typedIn=el=>!!el?.matches?.('input:not([type=checkbox],[type=radio],[type=button],[type=color],[type=file]),textarea,[contenteditable="true"],[contenteditable="plaintext-only"]');
function focusBack(from,rowId,rec=false){const at=document.activeElement;if(!from||at&&at!==document.body&&!dialog.contains(at)&&focusable(at))return;
 const to=focusable(from)&&!dialog.contains(from)?from:rowId&&[...main.querySelectorAll('[data-item-id="'+CSS.escape(rowId)+'"] .tile-more')].find(el=>focusable(el)&&!!el.closest('[data-recent]')===rec);
 if(to&&!(typedIn(to)&&matchMedia('(hover:none)').matches))to.focus({preventScroll:true})}
function ask(title,body,{ok='확인',cancel='취소',danger=false,onOpen=null,readValues=null,chooser=false,discard=null,info=false,guard=false}={}){
 if(dialog.open)return Promise.resolve(null);let from=document.activeElement;const rowId=from?.closest?.('[data-item-id]')?.dataset.itemId||from?.dataset?.id,rowRec=!!from?.closest?.('[data-recent]');if(from===document.body)from=null;else if(typedIn(from)&&matchMedia('(hover:none)').matches){from.blur();from=null} /* a phone: the keyboard must not come back up when the window closes */cancelDrag?.();$('#modalOK').disabled=false;dialog.classList.toggle('chooser',chooser);$('#modalOK').hidden=chooser||info; // Save/OK sits next to the close (X) button; X = cancel
 // a plain question (just a sentence or two): the buttons sit under it — [취소][삭제/확인] — instead of up by the title (2026-12-20 '위에 문장, 밑에 버튼 두 개')
 const simple=!chooser&&!info&&String(body).length<400&&!/<(?!\/?(p|b|br|strong|em|span|small)\b)/i.test(body),acts=dialog.querySelector('.modal-actions'),head=dialog.querySelector('.modal-heading');dialog.classList.toggle('confirm-mode',simple);if(simple)$('#modalForm').append(acts);else if(acts.parentElement!==head)head.append(acts);
 const named=simple||cancel!=='취소'&&!chooser;$('.modal-cancel').hidden=!named;$('.modal-cancel').textContent=cancel;$('.modal-close').setAttribute('aria-label',named?cancel:'닫기');$('.modal-close').title=named?cancel:'닫기';$('#modalDiscard').hidden=!discard;$('#modalDiscard').textContent=discard||'';$('#modalTitle').textContent=title;$('#modalBody').className='';$('#modalBody').innerHTML=body /* a window's own body class (AI 창) used to stay and widen every later window */;$('#modalOK').textContent=ok;$('#modalOK').classList.toggle('danger',danger);dialog.returnValue='cancel';
 return new Promise((resolve,reject)=>{const closed=()=>{modalGuard=null;dialog.querySelector('.leave-bar')?.remove();focusBack(from,rowId,rowRec);try{let value=null;if(dialog.returnValue==='ok')value=readValues?readValues():true;else if(discard&&dialog.returnValue==='discard')value='discard';resolve(value)}catch(err){reject(err)}};dialog.addEventListener('close',closed,{once:true});try{dialog.showModal();dialog.scrollTop=$('#modalBody').scrollTop=0; /* the last window's scroll was kept (2026-12-23) */$('#modalTitle').focus({preventScroll:true});onOpen?.();if(guard){modalGuard=null;requestAnimationFrame(()=>{if(!dialog.open)return;const start=modalFormState();modalGuard=()=>modalFormState()!==start})}}catch(err){dialog.removeEventListener('close',closed);if(dialog.open)dialog.close('cancel');reject(err)}})
}
async function confirm(title,message,ok='확인'){const destructive=ok.includes('삭제')||ok.includes('초기화');const label=ok.replace(/^예,\s*/,'');return !!await ask(title,'<p>'+esc(message)+'</p>',{ok:label,danger:destructive})}
async function createOrEdit(kind,id=null){
 if(kind==='deck')return openWorkshop(id);
 const x=id?item(ctx.state,kind,id):null;if(id&&!x)return;const base=x?.color||M.NO_COLOR;
 const value=await ask(x?(kind==='folder'?'폴더 설정':'덱 설정'):(kind==='folder'?'새 폴더':'덱 만들기'),'<label for="itemName">이름</label><input id="itemName" required maxlength="120" value="'+esc(x?.name||'')+'"><label>색상</label>'+paletteHTML(base),{ok:x?'저장':'만들기',onOpen:()=>{bindPalette();const name=$('#itemName');name.focus();name.addEventListener('input',()=>name.setCustomValidity(''));name.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!name.value.trim())name.setCustomValidity('이름을 입력하세요.');name.form.requestSubmit($('#modalOK'))}});},readValues:()=>({name:$('#itemName').value.trim(),color:pickedColor($('#pickColor'))})});
 if(!value||!value.name)return;
 const result=await inDrive(()=>mutate(s=>{if(x){const y=item(s,kind,id),p=kind==='folder'?y.parentId:y.folderId;y.name=M.uniqueName(s,kind,value.name,p,id);y.color=M.color(value.color,base);return y}return kind==='folder'?M.createFolder(s,value.name,ctx.folderId,value.color):M.createDeck(s,value.name,ctx.folderId,value.color)},{first:!!x||kind!=='deck'}));
 if(!x&&kind==='deck')openDeck(result.id);else toast('저장했어요.')
}
// 을/를 after a name: by its last letter; a name ending in something that can not be read for sure gets both
const eul=w=>{const c=w.trim().slice(-1),n=c.charCodeAt(0)-0xac00;return n>=0&&n<11172?(n%28?'을':'를'):/[013678]/.test(c)?'을':/[2459]/.test(c)?'를':'을(를)'};
async function restorePicked(e,part){const n=(part.cards||[]).length,decks=new Set(part.decks||[]),cards=e.cards.filter(r=>(part.cards||[]).includes(r.item.id)&&!decks.has(r.item.deckId)),names=[...decks].map(k=>e.decks.find(r=>r.item.id===k)?.item.name).filter(Boolean),homes=[...new Set(cards.map(r=>r.item.deckId))].map(k=>ctx.state.decks.find(x=>x.id===k)?.name||e.decks.find(r=>r.item.id===k)?.item.name||'');let got=null;
 await mutate(s=>{got=M.restorePart(s,e.id,part)},{first:false,ready:()=>{const left=ctx.trashPick?.get(e.id);ctx.trashPick?.delete(e.id);if(got?.rest){if(ctx.trashOpen?.delete(e.id))ctx.trashOpen.add(got.rest);if(ctx.trashAll?.delete(e.id))ctx.trashAll.add(got.rest);if(left)ctx.trashPick.set(got.rest,new Set([...left].filter(x=>![...(part.cards||[]),...[...decks].map(k=>'d:'+k)].includes(x)&&!e.cards.some(r=>r.item.id===x&&decks.has(r.item.deckId)))))}else ctx.trashOpen?.delete(e.id);ctx.noFlip=true}});
 toast((names.length?names.length===1?'‘'+names[0]+'’ 덱을 복구했어요':'덱 '+names.length+'개를 복구했어요':'')+(names.length&&cards.length?' · ':'')+(cards.length?'카드 '+cards.length+'장을 '+(homes.length===1&&homes[0]?'‘'+homes[0]+'’ 덱으로 ':'')+'복구했어요':'')+'.'+(got?.home?' 폴더는 아직 휴지통에 있어 홈에 넣었어요.':''))}
// a tick inside an opened entry: only the ticks and the bar change, nothing is drawn again
function trashTick(x){const e=ctx.state.trash.find(v=>v.id===x.dataset.entry);if(!e)return;const all=ctx.trashPick??=new Map(),p=all.get(e.id)||new Set();all.set(e.id,p);const put=(k,on)=>on?p.add(k):p.delete(k),deck=id=>{const cs=e.cards.filter(r=>r.item.deckId===id);cs.length?cs.forEach(r=>put(r.item.id,x.checked)):put('d:'+id,x.checked)};
 if(x.dataset.tdCheck==='card')put(x.dataset.id,x.checked);else if(x.dataset.tdCheck==='deck')deck(x.dataset.id);else{for(const r of e.decks)deck(r.item.id);for(const r of e.cards)put(r.item.id,x.checked)}
 const box=document.getElementById('trash-detail-'+e.id);if(!box)return;const picks=new Set(trashPicks(ctx,e).decks);for(const c of box.querySelectorAll('input[data-td-check="card"]'))c.checked=p.has(c.dataset.id);
 for(const c of box.querySelectorAll('input[data-td-check="deck"]')){c.checked=picks.has(c.dataset.id);c.toggleAttribute('data-part',!c.checked&&e.cards.some(r=>r.item.deckId===c.dataset.id&&p.has(r.item.id)))}
 const bar=box.querySelector('.td-bar'),had=document.activeElement===x&&x.dataset.tdCheck==='all';bar.innerHTML=trashPickBar(ctx,e);if(had)bar.querySelector('input').focus({preventScroll:true})}
async function removeSelection(list){
 if(!list.length)return toast('자료를 선택하세요.');
 const down=list.filter(x=>x.kind!=='card'&&item(ctx.state,x.kind,x.id)?.shared);if(down.length){if(down.length<list.length)return toast('공유 드라이브의 자료와 내 자료는 따로 지워 주세요.');
  if(!await confirm('공유 드라이브에서 내리기',down.length+'개를 공유 드라이브에서 내려요. 다른 사람들의 화면에서도 사라져요.','내리기'))return;await sharedWrite(sh=>{for(const x of down)if((x.kind==='folder'?sh.folders:sh.decks).some(y=>y.id===x.id))M.removeFromShared(sh,x.kind,x.id)},'공유 드라이브에서 내렸어요.','공유 드라이브에서 내리는 중','down');ctx.selected.clear();ctx.selectMode=false;draw();return}
 const one=list.length===1?item(ctx.state,list[0].kind,list[0].id):null,name=one?.name?.trim()||'',short=name.length>40?name.slice(0,40)+'…':name,folder=list.some(x=>x.kind==='folder');
 if(!await confirm(short?'‘'+short+'’'+eul(name)+' 지울까요?':list.length===1?'이 카드를 지울까요?':list.length+'개를 지울까요?',(folder?'폴더 안의 덱도 함께 옮겨져요. ':'')+'휴지통에서 복구할 수 있어요.','휴지통으로'))return;
 const e=await mutate(s=>M.trashItems(s,list),{ready:()=>ctx.selected.clear()});toast('휴지통으로 옮겼어요.',()=>mutate(s=>M.restore(s,e.id)))
}
// 이어서 학습 places of these decks, to put back with 실행 취소 (a deck studied again since keeps its new place)
function keepSessions(ids){const was=structuredClone(Object.entries(ctx.state.settings.sessions||{}).filter(([k])=>ids.has(k)));return s=>{for(const [k,v] of was)if(!s.settings.sessions?.[k]&&s.decks.some(d=>d.id===k))(s.settings.sessions??={})[k]=v}}
async function resetFolder(id){const f=ctx.state.folders.find(x=>x.id===id);if(!f)return;const decks=M.folderDecks(ctx.state,id),checked=decks.reduce((n,d)=>n+ctx.state.cards.filter(c=>c.deckId===d.id&&['known','missed'].includes(ctx.state.ratings[c.id])).length,0);
 if(!decks.length)return toast('이 폴더에는 덱이 없어요.');
 if(!await confirm('폴더 전체 학습 초기화','‘'+f.name+'’ 안의 덱 '+decks.length+'개(하위 폴더 포함)의 학습 기록을 모두 지워요'+(checked?' (평가한 카드 '+checked+'장)':'')+'. 카드와 순서, 오답 통계의 틀린 횟수는 그대로예요.','모두 초기화'))return;await settleSaves(); // a study just left writes its place first, not over the cleared record
 const ids=new Set(decks.map(d=>d.id)),kept=keepSessions(ids),b=await mutate(s=>M.resetFolder(s,id));toast('덱 '+decks.length+'개의 학습 기록을 초기화했어요.',()=>mutate(s=>{const cards=new Set(s.cards.filter(c=>ids.has(c.deckId)).map(c=>c.id));for(const [k,v] of Object.entries(b.ratings))if(cards.has(k)&&!s.ratings[k])s.ratings[k]=v;for(const e of b.events)if(cards.has(e.id))s.events.push(e);kept(s)}))
}
async function reset(id){
 if(!await confirm('학습 기록을 초기화할까요?','이 덱의 학습 기록만 지워요. 카드와 순서, 오답 통계의 틀린 횟수는 그대로예요.','초기화'))return;await settleSaves();
 const kept=keepSessions(new Set([id])),b=await mutate(s=>M.resetDeck(s,id));toast('학습 기록을 초기화했어요.',()=>mutate(s=>{const ids=new Set(s.cards.filter(c=>c.deckId===id).map(c=>c.id));for(const [k,v] of Object.entries(b.ratings))if(ids.has(k)&&!s.ratings[k])s.ratings[k]=v;for(const e of b.events)if(ids.has(e.id))s.events.push(e);kept(s)}))
}
// Where the picked things are now is not offered; with more than one place left, one has to be picked first.
async function bulkMove(list){if(!list.length)return toast('자료를 선택하세요.');const cards=list.some(x=>x.kind==='card'),other=list.some(x=>x.kind!=='card');if(cards&&other)return toast('카드와 폴더/덱은 따로 선택하세요.');
 const st=ctx.state,field={card:'deckId',deck:'folderId',folder:'parentId'},was=list.map(x=>{const y=item(st,x.kind,x.id);return y&&{...x,from:y[field[x.kind]]??null,name:y.name}}).filter(Boolean),here=new Set(was.map(w=>w.from)),inside=new Set(was.flatMap(w=>w.kind==='folder'?[...M.descendants(st,w.id)]:[]));
 const sh=list.filter(x=>x.kind==='card'?M.isSharedCard(st,item(st,'card',x.id)):item(st,x.kind,x.id)?.shared).length;if(sh&&sh<list.length)return toast('공유 드라이브의 자료와 내 자료는 따로 옮겨 주세요.');
 const places=(cards?st.decks.filter(d=>!!d.shared===!!sh).map(d=>[d.id,pathName(st,d.id)]):[[null,sh?'공유 드라이브':'홈'],...st.folders.filter(f=>!!f.shared===!!sh).map(f=>[f.id,M.folderPath(st,f.id).map(x=>x.name).join(' / ')])]).filter(([id])=>!inside.has(id)&&!(here.size===1&&here.has(id)));
 if(!places.length)return toast(cards?'옮길 다른 덱이 없어요.':'옮길 다른 폴더가 없어요.');const one=places.length===1;
 const to=await ask('이동할 위치','<select id="target" aria-label="이동할 위치">'+(one?'':'<option value="-1" selected disabled hidden>'+(cards?'덱을 고르세요':'폴더를 고르세요')+'</option>')+places.map(([,name],i)=>'<option value="'+i+'">'+esc(name)+'</option>').join('')+'</select>',{ok:'이동',onOpen:()=>{const t=$('#target');$('#modalOK').disabled=!one;t.onchange=()=>{$('#modalOK').disabled=t.value==='-1'}},readValues:()=>places[$('#target').value]});if(!to)return;
 await moveItems(was.filter(w=>w.from!==to[0]),to[0],cards)
}
async function moveItems(moved,dest,cards,what=''){const sh=!cards&&!!item(ctx.state,moved[0]?.kind,moved[0]?.id)?.shared;
 const field={card:'deckId',deck:'folderId',folder:'parentId'},orders=new Map();if(!cards)for(const x of moved){const k=JSON.stringify([x.kind,x.from]);if(!orders.has(k))orders.set(k,siblings(ctx.state,x.kind,x.from,sh).map(y=>y.id))}
 await mutate(s=>{if(!cards){s.folders=s.folders.map(x=>({...x}));s.decks=s.decks.map(x=>({...x}))} /* folders and decks only: no card is copied for it */for(const x of moved){if(x.kind==='card'){if(!s.decks.some(d=>d.id===dest))throw Error('옮길 덱이 없어졌어요. 다른 덱을 골라 주세요.');item(s,'card',x.id).deckId=dest}else x.now=M.move(s,x.kind,x.id,dest).name}},{light:!cards,ready:()=>ctx.selected.clear()});
 const name=dest===null?sh?'공유 드라이브 맨 위로':'홈으로':'‘'+item(ctx.state,cards?'deck':'folder',dest).name+'’ '+(cards?'덱으로':'폴더로');
 toast((what?'':cards?'카드 '+moved.length+'장을 ':moved.length+'개를 ')+name+' 옮겼어요.',()=>mutate(s=>{for(const x of moved){const y=item(s,x.kind,x.id),f=field[x.kind];if(!y||(y[f]??null)!==dest||x.from!==null&&!(cards?s.decks:s.folders).some(p=>p.id===x.from))continue;if(cards)y[f]=x.from;else{M.move(s,x.kind,x.id,x.from);if(y.name===x.now)y.name=M.uniqueName(s,x.kind,x.name,x.from,x.id)}}
  // and in the old order, as long as the same things are there
  if(!cards)for(const [key,ids] of orders){const [k,from]=JSON.parse(key),now=siblings(s,k,from,sh).map(x=>x.id);if(now.length===ids.length&&ids.every(id=>now.includes(id)))M.reorder(s,k,ids,from)}}))
}
// a copy of my own deck put into the 공유 드라이브: its whole inside goes with it, without what is only mine
function giveToDrive(s,kind,id){const fs=kind==='folder'?M.descendants(s,id):new Set(),ds=new Set(s.decks.filter(d=>kind==='deck'?d.id===id:fs.has(d.folderId)).map(d=>d.id));for(const f of s.folders)if(fs.has(f.id))f.shared=true;for(const d of s.decks)if(ds.has(d.id)){d.shared=true;delete d.studySettings;if(d.lock)throw Error('잠금 덱은 공유 드라이브에 넣을 수 없어요. 먼저 일반 덱으로 되돌려 주세요.')}for(const c of s.cards)if(ds.has(c.deckId)){delete c.origin;delete c.linkedRoot}}
const siblings=(s,kind,parent,shared=false)=>(kind==='folder'?s.folders.filter(x=>(x.parentId??null)===parent):s.decks.filter(x=>(x.folderId??null)===parent)).filter(x=>!!x.shared===shared);
// a deck or folder dropped onto a folder (drag.mjs): the toast says where it went — on a phone the finger covers the folder — and takes it back (2026-12-24)
// 끌어서 순서 바꾸기: the rows on the page are already in the new order, so only the library is saved — letting go drew the whole page again (~90ms with 50 decks, 2026-12-27).
// Something else drawn while it was being saved still had the old order: then the page is drawn once more.
ctx.reorderShown=async(kind,ids,parent)=>{const n=draws,at=new Map(ids.map((id,i)=>[id,i])),mine=x=>x.kind===kind&&at.has(x.id),line=ctx.visible.filter(mine).sort((a,b)=>at.get(a.id)-at.get(b.id));let k=0;ctx.visible=ctx.visible.map(x=>mine(x)?line[k++]:x);
 await mutate(async s=>{await painted();M.reorder(s,kind,ids,parent)},{render:false,light:true});if(draws!==n)draw()};
ctx.moveInto=async(kind,id,dest)=>{const y=item(ctx.state,kind,id);if(y)await moveItems([{kind,id,from:(kind==='folder'?y.parentId:y.folderId)??null,name:y.name}],dest,false,y.name)};
async function bulkColor(list){list=list.filter(x=>x.kind!=='card');if(!list.length)return toast('폴더 또는 덱을 선택하세요.');const c=await ask('색상 변경',paletteHTML(M.NO_COLOR),{ok:'변경',onOpen:bindPalette,readValues:()=>pickedColor($('#pickColor'))});if(c)await mutate(s=>list.forEach(x=>item(s,x.kind,x.id).color=M.color(c,M.DEFAULT_DECK_COLOR)))}
// the library with the real photos of these cards in it, for what is written out: JSON, PDF (photos.mjs)
async function withPhotos(st,cards){const refs=[...new Set(cards.flatMap(M.cardRefs))].filter(k=>isCold(st.media?.[k])),far=refs.filter(k=>!onDisk.has(k)).length;if(far>5)toast('사진 '+far+'장을 받고 있어요…');return photos.fill(st,refs)}
// cards whose photo carries 가림 칸 go out as a ZIP: cards.json and each photo once (2026-12-27). groups: [{name,ids}]. The photos are read 16 at a time.
const covered=(st,ids)=>{const set=new Set(ids);return st.cards.some(c=>set.has(c.id)&&M.photoMasks(c).length)};
async function exportPack(st,groups,name){toast('ZIP을 만들고 있어요…');const all=new Set(groups.flatMap(g=>[...g.ids])),keys=new Set(st.cards.filter(c=>all.has(c.id)).flatMap(M.cardRefs).filter(k=>!M.isLink(k))),named={...st,media:Object.fromEntries([...keys].map(k=>[k,{data:k}]))};
 const load=async part=>{const got=new Map(),cold=[];for(const k of part){const v=st.media?.[k];typeof v?.data==='string'?got.set(k,v):cold.push(k)}if(cold.length)for(const [k,v] of await photos.load(cold,{keep:false,open:true}))got.set(k,v);return got};
 const out=groups.map(g=>({name:g.name,cards:M.exportCards(named,[...g.ids])})).filter(g=>g.cards.length);if(!out.length){toast('내보낼 카드가 없어요.');return}
 downloadZip(await writePack(out,load),name);toast((out.length>1?'덱 '+out.length+'개 · ':'')+'카드 '+out.reduce((n,g)=>n+g.cards.length,0).toLocaleString('ko-KR')+'장과 사진 '+keys.size.toLocaleString('ko-KR')+'장을 ZIP으로 내보냈어요.')}
let backing=null;
// The backup holds every photo, also those this device has not received yet; they are brought 32 at a time (storage.mjs backupFile)
function exportBackup(){return backing??=(async()=>{const st=vault.raw(ctx.state),far=Object.keys(st.media).filter(k=>isCold(st.media[k])&&!onDisk.has(k)).length;let said=0;if(far)toast('사진 '+far.toLocaleString()+'장을 받아 백업에 담고 있어요…');
 const blob=await backupFile(st,photos.loadMost,{onProgress:({done,total})=>{if(far&&done<total&&Date.now()-said>1500){said=Date.now();toast('백업 만드는 중 · 사진 '+done.toLocaleString()+' / '+total.toLocaleString())}}}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='flash-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);if(far)toast('백업 파일을 내보냈어요.')})().finally(()=>{backing=null})}
async function restoreBackup(file){let next;try{next=await M.migrateLegacy(await readBackup(file))}catch(e){console.warn('restore backup',e);return toast('백업 파일을 읽을 수 없어요. 파일이 깨졌거나 백업 파일이 아니에요.')}
 // the user's own decks and cards (the 공유 드라이브 copies come back by themselves)
 const count=s=>{const own=new Set(s.decks.filter(d=>!d.shared).map(d=>d.id));return{decks:own.size,cards:s.cards.filter(c=>own.has(c.deckId)).length}},say=n=>'<b>덱 '+n.decks+'개 · 카드 '+n.cards+'장</b>',now=count(ctx.state),then=count(next),empty=!then.cards&&now.cards>0,save=$('#modalDiscard');
 // the middle button saves the current library without closing the window
 const ok=await ask('백업 복원','<p>지금 자료 '+say(now)+'<br>→ 백업 파일 '+say(then)+'</p>'+(empty?'<p><strong>백업 파일에 카드가 없어요. 복원하면 지금 자료가 모두 비워져요.</strong></p>':'<p>지금 자료에만 있는 덱과 학습 기록은 사라져요.</p>'),{ok:'복원',danger:empty,discard:'지금 자료 백업',onOpen:()=>{save.onclick=async e=>{e.stopPropagation();save.textContent='백업 만드는 중…';try{await exportBackup();save.textContent='✓ 백업했어요'}catch(err){save.textContent='지금 자료 백업';fail(err)}}}});
 save.onclick=null;if(ok!==true)return;
 await settleSaves().catch(()=>{});await writeQueue.catch(()=>{}); // the place of the card just left is still on its way to the disk: written first, never over the restored copy
 const key=accountKey,before=ctx.state;await store(key+':before-restore',before);const swap=async(to,only)=>{await settleSaves().catch(()=>{});await mutate(s=>{if(only&&(ctx.state!==only||accountKey!==key))throw Error('그사이 자료가 바뀌어서 되돌리지 못했어요.');for(const k of Object.keys(s))delete s[k];Object.assign(s,to)},{allowShared:true,render:false});ctx.session=null;ctx.suspendedStudy=null;ctx.folderId=null;route('home')};
 await swap(next);const done=ctx.state;toast('백업 파일의 자료로 바꿨어요.',()=>swap(cloneState(before),done))}
// one settings switch: name, what it does, the switch
const switchRow=(title,desc,attrs,on,cls='')=>'<label class="switch-row'+cls+'"><span class="grow"><strong>'+title+'</strong><span class="small muted">'+desc+'</span></span><span class="switch-ui"><input type="checkbox" role="switch" aria-label="'+title+'" '+attrs+(on?' checked':'')+'><span class="switch-track" aria-hidden="true"></span><span class="switch-label" aria-hidden="true"></span></span></label>';
// 설정 › 사진: how many of the library's photos this device has, and a way to receive the rest at once (before going somewhere without internet)
let gettingAll=null;
const photoCount=()=>{const m=ctx.state.media||{},keys=Object.keys(m);return{all:keys.length,here:keys.filter(k=>!isCold(m[k])||onDisk.has(k)).length}};
const photoText=n=>n.here>=n.all?'사진 '+n.all.toLocaleString()+'장을 모두 이 기기에 받았어요. 인터넷 없이도 볼 수 있어요.':'사진 '+n.all.toLocaleString()+'장 중 '+n.here.toLocaleString()+'장을 이 기기에 받았어요. 나머지는 그 덱을 열 때 받아요.';
// 설정 › 사진 › 예전 저장소의 사진 (account.mjs moveAll, 2026-12-29): they move by themselves in the background; here one sees how far it is, stops it for now, or goes on at once.
// There only while the address of the photo store is set (r2-config.mjs) and photos are still in the old place.
const moveState=()=>!ctx.sandbox&&ctx.sync?.photosLeft?.()&&ctx.sync.moveState?.()||null,movePct=o=>o.total?Math.round(100*o.done/o.total):0,num=n=>n.toLocaleString();
const moveText=o=>o.on==='drive'?'공유 드라이브 사진 '+num(o.done)+' / '+num(o.total)+'장 '+(o.auto?'자동 ':'')+'정리 중…':(o.auto?'자동으로 옮기는 중… ':'옮기는 중… ')+'옮긴 사진 '+num(o.done)+' / '+num(o.total)+'장 · 예전 저장소에 남은 조각 '+num(o.pieces)+'개';
const moveKind=o=>o.on+'|'+o.stop;let movedKind='';
function movePart(){const o=moveState();if(!o)return '';movedKind=moveKind(o);if(o.on)return '<div class="move-photos"><p class="small" data-move-text>'+moveText(o)+'</p><div class="boot-bar" role="progressbar" aria-label="사진 옮기기" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+movePct(o)+'"><i style="width:'+movePct(o)+'%"></i></div><div class="row"><button type="button" data-action="photos-move-stop"'+(o.stop?' disabled':'')+'>'+(o.stop?'멈추는 중…':'잠시 멈추기')+'</button></div></div>';
 const l=ctx.sync.photosLeft(),n=l.keys.length;if(!n&&!o.shared)return o.finished?'<p class="muted small move-photos">사진을 모두 옮겼어요. 예전 저장 공간은 며칠 뒤 자동으로 비워져요.</p>':'';
 return '<div class="move-photos"><p class="muted small">'+[n?'내 사진 '+num(n)+'장(약 '+num(Math.max(1,Math.round(l.size/1048576)))+'MB)':'',o.shared?'공유 드라이브 사진 '+num(o.shared)+'장':''].filter(Boolean).join('과 ')+'이 아직 예전 저장소에 있어요. '+(o.paused||o.off?o.full?'새로 넣을 사진의 자리를 남겨 두려고 자동으로는 더 옮기지 않아요.':'잠시 멈췄어요. 다음에 접속하면 자동으로 이어져요.':o.rest?'오늘 옮길 만큼 옮겼어요. 내일 자동으로 이어져요.':'접속해 있는 동안 자동으로 옮겨져요.')+'</p><div class="row"><button type="button" data-action="photos-move">지금 이어서 옮기기</button></div></div>'}
// only what changed: a number and the bar, or this part of the panel when a button changes — never the whole screen under somebody's hands
ctx.onPhotoMove=()=>{if(ctx.route!=='settings')return;const o=moveState();if(!o)return;const box=main.querySelector('[data-move-box]'),t=box?.querySelector('[data-move-text]');if(!box)return;if(moveKind(o)!==movedKind||!o.on||!t){const had=box.contains(document.activeElement);box.innerHTML=movePart();if(had)box.querySelector('button')?.focus({preventScroll:true});return}t.textContent=moveText(o);box.querySelector('.boot-bar i').style.width=movePct(o)+'%';box.querySelector('.boot-bar').setAttribute('aria-valuenow',movePct(o))};
async function movePhotosNow(){const sync=ctx.sync;if(!sync?.moveAll||sync.moveState().on)return;let r=null,bad=null;try{r=await sync.moveAll()}catch(e){bad=e;console.warn('move photos',e)}if(ctx.sync!==sync)return;
 toast(bad?(/quota|resource.exhausted|\b429\b/i.test(bad.code+' '+bad.message)?'오늘 무료 사용량을 다 썼어요.':bad.limit?bad.message:'사진을 옮기다가 멈췄어요('+(bad.message||'오류')+').')+' 옮긴 사진은 그대로 있고, 나중에 이어져요.':!r.left?'사진을 모두 옮겼어요.':r.stopped?'사진 '+num(r.moved)+'장을 옮기고 멈췄어요. 다음에 접속하면 자동으로 이어져요.':'사진 '+num(r.moved)+'장을 옮겼어요. '+num(r.left)+'장은 옮길 수 없어 예전 저장소에 그대로 두었어요.')}
function photoPanel(){const n=photoCount();if(!n.all)return '';return '<div class="panel"><h2>사진</h2><p class="muted small" data-photo-count>'+photoText(n)+'</p>'+(n.here<n.all?'<div class="row" style="margin-top:12px"><button data-action="photos-all"'+(gettingAll?' disabled':'')+'>'+(gettingAll?'받는 중…':'모두 받기')+'</button></div>':'')+heldPart()+'<div data-move-box>'+movePart()+'</div></div>'}
// photos over a limit of the photo store: on this device alone until there is room (S-032)
function heldPart(){const n=!ctx.sandbox&&ctx.sync?.photosHeld?.()||0;return n?'<p class="small" data-photos-held>사진 '+n.toLocaleString()+'장은 한도(한 사람 200MB, 하루 새 사진 2,000장)를 넘어 <b>이 기기에만</b> 있어요. 공부 기록과 카드 글은 정상 저장돼요. 하루 한도는 다음 날 오전 9시에 풀리고, 그 뒤 저장할 때 자동으로 올라가요. 그 전에는 이 브라우저의 자료를 지우지 마세요.</p>':''}
async function allPhotos(){if(gettingAll)return;const m=ctx.state.media,keys=Object.keys(m).filter(k=>isCold(m[k]));let said=0;const say=()=>{const p=main.querySelector('[data-photo-count]');if(p)p.textContent=photoText(photoCount())};
 gettingAll=photos.download(keys,{onProgress:()=>{if(Date.now()-said>400){said=Date.now();say()}}});if(ctx.route==='settings')draw();let r;try{r=await gettingAll}finally{gettingAll=null}if(ctx.route==='settings')draw();toast(r.lost?'사진 '+r.lost.toLocaleString()+'장을 받지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.':'사진을 모두 받았어요.')}
function settings(){const s=ctx.state.settings,k=bindings(s);const touch=matchMedia('(hover:none)').matches,keysOpen=!!main.querySelector('details.key-panel')?.open; // no keyboard on a phone: the keys wait folded
 const keys='<p class="muted small">키를 누른 뒤 새 키를 누르면 바뀌어요. 같은 키는 두 번 쓸 수 없어요. 정답 입력칸에서는 Enter로 제출해요.</p><div class="shortcut-settings">'+SHORTCUTS.map(([action,label])=>'<div class="row between"><span>'+label+'</span><button class="key-bind" data-action="bind-shortcut" data-key-action="'+action+'" aria-label="'+label+' 단축키 '+esc(keyLabel(k[action]))+' 바꾸기"><kbd>'+esc(keyLabel(k[action]))+'</kbd></button></div>').join('')+'</div>',resetKeys='<button data-action="reset-shortcuts">기본값 복원</button>';
 return '<h1>설정</h1><div class="stack settings-page"><div class="panel"><h2>학습</h2>'+switchRow('객관식/주관식 정답 시 자동 이동','모든 덱에 똑같이 적용돼요.','data-pref="autoCorrectQuiz" data-pref-scope="global"',prefs(ctx.state,null).autoCorrectQuiz)+'</div><div class="panel boot-deck-panel"><h2>불러오는 동안 학습할 덱</h2><p class="muted small">접속해서 최신 기록을 받을 때, 클라우드에 저장하거나 이전 기록을 불러올 때처럼 기다리는 동안 이 덱을 먼저 풀 수 있어요. 푼 기록은 끝난 뒤 그대로 합쳐져요. (기기마다 따로 정해요)</p><div class="row boot-deck-row"><strong class="boot-deck-now ellipsis">'+esc(bootDeckName())+'</strong><button type="button" id="bootDeckPick" data-action="boot-deck-pick">덱 고르기</button></div>'+'</div>'+vaultUI.panel()+'<div class="panel points-panel"><div class="row between"><h2>학습 포인트</h2><b id="pointsNow" class="points-pill">'+points.balance()+' P</b></div><p class="muted small">카드를 학습하면 쌓여요 — 학습 모드는 카드마다 1점, 시험 모드는 맞은 카드 2점·틀린 카드 1점. 같은 계정이면 컴퓨터와 폰이 합쳐져요.</p>'+(games().length?switchRow('게임 모드','모은 포인트로 게임을 해요. 켜면 왼쪽 메뉴에 게임이 생기고, 컴퓨터에선 학습 화면 옆에도 떠요.','id="gameModeSwitch"',gameMode(),' game-mode-row'):'')+'</div>'+(touch?'<details class="panel key-panel"'+(keysOpen?' open':'')+'><summary><h2>학습 단축키</h2><span class="small muted">키보드를 쓸 때</span></summary>'+keys+'<div class="row">'+resetKeys+'</div></details>':'<div class="panel key-panel"><div class="row between"><h2>학습 단축키</h2>'+resetKeys+'</div>'+keys+'</div>')+'<div class="panel"><h2>백업 및 복원</h2><p class="muted small">사진과 휴지통까지 모두 담은 파일(JSON)로 저장해요.</p><div class="row" style="margin-top:12px"><button data-action="export">백업 내보내기</button><button data-action="restore-backup">백업 복원</button><input id="backupFile" type="file" accept=".json,application/json" hidden></div></div>'+photoPanel()+'<div class="panel"><h2>오류 신고</h2><p class="muted small">이상한 점이나 불편한 점을 적어 보내면 관리자가 모아서 봐요. 화면 사진도 넣을 수 있어요.</p><div class="row" style="margin-top:12px"><button type="button" data-action="report-open">오류 신고하기</button></div></div><div class="panel"><h2>앱 설치</h2><p>Safari: 공유 → 홈 화면에 추가. Chrome: 메뉴 → 앱 설치.</p><p class="muted small app-version">앱 버전 '+RELEASE+' · 새 버전이 안 보이면 앱을 완전히 닫았다가 다시 여세요.</p></div></div>'}
// 사용설명서 (2026-12-20 사용자 '가독성이 너무 안 좋다'): 위에 튜토리얼 버튼과 목차, 아래로 주제별 카드 — 한 줄 제목 + 짧은 설명
function guide(){const b=bindings(ctx.state.settings),kb=a=>esc(keyLabel(b[a])),touch=matchMedia('(hover:none)').matches,L=(t,d)=>'<li><b>'+t+'</b><span>'+d+'</span></li>',K=(k,d)=>'<span class="g-key"><kbd>'+k+'</kbd>'+d+'</span>';
 const list=K(kb('reveal'),'정답 보기 · 다시 풀기')+K(kb('known'),'암기 완료')+K(kb('missed'),'다시 보기')+K(kb('previous'),'이전')+K(kb('next'),'다음')+K(kb('resume'),'하던 카드로')+K(kb('explain'),'해설 접기')+K(kb('star'),'즐겨찾기')+K('1~9','선지 고르기')+'<small>설정에서 바꾸거나, 학습 화면의 키를 눌러 그 자리에서 바꿔요. ‹ ›나 '+kb('previous')+'·'+kb('next')+'를 꾹 누르면 빠르게 넘어가요.</small>',KEYS='<li class="g-keys">'+(touch?'<details><summary><b>단축키</b><span>키보드를 쓸 때</span></summary><div>'+list+'</div></details>':list)+'</li>';
 const S=[['make','카드 만들기',[
  L('AI로 만들기','<b>새 덱 → AI로 만들기</b>: ① 형식 복사 → ② ChatGPT·Claude에 강의안과 함께 붙여넣기 → ③ AI가 준 JSON 코드를 붙여넣으면 바로 새 덱. 코드가 여러 칸이거나 중간에 끊겨도 온전한 카드는 모두 들어가요. 정답이 빠진 카드가 있으면 그 카드가 열려요.'),
  L('파일로','PDF·JSON·ZIP·CSV는 같은 창 아래 칸에. JSON·ZIP·CSV는 <b>홈 화면에 끌어다 놓아도</b> 돼요. 덱 이름은 파일 이름. 이미 있는 덱의 <b>수정본</b>이면 새로 만들지 않고 그 덱을 고쳐요.'),
  L('AI로 고치기','덱의 <b>내보내기</b>나 덱 편집에 있어요(컴퓨터에선 덱 줄의 ✦ 아이콘으로도). 부탁을 적고 <b>복사</b>하면 카드 내용과 부탁이 같이 복사돼요. <b>바로 열기</b>로 ChatGPT·Claude·Gemini를 열어 붙여넣고, AI 답을 통째로 가져오면 <b>바뀌는 내용</b>을 먼저 보여 줘요. 고칠 카드와 새로 추가되는 카드를 따로 세고, 표는 표 모양으로 보여 주며, 체크한 카드만 바뀌어요. 학습 기록은 그대로. 50장이 넘는 덱은 50장씩 나눠 보내고, 끝낸 묶음엔 ✓가 붙어요. 몇 장만 고치려면 덱 편집에서 <b>선택</b>한 뒤 누르세요.'),
  L('AI로 지우기·옮기기 · 여러 덱 한꺼번에','부탁에 <b>지워 달라</b>고 쓰면 지울 카드도 골라 줘요. 지우는 카드는 따로 모아 먼저 보여 주고, 확인하면 휴지통으로 가요. 여러 덱을 한 번에 고치려면 홈에서 <b>선택</b>으로 덱이나 폴더를 고르고 ✦를 누르세요. 같이 보낸 덱 사이에서는 카드를 <b>옮겨 달라</b>고 해도 돼요 — 어느 덱에서 어느 덱으로 가는지 먼저 보여 주고, 학습 기록은 그대로예요. 바뀌는 내용은 덱별로 나뉘고, <b>실행 취소</b> 한 번이면 전부 돌아와요.'),
  L('사진 한 장으로 여러 카드','해부 그림처럼 이름표가 많은 사진은 한 번만 넣고, 카드마다 <b>묻는 칸</b>(빨간 ?)과 <b>가리는 칸</b>(흰 칸)만 다르게 해요. 답을 보면 칸이 걷혀요. 많으면 cards.json과 사진을 <b>ZIP</b>으로 묶어 홈에 놓으세요 — 카드 수와 가린 모습을 먼저 보여 주고, 출처별로 덱을 나눠 한 폴더에 넣을 수 있어요. 칸은 카드 수정의 <b>표시·자르기</b>에서 옮기거나 새로 그려요.'),
  L('JSON 파일로 고치기','고친 JSON을 <b>홈 화면에 끌어다 놓으면</b> 파일 속 카드 id로 원래 덱을 찾아, 바뀌는 내용을 먼저 보여 주고 고쳐요. 새 파일과 섞어서 한꺼번에 놓아도 돼요. 덱 편집에서 올려도 돼요. 이미 있는 카드는 새로 생기지 않고 <b>고쳐져요</b>(내보낸 파일의 id로, 없으면 똑같은 문제 글로 찾아요). 파일에 없는 카드는 안 지워져요.'),
  L('직접 쓰기','덱 편집의 <b>카드 직접 작성</b>·<b>다른 덱에서 가져오기</b>. 직접 작성에서 <b>Ctrl/⌘+Enter</b>는 다음 카드(같은 유형으로 이어서). 사진은 Ctrl/⌘+V로 붙여넣고, 사진에 표시하거나 자르려면 카드 수정(연필)의 <b>표시·자르기</b>.'),
  L('덱 편집','설명·저장 위치·색상·학습 설정은 덱 이름 옆(폰은 아래) <b>한 줄 요약</b>을 누르면 펼쳐져요. 위 검색창은 <b>이 덱에서 카드 찾기</b>가 되고, 저장할 것이 없으면 단추가 <b>저장됨</b>으로 바뀌어요.'),
  L('쓰다가 나갔다면','저장 안 한 새 덱은 <b>새 덱</b> 메뉴 맨 위에서 이어서 써요. 있던 덱은 이름 옆에 <b>저장 안 됨</b>이 보이고, 덱 편집을 열면 이어져요.'),
  L('넣을 수 있는 것','문제·해설의 <b>표</b>(엑셀에서 복사해 붙여넣기), 선지별 사진·해설, 음원·동영상(30MB까지), 카드 맨 위 <b>카드 제목</b>.')]],
 ['study','학습하기',[
  ...(touch?[]:[KEYS]),
  L('평가','정답을 보고 <b>암기 완료</b> 또는 <b>다시 보기</b> — 기록하고 바로 다음 카드. 다시 보기는 <b>오답 복습</b>에 모여요.'),
  L('객관식','선지를 누르면 바로 채점. 정답이 여러 개면 개수만큼 고른 순간 채점.'),
  L('주관식','정답이 문제 아래 크게. 사진 없는 카드는 카드를 눌러도 정답 ↔ 문제. <b>✎ 입력</b>을 켜면 답을 써서 채점(띄어쓰기는 무시하고, 정답이 ‘넙다리뼈 (femur)’면 둘 중 하나만 써도 정답).'),
  L('빈칸','빈칸을 하나씩 눌러 열거나 '+(touch?'아래 <b>정답 보기</b>':'<b>'+kb('reveal')+'</b>')+'로 한 번에.'),
  L('해설 칸','넓은 화면에선 오른쪽 칸에. 가운데 바를 끌어 크기 조절, 바의 화살표'+(touch?'':'나 <b>'+kb('explain')+'</b>')+'로 접기.'),
  L('학습 포인트','카드를 학습하면 포인트가 쌓여요 — <b>학습 모드</b>는 카드마다 1점, <b>시험 모드</b>는 맞은 카드 2점·틀린 카드 1점. 왼쪽 메뉴 아래에서 지금 포인트를 볼 수 있고, 게임 같은 곳에 써요. 게임 모드에선 카드 옆 게임창에서 바로. 같은 계정이면 컴퓨터와 폰에서 쌓은 포인트가 합쳐져요.'),
  L('게임 모드','설정에서 켜면 왼쪽 메뉴에 게임이 생겨요. 컴퓨터에선 <b>학습 화면 옆에 게임창</b>이 나란히 — 사이의 바를 끌어 크기 조절, 카드 위쪽 줄의 <b>게임</b> 버튼 하나로 접고 펴요(접으면 화면에서 완전히 사라져요). 게임은 하던 그대로 이어져요.'),
  L('학습 방식 고르기','덱 줄을 누르면 <b>▶ 이어서 학습 · ↺ 처음부터 학습 · 오답 복습</b>이 나와요. 하나를 누르면 그 칸만 남고 오른쪽으로 <b>원본 모드</b>(카드를 만든 그대로) · <b>객관식 모드</b>(선지 4·5·15개나 직접 입력. 주관식 카드는 같은 덱의 다른 정답으로 선지를 만들고, 이미 객관식인 카드도 그 개수에 맞춰요) · <b>주관식 모드</b>(객관식도 선지 없이 답을 떠올려요) · <b>실루엣 모드</b>(문제 사진을 그림자만 남기고 맞혀요, 흰 배경은 자동으로 지워요)가 나와요. 고르면 시작하고, 누른 칸을 다시 누르면 접혀요. 방식이 하나뿐인 덱은 바로 시작해요. 카드는 그대로예요. 학습 중에는 방식을 바꿀 수 없어요 — 위에 <b>주관식 모드</b> 같은 표시만 보이고, 바꾸려면 돌아가서 다시 골라요.'),
  L('三 학습 옵션','자동 이동·카드 랜덤 순서·선지 섞기·문제당 시간, 공유·수정·삭제. <b>랜덤</b>은 정답·사진·주제가 같은 카드끼리 멀리 떨어지게 섞어요.'),
  L('오답 통계','덱 메뉴(三)의 <b>오답 통계</b>에서 문제마다 몇 번 틀렸는지 봐요. <b>카드순 · 오답순</b>으로 바꿔 보고, 줄을 누르면 사진·정답·해설이 펼쳐져요. <b>내보내기</b>는 엑셀 파일(모든 카드) · PDF 문제지 · JSON(틀린 카드만). <b>틀린 카드 학습</b>은 보이는 순서대로 풀어요. 학습 기록을 초기화해도 틀린 횟수는 남고, <b>횟수 지우기</b>로만 0번이 돼요.'),
  L('학습 모드 · 시험 모드','덱 줄을 누르면 오른쪽 끝에 있는 <b>시험 모드</b>로 켜고 꺼요(박스형 보기에선 덱 메뉴(三)에 있고, 덱 편집의 <b>모드</b>와 같아요). <b>학습 모드</b>(개별 채점)는 문제마다 바로 정답과 해설을, <b>시험 모드</b>(일괄 채점)는 끝까지 풀고 마지막 문제의 <b>채점하기</b>로 한꺼번에 채점해 정오표를 보여 줘요. 정오표에서 <b>오답</b>·<b>미응답</b> 칸을 누르면 그 문제만 남고, 맞게 쓴 답이 오답이면 <b>맞은 걸로</b>를 누르세요.'),
  L('문제당 시간 제한','덱 줄을 누르면 오른쪽 끝에 있는 <b>시간 제한</b>에서 정해요 — 10초 · 20초 · 30초 · 1분이나 직접 입력(3~600초). 덱마다 기억하고, 학습 중에는 <b>三</b>이나 위쪽의 남은 시간을 눌러 바꿔요(덱 편집의 <b>학습 설정</b>에도 있어요). 시간이 다 되면 <b>학습 모드</b>는 정답을 보여 주고(기록은 직접 고를 때만 남아요), <b>시험 모드</b>는 쓴 답을 둔 채 다음 문제로 넘어가요. 시간이 끝난 시험 문제는 돌아가도 답을 바꿀 수 없어요. 다른 탭을 보거나 창 · 카드 목록 · 三을 열어 두면 멈춰요. 폴더 전체 · 즐겨찾기 학습은 덱과 따로, 학습 화면의 三에서 정해요.'),
  L('▶ 이어서 학습','아직 평가 안 한 카드부터, 카드 번호 그대로. 위치 버튼(3 / 20)을 누르면 카드 목록. 앞 카드를 볼 때 ‹ ›는 한 장씩 넘어가고, 위쪽 <b>하던 카드</b>'+(touch?'':'('+kb('resume')+')')+'를 누르면 풀던 카드로 돌아와요.'),
  L('오늘 복습','홈의 <b>최근 학습</b> 아래 한 줄 — 모든 덱에서 잊을 때가 된 카드만 모아요. 마지막이 다시 보기면 <b>1일</b> 뒤, 암기 완료 1번은 <b>3일</b>, 2번 연속 <b>7일</b>, 3번 연속부터 <b>21일</b> 뒤예요. 같은 날 여러 번 맞혀도 한 번으로 세요. 한 번에 100장까지이고 끝 화면에서 이어서 더 풀 수 있어요. 열지 않은 잠금 덱은 빠지고, 복습할 카드가 없으면 줄이 숨어요.'),
  L('타이머','왼쪽 메뉴의 <b>타이머</b>에서 <b>덱 담기</b>로 오늘 볼 덱을 올려요(폴더는 접힌 채로 나와요. 이름 앞의 ⌄나 <b>모두 펴기</b>로 열고, 폴더 체크칸을 누르면 안의 덱을 한꺼번에 골라요). 홈에서는 덱 메뉴(三)의 <b>타이머</b>로 바로 담고 빼요. 담은 덱의 줄은 홈의 덱 줄과 같아요 — 줄을 누르면 <b>이어서 학습 · 처음부터 학습 · 오답 복습</b>과 시험 모드·랜덤·초기화가 나오고, 三에는 편집·내보내기·<b>타이머에서 빼기</b>가 있어요. 줄을 끌어서 순서를 바꾸고(폰은 길게 눌렀다가), 위의 <b>이름순 · 최신순</b>으로 한 번에 정렬해요. <b>덱 담기</b> 창에서는 체크칸을 누른 채(마우스는 줄을 눌러도 돼요) 위아래로 끌면 지나간 덱이 쭉 골라져요. 담은 덱을 학습하는 동안 그 덱의 시간이 저절로 올라가고, 다른 화면으로 나가거나 5분 동안 아무것도 누르지 않으면 멈춰요. 위의 <b>시작</b>을 누르면 첫 덱이 바로 열리고 시간이 흐르기 시작해요(그다음부터는 <b>이어서 하기</b>). 그 아래 바는 담은 덱 전체의 진도예요 — 채워진 만큼이 <b>학습 완료한 카드</b>, 세로 눈금이 <b>지금 맞춰야 할 진도</b>라서 몇 장 밀렸는지 앞섰는지 바로 보여요(학습하는 동안에도 카드 위에 같은 바가 그대로 보여요). 바 밑의 표는 위아래가 같은 항목이에요 — <b>지금까지</b>는 끝낸 덱 · 학습한 카드 수와 총 학습 시간, 실제로 걸린 덱당 · 카드당 평균 시간이고, <b>앞으로</b>는 남은 덱 · 카드 수와 남은 학습 시간, 목표에 맞추려면 덱당 · 카드당 평균 몇 분 안에 봐야 하는지예요. <b>쉬는 시간</b>은 위가 오늘 쉰 시간, 아래가 이 속도로 목표 시각에 맞추면서 앞으로 더 쉴 수 있는 시간이에요(목표 시각을 넣었을 때). 큰 시간 옆에는 <b>이 속도로 끝나는 시각</b>이 있어요. 목표 시간을 넣었으면 학습 화면의 덱 이름 옆에 <b>이 덱에 남은 시간</b>과 <b>전체 남은 시간</b>이 1초씩 줄어들어요(다 쓰면 빨간 +시간, 목표가 없으면 이 덱을 본 시간). <b>일시정지</b>(학습 화면에서는 시간 앞의 ⏸)를 누르면 다시 누를 때까지 재지 않아요(새로고침해도 멈춘 채로 있어요). <b>목표 시간</b>은 학습한 시간만큼만 줄어요. <b>목표 시각</b>으로 바꾸면 ‘오후 6:00까지’처럼 시각을 정해요 — 학습하지 않는 동안에도, 일시정지하거나 창을 닫아도 남은 시간이 계속 줄고, 남은 덱마다 몇 분씩 볼 수 있는지 다시 나눠 줘요(이미 지난 시각을 넣으면 내일이에요). 끝까지 푼 덱엔 ✓가 붙고(눌러서 바꿀 수 있어요), 타이머에서 시작한 학습은 끝 화면에서 <b>다음 덱</b>으로 바로 넘어가요. <b>기록</b>에는 덱마다 걸린 시간이 덱별 · 날짜별로 남고(초기화하거나 덱을 빼도 남아요), 덱에서 나가 있던 시간은 타이머 첫 화면의 <b>쉬는 시간</b>에 바로 올라가고 기록에도 날마다 남아요 — 목표를 어떻게 정했든, 창을 닫아 두어도 계산돼요. 일시정지한 시간도 쉰 시간이고, 4시간 넘게 나가 있으면 자는 시간으로 보고 빼요. 로그인하면 담은 덱 · 목표 · 잰 시간 · 기록이 컴퓨터와 폰에서 이어져요.'),
  L('휴대폰','한 화면에 맞춰지고, 카드를 옆으로 밀어 넘겨요. 화면보다 넓은 표는 표를 밀면 옆으로 움직여요. 긴 해설은 접혀 있어요. 학습하는 동안엔 화면이 저절로 꺼지지 않아요(5분 동안 손대지 않으면 꺼져요). 학습하다가 새로고침되거나 튕겨도 다시 열리면 <b>보던 카드</b>로 돌아와요.'),
  L('뒤로 가기','브라우저나 휴대폰의 <b>뒤로 가기</b>를 누르면 사이트 안에서 한 단계씩 돌아가요: 열린 창 → 학습 → 폴더 → 홈. 홈에서 누르면 사이트를 나가요.'),...(touch?[KEYS]:[])]],
 ['organize','정리하기',[
  L('덱 줄 누르기','아래로 <b>▶ 이어서 학습 · ↺ 처음부터 학습 · 오답 복습</b>, 오른쪽 끝에 <b>시험 모드 · 랜덤 · 초기화</b>. 시작 버튼을 누르면 그 옆으로 방식(원본 · 객관식 · 주관식 · 실루엣)이 나와요. 다 푼 덱은 장수 옆에 ✓가 붙고 <b>이어서 학습</b>이 꺼져요. 다시 풀다가 나왔으면 <b>▶ 이어서 학습 5/8</b>로 그 자리부터. '+(winWide<=850?'이름은 <b>三 → 편집</b>에서 고쳐요.':'열린 줄에서 제목·설명을 누르면 그 자리에서 수정.')),
  L('숨은 버튼','줄 끝 <b>三</b> 덱 메뉴(또는 줄을 왼쪽으로 밀기): 편집·복사·복제·AI로 고치기·타이머·색상·오답 통계·내보내기·잠그기·삭제. '+(winWide<=850?'즐겨찾기도 여기 있고, 즐겨찾기한 줄에는 ★이 보여요.':'<b>☆</b> 즐겨찾기는 줄에 바로 있어요.')+' 폴더 줄의 <b>三</b> 폴더 메뉴엔 이름·색상·복사·복제·내보내기·초기화·삭제.'),
  L('꾹 누르기','색이 차오르면 선택 모드 — 여러 개를 골라 이동·묶기·합치기·내보내기·삭제. <b>이동</b>은 옮길 폴더나 덱을 고르는 창이 떠요. 검색·즐겨찾기·휴지통에서는 위의 <b>선택</b>으로 골라요. 체크칸을 누른 채 위아래로 끌면 지나간 줄이 쭉 골라지고, 화면 끝에 닿으면 저절로 스크롤돼요(되돌아오면 풀려요). 선택하지 않을 때 그냥 끌면 순서 바꾸기.'),
  L('잠금 덱','남에게 보이면 안 되는 덱만 골라 비밀번호로 암호화해요. 덱 메뉴(三)의 <b>잠그기</b>, 여러 덱은 <b>선택</b>해서 자물쇠, ZIP은 넣을 때 <b>잠금 덱으로 넣기</b>. 서버에는 암호문만 있어서 비밀번호 없이는 아무도 문제·정답·사진을 볼 수 없어요. 기기마다 비밀번호를 한 번 넣으면 계속 열려 있고, 설정이나 덱 메뉴의 <b>지금 잠그기</b>를 누르면 다시 물어봐요. 덱 이름과 학습 기록은 암호화하지 않아요. <b>비밀번호를 잊으면 되살릴 수 없어요.</b>'),
  L('폴더',(winWide<=850?'줄 아무 데나 누르면 열려요. <b>▶</b>는 폴더째 학습(하위 폴더까지), <b>오답 복습</b>은 <b>三</b> 안에 있어요.':'폴더째 <b>▶ 학습</b>·<b>오답 복습</b>(하위 폴더까지).')+' 덱이나 폴더를 끌어 폴더나 위 경로에 놓으면 옮겨져요(<b>실행 취소</b>로 되돌려요).'),
  L('검색','문제·정답·선지·해설·카드 제목까지. 띄어 쓴 낱말은 순서가 달라도 모두 든 것을 찾아요. 결과의 카드를 누르면 학습 화면의 그 카드로, <b>←</b>(돌아가기)를 누르면 보던 검색 결과로. 위의 <b>▶ 학습</b>은 결과의 카드만(선택했으면 고른 것만) 풀어요. 빈 검색칸에서 <b>'+(touch?'키보드의 검색':'Enter')+'</b>를 누르면 필터만으로 모아 볼 수 있어요 — 모든 덱의 오답처럼.'),
  L('홈','맨 위 <b>최근 학습</b>은 마지막에 풀던 덱이나 폴더가 아래 목록과 같은 줄로 나와요 — 눌러서 학습 버튼을 펼치고, 三에 덱 메뉴가 있어요. 다른 화면에 다녀와도 보던 폴더·스크롤 그대로. 홈을 한 번 더 누르면 맨 위로. <b>이름순·최신순</b>으로 정렬한 뒤엔 <b>실행 취소</b>로 원래 순서로.'),
  L('휴지통','삭제를 누르고 <b>휴지통으로</b>를 고르면 여기 모여요. 줄을 눌러 열면 안의 덱과 카드가 나와요 — 체크칸으로 골라 <b>고른 것 복구</b>, 하나만이면 그 줄의 <b>복구</b>. 덱째 지운 카드를 몇 장만 고르면 그 덱이 고른 카드만 담고 돌아와요. 지운 카드·덱은 몇 번째였는지 보이고, 복구하면 원래 자리로. 여러 개는 위의 <b>선택</b>으로 골라 한꺼번에 복구하거나 영구 삭제해요.')]],
 ['share','내보내기 · 공유',[
  L('PDF 문제지','덱 메뉴 → 내보내기. 문제 옆에 정답·해설(인쇄 창에서 ‘PDF로 저장’). <b>정답 맨 뒤에</b>를 고르면 문제만 먼저 나오고 정답·해설은 끝에 모여요.'),
  L('JSON · ZIP','사진까지 담겨 다시 가져올 수 있어요. 가림 칸이 있는 덱은 ZIP으로 나가요(칸은 만든 그대로 담기고, 학습할 때는 글자만 지우고, 이름을 가리키는 선 끝에 같은 크기의 작은 칸을 붙여 길이가 드러나지 않아요. 사진에 이미 그려진 번호 상자도 똑같이 작게 바꿔요). 고쳐서 같은 덱에 올리면 그 카드들이 고쳐져요. 오답만 새 덱·JSON으로도. 문제마다 틀린 횟수는 덱 메뉴의 <b>오답 통계</b>에서 엑셀 파일로.'),
  L('카드 한 장','학습 중 공유 버튼 → 사진으로 복사·저장, 문제·정답·해설 복사.'),
  L('공유 드라이브','왼쪽 메뉴. 공유된 덱은 그대로 학습하거나 <b>복사</b>해서 내 것으로.'+(ctx.sharedDrive?.isAdmin?' 관리자는 여기서 <b>내 드라이브처럼 바로 고쳐요</b> — 이름·설명 누르기, 새 폴더·새 덱, 끌어서 순서·폴더 옮기기, <b>선택</b>으로 여러 개. 고치면 모두에게 바로 올라가고, 어느 덱의 카드·사진이 얼마나 올라갔는지 창으로 보여요. 내 드라이브에서 올린 덱은 <b>어느 쪽을 고쳐도 다른 쪽에도 반영할지</b> 물어봐요.':''))]],
 ['sync','저장 · 동기화',[
  L('오류 신고','왼쪽 메뉴 맨 아래나 설정의 <b>오류 신고</b>. 무엇이 이상했는지 적고 화면 사진을 넣어 보내면 관리자만 봐요. 기기 이름·앱 버전·오류 기록이 함께 가고, 카드 내용과 이메일은 보내지 않아요. 인터넷이 없으면 적어 뒀다가 연결되면 보내요.'),
  L('자동 저장','로그인하면 기기끼리 자동으로 맞춰져요. 인터넷이 끊긴 채 푼 기록도 연결되면 합쳐요.'),
  L('두 기기에서 열었을 때','저장은 한 번에 <b>한 기기</b>에서만 돼요. 두 기기가 같이 열려 있으면 양쪽 화면에서 어디서 할지 물어보고, <b>먼저 누른 쪽</b>을 따라요. 고르지 않은 기기는 위에 <b>오프라인</b>이라고 뜨고, 그동안 푼 건 저장되지 않아요. 온라인이던 기기를 닫거나 다른 앱으로 가면 저절로 온라인이 되고, 그 기기에서 하던 곳부터 이어져요. 바로 바꾸려면 <b>여기에 저장하기</b>를 누르세요.'),
  L('불러오는 동안 학습','접속할 때 최신 기록을 받는 동안, 그리고 <b>클라우드에 저장 · 이전 기록 불러오기 · 자동 동기화</b>로 화면이 잠긴 동안에도 덱을 풀 수 있어요. <b>설정</b>의 <b>덱 고르기</b>로 덱을 정해 두면 접속하자마자 그 덱이 먼저 떠요. 끝나면 푼 기록이 그대로 합쳐져요. 다 받기 전에는 화면이 열리지 않아요. 푸는 도중 연결이 끊기면 학습은 그대로 두고 잠시 뒤 받던 데부터 다시 받아요. <b>이 기기 기록으로</b>는 인터넷이 없을 때만 나와요. 도중에 페이지가 새로 열려도 <b>풀던 카드</b>와 <b>받던 데</b>부터 이어져요.'),
  L('클라우드에 저장','지금 바로 저장. <b>이전 기록 불러오기</b>로 예전 저장본으로 되돌려요(최근 10개 + 지난 3일 하루 1개).'),
  L('사진','다른 기기에서 넣은 사진은 <b>그 덱을 열 때</b> 받아요. 글자가 먼저 나와서 바로 학습할 수 있고, 사진은 이어서 떠요. 한 번 연 덱의 사진은 이 기기에 남아 인터넷 없이도 보여요. 아직 안 연 덱을 인터넷 없이 볼 거라면 설정의 사진 › <b>모두 받기</b>를 먼저 누르세요.'+(ctx.sync?.photosLeft?.()?.keys.length?' 예전에 넣은 사진은 접속해 있는 동안 <b>뒤에서 자동으로</b> 새 저장소로 옮겨져요. 설정의 사진에서 얼마나 옮겼는지 보고, <b>잠시 멈추기</b>나 <b>지금 이어서 옮기기</b>를 누를 수 있어요.':'')+(ctx.sync?.photosLeft?.()?' 서버에는 한 사람이 사진 200MB까지, 하루에 새 사진 2,000장까지 올릴 수 있어요. 넘은 사진은 그 기기에만 남고, 자리가 나면 자동으로 올라가요. 공부 기록은 그대로 저장돼요.':'')),
  L('백업','설정의 <b>백업 내보내기</b>로 모든 자료를 파일 하나로 받아 둬요. <b>백업 복원</b>은 지금 자료와 백업 파일을 비교해 보여 준 뒤에 바꿔요.'),
  L('용량','계정 하나에 700MB. 새 사진은 긴 변 2000px로 줄여 저장.')]]];
 return ask('Flash 사용설명서','<div class="guide g2"><div class="flash-intro"><div>'+flashWord()+'<span>눈 깜빡할 새 외웠다</span></div></div><p class="flash-what">카드를 넘기며 외우는 앱이에요. <b>떠올리고 → 확인하고 → 모르는 것만 다시.</b> 강의안만 있으면 카드는 AI가 만들어 줘요.</p><div class="g-hero"><div><b>직접 해 보는 게 제일 빨라요</b><span>포켓몬 퀴즈로 5분 — 내 자료와 기록은 그대로예요.</span></div><button type="button" class="primary" data-g-tour>▶ 튜토리얼</button></div><nav class="g-toc">'+S.map(([id,t])=>'<button type="button" data-g-go="'+id+'">'+t+'</button>').join('')+'</nav>'+S.map(([id,t,items])=>'<section class="g-sec" id="g-'+id+'"><h3>'+t+'</h3><ul class="g-list">'+items.join('')+'</ul></section>').join('')+'</div>',{ok:'닫기',info:true,onOpen:()=>{const b=$('#modalBody'),g=b.querySelector('.g2'),toc=b.querySelector('.g-toc'),head=dialog.querySelector('.modal-heading'),behavior=matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
  // the contents row stays right under the window's title row, and a chapter stops right under both
  const fit=()=>{const h=head.offsetHeight;g.style.setProperty('--g-top',h-parseFloat(getComputedStyle(dialog).paddingTop)+'px');g.style.setProperty('--g-stop',h+toc.offsetHeight+8+'px')};fit();
  b.querySelectorAll('[data-g-go]').forEach(x=>x.onclick=()=>{fit();toc.scrollTo({left:x.offsetLeft-toc.offsetLeft-24,behavior});b.querySelector('#g-'+x.dataset.gGo)?.scrollIntoView({block:'start',behavior})});const t=b.querySelector('[data-g-tour]');if(t)t.onclick=()=>{$('#modal').close();setTimeout(()=>ctx.startTour?.(),60)}}})}
// 내보내기: PDF (문제 | 정답 문제지, browser print → PDF로 저장) or JSON (user 2026-12-12)
// A deck's wrong answers (rating 'missed', whole deck, deck order) → a new deck (copy, via a workshop draft) or JSON on the clipboard (user 2026-12-17).
const deckMissedIds=(st,deckId)=>st.cards.filter(c=>c.deckId===deckId&&st.ratings[c.id]==='missed').map(c=>c.id);
// 오답 통계 (misses.mjs): the window, and what was chosen in it
async function deckMisses(deckId){const st=ctx.state,dk=st.decks.find(x=>x.id===deckId);if(!dk)return;const own=M.cardsOf(st,deckId);if(!own.length){toast('이 덱에는 카드가 없어요.');return}await settleSaves();
 const got=await missWindow({ask,dialog,state:ctx.state,deck:dk,zip:covered(ctx.state,own.map(c=>c.id))});if(!got)return;const miss=got.rows.filter(r=>r.n),cards=miss.map(r=>r.c),name=dk.name+' 오답';
 if(got.act==='csv'){downloadCSV(missCSV(got.rows),dk.name+' 오답 통계');toast('오답 통계를 엑셀 파일로 내보냈어요.')}
 else if(got.act==='pdf')await printDecks(await withPhotos(ctx.state,cards),[{name,description:dk.description,cards:miss.map(({c,n})=>({...c,note:[n+'번 틀림',String(c.note||'').trim()].filter(Boolean).join(' · ')}))}]);
 else if(got.act==='file'){const ids=cards.map(c=>c.id);if(covered(ctx.state,ids))await exportPack(ctx.state,[{name,ids}],name);else{downloadJSON(M.exportFile([{name,cards:M.exportCards(await withPhotos(ctx.state,cards),ids)}]),name);toast('틀린 카드 '+ids.length+'장을 JSON으로 내보냈어요.')}}
 else if(got.act==='study')await openStudy(()=>startStudy(ctx,cards,'missed',deckId,{preserveOrder:true}));
 else if(got.act==='clear'&&await confirm('틀린 횟수를 지울까요?','‘'+dk.name+'’의 틀린 횟수를 모두 0번으로 만들어요. 카드와 지금의 학습 기록은 그대로예요.','횟수 지우기')){const gone=await mutate(s=>M.clearMisses(s,deckId));toast('틀린 횟수를 지웠어요.',()=>mutate(s=>{const ids=new Set(s.cards.map(c=>c.id));s.events.push(...gone.filter(e=>ids.has(e.id)))}))}}
async function missedToDeck(deckId){if(ctx.work||ctx.locked)return;const st=ctx.state,dk=st.decks.find(x=>x.id===deckId),ids=dk?deckMissedIds(st,deckId):[];if(!ids.length){toast('오답이 없어요.');return}
 const parent=dk.shared?null:dk.folderId,draft=makeWorkshop(st,parent);stageTransfer(draft.workspace,st,ids,'copy');
 draft.name=M.uniqueName(st,'deck',dk.name+' 오답',parent,draft.deckId);draft.workspace.decks[0].name=draft.name;
 await openWorkshop(null,draft);toast('오답 '+ids.length+'장을 새 덱에 담았어요. ‘덱 만들기’를 눌러야 저장돼요.')}
async function missedToJSON(deckId){const st=ctx.state,dk=st.decks.find(x=>x.id===deckId),ids=dk?deckMissedIds(st,deckId):[];if(!ids.length){toast('오답이 없어요.');return}
 const text=JSON.stringify(M.exportFile([{name:dk.name+' 오답',cards:M.exportCards(await withPhotos(st,st.cards.filter(c=>ids.includes(c.id))),ids)}]),null,2);
 toast(await copyText(text)?'오답 '+ids.length+'장을 JSON으로 복사했어요.':'복사하지 못했어요.')}
// The cards behind picked folders, decks and single cards: deck id → {name, ids}
const pickedCards=(st,picks)=>{const groups=new Map(),add=(deckId,ids)=>{const dk=st.decks.find(x=>x.id===deckId);if(!dk)return;const g=groups.get(deckId)||{name:dk.name,ids:new Set()};ids.forEach(i=>g.ids.add(i));groups.set(deckId,g)},deckCards=id=>st.cards.filter(c=>c.deckId===id).map(c=>c.id);
 for(const x of picks){if(x.kind==='folder'){const fs=M.descendants(st,x.id);for(const dk of st.decks)if(fs.has(dk.folderId))add(dk.id,deckCards(dk.id))}else if(x.kind==='deck')add(x.id,deckCards(x.id));else if(x.kind==='card'){const c=st.cards.find(y=>y.id===x.id);if(c)add(c.deckId,[c.id])}}
 return groups};
const canFix=id=>!M.isSharedDeck(ctx.state,id)||!!ctx.sharedDrive?.isAdmin;
const PDF_SUB=['족보처럼 문제 옆에 정답·해설 · 인쇄 창에서 ‘PDF로 저장’','문제만 먼저, 정답·해설은 끝에 · 인쇄 창에서 ‘PDF로 저장’'];
let pdfBack=false; // the PDF window's 정답 옆에 | 정답 맨 뒤에 — back to 정답 옆에 every time the window opens
async function exportChooser(n,{text=false,missed=0,fix=false,zip=false}={}){let pick=null;pdfBack=false;const opt=(k,ic,t,sub)=>'<button type="button" class="share-option" data-export="'+k+'">'+icon(ic)+'<span><strong>'+t+'</strong><small>'+sub+'</small></span></button>';
 await ask((text?'공유':'내보내기')+' · 카드 '+n+'장','<div class="share-options">'+(fix?opt('fix','sparkle','AI로 고치기','카드와 부탁을 한 번에 복사 → AI 답을 붙여넣으면 카드가 고쳐져요'):'')+'<div class="share-pdf">'+opt('pdf','draft','PDF 문제지',PDF_SUB[0])+'<div class="fav-sort" role="group" aria-label="정답 자리"><button type="button" data-pdf-back="" aria-pressed="true">정답 옆에</button><button type="button" data-pdf-back="1" aria-pressed="false">정답 맨 뒤에</button></div></div>'+(zip?opt('json','download','ZIP 파일','다시 가져오기용 · 카드와 사진 (여러 카드가 쓰는 사진은 한 번만)'):opt('json','download','JSON 파일','다시 가져오기·AI용 (사진 포함)'))+(text?opt('text','copy','텍스트로 복사','문제·정답·해설을 글자로 — 메모·AI에 붙여넣기'):'')+'</div>'+(missed?'<p class="share-section-label">오답 '+missed+'장만</p><div class="share-options">'+opt('missed-deck','deckPlus','오답으로 새 덱','이 덱의 오답 카드를 복사한 새 덱 — 저장 전에 고칠 수 있어요')+opt('missed-json','json','오답 JSON 복사','다시 가져오기·AI용 (사진 포함)')+'</div>':''),{chooser:true,onOpen:()=>{$('#modalBody').querySelectorAll('[data-export]').forEach(b=>b.onclick=()=>{pick=b.dataset.export;dialog.close('ok')});$('#modalBody').querySelectorAll('[data-pdf-back]').forEach((b,i,all)=>b.onclick=()=>{pdfBack=!!i;all.forEach(x=>x.setAttribute('aria-pressed',x===b));$('#modalBody [data-export="pdf"] small').textContent=PDF_SUB[i]})}});return pick}
async function chooseLinkedDecks(plan,currentDeckId,currentName,{mode='edit'}={}){const del=mode==='delete';
 const affected=new Map();for(const entry of plan)for(const t of entry.targets){if(!affected.has(t.deckId))affected.set(t.deckId,new Set());affected.get(t.deckId).add(t.id)}
 if(!affected.size)return [];
 // 공유 드라이브 copies (admin only) are labelled as such — a deck name alone looked like a deck that no longer exists (user 2026-12-12);
 // deleting from the shared drive removes it for everyone, so those start unticked when deleting.
 const row=d=>{const sh=!!d.shared;return '<label class="linked-deck-option'+(sh?' shared-option':'')+'"><input type="checkbox" data-linked-deck="'+esc(d.id)+'"'+(sh&&del?'':' checked')+'><span><strong>'+esc(d.name)+(sh?' <span class="tag shared-tag">공유 드라이브</span>':'')+'</strong><span class="small muted">'+esc((sh?['공유 드라이브']:['내 드라이브']).concat(M.folderPath(ctx.state,d.folderId).map(f=>f.name)).join(' › '))+' · '+affected.get(d.id).size+'장'+(sh?(del?' · 체크하면 모든 사용자에게서 지워져요':' · 모든 사용자에게 반영돼요'):'')+'</span></span></label>'};
 const decks=ctx.state.decks.filter(d=>affected.has(d.id)),rows=decks.filter(d=>!d.shared).map(row).join('')+decks.filter(d=>d.shared).map(row).join('');
 return ask(del?'함께 삭제할 덱':'수정사항을 반영할 덱','<p>'+(del?'지우는 카드와 연결된 카드(복사해 온 카드 또는 원본)가 다른 덱에 있어요. 같이 지울 덱을 선택하세요.':'가져온 카드와 원본 카드가 연결되어 있어요. 수정사항을 함께 반영할 덱을 선택하세요.')+'</p><div class="linked-decks"><label class="linked-deck-option"><input type="checkbox" checked disabled><span><strong>'+esc(currentName||ctx.state.decks.find(d=>d.id===currentDeckId)?.name||'현재 덱')+'</strong><span class="small muted">'+(del?'현재 덱 · 항상 삭제':'현재 수정 중인 덱 · 항상 저장')+'</span></span></label>'+rows+'</div><p class="small muted">'+(del?'선택한 덱의 연결된 카드도 휴지통으로 옮겨요. 휴지통에서 다시 복구할 수 있어요.':'선택한 덱의 카드 내용만 바뀌어요. 학습 기록과 즐겨찾기는 그대로예요.'+(ctx.sharedDrive?.isAdmin&&decks.some(d=>isPair(ctx.state,currentDeckId,d.id))?' 공유 드라이브에 올린 덱과 그 원본은 새 카드·순서·이름·설명까지 똑같이 맞춰요.':''))+'</p>',{ok:del?'선택한 덱에서도 삭제':'선택한 덱에 저장',readValues:()=>[...document.querySelectorAll('#modalBody [data-linked-deck]:checked')].map(x=>x.dataset.linkedDeck)})
}
Object.assign(ctx,{noteFault:reports.noteFault,mutate,calm,draw,go:r=>r==='home'?goBack():route(r),toast,fail,ask,confirm,chooseLinkedDecks,openDeck,openFolder,persistDrafts,read:key=>{const e=earlyRead;earlyRead=null;return e?.key===key?e.job.catch(()=>read(key)):read(key)},store,cloneState});bindTableTools(document);bindDragSelect(document);bindTooltips(document);Object.defineProperty(ctx,'accountKey',{get:()=>accountKey});timer.startClock(()=>timer.studying(ctx));ctx.timerHas=timer.has;ctx.timerReorder=ids=>{const moved=timer.reorder(ids);draw();if(moved)syncTimer()}; // 타이머: a listed deck's time runs while its card is on the study screen
// 이름순 / 최신순 overwrite the order made by dragging, so the toast can put it back. The old order stays in memory only.
const orderGroups=(s,parent)=>[['folder',s.folders,'parentId'],['deck',s.decks,'folderId']].flatMap(([kind,a,f])=>[false,true].map(sh=>[kind,a.filter(x=>x[f]===parent&&!!x.shared===sh).map(x=>x.id)]));
const libraryOrder=(s,parent)=>orderGroups(s,parent).map(([,ids])=>ids);
function restoreOrder(s,parent,was){orderGroups(s,parent).forEach(([kind,ids],i)=>{const at=new Map(was[i].map((id,n)=>[id,n]));if(ids.length)M.reorder(s,kind,ids.map((id,n)=>[at.get(id)??was[i].length+n,id]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]),parent)})}
async function reorderLibrary(parent,fn){cancelSortAnimation();const old=new Map([...main.querySelectorAll(TILES)].map(el=>[el.dataset.itemKind+':'+el.dataset.itemId,el.getBoundingClientRect()]));await mutate(fn,{shown:()=>{if(ctx.route==='home'&&ctx.folderId===parent)animateLibrarySort(old)}})}
// ☆ on a deck stars every card in it: say so, and let it be undone (cards that already had ★ keep it)
// ☆ on the card being studied turns at once even while the last answer is still being written (the change waits its turn behind that save)
ctx.flipStar=id=>{if(!mutating)return;const b=main.querySelector('.active-study [data-action="star"][data-id="'+CSS.escape(id)+'"]');if(!b)return;const on=!b.classList.contains('star-on'),t=document.createElement('template');t.innerHTML=star('card',{id,star:on});const n=t.content.firstElementChild;for(const a of n.attributes)b.setAttribute(a.name,a.value);b.innerHTML=n.innerHTML};
async function starItem(k,id){if(k!=='deck'){if(k==='card'&&ctx.route==='study')ctx.flipStar(id);try{await mutate(s=>M.setFavorite(s,k,id))}catch(e){if(ctx.route==='study')draw();throw e}return}
 const on=!M.deckStarred(ctx.state,id),ids=new Set(ctx.state.cards.filter(c=>c.deckId===id&&!!c.star!==on).map(c=>c.id));await mutate(s=>M.setFavorite(s,k,id));
 toast('카드 '+ids.size+'장을 즐겨찾기에'+(on?' 넣었어요.':'서 뺐어요.'),()=>mutate(s=>{for(const c of s.cards)if(ids.has(c.id))c.star=!on}))}
// a full device cannot save the new session, but the cards can still be studied
// A folder / 즐겨찾기 exam waiting behind 설정·휴지통·즐겨찾기·임시 저장 would be replaced without a word: ask about its answers first (2026-12-23). false = the user stays.
// the decks an action works on: the row's own, or all that are picked (a folder stands for every deck in it, a card for its deck)
const NEEDS_KEY=/^(open-deck|edit-item|edit-card|add-cards|add-card|deck-export|deck-misses|deck-ai-fix|ai-fix-selected|share-selected|home-combine-deck|favorite-deck|bulk-editor|draft-open)$/;
function touchedDecks(d){const s=ctx.state,of=(k,id)=>k==='folder'?M.folderDecks(s,id).map(x=>x.id):k==='card'?[s.cards.find(c=>c.id===id)?.deckId]:[id];return[...new Set(d.id?of(d.kind||'deck',d.id):selected().flatMap(x=>of(x.kind,x.id)))].filter(Boolean)}
async function openStudy(run){await landed();const was=ctx.session;if(was&&ctx.route!=='study'&&ctx.suspendedStudy===was){if(!await leaveExam(ctx))return false;ctx.suspendedStudy=null}try{await run()}catch(e){if(!noSpace(e)||!ctx.session||ctx.session===was)throw e;route('study');fail(e)}}
async function onAction(d,b,e){
 const k=d.kind,id=d.id;
 if(d.action==='grip')return;if(d.action==='study-exit'&&ctx.session?.complete&&!searchBack?.study)searchBack=null; /* its button says 홈으로 */
 const w=active();if(ctx.route==='editor'&&await editorAction(w,d,b,e))return;if((ctx.route==='bulk'||ctx.route==='deck'&&w.inlineBulk&&w.bulk)&&d.action.startsWith('bulk-')&&d.action!=='bulk-back'&&await(d.action==='bulk-add'?growBulk(w,()=>bulkAction(w,d,b,e)):bulkAction(w,d,b,e)))return;if(ctx.route==='bulk'&&d.action==='bulk-back'&&await bulkAction(w,d,b,e))return;if(ctx.route==='pdf'&&await pdfAction(w,d,b,e))return;if(ctx.route==='deck'&&ctx.work){if(await shelfAction(w,d)||await workshopAction(w,d))return}if(ctx.route==='study'&&await studyAction(ctx,d,b,e))return;
 if(ctx.sandbox&&/^(timer-(pick|sort|reset|done|remove|pause|log-clear)|deck-timer)$/.test(d.action)){toast('튜토리얼 연습 중에는 타이머를 바꿀 수 없어요.');return} // the practice library's decks are not the user's: the real list stays as it is
 const fromTimer=ctx.route==='timer'; // a run started from the 타이머 page is timed: a 일시정지 left on ends once the run is really on (not when it was refused)
 if(NEEDS_KEY.test(d.action)&&!await vaultUI.openDecks(touchedDecks(d)))return;
 switch(d.action){
 case'vault-open':await vaultUI.unlockAll();break;case'vault-now':await vaultUI.lockNow();break;case'vault-change':await vaultUI.change();break;case'deck-lock':ctx.moreOpen=null;await vaultUI.menu(id);break;
 case'bulk-lock':{const ids=touchedDecks({});if(await vaultUI.lock(ids)===true){ctx.selectMode=false;ctx.selected.clear();draw()}break}
 case'drive':ctx.drive=d.value==='shared'?'shared':'mine';ctx.folderId=null;ctx.selectMode=false;ctx.selected?.clear?.();draw();if(ctx.drive==='shared'&&(!ctx.sharedAt||Date.now()-ctx.sharedAt>60000))loadShared();break;
 case'share-refresh':await loadShared({quiet:false});break;
 case'share-copy':{const made=await mutate(s=>M.copySharedToMine(s,[{kind:k,id}],null),{ready:()=>{ctx.drive='mine';ctx.folderId=null}});toast((k==='folder'?'폴더를':'덱을')+' 내 드라이브에 복사했어요.');const el=main.querySelector('[data-item-id="'+CSS.escape(made[0].id)+'"]');el?.scrollIntoView({block:'center'});break}
 case'report-open':await openReport();break;
 case'reports-load':await loadReports();break;case'reports-view':reports.box.view=d.value;draw();break;
 case'reports-copy':{const one=d.id?reports.box.rows?.filter(r=>r.id===d.id):reports.shown();toast(await copyText(reports.allText(one))?'신고 '+one.length+'건을 복사했어요.':'복사하지 못했어요.');break}
 case'reports-shot':{const u=await ctx.sharedDrive.reports.shot(d.id);if(!u){toast('사진을 찾지 못했어요.');break}reports.box.shots.set(d.id,u);draw();break}
 case'reports-settle':{const row=reports.box.rows?.find(r=>r.id===d.id);if(!row)break;const done=row.status!=='done',set=async v=>{await ctx.sharedDrive.reports.settle(row.id,v);row.status=v?'done':'new';reports.box.count=reports.box.rows.filter(r=>r.status!=='done').length;draw()};await set(done);toast(done?'해결됨으로 옮겼어요.':'새 신고로 되돌렸어요.',()=>set(!done));break}
 case'reports-remove':{const row=reports.box.rows?.find(r=>r.id===d.id);if(!row||!await confirm('신고 삭제','이 신고를 지워요. 되돌릴 수 없어요.','삭제'))break;await ctx.sharedDrive.reports.remove(row);reports.box.rows=reports.box.rows.filter(r=>r!==row);reports.box.count=reports.box.rows.filter(r=>r.status!=='done').length;draw();toast('신고를 지웠어요.');break}
 case'share-remove':{const drive=ctx.sharedDrive;if(!drive?.isAdmin)return toast('공유 드라이브는 관리자만 수정할 수 있어요.');const x=item(ctx.state,k,id);if(!await confirm('공유 드라이브에서 내리기','‘'+(x?.name||'')+'’ — 공유 드라이브에서 내려요. 다른 사람들의 화면에서도 사라져요. 관리자의 내 드라이브 원본은 그대로예요.','내리기'))return;await sharedWrite(sh=>M.removeFromShared(sh,k,id),'공유 드라이브에서 내렸어요.','공유 드라이브에서 내리는 중','down');break}
 case'share-publish':{const drive=ctx.sharedDrive;if(!drive?.isAdmin)return toast('공유 드라이브는 관리자만 수정할 수 있어요.');const items=[...ctx.selected].map(x=>{const i=x.indexOf(':');return{kind:x.slice(0,i),id:x.slice(i+1)}}).filter(x=>x.kind==='folder'||x.kind==='deck');if(!items.length)return toast('올릴 덱이나 폴더를 선택하세요.');let n=null;await sharedWrite(sh=>{n=M.publishToShared(sh,ctx.state,items)},null,'공유 드라이브에 올리는 중','up');ctx.selectMode=false;ctx.selected.clear();draw();toast('공유 드라이브에 올렸어요 · 덱 '+(n?.decks||0)+'개'+(n?.folders?' · 폴더 '+n.folders+'개':''));break}
 case'home':if(await leaveWorkshop()&&workRoutes.includes(ctx.route))goBack();break;case'open-folder':if(b.closest('.heading-path')&&b.getAttribute('aria-current')==='page'&&id&&!ctx.selectMode&&canEdit(ctx,item(ctx.state,'folder',id))){renameFolderInline(id,b);break}openFolder(id);break;case'tile-more':{const t=b.closest('.foldertile,.decktile,.cardrow,.unified-tools');if(!t)break;if(t.closest('.library-list')&&t.matches('.foldertile,.decktile')){const on=!t.classList.contains('more-open');ctx.setRowOpen?.(t,on);if(on&&innerWidth<=850)setTimeout(()=>{if(t.classList.contains('more-open')&&t.getBoundingClientRect().bottom>innerHeight)t.scrollIntoView({block:'end',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})},230) /* the last row on a phone screen: bring its menu up */;break} /* list rows: 三 slides the row over to its icon tray (2026-12-19) */const open=!t.classList.contains('more-open');for(const o of main.querySelectorAll('.more-open'))if(o!==t){o.classList.remove('more-open');o.querySelector('.tile-more')?.setAttribute('aria-expanded','false')}t.classList.toggle('more-open',open);b.setAttribute('aria-expanded',String(open));ctx.moreOpen=open?(t.dataset.itemId||'tools'):null;tileMenu(open?t:null);break} /* phone list: ⋯ opens the row's icons below it (user 2026-12-12 '목록형이 너무 뚱뚱해') */case'open-deck':case'add-cards':if(ctx.route==='search')searchBack=leftSearch();openDeck(id);break;case'create':await createOrEdit(k);break;case'edit-item':if(k==='folder'){const t=b.closest('.foldertile'),go=()=>renameFolderInline(id,(rowOfId('.foldertile',id,t)||t)?.querySelector('h3'));if(b.closest('.row-actions'))setTimeout(go,120);else go()}else await createOrEdit(k,id);break;case'pick-color':colorPop(b,k,id);break;
 case'star':if(k==='deck'&&!ctx.state.cards.some(c=>c.deckId===id)){toast('덱에 카드를 추가한 뒤 즐겨찾기를 등록하세요.');break}await starItem(k,id);break;
 case'delete':await removeSelection([{kind:k,id}]);break;case'reset':await reset(id);break;case'reset-folder':await resetFolder(id);break;
 case'duplicate':await mutate(s=>M.duplicate(s,k,id));toast('복제했어요.');break;
 case'item-copy':{if(!item(ctx.state,k,id))break;ctx.clipboard=[{kind:k,id}];ctx.moreOpen=null;draw();toast((k==='folder'?'폴더를':'덱을')+' 복사했어요. 넣을 폴더에서 ‘붙여넣기’를 누르세요.');break}
 case'trash-toggle':{ctx.trashOpen??=new Set();const motionOK=trashMotion();
  if(ctx.trashOpen.has(id)){const el=document.getElementById('trash-detail-'+id),body=main.querySelector('.trash-body[data-id="'+CSS.escape(id)+'"]');body?.setAttribute('aria-expanded','false'); // the chevron turns back via its CSS transition while the detail folds
   if(el&&motionOK)await slideClose(el,240);ctx.trashOpen.delete(id);ctx.noFlip=true;draw()}
  else{ctx.trashOpen.add(id);ctx.noFlip=true;draw();const el=document.getElementById('trash-detail-'+id);
   if(motionOK){slideOpen(el);main.querySelector('.trash-body[data-id="'+CSS.escape(id)+'"] .trash-peek svg')?.animate([{transform:'rotate(0deg)'},{transform:'rotate(180deg)'}],{duration:250,easing:'cubic-bezier(.2,.8,.2,1)'});
    el?.querySelectorAll(':scope > *').forEach((c,k)=>k<12&&c.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:180,delay:k*12,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}))}}
  break}
// 휴지통에서 하나씩 골라 복구 (2026-12-28)
 case'td-deck':(ctx.trashDecks??=new Set()).has(id)?ctx.trashDecks.delete(id):ctx.trashDecks.add(id);ctx.noFlip=true;draw();break;
 case'td-toggle':{const set=ctx.trashCards??=new Set(),box=b.parentElement.querySelector('.td-full'),open=!set.has(id);open?set.add(id):set.delete(id);b.setAttribute('aria-expanded',String(open));if(open&&!box.firstChild){const r=ctx.state.trash.flatMap(e=>e.cards).find(r=>r.item.id===id);box.innerHTML=r?trashCardFull(ctx,r.item,0):''}box.hidden=!open;if(open&&trashMotion())slideOpen(box);break}
 case'td-restore':{const e=ctx.state.trash.find(x=>x.id===id);if(e)await restorePicked(e,trashPicks(ctx,e));break}
 case'td-restore-one':{const e=ctx.state.trash.find(x=>x.id===id);if(e)await restorePicked(e,k==='deck'?{decks:[d.value]}:{cards:[d.value]});break}
 case'trash-more':{const el=document.getElementById('trash-detail-'+id),h=el?.offsetHeight||0,before=el?el.querySelectorAll('.td-card').length:0;(ctx.trashAll??=new Set()).add(id);ctx.noFlip=true;draw();const now=document.getElementById('trash-detail-'+id);
  if(now&&trashMotion()){slideOpen(now,{from:h,ms:320});[...now.querySelectorAll('.td-card')].slice(before,before+20).forEach((c,k)=>c.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:180,delay:k*12,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}))}break}
 case'restore':{const e=ctx.state.trash.find(x=>x.id===id),only=e&&!e.folders.length&&!e.decks.length?[...new Set(e.cards.map(r=>r.item.deckId))]:[],deck=only.length===1?ctx.state.decks.find(d=>d.id===only[0]):null,tops=e?(e.folders.length?e.folders.filter(r=>!e.folders.some(p=>p.item.id===r.item.parentId)).map(r=>r.item.parentId):e.decks.map(r=>r.item.folderId)):[],lost=tops.some(p=>p&&!ctx.state.folders.some(f=>f.id===p));await foldTrashEntries([id]);await mutate(s=>M.restore(s,id));ctx.trashSelected.delete(id);toast(deck?'‘'+deck.name+'’ 덱의 원래 자리로 복구했어요.':lost?'원래 폴더가 없어 홈에 복구했어요.':'복구했어요.');break}
 case'trash-select-all':ctx.trashSelected=ctx.trashSelected.size===ctx.state.trash.length?new Set():new Set(ctx.state.trash.map(e=>e.id));pickChanged();break;
 case'trash-restore-selected':{const ids=ctx.state.trash.map(e=>e.id).filter(k=>ctx.trashSelected.has(k)); /* newest first, whatever the order of ticking: a deck comes back before the card deleted from it earlier */if(!ids.length)break;await foldTrashEntries(ids);await mutate(s=>{for(const k of ids)M.restore(s,k)},{ready:()=>ctx.trashSelected.clear()});toast('선택한 자료를 복구했어요.');break}
 case'trash-purge-selected':{const ids=[...ctx.trashSelected];if(ids.length&&await confirm(ids.length+'개를 영구 삭제할까요?','다시 복구할 수 없어요.','영구 삭제')){await foldTrashEntries(ids);await purgeTrash(ids,{ready:()=>ctx.trashSelected.clear()})}break}
 case'purge':if(await confirm('영구 삭제할까요?','다시 복구할 수 없어요.','영구 삭제')){await foldTrashEntries([id]);ctx.trashSelected.delete(id);await purgeTrash([id])}break;
 case'empty-trash':if(await confirm('휴지통을 비울까요?','휴지통에 있는 것이 모두 사라지고, 다시 복구할 수 없어요.','모두 영구 삭제')){await foldTrashEntries(ctx.state.trash.map(e=>e.id));ctx.trashSelected.clear();await purgeTrash(null,{shown:()=>{if(trashMotion())main.querySelector('.empty')?.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:200,easing:'cubic-bezier(.2,.8,.2,1)'})}})}break;
 case'sort-library':{const parent=ctx.folderId,was=libraryOrder(ctx.state,parent);await reorderLibrary(parent,s=>M.sortLibrary(s,parent,d.value,curDrive()==='shared'));const changed=was.some((ids,i)=>ids.join()!==libraryOrder(ctx.state,parent)[i].join());toast((d.value==='name'?'이름순':'최신순')+'으로 정렬했어요.',changed?()=>reorderLibrary(parent,s=>restoreOrder(s,parent,was)):null);break}
 case'layout':{if(ctx.state.settings.layout===d.value)break;cancelSortAnimation();const old=new Map([...main.querySelectorAll(TILES)].map(el=>[el.dataset.itemKind+':'+el.dataset.itemId,el.getBoundingClientRect()]));await mutate(s=>s.settings.layout=d.value,{light:true,shown:()=>{if(ctx.route==='home')animateLibraryLayout(old)}});break}
 case'select-mode':{const o=!ctx.selectMode&&main.querySelector('.library-list .study-open');ctx.studyOpen=null;ctx.stepKey=null;if(o){closeStudyDrawer(o,90);await new Promise(r=>setTimeout(r,85))} /* selecting folds an open ▶ 학습 drawer first (user 2026-12-19) */if(ctx.route==='trash'&&!ctx.selectMode&&ctx.trashOpen?.size){if(trashMotion())await Promise.all([...main.querySelectorAll('.trash-detail')].map(el=>slideClose(el,240)));ctx.trashOpen.clear();if(ctx.route!=='trash')break} /* so do opened contents in 휴지통 */ctx.selectMode=!ctx.selectMode;ctx.selected.clear();ctx.trashSelected.clear();draw();break}
 case'select-all':if(ctx.visible.length&&ctx.visible.every(x=>ctx.selected.has(x.kind+':'+x.id)))ctx.selected.clear();else ctx.selected=new Set(ctx.visible.map(x=>x.kind+':'+x.id));pickChanged();break;
 case'bulk-delete':await removeSelection(selected());break;case'bulk-move':await bulkMove(selected());break;case'bulk-color':await bulkColor(selected());break;
 case'deck-export':case'export-json':case'export-pdf':case'share-selected':{const st=ctx.state;let how=d.action==='export-pdf'?'pdf':d.action==='export-json'?'json':null;const picks=k==='folder'&&id?[{kind:k,id}]:selected(); /* 내보내기 in a folder's own menu */if(d.action==='share-selected'){const n=M.selectedLibraryCardIds(st,picks).length+picks.filter(x=>x.kind==='card').length;if(!n){toast('공유할 카드가 없어요.');break}how=await exportChooser(n,{text:true,zip:covered(st,[...pickedCards(st,picks).values()].flatMap(g=>[...g.ids])),fix:[...pickedCards(st,picks)].some(([id,g])=>g.ids.size&&canFix(id))});if(!how)break;if(how==='fix'){await aiFixPicked(picks);break}}if(!how){const dk=st.decks.find(x=>x.id===id);how=await exportChooser(st.cards.filter(c=>c.deckId===id).length,{zip:covered(st,st.cards.filter(c=>c.deckId===id).map(c=>c.id)),missed:dk?deckMissedIds(st,id).length:0,fix:!!dk&&(!dk.shared||!!ctx.sharedDrive?.isAdmin)&&st.cards.some(c=>c.deckId===id)});if(!how)break;if(how==='fix'){await aiFix(id);break}if(how==='missed-deck'){await missedToDeck(id);break}if(how==='missed-json'){await missedToJSON(id);break}if(how==='pdf'&&dk){const cards=st.cards.filter(c=>c.deckId===id);await printDecks(await withPhotos(st,cards),[{name:dk.name,description:dk.description,cards}],{back:pdfBack});break}}
  const groups=pickedCards(st,d.action==='deck-export'?[{kind:'deck',id}]:picks);
  if(how==='text'){const txt=[...groups.values()].map(g=>'## '+g.name+'\n\n'+st.cards.filter(c=>g.ids.has(c.id)).map(c=>cardForAI(st,c)).join('\n\n---\n\n')).join('\n\n');if(!txt.trim()){toast('복사할 카드가 없어요.');break}toast(await copyText(txt)?'카드 '+[...groups.values()].reduce((k,g)=>k+g.ids.size,0)+'장을 텍스트로 복사했어요.':'복사하지 못했어요.');break}
  if(how==='pdf'){const decks=[...groups.entries()].map(([did,g])=>({name:g.name,description:st.decks.find(x=>x.id===did)?.description,cards:st.cards.filter(c=>g.ids.has(c.id))}));if(!await printDecks(await withPhotos(st,decks.flatMap(x=>x.cards)),decks,{back:d.action!=='export-pdf'&&pdfBack}))toast('내보낼 카드가 없어요.');break}
  if(covered(st,[...groups.values()].flatMap(g=>[...g.ids]))){const g=[...groups.values()].filter(x=>x.ids.size);await exportPack(st,g,g.length===1?g[0].name:'Flash 덱 '+g.length+'개');break}
  const all=new Set([...groups.values()].flatMap(g=>[...g.ids])),full=await withPhotos(st,st.cards.filter(c=>all.has(c.id))),out=[...groups.values()].map(g=>({name:g.name,cards:M.exportCards(full,[...g.ids])})).filter(g=>g.cards.length);if(!out.length){toast('내보낼 카드가 없어요.');break}
  const n=out.reduce((k,g)=>k+g.cards.length,0);downloadJSON(M.exportFile(out),out.length===1?out[0].name:'Flash 덱 '+out.length+'개');toast((out.length>1?'덱 '+out.length+'개 · ':'')+'카드 '+n+'장을 JSON으로 내보냈어요.');break}
 case'bulk-copy':await mutate(s=>selected().forEach(x=>M.duplicate(s,x.kind,x.id)));toast('복제했어요.');break;
 case'clip-copy':{const list=selected().filter(x=>x.kind!=='card');if(!list.length)break;ctx.clipboard=list;ctx.selectMode=false;ctx.selected.clear();draw();toast(list.length+'개를 복사했어요. 넣을 폴더에서 ‘붙여넣기’를 누르세요.');break}
 case'clip-clear':ctx.clipboard=null;draw();break;
 case'sign-in':{const l=$('#login');if(l.disabled||!l.textContent.includes('로그인'))toast('로그인을 준비하고 있어요. 잠시 뒤 다시 눌러 주세요.');else l.click();break}
 case'clip-paste':{const list=(ctx.clipboard||[]).filter(x=>item(ctx.state,x.kind,x.id));if(!list.length){ctx.clipboard=null;draw();toast('복사한 자료가 없어졌어요.');break}const target=ctx.folderId||null;if(target&&!canEdit(ctx,item(ctx.state,'folder',target)))break;const here=inShared();
  if(target&&list.some(x=>x.kind==='folder'&&M.descendants(ctx.state,x.id).has(target))){toast('폴더를 자기 안에는 붙여넣을 수 없어요.');break}
  await inDrive(()=>mutate(s=>{for(const x of list){const src=item(s,x.kind,x.id);if(src?.shared&&!here){M.copySharedToMine(s,[x],target);continue}const n=M.duplicate(s,x.kind,x.id);if(x.kind==='folder'){n.parentId=target;n.name=M.uniqueName(s,'folder',src.name,target,n.id)}else{n.folderId=target;n.name=M.uniqueName(s,'deck',src.name,target,n.id)}if(here)giveToDrive(s,x.kind,n.id)}}));toast(list.length+'개를 '+(here?'공유 드라이브에 ':'')+'붙여넣었어요.');break}case'bulk-star':{const list=selected(),v=list.some(x=>x.kind==='deck'?!M.deckStarred(ctx.state,x.id):!item(ctx.state,x.kind,x.id)?.star);await mutate(s=>list.forEach(x=>M.setFavorite(s,x.kind,x.id,v)));break}
 case'limit-pick':toggleLimitPick(b,e?.isTrusted&&!e.detail);break;
 case'limit-set':case'limit-custom':{const box=b.closest('.mcq-pick'),inp=box?.querySelector('input'),n=d.action==='limit-set'?Number(d.value)||0:Math.round(Number(inp?.value));if(d.action==='limit-custom'&&!(n>=M.LIMIT_MIN&&n<=M.LIMIT_MAX)){toast('시간은 '+M.LIMIT_MIN+'~'+M.LIMIT_MAX+'초로 정해 주세요.');inp?.focus();break}closeMcqPick();await setLimit(d.scope||'',id,n);break}
 case'deck-random':{let on=false;await mutate(s=>{const x=s.decks.find(v=>v.id===id);if(!x)return;on=!prefs(s,x).random;x.studySettings={...(x.studySettings||{}),random:on}});toast(on?'카드 랜덤 순서를 켰어요.':'카드 랜덤 순서를 껐어요 · 덱 순서대로.');break}
case'deck-exam':{let on=false;await mutate(s=>{const x=s.decks.find(v=>v.id===id);if(!x)return;on=prefs(s,x).gradingMode!=='batch';x.studySettings={...(x.studySettings||{}),gradingMode:on?'batch':'individual'}});toast(on?'시험 모드를 켰어요 · 끝까지 풀고 한꺼번에 채점해요.':'시험 모드를 껐어요 · 문제마다 바로 채점해요.');break}
case'study':case'study-as':case'study-recent':if(d.action==='study'&&b?.hasAttribute?.('aria-expanded')){stepStudy(b,e?.isTrusted&&!e.detail);break}closeMcqPick();await startAs(id,d.as,Number(d.count)||0,d.mode||'continue');if(fromTimer&&ctx.route==='study')runTimer();break;
   case'study-mcq-pick':toggleMcqPick(b,e?.isTrusted&&!e.detail);break;
   case'deck-misses':await deckMisses(id);break;case'deck-ai-fix':await aiFix(id);break;case'ai-fix-selected':await aiFixPicked(selected());break;
   case'study-mcq-custom':{const box=b.closest('.mcq-pick'),inp=box?.querySelector('input'),n=Math.round(Number(inp?.value));if(!(n>=2&&n<=30)){ctx.toast('선지 개수는 2~30개로 정해 주세요.');inp?.focus();break}closeMcqPick();await startAs(d.id,'mcq',n,STUDY_WHATS.includes(d.mode)?d.mode:'continue');if(fromTimer&&ctx.route==='study')runTimer();break}
 case'search-study':{const cards=resultCards(ctx);searchBack={...leftSearch(),study:true};await openStudy(()=>startStudy(ctx,cards,'all'));break}
  // 타이머 (timer.mjs): 덱 담기 · 일시정지 · 초기화 · 줄의 ✓ 끝냄 / 빼기 (학습은 홈과 같은 줄의 버튼 그대로) · 덱 목록↔기록 · 학습 끝 화면의 다음 덱 · 학습 화면의 시간 표시
  // 홈 덱 메뉴의 타이머(deck-timer) · 설정의 불러오는 동안 학습할 덱(boot-deck-pick)도 여기 — 덱 고르는 창이 같다(deck-pick.mjs)
  case'timer-open':await navigateMenu('timer');break;
  case'timer-pick':{const body=pickBody(ctx,{had:new Set(timer.items().map(x=>x.id))});if(!body){toast('담을 덱이 없어요. 먼저 덱을 만들어 주세요.');break}
   const ids=await ask('타이머에 담을 덱',body,{ok:'담기',onOpen:()=>bindPick($('#modalBody'),$('#modalOK')),readValues:()=>pickValues($('#modalBody'))});if(!ids?.length)break;
   const n=timer.add(ids,timerAlive());if(ctx.route==='timer'){ctx.timerView='list';draw()}syncTimer();toast(n<ids.length?(n?'덱 '+n+'개를 담았어요. ':'')+'타이머에는 덱을 '+timer.ITEM_MAX+'개까지 담을 수 있어요.':'덱 '+n+'개를 타이머에 담았어요.');break}
  case'deck-timer':{if(!ctx.state.decks.some(x=>x.id===id))break;
   if(timer.has(id)){const back=timer.remove(id);draw();syncTimer();toast('타이머에서 뺐어요.',()=>{back?.();draw();syncTimer()})}
   else{if(!timer.add([id],timerAlive())){toast('타이머에는 덱을 '+timer.ITEM_MAX+'개까지 담을 수 있어요.');break}draw();syncTimer();toast('타이머에 담았어요. 이 덱을 학습하는 동안 시간을 재요.',()=>{timer.remove(id);draw();syncTimer()})}break}
  case'timer-mode':if(timer.setMode(d.value==='clock')){draw();const u=$('#timerUntil');if(u&&!u.value)u.focus();syncTimer()}break;
  case'timer-pause':{const on=timer.pause();if(ctx.route!=='study')toast(on?timer.until()?'덱 시간 재기를 멈췄어요. 목표 시각까지 남은 시간은 계속 줄어요.':'타이머를 멈췄어요. 다시 누를 때까지 시간을 재지 않아요.':'타이머를 다시 재요.');break}
  case'timer-view':if(['list','log'].includes(d.value)&&(ctx.timerView||'list')!==d.value){ctx.timerView=d.value;draw()}break;
  case'timer-sort':{const list=timer.live(ctx),was=timer.items().map(x=>x.id),moved=timer.reorder(timer.sorted(list,d.value));if(moved){draw();syncTimer()}toast((d.value==='name'?'이름순':'최신순')+'으로 정렬했어요.',moved?()=>{timer.reorder(was);if(ctx.route==='timer')draw();syncTimer()}:null);break}
  case'timer-log-sort':if(timer.logSort(ctx)!==d.value){ctx.timerLogSort=d.value;draw()}break;
  case'timer-log':if(['deck','day'].includes(d.value)&&(ctx.timerLog||'deck')!==d.value){ctx.timerLog=d.value;draw()}break;
  case'timer-log-clear':{if(!await ask('기록 지우기','<p>타이머가 날짜별로 적어 둔 기록을 모두 지워요. 담아 둔 덱과 지금 재고 있는 시간, 목표는 그대로예요.</p>',{ok:'기록 지우기',danger:true}))break;
   const back=timer.clearLog();draw();syncTimer();toast('기록을 지웠어요.',()=>{back();if(ctx.route==='timer')draw();syncTimer()});break}
  case'timer-reset':{const pick=await ask('타이머 초기화','<p>덱마다 잰 시간과 끝냄 표시를 지워요. 담아 둔 덱과 목표, 기록은 그대로예요.</p>',{ok:'시간 초기화',discard:'덱 목록도 비우기',danger:true});if(!pick)break;
   const back=timer.reset(pick==='discard');draw();syncTimer();toast(pick==='discard'?'타이머를 비웠어요.':'잰 시간을 지웠어요.',()=>{back();if(ctx.route==='timer')draw();syncTimer()});break}
  case'timer-done':{const x=timer.entry(id);if(x){timer.setDone(id,!x.done);draw();syncTimer()}break}
  case'timer-remove':{const back=timer.remove(id);if(!back)break;draw();syncTimer();toast('타이머에서 뺐어요.',()=>{back();if(ctx.route==='timer')draw();syncTimer()});break}
  case'timer-study':case'timer-next':if(!ctx.state.decks.some(x=>x.id===id)){toast('덱이 없어요.');break}await openStudy(()=>startDeckStudy(ctx,id,d.mode||'continue'));if(ctx.route==='study')runTimer();break;
  case'boot-deck-pick':{const body=pickBody(ctx,{multi:false,value:bootDecks(ctx.state).some(x=>x.id===bootDeckId())?bootDeckId():'',only:x=>!x.shared&&ctx.state.cards.some(c=>c.deckId===x.id),none:'정하지 않음'});if(!body){toast('고를 덱이 없어요. 먼저 카드가 있는 덱을 만들어 주세요.');break}
   const got=await ask('불러오는 동안 학습할 덱',body,{ok:'정하기',onOpen:()=>bindPick($('#modalBody'),$('#modalOK')),readValues:()=>({id:pickOne($('#modalBody'))})});if(!got||got.id===bootDeckId())break;
   try{if(got.id)localStorage.setItem(BOOT_DECK,got.id);else localStorage.removeItem(BOOT_DECK)}catch{}if(ctx.route==='settings')draw();toast(got.id?'다음에 접속할 때 불러오는 동안 이 덱을 학습할 수 있어요.':'불러오는 동안 학습할 덱을 비웠어요.');break}
 case'study-due':{await settleSaves() /* the answers just given count */;const due=todayDue(ctx);if(!due.total)toast('오늘 복습할 카드가 없어요.');else await openStudy(()=>startStudy(ctx,due.batch,'due',null,{preserveOrder:true}));break}
  case'star-study':await openStudy(()=>startStudy(ctx,favoriteCards(ctx.state),d.mode));break;case'sort-favorites':if(FAV_SORTS.some(([k])=>k===d.value)&&ctx.state.settings.favSort!==d.value)await mutate(s=>{s.settings.favSort=d.value});break;case'study-folder':await openStudy(()=>startFolderStudy(ctx,d.id,d.mode||'continue'));if(!ctx.sandbox&&ctx.session?.folderId===d.id)rememberFolder(d.id);break;
 case'home-group-folder':{
  if(ctx.route!=='home'||ctx.work||ctx.locked||!ctx.selectMode)break;
  const parent=ctx.folderId,list=selected(),key=accountKey;
  if(!list.length||list.some(x=>x.kind!=='deck')){toast('폴더로 묶을 덱만 선택하세요.');break}
  const ids=list.map(x=>x.id);
  const value=await ask('새 폴더로 묶기','<p class="muted small">선택한 덱 '+ids.length+'개를 새 폴더로 옮겨요. 카드와 학습 기록은 그대로예요.</p><label for="groupFolderName">폴더 이름</label><input id="groupFolderName" required maxlength="120" placeholder="폴더 이름"><label>색상</label>'+paletteHTML(M.NO_COLOR),{ok:'묶기',onOpen:()=>{bindPalette();const input=$('#groupFolderName');input.focus();input.oninput=()=>input.setCustomValidity('');input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!input.value.trim())input.setCustomValidity('이름을 입력하세요.');input.form.requestSubmit($('#modalOK'))}})},readValues:()=>({name:$('#groupFolderName').value.trim(),color:pickedColor($('#pickColor'))})});
  if(!value?.name||key!==accountKey||ctx.route!=='home'||ctx.folderId!==parent)break;
  const sh=inShared(),before=siblings(ctx.state,'deck',parent,sh).map(x=>x.id),folder=await inDrive(()=>mutate(s=>M.groupDecks(s,parent,ids,value.name,value.color),{render:false}));
  ctx.selectMode=false;ctx.selected.clear();draw();toast('덱 '+ids.length+'개를 '+folder.name+' 폴더로 묶었어요.',()=>mutate(s=>{for(const d of s.decks)if(d.folderId===folder.id&&ids.includes(d.id)){d.name=M.uniqueName(s,'deck',d.name,parent,d.id);d.folderId=parent}if(!s.folders.some(f=>f.parentId===folder.id)&&!s.decks.some(d=>d.folderId===folder.id))s.folders=s.folders.filter(f=>f.id!==folder.id);const now=siblings(s,'deck',parent,sh).map(x=>x.id);if(now.length===before.length&&before.every(x=>now.includes(x)))M.reorder(s,'deck',before,parent)}));break
 }
 case'home-combine-deck':{
  if(ctx.route!=='home'||ctx.work||ctx.locked)break;
  const source=ctx.state,parent=ctx.folderId,ids=M.selectedLibraryCardIds(source,selected());
  if(!ids.length){toast('카드가 있는 덱이나 폴더를 선택하세요.');break}
  const draft=makeWorkshop(source,parent);if(inShared())draft.workspace.decks[0].shared=true;
  const copied=stageTransfer(draft.workspace,source,ids,'copy');
  draft.name=M.uniqueName(source,'deck','합본 덱',parent,draft.deckId);
  draft.workspace.decks[0].name=draft.name;
  await openWorkshop(null,draft);
  toast('카드 '+copied.length+'장을 새 덱에 담았어요. ‘덱 만들기’를 눌러야 저장돼요.');break
 }
 case'missed-to-deck':await missedToDeck(id);break;
 case'missed-to-json':await missedToJSON(id);break;
 case'favorite-deck':{
  if(ctx.route!=='favorites'||ctx.work||ctx.locked)break;
  const source=ctx.state,ids=source.cards.filter(c=>c.star&&(d.mode==='all'||ctx.selected.has('card:'+c.id))).map(c=>c.id);
  if(!ids.length){toast('덱으로 만들 카드를 선택하세요.');break}
  const draft=makeWorkshop(source,null);
  stageTransfer(draft.workspace,source,ids,'copy');
  draft.name=M.uniqueName(source,'deck','즐겨찾기 복습',null,draft.deckId);
  draft.workspace.decks[0].name=draft.name;
  await openWorkshop(null,draft);
  toast('카드 '+ids.length+'장을 새 덱에 담았어요. ‘덱 만들기’를 눌러야 저장돼요.');break
 }
 case'direct-create':case'empty-create':case'sticky-create':await createDirect(k);break;
 case'deck-menu':toggleDeckMenu(b);break;
 case'deck-attach':closeDeckMenu();await deckFromFile();break;
 case'draft-resume':await resumeDraft(id);break;
 case'draft-drop':await dropDraft(id);break;
 case'draft-others':{const box=b.nextElementSibling,open=box.hidden;box.hidden=!open;b.setAttribute('aria-expanded',String(open));break}
 case'add-card':{const mode=await chooseCardMethod();if(mode==='single')await openEditor(ctx);else if(mode==='bulk')openBulk(ctx,false);else if(mode==='pdf')openPDF(ctx);else if(mode==='data')await importData(ctx);break}
 case'edit-card':{const c=ctx.state.cards.find(x=>x.id===id);if(c){await openWorkshop(c.deckId);if(ctx.work)await openEditor(active(),id)}break}
 case'study-card':{const c=ctx.state.cards.find(x=>x.id===id);if(!c)break; // 검색 결과의 카드: 학습 화면의 그 카드로 바로 (하던 세션에 있으면 그 안에서, 없으면 덱 전체를 처음부터 열고 그 카드로)
  if(ctx.route==='search')searchBack=leftSearch();if(await openStudy(()=>startDeckStudy(ctx,c.deckId,'continue'))===false)break;if(!ctx.session?.ids?.includes(id))await openStudy(()=>startDeckStudy(ctx,c.deckId,'restart'));const s=ctx.session,k=s?.ids?.indexOf(id)??-1;if(s&&k>=0&&k!==s.i)await studyAction(ctx,{action:'study-jump',index:String(k)});break}case'bulk-editor':openBulk(ctx,true);break;case'pdf-import':openPDF(ctx);break;case'data-import':await importData(ctx);break;
 case'draft-select-mode':ctx.draftSelectMode=!ctx.draftSelectMode;ctx.draftSelected.clear();draw();break;
 case'draft-select-all':ctx.draftSelected=new Set(ctx.drafts.map(x=>x.id));pickChanged();break;
 case'draft-select-none':ctx.draftSelected.clear();pickChanged();break;
 case'drafts-empty':{const count=ctx.drafts.length;if(count&&await confirm('임시 저장을 비울까요?','임시 작성본 '+count+'개를 이 기기에서 모두 삭제합니다. 저장한 덱과 카드는 변경되지 않습니다.','모두 삭제')){const prior=ctx.drafts;ctx.drafts=[];try{await persistDrafts()}catch(err){ctx.drafts=prior;throw err}ctx.draftSelected?.clear?.();ctx.draftSelectMode=false;draw();toast('임시 저장을 비웠습니다.')}break}
case'draft-delete-selected':{const ids=new Set(ctx.draftSelected),count=ctx.drafts.filter(x=>ids.has(x.id)).length;if(count&&await confirm('임시 작성본을 삭제할까요?',count+'개의 임시 작성본을 이 기기에서 삭제합니다. 저장한 덱과 카드는 변경되지 않습니다.','삭제')){const prior=ctx.drafts;ctx.drafts=prior.filter(x=>!ids.has(x.id));try{await persistDrafts()}catch(err){ctx.drafts=prior;throw err}ctx.draftSelected.clear();ctx.draftSelectMode=false;draw();toast(count+'개 삭제했습니다.')}break}
 case'draft-open':{const d=ctx.drafts.find(x=>x.id===id);if(d?.kind==='deck')await openWorkshop(null,d);else if(d?.kind==='pdf')await resumePDFDraft(ctx,d);else await openEditor(ctx,null,id);break}case'draft-delete':if(await confirm('임시 작성본 삭제','이 기기에 저장된 작성본을 지웁니다.','삭제')){ctx.drafts=ctx.drafts.filter(x=>x.id!==id);await persistDrafts();draw()}break;
 case'toggle-study-game':setPaneHidden(!paneHidden());draw();break;
 case'bind-shortcut':{if(ctx.route==='study'){if(ctx.session?.busy)return;cancelAuto()}const action=d.keyAction;await captureShortcut(action,b);break}
 case'reset-shortcuts':{const old=structuredClone(ctx.state.settings.shortcuts);await mutate(s=>delete s.settings.shortcuts,{first:false});toast('단축키를 기본값으로 되돌렸어요.',old&&(()=>mutate(s=>{s.settings.shortcuts=old})));break}
 case'export':await exportBackup();break;case'photos-all':await allPhotos();break;case'photos-move':movePhotosNow().catch(fail);break;case'photos-move-stop':ctx.sync?.movePause?.();break;case'restore-backup':$('#backupFile').click();break;
 }
}
function editDeckInline(el){
 if(ctx.route!=='home'||ctx.locked||ctx.selectMode||!el?.isConnected||el.isContentEditable)return;
 for(const o of main.querySelectorAll('.deck-inline-input'))if(o!==el)o.blur(); /* another deck's title still open: save it and move on (user 2026-12-20 — the old one stayed in edit mode) */
 const id=el.closest('.decktile')?.dataset.itemId,field=el.dataset.deckField,deck=item(ctx.state,'deck',id);
 if(!deck||!canEdit(ctx,deck)||!['name','description'].includes(field))return;
 // The text element itself becomes editable: same node, same font, same place — nothing moves.
 const inRecent=el.closest('[data-recent]'),tileOf=()=>rowOfId('.decktile',id,inRecent),anchorTop=tileOf()?.getBoundingClientRect().top??0;let userScrolled=false;
 const multiline=field==='description',before=String(deck[field]||''),key=accountKey,limit=field==='name'?120:2000;
 const h0=el.getBoundingClientRect().height;el.contentEditable='plaintext-only';if(el.contentEditable!=='plaintext-only')el.contentEditable='true';
 el.classList.add('deck-inline-input',multiline?'description-input':'title-input');el.spellcheck=false;el.setAttribute('role','textbox');el.setAttribute('aria-label',field==='name'?'덱 제목 수정':'덱 설명 수정');if(multiline){el.setAttribute('aria-multiline','true');el.title='Enter: 줄바꿈 · Ctrl/⌘+Enter: 저장 · Esc: 취소'}
 el.style.minHeight=h0+'px';el.textContent=before;pendingActions++;let done=false;
 // Keep the text being edited at the same place on screen: the row can grow/shrink (line clamp off, other rows taking a 2nd description line on save)
 // and the page used to jump (user 2026-12-12). Follows it for a moment after saving too, in case the tile is redrawn.
 const touch=matchMedia('(hover:none)').matches; /* phones: the system keeps the caret in view while the keyboard is up — scrolling back here fought it and the screen shook (2026-12-13) */
 const holdPlace=()=>{const n=tileOf();if(!n||userScrolled||touch)return;const dy=n.getBoundingClientRect().top-anchorTop;if(Math.abs(dy)>.5)scrollBy(0,dy)};
 const stopHold=()=>{userScrolled=true};
 const holdFor=ms=>{userScrolled=false;addEventListener('wheel',stopHold,{once:true,passive:true});addEventListener('touchmove',stopHold,{once:true,passive:true});const end=performance.now()+ms,step=()=>{holdPlace();if(performance.now()<end&&!userScrolled)requestAnimationFrame(step);else{removeEventListener('wheel',stopHold);removeEventListener('touchmove',stopHold)}};requestAnimationFrame(step)};
 el.addEventListener('input',()=>{if(!done)requestAnimationFrame(holdPlace)});
 const read=()=>{let v=el.innerText.replace(/\r/g,'');if(!multiline)v=v.replace(/\n+/g,' ').trim();else v=v.replace(/\n$/,'');return v.slice(0,limit)};
 const restore=v=>{el.style.minHeight='';el.removeAttribute('contenteditable');el.classList.remove('deck-inline-input','description-input','title-input');el.removeAttribute('role');el.removeAttribute('aria-label');el.removeAttribute('aria-multiline');el.textContent=v;el.title=field==='name'?v+' · 눌러서 수정':'눌러서 수정';const pop=el.nextElementSibling;if(pop?.classList.contains('deck-desc-pop'))pop.textContent=v;markClampedDescriptions()};
 async function finish(save){if(done)return;done=true;const value=read();try{
  if(save&&key===accountKey&&value!==before&&(field!=='name'||value)){
   await mutate(s=>{const d=item(s,'deck',id);if(!d)throw Error('덱이 없어요.');d[field]=field==='name'?M.uniqueName(s,'deck',value,d.folderId,id):value},{render:false})
  }
 }catch(e){fail(e)}finally{pendingActions--;touchUI();if(el.isConnected){const d=item(ctx.state,'deck',id);if(d&&field==='description'&&!d.description)el.remove();else restore(d?.[field]??before)}holdPlace();holdFor(700)}}
 el.addEventListener('keydown',function onKey(e){if(done){el.removeEventListener('keydown',onKey);return}if(e.isComposing||e.keyCode===229)return;
  if(e.key==='Escape'||e.key==='Enter'&&(!multiline||e.ctrlKey||e.metaKey)){e.preventDefault();e.stopPropagation();if(e.key==='Escape')el.textContent=before;finish(e.key==='Enter')}});
 el.addEventListener('paste',function onPaste(e){if(done){el.removeEventListener('paste',onPaste);return}if(el.contentEditable==='plaintext-only')return;e.preventDefault();document.execCommand('insertText',false,e.clipboardData?.getData('text/plain')||'')});
 el.addEventListener('blur',()=>finish(true),{once:true});
 el.focus({preventScroll:true});const range=document.createRange();range.selectNodeContents(el);if(multiline)range.collapse(false);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);holdPlace();requestAnimationFrame(holdPlace)
}

main.addEventListener('dblclick',e=>{const el=e.target.closest('[data-deck-field]');if(el&&!el.isContentEditable){e.preventDefault();const t=el.closest('.library-list .decktile.study-open');if(t&&performance.now()-(ctx.studyOpenAt||0)<600){for(const a of t.getAnimations({subtree:true}))a.cancel();t.classList.remove('study-open');ctx.studyOpen=null} /* the first click of a double click opened the drawer: take it back before editing */editDeckInline(el)}});
let lastDeckTap=null;
// Keyboard: Enter/Space on a clickable non-button (role=button) works like a click.
main.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('.trash-body[role=button][data-action]')){e.preventDefault();e.target.click()}});
// One click (or tap) on a deck's title/description edits it in place.
main.addEventListener('click',e=>{const el=e.target.closest('[data-deck-field]');if(!el||el.isContentEditable||winWide<=850&&el.closest('.library-list')||/* a phone row is one big button; names are changed in 덱 편집 (2026-12-28) */ctx.selectMode||ctx.dragActive||e.detail>1||getSelection()?.toString()||el.closest('.library-list .decktile:not(.study-open)'))return;e.preventDefault();editDeckInline(el)}); // list rows: a closed row's title or description opens the study drawer; once open, a tap on either edits it (user 2026-12-19, description too 2026-12-20 '폰에서 버튼이 안 눌린다'); double click still edits
// 선택 모드: a tap anywhere on a deck/folder tile toggles it (user 2026-12-19 '체크 박스가 아니라 덱을 눌러도') — the tray and 三 still work
main.addEventListener('click',e=>{if(!ctx.selectMode||ctx.dragActive)return;const t=e.target.closest('.decktile,.foldertile,.resultrow'),cb=t?.querySelector('input[data-select],input[data-trash-check]');if(!cb||e.target===cb||e.target.closest('.tile-more,.row-actions,.trash-actions,.deck-inline-input,.resultrow>[data-action="star"]'))return;e.preventDefault();e.stopPropagation();cb.click()},true);
// List rows (2026-12-19 사용자 '학습·오답 숨기고 덱을 누르면 밑으로 길어지면서 버튼 두 개'): a tap on a deck row opens a drawer under it with
// ▶ 학습 · 오답 복습 (one row at a time); the rows below glide down. In this layout the title is renamed with a double click.
// a tap elsewhere on the row while its title is being edited ends the edit and folds the drawer (user 2026-12-19) — the edit's selection must not block it
let editTile=null;main.addEventListener('pointerdown',e=>{const t=e.target.closest?.('.library-list .decktile');editTile=t&&t.querySelector('.deck-inline-input')&&!e.target.closest('.deck-inline-input')?t:null;for(const o of main.querySelectorAll('.deck-inline-input'))if(!o.contains(e.target))o.blur()},true); // the row's press handling stops the browser's own blur
main.addEventListener('click',e=>{const t=e.target.closest('.library-list .decktile'),fromEdit=!!t&&editTile===t;editTile=null;if(fromEdit)getSelection()?.removeAllRanges();if(!t||ctx.selectMode&&!t.hasAttribute('data-recent')||ctx.dragActive||e.detail>1||e.defaultPrevented||!fromEdit&&getSelection()?.toString())return;
 if(e.target.closest('button,a,input,select,textarea,label,[contenteditable]:not([contenteditable=false]),.deck-inline-input,.row-actions'))return;
 if(winWide>850&&t.classList.contains('study-open')&&!t.dataset.closing&&e.target.closest('.deck-title-group h3,.deck-total,.deck-description'))return; /* only the title text itself — the empty rest of the row still folds them */ // an open row's title area is for renaming: taps there keep the buttons out (user 2026-12-19)
 if(t.classList.contains('more-open')){ctx.setRowOpen?.(t,false);return}
 toggleStudyRow(t)});
function toggleStudyRow(t){const id=rowKey(t),open=ctx.studyOpen!==id;ctx.stepKey=null;if(open)for(const g of t.querySelectorAll('.study-go.is-stepped'))setStep(g,'',true); /* a drawer opens at the first step; one that is folding away keeps its look */for(const o of main.querySelectorAll('.library-list .decktile.study-open'))if(o!==t||!open)closeStudyDrawer(o);
 ctx.studyOpen=open?id:null;ctx.studyOpenAt=performance.now();if(!open)return;const before=t.getBoundingClientRect().height;t.getAnimations().forEach(a=>a.cancel());delete t.dataset.closing;const d0=t.querySelector('.study-drawer');if(d0){d0.getAnimations().forEach(a=>a.cancel());d0.style.cssText=''}t.classList.add('study-open');
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){const h=t.getBoundingClientRect().height;if(Math.abs(h-before)>1)t.animate([{height:before+'px',overflow:'hidden'},{height:h+'px',overflow:'hidden'}],{duration:200,easing:'cubic-bezier(.2,.8,.2,1)'});d0?.animate([{opacity:0,transform:'translateY(-6px)'},{opacity:1,transform:'none'}],{duration:160,easing:'ease-out'})}}
// closing plays the opening backwards: the buttons fade up while the row folds over them, then the drawer goes (user 2026-12-19 '끌 때도 켤 때랑 반대로')
function closeStudyDrawer(x,ms=200){if(!x?.classList.contains('study-open')||x.dataset.closing)return;const d=x.querySelector('.study-drawer');if(matchMedia('(prefers-reduced-motion: reduce)').matches){x.classList.remove('study-open');return}
 x.getAnimations().forEach(a=>a.cancel());d?.getAnimations().forEach(a=>a.cancel());const h0=x.getBoundingClientRect().height,at=d&&[d.offsetTop,d.offsetLeft,d.offsetWidth];x.classList.remove('study-open');const h1=x.getBoundingClientRect().height;x.classList.add('study-open');x.dataset.closing='1';
 // the buttons leave the flow and the row folds by extra room under it (added to its own padding), so a phone's 덱 메뉴 can open the same row meanwhile without a jump at the end
 if(d)d.style.cssText='position:absolute;grid-area:auto;margin:0;top:'+at[0]+'px;left:'+at[1]+'px;width:'+at[2]+'px';
 const a=x.animate([{paddingBottom:h0-h1+'px',overflow:'hidden'},{paddingBottom:'0px',overflow:'hidden'}],{duration:ms,easing:'cubic-bezier(.4,0,.2,1)',composite:'add'});
 // opened together with the menu (phone): one move from this height to the menu's, since the browser gives a property it is already animating no transition of its own
 if(innerWidth<=850)queueMicrotask(()=>{if(!x.classList.contains('more-open')||a.playState!=='running')return;const pad=parseFloat(getComputedStyle(x).paddingBottom),h=x.getBoundingClientRect().height;a.effect.composite='replace';a.effect.setKeyframes([{paddingBottom:Math.max(0,pad+h0-h)+'px',overflow:'hidden'},{paddingBottom:pad-(h0-h1)+'px',overflow:'hidden'}])});
 d?.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-6px)'}],{duration:Math.min(130,ms),easing:'ease-in',fill:'forwards'});
 const end=()=>{if(!x.dataset.closing)return;delete x.dataset.closing;x.classList.remove('study-open');if(d){d.style.cssText='';d.getAnimations().forEach(k=>k.cancel())}};a.finished.then(end,()=>{})}
ctx.closeStudyDrawer=closeStudyDrawer;
// Enter on a list row's title or description follows the mouse: a closed row opens (selecting: picks the row), an open row renames. F2 always renames.
main.addEventListener('keydown',e=>{if(!['Enter','F2'].includes(e.key)||e.isComposing)return;const el=e.target.closest('[data-deck-field]'),row=e.key==='Enter'&&e.target.matches?.('h3,.deck-description')&&!e.target.isContentEditable&&e.target.closest('.library-list .decktile');
 if(row&&(ctx.selectMode||!row.classList.contains('study-open'))){e.preventDefault();if(!e.repeat)ctx.selectMode?row.querySelector('input[data-select]')?.click():toggleStudyRow(row);return}
 if(el&&!el.isContentEditable){e.preventDefault();editDeckInline(el)}});
// A double press runs these once: the same button is not taken again while it works, nor within 0.45s of the press.
const ONCE=new Set(['duplicate','bulk-copy','clip-paste','share-copy','delete','bulk-delete','restore','trash-restore-selected','purge','trash-purge-selected','empty-trash','td-restore','td-restore-one','reset','reset-folder','home-group-folder','home-combine-deck','favorite-deck','missed-to-deck']),onceBusy=new Set();
main.addEventListener('click',e=>{const b=e.target.closest('[data-action]')||(winWide<=850&&!ctx.selectMode&&!ctx.dragActive&&e.target.matches('.foldertile')?e.target.querySelector(':scope>.folder-open'):null) /* phone: the whole row is the folder's button, also when the browser says only 'the row' */;if(!b||b.disabled||ctx.locked)return;const d=b.dataset,once=ONCE.has(d.action)&&!['editor','bulk','pdf','study'].includes(ctx.route)&&d.row===undefined?[d.action,d.kind,d.id].join(':'):'',at=performance.now();if(once){if(onceBusy.has(once))return;onceBusy.add(once)}pendingActions++;Promise.resolve(onAction(d,b,e)).catch(fail).finally(()=>{pendingActions--;touchUI();if(once)setTimeout(()=>onceBusy.delete(once),Math.max(0,at+450-performance.now()))})});
main.addEventListener('change',async e=>{try{const x=e.target;const w=active();if(ctx.route==='editor'&&await editorChange(w,x,e))return;if(ctx.route==='pdf'&&await pdfChange(w,x,e))return;if(ctx.route==='deck'&&ctx.work&&w.inlineBulk&&w.bulk&&x.dataset.row!==undefined){bulkInput(w,x);await w.persistDrafts();return}if(ctx.route==='deck'&&ctx.work&&(shelfChange(w,x)||await workChange(w,x)))return;if(ctx.route==='study'&&await studyChange(ctx,x,e))return;
 if(x.dataset.draftCheck!==undefined){x.checked?ctx.draftSelected.add(x.dataset.draftCheck):ctx.draftSelected.delete(x.dataset.draftCheck);pickChanged();return}
 if(x.dataset.trashCheck!==undefined){x.checked?ctx.trashSelected.add(x.dataset.trashCheck):ctx.trashSelected.delete(x.dataset.trashCheck);pickChanged();return}
 if(x.dataset.select){const key=x.dataset.select+':'+x.dataset.id;x.checked?ctx.selected.add(key):ctx.selected.delete(key);pickChanged();return}
 if(x.dataset.prefScope==='global'){const key=x.dataset.pref,value=key==='gradingMode'?x.value:x.checked;if(key==='gradingMode'&&(!x.checked||!['batch','individual'].includes(value)))return;try{await mutate(s=>s.settings[key]=value,{render:false})}catch(err){if(x.isConnected){const prior=prefs(ctx.state,null)[key];if(key==='gradingMode')restoreGradingControl(x,prior);else x.checked=prior}throw err}}
 else if(x.id==='backupFile'&&x.files[0]){const f=x.files[0];x.value='';await restoreBackup(f)} // emptied, so the same file can be picked again
 else if(x.id.endsWith('Filter')){const key=x.id.replace('Filter','');ctx.filters[key]=x.type==='checkbox'?x.checked:x.value;draw()}
 }catch(err){fail(err)}});
main.addEventListener('change',e=>{if(ctx.route==='timer'&&e.target.closest?.('.timer-goal')){timer.timerInput(ctx,main,true);syncTimer()}});
main.addEventListener('input',e=>{if(ctx.route==='timer'){if(e.target.closest?.('.timer-goal'))timer.timerInput(ctx,main);return}const w=active();if(ctx.route==='study'&&(e.target.id==='studyAnswer'||e.target.classList?.contains('cloze-input'))&&ctx.session)examInput(ctx,e.target);else if(ctx.route==='editor')editorInput(w,e.target);else if(ctx.route==='bulk'||ctx.route==='deck'&&w.inlineBulk&&w.bulk&&e.target.dataset.row!==undefined){bulkInput(w,e.target);if(ctx.work)w.persistDrafts().catch(fail)}else if(ctx.route==='pdf')pdfInput(w,e.target);else if(ctx.route==='deck'&&ctx.work&&!shelfInput(w,e.target))workInput(w,e.target)});
// Step 3 of 'AI로 카드 만들기': the AI's whole reply pasted into #aiPaste becomes an attachment, same path as a .json file (user 2026-12-20).
async function copyTips(){const ok=await copyText(AI_GUIDE);toast(ok?'카드 만들기 부탁 글을 복사했어요. 2번 메시지에 같이 붙여넣으세요.':'복사하지 못했어요.')}
function aiJSON(text){text=String(text||'').trim();if(!text){toast('AI가 준 답을 붙여넣어 주세요.');return null}const r=answerJSON(text);if(!r.json){toast(r.cut?'AI 답의 JSON이 깨져 있어요. AI에게 “JSON만 다시 줘”라고 해 보세요.':'카드 JSON을 찾지 못했어요. AI 답 전체를 복사해서 붙여넣어 주세요.');return null}
 // checked before it is queued: a bad answer stays in the box instead of blocking the next one (2026-12-24)
 try{const o=JSON.parse(r.json);for(const d of Array.isArray(o?.decks)?o.decks:[o])M.parseImportJSON(o?.mediaLibrary?{mediaLibrary:o.mediaLibrary,cards:d.cards||[d]}:JSON.stringify(d.cards||d))}catch(err){toast(err.message);return null}return r}
async function takeAiAnswer(w,text){const r=aiJSON(text);if(!r)return;await attachWorkFiles(w,[new File([r.json],'AI 답.json',{type:'application/json'})]);if(r.note&&ctx.work===w)toast(r.note)}
// 새 덱 → 파일 첨부: a dialog with the file box and the AI steps, no trip through the deck editor (user 2026-12-20). A card file or a pasted
// AI answer becomes a deck right here (same path as dropping a file on the home screen); a PDF still needs the editor's review screen.
async function deckFromFile(){if(ctx.locked)return;let busy=false;
 const go=async run=>{if(busy)return;busy=true;try{if(await run()!==false&&dialog.open)dialog.close()}catch(err){fail(err)}finally{busy=false}};
 const take=files=>go(async()=>{const pdf=files.find(f=>/\.pdf$/i.test(f.name)),cards=files.filter(f=>CARD_FILE.test(f.name));
  if(pdf){dialog.close();await createDirect('deck');if(ctx.work)await attachWorkFiles(ctx.work,[pdf]);return}
  if(!cards.length){toast('PDF·JSON·ZIP·CSV·TSV 파일을 골라 주세요.');return false}return makeDecksFromFiles(cards)});
 await ask('AI로 카드 만들기','<p class="ai-intro">강의안을 AI에게 주면 카드를 대신 써 줘요. 아래 순서대로 하면 돼요.</p>'+aiSteps({named:true})+'<p class="share-section-label file-label">이미 파일이 있다면</p><label class="attach-drop" for="deckFile">'+icon('paperclip')+'<span>파일을 선택하거나 이곳에 끌어다 놓으세요<small>PDF · JSON · ZIP · CSV · TSV · 새 덱은 파일 이름으로, 수정본은 원래 덱에</small></span><input id="deckFile" type="file" multiple accept=".pdf,.json,.zip,.csv,.tsv,application/pdf" aria-label="카드 파일 선택"></label>',{info:true,onOpen:()=>{const body=$('#modalBody'),zone=body.querySelector('.attach-drop');body.classList.add('deck-file-body');
  body.querySelector('#deckFile').onchange=e=>{const f=[...e.target.files];if(f.length)take(f)};
  zone.ondragover=e=>{e.preventDefault();zone.classList.add('drop-target')};zone.ondragleave=()=>zone.classList.remove('drop-target');zone.ondrop=e=>{e.preventDefault();zone.classList.remove('drop-target');const f=[...e.dataTransfer.files];if(f.length)take(f)};
  const paste=text=>{const r=aiJSON(text);if(!r)return;const deckName=body.querySelector('#aiDeckName').value.trim()||'AI 카드';go(()=>makeDecksFromFiles([Object.assign(new File([r.json],deckName.replace(/[\\/]/g,' ')+'.json',{type:'application/json'}),{deckName})],r.note))};
  body.querySelector('[data-action="copy-ai-tips"]').onclick=copyTips;
  body.querySelector('[data-action="copy-ai-format"]').onclick=async()=>{const ok=await copyText(AI_FORMAT_PROMPT+AI_ASK);toast(ok?'AI에게 보낼 글을 복사했어요. AI 채팅에 붙여넣고 자료를 함께 올리세요.':'복사하지 못했어요.');if(ok)body.querySelector('.ai-step[data-step="1"]')?.classList.add('done')};
  body.querySelector('#aiPaste').addEventListener('paste',e=>{const t=e.clipboardData?.getData('text');if(!t)return;e.preventDefault();e.target.value=t;paste(t)});
  body.querySelector('[data-action="ai-paste-go"]').onclick=()=>paste(body.querySelector('#aiPaste').value)}})}
main.addEventListener('paste',e=>{if(e.target?.id!=='aiPaste'||!ctx.work)return;const t=e.clipboardData?.getData('text');if(!t)return;e.preventDefault();e.target.value=t;takeAiAnswer(ctx.work,t).catch(fail)});
main.addEventListener('paste',e=>{if(ctx.route==='editor')editorPaste(active(),e).catch(fail);else if(ctx.route==='bulk'||ctx.route==='deck'&&ctx.work?.inlineBulk&&e.target.dataset.row!==undefined){bulkPaste(active(),e);ctx.work?.persistDrafts().catch(fail)}});
for(const type of ['copy','cut'])main.addEventListener(type,e=>{if(ctx.route==='editor')editorCopy(e)});
let navigatingMenu=false;
async function navigateMenu(r){
 if(ctx.locked||navigatingMenu||ctx.session?.busy&&ctx.route==='study')return;
 navigatingMenu=true;pendingActions++;const kept=searchBack,at=ctx.route;searchBack=null;
 try{
  const key=accountKey,session=ctx.session,from=ctx.route,want=r==='shared'?'shared':r==='home'?'mine':null;if(want)r='home'; // 공유 드라이브 is 홈 showing the other drive
  const spot=()=>{const sp=homeSpots[want];ctx.drive=want;ctx.folderId=sp&&(sp.folder===null||ctx.state.folders.some(f=>f.id===sp.folder&&!!f.shared===(want==='shared')))?sp.folder:null;if(want==='shared'&&(!ctx.sharedAt||Date.now()-ctx.sharedAt>60000))setTimeout(()=>loadShared(),0)};
  // 홈 (sidebar) / the logo pressed on 홈 itself: out of the folder, or to the top (user 2026-12-11)
  if(from==='home'&&r==='home'){setSidebar(false);if(curDrive()!==want){homeSpots[curDrive()]={folder:ctx.folderId,y:drawerY??window.scrollY};spot();route('home');return}if(ctx.folderId){ctx.folderId=null;route('home')}else window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return}
  // 설정·휴지통·즐겨찾기·임시 저장 only pause the card; anywhere else ends a folder / 즐겨찾기 session, whose answers are not saved
  if((from==='study'||session&&ctx.suspendedStudy===session)&&!['settings','trash','favorites','drafts','timer','reports'].includes(r)&&!(want==='mine'&&from!=='study')&&!await leaveExam(ctx))return;
  if(from==='study'){forgetStudy();pauseStudy(ctx,{later:300}).catch(e=>{fail(e);if(ctx.route==='home'&&key===accountKey)draw()})} /* the page opens at once and the place is saved behind it */
  if(!await leaveWorkshop()||key!==accountKey||ctx.locked)return;
  // Saving the deck on the way out lands on home first; keep going to the page that was picked.
  if(ctx.route!==from&&!(workRoutes.includes(from)&&ctx.route==='home'))return;
  // Leaving a study card for 설정 / 휴지통 / 즐겨찾기 / 임시 저장 only pauses it: 홈 (or the logo) from there brings the card back (user 2026-12-12 '옛날에 고쳐놓은 거 다시').
  if(r!=='home'&&from==='study'&&session&&ctx.session===session)ctx.suspendedStudy=session;
  if(want==='mine'&&from!=='study'&&session&&ctx.suspendedStudy===session&&ctx.session===session){session.clock=session.complete?0:Date.now();route('study');return}
  // Back to 홈 from anywhere (설정·즐겨찾기·임시 저장·휴지통·학습·덱 편집…): the folder and scroll position it was left at, untouched (user 2026-12-12 '전부 그대로').
  // Only 홈/logo pressed while already on 홈 goes to the top level (above).
  if(r==='home')spot();
  route(r);
 }finally{if(ctx.route===at)searchBack=kept;navigatingMenu=false;pendingActions--;touchUI()}
}
$('#nav').addEventListener('click',e=>{const b=e.target.closest('[data-nav]');if(b)navigateMenu(b.dataset.nav).catch(fail)});
// a menu or header button clicked with the mouse lets go of focus, so a later key press doesn't draw a focus ring around it (2026-12-20 cleanup)
document.addEventListener('click',e=>{if(!e.detail)return;const b=e.target.closest?.('button');if(b&&b.closest('#sidebar,header'))setTimeout(()=>{if(document.activeElement===b)b.blur()},0)});
$('#brand').onclick=()=>navigateMenu('home').catch(fail);$('#menu').onclick=()=>{if(!ctx.locked)setSidebar(!$('#sidebar').classList.contains('open'))};
// 컴퓨터: 왼쪽 메뉴 숨기기/보이기 (user 2026-12-15), kept per device
const sideHidden=h=>{document.documentElement.classList.toggle('side-hidden',h);$('#sideToggle').setAttribute('aria-pressed',String(h));$('#sideToggle').setAttribute('aria-label',h?'왼쪽 메뉴 보이기':'왼쪽 메뉴 숨기기')};try{sideHidden(!!localStorage.getItem('dc-side-hidden'))}catch{}
// Tiles in a grid change their number per line with the width: resized frame by frame they hopped between lines. There the page takes its final width at once and the tiles glide
// from their old places, while the menu is uncovered/covered at the same pace. Elsewhere the width moves smoothly; only the side margins (a window a little over 1400px) are eased along, as they used to vanish at once.
function moveSide(h){const shell=$('#shell'),sb=$('#sidebar');if(ctx.route==='study'||innerWidth<=850||matchMedia('(prefers-reduced-motion: reduce)').matches){sideHidden(h);return}
 const grid=ctx.route==='home'&&main.querySelector('.foldergrid:not(.library-list),.deckgrid:not(.library-list)'),els=grid?[...main.querySelectorAll(TILES+',.home-heading>*,.toolbar>*,.selectionbar>*,.recent-study,.drive-section-head')].filter(e=>!e.querySelector('.recent-study')):[],from=els.map(e=>e.getBoundingClientRect()),w=sb.offsetWidth,margin=()=>shell.getBoundingClientRect().right-main.getBoundingClientRect().right,m0=margin();
 for(const a of main.getAnimations())if(a.id==='side-margin')a.cancel();shell.style.transition='none';sideHidden(h);const m1=margin();
 if(!grid){sideHidden(!h);shell.offsetWidth;shell.style.transition='';sideHidden(h);if(Math.abs(m0-m1)>1){const f=m=>({marginLeft:m+'px',marginRight:m+'px',maxWidth:'none',width:'auto'});main.animate([f(m0),f(m1)],{id:'side-margin',duration:260,easing:'cubic-bezier(.2,.8,.2,1)'})}return}
 cancelViewMotion();const to=els.map(e=>e.getBoundingClientRect());shell.style.transition='';
 els.forEach((e,i)=>{const a=from[i],b=to[i],dx=a.left-b.left,dy=a.top-b.top;if(!b.width||Math.max(a.bottom,b.bottom)<0||Math.min(a.top,b.top)>innerHeight+80||Math.abs(dx)<1&&Math.abs(dy)<1)return;const wide=e.matches('.recent-study');motion(e,[{transform:'translate('+dx+'px,'+dy+'px)',...(wide&&{width:a.width+'px'})},{transform:'none',...(wide&&{width:b.width+'px'})}],'side-grid',260)});
 if(h)sb.style.width=w+'px';const a=sb.animate([{clipPath:h?'inset(0 0 0 0)':'inset(0 100% 0 0)'},{clipPath:h?'inset(0 100% 0 0)':'inset(0 0 0 0)'}],{duration:260,easing:'cubic-bezier(.2,.75,.25,1)'});const done=()=>{sb.style.width=''};if(h)a.finished.then(done,done)}
$('#sideToggle').onclick=()=>{const h=!document.documentElement.classList.contains('side-hidden'),sb=$('#sidebar'),html=document.documentElement;if(!h&&sb.dataset.inner)sb.style.setProperty('--side-inner',sb.dataset.inner);else if(h){const cs=getComputedStyle(sb),w=sb.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);if(w>40){sb.dataset.inner=w+'px';sb.style.setProperty('--side-inner',w+'px')}} /* the menu keeps its width while the column opens/closes — its text used to re-wrap and rush left (user 2026-12-19) */html.classList.add('side-moving');clearTimeout(sb._mv);sb._mv=setTimeout(()=>html.classList.remove('side-moving'),340);moveSide(h);try{localStorage.setItem('dc-side-hidden',h?'1':'')}catch{}if(ctx.route==='study')setTimeout(()=>draw(),290)};$('#theme').onclick=()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark').catch(fail);$('#guide').onclick=()=>{if(ctx.startTour)ctx.startTour().catch(fail);else guide()};

// Phones: locking the page for the drawer (overflow:hidden) let the browser move the scroll (600 → 202 → 0, 2026-12-12 '홈 스크롤 그대로') —
// remember where the page was when the drawer opens and put it back when it closes; route() records this, not the moved value, as the 홈 position.
let drawerY=null;
function setSidebar(open){const el=$('#sidebar'),was=el.classList.contains('open');if(open&&!was)drawerY=window.scrollY;if(open)sizeDrawer();el.classList.toggle('open',open);$('#menu').setAttribute('aria-expanded',String(open));$('#sidebarShade').hidden=!open;document.body.classList.toggle('drawer-open',open&&matchMedia('(max-width:850px)').matches);if(open&&drawerY!=null&&window.scrollY!==drawerY)window.scrollTo(0,drawerY);if(!open&&was&&drawerY!=null){const y=drawerY;drawerY=null;if(window.scrollY!==y)window.scrollTo(0,y)}else if(!open)drawerY=null}
$('#sidebarShade').onclick=()=>setSidebar(false);
document.addEventListener('touchmove',e=>{if(!document.body.classList.contains('drawer-open'))return;const sb=$('#sidebar');if(e.target.closest?.('#sidebar')&&sb.scrollHeight>sb.clientHeight+1)return;if(e.cancelable)e.preventDefault()},{passive:false}); // phone drawer: the page behind must not scroll (overflow:hidden on html made iOS drop the sticky header)
window.addEventListener('wheel',e=>{if(document.body.classList.contains('drawer-open')&&!e.target.closest?.('#sidebar'))e.preventDefault()},{passive:false});
matchMedia('(max-width:850px)').addEventListener?.('change',()=>setSidebar(false));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#sidebar').classList.contains('open')&&!dialog.open){setSidebar(false);$('#menu').focus()}});
const header=$('header');
function sizeDrawer(){const root=document.documentElement,rect=header.getBoundingClientRect(),strip=$('#seatBar')?.offsetHeight||0,v=window.visualViewport,top=Math.max(0,rect.bottom)+strip,bottom=v?v.offsetTop+v.height:innerHeight,set=(k,val)=>{if(root.style.getPropertyValue(k)!==val)root.style.setProperty(k,val)};set('--seat-top',rect.height+'px');set('--header-h',rect.height+strip+'px');set('--drawer-top',top+'px');set('--drawer-height',Math.max(0,bottom-top)+'px')} // only real changes: the keyboard scrolling the visual viewport fires this every frame
if('ResizeObserver' in window)new ResizeObserver(sizeDrawer).observe(header);
window.addEventListener('resize',sizeDrawer);window.addEventListener('resize',()=>{clearTimeout(window.__clampT);window.__clampT=setTimeout(markClampedDescriptions,150)});window.visualViewport?.addEventListener('resize',sizeDrawer);window.visualViewport?.addEventListener('scroll',sizeDrawer);sizeDrawer();
// Shared drive: read the server copy and refresh this account's read-only mirror (personal study data is kept).
async function loadShared({quiet=true}={}){const drive=ctx.sharedDrive;reportsSoon();if(!drive||ctx.sandbox||ctx.sharedLoading||ctx.sharedPending||quiet&&Date.now()<(ctx.quotaUntil||0))return;ctx.sharedLoading=true;if(ctx.route==='home'&&ctx.drive==='shared')draw();
 try{// nothing new on the server and this account already mirrors that save: skip the download (one small read instead of the whole drive)
  if(!drive.isAdmin&&ctx.state.settings.sharedMirrorV===2&&Number.isInteger(ctx.state.settings.sharedRevision)&&drive.head){const rev=await drive.head();if(drive!==ctx.sharedDrive)return;if(rev===ctx.state.settings.sharedRevision){ctx.sharedAt=Date.now();ctx.sharedError='';if(!quiet)toast('공유 드라이브가 이미 최신이에요.');return}}
  const r=await drive.read({local:ctx.state});if(drive!==ctx.sharedDrive)return;ctx.sharedBase={revision:r.revision,manifest:r.manifest};
  const mirrored=ctx.state.settings.sharedMirrorV===2&&ctx.state.settings.sharedRevision===r.revision&&ctx.state.decks.filter(d=>d.shared).length===r.state.decks.length;
  if(!mirrored)await mutate(s=>{M.applySharedMirror(s,r.state);s.settings.sharedRevision=r.revision;s.settings.sharedMirrorV=2},{allowShared:true,render:false,mirror:!drive.isAdmin});
  ctx.sharedAt=Date.now();ctx.sharedError='';if(!quiet)toast('공유 드라이브를 새로 불러왔어요.')}
 catch(e){ctx.sharedError=e.message||'불러오기 실패';console.warn('shared drive',e);if(!quiet)toast('공유 드라이브를 불러오지 못했어요: '+ctx.sharedError)}
 finally{ctx.sharedLoading=false;if(ctx.route==='home')draw()}}
// Admin edits shared-drive items in place (deck edit, card edit/delete, names): the mirror is the truth and is written to the server
// right after each change, one write at a time; while a write is pending, refreshing the mirror from the server is skipped so the edit isn't undone.
// Local/preview only (never on the production hosts): lets tests plug in an in-memory shared drive to exercise the admin path.
if(!['f-flash.web.app','f-flash.firebaseapp.com','daily-cards-8fe0b.web.app','daily-cards-8fe0b.firebaseapp.com'].includes(location.hostname))window.__dcWaitSim={lock(v){accountHooks.lock(v)},replace(s){accountHooks.replaceRemote(s)},sync(on){ctx.sync=on?(ctx.sync||{changed(){},async persistLocal(){}}):null}};window.__dcBootSim={ // tests: play the account's boot (the preview host has no sign-in)
 start(state,key='v2:sim'){ctx.ready=false;ctx.locked=true;main.setAttribute('aria-busy','true');main.innerHTML='<section class="boot-state panel" role="status"><h2>학습 자료를 불러오는 중</h2><p class="muted">클라우드의 최신 기록을 받아오고 있어요.</p></section>';accountHooks.bootLocal(key,state)},
 early(key){this.start({decks:null},key);bootLocal=null;try{localStorage.setItem(LAST_ACCOUNT,key)}catch{}earlyBootOffer()},watch(){bootWatch()},
 progress(p){const box=bootNode||main.querySelector('.boot-state');let b=box.querySelector('.boot-pct');if(!b){box.insertAdjacentHTML('beforeend','<div class="boot-bar"><i></i></div><b class="boot-pct">0%</b>');b=box.querySelector('.boot-pct')}b.textContent=p+'%';const i=box.querySelector('.boot-bar>i');if(i)i.style.width=p+'%'},
 async finish(state,key='v2:sim'){await accountHooks.setAccount(key,state);accountHooks.lock(false)}};
if(!['f-flash.web.app','f-flash.firebaseapp.com','daily-cards-8fe0b.web.app','daily-cards-8fe0b.firebaseapp.com'].includes(location.hostname)){window.__dcCanSync=o=>ctx.canApplyRemote(o);window.__dcPhotos=photos}if(!['f-flash.web.app','f-flash.firebaseapp.com','daily-cards-8fe0b.web.app','daily-cards-8fe0b.firebaseapp.com'].includes(location.hostname))window.__dcUseSharedDrive=drive=>{ctx.sharedDrive=drive;ctx.sharedAt=0;return loadShared()};
let sharedPush=Promise.resolve(),sharedQueued=false;
// what the drive says while it writes → the card (upload-card.mjs)
const sharedSteps=run=>({onProgress(p){if(p.photos)run.photo(p.done,p.total,p.key);else if(p.bytes)run.sent(p.done,p.total);else if(p.finish)run.at(96,'마무리하는 중')}});
// How many shared folders/decks/cards a state holds: an admin edit that only takes things away is reported as 삭제, not 저장 (user 2026-12-18).
function sharedCount(st){const decks=new Set(st.decks.filter(d=>d.shared).map(d=>d.id));return st.folders.filter(f=>f.shared).length+decks.size+st.cards.filter(c=>decks.has(c.deckId)).length}
let sharedKind='';
function pushShared(kind=''){if(sharedQueued){if(kind!=='delete')sharedKind='';return}sharedKind=kind;sharedQueued=true;ctx.sharedPending=true;
 let run=null;sharedPush=sharedPush.catch(()=>{}).then(async()=>{sharedQueued=false;const del=sharedKind==='delete';const drive=ctx.sharedDrive;if(!drive?.isAdmin)return;run=uploadCard(del?'공유 드라이브에서 삭제하는 중':'공유 드라이브에 저장하는 중',del?'del':'save');const base=await drive.read();run.at(4);const next=M.mirrorToShared(structuredClone(base.state),ctx.state);run.what(M.sharedDiff(base.state,next));const r=await drive.write(next,base,sharedSteps(run));ctx.sharedBase={revision:r.revision,manifest:r.manifest};ctx.sharedAt=Date.now();await mutate(s=>{s.settings.sharedRevision=r.revision},{allowShared:true,render:false,mirror:true});run.end();toast(del?'공유 드라이브에서 삭제했어요.':'공유 드라이브에 저장했어요.')})
  .catch(e=>{console.warn('shared push',e);run?.fail((e?.message||e)+' 이 기기에는 남아 있어요. 다시 수정하면 다시 저장해요.');toast('공유 드라이브 저장 실패: '+(e?.message||e)+' · 이 기기에는 남아 있어요. 다시 수정하면 다시 저장해요.')}).finally(()=>{if(!sharedQueued)ctx.sharedPending=false})}
// Admin only: always edit the latest server copy, then publish it and refresh the mirror.
async function sharedWrite(change,message,title='공유 드라이브에 저장하는 중',kind='save'){const drive=ctx.sharedDrive;if(!drive?.isAdmin)throw Error('공유 드라이브는 관리자만 수정할 수 있어요.');if(ctx.sharedPending)await sharedPush.catch(()=>{}); /* an edit still on its way goes first, or it would bring back what is taken down now */if(uploading())throw Error('아직 올리는 중이에요. 끝난 뒤에 다시 해 주세요.');
 const run=uploadCard(title,kind);try{const base=await drive.read();run.at(4);const next=structuredClone(base.state);change(next);run.what(M.sharedDiff(base.state,next));await drive.write(next,base,sharedSteps(run));run.at(98,'화면을 새로 맞추는 중');ctx.sharedAt=0;await loadShared();run.end();if(message)toast(message)}catch(e){run.fail(e?.message||'인터넷 연결을 확인하고 다시 해 주세요.');throw e}}
// Deck editing: the title bar, the tools row and (in select mode) the selection bar stay stacked at the top while scrolling.
let workshopSticky;
// Toolbars marked .sticky-tools (home/folder sort·layout·select, selection bars, search filters, favorites, trash, drafts, PDF review, card writing, batch results)
// stay under the header while the page scrolls; several in one block stack under each other. A soft shadow shows once one is stuck.
let stickyScroll=null;
// List rows show one line of description; the full text drops down on hover only when it is actually cut off.
// How many lines a description really takes (clamp and reserved height taken off while measuring).
function descLines(d){const st=d.style,keep=[st.webkitLineClamp,st.minHeight,st.maxHeight];st.webkitLineClamp='unset';st.minHeight='0';st.maxHeight='none';const h=d.scrollHeight,lh=parseFloat(getComputedStyle(d).lineHeight)||16;st.webkitLineClamp=keep[0];st.minHeight=keep[1];st.maxHeight=keep[2];return Math.max(1,Math.round(h/lh))}
const markClamped=(d,lines=descLines(d))=>{const list=d.closest('.deckgrid'),max=list?.classList.contains('library-list')&&!list.classList.contains('desc-two')?1:2;d.classList.toggle('is-clamped',lines>max)};
// While a page scrolls, rows slide by under a still pointer and each one began its slow colour change: several full rows were painted again on every frame and
// one frame in six was dropped (user 2026-12-27 '자잘한 렉'). The change is instant until the scrolling rests; a row pointed at with a moving mouse fades as before.
let scrollRest=0;addEventListener('scroll',e=>{if(innerWidth<=850||e.target!==document&&!main.contains(e.target))return;if(scrollRest)clearTimeout(scrollRest);else main.classList.add('on-the-move');scrollRest=setTimeout(()=>{scrollRest=0;main.classList.remove('on-the-move')},160)},{capture:true,passive:true});
// Phone 三: the row's icons open as a vertical menu right under the 三 button (2026-12-12 '세줄 이모티콘 밑에 세로로'). The menu holds copies of the row's own
// buttons (same data-action / data-id), so every action works as before; it closes on a tap elsewhere or on scroll.
function tileMenu(t){main.querySelector('.tile-pop')?.remove();if(!t)return;const more=t.querySelector('.tile-more');if(!more||!more.offsetParent)return;
 const items=t.classList.contains('unified-tools')?[...t.querySelectorAll(':scope>[data-action="ai-fix"],:scope>[data-action="copy-ai-format"],:scope>[data-action="select-mode"],:scope>[data-action="work-export"]')]:t.classList.contains('cardrow')?[...t.querySelectorAll('.ops button')]:t.classList.contains('decktile')?[...t.querySelectorAll('.tilehead>button')].filter(b=>!b.matches('.tile-more,.grip')&&!b.offsetParent):[...t.querySelectorAll(':scope>button')].filter(b=>!b.matches('.tile-more,.grip,.folder-open,.folder-study,.folder-missed')&&!b.offsetParent); /* what the box shows already (☆ on a wide screen, 복사 of a shared one) is not said twice */
 if(!items.length)return;const pop=document.createElement('div');pop.className='tile-pop';pop.setAttribute('role','menu');
 for(const b of items){const c=b.cloneNode(true);c.removeAttribute('id');c.classList.add('pop-item');c.setAttribute('role','menuitem');if(!b.textContent.trim()){const l=document.createElement('span');l.className='pop-label';l.textContent=b.dataset.tray||(b.getAttribute('aria-label')||b.title||'').split(' — ')[0].split(' (')[0].trim();c.append(l)}pop.append(c)}
 main.append(pop);const r=more.getBoundingClientRect(),h=pop.offsetHeight,below=r.bottom+6+h<=innerHeight-8;pop.style.top=(below?r.bottom+6:Math.max(8,r.top-6-h))+'px';pop.style.right=Math.max(8,document.documentElement.clientWidth-r.right)+'px';pop.classList.toggle('up',!below)}
function closeTileMenu(){const pop=main.querySelector('.tile-pop');if(!pop&&!ctx.moreOpen)return;pop?.remove();for(const o of main.querySelectorAll('.more-open')){o.classList.remove('more-open');o.querySelector('.tile-more')?.setAttribute('aria-expanded','false')}ctx.moreOpen=null}
document.addEventListener('pointerdown',e=>{if(main.querySelector('.tile-pop')&&!e.target.closest?.('.tile-pop,.tile-more'))closeTileMenu()},true);
// html.by-tab: moving with the Tab key — draws the focus ring where the browser cannot tell a click from the keyboard
addEventListener('keydown',e=>{if(e.key==='Tab')document.documentElement.classList.add('by-tab')},true);addEventListener('pointerdown',()=>document.documentElement.classList.remove('by-tab'),true);
// Esc also hands the keyboard back to the row's 三 (the opened icons are about to hide)
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const row=!dialog.open&&main.querySelector('.more-open'),at=document.activeElement;if(row&&(!at||at===document.body||row.contains(at)&&!typedIn(at)||at.closest('.tile-pop,.color-pop')))row.querySelector('.tile-more')?.focus({preventScroll:true});if(main.querySelector('.tile-pop'))closeTileMenu()});
// a study shortcut pressed while the menu or header button that was clicked last still has focus drew a focus ring around it (2026-12-20 cleanup): let go of that focus first
document.addEventListener('keydown',e=>{const a=document.activeElement;if(e.key.length===1&&e.key!==' '&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&ctx.route==='study'&&a&&a!==document.body&&a.closest?.('#sidebar,header')&&!a.matches('input,textarea,select,[contenteditable]'))a.blur()},true);addEventListener('resize',()=>{if(main.querySelector('.tile-pop'))closeTileMenu()});
addEventListener('scroll',e=>{if(main.querySelector('.tile-pop')&&!e.target?.closest?.('.tile-pop'))closeTileMenu()},{capture:true,passive:true});
main.addEventListener('click',e=>{if(e.target.closest('.tile-pop [data-action]'))setTimeout(()=>{const p=main.querySelector('.tile-pop');if(p&&!['star'].includes(e.target.closest('[data-action]')?.dataset.action))closeTileMenu()},0)});
// Press and hold a deck or folder in the library (it lifts), then let go: selection mode starts with that one already picked
// (user 2026-12-13 '덱을 꾹 누르면 바로 선택'). Moving after the lift drags it instead — drag.mjs watches the press.
ctx.holdSelect=t=>{if(!t?.isConnected||ctx.selectMode||ctx.route!=='home')return;const key=t.dataset.itemKind+':'+t.dataset.itemId;ctx.selectMode=true;ctx.stepKey=null;ctx.selected.clear();ctx.selected.add(key);getSelection()?.removeAllRanges();draw();
 if(!main.querySelector('input[data-select][data-id="'+CSS.escape(t.dataset.itemId)+'"]')){ctx.selected.delete(key);draw()}};
{ main.addEventListener('contextmenu',e=>{if(e.target.closest('.decktile,.foldertile')&&!e.target.closest('input,textarea,[contenteditable="true"],[contenteditable="plaintext-only"]'))e.preventDefault()});}
// All descriptions are measured in one layout: unclamp them all, read them all, put them back (one at a time forced a full layout per deck — 34 decks, 34 layouts on every folder open; 2026-12-18 '폴더 들어갈 때 렉').
// What was measured at the same width is remembered, so a page drawn again is not laid out a second time without the clamp (2026-12-28 '렉').
const descSeen=new Map();
function descLinesAll(ds){const list=ds[0]?.closest('.deckgrid'),w=list?.clientWidth,face=innerWidth+'|'+w+'|'+ctx.route+(ctx.selectMode?'s':'')+'|'+(document.fonts?.status||'')+'|'+list?.className.replace(/\s*\bdesc-two\b/,'')+'|',keys=ds.map(d=>{const t=d.textContent;return !t.trim()?'':w?face+t:null}),todo=ds.filter((_,i)=>keys[i]===null||keys[i]&&!descSeen.has(keys[i]));
 if(todo.length){if(descSeen.size>3000)descSeen.clear();const got=measureLines(todo),at=new Map(todo.map((d,i)=>[d,got[i]]));return ds.map((d,i)=>{if(!at.has(d))return keys[i]?descSeen.get(keys[i])||1:1;if(keys[i])descSeen.set(keys[i],at.get(d));return at.get(d)})}
 return keys.map(k=>k?descSeen.get(k):1)}
function measureLines(ds){const keep=ds.map(d=>{const st=d.style,k=[st.webkitLineClamp,st.minHeight,st.maxHeight];st.webkitLineClamp='unset';st.minHeight='0';st.maxHeight='none';return k});const lines=ds.map(d=>Math.max(1,Math.round(d.scrollHeight/(parseFloat(getComputedStyle(d).lineHeight)||16))));ds.forEach((d,i)=>{const st=d.style;[st.webkitLineClamp,st.minHeight,st.maxHeight]=keep[i]});return lines}
// 홈·타이머의 목록 줄은 화면에 보이는 것만 그 자리에서 계산한다 (2026-12-28 '렉', style.css content-visibility): with 30 decks half of every press on 홈 went into rows nobody sees.
// Each row is given the height it had when it was last drawn, so a page drawn again while scrolled down stays exactly where it was.
const rowHeights=new Map(),LIST_ROWS='.library-list>:is(.decktile,.foldertile),.shelf-open .cardrow',rowUsual=new Map();
// asking a phone for innerWidth lays the whole page out first: it is kept from the last resize
let winWide=innerWidth;addEventListener('resize',()=>{winWide=innerWidth});
const heightKind=t=>winWide+'|'+ctx.route+'|'+(t.parentElement.className.replace(/\s*\bdesc-two\b/,'')+(t.parentElement.dataset.group||''))+(t.matches('.cardrow')?t.closest('.work-split').style.getPropertyValue('--shelf-ratio'):'')+(t.querySelector(':scope>input[data-select],:scope>.tilehead>input[data-select]')?'s':'')+'|';
function noteRowHeights(){if(!['home','timer','deck'].includes(document.body.dataset.route))return;const list=main.querySelectorAll(LIST_ROWS);if(!list.length)return;const moving=new Set(main.getAnimations({subtree:true}).map(a=>a.effect?.target));for(const t of list){if(!t._hk||t.matches('.more-open,.study-open,.swiping,.tray-closing')||moving.has(t))continue;
  if(t.checkVisibility&&![...t.children].some(e=>e.checkVisibility({contentVisibilityAuto:true})))continue; /* never on the screen: its height is only the one it was given */const h=t.getBoundingClientRect().height;if(h){rowHeights.set(t._hk+rowKey(t),h);rowUsual.set(t._hk,h)}}if(rowHeights.size>4000)rowHeights.clear()}
function giveRowHeights(again=false){let guess=false;const put=[];for(const t of main.querySelectorAll(LIST_ROWS)){t._hk||=heightKind(t);let h=rowHeights.get(t._hk+rowKey(t))||rowUsual.get(t._hk);if(!h){guess=true;if(again)continue;h=rowUsual.get(t._hk.replace(/s\|$/,'|'))}const c=getComputedStyle(t),edge=['paddingTop','paddingBottom','borderTopWidth','borderBottomWidth'].reduce((n,k)=>n+(parseFloat(c[k])||0),0);put.push([t,'auto '+Math.max(1,(h||68)-edge)+'px'])}
 for(const [t,v] of put)t.style.containIntrinsicSize=v; /* all read first, then all written: one after the other made every row's look be worked out as many times as there are rows */
 if(guess&&!again)requestAnimationFrame(()=>requestAnimationFrame(()=>{noteRowHeights();giveRowHeights(true)}))} // the first time: the rows on the screen tell how high the others are
function markClampedDescriptions(){for(const list of main.querySelectorAll('.deckgrid')){const ds=[...list.querySelectorAll('.deck-description:not(.description-input)')],lines=descLinesAll(ds);list.classList.toggle('desc-two',lines.some(n=>n>=2)); /* boxes too: one two-line description keeps two lines in every box, so their icon rows line up */ds.forEach((d,k)=>{markClamped(d,lines[k]);d._wide=undefined})}} /* its width is read when the pointer comes to it: reading all of them made the browser lay out the rows it had put off */
main.addEventListener('pointerover',e=>{const d=e.target.closest?.('.deckgrid .deck-description:not(.description-input)');if(d&&d._wide!==d.clientWidth){markClamped(d);d._wide=d.clientWidth}}); // measured when it was drawn: only a new width can change it (measuring laid the whole page out again under the pointer)
function bindStickyTools(){const bars=[...main.querySelectorAll('.sticky-tools')];if(!bars.length)return;
 const place=()=>{let prev=null,off=0;for(const b of bars){if(prev&&prev.parentElement===b.parentElement&&b.offsetParent)off+=prev.offsetHeight;else off=0;b.style.setProperty('--stick-off',off+'px');prev=b}};place();
 const mark=()=>{const h=parseFloat(document.documentElement.style.getPropertyValue('--header-h'))||0;for(const b of main.querySelectorAll('.sticky-tools'))b.classList.toggle('stuck',scrollY>0&&b.getBoundingClientRect().top<=h+(parseFloat(b.style.getPropertyValue('--stick-off'))||0)+.5)};mark();
 if(!stickyScroll){let due=false;stickyScroll=()=>{if(due)return;due=true;requestAnimationFrame(()=>{due=false;mark()})};addEventListener("scroll",stickyScroll,{passive:true})}} /* once a frame, however many scroll events it brings */
function bindWorkshopSticky(){workshopSticky?.disconnect();workshopSticky=null;const ws=main.querySelector('.workshop'),head=ws?.querySelector('.workshop-head'),tools=ws?.querySelector('.unified-tools');if(!ws||!head||!tools)return;
 // kept on the page itself, so a redraw finds them already there: every part of the page inherits them, and writing one made all of it be worked out again, twice at every draw (2026-12-28 '렉')
 const set=()=>{const h=[['--ws-head-h',head.getBoundingClientRect().height+'px'],['--ws-tools-h',tools.getBoundingClientRect().height+'px']];for(const [k,v] of h)if(main.style.getPropertyValue(k)!==v)main.style.setProperty(k,v)};set();
 if('ResizeObserver' in window){workshopSticky=new ResizeObserver(set);workshopSticky.observe(head);workshopSticky.observe(tools)}}
let creatingDirect=false;
// 새 덱 opens a light menu under the button: 파일 첨부 / 직접 만들기 (user 2026-12-20). It lives in the DOM only — any redraw drops it.
function closeDeckMenu(){const m=main.querySelector('.deck-menu');if(!m)return;main.querySelector('#newDeck')?.setAttribute('aria-expanded','false');m.classList.add('closing');setTimeout(()=>m.remove(),140)}
// 학습 방식 (2026-12-20, joined into one row 2026-12-23): ▶ 이어서·↺ 처음부터·오답 복습 study the cards as made; 객관식으로 · 주관식으로 · 실루엣으로 continue the same study in that form.
// Only the deck's own studySettings change (answerMode · silhouette · choiceCount), and only when they differ.
async function studyAs(id,as,count){const x=ctx.state.decks.find(v=>v.id===id);if(!x)return;const p={...(x.studySettings||{})},before=JSON.stringify(p);
 if(as==='mcq'||as==='text')p.answerMode=as;else delete p.answerMode;if(as==='silhouette')p.silhouette=true;else delete p.silhouette;if(as==='mcq'&&count>=2&&count<=30)p.choiceCount=count;
 if(JSON.stringify(p)!==before)await ctx.mutate(state=>{const y=state.decks.find(v=>v.id===id);if(y)y.studySettings=p},{render:false})}
// 학습 시작 두 단계 (library-ui `studyGo`): 이어서 · 처음부터 · 오답 중 누른 칸만 남고 그 오른쪽으로 방식 칸(원본 · 객관식 · 주관식)이 미끄러져 나온다.
// 누른 칸을 다시 누르거나 · Esc · 그 덱 밖을 누르면 접힌다. Widths are measured before and after and played between (width:auto does not animate).
function setStep(go,mode,quick=false){const t=go.closest('.decktile');if(!t)return;closeMcqPick();const els=[...go.querySelectorAll('.study-what,.study-how')],inn=go.querySelector('.study-how-in'),P=['paddingLeft','paddingRight','marginLeft','marginRight','borderLeftWidth','borderRightWidth','opacity'];
 const snap=()=>els.map(e=>{const c=getComputedStyle(e),o={width:e.getBoundingClientRect().width+'px'};for(const p of P)o[p]=c[p];return o}),was=snap(),w0=inn?.getBoundingClientRect().width||0;
 for(const e of [...els,inn])e?.getAnimations().forEach(x=>x.cancel());
 go.dataset.step=mode;go.classList.toggle('is-stepped',!!mode);for(const w of go.querySelectorAll('.study-what')){const on=!!mode&&w.dataset.mode===mode;w.classList.toggle('is-picked',on);w.setAttribute('aria-expanded',String(on))}
 for(const m of go.querySelectorAll('.study-mode'))m.dataset.mode=mode||'continue';if(mode)go.querySelector('.study-what.is-picked')?.after(go.querySelector('.study-how')||''); /* they slide out of the pressed button — and back into it */
 if(mode){ctx.stepKey=rowKey(t);ctx.stepMode=mode}else if(ctx.stepKey===rowKey(t))ctx.stepKey=null;
 if(quick||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const now=snap(),w1=inn?.getBoundingClientRect().width||0,o={duration:220,easing:'cubic-bezier(.2,.8,.2,1)'},hold={flex:'0 0 auto',minWidth:'0px',overflow:'hidden',visibility:'visible'};
 els.forEach((e,i)=>{if(Math.abs(parseFloat(was[i].width)-parseFloat(now[i].width))<.5&&was[i].opacity===now[i].opacity)return;e.animate(now[i].opacity==='0'?[{...was[i],...hold},{opacity:0,offset:.55},{...now[i],...hold}]:[{...was[i],...hold},{...now[i],...hold}],o)});
 if(inn){const w=Math.max(w0,w1)+'px';inn.animate([{width:w,minWidth:w},{width:w,minWidth:w}],o)}} // the 방식 칸 keep their full size and are uncovered, not squeezed
function stepStudy(b,keyed=false){const go=b.closest('.study-go');if(!go)return;const mode=go.dataset.step===b.dataset.mode?'':b.dataset.mode;for(const g of main.querySelectorAll('.study-go.is-stepped'))if(g!==go)setStep(g,'');setStep(go,mode);
 if(keyed)(mode?go.querySelector('.study-mode.on')||go.querySelector('.study-mode'):b)?.focus({preventScroll:true})}
document.addEventListener('pointerdown',e=>{for(const g of main.querySelectorAll('.study-go.is-stepped')){const t=g.closest('.decktile');if(t&&!t.contains(e.target)&&!e.target.closest?.('.mcq-pick,#tour,dialog'))setStep(g,'')}},true);
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||e.defaultPrevented||ctx.dragActive||ctx.route==='study'||document.querySelector('.mcq-pick,#modal[open],dialog[open]'))return; // the choice-count box closes first (it is still there, fading, on the press that closed it)
 const go=e.target.closest?.('.study-go.is-stepped')||((e.target===document.body||e.target===document.documentElement)&&main.querySelector('.study-go.is-stepped'));if(!go)return;e.preventDefault();e.stopPropagation();const p=go.querySelector('.study-what.is-picked'),inside=go.contains(document.activeElement);setStep(go,'');if(inside)p?.focus({preventScroll:true})});
// Start a deck study in a way (as: undefined = the deck's own, '' = 원본, mcq · text · silhouette). The way is a deck setting, so it is saved first — but a start that
// does not happen (취소 on '풀던 학습이 있어요', an exam waiting on another page) puts the setting back, and the open step stays for another choice.
async function startAs(id,as,count,mode){await landed();const x=ctx.state.decks.find(v=>v.id===id),was=x?.studySettings?structuredClone(x.studySettings):null,had=!!x?.studySettings,old=ctx.session,from=ctx.route;
 if(as!==undefined)await studyAs(id,as,count).catch(e=>{if(!noSpace(e))throw e});
 await openStudy(()=>startDeckStudy(ctx,id,mode));
 if(ctx.route==='study'&&ctx.session?.deckId===id&&(from!=='study'||ctx.session!==old)){ctx.stepKey=null;return true}
 const y=ctx.state.decks.find(v=>v.id===id);if(as!==undefined&&y&&JSON.stringify(y.studySettings||null)!==JSON.stringify(was))await ctx.mutate(state=>{const z=state.decks.find(v=>v.id===id);if(!z)return;if(had)z.studySettings=was;else delete z.studySettings},{render:ctx.route!=='study'}).catch(e=>{if(!noSpace(e))throw e});
 return false}
// 객관식으로 학습 ▾: how many choices — 4 · 5 · 15 or typed in (2–30); the deck remembers the last one
function closeMcqPick(){const m=document.querySelector('.mcq-pick');if(!m)return;m.classList.add('closing');document.querySelector(':is([data-action="study-mcq-pick"],[data-action="limit-pick"])[aria-expanded="true"]')?.setAttribute('aria-expanded','false');setTimeout(()=>m.remove(),140)}
function toggleMcqPick(btn,keyed=false){const open=document.querySelector('.mcq-pick:not(.closing)');if(open){const same=open.dataset.id===btn.dataset.id&&!open.dataset.scope;closeMcqPick();if(same)return}
 const id=btn.dataset.id,deck=ctx.state.decks.find(v=>v.id===id);if(!deck)return;const now=M.choiceCountOf(deck.studySettings),m=document.createElement('div');m.className='mcq-pick';m.dataset.id=id;m.setAttribute('role','menu');
 m.innerHTML='<p class="mcq-pick-title">선지 몇 개로 풀까요?</p><div class="mcq-pick-row">'+[4,5,15].map(n=>'<button type="button" role="menuitem" class="'+(n===now?'on':'')+'" data-action="study-as" data-as="mcq" data-mode="'+esc(btn.dataset.mode||'continue')+'" data-count="'+n+'" data-id="'+esc(id)+'"><b>'+n+'</b>지선다</button>').join('')+'</div><label class="mcq-pick-custom"><span>직접 입력</span><input type="number" inputmode="numeric" min="2" max="30" value="'+([4,5,15].includes(now)?'':now)+'" placeholder="2~30" aria-label="선지 개수 직접 입력"><button type="button" class="primary" data-action="study-mcq-custom" data-mode="'+esc(btn.dataset.mode||'continue')+'" data-id="'+esc(id)+'">시작</button></label><p class="mcq-pick-note">객관식 카드도 이 개수에 맞춰요. 모자란 선지는 같은 덱의 다른 정답으로 채우고, 많으면 오답만 빼요. ‘아닌 것은?’처럼 섞으면 안 되는 문제는 늘리지 않아요.</p>';
 openPick(m,btn,keyed)}
function openPick(m,btn,keyed){
 document.body.appendChild(m);m.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b||ctx.locked)return;Promise.resolve(onAction(b.dataset,b,e)).catch(fail)}); // outside #main: the home view's own motion doesn't carry it
 const place=()=>{const r=btn.getBoundingClientRect(),w=m.offsetWidth,h=m.offsetHeight,below=r.bottom+6+h<=innerHeight-8;m.style.left=Math.max(8,Math.min(document.documentElement.clientWidth-w-8,r.left))+'px';m.style.top=(below?r.bottom+6:Math.max(8,r.top-6-h))+'px'};place();
 btn.setAttribute('aria-expanded','true');const inp=m.querySelector('input');inp.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();m.querySelector('.mcq-pick-custom button').click()}});
 const off=e=>{if(!m.isConnected||m.classList.contains('closing')){done();return}if(e.type==='keydown'){if(e.key==='Escape'){closeMcqPick();btn.focus()}return}if(e.type==='scroll'){if(!btn.isConnected)closeMcqPick();else place();return}if(!m.contains(e.target)&&!btn.contains(e.target))closeMcqPick()},done=()=>{document.removeEventListener('pointerdown',off,true);document.removeEventListener('keydown',off,true);removeEventListener('scroll',off,true)};
 document.addEventListener('pointerdown',off,true);document.addEventListener('keydown',off,true);addEventListener('scroll',off,true);
 if(keyed)(m.querySelector('.mcq-pick-row .on')||inp).focus({preventScroll:true})} // opened with the keyboard: it is at the end of the page, Tab would not reach it
// 문제당 시간 제한 (limit.mjs): one box for a deck's row, the study screen and deck editing (data-scope '' · study · work)
function toggleLimitPick(btn,keyed=false){const scope=btn.dataset.scope||'',id=btn.dataset.id||'',open=document.querySelector('.mcq-pick:not(.closing)');if(open){const same=open.dataset.scope===(scope||'row')&&open.dataset.id===id;closeMcqPick();if(same)return}
 const now=scope==='study'?limit.limitOf(ctx.state,ctx.session):M.timeLimitOf((scope==='work'?ctx.work?.state.decks[0]:ctx.state.decks.find(v=>v.id===id))?.studySettings),m=document.createElement('div');
 m.className='mcq-pick limit-pick';m.dataset.id=id;m.dataset.scope=scope||'row';m.setAttribute('role','menu');const at='data-scope="'+scope+'" data-id="'+esc(id)+'"',own=now&&!limit.PRESETS.includes(now);
 m.innerHTML='<p class="mcq-pick-title">한 문제에 몇 초까지?</p><div class="mcq-pick-row">'+limit.PRESETS.map(n=>'<button type="button" role="menuitem" class="'+(n===now?'on':'')+'" data-action="limit-set" data-value="'+n+'" '+at+'>'+(n?'<b>'+(n<60?n:n/60)+'</b>'+(n<60?'초':'분'):'<b class="lp-off">끔</b>')+'</button>').join('')+'</div><label class="mcq-pick-custom"><span>직접 입력</span><input type="number" inputmode="numeric" min="'+M.LIMIT_MIN+'" max="'+M.LIMIT_MAX+'" value="'+(own?now:'')+'" placeholder="'+M.LIMIT_MIN+'~'+M.LIMIT_MAX+'초" aria-label="문제당 시간 직접 입력 (초)"><button type="button" class="primary" data-action="limit-custom" '+at+'>적용</button></label><p class="mcq-pick-note">시간이 다 되면 <b>학습 모드</b>는 정답을 보여 주고, <b>시험 모드</b>는 다음 문제로 넘어가요.</p>';
 openPick(m,btn,keyed)}
async function setLimit(scope,id,n){const put=x=>{const p={...(x.studySettings||{})};if(n)p.timeLimit=n;else delete p.timeLimit;x.studySettings=p};let deck=null;
 if(scope==='work'){const w=ctx.work;if(!w)return;put(w.state.decks[0]);touchWorkshopPref(w.workshop,'timeLimit');await w.persistDrafts();w.draw();return}
 if(scope==='study'){const s=ctx.session;if(!s)return;limitChanged(ctx);await mutate(st=>{if(!s.deckId){if(n)st.settings.sessionLimit=n;else delete st.settings.sessionLimit;return}const x=st.decks.find(v=>v.id===s.deckId);if(x)put(x)},{render:false});if(ctx.session===s&&ctx.route==='study')draw();deck=ctx.state.decks.find(v=>v.id===s.deckId)}
 else{await mutate(st=>{const x=st.decks.find(v=>v.id===id);if(x)put(x)});deck=ctx.state.decks.find(v=>v.id===id)}
 toast(!n?'시간 제한을 껐어요.':'문제당 '+limit.spanOf(n)+' · 시간이 다 되면 '+(deck?prefs(ctx.state,deck).gradingMode==='batch'?'다음 문제로 넘어가요.':'정답이 나와요.':'정답이 나와요 (시험 모드 덱은 다음 문제로).'))}
function toggleDeckMenu(btn){if(main.querySelector('.deck-menu:not(.closing)')){closeDeckMenu();return}const box=btn.parentElement,m=document.createElement('div');m.className='deck-menu';m.setAttribute('role','menu');
 m.innerHTML=draftRows()+'<button type="button" role="menuitem" data-action="deck-attach">'+icon('sparkle')+'<span><b>AI로 만들기</b><small>AI에게 맡기기 · 파일 첨부(PDF·JSON·ZIP·CSV)</small></span></button><button type="button" role="menuitem" data-action="direct-create" data-kind="deck">'+icon('edit')+'<span><b>직접 만들기</b><small>카드를 한 장씩 작성</small></span></button>';
 m.style.left=btn.offsetLeft+'px';box.appendChild(m);{const over=box.getBoundingClientRect().left+box.clientLeft+btn.offsetLeft+m.offsetWidth-(document.documentElement.clientWidth-12);if(over>0)m.style.left=btn.offsetLeft-over+'px'} /* an empty library has the button at the right end: stay on the screen */btn.setAttribute('aria-expanded','true');m.querySelector('button').focus({preventScroll:true});
 const off=e=>{if(!m.isConnected||m.classList.contains('closing')){done();return}if(e.type==='keydown'){if(e.key==='Escape'){closeDeckMenu();btn.focus()}return}if(!m.contains(e.target)&&!btn.contains(e.target))closeDeckMenu()},done=()=>{document.removeEventListener('pointerdown',off,true);document.removeEventListener('keydown',off,true)};
 document.addEventListener('pointerdown',off,true);document.addEventListener('keydown',off,true)}
// New decks written but never saved lead that menu (2026-12-23): the latest one, the others behind '외 n개'. Nothing was written → the draft is dropped.
function newDrafts(){if(ctx.sandbox)return[];const list=[],empty=new Set();for(const d of ctx.drafts){if(d.kind!=='deck'||d.existing||ctx.work?.workshop===d)continue;const x=newDeckDraft(d);if(!x)empty.add(d);else if(!item(ctx.state,'deck',d.deckId))list.push(x)}
 if(empty.size)ctx.drafts=ctx.drafts.filter(d=>!empty.has(d));return list.sort((a,b)=>b.at-a.at)}
function draftRows(){const list=newDrafts();if(!list.length)return '';const when=at=>new Date(at).toLocaleString('ko-KR',{month:'long',day:'numeric',hour:'numeric',minute:'2-digit'});
 const row=x=>'<div class="draft-line"><button type="button" role="menuitem" data-action="draft-resume" data-id="'+esc(x.id)+'">'+icon('draft')+'<span><b><i>'+esc(x.name?'‘'+x.name+'’':'쓰던 덱')+'</i> 이어서 · 카드 '+x.count+'장</b>'+(list.length>1&&x.at?'<small>'+when(x.at)+'</small>':'')+'</span></button><button type="button" class="draft-drop" data-action="draft-drop" data-id="'+esc(x.id)+'" title="버리기" aria-label="'+esc(x.name||'쓰던 덱')+' 버리기">'+icon('close')+'</button></div>';
 return '<div class="draft-lines">'+row(list[0])+(list.length>1?'<button type="button" class="draft-others" data-action="draft-others" aria-expanded="false">외 '+(list.length-1)+'개</button><div class="draft-more" hidden>'+list.slice(1).map(row).join('')+'</div>':'')+'</div>'}
async function resumeDraft(id){if(creatingDirect||ctx.work?.workshop.id===id)return;if(ctx.locked){toast('불러오는 중이에요 · 잠시 뒤 다시 눌러 주세요',()=>resumeDraft(id),'이어서');return}
 creatingDirect=true;try{setSidebar(false);if(ctx.route==='study'){if(!await leaveExam(ctx))return;forgetStudy();await pauseStudy(ctx)}if(!await leaveWorkshop()||!newDrafts().some(x=>x.id===id))return;await openWorkshop(null,ctx.drafts.find(x=>x.id===id))}finally{creatingDirect=false}}
async function dropDraft(id){const x=newDrafts().find(v=>v.id===id),key=accountKey;if(!x)return;closeDeckMenu();
 if(await ask((x.name?'‘'+x.name+'’':'쓰던 덱')+' 버리기','<p>저장하지 않은 새 덱'+(x.count?'과 카드 '+x.count+'장':'')+'이 이 기기에서 사라져요. 되돌릴 수 없어요.</p>',{ok:'버리기',danger:true})!==true||accountKey!==key)return;
 const prior=ctx.drafts;ctx.drafts=prior.filter(d=>d.id!==id);try{await persistDrafts()}catch(err){if(accountKey===key)ctx.drafts=prior;throw err}toast('쓰던 덱을 버렸어요.')}
// The page was opened again in the middle of a study (새로고침, or the phone dropping the page to free memory): back to that card instead of 홈
// (2026-12-24; the user on 12-22: '학습 하는 과정에서 잠깐 팅겼다가'). Kept per tab, so a tab opened anew still starts at 홈; written while studying,
// removed on leaving. Only 덱·폴더 studies: their place is in the saved library.
const IN_STUDY='dc-in-study';let inStudy='',backUsed=false,backStop=false;
function noteStudy(){if(ctx.sandbox||ctx.waitStudy||!backUsed&&ctx.route!=='study')return;const s=ctx.route==='study'?ctx.session:null,on=s&&!s.complete&&(s.deckId||s.folderId)?JSON.stringify({key:ctx.bootStudy?.key||accountKey,deck:s.deckId||'',folder:s.folderId||'',mode:s.mode||'continue',back:s.returnRoute||'',card:s.ids[s.i]||''}):'';
 if(on===inStudy)return;inStudy=on;try{on?sessionStorage.setItem(IN_STUDY,JSON.stringify({...JSON.parse(on),t:Date.now()})):sessionStorage.removeItem(IN_STUDY)}catch{}}
// Leaving is decided before the place is saved and 홈 drawn: a reload in between must not bring the study back
function forgetStudy(){if(!inStudy)return;inStudy='';try{sessionStorage.removeItem(IN_STUDY)}catch{}}
// The same for the game screen (게임 방 요청 12-31 '멀쩡히 게임하다가 갑자기 튕기는'): the game is opened again, which then goes on from its own save on the server.
// A game that takes the page down each time must not hold the site: after three returns within a minute of each other it stays on 홈.
const IN_GAME='dc-in-game';let inGame='',gameAt=0,gameBack={},gamesReady=Promise.resolve();
function noteGame(){if(ctx.sandbox||ctx.waitStudy||!backUsed&&!inGame&&ctx.route!=='game')return;const on=ctx.route==='game'?accountKey:'';if(on===inGame&&!(on&&Date.now()-gameAt>60e3))return;
 inGame=on;gameAt=Date.now();try{on?sessionStorage.setItem(IN_GAME,JSON.stringify({key:on,t:gameAt,...gameBack})):sessionStorage.removeItem(IN_GAME)}catch{}}
async function backToGame(o){const now=Date.now(),n=now-(o.at||0)<60e3?(o.n||0)+1:1;await gamesReady;if(n>3||!gameMode()||backStop||ctx.locked||ctx.route!=='home'||ctx.session||dialog.open)return;gameBack={at:now,n};await navigateMenu('game')}
for(const n of ['pointerdown','keydown'])addEventListener(n,()=>{if(inGame)noteGame();if(ctx.ready&&!ctx.locked)backStop=true},{capture:true,passive:true}); // already doing something else on 홈: leave them be
async function backToStudy(){if(backUsed||!ctx.ready||ctx.locked)return;let o=null,game=false;try{o=JSON.parse(sessionStorage.getItem(IN_STUDY));if(!o){o=JSON.parse(sessionStorage.getItem(IN_GAME));game=!!o}}catch{}if(o&&o.key!==accountKey)return; /* the account is not in yet: wait for it */backUsed=true;try{if(!inStudy)sessionStorage.removeItem(IN_STUDY);if(!inGame)sessionStorage.removeItem(IN_GAME)}catch{}
 if(!o||backStop||o.key!==accountKey||Date.now()-o.t>6*3600e3||ctx.route!=='home'||ctx.session||ctx.sandbox||dialog.open||document.querySelector('#tour'))return;
 if(game)return backToGame(o);
 const deck=o.deck&&item(ctx.state,'deck',o.deck);if(!deck&&!(o.folder&&item(ctx.state,'folder',o.folder)))return;
 ctx.folderId=(deck?deck.folderId:o.folder)||null;ctx.resumeAt=o.card||null;const mode=o.mode==='missed'?'missed':'continue';try{await openStudy(()=>deck?startDeckStudy(ctx,o.deck,mode):startFolderStudy(ctx,o.folder,mode))}finally{ctx.resumeAt=null}
 if(ctx.session&&o.back==='timer')ctx.session.returnRoute='timer'}
// 뒤로 가기 of the browser or phone (back.mjs, 2026-12-25). How deep the screen is, and what one step back is: always the button on the screen that does it,
// so its own questions (저장 안 된 변경, 채점 안 한 답) are asked as usual; a refused step leaves everything as it was.
const POPUPS='.image-viewer:not([data-closing]),.mcq-pick:not(.closing),.deck-menu:not(.closing),.tile-pop,.color-pop',BACK_BUTTONS=['study-exit','editor-back','bulk-back','pdf-back-review','pdf-exit','home'];
const folderDepth=()=>{let n=0;for(let id=ctx.folderId;id&&n<50;n++)id=ctx.state.folders.find(f=>f.id===id)?.parentId;return n};
ctx.overStudy=()=>{applySilhouettes(main);touchBack();const t=$('#toast');if(!t.hidden)placeToast(t)}; // the card list opened or closed over the study screen without a draw (study.mjs showJump)
const touchBack=initBack({ready:()=>ctx.ready&&!ctx.sandbox,
 depth:()=>folderDepth()+(curDrive()==='shared'?1:0)+(ctx.route==='home'?0:ctx.route==='deck'||ctx.route==='search'?1:2)+(searchBack?1:0)+(ctx.suspendedStudy?1:0)+(ctx.selectMode||ctx.work?.selectMode?1:0)+(ctx.work?.inlineBulk?1:0)+(dialog.open?1:0)+($('#sidebar').classList.contains('open')?1:0)+(document.querySelector(POPUPS)?1:0)+(ctx.route==='study'&&ctx.session?.jumpOpen?1:0),
 async step(){
  if(document.querySelector(POPUPS)){(document.activeElement||document.body).dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));return}
  if(dialog.open){if(dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close();return}
  if($('#sidebar').classList.contains('open')){setSidebar(false);return}
  if(ctx.route==='study'&&ctx.session?.jumpOpen){await studyAction(ctx,{action:'study-jump-close'});return} // the card list closes first
  if(ctx.locked)return;
  const sel=(ctx.selectMode||ctx.work?.selectMode)&&main.querySelector('.selectionbar [data-action="select-mode"]');if(sel){sel.click();return}
  if(ctx.route==='search'){$('#clearSearch').click();return}
  if(ctx.route==='home'){if(ctx.folderId)openFolder(ctx.state.folders.find(f=>f.id===ctx.folderId)?.parentId||null);else await navigateMenu('home');return}
  if(ctx.route==='game'&&backGame()){touchBack();return} // one step back inside the game, its entry given back at once: the next 뒤로 가기 may come within back.mjs's 600 ms; one without `back` shows a hidden 홈 button of its own instead (BRIDGE.md)
  for(const a of BACK_BUTTONS){const b=main.querySelector('[data-action="'+a+'"]:not(:disabled)');if(b){b.click();return}}
  await navigateMenu('home')
 }});
// The page was opened again (a phone does it by itself after a visit to another app): say once per draft that it is still here.
const DRAFT_TOLD='dc-draft-told';
function tellNewDraft(){if(!ctx.ready||ctx.route!=='home')return;const list=newDrafts();if(!list.length)return;let told=[];try{told=JSON.parse(sessionStorage.getItem(DRAFT_TOLD))||[]}catch{}if(told.includes(list[0].id))return;
 try{sessionStorage.setItem(DRAFT_TOLD,JSON.stringify(list.map(x=>x.id)))}catch{}toast('쓰던 새 덱이 남아 있어요',()=>resumeDraft(list[0].id),'이어서')}
// '저장 안 됨' beside a deck's name: an edit waiting for 변경사항 저장. Compared once per saved draft, not on every draw.
const unsavedSeen=new WeakMap();
ctx.unsavedDeck=id=>ctx.drafts.some(d=>{if(d.kind!=='deck'||!d.existing||d.deckId!==id)return false;let was=unsavedSeen.get(d);if(was?.at!==d.updatedAt)unsavedSeen.set(d,was={at:d.updatedAt,on:workshopChanged({workshop:d,state:d.workspace,drafts:d.children||[],bulk:d.bulk})});return was.on});
async function createDirect(kind){
 if(ctx.locked||creatingDirect||!['folder','deck'].includes(kind))return;
 creatingDirect=true;
 try{setSidebar(false);if(ctx.route==='study'){if(!await leaveExam(ctx))return;forgetStudy();await pauseStudy(ctx)}if(await leaveWorkshop())await createOrEdit(kind)}finally{creatingDirect=false}
}

function chooseCardMethod(){let selected=null;const options=[['single','edit','mint','직접 작성','텍스트와 사진으로 카드 한 장씩 작성'],['bulk','table','blue','일괄 작성','여러 장의 새 카드를 한꺼번에 추가'],['pdf','pdf','rose','PDF 가져오기','문족·강의안을 카드로 변환'],['data','json','violet','파일 가져오기','JSON · CSV · TSV']];
 return ask('카드 추가','<p class="chooser-intro">원하는 카드 제작 방식을 선택하세요.</p><div class="method-grid">'+options.map(([mode,glyph,tone,title,desc])=>'<button type="button" class="method-tile" data-method="'+mode+'"><span class="method-icon '+tone+'">'+icon(glyph)+'</span><strong>'+title+'</strong><span class="method-description">'+desc+'</span><span class="method-arrow">'+icon('arrow')+'</span></button>').join('')+'</div>',{chooser:true,readValues:()=>selected,onOpen:()=>{$('#modalBody').querySelectorAll('[data-method]').forEach(b=>b.onclick=()=>{selected=b.dataset.method;dialog.close('ok')})}})}
// While a deck is edited the search box looks for cards in that deck only (it used to end the edit on the first letter). In the full-page card
// editor and the attachment review there is no list to filter, so the box waits.
function syncSearchBox(){const x=$('#globalSearch'),w=ctx.work,here=w&&ctx.route==='deck';x.readOnly=!!w&&!here;x.placeholder=!w?'폴더, 덱, 카드 검색':here?'이 덱에서 카드 찾기':'카드 목록에서 찾을 수 있어요';x.setAttribute('aria-label',w?'이 덱에서 카드 찾기':'전체 자료 검색');if(w){const q=here?w.query||'':'';if(x.value!==q)x.value=q;$('#clearSearch').hidden=!q}}
function filterWork(w,q){w.query=q;$('#clearSearch').hidden=!q;const list=main.querySelector('.work-target>[data-group=card]');if(!list)return;
 if(w.selectMode){ctx.noFlip=true;w.draw()}else{const found=workMatches(w),ids=new Set(found.map(c=>c.id));w.visible=found.map(c=>({kind:'card',id:c.id}));for(const r of list.querySelectorAll('[data-item-kind=card]'))r.hidden=!ids.has(r.dataset.itemId);list.classList.toggle('filtered',!!M.normalizeText(q));const none=list.querySelector('.work-nomatch'),count=main.querySelector('.work-card-heading h2 span');if(none)none.hidden=!!found.length;if(count)count.textContent=workCount(w,found.length)}
 const zone=main.querySelector('.work-target'),tools=main.querySelector('.unified-tools'),gap=zone.getBoundingClientRect().top-tools.getBoundingClientRect().bottom;zone.scrollTop=0;if(gap<0)scrollBy(0,gap)} // scrolled down the list: the first hit comes up under the tools
let searchPending=false;const onSearch=async(e,open=false)=>{if(searchPending)return;const value=e.target.value;if(ctx.work&&ctx.route==='deck'){filterWork(ctx.work,value);return}try{if(ctx.work){searchPending=true;const kept=searchBack;searchBack=null;if(!await leaveWorkshop()){searchBack=kept;e.target.value=ctx.query;return}e.target.value=value}if(ctx.route==='study'){searchPending=true;if(!await leaveExam(ctx)){e.target.value=ctx.query;return}cancelAuto();forgetStudy();await pauseStudy(ctx)}else if(ctx.session&&ctx.suspendedStudy===ctx.session){searchPending=true;if(!await leaveExam(ctx)){e.target.value=ctx.query;return}}searchBack=null;ctx.query=value;$('#clearSearch').hidden=!ctx.query&&!open;ctx.suspendedStudy=null;ctx.route=ctx.query||open?'search':'home';ctx.selectMode=false;ctx.selected.clear();draw();if(open)window.scrollTo(0,0)}catch(err){fail(err)}finally{searchPending=false}};
// the letter shows first, the results in the very next frame: drawing them inside the key press held every letter back ~20ms (2026-12-27 '검색창 렉'). Letters typed faster than that are drawn once.
let searchTurn=0;$('#globalSearch').oninput=e=>{const turn=++searchTurn,from=ctx.route,box=e.target;if(ctx.work||from==='study'||!box.value)return onSearch(e);painted().then(()=>{if(turn===searchTurn&&ctx.route===from&&!ctx.work)onSearch({target:box})})};
$('#globalSearch').addEventListener('focus',()=>setTimeout(()=>{if(ctx.ready&&!ctx.work)M.search(ctx.state,'\u0000')},60)); // the cards' words are made ready while the first letter is on its way
// Enter in the empty field (2026-12-23): the search page with only its filters — e.g. every 오답 of every deck
$('#globalSearch').enterKeyHint='search';$('#globalSearch').onkeydown=e=>{if(e.key!=='Enter'||e.isComposing||e.keyCode===229||e.target.value.trim()||ctx.route==='search')return;e.preventDefault();if(matchMedia('(hover:none)').matches)e.target.blur();onSearch(e,true)};
$('#clearSearch').onclick=()=>{if(ctx.work&&ctx.route==='deck'){$('#globalSearch').value='';filterWork(ctx.work,'');$('#globalSearch').focus();return}$('#globalSearch').value='';ctx.query='';route('home')};
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',applyTheme);
window.addEventListener('keydown',e=>{if(e.defaultPrevented)return;if(ctx.route==='study'){studyKey(ctx,e).catch(fail);return}if(ctx.route==='editor'&&(e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();editorAction(active(),{action:'save-card'},null,e).catch(fail);return}const w=active();if((e.metaKey||e.ctrlKey)&&e.key==='Enter'&&(ctx.route==='bulk'||ctx.route==='deck'&&w.inlineBulk)&&w.bulk&&e.target.closest?.('.bulk-card')){e.preventDefault();growBulk(w,()=>nextBulkCard(w,e.target)).catch(fail)}});
cancelShelf=bindShelf(main,()=>ctx.route==='deck'&&!ctx.locked?ctx.work:null);
ctx.openFolder=id=>openFolder(id);cancelDrag=bindDrag(new Proxy(ctx,{get(t,k){return active()[k]},set(t,k,v){active()[k]=v;return true}}),main,$('#nav'));
// Taking in a newer copy without changing screens: fine while studying or right after a tap; not while something is being written or dragged.
// 둘러보기 (? button, and once on a device's first open): a practice library in memory; see tutorial.mjs
setGameHooks({toast:m=>toast(m),user:()=>{const u=ctx.sharedDrive;return{email:String(u?.email||''),isAdmin:!!u?.isAdmin}},cloud:game=>ctx.sandbox?null:ctx.gameCloud?.(game)||null});if(!['f-flash.web.app','f-flash.firebaseapp.com','daily-cards-8fe0b.web.app','daily-cards-8fe0b.firebaseapp.com'].includes(location.hostname)){window.__dcSetGames=l=>{_setGames(l);nav();draw()};window.__dcSetGameCloud=c=>{_setGameCloud(c);if(ctx.route==='game'||ctx.gameSplit?.shown)draw()};window.__dcSetGameUser=u=>{_setGameUser(u);if(ctx.route==='game'||ctx.gameSplit?.shown)draw()}}gamesReady=loadGames();gamesReady.then(()=>{nav();if(ctx.route==='settings'||ctx.route==='study'&&gameMode())draw()});
const tour=initTour(ctx,{route,draw,toast,hideToast,fail,guide,applyTheme,setTheme,loadShared:()=>loadShared(),
 async prepare(){if(ctx.locked||dialog.open)return false;if(ctx.route==='study')await pauseStudy(ctx);if(!await leaveWorkshop()||ctx.locked)return false;return true},
 async settle(){await settleSaves();await writeQueue.catch(()=>{})},
 startDeckStudy:(id,mode)=>startDeckStudy(ctx,id,mode),studyAction:d=>studyAction(ctx,d)});
ctx.canAdoptRemote=()=>!ctx.sandbox&&!document.hidden&&!ctx.locked&&!pendingActions&&!activePointers.size&&!ctx.work&&!dialog.open&&!ctx.dragActive&&!ctx.session?.busy&&!['editor','bulk','pdf'].includes(ctx.route);
ctx.canApplyRemote=({manual=false}={})=>!ctx.sandbox&&!document.hidden&&!ctx.locked&&!pendingActions&&!activePointers.size&&(manual||performance.now()-lastInteraction>=1500)&&!ctx.work&&(manual||!ctx.suspendedStudy)&&!(manual&&ctx.session?.busy)&&!dialog.open&&!ctx.dragActive&&!ctx.selectMode&&!ctx.trashSelected.size&&!ctx.draftSelectMode&&!['editor','bulk','pdf'].includes(ctx.route)&&(manual||ctx.route!=='study')&&!document.activeElement?.matches('input,textarea,select,[contenteditable=true]');
const OLD_HOME=/^daily-cards-8fe0b\./.test(location.hostname); // 이사 (moved.mjs)
window.__dcUp=1;(async()=>{try{if(location.hash.startsWith('#moved='))await import('./moved.mjs').then(m=>{m.arrive();toast('새 주소로 옮겨 왔어요. 같은 계정으로 로그인하면 덱과 기록이 그대로 있어요.')}).catch(e=>console.warn('move',e));bootWatch();db=await openDB().catch(e=>{console.warn('open again',e);return openDB()});try{sessionStorage.setItem(TAB,tabStart)}catch{}await leftNote().catch(e=>console.warn('left note',e));if(OLD_HOME){const m=await import('./moved.mjs').catch(()=>null);if(await m?.leave(db,main).catch(e=>console.warn('move',e)))return;m?.stay(ctx,{db:()=>db,nudge:sendTimer})}photoDisk.ready=knowDisk();photos.attachOpener(vault.openData);M.packed.alias=vault.alias;await vault.attach({photos,disk:{get:()=>readRaw('vault:keys'),put:v=>storeOnce('vault:keys',v)}});const local=await read(accountKey);if(local){await vault.prepare(local);ctx.state=M.normalizeLibrary(await M.migrateLegacy(local))}else{const old=await read('state');if(old?.cards)ctx.state=M.normalizeLibrary(await M.migrateLegacy(old));await store(accountKey,ctx.state)}{const back=await takeBootNote(accountKey,ctx.state);if(back){ctx.state=M.normalizeLibrary(back);await store(accountKey,ctx.state)}if(back!==null)await store(accountKey+PEND,null)} /* answers of a study cut off without an account */points.absorb(ctx.state);timer.absorb(ctx.state);ctx.drafts=await read(accountKey+':drafts')||[];accountHooks={...seatHooks,ready(){finishBoot();draw();setTimeout(()=>backToStudy().catch(fail),0);tour.auto()},sharedReady(){loadShared()},bootError(message){showBootError(message)},lock(value){if(ctx.bootStudy){$('#sidebar').inert=value;$('#globalSearch').disabled=value;$('#theme').disabled=value;return} /* studying while it loads: only the menus wait */clearTimeout(waitT);if(ctx.waitStudy){$('#sidebar').inert=value;$('#globalSearch').disabled=value;$('#theme').disabled=value;if(!value)endWaitStudy().catch(fail);return} /* studying while it syncs: same */ctx.locked=value;main.inert=value&&ctx.ready;if(value&&ctx.ready&&!ctx.sandbox)waitT=setTimeout(waitOffer,700);else{$('#waitStudy')?.remove();waitObs?.disconnect()}if(!value&&bootMerge){const m=bootMerge;bootMerge=null;mutate(st=>{for(const k of Object.keys(st))delete st[k];Object.assign(st,m)},{render:false}).then(()=>{if(bootPendKey){store(bootPendKey+PEND,null).catch(()=>{});bootPendKey=''}toast('최신 기록을 다 불러왔어요 — 기다리며 푼 기록도 합쳤어요.')}).catch(e=>{console.warn(e);toast('기다리며 푼 기록을 합치지 못했어요: '+(e?.message||e))})}else if(!value)tellNewDraft();if(!value)setTimeout(()=>backToStudy().catch(fail),0);$('#sidebar').inert=value;$('#globalSearch').disabled=value;$('#theme').disabled=value;},leaving:()=>closeGame(),async flush(){await settleSaves().catch(()=>{});await writeQueue.catch(()=>{});if(ctx.work)await ctx.work.persistDrafts();if(!ctx.bootStudy)await persistDrafts()} /* studying while it loads: ctx.drafts is an empty stand-in, not the account's */,async setAccount(key,s,{drop=false}={}){clearTimeout(waitT);$('#waitStudy')?.remove();const ws=ctx.waitStudy;if(ws){waitObs?.disconnect();waitObs=null}const bs=ctx.bootStudy||(ws?{key:ws.key,base:ws.base}:null);let studied=null,keep=null;
  if(bs){await settleSaves().catch(()=>{});await writeQueue.catch(()=>{});studied=ctx.state;keep=ctx.route==='study'&&ctx.session?ctx.session:null;bootObs?.disconnect();bootObs=null;ctx.bootStudy=null;ctx.waitStudy=null;bootLocal=null;bootAsk()}
  ctx.endTour?.({now:true,done:false,silent:true});cancelAuto();ctx.work=null;accountKey=key;try{if(key.startsWith('v2:account:'))localStorage.setItem(LAST_ACCOUNT,key);else if(key==='v2:guest')localStorage.removeItem(LAST_ACCOUNT)}catch{}points.setAccount(key);timer.setAccount(key);setGameAccount(key);bootLocal=null;earlyRead=null;await vault.prepare(s);ctx.state=M.normalizeLibrary(s.schema===2?s:await M.migrateLegacy(s)); /* the account's own copy: a change is always made on a new one */ctx.drafts=await read(key+':drafts')||[];ctx.editing=null;ctx.bulk=null;ctx.pdf=null;ctx.session=null;ctx.suspendedStudy=null;ctx.folderId=null;ctx.deckId=null;
  if(drop)clearTimeout(pendT);else if(bs&&bs.key===key&&studied){try{const merged=M.normalizeLibrary(M.mergeStates(await sealed(bs.base),await sealed(studied),vault.raw(ctx.state)));M.validate(merged);bootMerge=merged;bootPendKey=key;ctx.state=cloneState(merged)}catch(e){console.warn('boot study merge',e);bootMerge=null;/* at least the answers */try{const d=bootDelta(bs.base,studied),t=cloneState(ctx.state);if(d&&applyDelta(t,d)){M.validate(t);bootMerge=t;bootPendKey=key;ctx.state=cloneState(t)}}catch(e2){console.warn('boot study answers',e2);bootMerge=null}}}
  else if(key.startsWith('v2:account:')){const back=await takeBootNote(key,ctx.state);if(back){bootMerge=M.normalizeLibrary(back);bootPendKey=key;ctx.state=cloneState(bootMerge)}else if(back===0)store(key+PEND,null).catch(()=>{})} // answers from a study cut off by a reload last time
  points.absorb(ctx.state);timer.absorb(ctx.state); // saved once the account unlocks (lock(false))
  bootNode=null;if(drop)$('#bootLine')?.remove();else bootLine(100,true);finishBoot();
  if(keep&&bs.key===key&&fitSession(keep,ctx.state)){ctx.session=keep;ctx.folderId=null;route('study');return} // the study goes on, whatever came in
  if(!bs)$('#bootLine')?.remove();route('home');vaultSoon();tour.auto()},
  bootLocal(key,s){try{if(key.startsWith('v2:account:'))localStorage.setItem(LAST_ACCOUNT,key)}catch{}if(ctx.ready||!s?.decks)return;bootLocal={key,state:s};bootPanel()},adoptState(s){if(ctx.sandbox){ctx.sandbox.state=M.normalizeLibrary(s);points.absorb(ctx.sandbox.state);timer.absorb(ctx.sandbox.state);return}if(ctx.waitStudy){ctx.waitStudy.incoming=M.normalizeLibrary(s);return} // during 둘러보기 the newer copy waits behind the practice library
  /* a newer copy from the other device (or a merge) taken in without leaving the screen: the study session keeps going on the cards that still exist */
  const shown=ctx.route==='study'&&ctx.session?studyCardKey(ctx):null;ctx.state=M.normalizeLibrary(s);points.absorb(ctx.state);timer.absorb(ctx.state);fitSession(ctx.session,ctx.state);
  if(['home','search','favorites','trash','drafts','settings','timer'].includes(ctx.route)&&!ctx.dragActive&&!document.activeElement?.matches('input,textarea,select,[contenteditable=true]'))draw();else if(ctx.route==='study'&&ctx.session&&!ctx.session.busy){if(!ctx.session.ids.length)route('home');else refreshStudyCard(ctx,shown)} /* the card on screen was deleted or changed there: show the card the session is now on — the old one stayed up and its answer was recorded on the next card */toast('다른 기기의 최신 기록을 반영했어요.');vaultSoon()},replaceRemote(s){vaultSoon();if(ctx.waitStudy){ctx.waitStudy.incoming=M.normalizeLibrary(s);return} /* studying while it syncs: the pulled copy waits, what was studied is merged into it at the end */ctx.endTour?.({now:true,done:false,silent:true});ctx.work=null;ctx.state=M.normalizeLibrary(s);points.absorb(ctx.state);timer.absorb(ctx.state);ctx.session=null;ctx.suspendedStudy=null;ctx.editing=null;ctx.bulk=null;ctx.pdf=null;if(['home','search','favorites','trash','settings','drafts','timer'].includes(ctx.route)){draw()}else route('home')}};earlyBootOffer();await initAccount(new Proxy(ctx,{get:(t,k)=>k==='state'?vault.raw(t.state):k==='store'?async(key,v)=>{await vault.prepare(v?.state).catch(e=>console.warn('vault',e));return t.store(key,v)}:t[k],set:(t,k,v)=>{t[k]=v;return true}}),accountHooks);if('serviceWorker' in navigator&&location.protocol==='https:'){navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(console.warn);navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(console.warn)}}catch(e){fail(e);ctx.locked=true;if(!ctx.ready)showBootError('이 기기의 저장소를 열지 못했어요. 자료는 그대로예요. 앱을 닫았다 다시 열어 주세요.');else main.inert=true;$('#syncStatus').textContent='저장소 연결 실패 · 기존 데이터 유지'}})();

function captureShortcut(action,b){
 stopCapture?.();const original=b.innerHTML;b.textContent=b.classList.contains('study-key')?'입력…':'키 입력… (Esc 취소)';b.classList.add('capturing');b.focus();
 const clean=()=>{window.removeEventListener('keydown',listen,true);b.innerHTML=original;b.classList.remove('capturing');b.removeEventListener('blur',clean);stopCapture=null};
 const listen=e=>{if(e.isComposing||e.repeat)return;e.preventDefault();e.stopImmediatePropagation();if(e.key==='Escape'){clean();return}const code=eventCode(e);if(!code){toast('글자·숫자·방향키·Space·Shift 중 하나만 눌러 주세요.');return}clean();mutate(s=>assignShortcut(s.settings,action,code),{first:false}/* the new key shows once it works */).then(()=>toast('단축키를 바꿨어요.')).catch(fail)};
 stopCapture=clean;window.addEventListener('keydown',listen,true);b.addEventListener('blur',clean,{once:true});
}

// The unsaved edit waiting for a deck. Opening the editor already keeps a draft, so one where nothing was changed is dropped here — it used to
// come back later as an old copy of the deck that could not be saved (2026-12-23).
function keptDraft(id){for(const d of ctx.drafts.filter(x=>x.kind==='deck'&&x.existing&&x.deckId===id)){syncWorkshopPrefs(ctx.state,d);syncWorkshopStars(ctx.state,d);
 if(workshopChanged({workshop:d,state:d.workspace,drafts:d.children||[],bulk:d.bulk}))return d;ctx.drafts=ctx.drafts.filter(x=>x!==d)}return null}
// true = the latest deck, 'discard' = what was being written, null = neither
const askStale=(body,opts={discard:'쓰던 내용 보기'})=>ask('이 덱이 다른 곳에서 바뀌었어요','<p>'+body+'</p>',{ok:'최신 덱으로 열기',...opts});
async function openWorkshop(id=null,saved=null){if(ctx.out)return toast(OUT_EDIT);if(!await vaultUI.openDecks([id||saved?.deckId]))return;await landed();
 let d=saved||(id&&keptDraft(id))||null,resumed=!saved&&!!d;
 if(d?.existing&&item(ctx.state,'deck',d.deckId)&&workshopStale(ctx.state,d)){const key=accountKey,pick=await askStale('저장하지 않은 편집이 남아 있어요. <b>최신 덱으로 열기</b>를 누르면 쓰던 내용은 버려요. <b>쓰던 내용 보기</b>로 열면 볼 수는 있지만 이 덱에 저장할 수는 없어요.');
  if(!pick||accountKey!==key)return;resumed=false;if(pick===true){id=d.deckId;ctx.drafts=ctx.drafts.filter(x=>x.id!==d.id);d=null}}
 if(ctx.work){await ctx.work.persistDrafts();ctx.work=null}
 if(!d){d=makeWorkshop(ctx.state,ctx.folderId,id);if(!id&&inShared())d.workspace.decks[0].shared=true}syncWorkshopStars(ctx.state,d);
 syncWorkshopPrefs(ctx.state,d); // a resumed draft shows the deck's current study settings, not the ones it was saved with
 const key=accountKey;d.workspace.folders=structuredClone(ctx.state.folders);if(d.workspace.decks[0].folderId&&!d.workspace.folders.some(x=>x.id===d.workspace.decks[0].folderId))d.workspace.decks[0].folderId=null;
 if(!ctx.drafts.some(x=>x.id===d.id))ctx.drafts.push(d);
 if(d.bulk?.rows&&d.children?.length){const rows=writtenRows(d);d.children=d.children.filter(c=>!rows.includes(c));d.bulk.rows=rows} // cut off inside the one-card editor: its newer copy goes back into its row
 const w={workshop:d,state:d.workspace,live:()=>ctx.state,deckId:d.deckId,selected:new Set(),selectMode:false,visible:[],drafts:d.children||[],editing:null,bulk:d.bulk||null,inlineBulk:!!d.bulk&&!d.activeAttachment,pdf:null,dragActive:false,pickChanged,draw:()=>{if(ctx.work!==w)return;if(ctx.route==='deck'&&lastView?.route==='deck'&&lastView.selectMode!==w.selectMode&&main.querySelector('.workshop'))selectGlide(w);else draw()},glide:(change,how)=>glideWork(w,change,how),pinEnd:()=>pinEnd(main.querySelector('.work-split')),go:r=>{if(ctx.work===w){if(r==='bulk'&&w.inlineBulk){if(ctx.route==='deck')w.draw();else{route('deck');window.scrollTo(0,w.composeScroll||0)}}else{if(r==='editor'&&w.inlineBulk)w.composeScroll=window.scrollY;route(r)}}},toast,fail,ask,confirm,read,store,accountKey:key,get route(){return ctx.work===w?ctx.route:''},get locked(){return ctx.locked||accountKey!==key||!!w.discarding},get folderId(){return d.workspace.decks[0].folderId},openDeck:()=>{if(ctx.work===w){if(ctx.route==='bulk'||w.inlineBulk){w.bulk=null;w.inlineBulk=false}w.persistDrafts().then(async()=>{if(ctx.work===w){if(ctx.route==='deck')w.draw();else route('deck');if(!d.activeAttachment&&d.attachments?.length&&!w.bulk)await openAttachment(w,d.attachments[0].id)}}).catch(fail)}}};
 w.finishAttachment=async()=>{const id=d.activeAttachment;if(!id)return;d.attachments=(d.attachments||[]).filter(x=>x.id!==id);d.activeAttachment=null;await w.persistDrafts()};
 w.persistDrafts=async()=>{if(w.discarding||accountKey!==key||!ctx.drafts.some(x=>x.id===d.id))return;d.workspace=w.state;d.children=w.drafts;d.bulk=w.bulk;d.updatedAt=Date.now();clearTimeout(w.headTimer);w.headTimer=setTimeout(()=>refreshWorkHead(w),80);await persistDrafts()};
 initShelf(w);let queue=Promise.resolve();w.waitForMutations=()=>queue.catch(()=>{});w.mutate=(fn,{render=true,history=true,ready,shown}={})=>{const job=queue.catch(()=>{}).then(async()=>{if(w.locked||ctx.work!==w)throw Error('덱 편집 화면이 닫혀서 저장하지 못했어요. 덱을 다시 열어 주세요.');const prior=w.state,next=cloneState(prior),before=historySnapshot(prior);const result=await fn(next);M.validate(next);const h=d.history,previousHistory={undo:[...h.undo],redo:[...h.redo]};if(history)pushHistory(h,before,historySnapshot(next));w.state=next;if(w.query){const had=new Set(prior.cards.map(c=>c.id)),found=new Set(workMatches(w).map(c=>c.id));if(next.cards.some(c=>!had.has(c.id)&&!found.has(c.id)))w.query=''} /* a card just added must not be hidden by the search */const show=()=>{const top=main.querySelector('.work-target')?.scrollTop||0,sourceTop=main.querySelector('.shelf-tree')?.scrollTop||0,moving=!matchMedia('(prefers-reduced-motion: reduce)').matches,oldRects=new Map(moving?nearRows().map(el=>[el.dataset.itemId,el.getBoundingClientRect()]):[]);w.draw();const a=main.querySelector('.work-target'),b=main.querySelector('.shelf-tree');if(a)a.scrollTop=top;if(b)b.scrollTop=sourceTop;if(moving)for(const el of nearRows()){const old=oldRects.get(el.dataset.itemId);if(!old)continue;const now=el.getBoundingClientRect(),dy=old.top-now.top;if(Math.abs(dy)>2)el.animate?.([{transform:'translateY('+dy+'px)'},{transform:'none'}],{duration:180,easing:'cubic-bezier(.2,.75,.25,1)'})}};d.workspace=next;ready?.();if(render)show();shown?.(); /* on screen first, then written (2026-12-26); a failed write brings the cards back */try{await w.persistDrafts()}catch(err){w.state=prior;d.workspace=prior;d.history=previousHistory;if(ctx.work===w){if(render)show();else w.draw()}throw err}return result});queue=job;return job};
 discardUnchangedBulk(w);if(!w.bulk)w.inlineBulk=false;ctx.work=w;ctx.deckId=d.deckId;route('deck');await w.persistDrafts();if(resumed)toast('저장 안 한 내용을 이어서 열었어요')
}
function bindWorkPalette(){const w=ctx.work;if(!w)return;const pick=$('#pickColor');if(!pick)return;document.querySelectorAll('#main [data-color]').forEach(b=>b.onclick=()=>choosePalette(pick,b.dataset.color));pick.addEventListener('change',()=>{if(pick.dataset.none){delete pick.dataset.none;pick.dispatchEvent(new Event('input',{bubbles:true}))}})}
// 저장됨 ↔ 변경사항 저장 and the folded info line follow every change that does not redraw the page
function refreshWorkHead(w){if(ctx.work!==w||ctx.route!=='deck')return;const b=main.querySelector('.workshop-head [data-action="work-commit"]'),st=commitState(w),info=main.querySelector('.work-info-text');if(b){b.disabled=st.off;if(b.textContent!==st.label)b.textContent=st.label}if(info){const html=workInfo(w);if(info.innerHTML!==html)info.innerHTML=html}}
function workInput(w,x){const d=w.workshop,deck=w.state.decks[0];if(x.id==='workName'){d.name=x.value;deck.name=x.value.trim()||'새 덱';const h=main.querySelector('.workshop-head h1');if(h&&d.existing)h.textContent=d.name;refreshWorkHead(w)}else if(x.id==='workDescription')deck.description=x.value;else if(x.id==='pickColor'){if(!x._choosing)delete x.dataset.none;deck.color=x.dataset.none==='1'?M.NO_COLOR:M.color(x.value,M.DEFAULT_DECK_COLOR);syncPalette(x)}else return;clearTimeout(w.headTimer);w.headTimer=setTimeout(()=>refreshWorkHead(w),80) /* the save button follows the letters at once; only the writing waits */;clearTimeout(w.typed);w.typed=setTimeout(()=>w.persistDrafts().catch(fail),250)}
function restoreGradingControl(input,value){for(const radio of input.closest('.grading-segment')?.querySelectorAll('input[type="radio"]')||[])radio.checked=radio.value===value}
async function workChange(w,x){if(x.id==='workFile'){const files=[...x.files];if(files.length)await attachWorkFiles(w,files);return true}const deck=w.state.decks[0];if(x.id==='workFolder'){deck.folderId=x.value||null;await w.persistDrafts();return true}if(x.dataset.prefScope==='deck'){const key=x.dataset.pref,value=key==='gradingMode'?x.value:x.checked,prior=prefs(w.state,deck)[key];if(!['random','gradingMode','shuffleChoices'].includes(key)||key==='gradingMode'&&(!x.checked||!['batch','individual'].includes(value)))return true;deck.studySettings={...deck.studySettings,[key]:value};touchWorkshopPref(w.workshop,key);try{await w.persistDrafts()}catch(err){if(deck.studySettings[key]===value){deck.studySettings[key]=prior;if(x.isConnected){if(key==='gradingMode')restoreGradingControl(x,prior);else x.checked=prior}}throw err}return true}if(x.dataset.select==='card'){const k='card:'+x.dataset.id;x.checked?w.selected.add(k):w.selected.delete(k);pickChanged();return true}return false}
// One motion for everything that opens, closes or grows in the deck editor (2026-12-23). The page is drawn in its final state and scrolled to its
// final place at once; then every block slides from where it stood on the screen to where it stands now, all in the same 220ms. (A height
// animation with a smooth scroll beside it ran the cards down and back up.)
const GLIDE={duration:220,easing:'cubic-bezier(.2,.75,.25,1)'},calmMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||!main.animate;
function workBlocks(){const m=new Map();for(const el of [document.querySelector('header'),...main.querySelectorAll('.workshop>:not(.work-split),.inline-compose>*,.shelf-divider,.work-target>*')]){const r=el?.getBoundingClientRect();if(!r||r.height<2)continue;
 m.set(el.id||el.dataset.group||(!el.nextElementSibling&&el.parentElement.matches('.inline-compose')?'write-end':el.matches('.bulk-card')?'write-'+[...el.parentElement.children].indexOf(el):[...el.classList].find(c=>!/^(row|between|panel|stack|with-icon|muted|small)$/.test(c))||el.tagName+[...el.parentElement.children].indexOf(el)),{el,top:r.top,h:r.height,left:r.left,w:r.width})}return m}
// the card rows on screen and one screen around it (they stand in order, so the first is found by halving): a long deck is not measured row by row
function nearRows(){const rows=[...main.querySelectorAll('.work-target .cardrow:not([hidden])')],end=innerHeight*2;let a=0,b=rows.length;while(a<b){const m=a+b>>1;if(rows[m].getBoundingClientRect().bottom<-innerHeight)a=m+1;else b=m}const out=[];for(;a<rows.length&&rows[a].getBoundingClientRect().top<end;a++)out.push(rows[a]);return out}
// ☆ on a row: only that button, the undo buttons and the save button change
function paintWorkStar(w,id){if(ctx.work!==w||ctx.route!=='deck')return;const c=w.state.cards.find(x=>x.id===id),row=main.querySelector('.work-target .cardrow[data-item-id="'+CSS.escape(id)+'"]'),b=row?.querySelector('[data-action="star"]');if(!c||!b){w.draw();return}
 const t=document.createElement('template');t.innerHTML=star('card',c);const n=t.content.firstElementChild;for(const a of n.attributes)b.setAttribute(a.name,a.value);b.innerHTML=n.innerHTML;closeTileMenu();
 const h=w.workshop.history;for(const [k,list] of [['work-undo',h.undo],['work-redo',h.redo]]){const x=main.querySelector('.unified-tools [data-action="'+k+'"]');if(x)x.disabled=!list.length||!!(w.inlineBulk&&w.bulk)}refreshWorkHead(w)}
// the parts of the rows on screen: their ends move sideways when the tick boxes come and go
function rowCells(){const m=new Map();for(const row of nearRows()){const r=row.getBoundingClientRect();if(r.bottom<-120||r.top>innerHeight+120)continue;const line=row.querySelector('.card-line');
 m.set(row.dataset.itemId,Object.assign([row.querySelector('.grip'),...line.querySelectorAll('.cl-q>*,.cl-a>*,.thumb')].map(el=>({el,x:el.getBoundingClientRect().left})),{row,lost:rowLost(row)}))}return m}
// where the pinned bars above `el` end once they are pinned
function pinEnd(el){const bar=[...main.querySelectorAll('.workshop-head,.workshop>.unified-tools')].filter(b=>b.offsetHeight&&(!el||b.compareDocumentPosition(el)&4)).pop();return bar?(parseFloat(getComputedStyle(bar).top)||0)+bar.offsetHeight:0}
// change() draws (false = nothing to move). enter/leave: the panel that opens/closes. aim(now,old): the page's scroll place afterwards. swap: enter and leave take the same spot. still: the split below shows itself another way.
function glideWork(w,change,{enter='',leave='',aim=null,cells=false,swap=false,still=false}={}){
 const calm=calmMotion(),y=scrollY,old=workBlocks(),pin=pinEnd(main.querySelector('.work-split')),oldCells=cells&&!calm?rowCells():null,gone=leave?main.querySelector(leave):null,goneKey=gone&&[...old].find(([,b])=>b.el===gone)?.[0];
 ctx.noFlip=true;if(lastView)lastView={...lastView,selectMode:w.selectMode};
 if(change()===false){ctx.noFlip=false;return Promise.resolve()}
 if(ctx.work!==w||ctx.route!=='deck'||!main.querySelector('.workshop'))return Promise.resolve();
 const go=top=>scrollTo({top,behavior:'instant'});go(y);
 const after=(m,key,inside)=>{let seen=false;for(const [k,b] of m){if(seen&&!inside.contains(b.el))return k;if(k===key)seen=true}return null};
 const nextGone=goneKey?after(old,goneKey,gone):null;
 {const now=workBlocks(),n=nextGone&&now.get(nextGone);let to=aim?.(now,old,pin);if(to==null&&n&&!swap)to=Math.min(scrollY,scrollY+n.top-Math.min(old.get(nextGone).top,pinEnd(n.el)+10));if(to!=null&&Math.abs(to-scrollY)>1)go(Math.max(0,to))}
 if(calm)return Promise.resolve();
 {const room=Math.floor(document.documentElement.scrollHeight-scrollY-main.getBoundingClientRect().bottom);main.style.overflow=room>0&&CSS.supports('overflow-clip-margin','1px')?'clip':'visible clip';main.style.overflowClipMargin=Math.max(0,room)+'px'} // a block still on its way down must not make the page longer: a phone then sprang back to the old scroll place
 const mine=w.gliding={};
 const now=workBlocks(),runs=[],run=(el,frames)=>runs.push(el.animate(frames,GLIDE)),cut=(a,b)=>'inset('+Math.max(0,a)+'px 0px '+Math.max(0,b)+'px 0px)',px=n=>'translateY('+n+'px)';
 const inEl=enter?main.querySelector(enter):null,inKey=inEl&&[...now].find(([,b])=>b.el===inEl)?.[0],nextIn=inKey?after(now,inKey,inEl):null,dys=new Map();
 for(const [k,b] of now){if(still&&b.el.closest('.work-split'))continue;const o=old.get(k),up=b.el.parentElement.closest('#inlineComposer'),base=up?dys.get(up)||0:0;let from=null,to=null;
  if(k===inKey){const spot=swap&&goneKey?old.get(goneKey):{top:old.get(nextIn)?.top??b.top,h:0};b.dy=spot.top-b.top;from={opacity:swap?1:0,clipPath:cut(0,b.h-spot.h)};to={opacity:1,clipPath:cut(0,0)}}
  else if(o){b.dy=o.top-b.top;if(k==='inlineComposer'&&b.h-o.h>2){from={clipPath:cut(0,b.h-o.h)};to={clipPath:cut(0,0)}}}
  else if(inEl?.contains(b.el))continue;else{b.dy=0;from={opacity:0};to={opacity:1}}
  dys.set(b.el,b.dy);const dy=b.dy-base;if(Math.abs(dy)>.5||from)run(b.el,[{transform:Math.abs(dy)>.5?px(dy):'none',...from},{transform:'none',...to}])}
 // the panel that closed is kept for the length of the motion, under the cards that slide over its place
 const n=nextGone&&now.get(nextGone);if(gone&&n){const g=old.get(goneKey),first=old.get(nextGone);for(const el of [gone,...gone.querySelectorAll('[id]')])el.removeAttribute('id');gone.inert=true;gone.setAttribute('aria-hidden','true');Object.assign(gone.style,{position:'fixed',top:g.top+'px',left:g.left+'px',width:g.w+'px',height:g.h+'px',margin:0,zIndex:'auto',pointerEvents:'none'});n.el.before(gone);
  const over=pin-g.top>8,spot=swap&&inKey?now.get(inKey):null,dy=spot?spot.top-g.top:over?n.top-first.top:n.top-g.top;
  run(gone,[{transform:'none',opacity:1,clipPath:cut(over&&!spot?pin-g.top:0,0)},{transform:px(dy),opacity:0,clipPath:spot?cut(0,g.h-spot.h):over?cut(Math.min(g.h,n.top-g.top-dy),0):cut(0,g.h)}])}
 if(oldCells){const x=n=>'translateX('+n+'px)';for(const [id,list] of rowCells()){const was=oldCells.get(id);if(!was)continue;if(!w.selectMode)fadeLost(list.row,was.lost,220);list.forEach((c,i)=>{const d=(was[i]?.x??c.x)-c.x;if(Math.abs(d)>.5)run(c.el,[{transform:x(d)},{transform:'none'}])});run(list[0].el.parentElement.querySelector('.card-line'),[{overflow:'visible'},{overflow:'visible'}])}
  if(w.selectMode)for(const el of main.querySelectorAll('.work-target input[data-select]'))el.animate([{opacity:0,scale:'.8'},{opacity:0,scale:'.8',offset:.3},{opacity:1,scale:'1'}],{duration:220,easing:GLIDE.easing})}
 return Promise.all(runs.map(a=>a.finished.catch(()=>{}))).then(()=>{if(gone?.style.position==='fixed')gone.remove();if(w.gliding===mine)main.style.overflow=main.style.overflowClipMargin=''})}
// opened by 카드 직접 작성 / 다른 덱에서 가져오기 / 파일 첨부: the panel ends up just under the pinned bars (user 2026-12-12)
const underBars=key=>now=>{const b=now.get(key);if(!b)return null;const by=b.top-pinEnd(b.el)-10;return Math.abs(by)<8?null:scrollY+by};
// 선택 on/off: the bar opens under the tools (phones: in their place) and the rows make room for the tick boxes. Down in the list, the rows stay where they are.
const selectGlide=w=>{const on=w.selectMode,swap=matchMedia('(max-width:600px)').matches,bar='.work-target>.selectionbar',tools='.workshop>.unified-tools';return glideWork(w,draw,{enter:on?bar:swap?tools:'',leave:on?swap?tools:'':bar,swap,cells:true,aim:(now,old,pin)=>{const a=old.get('card'),b=now.get('card');return a&&b&&a.top<pin-1?scrollY+b.top-a.top:null}})};
// a new card to write: it opens above the button, which stays under the finger unless the new card would start behind the pinned bars
function growBulk(w,fn){if(ctx.route!=='deck'||!w.inlineBulk)return fn();let p;const n=w.bulk.rows.length;glideWork(w,()=>{p=fn();return w.bulk?.rows.length>n},{enter:'#inlineComposer .bulk-card:nth-last-child(1 of .bulk-card)',aim:(now,old)=>{const end=m=>[...m].filter(([,b])=>b.el.parentElement?.matches('.inline-compose')).pop()?.[1],card=[...now.values()].filter(b=>b.el.matches('.bulk-card')).pop(),a=end(old),b=end(now);return a&&b&&card?Math.max(scrollY,scrollY+Math.min(b.top-a.top,card.top-pinEnd(card.el)-10)):null}});return p}
// 닫기 on the writing area, then 첨부 (or the deck settings) at once: the press waits for the close instead of being dropped (2026-12-23)
async function toggleWorkPanel(w,key,selector){if(w.panelToggling&&w.composerGone){await w.composerGone;if(ctx.work!==w||ctx.route!=='deck')return}if(w.panelToggling)return;w.panelToggling=true;try{const open=!w[key];w[key]=open;const moved=glideWork(w,draw,open?{enter:selector,aim:key==='attachOpen'?underBars('attachPanel'):null}:{leave:selector});if(!open)await moved}finally{w.panelToggling=false}}
async function closeComposer(w){if(w.panelToggling||w.composerClosing)return;w.panelToggling=true;w.composerClosing=true;let drawn=false;let gone;w.composerGone=new Promise(r=>gone=r);const button=()=>main.querySelector('[data-action="write-cards"]');if(button())button().disabled=true;try{const previous=w.bulk;const unchanged=discardUnchangedBulk(w);if(unchanged)w.bulk=previous;if(previous&&!unchanged&&!await confirm('작성 영역을 닫을까요?','아직 넣지 않은 카드 내용은 사라져요.','닫기'))return;if(ctx.work!==w||ctx.route!=='deck')return;const panel=main.querySelector('#inlineComposer');if(panel)panel.inert=true;w.bulk=null;w.inlineBulk=false;try{await w.persistDrafts()}catch(err){w.bulk=previous;w.inlineBulk=!!previous;throw err}if(ctx.work!==w||ctx.route!=='deck')return;w.composerClosing=false;drawn=true;const moved=glideWork(w,draw,{leave:'#inlineComposer'}),bt=button();if(bt)bt.disabled=true;await moved;if(bt?.isConnected)bt.disabled=false /* 작성 stays off until the cards have settled, as it was before: a press in between was silently dropped */}finally{w.panelToggling=false;w.composerClosing=false;w.composerGone=null;if(!drawn&&ctx.work===w&&ctx.route==='deck')w.draw();gone()}}
async function workshopAction(w,d){
 const a=d.action,selected=()=>[...w.selected].map(x=>x.slice(5)).filter(id=>w.state.cards.some(c=>c.id===id));
 switch(a){
 case'work-commit':{if(w.committing)return true;if(w.workshop.attachments?.length){const q=main.querySelector('.attachment-queue');q?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});toast('아직 넣지 않은 파일이 '+w.workshop.attachments.length+'개 있어요. 넣거나 빼 주세요.');return true}if(!String(w.workshop.name||'').trim()){toast('덱 이름을 입력해 주세요.');const box=$('#workName');box?.focus({preventScroll:true});box?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});return true}
 if(workshopStale(ctx.state,w.workshop)&&item(ctx.state,'deck',w.deckId)){if(await askStale('여기서 저장하면 다른 곳에서 바꾼 내용이 사라져서 저장하지 않았어요. 필요한 글은 복사해 두고 최신 덱에서 다시 고쳐 주세요. <b>최신 덱으로 열기</b>를 누르면 쓰던 내용은 버려요.',{cancel:'쓰던 내용 보기'})===true&&ctx.work===w){const id=w.deckId;w.discarding=true;ctx.drafts=ctx.drafts.filter(x=>x.id!==w.workshop.id);ctx.work=null;await openWorkshop(id)}return true}
 const writing=!!(w.bulk||w.editing);w.committing=true;try{await w.waitForMutations();if(!await takeWriting(w))return true;if(!w.bulk)w.inlineBulk=false;w.persistDrafts().catch(()=>{}) /* the draft is kept in case the save below fails; written beside it, not before it */;const draft=w.workshop,plan=workshopLinkedPlan(ctx.state,draft,{includeShared:!!ctx.sharedDrive?.isAdmin}),targets=await chooseLinkedDecks(plan,draft.deckId,draft.name);if(targets===null)return true;
 const keptIds=new Set(draft.workspace.cards.map(c=>c.id)),removedIds=draft.existing?ctx.state.cards.filter(c=>c.deckId===draft.deckId&&!keptIds.has(c.id)).map(c=>c.id):[],delPlan=removedIds.length?M.linkedDeletePlan(ctx.state,removedIds,draft.deckId,[],{includeShared:!!ctx.sharedDrive?.isAdmin}):[],delDecks=delPlan.length?await chooseLinkedDecks(delPlan,draft.deckId,draft.name,{mode:'delete'}):[];if(delDecks===null)return true;
 const result=await mutate(s=>{if(JSON.stringify(workshopLinkedPlan(s,draft,{includeShared:!!ctx.sharedDrive?.isAdmin}))!==JSON.stringify(plan))throw Error('연결된 덱이 바뀌었어요. 다시 저장해 주세요.');const deck=commitWorkshop(s,draft);M.applyLinkedEdits(s,plan,targets,validateCard);const extraDel=M.linkedDeleteIds(s,delPlan,delDecks);if(extraDel.length)M.trashItems(s,extraDel.map(id=>({kind:'card',id})));return deck},{render:false,linked:linkedAnswer(plan,targets,delPlan,delDecks)});const rowsOf=x=>x.kind==='pdf'?x.rows||[]:[x],own=w.drafts.length?await photos.fill(w.state,w.drafts.flatMap(rowsOf).flatMap(M.cardRefs),{strict:false}):w.state,unfinished=w.drafts.map(x=>{const out=structuredClone(x);out.deckId=result.id;for(const row of out.kind==='pdf'?out.rows||[]:[out])for(const side of ['frontMedia','backMedia','originalMedia'])if(row[side])row[side]=row[side].map(ref=>own.media[ref]?.data||ref);for(const row of out.kind==='pdf'?out.rows||[]:[out])if(Array.isArray(row.optionMedia))row.optionMedia=row.optionMedia.map(l=>(Array.isArray(l)?l:[]).map(ref=>own.media[ref]?.data||ref));return out});ctx.drafts=ctx.drafts.filter(x=>x.id!==draft.id);ctx.drafts.push(...unfinished);ctx.work=null;ctx.folderId=result.folderId;if(draft.existing)goBack();else route('home');toast(draft.existing?'변경사항을 저장했어요.':'덱을 만들었어요.');await persistDrafts() /* the deck itself is saved by now: only its draft is cleared behind the page */}finally{w.committing=false;if(writing&&!w.bulk&&!w.editing&&ctx.work===w){if(ctx.route==='deck')w.draw();else route('deck')}}break}
 case'attachment-open':await openAttachment(w,d.id);break;
 case'import-apply':await reviewAttachment(w);break;
 case'ai-fix':await aiFix(w.deckId,{w});break;case'ai-fix-selected':{const ids=selected();if(ids.length)await aiFix(w.deckId,{w,ids:new Set(ids)});break}
 case'attachment-remove':{if(w.attachmentBusy||w.inlineBulk&&w.bulk)break;if(!await confirm('첨부파일을 제외할까요?','이 파일의 카드는 덱에 들어가지 않아요.','삭제'))break;const draft=w.workshop;if(draft.activeAttachment===d.id){w.bulk=null;w.drafts=w.drafts.filter(x=>x.attachmentId!==d.id);w.pdf=null;draft.activeAttachment=null}draft.attachments=(draft.attachments||[]).filter(x=>x.id!==d.id);w.draw();await w.persistDrafts();break}
 case'write-cards':{if(w.composerClosing||w.panelToggling)break;if(w.workshop.activeAttachment){toast('첨부파일 처리를 먼저 마쳐 주세요.');break}if(w.inlineBulk&&w.bulk){await closeComposer(w);break}if(w.workshop.shelf?.open)await shelfAction(w,{action:'work-copy'});if(w.attachOpen)await toggleWorkPanel(w,'attachOpen','#attachPanel');w.selectMode=false;w.selected.clear();w.inlineBulk=true;glideWork(w,()=>{if(w.bulk)w.draw();else openBulk(w,false);if(!w.bulk.edit)focusBulk(w.bulk.rows.length-1,{scroll:false})},{enter:'#inlineComposer',aim:underBars('inlineComposer')});await w.persistDrafts();break}
 case'bulk-back':if(w.inlineBulk)await closeComposer(w);break;
 case'compose-mode':{if(!w.inlineBulk||!w.bulk||w.bulk.edit===(d.value==='edit'))break;if(d.value==='edit'&&!w.state.cards.length)break;if(!discardUnchangedBulk(w)&&!await confirm('작성 방식을 바꿀까요?','지금 쓰던 내용은 지워져요.','바꾸기'))break;glideWork(w,()=>{openBulk(w,d.value==='edit');if(!w.bulk.edit)focusBulk(0,{scroll:false})});await w.persistDrafts();break}
 case'work-info':await toggleWorkPanel(w,'infoOpen','.work-more');break;
 case'empty-add':main.querySelector('.unified-tools [data-action="'+d.value+'"]')?.click();break;
 case'attach-file':await toggleWorkPanel(w,'attachOpen','#attachPanel');break;
 case'copy-ai-tips':await copyTips();break;
 case'copy-ai-format':{const ask=d.mode==='ask',ok=await copyText(ask?AI_FORMAT_PROMPT+AI_ASK:AI_FORMAT_PROMPT);toast(!ok?'복사하지 못했어요.':ask?'AI에게 보낼 글을 복사했어요. AI 채팅에 붙여넣고 자료를 함께 올리세요.':'카드 JSON 형식을 복사했어요. AI에게 붙여넣고 자료를 함께 주세요.');if(ok&&ask)main.querySelector('.ai-step[data-step="1"]')?.classList.add('done');break}
 case'ai-paste-go':{const t=main.querySelector('#aiPaste');if(t)await takeAiAnswer(w,t.value);break}

 case'attach-guide':await ask('첨부 가이드','<div class="file-guide"><p class="muted">자료에 맞는 파일을 고르면 알맞은 화면이 열려요. 파일은 이 기기 안에서만 읽어요.</p><section><h3>'+icon('pdf')+' PDF · 이미지 또는 문제 자료</h3><p>문제와 정답이 번갈아 나오는 PDF가 가장 잘 돼요. 쪽을 짝지어 사진 카드로 만들거나, 앞쪽 절반(문제)과 뒤쪽 절반(정답)을 이을 수 있어요. 스캔한 사진 속 글자는 읽지 못해요.</p><small>최대 150MB · 만든 카드를 확인한 뒤 넣어요</small></section><section><h3>'+icon('json')+' JSON · 카드 데이터</h3><p>AI가 만들어 준 카드 파일이에요. 형식은 ‘AI용 JSON 형식 복사’가 AI에게 알려 주니 직접 쓸 필요는 없어요. 직접 쓴다면 아래처럼.</p><pre>'+esc(JSON.stringify([{front:'문제',back:'정답',note:'카드 제목',type:'basic'},{type:'mcq',front:'옳은 것을 모두 고르세요.',options:['A','B','C','D','E','F'],correctIndices:[1,5]}],null,2))+'</pre></section><section><h3>'+icon('json')+' ZIP · 사진을 나눠 쓰는 카드</h3><p>한 사진의 이름표를 하나씩 가리고 묻는 카드 묶음이에요. cards.json과 사진 폴더(media)를 함께 압축한 파일이고, 넣기 전에 카드 수와 가린 모습을 보여 드려요. 만드는 법도 ‘AI용 JSON 형식 복사’에 들어 있어요.</p><small>최대 1GB · 사진 하나에 30MB</small></section><section><h3>'+icon('table')+' CSV / TSV · 표 형태 자료</h3><p>엑셀이나 스프레드시트의 표예요. 첫 칸은 문제, 둘째 칸은 정답, 셋째 칸은 카드 제목(없어도 돼요). 한글이 깨지면 UTF-8로 저장해 주세요.</p><pre>front,back,note\nAxillary nerve,액와신경,카드 제목</pre><small>JSON · CSV · TSV 최대 200MB</small></section><p class="small muted">이미 있는 카드가 들어 있으면 새로 만들지 않고 그 카드를 고쳐요. {"id":"…","delete":true}로 적힌 카드는 지워요. 바뀌고 지워지는 내용을 먼저 보여 드려요.</p><p class="small muted">넣은 카드는 ‘변경사항 저장’(새 덱은 ‘덱 만들기’)을 눌러야 덱에 저장돼요.</p></div>',{ok:'확인'});break;
 case'edit-card':{const c=w.state.cards.find(x=>x.id===d.id);if(!c)break;if(c.type==='occlusion'){await openEditor(w,d.id);break}const r=await quickCardForm(w,c,w.state);if(!r)break;if(r.updated)await w.mutate(state=>{const i=state.cards.findIndex(x=>x.id===c.id);if(i<0)throw Error('그사이 카드가 바뀌었어요. 다시 고쳐 주세요.');for(const [k,data] of Object.entries(r.fresh))M.putMedia(state,k,data);state.cards[i]={...r.updated,star:state.cards[i].star}});if(r.detail){await openEditor(w,c.id);if(w.editing)await editorAction(w,{action:'annotate',...r.detail});break}toast('카드를 고쳤어요'+saveHint(w));break}


 case'select-mode':w.selectMode=!w.selectMode;w.selected.clear();w.draw();break;
 case'select-all':w.selected=w.selected.size===w.visible.length?new Set():new Set(w.visible.map(x=>'card:'+x.id));pickChanged();break;
 case'star':await w.mutate(s=>M.setFavorite(s,'card',d.id),{render:false,shown:()=>paintWorkStar(w,d.id)});break;
 case'duplicate':await w.mutate(s=>M.duplicate(s,'card',d.id));break;
 case'bulk-copy':await w.mutate(s=>selected().forEach(id=>M.duplicate(s,'card',id)));break;
 case'work-export':case'share-selected':case'export-json':case'export-pdf':{const ids=a==='work-export'?w.state.cards.map(c=>c.id):selected();if(!ids.length)break;const name=String(w.workshop?.name||w.state.decks[0]?.name||'덱').trim()||'덱';const how=a==='export-pdf'?'pdf':a==='export-json'?'json':await exportChooser(ids.length,{fix:true,zip:covered(w.state,ids)});if(!how)break;if(how==='fix'){await aiFix(w.deckId,{w,ids:a==='work-export'?null:new Set(ids)});break}if(how==='pdf'){const set=new Set(ids),cards=w.state.cards.filter(c=>set.has(c.id));await printDecks(await withPhotos({media:{...ctx.state.media,...(w.state.media||{})}},cards),[{name,description:w.state.decks[0]?.description,cards}],{back:a!=='export-pdf'&&pdfBack});break}const whole={...w.state,media:{...ctx.state.media,...(w.state.media||{})}};if(covered(w.state,ids)){await exportPack(whole,[{name,ids}],name+(ids.length<w.state.cards.length?' 카드 '+ids.length+'장':''));break}const full=await withPhotos(whole,w.state.cards.filter(c=>ids.includes(c.id)));downloadJSON(M.exportFile([{name,cards:M.exportCards(full,ids)}]),name+(ids.length<w.state.cards.length?' 카드 '+ids.length+'장':''));toast('카드 '+ids.length+'장을 JSON으로 내보냈어요.');break}
 case'bulk-star':{const ids=selected(),v=ids.some(id=>!w.state.cards.find(c=>c.id===id)?.star);await w.mutate(s=>ids.forEach(id=>M.setFavorite(s,'card',id,v)));break}
 case'delete':case'bulk-delete':{const ids=a==='delete'?[d.id]:selected();if(!ids.length)break;if(await confirm('카드 '+ids.length+'장을 삭제할까요?','덱을 저장할 때 함께 적용돼요. 이미 있던 카드는 휴지통에서 복구할 수 있어요.','삭제')){await w.mutate(s=>{s.cards=s.cards.filter(c=>!ids.includes(c.id))},{ready:()=>w.selected.clear()});const step=w.workshop.history.undo.at(-1);
  toast('카드 '+ids.length+'장을 지웠어요',async()=>{if(ctx.work!==w){toast('덱 편집을 나가서 되돌리지 못했어요.');return}if(w.workshop.history.undo.at(-1)!==step){toast('그 뒤에 바꾼 것이 있어요. 도구 줄의 실행 취소로 차례로 되돌려 주세요.');return}await shelfAction(w,{action:'work-undo'})})}break}
 default:return false
 }return true
}

window.addEventListener('blur',resetTransientUI);
window.addEventListener('pagehide',resetTransientUI);
window.addEventListener('pageshow',e=>{touchUI();if(e.persisted)resetTransientUI()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){resetTransientUI();if(ctx.route==='study')pauseStudy(ctx).catch(fail);if(ctx.work)ctx.work.persistDrafts().catch(fail)}else{touchUI();if(ctx.route==='study'&&ctx.session&&!ctx.session.complete)ctx.session.clock=Date.now()}});

function bindMobileStudy(){
 const dock=main.querySelector('.study-dock');if(!dock)return;
 const question=main.querySelector('.active-study>.study-stage>.question')||main.querySelector('.question'),body=question?.querySelector('.photo-mcq-options')||question?.querySelector('.study-question-body');
 {const pf=ctx.peekFit;ctx.peekFit=null;if(pf&&question&&pf.id===ctx.session?.ids?.[ctx.session.i]){question.setAttribute('style',pf.style);question.dataset.peekFit='1'}} // swiped in: keep the stand-in's sizes so nothing jumps
 if(question)question._ghost=fitGhost(ctx);let frame=0;const fitText=makeFitter(question,dock);
 ctx.fitCard=el=>makeFitter(el,dock)(); // the swipe's stand-in of the next card is sized exactly like the real one (2026-12-13 '잠깐 보이는 카드랑 막상 보였을 때가 달라져')
 if(question)question._fitText=fitText; // study reveal animations size the text before deciding how to animate
 const measure=()=>{if(!dock.isConnected)return;dock.parentElement.style.setProperty('--dock-h',dock.getBoundingClientRect().height+'px');cancelAnimationFrame(frame);frame=requestAnimationFrame(fitText)};
 question?.addEventListener('load',e=>{if(e.target.tagName==='IMG'&&dock.isConnected){fitText.again();measure()}},true); // a late photo: measure again, but a size already measured with all photos in (the stand-in's) is reused // a photo that loads late changes how much fits
 try{fitText()}catch(err){console.warn(err)} // size the new card right away — waiting for the next frame left the old card's size on screen (and slow CI read it: 21 vs 22px)
 measure();if('ResizeObserver' in window){const observer=new ResizeObserver(()=>{if(!dock.isConnected){observer.disconnect();return}measure()});observer.observe(dock);if(question)observer.observe(question);if(body)observer.observe(body);if(dockObserver)dockObserver.disconnect();dockObserver=observer}document.fonts?.ready?.then(()=>{if(dock.isConnected){fitText.reset();measure()}});
}
const fitCache=new Map();let shownAnswer=null; // the answer on screen: its words, the window and the size it was first shown at (makeFitter holdAnswer)
// Sizes the text (and photos) of one study card so it fits its box; works on any card element (the real one, or the swipe's stand-in).
function makeFitter(question,dock){
 const body=question?.querySelector('.photo-mcq-options')||question?.querySelector('.study-question-body');let signature='',fitWin='',fitTimes=[],skipCache=false;
 const image=!!question?.classList.contains('study-type-image'),bare=image&&question.classList.contains('no-photo'),VARS=['--study-fit-font','--fit-img-h','--choice-img-h','--fit-tight','--ans-line'];
 // A photo still on its way is measured as nothing: the text took its room, and shrank the moment the photo came (user 2026-12-26 '답 글씨가 확 크게 공개됐다가 갑자기 딱 작아지는데').
 // While measuring it is held at the height being tried (.img-late), and an answer already on screen keeps its size when the photo is in.
 const late=()=>[...question.querySelectorAll('.study-question-body img')].filter(i=>!i.complete||i.src.includes('#cold-'));let kept=null,lates=[];
 const tight=on=>{on?question.style.setProperty('--fit-tight','1'):question.style.removeProperty('--fit-tight');question.classList.toggle('fit-tight',!!on)}; // last resort for many choices: slimmer rows (kept with the sizes, so a redraw has it at once)
 // 정답은 한 줄로 (user 2026-12-26 '두 줄 안 되게 글씨 크기 줄여줘 … 너무 줄이진 말고 길면 적당한 크기에서 타협'): --ans-line is the size at which this answer fits one line
 // (with its 정답 tag beside it, else under the tag). An answer that would need less than the floor stays at the floor, on two lines. Measured with the answer put in ahead (ghost), so it is settled before the answer shows.
 const answerLine=phone=>{question.style.removeProperty('--ans-line');question.style.removeProperty('--ans-cap');const a=image?question.querySelector('.img-answer-row .img-answer'):null,main=a?.closest('.img-answer-main');if(!a)return;const floor=phone?19:26;
  const top=Math.ceil(parseFloat(getComputedStyle(a).fontSize)),tag=getComputedStyle(a).flexBasis==='100%'?null:main.querySelector('.img-answer-label') /* (phone, no photo: always on its own line) */,beside=tag?tag.getBoundingClientRect().width+(parseFloat(getComputedStyle(main).columnGap)||0):0;
  question.classList.add('fit-ansline');a.style.minWidth='9999px';const room=main.getBoundingClientRect().width;a.style.minWidth='';
  const wide=n=>{question.style.setProperty('--ans-try',n+'px');return a.getBoundingClientRect().width}, // really drawn at that size: the system font sets small letters wider apart than big ones
   fit=w=>{let n=top;for(let k=0;k<6&&n>=floor;k++){const x=wide(n);if(x+1<=w)return n;n=Math.min(n-.5,Math.floor(n*(w-1)/x*2)/2)}return 0};
  const px=room>0?fit(room-beside)||fit(room)||floor:0;question.classList.remove('fit-ansline');question.style.removeProperty('--ans-try');if(px&&px<top)question.style.setProperty('--ans-line',px+'px')};
 // An answer that is on screen never gets bigger, whatever changes around it: the game pane or the menu opening, a photo coming in, the card drawn again after a save
 // (user 2026-12-26 '공개될 때 작았다가 커지기도 하네': 37px, then 40px 0.3s later, when the card had become wider). It may only give way when the line has become too short for it.
 const holdAnswer=()=>{question.style.removeProperty('--ans-cap');const a=image&&question.isConnected&&!question.closest('.swipe-peek-stage')?question.querySelector('.img-answer-row:not(.is-pending) .img-answer'):null;if(!a){if(image&&question.isConnected&&!question.closest('.swipe-peek-stage'))shownAnswer=null;return}
  const key=a.textContent+'|'+innerWidth+':'+innerHeight,px=parseFloat(getComputedStyle(a).fontSize);if(shownAnswer?.key===key&&shownAnswer.px<px)question.style.setProperty('--ans-cap',shownAnswer.px+'px');else shownAnswer={key,px}};
 const size=()=>{if(!dock.isConnected||!question?.isConnected||!body||question._still)return;sxPre(question);question.classList.toggle('fit-tight',question.style.getPropertyValue('--fit-tight')==='1');const phone=innerWidth<=850,fit=question.classList.contains('study-fit')||question.classList.contains('photo-mcq')&&(innerWidth>=851||phone);if(!fit)return;if(question.dataset.peekFit&&[...question.querySelectorAll('img')].some(i=>!i.complete||i.src.includes('#cold-')))return; /* swiped-in card: wait for its photos instead of fitting without them for a frame (text jumped) */const stacked=phone||innerWidth>=851&&question.classList.contains('has-side-answer')&&question.classList.contains('study-fit')&&(matchMedia('(max-width:1099px), (max-height:579px)').matches||document.body.classList.contains('split-narrow')),box=stacked?question:body; // phone (2026-12-12 '스크롤 안 되게'): the whole card must fit the fixed screen // half-screen desktop: the answer sits under the choices, so the whole card must fit
  const constrained=stacked||getComputedStyle(body).overflowY==='auto'||question.classList.contains('flipping');const mcq=question.classList.contains('study-type-mcq')||question.classList.contains('study-type-text')||question.classList.contains('study-type-image'),photos=!!question._ghost?.photo||!!question.querySelector('.choice-media img')||(question.classList.contains('study-type-basic')||question.classList.contains('study-type-text')||question.classList.contains('study-type-image'))&&!!question.querySelector('.study-question-body img')||phone&&!!question.querySelector('.photo-mcq-media img'),photoVar=question.querySelector('.choice-media img')?'--choice-img-h':'--fit-img-h',max=bare?(phone?Math.round(Math.max(18,Math.min(24,innerWidth*.05))):Math.round(Math.max(20,Math.min(32,innerWidth*.024)))):mcq?(innerWidth<=600?17:innerWidth<=850?19:photos?22:!image&&innerWidth>=1100&&innerHeight>=1000&&!document.body.classList.contains('split-narrow')?30 /* a tall screen left half the card empty (2026-12-23) */:25):question.classList.contains('study-type-cloze')?(innerWidth<=600?19:innerWidth<=850?21:32) /* cloze one step smaller — fewer line breaks (2026-12-15) */:(innerWidth<=600?25:innerWidth<=850?28:36),min=phone?(mcq?12:15):bare||stacked?16:mcq?(photos?14:13):18;const key=[box.clientWidth,box.clientHeight,body.clientWidth,body.clientHeight,innerWidth,innerHeight,constrained].join(':');if(key===signature)return;{const now=performance.now();fitTimes=fitTimes.filter(t=>now-t<1500);if(fitTimes.length>=6)return;fitTimes.push(now)} /* a scrollbar that comes and goes can make the fit ping-pong (CI, classic scrollbars): six refits in 1.5s and it stops */const win=innerWidth+':'+innerHeight;if(question.dataset.fitSize&&question.querySelector('.photo-fold[open]')&&fitWin===win)return; /* opening the photo fold (its photo loads, boxes resize) must never change the text size — CI 2026-12-13 saw 21→22px; only a window resize refits */signature=key;fitWin=win;
  if(phone&&question.classList.contains('has-side-answer')&&question.style.getPropertyValue('--study-fit-font')&&question.style.getPropertyValue('--fit-win')===win){skipCache=false; /* phone: grading an MCQ keeps the question's text and photo exactly the size they were (2026-12-13 '글씨크기도 달라져 … 완전히 달라지지 않게') — the answer line and its explanation fold away (the coloured choices already show the answer; '해설 보기' sits where the type tag was), and the card scrolls inside only if even that is not enough */
   const kept=[question,body].map(e=>[e,e.scrollTop]);question.classList.add('fit-measuring');try{question.classList.remove('exp-folded');if(!(box.scrollHeight<=box.clientHeight+2)&&!question.classList.contains('exp-open')&&question.querySelector('.explanation-text'))question.classList.add('exp-folded');question.dataset.fitSize=question.style.getPropertyValue('--study-fit-font')}finally{question.classList.remove('fit-measuring');for(const [e,t] of kept)if(e.scrollTop!==t)e.scrollTop=t}return}
  const fresh=skipCache;skipCache=false;const ghost=question._ghost&&(!question._ghost.mcq||!!question.style.getPropertyValue('--sx-pw'))?question._ghost:null; /* a phone MCQ is measured without its answer instead (asOpen) */let h=0;for(const c of question.textContent+(ghost?.key||''))h=(h*31+c.charCodeAt(0))|0;const ck=key+'|'+question.className.replace(/\b(fit-measuring|fit-as-open|fit-tight|fit-over|flipping|stuck|exp-folded)\b/g,'').replace(/\s+/g,' ')+'|'+h+'|'+question.querySelectorAll('img').length+'|'+question.querySelectorAll('details[open]:not(.lab-fold)').length+(ghost?'|g':''),hit=!fresh&&kept?.win!==win&&fitCache.get(ck); /* the same card at the same size was measured before (holding ‹ ›, swiping back and forth, the swipe's stand-in): reuse it — no measuring, no jank, and exactly the same size every time */
  if(hit){for(const v of VARS)hit[v]?question.style.setProperty(v,hit[v]):question.style.removeProperty(v);question.classList.toggle('fit-tight',!!hit['--fit-tight']);question.classList.toggle('exp-folded',hit.folded);question.dataset.fitSize=hit['--study-fit-font'];question.style.setProperty('--fit-win',win);return}
  const set=n=>question.style.setProperty('--study-fit-font',n+'px'),shown=image&&!!question.querySelector('.img-answer-row:not(.is-pending)'),top=shown&&kept?.win===win?Math.min(max,Math.max(min,kept.font)):max;if(!constrained){set(mcq?Math.min(max,innerWidth<=600?17:innerWidth<=850?19:22):max);return}const fold=question.querySelector('.photo-fold[open]');if(fold)fold.open=false; // size text as if the folded photo were closed, so opening it never shrinks the text
  const keptTops=[question,body,...question.querySelectorAll('.photo-mcq-options,.answer')].map(e=>[e,e.scrollTop]),keptY=scrollY; // measuring resizes the text up and down, which clamps scroll positions — put them back after
  // phone, a graded MCQ drawn fresh (came back to it, reopened the deck): size the text exactly as the unanswered card was sized — answer box and per-choice notes
  // hidden while measuring — then fold the explanation if it does not fit. Grading in place already keeps that size; coming back used to re-fit the
  // graded layout and the text (and explanation) shrank, 17px → 12px with choice notes (user 2026-12-17 '넘어갔다 돌아오면 해설 글씨 크기가 바뀌어').
  const asOpen=phone&&(question.classList.contains('has-side-answer')&&question.classList.contains('study-type-mcq')||question.classList.contains('study-type-cloze')&&!!question.querySelector('.study-text-stage>.answer'));
  // 검사 수치 is measured open whether it is folded or not: folding it still never changes the text size, and unfolded it no longer pushes the choices out of the card
  // (it used to be measured closed: a long one ran 175px past the card with the text still at its biggest, 2026-12-23).
  const labs=[...question.querySelectorAll('.lab-fold:not([open])')];let unghost=null;
  question.classList.add('fit-measuring');if(asOpen)question.classList.add('fit-as-open');try{for(const d of labs)d.open=true;unghost=ghost?.put(question);tight(false); // running reveal animations (transforms) must not count as overflow
  lates=late();for(const i of lates)i.classList.add('img-late');set(top);answerLine(phone);const fits=()=>box.scrollHeight<=box.clientHeight+2&&box.scrollWidth<=box.clientWidth+2;
  // Photo choices: keep the text readable and give the photos all the room that is left (biggest size that still fits); shrink text only if even small photos overflow.
  let photoFit=false,best=null;const setH=h=>question.style.setProperty(photoVar,h+'px'),low=phone?(photoVar==='--fit-img-h'?64:52):photoVar==='--fit-img-h'?90:84;if(photos){const high=Math.max(low,question.classList.contains('study-type-image')?Math.round(innerHeight*.85) /* 사진 구조 맞히기: the photo is the question — as big as fits (2026-12-18) */:Math.min(480,Math.round(innerHeight*.55)));best=()=>{setH(high);if(fits())return high;const oHigh=box.scrollHeight;setH(low);if(!fits())return 0;let lo=low,hi=high,o=oHigh-box.clientHeight-2,k=1; /* lo fits, hi overflows by o: step toward the edge along the measured slope (a few layouts instead of ~9 halvings — holding ‹ › past photo cards stuttered), then halve what is left: the same answer as a plain binary search */
   for(let n=0;n<4&&hi-lo>1;n++){const g=Math.max(lo+1,Math.min(hi-1,Math.floor(hi-Math.max(1,o)/k)));setH(g);if(fits())lo=g;else{const og=box.scrollHeight-box.clientHeight-2;if(hi-g>0&&o-og>0)k=(o-og)/(hi-g);hi=g;o=og}}
   while(hi-lo>1){const mid=(lo+hi)>>1;setH(mid);if(fits())lo=mid;else hi=mid}return lo};
   // a slightly smaller question font is worth it when it lets the photos grow noticeably
   const small=Math.max(min,17);let h=best();if(max>small&&!image /* its photo takes whatever room is left anyway: the question only shrank */){set(small);const h2=best();if(h2>=h*1.25&&h2>h)h=h2;else set(top)}if(h){setH(Math.max(low,h-4));photoFit=true} /* fits() allows 2px for rounding — that 2px became a real scrollbar on a single-photo card (user 2026-12-18 '사진 한 장인데 왜 스크롤이 돼'), so leave a little room */}
  question.classList.remove('exp-folded');const search=()=>{if(!photoFit&&!fits()){let lo=min,hi=top;set(min);if(!fits()&&question.querySelector('.choice'))tight(true);if(fits()){while(lo<hi){const mid=Math.ceil((lo+hi)/2);set(mid);if(fits())lo=mid;else hi=mid-1}set(lo)}}};search();if(best&&!photoFit&&!image){setH(Math.max(low,best()-4))} /* the text had to shrink, but a photo beside the choices still has its own room */
  if(asOpen){question.classList.remove('fit-as-open');if(!fits()&&!question.classList.contains('exp-open')&&question.querySelector('.explanation-text'))question.classList.add('exp-folded')}
  else if(phone&&!fits()&&!question.classList.contains('exp-open')&&question.querySelector('.explanation-text')){question.classList.add('exp-folded');set(top);search()} /* phone: a long explanation folds behind '해설 보기' rather than making the card scroll (2026-12-12) */if(fold)fold.open=true;if(shown)kept=lates.length?{win,font:parseFloat(question.style.getPropertyValue('--study-fit-font'))}:kept;question.dataset.fitSize=question.style.getPropertyValue('--study-fit-font');question.style.setProperty('--fit-win',win);if(!kept&&document.fonts?.status!=='loading'&&[...question.querySelectorAll('img')].every(i=>i.complete&&!i.src.includes('#cold-'))){const r={folded:question.classList.contains('exp-folded')};for(const v of VARS)r[v]=question.style.getPropertyValue(v);fitCache.set(ck,r);if(fitCache.size>400)fitCache.delete(fitCache.keys().next().value)}}finally{unghost?.();for(const i of lates)i.classList.remove('img-late');for(const d of labs)d.open=false;question.classList.remove('fit-measuring','fit-as-open');for(const [e,t] of keptTops)if(e.scrollTop!==t)e.scrollTop=t;if(scrollY!==keptY)scrollTo(scrollX,keptY)}
 };
 // After the sizes are set (or reused): is a computer 주관식 card still too long at its smallest text (then it may scroll — study noCardScroll), and on a phone
 // how far a question may move up to a wide photo that leaves its box half empty. The photo's box stays the whole card, so zooming still fills it (2026-12-23).
 const settle=()=>{if(!image||!body||!question.isConnected)return;const phone=innerWidth<=850;question.classList.toggle('fit-over',!phone&&body.scrollHeight>body.clientHeight+2);
  const fr=phone?body.querySelectorAll(':scope>.zoom-frame'):[],img=fr.length===1&&!fr[0].classList.contains('is-zoomed')&&fr[0].nextElementSibling&&fr[0].querySelector('img');let v=0;
  if(img?.naturalWidth&&getComputedStyle(body).display==='flex'){const H=fr[0].clientHeight,h=img.parentElement===fr[0]?Math.min(H,fr[0].clientWidth*img.naturalHeight/img.naturalWidth):Math.min(H,img.offsetHeight);v=Math.max(0,Math.round((H-h)/2)-8)}else if(fr[0]?.classList.contains('is-zoomed'))return;
  if((parseFloat(question.style.getPropertyValue('--lift'))||0)===v)return;question.classList.add('lift-set');question.style.setProperty('--lift',v+'px');for(const e of body.children)void getComputedStyle(e).translate;question.classList.remove('lift-set')};
 const fitText=()=>{size();holdAnswer();settle()};
 fitText.reset=()=>{signature='';skipCache=true};fitText.again=()=>{signature=''};fitText.free=()=>{fitTimes=[];fitWin='';shownAnswer=null} /* dragging the game pane's or the explanation's bar: every step may refit */;return fitText
}
let dockObserver;


async function attachWorkFiles(w,files){
 if(w.attachmentBusy||ctx.work!==w)return;if(w.bulk){toast('작성 중인 카드를 먼저 저장하거나 닫으세요.');return}
 if(files.some(f=>/\.(zip|json)$/i.test(f.name)))return withPack(files,'deck',r=>ctx.work===w?attachReady(w,r.files):null);return attachReady(w,files)}
async function attachReady(w,files){
 const d=w.workshop,valid=[],errors=[];
 for(const file of files){const ext=file.name.split('.').at(-1).toLowerCase(),limit=ext==='pdf'?150:200;if(!['pdf','json','csv','tsv'].includes(ext)){errors.push(file.name+' (지원하지 않는 형식)');continue}if(file.size>limit*1024*1024){errors.push(file.name+' (용량 초과)');continue}valid.push({id:M.id(),file,name:file.name,ext})}
 if(!valid.length){toast(errors.join(', ')||'넣을 수 있는 파일이 없어요.');return}
 d.attachments??=[];d.attachments.push(...valid);try{await w.persistDrafts()}catch(err){d.attachments=d.attachments.filter(x=>!valid.some(v=>v.id===x.id));throw err}
 if(errors.length)toast('제외: '+errors.join(', '));if(valid.length>1||valid[0].ext==='pdf'||d.activeAttachment)w.draw(); /* one card file is read and shown at once: drawing a deck of 300 cards twice in a row was half of the wait (2026-12-27) */if(!d.activeAttachment)await openAttachment(w,valid[0].id)
}
async function openAttachment(w,id){
 if(w.attachmentBusy||ctx.work!==w)return;const d=w.workshop,entry=d.attachments?.find(x=>x.id===id);if(!entry)return;
 if(d.activeAttachment&&d.activeAttachment!==id){toast('현재 첨부파일을 먼저 저장하거나 제외하세요.');return}
 if(w.bulk){if(d.activeAttachment===id)route('bulk');else toast('작성 중인 카드를 먼저 저장하세요.');return}
 w.attachmentBusy=true;w.inlineBulk=false;d.activeAttachment=id;let next=false,review=false;
 try{await w.persistDrafts();if(entry.ext==='pdf'){const saved=w.drafts.find(x=>x.kind==='pdf'&&x.attachmentId===id);if(saved)await resumePDFDraft(w,saved);else{openPDF(w);w.pdf.attachmentId=id;await pdfChange(w,{id:'pdfFile',files:[entry.file]})}}else{await importData(w,await M.readText(entry.file),{show:false,name:entry.name});if(!w.bulk)throw Error('파일에 카드가 없어요. 다른 파일인지 확인해 주세요.');
   // A file that updates cards already in this deck stops at a one-line summary under the file (수정 n장 · 새 카드 n장 · 그대로 n장)
   // and waits for 반영 (2026-12-20); nothing to change → nothing saved.
   const sum=w.bulk.importSummary;if(sum&&!sum.edit&&!sum.new&&!sum.delete){w.bulk=null;await w.finishAttachment();if(ctx.route!=='deck')route('deck');else w.draw();toast(entry.name+' · 바뀐 카드가 없어요'+(sum.same?' · 그대로 '+sum.same+'장':'')+(sum.missing?' · 이 덱에 없는 카드 '+sum.missing+'장':''));next=true}
   else if(sum){await w.persistDrafts();if(ctx.route!=='deck')route('deck');else w.draw();review=true}
   // JSON/CSV/TSV go straight into the deck — no review step (user 2026-12-11 '바로 업로드'); a card that can't be made opens the review instead
   else next=await saveAttachment(w,entry)}}
 catch(err){d.activeAttachment=null;entry.failed=true;await w.persistDrafts();if(ctx.work===w)route('deck');toast(entry.name+' · '+(err.message||'읽지 못했어요. 파일이 깨졌는지 확인해 주세요.'))}finally{w.attachmentBusy=false}
 if(review){await reviewAttachment(w);return}
 if(next&&ctx.work===w&&!d.activeAttachment){const more=d.attachments?.find(x=>!x.failed);if(more)await openAttachment(w,more.id)}
}
// Saves the active card file's rows as one step (one 실행 취소 undoes the whole file). Updated cards keep their ids, so 변경사항 저장 asks
// about linked decks once for all of them, as for any card edit. Returns true when the next file may open.
async function saveAttachment(w,entry){const sum=w.bulk?.importSummary,notice=sum?'':M.importNotice([w.bulk?.rows||[]]); /* with a summary the before/after window has already said it */
 let n=0;try{n=await bulkAction(w,{action:'bulk-save',direct:true})}catch(err){await w.persistDrafts();w.go('bulk');toast(entry.name+' · '+(err.message||'확인이 필요해요')+' — 고친 뒤 저장해 주세요');if(err.row>0)focusBulk(err.row);return false}
 w.bulk=null;await w.persistDrafts();if(ctx.route!=='deck')route('deck');else w.draw();toast(entry.name+' · '+(sum?importSummaryText(sum)+' 반영했어요':'카드 '+n+'장을 넣었어요'+(notice&&' · '+notice))+saveHint(w));return true}
async function applyImport(w){const d=w.workshop,entry=d.attachments?.find(x=>x.id===d.activeAttachment);if(w.attachmentBusy||!entry||!w.bulk?.importSummary)return;
 w.attachmentBusy=true;let next=false;try{next=await saveAttachment(w,entry)}finally{w.attachmentBusy=false}
 if(next&&ctx.work===w&&!d.activeAttachment){const more=d.attachments?.find(x=>!x.failed);if(more)await openAttachment(w,more.id)}}
// ---------- AI로 고치기 (user 2026-12-22): guide window → before/after window → saved. From the home the cards are saved right away (with 실행 취소);
// inside the deck editor they go into the draft like any other edit. Nothing changes until the before/after window is confirmed.
// 3장 고치고 1장 추가하고 2장 삭제: the last one ends the sentence
const fixCounts=(list,n)=>list.filter((_,i)=>n[i]).length?list.map((x,i)=>[n[i],...x]).filter(x=>x[0]).map(([k,mid,end],i,a)=>k+(i<a.length-1?mid:end)).join(' '):'';
async function reviewRows(state,rows,{ok='고치기',cancel='뒤로',note='',decks=null,moves=null,discard=null}={}){const items=reviewItems(state,rows);for(const x of items){const m=moves?.get(x.after);if(m){x.move=m;if(m.only)x.error=m.error||''}}
 // Which cards are taken is kept here, not read off the page: the window opens with the first cards and the rest are put in under them, a few each frame (2026-12-27: 1,821 at once froze it for 2s).
 const list=reviewList(items,{note,decks}),can=items.map(x=>!x.error),on=can.slice(),kind=items.map(kindOf),count=(...by)=>['edit','new','move','del'].map(k=>kind.reduce((n,x,i)=>n+(x===k&&by.every(l=>l[i])?1:0),0)),all=can.filter(Boolean).length,total=count(can);
 return ask('바뀌는 내용',list.head+list.rows(24)+'</ul>',{ok,cancel,discard,onOpen:()=>{const body=$('#modalBody'),ul=body.querySelector('.fix-list'),top=body.querySelector('#fixAll');body.classList.add('fix-body');dialog.scrollTop=0; /* the guide before it may have been scrolled down */
  const mark=b=>{const i=Number(b.dataset.fix);if(!b.disabled)b.checked=on[i];b.closest('.fix-item').classList.toggle('off',!b.disabled&&!on[i])};
  const sync=()=>{const now=count(can,on),n=now.reduce((a,x)=>a+x,0);body.querySelector('#fixCount').textContent=n===all?['고칠 카드 ','새 카드 ','옮길 카드 ','지울 카드 '].map((t,i)=>total[i]?t+total[i]+'장':'').filter(Boolean).join(' · '):all+'장 중 '+n+'장 고름';$('#modalOK').textContent=now.filter(Boolean).length>2?['수정 ','추가 ','이동 ','삭제 '].map((t,i)=>now[i]?t+now[i]:'').filter(Boolean).join(' · ')+' 적용':fixCounts([['장 고치고','장 '+ok],['장 추가하고','장 추가'],['장 옮기고','장 이동'],['장 지우고','장 삭제']],now)||ok; /* three or more in words is two lines on a phone */$('#modalOK').disabled=!n;top.checked=n===all&&n>0;top.indeterminate=n>0&&n<all};
  top.onchange=()=>{can.forEach((x,i)=>{on[i]=x&&top.checked});for(const b of ul.querySelectorAll('[data-fix]'))mark(b);sync()};
  ul.onchange=e=>{const b=e.target.closest('[data-fix]');if(!b)return;on[Number(b.dataset.fix)]=b.checked;mark(b);sync()};sync();
  const more=()=>{if(!ul.isConnected||!dialog.open||!list.left())return;const t=document.createElement('template'),end=performance.now()+5;let html='';do html+=list.rows(8);while(list.left()&&performance.now()<end);t.innerHTML=html;const fresh=[...t.content.querySelectorAll('[data-fix]')];ul.append(t.content);for(const b of fresh)if(!on[Number(b.dataset.fix)])mark(b);requestAnimationFrame(more)};
  if(list.left())setTimeout(()=>requestAnimationFrame(more),200)}, /* after the window has opened */
  readValues:()=>new Set(on.flatMap((x,i)=>x?[i]:[]))})}
const fixMemory=new Map(); // per deck, until the page closes: the request, what was copied, an answer that was not used yet, the parts already done
const fixedText=(rows,moves=null)=>{const x=rows.filter(r=>r.remove).length,m=rows.filter(r=>moves?.get(r)?.to).length,e=rows.filter(r=>r.cardId).length-x-m;return '카드 '+fixCounts([['장을 고치고','장을 고쳤어요.'],['장을 추가하고','장을 추가했어요.'],['장을 옮기고','장을 옮겼어요.'],['장을 지우고','장을 지웠어요.']],[e,rows.length-e-m-x,m,x])};
async function readFixAnswer(state,deckIds,text){const many=deckIds.length>1;
 if(/\[답하는 방법\]/.test(text)&&/\[카드\]/.test(text)){toast('AI에게 보낼 글이 그대로 들어왔어요. AI가 준 답을 복사해 주세요.');return null}
 const r=answerCards(text);if(!r.cards.length){toast(r.cut||r.broken?'AI 답의 JSON이 깨져 있어요. AI에게 “JSON만 다시 줘”라고 해 보세요.':'고친 카드가 든 답이 아니에요. AI가 되물었다면 채팅에서 대답한 뒤, 카드가 담긴 답을 통째로 복사해 오세요.');return null}
 const {rows,moves,gone,unmoved}=await fixRows(state,deckIds,r.cards);
 if(!rows.length){toast(unmoved?'옮길 카드가 어느 것인지 알 수 없어요. AI에게 “옮길 카드의 id도 적어 줘”라고 해 보세요.':gone===r.cards.length?(many?'고른 덱':'이 덱')+'의 카드가 아니에요. 다른 덱의 답인지 확인해 주세요.':'바뀐 카드가 없어요.');return null}
 return {rows,moves,note:[r.cut?'AI 답이 중간에 끊겨 끝까지 온 카드만 읽었어요. AI에게 “계속”이라고 하고 나머지도 넣어 주세요.':'',r.broken?'형식이 깨진 카드 '+r.broken+'장은 읽지 못했어요.':'',gone?(many?'고른 덱':'이 덱')+'에 없는 카드 '+gone+'장은 뺐어요.':'',unmoved?'어느 카드인지 확실하지 않은 '+unmoved+'장은 옮기지 않아요.':''].filter(Boolean).join(' ')}}
// Cards of an answer or a file → the rows to save, deck by deck (many: they may belong to, or move between, several decks)
async function fixRows(state,deckIds,cards,many=deckIds.length>1){const {groups,missing,moves:want=new Map(),unmoved=0}=many?splitByDeck(state,deckIds,cards):{groups:new Map([[deckIds[0],cards.map(({deck,...c})=>c)]]),missing:0},rows=[],moves=new Map();let gone=missing;
 for(const [deckId,cards] of groups){const h={state,deckId,bulk:null};await importData(h,JSON.stringify(cards),{show:false,fix:true});rows.push(...h.bulk.rows);gone+=h.bulk.importSummary.missing||0}
 // moves (row → {to} or {error}): on the card's own row when the answer also edits it, else on a row of its own. A deletion wins, as over an edit.
 for(const [id,m] of want){const row=rows.find(x=>x.cardId===id);if(row){if(!row.remove)moves.set(row,m);continue}const c=structuredClone(state.cards.find(x=>x.id===id)),alone={...c,cardId:id};rows.push(alone);moves.set(alone,{...m,only:true})}
 return {rows,moves,gone,unmoved}}
async function fixGuide({state,decks,name,ids,mem,note}){const labels=decks.length>1?deckLabels(state,decks):null,done=mem.parts.flatMap((p,i)=>p.done?[i]:[]);let result=null,busy=false,back=()=>{},blur=()=>{};const photos=state.cards.some(c=>ids.includes(c.id)&&M.cardRefs(c).length);
 await ask('AI로 카드 고치기',fixGuideHTML({name,count:ids.length,photos,...mem,done,names:partNames(mem.parts),decks:labels&&[...labels.values()],note}),{info:true,onOpen:()=>{const body=$('#modalBody'),q=s=>body.querySelector(s),askBox=q('#fixAsk'),box=q('#fixAnswer'),step=k=>q('.ai-step[data-step="'+k+'"]'),pasteBtn=q('#fixPaste');body.classList.add('fix-body');
  const label=()=>{pasteBtn.querySelector('span').textContent=box.value.trim()?'바뀌는 내용 보기':'붙여넣기';pasteBtn.querySelector('svg').style.display=box.value.trim()?'none':''};
  const phase=()=>{const sent=mem.copied,got=!!box.value.trim(),back=sent&&(mem.back||got);step(1).classList.toggle('done',sent);step(2).classList.toggle('done',sent);step(3).classList.toggle('now',sent&&!back);step(3).classList.toggle('done',back);step(4).classList.toggle('now',back||got);q('#fixCopy').classList.toggle('primary',!sent);q('#fixCopy span').textContent=sent?'다시 복사':'복사';pasteBtn.classList.toggle('primary',back||got)};
  const grow=()=>{askBox.style.height='auto';askBox.style.height=Math.min(220,askBox.scrollHeight+2)+'px'}; // the whole request stays readable (it used to be cut through the second line on a phone)
  const chips=[...body.querySelectorAll('.fix-chips [data-part]')];for(const c of chips)c.onclick=()=>{for(const x of chips){x.classList.toggle('on',x===c);x.setAttribute('aria-pressed',x===c)}if(mem.copied){mem.copied=mem.back=false;phase()}};
  const text=()=>{const part=chips.find(c=>c.classList.contains('on'))?.dataset.part,list=part&&part!=='all'?mem.parts[part].ids:ids;mem.part=part;if(!labels)return {n:list.length,body:fixText({name,ask:mem.ask,cards:fixCards(state,list)})};
   const set=new Set(list),scope=new Set(decks);return {n:list.length,body:fixText({ask:mem.ask,moves:[...labels].filter(([id])=>!M.isSharedDeck(state,id)).map(([,t])=>t),decks:[...labels].map(([id,deck])=>({deck,cards:fixCards(state,state.cards.filter(c=>c.deckId===id&&set.has(c.id)).map(c=>c.id),scope)})).filter(d=>d.cards.length)})}};
  const sent=message=>{mem.copied=true;mem.back=false;away=false;phase();toast(message);step(3).scrollIntoView({block:'nearest',behavior:'smooth'})};
  const take=async value=>{if(busy)return;busy=true;try{const r=await readFixAnswer(state,decks,value);if(r&&dialog.open){result=r;hideToast();dialog.close('ok')}}catch(err){fail(err)}finally{busy=false}};
  askBox.oninput=()=>{mem.ask=askBox.value;grow();if(mem.copied){mem.copied=mem.back=false;phase()}};
  let away=false;back=()=>{if(document.visibilityState!=='visible')away=true;else if(away&&mem.copied&&!mem.back){mem.back=true;phase();step(4).scrollIntoView({block:'nearest',behavior:'smooth'})}};blur=()=>{away=true};addEventListener('focus',back);addEventListener('blur',blur);document.addEventListener('visibilitychange',back);
  body.querySelectorAll('[data-idea]').forEach(b=>b.onclick=()=>{const t=b.dataset.idea,now=askBox.value.trim();if(!now.includes(t))askBox.value=now?now+'\n'+t:t;askBox.oninput()});
  q('#fixCopy').onclick=async()=>{const t=text();if(await copyText(t.body))sent('카드 '+t.n+'장과 부탁을 복사했어요. AI 채팅에 붙여넣으세요.');else toast('복사하지 못했어요. ‘복사 대신 파일로 저장’을 써 보세요.')};
  q('#fixFile').onclick=()=>{const t=text();downloadText(t.body,name+' - AI에게 보낼 글');sent('파일을 받았어요. AI 채팅에 올리고 “파일대로 해 줘”라고 하세요.')};
  box.oninput=()=>{mem.answer=box.value;label();phase()};box.addEventListener('paste',e=>{const t=e.clipboardData?.getData('text');if(!t)return;e.preventDefault();box.value=t;box.oninput();take(t)});
  pasteBtn.onclick=async()=>{if(!box.value.trim()){let t='';try{t=await navigator.clipboard.readText()}catch{}if(!t.trim()){box.focus();toast('칸에 AI 답을 붙여넣어 주세요.');return}box.value=t;box.oninput()}take(box.value)};
  const file=async f=>{if(!f)return;box.value=await f.text();box.oninput();take(box.value)};q('#fixUpload').onchange=e=>file(e.target.files[0]);
  body.ondragover=e=>{if([...e.dataTransfer.types].includes('Files')){e.preventDefault();box.classList.add('drop-target')}};body.ondragleave=()=>box.classList.remove('drop-target');body.ondrop=e=>{box.classList.remove('drop-target');if(e.dataTransfer.files.length){e.preventDefault();file(e.dataTransfer.files[0])}};
  phase();label();grow()}});
 removeEventListener('focus',back);removeEventListener('blur',blur);document.removeEventListener('visibilitychange',back);const b=$('#modalBody');b.ondragover=b.ondragleave=b.ondrop=null;return result}
async function aiFix(deckId,{w=null,ids=null}={}){if(ctx.locked||dialog.open||!await vaultUI.openDecks([deckId]))return;
 const kept=w?null:keptDraft(deckId);if(kept){await openWorkshop(deckId);if(!ctx.work)return;if(ctx.work.workshop===kept)toast( /* takes the place of openWorkshop's own message */'저장하지 않은 편집이 남아 있어 덱 편집에서 열었어요.');w=ctx.work}
 if(w&&(w.bulk||w.workshop.attachments?.length)){toast('작성 중인 카드나 첨부파일을 먼저 저장하거나 닫으세요.');return}
 const deck=(w?w.state:ctx.state).decks.find(d=>d.id===deckId);return !!deck&&runFix({w,decks:[{deckId,ids}],name:String(w?.workshop.name||deck.name).trim()||'덱'})}
// Several decks in one go (user 2026-12-24 '여러 덱 일괄 수정도'): folders, decks or cards picked on the home, in 검색 or 즐겨찾기 — one text to send, one answer, one 실행 취소.
// A deck with an unsaved edit is left out: saving over it would leave that edit with nowhere to go.
async function aiFixPicked(picks){if(ctx.locked||dialog.open)return;const st=ctx.state,all=[...pickedCards(st,picks)].filter(([,g])=>g.ids.size),mine=all.filter(([id])=>canFix(id));
 if(!mine.length){toast(all.length?M.SHARED_LOCKED:'고칠 카드가 없어요.');return}
 const part=([deckId,g])=>({deckId,ids:g.ids.size===st.cards.filter(c=>c.deckId===deckId).length?null:g.ids}),done=()=>{ctx.selectMode=false;ctx.selected.clear();draw()};
 if(mine.length===1){const {deckId,ids}=part(mine[0]);if(await aiFix(deckId,{ids}))done();return}
 const open=mine.filter(([id])=>keptDraft(id)),decks=mine.filter(x=>!open.includes(x));if(!decks.length){toast('저장하지 않은 편집이 남아 있는 덱이에요. 덱 편집에서 먼저 저장해 주세요.');return}
 const note=[open.length?'저장하지 않은 편집이 남은 덱('+open.map(([,g])=>'‘'+g.name+'’').join(', ')+')은 뺐어요. 저장한 뒤 다시 골라 주세요.':'',all.length>mine.length?'공유 드라이브 덱 '+(all.length-mine.length)+'개는 고칠 수 없어서 뺐어요.':''].filter(Boolean).join(' ');
 if(await runFix({decks:decks.map(part),name:decks[0][1].name,note}))done()}
async function runFix({w=null,decks,name,note=''}){const many=decks.length>1,deckIds=decks.map(d=>d.deckId),st=()=>w?w.state:ctx.state,picked=new Set(decks.flatMap(d=>[...(d.ids||[])])),pick=()=>{const cards=st().cards;return decks.flatMap(({deckId,ids})=>cards.filter(c=>c.deckId===deckId&&(!ids||picked.has(c.id))).map(c=>c.id))}; /* picked over all decks: a card moved to another of them still counts */
 if(!pick().length){toast('고칠 카드가 없어요.');return false}
 const key=deckIds.join()+(many&&decks.some(d=>d.ids)?'#'+pick().sort().join():'');let mem=fixMemory.get(key);if(!mem)fixMemory.set(key,mem={ask:'',copied:false,back:false,answer:'',from:0,parts:null});
 for(;;){const ids=pick();mem.parts=fixParts(ids,mem.parts);const at=mem.parts.findIndex(p=>!p.done);mem.from=at<0?mem.parts.length-1:at;
  const r=await fixGuide({state:st(),decks:deckIds,name,ids,mem,note});if(!r)return false;
  const keep=await reviewRows(st(),r.rows,{decks:many?deckLabels(st(),deckIds):null,moves:r.moves,note:[r.note,w?'고친 뒤 ‘변경사항 저장’을 눌러야 덱에 저장돼요.':''].filter(Boolean).join(' ')});if(!keep)continue;
  // sent in parts: the part just done is ticked and the next one is ready when the window is opened again
  const part=mem.part&&mem.part!=='all'?mem.parts[mem.part]:null,more=()=>{if(!part)return '';part.done=true;more.undo=()=>{part.done=false};const now=fixParts(pick(),mem.parts),next=now.findIndex(p=>!p.done);return next<0?'':' 다음은 '+partNames(now)[next]+' 차례예요.'};
  try{const rows=r.rows.filter((_,i)=>keep.has(i));if(w){if(ctx.work!==w)return false;await fixInDraft(w,rows,more)}else if(!await fixInLibrary(rows,more,r.moves))continue}catch(err){fail(err);continue}
  mem.answer='';mem.copied=mem.back=false;mem.part=undefined;return true}}
async function fixInDraft(w,rows,more){w.bulk={deckId:w.deckId,edit:false,rows};try{await bulkAction(w,{action:'bulk-save',direct:true})}finally{w.bulk=null}await w.persistDrafts();w.selected.clear();w.selectMode=false;w.draw();toast(fixedText(rows)+' ‘변경사항 저장’을 눌러야 끝나요.'+more())}
// Every deck is saved in one step, so one 실행 취소 takes all of it back. Copies of a card in other decks are offered as usual; a copy the answer
// itself changes or deletes keeps the answer's version, and one that would get two different texts stays as it is.
// moves: a card goes to its other deck last, once its text is saved in the deck it is in now.
async function fixInLibrary(rows,more,moves){const to=new Map(rows.filter(r=>moves.get(r)?.to).map(r=>[r.cardId,moves.get(r).to])),going=cardMoves(ctx.state,to),edits=rows.filter(r=>!moves.get(r)?.only),opts={includeShared:!!ctx.sharedDrive?.isAdmin},own=new Set(rows.map(r=>r.cardId).filter(Boolean)),jobs=[];
 for(const deckId of new Set(edits.map(r=>r.deckId))){const list=edits.filter(r=>r.deckId===deckId),draft=makeWorkshop(ctx.state,null,deckId);await saveRows(draft.workspace,list);jobs.push({deckId,draft,gone:list.filter(r=>r.remove).map(r=>r.cardId)})}
 const others=plan=>plan.map(p=>({...p,targets:p.targets.filter(t=>!own.has(t.id))})).filter(p=>p.targets.length),all=jobs.flatMap(j=>others(workshopLinkedPlan(ctx.state,j.draft,opts))),said=new Map(),clash=new Set();
 for(const p of all)for(const t of p.targets)for(const [k,v] of Object.entries(p.patch)){const at=t.id+' '+k,text=JSON.stringify(v);if(said.has(at)&&said.get(at)!==text)clash.add(t.id);said.set(at,text)}
 const plan=all.map(p=>({...p,targets:p.targets.filter(t=>!clash.has(t.id))})).filter(p=>p.targets.length),which=jobs.length===1?[jobs[0].deckId,jobs[0].draft.name]:[null,'고른 덱 '+jobs.length+'개'];
 const targets=await chooseLinkedDecks(plan,...which);if(targets===null)return false;
 const delPlan=jobs.flatMap(j=>j.gone.length?others(M.linkedDeletePlan(ctx.state,j.gone,j.deckId,[],opts)):[]),delDecks=await chooseLinkedDecks(delPlan,...which,{mode:'delete'});if(delDecks===null)return false;
 const had=new Set(ctx.state.cards.map(c=>c.id)),trash=new Set(ctx.state.trash.map(e=>e.id)),inJobs=new Set(jobs.map(j=>j.deckId)),touched=new Set([...own,...plan.flatMap(p=>p.targets).filter(t=>targets.includes(t.deckId)).map(t=>t.id)]),before=new Map(ctx.state.cards.filter(c=>touched.has(c.id)).map(c=>[c.id,structuredClone(c)]));
 await mutate(s=>{for(const j of jobs)commitWorkshop(s,j.draft);M.applyLinkedEdits(s,plan,targets,validateCard);const extra=M.linkedDeleteIds(s,delPlan,delDecks);if(extra.length)M.trashItems(s,extra.map(id=>({kind:'card',id})));going.apply(s)},{linked:linkedAnswer(plan,targets,delPlan,delDecks)});
 const added=ctx.state.cards.filter(c=>inJobs.has(c.deckId)&&!had.has(c.id)).map(c=>c.id),binned=ctx.state.trash.filter(e=>!trash.has(e.id)).map(e=>e.id),after=new Map(ctx.state.cards.filter(c=>touched.has(c.id)||added.includes(c.id)).map(c=>[c.id,JSON.stringify(c)]));
 toast(fixedText(rows,moves)+(clash.size?' 서로 다르게 고쳐진 연결 카드 '+clash.size+'장은 그대로 뒀어요.':'')+more(),()=>mutate(s=>{const now=new Map(s.cards.map(c=>[c.id,c]));for(const [id,json] of after)if(JSON.stringify(now.get(id))!==json)throw Error('그 사이 카드가 또 바뀌어서 되돌리지 않았어요.');if(binned.some(id=>!s.trash.some(e=>e.id===id)))throw Error('지운 카드가 휴지통에 없어서 되돌리지 않았어요.');const gone=new Set(added);s.cards=s.cards.filter(c=>!gone.has(c.id)).map(c=>before.get(c.id)||c);going.undo(s);for(const id of added)delete s.ratings[id];for(const x of Object.values(s.settings.sessions||{}))if(Array.isArray(x?.ids)&&x.ids.some(id=>gone.has(id)))x.ids=x.ids.filter(id=>!gone.has(id));for(const id of binned)M.restore(s,id)}).then(()=>more.undo?.()));return true}
// A card file that updates cards already in the deck: the same before/after window opens by itself; closing it leaves the file waiting in the list.
async function reviewAttachment(w){const d=w.workshop;if(ctx.work!==w||w.attachmentBusy||!d.activeAttachment||!w.bulk?.importSummary||dialog.open)return;
 const keep=await reviewRows(w.state,w.bulk.rows,{cancel:'나중에',note:[M.importNotice([w.bulk.rows.filter(r=>!r.remove)]),w.bulk.importSummary.missing?'지우라고 한 카드 '+w.bulk.importSummary.missing+'장은 이 덱에 없어서 뺐어요':'','고친 뒤 ‘변경사항 저장’을 눌러야 덱에 저장돼요.'].filter(Boolean).join('. ')});if(!keep||ctx.work!==w||!w.bulk)return;
 const all=w.bulk.rows,rows=all.filter((_,i)=>keep.has(i)),sum=w.bulk.importSummary;sum.delete=rows.filter(r=>r.remove).length;sum.edit=rows.filter(r=>r.cardId&&!r.remove).length;sum.new=rows.length-sum.edit-sum.delete;w.bulk.rows=rows;await applyImport(w)}
// Card files (JSON/CSV/TSV) dragged from the computer onto the home or a folder become decks there (user 2026-12-19). Only file drags
// count — moving tiles inside the app is not a file drag. A shared-drive folder takes nothing: the decks go to the top of 내 드라이브.
let innerDrag=false;document.addEventListener('dragstart',()=>{innerDrag=true});document.addEventListener('dragend',()=>{innerDrag=false}); // a photo dragged inside the page is not a card file
const CARD_FILE=/\.(json|csv|tsv|txt|zip)$/i,fileDrag=e=>!innerDrag&&[...(e.dataTransfer?.types||[])].includes('Files');let fileDragDepth=0;
const fileDropOn=()=>ctx.route==='home'&&!ctx.work&&!ctx.locked&&!dialog.open;
document.addEventListener('dragenter',e=>{if(!fileDrag(e)||!fileDropOn())return;fileDragDepth++;document.documentElement.classList.add('file-drop')});
document.addEventListener('dragleave',e=>{if(!fileDrag(e))return;fileDragDepth=Math.max(0,fileDragDepth-1);if(!fileDragDepth)document.documentElement.classList.remove('file-drop')});
document.addEventListener('dragover',e=>{if(fileDrag(e)&&fileDropOn()){e.preventDefault();e.dataTransfer.dropEffect='copy'}});
document.addEventListener('drop',async e=>{if(!fileDrag(e))return;fileDragDepth=0;document.documentElement.classList.remove('file-drop');if(!fileDropOn())return;e.preventDefault();
 const files=[...e.dataTransfer.files].filter(f=>CARD_FILE.test(f.name));if(!files.length){toast('홈에는 JSON·ZIP·CSV·TSV 파일만 놓을 수 있어요. PDF는 새 덱 → AI로 만들기에서 올려 주세요.');return}
 try{await makeDecksFromFiles(files)}catch(err){fail(err)}});
// 수정본은 수정으로 (user 2026-12-25): a file whose card ids are in the library changes those cards, in whatever folder their deck is — after the usual
// before/after window; every other file becomes a new deck as before. One drop can hold both.
async function sortCardFiles(files){const fresh=[],fixes=[],lost=[];
 const part=(f,g)=>Object.assign(new File([JSON.stringify(g.cards)],'덱.json',{type:'application/json'}),{deckName:g.name||f.name.replace(/\.(json|txt)$/i,'')});
 for(const f of files){const raw=await M.readText(f);if(!/"(?:id|delete|deleted|remove)"\s*:/.test(raw)||!M.looksLikeJSON(raw,f.name)){fresh.push(f);continue}
  let groups=[],r=null;try{groups=fileGroups(M.parseJSON(M.stripCodeFence(raw)))}catch{r=answerCards(raw);groups=[{name:'',cards:r.cards}]}
  const seen=groups.map(g=>({...g,to:updateTarget(ctx.state,g.cards,canFix)}));
  if(r&&!seen[0].to||!seen.some(g=>g.to||onlyChanges(g.cards))){fresh.push(f);continue} /* a broken file is refused with its reason, as before */
  const news=seen.filter(g=>!g.to&&!onlyChanges(g.cards)&&g.cards.length);if(seen.some(g=>!g.to&&onlyChanges(g.cards)))lost.push(f.name);
  for(const g of news)fresh.push(part(f,g));
  for(const g of seen)if(g.to)fixes.push({file:f,deckFile:()=>seen.length===1?f:part(f,g),only:seen.length===1,cut:!!r?.cut,broken:r?.broken||0,name:g.name,...g.to})}
 return {fresh,fixes,lost}}
async function fileFixes(fixes){const st=ctx.state,by=new Map(),moves=new Map(),decks=new Set(),n={gone:0,unmoved:0,twice:0},alone=[];
 for(const x of fixes){const names=new Set(x.cards.map(c=>String(c.moveTo??'').split('›').at(-1).trim()).filter(Boolean)),ids=[...new Set([...x.decks,...st.decks.filter(d=>names.has(d.name.trim())).map(d=>d.id)])];let r;
  try{r=await fixRows(st,ids,ids.length>1&&x.name?x.cards.map(c=>c.deck==null?{...c,deck:x.name}:c):x.cards,ids.length>1||names.size>0)}catch(e){throw Error(x.file.name+': '+e.message)}
  n.gone+=x.missing+r.gone;n.unmoved+=r.unmoved;for(const row of r.rows){const k=row.cardId||row;if(by.has(k))n.twice++;by.set(k,row);if(r.moves.has(row))moves.set(row,r.moves.get(row));decks.add(row.deckId);const to=r.moves.get(row)?.to;if(to)decks.add(to)}}
 const rows=[...by.values()],labels=deckLabels(st,[...decks]);
 return {rows,moves,labels,note:[fixes.some(x=>x.cut)?'파일이 중간에 끊겨 있어 끝까지 온 카드만 읽었어요.':'',n.gone?'서재에 없는 카드 '+n.gone+'장은 뺐어요.':'',n.unmoved?'어느 카드인지 확실하지 않은 '+n.unmoved+'장은 옮기지 않아요.':'',n.twice?'두 파일에 같이 든 카드 '+n.twice+'장은 뒤 파일대로 고쳐요.':'',fixes.some(x=>x.broken)?'형식이 깨진 카드 '+fixes.reduce((a,x)=>a+x.broken,0)+'장은 읽지 못했어요.':''].filter(Boolean)}}
// a 묶음 (ZIP, or JSON with mediaLibrary) first puts its photos on this device; what goes on is an ordinary card file. Photos no card took are given back.
const unpack=(files,into)=>unpackFiles(files,{ask,switchRow,closeDialog,photos,into,getLock:ctx.sandbox?null:vaultUI.getLock,putLocked:vault.putPhoto,lockOf:()=>into==='deck'&&ctx.work?.state?.decks?.[0]?.lock||null,known:id=>ctx.state.cards.some(c=>c.id===id)});
async function withPack(files,into,run){pendingActions++;let r=null,added=[];
 try{r=await unpack(files,into);added=r.added;if(r.stopped){toast('가져오지 않았어요. 바뀐 것은 없어요.');return null}return await run(r)}catch(e){added=e.added||added;throw e}finally{pendingActions--;if(added.length)sweepPhotos(added).catch(e=>console.warn('sweep',e))}}
const makeDecksFromFiles=(files,extra='')=>withPack(files,'',async r=>makeDecks(r.files,[r.photos?'사진 '+r.photos.toLocaleString('ko-KR')+'장도 저장했어요':'',extra].filter(Boolean).join('. ')));
async function makeDecks(files,extra=''){pendingActions++;
 try{const {fresh,fixes,lost}=await sortCardFiles(files);if(!await vaultUI.openDecks(fixes.flatMap(x=>x.decks)))return false;const lostNote=lost.length?'‘'+lost.join('’, ‘')+'’에서 고칠 카드는 서재에 없어요.':'';
  if(!fixes.length){if(!lost.length)return await newDecksFromFiles(fresh,extra);if(!fresh.length)throw Error(lostNote+' 지운 덱이거나 다른 계정의 덱일 수 있어요.');return await newDecksFromFiles(fresh,[lostNote,extra].filter(Boolean).join(' '))}
  // a deck with an unsaved edit: that edit is opened and the file goes into it; next to other files it is left out, and said so
  const open=[...new Set(fixes.flatMap(x=>x.decks))].filter(id=>keptDraft(id)),name=id=>item(ctx.state,'deck',id)?.name||'덱';
  if(open.length&&!fresh.length&&fixes.length===1&&fixes[0].decks.length===1&&fixes[0].only){await closeDialog();await openWorkshop(open[0]);if(ctx.work)await attachWorkFiles(ctx.work,[fixes[0].file]);return true}
  const ready=fixes.filter(x=>!x.decks.some(id=>open.includes(id))),r=await fileFixes(ready),held=open.length?'저장하지 않은 편집이 남은 덱('+open.map(id=>'‘'+name(id)+'’').join(', ')+')의 수정본은 뺐어요. 덱 편집에서 저장한 뒤 다시 넣어 주세요.':'';
  const made=fresh.length?await newDecksFromFiles(fresh,extra,true):'',said=[made&&made+'.',lostNote,held].filter(Boolean),can=ready.length&&ready.every(x=>x.whole),asNew=()=>newDecksFromFiles(ready.map(x=>x.deckFile()));
  if(!r.rows.length){toast([...said,ready.length?'‘'+[...new Set(ready.flatMap(x=>x.decks))].map(name).join('’, ‘')+'’에서 바뀐 카드가 없어요.':'',...r.note].filter(Boolean).join(' '),can?asNew:undefined,'새 덱으로 넣기');return true}
  await closeDialog();const keep=await reviewRows(ctx.state,r.rows,{cancel:'취소',decks:r.labels,moves:r.moves,note:[...said,...r.note].join(' '),discard:can?'새 덱으로 넣기':null});
  if(keep==='discard'){await asNew();return true}
  if(!keep||!await fixInLibrary(r.rows.filter((_,i)=>keep.has(i)),()=>'',r.moves))toast([made&&made+'.','수정은 적용하지 않았어요.'].filter(Boolean).join(' '));return true}finally{pendingActions--}}
// the window that is open closes, and its own ending has run before the next one opens in the same place
const closeDialog=()=>dialog.open?new Promise(ok=>{dialog.addEventListener('close',ok,{once:true});dialog.close()}):null;
async function newDecksFromFiles(files,extra='',quiet=false){let share=false;if(inShared()&&!quiet&&!files.some(f=>f.lock)){await closeDialog();const pick=await ask('어디에 넣을까요?','<p>공유 드라이브에 넣으면 <b>모두에게 바로 보여요</b>.</p>',{ok:'공유 드라이브에 넣기',discard:'내 드라이브에 넣기'});if(!pick)return false;share=pick===true}
 const folder=ctx.folderId&&(share||!item(ctx.state,'folder',ctx.folderId)?.shared)?ctx.folderId:null;pendingActions++;
 try{const put=()=>importDeckFiles(ctx,files,folder),made=await(share?inDrive(put):put());if(!made.length)return false;ctx.selectMode=false;if(ctx.route!=='home')route('home');else draw();const notice=M.importNotice(made.map(d=>d.rows)),text=((made.length===1?'"'+made[0].name+'" 덱을 만들었어요 · 카드 '+made[0].cards+'장':(made[0].folder&&made.every(d=>d.folder===made[0].folder)?'"'+made[0].folder+'" 폴더에 ':'')+'덱 '+made.length+'개를 만들었어요 · 카드 '+made.reduce((n,d)=>n+d.cards,0)+'장')+(notice&&' · '+notice)+(extra&&'. '+extra));if(quiet)return text;toast(text);return true}
 // one card is not finished (e.g. no answer picked): the deck opens in the editor at that card instead of refusing the whole file (2026-12-24)
 catch(err){if(!err.fixable||quiet)throw err;if(dialog.open)dialog.close();await createDirect('deck');if(!ctx.work)throw err;const w=ctx.work,f=files[0];if(!String(w.workshop.name||'').trim())w.workshop.name=(f.deckName||f.name.replace(/\.(json|csv|tsv)$/i,'')).trim();if(f.lock)w.state.decks[0].lock=structuredClone(f.lock);await attachWorkFiles(w,files)}finally{pendingActions--}}
function bindAttachDrop(w){const zone=main.querySelector('.attach-drop');if(!zone)return;zone.ondragover=e=>{e.preventDefault();zone.classList.add('drop-target')};zone.ondragleave=()=>zone.classList.remove('drop-target');zone.ondrop=e=>{e.preventDefault();zone.classList.remove('drop-target');const files=[...e.dataTransfer.files];if(files.length)attachWorkFiles(w,files).catch(fail)}}
