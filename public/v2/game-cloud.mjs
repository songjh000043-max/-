// 게임 진행 공유 (2026-12-25, 사용자 허가): one save per account and game, beside the study data and never mixed with it —
// users/<uid>/games/<game> (rev, time, number of pieces) + its chunks. The game decides when to load and save and what to do when
// two devices moved on separately (games/BRIDGE.md `api.cloud`); here a save only ever replaces the version it was based on.
import {hash} from './model.mjs';
export const CHUNK_BYTES=800000,MAX_CHUNKS=10;
const WAIT=30000; // a request can hang without failing after a phone slept: the game must get its answer (a save that did go through is recognised at the next look)
const enc=new TextEncoder(),dec=new TextDecoder();
/* pieces of at most `limit` bytes, never cut inside a character */
export function cutText(text,limit=CHUNK_BYTES){
 const bytes=enc.encode(text),out=[];
 for(let at=0;at<bytes.length||!out.length;){let to=Math.min(bytes.length,at+limit);while(to<bytes.length&&(bytes[to]&0xc0)===0x80)to--;out.push(dec.decode(bytes.subarray(at,to)));at=to;if(!bytes.length)break}
 return out
}
const inTime=(p,ms)=>{let t;return Promise.race([p,new Promise((_,no)=>{t=setTimeout(()=>no(Error('game cloud: no answer')),ms)})]).finally(()=>clearTimeout(t))};
export function makeGameCloud(api,fs,uid,game,{wait=WAIT}={}){
 if(!/^[a-z0-9-]{1,40}$/.test(game))throw Error('game id');
 const top=api.doc(fs,'users',uid,'games',game),chunk=i=>api.doc(fs,'users',uid,'games',game,'chunks',String(i));
 const run=job=>{if(typeof navigator!=='undefined'&&navigator.onLine===false)return Promise.reject(Error('offline'));return inTime(api.runTransaction(fs,job),wait)};
 return{
  /** `{rev,savedAt,data}`, or null when this account never saved this game. Head and pieces are read in one transaction, so they belong together. */
  async load(){
   // the head and the first piece are asked for together (게임 방 요청 12-27): a packed save is nearly always that one piece, so opening the game waits for the server once less
   const got=await run(async tx=>{const [d,first]=await Promise.all([tx.get(top),tx.get(chunk(0))]);if(!d.exists())return null;const h=d.data(),parts=[first,...await Promise.all(Array.from({length:h.chunks-1},(_,i)=>tx.get(chunk(i+1))))];if(parts.some(p=>!p.exists()))throw Error('game cloud: a piece is missing');return{h,data:parts.map(p=>p.data().payload).join('')}});
   if(!got)return null;
   if(await hash(got.data)!==got.h.hash)throw Error('game cloud: damaged');
   return{rev:got.h.revision,savedAt:got.h.savedAt,data:got.data}
  },
  /** Writes only over the version `baseRev` (null = nothing saved yet); otherwise nothing changes and `conflict` says so. */
  async save(data,baseRev=null){
   if(typeof data!=='string')throw TypeError('game cloud: data must be text');
   const parts=cutText(data);if(parts.length>MAX_CHUNKS)throw RangeError('game cloud: too big');
   const sum=await hash(data),base=baseRev??0;
   try{return await run(async tx=>{
    const d=await tx.get(top),was=d.exists()?d.data():{revision:0,chunks:0};
    if(was.revision!==base)return{ok:false,conflict:true};
    const rev=base+1;
    parts.forEach((payload,i)=>tx.set(chunk(i),{payload}));
    for(let i=parts.length;i<was.chunks;i++)tx.delete(chunk(i));
    tx.set(top,{revision:rev,savedAt:Date.now(),chunks:parts.length,hash:sum});
    return{ok:true,rev}
   })}catch(e){
    // two devices at the same moment: the rules may refuse the later one before the transaction sees that it lost
    if(e?.code!=='permission-denied')throw e;
    const now=await run(async tx=>{const d=await tx.get(top);return d.exists()?d.data().revision:0});if(now===base)throw e;return{ok:false,conflict:true}
   }
  }
 }
}
