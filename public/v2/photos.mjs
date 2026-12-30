// 사진은 필요할 때만 (사용자 결정 2026-12-25 '글자를 먼저 받아 바로 학습, 사진은 그 덱을 열 때'): a library in memory holds {cold:true} for a photo
// that is already stored somewhere, and its data is brought from here when something needs it: memory → this device ('m:'+hash) → the server.
// A photo's key is the hash of its data, so an entry never changes and the same key means the same photo everywhere.
// A new photo stays {data} in the library until the page is opened again, so it is always written to the device and to the server with its card.
// A computer kept 260MB of them: on an 8GB Mac with other apps open that pushed the whole machine into swapping (2026-12-27); the next cards are read ahead anyway, from the disk in a few ms.
// A phone: 45MB (2026-12-28, 90 before) — about 500 photos of the size cards have, and still the whole of most decks.
import {hash} from './model.mjs';
const PHONE=typeof matchMedia==='function'&&matchMedia('(hover:none)').matches;
export const isCold=v=>!!v&&typeof v==='object'&&typeof v.data!=='string';
export function makePhotos({budget=PHONE?45e6:120e6,lanes=12}={}){
 // 잠금 덱 (vault.mjs): a photo of a locked deck is stored and sent encrypted. What is kept in memory to be shown is the readable one (locked:true), and that one is
 // never handed to whoever stores or sends (keep:false without open): those get the encrypted text as it is.
 let opener=null;const isLocked=v=>typeof v?.data==='string'&&v.data.startsWith('data:application/x-dc-locked;');
 const borrowed=new Set(),cache=new Map(),onDisk=new Set(),sources=new Map(),flying=new Map(),failed=new Map(),wanted=new Set(),waiting=new Set(),hears=new Set();let used=0,disk=null,flush=0;
 const size=v=>v.data.length,tell=(k,v)=>{waiting.delete(k);for(const f of hears)try{f(k,v)}catch(e){console.warn(e)}},STOP=8; // this many failures in a row (no internet, the day's quota): the rest is not tried
 function put(k,v){if(!v||typeof v.data!=='string')return;const was=cache.get(k);if(was){used-=size(was);cache.delete(k)}cache.set(k,v);used+=size(v);for(const [o,x] of cache){if(used<=budget||o===k)break;cache.delete(o);used-=size(x)}}
 const touch=k=>{const v=cache.get(k);if(v){cache.delete(k);cache.set(k,v)}return v};
 // where the server keeps each photo's pieces: 'mine' (this account's list), 'shared' … A list replaced by a newer one is not forgotten: a photo
 // only this device's cards still use can be brought from its old pieces (they stay for days, remote.mjs pruneHistory).
 function source(name,media,fetch,renew=null,pack=null){const was=sources.get(name),past=new Map(was?.past||[]);for(const [k,refs] of Object.entries(was?.media||{}))if(!media?.[k]?.length&&refs?.length)past.set(k,refs);for(const [k,refs] of Object.entries(media||{}))if(refs?.length)past.delete(k); // no pieces ([]): the photo is the 공유 드라이브's, not this list's
  sources.set(name,{media:media||{},known:!!media,fetch,renew,pack,past,renewed:0,renewing:null,sure:false});if(failed.size)retry()}
 const refs=(name,k)=>sources.get(name)?.media?.[k],listed=(name,k)=>!!refs(name,k)?.length;
 // May this account leave the photo to the 공유 드라이브 (storage.mjs encode)? Not the admin: a card they delete there takes its photo off the drive at once, and 휴지통 would have nothing to bring back.
 // This account has no pieces of it → none are made, whatever the drive's list says now: only the mirror's cards use it, and a photo taken off the drive since (a mirror, or an
 // earlier save, that is a little old) must not stop every save. It has a copy → that is let go only while the drive's list names the photo.
 let admin=false;const mirrored=(k,{cold,known})=>{if(cold&&Array.isArray(known)&&!known.length)return true;if(admin)return false;return cold&&!known?.length||!!sources.get('shared')?.media?.[k]?.length};
 const lost=new Map(),LOST=3600e3; // every list was read again just now and none has it: when
 const isLost=k=>Date.now()-(lost.get(k)??-LOST)<LOST;
 // the list is read again (at most every 30 s) when nobody names the photo or its pieces moved
 const again=s=>{if(!s.renew||Date.now()-s.renewed<30e3)return s.renewing||null;s.renewed=Date.now();return s.renewing=Promise.resolve(s.renew()).then(m=>{if(m){s.media=m;s.known=true}s.sure=!!m;return m}).catch(e=>{s.sure=false;console.warn('photo list',e?.message||e);return null})};
 // One document can hold a dozen photos (storage.mjs 사진 묶음): it is asked for once however many of them are wanted, and all of them go onto this device; only the wanted ones stay in memory.
 const packs=new Map();
 async function bring(s,k,refs){const r=refs[0];if(!(r?.pack===1&&s.pack))return s.fetch(k,refs);if(onDisk.has(k)&&disk){const v=(await disk.read([k]).catch(()=>null))?.get(k);if(typeof v?.data==='string')return v} // came with a neighbour a moment ago
  let job=packs.get(r.key);if(!job){job=(async()=>{const all=await s.pack(r);for(const [n,v] of Object.entries(all))if(n!==k&&s.media[n]?.[0]?.key===r.key){if(borrowed.has(k)&&!onDisk.has(n))borrowed.add(n);await save(n,v)}return all})(); /* only those this list still names: a photo taken out or locked since does not come back onto a device */packs.set(r.key,job);const drop=()=>{if(packs.get(r.key)===job)packs.delete(r.key)};job.then(all=>{if(Object.keys(all).every(n=>n===k||onDisk.has(n)||s.media[n]?.[0]?.key!==r.key))drop();else if(packs.size>4)packs.delete(packs.keys().next().value)},drop)}
  const v=(await job)[k];if(typeof v?.data!=='string')throw Error('SYNC_PART_MISSING_OR_CHANGED');return v}
 async function fromServer(k){if(typeof navigator!=='undefined'&&navigator.onLine===false)throw Error('offline');let last=null;const all=()=>[...sources.values()];
  for(const s of all()){const refs=s.media[k]?.length?s.media[k]:s.past.get(k);if(refs)try{return await bring(s,k,refs)}catch(e){last=e;if(!/MISSING/.test(e?.message||''))throw e}}
  for(const s of all()){await again(s);if(s.media[k]?.length)try{return await bring(s,k,s.media[k])}catch(e){last=e}}
  if(all().length&&all().every(s=>s.renew&&s.sure)&&(!last||/MISSING/.test(last.message||'')))lost.set(k,Date.now());throw last||Error('PHOTO_UNKNOWN')}
 const one=k=>{if(!flying.has(k)){const p=fromServer(k).finally(()=>flying.delete(k));flying.set(k,p)}return flying.get(k)};
 async function save(k,v){if(!disk||onDisk.has(k))return;try{await disk.write(k,v);onDisk.add(k);lost.delete(k)}catch(e){console.warn('photo not kept on this device',e?.name||e)}}
 // every photo in keys → Map(key → {data}); those that cannot be had are in the error (strict) or simply left out
 async function load(keys,{keep=true,strict=true,onProgress=null,go=()=>true,open=keep}={}){if(keep)for(const k of keys)borrowed.delete(k);const out=new Map(),rest=[];
  for(const k of new Set(keys)){const v=touch(k);v&&(open||!v.locked)?out.set(k,v):rest.push(k)}const all=out.size+rest.length,take=async(k,v)=>{if(open&&isLocked(v)){if(!opener)throw Error('PHOTO_LOCKED');v={data:await opener(v.data),locked:true}}out.set(k,v);failed.delete(k);lost.delete(k);if(keep)put(k,v);if(waiting.has(k))tell(k,v);onProgress?.({done:out.size,total:all})};
  let err=null,unread=false;const far=[];if(disk)for(let i=0;i<rest.length&&go();i+=32){const part=rest.slice(i,i+32);let got=null;try{got=await disk.read(part)}catch(e){unread=true;console.warn('photos on this device',e)}for(const k of part){const v=got?.get(k);if(v&&typeof v.data==='string'){onDisk.add(k);try{await take(k,v)}catch(e){err=e;failed.set(k,Date.now())}}else{if(got)onDisk.delete(k);far.push(k)}}}else far.push(...rest);
  let at=0,row=0;await Promise.all(Array.from({length:Math.min(lanes,far.length)},async()=>{while(at<far.length&&row<STOP&&go()){const k=far[at++];try{const v=await one(k);await save(k,v);row=0;await take(k,v)}catch(e){err=e;if(unread)lost.delete(k); /* it may well be on this device, which did not answer */if(!isLost(k))row++; /* gone for good, not a line that is down: the others are still tried */failed.set(k,Date.now())}}}));
  if(strict&&out.size<all){const n=all-out.size,e=Error(typeof navigator!=='undefined'&&navigator.onLine===false?'사진 '+n+'장을 아직 받지 않았어요. 인터넷에 연결한 뒤 다시 해 주세요.':/quota|resource-exhausted/i.test(String(err?.code)+err?.message)?'오늘 무료 사용량을 다 써서 사진 '+n+'장을 받지 못했어요. 오후 5시쯤부터 다시 돼요.':'사진 '+n+'장을 받지 못했어요. 잠시 뒤 다시 해 주세요.');e.cause=err;e.code=err?.code||(err?.message==='offline'?'unavailable':undefined); /* a dropped line is tried again by the sync itself (account.mjs) */e.missing=[...new Set(keys)].filter(k=>!out.has(k));throw e}
  return out}
 // the same, but a photo that is on no list any more is only told (lost), not a reason to have nothing: → {got, lost}
 async function loadMost(keys,o={}){const old=keys.filter(isLost);if(old.length){let here=null;try{here=disk?await disk.read(old):new Map()}catch{}for(const k of old)if(!here||typeof here.get(k)?.data==='string'||cache.has(k))lost.delete(k)} /* judged a while ago: it may have come onto this device since (a 묶음) */const gone=new Set(keys.filter(isLost)),rest=()=>keys.filter(k=>!gone.has(k));for(;;)try{return{got:await load(rest(),o),lost:[...gone]}}catch(e){const more=(e.missing||[]).filter(k=>isLost(k)&&!gone.has(k));if(!more.length||more.length<e.missing.length)throw e;more.forEach(k=>gone.add(k))}}
 // a 묶음 (pack.mjs) puts its photos here before its cards: a fault (no room) is told, not swallowed. → true: this device did not have it
 async function keep(k,v){borrowed.delete(k);await disk?.ready;lost.delete(k);if(onDisk.has(k))return false;if(!disk){put(k,v);return true}await disk.write(k,v);onDisk.add(k);return true}
 async function drop(keys){for(const k of keys){cache.has(k)&&(used-=size(cache.get(k)),cache.delete(k))}if(disk?.remove)await disk.remove(keys);for(const k of keys)onDisk.delete(k)}
 // a copy on this device that is not what its name says: the server's instead, which heals this device → {data}, or null when there is no good one (the copy here is then kept as it was)
 async function renew(k,bad){console.warn('damaged photo on this device',k.slice(0,8));let ok=null;await drop([k]);try{const v=(await loadMost([k],{keep:false})).got.get(k);if(v&&await hash(v.data)===k)ok=v}catch(e){if(e.code||/offline|network|fetch/i.test(String(e.cause?.message||e.message)))throw e /* a line that is down: looked for again next time */}finally{if(!ok){await drop([k]);try{await keep(k,bad)}catch{}}}return ok}
 // Photos that only pass through this device on their way to another store (r2.mjs carryOld): those it does not have yet are marked, and taken off it again afterwards — unless somebody looked at them or
 // opened their deck meanwhile (load, download, keep).
 const borrow=keys=>{for(const k of keys)if(!onDisk.has(k))borrowed.add(k)};
 async function giveBack(keys){const l=keys.filter(k=>borrowed.has(k));for(const k of l)borrowed.delete(k);const out=l.filter(k=>onDisk.has(k)&&!cache.has(k));if(out.length&&disk?.remove)try{for(const k of out)onDisk.delete(k); /* first: whoever asks for one now fetches it again */await disk.remove(out)}catch(e){console.warn('photos passing through',e?.name||e)}}
 // onto this device only (a deck that was opened): nothing is held in memory
 async function download(keys,{go=()=>true,onProgress=null}={}){for(const k of keys)borrowed.delete(k);await disk?.ready;const need=[...new Set(keys)].filter(k=>!onDisk.has(k));let at=0,got=0,row=0;
  await Promise.all(Array.from({length:Math.min(lanes,need.length)},async()=>{while(at<need.length&&row<STOP&&go()){const k=need[at++];try{const v=touch(k);await save(k,v&&!v.locked?v:await one(k));if(disk&&!onDisk.has(k))throw Error('not kept');borrowed.delete(k);got++;row=0}catch{row++}onProgress?.({done:got,total:need.length})}}));return{got,lost:need.length-got}}
 // the same library with the real data of these photos in it (all of them without refs): for what is written out — JSON, PDF, the backup
 async function fill(state,refs=null,o={}){const cold=(refs?[...new Set(refs)]:Object.keys(state.media||{})).filter(k=>isCold(state.media?.[k]));if(!cold.length)return state;
  const got=await load(cold,{keep:false,open:true,...o});return{...state,media:{...state.media,...Object.fromEntries(got)}}}
 // a photo something on screen needs: asked for together, told to listeners when it is there (data) or cannot be had (null)
 function want(k){if(Date.now()-(failed.get(k)||0)<8000)return false;wanted.add(k);waiting.add(k);if(!flush)flush=setTimeout(async()=>{flush=0;const keys=[...wanted];wanted.clear();const got=await load(keys,{strict:false}).catch(()=>new Map()); /* each one is told as it arrives (take) */for(const k of keys)if(waiting.has(k)){const v=got.get(k)||null;if(!v&&!failed.has(k))failed.set(k,Date.now());tell(k,v)}},0);return true}
 function retry(){const keys=[...failed.keys()];failed.clear();keys.forEach(want)}
 return{keep,drop,borrow,giveBack,renew,tell,here:k=>onDisk.has(k),get:k=>touch(k)?.data,has:k=>cache.has(k),put,load,fill,download,want,retry,source,refs,listed,mirrored,isLost,loadMost,onLost:null,setAdmin:v=>{admin=!!v},isMissing:k=>failed.has(k),
  forget(){sources.clear();lost.clear();borrowed.clear();admin=false} /* another account: what could not be had is asked for again when its list is known */,attachDisk(d){disk=d},attachOpener(f){opener=f},get ready(){return Promise.resolve(disk?.ready)}, /* it is known which photos this device has */onDisk,hear(f){hears.add(f);return()=>hears.delete(f)},get stored(){let n=0;const seen=new Set();for(const refs of Object.values(sources.get('mine')?.media||{}))for(const r of refs)if(r.r2!==1&&(!r.pack||!seen.has(r.key))){seen.add(r.key);n+=r.size||0}return n}, /* bytes this account's photos take on the server */get storedR2(){let n=0;for(const refs of Object.values(sources.get('mine')?.media||{}))for(const r of refs)if(r.r2===1)n+=r.size||0;return n}, /* and in R2 (r2.mjs) */get used(){return used},get room(){return 1-used/budget}}
}
export const photos=makePhotos();
