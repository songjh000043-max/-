// 사진을 나눠 쓰는 묶음을 넣는 화면 (2026-12-27): what is inside (decks, cards, photos, size) with a few covered photos to look at → 사진 저장 (취소할 수 있음)
// → a small card file that goes the way every card file goes. Nothing of a stopped or broken 묶음 stays: its photos are given back by the caller (added).
import {R2_URL} from './r2-config.mjs';
import * as M from './model.mjs';
import {MAX_BYTES} from './storage.mjs';
import {esc,cardPhoto,coversReady} from './library-ui.mjs';
import {readPack,bySource,storePhotos} from './pack.mjs';
const say=n=>Number(n).toLocaleString('ko-KR'),mb=n=>n<1048576?Math.max(1,Math.round(n/1024))+'KB':n<10485760?(n/1048576).toFixed(1)+'MB':say(Math.round(n/1048576))+'MB',TEXT=1.34; // a photo is kept as text, a third longer than its file
// up to n cards whose covers can be looked at: different photos, from the whole length of the file
function samples(pack,n=6){const seen=new Set(),all=[];pack.seen.forEach((c,i)=>{const m=M.photoMasks(c)[0],name=m&&pack.photoName(i,m.i||0);if(name&&!seen.has(name)){seen.add(name);all.push({card:c,at:m.i||0,name})}});return all.length<=n?all:Array.from({length:n},(_,k)=>all[Math.round(k*(all.length-1)/(n-1))])}
// into: 'deck' = the cards go into the deck being edited (no name, no split)
async function look(pack,o){const {ask,photos,known,into,switchRow}=o;
 const cards=pack.cards.length,fresh=into!=='deck'&&!pack.cards.some(c=>c?.id!=null&&known(String(c.id))),split=fresh?bySource(pack):null,groups=pack.groups.length>1?pack.groups.map(g=>({name:g.name||pack.title,n:g.cards.length})):null,name=pack.groups.length===1&&pack.groups[0].name||pack.title;
 const byUnit=split&&cards/split.length>=4,shown=samples(pack),warn=[];let room=null;try{room=await navigator.storage?.estimate?.()}catch{}const need=pack.size*TEXT,free=room?.quota?room.quota-room.usage:Infinity,cloud=photos.stored;
 if(need>free*.95)warn.push('이 기기의 빈 공간이 모자랄 수 있어요 (필요 '+mb(need)+' · 남은 공간 약 '+mb(Math.max(0,free))+').');
 if(!R2_URL&&cloud&&cloud+need>MAX_BYTES*.97)warn.push('클라우드 저장 한도를 넘을 수 있어요 (지금 '+mb(cloud)+' + 이 묶음 약 '+mb(need)+' / '+mb(MAX_BYTES)+'). 넘으면 이 기기에만 저장돼요.');
 const list=g=>'<ul class="pack-decks">'+g.slice(0,300).map(x=>'<li><span>'+esc(x.name)+'</span><b>'+say(x.n??x.at.length)+'장</b></li>').join('')+'</ul>';
 const many=on=>on?split:groups,read=()=>({name:document.querySelector('#packName')?.value.trim()||'',split:document.querySelector('#packSplit')?.checked?split:null,lock:!!document.querySelector('#packLock')?.checked});
 return ask('묶음 가져오기','<div class="pack-look"><p class="pack-sum"><b>카드 '+say(cards)+'장 · 사진 '+say(pack.used.length)+'장</b><span class="muted"> · '+mb(pack.size)+'</span></p>'+warn.map(t=>'<p class="pack-warn">'+esc(t)+'</p>').join('')+
  (fresh?'<label class="pack-name"><span></span><input id="packName" type="text" maxlength="100" value="'+esc(name)+'"></label>':'')+
  (split?switchRow('출처별로 덱 나누기','source마다 덱 하나씩, '+say(split.length)+'개를 한 폴더에 넣어요','id="packSplit"',byUnit):'')+(fresh&&o.getLock?switchRow('잠금 덱으로 넣기','비밀번호로 암호화한 뒤에만 저장해요','id="packLock"',false):'')+'<div class="pack-list"></div>'+
  (shown.length?'<p class="share-section-label">가린 모습 확인 <small>칸이 글자를 벗어났으면 넣지 마세요 · 누르면 크게</small></p><div class="pack-shots">'+shown.map(()=>'<button type="button" class="pack-shot" aria-label="크게 보기"><img alt=""></button>').join('')+'</div>':'')+'</div>',
 {ok:'가져오기',readValues:read,onOpen(){const body=document.querySelector('.pack-look'),box=body.querySelector('.pack-list'),label=body.querySelector('.pack-name span'),sw=body.querySelector('#packSplit');
  const paint=()=>{const g=many(sw?.checked);if(label)label.textContent=g?'폴더 이름':'덱 이름';box.innerHTML=g?list(g):''};if(sw)sw.onchange=paint;paint();
  body.querySelectorAll('.pack-shot').forEach((b,k)=>{const x=shown[k];b.onclick=()=>b.classList.toggle('big');pack.data(x.name).then(async data=>{const st={media:{[x.name]:{data}}},c={...x.card,frontMedia:x.card.frontMedia.map(()=>x.name)};await coversReady(st,[c]);if(b.isConnected)b.firstChild.src=cardPhoto(st,c,x.at)}).catch(()=>b.remove())})}})
}
// → {files, added, photos} (every 묶음 is now an ordinary card file) or null: the user stopped
export async function unpackFiles(files,o){const out=[],added=[];let n=0,count=0;
 for(const file of files){let pack=null;if(/\.(zip|json|txt)$/i.test(file.name))try{pack=await readPack(file)}catch(e){e.message=file.name+': '+e.message;e.added=added;throw e}
  if(!pack){out.push(file);continue}n++;await o.closeDialog();const want=await look(pack,o);if(!want)return{added,stopped:true};
  const lock=want.lock?await o.getLock():o.lockOf?.()||null;if(want.lock&&!lock)return{added,stopped:true}; // into a locked deck: only the encrypted photos are ever stored
  let stop=false,done=false;const total=pack.used.length;
  const box=total?o.ask(lock?'사진 암호화 · 저장 중':'사진 저장 중','<div class="pack-run"><p class="pack-count">0 / '+say(total)+'장</p><div class="boot-bar"><i></i></div><div class="row end"><button type="button" class="pack-stop">취소</button></div></div>',{info:true,onOpen(){document.querySelector('.pack-stop').onclick=e=>{stop=true;e.target.disabled=true}}}).then(()=>{if(!done)stop=true}):null;
  let last=0;const r=await storePhotos(pack,lock?(k,v)=>o.putLocked(lock.kid,k,v.data):(k,v)=>o.photos.keep(k,v),{stopped:()=>stop,onProgress(a,b){const t=performance.now();if(a<b&&t-last<80)return;last=t;const p=document.querySelector('.pack-count');if(p){p.textContent=say(a)+' / '+say(b)+'장';p.nextElementSibling.firstChild.style.width=a/b*100+'%'}}});
  done=true;added.push(...r.added);await o.closeDialog();await box;
  if(r.err){const e=r.err?.name==='QuotaExceededError'?Error('이 기기에 빈 공간이 모자라 넣지 않았어요. 공간을 비운 뒤 다시 넣어 주세요.'):r.err;e.added=added;throw e}
  if(r.stopped||stop)return{added,stopped:true};count+=total;
  const cards=pack.keyed(r.keys),title=want.name||pack.groups.length===1&&pack.groups[0].name||pack.title;let at=0;
  const decks=want.split?want.split.map(g=>({name:g.name,cards:g.at.map(i=>cards[i])})):pack.groups.length>1?pack.groups.map(g=>({name:g.name||pack.title,cards:cards.slice(at,at+=g.cards.length)})):null;
  out.push(Object.assign(new File([JSON.stringify(decks?{decks}:{deck:title,cards})],pack.title.replace(/[\\/]/g,' ')+'.json',{type:'application/json'}),{deckName:title,...(want.lock&&{lock}),...(decks&&o.into!=='deck'&&want.name&&{folderName:want.name})}))}
 return{files:out,added,packs:n,photos:count}
}
