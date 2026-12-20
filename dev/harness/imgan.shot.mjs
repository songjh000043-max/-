import {test,expect,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
const OUT='/home/claude/shots/img/';fs.mkdirSync(OUT,{recursive:true});
const pic='data:image/jpeg;base64,'+fs.readFileSync(process.env.PIC||'/home/claude/work/img/anat.jpg').toString('base64');
if(process.env.MOB){const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d)}
const W=+process.env.AW||1280,H=+process.env.AH||800,P=(process.env.MOB?'mob':W+'x'+H)+'-';
const state={schema:2,folders:[],decks:[{id:'d',name:'해부 땡시 사진',folderId:null,color:'none',description:''}],
 cards:[{id:'c1',deckId:'d',type:'image',front:'',back:'좌심실',frontMedia:['img'],note:'2024 해부 땡시 3번',explanation:'화살표는 좌심실 벽. 심첨부를 이루며 우심실보다 벽이 두껍다.'}],
 ratings:{},events:[],trash:[],media:{img:{data:pic}},settings:{sort:'manual',layout:'list',theme:'system'}};
test('imgan',async({page})=>{test.setTimeout(120000);if(!process.env.MOB)await page.setViewportSize({width:W,height:H});await open(page);
 const nav=async n=>{if(await page.locator('#menu').isVisible()){await page.locator('#menu').click();await page.waitForTimeout(400)}await page.locator('[data-nav="'+n+'"]').click()};
 await nav('settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await nav('home');await page.waitForTimeout(400);
 await page.locator('.decktile [data-action="study"][data-mode="continue"]').first().click();await page.waitForTimeout(800);
 await page.screenshot({path:OUT+P+'a-q.png'});const ov=()=>page.evaluate(()=>{const q=document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question');return [q,...q.querySelectorAll('*')].filter(e=>{const cs=getComputedStyle(e);return /auto|scroll/.test(cs.overflowY)&&e.scrollHeight>e.clientHeight+1}).map(e=>e.className.split(' ')[0]+':'+e.scrollHeight+'/'+e.clientHeight).join(' ')||'none'});console.log('overflow before',await ov());
 await page.evaluate(()=>{window.__fr=[];const t0=performance.now();const tick=()=>{const q=document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question'),img=q?.querySelector('img'),row=q?.querySelector('.img-answer-row');const r=img?.getBoundingClientRect();const all=[...document.querySelectorAll('img')].filter(i=>i.getBoundingClientRect().width>40).map(i=>Math.round(i.getBoundingClientRect().width)+'@'+Math.round(i.getBoundingClientRect().top)+':'+getComputedStyle(i).opacity);window.__fr.push(Math.round(performance.now()-t0)+' img '+(r?Math.round(r.width)+'x'+Math.round(r.height)+'@'+Math.round(r.top):'-')+' row '+(row?getComputedStyle(row).opacity+'/'+Math.round(row.getBoundingClientRect().top):'-')+' all '+all.join(','));if(performance.now()-t0<900)requestAnimationFrame(tick)};requestAnimationFrame(tick)});
 await page.locator('[data-action="study-submit"]').first().click();await page.waitForTimeout(1000);
 const fr=await page.evaluate(()=>window.__fr);console.log(fr.filter((_,i)=>i%3===0).join('\n'));
 await page.screenshot({path:OUT+P+'b-revealed.png'});console.log('overflow after',await ov());await page.locator('.study-opts-toggle').first().click();await page.waitForTimeout(400);await page.screenshot({path:OUT+P+'c-opts.png'});console.log('opts',await page.locator('.study-options').first().isVisible());
});
