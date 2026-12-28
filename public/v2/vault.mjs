// 잠금 덱 (2026-12-27 사용자 '특정 원하는 덱만 남들이 닿을 수 없는 곳에'): the cards and photos of a locked deck are encrypted on this device with the user's password.
// What is stored and sent (this device's library, the server, the backup file) holds only the encrypted text; without the password nobody reads it, Google included.
//
// Two forms of the same library:
//  · sealed — what is stored: a card of a locked deck keeps only what sorts it (VISIBLE) + enc (everything else, encrypted) + originalMedia (its encrypted photos' keys,
//    so that whatever counts a card's photos keeps them). Nothing else in the format is new: an older app keeps such cards as they are.
//  · open — what the app works with (ctx.state): the same cards readable. Without the key they stand there as '잠긴 카드' (sealed:true).
// app.mjs gives the account module, the device's store and the backup only the sealed form (raw / seal); open() is applied to whatever becomes ctx.state.
//
// deck.lock = {v,kid,salt,iter,iv,key}: a random master key wrapped with the password (PBKDF2). It travels inside the deck, so a deck never loses its lock.
// Encryption is AES-GCM with an IV made from the text itself (HMAC), so the same card always gives the same text and an unchanged card is never uploaded again.
import {hash,cardRefs} from './model.mjs';
const VISIBLE=new Set(['id','deckId','type','star','createdAt','updatedAt','sourceId','linkedRoot','origin','enc']),MEDIA=['frontMedia','backMedia','originalMedia'],SHOWN='잠긴 카드',PRE='data:application/x-dc-locked;base64,',ITER=600000;
export const LOCKED='잠긴 덱이에요. 잠금을 먼저 열어 주세요.';
const arr=x=>Array.isArray(x)?x:[],enc8=new TextEncoder(),dec8=new TextDecoder(),link=r=>/^https?:\/\//i.test(r),hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join(''),unhex=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
const b64=b=>{if(b.toBase64)return b.toBase64();let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));return btoa(s)};
const unb64=s=>{if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s);const t=atob(s),b=new Uint8Array(t.length);for(let i=0;i<t.length;i++)b[i]=t.charCodeAt(i);return b};
export const isSealedData=d=>typeof d==='string'&&d.startsWith(PRE);
const breathe=()=>new Promise(r=>setTimeout(r,0));
export const lockedDeck=d=>!!d?.lock;

export function makeVault(){
 let disk=null,photos=null;
 const keys=new Map(), /* kid → {enc,mac}: the decks open on this device */ plain=new Map(), /* enc → {json,content}: cards already decrypted */ sealedRefs=new Map(), /* an encrypted photo's key → kid */ twin=new Map(), /* kid|key of a photo → the key of its encrypted copy */ alias=new Map(),ownOf=new Map(), /* a photo's own hash → its encrypted copy's key, and back */ rawOf=new WeakMap(); /* open library → the sealed one */
 const subtle=()=>{if(!globalThis.crypto?.subtle)throw Error('이 브라우저에서는 잠금 덱을 쓸 수 없어요.');return crypto.subtle};
 // ── keys
 async function wrapKey(password,salt,iter,use){const base=await subtle().importKey('raw',enc8.encode(password.normalize('NFC')),'PBKDF2',false,['deriveKey']);return subtle().deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:iter},base,{name:'AES-GCM',length:256},false,use)}
 async function openMaster(kid,master){const base=await subtle().importKey('raw',master,'HKDF',false,['deriveKey']),of=(info,alg,use)=>subtle().deriveKey({name:'HKDF',hash:'SHA-256',salt:unhex(kid),info:enc8.encode(info)},base,alg,false,use);
  keys.set(kid,{enc:await of('dc-enc',{name:'AES-GCM',length:256},['encrypt','decrypt']),mac:await of('dc-iv',{name:'HMAC',hash:'SHA-256',length:256},['sign'])})}
 const remember=()=>disk?.put(Object.fromEntries(keys));
 async function wrap(kid,master,password){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),k=await wrapKey(password,salt,ITER,['encrypt']);return{v:1,kid,salt:hex(salt),iter:ITER,iv:hex(iv),key:hex(new Uint8Array(await subtle().encrypt({name:'AES-GCM',iv},k,master)))}}
 async function unwrap(lock,password){try{const k=await wrapKey(password,unhex(lock.salt),Math.min(Number(lock.iter)||ITER,5e6),['decrypt']);return new Uint8Array(await subtle().decrypt({name:'AES-GCM',iv:unhex(lock.iv)},k,unhex(lock.key)))}catch(e){if(e?.name==='OperationError')return null;throw e}}
 // every lock of a library once (decks in the 휴지통 too)
 function locks(s){const out=new Map();for(const d of [...arr(s?.decks),...arr(s?.trash).flatMap(e=>arr(e?.decks).map(r=>r?.item))])if(d?.lock?.kid)out.set(JSON.stringify(d.lock),d.lock);return[...out.values()]}
 async function create(password){const kid=hex(crypto.getRandomValues(new Uint8Array(8))),master=crypto.getRandomValues(new Uint8Array(32)),lock=await wrap(kid,master,password);await openMaster(kid,master);await remember();return lock}
 // → how many locks this password opens (0: it is wrong)
 async function unlock(s,password){let n=0;for(const l of locks(s)){const m=await unwrap(l,password);if(m){n++;await openMaster(l.kid,m)}}if(n)await remember();return n}
 // the same master key under another password → Map(kid → new lock); null: the old password is wrong
 async function rekey(s,before,after){const out=new Map();for(const l of locks(s)){if(out.has(l.kid))continue;const m=await unwrap(l,before);if(m)out.set(l.kid,await wrap(l.kid,m,after))}return out.size?out:null}
 async function attach({disk:d,photos:p}){disk=d;photos=p;try{for(const [kid,k] of Object.entries(await d.get()||{}))if(k?.enc&&k?.mac)keys.set(kid,k)}catch(e){console.warn('vault keys',e)}}
 async function forget(){keys.clear();plain.clear();written.clear();await disk?.put(null)}
 // ── bytes
 async function encrypt(kid,bytes){const k=keys.get(kid);if(!k)throw Error(LOCKED);const iv=new Uint8Array(await subtle().sign('HMAC',k.mac,bytes)).slice(0,12),ct=new Uint8Array(await subtle().encrypt({name:'AES-GCM',iv},k.enc,bytes)),out=new Uint8Array(12+ct.length);out.set(iv);out.set(ct,12);return out}
 async function decrypt(kid,b){const k=keys.get(kid);if(!k)throw Error(LOCKED);return new Uint8Array(await subtle().decrypt({name:'AES-GCM',iv:b.subarray(0,12)},k.enc,b.subarray(12)))}
 // ── photos: the data of an encrypted photo is itself a data: text (kid 8 bytes + iv + ciphertext), kept and sent like any other photo
 const kidOf=data=>hex(unb64(data.slice(PRE.length,PRE.length+16)).subarray(0,8));
 async function sealData(kid,data){const m=/^data:([^;,]{1,200});base64,/.exec(data),mime=enc8.encode(m?m[1]:''),body=m?unb64(data.slice(m[0].length)):enc8.encode(data),b=new Uint8Array(1+mime.length+body.length);b[0]=mime.length;b.set(mime,1);b.set(body,1+mime.length);const x=await encrypt(kid,b),out=new Uint8Array(8+x.length);out.set(unhex(kid));out.set(x,8);return PRE+b64(out)}
 async function openData(data){if(!isSealedData(data))return data;const all=unb64(data.slice(PRE.length)),b=await decrypt(hex(all.subarray(0,8)),all.subarray(8)),n=b[0],body=b.subarray(1+n);return n?'data:'+dec8.decode(b.subarray(1,1+n))+';base64,'+b64(body):dec8.decode(body)}
 const rawData=async(media,ref)=>{const d=media?.[ref]?.data;if(typeof d==='string')return d;const v=(await photos.load([ref],{keep:false})).get(ref);return v.data};
 const mark=(ref,kid,own)=>{sealedRefs.set(ref,kid);if(own){alias.set(own,ref);ownOf.set(ref,own)}};
 // one job per photo, however many cards use it; a copy that has left this device since is made again
 async function once(id,make){const was=twin.get(id);if(was){const k=await was.catch(()=>null);if(k&&photos.onDisk.has(k))return k}const p=make();twin.set(id,p);try{return await p}catch(e){twin.delete(id);throw e}}
 const sealPhoto=(kid,ref,media)=>once(kid+'|'+ref,async()=>{let d=await rawData(media,ref);if(isSealedData(d)){if(kidOf(d)===kid){const h=await hash(d);if(h===ref){mark(ref,kid);return ref}await photos.keep(h,{data:d});mark(h,kid,ref);return h /* its encrypted copy, left under the readable name (keepLink) */}d=await openData(d)}
  const data=await sealData(kid,d),k=await hash(data);await photos.keep(k,{data});mark(k,kid,await hash(d));return k});
 // A photo that waits on this device alone (over a limit of the photo store, S-032): another device may still change the card it was in before, and then this name is asked for again. The
 // encrypted copy takes its place under the readable name; an encrypted one stays as it is. → false: nothing to keep, it may go
 async function keepLink(ref){const v=(await photos.load([ref],{keep:false}).catch(()=>null))?.get(ref);if(!v)return false;if(isSealedData(v.data))return true;const to=alias.get(ref),w=to&&(await photos.load([to],{keep:false}).catch(()=>null))?.get(to);if(!w||!isSealedData(w.data))return false;await photos.drop([ref]);await photos.keep(ref,{data:w.data});return true}
 // a photo that is on no device but another one, for now: the words are encrypted all the same, and the device that has it puts it right (loose)
 const lacking=new Set(),nowhere=e=>!e?.code&&/PHOTO_UNKNOWN|MISSING/.test(e?.cause?.message||''),healed=c=>lacking.size&&c?.enc&&cardRefs(c).some(r=>lacking.has(r)&&photos.onDisk.has(r));
 const openPhoto=(ref,media)=>once('open|'+ref,async()=>{const d=await rawData(media,ref);if(!isSealedData(d))return ref;const data=await openData(d),k=await hash(data);await photos.keep(k,{data});return k});
 // a photo of a 묶음 on its way into a locked deck: only its encrypted copy is ever stored → that copy's key
 async function putPhoto(kid,own,data){const sealed=await sealData(kid,data),k=await hash(sealed),fresh=await photos.keep(k,{data:sealed});mark(k,kid,own);twin.set(kid+'|'+own,Promise.resolve(k));return{key:k,fresh}}
 // before a deck is locked or opened for good: its photos, a few at a time, with a count to show. go(): false stops
 async function turnPhotos(s,refs,kid,{onProgress=null,go=()=>true}={}){const all=[...new Set(refs)].filter(r=>!link(r)&&(kid?sealedRefs.get(r)!==kid:sealedRefs.has(r)));let n=0;
  for(let i=0;i<all.length;i+=4){if(!go())return false;await Promise.all(all.slice(i,i+4).map(r=>kid?sealPhoto(kid,r,s.media):openPhoto(r,s.media)));onProgress?.({done:n=Math.min(all.length,i+4),total:all.length});await breathe()}return true}
 // ── cards
 const contentOf=c=>{const o={};for(const k of Object.keys(c).sort())if(!VISIBLE.has(k)&&k!=='front'&&c[k]!==undefined)o[k]=c[k];o.front=c.front??'';return o}; // front is always there: a card without it is a sealed one
 const outer=c=>{const o={};for(const k of Object.keys(c))if(VISIBLE.has(k)&&c[k]!==undefined)o[k]=c[k];return o};
 const isRaw=c=>typeof c?.enc==='string'&&c.front===undefined,kidIn=e=>e.split('.')[1];
 async function openText(e){const [v,kid,body]=e.split('.');if(v!=='1')throw Error('새 버전에서 잠근 카드예요. 새로고침해 주세요.');const content=JSON.parse(dec8.decode(await decrypt(kid,unb64(body)))),own=content._own||{};delete content._own;for(const [h,ref] of Object.entries(own)){if(h===ref){lacking.add(h);sealedRefs.delete(h);continue}alias.set(h,ref);ownOf.set(ref,h)}plain.set(e,{json:JSON.stringify(content),content})}
 // a deck's 이어서 학습 place carries words of its cards: typed answers (시험 모드, ✎ 입력) and the choices as they were shown. In a locked deck these are kept as w, encrypted like a card
 const written=new Map(), /* kid|json → w, and w → {answer,blanks,choices} */ typed=x=>x&&typeof x==='object'&&!x.w&&(x.answer||arr(x.blanks).some(Boolean)||arr(x.choices).length)?JSON.stringify({answer:x.answer||'',blanks:arr(x.blanks),choices:arr(x.choices)}):'';
 const places=s=>{const ss=s?.settings?.sessions;if(!ss)return[];const kid=new Map(arr(s.decks).map(d=>[d.id,d.lock?.kid]));return Object.entries(ss).filter(([id,x])=>x&&(kid.get(id)||x.w||Object.values(x.attempts||{}).some(a=>a?.w))).map(([id,x])=>[id,x,kid.get(id)])};
 const parts=x=>[x,...Object.values(x.attempts||{})];
 const mapPlace=(x,f)=>{const o=f(x);return x.attempts?{...o,attempts:Object.fromEntries(Object.entries(x.attempts).map(([k,a])=>[k,a&&typeof a==='object'?f(a):a]))}:o};
 const withPlaces=(s,f)=>{const list=places(s);if(!list.length)return s;const sessions={...s.settings.sessions};for(const [id,x,kid] of list)sessions[id]=f(x,kid);return{...s,settings:{...s.settings,sessions}}};
 const hidePlace=(x,kid)=>mapPlace(x,a=>{const j=kid?typed(a):'';if(!j)return a;const w=written.get(kid+'|'+j);if(!w){if(keys.has(kid))throw Error('잠금 덱에 쓴 답을 아직 암호화하지 않았어요.');return a}return{...a,answer:'',blanks:[],choices:[],w}});
 const showPlace=x=>mapPlace(x,a=>{const t=a.w&&written.get(a.w);if(!t)return a;const {w,...o}=a;return{...o,...structuredClone(t)}});
 async function sealPlaces(s){for(const [,x,kid] of places(s))if(kid&&keys.has(kid))for(const a of parts(x)){const j=typed(a);if(j&&!written.has(kid+'|'+j)){const w='1.'+kid+'.'+b64(await encrypt(kid,enc8.encode(j)));written.set(kid+'|'+j,w);written.set(w,JSON.parse(j))}}return withPlaces(s,hidePlace)}
 const wordsWaiting=s=>places(s).flatMap(([,x])=>parts(x)).map(a=>a?.w).filter(w=>w&&!written.has(w)&&keys.has(kidIn(w)));
 async function openWords(w){const [,kid,body]=w.split('.'),j=dec8.decode(await decrypt(kid,unb64(body)));written.set(w,JSON.parse(j));written.set(kid+'|'+j,w)}
 // sealed cards not decrypted yet, whose key is here
 const waiting=s=>{const out=[],see=c=>{if((isRaw(c)||c?.sealed)&&!plain.has(c.enc)&&keys.has(kidIn(c.enc)))out.push(c.enc)};for(const c of arr(s?.cards))see(c);for(const e of arr(s?.trash))for(const r of arr(e?.cards))see(r?.item);return out};
 async function prepare(s,{first=null}={}){await Promise.all([...new Set(wordsWaiting(s))].map(w=>openWords(w).catch(x=>console.warn('sealed answer',x?.name))));const all=[...new Set(waiting(s))];if(!all.length)return 0;if(first){const a=new Set(arr(s.cards).filter(c=>first.has(c.deckId)).map(c=>c.enc));all.sort((x,y)=>a.has(y)-a.has(x))}
  let bad=0;for(let i=0;i<all.length;i+=250){await Promise.all(all.slice(i,i+250).map(e=>openText(e).catch(x=>{bad++;console.warn('sealed card',x?.message||x?.name)})));if(i+250<all.length)await breathe()}return all.length-bad}
 const openCard=c=>{if(!isRaw(c))return c;for(const r of cardRefs(c))if(!link(r)&&!lacking.has(r))sealedRefs.set(r,kidIn(c.enc));const p=plain.get(c.enc);return p?{...outer(c),...p.content}:{...c,type:'basic',lockedType:c.type,sealed:true,front:SHOWN,back:''}};
 const each=(s,f)=>({...s,cards:s.cards.map(f),trash:arr(s.trash).map(e=>arr(e?.cards).some(r=>r?.item)?{...e,cards:e.cards.map(r=>r?.item?{...r,item:f(r.item)}:r)}:e)});
 const cardsOf=s=>[...arr(s?.cards),...arr(s?.trash).flatMap(e=>arr(e?.cards).map(r=>r?.item).filter(Boolean))];
 const any=s=>arr(s?.decks).some(lockedDeck)||cardsOf(s).some(c=>c.enc)||arr(s?.trash).some(e=>arr(e?.decks).some(r=>lockedDeck(r?.item)));
 // sealed → open (what is open already stays as it is; a library without locked decks is returned itself)
 function open(s){if(!s||!Array.isArray(s.cards))return s;const cards=cardsOf(s).some(isRaw);if(!cards&&!places(s).some(([,x])=>parts(x).some(a=>a?.w&&written.has(a.w))))return s;const o=withPlaces(cards?each(s,openCard):s,showPlace);rawOf.set(o,s);rawOf.set(s,s);return o}
 // open → sealed at once, for a library whose locked cards were not changed since they were opened
 function closed(c){if(c.sealed){if(c.front!==SHOWN)throw Error(LOCKED);const {sealed,lockedType,front,back,...o}=c;return{...o,type:lockedType}}
  if(!c.enc||isRaw(c))return c;const p=plain.get(c.enc);if(!p||JSON.stringify(contentOf(c))!==p.json)return null;return{...outer(c),originalMedia:[...new Set(cardRefs(c).filter(r=>!link(r)))]}}
 function raw(s){if(!s||!Array.isArray(s.cards))return s;const known=rawOf.get(s);if(known)return known;if(!any(s))return s;const o=each(withPlaces(s,hidePlace),c=>{const x=closed(c);if(!x)throw Error('잠금 덱의 바뀐 카드를 아직 암호화하지 않았어요.');return x});rawOf.set(s,o);rawOf.set(o,o);return o}
 const eq=(a,b)=>{if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;if(Array.isArray(a)){if(!Array.isArray(b)||a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(!eq(a[i],b[i]))return false;return true}const x=Object.keys(a);if(Array.isArray(b)||x.length!==Object.keys(b).length)return false;for(const k of x)if(!eq(a[k],b[k]))return false;return true};
 // the same words as before: compared field by field, without writing 15,000 cards out as text at every save
 const sameWords=(a,b)=>{for(const k in a)if(!VISIBLE.has(k)&&!eq(a[k],b[k]))return false;for(const k in b)if(!VISIBLE.has(k)&&!(k in a)&&b[k]!==undefined)return false;return true};
 const swap=(c,m)=>{for(const k of MEDIA)if(Array.isArray(c[k]))c[k]=c[k].map(r=>m.get(r)||r);if(Array.isArray(c.optionMedia))c.optionMedia=c.optionMedia.map(l=>Array.isArray(l)?l.map(r=>m.get(r)||r):l);return c};
 // open → {raw, open, gone}: every changed card of a locked deck encrypted, every card that left one made readable again. s is a working copy (its media map may change).
 // before: the open library this copy was made from. gone: photos no card uses in that form any more.
 async function seal(s,before=null){
  const was=before&&rawOf.get(before);if(was&&s.cards===before.cards&&s.trash===before.trash){const r={...await sealPlaces(s),cards:was.cards,trash:was.trash};rawOf.set(s,r);rawOf.set(r,r);return{raw:r,open:s,gone:[]}}
  if(!any(s))return{raw:s,open:s,gone:[]};
  const live=new Map(s.decks.map(d=>[d.id,d.lock?.kid||''])),gone=new Set();let turned=false;for(const e of arr(s.trash))for(const r of arr(e?.decks))if(r?.item&&!live.has(r.item.id))live.set(r.item.id,r.item.lock?.kid||'');
  const old=new Map(),prior=new Map();if(was&&was!==before){const a=cardsOf(before),b=cardsOf(was);if(a.length===b.length)a.forEach((c,i)=>{if(c.enc&&!c.sealed&&!prior.has(c.id))prior.set(c.id,[c,b[i]])})}
  const one=async c=>{const kid=live.has(c.deckId)?live.get(c.deckId):c.enc?kidIn(c.enc):'';
   if(!c.enc&&!kid)return c;
   const heal=!c.sealed&&!isRaw(c)&&healed(c);if(!heal&&kid&&c.enc&&!c.sealed&&!isRaw(c)&&kidIn(c.enc)===kid){const p=prior.get(c.id);if(p&&p[0].enc===c.enc&&sameWords(p[0],c))return{...outer(c),originalMedia:p[1].originalMedia}}
   if(!heal&&kid&&c.enc&&kidIn(c.enc)===kid){const x=closed(c);if(x)return x}
   if(c.sealed||isRaw(c)){if(kid&&c.enc&&kidIn(c.enc)===kid)return closed(c);const p=plain.get(c.enc);if(!p)throw Error(LOCKED);c={...outer(c),...p.content,...(c.lockedType&&{type:c.lockedType})}}
   if(kid&&!keys.has(kid)){if(!old.size&&before)for(const x of cardsOf(before))old.set(x.id,x);const b=old.get(c.id);if(b&&!b.enc&&JSON.stringify(contentOf(b))===JSON.stringify(contentOf(c)))return c;throw Error(LOCKED)} // left readable by an older copy joined in: sealed once the key is here
   turned=true;const m=new Map();for(const r of new Set(cardRefs(c)))if(!link(r)&&(kid?sealedRefs.get(r)!==kid:sealedRefs.has(r))){let k=r;try{k=kid?await sealPhoto(kid,r,s.media):await openPhoto(r,s.media);lacking.delete(r)}catch(e){if(!nowhere(e))throw e;if(kid)lacking.add(r)}if(k!==r){m.set(r,k);s.media[k]={cold:true};gone.add(r)}}
   if(!kid){const o=swap({...c},m);delete o.enc;return o}
   const content=swap(contentOf(c),m),json=JSON.stringify(content),refs=[...new Set(cardRefs(content).filter(r=>!link(r)))],own={};for(const k of refs)if(ownOf.has(k))own[ownOf.get(k)]=k;else if(lacking.has(k))own[k]=k;
   const e='1.'+kid+'.'+b64(await encrypt(kid,enc8.encode(JSON.stringify(Object.keys(own).length?{...content,_own:own}:content))));plain.set(e,{json,content});return{...outer(c),enc:e,originalMedia:refs}};
  const list=async a=>{const out=new Array(a.length);for(let i=0;i<a.length;i+=200)await Promise.all(a.slice(i,i+200).map(async(c,j)=>{out[i+j]=await one(c)}));return out};
  const cards=await list(s.cards),trash=[];for(const e of arr(s.trash)){const rows=arr(e?.cards),items=await list(rows.map(r=>r?.item).filter(Boolean));let k=0;trash.push(rows.length?{...e,cards:rows.map(r=>r?.item?{...r,item:items[k++]}:r)}:e)}
  const r={...await sealPlaces(s),cards,trash};
  if(gone.size){const used=new Set(cardsOf(r).flatMap(cardRefs));for(const k of [...gone])used.has(k)?gone.delete(k):delete r.media[k]}
  rawOf.set(r,r);if(!turned&&open(s)===s){rawOf.set(s,r);return{raw:r,open:s,gone:[]}}
  const o=open(r);return{raw:r,open:o,gone:[...gone]}}
 // cards standing in the wrong form (two devices changed the deck at once, vault keys came later): the next save puts them right
 function loose(s){const kid=new Map(arr(s?.decks).map(d=>[d.id,d.lock?.kid||'']));return arr(s?.cards).some(c=>{const k=kid.get(c.deckId);return k?!c.enc&&keys.has(k)||keys.has(k)&&healed(c):!!c.enc&&plain.has(c.enc)})}
 // cards that a change took out of a locked deck into an ordinary one (moved or copied): they would be stored readable
 function leaving(s,before){const kid=new Map(arr(s.decks).map(d=>[d.id,!!d.lock])),was=new Map(arr(before?.cards).map(c=>[c.id,c.deckId]));return arr(s.cards).filter(c=>c.enc&&kid.get(c.deckId)===false&&was.get(c.id)!==c.deckId)}
 // true: a deck is locked and this device has no key for it
 const shut=d=>!!d?.lock&&!keys.has(d.lock.kid),has=kid=>keys.has(kid);
 return{attach,putPhoto,keepLink,loose,leaving,create,unlock,rekey,forget,locks,prepare,waiting,open,raw,seal,turnPhotos,openData,shut,has,any,alias,remember,get size(){return keys.size},isOpen:d=>!!d?.lock&&keys.has(d.lock.kid),cached:c=>!!c?.enc&&plain.has(c.enc),
  // the last readable check before something leaves for the shared drive or the like
  holds:s=>any(s)}
}
export const vault=makeVault();
