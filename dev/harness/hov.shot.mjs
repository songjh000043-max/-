import {test} from '@playwright/test';import * as H from './helpers.mjs';
test('hov',async({page})=>{await page.setViewportSize({width:1280,height:800});await H.open(page);
 await page.locator('#theme').hover();await page.waitForTimeout(300);const t=await page.evaluate(()=>{const b=document.querySelector('#theme'),c=getComputedStyle(b);return {filter:c.filter,transform:c.transform,transition:c.transition}});console.log('THEME',JSON.stringify(t));
 await page.locator('#theme').screenshot({path:'/home/claude/shots/theme-hover.png'});
 await H.newDeck(page,'h');await page.waitForTimeout(300);const sw=page.locator('label.switch-row').first();await sw.hover();await page.waitForTimeout(300);await sw.screenshot({path:'/home/claude/shots/switch-hover.png'});
 console.log('SW',await page.evaluate(()=>getComputedStyle(document.querySelector('label.switch-row .switch-track')).boxShadow));
 const seg=page.locator('.grading-segment').first();await seg.hover();await page.waitForTimeout(250);await seg.screenshot({path:'/home/claude/shots/seg-hover.png'})});
