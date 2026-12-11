
import * as M from './model.mjs';
import {splitView,initShelf,pendingMoves} from './shelf.mjs';
import {$,esc,icon,ib,attrs,grip,mediaImg,typeNames,pathName,star,paletteHTML} from './library-ui.mjs';
import {openEditor,openBulk,importData,validateCard,draftHasChanges,bulkView} from './editor.mjs';
import {openPDF,resumePDFDraft} from './pdf.mjs';
export const PREFS=[
 ['random','랜덤 학습','카드 순서를 무작위로 섞습니다.',false],
 ['gradingMode','객관식/주관식 자동채점','개별: 누르면 바로 채점하고 해설을 보여줘요(정답이 여러 개면 개수를 다 고른 순간). 일괄: 끝까지 푼 뒤 한꺼번에 채점. 주관식은 제출하면 자동 채점됩니다.','individual'],
 ['shuffleChoices','객관식 선지 섞기','선지의 표시 순서를 무작위로 배치합니다.',true]
];
const AUTO_MOVE=[
 ['autoCorrectQuiz','객관식/주관식 정답 시 자동 이동','정답을 맞히면 다음 문제로 이동합니다.',true]
]; // '암기 완료 시 자동 이동' is no longer a setting: pressing 암기 완료 always moves on (user 2026-12-11)
const validMode=v=>v==='individual'||v==='batch';
export function deckPrefs(s,deck){const local=deck?.studySettings||{},global=s.settings||{};return {random:typeof local.random==='boolean'?local.random:typeof global.random==='boolean'?global.random:false,gradingMode:validMode(local.gradingMode)?local.gradingMode:validMode(global.gradingMode)?global.gradingMode:'individual',shuffleChoices:typeof local.shuffleChoices==='boolean'?local.shuffleChoices:typeof global.shuffleChoices==='boolean'?global.shuffleChoices:true}}
export function prefs(s,deck){
 const settings=s.settings||{},legacy=typeof settings.autoCorrect==='boolean'?settings.autoCorrect:true;
 return {...deckPrefs(s,deck),autoGrade:true,autoCorrect:legacy,autoCorrectQuiz:typeof settings.autoCorrectQuiz==='boolean'?settings.autoCorrectQuiz:legacy,autoCorrectCard:typeof settings.autoCorrectCard==='boolean'?settings.autoCorrectCard:legacy}
}
export function autoAdvanceFor(s,trigger){const p=prefs(s,null);return trigger==='correct'?p.autoCorrectQuiz:trigger==='memorized'?true:false}
const switchUI=(attrs,on)=>'<span class="switch-ui"><input type="checkbox" role="switch" '+attrs+' '+(on?'checked':'')+'><span class="switch-track" aria-hidden="true"></span><span class="switch-label" aria-hidden="true"></span></span>';
// multi: {on} adds the per-deck switch for instant grading of multi-answer questions.
// deck: {random, shuffle, mcq} adds the deck's 랜덤 순서 / 선지 섞기 switches (changed mid-study; user 2026-12-11).
const deckSwitch=(key,long,short,on,title)=>'<label class="inline-switch deck-switch" title="'+title+'"><span><span class="lbl-long">'+long+'</span><span class="lbl-short">'+short+'</span></span>'+switchUI('aria-label="'+long+'" data-pref="'+key+'" data-pref-scope="study-deck"',on)+'</label>';
export function inlineAutoSwitches(s,{multi=null,deck=null}={}){const p=prefs(s,null);return '<div class="study-options'+(multi?' has-multi':'')+(deck?' has-deck':'')+'" role="group" aria-label="학습 설정">'+(multi?'<label class="inline-switch" title="객관식 즉시 채점 — 끄면 일괄 채점: 끝까지 푼 뒤 한꺼번에 채점"><span><span class="lbl-long">객관식 즉시 채점</span><span class="lbl-short">즉시 채점</span></span>'+switchUI('aria-label="객관식 즉시 채점" data-pref="gradingMode" data-pref-scope="study-deck"',multi.on)+'</label>':'')+AUTO_MOVE.map(([key,title])=>'<label class="inline-switch" title="'+title+'"><span><span class="lbl-long">'+title+'</span><span class="lbl-short">'+(key==='autoCorrectQuiz'?'정답 시 이동':'암기 시 이동')+'</span></span><span class="switch-ui"><input type="checkbox" role="switch" aria-label="'+title+'" data-pref="'+key+'" data-pref-scope="study" '+(p[key]?'checked':'')+'><span class="switch-track" aria-hidden="true"></span><span class="switch-label" aria-hidden="true"></span></span></label>').join('')+(deck?(deck.noRandom?'':deckSwitch('random','카드 랜덤 순서','카드 랜덤',deck.random,'켜면 지금 카드 다음부터 섞어서 나와요'))+(deck.mcq?deckSwitch('shuffleChoices','선지 섞기','선지 섞기',deck.shuffle,deck.noRandom?'이 학습에 나오는 모든 덱의 선지 섞기를 함께 켜고 꺼요':'켜는 즉시 지금 문제의 선지 순서가 섞여요'):''):'')+'</div>'}
// Deck editor: the three study settings on one line — short names, details in the tooltip (user 2026-12-11 '한 줄에').
export function compactSwitches(values,scope='deck'){const sw=(k,label,tip)=>'<label class="switch-row learn-chip" title="'+tip+'"><span class="learn-chip-label">'+label+'</span><span class="switch-ui"><input type="checkbox" role="switch" aria-label="'+label+'" data-pref="'+k+'" data-pref-scope="'+scope+'" '+(values[k]?'checked':'')+'><span class="switch-track" aria-hidden="true"></span><span class="switch-label" aria-hidden="true"></span></span></label>';
 return '<div class="learn-row">'+sw('random','카드 랜덤 순서','카드 순서를 무작위로 섞어요')+sw('shuffleChoices','선지 섞기','객관식 선지의 순서를 무작위로 섞어요')+'<div class="learn-chip grading-setting" title="개별: 누르면 바로 채점하고 해설(정답이 여러 개면 개수를 다 고른 순간) · 일괄: 끝까지 푼 뒤 한꺼번에 채점 · 주관식은 제출하면 자동 채점"><span class="learn-chip-label">채점</span><div class="grading-segment" role="radiogroup" aria-label="객관식/주관식 자동채점">'+[['individual','개별'],['batch','일괄']].map(([mode,label])=>'<label class="grading-segment-option"><input type="radio" name="grading-mode-'+scope+'" data-pref="gradingMode" data-pref-scope="'+scope+'" value="'+mode+'" '+(values.gradingMode===mode?'checked':'')+'><span>'+label+'</span></label>').join('')+'</div></div></div>'}
export function switches(values,prefix='deck'){const rows=prefix==='overall'?AUTO_MOVE:PREFS,scope=prefix==='overall'?'global':prefix;return rows.map(([k,title,desc])=>k==='gradingMode'?'<div class="switch-row grading-setting"><span class="grow"><strong>'+title+'</strong><span class="small muted">'+desc+'</span></span><div class="grading-options"><div class="grading-segment" role="radiogroup" aria-label="객관식/주관식 자동채점">'+[['individual','개별'],['batch','일괄']].map(([mode,label])=>'<label class="grading-segment-option"><input type="radio" name="grading-mode-'+scope+'" data-pref="'+k+'" data-pref-scope="'+scope+'" value="'+mode+'" '+(values[k]===mode?'checked':'')+'><span>'+label+'</span></label>').join('')+'</div><span class="small muted">개별: 문제마다 바로 채점 · 일괄: 끝까지 푼 뒤 한꺼번에 채점</span></div></div>':'<label class="switch-row"><span class="grow"><strong>'+title+'</strong><span class="small muted">'+desc+'</span></span><span class="switch-ui"><input type="checkbox" role="switch" data-pref="'+k+'" data-pref-scope="'+scope+'" '+(values[k]?'checked':'')+'><span class="switch-track" aria-hidden="true"></span><span class="switch-label" aria-hidden="true"></span></span></label>').join('')}
const refs=c=>M.cardRefs(c);
const snapshot=(s,id)=>JSON.stringify([s.decks.find(d=>d.id===id)||null,s.cards.filter(c=>c.deckId===id)]);
// Study settings and the star are personal and change from the study screen/home while a draft exists — they don't make the draft stale.
const contentOf=json=>{try{const [d,c]=JSON.parse(json);if(d){delete d.studySettings;delete d.star}return JSON.stringify([d,c])}catch{return json}};
function addRefs(target,source,c){for(const ref of refs(c))if(source.media[ref])target.media[ref]=source.media[ref]}
const deckContent=(state,deck,name)=>({name:String(name??'').trim(),description:String(deck.description||'').trim(),folderId:deck.folderId??null,color:M.color(deck.color,M.DEFAULT_DECK_COLOR).toLowerCase(),prefs:deckPrefs(state,deck)});
export function workshopChanged(w){
 const d=w.workshop,s=w.state,deck=s.decks[0];
 if(!deck||d.attachments?.length||w.pdf?.pdfKey||w.pdf?.rows?.length)return true;
 if(d.existing){
  try{const [original,cards]=JSON.parse(d.baseline);if(!original||!Array.isArray(cards))return true;
   const now=deckContent(s,deck,d.name),was=deckContent(s,original,original.name),pn=now.prefs,pw=was.prefs;delete now.prefs;delete was.prefs; // study settings count only where changed in this deck edit
   if(JSON.stringify(now)!==JSON.stringify(was)||(d.prefsTouched||[]).some(k=>pn[k]!==pw[k])||JSON.stringify(s.cards)!==JSON.stringify(cards))return true;
  }catch{return true}
 }else{
  if(!d.initial||s.cards.length||JSON.stringify(deckContent(s,deck,d.name))!==JSON.stringify({...d.initial,prefs:Object.fromEntries(PREFS.map(([key])=>[key,d.initial.prefs?.[key]??prefs(s,deck)[key]]))}))return true;
 }
 if((w.drafts||[]).some(row=>draftHasChanges(row,s)))return true;
 if(w.editing&&draftHasChanges(w.editing,s))return true;
 if(w.bulk?.rows?.some(row=>draftHasChanges(row,s)))return true;
 return false
}
export function makeWorkshop(s,folderId,deckId=null){
 const d=deckId?s.decks.find(x=>x.id===deckId):null;if(deckId&&!d)throw Error('덱이 없습니다.');
 const w=M.empty();w.folders=structuredClone(s.folders);w.settings=structuredClone(s.settings);delete w.settings.sessions;
 const deck=d?structuredClone(d):M.createDeck(w,'새 덱',folderId);if(d)w.decks.push(deck);else deck.name='';
 // The in-progress name is kept separately, so the workspace is always valid.
 const name=d?.name||'';if(!d)deck.name='새 덱';deck.studySettings=d?deckPrefs(s,d):{...M.NEW_DECK_STUDY}; // new decks: 개별, no shuffle, no random
 w.cards=structuredClone(s.cards.filter(c=>c.deckId===deck.id));for(const c of w.cards){addRefs(w,s,c);if(s.ratings[c.id])w.ratings[c.id]=s.ratings[c.id]}
 return {kind:'deck',id:M.id(),deckId:deck.id,existing:!!d,baseline:d?snapshot(s,d.id):null,initial:deckContent(w,deck,name),name,workspace:w,children:[],bulk:null,tab:'cards',updatedAt:Date.now()}
}
export function copyCards(d,s,ids){const w=d.workspace,set=new Set(ids);let count=0;for(const c of s.cards.filter(c=>set.has(c.id))){const n={...structuredClone(c),id:M.id(),deckId:d.deckId,star:false,linkedRoot:M.copyRoot(s,c),origin:{deckId:c.deckId,cardId:c.id,path:pathName(s,c.deckId)}};w.settings.copyBaselines??={};w.settings.copyBaselines[n.id]=structuredClone(n);w.cards.push(n);addRefs(w,s,c);count++}return count}
// A deck-edit draft keeps its own copy of the deck, but study settings also change outside it (the study screen switch '객관식 즉시 채점').
// So the draft only owns the setting keys changed inside it (d.prefsTouched); every other key always follows the live deck.
// (Bug 2026-12-11: an older draft's 일괄 was written back over a deck the user had switched to 개별 when the deck edit was saved.)
export function touchWorkshopPref(d,key){d.prefsTouched=[...new Set([...(d.prefsTouched||[]),key])]}
export function syncWorkshopPrefs(s,d){const deck=d?.workspace?.decks?.[0],live=deck&&d.existing&&s.decks.find(x=>x.id===deck.id);if(!live)return;const own=deckPrefs(d.workspace,deck),next=deckPrefs(s,live);for(const k of d.prefsTouched||[])if(k in own)next[k]=own[k];deck.studySettings=next}
export function commitWorkshop(s,d,verify=validateCard){
 syncWorkshopPrefs(s,d);
 const w=d.workspace,deck=structuredClone(w.decks[0]),name=String(d.name||'').trim();if(!name)throw Error('덱 이름을 입력하세요.');
 if(!d.existing&&!w.cards.length)throw Error('카드를 한 장 이상 추가하세요.');
 if(deck.folderId!==null&&!s.folders.some(f=>f.id===deck.folderId))throw Error('저장할 폴더가 없어졌습니다. 저장 위치를 다시 지정하세요.');
 if(d.existing&&contentOf(snapshot(s,d.deckId))!==contentOf(d.baseline))throw Error('다른 곳에서 덱 내용이 변경되었습니다. 임시 작성본을 보존했습니다. 최신 덱을 확인한 후 다시 제작해 주세요.');
 if(!d.existing&&s.decks.some(x=>x.id===deck.id))throw Error('이미 저장된 덱입니다.');
 const moving=pendingMoves(w,s),moveIds=new Set(moving.map(c=>c.id));
 const original=new Set(s.cards.filter(c=>c.deckId===deck.id).map(c=>c.id)),nextIds=new Set(w.cards.map(c=>c.id));
 for(const c of w.cards){if(!original.has(c.id))verify(c);if(!moveIds.has(c.id)&&s.cards.some(x=>x.id===c.id&&x.deckId!==deck.id))throw Error('카드 ID 충돌');for(const ref of refs(c))if(w.media[ref])s.media[ref]=w.media[ref]}
 // Old invalid cards remain intact; edited/new cards were validated by the editor.
 const removed=[...original].filter(id=>!nextIds.has(id));if(removed.length)M.trashItems(s,removed.map(id=>({kind:'card',id})));
 deck.name=M.uniqueName(s,'deck',name,deck.folderId,deck.id);deck.description=String(deck.description||'');deck.studySettings=deckPrefs(w,deck);
 const di=s.decks.findIndex(x=>x.id===deck.id);if(di>=0){if('star' in s.decks[di])deck.star=s.decks[di].star;s.decks[di]=deck}else s.decks.push(deck);
 for(const sourceId of new Set(moving.map(c=>c.deckId))){const session=s.settings.sessions?.[sourceId];if(!session?.ids)continue;const ids=session.ids.filter(id=>!moveIds.has(id)),i=session.ids.slice(0,session.i).filter(id=>!moveIds.has(id)).length;if(!ids.length){delete s.settings.sessions[sourceId];continue}session.ids=ids;session.i=Math.min(i,ids.length);session.complete=session.i>=ids.length;session.visited=(session.visited||[]).filter(id=>!moveIds.has(id));for(const id of moveIds){if(session.attempts)delete session.attempts[id];if(session.results)delete session.results[id]} }
 s.cards=s.cards.filter(c=>!moveIds.has(c.id));
 const session=s.settings.sessions?.[deck.id];if(session?.attempts)for(const c of w.cards){const prior=s.cards.find(x=>x.id===c.id);if(prior&&JSON.stringify(prior)!==JSON.stringify(c))delete session.attempts[c.id]}// New cards join the end of an unfinished session, so 이어서 학습 reaches them; ratings of existing cards stay.
 {const live=s.settings.sessions?.[deck.id];if(live&&!live.complete&&Array.isArray(live.ids)){const have=new Set(live.ids);for(const c of w.cards)if(!original.has(c.id)&&!have.has(c.id))live.ids.push(c.id)}}
 const first=s.cards.findIndex(x=>x.deckId===deck.id),cards=structuredClone(w.cards);s.cards=s.cards.filter(x=>x.deckId!==deck.id);s.cards.splice(first<0?s.cards.length:first,0,...cards);M.validate(s);return deck
}
export function workshopView(ctx){
 const d=ctx.workshop,w=d.workspace,deck=w.decks[0],cards=w.cards,shelf=initShelf(ctx);ctx.visible=cards.map(c=>({kind:'card',id:c.id}));
 const sharedDeck=!!deck.shared; // a shared deck (admin editing it in place) stays inside the shared drive
 const folders='<option value="">'+(sharedDeck?'공유 드라이브':'홈')+'</option>'+w.folders.filter(f=>!!f.shared===sharedDeck).map(f=>'<option value="'+esc(f.id)+'" '+(deck.folderId===f.id?'selected':'')+'>'+esc(M.folderPath(w,f.id).map(x=>x.name).join(' / '))+'</option>').join('');
 const rows=cards.map((c,i)=>'<div class="cardrow '+(ctx.selected.has('card:'+c.id)?'picked':'')+'" data-item-kind="card" data-item-id="'+esc(c.id)+'">'+(ctx.selectMode?'<input type="checkbox" data-select="card" data-id="'+esc(c.id)+'" '+(ctx.selected.has('card:'+c.id)?'checked':'')+' aria-label="선택">':'')+grip('card',c)+'<div class="grow"><div class="row small muted"><span class="card-no">#'+(i+1)+'</span> <span class="tag">'+typeNames[c.type]+'</span></div><h3 class="ellipsis card-prompt-preview" title="'+esc(c.front||'사진 카드')+'">'+(c.frontMedia?.[0]?mediaImg(w,c.frontMedia[0],'thumb')+' ':'')+esc(c.front||'사진 카드')+'</h3><p class="small muted ellipsis">'+esc(c.type==='mcq'?M.answerText(c):c.back||c.source?.file||'')+'</p>'+(c.note?'<p class="small muted ellipsis">'+esc(c.note)+'</p>':'')+(c.origin?'<p class="small muted origin-label">'+esc(c.origin.path||'')+(Object.hasOwn(w.settings.pendingMoves||{},c.id)?' · 이동 예정':'')+'</p>':'')+'</div><div class="row ops">'+star('card',c)+ib('edit','카드 수정','edit-card',attrs('card',c.id))+ib('copy','카드 복제','duplicate',attrs('card',c.id))+ib('trash','카드 삭제','delete',attrs('card',c.id),'danger')+'</div></div>').join('');
 const composing=!!(ctx.inlineBulk&&ctx.bulk),busyTool=composing?'disabled':'';

 return '<div class="workshop stack"><div class="workshop-head row between"><div><button data-action="home" class="with-icon">← 덱 목록</button><h1>'+esc(d.existing?d.name:'새 덱 만들기')+'</h1><p class="small muted">최종 저장 전까지 라이브러리와 학습 기록은 변경되지 않습니다.</p></div><div class="row"><button class="primary" data-action="work-commit" '+(!d.name.trim()||!d.existing&&!cards.length?'disabled':'')+'>'+(d.existing?'변경사항 저장':'덱 만들기')+'</button></div></div><div class="panel work-meta"><div><label for="workName">덱 이름</label><input id="workName" maxlength="120" value="'+esc(d.name)+'" placeholder="덱 이름을 입력하세요"><label for="workDescription">설명 (선택)</label><textarea id="workDescription" rows="2" placeholder="간단한 설명">'+esc(deck.description||'')+'</textarea></div><div><label for="workFolder">저장 위치</label><select id="workFolder">'+folders+'</select><label>덱 색상</label>'+paletteHTML(deck.color)+'</div></div><section class="panel work-learning compact" aria-labelledby="workLearningTitle"><h2 id="workLearningTitle" title="이 덱을 어떻게 학습할지 · 학습 중에도 바꿀 수 있어요">학습 설정</h2>'+compactSwitches(deckPrefs(w,deck))+'</section><div class="row between work-card-heading"><h2>카드 구성 <span class="small muted">· '+cards.length+'장</span></h2></div><div class="row work-tools unified-tools" aria-label="카드 제작 도구"><button class="with-icon compose-toggle" data-action="write-cards" '+(ctx.composerClosing?'disabled':'')+' aria-expanded="'+composing+'" aria-controls="inlineComposer">'+icon('edit')+'<span>카드 직접 작성</span><span class="tool-chevron">'+icon('chevron')+'</span></button><button class="with-icon" data-action="attach-file" '+busyTool+' aria-expanded="'+!!ctx.attachOpen+'" aria-controls="attachPanel">'+icon('paperclip')+'<span>파일 첨부</span></button><button class="with-icon shelf-toggle" data-action="work-copy" '+busyTool+' aria-expanded="'+shelf.open+'" aria-controls="cardShelf">'+icon('library')+'<span>다른 덱에서 가져오기</span><span class="tool-chevron">'+icon('chevron')+'</span></button><button class="with-icon" data-action="select-mode" aria-expanded="'+!!ctx.selectMode+'" '+(!cards.length||composing?'disabled':'')+'>'+icon('checklist')+'<span>선택</span></button><button class="with-icon" data-action="work-export" '+(!cards.length?'disabled':'')+' title="이 덱의 카드를 모두 내보내기 — PDF 문제지(문제 옆에 정답) 또는 JSON">'+icon('download')+'<span>내보내기</span></button><span class="tool-separator" aria-hidden="true"></span><button class="with-icon history-tool" data-action="work-undo" '+(!d.history.undo.length||composing?'disabled':'')+'>'+icon('undo')+'<span>실행 취소</span></button><button class="with-icon history-tool" data-action="work-redo" '+(!d.history.redo.length||composing?'disabled':'')+'>'+icon('redo')+'<span>다시 실행</span></button></div>'+(composing?'<section id="inlineComposer" class="inline-composer panel" aria-label="카드 직접 작성">'+bulkView(ctx,{inline:true})+'</section>':'')+splitView(ctx,''+(ctx.attachOpen?'<div class="attach-panel" id="attachPanel"><label class="attach-drop" for="workFile">'+icon('paperclip')+'<span>파일을 선택하거나 이곳에 끌어다 놓으세요</span><input id="workFile" type="file" multiple accept=".pdf,.json,.csv,.tsv,application/pdf" aria-label="카드 파일 선택"></label><div class="row between attach-caption"><p class="small muted">PDF · JSON · CSV · TSV 지원</p><button class="with-icon guide-link" data-action="attach-guide">'+icon('info')+'첨부 가이드</button></div></div>':'')+((d.attachments||[]).length?'<div class="panel attachment-queue"><h3>첨부파일 · '+d.attachments.length+'개 남음</h3>'+d.attachments.map(f=>'<div class="resultrow"><span class="grow ellipsis">'+esc(f.name)+'</span><button data-action="attachment-open" data-id="'+esc(f.id)+'" '+(composing||d.activeAttachment&&d.activeAttachment!==f.id?'disabled':'')+'>'+(d.activeAttachment===f.id?'이어서 검토':'열기')+'</button>'+ib('trash','첨부파일 제외','attachment-remove','data-id="'+esc(f.id)+'" '+busyTool)+'</div>').join('')+'</div>':'')+(ctx.selectMode?'<div class="selectionbar row"><strong>'+ctx.selected.size+'개 선택</strong><button data-action="select-all">전체 선택</button><button data-action="work-top">맨 위</button><button data-action="work-bottom">맨 아래</button><button data-action="bulk-copy">복제</button><button data-action="bulk-star">별표</button><button class="with-icon" data-action="export-pdf" '+(!ctx.selected.size?'disabled':'')+'>'+icon('draft')+'PDF</button><button class="with-icon" data-action="export-json" '+(!ctx.selected.size?'disabled':'')+'>'+icon('download')+'JSON 내보내기</button><button class="danger" data-action="bulk-delete">삭제</button><button data-action="select-mode">닫기</button></div>':'')+'<div class="transfer-drop-hint">카드 사이 또는 빈 공간에 놓아 추가하세요.</div><div class="panel" data-group="card" '+(composing?'inert':'')+'>'+(rows||'<div class="empty"><h2>아직 추가된 카드가 없습니다.</h2><p>카드를 추가한 후 덱 만들기를 눌러 주세요.</p></div>')+'</div>')+'</div>'
}

export function workshopLinkedPlan(s,d,opts={}){
 const live=new Map(s.cards.map(c=>[c.id,c])),baselines=d.workspace.settings.copyBaselines||{};
 return M.linkedEditPlan(s,d.workspace.cards.map(after=>({before:live.get(after.id)||baselines[after.id],after})),d.deckId,opts)
}
