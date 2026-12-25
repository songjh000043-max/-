// Shared drive on the server: one schema-2 snapshot at shared/drive (+ shared/drive/chunks/*),
// in the same chunked format as each user's own save. Everyone signed in may read it;
// only the admin account may write (enforced by firestore.rules, not just by this code).
import * as M from './model.mjs';
import {encode,decode,fetchMedia,planWrites,reuseRefs,stageRefs,batchParts,refsOf,localParts,packManifest,unpackManifest,indexKeys,contentDigits} from './storage.mjs';

export function makeShared(api,fs,user,{photos=null}={}){
  const manifestRef=api.doc(fs,'shared','drive'),part=k=>api.doc(fs,'shared','drive','chunks',k);
  const fromDrive=async k=>{const d=await api.getDocFromServer(part(k));return d.exists()?d.data():null}; // a long photo list is stored in pieces (storage.mjs packManifest)
  const renew=async()=>{const a=await api.getDocFromServer(manifestRef);return a.exists()?(await unpackManifest(a.data().manifest,fromDrive)).media:null},know=manifest=>{if(photos)photos.source('shared',manifest?.media,(k,refs)=>fetchMedia(k,refs,fromDrive),renew)};know(null); // photos come when a card needs them (photos.mjs)
  const isAdmin=!!user&&String(user.email||'').toLowerCase()===M.SHARED_ADMIN&&user.emailVerified!==false;
  async function read({local}={}){
    const a=await api.getDocFromServer(manifestRef);
    if(!a.exists())return{revision:0,manifest:null,state:M.empty()};
    const m=a.data();
    const manifest=await unpackManifest(m.manifest,fromDrive),state=await decode(manifest,fromDrive,{local:await localParts(local),lazy:photos&&(()=>true)});know(manifest);
    return{revision:m.revision,manifest,state};
  }
  async function head(){const a=await api.getDocFromServer(manifestRef);return a.exists()?a.data().revision:0}
  async function check(tx,base){const cur=await tx.get(manifestRef),rev=cur.exists()?cur.data().revision:0;if(rev!==base.revision)throw Error('공유 드라이브가 그새 바뀌었어요. 다시 시도하세요.')}
  // Admin only. Uploads changed chunks under fresh keys first; one small transaction then publishes the new manifest.
  async function write(state,base){
    if(!isAdmin)throw Error('공유 드라이브는 관리자만 수정할 수 있어요.');
    const shared={...M.empty(),folders:state.folders,decks:state.decks,cards:state.cards,media:state.media};
    const rev=base.revision+1,encoded=await encode(shared,{base:base.manifest,load:photos&&(keys=>photos.load(keys,{keep:false}))});
    const next=await stageRefs(base.manifest,reuseRefs(base.manifest,encoded),rev),delta=planWrites(base.manifest,next);
    for(const batch of batchParts(delta.changed))await api.runTransaction(fs,async tx=>{await check(tx,base);for(const r of batch)tx.set(part(r.key),{payload:r.payload,hash:r.hash,size:r.size})});
    const list=await packManifest(next.manifest,async(i,h)=>'mediaindex_'+await contentDigits(i,h));let oldIndex=[];
    for(const batch of batchParts(list.parts))await api.runTransaction(fs,async tx=>{await check(tx,base);for(const r of batch)tx.set(part(r.key),{payload:r.payload,hash:r.hash,size:r.size})});
    await api.runTransaction(fs,async tx=>{const cur=await tx.get(manifestRef);if((cur.exists()?cur.data().revision:0)!==base.revision)throw Error('공유 드라이브가 그새 바뀌었어요. 다시 시도하세요.');oldIndex=cur.exists()?indexKeys(cur.data().manifest):[];tx.set(manifestRef,{schema:2,revision:rev,manifest:list.stored})});
    // Publication is durable; stale chunks are tidied afterwards and a failure there changes nothing for readers.
    try{const keep=new Set(refsOf(next.manifest).map(r=>r.key));for(const k of indexKeys(list.stored))keep.add(k);const old=[...delta.removed,...oldIndex].filter(k=>!keep.has(k));
      for(let i=0;i<old.length;i+=200)await api.runTransaction(fs,async tx=>{const cur=await tx.get(manifestRef);if(!cur.exists()||cur.data().revision!==rev)return;for(const k of old.slice(i,i+200))tx.delete(part(k))});
    }catch(e){console.warn('Shared chunk cleanup',e.message)}
    know(next.manifest);return{revision:rev,manifest:next.manifest,state:shared};
  }
  return{read,head,write,isAdmin,email:user?.email||''};
}
