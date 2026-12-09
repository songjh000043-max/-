
import * as M from './model.mjs';
import {splitView,initShelf,pendingMoves} from './shelf.mjs';
import {$,esc,icon,ib,attrs,grip,mediaImg,typeNames,pathName,star,paletteHTML} from './library-ui.mjs';
import {openEditor,openBulk,importData,validateCard} from './editor.mjs';
import {openPDF,resumePDFDraft} from './pdf.mjs';
export const PREFS=[
 ['random','랜덤 학습','카드 순서를 무작위로 섞습니다.',false],
 ['autoCorrect','정답 자동 이동','정답 또는 암기 완료 후 다음 카드로 이동합니다.',true],
 ['autoWrong','오답 자동 이동','오답 평가 후에도 다음 카드로 이동합니다.',false],
 ['autoGrade','자동 채점','객관식 및 주관식 답안을 자동 평가합니다.',true],
 ['shuffleChoices','객관식 선지 섞기','선지의 표시 순서를 무작위로 배치합니다.',true]
];
export function prefs(s,deck){return Object.fromEntries(PREFS.map(([k,_,__,v])=>[k,typeof deck?.studySettings?.[k]==='boolean'?deck.studySettings[k]:typeof s.settings?.[k]==='boolean'?s.settings[k]:v]))}
export function switches(values,prefix='deck'){return PREFS.map(([k,title,desc])=>'<label class="switch-row"><span class="grow"><strong>'+title+'</strong><span class="small muted">'+desc+'</span></span><span class="switch-ui"><input type="checkbox" role="switch" data-pref="'+k+'" data-pref-scope="'+prefix+'" '+(values[k]?'checked':'')+'><span class="switch-track" aria-hidden="true"></span><span class="switch-label" aria-hidden="true">'+(values[k]?'ON':'OFF')+'</span></span></label>').join('')}
const refs=c=>[...(c.frontMedia||[]),...(c.backMedia||[]),...(c.originalMedia||[])];
const snapshot=(s,id)=>JSON.stringify([s.decks.find(d=>d.id===id)||null,s.cards.filter(c=>c.deckId===id)]);
function addRefs(target,source,c){for(const ref of refs(c))if(source.media[ref])target.media[ref]=source.media[ref]}
export function makeWorkshop(s,folderId,deckId=null){
 const d=deckId?s.decks.find(x=>x.id===deckId):null;if(deckId&&!d)throw Error('덱이 없습니다.');
 const w=M.empty();w.folders=structuredClone(s.folders);w.settings=structuredClone(s.settings);delete w.settings.sessions;
 const deck=d?structuredClone(d):M.createDeck(w,'새 덱',folderId);if(d)w.decks.push(deck);else deck.name='';
 // The in-progress name is kept separately, so the workspace is always valid.
 const name=d?.name||'';if(!d)deck.name='새 덱';deck.studySettings=prefs(s,d);
 w.cards=structuredClone(s.cards.filter(c=>c.deckId===deck.id));for(const c of w.cards){addRefs(w,s,c);if(s.ratings[c.id])w.ratings[c.id]=s.ratings[c.id]}
 return {kind:'deck',id:M.id(),deckId:deck.id,existing:!!d,baseline:d?snapshot(s,d.id):null,name,workspace:w,children:[],bulk:null,tab:'cards',updatedAt:Date.now()}
}
export function copyCards(d,s,ids){const w=d.workspace,set=new Set(ids);let count=0;for(const c of s.cards.filter(c=>set.has(c.id))){const n={...structuredClone(c),id:M.id(),deckId:d.deckId,star:false};w.cards.push(n);addRefs(w,s,c);count++}return count}
export function commitWorkshop(s,d,verify=validateCard){
 const w=d.workspace,deck=structuredClone(w.decks[0]),name=String(d.name||'').trim();if(!name)throw Error('덱 이름을 입력하세요.');
 if(!d.existing&&!w.cards.length)throw Error('카드를 한 장 이상 추가하세요.');
 if(deck.folderId!==null&&!s.folders.some(f=>f.id===deck.folderId))throw Error('저장할 폴더가 없어졌습니다. 저장 위치를 다시 지정하세요.');
 if(d.existing&&snapshot(s,d.deckId)!==d.baseline)throw Error('다른 곳에서 덱 내용이 변경되었습니다. 임시 작성본을 보존했습니다. 최신 덱을 확인한 후 다시 제작해 주세요.');
 if(!d.existing&&s.decks.some(x=>x.id===deck.id))throw Error('이미 저장된 덱입니다.');
 const moving=pendingMoves(w,s),moveIds=new Set(moving.map(c=>c.id));
 const original=new Set(s.cards.filter(c=>c.deckId===deck.id).map(c=>c.id)),nextIds=new Set(w.cards.map(c=>c.id));
 for(const c of w.cards){if(!original.has(c.id))verify(c);if(!moveIds.has(c.id)&&s.cards.some(x=>x.id===c.id&&x.deckId!==deck.id))throw Error('카드 ID 충돌');for(const ref of refs(c))if(w.media[ref])s.media[ref]=w.media[ref]}
 // Old invalid cards remain intact; edited/new cards were validated by the editor.
 const removed=[...original].filter(id=>!nextIds.has(id));if(removed.length)M.trashItems(s,removed.map(id=>({kind:'card',id})));
 deck.name=M.uniqueName(s,'deck',name,deck.folderId,deck.id);deck.description=String(deck.description||'');deck.studySettings=prefs(w,deck);
 const di=s.decks.findIndex(x=>x.id===deck.id);if(di>=0)s.decks[di]=deck;else s.decks.push(deck);
 for(const sourceId of new Set(moving.map(c=>c.deckId))){const session=s.settings.sessions?.[sourceId];if(!session?.ids)continue;const ids=session.ids.filter(id=>!moveIds.has(id)),i=session.ids.slice(0,session.i).filter(id=>!moveIds.has(id)).length;if(!ids.length){delete s.settings.sessions[sourceId];continue}session.ids=ids;session.i=Math.min(i,ids.length);session.complete=session.i>=ids.length;session.visited=(session.visited||[]).filter(id=>!moveIds.has(id));for(const id of moveIds){if(session.attempts)delete session.attempts[id];if(session.results)delete session.results[id]} }
 s.cards=s.cards.filter(c=>!moveIds.has(c.id));
 const session=s.settings.sessions?.[deck.id];if(session?.attempts)for(const c of w.cards){const prior=s.cards.find(x=>x.id===c.id);if(prior&&JSON.stringify(prior)!==JSON.stringify(c))delete session.attempts[c.id]}const first=s.cards.findIndex(x=>x.deckId===deck.id),cards=structuredClone(w.cards);s.cards=s.cards.filter(x=>x.deckId!==deck.id);s.cards.splice(first<0?s.cards.length:first,0,...cards);M.validate(s);return deck
}
export function workshopView(ctx){
 const d=ctx.workshop,w=d.workspace,deck=w.decks[0],cards=w.cards,tab=d.tab||'cards',shelf=initShelf(ctx);ctx.visible=cards.map(c=>({kind:'card',id:c.id}));
 const folders='<option value="">홈</option>'+w.folders.map(f=>'<option value="'+esc(f.id)+'" '+(deck.folderId===f.id?'selected':'')+'>'+esc(M.folderPath(w,f.id).map(x=>x.name).join(' / '))+'</option>').join('');
 const rows=cards.map((c,i)=>'<div class="cardrow '+(ctx.selected.has('card:'+c.id)?'picked':'')+'" data-item-kind="card" data-item-id="'+esc(c.id)+'">'+(ctx.selectMode?'<input type="checkbox" data-select="card" data-id="'+esc(c.id)+'" '+(ctx.selected.has('card:'+c.id)?'checked':'')+' aria-label="선택">':'')+grip('card',c)+'<div class="grow"><div class="row small muted">#'+(i+1)+' <span class="tag">'+typeNames[c.type]+'</span></div><h3 class="ellipsis">'+(c.frontMedia?.[0]?mediaImg(w,c.frontMedia[0],'thumb')+' ':'')+esc(c.front||'사진 카드')+'</h3><p class="small muted ellipsis">'+esc(c.type==='mcq'?c.options?.[c.correctIndex]:c.back||c.source?.file||'')+'</p>'+(c.origin?'<p class="small muted origin-label">'+esc(c.origin.path||'')+(Object.hasOwn(w.settings.pendingMoves||{},c.id)?' · 이동 예정':'')+'</p>':'')+'</div><div class="row ops">'+star('card',c)+ib('edit','카드 수정','edit-card',attrs('card',c.id))+ib('copy','카드 복제','duplicate',attrs('card',c.id))+ib('trash','카드 삭제','delete',attrs('card',c.id),'danger')+'</div></div>').join('');
 const children=(d.children||[]).map(c=>'<div class="resultrow"><span class="grow ellipsis">'+esc(c.kind==='pdf'?c.fileName+' · PDF':c.front||'작성 중인 카드')+'</span><button data-action="work-child" data-id="'+esc(c.id)+'">이어서 작성</button>'+ib('trash','임시 작성본 삭제','work-child-delete','data-id="'+esc(c.id)+'"','danger')+'</div>').join('');
 const methods=[['single','edit','mint','직접 작성','텍스트와 사진'],['bulk','table','blue','일괄 작성','여러 카드 제작'],['pdf','pdf','rose','PDF 가져오기','문족·강의안'],['data','json','violet','파일 가져오기','JSON · CSV · TSV']];
 return '<div class="workshop stack"><div class="workshop-head row between"><div><button data-action="home" class="with-icon">← 덱 목록</button><h1>'+esc(d.existing?d.name:'새 덱 만들기')+'</h1><p class="small muted">최종 저장 전까지 라이브러리와 학습 기록은 변경되지 않습니다.</p></div><div class="row"><span class="small muted" id="workStatus">기기에 임시 저장</span><button class="primary" data-action="work-commit" '+(!d.name.trim()||!d.existing&&!cards.length?'disabled':'')+'>'+(d.existing?'변경사항 저장':'덱 만들기')+'</button></div></div><div class="panel work-meta"><div><label for="workName">덱 이름</label><input id="workName" maxlength="120" value="'+esc(d.name)+'" placeholder="덱 이름을 입력하세요"><label for="workDescription">설명 (선택)</label><textarea id="workDescription" rows="2" placeholder="간단한 설명">'+esc(deck.description||'')+'</textarea></div><div><label for="workFolder">저장 위치</label><select id="workFolder">'+folders+'</select><label>덱 색상</label>'+paletteHTML(deck.color)+'</div></div><div class="work-tabs row"><button data-action="work-tab" data-value="cards" class="'+(tab==='cards'?'active':'')+'">카드 구성 · '+cards.length+'장</button><button data-action="work-tab" data-value="settings" class="'+(tab==='settings'?'active':'')+'">학습 설정</button></div>'+(tab==='settings'?'<div class="panel">'+switches(prefs(w,deck))+'</div>':'<div class="row work-tools"><button data-action="work-copy" aria-expanded="'+shelf.open+'">'+(shelf.open?'보관함 숨기기':'다른 덱에서 가져오기')+'</button><button data-action="work-undo" '+(!d.history.undo.length?'disabled':'')+'>↶ 실행 취소</button><button data-action="work-redo" '+(!d.history.redo.length?'disabled':'')+'>↷ 다시 실행</button></div>'+splitView(ctx,'<div class="row between"><button class="primary with-icon" data-action="add-card">'+icon('plus')+'카드 추가</button><div class="row"><button data-action="bulk-editor" '+(!cards.length?'disabled':'')+'>기존 카드 일괄 편집</button><button data-action="select-mode" '+(!cards.length?'disabled':'')+'>선택</button></div></div>'+(ctx.selectMode?'<div class="selectionbar row"><strong>'+ctx.selected.size+'개 선택</strong><button data-action="select-all">전체 선택</button><button data-action="work-top">맨 위</button><button data-action="work-bottom">맨 아래</button><button data-action="bulk-copy">복제</button><button data-action="bulk-star">별표</button><button class="danger" data-action="bulk-delete">삭제</button><button data-action="select-mode">닫기</button></div>':'')+'<div class="transfer-drop-hint">카드를 이곳에 놓아 원하는 위치에 삽입하세요.</div><div class="panel" data-group="card">'+(rows||'<div class="empty"><h2>아직 추가된 카드가 없습니다.</h2><p>카드를 추가한 후 덱 만들기를 눌러 주세요.</p></div>')+'</div>'+(children||d.bulk?'<div class="panel"><h3>작성 중인 카드 및 가져오기</h3>'+children+(d.bulk?'<div class="row"><button data-action="work-bulk-resume">일괄 작성 이어서 열기</button><button class="danger" data-action="work-bulk-discard">작성본 삭제</button></div>':'')+'</div>':'')))+'</div>'
}
