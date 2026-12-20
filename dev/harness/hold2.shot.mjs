import {test,expect} from '@playwright/test';import {URL,OUT} from './helpers.mjs';
test('hold2',async({page})=>{await page.setViewportSize({width:1280,height:700});await page.goto(URL);await expect(page.locator('#main h1')).toHaveText('홈');
 const st={schema:2,folders:[{id:'f1',name:'소흡 2차',parentId:null,color:'none'}],decks:[{id:'d1',name:'12. 박영년 간담췌',folderId:null,color:'none',description:''},{id:'d2',name:'Other',folderId:null,color:'none',description:''}],cards:[{id:'b1',deckId:'d1',type:'basic',front:'Q',back:'A'}],ratings:{},events:[],trash:[],media:{},settings:{layout:process.env.L||'grid'}};
 await page.evaluate(()=>document.querySelector('[data-nav="settings"]').click());await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());await page.waitForTimeout(600);
 const t=page.locator('.decktile').first();const b=await t.boundingBox();await page.mouse.move(b.x+150,b.y+15);await page.mouse.down();await page.waitForTimeout(260);
 await page.evaluate(()=>document.getAnimations().forEach(a=>a.pause()));await page.screenshot({path:OUT+'hold2-'+(process.env.L||'grid')+'.png',clip:{x:b.x-10,y:b.y-10,width:b.width+20,height:b.height+20}});
 console.log(await page.evaluate(()=>{const t=document.querySelector('.decktile.hold-press');return t?getComputedStyle(t,'::after').borderRadius+' '+getComputedStyle(t).borderRadius:'none'}));
});
