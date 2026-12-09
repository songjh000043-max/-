
let currentFolder='',folderEditId='',movingDeck='',pointerDrag=null;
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
function grip(kind,id,disabled=false){return '<button type="button" class="grip" data-grip="'+kind+'" data-grip-id="'+esc(id)+'" title="드래그해서 순서 변경" aria-label="드래그해서 순서 변경" '+(disabled?'disabled':'')+'>⠿</button>'}
function orderControls(kind,id,i,len){return '<div class="manual-controls">'+grip(kind,id,len<2)+'<button aria-label="위로 이동" data-order="'+kind+'" data-order-id="'+esc(id)+'" data-dir="-1" '+(!i?'disabled':'')+'>↑</button><button aria-label="아래로 이동" data-order="'+kind+'" data-order-id="'+esc(id)+'" data-dir="1" '+(i===len-1?'disabled':'')+'>↓</button></div>'}
function reorderItem(kind,id,target){
 if(id===target)return;
 if(kind==='card')return dragMove(id,target);
 if(state.library.sort!=='manual')return;
 const a=kind==='folder'?state.folders.map(f=>f.id):visibleDecks(),i=a.indexOf(id),j=a.indexOf(target);if(i<0||j<0)return;
 a.splice(j,0,a.splice(i,1)[0]);
 if(kind==='folder'){const lookup=new Map(state.folders.map(f=>[f.id,f]));state.folders=a.map(x=>lookup.get(x))}
 else{const set=new Set(a);let k=0;state.decks=state.decks.map(x=>set.has(x)?a[k++]:x)}
 save();render()
}
function stepOrder(kind,id,dir){const a=kind==='folder'?state.folders.map(f=>f.id):visibleDecks(),i=a.indexOf(id),j=i+dir;if(i>=0&&j>=0&&j<a.length)reorderItem(kind,id,a[j])}
function openFolder(id){if(id&&!folderById(id))return;currentFolder=id;session=null;show('home')}
function editFolder(id=''){folderEditId=id;const f=folderById(id);$('#folderTitle').textContent=f?'폴더 이름 변경':'새 폴더 만들기';$('#folderName').value=f?.name||'';$('#folderEditor').showModal();$('#folderName').focus()}
function saveFolder(e){e.preventDefault();const name=$('#folderName').value.trim();if(!name)return toast('폴더 이름을 입력하세요.');if(state.folders.some(f=>f.name===name&&f.id!==folderEditId))return toast('같은 이름의 폴더가 있습니다.');let f=folderById(folderEditId);if(f)f.name=name;else state.folders.push({id:uid(),name,createdAt:Date.now()});save();$('#folderEditor').close();render()}
function deleteFolder(id){const f=folderById(id);if(!f||!confirm('"'+f.name+'" 폴더를 삭제할까요? 안에 있는 덱은 삭제되지 않고 홈으로 이동합니다.'))return;state.deckMeta.forEach(m=>{if(m.folderId===id)m.folderId=''});state.folders=state.folders.filter(x=>x.id!==id);if(currentFolder===id)currentFolder='';save();show('home')}
function moveDeckDialog(name){if(!cats().includes(name))return;movingDeck=name;$('#moveDeckName').textContent=name;$('#moveFolderSelect').innerHTML='<option value="">홈 (폴더 없음)</option>'+state.folders.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.name)+'</option>').join('');$('#moveFolderSelect').value=deckFolder(name);$('#moveDeckDialog').showModal()}
function submitMove(e){e.preventDefault();let m=meta(movingDeck),to=$('#moveFolderSelect').value;if(!m||to&&!folderById(to))return;if(m.folderId!==to){m.folderId=to;save();render();toast('덱을 이동했습니다.')}$('#moveDeckDialog').close()}
function submitDeck(e){
 e.preventDefault();const name=$('#deckName').value.trim(),d=$('#deckEditor'),rename=d.dataset.mode==='rename';if(!name)return toast('덱 이름을 입력하세요.');if(cats().includes(name)&&(!rename||name!==activeDeck))return toast('이미 같은 이름의 덱이 있습니다.');
 if(rename){const old=activeDeck;state.decks=cats().map(x=>x===old?name:x);const m=meta(old);if(m)m.name=name;state.cards.forEach(c=>{if(c.category===old)c.category=name})}
 else{state.decks=[...cats(),name];state.deckMeta.push({name,folderId:folderById(currentFolder)?currentFolder:'',createdAt:Date.now()})}
 save();d.close();openDeck(name)
}
function deleteDeck(name=activeDeck){if(!cats().includes(name)||!confirm('"'+name+'" 덱과 카드, 학습 기록을 모두 삭제할까요?'))return;state.decks=cats().filter(x=>x!==name);state.deckMeta=state.deckMeta.filter(m=>m.name!==name);activeDeck='';tab='home';remove(state.cards.filter(c=>c.category===name).map(c=>c.id));show('home')}
function resetDeck(name=activeDeck){if(!cats().includes(name))return;const ids=new Set(state.cards.filter(c=>c.category===name).map(c=>c.id));if(!confirm('"'+name+'" 덱의 학습 기록만 초기화할까요? 카드는 그대로 유지됩니다.'))return;ids.forEach(id=>delete state.ratings[id]);state.events=state.events.filter(e=>!ids.has(e.id));session=null;save();render();toast('이 덱의 학습 기록을 초기화했습니다.')}
function deckTile(cat,i,len){const n=count(state.cards.filter(x=>x.category===cat)),a=esc(cat),manual=state.library.sort==='manual';return '<article class="deck library-tile" data-order-kind="deck" data-order-key="'+a+'"><div class="tile-top"><div class="row tile-tools"><button data-deck="'+a+'">덱 관리</button><button data-reset-deck="'+a+'" '+(n.total?'':'disabled')+'>덱 초기화</button><button class="danger" data-delete-deck="'+a+'">덱 삭제</button><button data-move-deck="'+a+'">폴더 이동</button></div>'+(manual?orderControls('deck',cat,i,len):'')+'</div><div class="tile-info"><div class="row"><span class="deckicon">▤</span><div style="min-width:0"><h3 class="tile-name">'+a+'</h3><p class="muted small">'+n.total+'장 · 암기 '+n.known+' · 오답 '+n.missed+'</p></div></div><div class="tile-progress"><div class="row between small muted"><span>암기율</span><b>'+pct(n)+'%</b></div><div class="bar"><i style="width:'+pct(n)+'%"></i></div></div></div><div class="study-buttons"><button class="primary" data-start="all" data-cat="'+a+'" '+(n.total?'':'disabled')+'>순서대로</button><button data-start="shuffle" data-cat="'+a+'" '+(n.total?'':'disabled')+'>랜덤</button><button data-start="missed" data-cat="'+a+'" '+(n.missed?'':'disabled')+'>오답 <span class="small">'+n.missed+'</span></button></div></article>'}
function folderTile(f,i,len){const id=esc(f.id),decks=cats().filter(x=>deckFolder(x)===f.id),total=state.cards.filter(c=>decks.includes(c.category)).length;return '<article class="deck folder-tile library-tile" data-order-kind="folder" data-order-key="'+id+'"><div class="tile-top"><div class="row tile-tools"><button data-rename-folder="'+id+'">이름 변경</button><button class="danger" data-delete-folder="'+id+'">폴더 삭제</button></div>'+(state.library.sort==='manual'?orderControls('folder',f.id,i,len):'')+'</div><button class="folder-open" data-open-folder="'+id+'"><span class="folder-icon" aria-hidden="true">📁</span><div><h3 class="tile-name">'+esc(f.name)+'</h3><p class="small muted">덱 '+decks.length+'개 · 카드 '+total+'장</p></div><span class="folder-arrow" aria-hidden="true">›</span></button></article>'}
function home(){if(!state.library)migrate(state);if(currentFolder&&!folderById(currentFolder))currentFolder='';const f=folderById(currentFolder),c=count(state.cards),today=state.events.filter(e=>new Date(e.time).toDateString()===new Date().toDateString()).length,folders=ordered(state.folders,x=>x.name,x=>x.createdAt),decks=ordered(visibleDecks(),x=>x,x=>meta(x)?.createdAt||0);
 view.innerHTML='<div class="row between hero"><div><div class="eyebrow">YOUR STUDY SPACE</div><h1>나의 학습 덱</h1><p class="muted">오늘 학습 '+today+'회</p></div><div class="row"><button class="primary" data-act="newDeck">＋ 덱 추가</button>'+(!f?'<button data-act="newFolder">＋ 폴더 추가</button>':'')+'</div></div><div class="stats">'+[['전체 카드',c.total],['암기 완료',c.known],['다시 볼 카드',c.missed]].map(x=>'<div class="stat"><span class="muted small">'+x[0]+'</span><strong>'+x[1]+'</strong></div>').join('')+'</div><div class="library-toolbar row between"><div class="row">'+(f?'<button data-open-folder="">← 홈</button><h2>📁 '+esc(f.name)+'</h2>':'<h2>내 라이브러리</h2>')+'</div><div class="row"><select id="librarySort" aria-label="정렬 방식"><option value="latest">최신순</option><option value="name">이름순</option><option value="manual">직접 정렬</option></select><div class="view-switch"><button data-layout="grid" aria-pressed="'+(state.library.layout==='grid')+'">▦ 박스</button><button data-layout="list" aria-pressed="'+(state.library.layout==='list')+'">☰ 목록</button></div></div></div>'+(state.library.sort==='manual'?'<p class="muted small library-hint">⠿ 손잡이를 드래그하거나 화살표로 순서를 변경하세요.</p>':'')+(!f&&folders.length?'<h3 class="section-heading">폴더</h3><div class="decks library-'+state.library.layout+'">'+folders.map((x,i)=>folderTile(x,i,folders.length)).join('')+'</div>':'')+'<h3 class="section-heading">'+(f?'폴더 안의 덱':'폴더 밖의 덱')+'</h3><div class="decks library-'+state.library.layout+'">'+(decks.map((x,i)=>deckTile(x,i,decks.length)).join('')||'<div class="panel empty muted">아직 덱이 없습니다. 덱을 추가하거나 다른 위치에서 이동하세요.</div>')+'</div>';
 $('#librarySort').value=state.library.sort;$('#librarySort').onchange=e=>{state.library.sort=e.target.value;save();render()}
}
function initLibrary(){
 $('#folderForm').onsubmit=saveFolder;$('#moveDeckForm').onsubmit=submitMove;
 view.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;
 if(d.openFolder!==undefined)openFolder(d.openFolder);
 else if(d.renameFolder!==undefined)editFolder(d.renameFolder);
 else if(d.deleteFolder!==undefined)deleteFolder(d.deleteFolder);
 else if(d.moveDeck!==undefined)moveDeckDialog(d.moveDeck);
 else if(d.resetDeck!==undefined)resetDeck(d.resetDeck);
 else if(d.deleteDeck!==undefined)deleteDeck(d.deleteDeck);
 else if(d.layout){state.library.layout=d.layout;save();render()}
 else if(d.order)stepOrder(d.order,d.orderId,Number(d.dir));
 else if(d.act==='newFolder')editFolder();
 else return;
 e.stopImmediatePropagation()
 },true);
 view.addEventListener('pointerdown',e=>{const h=e.target.closest('[data-grip]');if(!h||h.disabled||e.button!==0)return;const kind=h.dataset.grip,id=h.dataset.gripId;if(kind==='card'&&(tab!=='deck'||query)||kind!=='card'&&(tab!=='home'||state.library.sort!=='manual'))return;e.preventDefault();pointerDrag={kind,id,pointer:e.pointerId,h,target:null};h.setPointerCapture?.(e.pointerId);h.classList.add('dragging')});
 function findDrop(e,p){const el=document.elementFromPoint(e.clientX,e.clientY);return p.kind==='card'?el?.closest('.cardrow'):el?.closest('[data-order-kind="'+p.kind+'"]')}
 view.addEventListener('pointermove',e=>{const p=pointerDrag;if(!p||p.pointer!==e.pointerId)return;e.preventDefault();if(e.clientY<85)window.scrollBy(0,-18);else if(e.clientY>window.innerHeight-55)window.scrollBy(0,18);const target=findDrop(e,p);document.querySelectorAll('.dragover').forEach(x=>x.classList.remove('dragover'));p.target=target;if(target)target.classList.add('dragover')});
 function end(e,cancel){const p=pointerDrag;if(!p||p.pointer!==e.pointerId)return;pointerDrag=null;const target=cancel?null:findDrop(e,p);p.h.classList.remove('dragging');document.querySelectorAll('.dragover').forEach(x=>x.classList.remove('dragover'));if(target){const id=p.kind==='card'?target.dataset.card:target.dataset.orderKey;reorderItem(p.kind,p.id,id)}}
 view.addEventListener('pointerup',e=>end(e,false));view.addEventListener('pointercancel',e=>end(e,true));
}
