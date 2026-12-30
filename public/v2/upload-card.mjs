// 공유 드라이브에 올리는 동안 보이는 창 (2026-12-28 사용자 '이게 뭐 올라가고 있는지 아닌지 알 수도 없네'): what is going on, how much of it is done, and whether it is still moving.
// It lies over the page without blocking it, stays until everything is up, and tells a failure until it is closed. One at a time: a later run takes the card over.
const mb=n=>(n/1048576).toFixed(n<10485760?1:0)+'MB';
// what the run is about: the last word, and what the bytes are (2026-12-30: taking a deck down used to end with '다 올렸어요')
const KINDS={up:['다 올렸어요','카드 내용 올리는 중','올려요'],down:['다 내렸어요','남은 목록 저장하는 중','내려요'],del:['다 삭제했어요','남은 목록 저장하는 중','삭제해요'],save:['다 저장했어요','카드 내용 저장하는 중','저장해요']};
// one line per deck (model.mjs sharedDiff): its name, and what of it
const count=n=>n.toLocaleString('ko-KR'),partOf=r=>r.folder?(r.is==='new'?'새 폴더':r.is==='gone'?'폴더':'폴더 정보 수정'):r.is!=='changed'?'카드 '+count(r.cards)+'장'+(r.photos?' · 사진 '+count(r.photos)+'장':''):[r.edit&&'카드 '+count(r.edit)+'장 수정',r.add&&'카드 '+count(r.add)+'장 추가',r.cut&&'카드 '+count(r.cut)+'장 삭제',r.photos&&'새 사진 '+count(r.photos)+'장'].filter(Boolean).join(' · ')||'덱 정보·순서 수정';
let card=null,now=null,hideT=0;
const leave=e=>{e.preventDefault();e.returnValue=''}; // closing the page in the middle asks first
const q=s=>card?.querySelector(s);
function make(){if(card?.isConnected)return;card=document.createElement('section');card.id='uploadCard';card.setAttribute('role','status');card.innerHTML='<div class="up-head"><b></b><span class="up-pct" aria-hidden="true"></span></div><div class="boot-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div><ul class="up-what" hidden></ul><p class="up-step"></p><button type="button" class="up-close" hidden>닫기</button>';q('.up-close').onclick=()=>shut();document.body.append(card)}
function shut(){clearTimeout(hideT);card?.remove();card=null;now=null;removeEventListener('beforeunload',leave)}
export const uploading=()=>!!now;
// kind: up | down | del | save → {what(rows), at(percent 0–100, text), photo(done, total, key), sent(done, total bytes), end(), fail(text)}; percent never goes back
export function uploadCard(title,kind='save'){const [over,bytes,verb]=KINDS[kind];let from=15,where=null,rows=[];clearTimeout(hideT);make();const me=now={};let pct=0;card.className='';q('.up-what').hidden=true;q('.up-what').replaceChildren();q('.up-close').hidden=true;q('b').textContent=title;addEventListener('beforeunload',leave);const mine=()=>now===me&&card;
 const at=(p,text)=>{if(!mine())return;pct=Math.max(pct,Math.min(100,p));q('i').style.width=pct+'%';q('.boot-bar').setAttribute('aria-valuenow',Math.round(pct));q('.up-pct').textContent=Math.round(pct)+'%';if(text)q('.up-step').textContent=navigator.onLine===false?'인터넷이 끊겼어요. 다시 이어지면 계속 '+verb+'.':text};q('i').style.width='0';at(1,'준비하는 중');
 return{at,what(list){if(!mine())return;rows=list;const ul=q('.up-what'),li=(name,text)=>{const e=document.createElement('li'),b=document.createElement('strong'),i=document.createElement('span');b.textContent=name;i.textContent=text;e.append(b,i);return e},show=list.slice(0,list.length>4?3:4);ul.replaceChildren(...show.map(r=>li(r.name||'이름 없음',partOf(r))),...(list.length>4?[li('외 '+count(list.length-3)+'개','')]:[]));ul.hidden=!list.length;if(!list.length)at(0,'바뀐 내용이 있는지 확인하는 중')},
  // most of the way is the photos, when there are any; the deck the photo belongs to is named when there are several
  photo(done,total,key){from=75;if(!where){where=new Map();for(const r of rows)for(const k of r.refs||[])if(!where.has(k))where.set(k,r.name)}const deck=rows.filter(r=>r.photos).length>1&&key&&where.get(key);at(5+70*done/(total||1),'사진 올리는 중 · '+count(done)+' / '+count(total)+'장'+(deck?' · ‘'+deck+'’':''))},
  sent:(done,total)=>at(from+(95-from)*(total?done/total:1),bytes+(total?' · '+mb(done)+' / '+mb(total):'')),
  end(){if(!mine())return;at(100,over);card.classList.add('is-done');removeEventListener('beforeunload',leave);now=null;hideT=setTimeout(shut,1200)},
  fail(text){if(!mine())return;card.classList.add('is-failed');q('b').textContent=title.replace(/는 중$/,'지 못했어요');q('.up-pct').textContent='';q('.up-step').textContent=text;q('.up-close').hidden=false;now=null;removeEventListener('beforeunload',leave)}}}
