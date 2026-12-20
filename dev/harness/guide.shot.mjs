import {test,devices} from '@playwright/test';import {open} from './helpers.mjs';
if(process.env.MOB){const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d)}
test('guide',async({page})=>{if(!process.env.MOB)await page.setViewportSize({width:1280,height:800});await open(page);
 await page.evaluate(()=>{});await page.locator('#guide').click();await page.locator('#tour [data-tour="guide"]').click();await page.waitForTimeout(700);
 const t=process.env.MOB?'mob':'1280';await page.screenshot({path:'/home/claude/shots/guide-'+t+'-1.png'});
 await page.locator('[data-g-go="study"]').click();await page.waitForTimeout(700);await page.screenshot({path:'/home/claude/shots/guide-'+t+'-2.png'});});
