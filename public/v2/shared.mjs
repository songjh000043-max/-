// Shared drive on the server: one schema-2 snapshot at shared/drive (+ shared/drive/chunks/*),
// in the same chunked format as each user's own save. Everyone signed in may read it;
// only the admin account may write (enforced by firestore.rules, not just by this code).
import * as M from './model.mjs';
import {makeReports} from './reports.mjs';
import {encode,decode,PACKS,fetchMedia,readPack,planWrites,reuseRefs,stageRefs,batchParts,refsOf,localParts,packManifest,unpackManifest,indexKeys,contentDigits,manifestDigest,toMove,withMoved} from './storage.mjs';
import {nextOld,carryOld} from './r2.mjs';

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
  // last: the newest list seen here. chain: lists this page published itself only to name photos in R2 (movePhotos) — an edit that started from an earlier one of them goes on from the newest: its cards are the same.
  let last=null,chain=null,line=Promise.resolve();const turn=fn=>{const p=line.then(fn);line=p.catch(()=>{});return p}; // one that publishes at a time
  const see=(revision,manifest)=>{if(last&&revision<last.revision){know(last.manifest);return}last={revision,manifest};know(manifest)};
  async function read({local}={}){
    const a=await api.getDocFromServer(manifestRef);
    if(!a.exists())return{revision:0,manifest:null,state:M.empty()};
    const m=a.data();
    const manifest=await unpackManifest(m.manifest,fromDrive),state=await decode(manifest,fromDrive,{local:await localParts(local),readR2,lazy:photos&&(()=>true)});see(m.revision,manifest);
    return{revision:m.revision,manifest,state};
  }
  async function head(){const a=await api.getDocFromServer(manifestRef);return a.exists()?a.data().revision:0}
  async function check(tx,base){const cur=await tx.get(manifestRef),rev=cur.exists()?cur.data().revision:0;if(rev!==base.revision)throw Object.assign(Error('공유 드라이브가 그새 바뀌었어요. 다시 시도하세요.'),{moved:true})}
  // In small lots, three at a time: each lot that is up is told (onProgress), so the bar moves even on a slow line (2026-12-28)
  async function send(changed,base,told){const lots=[];for(const batch of batchParts(changed)){let lot=[],size=0;for(const r of batch){if(lot.length&&size+r.size>LOT){lots.push(lot);lot=[];size=0}lot.push(r);size+=r.size}if(lot.length)lots.push(lot)}
    let at=0,err=null;await Promise.all([0,1,2].map(async()=>{while(at<lots.length&&!err){const lot=lots[at++];try{await api.runTransaction(fs,async tx=>{await check(tx,base);for(const r of lot)tx.set(part(r.key),{payload:r.payload,hash:r.hash,size:r.size})});told(lot.reduce((n,r)=>n+r.size,0))}catch(e){err??=e}}}));if(err)throw err}
  // Admin only. Uploads changed chunks under fresh keys first; one small transaction then publishes the new manifest.
  const write=(state,base,o={})=>isAdmin?turn(()=>writeNow(state,base,o)):Promise.reject(Error('공유 드라이브는 관리자만 수정할 수 있어요.'));
  async function writeNow(state,base,{onProgress=()=>{}}){
    if(chain&&base.revision>=chain.from&&base.revision<chain.revision)base=chain;
    const shared={...M.empty(),folders:state.folders,decks:state.decks,cards:state.cards,media:state.media};
    const rev=base.revision+1,encoded=await encode(shared,{base:base.manifest,load:photos&&(keys=>photos.load(keys,{keep:false})),onProgress,bundle,r2:r2&&{client:r2,scope:'shared',renew:photos?.renew,here:photos?.here,mine:k=>photos?.refs('mine',k)}});
    const next=await stageRefs(base.manifest,reuseRefs(base.manifest,encoded),rev),delta=planWrites(base.manifest,next);
    const total=delta.changed.reduce((n,r)=>n+r.size,0);let sent=0;const told=n=>onProgress({bytes:true,done:sent+=n,total});told(0);await send(delta.changed,base,told);onProgress({finish:true});
    await publish(next.manifest,delta.removed,base);return{revision:rev,manifest:next.manifest,state:shared};
  }
  // A list whose documents are all up becomes the drive's — only if nobody published in between — and the documents it no longer names go.
  async function publish(manifest,removed,base){const rev=base.revision+1;
    const list=await packManifest(manifest,async(i,h)=>'mediaindex_'+await contentDigits(i,h));let oldIndex=[];
    for(const batch of batchParts(list.parts))await api.runTransaction(fs,async tx=>{await check(tx,base);for(const r of batch)tx.set(part(r.key),{payload:r.payload,hash:r.hash,size:r.size})});
    try{await api.runTransaction(fs,async tx=>{const cur=await tx.get(manifestRef);if((cur.exists()?cur.data().revision:0)!==base.revision)throw Object.assign(Error('공유 드라이브가 그새 바뀌었어요. 다시 시도하세요.'),{moved:true});oldIndex=cur.exists()?indexKeys(cur.data().manifest):[];tx.set(manifestRef,{schema:2,revision:rev,manifest:list.stored})})}
    catch(e){let there=null;try{const a=await api.getDocFromServer(manifestRef);if(a.exists()&&a.data().revision===rev)there=await manifestDigest(await unpackManifest(a.data().manifest,fromDrive))}catch{}if(there===null||there!==await manifestDigest(manifest))throw e} /* the line broke after it had gone through: it is ours and it is there */
    // Publication is durable; stale chunks are tidied afterwards and a failure there changes nothing for readers.
    try{const keep=new Set(refsOf(manifest).map(r=>r.key));for(const k of indexKeys(list.stored))keep.add(k);const old=[...removed,...oldIndex].filter(k=>!keep.has(k));
      for(let i=0;i<old.length;i+=200)await api.runTransaction(fs,async tx=>{const cur=await tx.get(manifestRef);if(!cur.exists()||cur.data().revision!==rev)return;for(const k of old.slice(i,i+200))tx.delete(part(k))});
    }catch(e){console.warn('Shared chunk cleanup',e.message)}
    see(rev,manifest);return rev;
  }
  // 예전에 올린 사진을 R2로 (2026-12-29, 관리자가 접속해 있을 때 뒤에서; account.mjs moveAll): as with one's own photos — in lots, each put there, looked for there once more, and only then named.
  // No card is touched: only the list changes. Another device published meanwhile → nothing of it is overwritten, {conflict:true}. → {moved, left, stopped, rest?, conflict?}
  const photosLeft=()=>!isAdmin||!r2?toMove(null):last?toMove(last.manifest):null; // null: not looked at yet
  async function movePhotos({onProgress=()=>{},go=()=>true,lot=300,gap=0,day=null,kept=new Set(),...how}={}){
    if(!isAdmin||!r2||!photos)return{moved:0,left:0,stopped:false};
    await photos.ready;const a=await api.getDocFromServer(manifestRef);if(!a.exists()){last??={revision:0,manifest:null};return{moved:0,left:0,stopped:false}}see(a.data().revision,await unpackManifest(a.data().manifest,fromDrive));
    const start=toMove(last.manifest).keys.length;let moved=0;const end=(stopped,o)=>({moved,left:toMove(last.manifest).keys.length,stopped,...o}),tell=(n=0)=>{const l=toMove(last.manifest);onProgress({done:Math.min(start,Math.max(0,start-l.keys.length)+n),total:start,pieces:l.pieces})};tell();
    for(;;){if(!go())return end(true);const media=last.manifest.media,{keys,rest}=nextOld(toMove(last.manifest).keys.filter(k=>!kept.has(k)),{photos,lot,day});if(!keys.length)return end(false,rest&&{rest});
      const map=new Map(),{full,enough,stopped}=await carryOld({r2,scope:'shared',photos,keys,media,map,kept,day,on:go,tell,here:k=>!!last.manifest.media[k]?.length,...how});if(stopped)return end(true);
      if(map.size){let n=0;try{await turn(async()=>{const base=last,next=withMoved(base.manifest,map);n=toMove(base.manifest).keys.length-toMove(next.manifest).keys.length;if(!n)return;await publish(next.manifest,next.removed,base);chain={from:chain?.revision===base.revision?chain.from:base.revision,...last}})}catch(e){if(e.moved)return end(true,{conflict:true});throw e}moved+=n;tell();await photos.giveBack(keys)}
      if(full)throw full;if(enough)return end(false,{rest:true});if(!map.size&&keys.some(k=>!kept.has(k)&&last.manifest.media[k]?.length))throw Error('사진 저장소에 올린 사진을 다시 찾지 못했어요.');if(gap)await new Promise(r=>setTimeout(r,gap))}
  }
  return{read,head,write,movePhotos,photosLeft,isAdmin,email:user?.email||'',reports:user?.uid?makeReports(api,fs,user,isAdmin):null};
}
