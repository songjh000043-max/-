import {test,expect} from '@playwright/test';import {URL as BASE} from './helpers.mjs';
test('stale',async({page})=>{const seen=[];await page.route('**/v2/style.css*',async r=>{const u=r.request().url();seen.push(u);if(!u.includes('&r='))return r.fulfill({status:200,contentType:'text/css',body:'body{background:red}'});return r.continue()});
 await page.goto(BASE);await expect(page.locator('#main h1')).toHaveText('홈');await page.waitForTimeout(500);
 console.log(seen.map(x=>x.replace(/^.*\/v2\//,'')),await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--dc-css-release')));});
