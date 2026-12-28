// 화면 점검 도구 (2026-12-24). 실제와 비슷한 서재(폴더 6·덱 20·카드 ~900, 사진·표 해설·긴 제목)를 넣은 브라우저를 열어 준다.
//   python3 -m http.server 4199 --directory public   ← 먼저 띄워 둘 것 (4173은 자동 테스트 몫)
//   import {start} from '<repo>/dev/harness/look.mjs'; const t=await start({w:390,h:844}); await t.home(); await t.shot('home'); await t.done()
// 브라우저는 Chromium headless 하나(2026-12-28 규칙 12). 쓰는 쪽은 try{…}finally{await t.done()} 로 꼭 닫을 것.
// 옵션: w,h, touch(기본 w<=850), dark, out(그림 폴더), lib(state=>state 로 자료 고치기)
import {createRequire} from 'node:module';import fs from 'node:fs';import path from 'node:path';
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),'../..').replace(/%20/g,' '),require=createRequire(decodeURIComponent(ROOT)+'/package.json');
const SVG=(w,h,c,t)=>'data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><rect width="100%" height="100%" fill="'+c+'"/><path d="M'+w*.2+' '+h*.8+' Q '+w*.5+' '+h*.1+' '+w*.8+' '+h*.7+'" stroke="#fff" stroke-width="14" fill="none"/><circle cx="'+w*.5+'" cy="'+h*.45+'" r="22" fill="#d33"/><text x="50%" y="94%" font-size="26" fill="#fff" text-anchor="middle">'+t+'</text></svg>').toString('base64');
export const TABLE='| 항목 | 내용 |\n|---|---|\n| 구조 | Middle collateral artery (중간곁동맥) |\n| 발음 | MID-ul kuh-LAT-er-ul AR-tuh-ree (미들 컬래터럴 아터리) |\n| 어원 | Middle = 중간의 · Collateral = 나란한, 곁의 · Artery = arteria(공기관), 옛사람이 공기가 지난다고 여김 |\n| 설명 | profunda brachii artery (깊은위팔동맥)의 끝가지 중 하나예요. triceps brachii (위팔세갈래근) 안을 내려가 olecranon (팔꿈치머리) 근처에서 recurrent interosseous artery와 이어져요. |';
export function library(){
 const folders=[],decks=[],cards=[],ratings={},events=[],media={},now=Date.now();
 const card=(id,deckId,o)=>{cards.push({id,deckId,type:'text',front:'',back:'',frontMedia:[],backMedia:[],...o});return id};
 media.ph1={data:SVG(900,1100,'#6b7a72','Fig. 1')};media.ph2={data:SVG(1400,800,'#7a6b6b','Fig. 2')};media.ph3={data:SVG(600,600,'#6b6f7a','Fig. 3')};
 const D=(id,name,folderId,o={})=>{decks.push({id,name,folderId,color:'none',description:'',studySettings:{gradingMode:'individual'},...o});return id};
 const F=(id,name,parentId=null,color='none')=>{folders.push({id,name,parentId,color});return id};
 const rate=(id,r,ago=1)=>{ratings[id]=r;events.push({id,rating:r,time:now-ago*3600e3,attemptId:'a'+id})};
 F('anat','해부',null,'#ff8fd6');F('osm','osmosis','anat');F('mid','시종평');F('resp','소흡 2차 강화',null,'#e06a6a');F('poke','포켓몬 이름');F('empty','빈 폴더');
 D('osm1','Osmosis 1-1 Back Shoulder Arm Forearm (one card per structure)','osm');
 for(let i=0;i<136;i++){const id=card('o'+i,'osm1',{type:'image',back:['Middle collateral artery','Axillary nerve','Latissimus dorsi muscle','Pronator quadratus muscle'][i%4],note:'P1 '+(i+1)+'쪽 Q20 ② · Anatomy of the arm',frontMedia:['ph'+(i%3+1)],front:i%5===0?'화살표가 가리키는 구조는 무엇인가요?':'',explanation:i%3===2?'짧은 해설 한 줄이에요.':TABLE});if(i<66)rate(id,'known',3);else if(i<120)rate(id,'missed',2)}
 for(let k=2;k<8;k++){D('osm'+k,'Osmosis 1-'+k+' '+['Brachial plexus','Wrist & Hand','Thorax walls and cavities','Pelvis','Thigh, Leg & Foot','Head'][k-2],'osm',{description:k===3?'손 근육 강의 · 김교수님':''});for(let i=0;i<40;i++){const id=card('o'+k+'-'+i,'osm'+k,{front:'문제 '+i+' — 이 근육의 신경 지배는?',back:'Median nerve',explanation:'짧은 해설'});if(i<k*5)rate(id,i%4?'known':'missed',30)}}
 D('mcq','1. 호흡기 총론 — 폐기능검사의 해석과 임상 적용','resp',{description:'박교수님 · 2026 기본평가'});
 const Q=['45세 남자가 3개월 전부터 계단을 오를 때 숨이 차다고 내원하였다. 30갑년의 흡연력이 있다. 다음 검사 결과에서 가장 가능성 높은 진단은?','다음 중 제한성 폐질환에 해당하는 것을 모두 고르시오.','천식의 1차 유지 치료는?','폐색전증이 의심될 때 가장 먼저 시행할 검사는?'];
 for(let i=0;i<24;i++){const k=i%4,id=card('m'+i,'mcq',{type:'mcq',front:Q[k],labs:k===0?'FEV1 1.45 L (52%)\nFVC 2.80 L (81%)\nFEV1/FVC 0.52\nDLCO 48%\nPaO2 62 mmHg':'',options:k===0?['만성폐쇄성폐질환','기관지천식','특발성폐섬유증','폐동맥고혈압','기관지확장증']:k===1?['특발성폐섬유증','만성폐쇄성폐질환','사르코이드증','척추측만증','기관지천식']:['흡입 스테로이드 (inhaled corticosteroid) 저용량을 매일 규칙적으로 사용','속효성 베타2 작용제','경구 스테로이드','류코트리엔 조절제','테오필린'],...(k===1?{correctIndices:[0,2,3]}:{correctIndex:0}),optionNotes:k===0?['FEV1/FVC < 0.7, DLCO 감소 → 폐기종형 COPD','DLCO는 정상이거나 증가','FEV1/FVC 정상 또는 증가','폐기능검사는 대개 정상','고해상도 CT로 진단']:[],explanation:k===0?'FEV1/FVC가 0.7 미만이므로 폐쇄성 환기장애이고, DLCO가 줄어 폐기종이 동반된 만성폐쇄성폐질환이 가장 합당하다.':'간단한 해설',note:k===0?'2026 기본평가 '+(i+1)+'번':''});if(i<4)rate(id,i%2?'missed':'known',5)}
 D('exam','2. 결핵과 비결핵항산균','resp',{studySettings:{gradingMode:'batch'}});for(let i=0;i<10;i++)card('e'+i,'exam',{type:i%3===2?'text':'mcq',front:'시험 문제 '+(i+1)+' — 다음 중 옳은 것은?',back:i%3===2?'이소니아지드':'',options:['첫째 선지','둘째 선지','셋째 선지','넷째 선지'],correctIndex:i%4,explanation:'해설 '+(i+1)});
 D('cloze','3. 빈칸 — 호흡 생리','resp');for(let i=0;i<8;i++)card('z'+i,'cloze',{type:'cloze',front:'폐포-동맥혈 산소분압차는 {{A-a gradient}}이고, 정상값은 {{나이/4 + 4}} mmHg 이하이다. 증가하면 {{환기관류 불균형}}, 확산장애, 단락을 의심한다.',explanation:'저환기만 있으면 정상'});
 for(let k=0;k<5;k++){D('mid'+k,'시종평 '+(k+1)+'주차 정리','mid');for(let i=0;i<30;i++){const id=card('t'+k+'-'+i,'mid'+k,{front:'Charcot triad '+i+'?',back:'발열, 우상복부 통증, 황달',star:i===3});if(k===0&&i<25)rate(id,'known',50)}}
 for(let k=0;k<4;k++){D('pk'+k,(k+1)+'세대 포켓몬','poke');for(let i=0;i<60;i++)card('p'+k+'-'+i,'pk'+k,{type:'image',back:'포켓몬 '+i,frontMedia:['ph3'],explanation:TABLE})}
 D('root1','오늘 외울 것',null);card('r1','root1',{front:'Reynolds pentad?',back:'Charcot triad + 저혈압, 의식 저하'});card('r2','root1',{type:'basic',front:'긴 문제 '+'환자의 병력과 신체 진찰 소견을 종합하여 볼 때 '.repeat(5)+'가장 적절한 다음 단계는?',back:'정답은 조금 긴 문장으로 되어 있어서 두 줄 이상으로 넘어갈 수 있어요. 항생제 투여 후 담도 배액을 시행한다.',explanation:TABLE});
 D('none','새로 만든 빈 덱',null);
 const trash=[{id:'t1',deletedAt:now-86400e3,folders:[],decks:[],cards:[{item:{id:'x1',deckId:'root1',type:'text',front:'지운 카드 하나',back:'답',frontMedia:[],backMedia:[]},index:2,pos:3}],ratings:{},events:[]}];
 return {schema:2,folders,decks,cards,ratings,events,trash,media,settings:{sort:'manual',layout:'list',theme:'system',gradingIndividual:true,shortcuts:{}}};
}
export async function start({w=390,h=844,touch=w<=850,dark=false,out='/tmp/dch3/a/',tag='',lib=x=>x,url=process.env.DC_URL||'http://127.0.0.1:4199/v2/'}={}){
 const pw=require('playwright'),browser=await pw.chromium.launch({headless:true});try{
 const context=await browser.newContext({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1,colorScheme:dark?'dark':'light'}),page=await context.newPage();page.setDefaultTimeout(6000);
 const errors=[];page.on('pageerror',e=>errors.push('PAGE '+e.message));page.on('console',m=>{if(m.type()==='error'&&!/favicon|404/.test(m.text()))errors.push('CONSOLE '+m.text().slice(0,300))});
 fs.mkdirSync(out,{recursive:true});let n=0;const wait=ms=>page.waitForTimeout(ms),L=q=>page.locator(q).first();
 const press=async(q,ms=450)=>{const l=typeof q==='string'?L(q):q;await (touch?l.tap():l.click());await wait(ms)};
 const nav=async r=>{if(await page.locator('#menu').isVisible()&&!await page.locator('#sidebar.open').count()){await press('#menu',350)}await press('[data-nav="'+r+'"]',500)};
 const t={page,context,browser,errors,wait,press,nav,L,
  home:async()=>{await nav('home');if(await page.locator('.path-back,.crumb button').count()){await nav('home')}},
  open:async id=>{await press('[data-action="open-folder"][data-id="'+id+'"]')},
  row:id=>page.locator('.decktile:not([data-recent])[data-item-id="'+id+'"]'),
  // 덱 학습 시작: 줄을 눌러 서랍을 열고 [무엇을] → [어떻게]
  study:async(id,{mode='continue',as=''}={})=>{const r=t.row(id);if(!await r.locator('.study-what').first().isVisible())await press(r.locator('.compact-progress,.no-cards').first(),400);const b=r.locator('.study-what[data-mode="'+mode+'"]').first(),two=await b.getAttribute('aria-expanded')!==null;await press(b,350);if(two)await press(r.locator('.study-how [data-as="'+as+'"]').first(),350);await page.locator('.active-study').waitFor();await wait(500)},
  q:'.active-study>.study-stage:not(.swipe-peek-stage)>.question',
  shot:async name=>{const f=out+(tag?tag+'-':'')+String(++n).padStart(2,'0')+'-'+name+'.png';await page.screenshot({path:f});return f},
  // 한 동작 동안 매 프레임 여러 요소의 자리를 적어 튐(TELEPORT)·되돌아감(REVERSAL)·긴 프레임을 찾는다. watch={이름:선택자}
  motion:async(watch,act,ms=900)=>{await page.evaluate(([watch,ms])=>{const T=[],t0=performance.now();window.__m=new Promise(done=>{const f=()=>{const now=performance.now(),o={t:Math.round(now-t0)};for(const [k,q] of Object.entries(watch)){const e=document.querySelector(q);if(e){const r=e.getBoundingClientRect(),c=getComputedStyle(e);o[k]=[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height),+(+c.opacity).toFixed(2)]}}T.push(o);now-t0<ms?requestAnimationFrame(f):done(T)};requestAnimationFrame(f)})},[watch,ms]);await act();const T=await page.evaluate(()=>window.__m),out=[];
   for(let i=1;i<T.length;i++)if(T[i].t-T[i-1].t>45)out.push('LONG '+(T[i].t-T[i-1].t)+'ms @'+T[i].t);
   for(const k of Object.keys(watch))for(const [ax,nm] of [[0,'x'],[1,'y'],[3,'h']]){const v=T.map(o=>o[k]?.[ax]);let dir=0;for(let i=1;i<v.length;i++){if(v[i]==null||v[i-1]==null)continue;const d=v[i]-v[i-1];if(Math.abs(d)>60)out.push('JUMP '+k+'.'+nm+' '+v[i-1]+'→'+v[i]+' @'+T[i].t);if(Math.abs(d)>1){if(dir&&Math.sign(d)!==dir)out.push('REVERSAL '+k+'.'+nm+' '+v[i-1]+'→'+v[i]+' @'+T[i].t);dir=Math.sign(d)}}}
   return {frames:T,flags:out}},
  done:async()=>{if(errors.length)console.log('ERRORS',errors.slice(0,8));await Promise.race([browser.close(),new Promise(r=>setTimeout(r,3000))]);return errors}};
 await page.goto(url);await page.locator('#main h1').waitFor();await wait(300);await nav('settings');
 const state=library();for(const m of Object.values(state.media))m.data=await page.evaluate(async src=>{const im=new Image();im.src=src;await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);return c.toDataURL('image/jpeg',.8)},m.data); // 사이트는 SVG 사진을 받지 않는다
 await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(lib(state)))});await page.locator('#modalOK').click();await wait(700);await page.addStyleTag({content:'#toast{opacity:.0!important;pointer-events:none!important}'});await t.home();return t;
 }catch(e){await browser.close().catch(()=>{});throw e} // could not start: nothing is left open
}
