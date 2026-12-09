
let currentFolder='',folderEditId='',pointerDrag=null;
function migrate(s){
 s.decks=[...new Set([...(Array.isArray(s.decks)?s.decks.filter(x=>typeof x==='string'&&x.trim()):[]),...s.cards.map(c=>c.category)])];
 s.ratings=s.ratings||{};s.events=Array.isArray(s.events)?s.events:[];
 const seen=new Set();s.folders=(Array.isArray(s.folders)?s.folders:[]).filter(f=>f&&typeof f.id==='string'&&f.id&&typeof f.name==='string'&&f.name.trim()&&!seen.has(f.id)&&seen.add(f.id)).map(f=>({id:f.id,name:f.name,createdAt:Number.isFinite(f.createdAt)?f.createdAt:0}));
 const ids=new Set(s.folders.map(f=>f.id)),old=Array.isArray(s.deckMeta)?s.deckMeta:[];
 const byName=new Map(old.filter(m=>m&&typeof m.name==='string').map(m=>[m.name,m]));
 s.deckMeta=s.decks.map(name=>{let m=byName.get(name);return{name,folderId:ids.has(m?.folderId)?m.folderId:'',createdAt:Number.isFinite(m?.createdAt)?m.createdAt:0}});
 s.library={sort:['latest','name','manual'].includes(s.library?.sort)?s.library.sort:'manual',layout:s.library?.layout==='list'?'list':'grid'};
 return s
}
function meta(name){return state.deckMeta.find(m=>m.name===name)}
function folderById(id){return state.folders.find(f=>f.id===id)}
function deckFolder(name){return meta(name)?.folderId||''}
function ordered(items,name,created){const mode=state.library.sort;if(mode==='name')return [...items].sort((a,b)=>name(a).localeCompare(name(b),'ko',{numeric:true,sensitivity:'base'}));if(mode==='latest')return [...items].sort((a,b)=>created(b)-created(a));return items}
function visibleDecks(){return cats().filter(name=>deckFolder(name)===currentFolder)}
function openFolder(id){if(id&&!folderById(id))return;currentFolder=id;session=null;show('home')}
function editFolder(id=''){folderEditId=id;const f=folderById(id);$('#folderTitle').textContent=f?'폴더 이름 변경':'새 폴더 만들기';$('#folderName').value=f?.name||'';$('#folderEditor').showModal();$('#folderName').focus()}
function saveFolder(e){e.preventDefault();const name=$('#folderName').value.trim();if(!name)return toast('폴더 이름을 입력하세요.');if(state.folders.some(f=>f.name===name&&f.id!==folderEditId))return toast('같은 이름의 폴더가 있습니다.');let f=folderById(folderEditId);if(f)f.name=name;else state.folders.push({id:uid(),name,createdAt:Date.now()});save();$('#folderEditor').close();render()}
function submitDeck(e){
 e.preventDefault();const name=$('#deckName').value.trim(),d=$('#deckEditor'),rename=d.dataset.mode==='rename';if(!name)return toast('덱 이름을 입력하세요.');if(cats().includes(name)&&(!rename||name!==activeDeck))return toast('이미 같은 이름의 덱이 있습니다.');
 if(rename){const old=activeDeck;state.decks=cats().map(x=>x===old?name:x);const m=meta(old);if(m)m.name=name;state.cards.forEach(c=>{if(c.category===old)c.category=name})}
 else{state.decks=[...cats(),name];state.deckMeta.push({name,folderId:folderById(currentFolder)?currentFolder:'',createdAt:Date.now()})}
 save();d.close();openDeck(name)
}

const iconPaths={
 grip:'<circle cx="9" cy="5" r="1.5"/><circle cx="15" cy="5" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="15" cy="19" r="1.5"/>',
 settings:'<path d="M12 2.5 14 5l3-.2 1.3 2.3-1.6 2.5 1.6 2.5-1.3 2.3-3-.2-2 2.5-2-2.5-3 .2-1.3-2.3 1.6-2.5L5.7 7.1 7 4.8l3 .2z" transform="translate(0 2)"/><circle cx="12" cy="12" r="2.7"/>',
 reset:'<path d="M3 12a9 9 0 1 1 2.6 6.4M3 12V5m0 7h7"/>',
 trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/>',
 edit:'<path d="m14 5 5 5M4 20l4.7-1 11-11a2 2 0 0 0-4-4l-11 11L4 20z"/>',
 grid:'<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
 list:'<path d="M4 6h16M4 12h16M4 18h16"/>',
 back:'<path d="m10 5-7 7 7 7M3 12h18"/>'
};
function svgIcon(name){return '<svg width="20" height="20" viewBox="0 0 24 24" fill="'+(name==='grip'?'currentColor':'none')+'" stroke="'+(name==='grip'?'none':'currentColor')+'" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+iconPaths[name]+'</svg>'}
function iconButton(icon,label,attrs,extra=''){return '<button type="button" class="icon-btn '+extra+'" title="'+esc(label)+'" aria-label="'+esc(label)+'" '+attrs+'>'+svgIcon(icon)+'</button>'}
function grip(kind,id,disabled=false){return '<button type="button" class="grip" data-grip="'+kind+'" data-grip-id="'+esc(id)+'" title="잡고 드래그해서 이동" aria-label="잡고 드래그해서 이동" '+(disabled?'disabled':'')+'>'+svgIcon('grip')+'</button>'}
function folderArt(){return '<svg class="folder-art" viewBox="0 0 40 34" width="40" height="34" aria-hidden="true"><path fill="#e8b34f" d="M3 4a3 3 0 0 1 3-3h9l5 5h14a3 3 0 0 1 3 3v19H3z"/><path fill="#fff0b8" d="M7 7h26v15H7z"/><path fill="#f8ce72" d="M3 11h34a2 2 0 0 1 2 2l-2 16a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4L1 13a2 2 0 0 1 2-2z"/><path d="M4 12h32" stroke="#ffe5a5" stroke-width="1.5" stroke-linecap="round"/><circle cx="16" cy="22" r="1.1" fill="#9e702f"/><circle cx="24" cy="22" r="1.1" fill="#9e702f"/><path d="M18 25q2 2 4 0" fill="none" stroke="#9e702f" stroke-linecap="round" stroke-width="1.2"/></svg>'}
function askConfirm(title,message,action='예'){
 const dialog=$('#confirmDialog');if(dialog.open)return Promise.resolve(false);$('#confirmTitle').textContent=title;$('#confirmMessage').textContent=message;$('#confirmYes').textContent=action;$('#confirmYes').dataset.danger=String(action.includes('삭제'));dialog.returnValue='no';
 return new Promise(resolve=>{dialog.addEventListener('close',()=>resolve(dialog.returnValue==='yes'),{once:true});dialog.showModal();$('#confirmNo').focus()})
}
async function deleteFolder(id){const f=folderById(id),before=state;if(!f||!await askConfirm('정말 삭제하시겠습니까?','“'+f.name+'” 폴더만 삭제됩니다. 안에 있던 덱과 학습 기록은 홈으로 이동합니다.','예, 삭제')||state!==before||!folderById(id))return;state.deckMeta.forEach(m=>{if(m.folderId===id)m.folderId=''});state.folders=state.folders.filter(x=>x.id!==id);if(currentFolder===id)currentFolder='';save();show('home')}
async function deleteDeck(name=activeDeck){const before=state;if(!cats().includes(name)||!await askConfirm('정말 삭제하시겠습니까?','“'+name+'” 덱의 모든 카드와 학습 기록이 삭제됩니다. 이 작업은 되돌릴 수 없습니다.','예, 삭제')||state!==before||!cats().includes(name))return;state.decks=cats().filter(x=>x!==name);state.deckMeta=state.deckMeta.filter(m=>m.name!==name);activeDeck='';tab='home';remove(state.cards.filter(c=>c.category===name).map(c=>c.id));show('home')}
async function resetDeck(name=activeDeck){const before=state;if(!cats().includes(name)||!await askConfirm('정말 초기화하시겠습니까?','“'+name+'” 덱의 암기·오답·학습 기록만 초기화됩니다. 카드와 순서는 그대로 유지됩니다.','예, 초기화')||state!==before||!cats().includes(name))return;const ids=new Set(state.cards.filter(c=>c.category===name).map(c=>c.id));ids.forEach(id=>delete state.ratings[id]);state.events=state.events.filter(e=>!ids.has(e.id));session=null;save();render();toast('이 덱의 학습 기록을 초기화했습니다.')}
async function deleteCard(id){const before=state;if(await askConfirm('정말 삭제하시겠습니까?','선택한 카드와 해당 학습 기록이 삭제됩니다.','예, 삭제')&&state===before&&state.cards.some(c=>c.id===id))remove([id])}
function moveDeckTo(name,to){let m=meta(name);if(!m||to&&!folderById(to)||m.folderId===to)return false;m.folderId=to;return true}
function applyOrder(kind,order){
 if(kind==='card'){const all=state.cards.filter(c=>c.category===activeDeck),m=new Map(all.map(c=>[c.id,c]));if(order.length!==all.length||new Set(order).size!==all.length||order.some(x=>!m.has(x)))return false;let k=0;state.cards=state.cards.map(c=>c.category===activeDeck?m.get(order[k++]):c);return true}
 if(state.library.sort!=='manual')return false;
 if(kind==='folder'){const m=new Map(state.folders.map(f=>[f.id,f]));if(order.length!==m.size||new Set(order).size!==m.size||order.some(x=>!m.has(x)))return false;state.folders=order.map(x=>m.get(x));return true}
 const a=visibleDecks(),set=new Set(a);if(order.length!==a.length||new Set(order).size!==a.length||order.some(x=>!set.has(x)))return false;let k=0;state.decks=state.decks.map(x=>set.has(x)?order[k++]:x);return true
}
function deckTile(cat){const n=count(state.cards.filter(x=>x.category===cat)),a=esc(cat);return '<article class="deck library-tile deck-tile" data-order-kind="deck" data-order-key="'+a+'"><div class="tile-head"><div class="tile-name-wrap">'+grip('deck',cat)+'<h3 class="tile-name" title="'+a+'">'+a+'</h3></div><div class="tile-tools">'+iconButton('settings','덱 관리','data-deck="'+a+'"')+iconButton('reset','덱 초기화','data-reset-deck="'+a+'" '+(n.total?'':'disabled'))+iconButton('trash','덱 삭제','data-delete-deck="'+a+'"','danger')+'</div></div><div class="tile-info"><p class="muted small deck-count">'+n.total+'장 · 암기 '+n.known+' · 오답 '+n.missed+'</p><div class="tile-progress"><div class="row between small muted"><span>암기율</span><b>'+pct(n)+'%</b></div><div class="bar"><i style="width:'+pct(n)+'%"></i></div></div></div><div class="study-buttons"><button class="primary" data-start="all" data-cat="'+a+'" '+(n.total?'':'disabled')+'>순서대로</button><button data-start="shuffle" data-cat="'+a+'" '+(n.total?'':'disabled')+'>랜덤</button><button data-start="missed" data-cat="'+a+'" '+(n.missed?'':'disabled')+'>오답 <span class="small">'+n.missed+'</span></button></div></article>'}
function folderTile(f){const id=esc(f.id),decks=cats().filter(x=>deckFolder(x)===f.id);return '<article class="folder-tile library-tile" data-order-kind="folder" data-order-key="'+id+'" data-folder-drop="'+id+'">'+(state.library.sort==='manual'?grip('folder',f.id):'')+'<button class="folder-open" data-open-folder="'+id+'">'+folderArt()+'<div><h3 class="tile-name" title="'+esc(f.name)+'">'+esc(f.name)+'</h3><p class="small muted">덱 '+decks.length+'개</p></div></button><div class="tile-tools">'+iconButton('edit','폴더 이름 변경','data-rename-folder="'+id+'"')+iconButton('trash','폴더 삭제','data-delete-folder="'+id+'"','danger')+'</div></article>'}
function home(){if(!state.library)migrate(state);if(currentFolder&&!folderById(currentFolder))currentFolder='';const f=folderById(currentFolder),c=count(state.cards),today=state.events.filter(e=>new Date(e.time).toDateString()===new Date().toDateString()).length,folders=ordered(state.folders,x=>x.name,x=>x.createdAt),decks=ordered(visibleDecks(),x=>x,x=>meta(x)?.createdAt||0),layout=state.library.layout;
 view.innerHTML='<div class="row between hero"><div><div class="eyebrow">YOUR STUDY SPACE</div><h1>나의 학습 덱</h1><p class="muted">오늘 학습 '+today+'회</p></div><div class="row"><button class="primary" data-act="newDeck">＋ 덱 추가</button>'+(!f?'<button data-act="newFolder">＋ 폴더 추가</button>':'')+'</div></div><div class="stats">'+[['전체 카드',c.total],['암기 완료',c.known],['다시 볼 카드',c.missed]].map(x=>'<div class="stat"><span class="muted small">'+x[0]+'</span><strong>'+x[1]+'</strong></div>').join('')+'</div><div class="library-toolbar row between"><div class="row">'+(f?'<button class="home-drop" data-open-folder="" data-home-drop="true">'+svgIcon('back')+' 홈</button><h2 class="folder-crumb">'+folderArt()+esc(f.name)+'</h2>':'<h2>내 라이브러리</h2>')+'</div><div class="row"><select id="librarySort" aria-label="정렬 방식"><option value="latest">최신순</option><option value="name">이름순</option><option value="manual">직접 정렬</option></select><div class="view-switch">'+iconButton('grid','박스형 보기','data-layout="grid" aria-pressed="'+(layout==='grid')+'"')+iconButton('list','목록형 보기','data-layout="list" aria-pressed="'+(layout==='list')+'"')+'</div></div></div>'+(!f&&folders.length?'<div class="folder-collection library-'+layout+'" data-order-group="folder">'+folders.map(folderTile).join('')+'</div>':'')+'<div class="deck-collection library-'+layout+'" data-order-group="deck">'+(decks.map(deckTile).join('')||'<div class="empty muted">아직 덱이 없습니다.</div>')+'</div>';
 $('#librarySort').value=state.library.sort;$('#librarySort').onchange=e=>{state.library.sort=e.target.value;save();render()}
}
function nodesIn(p){return [...p.parent.children].filter(n=>p.kind==='card'?n.matches('.cardrow'):n.dataset.orderKind===p.kind)}
function nodeKey(n,p){return p.kind==='card'?n.dataset.card:n.dataset.orderKey}
function clearDrop(p){if(p.dropEl)p.dropEl.classList.remove('folder-target');p.dropEl=null;p.destination=null}
function animateReflow(p,target,after){
 const ns=nodesIn(p),old=new Map(ns.map(n=>[n,n.getBoundingClientRect()]));
 for(const n of ns)n.getAnimations?.().forEach(a=>a.cancel());
 p.parent.insertBefore(p.source,after?target.nextSibling:target);
 for(const n of ns){if(n===p.source)continue;const r=n.getBoundingClientRect(),o=old.get(n),dx=o.left-r.left,dy=o.top-r.top;if((dx||dy)&&!matchMedia('(prefers-reduced-motion: reduce)').matches)n.animate?.([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],{duration:220,easing:'cubic-bezier(.2,.75,.25,1)'})}
}
function hitDestination(p){
 if(p.kind!=='deck')return null;
 const el=document.elementFromPoint(p.x,p.y),folder=el?.closest('[data-folder-drop]'),home=el?.closest('[data-home-drop]');
 if(folder&&!currentFolder)return {el:folder,id:folder.dataset.folderDrop};
 if(home&&currentFolder)return {el:home,id:''};
 return null
}
function layoutRect(n){const r=n.getBoundingClientRect();let x=0,y=0;try{const t=getComputedStyle(n).transform;if(t!=='none'){const m=new DOMMatrixReadOnly(t);x=m.m41;y=m.m42}}catch{}return{left:r.left-x,right:r.right-x,top:r.top-y,bottom:r.bottom-y,width:r.width,height:r.height}}
function updateDrag(p,allowReorder=true){
 if(!p.started)return;
 p.ghost.style.transform='translate3d('+(p.x-p.offsetX)+'px,'+(p.y-p.offsetY)+'px,0) scale(1.015)';
 const dest=hitDestination(p);if(dest){if(p.dropEl!==dest.el){clearDrop(p);p.dropEl=dest.el;dest.el.classList.add('folder-target')}p.destination=dest.id;return}clearDrop(p);
 if(!allowReorder||p.kind!=='card'&&state.library.sort!=='manual')return;
 const target=nodesIn(p).find(n=>{const r=layoutRect(n);return p.x>=r.left&&p.x<=r.right&&p.y>=r.top&&p.y<=r.bottom});
 if(!target||target===p.source||target.parentElement!==p.parent)return;
 const ns=nodesIn(p),i=ns.indexOf(p.source),j=ns.indexOf(target);if(i<0||j<0||i===j)return;
 // Only swap when the pointer enters the inner portion of a neighbor; prevents jitter at edges.
 const r=layoutRect(target);if(p.x<r.left+Math.min(8,r.width*.08)||p.x>r.right-Math.min(8,r.width*.08)||p.y<r.top+Math.min(8,r.height*.15)||p.y>r.bottom-Math.min(8,r.height*.15))return;
 if(p.lastTarget===target&&performance.now()-p.lastSwap<180)return;
 p.lastTarget=target;p.lastSwap=performance.now();animateReflow(p,target,j>i)
}
function startGhost(p){
 p.started=true;const r=p.source.getBoundingClientRect(),g=p.source.cloneNode(true);g.removeAttribute('id');g.querySelectorAll('[id]').forEach(x=>x.removeAttribute('id'));g.setAttribute('aria-hidden','true');g.inert=true;g.classList.add('drag-ghost');if(p.parent.classList.contains('library-list'))g.classList.add('ghost-list');g.style.width=r.width+'px';g.style.height=r.height+'px';document.body.appendChild(g);p.ghost=g;p.source.classList.add('drag-placeholder');document.body.classList.add('is-dragging');updateDrag(p,false);
 const tick=()=>{if(pointerDrag!==p)return;let speed=p.y<110?-Math.min(20,(110-p.y)/4):p.y>innerHeight-85?Math.min(20,(p.y-innerHeight+85)/4):0;if(speed){window.scrollBy(0,speed);updateDrag(p)}p.frame=requestAnimationFrame(tick)};p.frame=requestAnimationFrame(tick)
}
function finishDrag(cancel=false){
 const p=pointerDrag;if(!p)return;pointerDrag=null;cancelAnimationFrame(p.frame||0);
 if(!p.started){try{view.releasePointerCapture(p.pointer)}catch{}return}
 const dest=!cancel?hitDestination(p):null;
 const order=nodesIn(p).map(n=>nodeKey(n,p)),changed=order.join('\u0000')!==p.original.join('\u0000');
 const r=p.parent.getBoundingClientRect(),inside=p.x>=r.left-16&&p.x<=r.right+16&&p.y>=r.top-16&&p.y<=r.bottom+16;
 clearDrop(p);p.ghost.remove();p.source.classList.remove('drag-placeholder');document.body.classList.remove('is-dragging');try{view.releasePointerCapture(p.pointer)}catch{}
 if(cancel||state!==p.state){if(state===p.state)render();return}
 if(dest&&moveDeckTo(p.id,dest.id)){save();render();toast(dest.id?'폴더로 이동했습니다.':'홈으로 이동했습니다.');return}
 if(inside&&changed&&applyOrder(p.kind,order)){save()}render()
}
function initLibrary(){
 $('#folderForm').onsubmit=saveFolder;
 view.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;
 if(d.openFolder!==undefined)openFolder(d.openFolder);
 else if(d.renameFolder!==undefined)editFolder(d.renameFolder);
 else if(d.deleteFolder!==undefined)deleteFolder(d.deleteFolder);
 else if(d.resetDeck!==undefined)resetDeck(d.resetDeck);
 else if(d.deleteDeck!==undefined)deleteDeck(d.deleteDeck);
 else if(d.layout){state.library.layout=d.layout;save();render()}
 else if(d.act==='newFolder')editFolder();
 else return;
 e.stopImmediatePropagation()
 },true);
 view.addEventListener('pointerdown',e=>{const h=e.target.closest('[data-grip]');if(!h||h.disabled||e.button!==0||pointerDrag)return;const kind=h.dataset.grip,id=h.dataset.gripId;if(kind==='card'&&(tab!=='deck'||query)||kind!=='card'&&tab!=='home')return;
 const source=kind==='card'?h.closest('.cardrow'):h.closest('[data-order-kind]');if(!source)return;e.preventDefault();const r=source.getBoundingClientRect(),p={kind,id,pointer:e.pointerId,source,parent:source.parentElement,state,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,offsetX:e.clientX-r.left,offsetY:e.clientY-r.top,started:false};p.original=nodesIn(p).map(n=>nodeKey(n,p));pointerDrag=p;view.setPointerCapture?.(e.pointerId)});
 view.addEventListener('pointermove',e=>{const p=pointerDrag;if(!p||p.pointer!==e.pointerId)return;e.preventDefault();p.x=e.clientX;p.y=e.clientY;if(!p.started){if(Math.hypot(p.x-p.startX,p.y-p.startY)<4)return;startGhost(p)}updateDrag(p)});
 view.addEventListener('pointerup',e=>{const p=pointerDrag;if(!p||p.pointer!==e.pointerId)return;p.x=e.clientX;p.y=e.clientY;finishDrag()});
 view.addEventListener('pointercancel',()=>finishDrag(true));view.addEventListener('lostpointercapture',()=>{if(pointerDrag)finishDrag(true)});
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&pointerDrag){e.preventDefault();finishDrag(true)}});
}
