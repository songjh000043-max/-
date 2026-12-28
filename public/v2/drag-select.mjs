// 선택 모드: press a tick box (with a mouse the row too) and slide up or down — every row between the first one and the pointer takes the
// same state; going back gives the rows passed too far their own state again. Near the top or bottom of the list the page scrolls by itself
// (2026-12-27 '선택을 드래그하여 쭉 고를 때 자동 스크롤'). `slide` is the one engine: the lists below, the deck editor's cards and the card shelf (shelf.mjs) all use it.
const KINDS=[
 ['data-select',b=>'input[data-select="'+CSS.escape(b.dataset.select)+'"][data-id="'+CSS.escape(b.dataset.id)+'"]'],
 ['data-trash-check',b=>'input[data-trash-check="'+CSS.escape(b.dataset.trashCheck)+'"]'],
 ['data-td-check',b=>'input[data-td-check="'+CSS.escape(b.dataset.tdCheck)+'"][data-entry="'+CSS.escape(b.dataset.entry)+'"][data-id="'+CSS.escape(b.dataset.id||'')+'"]'], // inside an opened 휴지통 entry
 ['data-pick-deck',b=>'input[data-pick-deck="'+CSS.escape(b.dataset.pickDeck)+'"]'],
 ['data-draft-check',b=>'input[data-draft-check="'+CSS.escape(b.dataset.draftCheck)+'"]'],
 ['data-pdf-check',b=>'input[data-pdf-check="'+CSS.escape(b.dataset.pdfCheck)+'"]'],
 ['data-dup-id',b=>'input[data-dup-id="'+CSS.escape(b.dataset.dupId)+'"]'],
 ['data-linked-deck',b=>'input[data-linked-deck="'+CSS.escape(b.dataset.linkedDeck)+'"]']
];
const OWN_LISTS='.work-target,.shelf-tree',LIVE=5; // the first LIVE kinds tell the app at once (it only repaints ticks and the bar); the others redraw their window, so they are told when the pointer is let go
const ROWS='.decktile,.foldertile,.resultrow,.cardrow,label,li,article';
// a press on these is their own, not the row's
const OWN='input,select,textarea,.tile-more,.row-actions,.trash-actions,.deck-inline-input,.resultrow>[data-action="star"],[data-recent]';

// 덱 고르기: a folded folder is a row among the decks (its box ticks what is inside); one that lies open is not, its decks are
const PICK=KINDS.findIndex(([a])=>a==='data-pick-deck'),groupOf=b=>b.closest('.tp-folder')?.nextElementSibling,shutFolder=b=>b.hasAttribute('data-pick-folder')&&!!groupOf(b)?.hasAttribute('data-folded')&&!b.closest('.finding');
// a folder passed too far gets back exactly the decks that were ticked in it
function folderSetter(){const had=new Map();return(b,on)=>{const inside=[...groupOf(b).querySelectorAll('[data-pick-deck]:not(:disabled)')];if(!had.has(b))had.set(b,{was:b.checked,ticks:inside.map(x=>x.checked)});const h=had.get(b);
 if(on===h.was){inside.forEach((x,i)=>{x.checked=h.ticks[i]});groupOf(b).dispatchEvent(new Event('change',{bubbles:true}))}else{b.checked=on;b.dispatchEvent(new Event('change',{bubbles:true}))}}}
function kindOf(el){if(!(el instanceof HTMLInputElement)||el.type!=='checkbox'||el.disabled||el.closest(OWN_LISTS))return -1;if(el.hasAttribute('data-pick-folder'))return shutFolder(el)?PICK:-1;return KINDS.findIndex(([a])=>el.hasAttribute(a))}
export function scrollerOf(el){for(let n=el?.parentElement;n&&n!==document.body;n=n.parentElement){if(n.scrollHeight>n.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(n).overflowY))return n}return null}

// the part of the list that can be seen: under the title bar and whatever is stuck below it
function zoneOf(scroller,inDialog){
 const r=scroller?.getBoundingClientRect(),z={top:Math.max(0,r?.top??0),bottom:Math.min(innerHeight,r?.bottom??innerHeight)};if(inDialog)return z;
 const covers=[...document.querySelectorAll('header,#main .sticky-tools,#main .selectionbar,#main .workshop-head,#main .unified-tools')].map(e=>e.getBoundingClientRect()).filter(c=>c.height).sort((a,b)=>a.top-b.top);
 for(const c of covers)if(c.top<=z.top+10&&c.bottom>z.top)z.top=c.bottom;return z}

// rows: the list's rows in order · at: the pressed one · on: what the slide gives · was(i): the state a row has now · set(i,on) · flush(): once per frame in which rows changed
// head: the slide was begun on this line just above rows[at] (a folder in 덱 고르기), which is no row itself: nothing happens while the pointer is on it, and going up from it leaves rows[at] out
export function slide({rows,at,on,e,was,set,flush,head=null}){
 const scroller=scrollerOf(rows[at]),inDialog=!!rows[at].closest('dialog'),old=new Map(),sy=e.clientY;
 let x=e.clientX,y=sy,moved=false,lo=0,hi=-1,raf=0,last=performance.now(),rest=0;
 const top=i=>rows[i].getBoundingClientRect().top;
 const under=z=>{const Y=Math.max(z.top+1,Math.min(y,z.bottom-1));let a=0,b=rows.length-1,k=0;while(a<=b){const m=(a+b)>>1;if(top(m)<=Y){k=m;a=m+1}else b=m-1}
  while(k>0&&rows[k].getBoundingClientRect().left>x&&Math.abs(top(k-1)-top(k))<3)k--; // tiles stand side by side
  return k};
 const range=k=>{let from=at;if(head){const r=head.getBoundingClientRect();if(hi<lo&&y>=r.top&&y<=r.bottom)return;if(y<r.top){if(!at)return;from=at-1}}else if(hi<lo&&k===at)return; /* still on the pressed row: that is a plain click */const a=Math.min(from,k),b=Math.max(from,k);if(a===lo&&b===hi)return;const put=(i,v)=>{if(!old.has(i))old.set(i,was(i));if(was(i)!==v)set(i,v)};
  for(let i=lo;i<=hi;i++)if(i<a||i>b)put(i,old.get(i));for(let i=a;i<=b;i++)if(hi<lo||i<lo||i>hi)put(i,on);lo=a;hi=b;flush?.()};
 const tick=t=>{raf=requestAnimationFrame(tick);const dt=Math.min(50,Math.max(0,t-last));last=t;if(!moved||!rows[at].isConnected)return;const z=zoneOf(scroller,inDialog),edge=Math.min(80,(z.bottom-z.top)*.2);
  let d=y<z.top+edge?y-(z.top+edge):y>z.bottom-edge?y-(z.bottom-edge):0;if(d<0&&y>=sy-4||d>0&&y<=sy+4)d=0; // a slide that begins at the edge scrolls only once it goes that way
  if(d){const deep=Math.min(1.25,Math.abs(d)/edge);rest+=Math.sign(d)*(60+1500*deep*deep)*dt/1000;const step=Math.trunc(rest);if(step){rest-=step;scroller?scroller.scrollBy({top:step,behavior:'instant'}):scrollBy({top:step,behavior:'instant'})}}else rest=0;
  range(under(z))};
 raf=requestAnimationFrame(tick);
 return{pointer:e.pointerId,move(ev){x=ev.clientX;y=ev.clientY;if(Math.abs(y-sy)>5||Math.abs(x-e.clientX)>8)moved=true},
  end(){cancelAnimationFrame(raf);if(moved&&rows[at].isConnected)range(under(zoneOf(scroller,inDialog)));return hi>=lo?{changed:[...old.keys()].filter(i=>old.get(i)!==was(i)),last:lo===at?hi:lo}:null}}
}

export function bindDragSelect(root=document){
 let s=null,p=null,eatUntil=0;
 root.addEventListener('pointerdown',e=>{eatUntil=0;if(s||e.button!==0)return;let box=e.target,k=kindOf(box),row=false,head=null,on=null;
  const line=e.target.closest?.('.tp-folder'),tick=line&&!e.target.closest('.tp-fold')&&(e.pointerType==='mouse'||e.target.matches('input'))?line.querySelector('[data-pick-folder]:not(:disabled)'):null; // 덱 고르기: a folder's line begins the slide at the first deck below it
  if(tick&&shutFolder(tick)){box=tick;k=kindOf(tick);row=e.target!==tick}
  else if(tick){box=[...root.querySelectorAll('input[data-pick-deck]:not(:disabled)')].find(b=>b.getClientRects().length&&line.compareDocumentPosition(b)&4)||null;k=box?kindOf(box):-1;if(k>=0){head=line;on=!tick.checked;row=e.target!==tick}}
  if(k<0&&!tick&&e.pointerType==='mouse'){const t=e.target.closest?.('.decktile,.foldertile,.resultrow,.tp-deck');box=t&&!e.target.closest(OWN)?t.querySelector('input[data-select],input[data-trash-check],input[data-pick-deck]'):null;k=box?kindOf(box):-1;row=k>=0}
  if(k<0)return;if(row)e.preventDefault(); // no text gets marked under the slide
  const [attr,key]=KINDS[k],live=k<LIVE,boxes=[...root.querySelectorAll('input['+attr+']'+(k===PICK?',input[data-pick-folder]':''))].filter(b=>(!b.hasAttribute('data-pick-folder')||shutFolder(b))&&!b.disabled&&!b.closest(OWN_LISTS)&&b.getClientRects().length);
  const folder=folderSetter();p={boxes,key,live};s=slide({rows:boxes.map(b=>b.closest(ROWS)||b.parentElement),at:boxes.indexOf(box),on:on??!box.checked,head,e,was:i=>boxes[i].checked,set:(i,on)=>{if(boxes[i].hasAttribute('data-pick-folder'))return folder(boxes[i],on);boxes[i].checked=on;if(live)boxes[i].dispatchEvent(new Event('change',{bubbles:true}))}})},true);
 addEventListener('pointermove',e=>{if(s?.pointer===e.pointerId)s.move(e)},{passive:true});
 const end=e=>{if(s?.pointer!==e.pointerId)return;const done=s.end(),was=p;s=p=null;if(!done)return;eatUntil=performance.now()+350;if(was.live)return;
  // A handler may redraw its window, so each box is found again by its key.
  for(const [sel,on] of done.changed.map(i=>[was.key(was.boxes[i]),was.boxes[i].checked])){const b=root.querySelector(sel);if(!b)continue;b.checked=on;b.dispatchEvent(new Event('change',{bubbles:true}))}};
 addEventListener('pointerup',end);addEventListener('pointercancel',end);
 root.addEventListener('dragstart',e=>{if(s)e.preventDefault()},true);
 root.addEventListener('click',e=>{if(performance.now()<eatUntil&&e.isTrusted){eatUntil=0;e.preventDefault();e.stopImmediatePropagation()}},true); // the click that ends a slide is not a press
}
