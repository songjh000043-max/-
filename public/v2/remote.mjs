
import {migrateLegacy,hash} from './model.mjs';
import {encode,decode,isR2,sharedOnly,PACKS,fetchMedia,readPack,planWrites,reuseRefs,stageRefs,batchParts,revisionPrefix,refsOf,manifestDigest,localParts,dropLocalParts,seedMedia,packManifest,unpackManifest,indexParts,indexKeys,contentDigits} from './storage.mjs';
// 2026-12-23 (471/450MB '용량 늘릴 방법'): the free project holds 1GiB and a snapshot kept a second copy of every photo, so half of it was spent
// twice. Now a snapshot stores only its text; its photo list points at the live pieces. So a photo taken out of the library is not deleted by the
// save any more: pruneHistory deletes a live piece once neither the live list nor a kept snapshot names it. Snapshots made before are pointed at
// the live pieces the first time pruneHistory runs, and their copies deleted.
const TWICE_OK=450*1024*1024,TWICE_MORE=70*1024*1024; // live + the old second copy fit the project up to about here (450, at most 520MB)
const conflict=()=>new Error('SYNC_CONFLICT');
/* Explicitly invoked by v2 only. Legacy cloud document remains unchanged. */
// Saved snapshots ('이전 기록', user 2026-12-19): a snapshot is made only when cards were added or deleted, plus the first save of
// each day — study progress alone (most saves) no longer leaves one, which used to cost ~1MB a save. Kept: the last 10, and one a day
// for 3 days (was 50 + 30 days; before 2026-12-18 all 3,323 were kept). Anything newer than the head we read is kept too.
export const KEEP_RECENT=10,KEEP_DAYS=3;
const dayOf=t=>{const d=new Date(t);return d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate()};
export async function cardsKey(state){return (await hash(state.cards.map(c=>c.id).sort().join(','))).slice(0,24)}
// The live list carries where the newest snapshot is and which cards it had, so a save knows whether to make one.
export function wantSnapshot(prev,key,now=Date.now()){return !prev?.cardsKey||prev.cardsKey!==key||!Number.isFinite(prev.snapAt)||dayOf(prev.snapAt)!==dayOf(now)}
export function keepRevisions(versions,head,now=Date.now()){
 const keep=new Set(),mine=versions.filter(v=>Number.isSafeInteger(v.revision)).sort((a,b)=>b.revision-a.revision);
 // 이전 기록 = 맨 위 마지막 저장본(라이브) + 그 아래 9개 → 모두 10개 (2026-12-19 사용자).
 for(const v of mine)if(v.revision>=head)keep.add(v.revision);
 for(const v of mine.filter(v=>v.revision<head).slice(0,KEEP_RECENT-1))keep.add(v.revision);
 const seen=new Set();
 for(const v of mine)if(v.revision<=head&&Number.isFinite(v.savedAt)&&now-v.savedAt<=KEEP_DAYS*864e5&&!seen.has(dayOf(v.savedAt))){seen.add(dayOf(v.savedAt));keep.add(v.revision)}
 return keep
}
// photos (photos.mjs, 2026-12-25): with it, a read brings the text only and photos are fetched when a card needs them; without it everything comes at once.
export function makeRemote(api,fs,uid,{token=null,roomAt=TWICE_OK,photos=null,parts:store=null,bundle=PACKS,r2=null}={}){
 const readR2=r2&&(k=>r2.get('mine',k)); // photos kept in Cloudflare R2 (r2.mjs); null: switched off (r2-config.mjs)
 const legacy=api.doc(fs,'users',uid,'private','study'),manifestRef=api.doc(fs,'users',uid,'v2','manifest'),part=k=>api.doc(fs,'users',uid,'v2','manifest','chunks',k);
 const get=(ref,o)=>api.getDocFromServer(ref,o);
 // the live list without its photos (they are in mediaIndex when there are many): opening the site asks for this first, so a device that is up to date
 // receives a few KB. Without fast-read.mjs (api.getFields) the whole document is read as before.
 const TOP=['schema','revision',...['schema','sections','mediaIndex','totalBytes','cardsKey','snapRev','snapAt','savedAt','prunedAt','livePrunedAt','photosOnce'].map(k=>'manifest.'+k)];
 const top=async()=>{if(!api.getFields)return get(manifestRef);const a=await api.getFields(manifestRef,TOP);return a.exists()&&!Array.isArray(a.data().manifest?.mediaIndex)?{exists:()=>true,data:()=>a.data(),part:true}:a};
 const headDoc=()=>api.getFields?api.getFields(manifestRef,['revision']):get(manifestRef);
 // the pieces of the photo list this device knows (from the last list it read or wrote): not downloaded again
 let known=null,held=null;const heldParts=()=>held??=indexParts(known).catch(()=>null);
 // a long photo list is stored in pieces (storage.mjs packManifest, 2026-12-22): live ones beside the data, a snapshot's beside its archive
 const fromLive=async(k,o)=>{const d=await get(part(k),o);return d.exists()?d.data():null},fromArchive=async(k,o)=>{const d=await get(historyPart(k),o);return d.exists()?d.data():null};
 // How much of a download is here, counted in the size of its text (2026-12-27 '퍼센트 바도 정확하게'): pieces differ from 1KB to 300KB, so counting pieces made the bar jump.
 function meter(onProgress){let all=0,got=0;const mid=new Map(),tell=()=>{if(onProgress&&all)onProgress({done:Math.min(all,got+[...mid.values()].reduce((a,b)=>a+b,0)),total:all})};
  return{add(refs){for(const r of refs)all+=r.size;tell()},part:r=>x=>{mid.set(r.key,r.size*x);tell()},done(r){mid.delete(r.key);got+=r.size;tell()}}}
 // A piece brought once stays on this device (parts, app.mjs) until the save it belongs to is stored whole: a page the phone threw away in the middle of the
 // download goes on where it was instead of from 0% (2026-12-27 '로딩창이 100%를 찍었다가 다시 0으로'). Its name is the hash of its text, and decode checks it again.
 async function bring(refs,from,m,keep){const parts=keep?store:null;const early=new Map(),list=[...new Map(refs.map(r=>[r.key,r])).values()];m.add(list);let kept=new Map();if(parts&&list.length)try{kept=await parts.many(list.map(r=>r.hash))}catch(e){console.warn('kept pieces',e?.message||e)}
  for(const r of list){const text=kept.get(r.hash);if(typeof text==='string'){early.set(r.key,Promise.resolve({payload:text,hash:r.hash,size:r.size}));m.done(r);continue}
   const p=from(r.key,{size:r.size,tick:m.part(r)}).then(d=>{m.done(r);if(parts&&d?.hash===r.hash&&typeof d.payload==='string')parts.put(r.hash,d.payload);return d});p.catch(()=>{});early.set(r.key,p)}
  return{get:k=>early.get(k)??from(k),kept:kept.size}}
 const liveKey=async(i,h)=>'mediaindex_'+await contentDigits(i,h),archiveKey=rev=>async(i,h)=>'b_'+revisionPrefix(rev)+await contentDigits(i,h);
 const historyRef=rev=>api.doc(fs,'users',uid,'v2','manifest','history',String(rev)),historyPart=k=>api.doc(fs,'users',uid,'v2','manifest','historyChunks',k);
 const historyData=(rev,manifest,state,savedAt)=>({schema:2,revision:rev,manifest,savedAt,decks:state.decks.length,cards:state.cards.length});
 const renew=async()=>{const a=await get(manifestRef);return a.exists()?(await unpackManifest(a.data().manifest,fromLive,await heldParts())).media:null};
 // the pieces this account's photos are in: from the last list this device knows (record.base) at the start, then from every read and write
 const know=manifest=>{if(manifest?.media&&manifest!==known){known=manifest;held=null}if(photos&&manifest?.media)photos.source('mine',manifest.media,(k,refs)=>fetchMedia(k,refs,fromLive,readR2),renew,ref=>readPack(ref,fromLive))};
 // Archive chunks live in a separate namespace. Only the text (cards, ratings …) is copied there; photos are the live pieces (liveMedia = the
 // published list's own refs). A list without its photos, for the pieces to copy:
 const textOnly=m=>{if(!m)return m;const totalBytes=Object.values(m.sections).flat().reduce((n,r)=>n+r.size,0);return{schema:2,sections:m.sections,media:{},totalBytes}};
 async function prepareHistory(encoded,prior,rev,liveMedia){
  const mine={manifest:textOnly(encoded.manifest),parts:encoded.parts},was=textOnly(prior);
  const next=await stageRefs(was,reuseRefs(was,mine),rev),delta=planWrites(was,next);
  for(const batch of batchParts(delta.changed))await api.runTransaction(fs,async tx=>{for(const r of batch)tx.set(historyPart(r.key),{payload:r.payload,hash:r.hash,size:r.size})}); // keys carry rev: no other save touches them
  const manifest={...next.manifest,media:structuredClone(liveMedia),totalBytes:encoded.manifest.totalBytes};refsOf(manifest);return manifest
 }
 // The newest snapshot's archive list: a new snapshot stores only the pieces that changed since it. (Before 2026-12-19 every save
 // was a snapshot and the base revision was archived first; an old account's head still has one.)
 let snapJob=Promise.resolve();
 async function priorArchive(base){
  if(base.kind!=='v2')return null;
  for(const rev of [base.manifest?.snapRev,base.revision])if(Number.isSafeInteger(rev)){const d=await get(historyRef(rev));if(d.exists())return unpackManifest(d.data().manifest,fromArchive)}
  return null
 }
 // A merge needs the state both devices started from: that exact snapshot, or else the newest one before it (base.manifest.snapRev).
 async function readBase(base,{local,onProgress,keep}={}){ // only compared card by card in a merge: its photos are never needed
  for(const rev of [base?.revision,base?.manifest?.snapRev])if(Number.isSafeInteger(rev)&&rev<=base.revision)try{return await readHistory(rev,{local,onProgress,keep,photosToo:false})}catch(e){if(!/찾을 수 없습니다/.test(e.message))throw e}
  return null
 }
 async function listHistory({before=null,limit=41}={}){
  await snapJob; // this device's snapshot still on its way counts as written
  const collection=api.collection(fs,'users',uid,'v2','manifest','history'),constraints=[api.orderBy('revision','desc')];
  if(Number.isSafeInteger(before)&&before>0)constraints.push(api.startAfter(before));
  constraints.push(api.limit(limit));
  const result=await api.getDocsFromServer(api.query(collection,...constraints));
  return result.docs.map(d=>{const {revision,savedAt,decks,cards}=d.data();return{revision,savedAt,decks,cards}})
 }
 async function readHistory(revision,{local,onProgress,keep=false,photosToo=true}={}){
  await snapJob; // this device's snapshot still on its way counts as written
  if(!Number.isSafeInteger(revision)||revision<1)throw Error('저장 버전 오류');
  const doc=await get(historyRef(revision));if(!doc.exists())throw Error('저장 이력을 찾을 수 없습니다.');
  const data=doc.data();if(data.revision!==revision)throw Error('저장 버전 오류');
  // photos: the live piece, or this snapshot's own copy (made before 2026-12-23). A key names its content in both places, and decode checks the hash.
  const mine=await localParts(local),list=await heldParts(),b=await bring([...Object.values(data.manifest.sections||{}).flat().filter(r=>!mine?.has(r.hash)),...(data.manifest.mediaIndex||[]).filter(r=>!list?.has(r.hash))],fromArchive,meter(onProgress),keep);
  const manifest=await unpackManifest(data.manifest,b.get,list),photo=new Set(Object.values(manifest.media||{}).flat().map(r=>r.key));
  if(photosToo&&!readR2&&Object.entries(manifest.media||{}).some(([k,a])=>isR2(a)&&!photos?.listed('mine',k)))throw Error('이 기록의 사진은 새 사진 저장소에 있는데 지금은 연결이 꺼져 있어요. 연결을 켠 뒤 다시 열어 주세요.'); // taken back without them, no save would go through
  const state=await decode(manifest,async k=>photo.has(k)?await fromLive(k)??await fromArchive(k):b.get(k),{local:mine,readR2,onProgress:photos?null:onProgress,
   lazy:photos&&(k=>!photosToo||photos.listed('mine',k)||!readR2&&isR2(manifest.media[k]))}); // a photo the live list no longer names is brought at once: this snapshot may be the last one that has it
  return{revision,state}
 }
 // since: what this device has ({kind,revision}) — the same on the server: {same:true}, nothing more is asked. onAhead: called once the server turns out to have a newer save.
 // keep: the pieces stay on this device until parts.clear() — while the site opens and when the seat comes back; the one who asks clears them.
 async function read({local,onProgress,since=null,onAhead=null,keep=false}={}){
  let fromKept=0;for(let attempt=0;attempt<3;attempt++){
   let a=await top();
   if(!a.exists()){const old=await get(legacy),again=await get(manifestRef);if(again.exists())continue;return{kind:'legacy',revision:old.exists()?old.data().revision:0,state:old.exists()?await migrateLegacy(JSON.parse(old.data().payload)):null,original:old.exists()?old.data().payload:null,manifest:null}}
   if(since?.kind==='v2'&&since.revision===a.data().revision)return{kind:'v2',revision:since.revision,same:true};
   try{onAhead?.()}catch(e){console.warn(e)}onAhead=null;
   if(a.part){a=await get(manifestRef);if(!a.exists())continue} // a short photo list is inside the document
   const m=a.data();try{
    // the text and the photo list come together
    const mine=await localParts(local),list=await heldParts(); // what this device already has: only the other pieces are downloaded (worked out only once the server is known to be ahead)
    const b=await bring([...Object.values(m.manifest.sections||{}).flat().filter(r=>!mine?.has(r.hash)),...(m.manifest.mediaIndex||[]).filter(r=>!list?.has(r.hash))],fromLive,meter(onProgress),keep);fromKept=b.kept;
    const manifest=await unpackManifest(m.manifest,b.get,list),state=await decode(manifest,b.get,{local:mine,readR2,onProgress:photos?null:onProgress,lazy:photos&&(()=>true)});
    if(!api.getFields){const b=await get(manifestRef);if(!b.exists()||b.data().revision!==m.revision)continue} // every piece was checked against this list, so what was read is that save whole; a newer one is seen by the watch
    dropLocalParts(local);know(manifest);return{kind:'v2',revision:m.revision,manifest,state}
   }catch(e){if(fromKept&&/MISSING|JSON|누락|오류|불일치/.test(e.message)){fromKept=0;await store.clear().catch(()=>{});continue} /* a kept piece that is not what it says: brought anew */const b=await headDoc();if(b.exists()&&b.data().revision!==m.revision)continue;throw e}
  }throw Error('SYNC_CONCURRENT_READ')
 }

 async function checkBase(tx,base){
  const current=await tx.get(manifestRef);
  if(base.kind==='legacy'){
   if(current.exists())throw conflict();
   const old=await tx.get(legacy),rev=old.exists()?old.data().revision:0;if(rev!==base.revision)throw conflict();
  }else if(!current.exists()||current.data().revision!==base.revision)throw conflict();
  return current
 }
 const put=(tx,r)=>tx.set(part(r.key),{payload:r.payload,hash:r.hash,size:r.size});
 const photoKeys=m=>new Set(Object.values(m?.media||{}).flat().filter(r=>r.r2!==1).map(r=>r.key)); // the pieces here; a photo in R2 has none
 async function cleanup(rev,manifest,removed){
  const keep=new Set(refsOf(manifest).map(r=>r.key));
  async function remove(keys){
   for(let i=0;i<keys.length;i+=200)await api.runTransaction(fs,async tx=>{const cur=await tx.get(manifestRef);if(!cur.exists()||cur.data().revision!==rev)throw conflict();for(const k of keys.slice(i,i+200))if(!keep.has(k))tx.delete(part(k))})
  }
  await remove(removed);
 }
 // Photos the list does not hold yet. One that is on this device nowhere, and on no list that was read again just now (photos.mjs isLost), is let go and said (onLost): the 공유 드라이브
 // dropped it before this account had its own copy, or a backup came without it. Refusing the save would not bring it back and would keep every card and answer from being saved. Its
 // place in the list stays ([]), so it is looked for again later. A line that is down, or a device that does not answer, still stops the save.
 const searched=new Map(); // every kept save was gone through for this photo, in vain: when. Not again with each save, it is some 40 reads
 const absent=k=>Date.now()-searched.get(k)<3600e3&&!photos.here(k)&&!photos.listed('shared',k);
 // empty(k): its place in the list is empty already — another device keeps it, over a limit of the photo store (S-032). That one is nowhere to be had for now, and no reason to stop this save.
 const bringPhotos=(state,tell,empty=()=>false)=>async keys=>{let r;try{r=await photos.loadMost(keys,{keep:false})}catch(e){const not=new Set(e.code||!/PHOTO_UNKNOWN|MISSING/.test(e.cause?.message||'')?[]:(e.missing||[]).filter(empty));if(!not.size||not.size<e.missing.length)throw e;r=await photos.loadMost(keys.filter(k=>!not.has(k)),{keep:false});r.lost.push(...not)}const {got,lost}=r;if(!lost.length)return got;const only=sharedOnly(state),own=lost.filter(k=>!only.has(k)),ask=own.filter(k=>!(Date.now()-searched.get(k)<3600e3)),saved=ask.length?await inSaves(ask):new Map();for(const k of ask)saved.has(k)?searched.delete(k):searched.set(k,Date.now());for(const k of lost)got.set(k,saved.get(k)||{gone:true});tell(own.filter(k=>!saved.has(k)));return got};
 // An earlier save may still show a photo the live list has dropped (another device deleted the card, this one changed it): its pieces are there as long as that save is kept. Looked for only when a photo
 // seems lost; a save that cannot be read stops this one, as a line that is down does.
 async function inSaves(keys){await snapJob;const out=new Map(),left=new Set(keys),from=async k=>await fromLive(k)??await fromArchive(k);
  const all=await api.getDocsFromServer(api.query(api.collection(fs,'users',uid,'v2','manifest','history'),api.orderBy('revision','desc'),api.limit(41)));
  for(const d of all.docs){if(!left.size)break;const {media}=await unpackManifest(d.data().manifest,fromArchive);for(const k of [...left]){const refs=media?.[k];if(!refs?.length)continue;
   try{const v=refs[0].pack===1?(await readPack(refs[0],from))[k]:await fetchMedia(k,refs,from,readR2);if(typeof v?.data==='string'){out.set(k,v);left.delete(k)}}catch(e){if(!/MISSING/.test(e?.message||''))throw e}}}
  return out}
 async function write(state,base,{onProgress=()=>{},onPrepared=async()=>{},moved=null}={}){
  if(base.kind==='v2')seedMedia(state,base.manifest); // files the server already has are not cut and hashed again (seconds on a phone)
  /* one whose place was empty already is not told again: another device may be keeping it (S-032) */let gone=0;const before=base.kind==='v2'?base.manifest:null,empty=k=>!!r2&&before?.media?.[k]?.length===0,encoded=await encode(state,{base:before,load:photos&&bringPhotos(state,ks=>{gone+=ks.filter(k=>!empty(k)).length},empty),onProgress,mirror:photos?.mirrored||null,bundle,r2:r2&&{client:r2,scope:'mine',renew:photos?.renew,here:photos?.here,keep:photos?.keep,listed:k=>photos?.listed('shared',k),absent:k=>empty(k)&&absent(k)},moved}),digest=await manifestDigest(encoded.manifest),rev=base.kind==='legacy'?1:base.revision+1;
  if(gone)photos.onLost?.(gone);await onPrepared({digest,revision:rev});
  await makeRoom(encoded.manifest.totalBytes,base,onProgress);
  const now=Date.now(),key=await cardsKey(state),prev=base.kind==='v2'?base.manifest:null,snap=wantSnapshot(prev,key,now);
  // 2026-12-19 (phone stuck at '클라우드 저장 중'): the snapshot copy used to be uploaded BEFORE the save itself, with no progress —
  // on a phone that could be many MB first. Now the save is published first and the snapshot follows in the background.
  const history=null;
  let next=reuseRefs(base.manifest,encoded),delta=planWrites(base.manifest,next);
  const pieces=photoKeys(base.manifest),dropped=d=>d.removed.filter(k=>!pieces.has(k)); // a photo's pieces may still belong to a snapshot: pruneHistory decides
  Object.assign(next.manifest,snap?{cardsKey:key,snapRev:rev,snapAt:now}:{cardsKey:prev.cardsKey,snapRev:prev.snapRev,snapAt:prev.snapAt});
  const tidy=prunePlan(prev,encoded.manifest.totalBytes,now);Object.assign(next.manifest,tidy.marks);
  next.manifest.savedAt=now; // '이전 기록' lists the latest save (the head) with its time, snapshots or not (2026-12-19)
  let list=null,oldIndex=[];
  // a long photo list: its pieces go up first (only ones the server does not have yet); the list itself is published with the save
  const stageList=async()=>{list=await packManifest(next.manifest,liveKey);if(!list.parts.length)return;const cur=await get(manifestRef);if(base.kind==='v2'&&(!cur.exists()||cur.data().revision!==base.revision))throw conflict();const have=new Set(cur.exists()?indexKeys(cur.data().manifest):[]);
   for(const batch of batchParts(list.parts.filter(r=>!have.has(r.key))))await api.runTransaction(fs,async tx=>{await checkBase(tx,base);for(const r of batch)put(tx,r)})};
  const check=async tx=>{const cur=await checkBase(tx,base);oldIndex=cur?.exists()?indexKeys(cur.data().manifest):[]},publish=tx=>tx.set(manifestRef,{schema:2,revision:rev,manifest:list.stored}); // reads before writes
  // the list pieces the replaced save used and this one does not
  const dropIndex=async()=>{const keep=new Set(indexKeys(list.stored)),old=oldIndex.filter(k=>!keep.has(k));if(!old.length)return;try{await api.runTransaction(fs,async tx=>{const cur=await tx.get(manifestRef);if(!cur.exists()||cur.data().revision!==rev)return;for(const k of old)tx.delete(part(k))})}catch(e){console.warn('list cleanup',e.message)}};
  if(!delta.requiresStaging&&delta.changed.length+delta.removed.length+2<=449&&delta.writeBytes+(history?new TextEncoder().encode(JSON.stringify(history)).length:0)+2048<=5.5*1024*1024){
   await stageList();
   await api.runTransaction(fs,async tx=>{
    await check(tx);
    for(const r of delta.changed)put(tx,r);
    for(const k of dropped(delta))tx.delete(part(k));
    publish(tx);if(history)tx.set(historyRef(rev),history)
   });
  }else{
   next=await stageRefs(base.manifest,next,rev);delta=planWrites(base.manifest,next);await stageList(); // the list once its keys are final
   const batches=batchParts(delta.changed);
   for(const [i,batch] of batches.entries()){
    onProgress({done:i,total:batches.length});
    await api.runTransaction(fs,async tx=>{await checkBase(tx,base);for(const r of batch)put(tx,r)})
   }
   onProgress({done:batches.length,total:batches.length});
   // Only this small transaction publishes the new snapshot. Every old chunk is still intact.
   await api.runTransaction(fs,async tx=>{await check(tx);publish(tx);if(history)tx.set(historyRef(rev),history)});
   // Publication is already durable; cleanup failure must never turn it into an apparent failed upload.
   try{await cleanup(rev,next.manifest,dropped(delta))}catch(e){console.warn('Deferred chunk cleanup',e.message)}
  }
  await dropIndex();
  if(snap){const prior=base,liveMedia=next.manifest.media;snapJob=snapJob.catch(()=>{}).then(async()=>{const archive=await prepareHistory(encoded,await priorArchive(prior),rev,liveMedia),packed=await packManifest(archive,archiveKey(rev));for(const batch of batchParts(packed.parts))await api.runTransaction(fs,async tx=>{for(const r of batch)tx.set(historyPart(r.key),{payload:r.payload,hash:r.hash,size:r.size})});await api.runTransaction(fs,async tx=>{tx.set(historyRef(rev),historyData(rev,packed.stored,state,now))})}).catch(e=>console.warn('snapshot',e.message))}
  if(token&&tidy.due&&typeof localStorage!=='undefined')setTimeout(()=>snapJob.then(()=>pruneHistory({plan:tidy})).catch(e=>console.warn('history prune',e.message)),8000);
  know(next.manifest);return{kind:'v2',revision:rev,manifest:next.manifest,state}
 }
 async function recover(pending,{local}={}){
  if(!pending)return null;const a=await get(manifestRef);
  if(!a.exists()||a.data().revision!==pending.revision||await manifestDigest(await unpackManifest(a.data().manifest,fromLive).catch(()=>null))!==pending.digest)return null;
  // Verify the committed snapshot before acknowledging an interrupted upload.
  const result=await read({local});return result.revision===pending.revision&&await manifestDigest(result.manifest)===pending.digest?result:null
 }
 // The attempt is marked before it starts: an unfinished run (6000-deletion cap) used to leave no mark and ran again after every
 // save — on 2026-12-18 that used up the day's free Firestore quota ('Quota exceeded') within half an hour.
 // Pruning old snapshots: names and two small fields are listed through the REST API with a field mask (the SDK would download every
 // payload), the kept snapshots' manifests say which archive pieces are still needed, and only the rest is deleted — snapshots first,
 // then pieces. At most MAX_DELETES writes a run (free plan: 20k writes a day), the rest the next time. Never pieces newer than head.
 const PRUNE_EVERY=72*3600e3,LIVE_EVERY=14*864e5,LIVE_BIG=3*864e5,ROOM_WAIT=3600e3,MAX_DELETES=6000,roomKey='dc-room-wait:'+uid,pruneKey='dc-prune2:'+uid,liveKeyT='dc-prune-live:'+uid,onceKey='dc-photos-once:'+uid;let pruning=null;
 const note=(k,v)=>{try{if(v===undefined)return Number(localStorage.getItem(k))||0;localStorage.setItem(k,String(v))}catch{}return 0};
 // When it was last tidied goes with the save itself (prunedAt, livePrunedAt, photosOnce in the list), so a new address, a new browser or another device does not go through
 // thousands of names again (2026-12-28 무료 한도). This device's own notes stay as a first look. Marked by the save that will do it, before it starts.
 function prunePlan(prev,total,now=Date.now()){const last=Math.max(note(pruneKey),Number(prev?.prunedAt)||0),lastLive=Math.max(note(liveKeyT),Number(prev?.livePrunedAt)||0),once=!!(note(onceKey)||prev?.photosOnce),due=!!token&&now-last>=PRUNE_EVERY,live=due&&(!once||now-lastLive>=(total>roomAt?LIVE_BIG:LIVE_EVERY)),marks={};
  if(due||last)marks.prunedAt=due?now:last;if(live||lastLive)marks.livePrunedAt=live?now:lastLive;if(once)marks.photosOnce=1;return{due,live,once,marks}}
 // A library past the old 450MB limit: the snapshots' own photo copies go first, so the project never holds both.
 let roomWait=0;const quota=e=>/quota|resource.exhausted|\b429\b/i.test(String(e?.code)+' '+String(e?.message));
 async function makeRoom(total,base,onProgress){
  const once=()=>note(onceKey)||base.manifest?.photosOnce;if(total<=roomAt||base.kind!=='v2'||!token||once())return;
  if(Date.now()>=Math.max(roomWait,note(roomKey)))try{await pruneHistory({force:true,onProgress})}catch(e){console.warn('make room',e.message);if(quota(e)){roomWait=Date.now()+ROOM_WAIT;note(roomKey,roomWait);throw e}} // the day's free use is spent: not asked for again at every save
  if(!once()&&total>roomAt+TWICE_MORE)throw Error('이전 기록의 사진 사본을 아직 다 정리하지 못했어요. 잠시 뒤 다시 저장해요.')
 }
 async function listMasked(collectionId,fields){
  const project=fs?.app?.options?.projectId,t=await token();if(!project||!t)throw Error('no project');
  const r=await fetch('https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/users/'+uid+'/v2/manifest:runQuery',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({structuredQuery:{from:[{collectionId}],select:{fields:fields.map(fieldPath=>({fieldPath}))}}})});
  if(!r.ok)throw Object.assign(Error('list '+collectionId+' '+r.status+(r.status===429?' Quota exceeded':'')),r.status===429?{code:'resource-exhausted'}:{});
  const num=v=>v?.integerValue!==undefined?Number(v.integerValue):v?.doubleValue!==undefined?Number(v.doubleValue):null;
  return (await r.json()).filter(x=>x.document).map(x=>({id:x.document.name.split('/').pop(),revision:num(x.document.fields?.revision),savedAt:num(x.document.fields?.savedAt),hash:x.document.fields?.hash?.stringValue,size:num(x.document.fields?.size)}))
 }
 function pruneHistory(o={}){if(pruning)return pruning;pruning=pruneNow(o).finally(()=>{pruning=null});return pruning}
 // plan: from the save that asked (write). Without one it is worked out here, from this device's notes first and then from the server's.
 async function pruneNow({force=false,plan=null,onProgress=()=>{}}={}){
  await snapJob; // this device's snapshot still on its way counts as written
  if(!token||typeof fetch!=='function'||!api.writeBatch)return null;
  if(!force&&!plan&&Date.now()-note(pruneKey)<PRUNE_EVERY)return null;
  const top=await get(manifestRef);if(!top.exists())return null;const headRev=top.data().revision,stored=top.data().manifest;
  if(!force&&!plan){plan=prunePlan(stored,stored.totalBytes);if(!plan.due){note(pruneKey,Number(stored.prunedAt)||0);return null}}
  note(pruneKey,Date.now());const once=!!(note(onceKey)||stored.photosOnce);
  const live=await unpackManifest(top.data().manifest,fromLive);
  const versions=(await listMasked('history',['revision','savedAt'])).filter(v=>String(v.revision)===v.id),keep=keepRevisions(versions,headRev);
  // The live pieces really on the server (~5000 small reads): needed while old copies remain, then every few days for pieces nobody names.
  const lookLive=force||!once||!!plan?.live,there=lookLive?new Map((await listMasked('chunks',['hash','size'])).map(c=>[c.id,c])):null;
  // a big save gives the live piece and the snapshot's copy the same name, so the two places are counted apart: needed (live), archived (copies)
  const needed=new Set(),archived=new Set(),onLive=r=>{const p=there?.get(r.key);return !!p&&p.hash===r.hash&&p.size===r.size};let step=0;const steps=keep.size+1;
  for(const rev of keep){
   onProgress({done:step++,total:steps});
   const d=await get(historyRef(rev));if(!d.exists())continue;let hm=d.data().manifest;const full=await unpackManifest(hm,fromArchive);refsOf(full); // a list piece that cannot be read stops the run: nothing is deleted
   if(there){
    // its own copy of a photo → the live one, only where the server really has every piece of it with the same hash and size
    let moved=0;for(const [id,refs] of Object.entries(full.media)){const now=live.media[id];if(isR2(refs)||refs.every(onLive)||now?.length!==refs.length)continue;
     if(refs.every((r,i)=>now[i].hash===r.hash&&now[i].size===r.size&&onLive(now[i]))){full.media[id]=now.map(r=>({...r}));moved++}}
    if(moved){refsOf(full);const packed=await packManifest(full,archiveKey(rev));
     for(const batch of batchParts(packed.parts))await api.runTransaction(fs,async tx=>{for(const r of batch)tx.set(historyPart(r.key),{payload:r.payload,hash:r.hash,size:r.size})});
     await api.runTransaction(fs,async tx=>{const cur=await tx.get(historyRef(rev));if(cur.exists())tx.set(historyRef(rev),{...cur.data(),manifest:packed.stored})});hm=packed.stored}
   }
   for(const k of indexKeys(hm))archived.add(k);for(const r of Object.values(full.sections).flat())archived.add(r.key);
   for(const all of Object.values(full.media)){const refs=all.filter(r=>r.r2!==1),whole=refs.every(onLive);for(const r of refs){needed.add(r.key);if(!whole)archived.add(r.key)}}
  }
  onProgress({done:steps,total:steps});
  const dropDocs=versions.filter(v=>!keep.has(v.revision)&&v.revision<=headRev).map(v=>historyRef(v.revision));
  const pieces=dropDocs.length>=MAX_DELETES||!dropDocs.length&&once&&!force?[]:(await listMasked('historyChunks',['size'])).map(c=>c.id).filter(id=>/^b_\d{94}$/.test(id)&&Number(id.slice(2,18))<=headRev&&!archived.has(id)).map(historyPart);
  const all=[...dropDocs,...pieces].slice(0,MAX_DELETES);
  // A snapshot carries its whole manifest (hundreds of indexed map fields), so a batch of them can be 'Transaction too big' (450 failed,
  // later 20 failed once snapshots held ~470 photos). Start small and halve on that error; pieces have one indexed number each.
  const nDocs=Math.min(dropDocs.length,all.length);
  for(let [i,to,step] of [[0,nDocs,8],[nDocs,all.length,200]])while(i<to){const part=all.slice(i,Math.min(to,i+step)),b=api.writeBatch(fs);for(const ref of part)b.delete(ref);
   try{await b.commit();i+=part.length}catch(e){if(step>1&&/too big|too large|INVALID_ARGUMENT/i.test(String(e.message)+e.code)){step=Math.max(1,step>>1);continue}throw e}}
  const finished=dropDocs.length+pieces.length<=all.length;let unused=0;
  // Live pieces nobody names: photos taken out of the library whose snapshots are gone, leftovers of uploads never published. Not while the newest
  // snapshot is still being written on another device, and never pieces newer than the head read above.
  if(finished&&there&&(!Number.isSafeInteger(live.snapRev)||versions.some(v=>v.revision===live.snapRev))){
   for(const r of refsOf(live))needed.add(r.key);for(const k of indexKeys(top.data().manifest))needed.add(k);
   const loose=[...there.keys()].filter(k=>(/^[mp]_[a-f0-9]{64}_\d+$/.test(k)||/^b_\d{94}$/.test(k)&&Number(k.slice(2,18))<=headRev)&&!needed.has(k)).slice(0,MAX_DELETES-all.length);
   // Another save may have been published meanwhile: each batch is checked against the list as it is at that moment.
   let seen=null,named=null;const namedBy=async stored=>{const id=Array.isArray(stored.mediaIndex)?indexKeys(stored).join():null;if(id===null||id!==seen){const m=await unpackManifest(stored,fromLive);named=photoKeys(m);seen=id}const keys=new Set(named);for(const r of Object.values(stored.sections).flat())keys.add(r.key);return keys};
   for(let i=0;i<loose.length;i+=200)await api.runTransaction(fs,async tx=>{const cur=await tx.get(manifestRef);if(!cur.exists())return;const keys=await namedBy(cur.data().manifest);let n=0;for(const k of loose.slice(i,i+200))if(!keys.has(k)){tx.delete(part(k));n++}unused+=n});
   note(liveKeyT,Date.now())
  }
  if(finished&&there)note(onceKey,1);
  return{kept:keep.size,snapshots:nDocs,pieces:Math.max(0,all.length-dropDocs.length),unused}
 }
 async function head(){const a=await headDoc();if(a.exists())return{kind:'v2',revision:a.data().revision};const old=await get(legacy);return{kind:'legacy',revision:old.exists()?old.data().revision:0}}
 // Live: the other device's save shows up here within a second or two (2026-12-19 '컴퓨터에서 하다가 폰을 열면 반영이 너무 오래 걸려').
 function watch(cb){if(!api.onSnapshot)return ()=>{};return api.onSnapshot(manifestRef,snap=>{try{cb(snap.exists()?snap.data().revision:0)}catch(e){console.warn(e)}},e=>console.warn('watch',e.message))}
 return{read,write,head,know,recover,listHistory,readHistory,readBase,pruneHistory,watch,snapshots:()=>snapJob}
}
