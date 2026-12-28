
import {reorder} from './model.mjs';
export function bindDrag(ctx,main,nav){
 let p=null;
 const nodes=()=>p?[...p.parent.children].filter(n=>n.dataset.itemKind===p.kind):[];
 function rect(n){const r=n.getBoundingClientRect();let dx=0,dy=0;try{let t=getComputedStyle(n).transform;if(t!=='none'){let m=new DOMMatrixReadOnly(t);dx=m.m41;dy=m.m42}}catch{}return{left:r.left-dx,right:r.right-dx,top:r.top-dy,bottom:r.bottom-dy,width:r.width,height:r.height}}
 const destination=()=>{if(!p||p.kind==='card'||p.timer)return null;const n=document.elementFromPoint(p.x,p.y)?.closest('[data-drop-folder]');if(!n)return null;const id=n.dataset.dropFolder||null;if(p.kind==='folder'&&n.matches('[data-item-kind="folder"]')){const r=rect(n);if(p.x<r.left+r.width*.22||p.x>r.right-r.width*.22||p.y<r.top+r.height*.18||p.y>r.bottom-r.height*.18)return null}if(p.kind==='folder'){let f=id;while(f!==null){if(f===p.id)return null;f=ctx.state.folders.find(x=>x.id===f)?.parentId??null}}return{el:n,id}};
 // Holding a dragged deck/folder over '홈으로'/'상위 폴더로' or a path button for a moment moves it there and opens that folder (user 2026-12-15).
 const sameLists=was=>was===ctx.state||!!ctx.sameLists?.(was);
 const SPRING=900,springy=el=>el?.matches?.('.folder-back,.crumb button');
 function mark(dest){if(p.dest?.el!==dest?.el){p.dest?.el.classList.remove('drop-target','spring-wait');dest?.el.classList.add('drop-target');p.ghost?.classList.toggle('drag-into',!!dest);p.springAt=springy(dest?.el)?performance.now():0;if(p.springAt)dest.el.classList.add('spring-wait')}p.dest=dest}
 function spring(){const d=p.dest,id=d.id;cleanup();ctx.moveInto(p0.kind,p0.id,id).then(()=>ctx.openFolder?.(id)).catch(e=>{ctx.draw();ctx.fail(e)})}
 let p0=null;
 // over a folder the lifted row gives way to a small label at the pointer — '소흡 → 해부' — so the folder that takes it stays readable (2026-12-24)
 function chip(d){if(!d){p.chip?.remove();p.chip=null;return}const name=(a,id)=>a.find(x=>x.id===id)?.name||'',c=p.chip??=document.body.appendChild(Object.assign(document.createElement('div'),{className:'drag-chip'}));c.setAttribute('aria-hidden','true');
  const text=[name(p.kind==='folder'?ctx.state.folders:ctx.state.decks,p.id),d.id===null?'홈':name(ctx.state.folders,d.id)];if(c.dataset.to!==text.join('\0')){c.dataset.to=text.join('\0');c.replaceChildren(...text.map(t=>Object.assign(document.createElement('b'),{textContent:t})))}
  const w=c.offsetWidth,h=c.offsetHeight;c.style.transform='translate3d('+Math.max(8,Math.min(innerWidth-w-8,p.x-w/2))+'px,'+Math.max(8,p.y-h-18)+'px,0)'}
 function update(){if(!p?.started)return;if(!p.source.isConnected){abort();return}const left=p.ghostHost?Math.max(0,Math.min(innerWidth-p.ghostWidth,p.x-p.dx)):p.x-p.dx;p.ghost.style.transform='translate3d('+left+'px,'+(p.y-p.dy)+'px,0)'+(p.ghostHost?'':' scale(1.015)');let d=destination();if(d&&d.el!==p.source){mark(d);chip(d);return}mark(null);chip(null);
  const ns=nodes(),list=p.parent.classList.contains('library-list')||p.kind==='card',calmRows=performance.now()-(p.lastTime||0)>260,target=ns.find(n=>{const r=calmRows?n.getBoundingClientRect():rect(n);return p.x>r.left+5&&p.x<r.right-5&&p.y>r.top+5&&p.y<r.bottom-5});if(!target||target===p.source)return;
  // Folder-to-folder movement has priority over reordering. Drop on the side of another folder to reorder.
  const i=ns.indexOf(p.source),j=ns.indexOf(target);if(i<0||j<0||i===j)return;
  if(list){const r=rect(target),mid=(r.top+r.bottom)/2;if(j>i&&p.y<mid||j<i&&p.y>mid)return}
  if(p.last===target&&performance.now()-p.lastTime<180)return;const old=new Map(ns.map(n=>[n,n.getBoundingClientRect()]));p.last=target;p.lastTime=performance.now();
  for(const a of p.fly??=new Set())a.cancel();p.fly.clear();/* only the glides this drag began: asking every row for its animations was half of each swap (2026-12-27) */p.parent.insertBefore(p.source,j>i?target.nextSibling:target);
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;for(const n of ns){if(n===p.source)continue;let a=old.get(n),r=n.getBoundingClientRect(),dx=a.left-r.left,dy=a.top-r.top;if((dx||dy)&&!still){const g=n.animate?.([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],{duration:220,easing:'cubic-bezier(.2,.75,.25,1)'});if(g)p.fly.add(g)}}
 }
 function start(){p.started=true;ctx.dragActive=true;const r=p.source.getBoundingClientRect(),style=getComputedStyle(p.source),g=p.source.cloneNode(true);g.setAttribute('aria-hidden','true');g.inert=true;g.classList.add('drag-ghost');g.style.width=r.width+'px';g.style.height=r.height+'px';for(const k of ['display','gridTemplateColumns','gridTemplateRows','gridTemplateAreas','alignItems','justifyItems','columnGap','rowGap','padding','borderLeft','borderTop','borderRight','borderBottom','borderRadius'])g.style[k]=style[k];const list=p.parent.classList.contains('library-list');g.classList.toggle('drag-list',list);g.style.background='var(--surface)';p.ghostWidth=r.width;
 // Preserve ancestor-dependent list styles for every child of the floating clone.
 {const host=document.createElement('div'); /* grid tiles too (user 2026-12-19 '박스 모드에서 끌면 깨진다') */host.className='drag-layout '+p.parent.className; /* same classes and width as the real list, so its row styles (and container queries) apply to the lifted copy too — it fell apart into big icons (2026-12-19) */host.style.width=p.parent.getBoundingClientRect().width+'px';host.style.right='auto';host.setAttribute('aria-hidden','true');host.inert=true;host.append(g);document.body.append(host);p.ghostHost=host}p.ghost=g;p.source.classList.add('drag-placeholder');update();const active=p;const tick=()=>{if(p!==active)return;let top=(document.querySelector('header')?.getBoundingClientRect().bottom||65)+32,bottom=innerHeight-72;let speed=p.y<top?-Math.min(20,(top-p.y)/4):p.y>bottom?Math.min(20,(p.y-bottom)/4):0;if(speed){window.scrollBy(0,speed);update()}if(p.springAt&&p.dest&&performance.now()-p.springAt>SPRING&&sameLists(p.state)){p0=p;spring();return}p.frame=requestAnimationFrame(tick)};p.frame=requestAnimationFrame(tick)}

 function cleanup(keep=false){const old=p;if(!old)return null;p=null;ctx.dragActive=false;cancelAnimationFrame(old.frame);old.dest?.el.classList.remove('drop-target','spring-wait');old.chip?.remove();old.ghost?.remove();old.ghostHost?.remove();old.source.classList.remove('drag-placeholder');if(!keep)for(const n of old.parent.children)n.getAnimations?.().forEach(a=>a.cancel());try{if(main.hasPointerCapture(old.pointer))main.releasePointerCapture(old.pointer)}catch{}return old}
 function abort(){cleanup()}
 function finish(cancel=false){if(!p)return;const old=p,started=p.started,d=started&&!cancel?destination():null,order=nodes().map(n=>n.dataset.itemId),r=p.parent.getBoundingClientRect(),inside=p.x>=r.left-15&&p.x<=r.right+15&&p.y>=r.top-15&&p.y<=r.bottom+15,moved=order.join('\0')!==p.order.join('\0'),here=inside&&moved&&!p.timer&&p.kind!=='card'&&!!ctx.reorderShown;cleanup(started&&!cancel&&!d&&(here||!moved));
 if(!started)return;if(cancel||!old.timer&&!sameLists(old.state)||!old.source.isConnected){ctx.draw();return}if(d&&d.el!==old.source){ctx.moveInto(old.kind,old.id,d.id).catch(e=>{ctx.draw();ctx.fail(e)})}else if(inside&&old.timer&&order.join('\0')!==old.order.join('\0'))ctx.timerReorder?.(order); /* 타이머 page: the rows are its list — only their order changes */else if(here)ctx.reorderShown(old.kind,order,old.folderId).catch(e=>{ctx.draw();ctx.fail(e)}); /* the rows already stand in their new order: nothing is drawn again (2026-12-27 '덱 끌 때 렉') */else if(inside&&moved)ctx.mutate(s=>reorder(s,old.kind,order,old.kind==='card'?old.deckId:old.folderId)).catch(e=>{ctx.draw();ctx.fail(e)});else if(moved&&!d&&old.state===ctx.state){const row=new Map([...old.parent.children].map(n=>[n.dataset.itemKind+':'+n.dataset.itemId,n])),mine=old.order.map(id=>row.get(old.kind+':'+id)),end=[...old.parent.children].filter(n=>mine.includes(n)).at(-1)?.nextSibling||null;for(const n of mine)if(n)old.parent.insertBefore(n,end)} /* let go outside the list: the rows go back to where they were */
 else if(moved||d||old.state!==ctx.state)ctx.draw()
 }
 // Library rows/tiles drag by themselves (2026-12-19, no ⋮⋮ handle). Mouse: move = drag (in a list, a leftward move opens the row's tray).
 // Touch: a quick sideways swipe opens/closes the tray, a vertical move scrolls; hold still for a moment and the tile lifts — then
 // move to drag it, or let go to start selecting with it picked.
 const LIFT=480,LIFT_TOUCH=560,FREE='button:not(.folder-open),a,input,select,textarea,label,[contenteditable="true"],[contenteditable="plaintext-only"],.row-actions,.deck-desc-pop';
 // The row under the finger stays worked out as a whole until another one is pressed (style.css 목록 줄, content-visibility): Safari finds nothing inside a row in the moment it goes back to
 // being skippable, so the click of the very press that opened it fell on the bare row and a folder did not open (2026-12-28, found by the Safari checks; user '모바일에서 폴더클릭이 안된다').
 let held=null;main.addEventListener('pointerdown',e=>{const t=e.target.closest?.('.library-list>:is(.decktile,.foldertile)')||null;if(t===held)return;held?.classList.remove('row-held');held=t;t?.classList.add('row-held')},true);
 let eatUntil=0;document.addEventListener('click',e=>{if(performance.now()<eatUntil){eatUntil=0;e.preventDefault();e.stopPropagation()}},true);document.addEventListener('pointerdown',()=>{eatUntil=0},true); // only the click of the same press is eaten
 const rowKey=t=>t.dataset.rowKey||t.dataset.itemId; // 최근 학습's row has its own key: the list's row with the same id is another row
 const rowOf=t=>t?.closest?.('.library-list .decktile[data-item-id],.library-list .foldertile[data-item-id]');
 // one thing open per row: the 三 tray folds the study drawer away first (user 2026-12-19 '접었다 필 때 학습 버튼도 … 신경써봐')
 function foldDrawer(t){if(ctx.closeStudyDrawer){if(ctx.studyOpen===rowKey(t))ctx.studyOpen=null;ctx.closeStudyDrawer(t);return}if(!t.classList.contains('study-open'))return;const h0=t.getBoundingClientRect().height;t.classList.remove('study-open');if(ctx.studyOpen===rowKey(t))ctx.studyOpen=null;const h1=t.getBoundingClientRect().height;if(Math.abs(h0-h1)>1&&!matchMedia('(prefers-reduced-motion: reduce)').matches)t.animate([{height:h0+'px'},{height:h1+'px'}],{duration:240,easing:'cubic-bezier(.2,.8,.2,1)'})}
 function setRowOpen(t,open){if(!t)return;if(open)foldDrawer(t);else if(t.classList.contains('more-open')){t.classList.add('tray-closing');clearTimeout(t._trayT);t._trayT=setTimeout(()=>t.classList.remove('tray-closing'),320)} /* keep the row clipped while its content slides back */if(open)for(const o of main.querySelectorAll('.library-list .more-open'))if(o!==t)setRowOpen(o,false);if(open)roomFor(t,trayW(t));else t.style.removeProperty('--im');t.classList.toggle('more-open',!!open);t.querySelector('.tile-more')?.setAttribute('aria-expanded',String(!!open));const id=rowKey(t);if(open)ctx.moreOpen=id;else if(ctx.moreOpen===id)ctx.moreOpen=null}
 ctx.setRowOpen=setRowOpen;
 // 덱 메뉴 icons: the name shows at once on hover, like the selection bar (a fixed bubble — the row clips anything inside it; user 2026-12-19)
 {let tip=null,on=null;const hide=()=>{on=null;tip?.remove();tip=null};const show=b=>{const t=b.getAttribute('aria-label');if(!t)return;if(b.title){b.dataset.tipText=b.title;b.removeAttribute('title')}on=b;tip??=document.body.appendChild(Object.assign(document.createElement('div'),{className:'float-tip'}));tip.textContent=t;const r=b.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;let x=r.left+r.width/2-w/2;x=Math.max(6,Math.min(innerWidth-w-6,x));let y=r.bottom+6;if(y+h>innerHeight-6)y=r.top-h-6;tip.style.left=x+'px';tip.style.top=y+'px'};
  if(matchMedia('(hover:hover)').matches){main.addEventListener('pointerover',e=>{const b=e.target.closest?.('.row-actions button');if(b&&b!==on)show(b);else if(!b&&on)hide()});main.addEventListener('pointerleave',hide);addEventListener('pointerdown',hide,true);addEventListener('scroll',hide,true);ctx.hideFloatTip=hide}}
 // Computer: the title stays; the bar first shrinks from its right, then slides left once it is short — the title gives way with … exactly as far as the bar or the tray reaches (user 2026-12-19).
 const BAR_MIN=110;
 function roomFor(t,shift){if(innerWidth<=850)return;const i=t.querySelector(':scope>.deck-intro,:scope>.folder-open'),b=t.querySelector(':scope>.progress-track,:scope>.no-cards');if(!i||!b)return;
  const ir=i.getBoundingClientRect(),br=b.getBoundingClientRect(),cs=getComputedStyle(b),ml=parseFloat(cs.marginLeft)||0,mr=parseFloat(cs.marginRight)||0,cellL=br.left-ml,cellW=br.width+ml+mr,same=Math.abs((br.top+br.bottom)/2-(ir.top+ir.bottom)/2)<ir.height/2;
  const s=Math.max(0,shift),edge=same?cellL-Math.max(0,s-(cellW-BAR_MIN))-10:t.getBoundingClientRect().right-s-8;t.style.setProperty('--im',Math.max(0,Math.round(edge-ir.left))+'px')}
 ctx.fitOpenRows=()=>{for(const o of main.querySelectorAll('.library-list .more-open'))roomFor(o,trayW(o))};
 const trayW=t=>t.querySelector(':scope>.row-actions')?.offsetWidth||0;
 function startSwipe(){p.swipe=true;clearTimeout(p.lift);const t=p.source;foldDrawer(t);t.classList.remove('hold-press');p.w=trayW(t);p.base=t.classList.contains('more-open')?-p.w:0;p.cur=p.base;p.prev=p.base;for(const o of main.querySelectorAll('.library-list .more-open'))if(o!==t)setRowOpen(o,false);t.classList.add('swiping');t.style.setProperty('--sx',p.base+'px');try{main.setPointerCapture(p.pointer)}catch{}}
 function swipeMove(dx){let x=Math.max(-p.w,Math.min(0,p.base+dx));p.prev=p.cur;p.cur=x;p.source.style.setProperty('--sx',x+'px');roomFor(p.source,-x)}
 function endSwipe(){const t=p.source,x=p.cur,going=p.cur-p.prev,open=going<-1?true:going>1?false:x<-p.w/2;t.style.removeProperty('--sx');t.classList.remove('swiping');setRowOpen(t,open&&p.w>0)}
 function giveUp(){const old=p;p=null;clearTimeout(old.lift);old.source.classList.remove('hold-press','hold-lift');try{if(main.hasPointerCapture(old.pointer))main.releasePointerCapture(old.pointer)}catch{}}
 main.addEventListener('pointerdown',e=>{if(p||e.button!==0||ctx.locked)return;let h=e.target.closest('[data-drag-kind]');
  if(!h){
   const tm=ctx.route==='timer';if(!tm&&(ctx.route!=='home'||ctx.selectMode))return; /* 타이머 page rows are the same rows: swipe / 三 for the menu, drag to put them in order (nothing to select or to drop into) */const tile=e.target.closest('.decktile[data-item-id],.foldertile[data-item-id]');if(!tile)return;
   // phone: an open tray covers the whole row — a finger swipe to the right on it closes it again (a plain tap still presses the button; user 2026-12-19)
   if(e.pointerType!=='mouse'&&tile.classList.contains('more-open')&&e.target.closest('.row-actions')&&tile.closest('.library-list')){p={kind:tile.dataset.itemKind,id:tile.dataset.itemId,source:tile,parent:tile.parentElement,pointer:e.pointerId,state:ctx.state,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,dx:0,dy:0,started:false,whole:true,touch:true,list:true,fixed:false,lifted:false,trayOnly:true,timer:tm};p.order=nodes().map(n=>n.dataset.itemId);return}
   if(e.target.closest(FREE))return;
   const touch=e.pointerType!=='mouse',list=!!tile.closest('.library-list'),fixed=!!tile.closest('.recent-list')||tile.classList.contains('shared-tile')&&!ctx.sharedDrive?.isAdmin; /* 최근 학습's row: the menu slides out, nothing is dragged or selected */if(fixed&&!list)return;
   if(!touch)e.preventDefault(); // no text selection while dragging with a mouse
   const r=tile.getBoundingClientRect();p={kind:tile.dataset.itemKind,id:tile.dataset.itemId,source:tile,parent:tile.parentElement,pointer:e.pointerId,state:ctx.state,folderId:ctx.folderId,deckId:ctx.deckId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top,started:false,whole:true,touch,list,fixed,lifted:false,timer:tm};p.order=nodes().map(n=>n.dataset.itemId);
   if(!fixed&&(touch||!tm)){tile.classList.add('hold-press');const mine=p;p.lift=setTimeout(()=>{if(p!==mine||p.started||p.swipe)return;
    // a mouse held still until the fill completes selects right away (2026-12-19 사용자 '꾹 누르면 차오르다가 선택'); a finger lifts the row so it can still be dragged, and selects when let go
    if(!touch){giveUp();eatUntil=performance.now()+60000;navigator.vibrate?.(12);getSelection()?.removeAllRanges();ctx.holdSelect?.(tile);return}
    p.lifted=true;tile.classList.add('hold-lift');navigator.vibrate?.(12);getSelection()?.removeAllRanges();if(touch)try{main.setPointerCapture(p.pointer)}catch{}},touch?LIFT_TOUCH:LIFT)}
   return} // no pointer capture yet: a plain click must still reach the button under it
  if(ctx.selectMode||!['home','deck'].includes(ctx.route))return;let source=h.closest('[data-item-kind]');if(!source)return;e.preventDefault();let r=source.getBoundingClientRect();p={kind:h.dataset.dragKind,id:h.dataset.dragId,source,parent:source.parentElement,pointer:e.pointerId,state:ctx.state,folderId:ctx.folderId,deckId:ctx.deckId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top,started:false};p.order=nodes().map(n=>n.dataset.itemId);try{main.setPointerCapture(e.pointerId)}catch{abort()}});
 main.addEventListener('pointermove',e=>{if(!p||p.pointer!==e.pointerId)return;p.x=e.clientX;p.y=e.clientY;
  if(p.whole&&!p.started){const dx=p.x-p.sx,dy=p.y-p.sy;
   if(p.swipe){e.preventDefault();swipeMove(dx);return}
   if(Math.hypot(dx,dy)<(p.touch?9:5))return;
   if(p.touch&&p.list&&!p.lifted&&Math.abs(dx)>Math.abs(dy)*1.15&&Math.abs(dx)<18)return; // a finger is wide and rolls a little while it presses: only a clear pull sideways is the menu's (2026-12-28)
   if(p.list&&!p.lifted&&Math.abs(dx)>Math.abs(dy)*1.15&&(dx<0||p.source.classList.contains('more-open'))){startSwipe();e.preventDefault();swipeMove(dx);return}
   if(p.fixed||p.touch&&!p.lifted){giveUp();return} // a scroll (or a row that does not move)
   clearTimeout(p.lift);p.source.classList.remove('hold-press','hold-lift');if(p.list)setRowOpen(p.source,false);try{main.setPointerCapture(p.pointer)}catch{}start()}
  e.preventDefault();if(!p.started){if(Math.hypot(p.x-p.sx,p.y-p.sy)<5)return;start()}update()});
 main.addEventListener('touchmove',e=>{if(p?.whole&&(p.lifted||p.started||p.swipe)&&e.cancelable)e.preventDefault()},{passive:false}); // a lifted tile or an open swipe keeps the page still
 main.addEventListener('pointerup',e=>{if(p?.pointer!==e.pointerId)return;p.x=e.clientX;p.y=e.clientY;
  if(p.whole&&!p.started){const old=p;if(old.swipe){endSwipe();eatUntil=performance.now()+150}giveUp();if(!old.swipe&&old.lifted){eatUntil=performance.now()+150;if(!old.timer)ctx.holdSelect?.(old.source)}return}
  const whole=p.whole;finish();if(whole)eatUntil=performance.now()+150});
 main.addEventListener('pointercancel',e=>{if(p?.pointer!==e.pointerId)return;if(p.whole&&!p.started){if(p.swipe)endSwipe();giveUp();return}finish(true)});
 main.addEventListener('lostpointercapture',e=>{if(p?.pointer!==e.pointerId)return;if(p.whole&&!p.started){if(p.swipe)endSwipe();giveUp();return}finish(true)});
 window.addEventListener('keydown',e=>{if(e.key==='Escape'){if(p)finish(true);const o=main.querySelector('.library-list .more-open');if(o)setRowOpen(o,false)}});window.addEventListener('blur',()=>{if(p)finish(true)});
 // Two-finger sideways swipe on a trackpad opens / closes a list row's tray.
 let wheelRow=null,wheelSum=0,wheelLock=0,wheelIdle=0;
 // The row follows the fingers live, then settles open/shut when the gesture stops (user 2026-12-19 '움직이는 거 그대로 따라가게').
 // The wheel's target can be a node a redraw already removed (Chrome keeps it until the pointer moves) — then the row is found by position.
 let wheelX=0,wheelW=0,wheelLast=0;let wheelPend=0,wheelPendRow=null,wheelPendAt=0;
 const wheelEnd=()=>{const t=wheelRow;wheelRow=null;if(!t)return;const x=wheelX,open=wheelLast>2?true:wheelLast<-2?false:x<-wheelW/2;t.style.removeProperty('--sx');t.classList.remove('swiping');setRowOpen(t,open&&wheelW>0)};
 main.addEventListener('wheel',e=>{if(p||!(ctx.route==='home'&&!ctx.selectMode||ctx.route==='timer'))return;let t=wheelRow||(e.target?.isConnected?rowOf(e.target):null)||rowOf(document.elementFromPoint(e.clientX,e.clientY));if(!t||!t.isConnected)return;
  if(!wheelRow&&Math.abs(e.deltaX)<=Math.abs(e.deltaY)*1.2)return;e.preventDefault();
  // rows move only on a deliberate swipe the way they can go: a closed row ignores a rightward swipe, an open one a leftward one, and small drift waits (user 2026-12-19 '왼쪽 오른쪽 조금씩 밀려')
  if(!wheelRow){const isOpen=t.classList.contains('more-open');if(wheelPendRow!==t||performance.now()-wheelPendAt>220)wheelPend=0;wheelPendRow=t;wheelPendAt=performance.now();if(isOpen?e.deltaX>0:e.deltaX<0){wheelPend=0;return}wheelPend+=e.deltaX;if(Math.abs(wheelPend)<14)return}
  clearTimeout(wheelIdle);wheelIdle=setTimeout(wheelEnd,140);
  if(!wheelRow){wheelRow=t;foldDrawer(t);for(const o of main.querySelectorAll('.library-list .more-open'))if(o!==t)setRowOpen(o,false);wheelW=trayW(t);wheelX=t.classList.contains('more-open')?-wheelW:0;t.classList.add('swiping')}
  let x=wheelX-e.deltaX;const lo=-wheelW;wheelX=Math.max(lo,Math.min(0,x));wheelLast=e.deltaX;const shown=wheelX; /* no rubber band past closed / fully open */t.style.setProperty('--sx',shown+'px');roomFor(t,-shown)},{passive:false});
 // Any press outside an open row's tray (or 三) slides it shut.
 document.addEventListener('pointerdown',e=>{const o=main.querySelector('.library-list .more-open');if(!o)return;if(e.target.closest?.('.row-actions,.tile-more')&&o.contains(e.target))return;setRowOpen(o,false)},true);
 main.addEventListener('click',e=>{const b=e.target.closest('.library-list .row-actions [data-action]');if(b&&b.dataset.action!=='star'&&b.dataset.action!=='deck-random'&&b.dataset.action!=='pick-color')setRowOpen(b.closest('[data-item-id]'),false)},true);
 return abort;
}
