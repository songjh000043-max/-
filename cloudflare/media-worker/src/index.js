// Photos, sounds and videos in Cloudflare R2 (2026-12-28). The bucket is private: every read, write and delete comes through here, with the Firebase sign-in of the one who asks.
//   shared/<hash>        the 공유 드라이브's: anyone signed in reads, only the admin writes (the same rule as firestore.rules sharedAdmin)
//   users/<uid>/<hash>   one account's own: only that account
// No packages, no secrets. The page's side is public/v2/r2.mjs; tests: tests/r2.test.mjs.
const MAX_FILE=32*1024*1024,MAX_ASK=500,MAX_SHARE=30; // not exported: Cloudflare starts a program only when everything its main file exports is a function (found on the real runtime, in review)
const HASH=/^[a-f0-9]{64}$/,UID=/^[A-Za-z0-9_-]{1,128}$/,PREFIX=/^data:[a-z0-9.+-]+\/[a-z0-9.+-]+(?:;[a-z0-9-]+=[^;,]+)*;base64,$/i;
const JWKS='https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const fail=(status,message,more)=>Object.assign(Error(message),{status,more});

// ── who is asking: a Firebase ID token (RS256), checked against Google's public keys ─────────────────────────────────
export function makeKeys({fetchImpl=(...a)=>fetch(...a),now=Date.now}={}){
  let keys=new Map(),until=0,asked=-Infinity,job=null;
  const renew=()=>job??=(async()=>{asked=now();let r;try{r=await fetchImpl(JWKS);if(!r.ok)throw Error('keys '+r.status);r={list:(await r.json()).keys||[],age:r.headers.get('cache-control')||''}}catch(e){if(keys.size){until=now()+60e3;return}throw fail(503,'keys')} // Google does not answer: the keys at hand are used on; without any it is no fault of the one who asks
    const next=new Map();for(const k of r.list)if(k.kty==='RSA'&&k.kid)next.set(k.kid,await crypto.subtle.importKey('jwk',{kty:'RSA',n:k.n,e:k.e,alg:'RS256',ext:true},{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']));
    keys=next;until=now()+Number(/max-age=(\d+)/.exec(r.age)?.[1]||300)*1000})().finally(()=>{job=null});
  // a name that is not known: Google may have changed its keys. Asked again once, and not for every made-up name (at most every 30 s)
  return async kid=>{let fresh=false;if(now()>=until){await renew();fresh=true}if(!keys.has(kid)&&!fresh&&now()-asked>=30e3)await renew();return keys.get(kid)||null}
}
const bytesOf=s=>{const b=atob(s.replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))};
const jsonOf=s=>JSON.parse(new TextDecoder().decode(bytesOf(s)));
export async function verifyToken(token,env,{keys,now=Date.now}){
  try{
    const parts=String(token||'').split('.');if(parts.length!==3||parts.some(p=>!/^[A-Za-z0-9_-]+$/.test(p)))throw fail(401,'token');
    const head=jsonOf(parts[0]),p=jsonOf(parts[1]),t=now()/1000,project=env.FIREBASE_PROJECT_ID;
    if(head.alg!=='RS256'||typeof head.kid!=='string'||!head.kid)throw fail(401,'token');
    if(!project||p.aud!==project||p.iss!=='https://securetoken.google.com/'+project)throw fail(401,'token');
    if(!(typeof p.exp==='number'&&p.exp>t)||!(typeof p.iat==='number'&&p.iat<=t+60))throw fail(401,'token');
    if(typeof p.sub!=='string'||!UID.test(p.sub))throw fail(401,'token');
    const key=await keys(head.kid);if(!key||!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,bytesOf(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))throw fail(401,'token');
    return p
  }catch(e){throw e.status?e:fail(401,'token')}
}
export async function isAdmin(p,env){
  if(p.email_verified!==true||typeof p.email!=='string'||!env.SHARED_ADMIN_HASH)return false;
  const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('cards:'+p.email.toLowerCase()));
  return[...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('')===env.SHARED_ADMIN_HASH
}

// ── how much may be kept (2026-12-28 사용자 확정). Studying, reading and cards of text are not counted at all; the admin is free of all three ──────
//   one person: 200MB in all, 2,000 new files a day (UTC) · everybody together: 9GB of the 10GB that are free
// Nothing is written down per upload: R2 takes about one write a second for one name, and five files go up at a time. What one person has, and what of it came today, is read from the list of
// their files (size and time are in it); what was sent today and taken away again leaves a mark. The whole bucket is counted a few pages at a time into _meta/, which no address reaches.
const USER_MAX_BYTES=200*1024*1024,USER_DAILY_MAX_UPLOADS=2000,BUCKET_MAX_BYTES=9*1024*1024*1024,BUCKET_KEY='_meta/bucket_bytes.json';
export function makeLimits({now=Date.now}={}){
  const users=new Map();let all=null,counting=null,wrote=-Infinity,flying=0,turn=0;const day=t=>new Date(t).toISOString().slice(0,10),markAt=(uid,d)=>'_meta/daily/'+d+'/'+uid+'/';
  // One person: what the bucket's own list says (bytes, files of today), and the files this program let in that the list cannot know yet (open) — those still on their way, and those
  // that ended after the counting began. Counted again after a minute; after five seconds when it is getting full or much came in here, as another copy of this program may have let in as much.
  const sum=p=>{let bytes=p.bytes,count=p.count;for(const e of p.open)if(!e.end||e.end>p.began){bytes+=e.n;if(e.d===p.d)count++}return{bytes,count}};
  async function usage(env,uid){const d=day(now());let p=users.get(uid);if(!p||p.d!==d){if(users.size>500)for(const [k,v] of users)if(![...v.open].some(e=>!e.end))users.delete(k);users.set(uid,p={d,bytes:0,count:0,began:0,at:-Infinity,next:null,job:null,open:p?.open||new Set()})}
    const u=sum(p),busy=u.bytes>USER_MAX_BYTES*.75||u.count>USER_DAILY_MAX_UPLOADS*.75||u.bytes-p.bytes>USER_MAX_BYTES*.1||u.count-p.count>USER_DAILY_MAX_UPLOADS*.1;
    if(p.next||now()-p.at>=(busy?5e3:60e3))await(p.job??=(async()=>{ // five pages of the list at a time, so that no single request has much to do
      const n=p.next||{bytes:0,count:0,began:++turn,at:now()};let cursor=n.cursor;for(let i=0;i<5;i++){const l=await env.MEDIA.list({prefix:'users/'+uid+'/',cursor,limit:1000});for(const o of l.objects){n.bytes+=o.size;if(day(+new Date(o.uploaded))===d)n.count++}cursor=l.truncated?l.cursor:undefined;if(!cursor)break}
      if(cursor){n.cursor=cursor;p.next=n;p.bytes=Math.max(p.bytes,n.bytes);p.count=Math.max(p.count,n.count);return}
      do{const l=await env.MEDIA.list({prefix:markAt(uid,d),cursor,limit:1000});n.count+=l.objects.length;cursor=l.truncated?l.cursor:undefined}while(cursor);
      p.next=null;p.bytes=n.bytes;p.count=n.count;p.began=n.began;p.at=n.at;for(const e of p.open)if(e.end&&e.end<=p.began)p.open.delete(e)})().finally(()=>{p.job=null}));
    return p}
  // everybody's: the last whole count, with what this program added or took since. Counted again after an hour (ten minutes when it is getting full), five pages at a time
  async function total(env){
    if(!all){let had=null;try{had=await (await env.MEDIA.get(BUCKET_KEY))?.json?.()}catch{}all??=Number.isFinite(had?.bytes)?had:{bytes:0,at:0}}
    if(all.next||now()-all.at>(all.bytes>7*1024**3?600e3:3600e3))await(counting??=(async()=>{const n=all.next||{sum:0};let cursor=n.cursor;for(let i=0;i<5;i++){const l=await env.MEDIA.list({cursor,limit:1000});for(const o of l.objects)if(!o.key.startsWith('_meta/'))n.sum+=o.size;cursor=l.truncated?l.cursor:undefined;if(!cursor)break}
      if(cursor)all={...all,bytes:Math.max(all.bytes,n.sum),next:{cursor,sum:n.sum}};else all={bytes:n.sum,at:now()};wrote=-Infinity;await keep(env)})().finally(()=>{counting=null}));
    return all.bytes+flying}
  async function keep(env){if(!all||now()-wrote<5e3)return;wrote=now();try{await env.MEDIA.put(BUCKET_KEY,JSON.stringify(all),{httpMetadata:{contentType:'application/json'}})}catch(e){console.warn('bucket count',e?.message||e)}} // refused when many write at once: the next one, or the next count, puts it right
  // what was sent today and is no longer in the list under its own name (taken away again, written over) still counts for today
  const mark=(env,uid,hash)=>env.MEDIA.put(markAt(uid,day(now()))+hash+'-'+crypto.randomUUID(),'');
  return{
    // room for n bytes, or an error that says which limit. The room is taken at once — the files sent beside this one see it. → end(ok): it is there now, or the room is given back
    async take(env,uid,n){const p=await usage(env,uid);await total(env);const u=sum(p); // nothing waits between here and the room being taken
      if(u.bytes+n>USER_MAX_BYTES)throw fail(413,'USER_QUOTA_EXCEEDED',{usedBytes:u.bytes,limitBytes:USER_MAX_BYTES});
      if(u.count>=USER_DAILY_MAX_UPLOADS)throw fail(429,'DAILY_UPLOAD_LIMIT',{count:u.count,limit:USER_DAILY_MAX_UPLOADS});
      if(all.bytes+flying+n>BUCKET_MAX_BYTES)throw fail(507,'BUCKET_QUOTA_EXCEEDED',{limitBytes:BUCKET_MAX_BYTES});
      const e={n,d:p.d,end:0};p.open.add(e);flying+=n;return ok=>{flying-=n;if(ok)e.end=++turn;else p.open.delete(e)}},
    mark,
    async added(env,n){if(all)all.bytes=Math.max(0,all.bytes+n);await keep(env)},
    async gone(env,uid,hash,o){if(day(+new Date(o.uploaded))===day(now()))await mark(env,uid,hash);const p=users.get(uid);if(p){p.at=-Infinity;p.next=null}if(all)all.bytes=Math.max(0,all.bytes-o.size);await keep(env)}
  }
}

// ── answers ───────────────────────────────────────────────────────────────────────────────────────────────────────
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const allowed=(request,env)=>{const o=request.headers.get('Origin');return o&&String(env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean).includes(o)?o:null};
function withCors(res,origin){res.headers.set('Vary','Origin');res.headers.set('X-Content-Type-Options','nosniff');if(origin){res.headers.set('Access-Control-Allow-Origin',origin);res.headers.set('Access-Control-Expose-Headers','X-Original-Data-URL-Prefix, X-DC-Raw')}return res}

async function put(request,env,key,{limits,uid=null}){ // uid: whose room it takes; null = the admin, who is not limited
  const n=request.headers.get('Content-Length');if(!/^\d+$/.test(n||'')||Number(n)<=0||!request.body)throw fail(400,'length');if(Number(n)>MAX_FILE)throw fail(413,'too big');
  const raw=request.headers.get('X-DC-Raw')==='1',prefix=request.headers.get('X-Original-Data-URL-Prefix')||'';
  if(raw?prefix!=='':prefix.length>200||!PREFIX.test(prefix))throw fail(400,'prefix');
  const type=raw?'application/x-dc-raw':/^data:([^;,]+)/i.exec(prefix)[1].toLowerCase(); // the kind comes from the checked prefix, not from what the request calls itself
  const size=Number(n),had=await env.MEDIA.head(key);if(had&&had.size===size)return json({ok:true}); // a name is the hash of what is in it: it is there
  const end=uid===null?null:await limits.take(env,uid,size);
  // streamed: a 30MB video is never whole in this program's memory
  try{await env.MEDIA.put(key,request.body,{httpMetadata:{contentType:type},customMetadata:raw?{raw:'1'}:{prefix}})}catch(e){end?.(false);throw e}
  end?.(true);if(had&&end)await limits.mark(env,uid,key.split('/').at(-1));await limits.added(env,size-(had?.size||0));
  return json({ok:true})
}
async function get(env,key){
  const o=await env.MEDIA.get(key);if(!o)throw fail(404,'not found');
  const h=new Headers({'Content-Type':o.httpMetadata?.contentType||'application/octet-stream','Cache-Control':'private, max-age=31536000, immutable'});if(Number.isFinite(o.size))h.set('Content-Length',String(o.size));
  if(o.customMetadata?.raw==='1')h.set('X-DC-Raw','1');else if(o.customMetadata?.prefix)h.set('X-Original-Data-URL-Prefix',o.customMetadata.prefix);
  return new Response(o.body,{headers:h})
}
async function names(request,max){
  const n=Number(request.headers.get('Content-Length')||0);if(n>65536)throw fail(413,'too big');
  let q=null;try{q=JSON.parse(await request.text())}catch{throw fail(400,'json')}
  const list=q?.hashes;if(!Array.isArray(list)||list.length>max||!list.every(h=>typeof h==='string'&&HASH.test(h)))throw fail(400,'hashes');
  return{scope:q.scope,all:[...new Set(list)]}
}
// The admin puts photos of their own on the 공유 드라이브: copied inside the bucket, so nothing has to be sent from the device a second time (2026-12-30 '업로드 속도가 너무 느린데').
// → [name, size] of each that is there now; one that is not among the admin's own, or could not be copied, is left out and the page sends it itself.
// Three at a time: a program may hold six lines open, and each copy reads and writes.
async function share(request,env,p,limits){
  const{all}=await names(request,MAX_SHARE),have=[];let i=0,added=0;
  await Promise.all([0,1,2].map(async()=>{while(i<all.length){const h=all[i++];try{const o=await env.MEDIA.get('users/'+p.sub+'/'+h);if(!o)continue;
    await env.MEDIA.put('shared/'+h,o.body,{httpMetadata:{contentType:o.httpMetadata?.contentType||'application/octet-stream'},customMetadata:o.customMetadata||{}});have.push([h,o.size]);added+=o.size}catch(e){console.error('share',e?.message||e)}}}));
  if(added)await limits.added(env,added);return json({have})
}
async function exists(request,env,p){
  const{scope,all}=await names(request,MAX_ASK);if(!['shared','mine'].includes(scope))throw fail(400,'hashes');
  const at=scope==='shared'?'shared/':'users/'+p.sub+'/',have=new Set();let i=0;
  await Promise.all(Array.from({length:Math.min(20,all.length)},async()=>{while(i<all.length){const h=all[i++];if(await env.MEDIA.head(at+h))have.add(h)}}));
  return json({have:all.filter(h=>have.has(h))})
}

export async function handleRequest(request,env,deps){
  const origin=allowed(request,env),url=new URL(request.url),m=request.method,{limits}=deps;
  try{
    if(request.headers.get('Origin')&&!origin)throw fail(403,'origin');
    if(m==='OPTIONS')return withCors(new Response(null,{status:204,headers:{'Access-Control-Allow-Methods':'GET, PUT, DELETE, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type, X-Original-Data-URL-Prefix, X-DC-Raw','Access-Control-Max-Age':'86400'}}),origin);
    if(url.pathname==='/health')return withCors(json({ok:true}),origin);
    const p=await verifyToken(/^Bearer ([^\s]+)$/i.exec(request.headers.get('Authorization')||'')?.[1],env,deps),path=url.pathname.split('/').slice(1);
    if(url.pathname==='/media/exists'){if(m!=='POST')throw fail(405,'method');return withCors(await exists(request,env,p),origin)}
    if(url.pathname==='/media/share'){if(m!=='POST')throw fail(405,'method');if(!await isAdmin(p,env))throw fail(403,'admin only');return withCors(await share(request,env,p,limits),origin)}
    let key,hash=path.at(-1),write=true;const admin=await isAdmin(p,env);
    if(path[0]==='media'&&path[1]==='shared'&&path.length===3){if(!HASH.test(path[2]))throw fail(400,'hash');key='shared/'+path[2];write=admin}
    else if(path[0]==='media'&&path[1]==='users'&&path.length===4){let uid='';try{uid=decodeURIComponent(path[2])}catch{}if(uid!==p.sub)throw fail(403,'not yours');if(!HASH.test(path[3]))throw fail(400,'hash');key='users/'+p.sub+'/'+path[3]}
    else throw fail(404,'not found');
    if(m==='GET')return withCors(await get(env,key),origin);
    if(m!=='PUT'&&m!=='DELETE')throw fail(405,'method');
    if(!write)throw fail(403,'admin only');
    if(m==='PUT')return withCors(await put(request,env,key,{limits,uid:admin?null:p.sub}),origin);
    const had=await env.MEDIA.head(key);if(had){await env.MEDIA.delete(key);if(admin)await limits.added(env,-had.size);else await limits.gone(env,p.sub,hash,had)}return withCors(json({ok:true}),origin)
  }catch(e){if(!e.status)console.error('media-worker',e?.message||e);return withCors(json({error:e.status?e.message:'server',...e.more},e.status||500),origin)}
}
const deps={keys:makeKeys(),limits:makeLimits(),now:Date.now};
export default{fetch:(request,env)=>handleRequest(request,env,deps)};
