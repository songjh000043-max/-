import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';import fs from 'node:fs';
test('multi',async({page})=>{await page.setViewportSize({width:1440,height:900});await H.open(page);await H.newDeck(page,'김태일');
 await page.locator('[data-action="attach-file"]').click();await page.locator('#workFile').setInputFiles({name:'k.json',mimeType:'application/json',buffer:fs.readFileSync('/mnt/user-data/uploads/a133224c-________________.json')});
 await expect(page.locator('.bulk-card')).toHaveCount(48,{timeout:20000});await expect(page.locator('.cardrow')).toHaveCount(48,{timeout:20000});
 await H.commitAndStudy(page);await page.waitForTimeout(500);await H.shot(page,'multi-1');console.log('M',await page.locator('.mcq-count').textContent(),await page.locator('.choice').count())});
