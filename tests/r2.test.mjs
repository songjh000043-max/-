// 사진 분리 저장 (2026-12-28): the Worker that guards the bucket, and the page's side of it. How lists with R2 entries are saved and read: v2.test.mjs '사진 분리'.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cloudflare,sha,HOME,BOSS} from './r2-bed.mjs';
import * as WORKER from '../cloudflare/media-worker/src/index.js';
const MAX_FILE=32*1024*1024;
import {makeR2,packUp} from '../public/v2/r2.mjs';
import {R2_URL} from '../public/v2/r2-config.mjs';
const K=sha('a'),PNG={'X-Original-Data-URL-Prefix':'data:image/png;base64,'},bytes=new Uint8Array([1,2,3,250]);

test('R2 Worker: only a true, current Firebase sign-in of this project gets in',async()=>{
 const c=cloudflare(),at=(as,o)=>c.call('/media/users/u1/'+K,{as,...o}).then(r=>r.status);
 assert.equal((await c.call('/health')).status,200);assert.equal(await at(undefined),401);assert.equal(await at(c.token()),404); // let in: there is nothing yet
 const t=Math.floor(Date.now()/1000);for(const [why,x] of Object.entries({old:c.token({exp:t-1}),project:c.token({aud:'p2'}),issuer:c.token({iss:'https://securetoken.google.com/p2'}),future:c.token({iat:t+600}),nobody:c.token({sub:''}),odd:c.token({sub:'a/../b'}),number:c.token({sub:7}),unsigned:c.token({},{alg:'none'}),hmac:c.token({},{alg:'HS256'}),forged:c.token({},{sign:'k9'}),unknown:c.token({},{kid:'k8'}),noexp:c.token({exp:undefined}),junk:'a.b.c',empty:'..'}))assert.equal(await at(x),401,why);
 const [h,,s]=c.token().split('.'),other=c.token({sub:'u1',email:BOSS}).split('.')[1];assert.equal(await at([h,other,s].join('.')),401,'another text under the same signature')
});
test('R2 Worker: Google\'s new keys are taken in; made-up key names do not ask again and again',async()=>{
 const c=cloudflare();await c.call('/media/users/u1/'+K,{as:c.token()});assert.equal(c.count.keys,1);c.served.add('k2');c.forward(31e3);assert.equal((await c.call('/media/users/u1/'+K,{as:c.token({},{kid:'k2'})})).status,404);assert.equal(c.count.keys,2);
 for(let i=0;i<5;i++)assert.equal((await c.call('/media/users/u1/'+K,{as:c.token({},{kid:'no'+i,sign:'k1'})})).status,401);assert.equal(c.count.keys,2);c.forward(3700e3);assert.equal((await c.call('/media/users/u1/'+K,{as:c.token()})).status,404);assert.equal(c.count.keys,3)
});
test('R2 Worker: only our own addresses may ask from a page',async()=>{
 const c=cloudflare(),bad=await c.call('/health',{origin:'https://evil.example'});assert.equal(bad.status,403);assert.equal(bad.headers.get('Access-Control-Allow-Origin'),null);assert.equal(bad.headers.get('Vary'),'Origin');assert.equal((await c.call('/health',{origin:HOME+'.evil.example'})).status,403);
 const ok=await c.call('/media/shared/'+K,{method:'OPTIONS'});assert.equal(ok.status,204);assert.equal(ok.headers.get('Access-Control-Allow-Origin'),HOME);assert.match(ok.headers.get('Access-Control-Allow-Headers'),/Authorization.*X-DC-Raw/);assert.match(ok.headers.get('Access-Control-Allow-Methods'),/PUT.*DELETE/);assert.match(ok.headers.get('Access-Control-Expose-Headers'),/X-Original-Data-URL-Prefix/);
 const no=await c.call('/media/users/u1/'+K);assert.equal(no.status,401);assert.equal(no.headers.get('Access-Control-Allow-Origin'),HOME,'the page can read why')
});
test('R2 Worker: the shared photos are read by everyone signed in and written by the admin only; one\'s own by nobody else',async()=>{
 const c=cloudflare(),boss=c.token({sub:'b',email:BOSS.toUpperCase()}),u=c.token(),put=(path,as)=>c.call(path,{method:'PUT',as,body:bytes,headers:PNG}).then(r=>r.status),s='/media/shared/'+K;
 assert.equal(await put(s,u),403);assert.equal(await put(s,c.token({email:BOSS,email_verified:false})),403);assert.equal(await put(s,c.token({email:BOSS,email_verified:'true'})),403);assert.equal(c.stored().length,0);assert.equal(await put(s,boss),200);
 const r=await c.call(s,{as:u});assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, max-age=31536000, immutable');assert.equal(r.headers.get('Content-Type'),'image/png');assert.equal(r.headers.get('X-Original-Data-URL-Prefix'),PNG['X-Original-Data-URL-Prefix']);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),bytes);
 assert.equal((await c.call(s,{method:'DELETE',as:u})).status,403);assert.equal((await c.call(s,{method:'DELETE',as:boss})).status,200);assert.equal(c.stored().length,0);
 const mine='/media/users/u1/'+K;assert.equal(await put(mine,u),200);assert.deepEqual([...c.stored()],['users/u1/'+K]);for(const [m,as] of [['GET',c.token({sub:'u2'})],['PUT',boss],['DELETE',boss]])assert.equal((await c.call(mine,{method:m,as,...(m==='PUT'&&{body:bytes,headers:PNG})})).status,403,m);
 for(const p of ['/media/users/u2%2F..%2Fu1/'+K,'/media/users/../shared/'+K])assert.notEqual(await put(p,u),200,p);assert.equal((await c.call(mine,{method:'DELETE',as:u})).status,200);assert.equal(c.stored().length,0)
});
test('R2 Worker: odd names, sizes and headers are refused; a question about many files is answered in one',async()=>{
 const c=cloudflare(),u=c.token(),at='/media/users/u1/',put=(o,k=K)=>c.call(at+k,{method:'PUT',as:u,body:bytes,headers:{...PNG,...o}}).then(r=>r.status);
 for(const k of ['x',K.toUpperCase(),K+'0','..%2F'+K])assert.ok([400,404].includes(await put({},k)),k);assert.equal(await put({'Content-Length':String(MAX_FILE+1)}),413);assert.equal(await put({'Content-Length':'0'}),400);assert.equal(await put({'Content-Length':'abc'}),400);
 for(const p of ['','text','data:image/png,','data:image/png;base64,x','data:image/png;a='+'b'.repeat(200)+';base64,'])assert.equal(await put({'X-Original-Data-URL-Prefix':p}),400,p);assert.equal(await put({'X-DC-Raw':'1'}),400,'raw text has no front part');assert.equal(c.stored().length,0);assert.equal((await c.call(at+K,{method:'PATCH',as:u})).status,405);assert.equal((await c.call('/',{as:u})).status,404);
 const ks=Array.from({length:501},(_,i)=>sha('f'+i));for(const k of ks.slice(0,40))assert.equal(await put({},k),200);const ask=(scope,hashes,as=u)=>c.call('/media/exists',{method:'POST',as,body:JSON.stringify({scope,hashes})});
 assert.deepEqual((await (await ask('mine',ks.slice(20,520-20))).json()).have,ks.slice(20,40));assert.deepEqual((await (await ask('shared',ks.slice(0,30))).json()).have,[]);assert.deepEqual((await (await ask('mine',ks.slice(0,30),c.token({sub:'u2'}))).json()).have,[]);for(const [s,l] of [['mine',ks],['all',[]],['mine','x'],['mine',['../x']]])assert.equal((await ask(s,l)).status,400);assert.equal((await c.call('/media/exists',{method:'POST',as:u,body:'{'})).status,400)
});
const client=(c,o={})=>{const asked=[];return Object.assign(makeR2({baseUrl:'https://w.example/',uid:'u1',token:async f=>{asked.push(!!f);return c.token()},fetchImpl:c.fetchImpl,...o}),{asked})};
test('R2 Worker: its main file exports nothing but functions, or Cloudflare does not start it; Google not answering is no wrong sign-in',async()=>{
 for(const [n,v] of Object.entries(WORKER))assert.ok(typeof v==='function'||n==='default'&&typeof v.fetch==='function',n);
 let up=false,at=1e12;const keys=WORKER.makeKeys({now:()=>at,fetchImpl:async()=>{if(!up)throw TypeError('network');return new Response(JSON.stringify({keys:[]}))}});await assert.rejects(()=>keys('k'),{status:503});up=true;at+=1000;assert.equal(await keys('k'),null);
 const c=cloudflare(),t=c.token();assert.equal((await c.call('/media/users/u1/'+K,{as:t})).status,404);c.forward(3500e3);c.keysDown=true;c.forward(200e3);assert.equal((await c.call('/media/users/u1/'+K,{as:c.token()})).status,404,'the keys at hand are used on')
});
test('R2 Worker: 200MB and 2,000 new files a day for one person, 9GB for everybody; the admin has none of the three, what is there already counts for nothing',async()=>{
 const MB=1024*1024,put=(c,as,k,uid='u1',scope='users/'+uid)=>c.call('/media/'+scope+'/'+k,{method:'PUT',as,body:bytes,headers:PNG}),big=(c,key,n)=>c.files.set(key,{b:{length:n},uploaded:new Date(0)}),said=async r=>[r.status,await r.json()];
 {const c=cloudflare(),u=c.token();big(c,'users/u1/'+sha('big'),200*MB-6);assert.equal((await put(c,u,sha('1'))).status,200);assert.deepEqual(await said(await put(c,u,sha('2'))),[413,{error:'USER_QUOTA_EXCEEDED',usedBytes:200*MB-2,limitBytes:200*MB}]);assert.equal((await put(c,u,sha('1'))).status,200,'there already');
  assert.equal(c.count.put,1);assert.equal((await put(c,c.token({sub:'u2'}),sha('2'),'u2')).status,200,'somebody else');const boss=c.token({sub:'b',email:BOSS});big(c,'users/b/'+sha('big'),900*MB);assert.equal((await put(c,boss,sha('2'),'b')).status,200);assert.equal((await put(c,boss,sha('2'),0,'shared')).status,200);
  assert.equal((await c.call('/media/users/u1/'+sha('big'),{method:'DELETE',as:u})).status,200);assert.equal((await put(c,u,sha('2'))).status,200,'room again')}
 {const c=cloudflare(),u=c.token();for(let i=0;i<1998;i++)c.files.set('users/u1/'+sha('d'+i),{b:bytes,uploaded:new Date()});const five=await Promise.all([1,2,3,4,5].map(i=>put(c,u,sha('n'+i))));assert.deepEqual(five.map(r=>r.status).sort(),[200,200,429,429,429],'also when they come at once');assert.deepEqual(await said(await put(c,u,sha('x'))),[429,{error:'DAILY_UPLOAD_LIMIT',count:2000,limit:2000}]);
  const mine=c.stored()[0];assert.equal((await c.call('/media/'+mine,{method:'DELETE',as:u})).status,200);c.restart();assert.equal((await put(c,u,sha('x'))).status,429,'taken away again is sent all the same');assert.equal((await put(c,u,sha('n1'))).status+(await put(c,u,sha('n2'))).status>399,true);
  c.forward(864e5);assert.equal((await put(c,c.token(),sha('x'))).status,200,'the next day')}
 {const c=cloudflare(),u=c.token();for(let i=0;i<9;i++)big(c,(i%2?'shared/':'users/b/')+sha('g'+i),1024*MB-(i?0:5));assert.equal((await put(c,u,sha('1'))).status,200);assert.deepEqual(await said(await put(c,u,sha('2'))),[507,{error:'BUCKET_QUOTA_EXCEEDED',limitBytes:9*1024*MB}]);c.restart();c.forward(601e3);assert.equal((await put(c,u,sha('2'))).status,507,'another copy of the program counts for itself');assert.equal((await put(c,c.token({sub:'b',email:BOSS}),sha('2'),0,'shared')).status,200);
  // a full count is made again from what is really there; a very long list is counted over several requests
  for(const k of c.stored())if(k.startsWith('shared/'))c.files.delete(k);c.forward(3700e3);assert.equal((await put(c,c.token(),sha('3'))).status,200);for(let i=0;i<12000;i++)c.files.set('shared/'+sha('m'+i),{b:{length:MB},uploaded:new Date(0)});c.forward(3700e3);let refused=0;for(let i=0;i<4;i++)if((await put(c,c.token(),sha('4'+i))).status===507)refused++;assert.ok(refused>=2);const before=c.count.list;await put(c,c.token(),sha('49'));assert.ok(c.count.list-before<=6)}
 // the notes are nobody's to read or write, and a failed upload takes no room
 {const c=cloudflare(),u=c.token();await put(c,u,K);assert.ok(c.files.has('_meta/bucket_bytes.json'));for(const p of ['/_meta/bucket_bytes.json','/media/_meta/bucket_bytes.json','/media/shared/_meta%2Fbucket_bytes.json','/media/users/_meta/'+K,'/media/users/u1/..%2F..%2F_meta%2Fbucket_bytes.json','/media/shared/../../_meta/bucket_bytes.json'])for(const method of ['GET','DELETE'])assert.ok((await c.call(p,{as:u,method})).status>=400,p);
  assert.deepEqual((await (await c.call('/media/exists',{method:'POST',as:u,body:JSON.stringify({scope:'mine',hashes:[K]})})).json()).have,[K]);big(c,'users/u2/'+sha('big'),200*MB-4);const real=c.env.MEDIA.put,log=console.error;console.error=()=>{};c.env.MEDIA.put=async()=>{throw Error('down')};for(let i=0;i<3;i++)assert.equal((await put(c,c.token({sub:'u2'}),K,'u2')).status,500);c.env.MEDIA.put=real;console.error=log;assert.equal((await put(c,c.token({sub:'u2'}),K,'u2')).status,200)}
});
test('R2 Worker: uploads held open, a second copy of the program, one name written over and over, a very long list — the limits of a person hold (2026-12-28)',async()=>{
 const MB=1024*1024,put=(c,as,k,body=bytes,n=null)=>c.call('/media/users/u1/'+k,{method:'PUT',as,body,headers:{...PNG,...(n&&{'Content-Length':String(n)})}}).then(r=>r.status),tick=()=>new Promise(r=>setTimeout(r,5));
 {const c=cloudflare(),as=c.token(),real=c.env.MEDIA.put,open=[];c.env.MEDIA.put=(k,b,o)=>k.startsWith('_meta/')?real(k,b,o):new Promise((r,no)=>open.push({end(){c.files.set(k,{b:{length:32*MB},uploaded:new Date(),...o});r()},no}));const all=[];for(let w=0;w<4;w++){for(let i=0;i<6;i++)all.push(put(c,as,sha(w+'.'+i),bytes,32*MB));await tick();c.forward(6e3)}
  assert.equal(open.length,6,'counted anew meanwhile, and those still on their way are not forgotten');const err=console.error;console.error=()=>{};open.pop().no(Error('cut off'));open.forEach(x=>x.end());assert.deepEqual((await Promise.all(all)).sort().slice(0,6),[200,200,200,200,200,413]);console.error=err;c.forward(6e3);const more=put(c,as,sha('more'),bytes,32*MB);await tick();open.at(-1).end();assert.equal(await more,200,'the one cut off gave its room back')}
 {const c=cloudflare(),as=c.token(),k=sha('a');for(let i=0;i<1999;i++)c.files.set('_meta/daily/'+new Date().toISOString().slice(0,10)+'/u1/'+sha('m'+i),{b:{length:0},uploaded:new Date()});assert.equal(await put(c,as,k),200);assert.equal(await put(c,as,k,new Uint8Array(9)),429,'another size under the same name is a new file');
  const d=cloudflare(),at=d.token();for(let i=0;i<3;i++){assert.equal(await put(d,at,k,new Uint8Array(1+i)),200);if(i)await d.call('/media/users/u1/'+k,{method:'DELETE',as:at});}assert.equal([...d.files.keys()].filter(x=>x.startsWith('_meta/daily/')).length,3,'every one of them counts')}
 {const c=cloudflare(),as=c.token();for(let i=0;i<7000;i++)c.files.set('users/u1/'+sha('f'+i),{b:{length:29950},uploaded:new Date(0)});const l=c.count.list;assert.equal(await put(c,as,sha('1')),200);assert.ok(c.count.list-l<=12);assert.equal(await put(c,as,sha('2'),bytes),200);assert.equal(await put(c,as,sha('3'),bytes,2*MB),413,'the rest of the list is read by the next request')}
 // another copy let some in: near the end it is noticed after seconds, not a minute
 {const c=cloudflare(),as=c.token();c.files.set('users/u1/'+sha('big'),{b:{length:160*MB},uploaded:new Date(0)});assert.equal(await put(c,as,sha('1')),200);c.files.set('users/u1/'+sha('big2'),{b:{length:39.9*MB},uploaded:new Date()});c.forward(6e3);assert.equal(await put(c,as,sha('2'),bytes,MB),413)}
});
test('R2 client: a limit is said in words, once, and is taken for no other trouble',async()=>{
 const {quotaHit}=await import('../public/v2/account.mjs');for(const [status,error,word] of [[413,'USER_QUOTA_EXCEEDED',/200MB/],[429,'DAILY_UPLOAD_LIMIT',/2,000장/],[507,'BUCKET_QUOTA_EXCEEDED',/관리자/]]){const c=cloudflare();let n=0;c.fail(()=>{n++;return new Response(JSON.stringify({error}),{status})});await assert.rejects(()=>client(c).put('mine',sha('data:image/png;base64,QUJD'),'data:image/png;base64,QUJD'),e=>e.limit===error&&word.test(e.message)&&!quotaHit(e)&&!/offline|network|failed to fetch|unavailable|deadline/i.test(e.message+e.code));assert.equal(n,1)}
});
test('R2 client: after a refusal it waits — the day\'s count till the next day, room ten minutes — and asks at once when told to (S-032)',()=>{
 let t=Date.UTC(2026,11,28,20);const r=makeR2({baseUrl:'https://w.example',now:()=>t}),a='a'.repeat(64),b='b'.repeat(64);assert.equal(r.waits(a),false);r.refused(a,{limit:'DAILY_UPLOAD_LIMIT'});assert.ok(r.waits(a)&&r.waits(b));t=Date.UTC(2026,11,28,23,59);assert.ok(r.waits(b));t=Date.UTC(2026,11,29,0,2);assert.equal(r.waits(a),false);
 r.refused(a,{limit:'USER_QUOTA_EXCEEDED',room:100});assert.ok(r.waits(a));assert.equal(r.waits(b),false);assert.equal(r.waits(b,100),false);assert.ok(r.waits(b,101)&&r.waits(b));t+=601e3;assert.equal(r.waits(a),false);r.refused(a,{limit:'BUCKET_QUOTA_EXCEEDED'});assert.ok(r.waits(b));r.again();assert.equal(r.waits(b),false)
});
test('R2 client: every kind of file comes back letter for letter',async()=>{
 const c=cloudflare(),r=client(c),b64=n=>Buffer.from(Array.from({length:n},(_,i)=>i*7&255)).toString('base64');
 const files=['data:image/png;base64,'+b64(1000),'data:image/webp;base64,'+b64(70001),'data:audio/webm;codecs=opus;base64,'+b64(500),'data:video/mp4;codecs="avc1.4d,mp4a";base64,'+b64(99), // a comma inside: not cut there
  'data:application/x-dc-locked;v=1,'+b64(300),'data:application/x-dc-locked;base64,'+b64(300),'data:image/svg+xml;utf8,<svg>한글 "그림"</svg>','data:image/png;base64,QUJ','data:image/png;base64,QUJD\nQUJD','data:image/png;base64,QR==','data:image/png;base64,','data:;base64,QUJD','DATA:image/PNG;base64,QUJD'];
 for(const d of files){const k=sha(d),ref=await r.put('mine',k,d);assert.equal(ref.key,'r2_'+k);assert.equal(ref.hash,k);assert.equal(ref.r2,1);assert.ok(ref.mime.length);assert.equal(ref.size,c.files.get('users/u1/'+k).b.length);assert.deepEqual(await r.get('mine',k),{data:d},d.slice(0,60))}
 assert.equal(packUp(files[0]).body.length,1000,'plain bytes, a quarter smaller');const sealed=c.files.get('users/u1/'+sha(files[5]));assert.equal(new TextDecoder().decode(sealed.b),files[5],'a locked deck\'s photo stays the encrypted text it is');assert.equal(sealed.customMetadata.raw,'1');
 assert.deepEqual([...await r.exists('mine',[...files.map(sha),sha('no')])].sort(),files.map(sha).sort());await r.remove('mine',sha(files[0]));await r.remove('mine',sha(files[0]));await assert.rejects(()=>r.get('mine',sha(files[0])),/SYNC_PART_MISSING/)
});
test('R2 client: a changed file is never shown, an old sign-in is renewed once, a line that is down is told as one',async()=>{
 const c=cloudflare(),d='data:image/png;base64,QUJD',k=sha(d);await client(c).put('mine',k,d);c.files.get('users/u1/'+k).b[0]^=1;await assert.rejects(()=>client(c).get('mine',k),/SYNC_PART_MISSING_OR_CHANGED/);c.files.get('users/u1/'+k).b[0]^=1;
 const asked=[],r=client(c,{token:async f=>{asked.push(!!f);return f?c.token():'old'}});assert.equal((await r.get('mine',k)).data,d);assert.deepEqual(asked,[false,true]);await assert.rejects(()=>client(c,{token:async()=>'old'}).get('mine',k),e=>e.status===401);
 await assert.rejects(()=>client(c,{fetchImpl:async()=>{throw TypeError('Failed to fetch')}}).get('mine',k),{code:'unavailable'});for(const [status,code] of [[500,'unavailable'],[503,'unavailable'],[429,'resource-exhausted'],[413,undefined]]){c.fail(()=>new Response('',{status}));await assert.rejects(()=>client(c).put('mine',k,d),e=>e.code===code&&e.status===status)}
 let sent=0;await assert.rejects(()=>client(c,{fetchImpl:async()=>{sent++}}).put('mine',k,'data:image/svg+xml,'+'a'.repeat(32*1024*1024)),/30MB/);assert.equal(sent,0);assert.throws(()=>packUp());
});
test('사진 분리: the address is the Worker\'s own and nothing more, and nothing private in the public files',()=>{
 assert.match(R2_URL,/^https:\/\/flash-media-worker\.[a-z0-9-]+\.workers\.dev$/);for(const f of ['cloudflare/media-worker/wrangler.toml','cloudflare/media-worker/src/index.js','public/v2/r2.mjs','public/v2/r2-config.mjs']){const t=readFileSync(new URL('../'+f,import.meta.url),'utf8');assert.doesNotMatch(t,/[\w.+-]+@(?!system\.gserviceaccount\.com)[\w-]+\.\w+/,f+': an address');assert.doesNotMatch(t,/AIza|secret_access|access_key|account_id|api_token|BEGIN [A-Z ]*PRIVATE/i,f)}
});
