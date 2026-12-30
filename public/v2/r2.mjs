// Photos, sounds and videos in Cloudflare R2, through our own Worker (cloudflare/media-worker, 2026-12-28 무료 한도). Used only when r2-config.mjs has its address.
// A file's name is the hash of its data URL, as everywhere. It travels as plain bytes (a quarter smaller than base64) with the front of the data URL beside it, and comes back letter for letter.
// What would not come back the same — a locked deck's encrypted text, base64 written in an unusual way — goes up as its text (raw).
import {hash} from './model.mjs';
export const R2_MAX=32*1024*1024;
const PREFIX=/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)(?:;[a-z0-9-]+=[\x21-\x2b\x2d-\x3a\x3c-\x7e]+)*;base64,$/i;
const unb64=s=>{const b=atob(s),out=new Uint8Array(b.length);for(let i=0;i<b.length;i++)out[i]=b.charCodeAt(i);return out};
const b64=u=>{if(typeof u.toBase64==='function')return u.toBase64();const out=[];for(let i=0;i<u.length;i+=24576)out.push(btoa(String.fromCharCode(...u.subarray(i,i+24576))));return out.join('')}; // 24576 divides by 3: the parts join up
export function packUp(data){const cut=data.indexOf(',')+1,prefix=data.slice(0,cut),m=PREFIX.exec(prefix);
 if(m&&prefix.length<=200&&!data.startsWith('data:application/x-dc-locked;'))try{const body=unb64(data.slice(cut));if(body.length&&b64(body)===data.slice(cut))return{body,prefix,mime:m[1].toLowerCase()}}catch{}
 return{body:new TextEncoder().encode(data),raw:true,mime:(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)/i.exec(data)?.[1]||'application/octet-stream').toLowerCase()}}
// one of the Worker's three limits (the admin has none): said as it is, and not tried again by itself — account.mjs takes it for neither a line that is down nor the day's free use
const LIMITS={USER_QUOTA_EXCEEDED:'사진 저장 공간 200MB를 다 썼어요. 올리지 못한 사진은 지금 있는 곳에 그대로 있어요.',DAILY_UPLOAD_LIMIT:'하루에 올릴 수 있는 새 사진 2,000장을 다 올렸어요. 내일 오전 9시가 지나면 이어서 올릴 수 있어요.',BUCKET_QUOTA_EXCEEDED:'사진 저장소가 거의 가득 차서 새 사진을 올리지 못했어요. 관리자에게 알려 주세요.'};
export const r2Ref=(k,{body,mime})=>({key:'r2_'+k,hash:k,size:body.byteLength,r2:1,mime:mime.slice(0,100)});
const wait=(ms)=>typeof AbortSignal?.timeout==='function'?AbortSignal.timeout(Math.round(ms)):undefined;
export function makeR2({baseUrl='',token=async()=>null,uid='',fetchImpl=(...a)=>fetch(...a),now=Date.now}={}){
 // After a refusal the saves that follow do not ask again for what is bound to be refused: until the next day (UTC) for the day's count, ten minutes for the two sizes; '지금 동기화' and
 // the page opened again ask at once. Of a person's 200MB what is left is known, so a smaller photo still goes. (S-032, storage.mjs sendFar)
 let hold=null;const held=()=>{if(hold&&now()>=hold.until)hold=null;return hold};
 const base=String(baseUrl||'').replace(/\/+$/,''),path=(scope,k)=>{if(!/^[a-f0-9]{64}$/.test(k))throw Error('이미지 ID 오류');return scope==='shared'?'/media/shared/'+k:'/media/users/'+encodeURIComponent(uid)+'/'+k};
 // An answer that says no is told by its kind: 'unavailable' is tried again by the sync itself (account.mjs transient), 'resource-exhausted' waits like the day's free use
 async function ask(url,{ok=[],ms=60e3,...o}={}){for(let force=false;;force=true){const t=await token(force);if(!t)throw Object.assign(Error('사진 저장소에 로그인하지 못했어요.'),{code:'unavailable'});
  const signal=wait(ms);let r;try{r=await fetchImpl(base+url,{...o,headers:{...o.headers,Authorization:'Bearer '+t},signal})}catch(e){throw Object.assign(Error('사진 저장소 network: '+(e?.message||e)),{code:'unavailable',cause:e})}
  if(r.ok||ok.includes(r.status))return r;if(r.status===401&&!force)continue;
  const j=await r.json().catch(()=>null),why=j?.error;if(typeof why==='string'&&Object.hasOwn(LIMITS,why))throw Object.assign(Error(LIMITS[why]),{code:'photo-limit',limit:why,room:why==='USER_QUOTA_EXCEEDED'?Math.max(0,Number(j.limitBytes)-Number(j.usedBytes))||0:0});
  throw Object.assign(Error('사진 저장소 오류 ('+r.status+')'),{status:r.status,code:r.status>=500?'unavailable':r.status===429?'resource-exhausted':undefined})}}
 const read=async f=>{try{return await f()}catch(e){throw Object.assign(Error('사진 저장소 network: '+(e?.message||e)),{code:'unavailable',cause:e})}}; // the line broke in the middle of the bytes
 return{enabled:!!base,get held(){return held()?.limit||null},
  waits:(k,size=null)=>{const h=held();return!!h&&(h.limit!=='USER_QUOTA_EXCEEDED'||(size===null?h.keys.has(k):size>h.room&&!!h.keys.add(k)))},
  refused(k,e){const h=held(),keys=h?.keys||new Set();keys.add(k);hold={limit:e.limit,keys,room:e.room||0,until:e.limit==='DAILY_UPLOAD_LIMIT'?(Math.floor(now()/864e5)+1)*864e5+60e3:now()+600e3}},again(){hold=null},
  async exists(scope,keys){const all=[...new Set(keys)],have=new Set();let at=0;await Promise.all([0,1,2].map(async()=>{while(at<all.length){ /* the Worker takes 500, but its free plan gives one question little time */const i=at;at+=200;const r=await ask('/media/exists',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope,hashes:all.slice(i,i+200)})});for(const k of (await read(()=>r.json())).have||[])have.add(k)}}));return have},
  // Photos of one's own that go onto the 공유 드라이브 (admin): copied inside the store, nothing is sent from here (2026-12-30). list: [key, size] · there(k): it is there now, with the size it should have.
  // Whatever does not work out — an older Worker, one that is missing, a fault — is simply not told: the caller sends that photo itself.
  async share(list,there){const lots=[];let lot=null,sum=0;for(const x of list){if(!lot||lot.length>=12||sum+x[1]>30e6){lots.push(lot=[]);sum=0}lot.push(x);sum+=x[1]}
   let at=0,off=false;await Promise.all([0,1,2,3,4,5].map(async()=>{while(at<lots.length&&!off){const size=new Map(lots[at++]);try{const r=await ask('/media/share',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({hashes:[...size.keys()]}),ms:120e3});
    for(const [k,n] of (await read(()=>r.json())).have||[])if(size.get(k)===n)there(k)}catch(e){off=true;console.warn('photos not copied inside the store',e?.message||e)}}}))},
  async put(scope,k,data){const p=packUp(data),ref=r2Ref(k,p);if(ref.size>R2_MAX)throw Error('파일이 너무 커요. 하나에 30MB까지 저장할 수 있어요.');
   await ask(path(scope,k),{method:'PUT',body:p.body,headers:p.raw?{'Content-Type':data.startsWith('data:application/x-dc-locked;')?'application/x-dc-locked':'text/plain','X-DC-Raw':'1'}:{'Content-Type':p.mime,'X-Original-Data-URL-Prefix':p.prefix},ms:60e3+ref.size/25});if(hold)hold.room-=ref.size;return ref}, // a slow line: 25KB a second
  // no-store: the photo is kept in this app's own place on the device (photos.mjs), not a second time by the browser
  async get(scope,k){const r=await ask(path(scope,k),{ok:[404],ms:120e3,cache:'no-store'});if(r.status===404)throw Error('SYNC_PART_MISSING_OR_CHANGED');const u=new Uint8Array(await read(()=>r.arrayBuffer())),
   data=r.headers.get('X-DC-Raw')==='1'?new TextDecoder().decode(u):(r.headers.get('X-Original-Data-URL-Prefix')||'data:'+(r.headers.get('Content-Type')||'application/octet-stream')+';base64,')+b64(u);
   if(await hash(data)!==k)throw Error('SYNC_PART_MISSING_OR_CHANGED');return{data}},
  async remove(scope,k){await ask(path(scope,k),{method:'DELETE',ok:[404]})}}
}
// 예전 저장소의 사진을 이리로 (account.mjs 내 사진, shared.mjs 공유 드라이브의 사진) ───────────────────────────────────────
// Which photos go next: those on this device first (nothing is read from Firestore for them), then as many of the others as today's count allows (day, account.mjs moveDay; none: by hand).
// rest: there are more, but not for today.
export function nextOld(all,{photos,lot,day=null}){if(!day)return{keys:all.slice(0,lot),rest:false};const near=[],far=[];for(const k of all)(photos.here(k)?near:far).push(k);
 const keys=[...near,...far.slice(0,day.reads())].slice(0,Math.min(lot,day.puts()));return{keys,rest:!keys.length&&all.length>0}}
// These photos into R2, and looked for there once more: map (key → entry) then holds only what is there for certain. Nothing else is changed — naming them in a saved list is the caller's.
// A photo that was not on this device before is only passing through (photos.mjs borrow): once it is named the caller gives it back, so a phone does not fill up with decks nobody opened.
// media: the old list (sizes) · kept: gets those that cannot go · here(k): it is still a photo of the library · on(): go on? → {full: a limit's refusal, enough: today's share is used up, stopped}
export async function carryOld({r2,scope,photos,keys,media,map,kept,lanes=5,batch=24,day=null,here=()=>true,on=()=>true,tell=()=>{},calm=null}){
 const there=await r2.exists(scope,keys);let n=0,full=null,enough=false;
 // what is on this device is checked before it goes: a damaged copy under the photo's name would be the only one left once the old pieces are gone. The server's is taken instead, and heals this device.
 const true1=async(k,v)=>{if(await hash(v.data)===k)return v;day?.read(1);return photos.renew(k,v)};
 for(let i=0;i<keys.length&&!full&&!enough;){const part=[];let size=0;while(i<keys.length&&part.length<batch&&(!part.length||size<12e6)){const k=keys[i++];if(!here(k))continue;part.push(k);for(const r of media[k]||[])size+=r.pack?0:r.size} /* videos: a few at a time */
  day?.read(part.filter(k=>!photos.here(k)).length);photos.borrow(part);const {got,lost}=await photos.loadMost(part,{keep:false});lost.forEach(k=>kept.add(k));const todo=[...got];let at=0;
  await Promise.all(Array.from({length:Math.min(lanes,todo.length)},async()=>{while(at<todo.length&&on()&&!full&&!enough){const [k,x]=todo[at++];if(calm)await calm();const v=await true1(k,x),p=v&&packUp(v.data);if(!p||p.body.byteLength>R2_MAX){kept.add(k);continue}
   if(!here(k)||!on())continue; // its deck was locked or thrown away a moment ago: the readable photo does not go
   if(there.has(k)){map.set(k,r2Ref(k,p));tell(++n);continue}if(day&&!day.room(p.body.byteLength)){enough=true;continue}
   try{map.set(k,await r2.put(scope,k,v.data));tell(++n)}catch(e){if(!e.limit)throw e;full=e;full.key=k} /* one of the Worker's limits: what is up already still counts */}}));if(!on()&&!full)return{stopped:true}}
 const sure=map.size?await r2.exists(scope,[...map.keys()]):new Set();for(const k of [...map.keys()])if(!sure.has(k))map.delete(k);return{full,enough}}
