
/* Daily Cards 2.0: pure model, no network or UI dependencies. */
export const VERSION=2;
export const DEFAULT_FOLDER_COLOR='#FFCA47',DEFAULT_DECK_COLOR='#70D629';
export const TYPES=['basic','image','mcq','text','cloze','occlusion'];
export const PALETTE=['#FFCA47','#FF9D42','#FF647C','#FF9DD7','#B591FA','#53A7F5','#32C7DF','#70D629','#A8E85D','#8793A5','#D5A479','#526D9A'];
export const id=()=>crypto.randomUUID();
// A copy of plain library data (objects, lists, words, numbers). The browser's own structuredClone took 13ms for 5,000 cards and 12,000 records, this 1.4ms, and every change of the
// library makes one (2026-12-28 렉). Anything that is not plain data (a file, a date) still goes through structuredClone.
export function clone(v){if(v===null||typeof v!=='object')return v;if(Array.isArray(v)){const n=v.length,o=new Array(n);for(let i=0;i<n;i++)o[i]=clone(v[i]);return o}
 const p=Object.getPrototypeOf(v);if(p!==Object.prototype)return structuredClone(v);const o={...v};for(const k in o){const x=o[k];if(x!==null&&typeof x==='object')o[k]=clone(x)}return o}
const arr=x=>Array.isArray(x)?x:[];
export const normalizeText=x=>String(x??'').normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('ko');
// 'none' = 색상 없음 (the default for new folders/decks since 2026-12-11); colorCss turns it into the neutral line colour for display.
export const NO_COLOR='none';
export const color=(v,fallback)=>v===NO_COLOR?NO_COLOR:/^#[0-9a-f]{6}$/i.test(v||'')?v.toUpperCase():fallback;
export const colorCss=(v,fallback,none='var(--line)')=>{const c=color(v,fallback);return c===NO_COLOR?none:c};
const unique=(a,label)=>{const s=new Set();for(const x of a){if(typeof x.id!=='string'||!x.id||s.has(x.id))throw Error(label+' ID 오류');s.add(x.id)}return s};
export function empty(){return{schema:2,folders:[],decks:[],cards:[],ratings:{},events:[],trash:[],media:{},settings:{sort:'manual',layout:'grid',theme:'system',autoGrade:true,shuffleChoices:true,gradingIndividual:true}}}
export async function hash(value){const bytes=typeof value==='string'?new TextEncoder().encode(value):value;return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
// Pictures, and since 2026-12-16 also sound and video files (user '문제 동영상이랑 음원'): all live in s.media as {data:dataURL} under the same refs.
export const MEDIA_DATA=/^data:(?:image\/(?:png|jpeg|gif|webp)|audio\/[a-z0-9.+-]+|video\/[a-z0-9.+-]+)(?:;[a-z0-9-]+=[^;,]+)*;base64,/i;
export const isDataMedia=v=>typeof v==='string'&&/^data:(?:image|audio|video)\//i.test(v);
export async function attachMedia(s,data){if(typeof data!=='string'||!MEDIA_DATA.test(data))throw Error('지원하지 않는 사진·음원·동영상 형식');const key=await hash(data);putMedia(s,key,data);return key}
// a photo taken into a library: its data stays with the library until it is stored (a {cold:true} entry — photos.mjs — gets it too)
export function putMedia(s,key,data){if(typeof s.media[key]?.data!=='string')s.media[key]={data}}
// optionMedia: optional photos per MCQ choice, aligned with options ([[ref…],[]…]).
// optionNotes: optional short explanation per MCQ choice, aligned with options (['…','',…]); shown under each choice once answered.
export function optionNotesFor(c,n){const src=Array.isArray(c?.optionNotes)?c.optionNotes:[];const out=Array.from({length:n??arr(c?.options).length},(_,i)=>String(src[i]??'').trim());return out.some(Boolean)?out:null}
export const isLink=ref=>typeof ref==='string'&&/^https?:\/\//i.test(ref);
// 가림 칸 on a card's question photos (masks.mjs): boxes with a kind. A 사진 가리기 card's masks have none and work as before. i: only those of that photo.
export function photoMasks(c,i=null){return c&&c.type!=='occlusion'?arr(c.masks).filter(m=>(m?.kind==='ask'||m?.kind==='hide')&&(i===null||(m.i||0)===i)):[]}
export function cardRefs(c){return [...arr(c.frontMedia),...arr(c.backMedia),...arr(c.originalMedia),...arr(c.optionMedia).flatMap(x=>arr(x))].filter(x=>typeof x==='string')}
export async function migrateLegacy(old){
 // photos are kept as they are (2026-12-22: copying ~54MB of photo text each time the saved copy was opened left two copies in an iPhone's memory)
 if(old?.schema===2){const {media,...rest}=old,c=clone(rest),s={};for(const k of Object.keys(old))s[k]=k!=='media'?c[k]:media&&typeof media==='object'&&!Array.isArray(media)?Object.fromEntries(Object.entries(media).map(([h,v])=>[h,v&&typeof v==='object'?{...v}:v])):clone(media);validate(s);return s}
 if(!old||!Array.isArray(old.cards))throw Error('지원하지 않는 이전 데이터 형식');
 const s=empty(),names=[...new Set([...arr(old.decks),...old.cards.map(c=>c.category)])],map=new Map();
 for(const f of arr(old.folders)){if(typeof f?.id!=='string'||!f.id||typeof f.name!=='string')throw Error('폴더 정보 손상');s.folders.push({id:f.id,name:f.name,parentId:null,color:DEFAULT_FOLDER_COLOR,createdAt:f.createdAt||0,star:false})}
 const fids=unique(s.folders,'폴더');
 for(const [i,name] of names.entries()){
  if(typeof name!=='string'||!name.trim())throw Error('이전 덱 이름 오류');
  const m=arr(old.deckMeta).find(x=>x?.name===name),did='legacy-deck-'+i+'-'+(await hash(name)).slice(0,16);
  map.set(name,did);s.decks.push({id:did,name,folderId:fids.has(m?.folderId)?m.folderId:null,color:DEFAULT_DECK_COLOR,createdAt:m?.createdAt||0,star:false})
 }
 for(const c of old.cards){
  if(typeof c?.id!=='string'||!c.id)throw Error('이전 카드 ID 오류');
  const d={...clone(c),deckId:map.get(c.category),type:TYPES.includes(c.type)?c.type:'basic',star:!!c.star,frontMedia:[],backMedia:[]};
  delete d.category;
  for(const [oldKey,newKey] of [['frontImage','frontMedia'],['backImage','backMedia']]){
   const x=d[oldKey];if(typeof x==='string'&&x){if(isDataMedia(x))d[newKey].push(await attachMedia(s,x));else d[newKey].push(x)}
   delete d[oldKey]
  }
  s.cards.push(d)
 }
 s.ratings=clone(old.ratings||{});s.events=clone(arr(old.events));
 s.settings.sort=['manual','name','latest'].includes(old.library?.sort)?old.library.sort:'manual';s.settings.layout=old.library?.layout==='list'?'list':'grid';
 validate(s);return s
}
export function validate(s){
 if(s.schema!==2||!s.settings||!s.media||typeof s.media!=='object'||!s.ratings||!Array.isArray(s.events)||!Array.isArray(s.trash))throw Error('데이터 구조 오류');
 for(const k of ['folders','decks','cards'])if(!Array.isArray(s[k]))throw Error(k+' 누락');
 const fids=unique(s.folders,'폴더'),dids=unique(s.decks,'덱'),cids=unique(s.cards,'카드');
 for(const f of s.folders){if(typeof f.name!=='string'||!f.name.trim()||f.parentId!==null&&!fids.has(f.parentId))throw Error('폴더 위치 오류');let p=f.parentId,seen=new Set([f.id]);while(p!==null){if(seen.has(p))throw Error('폴더 순환 오류');seen.add(p);p=s.folders.find(x=>x.id===p).parentId}}
 for(const d of s.decks)if(typeof d.name!=='string'||!d.name.trim()||d.folderId!==null&&!fids.has(d.folderId))throw Error('덱 위치 오류');
 for(const c of s.cards){if(!dids.has(c.deckId)||!TYPES.includes(c.type))throw Error('카드 소속/유형 오류')}for(const c of [...s.cards,...s.trash.flatMap(e=>arr(e.cards).map(r=>r.item))])for(const ref of cardRefs(c))if(!/^https?:\/\//i.test(ref)&&!Object.hasOwn(s.media,ref))throw Error('이미지 누락: '+ref);
 unique(s.trash,'휴지통');
 // Historical orphan ratings/events from v1 are preserved, not silently dropped.
 return {folders:fids.size,decks:dids.size,cards:cids.size}
}
// A card by its id without walking the whole library (2026-12-27 렉): drawing one study card looked up every card of the deck that way — a deck of 800 among 5,000 took 42 of the 54ms
// of each press. The places are remembered per list and checked on every use; a list changed since is walked once and remembered again.
const places=new WeakMap();
export function cardById(state,cid){const list=state.cards,hit=k=>k!==undefined&&list[k]?.id===cid?list[k]:null;let m=places.get(list);const c=m&&hit(m.get(cid));if(c)return c;if(m&&m.size===list.length&&!m.has(cid)&&m.last===list.at(-1)?.id)return undefined;
 m=new Map(list.map((x,k)=>[x.id,k]));m.last=list.at(-1)?.id;places.set(list,m);return hit(m.get(cid))||undefined}
// The cards of each deck, sorted out once for everything drawn in one go: 홈 went through all 5,000 cards several times for every deck tile. Forgotten as soon as that piece of work ends,
// so a library changed in place is never answered from an old count.
let sorted=null;
export function cardsOf(s,deckId){if(!sorted||sorted.list!==s.cards||sorted.n!==s.cards.length){const by=new Map();for(const c of s.cards){const a=by.get(c.deckId);a?a.push(c):by.set(c.deckId,[c])}sorted={list:s.cards,n:s.cards.length,by};queueMicrotask(()=>{sorted=null})}return sorted.by.get(deckId)||[]}
export function folderPath(s,folderId){const result=[],seen=new Set();while(folderId!=null){const f=s.folders.find(x=>x.id===folderId);if(!f||seen.has(f.id))break;seen.add(f.id);result.unshift(f);folderId=f.parentId}return result}
export function descendants(s,root){const result=new Set([root]);let changed=true;while(changed){changed=false;for(const f of s.folders)if(result.has(f.parentId)&&!result.has(f.id)){result.add(f.id);changed=true}}return result}
// Collect cards once, including all descendants of selected folders.
export function selectedLibraryCardIds(s,selection){
 const folders=new Set(),decks=new Set();
 for(const x of selection){
  if(x.kind==='folder'&&s.folders.some(f=>f.id===x.id))for(const id of descendants(s,x.id))folders.add(id);
  else if(x.kind==='deck')decks.add(x.id);
 }
 for(const d of s.decks)if(folders.has(d.folderId))decks.add(d.id);
 return s.cards.filter(c=>decks.has(c.deckId)).map(c=>c.id);
}
export function uniqueName(s,kind,name,parent,except=''){let a=kind==='folder'?s.folders.filter(x=>x.parentId===parent):s.decks.filter(x=>x.folderId===parent);const own=except&&a.find(x=>x.id===except);if(own)a=a.filter(x=>!!x.shared===!!own.shared); /* 홈 and 공유 드라이브 share one top level but not one list */let base=String(name).trim();if(!base)throw Error('이름을 입력하세요.');let n=base,i=2;while(a.some(x=>x.id!==except&&x.name===n))n=base+' '+i++;return n}
export function createFolder(s,name,parentId=null,c=NO_COLOR){if(parentId!==null&&!s.folders.some(x=>x.id===parentId))throw Error('상위 폴더 없음');const f={id:id(),name:uniqueName(s,'folder',name,parentId),parentId,color:color(c,DEFAULT_FOLDER_COLOR),createdAt:Date.now(),star:false};s.folders.push(f);return f}
// New decks always start here: 개별 채점(누르면 바로 채점·해설 — user 2026-12-11), no choice shuffling, no random order. Existing decks keep their own settings.
export const NEW_DECK_STUDY=Object.freeze({random:false,gradingMode:'individual',shuffleChoices:false});
export function createDeck(s,name,folderId=null,c=NO_COLOR){if(folderId!==null&&!s.folders.some(x=>x.id===folderId))throw Error('폴더 없음');const d={id:id(),name:uniqueName(s,'deck',name,folderId),folderId,color:color(c,DEFAULT_DECK_COLOR),createdAt:Date.now(),star:false,studySettings:{...NEW_DECK_STUDY}};s.decks.push(d);return d}
export function move(s,kind,itemId,to){
 if(to!==null&&!s.folders.some(f=>f.id===to))throw Error('대상 폴더 없음');
 const item=(kind==='folder'?s.folders:s.decks).find(x=>x.id===itemId);if(!item)throw Error('자료 없음');
 if(kind==='folder'){if(descendants(s,itemId).has(to))throw Error('폴더를 자기 안으로는 옮길 수 없어요.');item.name=uniqueName(s,kind,item.name,to,item.id);item.parentId=to}
 else{item.name=uniqueName(s,kind,item.name,to,item.id);item.folderId=to}
 return item
}
// Group existing sibling decks without copying or changing any card, deck ID or session.
export function groupDecks(s,parent,ids,name,c=NO_COLOR){
 const wanted=new Set(ids),decks=s.decks.filter(d=>wanted.has(d.id)&&d.folderId===parent);
 if(!wanted.size||decks.length!==wanted.size)throw Error('현재 위치의 덱을 선택하세요.');
 const folder=createFolder(s,name,parent,c);
 for(const d of decks)d.folderId=folder.id;
 return folder
}
export function sortLibrary(s,parent,mode,side=null){if(!['name','latest'].includes(mode))return;for(const [kind,a,field] of [['folder',s.folders,'parentId'],['deck',s.decks,'folderId']]){for(const sh of side===null?[false,true]:[side]){const items=a.filter(x=>x[field]===parent&&!!x.shared===sh);if(!items.length)continue;items.sort(mode==='name'?(a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true}):(a,b)=>(b.createdAt||0)-(a.createdAt||0));reorder(s,kind,items.map(x=>x.id),parent)}}s.settings.sort='manual'}
export function deckStarred(s,id){const a=cardsOf(s,id);return a.length>0&&a.every(c=>c.star)}
export function setFavorite(s,kind,id,value){if(kind==='deck'){const d=s.decks.find(x=>x.id===id);if(!d)return;const a=s.cards.filter(c=>c.deckId===id);const v=value??!deckStarred(s,id);for(const c of a)c.star=v;d.star=false;return}const x=(kind==='folder'?s.folders:s.cards).find(x=>x.id===id);if(x)x.star=value??!x.star}
// One-time (2026-12-11, user: '개별 채점이 기본으로 선택돼있어야'): every existing deck switches to 개별 once; a deck set to 일괄 afterwards keeps it.
export function gradingIndividualPending(s){return !s.settings?.gradingIndividual}
export function normalizeLibrary(s){if(gradingIndividualPending(s)){for(const d of s.decks)d.studySettings={...(d.studySettings||{}),gradingMode:'individual'};s.settings.gradingIndividual=true}const old=s.settings.sort;if(['name','latest'].includes(old)){for(const p of [null,...s.folders.map(f=>f.id)])sortLibrary(s,p,old)}for(const d of s.decks.filter(d=>d.star)){setFavorite(s,'deck',d.id,true)}return s}
// 홈 맨 위에는 공유 드라이브 항목과 내 항목이 같은 부모(null)에 섞여 있지만 화면은 따로 보여 줌 → 끌어 놓은 쪽(공유/내 것)끼리만 순서를 바꿈 (2026-12-14: 즐겨찾기로 만든 덱을 옮기면 '잘못된 순서').
export function reorder(s,kind,ids,parent){const a=kind==='folder'?s.folders:kind==='deck'?s.decks:s.cards;const sh=!!a.find(x=>x.id===ids[0])?.shared;const belongs=x=>(kind==='folder'?x.parentId===parent:kind==='deck'?x.folderId===parent:x.deckId===parent)&&!!x.shared===sh;const old=a.filter(belongs),m=new Map(old.map(x=>[x.id,x]));if(ids.length!==old.length||new Set(ids).size!==ids.length||ids.some(x=>!m.has(x)))throw Error('잘못된 순서');let i=0;const next=a.map(x=>belongs(x)?m.get(ids[i++]):x);s[kind==='folder'?'folders':kind==='deck'?'decks':'cards']=next}
export function trashItems(s,selection){
 const fs=new Set(),ds=new Set(),cs=new Set();for(const x of selection){if(x.kind==='folder'&&s.folders.some(f=>f.id===x.id))for(const f of descendants(s,x.id))fs.add(f);else if(x.kind==='deck'&&s.decks.some(d=>d.id===x.id))ds.add(x.id);else if(x.kind==='card'&&s.cards.some(c=>c.id===x.id))cs.add(x.id)}
 for(const d of s.decks)if(fs.has(d.folderId))ds.add(d.id);for(const c of s.cards)if(ds.has(c.deckId))cs.add(c.id);
 if(!fs.size&&!ds.size&&!cs.size)throw Error('선택한 자료가 없어요.');
 const take=(a,ids)=>a.map((x,index)=>({item:clone(x),index})).filter(x=>ids.has(x.item.id));
 // after: the card just before it in the same deck ('' = it was first), so restore puts it back in the same spot
 const lastIn={},nIn={},cardsTaken=s.cards.map((c,index)=>{nIn[c.deckId]=(nIn[c.deckId]||0)+1;const r=cs.has(c.id)?{item:clone(c),index,after:lastIn[c.deckId]??'',pos:nIn[c.deckId]}:null;lastIn[c.deckId]=c.id;return r}).filter(Boolean);// pos: 1-based place in its deck, shown in the trash
 const entry={id:id(),deletedAt:Date.now(),selection:clone(selection),folders:take(s.folders,fs),decks:take(s.decks,ds),cards:cardsTaken,ratings:Object.fromEntries(Object.entries(s.ratings).filter(([k])=>cs.has(k))),events:s.events.filter(e=>cs.has(e.id))};
 s.folders=s.folders.filter(x=>!fs.has(x.id));s.decks=s.decks.filter(x=>!ds.has(x.id));s.cards=s.cards.filter(x=>!cs.has(x.id));for(const c of cs)delete s.ratings[c];s.events=s.events.filter(e=>!cs.has(e.id));s.trash.unshift(entry);return entry
}
export function restore(s,entryId){
 const e=s.trash.find(x=>x.id===entryId);if(!e)throw Error('휴지통 항목 없음');
 const ids=new Set([...s.folders,...s.decks,...s.cards].map(x=>x.id));for(const r of [...e.folders,...e.decks,...e.cards])if(ids.has(r.item.id))throw Error('복구할 자료가 이미 있어요.');
 const fids=new Set([...s.folders.map(x=>x.id),...e.folders.map(r=>r.item.id)]),dids=new Set([...s.decks.map(x=>x.id),...e.decks.map(r=>r.item.id)]);
 const insert=(a,item,i)=>a.splice(Math.max(0,Math.min(i,a.length)),0,item);
 for(const r of [...e.folders].sort((a,b)=>a.index-b.index)){const f=clone(r.item);if(!fids.has(f.parentId))f.parentId=null;f.name=uniqueName(s,'folder',f.name,f.parentId);insert(s.folders,f,r.index)}
 for(const r of [...e.decks].sort((a,b)=>a.index-b.index)){const d=clone(r.item);if(!fids.has(d.folderId))d.folderId=null;d.name=uniqueName(s,'deck',d.name,d.folderId);insert(s.decks,d,r.index)}
 let recovery=null;const back=[];for(const r of [...e.cards].sort((a,b)=>a.index-b.index)){const c=clone(r.item);if(!dids.has(c.deckId)){recovery??=createDeck(s,'복구된 카드');c.deckId=recovery.id}
  // Back to its old spot in its deck: right after the card that preceded it, or first in the deck; older entries use the saved index.
  let at=r.index;if(c.deckId===r.item.deckId&&typeof r.after==='string'){if(r.after){const k=s.cards.findIndex(x=>x.id===r.after&&x.deckId===c.deckId);if(k>=0)at=k+1}else{const k=s.cards.findIndex(x=>x.deckId===c.deckId);if(k>=0)at=k}}
  insert(s.cards,c,at);back.push(c)}
 Object.assign(s.ratings,e.ratings);s.events.push(...e.events);
 // A saved study session of that deck gets the card back too (it was taken out when the card was deleted), at the matching place.
 for(const c of back){const se=s.settings.sessions?.[c.deckId];if(!se||!Array.isArray(se.ids)||se.ids.includes(c.id))continue;const order=s.cards.filter(x=>x.deckId===c.deckId).map(x=>x.id),pos=order.indexOf(c.id),inSession=new Set(se.ids);let at=se.ids.length;for(let k=pos-1;k>=0;k--)if(inSession.has(order[k])){at=se.ids.indexOf(order[k])+1;break}if(at===se.ids.length)for(let k=pos+1;k<order.length;k++)if(inSession.has(order[k])){at=se.ids.indexOf(order[k]);break}const i=Number.isInteger(se.i)?se.i:0;se.ids.splice(at,0,c.id);if(at<i)se.i=i+1;else if(se.complete)se.complete=false}
s.trash=s.trash.filter(x=>x.id!==entryId);validate(s);return e
}
// Some of what one deletion took (2026-12-28 사용자 '덩어리로 밖에 복구가 안돼'): whole decks and single cards. A card whose deck was deleted with it brings that deck back —
// same name, colour and settings — holding only the picked cards; the others stay in the trash and find their places in it later. → {rest: the id of what is left ('' = nothing), home: a deck whose folder is still in the trash}
export function restorePart(s,entryId,{decks=[],cards=[]}={}){
 const e=s.trash.find(x=>x.id===entryId);if(!e)throw Error('휴지통 항목 없음');const whole=new Set(decks),ds=new Set(decks),cs=new Set(cards),live=new Set(s.decks.map(d=>d.id)),own=new Set(e.decks.map(r=>r.item.id));
 for(const r of e.cards){if(whole.has(r.item.deckId))cs.add(r.item.id);if(cs.has(r.item.id)&&!live.has(r.item.deckId)&&own.has(r.item.deckId))ds.add(r.item.deckId)}
 const split=(a,set)=>[a.filter(r=>set.has(r.item.id)),a.filter(r=>!set.has(r.item.id))],[d1,d2]=split(e.decks,ds),[c1,c2]=split(e.cards,cs);if(!d1.length&&!c1.length)throw Error('복구할 덱이나 카드를 고르세요.');if(!d2.length&&!c2.length){restore(s,entryId);return{rest:'',home:false}}
 const back=new Map(e.cards.map(r=>[r.item.id,r.after])),here=new Set(s.cards.map(c=>c.id)),near=r=>{let k=r.after,n=0;while(k&&!cs.has(k)&&!here.has(k)&&back.has(k)&&n++<e.cards.length)k=back.get(k);return typeof k==='string'?{...r,after:k}:r}; // the card before it may still be in the trash: the nearest one that is there
 const only=set=>({ratings:Object.fromEntries(Object.entries(e.ratings||{}).filter(([k])=>set.has(k))),events:(e.events||[]).filter(x=>set.has(x.id))}),part={...e,id:id(),folders:[],decks:d1,cards:c1.map(near),...only(cs)},rest={...e,id:id(),decks:d2,cards:c2,...only(new Set(c2.map(r=>r.item.id)))}; // what is left is a new entry: two devices merge it as one gone and one added
 s.trash.splice(s.trash.indexOf(e),1,part,rest);const home=d1.some(r=>e.folders.some(f=>f.item.id===r.item.folderId)&&!s.folders.some(f=>f.id===r.item.folderId));restore(s,part.id);return{rest:rest.id,home}}
// Where trashed cards came from, per deck: [{deckId,name,gone,positions:[{pos,approx}]}]. pos is the 1-based place in the deck at deletion
// (older entries without it: the place restore would put it back now, marked approx).
// A choice label that is only a number/marker (①, 1, 1., (1), A, 사진 3): next to a photo it would just repeat the choice number.
export const choiceMarkerOnly=t=>/^\s*(?:사진\s*\d+|[\u2460-\u2473\u24f5-\u24fe\u2776-\u277f]|\(?\d{1,2}[.)]?|\(?[A-Ea-e][.)]?)\s*$/.test(String(t||''));
export function trashOrigins(s,e){
 const groups=new Map(),inEntry=new Map((e.decks||[]).map(r=>[r.item.id,r.item]));
 for(const r of [...(e.cards||[])].sort((a,b)=>a.index-b.index)){const did=r.item.deckId;if(!groups.has(did)){const d=s.decks.find(x=>x.id===did)||inEntry.get(did);groups.set(did,{deckId:did,name:d?.name||'삭제된 덱',gone:!d,positions:[]})}
  let pos=Number.isInteger(r.pos)?r.pos:null,approx=false;
  if(pos===null){approx=true;const order=s.cards.filter(x=>x.deckId===did);const k=r.after?order.findIndex(x=>x.id===r.after):-1;pos=k>=0?k+2:r.after===''?1:s.cards.slice(0,r.index).filter(x=>x.deckId===did).length+1}
  groups.get(did).positions.push({pos,approx})}
 return [...groups.values()]
}
export function collectMedia(s){const used=new Set([...s.cards,...s.trash.flatMap(e=>e.cards.map(r=>r.item))].flatMap(cardRefs));for(const k of Object.keys(s.media))if(!used.has(k))delete s.media[k]}
export function purge(s,ids){const set=new Set(ids);s.trash=s.trash.filter(e=>!set.has(e.id));collectMedia(s)}
export function duplicate(s,kind,itemId){
 const item=(kind==='folder'?s.folders:kind==='deck'?s.decks:s.cards).find(x=>x.id===itemId);if(!item)throw Error('자료 없음');
 const copyCard=(c,deckId)=>{let n={...clone(c),id:id(),deckId,star:false};s.cards.push(n);return n};
 const copyDeck=(d,folderId,root)=>{let n={...clone(d),id:id(),folderId,name:uniqueName(s,'deck',d.name+(root?' - 사본':''),folderId),createdAt:Date.now(),star:false};delete n.sourceId; /* a copy is not the thing that was published */s.decks.push(n);for(const c of s.cards.filter(c=>c.deckId===d.id))copyCard(c,n.id);return n};
 const copyFolder=(f,parentId,root)=>{let n={...clone(f),id:id(),parentId,name:uniqueName(s,'folder',f.name+(root?' - 사본':''),parentId),createdAt:Date.now(),star:false};delete n.sourceId;s.folders.push(n);for(const d of s.decks.filter(x=>x.folderId===f.id))copyDeck(d,n.id,false);for(const child of s.folders.filter(x=>x.parentId===f.id&&x.id!==n.id))copyFolder(child,n.id,false);return n};
 return kind==='folder'?copyFolder(item,item.parentId,true):kind==='deck'?copyDeck(item,item.folderId,true):copyCard(item,item.deckId)
}
// Every deck inside a folder (sub-folders too): study records cleared, cards kept. Returns the backup for undo.
// The missed answers stay written down: 오답 통계 counts them over every round of the deck (misses.mjs, 2026-12-28). What a card is now (ratings) never comes from them.
export function folderDecks(s,folderId){const ids=descendants(s,folderId);return s.decks.filter(d=>ids.has(d.folderId))}
export function resetFolder(s,folderId){const out={ratings:{},events:[]};for(const d of folderDecks(s,folderId)){const b=resetDeck(s,d.id);Object.assign(out.ratings,b.ratings);out.events.push(...b.events)}return out}
export function resetDeck(s,deckId){if(s.settings.sessions)delete s.settings.sessions[deckId];const ids=new Set(s.cards.filter(c=>c.deckId===deckId).map(c=>c.id)),backup={ratings:Object.fromEntries(Object.entries(s.ratings).filter(([k])=>ids.has(k))),events:s.events.filter(e=>ids.has(e.id)&&e.rating!=='missed')};for(const k of ids)delete s.ratings[k];s.events=s.events.filter(e=>!ids.has(e.id)||e.rating==='missed');return backup}
// 오답 통계 → 횟수 지우기: → what was taken away, for 실행 취소. What each card is now stays.
export function clearMisses(s,deckId){const ids=new Set(s.cards.filter(c=>c.deckId===deckId).map(c=>c.id)),gone=e=>ids.has(e.id)&&e.rating==='missed',out=s.events.filter(gone);s.events=s.events.filter(e=>!gone(e));return out}
// Stored indices are zero-based; old cards still carry a single correctIndex.
export function answerIndices(c){
 if(typeof c.correctNumbers==='string'){const input=c.correctNumbers.trim();if(!/^\d+(?:[\s,，]+\d+)*$/.test(input))return [];return input.split(/[\s,，]+/).map(x=>Number(x)-1)}
 return Array.isArray(c.correctIndices)?[...c.correctIndices]:[c.correctIndex??0]
}
export function validAnswers(c){const a=answerIndices(c);return a.length>0&&new Set(a).size===a.length&&a.every(i=>Number.isInteger(i)&&i>=0&&i<arr(c.options).length)}
export function answerNumbers(c){return typeof c.correctNumbers==='string'?c.correctNumbers:answerIndices(c).map(i=>i+1).join(', ')}
export function answerText(c){return answerIndices(c).map(i=>c.options?.[i]??'').join(' / ')}
// Typed answers: spaces don't matter, and a right answer written 'A (B)' is also right as just A or just B. A bracket without a letter or
// number — 'HBsAg (+)' — is part of the answer, not another name for it.
const answerKey=x=>normalizeText(x).replace(/\s+/gu,'');
export function sameAnswer(right,given){const g=answerKey(given),whole=answerKey(right);if(!g||!whole)return false;if(g===whole)return true;const m=/^([^()]+)\(([^()]+)\)$/u.exec(whole);return !!m&&/[\p{L}\p{N}]/u.test(m[2])&&(g===m[1]||g===m[2])}
// Several answers typed in any order, with , / · ; or line breaks (or nothing) between them: '가, 다' was right but '다, 가' and '가,다' were not (주관식으로 on a multi-answer card).
const SEP=/[,，、;\/·]+/gu,partKeys=x=>{const w=answerKey(x),m=/^([^()]+)\(([^()]+)\)$/u.exec(w);return [w,...(m&&/[\p{L}\p{N}]/u.test(m[2])?[m[1],m[2]]:[])].map(k=>k.replace(SEP,'')).filter(Boolean)};
export function sameAnswers(parts,given){const g=answerKey(given).replace(SEP,''),keys=arr(parts).map(partKeys),used=new Set();if(!g||!keys.length||keys.some(k=>!k.length))return false;
 const go=rest=>{if(used.size===keys.length)return !rest;for(let i=0;i<keys.length;i++){if(used.has(i))continue;used.add(i);for(const k of keys[i])if(rest.startsWith(k)&&go(rest.slice(k.length)))return true;used.delete(i)}return false};return go(g)}
export function grade(c,answer){if(c.type==='mcq'){const expected=answerIndices(c),selected=Array.isArray(answer)?answer:[answer];return validAnswers(c)&&selected.length===expected.length&&new Set(selected).size===selected.length&&selected.every(i=>Number.isInteger(i)&&expected.includes(i))}if(['text','image'].includes(c.type))return (arr(c.answerParts).length>1&&sameAnswers(c.answerParts,answer))||[c.back,...arr(c.accepted)].flatMap(x=>String(x??'').split(/\r?\n/)).some(a=>sameAnswer(a,answer));return null}
// 카드 랜덤 순서 (user 2026-12-18 '골고루 잘 안 섞이는 느낌', 2026-12-27 '정답이 같거나 주제가 비슷한 것들은 근처에서 안 나오게'): a uniform shuffle
// leaves cards of one answer, one photo page or one topic side by side by chance. What cards have in common is read off them (mixTraits);
// the order starts as a plain shuffle, then cards sitting too near one like them trade places with random others while that helps.
// `pos(x)` = deck position (deck neighbours are kept apart too); `card(x)` = the card itself; `after` = what was just shown before these.
const MIX_STOP=new Set('the and for with from that this which what are not of in to view views anterior posterior lateral medial superior inferior anatomy 다음 중 것은 것을 무엇 무엇인가 옳은 옳지 않은 해당하는 들어갈 구조는 이름은 대한 설명 있는 없는'.split(' '));
const mixWords=t=>[...new Set((normalizeText(t).toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).map(w=>/^[가-힣]{3,}$/u.test(w)?w.replace(/(?:에서|으로|[은는이가을를의에와과로도])$/u,''):w))].filter(w=>(/[가-힣]/u.test(w)?w.length>1:w.length>3)&&!/^\d+$/.test(w)&&!MIX_STOP.has(w));
const mixKey=t=>normalizeText(t).toLowerCase().replace(/\([^()]*\)/gu,'').replace(/\s+/gu,'')||normalizeText(t).toLowerCase().replace(/\s+/gu,'');
export function mixTraits(c){const out=[],add=(kind,key,w)=>{if(key)out.push([kind+':'+key,w])};if(!c)return out;
 const front=String(c.front||''),blanks=[...front.matchAll(/\{\{(?:c\d+::)?(.*?)(?:::.*?)?\}\}/gsu)].map(m=>m[1]),answers=c.type==='mcq'?answerIndices(c).map(i=>arr(c.options)[i]):c.type==='cloze'?blanks:arr(c.answerParts).length>1?arr(c.answerParts):[c.back];
 for(const k of new Set(answers.map(v=>mixKey(v??''))))add('a',k,10); // the same answer
 for(const m of arr(c.frontMedia))add('p',String(m),6); // the same photo
 const note=normalizeText(c.note).replace(/^(?:\[[^\]]*\]\s*)+/u,''),page=/^.*?(?:\d+\s*쪽|p\.?\s*\d+)/iu.exec(note);add('n',mixKey(page?page[0]:note),5); // the same page of the same material
 const src=sourceText(c.source),part=src.split(/\s*[·>|]\s*/u)[0];add('s',mixKey(src),4);if(part!==src)add('s',mixKey(part),4); // the same chapter
 for(const w of mixWords(answers.join(' ')))add('w',w,2.5);for(const w of mixWords(front.replace(/[{}]/g,' ')).slice(0,40))add('w',w,1);for(const w of mixWords(src))add('w',w,1.5); // words in common
 add('d',c.deckId,3);return out}
export function spreadShuffle(list,pos=null,{random=Math.random,after=[],card=null}={}){
 const plain=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a},n=list.length;if(n<3&&!after.length||n<2)return plain([...list]);
 const seen=after.slice(-40),h=seen.length,N=h+n,all=[...seen,...list],P=Float64Array.from(all,(x,i)=>{const v=pos?pos(x):undefined;return Number.isFinite(v)?v:i-h});
 // groups: cards that share a trait, with how far apart they would sit if spread evenly (`want`)
 const by=new Map();if(card)all.forEach((x,i)=>{const own=new Map();for(const [k,w] of mixTraits(card(x)))own.set(k,Math.max(w,own.get(k)||0));for(const [k,w] of own){let g=by.get(k);if(!g)by.set(k,g={k,w:0,m:[]});g.m.push(i);g.w=Math.max(g.w,w)}});
 const of=Array.from({length:N},()=>[]);
 for(const g of by.values()){const k=g.m.length,kind=g.k[0];if(k<2||k===N)continue;if(kind==='a'&&k>Math.max(2,N/4))continue; // O/X and the like: keeping equal answers apart would give the next one away
  if(kind==='w'){if(k>Math.max(2,N/6))continue;g.w*=Math.min(1,Math.log(N/k)/Math.log(20))}
  g.want=Math.max(1.6,Math.min(40,N/k*.75));g.near=Math.ceil(g.want)-1;if(k>2*g.near){g.has=new Uint8Array(N);for(const i of g.m)g.has[i]=1}for(const i of g.m)of[i].push(g)}
 const gap=Math.max(2,Math.min(6,Math.round(N/8))),at=Int32Array.from([...seen.map((_,i)=>i),...plain(list.map((_,i)=>h+i))]),slot=new Int32Array(N);at.forEach((c,s)=>slot[c]=s);
 const cost=c=>{const s=slot[c];let v=0;
  for(const g of of[c]){let t=0;if(g.has)for(let d=1;d<=g.near;d++){const q=1-d/g.want,x=(s>=d&&g.has[at[s-d]]?1:0)+(s+d<N&&g.has[at[s+d]]?1:0);if(x)t+=x*q*q}else for(const o of g.m){if(o===c)continue;const d=Math.abs(slot[o]-s);if(d<g.want){const q=1-d/g.want;t+=q*q}}v+=t*g.w}
  for(let d=1;d<4;d++)for(const t of [s-d,s+d])if(t>=0&&t<N){const near=Math.abs(P[c]-P[at[t]]);if(near<gap)v+=5*(gap-near)/gap/d}return v};
 const swap=(a,b)=>{const s=slot[a],t=slot[b];slot[a]=t;slot[b]=s;at[s]=b;at[t]=a};
 let left=Math.min(9000,n*36);for(let pass=0;pass<8&&left>0;pass++){let moved=0;
  for(const i of plain(list.map((_,i)=>h+i))){let own=cost(i);if(own<.05)continue;let best=-1,gain=.01;for(let t=0;t<8&&left-->0;t++){const j=h+Math.floor(random()*n);if(j===i)continue;const was=own+cost(j);swap(i,j);const now=cost(i)+cost(j);swap(i,j);if(was-now>gain){gain=was-now;best=j}}if(best>=0){swap(i,best);moved++}}
  if(!moved)break}
 return Array.from(at.subarray(h),c=>all[c])
}
// 선지 섞기: a plain shuffle leaves the answer on its original number 1 time in n (20% with five choices) — people who remember
// "the answer was ③" felt it never moved (user 2026-12-12). If every answer would stay on its own number, shuffle once more:
// it can still happen (about 1 in n²), just rarely.
export function choiceOrder(c,shuffle=true,random=Math.random){const base=arr(c.options).map((label,i)=>({label,index:i}));if(!shuffle)return base;
 const once=()=>{const a=[...base];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 let a=once();const right=answerIndices(c).filter(i=>i>=0&&i<base.length);if(base.length>=3&&right.length&&right.length<base.length&&right.every(i=>a[i].index===i))a=once();return a}
export function signature(c){return JSON.stringify([c.type,normalizeText(c.front),normalizeText(c.back),c.type==='mcq'?arr(c.options).map(normalizeText).sort():[],c.type==='mcq'?answerIndices(c).map(i=>normalizeText(c.options?.[i])).sort():'',arr(c.frontMedia),arr(c.backMedia),c.masks||[],c.targetMask??null])}
export function duplicateCandidates(s,c){const key=signature(c);return s.cards.filter(x=>x.id!==c.id&&signature(x)===key)}
export function ratingStatus(value){return value==='known'||value==='missed'?value:'fresh'}
// Everything written on a card, for searching: question, answer, choices, accepted answers, explanation, note/description, labs, source.
// A card's 설명 and 출처 are shown as one line at the top of the card (user 2026-12-13 '설명이랑 출처를 합쳐'); old cards keep both fields until edited.
export function sourceText(src){if(!src)return '';if(typeof src==='string')return src.trim();return [src.file,src.page?'p.'+src.page:'',src.question?'문항 '+src.question:''].filter(v=>String(v||'').trim()).join(' · ')}
export function cardInfo(c){const note=String(c?.note||'').trim(),src=sourceText(c?.source);if(!src||note.includes(src))return note;if(!note||src.includes(note))return src;return note+' · '+src}
export function cardSearchText(c){const src=c.source&&typeof c.source==='object'?Object.values(c.source).join(' '):c.source||'';return [c.front,c.back,c.explanation,c.note,c.labs,...arr(c.options),...arr(c.optionNotes),...arr(c.accepted),src].filter(v=>v!=null&&v!=='').join(' ')}
// a card's words made ready for searching, kept as long as they stay the same: 5000 cards cost ~10ms for every letter typed (user 2026-12-27 '자잘한 렉')
const readyText=new WeakMap();
const TEXTS=['front','back','explanation','note','labs'],LISTS=['options','optionNotes','accepted'],NONE=[];
// whether anything written on the card changed: its own fields are compared, the long text is put together only when one did (joining 5000 of them for every letter was most of the search, 2026-12-27)
const written=c=>{const out=TEXTS.map(k=>c[k]);for(const k of LISTS)out.push(k,...arr(c[k]));const src=c.source;if(src&&typeof src==='object')out.push(...Object.values(src));else out.push(src);return out};
function sameWritten(c,v){let i=0;for(const k of TEXTS)if(c[k]!==v[i++])return false;for(const k of LISTS){if(v[i++]!==k)return false;for(const x of Array.isArray(c[k])?c[k]:NONE)if(x!==v[i++])return false}
 const src=c.source;if(src&&typeof src==='object'){for(const k in src)if(src[k]!==v[i++])return false}else if(src!==v[i++])return false;return i===v.length}
export function searchWords(kind,x){const had=readyText.get(x);if(kind!=='card'){const text=[x.name,x.description].join(' ');if(had?.text===text)return had.norm;const norm=normalizeText(text);readyText.set(x,{text,norm});return norm}
 if(had?.v&&sameWritten(x,had.v))return had.norm;const norm=normalizeText(cardSearchText(x));readyText.set(x,{v:written(x),norm});return norm}
// a copy of the library (every change makes one) keeps the words already made ready; searchWords still checks each card's own text
export function keepWords(from,to){if(from.length!==to.length)return;for(let i=0;i<from.length;i++){const had=readyText.get(from[i]);if(had)readyText.set(to[i],had)}}
// letters come quickly one after another: within a second the same list of cards is not looked through for changes again
const passes=new WeakMap();
function allWords(cards){const now=performance.now(),had=passes.get(cards);if(had&&had.words.length===cards.length&&now<=had.until)return had.words;const words=cards.map(c=>searchWords('card',c));passes.set(cards,{words,until:now+1000});return words}
export function search(s,q,{kind='all',color:col='',type='',star=false,rating=''}={}){const term=normalizeText(q),out=[],deckOf=new Map(s.decks.map(d=>[d.id,d]));for(const [k,a] of [['folder',s.folders],['deck',s.decks],['card',s.cards]]){if(kind!=='all'&&kind!==k)continue;const words=k==='card'&&term?allWords(a):null;let i=-1;for(const x of a){i++;const deck=k==='card'?deckOf.get(x.deckId):null;if(star&&!x.star||col&&(deck?.color||x.color)!==col||type&&(k!=='card'||((x.type==='image'||x.type==='basic')&&type==='text'?'text':x.type)!==type)||rating&&(k!=='card'||(rating==='fresh'?ratingStatus(s.ratings[x.id]):s.ratings[x.id])!==rating))continue;if(!term||(words?words[i]:searchWords(k,x)).includes(term))out.push({kind:k,item:x})}}return out}
export function makeCloze(text,spans){let out='',at=0;for(const x of [...spans].sort((a,b)=>a.start-b.start)){if(x.start<at||x.end>text.length||x.end<=x.start)continue;out+=text.slice(at,x.start)+'{{'+text.slice(x.start,x.end).replace(/[{}]/g,'')+'}}';at=x.end}return out+text.slice(at)}

export function sentenceClozes(text){
 const a=[];let start=0,depth=0;
 for(let i=0;i<text.length;i++){
  if(text.startsWith('{{',i)){depth++;i++;continue}
  if(text.startsWith('}}',i)){depth=Math.max(0,depth-1);i++;continue}
  if(!depth&&(text[i]==='\n'||/[.!?。！？]/u.test(text[i])&&(i===text.length-1||/\s/u.test(text[i+1])))){
   // Preserve common abbreviations and numeric decimals.
   if(text[i]==='.'&&/(?:\b(?:Dr|Mr|Mrs|vs|etc|Fig|n|a|v)|\b[A-Z])$/i.test(text.slice(Math.max(start,i-8),i)))continue;
   const sentence=text.slice(start,i+1).trim();if(/\{\{[^{}]+\}\}/.test(sentence))a.push(sentence);start=i+1
  }
 }
 const tail=text.slice(start).trim();if(/\{\{[^{}]+\}\}/.test(tail))a.push(tail);return a
}
export async function duplicateMatches(s,c){
 const n=structuredClone(c);for(const side of ['frontMedia','backMedia'])n[side]=await Promise.all(arr(n[side]).map(v=>isDataMedia(v)?hash(v):v));
 const exact=duplicateCandidates(s,n);
 const norm=v=>normalizeText(v).replace(/[\p{P}\p{S}\s]+/gu,'');
 const bigrams=v=>{const a=Array.from(v.slice(0,4000)),m=new Map();for(let i=0;i<a.length-1;i++){const k=a[i]+a[i+1];m.set(k,(m.get(k)||0)+1)}return m};
 const v=norm(n.front),m=bigrams(v),total=Math.max(0,Array.from(v).length-1);
 const similar=total<12?[]:s.cards.filter(x=>x.id!==c.id&&!exact.includes(x)&&x.type===c.type).filter(x=>{const w=norm(x.front),b=bigrams(w);let shared=0;for(const [k,count] of m)shared+=Math.min(count,b.get(k)||0);return 2*shared/(total+Math.max(0,Array.from(w).length-1))>=.90});
 return{exact,similar}
}

/* Imported cards have separate IDs/ratings but explicit copy ancestry. Never
   infer a link from similar questions, names or matching answer text. */
function ancestryCards(s){return [...s.cards,...s.trash.flatMap(e=>arr(e.cards).map(r=>r.item))]}
export function copyRoot(s,c){
 const byId=new Map(ancestryCards(s).map(x=>[x.id,x]));let x=c,seen=new Set();
 while(x&&!seen.has(x.id)){seen.add(x.id);if(typeof x.linkedRoot==='string'&&x.linkedRoot)return x.linkedRoot;const parent=x.origin?.cardId;if(!parent||parent===x.id)return x.id;if(!byId.has(parent))return parent;x=byId.get(parent)}
 return c.id
}
function linkedGraph(s,extra=[]){
 const edges=new Map(),connect=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||!a||!b||a===b)return;if(!edges.has(a))edges.set(a,new Set());if(!edges.has(b))edges.set(b,new Set());edges.get(a).add(b);edges.get(b).add(a)};
 for(const c of [...ancestryCards(s),...extra]){connect(c.id,c.origin?.cardId);connect(c.id,c.linkedRoot);connect(c.id,c.sourceId)} // sourceId: a shared-drive card ↔ the admin's own card it was published from
 return id=>{const seen=new Set([id]),queue=[id];for(let i=0;i<queue.length;i++)for(const n of edges.get(queue[i])||[])if(!seen.has(n)){seen.add(n);queue.push(n)}return seen}
}
const CONTENT_GROUPS=[
 ['type','silhouette'],['front','frontHtml'],['back','backHtml','accepted'],['options','correctIndex','correctIndices','correctNumbers','optionMedia','optionNotes'],
 ['frontMedia','backMedia','originalMedia','masks','annotations','maskImageIndex','targetMask'],['note'],['labs'],['explanation'],['source']
];
const plainHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function groupValue(c,g){
 if(g[0]==='options')return c.type==='mcq'?[arr(c.options),answerIndices(c).sort((a,b)=>a-b),arr(c.optionMedia).map(x=>arr(x)),...(optionNotesFor(c)?[optionNotesFor(c)]:[])]:[];
 return g.map(k=>{const v=c[k];if(k==='frontHtml'||k==='backHtml'){const text=c[k.slice(0,-4)]||'';return !v||v===plainHTML(text)||v===plainHTML(text).replace(/\n/g,'<br>')?'':v}
 if(['frontMedia','backMedia','originalMedia','masks','annotations','accepted'].includes(k))return arr(v);
 if(k==='source'){const x=typeof v==='string'?{file:v}:v||{};return Object.fromEntries(Object.keys(x).sort().filter(k=>x[k]!==''&&x[k]!=null).map(k=>[k,x[k]]))}
 return v??(['maskImageIndex','targetMask'].includes(k)?0:'')})
}
export function cardContentPatch(before,after){
 const patch={};for(const g of CONTENT_GROUPS)if(before.type!==after.type||JSON.stringify(groupValue(before,g))!==JSON.stringify(groupValue(after,g)))for(const k of g)patch[k]=after[k]===undefined?null:clone(after[k]);return patch
}
// includeShared: the admin may also update shared-drive copies (everyone else's shared mirror is read-only).
export function linkedEditPlan(s,changes,deckId,{includeShared=false}={}){
 const graph=linkedGraph(s,changes.map(x=>x.after)),entries=[],localIds=new Set(changes.map(x=>x.after?.id)),at=new Map(s.cards.map((c,i)=>[c.id,i])); // each change looks up only the cards linked to it: a file changing 1,800 cards went through the whole library 1,800 times (2026-12-27)
 for(const {before,after} of changes){if(!before||!after)continue;const patch=cardContentPatch(before,after);if(!Object.keys(patch).length)continue;
  const targets=[...graph(after.id)].filter(id=>at.has(id)).map(id=>at.get(id)).sort((a,b)=>a-b).map(i=>s.cards[i]).filter(c=>c.deckId!==deckId&&!localIds.has(c.id)&&!c.sealed&&(includeShared||!isSharedDeck(s,c.deckId))).map(c=>({id:c.id,deckId:c.deckId,before:JSON.stringify(c)}));
  if(targets.length)entries.push({sourceId:after.id,patch,targets})
 }
 return entries
}
export function applyLinkedEdits(s,plan,selected,verify=()=>{}){
 const wanted=new Set(selected),updates=new Map(),at=new Map(s.cards.map((c,i)=>[c.id,i]));
 for(const entry of plan)for(const target of entry.targets){if(!wanted.has(target.deckId))continue;const current=s.cards[at.get(target.id)];
  if(!current||JSON.stringify(current)!==target.before)throw Error('연결된 카드가 바뀌었어요. 다시 저장해 주세요.');
  const patch=updates.get(target.id)||{};for(const [k,v] of Object.entries(entry.patch)){if(Object.hasOwn(patch,k)&&JSON.stringify(patch[k])!==JSON.stringify(v))throw Error('연결된 카드가 서로 다르게 고쳐졌어요. 한 장씩 나눠 저장해 주세요.');patch[k]=v}updates.set(target.id,patch)
 }
 for(const [id,patch] of updates){const i=at.get(id),c=clone(s.cards[i]);for(const [k,v] of Object.entries(patch)){if(v===null)delete c[k];else c[k]=clone(v)}verify(c);s.cards[i]=c;const attempt=s.settings.sessions?.[c.deckId]?.attempts;if(attempt)delete attempt[id]}
 return [...updates.keys()]
}

// JSON card import: accepts the documented format plus common variants produced by ChatGPT and similar tools.
// Returns plain card objects for the review editor, or throws an Error whose message names the card and the problem.
const IMPORT_ALIASES=['question','prompt','answer','choices','image','images','frontImage','backImage','correct','correctAnswer','answerIndex','answers','lab','labValues','problem','description','optionExplanations','choiceExplanations','optionComments','choiceNotes','audio','video','backAudio','backVideo'];
const CIRCLED='①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
export function stripCodeFence(text){
 const t=String(text).replace(/^﻿/,'').trim(),m=t.match(/```[a-zA-Z0-9_-]*[^\S\n]*\n([\s\S]*?)\n?```/);
 return m&&/^\s*[\[{]/.test(m[1])?m[1].trim():t
}
// "[2024 족보] …" and "{{빈칸}} …" also start with a bracket: only what can really begin JSON counts, and a .csv/.tsv is JSON only when all of it parses.
export function looksLikeJSON(text,name=''){const t=stripCodeFence(text);if(!/^\s*[\[{]/.test(t))return false;if(/\.json$/i.test(name))return true;
 if(/\.[ct]sv$/i.test(name))try{JSON.parse(t);return true}catch{return false}return /^\s*(?:\{(?!\{)|\[\s*(?:[\[{"\]]|$))/.test(t)}
// Which character splits a table: the file name first, then the first line (outside quotes) — a tab inside one answer must not turn a comma file into a tab file.
export function tableSep(text,name=''){if(/\.tsv$/i.test(name))return '\t';const first=String(text).replace(/"[^"]*"/g,'').replace(/^[\r\n]+/,'').split('\n')[0],tab=first.includes('\t'),comma=first.includes(',');
 return comma&&(!tab||/\.csv$/i.test(name))?',':tab||String(text).includes('\t')?'\t':','}
// Excel saves Korean CSV as CP949 (euc-kr here): when the bytes are not valid UTF-8, the reading with fewer broken letters is used.
export async function readText(file){const b=await file.arrayBuffer();try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{}
 const [u,k]=['utf-8','euc-kr'].map(x=>new TextDecoder(x).decode(b)),bad=t=>t.split('\ufffd').length;return bad(k)<bad(u)?k:u}
// Copies and empty questions inside the imported file are only mentioned, never refused. groups: one card list per deck.
export function importNotice(groups){let dup=0,blank=0;for(const cards of groups){const seen=new Set(),refs=new Map(),no=l=>arr(l).map(r=>{if(!refs.has(r))refs.set(r,refs.size);return refs.get(r)}); /* photos compare by number: data URLs are too big to put in a key */
  for(const c of cards){const k=signature({...c,frontMedia:no(c.frontMedia),backMedia:no(c.backMedia)})+JSON.stringify(arr(c.optionMedia).map(no));if(seen.has(k))dup++;seen.add(k);if(!importFront(c.front)&&!c.frontHtml&&!arr(c.frontMedia).length)blank++}}
 const t=[dup?'똑같은 카드 '+dup+'장':'',blank?'문제가 빈 카드 '+blank+'장':''].filter(Boolean).join(', ');return t&&t+'이 있어요'}
// Formatting (굵게, 색…) in a file is used only while it still says the same as the plain text — a file whose text was edited must not show the old words.
const htmlText=h=>String(h).replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&'),sameWords=(h,t)=>typeof h==='string'&&(!t.trim()||htmlText(h).replace(/[\s\u200b]+/g,'')===t.replace(/[\s\u200b]+/g,''));
function importText(v,where,key){
 if(v==null)return '';if(typeof v==='string')return v;if(typeof v==='number'||typeof v==='boolean')return String(v);
 throw Error(where+': '+key+' 값은 글자여야 해요.')
}
function importList(v){if(v==null||v==='')return [];if(Array.isArray(v))return v;if(typeof v==='object')return Object.values(v);if(typeof v==='string')return v.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);return [v]}
// 사진을 나눠 쓰는 파일 (2026-12-27): {mediaLibrary:{이름:사진}, cards:[{frontMedia:[{ref:이름,masks:[…],arrows:[…]}]}]}. A name counts only inside its own file.
// box: {masks, annotations} the question photo's covers and arrows are put in · bad: every fault of the file is listed, not only the first.
export const packed=new Set(); // photos a 묶음 has just put on this device (pack.mjs): a card may name them by their key. packed.disk: every photo this device has (an attached file read again after a reload)
const unit=v=>typeof v==='number'&&Number.isFinite(v)?v:NaN;
function sharedPhoto(x,i,{lib,where,bad,box}){
 const inline=[x.data,x.src,x.url].find(v=>typeof v==='string'&&v),name=x.ref??x.id??x.name,has=name!=null&&Object.hasOwn(lib,String(name)),v=inline??(has?lib[String(name)]:null),fail=t=>{bad.push(where+': '+t);return null};
 if(v==null)return fail(name==null?'사진 이름(ref)이 없어요':'사진 "'+String(name).slice(0,60)+'"이(가) mediaLibrary에 없어요');
 if(typeof v!=='string'||!MEDIA_DATA.test(v)&&!isLink(v)&&!packed.has(v)&&!packed.disk?.has(v))return fail('사진 "'+String(name??'').slice(0,60)+'"을(를) 찾지 못했어요. 사진 파일이 따로 있으면 ZIP을 통째로 넣어 주세요');
 if(box){
  for(const [k,m] of arr(x.masks).entries()){const b=['x','y','w','h'].map(n=>unit(m?.[n])),[X,Y,W,H]=b,E=.003;if(b.some(Number.isNaN)||X<-E||Y<-E||W<=0||H<=0||X+W>1+E||Y+H>1+E){fail((k+1)+'번째 가림 칸이 사진 밖이에요 (x·y·w·h는 0~1)');continue}
   const x0=Math.max(0,X),y0=Math.max(0,Y),r=n=>Math.round(n*1e5)/1e5,t=v=>String(v??'').replace(/\s+/g,' ').trim(),out={x:r(x0),y:r(y0),w:r(Math.min(1-x0,X+W-x0)),h:r(Math.min(1-y0,Y+H-y0)),kind:m.kind==='ask'?'ask':'hide'};
   if(t(m.num))out.num=t(m.num).slice(0,3);if(out.kind==='ask'&&t(m.hint))out.hint=t(m.hint).slice(0,24);if(m.shape==='ellipse')out.shape='ellipse';if(i)out.i=i;box.masks.push(out)}
  for(const a of arr(x.arrows)){const p=['x1','y1','x2','y2'].map(n=>unit(a?.[n]));if(p.some(n=>Number.isNaN(n)||n<-.003||n>1.003)){fail('화살표가 사진 밖이에요 (x1·y1·x2·y2는 0~1)');continue}box.annotations.push({side:'front',imageIndex:i,type:'arrow',x:p[0],y:p[1],w:p[2]-p[0],h:p[3]-p[1],color:/^#[0-9a-f]{6}$/i.test(a.color)?a.color:'#0B57D0',text:''})}
  if(isLink(v)&&box.masks.some(m=>(m.i||0)===i))return fail('인터넷 주소 사진에는 가림 칸을 쓸 수 없어요. 사진 파일을 넣어 주세요')}
 return v
}
function importMedia(v,where,shared=null){
 let n=0;const lib=shared?.lib;return importList(v).flatMap(x=>{
  if(shared&&x&&typeof x==='object'&&!Array.isArray(x)){const got=sharedPhoto(x,n,shared);if(got===null)return [];n++;return [got]}
  if(lib&&typeof x==='string'&&Object.hasOwn(lib,x)){const got=sharedPhoto({ref:x},n,shared);if(got===null)return [];n++;return [got]}
  n++;if(typeof x!=='string')throw Error(where+': 사진·음원·동영상 값은 글자(주소)여야 해요.');const ref=x.trim();
  if(/^data:(?:image|audio|video)\//i.test(ref)||/^https?:\/\//i.test(ref))return ref;
  throw Error(where+': 사진·음원·동영상 "'+ref.slice(0,40)+'"을(를) 읽을 수 없어요. 파일 이름은 쓸 수 없고, data:image/…·data:audio/…·data:video/…;base64 형식이나 https 주소로 넣어 주세요.')
 })
}
// One answer token -> 0-based option index, or -1. Numbers are 1-based answer numbers unless zeroBased.
function answerIndex(token,options,zeroBased){
 if(typeof token==='number')return Number.isInteger(token)?token-(zeroBased?0:1):-1;
 if(typeof token!=='string')return -1;const t=token.trim();if(!t)return -1;
 const exact=options.findIndex(o=>o.trim()===t);if(exact>=0)return exact;
 const circled=CIRCLED.indexOf(t.replace(/[.)\]\s]+$/,''));if(circled>=0)return circled;
 const core=t.replace(/^[(\[]\s*/,'').replace(/\s*[.)\]:]\s*$/,'').replace(/번$/,'');
 if(/^\d+$/.test(core))return Number(core)-(zeroBased?0:1);
 if(/^[A-Za-z]$/.test(core)&&options.length<=26)return core.toUpperCase().charCodeAt(0)-65;
 const lead=t.match(/^(?:([①-⑳])|\(?([A-Za-z]|\d+)[.)\]:])\s*/);
 if(lead){const i=lead[1]?CIRCLED.indexOf(lead[1]):/^\d+$/.test(lead[2])?Number(lead[2])-(zeroBased?0:1):lead[2].toUpperCase().charCodeAt(0)-65;const rest=t.slice(lead[0].length).trim();if(!rest||options[i]?.trim()===rest)return i}
 return -1
}
function answerTokens(v){
 if(Array.isArray(v))return v;
 if(typeof v==='string'&&/^\s*[\dA-Za-z①-⑳]+\s*(?:[,，/]\s*[\dA-Za-z①-⑳]+\s*)+$/.test(v))return v.split(/[,，/]/).map(x=>x.trim());
 return [v]
}
// Which card fields a JSON card actually wrote (after aliases) — re-importing an existing card changes only these (2026-12-20),
// so the defaults the parser fills in (empty note, no photos…) never wipe what the card already has.
function writtenFields(x,mcq){
 // An empty value ("" or []) counts as not written: a file can never blank out what a card already has (data first — erase in the editor).
 const has=(...k)=>k.some(n=>x[n]!=null&&x[n]!==''&&!(Array.isArray(x[n])&&!x[n].length)),w=[];
 if(has('type','silhouette'))w.push('type');
 if(has('front','question','prompt','problem'))w.push('front');
 if(has('back')||!mcq&&has('answer'))w.push('back');
 if(has('note','description'))w.push('note');
 if(has('labs','lab','labValues'))w.push('labs');
 if(has('explanation'))w.push('explanation');
 if(has('accepted'))w.push('accepted');
 if(has('frontMedia','frontImage','image','images','audio','video'))w.push('frontMedia');
 {const o=importList(x.frontMedia).filter(v=>v&&typeof v==='object');if(o.length&&!has('masks'))w.push('masks');if(o.some(v=>arr(v.arrows).length)&&!has('annotations'))w.push('annotations')}
 if(has('backMedia','backImage','backAudio','backVideo'))w.push('backMedia');
 for(const k of ['source','masks','annotations','originalMedia'])if(has(k))w.push(k);
 if(mcq){const objs=importList(x.options??x.choices).some(v=>v&&typeof v==='object'&&!Array.isArray(v));
  if(has('options','choices','optionMedia','optionImages','choiceImages'))w.push('options');
  if(objs||has('optionMedia','optionImages','choiceImages'))w.push('optionMedia');
  if(objs||has('optionNotes','optionExplanations','choiceExplanations','optionComments','choiceNotes'))w.push('optionNotes');
  if(has('correctIndices','correctIndex','answerIndex','correctAnswer','correct','answers','answer'))w.push('answer')}
 return w
}
// Question text as it is matched on re-import: only the ends and line endings are tidied.
export const importFront=t=>String(t??'').replace(/\r\n?/g,'\n').split('\n').map(l=>l.replace(/\s+$/,'')).join('\n').trim();
function mergeImport(s,t,c,fields){
 const has=new Set(fields),m=clone(t),dataOf=new Map();for(const ref of cardRefs(t)){const d=s.media?.[ref]?.data;if(d)dataOf.set(d,ref)}
 const refOf=v=>typeof v==='string'&&dataOf.get(v)||v; // a photo the card already has stays the same stored photo
 if(has.has('type')){m.type=c.type;delete m.silhouette}
 for(const k of ['front','back'])if(has.has(k)&&importFront(c[k])!==importFront(t[k])){m[k]=c[k]||'';m[k+'Html']=c[k+'Html']||''}
 for(const k of ['note','explanation'])if(has.has(k))m[k]=c[k]||'';
 if(has.has('labs')){if(c.labs)m.labs=c.labs;else delete m.labs}
 if(has.has('accepted'))m.accepted=[...arr(c.accepted)];
 for(const k of ['frontMedia','backMedia','originalMedia'])if(has.has(k))m[k]=arr(c[k]).map(refOf);
 for(const k of ['masks','annotations','source'])if(has.has(k))m[k]=clone(c[k]);
 if(has.has('frontMedia')&&!has.has('masks')&&photoMasks(m).length)m.masks=photoMasks(m).filter(b=>m.frontMedia[b.i||0]===t.frontMedia?.[b.i||0]); // covers belong to their photo: another photo in its place starts bare
 if(has.has('options'))m.options=[...arr(c.options)];
 if(has.has('optionMedia')){if(c.optionMedia)m.optionMedia=c.optionMedia.map(l=>arr(l).map(refOf));else delete m.optionMedia}
 if(has.has('optionNotes')){if(c.optionNotes)m.optionNotes=[...c.optionNotes];else delete m.optionNotes}
 if(has.has('answer')){m.correctIndices=[...arr(c.correctIndices)];m.correctIndex=c.correctIndex}
 return m
}
// A file's photo that this library already has but not in memory (photos.mjs) is matched by its hash, so an unchanged card still counts as unchanged.
export async function knownPhotos(s,cards){const cold=k=>s.media?.[k]&&typeof s.media[k].data!=='string';if(!Object.keys(s.media||{}).some(cold))return cards;
 const one=async v=>{if(!isDataMedia(v))return v;const k=await hash(v);if(cold(k))return k;const twin=packed.alias?.get(k);return twin&&cold(twin)?twin:v},list=l=>Promise.all(arr(l).map(one));
 return Promise.all(cards.map(async c=>{const n={...c};for(const k of ['frontMedia','backMedia','originalMedia'])if(Array.isArray(c[k]))n[k]=await list(c[k]);if(Array.isArray(c.optionMedia))n.optionMedia=await Promise.all(c.optionMedia.map(list));return n}))}
// Re-importing into a deck (2026-12-20 '해설 등을 일괄 수정'): a JSON card is the deck's existing card when (a) its id is one of
// this deck's card ids, or else (b) its type and question text are exactly those of one card — and that text appears once in the deck
// and once in the file (an empty question never matches by text). Only the deck the file goes into is searched. Nothing is deleted.
// Returns one entry per JSON card: {status:'new'|'edit'|'same'|'delete'|'gone', card, cardId?} (gone: nothing to do — a deletion whose card is not here); an edit's card is the existing card with just the
// written fields replaced (ids, star, links, origin stay).
// A long card id (uuid) is given to an AI by its first 8 letters when that is unique in the deck: less to copy, fewer copying mistakes (2026-12-22).
const SHORT_ID=/^[0-9a-f]{8}-[0-9a-f-]{27}$/i;
// deckId: one deck, or a Set of decks sent together (the short ids are then unique over all of them).
const inDecks=(s,deckId)=>s.cards.filter(deckId instanceof Set?c=>deckId.has(c.deckId):c=>c.deckId===deckId);
export function shortIds(s,deckId){const deck=inDecks(s,deckId),n=new Map();for(const c of deck){const k=c.id.slice(0,8);n.set(k,(n.get(k)||0)+1)}
 return new Map(deck.map(c=>[c.id,SHORT_ID.test(c.id)&&n.get(c.id.slice(0,8))===1?c.id.slice(0,8):c.id]))}
export function deckCardFinder(s,deckId){const by=new Map();for(const [id,short] of shortIds(s,deckId))by.set(short,id);const cards=new Map(inDecks(s,deckId).map(c=>[c.id,c]));
 return id=>{if(typeof id!=='string'&&typeof id!=='number')return null;const k=String(id).trim();return cards.get(k)||cards.get(by.get(k))||null}}
export function matchImport(s,deckId,cards,written=[]){
 const deck=s.cards.filter(c=>c.deckId===deckId),find=deckCardFinder(s,deckId),hit=cards.map(()=>null),used=new Set(),dead=new Set(),kill=c=>c?.delete===true;
 // {id, delete:true} (2026-12-24): only an exact id takes a card out of the deck — never the question text; a deletion wins over an edit of the same card
 cards.forEach((c,i)=>{if(!kill(c))return;const t=find(c.id);if(t&&!used.has(t.id)){used.add(t.id);dead.add(t.id);hit[i]=t}});
 cards.forEach((c,i)=>{if(kill(c))return;const t=find(c?.id);if(t&&!used.has(t.id)){used.add(t.id);hit[i]=t}});
 const key=c=>c.type+'\u0000'+importFront(c.front),tally=list=>{const m=new Map();for(const c of list)if(importFront(c.front))m.set(key(c),(m.get(key(c))||0)+1);return m};
 const freeDeck=deck.filter(c=>!used.has(c.id)),inDeck=tally(freeDeck),inFile=tally(cards.filter((c,i)=>!hit[i]&&!kill(c)));
 cards.forEach((c,i)=>{if(hit[i]||kill(c)||!importFront(c.front))return;const k=key(c);if(inDeck.get(k)===1&&inFile.get(k)===1)hit[i]=freeDeck.find(x=>importFront(x.front)&&key(x)===k)});
 return cards.map((c,i)=>{const t=hit[i];if(kill(c))return t?{status:'delete',cardId:t.id,card:t}:{status:'gone',card:c,...(find(c.id)?{}:{unknownId:true})};if(!t&&dead.has(find(c?.id)?.id))return {status:'gone',card:c};
  if(!t){const card={...c};delete card.id;return {status:'new',card,...(c?.id!=null&&c.id!==''?{unknownId:true}:{})}}
  const card=mergeImport(s,t,c,written[i]||[]);return {status:Object.keys(cardContentPatch(t,card)).length?'edit':'same',cardId:t.id,card}})
}
// JSON export in the same shape the importer reads (photos as data URLs, no study records), so a file can be re-imported or edited.
// Each card carries its id (2026-12-20): importing the file back into the same deck updates those cards instead of adding copies.
// photos: false = the text only (AI로 고치기). A photo that is not in memory (photos.mjs) must be brought first: it is never left out silently.
export function exportCards(s,cardIds,extraMedia=null,{photos=true}={}){
 const set=new Set(cardIds),look=ref=>{if(/^https?:\/\//i.test(ref))return ref;const d=s.media?.[ref]?.data||extraMedia?.[ref]?.data;if(!d&&photos&&(s.media?.[ref]||extraMedia?.[ref]))throw Error('사진을 아직 받지 않았어요. 잠시 뒤 다시 해 주세요.');return d||null},imgs=a=>(a||[]).map(look).filter(Boolean);
 return s.cards.filter(c=>set.has(c.id)).map(c=>{const o={id:c.id,type:c.type,front:c.front||''};
  if(c.type==='mcq'){o.options=[...(c.options||[])];o.correctIndices=answerIndices(c);if((c.optionMedia||[]).some(l=>l?.length))o.optionMedia=(c.options||[]).map((_,i)=>imgs(c.optionMedia?.[i]));{const on=optionNotesFor(c);if(on)o.optionNotes=on}if(String(c.back||'').trim())o.back=c.back}
  else o.back=c.back||'';
  for(const k of ['explanation','note','labs'])if(String(c[k]||'').trim())o[k]=c[k];
  if((c.accepted||[]).length)o.accepted=[...c.accepted];if(c.source)o.source=clone(c.source);
  const fm=imgs(c.frontMedia),bm=imgs(c.backMedia);if(fm.length)o.frontMedia=fm;if(bm.length)o.backMedia=bm;
  if(c.type==='occlusion'){if(c.masks)o.masks=clone(c.masks);if(c.annotations)o.annotations=clone(c.annotations);const om=imgs(c.originalMedia);if(om.length)o.originalMedia=om}
  if(fm.length&&photos&&photoMasks(c).length)o.frontMedia=(c.frontMedia||[]).map((r,i)=>[look(r),photoMasks(c,i)]).filter(x=>x[0]).map(([data,masks])=>masks.length?{data,masks:masks.map(({i,...m})=>m)}:data); // the photo as it is, and what this card covers of it
  if(!extraMedia&&c.type!=='occlusion'&&c.annotations?.length)o.annotations=clone(c.annotations); // arrows, boxes and words drawn on the photo: '화살표가 가리키는 것은?' came back without its arrow (2026-12-25)
  // formatting, and which mask this card asks (without it every card is split into all its masks again). The AI copy (ai-fix passes extraMedia) stays plain text.
  if(!extraMedia){for(const k of ['frontHtml','backHtml']){const [v]=groupValue(c,[k]);if(v)o[k]=v}if(c.type==='occlusion'){o.targetMask=c.targetMask??0;if(c.maskImageIndex)o.maskImageIndex=c.maskImageIndex}}
  return o})}
export function exportFile(groups){const meta={format:'daily-cards',version:1,exportedAt:new Date().toISOString()};
 // covered photos are used by several cards: each is written once, in mediaLibrary, and the cards name it
 const names=new Map();groups=groups.map(g=>({...g,cards:g.cards.map(c=>arr(c.frontMedia).some(v=>v?.data)?{...c,frontMedia:c.frontMedia.map(v=>{if(!v?.data)return v;if(!names.has(v.data))names.set(v.data,'photo-'+(names.size+1));const {data,...rest}=v;return {ref:names.get(data),...rest}})}:c)}));
 if(names.size)meta.mediaLibrary=Object.fromEntries([...names].map(([d,n])=>[n,d]));
 return groups.length===1?{...meta,deck:groups[0].name,cards:groups[0].cards}:{...meta,decks:groups.map(g=>({name:g.name,cards:g.cards}))}}
// known (optional): id → the deck's card. A card written with only its id and the changed fields borrows its type, choices and answer from that card,
// so an answer like {id, optionNotes} is read as the multiple-choice card it is (2026-12-22).
function fillKnown(x,known){const t=x&&typeof x==='object'&&!Array.isArray(x)?known?.(x.id):null;if(!t)return x;const y={...x};if(!String(y.type||'').trim())y.type=t.type;
 if(t.type==='mcq'&&/^mcq$/i.test(String(y.type).trim())){if(['options','choices'].every(k=>y[k]==null))y.options=[...arr(t.options)];if(['correctIndices','correctIndex','answerIndex','correctAnswer','correct','answers','answer'].every(k=>y[k]==null))y.correctIndices=answerIndices(t)}return y}
// Small faults AI answers have: a real line break or tab inside a text, a comma after the last item (2026-12-24).
export function mendJSON(t){let out='',str=false;for(let i=0;i<t.length;i++){const ch=t[i];if(str){if(ch==='\\'){out+=ch+(t[++i]??'');continue}if(ch==='"')str=false;out+=ch==='\n'?'\\n':ch==='\t'?'\\t':ch==='\r'?'':ch;continue}
 if(ch==='"')str=true;else if(ch===','&&/^\s*[\]}]/.test(t.slice(i+1,i+200)))continue;out+=ch}return out}
export function parseJSON(t){try{return JSON.parse(t)}catch(e){try{return JSON.parse(mendJSON(t))}catch{throw e}}}
export function parseImportJSON(text,{known=null}={}){
 const ready=text&&typeof text==='object',body=ready?'':stripCodeFence(text);let obj;
 try{obj=ready?text:parseJSON(body)}catch(e){const m=String(e.message).match(/position (\d+)/),pos=m?Number(m[1]):-1,line=pos>=0?body.slice(0,pos).split('\n').length:0;throw Error('JSON 형식 오류'+(line?' ('+line+'번째 줄 근처)':'')+': 쉼표, 따옴표, 괄호가 맞는지 확인하세요.')}
 const list=Array.isArray(obj)?obj:Array.isArray(obj?.cards)?obj.cards:Array.isArray(obj?.decks)&&obj.decks.every(d=>Array.isArray(d?.cards))?obj.decks.flatMap(d=>d.cards):obj&&typeof obj==='object'&&('front' in obj||'question' in obj)?[obj]:null;
 if(!list)throw Error('카드 배열이 필요해요. [ {…}, {…} ] 또는 { "cards": [ … ] } 형식으로 넣어 주세요.');
 if(!list.length)throw Error('가져올 카드가 없어요.');
 const asWritten=[...list];if(known)for(let i=0;i<list.length;i++)list[i]=fillKnown(list[i],known);
 // Other names that card generators use for the same types (multi = several correct answers, still mcq).
 const TYPE_ALIASES={multi:'mcq',multiple:'mcq',multiplechoice:'mcq',multianswer:'mcq',mc:'mcq',choice:'mcq',quiz:'mcq','객관식':'mcq','복수정답':'mcq',flashcard:'basic',flash:'basic',card:'basic','플래시카드':'basic',blank:'cloze',fill:'cloze','빈칸':'cloze',short:'text',shortanswer:'text','주관식':'text',photo:'image','사진':'image'};
 const typeOf=x=>{const t=typeof x?.type==='string'?x.type.trim():'';if(!t)return '';const k=t.toLowerCase().replace(/[\s_-]+/g,'');return TYPES.includes(t)?t:TYPE_ALIASES[k]||TYPE_ALIASES[t]||t};
 const isMCQ=x=>x&&typeof x==='object'&&(typeOf(x)==='mcq'||!typeOf(x)&&(importList(x.options??x.choices).length>=2||importList(x.optionMedia??x.optionImages??x.choiceImages).length>=2));
 // A literal answer number 0 only makes sense if the file counts options from 0.
 const zeroBased=list.some(x=>isMCQ(x)&&!Array.isArray(x.correctIndices)&&x.correctIndex==null&&answerTokens(x.answerIndex??x.correctAnswer??x.correct??x.answer??x.answers).some(a=>a===0||a==='0'));
 const unresolved=[],bad=[],lib=obj&&!Array.isArray(obj)&&obj.mediaLibrary&&typeof obj.mediaLibrary==='object'?obj.mediaLibrary:{},sharing=lib===obj?.mediaLibrary;
 const cards=list.map((x,n)=>{
  const where=(n+1)+'번 카드',told=where+(typeof x?.note==='string'&&x.note.trim()?' ('+x.note.trim().slice(0,40)+')':'');if(!x||typeof x!=='object'||Array.isArray(x))throw Error(where+': { } 형태의 카드 객체여야 해요.');
  const c={...x},kill=['delete','deleted','remove'].some(k=>x[k]===true||x[k]==='true');for(const k of [...IMPORT_ALIASES,'delete','deleted','remove'])delete c[k];if(kill)c.delete=true;
  const mcq=isMCQ(x),sil=/^(silhouette|shadow|실루엣|그림자)$/i.test(String(x.type||'').trim().replace(/[\s_-]+/g,''))||x.silhouette===true||x.silhouette==='true';c.type=sil?'image':typeOf(x)||(mcq?'mcq':'basic');delete c.silhouette; /* 실루엣 in a file = a 주관식 photo card (2026-12-21) */if(!TYPES.includes(c.type))throw Error(where+': 알 수 없는 카드 유형 "'+c.type+'"');
  c.front=importText(x.front??x.question??x.prompt??x.problem,where,'front');
  c.note=importText(x.note??x.description,where,'note');
  {const labs=x.labs??x.lab??x.labValues;const t=Array.isArray(labs)?labs.map(v=>importText(v,where,'labs')).join('\n'):importText(labs,where,'labs');if(t.trim())c.labs=t;else delete c.labs}c.explanation=importText(x.explanation,where,'explanation');
  if(x.accepted!=null)c.accepted=importList(x.accepted).map(v=>importText(v,where,'accepted'));
  const box={masks:[],annotations:[]},shared={lib,where:told,bad};c.frontMedia=importMedia([...(x.frontMedia!=null?importList(x.frontMedia):[x.frontImage,x.image,...importList(x.images)]),...importList(x.audio),...importList(x.video)].filter(Boolean),where,{...shared,box});
  if(c.type!=='occlusion'&&importList(x.frontMedia).some(v=>v&&typeof v==='object')){c.masks=box.masks;if(box.annotations.length)c.annotations=[...arr(x.annotations),...box.annotations]}
  c.backMedia=importMedia([...(x.backMedia!=null?importList(x.backMedia):[x.backImage]),...importList(x.backAudio),...importList(x.backVideo)].filter(Boolean),where,shared);
  if(c.type==='mcq'){
   // A choice may be plain text or an object: {text|label, image|images|media}.
   // Photo-only choices: optionImages alone (no options) makes one choice per photo; an empty text next to a photo is fine too.
   const omRaw=x.optionMedia??x.optionImages??x.choiceImages,rawOptions=(()=>{const r=importList(x.options??x.choices);return r.length||omRaw==null?r:importList(omRaw).map(()=>'')})(),inline=rawOptions.map(v=>v&&typeof v==='object'&&!Array.isArray(v)?importMedia([v.image,v.img,v.photo,...importList(v.images??v.media??v.photos)].filter(Boolean),where+' 선지 사진',shared):[]);
   c.options=rawOptions.map((v,i)=>{if(v&&typeof v==='object'&&!Array.isArray(v)){const t=importText(v.text??v.label??v.option??v.value??'',where,'options').trim();return t||(inline[i].length?'사진 '+(i+1):'')}return importText(v,where,'options')});
   if(inline.some(l=>l.length))c.optionMedia=inline;
   {const om=omRaw;if(om!=null){const lists=(Array.isArray(om)?om:importList(om)).map(v=>v==null||v===''?[]:importMedia(Array.isArray(v)?v:[v],where+' 선지 사진',shared));if(lists.some(l=>l.length))c.optionMedia=c.options.map((_,i)=>lists[i]||[])}}
   if(c.optionMedia)c.options=c.options.map((t,i)=>String(t).trim()||((c.optionMedia[i]||[]).length?'사진 '+(i+1):t));
   // per-choice explanations: optionNotes (aliases optionExplanations/choiceExplanations/optionComments/choiceNotes) or {text, explanation|note|why} choices
   {const raw=x.optionNotes??x.optionExplanations??x.choiceExplanations??x.optionComments??x.choiceNotes,inl=rawOptions.map(v=>v&&typeof v==='object'&&!Array.isArray(v)?importText(v.explanation??v.note??v.why??v.comment??'',where,'optionNotes'):'');
    const list=raw!=null?(Array.isArray(raw)?raw:importList(raw)).map(v=>v==null?'':importText(v,where,'optionNotes')):inl;const on=c.options.map((_,i)=>String(list[i]??'').trim());if(on.some(Boolean))c.optionNotes=on;else delete c.optionNotes}
   let idx;
   if(Array.isArray(x.correctIndices))idx=x.correctIndices.map(Number);
   else if(x.correctIndex!=null&&x.correctIndex!=='')idx=[Number(x.correctIndex)];
   else{const raw=x.answerIndex??x.correctAnswer??x.correct??x.answers??x.answer;idx=raw==null?[]:answerTokens(raw).map(a=>answerIndex(a,c.options,zeroBased))}
   idx=[...new Set(idx)];
   // an empty choice is left out; the answer, notes and photos move with the choices that stay
   {const keep=c.options.map((t,i)=>String(t).trim()?i:-1).filter(i=>i>=0);if(keep.length<c.options.length){idx=idx.map(i=>keep.indexOf(i));for(const k of ['options','optionMedia','optionNotes'])if(c[k])c[k]=keep.map(i=>c[k][i]);if(!c.optionNotes?.some(Boolean))delete c.optionNotes}}
   if(!idx.length||idx.some(i=>!Number.isInteger(i)||i<0||i>=c.options.length)){idx=[];if(!kill){if(sharing)bad.push(told+': 정답 번호(correctIndices)가 선지 범위를 벗어났어요');else unresolved.push(n+1)}}
   c.correctIndices=idx;c.correctIndex=idx[0]??0;
   // For multiple choice, back holds an optional explanation; never copy the answer token into it.
   c.back=importText(x.back,where,'back');if(!c.explanation&&!x.back&&typeof x.answer==='string'&&idx.length&&x.answer.length>40)c.explanation=x.answer
  }else c.back=importText(x.back??x.answer,where,'back');
  for(const k of ['front','back'])if(!sameWords(c[k+'Html'],c[k]))delete c[k+'Html'];
  return c
 });
 if(bad.length)throw Error(bad.slice(0,3).join(' · ')+(bad.length>3?' · 그 밖에 '+(bad.length-3)+'곳':''));
 // 사진 가리기: a card that says its mask stays one card (oneMask is read while saving, never stored). Older files don't say it: a full set of cards
 // with the same photo and masks is the set the app had made, so its cards take the masks in order; any other card is split into its masks as before.
 {const sets=new Map(),refs=new Map();for(const c of cards){delete c.oneMask;if(c.type!=='occlusion'||!Array.isArray(c.masks)||!c.masks.length)continue;if(!Number.isInteger(c.maskImageIndex)||!c.frontMedia[c.maskImageIndex])delete c.maskImageIndex;
   if(Number.isInteger(c.targetMask)&&c.targetMask>=0&&c.targetMask<c.masks.length){c.oneMask=true;continue}delete c.targetMask;const k=JSON.stringify([c.frontMedia.map(r=>{if(!refs.has(r))refs.set(r,refs.size);return refs.get(r)}),c.masks]);sets.set(k,[...(sets.get(k)||[]),c])}
  for(const l of sets.values()){const n=l[0].masks.length;if(l.length%n===0)l.forEach((c,i)=>{c.targetMask=i%n;c.oneMask=true})}}
 const written=asWritten.map((x,n)=>{const w=writtenFields(x,cards[n].type==='mcq');if(cards[n].type==='mcq'&&!w.includes('explanation')&&cards[n].explanation)w.push('explanation');return w});
 return {cards,written,warnings:unresolved.length?['정답 번호를 확인하지 못한 객관식: '+unresolved.join(', ')+'번 카드. 검토 화면에서 정답 번호를 입력해 주세요.']:[]}
}

/* ---------- Shared drive ----------
 The shared drive is a separate schema-2 state on the server (admin writes, everyone signed in reads).
 Each user keeps a read-only mirror of it inside their own state: folders/decks carry `shared:true`,
 cards belong to a shared deck. Personal study data (ratings, sessions, stars, study settings) stays in
 the user's own state, keyed by the same ids, so it survives every refresh of the mirror. */
export const SHARED_ADMIN='ae56d5ab121bb3daccb70e92e6bb165245396915cb339bed256814badf9ad1c6'; // the admin's email as a hash (shared.mjs adminHash; firestore.rules has the same): the repository is public (user 2026-12-27)
const PERSONAL=new Set(['star','studySettings']);
const sharedDeckIds=s=>new Set(s.decks.filter(d=>d.shared).map(d=>d.id));
export const isSharedDeck=(s,id)=>!!s.decks.find(d=>d.id===id)?.shared;
export const isSharedFolder=(s,id)=>!!s.folders.find(f=>f.id===id)?.shared;
export const isSharedCard=(s,c)=>!!c&&isSharedDeck(s,c.deckId);
const view=x=>JSON.stringify(Object.keys(x).sort().filter(k=>!PERSONAL.has(k)).map(k=>[k,x[k]]));
function sharedSnapshot(s){const ids=sharedDeckIds(s),m=new Map();for(const f of s.folders)if(f.shared)m.set('f:'+f.id,view(f));for(const d of s.decks)if(d.shared)m.set('d:'+d.id,view(d));for(const c of s.cards)if(ids.has(c.deckId))m.set('c:'+c.id,view(c));return m}
/** True when a change touched shared-drive content (anything except the user's own stars/study settings). */
export function sharedChanged(before,after){
 const a=sharedSnapshot(before),b=sharedSnapshot(after);if(a.size!==b.size)return true;for(const [k,v] of a)if(b.get(k)!==v)return true;
 const sf=new Set(after.folders.filter(f=>f.shared).map(f=>f.id));
 return after.folders.some(f=>!f.shared&&sf.has(f.parentId))||after.decks.some(d=>!d.shared&&sf.has(d.folderId))
}
// The admin works in the 공유 드라이브 as in their own (2026-12-28 사용자 '공유 드라이브 나는 즉석해서 수정할 수 있게'): what is made or put inside a shared folder is shared with it.
// had: the ids that were there before; top: new things at the top level belong to the drive too (made on its page)
export function adoptShared(s,had,top=false){const fs=new Map(s.folders.map(f=>[f.id,f]));let more=true;while(more){more=false;for(const f of s.folders)if(!f.shared&&(f.parentId!=null&&fs.get(f.parentId)?.shared||top&&f.parentId==null&&!had.has(f.id))){f.shared=true;more=true}}
 for(const d of s.decks)if(!d.shared&&(d.folderId!=null&&fs.get(d.folderId)?.shared||top&&d.folderId==null&&!had.has(d.id)))d.shared=true;
 for(const [a,k] of [[s.folders,'parentId'],[s.decks,'folderId']])for(const x of a)if(x.shared&&x[k]!=null&&!fs.get(x[k])?.shared)throw Error('공유 드라이브의 자료는 내 폴더로 옮길 수 없어요. 복사해서 넣어 주세요.')}
// what goes onto the drive or off it, deck by deck (upload-card.mjs says it while it is written): → [{name, is:'new'|'changed'|'gone', cards, add, edit, cut, photos, refs}], folders last ({folder:true})
export function sharedDiff(a,b){const by=s=>{const m=new Map();for(const c of s.cards){const l=m.get(c.deckId);l?l.push(c):m.set(c.deckId,[c])}return m},A=by(a),B=by(b),out=[],od=new Map(a.decks.map(d=>[d.id,d])),nd=new Set(b.decks.map(d=>d.id)),refs=l=>[...new Set(l.flatMap(cardRefs))];
 for(const d of b.decks){const o=od.get(d.id),now=B.get(d.id)||[];if(!o){const r=refs(now);out.push({name:d.name,is:'new',cards:now.length,add:0,edit:0,cut:0,photos:r.length,refs:r});continue}
  const was=new Map((A.get(d.id)||[]).map(c=>[c.id,c])),had=new Set(refs([...was.values()])),r=refs(now).filter(k=>!had.has(k));let add=0,edit=0;for(const c of now){const p=was.get(c.id);if(!p)add++;else if(view(p)!==view(c))edit++;was.delete(c.id)}
  if(add||edit||was.size||view(o)!==view(d)||now.some((c,i)=>A.get(d.id)[i]?.id!==c.id))out.push({name:d.name,is:'changed',cards:now.length,add,edit,cut:was.size,photos:r.length,refs:r})}
 for(const d of a.decks)if(!nd.has(d.id))out.push({name:d.name,is:'gone',cards:(A.get(d.id)||[]).length,add:0,edit:0,cut:0,photos:0,refs:[]});
 const of=new Map(a.folders.map(f=>[f.id,f])),nf=new Set(b.folders.map(f=>f.id));for(const f of b.folders)if(!of.has(f.id)||view(of.get(f.id))!==view(f))out.push({name:f.name,folder:true,is:of.has(f.id)?'changed':'new'});for(const f of a.folders)if(!nf.has(f.id))out.push({name:f.name,folder:true,is:'gone'});return out}
// the order things stand in: the drive is written again when only that changed
export function sharedReordered(a,b){const da=sharedDeckIds(a),db=sharedDeckIds(b),pick=(s,k,ok)=>{const o=[];for(const x of s[k])if(ok(x))o.push(x.id);return o},same=(x,y)=>x.length===y.length&&x.every((v,i)=>v===y[i]);
 return !same(pick(a,'folders',f=>f.shared),pick(b,'folders',f=>f.shared))||!same([...da],[...db])||a.cards!==b.cards&&!same(pick(a,'cards',c=>da.has(c.deckId)),pick(b,'cards',c=>db.has(c.deckId)))}
export const SHARED_LOCKED='공유 드라이브 자료는 관리자만 수정할 수 있어요. 내 드라이브로 복사해서 사용하세요.';
/** Replace the mirror with the server's shared state, keeping personal stars and study settings. */
export function applySharedMirror(s,shared){
 const oldF=new Map(s.folders.filter(f=>f.shared).map(f=>[f.id,f])),oldD=new Map(s.decks.filter(d=>d.shared).map(d=>[d.id,d])),oldIds=new Set(oldD.keys());
 const oldC=new Map(s.cards.filter(c=>oldIds.has(c.deckId)).map(c=>[c.id,c]));
 const strip=x=>clone(x), // sourceId is kept: it links a shared card to the card it was published from
 oldRefs=new Set([...oldC.values()].flatMap(cardRefs));
 s.folders=[...s.folders.filter(f=>!f.shared),...shared.folders.map(f=>({...strip(f),shared:true,star:!!oldF.get(f.id)?.star}))];
 s.decks=[...s.decks.filter(d=>!d.shared),...shared.decks.map(d=>{const o=oldD.get(d.id),n={...strip(d),shared:true};delete n.star;if(o?.studySettings)n.studySettings=clone(o.studySettings);return n})];
 s.cards=[...s.cards.filter(c=>!oldIds.has(c.deckId)),...shared.cards.map(c=>({...strip(c),star:!!oldC.get(c.id)?.star}))];
 for(const c of shared.cards)for(const ref of cardRefs(c))if(shared.media[ref]&&!s.media[ref])s.media[ref]=clone(shared.media[ref]);
 // Only photos that belonged to the old mirror and are no longer used anywhere are dropped.
 if(oldRefs.size){const used=new Set([...s.cards,...s.trash.flatMap(e=>arr(e.cards).map(r=>r.item))].flatMap(cardRefs));for(const ref of oldRefs)if(!used.has(ref))delete s.media[ref]}
 return s
}
/** Admin editing the shared drive in place: rebuild the server's shared state from this account's mirror.
 Personal fields (stars, study settings) are left out; each item's sourceId (link to the admin's own original) is kept from the server copy. */
export function mirrorToShared(sh,s){
 const src=new Map([...sh.folders,...sh.decks].map(x=>[x.id,x.sourceId])),keepSource=(x,y)=>{if(src.get(x.id))y.sourceId=src.get(x.id);return y};
 const deckIds=new Set(s.decks.filter(d=>d.shared).map(d=>d.id));
 sh.folders=s.folders.filter(f=>f.shared).map(f=>{const y=clone(f);delete y.shared;delete y.star;return keepSource(f,y)});
 sh.decks=s.decks.filter(d=>d.shared).map(d=>{const y=clone(d);delete y.shared;delete y.star;delete y.studySettings;return keepSource(d,y)});
 sh.cards=s.cards.filter(c=>deckIds.has(c.deckId)).map(c=>{const y=clone(c);y.star=false;return y});
 const refs=new Set(sh.cards.flatMap(cardRefs));sh.media=Object.fromEntries([...refs].filter(r=>s.media[r]||sh.media?.[r]).map(r=>[r,clone(s.media[r]||sh.media[r])]));
 return sh
}
/** Copy shared folders/decks into the user's own drive (new ids, no link back, no study history). */
export function copySharedToMine(s,items,target=null){
 if(target!==null&&(!s.folders.some(f=>f.id===target)||isSharedFolder(s,target)))throw Error('폴더 없음');
 const made=[];
 const copyDeck=(d,folderId)=>{const nd={id:id(),name:uniqueName(s,'deck',d.name,folderId),folderId,color:d.color,description:d.description||'',createdAt:Date.now(),star:false};if(d.studySettings)nd.studySettings=clone(d.studySettings);s.decks.push(nd);
  for(const c of s.cards.filter(c=>c.deckId===d.id)){const n=clone(c);n.id=id();n.deckId=nd.id;n.star=false;delete n.linkedRoot;delete n.origin;delete n.sourceId;s.cards.push(n)}return nd};
 const copyFolder=(f,parentId)=>{const nf={id:id(),name:uniqueName(s,'folder',f.name,parentId),parentId,color:f.color,star:false,createdAt:Date.now()};s.folders.push(nf);
  for(const sub of s.folders.filter(x=>x.parentId===f.id&&x.shared))copyFolder(sub,nf.id);for(const d of s.decks.filter(x=>x.folderId===f.id&&x.shared))copyDeck(d,nf.id);return nf};
 for(const {kind,id:xid} of items){const x=(kind==='folder'?s.folders:s.decks).find(v=>v.id===xid&&v.shared);if(!x)continue;made.push({kind,id:(kind==='folder'?copyFolder(x,target):copyDeck(x,target)).id})}
 if(!made.length)throw Error('복사할 공유 자료가 없어요.');return made
}
/** Admin: put own folders/decks into the shared state. Republishing the same source keeps shared ids (so everyone's study records stay). */
export function publishToShared(shared,mine,items){
 const fset=new Set(),dset=new Set();
 for(const {kind,id:xid} of items){if(kind==='folder'){const f=mine.folders.find(x=>x.id===xid&&!x.shared);if(!f)continue;for(const k of descendants(mine,f.id))fset.add(k);for(const d of mine.decks)if(fset.has(d.folderId)&&!d.shared)dset.add(d.id)}else if(kind==='deck'){const d=mine.decks.find(x=>x.id===xid&&!x.shared);if(d)dset.add(d.id)}}
 if(!fset.size&&!dset.size)throw Error('올릴 덱이나 폴더를 선택하세요.');
 if(mine.decks.some(d=>dset.has(d.id)&&d.lock))throw Error('잠금 덱은 공유 드라이브에 올릴 수 없어요. 로그인한 사람 모두가 보는 곳이에요.');
 const bySrc=(a,src)=>a.find(x=>x.sourceId===src);
 const folderMap=new Map();for(const fid of fset)folderMap.set(fid,bySrc(shared.folders,fid)?.id||id());
 const mapParent=p=>p==null?null:folderMap.get(p)||bySrc(shared.folders,p)?.id||null;
 for(const fid of fset){const f=mine.folders.find(x=>x.id===fid),sid=folderMap.get(fid),o=shared.folders.find(x=>x.id===sid),n={id:sid,sourceId:fid,name:f.name,parentId:mapParent(f.parentId),color:f.color,createdAt:o?.createdAt||Date.now()};if(o)Object.assign(o,n);else shared.folders.push(n)}
 for(const did of dset){const d=mine.decks.find(x=>x.id===did),old=bySrc(shared.decks,did),sid=old?.id||id(),n={id:sid,sourceId:did,name:d.name,folderId:mapParent(d.folderId),color:d.color,description:d.description||'',createdAt:old?.createdAt||Date.now()};if(d.studySettings)n.studySettings=clone(d.studySettings);
  if(old){for(const k of Object.keys(old))delete old[k];Object.assign(old,n)}else shared.decks.push(n);
  const prev=new Map(shared.cards.filter(c=>c.deckId===sid&&c.sourceId).map(c=>[c.sourceId,c.id]));
  shared.cards=shared.cards.filter(c=>c.deckId!==sid);
  for(const c of mine.cards.filter(c=>c.deckId===did)){const n=clone(c);n.sourceId=c.id;n.id=prev.get(c.id)||id();n.deckId=sid;n.star=false;delete n.linkedRoot;delete n.origin;shared.cards.push(n);for(const ref of cardRefs(c))if(mine.media[ref])shared.media[ref]=clone(mine.media[ref])}
 }
 collectMedia(shared);validate(shared);return{folders:fset.size,decks:dset.size}
}
/** Admin: take a shared folder (with everything inside) or deck off the shared drive. */
export function removeFromShared(shared,kind,xid){
 if(kind==='folder'){if(!shared.folders.some(f=>f.id===xid))throw Error('공유 폴더 없음');const fs=descendants(shared,xid),ds=new Set(shared.decks.filter(d=>fs.has(d.folderId)).map(d=>d.id));shared.folders=shared.folders.filter(f=>!fs.has(f.id));shared.decks=shared.decks.filter(d=>!ds.has(d.id));shared.cards=shared.cards.filter(c=>!ds.has(c.deckId))}
 else{if(!shared.decks.some(d=>d.id===xid))throw Error('공유 덱 없음');shared.decks=shared.decks.filter(d=>d.id!==xid);shared.cards=shared.cards.filter(c=>c.deckId!==xid)}
 collectMedia(shared);validate(shared);return shared
}
/** Copies of the given cards in other (non-shared) decks, found through copy links — for "delete there too?". */
export function linkedDeletePlan(s,cardIds,deckId,extra=[],{includeShared=false}={}){
 const graph=linkedGraph(s,extra),gone=new Set(cardIds),seen=new Set(),targets=[];
 for(const id of cardIds)for(const other of graph(id)){if(gone.has(other)||seen.has(other))continue;const c=s.cards.find(x=>x.id===other);if(!c||c.deckId===deckId||!includeShared&&isSharedDeck(s,c.deckId))continue;seen.add(other);targets.push({id:c.id,deckId:c.deckId,before:JSON.stringify(c)})}
 return targets.length?[{sourceId:'delete',patch:{},targets}]:[]
}
export function linkedDeleteIds(s,plan,decks){const wanted=new Set(decks||[]);return plan.flatMap(e=>e.targets).filter(t=>wanted.has(t.deckId)&&s.cards.some(c=>c.id===t.id)).map(t=>t.id)}

// ── Sync merge (2026-12-11) ───────────────────────────────────────────────────────────────────────────
// Two devices saved from the same starting point (base). Instead of asking which one to keep, combine them:
// whatever this device changed since the base is applied on top of the server copy, unless the server changed
// the same thing too (then the server copy stays, except study records, which go by the newest event).
// Pure: base/local/server are full states; returns a new state.
const stable=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(n=>[n,x[n]])):x);
const same=(a,b)=>stable(a)===stable(b);
function mergeById(base,local,server){
 const B=new Map(arr(base).map(x=>[x.id,x])),L=new Map(arr(local).map(x=>[x.id,x])),S=new Map(arr(server).map(x=>[x.id,x]));
 const pick=new Map();
 for(const id of new Set([...B.keys(),...L.keys(),...S.keys()])){
  const b=B.get(id),l=L.get(id),s=S.get(id),lChanged=l!==undefined&&(b===undefined||!same(l,b)),lDeleted=b!==undefined&&l===undefined,sChanged=s!==undefined&&(b===undefined||!same(s,b)),sDeleted=b!==undefined&&s===undefined;
  if(lDeleted){if(sChanged)pick.set(id,clone(s));continue} // deleted here: gone, unless the server edited it meanwhile (keep that edit)
  if(sDeleted){if(lChanged)pick.set(id,clone(l));continue} // deleted on the server: gone, unless edited here (keep this edit)
  if(lChanged&&sChanged&&!same(l,s)&&b!==undefined){const o={};for(const k of new Set([...Object.keys(b),...Object.keys(l),...Object.keys(s)])){const lk=!same(l[k],b[k]);const v=lk&&same(s[k],b[k])?l[k]:s[k];if(v!==undefined)o[k]=clone(v)}pick.set(id,o);continue} // both edited: field by field
  if(lChanged&&!sChanged)pick.set(id,clone(l));else if(s!==undefined)pick.set(id,clone(s));else if(l!==undefined)pick.set(id,clone(l))
 }
 // order: this device's reordering wins when the server kept the base order; new items sit after their neighbour
 const ids=x=>arr(x).map(y=>y.id),bo=ids(base),lo=ids(local),so=ids(server),primary=same(lo,bo)?so:same(so,bo)?lo:so,secondary=primary===so?lo:so;
 const out=primary.filter(id=>pick.has(id));const placed=new Set(out);
 for(const [i,id] of secondary.entries()){if(placed.has(id)||!pick.has(id))continue;let at=0;for(let j=i-1;j>=0;j--){const k=out.indexOf(secondary[j]);if(k>=0){at=k+1;break}}out.splice(at,0,id);placed.add(id)}
 for(const id of pick.keys())if(!placed.has(id))out.push(id);
 return out.map(id=>pick.get(id))
}
function mergeKeys(base,local,server,both=(k,l,s)=>s){
 const b=base||{},l=local||{},s=server||{},out={};
 for(const k of new Set([...Object.keys(b),...Object.keys(l),...Object.keys(s)])){
  const lc=!same(l[k],b[k]),sc=!same(s[k],b[k]);const v=lc&&!sc?l[k]:lc&&sc&&!same(l[k],s[k])?both(k,l[k],s[k]):s[k];if(v!==undefined)out[k]=clone(v)
 }
 return out
}
// 학습 포인트(settings.points = {earned:{기기:누적},spent:{기기:누적}}): 기기 칸마다 큰 값 — 누적값이라 두 번 세지도 잃지도 않는다(base는 안 봄)
export function mergePoints(a,b){if(!(a&&typeof a==='object')&&!(b&&typeof b==='object'))return undefined;const out={earned:{},spent:{}};for(const side of ['earned','spent'])for(const src of [a?.[side],b?.[side]])if(src&&typeof src==='object')for(const [k,v] of Object.entries(src)){const n=Math.max(0,Math.floor(Number(v)||0));if(n>(out[side][k]||0))out[side][k]=n}return out}
// 타이머(settings.timer, 2026-12-23 사용자 '폰이랑 컴퓨터 이어서 볼 수 있게'): the list, the goal and the times of timer.mjs, shared between devices.
//  {v:1, goal:[ms,t], order:[t,[deck id…]], items:{<deck id>:{on,t, done,dt, r, ms:{<기기>:ms}}}, log:{e, d:{<YYYY-MM-DD>:{<deck id>:{<기기>:ms}}}}}
// Like 학습 포인트 the base is not looked at, so merging twice or in any order gives the same thing and no second is lost or counted twice:
//  · a time is one number per device, and only that device raises it → the larger one wins (ms of a row, log of a day)
//  · a row's times belong to a round r (초기화 starts a new one): the later round wins whole, the same round goes device by device
//  · 목표 시각 (2026-12-28): until:[at,t,{<deck id>:[r,ms]}], there only once it was used. at = the moment aimed at, 0 = back to 목표 시간, 1 = 목표 시각 chosen with no time in it yet;
//    the last part is what each row had when it was set, so a deck's share counts from then on. Whichever was set last wins whole.
//  · 시작 (2026-12-28): run:[at,t,{<deck id>:[r,ms,done]}], there only once the timer was started. at = when it was started (0 = not since the last 초기화), and what each row had then: its time
//    and its 학습 완료 cards, so the pace counts from the start on. The later start wins whole; copies of the same start are put together, the lower count of a deck standing.
//  · 담기/빼기 (on,t), ✓ (done,dt), 목표 시간 (goal) and the order of the rows: whichever was set last. log.e: 기록 지우기 starts a new book.
//  · 쉰 시간 (2026-12-28): log.s:{<day>:[from,to,from,to…]}, there only once something was studied since — the seconds of that day a card was being studied, on any device (the two
//    copies' stretches are simply laid over each other). What lies between them is the rest; a stretch away of TIMER_AWAY or more is the end of a sitting (sleep), not a rest.
//    After TIMER_SPAN_DAYS only the day's rest is kept, one number.
export const TIMER_AWAY=4*3600,TIMER_NEAR=10,TIMER_SPAN_DAYS=30;
export function timerSpans(...lists){const all=[];for(const l of lists)for(let i=0;i+1<l.length;i+=2)all.push([l[i],l[i+1]]);all.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const out=[];for(const [a,b] of all){const n=out.length;if(n&&a-out[n-1]<=TIMER_NEAR)out[n-1]=Math.max(out[n-1],b);else out.push(a,b)}return out}
const tDayNo=day=>{const [y,m,d]=day.split('-').map(Number);return Date.UTC(y,m-1,d)/86400000};
// a day's rest in seconds; the way over midnight belongs to the evening it began in
export function timerRest(s,day){const l=s?.[day];if(!Array.isArray(l))return l||0;let n=0;const add=v=>{if(v>TIMER_NEAR&&v<TIMER_AWAY)n+=v};for(let i=1;i+1<l.length;i+=2)add(l[i+1]-l[i]);
 const next=new Date((tDayNo(day)+1)*86400000).toISOString().slice(0,10),m=s[next];if(l.length&&Array.isArray(m)&&m.length)add(86400-l[l.length-1]+m[0]);return n}
export const TIMER_LOG_DAYS=400,TIMER_ITEM_MAX=300,TIMER_OFF_MAX=1000,TIMER_DAY_DECKS=400;
const tInt=n=>{n=Math.floor(Number(n));return n>0?Math.min(n,8.64e15):0} /* 8.64e15: the last ms a Date can hold — a time can always be followed by a later one */,tObj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:null;
const tSlots=v=>{const out={};for(const [k,n] of Object.entries(tObj(v)||{}))if(k&&k.length<=40&&tInt(n))out[k]=tInt(n);return out};
const tMax=(a,b)=>{const out={...a};for(const [k,n] of Object.entries(b))if(n>(out[k]||0))out[k]=n;return out};
export const timerDay=t=>{const d=new Date(t),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())};
// A clean copy (null when there is nothing to keep). Left out, the same ones on every device: days older than TIMER_LOG_DAYS or after tomorrow, a day's decks past TIMER_DAY_DECKS,
// rows on the list past TIMER_ITEM_MAX, and — counted apart, so a full list never pushes them out (2026-12-23 review: cleared rows came back) — taken-off rows past TIMER_OFF_MAX.
export function timerDoc(v,now=Date.now()){v=tObj(v);if(!v)return null;const out={v:1,goal:[0,0],order:[0,[]],items:{},log:{e:0,d:{}}};
 if(Array.isArray(v.goal))out.goal=[Math.min(tInt(v.goal[0]),86400000),tInt(v.goal[1])];
 if(Array.isArray(v.until)&&tInt(v.until[1])){const was={};for(const [id,b] of Object.entries(tObj(v.until[2])||{}).sort((a,b)=>a[0]<b[0]?-1:1).slice(0,TIMER_ITEM_MAX))if(id&&Array.isArray(b)&&tInt(b[1]))was[id]=[tInt(b[0]),tInt(b[1])];out.until=[tInt(v.until[0]),tInt(v.until[1]),was]}
 if(Array.isArray(v.run)&&tInt(v.run[1])){const was={};for(const [id,b] of Object.entries(tObj(v.run[2])||{}).sort((a,b)=>a[0]<b[0]?-1:1).slice(0,TIMER_ITEM_MAX*2))if(id&&Array.isArray(b))was[id]=[tInt(b[0]),tInt(b[1]),tInt(b[2])];out.run=[tInt(v.run[0]),tInt(v.run[1]),was]}
 if(Array.isArray(v.order)&&Array.isArray(v.order[1]))out.order=[tInt(v.order[0]),[...new Set(v.order[1].filter(x=>typeof x==='string'&&x))].slice(0,TIMER_ITEM_MAX)];
 const rows=[];for(const [id,x] of Object.entries(tObj(v.items)||{})){if(!id||!tObj(x))continue;rows.push([id,{on:!!x.on,t:tInt(x.t),done:!!x.done,dt:tInt(x.dt),r:tInt(x.r),ms:tSlots(x.ms)}])}
 rows.sort((a,b)=>b[1].t-a[1].t||(a[0]<b[0]?-1:1));for(const [id,x] of [...rows.filter(r=>r[1].on).slice(0,TIMER_ITEM_MAX),...rows.filter(r=>!r[1].on).slice(0,TIMER_OFF_MAX)])out.items[id]=x;
 const lg=tObj(v.log),first=timerDay(now-TIMER_LOG_DAYS*86400000),lastDay=timerDay(now+2*86400000);out.log.e=tInt(lg?.e);
 for(const [day,decks] of Object.entries(tObj(lg?.d)||{})){if(!/^\d{4}-\d\d-\d\d$/.test(day)||day<first||day>lastDay||!tObj(decks))continue;const o={};for(const id of Object.keys(decks).sort().slice(0,TIMER_DAY_DECKS)){const c=tSlots(decks[id]);if(id&&Object.keys(c).length)o[id]=c}if(Object.keys(o).length)out.log.d[day]=o}
 const raw={};for(const [day,l] of Object.entries(tObj(lg?.s)||{}).sort((a,b)=>a[0]<b[0]?-1:1)){if(!/^\d{4}-\d\d-\d\d$/.test(day)||day<first||day>lastDay)continue;if(!Array.isArray(l)){if(tInt(l))raw[day]=Math.min(tInt(l),86400);continue}
  const ok=[];for(let i=0;i+1<l.length&&i<2000;i+=2){const a=Math.min(tInt(l[i]),86400),b=Math.min(tInt(l[i+1]),86400);if(b>a)ok.push(a,b)}if(ok.length)raw[day]=timerSpans(ok)}
 const old=timerDay(now-TIMER_SPAN_DAYS*86400000);for(const day of Object.keys(raw)){const v=day<old?timerRest(raw,day):raw[day];if(v)(out.log.s??={})[day]=v}
 const empty=!out.goal[1]&&!out.until&&!out.run&&!out.order[0]&&!rows.length&&!out.log.e&&!Object.keys(out.log.d).length&&!out.log.s;return empty?null:out}
const tLater=(a,b)=>a[0]!==b[0]?(a[0]>b[0]?a:b):JSON.stringify(a)>=JSON.stringify(b)?a:b; // [t,…] pairs: the later one, and the same one on every device when the times are equal
export function mergeTimer(a,b,now=Date.now()){const A=timerDoc(a,now),B=timerDoc(b,now);if(!A||!B)return A||B;
 const g=tLater([A.goal[1],A.goal[0]],[B.goal[1],B.goal[0]]),out={v:1,goal:[g[1],g[0]],order:tLater(A.order,B.order),items:{},log:{e:Math.max(A.log.e,B.log.e),d:{}}};
 if(A.until||B.until){const u=tLater(...[A.until,B.until].map(x=>x?[x[1],x[0],x[2]]:[0,0,{}]));out.until=[u[1],u[0],u[2]]}
 if(A.run||B.run){const x=A.run||B.run,y=B.run||A.run;if(x[0]!==y[0]||x[1]!==y[1])out.run=(x[1]-y[1]||x[0]-y[0])>0?x:y;else{const was={...x[2]};for(const [id,b] of Object.entries(y[2])){const a=was[id];was[id]=!a||b[0]>a[0]?b:a[0]>b[0]?a:[a[0],Math.min(a[1],b[1]),Math.min(a[2],b[2])]}out.run=[x[0],x[1],was]}}
 for(const id of new Set([...Object.keys(A.items),...Object.keys(B.items)])){const x=A.items[id],y=B.items[id];if(!x||!y){out.items[id]=x||y;continue}
  const on=tLater([x.t,x.on],[y.t,y.on]),dn=tLater([x.dt,x.done],[y.dt,y.done]);out.items[id]={on:on[1],t:on[0],done:dn[1],dt:dn[0],r:Math.max(x.r,y.r),ms:x.r===y.r?tMax(x.ms,y.ms):x.r>y.r?x.ms:y.ms}}
 for(const L of [A.log,B.log]){if(L.e!==out.log.e)continue;for(const [day,decks] of Object.entries(L.d)){const o=out.log.d[day]||(out.log.d[day]={});for(const [id,sl] of Object.entries(decks))o[id]=tMax(o[id]||{},sl)}
  for(const [day,l] of Object.entries(L.s||{})){const s=out.log.s??={},had=s[day];s[day]=had===undefined?l:Array.isArray(had)&&Array.isArray(l)?timerSpans(had,l):Array.isArray(had)?l:Array.isArray(l)?had:Math.max(had,l)}}
 return timerDoc(out,now)}
// 잠금 덱 (vault.mjs): an encrypted card is taken whole from one side, never half of each. Locked on one device while the other changed its words: the changed words win
// (nothing typed is lost) and are encrypted again with the next save here.
function mergeLocked(out,base,local,server){if(![base,local,server].some(s=>arr(s?.cards).some(c=>c.enc)))return;const map=s=>new Map(arr(s?.cards).map(c=>[c.id,c])),B=map(base),L=map(local),S=map(server),KEEP=['id','deckId','star','origin','linkedRoot','sourceId'];
 const core=c=>{const o={...c};for(const k of KEEP)delete o[k];return o};
 out.cards=out.cards.map(c=>{const l=L.get(c.id),s=S.get(c.id),b=B.get(c.id);if(!l||!s||!l.enc&&!s.enc)return c;let from=s;if(!same(core(l),core(s))){if(!!l.enc===!!s.enc)from=b&&same(core(s),core(b))?l:s;else{const plainSide=l.enc?s:l,sealedSide=l.enc?l:s;from=!b?s:b.enc?(sealedSide.enc!==b.enc?sealedSide:plainSide):!same(core(plainSide),core(b))?plainSide:sealedSide}}
  const o=clone(core(from));for(const k of KEEP)if(c[k]!==undefined)o[k]=clone(c[k]);return o})}
const eventKey=e=>[e?.id,e?.time,e?.rating,e?.attemptId??''].join('|');
export function mergeStates(base,local,server){
 const {media:_m,...rest}=server||{},out=clone(rest); // photos are shared, not copied (a 50 MB+ library copied twice at once crashed iPhones, 2026-12-21)
 for(const k of ['folders','decks','cards','trash'])out[k]=mergeById(base?.[k],local?.[k],server?.[k]);
 // events: the server's, minus the ones removed here (학습 초기화), plus the ones added here
 const bk=new Set(arr(base?.events).map(eventKey)),lk=new Set(arr(local?.events).map(eventKey)),sk=new Set(arr(server?.events).map(eventKey));
 out.events=[...arr(server?.events).filter(e=>!(bk.has(eventKey(e))&&!lk.has(eventKey(e)))).map(clone),...arr(local?.events).filter(e=>!bk.has(eventKey(e))&&!sk.has(eventKey(e))).map(clone)];
 // ratings: per card; when both devices rated the same card differently, the newer rating wins
 const last=(list,id)=>arr(list).reduce((t,e)=>e?.id===id&&Number(e.time)>t?Number(e.time):t,0);
 out.ratings=mergeKeys(base?.ratings,local?.ratings,server?.ratings,(id,l,s)=>last(local?.events,id)>last(server?.events,id)?l:s);
 mergeLocked(out,base,local,server);
 // a photo the server let go of since (its deck was locked, a deletion) does not come back with this device's copy unless a card here still uses it
 const used=new Set([...out.cards,...arr(out.trash).flatMap(e=>arr(e.cards).map(r=>r.item))].flatMap(cardRefs));
 out.media={...(server?.media||{})};for(const k of new Set(arr(server?.cards).flatMap(cardRefs)))if(!used.has(k))delete out.media[k]; // nor does one stay that only the server's cards used (a deck locked here): the save would go on naming its readable copy
 for(const [k,v] of Object.entries(local?.media||{}))if(!out.media[k]&&!isLink(k)&&(used.has(k)||!base?.media?.[k]))out.media[k]=clone(v);
 // settings: key by key; study sessions deck by deck (this device's wins when both moved — it is the one in hand)
 const bs=base?.settings||{},ls=local?.settings||{},ss=server?.settings||{};
 out.settings=mergeKeys(bs,ls,ss,(k,l,s)=>k==='sessions'?s:l);
 out.settings.sessions=mergeKeys(bs.sessions,ls.sessions,ss.sessions,(k,l)=>l);
 const pts=mergePoints(ls.points,ss.points);if(pts)out.settings.points=pts;
 const tm=mergeTimer(ls.timer,ss.timer);if(tm)out.settings.timer=tm;else delete out.settings.timer;
 // a card or deck may only point at things that exist
 const decks=new Set(out.decks.map(d=>d.id)),folders=new Set(out.folders.map(f=>f.id));
 for(const f of out.folders)if(f.parentId!=null&&!folders.has(f.parentId))f.parentId=null;
 for(const d of out.decks)if(d.folderId!=null&&!folders.has(d.folderId))d.folderId=null;
 // a card added/edited here whose deck went away on the other device brings its deck back (nothing typed is lost)
 for(const c of out.cards)if(!decks.has(c.deckId)){const d=arr(local?.decks).find(x=>x.id===c.deckId)||arr(base?.decks).find(x=>x.id===c.deckId);if(d){const n=clone(d);if(n.folderId!=null&&!folders.has(n.folderId))n.folderId=null;out.decks.push(n);decks.add(n.id)}}
 out.cards=out.cards.filter(c=>decks.has(c.deckId));const cards=new Set(out.cards.map(c=>c.id)); // ratings of cards that are gone are kept, like everywhere else
 for(const [deckId,sess] of Object.entries(out.settings.sessions||{})){if(!decks.has(deckId)){delete out.settings.sessions[deckId];continue}if(Array.isArray(sess?.ids)){const before=sess.ids.length;sess.ids=sess.ids.filter(id=>cards.has(id));if(sess.ids.length!==before)sess.i=Math.min(sess.i||0,Math.max(0,sess.ids.length-1))}}
 return out
}

// ── 풀이 방식 (user 2026-12-20 '주관식↔객관식 자유롭게, 실루엣은 스위치'): a deck's studySettings.answerMode ('mcq' | 'text', else as made)
// and studySettings.silhouette change only how a card is SHOWN while studying; the stored card never changes. Same card id, same records.
const studyMemo=new WeakMap();
const plainAnswer=v=>String(v??'').replace(/<[^>]*>/g,' ').replace(/\s*\n+\s*/g,' / ').replace(/\s+/g,' ').trim();
const looseKey=v=>normalizeText(v).replace(/[\s.,;:·()[\]{}'"`~!?/\\-]+/g,'');
function seeded(str){let h=2166136261;for(const ch of String(str)){h^=ch.codePointAt(0);h=Math.imul(h,16777619)}return()=>{h+=0x6D2B79F5;let t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
function cardAnswers(c){if(c.type==='mcq')return answerIndices(c).map(i=>plainAnswer(c.options?.[i])).filter(t=>t&&!choiceMarkerOnly(t));if(['basic','text','image'].includes(c.type))return [plainAnswer(c.back)].filter(Boolean);return []}
const shape=t=>[/[가-힣]/.test(t),/[A-Za-z]/.test(t),/\d/.test(t)];
// other cards' answers that look like this one (same deck), nearest first with a little seeded luck — used as wrong choices
function otherAnswers(s,c,answer,own,rnd,n){
 const seen=new Set(own.map(looseKey)),pool=[],sa=shape(answer);
 for(const x of s.cards){if(x.deckId!==c.deckId||x.id===c.id)continue;for(const t of cardAnswers(x)){const k=looseKey(t);if(!k||seen.has(k)||t.length>140)continue;seen.add(k);const sx=shape(t);pool.push({t,score:Math.abs(t.length-answer.length)/Math.max(t.length,answer.length,1)+(sx[0]!==sa[0]?.6:0)+(sx[1]!==sa[1]?.4:0)+(sx[2]!==sa[2]?.25:0)})}}
 pool.sort((a,b)=>a.score-b.score||(rnd()-.5));const near=pool.slice(0,Math.max(8,n+3));
 for(let i=near.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[near[i],near[j]]=[near[j],near[i]]}
 return near.slice(0,n).map(x=>x.t)
}
function asChoice(s,c,n=5){
 const answer=plainAnswer(c.back);if(!answer||answer.length>140)return null;
 const rnd=seeded(c.id),others=otherAnswers(s,c,answer,[answer,...(c.accepted||[])],rnd,n-1);if(!others.length)return null;
 const options=[answer,...others];for(let i=options.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[options[i],options[j]]=[options[j],options[i]]}
 const v={...c,type:'mcq',options,correctIndex:options.indexOf(answer),back:'',backHtml:'',studyAs:'mcq',from:c.type};delete v.correctIndices;delete v.optionNotes;delete v.optionMedia;delete v.accepted;delete v.silhouette;return v
}
// a card that already is 객관식 follows the picked count too (user 2026-12-22 '이미 객관식인 것들도 선지 개수 선택'): every right choice stays, wrong ones
// are taken out or added from the deck's other answers. Left as made when the choices lean on each other or on a picture (①, 모두, ㄱ·ㄴ), and
// nothing is added to a '아닌 것은?' question — another card's answer could be right there too.
const LEANS=/^\s*(?:모두|전부)\s*$|(?:모두|전부)\s*(?:맞|옳|정답|해당|틀|아니)|위의?\s*(?:보기|선지|항목|것|모두|전부)|해당\s*없|정답\s*없|둘\s*다|[\u2460-\u2473]|[ㄱ-ㅎ]\s*(?:[,.·ㆍ)]|$)|\b(?:all|none|both|neither) of (?:the|these|them)\b|\ball above\b|^\s*both\b|\b[A-E] (?:and|or) [A-E]\b/i,
 NEGATIVE=/아닌|아니|않|틀린|잘못|옳지|부적절|부적합|거리가\s*먼|제외|except|\bnot\b|incorrect|\bfalse\b|\bleast\b|unlikely/i,asked=t=>String(t||'').replace(/<[^>]*>/g,' ').split(/(?<=[.?!])\s+|\n+/).map(x=>x.trim()).filter(Boolean).slice(-1)[0]||''; // only the question itself: a case story may well say '…하지 않았다' / 'did not'
function resizeChoices(s,c,n){
 const opts=(c.options||[]).map(v=>String(v??'')),right=answerIndices(c),has=i=>(c.optionMedia?.[i]||[]).length>0;
 if(!validAnswers(c)||opts.some((t,i)=>LEANS.test(t)||choiceMarkerOnly(t)&&!has(i)))return c;
 const want=Math.max(n,right.length+1),rnd=seeded(c.id+'|n');let keep=opts.map((_,i)=>i),extra=[];
 if(want<opts.length){const wrong=keep.filter(i=>!right.includes(i));for(let i=wrong.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[wrong[i],wrong[j]]=[wrong[j],wrong[i]]}const stay=new Set([...right,...wrong.slice(0,want-right.length)]);keep=keep.filter(i=>stay.has(i))}
 else if(want>opts.length){const answer=plainAnswer(opts[right[0]]);if(!answer||answer.length>140||opts.some((_,i)=>has(i))||NEGATIVE.test(asked(c.front)))return c;extra=otherAnswers(s,c,answer,opts.map(plainAnswer),rnd,want-opts.length)}
 if(keep.length===opts.length&&!extra.length)return c;
 const rows=keep.map(i=>({t:c.options[i],i}));for(const t of extra)rows.splice(Math.floor(rnd()*(rows.length+1)),0,{t,i:-1});
 const at=rows.map((r,k)=>right.includes(r.i)?k:-1).filter(k=>k>=0),v={...c,options:rows.map(r=>r.t),correctIndex:at[0],studyAs:'mcq',from:'mcq'};delete v.correctNumbers;
 if(at.length>1)v.correctIndices=at;else delete v.correctIndices;
 if(Array.isArray(c.optionNotes))v.optionNotes=rows.map(r=>c.optionNotes[r.i]||'');if(Array.isArray(c.optionMedia))v.optionMedia=rows.map(r=>c.optionMedia[r.i]||[]);return v
}
function asWritten(c){
 const right=answerIndices(c),texts=right.map(i=>plainAnswer(c.options?.[i]));if(!texts.length||texts.some((t,k)=>!t||choiceMarkerOnly(t)||(c.optionMedia?.[right[k]]||[]).length))return null;
 const exp=[String(c.back||'').trim(),String(c.explanation||'').trim()].filter(Boolean).join('\n\n');
 const v={...c,type:'text',back:texts.join(', '),backHtml:'',accepted:[],explanation:exp,studyAs:'text',from:'mcq'};if(texts.length>1)v.answerParts=texts; /* several answers: typed in any order (grade) — only on this view, never saved */delete v.options;delete v.correctIndex;delete v.correctIndices;delete v.optionNotes;delete v.optionMedia;return v
}
// 객관식으로 학습: how many choices (the answer + n-1 other answers of the deck), 4 · 5 · 15 or any 2–30 (user 2026-12-20); 5 when not set
// 문제당 시간 제한 in seconds, 0 = none (limit.mjs)
export const LIMIT_MIN=3,LIMIT_MAX=600,timeLimitOf=st=>{const n=Math.round(Number(st?.timeLimit));return n>=LIMIT_MIN&&n<=LIMIT_MAX?n:0};
export const choiceCountOf=st=>{const n=Math.round(Number(st?.choiceCount));return n>=2&&n<=30?n:5};
// A card made with the old 사진 가리기 is studied like any photo with 가림 칸 (one look and one motion for both, 2026-12-27): its asked box is the ?, the others stay covered (keep) as they always did.
const asCovered=c=>{const at=c.maskImageIndex||0,ask=c.targetMask??0,v={...c,type:'image',from:'occlusion',masks:arr(c.masks).map((m,k)=>({...m,i:at,kind:k===ask?'ask':'hide',...(k!==ask&&{keep:true})}))};delete v.targetMask;delete v.maskImageIndex;return v};
export function studyCard(s,c){
 if(!c)return c;const old=c.type==='occlusion'&&arr(c.frontMedia).length>0;const st=s.decks.find(d=>d.id===c.deckId)?.studySettings||{},mode=st.answerMode==='mcq'||st.answerMode==='text'?st.answerMode:'',sil=st.silhouette===true,n=choiceCountOf(st);
 if(!mode&&!sil&&!c.silhouette&&!old)return c;const sig=mode+'|'+sil+'|'+n,hit=studyMemo.get(c);if(hit&&hit.sig===sig&&hit.cards===s.cards)return hit.v;
 let v=old?asCovered(c):c;if(v.silhouette){v={...v};delete v.silhouette} // 실루엣 카드는 없앰 (user 2026-12-21 '실루엣 카드들 전부 주관식으로, 실루엣은 그 기능으로'): an old card made as 실루엣 is a plain 주관식 photo card — only the deck's 실루엣으로 학습 shows shadows
 if(mode==='mcq'&&['basic','text','image'].includes(v.type))v=asChoice(s,v,n)||v;else if(mode==='mcq'&&v.type==='mcq')v=resizeChoices(s,v,n);else if(mode==='text'&&v.type==='mcq')v=asWritten(v)||v;
 if(sil&&['basic','text','image'].includes(v.type)&&(v.frontMedia||[]).length&&!v.silhouette&&!photoMasks(v).length)v={...v,silhouette:true};
 studyMemo.set(c,{sig,cards:s.cards,v});return v
}
