// 사진을 나눠 쓰는 묶음 (2026-12-27): a ZIP with cards.json and media/…, or a JSON whose mediaLibrary holds the photos. Many cards name the same photo.
// The photos go to this device one after another (the whole ZIP is never in memory); what is left is a small card file in which each photo is its key,
// and that goes the way every card file goes (new decks, 수정본, the deck editor). No library for ZIP: the browser unpacks (DecompressionStream).
import * as M from './model.mjs';
export const ZIP_MAX=1024*1024*1024,FILE_MAX=30*1024*1024,TEXT_MAX=200*1024*1024;
const MIME={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',mp3:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',wav:'audio/wav',ogg:'audio/ogg',oga:'audio/ogg',opus:'audio/ogg',flac:'audio/flac',mp4:'video/mp4',m4v:'video/mp4',webm:'video/webm',mov:'video/quicktime'};
const u16=(b,o)=>b[o]|b[o+1]<<8,u32=(b,o)=>(b[o]|b[o+1]<<8|b[o+2]<<16|b[o+3]<<24)>>>0,arr=x=>Array.isArray(x)?x:[];
let table=null;export function crc32(b,c=0){table??=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^n>>>1:n>>>1;return n>>>0});c=~c;for(let i=0;i<b.length;i++)c=table[(c^b[i])&255]^c>>>8;return ~c>>>0}
const bytesOf=async b=>new Uint8Array(await b.arrayBuffer()),broken=()=>Error('ZIP 파일이 깨졌거나 끝까지 받아지지 않았어요. 다시 받아서 넣어 주세요.');
const unsafe=n=>/^[\\/]|^[a-z]:/i.test(n)||n.split(/[\\/]/).includes('..')||n.includes('\0');
export async function openZip(file){
 if(file.size>ZIP_MAX)throw Error('ZIP은 '+ZIP_MAX/1048576+'MB까지 넣을 수 있어요. 나눠서 넣어 주세요.');
 const tail=await bytesOf(file.slice(Math.max(0,file.size-65557)));let e=tail.length-22;while(e>=0&&u32(tail,e)!==0x06054b50)e--;if(e<0)throw broken();
 const count=u16(tail,e+10),size=u32(tail,e+12),at=u32(tail,e+16);if(count===0xffff||at===0xffffffff)throw Error('이 방식의 ZIP(ZIP64)은 읽을 수 없어요. 일반 ZIP으로 다시 압축해 주세요.');
 if(at+size>file.size)throw broken();const b=await bytesOf(file.slice(at,at+size)),files=new Map(),dec=new TextDecoder();
 for(let o=0,i=0;i<count;i++){if(o+46>b.length||u32(b,o)!==0x02014b50)throw broken();const n=u16(b,o+28),name=dec.decode(b.subarray(o+46,o+46+n)).normalize('NFC');
  if(unsafe(name))throw Error('ZIP 안에 쓸 수 없는 경로가 있어요: '+name.slice(0,60));
  if(u16(b,o+8)&1)throw Error('암호가 걸린 ZIP은 넣을 수 없어요.');
  if(!name.endsWith('/')&&!/(^|\/)(__MACOSX\/|\._|\.DS_Store$)/.test(name))files.set(name,{name,method:u16(b,o+10),crc:u32(b,o+16),packed:u32(b,o+20),size:u32(b,o+24),at:u32(b,o+42)});
  o+=46+n+u16(b,o+30)+u16(b,o+32)}
 async function read(f){const h=await bytesOf(file.slice(f.at,f.at+30));if(h.length<30||u32(h,0)!==0x04034b50)throw broken();const from=f.at+30+u16(h,26)+u16(h,28),raw=file.slice(from,from+f.packed);let out;
  if(f.method===0)out=await bytesOf(raw);
  else if(f.method===8){if(typeof DecompressionStream!=='function')throw Error('이 브라우저는 압축된 ZIP을 풀 수 없어요. 브라우저를 업데이트해 주세요.');
   const parts=[];let n=0;const r=raw.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();try{for(;;){const {done,value}=await r.read();if(done)break;n+=value.length;if(n>f.size){r.cancel().catch(()=>{});throw broken()}parts.push(value)}}catch{throw broken()}
   out=new Uint8Array(n);let p=0;for(const x of parts){out.set(x,p);p+=x.length}}
  else throw Error('ZIP의 압축 방식을 읽을 수 없어요: '+f.name.slice(0,60));
  if(out.length!==f.size||crc32(out)!==f.crc)throw broken();return out}
 return{files,read}
}
// what the bytes themselves say, whatever the file is called
function mimeOf(b,name=''){const is=(o,t)=>[...t].every((c,k)=>b[o+k]===c.charCodeAt(0));
 if(b[0]===0x89&&is(1,'PNG'))return MIME.png;if(b[0]===0xff&&b[1]===0xd8)return MIME.jpg;if(is(0,'GIF8'))return MIME.gif;if(is(0,'RIFF')&&is(8,'WEBP'))return MIME.webp;
 const m=MIME[(name.match(/\.([a-z0-9]+)$/i)?.[1]||'').toLowerCase()]||'';return m.startsWith('image/')?'':m}
const toBase64=b=>{if(b.toBase64)return b.toBase64();let s='';for(let i=0;i<b.length;i+=32766)s+=btoa(String.fromCharCode.apply(null,b.subarray(i,i+32766)));return s}; // 32766 = a multiple of 3: the pieces join without padding
export const dataOf=(b,mime)=>'data:'+mime+';base64,'+toBase64(b);
export function bytesFrom(data){const s=atob(data.slice(data.indexOf(',')+1)),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return b}
const SIDES=['frontMedia','backMedia','originalMedia'],refName=x=>typeof x==='string'?x:x&&typeof x==='object'&&!Array.isArray(x)&&![x.data,x.src,x.url].some(v=>typeof v==='string'&&v)?String(x.ref??x.id??x.name??''):'';
// every photo value of a card goes through f (same shape back)
function mapPhotos(c,f){if(!c||typeof c!=='object')return c;const o={...c},one=l=>Array.isArray(l)?l.map(f):l&&typeof l==='object'?f(l):typeof l==='string'?f(l):l;
 for(const k of SIDES)if(c[k]!=null)o[k]=Array.isArray(c[k])?c[k].map(f):[one(c[k])];if(Array.isArray(c.optionMedia))o.optionMedia=c.optionMedia.map(l=>l==null||l===''?l:one(l));return o}
export const isPackName=n=>/\.zip$/i.test(n);
// → null: an ordinary card file. title: the file's name without its ending.
export async function readPack(file){
 let obj=null,zip=null,base='';const title=String(file.deckName||file.name||'새 덱').replace(/\.(zip|json|txt)$/i,'').trim()||'새 덱',paths=new Map();
 if(isPackName(file.name)){zip=await openZip(file);const jsons=[...zip.files.keys()].filter(n=>/\.json$/i.test(n)).sort((a,b)=>a.split('/').length-b.split('/').length),main=jsons.find(n=>/(^|\/)cards\.json$/i.test(n))||(jsons.length===1?jsons[0]:null);
  if(!main)throw Error('ZIP 맨 위에 cards.json이 없어요.');const f=zip.files.get(main);if(f.size>TEXT_MAX)throw Error('cards.json이 너무 커요 (200MB까지).');base=main.slice(0,main.lastIndexOf('/')+1);
  try{obj=M.parseJSON(new TextDecoder().decode(await zip.read(f)).replace(/^\ufeff/,''))}catch(e){if(/ZIP/.test(e.message))throw e;throw Error('cards.json의 형식이 맞지 않아요: 쉼표, 따옴표, 괄호를 확인하세요.')}
  for(const n of zip.files.keys())if(n.startsWith(base))paths.set(n.slice(base.length),n)}
 else{const text=await M.readText(file);if(!text.includes('"mediaLibrary"'))return null;try{obj=M.parseJSON(M.stripCodeFence(text))}catch{return null}if(!obj?.mediaLibrary||typeof obj.mediaLibrary!=='object')return null}
 const named=!!(obj&&!Array.isArray(obj)&&(Array.isArray(obj.decks)||obj.deck)),groups=Array.isArray(obj)?[{name:'',cards:obj}]:Array.isArray(obj?.decks)?obj.decks.map(d=>({name:String(d?.name??d?.deck??'').trim(),cards:arr(d?.cards)})):[{name:String(obj?.deck||'').trim(),cards:arr(obj?.cards)}];
 const cards=groups.flatMap(g=>g.cards);if(!cards.length)throw Error('가져올 카드가 없어요.');
 const lib=obj.mediaLibrary&&typeof obj.mediaLibrary==='object'&&!Array.isArray(obj.mediaLibrary)?obj.mediaLibrary:{},from=new Map(),lost=[],titleOf=(c,i)=>(i+1)+'번 카드'+(String(c?.note||'').trim()?' ('+String(c.note).trim().slice(0,40)+')':'');
 // where each named photo is: inside the ZIP, or written in the file itself; an internet address stays an address
 const find=name=>{if(from.has(name))return from.get(name);let v=Object.hasOwn(lib,name)?lib[name]:zip&&paths.has(name.normalize('NFC'))?name:null,x=null;
  if(typeof v==='string'){if(/^data:/i.test(v))x={data:v,size:Math.floor(v.length*.75)};else if(/^https?:/i.test(v))x={link:v,size:0};else if(unsafe(v))throw Error('쓸 수 없는 사진 경로가 있어요: '+v.slice(0,60));else{const n=paths.get(v.normalize('NFC').replace(/^\.\//,''));if(n)x={file:zip.files.get(n),size:zip.files.get(n).size};else x={missing:v}}}
  if(x?.size>FILE_MAX)throw Error('사진 한 개는 30MB까지예요: '+name.slice(0,60));from.set(name,x);return x};
 const tiny='data:image/png;base64,AA==',dummy={};
 cards.forEach((c,i)=>mapPhotos(c,x=>{const n=refName(x);if(!n||typeof x==='string'&&/^(?:data:|https?:)/i.test(x))return x;const s=find(n);if(s?.missing!=null)lost.push(titleOf(c,i)+' — '+s.missing.slice(0,60));if(s)dummy[n]=s.link||tiny;return x}));
 if(lost.length)throw Error((zip?'ZIP에 없는 사진이 있어요: ':'사진 파일이 따로 있는 카드예요. ZIP을 통째로 넣어 주세요: ')+lost.slice(0,3).join(' · ')+(lost.length>3?' · 그 밖에 '+(lost.length-3)+'곳':''));
 const seen=M.parseImportJSON({mediaLibrary:dummy,cards}).cards; // the same reading as the real one, before anything is stored: a fault names its cards
 const used=[...from].filter(([,x])=>x&&!x.link);
 return{title,groups,named,cards,seen,used,zip,size:used.reduce((n,[,x])=>n+x.size,0),plain:cards.every(c=>c?.id==null||c.id===''),
  async data(name){const x=from.get(name);if(x.file){const b=await zip.read(x.file),m=mimeOf(b,x.file.name);if(!m)throw Error('읽을 수 없는 사진 형식이에요: '+x.file.name.slice(0,60));return dataOf(b,m)}
   if(!M.isDataMedia(x.data))throw Error('읽을 수 없는 사진이에요: '+name.slice(0,60));let b;try{b=bytesFrom(x.data)}catch{throw Error('읽을 수 없는 사진이에요: '+name.slice(0,60))}const m=mimeOf(b)||x.data.slice(5,x.data.indexOf(';')).toLowerCase();return dataOf(b,m)}, // written out anew: the same bytes give the same key, from a ZIP or from a JSON
  photoName(i,at){let l=cards[i]?.frontMedia??cards[i]?.image;l=Array.isArray(l)?l:[l];return refName(l[at])},
  // the cards with each photo's key in the photo's place
  keyed(keys,list=cards){return list.map(c=>{const o=mapPhotos(c,x=>{const n=refName(x),s=from.get(n);if(!n||!s)return x;const v=s.link||keys.get(n);return typeof x==='string'?s.link||{data:v}:{...x,data:v}});if(Array.isArray(o.originalMedia))o.originalMedia=o.originalMedia.map(x=>x?.data||x);return o})}}
}
// source (단원)별 덱: only for new cards that no deck was written for
export function bySource(pack){if(pack.named||!pack.plain)return null;const by=new Map();pack.cards.forEach((c,i)=>{const n=M.sourceText(c?.source).slice(0,100)||'기타';by.set(n,[...(by.get(n)||[]),i])});return by.size>1?[...by].map(([name,at])=>({name,at})):null}
// the photos onto this device. keep(key,{data}) → true when it was not here before. A stop or a fault: what this run added is given back (added).
export async function storePhotos(pack,keep,{lanes=4,onProgress=null,stopped=()=>false}={}){const keys=new Map(),added=[],names=pack.used.map(([n])=>n);let at=0,done=0,err=null;
 await Promise.all(Array.from({length:Math.min(lanes,names.length)},async()=>{while(at<names.length&&!err&&!stopped()){const n=names[at++];try{const data=await pack.data(n),own=await M.hash(data),put=await keep(own,{data}),k=put?.key||own;if(put?.key?put.fresh:put)added.push(k);M.packed.add(k);keys.set(n,k);onProgress?.(++done,names.length)}catch(e){err??=e}}}));
 return{keys,added,err,stopped:!err&&stopped()}
}
// cards.json + media/ as one ZIP, not squeezed again (photos already are). cards: exportCards of each deck with {data,masks} photos; names go in as they are.
export async function writePack(groups,load){const names=new Map(),list=[],EXT={'image/png':'png','image/jpeg':'jpg','image/gif':'gif','image/webp':'webp','audio/mpeg':'mp3','audio/mp4':'m4a','audio/x-m4a':'m4a','audio/aac':'aac','audio/wav':'wav','audio/x-wav':'wav','audio/ogg':'ogg','audio/flac':'flac','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'},enc=new TextEncoder();
 const name=k=>{if(!names.has(k))names.set(k,'p'+String(names.size+1).padStart(4,'0'));return names.get(k)};
 const decks=groups.map(g=>({name:g.name,cards:g.cards.map(c=>mapPhotos(c,x=>{const k=typeof x==='string'?x:x.data;if(M.isLink(k))return x;const{data,...rest}=typeof x==='string'?{}:x;return{ref:name(k),...rest}}))})),lib={},parts=[],dir=[];let at=0;
 const put=(path,b,blob)=>{const n=enc.encode(path),h=new Uint8Array(30+n.length),d=new Uint8Array(46+n.length),w=(a,o,v,k)=>{for(let i=0;i<k;i++)a[o+i]=v/2**(8*i)&255},c=crc32(b);
  w(h,0,0x04034b50,4);w(h,4,20,2);w(h,6,0x800,2);w(h,12,0x21,2);w(h,14,c,4);w(h,18,b.length,4);w(h,22,b.length,4);w(h,26,n.length,2);h.set(n,30);
  w(d,0,0x02014b50,4);w(d,4,20,2);w(d,6,20,2);w(d,8,0x800,2);w(d,14,0x21,2);w(d,16,c,4);w(d,20,b.length,4);w(d,24,b.length,4);w(d,28,n.length,2);w(d,42,at,4);d.set(n,46);parts.push(h,blob||new Blob([b]));dir.push(d);at+=h.length+b.length};
 const all=[...names];for(let i=0;i<all.length;i+=16){const part=all.slice(i,i+16),got=await load(part.map(([k])=>k));for(const[k,n]of part){const v=got.get(k)?.data;if(!v)throw Error('사진을 아직 받지 않았어요. 잠시 뒤 다시 해 주세요.');const m=v.slice(5,v.indexOf(';')).toLowerCase(),path='media/'+n+'.'+(EXT[m]||'bin');lib[n]=path;put(path,bytesFrom(v))}}
 const meta={format:'daily-cards-shared-media',version:1,exportedAt:new Date().toISOString(),mediaLibrary:lib};put('cards.json',enc.encode(JSON.stringify(decks.length===1?{...meta,deck:decks[0].name,cards:decks[0].cards}:{...meta,decks})));
 const start=at,size=dir.reduce((n,d)=>n+d.length,0),end=new Uint8Array(22),w=(o,v,k)=>{for(let i=0;i<k;i++)end[o+i]=v/2**(8*i)&255};if(dir.length>65000||start+size>4e9)throw Error('한 번에 내보내기에는 너무 커요. 덱을 나눠서 내보내 주세요.');
 w(0,0x06054b50,4);w(8,dir.length,2);w(10,dir.length,2);w(12,size,4);w(16,start,4);return new Blob([...parts,...dir,end],{type:'application/zip'})}
