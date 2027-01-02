// 오늘 복습 (2027-01-02): one list over every deck of the cards that are about to be forgotten, worked out from the record alone (state.events) — nothing new is saved.
// A card is due DUE_INTERVALS[how many times in a row it was known] days after its last answer: missed 1일 · once 3일 · twice 7일 · three times or more 21일.
// One day counts once (user 2027-01-02 '하루에 한 번만 세는 걸로'): known three times on one day is still once, so a card missed today comes back in 3 days, not in 21.
export const DUE_INTERVALS=[1,3,7,21];
export const DUE_BATCH=100;
export function localDay(ts){return new Date(ts).setHours(0,0,0,0)}
// the home page and the finished screen ask on every draw: the answer is kept while the record, the cards, the locks and the day stay the same
const kept=new WeakMap();
export function dueCards(state,{now=Date.now(),lockedDeckIds=null}={}){
 const {events,cards,decks}=state,locked=lockedDeckIds||new Set(),last=events[events.length-1];
 const key=[events.length,last?.time,last?.id,last?.rating,localDay(now),[...locked].sort().join(),cards.length,decks.length].join('|');
 const old=kept.get(events);if(old&&old.key===key&&old.cards===cards&&old.decks===decks)return old.out;
 const deckIds=new Set(decks.map(d=>d.id)),live=new Map();
 cards.forEach((card,index)=>{
  // what a card is now is its rating: 학습 초기화 takes it away while the missed answers stay for 오답 통계 (model.resetDeck) — such a card is a new one again
  const r=state.ratings[card.id];if((r==='known'||r==='missed')&&deckIds.has(card.deckId)&&!locked.has(card.deckId))live.set(card.id,{card,index,seen:[]})});
 for(const e of events)if(e.rating==='known'||e.rating==='missed')live.get(e.id)?.seen.push(e);
 const due=[],today=localDay(now);
 for(const x of live.values()){if(!x.seen.length)continue;x.seen.sort((a,b)=>(+a.time||0)-(+b.time||0));
  let streak=0,counted=null;for(const e of x.seen){if(e.rating==='missed'){streak=0;counted=null;continue}const day=localDay(+e.time||0);if(day!==counted){streak++;counted=day}}
  const time=+x.seen[x.seen.length-1].time||0,days=Math.round((today-localDay(time))/86400000) /* round: a day the clocks change is 23 or 25 hours */,over=days-DUE_INTERVALS[Math.min(streak,DUE_INTERVALS.length-1)];
  if(over>=0)due.push({card:x.card,index:x.index,over,missed:streak===0,time})}
 due.sort((a,b)=>b.over-a.over||b.missed-a.missed||a.time-b.time||a.index-b.index);
 const list=due.map(x=>x.card),out={cards:list,total:list.length,batch:list.slice(0,DUE_BATCH),more:Math.max(0,list.length-DUE_BATCH)};
 kept.set(events,{key,cards,decks,out});return out;
}
