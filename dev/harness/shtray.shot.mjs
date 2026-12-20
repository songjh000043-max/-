import {test,expect,devices} from '@playwright/test';import {open} from './helpers.mjs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
test('shared tray',async({page})=>{await open(page);
 const st={schema:2,folders:[],decks:[{id:'s1',name:'공유 덱 예시',folderId:null,color:'none',description:'설명',shared:true},{id:'m1',name:'내 덱',folderId:null,color:'none',description:''}],cards:[{id:'c1',deckId:'s1',type:'text',front:'Q',back:'A'},{id:'c2',deckId:'m1',type:'text',front:'Q',back:'A'}],ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.locator('#menu').click();await page.waitForTimeout(300);await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(st))});await page.locator('#modalOK').click();
 await page.locator('#menu').click();await page.waitForTimeout(300);await page.locator('[data-nav="shared"]').click();await page.waitForTimeout(500);
 await page.screenshot({path:'/home/claude/shots/shtray-1.png'});await page.locator('.shared-section .tile-more').first().click();await page.waitForTimeout(600);await page.screenshot({path:'/home/claude/shots/shtray-2.png'});
 console.log(await page.evaluate(()=>[...document.querySelectorAll('.shared-section .share-copy')].map(e=>{const r=e.getBoundingClientRect(),cs=getComputedStyle(e);return [e.parentElement.className,Math.round(r.x),Math.round(r.width),cs.display,cs.opacity,cs.visibility,cs.color,cs.backgroundColor].join(' ')})));
});
