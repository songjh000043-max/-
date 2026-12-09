
import {move,reorder} from './model.mjs';
export function bindDrag(ctx,main,nav){
 let p=null;
 const nodes=()=>p?[...p.parent.children].filter(n=>n.dataset.itemKind===p.kind):[];
 function rect(n){const r=n.getBoundingClientRect();let dx=0,dy=0;try{let t=getComputedStyle(n).transform;if(t!=='none'){let m=new DOMMatrixReadOnly(t);dx=m.m41;dy=m.m42}}catch{}return{left:r.left-dx,right:r.right-dx,top:r.top-dy,bottom:r.bottom-dy,width:r.width,height:r.height}}
 const destination=()=>{if(!p||p.kind==='card')return null;const n=document.elementFromPoint(p.x,p.y)?.closest('[data-drop-folder]');if(!n)return null;const id=n.dataset.dropFolder||null;if(p.kind==='folder'&&n.matches('[data-item-kind="folder"]')&&ctx.state.settings.sort==='manual'){const r=rect(n);if(p.x<r.left+r.width*.22||p.x>r.right-r.width*.22||p.y<r.top+r.height*.18||p.y>r.bottom-r.height*.18)return null}if(p.kind==='folder'){let f=id;while(f!==null){if(f===p.id)return null;f=ctx.state.folders.find(x=>x.id===f)?.parentId??null}}return{el:n,id}};
 function mark(dest){if(p.dest?.el!==dest?.el){p.dest?.el.classList.remove('drop-target');dest?.el.classList.add('drop-target')}p.dest=dest}
 function update(){if(!p?.started)return;p.ghost.style.transform='translate3d('+(p.x-p.dx)+'px,'+(p.y-p.dy)+'px,0) scale(1.015)';let d=destination();if(d&&d.el!==p.source){mark(d);return}mark(null);
  if(p.kind!=='card'&&ctx.state.settings.sort!=='manual')return;
  const ns=nodes(),target=ns.find(n=>{let r=rect(n);return p.x>r.left+5&&p.x<r.right-5&&p.y>r.top+5&&p.y<r.bottom-5});if(!target||target===p.source)return;
  // Folder-to-folder movement has priority over reordering. Drop on the side of another folder to reorder.
  const old=new Map(ns.map(n=>[n,n.getBoundingClientRect()])),i=ns.indexOf(p.source),j=ns.indexOf(target);if(i<0||j<0||i===j)return;
  if(p.last===target&&performance.now()-p.lastTime<180)return;p.last=target;p.lastTime=performance.now();
  for(const n of ns)n.getAnimations?.().forEach(a=>a.cancel());p.parent.insertBefore(p.source,j>i?target.nextSibling:target);
  for(const n of ns){if(n===p.source)continue;let a=old.get(n),r=n.getBoundingClientRect(),dx=a.left-r.left,dy=a.top-r.top;if((dx||dy)&&!matchMedia('(prefers-reduced-motion: reduce)').matches)n.animate?.([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],{duration:220,easing:'cubic-bezier(.2,.75,.25,1)'})}
 }
 function start(){p.started=true;const r=p.source.getBoundingClientRect(),g=p.source.cloneNode(true);g.setAttribute('aria-hidden','true');g.inert=true;g.classList.add('drag-ghost');g.style.width=r.width+'px';g.style.height=r.height+'px';g.style.background='var(--surface)';document.body.append(g);p.ghost=g;p.source.classList.add('drag-placeholder');update();const active=p;const tick=()=>{if(p!==active)return;let speed=p.y<105?-Math.min(20,(105-p.y)/4):p.y>innerHeight-70?Math.min(20,(p.y-innerHeight+70)/4):0;if(speed){window.scrollBy(0,speed);update()}p.frame=requestAnimationFrame(tick)};p.frame=requestAnimationFrame(tick)}
 function finish(cancel=false){if(!p)return;const old=p;if(p.started){const d=destination(),order=nodes().map(n=>n.dataset.itemId),r=p.parent.getBoundingClientRect(),inside=p.x>=r.left-15&&p.x<=r.right+15&&p.y>=r.top-15&&p.y<=r.bottom+15;cancelAnimationFrame(p.frame);mark(null);p.ghost.remove();p.source.classList.remove('drag-placeholder');p=null;
 if(cancel||ctx.state!==old.state){ctx.draw();return}if(d&&d.el!==old.source){ctx.mutate(s=>move(s,old.kind,old.id,d.id)).then(()=>ctx.toast('이동했습니다.')).catch(e=>{ctx.draw();ctx.fail(e)})}else if(inside&&order.join('\0')!==old.order.join('\0'))ctx.mutate(s=>reorder(s,old.kind,order,old.kind==='card'?ctx.deckId:ctx.folderId)).catch(e=>{ctx.draw();ctx.fail(e)});else ctx.draw()
 }else p=null;try{main.releasePointerCapture(old.pointer)}catch{}}
 main.addEventListener('pointerdown',e=>{let h=e.target.closest('[data-drag-kind]');if(!h||p||e.button!==0||ctx.selectMode||ctx.locked||!['home','deck'].includes(ctx.route))return;let source=h.closest('[data-item-kind]');if(!source)return;e.preventDefault();let r=source.getBoundingClientRect();p={kind:h.dataset.dragKind,id:h.dataset.dragId,source,parent:source.parentElement,pointer:e.pointerId,state:ctx.state,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top,started:false};p.order=nodes().map(n=>n.dataset.itemId);main.setPointerCapture(e.pointerId)});
 main.addEventListener('pointermove',e=>{if(!p||p.pointer!==e.pointerId)return;e.preventDefault();p.x=e.clientX;p.y=e.clientY;if(!p.started){if(Math.hypot(p.x-p.sx,p.y-p.sy)<5)return;start()}update()});
 main.addEventListener('pointerup',e=>{if(p?.pointer===e.pointerId){p.x=e.clientX;p.y=e.clientY;finish()}});
 main.addEventListener('pointercancel',()=>finish(true));main.addEventListener('lostpointercapture',()=>{if(p)finish(true)});window.addEventListener('keydown',e=>{if(e.key==='Escape'&&p)finish(true)});
}
