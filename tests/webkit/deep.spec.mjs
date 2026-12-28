// 정밀 검사 (글자·애니메이션·터치·소리·저장·오프라인을 바꿨을 때만, macOS의 WebKit, 목표 5분). 핵심 검사도 같은 맥에서 한 번 더 돈다.
import {serve} from './serve.mjs';
import {test,expect,png,wav,keyOf,deck,card,mcq,timed,boot,home,stored,rated,menu,still,study,dock,wide,finger,line,row,Q} from './kit.mjs';
const long='이 구조물은 앞쪽에서 뒤쪽으로 지나가며 신경과 혈관이 함께 지나간다. ',BLUE=png(400,300,[20,60,200]);
// letters of a button that stand outside it (an icon's own air does not count)
const cut=(page,sel)=>page.evaluate(sel=>{const out=[];for(const e of document.querySelectorAll(sel)){if(!e.getClientRects().length)continue;const b=e.getBoundingClientRect(),w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);for(let n;(n=w.nextNode());){if(!n.data.trim()||getComputedStyle(n.parentElement).textOverflow==='ellipsis')continue;const g=document.createRange();g.selectNodeContents(n);for(const r of g.getClientRects())if(r.width>1&&r.height>1&&(r.left<b.left-1||r.right>b.right+1||r.top<b.top-3||r.bottom>b.bottom+3)){out.push((e.className||e.tagName)+': '+n.data.trim().slice(0,24));break}}}return out},sel);

for(const width of [320,375,430])test('글자: '+width+'px에서 버튼 글자가 잘리지 않고 옆으로 넘치지 않는다',async({page})=>{
 await page.setViewportSize({width,height:660});await boot(page,{decks:[deck('a','글자 덱'),deck('b','둘째 덱')],cards:[mcq('q1','a',long+'옳은 것은?',['Musculocutaneous nerve','위팔뼈 도르래','갈고리돌기','노뼈거친면','자뼈머리'],1,{explanation:long.repeat(4)}),card('a2','a',long,{back:'Middle collateral artery'}),card('b1','b','나')]},{local:timed(['a'])});
 expect(await wide(page)).toEqual([]);expect(await cut(page,'#main button')).toEqual([]);for(const to of ['settings','timer','home']){await menu(page,to);expect(await wide(page),to).toEqual([]);expect(await cut(page,'#main button'),to).toEqual([])}
 await study(page,'글자 덱');expect(await wide(page)).toEqual([]);expect(await cut(page,'.active-study button')).toEqual([]);await dock(page,'study-reveal').tap();await still(page);expect(await wide(page)).toEqual([]);expect(await cut(page,'.active-study button')).toEqual([])});

test('글자: 주관식 답은 짧으면 한 줄이고 칸 밖으로 나가지 않는다',async({page})=>{
 const back=['위팔뼈','Hisuian Voltorb','Middle collateral artery','Posterior interosseous nerve of forearm'];await boot(page,{decks:[deck('a','답 덱')],cards:back.map((b,i)=>card('c'+i,'a','',{type:'image',back:b,frontMedia:['ph']})),media:{ph:{data:BLUE}},settings:{autoCorrectCard:false}});await study(page,'답 덱');
 for(const [i,b] of back.entries()){await dock(page,'study-submit').tap();const a=page.locator(Q+' .img-answer');await expect(a).toHaveText(b);await still(page);const o=await a.evaluate(e=>{const g=document.createRange();g.selectNodeContents(e);const r=e.getBoundingClientRect();return{lines:new Set([...g.getClientRects()].map(x=>Math.round(x.top/6))).size,out:Math.max(r.right-innerWidth,-r.left)}});expect(o.out,b).toBeLessThanOrEqual(0);if(i<3)expect(o.lines,b).toBe(1);
  if(i<back.length-1){await page.locator('.active-study [data-rating="known"]:visible').first().tap();await expect(page.locator(Q+' .img-answer:visible')).toHaveCount(0);await still(page)}}});

test('애니메이션: 답을 연달아 열고 닫아도 멈춘 조각이나 오류가 남지 않는다',async({page})=>{
 await boot(page,{decks:[deck('a','뒤집기')],cards:[card('c1','a','앞면 글',{type:'basic',back:'뒷면 글',explanation:long}),mcq('c2','a','둘째',['가','나','다'],0)]});await study(page,'뒤집기');
 for(let i=0;i<3;i++){await dock(page,'study-submit').tap();await expect(page.locator(Q)).toContainText('뒷면 글');await dock(page,'study-retry-card').tap();await expect(dock(page,'study-submit')).toBeVisible()}
 await dock(page,'study-submit').tap();await still(page);await expect(page.locator('.reveal-ghost,.blank-morph-box,.photo-fly,.cover-over')).toHaveCount(0);await expect(page.locator(Q)).toContainText('뒷면 글');await expect(page.locator('#toast')).not.toContainText(/오류|못했/);
 expect(await page.locator(Q).evaluate(e=>{for(let x=e;x&&x!==document.body;x=x.parentElement){const s=getComputedStyle(x);if(+s.opacity<1||s.visibility==='hidden')return x.className+' '+s.opacity}return ''})).toBe('')});

test('터치: 구르는 손가락도 누르기로 치고, 위아래로 밀면 카드가 넘어가지 않는다',async({page})=>{
 await boot(page,{decks:[deck('a','누르기 덱')],cards:[card('c1','a','첫째 카드'),card('c2','a','둘째 카드')]});const D=row(page,'누르기 덱');await finger(D,line(-13,3,3),{fx:.35,fy:.3});await expect(D).not.toHaveClass(/more-open/);
 await study(page,'누르기 덱');const q=page.locator(Q);await finger(q,line(6,-200,10),{fx:.5,fy:.8});await still(page);await expect(q).toContainText('첫째 카드');await finger(q,line(-24,2,4),{fx:.6,fy:.4});await still(page);await expect(q).toContainText('첫째 카드');await finger(q,line(-200,2,12),{fx:.8,fy:.4});await expect(q).toContainText('둘째 카드')});

test('소리: 소리 카드를 누르면 재생되고, 다음 카드에서 멈춘다',async({page})=>{
 const w=wav(3),k=keyOf(w);await boot(page,{decks:[deck('a','소리 덱')],cards:[card('c1','a','무슨 소리?',{type:'basic',frontMedia:[k]}),card('c2','a','그냥 카드',{type:'basic'})],media:{[k]:{data:w}}});await study(page,'소리 덱');
 const a=page.locator(Q+' audio');await expect(a).toHaveCount(1);await expect.poll(()=>a.evaluate(e=>e.readyState)).toBeGreaterThanOrEqual(1);if(await a.evaluate(e=>e.paused&&!e.currentTime)){await page.locator(Q+' .av-slot').tap();if(await a.evaluate(e=>e.paused))await a.evaluate(e=>e.play())}
 await expect.poll(()=>a.evaluate(e=>e.currentTime)).toBeGreaterThan(.1);await a.evaluate(e=>{window.__a=e});await dock(page,'study-submit').tap();await page.locator('.active-study [data-rating="known"]:visible').first().tap();await expect(page.locator(Q)).toContainText('그냥 카드');await expect(page.locator(Q+' audio')).toHaveCount(0);await expect.poll(()=>page.evaluate(()=>window.__a.paused||!window.__a.isConnected)).toBe(true)});

test('저장: 저장소 연결이 끊겨도 다시 이어서 기록이 남는다 (아이폰 절전 뒤)',async({page})=>{
 await page.addInitScript(()=>{const T=IDBDatabase.prototype.transaction,dead=new WeakSet();window.__cut=()=>{window.__drop=true};IDBDatabase.prototype.transaction=function(...a){if(window.__drop){window.__drop=false;dead.add(this)}if(dead.has(this))throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again','UnknownError');return T.apply(this,a)}});
 await boot(page,{decks:[deck('a','저장 덱')],cards:[card('c1','a','하나'),card('c2','a','둘'),card('c3','a','셋')]});await study(page,'저장 덱');await page.evaluate(()=>window.__cut());await dock(page,'study-submit').tap();await page.locator('.active-study [data-rating="known"]:visible').first().tap();await expect(page.locator(Q)).toContainText('둘');await still(page);
 await dock(page,'study-submit').tap();await page.locator('.active-study [data-rating="missed"]:visible').first().tap();await expect(page.locator(Q)).toContainText('셋');await expect.poll(()=>rated(page)).toMatchObject({c1:'known',c2:'missed'})});

test('저장: 저장 공간이 꽉 차면 알려 준다',async({page})=>{
 await boot(page,{decks:[deck('a','꽉 찬 덱')],cards:[card('c1','a','하나'),card('c2','a','둘')]});await page.evaluate(()=>{IDBObjectStore.prototype.put=function(){throw new DOMException('The quota has been exceeded.','QuotaExceededError')}});await study(page,'꽉 찬 덱');await expect(page.locator('#toast')).toContainText('기기 저장 공간이 꽉 차서')});

test('저장: 사진이 많은 덱도 다시 열면 사진이 그대로 있다',async({page})=>{
 const media={},cards=[];for(let i=0;i<12;i++){const d=png(320+i,240,[20*i,90,200-10*i]),k=keyOf(d);media[k]={data:d};cards.push(card('c'+i,'a','',{type:'image',back:'답 '+i,frontMedia:[k]}))}
 await boot(page,{decks:[deck('a','사진 덱')],cards,media});await page.locator('#theme').tap();await expect.poll(async()=>Object.keys(await stored(page)).filter(k=>k.startsWith('m:')).length).toBe(12);await page.reload();await home(page);await study(page,'사진 덱');await expect.poll(()=>page.locator(Q+' .study-question-body img').first().evaluate(i=>i.complete&&i.naturalWidth)).toBeGreaterThan(100)});

test.describe('오프라인',()=>{test.use({serviceWorkers:'allow'});test('인터넷이 없어도 앱이 열리고 학습할 수 있다',async({page})=>{
 const s=await serve(),base='http://localhost:'+s.address().port;try{await boot(page,{decks:[deck('a','오프라인 덱')],cards:[card('c1','a','하나'),card('c2','a','둘')]},{base});
  await page.evaluate(async()=>{await navigator.serviceWorker.register('./sw.js',{scope:'./'});await navigator.serviceWorker.ready});await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);await page.reload();await home(page);
  s.closeAllConnections();await new Promise(ok=>s.close(ok));await page.goto(base+'/v2/');await home(page);await study(page,'오프라인 덱');await dock(page,'study-submit').tap();await page.locator('.active-study [data-rating="known"]:visible').first().tap();await expect(page.locator(Q)).toContainText('둘')}finally{s.closeAllConnections();s.close()}})});
