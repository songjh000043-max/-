import {test,expect} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
test('mcqw',async({page})=>{await page.setViewportSize({width:1280,height:800});await open(page);
 const lib=JSON.parse(fs.readFileSync('/home/claude/work/sweep-lib.json','utf8'));
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(lib))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.locator('[data-nav="home"]').click();await page.waitForTimeout(500);
 await page.locator('.decktile[data-item-id="d1"] [data-action="study"][data-mode="continue"]').first().evaluate(e=>e.click());await page.waitForTimeout(800);
 for(let k=0;k<3;k++){await page.keyboard.press('KeyT');await page.waitForTimeout(700);await page.screenshot({path:'/home/claude/shots/mcqw-'+k+'.png'});
  console.log(await page.evaluate(()=>{const q=document.querySelector('.active-study>.study-stage>.question');const ch=q.querySelector('.choice');if(!ch)return 'no choice';let e=ch,out=[];while(e&&e!==q){const cs=getComputedStyle(e);out.push(e.className.slice(0,40)+' w'+Math.round(e.getBoundingClientRect().width)+' mw:'+cs.maxWidth+' d:'+cs.display+' ji:'+cs.justifySelf+' gtc:'+cs.gridTemplateColumns.slice(0,40));e=e.parentElement}return out.join('\n')}))}
});
