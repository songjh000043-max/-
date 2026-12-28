
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {makeRemote} from '../public/v2/remote.mjs';
import {createHash} from 'node:crypto';
import {SHARED_ADMIN} from '../public/v2/model.mjs';
const old={cards:[{id:'c1',category:'Anatomy',front:'질문',back:'정답'}],ratings:{c1:'known'},events:[{id:'c1',rating:'known',time:1}],decks:['Anatomy']};
test('Firestore emulator: owner-only access, atomic migration and legacy freeze',async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-daily-cards-v2',firestore:{rules:readFileSync('firestore.rules','utf8')}});
 try{
  const a=env.authenticatedContext('alice').firestore(),b=env.authenticatedContext('bob').firestore(),anon=env.unauthenticatedContext().firestore();
  const legacy=api.doc(a,'users','alice','private','study');
  await assertSucceeds(api.setDoc(legacy,{payload:JSON.stringify(old),revision:1}));
  await assertFails(api.getDocFromServer(api.doc(b,'users','alice','private','study')));
  await assertFails(api.getDocFromServer(api.doc(anon,'users','alice','private','study')));
  const remote=makeRemote(api,a,'alice'),base=await remote.read();assert.equal(base.kind,'legacy');assert.equal(base.state.ratings.c1,'known');
  const first=await remote.write(base.state,base);assert.equal(first.revision,1);assert.deepEqual((await remote.read()).state,base.state);
  await assertFails(api.setDoc(legacy,{payload:'{}',revision:2}));
  assert.equal((await api.getDocFromServer(legacy)).data().payload,JSON.stringify(old));
  await assertFails(api.getDocFromServer(api.doc(b,'users','alice','v2','manifest')));
  await assertFails(api.getDocFromServer(api.doc(anon,'users','alice','v2','manifest','chunks','cards_0')));
  await assertFails(api.setDoc(api.doc(b,'users','alice','v2','manifest','chunks','cards_0'),{payload:'x',hash:'a'.repeat(64),size:1}));
  await assertFails(api.setDoc(api.doc(a,'users','alice','v2','manifest','chunks','bad'),{payload:'x',hash:'a'.repeat(64),size:1}));
  await assert.rejects(()=>remote.write(first.state,base),/SYNC_CONFLICT/);
  const next=structuredClone(first.state);next.settings.theme='dark';const second=await remote.write(next,first);assert.equal((await remote.read()).state.settings.theme,'dark');
  const {attachMedia}=await import('../public/v2/model.mjs');for(let i=0;i<23;i++)next.cards[0].frontMedia.push(await attachMedia(next,'data:image/png;base64,'+i+'A'.repeat(310000)));
  const large=await remote.write(next,second);assert.equal(large.revision,3);assert.deepEqual((await remote.read()).state,next);
  assert.deepEqual((await remote.readHistory(1)).state,base.state);assert.deepEqual((await remote.listHistory()).map(x=>x.revision),[1]); // snapshots only when cards change (2026-12-19)
  await assertFails(api.getDocFromServer(api.doc(b,'users','alice','v2','manifest','history','1')));
  await assertFails(api.getDocsFromServer(api.query(api.collection(b,'users','alice','v2','manifest','history'),api.limit(1))));
  const historyChunk=(await api.getDocsFromServer(api.query(api.collection(a,'users','alice','v2','manifest','historyChunks'),api.limit(1)))).docs[0];
  const snap1=api.doc(a,'users','alice','v2','manifest','history','1'),sd=(await api.getDocFromServer(snap1)).data(); // only the photo list of a snapshot may change (2026-12-23)
  await assertSucceeds(api.setDoc(snap1,sd));await assertFails(api.setDoc(snap1,{...sd,cards:sd.cards+1}));await assertFails(api.setDoc(snap1,{...sd,manifest:{...sd.manifest,sections:{}}}));
  await assertFails(api.getDocFromServer(api.doc(b,'users','alice','v2','manifest','historyChunks',historyChunk.id)));
  // 사진 묶음 (2026-12-28): a document that holds several photos has a name of its own kind
  for(const [id,ok] of [['p_'+'a'.repeat(64)+'_0',true],['p_'+'a'.repeat(63)+'_0',false],['q_'+'a'.repeat(64)+'_0',false]])await (ok?assertSucceeds:assertFails)(api.setDoc(api.doc(a,'users','alice','v2','manifest','chunks',id),{payload:'{}',hash:'a'.repeat(64),size:2}));
  await assertFails(api.setDoc(api.doc(b,'users','alice','v2','manifest','chunks','p_'+'a'.repeat(64)+'_0'),{payload:'{}',hash:'a'.repeat(64),size:2}));await assertFails(api.setDoc(api.doc(a,'shared','drive','chunks','p_'+'a'.repeat(64)+'_0'),{payload:'{}',hash:'a'.repeat(64),size:2}));
  const coll=api.collection(a,'users','alice','v2','manifest','chunks');await assertSucceeds(api.getDocsFromServer(api.query(coll,api.limit(1))));
  await assertFails(api.getDocsFromServer(api.query(api.collection(b,'users','alice','v2','manifest','chunks'),api.limit(1))));
 }finally{await env.cleanup()}
});

test('Firestore emulator: shared drive is readable by signed-in users and writable only by the admin',async()=>{
 // the real admin is only a hash in the rules: the test puts its own account in that place
 const real=readFileSync('firestore.rules','utf8'),rules=real.replace(SHARED_ADMIN,createHash('sha256').update('cards:admin@example.com').digest('hex'));assert.notEqual(rules,real);
 const env=await initializeTestEnvironment({projectId:'demo-daily-cards-shared',firestore:{rules}});
 try{
  const admin=env.authenticatedContext('admin',{email:'admin@example.com',email_verified:true}).firestore(),fake=env.authenticatedContext('fake',{email:'admin@example.com',email_verified:false}).firestore(),user=env.authenticatedContext('bob',{email:'bob@gmail.com',email_verified:true}).firestore(),nomail=env.authenticatedContext('nomail').firestore(),anon=env.unauthenticatedContext().firestore();
  const manifest={schema:2,revision:1,manifest:{schema:2,totalBytes:0,sections:{},media:{}}},chunk={payload:'[]',hash:'a'.repeat(64),size:2};
  await assertFails(api.setDoc(api.doc(user,'shared','drive'),manifest));await assertFails(api.setDoc(api.doc(fake,'shared','drive'),manifest));await assertFails(api.setDoc(api.doc(nomail,'shared','drive'),manifest));
  await assertSucceeds(api.setDoc(api.doc(admin,'shared','drive','chunks','b_1'),chunk));await assertSucceeds(api.setDoc(api.doc(admin,'shared','drive'),manifest));
  await assertSucceeds(api.getDocFromServer(api.doc(user,'shared','drive')));await assertSucceeds(api.getDocFromServer(api.doc(user,'shared','drive','chunks','b_1')));
  await assertFails(api.getDocFromServer(api.doc(anon,'shared','drive')));
  await assertFails(api.setDoc(api.doc(user,'shared','drive','chunks','b_2'),chunk));await assertFails(api.deleteDoc(api.doc(user,'shared','drive','chunks','b_1')));
  await assertFails(api.setDoc(api.doc(user,'shared','drive'),{...manifest,revision:2}));await assertSucceeds(api.setDoc(api.doc(admin,'shared','drive'),{...manifest,revision:2}));
 }finally{await env.cleanup()}
});

test('Firestore emulator: game progress is the owner\'s alone and only replaces the version it was based on',async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-daily-cards-games',firestore:{rules:readFileSync('firestore.rules','utf8')}});
 try{
  const {makeGameCloud}=await import('../public/v2/game-cloud.mjs');
  const a=env.authenticatedContext('alice').firestore(),b=env.authenticatedContext('bob').firestore(),anon=env.unauthenticatedContext().firestore();
  const mine=makeGameCloud(api,a,'alice','pokemon'),second=makeGameCloud(api,env.authenticatedContext('alice').firestore(),'alice','pokemon');
  assert.equal(await mine.load(),null);assert.deepEqual(await mine.save('{"a":1}',null),{ok:true,rev:1});assert.equal((await second.load()).data,'{"a":1}');
  const long=JSON.stringify({t:'가나다'.repeat(600000)});assert.deepEqual(await second.save(long,1),{ok:true,rev:2});assert.equal((await mine.load()).data,long);
  assert.deepEqual(await mine.save('x',1),{ok:false,conflict:true});assert.deepEqual(await mine.save('short',2),{ok:true,rev:3});assert.equal((await second.load()).data,'short');
  // two devices at the same moment: one wins, the other is told
  const both=await Promise.all([mine.save('one',3),second.save('two',3)]);assert.equal(both.filter(r=>r.ok).length,1);assert.equal(both.filter(r=>r.conflict).length,1);
  for(const db of [b,anon]){await assertFails(api.getDocFromServer(api.doc(db,'users','alice','games','pokemon')));await assertFails(api.getDocFromServer(api.doc(db,'users','alice','games','pokemon','chunks','0')));await assert.rejects(()=>makeGameCloud(api,db,'alice','pokemon').save('z',4))}
  const top=api.doc(a,'users','alice','games','pokemon'),d=(await api.getDocFromServer(top)).data();
  await assertFails(api.setDoc(top,{...d,revision:9}));await assertFails(api.setDoc(top,{...d,revision:5,extra:1}));await assertFails(api.deleteDoc(top));
  await assertFails(api.setDoc(api.doc(a,'users','alice','games','pokemon','chunks','0'),{payload:5}));await assertFails(api.setDoc(api.doc(a,'users','alice','games','pokemon','chunks','99'),{payload:'x'}));
 }finally{await env.cleanup()}
});
test('Firestore emulator: fast-read.mjs reads exactly what the SDK reads, only the owner, whole or by fields (2026-12-25)',async()=>{
 const {makeReader}=await import('../public/v2/fast-read.mjs'),env=await initializeTestEnvironment({projectId:'demo-daily-cards-v2',firestore:{rules:readFileSync('firestore.rules','utf8')}});
 const jwt=uid=>[{alg:'none',type:'JWT'},{sub:uid,user_id:uid,iss:'https://securetoken.google.com/demo-daily-cards-v2',aud:'demo-daily-cards-v2',iat:1,exp:9999999999}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.';
 const reader=uid=>makeReader({project:'demo-daily-cards-v2',host:'http://'+(process.env.FIRESTORE_EMULATOR_HOST||'127.0.0.1:8080'),token:()=>jwt(uid)}),shape=v=>({exists:()=>v!==null,data:()=>v});
 try{
  const a=env.authenticatedContext('fast').firestore(),slow=makeRemote(api,a,'fast'),r=reader('fast'),quick=makeRemote({...api,getDocFromServer:async ref=>shape(await r.get(ref.path)),getFields:async(ref,m)=>shape(await r.get(ref.path,m))},a,'fast');
  await env.withSecurityRulesDisabled(async c=>{await api.setDoc(api.doc(c.firestore(),'users','fast','private','study'),{payload:JSON.stringify(old),revision:1})});
  const base=await quick.read();assert.equal(base.kind,'legacy');const first=await quick.write(base.state,base);await quick.snapshots();
  const x=await slow.read(),y=await quick.read();assert.deepEqual(y,x);assert.deepEqual(await quick.head(),await slow.head());assert.deepEqual(await quick.read({since:first}),{kind:'v2',revision:1,same:true});assert.deepEqual((await quick.readHistory(1)).state,x.state);
  for(const path of ['users/fast/v2/manifest','users/fast/v2/manifest/chunks/cards_0'])assert.deepEqual(await r.get(path),(await api.getDocFromServer(api.doc(a,path))).data());
  assert.equal(await r.get('users/fast/v2/manifest/chunks/cards_99'),null);await assert.rejects(()=>reader('someone').get('users/fast/v2/manifest'),e=>e.code==='permission-denied');
 }finally{await env.cleanup()}
});
test('Firestore emulator: the note of which device saves is the owner\'s alone, small, and the hand-over works on the real rules (2026-12-27)',async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-daily-cards-seat',firestore:{rules:readFileSync('firestore.rules','utf8')}});
 try{
  const S=await import('../public/v2/seat.mjs'),a=env.authenticatedContext('alice').firestore(),b=env.authenticatedContext('bob').firestore(),anon=env.unauthenticatedContext().firestore(),at=db=>api.doc(db,'users','alice','live','seat');
  const pc={id:'pc',name:'맥',dev:'d1'},ph={id:'ph',name:'아이폰',dev:'d2'};let d=S.arrive({},pc);await assertSucceeds(api.setDoc(at(a),d));
  for(const next of [x=>S.arrive(x,ph),x=>S.give(x,'ph'),x=>S.handOver(x,pc)]){d=next(S.clean((await api.getDocFromServer(at(a))).data()));await assertSucceeds(api.setDoc(at(a),d))}
  assert.equal(d.holder.id,'ph');await assertSucceeds(api.updateDoc(at(a),{'gone.ph':{wait:3000},beat:9}));assert.equal(S.holderGone(S.clean((await api.getDocFromServer(at(a))).data())),true);
  for(const db of [b,anon]){await assertFails(api.getDocFromServer(at(db)));await assertFails(api.setDoc(at(db),d))}
  await assertFails(api.setDoc(at(a),{...d,extra:1}));await assertFails(api.setDoc(at(a),{...d,guests:Object.fromEntries(Array.from({length:21},(_,i)=>['g'+i,ph]))}));await assertFails(api.setDoc(api.doc(a,'users','alice','live','other'),d))
 }finally{await env.cleanup()}
});

test('Firestore emulator: 오류 신고 — anyone signed in sends ten a day, only the admin reads, settles and deletes',async()=>{
 const rules=readFileSync('firestore.rules','utf8').replace(SHARED_ADMIN,createHash('sha256').update('cards:boss@test.dev').digest('hex')),env=await initializeTestEnvironment({projectId:'demo-daily-cards-reports',firestore:{rules}});
 try{const {makeReports}=await import('../public/v2/reports.mjs');
  const a=env.authenticatedContext('alice',{email:'a@test.dev',email_verified:true}).firestore(),b=env.authenticatedContext('bob',{email:'b@test.dev',email_verified:true}).firestore(),boss=env.authenticatedContext('boss',{email:'boss@test.dev',email_verified:true}).firestore(),fake=env.authenticatedContext('fake',{email:'boss@test.dev',email_verified:false}).firestore(),anon=env.unauthenticatedContext().firestore();
  const mine=makeReports(api,a,{uid:'alice'},false),chief=makeReports(api,boss,{uid:'boss'},true),info={where:'홈',app:519,device:'아이폰',errors:''};
  const first=await mine.send({text:'안 눌려요',shot:'data:image/jpeg;base64,AA==',...info});assert.equal(await chief.fresh(),1);const [row]=await chief.list();assert.equal(row.text,'안 눌려요');assert.ok(row.at>0);assert.equal(await chief.shot(first),'data:image/jpeg;base64,AA==');
  for(const db of [a,b,fake,anon]){await assertFails(api.getDocFromServer(api.doc(db,'reports',first)));await assertFails(api.getDocsFromServer(api.collection(db,'reports')));await assertFails(api.getDocFromServer(api.doc(db,'reportShots',first)));await assertFails(api.updateDoc(api.doc(db,'reports',first),{status:'done'}));await assertFails(api.deleteDoc(api.doc(db,'reports',first)))}
  const day=first.split('_')[1],doc=(db,id)=>api.doc(db,'reports',id),good={uid:'bob',text:'x',at:api.serverTimestamp(),app:1,where:'홈',device:'맥',errors:'',shot:false,status:'new'};
  await assertFails(api.setDoc(doc(anon,'bob_'+day+'_0'),good));await assertFails(api.setDoc(doc(a,'bob_'+day+'_0'),good));await assertFails(api.setDoc(doc(b,'bob_'+(day-1)+'_0'),good));await assertFails(api.setDoc(doc(b,'bob_'+day+'_10'),good));await assertFails(api.setDoc(doc(b,'free'),good));
  for(const bad of [{text:''},{text:'x'.repeat(2001)},{status:'done'},{uid:'alice'},{more:1},{at:new Date(0)},{errors:'x'.repeat(4001)}])await assertFails(api.setDoc(doc(b,'bob_'+day+'_0'),{...good,...bad}));
  await assertSucceeds(api.setDoc(doc(b,'bob_'+day+'_0'),good));await assertFails(api.setDoc(doc(b,'bob_'+day+'_0'),good));await assertFails(api.setDoc(api.doc(b,'reportShots','bob_'+day+'_1'),{uid:'bob',data:'x'.repeat(700001)}));
  for(let i=1;i<10;i++)await mine.send({text:'n'+i,...info});await assert.rejects(()=>mine.send({text:'열한째',...info}),/오늘은 더/);
  await chief.settle(first,true);assert.equal(await chief.fresh(),10);await assertFails(api.updateDoc(api.doc(boss,'reports',first),{text:'고침'}));await chief.remove(row);assert.equal((await chief.list()).length,10);assert.equal(await chief.shot(first),'');
 }finally{await env.cleanup()}});
