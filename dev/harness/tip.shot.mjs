import {test} from '@playwright/test';import fs from 'fs';import {open} from './helpers.mjs';
const W=+(process.env.AW||1280),H=+(process.env.AH||800),O='/home/claude/shots/opts-';
const pic='data:image/jpeg;base64,'+fs.readFileSync('/home/claude/work/img/anat.jpg').toString('base64');
test('opts',async({page})=>{test.setTimeout(60000);await page.setViewportSize({width:W,height:H});await open(page);
 const state={schema:2,folders:[],decks:[{id:'d',name:'해부 구조 덱',folderId:null,color:'none',description:''}],
  cards:[{id:'c1',deckId:'d',type:process.env.T||'image',front:'',back:'상완이두근',explanation:'설명 줄 하나\n둘째 줄',frontMedia:['img'],note:'아주 긴 카드 제목 '.repeat(8)},{id:'c2',deckId:'d',type:'basic',front:'q2',back:'a2'}],
  ratings:{},events:[],trash:[],media:{img:{data:pic}},settings:{}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(600);
 await page.locator('[data-action="study"][data-mode="continue"]').first().click();await page.waitForTimeout(900);
 await page.screenshot({path:O+W+'-a.png'});
 const cdp=await page.context().newCDPSession(page);await cdp.send('Animation.enable');
 await page.locator('.study-title-note').hover();await page.waitForTimeout(300);console.log('TIP',await page.locator('.full-tip').count(),await page.locator('.full-tip').textContent().catch(()=>''));await page.screenshot({path:O+W+'-tip.png'});if(process.env.OPTS){await page.locator('.study-opts-toggle').click();await page.waitForTimeout(500);await page.screenshot({path:O+W+'-b.png'});await page.locator('.study-opts-toggle').click();await page.waitForTimeout(400)}
 if(process.env.REV){await cdp.send('Animation.setPlaybackRate',{playbackRate:.25});
  const probe=()=>page.evaluate(()=>{const r=s=>{const e=document.querySelector('.active-study .question:not(.swipe-peek-stage .question) '+s);if(!e)return '-';const b=e.getBoundingClientRect();return Math.round(b.y)+'/'+Math.round(b.height)+'o'+(+getComputedStyle(e).opacity).toFixed(2)};return 'frame '+r('.zoom-frame')+' img '+r('.zoom-frame img')+' ans '+r('.img-answer-row,.img-answer')+' drop '+r('.exp-drop')})
  console.log('pre',await probe());await page.keyboard.press('KeyW');console.log('anims',await page.evaluate(()=>{const r=document.querySelector('.img-answer-row');return r?r.getAnimations().map(a=>a.animationName||JSON.stringify(a.effect.getKeyframes()[0]).slice(0,120)).join(' || ')+' parent='+r.parentElement.className:'none'}));
  for(let i=0;i<7;i++){await page.waitForTimeout(220);console.log('rev'+i,await probe());if(i==1)await page.screenshot({path:O+W+'-r1.png'})}
  await page.screenshot({path:O+W+'-r.png'});
  await page.keyboard.press('KeyS');for(let i=0;i<4;i++){await page.waitForTimeout(200);console.log('exp'+i,await page.evaluate(()=>{const e=document.querySelector('.exp-drop-body');if(!e)return '-';const b=e.getBoundingClientRect();return Math.round(b.y)+'/'+Math.round(b.height)+' o'+getComputedStyle(e).opacity}))}
  await page.keyboard.press('KeyS');for(let i=0;i<3;i++){await page.waitForTimeout(200);console.log('expc'+i,await page.evaluate(()=>{const e=document.querySelector('.exp-drop-body');if(!e)return '-';const b=e.getBoundingClientRect();return Math.round(b.y)+'/'+Math.round(b.height)+' o'+getComputedStyle(e).opacity+' open='+e.closest('details').open}))}
  await page.keyboard.press('KeyW');for(let i=0;i<7;i++){await page.waitForTimeout(220);console.log('hide'+i,await probe())}
 }
});
