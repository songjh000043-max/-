// 오류 신고 (2026-12-28 사용자 '유저들 통해서 오류 보고 받을 수 있는 창구 … 관리자는 나 하나니까 내가 다 수합해서 볼 수 있으면 돼'):
// anyone signed in sends a note (and a picture they choose); only the admin account can read, settle or delete them — the server's rules say so (firestore.rules), not this file.
// Nothing is sent by itself. What goes along with the note is shown before it is sent: device, app version, the screen, the last faults' text. No card, no photo, no e-mail address.
import {esc,icon} from './library-ui.mjs';
export const TEXT_MAX=2000,SHOT_MAX=700000,A_DAY=10;
const DAY=86400000,OUT='dc-report-out';
// ── the last faults of this page, kept in memory only
const faults=[];
export const clean=t=>String(t??'').replace(/data:[a-z]+\/[^\s"')]+/gi,'[사진]').replace(/blob:\S+/g,'[사진]').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g,'[이메일]').replace(/‘[^’]*’|“[^”]*”/g,'‘…’').replace(/https?:\/\/[^\s)]*?\/(v2\/)?([\w./-]*\.m?js)[^\s:)]*/g,'$2').slice(0,400);
export function noteFault(e){const m=e?.message||e;if(!m)return;const at=new Date().toTimeString().slice(0,8),stack=String(e?.stack||'').split('\n').filter(l=>/\.m?js/.test(l)).slice(0,3).map(l=>clean(l.trim())).join(' < ');faults.push(at+' '+(e?.name?e.name+': ':'')+clean(m)+(stack?' — '+stack:''));if(faults.length>8)faults.shift()}
if(typeof addEventListener==='function'){addEventListener('error',e=>{if(e.error||e.message)noteFault(e.error||e.message)});addEventListener('unhandledrejection',e=>noteFault(e.reason))}
export function deviceLine(ua=navigator.userAgent){const os=/iPhone|iPod/.test(ua)?'아이폰':/iPad/.test(ua)||/Macintosh/.test(ua)&&navigator.maxTouchPoints>1?'아이패드':/Android/.test(ua)?'안드로이드':/Macintosh/.test(ua)?'맥':/Windows/.test(ua)?'윈도우':'기타',v=/(?:iPhone OS|CPU OS|Android|Mac OS X) ?([\d_.]+)/.exec(ua)?.[1]?.replace(/_/g,'.')||'',br=/Edg\/(\d+)/.test(ua)?'Edge '+RegExp.$1:/(?:Chrome|CriOS)\/(\d+)/.test(ua)?'Chrome '+RegExp.$1:/Version\/([\d.]+).*Safari/.test(ua)?'Safari '+RegExp.$1:/Firefox\/(\d+)/.test(ua)?'Firefox '+RegExp.$1:'';
 return [os+(v?' '+v:''),br,innerWidth+'×'+innerHeight,matchMedia('(display-mode: standalone)').matches||navigator.standalone?'홈 화면 앱':''].filter(Boolean).join(' · ').slice(0,200)}
export const aboutNow=(where,app)=>({where:String(where||'').slice(0,60),app:Number(app)||0,device:deviceLine(),errors:faults.join('\n').slice(0,4000)});

// ── the server: reports/{uid}_{day}_{0–9} (ten a day from one account: the name itself is the limit) and reportShots/ with the same name
export function makeReports(api,fs,user,isAdmin){const ref=(c,id)=>api.doc(fs,c,id),coll=()=>api.collection(fs,'reports'),admin=()=>{if(!isAdmin)throw Error('관리자만 볼 수 있어요.')};
 async function send({text,shot='',where,app,device,errors}){text=String(text||'').trim().slice(0,TEXT_MAX);if(!text)throw Error('무엇이 이상했는지 적어 주세요.');if(shot.length>SHOT_MAX)throw Error('사진이 너무 커요. 다른 사진을 골라 주세요.');let last=null;
  for(let k=0;k<A_DAY;k++){const id=user.uid+'_'+Math.floor(Date.now()/DAY)+'_'+k;
   try{await api.runTransaction(fs,async tx=>{tx.set(ref('reports',id),{uid:user.uid,text,at:api.serverTimestamp(),app,where,device,errors,shot:!!shot,status:'new'});if(shot)tx.set(ref('reportShots',id),{uid:user.uid,data:shot})});return id}
   catch(e){last=e;if(e?.code!=='permission-denied')throw e}} // that name is taken: the next one
  throw Error('오늘은 더 보낼 수 없어요(하루 '+A_DAY+'건까지). 내일 다시 보내 주세요.',{cause:last})}
 async function list(max=200){admin();const q=await api.getDocsFromServer(api.query(coll(),api.orderBy('at','desc'),api.limit(max)));return q.docs.map(d=>{const x=d.data();return{...x,id:d.id,at:x.at?.toMillis?.()||0}})}
 async function fresh(){admin();return(await api.getCountFromServer(api.query(coll(),api.where('status','==','new')))).data().count}
 async function shot(id){admin();const d=await api.getDocFromServer(ref('reportShots',id)),v=d.exists()?d.data().data:'';return /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v)?v:''}
 async function settle(id,done){admin();await api.runTransaction(fs,async tx=>{tx.update(ref('reports',id),{status:done?'done':'new'})})}
 async function remove(row){admin();await api.runTransaction(fs,async tx=>{tx.delete(ref('reports',row.id));if(row.shot)tx.delete(ref('reportShots',row.id))})}
 return{send,list,fresh,shot,settle,remove}}

// ── no internet or not signed in: kept on this device and sent the next time it can be
const waiting=()=>{try{const v=JSON.parse(localStorage.getItem(OUT)||'[]');return Array.isArray(v)?v:[]}catch{return[]}};
const keep=l=>{try{l.length?localStorage.setItem(OUT,JSON.stringify(l)):localStorage.removeItem(OUT);return true}catch{return false}};
export async function sendWaiting(reports){const l=waiting();let n=0;while(l.length&&reports){try{await reports.send(l[0]);l.shift();keep(l);n++}catch(e){console.warn('waiting report',e?.message);break}}return n}
export async function sendOrKeep(reports,r){if(reports&&navigator.onLine!==false)try{await reports.send(r);return 'sent'}catch(e){if(!['unavailable','deadline-exceeded','unauthenticated','failed-precondition'].includes(e?.code))throw e}
 const l=waiting();if(l.length>=5)throw Error('아직 못 보낸 신고가 5건 있어요. 로그인하고 인터넷에 연결하면 먼저 보내져요.');if(!keep([...l,r])&&!(r.shot&&keep([...l,{...r,shot:''}])))throw Error('기기에 저장 공간이 없어 신고를 적어 두지 못했어요.');return 'kept'}

// ── the window
async function readShot(file){if(!/^image\//.test(file.type))throw Error('사진 파일을 골라 주세요.');const bmp=await createImageBitmap(file).catch(()=>{throw Error('이 사진은 읽을 수 없어요. 화면을 캡처한 사진을 골라 주세요.')});let side=1600;
 for(;;){const k=Math.min(1,side/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(bmp.width*k));c.height=Math.max(1,Math.round(bmp.height*k));const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(bmp,0,0,c.width,c.height);const out=c.toDataURL('image/jpeg',.8);c.width=c.height=1;if(out.length<=SHOT_MAX||side<500){bmp.close?.();if(out.length>SHOT_MAX)throw Error('사진이 너무 커요.');return out}side*=.75}}
let draft={text:'',shot:''};
// o: {ask, toast, reports: () → makeReports or null, where, app}
export function reportWindow(o,start=''){const info=aboutNow(o.where,o.app);if(start&&!draft.text)draft.text=start;let busy=false;
 return o.ask('오류 신고','<div class="report-form"><textarea id="reportText" rows="5" maxlength="'+TEXT_MAX+'" placeholder="무엇을 하다가 어떻게 됐나요?&#10;예) 덱을 눌렀는데 아무 반응이 없어요" aria-label="무엇이 이상했나요">'+esc(draft.text)+'</textarea><div class="report-shot"></div><input id="reportFile" type="file" accept="image/*" hidden><details><summary>함께 보내는 정보</summary><p class="small muted">'+[info.device,'앱 버전 '+info.app,'보던 화면: '+info.where,'계정 번호(같은 사람인지 알아보는 용도, 이메일 아님)'].map(esc).join('<br>')+(info.errors?'<br>최근 오류<br><code>'+esc(info.errors).replace(/\n/g,'<br>')+'</code>':'')+'</p></details><p class="small muted">관리자만 볼 수 있어요. 카드 내용과 이메일은 보내지 않아요.</p><p class="report-bad small" role="alert" hidden></p><div class="row between"><button type="button" class="report-pick">'+icon('image')+' 화면 사진 넣기</button><button type="button" class="primary report-send">보내기</button></div></div>',{info:true,onOpen(){
  const box=document.querySelector('#modalBody .report-form'),q=s=>box.querySelector(s),text=q('#reportText'),bad=m=>{const e=q('.report-bad');e.textContent=m||'';e.hidden=!m};
  const shots=()=>{q('.report-shot').innerHTML=draft.shot?'<img src="'+draft.shot+'" alt="넣은 화면 사진"><button type="button" class="report-drop">사진 빼기</button>':'';q('.report-pick').hidden=!!draft.shot;const b=q('.report-drop');if(b)b.onclick=()=>{draft.shot='';shots()}};shots();
  const take=async f=>{if(!f)return;bad('');try{draft.shot=await readShot(f);shots()}catch(e){bad(e.message)}};
  text.oninput=()=>{draft.text=text.value;bad('')};text.onpaste=e=>{const f=[...e.clipboardData?.files||[]].find(x=>/^image\//.test(x.type));if(f){e.preventDefault();take(f)}};q('.report-pick').onclick=()=>q('#reportFile').click();q('#reportFile').onchange=e=>take(e.target.files[0]);
  q('.report-send').onclick=async e=>{if(busy)return;if(!text.value.trim()){bad('무엇이 이상했는지 적어 주세요.');text.focus();return}busy=true;const b=e.currentTarget;b.disabled=true;b.textContent='보내는 중…';bad('');
   try{const how=await sendOrKeep(o.reports(),{text:text.value,shot:draft.shot,...info});draft={text:'',shot:''};if(box.isConnected)document.querySelector('#modal').close('ok');o.toast(how==='sent'?'신고를 보냈어요. 고마워요!':'지금은 보낼 수 없어 적어 뒀어요. 로그인하고 인터넷에 연결되면 저절로 보내요.')}
   catch(err){bad(err?.code==='resource-exhausted'?'오늘 서버 사용량이 다 찼어요. 내일 다시 보내 주세요.':err?.message||'보내지 못했어요. 다시 눌러 주세요.');b.disabled=false;b.textContent='보내기'}finally{busy=false}}}})}

// ── 신고함 (the admin's page)
export const box={rows:null,count:0,loading:false,error:'',view:'new',shots:new Map()};
export function forget(){box.rows=null;box.count=0;box.error='';box.shots.clear()} // another account
const when=t=>t?new Date(t).toLocaleString('ko-KR',{month:'long',day:'numeric',hour:'numeric',minute:'2-digit'}):'';
const people=rows=>{const m=new Map();for(const r of [...rows].reverse())if(!m.has(r.uid))m.set(r.uid,m.size+1);return m};
export const asText=(r,n)=>'['+when(r.at)+'] 사용자 '+n+' · '+r.device+' · 앱 '+r.app+' · '+r.where+(r.shot?' · 사진 있음':'')+'\n'+r.text+(r.errors?'\n(오류 기록)\n'+r.errors:'');
export const allText=(rows=box.rows||[])=>{const who=people(box.rows||[]);return rows.map(r=>asText(r,who.get(r.uid))).join('\n\n---\n\n')};
export const shown=()=>(box.rows||[]).filter(r=>(r.status==='done')===(box.view==='done'));
export function reportsView(){const all=box.rows||[],n=all.filter(r=>r.status!=='done').length,list=shown(),who=people(all),tab=(v,t,k)=>'<button type="button" class="'+(box.view===v?'active':'')+'" aria-pressed="'+(box.view===v)+'" data-action="reports-view" data-value="'+v+'">'+t+' '+k+'</button>';
 return '<div class="row between"><h1>신고함</h1><button type="button" data-action="reports-load"'+(box.loading?' disabled':'')+'>'+(box.loading?'불러오는 중…':'새로고침')+'</button></div><div class="row between report-tools"><div class="report-tabs">'+tab('new','새 신고',n)+tab('done','해결됨',all.length-n)+'</div>'+(list.length?'<button type="button" data-action="reports-copy">'+icon('copy')+' 모두 복사</button>':'')+'</div>'
  +(box.error?'<p class="panel report-bad" role="alert">'+esc(box.error)+'</p>':'')+(box.rows===null?box.error?'':'<p class="panel muted" role="status">신고를 불러오는 중…</p>':!list.length?'<p class="panel muted">'+(box.view==='new'?'새 신고가 없어요.':'해결한 신고가 없어요.')+'</p>':'<div class="stack report-list">'+list.map(r=>'<article class="panel report" data-report="'+esc(r.id)+'"><p class="report-text">'+esc(r.text).replace(/\n/g,'<br>')+'</p>'+(r.shot?box.shots.has(r.id)?'<img class="report-pic" src="'+box.shots.get(r.id)+'" alt="신고한 사람이 넣은 화면 사진">':'<button type="button" data-action="reports-shot" data-id="'+esc(r.id)+'">'+icon('image')+' 화면 사진 보기</button>':'')
   +'<p class="small muted">'+esc(when(r.at))+' · 사용자 '+who.get(r.uid)+' · '+esc(r.device)+' · 앱 '+esc(r.app)+' · '+esc(r.where)+'</p>'+(r.errors?'<details><summary>오류 기록</summary><code>'+esc(r.errors).replace(/\n/g,'<br>')+'</code></details>':'')
   +'<div class="row report-acts"><button type="button" class="'+(r.status==='done'?'':'primary')+'" data-action="reports-settle" data-id="'+esc(r.id)+'">'+(r.status==='done'?'새 신고로 되돌리기':'해결했어요')+'</button><button type="button" data-action="reports-copy" data-id="'+esc(r.id)+'">복사</button><button type="button" class="danger" data-action="reports-remove" data-id="'+esc(r.id)+'">삭제</button></div></article>').join('')+'</div>')}
