
import * as M from './model.mjs';
import {splitView,initShelf,pendingMoves} from './shelf.mjs';
import {sib,selectButton,$,esc,icon,ib,attrs,grip,mediaImg,typeNames,pathName,star,paletteHTML} from './library-ui.mjs';
import {openEditor,openBulk,importData,validateCard,draftHasChanges,bulkView,importSummaryText} from './editor.mjs';
import {openPDF,resumePDFDraft} from './pdf.mjs';
export const PREFS=[
 ['random','랜덤 학습','카드 순서를 무작위로 섞어요.',false],
 ['gradingMode','학습 모드 / 시험 모드','학습 모드: 문제마다 바로 정답·해설을 보여줘요(객관식은 누르면 바로 채점). 시험 모드: 객관식은 고르기만, 주관식·빈칸은 답을 직접 써서 끝까지 푼 뒤 한꺼번에 채점해요.','individual'],
 ['shuffleChoices','객관식 선지 섞기','선지의 표시 순서를 무작위로 섞어요.',true]
];
const AUTO_MOVE=[
 ['autoCorrectQuiz','객관식/주관식 정답 시 자동 이동','정답을 맞히면 다음 카드로 넘어가요.',true]
]; // '암기 완료 시 자동 이동' is no longer a setting: pressing 암기 완료 always moves on (user 2026-12-11)
const validMode=v=>v==='individual'||v==='batch';
export function deckPrefs(s,deck){const local=deck?.studySettings||{},global=s.settings||{};return {random:typeof local.random==='boolean'?local.random:typeof global.random==='boolean'?global.random:false,gradingMode:validMode(local.gradingMode)?local.gradingMode:validMode(global.gradingMode)?global.gradingMode:'individual',shuffleChoices:typeof local.shuffleChoices==='boolean'?local.shuffleChoices:typeof global.shuffleChoices==='boolean'?global.shuffleChoices:true,...(local.answerMode==='mcq'||local.answerMode==='text'?{answerMode:local.answerMode}:{}),...(local.silhouette===true?{silhouette:true}:{}),...(Number.isInteger(local.choiceCount)?{choiceCount:local.choiceCount}:{})}} // 풀이 방식·실루엣 (2026-12-20) are kept only when set, so older decks compare equal
export function prefs(s,deck){
 const settings=s.settings||{},legacy=typeof settings.autoCorrect==='boolean'?settings.autoCorrect:true;
 return {...deckPrefs(s,deck),autoGrade:true,autoCorrect:legacy,autoCorrectQuiz:typeof settings.autoCorrectQuiz==='boolean'?settings.autoCorrectQuiz:legacy,autoCorrectCard:typeof settings.autoCorrectCard==='boolean'?settings.autoCorrectCard:legacy}
}
export function autoAdvanceFor(s,trigger){const p=prefs(s,null);return trigger==='correct'?p.autoCorrectQuiz:trigger==='memorized'?true:false}
const switchUI=(attrs,on)=>'<span class="switch-ui"><input type="checkbox" role="switch" '+attrs+' '+(on?'checked':'')+'><span class="switch-track" aria-hidden="true"></span><span class="switch-label" aria-hidden="true"></span></span>';
// multi: {on} adds the per-deck switch for instant grading of multi-answer questions.
// deck: {random, shuffle, mcq} adds the deck's 랜덤 순서 / 선지 섞기 switches (changed mid-study; user 2026-12-11).
const deckSwitch=(key,long,short,on,title)=>'<label class="inline-switch deck-switch" title="'+title+'"><span><span class="lbl-long">'+long+'</span><span class="lbl-short">'+short+'</span></span>'+switchUI('aria-label="'+long+'" data-pref="'+key+'" data-pref-scope="study-deck"',on)+'</label>';
export function inlineAutoSwitches(s,{multi=null,deck=null}={}){const p=prefs(s,null);return '<div class="study-options'+(multi?' has-multi':'')+(deck?' has-deck':'')+'" role="group" aria-label="학습 옵션">'+(multi?'<label class="inline-switch" title="객관식 즉시 채점 — 끄면 일괄 채점: 끝까지 푼 뒤 한꺼번에 채점"><span><span class="lbl-long">객관식 즉시 채점</span><span class="lbl-short">즉시 채점</span></span>'+switchUI('aria-label="객관식 즉시 채점" data-pref="gradingMode" data-pref-scope="study-deck"',multi.on)+'</label>':'')+AUTO_MOVE.map(([key,title])=>'<label class="inline-switch" title="'+title+'"><span><span class="lbl-long">'+title+'</span><span class="lbl-short">'+(key==='autoCorrectQuiz'?'정답 시 이동':'암기 시 이동')+'</span></span><span class="switch-ui"><input type="checkbox" role="switch" aria-label="'+title+'" data-pref="'+key+'" data-pref-scope="study" '+(p[key]?'checked':'')+'><span class="switch-track" aria-hidden="true"></span><span class="switch-label" aria-hidden="true"></span></span></label>').join('')+(deck?(deck.noRandom?(deck.sessionRandom!==undefined?deckSwitch('random','카드 랜덤 순서','카드 랜덤',deck.sessionRandom,'켜면 지금 카드 다음부터 섞어서 나와요 (폴더·즐겨찾기 학습)').replace('data-pref-scope="study-deck"','data-pref-scope="study-session"'):''):deckSwitch('random','카드 랜덤 순서','카드 랜덤',deck.random,'켜면 지금 카드 다음부터 섞어서 나와요')) /* 객관식·주관식·실루엣으로 학습 are study modes on the deck's 학습 buttons now (user 2026-12-20 '스위치 말고 학습 모드 버튼') */+(deck.mcq?deckSwitch('shuffleChoices','선지 섞기','선지 섞기',deck.shuffle,deck.noRandom?'이 학습에 나오는 모든 덱의 선지 섞기를 함께 켜고 꺼요':'켜는 즉시 지금 문제의 선지 순서가 섞여요'):''):'')+'</div>'}
// Deck editor: the study settings on one line (user 2026-12-11 '한 줄에'); 학습 / 시험 모드 say how they grade right under the name (user 2026-12-22 '밑에 설명 더 — 일괄·개별 채점').
export function compactSwitches(values,scope='deck'){const sw=(k,label,tip)=>'<label class="switch-row learn-chip" title="'+tip+'"><span class="learn-chip-label">'+label+'</span><span class="switch-ui"><input type="checkbox" role="switch" aria-label="'+label+'" data-pref="'+k+'" data-pref-scope="'+scope+'" '+(values[k]?'checked':'')+'><span class="switch-track" aria-hidden="true"></span><span class="switch-label" aria-hidden="true"></span></span></label>';
 return '<div class="learn-row">'+sw('shuffleChoices','선지 섞기','객관식 선지의 순서를 무작위로 섞어요')+'<div class="learn-chip grading-setting"><span class="learn-chip-label">모드</span><div class="grading-segment two-line" role="radiogroup" aria-label="학습 모드 / 시험 모드">'+[['individual','학습 모드','개별 채점 · 문제마다 바로 정답과 해설'],['batch','시험 모드','일괄 채점 · 끝까지 풀고 한꺼번에']].map(([mode,label,sub])=>'<label class="grading-segment-option"><input type="radio" name="grading-mode-'+scope+'" data-pref="gradingMode" data-pref-scope="'+scope+'" value="'+mode+'" '+(values.gradingMode===mode?'checked':'')+'><span><b>'+label+'</b><small>'+sub+'</small></span></label>').join('')+'</div></div></div>'}
export function switches(values,prefix='deck'){const rows=prefix==='overall'?AUTO_MOVE:PREFS,scope=prefix==='overall'?'global':prefix;return rows.map(([k,title,desc])=>k==='gradingMode'?'<div class="switch-row grading-setting"><span class="grow"><strong>'+title+'</strong><span class="small muted">'+desc+'</span></span><div class="grading-options"><div class="grading-segment" role="radiogroup" aria-label="학습 모드 / 시험 모드">'+[['individual','학습 모드'],['batch','시험 모드']].map(([mode,label])=>'<label class="grading-segment-option"><input type="radio" name="grading-mode-'+scope+'" data-pref="'+k+'" data-pref-scope="'+scope+'" value="'+mode+'" '+(values[k]===mode?'checked':'')+'><span>'+label+'</span></label>').join('')+'</div><span class="small muted">학습: 문제마다 바로 정답·해설 · 시험: 답을 모두 쓴 뒤 한꺼번에 채점</span></div></div>':'<label class="switch-row"><span class="grow"><strong>'+title+'</strong><span class="small muted">'+desc+'</span></span><span class="switch-ui"><input type="checkbox" role="switch" data-pref="'+k+'" data-pref-scope="'+scope+'" '+(values[k]?'checked':'')+'><span class="switch-track" aria-hidden="true"></span><span class="switch-label" aria-hidden="true"></span></span></label>').join('')}
const refs=c=>M.cardRefs(c);
const snapshot=(s,id)=>JSON.stringify([s.decks.find(d=>d.id===id)||null,s.cards.filter(c=>c.deckId===id)]);
// Study settings and the star are personal and change from the study screen/home while a draft exists — they don't make the draft stale.
const contentOf=json=>{try{const [d,c]=JSON.parse(json);if(d){delete d.studySettings;delete d.star}for(const x of c||[])delete x.star;return JSON.stringify([d,c])}catch{return json}};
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
// The rows being written, each with the newer copy a reload left in the one-card editor (it is kept apart until '덱에 넣기' / 돌아가기).
export const writtenRows=d=>(d.bulk?.rows||[]).map(r=>(d.children||[]).find(c=>c.kind!=='pdf'&&c.id===r.id)||r);
// A new deck never saved: what is in it, or null when nothing was written (2026-12-23 '쓰던 덱 이어서').
export function newDeckDraft(d){
 if(d?.kind!=='deck'||d.existing||!d.workspace?.decks?.[0])return null;const w=d.workspace,rows=writtenRows(d),name=String(d.name||'').trim();
 const count=w.cards.length+rows.filter(r=>!r.cardId&&draftHasChanges(r,w)).length;
 return name||count||String(w.decks[0].description||'').trim()||d.attachments?.length||rows.some(r=>draftHasChanges(r,w))||(d.children||[]).some(r=>draftHasChanges(r,w))?{id:d.id,name,count,at:d.updatedAt||0}:null
}
export function makeWorkshop(s,folderId,deckId=null){
 const d=deckId?s.decks.find(x=>x.id===deckId):null;if(deckId&&!d)throw Error('덱이 없어요.');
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
// ☆ is pressed on the study screen and home while a draft waits, like the study settings: a card's star follows the live deck unless it was
// changed inside the draft. The baseline (and the undo steps) move along, so only a star changed here counts as a change (2026-12-23).
export function syncWorkshopStars(s,d){if(!d?.existing||!d.baseline)return;let base;try{base=JSON.parse(d.baseline)}catch{return}if(!Array.isArray(base[1]))return;
 const live=new Map(s.cards.map(c=>[c.id,c])),put=(c,l)=>{if('star' in l)c.star=l.star;else delete c.star},lists=[d.workspace.cards,...[...(d.history?.undo||[]),...(d.history?.redo||[])].map(h=>h.cards||[])];let moved=false;
 for(const b of base[1]){const l=live.get(b.id);if(!l||!!l.star===!!b.star)continue;const was=!!b.star;moved=true;for(const list of lists){const c=list.find(x=>x.id===b.id);if(c&&!!c.star===was)put(c,l)}put(b,l)}
 if(moved)d.baseline=JSON.stringify(base)}
// The deck itself was changed elsewhere after this draft was started (stars and study settings aside).
export const workshopStale=(s,d)=>!!d?.existing&&contentOf(snapshot(s,d.deckId))!==contentOf(d.baseline);
export function commitWorkshop(s,d,verify=validateCard){
 syncWorkshopPrefs(s,d);syncWorkshopStars(s,d);
 const w=d.workspace,deck=structuredClone(w.decks[0]),name=String(d.name||'').trim();if(!name)throw Error('덱 이름을 입력하세요.');
 if(!d.existing&&!w.cards.length)throw Error('카드를 한 장 이상 추가하세요.');
 if(deck.folderId!==null&&!s.folders.some(f=>f.id===deck.folderId))throw Error('저장할 폴더가 없어졌어요. 저장 위치를 다시 골라 주세요.');
 if(workshopStale(s,d))throw Error('이 덱이 다른 곳에서 바뀌어 저장하지 않았어요. 덱을 다시 열어 최신 내용에서 고쳐 주세요.');
 if(!d.existing&&s.decks.some(x=>x.id===deck.id))throw Error('이미 저장된 덱이에요.');
 const moving=pendingMoves(w,s),moveIds=new Set(moving.map(c=>c.id));
 const original=new Set(s.cards.filter(c=>c.deckId===deck.id).map(c=>c.id)),nextIds=new Set(w.cards.map(c=>c.id));
 for(const c of w.cards){if(!original.has(c.id))verify(c);if(!moveIds.has(c.id)&&s.cards.some(x=>x.id===c.id&&x.deckId!==deck.id))throw Error('카드 ID 충돌');for(const ref of refs(c))if(w.media[ref])s.media[ref]=w.media[ref]}
 // Old invalid cards remain intact; edited/new cards were validated by the editor.
 const removed=[...original].filter(id=>!nextIds.has(id));if(removed.length)M.trashItems(s,removed.map(id=>({kind:'card',id})));
 deck.name=M.uniqueName(s,'deck',name,deck.folderId,deck.id);deck.description=String(deck.description||'');deck.studySettings=deckPrefs(w,deck);
 const di=s.decks.findIndex(x=>x.id===deck.id);if(di>=0){if('star' in s.decks[di])deck.star=s.decks[di].star;s.decks[di]=deck}else s.decks.push(deck);
 for(const sourceId of new Set(moving.map(c=>c.deckId))){const session=s.settings.sessions?.[sourceId];if(!session?.ids)continue;const ids=session.ids.filter(id=>!moveIds.has(id)),i=session.ids.slice(0,session.i).filter(id=>!moveIds.has(id)).length;if(!ids.length){delete s.settings.sessions[sourceId];continue}session.ids=ids;session.i=Math.min(i,ids.length);session.complete=session.i>=ids.length;session.visited=(session.visited||[]).filter(id=>!moveIds.has(id));for(const id of moveIds){if(session.attempts)delete session.attempts[id];if(session.results)delete session.results[id]} }
 s.cards=s.cards.filter(c=>!moveIds.has(c.id));
 const session=s.settings.sessions?.[deck.id];if(session?.attempts)for(const c of w.cards){const prior=s.cards.find(x=>x.id===c.id);if(prior&&JSON.stringify({...prior,star:0})!==JSON.stringify({...c,star:0}))delete session.attempts[c.id]}// New cards join the end of an unfinished session, so 이어서 학습 reaches them; ratings of existing cards stay.
 {const live=s.settings.sessions?.[deck.id];if(live&&!live.complete&&Array.isArray(live.ids)){const have=new Set(live.ids);for(const c of w.cards)if(!original.has(c.id)&&!have.has(c.id))live.ids.push(c.id)}}
 const first=s.cards.findIndex(x=>x.deckId===deck.id),cards=structuredClone(w.cards);s.cards=s.cards.filter(x=>x.deckId!==deck.id);s.cards.splice(first<0?s.cards.length:first,0,...cards);M.validate(s);return deck
}
// 'AI로 카드 만들기' three steps — the deck editor's attach panel and the 새 덱 → 파일 첨부 dialog share it (user 2026-12-20).
// The tips step: how this user's cards are made (handover notes §7) — shown as phrases to add, and copyable in one go.
export const AI_TIPS=[['한 카드에는 개념 하나만, 질문만 봐도 주제를 알 수 있게','섞이면 카드를 나눠요'],['자료에 있는 내용만 쓰고, 기출은 원문을 그대로, 출처는 카드 제목에 남겨 줘','불확실한 정답은 해설에 밝혀요'],['객관식은 선지마다 왜 틀렸는지 해설을 달아 줘','한 카드로 여러 개념을 복습할 수 있어요'],['외울 핵심어는 빈칸 카드로, 빈칸은 꼭 필요한 말에만','한 문장에 빈칸 여러 개도 돼요'],['주관식은 영어·약어도 정답으로 인정해 줘','다른 표기를 같이 넣을 수 있어요'],['모양으로 알아보는 사진은 실루엣 카드로','사진 카드로 들어가요. 그림자로 풀려면 덱의 ‘실루엣으로’를 누르세요. 배경이 투명하거나 단색이면 잘 돼요'],['청진음·영상은 문제나 정답에 붙여 줘','열 때나 정답을 볼 때 바로 재생돼요'],['증례 수치는 검사 수치 칸으로 빼 줘','접었다 펼 수 있어서 문제가 짧아져요'],['비교·감별은 해설에 표로 정리해 줘','문제에도 표를 넣을 수 있고, 칸 합치기도 돼요'],['카드 제목엔 출처(시험·연도·번호)나 주제를 같은 규칙으로','제목은 카드 맨 위와 목록에 크게 보여요']];
export function aiSteps({named=false}={}){const tip=([t,d])=>'<li><b>“'+t+'”</b>'+(d?'<span>: '+d+'</span>':'')+'</li>';
 return '<div class="ai-steps'+(named?' ai-steps-named':'')+'">'+(named?'':'<p class="ai-steps-title">'+icon('sparkle')+'AI로 카드 만들기</p>')+'<ol>'
 +'<li class="ai-step" data-step="1"><span class="ai-n">1</span><div class="ai-body"><b>AI에게 보낼 글 복사</b><small>카드 형식과 부탁이 함께 복사돼요</small></div><button type="button" class="with-icon ai-go" data-action="copy-ai-format" data-mode="ask">'+icon('copy')+'복사</button></li>'
 +'<li class="ai-step" data-step="2"><span class="ai-n">2</span><div class="ai-body"><b>평소 쓰는 AI 채팅에 붙여넣기</b><small>ChatGPT·Claude·Gemini 등 아무거나 괜찮아요. 강의안 PDF나 사진을 같이 올려 보내세요</small></div></li>'
 +'<li class="ai-step ai-tip-step" data-step="3"><span class="ai-n">3</span><div class="ai-body"><b>이렇게 덧붙이면 카드가 더 좋아져요</b><small>필요한 것만 골라 2번 메시지에 같이 쓰세요</small><button type="button" class="with-icon ai-go" data-action="copy-ai-tips">'+icon('copy')+'전부 복사</button><details class="ai-tips-fold"><summary>'+AI_TIPS.length+'가지 보기</summary><ul class="ai-tips">'+AI_TIPS.map(tip).join('')+'</ul></details></div></li>'
 +'<li class="ai-step" data-step="4"><span class="ai-n">4</span><div class="ai-body"><b>AI가 준 JSON 코드를 통째로 복사해 붙여넣기</b><small>'+(named?'붙여넣는 순간 새 덱이 만들어져요.':'새 카드는 붙여넣는 순간 이 덱에 들어가요. 있던 카드를 고치는 내용이면 무엇이 바뀌는지 먼저 보여 드려요.')+'</small>'
 +'<small class="ai-file-note">'+(named?'JSON 파일로 받았다면 아래 칸이나 <b>홈 화면 아무 곳</b>에 끌어다 놓아도 돼요 — 덱 이름은 <b>파일 이름</b>으로 자동으로 정해져요.':'JSON 파일로 받았다면 위 칸에 끌어다 놓아도 돼요.')+'</small>'
 +'<div class="ai-paste-row">'+(named?'<input id="aiDeckName" class="ai-name" maxlength="120" placeholder="덱 이름 (비우면 ‘AI 카드’)" aria-label="덱 이름">':'')+'<textarea id="aiPaste" rows="2" placeholder="JSON 코드 붙여넣기" aria-label="JSON 코드 붙여넣기"></textarea><button type="button" data-action="ai-paste-go">넣기</button></div></div></li></ol>'
 +(named?'':'<div class="row between attach-caption"><p class="small muted">PDF · JSON · CSV · TSV 파일도 바로 첨부돼요</p><button class="with-icon guide-link" data-action="attach-guide">'+icon('info')+'첨부 가이드</button></div>')+'</div>'}
// 선택 바 = the same icon bar as the deck list (user 2026-12-22 '덱 수정의 선택 바는 덱 항목 것을 따라'); names show on hover
function workSelectionBar(ctx){const n=ctx.selected.size;return '<div class="row between selectionbar"><strong>'+n+'개 선택</strong><div class="row sel-tools">'+sib('checkAll','전체 선택','select-all')+sib('dup','복제','bulk-copy',!n)+sib('toTop','맨 위로','work-top',!n)+sib('toBottom','맨 아래로','work-bottom',!n)+sib('star','즐겨찾기','bulk-star',!n)+sib('sparkle','AI로 고치기','ai-fix-selected',!n)+sib('download','내보내기 (PDF · JSON)','share-selected',!n)+sib('trash','삭제','bulk-delete',!n,'sel-del')+'<span class="sel-sep"></span>'+sib('close','선택 닫기','select-mode')+'</div></div>'}
// a card without question text: a photo card, or one that really has no question (saved before 2026-12-23)
const noText=c=>c.frontMedia?.length||c.optionMedia?.some(l=>l?.length)?'사진 카드':'문제 없음';
// 저장 단추 (2026-12-23): greyed '저장됨' until something changed, so it says whether there is anything to save
export function commitState(w){const d=w.workshop,ok=d.existing||w.state.cards.length>0, /* no name yet: the button still works and takes you to the name box (2026-12-24) */changed=!d.existing||workshopChanged(w);return{off:!ok||!changed,label:!d.existing?'덱 만들기':changed?'변경사항 저장':'저장됨'}}
// the folded deck info in one line: where it lives · how it grades · its colour
export function workInfo(w){const deck=w.state.decks[0],f=w.state.folders.find(x=>x.id===deck.folderId),none=deck.color===M.NO_COLOR;
 return '<span class="work-info-where">'+esc(f?f.name:deck.shared?'공유 드라이브':'홈')+'</span><span>· '+(deckPrefs(w.state,deck).gradingMode==='batch'?'시험 모드':'학습 모드')+' · '+(none?'색 없음':'색')+'</span>'+(none?'':'<i class="work-dot" style="background:'+esc(M.color(deck.color,M.DEFAULT_DECK_COLOR))+'"></i>')}
// the search box at the top looks inside this deck while it is edited: rows that don't match are only hidden, so the order and the drop places stay true
export function workMatches(w){const q=M.normalizeText(w.query||'');return q?w.state.cards.filter(c=>M.normalizeText(M.cardSearchText(c)).includes(q)):w.state.cards}
export const workCount=(w,n)=>'· '+w.state.cards.length+'장'+(M.normalizeText(w.query||'')?' 중 '+n+'장':'');
const cardLine=(w,c,i)=>{const title=M.cardInfo(c),tag=title?'p':'h3',answer=c.type==='mcq'?M.answerText(c):c.back||'';
 return '<div class="grow card-line"><div class="cl-q">'+(title?'<h3 class="ellipsis card-title-preview" title="'+esc(title)+'">'+esc(title)+'</h3>':'')+'<'+tag+' class="ellipsis card-prompt-preview'+(title?' card-prompt-sub':'')+'" title="'+esc(c.front||noText(c))+'">'+esc(String(c.front||noText(c)).replace(/\{\{([^{}]+)\}\}/g,'[$1]'))+'</'+tag+'></div><div class="cl-a"><span class="card-no">#'+(i+1)+'</span><span class="tag">'+typeNames[c.silhouette&&c.type==='image'?'silhouette':c.type]+'</span>'+(answer?'<p class="small muted ellipsis card-answer-preview">'+esc(answer)+'</p>':'')+(c.origin?'<p class="small muted origin-label">'+esc(c.origin.path||'')+(Object.hasOwn(w.settings.pendingMoves||{},c.id)?' · 이동 예정':'')+'</p>':'')+'</div>'+(c.frontMedia?.[0]?mediaImg(w,c.frontMedia[0],'thumb'):'')+'</div>'};
export function workshopView(ctx){
 const d=ctx.workshop,w=d.workspace,deck=w.decks[0],cards=w.cards,shelf=initShelf(ctx),found=workMatches(ctx),shown=new Set(found.map(c=>c.id)),filtered=!!M.normalizeText(ctx.query||'');ctx.visible=found.map(c=>({kind:'card',id:c.id}));
 if(filtered)for(const key of [...ctx.selected])if(!shown.has(key.slice(5)))ctx.selected.delete(key); // never act on a picked card the search has hidden
 const sharedDeck=!!deck.shared; // a shared deck (admin editing it in place) stays inside the shared drive
 const folders='<option value="">'+(sharedDeck?'공유 드라이브':'홈')+'</option>'+w.folders.filter(f=>!!f.shared===sharedDeck).map(f=>'<option value="'+esc(f.id)+'" '+(deck.folderId===f.id?'selected':'')+'>'+esc(M.folderPath(w,f.id).map(x=>x.name).join(' / '))+'</option>').join('');
 const rows=cards.map((c,i)=>'<div class="cardrow '+(ctx.selected.has('card:'+c.id)?'picked':'')+(ctx.moreOpen===c.id?' more-open':'')+'" data-item-kind="card" data-item-id="'+esc(c.id)+'"'+(shown.has(c.id)?'':' hidden')+'>'+(ctx.selectMode?'<input type="checkbox" data-select="card" data-id="'+esc(c.id)+'" '+(ctx.selected.has('card:'+c.id)?'checked':'')+' aria-label="선택">':'')+grip('card',c)+cardLine(w,c,i)+'<button type="button" class="tile-more" data-action="tile-more" aria-label="카드 메뉴 (즐겨찾기·수정·복제·삭제)" aria-expanded="'+(ctx.moreOpen===c.id)+'">'+icon('more')+'</button><div class="row ops">'+star('card',c)+ib('edit','카드 수정','edit-card',attrs('card',c.id))+ib('copy','카드 복제','duplicate',attrs('card',c.id))+ib('trash','카드 삭제','delete',attrs('card',c.id),'danger')+'</div></div>').join('');
 const composing=!!(ctx.inlineBulk&&ctx.bulk),busyTool=composing?'disabled':'',save=commitState(ctx);
 const nameBox='<label for="workName">덱 이름</label><input id="workName" maxlength="120" value="'+esc(d.name)+'" placeholder="덱 이름을 입력하세요">',about='<label for="workDescription">설명 (선택)</label><textarea id="workDescription" rows="2" placeholder="간단한 설명">'+esc(deck.description||'')+'</textarea>',place='<div><label for="workFolder">저장 위치</label><select id="workFolder">'+folders+'</select><label>덱 색상</label>'+paletteHTML(deck.color)+'</div>';
 const learning='<section class="panel work-learning compact" aria-labelledby="workLearningTitle"><h2 id="workLearningTitle" title="이 덱을 어떻게 학습할지 · 학습 중에도 바꿀 수 있어요">학습 설정</h2>'+compactSwitches(deckPrefs(w,deck))+'</section>';
 // a deck that already exists is opened for its cards: only the name shows, the rest folds behind one line (2026-12-23)
 const info=d.existing?'<div class="panel work-name">'+nameBox+'<button type="button" class="work-info" data-action="work-info" aria-expanded="'+!!ctx.infoOpen+'" aria-controls="workMore" title="설명·저장 위치·색상·학습 설정">'+'<span class="work-info-text">'+workInfo(ctx)+'</span><span class="tool-chevron">'+icon('chevron')+'</span></button></div>'+(ctx.infoOpen?'<div class="work-more" id="workMore"><div class="panel work-meta"><div>'+about+'</div>'+place+'</div>'+learning+'</div>':''):'<div class="panel work-meta"><div>'+nameBox+about+'</div>'+place+'</div>'+learning;
 // the three ways in press the same buttons of the tools row, so they always do the same thing
 const add=(v,glyph,label)=>'<button type="button" class="with-icon" data-action="empty-add" data-value="'+v+'">'+icon(glyph)+label+'</button>',empty='<div class="empty work-empty">'+(composing||ctx.attachOpen||shelf.open?'<p>아직 카드가 없어요.</p>':'<h2>카드를 넣어 볼까요?</h2><div class="work-empty-ways">'+add('attach-file','sparkle','AI로 만들기 · 파일 첨부')+add('write-cards','edit','직접 작성')+add('work-copy','library','다른 덱에서 가져오기')+'</div>')+'</div>';
 const sep='<span class="tool-separator" aria-hidden="true"></span>';

 return '<div class="workshop stack"><div class="workshop-head"><button data-action="home" class="with-icon work-back" aria-label="← 돌아가기">←<span>돌아가기</span></button><h1 class="ellipsis">'+esc(d.existing?d.name:'새 덱 만들기')+'</h1><button class="primary" data-action="work-commit" '+(save.off?'disabled':'')+'>'+save.label+'</button></div>'+info+'<div class="row between work-card-heading"><h2>카드 구성 <span class="small muted">'+workCount(ctx,found.length)+'</span></h2></div><div class="row work-tools unified-tools'+(ctx.moreOpen==='tools'?' more-open':'')+'" aria-label="카드 제작 도구"><button class="with-icon primary attach-main" data-action="attach-file" '+busyTool+' aria-expanded="'+!!ctx.attachOpen+'" aria-controls="attachPanel">'+icon('paperclip')+'<span class="t-long">파일 첨부</span><span class="t-short">첨부</span></button><button class="with-icon compose-toggle" data-action="write-cards" '+(ctx.composerClosing?'disabled':'')+' aria-expanded="'+composing+'" aria-controls="inlineComposer">'+icon('edit')+'<span class="t-long">카드 직접 작성</span><span class="t-short">작성</span><span class="tool-chevron">'+icon('chevron')+'</span></button><button class="with-icon shelf-toggle" data-action="work-copy" '+busyTool+' aria-expanded="'+shelf.open+'" aria-controls="cardShelf">'+icon('library')+'<span class="t-long">다른 덱에서 가져오기</span><span class="t-short">가져오기</span><span class="tool-chevron">'+icon('chevron')+'</span></button>'+sep+(cards.length?'<button class="with-icon ai-fix-open" data-action="ai-fix" '+busyTool+' title="카드 내용과 부탁을 한 번에 복사해 AI에게 보내고, 답을 붙여넣어 카드를 고쳐요">'+icon('sparkle')+'<span>AI로 고치기</span></button>'+selectButton(ctx,composing)+sep:'')+'<button class="with-icon ai-format-copy" data-action="copy-ai-format" title="AI(ChatGPT·Claude 등)에게 붙여넣으면 이 사이트에 맞는 카드 JSON을 만들어 줘요">'+icon('copy')+'<span class="t-long">AI용 JSON 형식 복사</span><span class="t-short">AI 형식</span></button>'+(cards.length?'<button class="with-icon" data-action="work-export" '+(composing?'disabled':'')+' title="이 덱의 카드를 모두 내보내기 — PDF 문제지(문제 옆에 정답) 또는 JSON">'+icon('download')+'<span>내보내기</span></button>':'')+'<button class="with-icon history-tool" data-action="work-undo" aria-label="실행 취소" '+(!d.history.undo.length||composing?'disabled':'')+'>'+icon('undo')+'</button><button class="with-icon history-tool" data-action="work-redo" aria-label="다시 실행" '+(!d.history.redo.length||composing?'disabled':'')+'>'+icon('redo')+'</button><button type="button" class="tile-more tools-more" data-action="tile-more" aria-label="더 보기'+(cards.length?' (선택·내보내기)':'')+'" aria-expanded="'+(ctx.moreOpen==='tools')+'">'+icon('more')+'</button></div>'+(composing?'<section id="inlineComposer" class="inline-composer panel" aria-label="카드 직접 작성">'+bulkView(ctx,{inline:true})+'</section>':'')+splitView(ctx,''+(ctx.attachOpen?'<div class="attach-panel" id="attachPanel"><label class="attach-drop" for="workFile">'+icon('paperclip')+'<span>파일을 선택하거나 이곳에 끌어다 놓으세요</span><input id="workFile" type="file" multiple accept=".pdf,.json,.csv,.tsv,application/pdf" aria-label="카드 파일 선택"></label>'+aiSteps()+'</div>':'')+((d.attachments||[]).length?'<div class="panel attachment-queue"><h3>첨부파일 · '+d.attachments.length+'개 남음 <small class="muted">아직 덱에 넣지 않았어요</small></h3>'+d.attachments.map(f=>'<div class="resultrow"><span class="grow ellipsis">'+esc(f.name)+'</span>'+(d.activeAttachment===f.id&&ctx.bulk?.importSummary?'<span class="import-summary small muted">'+esc(importSummaryText(ctx.bulk.importSummary))+'</span><button class="primary" data-action="import-apply">바뀌는 내용 보기</button>':'<button data-action="attachment-open" data-id="'+esc(f.id)+'" '+(composing||d.activeAttachment&&d.activeAttachment!==f.id?'disabled':'')+'>'+(d.activeAttachment===f.id?'이어서 검토':'열기')+'</button>')+ib('trash','첨부파일 제외','attachment-remove','data-id="'+esc(f.id)+'" '+busyTool)+'</div>').join('')+'</div>':'')+(ctx.selectMode?workSelectionBar(ctx):'')+'<div class="transfer-drop-hint">카드 사이 또는 빈 공간에 놓아 추가하세요.</div><div class="panel'+(filtered?' filtered':'')+'" data-group="card" '+(composing?'inert':'')+'>'+(rows?rows+'<p class="empty work-nomatch"'+(found.length?' hidden':'')+'>맞는 카드가 없어요. 검색어를 지우면 모두 보여요.</p>':empty)+'</div>')+'</div>'
}

export function workshopLinkedPlan(s,d,opts={}){
 const live=new Map(s.cards.map(c=>[c.id,c])),baselines=d.workspace.settings.copyBaselines||{};
 return M.linkedEditPlan(s,d.workspace.cards.map(after=>({before:live.get(after.id)||baselines[after.id],after})),d.deckId,opts)
}
