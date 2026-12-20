import {test,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
test('errs',async({page})=>{test.setTimeout(180000);const errs=[];page.on('response',r=>{if(r.status()>=400)errs.push('HTTP '+r.status()+' '+r.url())});page.on('pageerror',e=>errs.push('PE '+e.message));page.on('console',m=>{if(m.type()==='error'&&!/accounts.google|gvt1|favicon|Content-Security/.test(m.text()))errs.push('CE '+m.text())});
 await open(page);const nav=async n=>{await page.locator('#menu').click();await page.waitForTimeout(350);await page.locator('[data-nav="'+n+'"]').click();await page.waitForTimeout(400)};
 await nav('settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:fs.readFileSync('/home/claude/tools/big.json')});await page.locator('#modalOK').click();await page.waitForTimeout(1200);
 for(const n of ['home','favorites','trash','settings','home']){await nav(n);await page.waitForTimeout(300)}
 // inline title edit + type + blur
 const t=page.locator('.decktile [data-deck-field="name"]').first();await t.tap();await page.waitForTimeout(300);await page.keyboard.type('X');await page.locator('h1').first().tap();await page.waitForTimeout(500);console.log('title now',await page.locator('.decktile [data-deck-field="name"]').first().innerText());
 // study through all cards: grade mcq wrong, reveal others, rate
 await page.locator('[data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(800);
 for(let k=0;k<12;k++){if(!await page.locator('.active-study>.study-stage>.question').count()){console.log('no card at',k);break}const cls=await page.locator('.active-study>.study-stage>.question').getAttribute('class');
  if(cls.includes('mcq'))await page.locator('.active-study .choice').filter({hasNotText:'Altemeier'}).first().evaluate(e=>e.click());else{const rv=page.locator('[data-action="study-reveal"],[data-action="cloze-all"],[data-action="study-submit"]');if(await rv.count())await rv.first().evaluate(e=>e.click());else console.log('no reveal',k,cls)}
  await page.waitForTimeout(350);if(k%3===0){const ht=page.locator('.head-exp-toggle:visible');if(await ht.count()){await ht.first().evaluate(e=>e.click());await page.waitForTimeout(300)}}
  if(k===4){await page.locator('[data-action="study-edit"]').first().evaluate(e=>e.click());await page.waitForTimeout(500);await page.locator('#modal .modal-close').click();await page.waitForTimeout(300)}
  const rb=page.locator('[data-rating="'+(k%2?'known':'missed')+'"]');if(await rb.count())await rb.first().evaluate(e=>e.click());else console.log('no rate at',k,cls);await page.waitForTimeout(450)}
 await page.locator('[data-action="study-exit"]').first().evaluate(e=>e.click()).catch(()=>{});await page.waitForTimeout(500);
 // deck edit
 await page.locator('.decktile [data-action="edit-deck"], .decktile [data-action="open-deck"]').first().evaluate(e=>e.click()).catch(()=>{});await page.waitForTimeout(800);await page.screenshot({path:'/home/claude/shots/errs-deck.png'});
 console.log('ERRORS',errs.length);for(const e of errs.slice(0,20))console.log(e.slice(0,300));
});
