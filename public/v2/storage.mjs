
import {hash,validate,isLink} from './model.mjs';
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
export async function encode(s,{base=null,load=null,onProgress=null}={}){
 validate(s);const parts={},manifest={schema:2,sections:{},media:{},totalBytes:0},breathe=breather();await breathe();
 async function pack(prefix,value){const chunks=prefix.startsWith('m_')?cut(JSON.stringify(value),true):await jsonPieces(value,breathe),refs=[];for(const [i,payload] of chunks.entries()){await breathe();const key=prefix+'_'+i,utf8=new TextEncoder().encode(payload),digest=await hash(utf8),size=utf8.length;parts[key]={payload,hash:digest,size};manifest.totalBytes+=size;refs.push({key,hash:digest,size})}return refs}
 for(const k of sections)manifest.sections[k]=await pack(k,s[k]);
 // photos the list does not name yet, 24 at a time (a deck copied from the 공유 드라이브 can bring hundreds)
 const lack=Object.keys(s.media).sort().filter(k=>!isLink(k)&&typeof s.media[k]?.data!=='string'&&!base?.media?.[k]?.length);let held=new Map();
 for(const k of Object.keys(s.media).sort()){await breathe(); /* let taps through between photos */if(isLink(k))continue; /* an internet address has nothing to store */if(!/^[a-f0-9]{64}$/.test(k))throw Error('이미지 ID 오류');let v=s.media[k];const m=mediaMemo.get(k);
  if(v&&typeof v==='object'&&typeof v.data!=='string'){const known=base?.media?.[k];
   if(Array.isArray(known)&&known.length){manifest.media[k]=known.map((r,i)=>{const key='m_'+k+'_'+i;parts[key]=heldPart(r);manifest.totalBytes+=r.size;return{key,hash:r.hash,size:r.size}});continue}
   if(!held.has(k)&&load){const part=lack.slice(lack.indexOf(k)).slice(0,24);held=await load(part);onProgress?.({photos:true,done:lack.indexOf(k)+part.length,total:lack.length})}v=held.get(k);if(typeof v?.data!=='string')throw Error('사진 1장을 찾지 못해 저장을 멈췄어요. 인터넷에 연결한 뒤 다시 저장해요.');
   manifest.media[k]=await pack('m_'+k,{data:v.data});continue}
  if(m&&m.value===v||m&&isPlain(v)&&m.data===v.data){manifest.media[k]=m.refs.map((r,i)=>{parts[r.key]=lazyPart(v,i,r);manifest.totalBytes+=r.size;return{...r}});continue}
  manifest.media[k]=await pack('m_'+k,v);if(isPlain(v))mediaMemo.set(k,{value:v,data:v.data,refs:manifest.media[k].map(r=>({...r}))})}
 // 2026-12-18: the part cap was 512 (app-only, not in firestore.rules) and a library of 472 photos hit it at 54MB of 64MB.
 // A photo costs ~240 bytes of manifest, so the 500KB manifest check is the real ceiling (~2000 photos); the message says which limit.
 const nParts=Object.keys(parts).length,mb=n=>(n/1048576).toFixed(1)+'MB';
 if(manifest.totalBytes>MAX_BYTES||nParts>MAX_PARTS)throw Error('무료 운영용 계정 저장 한도에 도달했습니다('+(manifest.totalBytes>MAX_BYTES?'용량 '+mb(manifest.totalBytes)+' / '+mb(MAX_BYTES):'조각 '+nParts+' / '+MAX_PARTS+'개')+'). 기존 자료를 유지하고 JSON 백업을 저장하세요.');
 return{manifest,parts}
}
export function refsOf(manifest){
 if(manifest?.schema!==2||!manifest.sections||!manifest.media||!Number.isSafeInteger(manifest.totalBytes)||manifest.totalBytes<0||manifest.totalBytes>MAX_BYTES)throw Error('저장 목록 형식 오류');
 const media=Object.values(manifest.media).flat(),big=new Set(media),refs=[...Object.values(manifest.sections).flat(),...media];const seen=new Set(); // a file's pieces may be 900KB whatever their key: a big save stages them under b_ keys (2026-12-19 '저장 목록 검증 실패' after a video upload)
 if(refs.length>MAX_PARTS)throw Error('저장 목록 한도 초과');
 for(const r of refs){if(!r||!/^([a-z]+|m_[a-f0-9]{64})_\d+$/.test(r.key)||! /^[a-f0-9]{64}$/.test(r.hash)||!Number.isInteger(r.size)||r.size<0||r.size>(big.has(r)?BIG_PART:PART_LIMIT)||seen.has(r.key))throw Error('저장 목록 검증 실패');seen.add(r.key)}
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
export function seedMedia(state,manifest){if(!state?.media||!manifest?.media)return 0;let n=0;for(const [k,refs] of Object.entries(manifest.media)){const v=state.media[k],m=mediaMemo.get(k);if(m&&m.data===v?.data)continue;if(v&&sameMedia(v,refs)){remember(k,v,refs);n++}}return n}
async function readPart(read,r){const d=await read(r.key);if(!d||typeof d.payload!=='string'||d.hash!==r.hash||bytes(d.payload)!==r.size||await hash(d.payload)!==r.hash)throw Error('SYNC_PART_MISSING_OR_CHANGED');return d.payload}
// one photo from its pieces (photos.mjs brings it when a card needs it), checked as decode does
export async function fetchMedia(k,refs,read){const v=JSON.parse((await Promise.all(refs.map(r=>readPart(read,r)))).join(''));if(typeof v?.data!=='string'||await hash(v.data)!==k)throw Error('이미지 해시 불일치');return v}
// lazy(k): this photo stays {cold:true} unless the device's copy of the library holds its data — the text comes first (2026-12-25)
export async function decode(manifest,read,{local=null,onProgress=null,lazy=null}={}){
 const refs=refsOf(manifest),data=new Map(),fromHere=new Map(),need=[],kept={},skip=new Set(),lm=local?.state?.media;
 if(lm)for(const [k,a] of Object.entries(manifest.media))if(/^[a-f0-9]{64}$/.test(k)&&lm[k]&&sameMedia(lm[k],a)){kept[k]=lm[k];remember(k,lm[k],a);for(const r of a)skip.add(r.key)}
 if(lazy)for(const [k,a] of Object.entries(manifest.media))if(!kept[k]&&/^[a-f0-9]{64}$/.test(k)&&lazy(k)){kept[k]={cold:true};for(const r of a)skip.add(r.key)}
 for(const r of refs){if(skip.has(r.key))continue;const l=local?.get(r.hash);if(l&&bytes(l.payload)===r.size){data.set(r.key,l.payload);fromHere.set(r.key,l.mediaKey)}else need.push(r)}
 let got=0;if(onProgress&&need.length)onProgress({done:0,total:need.length});
 for(let i=0;i<need.length;i+=96)await Promise.all(need.slice(i,i+96).map(async r=>{data.set(r.key,await readPart(read,r));if(onProgress)onProgress({done:++got,total:need.length})}));
 const parse=a=>{if(!Array.isArray(a)||!a.length)throw Error('누락된 데이터 구역');return JSON.parse(a.map(x=>data.get(x.key)).join(''))};
 const s={schema:2,media:{}};for(const k of sections)s[k]=parse(manifest.sections[k]);for(const [k,a] of Object.entries(manifest.media)){if(!/^[a-f0-9]{64}$/.test(k))throw Error('이미지 ID 오류');if(kept[k]){s.media[k]=kept[k];continue}s.media[k]=parse(a);if(!a.every(r=>fromHere.get(r.key)===k)&&await hash(s.media[k].data)!==k)throw Error('이미지 해시 불일치')}validate(s);return s
}
export function planWrites(previous,next){
 const old=new Map(previous?refsOf(previous).map(r=>[r.key,r]):[]),refs=refsOf(next.manifest),keys=new Set(refs.map(r=>r.key));
 const changed=refs.filter(r=>old.get(r.key)?.hash!==r.hash).map(r=>({key:r.key,...next.parts[r.key]})),removed=[...old.keys()].filter(k=>!keys.has(k));
 const writeBytes=changed.reduce((n,r)=>n+r.size+1024,0)+removed.length*1024+bytes(JSON.stringify(next.manifest))+2048;
 return{changed,removed,writeBytes,requiresStaging:changed.length+removed.length+1>MAX_WRITES||writeBytes>MAX_WRITE_BYTES}
}

/* Keep the v2 manifest wire format and reuse unchanged chunks, including staged keys. */
export function reuseRefs(previous,next){
 const manifest=structuredClone(next.manifest),parts={};
 const remap=(refs,prior)=>refs.map((r,i)=>{const p=prior?.[i],key=p?.hash===r.hash&&p.size===r.size?p.key:r.key;parts[key]=next.parts[r.key];return {...r,key}});
 for(const k of sections)manifest.sections[k]=remap(manifest.sections[k],previous?.sections?.[k]);
 for(const k of Object.keys(manifest.media))manifest.media[k]=remap(manifest.media[k],previous?.media?.[k]);
 refsOf(manifest);return{manifest,parts}
}
export function revisionPrefix(rev){if(!Number.isSafeInteger(rev)||rev<1)throw Error('저장 버전 오류');return String(rev).padStart(16,'0')}
export async function stageRefs(previous,next,revision){
 const manifest=structuredClone(next.manifest),parts={},old=new Map(previous?refsOf(previous).map(r=>[r.key,r]):[]);
 const remap=async refs=>Promise.all(refs.map(async r=>{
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
 const content=a=>a.map(r=>[r.hash,r.size]);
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
 for(let i=0;i<ids.length;i+=32){const part=ids.slice(i,i+32),got=await load(part.filter(k=>typeof media[k]?.data!=='string'),{keep:false});
  part.forEach((k,j)=>{const v=typeof media[k]?.data==='string'?media[k]:got.get(k);if(typeof v?.data!=='string')throw Error('사진을 받지 못했어요.');out.push(piece(k,v,i+j))});onProgress?.({done:Math.min(ids.length,i+32),total:ids.length})}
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
