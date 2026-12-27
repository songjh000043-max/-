// 한 번에 한 기기 (public/v2/seat.mjs): several devices over one shared document, with short waits
import test from 'node:test';import assert from 'node:assert/strict';import * as S from '../public/v2/seat.mjs';
const {after}=test,wait={KNOCK:60,HAND:160,BEAT:40,DEAD:200,HIDE_PC:50,HIDE_PHONE:60,CLOSE:20},nap=ms=>new Promise(r=>setTimeout(r,ms));
const worlds=[];after(()=>worlds.forEach(w=>w.end())); // (a test that failed leaves timers behind)
function world(){let doc=null,writes=0;const subs=new Set(),say=()=>{const d=structuredClone(doc);setTimeout(()=>{for(const f of [...subs])f(d)},2)};
 const w={get doc(){return doc},get writes(){return writes},broken:false,all:[]};
 w.dev=(id,{name='맥',dev=id,phone=false,was='',slow=0}={})=>{const d={id,hidden:false,frozen:false,log:[],asks:null,_cut:false,get cut(){return this._cut},set cut(v){this._cut=v;if(!v)for(const f of again)f()}},again=[] /* a line that is back brings the document as it is now, as Firestore does */;
  const store={async tx(fn){await nap(2);if(w.broken||d.cut||d.frozen)throw Error('unavailable');const n=fn(structuredClone(doc||{}));if(!n)return null;doc=structuredClone(n);writes++;say();return structuredClone(doc)},
   watch(f){const g=x=>{if(!d.frozen&&!d.cut)f(x)};subs.add(g);again.push(()=>{if(doc)g(structuredClone(doc))});if(doc)setTimeout(()=>g(structuredClone(doc)),2);return()=>subs.delete(g)},
   async patch(o){if(d.cut||w.broken||!doc)return;for(const [k,v] of Object.entries(o)){const ks=k.split('.');let x=doc;for(const s of ks.slice(0,-1))x=x[s]??={};x[ks.at(-1)]=v}writes++;say()}};
  d.seat=S.makeSeat({store,me:{id,name,dev},was,phone,hidden:()=>d.hidden,wait,log(){},on:{ask:o=>{d.asks=o;d.log.push(o?'ask '+o.name:'ask -')},out:o=>d.log.push('out '+o?.name),seat:f=>d.log.push('seat'),taking:()=>d.log.push('taking'),leaving:async()=>{d.log.push('leaving');await nap(slow)}}});
  d.hide=()=>{d.hidden=true;d.seat.hide()};d.show=()=>{d.hidden=false;d.seat.show()};d.freeze=()=>{d.hide();d.frozen=true};d.thaw=()=>{d.frozen=false;d.show()};w.all.push(d);return d};
 w.end=()=>w.all.forEach(d=>d.seat.close());worlds.push(w);w.seats=()=>w.all.filter(d=>d.seat.state==='on').map(d=>d.id).join();return w}
const until=async(f,ms=1500)=>{const t=Date.now();while(!f()){if(Date.now()-t>ms)throw Error('did not happen: '+f);await nap(5)}};
const pair=async(w,o={})=>{const pc=w.dev('pc',{slow:o.slow}),ph=w.dev('ph',{name:'아이폰',phone:true});await pc.seat.start();await until(()=>pc.seat.state==='on');ph.seat.start();await until(()=>pc.asks&&ph.asks);return{pc,ph}};
test('한 기기뿐이면 묻지 않고, 가만히 있는 동안 아무것도 쓰지 않는다',async()=>{const w=world(),a=w.dev('a');await a.seat.start();assert.equal(await a.seat.ready,'on');await nap(300);assert.equal(w.writes,1);assert.deepEqual(a.log,['seat']);w.end()});
test('두 기기가 열리면 양쪽 모두에게 묻고, 먼저 누른 답대로 간다 (네 가지)',async()=>{
 for(const [who,what,seat] of [['pc','here','pc'],['pc','there','ph'],['ph','here','ph'],['ph','there','pc']]){const w=world(),{pc,ph}=await pair(w),d={pc,ph};assert.equal(pc.asks.name,'아이폰');assert.equal(ph.asks.name,'맥');
  await d[who].seat[what]();const o=seat==='pc'?ph:pc;await until(()=>d[seat].seat.state==='on'&&o.seat.state==='out'&&!pc.asks&&!ph.asks);assert.equal(w.doc.holder.id,seat);if(seat==='ph')assert.ok(pc.log.indexOf('leaving')<pc.log.findIndex(x=>x.startsWith('out')),'saved before it was given');w.end()}});
test('자리를 넘기는 기기가 다 저장한 뒤에야 넘어간다',async()=>{const w=world(),{pc,ph}=await pair(w,{slow:300});await ph.seat.here();await nap(120);assert.equal(ph.seat.state,'taking');assert.equal(w.doc.holder.id,'pc');w.end()});
test('저장하던 기기가 나가면 오프라인 기기가 저절로 온라인이 된다: 닫음 · 폰 화면 끔 · 컴퓨터 다른 창',async()=>{
 for(const how of ['close','phone','pc']){const w=world(),{pc,ph}=await pair(w);await (how==='phone'?ph.seat.here():pc.seat.here());const [on,off]=how==='phone'?[ph,pc]:[pc,ph];await until(()=>off.seat.state==='out');
  if(how==='close'){on.hidden=true;on.seat.hide(true);on.frozen=true}else if(how==='phone')on.freeze();else on.hide();await until(()=>off.seat.state==='on');assert.equal(w.doc.holder.id,off.id);w.end()}});
test('폰이 잠깐 다른 앱에 다녀오면 자리는 그대로',async()=>{const w=world(),{pc,ph}=await pair(w);await ph.seat.here();await until(()=>pc.seat.state==='out');ph.freeze();await nap(25);ph.thaw();await nap(200);assert.equal(w.seats(),'ph');assert.equal(pc.seat.state,'out');w.end()});
test('소리 없이 죽은 기기: 새로 연 기기는 묻지 않고 시작하고, 오프라인이던 기기도 이어받는다',async()=>{
 {const w=world(),pc=w.dev('pc');await pc.seat.start();pc.frozen=true;const ph=w.dev('ph',{phone:true});ph.seat.start();assert.equal(await ph.seat.ready,'on');assert.ok(!ph.log.some(x=>x.startsWith('ask ')&&x!=='ask -'));
  pc.frozen=false;pc.show();await nap(20);w.end()}
 {const w=world(),{pc,ph}=await pair(w);await pc.seat.here();await until(()=>ph.seat.state==='out');pc.frozen=true;await until(()=>ph.seat.state==='on',2500);w.end()}});
test('안 보고 있는 기기에는 묻지 않는다: 저장만 하고 넘긴다',async()=>{const w=world(),pc=w.dev('pc');await pc.seat.start();pc.hidden=true;const ph=w.dev('ph',{phone:true});ph.seat.start();assert.equal(await ph.seat.ready,'on');assert.ok(pc.log.includes('leaving'));assert.equal(ph.asks,null);
 pc.show();await until(()=>pc.asks&&ph.asks);w.end()}); // both looked at now: asked
test('새로고침한 기기는 자기 자리(또는 오프라인)를 그대로 잇는다',async()=>{const w=world(),{pc,ph}=await pair(w);await pc.seat.here();await until(()=>ph.seat.state==='out');
 ph.frozen=true;const ph2=w.dev('ph2',{phone:true,was:'ph'});ph2.seat.start();assert.equal(await ph2.seat.ready,'out');assert.equal(pc.asks,null);
 pc.frozen=true;const pc2=w.dev('pc2',{was:'pc'});pc2.seat.start();assert.equal(await pc2.seat.ready,'on');w.end()});
test('오프라인 기기의 "여기에 저장하기": 다시 묻지 않고 바뀐다',async()=>{const w=world(),{pc,ph}=await pair(w);await pc.seat.here();await until(()=>ph.seat.state==='out');await ph.seat.claim();await until(()=>ph.seat.state==='on'&&pc.seat.state==='out');w.end()});
test('묻는 중에 한쪽이 나가면 창이 닫히고 남은 기기가 저장한다',async()=>{const w=world(),{pc,ph}=await pair(w);ph.freeze();await until(()=>!pc.asks);assert.equal(w.seats(),'pc');const v=world(),q=await pair(v);q.pc.seat.hide(true);q.pc.frozen=true;await until(()=>q.ph.seat.state==='on'&&!q.ph.asks);w.end();v.end()});
test('자리 문서를 쓸 수 없으면 예전처럼(둘 다 저장)',async()=>{const w=world();w.broken=true;const a=w.dev('a');a.seat.start();assert.equal(await a.seat.ready,'off');assert.equal(a.asks,null);w.broken=false;a.show();await until(()=>a.seat.state==='on');w.end()});
test('아무 때나 숨고 끊기고 눌러도 저장하는 기기는 하나로 모인다',async()=>{let seed=Number(process.env.SEED)||11;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;await Promise.all(Array.from({length:12},async(_,k)=>{const w=world(),ds=['a','b','c'].map((x,i)=>w.dev(x,{phone:i===1}));for(const d of ds){d.seat.start();await nap(rnd()*30)}
 for(let i=0;i<40;i++){const d=ds[Math.floor(rnd()*3)],r=rnd();if(r<.2)d.hidden?d.show():d.hide();else if(r<.35)d.seat.here();else if(r<.5)d.seat.there();else if(r<.6)d.seat.claim();else if(r<.7)d.cut=!d.cut;await nap(rnd()*40)}
 for(const d of ds){d.cut=false;if(d.hidden)d.show()}await nap(500);for(let i=0;i<8&&ds.some(d=>d.asks);i++){ds.find(d=>d.asks).seat.here();await nap(250)}await nap(600);
 assert.equal(ds.filter(d=>d.seat.state==='on').length,1,k+': '+ds.map(d=>d.id+' '+d.seat.state)+' '+JSON.stringify(w.doc));assert.equal(w.seats(),w.doc.holder.id);w.end()}))});
test('닫힌 기기 흔적은 몇 개만 남는다: 규칙이 받는 20개를 넘지 않는다',()=>{let d=S.arrive({},{id:'a',name:'맥',dev:'a'});for(let i=0;i<40;i++){const id='g'+i;d=S.knock(d,{id,name:'아이폰',dev:id});d={...d,gone:{...d.gone,[id]:{wait:0}}}}assert.ok(Object.keys(d.guests).length<=6&&d.guests.g39&&Object.keys(d.gone).length<=6)});
test('자리를 받는 중에 선이 끊겨도 돌아오면 이어받고, 오프라인 기기는 끊겨도 온라인인 척하지 않는다',async()=>{
 {const w=world(),{pc,ph}=await pair(w,{slow:4000});await ph.seat.here();await until(()=>ph.seat.state==='taking');pc.frozen=true;pc.cut=true;ph.cut=true;await nap(400);assert.equal(ph.seat.state,'taking');ph.cut=false;await until(()=>ph.seat.state==='on',3000);w.end()}
 {const w=world(),{pc,ph}=await pair(w);await pc.seat.here();await until(()=>ph.seat.state==='out');ph.freeze();await nap(100);ph.frozen=false;ph.cut=true;ph.show();await nap(150);assert.notEqual(ph.seat.state,'off');assert.notEqual(ph.seat.state,'on');ph.cut=false;await nap(300);assert.equal(w.seats(),'pc');assert.equal(ph.seat.state,'out');w.end()}});
test('기기 이름',()=>{assert.equal(S.deviceName('Mozilla/5.0 (iPhone; CPU',5),'아이폰');assert.equal(S.deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X',5),'아이패드');assert.equal(S.deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X',0),'맥');assert.equal(S.nameFor({name:'맥',dev:'x'},{name:'맥',dev:'x'}),'다른 창');assert.equal(S.nameFor({name:'맥',dev:'x'},{name:'맥',dev:'y'}),'다른 맥')});
