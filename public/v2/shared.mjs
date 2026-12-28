// Shared drive on the server: one schema-2 snapshot at shared/drive (+ shared/drive/chunks/*),
// in the same chunked format as each user's own save. Everyone signed in may read it;
// only the admin account may write (enforced by firestore.rules, not just by this code).
import * as M from './model.mjs';
import {makeReports} from './reports.mjs';
import {encode,decode,PACKS,fetchMedia,readPack,planWrites,reuseRefs,stageRefs,batchParts,refsOf,localParts,packManifest,unpackManifest,indexKeys,contentDigits} from './storage.mjs';

// SHA-256 of 'cards:'+email in hex, at once (crypto.subtle only answers later, and the buttons of the 공유 드라이브 need to know now)
export function adminHash(email){
  const primes=[],root=(p,n)=>{const r=Math.pow(p,1/n);return (r-Math.floor(r))*2**32|0};for(let p=2;primes.length<64;p++)if(primes.every(q=>p%q))primes.push(p);
  const K=primes.map(p=>root(p,3)),H=primes.slice(0,8).map(p=>root(p,2)),text=new TextEncoder().encode('cards:'+email),n=text.length,all=new Uint8Array((n+72)>>6<<6),view=new DataView(all.buffer),turn=(x,k)=>x>>>k|x<<32-k;
  all.set(text);all[n]=128;view.setUint32(all.length-4,n*8);
  for(let at=0;at<all.length;at+=64){const w=[];let [a,b,c,d,e,f,g,h]=H;
    for(let i=0;i<64;i++){if(i<16)w[i]=view.getInt32(at+i*4);else{const x=w[i-15],y=w[i-2];w[i]=w[i-16]+(turn(x,7)^turn(x,18)^x>>>3)+w[i-7]+(turn(y,17)^turn(y,19)^y>>>10)|0}
      const t=h+(turn(e,6)^turn(e,11)^turn(e,25))+(e&f^~e&g)+K[i]+w[i]|0,u=(turn(a,2)^turn(a,13)^turn(a,22))+(a&b^a&c^b&c)|0;h=g;g=f;f=e;e=d+t|0;d=c;c=b;b=a;a=t+u|0}
    [a,b,c,d,e,f,g,h].forEach((x,i)=>{H[i]=H[i]+x|0})}
  return H.map(x=>(x>>>0).toString(16).padStart(8,'0')).join('')}

const LOT=1.5*1024*1024;
export function makeShared(api,fs,user,{photos=null,admin=M.SHARED_ADMIN,bundle=PACKS,r2=null}={}){
  const readR2=r2&&(k=>r2.get('shared',k)); // photos kept in Cloudflare R2 (r2.mjs)
  const manifestRef=api.doc(fs,'shared','drive'),part=k=>api.doc(fs,'shared','drive','chunks',k);
  const fromDrive=async k=>{const d=await api.getDocFromServer(part(k));return d.exists()?d.data():null}; // a long photo list is stored in pieces (storage.mjs packManifest)
  const renew=async()=>{const a=await api.getDocFromServer(manifestRef);return a.exists()?(await unpackManifest(a.data().manifest,fromDrive)).media:null},know=manifest=>{if(photos)photos.source('shared',manifest?.media,(k,refs)=>fetchMedia(k,refs,fromDrive,readR2),renew,ref=>readPack(ref,fromDrive))};know(null); /* null: not read yet */ // photos come when a card needs them (photos.mjs)
  const isAdmin=!!user?.email&&adminHash(String(user.email).toLowerCase())===admin&&user.emailVerified!==false;
  photos?.setAdmin?.(isAdmin);
  async function read({local}={}){
    const a=await api.getDocFromServer(manifestRef);
    if(!a.exists())return{revision:0,manifest:null,state:M.empty()};
    const m=a.data();
    const manifest=await unpackManifest(m.manifest,fromDrive),state=await decode(manifest,fromDrive,{local:await localParts(local),readR2,lazy:photos&&(()=>true)});know(manifest);
    return{revision:m.revision,manifest,state};
  }
  async function head(){const a=await api.getDocFromServer(manifestRef);return a.exists()?a.data().revision:0}
  async function check(tx,base){const cur=await tx.get(manifestRef),rev=cur.exists()?cur.data().revision:0;if(rev!==base.revision)throw Error('공유 드라이브가 그새 바뀌었어요. 다시 시도하세요.')}
  // In small lots, three at a time: each lot that is up is told (onProgress), so the bar moves even on a slow line (2026-12-28)
  async function send(changed,base,told){const lots=[];for(const batch of batchParts(changed)){let lot=[],size=0;for(const r of batch){if(lot.length&&size+r.size>LOT){lots.push(lot);lot=[];size=0}lot.push(r);size+=r.size}if(lot.length)lots.push(lot)}
    let at=0,err=null;await Promise.all([0,1,2].map(async()=>{while(at<lots.length&&!err){const lot=lots[at++];try{await api.runTransaction(fs,async tx=>{await check(tx,base);for(const r of lot)tx.set(part(r.key),{payload:r.payload,hash:r.hash,size:r.size})});told(lot.reduce((n,r)=>n+r.size,0))}catch(e){err??=e}}}));if(err)throw err}
  // Admin only. Uploads changed chunks under fresh keys first; one small transaction then publishes the new manifest.
  async function write(state,base,{onProgress=()=>{}}={}){
    if(!isAdmin)throw Error('공유 드라이브는 관리자만 수정할 수 있어요.');
    const shared={...M.empty(),folders:state.folders,decks:state.decks,cards:state.cards,media:state.media};
    const rev=base.revision+1,encoded=await encode(shared,{base:base.manifest,load:photos&&(keys=>photos.load(keys,{keep:false})),onProgress,bundle,r2:r2&&{client:r2,scope:'shared',renew:photos?.renew,here:photos?.here}});
    const next=await stageRefs(base.manifest,reuseRefs(base.manifest,encoded),rev),delta=planWrites(base.manifest,next);
    const total=delta.changed.reduce((n,r)=>n+r.size,0);let sent=0;const told=n=>onProgress({bytes:true,done:sent+=n,total});told(0);await send(delta.changed,base,told);onProgress({finish:true});
    const list=await packManifest(next.manifest,async(i,h)=>'mediaindex_'+await contentDigits(i,h));let oldIndex=[];
    for(const batch of batchParts(list.parts))await api.runTransaction(fs,async tx=>{await check(tx,base);for(const r of batch)tx.set(part(r.key),{payload:r.payload,hash:r.hash,size:r.size})});
    await api.runTransaction(fs,async tx=>{const cur=await tx.get(manifestRef);if((cur.exists()?cur.data().revision:0)!==base.revision)throw Error('공유 드라이브가 그새 바뀌었어요. 다시 시도하세요.');oldIndex=cur.exists()?indexKeys(cur.data().manifest):[];tx.set(manifestRef,{schema:2,revision:rev,manifest:list.stored})});
    // Publication is durable; stale chunks are tidied afterwards and a failure there changes nothing for readers.
    try{const keep=new Set(refsOf(next.manifest).map(r=>r.key));for(const k of indexKeys(list.stored))keep.add(k);const old=[...delta.removed,...oldIndex].filter(k=>!keep.has(k));
      for(let i=0;i<old.length;i+=200)await api.runTransaction(fs,async tx=>{const cur=await tx.get(manifestRef);if(!cur.exists()||cur.data().revision!==rev)return;for(const k of old.slice(i,i+200))tx.delete(part(k))});
    }catch(e){console.warn('Shared chunk cleanup',e.message)}
    know(next.manifest);return{revision:rev,manifest:next.manifest,state:shared};
  }
  return{read,head,write,isAdmin,email:user?.email||'',reports:user?.uid?makeReports(api,fs,user,isAdmin):null};
}
