// Press a selection checkbox and slide up or down: every checkbox of the same list that the
// pointer passes takes the same checked state. Works for every selection list in the app
// (library, favorites, search, trash, drafts, PDF review, duplicate review, linked decks).
// The deck card list and the card shelf have their own version in shelf.mjs.
const KINDS=[
 ['data-select',b=>'input[data-select="'+CSS.escape(b.dataset.select)+'"][data-id="'+CSS.escape(b.dataset.id)+'"]',b=>'input[data-select="'+CSS.escape(b.dataset.select)+'"]'],
 ['data-trash-check',b=>'input[data-trash-check="'+CSS.escape(b.dataset.trashCheck)+'"]',()=>'input[data-trash-check]'],
 ['data-draft-check',b=>'input[data-draft-check="'+CSS.escape(b.dataset.draftCheck)+'"]',()=>'input[data-draft-check]'],
 ['data-pdf-check',b=>'input[data-pdf-check="'+CSS.escape(b.dataset.pdfCheck)+'"]',()=>'input[data-pdf-check]'],
 ['data-dup-id',b=>'input[data-dup-id="'+CSS.escape(b.dataset.dupId)+'"]',()=>'input[data-dup-id]'],
 ['data-linked-deck',b=>'input[data-linked-deck="'+CSS.escape(b.dataset.linkedDeck)+'"]',()=>'input[data-linked-deck]']
];
const OWN_LISTS='.work-target,.shelf-tree';
export const DRAG_SELECTOR=KINDS.map(([a])=>'input['+a+']').join(',');

function kindOf(el){if(!(el instanceof HTMLInputElement)||el.type!=='checkbox'||el.disabled||el.closest(OWN_LISTS))return null;return KINDS.find(([a])=>el.hasAttribute(a))||null}
function scrollerOf(el){for(let n=el?.parentElement;n&&n!==document.body;n=n.parentElement){if(n.scrollHeight>n.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(n).overflowY))return n}return null}

export function bindDragSelect(root=document){
 let p=null,blockUntil=0;
 const boxes=()=>[...root.querySelectorAll(p.list)].filter(b=>!b.disabled);
 // The checkbox whose row lies under the point: the nearest ancestor that holds exactly one box of this list.
 const boxAt=(x,y)=>{
  const r=p.scroller?p.scroller.getBoundingClientRect():{top:0,bottom:innerHeight};y=Math.max(Math.max(0,r.top)+2,Math.min(y,Math.min(innerHeight,r.bottom)-3));
  let n=document.elementFromPoint(x,y);
  for(;n&&n!==document.body;n=n.parentElement){if(n.matches?.(p.list))return n;const inside=n.querySelectorAll?.(p.list);if(inside?.length===1)return inside[0];if(inside?.length>1)return null}
  return null};
 const mark=b=>{if(b.checked===p.on)return;b.checked=p.on;p.changed.add(p.key(b));b.closest('label,article,li,div')?.animate?.([{transform:'scale(.985)'},{transform:'scale(1)'}],{duration:140,easing:'ease-out'})};
 const paintTo=(x,y)=>{const hit=boxAt(x,y);if(!hit)return;const all=boxes(),a=all.indexOf(p.last),b=all.indexOf(hit);if(a<0||b<0)return;if(!p.changed.size)mark(p.start);for(const box of all.slice(Math.min(a,b),Math.max(a,b)+1))mark(box);p.last=hit};
 const tick=()=>{if(!p)return;if(p.moved){const s=p.scroller,r=s?s.getBoundingClientRect():{top:0,bottom:innerHeight},edge=44;let dy=0;if(p.y<r.top+edge)dy=-Math.ceil((r.top+edge-p.y)/4);else if(p.y>r.bottom-edge)dy=Math.ceil((p.y-(r.bottom-edge))/4);if(dy){s?s.scrollTop+=dy:window.scrollBy(0,dy);paintTo(p.x,p.y)}}p.frame=requestAnimationFrame(tick)};
 root.addEventListener('pointerdown',e=>{if(p||e.button!==0)return;const k=kindOf(e.target);if(!k)return;const box=e.target;p={key:k[1],list:k[2](box),start:box,last:box,on:!box.checked,changed:new Set(),order:[],moved:false,pointer:e.pointerId,x:e.clientX,y:e.clientY,sy:e.clientY,scroller:scrollerOf(box)};p.frame=requestAnimationFrame(tick)},true);
 addEventListener('pointermove',e=>{if(!p||e.pointerId!==p.pointer)return;p.x=e.clientX;p.y=e.clientY;if(!p.moved&&Math.abs(e.clientY-p.sy)>5)p.moved=true;if(p.moved)paintTo(p.x,p.y)},{passive:true});
 const end=e=>{if(!p||e.pointerId!==p.pointer)return;const done=p;p=null;cancelAnimationFrame(done.frame);if(!done.changed.size)return;blockUntil=performance.now()+350;
  // Tell the app about each change in order. A handler may redraw the page, so each box is found again by its key.
  for(const sel of done.changed){const b=root.querySelector(sel);if(!b)continue;b.checked=done.on;b.dispatchEvent(new Event('change',{bubbles:true}))}};
 addEventListener('pointerup',end);addEventListener('pointercancel',end);
 root.addEventListener('click',e=>{if(performance.now()<blockUntil&&kindOf(e.target)){e.preventDefault();e.stopImmediatePropagation()}},true);
}
