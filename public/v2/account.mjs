
import {makeShared} from './shared.mjs';
// Firestore free plan daily quota (resets at midnight US Pacific = 17:00 KST, 16:00 in US summer time). Saves stay on this device.
export const quotaHit=e=>/quota|resource.exhausted|\b429\b/i.test(String(e?.code)+' '+String(e?.message));
export const QUOTA_PAUSE=15*60e3;
export const QUOTA_STATUS='오늘 무료 사용량을 다 써서 클라우드 저장이 멈췄어요 · 오후 5시쯤 자동으로 다시 저장돼요 · 기기 자료 보존';
// the server's own words tell the day's use from a full store (1GiB): only the second does not mend itself at five
export const quotaText=e=>/storage|bytes|disk|1 ?gib/i.test(String(e?.message))?'무료 저장 공간이 꽉 찬 것 같아요 · 쓰지 않는 사진과 휴지통을 비워 주세요 · 기기 자료 보존':QUOTA_STATUS;
// While the free use is spent nothing asks the server by itself (2026-12-28: every tab that was looked at, every two minutes, every answer … asked again and was refused).
// hold: {until, start(e), over()}; one timer ends it, or the person who presses a button.
export function quotaHold({pause=QUOTA_PAUSE,onEnd=()=>{},onChange=()=>{},now=()=>Date.now()}={}){let until=0,t=0,error=null;const set=v=>{until=v;onChange(v)};
 return{get on(){return now()<until},get until(){return until},get error(){return error},start(e){error=e;set(now()+pause);clearTimeout(t);t=setTimeout(()=>{t=0;set(0);error=null;onEnd()},pause);t?.unref?.()},over(){clearTimeout(t);t=0;error=null;if(until)set(0)}}}
// 기존 사진 자동 이관 (2026-12-29): the wait before it starts and between lots, how often a dropped line is tried again, and what one device takes a day at most (UTC) by itself —
// photos read from Firestore, and (not the admin, who has no limit) photos sent. The Worker takes 2,000 a day and 200MB of one person: part of both is left for photos put in today,
// which would otherwise stay on this device alone (S-032).
export const AUTO_MOVE={wait:5000,gap:800,again:[5000,20000],reads:1500,puts:1700,room:160e6};
const MOVE_DAY='dc-photo-move-day';let moveMem=null;
// reads: this device's · puts: this account's from this device · full: no more room is to be taken by old photos
export function moveDay({admin=false,used=0,who=''}={}){let over=false;const today=()=>Math.floor(Date.now()/864e5),ok=v=>v&&v.day===today()&&v.reads>=0&&v.puts&&typeof v.puts==='object',sent=()=>get().puts[who]||0,
 full=()=>!admin&&(over||AUTO_MOVE.room-used<AUTO_MOVE.room/100),
 get=()=>{let v=null;try{v=JSON.parse(localStorage.getItem(MOVE_DAY))}catch{}v??=moveMem;return ok(v)?v:{day:today(),reads:0,puts:{}}},put=v=>{moveMem=v;try{localStorage.setItem(MOVE_DAY,JSON.stringify(v))}catch{}};
 return{full,reads:()=>Math.max(0,AUTO_MOVE.reads-get().reads),read(n){if(n)put({...get(),reads:get().reads+n})},puts:()=>admin?Infinity:full()?0:Math.max(0,AUTO_MOVE.puts-sent()),
  room(size){if(admin)return true;if(sent()>=AUTO_MOVE.puts)return false;if(used+size>AUTO_MOVE.room){over=true;return false}used+=size;put({...get(),puts:{...get().puts,[who]:sent()+1}});return true}}}
import * as M from './model.mjs';
import {makeRemote} from './remote.mjs';
import {toMove,sharedOnly,waitingHere,sameParts} from './storage.mjs';
import {makeR2,nextOld,carryOld} from './r2.mjs';
import {R2_URL} from './r2-config.mjs';
import {makeGameCloud} from './game-cloud.mjs';
import {backupFile} from './storage.mjs';
import {photos} from './photos.mjs';
import {makeReader} from './fast-read.mjs';
import {makeSeat,deviceName} from './seat.mjs';
import {deviceId} from './points.mjs';
import {$,esc} from './library-ui.mjs';
const HOSTS=new Set(['f-flash.web.app','f-flash.firebaseapp.com','daily-cards-8fe0b.web.app','daily-cards-8fe0b.firebaseapp.com']);
const baseOnly=b=>({kind:b.kind,revision:b.revision,manifest:b.manifest||null});
// A manual check can verify the server even when replacing the current UI would be unsafe.
export const syncReadyStatus=record=>record.dirty?'기기 저장 완료 · 서버 저장 대기':'서버 저장 상태 확인 중';
export const SYNCED_STATUS='저장 완료',HELD_STATUS='사진 한도를 넘어 일부 사진은 이 기기에만 보관됐어요 · 공부 기록은 정상 저장됩니다';
// Boot retries (auto or 다시 시도) reuse the download / merge still under way instead of starting another one beside it — two or three
// copies downloading at once made the % bar jump up and down and the slow phone fail for good (user 2026-12-20). A failed job is dropped
// so the next try starts fresh; a finished one is kept so the next try takes it at once.
export function sharedJob(){let key=null,job=null;return(k,make)=>{if(job&&key===k)return job;key=k;const mine=job=Promise.resolve().then(make);mine.catch(()=>{if(job===mine){job=null;key=null}});return mine}}
// The boot screen's % never goes back during one load (a retry's 'checking again · 2%' no longer drops the bar).
export function climbing(){let top=0;return{at:x=>(top=Math.max(top,x)),reset:()=>{top=0}}}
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
// A dismissed conflict is never silently overwritten or repeatedly prompted.
export function conflictPromptDecision({conflict,prompted,manual,running,online,canApply}){return !conflict||prompted?'none':!online?'offline':manual||running||!canApply?'defer':'prompt'}
export function confirmPull(ctx,{automatic=false}={}){
 return ctx.ask(automatic?'서버에 변경사항이 있습니다':'서버 자료를 불러올까요?','<p>서버 자료를 불러올까요? 현재 기기의 덱과 학습 기록이 서버 자료로 교체됩니다.</p>',{ok:'불러오기',cancel:'현재 자료 유지'})
}
// The live snapshot is always selectable, even before its first archive exists.
export function historyChoices(remote,entries=[]){
 const latest={revision:remote.revision,savedAt:null,decks:remote.state?.decks?.length||0,cards:remote.state?.cards?.length||0,latest:true};
 const valid=entries.filter(x=>Number.isSafeInteger(x.revision)&&x.revision>0&&x.revision<=remote.revision);
 const current=remote.kind==='v2'?valid.find(x=>x.revision===remote.revision):null;
 const previous=remote.kind==='v2'?[...new Map(valid.filter(x=>x.revision<remote.revision).map(x=>[x.revision,x])).values()].sort((a,b)=>b.revision-a.revision):[];
 return [{...latest,savedAt:current?.savedAt??(Number.isFinite(remote.manifest?.savedAt)?remote.manifest.savedAt:null)},...previous.map(x=>({...x,latest:false}))]
}
export function historyRows(entries){return entries.map(x=>'<label class="history-version"><input type="radio" name="historyVersion" value="'+(x.latest?'latest':x.revision)+'" '+(x.latest?'checked':'')+'><span><strong>'+esc(x.savedAt?new Date(x.savedAt).toLocaleString('ko-KR',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'저장 시각 미상')+(x.latest?' <small class="history-latest">최신 저장본</small>':'')+'</strong><span class="small muted">버전 '+x.revision+' · 덱 '+x.decks+'개 · 카드 '+x.cards+'장</span></span></label>').join('')}
/* Hosting preview URLs never open the production account or migrate cloud data. */
export async function initAccount(ctx,hooks){
 // a working copy whose photos are shared, not copied (2026-12-24: a 471MB library copied whole here was one of the iPhone reload loops)
 const copyLib=s=>ctx.cloneState?ctx.cloneState(s):structuredClone(s);
 const label=$('#syncStatus'),login=$('#login'),pushButton=$('#syncPush'),pullButton=$('#syncPull');
 // Sidebar: 클라우드에 저장 (push now) / 이전 기록 불러오기 (pick a saved version) — the latest server copy is fetched automatically while the app loads.
 const SVG=d=>'<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';
 const ICON_PUSH=SVG('<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 9.5"/><path d="M12 20v-8M9 14.5l3-3 3 3"/>'),ICON_DONE=SVG('<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 9.5"/><path d="M9 14l2.2 2.2L15.5 12"/>'),ICON_HISTORY=SVG('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 4v4.5h4.5"/><path d="M12 7.5V12l3 2"/>');
 // 클라우드에 저장 stays pressed-in (disabled, '저장됨') while the server already has everything; any change wakes it up (user 2026-12-12).
 let lock=true,saved=false,busyNow='';
 const paintPush=()=>{pushButton.disabled=lock||saved&&!busyNow;pushButton.classList.toggle('is-saved',saved&&!busyNow);pushButton.title=saved&&!busyNow?'클라우드에 모두 저장돼 있어요':'';pushButton.innerHTML=(saved&&!busyNow?ICON_DONE:ICON_PUSH)+'<span>'+(busyNow==='push'?'저장 중…':saved?'클라우드에 저장됨':'클라우드에 저장')+'</span>'};
 const controls=(disabled,busy='')=>{lock=disabled;busyNow=busy;pullButton.disabled=disabled;paintPush();pullButton.innerHTML=ICON_HISTORY+'<span>'+(busy==='pull'?'불러오는 중…':'이전 기록 불러오기')+'</span>'};
 const bootBox=()=>hooks.bootBox?.()||document.querySelector('#main .boot-state');
 const bootNote=t=>{const p=bootBox()?.querySelector(':scope>p');if(p)p.textContent=t};
 // One bar from 0 to 100 % for the whole load (2026-12-19 사용자 '처음 들어갈 때 불러오는 걸 %로, 0에서 100%까지'): the boot screen
 // gets a progress bar, and the sidebar line shows the same number.
 const bootBar=pct=>{const box=bootBox();if(!box)return;let bar=box.querySelector('.boot-bar');
  if(!bar){box.querySelector('.boot-spinner')?.remove();box.insertAdjacentHTML('beforeend','<div class="boot-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div><b class="boot-pct">0%</b>');bar=box.querySelector('.boot-bar')}
  bar.firstChild.style.width=pct+'%';bar.setAttribute('aria-valuenow',pct);box.querySelector('.boot-pct').textContent=pct+'%'};
 // a page thrown away in the middle of the download starts its bar where it was: the pieces are still here (remote.mjs bring)
 const BOOT_AT='dc-boot-at',bootFrom=()=>{try{const [t,p]=JSON.parse(sessionStorage.getItem(BOOT_AT))||[];return Date.now()-t<10*60e3?Math.min(90,p||0):0}catch{return 0}};
 const bootTop=climbing(),step=(label,pct,{boot}={})=>{pct=Math.max(0,Math.min(100,Math.round(pct)));if(bootBox()){pct=bootTop.at(pct);if(pct%2===0)try{sessionStorage.setItem(BOOT_AT,JSON.stringify([Date.now(),pct]))}catch{}}status(label+' · '+pct+'%');if(boot)bootNote(boot);bootBar(pct)};
 let beat=Date.now();const status=t=>{beat=Date.now();label.textContent=t;label.dataset.tone=/충돌|실패|중단|오프라인/.test(t)?'warning':/대기|확인 중|변경사항/.test(t)?'neutral':/완료/.test(t)?'success':'neutral';const was=saved;saved=t===SYNCED_STATUS||t===HELD_STATUS||t==='다른 기기 기록과 합쳐 저장 완료';if(was!==saved)paintPush()};
 controls(true);
 if(!HOSTS.has(location.hostname)){status('개발 미리보기 · 기기 내 저장');login.textContent='개발 미리보기';login.disabled=true;hooks.ready();hooks.lock(false);return}
 hooks.lock(true);let auth,authAPI,api,fs;
 try{
  // the project's settings never change: the copy on this device is used at once (2026-12-25 '속도가 1순위'), and renewed behind it
  const CONFIG='dc-firebase-config',fresh=fetch('/__/firebase/init.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Firebase 설정 오류');return r.json()}).then(c=>{try{localStorage.setItem(CONFIG,JSON.stringify(c))}catch{}return c});fresh.catch(()=>{});
  let config=null;try{config=JSON.parse(localStorage.getItem(CONFIG))}catch{}if(!config?.apiKey||!config.projectId)config=await fresh;
  config.authDomain=location.hostname;const b='https://www.gstatic.com/firebasejs/11.10.0/';
  const [app,a,f]=await Promise.all([import(b+'firebase-app.js'),import(b+'firebase-auth.js'),import(b+'firebase-firestore.js')]);authAPI=a;const firebase=app.initializeApp(config);
  // getAuth() makes a phone (only a phone) wait for Google's sign-in window page — another site's scripts and an iframe — before it says who is signed in, every time
  // the site is opened: seconds, or up to a minute on a bad line. It is asked for only when someone signs in (signInTools). The sign-in is kept in the same place as before.
  auth=a.initializeAuth(firebase,{persistence:[a.browserLocalPersistence]});fs=f.getFirestore(firebase);
  const quick=makeReader({project:config.projectId,token:force=>auth.currentUser?.getIdToken(force)}),shape=v=>({exists:()=>v!==null,data:()=>v});const WORKS='dc-fast-read';let proven=false;try{proven=!!localStorage.getItem(WORKS)}catch{} // it has worked on this device before: when it fails now it is the line, not the way of asking
  const ask=async(ref,mask,slow,o)=>{try{const v=await quick.get(ref.path,mask,o);if(!proven){proven=true;try{localStorage.setItem(WORKS,'1')}catch{}}return shape(v)}catch(e){if(quotaHit(e)||e.code==='unavailable'&&(proven||e.message==='offline'))throw e;console.warn('quick read → SDK',e.message);return slow()}};
  api={...f,getDocFromServer:(ref,o)=>ask(ref,null,()=>f.getDocFromServer(ref),o),getFields:(ref,mask)=>ask(ref,mask,()=>f.getDocFromServer(ref))}
 }catch(e){status('Firebase 연결 실패 · 기기 저장 유지');login.disabled=true;hooks.bootError('계정 연결을 확인할 수 없습니다. 네트워크를 확인한 뒤 다시 연결하세요.');console.warn(e);return}
 let generation=0,active=null,timer=0,focusTimer=0,opening='',leavingNow=false;
 const enqueue=(a,fn)=>{const p=a.queue.catch(()=>{}).then(fn);a.queue=p;return p};
 const isActive=a=>active===a&&generation===a.generation;
 const saveRecord=(a,record)=>ctx.store(a.key,record);
 // A dropped connection (phone woke up, tab came back, Wi-Fi switch) is not a real failure: the data is safe on this device.
 // Retry on its own with growing waits; from the 2nd try restart Firestore's connection, which can stay stuck "offline" on iOS after sleep.
 const transient=e=>e?.code==='unavailable'||/offline|network|failed to fetch|unavailable|deadline/i.test(String(e?.message||e));
 let retryN=0,retryTimer=0;
 // Quota used up: say so plainly and try again every 15 minutes (the device copy is kept and marked unsaved meanwhile).
 const quota=quotaHold({onChange:v=>{ctx.quotaUntil=v},onEnd:()=>run(active)});
 function quotaWait(a,e){a.failed=e;clearTimeout(retryTimer);clearTimeout(timer);status(quotaText(e));if(!quota.on)ctx.noteFault?.(e);quota.start(e)}
 function retrySoon(a){clearTimeout(retryTimer);retryN++;const wait=[3000,8000,20000,45000][Math.min(retryN-1,3)];status('연결 다시 잇는 중 · 기기에 안전하게 저장됨 · '+Math.round(wait/1000)+'초 뒤 자동 재시도');
  retryTimer=setTimeout(async()=>{if(!isActive(a))return;if(retryN>=2){try{await api.disableNetwork(fs);await api.enableNetwork(fs)}catch(e){console.warn(e)}}run(a)},wait)}
 function schedule(a){if(!isActive(a)||a.out||quota.on)return;if(a.conflict){queueConflictPrompt(a);return}clearTimeout(timer);timer=setTimeout(()=>run(a),4000)}
 function controller(a){
  return{persistLocal:(next,expected,{mirror=false}={})=>enqueue(a,async()=>{if(!isActive(a)||ctx.locked||ctx.state!==expected)throw Error('자료가 변경되었습니다. 다시 시도하세요.');const r=mirror?{...a.record,state:next}:{...a.record,state:next,dirty:true,version:a.record.version+1}; /* mirror: only the 공유 드라이브's copy was renewed — every device makes its own, so it goes up with the next real change */await saveRecord(a,r);a.record=r}),changed:()=>{if(isActive(a)){status(a.conflict?'동기화 충돌 · 기기 저장 유지':quota.on?quotaText(quota.error):'기기 저장 완료 · 서버 저장 대기');schedule(a)}},run:()=>run(a),photosLeft:()=>a.r2?toMove(a.record?.base?.manifest):null,photoWaits:k=>!!a.r2&&a.record?.base?.manifest?.media?.[k]?.length===0,photosHeld:()=>a.r2?waitingHere(a.record?.state,a.record?.base?.manifest,photos.here).length:0,movePhotos:o=>alone(a,()=>movePhotos(a,o)),moveAll:()=>moveAll(a),movePause:()=>{const m=mover(a);m.paused=m.stop=true;clearTimeout(m.timer);m.timer=0;ctx.onPhotoMove?.()},moveState:()=>({...mover(a),shared:sharedLeft()?.keys.length||0}),takeSeat:()=>a.seat?.claim()}
 }
 // 기존 사진 R2로 옮기기 (2026-12-28): in lots. Each lot is put into R2, looked for there once more (r2.mjs carryOld), and only then named by one ordinary save (encode moved) — stopped, closed or cut off at
 // any moment, what was moved stays moved and the rest is where it was. The old pieces stay until no kept save names them (remote.mjs pruneHistory). → {moved, left, stopped, rest?}
 // day (moveDay): by itself, in the background — within today's share, and by the ordinary save: it never ends the pause after the day's free use nor a limit's (manual would do both).
 async function movePhotos(a,{onProgress=()=>{},go=()=>true,lot=300,gap=0,day=null,kept=new Set(),...how}={}){
  const left=()=>toMove(a.record?.base?.manifest),on=()=>isActive(a)&&!a.out&&go(),start=left().keys.length,here=k=>a.record.state.media[k];let moved=0;
  const end=(stopped,o)=>({moved,left:left().keys.length,stopped,...o}),tell=(n=0)=>{const l=left();onProgress({done:Math.min(start,Math.max(0,start-l.keys.length)+n),total:start,pieces:l.pieces})};
  const refuse=e=>{if(day)a.r2.refused(e.key,e);return e}; // by itself: the saves that follow need not ask again either
  if(!a.r2)return end(false);if(day)await photos.ready;tell();
  for(;;){if(!on())return left().keys.length?end(true):end(false);const base=a.record?.base?.manifest,{keys,rest}=nextOld(left().keys.filter(k=>!kept.has(k)&&here(k)),{photos,lot,day});if(!keys.length)return end(false,rest&&{rest});
   // an old copy of a photo only the 공유 드라이브 uses is let go by the save itself (encode mirror): not sent
   const only=sharedOnly(a.record.state),free=new Set(keys.filter(k=>only.has(k)&&photos.mirrored(k,{cold:typeof here(k)?.data!=='string',known:base.media[k]}))),mine=keys.filter(k=>!free.has(k)),map=new Map(a.moved||[]);
   const {full,enough,stopped}=await carryOld({r2:a.r2,scope:'mine',photos,keys:mine,media:base.media,map,kept,day,here,on,tell,...how});if(stopped)return end(true);
   if(!free.size&&!keys.some(k=>map.has(k))){if(full)throw refuse(full);if(enough)return end(false,{rest:true});if(mine.every(k=>kept.has(k)||!here(k)))continue;throw Error('사진 저장소에 올린 사진을 다시 찾지 못했어요.')}
   // version+1: a save that is under way right now does not count as this one
   a.moved=map;a.failed=null;await enqueue(a,async()=>{if(!isActive(a))return;const r={...a.record,dirty:true,version:a.record.version+1};await saveRecord(a,r);a.record=r});
   const named=()=>{const l=new Set(left().keys);return![...map.keys()].some(k=>l.has(k)&&here(k))&&![...free].some(k=>l.has(k)&&here(k))};
   if(day)for(let n=0;n<3&&on()&&!a.failed&&!(n&&named());n++)await run(a);else await run(a,{manual:true}); /* the first may be a save that was under way already */
   if(!isActive(a))return end(true);const now=new Set(left().keys),done=keys.filter(k=>!now.has(k)).length;if(!done||day&&!named()){if(a.failed)throw a.failed;if(!on())return end(true);throw Object.assign(Error('저장하지 못했어요.'),{code:'unavailable'})}a.moved=null;moved+=done;tell();await photos.giveBack(keys);if(full)throw refuse(full);if(enough)return end(false,{rest:true});if(gap)await new Promise(r=>setTimeout(r,gap))}
 }
 // ── 접속하면 저절로 (2026-12-29 사용자: 버튼 없이 뒤에서): the photos still in the old place go to R2 a few seconds after the page is ready, then — for the admin — those of the 공유 드라이브.
 // Nothing is locked and nothing is said; 설정 › 사진 shows it (ctx.onPhotoMove). It stops with the page out of sight, another device saving, no internet, 데이터 절약, the free use spent, a limit.
 const PHONE=typeof matchMedia==='function'&&matchMedia('(hover:none)').matches;
 const mover=a=>a.mover??={on:'',auto:false,done:0,total:0,pieces:0,stop:false,paused:false,off:false,full:false,rest:false,finished:false,until:0,faults:0,timer:0,mine:0,drive:0,kept:{mine:new Set(),drive:new Set()}};
 const alone=async(a,fn)=>{while(a.moving)await a.moving.catch(()=>{});const p=fn().finally(()=>{if(a.moving===p)a.moving=null});a.moving=p;return p}; // by hand and by itself never at the same time
 const sharedLeft=()=>{const d=ctx.sharedDrive;return d?.isAdmin&&d.photosLeft?d.photosLeft():toMove(null)}; // null: the drive was not looked at yet
 // is there one that could go now? Not those that cannot go at all, nor — today's share being used up — those not on this device
 const canGo=(l,m,on)=>{if(!l)return true;const far=moveDay().reads()>0;return l.keys.some(k=>!m.kept[on].has(k)&&(far||photos.here(k)))};
 const mayMove=a=>{const m=mover(a);return isActive(a)&&!!a.r2&&!a.r2.held&&!a.out&&!a.manual&&!a.conflict&&!quota.on&&!ctx.sandbox&&!m.paused&&!m.off&&Date.now()>=m.until&&navigator.onLine!==false&&!navigator.connection?.saveData&&!globalThis.document?.hidden};
 // asked for whenever something may have changed (opened, saved, seen again, online again): at most one waits
 function moveSoon(a,ms=AUTO_MOVE.wait){if(!a?.r2)return;const m=mover(a);if(m.timer||m.paused||m.off)return;m.timer=setTimeout(()=>{m.timer=0;if(a.moving||!mayMove(a))return;if(canGo(toMove(a.record?.base?.manifest),m,'mine')||canGo(sharedLeft(),m,'drive'))moveAll(a,{auto:true})},ms);m.timer?.unref?.()}
 // both, one after the other. By hand (지금 이어서 옮기기): 300 at a time, without today's share, and what goes wrong is thrown
 async function moveAll(a,{auto=false}={}){const m=mover(a);if(!auto){m.paused=m.off=false;m.until=m.faults=0;clearTimeout(m.timer);m.timer=0}
  return alone(a,async()=>{const drive=ctx.sharedDrive,sum=()=>m.mine+m.drive,was=sum(),out={moved:0,left:0,stopped:false};let next=0;Object.assign(m,{auto,stop:false,finished:false,full:false,rest:false});
   const day=auto?moveDay({who:a.key,admin:!!drive?.isAdmin,used:Object.values(a.record?.base?.manifest?.media||{}).flat().reduce((n,r)=>n+(r.r2===1?r.size:0),0)}):null,go=()=>!m.stop&&(auto?mayMove(a):isActive(a)&&!a.out);
   const how=auto?{day,gap:AUTO_MOVE.gap,calm:ctx.calm&&(()=>ctx.calm(600,true)),...(PHONE?{lot:40,lanes:2,batch:10}:{lot:150,lanes:4})}:{};
   const step=async(on,fn,left)=>{const before=m[on];Object.assign(m,{on,done:before,total:before+(left()?.keys.length||0),pieces:left()?.pieces||0});ctx.onPhotoMove?.();
    try{const r=await fn({...how,go,kept:auto?m.kept[on]:undefined,onProgress:o=>{Object.assign(m,{done:before+o.done,total:before+o.total,pieces:o.pieces});ctx.onPhotoMove?.()}});out.moved+=r.moved;out.left+=r.left;out.stopped||=r.stopped;m.rest||=!!r.rest;return r}finally{m[on]=Math.max(before,m.total-(left()?.keys.length??m.total))}};
   try{await step('mine',o=>movePhotos(a,o),()=>toMove(a.record?.base?.manifest));
    if(!out.stopped&&go()&&drive?.isAdmin&&drive===ctx.sharedDrive&&(auto?canGo(sharedLeft(),m,'drive'):sharedLeft()?.keys.length!==0)){const r=await step('drive',o=>drive.movePhotos(o),sharedLeft);if(r.conflict)next=again(m)}
    if(day?.full()&&toMove(a.record?.base?.manifest).keys.length)m.off=m.full=true;m.finished=!out.left&&!out.stopped&&sum()>0}
   catch(e){if(!auto)throw e;console.warn('move photos',e?.message||e);if(sum()>was)m.faults=0;
    if(quotaHit(e))m.until=Date.now()+QUOTA_PAUSE;else if(e?.limit)m.off=e.limit!=='DAILY_UPLOAD_LIMIT'; /* the day's count: a.r2.held until tomorrow */else if(!isActive(a)||a.conflict||a.out);else if(transient(e)){if(navigator.onLine!==false)next=again(m)}else m.off=true}
   finally{m.on='';ctx.onPhotoMove?.();if(next&&isActive(a)){clearTimeout(m.timer);m.timer=0;moveSoon(a,next)}}
   return out})}
 const again=m=>{const ms=AUTO_MOVE.again[m.faults++];if(!ms)m.off=true;return ms||0}; // two more tries, then not before the page is opened again
 // once: tried for real although the free use was spent a moment ago — before this device is left (goOut, leaveSync), what is not saved yet matters more than one refused request
 function run(a,{manual=false,once=false}={}){
  if(!a||!isActive(a)||a.manual||!a.record||a.out&&!a.closing)return Promise.resolve(); // out: another device saves (seat.mjs)
  if(manual)a.r2?.again();if(manual)quota.over();if(quota.on&&!once){a.failed=quota.error;status(quotaText(quota.error));return Promise.resolve()}
  if(a.conflict){queueConflictPrompt(a);return Promise.resolve()}
  if(a.running)return manual?a.running.then(()=>run(a,{manual:true})):a.running;
  if(!navigator.onLine){status('오프라인 · 이 기기 자료 보존');return Promise.resolve()}
  // Stall watchdog (2026-12-19): on iPhone a Firestore request can hang without ever failing after the phone slept or switched
  // network. Any status change counts as progress; 40 s of none restarts Firestore's connection so the stuck request is retried.
  beat=Date.now();const dog=setInterval(()=>{if(Date.now()-beat<40e3)return;beat=Date.now();console.warn('sync stalled: restarting the connection');status('연결 다시 잇는 중 · 기기에 안전하게 저장됨');api.disableNetwork(fs).then(()=>api.enableNetwork(fs)).catch(e=>console.warn(e))},5e3);
  const task=runOnce(a,manual).finally(()=>{clearInterval(dog);if(a.running===task)a.running=null});
  a.running=task;return task
 }
 // Both devices saved since their last shared copy: combine them (M.mergeStates — base = the last shared save, read from the
 // server's save history) and publish the result, instead of asking which side to throw away. Both sides are backed up first.
 async function merging(a,r){try{return await mergeUp(a,r)}catch(err){if(err.message==='MERGE_UNAVAILABLE'||err.code==null&&err.status==null&&/구조|오류|누락/.test(err.message))throw Error('SYNC_CONFLICT');throw err}}
 // Download progress in the status line (and it keeps the stall watchdog quiet while pieces are still arriving).
 const live=a=>a.generation===generation; // also while the boot screen is up (active is set only after it)
 const loading=(a,label,from=0,to=100)=>({done,total})=>{if(live(a)&&total)step(label,from+(to-from)*done/total)};
 // Both sides combined on this device, nothing uploaded yet: {remote, state}. The save both started from is asked for as soon as the server
 // turns out to be ahead, beside the newest one. since (opening the site): nothing newer on the server → {same:true}.
 async function mergeDown(a,local,{since=null,to=82,keep=false}={}){
   if(local.base?.kind!=='v2')throw Error('MERGE_UNAVAILABLE');
   step('다른 기기 기록 불러오는 중',3);let started=null;const startBase=()=>started??=a.remote.readBase(local.base,{local:local.state,keep}).then(b=>({base:b?.state??null}),error=>({error}));
   const remote=await a.remote.read({local:local.state,since,keep,onAhead:startBase,onProgress:loading(a,'다른 기기 기록 불러오는 중',3,to-12)});if(remote.same)return remote;if(!remote.state)throw Error('MERGE_UNAVAILABLE');
   if(!live(a))throw Error('계정이 변경되었습니다.');step('다른 기기 기록과 합치는 중',to-10);
   const {base:snap,error}=await startBase();if(error){console.warn('merge base',error);throw transient(error)?error:Error('MERGE_UNAVAILABLE')} // no snapshot to start from (snapshots are made only when cards change, 2026-12-19): merge without one — both sides' cards are kept, nothing is lost
   // what the server has not changed since this device's last save is that save, and is known exactly: the snapshot may be older (they are made only when cards come or go), and a change taken back or
   // corrected here once more would look like one made on both sides. Another device that only moved its photos (movePhotos) changes none of it (2026-12-29).
   const same=sameParts(local.base.manifest,remote.manifest),base=same.length?{...snap,...Object.fromEntries(same.map(k=>[k,remote.state[k]]))}:snap;
   const merged=M.normalizeLibrary(M.mergeStates(base,local.state,remote.state));M.validate(merged);
   await ctx.store(a.key+':merge-backup',{device:{...local},server:{kind:remote.kind,revision:remote.revision,state:remote.state},createdAt:Date.now()});
   return{remote,state:merged}
 }
 async function mergeUp(a,local){
  for(let tries=0;tries<3;tries++){
   const {remote,state:merged}=await mergeDown(a,local);
   step('합친 기록 클라우드에 저장 중',85);
   try{const result=await a.remote.write(merged,baseOnly(remote),{moved:a.moved,onProgress:loading(a,'합친 기록 클라우드에 저장 중',85,99)});step('합친 기록 클라우드에 저장 중',100);return{state:merged,result}}catch(e){if(e.message!=='SYNC_CONFLICT')throw e}
  }
  throw Error('SYNC_CONFLICT')
 }
 // saved — and, once in a while, said: photos over a limit of the photo store stay on this device alone (S-032)
 function synced(a,text=SYNCED_STATUS){const n=a.r2?waitingHere(a.record.state,a.record.base?.manifest,photos.here).length:0;status(n?HELD_STATUS:text);if(n>(a.toldHeld||0))ctx.toast?.(HELD_STATUS);a.toldHeld=n;moveSoon(a)}
 async function runOnce(a,manual){
  try{
   await a.queue.catch(()=>{});if(!isActive(a))return;let r=a.record;const v=r.version;
   if(r.dirty){
    let result=null,uploadedVersion=v;
    if(r.pending){status('클라우드 저장 확인 중');const recovered=await a.remote.recover(r.pending,{local:r.state});if(recovered){result=recovered;uploadedVersion=r.pending.version}}
    let merged=null,ahead=false;
    // 2026-12-19 (phone: '클라우드 저장 중' forever while it was really waiting to load the computer's save): when another device
    // saved since our base, go straight to loading + merging instead of first preparing an upload that is bound to be refused.
    if(!result&&r.base?.kind==='v2'){status('서버 저장 상태 확인 중');const h=await a.remote.head();if(!isActive(a))return;ahead=!(h.kind==='v2'&&h.revision===r.base.revision)}
    if(!result&&!ahead)status('클라우드 저장 중');
    if(!result&&ahead){const m=await merging(a,r);merged=m.state;result=m.result}
    if(!result)try{result=await a.remote.write(r.state,r.base,{moved:a.moved,
      onProgress:({done,total,photos:p})=>{if(isActive(a))status(p?'클라우드 저장 준비 중 · 사진 '+done+' / '+total:done===total?'클라우드 저장 마무리 중':'클라우드 저장 중 · '+(done+1)+'/'+total+' 묶음')},
      onPrepared:async p=>{await enqueue(a,async()=>{if(!isActive(a))throw Error('계정이 변경되었습니다.');const latest=a.record,next={...latest,pending:{...p,version:v}};await saveRecord(a,next);a.record=next})}
    })}catch(e){if(e.message!=='SYNC_CONFLICT')throw e;if(!isActive(a))return;const m=await merging(a,r);merged=m.state;result=m.result}
    if(merged){await enqueue(a,async()=>{if(!isActive(a))return;const latest=a.record;
      // studied/edited more while merging: keep that newer copy (its base is still the old save) — the next run merges it again
      if(latest.version!==v){status('기기 저장 완료 · 서버 저장 대기');schedule(a);return}
      const next={state:merged,base:baseOnly(result),version:v+1,dirty:false};await saveRecord(a,next);a.record=next;retryN=0;quota.over();clearTimeout(retryTimer);if(!a.out)hooks.adoptState?hooks.adoptState(merged):hooks.replaceRemote(merged);synced(a,'다른 기기 기록과 합쳐 저장 완료')});return}
    await enqueue(a,async()=>{if(!isActive(a))return;const latest=a.record,next={...latest,base:baseOnly(result),dirty:latest.version!==uploadedVersion};delete next.pending;await saveRecord(a,next);a.record=next;retryN=0;quota.over();clearTimeout(retryTimer);next.dirty?status('기기 저장 완료 · 서버 저장 대기'):synced(a);if(next.dirty)schedule(a)})
   }else{
    const canApply=()=>!ctx.canApplyRemote||ctx.canApplyRemote({manual});
    // A read-only head check is safe even before the UI becomes idle. Only applying a download requires idle state.
    status('서버 저장 상태 확인 중');
    const head=await a.remote.head();if(!isActive(a))return;retryN=0;quota.over();clearTimeout(retryTimer);
    const decision=remoteCheckDecision(a.record,head,v,canApply());
    if(decision==='current'){synced(a);return}
    if(decision==='pending'){status('기기 저장 완료 · 서버 저장 대기');schedule(a);return}
    const quiet=decision==='deferred'&&ctx.canAdoptRemote?.(); // studying / just touched the screen: take it in without leaving the screen
    if(decision==='deferred'&&!quiet){status('서버 변경사항 있음 · 작업을 마친 후 동기화');schedule(a);return}
    status('서버 자료 불러오는 중');
    step('서버 자료 불러오는 중',3);const remote=await a.remote.read({local:a.record?.state,onProgress:loading(a,'서버 자료 불러오는 중',3,99)});if(!remote.state)throw Error('서버 자료 없음');
    await enqueue(a,async()=>{if(!isActive(a))return;if(a.record.version!==v||a.record.dirty){status('기기 저장 완료 · 서버 저장 대기');schedule(a);return}const apply=canApply(),adopt=!apply&&ctx.canAdoptRemote?.();if(!apply&&!adopt){status('서버 변경사항 있음 · 작업을 마친 후 동기화');schedule(a);return}const needs=remote.state.settings.sort!=='manual'||remote.state.decks.some(d=>d.star);const next={state:M.normalizeLibrary(remote.state),base:baseOnly(remote),version:v+1,dirty:needs}; /* just read: nobody else holds it */await saveRecord(a,next);a.record=next;if(adopt&&hooks.adoptState)hooks.adoptState(next.state);else hooks.replaceRemote(next.state);status(next.dirty?syncReadyStatus(next):SYNCED_STATUS);if(next.dirty)schedule(a)})
   }
  }catch(e){a.failed=e;if(!isActive(a))return;console.error(e);if(e.message==='SYNC_CONFLICT'){markConflict(a)}else if(transient(e))retrySoon(a);else if(quotaHit(e))quotaWait(a,e);else status('동기화 실패 · '+(e.message||e.code||'오류')+' · 기기 자료 보존') }
 }
 // ── 한 번에 한 기기 (사용자 2026-12-27, seat.mjs) ─────────────────────────────────────────────────────────────────────
 // on: this device saves, as always. out: another one does — what is studied here stays in memory only (ctx.out, app.mjs mutate) and is dropped when the seat comes back.
 let seatNow=null;const TAB='dc-seat-tab',OUT='dc-seat-out'; // OUT: this page was offline when it was loaded again
 const markOut=on=>{try{on?sessionStorage.setItem(OUT,'1'):sessionStorage.removeItem(OUT)}catch{}};
 function takeSeat(a,user){
  if(!api.runTransaction||!api.onSnapshot)return;let was='';try{was=sessionStorage.getItem(TAB)||''}catch{}const id='s'+Math.random().toString(36).slice(2,8)+Date.now().toString(36);try{sessionStorage.setItem(TAB,id)}catch{}
  const ref=api.doc(fs,'users',user.uid,'live','seat'),project=fs?.app?.options?.projectId,path='users/'+user.uid+'/live/seat';let token='';const fresh=async()=>token=await auth.currentUser?.getIdToken()||token;fresh().catch(()=>{});
  const val=v=>typeof v==='number'?{integerValue:String(Math.round(v))}:typeof v==='boolean'?{booleanValue:v}:typeof v==='string'?{stringValue:v}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,val(x)]))}};
  const store={async tx(fn){let out=null;await api.runTransaction(fs,async t=>{const d=await t.get(ref);out=fn(d.exists()?d.data():{});if(out)t.set(ref,out)});return out},
   watch:f=>api.onSnapshot(ref,d=>f(d.exists()?d.data():null),e=>console.warn('seat watch',e?.code||e?.message)),
   // a few fields without reading first; last: the page is closing, the request goes on without it
   patch(o,{last=false}={}){const nest={};for(const [k,v] of Object.entries(o)){const ks=k.split('.');let x=nest;for(const s of ks.slice(0,-1))x=x[s]??={};x[ks.at(-1)]=v}
    const send=t=>fetch('https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents:commit',{method:'POST',keepalive:last,headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({writes:[{update:{name:'projects/'+project+'/databases/(default)/documents/'+path,fields:val(nest).mapValue.fields},updateMask:{fieldPaths:Object.keys(o).map(k=>k.split('.').map(s=>/^[A-Za-z_]\w*$/.test(s)?s:'`'+s+'`').join('.'))},currentDocument:{exists:true}}]})}).then(r=>{if(!r.ok)throw Error('seat note '+r.status)});
    if(last&&token){fresh().catch(()=>{});return send(token)}return fresh().then(send)}};
  try{a.wasOut=sessionStorage.getItem(OUT)==='1'}catch{}
  a.opened=new Promise(ok=>{a.open=ok}); // what was studied while it loaded is in the library and written: only then may this device stop saving
  const seat=a.seat=seatNow=makeSeat({store,me:{id,name:deviceName(),dev:deviceId()},was,phone:matchMedia('(hover:none)').matches,on:{
   ask:o=>{if(o)a.asked=true;hooks.seatAsk?.(o,{here:()=>seat.here(),there:()=>seat.there(),me:deviceName()})},
   out:o=>{a.other=o;if(!isActive(a)&&a.wasOut&&!a.asked){ctx.out=o||{name:'다른 기기'};hooks.seatOut?.(ctx.out)} /* offline before the reload and still: what is studied while it loads is not kept either */if(isActive(a))goOut(a,o).catch(e=>console.warn('seat out',e))}, // while the library is still loading: right after it is open (switchUser)
   leaving:o=>{a.other=o;if(isActive(a))return goOut(a,o)}, // looked at or not: once it is given, what is here is old until the seat comes back
   idle:o=>{a.other=o;if(isActive(a))goOut(a,o).catch(e=>console.warn('seat out',e))}, // taken while this one was away
   taking:o=>{a.handed=true;a.handedBy=o?.name;a.other=o;hooks.seatTaking?.(o)},
   seat:()=>{a.other=null;markOut(false);if(!isActive(a))ctx.out=null;if(isActive(a)&&(a.out||a.outJob))goOn(a).catch(e=>console.warn('seat on',e));else{hooks.seatDone?.();if(isActive(a))run(a)}}}});
  seat.tick=setInterval(()=>fresh().catch(()=>{}),240e3); // the note written while the page closes needs a sign-in that is still good
  seat.start().catch(e=>console.warn('seat',e))}
 const dropSeat=()=>{const s=seatNow;seatNow=null;if(!s)return;clearInterval(s.tick);try{s.close()}catch(e){console.warn(e)}};
 // the library is open, a save or a load the person asked for is over, and what was studied during it has been merged (기다리며 학습)
 const settledHere=async a=>{await a.opened;for(let i=0;i<3000&&(a.manual||ctx.waitStudy)&&isActive(a);i++)await new Promise(r=>setTimeout(r,100))};
 // every answer given so far is in the library: looked at again after each wait, so none given during it is left behind
 const flushAll=async()=>{for(let n=0;n<6;n++){await hooks.flush();if(!hooks.holding?.())return}};
 async function saveAll(a){a.closing=true;clearTimeout(timer);try{for(let n=0;n<3&&isActive(a)&&a.record?.dirty&&navigator.onLine&&!(n&&quota.on);n++){await run(a,{once:true});if(a.record?.dirty)await new Promise(r=>setTimeout(r,300))}}finally{a.closing=false;clearTimeout(timer)}}
 // what was studied up to this moment is saved; from here on nothing is
 const outText=o=>'오프라인 · 저장 안 됨 ('+(o?.name||'다른 기기')+'에 저장)';
 async function goOut(a,o){
  if(a.out){a.out=ctx.out=o||a.out;hooks.seatOut?.(a.out);status(outText(a.out));return a.outJob}
  const job=a.outJob=(async()=>{await settledHere(a);await flushAll();if(!isActive(a))return;markOut(true);a.out=ctx.out=o||{name:'다른 기기'};controls(true);hooks.seatOut?.(a.out);await saveAll(a);if(isActive(a)&&a.out)status(outText(a.out))})();job.catch(()=>{}).finally(()=>{if(a.outJob===job)a.outJob=null});return job
 }
 // the seat is this device's now: the newest save is taken whole, what was studied while out is let go of
 function goOn(a){return a.onJob??=comeBack(a).finally(()=>{a.onJob=null;if(isActive(a)&&a.out&&a.seat.state==='on')goOn(a).catch(e=>console.warn('seat on',e))})} // one at a time: a slower second one would put an older library over new answers
 async function comeBack(a){
  await a.outJob?.catch(()=>{});for(let n=0;;n++){if(!isActive(a)||!a.out||a.seat.state!=='on')return;
   try{hooks.seatTaking?.(null);status('이어서 할 기록 받는 중');
    // another window of this browser may have saved here meanwhile; answers of this one that never reached the server stay (merged by the next save)
    const disk=await ctx.read(a.key);if(disk?.state&&(disk.version!==a.record.version||disk.dirty!==a.record.dirty)){if(!a.record.dirty)a.record=disk;else if(disk.dirty)a.record={...disk,state:M.normalizeLibrary(M.mergeStates(null,a.record.state,disk.state)),version:Math.max(disk.version,a.record.version)+1}}
    const back=await hooks.takeNote?.(a.key,a.record.state);if(back){const next={...a.record,state:M.normalizeLibrary(back),version:a.record.version+1,dirty:true};await saveRecord(a,next);a.record=next}if(back!=null)await ctx.store(a.key+':boot-pending',null); // answers another window left behind as a note (study.mjs held)
    if(a.record.dirty){a.failed=null;await saveAll(a);if(a.record.dirty&&!a.conflict&&(!navigator.onLine||!a.failed||transient(a.failed)))throw a.failed||Error('network')} // refused for another reason: open with what is here, the usual sync tells what is wrong
    if(!a.record.dirty&&a.record.base?.kind==='v2'){const from=a.record,r=await a.remote.read({local:from.state,since:from.base,keep:true});if(!isActive(a))return;if(!r.same){if(!r.state)throw Error('서버 자료 없음');const next={state:M.normalizeLibrary(r.state),base:baseOnly(r),version:from.version+1,dirty:false};await enqueue(a,async()=>{if(a.record!==from)throw Error('network');await saveRecord(a,next);a.record=next})}ctx.parts?.clear().catch(()=>{})}
    if(!isActive(a)||a.seat.state!=='on')return;await hooks.seatOn(a.record.state,()=>{a.out=null;markOut(false);controls(false)});if(a.seat.isOut){await goOut(a,a.other);return}status(syncReadyStatus(a.record));if(a.conflict)queueConflictPrompt(a);run(a);return
   }catch(e){console.warn('seat on',e);if(!a.out)return;hooks.seatWait?.();if(quotaHit(e))quotaWait(a,e);else status('연결되면 온라인으로 바뀌어요');if(quotaHit(e))while(quota.on&&isActive(a)&&a.out)await new Promise(r=>setTimeout(r,3000));else await new Promise(r=>setTimeout(r,[1500,4000,10000][Math.min(n,2)]))}}
 }
 async function switchUser(user){
  // A repeated notification for the connected account must not relock or reset the UI.
  if(user&&(active?.key==='v2:account:'+user.uid&&isActive(active)||opening===user.uid))return; // also while it is still loading: starting over threw away what had come and set the bar back to 0
  // signed out without the button (a phone waking up can lose sight of the sign-in for a moment): look again before the library is put away
  if(!user&&active&&!leavingNow){const was=generation;await new Promise(r=>setTimeout(r,2500));if(was!==generation||auth.currentUser)return}
  leavingNow=false;opening=user?.uid||'';const g=++generation;clearTimeout(timer);hooks.lock(true);login.disabled=true;controls(true);status('계정 연결 중');bootTop.reset();bootBar(bootTop.at(bootFrom()));
  const previous=active;if(previous){clearTimeout(previous.conflictTimer);try{previous.unwatch?.()}catch{}}dropSeat();quota.over();ctx.out=null;hooks.seatDone?.();active=null;ctx.sharedDrive=null;ctx.gameCloud=null;
  try{
   await hooks.flush();if(previous)await previous.queue.catch(()=>{});if(g!==generation)return;ctx.sync=null;
   if(!user){await hooks.setAccount('v2:guest',await ctx.read('v2:guest')||M.empty());login.textContent='Google 로그인';status('게스트 · 기기 내 저장');return}
   const key='v2:account:'+user.uid,r2=R2_URL?makeR2({baseUrl:R2_URL,uid:user.uid,token:force=>auth.currentUser?.uid===user.uid?auth.currentUser.getIdToken(!!force):null}):null,remote=makeRemote(api,fs,user.uid,{photos,r2,parts:ctx.parts,token:()=>auth.currentUser?.uid===user.uid?auth.currentUser.getIdToken():null}),a={key,remote,r2,moved:null,generation:g,queue:Promise.resolve(),record:null,running:null,conflict:false,manual:false,prompted:false,conflictTimer:0,out:null,closing:false,seat:null};
   takeSeat(a,user); // who saves is agreed while the library comes (seat.mjs)
   photos.forget();let record=await ctx.read(key);if(record?.base?.manifest)remote.know(record.base.manifest); // where its photos are, from the last save this device took (photos.mjs)
   const oldLocal=await ctx.read('account:'+user.uid),hadLocal=!!record;
   if(!record){
    let source=null;for(let n=0;!source;n++)try{source=await remote.read({keep:true,onProgress:(live=>o=>{if(live())step('클라우드 최신 기록 받는 중',4+90*o.done/(o.total||1),{boot:'이 기기에서 처음이라 전체 기록을 받아오고 있어요.'})})(()=>g===generation)})}catch(e){if(g!==generation)return;if(n>=3||!transient(e)||!navigator.onLine)throw e;step('다시 연결하는 중',2);await new Promise(r=>setTimeout(r,1000))}if(g!==generation)return;
    if(source.original!==null&&source.original!==undefined)await ctx.store('v2:legacy-original:'+user.uid,{payload:source.original,revision:source.revision});
    if(oldLocal)await ctx.store('v2:legacy-local-backup:'+user.uid,oldLocal);
    let initial=source.state||M.empty();
    if(oldLocal?.dirty){
     if(source.kind==='legacy'&&oldLocal.revision===source.revision&&oldLocal.state?.cards){initial=await M.migrateLegacy(oldLocal.state)}
     else{const proceed=await ctx.ask('기기 저장 자료 보호','<p>서버와 이 기기에 서로 다른 저장 기록이 있습니다. 기기 자료를 별도로 보존했습니다. JSON 백업을 저장한 뒤 서버의 최신 자료를 불러올 수 있습니다.</p><button type="button" id="migrationBackup">기기 자료 JSON 백업</button>',{ok:'서버 자료 불러오기',onOpen:()=>{$('#modalOK').disabled=true;$('#migrationBackup').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(oldLocal.state,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='daily-cards-local-recovery.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);$('#modalOK').disabled=false}},readValues:()=>true});$('#modalOK').disabled=false;if(g!==generation)return;if(!proceed)throw Error('기기 자료 보존을 위해 계정 연결을 중단했습니다.')}
    }
    step('받은 기록 정리하는 중',96);record={state:initial,base:baseOnly(source),dirty:source.kind==='legacy',version:0};
    await saveRecord(a,record);ctx.parts?.clear().catch(()=>{})
   }else{
    if(record.state?.schema===2)M.validate(record.state);else record.state=await M.migrateLegacy(record.state); // read just now, nobody else changes it: no second copy (an iPhone gives a page little memory)
    if(oldLocal?.dirty)await ctx.store('v2:legacy-local-backup:'+user.uid,oldLocal)
   }
   if(g!==generation)return;
   // While '학습 자료를 불러오는 중' is still on screen: if the server has a newer save and this device has nothing unsaved, take it now
   // (user 2026-12-11: sync on open instead of pressing 불러오기). Slow/offline → go on with the device copy; the regular check follows.
   // The library stays hidden until the newest save is here (2026-12-19 사용자 '바 보여 주다가 갑자기 그냥 접속돼, 이전 모바일
   //기록으로 — 이렇게 되게 하지 마'): no silent fallback to the old copy any more. A fixed time limit used to give up while pieces
   // were still arriving, and any error (timeout, a refused device save…) opened the old copy. Now: it gives up only after 25 s with
   // no progress, tries again twice by itself, and then asks — 다시 시도 / 이 기기 기록으로 열기 — with the reason on screen.
   const late=ms=>new Promise((_,no)=>setTimeout(()=>no(Error('timeout')),ms));
   let round=0;const job=sharedJob(),quiet=(p,ms=40e3)=>new Promise((ok,no)=>{const id=setInterval(()=>{if(Date.now()-beat>ms){clearInterval(id);no(Error('timeout'))}},1000);p.then(v=>{clearInterval(id);ok(v)},e=>{clearInterval(id);no(e)})});
   // the downloaded copy is used even if this device refuses to store it right now (iPhone storage) — it is safe on the server
   const keep=async next=>{try{await saveRecord(a,next);ctx.parts?.clear().catch(()=>{})}catch(e){console.warn('boot: device save refused, using the server copy anyway',e)}return next};
   async function bootSync(r){
    if(!navigator.onLine)throw Error('offline');
    step('클라우드 최신 기록 확인 중',2,{boot:r.dirty?'다른 기기의 기록과 합치고 있어요.':'클라우드의 최신 기록을 확인하고 있어요.'});
    const v2=r.base?.kind==='v2',since=v2?r.base:null;
    if(!v2){const head=await Promise.race([remote.head(),late(10000)]);if(g!==generation)return r;if(head.kind===r.base.kind&&head.revision===r.base.revision)return r}
    // one question: 'is this still the newest?' — the answer brings the newest one's list with it (remote.read since)
    if(!r.dirty){const rs=await quiet(job('read'+round,()=>remote.read({local:r.state,since,keep:true,onAhead:()=>step('클라우드 최신 기록 받는 중',4,{boot:'클라우드의 최신 기록을 받아오고 있어요.'}),onProgress:loading(a,'클라우드 최신 기록 받는 중',4,94)})));if(g!==generation)return r;
     if(rs?.same){ctx.parts?.clear().catch(()=>{});return r}
     if(!rs?.state)throw Error('서버 자료 없음');step('받은 기록 정리하는 중',96);return keep({state:M.normalizeLibrary(rs.state),base:baseOnly(rs),version:r.version+1,dirty:false})}
    if(!v2)return r; // very old account format: the regular sync handles it
    // what was not uploaded yet from here and the newest save are combined, and the library opens; the upload follows in the background (run)
    const m=await quiet(job('merge'+round,()=>mergeDown(a,r,{since,to:96,keep:true})));if(g!==generation)return r;step('받은 기록 정리하는 중',97);
    return m.same?(ctx.parts?.clear().catch(()=>{}),r):keep({state:m.state,base:baseOnly(m.remote),version:r.version+1,dirty:true})
   }
   const why=e=>{const t=String(e?.message||e?.code||e||'');return t==='offline'?'인터넷 연결이 없어요.':t==='timeout'?'연결이 너무 느려 응답이 끊겼어요.':/^network|failed to fetch|load failed/i.test(t)?'인터넷이 잠깐 끊긴 것 같아요. 연결되면 저절로 이어서 받아요.':quotaHit(e)?'오늘 무료 사용량을 다 썼어요(오후 5시쯤 초기화).':t==='SYNC_CONFLICT'||t==='MERGE_UNAVAILABLE'?'두 기기의 기록을 자동으로 합치지 못했어요.':'오류: '+t};
   // The question answers itself when it can: the page is looked at again, the internet is back, or 12 s passed (a refused or broken save is not asked again and again)
   const bootChoice=(reason,again,local)=>new Promise(res=>{const box=bootBox();if(!box){res('local');return}
    box.querySelector('.boot-choice')?.remove();box.insertAdjacentHTML('beforeend','<div class="boot-choice"><p class="boot-err">최신 기록을 받지 못했어요 · '+esc(reason)+'</p><div class="boot-actions"><button type="button" class="primary" data-boot="retry">다시 시도</button>'+(local?'<button type="button" data-boot="local">이 기기 기록으로 열기</button>':'')+'</div><p class="small muted">'+(local?'이 기기 기록으로 열어도 연결되면 자동으로 최신 기록을 받아요.':'다 받으면 저절로 열려요. 받은 만큼은 남아 있어요.')+'</p></div>');
    let t=0;const done=v=>{clearTimeout(t);window.removeEventListener('online',online);document.removeEventListener('visibilitychange',seen);box.querySelector('.boot-choice')?.remove();res(v)},online=()=>done('retry'),seen=()=>{if(!document.hidden&&again)done('retry')};
    window.addEventListener('online',online);document.addEventListener('visibilitychange',seen);if(again){const tick=()=>{t=setTimeout(()=>{if(document.hidden||!navigator.onLine||!box.isConnected||ctx.bootStudy)tick();else done('retry')},12000)};tick()}box.querySelector('[data-boot=retry]').onclick=()=>done('retry');const lb=box.querySelector('[data-boot=local]');if(lb)lb.onclick=()=>done('local');status('최신 기록 받기 실패 · '+reason)});
   if(hadLocal)hooks.bootLocal?.(key,record.state); // the boot screen can offer this device's copy of a chosen deck to study while the newest save comes (2026-12-20)
   // '확실히 다 받은 게 아니라면 접속도 안 되게' (2026-12-27): this device's copy opens the site only when the newest one cannot be had at all right now — no internet, the day's
   // free use spent, or a save that cannot be combined. A slow or broken line only waits (a deck can be studied meanwhile, 불러오는 동안 학습) and goes on by itself.
   const mayOpen=e=>!navigator.onLine||quotaHit(e)||!(transient(e)||/^(offline|timeout|SYNC_CONCURRENT_READ)$/.test(e?.message||''));
   for(let tries=0;;tries++){
    try{record=await bootSync(record);if(a.seat&&!round){if(a.seat.state!=='on')bootNote('어느 기기에서 저장할지 확인하고 있어요.');await new Promise(ok=>{let n=0;const t=setInterval(()=>{if(!a.seat.asked&&a.seat.state!=='taking'&&++n>=10){clearInterval(t);ok()}},1000);a.seat.ready.then(()=>{clearInterval(t);ok()})}); /* a seat that never answers does not keep the site shut */if(g!==generation)return;if(a.handed){round=1;if(a.handedBy==='다른 창'&&!record.dirty)record=await ctx.read(key).then(x=>x?.state?x:record,()=>record);continue}}break} // the other device saved before it gave the seat up: that save too
    catch(e){if(g!==generation)return;console.warn('boot sync',e);
     if(quotaHit(e)){a.failed=e;ctx.noteFault?.(e);quota.start(e)}if(tries<(e?.code==='unavailable'?0:2)&&navigator.onLine&&!quotaHit(e)){step('다시 연결하는 중',2,{boot:'연결이 끊겨 다시 받아오고 있어요.'});await new Promise(r=>setTimeout(r,500));if(g!==generation)return;continue}
     const c=await bootChoice(why(e),transient(e)||/^(offline|timeout|SYNC_CONCURRENT_READ)$/.test(e?.message||''),mayOpen(e));if(g!==generation)return;if(c==='retry'){quota.over();tries=-1;continue}break}
   }
   if(g!==generation)return;
   step('여는 중',98);if(record.state.settings.sort!=='manual'||record.state.decks.some(d=>d.star)||M.gradingIndividualPending(record.state)){record={...record,state:M.normalizeLibrary(copyLib(record.state)),dirty:true,version:record.version+1};await saveRecord(a,record)}
   a.record=record;active=a;ctx.sync=controller(a);a.unwatch=remote.watch(rev=>{if(!isActive(a)||!rev||a.out||quota.on)return;const b=a.record?.base;if(b?.kind==='v2'&&b.revision===rev)return;clearTimeout(a.watchT);a.watchT=setTimeout(()=>{if(isActive(a))run(a)},150)}); /* another device saved: take it in right away (2026-12-19) */ctx.sharedDrive=makeShared(api,fs,user,{photos,r2});ctx.gameCloud=game=>makeGameCloud(api,fs,user.uid,game);step('여는 중',100);await new Promise(r=>setTimeout(r,40)); /* 100% is seen: it is the moment before the site opens, never earlier */if(g!==generation)return;try{sessionStorage.removeItem(BOOT_AT)}catch{}await hooks.setAccount(key,record.state,{drop:!!ctx.out});record=null; /* a.record has it: this one would keep the library as it was at the start in memory for good */opening='';
   login.textContent='로그아웃';controls(false);status(syncReadyStatus(a.record));
   hooks.lock(false);a.open?.();await run(a);if(a.seat?.isOut&&isActive(a))await goOut(a,a.other);if(isActive(a)){hooks.sharedReady?.();moveSoon(a)}
  }catch(e){if(g!==generation)return;console.error(e);status('계정 연결 중단 · '+e.message);login.textContent=user?'로그아웃':'Google 로그인';active=null;opening='';dropSeat();ctx.sync=null;hooks.bootError('계정 자료를 불러오지 못했습니다. 기존 자료는 변경하지 않았습니다.');hooks.lock(!!user);return}
  finally{if(g===generation){login.disabled=false;if(!user)hooks.lock(false);else if(active)hooks.lock(false)}}
 }
 const REDIRECT='dc-signing-in';
 login.onclick=async()=>{try{if(auth.currentUser){const a=active;if(a?.record?.dirty){await run(a,{manual:true});if(a.record.dirty&&!await ctx.confirm('동기화되지 않은 자료','이 기기에 저장된 변경사항을 유지한 채 로그아웃할까요?','로그아웃'))return}leavingNow=true;login.disabled=true;await hooks.leaving?.();await authAPI.signOut(auth)}else if(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.standalone){try{sessionStorage.setItem(REDIRECT,'1')}catch{}await authAPI.signInWithRedirect(auth,new authAPI.GoogleAuthProvider(),authAPI.browserPopupRedirectResolver)}else await authAPI.signInWithPopup(auth,new authAPI.GoogleAuthProvider(),authAPI.browserPopupRedirectResolver)}catch(e){login.disabled=false;status('로그인 실패 · '+(e.code||e.message))}};
 // Manual directions are explicit; never infer a destructive direction from a click.
 const summary=s=>s?'덱 '+s.decks.length+'개 · 카드 '+s.cards.length+'장 · 평가 '+Object.values(s.ratings||{}).filter(x=>x==='known'||x==='missed').length+'장':'저장된 자료 없음';
 async function backupDownload(state,name){
  let blob;try{ctx.toast?.('백업 파일을 만들고 있어요…');blob=await backupFile(state,photos.loadMost)}catch(e){console.warn('backup',e);ctx.toast?.(e?.message||'백업 파일을 만들지 못했어요.');return}
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
 }
 function markConflict(a){
  if(!isActive(a))return;if(!a.conflict)a.prompted=false;a.conflict=true;status('동기화 충돌 · 이 기기 자료 보존');queueConflictPrompt(a)
 }
 function queueConflictPrompt(a){
  if(!isActive(a)||!a.conflict||a.prompted||a.conflictTimer||!navigator.onLine)return;
  a.conflictTimer=setTimeout(()=>{a.conflictTimer=0;if(!isActive(a))return;
   const decision=conflictPromptDecision({conflict:a.conflict,prompted:a.prompted,manual:a.manual,running:!!a.running,online:navigator.onLine,canApply:!ctx.canApplyRemote||ctx.canApplyRemote()});
   if(decision==='defer')queueConflictPrompt(a);else if(decision==='prompt')requestDirection('pull',{automatic:true})
  },1800)
 }
 async function confirmDirection(direction,local,remote,{automatic=false}={}){
  if(direction==='pull')return confirmPull(ctx,{automatic});
  const name='이 기기 → 서버';
  const desc='서버의 덱과 학습 기록을 이 기기의 자료로 교체합니다. 다른 기기에도 이 변경이 반영될 수 있습니다.';
  return ctx.ask(name+' · 덮어쓰기 확인','<div class="stack"><p>'+desc+'</p><p><strong>이 기기</strong> · '+summary(local)+'</p><p><strong>서버</strong> · '+summary(remote)+'</p><p class="small muted">자동 병합이 아닙니다. 교체 전 양쪽 자료를 이 기기에 별도 백업합니다. 안전을 위해 JSON 파일도 내려받을 수 있습니다.</p><button type="button" id="syncBackupLocal">이 기기 자료 JSON 백업</button>'+(remote?'<button type="button" id="syncBackupServer">서버 자료 JSON 백업</button>':'')+'</div>',{ok:'서버 자료 덮어쓰기',danger:true,onOpen:()=>{$('#syncBackupLocal').onclick=()=>backupDownload(local,'daily-cards-device-before-sync.json');const b=$('#syncBackupServer');if(b)b.onclick=()=>backupDownload(remote,'daily-cards-server-before-sync.json')}})
 }
 async function chooseHistory(a,remote){
  const entries=remote.kind==='v2'?await a.remote.listHistory({limit:41}):[];
  if(!isActive(a))return null;
  const first=entries.slice(0,40),choices=historyChoices(remote,first);
  let before=first.at(-1)?.revision,more=entries.length>40;
  return ctx.ask('서버 저장 이력','<p>불러올 저장본을 선택하세요. 최신 저장본부터 표시됩니다.</p><div class="history-versions" id="historyVersions">'+historyRows(choices)+'</div>'+(more?'<button type="button" id="historyMore">이전 저장 이력 더 보기</button>':'')+(choices.length===1&&!more?'<p class="small muted">보관된 이전 저장본이 아직 없습니다.</p>':'')+'<p class="small muted" id="historyMessage" role="status"></p>',{ok:'선택한 버전 불러오기',cancel:'현재 자료 유지',onOpen:()=>{
   const button=$('#historyMore');if(!button)return;
   button.onclick=async()=>{button.disabled=true;try{
    const next=await a.remote.listHistory({before,limit:41});if(!isActive(a)||!button.isConnected)return;
    const batch=next.slice(0,40);before=batch.at(-1)?.revision??before;more=next.length>40;
    $('#historyVersions').insertAdjacentHTML('beforeend',historyRows(historyChoices(remote,batch).slice(1)));
    button.hidden=!more;$('#historyMessage').textContent='';
   }catch(e){if(button.isConnected)$('#historyMessage').textContent='이전 저장 이력을 불러오지 못했습니다. 다시 시도하세요.'}finally{button.disabled=false}}
  },readValues:()=>{const value=$('#modalBody input[name="historyVersion"]:checked')?.value;return value==='latest'?'latest':Number(value)||null}})
 }
 async function restoreHistory(a,r,remote,revision){
  const past=await a.remote.readHistory(revision,{local:a.record?.state});if(!isActive(a))return;
  if(!await ctx.ask('이전 자료로 복원할까요?','<p>버전 '+revision+'의 덱과 학습 기록을 복원합니다. 현재 서버 저장본은 이력에 남고, 복원한 자료가 새 서버 저장본이 됩니다.</p><p class="small muted">현재 기기 자료도 교체되며, 교체 전 별도 백업됩니다.</p>',{ok:'복원',cancel:'취소'})){status(r.dirty?'기기 자료 유지 · 서버 저장 대기':'현재 자료 유지');return}
  if(!isActive(a))return;
  await ctx.store(a.key+':direction-backup:'+Date.now(),{direction:'history',device:{...r},server:{...remote},createdAt:Date.now()});
  if(!isActive(a))return;
  const state=M.normalizeLibrary(copyLib(past.state));status('이전 자료 복원 중');
  const result=await a.remote.write(state,baseOnly(remote));if(!isActive(a))return;
  const next={state,base:baseOnly(result),version:r.version+1,dirty:false};await saveRecord(a,next);if(!isActive(a))return;
  a.record=next;a.conflict=false;a.prompted=false;hooks.replaceRemote(state);status('복원 완료')
 }
 async function requestDirection(direction,{automatic=false}={}){
  const a=active;if(!a||a.manual||a.out||ctx.locked||!['pull','push'].includes(direction))return;
  if(automatic&&(!a.conflict||a.prompted||quota.on))return;if(!automatic)quota.over();
  a.manual=true;clearTimeout(timer);clearTimeout(a.conflictTimer);a.conflictTimer=0;let locked=false;
  controls(true,direction);
  try{
   if(a.running)await a.running;
   if(!isActive(a))return;
   if(!navigator.onLine){status('오프라인 · 이 기기 자료 보존');return}
   if(automatic&&ctx.canApplyRemote&&!ctx.canApplyRemote())return;
   status('서버 저장 상태 확인 중');
   if(ctx.canApplyRemote&&!ctx.canApplyRemote({manual:!automatic})){status(a.conflict?'동기화 충돌 · 작업 종료 후 확인':'작성 또는 학습을 마친 후 동기화하세요 · 자료 보존');return}
   await hooks.flush();if(!isActive(a))return;
   if(ctx.canApplyRemote&&!ctx.canApplyRemote({manual:!automatic})){status(a.conflict?'동기화 충돌 · 작업 종료 후 확인':'현재 작업을 마친 후 다시 시도하세요 · 자료 보존');return}
   hooks.lock(true);locked=true;login.disabled=true;await a.queue.catch(()=>{});
   if(!isActive(a))return;
   const r=a.record,remote=await a.remote.read({local:r?.state});if(!isActive(a))return;
   const plan=syncDirectionPlan(r,remote),pull=direction==='pull';
   if(pull&&!remote.state){if(automatic)a.prompted=true;status('서버에 불러올 자료 없음 · 이 기기 자료 보존');return}
   if(pull&&!automatic){
    if(a.conflict)a.prompted=true;
    const revision=await chooseHistory(a,remote);if(!isActive(a))return;
    if(revision===null){status(a.conflict?'동기화 충돌 · 이 기기 자료 유지':r.dirty?'기기 저장 완료 · 서버 저장 대기':plan.same?SYNCED_STATUS:'현재 자료 유지');return}
    if(revision!=='latest'){await restoreHistory(a,r,remote,revision);return}
   }
   if(plan.same&&!r.dirty){a.conflict=false;a.prompted=false;status(SYNCED_STATUS);return}
   if(automatic&&!plan.conflict){a.conflict=false;a.prompted=false;status(r.dirty?'기기 저장 완료 · 서버 저장 대기':'서버 변경사항 확인 중');return}
   if(pull?plan.pullNeedsConfirmation:plan.pushNeedsConfirmation){
    if(a.conflict)a.prompted=true;
    if(!await confirmDirection(direction,r.state,remote.state,{automatic})){status(a.conflict?'동기화 충돌 · 이 기기 자료 유지':'동기화 취소 · 기존 자료 보존');return}
   }
   if(!isActive(a))return;
   // Keep complete snapshots before any explicit replacement; a failed backup aborts it.
   const backupKey=a.key+':direction-backup:'+Date.now();
   await ctx.store(backupKey,{direction,device:{...r},server:{...remote},createdAt:Date.now()});
   if(!isActive(a))return;
   if(pull){
    controls(true,'pull');status('서버 → 이 기기 · 자료 불러오는 중');
    const latest=await a.remote.head();if(!isActive(a))return;
    if(latest.kind!==remote.kind||latest.revision!==remote.revision)throw Error('SYNC_CONFLICT');
    const state=M.normalizeLibrary(copyLib(remote.state)),next={state,base:baseOnly(remote),version:r.version+1,dirty:false};
    await saveRecord(a,next);if(!isActive(a))return;a.record=next;a.conflict=false;a.prompted=false;hooks.replaceRemote(state);
    status('불러오기 완료')
   }else{
    controls(true,'push');status('이 기기 → 서버 · 자료 저장 중');
    // Revision checks in write prevent overwriting a server that changed after confirmation.
    const result=await a.remote.write(r.state,baseOnly(remote),{
     onProgress:({done,total,photos:p})=>{if(isActive(a))status('이 기기 → 서버 · '+(p?'사진 '+done+' / '+total+'장 준비 중':done+'/'+total+' 묶음 저장 중'))},
     onPrepared:async p=>{if(!isActive(a))throw Error('계정이 변경되었습니다.');const pending={...r,pending:{...p,version:r.version}};await saveRecord(a,pending);a.record=pending}
    });
    if(!isActive(a))return;
    const next={state:r.state,base:baseOnly(result),version:r.version,dirty:false};
    await saveRecord(a,next);if(!isActive(a))return;a.record=next;a.conflict=false;a.prompted=false;status(SYNCED_STATUS)
   }
  }catch(e){if(isActive(a)){console.error(e);if(e.message==='SYNC_CONFLICT'){a.prompted=false;markConflict(a)}else{if(automatic)a.prompted=true;if(transient(e)){status('연결이 잠깐 끊겼어요 · 기기 자료는 그대로예요 · 잠시 후 다시 눌러 주세요');if(automatic)retrySoon(a)}else if(quotaHit(e))quotaWait(a,e);else status('동기화 실패 · '+(e.message||'오류')+' · 기존 자료 보존')}}}
  finally{a.manual=false;if(isActive(a)){if(locked){hooks.lock(false);login.disabled=false}controls(false);if(a.conflict)queueConflictPrompt(a);else if(a.record.dirty)schedule(a)}}
 }
 pushButton.onclick=()=>requestDirection('push');
 pullButton.onclick=()=>requestDirection('pull');
 // Google's sign-in window page, only for someone who is not signed in: it finishes a sign-in that left this page (iPhone) and has the window ready for the button (Safari opens it only right at the tap)
 const signInTools=()=>authAPI.getRedirectResult(auth,authAPI.browserPopupRedirectResolver).catch(e=>status('로그인 오류 · '+e.message));
 let signingIn=false;try{signingIn=!!sessionStorage.getItem(REDIRECT);sessionStorage.removeItem(REDIRECT)}catch{}
 if(signingIn){status('로그인 확인 중');await Promise.race([signInTools(),new Promise(r=>setTimeout(r,20000))])}
 authAPI.onAuthStateChanged(auth,user=>{if(!user&&!signingIn)signInTools();signingIn=false;return switchUser(user)},e=>{status('계정 연결 실패 · '+e.message);hooks.bootError('로그인 상태를 확인할 수 없습니다. 다시 연결하세요.')});window.addEventListener('online',()=>{run(active);moveSoon(active)});
 // Phones: save the moment the app goes to the background (it may never come back before the other device opens),
 // and check the server right away when it comes back — after a long sleep, restart Firestore's connection first (it wakes up 'offline').
 let hiddenAt=0,leftAt=0;
 const leaveSync=()=>{hiddenAt=Date.now();clearTimeout(focusTimer);if(quota.on){if(hiddenAt-leftAt<120e3)return;leftAt=hiddenAt}if(active?.record)setTimeout(()=>{if(active?.record?.dirty){clearTimeout(timer);run(active,{once:true})}},350)};
 const resumeSync=()=>{clearTimeout(focusTimer);if(document.hidden)return;const away=hiddenAt?Date.now()-hiddenAt:0;hiddenAt=0;if(quota.on)return;focusTimer=setTimeout(()=>{if(!active)return;if(away>30000)api.disableNetwork(fs).then(()=>api.enableNetwork(fs)).catch(e=>console.warn(e)); /* the live watch only: what is read and saved does not wait for it (fast-read.mjs) */run(active)},away?60:1800)};
 window.addEventListener('focus',resumeSync);document.addEventListener('visibilitychange',()=>{if(document.hidden){leaveSync();seatNow?.hide()}else{resumeSync();seatNow?.show();moveSoon(active)}});window.addEventListener('pagehide',()=>{leaveSync();seatNow?.hide(true)});window.addEventListener('pageshow',e=>{resumeSync();if(e.persisted)seatNow?.show()});setInterval(()=>run(active),120000)
}
