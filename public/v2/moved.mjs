// 이사 (2026-12-28 사용자 '꼼꼼히 완전 이전할 수 없나? 이전 주소 없애고'): the site lives at f-flash.web.app. The old address only sends people there — but never away from something
// that is on this device alone: a browser keeps what it stored per address, so at the new one it could not be found any more. What is still here goes to the server first (the app opens
// as ever, with a line that says so), and then it moves by itself. Loaded only at the old address, and at the new one for someone who was just sent (#moved=…).
import * as M from './model.mjs';
const NEW='https://f-flash.web.app/v2/',NAME='f-flash.web.app',ACC=/^v2:account:[^:]+$/;
const get=k=>{try{return localStorage.getItem(k)}catch{return null}};
// ways this device likes to have the screen; nothing about decks, accounts or studying
const TASTE=['dc2-theme-hint','dc-tour-done','dc2-shelf-height','dc2-shelf-ratio-v2','dc-side-fold','dc-side-hidden','dc-side-split','dc-type-answer','dc-labs-closed','dc-dock-hint','dc2-study-game-width','dc2-study-game-hidden','dc-game-pick','dc-game-mode','dc-boot-deck'];
const tx=(db,name,fn)=>new Promise((ok,no)=>{const t=db.transaction(name,'readonly'),r=fn(t.objectStore(name));r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);t.onabort=()=>no(t.error||Error('read'))});
// adventures older versions kept on the device (games/pokemon/engine/device_save.mjs moves them to the server when the game is opened). A browser that never had them is not given an empty store.
const games=()=>new Promise(ok=>{let r;try{r=indexedDB.open('dc-game-pokemon')}catch{return ok(false)}r.onupgradeneeded=()=>r.transaction.abort();r.onerror=e=>{e.preventDefault?.();ok(false)};r.onblocked=()=>ok(false);
 r.onsuccess=()=>{const db=r.result;if(!db.objectStoreNames.contains('saves')){db.close();return ok(false)}tx(db,'saves',s=>s.getAllKeys()).then(k=>ok(k.some(x=>!String(x).endsWith(':cloud'))),()=>ok(false)).finally(()=>db.close())}});
// points and timer seconds are written down beside the library and ride along with its next save
function beside(key,st){const p=JSON.parse(get('dc-points:'+key)||'null'),me=get('dc-device'),mine=st?.settings?.points;if(p&&((p.earned|0)>(mine?.earned?.[me]|0)||(p.spent|0)>(mine?.spent?.[me]|0)))return true;
 const t=JSON.parse(get('dc-timer2:'+key)||'null');if(!t)return false;const sec=d=>{let n=0;const go=o=>{for(const v of Object.values(o||{}))typeof v==='number'?n+=v:go(v)};go(d?.log?.d);return n},theirs=M.timerDoc(st?.settings?.timer),both=M.mergeTimer(theirs,t);
 return !!both&&(sec(both)>sec(theirs)||JSON.stringify([both.goal,both.order,both.until])!==JSON.stringify([theirs?.goal,theirs?.order,theirs?.until])&&!!(both.order[1].length||both.goal[0]||both.until))}
// → what is on this device and nowhere else: study (a library not sent), beside, drafts, guest (made without signing in), game
export async function onlyHere(db){const left=new Set(),keys=(await tx(db,'data',s=>s.getAllKeys())).map(String),val=k=>tx(db,'data',s=>s.get(k));
 for(const k of keys){
  if(ACC.test(k)){const r=await val(k);if(!r?.state)continue;if(r.dirty||r.pending)left.add('study');else try{if(beside(k,r.state))left.add('beside')}catch(e){console.warn('move',e);left.add('beside')}}
  else if(k.endsWith(':boot-pending')){if((await val(k))?.delta)left.add('study')}
  else if(k.endsWith(':drafts')){if((await val(k))?.length)left.add('drafts')}
  else if(k==='v2:guest'){const s=await val(k);if(s?.decks?.length||s?.cards?.length||s?.trash?.length)left.add('guest')}
 }
 if(keys.includes('state')&&!keys.includes('v2:guest'))left.add('guest'); // the first version's cards: opening the app takes them over (app.mjs)
 if(await games())left.add('game');return left}
const there=()=>fetch(NEW+'deployed.json?t='+Date.now(),{mode:'no-cors',cache:'no-store',signal:AbortSignal.timeout?.(5000)}).then(()=>true,()=>false);
function address(){const t={};for(const k of TASTE){const v=get(k);if(v!==null&&v.length<200)t[k]=v}return NEW+'#moved='+encodeURIComponent(JSON.stringify(t))}
const go=()=>location.replace(address());
const app=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
// → true: nothing is only here and the new address answers, so the app does not open. Anything unclear (offline, storage that cannot be read): the app opens as it always did.
export async function leave(db,main){
 if(!navigator.onLine)return false;let left;const [ok]=await Promise.all([there(),onlyHere(db).then(x=>{left=x},e=>console.warn('move',e))]);if(!ok||!left||left.size)return false;
 const home=app();main.removeAttribute('aria-busy');main.inert=false;
 main.innerHTML='<section class="boot-state move-page" role="status"><h2>Flash 주소가 바뀌었어요</h2><p class="muted">덱과 학습 기록은 계정에 그대로 있어요.<br>같은 구글 계정으로 로그인하면 이어져요.</p><a class="boot-retry move-go" href="'+address().replace(/"/g,'&quot;')+'">새 주소로 가기</a><b class="move-name">'+NAME+'</b>'+(home?'<p class="muted">새 주소를 홈 화면에 다시 추가한 뒤,<br>지금 쓰는 아이콘은 지워도 돼요.</p>':'')+'</section>';
 if(!home)setTimeout(go,1500);return true}
const SAY={study:'학습 기록',beside:'포인트·타이머 기록',drafts:'저장하지 않은 카드 초안',guest:'로그인 없이 만든 덱',game:'게임 저장'};
function how(left,signed){if(!navigator.onLine)return '인터넷에 연결되면 서버에 올리고 옮길게요.';
 if(!signed)return left.has('guest')&&left.size===1?'로그인하지 않은 덱은 설정에서 백업을 내보낸 뒤, 새 주소에서 가져와 주세요.':'로그인하면 서버에 올리고 옮길게요.';
 if(left.has('study')||left.has('beside'))return '서버에 올리는 중이에요. 다 되면 옮길게요.';
 if(left.has('drafts'))return '초안을 저장하거나 지우면 옮길게요.';if(left.has('game'))return '게임을 한 번 열면 서버로 올라가요.';return '설정에서 백업을 내보낸 뒤, 새 주소에서 가져와 주세요.'}
// The app is open at the old address because something is only here: one line above it, looked at again whenever the library has been sent.
export function stay(ctx,{db,nudge}){let bar=null,busy=false,tried=0,seen=0,rest=0,last=0,touched=performance.now();for(const e of ['pointerdown','keydown'])addEventListener(e,()=>{touched=performance.now()},{capture:true,passive:true});
 const paint=(title,text,label)=>{if(!bar){bar=document.createElement('div');bar.id='moveBar';bar.setAttribute('role','status');bar.innerHTML='<p><b></b><span></span></p><button type="button"></button>';document.querySelector('header').after(bar);bar.querySelector('button').onclick=press}
  const put=(s,t)=>{const e=bar.querySelector(s);if(e.textContent!==t)e.textContent=t};put('b',title);put('span',text);put('button',label)};
 async function press(){const left=await onlyHere(db()).catch(()=>new Set(['study']));if(left.size&&!await ctx.confirm('아직 이 기기에만 있어요',[...left].map(k=>SAY[k]).join(', ')+'은(는) 새 주소에서 보이지 않아요. 지워지지는 않고, 이 주소로 다시 오면 있어요.','그래도 가기'))return;go()}
 const look=async()=>{if(bar)bar.hidden=ctx.route==='study'||!!ctx.work; /* never beside a card or a deck being written */if(busy||document.hidden||!ctx.ready||ctx.locked||ctx.sandbox)return;const signed=!!ctx.sync,sent=/^저장 완료|합쳐 저장 완료$/.test(document.querySelector('#syncStatus')?.textContent||'');
  const now=performance.now();if(bar&&signed&&!sent||now-last<(bar?2000:0)||now<rest)return;busy=true;last=now;
  try{const left=await onlyHere(db());if(left.size){if(++seen<8&&!bar)return; /* a library just opened is tidied and sent within some seconds: nothing to tell */paint('Flash가 '+NAME+'으로 옮겼어요',how(left,signed),'새 주소로');if(signed&&sent&&left.has('beside')&&tried++<3)nudge();return}
   if(!await there()){bar?.remove();bar=null;rest=performance.now()+30000;return}if(ctx.route==='home'&&!ctx.work&&!document.querySelector('dialog[open]')&&performance.now()-touched>2500)return go();
   paint('기록을 다 올렸어요','이제 새 주소에서 이어서 하면 돼요.','새 주소로')}catch(e){console.warn('move',e)}finally{busy=false}};
 setInterval(look,1000)}
// At the new address, sent from the old one: the screen as it was there, where nothing has been chosen here yet. The note leaves the address at once.
export function arrive(){let t=null;try{t=JSON.parse(decodeURIComponent(location.hash.slice(7)))}catch{}history.replaceState(history.state,'',location.pathname+location.search);
 if(t&&typeof t==='object')for(const k of TASTE)if(typeof t[k]==='string'&&t[k].length<200&&get(k)===null)try{localStorage.setItem(k,t[k])}catch{}}
