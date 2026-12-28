// 핵심 검사 (배포 전마다, 목표 2분): 자주 쓰는 기능과, 아이폰에서 실제로 생겼던 문제만. 새로 넣을 때는 둘 중 하나여야 한다.
import {readFileSync} from 'node:fs';
import {test,expect,png,deck,card,mcq,boot,home,stored,rated,timed,menu,still,study,dock,wide,finger,line,row,Q} from './kit.mjs';
const BLUE=png(400,300,[20,60,200]),GREEN=png(300,500,[20,150,60]),five=['자뼈머리','노뼈머리','위팔뼈 도르래','갈고리돌기','노뼈거친면'];
const long='이 구조물은 앞쪽에서 뒤쪽으로 지나가며 신경과 혈관이 함께 지나간다. ';

test('첫 화면: 덱이 뜨고, 옆으로 넘치지 않고, 끝없이 불러오지 않는다',async({page})=>{
 await boot(page,{folders:[{id:'f',name:'해부학 폴더',parentId:null,color:'none'}],decks:[deck('a','아주 긴 이름의 덱 팔과 다리의 근육 신경 혈관'),deck('b','둘째 덱'),deck('c','안쪽 덱',{folderId:'f'})],cards:[card('a1','a','가'),card('b1','b','나'),card('c1','c','다')],ratings:{a1:'known'}});
 await expect(row(page,'둘째 덱')).toBeVisible();await expect(page.locator('.foldertile').filter({hasText:'해부학 폴더'})).toBeVisible();
 for(const width of [320,393,430]){await page.setViewportSize({width,height:700});await expect.poll(()=>wide(page),{message:width+'px'}).toEqual([])}});

test('첫 화면: 옛 모양 파일(style.css)이 남아 있으면 스스로 새로 받는다 (2026-12-12)',async({page})=>{
 let asked=0;await page.route(/\/v2\/style\.css/,async r=>{asked++;if(asked>1)return r.continue();const css=readFileSync(new URL('../../public/v2/style.css',import.meta.url),'utf8');await r.fulfill({contentType:'text/css',body:css.replace(/--dc-css-release:\d+/g,'--dc-css-release:1')})});
 await boot(page,{decks:[deck('a','덱')],cards:[card('a1','a','가')]});
 await expect.poll(()=>page.evaluate(async()=>getComputedStyle(document.documentElement).getPropertyValue('--dc-css-release').trim()===String((await import('./app.mjs?v='+document.querySelector('script[src*="app.mjs"]').src.split('v=')[1])).RELEASE))).toBe(true);expect(asked).toBeGreaterThan(1)});

test('목록: 폴더와 덱은 줄 어디를 눌러도 열린다 (2026-12-28)',async({page})=>{
 await boot(page,{folders:[{id:'f',name:'해부학',parentId:null,color:'none'}],decks:[deck('in','안쪽 덱',{folderId:'f'}),deck('out','바깥 덱')],cards:[card('c1','in','가'),card('c2','out','나')]});
 const D=row(page,'바깥 덱'),box=await D.boundingBox();await page.touchscreen.tap(box.x+box.width*.45,box.y+box.height*.8);await expect(D).toHaveClass(/study-open/);await still(page);await D.locator('h3').tap();await expect(D).not.toHaveClass(/study-open/);await still(page);
 const F=page.locator('.foldertile').first(),fb=await F.boundingBox();await page.touchscreen.tap(fb.x+fb.width*.3,fb.y+fb.height*.75);await expect(row(page,'안쪽 덱')).toBeVisible();await expect(row(page,'바깥 덱')).toHaveCount(0)});

test('학습: 선지를 누르면 채점되고, 다음 카드로 가고, 다시 열어도 기록이 남아 있다',async({page})=>{
 await boot(page,{decks:[deck('a','객관식 덱')],cards:[mcq('q1','a','첫째 문제',five,1,{explanation:long}),mcq('q2','a','둘째 문제',five,0),mcq('q3','a','셋째 문제',five,2)],settings:{autoCorrectQuiz:false}});
 await study(page,'객관식 덱');await expect(page.locator(Q)).toContainText('첫째 문제');await page.locator(Q+' .choice[data-index="1"]').tap();await expect(page.locator(Q+' .choice.right')).toContainText('노뼈머리');
 await page.locator('.active-study [data-rating="known"]:visible').first().tap();await expect(page.locator(Q)).toContainText('둘째 문제');await still(page);
 await page.locator(Q+' .choice[data-index="3"]').tap();await expect(page.locator(Q+' .choice.right')).toContainText('자뼈머리');await still(page);await page.locator('.active-study [data-rating="missed"]:visible').first().tap();await expect(page.locator(Q)).toContainText('셋째 문제');
 await expect.poll(()=>rated(page)).toMatchObject({q1:'known',q2:'missed'});
 await page.reload();await expect(page.locator('#main')).toContainText('객관식 덱');expect(await rated(page)).toMatchObject({q1:'known',q2:'missed'})});

test('학습: 사진 선지는 제 칸 안에 있고 서로 겹치지 않는다 (2026-12-12)',async({page})=>{
 await boot(page,{decks:[deck('a','사진 선지')],cards:[mcq('q1','a','알맞은 사진은?',['가','나','다','라'],1,{optionMedia:[['p1'],['p2'],['p1'],['p2']]})],media:{p1:{data:BLUE},p2:{data:GREEN}}});
 await study(page,'사진 선지');await expect(page.locator(Q+' .choice img')).toHaveCount(4);await expect.poll(()=>page.evaluate(q=>{const bad=[],all=[...document.querySelectorAll(q+' .choice')];for(const c of all){const i=c.querySelector('img'),a=i.getBoundingClientRect(),b=c.getBoundingClientRect();if(!i.naturalWidth||a.height<20)bad.push('no picture');if(a.top<b.top-1||a.bottom>b.bottom+1||a.left<b.left-1||a.right>b.right+1)bad.push('out of its box')}
  for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){const a=all[i].getBoundingClientRect(),b=all[j].getBoundingClientRect();if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)bad.push(i+' over '+j)}return bad},Q)).toEqual([])});

test('학습: 빈칸을 열어도 글이 한 줄 늘거나 줄지 않는다 (2026-12-15 간성뇌증)',async({page})=>{
 await boot(page,{decks:[deck('a','빈칸 덱')],cards:[card('c1','a','간경변의 합병증으로 {{간성뇌증}}이 생기면 {{락툴로오스}}를 쓰고, 치핵은 {{PPH(Stapled hemorrhoidopexy)}}로 {{Dentate line}} 위쪽 점막을 절제한다.',{type:'cloze',back:''})]});
 await study(page,'빈칸 덱');const blanks=page.locator(Q+' .blank'),tall=()=>page.locator(Q+' .prompt').evaluate(e=>e.getBoundingClientRect().height);await expect(blanks).toHaveCount(4);
 for(let i=0;i<4;i++){const b=page.locator(Q+' .blank[data-index="'+i+'"]');await b.tap();await expect(b).toHaveClass(/revealed/);await expect(page.locator('.blank-morph-box')).toHaveCount(0);await still(page);const open=await tall(),word=await b.evaluate(e=>({cut:e.scrollWidth-e.clientWidth,h:e.getBoundingClientRect().height}));expect(word.cut,'빈칸 '+i).toBeLessThanOrEqual(2);
  await page.evaluate(()=>dispatchEvent(new Event('resize')));await still(page);expect(Math.abs(await tall()-open),'빈칸 '+i).toBeLessThanOrEqual(2)}});

test('학습: 해설은 첫 줄부터 보이고 오른쪽이 잘리지 않는다 (2026-12-24)',async({page})=>{
 await boot(page,{decks:[deck('x','해설 덱')],cards:[card('x1','x','',{type:'image',back:'Middle collateral artery',note:'P1 40쪽',frontMedia:['ph'],explanation:'| 항목 | 내용 |\n|---|---|\n'+Array.from({length:12},(_,i)=>'| 줄'+i+' | 조금 길게 적은 설명이 두 줄로 넘어가도록 써 둔 글이에요 |').join('\n')})],media:{ph:{data:GREEN}}});
 await study(page,'해설 덱');await dock(page,'study-submit').tap();const q=page.locator(Q),sum=q.locator('.exp-drop>summary');await expect(sum).toBeVisible();await still(page);await sum.tap();const body=q.locator('.exp-drop-body');await expect(body).toBeVisible();await still(page);
 const box=await body.boundingBox(),head=await q.locator('.study-card-head').boundingBox(),W=page.viewportSize().width;expect(box.y).toBeGreaterThanOrEqual(head.y+head.height-1);expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(W+1);await expect(body.locator('th').first()).toBeInViewport();
 expect(await body.evaluate(e=>{const w=e.querySelector('.text-table-wrap')||e;return w.scrollWidth-w.clientWidth})).toBeLessThanOrEqual(1);expect(await wide(page)).toEqual([])});

test('학습: 가림 칸은 답 전에 글자를 덮고 답 뒤에 걷힌다 (2026-12-28)',async({page})=>{
 // light names on a blue photo, a line that arrives at the first one: the small square stands at the line, the name is gone, the photo around it is not
 const Y=[.1,.42,.74],masks=Y.map((y,k)=>({x:.6,y,w:.3,h:.16,kind:k?'hide':'ask'})),pic=png(400,300,(x,y)=>x>.7&&x<.88&&Y.some(t=>y>t+.04&&y<t+.12)&&Math.floor(x*100)%2||y>.176&&y<.184&&x>.3&&x<.69?[250,250,250]:[20,60,200]);
 await boot(page,{decks:[deck('m','가림 덱')],cards:[mcq('m1','m','',['가가','나나','다다'],0,{frontMedia:['ph'],masks})],media:{ph:{data:pic}}});await study(page,'가림 덱');
 const img=page.locator(Q+' img.covered-photo');await expect(img).toHaveAttribute('src',/^blob:/);const see=()=>img.evaluate(async im=>{await im.decode();const c=document.createElement('canvas');c.width=400;c.height=300;const g=c.getContext('2d');g.drawImage(im,0,0,400,300);const n=(x0,x1,y0,y1,is)=>{const d=g.getImageData(400*x0,300*y0,400*(x1-x0),300*(y1-y0)).data;let k=0;for(let i=0;i<d.length;i+=4)if(is(d[i],d[i+1],d[i+2]))k++;return k},light=(r,gr,b)=>r>200&&gr>200&&b>200,red=(r,gr,b)=>r>170&&gr<90&&b<90;
  return{names:[.1,.42,.74].map(y=>n(.76,.89,y+.03,y+.13,light)>20),red:n(.67,.76,.1,.26,red)>20,elsewhere:n(0,.6,0,1,red),line:n(.35,.6,.17,.19,light)>60}});
 await expect.poll(see).toEqual({names:[false,false,false],red:true,elsewhere:0,line:true});const w=await img.evaluate(i=>i.getBoundingClientRect().width/i.closest('.study-question-body').getBoundingClientRect().width);expect(w).toBeGreaterThan(.8);
 await dock(page,'study-reveal').tap();await still(page);await expect.poll(async()=>(await see()).names).toEqual([true,true,true])});

test('사진 넣기: 사파리는 WebP를 만들지 못해도 사진이 작아지고, 비치는 사진은 비친 채로 남는다 (2026-12-28)',async({page})=>{
 await boot(page,{decks:[deck('a','덱')],cards:[card('a1','a','가')]});
 const r=await page.evaluate(async()=>{const {readImage}=await import('./editor.mjs'),mk=async clear=>{const c=document.createElement('canvas');c.width=1000;c.height=700;const g=c.getContext('2d');if(!clear){g.fillStyle='#fff';g.fillRect(0,0,1000,700)}let x=5;const R=()=>(x=(x*1103515245+12345)&0x7fffffff)/0x7fffffff;for(let i=0;i<2500;i++){g.fillStyle=`rgb(${R()*255},${R()*255},${R()*255})`;g.fillRect(R()*600,R()*700,20,20)}const b=await new Promise(ok=>c.toBlob(ok,'image/png'));return new File([b],'a.png',{type:'image/png'})};
  const look=async(f,d)=>{const i=new Image();i.src=d;await i.decode();const c=document.createElement('canvas');c.width=1000;c.height=700;const g=c.getContext('2d');g.drawImage(i,0,0);return{type:/^data:(.*?);/.exec(d)[1],small:d.length<f.size*4/3,w:i.naturalWidth,right:[...g.getImageData(900,350,1,1).data]}};
  const a=await mk(false),b=await mk(true);return{size:a.size,shot:await look(a,await readImage(a)),clear:await look(b,await readImage(b))}});
 expect(r.size).toBeGreaterThan(61440);expect(r.shot).toMatchObject({small:true,w:1000});expect(['image/webp','image/jpeg']).toContain(r.shot.type);expect(Math.min(...r.shot.right)).toBeGreaterThan(245);expect(r.clear.w).toBe(1000);expect(r.clear.right[3]).toBe(0)});

test('학습: 옆으로 밀면 다음 카드로 넘어간다',async({page})=>{
 await boot(page,{decks:[deck('a','밀기 덱')],cards:[card('c1','a','첫째 카드'),card('c2','a','둘째 카드')]});await study(page,'밀기 덱');const q=page.locator(Q);await expect(q).toContainText('첫째 카드');
 await finger(q,line(-190,4,12),{fx:.75,fy:.4});await expect(q).toContainText('둘째 카드');await still(page);await finger(q,line(190,4,12),{fx:.25,fy:.4});await expect(q).toContainText('첫째 카드')});

test('메뉴: 서랍을 열어도 위 머리줄이 남아 있고 뒤 화면은 움직이지 않는다 (2026-12-12)',async({page})=>{
 await boot(page,{decks:Array.from({length:22},(_,i)=>deck('d'+i,'덱 '+i)),cards:Array.from({length:22},(_,i)=>card('c'+i,'d'+i,'문제 '+i))});await page.evaluate(()=>scrollTo(0,500));await expect.poll(()=>page.evaluate(()=>Math.round(scrollY))).toBeGreaterThan(300);const y=await page.evaluate(()=>scrollY);
 await menu(page);expect(await page.evaluate(()=>scrollY)).toBe(y);expect((await page.locator('#menu').boundingBox()).y).toBeGreaterThanOrEqual(0);
 expect((await finger(page.locator('#sidebarShade'),line(0,-120,5),{fx:.95,fy:.5})).free,'뒤 화면이 손가락을 따라 움직임').toBe(false);
 await page.locator('#sidebar [data-nav="settings"]').tap();await expect(page.locator('#main h1')).toHaveText('설정')});

test('글 쓰기: 입력칸을 눌러도 화면이 커지지 않고, 줄은 평소에 글자 선택이 막혀 있지 않다 (2026-12-13)',async({page})=>{
 await boot(page,{decks:[deck('a','제목 덱')],cards:[card('a1','a','가')]});expect(await page.locator('meta[name=viewport]').getAttribute('content')).toContain('maximum-scale');
 expect(await row(page,'제목 덱').evaluate(e=>getComputedStyle(e).webkitUserSelect)).not.toBe('none');
 await page.locator('#newDeck:visible,.mobile-create [data-kind="deck"]:visible').first().tap();await still(page);await page.locator('.deck-menu [data-action="direct-create"]').tap();const name=page.locator('#workName');await expect(name).toBeVisible();await still(page);await name.tap();await expect(name).toBeFocused();await name.fill('새로 만든 덱');
 expect(await name.evaluate(e=>getComputedStyle(e).webkitUserSelect)).not.toBe('none');
 await page.locator('[data-action="write-cards"]').tap();const front=page.locator('.bulk-card textarea,.bulk-card [contenteditable=true]').first();await expect(front).toBeVisible();await still(page);await front.fill('새 문제');await page.locator('.bulk-card textarea,.bulk-card [contenteditable=true]').nth(1).fill('새 답');await page.locator('[data-action="bulk-save"]:visible').first().tap();await expect(name).toBeVisible();
 await expect.poll(async()=>JSON.stringify(await stored(page))).toContain('새 문제')});

test('타이머: 시작하면 첫 덱이 열리고 시간이 간다',async({page})=>{
 await boot(page,{decks:[deck('a','심장'),deck('b','폐')],cards:[card('a1','a','심장 문제'),card('b1','b','폐 문제')]},{local:timed(['a','b'])});await menu(page,'timer');await expect(page.locator('#main h1')).toHaveText('타이머');expect(await wide(page)).toEqual([]);
 await page.locator('.timer-start').tap();await expect(page.locator(Q)).toContainText('심장 문제');const chip=page.locator('.study-timer');await expect(chip).toBeVisible();const was=await chip.innerText();await expect.poll(()=>chip.innerText()).not.toBe(was)});

test('게임: 게임 화면이 오류 없이 열린다',async({page})=>{
 await boot(page,{decks:[deck('a','덱')],cards:[card('a1','a','가')]},{local:{'dc-game-mode':'1'}});await menu(page,'game');await expect.poll(()=>page.locator('#main').evaluate(e=>e.innerText.trim().length),{timeout:12000}).toBeGreaterThan(20);expect(await wide(page)).toEqual([])});

test('설정: 다크로 바꾸면 바로 바뀌고 다시 열어도 다크다',async({page})=>{
 await boot(page,{decks:[deck('a','덱')],cards:[card('a1','a','가')]});const dark=()=>page.evaluate(()=>{const [r,g,b]=getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g).map(Number);return r+g+b<200});expect(await dark()).toBe(false);
 await page.locator('#theme').tap();await expect.poll(dark).toBe(true);await still(page);await page.reload();await home(page);expect(await dark()).toBe(true)});
