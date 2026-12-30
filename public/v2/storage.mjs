
import {hash,validate,isLink,cardRefs} from './model.mjs';
import {packUp,r2Ref} from './r2.mjs';
// Limits (2026-12-19 user '조각 한도래 — 비슷한 한도 다 찾아서 해결'): a Firestore document holds 1MiB, so a piece is at most 300KB of text and
// a big file (video, sound, large photo: over 1MB) is cut in 900KB pieces instead — 3x fewer pieces, and existing photos keep their pieces.
// The list of pieces (manifest) is ~190 bytes a piece; one document holds ~4700 — a longer list is stored in pieces itself (packManifest).
// 2026-12-22 (Osmosis 1884장 · 사진 4700개+ → '사진 목록이 너무 깁니다'): the photo list is stored in pieces when it is long (packManifest),
// so neither the list's size nor 5000 pieces caps the library any more — 20000 pieces, 450MB.
// 2026-12-23: 450 → 700MB (snapshots share the live photos, remote.mjs). The project's free 1GiB also holds the shared drive, the snapshots' text
// and other accounts, so this is about the end without paying. firestore.rules has the same number (734003200).
export const PART_LIMIT=300000,BIG_PART=900000,BIG_AT=1000000,MAX_BYTES=700*1024*1024,MAX_PARTS=20000,MANIFEST_MAX=900000,INDEX_AT=600000,MAX_WRITE_BYTES=6*1024*1024,MAX_WRITES=450;
const bytes=x=>new TextEncoder().encode(x).length;
const sections=['folders','decks','cards','ratings','events','trash','settings'];
const ASCII=/^[\x00-\x7f]*$/;
function splitUtf8(s,limit=PART_LIMIT){
 if(ASCII.test(s)){const result=[];for(let i=0;i<s.length;i+=limit)result.push(s.slice(i,i+limit));return result.length?result:['']} // photos are base64 (one byte a character): the same cut points, without walking 54MB a character at a time
 const result=[],enc=new TextEncoder(),room=new Uint8Array(limit);let at=0;while(at<s.length){const {read}=enc.encodeInto(s.slice(at,at+limit),room);if(!read)break;result.push(s.slice(at,at+read));at+=read}return result.length?result:[''] // as many whole characters as fit in limit bytes: the browser counts (walking 18MB a character at a time held the page ~70ms)
}
// The list text of a big library is made a slice at a time with a breath between (2026-12-26 '계속 중간에 툭툭 끊기는': each cloud save held the page 100–170ms in one go,
// in the middle of whatever was moving). The text is exactly JSON.stringify(value) — same pieces, same hashes. A hidden page does not breathe: its timers run once a second.
const breather=()=>{let lap=performance.now();return async()=>{if(performance.now()-lap<6||typeof document!=='undefined'&&document.hidden)return;await new Promise(r=>setTimeout(r,0));lap=performance.now()}};
// → the pieces splitUtf8(JSON.stringify(value)) gives, cut while the text is still coming in, so the whole of it is never put together or walked at once.
async function jsonPieces(value,breathe){if(!Array.isArray(value)||value.length<=60)return cut(JSON.stringify(value),false);const enc=new TextEncoder(),room=new Uint8Array(PART_LIMIT),out=[];let text='[';
 for(let i=0;i<value.length;i+=60){text+=(i?',':'')+JSON.stringify(value.slice(i,i+60)).slice(1,-1);if(i+60>=value.length)text+=']';await breathe();
  while(text.length>PART_LIMIT){const {read}=enc.encodeInto(text.slice(0,PART_LIMIT),room);out.push(text.slice(0,read));text=text.slice(read);await breathe()}} // over the limit in letters is over it in bytes: this piece is full whatever follows
 return[...out,...splitUtf8(text)]}
// A saved photo never changes (its key is the hash of its data), so its pieces are worked out once per session and reused: encoding the
// whole library (54MB of photos) on every cloud save held the page for ~1s — the hitch while flipping cards (user 2026-12-18 '연타하다 턱 걸려').
// The piece text itself is only rebuilt when a write actually needs it (new photos). Same pieces, same hashes, same manifest as before.
const mediaMemo=new Map(),isPlain=v=>v&&typeof v==='object'&&typeof v.data==='string'&&Object.keys(v).length===1;
const cut=(raw,media)=>splitUtf8(raw,media&&raw.length>BIG_AT?BIG_PART:PART_LIMIT);
function lazyPart(v,i,r){const p={hash:r.hash,size:r.size};Object.defineProperty(p,'payload',{enumerable:true,configurable:true,get(){const x=cut(JSON.stringify(v),true)[i];Object.defineProperty(p,'payload',{value:x,enumerable:true,writable:true});return x}});return p}
// A photo that is not in memory ({cold:true}, photos.mjs): the server's list (base) already names its pieces — the same refs go into the new list and nothing
// is written. Not in the list (added while offline, then the page was opened again): its data is brought by load and packed like a new one. Never left out.
const heldPart=r=>{const p={hash:r.hash,size:r.size};Object.defineProperty(p,'payload',{enumerable:true,configurable:true,get(){throw Error('SYNC_PART_MISSING_OR_CHANGED')}});return p};
// 사진 묶음 (2026-12-28, 무료 한도): a document is one read and one write whatever its size, so new photos of up to 250KB go up together, to 650KB a document: {hash:{data}, …}.
// Each photo's entry in the list names that one document ({key,hash,size,pack:1}); it is counted, written and deleted once, and stays while any photo in it is still named.
// Photos already on the server stay as they are. One new small photo by itself goes up as before. A document holds photos of one deck only (or of the same few decks): a deck that is
// locked or thrown away later takes its documents with it. Reading came a release before writing, so that pages left open can read them.
export const PACKS=true;
const PACK_ONE=250000,PACK_ALL=650000,isPack=a=>Array.isArray(a)&&a.length===1&&a[0]?.pack===1,packable=v=>isPlain(v)&&v.data.length<=PACK_ONE&&/^[\x20\x21\x23-\x5b\x5d-\x7e]*$/.test(v.data); // nothing JSON would write in another way: a line break in a photo's text once made its whole document unreadable (found in review)
// 사진 분리 저장 (2026-12-28, r2.mjs): a file kept in Cloudflare R2 stands in the list as one entry [{key:'r2_'+k,hash:k,size,r2:1,mime}]. It is no piece of the server's here: it is not counted in
// totalBytes, not written, not deleted. Lists with r2, m_, p_ and [] entries side by side are normal. An app from before stops at such a list ('저장 목록 검증 실패') before it saves anything.
export const R2_FILE=32*1024*1024,isR2=a=>Array.isArray(a)&&a.length===1&&a[0]?.r2===1;
const r2Ok=(k,r)=>r.hash===k&&r.key==='r2_'+k&&/^[a-f0-9]{64}$/.test(k)&&Number.isSafeInteger(r.size)&&r.size>=0&&r.size<=R2_FILE&&typeof r.mime==='string'&&r.mime.length>0&&r.mime.length<=100;
// how many photos of a list could still move to R2, and what they take here
export function toMove(manifest){const seen=new Set(),keys=[];let size=0;for(const [k,a] of Object.entries(manifest?.media||{}))if(Array.isArray(a)&&a.length&&!isR2(a)&&/^[a-f0-9]{64}$/.test(k)){keys.push(k);for(const r of a)if(!seen.has(r.key)){seen.add(r.key);size+=r.size||0}}return{keys,size,pieces:seen.size}}
// the parts of the library (cards, answers …) that are letter for letter the same in two saves: a save that only names moved photos leaves all of them so
export const sameParts=(a,b)=>sections.filter(k=>{const x=a?.sections?.[k],y=b?.sections?.[k];return Array.isArray(x)&&Array.isArray(y)&&x.length===y.length&&x.every((r,i)=>r.hash===y[i].hash&&r.size===y[i].size)});
// the same list with these photos (key → entry) in R2: everything else stays as it is. removed: the documents it no longer names — one that holds several photos goes with the last of them
export function withMoved(manifest,moved){const before=refsOf(manifest),media={...manifest.media};for(const [k,r] of moved)if(Array.isArray(media[k])&&media[k].length&&!isR2(media[k]))media[k]=[{...r}];
 const named=new Set([...Object.values(manifest.sections).flat(),...Object.values(media).flat()].filter(r=>r.r2!==1).map(r=>r.key)),gone=before.filter(r=>!named.has(r.key)),next={...manifest,media,totalBytes:manifest.totalBytes-gone.reduce((n,r)=>n+r.size,0)};refsOf(next);return{manifest:next,removed:gone.map(r=>r.key)}}
const packText=list=>'{'+list.map(([k,v])=>'"'+k+'":{"data":"'+v.data+'"}').join(',')+'}';
function packLists(list){const out=[];let at=[],n=2;for(const x of list){const len=x[1].data.length+80;if(at.length&&n+len>PACK_ALL){out.push(at);at=[];n=2}at.push(x);n+=len}if(at.length)out.push(at);return out}
// the photos of one document, every one checked against its own name; one that is not what it says is left out and does not hide its neighbours
export async function readPack(ref,read){const o=JSON.parse(await readPart(read,ref)),out={};for(const [k,v] of Object.entries(o))if(typeof v?.data==='string'&&await hash(v.data)===k)out[k]=v;return out}
// Photos that only the 공유 드라이브 mirror's cards use (2026-12-28, 무료 한도): they are kept once, in the drive, and not copied into every account. A card of my own or one in
// 휴지통 that uses the photo makes it mine. In the list such a photo stands with no pieces ([]): decode gives {cold:true} and photos.mjs brings it from the drive.
export function sharedOnly(s){const sh=new Set((s.decks||[]).filter(d=>d.shared).map(d=>d.id)),only=new Set(),own=new Set();if(!sh.size)return only;
 for(const c of s.cards||[])for(const k of cardRefs(c))(sh.has(c.deckId)?only:own).add(k);for(const e of s.trash||[])for(const r of e?.cards||[])for(const k of cardRefs(r.item))own.add(k);
 for(const k of own)only.delete(k);return only}
// photos of my own cards that stand in the list with no pieces although this device has them: over a limit of the photo store, to be sent by a later save
export function waitingHere(s,manifest,here){const ks=Object.entries(manifest?.media||{}).filter(([k,a])=>Array.isArray(a)&&!a.length&&s?.media?.[k]&&(typeof s.media[k].data==='string'||here(k))).map(([k])=>k);if(!ks.length)return ks;const only=sharedOnly(s);return ks.filter(k=>!only.has(k))}
// mirror(k,{cold,known}): photos.mjs says whether this one may be left to the drive
// r2: {client,scope} — photos the list does not name yet go to R2 before the list is made. moved: key → entry, photos already on the server that were just put there as well (account.mjs 기존 사진 옮기기)
export async function encode(s,{base=null,load=null,onProgress=null,mirror=null,bundle=false,r2=null,moved=null}={}){
 validate(s);const parts={},manifest={schema:2,sections:{},media:{},totalBytes:0},breathe=breather();await breathe();
 async function pack(prefix,value){const chunks=prefix.startsWith('m_')?cut(JSON.stringify(value),true):await jsonPieces(value,breathe),refs=[];for(const [i,payload] of chunks.entries()){await breathe();const key=prefix+'_'+i,utf8=new TextEncoder().encode(payload),digest=await hash(utf8),size=utf8.length;parts[key]={payload,hash:digest,size};manifest.totalBytes+=size;refs.push({key,hash:digest,size})}return refs}
 for(const k of sections)manifest.sections[k]=await pack(k,s[k]);
 // to R2, ten at a time: what is there already is not sent again. Anything that goes wrong stops the save before the list is made; the device keeps all of it. Only a photo that is over one of
 // the store's limits stops nothing (S-032, 사용자 확정 2026-12-28): its place in the list stays empty ([]), it is kept on this device alone — never sent to Firestore — and a later save sends it.
 // r2.mine(k): this account's own entry for it (공유 드라이브에 올릴 때) → it is copied inside the store and is neither read here nor sent (2026-12-30 '사진 업로드 속도가 너무 느린데')
 async function sendFar(all){let done=0;const keys=all.filter(k=>{const w=r2.client.waits(k)&&r2.here?.(k)||typeof s.media[k]?.data!=='string'&&r2.absent?.(k);if(w)manifest.media[k]=[];return!w}),tell=k=>onProgress?.({photos:true,done:++done,total:keys.length,key:k});
  // an empty place only for a photo that is on this device for certain (or can be had from the 공유 드라이브): it may be the only copy there is
  const waits=async(k,v)=>{if(!r2.here?.(k))try{await r2.keep?.(k,{data:v.data})}catch(e){if(!r2.listed?.(k))throw Error('이 기기에 자리가 없어서 한도를 넘은 사진을 보관하지 못했어요. 기기 저장 공간을 비운 뒤 다시 저장해 주세요.')}manifest.media[k]=[]};if(!keys.length)return;
  onProgress?.({photos:true,done:0,total:keys.length});const there=await r2.client.exists(r2.scope,keys),mine=new Map(r2.mine?keys.map(k=>[k,r2.mine(k)]).filter(([,a])=>isR2(a)):[]),own=k=>{const {key,hash:h,size,mime}=mine.get(k)[0];manifest.media[k]=[{key,hash:h,size,r2:1,mime}];tell(k)};
  if(mine.size){for(const k of mine.keys())if(there.has(k))own(k);const list=[...mine].filter(([k])=>!there.has(k)).map(([k,[r]])=>[k,r.size]);if(list.length)await r2.client.share(list,own)}
  const todo=keys.filter(k=>!manifest.media[k]),lots=new Map(),lot=n=>{let p=lots.get(n);if(!p){const cold=todo.slice(n*24,n*24+24).filter(k=>typeof s.media[k]?.data!=='string');p=cold.length&&load?load(cold):Promise.resolve(new Map());p.catch(()=>{});lots.set(n,p);lots.delete(n-3)}return p}; // read 24 at a time, the next ones while these are on their way
  let at=0,dead=false,flying=0;const free=[],room=async n=>{while(flying&&flying+n>16e6)await new Promise(ok=>free.push(ok));flying+=n},end=n=>{flying-=n;free.splice(0).forEach(f=>f())}; // videos: not ten at once
  const one=async(k,v)=>{if(v?.gone){manifest.media[k]=[];return}if(typeof v?.data!=='string')throw Error('사진 1장을 찾지 못해 저장을 멈췄어요. 인터넷에 연결한 뒤 다시 저장해요.');
   const same=await hash(v.data)===k;if(!same&&v.data.startsWith('data:application/x-dc-locked;')){manifest.media[k]=[];return} /* a readable photo's name whose data was encrypted here since (app.mjs sweepPhotos) */const good=same?v:await r2.renew?.(k,v),p=good&&packUp(good.data);if(!p||p.body.byteLength>R2_FILE)manifest.media[k]=await pack('m_'+k,{data:v.data}); /* a long film of a locked deck: its encrypted text is over what R2 takes from us. In pieces here, as before — one file must not stop every save. So is a damaged one that is nowhere better */
   else if(there.has(k))manifest.media[k]=[r2Ref(k,p)];else if(r2.client.waits(k,p.body.byteLength))await waits(k,good);else{const n=p.body.byteLength;await room(n);try{if(!dead)manifest.media[k]=[await r2.client.put(r2.scope,k,good.data)]}catch(e){if(!e.limit)throw e;r2.client.refused(k,e);await waits(k,good)}finally{end(n)}}};
  await Promise.all(Array.from({length:Math.min(10,todo.length)},async()=>{while(at<todo.length&&!dead){const i=at++,n=Math.floor(i/24),k=todo[i];try{const got=await lot(n);if((n+1)*24<todo.length&&[...got.values()].reduce((m,v)=>m+(v?.data?.length||0),0)<8e6)lot(n+1); /* films: the next ones are read when these are gone */if(dead)return;await one(k,typeof s.media[k]?.data==='string'?s.media[k]:got.get(k));if(!dead)tell(k)}catch(e){dead=true;throw e}}}))}
 // photos the list does not name yet, 24 at a time (a deck copied from the 공유 드라이브 can bring hundreds)
 // A document of the server's in which a photo is no longer used, in a library with a locked deck: that photo may be the readable form of one that is encrypted now. The others are
 // put in a document of their own, and the old one goes when no kept save names it.
 const stale=new Set();if(s.decks.some(d=>d.lock)||(s.trash||[]).some(e=>(e?.decks||[]).some(r=>r.item?.lock)))for(const [k,a] of Object.entries(base?.media||{}))if(isPack(a)&&!Object.hasOwn(s.media,k))stale.add(a[0].key);
 const knownOf=k=>{const a=base?.media?.[k];return isPack(a)&&stale.has(a[0].key)?undefined:a};
 const only=mirror?sharedOnly(s):new Set(),left=new Set([...only].filter(k=>s.media[k]&&!isLink(k)&&mirror(k,{cold:typeof s.media[k]?.data!=='string',known:knownOf(k)})));
 const lack=Object.keys(s.media).sort().filter(k=>!isLink(k)&&!left.has(k)&&typeof s.media[k]?.data!=='string'&&!knownOf(k)?.length);let held=new Map();const fresh=[],far=[]; // small photos the list does not name yet: put together below · those that go to R2
 for(const k of Object.keys(s.media).sort()){await breathe(); /* let taps through between photos */if(isLink(k))continue; /* an internet address has nothing to store */if(!/^[a-f0-9]{64}$/.test(k))throw Error('이미지 ID 오류');if(left.has(k)){manifest.media[k]=[];continue}let v=s.media[k];const m=mediaMemo.get(k);
  if(isR2(base?.media?.[k])||moved?.has(k)){const {key,hash:h,size,mime}=isR2(base?.media?.[k])?base.media[k][0]:moved.get(k);manifest.media[k]=[{key,hash:h,size,r2:1,mime}];continue} /* stays there, also when R2 is switched off here */
  if(r2&&!knownOf(k)?.length&&!base?.media?.[k]?.length){manifest.media[k]=null;far.push(k);continue} /* one that was in a document put aside (stale) is no new photo: it gets a document here, as without R2 — a limit there must not take it off the server */
  if(isPack(knownOf(k))){const {key,hash:h,size}=base.media[k][0];manifest.media[k]=[{key,hash:h,size,pack:1}];if(!parts[key]){parts[key]=heldPart({hash:h,size});manifest.totalBytes+=size}continue} /* already in a document of the server's */
  if(bundle&&!knownOf(k)?.length&&packable(v)&&await hash(v.data)===k){manifest.media[k]=null;fresh.push([k,v]);continue}
  if(v&&typeof v==='object'&&typeof v.data!=='string'){const known=knownOf(k);
   if(Array.isArray(known)&&known.length){manifest.media[k]=known.map((r,i)=>{const key='m_'+k+'_'+i;parts[key]=heldPart(r);manifest.totalBytes+=r.size;return{key,hash:r.hash,size:r.size}});continue}
   if(!held.has(k)&&load){const part=lack.slice(lack.indexOf(k)).slice(0,24);held=await load(part);onProgress?.({photos:true,done:lack.indexOf(k)+part.length,total:lack.length})}v=held.get(k);if(v?.gone){manifest.media[k]=[];continue} /* it was only in the drive and is no longer there (remote.mjs): one lost photo does not stop every save */if(typeof v?.data!=='string')throw Error('사진 1장을 찾지 못해 저장을 멈췄어요. 인터넷에 연결한 뒤 다시 저장해요.');
   if(bundle&&packable({data:v.data})&&await hash(v.data)===k){manifest.media[k]=null;fresh.push([k,{data:v.data}]);continue}
   manifest.media[k]=await pack('m_'+k,{data:v.data});continue}
  if(m&&m.value===v||m&&isPlain(v)&&m.data===v.data){manifest.media[k]=m.refs.map((r,i)=>{parts[r.key]=lazyPart(v,i,r);manifest.totalBytes+=r.size;return{...r}});continue}
  manifest.media[k]=await pack('m_'+k,v);if(isPlain(v))mediaMemo.set(k,{value:v,data:v.data,refs:manifest.media[k].map(r=>({...r}))})}
 if(far.length){const at=new Map();for(const c of s.cards)for(const k of cardRefs(c))if(!at.has(k))at.set(k,at.size);await sendFar(far.sort((a,b)=>(at.get(a)??1e9)-(at.get(b)??1e9)))} /* deck by deck, so the one on its way can be named (upload-card.mjs) */
 // in the order of the cards — the photos of one deck are looked at together — and never two decks' photos in one document
 const groups=new Map();if(fresh.length>1){const decks=new Map(),at=new Map(),of=new Map();for(const c of [...s.cards,...s.trash.flatMap(e=>(e.cards||[]).map(r=>r.item))]){let l=decks.get(c.deckId);if(!l)decks.set(c.deckId,l=[]);l.push(c)}
  for(const [d,l] of decks)for(const c of l)for(const k of cardRefs(c)){if(!at.has(k)){at.set(k,at.size);of.set(k,new Set())}of.get(k).add(d)}
  fresh.sort((a,b)=>(at.get(a[0])??1e9)-(at.get(b[0])??1e9)||(a[0]<b[0]?-1:1));for(const x of fresh){const g=[...of.get(x[0])||[]].sort().join();if(!groups.has(g))groups.set(g,[]);groups.get(g).push(x)}}else groups.set('',fresh);
 for(const list of [...groups.values()].flatMap(packLists)){await breathe();if(list.length===1){const [k,v]=list[0];manifest.media[k]=await pack('m_'+k,v);continue}
  const text=packText(list),digest=await hash(text),key='p_'+digest+'_0',size=text.length,part={hash:digest,size};Object.defineProperty(part,'payload',{enumerable:true,configurable:true,get(){return packText(list)}}); /* made again when it is sent: the texts of a big import are not all held at once */
  parts[key]=part;manifest.totalBytes+=size;for(const [k] of list)manifest.media[k]=[{key,hash:digest,size,pack:1}]}
 // 2026-12-18: the part cap was 512 (app-only, not in firestore.rules) and a library of 472 photos hit it at 54MB of 64MB.
 // A photo costs ~240 bytes of manifest, so the 500KB manifest check is the real ceiling (~2000 photos); the message says which limit.
 const nParts=Object.keys(parts).length,mb=n=>(n/1048576).toFixed(1)+'MB';
 if(manifest.totalBytes>MAX_BYTES||nParts>MAX_PARTS)throw Error('무료 운영용 계정 저장 한도에 도달했습니다('+(manifest.totalBytes>MAX_BYTES?'용량 '+mb(manifest.totalBytes)+' / '+mb(MAX_BYTES):'조각 '+nParts+' / '+MAX_PARTS+'개')+'). 기존 자료를 유지하고 JSON 백업을 저장하세요.');
 return{manifest,parts}
}
export function refsOf(manifest){
 if(manifest?.schema!==2||!manifest.sections||!manifest.media||!Number.isSafeInteger(manifest.totalBytes)||manifest.totalBytes<0||manifest.totalBytes>MAX_BYTES)throw Error('저장 목록 형식 오류');
 for(const [k,a] of Object.entries(manifest.media))if(Array.isArray(a)&&a.some(r=>r?.r2!==undefined)&&!(isR2(a)&&r2Ok(k,a[0])))throw Error('저장 목록 검증 실패');
 const packs=new Map(),media=Object.values(manifest.media).flat().filter(r=>{if(r?.r2===1)return false;if(r?.pack!==1)return true;const p=packs.get(r.key);if(p){if(p.hash!==r.hash||p.size!==r.size)throw Error('저장 목록 검증 실패');return false}packs.set(r.key,r);return true}),big=new Set(media),refs=[...Object.values(manifest.sections).flat(),...media]; /* a document that holds several photos is one piece */const seen=new Set(); // a file's pieces may be 900KB whatever their key: a big save stages them under b_ keys (2026-12-19 '저장 목록 검증 실패' after a video upload)
 if(refs.length>MAX_PARTS)throw Error('저장 목록 한도 초과');
 for(const r of refs){if(!r||!/^([a-z]+|[mp]_[a-f0-9]{64})_\d+$/.test(r.key)||! /^[a-f0-9]{64}$/.test(r.hash)||!Number.isInteger(r.size)||r.size<0||r.size>(big.has(r)?BIG_PART:PART_LIMIT)||seen.has(r.key))throw Error('저장 목록 검증 실패');seen.add(r.key)}
 if(refs.reduce((n,r)=>n+r.size,0)!==manifest.totalBytes)throw Error('저장 크기 불일치');return refs
}
// Pieces this device already holds (same SHA-256 as the server's piece) are taken from here instead of downloaded again
// (user 2026-12-17 '서버 불러오기·로딩이 너무 오래 걸려': every load fetched every chunk, photos/video included, 12 at a time).
// The map is hash -> {payload, media key}; a piece found here is the same bytes, so it is not hashed a second time.
const localCache=new WeakMap();
export async function localParts(state){
 if(!state||typeof state!=='object')return null;if(!localCache.has(state))localCache.set(state,partsOf(state));return localCache.get(state)} // asked for twice at the same moment (a merge): worked out once
async function partsOf(state){
 const map=new Map();try{
  const add=async(value,mediaKey)=>{for(const payload of cut(JSON.stringify(value),!!mediaKey))map.set(await hash(payload),{payload,mediaKey})};
  for(const k of sections)if(state[k]!==undefined)await add(state[k],null);
  // Photos/videos are not hashed (145MB took seconds on a phone each time the app opened): a file's id IS the hash of its data,
  // so decode() takes a local file whose id is in the server list as it is (sameMedia checks the piece sizes).
 }catch(e){console.warn('local parts',e);return null}
 map.state=state;return map
}
// the text of a whole library a second time: let go of once the download it was made for is over (2026-12-27: it stayed in a phone's memory as long as the page was open)
export const dropLocalParts=state=>{if(state&&typeof state==='object')localCache.delete(state)};
// The pieces a file would be cut into, by size only (base64 / links are plain ASCII: one byte a character).
function sameMedia(v,refs){if(!isPlain(v)||!Array.isArray(refs)||!refs.length||!ASCII.test(v.data)||/["\\]/.test(v.data))return false;const L=v.data.length+11,limit=L>BIG_AT?BIG_PART:PART_LIMIT,n=Math.max(1,Math.ceil(L/limit));if(refs.length!==n)return false;for(let i=0;i<n;i++)if(refs[i]?.size!==(i<n-1?limit:L-limit*(n-1)))return false;return true}
// A file already on this device whose pieces the server list names: remember them, so the next save does not cut and hash it again.
function remember(k,v,refs){mediaMemo.set(k,{value:v,data:v.data,refs:refs.map((r,i)=>({key:'m_'+k+'_'+i,hash:r.hash,size:r.size}))})}
export function seedMedia(state,manifest){if(!state?.media||!manifest?.media)return 0;let n=0;for(const [k,refs] of Object.entries(manifest.media)){if(isR2(refs))continue;const v=state.media[k],m=mediaMemo.get(k);if(m&&m.data===v?.data)continue;if(v&&sameMedia(v,refs)){remember(k,v,refs);n++}}return n}
async function readPart(read,r){const d=await read(r.key);if(!d||typeof d.payload!=='string'||d.hash!==r.hash||bytes(d.payload)!==r.size||await hash(d.payload)!==r.hash)throw Error('SYNC_PART_MISSING_OR_CHANGED');return d.payload}
// one photo from its pieces (photos.mjs brings it when a card needs it), checked as decode does
// readR2(k): from R2 (r2.mjs get)
export async function fetchMedia(k,refs,read,readR2=null){if(isR2(refs)){if(!readR2)throw Error('R2_UNAVAILABLE');return readR2(k)}if(isPack(refs)){const v=(await readPack(refs[0],read))[k];if(!v)throw Error('SYNC_PART_MISSING_OR_CHANGED');return v}const v=JSON.parse((await Promise.all(refs.map(r=>readPart(read,r)))).join(''));if(typeof v?.data!=='string'||await hash(v.data)!==k)throw Error('이미지 해시 불일치');return v}
// lazy(k): this photo stays {cold:true} unless the device's copy of the library holds its data — the text comes first (2026-12-25)
export async function decode(manifest,read,{local=null,onProgress=null,lazy=null,readR2=null}={}){
 const refs=refsOf(manifest),data=new Map(),fromHere=new Map(),need=[],kept={},want=new Set(Object.values(manifest.sections).flat().map(r=>r.key)),lm=local?.state?.media;
 if(lm)for(const [k,a] of Object.entries(manifest.media))if(/^[a-f0-9]{64}$/.test(k)&&lm[k]){if(isPack(a)||isR2(a)){if(isPlain(lm[k]))kept[k]=lm[k]}else if(sameMedia(lm[k],a)){kept[k]=lm[k];remember(k,lm[k],a)}}
 for(const [k,a] of Object.entries(manifest.media))if(!kept[k]&&/^[a-f0-9]{64}$/.test(k)&&Array.isArray(a)&&!a.length)kept[k]={cold:true}; // left to the 공유 드라이브 (sharedOnly)
 if(lazy)for(const [k,a] of Object.entries(manifest.media))if(!kept[k]&&/^[a-f0-9]{64}$/.test(k)&&lazy(k))kept[k]={cold:true};
 {const far=Object.entries(manifest.media).filter(([k,a])=>!kept[k]&&isR2(a)).map(([k])=>k);let at=0;await Promise.all(Array.from({length:Math.min(8,far.length)},async()=>{while(at<far.length){const k=far[at++];kept[k]=await fetchMedia(k,manifest.media[k],read,readR2)}}))}
 for(const [k,a] of Object.entries(manifest.media))if(!kept[k])for(const r of a)want.add(r.key);
 for(const r of refs){if(!want.has(r.key))continue;const l=local?.get(r.hash);if(l&&bytes(l.payload)===r.size){data.set(r.key,l.payload);fromHere.set(r.key,l.mediaKey)}else need.push(r)}
 let got=0;if(onProgress&&need.length)onProgress({done:0,total:need.length});
 for(let i=0;i<need.length;i+=96)await Promise.all(need.slice(i,i+96).map(async r=>{data.set(r.key,await readPart(read,r));if(onProgress)onProgress({done:++got,total:need.length})}));
 const parse=a=>{if(!Array.isArray(a)||!a.length)throw Error('누락된 데이터 구역');return JSON.parse(a.map(x=>data.get(x.key)).join(''))};
 const opened=new Map(),s={schema:2,media:{}};for(const k of sections)s[k]=parse(manifest.sections[k]);for(const [k,a] of Object.entries(manifest.media)){if(!/^[a-f0-9]{64}$/.test(k))throw Error('이미지 ID 오류');if(kept[k]){s.media[k]=kept[k];continue}if(isPack(a)){let o=opened.get(a[0].key);if(!o)opened.set(a[0].key,o=JSON.parse(data.get(a[0].key)));if(typeof o[k]?.data!=='string'||await hash(o[k].data)!==k)throw Error('이미지 해시 불일치');s.media[k]=o[k];continue}s.media[k]=parse(a);if(!a.every(r=>fromHere.get(r.key)===k)&&await hash(s.media[k].data)!==k)throw Error('이미지 해시 불일치')}validate(s);return s
}
export function planWrites(previous,next){
 const old=new Map(previous?refsOf(previous).map(r=>[r.key,r]):[]),refs=refsOf(next.manifest),keys=new Set(refs.map(r=>r.key));
 const changed=refs.filter(r=>old.get(r.key)?.hash!==r.hash).map(r=>{const p=next.parts[r.key];return{key:r.key,hash:p.hash,size:p.size,get payload(){return p.payload}}}), /* its text is made when it is sent: all of a big import at once was more than a phone has */ removed=[...old.keys()].filter(k=>!keys.has(k));
 const writeBytes=changed.reduce((n,r)=>n+r.size+1024,0)+removed.length*1024+bytes(JSON.stringify(next.manifest))+2048;
 return{changed,removed,writeBytes,requiresStaging:changed.length+removed.length+1>MAX_WRITES||writeBytes>MAX_WRITE_BYTES}
}

/* Keep the v2 manifest wire format and reuse unchanged chunks, including staged keys. */
export function reuseRefs(previous,next){
 const manifest=structuredClone(next.manifest),parts={};
 const remap=(refs,prior)=>refs.map((r,i)=>{if(r.r2===1)return{...r};const p=prior?.[i],key=p?.hash===r.hash&&p.size===r.size?p.key:r.key;parts[key]=next.parts[r.key];return {...r,key}});
 for(const k of sections)manifest.sections[k]=remap(manifest.sections[k],previous?.sections?.[k]);
 for(const k of Object.keys(manifest.media))manifest.media[k]=remap(manifest.media[k],previous?.media?.[k]);
 refsOf(manifest);return{manifest,parts}
}
export function revisionPrefix(rev){if(!Number.isSafeInteger(rev)||rev<1)throw Error('저장 버전 오류');return String(rev).padStart(16,'0')}
export async function stageRefs(previous,next,revision){
 const manifest=structuredClone(next.manifest),parts={},old=new Map(previous?refsOf(previous).map(r=>[r.key,r]):[]);
 const remap=async refs=>Promise.all(refs.map(async r=>{if(r.r2===1)return{...r};
  let key=r.key;if(old.get(key)?.hash!==r.hash){const digest=await hash(key+':'+r.hash);key='b_'+revisionPrefix(revision)+BigInt('0x'+digest).toString(10).padStart(78,'0')}
  parts[key]=next.parts[r.key];return{...r,key}
 }));
 for(const k of sections)manifest.sections[k]=await remap(manifest.sections[k]);
 for(const k of Object.keys(manifest.media))manifest.media[k]=await remap(manifest.media[k]);
 refsOf(manifest);return{manifest,parts}
}
export function batchParts(changed){
 const batches=[];let batch=[],size=0;
 for(const r of changed){const n=r.size+2048;if(batch.length&&(size+n>MAX_WRITE_BYTES||batch.length>=MAX_WRITES-1)){batches.push(batch);batch=[];size=0}batch.push(r);size+=n}
 if(batch.length)batches.push(batch);return batches
}
// The list as stored in its one document (1MiB cap). A short list is stored exactly as before (older app versions read it). A long one:
// the photo list (manifest.media) is cut into pieces like any other data and the document keeps their refs in mediaIndex, media:{}.
// Piece keys come from keyOf(i, sha) — named by their content, so an unchanged list is not written again. In memory and on the
// device the list is always whole; only the server document is packed. An older app reading a packed list stops ('이미지 누락')
// before it can save anything.
export async function packManifest(manifest,keyOf){
 if(bytes(JSON.stringify(manifest))<=INDEX_AT)return{stored:manifest,parts:[]};
 const {media,...rest}=manifest,parts=[];
 for(const [i,payload] of splitUtf8(JSON.stringify(media),PART_LIMIT).entries()){const digest=await hash(payload);parts.push({key:await keyOf(i,digest),payload,hash:digest,size:bytes(payload)})}
 const stored={...rest,media:{},mediaIndex:parts.map(({key,hash,size})=>({key,hash,size}))};
 if(bytes(JSON.stringify(stored))>MANIFEST_MAX)throw Error('저장 목록 한도 초과');return{stored,parts}
}
export const indexKeys=stored=>Array.isArray(stored?.mediaIndex)?stored.mediaIndex.map(r=>r.key):[];
// held (indexParts): the pieces of the photo list this device already has, hash → text. With ~5000 photos the list is over 1MB and mostly the same as last time.
export async function indexParts(manifest){const map=new Map(),media=manifest?.media;if(media&&Object.keys(media).length)for(const p of splitUtf8(JSON.stringify(media),PART_LIMIT))map.set(await hash(p),p);return map}
export async function unpackManifest(stored,read,held=null){
 if(!Array.isArray(stored?.mediaIndex))return stored;
 const text=await Promise.all(stored.mediaIndex.map(async r=>{const h=held?.get(r.hash);if(h!==undefined&&bytes(h)===r.size)return h;const d=await read(r.key);if(!d||typeof d.payload!=='string'||d.hash!==r.hash||bytes(d.payload)!==r.size||await hash(d.payload)!==r.hash)throw Error('SYNC_PART_MISSING_OR_CHANGED');return d.payload}));
 const {mediaIndex,...rest}=stored,media=JSON.parse(text.join(''));if(!media||typeof media!=='object'||Array.isArray(media))throw Error('저장 목록 형식 오류');return{...rest,media}
}
// a piece key from its content: 78 digits, so it fits the chunk names firestore.rules allows
export const contentDigits=async (i,digest)=>BigInt('0x'+await hash('mediaindex:'+i+':'+digest)).toString(10).padStart(78,'0');
export async function manifestDigest(m){
 if(!m)return null;refsOf(m);
 const content=a=>a.map(r=>r.r2===1?[r.hash,r.size,1]:[r.hash,r.size]); // the same photo moved to R2 is another save
 return hash(JSON.stringify([sections.map(k=>content(m.sections[k])),Object.keys(m.media).sort().map(k=>[k,content(m.media[k])])]))
}
// The backup file. One string cannot be longer than ~512MB in Chrome, so a big library is written photo by photo (the same text as
// JSON.stringify(state,null,2)) and read back the same way (2026-12-23, with the 700MB limit).
const backupHead=state=>{const {media={},...rest}=state,ids=Object.keys(media),text=JSON.stringify({...rest,media:{}},null,2);return{media,ids,text,out:[text.slice(0,text.lastIndexOf('{}'))+'{\n'],piece:(k,v,i)=>new Blob(['    '+JSON.stringify(k)+': '+JSON.stringify(v,null,2).replace(/\n/g,'\n    ')+(i<ids.length-1?',':'')+'\n'])}};
export function backupBlob(state){
 const {media,ids,text,out,piece}=backupHead(state);if(!ids.length)return new Blob([text],{type:'application/json'});
 ids.forEach((k,i)=>{if(typeof media[k]?.data!=='string')throw Error('사진을 아직 받지 않았어요.');out.push(piece(k,media[k],i))});
 out.push('  }\n}');return new Blob(out,{type:'application/json'})
}
// the same file, with the photos that are not in memory brought 32 at a time (load: photos.mjs) — the library is never whole in memory
export async function backupFile(state,load,{onProgress=null}={}){
 const {media,ids,text,out,piece}=backupHead(state);if(!ids.length)return new Blob([text],{type:'application/json'});
 for(let i=0;i<ids.length;i+=32){const part=ids.slice(i,i+32),res=await load(part.filter(k=>typeof media[k]?.data!=='string'),{keep:false}),got=res.got||res,lost=new Set(res.lost); /* photos.loadMost: one that is nowhere any more does not cost the whole backup */
  part.forEach((k,j)=>{const v=typeof media[k]?.data==='string'?media[k]:got.get(k)||(lost.has(k)?{cold:true}:null);if(typeof v?.data!=='string'&&!v?.cold)throw Error('사진을 받지 못했어요.');out.push(piece(k,v,i+j))});onProgress?.({done:Math.min(ids.length,i+32),total:ids.length})}
 out.push('  }\n}');return new Blob(out,{type:'application/json'})
}
export const BIG_FILE=300*1024*1024;
export async function readBackup(file,{bigAt=BIG_FILE}={}){
 if(file.size<bigAt)return JSON.parse(await file.text());
 // line by line: everything but the photo list is one JSON text, each photo ("    "id": { … }") another
 const rest=[],media={};let mode='',entry=[],tail=[];
 const line=l=>{
  if(!mode){if(/^  "media": \{\s*$/.test(l)){mode='media';rest.push('  "media": {}')}else rest.push(l);return}
  if(mode==='media'){if(/^  \},?\s*$/.test(l)){rest[rest.length-1]+=l.trim().slice(1);mode='done';return}
   entry.push(l);if(/^    \},?\s*$/.test(l)||/^    ".*[\]}"0-9a-z],?\s*$/.test(l)&&entry.length===1){Object.assign(media,JSON.parse('{'+entry.join('').trimEnd().replace(/,$/,'')+'}'));entry=[]}return}
  rest.push(l)};
 const reader=file.stream().getReader(),dec=new TextDecoder();
 const feed=t=>{let i=0,j;while((j=t.indexOf('\n',i))>=0){tail.push(t.slice(i,j));line(tail.join(''));tail=[];i=j+1}if(i<t.length)tail.push(t.slice(i))};
 for(;;){const {done,value}=await reader.read();if(done)break;feed(dec.decode(value,{stream:true}))}
 feed(dec.decode());if(tail.length)line(tail.join(''));
 if(mode==='media'||entry.length)throw Error('백업 파일이 중간에 끊겼습니다.');
 const state=JSON.parse(rest.join('\n'));if(mode)state.media=media;return state
}
