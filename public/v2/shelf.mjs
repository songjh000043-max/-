
import * as M from './model.mjs';
import {esc,icon,mediaImg,cardThumb,pathName,typeNames} from './library-ui.mjs';

export function transferDuplicates(work,source,ids){
 const wanted=new Set(ids),keys=new Set(work.cards.map(M.signature)),fronts=new Set(work.cards.map(c=>M.normalizeText(c.front)).filter(Boolean));
 return source.cards.filter(c=>wanted.has(c.id)).map(c=>{const key=M.signature(c),front=M.normalizeText(c.front),kind=keys.has(key)?'exact':front&&fronts.has(front)?'similar':'';keys.add(key);if(front)fronts.add(front);return {id:c.id,kind}});
}
export function stageTransfer(work,source,ids,mode0='copy',index=work.cards.length){
 const wanted=new Set(ids),target=work.decks[0].id,existing=new Set(work.cards.map(c=>c.id)),insert=[];
 work.settings.pendingMoves??={};
 for(const c of source.cards.filter(c=>wanted.has(c.id)&&c.deckId!==target)){
  const mode=mode0==='move'&&!source.decks.find(d=>d.id===c.deckId)?.shared?'move':'copy'; // shared-drive cards are read-only: '이동' copies them
  if(mode==='move'&&existing.has(c.id))continue;
  const n=structuredClone(c);n.deckId=target;n.origin={deckId:c.deckId,path:pathName(source,c.deckId),cardId:c.id};
  if(mode==='move'){work.settings.pendingMoves[c.id]=JSON.stringify(c);if(source.ratings[c.id])work.ratings[c.id]=source.ratings[c.id]}
  else{n.id=M.id();n.star=false;n.linkedRoot=M.copyRoot(source,c);work.settings.copyBaselines??={};work.settings.copyBaselines[n.id]=structuredClone(n)}
  for(const ref of M.cardRefs(c))if(source.media[ref])work.media[ref]=source.media[ref];
  insert.push(n)
 }
 work.cards.splice(Math.max(0,Math.min(index,work.cards.length)),0,...insert);return insert.map(c=>c.id)
}
export function reorderGroup(work,ids,index){
 const picked=new Set(ids),a=work.cards,group=a.filter(c=>picked.has(c.id)),remaining=a.filter(c=>!picked.has(c.id));
 const at=a.slice(0,index).filter(c=>!picked.has(c.id)).length;
 remaining.splice(at,0,...group);work.cards=remaining
}
export function pendingMoves(work,live){
 const pending=work.settings.pendingMoves||{},moves=[];
 for(const c of work.cards)if(Object.hasOwn(pending,c.id)){
  const original=live.cards.find(x=>x.id===c.id);
  if(!original||original.deckId===c.deckId||JSON.stringify(original)!==pending[c.id])throw Error('옮기려던 원본 카드가 바뀌었어요. 그 카드를 여기서 빼고 다시 가져와 주세요.');
  moves.push(original)
 }
 return moves
}
export function historySnapshot(s){return structuredClone({cards:s.cards,ratings:s.ratings,moves:s.settings.pendingMoves||{}})}
export function restoreHistory(s,h){s.cards=structuredClone(h.cards);s.ratings=structuredClone(h.ratings);s.settings.pendingMoves=structuredClone(h.moves)}
export function pushHistory(h,before,after){
 if(JSON.stringify(before)===JSON.stringify(after))return;
 h.undo.push(before);if(h.undo.length>50)h.undo.shift();h.redo=[]
}
export function initShelf(w){
 const d=w.workshop;d.shelf??={open:false,mode:'copy',selected:[],folders:[],decks:[],query:'',rating:'',type:'',star:false};
 d.history??={undo:[],redo:[]};
 return d.shelf
}
const button=(action,label,extra='')=>'<button type="button" data-action="'+action+'" '+extra+'>'+label+'</button>';
const handle=(kind,id)=>'<button type="button" class="shelf-grip grip" data-transfer-kind="'+kind+'" data-transfer-id="'+esc(id)+'" aria-label="드래그 이동">'+icon('grip')+'</button>';
function settingsRead(key,fallback){try{return Number(localStorage.getItem(key))||fallback}catch{return fallback}}
function settingsWrite(key,v){try{localStorage.setItem(key,String(v))}catch{}}
// Cards staged to move into the deck being edited now live there: hide them (and their count) in the source list.
export function movedHere(w){const pending=w.state.settings.pendingMoves||{};return new Set(w.state.cards.filter(c=>Object.hasOwn(pending,c.id)).map(c=>c.id))}
export function visibleSource(w){
 const f=initShelf(w),s=w.live(),q=M.normalizeText(f.query),moved=movedHere(w);
 return s.cards.filter(c=>c.deckId!==w.deckId&&!moved.has(c.id)&&(!q||M.normalizeText(pathName(s,c.deckId)+' '+M.cardSearchText(c)).includes(q))&&(!f.rating||M.ratingStatus(s.ratings[c.id])===(f.rating==='seen'?'fresh':f.rating))&&(!f.type||(c.type==='image'||c.type==='basic'?'text':c.type)===f.type)&&(!f.star||c.star))
}
function sourceRows(w){
 const f=initShelf(w),s=w.live(),all=visibleSource(w),active=!!(f.query||f.rating||f.type||f.star),selected=new Set(f.selected),pending=new Set(w.state.cards.filter(c=>Object.hasOwn(w.state.settings.pendingMoves||{},c.id)).map(c=>c.id)),byDeck=new Map();
 for(const c of all){if(!byDeck.has(c.deckId))byDeck.set(c.deckId,[]);byDeck.get(c.deckId).push(c)}
 const numberOf=new Map(),perDeck=new Map();for(const c of s.cards){const n=(perDeck.get(c.deckId)||0)+1;perDeck.set(c.deckId,n);numberOf.set(c.id,n)}
 const row=c=>'<div class="shelf-card '+(selected.has(c.id)?'picked ':'')+(pending.has(c.id)?'pending':'')+'" data-source-row="'+esc(c.id)+'" tabindex="0"><input type="checkbox" data-copy-id="'+esc(c.id)+'" aria-label="카드 선택" '+(selected.has(c.id)?'checked':'')+'>'+handle('source',c.id)+(c.frontMedia?.[0]?M.photoMasks(c,0).length?cardThumb(s,c,0,'shelf-thumb'):mediaImg(s,c.frontMedia[0],'shelf-thumb'):'')+'<div class="grow"><strong title="'+esc(c.front||'사진 카드')+'">'+esc(c.front||'사진 카드')+'</strong><small><span class="card-no">#'+numberOf.get(c.id)+'</span><span class="shelf-type">'+esc(typeNames[c.type])+(pending.has(c.id)?' · 이동 예정':'')+'</span></small></div><span class="rating-dot progress-'+M.ratingStatus(s.ratings[c.id])+'"></span>'+button('shelf-preview','보기','data-id="'+esc(c.id)+'" class="shelf-preview"')+'</div>';
 const moved=movedHere(w),deck=d=>{const cards=byDeck.get(d.id)||[],count=s.cards.filter(c=>c.deckId===d.id&&!moved.has(c.id)).length,opened=active||f.decks.includes(d.id);if(d.id===w.deckId||active&&!cards.length)return '';return '<div class="shelf-deck"><div class="shelf-branch">'+button('shelf-deck',(opened?'▾':'▸')+' '+icon('deck')+'<span class="grow">'+esc(d.name)+'</span><small>'+count+'장</small>','data-id="'+esc(d.id)+'" class="branch-toggle"')+button('shelf-select-deck','선택','data-id="'+esc(d.id)+'" title="덱 전체 선택"')+handle('deck',d.id)+'</div>'+(opened?'<div class="shelf-children">'+(cards.map(row).join('')||'<small class="muted">카드 없음</small>')+'</div>':'')+'</div>'};
 const folders=(parent,seen=new Set(),shared=null)=>s.folders.filter(x=>x.parentId===parent&&!seen.has(x.id)&&(shared===null||!!x.shared===shared)).map(x=>{const open=active||f.folders.includes(x.id),next=new Set([...seen,x.id]);const inner=open?folders(x.id,next)+s.decks.filter(d=>d.folderId===x.id).map(deck).join(''):'';if(active&&!inner)return '';return '<div class="shelf-folder">'+button('shelf-folder',(open?'▾':'▸')+' '+icon('folder')+'<span>'+esc(x.name)+'</span>','data-id="'+esc(x.id)+'" class="branch-toggle"')+(open?'<div class="shelf-children">'+inner+'</div>':'')+'</div>'}).join('');
 // 내 드라이브 and 공유 드라이브 are separate boxes, so it is always clear where a card comes from (user 2026-12-11)
 const zone=shared=>folders(null,new Set(),shared)+s.decks.filter(d=>d.folderId===null&&!!d.shared===shared).map(deck).join('');
 const mine=zone(false),common=zone(true);
 const none=active?'찾는 카드가 없어요.':'가져올 카드가 없어요.';if(!common)return mine||'<div class="empty">'+none+'</div>';
 return '<div class="shelf-zone shelf-zone-mine"><div class="shelf-zone-title">'+icon('folder')+'내 드라이브</div>'+(mine||'<small class="muted shelf-zone-empty">'+none+'</small>')+'</div><div class="shelf-zone shelf-zone-shared"><div class="shelf-zone-title">'+icon('share')+'공유 드라이브 <small>읽기 전용 · 가져오면 내 덱에 복사돼요</small></div>'+common+'</div>'
}
// the shelf (left, where cards come from) starts at half the width — 40% was too narrow to read (user 2026-12-12); new key so old narrow widths don't stick
const SHELF_RATIO='dc2-shelf-ratio-v2';
export function shelfView(w){
 const f=initShelf(w),ratio=Math.max(25,Math.min(65,settingsRead(SHELF_RATIO,50))),height=Math.max(30,Math.min(75,settingsRead('dc2-shelf-height',52)));
 const opts=(a,v)=>a.map(([k,t])=>'<option value="'+k+'" '+(v===k?'selected':'')+'>'+t+'</option>').join('');
 return '<section class="shelf-panel" id="cardShelf" aria-label="다른 덱에서 가져오기" style="--shelf-height:'+height+'dvh"><div class="shelf-mobile-resize" data-split="height" role="separator" tabindex="0" aria-orientation="horizontal" aria-label="다른 덱에서 가져오기 칸 높이 조절"></div><div class="shelf-head row between"><h3>다른 덱에서 가져오기</h3><div class="shelf-modes row">'+button('shelf-mode','복사','data-value="copy" aria-pressed="'+(f.mode==='copy')+'" title="원본 덱에 그대로 두고 복사"')+button('shelf-mode','이동','data-value="move" aria-pressed="'+(f.mode==='move')+'" title="덱을 저장하면 원래 덱에서 옮겨 와요"')+'</div>'+button('work-copy','닫기')+'</div><input id="shelfSearch" placeholder="덱·카드 검색" value="'+esc(f.query)+'"><div class="shelf-filters"><select data-shelf-filter="rating" aria-label="학습 상태">'+opts([['','전체 상태'],['known','암기 완료'],['missed','오답'],['fresh','미학습']],f.rating)+'</select><select data-shelf-filter="type" aria-label="카드 유형">'+opts([['','전체 유형'],...Object.entries(typeNames).filter(([v])=>!['image','basic','occlusion','silhouette'].includes(v))],f.type)+'</select><label class="check-label shelf-star"><input type="checkbox" data-shelf-filter="star" '+(f.star?'checked':'')+'>즐겨찾기만</label></div><div class="shelf-tree" tabindex="0">'+sourceRows(w)+'</div><div class="shelf-footer"><strong id="shelfCount">'+f.selected.length+'장 선택</strong>'+button('shelf-all','전체 선택','title="지금 보이는 카드 모두 선택"')+button('shelf-clear','선택 해제')+button('shelf-add',f.selected.length+'장 '+(f.mode==='move'?'이동':'추가'),'class="primary" '+(!f.selected.length?'disabled':''))+'</div></section>'
}
export function splitView(w,body){
 const f=initShelf(w),ratio=Math.max(25,Math.min(65,settingsRead(SHELF_RATIO,50)));
 return '<div class="work-split '+(f.open?'shelf-open':'')+'" style="--shelf-ratio:'+ratio+'%;--shelf-height:'+Math.max(30,Math.min(75,settingsRead('dc2-shelf-height',52)))+'dvh">'+(f.open?shelfView(w)+'<div class="shelf-divider" data-split="width" role="separator" tabindex="0" aria-label="화면 분할 비율 조절" aria-orientation="vertical" aria-valuemin="25" aria-valuemax="65" aria-valuenow="'+ratio+'"></div>':'')+'<div class="work-target">'+body+'</div></div>'
}
function keepScroll(w,fn){
 const old=document.querySelector('.shelf-tree')?.scrollTop||0,target=document.querySelector('.work-target')?.scrollTop||0;
 fn();const a=document.querySelector('.shelf-tree'),b=document.querySelector('.work-target');if(a)a.scrollTop=old;if(b)b.scrollTop=target
}
function redraw(w){keepScroll(w,()=>w.draw())}
function refreshSelection(w){const f=initShelf(w),selected=new Set(f.selected);document.querySelectorAll('[data-source-row]').forEach(el=>{const on=selected.has(el.dataset.sourceRow);el.classList.toggle('picked',on);el.querySelector('input[data-copy-id]').checked=on;el.setAttribute('aria-selected',String(on))});const count=document.querySelector('#shelfCount'),add=document.querySelector('[data-action=shelf-add]');if(count)count.textContent=f.selected.length+'장 선택';if(add){add.disabled=!f.selected.length;add.textContent=f.selected.length+'장 '+(f.mode==='move'?'이동':'추가')}}
function refreshSource(w){
 const tree=document.querySelector('.shelf-tree');if(tree){const top=tree.scrollTop;tree.innerHTML=sourceRows(w);tree.scrollTop=top}
 const f=initShelf(w),count=document.querySelector('#shelfCount'),add=document.querySelector('[data-action=shelf-add]');if(count)count.textContent=f.selected.length+'장 선택';if(add){add.disabled=!f.selected.length;add.textContent=f.selected.length+'장 '+(f.mode==='move'?'이동':'추가')}
}
function visibleIds(){return [...document.querySelectorAll('[data-source-row]')].map(n=>n.dataset.sourceRow)}
function selectSource(w,id,{range=false,toggle=false}={}){
 const f=initShelf(w),set=new Set(f.selected),visible=visibleIds(),i=visible.indexOf(id),j=visible.indexOf(w.sourceAnchor);
 if(range&&i>=0&&j>=0){for(const k of visible.slice(Math.min(i,j),Math.max(i,j)+1))set.add(k)}
 else if(toggle){set.has(id)?set.delete(id):set.add(id)}else{set.clear();set.add(id)}
 w.sourceAnchor=id;f.selected=[...set];refreshSelection(w);w.persistDrafts().catch(w.fail)
}
export async function addFromShelf(w,ids,index=w.state.cards.length){
 const f=initShelf(w),s=w.live(),mode=f.mode,valid=s.cards.filter(c=>ids.includes(c.id)&&c.deckId!==w.deckId&&!(f.mode==='move'&&w.state.cards.some(x=>x.id===c.id)));
 if(!valid.length)return w.toast('추가할 카드가 없어요.');
 let accepted=valid.map(c=>c.id);const dup=transferDuplicates(w.state,s,accepted).filter(x=>x.kind);
 if(dup.length){
  const answer=await w.ask('중복 카드 확인','<p>같거나 비슷한 카드가 '+dup.length+'장 있어요. 그래도 넣을 카드를 골라 주세요.</p><div class="copy-list">'+dup.map(x=>'<label class="copy-option"><input type="checkbox" data-dup-id="'+esc(x.id)+'" '+(x.kind==='similar'?'checked':'')+'><span>'+esc(s.cards.find(c=>c.id===x.id)?.front||'사진 카드')+'<small>'+(x.kind==='exact'?'동일 카드':'중복 의심')+'</small></span></label>').join('')+'</div><div class="row"><button type="button" id="dupAll">모두 포함</button><button type="button" id="dupNone">모두 제외</button></div>',{ok:'선택 반영',onOpen:()=>{document.querySelector('#dupAll').onclick=()=>document.querySelectorAll('[data-dup-id]').forEach(x=>x.checked=true);document.querySelector('#dupNone').onclick=()=>document.querySelectorAll('[data-dup-id]').forEach(x=>x.checked=false)},readValues:()=>[...document.querySelectorAll('[data-dup-id]:checked')].map(x=>x.dataset.dupId)});
  if(answer===null)return;const rejected=new Set(dup.filter(x=>!answer.includes(x.id)).map(x=>x.id));accepted=accepted.filter(x=>!rejected.has(x))
 }
 if(!accepted.length)return w.toast('추가할 카드가 없어요.');
 const added=await w.mutate(state=>stageTransfer(state,s,accepted,mode,index),{render:false,ready:()=>{f.selected=f.selected.filter(x=>!accepted.includes(x))},shown:()=>redraw(w)});
 for(const id of added){const el=[...document.querySelectorAll('[data-item-kind=card]')].find(n=>n.dataset.itemId===id);el?.animate?.([{background:'var(--accent)'},{background:'transparent'}],{duration:450})}
 w.toast('카드 '+added.length+'장을 '+(mode==='move'?'옮겨 올게요 · 저장하면 옮겨져요':'가져왔어요'))
}
export async function shelfAction(w,d){
 const f=initShelf(w),s=w.live(),toggle=(a,id)=>a.includes(id)?a.filter(x=>x!==id):[...a,id];
 switch(d.action){
 case'work-copy':{
  if(w.shelfToggling)return true;w.shelfToggling=true;
  try{
   const next=!f.open,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches,mobile=matchMedia('(max-width:850px)').matches;
   const toolbar=document.querySelector('.shelf-toggle');if(toolbar)toolbar.setAttribute('aria-expanded',String(next));
   const easing='cubic-bezier(.2,.75,.25,1)',at=q=>document.querySelector(q),mv=(el,k,duration,fill='none')=>el?.animate?.(k,{duration,easing,fill})?.finished.catch(()=>{});
   // beside the shelf every row is wrapped another way, so on a computer the list fades out and back in at its new place instead of travelling (2026-12-23)
   if(!reduce){const panel=at('.shelf-panel'),out=[{opacity:1},{opacity:0}];if(panel)panel.inert=true;await Promise.all([!next&&mv(panel,[{opacity:1,transform:'none'},{opacity:0,transform:mobile?'translateY(24px)':'translateY(-8px)'}],mobile?150:100,'forwards'),!next&&mv(at('.shelf-divider'),out,100,'forwards'),!mobile&&mv(at('.work-target'),out,100,'forwards')])}
   f.open=next;w.glide(()=>redraw(w),{still:!mobile,aim:!next?null:mobile?(now,old,pin)=>{const list=now.get('card');return list?scrollY+Math.max(0,list.top-pin-10):null}:()=>{const by=at('.shelf-panel').getBoundingClientRect().top-w.pinEnd()-10;return Math.abs(by)<8?null:scrollY+by}});
   if(!reduce){if(!mobile)mv(at('.work-target'),[{opacity:0},{opacity:1}],180);if(next){mv(at('.shelf-panel'),[{opacity:0,transform:mobile?'translateY(28px)':'translateY(-9px)'},{opacity:1,transform:'none'}],220);mv(at('.shelf-toggle .tool-chevron'),[{transform:'rotate(0deg)'},{transform:'rotate(180deg)'}],220)}}
   await w.persistDrafts();
  }finally{w.shelfToggling=false}
  return true
 }
 case'shelf-mode':f.mode=d.value==='move'?'move':'copy';break;
 case'shelf-folder':f.folders=toggle(f.folders,d.id);break;
 case'shelf-deck':f.decks=toggle(f.decks,d.id);break;
 case'shelf-select-deck':{const moved=movedHere(w),ids=s.cards.filter(c=>c.deckId===d.id&&!moved.has(c.id)).map(c=>c.id),set=new Set(f.selected),all=ids.every(x=>set.has(x));for(const id of ids)all?set.delete(id):set.add(id);f.selected=[...set];break}
 case'shelf-all':f.selected=[...new Set([...f.selected,...visibleIds()])];break;
 case'shelf-clear':f.selected=[];break;
 case'shelf-add':await addFromShelf(w,f.selected);return true;
 case'shelf-preview':{const c=s.cards.find(x=>x.id===d.id);if(c){const face=(side)=>'<div class="panel"><b>'+(side==='front'?'문제':'정답')+'</b><p class="preview-text">'+esc(c[side])+'</p>'+ (c[side+'Media']||[]).map(ref=>mediaImg(s,ref,'preview-image')).join('')+'</div>';const yes=await w.ask('카드 미리보기','<p class="small muted">'+esc(pathName(s,c.deckId))+'</p>'+face('front')+(c.options?.length?'<p>'+c.options.map((x,i)=>esc((i+1)+'. '+x+(M.answerIndices(c).includes(i)?' ✓':''))).join('<br>')+'</p>':'')+face('back')+'<p class="preview-text">'+esc(c.explanation||'')+'</p>'+(c.note?'<p class="card-note">'+esc(c.note)+'</p>':'')+'<p class="small muted">'+esc(typeof c.source==='string'?c.source:[c.source?.file,c.source?.page].filter(Boolean).join(' · '))+'</p>',{ok:'이 카드 추가',readValues:()=>true});if(yes)await addFromShelf(w,[c.id])}return true}
 case'work-undo':case'work-redo':{const h=w.workshop.history,from=d.action==='work-undo'?h.undo:h.redo,to=d.action==='work-undo'?h.redo:h.undo;if(!from.length)return true;const current=historySnapshot(w.state),prior=from.at(-1);await w.mutate(state=>restoreHistory(state,prior),{render:false,history:false,ready:()=>{from.pop();to.push(current);w.selected.clear()},shown:()=>redraw(w)});return true}
 case'work-top':case'work-bottom':{await w.mutate(state=>reorderGroup(state,[...w.selected].map(x=>x.slice(5)),d.action==='work-top'?0:state.cards.length));return true}
 default:return false
 }
 redraw(w);await w.persistDrafts();return true
}
export function shelfInput(w,x){if(x.id!=='shelfSearch')return false;initShelf(w).query=x.value;refreshSource(w);w.persistDrafts().catch(w.fail);return true}
export function shelfChange(w,x){
 const f=initShelf(w);
 if(x.dataset.copyId!==undefined){const set=new Set(f.selected);x.checked?set.add(x.dataset.copyId):set.delete(x.dataset.copyId);f.selected=[...set];w.sourceAnchor=x.dataset.copyId}
 else if(x.dataset.shelfFilter)f[x.dataset.shelfFilter]=x.type==='checkbox'?x.checked:x.value;
 else return false;
 if(x.dataset.copyId!==undefined)refreshSelection(w);else refreshSource(w);w.persistDrafts().catch(w.fail);return true
}
export function bindShelf(main,getWork){
 let p=null,blockClickUntil=0;
 const cancel=()=>{if(!p)return;const old=p;p=null;clearTimeout(old.long);cancelAnimationFrame(old.frame);old.ghost?.remove();document.querySelectorAll('.insert-before,.insert-after,.transfer-over').forEach(n=>n.classList.remove('insert-before','insert-after','transfer-over'));try{if(main.hasPointerCapture(old.pointer))main.releasePointerCapture(old.pointer)}catch{}};
 function targetSelect(w,id,e){const all=w.state.cards.map(c=>c.id),i=all.indexOf(id),j=all.indexOf(w.targetAnchor),set=new Set(w.selected);if(e.shiftKey&&j>=0){for(const k of all.slice(Math.min(i,j),Math.max(i,j)+1))set.add('card:'+k)}else{set.has('card:'+id)?set.delete('card:'+id):set.add('card:'+id)}w.targetAnchor=id;w.selected=set;w.selectMode=true;redraw(w)}
 main.addEventListener('click',e=>{const w=getWork();if(!w)return;if(performance.now()<blockClickUntil&&!e.target.closest('button,input,select,textarea,a')){e.preventDefault();e.stopImmediatePropagation();return}if(e.target.closest('button,input,select,textarea,a,[contenteditable]'))return;const source=e.target.closest('[data-source-row]'),target=e.target.closest('[data-item-kind=card]');if(source)selectSource(w,source.dataset.sourceRow,{range:e.shiftKey,toggle:true});else if(target&&w.selectMode)targetSelect(w,target.dataset.itemId,e)},true);
 // Press a card's checkbox and slide up or down: every card passed over takes the same checked state.
 let paint=null;
 const LISTS={
  target:{rows:'.work-target [data-item-kind=card]',box:'input[data-select="card"]',zone:'.work-target',id:r=>r.dataset.itemId,
   has:(w,id)=>w.selected.has('card:'+id),set:(w,id,on)=>{on?w.selected.add('card:'+id):w.selected.delete('card:'+id)},
   show:(w,row,on)=>{row.querySelector('input[data-select="card"]').checked=on;row.classList.toggle('picked',on);const n=main.querySelector('.selectionbar strong');if(n)n.textContent=w.selected.size+'개 선택'}},
  source:{rows:'.shelf-tree [data-source-row]',box:'input[data-copy-id]',zone:'.shelf-tree',id:r=>r.dataset.sourceRow,
   has:(w,id)=>initShelf(w).selected.includes(id),set:(w,id,on)=>{const f=initShelf(w),set=new Set(f.selected);on?set.add(id):set.delete(id);f.selected=[...set]},
   show:w=>refreshSelection(w)}
 };
 const paintRow=(row,on)=>{if(!paint)return;const L=LISTS[paint.kind],id=L.id(row);if(on===L.has(paint.w,id))return;L.set(paint.w,id,on);L.show(paint.w,row,on);row.animate?.([{transform:'scale(.985)'},{transform:'scale(1)'}],{duration:140,easing:'ease-out'});paint.changed=true};
 const paintAt=(x,y)=>{if(!paint)return;const L=LISTS[paint.kind],zone=main.querySelector(L.zone)?.getBoundingClientRect();y=Math.max(Math.max(2,zone?.top??0)+2,Math.min(y,Math.min(innerHeight,zone?.bottom??innerHeight)-3));const row=document.elementFromPoint(x,y)?.closest?.(L.rows);if(!row)return;if(row!==paint.start||paint.changed){if(!paint.changed)paintRow(paint.start,paint.on);
  const rows=[...main.querySelectorAll(L.rows)],a=rows.indexOf(paint.last||paint.start),b=rows.indexOf(row);if(a>=0&&b>=0)for(const r of rows.slice(Math.min(a,b),Math.max(a,b)+1))paintRow(r,paint.on);paint.last=row}};
 const scrollerOf=el=>{for(let n=el;n&&n!==document.body;n=n.parentElement){if(n.scrollHeight>n.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(n).overflowY))return n}return null};
 const edgeScroll=()=>{if(!paint)return;const scroller=paint.scroller,rect=scroller?scroller.getBoundingClientRect():{top:0,bottom:innerHeight},y=paint.y,edge=48;let dy=0;if(y<rect.top+edge)dy=-Math.ceil((rect.top+edge-y)/4);else if(y>rect.bottom-edge)dy=Math.ceil((y-(rect.bottom-edge))/4);if(dy&&paint.moved){scroller?scroller.scrollTop+=dy:window.scrollBy(0,dy);paintAt(paint.x,paint.y)}paint.frame=requestAnimationFrame(edgeScroll)};
 // Press a checkbox (or long-press it on a phone) and slide: every card passed over takes the same checked state.
 main.addEventListener('pointerdown',e=>{const w=getWork();if(!w||e.button!==0)return;let kind=e.target.closest?.('.work-target input[data-select="card"]')&&w.selectMode?'target':e.target.closest?.('.shelf-tree input[data-copy-id]')?'source':null,box=e.target,fromRow=false;
  // With a mouse, pressing on the row itself (not only its checkbox) and sliding works too.
  if(!kind&&e.pointerType!=='touch'&&!e.target.closest?.('button,a,input,select,textarea,[data-drag-kind],[data-transfer-kind]')){const r1=w.selectMode&&e.target.closest?.('.work-target [data-item-kind=card]'),r2=e.target.closest?.('.shelf-tree [data-source-row]');if(r1){kind='target';box=r1.querySelector(LISTS.target.box)}else if(r2){kind='source';box=r2.querySelector(LISTS.source.box)}fromRow=!!kind}
  if(!kind||!box)return;if(fromRow)e.preventDefault();const row=box.closest(LISTS[kind].rows);if(!row)return;paint={w,kind,start:row,last:row,on:!box.checked,changed:false,moved:false,pointer:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,scroller:scrollerOf(row)};paint.frame=requestAnimationFrame(edgeScroll)},true);
 window.addEventListener('pointermove',e=>{if(!paint||e.pointerId!==paint.pointer)return;paint.x=e.clientX;paint.y=e.clientY;if(Math.abs(e.clientY-paint.sy)>4)paint.moved=true;if(paint.moved)paintAt(e.clientX,e.clientY)},{passive:true});
 const endPaint=e=>{if(!paint||e.pointerId!==paint.pointer)return;const done=paint;paint=null;cancelAnimationFrame(done.frame);
  if(done.changed){blockClickUntil=performance.now()+350;if(done.kind==='target'){done.w.targetAnchor=done.last?.dataset.itemId;redraw(done.w)}else{done.w.sourceAnchor=LISTS.source.id(done.last);done.w.persistDrafts().catch(done.w.fail)}}};
 window.addEventListener('pointerup',endPaint);window.addEventListener('pointercancel',endPaint);
 main.addEventListener('click',e=>{if(performance.now()<blockClickUntil&&e.target.closest?.('input[data-select="card"],input[data-copy-id]')){e.preventDefault();e.stopImmediatePropagation()}},true);
 main.addEventListener('dblclick',e=>{const w=getWork(),r=e.target.closest('[data-source-row]');if(w&&r&&!e.target.closest('button,input'))shelfAction(w,{action:'shelf-preview',id:r.dataset.sourceRow}).catch(w.fail)});
 function setSplit(el,axis,v){const split=el.closest('.work-split');v=Math.round(Math.max(axis==='width'?25:30,Math.min(axis==='width'?65:75,v)));if(axis==='width'){split.style.setProperty('--shelf-ratio',v+'%');el.setAttribute('aria-valuenow',v);settingsWrite(SHELF_RATIO,v)}else{el.closest('.shelf-panel').style.setProperty('--shelf-height',v+'dvh');split.style.setProperty('--shelf-height',v+'dvh');settingsWrite('dc2-shelf-height',v)}}
 main.addEventListener('dblclick',e=>{const el=e.target.closest('[data-split]');if(el)setSplit(el,el.dataset.split,el.dataset.split==='width'?50:52)});
 main.addEventListener('pointerdown',e=>{
  // a press of the same pointer while an old drag is still recorded means that one never got its release (e.g. lost behind a dialog): drop it, don't swallow this press
  if(p&&p.pointer===e.pointerId&&p.kind!=='split')cancel();
  const w=getWork();if(!w||p||e.button!==0)return;
  const splitter=e.target.closest('[data-split]'),h=e.target.closest('[data-transfer-kind]'),row=e.target.closest('[data-item-kind=card]'),targetHandle=row&&e.target.closest('[data-drag-kind=card]');
  if(splitter||h||targetHandle){e.preventDefault();e.stopImmediatePropagation();if(!splitter)try{getSelection()?.removeAllRanges()}catch{};p={w,pointer:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,el:splitter,kind:splitter?'split':h?h.dataset.transferKind:'target',id:h?h.dataset.transferId:row?.dataset.itemId,index:null,started:false};try{main.setPointerCapture(e.pointerId)}catch{cancel()};return}
  if(e.pointerType==='touch'&&!e.target.closest('button,input,select,textarea')){const source=e.target.closest('[data-source-row]');if(source||row&&w.selectMode){const cur={w,pointer:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,kind:'hold',started:false};p=cur;cur.long=setTimeout(()=>{if(p!==cur)return;cancel();blockClickUntil=performance.now()+400;if(source)selectSource(w,source.dataset.sourceRow,{toggle:true});else targetSelect(w,row.dataset.itemId,{ctrlKey:true})},480)}}
 },true);

 function update(){
  if(!p?.started||!p.ghost)return;
  const a=p;a.ghost.style.transform='translate3d('+(a.x+12)+'px,'+(a.y+12)+'px,0)';
  let index=null,marker=null,markerClass='',over=null;
  const zone=main.querySelector('.work-target'),list=zone?.querySelector('[data-group=card]');
  const hit=document.elementFromPoint(a.x,a.y),shelf=main.querySelector('.shelf-panel'),mobile=matchMedia('(max-width:850px)').matches;
  if(zone&&list&&hit&&!hit.closest('.shelf-panel,dialog,#sidebar,#sidebarShade')){
   const rect=zone.getBoundingClientRect(),mainRect=main.getBoundingClientRect(),headerBottom=document.querySelector('header')?.getBoundingClientRect().bottom||0;
   const sheetTop=mobile&&shelf?shelf.getBoundingClientRect().top:innerHeight;
   // The whole destination column is a drop zone, including padding and unused space.
   // A small tolerance accommodates releases at the outer edge without accepting the source pane.
   const left=mobile?Math.max(0,mainRect.left):Math.max(mainRect.left,rect.left-8);
   const right=mobile?Math.min(innerWidth,mainRect.right):Math.min(innerWidth,mainRect.right,rect.right+28);
   const top=mobile&&shelf?Math.max(0,headerBottom):Math.max(0,headerBottom,rect.top-10);
   const bottom=mobile&&shelf?Math.min(innerHeight,sheetTop):Math.min(innerHeight,Math.max(rect.bottom+24,shelf&&!mobile?shelf.getBoundingClientRect().bottom:rect.bottom));
   if(a.x>=left&&a.x<=right&&a.y>=top&&a.y<=bottom){
    const rows=[...list.querySelectorAll('[data-item-kind=card]')];
    const hint=zone.querySelector('.transfer-drop-hint'),hintRect=hint?.getBoundingClientRect();
    const onHint=hintRect&&hintRect.width>0&&a.x>=hintRect.left&&a.x<=hintRect.right&&a.y>=hintRect.top&&a.y<=hintRect.bottom;
    const idx=mobile&&shelf&&(onHint||a.y<list.getBoundingClientRect().top)?-1:rows.findIndex(r=>{const b=r.getBoundingClientRect();return a.y<b.top+b.height/2});
    index=idx<0?rows.length:idx;over=zone;marker=idx<0?rows.at(-1):rows[idx];markerClass=idx<0?'insert-after':'insert-before';
   }
  }
  if(a.zone!==over){a.zone?.classList.remove('transfer-over');over?.classList.add('transfer-over');a.zone=over}
  if(a.marker!==marker||a.markerClass!==markerClass){a.marker?.classList.remove('insert-before','insert-after');if(marker)marker.classList.add(markerClass);a.marker=marker;a.markerClass=markerClass}
  a.index=index;
 }
 function start(a){a.started=true;const f=initShelf(a.w);if(a.kind==='source'){a.ids=f.selected.includes(a.id)?[...f.selected]:[a.id]}else if(a.kind==='deck'){const set=new Set(f.selected),moved=movedHere(a.w),all=a.w.live().cards.filter(c=>c.deckId===a.id&&!moved.has(c.id)).map(c=>c.id);a.ids=all.length&&all.every(id=>set.has(id))?[...new Set([...all,...f.selected])]:all}else{a.ids=a.w.selected.has('card:'+a.id)?[...a.w.selected].map(x=>x.slice(5)):[a.id]}
  if(!a.ids.length){cancel();return}a.ghost=document.createElement('div');a.ghost.className='transfer-ghost';a.ghost.textContent=a.ids.length+'장 '+(a.kind==='target'?'순서 바꾸기':f.mode==='move'?'이동':'복사');document.body.append(a.ghost);update();
  const tick=()=>{if(p!==a)return;const hit=document.elementFromPoint(a.x,a.y),scroller=hit?.closest('.shelf-tree,.work-target');if(scroller&&scroller.scrollHeight>scroller.clientHeight+1&&['auto','scroll'].includes(getComputedStyle(scroller).overflowY)){const r=scroller.getBoundingClientRect(),speed=a.y<r.top+40?-12:a.y>r.bottom-40?12:0;if(speed)scroller.scrollTop+=speed}else if(a.y>innerHeight-45)window.scrollBy(0,12);else if(a.y<80)window.scrollBy(0,-12);update();a.frame=requestAnimationFrame(tick)};a.frame=requestAnimationFrame(tick)
 }
 main.addEventListener('pointermove',e=>{if(!p||p.pointer!==e.pointerId)return;const a=p;a.x=e.clientX;a.y=e.clientY;const dist=Math.hypot(a.x-a.sx,a.y-a.sy);if(a.kind==='hold'){if(dist>9)cancel();return}e.preventDefault();e.stopImmediatePropagation();if(a.kind==='split'){const r=a.el.closest('.work-split').getBoundingClientRect();setSplit(a.el,a.el.dataset.split,a.el.dataset.split==='width'?(a.x-r.left)/r.width*100:(innerHeight-a.y)/innerHeight*100);return}if(!a.started&&dist>6)start(a);update()},true);
 main.addEventListener('pointerup',e=>{if(!p||p.pointer!==e.pointerId)return;const a=p;if(a.kind!=='hold'){e.preventDefault();e.stopImmediatePropagation()}if(a.started){a.x=e.clientX;a.y=e.clientY;update();blockClickUntil=performance.now()+120}const index=a.index;cancel();if(a.started&&index!==null){if(a.kind==='target')a.w.mutate(s=>reorderGroup(s,a.ids,index)).catch(a.w.fail);else addFromShelf(a.w,a.ids,index).catch(a.w.fail)}},true);
 main.addEventListener('dragstart',e=>{if(e.target.closest?.('.shelf-panel,.work-target'))e.preventDefault()});
 main.addEventListener('pointercancel',cancel);main.addEventListener('lostpointercapture',cancel);window.addEventListener('blur',cancel);
 window.addEventListener('keydown',e=>{const w=getWork();if(!w||document.querySelector('dialog[open]')||e.target?.closest?.('input,textarea,select,[contenteditable]'))return;const source=e.target?.closest?.('[data-source-row]');if(source&&['Enter',' '].includes(e.key)&&!e.target.closest('button,input')){e.preventDefault();if(e.key==='Enter')shelfAction(w,{action:'shelf-preview',id:source.dataset.sourceRow}).catch(w.fail);else selectSource(w,source.dataset.sourceRow,{toggle:true});return}const split=e.target?.closest?.('[data-split]');if(split&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key)){e.preventDefault();const axis=split.dataset.split,old=settingsRead(axis==='width'?SHELF_RATIO:'dc2-shelf-height',axis==='width'?50:52);setSplit(split,axis,e.key==='Home'?(axis==='width'?50:52):old+(['ArrowRight','ArrowUp'].includes(e.key)?5:-5));return}if(e.key==='Escape'){if(p)cancel();else{initShelf(w).selected=[];w.selected.clear();redraw(w);w.persistDrafts().catch(w.fail)}return}if(!(e.metaKey||e.ctrlKey))return;if(e.key.toLowerCase()==='a'){if(!e.target?.closest?.('.shelf-panel')&&!w.selectMode)return;e.preventDefault();if(e.target?.closest?.('.shelf-panel'))shelfAction(w,{action:'shelf-all'}).catch(w.fail);else if(w.selectMode){w.selected=new Set(w.state.cards.map(c=>'card:'+c.id));redraw(w)}}else if(e.key.toLowerCase()==='z'){e.preventDefault();shelfAction(w,{action:e.shiftKey?'work-redo':'work-undo'}).catch(w.fail)}});
 return cancel
}
