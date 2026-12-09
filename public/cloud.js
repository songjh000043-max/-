(async()=>{
 const label=document.querySelector('#cloudStatus'), login=document.querySelector('#cloudLogin'), sync=document.querySelector('#cloudSync');
 const app=window.dailyCloud; let auth,fs,api,authAPI,account=null,meta={revision:0,dirty:false},running=false,timer,ready=false,conflict=false,generation=0,changes=0;
 const status=t=>{label.textContent=t};
 const fail=e=>{console.error(e);status('동기화 실패 · '+(e.code||e.message||'오류'));};
 const persist=()=>app.store('account:'+account,{state:app.snapshot(),revision:meta.revision,dirty:meta.dirty});
 const schedule=()=>{clearTimeout(timer);timer=setTimeout(()=>run(),12000)};
 app.onChange=()=>{if(!account||!ready)return;changes++;meta.dirty=true;persist().catch(fail);if(!conflict){status('기기에 저장됨 · 동기화 대기');schedule()}};
 async function run(){
  if(!ready||!account||running||conflict||!navigator.onLine)return;
  running=true; const g=generation, id=account, ref=api.doc(fs,'users',id,'private','study'), n=changes;
  try{
   if(meta.dirty){
    const payload=JSON.stringify(app.snapshot());
    if(new TextEncoder().encode(payload).length>=850000)throw Error('클라우드 저장 한도 초과 · JSON 백업 필요');
    const base=meta.revision;
    const revision=await api.runTransaction(fs,async tx=>{const remote=await tx.get(ref);const rev=remote.exists()?remote.data().revision:0;if(rev!==base)throw Error('SYNC_CONFLICT');tx.set(ref,{payload,revision:rev+1});return rev+1});
    if(g!==generation)return;
    meta.revision=revision;meta.dirty=changes!==n;await persist();status(meta.dirty?'추가 변경 동기화 대기':'클라우드 저장 완료');if(meta.dirty)schedule();
   }else{
    const remote=await api.getDocFromServer(ref);if(g!==generation)return;
    if(changes!==n||meta.dirty){schedule();return}
    if(remote.exists()&&remote.data().revision!==meta.revision){const d=remote.data();app.replace(JSON.parse(d.payload));meta.revision=d.revision;await persist()}
    status('클라우드 동기화 완료');
   }
  }catch(e){if(g!==generation)return;if(e.message==='SYNC_CONFLICT'){conflict=true;status('다른 기기에서 변경됨 · 동기화 버튼으로 해결')}else fail(e)}finally{running=false;}
 }
 async function switchUser(user){
  generation++;ready=false;clearTimeout(timer);account=null;conflict=false;changes=0;login.disabled=true;sync.disabled=true;app.lock(true);
  try{
   if(!user){app.replace(await app.read('state')||app.defaults());app.key('state');login.textContent='Google 로그인';status('게스트 · 기기 내 저장');return}
   account=user.uid;const local=await app.read('account:'+account);meta={revision:local?.revision||0,dirty:local?.dirty||false};app.key(null);app.replace(local?.state||app.defaults());login.textContent='로그아웃';status((user.displayName||user.email||'Google 계정')+' · 연결 중');
   if(!local){const ref=api.doc(fs,'users',account,'private','study');const remote=await api.getDocFromServer(ref);if(remote.exists()){app.replace(JSON.parse(remote.data().payload));meta.revision=remote.data().revision;}else{meta.dirty=true}await persist()}
   ready=true;sync.disabled=false;await run();
  }catch(e){fail(e);if(user){status('계정 데이터를 불러오지 못함 · 재접속 필요');ready=false;app.key(null);}}finally{login.disabled=false;app.lock(!!user&&!ready)}
 }
 login.onclick=async()=>{try{if(auth.currentUser){if(meta.dirty){await run();if(meta.dirty&&!confirm('이 기기에 아직 동기화되지 않은 변경이 있습니다. 로그아웃할까요?'))return;}await authAPI.signOut(auth)}else{if(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.standalone){await authAPI.signInWithRedirect(auth,new authAPI.GoogleAuthProvider())}else await authAPI.signInWithPopup(auth,new authAPI.GoogleAuthProvider())}}catch(e){fail(e)}};
 sync.onclick=async()=>{if(!conflict){await run();return}if(!confirm('동기화 충돌: 서버의 최신 기록으로 이 기기 데이터를 교체할까요? 먼저 설정에서 JSON 백업을 권장합니다. 취소하면 로컬 기록을 유지합니다.'))return;try{app.lock(true);const ref=api.doc(fs,'users',account,'private','study');const d=await api.getDocFromServer(ref);app.replace(d.exists()?JSON.parse(d.data().payload):app.defaults());meta={revision:d.exists()?d.data().revision:0,dirty:false};await persist();conflict=false;status('서버 기록 복원 완료')}catch(e){fail(e)}finally{app.lock(false)}};
 try{
  const response=await fetch('/__/firebase/init.json',{cache:'no-store'});if(!response.ok)throw Error('Firebase Hosting 배포 필요');const config=await response.json();if(!config.apiKey||!config.projectId)throw Error('Firebase 설정 필요');
  if(location.hostname.endsWith('.web.app')||location.hostname.endsWith('.firebaseapp.com'))config.authDomain=location.hostname;
  const base='https://www.gstatic.com/firebasejs/11.10.0/';const [appAPI,a,f]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);authAPI=a;api=f;const firebase=appAPI.initializeApp(config);auth=a.getAuth(firebase);fs=f.getFirestore(firebase);await a.setPersistence(auth,a.browserLocalPersistence);a.onAuthStateChanged(auth,switchUser,fail);a.getRedirectResult(auth).catch(fail);window.addEventListener('online',()=>run());window.addEventListener('focus',()=>run());setInterval(()=>run(),60000);
 }catch(e){status('게스트 모드 · Firebase 연결 필요');login.disabled=true;console.warn(e)}
})();