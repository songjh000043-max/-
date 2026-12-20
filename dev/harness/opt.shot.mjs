import {test,expect,devices} from '@playwright/test';import * as H from './helpers.mjs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
test('opt',async({page})=>{await H.open(page);await H.newDeck(page,'s');await H.basic(page,'Q1','A1');await H.commitAndStudy(page);await page.waitForTimeout(500);
 console.log(JSON.stringify(await page.evaluate(()=>{const b=document.querySelector('.study-opts-toggle'),s=b.querySelector('svg'),r=b.getBoundingClientRect(),i=s.getBoundingClientRect(),cs=getComputedStyle(b),back=document.querySelector('[data-action="study-exit"]').getBoundingClientRect();return {b:[r.x,r.y,r.width,r.height],i:[i.x,i.y,i.width,i.height],pad:cs.padding,disp:cs.display,shadow:cs.boxShadow,back:[back.y,back.height],svgcs:getComputedStyle(s).margin+' '+getComputedStyle(s).verticalAlign}})));
});
