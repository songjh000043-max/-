import {test,devices} from '@playwright/test';import {open} from './helpers.mjs';
if(process.env.MOB){const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d)}
test('grey',async({page})=>{test.setTimeout(90000);const M=!!process.env.MOB;if(!M)await page.setViewportSize({width:1280,height:800});await open(page);if(process.env.DARK)await page.evaluate(()=>document.documentElement.dataset.theme='dark');
 await page.locator('#guide').click();await page.locator('#tour [data-tour="start"]').click();await page.waitForTimeout(1500);const p='/home/claude/shots/grey-'+(M?'m':'d')+(process.env.DARK?'k':'');
 await page.screenshot({path:p+'1.png'});const tap=s=>page.locator(s).first().evaluate(e=>e.click());
 if(M)await tap('.study-dock [data-action="study-submit"]');else await page.keyboard.press('KeyW');await page.waitForTimeout(1200);await page.screenshot({path:p+'2.png'});
 if(M){await tap('.study-dock [data-action="study-retry-card"]');await page.waitForTimeout(1000);await tap('.study-dock [data-action="study-submit"]');await page.waitForTimeout(1000);await tap('[data-dock="known"] [data-action="study-rate"]')}else{await page.keyboard.press('KeyW');await page.waitForTimeout(900);await page.keyboard.press('KeyW');await page.waitForTimeout(900);await page.keyboard.press('KeyR')}
 await page.waitForTimeout(160);await page.screenshot({path:p+'3a.png'});await page.waitForTimeout(1300);await page.screenshot({path:p+'3.png'});
});
