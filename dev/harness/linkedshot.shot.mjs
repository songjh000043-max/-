import {test,expect} from '@playwright/test';import {open as open0} from './helpers.mjs';
const open=open0;
async function navTo(page,r){await page.locator('[data-nav="'+r+'"]').click()}
test('linkedshot',async({page})=>{
 await page.setViewportSize({width:1280,height:850});await open(page);
 const mine={schema:2,folders:[],decks:[{id:'md',name:'16. Mine',folderId:null,color:'#57c84d',description:''}],cards:[{id:'m1',deckId:'md',type:'basic',front:'Linked Q',back:'A',frontMedia:[],backMedia:[]}],ratings:{},events:[],trash:[],media:{},settings:{sort:'manual',layout:'grid',theme:'system'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(mine))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await navTo(page,'home');await expect(page.locator('.decktile').filter({hasText:'16. Mine'})).toHaveCount(1);
 await page.evaluate(async()=>{const st={schema:2,folders:[],decks:[{id:'sd',name:'13. Old name',folderId:null,color:'#57c84d',description:'',sourceId:'md'}],cards:[{id:'c1',deckId:'sd',type:'basic',front:'Linked Q',back:'A',sourceId:'m1',frontMedia:[],backMedia:[]}],ratings:{},events:[],trash:[],media:{},settings:{}};
  await window.__dcUseSharedDrive({isAdmin:true,email:'admin@test',read:async()=>({revision:1,manifest:null,state:structuredClone(st)}),head:async()=>1,write:async()=>{throw Error('no write expected')}})});
 await navTo(page,'home');await expect(page.locator('.shared-section .decktile')).toHaveCount(1);
 await page.locator('.decktile').filter({hasText:'16. Mine'}).locator('[data-action="study"][data-mode="continue"]').click();await page.locator('[data-action="study-delete"]').click();await page.locator('#modalOK').click();
 await expect(page.locator('#modalTitle')).toHaveText('함께 삭제할 덱');const opt=page.locator('#modalBody .linked-deck-option.shared-option');await expect(opt).toHaveCount(1);
 await expect(opt).toContainText('13. Old name');await expect(opt).toContainText('공유 드라이브');await expect(opt.locator('[data-linked-deck]')).not.toBeChecked();await page.screenshot({path:'/home/claude/shots/linked-shared.png'});
});
