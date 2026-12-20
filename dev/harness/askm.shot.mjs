import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('askm',async({page})=>{await page.setViewportSize({width:390,height:800});await H.open(page);
 await H.newDeck(page,'ai');await H.mcq(page,'질문','A\nB','1');await H.commitAndStudy(page);await page.waitForTimeout(400);
 console.log(JSON.stringify(await page.evaluate(()=>{const h=document.querySelector('.study-card-head'),a=h.querySelector('.study-card-actions');const cs=getComputedStyle(a);return {head:h.getBoundingClientRect().width,hcs:getComputedStyle(h).flexWrap,acts:a.getBoundingClientRect().width,gap:cs.gap,kids:[...a.children].map(k=>k.className+':'+Math.round(k.getBoundingClientRect().width))}})));
});
