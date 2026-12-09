
import {migrateLegacy} from './model.mjs';
import {encode,decode,planWrites} from './storage.mjs';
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
 async function write(state,base){
  const next=await encode(state),delta=planWrites(base.manifest,next);
  const revision=await api.runTransaction(fs,async tx=>{
   const current=await tx.get(manifestRef);
   if(base.kind==='legacy'){
    if(current.exists())throw conflict();
    const old=await tx.get(legacy),rev=old.exists()?old.data().revision:0;if(rev!==base.revision)throw conflict();
   }else if(!current.exists()||current.data().revision!==base.revision)throw conflict();
   for(const r of delta.changed)tx.set(part(r.key),{payload:r.payload,hash:r.hash,size:r.size});
   for(const k of delta.removed)tx.delete(part(k));
   const rev=base.kind==='legacy'?1:base.revision+1;
   tx.set(manifestRef,{schema:2,revision:rev,manifest:next.manifest});
   return rev
  });
  return{kind:'v2',revision,manifest:next.manifest,state}
 }
 async function head(){const a=await get(manifestRef);if(a.exists())return{kind:'v2',revision:a.data().revision};const old=await get(legacy);return{kind:'legacy',revision:old.exists()?old.data().revision:0}}
 return{read,write,head}
}
