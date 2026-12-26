// 잠금 덱의 화면 (2026-12-27): 비밀번호 창, 잠그기 · 일반 덱으로 되돌리기, 지금 잠그기, 비밀번호 바꾸기, 설정 칸. The work itself is in vault.mjs; app.mjs hands in what it needs (o).
import * as M from './model.mjs';
import {esc,icon} from './library-ui.mjs';
import {vault} from './vault.mjs';
const MIN=8,say=n=>Number(n).toLocaleString('ko-KR'),$=s=>document.querySelector(s);
const field=(id,label,auto)=>'<label for="'+id+'">'+label+'</label><input id="'+id+'" type="password" maxlength="200" autocomplete="'+auto+'" autocapitalize="off" spellcheck="false">';
const LOST='<p class="vault-warn">비밀번호를 잊으면 <b>누구도 되살릴 수 없어요.</b> 다른 곳에 꼭 적어 두세요.</p>';
export function makeVaultUI(o){
 const ctx=o.ctx,lockedDecks=()=>ctx.state.decks.filter(d=>d.lock),shut=()=>lockedDecks().filter(d=>vault.shut(d));
 // the check runs while the window is open, so a wrong password is said right there and nothing has to be typed again
 function form(title,body,ok,check){return new Promise((yes,no)=>{let value=null;o.ask(title,'<div class="vault-form">'+body+'<p class="vault-error" role="alert" hidden></p></div>',{ok,onOpen(){
   const box=$('.vault-form'),btn=$('#modalOK'),err=box.querySelector('.vault-error'),dlg=box.closest('dialog'),f=box.closest('form');let busy=false,left=false;dlg.addEventListener('close',()=>{left=true},{once:true});
   box.querySelector('input')?.focus();const bad=t=>{err.textContent=t;err.hidden=!t};box.addEventListener('input',()=>bad(''));
   const go=async()=>{if(busy)return;busy=true;btn.disabled=true;const was=btn.textContent;btn.textContent='확인 중…';try{const r=await check(id=>$('#'+id)?.value||'');if(left)return;if(typeof r==='string'){bad(r);box.querySelector('input')?.select()}else{value=r;dlg.close('ok')}}catch(e){if(!left)bad(e?.message||'하지 못했어요. 다시 해 주세요.')}finally{busy=false;btn.disabled=false;btn.textContent=was}};
   const submit=e=>{if(e.submitter&&e.submitter!==btn)return;e.preventDefault();e.stopImmediatePropagation();go()};f.addEventListener('submit',submit,true);dlg.addEventListener('close',()=>f.removeEventListener('submit',submit,true),{once:true});
   box.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();e.stopPropagation();const all=[...box.querySelectorAll('input')],i=all.indexOf(e.target);all[i+1]&&!all[i+1].value?all[i+1].focus():go()}})}}).then(()=>yes(value),no)})}
 const twice=v=>{const a=v('vaultNew'),b=v('vaultAgain');return a.length<MIN?'비밀번호는 '+MIN+'자 이상으로 해 주세요.':a!==b?'두 비밀번호가 서로 달라요.':''};
 const askPassword=(name='')=>form('잠금 덱 열기','<p>'+(name?'‘'+esc(name)+'’ 덱이 잠겨 있어요. ':'')+'비밀번호를 넣으면 이 기기에서는 계속 열려 있어요.</p>'+field('vaultPass','비밀번호','current-password'),'열기',async v=>{const p=v('vaultPass');if(!p)return '비밀번호를 넣어 주세요.';return await vault.unlock(ctx.state,p)?true:'비밀번호가 맞지 않아요.'});
 // the cards of these decks can be read → true. false: the password window was closed
 async function openDecks(ids,{quiet=false}={}){const set=new Set(ids),mine=()=>ctx.state.decks.filter(d=>set.has(d.id)&&d.lock);if(!mine().length)return true;
  for(;;){const d=mine().find(x=>vault.shut(x));if(!d)break;if(quiet||!await askPassword(d.name))return false}
  await o.settle({first:set});return true}
 async function unlockAll(){while(shut().length)if(!await askPassword(shut().length===1?shut()[0].name:''))return false;await o.settle({});o.draw();o.toast('잠금 덱을 열었어요.');return true}
 // the lock a new locked deck gets: the one the others have (one password for all), or a new one
 async function getLock(){if(shut().length){if(!await askPassword(shut()[0].name))return null;await o.settle({})}
  const have=lockedDecks().find(d=>!vault.shut(d))?.lock||vault.locks(ctx.state).find(l=>vault.has(l.kid));if(have)return structuredClone(have);
  return form('잠금 덱 비밀번호 만들기','<p>카드와 사진을 이 비밀번호로 암호화해요. 모든 잠금 덱이 같은 비밀번호를 써요.</p>'+field('vaultNew','비밀번호 ('+MIN+'자 이상)','new-password')+field('vaultAgain','한 번 더','new-password')+LOST,'만들기',async v=>twice(v)||vault.create(v('vaultNew')))}
 // photos first, with a count and 취소; the cards change only after every photo is ready
 async function turn(decks,kid,title){const set=new Set(decks.map(d=>d.id)),refs=ctx.state.cards.filter(c=>set.has(c.deckId)).flatMap(M.cardRefs);let stop=false,done=false,box=null;const n=new Set(refs.filter(r=>!M.isLink(r))).size;
  if(n>8)box=o.ask(title,'<div class="pack-run"><p class="pack-count">0 / '+say(n)+'장</p><div class="boot-bar"><i></i></div><div class="row end"><button type="button" class="pack-stop">취소</button></div></div>',{info:true,onOpen(){$('.pack-stop').onclick=e=>{stop=true;e.target.disabled=true}}}).then(()=>{if(!done)stop=true});
  try{return await vault.turnPhotos(ctx.state,refs,kid,{go:()=>!stop,onProgress(x){const p=$('.pack-count');if(p){p.textContent=say(x.done)+' / '+say(x.total)+'장';p.nextElementSibling.firstChild.style.width=x.done/x.total*100+'%'}}})}finally{done=true;if(box){await o.closeDialog();await box}}}
 const written=ids=>ids.map(id=>ctx.state.decks.find(d=>d.id===id)).find(d=>d&&ctx.unsavedDeck?.(d.id));
 async function lock(ids){if(ctx.sandbox||ctx.bootStudy||ctx.waitStudy)return o.toast('지금은 잠글 수 없어요.');
  const decks=ctx.state.decks.filter(d=>ids.includes(d.id)&&!d.lock&&!d.shared);if(!decks.length)return o.toast(ids.length?'고른 덱은 이미 잠겨 있거나 공유 드라이브에 있어요.':'잠글 덱을 고르세요.');
  const open=written(ids);if(open)return o.toast('‘'+open.name+'’에 저장하지 않은 편집이 있어요. 저장한 뒤 잠가 주세요.');
  const what=decks.length===1?'‘'+esc(decks[0].name)+'’':'덱 '+say(decks.length)+'개';
  if(!await o.ask('잠금 덱으로 바꾸기','<div class="vault-form"><p>'+what+'의 문제·정답·해설·사진을 암호화해요. 서버에는 암호문만 올라가서, 비밀번호가 없으면 구글도 볼 수 없어요.</p><ul class="vault-list"><li>폰과 컴퓨터에서 비밀번호를 한 번씩 넣어요.</li><li>덱 이름·카드 수·학습 기록은 암호화하지 않아요.</li><li>이미 서버에 올라간 사본은 <b>이전 기록</b>에 열흘쯤 남았다가 지워져요.</li></ul></div>',{ok:'계속'}))return false;
  const key=await getLock();if(!key)return false;await o.landed();
  if(!await turn(decks,key.kid,'사진 암호화 중'))return o.toast('잠그지 않았어요. 바뀐 것은 없어요.');
  const set=new Set(decks.map(d=>d.id)),shown=ctx.state.cards.filter(c=>set.has(c.deckId)).flatMap(M.cardRefs);await o.mutate(s=>{for(const d of s.decks)if(set.has(d.id)&&!d.shared)d.lock=structuredClone(key)});
  o.sealOldCopies(set,key).then(()=>o.sweep(shown)).catch(e=>console.warn('old copies',e));o.toast(decks.length===1?'덱을 잠갔어요.':'덱 '+say(decks.length)+'개를 잠갔어요.');return true}
 async function free(ids){const decks=ctx.state.decks.filter(d=>ids.includes(d.id)&&d.lock);if(!decks.length)return;const open=written(ids);if(open)return o.toast('‘'+open.name+'’에 저장하지 않은 편집이 있어요. 먼저 저장해 주세요.');
  if(!await openDecks(ids))return;if(!await o.ask('일반 덱으로 되돌릴까요?','<p>암호화가 풀려 카드와 사진이 다른 덱처럼 서버에 그대로 저장돼요.</p>',{ok:'되돌리기'}))return;await o.landed();
  if(!await turn(decks,'','사진 암호 푸는 중'))return o.toast('그대로 잠가 뒀어요.');const set=new Set(ids);await o.mutate(s=>{for(const d of s.decks)if(set.has(d.id))delete d.lock});o.toast('일반 덱으로 되돌렸어요.')}
 // the key leaves this device, and so does everything readable in memory: the page starts again
 async function lockNow(){const drafts=ctx.drafts.filter(d=>(d.workspace?.decks||[]).some(x=>x.lock)||(d.workspace?.cards||[]).some(c=>c.enc)||ctx.state.decks.some(x=>x.lock&&x.id===d.deckId));
  const live=drafts.filter(d=>!d.existing||ctx.unsavedDeck?.(d.deckId));if(!await o.ask('지금 잠글까요?',live.length?'<p>잠금 덱에 쓰던 내용 '+live.length+'건이 저장되지 않았어요. 잠그면 그 내용은 <b>버려져요</b>.</p>':'<p>이 기기에서 잠금 덱을 다시 열려면 비밀번호가 필요해요.</p>',{ok:live.length?'버리고 잠그기':'잠그기',danger:!!live.length}))return;
  await o.landed();if(drafts.length){ctx.drafts=ctx.drafts.filter(d=>!drafts.includes(d));await o.persistDrafts()}await vault.forget();o.reload()}
 async function change(){if(shut().length&&!await unlockAll())return;let next=null;const done=await form('잠금 비밀번호 바꾸기',field('vaultPass','지금 비밀번호','current-password')+field('vaultNew','새 비밀번호 ('+MIN+'자 이상)','new-password')+field('vaultAgain','한 번 더','new-password')+LOST,'바꾸기',async v=>{const bad=twice(v);if(bad)return bad;next=await vault.rekey(ctx.state,v('vaultPass'),v('vaultNew'));return next?true:'지금 비밀번호가 맞지 않아요.'});if(!done||!next)return;
  await o.mutate(s=>{for(const d of [...s.decks,...s.trash.flatMap(e=>(e.decks||[]).map(r=>r.item))])if(d?.lock&&next.has(d.lock.kid))d.lock=structuredClone(next.get(d.lock.kid))});o.toast('비밀번호를 바꿨어요. 다른 기기는 열려 있던 그대로예요.')}
 // the deck's own 자물쇠 button
 async function menu(id){const d=ctx.state.decks.find(x=>x.id===id);if(!d)return;if(!d.lock)return lock([id]);if(vault.shut(d)){if(await openDecks([id])){o.draw();o.toast('잠금 덱을 열었어요.')}return}
  let pick='';const opt=(k,ic,t,sub)=>'<button type="button" class="share-option" data-vault="'+k+'">'+icon(ic)+'<span><strong>'+t+'</strong><small>'+sub+'</small></span></button>';
  await o.ask('잠금 덱 · '+d.name,'<div class="share-options">'+opt('now','lock','지금 잠그기','이 기기에서 비밀번호를 다시 물어봐요 (모든 잠금 덱)')+opt('change','edit','비밀번호 바꾸기','모든 잠금 덱에 같이 적용돼요')+opt('free','lockOpen','일반 덱으로 되돌리기','이 덱의 암호화를 풀어요')+'</div>',{chooser:true,onOpen(){for(const b of document.querySelectorAll('[data-vault]'))b.onclick=()=>{pick=b.dataset.vault;b.closest('dialog').close('ok')}}});
  if(pick==='now')return lockNow();if(pick==='change')return change();if(pick==='free')return free([id])}
 function panel(){const n=lockedDecks().length;if(!n)return '';const closed=shut().length;return '<div class="panel vault-panel"><h2>잠금 덱</h2><p class="muted small">'+say(n)+'개 · '+(closed?'이 기기에서 잠겨 있어요. 비밀번호를 넣으면 열려요.':'이 기기에서 열려 있어요. 카드와 사진은 암호문으로만 저장돼요.')+'</p><div class="row" style="margin-top:12px">'+(closed?'<button data-action="vault-open">열기</button>':'<button data-action="vault-now">지금 잠그기</button><button data-action="vault-change">비밀번호 바꾸기</button>')+'</div></div>'}
 return{openDecks,unlockAll,getLock,lock,free,lockNow,change,menu,panel}
}
