import {test} from '@playwright/test';import * as H from './helpers.mjs';
test('iconzoom',async({page})=>{await page.setViewportSize({width:1280,height:800});await H.open(page);
 const html=await page.evaluate(async()=>{const m=await import('/v2/library-ui.mjs');return ['folderPlus','deckPlus','folder','deck'].map(n=>m.icon(n)).join('')});
 await page.setContent('<body style="margin:0;background:#fff;display:flex;gap:30px;padding:20px;color:#1f6fa8">'+html.replace(/<svg /g,'<svg width="140" height="140" ')+'</body>');await page.screenshot({path:H.OUT+'iconzoom.png'});
 await H.open(page);await page.locator('.home-heading').screenshot({path:H.OUT+'iconhead.png'});
});
