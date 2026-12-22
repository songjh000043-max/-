
import {migrateLegacy,hash} from './model.mjs';
import {encode,decode,planWrites,reuseRefs,stageRefs,batchParts,revisionPrefix,refsOf,manifestDigest,localParts,seedMedia,packManifest,unpackManifest,indexKeys,contentDigits} from './storage.mjs';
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
export function makeRemote(api,fs,uid,{token=null}={}){
 const legacy=api.doc(fs,'users',uid,'private','study'),manifestRef=api.doc(fs,'users',uid,'v2','manifest'),part=k=>api.doc(fs,'users',uid,'v2','manifest','chunks',k);
 const get=ref=>api.getDocFromServer(ref);
 // a long photo list is stored in pieces (storage.mjs packManifest, 2026-12-22): live ones beside the data, a snapshot's beside its archive
 const fromLive=async k=>{const d=await get(part(k));return d.exists()?d.data():null},fromArchive=async k=>{const d=await get(historyPart(k));return d.exists()?d.data():null};
 const liveKey=async(i,h)=>'mediaindex_'+await contentDigits(i,h),archiveKey=rev=>async(i,h)=>'b_'+revisionPrefix(rev)+await contentDigits(i,h);
 const historyRef=rev=>api.doc(fs,'users',uid,'v2','manifest','history',String(rev)),historyPart=k=>api.doc(fs,'users',uid,'v2','manifest','historyChunks',k);
 const historyData=(rev,manifest,state,savedAt)=>({schema:2,revision:rev,manifest,savedAt,decks:state.decks.length,cards:state.cards.length});
 // Archive chunks live in a separate namespace: old clients can clean live chunks without destroying history.
 async function prepareHistory(encoded,prior,rev,base){
  const next=await stageRefs(prior,reuseRefs(prior,encoded),rev),delta=planWrites(prior,next);
  for(const batch of batchParts(delta.changed))await api.runTransaction(fs,async tx=>{for(const r of batch)tx.set(historyPart(r.key),{payload:r.payload,hash:r.hash,size:r.size})}); // keys carry rev: no other save touches them
  return next.manifest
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
 async function readBase(base,{local,onProgress}={}){
  for(const rev of [base?.revision,base?.manifest?.snapRev])if(Number.isSafeInteger(rev)&&rev<=base.revision)try{return await readHistory(rev,{local,onProgress})}catch(e){if(!/찾을 수 없습니다/.test(e.message))throw e}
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
 async function readHistory(revision,{local,onProgress}={}){
  await snapJob; // this device's snapshot still on its way counts as written
  if(!Number.isSafeInteger(revision)||revision<1)throw Error('저장 버전 오류');
  const doc=await get(historyRef(revision));if(!doc.exists())throw Error('저장 이력을 찾을 수 없습니다.');
  const data=doc.data();if(data.revision!==revision)throw Error('저장 버전 오류');
  const state=await decode(await unpackManifest(data.manifest,fromArchive),fromArchive,{local:await localParts(local),onProgress});
  return{revision,state}
 }
 async function read({local,onProgress}={}){
  const mine=await localParts(local); // what this device already has: only the other pieces are downloaded
  for(let attempt=0;attempt<3;attempt++){
   const a=await get(manifestRef);
   if(!a.exists()){const old=await get(legacy),again=await get(manifestRef);if(again.exists())continue;return{kind:'legacy',revision:old.exists()?old.data().revision:0,state:old.exists()?await migrateLegacy(JSON.parse(old.data().payload)):null,original:old.exists()?old.data().payload:null,manifest:null}}
   const m=a.data();try{
    const manifest=await unpackManifest(m.manifest,fromLive),state=await decode(manifest,fromLive,{local:mine,onProgress});
    const b=await get(manifestRef);if(!b.exists()||b.data().revision!==m.revision)continue;
    return{kind:'v2',revision:m.revision,manifest,state}
   }catch(e){const b=await get(manifestRef);if(b.exists()&&b.data().revision!==m.revision)continue;throw e}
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
 async function cleanup(rev,manifest,removed,scan){
  const keep=new Set(refsOf(manifest).map(r=>r.key));
  async function remove(keys){
   for(let i=0;i<keys.length;i+=200)await api.runTransaction(fs,async tx=>{const cur=await tx.get(manifestRef);if(!cur.exists()||cur.data().revision!==rev)throw conflict();for(const k of keys.slice(i,i+200))if(!keep.has(k))tx.delete(part(k))})
  }
  await remove(removed);
  // Only inspect generations that can no longer be published. Future in-flight uploads are untouched.
  if(scan&&api.getDocsFromServer&&api.collection&&api.documentId&&api.query){
   const coll=api.collection(fs,'users',uid,'v2','manifest','chunks'),field=api.documentId(),bound='b_'+revisionPrefix(rev)+'9'.repeat(78);
   let last=null;
   for(let page=0;page<32;page++){
    const constraints=[api.where(field,'>=','b_'),api.where(field,'<=',bound),api.orderBy(field),api.limit(32)];if(last)constraints.push(api.startAfter(last));
    const result=await api.getDocsFromServer(api.query(coll,...constraints));if(!result.docs.length)break;
    const keys=result.docs.map(d=>d.id).filter(k=>/^b_\d{94}$/.test(k)&&!keep.has(k));await remove(keys);
    last=result.docs.at(-1).id;if(result.docs.length<32)break
   }
  }
 }
 async function write(state,base,{onProgress=()=>{},onPrepared=async()=>{}}={}){
  if(base.kind==='v2')seedMedia(state,base.manifest); // files the server already has are not cut and hashed again (seconds on a phone)
  const encoded=await encode(state),digest=await manifestDigest(encoded.manifest),rev=base.kind==='legacy'?1:base.revision+1;
  await onPrepared({digest,revision:rev});
  const now=Date.now(),key=await cardsKey(state),prev=base.kind==='v2'?base.manifest:null,snap=wantSnapshot(prev,key,now);
  // 2026-12-19 (phone stuck at '클라우드 저장 중'): the snapshot copy used to be uploaded BEFORE the save itself, with no progress —
  // on a phone that could be many MB first. Now the save is published first and the snapshot follows in the background.
  const history=null;
  let next=reuseRefs(base.manifest,encoded),delta=planWrites(base.manifest,next);
  Object.assign(next.manifest,snap?{cardsKey:key,snapRev:rev,snapAt:now}:{cardsKey:prev.cardsKey,snapRev:prev.snapRev,snapAt:prev.snapAt});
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
    for(const k of delta.removed)tx.delete(part(k));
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
   try{await cleanup(rev,next.manifest,delta.removed,true)}catch(e){console.warn('Deferred chunk cleanup',e.message)}
  }
  await dropIndex();
  if(snap){const prior=base;snapJob=snapJob.catch(()=>{}).then(async()=>{const archive=await prepareHistory(encoded,await priorArchive(prior),rev,prior),packed=await packManifest(archive,archiveKey(rev));for(const batch of batchParts(packed.parts))await api.runTransaction(fs,async tx=>{for(const r of batch)tx.set(historyPart(r.key),{payload:r.payload,hash:r.hash,size:r.size})});await api.runTransaction(fs,async tx=>{tx.set(historyRef(rev),historyData(rev,packed.stored,state,now))})}).catch(e=>console.warn('snapshot',e.message))}
  if(token&&typeof localStorage!=='undefined')setTimeout(()=>snapJob.then(()=>pruneHistory()).catch(e=>console.warn('history prune',e.message)),8000);
  return{kind:'v2',revision:rev,manifest:next.manifest,state}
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
 const PRUNE_EVERY=20*3600e3,MAX_DELETES=6000,pruneKey='dc-prune:'+uid;let pruning=false;
 async function listMasked(collectionId,fields){
  const project=fs?.app?.options?.projectId,t=await token();if(!project||!t)throw Error('no project');
  const r=await fetch('https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/users/'+uid+'/v2/manifest:runQuery',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({structuredQuery:{from:[{collectionId}],select:{fields:fields.map(fieldPath=>({fieldPath}))}}})});
  if(!r.ok)throw Error('list '+collectionId+' '+r.status);
  const num=v=>v?.integerValue!==undefined?Number(v.integerValue):v?.doubleValue!==undefined?Number(v.doubleValue):null;
  return (await r.json()).filter(x=>x.document).map(x=>({id:x.document.name.split('/').pop(),revision:num(x.document.fields?.revision),savedAt:num(x.document.fields?.savedAt)}))
 }
 async function pruneHistory({force=false}={}){
  await snapJob; // this device's snapshot still on its way counts as written
  if(!token||pruning||typeof fetch!=='function'||!api.writeBatch)return null;
  let last=0;try{last=Number(localStorage.getItem(pruneKey))||0}catch{}
  if(!force&&Date.now()-last<PRUNE_EVERY)return null;
  pruning=true;try{localStorage.setItem(pruneKey,String(Date.now()))}catch{}
  try{
   const top=await get(manifestRef);if(!top.exists())return null;const headRev=top.data().revision;
   const versions=(await listMasked('history',['revision','savedAt'])).filter(v=>String(v.revision)===v.id),keep=keepRevisions(versions,headRev);
   const needed=new Set();
   for(const rev of keep){const d=await get(historyRef(rev));if(!d.exists())continue;const hm=d.data().manifest;for(const k of indexKeys(hm))needed.add(k);for(const r of refsOf(await unpackManifest(hm,fromArchive)))needed.add(r.key)} // a list piece that cannot be read stops the run: nothing is deleted
   const dropDocs=versions.filter(v=>!keep.has(v.revision)&&v.revision<=headRev).map(v=>historyRef(v.revision));
   const pieces=dropDocs.length>=MAX_DELETES?[]:(await listMasked('historyChunks',['size'])).map(c=>c.id).filter(id=>/^b_\d{94}$/.test(id)&&Number(id.slice(2,18))<=headRev&&!needed.has(id)).map(historyPart);
   const all=[...dropDocs,...pieces].slice(0,MAX_DELETES);
   // A snapshot carries its whole manifest (hundreds of indexed map fields), so a batch of them can be 'Transaction too big' (450 failed,
   // later 20 failed once snapshots held ~470 photos). Start small and halve on that error; pieces have one indexed number each.
   const nDocs=Math.min(dropDocs.length,all.length);
   for(let [i,to,step] of [[0,nDocs,8],[nDocs,all.length,200]])while(i<to){const part=all.slice(i,Math.min(to,i+step)),b=api.writeBatch(fs);for(const ref of part)b.delete(ref);
    try{await b.commit();i+=part.length}catch(e){if(step>1&&/too big|too large|INVALID_ARGUMENT/i.test(String(e.message)+e.code)){step=Math.max(1,step>>1);continue}throw e}}
   return{kept:keep.size,snapshots:Math.min(dropDocs.length,all.length),pieces:Math.max(0,all.length-dropDocs.length)}
  }finally{pruning=false}
 }
 async function head(){const a=await get(manifestRef);if(a.exists())return{kind:'v2',revision:a.data().revision};const old=await get(legacy);return{kind:'legacy',revision:old.exists()?old.data().revision:0}}
 // Live: the other device's save shows up here within a second or two (2026-12-19 '컴퓨터에서 하다가 폰을 열면 반영이 너무 오래 걸려').
 function watch(cb){if(!api.onSnapshot)return ()=>{};return api.onSnapshot(manifestRef,snap=>{try{cb(snap.exists()?snap.data().revision:0)}catch(e){console.warn(e)}},e=>console.warn('watch',e.message))}
 return{read,write,head,recover,listHistory,readHistory,readBase,pruneHistory,watch,snapshots:()=>snapJob}
}
