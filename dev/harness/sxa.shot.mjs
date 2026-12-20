import {test} from '@playwright/test';import {open,shot} from './helpers.mjs';
test('sxa',async({page})=>{await page.setViewportSize({width:1280,height:800});await open(page);
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=800;c.height=500;const g=c.getContext('2d');g.fillStyle='#dde';g.fillRect(0,0,800,500);g.fillStyle='#c33';g.fillRect(200,100,400,300);return c.toDataURL('image/png')});
 const st={schema:2,folders:[],decks:[{id:'a',name:'포켓몬',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}],cards:[{id:'s1',deckId:'a',type:'image',front:'',back:'이상해씨',frontMedia:['m'],explanation:'| a | b |\n|---|---|\n| 1 | 2 |'}],ratings:{},events:[],trash:[],media:{m:{data:png}},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await page.locator('[data-nav="home"]').click();
 await page.locator('[data-action="study"][data-mode="continue"]').first().click();await page.waitForTimeout(500);
 await page.evaluate(()=>{const a=document.getAnimations;});await page.locator('[data-action="study-submit"]').click();await page.waitForTimeout(150);await page.evaluate(()=>document.getAnimations().forEach(a=>a.pause()));await shot(page,'sxa-mid');await page.evaluate(()=>document.getAnimations().forEach(a=>a.play()));await page.waitForTimeout(600);
 // drag the bar
 const bar=page.locator('.active-study .sx-split').first(),bb=await bar.boundingBox();await page.mouse.move(bb.x+9,bb.y+bb.height/2);await page.mouse.down();await page.mouse.move(bb.x-200,bb.y+bb.height/2,{steps:8});await page.mouse.up();await page.waitForTimeout(300);await shot(page,'sxa-drag');
 console.log('SXR',await page.evaluate(()=>[getComputedStyle(document.documentElement).getPropertyValue('--sxr'),localStorage.getItem('dc-side-split')]));
 await page.locator('[data-action="study-retry-card"]').click();console.log('ANIMS',await page.evaluate(()=>document.getAnimations().map(a=>a.effect?.target?.className+':'+Math.round(a.currentTime)).join(' | ')));await page.waitForTimeout(150);await page.evaluate(()=>document.getAnimations().forEach(a=>a.pause()));await shot(page,'sxa-retry');
});
