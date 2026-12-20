import {test,expect} from '@playwright/test';import {open,OUT} from './helpers.mjs';
for(const [W,H] of [[1280,800],[390,760]])test('ex '+W,async({page})=>{await page.setViewportSize({width:W,height:H});await open(page);
 const st={schema:2,folders:[],decks:[{id:'a',name:'소화기 시험',folderId:null,color:'none',description:'',studySettings:{gradingMode:'batch',random:false,shuffleChoices:false}}],cards:[
  {id:'b',deckId:'a',type:'basic',note:'2024 기본평가',front:'Charcot triad의 세 가지는?',back:'발열, 우상복부 통증, 황달'},
  {id:'z',deckId:'a',type:'cloze',front:'담관염의 3징후는 {{발열}}, {{우상복부 통증}}, {{황달}}이다.'},
  {id:'m',deckId:'a',type:'mcq',front:'Gilbert 증후군에 대한 설명으로 옳은 것은?',options:['직접 빌리루빈이 오른다','공복 시 간접 빌리루빈이 오른다','간 생검이 필요하다'],correctIndex:1}],ratings:{},events:[],trash:[],media:{},settings:{}};
 const nav=async t=>{if(W<851)await page.locator('#menu').click();await page.locator('nav button:has-text("'+t+'")').first().click()};
 await nav('설정');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await nav('홈');await page.locator('[data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(700);
 const q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question');
 await q.locator('#studyAnswer').fill('발열, 복통, 황달');await page.screenshot({path:OUT+'ex-'+W+'-1.png'});await q.locator('#studyAnswer').press('Enter');await page.waitForTimeout(700);
 await q.locator('.cloze-input').nth(0).fill('발열');await q.locator('.cloze-input').nth(1).fill('우상복부 통증');await page.screenshot({path:OUT+'ex-'+W+'-2.png'});
 await page.locator('.study-batch-next').click();await page.waitForTimeout(600);await q.locator('[data-action="study-choice"][data-index="1"]').evaluate(e=>e.click());await page.locator('.study-batch-next').click();await page.waitForTimeout(800);
 await page.screenshot({path:OUT+'ex-'+W+'-3.png',fullPage:false});
 await page.locator('.batch-head [data-action="study-batch-done"]').click();await page.waitForTimeout(500);
});
