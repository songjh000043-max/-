// Uniformity check (2026-12-23 '통일성 안 맞는 것들 전면 수정'). The same kind of part should sit at the same place and look the same on every screen.
//   node dev/harness/uniform.mjs scan   [scenario regex]   — sibling rows: cells whose left AND right edge (X), height (H) or vertical place (Y) differ between rows
//   node dev/harness/uniform.mjs census [scenario regex]   — every button / field / heading: kinds that come in more than one look, and where each page's title starts
// Needs the site served somewhere:  DC_URL=http://127.0.0.1:4173/v2/  (python3 -m http.server 4173 --directory public).  Env: DEV=pc,ph  THEME=dark  LAYOUT=grid
// W=1000 (pc width)  SEED=<backup json>  OUT=/tmp/dc-uniform/  TOP=20  IGNORE=<regex>.  Text that follows a name (counts, percents) moves with the name — filtered by default.
// Scenario names are the keys of `steps` below. Differences left on purpose are listed in CLAUDE.md §11 '383'.
import {createRequire} from 'node:module';import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';import {fileURLToPath} from 'node:url';
const SITE=fileURLToPath(new URL('../../',import.meta.url)),{chromium}=createRequire(SITE)('@playwright/test');
const URL0=process.env.DC_URL||'http://127.0.0.1:4173/v2/',OUT=(process.env.OUT||'/tmp/dc-uniform/').replace(/\/?$/,'/');
// a small library with what tends to break alignment: folders whose card counts have 1–4 digits, an empty and a finished folder, decks with and without a description, an empty deck
function makeSeed(){let n=0;const id=p=>p+(n++).toString(36).padStart(4,'0'),folders=[],decks=[],cards=[],ratings={};
 const deck=(name,folderId,count,o={})=>{const d={id:id('d'),name,folderId,color:'none',description:'',star:false,...o};decks.push(d);for(let i=0;i<count;i++){const mcq=i%2===0;cards.push(mcq?{id:id('c'),deckId:d.id,type:'mcq',front:name+' 문제 '+(i+1)+': 옳은 것은?',options:['보기 가','보기 나','보기 다','보기 라','보기 마'],correctIndices:[i%5],correctIndex:i%5,back:'',explanation:'해설 '+(i+1),note:'',frontMedia:[],backMedia:[],star:i<3}:{id:id('c'),deckId:d.id,type:'text',front:name+' 문제 '+(i+1),back:'정답 '+(i+1),explanation:'',note:'',frontMedia:[],backMedia:[]})}return d};
 const folder=(name,sizes,done=0)=>{const f={id:id('f'),name,parentId:null,color:'none',star:false};folders.push(f);sizes.forEach((c,i)=>{const d=deck(name+' '+(i+1),f.id,c);cards.filter(x=>x.deckId===d.id).slice(0,Math.round(c*done)).forEach((x,k)=>ratings[x.id]=k%9===8?'missed':'known')});return f};
 folder('해부학',[1200,34],.01);folder('생리학',[24,6],.15);folder('약리학 2학기 기말 대비 (교수님 강조)',[30,7],.97);folder('빈 폴더',[]);folder('다 푼 폴더',[3],1);
 deck('한 장짜리',null,1);deck('빈 덱 (카드 없음)',null,0);const p=deck('설명 있는 덱',null,8,{description:'공유받은 덱'});cards.filter(x=>x.deckId===p.id).slice(0,6).forEach(x=>ratings[x.id]='known');deck('미생물 그람양성균',null,7);
 return{schema:2,folders,decks,cards,ratings,events:[],trash:[],media:{},settings:{sort:'manual',layout:'list',theme:'light',gradingIndividual:true}}}
const launch=()=>chromium.launch({channel:process.env.PW_CHANNEL||'chrome'});
const DEVS={pc:{viewport:{width:+process.env.W||1440,height:900},deviceScaleFactor:1},ph:{viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true},tab:{viewport:{width:820,height:1180},deviceScaleFactor:1,hasTouch:true}};
async function open(b,{device='pc',theme='light',layout='list',out=OUT,seed=process.env.SEED||null,reducedMotion=null,url=URL0}={}){
 mkdirSync(out,{recursive:true});const ctx=await b.newContext({...DEVS[device],...(reducedMotion?{reducedMotion}:{})}),page=await ctx.newPage();page.setDefaultTimeout(8000);
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.message)});page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.goto(url);await page.waitForSelector('.home-heading');
 {const st=seed?JSON.parse(readFileSync(seed,'utf8')):makeSeed();st.settings={...st.settings,layout,theme};await page.locator('[data-nav="settings"]').first().evaluate(e=>e.click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await page.waitForTimeout(500);await page.locator('[data-nav="home"]').first().evaluate(e=>e.click());await page.waitForTimeout(400)}
 const shot=async(name,opt={})=>{const path=out+device+'-'+theme+'-'+name+'.png';await page.screenshot({path,...opt});return path};
 return{ctx,page,shot,errors,close:()=>ctx.close()}}
const scan=()=>{
 const vis=e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&r.height>0&&c.visibility!=='hidden'&&+c.opacity>.05};
 const drop=/^(is-|more-open$|selected$|current$|star-on$|active$|open$|on$|has-|chosen$|correct$|wrong$|right$|picked$|cs-|kind-|type-|color-|flash$|done$|study-done$|swiping$|dragging$|name-long|name-longer|shared-tile$|two-lines$|filtered$)/;
 const sig=e=>e.tagName.toLowerCase()+[...e.classList].filter(c=>!drop.test(c)).sort().map(c=>'.'+c).join('');
 const out=[],seenGroups=new Set();
 const roots=[...document.querySelectorAll('#main, #sidebar, dialog[open], .tile-pop, .deck-menu, #toast')];
 for(const root of roots)for(const p of [root,...root.querySelectorAll('*')]){
  const kids=[...p.children].filter(vis);if(kids.length<2)continue;const by={};for(const k of kids)(by[sig(k)]??=[]).push(k);
  for(const [s,all] of Object.entries(by)){if(all.length<2)continue;const r0=all[0].getBoundingClientRect();if(r0.width<150||!all[0].querySelector('*'))continue;
   // boxes side by side (a grid) are compared with the boxes of their own row only: each row of boxes shares its heights, rows differ on purpose
   const tops=new Map();for(const r of all){const t=Math.round(r.getBoundingClientRect().top);(tops.get(t)||tops.set(t,[]).get(t)).push(r)}const grid=[...tops.values()].some(v=>v.length>1);
   for(const rows of grid?[...tops.values()].filter(v=>v.length>1):[all]){
   // rows stacked in one column only (same left edge) — tiles side by side in a grid are compared too, each against its own box
   const cellsOf=row=>{const m=new Map(),rr=row.getBoundingClientRect();for(const e of row.querySelectorAll('button,input,select,textarea,img,svg,h1,h2,h3,h4,label,small,b,strong,kbd,.progress-track,.no-cards,[class*=chip],[class*=badge],[class*=pill],[class*=count],[class*=meta],span[class],p[class]')){if(!vis(e)||e.closest('svg')&&e.tagName!=='svg')continue;let k=sig(e)+(e.dataset.action?'@'+e.dataset.action:'')+(e.dataset.mode?'/'+e.dataset.mode:'');let n=0;while(m.has(k+'#'+n))n++;const q=e.getBoundingClientRect();m.set(k+'#'+n,{l:q.left-rr.left,r:rr.right-q.right,t:q.top-rr.top,cy:(q.top+q.bottom)/2-rr.top,w:q.width,h:q.height,tag:e.tagName.toLowerCase(),txt:(e.textContent||'').trim().slice(0,14)})}return m};
   const maps=rows.slice(0,60).map(cellsOf),keys=new Set(maps.flatMap(m=>[...m.keys()]));
   for(const k of keys){const v=maps.map(m=>m.get(k)).filter(Boolean);if(v.length<2)continue;const sp=f=>Math.max(...v.map(f))-Math.min(...v.map(f));
    const L=sp(x=>x.l),R=sp(x=>x.r),H=sp(x=>x.h),T=sp(x=>x.cy),W=sp(x=>x.w);const control=/^(button|input|select|textarea|img|svg)$/.test(v[0].tag)||/progress-track|no-cards/.test(k);
    const flags=[];if(L>1.5&&R>1.5)flags.push('X');if(H>1.5&&control)flags.push('H');if(T>1.5&&maps.every(m=>true)&&sp(x=>x.t)>1.5&&Math.abs(sp(x=>x.t)-0)>1.5)flags.push('Y');
    if(!flags.length)continue;const id=s+'|'+k;if(seenGroups.has(id))continue;seenGroups.add(id);
    out.push({f:flags.join(''),group:(sig(p).slice(0,46)+' > '+s.slice(0,40))+' ×'+rows.length,cell:k.slice(0,70),control,n:v.length,L:+L.toFixed(1),R:+R.toFixed(1),W:+W.toFixed(1),H:+H.toFixed(1),Y:+sp(x=>x.t).toFixed(1),eg:[...new Set(v.map(x=>x.txt))].slice(0,3).join(' / ')})}}}}
 return out};
const steps={
 home:async p=>{},
 'home-grid':async p=>{await p.locator('[data-action="layout"][data-value="grid"], [data-layout="grid"], .layout-switch button').first().click().catch(()=>{});await p.waitForTimeout(500)},
 'home-drawer':async p=>{await p.locator('.decktile h3').first().click();await p.waitForTimeout(500);await p.locator('.decktile h3').nth(2).click().catch(()=>{});await p.waitForTimeout(500)},
 folder:async p=>{await p.locator('.foldertile .folder-open').first().click();await p.waitForTimeout(600)},
 'folder-select':async p=>{await p.locator('.foldertile .folder-open').first().click();await p.waitForTimeout(500);await p.locator('[data-action="select-mode"]:visible').first().click();await p.waitForTimeout(300);for(const t of await p.locator('.decktile:visible').all().then(a=>a.slice(0,2)))await t.click({position:{x:60,y:14}}).catch(()=>{});await p.waitForTimeout(400)},
 search:async p=>{await p.locator('#globalSearch').fill('근');await p.waitForTimeout(900)},
 favorites:async p=>{await nav(p,'favorites')},
 trash:async p=>{await nav(p,'trash')},
 timer:async p=>{await nav(p,'timer');await p.locator('[data-action="timer-pick"]:visible').first().click();await p.waitForTimeout(400);for(const b of await p.locator('#modalBody [data-pick-folder]').all())await b.check();for(const b of await p.locator('#modalBody [data-pick-deck]').all())await b.check().catch(()=>{});await p.locator('#modalOK').click();await p.waitForTimeout(400);await p.locator('#timerGoalM').fill('90');await p.locator('#timerGoalM').blur();await p.waitForTimeout(300)},
 'timer-log':async p=>{await nav(p,'timer');await p.locator('[data-action="timer-view"][data-value="log"]').click();await p.waitForTimeout(400)},
 'boot-pick':async p=>{await nav(p,'settings');await p.locator('#bootDeckPick').click();await p.waitForTimeout(500)},
 'timer-pick':async p=>{await nav(p,'timer');await p.locator('[data-action="timer-pick"]:visible').first().click();await p.waitForTimeout(500)},
 settings:async p=>{await nav(p,'settings')},
 shared:async p=>{await nav(p,'shared')},
 'deck-edit':async p=>{await openDeck(p)},
 'deck-edit-write':async p=>{await openDeck(p);await p.locator('.unified-tools [data-action="write-cards"]:visible').first().click();await p.waitForTimeout(700)},
 'deck-edit-attach':async p=>{await openDeck(p);await p.locator('.unified-tools [data-action="attach-file"]:visible').first().click();await p.waitForTimeout(600)},
 'deck-edit-shelf':async p=>{await openDeck(p);await p.locator('.unified-tools [data-action="work-copy"]:visible').first().click();await p.waitForTimeout(800)},
 'deck-edit-select':async p=>{await openDeck(p);await p.evaluate(()=>document.querySelector('.unified-tools [data-action="select-mode"]')?.click());await p.waitForTimeout(500);for(const t of await p.locator('.cardrow:visible').all().then(a=>a.slice(0,2)))await t.click({position:{x:120,y:12}}).catch(()=>{});await p.waitForTimeout(300)},
 'deck-edit-info':async p=>{await openDeck(p);await p.locator('.work-info:visible, [data-action="work-info"]:visible').first().click().catch(()=>{});await p.waitForTimeout(500)},
 editor:async p=>{await openDeck(p);await p.locator('.cardrow [data-action="edit-card"]:visible, .cardrow [data-action="work-edit"]:visible, .cardrow button[aria-label*="수정"]:visible').first().click().catch(()=>{});await p.waitForTimeout(800)},
 study:async p=>{await study(p)},
 'study-reveal':async p=>{await study(p);const c=p.locator('.active-study .choice:visible').first();if(await c.count())await c.click();else await p.locator('[data-action="study-submit"]:visible,[data-action="study-reveal"]:visible').first().click();await p.waitForTimeout(700)},
 'study-list':async p=>{await study(p);await p.locator('.active-study [data-action="study-jump-open"]:visible, .active-study .study-position:visible').first().click();await p.waitForTimeout(600)},
 'study-opts':async p=>{await study(p);await p.locator('.active-study .study-opts-toggle:visible').first().click().catch(()=>{});await p.waitForTimeout(500)},
 'new-deck-menu':async p=>{await p.locator('#newDeck:visible, .mobile-create [data-create-kind="deck"]:visible, [data-action="direct-create"][data-kind="deck"]:visible').first().click();await p.waitForTimeout(400)},
 'deck-menu':async p=>{await p.locator('.decktile .tile-more:visible').first().click();await p.waitForTimeout(500)},
 'folder-menu':async p=>{await p.locator('.foldertile .tile-more:visible').first().click();await p.waitForTimeout(500)},
};
const nav=async(p,r)=>{if(await p.locator('#menu').isVisible()&&!await p.locator('#sidebar').evaluate(el=>el.classList.contains('open')))await p.locator('#menu').click();await p.locator('[data-nav="'+r+'"]').click();await p.waitForTimeout(700)};
const openDeck=async p=>{await p.evaluate(n=>{const t=[...document.querySelectorAll('.decktile')].find(t=>t.textContent.includes(n))||document.querySelector('.decktile');t.querySelector('[data-action="open-deck"]').click()},process.env.DECK||'미생물');await p.waitForSelector('#workName',{timeout:6000});await p.waitForTimeout(500)};
const study=async p=>{await p.locator('.decktile h3').nth(+process.env.NTH||3).click();await p.waitForTimeout(450);await p.locator('.decktile .study-main:visible').first().click();await p.waitForTimeout(350);{const h=p.locator('.decktile .study-how [data-as=""]:visible').first();if(await h.count())await h.click()} /* two steps since 2026-12-23: what, then how */await p.waitForSelector('.active-study');await p.waitForTimeout(800)};
async function runScan(filter){
 const b=await launch(),all=[];
 for(const device of (process.env.DEV||'pc,ph').split(','))for(const [name,fn] of Object.entries(steps)){if(!filter.test(name))continue;
  const {page,errors,close}=await open(b,{device,layout:process.env.LAYOUT||'list',theme:process.env.THEME||'light'});
  try{await page.waitForTimeout(350);await fn(page);await page.mouse.move(2,2);await page.waitForTimeout(250);const found=await page.evaluate(scan);await page.screenshot({path:OUT+'scan-'+device+'-'+name+'.png'});
   const ig=new RegExp(process.env.IGNORE||'progress-percent|progress-(known|missed|fresh)|^p\\.muted\\.small|deck-total|fs-long');const rows=found.filter(x=>(x.control||x.f.includes('X'))&&!ig.test(x.cell)).sort((a,b)=>Math.max(b.L&&b.R?Math.min(b.L,b.R):0,b.H)-Math.max(a.L&&a.R?Math.min(a.L,a.R):0,a.H));
   console.log('## '+device+' '+name+' — '+rows.length+' flagged'+(errors.filter(e=>!/favicon/.test(e)).length?' ERR '+errors[0].slice(0,80):''));for(const x of rows.slice(0,+process.env.TOP||14))console.log('  '+x.f.padEnd(3)+' L'+x.L+' R'+x.R+' W'+x.W+' H'+x.H+' Y'+x.Y+' ×'+x.n+' | '+x.cell+' | in '+x.group+' | '+x.eg);all.push({device,name,rows})}
  catch(e){console.log('## '+device+' '+name+' STEP ERR '+e.message.split('\n')[0].slice(0,140))}
  await close()}
 writeFileSync(OUT+'scan.json',JSON.stringify(all));await b.close()}
const census=()=>{const vis=e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&r.height>0&&c.visibility!=='hidden'&&+c.opacity>.05&&r.top<innerHeight*2.5};
 const drop=/^(is-|more-open$|selected$|current$|star-on$|active$|open$|on$|has-|chosen$|cs-|flash$|done$|study-done$|name-long|name-longer|two-lines$|key-bind$)/;
 const sig=e=>e.tagName.toLowerCase()+[...e.classList].filter(c=>!drop.test(c)).sort().map(c=>'.'+c).join('');
 const ctxOf=e=>{const p=e.closest('.toolbar,.unified-tools,.selectionbar,.study-dock,.study-top,.study-options,.row-side,.row-actions,.folder-buttons,.studybuttons,.study-drawer,.tile-pop,.deck-menu,dialog,.settings,.search-filters,.work-head,.bulk-card,.cardrow,.resultrow,.decktile,.foldertile,#sidebar,header')||e.parentElement;return p?(p.id?'#'+p.id:p.tagName.toLowerCase()+'.'+[...p.classList].slice(0,2).join('.')):''};
 const items=[];for(const root of document.querySelectorAll('header, #main, #sidebar, dialog[open], .tile-pop, .deck-menu'))for(const e of root.querySelectorAll('button,input:not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea,h1,h2,h3,.panel,kbd,.chip,[class*=badge],[class*=pill]')){if(!vis(e))continue;const c=getComputedStyle(e),r=e.getBoundingClientRect();
  items.push({k:sig(e),ctx:ctxOf(e),h:Math.round(r.height*2)/2,fs:c.fontSize,fw:c.fontWeight,rad:c.borderTopLeftRadius,pad:c.paddingLeft+'/'+c.paddingRight,txt:(e.textContent||e.getAttribute('aria-label')||e.placeholder||'').trim().replace(/\s+/g,' ').slice(0,16),icon:!!e.querySelector('svg')&&!(e.textContent||'').trim()})}
 const m=document.querySelector('#main'),mr=m.getBoundingClientRect(),h1=[...m.querySelectorAll('h1')].find(vis),tb=[...m.querySelectorAll('.toolbar,.unified-tools')].find(vis),first=[...m.querySelectorAll('.panel,.library-list,.deckgrid,.foldergrid,.work-target,.settings section,.study-stage')].find(vis);
 const box=e=>e?{l:Math.round(e.getBoundingClientRect().left-mr.left),r:Math.round(mr.right-e.getBoundingClientRect().right),t:Math.round(e.getBoundingClientRect().top+scrollY)}:null;
 return{items,frame:{h1:h1&&{...box(h1),fs:getComputedStyle(h1).fontSize,fw:getComputedStyle(h1).fontWeight,txt:h1.textContent.trim().slice(0,12)},tools:box(tb),content:box(first),pad:getComputedStyle(m).paddingLeft+' '+getComputedStyle(m).paddingRight+' top '+getComputedStyle(m).paddingTop}}};
async function runCensus(filter){const b=await launch();
for(const device of (process.env.DEV||'pc,ph').split(',')){const agg=new Map(),frames=[];
 for(const [name,fn] of Object.entries(steps)){if(!filter.test(name))continue;const {page,close}=await open(b,{device,layout:process.env.LAYOUT||'list',theme:process.env.THEME||'light'});
  try{await page.waitForTimeout(300);await fn(page);await page.mouse.move(2,2);await page.waitForTimeout(250);const {items,frame}=await page.evaluate(census);frames.push([name,frame]);
   for(const it of items){const key=it.k+(it.icon?' [icon]':'');const look=it.h+'h '+it.fs+' w'+it.fw+' r'+it.rad+' p'+it.pad;const a=agg.get(key)||agg.set(key,new Map()).get(key);const v=a.get(look)||a.set(look,{n:0,where:new Set(),eg:new Set()}).get(look);v.n++;v.where.add(name+':'+it.ctx);if(v.eg.size<3)v.eg.add(it.txt)}}
  catch(e){console.log('STEP ERR',device,name,e.message.split('\n')[0].slice(0,120))}await close()}
 const lines=[];for(const [k,looks] of [...agg].sort((a,b)=>b[1].size-a[1].size)){if(looks.size<2)continue;lines.push('### '+k+' — '+looks.size+' looks');for(const [look,v] of [...looks].sort((a,b)=>b[1].n-a[1].n))lines.push('   '+String(v.n).padStart(4)+'× '+look+' | '+[...v.where].slice(0,4).join(', ').slice(0,150)+' | '+[...v.eg].join(' / '))}
 writeFileSync(OUT+'census-'+device+'.txt','# frames\n'+frames.map(([n,f])=>n.padEnd(18)+JSON.stringify(f)).join('\n')+'\n\n# kinds with more than one look\n'+lines.join('\n'));console.log(device,'kinds with >1 look:',lines.filter(l=>l.startsWith('###')).length,'→ '+OUT+'census-'+device+'.txt')}
await b.close()}
const mode=process.argv[2],filter=process.argv[3]?new RegExp(process.argv[3]):/./;mkdirSync(OUT,{recursive:true});
if(mode==='scan')await runScan(filter);else if(mode==='census')await runCensus(filter);else console.log('usage: node dev/harness/uniform.mjs scan|census [scenario regex]   (scenarios: '+Object.keys(steps).join(' ')+')');
