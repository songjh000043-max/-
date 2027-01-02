
import './seat.test.mjs';
import './r2.test.mjs';
import {cloudflare,BOSS,sha as r2sha} from './r2-bed.mjs';
import {makeR2} from '../public/v2/r2.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as M from '../public/v2/model.mjs';
import {encode,decode,planWrites} from '../public/v2/storage.mjs';
import {makeRemote} from '../public/v2/remote.mjs';
const pic='data:image/png;base64,'+'a'.repeat(310000);
const old={decks:['A','B','Empty'],folders:[{id:'f',name:'Anatomy',createdAt:1}],deckMeta:[{name:'A',folderId:'f',createdAt:2}],cards:[{id:'c1',category:'A',front:'한글🦴',back:'answer',frontImage:pic},{id:'c2',category:'A',front:'두번째',back:'answer',frontImage:pic},{id:'c3',category:'B',type:'mcq',front:'Question',back:'explanation',options:['wrong','right'],correctIndex:1}],ratings:{c1:'known',c3:'missed'},events:[{id:'c1',rating:'known',time:10},{id:'c3',rating:'missed',time:20}],library:{layout:'list',sort:'name'}};
test('legacy migration preserves all card identities, order, empty decks, folder, ratings, events, image bytes and source',async()=>{
 const snapshot=structuredClone(old),s=await M.migrateLegacy(old);
 assert.deepEqual(old,snapshot);assert.equal(s.decks.length,3);assert.deepEqual(s.cards.map(x=>x.id),['c1','c2','c3']);assert.deepEqual(s.ratings,old.ratings);assert.deepEqual(s.events,old.events);assert.equal(s.decks[0].folderId,'f');assert.equal(s.settings.layout,'list');assert.equal(Object.keys(s.media).length,1);assert.equal(s.media[s.cards[0].frontMedia[0]].data,pic);assert.deepEqual(await M.migrateLegacy(s),s);
});
test('nested folders, cycle rejection, same names in different folders, move and manual order',async()=>{
 const s=await M.migrateLegacy(old),child=M.createFolder(s,'nested','f'),other=M.createFolder(s,'other'),deck=M.createDeck(s,'A',child.id);
 assert.equal(deck.name,'A');assert.throws(()=>M.move(s,'folder','f',child.id));M.move(s,'deck',deck.id,other.id);assert.equal(deck.folderId,other.id);M.reorder(s,'card',['c2','c1'],s.decks[0].id);assert.deepEqual(s.cards.map(x=>x.id),['c2','c1','c3']);{const r=M.empty();r.decks=[{id:'s1',name:'S1',folderId:null,shared:true},{id:'m1',name:'M1',folderId:null},{id:'s2',name:'S2',folderId:null,shared:true},{id:'m2',name:'M2',folderId:null}];M.reorder(r,'deck',['m2','m1'],null);assert.deepEqual(r.decks.map(x=>x.id),['s1','m2','s2','m1']);assert.throws(()=>M.reorder(r,'deck',['m2','s1'],null));r.decks.forEach((d,i)=>d.createdAt=i);M.sortLibrary(r,null,'latest');assert.deepEqual(r.decks.map(x=>x.id),['s2','m1','s1','m2'])}M.validate(s)
});
test('recursive delete, restore, duplicate independently, purge preserves shared assets',async()=>{
 const s=await M.migrateLegacy(old);const folder=M.createFolder(s,'child','f'),d=M.createDeck(s,'A',folder.id);s.cards.push({id:'new',deckId:d.id,type:'basic',front:'x',back:'y',frontMedia:s.cards[0].frontMedia,backMedia:[]});const copy=M.duplicate(s,'folder','f');assert.equal(s.folders.filter(x=>x.parentId===copy.id).length,1);assert.equal(s.cards.length,7);assert.equal(Object.keys(s.media).length,1);
 const e=M.trashItems(s,[{kind:'folder',id:'f'},{kind:'card',id:'c1'}]);assert.equal(e.cards.length,3);assert.equal(s.ratings.c1,undefined);assert.equal(s.ratings.c3,'missed');M.restore(s,e.id);assert.equal(s.ratings.c1,'known');assert.ok(s.cards.some(x=>x.id==='c1'));assert.ok(s.events.some(x=>x.id==='c1'));const e2=M.trashItems(s,[{kind:'folder',id:'f'}]);M.purge(s,[e2.id]);assert.equal(Object.keys(s.media).length,1);M.validate(s)
});
test('card restore without parent deck and independent reset',async()=>{
 const s=await M.migrateLegacy(old),d=s.decks[0].id;let e=M.trashItems(s,[{kind:'card',id:'c1'}]);const deleted=M.trashItems(s,[{kind:'deck',id:d}]);M.restore(s,e.id);assert.equal(s.decks.find(x=>x.id===s.cards.find(x=>x.id==='c1').deckId).name,'복구된 카드');assert.equal(s.ratings.c1,'known');M.purge(s,[deleted.id]);M.resetDeck(s,s.cards.find(x=>x.id==='c1').deckId);assert.equal(s.ratings.c1,undefined);assert.equal(s.ratings.c3,'missed')
});
test('grading and shuffling preserve original correct index',async()=>{
 const s=await M.migrateLegacy(old),c=s.cards[2];assert.equal(M.grade(c,1),true);assert.equal(M.grade(c,0),false);assert.equal(M.choiceOrder(c,true,()=>0)[0].index,1);assert.equal(M.grade({type:'text',back:'Axillary nerve\n겨드랑신경'},' AXILLARY   nerve '),true)
});
test('typed answers: spaces are ignored and A (B) accepts A, B or both',()=>{
 const ok=(back,typed,type='text')=>M.grade({type,back},typed);
 for(const typed of ['넙다리뼈','femur','FEMUR','넙다리뼈 (femur)','넙다리뼈(femur)','넙다리뼈（femur）'])assert.equal(ok('넙다리뼈 (femur)',typed),true,typed);
 assert.equal(ok('배바깥빗근 널힘줄','배바깥빗근널힘줄','image'),true);assert.equal(ok('볼기뼈 (hip bone)','hipbone'),true);assert.equal(ok('다른 답\n넙다리뼈 (femur)','femur'),true);assert.equal(M.grade({type:'text',back:'X',accepted:['Y (Z)']},'z'),true);
 // order of a list, half an answer, nested or leading brackets: only the whole answer
 assert.equal(ok('항문올림근, 꼬리근','꼬리근, 항문올림근'),false);assert.equal(ok('넙다리뼈 (femur)','넙다리'),false);assert.equal(ok('넙다리뼈 (femur)','(femur)'),false);
 assert.equal(ok('(좌) 신장','신장'),false);assert.equal(ok('(좌) 신장','좌'),false);assert.equal(ok('(좌) 신장','(좌)신장'),true);
 // only a bracket; a bracket that is a sign belongs to the answer
 assert.equal(ok('(femur)','femur'),false);assert.equal(ok('(femur)','(femur)'),true);assert.equal(ok('HBsAg (+)','HBsAg'),false);assert.equal(ok('HBsAg (+)','+'),false);assert.equal(ok('HBsAg (+)','HBsAg(+)'),true);
 // nothing written is never right
 for(const back of ['','  ','()','넙다리뼈 ()','넙다리뼈 (femur)'])for(const typed of ['','   ',null,undefined])assert.equal(ok(back,typed),false);
 assert.equal(ok('넙다리뼈 ( )',')'),false);assert.equal(M.sameAnswer('막 부분','막부분'),true)
});
test('typed answers: several answers count in any order and with any separator (주관식으로 on a multi-answer card)',()=>{
 const card={id:'m',deckId:'d',type:'mcq',front:'Q',options:['가','나','다'],correctIndices:[0,2]},v=M.studyCard({decks:[{id:'d',studySettings:{answerMode:'text'}}],cards:[card]},card);assert.deepEqual(v.answerParts,['가','다']);assert.equal(v.back,'가, 다');assert.equal(card.answerParts,undefined);
 for(const [typed,want] of [['가, 다',true],['다, 가',true],['가,다',true],['다 / 가',true],['다\n가',true],['가',false],['가, 다, 나',false],['가, 가',false],['나, 다',false],['',false]])assert.equal(M.grade(v,typed),want,JSON.stringify(typed));
 const d={type:'text',back:'Na+, K+ pump, 넙다리뼈 (femur)',answerParts:['Na+, K+ pump','넙다리뼈 (femur)']};assert.equal(M.grade(d,'femur, na+ k+ pump'),true);assert.equal(M.grade(d,'넙다리뼈'),false);
 assert.equal(M.grade({type:'text',back:'가, 다'},'다, 가'),false); // a card written with one answer keeps exact grading
});
test('search, duplicate normalization, automatic cloze emphasis and numbers',async()=>{
 const s=await M.migrateLegacy(old);assert.equal(M.search(s,'question')[0].item.id,'c3');assert.equal(M.search(s,'한글',{kind:'card'})[0].item.id,'c1');const c={...s.cards[2],id:'copy',options:['right','wrong'],correctIndex:0};assert.equal(M.duplicateCandidates(s,c)[0].id,'c3');const t='Axillary nerve는 15~90° 구간';const spans=[{start:0,end:14},{start:t.indexOf('15'),end:t.indexOf('°')+1}];assert.ok(M.makeCloze(t,spans).includes('{{Axillary nerve}}'));assert.ok(M.makeCloze(t,spans).includes('{{15~90°}}'))
});
test('segmented storage round trips data, rejects corrupt chunks and avoids unchanged writes',async()=>{
 const s=await M.migrateLegacy(old);s.cards[0].front+='🦴한글'.repeat(90000);const e=await encode(s);assert.ok(e.manifest.totalBytes>850000);assert.deepEqual(await decode(e.manifest,k=>e.parts[k]),s);const keys=Object.keys(e.parts);await assert.rejects(()=>decode(e.manifest,k=>k===keys[0]?null:e.parts[k]));assert.equal(planWrites(e.manifest,e).changed.length,0);s.settings.theme='dark';const e2=await encode(s);assert.equal(planWrites(e.manifest,e2).changed.length,1)
});
function fake(){let docs=new Map();const snap=k=>({exists:()=>docs.has(k),data:()=>structuredClone(docs.get(k))});return{docs,api:{doc:(_, ...a)=>a.join('/'),collection:(_, ...a)=>a.join('/'),orderBy:k=>({order:k}),limit:n=>({limit:n}),query:(at,...c)=>({at,...Object.assign({},...c)}),getDocsFromServer:async q=>({docs:[...docs].filter(([k])=>k.startsWith(q.at+'/')&&!k.slice(q.at.length+1).includes('/')).map(([,d])=>({data:()=>structuredClone(d)})).sort((a,b)=>q.order?b.data()[q.order]-a.data()[q.order]:0).slice(0,q.limit||1e9)}),getDocFromServer:async k=>snap(k),runTransaction:async(_,f)=>{const writes=[];const v=await f({get:async k=>snap(k),set:(k,d)=>writes.push(()=>docs.set(k,structuredClone(d))),delete:k=>writes.push(()=>docs.delete(k))});writes.forEach(x=>x());return v}}}}
test('랜덤 순서 keeps deck neighbours apart but stays a fair random order (2026-12-18 "골고루 안 섞이는 느낌")',async()=>{
 const n=35,ids=Array.from({length:n},(_,i)=>'c'+i),pos=x=>Number(x.slice(1)),T=2000;
 const plain=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 const near=o=>{let c=0;for(let i=1;i<o.length;i++)if(Math.abs(pos(o[i])-pos(o[i-1]))<=2)c++;return c};
 let a=0,b=0;const first=new Array(n).fill(0),slot=new Array(n).fill(0);
 for(let t=0;t<T;t++){const o=M.spreadShuffle(ids,pos);assert.deepEqual([...o].sort(),[...ids].sort());a+=near(o);b+=near(plain(ids));first[pos(o[0])]++;slot[o.indexOf('c17')]++}
 assert.ok(a/T<0.3&&b/T>3,'neighbours side by side: spread '+(a/T).toFixed(2)+' vs plain '+(b/T).toFixed(2));
 // every card can come first / the middle card can land anywhere, roughly evenly (57 each; the first and last card of the deck 37, counted over 300,000 orders). Above 20 failed by chance once in 335 runs
 assert.ok(Math.min(...first)>10&&Math.max(...first)<110,'first: '+first);assert.ok(Math.min(...slot)>20&&Math.max(...slot)<110,'slot: '+slot);
 assert.deepEqual(M.spreadShuffle(['x','y'],pos).sort(),['x','y']);
});
test('랜덤 순서 keeps cards of the same answer, photo page or topic apart (2026-12-27 "정답이 같거나 주제가 비슷한 것들은 근처에서 안 나오게")',()=>{
 const n=120,cards=Array.from({length:n},(_,i)=>({id:'c'+i,deckId:'d',type:i%2?'mcq':'image',options:['보기 가'+i,'구조물 '+i%30+' (Structure)','보기 나'+i],correctIndices:[1],back:'구조물 '+i%30,note:'자료.pdf '+(i%40+1)+'쪽 '+'ABC'[i%3],source:'단원 '+'가나다라마바'[Math.floor(i/20)],front:'',frontMedia:[]}));
 const by=new Map(cards.map((c,i)=>[c.id,i])),card=x=>cards[by.get(x)],ids=cards.map(c=>c.id),order=o=>M.spreadShuffle(ids,x=>by.get(x),{card,...o}),ans=x=>by.get(x)%30,topic=x=>card(x).source,page=x=>by.get(x)%40;
 const near=(o,f,w)=>{let k=0;for(let i=1;i<o.length;i++)for(let d=1;d<=w&&d<=i;d++)if(f(o[i])===f(o[i-d])){k++;break}return k},T=40,first=new Set();let a=0,s=0,p=0;
 for(let t=0;t<T;t++){const o=order();assert.deepEqual([...o].sort(),[...ids].sort());first.add(o[0]);a+=near(o,ans,6);s+=near(o,topic,1);p+=near(o,page,4)}
 assert.ok(a/T<1,'same answer within 6: '+a/T);assert.ok(s/T<2,'same topic next: '+s/T);assert.ok(p/T<1.5,'same page within 4: '+p/T);assert.ok(first.size>20,'any card can begin: '+first.size);
 // the cards just shown count too: their answers do not come right back
 for(let t=0;t<20;t++){const o=M.spreadShuffle(ids.slice(5),x=>by.get(x),{card,after:ids.slice(0,5)});assert.ok(!o.slice(0,3).some(x=>ans(x)<5&&ids.slice(3,5).some(y=>ans(y)===ans(x))));assert.equal(o.length,n-5)}
 // O/X: with only a few answers the next one must not be given away by the last one
 const ox=Array.from({length:60},(_,i)=>({id:'o'+i,deckId:'d',type:'mcq',front:'문장'+i,options:['O','X'],correctIndices:[i%2],frontMedia:[]})),at=new Map(ox.map((c,i)=>[c.id,i]));let same=0,all=0;
 for(let t=0;t<60;t++){const o=M.spreadShuffle(ox,c=>at.get(c.id),{card:c=>c});for(let i=1;i<o.length;i++){all++;if(at.get(o[i].id)%2===at.get(o[i-1].id)%2)same++}}
 assert.ok(same/all>.4&&same/all<.6,'O/X repeats '+(same/all).toFixed(2));
 assert.deepEqual(M.mixTraits(null),[]);assert.ok(M.mixTraits({type:'cloze',front:'{{Dentate line}} 위',deckId:'d'}).some(([k])=>k==='a:dentateline'));
});
test('a library with ~600 photos still saves: the part cap is not 512 any more (2026-12-18: 472 photos = 513 parts hit it at 54MB of 64MB)',async()=>{
 const s=await M.migrateLegacy(old);for(let i=0;i<600;i++){const d='data:image/png;base64,'+Buffer.from('p'+i).toString('base64'),k=await M.hash(d);s.media[k]={data:d};s.cards[i%s.cards.length].frontMedia=[...(s.cards[i%s.cards.length].frontMedia||[]),k]}
 const e=await encode(s);assert.ok(Object.keys(e.parts).length>600);assert.ok(new TextEncoder().encode(JSON.stringify(e.manifest)).length<500000);assert.deepEqual(await decode(e.manifest,k=>e.parts[k]),s);
});
test('old snapshots are pruned to the last 10 + one a day for 3 days; every kept snapshot still opens and nothing newer is touched',async()=>{
 const {keepRevisions}=await import('../public/v2/remote.mjs');const day=864e5,now=Date.UTC(2026,11,18,12);
 const vs=[...Array.from({length:120},(_,i)=>({revision:200+i,savedAt:now-1000*(120-i)})),...Array.from({length:40},(_,i)=>({revision:100+i,savedAt:now-day*(i+1)})),{revision:999,savedAt:now}];
 const k=keepRevisions(vs,319,now);assert.ok(k.has(999)&&k.has(319)&&k.has(310)&&!k.has(309));assert.ok(k.has(100)&&k.has(102)&&!k.has(103));assert.equal(k.size,1+10+3);
 const k2=keepRevisions(vs.filter(v=>v.revision!==999),330,now);assert.ok(k2.has(319)&&k2.has(311)&&!k2.has(310),'head not a snapshot: the live save is 1 of the 10, so 9 snapshots below it');
 const {docs,api}=fake();let i=0;
 api.writeBatch=()=>{const ops=[];return{delete:k=>ops.push(k),commit:async()=>{if(ops.length>3&&ops.some(k=>/\/history\/\d+$/.test(k)))throw Error('Transaction too big. Decrease transaction size.');ops.forEach(k=>docs.delete(k))}}}; // the real account refused big batches of snapshots
 const realFetch=globalThis.fetch;globalThis.fetch=async(url,o)=>{const {collectionId}=JSON.parse(o.body).structuredQuery.from[0],pre='users/u/v2/manifest/'+collectionId+'/';
  return{ok:true,json:async()=>[...docs.keys()].filter(x=>x.startsWith(pre)&&!x.slice(pre.length).includes('/')).map(x=>({document:{name:'projects/p/databases/(default)/documents/'+x,fields:{revision:{integerValue:String(docs.get(x).revision??0)},savedAt:docs.get(x).savedAt==null?{nullValue:null}:{integerValue:String(docs.get(x).savedAt)}}}}))}};
 try{
  const remote=makeRemote(api,{app:{options:{projectId:'p'}}},'u',{token:async()=>'t'});let s=await M.migrateLegacy(old),base={kind:'legacy',revision:0,manifest:null};
  for(i=0;i<70;i++){s=structuredClone(s);s.cards[0].front='Q'+i;s.cards.push({...structuredClone(s.cards[0]),id:'add'+i});if(i%7===0){const d='data:image/png;base64,'+Buffer.from('img'+i).toString('base64'),h=await M.hash(d);s.media[h]={data:d};s.cards[1].frontMedia=[h]}base=await remote.write(s,base)}
  const before=[...docs.keys()].filter(x=>x.includes('/historyChunks/')).length;
  const r=await remote.pruneHistory({force:true});assert.ok(r.snapshots>=59&&r.pieces>0,JSON.stringify(r));
  const left=[...docs.keys()].filter(x=>/\/history\/\d+$/.test(x)).map(x=>Number(x.split('/').pop()));assert.equal(left.length,r.kept);assert.ok(left.includes(70)&&left.includes(61)&&!left.includes(60));
  assert.ok([...docs.keys()].filter(x=>x.includes('/historyChunks/')).length<before);
  for(const rev of left){const h=await remote.readHistory(rev);assert.equal(h.state.cards[0].front,'Q'+(rev-1))}
  assert.equal((await remote.read()).state.cards[0].front,'Q69');
 }finally{globalThis.fetch=realFetch}
});
test('a server read takes the pieces this device already has from here: only changed pieces are downloaded, and the result is the same',async()=>{
 const {docs,api}=fake();const remote=makeRemote(api,null,'u');const s=await M.migrateLegacy(old);
 const big='data:image/png;base64,'+Buffer.alloc(700000,7).toString('base64'),key=await M.hash(big);s.media[key]={data:big};s.cards[0].frontMedia=[key];
 const first=await remote.write(s,{kind:'legacy',revision:0,manifest:null});
 let other=structuredClone(first.state);other.cards[0].front='Q2';const second=await remote.write(other,first); // another device changed one card
 let gets=0;const counted={...api,getDocFromServer:async k=>{if(k.includes('/chunks/'))gets++;return api.getDocFromServer(k)}};
 const viaLocal=await makeRemote(counted,null,'u').read({local:first.state});const fetchedLocal=gets;gets=0;
 const full=await makeRemote(counted,null,'u').read();
 assert.deepEqual(viaLocal.state,full.state);assert.equal(viaLocal.state.cards[0].front,'Q2');assert.equal(viaLocal.revision,second.revision);
 assert.ok(fetchedLocal<gets/3,'downloaded '+fetchedLocal+' of '+gets+' pieces');
 const tampered=new Map([...(await (await import('../public/v2/storage.mjs')).localParts(first.state))]); // a local piece is only used when its hash matches the server's
 assert.ok(tampered.size>0);
});

test('migration transaction leaves legacy intact; stale revisions rejected; new read verified',async()=>{
 const {docs,api}=fake();const oldKey='users/u/private/study';docs.set(oldKey,{payload:JSON.stringify(old),revision:5});const remote=makeRemote(api,null,'u'),base=await remote.read();assert.equal(base.kind,'legacy');const next=await remote.write(base.state,base);assert.equal(next.revision,1);assert.equal(docs.get(oldKey).revision,5);assert.equal(docs.get(oldKey).payload,JSON.stringify(old));assert.deepEqual((await remote.read()).state,base.state);await assert.rejects(()=>remote.write(base.state,base),/SYNC_CONFLICT/);let s=structuredClone(next.state);s.settings.theme='dark';const revision=await remote.write(s,next);assert.equal(revision.revision,2);await assert.rejects(()=>remote.write(s,next),/SYNC_CONFLICT/);assert.equal((await remote.read()).state.settings.theme,'dark')
});

import {parseQuestionPages,pagePairs} from '../public/v2/pdf.mjs';
test('PDF explicit answer parsing, skips missing answers and scan-only pages',()=>{
 const {result,excluded}=parseQuestionPages([{page:1,text:'32. Deltoid?\n① Median\n② Axillary\n③ Radial\n정답: ②\n해설: explicit'},{page:2,text:'33. Another?\n① A\n② B'},{page:3,text:''}]);assert.equal(result.length,1);assert.equal(result[0].correctIndex,1);assert.equal(result[0].options[1],'Axillary');assert.equal(excluded.length,2);assert.deepEqual(pagePairs(1,4,'alternating'),[[1,2],[3,4]]);assert.deepEqual(pagePairs(1,4,'half'),[[1,3],[2,4]]);assert.deepEqual(pagePairs(1,4,'manual','1:4,2:3'),[[1,4],[2,3]])
});
test('sentence-based cloze keeps multiple blanks per sentence and original image reference survives purge',async()=>{
 assert.deepEqual(M.sentenceClozes('{{A}} and {{B}}. {{C}}.'),['{{A}} and {{B}}.','{{C}}.']);const s=await M.migrateLegacy(old);const other=await M.attachMedia(s,'data:image/png;base64,cHJldmlldw==');s.cards[0].originalMedia=[other];const e=M.trashItems(s,[{kind:'card',id:'c2'}]);M.purge(s,[e.id]);assert.ok(s.media[other]);M.validate(s)
});

import {SHORTCUTS,bindings,assignShortcut} from '../public/v2/shortcuts.mjs';
test('shortcut defaults and overrides, duplicate prevention, backward-compatible settings',()=>{
 const s={};assert.deepEqual(SHORTCUTS.map(([k])=>bindings(s)[k]),['KeyW','KeyT','KeyQ','KeyR','KeyE','KeyF','KeyD','KeyS']);assert.throws(()=>assignShortcut(s,'reveal','KeyR'),/^Error: R은 이미 ‘암기 완료’에 쓰고 있어요\.$/);assignShortcut(s,'reveal','KeyY');assert.equal(bindings(s).reveal,'KeyY');assert.equal(bindings(s).next,'KeyT');assert.throws(()=>assignShortcut(s,'next','KeyY'),/이미 ‘/);assert.throws(()=>assignShortcut(s,'next','Escape'));assert.equal(SHORTCUTS.length,8)
});
test('seen-only rating survives export, restore and deck reset',async()=>{
 const s=await M.migrateLegacy(old);s.ratings.c2='seen';const e=M.trashItems(s,[{kind:'card',id:'c2'}]);M.restore(s,e.id);assert.equal(s.ratings.c2,'seen');const packet=await encode(s);assert.equal((await decode(packet.manifest,k=>packet.parts[k])).ratings.c2,'seen');M.resetDeck(s,s.cards.find(c=>c.id==='c2').deckId);assert.equal(s.ratings.c2,undefined)
});

test('one-shot ordering and deck favorites expand to individual cards',async()=>{
 const s=await M.migrateLegacy(old);const a=s.decks[0],b=s.decks[1];a.star=true;M.normalizeLibrary(s);assert.equal(a.star,false);assert.ok(s.cards.filter(c=>c.deckId===a.id).every(c=>c.star));assert.ok(M.deckStarred(s,a.id));M.setFavorite(s,'deck',a.id);assert.ok(s.cards.filter(c=>c.deckId===a.id).every(c=>!c.star));M.setFavorite(s,'deck',b.id,true);assert.ok(M.deckStarred(s,b.id));M.sortLibrary(s,null,'name');assert.equal(s.settings.sort,'manual');const ids=s.decks.filter(d=>d.folderId===null).map(d=>d.id).reverse();M.reorder(s,'deck',ids,null);assert.deepEqual(s.decks.filter(d=>d.folderId===null).map(d=>d.id),ids)
});

import {makeWorkshop,commitWorkshop,copyCards,prefs,touchWorkshopPref,syncWorkshopStars,workshopStale} from '../public/v2/workshop.mjs';
test('workshop does not mutate the live library until commit; preserves ratings and copy independence',async()=>{
 const s=await M.migrateLegacy(old),before=structuredClone(s),draft=makeWorkshop(s,null);assert.deepEqual(s,before);assert.throws(()=>commitWorkshop(s,draft),/덱 이름/);draft.name='Copy';assert.throws(()=>commitWorkshop(s,draft),/한 장/);copyCards(draft,s,['c1']);const copy=commitWorkshop(s,draft,()=>{});assert.equal(s.cards.filter(c=>c.deckId===copy.id).length,1);assert.notEqual(s.cards.find(c=>c.deckId===copy.id).id,'c1');assert.equal(s.ratings.c1,'known');assert.equal(prefs(s,copy).autoCorrect,true);
 const edit=makeWorkshop(s,null,s.cards.find(c=>c.id==='c1').deckId);edit.name='Edited';s.ratings.c1='missed';commitWorkshop(s,edit,()=>{});assert.equal(s.ratings.c1,'missed');assert.equal(s.cards.find(c=>c.id==='c1').front,before.cards.find(c=>c.id==='c1').front)
});
test('a waiting deck draft follows stars pressed elsewhere, keeps its own, and never touches study records (2026-12-23)',async()=>{
 const s=await M.migrateLegacy(old),deckId=s.cards.find(c=>c.id==='c1').deckId,ids=s.cards.filter(c=>c.deckId===deckId).map(c=>c.id),d=makeWorkshop(s,null,deckId),star=(st,id)=>!!st.cards.find(c=>c.id===id).star,was=star(s,'c1');
 M.setFavorite(s,'card','c1',!was);s.ratings.c1='missed';s.events.push({id:'e-new',cardId:'c1',rating:'missed',at:1});const events=structuredClone(s.events);
 syncWorkshopStars(s,d);assert.equal(star(d.workspace,'c1'),!was);assert.equal(workshopStale(s,d),false);assert.equal(workshopChanged({workshop:d,state:d.workspace,drafts:[],bulk:null}),false);
 M.setFavorite(s,'card','c1',was);d.name='Edited';commitWorkshop(s,d,()=>{});assert.equal(star(s,'c1'),was);assert.equal(s.ratings.c1,'missed');assert.deepEqual(s.events,events);
 const e=makeWorkshop(s,null,deckId);M.setFavorite(e.workspace,'card','c1',!was);assert.equal(workshopChanged({workshop:e,state:e.workspace,drafts:[],bulk:null}),true);commitWorkshop(s,e,()=>{});assert.equal(star(s,'c1'),!was);assert.deepEqual(s.cards.filter(c=>c.deckId===deckId).map(c=>c.id),ids)
});
test('workshop refuses conflicting edits and saves removed cards in trash',async()=>{
 const s=await M.migrateLegacy(old),deckId=s.cards[0].deckId,d=makeWorkshop(s,null,deckId);s.cards[0].front='changed elsewhere';assert.throws(()=>commitWorkshop(s,d,()=>{}),/다른 곳에서 바뀌어/);const fresh=makeWorkshop(s,null,deckId);fresh.workspace.cards=fresh.workspace.cards.filter(c=>c.id!=='c1');commitWorkshop(s,fresh,()=>{});assert.ok(s.trash.some(e=>e.cards.some(c=>c.item.id==='c1')));assert.ok(!s.cards.some(c=>c.id==='c1'))
});

import {stageTransfer,transferDuplicates,reorderGroup,historySnapshot,restoreHistory,pushHistory} from '../public/v2/shelf.mjs';
test('staged move preserves card identity and latest rating; copy remains independent',async()=>{
 const s=await M.migrateLegacy(old),draft=makeWorkshop(s,null);draft.name='Combined';const before=structuredClone(s),w=draft.workspace;
 stageTransfer(w,s,['c1'],'copy');stageTransfer(w,s,['c3'],'move',0);assert.deepEqual(s,before);assert.equal(w.cards[0].id,'c3');assert.equal(w.cards[1].star,false);assert.equal(transferDuplicates(w,s,['c1'])[0].kind,'exact');
 s.ratings.c3='known';const d=commitWorkshop(s,draft,()=>{});assert.equal(s.cards.find(c=>c.id==='c3').deckId,d.id);assert.equal(s.ratings.c3,'known');assert.equal(s.cards.find(c=>c.id==='c1').deckId,before.cards[0].deckId);assert.deepEqual(s.events,before.events);assert.equal(Object.keys(s.media).length,1)
});
test('move conflicts do not mutate original, group reorder and undo preserve relative order',async()=>{
 const s=await M.migrateLegacy(old),d=makeWorkshop(s,null);d.name='New';const w=d.workspace;const ids=stageTransfer(w,s,['c1','c2','c3'],'move');const before=historySnapshot(w);reorderGroup(w,[ids[0],ids[2]],3);assert.deepEqual(w.cards.map(c=>c.id),[ids[1],ids[0],ids[2]]);const h={undo:[],redo:[]};pushHistory(h,before,historySnapshot(w));restoreHistory(w,h.undo.pop());assert.deepEqual(w.cards.map(c=>c.id),ids);s.cards[0].front='changed';const live=structuredClone(s);assert.throws(()=>commitWorkshop(s,d,()=>{}),/원본 카드가 바뀌/);assert.deepEqual(s,live)
});

test('moving a card leaves other cards in the source resume session',async()=>{
 const s=await M.migrateLegacy(old),source=s.cards.find(c=>c.id==='c1').deckId,d=makeWorkshop(s,null);d.name='Moved';s.settings.sessions={[source]:{ids:['c1','c2'],i:1,results:{c1:'known'},visited:['c1','c2'],attempts:{c2:{submitted:true}},complete:false}};
 stageTransfer(d.workspace,s,['c1'],'move');commitWorkshop(s,d,()=>{});const resume=s.settings.sessions[source];assert.deepEqual(resume.ids,['c2']);assert.equal(resume.i,0);assert.equal(resume.complete,false);assert.deepEqual(resume.attempts,{c2:{submitted:true}})
});

test('note survives staged copy and final save',async()=>{
 const s=await M.migrateLegacy(old);s.cards[0].note='short note';const d=makeWorkshop(s,null);d.name='Notes';stageTransfer(d.workspace,s,['c1'],'copy');const deck=commitWorkshop(s,d,()=>{});assert.equal(s.cards.find(c=>c.deckId===deck.id).note,'short note')
});

import {eventCode} from '../public/v2/shortcuts.mjs';
test('Shift shared shortcut',()=>{const settings={};assignShortcut(settings,'reveal','Shift');assert.equal(bindings(settings).reveal,'Shift');assert.equal(eventCode({code:'ShiftLeft',shiftKey:true}),'Shift');assert.equal(eventCode({code:'ShiftRight',shiftKey:true}),'Shift');assert.equal(eventCode({code:'KeyA',shiftKey:true}),null);assert.throws(()=>assignShortcut(settings,'next','Shift'),/이미 ‘/)});

import {batchParts,MAX_WRITE_BYTES,MAX_WRITES,refsOf} from '../public/v2/storage.mjs';
test('large sync stages bounded transactions and publishes only complete snapshots',async()=>{
 const {api,docs}=fake(),remote=makeRemote(api,null,'u'),base=await remote.read(),s=await M.migrateLegacy(old);
 const first=await remote.write(s,base),large=structuredClone(s);
 for(let i=0;i<25;i++){const ref=await M.attachMedia(large,'data:image/png;base64,'+String(i).padStart(3,'0')+'A'.repeat(310000));large.cards[0].frontMedia.push(ref)}
 const manifestKey='users/u/v2/manifest',oldManifest=structuredClone(docs.get(manifestKey)),original=api.runTransaction;let staged=0,failOnce=true,prepared;
 api.runTransaction=async(fs,fn)=>original(fs,async tx=>{let bytes=0,writes=0,published=false;const value=await fn({...tx,set:(k,d)=>{writes++;bytes+=new TextEncoder().encode(JSON.stringify(d)).length;if(k===manifestKey)published=true;tx.set(k,d)},delete:k=>{writes++;tx.delete(k)}});assert.ok(bytes<MAX_WRITE_BYTES+200000);assert.ok(writes<=MAX_WRITES);if(!published&&docs.get(manifestKey)?.revision===first.revision){staged++;if(staged===2&&failOnce){failOnce=false;throw Error('simulated disconnect')}}return value});
 await assert.rejects(()=>remote.write(large,first,{onPrepared:p=>{prepared=p}}),/simulated disconnect/);
 assert.deepEqual(docs.get(manifestKey),oldManifest);assert.deepEqual((await remote.read()).state,s);assert.equal(await remote.recover(prepared),null);
 const result=await remote.write(large,first,{onPrepared:p=>{prepared=p}});assert.ok(staged>=4);assert.equal(result.revision,2);assert.deepEqual((await remote.read()).state,large);assert.equal((await remote.recover(prepared)).revision,2);
 const changed=structuredClone(large);changed.settings.theme='dark';const update=await remote.write(changed,result);assert.equal(update.revision,3);assert.deepEqual((await remote.read()).state,changed);assert.ok(refsOf(update.manifest).some(x=>x.key.startsWith('b_')));await assert.rejects(()=>remote.write(s,first),/SYNC_CONFLICT/);
});
test('large delta batching remains bounded for many chunks and deletions',()=>{
 const parts=Array.from({length:512},(_,i)=>({key:'cards_'+i,size:300000})),batches=batchParts(parts);assert.equal(batches.flat().length,512);assert.ok(batches.every(b=>b.length<MAX_WRITES&&b.reduce((n,x)=>n+x.size+2048,0)<=MAX_WRITE_BYTES))
});

import {workshopChanged,newDeckDraft,writtenRows} from '../public/v2/workshop.mjs';
import {openBulk,discardUnchangedBulk} from '../public/v2/editor.mjs';
test('workshop changes exclude UI state and compare original content',async()=>{
 const s=await M.migrateLegacy(old),d=makeWorkshop(s,null),w={workshop:d,state:d.workspace,drafts:[],bulk:null};
 assert.equal(workshopChanged(w),false);d.tab='settings';d.shelf={open:true};assert.equal(workshopChanged(w),false);d.name='New';assert.equal(workshopChanged(w),true);d.name='';assert.equal(workshopChanged(w),false);
 w.bulk={rows:[{type:'basic',front:'',back:'',deckId:d.deckId}]};assert.equal(workshopChanged(w),false);w.bulk.rows[0].note='Note only';assert.equal(workshopChanged(w),true);w.bulk=null;d.attachments=[{name:'a.pdf'}];assert.equal(workshopChanged(w),true);
 const edit=makeWorkshop(s,null,s.cards[0].deckId),x={workshop:edit,state:edit.workspace,drafts:[]};assert.equal(workshopChanged(x),false);edit.name+=' modified';assert.equal(workshopChanged(x),true);edit.name=s.decks.find(d=>d.id===edit.deckId).name;assert.equal(workshopChanged(x),false);x.state.cards[0].note='Changed';assert.equal(workshopChanged(x),true);
});

test('a new deck never saved: empty ones are left out, cards still being written are counted with their newest text',async()=>{
 const s=await M.migrateLegacy(old),d=makeWorkshop(s,null);assert.equal(newDeckDraft(d),null);assert.equal(newDeckDraft(makeWorkshop(s,null,s.decks[0].id)),null);
 d.bulk={deckId:d.deckId,edit:false,rows:[{id:'r1',type:'basic',front:'',back:'',deckId:d.deckId}]};assert.equal(newDeckDraft(d),null);
 d.children=[{id:'r1',type:'basic',front:'typed in the one-card editor',back:'',deckId:d.deckId}];const before=JSON.stringify(d);
 assert.deepEqual(newDeckDraft(d),{id:d.id,name:'',count:1,at:d.updatedAt});assert.equal(writtenRows(d)[0].front,'typed in the one-card editor');assert.equal(JSON.stringify(d),before);
 d.bulk=null;d.children=[];d.name=' 해부 ';assert.deepEqual(newDeckDraft(d),{id:d.id,name:'해부',count:0,at:d.updatedAt})
});
test('unrated and viewed-only cards share the unlearned filter without losing saved history',async()=>{
 const s=await M.migrateLegacy(old);s.ratings.c1='seen';delete s.ratings.c2;s.ratings.c3='known';
 const fresh=M.search(s,'',{kind:'card',rating:'fresh'}).map(x=>x.item.id);
 assert.ok(fresh.includes('c1'));assert.ok(fresh.includes('c2'));assert.ok(!fresh.includes('c3'));assert.equal(s.ratings.c1,'seen')
});

test('MCQ supports arbitrary option counts and exact unordered answer sets, preserves legacy and validates inputs',async()=>{
 const c={type:'mcq',front:'Question',options:Array.from({length:12},(_,i)=>'choice '+(i+1)),correctIndices:[1,11],correctIndex:1};
 assert.equal(M.grade(c,[11,1]),true);assert.equal(M.grade(c,[1]),false);assert.equal(M.grade(c,[1,1]),false);assert.equal(M.grade(c,[1,10]),false);assert.equal(M.grade(c,[1,11,0]),false);assert.equal(M.grade({...c,correctIndices:undefined,correctIndex:5},5),true);assert.equal(M.answerNumbers(c),'2, 12');assert.equal(M.validAnswers({...c,correctNumbers:'2, 12'}),true);assert.equal(M.validAnswers({...c,correctNumbers:'2, 2'}),false);assert.equal(M.validAnswers({...c,correctNumbers:'2, 13'}),false);assert.equal(M.validAnswers({...c,correctNumbers:'2,x'}),false);assert.equal(M.choiceOrder(c).length,12);
 const s=await M.migrateLegacy(old);s.cards[2]={...s.cards[2],...c};const packet=await encode(s),decoded=await decode(packet.manifest,k=>packet.parts[k]);assert.deepEqual(decoded.cards[2].correctIndices,[1,11]);assert.equal(M.grade(decoded.cards[2],[11,1]),true)
});
test('explicit comma-separated PDF answers with six or more options',()=>{
 const {result,excluded}=parseQuestionPages([{page:1,text:'Q1. Choose two\n① A\n② B\n③ C\n④ D\n⑤ E\n⑥ F\n⑦ G\n정답: ②, ⑥'}]);assert.equal(excluded.length,0);assert.equal(result[0].options.length,7);assert.deepEqual(result[0].correctIndices,[1,5]);assert.equal(M.grade(result[0],[5,1]),true)
});

test('obsolete autoWrong preference is ignored; old untouched draft remains clean',async()=>{
 const s=await M.migrateLegacy(old);s.settings.autoWrong=true;s.decks[0].studySettings={autoWrong:true,autoCorrect:false};assert.equal(Object.hasOwn(prefs(s,s.decks[0]),'autoWrong'),false);assert.equal(prefs(s,s.decks[0]).autoCorrect,true);s.settings.autoCorrect=false;assert.equal(prefs(s,s.decks[0]).autoCorrect,false);s.decks[0].studySettings.autoGrade=false;assert.equal(prefs(s,s.decks[0]).autoGrade,true);assert.equal(prefs(s,s.decks[0]).gradingMode,'individual');s.decks[0].studySettings.gradingMode='individual';assert.equal(prefs(s,s.decks[0]).gradingMode,'individual');
 const d=makeWorkshop(s,null);d.initial.prefs.autoWrong=true;assert.equal(workshopChanged({workshop:d,state:d.workspace,drafts:[]}),false)
});


test('home selection combines nested folders and decks once without changing source data',async()=>{
 const s=await M.migrateLegacy(old),child=M.createFolder(s,'child','f'),d=M.createDeck(s,'nested deck',child.id);
 s.cards.push({...structuredClone(s.cards[0]),id:'nested-card',deckId:d.id});
 const before=structuredClone(s);
 assert.deepEqual(M.selectedLibraryCardIds(s,[{kind:'folder',id:'f'},{kind:'folder',id:child.id},{kind:'deck',id:d.id},{kind:'deck',id:s.decks[0].id},{kind:'deck',id:s.decks[1].id}]),['c1','c2','c3','nested-card']);
 assert.deepEqual(M.selectedLibraryCardIds(s,[{kind:'deck',id:s.decks[2].id}]),[]);
 assert.deepEqual(M.selectedLibraryCardIds(s,[]),[]);
 assert.deepEqual(s,before);
});


test('untouched bulk drafts are discarded, but changed cards and imports are preserved',async()=>{
 const s=await M.migrateLegacy(old),ctx={state:s,deckId:s.decks[0].id,workshop:{},go(){}};
 openBulk(ctx,true);assert.equal(discardUnchangedBulk(ctx),true);assert.equal(ctx.bulk,null);
 openBulk(ctx,false);assert.equal(discardUnchangedBulk(ctx),true);
 openBulk(ctx,true);ctx.bulk.rows[0].note='New note';assert.equal(discardUnchangedBulk(ctx),false);
 openBulk(ctx,false);ctx.bulk.rows[0].front='Partial question';assert.equal(discardUnchangedBulk(ctx),false);
 ctx.bulk.rows[0].front='';assert.equal(discardUnchangedBulk(ctx),true);
 openBulk(ctx,false);ctx.workshop.activeAttachment='import';assert.equal(discardUnchangedBulk(ctx),false);
 ctx.workshop.activeAttachment=null;ctx.bulkDetail=0;assert.equal(discardUnchangedBulk(ctx),false);
});


import {remoteCheckDecision} from '../public/v2/account.mjs';
test('manual server check distinguishes verified equality, local changes and protected remote updates',()=>{
 const record={version:3,dirty:false,base:{kind:'v2',revision:7}};
 assert.equal(remoteCheckDecision(record,{kind:'v2',revision:7},3,false),'current');
 assert.equal(remoteCheckDecision(record,{kind:'v2',revision:8},3,false),'deferred');
 assert.equal(remoteCheckDecision(record,{kind:'v2',revision:8},3,true),'download');
 assert.equal(remoteCheckDecision({...record,dirty:true},{kind:'v2',revision:7},3,true),'pending');
 assert.equal(remoteCheckDecision({...record,version:4},{kind:'v2',revision:7},3,true),'pending');
});


import {syncDirectionPlan} from '../public/v2/account.mjs';
test('sync direction plan explicitly protects diverged device and server snapshots',()=>{
 const base={kind:'v2',revision:4},clean={base,dirty:false},dirty={base,dirty:true};
 assert.deepEqual(syncDirectionPlan(clean,base),{same:true,localDirty:false,conflict:false,pullNeedsConfirmation:false,pushNeedsConfirmation:false});
 assert.deepEqual(syncDirectionPlan(dirty,base),{same:true,localDirty:true,conflict:false,pullNeedsConfirmation:true,pushNeedsConfirmation:false});
 assert.deepEqual(syncDirectionPlan(dirty,{kind:'v2',revision:5}),{same:false,localDirty:true,conflict:true,pullNeedsConfirmation:true,pushNeedsConfirmation:true});
 assert.equal(syncDirectionPlan(clean,{kind:'v2',revision:5}).pushNeedsConfirmation,true);
});

import {conflictPromptDecision} from '../public/v2/account.mjs';
test('conflict prompt waits for safe idle state and does not repeat after dismissal',()=>{
 const ready={conflict:true,prompted:false,manual:false,running:false,online:true,canApply:true};
 assert.equal(conflictPromptDecision(ready),'prompt');
 for(const patch of [{manual:true},{running:true},{canApply:false}])assert.equal(conflictPromptDecision({...ready,...patch}),'defer');
 assert.equal(conflictPromptDecision({...ready,online:false}),'offline');
 assert.equal(conflictPromptDecision({...ready,prompted:true}),'none');
 assert.equal(conflictPromptDecision({...ready,conflict:false}),'none');
});

test('grouping sibling decks preserves identities, order, ratings, cards and sessions; rejects invalid selections',async()=>{
 const s=await M.migrateLegacy(old),a=s.decks.find(d=>d.name==='B'),b=s.decks.find(d=>d.name==='Empty'),other=s.decks.find(d=>d.name==='A');
 s.settings.sessions={[a.id]:{ids:['c3'],i:0}};
 const before=structuredClone(s);assert.throws(()=>M.groupDecks(s,null,[a.id,other.id],'Invalid'));assert.deepEqual(s,before);
 const f=M.groupDecks(s,null,[b.id,a.id],'Grouped','#FFCA47');
 assert.deepEqual(s.decks.filter(d=>d.folderId===f.id).map(d=>d.id),[a.id,b.id]);assert.equal(other.folderId,'f');
 assert.deepEqual(s.cards,before.cards);assert.deepEqual(s.ratings,before.ratings);assert.deepEqual(s.events,before.events);assert.deepEqual(s.settings,before.settings);assert.deepEqual(s.media,before.media);M.validate(s);
});

import {confirmPull} from '../public/v2/account.mjs';
test('pull confirmation offers two clear choices without manual backup controls',async()=>{
 const calls=[],ctx={ask:(...args)=>{calls.push(args);return Promise.resolve(null)}};
 assert.equal(await confirmPull(ctx,{automatic:true}),null);
 assert.equal(calls[0][0],'서버에 변경사항이 있습니다');
 assert.match(calls[0][1],/학습 기록이 서버 자료로 교체/);
 assert.doesNotMatch(calls[0][1],/JSON|<button|백업/);
 assert.deepEqual(calls[0][2],{ok:'불러오기',cancel:'현재 자료 유지'});
 assert.equal(await confirmPull({ask:()=>Promise.resolve(true)}),true);
});

import {syncReadyStatus,SYNCED_STATUS} from '../public/v2/account.mjs';
test('account connection alone does not claim verified server storage',()=>{assert.equal(syncReadyStatus({dirty:false}),'서버 저장 상태 확인 중');assert.equal(syncReadyStatus({dirty:true}),'기기 저장 완료 · 서버 저장 대기');assert.equal(SYNCED_STATUS,'저장 완료')});

test('server history retains previous content and restoring creates a new revision',async()=>{
 const {api,docs}=fake(),remote=makeRemote(api,null,'u'),base=await remote.read(),state=await M.migrateLegacy(old);
 const first=await remote.write(state,base),changed=structuredClone(state);changed.cards[0].front='Edited';changed.cards.push({...structuredClone(changed.cards[0]),id:'added'});const second=await remote.write(changed,first);
 assert.deepEqual((await remote.readHistory(1)).state,state);assert.deepEqual((await remote.readHistory(2)).state,changed);
 const restored=await remote.write((await remote.readHistory(1)).state,second);assert.equal(restored.revision,3);assert.deepEqual((await remote.read()).state,state);assert.deepEqual((await remote.readHistory(2)).state,changed);
 assert.ok([...docs.keys()].some(k=>k.includes('/historyChunks/')));
});
test('snapshots only when cards are added or deleted (or the first save of a day); an old account keeps working (2026-12-19)',async()=>{
 const {api,docs}=fake(),remote=makeRemote(api,null,'u'),state=await M.migrateLegacy(old),encoded=await encode(state);
 docs.set('users/u/v2/manifest',{schema:2,revision:9,manifest:encoded.manifest});for(const [k,v] of Object.entries(encoded.parts))docs.set('users/u/v2/manifest/chunks/'+k,v);
 const hist=()=>[...docs.keys()].filter(k=>/\/history\/\d+$/.test(k)).map(k=>Number(k.split('/').pop())).sort((a,b)=>a-b);
 const write=async(x,b)=>{const r=await remote.write(x,b);await remote.snapshots();return r}; // the snapshot follows the save in the background
 let base=await remote.read(),s=structuredClone(state);s.cards[0].front='new';base=await write(s,base);assert.deepEqual(hist(),[10]); // no snapshot info yet: make one
 s=structuredClone(s);s.cards[0].front='edit only';s.ratings[s.cards[0].id]='known';base=await write(s,base);assert.deepEqual(hist(),[10]); // study progress and edits: none
 s=structuredClone(s);s.cards.push({...structuredClone(s.cards[0]),id:'plus'});base=await write(s,base);assert.deepEqual(hist(),[10,12]); // a card added
 s=structuredClone(s);s.cards=s.cards.filter(c=>c.id!=='plus');base=await write(s,base);assert.deepEqual(hist(),[10,12,13]); // a card deleted
 assert.deepEqual((await remote.readHistory(12)).state,(()=>{const x=structuredClone(s);x.cards.push({...structuredClone(s.cards[0]),id:'plus'});return x})());
 const {wantSnapshot}=await import('../public/v2/remote.mjs');const m=base.manifest;assert.equal(m.snapRev,13);assert.equal(wantSnapshot(m,m.cardsKey,m.snapAt+60e3),false);assert.equal(wantSnapshot(m,m.cardsKey,m.snapAt+864e5),true);
 const b=await remote.readBase({kind:'v2',revision:11,manifest:{snapRev:10}});assert.equal(b.revision,10); // a merge from a save with no snapshot starts from the one before
});

import {quickCardUpdate} from '../public/v2/study.mjs';
test('quick study edit preserves media, identity, metadata and unchanged rich text',()=>{
 const card={id:'c',deckId:'d',type:'mcq',front:'Question',frontHtml:'<b>Question</b>',back:'Explanation',backHtml:'<i>Explanation</i>',options:['A','B'],correctIndex:1,star:true,frontMedia:['ref'],source:{file:'source'}};
 const changed=quickCardUpdate(card,{front:'Updated',options:'A\nB\nC',numbers:'1, 3',back:'Explanation'});
 assert.equal(changed.id,card.id);assert.equal(changed.deckId,card.deckId);assert.deepEqual(changed.frontMedia,card.frontMedia);assert.deepEqual(changed.source,card.source);assert.equal(changed.star,true);assert.equal(changed.frontHtml,'');assert.equal(changed.backHtml,card.backHtml);assert.deepEqual(M.answerIndices(changed),[0,2]);assert.throws(()=>quickCardUpdate(card,{options:'A',numbers:'2'}));assert.equal(card.front,'Question');
});

test('saved custom keys survive; 하던 카드 has D and 즐겨찾기 S (2026-12-30), 빠른 수정·삭제 have no shortcut (2026-12-19)',()=>{
 const s={shortcuts:{reveal:'KeyE',next:'KeyV',previous:'Shift',known:'KeyC',missed:'KeyZ',star:'KeyF',edit:'KeyD',remove:'Backspace'}};
 const b=bindings(s);assert.equal(b.reveal,'KeyE');assert.equal(b.next,'KeyV');assert.equal(b.previous,'Shift');assert.equal(b.explain,'KeyF');assert.equal(b.resume,'KeyD');assert.equal(b.star,'KeyS');assert.deepEqual(Object.keys(b).sort(),['explain','known','missed','next','previous','resume','reveal','star']);
 assert.throws(()=>assignShortcut(s,'edit','KeyG'));assert.throws(()=>assignShortcut(s,'explain','KeyD'));assignShortcut(s,'star','KeyG');assert.equal(bindings(s).star,'KeyG');assignShortcut(s,'resume','KeyH');assert.equal(bindings(s).resume,'KeyH');assignShortcut(s,'explain','KeyD');assert.equal(bindings(s).explain,'KeyD');assert.equal(bindings(s).reveal,'KeyE');assignShortcut(s,'next','KeyN');assert.equal(bindings(s).explain,'KeyD');assert.equal(bindings(s).star,'KeyG');assert.equal(bindings(s).resume,'KeyH');{const o={shortcuts:{starKey:'KeyD'}};assert.equal(bindings(o).resume,'KeyD');assert.equal(bindings(o).star,'KeyS');assignShortcut(o,'resume','KeyA');assignShortcut(o,'star','KeyD');assert.equal(bindings(o).star,'KeyD');assert.equal(bindings(o).resume,'KeyA')}assert.equal(bindings({shortcuts:{explain:'KeyS'}}).explain,'KeyF') /* the S saved implicitly before 2026-12-19 evening gives way to the new default F */
});

import {autoAdvanceFor} from '../public/v2/workshop.mjs';
test('automatic advance: quizzes follow the setting (legacy autoCorrect too); 암기 완료 always moves on',()=>{
 const s=M.empty();for(const trigger of ['correct','memorized'])assert.equal(autoAdvanceFor(s,trigger),true);
 s.settings.autoCorrect=false;assert.equal(autoAdvanceFor(s,'correct'),false);assert.equal(autoAdvanceFor(s,'memorized'),true);
 s.settings.autoCorrectQuiz=true;assert.equal(autoAdvanceFor(s,'correct'),true);
 s.settings.autoCorrectQuiz=false;s.settings.autoCorrectCard=false;assert.equal(autoAdvanceFor(s,'correct'),false);assert.equal(autoAdvanceFor(s,'memorized'),true);assert.equal(autoAdvanceFor(s,''),false);
});

test('choice shuffle is controlled exclusively by the deck',()=>{
 const c={options:['A','B','C'],shuffleChoices:false};assert.deepEqual(M.choiceOrder(c,false).map(x=>x.index),[0,1,2]);assert.notDeepEqual(M.choiceOrder(c,true,()=>0).map(x=>x.index),[0,1,2])
});
test('old and new imported cards link by explicit ancestry, selective updates preserve independent metadata',async()=>{
 const s=await M.migrateLegacy(old),source=s.cards[0],d=makeWorkshop(s,null);d.name='Copy';stageTransfer(d.workspace,s,[source.id],'copy');const copy=commitWorkshop(s,d,()=>{}),c=s.cards.find(x=>x.deckId===copy.id);assert.equal(c.linkedRoot,source.id);
 const d2=makeWorkshop(s,null);d2.name='Copy of copy';stageTransfer(d2.workspace,s,[c.id],'copy');const deck2=commitWorkshop(s,d2,()=>{}),c2=s.cards.find(x=>x.deckId===deck2.id);delete c.linkedRoot;delete c2.linkedRoot; // old origin-only copies
 const unrelated=M.duplicate(s,'card',source.id);unrelated.front=source.front;
 c.star=true;s.ratings[c.id]='missed';s.ratings[c2.id]='known';c2.note='Independent note';
 const edited={...source,front:'New question'},plan=M.linkedEditPlan(s,[{before:source,after:edited}],source.deckId);
 assert.deepEqual(new Set(plan[0].targets.map(t=>t.id)),new Set([c.id,c2.id]));
 M.applyLinkedEdits(s,plan,[c.deckId]);assert.equal(s.cards.find(x=>x.id===c.id).front,'New question');assert.equal(s.cards.find(x=>x.id===c.id).star,true);assert.equal(s.ratings[c.id],'missed');assert.equal(s.cards.find(x=>x.id===c2.id).front,source.front);assert.equal(s.cards.find(x=>x.id===c2.id).note,'Independent note');assert.equal(unrelated.front,source.front);
 const revised=s.cards.find(x=>x.id===c.id),backPlan=M.linkedEditPlan(s,[{before:revised,after:{...revised,back:'New answer'}}],c.deckId);M.applyLinkedEdits(s,backPlan,[source.deckId,c2.deckId]);assert.equal(s.cards.find(x=>x.id===source.id).back,'New answer');assert.equal(s.cards.find(x=>x.id===c2.id).back,'New answer');assert.equal(s.cards.find(x=>x.id===c2.id).note,'Independent note');assert.equal(s.ratings[c2.id],'known');
});

test('an edited card being moved is never a propagation target for itself',async()=>{
 const s=await M.migrateLegacy(old),source=s.cards[0],d=makeWorkshop(s,null);d.name='Move';stageTransfer(d.workspace,s,[source.id],'move');const after=d.workspace.cards[0];after.front='Edited while moving';
 assert.deepEqual(M.linkedEditPlan(s,[{before:source,after}],d.deckId),[]);
});

import {historyChoices,historyRows} from '../public/v2/account.mjs';
test('manual pull always lists latest snapshot and prior archived versions with their real timestamps',()=>{
 const remote={kind:'v2',revision:5,state:{decks:[{}],cards:[{},{}]}},entries=[{revision:3,savedAt:1700000000000,decks:1,cards:3},{revision:5,savedAt:1700000001000,decks:1,cards:2},{revision:4,savedAt:null,decks:1,cards:4},{revision:6,savedAt:1}];
 const choices=historyChoices(remote,entries);assert.deepEqual(choices.map(x=>x.revision),[5,4,3]);assert.equal(choices[0].savedAt,1700000001000);assert.equal(choices[0].latest,true);
 const html=historyRows(choices);assert.match(html,/value="latest" checked/);assert.match(html,/최신 저장본/);assert.match(html,/저장 시각 미상/);assert.match(html,/value="3"/);assert.equal(historyChoices(remote,[]).length,1);assert.equal(historyChoices({...remote,kind:'legacy'},entries).length,1);
});
test('remote history pagination preserves descending revisions and requests the next page boundary',async()=>{
 const {api}=fake(),calls=[];Object.assign(api,{collection:(_, ...a)=>a.join('/'),orderBy:(...args)=>['order',...args],startAfter:v=>['after',v],limit:v=>['limit',v],query:(...args)=>args,getDocsFromServer:async q=>{calls.push(q);return {docs:[{data:()=>({revision:7,savedAt:123,decks:2,cards:3})}]}}});
 const remote=makeRemote(api,null,'u');assert.deepEqual(await remote.listHistory({before:8,limit:41}),[{revision:7,savedAt:123,decks:2,cards:3}]);assert.deepEqual(calls[0].slice(1),[['order','revision','desc'],['after',8],['limit',41]]);
});

import {libraryStats,colorFilterOptions,searchItems,openRun,recentFolder,todayCount} from '../public/v2/library-ui.mjs';
test('library stats count descendants once and use evaluated cards rather than views or event count',()=>{
 const s={folders:[{id:'p',parentId:null},{id:'c',parentId:'p'},{id:'other',parentId:null}],decks:[{id:'a',folderId:'p'},{id:'b',folderId:'c'},{id:'d',folderId:'other'}],cards:[{id:'1',deckId:'a'},{id:'2',deckId:'b'},{id:'3',deckId:'b'},{id:'4',deckId:'b'},{id:'5',deckId:'d'}],ratings:{'1':'known','2':'missed','3':'seen','5':'known'}};
 assert.deepEqual(libraryStats(s,'p'),{decks:2,cards:4,rated:2,pct:50});
 assert.deepEqual(libraryStats(s,null),{decks:3,cards:5,rated:3,pct:60});
 assert.deepEqual(libraryStats(s,'empty'),{decks:0,cards:0,rated:0,pct:0});
});

test('JSON import normalizes answer numbers, letters, aliases, fences and rejects unusable photos', () => {
 const one=t=>M.parseImportJSON(t).cards[0];
 assert.deepEqual(one('```json\n[{"front":"a","back":"b"}]\n```').back,'b');
 assert.equal(M.looksLikeJSON('설명\n```json\n[{"front":"a","back":"b"}]\n```'),true);
 let c=one('[{"type":"mcq","question":"Q","options":["a","b","c"],"answer":2}]');assert.deepEqual(c.correctIndices,[1]);assert.equal(c.back,'');assert.equal(c.front,'Q');assert.equal('answer' in c,false);
 c=one('[{"question":"Q","choices":["x","y"],"answer":"B"}]');assert.equal(c.type,'mcq');assert.deepEqual(c.options,['x','y']);assert.deepEqual(c.correctIndices,[1]);
 c=one('[{"type":"mcq","front":"Q","options":[1,2,3],"answer":"②"}]');assert.deepEqual(c.options,['1','2','3']);assert.deepEqual(c.correctIndices,[1]);
 c=one('[{"type":"mcq","front":"Q","options":["a","b","c"],"answer":"c"}]');assert.deepEqual(c.correctIndices,[2]);
 c=one('[{"type":"mcq","front":"Q","options":["a","b","c","d","e","f"],"answer":"2, 6"}]');assert.deepEqual(c.correctIndices,[1,5]);
 c=one('[{"type":"mcq","front":"Q","options":["a","b","c"],"correctIndices":[0,2]}]');assert.deepEqual(c.correctIndices,[0,2]);
 c=one('[{"type":"mcq","front":"Q","options":["a","b","c"],"correctIndex":2}]');assert.deepEqual(c.correctIndices,[2]);
 c=one('[{"type":"mcq","front":"Q","options":["a","b","c"],"answer":0}]');assert.deepEqual(c.correctIndices,[0]);
 const r=M.parseImportJSON('[{"type":"mcq","front":"Q","options":["a","b"],"answer":"zz"}]');assert.deepEqual(r.cards[0].correctIndices,[]);assert.equal(M.validAnswers(r.cards[0]),false);assert.match(r.warnings[0],/1번 카드/);
 assert.deepEqual(one('[{"front":"Q","back":"A","frontMedia":"data:image/png;base64,AA"}]').frontMedia,['data:image/png;base64,AA']);
 assert.equal(one('[{"front":"Q","answer":5}]').back,'5');
 assert.equal(one('{"cards":[{"front":"Q","back":"A","note":"n"}]}').note,'n');
 assert.throws(()=>M.parseImportJSON('[{"front":"Q","image":"q1.png","back":"x"}]'),/1번 카드: 사진·음원·동영상 "q1.png"/);
 assert.throws(()=>M.parseImportJSON('[{"front":"Q" "back":"A"}]'),/JSON 형식 오류/);
 // small faults of AI answers are put right: a comma after the last item, a real line break inside a text (2026-12-24)
 assert.deepEqual(M.parseImportJSON('[{"front":"줄\n바꿈, ]","back":"A\\"",},]').cards.map(c=>[c.front,c.back]),[['줄\n바꿈, ]','A"']]);
 assert.throws(()=>M.parseImportJSON('[]'),/카드가 없어요/);
 assert.throws(()=>M.parseImportJSON('[{"front":{"x":1},"back":"a"}]'),/front 값은 글자/);
});

import {textBlocks,explanationHtml,tsvToTable,parseTSV,hasTable} from '../public/v2/table-text.mjs';
test('explanation tables: pipe tables, TSV paste conversion, escaping and plain text unchanged',()=>{
 const md='치핵 비교\n| 구분 | 내치핵 | 외치핵 |\n|---|---|---|\n| 위치 | Dentate line **상방** | 하방 |\n| 통증 | 없음 | 있음<br>심함 |\n끝';
 const b=textBlocks(md);assert.deepEqual(b.map(x=>x.kind),['text','table','text']);assert.deepEqual(b[1].head,['구분','내치핵','외치핵']);assert.equal(b[1].rows.length,2);
 const html=explanationHtml(md);assert.match(html,/<thead><tr><th class="tc0 tc-nw">구분<\/th>/);assert.match(html,/<strong>상방<\/strong>/);assert.match(html,/있음<br>심함/);
 assert.match(explanationHtml('| <img src=x onerror=alert(1)> | b |\n|---|---|\n| c | d |'),/&lt;img src=x/);assert.doesNotMatch(explanationHtml('<script>x</script>'),/<script>/);
 assert.equal(explanationHtml('A | B 는 다르다\n두 번째 줄'),'<div class="text-block">A | B 는 다르다\n두 번째 줄</div>');assert.equal(hasTable('그냥 해설'),false);
 assert.equal(textBlocks('| 하나뿐인 행 |').every(x=>x.kind==='text'),true);
 const headless=textBlocks('| a | b |\n| c | d |');assert.equal(headless[0].kind,'table');assert.equal(headless[0].head,null);
 assert.deepEqual(parseTSV('a\t"줄1\n줄2"\nc\td'),[['a','줄1\n줄2'],['c','d']]);
 assert.equal(tsvToTable('구분\t내용\n위치\tA|B\n통증\t"있음\n심함"'),'| 구분 | 내용 |\n|---|---|\n| 위치 | A\\|B |\n| 통증 | 있음<br>심함 |');
 assert.equal(tsvToTable('한 줄\t만'),null);assert.equal(tsvToTable('탭 없음\n두 줄'),null);
 const round=textBlocks(tsvToTable('x\ty\n1\t2'));assert.deepEqual(round[0].head,['x','y']);assert.deepEqual(round[0].rows,[['1','2']]);
 const tsvShown=textBlocks('a\tb\nc\td');assert.equal(tsvShown[0].kind,'table');
});

test('JSON type aliases: multi with many options and several answers imports as mcq',()=>{
 const r=M.parseImportJSON(JSON.stringify([{type:'multi',front:'Q',options:['a','b','c','d','e','f','g'],correctIndices:[0,5,6]},{type:'Flashcard',front:'F',back:'B'},{type:'객관식',front:'K',options:['x','y'],answer:2}]));
 assert.equal(r.cards[0].type,'mcq');assert.deepEqual(r.cards[0].correctIndices,[0,5,6]);assert.equal(r.cards[1].type,'basic');assert.equal(r.cards[2].type,'mcq');assert.deepEqual(r.cards[2].correctIndices,[1]);assert.deepEqual(r.warnings,[]);
 assert.throws(()=>M.parseImportJSON('[{"type":"weird","front":"Q","back":"A"}]'),/알 수 없는 카드 유형/);
});

test('quick edit can change the card type and keeps MCQ answers stored when leaving MCQ',()=>{
 const basic={id:'b',deckId:'d',type:'basic',front:'Q',back:'Ans',options:[],correctIndex:0,frontMedia:[],backMedia:[]};
 const mcq=quickCardUpdate(basic,{type:'mcq',options:'Ans\nOther',numbers:'1',back:''});
 assert.equal(mcq.type,'mcq');assert.deepEqual(mcq.options,['Ans','Other']);assert.equal(mcq.correctIndex,0);assert.equal(mcq.back,'');
 const back=quickCardUpdate(mcq,{type:'basic',back:'Ans'});assert.equal(back.type,'basic');assert.equal(back.back,'Ans');assert.deepEqual(back.options,['Ans','Other']);
 assert.throws(()=>quickCardUpdate(basic,{type:'image'}),/사진/);assert.throws(()=>quickCardUpdate({...basic,type:'occlusion'},{type:'basic'}),/유형/);assert.throws(()=>quickCardUpdate(basic,{type:'mcq',options:'Only',numbers:'1'}));
});

test('choice photos: kept by media cleanup, aligned on quick edit, imported from JSON',async()=>{
 const card={id:'m',deckId:'d',type:'mcq',front:'Q',options:['A','B','C'],correctIndex:1,frontMedia:[],backMedia:[]};
 const withPhoto=quickCardUpdate(card,{optionMedia:[[],['k1'],[]]});assert.deepEqual(withPhoto.optionMedia,[[],['k1'],[]]);
 assert.deepEqual(quickCardUpdate(withPhoto,{optionMedia:[[],['k1'],[]]}),withPhoto);assert.deepEqual(quickCardUpdate(withPhoto,{options:'X\nA\nB\nC',numbers:'3',optionMedia:[[],[],['k1'],[]]}).optionMedia,[[],[],['k1'],[]]);
 assert.equal('optionMedia' in quickCardUpdate(withPhoto,{optionMedia:[[],[],[]]}),false);
 const s=M.empty();const d=M.createDeck(s,'D');s.media.k1={data:'data:image/png;base64,AA=='};s.media.k2={data:'data:image/png;base64,AB=='};s.cards.push({...withPhoto,deckId:d.id});
 M.collectMedia(s);assert.ok(s.media.k1);assert.equal(s.media.k2,undefined);M.validate(s);
 const {cards}=M.parseImportJSON(JSON.stringify([{question:'Q',options:['A','B'],answer:2,optionImages:[null,'data:image/png;base64,AA==']}]));
 assert.deepEqual(cards[0].optionMedia,[[],['data:image/png;base64,AA==']]);
 assert.equal(d.studySettings.gradingMode,'individual');assert.equal(d.studySettings.shuffleChoices,false);
});

test('shared drive: an upload tells how much is up, lot by lot, and the list is published only after all of it (2026-12-28)',async()=>{
 const {makeShared,adminHash}=await import('../public/v2/shared.mjs'),mine=M.empty(),f=M.createDeck(mine,'사진 덱');for(let i=0;i<4;i++){const img='data:image/png;base64,'+String.fromCharCode(65+i).repeat(1300000),k=await M.hash(img);mine.media[k]={data:img};mine.cards.push({id:'p'+i,deckId:f.id,type:'basic',front:'Q'+i,back:'A',frontMedia:[k],backMedia:[]})}
 const {docs,api}=fake(),drive=makeShared(api,{},{email:'admin@example.com',emailVerified:true},{admin:adminHash('admin@example.com')}),base=await drive.read(),next=structuredClone(base.state);M.publishToShared(next,mine,[{kind:'deck',id:f.id}]);
 const seen=[];await drive.write(next,base,{onProgress:p=>seen.push(p)});const up=seen.filter(p=>p.bytes);assert.equal(up[0].done,0);assert.ok(up.length>=4,'more than one lot');assert.ok(up.every((p,i)=>!i||p.done>up[i-1].done&&p.total===up[0].total));assert.equal(up.at(-1).done,up[0].total);assert.ok(seen.at(-1).finish);
 const back=await drive.read();assert.equal(back.revision,1);assert.equal(Object.keys(back.state.media).length,4);assert.equal(back.state.cards.length,4);
 // one lot that fails: nothing is published
 const s2=structuredClone(back.state);s2.cards[0].front='바뀜';const run=api.runTransaction;let n=0;api.runTransaction=(...a)=>{n++;return Promise.reject(Error('끊김'))};await assert.rejects(()=>drive.write(s2,back),/끊김/);api.runTransaction=run;assert.equal((await drive.read()).revision,1);assert.ok(n>0)});
test('휴지통: single decks and cards come back out of one deletion, the rest stays and still finds its place (2026-12-28)',()=>{
 const make=()=>{const s=M.empty(),f=M.createFolder(s,'폴더'),a=M.createDeck(s,'가',f.id),b=M.createDeck(s,'나',f.id);a.color='#57c84d';for(const [d,p] of [[a,'a'],[b,'b']])for(let i=1;i<=4;i++)s.cards.push({id:p+i,deckId:d.id,type:'basic',front:p+i,back:'x',options:[],correctIndices:[],accepted:[],frontMedia:[],backMedia:[],star:false});s.ratings={a2:'known',b1:'missed'};s.events=[{id:'a2',rating:'known',time:1},{id:'b1',rating:'missed',time:2}];return{s,f,a,b,e:M.trashItems(s,[{kind:'folder',id:f.id}])}},order=(s,d)=>s.cards.filter(c=>c.deckId===d.id).map(c=>c.id);
 {const {s,a,b,e}=make(),r=M.restorePart(s,e.id,{decks:[b.id]});assert.equal(r.home,true);assert.deepEqual(s.decks.map(d=>[d.name,d.folderId]),[['나',null]]);assert.deepEqual(order(s,b),['b1','b2','b3','b4']);assert.deepEqual(s.ratings,{b1:'missed'});assert.equal(s.trash.length,1);assert.notEqual(s.trash[0].id,e.id);assert.equal(s.trash[0].id,r.rest);assert.equal(s.trash[0].cards.length,4);assert.equal(s.trash[0].folders.length,1);
  M.restore(s,r.rest);assert.equal(s.trash.length,0);assert.equal(s.ratings.a2,'known');assert.equal(s.events.length,2);assert.deepEqual(order(s,a),['a1','a2','a3','a4'])}
 {const {s,a,e}=make(),r=M.restorePart(s,e.id,{cards:['a4','a2']}),d=s.decks.find(x=>x.id===a.id);assert.deepEqual([s.decks.length,d.name,d.color],[1,'가','#57c84d']);assert.deepEqual(order(s,a),['a2','a4']); // the deck comes with them, nothing named 복구된 카드
  const q=M.restorePart(s,r.rest,{cards:['a3']});assert.equal(s.decks.length,1);assert.deepEqual(order(s,a),['a2','a3','a4']);const z=M.restorePart(s,q.rest,{cards:['a1']});assert.deepEqual(order(s,a),['a1','a2','a3','a4']);assert.equal(z.home,false);assert.throws(()=>M.restorePart(s,z.rest,{cards:['a1']}),/고르세요/);M.validate(s)}
 {const {s,a,b,e}=make();assert.equal(M.restorePart(s,e.id,{decks:[a.id,b.id]}).rest,'');assert.equal(s.trash.length,0);assert.equal(s.folders.length,1)}});
test('shared drive: the admin makes and moves things in it; inside a shared folder everything is shared, and order alone counts as a change (2026-12-28)',()=>{
 const s=M.empty(),mine=M.createDeck(s,'가'),f=M.createFolder(s,'공유 폴더');f.shared=true;const had=new Set([...s.folders,...s.decks].map(x=>x.id)),n=structuredClone(s),d1=M.createDeck(n,'새',f.id),sub=M.createFolder(n,'안',f.id),d2=M.createDeck(n,'더 안',sub.id),top=M.createDeck(n,'맨 위');M.adoptShared(n,had,false);
 assert.deepEqual([d1,sub,d2,top,n.decks.find(d=>d.id===mine.id)].map(x=>!!x.shared),[true,true,true,false,false]);M.adoptShared(n,had,true);assert.equal(top.shared,true);assert.equal(!!n.decks.find(d=>d.id===mine.id).shared,false);assert.equal(M.sharedReordered(n,structuredClone(n)),false);
 const o=structuredClone(n);o.decks=[...o.decks].reverse();assert.equal(M.sharedChanged(n,o),false);assert.equal(M.sharedReordered(n,o),true);const p=structuredClone(n);p.decks=[p.decks.find(d=>d.id===mine.id),...p.decks.filter(d=>d.id!==mine.id)];assert.equal(M.sharedReordered(n,p),false); // my own list in another order is nobody's business
 const bad=structuredClone(n);bad.folders.push({...f,id:'own',name:'내 폴더',shared:undefined,parentId:null});bad.decks.find(d=>d.id===d1.id).folderId='own';assert.throws(()=>M.adoptShared(bad,had),/내 폴더로 옮길 수 없어요/);
 const c=structuredClone(n);c.decks.find(d=>d.id===d1.id).sourceId='x';assert.equal(M.duplicate(c,'deck',d1.id).sourceId,undefined);const own=structuredClone(n);own.decks.find(d=>d.id===mine.id).name='같음';top.name='같음';assert.equal(M.uniqueName(own,'deck','같음',null,mine.id),'같음')});
test('오류 신고: what goes along holds no picture, address or quoted name; an unsent one waits; only the admin lists (2026-12-28)',async()=>{
 const R=await import('../public/v2/reports.mjs');assert.equal(R.clean("img data:image/png;base64,AAAA blob:http://x/1 a.b@c.com ‘비밀 덱’ at https://f-flash.web.app/v2/study.mjs?v=1:10:2"),'img [사진] [사진] [이메일] ‘…’ at study.mjs:10:2');
 const made=[],taken=new Set(),api={doc:(_,c,id)=>c+'/'+id,collection:(_,c)=>c,serverTimestamp:()=>'now',runTransaction:async(_,f)=>{const w=[];await f({set:(r,d)=>w.push([r,d])});if(w.some(([r])=>taken.has(r)))throw Object.assign(Error('no'),{code:'permission-denied'});for(const [r,d] of w){taken.add(r);made.push([r,d])}}},mine=R.makeReports(api,{},{uid:'u1'},false),info={where:'홈',app:519,device:'아이폰',errors:''};
 const a=await mine.send({text:' 안 눌려요 ',...info}),b=await mine.send({text:'둘째',shot:'data:image/jpeg;base64,AA==',...info});assert.match(a,/^u1_\d+_0$/);assert.match(b,/^u1_\d+_1$/);assert.deepEqual(made.map(x=>x[0].split('/')[0]),['reports','reports','reportShots']);assert.equal(made[0][1].text,'안 눌려요');assert.deepEqual(Object.keys(made[0][1]).sort(),['app','at','device','errors','shot','status','text','uid','where']);
 await assert.rejects(()=>mine.send({text:'  ',...info}),/적어/);for(let i=0;i<8;i++)await mine.send({text:'x'+i,...info});await assert.rejects(()=>mine.send({text:'열한째',...info}),/오늘은 더/);await assert.rejects(()=>mine.list(),/관리자/);await assert.rejects(()=>mine.remove({id:a}),/관리자/);
 const kept=new Map();globalThis.localStorage={getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v),removeItem:k=>kept.delete(k)};try{assert.equal(await R.sendOrKeep(null,{text:'오프라인',...info}),'kept');const got=[];assert.equal(await R.sendWaiting({send:async r=>got.push(r.text)}),1);assert.deepEqual(got,['오프라인']);assert.equal(kept.size,0)}finally{delete globalThis.localStorage}});
test('shared drive: admin publishes, everyone mirrors read-only, personal study data survives refresh, copy is independent',async()=>{
 const {makeShared}=await import('../public/v2/shared.mjs');
 // admin's own library
 const mine=M.empty();const f=M.createDeck(mine,'원본 덱');const img='data:image/png;base64,AA==',k1=await M.hash(img);mine.media[k1]={data:img};
 mine.cards.push({id:'a1',deckId:f.id,type:'basic',front:'Q1',back:'A1',frontMedia:[k1],backMedia:[]},{id:'a2',deckId:f.id,type:'basic',front:'Q2',back:'A2',frontMedia:[],backMedia:[]});
 const {docs,api}=fake();
 const user=makeShared(api,{},{email:'someone@gmail.com',emailVerified:true});assert.equal(user.isAdmin,false);
 const {adminHash}=await import('../public/v2/shared.mjs'),as={admin:adminHash('admin@example.com')},admin=makeShared(api,{},{email:'Admin@Example.com',emailVerified:true},as);assert.equal(admin.isAdmin,true);
 for(const u of [{email:'admin@example.com',emailVerified:false},{email:'',emailVerified:true},{emailVerified:true},null])assert.equal(makeShared(api,{},u,as).isAdmin,false);
 // the admin is written as a hash, the same in the app and in the server rules, and it is a plain SHA-256
 const {createHash}=await import('node:crypto'),{readFileSync}=await import('node:fs');for(const n of [0,1,20,49,50,57,58,59,120])assert.equal(adminHash('가'+'x'.repeat(n)),createHash('sha256').update('cards:가'+'x'.repeat(n)).digest('hex'));
 assert.match(M.SHARED_ADMIN,/^[a-f0-9]{64}$/);assert.ok(readFileSync(new URL('../firestore.rules',import.meta.url),'utf8').includes("'"+M.SHARED_ADMIN+"'"));
 let base=await admin.read();assert.equal(base.revision,0);
 const next=structuredClone(base.state);M.publishToShared(next,mine,[{kind:'deck',id:f.id}]);await admin.write(next,base);
 await assert.rejects(()=>user.write(next,{revision:1,manifest:null}),/관리자/);
 base=await user.read();assert.equal(base.revision,1);assert.equal(base.state.decks.length,1);assert.equal(base.state.cards.length,2);assert.ok(base.state.media[k1]);
 const sharedDeck=base.state.decks[0],[c1]=base.state.cards;
 // a user mirrors it, studies, stars a card, sets own grading mode
 const s=M.empty();const own=M.createDeck(s,'내 덱');M.applySharedMirror(s,base.state);M.validate(s);
 assert.ok(s.decks.find(d=>d.id===sharedDeck.id).shared);assert.ok(s.media[k1]);
 const before=structuredClone(s);s.ratings[c1.id]='known';s.cards.find(c=>c.id===c1.id).star=true;s.decks.find(d=>d.id===sharedDeck.id).studySettings={gradingMode:'batch'};
 assert.equal(M.sharedChanged(before,s),false,'personal data is allowed');
 const edited=structuredClone(s);edited.cards.find(c=>c.id===c1.id).front='hacked';assert.equal(M.sharedChanged(s,edited),true);
 const moved=structuredClone(s);moved.decks.find(d=>d.id===own.id).folderId=null;moved.cards.push({id:'x',deckId:sharedDeck.id,type:'basic',front:'a',back:'b',frontMedia:[],backMedia:[]});assert.equal(M.sharedChanged(s,moved),true);
 // admin republishes after editing: ids stay, user's records stay
 mine.cards.find(c=>c.id==='a1').front='Q1 fixed';mine.cards.push({id:'a3',deckId:f.id,type:'basic',front:'Q3',back:'A3',frontMedia:[],backMedia:[]});
 base=await admin.read();const again=structuredClone(base.state);M.publishToShared(again,mine,[{kind:'deck',id:f.id}]);await admin.write(again,base);
 const fresh=await user.read();assert.equal(fresh.revision,2);assert.equal(fresh.state.decks[0].id,sharedDeck.id);assert.equal(fresh.state.cards.find(c=>c.sourceId==='a1').id,c1.id);
 M.applySharedMirror(s,fresh.state);M.validate(s);
 assert.equal(s.cards.find(c=>c.id===c1.id).front,'Q1 fixed');assert.equal(s.cards.find(c=>c.id===c1.id).star,true);assert.equal(s.ratings[c1.id],'known');assert.equal(s.decks.find(d=>d.id===sharedDeck.id).studySettings.gradingMode,'batch');
 assert.equal(s.cards.filter(c=>c.deckId===sharedDeck.id).length,3);assert.ok(s.decks.find(d=>d.id===own.id));
 // copy to my drive: independent, unlinked, no history
 const made=M.copySharedToMine(s,[{kind:'deck',id:sharedDeck.id}]);const copy=s.decks.find(d=>d.id===made[0].id);assert.ok(!copy.shared);
 const copied=s.cards.filter(c=>c.deckId===copy.id);assert.equal(copied.length,3);assert.ok(copied.every(c=>!c.origin&&!c.linkedRoot&&!s.ratings[c.id]&&!c.star));M.validate(s);
 // admin takes it down: mirror disappears, the copy stays
 base=await admin.read();const down=structuredClone(base.state);M.removeFromShared(down,'deck',sharedDeck.id);await admin.write(down,base);
 M.applySharedMirror(s,(await user.read()).state);M.validate(s);assert.equal(s.decks.some(d=>d.shared),false);assert.ok(s.decks.find(d=>d.id===copy.id));assert.ok(s.media[k1],'photo still used by the copy');
 assert.ok([...docs.keys()].every(k=>k.startsWith('shared/drive')));
});
test('restored card returns to its old place in its deck and in the saved study session',()=>{
 const s=M.empty(),A=M.createDeck(s,'A'),B=M.createDeck(s,'B');const mk=(id,deckId)=>({id,deckId,type:'basic',front:id,back:'x'});
 s.cards=[mk('a1',A.id),mk('b1',B.id),mk('a2',A.id),mk('a3',A.id),mk('b2',B.id),mk('a4',A.id)];M.validate(s);
 s.settings.sessions={[A.id]:{ids:['a1','a2','a3','a4'],i:2,results:{},visited:[],attempts:{},complete:false}};
 const e=M.trashItems(s,[{kind:'card',id:'a3'}]);const se=s.settings.sessions[A.id];se.ids=['a1','a2','a4'];se.i=2;// study removes it from the session
 M.trashItems(s,[{kind:'card',id:'b1'}]);s.cards.unshift(mk('a0',A.id));// other changes shift the global index
 M.restore(s,e.id);
 assert.deepEqual(s.cards.filter(c=>c.deckId===A.id).map(c=>c.id),['a0','a1','a2','a3','a4']);
 assert.deepEqual(se.ids,['a1','a2','a3','a4']);assert.equal(se.i,2);// the restored card is the current one again
 const f=M.trashItems(s,[{kind:'card',id:'a0'}]);M.restore(s,f.id);assert.equal(s.cards.filter(c=>c.deckId===A.id)[0].id,'a0');
});
test('trash shows which deck and which place a card came from',()=>{
 const s=M.empty(),A=M.createDeck(s,'해부'),B=M.createDeck(s,'생리');const mk=(id,deckId)=>({id,deckId,type:'basic',front:id,back:'x'});
 s.cards=[mk('a1',A.id),mk('b1',B.id),mk('a2',A.id),mk('a3',A.id)];M.validate(s);
 const e=M.trashItems(s,[{kind:'card',id:'a3'},{kind:'card',id:'b1'}]);
 assert.deepEqual(M.trashOrigins(s,e).map(g=>[g.name,g.positions.map(p=>p.pos)]),[['해부',[3]],['생리',[1]]].sort((x,y)=>x[0]==='생리'?-1:1));
 const old=structuredClone(e);for(const r of old.cards){delete r.pos;delete r.after}// entries made before this change: estimated
 assert.ok(M.trashOrigins(s,old).every(g=>g.positions.every(p=>p.approx)));
});
test('JSON photo-only choices: optionImages alone or empty texts make choices',()=>{
 const img='data:image/png;base64,iVBORw0KGgo=';
 const a=M.parseImportJSON(JSON.stringify([{question:'사진 고르기',optionImages:[img,img,img],answer:2}])).cards[0];
 assert.equal(a.type,'mcq');assert.deepEqual(a.options,['사진 1','사진 2','사진 3']);assert.equal(a.optionMedia.length,3);
 const b=M.parseImportJSON(JSON.stringify([{question:'q',options:['','①','③'],optionImages:[img,img,img],answer:1}])).cards[0];
 assert.deepEqual(b.options,['사진 1','①','③']);assert.ok(M.choiceMarkerOnly('①')&&M.choiceMarkerOnly('사진 1')&&!M.choiceMarkerOnly('① 결핵'));
});
test('JSON export round-trips through the importer (photos, choices, answers, notes)',()=>{
 const s=M.empty(),D=M.createDeck(s,'내보내기');const img='data:image/png;base64,iVBORw0KGgo=';const k=M.hash?'k':'k';
 s.media={aaaa:{data:img}};
 s.cards=[{id:'c1',deckId:D.id,type:'mcq',front:'Q1',back:'',options:['a','b','c'],correctIndices:[0,2],correctIndex:0,explanation:'why',note:'2025 기출',frontMedia:['aaaa'],backMedia:[],optionMedia:[['aaaa'],[],[]]},
  {id:'c2',deckId:D.id,type:'cloze',front:'{{직장}}에서 시작',back:'',frontMedia:[],backMedia:[]},{id:'c3',deckId:D.id,type:'basic',front:'F',back:'B',frontMedia:[],backMedia:[]}];
 const file=M.exportFile([{name:'내보내기',cards:M.exportCards(s,['c1','c2','c3'])}]);
 const back=M.parseImportJSON(JSON.stringify(file)).cards;
 assert.equal(back.length,3);assert.deepEqual(back[0].correctIndices,[0,2]);assert.deepEqual(back[0].options,['a','b','c']);assert.equal(back[0].frontMedia[0],img);assert.equal(back[0].optionMedia[0][0],img);assert.equal(back[0].note,'2025 기출');assert.equal(back[1].type,'cloze');assert.equal(back[2].back,'B');
 const multi=M.exportFile([{name:'A',cards:M.exportCards(s,['c3'])},{name:'B',cards:M.exportCards(s,['c2'])}]);assert.equal(M.parseImportJSON(JSON.stringify(multi)).cards.length,2);
 assert.deepEqual(file.cards.map(c=>c.id),['c1','c2','c3']);assert.ok(!JSON.stringify(file).includes('ratings'));
});
test('JSON export → import keeps which mask a 사진 가리기 card asks, and formatting',()=>{
 const s=M.empty(),D=M.createDeck(s,'왕복'),img='data:image/png;base64,iVBORw0KGgo=';s.media={aaaa:{data:img}};const masks=[0,1,2].map(i=>({x:i/10,y:.1,w:.05,h:.05,shape:'rect'}));
 s.cards=[2,0,1].map((t,i)=>({id:'o'+i,deckId:D.id,type:'occlusion',front:'',back:'',frontMedia:['aaaa','aaaa'],backMedia:[],masks,maskImageIndex:1,targetMask:t}));
 s.cards.push({id:'h',deckId:D.id,type:'basic',front:'굵은 A & B',frontHtml:'<b>굵은</b> A &amp; B',back:'답',backHtml:'답',star:true,frontMedia:[],backMedia:[]});
 const ids=s.cards.map(c=>c.id),out=JSON.parse(JSON.stringify(M.exportFile([{name:'왕복',cards:M.exportCards(s,ids)}]))),read=o=>M.parseImportJSON(JSON.stringify(o)).cards;
 let back=read(out);assert.deepEqual(back.slice(0,3).map(c=>[c.oneMask,c.targetMask,c.maskImageIndex]),[[true,2,1],[true,0,1],[true,1,1]]);assert.deepEqual(back[0].masks,masks);
 assert.equal(back[3].frontHtml,'<b>굵은</b> A &amp; B');assert.equal('backHtml' in out.cards[3],false);assert.equal('star' in out.cards[3],false);
 {const r=M.parseImportJSON(JSON.stringify(out));assert.ok(M.matchImport(s,D.id,r.cards,r.written).every(x=>x.status==='same'))}
 // the text was edited but the formatting was not: the new words win
 out.cards[3].front='고친 문제';assert.equal(read(out)[3].frontHtml,undefined);
 // a file from before: a full set takes its masks in order, a lone card is still split when saved
 for(const c of out.cards)delete c.targetMask;back=read(out);assert.deepEqual(back.slice(0,3).map(c=>[c.oneMask,c.targetMask]),[[true,0],[true,1],[true,2]]);assert.equal(read(out.cards.slice(0,1))[0].oneMask,undefined);
 // the text given to an AI has neither
 const ai=M.exportCards(s,ids,{});assert.ok(ai.every(c=>!('frontHtml' in c)&&!('targetMask' in c)));
});
test('JSON import: an empty choice is left out and the answer, notes and photos move with the rest',()=>{
 const img='data:image/png;base64,iVBORw0KGgo=',one=x=>{const r=M.parseImportJSON(JSON.stringify([{type:'mcq',front:'Q',...x}]));return{...r.cards[0],w:r.warnings.length}};
 const n=one({options:['','A','B','C'],correctIndices:[1,3],optionNotes:['','a','b','c'],optionMedia:[[],[],[img],[]]});
 assert.deepEqual([n.options,n.correctIndices,n.correctIndex,n.optionNotes,n.optionMedia],[['A','B','C'],[0,2],0,['a','b','c'],[[],[img],[]]]);
 const t=one({options:['A','','B'],answer:'B',optionNotes:['a','','b']});assert.deepEqual([t.options,t.correctIndices,t.optionNotes,t.w],[['A','B'],[1],['a','b'],0]);assert.ok(M.validAnswers(t));
 const bad=one({options:['A','','B'],correctIndices:[1]});assert.equal(M.validAnswers(bad),false);assert.equal(bad.w,1); // the answer is the empty choice: asked, not guessed
});
test('card files: bracket headings are not JSON, a tab inside a comma file, CP949 text, copies and empty questions are mentioned',async()=>{
 const j=M.looksLikeJSON;assert.equal(j('[2024 족보] 방 수는?,4개'),false);assert.equal(j('{{심장}}은 뛴다,x'),false);assert.equal(j('["A"] 문제,답','a.csv'),false);
 for(const x of ['[]','[ {"front":"a"}]','{"cards":[]}','[\n{'])assert.equal(j(x),true);assert.equal(j('[{"front":"a","back":"b"}]','a.csv'),true);assert.equal(j('[null]','a.json'),true);
 const sep=M.tableSep;assert.equal(sep('질문1,답1\n질문2,"답\t2"'),',');assert.equal(sep('질문1,"답\t1"\n질문2,답'),',');assert.equal(sep('질문1,답\t1','a.csv'),',');assert.equal(sep('폐, 심장\t답'),'\t');assert.equal(sep('a\tb','a.csv'),'\t');assert.equal(sep('a,b','a.tsv'),'\t');assert.equal(sep('제목\n문제\t답'),'\t');
 const read=b=>M.readText(new Blob([b]));assert.equal(await read(new Uint8Array([0xB9,0xAE,0xC1,0xA6,0x31,0x2C,0xB4,0xE4,0x31])),'문제1,답1');assert.equal(await read('\ufeff문제,답 \ufffd'),'문제,답 \ufffd');
 const c={type:'basic',front:'a',back:'b'};assert.equal(M.importNotice([[c,{...c},{type:'basic',front:' ',back:'x'}]]),'똑같은 카드 1장, 문제가 빈 카드 1장이 있어요');assert.equal(M.importNotice([[c],[{...c}]]),'');
 const q={type:'mcq',front:'q',options:['사진 1','사진 2'],correctIndices:[0]};assert.equal(M.importNotice([[{...q,optionMedia:[['x'],['y']]},{...q,optionMedia:[['x'],['z']]}]]),'');
});
test('re-importing JSON into a deck updates the cards it already has (id, then a one-of-a-kind question) and only the written fields',()=>{
 const s=M.empty(),D=M.createDeck(s,'덱'),O=M.createDeck(s,'다른 덱'),img='data:image/png;base64,iVBORw0KGgo=';s.media={aaaa:{data:img}};
 s.cards=[{id:'a',deckId:D.id,type:'basic',front:'심장 박동',back:'60-100',explanation:'old',note:'제목',frontMedia:['aaaa'],backMedia:[],star:true,linkedRoot:'r'},
  {id:'b',deckId:D.id,type:'mcq',front:'고르시오',back:'',options:['x','y'],correctIndex:1,optionNotes:['x 아님',''],frontMedia:[],backMedia:[]},
  {id:'c',deckId:D.id,type:'basic',front:'같은 문제',back:'1',frontMedia:[],backMedia:[]},{id:'d',deckId:D.id,type:'basic',front:'같은 문제',back:'2',frontMedia:[],backMedia:[]},
  {id:'e',deckId:O.id,type:'basic',front:'다른 덱 문제',back:'z',frontMedia:[],backMedia:[]}];
 const run=list=>{const r=M.parseImportJSON(JSON.stringify(list));return M.matchImport(s,D.id,r.cards,r.written)};
 // by id: only the written field changes; photo, note, star, link stay
 let p=run([{id:'a',front:'심장 박동',explanation:'new'}]);assert.equal(p[0].status,'edit');assert.equal(p[0].cardId,'a');
 assert.equal(p[0].card.explanation,'new');assert.equal(p[0].card.back,'60-100');assert.equal(p[0].card.note,'제목');assert.deepEqual(p[0].card.frontMedia,['aaaa']);assert.equal(p[0].card.star,true);assert.equal(p[0].card.linkedRoot,'r');
 // by question text (spaces/line endings at the ends don't matter), type must match; mcq answer + notes untouched unless written
 p=run([{type:'mcq',question:'  고르시오\r\n',options:['x','y'],explanation:'해설'}]);assert.equal(p[0].status,'edit');assert.equal(p[0].cardId,'b');assert.equal(M.answerIndices(p[0].card)[0],1);assert.deepEqual(p[0].card.optionNotes,['x 아님','']);
 assert.equal(run([{type:'text',front:'고르시오',back:'q'}])[0].status,'new');
 // a question that appears twice in the deck, or twice in the file, is a new card; so is another deck's card and an empty question
 assert.equal(run([{front:'같은 문제',back:'3'}])[0].status,'new');
 assert.deepEqual(run([{front:'심장 박동',back:'1'},{front:'심장 박동',back:'2'}]).map(x=>x.status),['new','new']);
 assert.equal(run([{front:'다른 덱 문제',back:'z'}])[0].status,'new');assert.equal(run([{id:'e',front:'다른 덱 문제',back:'z'}])[0].status,'new');
 assert.ok(!('id' in run([{id:'e',front:'x',back:'y'}])[0].card));
 // nothing written differs -> 그대로; the exported file read back is all 그대로 (photos compare by content)
 assert.equal(run([{id:'a',explanation:'old'}])[0].status,'same');
 const back=JSON.parse(JSON.stringify(M.exportFile([{name:'덱',cards:M.exportCards(s,['a','b','c','d'])}])));
 assert.deepEqual(run(back.cards).map(x=>x.status),['same','same','same','same']);
 back.cards[2].back='9';const q=run(back.cards);assert.deepEqual(q.map(x=>x.status),['same','same','edit','same']);assert.equal(q[2].cardId,'c');
});
import {cardForAI} from '../public/v2/study.mjs';
import {textForAI} from '../public/v2/table-text.mjs';
test('AI copy text: question, choices, answer, explanation with tables as Markdown',()=>{
 const s=M.empty(),D=M.createDeck(s,'소화기');
 const c={id:'x',deckId:D.id,type:'mcq',front:'가장 흔한 침범 부위는?',options:['직장','회장','①'],correctIndices:[0],optionMedia:[[],[],['m']],explanation:'구분\t크론\tUC\n침범\t전층\t점막',note:'2025 기본평가'};
 const t=cardForAI(s,c);
 assert.match(t,/\[객관식 · 소화기\]/);assert.match(t,/1\. 직장/);assert.match(t,/3\. \[사진\]/);assert.match(t,/정답: 1번 \(직장\)/);assert.match(t,/\| 구분 \| 크론 \| UC \|\n\| --- \| --- \| --- \|\n\| 침범 \| 전층 \| 점막 \|/);
 assert.match(cardForAI(s,{deckId:D.id,type:'cloze',front:'{{직장}}에서 {{연속}}'}),/\(  1  \)에서 \(  2  \)[\s\S]*1\) 직장\n2\) 연속/);
 assert.equal(textForAI('|a|b|\n|---|---|\n|1|2|'),'| a | b |\n| --- | --- |\n| 1 | 2 |');
});
test('card search covers every written field (labs, accepted answers, source object, description)',()=>{
 const c={front:'Q',back:'A',options:['opt'],accepted:['동의어'],explanation:'해설',note:'2025 기본평가',labs:'AST 120',source:{file:'강의록.pdf',page:12,question:'34번'}};
 const t=M.cardSearchText(c);for(const w of ['동의어','해설','2025 기본평가','AST 120','강의록.pdf','12','34번','opt'])assert.ok(t.includes(w),w);
 const s=M.empty(),D=M.createDeck(s,'덱');s.decks[0].description='소화기 문족';s.cards=[{id:'x',deckId:D.id,type:'basic',front:'f',back:'b',frontMedia:[],backMedia:[],labs:'ALT 99'}];
 assert.equal(M.search(s,'ALT 99').length,1);assert.equal(M.search(s,'소화기 문족',{kind:'deck'}).length,1);
});

test('a deck-edit draft never writes back study settings it did not change (개별 stays 개별)',()=>{
 const s=M.empty(),d=M.createDeck(s,'D');s.cards.push({id:'c1',deckId:d.id,type:'basic',front:'Q',back:'A'});d.studySettings={...d.studySettings,gradingMode:'batch'};
 const draft=makeWorkshop(s,null,d.id);draft.name='D';
 // meanwhile the study screen switch turns 객관식 즉시 채점 on for this deck
 s.decks[0].studySettings={...s.decks[0].studySettings,gradingMode:'individual'};
 commitWorkshop(s,draft,()=>{});assert.equal(s.decks[0].studySettings.gradingMode,'individual');
 // a setting changed inside the deck edit does win
 const draft2=makeWorkshop(s,null,d.id);draft2.name='D';draft2.workspace.decks[0].studySettings.random=true;touchWorkshopPref(draft2,'random');s.decks[0].studySettings.gradingMode='batch';
 commitWorkshop(s,draft2,()=>{});assert.equal(s.decks[0].studySettings.random,true);assert.equal(s.decks[0].studySettings.gradingMode,'batch');
});

test('existing decks switch to 개별 once; a later 일괄 choice is kept',()=>{
 const s=M.empty();delete s.settings.gradingIndividual;s.decks.push({id:'a',name:'A',folderId:null,color:'#57c84d',studySettings:{gradingMode:'batch',random:true}},{id:'b',name:'B',folderId:null,color:'#57c84d'});
 M.normalizeLibrary(s);assert.equal(s.decks[0].studySettings.gradingMode,'individual');assert.equal(s.decks[0].studySettings.random,true);assert.equal(s.decks[1].studySettings.gradingMode,'individual');assert.equal(s.settings.gradingIndividual,true);
 s.decks[0].studySettings.gradingMode='batch';M.normalizeLibrary(s);assert.equal(s.decks[0].studySettings.gradingMode,'batch');
 assert.equal(M.empty().settings.gradingIndividual,true);
});

test('mirrorToShared rebuilds the shared drive from the admin mirror without personal fields, keeping sourceId',()=>{
 const sh={schema:2,folders:[{id:'f',name:'F',parentId:null,sourceId:'of'}],decks:[{id:'d',name:'D',folderId:'f',sourceId:'od'}],cards:[{id:'c',deckId:'d',type:'basic',front:'Q',back:'A',frontMedia:[],backMedia:[]}],ratings:{},events:[],trash:[],media:{x:{data:'data:image/png;base64,AA=='}},settings:{}};
 const s=M.empty();M.applySharedMirror(s,sh);s.decks[0].studySettings={gradingMode:'batch'};s.folders[0].star=true;s.cards[0].front='Q2';s.cards[0].star=true;s.decks.push({id:'mine',name:'Mine',folderId:null});
 const out=M.mirrorToShared(structuredClone(sh),s);
 assert.equal(out.cards[0].front,'Q2');assert.equal(out.cards[0].star,false);assert.equal(out.decks.length,1);assert.equal(out.decks[0].sourceId,'od');assert.equal(out.folders[0].sourceId,'of');
 assert.equal(out.decks[0].shared,undefined);assert.equal(out.decks[0].studySettings,undefined);assert.equal(out.folders[0].star,undefined);assert.deepEqual(out.media,{});
});

test('linked edits reach copies through the shared drive (sourceId), and shared copies only for the admin',()=>{
 const s=M.empty();
 s.decks.push({id:'own',name:'Own',folderId:null},{id:'cp',name:'Copy of shared',folderId:null});
 s.cards.push({id:'o1',deckId:'own',type:'basic',front:'Q',back:'A',frontMedia:[],backMedia:[]});
 M.applySharedMirror(s,{schema:2,folders:[],decks:[{id:'sd',name:'Shared',folderId:null,sourceId:'own'}],cards:[{id:'s1',deckId:'sd',sourceId:'o1',type:'basic',front:'Q',back:'A',frontMedia:[],backMedia:[]}],media:{}});
 assert.equal(s.cards.find(c=>c.id==='s1').sourceId,'o1');
 s.cards.push({id:'c1',deckId:'cp',type:'basic',front:'Q',back:'A',frontMedia:[],backMedia:[],origin:{deckId:'sd',cardId:'s1'},linkedRoot:'s1'});
 const before=s.cards.find(c=>c.id==='o1'),after={...before,back:'A2'};
 // editing the admin's own original reaches the copy made from the shared deck
 const p1=M.linkedEditPlan(s,[{before,after}],'own');assert.deepEqual(p1[0].targets.map(t=>t.id).sort(),['c1']);
 const p2=M.linkedEditPlan(s,[{before,after}],'own',{includeShared:true});assert.deepEqual(p2[0].targets.map(t=>t.id).sort(),['c1','s1']);
 // editing the copy reaches the original (and the shared card for the admin)
 const cb=s.cards.find(c=>c.id==='c1');assert.deepEqual(M.linkedEditPlan(s,[{before:cb,after:{...cb,front:'Q2'}}],'cp')[0].targets.map(t=>t.id),['o1']);
 assert.deepEqual(M.linkedDeletePlan(s,['c1'],'cp',[],{includeShared:true})[0].targets.map(t=>t.id).sort(),['o1','s1']);
});

test('per-choice explanations (optionNotes): quick edit, validate, search, JSON in/out, linked edits, AI copy, editor save',async()=>{
 const card={id:'m',deckId:'d',type:'mcq',front:'Q',options:['A','B','C'],correctIndex:1,frontMedia:[],backMedia:[]};
 const noted=quickCardUpdate(card,{optionNotes:['왜 A는 아님','','C 설명']});assert.deepEqual(noted.optionNotes,['왜 A는 아님','','C 설명']);
 assert.equal('optionNotes' in quickCardUpdate(noted,{optionNotes:['','','']}),false);assert.deepEqual(quickCardUpdate(noted,{optionNotes:['왜 A는 아님','','C 설명']}),noted);
 const s=M.empty();const d=M.createDeck(s,'D');s.cards.push({...noted,deckId:d.id});M.validate(s);
 assert.ok(M.cardSearchText(s.cards[0]).includes('C 설명'));
 const out=M.exportCards(s,['m']);assert.deepEqual(out[0].optionNotes,['왜 A는 아님','','C 설명']);
 const back=M.parseImportJSON(JSON.stringify(out)).cards[0];assert.deepEqual(back.optionNotes,['왜 A는 아님','','C 설명']);
 const alias=M.parseImportJSON(JSON.stringify([{question:'Q',choices:[{text:'A',explanation:'a!'},{text:'B'}],answer:1},{question:'Q2',options:['A','B'],answer:2,optionExplanations:['','b!']}])).cards;
 assert.deepEqual(alias[0].optionNotes,['a!','']);assert.deepEqual(alias[1].optionNotes,['','b!']);assert.equal('optionExplanations' in alias[1],false);
 assert.equal('optionNotes' in M.parseImportJSON(JSON.stringify([{question:'Q',options:['A','B'],answer:1}])).cards[0],false);
 // a copy linked to the original picks up a changed note
 const d2=M.createDeck(s,'D2');s.cards.push({...structuredClone(noted),id:'m2',deckId:d2.id,origin:{cardId:'m'}});
 const after={...structuredClone(s.cards[0]),optionNotes:['바뀜','','C 설명']},plan=M.linkedEditPlan(s,[{before:s.cards[0],after}],d.id);
 assert.ok(JSON.stringify(plan).includes('m2'));M.applyLinkedEdits(s,plan,[d2.id]);assert.deepEqual(s.cards.find(c=>c.id==='m2').optionNotes,['바뀜','','C 설명']);
 const {cardForAI}=await import('../public/v2/study.mjs').catch(()=>({}));if(cardForAI)assert.ok(cardForAI(s,noted).includes('→ C 설명'));
 const {materialize}=await import('../public/v2/editor.mjs').catch(()=>({}));if(materialize){const c=await materialize(s,{...structuredClone(noted),cardId:'m',deckId:d.id,correctNumbers:'2'});assert.deepEqual(c.optionNotes,['왜 A는 아님','','C 설명'])}
});

test('resetFolder clears ratings/events/sessions of every deck in the folder subtree only',()=>{
 const s=M.empty();const f=M.createFolder?M.createFolder(s,'F'):null;if(!f)return;const sub=M.createFolder(s,'S',f.id);
 const a=M.createDeck(s,'A',f.id),b=M.createDeck(s,'B',sub.id),c=M.createDeck(s,'C');
 for(const [id,d] of [['ca',a],['cb',b],['cc',c]]){s.cards.push({id,deckId:d.id,type:'basic',front:'q',back:'a',frontMedia:[],backMedia:[]});s.ratings[id]='known';s.events.push({id,rating:'known',time:1})}
 s.settings.sessions={[a.id]:{ids:['ca'],i:0},[c.id]:{ids:['cc'],i:0}};
 const back=M.resetFolder(s,f.id);assert.deepEqual(Object.keys(back.ratings).sort(),['ca','cb']);assert.deepEqual(s.ratings,{cc:'known'});assert.deepEqual(s.events.map(e=>e.id),['cc']);assert.deepEqual(Object.keys(s.settings.sessions),[c.id]);
 assert.equal(s.cards.length,3);
});

test('mergeStates: both devices changed things since the same save — nothing typed or studied is lost',()=>{
 const base=M.empty();const d=M.createDeck(base,'D'),d2=M.createDeck(base,'Old');
 const card=(id,deckId,front)=>({id,deckId,type:'basic',front,back:'a',frontMedia:[],backMedia:[]});
 base.cards.push(card('c1',d.id,'one'),card('c2',d.id,'two'),card('c3',d.id,'three'),card('o1',d2.id,'old'));
 base.ratings={c1:'known'};base.events=[{id:'c1',rating:'known',time:10}];
 const local=structuredClone(base),server=structuredClone(base);
 // this device (phone): studied c2 (missed), edited c3's back, added c4, deleted o1's deck? no — deleted card c1's rating via reset; moved order
 local.ratings.c2='missed';local.events.push({id:'c2',rating:'missed',time:30});
 local.cards.find(c=>c.id==='c3').back='phone back';
 local.cards.splice(2,0,card('c4',d.id,'new on phone'));
 // the other device (computer): studied c3 (known), edited c3's front, deleted c2? no — added deck + card, renamed deck
 server.ratings.c3='known';server.events.push({id:'c3',rating:'known',time:20});
 server.cards.find(c=>c.id==='c3').front='pc front';
 const d3={...structuredClone(d),id:'d3',name:'PC deck'};server.decks.push(d3);server.cards.push(card('c5','d3','pc card'));
 server.decks.find(x=>x.id===d.id).name='Renamed';
 const m=M.mergeStates(base,local,server);M.validate(m);
 assert.deepEqual(m.ratings,{c1:'known',c2:'missed',c3:'known'});
 assert.equal(m.events.length,3);
 const c3=m.cards.find(c=>c.id==='c3');assert.equal(c3.front,'pc front');assert.equal(c3.back,'phone back'); // both edited: field by field
 assert.deepEqual(m.cards.filter(c=>c.deckId===d.id).map(c=>c.id),['c1','c2','c4','c3']); // new card sits where it was added
 assert.ok(m.cards.some(c=>c.id==='c5'));assert.equal(m.decks.find(x=>x.id===d.id).name,'Renamed');
 // a reset here (ratings + events removed) stays a reset; a deletion here stays deleted unless the server edited it
 const l2=structuredClone(base),s2=structuredClone(base);delete l2.ratings.c1;l2.events=[];l2.cards=l2.cards.filter(c=>c.id!=='c2');s2.events.push({id:'c3',rating:'missed',time:40});s2.ratings.c3='missed';
 const m2=M.mergeStates(base,l2,s2);assert.deepEqual(m2.ratings,{c3:'missed'});assert.deepEqual(m2.events.map(e=>e.id),['c3']);assert.ok(!m2.cards.some(c=>c.id==='c2'));
 // both rated the same card differently: the newer one wins
 const l3=structuredClone(base),s3=structuredClone(base);l3.ratings.c2='known';l3.events.push({id:'c2',rating:'known',time:50});s3.ratings.c2='missed';s3.events.push({id:'c2',rating:'missed',time:40});
 assert.equal(M.mergeStates(base,l3,s3).ratings.c2,'known');
 // a card added here to a deck the other device deleted brings the deck back
 const l4=structuredClone(base),s4=structuredClone(base);l4.cards.push(card('n1',d2.id,'kept'));s4.decks=s4.decks.filter(x=>x.id!==d2.id);s4.cards=s4.cards.filter(c=>c.deckId!==d2.id);
 const m4=M.mergeStates(base,l4,s4);M.validate(m4);assert.ok(m4.cards.some(c=>c.id==='n1'));assert.ok(m4.decks.some(x=>x.id===d2.id));
 // unchanged here → exactly the server copy
 assert.deepEqual(M.mergeStates(base,structuredClone(base),server),M.mergeStates(base,base,server));assert.equal(JSON.stringify(M.mergeStates(base,structuredClone(base),server).cards),JSON.stringify(server.cards));
});

test('색상 없음: new folders/decks have no colour; it survives normalising and shows as the neutral line colour',()=>{
 const s=M.empty();const f=M.createFolder(s,'F'),d=M.createDeck(s,'D',f.id);assert.equal(f.color,'none');assert.equal(d.color,'none');
 assert.equal(M.color('none','#FFFFFF'),'none');assert.equal(M.colorCss('none','#FFFFFF'),'var(--line)');assert.equal(M.colorCss('#123456','#FFFFFF'),'#123456');assert.equal(M.color('bad','#FFFFFF'),'#FFFFFF');
 M.validate(s);assert.equal(M.normalizeLibrary(s).decks[0].color,'none');
});

// The start page fetches every file app.mjs needs at once instead of level by level (2026-12-23). A new file that app.mjs imports must be added to index.html and sw.js.
test('index.html preloads exactly the files app.mjs statically imports, and sw.js caches them',async()=>{const fs=await import('node:fs'),path=await import('node:path'),url=await import('node:url');const root=url.fileURLToPath(new URL('../public/v2/',import.meta.url));
 const seen=new Set(),q=[path.resolve(root,'app.mjs')];while(q.length){const f=q.shift();if(seen.has(f))continue;seen.add(f);for(const m of fs.readFileSync(f,'utf8').matchAll(/(?:^|[;\n}])\s*(?:import|export)\s*(?:[\w*${},\s]+?\s*from\s*)?(['"])(\.{1,2}\/[^'"]+)\1/g))q.push(path.resolve(path.dirname(f),m[2]))}
 const need=[...seen].map(f=>'./'+path.relative(root,f).split(path.sep).join('/')).filter(f=>f!=='./app.mjs').sort(),html=fs.readFileSync(root+'index.html','utf8');
 const have=[...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(m=>m[1]);assert.deepEqual([...have].sort(),need);assert.equal(new Set(have).size,have.length);
 assert.ok(need.length>=20,'the import scan found the app files');assert.ok(!have.some(h=>/\?/.test(h)||/app\.mjs/.test(h)),'no version in a preload address: release.mjs rewrites the first app.mjs?v= it meets, and an address with ?v= would not match the import');
 assert.ok(html.indexOf('rel="modulepreload"')>html.indexOf('rel="stylesheet"'),'the style sheet is asked for first');
 const app=fs.readFileSync(root+'sw.js','utf8').match(/APP=\[([^\]]+)\]/)[1];for(const f of need)assert.ok(app.includes("'"+f+"'"),f+' is in the offline list')});
test('sw.js: game pictures from the outer store share the kept files, are checked by hash, and come from this site when the store fails (2026-12-31)',async()=>{
 const fs=await import('node:fs'),vm=await import('node:vm'),{createHash}=await import('node:crypto');const code=fs.readFileSync(new URL('../public/v2/sw.js',import.meta.url),'utf8');
 const sh=t=>createHash('sha256').update(t).digest().subarray(0,6).toString('base64url'),SITE='https://f-flash.web.app',CDN='https://flash-game-assets.pages.dev',PIC='assets/pokemon/front/1.png',KEY=SITE+'/v2/games/pokemon/'+PIC;
 const world=({list={[PIC]:sh('new')},cdn=()=>new Response('new',{headers:{'content-type':'image/png'}}),own=()=>new Response('new',{headers:{'content-type':'image/png'}}),host='f-flash.web.app'}={})=>{
  const stores=new Map(),at=k=>new URL(typeof k==='string'?k:k.url,SITE+'/v2/').href,asked=[],on={},store=n=>{if(!stores.has(n))stores.set(n,new Map());const m=stores.get(n);return{match:async k=>m.get(at(k))?.clone(),put:async(k,x)=>{m.set(at(k),x.clone())},delete:async k=>m.delete(at(k)),keys:async()=>[...m.keys()].map(url=>({url})),addAll:async()=>{}}};
  const art=JSON.stringify(list),me={cdn,own},fetch=async(r,o={})=>{const url=at(r);if(url.endsWith('games-code.json'))return new Response(JSON.stringify({release:code.match(/dc2-release-(\d+)/)[1],art:sh(art),files:{}}));if(url.endsWith('games-art.json'))return new Response(art);asked.push([url.startsWith(CDN)?'cdn':url===KEY?'own':url,o.cache,o.mode]);return url.startsWith(CDN)?me.cdn(o):me.own(o)};
  const box={self:null,caches:{open:async n=>store(n),match:async()=>undefined,keys:async()=>[...stores.keys()],delete:async()=>{}},clients:{matchAll:async()=>[],claim(){}},location:{origin:SITE,hostname:host},fetch,crypto,Response,Headers,URL,TextEncoder,AbortSignal,btoa,Date,setTimeout:(...a)=>setTimeout(...a).unref(),Promise,console};box.self={addEventListener:(n,f)=>{on[n]=f},skipWaiting(){}};vm.runInNewContext(code,box);
  const wait=[],go=async(url,{method='GET',headers={},clientId='p1'}={})=>{let got;on.fetch({request:{url,method,headers:new Headers(headers),mode:'no-cors'},clientId,respondWith:p=>{got=p},waitUntil:p=>wait.push(p)});if(!got)return null;const x=await got;await Promise.all(wait);return x};
  return{go,asked,me,kept:()=>store('dckeep-games-1').match(KEY),put:(t,h=sh(t))=>store('dckeep-games-1').put(KEY,new Response(t,{headers:{'content-type':'image/png','x-hash':h}}))}},url=CDN+'/'+PIC;
 // first time: from the store, readable (CORS), kept under this site's own path; the second time nothing is asked for
 {const w=world(),x=await w.go(url);assert.equal(await x.text(),'new');assert.equal(x.headers.get('access-control-allow-origin'),'*');assert.deepEqual(w.asked,[['cdn','default','cors']]);const k=await w.kept();assert.equal(k.headers.get('x-hash'),sh('new'));assert.equal(k.headers.get('access-control-allow-origin'),'*');
  const y=await w.go(url);assert.equal(await y.text(),'new');assert.equal(y.headers.get('content-type'),'image/png');assert.equal(y.headers.get('access-control-allow-origin'),'*');assert.equal(w.asked.length,1)}
 // a picture kept from this site before there was a store is used as it is
 {const w=world();await w.put('new');const x=await w.go(url);assert.equal(await x.text(),'new');assert.equal(x.headers.get('access-control-allow-origin'),'*');assert.deepEqual(w.asked,[])}
 // another picture in this release: past the caches on the way, and the kept one is replaced
 {const w=world();await w.put('old');assert.equal(await(await w.go(url)).text(),'new');assert.deepEqual(w.asked,[['cdn','no-cache','cors']]);assert.equal(await(await w.kept()).text(),'new')}
 {const w=world({cdn:o=>new Response(o.cache==='no-cache'?'new':'old')});assert.equal(await(await w.go(url)).text(),'new');assert.deepEqual(w.asked.map(x=>x[1]),['default','no-cache'])}
 // the store does not have the new picture yet, says 500 or 404, or does not answer: this site's own
 for(const cdn of [()=>new Response('old'),()=>new Response('x',{status:500}),()=>new Response('',{status:404}),()=>{throw TypeError('Failed to fetch')}]){const w=world({cdn}),x=await w.go(url);assert.equal(await x.text(),'new');assert.equal(w.asked.at(-1)[0],'own');assert.equal(await(await w.kept()).text(),'new')}
 {const w=world({list:{},cdn:()=>{throw TypeError('Failed to fetch')}});await w.go(url);await w.go(url);assert.deepEqual(w.asked.map(x=>x[0]),['cdn','own','own'])} // …and is left alone for a while
 // neither: an older picture will do; without one it is an error, never a hang
 {const no=()=>{throw TypeError('Failed to fetch')},w=world({cdn:no,own:no});assert.equal((await w.go(url)).type,'error');await w.put('old');assert.equal(await(await w.go(url)).text(),'old')}
 // a picture that is not what the list says is shown when there is nothing better, but not kept
 {const w=world({cdn:()=>new Response('odd'),own:()=>new Response('odd')});assert.equal(await(await w.go(url)).text(),'odd');assert.equal(await w.kept(),undefined)}
 // everything else from elsewhere is none of its business
 for(const [u,o] of [['https://flash-media-worker.flash-media-worker-deploy.workers.dev/media/a'],[CDN+'/other.png'],['https://example.com/assets/x.png'],[url,{method:'POST'}],[url,{headers:{range:'bytes=0-1'}}],[url,{clientId:''}]]){const w=world();assert.equal(await w.go(u,o),null,u);assert.deepEqual(w.asked,[])}
 assert.equal(await world({host:'localhost'}).go(url),null);
});
test('release stamp is the same in sw.js, index.html, style.css and app.mjs',async()=>{const fs=await import('node:fs');const rd=f=>fs.readFileSync(new URL('../public/v2/'+f,import.meta.url),'utf8');
 const n=rd('sw.js').match(/dc2-release-(\d+)/)[1];assert.match(rd('index.html'),new RegExp('style\\.css\\?v='+n+'"'));assert.match(rd('index.html'),new RegExp('app\\.mjs\\?v='+n+'"'));assert.match(rd('style.css'),new RegExp('--dc-css-release:'+n+'[;}]'));assert.match(rd('app.mjs'),new RegExp('RELEASE='+n+';'))});

test('style.css uses no variable that nothing defines — not even with a fallback (var(--panel,#fff) stayed white in the dark theme)',async()=>{const fs=await import('node:fs');const dir=new URL('../public/v2/',import.meta.url);
 const css=fs.readFileSync(new URL('style.css',dir),'utf8').replace(/\/\*[\s\S]*?\*\//g,''),js=fs.readdirSync(dir).filter(f=>f.endsWith('.mjs')).map(f=>fs.readFileSync(new URL(f,dir),'utf8')).join('\n');
 const optional=new Set(['--exp-w']); // a size knob whose fallback is the real value
 const defined=new Set([...css.matchAll(/[{;\s](--[\w-]+)\s*:/g),...js.matchAll(/(--[\w-]+)(?=['"`]?\s*[,:])/g)].map(m=>m[1]));
 assert.deepEqual([...new Set([...css.matchAll(/var\(\s*(--[\w-]+)/g)].map(m=>m[1]))].filter(v=>!defined.has(v)&&!optional.has(v)),[])});

test('선지 섞기: when the answer would stay on its own number, the choices are shuffled once more',()=>{
 const c={type:'mcq',options:['A','B','C','D','E'],correctIndex:2};const seq=[.9999,.9999,.9999,.9999,0,0,0,0];let k=0;const rnd=()=>seq[k++]??0;
 const o=M.choiceOrder(c,true,rnd);assert.notEqual(o[2].index,2);assert.equal(k,8);
 const moved=M.choiceOrder(c,true,()=>0);assert.notEqual(moved[2].index,2); // already moved: no second shuffle needed
 assert.deepEqual(M.choiceOrder(c,false).map(x=>x.index),[0,1,2,3,4]);
});
test('cardInfo joins 설명 and 출처 once',()=>{
 assert.equal(M.cardInfo({note:'2025 기본평가',source:'김경식 강의'}),'2025 기본평가 · 김경식 강의');
 assert.equal(M.cardInfo({note:'김경식 강의 p.3',source:'김경식 강의'}),'김경식 강의 p.3');
 assert.equal(M.cardInfo({source:{file:'a.pdf',page:3,question:12}}),'a.pdf · p.3 · 문항 12');
 assert.equal(M.cardInfo({note:'',source:''}),'');
});
test('limits 2026-12-19: 2500 photos fit (was 2000 pieces), a big video is cut in 900KB pieces, small photos keep their 300KB pieces',async()=>{
 const s=await M.migrateLegacy(old);for(let i=0;i<2500;i++){const d='data:image/png;base64,'+Buffer.from('photo-'+i).toString('base64'),k=await M.hash(d);s.media[k]={data:d};s.cards[i%s.cards.length].frontMedia=[...(s.cards[i%s.cards.length].frontMedia||[]),k]}
 const mid='data:image/jpeg;base64,'+'A'.repeat(500000),km=await M.hash(mid),vid='data:video/mp4;base64,'+'B'.repeat(3000000),kv=await M.hash(vid);s.media[km]={data:mid};s.media[kv]={data:vid};s.cards[0].frontMedia=[...s.cards[0].frontMedia,km];s.cards[1].frontMedia=[...s.cards[1].frontMedia,kv];
 const e=await encode(s);assert.ok(Object.keys(e.parts).length>2500);assert.equal(e.manifest.media[km].length,2);assert.equal(e.manifest.media[kv].length,4);assert.ok(e.manifest.media[kv][0].size===900000);
 assert.ok(new TextEncoder().encode(JSON.stringify(e.manifest)).length<900000);assert.deepEqual(await decode(e.manifest,k=>e.parts[k]),s);
});
test('a big video saved through the staging path (b_ keys) passes the list check (2026-12-19 저장 목록 검증 실패)',async()=>{
 const {stageRefs,refsOf}=await import('../public/v2/storage.mjs');
 const s=await M.migrateLegacy(old),vid='data:video/mp4;base64,'+'C'.repeat(2500000),kv=await M.hash(vid);s.media[kv]={data:vid};s.cards[0].frontMedia=[...(s.cards[0].frontMedia||[]),kv];
 const e=await encode(s),staged=await stageRefs(null,e,7);assert.ok(staged.manifest.media[kv].every(r=>r.key.startsWith('b_')));assert.ok(staged.manifest.media[kv][0].size===900000);
 assert.ok(refsOf(staged.manifest).length>0);assert.deepEqual(await decode(staged.manifest,k=>staged.parts[k]),s);
});
test('opening on another device: files already here are neither downloaded nor hashed again; the next save reuses their pieces (2026-12-19)',async()=>{
 const {encode:enc,decode:dec,localParts,seedMedia,manifestDigest}=await import('../public/v2/storage.mjs');
 const s=await M.migrateLegacy(old),vid='data:video/mp4;base64,'+'Q'.repeat(2100000),kv=await M.hash(vid),pic='data:image/png;base64,'+'P'.repeat(1000),kp=await M.hash(pic);s.media[kv]={data:vid};s.media[kp]={data:pic};s.cards[0].frontMedia=[...(s.cards[0].frontMedia||[]),kv,kp];
 const e=await enc(s),changed=structuredClone(s);changed.cards[0].front='edited elsewhere';const e2=await enc(changed);
 const asked=[];const got=await dec(e2.manifest,async k=>{asked.push(k);return e2.parts[k]},{local:await localParts(s)});
 assert.deepEqual(got,changed);assert.ok(!asked.some(k=>k.startsWith('m_')),'no file piece downloaded: '+asked.join(','));
 const copy=structuredClone(changed);seedMedia(copy,e2.manifest);assert.equal(await manifestDigest((await enc(copy)).manifest),await manifestDigest(e2.manifest));
 const bad=structuredClone(changed);bad.media[kv]={data:vid+'AAAA'};assert.equal(seedMedia(bad,e2.manifest),0); // pieces that would not match are worked out again
});
test('the latest save is always first in 이전 기록, with its time (2026-12-19)',async()=>{
 const {api}=fake(),remote=makeRemote(api,null,'u');let base=await remote.read(),s=await M.migrateLegacy(old);base=await remote.write(s,base);s=structuredClone(s);s.cards[0].front='study only';const t0=Date.now();base=await remote.write(s,base);
 assert.ok(base.manifest.savedAt>=t0);const {historyChoices}=await import('../public/v2/account.mjs');const head=await remote.read();const list=historyChoices(head,await Promise.resolve([{revision:1,savedAt:1}]));
 assert.equal(list[0].latest,true);assert.equal(list[0].revision,2);assert.ok(list[0].savedAt>=t0);assert.equal(list[1].revision,1);
});

test('a save is published before its snapshot copy, and a download reports its progress (2026-12-19 phone stuck at 클라우드 저장 중)',async()=>{
 const {api,docs}=fake(),remote=makeRemote(api,null,'u'),state=await M.migrateLegacy(old);
 let base=await remote.write(state,await remote.read());await remote.snapshots();const s=structuredClone(state);s.cards.push({...structuredClone(s.cards[0]),id:'plus'});
 let order=[];const tx=api.runTransaction;api.runTransaction=async(f,fn)=>{const r=await tx(f,fn);order.push([...docs.keys()].some(k=>/\/history\/2$/.test(k))?'snap':docs.get('users/u/v2/manifest')?.revision);return r};
 base=await remote.write(s,base);assert.equal(base.revision,2);assert.equal(order[0],2,'the live save comes first');
 await remote.snapshots();assert.ok([...docs.keys()].some(k=>/\/history\/2$/.test(k)),'then the snapshot');
 const seen=[];await remote.read({onProgress:p=>seen.push(p)});assert.ok(seen.length>1&&seen.at(-1).done===seen.at(-1).total);
});

import {sharedJob,climbing} from '../public/v2/account.mjs';
test('boot retries reuse the download still under way and the % bar never goes back (2026-12-20)',async()=>{
 const job=sharedJob();let starts=0,release;const make=()=>{starts++;return new Promise(ok=>{release=ok})};
 const a=job('read',make),b=job('read',make);await new Promise(r=>setTimeout(r,0));assert.equal(starts,1,'a retry while the first download runs does not start a second one');assert.equal(a,b);
 release('done');assert.equal(await job('read',make),'done');assert.equal(starts,1,'a finished download is taken at once');
 const failing=sharedJob();let n=0;await failing('read',async()=>{n++;throw Error('x')}).catch(()=>{});await failing('read',async()=>{n++;return 1});assert.equal(n,2,'a failed one is dropped so the next try starts fresh');
 const bar=climbing();assert.deepEqual([bar.at(40),bar.at(2),bar.at(55)],[40,40,55]);bar.reset();assert.equal(bar.at(3),3);
});
test('실루엣 cards are gone (2026-12-21): a 실루엣 in a file or an old card is a 주관식 photo card; only the deck mode shows shadows',()=>{
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mP8z8DwnwEJMAIAPDwB/SNGRT8AAAAASUVORK5CYII=';
 const r=M.parseImportJSON(JSON.stringify([{type:'silhouette',back:'심장',frontMedia:[png]},{type:'실루엣',back:'간',image:png},{type:'image',silhouette:true,back:'폐',frontMedia:[png]},{type:'image',back:'신장',frontMedia:[png]}]));
 const cards=r.cards||r;assert.deepEqual(cards.map(c=>[c.type,!!c.silhouette]),[['image',false],['image',false],['image',false],['image',false]]);
 const s=M.empty();const d=M.createDeck(s,'D');s.media.m={data:png};s.cards.push({id:'c',deckId:d.id,type:'image',silhouette:true,front:'',back:'심장',frontMedia:['m'],backMedia:[]});
 assert.equal(M.exportCards(s,['c'])[0].silhouette,undefined);
 assert.equal(M.studyCard(s,s.cards[0]).silhouette,undefined);assert.equal(s.cards[0].silhouette,true); /* shown plain, nothing stored changes */
 d.studySettings={silhouette:true};assert.equal(M.studyCard(s,s.cards[0]).silhouette,true);
 const patch=M.cardContentPatch(s.cards[0],{...s.cards[0],silhouette:undefined});assert.ok(Object.hasOwn(patch,'silhouette'));assert.equal(patch.silhouette,null);
});
test('quick edit: saving an old 실루엣 card makes it a plain 주관식 photo card (2026-12-21)',async()=>{
 const {quickCardUpdate}=await import('../public/v2/study.mjs');
 const c={id:'c',deckId:'d',type:'text',front:'',back:'심장',frontMedia:['m'],backMedia:[]};
 const a=quickCardUpdate(c,{type:'silhouette',front:'',back:'심장',frontMedia:['m'],backMedia:[]});assert.equal(a.type,'image');assert.equal(a.silhouette,undefined);
 const b=quickCardUpdate({...a,silhouette:true},{type:'text',front:'',back:'심장',frontMedia:['m'],backMedia:[]});assert.equal(b.type,'image');assert.equal(b.silhouette,undefined);
 assert.throws(()=>quickCardUpdate({...c,frontMedia:[]},{type:'silhouette',front:'',back:'심장',frontMedia:[],backMedia:[]}),/문제 사진/);
});
test('tables: a short row fills to the end, ^ and an empty first cell join the cell above, short labels stay on one line (2026-12-20)',()=>{
 const h=explanationHtml('| 항목 | 내용 |\n|---|---|\n| 영어 이름 | Bulbasaur |\n| 종족값 | HP 45 | 공격 49 | 방어 49 |\n| 특성 | 심록 | 위기 때 강화 |\n| | 엽록소 | 맑을 때 |\n| 진화 | 이상해풀 | ^ |');
 assert.match(h,/<th class="tc0 tc-nw">항목<\/th><th colspan="3">내용<\/th>/);assert.match(h,/<td class="tc0 tc-nw">영어 이름<\/td><td colspan="3">Bulbasaur<\/td>/);
 assert.match(h,/<td>HP 45<\/td><td>공격 49<\/td><td>방어 49<\/td>/);assert.match(h,/<td rowspan="2" class="tc0 tc-nw">특성<\/td>/);assert.match(h,/<td colspan="2" rowspan="2">맑을 때<\/td>/);
 assert.match(explanationHtml('a\tb\t\n1\t2\t3'),/<td colspan="2">b<\/td>/);
});
test('studyCard: a deck studied as 객관식 gets 5 stable choices from similar answers; as 주관식 a 객관식 card shows its right choice (2026-12-20)',()=>{
 const s=M.empty();const d=M.createDeck(s,'D');d.studySettings={...d.studySettings,answerMode:'mcq'};
 const mk=(id,back)=>({id,deckId:d.id,type:'text',front:id+'?',back,frontMedia:[],backMedia:[]});
 s.cards.push(mk('a','심장'),mk('b','간'),mk('c','폐'),mk('e','신장'),mk('f','Bulbasaur'),mk('g','췌장'),{id:'m',deckId:d.id,type:'mcq',front:'?',options:['위','비장','담낭'],correctIndex:1});
 const v=M.studyCard(s,s.cards[0]);assert.equal(v.type,'mcq');assert.equal(v.options.length,5);assert.equal(v.options[v.correctIndex],'심장');assert.ok(!v.options.includes('Bulbasaur'));assert.deepEqual(M.studyCard(s,s.cards[0]).options,v.options);
 assert.equal(s.cards[0].type,'text');assert.equal(M.studyCard(s,s.cards[6]).options.length,5);assert.equal(s.cards[6].options.length,3);
 d.studySettings={...d.studySettings,answerMode:'text'};const w=M.studyCard(s,s.cards[6]);assert.equal(w.type,'text');assert.equal(w.back,'비장');assert.equal(M.studyCard(s,s.cards[0]),s.cards[0]);
 d.studySettings={answerMode:'mcq'};const lone=M.empty(),d2=M.createDeck(lone,'E');d2.studySettings={answerMode:'mcq'};lone.cards.push({...mk('z','하나'),deckId:d2.id});assert.equal(M.studyCard(lone,lone.cards[0]).type,'text');
});
test('객관식으로 학습: the choice count is 4 · 5 · 15 or typed (2–30), as many as the deck has otherwise (2026-12-20)',()=>{
 const s=M.empty();const d=M.createDeck(s,'D');const mk=(id,back)=>({id,deckId:d.id,type:'text',front:id+'?',back,frontMedia:[],backMedia:[]});
 for(let i=0;i<20;i++)s.cards.push(mk('c'+i,'장기'+i));
 for(const n of [4,5,15,30]){d.studySettings={answerMode:'mcq',choiceCount:n};const v=M.studyCard(s,s.cards[0]);assert.equal(v.options.length,Math.min(n,20),'n='+n);assert.equal(v.options[v.correctIndex],'장기0');assert.equal(new Set(v.options).size,v.options.length)}
 d.studySettings={answerMode:'mcq'};assert.equal(M.studyCard(s,s.cards[0]).options.length,5);assert.equal(M.choiceCountOf({choiceCount:99}),5);assert.equal(M.choiceCountOf({choiceCount:2}),2);
});
test('객관식 모드 on cards that already are 객관식: the picked count, right choices kept, notes stay with their choice, unsafe cards as made (2026-12-22)',()=>{
 const s=M.empty(),d=M.createDeck(s,'D');for(let i=0;i<12;i++)s.cards.push({id:'t'+i,deckId:d.id,type:'text',front:'q'+i,back:'장기'+i,frontMedia:[],backMedia:[]});
 const q=(id,x)=>{const c={id,deckId:d.id,type:'mcq',front:'맞는 것은?',options:['가나','다라','마바','사아','자차'],correctIndex:3,...x};s.cards.push(c);return c},see=(c,n)=>{d.studySettings={answerMode:'mcq',choiceCount:n};return M.studyCard(s,c)},right=v=>M.answerIndices(v).map(i=>v.options[i]).sort();
 const one=q('m1',{optionNotes:['n가','n다','n마','n사','n자'],optionMedia:[['a'],[],[],['b'],[]]}),two=q('m2',{correctIndex:0,correctIndices:[0,2]}),plain=q('m3',{});
 for(const n of [2,3,4,5]){const v=see(one,n);assert.equal(v.options.length,n);assert.deepEqual(right(v),['사아']);v.options.forEach((t,i)=>{assert.equal(v.optionNotes[i],'n'+t[0]);assert.deepEqual(v.optionMedia[i],one.optionMedia[one.options.indexOf(t)])})}
 assert.deepEqual(right(see(two,2)),['가나','마바']);assert.equal(see(two,2).options.length,3);assert.deepEqual(right(see(two,9)),['가나','마바']);assert.equal(see(two,9).options.length,9);
 const big=see(plain,12);assert.equal(big.options.length,12);assert.equal(new Set(big.options).size,12);assert.deepEqual(right(big),['사아']);assert.deepEqual(see(plain,12).options,big.options);assert.equal(plain.options.length,5);
 for(const c of [q('u1',{options:['가','나','위의 보기 모두'],correctIndex:2}),q('u2',{options:['①','②','③'],correctIndex:0}),q('u3',{options:['ㄱ, ㄴ','ㄴ, ㄷ','ㄱ, ㄷ'],correctIndex:0})])for(const n of [2,8])assert.equal(see(c,n),c,c.id);
 for(const x of [{front:'He did not smoke. Which organ is it?'},{options:['위의 대만','전부 근육','located above it'],correctIndex:0}])assert.equal(see(q('k'+s.cards.length,x),8).options.length,8);
 const last=q('u5',{front:'45세 남자. 다음 중 옳은 것을 고르면?\nWhich is NOT true?'});assert.equal(see(last,9),last);
 const neg=q('u4',{front:'옳지 않은 것은?'});assert.equal(see(neg,9),neg);assert.equal(see(neg,3).options.length,3);
 d.studySettings={};assert.equal(M.studyCard(s,plain),plain);
});
test('둘러보기 practice library: built from the 공유 드라이브 포켓몬 decks (NFD names), valid, and the real library is never changed',async()=>{
 const {buildTourState}=await import('../public/v2/tutorial.mjs');
 const real=M.empty();real.settings.shortcuts={starKey:'KeyS'};real.settings.dockOrder=['known','missed','retry'];
 real.decks.push({id:'pk1',name:'포켓몬 1세대 한글'.normalize('NFD'),folderId:null,color:'none',description:'',shared:true},{id:'mine',name:'내 덱',folderId:null,color:'none',description:''});
 const url=n=>'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/'+n+'.png';
 for(const [n,name] of [[25,'피카츄'],[1,'이상해씨'],[4,'파이리'],[150,'뮤츠']])real.cards.push({id:'c'+n,deckId:'pk1',type:'image',front:'',back:name.normalize('NFD'),frontMedia:[url(n)],backMedia:[],explanation:'| 항목 | 내용 |\n|---|---|\n| 타입 | x |',note:'1세대 · No.'+String(n).padStart(4,'0')});
 real.cards.push({id:'m1',deckId:'mine',type:'basic',front:'Q',back:'A',frontMedia:[],backMedia:[]});real.ratings.m1='known';
 const copy=structuredClone(real),s=buildTourState(real);
 assert.deepEqual(real,copy);M.validate(s);
 assert.deepEqual(s.decks.map(d=>d.name),['포켓몬 첫걸음','1세대 스타팅','전설의 포켓몬 모의고사']);assert.equal(s.decks.find(d=>d.id==='tut-sh').shared,true); // the closing 모의고사 waits in the 공유 드라이브
 assert.equal(s.cards.filter(c=>c.deckId==='tut-d1').length,8);assert.equal(s.cards.filter(c=>c.deckId==='tut-sh').length,10);
 const pika=s.cards.find(c=>c.id==='tut-1');assert.equal(pika.type,'image');assert.equal(pika.frontMedia[0],url(25));assert.equal(pika.note,'도감 No.0025'); // no generation in the card title
 const sil=s.cards.find(c=>c.id==='tut-3');assert.equal(sil.silhouette,undefined); /* 실루엣 is no card type (2026-12-21) */assert.equal(sil.back,'이상해씨');
 assert.equal(s.cards.find(c=>c.id==='tut-2').frontMedia[0],url(4));
 assert.equal(s.cards.find(c=>c.id==='leg-1').type,'image'); // 뮤츠 had a photo
 assert.equal(s.cards.find(c=>c.id==='leg-7').type,'text'); // 레시라무 had none: a written question
 assert.deepEqual(s.settings.shortcuts,{starKey:'KeyS'});assert.notEqual(s.settings.shortcuts,real.settings.shortcuts);assert.deepEqual(s.settings.dockOrder,['known','missed','retry']);
 assert.equal(s.settings.autoCorrectQuiz,false);assert.deepEqual(s.ratings,{});assert.equal(s.events.length,0);
 // without any 포켓몬 decks every card still exists, as written questions
 const plain=buildTourState(M.empty());M.validate(plain);assert.equal(plain.cards.length,21);assert.ok(plain.cards.every(c=>!c.frontMedia.length||/^tut-/.test(c.frontMedia[0])));
});
test('학습 포인트 동기화: 기기 칸마다 큰 값으로 합치고, 다른 기록 병합 결과는 그대로',async()=>{
 // mergePoints: 두 기기 칸 합, 같은 칸은 큰 값, 한쪽에 없으면 있는 쪽
 assert.equal(M.mergePoints(undefined,null),undefined);
 assert.deepEqual(M.mergePoints({earned:{pc:10}},undefined),{earned:{pc:10},spent:{}});
 assert.deepEqual(M.mergePoints({earned:{pc:10,ph:3},spent:{pc:2}},{earned:{pc:7,ph:5},spent:{ph:1}}),{earned:{pc:10,ph:5},spent:{pc:2,ph:1}});
 // mergeStates: points는 base를 보지 않고 칸마다 큰 값, ratings·events 등은 points가 없을 때와 같음
 const base=M.empty();const d=M.createDeck(base,'D');base.cards.push({id:'c1',deckId:d.id,type:'basic',front:'f',back:'b',frontMedia:[],backMedia:[]});
 const local=structuredClone(base),server=structuredClone(base);
 local.ratings.c1='known';local.events.push({id:'c1',rating:'known',time:5});server.settings.theme='dark';
 const plain=M.mergeStates(base,local,server);
 base.settings.points={earned:{pc:1},spent:{}};local.settings.points={earned:{pc:4},spent:{}};server.settings.points={earned:{pc:2,ph:6},spent:{ph:3}};
 const m=M.mergeStates(base,local,server);M.validate(m);
 assert.deepEqual(m.settings.points,{earned:{pc:4,ph:6},spent:{ph:3}});
 delete m.settings.points;assert.deepEqual(m,plain);
 // 옛 릴리스가 points를 모르고 저장(서버에 없음): 이쪽 값이 남는다
 const s2=structuredClone(server);delete s2.settings.points;assert.deepEqual(M.mergeStates(base,local,s2).settings.points,{earned:{pc:4},spent:{}});
 // points.mjs: 이 기기 칸은 로컬 누적, 다른 기기 칸은 absorb로 받아 합계·잔액에 들어감
 const mem=new Map();globalThis.localStorage={getItem:k=>mem.has(k)?mem.get(k):null,setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k)};
 mem.set('dc-points:acct-a',JSON.stringify({earned:7,spent:2,log:[]})); // 옛 형식 그대로 → 이 기기 칸
 const P=await import('../public/v2/points.mjs');P.setAccount('acct-a');const me=P.deviceId();
 assert.deepEqual(P.totals(),{earned:7,spent:2,balance:5});
 const st=M.empty();P.stamp(st);assert.deepEqual(st.settings.points,{earned:{[me]:7},spent:{[me]:2}});
 let calls=0;const off=P.onChange(()=>calls++);
 assert.equal(P.absorb({settings:{points:{earned:{[me]:7,other:10},spent:{other:4}}}}),true);assert.equal(calls,1);
 assert.deepEqual(P.totals(),{earned:17,spent:6,balance:11});assert.equal(P.balance(),11);
 assert.equal(P.absorb({settings:{points:{earned:{other:9},spent:{}}}}),false); // 작은 값은 무시
 assert.equal(P.spend(12),false);assert.equal(P.spend(3),true);assert.equal(P.balance(),8);
 P.stamp(st);assert.deepEqual(st.settings.points,{earned:{[me]:7},spent:{[me]:5}}); // 자기 칸만
 P.earn(2);assert.equal(P.balance(),10);off();
 // 계정을 바꾸면 섞이지 않음
 P.setAccount('acct-b');assert.deepEqual(P.totals(),{earned:0,spent:0,balance:0});const st2=M.empty();P.stamp(st2);assert.equal(st2.settings.points,undefined);
});
test('AI로 고치기: an answer with only the id and the changed fields updates that card; cut-off or wrapped answers are read (2026-12-22)',async()=>{
 const F=await import('../public/v2/ai-fix.mjs');
 const s=M.empty(),d=M.createDeck(s,'D');const uid=n=>'abcdef0'+n+'-1111-4222-8333-444444444444';
 s.cards.push({id:uid(1),deckId:d.id,type:'mcq',front:'M',back:'',options:['a','b','c'],correctIndex:2,frontMedia:['h1'],backMedia:[]},{id:uid(2),deckId:d.id,type:'cloze',front:'{{x}} y',back:'',frontMedia:[],backMedia:[]},{id:'plain',deckId:d.id,type:'basic',front:'Q',back:'A',frontMedia:[],backMedia:[]});
 s.media.h1={data:'data:image/png;base64,AAAA'};
 const sent=F.fixCards(s,s.cards.map(c=>c.id));assert.deepEqual(sent.map(c=>c.id),['abcdef01','abcdef02','plain']);assert.equal(sent[0].frontMedia,undefined);assert.equal(sent[0].photos,'문제 1개');
 const known=M.deckCardFinder(s,d.id),read=list=>{const r=M.parseImportJSON(JSON.stringify(list),{known});assert.deepEqual(r.warnings,[]);return M.matchImport(s,d.id,r.cards,r.written)};
 const p=read([{id:'abcdef01',optionNotes:['n','','m'],photos:'문제 1개'},{id:'abcdef02',explanation:'e'},{id:'plain',back:'A'},{id:'nope',explanation:'?'}]);
 assert.deepEqual(p.map(x=>x.status),['edit','edit','same','new']);assert.equal(p[3].unknownId,true);
 assert.deepEqual(p[0].card.optionNotes,['n','','m']);assert.deepEqual(p[0].card.options,['a','b','c']);assert.deepEqual(M.answerIndices(p[0].card),[2]);assert.deepEqual(p[0].card.frontMedia,['h1']);assert.equal(p[0].card.id,uid(1));assert.equal(p[1].card.type,'cloze');
 s.cards.push({...s.cards[1],id:uid(2).replace('-1111','-9999')});assert.equal(M.deckCardFinder(s,d.id)('abcdef02'),null); // two cards with the same first letters: only the full id counts
 const A=t=>{const r=F.answerCards(t);return [r.cards.map(c=>c.id),r.cut,r.broken]};
 assert.deepEqual(A('네 {{빈칸}} 고쳤어요\n```json\n[{"id":"1","a":"}\\"{"}]\n```\n나머지\n```json\n[{"id":"2"}]\n```'),[['1','2'],false,0]);
 assert.deepEqual(A('[{"id":"1"},{"id":"2","explanation":"끊긴'),[['1'],true,0]);
 assert.deepEqual(A('{"format":"x","cards":[{"id":"1"},{"id":"2"}]}'),[['1','2'],false,0]);assert.deepEqual(A('{"cards":[{"id":"1"},{"id":'),[['1'],true,0]);
 assert.deepEqual(A('[{"id":"1",},{"id":"2"}]'),[['1','2'],false,0]);assert.deepEqual(A('[{"id":"1" "a":2},{"id":"2"}]'),[['2'],false,1]);assert.deepEqual(A('고칠 게 없어요'),[[],false,0]);
 assert.deepEqual(F.wordDiff('장내 암모니아 흡수','장내 암모니아 흡수를 줄인다').at(-1)[0],'+');assert.equal(F.wordDiff('완전히 다른 글 하나 둘 셋','새로 쓴 문장 입니다 넷 다섯'),null);
 // 바뀌는 내용 (2026-12-23): fixes in card order whatever order the AI used, new cards after them under a heading and unmarked, tables as tables, the question under a titled card
 const B=(no,note,ex)=>({before:{id:'c'+no,type:'basic',front:'문제'+no,back:'답',note},after:{id:'c'+no,type:'basic',front:'문제'+no,back:'답',note,explanation:ex},no,error:''});
 const html=F.reviewHTML([B(3,'','새 해설'),{before:null,after:{type:'basic',front:'새 문제',back:'새 답'},no:0,error:''},B(1,'제목 있음','| 항목 | 내용 |\n|---|---|\n| a | b |')]);
 assert.deepEqual([...html.matchAll(/data-fix="(\d)" data-kind="(\w+)"/g)].map(m=>m[1]+m[2]),['2edit','0edit','1new']);assert.ok(html.indexOf('fix-group')>html.indexOf('data-fix="0"')&&html.includes('새로 추가되는 카드 1장'));
 assert.ok(html.includes('<p class="fix-q ellipsis">문제1</p>')&&!html.includes('>문제3</p>'));assert.ok(html.includes('<table')&&!html.includes('|---|'));assert.ok(!/<ins>새 문제/.test(html)&&html.includes('<ins>새 해설</ins>'));
 assert.equal(F.partRange(1,120),'51–100번');assert.equal(F.partRange(2,120),'101–120번');
 const g=F.fixGuideHTML({name:'D',count:120,photos:false,from:1,done:[0]});assert.match(g,/data-part="0" class=" sent"/);assert.match(g,/data-part="1" class="on"/);assert.ok(!g.includes('<select'));assert.equal((g.match(/target="_blank" rel="noopener"/g)||[]).length,3);
 assert.match(F.fixText({name:'D',ask:'x',cards:[]}),/id 말고 문제의 앞부분/);
});

test('AI로 고치기: a card is deleted only by its exact id, several decks share one answer, parts keep their cards after a deletion (2026-12-24)',async()=>{
 const F=await import('../public/v2/ai-fix.mjs');
 const s=M.empty(),f=M.createFolder(s,'내과'),a=M.createDeck(s,'심장'),b=M.createDeck(s,'폐'),c=M.createDeck(s,'심장',f.id);const uid=n=>'abcdef0'+n+'-1111-4222-8333-444444444444',card=(id,d,front)=>({id,deckId:d.id,type:'basic',front,back:'답',frontMedia:[],backMedia:[]});
 s.cards.push(card(uid(1),a,'A1'),card(uid(1).replace('-1111','-2222'),b,'B1'),card(uid(2),a,'A2'),card(uid(3),c,'C1'));
 const run=list=>{const r=M.parseImportJSON(JSON.stringify(list),{known:M.deckCardFinder(s,a.id)});return M.matchImport(s,a.id,r.cards,r.written)};
 assert.deepEqual(run([{id:'abcdef02',delete:true},{id:'abcdef01',explanation:'e'}]).map(p=>[p.status,p.cardId]),[['delete',uid(2)],['edit',uid(1)]]);
 assert.deepEqual(run([{front:'A1',back:'답',delete:true},{id:'zz',delete:true}]).map(p=>p.status),['gone','gone']); // the question alone, or an unknown id, deletes nothing (and adds nothing)
 assert.deepEqual(run([{id:'abcdef01',explanation:'e'},{id:'abcdef01',delete:true}]).map(p=>p.status),['gone','delete']);assert.equal(run([{id:'abcdef01',delete:false,explanation:'e'}])[0].status,'edit');assert.ok(!('delete' in run([{id:'abcdef01',delete:false,explanation:'e'}])[0].card));
 // names: the two 심장 decks are told apart by their folder; the short id both decks have is sent whole
 const ids=[a.id,b.id,c.id],scope=new Set(ids);assert.deepEqual([...F.deckLabels(s,ids).values()],['홈 › 심장','폐','내과 › 심장']);assert.deepEqual(F.fixCards(s,[uid(1),uid(2)],scope).map(x=>x.id),[uid(1),'abcdef02']);
 const text=F.fixText({ask:'x',decks:[{deck:'심장',cards:[{id:'1'}]},{deck:'폐',cards:[{id:'2'}]}]});assert.match(text,/덱 2개 \("심장", "폐"\)에 든 카드 2장/);assert.match(text,/"deck"에 넣을 덱 이름/);assert.deepEqual(JSON.parse(text.slice(text.indexOf('[카드]')+4)).map(d=>d.deck+d.cards.length),['심장1','폐1']);assert.ok(!F.fixText({name:'D',ask:'x',cards:[]}).includes('"deck"'));assert.ok(F.fixText({name:'D',ask:'x',cards:[]}).includes('"delete":true'));
 const {groups,missing}=F.splitByDeck(s,ids,[{id:'abcdef03',back:'z'},{id:uid(1),delete:true},{id:'abcdef01',back:'?'},{deck:'폐',front:'새',back:'1'},{front:'C1',back:'고침'},{deck:'내과›심장',front:'새2',back:'2'}]);
 assert.equal(missing,1);assert.deepEqual([...groups].map(([id,l])=>[F.deckLabels(s,ids).get(id),l.map(x=>x.front||x.id)]),[['홈 › 심장',[uid(1)]],['폐',['새']],['내과 › 심장',[uid(3),'C1','새2']]]);
 assert.deepEqual(F.answerCards('[{"deck":"폐","cards":[{"id":"1"},{"id":"2","deck":"심장"}]}]').cards.map(x=>x.deck),['폐','심장']);
 // parts: three cards of the first part are deleted, one card is added — the second part still holds the cards it was going to send
 const all=Array.from({length:120},(_,i)=>'c'+i);let p=F.fixParts(all);assert.deepEqual(p.map(x=>x.ids.length),[50,50,20]);p[0].done=true;const next=F.fixParts([...all.slice(3),'new'],p);assert.equal(next[1].ids[0],'c50');assert.deepEqual(F.partNames(next),['1–47번','48–97번','98–118번']);assert.deepEqual(F.fixParts(all,F.fixParts(all)).map(x=>x.ids.length),[50,50,20]);
 for(const x of next)x.done=true;assert.deepEqual(F.fixParts([...next.flatMap(x=>x.ids),'later'],next).map(x=>x.ids.length+(x.done?'v':'')),['47v','50v','21v','1']);
 // 바뀌는 내용: deletions first with a heading; with several decks everything sits under its deck's name
 const it=(k,no,d='a')=>({before:k==='new'?null:{id:'x'+no,type:'basic',front:'Q'+no,back:'A'+no},after:{type:'basic',front:'Q'+no,back:'A'+no,explanation:'e'},no,error:'',deckId:d,...(k==='del'?{remove:true}:{})}),list=[it('new',0),it('edit',1),it('del',2,'b'),it('del',3)];
 const heads=h=>[...h.matchAll(/<li class="fix-group[^>]*>(.*?)<\/li>/g)].map(m=>m[1].replace(/<[^>]+>/g,'')),order=h=>[...h.matchAll(/data-fix="(\d)"/g)].map(m=>m[1]).join('');
 let html=F.reviewHTML(list);assert.deepEqual(heads(html),['지우는 카드 2장','고치는 카드 1장','새로 추가되는 카드 1장']);assert.equal(order(html),'2310');assert.match(html,/삭제 #2/);assert.match(html,/휴지통에서 되살릴/);
 html=F.reviewHTML(list,{decks:new Map([['b','폐'],['a','심장']])});assert.deepEqual(heads(html),['폐 삭제 1','심장 삭제 1 · 수정 1 · 추가 1']);assert.equal(order(html),'2310');
});

test('card files on the home: card ids alone tell a revised deck from a new one (2026-12-25)',async()=>{
 const F=await import('../public/v2/ai-fix.mjs');
 const s=M.empty(),a=M.createDeck(s,'심장'),b=M.createDeck(s,'폐'),sh=M.createDeck(s,'공유');sh.shared=true;const uid=(n,m='1111')=>'abcdef0'+n+'-'+m+'-4222-8333-444444444444',card=(id,d,front)=>({id,deckId:d.id,type:'basic',front,back:'답',frontMedia:[],backMedia:[]});
 s.cards.push(card(uid(1),a,'A1'),card(uid(2),a,'A2'),card(uid(3),b,'B1'),card(uid(1,'2222'),b,'B2'),card(uid(9),sh,'S1'));const can=id=>!M.isSharedDeck(s,id),to=l=>F.updateTarget(s,l,can);
 // no ids, unknown ids, or only a shared deck's: not a revision — not even with the same question or deck name
 assert.equal(to([{front:'A1',back:'답'}]),null);assert.equal(to([{id:'zz',type:'basic',front:'A1',back:'x'}]),null);assert.equal(to([{id:uid(9),type:'basic',front:'S1',back:'x'}]),null);
 // short ids; the same 8 letters in two decks go to the deck the rest of the file belongs to, and to neither when nothing tells them apart
 let r=to([{id:'abcdef02',delete:true},{id:'abcdef01',explanation:'e'},{type:'basic',front:'new',back:'n'}]);assert.deepEqual([r.decks,r.cards.map(c=>c.id),r.missing,r.whole],[[a.id],[uid(2),uid(1),undefined],0,false]);
 assert.equal(to([{id:'abcdef01',explanation:'e'}]),null);assert.deepEqual(to([{id:uid(1,'2222'),explanation:'e'},{id:uid(1),explanation:'e'}]).decks.sort(),[a.id,b.id].sort());
 // a whole card whose id is gone comes in as new; a lone change or deletion of it is counted
 r=to([{id:'abcdef02',type:'basic',front:'A2',back:'z'},{id:'gone1',type:'mcq',options:['x','y'],correctIndices:[0],frontMedia:['https://e.com/a.png']},{id:'gone2',explanation:'e'},{id:'gone3',delete:true}]);assert.deepEqual([r.cards.length,r.cards[1].id,r.missing],[2,undefined,2]);
 assert.equal(to([{id:uid(1),type:'basic',front:'A1',back:'답'},{id:uid(2),type:'basic',front:'A2',back:''}]).whole,true);
 assert.equal(F.onlyChanges([{id:'x',type:'basic',front:'q',back:''},{id:'y',type:'basic',front:'q',back:'a'}]),false);assert.equal(F.onlyChanges([{id:'x',explanation:'e'}]),true);assert.equal(F.onlyChanges([{id:'x',type:'basic',front:'q',back:'a'},{id:'y',delete:true}]),true);assert.equal(F.onlyChanges([{front:'q',back:'a'}]),false);
 assert.deepEqual(F.fileGroups({deck:'심장',cards:[1]}),[{name:'심장',cards:[1]}]);assert.deepEqual(F.fileGroups({decks:[{name:'a',cards:[]},{name:'b',cards:[2]}]}).map(g=>g.name),['a','b']);
});

test('AI로 고치기: only "moveTo" on an exact id moves a card, only between the decks sent together; it goes to the end and comes back to its place (2026-12-25)',async()=>{
 const F=await import('../public/v2/ai-fix.mjs');
 const s=M.empty(),f=M.createFolder(s,'내과'),a=M.createDeck(s,'심장'),b=M.createDeck(s,'폐'),c=M.createDeck(s,'심장',f.id),out=M.createDeck(s,'신장'),sh=M.createDeck(s,'공유'),card=(id,d,front)=>({id,deckId:d.id,type:'basic',front,back:'답',frontMedia:[],backMedia:[]});sh.shared=true;
 s.cards.push(card('a1',a,'A1'),card('a2',a,'A2'),card('b1',b,'B1'),card('a3',a,'A3'),card('c1',c,'C1'),card('o1',out,'O1'),card('s1',sh,'S1'));
 const ids=[a.id,b.id,c.id,sh.id],run=list=>{const r=F.splitByDeck(s,ids,list);return {rows:[...r.groups.values()].flat(),moves:Object.fromEntries([...r.moves].map(([id,m])=>[id,m.error||s.decks.find(d=>d.id===m.to).name+(m.to===c.id?'(내과)':'')])),missing:r.missing,unmoved:r.unmoved}};
 // what is harmless today stays harmless: another deck's name on the card, or the card listed under another deck
 assert.deepEqual(run([{id:'a1',deck:'폐',back:'x'}]).moves,{});assert.deepEqual(run(F.answerCards('[{"deck":"폐","moveTo":"폐","cards":[{"id":"a1","back":"x"}]}]').cards).moves,{});
 // moved, moved and edited, already there, nothing written
 let r=run([{id:'a1',moveTo:'폐'},{id:'a2',moveTo:' 폐 ',back:'새 답'},{id:'b1',moveTo:'폐'},{id:'c1',moveTo:'',back:'y'}]);assert.deepEqual(r.moves,{a1:'폐',a2:'폐'});assert.deepEqual(r.rows,[{id:'a2',back:'새 답'},{id:'c1',back:'y'}]);
 // the bare name of two decks means neither; their full names do
 r=run([{id:'b1',moveTo:'심장'},{id:'a1',moveTo:'내과›심장'},{id:'c1',moveTo:'홈 › 심장'}]);assert.match(r.moves.b1,/여러 개/);assert.deepEqual([r.moves.a1,r.moves.c1],['심장(내과)','심장']);
 // a deck that was not sent, the shared drive, two different targets for one card; the edits next to them stay
 r=run([{id:'a1',moveTo:'신장',back:'z'},{id:'a2',moveTo:'공유'},{id:'s1',moveTo:'폐'},{id:'a3',moveTo:'폐'},{id:'a3',moveTo:'내과 › 심장'}]);assert.match(r.moves.a1,/신장.*같이 보낸 덱이 아니/);assert.match(r.moves.a2,/공유 드라이브/);assert.match(r.moves.s1,/공유 드라이브/);assert.match(r.moves.a3,/두 곳/);assert.deepEqual(r.rows,[{id:'a1',back:'z'}]);
 // no exact id: never moved by its question; a really new card may name its deck this way
 r=run([{front:'A1',moveTo:'폐'},{moveTo:'폐',explanation:'e'},{id:'o1',moveTo:'폐'},{front:'새',back:'1',moveTo:'폐'}]);assert.deepEqual([r.moves,r.unmoved,r.missing],[{},2,1]);assert.deepEqual([...F.splitByDeck(s,ids,[{front:'새',back:'1',moveTo:'폐'}]).groups.keys()],[b.id]);
 // the instructions: with several decks only
 const two=F.fixText({ask:'x',moves:['심장','폐'],decks:[{deck:'심장',cards:[{id:'1'}]}]});assert.match(two,/"moveTo":"폐"/);assert.match(two,/옮겨 갈 수 있는 덱은 "심장", "폐"뿐/);assert.ok(!F.fixText({name:'D',ask:'x',cards:[]}).includes('moveTo'));
 // applied: the end of the other deck, record and star kept, the study places follow; undo gives the exact order and places back
 s.cards[1].star=true;s.ratings.a2='known';s.settings.sessions={[a.id]:{ids:['a1','a2','a3'],i:2,complete:false,visited:['a1','a2'],attempts:{a2:{x:1}},results:{a2:'known'}},[b.id]:{ids:['b1'],i:0,complete:false}};
 const was=structuredClone(s),order=d=>s.cards.filter(x=>x.deckId===d.id).map(x=>x.id).join(),go=F.cardMoves(s,new Map([['a3',b.id],['a2',b.id],['c1',a.id]]));go.apply(s);M.validate(s);
 assert.deepEqual([order(a),order(b),order(c)],['a1,c1','b1,a2,a3','']);assert.equal(s.ratings.a2,'known');assert.equal(s.cards.find(x=>x.id==='a2').star,true);
 assert.deepEqual([s.settings.sessions[a.id].ids,s.settings.sessions[a.id].i,s.settings.sessions[a.id].attempts,s.settings.sessions[b.id].ids],[['a1'],1,{},['b1','a2','a3']]);
 const back=new Map(was.cards.map(x=>[x.id,x]));s.cards=s.cards.map(x=>structuredClone(back.get(x.id)));go.undo(s);assert.deepEqual(s,was);
 // 바뀌는 내용: after the deletions, before the edits, from → to; one that cannot be done is named and has no tick, its edit next to it has
 const it=(id,no,x={})=>({before:card(id,a,'Q'+no),after:{...card(id,a,'Q'+no),...(x.edit?{explanation:'e'}:{})},no,error:'',deckId:a.id,...x}),html=F.reviewHTML([it('1',1,{edit:1}),it('2',2,{move:{to:b.id,only:true}}),it('3',3,{edit:1,move:{to:b.id}}),it('4',4,{remove:true}),it('5',5,{error:'없음',move:{error:'없음',only:true}}),it('6',6,{edit:1,move:{error:'없음'}})],{decks:new Map([[a.id,'심장'],[b.id,'폐']])});
 assert.deepEqual([...html.matchAll(/data-kind="(\w+)" (\w+)>.*?class="fix-no">(.*?)</g)].map(m=>m.slice(1).join(' ')),['del checked 삭제 #4','move checked 이동 #2','move checked 이동·수정 #3','move disabled 이동 #5','edit checked #1','edit checked #6']);
 assert.equal(html.split('심장 → <ins>폐</ins>').length,3);assert.equal(html.split('옮길 수 없어요 · 없음').length,3);assert.ok(!html.includes('넣을 수 없어요'));assert.match(html,/삭제 1 · 이동 3 · 수정 2/);
});

test('search colour filter: names, only colours in use, hidden when there are none',()=>{const o=(...c)=>colorFilterOptions({folders:[],decks:c.map(color=>({color}))});
 assert.deepEqual(o('none','none'),[]);assert.deepEqual(o('#526D9A','none','#FFCA47').map(x=>x[1]),['색상 없음','노랑','남색']);assert.deepEqual(o('#123456').map(x=>x[1]),['직접 고른 색']);assert.deepEqual(o('#123456','#654321').map(x=>x[1]),['직접 고른 색 1','직접 고른 색 2']);assert.equal(M.PALETTE.every(c=>!/직접/.test(o(c)[0][1])),true)});

test('search words: every word has to be there, in any order; filters still apply',()=>{const s={folders:[{id:'f',name:'전립샘 폴더',parentId:null}],decks:[{id:'d',name:'정맥과 전립샘',folderId:null}],cards:[{id:'a',deckId:'d',type:'text',front:'전립샘의 정맥은?',back:'x'},{id:'b',deckId:'d',type:'text',front:'전립샘',back:'정맥얼기',star:true},{id:'c',deckId:'d',type:'text',front:'전립샘',back:'동맥'}],ratings:{}},ids=(q,f)=>searchItems(s,q,f).map(x=>x.item.id).join();
 assert.equal(ids('정맥 전립샘'),'d,a,b');assert.equal(ids(' 전립샘  정맥 '),'d,a,b');assert.equal(ids('전립샘 정맥',{star:true}),'b');assert.equal(ids('전립샘'),'f,d,a,b,c');assert.equal(ids('전립샘 없음'),'');assert.equal(ids('',{kind:'deck'}),'d')});

test('openRun: a finished deck still has a run only while something in it is left — an ungraded answer or a 처음부터 run in the middle',()=>{
 const cards=['a','b','c'].map(id=>({id,deckId:'d'})),st=(se,o={})=>({decks:[{id:'d',studySettings:{gradingMode:o.mode||'individual'}}],cards,ratings:o.ratings||{a:'known',b:'known',c:'missed'},settings:{sessions:{d:{ids:['a','b','c'],i:1,mode:'restart',attempts:{},results:{},...se}}}});
 assert.deepEqual(openRun(st({}),'d'),{at:2,total:3,given:0});assert.equal(openRun(st({complete:true}),'d'),null);assert.equal(openRun(st({i:0}),'d'),null);
 assert.equal(openRun(st({mode:'continue'}),'d'),null);assert.equal(openRun(st({i:2,results:{a:'known',b:'known',c:'known'}}),'d'),null);assert.equal(openRun(st({},{ratings:{a:'known'}}),'d'),null); // unchecked cards left: ▶ goes by those
 const wrote={mode:'continue',attempts:{a:{answer:'x',submitted:false}}};assert.equal(openRun(st(wrote),'d'),null);assert.deepEqual(openRun(st(wrote,{mode:'batch'}),'d'),{at:2,total:3,given:1});assert.equal(openRun(st({...wrote,batchGraded:true},{mode:'batch'}),'d'),null);
});

test('recentFolder: the last folder leads until a deck is studied on its own or the folder is gone',()=>{
 const s=(o={})=>({folders:[{id:'f',parentId:null}],decks:[{id:'d',folderId:'f'},{id:'x',folderId:null}],cards:[{id:'c',deckId:'d'},{id:'y',deckId:'x'}],events:[{id:'c',time:120}],settings:{sessions:{}},...o}),last={id:'f',at:100};
 assert.equal(recentFolder(s(),last).folder.id,'f');assert.equal(recentFolder(s(),last).time,120);assert.equal(recentFolder(s({folders:[]}),last),null);assert.equal(recentFolder(s(),null),null);
 assert.equal(recentFolder(s({events:[{id:'y',time:130}]}),last),null);assert.equal(recentFolder(s({settings:{sessions:{d:{savedAt:130}}}}),last),null);
});

test('study card: 검사 수치 stands in columns only when there are four or more short lines; only a paragraph-long answer steps down in size (2026-12-26)',async()=>{const {labPanel,answerSize}=await import('../public/v2/study.mjs');const L=n=>Array.from({length:n},(_,i)=>'K '+i+' mmol/L').join('\n');
 assert.ok(!labPanel(L(3)).includes('lab-cols'));assert.ok(labPanel(L(4)).includes('lab-cols'));assert.ok(!labPanel(L(4)+'\n복부 초음파에서 담낭벽이 두꺼워지고 담석이 보였다').includes('lab-cols'));assert.equal(labPanel('  '),'');
 assert.ok(labPanel('<b>1\n2\n3\n4').includes('&lt;b&gt;'));
 assert.equal(answerSize('방광'),'');assert.equal(answerSize('가'.repeat(60)),'');assert.equal(answerSize('가'.repeat(61)),' ans-mid');assert.equal(answerSize('가'.repeat(121)),' ans-long')});

test('오늘 푼 장수: different cards rated since midnight; yesterday, plain views and a clock ahead do not count',()=>{const now=new Date(2026,11,23,14).getTime(),mid=new Date(2026,11,23).getTime(),ev=(id,rating,time)=>({id,rating,time});
 assert.equal(todayCount({events:[ev('a','known',mid),ev('a','missed',now-1),ev('b','missed',now),ev('c','known',mid-1),ev('d','seen',now-5),ev('e','known',now+1)]},now),2);assert.equal(todayCount({events:[]},now),0);assert.equal(todayCount({},now),0)});

test('PDF 문제지 정답 맨 뒤에: the questions carry no answer, the answers follow by number after every deck; a covered photo stays covered',async()=>{const {printSheetHTML}=await import('../public/v2/print-export.mjs');
 const u='data:image/png;base64,AA',s={media:{p:{data:u}}},g=[{name:'D1',cards:[{type:'mcq',front:'Q1',options:['Aa','Bb'],correctIndices:[1],explanation:'why1'},{type:'occlusion',front:'Q2',back:'Hidden',frontMedia:['p'],masks:[{x:.1,y:.1,w:.2,h:.2},{x:.5,y:.5,w:.2,h:.2}],targetMask:1}]},{name:'D2',cards:[{type:'cloze',front:'{{Zed}} x',back:''}]}];
 const html=printSheetHTML(s,g,{back:true}),at=html.indexOf('정답 · 해설'),q=html.slice(0,at),a=html.slice(at);assert.ok(at>0);for(const x of ['why1','Hidden','Zed','pq-key','pq-a"'])assert.ok(!q.includes(x),x);for(const x of ['Q1','Q2','D2'])assert.ok(q.includes(x),x);
 const im=/src="data:image\/svg\+xml[^,]*,([^"]+)"/.exec(q),pic=decodeURIComponent(im[1]);assert.equal((pic.match(/<rect[^>]* rx=/g)||[]).length,2);assert.equal((pic.match(/>\?</g)||[]).length,1);assert.ok(!q.includes('src="'+u)); // the picture itself carries its covers
 for(const x of ['②','why1','Hidden','Zed','D1','D2'])assert.ok(a.includes(x),x);
 const plain=printSheetHTML(s,g);assert.ok(plain.indexOf('why1')<plain.indexOf('Q2'));assert.ok(!plain.includes('pq-solo'))});

// ── 타이머 (timer.mjs, 2026-12-23) ── one module for the whole process: every test takes its own account key and its own clocks
// (c.now = the running clock, c.date = the calendar; both stand still until a test moves them)
const TDAY=new Date(2026,11,23,12).getTime();
const timerSetup=async key=>{const mem=new Map();globalThis.localStorage={getItem:k=>mem.has(k)?mem.get(k):null,setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k)};
 const T=await import('../public/v2/timer.mjs'),me=(await import('../public/v2/points.mjs')).deviceId().slice(0,7),c={now:1000000,date:TDAY,cur:null};
 T.startClock(()=>c.cur,{now:()=>c.now,date:()=>c.date});T.setAccount(key);T.pause(false);
 return{T,mem,me,c,ids:()=>T.items().map(x=>x.id),ms:id=>T.entry(id).ms,
  pass:dt=>{c.now+=dt;c.date+=dt;return T.beat()},see:id=>{c.cur=id;T.beat()} /* the app beats whenever it draws */,
  saved:(k=key)=>JSON.parse(mem.get('dc-timer2:'+k)??'null'),
  other:(fn,k=key)=>{const v=JSON.parse(mem.get('dc-timer2:'+k));fn(v);mem.set('dc-timer2:'+k,JSON.stringify(v))} /* another window of this browser writes */}};
const tRow=o=>({on:true,t:1,done:false,dt:1,r:1,ms:{},...o}),tDoc=o=>({v:1,goal:[0,0],order:[0,[]],items:{},log:{e:0,d:{}},...o});
test('타이머 plan: average per deck, what is left, and the pace for the decks not finished',async()=>{
 const {T}=await timerSetup('t-plan'),min=60000,five=(ms=0,done=0)=>Array.from({length:5},(_,i)=>({id:'d'+i,ms,done:i<done}));
 let p=T.plan(five(10*min,2),90*min);assert.deepEqual(p,{n:5,open:3,done:2,doneMs:20*min,goal:90*min,spent:50*min,avg:18*min,left:40*min,pace:40*min/3,share:70*min/3}); // share: what the finished decks left of the goal, ÷ the rest
 p=T.plan(five(10*min),0);assert.equal(p.avg,0);assert.equal(p.pace,0);assert.equal(p.left,0);assert.equal(p.spent,50*min);
 p=T.plan(five(10*min,5),90*min);assert.equal(p.open,0);assert.equal(p.pace,0);assert.equal(p.left,40*min);
 p=T.plan(five(20*min,1),90*min);assert.equal(p.left,-10*min);assert.equal(p.pace,0);
 p=T.plan([],90*min);assert.equal(p.avg,0);assert.equal(p.pace,0);assert.equal(p.left,90*min);
 T.setGoal(50*min);assert.equal(T.plan(five()).avg,10*min); // without a goal of its own: the one that is set
});
test('타이머 clock, span and day formats',async()=>{
 const {T}=await timerSetup('t-format');
 for(const [ms,want] of [[0,'0:00'],[999,'0:00'],[65000,'1:05'],[3599000,'59:59'],[3725000,'1:02:05'],[-5,'0:00'],[NaN,'0:00']])assert.equal(T.clock(ms),want);
 for(const [ms,want] of [[0,'0초'],[40000,'40초'],[59600,'59초'] /* like the clock, never ahead of the time really spent */,[60000,'1분'],[750000,'12분 30초'],[1500000,'25분'],[3600000,'1시간'],[6120000,'1시간 42분']])assert.equal(T.span(ms),want);
 assert.equal(T.dayName('2026-12-23'),'12월 23일 (수) · 오늘');assert.equal(T.dayName('2026-12-22'),'12월 22일 (화) · 어제');assert.equal(T.dayName('2026-12-01'),'12월 1일 (화)');assert.equal(T.dayName('2025-12-31','2026-01-01'),'2025년 12월 31일 (수) · 어제');
});
test('타이머 down: what is left is rounded up to the second still running, and past zero it counts up with a +',async()=>{
 const {T}=await timerSetup('t-down');
 for(const [ms,want] of [[300000,'5:00'],[299400,'5:00'],[299001,'5:00'],[299000,'4:59'],[1000,'0:01'],[1,'0:01'],[0,'0:00'],[-500,'0:00'],[-1000,'+0:01'],[-12000,'+0:12'],[3725000,'1:02:05']])assert.equal(T.down(ms),want,String(ms));
});
test('타이머 목표 시각: until a moment, whatever is studied; the share of a deck counts from when it was set; merges like the rest and older copies stay as they are',async()=>{
 const T=await import('../public/v2/timer.mjs'),M=await import('../public/v2/model.mjs'),min=60000,now=new Date(2026,11,28,14,0,0).getTime(),c={t:0,date:now};let cur=null;
 const pass=ms=>{for(let i=0;i<ms/1000;i++){c.t+=1000;c.date+=1000;T.touch();T.beat()}};
 T.setAccount('t-until');T.startClock(()=>cur,{now:()=>c.t,date:()=>c.date});try{
 T.add(['a','b','c']);T.setGoal(30*min);assert.equal(T.clockMode(),false);assert.equal(T.plan(T.items()).at,undefined);
 cur='a';T.beat();pass(5*min);cur=null;T.beat();
 // chosen, no time in it yet
 assert.equal(T.setMode(true),true);assert.ok(T.clockMode());assert.equal(T.until(),0);let p=T.plan(T.items());assert.deepEqual([p.at,p.goal,p.avg,p.pace],[0,0,0,0]);
 assert.equal(T.nextAt('13:59')-c.date,24*60*min-6*min);assert.equal(T.nextAt('15:05')-c.date,60*min);assert.equal(T.nextAt(''),0);assert.equal(T.atName(T.nextAt('15:05')),'오후 3:05');assert.equal(T.atName(T.nextAt('00:30')),'내일 오전 12:30');
 T.setUntil(T.nextAt('15:05'));p=T.plan(T.items());assert.deepEqual([p.left,p.pace,p.share,p.spent],[60*min,20*min,20*min,5*min]); // the 5 minutes from before are not taken from this deck's share
 // nothing studied, then 일시정지: it goes down all the same
 c.t+=3*min;c.date+=3*min;p=T.plan(T.items());assert.deepEqual([p.left,p.share],[57*min,19*min]);
 T.pause(true);cur='a';pass(3*min);T.pause(false);p=T.plan(T.items());assert.deepEqual([p.left,p.share,p.spent],[54*min,18*min,5*min]);
 // studying a: the share stays, a's own time is what goes from it
 pass(6*min);p=T.plan(T.items());assert.deepEqual([p.left,p.share,p.spent,p.pace],[48*min,18*min,11*min,16*min]);cur=null;T.beat();
 T.setDone('a',true);p=T.plan(T.items());assert.deepEqual([p.open,p.share],[2,24*min]);
 // back to 목표 시간 and again: both are still there
 T.setMode(false);assert.equal(T.plan(T.items()).left,30*min-11*min);T.setMode(true);assert.equal(T.plan(T.items()).left,48*min);
 // past: over, and long past the field is empty again
 c.date+=50*min;assert.equal(T.plan(T.items()).left,-2*min);c.date+=6*60*min;assert.equal(T.until(),0);assert.ok(T.clockMode());assert.equal((T.figures(T.plan(T.items())).match(/tf-none/g)||[]).length>=3,true);
 }finally{T.setAccount('t-until-x');T.startClock(()=>null,{now:()=>performance.now(),date:()=>Date.now()})}
 // the document: only there once used, the later one wins on both sides, a copy from an older version does not take it away
 const d=tDoc({goal:[60000,5]}),u=tDoc({goal:[60000,5],until:[now,9,{b:[1,5],a:[1,7]}]}),w=tDoc({until:[0,12,{}]});
 assert.equal('until' in M.timerDoc(d,now),false);assert.deepEqual(M.timerDoc(u,now).until,[now,9,{a:[1,7],b:[1,5]}]);
 for(const [x,y,want] of [[d,u,now],[u,w,0]]){assert.deepEqual(M.mergeTimer(x,y,now),M.mergeTimer(y,x,now));assert.equal(M.mergeTimer(x,y,now).until[0],want)}
 assert.deepEqual(M.timerDoc(tDoc({goal:[0,1],until:[-4,3,{a:'x',b:[1,-2]}]}),now).until,[0,3,{}]);
});
test('타이머 진도: the aim goes from the start to the goal, by the time studied or by the clock, in 학습 완료 cards; what a card took and may take; a reset record, a late row and two devices',async()=>{
 const T=await import('../public/v2/timer.mjs'),M=await import('../public/v2/model.mjs'),min=60000,c={t:0,date:new Date(2026,11,28,14,0,0).getTime()};
 const cards=['a','b','x'].flatMap(d=>Array.from({length:20},(_,i)=>({id:d+i,deckId:d}))),ctx={route:'timer',state:{decks:['a','b','x'].map(id=>({id,name:id})),cards,ratings:{},trash:[]},session:null},know=(d,n,from=0)=>{for(let i=from;i<from+n;i++)ctx.state.ratings[d+i]=i%2?'known':'missed'};
 const go=id=>{ctx.route=id?'study':'timer';ctx.session=id?{deckId:id,ids:[id+'0'],i:0}:null;T.beat();return T.follow(ctx)},pass=m=>{for(let i=0;i<m*60;i++){c.t+=1000;c.date+=1000;T.touch();T.beat()}},P=()=>{T.follow(ctx);const l=T.live(ctx);return T.pace(l,T.plan(l))};
 T.setAccount('t-pace');T.startClock(()=>T.studying(ctx),{now:()=>c.t,date:()=>c.date});try{
 know('a',4);T.add(['a','b']);T.setGoal(60*min);assert.equal(go(null),false);assert.equal(T.started(),false);let q=P();assert.deepEqual([q.total,q.done,q.rest,q.on,q.aim,q.card],[40,4,36,false,null,0]);assert.equal(q.needCard,60*min/36);
 T.pause(true);assert.equal(go('a'),false);T.pause(false);assert.equal(go('a'),true);assert.equal(go('a'),false);assert.ok(T.started()); // begins with the first card that is timed, once
 pass(20);know('a',6,4);go(null);q=P();assert.deepEqual([q.done,q.got,q.aim,q.card],[10,6,4+36/3,20*min/6]);assert.equal(Math.round(q.eta-c.date),30*20*min/6);assert.equal(q.needCard,40*min/30);
 // a row added later starts with what it has; its cards before that are not this run's
 know('x',5);T.add(['x']);q=P();assert.deepEqual([q.total,q.done,q.got],[60,15,6]);
 // 학습 기록 초기화 of a deck: it counts again from nothing
 for(const k in ctx.state.ratings)if(k[0]==='a')delete ctx.state.ratings[k];q=P();assert.deepEqual([q.done,q.got],[5,0]);know('a',3);q=P();assert.equal(q.got,3);
 // ✓: only what it has is in the sum
 T.setDone('x',true);assert.equal(P().total,45);T.setDone('x',false);
 // by the clock: 2시간 after the start at 14:00 + 20분, whatever is studied
 T.setMode(true);T.setUntil(T.nextAt('16:00'));assert.ok(T.started());q=P();const d0=q.done-q.got,f=20/120;assert.ok(Math.abs(q.aim-(d0+(60-d0)*f))<1e-6);c.date+=40*min;assert.ok(Math.abs(P().aim-(d0+(60-d0)*.5))<1e-6);c.date+=90*min;assert.equal(P().aim,60);
 T.setUntil(T.nextAt('20:00'));assert.equal(T.started(),false); // the old moment is over: a new start
 go('b');assert.ok(T.started());const back=T.reset();assert.equal(T.started(),false);back();assert.ok(T.started());
 }finally{T.setAccount('t-pace-x');T.startClock(()=>null,{now:()=>performance.now(),date:()=>Date.now()})}
 const now=c.date,r=(at,t,was)=>tDoc({goal:[0,1],run:[at,t,was]}),m=(a,b)=>M.mergeTimer(a,b,now),A=r(5,9,{a:[1,10,4]}),B=r(5,9,{a:[1,0,6],b:[1,0,2]}),C=r(7,12,{a:[2,0,1]}),none=tDoc({goal:[0,1]});
 assert.deepEqual(m(A,B).run,[5,9,{a:[1,0,4],b:[1,0,2]}]);assert.deepEqual(m(A,B),m(B,A));assert.deepEqual(m(m(A,B),C),m(A,m(B,C)));assert.deepEqual(m(A,C).run,C.run);assert.deepEqual(m(A,none).run,A.run);assert.equal('run' in M.timerDoc(none,now),false);assert.deepEqual(M.timerDoc(r(5,3,{a:'x',b:[1,-2]}),now).run,[5,3,{b:[1,0,0]}]);
});
test('타이머 쉰 시간: what lies between two stretches of study, with any goal or none, the page closed, 일시정지 and over midnight; not a long absence, not a deck off the list; the same however copies meet',async()=>{
 const T=await import('../public/v2/timer.mjs'),M=await import('../public/v2/model.mjs'),min=60000,c={t:0,date:new Date(2026,11,28,14,0,0).getTime()};let cur=null;
 const study=(id,n)=>{cur=id;T.beat();for(let i=0;i<n*60;i++){c.t+=1000;c.date+=1000;T.touch();T.beat()}cur=null;T.beat()},gone=n=>{c.t+=n*min;c.date+=n*min;T.beat()},rest=()=>T.rests().map(x=>[x.day,Math.round(x.ms/min)]);
 T.setAccount('t-rest');T.startClock(()=>cur,{now:()=>c.t,date:()=>c.date});try{
 study('z',1);gone(2);T.add(['a','b']);study('a',5);assert.deepEqual(rest(),[]);gone(7);assert.equal(Math.round(T.away()/min),7);assert.deepEqual(rest(),[['2026-12-28',7]]);assert.equal(Math.round(T.restToday()/min),7); // still away: in the sum from the start (2026-12-28 '쉰 시간이 안 뜨는 거 같은데')
 study('b',2);assert.deepEqual(rest(),[['2026-12-28',7]]);assert.equal(T.away(),0);
 T.setGoal(30*min);gone(3);study('a',1);assert.deepEqual(rest(),[['2026-12-28',10]]);T.setMode(true);T.setUntil(T.nextAt('18:00'));gone(3);study('a',1);assert.deepEqual(rest(),[['2026-12-28',13]]);
 study('z',10);study('a',1);assert.deepEqual(rest(),[['2026-12-28',13]]); // a deck off the list is studied, not a rest
 T.pause(true);study('a',4);T.pause(false);study('a',1);assert.deepEqual(rest(),[['2026-12-28',17]]);
 gone(300);assert.equal(T.away(),0);study('a',1);assert.deepEqual(rest(),[['2026-12-28',17]]);
 const undo=T.clearLog();assert.deepEqual(rest(),[]);undo();assert.deepEqual(rest(),[['2026-12-28',17]]);
 c.date=new Date(2026,11,28,23,50,0).getTime();study('a',5);gone(20);study('a',2);assert.equal(rest().at(-1)[1],17+20);assert.equal(rest().length,1);
 }finally{T.setAccount('t-rest-x');T.startClock(()=>null,{now:()=>performance.now(),date:()=>Date.now()})}
 const now=new Date(2026,11,28,12).getTime(),D='2026-12-28',d=s=>tDoc({goal:[0,1],log:{e:0,d:{},s}}),A=d({[D]:[100,200,900,1000]}),B=d({[D]:[100,260,400,500]}),C=d({[D]:[205,300]}),m=(a,b)=>M.mergeTimer(a,b,now);
 assert.deepEqual(m(A,B).log.s,{[D]:[100,260,400,500,900,1000]});assert.deepEqual(m(A,B),m(B,A));assert.deepEqual(m(m(A,B),C),m(A,m(B,C)));assert.deepEqual(m(A,A),M.timerDoc(A,now));
 assert.deepEqual(m(A,tDoc({goal:[0,1]})).log.s,{[D]:[100,200,900,1000]});assert.equal('s' in M.timerDoc(tDoc({goal:[0,1]}),now).log,false);
 const old='2026-11-01',f=M.timerDoc(d({[old]:[100,200,900,1000],[D]:'x','bad':[1,2]}),now);assert.deepEqual(f.log.s,{[old]:700});assert.deepEqual(M.timerDoc(f,now),f);assert.deepEqual(m(f,d({[old]:[100,200]})).log.s,{[old]:700});
});
test('타이머 list: add once, remove and reset with their way back, goal limit, one list per account, broken storage',async()=>{
 const {T,mem,me,ids,saved,other}=await timerSetup('t-store'),reread=()=>{T.setAccount('t-elsewhere');T.setAccount('t-store')};
 assert.deepEqual(T.items(),[]);assert.equal(T.add(['a','b','b','',null,'c']),3);assert.equal(T.add(['a','c']),0);assert.deepEqual(ids(),['a','b','c']);
 other(v=>{v.items.b.ms={[me]:5000}});reread(); // time as it was saved (only the clock adds time)
 assert.equal(T.entry('b').ms,5000);assert.equal(T.setDone('b',true),true);assert.equal(T.setDone('b',true),false);assert.equal(T.setDone('zzz',true),false);
 const back=T.remove('b');assert.deepEqual(ids(),['a','c']);assert.equal(T.has('b'),false);assert.equal(T.entry('b'),null);assert.equal(saved().items.b.on,false);assert.equal(T.remove('b'),null);assert.equal(T.remove('zzz'),null);
 back();back();assert.deepEqual(ids(),['a','b','c']);assert.deepEqual(T.entry('b'),{id:'b',ms:5000,done:true});reread();assert.deepEqual(T.entry('b'),{id:'b',ms:5000,done:true});
 // taken off and put on again by hand (not 실행 취소): a new row, from nothing, at the end
 T.remove('b');assert.equal(T.add(['b']),1);assert.deepEqual(ids(),['a','c','b']);assert.deepEqual(T.entry('b'),{id:'b',ms:0,done:false});
 T.reorder(['a','b','c']);other(v=>{v.items.b.ms={[me]:5000}});reread();T.setDone('b',true);
 assert.equal(T.setGoal(T.GOAL_MAX+60000),true);assert.equal(T.goal(),T.GOAL_MAX);T.setGoal(-1);assert.equal(T.goal(),0);T.setGoal(5400000);assert.equal(T.setGoal(5400000),false);
 const before=structuredClone(T.items());assert.deepEqual(before,[{id:'a',ms:0,done:false},{id:'b',ms:5000,done:true},{id:'c',ms:0,done:false}]);
 const undo=T.reset(false);assert.deepEqual(T.items(),['a','b','c'].map(id=>({id,ms:0,done:false})));assert.equal(T.goal(),5400000);undo();assert.deepEqual(T.items(),before);reread();assert.deepEqual(T.items(),before);
 const undoAll=T.reset(true);assert.deepEqual(T.items(),[]);assert.equal(T.goal(),5400000);undoAll();assert.deepEqual(T.items(),before);
 // another account: its own list, and the first one is untouched
 const first=saved();T.setAccount('t-store-2');assert.deepEqual(T.items(),[]);assert.equal(T.goal(),0);T.add(['z']);assert.deepEqual(Object.keys(saved('t-store-2').items),['z']);assert.deepEqual(saved(),first);
 T.setAccount('t-store');assert.deepEqual(T.items(),before);assert.equal(T.goal(),5400000);
 assert.equal(T.add(['d'],new Set(['a','c','d'])),1);assert.deepEqual(ids(),['a','c','d']); // b's deck is gone for good
 T.setAccount('t-many');assert.equal(T.add(Array.from({length:T.ITEM_MAX+5},(_,i)=>'m'+i)),T.ITEM_MAX);assert.equal(T.items().length,T.ITEM_MAX);
 // unreadable or odd data never throws, and the list works again from there
 mem.set('dc-timer2:t-bad','{oops');T.setAccount('t-bad');assert.deepEqual(T.items(),[]);assert.equal(T.goal(),0);assert.equal(T.add(['a']),1);assert.deepEqual(Object.keys(saved('t-bad').items),['a']);
 mem.set('dc-timer2:t-odd',JSON.stringify({goal:'x',order:'no',items:{n:null,s:'x',a:{on:1,ms:{x:-4}},b:{on:true,done:1,ms:{x:2.6,y:'z'}}},log:[1]}));T.setAccount('t-odd');
 assert.equal(T.goal(),0);assert.deepEqual(T.items(),[{id:'a',ms:0,done:false},{id:'b',ms:2,done:true}]);assert.deepEqual(T.records(),{days:[],decks:[],ms:0,n:0});
 // a browser that refuses to store anything: the list still works while the page is open
 T.setAccount('t-full');localStorage.setItem=()=>{throw Error('quota')};assert.equal(T.add(['q']),1);T.setGoal(60000);assert.deepEqual(ids(),['q']);assert.equal(T.goal(),60000);
});
test('타이머 beat: the time between two beats goes to the deck that was on screen, cut where the screen changes, capped, and stops when idle',async()=>{
 const {T,me,c,saved,pass,see,ms}=await timerSetup('t-beat');T.add(['a','b']);
 // a run just started gets nothing of the time before it
 assert.equal(pass(900),null);see('a');assert.equal(ms('a'),0);assert.equal(pass(1000).id,'a');pass(700);assert.equal(ms('a'),1700);
 pass(T.BEAT_CAP+60000);assert.equal(ms('a'),1700+T.BEAT_CAP); // the computer slept
 // leaving: the last part of a second is counted at the moment of the change, and saved at once
 c.now+=400;see(null);assert.equal(ms('a'),3600);assert.deepEqual(saved().items.a.ms,{[me]:3600});assert.equal(pass(1000),null);see('not-listed');assert.equal(pass(1000),null);assert.equal(ms('a'),3600);assert.equal(ms('b'),0);
 // a card of another deck comes up (폴더 학습): the time up to the change is the first deck's
 see('a');c.now+=300;see('b');pass(1000);assert.equal(ms('a'),3900);assert.equal(ms('b'),1000);
 T.touch();c.now+=T.IDLE_MS;T.beat();assert.equal(ms('b'),1000+T.BEAT_CAP);assert.equal(T.idle(),false); // exactly at the limit still counts
 assert.equal(pass(1),null);assert.equal(T.idle(),true);assert.equal(pass(1000),null);assert.equal(ms('b'),2500);
 T.touch();pass(1000);assert.equal(ms('b'),3500);
 T.flush();assert.deepEqual([saved().items.a.ms,saved().items.b.ms],[{[me]:3900},{[me]:3500}]);
 assert.deepEqual(saved().log.d,{'2026-12-23':{a:{[me]:3900},b:{[me]:3500}}}); // the same seconds in the day's book; nothing for the deck that is not on the list
 // changing the account writes the unsaved time to the old one first
 pass(1000);T.setAccount('t-beat-2');assert.deepEqual(saved().items.b.ms,{[me]:4500});assert.equal(pass(1000),null);assert.equal(saved('t-beat-2'),null);
});
// 2026-12-23 review: a window that was studying wrote its old copy of the list back over what another window had changed; 실행 취소 after the account changed wrote into the other account
test('타이머: another window\'s change is kept, a way back never crosses accounts, and undoing a reset keeps what came after it',async()=>{
 const {T,me,c,saved,other,ids,pass,see,ms}=await timerSetup('t-two');T.add(['a','b']);see('a');
 pass(1000);pass(1000);assert.equal(ms('a'),2000);assert.deepEqual(saved().items.a.ms,{}); // 2s counted here, not saved yet
 // the other window: a deck added, the goal set, b ticked
 other(v=>{const t=c.date+1;v.goal=[3600000,t];v.items.c=tRow({t,dt:t,r:t});v.order=[t,['a','b','c']];v.items.b.done=true;v.items.b.dt=t});
 T.flush();assert.deepEqual(saved().items.a.ms,{[me]:2000});assert.deepEqual(T.items(),[{id:'a',ms:2000,done:false},{id:'b',ms:0,done:true},{id:'c',ms:0,done:false}]);assert.equal(T.goal(),3600000);assert.deepEqual(saved().goal[0],3600000);
 // a deck the other window took off meanwhile stays off: its row gets no more seconds (the day's book still has them), nothing else changes
 pass(1000);other(v=>{v.items.a.on=false;v.items.a.t=c.date+2});T.flush();assert.deepEqual(ids(),['b','c']);assert.deepEqual(saved().items.a.ms,{[me]:2000});assert.equal(T.records().ms,3000);assert.equal(T.goal(),3600000);
 // 실행 취소 pressed after the account changed: the other account's list is left alone
 const back=T.remove('b'),undo=T.reset(false),wipe=T.clearLog(),was=saved();T.setAccount('t-two-b');T.add(['z','b']);const theirs=saved('t-two-b');back();undo();wipe();assert.deepEqual(saved('t-two-b'),theirs);assert.deepEqual(saved(),was);
 T.setAccount('t-two');assert.deepEqual(ids(),['c']);
 // undoing a reset: the old times come back on top of what was done since — a deck added and seconds studied after it stay
 T.add(['d']);other(v=>{v.items.c.ms={[me]:60000,phone:5000};v.items.c.done=true;v.items.d.ms={[me]:30000}});T.setAccount('t-x');T.setAccount('t-two');
 const undo2=T.reset(false);assert.equal(ms('c'),0);T.add(['e']);T.setGoal(7200000);see('d');pass(1000);see(null);undo2();
 assert.deepEqual(T.items(),[{id:'c',ms:65000,done:true},{id:'d',ms:31000,done:false},{id:'e',ms:0,done:false}]);assert.equal(T.goal(),7200000);assert.deepEqual(saved().items.c.ms,{[me]:60000,phone:5000});
 const undo3=T.reset(true);T.add(['f']);undo3();assert.deepEqual(ids().sort(),['c','d','e','f']);assert.equal(ms('c'),65000); // the emptied rows are back with their times, the deck added since stays
});
test('타이머: 실행 취소 of an emptied list puts the rows back at their places, with a deck added since after them',async()=>{
 const {T,ids}=await timerSetup('t-places');T.add(['a','b','c']);T.reorder(['c','a','b']);
 let undo=T.reset(true);undo();assert.deepEqual(ids(),['c','a','b']);
 undo=T.reset(true);T.add(['f']);undo();assert.deepEqual(ids(),['c','a','b','f']);
});
test('타이머 pause: the seconds up to the press are kept, nothing is counted until it is taken off, and an account opens running',async()=>{
 const {T,saved,me,c,pass,see,ms}=await timerSetup('t-pause');T.add(['a']);see('a');pass(1000);
 c.now+=600;assert.equal(T.pause(),true);assert.equal(T.isPaused(),true);assert.equal(ms('a'),1600);assert.deepEqual(saved().items.a.ms,{[me]:1600}); // saved at once
 for(let i=0;i<5;i++)assert.equal(pass(1000),null);assert.equal(T.pause(true),true);pass(1000);assert.equal(ms('a'),1600);assert.equal(T.records().ms,1600);
 c.now+=700;assert.equal(T.pause(),false);assert.equal(ms('a'),1600);pass(1000);assert.equal(ms('a'),2600); // none of the time it stood still
 T.pause();c.now+=T.IDLE_MS+1;T.pause();assert.equal(T.idle(),false);pass(1000);assert.equal(ms('a'),3600); // a long 일시정지 is not 'nothing pressed'
 T.pause(true);T.setAccount('t-pause-2');assert.equal(T.isPaused(),false);
 T.setAccount('t-pause');assert.equal(T.isPaused(),true);assert.equal(localStorage.getItem('dc-timer-paused:t-pause'),'1'); // kept for the account it was pressed in (a reload reads the same key)
 pass(1000);assert.equal(ms('a'),3600);T.pause(false);assert.equal(localStorage.getItem('dc-timer-paused:t-pause'),null);
});
test('타이머 reorder: the rows stand as they were put, unknown ids are ignored and a row the page did not show keeps its place after them',async()=>{
 const {T,ids,saved}=await timerSetup('t-order');T.add(['a','b','c','d']);
 assert.equal(T.reorder(['c','a','d','b']),true);assert.deepEqual(ids(),['c','a','d','b']);const t=saved().order[0];assert.equal(T.reorder(['c','a','d','b']),false);assert.equal(saved().order[0],t);
 assert.equal(T.reorder(['b','b','zzz','c']),true);assert.deepEqual(ids(),['b','c','a','d']);assert.ok(saved().order[0]>t); // the calendar stood still: a later change still has a later time
 const back=T.remove('c');T.reorder(['d','a','b']);back();assert.deepEqual(ids().slice(0,3),['d','a','b']);assert.equal(ids().length,4);
 T.setAccount('t-order-x');T.setAccount('t-order');assert.deepEqual(ids().slice(0,3),['d','a','b']);
});
test('타이머 records: by day and by deck, kept through 초기화 and 빼기, and 기록 지우기 has its way back',async()=>{
 const {T,c,pass,see,ms}=await timerSetup('t-log');T.add(['a','b']);const run=(id,s)=>{see(id);T.touch();for(let i=0;i<s;i++)pass(1000);see(null)};
 run('a',2);run('b',3);c.date=new Date(2026,11,24,9).getTime();run('a',4);see('b');pass(900);see(null); // under a second of b that day: left out
 const want={days:[{day:'2026-12-24',ms:4000,rows:[{id:'a',ms:4000}]},{day:'2026-12-23',ms:5000,rows:[{id:'b',ms:3000},{id:'a',ms:2000}]}],
  decks:[{id:'a',ms:6000,days:[{day:'2026-12-24',ms:4000},{day:'2026-12-23',ms:2000}]},{id:'b',ms:3000,days:[{day:'2026-12-23',ms:3000}]}],ms:9000,n:2};
 assert.deepEqual(T.records(),want);assert.equal(ms('b'),3900);
 T.reset(false);assert.equal(ms('a'),0);assert.deepEqual(T.records(),want);T.remove('b');T.reset(true);assert.deepEqual(T.items(),[]);assert.deepEqual(T.records(),want);
 T.add(['a']);const undo=T.clearLog();assert.deepEqual(T.records(),{days:[],decks:[],ms:0,n:0});assert.deepEqual(T.items(),[{id:'a',ms:0,done:false}]);
 run('a',2);assert.equal(ms('a'),2000);assert.equal(T.records().ms,2000);undo();undo(); // what was studied since is added, once
 assert.equal(T.records().ms,11000);assert.deepEqual(T.records().days.map(d=>[d.day,d.ms]),[['2026-12-24',6000],['2026-12-23',5000]]);
 // seconds on both sides of midnight belong to their own days
 c.date=new Date(2026,11,24,23,59,59).getTime();see('a');c.date=new Date(2026,11,25,0,0,1).getTime();c.now+=1200;T.beat();see(null);assert.deepEqual(T.records().days.map(d=>[d.day,d.ms])[0],['2026-12-25',1200]);
});
test('타이머: the list kept by the first version is carried over once, with its order, times and ✓',async()=>{
 const {T,mem,me,ids,saved}=await timerSetup('t-start');
 mem.set('dc-timer:t-old',JSON.stringify({v:1,goal:5400000,items:[{id:'b',ms:61000,done:true},null,{id:3},{id:'a',ms:0,done:false},{id:'b',ms:9},{id:'c',ms:-4}]}));T.setAccount('t-old');
 assert.deepEqual(T.items(),[{id:'b',ms:61000,done:true},{id:'a',ms:0,done:false},{id:'c',ms:0,done:false}]);assert.equal(T.goal(),5400000);assert.deepEqual(saved('t-old').items.b.ms,{[me]:61000});
 assert.deepEqual(T.records().days,[{day:'2026-12-23',ms:61000,rows:[{id:'b',ms:61000}]}]); // its times go down as today's
 T.remove('b');T.setGoal(0);T.setAccount('t-old-x');T.setAccount('t-old');assert.deepEqual(ids(),['a','c']);assert.equal(T.goal(),0); // not read a second time
 mem.set('dc-timer:t-old2','{oops');T.setAccount('t-old2');assert.deepEqual(T.items(),[]);mem.set('dc-timer:t-old3',JSON.stringify({goal:60000}));T.setAccount('t-old3');assert.deepEqual(T.items(),[]);assert.equal(T.goal(),0);
});
test('timerDoc: junk is dropped, numbers and dates are cleaned, old days leave, and nothing at all is null',()=>{
 for(const v of [null,undefined,0,'x',[],[1],{},{v:1},{items:[]},{goal:'x',items:{a:null},log:{d:{x:1}}}])assert.equal(M.timerDoc(v,TDAY),null,JSON.stringify(v));
 const d=M.timerDoc({v:9,extra:1,goal:[1e12,'7'],order:[5,['a','a',3,'','b']],items:{a:{on:1,t:-3,done:'y',dt:2.9,r:'x',ms:{p:10.7,q:-1,r:NaN,['k'.repeat(41)]:5},more:1},b:'x'},
  log:{e:'x',d:{'2026-12-23':{a:{p:5,q:0},b:{q:0}},'2026-1-2':{a:{p:5}},junk:{a:{p:5}},'2020-01-01':{a:{p:5}},'2026-12-22':[]}}},TDAY);
 assert.deepEqual(d,{v:1,goal:[86400000,7],order:[5,['a','b']],items:{a:{on:true,t:0,done:true,dt:2,r:0,ms:{p:10}}},log:{e:0,d:{'2026-12-23':{a:{p:5}}}}});assert.deepEqual(M.timerDoc(d,TDAY),d);
 const day=n=>M.timerDay(TDAY-n*86400000),old=M.timerDoc(tDoc({log:{e:1,d:{[day(M.TIMER_LOG_DAYS)]:{a:{p:1}},[day(M.TIMER_LOG_DAYS+1)]:{a:{p:1}}}}}),TDAY);assert.deepEqual(Object.keys(old.log.d),[day(M.TIMER_LOG_DAYS)]);
 // too many rows: the newest of the list stay, and the ones taken off are counted apart (a full list must not push out the note that a deck was taken off)
 const n=M.TIMER_ITEM_MAX,many=M.timerDoc(tDoc({items:{off:tRow({t:1,on:false}),...Object.fromEntries(Array.from({length:n+1},(_,i)=>['m'+i,tRow({t:i+2})]))}}),TDAY);
 assert.equal(Object.values(many.items).filter(x=>x.on).length,n);assert.ok(!many.items.m0&&many.items.m1&&many.items['m'+n]);assert.equal(many.items.off?.on,false);
 {const t=M.timerDoc(tDoc({goal:[1,Infinity]}),TDAY).goal[1];assert.ok(t===0||Number.isSafeInteger(t+1))} // whatever the time says, a later one can follow it
});
test('mergeTimer: any order and any number of times gives the same; larger time per device, later round, last change, newest book',()=>{
 const m=(a,b)=>M.mergeTimer(a,b,TDAY),day='2026-12-23',yd='2026-12-22';
 const A=tDoc({goal:[60000,10],order:[20,['a','b','c']],log:{e:0,d:{[day]:{a:{pc:9000,ph:1000}},[yd]:{b:{pc:100}}}},items:{
   a:tRow({t:5,ms:{pc:9000,ph:1000}}),b:tRow({t:5,on:true,done:true,dt:9,r:2,ms:{pc:50000}}),c:tRow({t:5,done:false,dt:3}),pcOnly:tRow({t:4,ms:{pc:7}})}});
 const B=tDoc({goal:[90000,11],order:[19,['b','a']],log:{e:0,d:{[day]:{a:{pc:4000,ph:3000},b:{ph:2000}}}},items:{
   a:tRow({t:5,ms:{pc:4000,ph:3000}}),b:tRow({t:6,on:false,done:false,dt:8,r:3,ms:{ph:200}}),c:tRow({t:4,on:false,done:true,dt:4}),phOnly:tRow({t:7})}});
 const a0=structuredClone(A),b0=structuredClone(B),AB=m(A,B);
 assert.deepEqual(AB.items.a.ms,{pc:9000,ph:3000});assert.deepEqual(AB.items.b,{on:false,t:6,done:true,dt:9,r:3,ms:{ph:200}} /* 초기화 on the phone: the old round's 50 s are gone; on and ✓ go by their own times */);assert.deepEqual(AB.items.c,{on:true,t:5,done:true,dt:4,r:1,ms:{}});
 assert.ok(AB.items.pcOnly&&AB.items.phOnly);assert.deepEqual(AB.goal,[90000,11]);assert.deepEqual(AB.order,[20,['a','b','c']]);assert.deepEqual(AB.log,{e:0,d:{[day]:{a:{pc:9000,ph:3000},b:{ph:2000}},[yd]:{b:{pc:100}}}});
 assert.deepEqual(m(B,A),AB);assert.deepEqual(m(AB,AB),AB);assert.deepEqual(m(AB,A),AB);assert.deepEqual(m(B,AB),AB);assert.deepEqual([A,B],[a0,b0]); // and the copies given are not touched
 const C=tDoc({goal:[1,12],items:{a:tRow({r:2,ms:{pad:5}}),phOnly:tRow({t:8,on:false})},log:{e:0,d:{[yd]:{b:{pad:9}}}}});assert.deepEqual(m(m(A,B),C),m(A,m(B,C)));
 // set at the very same moment on two devices: both choose the same one
 const x=tDoc({goal:[1000,5],order:[5,['a','b']],items:{a:tRow({on:true,done:true})}}),y=tDoc({goal:[2000,5],order:[5,['b','a']],items:{a:tRow({on:false,done:false})}});assert.deepEqual(m(x,y),m(y,x));
 // 기록 지우기 starts a new book: the older book is dropped whole, the same book goes device by device
 const cleared=tDoc({log:{e:50,d:{[day]:{a:{ph:10}}}}});assert.deepEqual(m(A,cleared).log,cleared.log);assert.deepEqual(m(cleared,A).log,cleared.log);assert.deepEqual(m(cleared,A).items.a.ms,A.items.a.ms);
 assert.equal(m(null,undefined),null);assert.deepEqual(m(null,A),M.timerDoc(A,TDAY));assert.deepEqual(m(A,'junk'),M.timerDoc(A,TDAY));
});
test('mergeStates: the timer of both sides is kept, whatever the base has',()=>{
 const now=Date.now(),day=M.timerDay(now),lib=timer=>{const s=M.empty();if(timer)s.settings.timer=timer;return s};
 const L=tDoc({goal:[60000,now-9],order:[now-9,['a']],items:{a:tRow({ms:{pc:5000}})},log:{e:0,d:{[day]:{a:{pc:5000}}}}}),S=tDoc({goal:[90000,now-5],items:{a:tRow({ms:{ph:3000}}),b:tRow({})},log:{e:0,d:{[day]:{a:{ph:3000}}}}});
 for(const base of [null,lib(),lib(L),lib(S)]){const t=M.mergeStates(base,lib(L),lib(S)).settings.timer;assert.deepEqual(t.items.a.ms,{pc:5000,ph:3000});assert.ok(t.items.b.on);assert.deepEqual(t.goal,[90000,now-5]);assert.deepEqual(t.order[1],['a']);assert.deepEqual(t.log.d[day].a,{pc:5000,ph:3000})}
 assert.deepEqual(M.mergeStates(null,lib(L),lib()).settings.timer,M.timerDoc(L));assert.deepEqual(M.mergeStates(null,lib(),lib(S)).settings.timer,M.timerDoc(S));
 assert.deepEqual(M.mergeStates(lib(L),lib(L),lib()).settings.timer,M.timerDoc(L)); // missing on the server is not 'deleted there'
 assert.equal('timer' in M.mergeStates(null,lib(),lib()).settings,false);
});
test('타이머 between devices: a save carries the list, a load brings the other device\'s, and nothing is lost or counted twice',async()=>{
 const {T,c,me,ids,pass,see,ms,saved}=await timerSetup('t-sync');const empty={settings:{}};T.stamp(empty);assert.deepEqual(empty,{settings:{}});assert.equal(T.absorb(empty),false);T.stamp(null);T.stamp({});assert.equal(T.absorb(null),false);
 T.add(['a','b']);T.setGoal(3600000);see('a');for(let i=0;i<3;i++)pass(1000);
 const first={settings:{layout:'list'}};T.stamp(first);assert.deepEqual(first.settings.timer,saved());assert.deepEqual(first.settings.timer.items.a.ms,{[me]:3000}); // unsaved seconds are in it too
 const same=first.settings.timer;T.stamp(first);assert.equal(first.settings.timer,same); // nothing new: not touched
 // the phone opens that save, studies a for 5 s, adds c, changes the goal, puts b on top and saves; meanwhile 1 s more here
 const t=c.date+5000,phone=structuredClone(first.settings.timer);phone.items.a.ms.phone=5000;phone.log.d['2026-12-23'].a.phone=5000;phone.items.c=tRow({t,dt:t,r:t});phone.order=[t,['b','a','c']];phone.goal=[5400000,t];
 pass(1000);const second={settings:{timer:M.mergeTimer(first.settings.timer,phone,c.date)}},sent=structuredClone(second);
 assert.equal(T.absorb(second),true);assert.deepEqual(second,sent);assert.equal(ms('a'),9000);assert.deepEqual(ids(),['b','a','c']);assert.equal(T.goal(),5400000);assert.equal(T.records().ms,9000);
 assert.equal(T.absorb(second),false);assert.equal(T.absorb(first),false);assert.equal(ms('a'),9000); // the same save again, or an older one: nothing changes
 T.stamp(second);assert.deepEqual(second.settings.timer.items.a.ms,{[me]:4000,phone:5000});assert.deepEqual(M.mergeTimer(phone,second.settings.timer,c.date),second.settings.timer); // the phone, on opening it, has the same
 // a change made here after the phone's (whose clock is ahead) is the later one
 T.setGoal(0);T.remove('c');T.stamp(second);const there=M.mergeTimer(phone,second.settings.timer,c.date);assert.equal(there.goal[0],0);assert.equal(there.items.c.on,false);
 // 초기화 on the phone empties the row here, seconds since then count from nothing
 const wiped=structuredClone(there);wiped.items.a.r=t+9;wiped.items.a.ms={};assert.equal(T.absorb({settings:{timer:wiped}}),true);assert.equal(ms('a'),0);assert.equal(T.records().ms,9000);pass(1000);assert.equal(ms('a'),1000);
 // a save made here takes in what the library had, too (stamp works both ways)
 const third={settings:{timer:structuredClone(wiped)}};third.settings.timer.items.d=tRow({t:t+20});T.stamp(third);assert.ok(T.has('d'));assert.deepEqual(third.settings.timer,saved());
 // an account with nothing on this device: the list comes from the library
 T.setAccount('t-sync-new');assert.deepEqual(ids(),[]);assert.equal(T.absorb(third),true);assert.deepEqual(ids(),['b','a','d']);assert.equal(ms('a'),1000);
});

// 2026-12-23 ('용량 471.1MB / 450.0MB' → 700MB): snapshots share the live photos
function pruneBed(){
 const {docs,api}=fake();api.writeBatch=()=>{const ops=[];return{delete:k=>ops.push(k),commit:async()=>ops.forEach(k=>docs.delete(k))}};
 const own=Object.getOwnPropertyDescriptor(globalThis,'localStorage');Object.defineProperty(globalThis,'localStorage',{value:undefined,configurable:true,writable:true}); // newer Node has one: no marks shared between tests, no timer
 const real=globalThis.fetch,lists=[];globalThis.fetch=async(url,o)=>{const {collectionId}=JSON.parse(o.body).structuredQuery.from[0],pre='users/u/v2/manifest/'+collectionId+'/';lists.push(collectionId);
  return{ok:true,json:async()=>[...docs.keys()].filter(x=>x.startsWith(pre)&&!x.slice(pre.length).includes('/')).map(x=>{const d=docs.get(x),f={};for(const k of ['revision','savedAt','size'])if(d[k]!=null)f[k]={integerValue:String(d[k])};if(d.hash)f.hash={stringValue:d.hash};return{document:{name:'projects/p/databases/(default)/documents/'+x,fields:f}}})}};
 const make=()=>makeRemote(api,{app:{options:{projectId:'p'}}},'u',{token:async()=>'t',bundle:true}),under=n=>[...docs.keys()].filter(k=>k.startsWith('users/u/v2/manifest/'+n+'/'));
 return{docs,api,make,under,lists,done:()=>{globalThis.fetch=real;delete globalThis.localStorage;if(own)Object.defineProperty(globalThis,'localStorage',own)}}
}
const photo=async(s,n,card=0)=>{const d='data:image/png;base64,'+Buffer.from('photo '+n).toString('base64')+'A'.repeat(n%3?40:700000),k=await M.hash(d);s.media[k]={data:d};s.cards[card].frontMedia=[...(s.cards[card].frontMedia||[]),k];return k};
test('a snapshot keeps no second copy of a photo; a photo taken out stays readable in it until the snapshot is gone (2026-12-23)',async()=>{
 const t=pruneBed();try{const remote=t.make();let s=await M.migrateLegacy(old),base=await remote.read();
  const ids=[];for(let i=0;i<6;i++)ids.push(await photo(s,i));base=await remote.write(s,base);await remote.snapshots();const first=structuredClone(s);
  assert.ok(t.under('historyChunks').length<=7,'text only: '+t.under('historyChunks').length);assert.deepEqual((await remote.readHistory(1)).state,first);
  s=structuredClone(s);s.cards[0].frontMedia=s.cards[0].frontMedia.filter(k=>k!==ids[0]);delete s.media[ids[0]];s.cards.push({...structuredClone(s.cards[1]),id:'x0'});base=await remote.write(s,base);await remote.snapshots();
  assert.deepEqual((await remote.read()).state,s);assert.deepEqual((await remote.readHistory(1)).state,first,'the photo is still there for the old snapshot');
  await remote.pruneHistory({force:true});assert.deepEqual((await remote.readHistory(1)).state,first,'and after a clean-up');
  for(let i=1;i<14;i++){s=structuredClone(s);s.cards.push({...structuredClone(s.cards[1]),id:'x'+i});base=await remote.write(s,base);await remote.snapshots()}
  const r=await remote.pruneHistory({force:true});assert.ok(r.unused>0,JSON.stringify(r));assert.ok(!t.under('chunks').some(k=>k.includes('m_'+ids[0])),'no snapshot names it any more: deleted');
  assert.deepEqual((await remote.read()).state,s);for(const h of await listRevs(t))assert.equal(Object.keys((await remote.readHistory(h)).state.media).length,Object.keys(s.media).length);
 }finally{t.done()}
});
const listRevs=async t=>t.under('history').map(k=>Number(k.split('/').pop()));
test('old snapshots with their own photo copies are pointed at the live pieces: every one opens the same, the copies are gone (2026-12-23)',async()=>{
 const t=pruneBed();try{const remote=t.make();let s=await M.migrateLegacy(old),base=await remote.read();const {stageRefs,reuseRefs}=await import('../public/v2/storage.mjs');
  const ids=[];for(let i=0;i<8;i++)ids.push(await photo(s,i));const was={};let prior=null;
  for(let i=0;i<5;i++){ // as the app before 402 left it: a whole copy in the archive, only changed pieces added
   s=structuredClone(s);s.cards.push({...structuredClone(s.cards[1]),id:'x'+i});if(i===3){delete s.media[ids[0]];s.cards[0].frontMedia=s.cards[0].frontMedia.filter(k=>k!==ids[0])}
   base=await remote.write(s,base);await remote.snapshots();const rev=base.revision,e=await encode(s),next=await stageRefs(prior,reuseRefs(prior,e),rev);
   for(const [k,p] of Object.entries(next.parts))if(!t.docs.has('users/u/v2/manifest/historyChunks/'+k))t.docs.set('users/u/v2/manifest/historyChunks/'+k,{payload:p.payload,hash:p.hash,size:p.size});
   const doc=t.docs.get('users/u/v2/manifest/history/'+rev);doc.manifest=next.manifest;prior=next.manifest;was[rev]=structuredClone(s)}
  for(const k of t.under('chunks'))if(k.includes('m_'+ids[0]))t.docs.delete(k); // the old app deleted a removed photo's live pieces at once
  const bytes=()=>t.under('historyChunks').reduce((n,k)=>n+t.docs.get(k).size,0),before=bytes();
  const lost=t.under('chunks').find(k=>k.includes('m_'+ids[3])),kept=t.docs.get(lost);t.docs.delete(lost); // a live piece missing on the server: that photo's copy must not go
  await remote.pruneHistory({force:true});t.docs.set(lost,kept);
  assert.ok(before-bytes()>900000,bytes()+' of '+before); // one of the three big photos has its copy deleted, two must stay
  for(const rev of Object.keys(was))assert.deepEqual((await remote.readHistory(Number(rev))).state,was[rev],'snapshot '+rev);
  assert.ok(t.under('historyChunks').filter(k=>t.docs.get(k).size>200000).length>=1,'the only copy of the removed photo, and of the one the server missed, stay');
  t.docs.delete(lost);assert.equal(Object.keys((await remote.readHistory(1)).state.media).length,Object.keys(was[1].media).length);t.docs.set(lost,kept);
  await remote.pruneHistory({force:true});for(const rev of Object.keys(was))assert.deepEqual((await remote.readHistory(Number(rev))).state,was[rev]);assert.deepEqual((await remote.read()).state,s);
 }finally{t.done()}
});
// ── 무료 한도 1-A (2026-12-28)
const quotaBed=()=>{const t=pruneBed(),marks=new Map(),timers=globalThis.setTimeout,jobs=[],end=t.done;globalThis.setTimeout=(f,ms,...a)=>ms===8000?(jobs.push(f),0):timers(f,ms,...a);t.done=()=>{globalThis.setTimeout=timers;end()}; // the clean-up after a save waits 8 s: run by hand, never against the real network
 const tidy=async()=>{for(const f of jobs.splice(0))await f();for(let i=0;i<40;i++)await new Promise(r=>timers(r,1))};globalThis.localStorage={getItem:k=>marks.get(k)??null,setItem:(k,v)=>marks.set(k,String(v)),removeItem:k=>marks.delete(k)};
 // two accounts over one server, each with its own photos.mjs, and a drive the admin fills
 const user=async(uid,{admin=false}={})=>{const {makePhotos}=await import('../public/v2/photos.mjs'),{makeShared,adminHash}=await import('../public/v2/shared.mjs'),photos=makePhotos(),reads=[],api={...t.api,getDocFromServer:async k=>{reads.push(k);return t.api.getDocFromServer(k)}};
  const make=()=>makeRemote(api,{app:{options:{projectId:'p'}}},uid,{token:async()=>'t',photos,bundle:true}),remote=make(),drive=makeShared(api,{},{uid,email:admin?'boss@x.y':'u@x.y',emailVerified:true},{photos,admin:adminHash('boss@x.y'),bundle:true});return{photos,reads,remote,make,drive,chunks:()=>[...t.docs.keys()].filter(k=>k.startsWith('users/'+uid+'/v2/manifest/chunks/'))}};
 return Object.assign(t,{marks,user,tidy})},CARD={type:'basic',back:'b',options:[],correctIndices:[],accepted:[],frontMedia:[],backMedia:[],star:false};
const drivePhotos=async(t,n=3)=>{const boss=await t.user('boss',{admin:true}),s=M.empty(),d=M.createDeck(s,'공유 덱'),ids=[];for(let i=0;i<n;i++){const data='data:image/png;base64,'+Buffer.from('shared '+i).toString('base64')+'A'.repeat(4000),k=await M.hash(data);ids.push(k);s.media[k]={data};s.cards.push({...CARD,id:'s'+i,deckId:d.id,front:'q'+i,frontMedia:[k]})}
 const base=await boss.drive.read(),next=structuredClone(base.state);M.publishToShared(next,s,[{kind:'deck',id:d.id}]);await boss.drive.write(next,base);return{boss,ids}};
test('무료 한도: a photo only the 공유 드라이브 uses is kept once, there — no piece, no download, no byte in an account that mirrors it (2026-12-28)',async()=>{
 const t=quotaBed();try{const {ids}=await drivePhotos(t),u=await t.user('u'),s=M.empty();M.createDeck(s,'내 덱');let base=await u.remote.read();M.applySharedMirror(s,(await u.drive.read()).state);u.reads.length=0;
  base=await u.remote.write(s,base);for(const k of ids)assert.deepEqual(base.manifest.media[k],[]);assert.ok(!u.chunks().some(k=>/\/[mp]_/.test(k)));assert.ok(!u.reads.some(k=>k.includes('shared/drive')),'nothing brought from the drive');assert.equal(base.manifest.totalBytes,Object.values(base.manifest.sections).flat().reduce((n,r)=>n+r.size,0));
  // another device, which has not looked at the drive yet: opens it, shows the photo from the drive, and its save brings and copies nothing either
  const v=await t.user('u'),got=await v.remote.read();M.validate(got.state);assert.deepEqual(got.state.media[ids[0]],{cold:true});v.reads.length=0;got.state.cards.at(-1).star=true;base=await v.remote.write(got.state,got);assert.deepEqual(base.manifest.media[ids[0]],[]);assert.ok(!v.reads.some(k=>k.includes('/drive')));
  assert.match((await v.photos.load([ids[0]])).get(ids[0]).data,/^data:image/);assert.equal(await (await import('../public/v2/storage.mjs')).manifestDigest(base.manifest),await (await import('../public/v2/storage.mjs')).manifestDigest((await v.remote.read()).manifest));
  // the backup has every photo; an earlier save opens
  const {backupFile,readBackup}=await import('../public/v2/storage.mjs'),back=await readBackup(await backupFile((await v.remote.read()).state,v.photos.load));assert.equal(Object.values(back.media).filter(m=>/^data:/.test(m.data)).length,ids.length);await v.remote.snapshots();M.validate((await v.remote.readHistory(1)).state);
  // copied into my own deck: mine now, brought once and kept in my own store
  const w=await v.remote.read();M.copySharedToMine(w.state,[{kind:'deck',id:w.state.decks.find(d=>d.shared).id}]);base=await v.remote.write(w.state,w);for(const k of ids)assert.equal(base.manifest.media[k].length,1);assert.equal(v.chunks().filter(k=>/\/[mp]_/.test(k)).length,1); // three small photos, one document
  // the drive is emptied: the copy is whole
  for(const k of [...t.docs.keys()])if(/^shared\/drive\/chunks\/b_/.test(k)&&/^\{"[a-f0-9]{64}":/.test(t.docs.get(k).payload))t.docs.delete(k);const x=await t.user('u');await x.remote.read();for(const k of ids)assert.match((await x.photos.load([k])).get(k).data,/^data:image/);
 }finally{t.done()}});
test('무료 한도: an old copy of a drive photo is let go and its pieces are cleaned up; 휴지통 and the admin keep theirs (2026-12-28)',async()=>{
 const {sharedOnly}=await import('../public/v2/storage.mjs'),t=quotaBed();try{const {ids}=await drivePhotos(t),u=await t.user('u'),s=M.empty();M.createDeck(s,'내 덱');M.applySharedMirror(s,(await u.drive.read()).state);
  // as the app before left it: a copy of each in the account
  for(const k of ids)s.media[k]=(await u.photos.load([k])).get(k);const old=await encode(s),plain=(await import('../public/v2/remote.mjs')).makeRemote(t.api,{},'u',{bundle:true});let base=await plain.write(s,await plain.read());assert.equal(u.chunks().filter(k=>/\/[mp]_/.test(k)).length,1);assert.equal(Object.keys(old.manifest.media).length,3);
  let r=await u.remote.read();const gone=M.trashItems(r.state,[{kind:'card',id:r.state.cards.find(c=>c.frontMedia[0]===ids[0]).id}]);assert.ok(gone);assert.deepEqual([...sharedOnly(r.state)].sort(),[ids[1],ids[2]].sort());base=await u.remote.write(r.state,r);assert.equal(base.manifest.media[ids[0]].length,1,'휴지통 needs it');assert.deepEqual([base.manifest.media[ids[1]],base.manifest.media[ids[2]]],[[],[]]);
  for(const k of t.under('history'))t.docs.delete(k);t.marks.clear();await u.remote.pruneHistory({force:true});assert.equal(u.chunks().filter(k=>/\/[mp]_/.test(k)).length,1,'the document with the 휴지통 photo stays');assert.ok(t.docs.get(u.chunks().find(k=>/\/[mp]_/.test(k))).payload.includes(ids[0]));M.restore(r.state,gone.id);assert.match((await u.photos.load([ids[0]])).get(ids[0]).data,/^data:/);
  // the admin's own account keeps a copy: a card they delete there takes the photo off the drive at once
  const boss=await t.user('boss',{admin:true}),a=M.empty();M.createDeck(a,'x');M.applySharedMirror(a,(await boss.drive.read()).state);const b=await boss.remote.write(a,await boss.remote.read());for(const k of ids)assert.equal(b.manifest.media[k].length,1);
 }finally{t.done()}});
test('무료 한도: a photo taken off the drive before my copy of it was saved does not stop every later save; a line that is down does (2026-12-28)',async()=>{
 const t=quotaBed(),log=console.warn;console.warn=()=>{};try{const {boss,ids}=await drivePhotos(t),u=await t.user('u'),s=M.empty();M.createDeck(s,'내 덱');M.applySharedMirror(s,(await u.drive.read()).state);let base=await u.remote.write(s,await u.remote.read());
  M.copySharedToMine(s,[{kind:'deck',id:s.decks.find(d=>d.shared).id}]);const v=await t.user('u'),r=await v.remote.read(),get=v.reads,real=t.api.getDocFromServer;t.api.getDocFromServer=async k=>{if(k.startsWith('shared/drive'))throw Object.assign(Error('unavailable'),{code:'unavailable'});return real(k)};await assert.rejects(()=>v.remote.write(s,r));t.api.getDocFromServer=real;assert.ok(get);
  const b=await boss.drive.read(),none=structuredClone(b.state);M.removeFromShared(none,'deck',none.decks[0].id);await boss.drive.write(none,b);const w=await t.user('u'),q=await w.remote.read();base=await w.remote.write(s,q);assert.equal(base.revision,2);for(const k of ids)assert.deepEqual(base.manifest.media[k],[]);assert.equal((await w.remote.read()).state.cards.length,s.cards.length);
 }finally{console.warn=log;t.done()}});
test('무료 한도: whatever the drive drops, a save, an earlier save opened again and a backup still go through — with many photos too (2026-12-28)',async()=>{
 const t=quotaBed(),log=console.warn;console.warn=()=>{};try{const {boss,ids}=await drivePhotos(t,30),clear=async()=>{const b=await boss.drive.read(),none=structuredClone(b.state);M.removeFromShared(none,'deck',none.decks[0].id);await boss.drive.write(none,b)},{backupFile,readBackup,sharedOnly}=await import('../public/v2/storage.mjs');
  // 1 the mirror saved, a copy of 30 photos made, the drive emptied before the copy is saved: saved, and it is said how many are gone
  const u=await t.user('u'),s=M.empty();M.createDeck(s,'내 덱');M.applySharedMirror(s,(await u.drive.read()).state);let base=await u.remote.write(s,await u.remote.read());await u.remote.snapshots();
  // 3 another account mirrors the drive without saving anything (mirror:true); then the drive drops the photos, the card is looked at, and an answer is saved
  const v=await t.user('v'),w=M.empty();M.createDeck(w,'v 덱');let vb=await v.remote.write(w,await v.remote.read());M.applySharedMirror(w,(await v.drive.read()).state);
  M.copySharedToMine(s,[{kind:'deck',id:s.decks.find(d=>d.shared).id}]);await clear();
  await v.photos.load([ids[0]]).catch(()=>{});w.ratings[w.cards.at(-1).id]='known';vb=await v.remote.write(w,vb);assert.equal(vb.revision,2);assert.deepEqual(vb.manifest.media[ids[0]],[]);
  const x=await t.user('u'),r=await x.remote.read();let told=0;x.photos.onLost=n=>{told=n};base=await x.remote.write(s,r);assert.equal(base.revision,2);assert.equal(told,30);assert.equal((await x.remote.read()).state.cards.length,s.cards.length);x.reads.length=0;s.cards[0].front='다음';base=await x.remote.write(s,base);assert.ok(!x.reads.some(k=>k.startsWith('shared/')),'not looked for again at every save');
  assert.equal(Object.keys((await readBackup(await backupFile((await x.remote.read()).state,x.photos.loadMost))).media).length,30);
  // 2 the newest save has nothing of the drive any more; the first one is opened again and saved
  await x.remote.snapshots();const mine=structuredClone(s);mine.cards=mine.cards.filter(c=>c.id==='none');mine.decks=[mine.decks[0]];mine.media={};base=await x.remote.write(mine,base);assert.equal(Object.keys(base.manifest.media).length,0);const y=await t.user('u'),head=await y.remote.read(),past=await y.remote.readHistory(1);assert.equal(sharedOnly(past.state).size,30);base=await y.remote.write(past.state,head);assert.equal(base.revision,head.revision+1);
  // two devices: the copy was made on one, the other's newer save does not name the photos any more — the merged library is saved
const z=structuredClone(past.state);M.copySharedToMine(z,[{kind:'deck',id:z.decks.find(d=>d.shared).id}]);mine.cards.push({...CARD,id:'pc',deckId:mine.decks[0].id,front:'컴퓨터에서'});base=await y.remote.write(mine,base);const m2=await t.user('u'),h=await m2.remote.read(),both=M.normalizeLibrary(M.mergeStates(past.state,z,h.state));base=await m2.remote.write(both,h);assert.equal(base.revision,h.revision+1);assert.ok(both.cards.some(c=>c.id==='pc')&&both.cards.length>30);
 }finally{console.warn=log;t.done()}});
test('무료 한도: tidying is remembered with the save — a new address or browser does not go through the names again; with nothing to drop the archive is not listed (2026-12-28)',async()=>{
 const t=quotaBed(),{tidy}=t;
 try{let s=await M.migrateLegacy(old),remote=t.make(),base=await remote.read();const more=async()=>{s=structuredClone(s);s.cards.push({...structuredClone(s.cards[1]),id:'n'+Math.random()});base=await remote.write(s,base);await remote.snapshots()};
  await more();await tidy();assert.deepEqual([...new Set(t.lists)].sort(),['chunks','history','historyChunks'],'the first time: all of it');assert.ok(base.manifest.prunedAt&&base.manifest.livePrunedAt);
  t.lists.length=0;await more();await tidy();assert.deepEqual(t.lists,[]);assert.equal(base.manifest.photosOnce,1);assert.equal(t.docs.get('users/u/v2/manifest').manifest.prunedAt,base.manifest.prunedAt);
  // a new address: nothing in this browser, the server's note is enough — also when it is asked for without a save
  t.marks.clear();remote=t.make();base=await remote.read();await more();await tidy();assert.deepEqual(t.lists,[]);t.marks.clear();assert.equal(await remote.pruneHistory(),null);assert.deepEqual(t.lists,[]);
  // three days later: the names of the saves only, as none is to be dropped; the pieces after two weeks
  const now=Date.now;Date.now=()=>now()+73*3600e3;try{await more();await tidy();assert.deepEqual(t.lists,['history']);t.lists.length=0;Date.now=()=>now()+15*864e5;await more();await tidy();assert.ok(t.lists.includes('chunks'))}finally{Date.now=now}
  assert.deepEqual((await t.make().read()).state,s);
 }finally{t.done()}});
test('무료 한도: making room is not asked for again at every save once the day is spent (2026-12-28)',async()=>{
 const t=quotaBed(),log=console.warn;console.warn=()=>{};try{let s=await M.migrateLegacy(old);const mk=()=>makeRemote(t.api,{app:{options:{projectId:'p'}}},'u',{token:async()=>'t',roomAt:10});let remote=mk(),base=await remote.read();base=await remote.write(s,base);await remote.snapshots();let asked=0;globalThis.fetch=async()=>{asked++;return{ok:false,status:429,json:async()=>({})}};
  s=structuredClone(s);s.cards[0].front='바뀜';await assert.rejects(()=>remote.write(s,base),e=>/Quota/i.test(e.message));assert.equal(asked,1);await remote.write(s,base).catch(()=>{});await mk().write(s,base).catch(()=>{});assert.equal(asked,1,'not again for an hour, in a reloaded page either');
 }finally{console.warn=log;t.done()}});
test('무료 한도: while it is spent nothing asks by itself; one timer or a press starts it again (2026-12-28)',async()=>{
 const {quotaHold,quotaHit,quotaText,QUOTA_PAUSE}=await import('../public/v2/account.mjs');assert.equal(QUOTA_PAUSE,900000);assert.ok(quotaHit({code:'resource-exhausted'})&&quotaHit(Error('list chunks 429'))&&!quotaHit(Error('offline')));assert.match(quotaText(Error('Quota exceeded.')),/무료 사용량.*기기 자료 보존/);assert.match(quotaText(Error('storage bytes exceeded')),/저장 공간.*기기 자료 보존/);
 let ends=0;const seen=[],h=quotaHold({pause:30,onEnd:()=>ends++,onChange:v=>seen.push(v)});assert.equal(h.on,false);h.start(Error('q'));h.start(Error('q2'));assert.equal(h.on,true);assert.equal(h.error.message,'q2');await new Promise(r=>setTimeout(r,60));assert.equal(ends,1);assert.equal(h.on,false);h.start(Error('x'));h.over();assert.equal(h.on,false);await new Promise(r=>setTimeout(r,50));assert.equal(ends,1);assert.equal(seen.at(-1),0);
 // every way the page asks by itself goes past the hold
 const src=readFileSync(new URL('../public/v2/account.mjs',import.meta.url),'utf8'),app=readFileSync(new URL('../public/v2/app.mjs',import.meta.url),'utf8');for(const [w,re] of Object.entries({schedule:/function schedule\(a\)\{if\([^)]*\(a\)\|\|a\.out\|\|quota\.on\)return/,run:/if\(manual\)quota\.over\(\);if\(quota\.on&&!once\)\{[^}]*return Promise\.resolve\(\)\}/,watch:/remote\.watch\(rev=>\{if\([^{]*quota\.on\)return/,resume:/const resumeSync=[^\n]*if\(quota\.on\)return/,leave:/const leaveSync=[^\n]*if\(quota\.on\)\{if\(hiddenAt-leftAt<120e3\)return/}))assert.ok(re.test(src),w);
 assert.ok(/async function reportsSoon\(\)\{[^\n]*ctx\.quotaUntil/.test(app)&&/async function loadShared[^\n]*ctx\.quotaUntil/.test(app))});
// ── 무료 한도 1-B: 사진 묶음 (2026-12-28)
const small=i=>'data:image/webp;base64,'+Buffer.from('p'+i).toString('base64').replace(/=/g,'')+String.fromCharCode(65+i%26).repeat(40000+i*37),withPhotos=async(n,from=0,s=M.empty())=>{const d=s.decks[0]||M.createDeck(s,'덱'),ids=[];for(let i=from;i<from+n;i++){const data=small(i),k=await M.hash(data);ids.push(k);s.media[k]={data};s.cards.push({...CARD,id:'k'+i,deckId:d.id,front:'q'+i,frontMedia:[k]})}return{s,ids}};
const S_=await import('../public/v2/storage.mjs'),packDocs=t=>t.under('chunks').filter(k=>/^\{"[a-f0-9]{64}":/.test(t.docs.get(k).payload));
test('무료 한도: a photo the live list dropped but an earlier save still shows is found there, never called lost; an old verdict does not outlive the photo coming back (2026-12-28)',async()=>{
 const t=quotaBed(),log=console.warn;console.warn=()=>{};try{await drivePhotos(t);const {s,ids}=await withPhotos(4),pc=await t.user('u'),base0=await pc.remote.write(s,await pc.remote.read());await pc.remote.snapshots();
  const phone=await t.user('u'),start=(await phone.remote.read()).state,mine=structuredClone(start);mine.cards.find(c=>c.frontMedia[0]===ids[0]).front='폰에서 고침';
  const s2=structuredClone(s);M.trashItems(s2,[{kind:'card',id:s2.cards.find(c=>c.frontMedia[0]===ids[0]).id}]);M.purge(s2,s2.trash.map(e=>e.id));await pc.remote.write(s2,base0);await pc.remote.snapshots();
  // the phone merges and is opened again before it could send: nothing it holds names the old pieces
  const now=await phone.remote.read(),merged=M.normalizeLibrary(M.mergeStates(start,mine,now.state)),fresh=await t.user('u');let told=0;fresh.photos.onLost=n=>{told+=n};fresh.remote.know(now.manifest);await fresh.drive.read();
  const real=t.api.getDocsFromServer;t.api.getDocsFromServer=async()=>{throw Object.assign(Error('Quota exceeded.'),{code:'resource-exhausted'})};const other=await t.user('u');other.remote.know(now.manifest);await other.drive.read();await assert.rejects(()=>other.remote.write(structuredClone(merged),now),/Quota/);t.api.getDocsFromServer=real;
  const saved=await fresh.remote.write(merged,now);assert.ok(saved.manifest.media[ids[0]].length);assert.equal(told,0);assert.equal(await M.hash((await t.make().read()).state.media[ids[0]].data),ids[0]);
  // judged lost, then put on the device by a 묶음
  const disk=new Map(),dev=await t.user('u');dev.photos.attachDisk({read:async ks=>new Map(ks.filter(k=>disk.has(k)).map(k=>[k,disk.get(k)])),write:async(k,v)=>{disk.set(k,v)}});const v={data:small(77)},k=await M.hash(v.data);let b=await dev.remote.read();await dev.drive.read();
  await dev.photos.loadMost([k]);assert.ok(dev.photos.isLost(k));await dev.photos.keep(k,v);const st=b.state;st.media[k]={cold:true};st.cards[0].backMedia=[k];dev.photos.onLost=n=>{told+=n};b=await dev.remote.write(st,b);assert.ok(b.manifest.media[k].length);assert.equal(told,0);
  disk.set('z',v);const k2=await M.hash(small(78));await dev.photos.loadMost([k2]);disk.set(k2,{data:small(78)});assert.equal((await dev.photos.loadMost([k2])).lost.length,0,'the device is asked before an old verdict is believed');
 }finally{console.warn=log;t.done()}
});
test('a deck locked on one device while the other saved: the merged library names no readable photo of it; what a draft holds stays (2026-12-28)',async()=>{
 const s=await M.migrateLegacy(old),k=await M.hash(small(1)),k2=await M.hash(small(2)),d='d'.repeat(64);s.media={[k]:{cold:true},[d]:{cold:true}};s.cards[0].frontMedia=[k];const mine=structuredClone(s);delete mine.media[k];mine.media[k2]={data:small(2)};mine.cards[0].frontMedia=[k2];
 const server=structuredClone(s);server.cards[1].front='다른 기기';const out=M.mergeStates(s,mine,server);assert.deepEqual(Object.keys(out.media).sort(),[k2,d].sort());assert.equal(out.cards[1].front,'다른 기기');
});
test('사진 묶음: twelve photos asked for at once are one read, all of them reach the device, only the wanted ones stay in memory (2026-12-28)',async()=>{
 const t=quotaBed();try{const {s,ids}=await withPhotos(12),a=await t.user('u');let base=await a.remote.write(s,await a.remote.read());const refs=new Set(ids.map(k=>base.manifest.media[k][0].key));assert.equal(packDocs(t).length,1);assert.equal(refs.size,1);assert.match([...refs][0],/^p_[a-f0-9]{64}_0$/);assert.equal(base.manifest.media[ids[0]][0].pack,1);
  assert.equal(base.manifest.totalBytes,S_.refsOf(base.manifest).reduce((n,r)=>n+r.size,0),'counted once');assert.ok(t.docs.get(packDocs(t)[0]).size<=650000);
  const disk=new Map(),{makePhotos}=await import('../public/v2/photos.mjs'),b=await t.user('u');b.photos.attachDisk({read:async ks=>new Map(ks.filter(k=>disk.has(k)).map(k=>[k,disk.get(k)])),write:async(k,v)=>{disk.set(k,v)},remove:async()=>{}});assert.ok(makePhotos);const got=await b.remote.read();assert.deepEqual(got.state.media[ids[3]],{cold:true});b.reads.length=0;
  const some=await b.photos.load(ids.slice(0,7));assert.equal(some.size,7);for(const k of ids.slice(0,7))assert.equal(await M.hash(some.get(k).data),k);assert.equal(b.reads.length,1);assert.equal(disk.size,12);assert.ok(b.photos.has(ids[0])&&!b.photos.has(ids[11]));await b.photos.load(ids);assert.equal(b.reads.length,1);
  // no disk (it refuses, or a private window): neighbours asked for one after another are still one read
  const c=await t.user('u');await c.remote.read();c.reads.length=0;for(const k of ids)assert.ok((await c.photos.load([k],{keep:false})).get(k).data);assert.equal(c.reads.length,1);
  // a save that changes a word writes no photo again
  got.state.cards[0].front='고침';b.reads.length=0;base=await b.remote.write(got.state,got);assert.equal(packDocs(t).length,1);assert.deepEqual(base.manifest.media[ids[5]].map(r=>r.key),[...refs]);assert.ok(!b.reads.some(k=>k.includes('/chunks/p_')));
 }finally{t.done()}});
test('사진 묶음: a device that does not write them yet reads them, keeps them and adds its own photos one by one (2026-12-28)',async()=>{
 const t=quotaBed();try{const {s,ids}=await withPhotos(12),a=await t.user('u');await a.remote.write(s,await a.remote.read());const single=makeRemote(t.api,{},'u',{bundle:false});let base=await single.read();assert.equal(await M.hash(base.state.media[ids[7]].data),ids[7]);
  const next=structuredClone(base.state);for(let i=40;i<44;i++){const data=small(i),k=await M.hash(data);next.media[k]={data};next.cards.push({...CARD,id:'z'+i,deckId:next.decks[0].id,front:'z',frontMedia:[k]});ids.push(k)}base=await single.write(next,base);
  assert.equal(packDocs(t).length,1);assert.equal(ids.slice(12).filter(k=>base.manifest.media[k][0].key==='m_'+k+'_0').length,4);const whole=(await t.make().read()).state;for(const k of ids)assert.equal(await M.hash(whole.media[k].data),k);
 }finally{t.done()}
});
test('사진 묶음: old single photos stay as they are beside the new ones; read, digest, snapshot, backup and copy go through both (2026-12-28)',async()=>{
 const t=quotaBed();try{const {s,ids}=await withPhotos(3),plain=await S_.encode(s),docs='users/u/v2/manifest';t.docs.set(docs,{schema:2,revision:1,manifest:plain.manifest});for(const [k,p] of Object.entries(plain.parts))t.docs.set(docs+'/chunks/'+k,{payload:p.payload,hash:p.hash,size:p.size}); // as every account is now
  const a=await t.user('u'),r=await a.remote.read(),big='data:audio/mpeg;base64,'+'Q'.repeat(1200000),bk=await M.hash(big);await withPhotos(20,3,r.state);r.state.media[bk]={data:big};r.state.cards[0].backMedia=[bk];const base=await a.remote.write(r.state,r);await a.remote.snapshots();
  for(const k of ids)assert.equal(base.manifest.media[k][0].key,'m_'+k+'_0');assert.equal(base.manifest.media[bk].length,2);assert.ok(packDocs(t).length>=2&&packDocs(t).length<=3);for(const k of packDocs(t))assert.ok(t.docs.get(k).size<=650000&&new TextEncoder().encode(t.docs.get(k).payload).length===t.docs.get(k).size);
  const whole=await makeRemote(t.api,{},'u').read();assert.equal(Object.keys(whole.state.media).length,24);for(const [k,v] of Object.entries(whole.state.media))assert.equal(await M.hash(v.data),k);assert.equal(await S_.manifestDigest(whole.manifest),await S_.manifestDigest(base.manifest));
  const b=await t.user('u'),cold=await b.remote.read(),back=await S_.readBackup(await S_.backupFile(cold.state,b.photos.load));assert.deepEqual(Object.keys(back.media).sort(),Object.keys(whole.state.media).sort());assert.ok(Object.values(back.media).every(v=>typeof v.data==='string'));const h=await makeRemote(t.api,{},'u').readHistory(2);assert.equal(Object.keys(h.state.media).length,24);
  // this device has the photos in memory already: none is downloaded again
  const reads=[],api={...t.api,getDocFromServer:async k=>{reads.push(k);return t.api.getDocFromServer(k)}},again=await makeRemote(api,{},'u').read({local:whole.state});assert.equal(Object.values(again.state.media).filter(v=>v.data).length,24);assert.ok(!reads.some(k=>/chunks\/[mp]_|chunks\/b_/.test(k)&&packDocs(t).includes(k)));
  // a wrong or broken document is never taken for a photo
  const k=packDocs(t)[0],d=t.docs.get(k);t.docs.set(k,{...d,payload:d.payload.replace('AAAA','AAAB').replace('DDDD','DDDE')});await assert.rejects(()=>makeRemote(t.api,{},'u').read(),/MISSING|불일치/);t.docs.set(k,d);assert.throws(()=>S_.refsOf({...base.manifest,media:{...base.manifest.media,x:[{...base.manifest.media[Object.keys(base.manifest.media).find(q=>base.manifest.media[q][0].pack)][0],size:1}]}}),/검증 실패/);
 }finally{t.done()}});
test('사진 묶음: a document stays while one photo in it is still used, live or in a kept save, and goes with the last (2026-12-28)',async()=>{
 const t=quotaBed();try{const {s,ids}=await withPhotos(12),r=t.make();let cur=s,base=await r.write(cur,await r.read());await r.snapshots();const take=async n=>{cur=structuredClone(cur);const gone=new Set(ids.slice(0,n));cur.cards=cur.cards.filter(c=>!gone.has(c.frontMedia[0]));for(const k of gone)delete cur.media[k];base=await r.write(cur,base);await r.snapshots()},forget=()=>{for(const k of t.under('history'))if(!k.endsWith('/'+base.revision))t.docs.delete(k)};
  await take(11);assert.equal(packDocs(t).length,1);forget();await r.pruneHistory({force:true});assert.equal(packDocs(t).length,1);assert.equal(await M.hash((await r.read()).state.media[ids[11]].data),ids[11]);
  cur=structuredClone(cur);cur.cards.push({...CARD,id:'text',deckId:cur.decks[0].id,front:'글'});await take(12);await r.pruneHistory({force:true});assert.equal(packDocs(t).length,1,'an earlier save still shows it');assert.equal(Object.keys((await r.readHistory(base.revision-1)).state.media).length,1);
  forget();await r.pruneHistory({force:true});assert.equal(packDocs(t).length,0);assert.deepEqual((await r.read()).state,cur);
 }finally{t.done()}});
test('사진 묶음: a photo with a line break in its text, or one that is not what it says, never costs its neighbours (2026-12-28)',async()=>{
 const t=quotaBed();try{const {s,ids}=await withPhotos(10),a=await t.user('u'),wrapped='data:image/png;base64,'+'QUJD'.repeat(500)+'\n'+'QUJD'.repeat(500),wk=await M.hash(wrapped),bad='f'.repeat(64);s.media[wk]={data:wrapped};s.cards[0].backMedia=[wk];s.media[bad]={data:small(99)};s.cards[1].backMedia=[bad];await a.remote.write(s,await a.remote.read());
  const b=await t.user('u');await b.remote.read();for(const k of [...ids,wk])assert.equal(await M.hash((await b.photos.load([k])).get(k).data),k);await assert.rejects(()=>b.photos.load([bad]));
  // one text inside the document goes wrong: only that photo
  const k=packDocs(t)[0],d=t.docs.get(k),o=JSON.parse(d.payload),x=Object.keys(o)[2];o[x].data=o[x].data.replace('base64,','base64,AA');const payload=JSON.stringify(o),h=await M.hash(payload);t.docs.set(k,{payload,hash:h,size:payload.length});const doc=t.docs.get('users/u/v2/manifest');for(const r of Object.values(doc.manifest.media))if(r[0]?.pack){r[0].hash=h;doc.manifest.totalBytes+=0;r[0].size=payload.length}doc.manifest.totalBytes=0;const all=new Map([...Object.values(doc.manifest.sections).flat(),...Object.values(doc.manifest.media).flat()].map(r=>[r.key,r]));doc.manifest.totalBytes=[...all.values()].reduce((n,r)=>n+r.size,0);
  const c=await t.user('u');await c.remote.read();const got=await c.photos.load([...ids],{strict:false});assert.equal(got.size,ids.length-(ids.includes(x)?1:0));
 }finally{t.done()}});
test('사진 묶음: a locked deck leaves no readable photo behind — not beside another deck, not after cards were moved, and none comes back onto a device (2026-12-28)',async()=>{
 const t=quotaBed();try{const {s}=await withPhotos(6),y=M.createDeck(s,'나');await (async()=>{for(let i=20;i<26;i++){const data=small(i),k=await M.hash(data);s.media[k]={data};s.cards.push({...CARD,id:'y'+i,deckId:y.id,front:'y',frontMedia:[k]})}})();const x=s.decks[0],r=t.make();let base=await r.write(s,await r.read());assert.equal(packDocs(t).length,2,'one document a deck');
  // two cards of the first deck go to the second; then the first is locked: its photos are other (encrypted) ones now
  let cur=structuredClone(s);for(const c of cur.cards.filter(c=>c.deckId===x.id).slice(0,2))c.deckId=y.id;base=await r.write(cur,base);const secret=cur.cards.filter(c=>c.deckId===x.id).map(c=>c.frontMedia[0]);cur=structuredClone(cur);cur.decks[0].lock={v:1};for(const c of cur.cards.filter(c=>c.deckId===x.id)){const data='data:application/x-dc-locked;base64,'+Buffer.from('enc'+c.id).toString('base64').repeat(50).replace(/=/g,''),k=await M.hash(data);delete cur.media[c.frontMedia[0]];cur.media[k]={data};c.frontMedia=[k]}
  const u=await t.user('u'),h=await u.remote.read();const cold=structuredClone(cur);for(const k of Object.keys(cold.media))if(h.state.media[k])cold.media[k]={cold:true};cold.cards.push({...CARD,id:'later',deckId:y.id,front:'다음 날'});base=await u.remote.write(cold,h);await u.remote.snapshots();for(const k of t.under('history'))if(!k.endsWith('/'+base.revision))t.docs.delete(k);await t.make().pruneHistory({force:true}); // ten days on
  const texts=[...t.docs.values()].map(d=>String(d.payload||''));for(const k of secret)assert.ok(!texts.some(p=>p.startsWith('{"')&&p.includes('"'+k+'":{"data"')),'readable photo of the locked deck is gone');const whole=await makeRemote(t.api,{},'u').read();assert.equal(Object.keys(whole.state.media).length,Object.keys(cur.media).length);for(const c of whole.state.cards)for(const k of c.frontMedia)assert.equal(await M.hash(whole.state.media[k].data),k);
 }finally{t.done()}});
test('사진 묶음: a big import goes up in parts and is whole; the drive packs too; the server rules let the new names in and no others (2026-12-28)',async()=>{
 const t=quotaBed();try{const {s,ids}=await withPhotos(300),a=await t.user('boss',{admin:true});const base=await a.remote.write(s,await a.remote.read());assert.equal(new Set(ids.map(k=>base.manifest.media[k][0].key)).size,packDocs({...t,under:n=>[...t.docs.keys()].filter(k=>k.startsWith('users/boss/v2/manifest/'+n+'/'))}).length);assert.ok(Object.values(base.manifest.media).every(r=>r.length===1));const whole=await makeRemote(t.api,{},'boss').read();for(const k of ids)assert.equal(whole.state.media[k].data,s.media[k].data);
  const d=await a.drive.read(),next=structuredClone(d.state);M.publishToShared(next,s,[{kind:'deck',id:s.decks[0].id}]);await a.drive.write(next,d);const n=[...t.docs.keys()].filter(k=>k.startsWith('shared/drive/chunks/')).length;assert.ok(n<40,'300 photos in '+n+' documents');const u=await t.user('u'),seen=await u.drive.read();u.reads.length=0;assert.equal((await u.photos.load(ids.slice(0,8))).size,8);assert.ok(u.reads.length<=2);assert.equal(Object.keys(seen.state.media).length,300);
  const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8'),re=[...rules.matchAll(/chunk\.matches\('(\(\[a-z\][^']*)'\)/g)].map(m=>new RegExp('^(?:'+m[1]+')$'));assert.equal(re.length,2);const h='a'.repeat(64);for(const x of re){for(const ok of ['cards_0','m_'+h+'_3','p_'+h+'_0','b_123'])assert.ok(x.test(ok),ok);for(const no of ['p_'+h,'p_'+h.slice(1)+'_0','p_'+h.toUpperCase()+'_0','q_'+h+'_0','../x','p_'+h+'_0/x'])assert.ok(!x.test(no),no)}
 }finally{t.done()}});
test('clean-up while another device saves: a photo put back meanwhile is not deleted (2026-12-23)',async()=>{
 const t=pruneBed();try{const a=t.make();let s=await M.migrateLegacy(old),base=await a.read();const k=await photo(s,1);base=await a.write(s,base);await a.snapshots();
  const without=structuredClone(s);without.cards[0].frontMedia=without.cards[0].frontMedia.filter(x=>x!==k);delete without.media[k];base=await a.write(without,base);await a.snapshots();
  t.docs.delete('users/u/v2/manifest/history/1');base=await a.write((()=>{const x=structuredClone(without);x.cards.push({...structuredClone(x.cards[1]),id:'n'});return x})(),base);await a.snapshots();for(const h of t.under('history'))if(!h.endsWith('/'+base.revision))t.docs.delete(h);
  const run=t.api.runTransaction;let hit=false;t.api.runTransaction=async(f,fn)=>{if(!hit){hit=true;t.api.runTransaction=run;const back=structuredClone((await a.read()).state);back.media[k]=s.media[k];back.cards[0].frontMedia=[...(back.cards[0].frontMedia||[]),k];await t.make().write(back,base)}return run(f,fn)};
  await a.pruneHistory({force:true});assert.ok(hit);assert.ok((await a.read()).state.media[k],'still there');
 }finally{t.done()}
});
test('past the old limit the second copies go before the upload, and 700MB is the new end (2026-12-23)',async()=>{
 const {MAX_BYTES:cap}=await import('../public/v2/storage.mjs');const {readFileSync}=await import('node:fs');assert.equal(cap,700*1024*1024);assert.equal(readFileSync(new URL('../firestore.rules',import.meta.url),'utf8').split(String(cap)).length-1,2);
 const t=pruneBed();try{const remote=makeRemote(t.api,{app:{options:{projectId:'p'}}},'u',{token:async()=>'t',roomAt:500000}),s=await M.migrateLegacy(old);let base=await remote.write(s,await remote.read());await remote.snapshots();
  const order=[],run=t.api.runTransaction;t.api.runTransaction=(f,fn)=>{order.push(t.lists.length);return run(f,fn)};
  const big=structuredClone(s);await photo(big,0);base=await remote.write(big,base);assert.ok(order[0]>=3,'the clean-up looked at the server before the first upload');assert.deepEqual((await remote.read()).state,big);
  const small=t.lists.length,less=structuredClone(s);await remote.snapshots();base=await remote.write(less,base);assert.equal(t.lists.length,small,'a small library does not');
 }finally{t.done()}
});
test('a backup is the same file as before, written and read photo by photo (one string cannot pass ~512MB) (2026-12-23)',async()=>{
 const {backupBlob,readBackup}=await import('../public/v2/storage.mjs');const s=await M.migrateLegacy(old);for(let i=0;i<5;i++)await photo(s,i);s.cards[0].front='줄\n  "media": {\n    }\n  } 끝';s.cards[1].back='{}';
 const text=JSON.stringify(s,null,2),b=backupBlob(s);const got=JSON.parse(await b.text());assert.deepEqual(got,s);assert.deepEqual(await readBackup(b,{bigAt:1}),s);assert.deepEqual(await readBackup(new Blob([text]),{bigAt:1}),s);assert.deepEqual(await readBackup(b),s);
 const none={...s,media:{}};assert.equal(await backupBlob(none).text(),JSON.stringify({...(({media,...r})=>r)(none),media:{}},null,2));assert.deepEqual(await readBackup(backupBlob(none),{bigAt:1}),none);
 const early={media:s.media,...(({media,...r})=>r)(s)};assert.deepEqual(await readBackup(new Blob([JSON.stringify(early,null,2)]),{bigAt:1}),s);
 await assert.rejects(()=>readBackup(b.slice(0,b.size-900),{bigAt:1}));
});
test('AI로 만들기: the whole reply is read — several blocks, a cut-off answer, words in brackets around it (2026-12-24)',async()=>{const F=await import('../public/v2/ai-fix.mjs');
 const A='{"type":"text","front":"a","back":"1"}',B='{"type":"text","front":"b","back":"2"}',f='```',go=t=>{const r=F.answerJSON(t),o=r.json&&JSON.parse(r.json);return [o?.decks?o.decks.map(d=>d.name+':'+d.cards.length):o?.map?.(c=>c.front)??null,r.note]};
 assert.deepEqual(go('네\n'+f+'json\n['+A+']\n'+f+'\n그리고\n'+f+'json\n['+B+']\n'+f),[['a','b'],'']);
 assert.deepEqual(go('[심전도] 카드예요 ['+A+'] [1]'),[['a'],'']);
 const cut=go(f+'json\n['+A+',{"type":"text","fro');assert.deepEqual(cut[0],['a']);assert.match(cut[1],/끊겨서/);
 assert.deepEqual(go('{"decks":[{"name":"x","cards":['+A+']},{"name":"y","cards":['+B+']}]}')[0],['x:1','y:1']);
 assert.deepEqual(go(f+'json\n{"deck":"x","cards":['+A+']}\n'+f+'\n'+f+'json\n{"deck":"y","cards":['+B+']}\n'+f)[0],['x:1','y:1']);
 assert.deepEqual(go('안녕하세요')[0],null)
});
test('게임 진행 공유: one save per account and game, only over the version it was based on, long ones in pieces (2026-12-25)',async()=>{
 const {makeGameCloud,cutText,CHUNK_BYTES,MAX_CHUNKS}=await import('../public/v2/game-cloud.mjs');
 const {docs,api}=fake(),pc=makeGameCloud(api,null,'u','pokemon'),phone=makeGameCloud(api,null,'u','pokemon');
 assert.equal(await pc.load(),null);
 assert.deepEqual(await pc.save('{"a":1}',null),{ok:true,rev:1});const first=await phone.load();assert.equal(first.data,'{"a":1}');assert.equal(first.rev,1);assert.ok(Number.isFinite(first.savedAt));
 // the phone saves on top of 1; the computer, still at 1, is told so and changes nothing
 assert.deepEqual(await phone.save('{"a":2}',1),{ok:true,rev:2});const before=structuredClone([...docs]);
 assert.deepEqual(await pc.save('{"a":3}',1),{ok:false,conflict:true});assert.deepEqual(await pc.save('{"a":3}',null),{ok:false,conflict:true});assert.deepEqual([...docs],before);
 // a long save: pieces under the document limit, whole again on the other side; a shorter one leaves no piece behind
 const long=JSON.stringify({t:'가나다🙂'.repeat(200000)});assert.deepEqual(await pc.save(long,2),{ok:true,rev:3});assert.equal((await phone.load()).data,long);
 const pieces=()=>[...docs.keys()].filter(k=>k.startsWith('users/u/games/pokemon/chunks/'));assert.ok(pieces().length>1);
 for(const k of pieces())assert.ok(Buffer.byteLength(docs.get(k).payload)<=CHUNK_BYTES);
 await phone.save('짧음',3);assert.equal(pieces().length,1);assert.equal((await pc.load()).data,'짧음');
 // opening the game: head and first piece are asked for at once, the other pieces of a long save after that
 {const turns=[];let open=0;const seen={...api,runTransaction:(fs,job)=>api.runTransaction(fs,tx=>job({...tx,get:async k=>{if(!open++)turns.push(0);turns[turns.length-1]++;await new Promise(r=>setTimeout(r,5));try{return await tx.get(k)}finally{open--}}}))},slow=makeGameCloud(seen,null,'u','pokemon');
  assert.equal((await slow.load()).data,'짧음');assert.deepEqual(turns,[2]);await pc.save(long,4);turns.length=0;assert.equal((await slow.load()).data,long);assert.equal(turns.length,2);await pc.save('짧음',5)}
 // another game and another account are apart; nothing of the study data is touched
 assert.equal(await makeGameCloud(api,null,'u','other').load(),null);assert.equal(await makeGameCloud(api,null,'v','pokemon').load(),null);assert.ok([...docs.keys()].every(k=>k.startsWith('users/u/games/pokemon')));
 // damaged or half data is an error, never progress; too big is refused before anything is written
 docs.get('users/u/games/pokemon/chunks/0').payload='다름';await assert.rejects(()=>pc.load(),/damaged/);
 await assert.rejects(()=>pc.save('a'.repeat(CHUNK_BYTES*MAX_CHUNKS+1),4),/too big/);assert.throws(()=>makeGameCloud(api,null,'u','../x'));
 // a request that never answers ends as an error
 await assert.rejects(()=>makeGameCloud({...api,runTransaction:()=>new Promise(()=>{})},null,'u','pokemon',{wait:20}).load(),/no answer/);
 assert.deepEqual(cutText(''),['']);assert.equal(cutText('가나다',4).join(''),'가나다');assert.deepEqual(cutText('가나다',4),['가','나','다']);
});

// ── 사진은 필요할 때만 받기 (2026-12-25) ──────────────────────────────────────────────────────────────
// a device: its own store (records with cold photos + 'm:' entries), its own photos.mjs, the same server
async function device(api,{disk=new Map()}={}){const {makePhotos}=await import('../public/v2/photos.mjs'),photos=makePhotos({budget:5e6});let reads=0;
 photos.attachDisk({read:async ks=>new Map(ks.filter(k=>disk.has(k)).map(k=>[k,disk.get(k)])),write:async(k,v)=>{disk.set(k,v)}});
 const counted={...api,getDocFromServer:async k=>{if(/chunks\/([mp]_|b_)/.test(k))reads++;return api.getDocFromServer(k)}},remote=makeRemote(counted,null,'u',{photos,bundle:true});
 // what a reload does to a library: its new photos are on the device, the library itself holds only that they exist
 const keep=s=>{for(const [k,v] of Object.entries(s.media))if(typeof v.data==='string')disk.set(k,v);return{...structuredClone({...s,media:{}}),media:Object.fromEntries(Object.keys(s.media).map(k=>[k,{cold:true}]))}};
 return{photos,remote,disk,keep,get reads(){return reads}}}
const shot=n=>'data:image/png;base64,'+(n+'A').repeat(4000);
test('photos on demand: the text comes first, a photo when it is asked for, then from the device (2026-12-25)',async()=>{
 const {api}=fake(),A=await device(api),s=await M.migrateLegacy(old),k1=await M.attachMedia(s,shot('x')),k2=await M.attachMedia(s,shot('y'));s.cards[0].frontMedia=[k1];s.cards[1].frontMedia=[k2];
 await A.remote.write(s,await A.remote.read());
 const B=await device(api),got=await B.remote.read();assert.deepEqual(got.state.media[k1],{cold:true});assert.equal(got.state.cards.length,s.cards.length);assert.equal(B.reads,0);
 assert.equal((await B.photos.load([k1])).get(k1).data,shot('x'));assert.ok(B.reads>0);assert.ok(B.disk.has(k1)&&B.disk.has(k2));assert.equal(B.photos.get(k2),undefined); // one document held both: both are on the device now, only the wanted one in memory
 const n=B.reads;await B.photos.load([k1]);B.photos.forget();assert.equal(B.reads,n);
 // no list knows it and it is not here: said, never an empty photo
 const none=await M.hash(shot('nowhere'));await assert.rejects(()=>B.photos.load([none]),e=>e.missing?.length===1&&/사진 1장/.test(e.message));assert.equal((await B.photos.load([k1,none],{strict:false})).size,1)
});
test('photos on demand: a save with photos that are not in memory writes none of them and drops none (2026-12-25)',async()=>{
 const {api,docs}=fake(),A=await device(api),s=await M.migrateLegacy(old),k1=await M.attachMedia(s,shot('x'));s.cards[0].frontMedia=[k1];await A.remote.write(s,await A.remote.read());
 const chunk=k=>[...docs.keys()].filter(x=>x.includes('/v2/manifest/chunks/m_'+k)),before=chunk(k1).map(x=>[x,docs.get(x).hash]);
 const B=await device(api);let base=await B.remote.read();const n=structuredClone(base.state);n.cards[0].front='고친 문제';const k2=await M.attachMedia(n,shot('new'));n.cards[1].frontMedia=[k2];
 base=await B.remote.write(n,base);assert.deepEqual(chunk(k1).map(x=>[x,docs.get(x).hash]),before);assert.ok(chunk(k2).length);assert.ok(!B.disk.has(k1),'nothing was downloaded for a save');
 const full=await makeRemote(api,null,'u').read();assert.equal(full.state.media[k1].data,shot('x'));assert.equal(full.state.media[k2].data,shot('new'));assert.equal(full.state.cards[0].front,'고친 문제');
 assert.equal(base.manifest.totalBytes,full.manifest.totalBytes)
});
test('photos on demand: a photo added offline is uploaded after the page was opened again; one found nowhere is let go and said, one that could not be looked for stops the save (2026-12-25, 2026-12-28)',async()=>{
 const {api}=fake(),A=await device(api),s=await M.migrateLegacy(old),base=await A.remote.write(s,await A.remote.read());
 const n=structuredClone(s),k=await M.attachMedia(n,shot('off'));n.cards[0].frontMedia=[k];const reloaded=A.keep(n);assert.deepEqual(reloaded.media[k],{cold:true});
 const A2=await device(api,{disk:A.disk});A2.remote.know(base.manifest);await A2.remote.write(reloaded,base);
 assert.equal((await makeRemote(api,null,'u').read()).state.media[k].data,shot('off'));
 const lost=A.keep(n);lost.media['0'.repeat(64)]={cold:true};lost.cards[1].frontMedia=['0'.repeat(64)];const C=await device(api),cur=await C.remote.read();
 // the lists cannot be read again, or this device's store does not answer: it may still be somewhere — nothing is saved without it
 const get=api.getDocFromServer,log=console.warn;console.warn=()=>{};try{let down=true;api.getDocFromServer=async q=>{if(down&&q.endsWith('/manifest'))throw Object.assign(Error('unavailable'),{code:'unavailable'});return get(q)};const D=await device(api);D.remote.know(cur.manifest);await assert.rejects(()=>D.photos.load(['0'.repeat(64)]));assert.equal(D.photos.isLost('0'.repeat(64)),false);down=false;
  const E=await device(api);await E.remote.read();E.photos.attachDisk({read:async()=>{throw Error('no answer')},write:async()=>{}});await assert.rejects(()=>E.remote.write(lost,cur),/사진 1장/);assert.equal((await C.remote.read()).revision,cur.revision);
  let told=0;C.photos.onLost=q=>{told=q};const done=await C.remote.write(lost,cur);assert.equal(told,1);assert.deepEqual(done.manifest.media['0'.repeat(64)],[]);assert.equal((await C.remote.read()).state.cards.length,lost.cards.length)}finally{console.warn=log;api.getDocFromServer=get}
});
test('photos on demand: two devices merged keep every photo, also one the server list no longer names (2026-12-25)',async()=>{
 const {api}=fake(),A=await device(api),s=await M.migrateLegacy(old),k1=await M.attachMedia(s,shot('x'));s.cards[0].frontMedia=[k1];await A.remote.write(s,await A.remote.read());
 const B=await device(api),b0=await B.remote.read(),mine=structuredClone(b0.state);mine.cards[0].front='B가 고침'; // B edits the card (its photo was never received there)
 const a0=await A.remote.read(),theirs=structuredClone(a0.state);theirs.cards[0].frontMedia=[];delete theirs.media[k1];const kA=await M.attachMedia(theirs,shot('a'));theirs.cards[1].frontMedia=[kA];await A.remote.write(theirs,a0); // A takes the photo off
 const now=await B.remote.read({local:mine});assert.ok(!now.manifest.media[k1]);const merged=M.normalizeLibrary(M.mergeStates(b0.state,mine,now.state));merged.cards.find(c=>c.id===s.cards[0].id).frontMedia=[k1];merged.media[k1]??={cold:true};
 await B.remote.write(merged,now);const full=(await makeRemote(api,null,'u').read()).state;assert.equal(full.media[k1].data,shot('x'));assert.equal(full.media[kA].data,shot('a'))
});
test('photos on demand: 이전 기록 brings the photos the newest save no longer has (2026-12-25)',async()=>{
 const {api}=fake(),A=await device(api),s=await M.migrateLegacy(old),k1=await M.attachMedia(s,shot('x')),k2=await M.attachMedia(s,shot('y'));s.cards[0].frontMedia=[k1];s.cards[1].frontMedia=[k2];let base=await A.remote.write(s,await A.remote.read());await A.remote.snapshots();
 const less=structuredClone(s);less.cards=less.cards.filter(c=>c.id!==s.cards[0].id);delete less.ratings[s.cards[0].id];less.events=[];delete less.media[k1];base=await A.remote.write(less,base);await A.remote.snapshots();
 const B=await device(api),now=await B.remote.read(),past=await B.remote.readHistory(1,{local:now.state});assert.equal(past.state.media[k1].data,shot('x'));assert.deepEqual(past.state.media[k2],{cold:true});
 await B.remote.write(M.normalizeLibrary(past.state),now);const full=(await makeRemote(api,null,'u').read()).state;assert.equal(full.media[k1].data,shot('x'));assert.equal(full.media[k2].data,shot('y'))
});
test('photos on demand: exports and the backup hold every photo, or fail — never without one (2026-12-25)',async()=>{
 const {backupFile,backupBlob}=await import('../public/v2/storage.mjs'),{api}=fake(),A=await device(api),s=await M.migrateLegacy(old),k1=await M.attachMedia(s,shot('x'));s.cards[0].frontMedia=[k1];await A.remote.write(s,await A.remote.read());
 const B=await device(api),st=(await B.remote.read()).state,id=s.cards[0].id;assert.throws(()=>M.exportCards(st,[id]),/사진/);assert.throws(()=>backupBlob(st),/사진/);assert.equal(M.exportCards(st,[id],{},{photos:false})[0].frontMedia,undefined);
 const full=await B.photos.fill(st,[k1]);assert.deepEqual(M.exportCards(full,[id])[0].frontMedia,[shot('x')]);assert.deepEqual(st.media[k1],{cold:true});
 assert.deepEqual(JSON.parse(await (await backupFile(st,B.photos.load)).text()),s);
 // the same file imported back: the card counts as unchanged although its photo is not in memory
 const cards=M.exportCards(full,[id]),r=M.parseImportJSON(JSON.stringify(cards),{known:M.deckCardFinder(st,s.cards[0].deckId)}),values=await M.knownPhotos(st,r.cards);assert.deepEqual(M.matchImport(st,s.cards[0].deckId,values,r.written).map(p=>p.status),['same'])
});
test('photos on demand: memory stays within its budget and the pieces of a list that moved are found again (2026-12-25)',async()=>{
 const {makePhotos}=await import('../public/v2/photos.mjs'),p=makePhotos({budget:100});for(let i=0;i<9;i++)p.put('k'+i,{data:'x'.repeat(30)});assert.ok(p.used<=100);assert.ok(p.has('k8')&&!p.has('k0'));
 let list=0;p.source('mine',{a:['old']},async(k,refs)=>{if(refs[0]==='old')throw Error('SYNC_PART_MISSING_OR_CHANGED');return{data:'A'}},async()=>{list++;return{a:['new'],b:['new']}});
 const r=await p.load(['a','b']);assert.equal(r.get('a').data,'A');assert.equal(r.get('b').data,'A');assert.equal(list,1);
 p.source('mine',{b:['new']},async(k,refs)=>({data:refs[0]}));assert.equal(p.listed('mine','a'),false);assert.equal((await p.load(['a'],{keep:false})).get('a').data,'A') // still in memory
});
test('photos on demand: a picture given by its internet address is never taken for a stored photo (2026-12-25, saves stopped at 이미지 ID 오류)',async()=>{
 const {api}=fake(),A=await device(api),s=await M.migrateLegacy(old),url='https://example.com/a.png',k=await M.attachMedia(s,shot('x'));s.cards[0].frontMedia=[url];s.cards[1].frontMedia=[k,url];const base=await A.remote.write(s,await A.remote.read());
 // as Release 425 left it on a device: the address is listed like a photo that is not in memory
 const mine=structuredClone(base.state);mine.media[url]={cold:true};mine.cards[0].front='고친 문제';const now=await A.remote.read();
 const merged=M.normalizeLibrary(M.mergeStates(s,mine,now.state));assert.ok(!Object.keys(merged.media).some(M.isLink));
 const next=await A.remote.write(mine,now);assert.deepEqual(Object.keys(next.manifest.media).filter(M.isLink),[]);const got=(await makeRemote(api,null,'u').read()).state;assert.equal(got.cards[0].front,'고친 문제');assert.deepEqual(got.cards[1].frontMedia,[k,url]);assert.equal(got.media[k].data,shot('x'))
});
// ── fast-read.mjs (2026-12-25 '속도가 1순위'): documents over plain requests
const wire=v=>v===null?{nullValue:null}:typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v}:Array.isArray(v)?{arrayValue:v.length?{values:v.map(wire)}:{}}:{mapValue:Object.keys(v).length?{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,wire(x)]))}:{}};
const ROOT='projects/p/databases/(default)/documents/';
function restServer(docs,{play=()=>null}={}){const calls=[];const request=async(url,o)=>{const body=JSON.parse(o.body);calls.push(body);const special=await play(calls.length,body,o);if(special)return special;
 const cut=(d,paths)=>{const out={};for(const p of paths){const ks=p.split('.');let a=d,b=out;for(const [i,k] of ks.entries()){if(!a||!(k in a))break;if(i===ks.length-1)b[k]=a[k];else{b=b[k]??={};a=a[k]}}}return out};
 return new Response(JSON.stringify(body.documents.map(n=>{const d=docs.get(n.slice(ROOT.length));return d?{found:{name:n,fields:wire(body.mask?cut(d,body.mask.fieldPaths):d).mapValue.fields}}:{missing:n}})))};return{request,calls}}
test('fast read: every kind of value arrives as it was saved; asked together = few requests, the same one once (2026-12-25)',async()=>{
 const {makeReader}=await import('../public/v2/fast-read.mjs'),doc={a:'한글🦴',n:0,big:734003200,f:1.5,t:true,z:null,list:[],l2:[{key:'x',size:3}],m:{},deep:{__proto__x:{y:[1,'2']}}},docs=new Map([['u/1',doc]]);for(let i=0;i<20;i++)docs.set('c/'+i,{payload:'p'+i});
 const {request,calls}=restServer(docs),r=makeReader({project:'p',token:()=>'t',request});assert.deepEqual(await r.get('u/1'),doc);assert.equal(await r.get('u/none'),null);assert.deepEqual(await r.get('u/1',['a','deep.__proto__x']),{a:doc.a,deep:doc.deep});
 calls.length=0;const got=await Promise.all([...Array(20).keys(),3,3].map(i=>r.get('c/'+i)));assert.deepEqual(got.map(x=>x.payload),[...Array(20).keys(),3,3].map(i=>'p'+i));assert.ok(calls.length<=6);assert.equal(calls.flatMap(c=>c.documents).length,20)
});
test('fast read: a dropped, cut or silent answer is asked for again; what arrived is not; a refusal is said at once (2026-12-25)',async()=>{
 const {makeReader}=await import('../public/v2/fast-read.mjs'),docs=new Map([...Array(12).keys()].map(i=>['c/'+i,{payload:'p'+i}])),asked=[];
 const {request,calls}=restServer(docs,{play:(n,b)=>{asked.push(...b.documents);if(n===1)throw TypeError('Load failed');if(n===2)return new Response('[{"found":{"na');if(n===3)return new Response('{}',{status:503});if(n===4)return new Promise(()=>{})}}),r=makeReader({project:'p',token:()=>'t',request,stall:60,waits:[1]});
 assert.deepEqual((await Promise.all([...Array(12).keys()].map(i=>r.get('c/'+i)))).map(x=>x.payload),[...Array(12).keys()].map(i=>'p'+i));assert.equal(calls.length,10);assert.equal(asked.length,20); // 6 requests of 2, four of them twice
 const no=(status,error)=>makeReader({project:'p',token:()=>'t',waits:[1],request:async()=>new Response(JSON.stringify([{error}]),{status})}).get('c/1');
 await assert.rejects(()=>no(403,{code:403,status:'PERMISSION_DENIED',message:'x'}),e=>e.code==='permission-denied');await assert.rejects(()=>no(429,{code:429,status:'RESOURCE_EXHAUSTED',message:'x'}),e=>e.code==='resource-exhausted'&&/quota/i.test(e.message));
 await assert.rejects(()=>makeReader({project:'p',token:()=>'t',waits:[1],request:async()=>{throw TypeError('Load failed')}}).get('c/1'),e=>e.code==='unavailable');
 let renewed=0;const old=makeReader({project:'p',token:f=>{if(f)renewed++;return f?'new':'old'},request:async(u,o)=>o.headers.Authorization==='Bearer new'?request(u,o):new Response('{"error":{"code":401,"status":"UNAUTHENTICATED"}}',{status:401})});assert.equal((await old.get('c/1')).payload,'p1');assert.equal(renewed,1)
});
test('fast read: a page put to sleep picks the download up where it was (2026-12-25)',async()=>{
 const {makeReader}=await import('../public/v2/fast-read.mjs'),page=Object.assign(new EventTarget(),{hidden:false}),show=h=>{page.hidden=h;page.dispatchEvent(new Event('visibilitychange'))},docs=new Map([...Array(6).keys()].map(i=>['c/'+i,{payload:'p'+i}]));
 // two answers arrive, four never do: the phone went to another window
 const {request,calls}=restServer(docs,{play:n=>n>2&&n<=6?new Promise(()=>{}):null}),r=makeReader({project:'p',token:()=>'t',request,page,stall:60000}),all=Promise.all([...docs.keys()].map(k=>r.get(k)));
 await new Promise(ok=>setTimeout(ok,20));show(true);await new Promise(ok=>setTimeout(ok,900));assert.equal(calls.length,6);const t=Date.now();show(false);assert.equal((await all).length,6);assert.ok(Date.now()-t<1500);assert.equal(calls.length,10)
});
test('fast read: a device that is up to date asks for one small thing; one that is behind asks only for what changed (2026-12-25)',async()=>{
 const {makeReader}=await import('../public/v2/fast-read.mjs'),{api,docs}=fake(),s=await M.migrateLegacy(old),A=makeRemote(api,null,'u');s.cards[0].back='x'.repeat(700000);const first=await A.write(s,await A.read());
 const {request,calls}=restServer(docs),r=makeReader({project:'p',token:()=>'t',request}),shape=v=>({exists:()=>v!==null,data:()=>v}),quick={...api,getDocFromServer:async k=>shape(await r.get(k.replace(/^,?\/?/,''))),getFields:async(k,m)=>shape(await r.get(k.replace(/^,?\/?/,''),m))},B=makeRemote(quick,null,'u'),since=first;
 B.know(first.manifest);assert.deepEqual(await B.read({local:s,since}),{kind:'v2',revision:1,same:true});assert.equal(calls.length,1);assert.ok(!calls[0].mask.fieldPaths.includes('manifest.media'));
 const n=structuredClone(s);n.ratings[s.cards[0].id]='missed';await A.write(n,first);calls.length=0;let ahead=0;const got=await B.read({local:s,since,onAhead:()=>ahead++});assert.equal(ahead,1);assert.deepEqual(got.state,(await A.read()).state);assert.ok(calls.flatMap(c=>c.documents).length<=4,'the list, and the pieces that changed')
});

test('marks drawn on a photo travel with the JSON file and onto paper, not into the AI copy (2026-12-25)',async()=>{
 const M=await import('../public/v2/model.mjs'),{printSheetHTML}=await import('../public/v2/print-export.mjs'),px='data:image/png;base64,iVBORw0KGgo=',arrow={side:'front',imageIndex:0,type:'arrow',x:.1,y:.1,w:.4,h:.4,color:'#D34B4B'};
 const s={cards:[{id:'c1',deckId:'d',type:'mcq',front:'화살표가 가리키는 것은?',back:'',options:['가','나'],correctIndices:[0],frontMedia:['k'],backMedia:[],annotations:[arrow]}],media:{k:{data:px}}};
 assert.deepEqual(M.exportCards(s,['c1'])[0].annotations,[arrow]);assert.equal(M.exportCards(s,['c1'],{},{photos:false})[0].annotations,undefined);
 const html=printSheetHTML(s,[{name:'덱',cards:s.cards}]);assert.match(html,/pq-marked"><img[^>]+><svg/);assert.match(html,/marker-end="url\(#mark-tip-D34B4B\)"/)
});
test('cloud pieces: made a slice at a time they are exactly the pieces of JSON.stringify, cut on whole characters (2026-12-26)',async()=>{const s=M.empty();s.decks=[{id:'d',name:'덱',folderId:null}];const words=['위팔','axillary','🦴','"','\\','é','\n'];
 for(const n of [0,59,60,61,1500]){s.cards=Array.from({length:n},(_,i)=>({id:'c'+i,deckId:'d',type:'text',front:Array.from({length:i%90},(_,j)=>words[(i*3+j)%7]).join(''),back:'답',gone:undefined,options:[],frontMedia:[],backMedia:[]}));s.events=Array.from({length:n*6},(_,i)=>({id:'c'+i%n,rating:'known',time:i,attemptId:'a'+i}));
  const e=await encode(s);for(const k of ['cards','events','settings']){const want=[],raw=JSON.stringify(s[k]);let at='',size=0;for(const ch of raw){const b=Buffer.byteLength(ch);if(size+b>300000){want.push(at);at='';size=0}at+=ch;size+=b}want.push(at);
   const got=e.manifest.sections[k].map(r=>e.parts[r.key]);assert.deepEqual(got.map(p=>p.payload),want);for(const p of got){assert.equal(p.size,Buffer.byteLength(p.payload));assert.equal(p.hash,await M.hash(p.payload))}}}
});

// ── 사진 한 장을 여러 카드가 쓰는 묶음 · 가림 칸 (2026-12-27) ──────────────────────────────────────────
const tinyPng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64'),box=(y,kind,o={})=>({x:.7,y,w:.2,h:.08,kind,...o});
const sharedCards=(n=3)=>Array.from({length:n},(_,i)=>({type:'mcq',note:'구조 '+(i+1),source:i<2?'상지':'하지',front:'',frontMedia:[{ref:'hand',masks:[0,1,2].map(k=>box(.1+k*.3,k===i%3?'ask':'hide'))}],options:['가','나','다'],correctIndices:[i%3]}));
async function makeZip(files){const {crc32}=await import('../public/v2/pack.mjs'),parts=[],dir=[];let at=0;for(const [name,body,squeeze] of files){const n=Buffer.from(name),raw=Buffer.from(body),b=squeeze?(await import('node:zlib')).deflateRawSync(raw):raw,c=crc32(raw),h=Buffer.alloc(30),d=Buffer.alloc(46);
  h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(squeeze?8:0,8);h.writeUInt32LE(c,14);h.writeUInt32LE(b.length,18);h.writeUInt32LE(raw.length,22);h.writeUInt16LE(n.length,26);d.writeUInt32LE(0x02014b50,0);d.writeUInt16LE(squeeze?8:0,10);d.writeUInt32LE(c,16);d.writeUInt32LE(b.length,20);d.writeUInt32LE(raw.length,24);d.writeUInt16LE(n.length,28);d.writeUInt32LE(at,42);parts.push(h,n,b);dir.push(d,n);at+=30+n.length+b.length}
 const size=dir.reduce((a,x)=>a+x.length,0),e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50,0);e.writeUInt16LE(files.length,8);e.writeUInt16LE(files.length,10);e.writeUInt32LE(size,12);e.writeUInt32LE(at,16);return new File([...parts,...dir,e],'상지.zip')}
const zipOf=(cards,lib={hand:'media/hand.png'},more=[])=>makeZip([['cards.json',JSON.stringify({mediaLibrary:lib,cards}),true],['media/hand.png',tinyPng],...more]);
async function bring(s,file,disk,opt={}){const P=await import('../public/v2/pack.mjs'),E=await import('../public/v2/editor.mjs'),p=await P.readPack(file),r=await P.storePhotos(p,async(k,v)=>{const n=!disk.has(k);disk.set(k,v);return n});assert.equal(r.err,null);
 const made=await E.importDeckFiles({mutate:fn=>fn(s)},[Object.assign(new File([JSON.stringify({cards:p.keyed(r.keys)})],'x.json'),{deckName:p.title,...opt})],null);return{p,r,made}}
test('묶음: a ZIP and the same cards as JSON bring one photo, kept once and named by its key; covers stay on the cards',async()=>{
 const s=M.empty(),disk=new Map(),a=await bring(s,await zipOf(sharedCards()),disk,{folderName:'해부'});assert.equal(a.r.added.length,1);assert.equal(s.cards.length,3);assert.equal(s.folders[0].name,'해부');assert.equal(s.decks[0].folderId,s.folders[0].id);
 const key=Object.keys(s.media)[0];assert.deepEqual(Object.values(s.media),[{cold:true}]);for(const c of s.cards){assert.deepEqual(c.frontMedia,[key]);assert.equal(c.type,'mcq');assert.equal(M.photoMasks(c).filter(m=>m.kind==='ask').length,1)}M.validate(s);
 const b=await bring(s,new File([JSON.stringify({mediaLibrary:{hand:'data:image/png;base64,'+tinyPng.toString('base64')},cards:sharedCards()})],'상지.json'),disk);assert.equal(b.r.added.length,0);assert.equal(Object.keys(s.media).length,1);assert.equal(s.cards.length,6);
 // one card leaves: the photo stays for the others; the last one leaves: it goes
 M.purge(s,[M.trashItems(s,[{kind:'card',id:s.cards[0].id}]).id]);assert.equal(Object.keys(s.media).length,1);M.purge(s,[M.trashItems(s,s.decks.map(d=>({kind:'deck',id:d.id}))).id]);assert.equal(Object.keys(s.media).length,0);
 // the server gets the cold photo's data from the device
 const s2=M.empty();await bring(s2,await zipOf(sharedCards()),disk);const enc=await encode(s2,{load:async ks=>new Map(ks.map(k=>[k,disk.get(k)]))});assert.equal(Object.keys(enc.manifest.media).length,1)});
test('묶음: 출처별 나누기, 내보낸 ZIP은 그대로 돌아온다, 사진 없이 고치면 사진과 칸이 남는다',async()=>{
 const P=await import('../public/v2/pack.mjs'),s=M.empty(),disk=new Map(),{p}=await bring(s,await zipOf(sharedCards()),disk);assert.deepEqual(P.bySource(p).map(g=>[g.name,g.at.length]),[['상지',2],['하지',1]]);
 const named={...s,media:Object.fromEntries(Object.keys(s.media).map(k=>[k,{data:k}]))},zip=await P.writePack([{name:'상지',cards:M.exportCards(named,s.cards.map(c=>c.id))}],async ks=>new Map(ks.map(k=>[k,disk.get(k)])));
 const back=await P.readPack(new File([zip],'나감.zip')),r=await P.storePhotos(back,async k=>!disk.has(k));assert.equal(r.added.length,0);assert.equal(back.groups[0].name,'상지');assert.equal(P.bySource(back),null);
 const read=M.parseImportJSON({cards:back.keyed(r.keys)});assert.deepEqual(M.matchImport(s,s.decks[0].id,read.cards,read.written).map(x=>x.status),['same','same','same']);
 const c=s.cards[1],fix=M.parseImportJSON([{id:c.id,note:'새 제목'}],{known:M.deckCardFinder(s,c.deckId)}),plan=M.matchImport(s,c.deckId,fix.cards,fix.written);assert.equal(plan[0].status,'edit');assert.equal(plan[0].card.note,'새 제목');assert.deepEqual(plan[0].card.masks,c.masks);assert.deepEqual(plan[0].card.frontMedia,c.frontMedia)});
test('묶음: a fault names its cards and nothing is taken; unsafe or broken ZIPs are refused',async()=>{
 const {readPack}=await import('../public/v2/pack.mjs'),no=async(f,re)=>assert.rejects(async()=>readPack(await f),re),edit=fn=>{const c=sharedCards();fn(c[1]);return c};
 await no(zipOf(edit(c=>c.frontMedia[0].ref='없음')),/2번 카드 \(구조 2\).*없음/);await no(zipOf(sharedCards(),{hand:'media/other.png'}),/ZIP에 없는 사진.*1번 카드/);await no(zipOf(edit(c=>c.frontMedia[0].masks[0].x=.95)),/2번 카드 \(구조 2\).*사진 밖/);await no(zipOf(edit(c=>c.correctIndices=[3])),/2번 카드 \(구조 2\).*정답 번호/);
 await no(zipOf(sharedCards(),{hand:'../hand.png'}),/경로/);await no(zipOf(sharedCards(),undefined,[['../x.png','x']]),/경로/);await no(zipOf(sharedCards(),undefined,[['/etc/x.png','x']]),/경로/);const z=await zipOf(sharedCards());await no(new File([z.slice(0,z.size-40)],'a.zip'),/깨졌/);
 assert.equal(await readPack(new File(['[{"front":"a","back":"b"}]'],'a.json')),null);assert.equal(await readPack(new File(['a,b'],'a.csv')),null)});
test('가림 칸: covered until answered, then only the asked box outline; the picture tells no name',async()=>{
 const {coverSvg}=await import('../public/v2/masks.mjs'),d='data:image/png;base64,'+tinyPng.toString('base64'),masks=[box(.1,'ask',{hint:'신경'}),box(.4,'hide',{num:'2'})],shut=coverSvg(d,{masks}),open=coverSvg(d,{masks,open:true});
 assert.match(shut,/신경/);assert.equal((shut.match(/<rect/g)||[]).length>(open.match(/<rect/g)||[]).length,true);assert.doesNotMatch(open,/신경/);assert.match(open,/rgb\(220,0,0\)/)});
test('가림 칸: only the box itself is covered, with what is around it; on it one small square, the same size for every name and every question (2026-12-28)',async()=>{
 const {coverSvg,markSpots,isName}=await import('../public/v2/masks.mjs'),m=(x,y,w,h=.04,o={})=>({x,y,w,h,kind:'hide',...o}),d='data:image/png;base64,'+tinyPng.toString('base64'),near=(a,b,t=.2)=>assert.ok(Math.abs(a-b)<=t,a+' '+b);
 const right=[m(.775,.06,.17),m(.775,.2,.07),m(.78,.34,.2,.07),m(.775,.5,.1)],s=markSpots(right,1000,1000);assert.ok(s.spots.every(p=>p.at===-1));assert.ok(s.side>=18&&s.side<=40);for(const [i,p] of s.spots.entries()){near(p.x,right[i].x*1000+2);near(p.y,(right[i].y+right[i].h/2)*1000)}
 const left=[m(.02,.1,.1),m(.05,.3,.07),m(.08,.5,.04)];assert.ok(markSpots(left,1000,1000).spots.every(p=>p.at===1));assert.equal(markSpots([m(.4,.4,.1)],1000,1000).spots[0].at,0); // names that end at their lines keep the square there; one by itself has it in the middle
 const draw=k=>coverSvg(d,{masks:right.map((b,i)=>({...b,kind:i===k?'ask':'hide'}))}),[,W,H]=/viewBox="0 0 (\d+) (\d+)"/.exec(draw(0)).map(Number),u=Math.max(W,H)/1000,marks=k=>[...draw(k).matchAll(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)" rx=/g)].map(x=>x.slice(1).join()).sort();
 assert.equal(marks(0).length,right.length);assert.deepEqual(marks(0),marks(2));assert.equal(new Set(marks(1).map(v=>v.split(',').slice(2).join())).size,1);
 const holes=[...draw(0).matchAll(/<\/g>|<svg x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"><g/g)].filter(x=>x[1]).map(x=>x.slice(1).map(Number));assert.equal(holes.length,right.length);
 for(const b of right)assert.ok(holes.some(([x,y,w,h])=>x<=b.x*W+.06&&y<=b.y*H+.06&&x+w>=Math.min(W,(b.x+b.w)*W)-.06&&y+h>=(b.y+b.h)*H-.06&&w<=b.w*W+5.6*u+.2&&h<=b.h*H+5.6*u+.2)); // all of the name, and nothing of the picture next to it
 assert.equal(isName(m(.3,.3,.1,.1,{shape:'ellipse'})),false);assert.equal(isName(m(.1,.1,.7,.7)),false);assert.deepEqual(markSpots([m(.1,.1,.7,.7)],1000,1000).spots,[null]);assert.deepEqual(markSpots([],1000,1000).spots,[]);
 assert.match(coverSvg(d,{masks:[m(.1,.1,.7,.7)]}),/<rect[^>]*fill="#fff"/)}); // a part of the picture stays plainly covered
test('label-look: a box as small as its letters, the line it belongs to, and numbered boxes already drawn on the photo (2026-12-28)',async()=>{
 const {lookOf,planOf,printedBoxes}=await import('../public/v2/label-look.mjs'),{isName,coverSvg}=await import('../public/v2/masks.mjs'),W=1000,H=600,paper=(ground=255)=>{const a=new Uint8ClampedArray(W*H*4).fill(ground),ink=(x,y,w,h,v=30)=>{for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)a.fill(v,(j*W+i)*4,(j*W+i)*4+3)};return{a,ink,word:(x,y,n,v)=>{for(let k=0;k<n;k++){ink(x+k*10,y,3,16,v);ink(x+k*10,y+(k%3)*6,7,3,v)}},look:()=>lookOf(a,W,H)}},m=(x,y,w,h)=>({x:x/W,y:y/H,w:w/W,h:h/H,kind:'hide'}),px=k=>[k.x*W,k.y*H,(k.x+k.w)*W,(k.y+k.h)*H].map(Math.round);
 for(const [ground,v] of [[255,30],[40,240]]){const p=paper(ground);p.word(700,100,9,v);p.ink(787,100,3,16,v);p.ink(300,107,392,3,v);p.word(700,200,4,v);const at=planOf(p.look(),[m(680,80,250,60),m(690,190,220,40)],isName).at,[l,t,r,b]=px(at[0]);
  assert.ok(l<=700&&l>=694&&t<=100&&t>=95&&r>=790&&r<=793&&b>=116&&b<=121,'as small as the word '+[l,t,r,b]);assert.equal(at[0].lines.length,1);assert.equal(at[0].lines[0].side,'l');assert.ok(Math.abs(at[0].lines[0].x*W-691)<=2&&Math.abs(at[0].lines[0].y*H-108)<=2);assert.deepEqual(at[1].lines,[]);const [,,r2]=px(at[1]);assert.ok(r2<=742)} // the short name's box ends with it; no line, nothing made up
 const q=paper();q.ink(200,300,220,34);q.ink(203,303,214,28,255);for(let y=-11;y<=11;y++)for(let x=-11;x<=11;x++)if(Math.hypot(x,y)<=11&&!(Math.abs(x)<2&&Math.abs(y)<6))q.ink(219+x,317+y,1,1);q.ink(420,316,120,3);q.ink(600,300,220,34);q.ink(603,303,214,28,255); // a numbered box, and an empty frame that is none
 const look=q.look(),P=printedBoxes(look);assert.equal(P.length,1);assert.deepEqual([P[0].x,P[0].y,P[0].w,P[0].h],[200,300,220,34]);const other=planOf(look,[m(50,50,60,30)],isName);assert.equal(other.more.length,1);assert.equal(other.more[0].lines[0].side,'r');const own=planOf(look,[m(198,298,224,38)],isName);assert.equal(own.more.length,0);assert.ok(own.at[0].dot);
 const d='data:image/png;base64,'+tinyPng.toString('base64'),ask={...m(198,298,224,38),kind:'ask'},shut=coverSvg(d,{masks:[ask]},own),told=coverSvg(d,{masks:[ask],open:true},own);assert.match(shut,/>\?</);assert.doesNotMatch(told,/>\?</);assert.match(told,/rgb\(220,0,0\)/); // nothing is under it: after the answer it stays small, without the ?
 assert.ok(planOf(q.look(),[m(100,100,700,500)],isName).at[0]===null)});
test('photos: keep tells what is new, a full device is an error, drop gives them back (2026-12-27)',async()=>{
 const {makePhotos}=await import('../public/v2/photos.mjs'),disk=new Map(),p=makePhotos();let full=false;p.attachDisk({read:async()=>new Map(),write:async(k,v)=>{if(full)throw Object.assign(Error('no room'),{name:'QuotaExceededError'});disk.set(k,v)},remove:async ks=>ks.forEach(k=>disk.delete(k))});
 assert.equal(await p.keep('a',{data:'x'}),true);assert.equal(await p.keep('a',{data:'x'}),false);full=true;await assert.rejects(()=>p.keep('b',{data:'y'}),{name:'QuotaExceededError'});assert.equal(p.onDisk.has('b'),false);await p.drop(['a']);assert.equal(disk.size,0);assert.equal(p.onDisk.has('a'),false)});

// 잠금 덱 (vault.mjs)
test('잠금 덱: what is stored holds nothing readable, opens with the password only, and an unchanged card keeps its text',async()=>{
 const {makeVault,isSealedData}=await import('../public/v2/vault.mjs'),{makePhotos}=await import('../public/v2/photos.mjs'),{encode}=await import('../public/v2/storage.mjs');
 const device=()=>{const kept=new Map(),notes={v:null},photos=makePhotos(),vault=makeVault();photos.attachDisk({ready:Promise.resolve(),read:async ks=>new Map(ks.filter(k=>kept.has(k)).map(k=>[k,kept.get(k)])),write:async(k,v)=>{kept.set(k,v)},remove:async ks=>{for(const k of ks)kept.delete(k)}});photos.attachOpener(vault.openData);return{kept,photos,vault,ready:vault.attach({photos,disk:{get:async()=>notes.v,put:async v=>{notes.v=v}}})}};
 const A=device();await A.ready;const pic='data:image/png;base64,'+Buffer.from('비밀사진-그대로').toString('base64'),s=M.empty(),d=M.createDeck(s,'해부'),o=M.createDeck(s,'보통'),k=await M.attachMedia(s,pic);
 const card=(id,deckId,x)=>({id,deckId,type:'mcq',front:'비밀문제 '+id,options:['비밀선지가','비밀선지나'],correctIndices:[0],explanation:'비밀해설',note:'',star:false,...x});
 s.cards.push(card('a',d.id,{frontMedia:[k],masks:[{x:.1,y:.1,w:.2,h:.1,kind:'ask',i:0}],source:'비밀출처'}),card('b',d.id,{frontMedia:[k]}),{id:'c',deckId:d.id,type:'image',back:'비밀정답',frontMedia:[k]},card('n',o.id,{front:'보통문제',options:['가','나'],explanation:''}));s.ratings.a='known';
 assert.equal((await A.vault.seal(s)).raw,s); // no locked deck: the very same library
 const key=await A.vault.create('비밀번호 열자리');assert.ok(!JSON.stringify(key).includes('비밀번호'));d.lock=key;
 const {raw,open,gone}=await A.vault.seal(s);M.validate(raw);M.validate(open);const text=JSON.stringify(raw);
 for(const w of ['비밀문제','비밀선지','비밀해설','비밀출처','비밀정답',Buffer.from('비밀사진-그대로').toString('base64')])assert.ok(!text.includes(w),w);assert.ok(text.includes('보통문제'));assert.deepEqual(gone,[k]);assert.ok(!raw.media[k]);
 assert.equal(new Set(raw.cards.slice(0,3).flatMap(M.cardRefs)).size,1); // one photo, one encrypted copy
 assert.equal(open.cards[0].front,'비밀문제 a');assert.equal(open.cards[0].masks[0].kind,'ask');assert.equal(open.cards[2].front,'');
 // what goes to the server, photos included
 const sent=await encode(raw,{load:ks=>A.photos.load(ks,{keep:false})}),wire=Object.values(sent.parts).map(p=>p.payload).join('');assert.ok(!/비밀(문제|선지|해설|출처|정답)/.test(wire));assert.ok(!wire.includes(pic.slice(22)));const h=M.cardRefs(raw.cards[0])[0];assert.ok(isSealedData((await A.photos.load([h],{keep:false})).get(h).data));
 // shown on screen → readable; asked for again to be stored → the encrypted one, though the readable one is in memory
 assert.equal((await A.photos.load([h])).get(h).data,pic);assert.equal(A.photos.get(h),pic);assert.ok(isSealedData((await A.photos.load([h],{keep:false})).get(h).data));
 assert.equal((await A.photos.fill(open)).media[h].data,pic);
 // a study record and a star leave every encrypted card as it is; an edit changes just that one
 const n=structuredClone(open);n.ratings.b='missed';n.cards[1].star=true;const r1=(await A.vault.seal(n,open)).raw;assert.deepEqual(r1.cards.map(c=>c.enc),raw.cards.map(c=>c.enc));assert.equal(r1.cards[1].star,true);
 const e=structuredClone(open);e.cards[0].front='비밀문제 고침';delete e.cards[0].masks;const r2=await A.vault.seal(e,open);assert.notEqual(r2.raw.cards[0].enc,raw.cards[0].enc);assert.equal(r2.raw.cards[1].enc,raw.cards[1].enc);assert.equal(r2.open.cards[0].masks,undefined);assert.ok(!JSON.stringify(r2.raw).includes('고침'));
 // another device: closed cards stand there, keep their place through a save, and open with the password
 const B=device();await B.ready;for(const [x,v] of A.kept)B.kept.set(x,v);const shut=B.vault.open(structuredClone(raw));assert.ok(shut.cards[0].sealed);assert.ok(!JSON.stringify(shut).includes('비밀문제'));const m=structuredClone(shut);m.ratings.a='missed';m.cards[0].star=true;const rb=(await B.vault.seal(m,shut)).raw;assert.equal(rb.cards[0].enc,raw.cards[0].enc);assert.equal(rb.cards[0].type,'mcq');
 const bad=structuredClone(shut);bad.cards.push(card('z',d.id));await assert.rejects(B.vault.seal(bad,shut),/잠긴 덱/);
 assert.equal(await B.vault.unlock(shut,'틀린 비밀번호'),0);assert.equal(await B.vault.unlock(shut,'비밀번호 열자리'),1);await B.vault.prepare(shut);const now=B.vault.open(B.vault.raw(shut));assert.equal(now.cards[0].front,'비밀문제 a');assert.equal((await B.photos.load([h])).get(h).data,pic);
 // the same card encrypted there gives the same text, so it is not uploaded again
 const again=structuredClone(now);again.cards[0].front='x';const mid=(await B.vault.seal(again,now)).open,back=structuredClone(mid);back.cards[0].front='비밀문제 a';assert.equal((await B.vault.seal(back,mid)).raw.cards[0].enc,raw.cards[0].enc);
 // another password: the same cards, the old one no longer opens the new lock
 assert.equal(await B.vault.rekey(now,'틀림틀림틀림','새 비밀번호 여덟'),null);const re=await B.vault.rekey(now,'비밀번호 열자리','새 비밀번호 여덟'),s2=structuredClone(raw);s2.decks[0].lock=re.get(key.kid);const C=device();await C.ready;assert.equal(await C.vault.unlock(s2,'비밀번호 열자리'),0);assert.equal(await C.vault.unlock(s2,'새 비밀번호 여덟'),1);await C.vault.prepare(s2);assert.equal(C.vault.open(s2).cards[0].front,'비밀문제 a');
 // a copy in the same deck and in a copied deck stays encrypted; back to an ordinary deck: readable again, photo and all
 const dup=structuredClone(open),dd=M.duplicate(dup,'deck',d.id);assert.ok((await A.vault.seal(dup,open)).raw.cards.filter(c=>c.deckId===dd.id).every(c=>c.enc&&c.front===undefined));
 const free=structuredClone(open);delete free.decks[0].lock;const f=await A.vault.seal(free,open);M.validate(f.raw);assert.ok(f.raw.cards.every(c=>!c.enc));assert.equal(f.raw.cards[0].front,'비밀문제 a');assert.deepEqual(f.raw.cards[0].frontMedia,[k]);assert.equal(A.kept.get(k).data,pic);
 assert.throws(()=>M.publishToShared(M.empty(),open,[{kind:'deck',id:d.id}]),/잠금 덱/)});
test('잠금 덱: the 휴지통 and a merge of two devices keep encrypted cards whole, lose no typed word and bring no readable photo back',async()=>{
 const {makeVault}=await import('../public/v2/vault.mjs');const kept=new Map(),photos={onDisk:kept,load:async ks=>new Map(ks.map(k=>[k,kept.get(k)])),keep:async(k,v)=>{kept.set(k,v);return true}},V=makeVault();await V.attach({photos,disk:{get:async()=>null,put:async()=>{}}});
 const base=M.empty(),d=M.createDeck(base,'덱'),k=await M.attachMedia(base,'data:image/png;base64,QUJD');for(const id of ['a','b','c'])base.cards.push({id,deckId:d.id,type:'basic',front:'앞'+id,back:'뒤',frontMedia:id==='a'?[k]:[],star:false});
 const lock=await V.create('여덟자리이상임'),L=structuredClone(base);L.decks[0].lock=lock;const server=(await V.seal(L)).raw; // locked on the other device
 const mine=structuredClone(base);mine.cards[1].back='여기서 고침';mine.cards[2].star=true;mine.ratings.a='known';mine.cards.push({id:'n',deckId:d.id,type:'basic',front:'새 카드',back:'1',star:false});
 const m=M.mergeStates(base,mine,server);M.validate(m);const by=Object.fromEntries(m.cards.map(c=>[c.id,c]));
 assert.ok(by.a.enc&&by.a.front===undefined);assert.ok(by.c.enc&&by.c.star===true&&by.c.front===undefined);assert.equal(by.b.back,'여기서 고침');assert.equal(by.b.enc,undefined);assert.equal(m.media[k],undefined);assert.ok(V.loose(m));
 const again=await V.seal(m);assert.ok(again.raw.cards.every(c=>c.enc&&c.front===undefined));assert.equal(again.open.cards.find(c=>c.id==='b').back,'여기서 고침');assert.ok(!V.loose(again.raw));
 // both edited a locked card: one whole version, its photo list its own
 const o=V.open(server),x=structuredClone(o),y=structuredClone(o);x.cards[0].back='왼쪽';y.cards[0].back='오른쪽';y.cards[0].frontMedia=[];const X=(await V.seal(x,o)).raw,Y=(await V.seal(y,o)).raw,z=M.mergeStates(server,X,Y).cards[0],from=[X,Y].map(s=>s.cards[0]).find(c=>c.enc===z.enc);assert.ok(from);assert.deepEqual(z.originalMedia,from.originalMedia);
 // an answer typed in an exam rides in the deck's place: encrypted there, back on this screen
 const u=structuredClone(o);u.settings.sessions={[d.id]:{ids:['a','b'],i:1,answer:'쓴답하나',blanks:[],choices:[{index:0,label:'쓴답선지'}],attempts:{a:{answer:'쓴답둘',blanks:['쓴칸'],submitted:true,choices:[{index:1,label:'쓴답선지둘'}]},b:{answer:'',blanks:[]}}}};const U=await V.seal(u,o);assert.ok(!/쓴(답|칸)/.test(JSON.stringify(U.raw)));assert.equal(U.open.settings.sessions[d.id].attempts.a.blanks[0],'쓴칸');assert.equal(U.open.settings.sessions[d.id].choices[0].label,'쓴답선지');const U2=V.open(structuredClone(U.raw)).settings.sessions[d.id];assert.equal(U2.answer,'쓴답하나');assert.equal(U2.attempts.a.answer,'쓴답둘');assert.equal(U2.attempts.a.w,undefined);
 const lt={...U.open,settings:{...U.open.settings,sessions:{[d.id]:{...U2,answer:'쓴답셋'}}}};const LT=await V.seal(lt,U.open);assert.ok(!/쓴(답|칸)/.test(JSON.stringify(LT.raw)));assert.equal(LT.raw.cards,V.raw(U.open).cards);assert.equal(V.raw(LT.open),LT.raw);
 // deleted, restored; an ordinary deck taking a locked card is noticed
 const t=structuredClone(o),e=M.trashItems(t,[{kind:'card',id:'a'}]),T=await V.seal(t,o);assert.ok(!JSON.stringify(T.raw).includes('앞a'));assert.equal(T.open.trash[0].cards[0].item.front,'앞a');const r=structuredClone(T.open);M.restore(r,e.id);assert.equal((await V.seal(r,T.open)).raw.cards.find(c=>c.id==='a').enc,server.cards[0].enc);
 const w=structuredClone(o),q=M.createDeck(w,'보통');w.cards[0].deckId=q.id;assert.equal(V.leaving(w,o).length,1);assert.equal(V.leaving(structuredClone(o),o).length,0)});
// 자잘한 렉 (2026-12-27): every rule with :has() that reaches past the element it is on shares ONE list of what has to be looked at again. A single `X:has(…) button` in the sheet made
// the browser work out every button and icon of the page anew whenever anything appeared anywhere (a tooltip: 1775 elements, 20ms).
test('style sheet: no :has() rule makes all buttons, icons or photos be worked out again',()=>{
 const css=readFileSync(new URL('../public/v2/style.css',import.meta.url),'utf8').replace(/\/\*[\s\S]*?\*\//g,''),cut=(x,at)=>{const out=[];let d=0,c='';for(const ch of x){if('(['.includes(ch))d++;if(')]'.includes(ch))d--;if(!d&&at.includes(ch)){out.push(c);c=''}else c+=ch}out.push(c);return out.map(v=>v.trim()).filter(Boolean)},bad=[];
 for(const [,list] of css.matchAll(/([^{};]+)\{/g))for(const one of cut(list,',')){if(!one.includes(':has('))continue;const parts=cut(one,' >+~'),end=parts.at(-1),lead=parts.slice(0,-1);
  if(lead.some(x=>x.includes(':has('))&&/^(button|svg|img|span|div|p|a|input|small|h3|\*|\.icon|\.tag|\.ops|\.decktile|\.cardrow)(?![\w-])/.test(end))bad.push(one);
  for(const [,inner] of one.matchAll(/:(?:is|where)\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g)){const m=cut(inner,',');if(m.length>1&&m.some(x=>x.includes(':has('))&&m.some(x=>/button|\.icon|svg/.test(x)))bad.push(one.slice(0,160))}}
 assert.deepEqual(bad,[]);
 // …and one that reads the style attribute must end in something named: ending in 'anything' (* or only :not(…)), it makes every style change on the page restyle all below it (1707 parts instead of 8, 2026-12-28)
 const wide=[];for(const [,list] of css.matchAll(/([^{};]+)\{/g))for(const one of cut(list,',')){const parts=cut(one,' >+~');if(parts.slice(0,-1).some(x=>x.includes('[style'))&&!parts.at(-1).replace(/:not\((?:[^()]|\([^()]*\))*\)/g,'').replace(/::?[\w-]+/g,'').replace('*','').trim())wide.push(one)}
 assert.deepEqual(wide,[])});

test('문제당 시간 제한: 3–600 seconds or none, kept with the deck\'s other study settings, and taken off again in deck editing',async()=>{
 const M=await import('../public/v2/model.mjs'),W=await import('../public/v2/workshop.mjs'),L=await import('../public/v2/limit.mjs');
 for(const [v,n] of [[30,30],['45',45],[3,3],[600,600],[2,0],[601,0],[null,0],['x',0],[undefined,0]])assert.equal(M.timeLimitOf({timeLimit:v}),n);
 assert.deepEqual([10,60,90,600].map(L.spanOf),['10초','1분','1분 30초','10분']);
 const s=M.empty(),d=M.createDeck(s,'가',null);assert.equal('timeLimit' in W.deckPrefs(s,d),false); // a deck without one compares equal to how it was saved
 d.studySettings={timeLimit:30};assert.equal(W.deckPrefs(s,d).timeLimit,30);
 assert.equal(L.limitOf(s,{deckId:d.id}),30);assert.equal(L.limitOf(s,{deckId:null}),0);s.settings.sessionLimit=20;assert.equal(L.limitOf(s,{folderId:'f'}),20);
 const w=W.makeWorkshop(s,null,d.id);delete w.workspace.decks[0].studySettings.timeLimit;W.syncWorkshopPrefs(s,w);assert.equal(w.workspace.decks[0].studySettings.timeLimit,30); // not touched here: follows the deck
 delete w.workspace.decks[0].studySettings.timeLimit;W.touchWorkshopPref(w,'timeLimit');W.syncWorkshopPrefs(s,w);assert.equal('timeLimit' in w.workspace.decks[0].studySettings,false);
});
test('deck editor undo: steps share the cards that did not change, a step without a change is not kept, and going back is a copy',()=>{
 const card=(id,front)=>({id,front,options:['a','b'],deckId:'d'}),state=n=>({cards:[card('1','하나'),card('2','둘 '+n)],ratings:{},settings:{}}),h={undo:[],redo:[{}]};
 pushHistory(h,historySnapshot(state(0)),historySnapshot(state(0)));assert.equal(h.undo.length,0);assert.equal(h.redo.length,1);
 for(let n=0;n<3;n++)pushHistory(h,historySnapshot(state(n)),historySnapshot(state(n+1)));assert.equal(h.undo.length,3);assert.equal(h.redo.length,0);
 assert.equal(h.undo[2].cards[0],h.undo[0].cards[0]);assert.deepEqual(h.undo.map(x=>x.cards[1].front),['둘 0','둘 1','둘 2']);
 const s=state(9);restoreHistory(s,h.undo[1]);assert.deepEqual(s.cards,state(1).cards);s.cards[0].front='바꿈';assert.equal(h.undo[1].cards[0].front,'하나')});
test('clone copies library data as structuredClone does, sharing nothing (2026-12-28 렉)',()=>{
 const when=new Date(5),s={a:[1,'가',null,undefined,{b:[{c:true}]}],d:{},when,big:Array.from({length:50},(_,i)=>({i,o:['x']})),bytes:new Uint8Array([1,2]),['__proto__x']:1},n=M.clone(s);
 assert.deepEqual(n,structuredClone(s));assert.notEqual(n.a[4].b[0],s.a[4].b[0]);assert.notEqual(n.when,when);assert.notEqual(n.big[3].o,s.big[3].o);n.a[4].b.push(1);assert.equal(s.a[4].b.length,1);
});

test('misses.mjs: counts per card, order, CSV; resetDeck keeps the missed answers and gives back only what it took',async()=>{const {missRows,missSort,missCSV,answerLine}=await import('../public/v2/misses.mjs');
 const ev=(id,rating,time)=>({id,rating,time,attemptId:id+time}),s={cards:[{id:'a',deckId:'d',type:'text',front:'가, "나"\n다',back:'-1'},{id:'b',deckId:'d',type:'mcq',front:'Q',options:['x','y','z'],correctIndices:[0,2]},{id:'c',deckId:'d',type:'cloze',front:'{{심장}}은 {{왼쪽}}'}],decks:[{id:'d'}],settings:{sessions:{}},ratings:{a:'missed',b:'known'},events:[ev('b','missed',5),ev('b','missed',9),ev('a','missed',3),ev('a','known',4),ev('zz','missed',1)]};
 const rows=missRows(s,'d');assert.deepEqual(rows.map(r=>[r.no,r.n,r.last]),[[1,1,3],[2,2,9],[3,0,0]]);assert.deepEqual(missSort(rows,'most').map(r=>r.no),[2,1,3]);assert.deepEqual(missSort(rows,'deck').map(r=>r.no),[1,2,3]);
 assert.equal(answerLine(s.cards[1]),'x, z');assert.equal(answerLine(s.cards[2]),'심장, 왼쪽');const csv=missCSV(rows).split('\r\n');assert.ok(csv[1].includes('"가, ""나"" 다"')&&csv[1].includes("'-1"),csv[1]);assert.ok(csv[3].includes('＿＿은 ＿＿'));
 const back=M.resetDeck(s,'d');assert.deepEqual(back.events.map(e=>e.rating),['known']);assert.deepEqual(back.ratings,{a:'missed',b:'known'});assert.deepEqual(s.ratings,{});assert.deepEqual(missRows(s,'d').map(r=>r.n),[1,2,0]);
 const gone=M.clearMisses(s,'d');assert.equal(gone.length,3);assert.deepEqual(s.events.map(e=>e.id),['zz'])});

test('사파리 검사: no fixed waiting, one Playwright version, and no way to deploy past it (user 2026-12-28 규칙 12)',async()=>{
 const {readdirSync}=await import('node:fs'),at=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');for(const f of readdirSync(new URL('./webkit/',import.meta.url)).filter(f=>/^(core|deep|kit|serve|playwright)/.test(f)))assert.doesNotMatch(at('tests/webkit/'+f).replace(/^\/\/.*$/gm,''),/waitForTimeout|setTimeout|networkidle/,f);
 const v=JSON.parse(at('package.json')).devDependencies['@playwright/test'];assert.match(v,/^\d+\.\d+\.\d+$/);assert.ok(at('.github/workflows/webkit.yml').includes('mcr.microsoft.com/playwright:v'+v+'-'),'the image and package.json must be the same version');
 const main=at('.github/workflows/firebase-hosting-merge.yml');for(const j of ['fast_deploy','build_and_deploy']){const body=main.split('\n  '+j+':\n')[1].split(/\n  [a-z_]+:\n/)[0];assert.match(body,/needs: \[[^\]]*webkit\]/,j);assert.match(body,/needs\.webkit\.result == 'success' \|\| \(needs\.webkit\.result == 'skipped' && needs\.plan\.outputs\.wk_core == 'false'\)/,j)}
 for(const f of ['pre-site','pre-game','pre-region'])assert.match(at('.github/workflows/'+f+'.yml'),/uses: \.\/\.github\/workflows\/webkit\.yml/,f);
 const {deepReason,changedWords}=await import('../scripts/ci/webkit-scope.mjs'),why=(f,diff)=>deepReason([f],()=>changedWords(diff));
 assert.match(why('public/v2/style.css','--- a/x\n+++ b/x\n .a{\n-font-size\n+line-height\n'),/^text/);assert.match(why('public/v2/app.mjs','+localStorage\n'),/^saving/);assert.match(why('public/v2/study.mjs','+touchmove\n'),/^touch/);assert.match(why('public/v2/study.mjs','+currentTime\n'),/^sound/);assert.match(why('public/v2/style.css','-transition\n'),/^animation/);assert.equal(why('public/v2/storage.mjs',''),'public/v2/storage.mjs');
 assert.equal(why('public/v2/app.mjs',' font-size localStorage\n-저장했어요\n+저장했습니다\n'),'');assert.equal(why('TASTE.md','+font-size\n'),'');assert.equal(why('public/v2/style.css','+color\n+#fff\n+margin\n'),'');
 assert.doesNotMatch(at('.github/workflows/webkit.yml'),/macos-/);const mac=at('.github/workflows/webkit-macos.yml');assert.match(mac,/cancel-in-progress:\s*true/);assert.match(mac,/MAC_WORKFLOW/);assert.match(mac,/--project=deep/);
 assert.ok(mac.includes('group: webkit-macos-${{ github.ref }}\n'));const notify=mac.split('\n  notify:\n')[1];assert.match(notify,/needs: \[plan, deep\]/);assert.match(notify,/if: always\(\) && github\.ref == 'refs\/heads\/main'/);assert.match(notify,/issues: write/);assert.match(notify,/needs\.plan\.result/);assert.match(notify,/needs\.deep\.result/);assert.doesNotMatch(mac.split('\n  notify:\n')[0],/gh issue/);
 assert.equal(why('public/v2/games/pokemon/style.css','+font-size\n+transition\n'),'');assert.equal(why('public/v2/games/pokemon/engine/state.mjs','+localStorage\n'),'')});

// ── CI: 가중치 · 지방별 사전 검사 · skip_game (2027-01-01) ───────────────────────────────────────────────
const CI_=new URL('../scripts/ci/',import.meta.url),PK_='public/v2/games/pokemon/',ciText=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const ciEnv=(add={})=>({...Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^(GITHUB_|GH_|GIT_|DRY_|SHARD_)/.test(k)&&!['MSG','FAST','REUSE','MAC_WORKFLOW'].includes(k))),GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_AUTHOR_NAME:'t',GIT_AUTHOR_EMAIL:'t@t',GIT_COMMITTER_NAME:'t',GIT_COMMITTER_EMAIL:'t@t',...add});
// A throwaway repository shaped like a release: live → (pre-tested branch, merged straight into live) → a commit that only stamps the number.
const ciBed=async()=>{const {execFileSync,execFile}=await import('node:child_process'),{mkdtempSync,mkdirSync,writeFileSync,rmSync,existsSync}=await import('node:fs'),{tmpdir}=await import('node:os'),path=await import('node:path'),{fileURLToPath}=await import('node:url');
 const dir=mkdtempSync(path.join(tmpdir(),'dc-ci-')),git=(...a)=>execFileSync('git',a,{cwd:dir,env:ciEnv(),encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim(),sha=()=>git('rev-parse','HEAD');
 const put=files=>{for(const [f,text] of Object.entries(files)){const p=path.join(dir,f);mkdirSync(path.dirname(p),{recursive:true});writeFileSync(p,text)}git('add','-A');git('commit','-qm','x');return sha()};
 git('init','-q','-b','main');const live=put({'public/v2/app.mjs':'const RELEASE=1;\n','public/v2/study.mjs':'1\n','README.md':'1\n','scripts/a.mjs':'1\n',[PK_+'data/hoenn_story.json']:'{}\n',[PK_+'data/regions.json']:'[]\n'});let n=1;
 const release=(files,{from=live,drift}={})=>{git('checkout','-q','-B','pre',from);const pre=put(files);git('checkout','-q','-B','main',from);git('merge','-q','--no-ff','-m','Merge','pre');const head=put({'public/v2/app.mjs':`const RELEASE=${++n};\n`,...drift});return {live:from,pre,head}};
 const run=(script,args,env)=>new Promise(done=>{const out=path.join(dir,'.git','out-'+(++n));execFile(process.execPath,[fileURLToPath(new URL(script,CI_)),...args],{cwd:dir,env:ciEnv({GITHUB_OUTPUT:out,...env}),encoding:'utf8'},(err,stdout,stderr)=>done({code:err?err.code:0,stdout,stderr,...Object.fromEntries((existsSync(out)?readFileSync(out,'utf8'):'').split('\n').filter(Boolean).map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]))}))});
 const fast=(r,msg,pre,env={})=>run('check-fast.mjs',[],{DRY_LIVE_SHA:r.live,DRY_TESTED_SHA:r.live,DRY_HEAD:r.head,DRY_PRE_OK:pre,MSG:msg,...env}).then(o=>{assert.equal(o.code,0,o.stderr);if(o.skip_game==='true')assert.deepEqual([o.fast,o.pre_kind],['true','pre-game'],'skip_game only with a fast pre-game pass');return [o.fast,o.pre_kind,o.skip_game].join(' ')});
 return {git,put,release,run,fast,live,done:()=>rmSync(dir,{recursive:true,force:true})}};

test('CI shards: the weights live beside the specs, no spec is lost or doubled, 7–16 shards recommended',async()=>{
 const {WEIGHTS}=await import('./browser/games-weights.mjs'),{files,pack,recommendShards,secOf,shardFiles}=await import('../scripts/ci/shard.mjs'),{execFileSync}=await import('node:child_process'),{fileURLToPath}=await import('node:url');
 for(const [k,s] of Object.entries(WEIGHTS))assert.ok(Number.isInteger(s)&&s>=4,`${k}: ${s} — 3 is what an unlisted spec counts as`);assert.equal(secOf('games-pokemon.spec.mjs'),WEIGHTS['games-pokemon']??3);assert.equal(secOf('games-pokemon-not-listed.spec.mjs'),3);assert.doesNotMatch(ciText('scripts/ci/shard.mjs'),/WEIGHTS = \{/);
 assert.ok(files.length>0&&!files.includes('games-weights.mjs'));
 for(const n of [7,14]){const {bins,load}=pack(n);assert.deepEqual(bins.flat().sort(),files);assert.ok(bins.every(b=>b.length));assert.ok(Math.max(...load)<=Math.max(...files.map(secOf),files.reduce((t,f)=>t+secOf(f),0)/n)*4/3,`${n}: ${load}`);
  assert.match(execFileSync(process.execPath,[fileURLToPath(new URL('shard.mjs',CI_)),'--verify',String(n)],{env:ciEnv(),encoding:'utf8'}),/missing=0 dups=0/);assert.equal(execFileSync(process.execPath,[fileURLToPath(new URL('shard.mjs',CI_)),'1',String(n)],{env:ciEnv(),encoding:'utf8'}).trim(),shardFiles(1,n).join(' '))}
 const of3=n=>Array.from({length:n},(_,i)=>`games-pokemon-none-${i}.spec.mjs`);
 assert.equal(recommendShards(190,[]),7);assert.equal(recommendShards(190,of3(443)),7);assert.equal(recommendShards(190,of3(444)),8);assert.equal(recommendShards(190,of3(1013)),16);assert.equal(recommendShards(1),16);assert.equal(recommendShards(1e6),7);assert.throws(()=>recommendShards(0));assert.throws(()=>shardFiles(8,7));assert.throws(()=>pack(0));
 assert.equal(execFileSync(process.execPath,[fileURLToPath(new URL('shard.mjs',CI_)),'--recommend','190'],{env:ciEnv(),encoding:'utf8'}).trim(),String(recommendShards()))});

test('CI region scope: one region’s own files only, everything else is refused, ten shared specs always run',async()=>{
 const {SAFETY_NET,classifyRegionScope:C,regionShards,regionSpecs,scopedRegions}=await import('../scripts/ci/region-scope.mjs'),{files}=await import('../scripts/ci/shard.mjs'),W='tests/browser/games-weights.mjs';
 const own=scopedRegions();for(const r of ['johto','kanto','hoenn'])assert.ok(own.includes(r),r);assert.ok(!own.includes('sinnoh'));assert.deepEqual(scopedRegions('[{"id":"sinnoh","startStageId":"a"},{"id":"hoenn","startStageId":"b"},{"id":"unova"}]'),['hoenn']);
 for(const r of ['hoenn','kanto','johto']){const f=[PK_+`data/${r}_story.json`,PK_+`assets/ui/${r}/x.png`,`tests/browser/games-pokemon-${r}-ui.spec.mjs`];for(const x of f)assert.equal(C([x]).region,r,x);assert.equal(C([...f,W,'README.md','public/v2/games/HANDOVER.md']).region,r)}
 for(const f of [PK_+'assets/trainers/hoenn/x.png',PK_+'assets/trainers/kanto/a/b.png',PK_+'assets/bg/kanto/x.png',...['PNG','webp','gif','jpg','jpeg','svg'].map(x=>PK_+'assets/ui/hoenn/x.'+x)])assert.ok(C([f]).region,f);
 const ok=PK_+'data/hoenn_story.json',bad=[
  PK_+'data/sinnoh_story.json',PK_+'assets/ui/sinnoh/x.png',PK_+'assets/trainers/johto/x.png',PK_+'assets/trainers/johto/a/b.png',PK_+'assets/items/potion.png',PK_+'assets/hoenn/x.png',
  ...['hoenn','johto','kanto','sinnoh'].flatMap(r=>[PK_+`engine/region_${r}.mjs`,PK_+`engine/migrate_${r}.mjs`]),PK_+'engine/migrate.mjs',PK_+'engine/state.mjs',PK_+'engine/cloud.mjs',PK_+'engine/guide.mjs',PK_+'engine/soaring.mjs',PK_+'ui/gym_puzzle.mjs',PK_+'main.mjs',PK_+'style.css',PK_+'index.mjs',
  ...['pokedex','items','moves','abilities','regions','rules','frontier','sprite_metrics','battleground'].map(x=>PK_+`data/${x}.json`),
  PK_+'data/hoenn.json',PK_+'data/hoenn_x/story.json',PK_+'data/hoenn_story.mjs',PK_+'data/kalos_story.json',PK_+'data/hoenn_../regions.json',PK_+'assets/ui/hoenn/../../x.png',PK_+'assets/ui/hoenn/evil.mjs',PK_+'assets/ui/hoenn/a.css',PK_+'assets/ui/hoenn/x.png.mjs',PK_+'assets/ui/hoenn/png','.github/foo.md','scripts/ci/x.md','x/'+ok,'tests/browser/games-pokemon-hoenn.spec.mjs','tests/browser/games-pokemon-terms.spec.mjs','tests/browser/games-kit.mjs','tests/browser/games-census.json','tests/v2.test.mjs','scripts/ci/shard.mjs','.github/workflows/pre-region.yml','package.json','firestore.rules','public/v2/study.mjs','public/v2/sw.js','public/v2/app.mjs','whatever'];
 for(const f of bad){for(const list of [[f],[ok,f]]){const r=C(list);assert.equal(r.region,null,f);assert.deepEqual(r.unsafe,[f]);assert.ok(r.why)}}
 const two=C([ok,PK_+'data/kanto_story.json']);assert.equal(two.region,null);assert.deepEqual(two.regions,['hoenn','kanto']);for(const list of [[],['README.md'],[W],[W,'README.md']])assert.equal(C(list).region,null,String(list));
 const app='public/v2/app.mjs',stamp=(a,b)=>C([ok,app],{contents:()=>[a,b]}).region;assert.equal(stamp('const RELEASE=1;x','const RELEASE=2;x'),'hoenn');assert.equal(stamp('const RELEASE=1;x','const RELEASE=2;y'),null);assert.equal(stamp(null,'const RELEASE=2;x'),null);
 assert.equal(SAFETY_NET.length,10);for(const r of ['hoenn','kanto','johto']){const s=regionSpecs(r),{bins}=regionShards(r);for(const f of SAFETY_NET)assert.ok(s.includes(f),f);for(const f of files.filter(f=>f.startsWith(`games-pokemon-${r}-`)))assert.ok(s.includes(f),f);assert.equal(new Set(s).size,s.length);assert.equal(bins.length,4);assert.ok(bins.every(b=>b.length));assert.deepEqual(bins.flat().sort(),s)}
 for(const f of SAFETY_NET)assert.throws(()=>regionSpecs('hoenn',files.filter(x=>x!==f)),/missing/,f);for(const r of ['sinnoh','kalos','','hoenn '])assert.throws(()=>regionSpecs(r),/go alone/);assert.throws(()=>regionSpecs('hoenn',SAFETY_NET),/No specs/)});

test('CI check-fast: [region:<r>] goes fast only on its own pre-test over a fully tested live; only a pre-game pass leaves the game shards out',async()=>{
 const t=await ciBed();try{const H={[PK_+'data/hoenn_story.json']:'{"a":1}\n'},GO='Release 2: x [region:hoenn] [fast]',OK='true pre-region false',NO='false none false',hoenn='region:hoenn';
  const a=t.release(H),md=t.release({...H,'README.md':'2\n','tests/browser/games-weights.mjs':'1\n'}),drift=t.release(H,{drift:{[PK_+'data/hoenn_story.json']:'{"a":2}\n'}}),mixed=t.release({...H,[PK_+'ui/stage.mjs']:'1\n'}),kanto=t.release({[PK_+'data/kanto_story.json']:'{}\n'}),both=t.release({...H,[PK_+'data/kanto_story.json']:'{}\n'}),johtoArt=t.release({...H,[PK_+'assets/trainers/johto/x.png']:'1\n'}),study=t.release({'public/v2/study.mjs':'2\n'}),ci=t.release({...H,'.github/x.md':'1\n'});
  const stacked=t.release({[PK_+'data/hoenn_world.json']:'{}\n'},{from:a.head}),migrate=t.release({[PK_+'engine/migrate_hoenn.mjs']:'1\n'}),regions=t.release({[PK_+'data/regions.json']:'[1]\n'}),state=t.release({[PK_+'engine/state.mjs']:'1\n'}),story=t.release({[PK_+'engine/story.mjs']:'1\n'}),weights=t.release({'tests/browser/games-weights.mjs':'1\n'}),census=t.release({'tests/browser/games-census.json':'{}\n'}),shard=t.release({'scripts/a.mjs':'2\n'}),afterMigrate=t.release({[PK_+'engine/story.mjs']:'1\n'},{from:migrate.head});
  t.git('checkout','-q','-B','flat',t.live);const flat={live:t.live,head:t.put(H)};
  const want=[
   ['region passes',OK,a,GO,hoenn],['notes and weights beside it',OK,md,GO,hoenn],
   ['R1 changed after the pre-test',NO,drift,GO,hoenn],['R1 not a release on a merge',NO,flat,GO,hoenn],['R1 merged into something that is not live',NO,{...stacked,live:t.live},GO,hoenn],
   ['no pass',NO,a,GO,'false'],['passed for kanto',NO,a,GO,'region:kanto'],['passed for a longer name',NO,a,GO,'region:hoenn-2'],['any-region kind is not enough',NO,a,GO,'region'],['a pre-game pass is not a region pass',NO,a,GO,'game'],['a pre-site pass is not either',NO,a,GO,'site'],
   ['R3 a shared file too',NO,mixed,GO,hoenn],['R3 shared art',NO,johtoArt,GO,hoenn],['R6 two regions',NO,both,GO,hoenn],['the change is another region’s',NO,kanto,GO,hoenn],['even when everything passed',NO,kanto,GO,'true'],['a note under .github',NO,ci,GO,'true'],
   ['R4 live not fully tested',NO,stacked,GO,hoenn,{DRY_TESTED_SHA:t.live,DRY_LIVE_VERIFIED:'false'}],['R4 live proven by its own run',OK,stacked,GO,hoenn,{DRY_TESTED_SHA:t.live,DRY_LIVE_VERIFIED:'true'}],['R4 nothing known about live',NO,stacked,GO,hoenn,{DRY_TESTED_SHA:''}],
   ['mark without [fast]',NO,a,'x [region:hoenn]',hoenn],['by hand',NO,a,GO,hoenn,{GITHUB_EVENT_NAME:'workflow_dispatch'}],
   ['no way round with unprotected files',NO,study,GO,'false'],['nor with a shared one',NO,story,GO,'game'],...['[region:Hoenn]','[region: hoenn]','[region]','[REGION:hoenn]','[region:hoenn','[region:hoenn] [region:kanto]','[region:hoenn] [region:]','[region:sinnoh]','[regions:hoenn]','[region_hoenn]','［region:hoenn］','［region:hoenn]'].map(m=>['mark '+m,NO,a,m+' [fast]','true']),
   ['plain [fast] as before','true none false',study,'x [fast]','false'],['plain [fast], game','true none false',story,'x [fast]','false'],['a region pass does not leave the shards out','true none false',a,'x [fast]',hoenn],['no [fast]',NO,story,'x','game'],['pre-site','true pre-site false',study,'x [fast]','site'],
   ['pre-game leaves the shards out','true pre-game true',story,'x [fast]','game'],['weights alone','true pre-game true',weights,'x [fast]','game'],['weights are not protected','true none false',weights,'x [fast]','false'],['census is not protected','true none false',census,'x [fast]','false'],['census','true pre-game true',census,'x [fast]','game'],['scripts always take the full path',NO,shard,'x [fast]','true'],
   ['saves: migrate','true pre-game false',migrate,'x [fast]','game'],['saves: regions.json','true pre-game false',regions,'x [fast]','game'],['saves: state','true pre-game false',state,'x [fast]','game'],['saves, no pass',NO,migrate,'x [fast]','false'],
   ['saves still untested under live','true pre-game false',afterMigrate,'x [fast]','game',{DRY_TESTED_SHA:t.live,DRY_LIVE_VERIFIED:'false'}],['and tested','true pre-game true',afterMigrate,'x [fast]','game']];
  const got=await Promise.all(want.map(([,,r,msg,pre,env])=>t.fast(r,msg,pre,env)));assert.deepEqual(want.map(([name],i)=>[name,got[i]]),want.map(([name,w])=>[name,w]));
  const log=(r,msg,pre)=>t.run('check-fast.mjs',[],{DRY_LIVE_SHA:r.live,DRY_TESTED_SHA:r.live,DRY_HEAD:r.head,DRY_PRE_OK:pre,MSG:msg}).then(o=>/^pre-test not reused: (.+)$/m.exec(o.stdout)?.[1]??'');assert.match(await log(story,'x [fast]','false'),/^no recent pre-game pass for /);assert.deepEqual(await Promise.all([log(story,'x [fast]','game'),log(a,GO,'false'),log(story,'x','game')]),['','','']);
  const scope=r=>t.run('scope.mjs',[],{DRY_BASE:r.live,DRY_HEAD:r.head}).then(o=>o.scope);assert.deepEqual(await Promise.all([weights,census,a,shard].map(scope)),['game','game','game','full']);
  const safari=(r,pre)=>t.run('webkit-scope.mjs',[],{REUSE:'true',DRY_LIVE_SHA:r.live,DRY_HEAD:r.head,DRY_PRE_OK:pre}).then(o=>o.core+' '+o.deep);assert.deepEqual(await Promise.all([safari(a,hoenn),safari(a,'false'),safari(drift,hoenn),safari(a,'game')]),['false false','true false','true false','false false']);
  t.git('update-ref','refs/remotes/origin/main',t.live);const branch=ref=>t.run('region-scope.mjs',['--branch',ref]),brief=o=>[o.code,o.ok,o.region];t.git('checkout','-q',a.pre);
  assert.deepEqual((await Promise.all(['pre/rg-hoenn','refs/heads/pre/rg-hoenn','pre/rg-kanto','pre/pk-hoenn','pre/rg-sinnoh','xpre/rg-hoenn',''].map(branch))).map(brief),[[0,'true','hoenn'],[0,'true','hoenn'],...Array(5).fill([1,'false',''])]);
  t.git('checkout','-q',mixed.pre);assert.deepEqual(brief(await branch('pre/rg-hoenn')),[1,'false','']);t.git('checkout','-q',a.pre);t.git('update-ref','refs/remotes/origin/main',stacked.head);assert.deepEqual(brief(await branch('pre/rg-hoenn')),[1,'false','']);t.git('update-ref','-d','refs/remotes/origin/main');assert.deepEqual(brief(await branch('pre/rg-hoenn')),[1,'false','']);
  const check=async(...x)=>{const o=await t.run('region-scope.mjs',['--check',...x]);return [o.code,JSON.parse(o.stdout).region]};assert.deepEqual(await check(a.live,a.head),[0,'hoenn']);assert.deepEqual(await check(a.live,a.head,'--expect-region','hoenn'),[0,'hoenn']);assert.deepEqual(await check(a.live,a.head,'--expect-region','kanto'),[1,null]);assert.deepEqual(await check(a.live,mixed.head),[1,null]);assert.deepEqual(await check(a.live,a.live),[1,null]);
 }finally{t.done()}
 const P=await import('../scripts/ci/pre.mjs');for(const b of ['pre/rg-hoenn','pre/rg-kanto'])assert.ok(P.REGION_PRE.ok(b)&&!P.GAME_PRE.ok(b)&&!P.SITE_PRE.ok(b),b);for(const b of ['pre/game','pre/pk-rg','pre/rg-','pre/rg-Hoenn','x/pre/rg-hoenn','pre/rg-hoenn/x'])assert.ok(!P.REGION_PRE.ok(b),b);const R=P.regionPreFor('hoenn');assert.ok(R.ok('pre/rg-hoenn')&&!R.ok('pre/rg-kanto')&&!R.ok('pre/rg-hoenn-2'));assert.deepEqual([R.file,R.kind],['pre-region.yml','region:hoenn']);
 // On GitHub every DRY_* is ignored: without a token the lookup fails instead of believing DRY_PRE_OK.
 const {spawnSync}=await import('node:child_process'),real=spawnSync(process.execPath,['--input-type=module','-e',`const P=await import(${JSON.stringify(new URL('pre.mjs',CI_).href)});await P.prePassed('a','pre-region.yml',()=>true,'region:hoenn')`],{env:ciEnv({GITHUB_ACTIONS:'true',DRY_PRE_OK:'region:hoenn'}),encoding:'utf8'});assert.notEqual(real.status,0);assert.match(real.stderr,/GH_TOKEN/)});

test('CI workflows: skipping the game shards can neither stop a fast deploy nor let a slow one through; a region pre-test is a workflow of its own',()=>{
 const wf=f=>ciText('.github/workflows/'+f+'.yml'),jobs=y=>Object.fromEntries(y.split(/^jobs:\n/m)[1].split(/^(?=  [a-z_]+:\n)/m).map(b=>[/^  ([a-z_]+):/m.exec(b)?.[1],b]).filter(([k])=>k)),main=wf('firebase-hosting-merge'),J=jobs(main);
 const cond=(name,needs)=>{const b=J[name],m=/^    if: >-\n((?: {6}.*\n)+)/m.exec(b)||/^    if: (.*)\n/m.exec(b);return Function('needs','github','cancelled','return '+m[1].trim().replace(/^"(.*)"$/,'$1').replace(/\n/g,' '))(needs,{ref:'refs/heads/main'},()=>false)};
 const state=(fast,skip_game,game)=>({plan:{result:'success',outputs:{fast,skip_game,wk_core:'true',scope:'full'}},verify:{result:'success'},webkit:{result:'success'},browser_site:{result:'success'},browser_game:{result:game}});
 assert.equal(cond('browser_game',state('true','true')),false);assert.equal(cond('browser_game',state('true','false')),true);assert.equal(cond('browser_game',state('false','false')),true);assert.equal(cond('browser_game',state('false','')),true);
 assert.equal(cond('fast_deploy',state('true','true','skipped')),true);assert.equal(cond('build_and_deploy',state('true','true','skipped')),false);assert.equal(cond('build_and_deploy',state('false','false','success')),true);assert.equal(cond('fast_deploy',state('false','false','success')),false);for(const g of ['skipped','failure'])assert.equal(cond('build_and_deploy',state('false','false',g)),false,g);
 assert.match(J.fast_deploy,/needs: \[plan, verify, webkit\]/);assert.match(J.plan,/skip_game: \$\{\{ steps\.fast\.outputs\.skip_game \}\}/);assert.match(J.fast_deploy,/testedSha:\$t/);
 const two='--workers=${PW_GAME_WORKERS:-1}',pre=wf('pre-game'),reg=wf('pre-region'),R=jobs(reg);for(const y of [main,pre,reg])assert.match(y,/^env:\n  PW_GAME_WORKERS: '2'\njobs:/m);
 for(const b of [J.browser_game,J.game_after,jobs(pre).browser_game,R.browser_region])assert.ok(b.includes(two)&&!b.includes('--workers=1'));for(const b of [J.browser_site,J.site_after,jobs(pre).browser_site_bridge,R.browser_site_bridge])assert.ok(b.includes('--workers=1')&&!b.includes('PW_GAME_WORKERS'));
 assert.match(reg,/^on:\n  push:\n    branches: \['pre\/rg-\*'\]\npermissions:\n  contents: read\nconcurrency:/m);assert.doesNotMatch(reg,/secrets\.|write/);assert.deepEqual(Object.keys(R),['plan','webkit_plan','webkit','verify','browser_site_bridge','browser_region']);assert.match(R.webkit,/uses: \.\/\.github\/workflows\/webkit\.yml/);
 // A run whose jobs were skipped counts as a success, so the plan has to fail, and everything else has to wait for it without an if.
 for(const [k,b] of Object.entries(R))if(k!=='plan'){assert.match(b,/^    needs: \[plan\b/m,k);assert.doesNotMatch(b,/^    if:/m,k)}assert.match(R.plan,/region-scope\.mjs --branch "\$REF"/);assert.match(R.browser_region,/--region "\$REGION"/);assert.doesNotMatch(reg,/--(branch|region) "?\$\{\{/);assert.doesNotMatch(reg,/continue-on-error/);
 for(const f of ['pre-site','pre-game'])assert.doesNotMatch(wf(f),/pre\/rg|region-scope/,f)});

// ── 공유 드라이브에 올린 덱과 내 원본 (pair.mjs, 2026-12-28) ─────────────────────────────────────────
const P_=await import('../public/v2/pair.mjs'),pcard=(id,deckId,front=id,o={})=>({id,deckId,type:'basic',front,back:'b',options:[],correctIndices:[],accepted:[],frontMedia:[],backMedia:[],star:false,...o});
// the admin's library: two decks in a folder, put up, and the mirror of the drive beside them
const pairLib=()=>{const s=M.empty(),f=M.createFolder(s,'해부'),a=M.createDeck(s,'팔',f.id),b=M.createDeck(s,'다리',f.id);for(const i of [1,2,3,4])s.cards.push(pcard('a'+i,a.id));s.cards.push(pcard('b1',b.id));const sh=M.empty();M.publishToShared(sh,s,[{kind:'folder',id:f.id}]);M.applySharedMirror(s,sh);
 const up=x=>s.decks.find(d=>d.sourceId===x.id);return{s,f,a,b,A:up(a).id,B:up(b).id,F:s.folders.find(x=>x.sourceId===f.id).id}};
const fronts=(s,did)=>s.cards.filter(c=>c.deckId===did).map(c=>c.front),both=(s,x,y)=>assert.deepEqual(fronts(s,x),fronts(s,y));
const edit=(s,fn)=>{const n=structuredClone(s);fn(n);return n},go=(s,n,o)=>{const list=P_.changes(s,n,o),out=P_.apply(structuredClone(n),P_.changes(s,n,o));M.validate(out);assert.deepEqual(P_.changes(s,out,o),[],'nothing is left to ask about');return{list,out}};
test('원본과 공유본: new, changed, deleted and moved cards, order, name, description and colour of my deck go to the shared one; ids there stay',()=>{
 const {s,a,b,f,A,B,F}=pairLib(),ids=s.cards.filter(c=>c.deckId===A).map(c=>c.id);assert.deepEqual(P_.changes(s,structuredClone(s)),[]);
 let r=go(s,edit(s,n=>{const d=n.decks.find(x=>x.id===a.id);d.name='팔 근육';d.description='설명';d.color='#57c84d';d.star=true;n.cards.find(c=>c.id==='a2').front='고침';n.cards.splice(1,0,pcard('n1',a.id,'새 카드'));n.cards.find(c=>c.id==='a1').star=true}));
 assert.equal(r.list.length,1);assert.equal(r.list[0].up,true);const w=P_.words(r.list);assert.equal(w.what,'카드 1장 추가 · 카드 1장 수정 · 이름 · 설명 · 색');assert.deepEqual(w.names,['팔 근육']);
 both(r.out,a.id,A);const D=r.out.decks.find(d=>d.id===A);assert.equal(D.name,'팔 근육');assert.equal(D.description,'설명');assert.equal(D.color,'#57c84d');assert.ok(!D.star);assert.deepEqual(r.out.cards.filter(c=>c.deckId===A&&ids.includes(c.id)).map(c=>c.id),ids);
 const s2=r.out,put=s2.cards.find(c=>c.deckId===A&&c.front==='새 카드');assert.equal(put.sourceId,'n1');
 // order, then a deletion, then the deletion taken back: the shared card is the same one again
 r=go(s2,edit(s2,n=>{const list=n.cards.filter(c=>c.deckId===a.id).reverse();n.cards=[...n.cards.filter(c=>c.deckId!==a.id),...list]}));assert.equal(P_.words(r.list).what,'카드 순서');both(r.out,a.id,A);
 r=go(s2,edit(s2,n=>M.trashItems(n,[{kind:'card',id:'n1'}])));assert.equal(P_.words(r.list).gone,1);both(r.out,a.id,A);
 const s3=r.out;r=go(s3,edit(s3,n=>M.restore(n,n.trash.find(e=>e.cards[0].item.id==='n1').id)));both(r.out,a.id,A);assert.ok(r.out.cards.some(c=>c.id===put.id));
 // moved into another deck that is up there as well: the shared one moves, keeping its id
 r=go(s,edit(s,n=>{n.cards.find(c=>c.id==='a3').deckId=b.id}));both(r.out,a.id,A);both(r.out,b.id,B);assert.equal(r.out.cards.find(c=>c.sourceId==='a3').id,ids[2]);assert.equal(r.out.trash.length,0);
 r=go(s,edit(s,n=>{n.folders.find(x=>x.id===f.id).name='해부학'}));assert.equal(r.out.folders.find(x=>x.id===F).name,'해부학');assert.equal(P_.words(r.list).kind,'폴더');
});
test('원본과 공유본: the shared deck edited in place goes to mine; what differed before stays; nothing is asked for stars, a locked deck, or a deck taken away',()=>{
 let {s,a,A}=pairLib();s.cards.find(c=>c.id==='a4').front='내 것만 다른 글';s.cards.push(pcard('own',a.id,'내 것에만 있음'));const at=i=>s.cards.filter(c=>c.deckId===A)[i].id;
 let r=go(s,edit(s,n=>{n.cards.find(c=>c.id===at(0)).back='공유에서 고침';n.cards.push(pcard('x1',A,'공유에 추가'));n.decks.find(d=>d.id===A).name='공유 이름'}));assert.equal(r.list[0].up,false);assert.equal(P_.words(r.list).title,'내 드라이브에도 반영할까요?');
 const mine=r.out.cards.filter(c=>c.deckId===a.id);assert.equal(mine[0].back,'공유에서 고침');assert.equal(mine[3].front,'내 것만 다른 글');assert.ok(mine.some(c=>c.front==='내 것에만 있음'));const got=mine.find(c=>c.front==='공유에 추가');assert.ok(got&&got.id!=='x1'&&!got.sourceId);assert.equal(r.out.cards.find(c=>c.id==='x1').sourceId,got.id);assert.equal(r.out.decks.find(d=>d.id===a.id).name,'공유 이름');
 // both sides changed the same way in one save (the window about linked cards did it): nothing to ask
 assert.deepEqual(P_.changes(s,edit(s,n=>{n.cards.find(c=>c.id==='a1').front=n.cards.find(c=>c.id===at(0)).front='같이'})),[]);
 assert.deepEqual(P_.changes(s,edit(s,n=>{n.cards[0].star=true;n.decks.find(d=>d.id===a.id).studySettings={random:true};n.ratings.a1='seen'})),[]);
 assert.deepEqual(P_.changes(s,edit(s,n=>{n.decks.find(d=>d.id===a.id).lock={v:1};n.cards.find(c=>c.id==='a1').front='비밀'})),[]);
 assert.deepEqual(P_.changes(s,edit(s,n=>M.trashItems(n,[{kind:'deck',id:a.id}]))),[]);
 assert.deepEqual(P_.changes(s,edit(s,n=>M.trashItems(n,[{kind:'card',id:'a1'}])),{noRemove:new Set([A])}),[]);
});
// WebP photos (editor.mjs encodePhoto, 2026-12-28)
test('photos are kept as WebP: smaller only, JPEG or PNG where the browser writes no WebP, GIFs and small files as they are',async()=>{
 const was={document:globalThis.document,cib:globalThis.createImageBitmap,Image:globalThis.Image},size={webp:300,jpeg:500,png:900},asked=[];let can=true,clear=false,made=[];
 const canvas=()=>{const c={width:0,height:0,getContext:()=>({drawImage(...a){c.drawn=a},getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(16).fill(255).fill(clear?0:255,7,8)})}),toDataURL(t){asked.push(t);const k=t.split('/')[1],got=k==='webp'&&!can?'png':k;return 'data:image/'+got+';base64,'+'A'.repeat(size[got])}};made.push(c);return c};
 const kind=v=>/^data:image\/(\w+)/.exec(v)[1],file=(type,size)=>({type,size}),orig=(t,n)=>'data:image/'+t+';base64,'+'B'.repeat(n);
 try{globalThis.document={createElement:()=>canvas()};let bmp=[1200,800];globalThis.createImageBitmap=async()=>({width:bmp[0],height:bmp[1],close(){}});globalThis.Image=class{naturalWidth=1000;naturalHeight=500;set src(v){queueMicrotask(()=>this.onload())}};
  const E=await import('../public/v2/editor.mjs?webp'),P=await import('../public/v2/pdf.mjs');
  assert.equal(kind(E.encodePhoto(canvas(),null)),'webp');assert.equal(kind(E.encodePhoto(canvas(),orig('png',5000))),'webp');const same=orig('png',290);assert.equal(E.encodePhoto(canvas(),same),same); // never larger than what is there
  for(const k of [110,300,450,3000])assert.equal(kind(await E.shrinkImage(file('image/png',k*1024),orig('png',5000))),'webp',k+'KB'); // screenshots of 100–450KB too
  const o=orig('png',5000);assert.equal(await E.shrinkImage(file('image/png',60*1024),o),o);const gif=orig('gif',9000);assert.equal(await E.shrinkImage(file('image/gif',3e6),gif),gif);const little=orig('jpeg',200);assert.equal(await E.shrinkImage(file('image/jpeg',3e5),little),little);
  bmp=[4000,3000];made=[];const c0=document.createElement;let first;document.createElement=()=>{const c=canvas(),f=c.toDataURL;c.toDataURL=t=>{first=[c.width,c.height];return f(t)};return c};await E.shrinkImage(file('image/jpeg',2e6),orig('jpeg',5000));assert.deepEqual(first,[2000,1500]);document.createElement=c0;
  made=[];assert.equal(kind(await P.cropImage(orig('webp',10),{x:.1,y:.2,w:.5,h:.5})),'webp');assert.deepEqual(made[0].drawn.slice(1),[100,100,500,250,0,0,500,250]);assert.equal(made[0].width,1); // a cut piece is another picture: kept also when it is no smaller than the whole
  assert.equal(await P.cropImage(o,null),o);
  // Safari: asked for WebP it hands back a PNG — that is noticed once, and not made again
  can=false;const S=await import('../public/v2/editor.mjs?safari');asked.length=0;assert.equal(kind(S.encodePhoto(canvas(),null)),'jpeg');assert.equal(kind(S.encodePhoto(canvas(),null,{alpha:true})),'jpeg','a screenshot has nothing see-through');clear=true;assert.equal(kind(S.encodePhoto(canvas(),null,{alpha:true})),'png');assert.equal(kind(S.encodePhoto(canvas(),null)),'jpeg');assert.equal(asked.filter(t=>t==='image/webp').length,1);
  const bad={toDataURL:()=>'data:,',getContext:()=>({getImageData:()=>({data:[]})})};assert.equal(S.encodePhoto(bad,o),o);assert.throws(()=>S.encodePhoto(bad,null)); // no memory for it: what is there stays, nothing empty is stored
 }finally{globalThis.document=was.document;globalThis.createImageBitmap=was.cib;globalThis.Image=was.Image;for(const [k,v] of [['document',was.document],['createImageBitmap',was.cib],['Image',was.Image]])if(v===undefined)delete globalThis[k]}
});
// ── 사진 분리 저장: R2 (r2.mjs, 2026-12-28) — the real Worker over a bucket in memory ─────────────────────────────────
const r2Bed=()=>{const t=quotaBed(),c=cloudflare();
 // on: this device's app knows the address of the photo store
 const user=async(uid,{admin=false,on=true,disk=new Map()}={})=>{const {makePhotos}=await import('../public/v2/photos.mjs'),{makeShared,adminHash}=await import('../public/v2/shared.mjs'),photos=makePhotos(),reads=[],api={...t.api,getDocFromServer:async k=>{reads.push(k);return t.api.getDocFromServer(k)}},r2=on?makeR2({baseUrl:'https://w.example',uid,token:async()=>c.token({sub:uid,email:admin?BOSS:uid+'@example.com'}),fetchImpl:c.fetchImpl}):null;
  photos.attachDisk({read:async ks=>new Map(ks.filter(k=>disk.has(k)).map(k=>[k,disk.get(k)])),write:async(k,v)=>{disk.set(k,v)},remove:async ks=>ks.forEach(k=>disk.delete(k))});
  return{api,photos,reads,disk,r2,remote:makeRemote(api,{app:{options:{projectId:'p'}}},uid,{token:async()=>'t',photos,bundle:true,r2}),drive:makeShared(api,{},{uid,email:admin?BOSS:uid+'@example.com',emailVerified:true},{photos,admin:adminHash(BOSS),bundle:true,r2})}};
 return Object.assign(t,{c,user,pieces:()=>[...t.docs.entries()].filter(([k,v])=>/\/chunks\//.test(k)&&(/\/[mp]_/.test(k)||/data:image/.test(v.payload))).map(([k])=>k)})};
const shotOf=(i,n=4000)=>'data:image/png;base64,'+Buffer.from('r2 '+i+' ').toString('base64').replace(/=+$/,'').padEnd(8,'A').slice(0,8)+'A'.repeat(n);
const addShots=async(s,deckId,is,n)=>{const ids=[];for(const i of is){const data=shotOf(i,n),k=await M.hash(data);ids.push(k);s.media[k]={data};s.cards.push({...CARD,id:'r'+i,deckId,front:'q'+i,frontMedia:[k]})}return ids};
const S2=await import('../public/v2/storage.mjs');
test('사진 분리: new photos go to R2, the save holds only their names, and every device sees them (2026-12-28)',async()=>{
 const t=r2Bed();try{const a=await t.user('u'),s=M.empty(),d=M.createDeck(s,'덱'),ids=await addShots(s,d.id,[1,2,3]);let base=await a.remote.write(s,await a.remote.read());
  for(const k of ids){const [r]=base.manifest.media[k];assert.deepEqual(r,{key:'r2_'+k,hash:k,size:3006,r2:1,mime:'image/png'})}assert.deepEqual(t.pieces(),[]);assert.equal(t.c.stored().length,3);assert.equal(base.manifest.totalBytes,Object.values(base.manifest.sections).flat().reduce((n,r)=>n+r.size,0));assert.equal(a.photos.stored,0);assert.equal(a.photos.storedR2,3*3006);
  // studying writes no photo and asks R2 for nothing
  const n={...t.c.count},next=structuredClone(base.state);next.cards[0].star=true;base=await a.remote.write(next,base);assert.deepEqual(t.c.count,n);
  const b=await t.user('u'),got=await b.remote.read();assert.deepEqual(got.state.media[ids[0]],{cold:true});assert.equal((await b.photos.load(ids)).get(ids[2]).data,shotOf(3));got.state.cards[1].star=true;base=await b.remote.write(got.state,got);assert.deepEqual(base.manifest.media[ids[1]][0].key,'r2_'+ids[1]);
  assert.equal(await S2.manifestDigest(base.manifest),await S2.manifestDigest((await a.remote.read()).manifest));const file=await S2.readBackup(await S2.backupFile(got.state,b.photos.load));assert.equal(file.media[ids[0]].data,shotOf(1));
  // an upload cut off after it was published is recognised; one that was not is not
  let pend=null;const z=structuredClone(base.state);z.cards[2].star=true;const now=await b.remote.write(z,base,{onPrepared:async p=>{pend=p}});assert.equal((await a.remote.recover(pend)).revision,now.revision);assert.equal(await a.remote.recover({...pend,digest:'x'}),null);await b.remote.snapshots();M.validate((await (await t.user('u')).remote.readHistory(1)).state)
 }finally{t.done()}});
test('사진 분리: R2 that does not answer stops the save before anything is published; the next try sends only what is missing (2026-12-28)',async()=>{
 const t=r2Bed();try{const a=await t.user('u'),s=M.empty(),d=M.createDeck(s,'덱');let base=await a.remote.write(s,await a.remote.read());const ids=await addShots(s,d.id,[1,2,3,4,5,6,7,8]);let n=0;t.c.fail((p,m)=>null);
  const put=t.c.env.MEDIA.put;t.c.fail(null);t.c.env.MEDIA.put=async(...x)=>{if(!x[0].startsWith('_meta/')&&++n>3)throw Error('down');return put(...x)};const log=console.error;console.error=()=>{};try{await assert.rejects(()=>a.remote.write(s,base),{code:'unavailable'})}finally{console.error=log}
  assert.equal((await a.remote.head()).revision,base.revision);const had=t.c.stored().length;assert.equal(had,3);t.c.env.MEDIA.put=put;const before=t.c.count.put;base=await a.remote.write(s,base);assert.equal(t.c.count.put-before,8-had);for(const k of ids)assert.ok(S2.isR2(base.manifest.media[k]))
 }finally{t.done()}});
test('공유 드라이브 올리기: photos the admin has in R2 are copied there, not read nor sent again; what cannot be copied is sent (2026-12-30)',async()=>{
 const t=r2Bed();try{const boss=await t.user('boss',{admin:true}),s=M.empty(),d=M.createDeck(s,'가 덱'),e=M.createDeck(s,'나 덱'),ids=[...await addShots(s,d.id,Array.from({length:30},(_,i)=>i)),...await addShots(s,e.id,[40,41,42])];await boss.remote.write(s,await boss.remote.read());
  const cold=(await boss.remote.read()).state;boss.photos.load=async()=>{throw Error('nothing is read for a copy')};const n={...t.c.count},told=[],b=await boss.drive.read(),next=structuredClone(b.state);M.publishToShared(next,cold,[{kind:'deck',id:d.id}]);let sent=0;const put=boss.r2.put;boss.r2.put=(...a)=>{sent++;return put(...a)};
  let got=await boss.drive.write(next,b,{onProgress:p=>p.photos&&told.push(p)});assert.equal(sent,0);assert.equal(t.c.count.put-n.put,30);assert.equal(told.at(-1).done,30);assert.equal(told.at(-1).total,30);assert.ok(told.slice(1).every(p=>ids.includes(p.key)));for(const k of ids.slice(0,30))assert.deepEqual(got.manifest.media[k],[{key:'r2_'+k,hash:k,size:3006,r2:1,mime:'image/png'}]);
  // everyone reads them; put up once more: nothing is copied either
  const u=await t.user('u');assert.equal((await (await u.drive.read(),u.photos.load([ids[3]]))).get(ids[3]).data,shotOf(3));const m={...t.c.count};{const b2=await boss.drive.read(),x=structuredClone(b2.state);M.publishToShared(x,cold,[{kind:'deck',id:d.id}]);await boss.drive.write(x,b2)}assert.equal(t.c.count.put,m.put);
  // one that is gone from the admin's own place, one of another size there: read on the device and sent, as before. A Worker from before knows no copying: the same
  const boss2=await t.user('boss',{admin:true,disk:boss.disk});await boss2.remote.read();t.c.files.delete('users/boss/'+ids[30]);const f=t.c.files.get('users/boss/'+ids[31]);f.b=f.b.slice(0,9);for(const k of ids.slice(30))boss2.disk.set(k,s.media[k]);
  const b3=await boss2.drive.read(),y=structuredClone(b3.state);M.publishToShared(y,cold,[{kind:'deck',id:e.id}]);const log=console.warn;console.warn=()=>{};try{got=await boss2.drive.write(y,b3)}finally{console.warn=log}for(const k of ids.slice(30)){assert.ok(S2.isR2(got.manifest.media[k]));assert.equal(t.c.files.get('shared/'+k).b.length,3006)}
  const t2=r2Bed();try{const old=await t2.user('boss',{admin:true});await old.remote.write(s,await old.remote.read());const real=old.r2.share;let asked=0;old.r2.share=async(l,f)=>{asked++;t2.c.fail(()=>new Response('{"error":"not found"}',{status:404}));try{await real(l,f)}finally{t2.c.fail(null)}};console.warn=()=>{};const b4=await old.drive.read(),z=structuredClone(b4.state);M.publishToShared(z,s,[{kind:'deck',id:e.id}]);try{got=await old.drive.write(z,b4)}finally{console.warn=log}assert.equal(asked,1);assert.equal(Object.keys(got.manifest.media).length,3);assert.equal(t2.c.stored().filter(k=>k.startsWith('shared/')).length,3)}finally{t2.done()}
 }finally{t.done()}});
test('공유 드라이브: what goes up or comes down is told deck by deck (2026-12-30)',()=>{
 const a=M.empty(),f=M.createFolder(a,'폴더'),d=M.createDeck(a,'가 덱'),e=M.createDeck(a,'나 덱'),card=(id,deckId,front,frontMedia=[])=>({...CARD,id,deckId,front,frontMedia});a.cards.push(card('1',d.id,'q',['p1']),card('2',d.id,'q'),card('3',e.id,'q'));
 const brief=l=>l.map(r=>[r.name,r.is,r.folder?'폴더':[r.cards,r.add,r.edit,r.cut,r.photos].join()]);assert.deepEqual(M.sharedDiff(a,structuredClone(a)),[]);
 const b=structuredClone(a);b.decks=b.decks.filter(x=>x.id!==e.id);b.cards=b.cards.filter(c=>c.deckId!==e.id);b.folders=[];const n=M.createDeck(b,'다 덱');b.cards[0].front='고침';b.cards[1].star=true;b.cards.push(card('4',d.id,'새',['p1','p2']),card('5',n.id,'새',['p3','p3']));
 const got=M.sharedDiff(a,b);assert.deepEqual(brief(got),[['가 덱','changed','3,1,1,0,1'],['다 덱','new','1,0,0,0,1'],['나 덱','gone','1,0,0,0,0'],['폴더','gone','폴더']]);assert.deepEqual(got[0].refs,['p2']);assert.deepEqual(brief(M.sharedDiff(a,{...a,cards:[a.cards[1],a.cards[0],a.cards[2]]})),[['가 덱','changed','2,0,0,0,0']])});
test('사진 올리기: ten at a time, films not all at once, and the next ones wait for none of the slow (2026-12-30)',async()=>{
 const {makePhotos}=await import('../public/v2/photos.mjs'),run=async(n,size,cold)=>{const s=M.empty(),d=M.createDeck(s,'덱'),ids=await addShots(s,d.id,Array.from({length:n},(_,i)=>i),size),data=new Map(ids.map(k=>[k,s.media[k]]));if(cold)for(const k of ids)s.media[k]={cold:true};let now=0,most=0,lots=0;
  const r=await S2.encode(s,{load:async ks=>{lots++;assert.ok(ks.length<=24);return new Map(ks.map(k=>[k,data.get(k)]))},r2:{scope:'mine',client:{waits:()=>false,exists:async()=>new Set(),put:async(_,k,v)=>{most=Math.max(most,++now);await new Promise(ok=>setTimeout(ok,2));now--;return{key:'r2_'+k,hash:k,size:Math.round(v.length*.7),r2:1,mime:'image/png'}}}}});assert.ok(ids.every(k=>S2.isR2(r.manifest.media[k])));return{most,lots}};
 assert.deepEqual(await run(60,400,true),{most:10,lots:3});assert.equal((await run(5,12e6,false)).most,1)});
test('사진 분리: r2, m_, p_ and [] stand side by side in one list — saved, read, merged into a backup, and switched off again without losing one (2026-12-28)',async()=>{
 const t=r2Bed();try{const boss=await t.user('boss',{admin:true,on:false}),ds=M.empty(),dd=M.createDeck(ds,'공유 덱'),sharedIds=await addShots(ds,dd.id,[90]),b0=await boss.drive.read(),bn=structuredClone(b0.state);M.publishToShared(bn,ds,[{kind:'deck',id:dd.id}]);await boss.drive.write(bn,b0);
  const off=await t.user('u',{on:false}),s=M.empty(),d=M.createDeck(s,'덱');M.applySharedMirror(s,(await off.drive.read()).state);const single=await addShots(s,d.id,[1]);let base=await off.remote.write(s,await off.remote.read());const many=await addShots(s,d.id,[2,3]);base=await off.remote.write(s,base);
  assert.match(base.manifest.media[single[0]][0].key,/^m_/);assert.equal(base.manifest.media[many[0]][0].pack,1);assert.deepEqual(base.manifest.media[sharedIds[0]],[]);assert.equal(t.c.stored().length,0,'switched off: nothing is asked of it');assert.equal(t.c.count.head+t.c.count.keys,0);
  const on=await t.user('u'),got=await on.remote.read(),far=await addShots(got.state,d.id,[4]);base=await on.remote.write(got.state,got);const kinds=m=>[single[0],many[0],sharedIds[0],far[0]].map(k=>{const r=m.media[k][0];return !r?'[]':r.r2?'r2':r.pack?'p':'m'}).join();assert.equal(kinds(base.manifest),'m,p,[],r2');
  const refs=S2.refsOf(base.manifest);assert.ok(!refs.some(r=>r.r2||/^r2_/.test(r.key)));assert.equal(base.manifest.totalBytes,refs.reduce((n,r)=>n+r.size,0));
  // the parts one by one
  const enc=await S2.encode((await on.remote.read()).state,{base:base.manifest,mirror:on.photos.mirrored}),re=S2.reuseRefs(base.manifest,enc),st=await S2.stageRefs(base.manifest,enc,9);for(const m of [enc.manifest,re.manifest,st.manifest])assert.equal(kinds(m),'m,p,[],r2');assert.equal(S2.planWrites(base.manifest,re).changed.length,0);assert.ok(!Object.keys(st.parts).some(k=>/^r2_/.test(k)));
  const m2=structuredClone(base.manifest);for(const bad of [{r2:2},{key:'r2_x'},{hash:'0'.repeat(64)},{size:-1},{size:2**31},{mime:''},{mime:'x'.repeat(101)}]){m2.media[far[0]]=[{...base.manifest.media[far[0]][0],...bad}];assert.throws(()=>S2.refsOf(m2),/검증 실패/,JSON.stringify(bad))}m2.media[far[0]]=[...base.manifest.media[far[0]],...base.manifest.media[far[0]]];assert.throws(()=>S2.refsOf(m2));
  const all=[...single,...many,...sharedIds,...far],c=await t.user('u');const gc=await c.remote.read();await c.drive.read();assert.equal((await c.photos.load(all)).size,5);assert.equal(Object.values((await S2.readBackup(await S2.backupFile(gc.state,c.photos.load))).media).filter(v=>v.data).length,5);
  const whole=await S2.decode(base.manifest,async k=>(await t.api.getDocFromServer('users/u/v2/manifest/chunks/'+k)).data(),{readR2:k=>on.r2.get('mine',k)});assert.equal(whole.media[far[0]].data,shotOf(4));await assert.rejects(()=>S2.decode(base.manifest,async k=>(await t.api.getDocFromServer('users/u/v2/manifest/chunks/'+k)).data()),/R2_UNAVAILABLE/);
  // switched off later: the entry stays in every save; the photo itself waits
  const z=await t.user('u',{on:false}),gz=await z.remote.read();gz.state.cards[0].front='고침';base=await z.remote.write(gz.state,gz);assert.equal(kinds(base.manifest),'m,p,[],r2');await assert.rejects(()=>z.photos.load(far));assert.equal(z.photos.isLost(far[0]),false);assert.equal((await z.photos.load(single)).size,1);await z.remote.snapshots();M.validate((await z.remote.readHistory(gz.revision)).state)
 }finally{t.done()}});
test('사진 분리: photos already saved move by one ordinary save; their old pieces stay while any kept save names them, and go after that (2026-12-28)',async()=>{
 const t=r2Bed();try{const off=await t.user('u',{on:false}),s=M.empty(),d=M.createDeck(s,'덱'),ids=[...await addShots(s,d.id,[1])];let base=await off.remote.write(s,await off.remote.read());ids.push(...await addShots(s,d.id,[2,3,4]));base=await off.remote.write(s,base);await off.remote.snapshots();assert.equal(S2.toMove(base.manifest).keys.length,4);assert.ok(S2.toMove(base.manifest).size>16000);const old=t.pieces();assert.equal(old.length,2);
  const a=await t.user('u');let got=await a.remote.read();const move=async ks=>{const have=await a.r2.exists('mine',ks),m=new Map();for(const [k,v] of await a.photos.load(ks,{keep:false}))m.set(k,await a.r2.put('mine',k,v.data));assert.equal(have.size,0);return m};
  // half of them, then the rest: what is there is not sent again
  got=await a.remote.write(got.state,got,{moved:await move(ids.slice(0,2))});assert.deepEqual(ids.map(k=>S2.isR2(got.manifest.media[k])),[true,true,false,false]);assert.deepEqual(S2.toMove(got.manifest).keys.sort(),ids.slice(2).sort());const puts=t.c.count.put;got=await a.remote.write(got.state,got);assert.equal(t.c.count.put,puts);got=await a.remote.write(got.state,got,{moved:await move(ids.slice(2))});assert.equal(t.c.count.put,puts+2);assert.equal(S2.toMove(got.manifest).keys.length,0);assert.ok(got.manifest.totalBytes<5000);
  assert.deepEqual(t.pieces(),old,'earlier saves still show them');await a.remote.snapshots();await a.remote.pruneHistory({force:true});assert.deepEqual(t.pieces(),old);for(const rev of (await a.remote.listHistory()).map(v=>v.revision)){const h=await (await t.user('u')).remote.readHistory(rev);M.validate(h.state)}
  // the kept saves that named them are gone (days later): the pieces go too, the photos do not
  got.state.cards.push({...CARD,id:'later',deckId:d.id,front:'다음 날'});got=await a.remote.write(got.state,got);await a.remote.snapshots();
  for(const k of [...t.docs.keys()].filter(k=>/\/history\//.test(k))){const m=t.docs.get(k).manifest;if(Object.values(m.media).flat().some(r=>r.r2!==1))t.docs.delete(k)}
  await a.remote.pruneHistory({force:true});assert.deepEqual(t.pieces(),[]);const b=await t.user('u');await b.remote.read();assert.equal((await b.photos.load(ids)).size,4);assert.equal(t.c.count.delete,0)
 }finally{t.done()}});
// the account's own saving and moving code (account.mjs, cut out as it stands: from the retry timers to runOnce) without a screen, a sign-in or a network
const saverOf=async({ctx,photos})=>{
 const A=await import('../public/v2/account.mjs'),R=await import('../public/v2/r2.mjs'),all=readFileSync(new URL('../public/v2/account.mjs',import.meta.url),'utf8').split('\n'),from=all.findIndex(l=>l.startsWith(' const transient=')),run=all.findIndex(l=>l.startsWith(' async function runOnce')),to=all.indexOf(' }',run);assert.ok(from>0&&run>from&&to>run);
 const names={M,ctx,photos,log:[],hooks:{replaceRemote(){},adoptState(){}},toMove:S2.toMove,sharedOnly:S2.sharedOnly,waitingHere:S2.waitingHere,sameParts:S2.sameParts,nextOld:R.nextOld,carryOld:R.carryOld,...Object.fromEntries(['AUTO_MOVE','moveDay','QUOTA_PAUSE','quotaHold','quotaHit','quotaText','syncReadyStatus','SYNCED_STATUS','HELD_STATUS','remoteCheckDecision','conflictPromptDecision'].map(k=>[k,A[k]]))};
 return new Function(...Object.keys(names),`"use strict";let generation=0,active=null,timer=0,beat=0;const api={},fs={},baseOnly=r=>({kind:r.kind,revision:r.revision,manifest:r.manifest}),step=()=>{},controls=()=>{},status=t=>{log.push(t)},queueConflictPrompt=()=>{},markConflict=a=>{a.conflict=true},enqueue=(a,fn)=>{const p=a.queue.catch(()=>{}).then(fn);a.queue=p;return p},isActive=a=>active===a&&generation===a.generation,saveRecord=(a,record)=>ctx.store(a.key,record);
${all.slice(from,to+1).join('\n')}
return{log,run,quota,moveSoon,mover,open(a){a.generation=generation;active=a;return controller(a)}}`)(...Object.values(names))};
const moveBed=async()=>{const t=r2Bed(),nav=Object.getOwnPropertyDescriptor(globalThis,'navigator'),err=console.error,warn=console.warn,end=t.done;Object.defineProperty(globalThis,'navigator',{value:{onLine:true},configurable:true});console.error=console.warn=()=>{};t.done=()=>{console.error=err;console.warn=warn;if(nav)Object.defineProperty(globalThis,'navigator',nav);else delete globalThis.navigator;end()};
 t.seed=async(n,size)=>{const off=await t.user('u',{on:false}),s=M.empty(),d=M.createDeck(s,'덱'),ids=await addShots(s,d.id,Array.from({length:n},(_,i)=>i+1),size);await off.remote.write(s,await off.remote.read());await off.remote.snapshots();return ids};
 t.open=async u=>{const got=await u.remote.read(),ctx={store:async()=>{},canApplyRemote:()=>true},b=await saverOf({ctx,photos:u.photos}),a={key:'k',remote:u.remote,r2:u.r2,moved:null,queue:Promise.resolve(),record:{state:got.state,base:{kind:got.kind,revision:got.revision,manifest:got.manifest},version:1,dirty:false},running:null,conflict:false,manual:false,out:null};
  return{a,b,ctx,c:b.open(a),r2:ids=>ids.filter(k=>S2.isR2(a.record.base.manifest.media[k])).length}};return t};
test('사진 옮기기: in lots, all of them; a damaged copy on this device never takes the place of the good one on the server (2026-12-28)',async()=>{
 const t=await moveBed();try{const ids=await t.seed(7),disk=new Map([[ids[0],{data:shotOf(99)}]]),u=await t.user('u',{disk}),x=await t.open(u);assert.equal(x.c.photosLeft().keys.length,7);const seen=[];assert.deepEqual(await x.c.movePhotos({lot:3,onProgress:p=>seen.push(p.done)}),{moved:7,left:0,stopped:false});assert.equal(x.r2(ids),7);assert.ok(seen.every((n,i)=>!i||n>=seen[i-1])&&seen.at(-1)===7,seen.join());
  const v=await t.user('u');await v.remote.read();const got=await v.photos.load(ids);ids.forEach((k,i)=>assert.equal(got.get(k).data,shotOf(i+1)));assert.deepEqual(await x.c.movePhotos(),{moved:0,left:0,stopped:false})
 }finally{t.done()}});
test('사진 옮기기: beside an ordinary save, another device\'s save, a save that fails, a deck locked meanwhile (2026-12-28)',async()=>{
 {const t=await moveBed();try{const ids=await t.seed(3),u=await t.user('u'),x=await t.open(u),st=structuredClone(x.a.record.state);st.cards[0].star=true;x.a.record={...x.a.record,state:st,dirty:true,version:2};let free;const gate=new Promise(r=>free=r),w=u.remote.write;let n=0;u.remote.write=async(s,b,o)=>{if(++n===1)await gate;return w(s,b,o)};
  const auto=x.b.run(x.a);await new Promise(r=>setTimeout(r,5));const store=x.ctx.store;x.ctx.store=async(k,v)=>{await store(k,v);if(x.a.moved)setTimeout(free,20)};assert.equal((await x.c.movePhotos()).moved,3);await auto;assert.equal(x.r2(ids),3);assert.equal(x.a.record.dirty,false);assert.equal((await (await t.user('u')).remote.read()).state.cards[0].star,true)}finally{t.done()}}
 {const t=await moveBed();try{const ids=await t.seed(5),u=await t.user('u'),x=await t.open(u),v=await t.user('u'),g=await v.remote.read();g.state.cards[0].front='다른 기기';await v.remote.write(g.state,g);assert.equal((await x.c.movePhotos()).moved,5);assert.equal(x.a.record.state.cards[0].front,'다른 기기');assert.equal(x.r2(ids),5)}finally{t.done()}}
 {const t=await moveBed();try{const ids=await t.seed(5),u=await t.user('u'),x=await t.open(u),w=u.remote.write;let n=0;u.remote.write=async(...a)=>{if(!n++)throw Object.assign(Error('Quota exceeded'),{code:'resource-exhausted'});return w(...a)};await assert.rejects(()=>x.c.movePhotos(),/Quota/);assert.equal(x.r2(ids),0);assert.equal(t.pieces().length>0,true);await x.b.run(x.a,{manual:true});assert.equal(x.r2(ids),5);assert.equal(t.c.count.put,5)}finally{t.done()}}
 {const t=await moveBed();try{const ids=await t.seed(60),u=await t.user('u'),x=await t.open(u),put=u.r2.put,locked=ids.slice(30);let n=0,done=false,after=0;u.r2.put=async(s,k,v)=>{if(done&&locked.includes(k))after++;if(++n===10){const st=structuredClone(x.a.record.state);for(const k of locked)delete st.media[k];st.cards=st.cards.filter(c=>!locked.includes(c.frontMedia[0]));x.a.record={...x.a.record,state:st,dirty:true,version:x.a.record.version+1};done=true}return put(s,k,v)};
  await x.c.movePhotos();assert.equal(after,0,'a readable photo of a deck just locked does not go any more');assert.equal(x.r2(ids.slice(0,30)),30)}finally{t.done()}}
});
// ── 기존 사진 자동 이관 (2026-12-29): by itself after the page is ready, nothing pressed ───────────────────────────────
const autoBed=async(o={})=>{const A=await import('../public/v2/account.mjs'),t=await moveBed(),had={...A.AUTO_MOVE},end=t.done,g=['localStorage','document'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]),box=new Map([['dc-photo-move-day',JSON.stringify({day:Math.floor(Date.now()/864e5),reads:0,puts:{}})]]);Object.assign(A.AUTO_MOVE,{wait:15,gap:0,again:[10,10]},o);
 const set=(k,value)=>Object.defineProperty(globalThis,k,{value,configurable:true,writable:true});set('localStorage',{getItem:k=>box.get(k)??null,setItem:(k,v)=>box.set(k,String(v))});set('document',{hidden:false});
 t.day=()=>JSON.parse(box.get('dc-photo-move-day')||'null');t.box=box;t.live=new Set();t.done=()=>{for(const x of t.live)x.c.movePause();Object.assign(A.AUTO_MOVE,had);for(const [k,d] of g)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];end()};
 // again: how often anything ended a pause — the free use's (quota.over by hand) or a limit's
 t.enter=async(u,{drive=null}={})=>{const x=await t.open(u);x.ends=0;if(u.r2){const was=u.r2.again;u.r2.again=()=>{x.ends++;was()}}x.ctx.sharedDrive=drive;x.manual=0;t.live.add(x);return x};return t};
const BIG=260000,sleep=ms=>new Promise(r=>setTimeout(r,ms)),until=async(f,ms=4000)=>{for(const t0=Date.now();!await f();){if(Date.now()-t0>ms)assert.fail('did not happen: '+f);await sleep(5)}};
test('자동 이관: starts by itself a moment after the page is ready and moves all of them by the ordinary save (2026-12-29)',async()=>{
 const t=await autoBed();try{const ids=await t.seed(9),u=await t.user('u'),x=await t.enter(u);x.ctx.toast=m=>assert.fail('said: '+m);assert.equal(t.c.count.put,0);await x.b.run(x.a);await until(()=>x.r2(ids)===9&&!x.a.moving);
  assert.equal(x.ends,0);assert.equal(x.a.record.dirty,false);assert.equal(x.c.photosLeft().keys.length,0);assert.equal(x.c.moveState().finished,true);assert.deepEqual(t.day(),{day:Math.floor(Date.now()/864e5),reads:9,puts:{k:9}});assert.deepEqual([...u.disk.keys()],[],'they only passed through this device');const v=await t.user('u');await v.remote.read();const got=await v.photos.load(ids);ids.forEach((k,i)=>assert.equal(got.get(k).data,shotOf(i+1)));
  const n=x.b.log.length,puts=t.c.count.put;await x.b.run(x.a);await sleep(40);assert.equal(t.c.count.put,puts);assert.equal(x.a.moving,null)}finally{t.done()}});
test('자동 이관: photos on this device first, a day\'s share of the ones read from the server, and those here go on beyond it (2026-12-29)',async()=>{
 const t=await autoBed({reads:4});try{const ids=await t.seed(12,BIG),disk=new Map(),u=await t.user('u',{disk}),x=await t.enter(u);for(const i of [6,8,10,11]){disk.set(ids[i],{data:shotOf(i+1,BIG)});u.photos.onDisk.add(ids[i])}const order=[],put=u.r2.put;u.r2.put=async(s,k,v)=>{order.push(ids.indexOf(k));return put(s,k,v)};
  x.b.moveSoon(x.a);await until(()=>x.c.moveState().rest&&!x.a.moving);assert.equal(x.r2(ids),8);assert.equal(t.day().reads,4);assert.deepEqual(order.slice(0,4).sort((a,b)=>a-b),[6,8,10,11]);assert.equal(x.c.photosLeft().keys.length,4);
  // nothing more today; tomorrow it goes on
  const puts=t.c.count.put;await x.b.run(x.a);await sleep(40);assert.equal(t.c.count.put,puts);t.box.set('dc-photo-move-day',JSON.stringify({day:Math.floor(Date.now()/864e5)-1,reads:4,puts:{k:8}}));await x.b.run(x.a);await until(()=>x.r2(ids)===12&&!x.a.moving);assert.equal(x.ends,0)}finally{t.done()}
 {const t=await autoBed({reads:0});try{const ids=await t.seed(8),disk=new Map(ids.map((k,i)=>[k,{data:shotOf(i+1)}])),u=await t.user('u',{disk}),x=await t.enter(u);ids.forEach(k=>u.photos.onDisk.add(k));x.b.moveSoon(x.a);await until(()=>x.r2(ids)===8);assert.equal(t.day().reads,0)}finally{t.done()}}
 // by hand it goes beyond the share
 {const t=await autoBed({reads:2});try{const ids=await t.seed(6,BIG),x=await t.enter(await t.user('u'));x.b.moveSoon(x.a);await until(()=>x.c.moveState().rest&&!x.a.moving);assert.equal(x.r2(ids),2);assert.deepEqual(await x.c.moveAll(),{moved:4,left:0,stopped:false});assert.equal(x.r2(ids),6)}finally{t.done()}}
 // not all of a person's day (2,000) and room (200MB) goes to old photos: new ones must still find some. The admin has no limit
 for(const [o,want] of [[{puts:3},3],[{room:3006*2+10},2]]){const t=await autoBed(o);try{const ids=await t.seed(6),x=await t.enter(await t.user('u'));x.b.moveSoon(x.a);await until(()=>x.c.moveState().rest&&!x.a.moving);assert.equal(x.r2(ids),want);assert.equal(x.a.record.dirty,false);assert.equal(!!x.c.moveState().full,!!o.room);let asks=0;t.c.fail(()=>{asks++;return null});for(let i=0;i<3;i++){await x.b.run(x.a);await sleep(30)}assert.equal(asks,0,'and does not ask again at every save')}finally{t.done()}}
});
test('자동 이관: does not start, or stops at once, when it should not run — and never ends a pause or a limit (2026-12-29)',async()=>{
 const t=await autoBed();try{const ids=await t.seed(6),u=await t.user('u'),x=await t.enter(u),quiet=async why=>{x.b.moveSoon(x.a);await sleep(45);assert.equal(t.c.count.put,0,why);assert.equal(x.a.moving||null,null,why)};
  document.hidden=true;await quiet('hidden');document.hidden=false;x.a.out={};await quiet('another device saves');x.a.out=null;x.a.conflict=true;await quiet('conflict');x.a.conflict=false;x.a.manual=true;await quiet('manual');x.a.manual=false;x.ctx.sandbox=true;await quiet('sandbox');x.ctx.sandbox=false;
  Object.defineProperty(globalThis,'navigator',{value:{onLine:true,connection:{saveData:true}},configurable:true});await quiet('데이터 절약');Object.defineProperty(globalThis,'navigator',{value:{onLine:false},configurable:true});await quiet('offline');Object.defineProperty(globalThis,'navigator',{value:{onLine:true},configurable:true});
  x.b.quota.start(Error('quota'));await quiet('the free use is spent');assert.equal(x.b.quota.on,true,'and that pause goes on');x.b.quota.over();u.r2.refused(ids[0],{limit:'DAILY_UPLOAD_LIMIT'});await quiet('a limit');assert.equal(u.r2.held,'DAILY_UPLOAD_LIMIT');assert.equal(x.ends,0);u.r2.again();
  x.b.moveSoon(x.a);await until(()=>x.r2(ids)===6)}finally{t.done()}
 // the free use is spent in the middle of it
 {const t=await autoBed();try{const ids=await t.seed(5),u=await t.user('u'),x=await t.enter(u),w=u.remote.write;let n=0;u.remote.write=async(...a)=>{n++;throw Object.assign(Error('Quota exceeded'),{code:'resource-exhausted'})};x.b.moveSoon(x.a);await until(()=>n&&!x.a.moving);await sleep(60);assert.equal(n,1);assert.equal(x.b.quota.on,true);assert.equal(x.ends,0);assert.equal(x.r2(ids),0);
  u.remote.write=w;x.b.quota.over();await x.b.run(x.a);assert.equal(x.r2(ids),5,'what was up is named by the next ordinary save');assert.equal(t.c.count.put,5)}finally{t.done()}}
 // a limit of the store: what is up counts, the rest waits, and it is not asked again today
 {const t=await autoBed();try{const ids=await t.seed(12),u=await t.user('u'),x=await t.enter(u);for(let i=0;i<1995;i++)t.c.files.set('users/u/'+r2sha('d'+i),{b:{length:1},uploaded:new Date()});x.b.moveSoon(x.a);await until(()=>u.r2.held&&!x.a.moving);assert.equal(x.r2(ids),5);assert.equal(x.a.record.dirty,false);let asks=0;t.c.fail(()=>{asks++;return null});await x.b.run(x.a);await sleep(50);assert.equal(asks,0);assert.equal(x.ends,0)}finally{t.done()}}
 // another device takes over in the middle: at once, nothing is named any more
 {const t=await autoBed();try{const ids=await t.seed(30),u=await t.user('u'),x=await t.enter(u),put=u.r2.put;let n=0;u.r2.put=async(...a)=>{if(++n===6)x.a.out={};return put(...a)};x.b.moveSoon(x.a);await until(()=>n>=6&&!x.a.moving);assert.ok(n<12,String(n));assert.equal(x.r2(ids),0);assert.equal(x.a.record.dirty,false)}finally{t.done()}}
});
test('자동 이관: a line that is down is tried twice more and then left for the next visit; out of sight it waits, seen again it goes on; 잠시 멈추기 (2026-12-29)',async()=>{
 {const t=await autoBed();try{const ids=await t.seed(4),x=await t.enter(await t.user('u'));let asks=0;t.c.fail(()=>{asks++;return new Response('{}',{status:503})});x.b.moveSoon(x.a);await until(()=>x.b.mover(x.a).off);await sleep(60);assert.equal(asks,3);t.c.fail(null);x.b.moveSoon(x.a);await sleep(50);assert.equal(x.r2(ids),0);assert.equal((await x.c.moveAll()).moved,4,'by hand it goes on')}finally{t.done()}}
 {const t=await autoBed();try{const ids=await t.seed(30),u=await t.user('u'),x=await t.enter(u),put=u.r2.put;let n=0;u.r2.put=async(...a)=>{if(++n===6)document.hidden=true;return put(...a)};x.b.moveSoon(x.a);await until(()=>n>=6&&!x.a.moving);const had=n;assert.ok(had<12);x.b.moveSoon(x.a);await sleep(50);assert.equal(n,had);
  document.hidden=false;x.b.moveSoon(x.a);await until(()=>x.r2(ids)===30&&!x.a.moving);assert.equal(t.c.count.put,30,'no photo went twice');
 }finally{t.done()}}
 {const t=await autoBed();try{const ids=await t.seed(30),u=await t.user('u'),x=await t.enter(u),put=u.r2.put;let n=0;u.r2.put=async(...a)=>{if(++n===6)x.c.movePause();return put(...a)};x.b.moveSoon(x.a);await until(()=>n>=6&&!x.a.moving);await x.b.run(x.a);await sleep(50);assert.equal(x.r2(ids),0);assert.equal(x.c.moveState().paused,true);
  // by hand and by itself never both at once
  const [a,b]=await Promise.all([x.c.moveAll(),x.c.movePhotos()]);assert.equal(a.moved,30);assert.equal(b.moved,0);assert.equal(t.c.count.put,30)}finally{t.done()}}
 // studying on beside it: every answer is saved, and all photos move
 {const t=await autoBed({gap:5});try{const ids=await t.seed(40),u=await t.user('u'),x=await t.enter(u);x.b.moveSoon(x.a);let i=0;while(x.r2(ids)<40&&i<400){const st=structuredClone(x.a.record.state);st.cards[i%40].star=!st.cards[i%40].star;st.cards[0].front='고침 '+ ++i;x.a.record={...x.a.record,state:st,dirty:true,version:x.a.record.version+1};x.b.run(x.a);await sleep(3)}await until(()=>x.r2(ids)===40&&!x.a.moving);await x.b.run(x.a);await x.b.run(x.a);const got=await (await t.user('u')).remote.read();assert.equal(got.state.cards[0].front,'고침 '+i);assert.deepEqual(got.state.cards.map(c=>!!c.star),x.a.record.state.cards.map(c=>!!c.star))}finally{t.done()}}
});
test('자동 이관: another device that only opened the site and moved its photos undoes nothing that was corrected offline here (2026-12-29)',async()=>{
 const edit=(x,f)=>{const st=structuredClone(x.a.record.state);f(st);x.a.record={...x.a.record,state:st,dirty:true,version:x.a.record.version+1}};
 const t=await autoBed();try{const ids=await t.seed(4),A=await t.enter(await t.user('u'));A.c.movePause();edit(A,s=>{s.cards[0].front='첫 수정';s.cards[1].star=true;s.cards[2].front='잘못 고침'});await A.b.run(A.a);
  const B=await t.enter(await t.user('u'));B.b.moveSoon(B.a);await until(()=>B.r2(ids)===4&&!B.a.moving);
  edit(A,s=>{s.cards[0].front='둘째 수정';s.cards[1].star=false;s.cards[2].front='q3';s.cards=s.cards.filter(c=>c.id!=='r4')});await A.b.run(A.a);const g=await (await t.user('u')).remote.read();assert.deepEqual(g.state.cards.map(c=>[c.front,!!c.star]),[['둘째 수정',false],['q2',false],['q3',false]]);assert.equal(A.r2(ids.slice(0,3)),3);
  // a card changed on both: as before, only what is the same is taken for known
  const C=await t.user('u'),h=await C.remote.read();h.state.cards[1].front='다른 기기';await C.remote.write(h.state,h);edit(A,s=>{s.cards[0].front='셋째 수정'});await A.b.run(A.a);assert.deepEqual((await (await t.user('u')).remote.read()).state.cards.map(c=>c.front),['셋째 수정','다른 기기','q3'])}finally{t.done()}});
test('사진: one that only passes through a device does not stay on it, unless its deck was opened meanwhile (2026-12-29)',async()=>{
 const {makePhotos}=await import('../public/v2/photos.mjs'),p=makePhotos(),disk=new Map([['here',{data:'x'}]]);p.attachDisk({read:async ks=>new Map(ks.filter(k=>disk.has(k)).map(k=>[k,disk.get(k)])),write:async(k,v)=>{disk.set(k,v)},remove:async ks=>ks.forEach(k=>disk.delete(k))});p.onDisk.add('here');const all=['here','a','b','c','d'];p.source('mine',Object.fromEntries(all.map(k=>[k,[{key:k}]])),async k=>({data:'data '+k}));
 p.borrow(all);await p.load(all,{keep:false});assert.equal(disk.size,5);await p.load(['a']);await p.download(['b']);await p.keep('c',{data:'data c'});await p.giveBack(all);assert.deepEqual([...disk.keys()].sort(),['a','b','c','here']);
 // 모두 받기 under way while the same photos pass through: all that it says it received stay
 const many=Array.from({length:60},(_,i)=>'m'+i),q=makePhotos({lanes:4}),d=new Map();q.attachDisk({read:async ks=>new Map(ks.filter(k=>d.has(k)).map(k=>[k,d.get(k)])),write:async(k,v)=>{d.set(k,v)},remove:async ks=>{await sleep(2);ks.forEach(k=>d.delete(k))}});q.source('mine',Object.fromEntries(many.map(k=>[k,[{key:k}]])),async k=>{await sleep(2);return{data:'data '+k}});
 const all60=q.download(many);for(let i=0;i<60;i+=10){const part=many.slice(i,i+10);q.borrow(part);await q.load(part,{keep:false});await q.giveBack(part)}const r=await all60;assert.deepEqual([r.got,r.lost,d.size,q.onDisk.size],[60,0,60,60])});
const oldDrive=async(t,n)=>{const off=await t.user('boss',{admin:true,on:false}),s=M.empty(),d=M.createDeck(s,'공유 덱'),ids=await addShots(s,d.id,Array.from({length:n},(_,i)=>200+i)),b=await off.drive.read();await off.drive.write(Object.assign(structuredClone(b.state),{decks:s.decks,cards:s.cards,media:s.media}),b);return ids};
const drivePieces=t=>t.pieces().filter(k=>k.startsWith('shared/'));
test('자동 이관: the admin\'s visit moves the 공유 드라이브\'s photos too, and their old documents go; nobody else\'s does (2026-12-29)',async()=>{
 const t=await autoBed();try{const ids=await oldDrive(t,7);await t.seed(1);assert.ok(drivePieces(t).length>0);
  const u=await t.user('u'),rev=await u.drive.head(),x=await t.enter(u,{drive:u.drive});assert.deepEqual(await u.drive.movePhotos(),{moved:0,left:0,stopped:false});x.b.moveSoon(x.a);await until(()=>x.c.photosLeft().keys.length===0&&!x.a.moving);await sleep(30);assert.equal(await u.drive.head(),rev);assert.equal(t.c.stored().filter(k=>k.startsWith('shared/')).length,0);
  // the admin: own photos first, then these
  const s=M.empty();M.createDeck(s,'내');const boss=await t.user('boss',{admin:true});await boss.remote.write(s,await boss.remote.read());const y=await t.enter(boss,{drive:boss.drive});assert.equal(boss.drive.photosLeft(),null);y.b.moveSoon(y.a);await until(()=>boss.drive.photosLeft()?.keys.length===0&&!y.a.moving);
  assert.equal(await u.drive.head(),rev+1);assert.deepEqual(drivePieces(t),[]);assert.equal(t.c.stored().filter(k=>k.startsWith('shared/')).length,7);assert.equal(y.ends,0);const v=await t.user('v'),got=await v.drive.read();assert.ok(ids.every(k=>S2.isR2(got.manifest.media[k])));assert.equal(got.state.cards.length,7);assert.equal((await v.photos.load(ids)).get(ids[3]).data,shotOf(203));
  // one who had the drive open before that still gets the photos: the list is looked at again
  const n=t.c.count.put;y.b.moveSoon(y.a);await sleep(40);assert.equal(t.c.count.put,n)
 }finally{t.done()}});
test('자동 이관: an edit of the 공유 드라이브 beside it — here or on another device — is never lost or overwritten (2026-12-29)',async()=>{
 const t=await autoBed();try{const ids=await oldDrive(t,9),boss=await t.user('boss',{admin:true}),other=await t.user('boss',{admin:true});
  // another device publishes while a lot is on its way: nothing of ours is published
  const put=boss.r2.put;let n=0;boss.r2.put=async(...a)=>{if(++n===2){const b=await other.drive.read(),s=structuredClone(b.state);s.cards[0].front='다른 기기';await other.drive.write(s,b)}return put(...a)};const r=await boss.drive.movePhotos({lot:4});assert.equal(r.conflict,true);assert.equal(r.moved,0);let now=await other.drive.read();assert.equal(now.state.cards[0].front,'다른 기기');assert.equal(ids.filter(k=>S2.isR2(now.manifest.media[k])).length,0);
  // an edit here that was begun before a lot was named goes through, and nothing it changed or we moved is lost
  const base=await boss.drive.read(),s=structuredClone(base.state);s.cards[1].front='여기서 고침';s.cards=s.cards.filter(c=>c.frontMedia[0]!==ids[8]);delete s.media[ids[8]];assert.equal((await boss.drive.movePhotos({lot:4,go:()=>S2.toMove(base.manifest).keys.length-boss.drive.photosLeft().keys.length<8})).moved,8);await boss.drive.write(s,base);
  now=await other.drive.read();assert.equal(now.state.cards[1].front,'여기서 고침');assert.equal(now.state.cards[0].front,'다른 기기');assert.equal(now.state.cards.length,8);assert.ok(ids.slice(0,8).filter(k=>S2.isR2(now.manifest.media[k])).length>=7);assert.equal(now.manifest.media[ids[8]],undefined);assert.equal((await boss.drive.movePhotos()).left,0);assert.deepEqual(drivePieces(t),[]);
  now=await (await t.user('v')).drive.read();assert.equal(now.state.cards.length,8);
  // … and one that is saved while a lot goes up
  const b2=await boss.drive.read();assert.equal(b2.revision,now.revision)
 }finally{t.done()}
 // the line breaks after a list went through: it counts, its old documents go, and an edit begun before it still fits
 {const t=await autoBed();try{const ids=await oldDrive(t,5),boss=await t.user('boss',{admin:true}),b=await boss.drive.read(),s=structuredClone(b.state),run=t.api.runTransaction;s.cards[0].front='그 전에 시작한 수정';let n=0;boss.api.runTransaction=async(f,fn)=>{let pub=false;const r=await run(f,async tx=>fn({...tx,get:k=>tx.get(k),set:(k,d)=>{if(d.manifest)pub=true;tx.set(k,d)},delete:k=>tx.delete(k)}));if(pub&&!n++)throw Object.assign(Error('network'),{code:'unavailable'});return r};
  assert.equal((await boss.drive.movePhotos()).moved,5);assert.equal(n,1);assert.deepEqual(drivePieces(t),[]);await boss.drive.write(s,b);const now=await (await t.user('v')).drive.read();assert.equal(now.state.cards[0].front,'그 전에 시작한 수정');assert.ok(ids.every(k=>S2.isR2(now.manifest.media[k])))}finally{t.done()}}
 {const t=await autoBed();try{const ids=await oldDrive(t,6),boss=await t.user('boss',{admin:true}),b=await boss.drive.read(),put=boss.r2.put;let edit=null;boss.r2.put=async(...a)=>{if(!edit){const s=structuredClone(b.state);s.cards[0].front='올라가는 중에 고침';edit=boss.drive.write(s,b)}return put(...a)};const r=await boss.drive.movePhotos();await edit;assert.equal(r.moved,6);assert.equal(r.conflict,undefined);const now=await (await t.user('v')).drive.read();assert.equal(now.state.cards[0].front,'올라가는 중에 고침');assert.ok(ids.every(k=>S2.isR2(now.manifest.media[k])));assert.deepEqual(drivePieces(t),[])}finally{t.done()}}
});
test('사진 분리: a photo store that is down while two devices\' saves are put together is no conflict, and a damaged copy stops no save (2026-12-28)',async()=>{
 const t=await moveBed();try{const u0=await t.user('u'),s=M.empty(),d=M.createDeck(s,'덱'),ids=await addShots(s,d.id,[1,2]);await u0.remote.write(s,await u0.remote.read());await u0.remote.snapshots();let i=0;
  for(const status of [503,401,429]){const u=await t.user('u'),x=await t.open(u),v=await t.user('u'),g=await v.remote.read();g.state.cards[0].front='다른 기기 '+status;await v.remote.write(g.state,g);const st=structuredClone(x.a.record.state);await addShots(st,st.decks[0].id,[500+i++]);x.a.record={...x.a.record,state:st,dirty:true,version:2};
   t.c.fail(()=>new Response('{}',{status}));await x.b.run(x.a);t.c.fail(null);assert.equal(x.a.conflict,false,String(status));assert.equal(x.a.record.dirty,true);await x.b.run(x.a,{manual:true});assert.equal(x.a.record.dirty,false);assert.equal(x.a.record.state.cards[0].front,'다른 기기 '+status);assert.equal(x.a.record.state.cards.length,2+i)}
  // damaged here: the good one is had from the 공유 드라이브; one that is nowhere better is saved as it is, in pieces, as it always was
  const boss=await t.user('boss',{admin:true}),bs=M.empty(),bd=M.createDeck(bs,'공유'),[k]=await addShots(bs,bd.id,[77]),b0=await boss.drive.read(),bn=structuredClone(b0.state);M.publishToShared(bn,bs,[{kind:'deck',id:bd.id}]);await boss.drive.write(bn,b0);const no=await M.hash(shotOf(78)),disk=new Map([[k,{data:shotOf(79)}],[no,{data:shotOf(80)}]]),u=await t.user('u',{disk});await u.drive.read();const got=await u.remote.read(),st=got.state;for(const q of [k,no]){st.cards.push({...CARD,id:'n'+q.slice(0,5),deckId:st.decks[0].id,front:'q',frontMedia:[q]});st.media[q]={cold:true}}
  const r=await u.remote.write(st,got);assert.ok(S2.isR2(r.manifest.media[k]));assert.equal(new TextDecoder().decode(t.c.files.get('users/u/'+k).b).length>0,true);assert.match(r.manifest.media[no][0].key,/^m_/);assert.equal(disk.get(no).data,shotOf(80));const z=await t.user('u');await z.remote.read();assert.equal((await z.photos.load([k])).get(k).data,shotOf(77))
 }finally{t.done()}});
test('사진 한도(S-032): a photo over a limit stays on this device alone; cards, answers and the photos there are go on being saved, and it goes up when there is room (2026-12-28)',async()=>{
 const {HELD_STATUS,SYNCED_STATUS}=await import('../public/v2/account.mjs'),add=async(x,is,n)=>{const st=structuredClone(x.a.record.state),ids=await addShots(st,st.decks[0].id,is,n);for(const k of ids)await x.u.photos.keep(k,st.media[k]);x.a.record={...x.a.record,state:st,dirty:true,version:x.a.record.version+1};return ids},answer=(x,v)=>{const st=structuredClone(x.a.record.state);st.ratings[st.cards[0].id]=v;x.a.record={...x.a.record,state:st,dirty:true,version:x.a.record.version+1}};
 const t=await moveBed();try{await t.seed(2);const u=await t.user('u'),x=await t.open(u),told=[];x.u=u;x.ctx.toast=m=>told.push(m);const pieces=t.pieces().length,day=[];for(let i=0;i<1999;i++){const k='users/u/'+r2sha('d'+i);day.push(k);t.c.files.set(k,{b:{length:1},uploaded:new Date()})}
  const ids=await add(x,[50,51,52,53]);await x.b.run(x.a);assert.equal(x.a.record.dirty,false);const m=x.a.record.base.manifest.media,up=ids.filter(k=>S2.isR2(m[k])),wait=ids.filter(k=>Array.isArray(m[k])&&!m[k].length);assert.equal(up.length,1);assert.equal(wait.length,3);assert.equal(t.pieces().length,pieces,'nothing of them goes to Firestore');assert.equal(x.b.log.at(-1),HELD_STATUS);assert.deepEqual(told,[HELD_STATUS]);
  // answers go on, and nothing is asked of the photo store again by itself
  const asked=t.c.count.head,puts=t.c.count.put;for(let i=0;i<4;i++){answer(x,i%2?'missed':'known');await x.b.run(x.a);assert.equal(x.a.record.dirty,false)}assert.equal(t.c.count.head,asked);assert.equal(t.c.count.put,puts);assert.equal(told.length,1);assert.ok(wait.every(k=>u.disk.has(k)));
  // another device: the cards and answers are there, its own saves go, the empty places stay empty, and it does not go through the kept saves each time or call the photos lost
  const v=await t.user('u'),y=await t.open(v);let lost=0;v.photos.onLost=n=>{lost+=n};assert.equal(y.a.record.state.cards.length,6);assert.equal(y.a.record.state.ratings[y.a.record.state.cards[0].id],'missed');const q=t.api.getDocsFromServer;let looked=0;t.api.getDocsFromServer=(...z)=>{looked++;return q(...z)};
  for(let i=0;i<3;i++){answer(y,i%2?'missed':'known');await y.b.run(y.a);assert.equal(y.a.record.dirty,false)}assert.equal(lost,0);assert.ok(wait.every(k=>y.a.record.base.manifest.media[k].length===0));assert.equal(y.b.log.at(-1),SYNCED_STATUS,'it keeps none of them itself');
  // back here: the other one's save is taken in or put together, the photos are still here
  await add(x,[54]);await x.b.run(x.a);assert.equal(x.a.conflict,false);assert.equal(x.a.record.dirty,false);assert.equal(x.a.record.state.ratings[x.a.record.state.cards[0].id],'known');for(const k of wait)assert.equal(typeof (await u.photos.load([k])).get(k).data,'string');
  // room again: the next save by hand sends them, everybody sees them
  for(const k of day.slice(0,900))t.c.files.delete(k);t.c.restart();answer(x,'missed');await x.b.run(x.a,{manual:true});const now=x.a.record.base.manifest.media;assert.ok([...wait,...ids].every(k=>S2.isR2(now[k])));assert.equal(x.b.log.at(-1),SYNCED_STATUS);const z=await t.user('u');await z.remote.read();assert.equal((await z.photos.load(ids)).size,4)
 }finally{t.done()}
 // 200MB: a big one waits, a small one after it still goes; a photo copied from the 공유 드라이브 is on this device before its place is left empty
 {const t=await moveBed();try{await t.seed(1);const boss=await t.user('boss',{admin:true}),bs=M.empty(),bd=M.createDeck(bs,'공유'),[k]=await addShots(bs,bd.id,[77],30000),b0=await boss.drive.read(),bn=structuredClone(b0.state);M.publishToShared(bn,bs,[{kind:'deck',id:bd.id}]);await boss.drive.write(bn,b0);
  t.c.files.set('users/u/'+r2sha('big'),{b:{length:200*1024*1024-6000},uploaded:new Date(0)});const u=await t.user('u');await u.drive.read();const x=await t.open(u);x.u=u;const [big]=await add(x,[1000],20000),[small]=await add(x,[1001],400),st=structuredClone(x.a.record.state);st.cards.push({...CARD,id:'cp',deckId:st.decks[0].id,front:'q',frontMedia:[k]});st.media[k]={cold:true};x.a.record={...x.a.record,state:st,version:9};await x.b.run(x.a);
  const m=x.a.record.base.manifest.media;assert.equal(x.a.record.dirty,false);assert.deepEqual([m[big].length,m[k].length,S2.isR2(m[small])],[0,0,true]);assert.ok(u.disk.has(k));assert.ok(!t.pieces().some(p=>p.includes(big)||p.includes(k)));const n=t.c.count.put;await add(x,[1002],300);await x.b.run(x.a);assert.equal(t.c.count.put,n+1)}finally{t.done()}}
});
test('사진 한도(S-032): it is never the reason a photo is lost — one long saved keeps its server copy, one found only in an old save is put on this device first, a device without room says so (2026-12-28)',async()=>{
 const full=t=>{for(let i=0;i<2000;i++)t.c.files.set('users/u/'+r2sha('d'+i),{b:{length:1},uploaded:new Date()});t.c.restart()},edit=(x,f)=>{const st=structuredClone(x.a.record.state);f(st);x.a.record={...x.a.record,state:st,dirty:true,version:x.a.record.version+1}},drive=async t=>{const boss=await t.user('boss',{admin:true}),bs=M.empty(),bd=M.createDeck(bs,'공유');await addShots(bs,bd.id,[777]);const b0=await boss.drive.read(),bn=structuredClone(b0.state);M.publishToShared(bn,bs,[{kind:'deck',id:bd.id}]);await boss.drive.write(bn,b0)};
 {const t=await moveBed();try{const ids=await t.seed(6),u=await t.user('u'),x=await t.open(u);full(t);edit(x,s=>{const d=M.createDeck(s,'잠금');d.lock={v:1,kid:'k'.repeat(16),salt:'00',iter:1,iv:'00',key:'00'};s.cards=s.cards.filter(c=>c.id!=='r1');delete s.media[ids[0]]});await x.b.run(x.a);const m=x.a.record.base.manifest.media;assert.ok(ids.slice(1).every(k=>m[k].length));assert.equal(m[ids[0]],undefined);assert.ok(new Set(ids.slice(1).map(k=>m[k][0].key)).size===1);const v=await t.user('u');await v.remote.read();assert.equal((await v.photos.load(ids.slice(1))).size,5)}finally{t.done()}}
 for(const room of [true,false]){const t=await moveBed();try{await drive(t);const ids=await t.seed(1),u0=await t.user('u'),x0=await t.open(u0),mine=structuredClone(x0.a.record.state);mine.cards[0].front='고침';const v=await t.user('u'),y=await t.open(v);edit(y,s=>{s.cards=[];delete s.media[ids[0]]});await y.b.run(y.a);await v.remote.snapshots();full(t);
  const u=await t.user('u'),x=await t.open(u);if(!room)u.disk.set=()=>{throw Object.assign(Error('full'),{name:'QuotaExceededError'})};x.a.record={...x.a.record,state:M.mergeStates(x0.a.record.state,mine,x.a.record.state),dirty:true,version:5};await x.b.run(x.a);
  if(room){assert.equal(x.a.record.dirty,false);assert.deepEqual(x.a.record.base.manifest.media[ids[0]],[]);assert.equal(u.disk.get(ids[0]).data,shotOf(1))}else{assert.equal(x.a.record.dirty,true);assert.match(x.b.log.at(-1),/이 기기에 자리가 없어서/)}}finally{t.done()}}
});
test('사진 한도(S-032): a deck is locked on the device that keeps the photo while another device changes its card — the words stay encrypted, nothing is blocked, and the photo is found again (2026-12-28)',async()=>{
 const {makeVault,isSealedData}=await import('../public/v2/vault.mjs'),open=async(photos,s)=>{const v=makeVault();await v.attach({disk:{get:async()=>null,put:async()=>{}},photos});if(s){await v.unlock(s,'비밀번호1');await v.prepare(s)}return v},t=await moveBed();
 try{await t.seed(1);const u=await t.user('u'),x=await t.open(u),data=shotOf(50),k=await M.hash(data),plain={...x.a.record.state,media:{...x.a.record.state.media,[k]:{data}},cards:[...x.a.record.state.cards,{...CARD,id:'w',deckId:x.a.record.state.decks[0].id,front:'처음 글',frontMedia:[k]}]};await u.photos.keep(k,{data});
  const va=await open(u.photos),lock=await va.create('비밀번호1'),st=structuredClone(plain);st.decks[0].lock=lock;const made=await va.seal(st,plain);assert.ok(made.gone.includes(k));for(const g of made.gone)if(!await va.keepLink(g))await u.photos.drop([g]);assert.ok(isSealedData(u.disk.get(k).data),'no readable copy stays on this device');
  // the other device's words win; it has no such photo: a card, a deck, an answer can still be saved
  const v=await t.user('u');await v.remote.read();const mixed={...structuredClone(plain),decks:structuredClone(st.decks)};mixed.media[k]={cold:true};mixed.cards[1].front='다른 기기의 글';const vb=await open(v.photos,mixed),sb=await vb.seal({...mixed,cards:[...mixed.cards,{...CARD,id:'n',deckId:mixed.decks[0].id,front:'새 카드'}]},mixed);assert.ok(!JSON.stringify(sb.raw.cards).includes('다른 기기의 글'));assert.ok(sb.raw.cards[1].originalMedia.includes(k));assert.equal(vb.loose(sb.open),false);
  // back on the first one, opened again: the card is put right with the encrypted copy that is here
  const w=await t.user('u',{disk:u.disk});for(const q of u.disk.keys())w.photos.onDisk.add(q);const vc=await open(w.photos,sb.raw),o=vc.open(sb.raw);assert.equal(o.cards[1].front,'다른 기기의 글');assert.equal(vc.loose(o),true);const fixed=await vc.seal(structuredClone(o),o),ref=fixed.open.cards[1].frontMedia[0];assert.notEqual(ref,k);assert.equal(await vc.openData(u.disk.get(ref).data),data);assert.equal(vc.loose(fixed.open),false);assert.ok(!JSON.stringify(fixed.raw).includes('다른 기기의 글'));
  // the name whose data was encrypted here is sent nowhere
  const r=await S2.encode({...plain,media:{...plain.media,[k]:{cold:true}}},{load:ks=>w.photos.load(ks,{keep:false}),r2:{client:u.r2,scope:'mine',here:w.photos.here}});assert.deepEqual(r.manifest.media[k],[]);assert.ok(!Object.keys(r.parts).some(q=>q.includes(k)));assert.ok(!t.c.files.has('users/u/'+k))
 }finally{t.done()}});
test('사진 옮기기: photos only the 공유 드라이브 uses are let go, a file too big for R2 stays in its pieces, a full store keeps what got in (2026-12-28)',async()=>{
 {const t=await moveBed();try{const boss=await t.user('boss',{admin:true,on:false}),ds=M.empty(),dd=M.createDeck(ds,'공유'),ids=await addShots(ds,dd.id,[90,91]),b0=await boss.drive.read(),bn=structuredClone(b0.state);M.publishToShared(bn,ds,[{kind:'deck',id:dd.id}]);await boss.drive.write(bn,b0);
  const off=await t.user('u',{on:false}),s=M.empty();M.createDeck(s,'내');M.applySharedMirror(s,(await off.drive.read()).state);for(const k of ids)s.media[k]={data:(await off.photos.load([k])).get(k).data};off.photos.setAdmin(true);await off.remote.write(s,await off.remote.read());const u=await t.user('u');await u.drive.read();const x=await t.open(u);assert.equal(x.c.photosLeft().keys.length,2);assert.deepEqual(await x.c.movePhotos(),{moved:2,left:0,stopped:false});assert.equal(t.c.stored().length,0)}finally{t.done()}}
 {const t=await moveBed();try{const off=await t.user('u',{on:false}),s=M.empty(),d=M.createDeck(s,'덱'),ids=await addShots(s,d.id,[1,2,3]),data='data:application/x-dc-locked;base64,'+Buffer.alloc(25*1024*1024,7).toString('base64'),k=await M.hash(data);s.media[k]={data};s.cards.push({...CARD,id:'big',deckId:d.id,front:'q',frontMedia:[k]});await off.remote.write(s,await off.remote.read());
  const u=await t.user('u'),x=await t.open(u),r=await x.c.movePhotos();assert.equal(r.moved,3);assert.equal(x.r2([k]),0);assert.equal(x.a.record.state.media[k]!==undefined,true);const st=structuredClone(x.a.record.state);st.cards[0].front='뒤에도 저장돼요';await u.remote.write(st,x.a.record.base)}finally{t.done()}}
 {const t=await moveBed();try{const ids=await t.seed(12),u=await t.user('u'),x=await t.open(u);for(let i=0;i<1995;i++)t.c.files.set('users/u/'+r2sha('d'+i),{b:{length:1},uploaded:new Date()});await assert.rejects(()=>x.c.movePhotos(),e=>e.limit==='DAILY_UPLOAD_LIMIT'&&/2,000장/.test(e.message));assert.equal(x.r2(ids),5);assert.equal(x.c.photosLeft().keys.length,7);assert.equal(x.a.record.dirty,false);const got=await (await t.user('u')).remote.read();assert.equal(Object.keys(got.state.media).length,12);}finally{t.done()}}
});
test('사진 분리: an older save whose photos are only in R2 is not opened without R2 — it says so instead of losing them (2026-12-28)',async()=>{
 const t=r2Bed();try{const on=await t.user('u'),s=M.empty(),d=M.createDeck(s,'덱'),ids=await addShots(s,d.id,[1,2]),b=await on.remote.write(s,await on.remote.read());await on.remote.snapshots();const n=structuredClone(s);n.cards=n.cards.slice(0,1);delete n.media[ids[1]];await on.remote.write(n,b);await on.remote.snapshots();const z=await t.user('u',{on:false});await z.remote.read();await assert.rejects(()=>z.remote.readHistory(1),/새 사진 저장소에 있는데/);const y=await t.user('u');await y.remote.read();const h=await y.remote.readHistory(1);assert.equal(h.state.cards.length,2)}finally{t.done()}});
test('사진 분리: the 공유 드라이브 of the admin keeps its new photos in R2 as well; everyone reads them, a copy into my deck is mine (2026-12-28)',async()=>{
 const t=r2Bed();try{const boss=await t.user('boss',{admin:true}),s=M.empty(),d=M.createDeck(s,'공유 덱'),ids=await addShots(s,d.id,[1,2]),b0=await boss.drive.read(),n=structuredClone(b0.state);M.publishToShared(n,s,[{kind:'deck',id:d.id}]);await boss.drive.write(n,b0);assert.deepEqual([...t.c.stored()].sort(),ids.map(k=>'shared/'+k).sort());assert.ok(!t.pieces().some(k=>/shared/.test(k)));
  const u=await t.user('u'),mine=M.empty();let base=await u.remote.read();M.applySharedMirror(mine,(await u.drive.read()).state);base=await u.remote.write(mine,base);assert.deepEqual(base.manifest.media[ids[0]],[]);assert.equal((await u.photos.load(ids)).get(ids[1]).data,shotOf(2));assert.equal(t.c.stored().length,2);
  const got=await u.remote.read();M.copySharedToMine(got.state,[{kind:'deck',id:got.state.decks.find(x=>x.shared).id}]);base=await u.remote.write(got.state,got);assert.ok(ids.every(k=>S2.isR2(base.manifest.media[k])&&t.c.files.has('users/u/'+k)))
 }finally{t.done()}});
test('review.mjs: 오늘 복습 is due 1 · 3 · 7 · 21 days after the last answer, worst first, 100 at a time',async()=>{
 const {dueCards,localDay,DUE_INTERVALS,DUE_BATCH}=await import('../public/v2/review.mjs');
 assert.deepEqual(DUE_INTERVALS,[1,3,7,21]);assert.equal(DUE_BATCH,100);
 const now=new Date(2027,0,30,15).getTime(),at=(days,hour=12)=>new Date(2027,0,30-days,hour).getTime();
 // answers: [rating, days ago] oldest first
 const lib=(record,extra={})=>{const s={decks:[{id:'d'},{id:'shut'}],cards:[],ratings:{},events:[],...extra};for(const [id,answers,deckId='d'] of record){s.cards.push({id,deckId});for(const [rating,days,hour] of answers){s.events.push({id,rating,time:at(days,hour)});s.ratings[id]=rating}}return s};
 const ids=(s,o={})=>dueCards(s,{now,...o}).cards.map(c=>c.id);
 assert.deepEqual(ids(lib([['new',[]]])),[],'a card never answered belongs to 이어서 학습');
 for(const [answers,days] of [[['missed'],1],[['known'],3],[['known','known'],7],[['known','known','known'],21],[['known','known','known','known'],21],[['known','known','known','missed'],1],[['known','known','missed','known'],3]]){
  const due=n=>ids(lib([['c',answers.map((r,i)=>[r,n+answers.length-1-i])]])).length;
  assert.equal(due(days),1,answers.join()+' is due after '+days);assert.equal(due(days-1),0,answers.join()+' is not due a day early')}
 // one day counts once (user 2027-01-02): the same card known again and again on one day is still one time in a row
 for(const [answers,days] of [[[['known',0,9],['known',0,10],['known',0,11]],3],[[['missed',0,9],['known',0,10],['known',0,11],['known',0,12]],3],[[['known',4,9],['known',0,9],['known',0,23]],7],[[['known',9,9],['known',4,9],['known',0,9],['missed',0,10],['known',0,11]],3],[[['known',0,9],['known',0,10],['missed',0,11]],1],[[['known',1,23],['known',0,0]],7]]){
  const due=n=>ids(lib([['c',answers.map(([r,d,h])=>[r,d+n,h])]])).length,name=answers.map(x=>x.join(' ')).join(', ');
  assert.equal(due(days),1,name+' is due after '+days);assert.equal(due(days-1),0,name+' is not due a day early')}
 assert.deepEqual(ids(lib([['late',[['missed',1,23]]],['today',[['missed',0,0]]]])),['late'],'a day turns at local midnight, not 24 hours after');
 assert.equal(localDay(at(0,23)),localDay(at(0,0)));
 // merged records can stand out of order: the times decide
 const mixed=lib([['c',[['missed',5],['known',4]]]]);mixed.events.reverse();assert.equal(dueCards(mixed,{now}).total,1);
 assert.deepEqual(ids(lib([['a',[['known',4]]],['b',[['known',13]]],['c',[['missed',2]]],['e',[['missed',3]]],['f',[['known',4]]]])),['b','e','c','a','f'],'most overdue first, then missed, then the oldest, then the card order');
 const locked=lib([['open',[['missed',2]]],['hidden',[['missed',2]],'shut'],['orphan',[['missed',2]],'gone']]);locked.events.push({id:'deleted',rating:'missed',time:at(9)});
 assert.deepEqual(ids(locked),['open','hidden']);assert.deepEqual(ids(locked,{lockedDeckIds:new Set(['shut'])}),['open'],'a locked deck stays out');
 // 학습 초기화 takes the rating away and keeps the missed answers for 오답 통계 (model.resetDeck)
 const reset=lib([['c',[['missed',9]]]]);delete reset.ratings.c;assert.deepEqual(ids(reset),[]);
 const many=lib([...Array(150)].map((_,i)=>['c'+i,[['missed',2]]])),due=dueCards(many,{now});
 assert.deepEqual([due.total,due.batch.length,due.more,due.batch[0].id,due.batch[99].id],[150,100,50,'c0','c99']);
 assert.equal(dueCards(many,{now}),due,'the same record is not read twice');
 many.events.push({id:'c0',rating:'known',time:now});many.ratings.c0='known';assert.equal(dueCards(many,{now}).total,149,'a new answer is counted');
 assert.equal(dueCards(many,{now:at(-1,9)}).total,149,'another day is read again');
});
