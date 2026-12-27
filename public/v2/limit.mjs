// 문제당 시간 제한 (2026-12-27, 사용자 '문제 당 시간 제한 걸 수 있는 기능'): a deck's studySettings.timeLimit in seconds (none = no limit); a run without a deck
// (폴더 전체 · 즐겨찾기) has its own, settings.sessionLimit — like 카드 랜덤 there. What happens when the time is up is study.mjs timeUp:
// 학습 모드 shows the answer (nothing is recorded, the user rates it), 시험 모드 goes to the next question and the answer written so far stays.
// Only the time a question is really looked at counts: another tab, a window over the card, the card list, 三, or 타이머 일시정지 hold it.
// Used time belongs to the attempt: ‹ and back goes on from what was left, 다시 풀기 begins anew. It is not saved — a reload gives the question its full time again.
import {timeLimitOf} from './model.mjs';
import {down,isPaused} from './timer.mjs';

export const PRESETS=[0,10,20,30,60];
export const spanOf=n=>n<60?n+'초':Math.floor(n/60)+'분'+(n%60?' '+n%60+'초':'');
export const limitOf=(state,s)=>s?.deckId?timeLimitOf(state.decks.find(d=>d.id===s.deckId)?.studySettings):timeLimitOf({timeLimit:state.settings?.sessionLimit});

const used=new Map(),TICK=200,CAP=1000; // CAP: a computer that slept, or a page that hung, takes at most this much at once
let beat=0,last=0,was='',look=null,done=null,busy=false,idle=0,watching=false;
const leftOf=x=>Math.max(0,x.limit*1000-(used.get(x.aid)||0));
export const renew=aid=>{used.delete(aid)};
// The chip in the study screen's top row: a ring that empties and the time left. It opens the same box as everywhere else.
const RING='<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><circle class="lt-left" cx="10" cy="10" r="7.5" pathLength="100"/></svg>';
export function limitTag(x){if(!x)return '';const ms=x.locked?0:leftOf(x);
 return '<button type="button" class="limit-tag'+stateOf(x,ms)+'" data-action="limit-pick" data-scope="study" aria-haspopup="true" title="이 문제에 남은 시간 (문제당 '+spanOf(x.limit)+') · 눌러서 바꾸기" aria-label="문제당 시간 제한 '+spanOf(x.limit)+', 눌러서 바꾸기" style="--left:'+(ms/x.limit/10).toFixed(1)+'">'+RING+'<b>'+word(x,ms)+'</b></button>'}
const word=(x,ms)=>x.locked?'시간 끝':down(ms),stateOf=(x,ms)=>(x.open&&!x.locked?'':' is-still')+(x.locked||x.open&&ms<=5000?' is-low':'');
function paint(x){const el=document.querySelector('.active-study .limit-tag');if(!el)return;const ms=x.locked?0:leftOf(x),b=el.querySelector('b'),t=word(x,ms);
 if(b.textContent!==t)b.textContent=t;el.style.setProperty('--left',(ms/x.limit/10).toFixed(1));el.classList.toggle('is-low',x.locked||x.open&&ms<=5000);el.classList.toggle('is-still',!x.open||x.locked)}
const held=x=>x.hold||document.hidden||!!document.querySelector('dialog[open],.mcq-pick:not(.closing)')||isPaused()&&!!document.querySelector('.study-timer')||!!document.querySelector('.active-study .question img[src*="#cold-"]'); // a photo still on its way: the question is not there to be read yet
async function step(){const now=performance.now(),dt=Math.min(now-last,CAP);last=now;const x=look?.();if(!x){clearInterval(beat);beat=0;was='';return}
 const same=was===x.aid,run=x.open&&!x.locked&&!held(x);was=run?x.aid:'';if(run&&same&&!busy)used.set(x.aid,(used.get(x.aid)||0)+dt);paint(x);
 if(!run||busy||leftOf(x)>0)return;busy=true;try{if(await done(x,idle+1))idle++}finally{busy=false;last=performance.now()}}
// After every draw of the study screen. probe() → {aid: the attempt, limit: seconds, open: not answered yet, locked, hold} or null; onUp(x, runs of questions nobody touched) → false: not now, try again.
export function watchLimit(probe,onUp){look=probe;done=onUp;if(!probe()){if(beat){clearInterval(beat);beat=0;was=''}return}if(used.size>800)used.clear();
 if(!watching){watching=true;for(const t of ['pointerdown','keydown'])addEventListener(t,()=>{idle=0},{capture:true,passive:true})}
 if(!beat){last=performance.now();beat=setInterval(step,TICK)}}
export const rested=()=>{idle=0};
