// 공유 드라이브에 올리는 동안 보이는 창 (2026-12-28 사용자 '이게 뭐 올라가고 있는지 아닌지 알 수도 없네'): what is going on, how much of it is done, and whether it is still moving.
// It lies over the page without blocking it, stays until everything is up, and tells a failure until it is closed. One at a time: a later run takes the card over.
const mb=n=>(n/1048576).toFixed(n<10485760?1:0)+'MB';
let card=null,now=null,hideT=0;
const leave=e=>{e.preventDefault();e.returnValue=''}; // closing the page in the middle asks first
const q=s=>card?.querySelector(s);
function make(){if(card?.isConnected)return;card=document.createElement('section');card.id='uploadCard';card.setAttribute('role','status');card.innerHTML='<div class="up-head"><b></b><span class="up-pct" aria-hidden="true"></span></div><div class="boot-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div><p class="up-step"></p><button type="button" class="up-close" hidden>닫기</button>';q('.up-close').onclick=()=>shut();document.body.append(card)}
function shut(){clearTimeout(hideT);card?.remove();card=null;now=null;removeEventListener('beforeunload',leave)}
export const uploading=()=>!!now;
// → {at(percent 0–100, text), sent(done, total bytes, {photos}), end(), fail(text)}; percent never goes back
export function uploadCard(title){clearTimeout(hideT);make();const me=now={};let pct=0;card.className='';q('.up-close').hidden=true;q('b').textContent=title;addEventListener('beforeunload',leave);const mine=()=>now===me&&card;
 const at=(p,text)=>{if(!mine())return;pct=Math.max(pct,Math.min(100,p));q('i').style.width=pct+'%';q('.boot-bar').setAttribute('aria-valuenow',Math.round(pct));q('.up-pct').textContent=Math.round(pct)+'%';if(text)q('.up-step').textContent=navigator.onLine===false?'인터넷이 끊겼어요. 다시 이어지면 계속 올려요.':text};q('i').style.width='0';at(1,'준비하는 중');
 return{at,sent:(done,total)=>at(15+80*(total?done/total:1),mb(done)+' / '+mb(total)+' 올림'),
  end(){if(!mine())return;at(100,'다 올렸어요');card.classList.add('is-done');removeEventListener('beforeunload',leave);now=null;hideT=setTimeout(shut,1200)},
  fail(text){if(!mine())return;card.classList.add('is-failed');q('b').textContent=title.replace(/는 중$/,'지 못했어요');q('.up-pct').textContent='';q('.up-step').textContent=text;q('.up-close').hidden=false;now=null;removeEventListener('beforeunload',leave)}}}
