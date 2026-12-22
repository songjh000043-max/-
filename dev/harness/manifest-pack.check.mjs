// node dev/harness/manifest-pack.check.mjs — a long photo list (2026-12-22, Osmosis 1884장 · 사진 4700개+) is saved, read on another
// device, merged and shrunk again through the real remote.mjs against an in-memory Firestore that keeps Firestore's own rules:
// 1MiB a document, reads before writes in a transaction, chunk names firestore.rules allows.
import assert from 'node:assert/strict';
const R=new URL('../../public/v2/',import.meta.url).href;
const M=await import(R+'model.mjs'),{makeRemote}=await import(R+'remote.mjs'),S=await import(R+'storage.mjs');
const db=new Map(),stat={writes:0,deletes:0};
const big=(p,v)=>{const n=Buffer.byteLength(JSON.stringify(v));if(n>1048487)throw Error('document too big: '+p+' '+n)};
const ok=p=>/^users\/U\/v2\/manifest(\/chunks\/([a-z]+|m_[a-f0-9]{64})_[0-9]+|\/historyChunks\/b_[0-9]{94}|\/history\/[0-9]+)?$/.test(p)||p==='users/U/private/study';
const snap=(p,t)=>({id:p.split('/').at(-1),exists:()=>t!==undefined,data:()=>t===undefined?undefined:JSON.parse(t)});
const api={doc:(fs,...p)=>({path:p.join('/')}),collection:(fs,...p)=>({path:p.join('/')}),getDocFromServer:async r=>snap(r.path,db.get(r.path)),
 documentId:()=>'__id__',where:(f,op,v)=>({t:'w',op,v}),orderBy:()=>({t:'o'}),limit:n=>({t:'l',n}),startAfter:v=>({t:'a',v}),query:(c,...cs)=>({path:c.path,cs}),
 getDocsFromServer:async q=>{const pre=q.path+'/';let ids=[...db.keys()].filter(k=>k.startsWith(pre)&&!k.slice(pre.length).includes('/')).map(k=>k.slice(pre.length)).sort();
  for(const c of q.cs){if(c.t==='w')ids=ids.filter(i=>c.op==='>='?i>=c.v:i<=c.v);if(c.t==='a')ids=ids.filter(i=>i>c.v);if(c.t==='l')ids=ids.slice(0,c.n)}return{docs:ids.map(i=>snap(pre+i,db.get(pre+i)))}},
 runTransaction:async(fs,fn)=>{const ops=[];let wrote=false;const tx={get:async r=>{if(wrote)throw Error('reads after writes');return snap(r.path,db.get(r.path))},set:(r,v)=>{wrote=true;assert(ok(r.path),'bad name '+r.path);big(r.path,v);ops.push([r.path,JSON.stringify(v)])},delete:r=>{wrote=true;ops.push([r.path])}};
  const out=await fn(tx);assert(ops.length<=500,'too many writes');for(const [k,v] of ops){if(v===undefined){db.delete(k);stat.deletes++}else{db.set(k,v);stat.writes++}}return out},
 writeBatch:()=>{const ops=[];return{delete:r=>ops.push(r.path),commit:async()=>{for(const k of ops)db.delete(k)}}},onSnapshot:()=>()=>{}};
const remote=makeRemote(api,{},'U'),other=makeRemote(api,{},'U');
const s=M.empty(),d=M.createDeck(s,'Osmosis');const N=+(process.argv[2]||5200);
for(let i=0;i<N;i++){const ref=await M.attachMedia(s,'data:image/jpeg;base64,'+Buffer.from('photo '+i+' '.repeat(i%7)).toString('base64'));s.cards.push({id:'c'+i,deckId:d.id,type:'basic',front:'Q'+i,back:'A'+i,frontMedia:[ref],backMedia:[]})}
const listBytes=Buffer.byteLength(JSON.stringify((await S.encode(s)).manifest));console.log('photos',N,'· whole list',(listBytes/1e6).toFixed(2)+'MB (the old limit was 0.90MB)');
const doc=()=>JSON.parse(db.get('users/U/v2/manifest'));
// 1) first save: packed, the document is small, another device reads it all
let r1=await remote.write(s,{kind:'legacy',revision:0});await remote.snapshots();
assert(Array.isArray(doc().manifest.mediaIndex)&&!Object.keys(doc().manifest.media).length,'packed');const docBytes=Buffer.byteLength(db.get('users/U/v2/manifest'));
const read1=await other.read();assert.equal(Object.keys(read1.state.media).length,N);assert.deepEqual(read1.state.cards,s.cards);assert.equal(Object.keys(read1.manifest.media).length,N,'whole list in memory');
console.log('✓ save + read on another device · document',(docBytes/1e3).toFixed(0)+'KB · list pieces',doc().manifest.mediaIndex.length);
// 2) a study save: the list is unchanged → its pieces are not written again, nothing is lost
const s2=structuredClone(s);s2.ratings.c1='known';const w0=stat.writes;
const r2=await remote.write(s2,{kind:'v2',revision:r1.revision,manifest:r1.manifest});await remote.snapshots();
const keys2=S.indexKeys(doc().manifest);assert(keys2.every(k=>db.has('users/U/v2/manifest/chunks/'+k)));
console.log('✓ study save wrote',stat.writes-w0,'documents (list unchanged, not re-sent)');
// 3) the other device merges its answer in (read base snapshot + merge + write)
const base=await other.readBase({kind:'v2',revision:r1.revision,manifest:r1.manifest});assert.equal(Object.keys(base.state.media).length,N,'snapshot readable');
const theirs=structuredClone(read1.state);theirs.ratings.c2='missed';const now=await other.read();const merged=M.mergeStates(base.state,theirs,now.state);
const r3=await other.write(merged,{kind:'v2',revision:now.revision,manifest:now.manifest});await other.snapshots();
const read3=await remote.read({local:s2});assert.equal(read3.state.ratings.c1,'known');assert.equal(read3.state.ratings.c2,'missed');assert.equal(Object.keys(read3.state.media).length,N);
console.log('✓ merge from the other device: both answers kept, all photos');
// 4) more photos → new list pieces, the replaced ones are deleted
const s4=structuredClone(read3.state);for(let i=0;i<300;i++){const ref=await M.attachMedia(s4,'data:image/png;base64,'+Buffer.from('more '+i).toString('base64'));s4.cards.push({id:'m'+i,deckId:d.id,type:'basic',front:'M'+i,back:'',frontMedia:[ref],backMedia:[]})}
const before=new Set(S.indexKeys(doc().manifest));const r4=await remote.write(s4,{kind:'v2',revision:read3.revision,manifest:read3.manifest});await remote.snapshots();
const after=S.indexKeys(doc().manifest),gone=[...before].filter(k=>!after.includes(k));assert(gone.every(k=>!db.has('users/U/v2/manifest/chunks/'+k)),'old list pieces deleted');
assert.equal(Object.keys((await other.read()).state.media).length,N+300);console.log('✓ +300 photos: replaced list pieces deleted',gone.length);
// 5) back under the limit → stored plainly again (older app versions read it), old pieces gone
const s5=structuredClone(s4);const keepIds=new Set(s5.cards.slice(0,500).map(c=>c.id));s5.cards=s5.cards.filter(c=>keepIds.has(c.id));const used=new Set(s5.cards.flatMap(c=>c.frontMedia));for(const k of Object.keys(s5.media))if(!used.has(k))delete s5.media[k];for(const k of Object.keys(s5.ratings))if(!keepIds.has(k))delete s5.ratings[k];s5.events=[];
const last=S.indexKeys(doc().manifest);const r5=await remote.write(s5,{kind:'v2',revision:r4.revision,manifest:r4.manifest});await remote.snapshots();
assert(!doc().manifest.mediaIndex&&Object.keys(doc().manifest.media).length===500,'plain again');assert(last.every(k=>!db.has('users/U/v2/manifest/chunks/'+k)));
assert.equal(Object.keys((await other.read()).state.media).length,500);console.log('✓ shrunk to 500 photos: plain list again, list pieces deleted');
// 6) every saved snapshot still opens (이전 기록)
for(const rev of [r1.revision,r2.revision,r3.revision,r4.revision]){const h=JSON.parse(db.get('users/U/v2/manifest/history/'+rev)||'null');if(!h)continue;const st=(await remote.readHistory(rev)).state;assert(Object.keys(st.media).length>=N,'history '+rev)}
console.log('✓ snapshots open · total writes',stat.writes,'deletes',stat.deletes);
