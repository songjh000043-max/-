
import * as M from './model.mjs';
import {makeRemote} from './remote.mjs';
import {$} from './library-ui.mjs';
const HOSTS=new Set(['daily-cards-8fe0b.web.app','daily-cards-8fe0b.firebaseapp.com']);
const baseOnly=b=>({kind:b.kind,revision:b.revision,manifest:b.manifest||null});
// A manual check can verify the server even when replacing the current UI would be unsafe.
export function remoteCheckDecision(record,head,version,canApply){
 if(record.version!==version||record.dirty)return 'pending';
 if(head.kind===record.base.kind&&head.revision===record.base.revision)return 'current';
 return canApply?'download':'deferred';
}
export function syncDirectionPlan(record,head){
 const same=head.kind===record.base.kind&&head.revision===record.base.revision;
 return {same,localDirty:!!record.dirty,conflict:!same&&!!record.dirty,
  pullNeedsConfirmation:!!record.dirty||!same,pushNeedsConfirmation:!same};
}
/* Hosting preview URLs never open the production account or migrate cloud data. */
export async function initAccount(ctx,hooks){
 const label=$('#syncStatus'),login=$('#login'),button=$('#sync');
 const status=t=>label.textContent=t;
 if(!HOSTS.has(location.hostname)){status('개발 미리보기 · 기기 내 저장');login.textContent='개발 미리보기';login.disabled=true;hooks.ready();hooks.lock(false);return}
 hooks.lock(true);let auth,authAPI,api,fs;
 try{
  const config=await fetch('/__/firebase/init.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Firebase 설정 오류');return r.json()});
  config.authDomain=location.hostname;const b='https://www.gstatic.com/firebasejs/11.10.0/';
  const [app,a,f]=await Promise.all([import(b+'firebase-app.js'),import(b+'firebase-auth.js'),import(b+'firebase-firestore.js')]);authAPI=a;api=f;const firebase=app.initializeApp(config);auth=a.getAuth(firebase);fs=f.getFirestore(firebase);await a.setPersistence(auth,a.browserLocalPersistence)
 }catch(e){status('Firebase 연결 실패 · 기기 저장 유지');login.disabled=true;hooks.bootError('계정 연결을 확인할 수 없습니다. 네트워크를 확인한 뒤 다시 연결하세요.');console.warn(e);return}
 let generation=0,active=null,timer=0,focusTimer=0;
 const enqueue=(a,fn)=>{const p=a.queue.catch(()=>{}).then(fn);a.queue=p;return p};
 const isActive=a=>active===a&&generation===a.generation;
 const saveRecord=(a,record)=>ctx.store(a.key,record);
 function schedule(a){if(!isActive(a)||a.conflict)return;clearTimeout(timer);timer=setTimeout(()=>run(a),12000)}
 function controller(a){
  return{persistLocal:(next,expected)=>enqueue(a,async()=>{if(!isActive(a)||ctx.locked||ctx.state!==expected)throw Error('자료가 변경되었습니다. 다시 시도하세요.');const r={...a.record,state:next,dirty:true,version:a.record.version+1};await saveRecord(a,r);a.record=r}),changed:()=>{if(isActive(a)){status(a.conflict?'동기화 충돌 · 기기 저장 유지':'기기에 저장됨 · 동기화 대기');schedule(a)}},run:()=>run(a)}
 }
 function run(a,{manual=false}={}){
  if(!a||!isActive(a)||a.conflict||a.manual||!a.record)return Promise.resolve();
  if(a.running)return manual?a.running.then(()=>run(a,{manual:true})):a.running;
  if(!navigator.onLine){if(manual)status('동기화 실패 · 오프라인 · 기기 자료 보존');return Promise.resolve()}
  const task=runOnce(a,manual).finally(()=>{if(a.running===task)a.running=null});
  a.running=task;return task
 }
 async function runOnce(a,manual){
  try{
   await a.queue.catch(()=>{});if(!isActive(a))return;let r=a.record;const v=r.version;
   if(r.dirty){
    status('클라우드 저장 중');
    let result=null,uploadedVersion=v;
    if(r.pending){const recovered=await a.remote.recover(r.pending);if(recovered){result=recovered;uploadedVersion=r.pending.version}}
    if(!result)result=await a.remote.write(r.state,r.base,{
      onProgress:({done,total})=>{if(isActive(a))status(done===total?'클라우드 저장 마무리 중':'클라우드 저장 중 · '+(done+1)+'/'+total+' 묶음')},
      onPrepared:async p=>{await enqueue(a,async()=>{if(!isActive(a))throw Error('계정이 변경되었습니다.');const latest=a.record,next={...latest,pending:{...p,version:v}};await saveRecord(a,next);a.record=next})}
    });
    await enqueue(a,async()=>{if(!isActive(a))return;const latest=a.record,next={...latest,base:baseOnly(result),dirty:latest.version!==uploadedVersion};delete next.pending;await saveRecord(a,next);a.record=next;status(next.dirty?'추가 변경 동기화 대기':'클라우드 저장 완료');if(next.dirty)schedule(a)})
   }else{
    const canApply=()=>!ctx.canApplyRemote||ctx.canApplyRemote({manual});
    if(!manual&&!canApply())return;
    status('클라우드 동기화 확인 중');
    const head=await a.remote.head();if(!isActive(a))return;
    const decision=remoteCheckDecision(a.record,head,v,canApply());
    if(decision==='current'){status('클라우드 동기화 완료');return}
    if(decision==='pending'){status('추가 변경 동기화 대기');schedule(a);return}
    if(decision==='deferred'){status('서버 변경사항 있음 · 작업을 마친 후 동기화');schedule(a);return}
    status('서버 자료 불러오는 중');
    const remote=await a.remote.read();if(!remote.state)throw Error('서버 자료 없음');
    await enqueue(a,async()=>{if(!isActive(a))return;if(a.record.version!==v||a.record.dirty){status('추가 변경 동기화 대기');schedule(a);return}if(!canApply()){status('서버 변경사항 있음 · 작업을 마친 후 동기화');schedule(a);return}const needs=remote.state.settings.sort!=='manual'||remote.state.decks.some(d=>d.star);const next={state:M.normalizeLibrary(structuredClone(remote.state)),base:baseOnly(remote),version:v+1,dirty:needs};await saveRecord(a,next);a.record=next;hooks.replaceRemote(next.state);status(next.dirty?'기기에 저장됨 · 동기화 대기':'클라우드 동기화 완료');if(next.dirty)schedule(a)})
   }
  }catch(e){if(!isActive(a))return;console.error(e);if(e.message==='SYNC_CONFLICT'){a.conflict=true;status('동기화 충돌 · 저장 방향을 선택하세요 (기기 자료 보존)')}else status('동기화 실패 · '+(e.message||e.code||'오류')+' · 기기 자료 보존') }
 }
 async function switchUser(user){
  // A repeated notification for the connected account must not relock or reset the UI.
  if(user&&active?.key==='v2:account:'+user.uid&&isActive(active)&&!ctx.locked)return;
  const g=++generation;clearTimeout(timer);hooks.lock(true);login.disabled=true;button.disabled=true;status('계정 연결 중');
  const previous=active;active=null;
  try{
   await hooks.flush();if(previous)await previous.queue.catch(()=>{});if(g!==generation)return;ctx.sync=null;
   if(!user){await hooks.setAccount('v2:guest',await ctx.read('v2:guest')||M.empty());login.textContent='Google 로그인';status('게스트 · 기기 내 저장');return}
   const key='v2:account:'+user.uid,remote=makeRemote(api,fs,user.uid),a={key,remote,generation:g,queue:Promise.resolve(),record:null,running:null,conflict:false,manual:false};
   let record=await ctx.read(key);const oldLocal=await ctx.read('account:'+user.uid);
   if(!record){
    const source=await remote.read();if(g!==generation)return;
    if(source.original!==null&&source.original!==undefined)await ctx.store('v2:legacy-original:'+user.uid,{payload:source.original,revision:source.revision});
    if(oldLocal)await ctx.store('v2:legacy-local-backup:'+user.uid,oldLocal);
    let initial=source.state||M.empty();
    if(oldLocal?.dirty){
     if(source.kind==='legacy'&&oldLocal.revision===source.revision&&oldLocal.state?.cards){initial=await M.migrateLegacy(oldLocal.state)}
     else{const proceed=await ctx.ask('기기 저장 자료 보호','<p>서버와 이 기기에 서로 다른 저장 기록이 있습니다. 기기 자료를 별도로 보존했습니다. JSON 백업을 저장한 뒤 서버의 최신 자료를 불러올 수 있습니다.</p><button type="button" id="migrationBackup">기기 자료 JSON 백업</button>',{ok:'서버 자료 불러오기',onOpen:()=>{$('#modalOK').disabled=true;$('#migrationBackup').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(oldLocal.state,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='daily-cards-local-recovery.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);$('#modalOK').disabled=false}},readValues:()=>true});$('#modalOK').disabled=false;if(g!==generation)return;if(!proceed)throw Error('기기 자료 보존을 위해 계정 연결을 중단했습니다.')}
    }
    record={state:initial,base:baseOnly(source),dirty:source.kind==='legacy',version:0};
    await saveRecord(a,record)
   }else{
    record.state=await M.migrateLegacy(record.state);
    if(oldLocal?.dirty)await ctx.store('v2:legacy-local-backup:'+user.uid,oldLocal)
   }
   if(g!==generation)return;
   if(record.state.settings.sort!=='manual'||record.state.decks.some(d=>d.star)){record={...record,state:M.normalizeLibrary(structuredClone(record.state)),dirty:true,version:record.version+1};await saveRecord(a,record)}
   a.record=record;active=a;ctx.sync=controller(a);await hooks.setAccount(key,record.state);
   login.textContent='로그아웃';button.textContent='동기화 메뉴';button.disabled=false;status(record.dirty?'기기에 저장됨 · 동기화 대기':'계정 연결 완료');
   hooks.lock(false);await run(a)
  }catch(e){if(g!==generation)return;console.error(e);status('계정 연결 중단 · '+e.message);login.textContent=user?'로그아웃':'Google 로그인';active=null;ctx.sync=null;hooks.bootError('계정 자료를 불러오지 못했습니다. 기존 자료는 변경하지 않았습니다.');hooks.lock(!!user);return}
  finally{if(g===generation){login.disabled=false;if(!user)hooks.lock(false);else if(active)hooks.lock(false)}}
 }
 login.onclick=async()=>{try{if(auth.currentUser){const a=active;if(a?.record?.dirty){await run(a);if(a.record.dirty&&!await ctx.confirm('동기화되지 않은 자료','이 기기에 저장된 변경사항을 유지한 채 로그아웃할까요?','로그아웃'))return}await authAPI.signOut(auth)}else if(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.standalone)await authAPI.signInWithRedirect(auth,new authAPI.GoogleAuthProvider());else await authAPI.signInWithPopup(auth,new authAPI.GoogleAuthProvider())}catch(e){status('로그인 실패 · '+(e.code||e.message))}};
 // Manual directions are explicit; never infer a destructive direction from a click.
 const summary=s=>s?'덱 '+s.decks.length+'개 · 카드 '+s.cards.length+'장 · 평가 '+Object.values(s.ratings||{}).filter(x=>x==='known'||x==='missed').length+'장':'저장된 자료 없음';
 function backupDownload(state,name){
  const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'})),link=document.createElement('a');
  link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000)
 }
 function chooseDirection(){
  let direction=null;
  return ctx.ask('동기화 방향 선택','<p class="small muted">서버는 컴퓨터와 휴대폰이 함께 사용하는 클라우드 저장소입니다. 이미 서버에 저장된 자료만 다른 기기에서 받을 수 있습니다.</p><div class="stack" style="margin-top:12px"><button type="button" class="primary" data-sync-direction="pull">↓ 서버에서 이 기기로 불러오기</button><p class="small muted">다른 기기에서 저장한 자료를 받습니다.</p><button type="button" data-sync-direction="push">↑ 이 기기에서 서버로 저장하기</button><p class="small muted">현재 기기의 저장된 덱과 학습 기록을 서버로 보냅니다.</p><button type="button" data-sync-direction="check">동기화 상태만 확인</button><p class="small muted">자료를 변경하지 않고 서버와 비교합니다.</p><button type="button" data-sync-direction="cancel">취소</button></div>',{chooser:true,readValues:()=>direction,onOpen:()=>{$('#modalBody').querySelectorAll('[data-sync-direction]').forEach(b=>b.onclick=()=>{direction=b.dataset.syncDirection;$('#modal').close(direction==='cancel'?'cancel':'ok')})}})
 }
 async function confirmDirection(direction,local,remote){
  const pull=direction==='pull',name=pull?'서버 → 이 기기':'이 기기 → 서버';
  const desc=pull?'이 기기의 저장된 덱과 학습 기록을 서버 자료로 교체합니다.':'서버의 덱과 학습 기록을 이 기기의 자료로 교체합니다. 다른 기기에도 이 변경이 반영될 수 있습니다.';
  return ctx.ask(name+' · 덮어쓰기 확인','<div class="stack"><p>'+desc+'</p><p><strong>이 기기</strong> · '+summary(local)+'</p><p><strong>서버</strong> · '+summary(remote)+'</p><p class="small muted">자동 병합이 아닙니다. 교체 전 양쪽 자료를 이 기기에 별도 백업합니다. 안전을 위해 JSON 파일도 내려받을 수 있습니다.</p><button type="button" id="syncBackupLocal">이 기기 자료 JSON 백업</button>'+(remote?'<button type="button" id="syncBackupServer">서버 자료 JSON 백업</button>':'')+'</div>',{ok:pull?'이 기기 자료 교체':'서버 자료 덮어쓰기',danger:true,onOpen:()=>{$('#syncBackupLocal').onclick=()=>backupDownload(local,'daily-cards-device-before-sync.json');const b=$('#syncBackupServer');if(b)b.onclick=()=>backupDownload(remote,'daily-cards-server-before-sync.json')}})
 }
 button.onclick=async()=>{
  const a=active;if(!a||a.manual||ctx.locked)return;
  a.manual=true;clearTimeout(timer);let locked=false;
  button.disabled=true;button.textContent='동기화 메뉴…';
  try{
   // Pause background sync while the user chooses. An already started transaction must finish.
   if(a.running)await a.running;
   if(!isActive(a))return;
   const direction=await chooseDirection();if(!direction||!isActive(a))return;
   if(!navigator.onLine){status('동기화 실패 · 오프라인 · 기기 자료 보존');return}
   button.textContent='확인 중…';status('서버 저장 상태 확인 중');
   if(direction==='check'){
    await a.queue.catch(()=>{});const h=await a.remote.head();if(!isActive(a))return;
    const p=syncDirectionPlan(a.record,h);
    status(p.conflict?'동기화 충돌 · 저장 방향을 선택하세요':p.localDirty?'이 기기 변경사항 있음 · 서버 저장 대기':p.same?'클라우드 동기화 완료':'서버에 새 자료 있음 · 이 기기로 불러오기');
    return
   }
   if(ctx.canApplyRemote&&!ctx.canApplyRemote({manual:true})){status('작성 또는 학습을 마친 후 동기화하세요 · 자료 보존');return}
   await hooks.flush();if(!isActive(a))return;
   if(ctx.canApplyRemote&&!ctx.canApplyRemote({manual:true})){status('현재 작업을 마친 후 다시 시도하세요 · 자료 보존');return}
   hooks.lock(true);locked=true;login.disabled=true;await a.queue.catch(()=>{});
   if(!isActive(a))return;
   const r=a.record,remote=await a.remote.read();if(!isActive(a))return;
   const plan=syncDirectionPlan(r,remote),pull=direction==='pull';
   if(pull&&!remote.state){status('서버에 불러올 자료 없음 · 이 기기 자료 보존');return}
   if(plan.same&&!r.dirty){a.conflict=false;status('클라우드 동기화 완료 · 변경 없음');return}
   if((pull?plan.pullNeedsConfirmation:plan.pushNeedsConfirmation)&&!await confirmDirection(direction,r.state,remote.state)){
    status('동기화 취소 · 기존 자료 보존');return
   }
   if(!isActive(a))return;
   // Keep complete snapshots before any explicit replacement; a failed backup aborts it.
   const backupKey=a.key+':direction-backup:'+Date.now();
   await ctx.store(backupKey,{direction,device:structuredClone(r),server:structuredClone(remote),createdAt:Date.now()});
   if(!isActive(a))return;
   if(pull){
    button.textContent='불러오는 중…';status('서버 → 이 기기 · 자료 불러오는 중');
    const latest=await a.remote.head();if(!isActive(a))return;
    if(latest.kind!==remote.kind||latest.revision!==remote.revision)throw Error('SYNC_CONFLICT');
    const state=M.normalizeLibrary(structuredClone(remote.state)),next={state,base:baseOnly(remote),version:r.version+1,dirty:false};
    await saveRecord(a,next);if(!isActive(a))return;a.record=next;a.conflict=false;hooks.replaceRemote(state);
    status('불러오기 완료 · 서버 → 이 기기 · 이전 자료 백업 보존')
   }else{
    button.textContent='저장 중…';status('이 기기 → 서버 · 자료 저장 중');
    // Revision checks in write prevent overwriting a server that changed after confirmation.
    const result=await a.remote.write(r.state,baseOnly(remote),{
     onProgress:({done,total})=>{if(isActive(a))status('이 기기 → 서버 · '+done+'/'+total+' 묶음 저장 중')},
     onPrepared:async p=>{if(!isActive(a))throw Error('계정이 변경되었습니다.');const pending={...r,pending:{...p,version:r.version}};await saveRecord(a,pending);a.record=pending}
    });
    if(!isActive(a))return;
    const next={state:r.state,base:baseOnly(result),version:r.version,dirty:false};
    await saveRecord(a,next);if(!isActive(a))return;a.record=next;a.conflict=false;status('서버 저장 완료 · 이 기기 → 서버')
   }
  }catch(e){if(isActive(a)){console.error(e);if(e.message==='SYNC_CONFLICT'){a.conflict=true;status('서버 자료가 다시 변경됨 · 방향을 다시 선택하세요')}else status('동기화 실패 · '+(e.message||'오류')+' · 기존 자료 보존')}}
  finally{a.manual=false;if(isActive(a)){if(locked){hooks.lock(false);login.disabled=false}button.textContent='동기화 메뉴';button.disabled=false;if(a.record.dirty&&!a.conflict)schedule(a)}}
 };
 authAPI.onAuthStateChanged(auth,switchUser,e=>{status('계정 연결 실패 · '+e.message);hooks.bootError('로그인 상태를 확인할 수 없습니다. 다시 연결하세요.')});authAPI.getRedirectResult(auth).catch(e=>status('로그인 오류 · '+e.message));window.addEventListener('online',()=>run(active));
 const resumeSync=()=>{clearTimeout(focusTimer);if(!document.hidden)focusTimer=setTimeout(()=>run(active),1800)};
 window.addEventListener('focus',resumeSync);document.addEventListener('visibilitychange',resumeSync);window.addEventListener('pageshow',resumeSync);setInterval(()=>run(active),120000)
}
