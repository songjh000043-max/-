import {test,expect} from '@playwright/test';
import {open} from './helpers.mjs';
const W=+process.env.AW||1280,H=+process.env.AH||800;
test('keep',async({page})=>{test.setTimeout(120000);await page.setViewportSize({width:W,height:H});await open(page);
 const fid='f1',decks=[],cards=[];for(let i=0;i<14;i++){decks.push({id:'d'+i,name:'덱 '+i,folderId:fid,color:'none',description:''});cards.push({id:'c'+i,deckId:'d'+i,type:'basic',front:'Q'+i,back:'A'+i})}
 cards.push({id:'cs',deckId:'d0',type:'basic',front:'star',back:'s',star:true});
 const st={schema:2,folders:[{id:fid,name:'폴더A',parentId:null,color:'none'}],decks,cards,ratings:{},events:[],trash:[],media:{},settings:{}};
 const nav=async r=>{if(await page.locator('#menu').isVisible()){await page.locator('#menu').evaluate(e=>e.click());await page.waitForTimeout(300)}await page.locator('#sidebar [data-nav="'+r+'"]').evaluate(e=>e.click());await page.waitForTimeout(400)};
 await nav('settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.locator('.foldertile .folder-open').first().click();await page.waitForTimeout(400);
 const where=async()=>({crumb:await page.locator('.crumb').innerText().catch(()=>''),y:await page.evaluate(()=>Math.round(scrollY))});
 await page.evaluate(()=>scrollTo(0,600));await page.waitForTimeout(300);const base=await where();console.log('base',JSON.stringify(base));
 console.log('menu rect',JSON.stringify(await page.locator('#menu').evaluate(e=>e.getBoundingClientRect().top)),await page.evaluate(()=>getComputedStyle(document.querySelector('header')).position));await page.locator('#menu').evaluate(e=>e.click());await page.waitForTimeout(400);console.log('menu-open y',await page.evaluate(()=>scrollY));await page.locator('#menu').evaluate(e=>e.click());await page.waitForTimeout(400);console.log('menu-closed y',await page.evaluate(()=>scrollY));
 for(const r of ['favorites','drafts','trash','settings']){await nav(r);await nav('home');console.log(r,'→홈',JSON.stringify(await where()))}
 await nav('favorites');await page.locator('#brand').click();await page.waitForTimeout(400);console.log('fav→logo',JSON.stringify(await where()));
 await nav('drafts');await nav('favorites');await nav('home');console.log('drafts→fav→홈',JSON.stringify(await where()));
 // deck open then back
 await page.locator('.decktile [data-action="study"][data-mode="continue"]').nth(5).click();await page.waitForTimeout(500);await nav('home');console.log('study→홈',JSON.stringify(await where()), await page.locator('.active-study').count());
 await page.locator('.decktile [data-action="study"][data-mode="continue"]').nth(5).click().catch(()=>{});await page.waitForTimeout(500);await page.locator('[data-action="study-exit"]').first().click().catch(e=>console.log('noexit'));await page.waitForTimeout(500);console.log('study→돌아가기',JSON.stringify(await where()));
 await page.locator('.decktile [data-action="study"][data-mode="continue"]').nth(5).click().catch(()=>{});await page.waitForTimeout(500);await nav('favorites');await nav('home');console.log('study→fav→홈',JSON.stringify(await where()),'study?',await page.locator('.active-study').count());
});
