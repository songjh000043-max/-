// 한 번에 한 기기 (사용자 2026-12-27 '동시 접속 시에는 어떤 걸로 저장할지 물어보고 … 저장 안 하기로 한 기기는 오프라인'): the devices of one account agree here on which one saves.
// One small document (users/{uid}/live/seat) holds who sits in the saving seat (holder) and who else is open (guests).
//  · someone opens a second device: it knocks; the one in the seat answers at once if its screen is on, and BOTH screens ask. Whichever is pressed first counts.
//  · nobody answers for KNOCK ms (asleep, closed, another app in front): the seat is taken without asking.
//  · the device that is not chosen is 'out': what is studied there is not kept (account.mjs, app.mjs). It takes the seat by itself once the other one leaves.
//  · the one giving the seat up saves everything first (leaving), and only then hands it over — so the next one starts exactly where it stopped.
// Nothing here can stop a save by mistake: when the document cannot be read or written the state is 'off' and everything works as it did before (both save, and are merged).
export const KNOCK=4000,HAND=12000,BEAT=40000,DEAD=100000,HIDE_PC=20000,HIDE_PHONE=10000,CLOSE=3000,QUOTA=15*60e3;
const without=(o,...ks)=>Object.fromEntries(Object.entries(o).filter(([k])=>!ks.includes(k)));
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
export const clean=d=>{const g={};for(const [k,v] of Object.entries(obj(d?.guests)))if(typeof v?.name==='string')g[k]=v; /* a late note of someone already dropped is not a guest */
 return{n:Number(d?.n)||0,holder:typeof d?.holder?.id==='string'?d.holder:null,beat:Number(d?.beat)||0,guests:g,hand:typeof d?.hand==='string'?d.hand:'',gone:obj(d?.gone)}};
// a device that was closed for good leaves its entry behind: only the last few are remembered (the rules take 20)
const tidy=d=>{const left=Object.keys(d.guests).filter(k=>d.gone[k]).sort((a,b)=>(d.guests[b].at||0)-(d.guests[a].at||0)).slice(5);if(left.length)d={...d,guests:without(d.guests,...left)};const known=new Set([d.holder?.id,...Object.keys(d.guests)]);return{...d,n:d.n+1,gone:Object.fromEntries(Object.entries(d.gone).filter(([k])=>known.has(k)))}};
export const claim=(d,me)=>tidy({...d,holder:me,beat:d.beat+1,guests:without(d.guests,me.id),hand:'',gone:without(d.gone,me.id)});
export const knock=(d,me)=>tidy({...d,guests:{...d.guests,[me.id]:{name:me.name,dev:me.dev,ask:true,at:Date.now()}},gone:without(d.gone,me.id)});
export const holderGone=d=>!d.holder||!!d.gone[d.holder.id];
// opening the site, or coming back to it
export function arrive(d,me,was=''){d=clean(d);const h=d.holder;
 if(!h||h.id===me.id||h.id===was||holderGone(d))return claim(d,me);
 if(was&&was!==me.id&&d.guests[was]&&!d.guests[was].ask)return tidy({...d,guests:{...without(d.guests,was),[me.id]:{name:me.name,dev:me.dev,ask:false,at:1}},gone:without(d.gone,was,me.id)}); // the same page, loaded again
 if(d.guests[me.id]&&!d.guests[me.id].ask)return d.gone[me.id]?tidy({...d,gone:without(d.gone,me.id)}):null; // already agreed: still the one that does not save
 return knock(d,me)}
export const settle=(d,guest)=>d.guests[guest]?tidy({...d,guests:{...d.guests,[guest]:{...d.guests[guest],ask:false}}}):null; // the one in the seat keeps it
export const give=(d,to)=>d.guests[to]?tidy({...d,hand:to}):null;
export const handOver=(d,me,quiet=false)=>{ // quiet: this screen is not looked at — it asks again when it is
 const to=d.guests[d.hand];if(d.holder?.id!==me.id||!to)return null;return tidy({...d,holder:{id:d.hand,name:to.name,dev:to.dev},beat:d.beat+1,hand:'',guests:{...without(d.guests,d.hand),...(quiet?{}:{[me.id]:{name:me.name,dev:me.dev,ask:false,at:1}})}})};
export function deviceName(ua=navigator.userAgent,touch=navigator.maxTouchPoints||0){return /iPhone|iPod/.test(ua)?'아이폰':/iPad/.test(ua)||/Macintosh/.test(ua)&&touch>1?'아이패드':/Android/.test(ua)?/Mobile/.test(ua)?'안드로이드 폰':'태블릿':/Macintosh/.test(ua)?'맥':/Windows/.test(ua)?'윈도우 컴퓨터':'컴퓨터'}
export const nameFor=(me,other)=>!other?'다른 기기':other.dev&&other.dev===me.dev?'다른 창':other.name===me.name?'다른 '+other.name:other.name;

// store: {tx(fn) → the document after it, watch(cb) → stop, patch(fields,{last}) → a write that needs no reading and still goes out while the page closes}
// on: {ask(other|null), out(other), seat(from), leaving(other) → Promise, taking(other)} — other = {id,name}
export function makeSeat({store,me,was='',phone=false,hidden=()=>document.hidden,on,wait={},log=(...a)=>console.warn(...a)}){
 const W={KNOCK,HAND,BEAT,DEAD,HIDE_PC,HIDE_PHONE,CLOSE,QUOTA,...wait};
 // the day's free use is spent: the seat is asked about again a quarter of an hour later, not every few seconds, and no small notes are written meanwhile
 let spent=0;const quiet=()=>Date.now()<spent,refused=e=>{if(/quota|resource.exhausted|\b429\b/i.test(String(e?.code)+' '+String(e?.message))){spent=Date.now()+W.QUOTA;return true}return false},later=ms=>Math.max(ms,spent-Date.now()),patch=(o,x)=>quiet()?Promise.resolve():store.patch(o,x).catch(e=>{refused(e);throw e});
 let doc=null,state='new',stop=null,closed=false,asked=null,giving=null,first,ready=new Promise(r=>first=r),heard={},isOut=false,since=0,noted=false;
 const timers={},after=(k,ms,f)=>{clearTimeout(timers[k]);timers[k]=setTimeout(()=>{delete timers[k];if(!closed)f()},ms)},off=k=>{clearTimeout(timers[k]);delete timers[k]};
 const others=d=>Object.entries(d.guests).filter(([k])=>k!==me.id&&!d.gone[k]).map(([id,g])=>({id,...g}));
 const named=o=>o&&{id:o.id,name:nameFor(me,o)};
 const mine=()=>doc?.holder?.id===me.id;
 const ask=o=>{if((asked?.id||'')===(o?.id||''))return;asked=o?named(o):null;on.ask?.(asked)};
 const done=()=>{if(first){first(state);first=null}};
 async function change(fn){if(closed)return null;try{if(quiet())throw Object.assign(Error('Quota exceeded'),{code:'resource-exhausted',held:true});const d=await store.tx(x=>fn(clean(x)));if(d)take(d);return doc}catch(e){if(!e.held)refused(e);log('seat',e?.code||e?.message||e);if(state==='new'||state==='join'||state==='ask'&&!mine())lost();else if(mine()&&asked)ask(null); /* no line: a question that cannot be answered must not shut the screen; it comes back with the document */return null}}
 // no answer from the server about the seat: work as before (everything is saved here and merged), and try again when the page is looked at next
 // (a device that is out stays out, and asks again by itself)
 function lost(){ask(null);off('knock');if(isOut){state='out';after('retry',later(W.HAND/3),()=>{if(state==='out'&&!hidden())arriveNow()});return}state='off';after('retry',later(W.DEAD*.6),()=>{if(state==='off'&&!hidden()){state='join';arriveNow()}});done()}
 function sit(){const from=state;for(const k of ['knock','hand','dead','goneT','retry'])off(k);ask(null);if(state==='on')return;state='on';isOut=false;on.seat?.(from);done()}
 function out(){if(state==='out')return;const o=named(doc.holder);for(const k of ['knock','hand','retry'])off(k);ask(null);state='out';isOut=true;on.out?.(o);done()}
 const takeOver=(why,still=()=>true)=>change(d=>d.holder?.id===me.id||!still(d)?null:claim(d,me)).then(()=>{if(mine()){log('seat taken:',why);return}if(!closed&&doc&&still(doc)&&['taking','out','ask','join'].includes(state))after('retry',later(W.HAND/3),()=>{if(!mine()&&still(doc)&&!hidden())takeOver(why,still)})}); // the line was down: again in a moment
 function take(raw){const d=clean(raw);if(doc&&d.n<doc.n)return;const before=doc;doc=d;const now=Date.now();
  // someone lives as long as their number moves (counted by this device's own clock: two clocks may differ)
  for(const [k,v] of [[d.holder?.id,'h'+d.beat],...Object.entries(d.guests).map(([k,g])=>[k,'g'+g.at])])if(k&&heard[k]?.v!==v)heard[k]={v,t:now};
  if(mine())seated();else if(d.guests[me.id])guest(before);else if(state!=='new'&&state!=='join'&&state!=='off'){ // the seat was taken while this one looked gone
   on.idle?.(named(d.holder));isOut=true;state='idle';if(!hidden())arriveNow()}}
 function seated(){
  if(giving)return;if(doc.hand&&doc.hand!==me.id&&doc.guests[doc.hand]){giveUp(doc.guests[doc.hand],doc.hand);return}
  if(state!=='on')sit();const g=others(doc),q=g.find(x=>x.ask);if(q&&!q.seen)spent=0; // someone is waiting for an answer: asked for real, once
  if(q&&hidden()){change(d=>d.holder?.id===me.id&&d.guests[q.id]?tidy({...d,hand:q.id}):null);return} // not looked at here: nothing to ask, the other one goes on
  if(q&&!q.seen)change(d=>d.holder?.id===me.id&&d.guests[q.id]&&!d.guests[q.id].seen?tidy({...d,guests:{...d.guests,[q.id]:{...d.guests[q.id],seen:true}}}):null);
  ask(q||null);if(g.length)beat();else off('beat')}
 async function giveUp(to,id){const quiet=hidden();giving=id;ask(null);const o=named({id,...to});state='leaving';let alive=setInterval(()=>patch({beat:++doc.beat}).catch(()=>{}),4000);
  try{await on.leaving?.(o,quiet)}catch(e){log('seat leaving',e)}clearInterval(alive);await change(d=>handOver(d,me,quiet));giving=null;
  if(mine()){ /* the other one left meanwhile, or the note could not be written */if(doc.guests[id]&&!doc.gone[id]){after('hand',W.HAND,()=>{if(mine())back()});if(!quiet){state='out';isOut=true;on.out?.(o)}}else back()}}
 const back=()=>{state='leaving';sit()};
 function guest(before){const h=doc.holder,g=doc.guests[me.id];
  if(doc.hand===me.id){const go=()=>takeOver('no hand-over',d=>d.hand===me.id);if(state!=='taking'){state='taking';since=Date.now();ask(null);off('knock');on.taking?.(named(h));after('hand',W.HAND,go)}else if(before&&before.beat!==doc.beat)after('hand',Math.max(0,Math.min(W.HAND,since+5*W.HAND-Date.now())),go);return} // it is still saving: waited for, but not for ever
  const left=h&&doc.gone[h.id];if(left&&!hidden()){after('goneT',state==='out'||state==='ask'?Math.min(60e3,Number(left.wait)||0):0,()=>{if(!mine()&&holderGone(doc))takeOver('left',holderGone)})}else off('goneT');
  if(g.ask){if(g.seen){off('knock');if(state!=='ask'){state='ask'}ask(h)}else if(state!=='join'){state='join';waitKnock()}}
  else out();
  if(state==='out'||state==='ask'){beat();const t=()=>{const x=heard[doc.holder?.id];if(state!=='out'&&state!=='ask')return;if(!hidden()&&x&&Date.now()-x.t>W.DEAD){const b=doc.beat;takeOver('silent',d=>d.beat===b)}else after('dead',W.DEAD/4,t)};if(!timers.dead)after('dead',W.DEAD/4,t)}}
 const waitKnock=()=>after('knock',W.KNOCK,()=>{if(state==='join')takeOver('no answer',d=>!d.guests[me.id]?.seen&&!d.hand)});
 // only while someone else is there: a device alone writes nothing
 function beat(){if(timers.beat)return;after('beat',W.BEAT,()=>{if(hidden()||!doc)return;const now=Date.now();
  if(mine()){const old=others(doc).filter(g=>now-(heard[g.id]?.t||now)>W.DEAD).map(g=>g.id);if(old.length)change(d=>d.holder?.id===me.id?tidy({...d,guests:without(d.guests,...old)}):null);else patch({beat:++doc.beat}).catch(()=>{});if(others(doc).length)beat()}
  else if(doc.guests[me.id]){patch({['guests.'+me.id+'.at']:now}).catch(()=>{});beat()}})}
 async function arriveNow(){if(closed)return;heard={};off('dead'); // the one in the seat writes no beat while nobody else is there: its silence is counted from now
  const from=state;if(from!=='out'&&from!=='on'&&from!=='taking')state='join';const told=await change(d=>arrive(d,me,was)||d);if(!told&&state==='out'&&!closed){lost();return}
  if(state==='join'&&doc&&doc.guests[me.id]?.ask&&!doc.guests[me.id].seen)waitKnock()}
 // the page goes out of sight. A phone may never run again after this moment, so it says so at once; on a computer another window for a while is nothing
 const away=(ms,n=0)=>{noted=true;return patch({['gone.'+me.id]:{wait:ms}},{last:true}).catch(()=>{if(!quiet()&&n<4&&!closed&&noted&&hidden())setTimeout(()=>{if(!closed&&noted&&hidden())away(ms,n+1)},400<<n)})}; // a note that did not arrive leaves the other device waiting: sent again
 return{get state(){return state},get isOut(){return isOut},get doc(){return doc},ready,get asked(){return asked},
  start(){stop=store.watch(d=>{if(!closed&&d&&state!=='new')take(d)});return arriveNow()},
  // both screens carry the same two buttons
  here(){spent=0;if(state==='ask'&&!mine())return change(d=>d.guests[me.id]?.ask?give(d,me.id):null);if(mine()&&asked){const g=asked.id;ask(null);return change(d=>d.guests[g]?.ask&&!d.hand?settle(d,g):null)}},
  there(){spent=0;if(state==='ask'&&!mine())return change(d=>d.hand?null:settle(d,me.id));if(mine()&&asked){const g=asked.id;return change(d=>d.guests[g]?.ask?give(d,g):null)}},
  claim(){if(!isOut||mine()||state==='taking')return;spent=0; /* pressed by hand */return change(d=>holderGone(d)?claim(d,me):give(d.guests[me.id]?d:knock(d,me),me.id))}, // '이 기기에서 저장' on the device that is out
  hide(closing=false){if(closed||state==='off'||!doc)return;if(closing){away(W.CLOSE);return}if(phone)away(W.HIDE_PHONE);else after('hide',W.HIDE_PC,()=>{if(hidden())away(0)});if(mine()){const q=others(doc).find(x=>x.ask);if(q)seated()}},
  show(){off('hide');if(closed)return;if(state==='off'){state='join';arriveNow();return}if(state==='new'||state==='leaving'||state==='taking')return;
   if(noted||state==='idle'){noted=false;arriveNow()}else if(doc&&!mine()&&doc.guests[me.id])guest(doc)},
  close(){if(closed)return;if(doc&&state!=='off')away(0);closed=true;for(const k of Object.keys(timers))off(k);try{stop?.()}catch{}asked&&on.ask?.(null);done()}}
}
