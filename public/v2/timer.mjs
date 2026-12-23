// 타이머 (2026-12-23, 사용자 '학습하고 싶은 덱을 다 리스트에 올린 다음 각 리스트마다 몇 분씩 걸렸는지, 목표 시간을 설정하면 평균적으로 한 덱당 몇 분 정도 봐야 되는지').
// The list lives on this device only: localStorage 'dc-timer:<account key>' = {v:1,goal:<ms>,items:[{id:<deck id>,ms,done}]} — the library's own
// save format is untouched. Time goes up by itself while a card of a listed deck is on the study screen (a deck, a folder or a 즐겨찾기 run alike):
// a 1s heartbeat adds the real time since the last beat (at most BEAT_CAP, so a computer that slept adds nothing). It stops when the tab is hidden,
// the study screen is left, the run is finished, or nothing was pressed for IDLE_MS — the same 5 minutes after which the screen is allowed to go dark.
import * as M from './model.mjs';
import {esc,icon,ib,counts,openRun} from './library-ui.mjs';

export const IDLE_MS=300000,BEAT_CAP=1500,GOAL_MAX=24*3600000,ITEM_MAX=300;
let key='v2:guest',cache=null,dirty=0,savedAt=0,last=0,touched=0,beating=0,src=null,tNow=()=>performance.now();
const K=()=>'dc-timer:'+key,num=n=>Math.max(0,Math.round(Number(n)||0));
function clean(v){const out={v:1,goal:0,items:[]};if(!v||typeof v!=='object')return out;out.goal=Math.min(num(v.goal),GOAL_MAX);const seen=new Set();
 for(const x of Array.isArray(v.items)?v.items:[]){const id=x&&typeof x.id==='string'?x.id:'';if(!id||seen.has(id)||out.items.length>=ITEM_MAX)continue;seen.add(id);out.items.push({id,ms:num(x.ms),done:!!x.done})}
 return out}
function load(){if(cache)return cache;let v=null;try{v=JSON.parse(localStorage.getItem(K())||'null')}catch{}return cache=clean(v)}
function save(){try{localStorage.setItem(K(),JSON.stringify({...cache,items:cache.items.map(x=>({...x,ms:Math.round(x.ms)}))}))}catch{}}
export function setAccount(k){flush();k=k||'v2:guest';if(k===key)return;key=k;cache=null}

export const items=()=>load().items;
export const goal=()=>load().goal;
export const entry=id=>load().items.find(x=>x.id===id)||null;
export const has=id=>!!entry(id);
// alive: the decks that exist now — an entry whose deck is gone for good leaves the list when new ones are added
export function add(ids,alive=null){const w=load();let n=0;if(alive)w.items=w.items.filter(x=>alive.has(x.id));
 for(const id of ids){if(typeof id!=='string'||!id||w.items.some(x=>x.id===id)||w.items.length>=ITEM_MAX)continue;w.items.push({id,ms:0,done:false});n++}
 save();return n}
// → the way back (실행 취소): the same row, with its time, at the place it was
export function remove(id){const w=load(),i=w.items.findIndex(x=>x.id===id);if(i<0)return null;const [x]=w.items.splice(i,1);save();
 return()=>{const now=load();if(now.items.some(y=>y.id===x.id))return;now.items.splice(Math.min(i,now.items.length),0,x);save()}}
export function setGoal(v){const w=load(),g=Math.min(num(v),GOAL_MAX);if(w.goal===g)return false;w.goal=g;save();return true}
export function setDone(id,on){const x=entry(id);if(!x||x.done===!!on)return false;x.done=!!on;save();return true}
// 초기화: every time and ✓ back to nothing (the list and the goal stay) — or the list as well. → the way back.
export function reset(all=false){const w=load(),was=JSON.stringify(w);dirty=0;if(all)w.items=[];else for(const x of w.items){x.ms=0;x.done=false}save();
 return()=>{dirty=0;cache=clean(JSON.parse(was));save()}}

// 목표 시간 ÷ 덱 수 = 한 덱당 평균. What is left of the goal ÷ the decks not finished yet = the pace from here on.
export function plan(list,g=goal()){const n=list.length,spent=list.reduce((a,x)=>a+x.ms,0),fin=list.filter(x=>x.done),open=n-fin.length,left=g?g-spent:0;
 return{n,open,done:fin.length,doneMs:fin.reduce((a,x)=>a+x.ms,0),goal:g,spent,avg:g&&n?g/n:0,left,pace:g&&open&&left>0?left/open:0}}
// 18:20 · 1:02:05 (rows and the study screen)
export function clock(v){const s=Math.floor(num(v)/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60),p=n=>String(n).padStart(2,'0');return(h?h+':'+p(m):m)+':'+p(s%60)}
// 1시간 42분 · 25분 · 12분 30초 · 40초 (sentences). From an hour up the seconds are left out.
export function span(v){const s=Math.round(num(v)/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60),r=s%60;if(h)return h+'시간'+(m?' '+m+'분':'');if(m)return m+'분'+(r?' '+r+'초':'');return r+'초'}

// ── the clock ──
const hidden=()=>typeof document!=='undefined'&&document.hidden;
export const idle=()=>tNow()-touched>IDLE_MS;
export function flush(){if(!dirty||!cache)return;dirty=0;savedAt=tNow();save()}
// one beat: the time since the last one goes to the deck whose card is on screen (src), if that deck is on the list
export function beat(){const t=tNow(),dt=Math.min(Math.max(0,t-last),BEAT_CAP);last=t;const id=src?.()||null,x=id?entry(id):null,on=!!x&&!idle()&&!hidden();
 if(on){x.ms+=dt;dirty=1;if(t-savedAt>5000)flush()}else if(dirty)flush();
 paintTag(on);return on?x:null}
export function touch(){touched=tNow()}
// current(): the id of the deck being studied right now, or null. test: {now} replaces the clock.
export function startClock(current,{now=null}={}){src=current;if(now)tNow=now;last=touched=tNow();if(beating||now||typeof setInterval!=='function'||typeof addEventListener!=='function')return;
 beating=setInterval(beat,1000);for(const t of ['pointerdown','keydown','wheel'])addEventListener(t,touch,{capture:true,passive:true});
 addEventListener('pagehide',flush);document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else last=tNow()});
 addEventListener('storage',e=>{if(e.key===K()&&!dirty)cache=null})} // another tab changed the list

// ── study screen ──
const deckOfCard=(ctx,s)=>ctx.state.cards.find(c=>c.id===s?.ids?.[s.i])?.deckId||null;
// The deck whose time runs now: the card on the study screen belongs to it. Nothing while the run is finished, in the tutorial's practice library, or off the study screen.
export function studying(ctx){const s=ctx.session;if(ctx.route!=='study'||!s||s.complete||ctx.sandbox)return null;return s.deckId||deckOfCard(ctx,s)}
const tagText=(x,avg)=>'<b>'+clock(x.ms)+'</b>'+(avg?'<small> / '+clock(avg)+'</small>':'');
// Beside the deck name while a listed deck is studied: its time so far / 한 덱당 평균. Pressing it opens the 타이머 page (the card only waits).
export function timerTag(ctx,s=ctx.session){if(!s||s.complete||ctx.sandbox)return '';const id=s.deckId||deckOfCard(ctx,s),x=id?entry(id):null;if(!x)return '';const p=plan(live(ctx));
 return '<button type="button" class="study-timer'+(p.avg&&x.ms>p.avg?' over':'')+'" data-action="timer-open" data-timer-id="'+esc(id)+'" title="타이머 — 이 덱을 본 시간'+(p.avg?' / 한 덱당 평균':'')+' · 누르면 타이머로" aria-label="타이머 '+span(x.ms)+(p.avg?', 한 덱당 평균 '+span(p.avg):'')+'">'+icon('clock')+'<span class="st-time" data-avg="'+Math.round(p.avg)+'">'+tagText(x,p.avg)+'</span></button>'}
function paintTag(on){if(typeof document==='undefined')return;const el=document.querySelector('.study-timer');if(!el)return;const x=entry(el.dataset.timerId),t=el.querySelector('.st-time');if(!x||!t)return;
 const avg=Number(t.dataset.avg)||0,b=t.querySelector('b'),now=clock(x.ms);if(b&&b.textContent!==now)b.textContent=now;el.classList.toggle('over',!!avg&&x.ms>avg);el.classList.toggle('paused',!on)}
// 학습 끝 화면: the deck's line, and the next deck of the list that is not finished yet (after this one, then from the top)
export function timerResult(ctx,deckId){const x=deckId?entry(deckId):null;if(!x)return null;const list=live(ctx),p=plan(list),i=list.findIndex(y=>y.id===deckId),rest=[...list.slice(i+1),...list.slice(0,Math.max(i,0))],next=rest.find(y=>!y.done&&counts(ctx.state,y.id).total);
 return{text:span(x.ms)+(p.avg?' / 한 덱당 '+span(p.avg):''),over:!!p.avg&&x.ms>p.avg,next:next?next.deck:null}}
// a deck run that reached its end counts as finished (오답 복습 alone does not); the ✓ on the row takes it back
const ended=new WeakSet();
export function noteEnd(ctx){const s=ctx.session;if(!s?.complete||!s.deckId||ctx.sandbox||ended.has(s))return;ended.add(s);if(s.mode!=='missed')setDone(s.deckId,true)}

// ── 타이머 page ──
// rows of decks that still exist (a deck in the 휴지통 is left out, and comes back with its time if it is restored)
export function live(ctx){const by=new Map(ctx.state.decks.map(d=>[d.id,d]));return items().filter(x=>by.has(x.id)).map(x=>({id:x.id,ms:x.ms,done:x.done,deck:by.get(x.id)}))}
const cell=(name,v,sub='',cls='')=>'<div class="tf-cell'+(cls?' '+cls:'')+'"><span>'+name+'</span><strong>'+v+'</strong>'+(sub?'<small>'+sub+'</small>':'')+'</div>';
export function figures(p){const none='<i class="tf-none">–</i>';
 const over=p.left<0?'목표보다 '+span(-p.left)+(p.open?' 넘겼어요':' 더 봤어요'):'',
  left=!p.goal?cell('남은 시간',none,'목표 시간을 넣으면 보여요'):!p.n?cell('남은 시간',span(p.goal)):cell('남은 시간',p.left>0?span(p.left):'0분',[p.open?'':'모든 덱을 끝냈어요',over,p.open?'남은 덱 '+p.open+'개'+(p.pace?' · 한 덱당 '+span(p.pace):''):''].filter(Boolean).join(' · '),over?'over':'');
 return cell('담은 덱',p.n+'개',p.n?p.done+'개 끝냄':'')+cell('한 덱당 평균',p.avg?span(p.avg):none,p.avg?'목표 시간 ÷ 덱 '+p.n+'개':p.goal?'덱을 담으면 보여요':'','tf-main')+cell('지금까지',span(p.spent),p.done?'끝낸 덱 평균 '+span(p.doneMs/p.done):'')+left}
const goalHTML=g=>{const h=Math.floor(g/3600000),m=Math.round(g%3600000/60000),f=(id,v,max,unit)=>'<label class="tg-field"><input id="'+id+'" type="number" inputmode="numeric" min="0" max="'+max+'" step="1" placeholder="0" value="'+(v||'')+'" aria-label="목표 시간 — '+unit+'"><span>'+unit+'</span></label>';
 return '<div class="timer-goal"><span class="tg-label">'+icon('clock')+'목표 시간</span>'+f('timerGoalH',h,24,'시간')+f('timerGoalM',m,1440,'분')+'</div>'};
function goButton(ctx,d,n){const a=' data-action="timer-study" data-id="'+esc(d.id)+'"',run=openRun(ctx.state,d.id);
 if(!n.total)return '<span class="tr-go no-cards">카드 없음</span>';
 if(n.fresh)return '<button type="button" class="primary tr-go"'+a+' data-mode="continue" aria-label="학습 안 한 카드 '+n.fresh+'장" title="아직 학습하지 않은 카드 '+n.fresh+'장 — 타이머가 이 덱의 시간을 재요"><strong>▶ 학습</strong><small>'+n.fresh+'장</small></button>';
 if(run)return '<button type="button" class="primary tr-go"'+a+' data-mode="continue" title="'+run.total+'장 중 '+run.at+'번째부터 이어서"><strong>▶ 이어서</strong><small>'+run.at+'/'+run.total+'</small></button>';
 return '<button type="button" class="tr-go"'+a+' data-mode="restart" title="모든 카드를 학습했어요 · 첫 카드부터 다시 봐요 (학습 기록은 그대로)"><strong>↺ 처음부터</strong></button>'}
function row(ctx,x,i,p){const d=x.deck,n=counts(ctx.state,d.id),a='data-id="'+esc(d.id)+'"',over=!!p.avg&&x.ms>p.avg,pct=p.avg?Math.min(100,x.ms/p.avg*100):0,
  path=[...(d.shared?['공유 드라이브']:[]),...M.folderPath(ctx.state,d.folderId).map(f=>f.name)].join(' › ');
 return '<div class="timer-row'+(x.done?' is-done':'')+'" role="listitem" data-timer-id="'+esc(d.id)+'"><span class="tr-no" aria-hidden="true">'+(i+1)+'</span>'
  +'<div class="tr-name"><h3 class="ellipsis" title="'+esc(d.name)+'">'+esc(d.name)+'</h3><small class="ellipsis">'+esc(path?path+' · ':'')+'카드 '+n.total+'장</small></div>'
  +goButton(ctx,d,n)
  +'<div class="tr-time'+(over?' over':'')+'" title="이 덱을 본 시간'+(p.avg?' / 한 덱당 평균':'')+(over?' · '+span(x.ms-p.avg)+' 넘겼어요':'')+'">'+(p.avg?'<span class="tr-bar" aria-hidden="true"><i style="width:'+pct.toFixed(1)+'%"></i></span>':'')+'<b>'+clock(x.ms)+'</b>'+(p.avg?'<small>/ '+clock(p.avg)+'</small>':'')+'</div>'
  +ib('check',x.done?'끝냄 표시 지우기':'끝낸 덱으로 표시 — 남은 덱 계산에서 빠져요','timer-done',a+' aria-pressed="'+x.done+'"',x.done?'tr-done on':'tr-done')
  +ib('close','타이머에서 빼기','timer-remove',a,'tr-remove')+'</div>'}
export function pagePlan(ctx){const list=live(ctx);return{list,p:plan(list)}}
const EMPTY='<div class="empty timer-empty"><p>학습할 덱을 담으면 덱마다 걸린 시간을 재요.<br>목표 시간을 넣으면 한 덱당 평균 몇 분씩 봐야 하는지도 보여 줘요.</p><button type="button" class="primary with-icon" data-action="timer-pick">'+icon('plus')+'덱 담기</button></div>';
export const listHTML=(ctx,list,p)=>list.map((x,i)=>row(ctx,x,i,p)).join('')||EMPTY;
export function timerView(ctx){const {list,p}=pagePlan(ctx);
 return '<div class="row between page-head"><h1>타이머</h1><div class="row timer-acts">'+(list.length?'<button type="button" data-action="timer-reset" title="잰 시간과 끝냄 표시를 지워요">초기화</button><button type="button" class="primary with-icon" data-action="timer-pick">'+icon('plus')+'덱 담기</button>':'')+'</div></div>'
  +'<section class="panel timer-summary" aria-label="목표 시간과 한 덱당 평균">'+goalHTML(p.goal)+'<div class="timer-figures" aria-live="polite">'+figures(p)+'</div></section>'
  +'<div class="panel timer-list'+(list.length?'':' is-empty')+'" role="list" aria-label="타이머에 담은 덱">'+listHTML(ctx,list,p)+'</div>'}
// 목표 시간 칸을 고치는 동안: the two fields keep the cursor — only the figures and the rows are drawn again
export function timerInput(ctx,root){const h=root.querySelector('#timerGoalH'),m=root.querySelector('#timerGoalM');if(!h||!m)return;
 setGoal((Math.min(24,num(h.value))*60+Math.min(1440,num(m.value)))*60000); // 90분 typed into 분 is 1시간 30분
 const {list,p}=pagePlan(ctx),f=root.querySelector('.timer-figures'),l=root.querySelector('.timer-list');
 if(f)f.innerHTML=figures(p);if(l)l.innerHTML=listHTML(ctx,list,p)}

// ── 덱 담기 창 ── every folder with its decks, in the library's order; a folder's box ticks the decks inside it. Decks already on the list show as ticked and stay.
export function pickBody(ctx){const s=ctx.state,on=new Set(items().map(x=>x.id)),out=[];
 const deckRow=(d,depth)=>{const n=counts(s,d.id),had=on.has(d.id);return '<label class="linked-deck-option tp-deck'+(had?' tp-had':'')+'" style="--d:'+depth+'" data-name="'+esc(d.name.toLowerCase())+'"><input type="checkbox" data-pick-deck="'+esc(d.id)+'"'+(had?' checked disabled':'')+'><span><strong>'+esc(d.name)+'</strong><span class="small muted">카드 '+n.total+'장'+(n.total?' · 안 본 카드 '+n.fresh+'장':'')+(had?' · 이미 담았어요':'')+'</span></span></label>'};
 const walk=(parent,shared,depth)=>{for(const f of s.folders.filter(x=>(x.parentId??null)===parent&&!!x.shared===shared)){const inside=M.folderDecks(s,f.id);if(!inside.length)continue;
   out.push('<label class="tp-folder" style="--d:'+depth+'"><input type="checkbox" data-pick-folder="'+esc(f.id)+'"'+(inside.every(d=>on.has(d.id))?' checked disabled':'')+'>'+icon('folder')+'<strong>'+esc(f.name)+'</strong><small>덱 '+inside.length+'개</small></label><div class="tp-group" data-folder="'+esc(f.id)+'">');walk(f.id,shared,depth+1);out.push('</div>')}
  for(const d of s.decks.filter(x=>(x.folderId??null)===parent&&!!x.shared===shared))out.push(deckRow(d,depth))};
 walk(null,false,0);const mine=out.length;if(s.decks.some(d=>d.shared)){out.push('<p class="share-section-label">공유 드라이브</p>');walk(null,true,0)}
 if(!mine&&!s.decks.some(d=>d.shared))return '';
 return (s.decks.length>8?'<input type="search" id="timerPickFind" placeholder="덱 이름으로 찾기" aria-label="덱 이름으로 찾기" autocomplete="off">':'')+'<div class="linked-decks timer-pick">'+out.join('')+'</div><p class="small muted tp-count" aria-live="polite"></p>'}
export function bindPick(body,ok){const boxes=()=>[...body.querySelectorAll('[data-pick-deck]:not(:disabled)')],count=body.querySelector('.tp-count');
 const sync=()=>{const n=boxes().filter(x=>x.checked).length;if(count)count.textContent=n?'덱 '+n+'개를 담아요':'담을 덱을 고르세요';if(ok)ok.disabled=!n;
  for(const f of body.querySelectorAll('[data-pick-folder]:not(:disabled)')){const inside=[...body.querySelectorAll('.tp-group[data-folder="'+CSS.escape(f.dataset.pickFolder)+'"] [data-pick-deck]:not(:disabled)')];f.checked=inside.length>0&&inside.every(x=>x.checked);f.indeterminate=!f.checked&&inside.some(x=>x.checked)}};
 body.addEventListener('change',e=>{const f=e.target.closest?.('[data-pick-folder]');if(f)for(const x of body.querySelectorAll('.tp-group[data-folder="'+CSS.escape(f.dataset.pickFolder)+'"] [data-pick-deck]:not(:disabled)'))if(!x.closest('[hidden]'))x.checked=f.checked;sync()});
 const find=body.querySelector('#timerPickFind');find?.addEventListener('input',()=>{const q=find.value.trim().toLowerCase();for(const r of body.querySelectorAll('.tp-deck'))r.hidden=!!q&&!r.dataset.name.includes(q);
  for(const g of [...body.querySelectorAll('.tp-group')].reverse()){const any=!![...g.querySelectorAll('.tp-deck')].some(r=>!r.hidden);g.hidden=!any;const head=g.previousElementSibling;if(head?.classList.contains('tp-folder'))head.hidden=!any}});
 sync()}
export const pickValues=body=>[...body.querySelectorAll('[data-pick-deck]:checked:not(:disabled)')].map(x=>x.dataset.pickDeck);
