import {test} from '@playwright/test';import * as H from './helpers.mjs';
test('syncui',async({page})=>{await page.setViewportSize({width:1280,height:720});await H.open(page);await page.evaluate(()=>{for(const b of document.querySelectorAll('.sync-actions button'))b.disabled=false});await page.screenshot({path:H.OUT+'syncui.png',clip:{x:0,y:520,width:220,height:200}});
 await page.setViewportSize({width:390,height:844});await page.locator('#menu').click();await page.waitForTimeout(500);await page.screenshot({path:H.OUT+'syncui-m.png'})});
