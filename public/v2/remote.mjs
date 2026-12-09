
import {migrateLegacy} from './model.mjs';
import {encode,decode,planWrites,reuseRefs,stageRefs,batchParts,revisionPrefix,refsOf,manifestDigest} from './storage.mjs';
const conflict=()=>new Error('SYNC_CONFLICT');
/* Explicitly invoked by v2 only. Legacy cloud document remains unchanged. */
export function makeRemote(api,fs,uid){
 const legacy=api.doc(fs,'users',uid,'private','study'),manifestRef=api.doc(fs,'users',uid,'v2','manifest'),part=k=>api.doc(fs,'users',uid,'v2','manifest','chunks',k);
 const get=ref=>api.getDocFromServer(ref);
 async function read(){
  for(let attempt=0;attempt<3;attempt++){
   const a=await get(manifestRef);
   if(!a.exists()){const old=await get(legacy),again=await get(manifestRef);if(again.exists())continue;return{kind:'legacy',revision:old.exists()?old.data().revision:0,state:old.exists()?await migrateLegacy(JSON.parse(old.data().payload)):null,original:old.exists()?old.data().payload:null,manifest:null}}
   const m=a.data();try{
    const state=await decode(m.manifest,async k=>{let d=await get(part(k));return d.exists()?d.data():null});
    const b=await get(manifestRef);if(!b.exists()||b.data().revision!==m.revision)continue;
    return{kind:'v2',revision:m.revision,manifest:m.manifest,state}
   }catch(e){const b=await get(manifestRef);if(b.exists()&&b.data().revision!==m.revision)continue;throw e}
  }throw Error('SYNC_CONCURRENT_READ')
 }

 async function checkBase(tx,base){
  const current=await tx.get(manifestRef);
  if(base.kind==='legacy'){
   if(current.exists())throw conflict();
   const old=await tx.get(legacy),rev=old.exists()?old.data().revision:0;if(rev!==base.revision)throw conflict();
  }else if(!current.exists()||current.data().revision!==base.revision)throw conflict();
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
  const encoded=await encode(state),digest=await manifestDigest(encoded.manifest),rev=base.kind==='legacy'?1:base.revision+1;
  await onPrepared({digest,revision:rev});
  let next=reuseRefs(base.manifest,encoded),delta=planWrites(base.manifest,next);
  if(!delta.requiresStaging){
   await api.runTransaction(fs,async tx=>{
    await checkBase(tx,base);
    for(const r of delta.changed)put(tx,r);
    for(const k of delta.removed)tx.delete(part(k));
    tx.set(manifestRef,{schema:2,revision:rev,manifest:next.manifest})
   });
  }else{
   next=await stageRefs(base.manifest,next,rev);delta=planWrites(base.manifest,next);
   const batches=batchParts(delta.changed);
   for(const [i,batch] of batches.entries()){
    onProgress({done:i,total:batches.length});
    await api.runTransaction(fs,async tx=>{await checkBase(tx,base);for(const r of batch)put(tx,r)})
   }
   onProgress({done:batches.length,total:batches.length});
   // Only this small transaction publishes the new snapshot. Every old chunk is still intact.
   await api.runTransaction(fs,async tx=>{await checkBase(tx,base);tx.set(manifestRef,{schema:2,revision:rev,manifest:next.manifest})});
   // Publication is already durable; cleanup failure must never turn it into an apparent failed upload.
   try{await cleanup(rev,next.manifest,delta.removed,true)}catch(e){console.warn('Deferred chunk cleanup',e.message)}
  }
  return{kind:'v2',revision:rev,manifest:next.manifest,state}
 }
 async function recover(pending){
  if(!pending)return null;const a=await get(manifestRef);
  if(!a.exists()||a.data().revision!==pending.revision||await manifestDigest(a.data().manifest)!==pending.digest)return null;
  // Verify the committed snapshot before acknowledging an interrupted upload.
  const result=await read();return result.revision===pending.revision&&await manifestDigest(result.manifest)===pending.digest?result:null
 }
 async function head(){const a=await get(manifestRef);if(a.exists())return{kind:'v2',revision:a.data().revision};const old=await get(legacy);return{kind:'legacy',revision:old.exists()?old.data().revision:0}}
 return{read,write,head,recover}
}
