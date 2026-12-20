import {test} from '@playwright/test';import {open} from './helpers.mjs';
const W=+(process.env.AW||1280),H=+(process.env.AH||800);
test('mine',async({page})=>{await page.setViewportSize({width:W,height:H});await open(page);
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mP8z8DwnwEJMAIAPDwB/SNGRT8AAAAASUVORK5CYII=';
 const state={schema:2,folders:[],decks:[{id:'a',name:'Photo',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}],cards:[
  {id:'b',deckId:'a',type:'basic',front:'간성뇌증의 1차 치료제는?',back:'락툴로스',explanation:'장내 암모니아 흡수를 줄인다',note:'2024 땡시'},{id:'p',deckId:'a',type:'image',front:'',back:'좌심실',frontMedia:['img'],note:'2024 땡시 3번'}],ratings:{},events:[],trash:[],media:{img:{data:png}},settings:{}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(600);
 await page.evaluate(()=>document.querySelector('[data-action="study"][data-mode="continue"]').click());await page.waitForTimeout(800);
 await page.screenshot({path:`/home/claude/shots/mine-${W}-a.png`});
 await page.evaluate(()=>localStorage.setItem('dc-type-answer','1'));await page.evaluate(()=>document.querySelector('[data-action="study-exit"]').click());await page.waitForTimeout(500);await page.evaluate(()=>document.querySelector('[data-action="study"][data-mode="continue"]').click());await page.waitForTimeout(600);await page.locator('#studyAnswer').fill('락툴로즈 시럽');await page.locator('#studyAnswer').press('Enter');await page.waitForTimeout(700);await page.screenshot({path:`/home/claude/shots/mine-${W}-b.png`});
});
