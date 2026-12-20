import {test} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
const pic='data:image/jpeg;base64,'+fs.readFileSync('/home/claude/work/img/wide.jpg').toString('base64');
const state={schema:2,folders:[],decks:[{id:'d',name:'해부 땡시',folderId:null,color:'none',description:''}],
 cards:[{id:'c1',deckId:'d',type:'mcq',front:'다음 중 옳은 것은?\n두 줄째 발문',options:['좌심실','우심실','승모판','삼첨판'],correctIndices:[0,2],frontMedia:['img'],note:'2024 기출 3번',back:'',explanation:'좌심실 벽이 가장 두껍다.\n\n| 구조 | 특징 |\n|---|---|\n| 좌심실 | 두꺼움 |\n| 우심실 | 얇음 |',optionNotes:['맞음','','맞음','']}],
 ratings:{},events:[],trash:[],media:{img:{data:pic}},settings:{sort:'manual',layout:'list',theme:'system'}};
test('shareimg',async({page})=>{await page.setViewportSize({width:1280,height:800});await open(page);
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(400);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(400);
 await page.locator('.decktile [data-action="study"]').first().click();await page.waitForTimeout(600);
 await page.locator('[data-action="study-share"]').first().click();await page.waitForTimeout(300);await page.screenshot({path:'/home/claude/shots/share-dlg.png'});
 const dl=page.waitForEvent('download');await page.locator('[data-share="img-file"]').click();const d=await dl;await d.saveAs('/home/claude/shots/card.png');console.log('name',d.suggestedFilename());
 const d2=page.waitForEvent('download');await page.evaluate(()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['x']));a.download='해부 땡시 카드.png';document.body.append(a);a.click();a.remove()});console.log('name2',(await d2).suggestedFilename());
 console.log('toast',await page.locator('#toast').textContent());
});
