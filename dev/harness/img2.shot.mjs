import {test,expect,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
const OUT='/home/claude/shots/img2/';fs.mkdirSync(OUT,{recursive:true});
const pic='data:image/jpeg;base64,'+fs.readFileSync('/home/claude/work/img/p1.jpg').toString('base64'),pic2='data:image/jpeg;base64,'+fs.readFileSync('/home/claude/work/img/p2.jpg').toString('base64');
if(process.env.MOB){const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d)}
const W=+process.env.AW||1280,H=+process.env.AH||800,P=(process.env.MOB?'mob':W+'x'+H)+'-';
const state={schema:2,folders:[],decks:[{id:'d',name:'해부 땡시 사진',folderId:null,color:'none',description:''}],
 cards:[{id:'c1',deckId:'d',type:'image',front:'',back:'좌심실',frontMedia:['img','img2'],note:'골학강의자료.pdf 5쪽 · Typical vertebra (schematic) & lumbar vertebral column',explanation:'화살표는 좌심실 벽. 심첨부를 이루며 우심실보다 벽이 두껍다(약 3배). 승모판을 통해 좌심방에서 혈액을 받고 대동맥판을 통해 대동맥으로 보낸다.'},
  {id:'c2',deckId:'d',type:'image',front:'화살표가 가리키는 구조물은?',back:'승모판',frontMedia:['img'],explanation:'짧은 해설'}],
 ratings:{},events:[],trash:[],media:{img:{data:pic},img2:{data:pic2}},settings:{sort:'manual',layout:'grid',theme:'system'}};
test('img',async({page})=>{test.setTimeout(120000);if(!process.env.MOB)await page.setViewportSize({width:W,height:H});await open(page);
 const nav=async n=>{if(await page.locator('#menu').isVisible()){await page.locator('#menu').click();await page.waitForTimeout(400)}await page.locator('[data-nav="'+n+'"]').click()};
 await nav('settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await nav('home');await page.waitForTimeout(400);
 const shot=async n=>{await page.locator('#toast').evaluate(el=>el.hidden=true).catch(()=>{});await page.screenshot({path:OUT+P+n+'.png'})};
 await page.locator('.decktile [data-action="study"][data-mode="continue"]').first().click();await page.waitForTimeout(700);
 const info=async()=>page.evaluate(()=>{const q=document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question'),img=q?.querySelector('.study-media img,img');const r=e=>e?Math.round(e.getBoundingClientRect().height):0;return{card:r(q),img:img?Math.round(img.getBoundingClientRect().width)+'x'+r(img):0,scroll:q?q.scrollHeight-q.clientHeight:0,imgs:[...q.querySelectorAll('img')].map(i=>Math.round(i.getBoundingClientRect().height)),frames:[...q.querySelectorAll('.zoom-frame')].map(i=>Math.round(i.getBoundingClientRect().height)),fit:q.style.getPropertyValue('--fit-img-h')}});
 console.log(P,'c1',JSON.stringify(await info()));await shot('1-q');
 await page.locator('[data-action="study-submit"]').first().click();await page.waitForTimeout(900);console.log(P,'c1 revealed',JSON.stringify(await info()));await shot('2-revealed');
 const zf=page.locator('.active-study>.study-stage:not(.swipe-peek-stage) .zoom-frame').first();const zb=await zf.boundingBox();await page.mouse.dblclick(zb.x+zb.width*.3,zb.y+zb.height*.5);await page.waitForTimeout(500);await shot('2b-zoom');await page.mouse.dblclick(zb.x+zb.width*.3,zb.y+zb.height*.5);await page.waitForTimeout(400);
 const t=page.locator('.exp-drop summary');if(await t.count()){await t.first().click();await page.waitForTimeout(500);await shot('3-exp-open')}
 await page.locator('[data-action="study-next"],[data-action="study-skip"]').first().evaluate(e=>e.click());await page.waitForTimeout(800);console.log(P,'c2',JSON.stringify(await info()));await shot('4-q2');
});
