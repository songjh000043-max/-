import {test,expect,devices} from '@playwright/test';import {open} from './helpers.mjs';
const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d);
test('tb2',async({page})=>{await open(page);
 const r=await page.evaluate(()=>{const t=document.querySelector('.sticky-tools,.library-toolbar,.toolbar');const bar=[...document.querySelectorAll('main *')].find(e=>e.querySelector&&e.querySelector('#newFolder')&&e.querySelector('[data-action="layout"]')&&e.children.length>2);return {cls:bar?.className,w:bar?.getBoundingClientRect().width,kids:[...bar.querySelectorAll('button,.layout-switch')].map(b=>[b.className.slice(0,40),b.dataset.action,Math.round(b.getBoundingClientRect().width),Math.round(b.getBoundingClientRect().height)]),html:bar?.outerHTML.slice(0,1500)}});
 console.log(JSON.stringify(r,null,1));
});
