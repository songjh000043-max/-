// 뒤로 가기 (2026-12-25, user: '이전 화면으로'): the browser's / phone's back goes one step back inside the site — window → screen → folder → 홈 —
// and leaves only from 홈 itself. The address never changes: a step forward just puts an entry on the browser's history, so that there is
// something to go back from. `have` = how many of them are behind us. It may be more than the screen is deep (a 돌아가기 button was used
// instead), never less; once 홈 has been on the screen for a moment the rest are taken away, so leaving needs one press.
export function initBack({ready,depth,step}){
 const QUIET=900;let shrinking=0,stepping=false,timer=0,quiet=0;
 const have=()=>Number(history.state?.dcBack)||0,go=n=>{shrinking=Date.now();history.go(n);setTimeout(()=>{if(shrinking){shrinking=0;touch()}},1000)};
 try{history.scrollRestoration='manual'}catch{} // the pages keep their own places
 function sync(){
  timer=0;clearTimeout(quiet);if(shrinking||stepping||!ready())return;const want=depth();let n=have();
  // not at once: going back in the history while the page is being opened again would get in its way
  if(!want&&n){quiet=setTimeout(()=>{if(!shrinking&&!stepping&&ready()&&!depth()&&have())go(-have())},QUIET);return}
  try{for(;n<want;)history.pushState({dcBack:++n},'')}catch(e){console.warn('back',e)} // a browser may refuse too many in a short time
 }
 function touch(){if(!timer)timer=setTimeout(sync,0)}
 addEventListener('popstate',async()=>{
  clearTimeout(quiet);
  if(shrinking){shrinking=0;touch();return}
  if(stepping||!ready()){touch();return}
  if(!depth()){go(-have()-1);return} // on 홈 already, its spare entries not yet gone: leave the site (nothing happens where there is no page before it)
  stepping=true;try{await step()}catch(e){console.warn('back',e)}finally{stepping=false;setTimeout(touch,600)} // a step that was refused (stay on this card) gets its entry back; not sooner, the page may still be on its way
 });
 // every way a screen or window opens or closes goes through one of these
 for(const n of ['click','keyup','pointerup'])addEventListener(n,touch,{capture:true,passive:true});
 return touch
}
