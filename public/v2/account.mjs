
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
/* Hosting preview URLs never open the production account or migrate cloud data. */
export async function initAccount(ctx,hooks){
 const label=$('#syncStatus'),login=$('#login'),button=$('#sync');
 const status=t=>label.textContent=t;
 if(!HOSTS.has(location.hostname)){status('개발 미리보기 · 기기 내 저장');login.textContent='개발 미리보기';login.disabled=true;return}
 hooks.lock(true);let auth,authAPI,api,fs;
 try{
  const config=await fetch('/__/firebase/init.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Firebase 설정 오류');return r.json()});
  config.authDomain=location.hostname;const b='https://www.gstatic.com/firebasejs/11.10.0/';
  const [app,a,f]=await Promise.all([import(b+'firebase-app.js'),import(b+'firebase-auth.js'),import(b+'firebase-firestore.js')]);authAPI=a;api=f;const firebase=app.initializeApp(config);auth=a.getAuth(firebase);fs=f.getFirestore(firebase);await a.setPersistence(auth,a.browserLocalPersistence)
 }catch(e){status('Firebase 연결 실패 · 기기 저장 유지');login.disabled=true;hooks.lock(false);console.warn(e);return}
 let generation=0,active=null,timer=0,focusTimer=0;
 const enqueue=(a,fn)=>{const p=a.queue.catch(()=>{}).then(fn);a.queue=p;return p};
 const isActive=a=>active===a&&generation===a.generation;
 const saveRecord=(a,record)=>ctx.store(a.key,record);
 function schedule(a){if(!isActive(a)||a.conflict)return;clearTimeout(timer);timer=setTimeout(()=>run(a),12000)}
 function controller(a){
  return{persistLocal:(next,expected)=>enqueue(a,async()=>{if(!isActive(a)||ctx.locked||ctx.state!==expected)throw Error('자료가 변경되었습니다. 다시 시도하세요.');const r={...a.record,state:next,dirty:true,version:a.record.version+1};await saveRecord(a,r);a.record=r}),changed:()=>{if(isActive(a)){status(a.conflict?'동기화 충돌 · 기기 저장 유지':'기기에 저장됨 · 동기화 대기');schedule(a)}},run:()=>run(a)}
 }
 function run(a,{manual=false}={}){
  if(!a||!isActive(a)||a.conflict||!a.record)return Promise.resolve();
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
  }catch(e){if(!isActive(a))return;console.error(e);if(e.message==='SYNC_CONFLICT'){a.conflict=true;status('다른 기기에서 변경됨 · 이 기기 자료 보존')}else status('동기화 실패 · '+(e.message||e.code||'오류')+' · 기기 자료 보존') }
 }
 async function switchUser(user){
  // A repeated notification for the connected account must not relock or reset the UI.
  if(user&&active?.key==='v2:account:'+user.uid&&isActive(active)&&!ctx.locked)return;
  const g=++generation;clearTimeout(timer);hooks.lock(true);login.disabled=true;button.disabled=true;status('계정 연결 중');
  const previous=active;active=null;
  try{
   await hooks.flush();if(previous)await previous.queue.catch(()=>{});if(g!==generation)return;ctx.sync=null;
   if(!user){await hooks.setAccount('v2:guest',await ctx.read('v2:guest')||M.empty());login.textContent='Google 로그인';status('게스트 · 기기 내 저장');return}
   const key='v2:account:'+user.uid,remote=makeRemote(api,fs,user.uid),a={key,remote,generation:g,queue:Promise.resolve(),record:null,running:null,conflict:false};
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
   login.textContent='로그아웃';button.textContent='동기화';button.disabled=false;status(record.dirty?'기기에 저장됨 · 동기화 대기':'계정 연결 완료');
   hooks.lock(false);await run(a)
  }catch(e){if(g!==generation)return;console.error(e);status('계정 연결 중단 · '+e.message);login.textContent=user?'로그아웃':'Google 로그인';active=null;ctx.sync=null;hooks.lock(!!user);return}
  finally{if(g===generation){login.disabled=false;if(!user)hooks.lock(false);else if(active)hooks.lock(false)}}
 }
 login.onclick=async()=>{try{if(auth.currentUser){const a=active;if(a?.record?.dirty){await run(a);if(a.record.dirty&&!await ctx.confirm('동기화되지 않은 자료','이 기기에 저장된 변경사항을 유지한 채 로그아웃할까요?','로그아웃'))return}await authAPI.signOut(auth)}else if(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.standalone)await authAPI.signInWithRedirect(auth,new authAPI.GoogleAuthProvider());else await authAPI.signInWithPopup(auth,new authAPI.GoogleAuthProvider())}catch(e){status('로그인 실패 · '+(e.code||e.message))}};
 button.onclick=async()=>{const a=active;if(!a)return;if(!a.conflict){button.disabled=true;button.textContent='동기화 중…';status('클라우드 동기화 요청 중');try{await run(a,{manual:true})}finally{if(isActive(a)){button.textContent='동기화';button.disabled=false}}return}if(!await ctx.confirm('동기화 충돌 해결','이 기기의 변경사항을 별도 로컬 백업으로 보존한 뒤 서버 최신 자료를 불러올까요? 먼저 JSON 내보내기를 권장합니다.','서버 자료 불러오기'))return;try{hooks.lock(true);await hooks.flush();await enqueue(a,async()=>{if(!isActive(a))return;await ctx.store(a.key+':conflict:'+Date.now(),a.record);const remote=await a.remote.read();if(!remote.state)throw Error('서버 자료 없음');const next={state:remote.state,base:baseOnly(remote),dirty:false,version:a.record.version+1};await saveRecord(a,next);a.record=next;a.conflict=false;hooks.replaceRemote(remote.state);status('서버 자료 복원 완료 · 로컬 백업 보존')})}catch(e){status('복원 실패 · '+e.message)}finally{hooks.lock(false)}};
 authAPI.onAuthStateChanged(auth,switchUser,e=>status('계정 연결 실패 · '+e.message));authAPI.getRedirectResult(auth).catch(e=>status('로그인 오류 · '+e.message));window.addEventListener('online',()=>run(active));
 const resumeSync=()=>{clearTimeout(focusTimer);if(!document.hidden)focusTimer=setTimeout(()=>run(active),1800)};
 window.addEventListener('focus',resumeSync);document.addEventListener('visibilitychange',resumeSync);window.addEventListener('pageshow',resumeSync);setInterval(()=>run(active),120000)
}
