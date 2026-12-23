// 덱 고르기 창 (2026-12-23, 사용자 '덱 담기했을 때 폴더 접을 수 있게 … 설정에서 불러오는 동안 학습할 덱 선택할 때도 같은 ui로'):
// every folder with its decks, in the library's order. 타이머의 덱 담기 ticks several (a folder's box ticks the decks inside it),
// 설정의 불러오는 동안 학습할 덱 chooses one. A folder folds away with the ⌄ before its name; which ones are folded is remembered on this device.
import * as M from './model.mjs';
import {esc,icon,counts} from './library-ui.mjs';
const FOLD='dc-pick-folded';
const folded=()=>{try{const v=JSON.parse(localStorage.getItem(FOLD)||'[]');return new Set(Array.isArray(v)?v.filter(x=>typeof x==='string'):[])}catch{return new Set()}};
const keep=set=>{try{localStorage.setItem(FOLD,JSON.stringify([...set].slice(-400)))}catch{}};
// multi: boxes (had = decks already chosen: ticked and locked, with hadNote) · else one choice (value = the chosen deck, none = the words for 'no deck')
// only(deck): which decks can be chosen. → '' when there is no deck to choose.
export function pickBody(ctx,{multi=true,had=new Set(),hadNote='이미 담았어요',value='',only=null,none=''}={}){const s=ctx.state,shut=folded(),out=[],ok=d=>!only||only(d);let total=0,folders=0;
 if(!multi&&value){let f=s.decks.find(d=>d.id===value)?.folderId??null;while(f){shut.delete(f);f=s.folders.find(x=>x.id===f)?.parentId??null}} // the chosen deck is in sight
 const deckRow=(d,depth)=>{const n=counts(s,d.id),h=multi&&had.has(d.id);total++;
  return '<label class="linked-deck-option tp-deck'+(h?' tp-had':'')+'" style="--d:'+depth+'" data-name="'+esc(d.name.toLowerCase())+'"><input type="'+(multi?'checkbox':'radio" name="deckPick')+'" data-pick-deck="'+esc(d.id)+'"'+(h?' checked disabled':!multi&&d.id===value?' checked':'')+'><span><strong>'+esc(d.name)+'</strong><span class="small muted">'+(n.total?'<span class="tp-wide">카드 '+n.total+'장 · </span>안 본 카드 '+n.fresh+'장':'카드 없음')+(h?' · '+esc(hadNote):'')+'</span></span></label>'};
 const walk=(parent,shared,depth)=>{for(const f of s.folders.filter(x=>(x.parentId??null)===parent&&!!x.shared===shared)){const inside=M.folderDecks(s,f.id).filter(ok);if(!inside.length)continue;const open=!shut.has(f.id),name=icon('folder')+'<strong class="ellipsis">'+esc(f.name)+'</strong><small>덱 '+inside.length+'개</small>',fold='data-fold="'+esc(f.id)+'" aria-expanded="'+open+'" title="폴더 접기 · 펴기"';folders++;
   out.push('<div class="tp-folder" style="--d:'+depth+'">'+(multi?'<button type="button" class="tp-fold" '+fold+' aria-label="'+esc(f.name)+' 폴더 접기 · 펴기">'+icon('chevron')+'</button><label><input type="checkbox" data-pick-folder="'+esc(f.id)+'"'+(inside.every(d=>had.has(d.id))?' checked disabled':'')+' aria-label="'+esc(f.name)+' 폴더의 덱 모두">'+name+'</label>':'<button type="button" class="tp-fold tp-fold-row" '+fold+'>'+icon('chevron')+name+'</button>')+'</div><div class="tp-group" data-folder="'+esc(f.id)+'"'+(open?'':' data-folded')+'>');walk(f.id,shared,depth+1);out.push('</div>')}
  for(const d of s.decks.filter(x=>(x.folderId??null)===parent&&!!x.shared===shared&&ok(x)))out.push(deckRow(d,depth))};
 walk(null,false,0);if(s.decks.some(d=>d.shared&&ok(d))){out.push('<p class="share-section-label">공유 드라이브</p>');walk(null,true,0)}
 if(!total)return '';
 return '<div class="deck-pick-box">'+(total>8||folders?'<div class="tp-top">'+(total>8?'<input type="search" id="deckPickFind" placeholder="덱 이름으로 찾기" aria-label="덱 이름으로 찾기" autocomplete="off">':'<span></span>')+(folders?'<button type="button" class="tp-all" data-fold-all></button>':'')+'</div>':'')
  +'<div class="linked-decks timer-pick deck-pick">'+(!multi&&none?'<label class="linked-deck-option tp-deck tp-none"><input type="radio" name="deckPick" data-pick-deck=""'+(value?'':' checked')+'><span><strong>'+esc(none)+'</strong></span></label>':'')+out.join('')+'</div>'+(multi?'<p class="small muted tp-count" aria-live="polite"></p>':'')+'</div>'}
// ok: the window's 확인 button — in multi it waits until a deck is ticked. The listeners go on .deck-pick-box, which is made anew with each window: #modalBody itself is
// reused by every window, and listeners left on it kept switching 확인 off in the windows opened afterwards (2026-12-23 review; 387's 덱 담기 did that).
export function bindPick(root,ok=null){const body=root.querySelector('.deck-pick-box'),list=body?.querySelector('.deck-pick');if(!list)return;if(ok)ok.disabled=false;const multi=!!list.querySelector('input[type=checkbox]'),count=body.querySelector('.tp-count'),all=body.querySelector('[data-fold-all]'),find=body.querySelector('#deckPickFind');
 const boxes=()=>[...list.querySelectorAll('[data-pick-deck]:not(:disabled)')],groups=()=>[...list.querySelectorAll('.tp-group')],group=id=>list.querySelector('.tp-group[data-folder="'+CSS.escape(id)+'"]');
 const inside=id=>[...(group(id)?.querySelectorAll('[data-pick-deck]:not(:disabled)')||[])].filter(x=>!x.closest('[hidden]'));
 const paintFold=()=>{for(const b of list.querySelectorAll('[data-fold]'))b.setAttribute('aria-expanded',String(!group(b.dataset.fold)?.hasAttribute('data-folded')));
  if(all){const any=groups().some(g=>!g.hasAttribute('data-folded'));all.textContent=any?'모두 접기':'모두 펴기';all.dataset.foldAll=any?'shut':'open'}};
 const save=()=>{const set=folded();for(const g of groups()){if(g.hasAttribute('data-folded'))set.add(g.dataset.folder);else set.delete(g.dataset.folder)}keep(set)};
 const sync=()=>{if(!multi)return;const n=boxes().filter(x=>x.checked).length;if(count)count.textContent=n?'덱 '+n+'개를 담아요':'담을 덱을 고르세요';if(ok)ok.disabled=!n;
  for(const f of list.querySelectorAll('[data-pick-folder]:not(:disabled)')){const ins=inside(f.dataset.pickFolder);f.checked=ins.length>0&&ins.every(x=>x.checked);f.indeterminate=!f.checked&&ins.some(x=>x.checked)}};
 body.addEventListener('click',e=>{const b=e.target.closest?.('[data-fold]');if(b){group(b.dataset.fold)?.toggleAttribute('data-folded');save();paintFold();return}
  if(e.target.closest?.('[data-fold-all]')){const shut=all.dataset.foldAll==='shut';for(const g of groups())g.toggleAttribute('data-folded',shut);save();paintFold()}});
 body.addEventListener('change',e=>{const f=e.target.closest?.('[data-pick-folder]');if(f)for(const x of inside(f.dataset.pickFolder))x.checked=f.checked;sync()});
 // while a name is being looked for every folder that has a match is open, folded or not
 find?.addEventListener('input',()=>{queueMicrotask(sync);const q=find.value.trim().toLowerCase();list.classList.toggle('finding',!!q);for(const r of list.querySelectorAll('.tp-deck:not(.tp-none)'))r.hidden=!!q&&!r.dataset.name.includes(q);
  for(const g of groups().reverse()){const any=[...g.querySelectorAll('.tp-deck')].some(r=>!r.hidden);g.hidden=!any;const head=g.previousElementSibling;if(head?.classList.contains('tp-folder'))head.hidden=!any}});
 paintFold();sync()}
export const pickValues=body=>[...body.querySelectorAll('[data-pick-deck]:checked:not(:disabled)')].map(x=>x.dataset.pickDeck);
export const pickOne=body=>body.querySelector('[data-pick-deck]:checked')?.dataset.pickDeck||'';
