// 접속하자마자 받기 (사용자 2026-12-25 '속도가 1순위'): documents are read with plain requests (Firestore REST batchGet) instead of the SDK's live channel.
//  · one request brings several documents, compressed (the text of a library is ~8 times smaller on the way), without opening the channel first
//  · on a phone the live channel goes silent when Safari was in the background, and what was asked on it waited for up to 40 s. Here every request is watched:
//    no byte for a while, a dropped line, or the page coming back from the background → the same documents are asked for again at once. What has
//    arrived stays, so a download goes on where it was.
// Reading only. Saves stay with the SDK's transactions. account.mjs falls back to the SDK when this cannot be used.
const value=v=>{if(!v||typeof v!=='object')return null;
 if('stringValue' in v)return v.stringValue;if('integerValue' in v)return Number(v.integerValue);if('doubleValue' in v)return Number(v.doubleValue);if('booleanValue' in v)return v.booleanValue;
 if('mapValue' in v)return fields(v.mapValue.fields);if('arrayValue' in v)return(v.arrayValue.values||[]).map(value);if('timestampValue' in v)return v.timestampValue;return null};
export const fields=f=>{const o={};for(const k in f||{})Object.defineProperty(o,k,{value:value(f[k]),enumerable:true,writable:true,configurable:true});return o};
const fail=(message,code)=>Object.assign(Error(message),{code}),pause=ms=>new Promise(r=>setTimeout(r,ms));
export function makeReader({project,token,host='https://firestore.googleapis.com',request=(...a)=>fetch(...a),page=typeof document==='undefined'?null:document,net=typeof navigator==='undefined'?null:navigator,win=typeof window==='undefined'?null:window,lanes=6,group=8,stall=8000,tries=4,waits=[250,700,1500]}={}){
 const root='projects/'+project+'/databases/(default)/documents/',url=host+'/v1/projects/'+project+'/databases/(default)/documents:batchGet';
 const queue=[],flying=new Set();let soon=0,busy=0,hiddenAt=0;
 // the same document asked for twice at the same moment is one read
 // size, tick: how big the document's text is (the list says) and who wants to know how much of it is here (0–1) while it is still coming
 function get(path,mask=null,{size=0,tick=null}={}){return new Promise((ok,no)=>{const m=mask?mask.join():'',same=queue.find(x=>x.path===path&&x.m===m);if(same){same.waiting.push([ok,no]);if(tick)same.ticks.push(tick);return}queue.push({path,m,mask,size,ticks:tick?[tick]:[],waiting:[[ok,no]]});if(!soon)soon=setTimeout(()=>{soon=0;pump()},0)})}
 function pump(){while(busy<lanes&&queue.length){const m=queue[0].m,room=lanes-busy,n=Math.min(group,Math.max(1,Math.ceil(queue.length/room))),part=[];
   for(let i=0;i<queue.length&&part.length<n;)if(queue[i].m===m)part.push(queue.splice(i,1)[0]);else i++;
   busy++;send(part).then(got=>{for(const x of part)for(const [ok] of x.waiting)ok(got.get(x.path)??null)},e=>{for(const x of part)for(const [,no] of x.waiting)no(e)}).finally(()=>{busy--;pump()})}}
 const until=(target,name,test,ms)=>new Promise(r=>{if(!target||test())return r();let t=0;const done=()=>{if(!test())return;clearTimeout(t);target.removeEventListener(name,done);r()};target.addEventListener(name,done);if(ms)t=setTimeout(()=>{target.removeEventListener(name,done);r()},ms)});
 const visible=()=>until(page,'visibilitychange',()=>!page.hidden),online=()=>until(win,'online',()=>net?.onLine!==false,2500);
 async function send(part){let n=0,renew=false;
  for(;;){const job={c:new AbortController(),at:Date.now(),again:false},gone=new Promise((_,no)=>job.c.signal.addEventListener('abort',()=>no(fail('network timeout','unavailable')),{once:true}));gone.catch(()=>{});
   let idle=0;const alive=()=>{job.at=Date.now();clearTimeout(idle);idle=setTimeout(()=>job.c.abort(),stall)};flying.add(job);
   try{if(net?.onLine===false){await online();if(net.onLine===false)throw fail('offline','offline')}
    alive();const t=await Promise.race([token(renew),gone]);if(!t)throw fail('not signed in','unauthenticated');
    const r=await Promise.race([request(url,{method:'POST',signal:job.c.signal,headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({documents:part.map(x=>root+x.path),...(part[0].mask?{mask:{fieldPaths:part[0].mask}}:{})})}),gone]);alive();
    if(!r.ok)throw await said(r,gone);
    let text='';if(r.body?.getReader){const rd=r.body.getReader(),d=new TextDecoder(),whole=part.reduce((n,x)=>n+x.size,0)*1.12;let here=0;for(;;){const {done,value:v}=await Promise.race([rd.read(),gone]);if(done)break;alive();here+=v.length;if(whole)for(const x of part)for(const f of x.ticks)f(Math.min(.98,here/whole)); /* the answer is a little longer than the pieces in it: quotes written as \" */text+=d.decode(v,{stream:true})}text+=d.decode()}else text=await Promise.race([r.text(),gone]);
    const got=new Map();for(const x of JSON.parse(text)){if(x.error)throw kind(x.error.code,x.error);if(x.found)got.set(x.found.name.slice(root.length),fields(x.found.fields));else if(x.missing)got.set(x.missing.slice(root.length),null)}
    if(part.some(x=>!got.has(x.path)))throw fail('short answer','unavailable');return got
   }catch(e){
    if(e?.code==='offline')throw fail('offline','unavailable');
    if(e?.code==='expired'&&!renew){renew=true;continue}
    if(e?.code&&typeof e.code==='string'&&e.code!=='unavailable')throw e; // refused: asking again would not help
    if(page?.hidden){clearTimeout(idle);await visible();continue} // the phone put the page to sleep: not a failure
    if(job.again)continue; // came back from the background (wake)
    if(++n>=tries)throw fail('network: '+(e?.message||e),'unavailable');clearTimeout(idle);await pause(waits[Math.min(n-1,waits.length-1)])
   }finally{clearTimeout(idle);flying.delete(job)}
  }}
 const kind=(status,e)=>{const m=e?.message||'HTTP '+status,s=e?.status||'';return status===429||s==='RESOURCE_EXHAUSTED'?fail('Quota exceeded: '+m,'resource-exhausted'):status===401||s==='UNAUTHENTICATED'?fail(m,'expired'):status>=500||status===408?fail(m,'unavailable'):fail(m,s==='PERMISSION_DENIED'?'permission-denied':'refused')};
 async function said(r,gone){let e=null;try{const j=await Promise.race([r.json(),gone]);e=(Array.isArray(j)?j[0]:j)?.error}catch{}return kind(r.status,e)}
 // back from the background: a request that is still alive goes on; one that says nothing in 0.6 s is asked again without waiting for its time limit
 function wake(){const jobs=[...flying],t=Date.now();if(jobs.length)setTimeout(()=>{for(const j of jobs)if(flying.has(j)&&j.at<=t){j.again=true;j.c.abort()}},600)}
 page?.addEventListener('visibilitychange',()=>{if(page.hidden)hiddenAt=Date.now();else if(hiddenAt&&Date.now()-hiddenAt>800){hiddenAt=0;wake()}});win?.addEventListener('pageshow',e=>{if(e.persisted)wake()});
 return{get,wake,get flying(){return flying.size}}
}
