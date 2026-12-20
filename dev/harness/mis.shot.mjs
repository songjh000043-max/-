import {test,expect} from '@playwright/test';import {open,OUT} from './helpers.mjs';
for(const [W,H] of [[1280,800],[390,800]])test('mis '+W,async({page})=>{await page.setViewportSize({width:W,height:H});await open(page);
 const card=(id,front)=>({id,deckId:'d1',type:'basic',front,back:'A '+id});
 const st={schema:2,folders:[],decks:[{id:'d1',name:'신장 족보',folderId:null,color:'none',description:''}],cards:[card('c1','First'),card('c2','Second'),card('c3','Third')],ratings:{c1:'missed',c2:'known',c3:'missed'},events:[],trash:[],media:{},settings:{}};
 const nav=async t=>{if(W<800)await page.locator('#menu').click();await page.locator('nav button:has-text("'+t+'")').first().click()};
 await nav('설정');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await nav('홈');await page.locator('[data-action="deck-export"][data-id="d1"]').evaluate(e=>e.click());await page.waitForTimeout(500);await page.screenshot({path:OUT+'mis-'+W+'-chooser.png'});
 await page.keyboard.press('Escape');await page.waitForTimeout(300);
 await page.locator('[data-action="study"][data-mode="missed"]').first().evaluate(e=>e.click());await page.waitForTimeout(600);
 for(let k=0;k<2;k++){await page.locator('[data-action="study-submit"]').first().click();await page.waitForTimeout(300);await page.locator('[data-action="study-rate"][data-rating="missed"], [data-dock="missed"] button, [data-dock="missed"]').first().click();await page.waitForTimeout(700)}
 await page.waitForTimeout(500);await page.screenshot({path:OUT+'mis-'+W+'-done.png'});
});
