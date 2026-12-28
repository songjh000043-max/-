// A deck of 내 드라이브 and the deck it was put up as on the 공유 드라이브 (sourceId, written by publishToShared) are two copies. The admin edits either one
// and is asked whether the other gets the same change (2026-12-28 사용자 '바로 공유 드라이브에도 적용되게 할지 물어보게. 공유드라이브에서 수정해도 마찬가지').
// Only what was changed goes over — the two may differ in other places. Cards keep their ids, so everyone's study records stay.
import {clone,id,uniqueName,trashItems,restorePart,cardContentPatch,applyLinkedEdits} from './model.mjs';

const arr=x=>Array.isArray(x)?x:[];const FIELDS={folder:['name','color'],deck:['name','description','color']},same=(a,b)=>(a??'')===(b??''),of=(s,did)=>s.cards.filter(c=>c.deckId===did),byDeck=s=>{const m=new Map();for(const c of s.cards){const a=m.get(c.deckId);if(a)a.push(c);else m.set(c.deckId,[c])}return did=>m.get(did)||[]};
/** Every folder and deck that is both here and there. A locked deck is never offered: the 공유 드라이브 is read by everyone. */
export function pairs(s){const out=[];for(const [kind,list] of [['folder',s.folders],['deck',s.decks]]){const mine=new Map(list.filter(x=>!x.shared).map(x=>[x.id,x]));for(const x of list)if(x.shared&&x.sourceId){const m=mine.get(x.sourceId);if(m&&!m.lock)out.push({kind,mine:m,shared:x})}}return out}

// one direction of one pair: from was edited (before → now), what does to still lack?
function delta(before,now,kind,from,to,up,wasIn,isIn){
 const old=(kind==='folder'?before.folders:before.decks).find(x=>x.id===from.id);if(!old||!!old.shared!==!!from.shared)return null;
 const d={kind,up,from:from.id,to:to.id,name:from.name,fields:FIELDS[kind].filter(k=>!same(old[k],from[k])&&!same(to[k],from[k])),edits:[],added:[],removed:[],order:false};
 if(kind==='deck'){
  const was=wasIn(from.id),is=isIn(from.id),there=isIn(to.id),wasIds=new Set(was.map(c=>c.id)),isIds=new Set(is.map(c=>c.id)),old=new Map(was.map(c=>[c.id,c]));
  const twin=new Map(there.map(c=>[up?c.sourceId:c.id,c])),other=c=>twin.get(up?c.id:c.sourceId);
  for(const c of is){const t=other(c);if(!t){if(!wasIds.has(c.id))d.added.push(c.id);continue}if(t.sealed||c.sealed||wasIds.has(c.id)&&JSON.stringify(old.get(c.id))===JSON.stringify(c))continue;
   const patch=cardContentPatch(old.get(c.id)||t,c);if(Object.keys(patch).length){const left=cardContentPatch(t,{...t,...Object.fromEntries(Object.entries(patch).map(([k,v])=>[k,v===null?undefined:v]))});if(Object.keys(left).length)d.edits.push({sourceId:c.id,patch,targets:[{id:t.id,deckId:to.id,before:JSON.stringify(t)}]})}}
  for(const c of was)if(!isIds.has(c.id)){const t=other(c);if(t)d.removed.push(t.id)}
  const a=was.filter(c=>isIds.has(c.id)).map(c=>c.id),b=is.filter(c=>wasIds.has(c.id)).map(c=>c.id);
  if(a.some((x,i)=>x!==b[i])){const want=is.map(other).filter(Boolean).map(c=>c.id),set=new Set(want),have=there.filter(c=>set.has(c.id)).map(c=>c.id);d.order=want.some((x,i)=>x!==have[i])}
 }
 return d.fields.length||d.edits.length||d.added.length||d.removed.length||d.order?d:null
}
/** What an edit left different between the two. keep: 'up:id' / 'down:id' names that count (all when missing); noRemove: decks whose cards must not be taken away. */
export function changes(before,now,{keep=null,noRemove=new Set()}={}){const out=[];if(before===now)return out;const wasIn=byDeck(before),isIn=byDeck(now);
 for(const p of pairs(now))for(const up of [true,false]){const from=up?p.mine:p.shared,to=up?p.shared:p.mine,d=delta(before,now,p.kind,from,to,up,wasIn,isIn);if(!d)continue;if(noRemove.has(to.id))d.removed=[];
  if(!(d.fields.length||d.edits.length||d.added.length||d.removed.length||d.order)||keep&&!keep.has(nameOf(d)))continue;out.push(d);break} // edited on both sides at once (the window that asks about linked cards did it): once is enough
 return out}
export const nameOf=d=>(d.up?'up:':'down:')+d.from;

/** Makes the same change in the other copy. */
export function apply(s,list,verify=()=>{}){
 const last=[],level=(t,c)=>{const patch=cardContentPatch(t,c);if(Object.keys(patch).length)applyLinkedEdits(s,[{sourceId:c.id,patch,targets:[{id:t.id,deckId:t.deckId,before:JSON.stringify(t)}]}],[t.deckId],verify)}; // the same words
 for(const d of list){const box=d.kind==='folder'?s.folders:s.decks,from=box.find(x=>x.id===d.from),to=box.find(x=>x.id===d.to);if(!from||!to)continue;
  for(const k of d.fields)to[k]=k==='name'?uniqueName(s,d.kind,from.name,d.kind==='folder'?to.parentId:to.folderId,to.id):from[k]??'';
  if(d.kind==='folder')continue;
  if(d.edits.length)applyLinkedEdits(s,d.edits,[to.id],verify);
  last.push(...d.removed.map(id=>[id,d.to]));
  const twins=new Map();for(const cid of d.added){const i=s.cards.findIndex(c=>c.id===cid);if(i<0)continue;const c=s.cards[i];
   // moved here from another deck that has its pair: the other one moves too, and keeps its records
   const moved=s.cards.find(x=>x.deckId!==to.id&&x.deckId!==from.id&&(d.up?x.sourceId===c.id&&s.decks.find(y=>y.id===x.deckId)?.shared:x.id===c.sourceId));if(moved){moved.deckId=to.id;level(moved,c);twins.set(cid,moved.id);continue}
   // taken out of both and now back here: the other one comes back too, with its records
   const e=s.trash.find(e=>arr(e.cards).some(r=>r.item.deckId===to.id&&(d.up?r.item.sourceId===c.id:r.item.id===c.sourceId)&&!s.cards.some(x=>x.id===r.item.id))),old=e?.cards.find(r=>r.item.deckId===to.id&&(d.up?r.item.sourceId===c.id:r.item.id===c.sourceId))?.item.id;
   let t;if(old){restorePart(s,e.id,{cards:[old]});t=s.cards.find(x=>x.id===old);level(t,c)}
   else{t=clone(c);t.id=id();t.deckId=to.id;t.star=false;delete t.origin;delete t.linkedRoot;delete t.sourceId;if(d.up)t.sourceId=c.id;else s.cards[i]={...c,sourceId:t.id};s.cards.push(t)}
   twins.set(cid,t.id)}
  if(d.order||twins.size)place(s,d,new Set(twins.values()))}
 const gone=last.filter(([id,did])=>s.cards.some(c=>c.id===id&&c.deckId===did));if(gone.length)trashItems(s,gone.map(([id])=>({kind:'card',id})));return s
}
// The new cards go where they stand in the edited deck; a changed order is taken over. Cards that are only in the other copy stay behind the one they followed.
function place(s,d,fresh){const there=of(s,d.to),up=new Map(there.map(c=>[c.sourceId,c.id])),ids=new Set(there.map(c=>c.id)),want=of(s,d.from).map(c=>d.up?up.get(c.id):c.sourceId).filter(x=>ids.has(x)),known=new Set(want),head='';
 let order;if(d.order){const after=new Map();let last=head;for(const c of there)if(known.has(c.id))last=c.id;else{if(!after.has(last))after.set(last,[]);after.get(last).push(c.id)}order=[...(after.get(head)||[]),...want.flatMap(x=>[x,...(after.get(x)||[])])]}
 else{order=there.filter(c=>!fresh.has(c.id)).map(c=>c.id);want.forEach((x,i)=>{if(fresh.has(x))order.splice(i?order.indexOf(want[i-1])+1:0,0,x)})}
 const byId=new Map(there.map(c=>[c.id,c]));let n=0;s.cards=s.cards.map(c=>c.deckId===d.to?byId.get(order[n++]):c)}

/** The question: {title, body (plain text parts), ok, no}. */
export function words(list){const up=list[0].up,sum=k=>list.reduce((n,d)=>n+d[k].length,0),say=[],has=k=>list.some(d=>d.fields.includes(k)),gone=sum('removed');
 if(sum('added'))say.push('카드 '+sum('added')+'장 추가');if(sum('edits'))say.push('카드 '+sum('edits')+'장 수정');if(gone)say.push('카드 '+gone+'장 삭제');if(list.some(d=>d.order))say.push('카드 순서');if(has('name'))say.push('이름');if(has('description'))say.push('설명');if(has('color'))say.push('색');
 const names=list.map(d=>d.name),kind=list.every(d=>d.kind==='folder')?'폴더':list.every(d=>d.kind==='deck')?'덱':'자료';
 return{up,what:say.join(' · '),names:names.slice(0,3),more:Math.max(0,names.length-3),kind,gone,title:up?'공유 드라이브에도 반영할까요?':'내 드라이브에도 반영할까요?',ok:up?'공유 드라이브에도 반영':'내 드라이브에도 반영',no:up?'내 드라이브만':'공유 드라이브만'}}

/** Are these two decks such a pair? */
export const isPair=(s,a,b)=>pairs(s).some(p=>p.kind==='deck'&&(p.mine.id===a&&p.shared.id===b||p.mine.id===b&&p.shared.id===a));
/** What the windows about linked cards were told: asked and chosen decks for the edits, and the decks whose cards were to stay (kept). */
export function linkedAnswer(plan=[],targets=[],delPlan=[],delDecks=[]){const of=p=>[...new Set(p.flatMap(e=>e.targets).map(t=>t.deckId))];return{asked:of(plan),chosen:targets||[],kept:of(delPlan).filter(d=>!(delDecks||[]).includes(d))}}
