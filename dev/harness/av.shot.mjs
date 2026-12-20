import {test,expect} from '@playwright/test';import fs from 'node:fs';import {createHash} from 'node:crypto';import {open,OUT} from './helpers.mjs';
const d=f=>fs.readFileSync('/home/claude/work/av/'+f).toString('base64');
const vid='data:video/mp4;base64,'+d('clip.mp4'),mp3='data:audio/mpeg;base64,'+d('tone.mp3'),h=x=>createHash('sha256').update(x).digest('hex');
for(const [W,H] of [[1440,900],[390,844]])test('av '+W,async({page})=>{await page.setViewportSize({width:W,height:H});await open(page);
 const st={schema:2,folders:[],decks:[{id:'d1',name:'청진·영상',folderId:null,color:'none',description:''}],cards:[
 {id:'c1',deckId:'d1',type:'mcq',note:'2025 족보 3번',front:'다음 영상에서 보이는 소견으로 옳은 것은?',frontMedia:[h(vid)],options:['대동맥판 협착','승모판 역류','심실중격결손','정상'],correctIndices:[1],explanation:'설명'},
 {id:'c2',deckId:'d1',type:'basic',front:'들리는 심잡음은?',back:'승모판 역류',frontMedia:[h(mp3)],backMedia:[h(vid)],explanation:'전수축기 잡음'}],ratings:{},events:[],trash:[],media:{[h(vid)]:{data:vid},[h(mp3)]:{data:mp3}},settings:{}};
 if(W<800){await page.locator('#menu').click()}await page.locator('[data-nav="settings"],nav [data-action="settings"],nav button:has-text("설정")').first().click();
 await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 if(W<800){await page.locator('#menu').click()}await page.locator('nav button:has-text("홈")').first().click();
 await page.locator('[data-action="study"][data-mode="continue"]').click();await page.waitForTimeout(900);
 const real='.active-study>.study-stage:not(.swipe-peek-stage)>.question';
 console.log(W,'mcq',JSON.stringify(await page.evaluate(s=>{const v=document.querySelector(s+' video');return v&&{paused:v.paused,t:v.currentTime.toFixed(2),blocked:v.closest('.av-slot').classList.contains('av-blocked'),rs:v.readyState}},real)));
 await page.screenshot({path:OUT+'av-'+W+'-mcq.png'});
 await page.locator(real+' [data-action="study-choice"]').nth(1).evaluate(e=>e.click());await page.waitForTimeout(800);
 console.log(W,'graded',JSON.stringify(await page.evaluate(s=>{const v=document.querySelector(s+' video');return v&&{paused:v.paused,t:v.currentTime.toFixed(2)}},real)));
 await page.screenshot({path:OUT+'av-'+W+'-mcq2.png'});
 await page.locator('[data-action="study-next"]').first().click();await page.waitForTimeout(900);
 console.log(W,'flash',JSON.stringify(await page.evaluate(s=>{const a=document.querySelector(s+' audio');return a&&{paused:a.paused,t:a.currentTime.toFixed(2)}},real)));
 await page.screenshot({path:OUT+'av-'+W+'-flash.png'});
 await page.locator('[data-action="study-submit"]').first().click();await page.waitForTimeout(900);
 console.log(W,'flash2',JSON.stringify(await page.evaluate(s=>{const a=document.querySelector(s+' audio'),v=document.querySelector(s+' video');return {a:a&&a.paused,v:v&&{paused:v.paused,t:v.currentTime.toFixed(2)}}},real)));
 await page.screenshot({path:OUT+'av-'+W+'-flash2.png'});
 await page.locator('[data-action="study-edit"]').first().click();await page.waitForTimeout(500);await page.screenshot({path:OUT+'av-'+W+'-edit.png'});
});
