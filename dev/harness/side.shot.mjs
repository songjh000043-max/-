import {test} from '@playwright/test';import {open} from './helpers.mjs';
test('side',async({page})=>{await page.setViewportSize({width:1280,height:700});await open(page);const cdp=await page.context().newCDPSession(page);await cdp.send('Animation.enable');
 const probe=()=>page.evaluate(()=>{const n=document.querySelector('#sidebar nav button');const r=n.getBoundingClientRect(),s=document.querySelector('#sidebar').getBoundingClientRect();return 'btn x'+Math.round(r.x)+' w'+Math.round(r.width)+' h'+Math.round(r.height)+' side w'+Math.round(s.width)});
 for(const k of [0,1]){await page.locator('#sideToggle').click();for(let i=0;i<5;i++){await page.waitForTimeout(60);console.log(k?'show':'hide',i,await probe())}await page.waitForTimeout(400);console.log('end',await probe())}
});
