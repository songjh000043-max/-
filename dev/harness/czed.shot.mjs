import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('czed',async({page})=>{test.setTimeout(60000);const W=Number(process.env.AW||1280);await page.setViewportSize({width:W,height:900});await H.open(page);await H.newDeck(page,'빈칸');
 await H.cloze(page,'PBC는 중년 {{여성}}에게 많고, 진단에는 {{AMA}} 양성이 중요하다. 1차 치료는 UDCA이다.');await H.commitAndStudy(page);await page.waitForTimeout(300);
 await page.locator('[data-action="study-edit"]').click();await page.waitForTimeout(400);const q=page.locator('#quick-front-editor');
 await q.evaluate(el=>{const t=[...el.childNodes].reverse().find(n=>n.nodeType===3&&n.data.includes('UDCA'));const i=t.data.indexOf('UDCA'),r=document.createRange();r.setStart(t,i);r.setEnd(t,i+4);el.focus();const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'))});await page.waitForTimeout(250);
 await page.locator('#modal .cz-field').screenshot({path:H.OUT+'czed-make-'+W+'.png'});
 await q.evaluate(el=>{getSelection().removeAllRanges()});await page.mouse.move(600,700);await q.locator('.cz-blank').first().hover();await page.waitForTimeout(300);console.log('POP',await page.locator('#modal .cz-pop').evaluate(p=>p.hidden+' '+p.style.top+' '+p.innerText));await page.locator('#modal .cz-field').screenshot({path:H.OUT+'czed-drop-'+W+'.png'});
});
