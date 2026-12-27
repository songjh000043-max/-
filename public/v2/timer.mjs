// 타이머 (2026-12-23, 사용자 '학습하고 싶은 덱을 다 리스트에 올린 다음 각 리스트마다 몇 분씩 걸렸는지, 목표 시간을 설정하면 평균적으로 한 덱당 몇 분 정도 봐야 되는지').
// Time goes up by itself while a card of a listed deck is on the study screen (a deck, a folder or a 즐겨찾기 run alike): a 1s heartbeat adds the real
// time since the last beat (at most BEAT_CAP, so a computer that slept adds nothing). It stops when the tab is hidden, the study screen is left, the run
// is finished, nothing was pressed for IDLE_MS — the same 5 minutes after which the screen is allowed to go dark — or 일시정지 is on.
// Where it is kept (2차, 사용자 '폰이랑 컴퓨터 이어서 볼 수 있게'): this device's copy in localStorage 'dc-timer2:<account key>', and the same thing in the
// library as settings.timer, which is what goes between devices — stamp() puts this device's copy into a save that is happening anyway, absorb() takes
// in what a load brought, both through model.mjs mergeTimer (the shape is described there). Each device only ever raises its own number of a time.
// 기록: the same seconds are also written down by day (log), which 초기화 and 빼기 leave alone — how long each deck took, kept.
// 목표 시각 (2026-12-28, 사용자 '목표 시각(시간 말고)를 설정해두고, 학습을 하지 않더라도 당연히 시간이 흘러가도록'): instead of an amount of study, a moment (오후 6시까지). What is left
// is that moment − now, whatever is on the screen: it goes down while nothing is studied, on 일시정지 and with the page closed. The decks' own times are counted as ever.
import * as M from './model.mjs';
import {esc,icon,ib,counts,deckRows} from './library-ui.mjs';
import {deviceId} from './points.mjs';

export const IDLE_MS=300000,BEAT_CAP=1500,GOAL_MAX=24*3600000,ITEM_MAX=M.TIMER_ITEM_MAX,UNTIL_KEEP=6*3600000; // UNTIL_KEEP: how long after the 목표 시각 it still says that it is past; then the field is empty again
let key='v2:guest',cache=null,savedAt=0,last=0,touched=0,beating=0,src=null,paused=false,rev=0,stamped='',tNow=()=>performance.now(),wall=()=>Date.now();
const pending=new Map(),mem=new Map(); // pending: 'day|deck id' → ms counted in this window since its last save · mem: the copy when the browser refuses to store it
// 일시정지 is this device's own, per account, and stays on through a reload or another window (user 2026-12-23 '일시정지 새로고침해도 유지되게') — 'dc-timer-paused:<key>' is there only while it is on
const PK=()=>'dc-timer-paused:'+key,wasPaused=()=>{try{return localStorage.getItem(PK())==='1'}catch{return false}},keepPaused=()=>{try{if(paused)localStorage.setItem(PK(),'1');else localStorage.removeItem(PK())}catch{}};
paused=wasPaused();
const K=()=>'dc-timer2:'+key,num=n=>Math.max(0,Math.round(Number(n)||0)),me=()=>deviceId().slice(0,7);
const blank=()=>({v:1,goal:[0,0],order:[0,[]],items:{},log:{e:0,d:{}}});
const sum=o=>{let n=0;for(const k in o)n+=o[k];return n};
const after=prev=>Math.max(wall(),(prev||0)+1); // the time of a change: later than the one it replaces, whatever this device's clock says
const got=k=>{if(mem.has(k))return mem.get(k);try{return localStorage.getItem(k)}catch{return null}};
const put=text=>{try{localStorage.setItem(K(),text);mem.delete(K())}catch{mem.set(K(),text)}};
// 387's list ('dc-timer:<key>' = {goal,items:[{id,ms,done}]}, this device only) is carried over once; its times go down as today's. Every stamp is the oldest there is (1):
// two devices each carrying over their own list then add up device by device, and anything really changed since wins (2026-12-23 review: the device upgraded later wiped the other's times).
function fromOld(){let v=null;try{v=JSON.parse(got('dc-timer:'+key)||'null')}catch{}if(!v||typeof v!=='object'||!Array.isArray(v.items))return null;
 const t=1,d=blank(),day=M.timerDay(wall()),ids=[],g=Math.min(num(v.goal),GOAL_MAX);if(g)d.goal=[g,t];
 for(const x of v.items){const id=x&&typeof x.id==='string'?x.id:'';if(!id||d.items[id])continue;const ms=num(x.ms);ids.push(id);d.items[id]={on:true,t,done:!!x.done,dt:t,r:t,ms:ms?{[me()]:ms}:{}};if(ms)((d.log.d[day]??={})[id]??={})[me()]=ms}
 if(ids.length)d.order=[t,ids];return M.timerDoc(d,wall())}
function read(){const raw=got(K());let v=null;try{v=JSON.parse(raw||'null')}catch{}if(raw==null){const old=fromOld();if(old){put(JSON.stringify(old));return old}}return M.timerDoc(v,wall())||blank()}
// seconds go to this device's number of the row (if the deck is on the list) and of the day
function count(doc,day,id,d){const m=me(),x=doc.items[id];if(x?.on)x.ms[m]=(x.ms[m]||0)+d;const o=(doc.log.d[day]??={})[id]??={};o[m]=(o[m]||0)+d}
// 쉰 시간 (2026-12-28, 사용자 '쉬는 시간(덱에서 나가있었던 시간)도 계산해줘'): what is written down is when a card was being studied; the rest is what lies between, so it is right with the
// page closed too, and whichever goal is set. A deck that is not on the list is no rest either (once the day has a listed one). spans: [from,to] ms of this window, not saved yet.
let spans=[];
function mark(doc,a,b){for(;a<b;){const day=M.timerDay(a),d=new Date(a);d.setHours(0,0,0,0);const zero=d.getTime(),end=Math.min(b,zero+86400000),s=Math.floor((a-zero)/1000),e=Math.max(s+1,Math.round((end-zero)/1000));if(doc.log.d[day]){const all=doc.log.s??={};if(all[day]===undefined||Array.isArray(all[day]))all[day]=M.timerSpans(all[day]||[],[s,Math.min(e,86400)])}a=end}}
const note=(a,b)=>{const l=spans[spans.length-1];if(l&&a>=l[0]&&a-l[1]<=M.TIMER_NEAR*1000)l[1]=Math.max(l[1],b);else spans.push([a,b])};
// what the screen shows: the saved copy plus this window's seconds not saved yet
function load(){if(!cache){cache=read();for(const [k,d] of pending){const i=k.indexOf('|');count(cache,k.slice(0,i),k.slice(i+1),d)}for(const [a,b] of spans)mark(cache,a,b)}return cache}
// Every write starts from the copy as it is saved now — another window may have added a deck or changed the goal since this one last read it —
// puts this window's unsaved seconds on top, then the change (2026-12-23 review: a window that was studying wrote its old copy back over the other's change).
function commit(fn){cache=null;const w=load();fn?.(w);cache=M.timerDoc(w,wall())||blank();put(JSON.stringify(cache));pending.clear();spans=[];savedAt=tNow();rev++;return cache}
export function flush(){if(pending.size||spans.length)commit()}
export function setAccount(k){flush();k=k||'v2:guest';if(k===key)return;key=k;cache=null;pending.clear();spans=[];paused=wasPaused();stamped=''}

// ── between devices ──
const text=d=>JSON.stringify(M.timerDoc(d,wall()));
// Before a save (app mutate): this device's copy and the library's become the same, each with what the other had. Nothing is touched when they already are.
export function stamp(state){if(!state?.settings)return;flush();const theirs=state.settings.timer,was=JSON.stringify(theirs??null);if(stamped===rev+'|'+was)return;
 const mine=load(),m=M.mergeTimer(theirs,mine,wall());if(!m)return;const t=JSON.stringify(m);if(t!==was)state.settings.timer=m;if(t!==text(mine))commit(w=>{Object.assign(w,structuredClone(m))});stamped=rev+'|'+t}
// After a load (another device's save arrived, an account opened): what it has is taken in. → true when this device's copy changed.
export function absorb(state){const theirs=M.timerDoc(state?.settings?.timer,wall());if(!theirs)return false;flush();const mine=load(),m=M.mergeTimer(mine,theirs,wall());if(JSON.stringify(m)===text(mine))return false;commit(w=>{Object.assign(w,m)});return true}

// ── the list ──
const view=(id,x)=>({id,ms:sum(x.ms),done:x.done});
// rows in the order last set; a deck that order does not know (added on another device meanwhile) comes after, oldest first
function listIds(d){const pos=new Map(d.order[1].map((id,i)=>[id,i])),at=id=>pos.has(id)?pos.get(id):1e9;return Object.keys(d.items).filter(id=>d.items[id].on).sort((a,b)=>at(a)-at(b)||d.items[a].t-d.items[b].t||(a<b?-1:1))}
export const items=()=>{const d=load();return listIds(d).map(id=>view(id,d.items[id]))};
export const goal=()=>load().goal[0];
// 목표 시각: clockMode() = the goal is a moment · until() = that moment, 0 while none is set (or it is long past)
export const clockMode=()=>!!load().until?.[0];
export const until=()=>{const at=load().until?.[0]||0;return at>1&&wall()-at<UNTIL_KEEP?at:0};
export function setUntil(at){if((load().until?.[0]||0)===at)return false;commit(w=>{const was={};for(const id of listIds(w)){const x=w.items[id],n=sum(x.ms);if(n)was[id]=[x.r,n]}const had=w.until?.[0]||0;if(at>1&&w.run?.[0]&&(had>1?had<=wall():M.timerDay(w.run[0])!==M.timerDay(wall())))w.run=[0,after(w.run[1]),{}];w.until=[at,after(w.until?.[1]),was]});return true}
let left=null; // the moment that was set when 목표 시간 was pressed: 목표 시각 brings it back
export function setMode(clockwise){if(clockMode()===!!clockwise)return false;if(!clockwise){left={key,at:until()};return setUntil(0)}return setUntil(left?.key===key&&left.at>wall()?left.at:1)}
// '18:30' → the next time the clock says so (already past today: tomorrow) · back to the field's text · 오후 6:30 · 내일 오전 1:00
export function nextAt(v){const m=/^(\d\d):(\d\d)/.exec(v||'');if(!m)return 0;const d=new Date(wall());d.setHours(+m[1],+m[2],0,0);if(d.getTime()<=wall())d.setDate(d.getDate()+1);return d.getTime()}
const hhmm=at=>{if(!at)return '';const d=new Date(at),p=n=>String(n).padStart(2,'0');return p(d.getHours())+':'+p(d.getMinutes())};
export const atName=at=>{const d=new Date(at),h=d.getHours();return(at>wall()&&M.timerDay(at)!==M.timerDay(wall())?'내일 ':'')+(h<12?'오전 ':'오후 ')+(h%12||12)+':'+String(d.getMinutes()).padStart(2,'0')};
// what a deck took since the 목표 시각 was set
const since=(id,ms)=>{const b=load().until?.[2]?.[id];return b&&b[0]===load().items[id]?.r?Math.max(0,ms-b[1]):ms};
export const entry=id=>{const x=load().items[id];return x?.on?view(id,x):null};
export const has=id=>!!load().items[id]?.on;
// alive: the decks that exist now, the 휴지통 included — a row whose deck is gone for good leaves the list when new ones are added.
// A deck this device has never had on the list joins round 1, the round another device that added it meanwhile is in too (its seconds are kept);
// one that was taken off and is put back starts a new round, from nothing.
export function add(ids,alive=null){let n=0;commit(w=>{if(alive)for(const [id,x] of Object.entries(w.items))if(x.on&&!alive.has(id)){x.on=false;x.t=after(x.t)}
 const list=listIds(w);for(const id of ids){const x=w.items[id];if(typeof id!=='string'||!id||x?.on||list.length>=ITEM_MAX)continue;const t=after(Math.max(x?.t||0,x?.r||0,x?.dt||0));w.items[id]=x?{on:true,t,done:false,dt:t,r:t,ms:{}}:{on:true,t,done:false,dt:1,r:1,ms:{}};list.push(id);n++}
 if(n)w.order=[after(w.order[0]),list]});return n}
// → the way back (실행 취소): the same row, with its time, at the place it was. Nothing if the account changed meanwhile.
// putBack: rows that return to the list go in after the row that stood before them (before = the list as it was), so a list changed since - a deck added, rows moved - keeps its own order around them
function putBack(w,before,ids){if(!ids.length)return;const list=listIds(w).filter(id=>!ids.includes(id));for(const id of before){if(!ids.includes(id))continue;let at=0;for(let i=before.indexOf(id)-1;i>=0;i--){const j=list.indexOf(before[i]);if(j>=0){at=j+1;break}}list.splice(at,0,id)}w.order=[after(w.order[0]),list]}
export function remove(id){const k=key;let ok=false,before=[];commit(w=>{const x=w.items[id];if(x?.on){before=listIds(w);x.on=false;x.t=after(x.t);ok=true}});if(!ok)return null;
 return()=>{if(key!==k)return;commit(w=>{const x=w.items[id];if(x&&!x.on){x.on=true;x.t=after(x.t);putBack(w,before,[id])}})}}
export function setGoal(v){const g=Math.min(num(v),GOAL_MAX);if(goal()===g)return false;commit(w=>{w.goal=[g,after(w.goal[1])]});return true}
export function setDone(id,on){const x=entry(id);if(!x||x.done===!!on)return false;commit(w=>{const y=w.items[id];if(y){y.done=!!on;y.dt=after(y.dt)}});return true}
// 이름순 · 최신순 (사용자 2026-12-28), as on the home page: the newest deck is the one made last
export function sorted(list,mode){const l=[...list];l.sort(mode==='name'?(a,b)=>a.deck.name.localeCompare(b.deck.name,'ko',{numeric:true}):(a,b)=>(b.deck.createdAt||0)-(a.deck.createdAt||0));return l.map(x=>x.id)}
// 줄 순서 바꾸기: ids = the rows as they now stand on the page (a row the page did not have keeps its place after them)
export function reorder(ids){const now=items().map(x=>x.id),want=[...new Set(ids)].filter(id=>now.includes(id)),next=[...want,...now.filter(id=>!want.includes(id))];if(next.join('\n')===now.join('\n'))return false;commit(w=>{w.order=[after(w.order[0]),next]});return true}
// 초기화: every time and ✓ back to nothing (the list, the goal and the 기록 stay) — or the list as well. → the way back: the old times and ✓ are put back
// under whatever was done since (seconds studied after the reset stay on top), rows that were taken off return to their places. The times put back are the
// ones this device knew: seconds another device counted and had not sent yet when 초기화 was pressed are not in them (the 기록 keeps those).
export function reset(all=false){const k=key;let was=[],run=null;commit(w=>{run=w.run?.[0]?structuredClone(w.run):null;if(run)w.run=[0,after(run[1]),{}];was=listIds(w).map(id=>({id,ms:{...w.items[id].ms},done:w.items[id].done}));
  for(const {id} of was){const x=w.items[id];if(all){x.on=false;x.t=after(x.t)}else{x.r=after(x.r);x.ms={};x.done=false;x.dt=after(x.dt)}}});
 return()=>{if(key!==k)return;commit(w=>{const m=me(),back=[];for(const o of was){const x=w.items[o.id];if(!x)continue;if(all){if(!x.on){x.on=true;x.t=after(x.t);back.push(o.id)}continue}
   const since=sum(x.ms);x.r=after(x.r);if(w.until?.[2]?.[o.id])w.until[2][o.id][0]=x.r;x.ms={...o.ms};if(since)x.ms[m]=(x.ms[m]||0)+since;if(o.done&&!x.done){x.done=true;x.dt=after(x.dt)}if(run?.[2][o.id])run[2][o.id][0]=x.r}if(run)w.run=[run[0],after(w.run?.[1]),run[2]];putBack(w,was.map(o=>o.id),back)})}}

// 목표 시간 ÷ 덱 수 = 한 덱당 평균. What is left of the goal ÷ the decks not finished yet = the pace from here on.
// With a 목표 시각: left = until then, pace = left ÷ the decks not finished yet, share = what each of those gets of it, the time they already took since it was set counted in —
// (목표 시간 the same, 2026-12-28: what the finished decks left of the goal ÷ the rest — one number for 한 덱당 on the page, in the rows and on the study screen)
// so the deck being studied loses a second a second, and time that nothing was studied in is taken from all of them alike.
export function plan(list,g){if(g===undefined&&clockMode()){const p=plan(list,0),at=until();if(!at)return{...p,at:0};const left=at-wall(),open=list.filter(x=>!x.done),took=open.reduce((a,x)=>a+since(x.id,x.ms),0);
  return{...p,at,left,pace:p.open&&left>0?left/p.open:0,share:p.open?(left+took)/p.open:0}}
 g??=goal();const n=list.length,spent=list.reduce((a,x)=>a+x.ms,0),fin=list.filter(x=>x.done),open=n-fin.length,left=g?g-spent:0;
 return{n,open,done:fin.length,doneMs:fin.reduce((a,x)=>a+x.ms,0),goal:g,spent,avg:g&&n?g/n:0,left,pace:g&&open&&left>0?left/open:0,share:g&&open?Math.max(0,g-fin.reduce((a,x)=>a+x.ms,0))/open:0}}
// 18:20 · 1:02:05 (rows and the study screen)
export function clock(v){const s=Math.floor(num(v)/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60),p=n=>String(n).padStart(2,'0');return(h?h+':'+p(m):m)+':'+p(s%60)}
// 1시간 42분 · 25분 · 12분 30초 · 40초 (sentences). From an hour up the seconds are left out.
export function span(v){const s=Math.floor(num(v)/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60),r=s%60;if(h)return h+'시간'+(m?' '+m+'분':'');if(m)return m+'분'+(r?' '+r+'초':'');return r+'초'}

// ── the clock ──
const hidden=()=>typeof document!=='undefined'&&document.hidden;
export const idle=()=>tNow()-touched>IDLE_MS;
let onAny=false; // a card of any deck was on it (쉰 시간 is the time without one)
let onDeck=null; // the listed deck whose card has been on the study screen since the last beat
const running=()=>!!onDeck&&!paused&&!idle()&&!hidden();
// One beat: the time since the last one goes to the deck that was on screen during it (onDeck), then the deck on screen now (src) is noted for the next.
// The app also beats every time it draws, so the time is cut exactly where a card, a deck or a page changes — a run just started gets nothing of the
// second before it, and the last part of a second before leaving is counted and saved at once. force: the tab is just being hidden.
export function beat(force=false){const t=tNow(),dt=Math.min(Math.max(0,t-last),BEAT_CAP);last=t;const id=onDeck&&has(onDeck)?onDeck:null,on=!!id&&!paused&&!idle()&&(force||!hidden());
 const here=onAny&&!paused&&!idle()&&(force||!hidden())&&dt>0;if(on){const day=M.timerDay(wall()),k=day+'|'+id;count(load(),day,id,dt);pending.set(k,(pending.get(k)||0)+dt)}
 if(here&&(on||load().log.d[M.timerDay(wall())])){const t=wall();note(t-dt,t);mark(load(),t-dt,t)}
 const now=src?.()||null;onAny=!!now;onDeck=now&&has(now)?now:null;if(onDeck)lastDeck=onDeck;if(!onAny||t-savedAt>5000)flush();
 paintTag();return on?entry(id):null}
export function touch(){touched=tNow()}
// 일시정지: nothing is counted until it is taken off again (this window only — a new visit starts running). The seconds up to the press are kept.
export const isPaused=()=>paused;
export function pause(on=!paused){beat();paused=!!on;keepPaused();last=touched=tNow();flush();paintTag();return paused}
// current(): the id of the deck being studied right now, or null. test: {now} replaces the clock (no interval, no listeners), {date} the calendar.
export function startClock(current,{now=null,date=null}={}){src=current;onDeck=null;onAny=false;if(now)tNow=now;if(date)wall=date;last=touched=savedAt=tNow();if(beating||now||typeof setInterval!=='function'||typeof addEventListener!=='function')return;
 beating=setInterval(beat,1000);for(const t of ['pointerdown','keydown','wheel'])addEventListener(t,touch,{capture:true,passive:true});
 addEventListener('pagehide',()=>{beat(true);flush()});document.addEventListener('visibilitychange',()=>{if(document.hidden){beat(true);flush()}else last=tNow()});
 addEventListener('storage',e=>{if(e.key===PK()){beat();paused=wasPaused();last=touched=tNow();paintTag();return}if(e.key!==K())return;if(pending.size||spans.length)commit();else{cache=null;rev++}})} // another window changed the list: this one goes on from there

// ── study screen ──
const deckOfCard=(ctx,s)=>ctx.state.cards.find(c=>c.id===s?.ids?.[s.i])?.deckId||null;
// The deck whose time runs now: the card on the study screen belongs to it. Nothing while the run is finished, in the tutorial's practice library, or off the study screen.
export function studying(ctx){const s=ctx.session;if(ctx.route!=='study'||!s||s.complete||ctx.sandbox||ctx.out)return null;return s.deckId||deckOfCard(ctx,s)}
// what is left, counting down: 5:00 → 4:59 … 0:00, then past it +0:01 (the second is shown until it is used up, so a fresh 5분 reads 5:00)
export const down=v=>v>0?clock(Math.ceil(v/1000)*1000):v<=-1000?'+'+clock(-v):'0:00';
// With a 목표 시간 the study screen counts down (user 2026-12-23 '실시간으로 줄어드는 시간이 … 학습 하는 중간에도 보이도록'): 이 덱 = what is left of this deck's share
// (한 덱당 평균 − its time), 전체 = what is left of the whole goal. Without a goal there is nothing to count down from: the deck's time so far, counting up.
// 목표 시각: 전체 = until then. A deck that is not on the list (x null) has only that; one already ✓ has no share left, so its own time stands there.
const tagParts=(x,p)=>p.at?[...(x?[x.done?['st-deck',null,'']:['st-deck',p.share-since(x.id,x.ms),'이 덱 ']]:[]),['st-all',p.left,'전체 ']]:p.avg?[x.done?['st-deck',null,'']:['st-deck',p.share-x.ms,'이 덱 '],['st-all',p.left,'전체 ']]:[['st-deck',null,'']];
const tagText=(x,p)=>tagParts(x,p).map(([c,v,l])=>'<span class="'+c+(v!==null&&v<=-1000?' over':'')+'">'+(l?'<i>'+l+'</i>':'')+'<b>'+(v===null?clock(x.ms):down(v))+'</b></span>').join('');
let tagCtx=null;
// how many cards ahead (+) or behind (−) the whole list is; a card or two is neither
const gap=q=>{const d=q.aim===null||!q.rest?0:Math.round(q.done-q.aim);return Math.abs(d)<=Math.max(1,Math.round(q.total*.005))?0:d};
const pauseTip=()=>paused?'타이머 멈춤 · 눌러서 다시 재기':'타이머 일시정지';
// Beside the deck name while a listed deck is studied: [⏸][이 덱 4:32 · 전체 44:32] (no goal: its time so far). ⏸ stops and starts the timer; the time opens the 타이머 page (the card only waits).
export function timerTag(ctx,s=ctx.session){if(!s||s.complete||ctx.sandbox)return '';const id=s.deckId||deckOfCard(ctx,s),x=id?entry(id):null;if(!x&&!until())return '';tagCtx=ctx;const p=plan(live(ctx));
 return '<span class="study-timer'+(p.avg||p.at?' has-goal':'')+(p.at?' is-clock':'')+(paused?' is-paused':'')+'" data-timer-id="'+esc(x?id:'')+'">'+(!x?'':'<button type="button" class="st-pause" data-action="timer-pause" aria-pressed="'+paused+'" title="'+pauseTip()+'" aria-label="'+pauseTip()+'">'+icon(paused?'play':'pause')+'</button>')
  +'<button type="button" class="st-open" data-action="timer-open" title="'+(p.at?'타이머 — '+(x&&!x.done?'이 덱에 남은 시간 · ':'')+atName(p.at)+'까지 남은 시간':p.avg?'타이머 — 이 덱에 남은 시간'+(x&&!x.done?' ('+span(p.share)+' 중)':'')+' · 목표 시간 전체에서 남은 시간':'타이머 — 이 덱을 본 시간')+' · 누르면 타이머로" aria-label="타이머'+(p.at?', '+atName(p.at)+'까지 남은 시간':p.avg?', 이 덱에 남은 시간과 전체 남은 시간':', 이 덱을 본 시간')+'"><span class="st-time">'+tagText(x,p)+'</span></button></span>'}
// 학습 화면의 진도 바 (2026-12-28 '타이머바 학습하는 중간에도 그대로 보이게'): the page's own bar in one line over the card — the whole list, not this deck. It is there for a whole
// run as soon as one deck of the run is on the list, so the card never moves up or down on the way from one deck to the next.
const runs=new WeakMap();
function runDecks(ctx,s){const had=runs.get(s);if(had?.n===s.ids.length)return had.set;const set=new Set(s.deckId?[s.deckId]:[]);if(!s.deckId)for(const id of s.ids){const c=M.cardById(ctx.state,id);if(c)set.add(c.deckId)}runs.set(s,{n:s.ids.length,set});return set}
export function timerPace(ctx,s=ctx.session){if(!s||s.complete||ctx.sandbox||ctx.out||![...runDecks(ctx,s)].some(has))return '';tagCtx=ctx;return '<div class="study-pace">'+paceLine(ctx)+'</div>'}
function paceLine(ctx){const list=live(ctx);if(list.some(x=>!tally.has(x.id)))countAll(ctx,list);const p=plan(list),q=pace(list,p),n=gap(q);
 return '<b class="'+(n<0?'late':'')+'">'+(q.aim===null&&q.rest?'진도':paceSay(q,n))+'</b>'+paceBar(q)+'<span>전체 <b>'+many(q.done)+'</b> / '+many(q.total)+'장</span>'}
// 시작하는 순간: the big number of the page goes to its place beside the deck name and the time there lights up as it starts to run (lift before the page is replaced, land after)
export function lift(){const el=document.querySelector('.tc-face>strong');if(!el)return null;const r=el.getBoundingClientRect();return r.width&&r.bottom>0?{r,text:el.textContent,size:parseFloat(getComputedStyle(el).fontSize)}:null}
export function land(from){const chip=document.querySelector('.active-study .study-timer'),b=chip?.querySelector('.st-all b,.st-deck b');if(!b||!b.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const to=b.getBoundingClientRect(),size=parseFloat(getComputedStyle(b).fontSize);
 const glow=delay=>{chip.classList.add('kick');chip.animate([{transform:'scale(1)'},{transform:'scale(1.07)',offset:.3},{transform:'scale(1)'}],{duration:320,delay,easing:'ease-out'});setTimeout(()=>chip.classList.remove('kick'),delay+520)};
 if(!from||!to.width)return glow(0);const g=document.createElement('b');g.className='timer-fly';g.textContent=from.text;g.style.cssText='left:'+from.r.left+'px;top:'+from.r.top+'px;font-size:'+from.size+'px;line-height:'+from.r.height+'px';document.body.append(g);
 const k=size/from.size,dx=to.left-from.r.left,dy=to.top+to.height/2-(from.r.top+from.r.height/2)*1-(k-1)*0;const a=g.animate([{transform:'none',opacity:1},{transform:'translate('+dx+'px,'+dy+'px) scale('+k+')',opacity:1,offset:.92},{transform:'translate('+dx+'px,'+dy+'px) scale('+k+')',opacity:0}],{duration:420,easing:'cubic-bezier(.3,.7,.2,1)',fill:'forwards'});
 b.animate([{opacity:0},{opacity:0,offset:.9},{opacity:1}],{duration:420});a.finished.catch(()=>{}).then(()=>g.remove());glow(360)}
// the parts of the pages that follow the clock, without drawing anything again: the study screen's time, and the 일시정지 buttons wherever they are
function paintTag(){if(typeof document==='undefined')return;
 for(const b of document.querySelectorAll('[data-action="timer-pause"]')){if(b.getAttribute('aria-pressed')===String(paused))continue;b.setAttribute('aria-pressed',String(paused));
  if(b.classList.contains('st-pause')){b.innerHTML=icon(paused?'play':'pause');b.title=pauseTip();b.setAttribute('aria-label',pauseTip())}else b.innerHTML=pauseLabel()}
 const el=document.querySelector('.study-timer');{const m=document.querySelector('.study-pace'),h=m&&tagCtx?paceLine(tagCtx):'';if(h&&m.dataset.was!==h){m.dataset.was=h;m.innerHTML=h}}paintFigures();paintAway();if(!el||!tagCtx)return;const x=el.dataset.timerId?entry(el.dataset.timerId):null,t=el.querySelector('.st-time'),p=plan(live(tagCtx));if(!t||!x&&(el.dataset.timerId||!p.at))return;
 const parts=tagParts(x,p);if(t.children.length!==parts.length){t.innerHTML=tagText(x,p);el.classList.toggle('has-goal',!!(p.avg||p.at));el.classList.toggle('is-clock',!!p.at)} /* a goal put in or taken away meanwhile (another window) */
 else parts.forEach(([c,v],i)=>{const s=t.children[i],b=s.querySelector('b'),now=v===null?clock(x.ms):down(v);if(b.textContent!==now)b.textContent=now;s.classList.toggle('over',v!==null&&v<=-1000)});
 el.classList.toggle('is-paused',paused);el.classList.toggle('waiting',!paused&&!running())}
// 학습 끝 화면: the deck's line, and the next deck of the list that is not finished yet (after this one, then from the top)
export function timerResult(ctx,deckId){const x=deckId?entry(deckId):null;if(!x)return null;const list=live(ctx),p=plan(list),i=list.findIndex(y=>y.id===deckId),rest=[...list.slice(i+1),...list.slice(0,Math.max(i,0))],next=rest.find(y=>!y.done&&counts(ctx.state,y.id).total);
 return{text:span(x.ms)+(p.avg?' / 한 덱당 '+span(p.avg):''),over:!!p.avg&&x.ms>p.avg,next:next?next.deck:null}}
// a run that reached its end with no card of the deck left to study marks the deck ✓ (skipping to the end does not: the end screen still offers 이어서 학습); the ✓ on the row takes it back
const ended=new WeakSet();
export function noteEnd(ctx){const s=ctx.session;if(!s?.complete||!s.deckId||ctx.sandbox||ctx.out||ended.has(s)||!has(s.deckId)||counts(ctx.state,s.deckId).fresh)return false;ended.add(s);return setDone(s.deckId,true)}

// ── 타이머 page ──
// rows of decks that still exist (a deck in the 휴지통 is left out, and comes back with its time if it is restored)
export function live(ctx){const by=new Map(ctx.state.decks.map(d=>[d.id,d]));return items().filter(x=>by.has(x.id)).map(x=>({id:x.id,ms:x.ms,done:x.done,deck:by.get(x.id)}))}
let pageCtx=null;
// the 타이머 page follows 쉰 시간 and a 목표 시각 by itself, a second at a time
// 쉰 시간 and when it will be done stand beside the big time, so they are found without opening 기록; 쉰 시간 pressed opens the 기록
const sideRows=(p,q)=>[['rest','오늘 쉰 시간',span(restToday()),''],...(q.eta?[['eta','이 속도로 끝나는 시각',q.eta-wall()>86400000?span(q.eta-wall())+' 뒤':atName(q.eta),p.at&&q.eta-p.at>60000?'late':'']]:[])];
const sideHTML=(p,q)=>sideRows(p,q).map(([k,name,v,c])=>k==='rest'?'<button type="button" class="tc-fact" aria-live="off" data-action="timer-view" data-value="log" title="'+REST+' · 누르면 기록"><span>'+name+'</span><b>'+v+'</b></button>':'<p class="tc-fact'+(c?' '+c:'')+'"><span>'+name+'</span><b>'+v+'</b></p>').join('');
// drawn into what is there: a press on 쉰 시간 that is going on is not cut off by the second that passes
function paintSide(el,p,q){if(!el)return;const rows=sideRows(p,q);if(el.children.length!==rows.length){el.innerHTML=sideHTML(p,q);return}rows.forEach(([,,v,c],i)=>{const x=el.children[i],b=x.querySelector('b');if(b.textContent!==v)b.textContent=v;x.classList.toggle('late',c==='late')})}
function paintFigures(){if(!pageCtx||!document.querySelector('.timer-figures'))return;const list=live(pageCtx),p=plan(list),q=pace(list,p);paintSide(document.querySelector('.tc-side'),p,q);
 for(const [sel,html] of [['.tc-clock',faceHTML(p)],['.timer-pace',paceHTML(p,q)],['.timer-figures',figures(p,q)]]){const el=document.querySelector(sel);if(el&&el.dataset.was!==html){el.dataset.was=html;el.innerHTML=html}}
 const i=document.querySelector('#timerUntil');if(i&&i.value&&i!==document.activeElement&&!until())i.value=''}
// 시작 (2026-12-28, 사용자 '타이머가 뭔가 딱 시작하는 느낌이 부족하다', '나의 진도 속도랑 맞췄어야 되는 속도를 표기해줘. 학습완료된 카드 기준으로'): the run begins with 시작 — or with the first card of a
// listed deck, wherever it is opened from. What every row had at that moment is noted (model.mjs run), and everything about the pace counts from there.
// 학습 완료 = known + missed, the n of the row's n / N. The counts are taken when a page is drawn, not every second.
let tally=new Map(),tallyOf=null;
const tell=(ctx,id)=>{const c=counts(ctx.state,id);tally.set(id,{done:c.known+c.missed,total:c.total});return tally.get(id)};
function countAll(ctx,list){tally=new Map();for(const x of list)tell(ctx,x.id)}
export const started=()=>!!load().run?.[0];
// noted at every draw of the 타이머 page and the study screen: the start itself, a row added since, a row whose 학습 기록 was reset (its count starts again from what it has now)
export function follow(ctx){if(ctx.route==='timer')countAll(ctx,live(ctx));if(ctx.sandbox||ctx.out||ctx.bootStudy)return false;const id=studying(ctx),on=!!id&&has(id),d=load(),go=!d.run?.[0];if(!on&&(go||ctx.route!=='timer')||go&&paused)return false;
 const list=live(ctx);if(go||tallyOf!==(ctx.session||ctx)||list.some(x=>!tally.has(x.id))){countAll(ctx,list);tallyOf=ctx.session||ctx}else if(on)tell(ctx,id);
 const was=go?{}:d.run[2],next={};for(const x of list){const r=d.items[x.id].r,b=was[x.id],n=tally.get(x.id).done;if(!b||b[0]!==r)next[x.id]=[r,go||!b?x.ms:0,n];else if(n<b[2])next[x.id]=[r,b[1],n]}
 if(!go&&!Object.keys(next).length)return false;commit(w=>{w.run=go?[wall(),after(w.run?.[1]),next]:[w.run[0],w.run[1],{...w.run[2],...next}]});return go}
// pace(list, p): total and 학습 완료 cards (a deck marked ✓ counts only what it has), aim = how many should be done by now, card/deck = what one took, needCard/needDeck = what one may take from here on,
// eta = when the rest would be done at this speed. Between the start and the goal the aim goes up evenly: by the time studied (목표 시간) or by the clock (목표 시각).
export function pace(list,p){const d=load(),run=d.run?.[0]?d.run:null;let total=0,done=0,d0=0,ms0=0,ms=0;
 for(const x of list){const c=tally.get(x.id)||{done:0,total:0},b=run?.[2][x.id],ok=b&&b[0]===d.items[x.id]?.r;total+=x.done?c.done:c.total;done+=c.done;d0+=ok?Math.min(b[2],c.done):c.done;ms+=x.ms;ms0+=ok?Math.min(b[1],x.ms):x.ms}
 const at=p.at||0,f=!run?null:p.at!==undefined?(at?at<=wall()?1:at>run[0]?(wall()-run[0])/(at-run[0]):null:null):p.goal?p.goal>ms0?Math.min(1,(ms-ms0)/(p.goal-ms0)):1:null;
 const rest=total-done,got=done-d0,fin=list.filter(x=>x.done&&x.ms>=1000),finMs=fin.reduce((a,x)=>a+x.ms,0),finN=fin.reduce((a,x)=>a+(tally.get(x.id)?.done||0),0);
 let card=got>0&&ms>ms0?(ms-ms0)/got:finN?finMs/finN:0;if(!(got>0)&&card<1500)card=0; // nothing done since the start yet: what the finished decks took (a deck known from before the timer would say 0.2초)
 const timed=list.filter(x=>x.ms>=1000),timedN=timed.reduce((a,x)=>a+(tally.get(x.id)?.done||0),0),all=timedN?timed.reduce((a,x)=>a+x.ms,0)/timedN:0; // what stands in the table: its own 총 학습 시간 ÷ its own 카드 수 (2026-12-28: 1시간 7분 · 530장 said 5.3초, the speed since 시작) — unless most of the cards were known before the timer
 return{total,done,rest,got,on:!!run,avg:all>=1000?all:card,aim:f===null?null:d0+(total-d0)*Math.max(0,f),card,deck:fin.length?finMs/fin.length:0,fin:fin.length,needCard:p.left>0&&rest?p.left/rest:0,needDeck:p.left>0?p.share||0:0,eta:card&&rest?wall()+rest*card:0}}
const each=v=>v<19950?(Math.round(v/100)/10)+'초':span(Math.round(v/1000)*1000); // 6.4초 · 44초 · 1분 12초
// the big number of the page: what is left of the goal, or with no goal the time studied
function face(p){if(p.at)return p.left>0?[atName(p.at)+'까지 남은 시간',down(p.left)]:['목표 시각이 지났어요','0:00','over'];if(p.at===0)return['목표 시각을 넣어 주세요','–:––','none'];
 return p.goal?p.left>0||!p.spent?['남은 시간',down(p.left)]:['목표 시간을 다 썼어요',down(Math.min(p.left,-1000)),'over']:['공부한 시간',clock(p.spent)]}
const faceHTML=p=>{const [n,v,c='']=face(p);return '<div class="tc-face'+(c?' '+c:'')+'"><span>'+n+'</span><strong>'+v+'</strong></div>'};
// 시작 · 이어서: the deck studied last if it is not finished, else the first of the list that is not
let lastDeck='';
function nextUp(ctx,list){const open=list.filter(x=>!x.done&&(tally.get(x.id)?.total||0)>(tally.get(x.id)?.done||0));return open.find(x=>x.id===lastDeck)||open[0]||null}
function startHTML(ctx,list){const x=nextUp(ctx,list);if(!x)return '<p class="tc-end">'+icon('check')+'<b>모두 끝냈어요</b></p>';const go=started();
 return '<button type="button" class="primary timer-start" data-action="timer-study" data-mode="continue" data-id="'+esc(x.id)+'" title="'+esc(x.deck.name)+' — 누르면 학습이 열리고 시간을 재기 시작해요"><b>'+icon('play')+(go?'이어서 하기':'시작')+'</b><small class="ellipsis">'+esc(x.deck.name)+'</small></button>'}
// 내 진도 / 맞춰야 할 진도, in 학습 완료 cards (the page and, in one line, the study screen: same words, same bar)
const many=n=>n.toLocaleString('ko-KR'),aimOf=q=>q.aim===null?null:Math.min(100,q.aim/q.total*100),paceSay=(q,n)=>!q.rest?'모두 학습했어요':n?many(Math.abs(n))+'장 '+(n<0?'밀렸어요':'앞서 있어요'):'딱 맞게 가고 있어요';
const paceBar=q=>{const aim=aimOf(q);return '<div class="tp-bar" role="img" aria-label="학습 완료 '+q.done+'장'+(aim===null?'':', 지금 맞춰야 할 진도 '+Math.round(q.aim)+'장')+', 전체 '+q.total+'장"><i class="tp-me" style="width:'+(q.total?q.done/q.total*100:0).toFixed(2)+'%"></i>'+(aim===null||!q.rest?'':'<i class="tp-aim" style="left:'+aim.toFixed(2)+'%"></i>')+'</div>'};
function paceHTML(p,q){if(!q.total)return '';const aim=aimOf(q),n=gap(q),late=n<0;
 const say=q.rest&&q.aim===null?!q.on?'시작하면 진도를 재요':p.at===0||!p.goal&&!p.at?'목표를 정하면 맞춰야 할 진도도 보여요':'':paceSay(q,n);
 return '<p class="tp-say'+(q.aim===null&&q.rest?' quiet':late?' over':'')+'"><b>'+say+'</b><span>학습 완료 <b>'+many(q.done)+'</b> / '+many(q.total)+'장</span></p>'
  +paceBar(q)
  +(aim===null||!q.rest?'':'<p class="tp-mark"><span style="left:'+aim.toFixed(2)+'%;transform:translateX(-'+aim.toFixed(2)+'%)">지금 맞춰야 할 진도 '+many(Math.round(q.aim))+'장</span></p>')}
// One table, the same five things in both rows (2026-12-28 사용자 '위랑 아래가 정보가 같아야지. 위가 학습한 카드 수면 아래는 남은 카드 수', '크게 써놓고 밑에 꿍시렁꿍시렁 … 그러지 말고 딱!'):
// 지금까지 = done, and what it took · 앞으로 = left, and what one may take to meet the goal. The names stand once, on top; no words under the numbers. A phone turns it on its side (style.css).
export function figures(p,q=pace([],p)){const none='<i class="tf-none">–</i>',num=v=>v?String(v).replace(/([\d.,]+)([^\d.,\s]+)/g,'$1<i>$2</i>').replace(' 안에','<i> 안에</i>'):none,row=(name,cells,c='')=>'<div class="tf-line'+c+'" role="row"><span role="rowheader">'+name+'</span>'+cells.map(v=>'<strong role="cell">'+num(v)+'</strong>').join('')+'</div>';
 return '<div class="tf-line tf-head" role="row"><span role="columnheader"></span>'+['덱 수','카드 수','총 학습 시간','덱당 평균 시간','카드당 평균 시간'].map(n=>'<span role="columnheader">'+n+'</span>').join('')+'</div>'
  +row('지금까지',[p.done+'개',many(q.done)+'장',span(p.spent),q.deck&&span(q.deck),q.avg&&each(q.avg)])
  +row('앞으로',[p.open+'개',many(q.rest)+'장',p.left>0&&q.rest?span(p.left):'',q.needDeck&&q.rest?span(q.needDeck)+' 안에':'',q.needCard?each(q.needCard)+' 안에':''],' tf-next')}
const goalHTML=g=>{const h=Math.floor(g/3600000),m=Math.round(g%3600000/60000),f=(id,v,max,unit)=>'<label class="tg-field"><input id="'+id+'" type="number" inputmode="numeric" min="0" max="'+max+'" step="1" placeholder="0" value="'+(v||'')+'" aria-label="목표 시간 — '+unit+'"><span>'+unit+'</span></label>';
 const clk=clockMode();return '<div class="timer-goal'+(clk?' is-clock':'')+'"><div class="fav-sort tg-mode" role="group" aria-label="목표 정하는 방법">'+[['time','목표 시간','학습한 시간만 재요'],['clock','목표 시각','학습하지 않아도 그 시각까지 남은 시간이 줄어요']].map(([k,t,tip])=>'<button type="button" data-action="timer-mode" data-value="'+k+'" aria-pressed="'+(clk===(k==='clock'))+'" title="'+tip+'">'+t+'</button>').join('')+'</div>'
  +(clk?'<label class="tg-field tg-until"><input id="timerUntil" type="time" value="'+hhmm(until())+'" aria-label="목표 시각"><span>까지</span></label>':f('timerGoalH',h,24,'시간')+f('timerGoalM',m,1440,'분'))+'</div>'};
// A row is the home page's list row of the deck (library-ui deckRows — the same name, bar, 학습 drawer with every way to study, and 三 menu) with the timer's
// parts put in: its number, the time it took / 한 덱당 평균, ✓ where ☆ stands, and in the menu 타이머에서 빼기 in place of the things that arrange the library.
const KEEP=/data-action="(open-deck|deck-ai-fix|deck-export)"/; // 랜덤 · 시험 모드 · 초기화 are in the row's drawer (library-ui studyOpts)
const timeCell=(x,p,all)=>{const may=x.done?0:Math.round((p.share||0)/1000)*1000,over=!!may&&(p.at?since(x.id,x.ms):x.ms)>may; // the numbers alone: the row already has the deck's own bar

 return '<div class="tr-time'+(over?' over':'')+'" title="이 덱을 본 시간'+(may?' / 한 덱당 볼 수 있는 시간':'')+(over?' · '+span(x.ms-may)+' 넘겼어요':'')+(all>x.ms+999?' · 기록 전체 '+span(all):'')+'"><b>'+clock(x.ms)+'</b>'+(may?'<small>/ '+clock(may)+'</small>':p.share||p.avg?'<small></small>':'')+'</div>'};
function slots(x,i,p,all){const a='data-id="'+esc(x.id)+'"';return{cls:' timer-row'+(x.done?' is-done':''),attrs:'role="listitem" data-timer-id="'+esc(x.id)+'" ',lead:'<span class="tr-no" aria-hidden="true">'+(i+1)+'</span>',mid:timeCell(x,p,all),
 side:ib('check',x.done?'끝냄 표시 지우기':'끝낸 덱으로 표시 — 남은 덱 계산에서 빠져요','timer-done',a+' aria-pressed="'+x.done+'"',x.done?'tr-done on':'tr-done'),
 tray:list=>[...list.filter(h=>KEEP.test(h)),ib('close','타이머에서 빼기','timer-remove',a,'tr-remove').replace('<button','<button data-tray="빼기"')]}}
export function pagePlan(ctx){const list=live(ctx);return{list,p:plan(list)}}
const EMPTY='<div class="empty timer-empty"><p>학습할 덱을 담으면 덱마다 걸린 시간을 재요.<br>목표를 넣으면 한 덱당 평균 몇 분씩 봐야 하는지도 보여 줘요.</p><button type="button" class="primary with-icon" data-action="timer-pick">'+icon('plus')+'덱 담기</button></div>';
export function listHTML(ctx,list,p){if(!list.length)return EMPTY;const tot=totals();return deckRows(ctx,list.map(x=>x.deck),(d,i)=>slots(list[i],i,p,tot.get(d.id)||0))}
const pauseLabel=()=>icon(paused?'play':'pause')+(paused?'다시 재기':'일시정지');
const tabs=(ctx,log)=>'<div class="fav-sort timer-tabs" role="group" aria-label="타이머 보기">'+[['list','덱 목록'],['log','기록']].map(([k,t])=>'<button type="button" data-action="timer-view" data-value="'+k+'" aria-pressed="'+((log?'log':'list')===k)+'">'+t+'</button>').join('')+'</div>';
export function timerView(ctx){pageCtx=ctx;const {list,p}=pagePlan(ctx),log=ctx.timerView==='log';if(list.some(x=>!tally.has(x.id)))countAll(ctx,list);const q=pace(list,p);
 return '<div class="row between page-head"><h1>타이머</h1><div class="row timer-acts">'+(list.length&&!log?(!started()&&!paused?'':'<button type="button" class="with-icon timer-pause" data-action="timer-pause" aria-pressed="'+paused+'" title="멈춰 둔 동안에는 덱을 학습해도 시간을 재지 않아요">'+pauseLabel()+'</button>')+'<button type="button" data-action="timer-reset" title="잰 시간과 끝냄 표시를 지워요 (기록은 남아요)">초기화</button><button type="button" class="with-icon" data-action="timer-pick">'+icon('plus')+'덱 담기</button>':'')+'</div></div>'
  +'<div class="toolbar timer-toolbar">'+tabs(ctx,log)+(log?logTools(ctx):list.length>1?listTools():'')+'</div>'
  +(log?logHTML(ctx):'<section class="panel timer-summary'+(list.length?'':' is-empty')+'" aria-label="목표와 진도"><div class="tc-head"><div class="tc-clock">'+faceHTML(p)+'</div>'+(list.length?'<div class="tc-side">'+sideHTML(p,q)+'</div>':'')+goalHTML(goal())+(list.length?startHTML(ctx,list):'')+'</div>'+(list.length?'<div class="timer-pace">'+paceHTML(p,q)+'</div><div class="timer-figures" role="table" aria-label="지금까지와 앞으로">'+figures(p,q)+'</div>':'')+'</section>'
  +'<div class="'+(list.length?'deckgrid library-list timer-list" role="list" aria-label="타이머에 담은 덱" data-group="deck':'panel timer-list is-empty')+'">'+listHTML(ctx,list,p)+'</div>')}
// 목표 시간 칸을 고치는 동안: the two fields keep the cursor — only the figures and the rows are drawn again, and only when the goal really changed
// (leaving the field by pressing a row fires 'change' in the middle of that press: rows drawn again there would swallow the press).
// settle (the field was left): 90 typed into 분 turns into 1시간 30분 in the fields too.
export function timerInput(ctx,root,settle=false){const u=root.querySelector('#timerUntil');if(u)return untilInput(ctx,root,u,settle);
 const h=root.querySelector('#timerGoalH'),m=root.querySelector('#timerGoalM');if(!h||!m)return false;
 const val=x=>Math.max(0,Number(x.value)||0),changed=setGoal(Math.round(Math.min(24,val(h))*60+Math.min(1440,val(m)))*60000),g=goal(); // 1.5 in 시간 and 90 in 분 are both 1시간 30분
 if(settle){const hv=String(Math.floor(g/3600000)||''),mv=String(Math.round(g%3600000/60000)||'');if(h.value!==hv)h.value=hv;if(m.value!==mv)m.value=mv}
 if(changed)repaint(ctx,root);return changed}
// while a time is typed the field is empty for a moment: it is taken away only when the field is left empty
function untilInput(ctx,root,u,settle){const v=u.value.slice(0,5);if(v===hhmm(until())||!v&&!settle)return false;const changed=setUntil(nextAt(v)||1);if(changed)repaint(ctx,root);return changed}
function repaint(ctx,root){const {list,p}=pagePlan(ctx),q=pace(list,p),l=root.querySelector('.timer-list');paintSide(root.querySelector('.tc-side'),p,q);for(const [sel,html] of [['.tc-clock',faceHTML(p)],['.timer-pace',paceHTML(p,q)],['.timer-figures',figures(p,q)]]){const el=root.querySelector(sel);if(el){el.innerHTML=html;delete el.dataset.was}}if(l)l.innerHTML=listHTML(ctx,list,p)}

// ── 기록 (사용자 '각 덱 당 얼마나 걸렸는지도 볼 수 있게') ── every second the timer counted, by deck and by day. It outlives 초기화 and 빼기; 기록 지우기 empties it.
const totals=()=>{const out=new Map();for(const decks of Object.values(load().log.d))for(const [id,sl] of Object.entries(decks))out.set(id,(out.get(id)||0)+sum(sl));return out};
// {days:[{day,ms,rows:[{id,ms}]}] newest first, decks:[{id,ms,days:[{day,ms}]}] longest first, ms, n: days} — a deck's seconds of a day under one second are left out
export function records(){const d=load().log.d,days=[],decks=new Map();let ms=0;
 for(const day of Object.keys(d).sort().reverse()){const rows=[];let total=0;for(const [id,sl] of Object.entries(d[day])){const v=sum(sl);if(v<1000)continue;rows.push({id,ms:v});total+=v;const k=decks.get(id)||{id,ms:0,days:[]};k.ms+=v;k.days.push({day,ms:v});decks.set(id,k)}
  if(rows.length){rows.sort((a,b)=>b.ms-a.ms);days.push({day,ms:total,rows});ms+=total}}
 return{days,decks:[...decks.values()].sort((a,b)=>b.ms-a.ms),ms,n:days.length}}
// 쉰 시간 of the days that have a record, newest first: [{day,ms}] · away: how long the last card has been left now (0 while one is studied, or once it is no rest any more)
// The rest going on now is in it from the start (2026-12-28 사용자 '쉰 시간이 안 뜨는 거 같은데': it used to appear only once the next card was studied).
export function rests(days=records().days){const s=load().log.s,now=awayNow();return days.map(x=>({day:x.day,ms:M.timerRest(s,x.day)*1000+(now.day===x.day?now.ms:0)})).filter(x=>x.ms)}
export const restToday=()=>{const day=M.timerDay(wall()),now=awayNow();return M.timerRest(load().log.s,day)*1000+(now.day===day?now.ms:0)};
export const away=()=>awayNow().ms;
function awayNow(){const s=load().log.s,now=wall();const none={day:'',ms:0};if(onAny&&!paused&&!idle())return none;for(const day of [M.timerDay(now),M.timerDay(now-86400000)]){const l=s?.[day];if(!Array.isArray(l)||!l.length)continue;const d=dateOf(day).getTime()+l[l.length-1]*1000,ms=now-d;return ms>M.TIMER_NEAR*1000&&ms<M.TIMER_AWAY*1000?{day,ms}:none}return none}
export function clearLog(){const k=key;let was=null,wasS=null;commit(w=>{was=structuredClone(w.log.d);wasS=structuredClone(w.log.s||{});w.log={e:after(w.log.e),d:{}}});
 return()=>{if(key!==k||!was)return;const old=was;was=null;commit(w=>{const cur=w.log.d,m=me(),curS=w.log.s||{};w.log={e:after(w.log.e),d:old,s:wasS};for(const [day,l] of Object.entries(curS))wasS[day]=Array.isArray(l)&&Array.isArray(wasS[day])?M.timerSpans(wasS[day],l):wasS[day]??l;for(const [day,decks] of Object.entries(cur))for(const [id,sl] of Object.entries(decks)){const o=(w.log.d[day]??={})[id]??={};o[m]=(o[m]||0)+sum(sl)}})}}
const WEEK='일월화수목금토';
// 12월 23일 (수) · 오늘 / 어제 · another year: 2025년 12월 23일
const dateOf=day=>{const [y,m,d]=day.split('-').map(Number);return new Date(y,m-1,d)};
export function dayName(day,today=M.timerDay(wall())){const a=dateOf(day),ago=Math.round((dateOf(today)-a)/86400000);return (day.slice(0,4)!==today.slice(0,4)?a.getFullYear()+'년 ':'')+(a.getMonth()+1)+'월 '+a.getDate()+'일 ('+WEEK[a.getDay()]+')'+(ago===0?' · 오늘':ago===1?' · 어제':'')}
const shortDay=day=>{const [,m,d]=day.split('-').map(Number);return m+'/'+d};
// a deck by its id: the deck itself, one waiting in the 휴지통, or only that it is gone
function namer(ctx){const s=ctx.state,by=new Map(s.decks.map(d=>[d.id,d])),gone=new Map();for(const t of s.trash||[])for(const r of t.decks||[])if(r.item?.id)gone.set(r.item.id,r.item);
 return id=>{const d=by.get(id);if(d)return{name:d.name,sub:[...(d.shared?['공유 드라이브']:[]),...M.folderPath(s,d.folderId).map(f=>f.name)].join(' › ')};const g=gone.get(id);return g?{name:g.name||'이름 없는 덱',sub:'휴지통'}:{name:'지운 덱',sub:''}}}
// 덱별 기록의 순서: 오래 본 덱 · 이름순 · 최신순 (the deck studied last on top)
const LOG_SORTS={time:{name:'시간순',by:l=>l},name:{name:'이름순',by:(l,n)=>[...l].sort((a,b)=>n(a.id).localeCompare(n(b.id),'ko',{numeric:true}))},latest:{name:'최신순',by:l=>[...l].sort((a,b)=>a.days[0].day<b.days[0].day?1:a.days[0].day>b.days[0].day?-1:0)}};
export const logSort=ctx=>LOG_SORTS[ctx.timerLogSort]?ctx.timerLogSort:'time';
const listTools=()=>'<div class="sort-tools" role="group" aria-label="정렬">'+[['name','이름순'],['latest','최신순']].map(([k,t])=>'<button type="button" data-action="timer-sort" data-value="'+k+'" title="'+t+' 정렬">'+t+'<span class="sort-word"> 정렬</span></button>').join('')+'</div>';
const logTools=ctx=>{const by=ctx.timerLog==='day'?'day':'deck';return '<div class="row tl-tools"><div class="fav-sort" role="group" aria-label="기록 묶기">'+[['deck','덱별'],['day','날짜별']].map(([k,t])=>'<button type="button" data-action="timer-log" data-value="'+k+'" aria-pressed="'+(by===k)+'">'+t+'</button>').join('')+'</div>'+(by==='deck'?'<div class="fav-sort" role="group" aria-label="정렬">'+Object.entries(LOG_SORTS).map(([k,x])=>'<button type="button" data-action="timer-log-sort" data-value="'+k+'" aria-pressed="'+(logSort(ctx)===k)+'">'+x.name+'</button>').join('')+'</div>':'')+'</div>'};
const bar=(ms,top)=>'<span class="tr-bar" aria-hidden="true"><i style="width:'+(top?Math.max(1.5,ms/top*100):0).toFixed(1)+'%"></i></span>';
const awayText=ms=>ms?'지금 쉬는 중 <b>'+clock(ms)+'</b>':'';
function paintAway(){const el=document.querySelector('.tl-away');if(!el)return;const t=awayText(away());if(el.innerHTML===t)return;el.innerHTML=t;const rs=rests(),all=rs.reduce((a,x)=>a+x.ms,0);
 for(const b of document.querySelectorAll('[data-rest]')){const d=b.dataset.rest,v=span(d?rs.find(x=>x.day===d)?.ms||0:all);if(b.textContent!==v)b.textContent=v}}
const logRow=(name,sub,ms,top,title='',cls='',rest=null)=>'<div class="tl-row'+cls+'" role="listitem"><div class="tl-name"><h3 class="ellipsis" title="'+esc(title||name)+'">'+esc(name)+'</h3>'+(sub?'<small class="ellipsis">'+sub+'</small>':'')+'</div>'+bar(ms,top)+'<b'+(rest===null?'':' data-rest="'+rest+'"')+'>'+span(ms)+'</b></div>';
const REST='덱을 보다가 나가 있던 시간이에요. 일시정지한 시간과 5분 넘게 아무것도 누르지 않은 시간도 들어가요. 4시간 넘게 나가 있으면 넣지 않아요';
const daysText=days=>days.slice(0,4).map(x=>shortDay(x.day)+' '+span(x.ms)).join(' · ')+(days.length>4?' · 외 '+(days.length-4)+'일':'');
export function logHTML(ctx){const r=records(),rs=rests(r.days),rest=rs.reduce((a,x)=>a+x.ms,0),restOf=new Map(rs.map(x=>[x.day,x.ms])),who=namer(ctx),by=ctx.timerLog==='day'?'day':'deck';
 if(!r.n)return '<div class="panel timer-log is-empty"><div class="empty timer-empty"><p>아직 기록이 없어요.<br>타이머에 담은 덱을 학습하면 덱마다 걸린 시간이 날짜별로 남아요.</p></div></div>';
 const head='<div class="row between tl-head"><p class="tl-total"><span class="tl-sum">공부한 시간 <b>'+span(r.ms)+'</b></span><span class="tl-sum">쉰 시간 <b data-rest="">'+span(rest)+'</b></span><span>'+r.n+'일 · 덱 '+r.decks.length+'개</span><span class="tl-away">'+awayText(away())+'</span></p><button type="button" class="tl-clear" data-action="timer-log-clear" title="기록을 모두 지워요 (담아 둔 덱과 지금 재는 시간은 그대로)">기록 지우기</button></div>';
 if(by==='deck'){const top=Math.max(r.decks[0]?.ms||0,rest);const decks=LOG_SORTS[logSort(ctx)].by(r.decks,id=>who(id).name);return '<div class="panel timer-log">'+head+'<div class="tl-list" role="list" aria-label="덱별 기록">'+(rest?logRow('쉰 시간',(rs.length>1?rs.length+'일 · ':'')+daysText(rs),rest,top,REST,' is-rest',''):'')+decks.map(k=>{const w=who(k.id),days=daysText(k.days);
   return logRow(w.name,esc(w.sub?w.sub+' · ':'')+(k.days.length>1?k.days.length+'일 · ':'')+esc(days),k.ms,top,w.name)}).join('')+'</div></div>'}
 return '<div class="panel timer-log">'+head+r.days.map(d=>{const away=restOf.get(d.day)||0,top=Math.max(d.rows[0]?.ms||0,away);return '<section class="tl-day" aria-label="'+esc(dayName(d.day))+'"><h2><span>'+esc(dayName(d.day))+'</span><b>'+span(d.ms)+'</b></h2><div class="tl-list" role="list">'+(away?logRow('쉰 시간','',away,top,REST,' is-rest',d.day):'')+d.rows.map(x=>{const w=who(x.id);return logRow(w.name,esc(w.sub),x.ms,top)}).join('')+'</div></section>'}).join('')+'</div>'}
