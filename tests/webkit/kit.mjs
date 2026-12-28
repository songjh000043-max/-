// What every Safari check uses. All data here is made up; nothing is signed in and nothing leaves the computer the check runs on.
// No fixed waiting anywhere (tests/v2.test.mjs looks for it): wait for what should be on screen, or still(page) for running motion to end.
import {test as base,expect} from '@playwright/test';
import {deflateSync,crc32} from 'node:zlib';import {createHash} from 'node:crypto';
export {expect};
export const test=base.extend({page:async({page,baseURL},use)=>{const errors=[];page.on('pageerror',e=>errors.push(e.message+' '+String(e.stack||'').split('\n')[0]));
 await page.route(u=>u.protocol.startsWith('http')&&u.origin!==new URL(baseURL).origin&&u.hostname!=='localhost',r=>r.abort());page.errors=errors;await use(page);expect(errors,'errors on the page').toEqual([])}});
export const png=(w,h,ink)=>{ /* ink: one colour, or (x,y) in 0–1 → a colour */const raw=Buffer.alloc((w*3+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)raw.set(typeof ink==='function'?ink(x/w,y/h):ink,y*(w*3+1)+1+x*3);const ch=(t,d)=>{const o=Buffer.alloc(12+d.length);o.writeUInt32BE(d.length,0);o.write(t,4,'latin1');d.copy(o,8);o.writeUInt32BE(crc32(o.subarray(4,8+d.length)),8+d.length);return o},hd=Buffer.alloc(13);hd.writeUInt32BE(w,0);hd.writeUInt32BE(h,4);hd[8]=8;hd[9]=2;
 return 'data:image/png;base64,'+Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),ch('IHDR',hd),ch('IDAT',deflateSync(raw)),ch('IEND',Buffer.alloc(0))]).toString('base64')};
export const wav=(sec=2)=>{const sr=8000,n=sr*sec,b=Buffer.alloc(44+n*2);b.write('RIFF',0);b.writeUInt32LE(36+n*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);for(let k=0;k<n;k++)b.writeInt16LE(Math.round(Math.sin(k/6)*800),44+k*2);return 'data:audio/wav;base64,'+b.toString('base64')};
export const keyOf=d=>createHash('sha256').update(d).digest('hex');
export const deck=(id,name,o={})=>({id,name,folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false},...o});
export const card=(id,deckId,front,o={})=>({id,deckId,type:'text',front,back:'답',options:[],correctIndices:[],accepted:[],frontMedia:[],backMedia:[],explanation:'',note:'',...o});
export const mcq=(id,deckId,front,options,right,o={})=>card(id,deckId,front,{type:'mcq',back:'',options,correctIndices:[right],correctIndex:right,...o});
// the app starts with this library already on the device
export async function boot(page,lib={},{theme='light',local={},base=''}={}){const state={schema:2,folders:[],decks:[],cards:[],ratings:{},events:[],trash:[],media:{},...lib,settings:{sort:'manual',layout:'list',theme,...lib.settings}};
 await page.goto(base+'/blank');await page.evaluate(o=>{for(const [k,v] of Object.entries(o))localStorage.setItem(k,typeof v==='string'?v:JSON.stringify(v))},local);await page.evaluate(s=>new Promise((ok,no)=>{const r=indexedDB.open('dailycards',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onerror=()=>no(r.error);r.onsuccess=()=>{const t=r.result.transaction('data','readwrite');t.objectStore('data').put(s,'v2:guest');t.oncomplete=()=>{r.result.close();ok()};t.onerror=()=>no(t.error)}}),state);
 await page.goto(base+'/v2/');await home(page)}
export async function home(page){await expect(page.locator('#main h1')).toHaveText('홈');await expect(page.locator('#syncStatus')).toContainText('기기 내 저장')}
// everything kept on the device right now, and the study records in it (the last answers wait in a small note of their own until the whole library is written)
export const stored=page=>page.evaluate(()=>new Promise((ok,no)=>{const r=indexedDB.open('dailycards',1);r.onerror=()=>no(r.error);r.onsuccess=()=>{const st=r.result.transaction('data').objectStore('data'),k=st.getAllKeys(),v=st.getAll();v.onsuccess=()=>{r.result.close();ok(Object.fromEntries(k.result.map((x,i)=>[x,v.result[i]])))};v.onerror=()=>no(v.error)}}));
export const rated=async page=>{const d=await stored(page),late=d['v2:guest:boot-pending']?.delta?.ratings||{};return{...d['v2:guest']?.ratings,...Object.fromEntries(Object.entries(late).map(([k,v])=>[k,v[1]]))}};
export async function menu(page,to){const b=await page.locator('#menu').boundingBox();await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);await expect(page.locator('#sidebar')).toHaveClass(/open/);await still(page);if(to){await page.locator('#sidebar [data-nav="'+to+'"]').tap();await expect(page.locator('#sidebar')).not.toHaveClass(/open/);await still(page)}}
export const still=page=>page.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'||a.effect?.getComputedTiming().endTime===Infinity));
export const Q='.active-study>.study-stage:not(.swipe-peek-stage)>.question';
export const row=(page,name)=>page.locator('.decktile:not([data-recent])').filter({hasText:name}).first();
export async function study(page,name,as=''){const r=row(page,name);await r.locator('.compact-progress').tap();const b=r.locator('.study-what[data-mode="continue"]');await expect(b).toBeVisible();await still(page);const two=await b.getAttribute('aria-expanded')!==null;await b.tap();if(two){const how=r.locator('.study-how [data-as="'+as+'"]');await expect(how).toBeVisible();await still(page);await how.tap()}await expect(page.locator(Q)).toBeVisible();await still(page)}
export const dock=(page,a)=>page.locator('.active-study [data-action="'+a+'"]:visible').first();
export const wide=page=>page.evaluate(()=>{const W=document.documentElement.clientWidth,out=[];if(document.documentElement.scrollWidth>W+1)out.push('page '+document.documentElement.scrollWidth+' > '+W);return out});
// a finger, the same in every engine: touch and pointer events with one point that moves along steps [[x,y],…]
export const finger=(loc,steps,{fx=.5,fy=.5}={})=>loc.evaluate(async(el,{steps,fx,fy})=>{const r=el.getBoundingClientRect(),X=r.left+r.width*fx,Y=r.top+r.height*fy,t=document.elementFromPoint(X,Y)||el,frame=()=>new Promise(requestAnimationFrame);
 const send=(type,[dx,dy],up)=>{const p={identifier:1,target:t,clientX:X+dx,clientY:Y+dy,pageX:X+dx+scrollX,pageY:Y+dy+scrollY,screenX:X+dx,screenY:Y+dy,radiusX:14,radiusY:18,force:up?0:1},e=new Event(type,{bubbles:true,cancelable:true,composed:true}),l=up?[]:[p];Object.defineProperties(e,{touches:{value:l},targetTouches:{value:l},changedTouches:{value:[p]}});return t.dispatchEvent(e)};
 const ptr=(type,[dx,dy],b)=>t.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,composed:true,pointerId:7,pointerType:'touch',isPrimary:true,clientX:X+dx,clientY:Y+dy,button:type==='pointermove'?-1:0,buttons:b}));
 ptr('pointerdown',[0,0],1);send('touchstart',[0,0]);let free=true;for(const s of steps){await frame();ptr('pointermove',s,1);free=send('touchmove',s)&&free}await frame();const last=steps.at(-1)||[0,0];ptr('pointerup',last,0);const click=send('touchend',last,true);return{free,click}},{steps,fx,fy});
export const line=(dx,dy,n=10)=>Array.from({length:n},(_,i)=>[dx*(i+1)/n,dy*(i+1)/n]);
// decks put on the 타이머 list
export const timed=ids=>{const t=Date.now()-60000;return{'dc-timer2:v2:guest':{v:1,goal:[0,t],order:[t,ids],items:Object.fromEntries(ids.map(id=>[id,{on:true,t,done:false,dt:t,r:t,ms:{}}])),log:{e:0,d:{}}}}};
