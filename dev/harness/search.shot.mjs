// 검색 화면: 필터 줄·결과(사진 미리보기)·결과 누르기 → 학습. AW/AH, MOB=1
import {test,expect,devices} from '@playwright/test';import {open} from './helpers.mjs';import fs from 'node:fs';
const W=+process.env.AW||1280,H=+process.env.AH||800,OUT='/home/claude/shots/search/';
if(process.env.MOB){const d={...devices['iPhone 13']};delete d.defaultBrowserType;test.use(d)}
const png='data:image/png;base64,'+fs.readFileSync('/home/claude/work/poke/'+(fs.existsSync('/home/claude/work/poke/25.png')?'25':'1')+'.png').toString('base64');
function lib(){const decks=[{id:'d1',name:'포켓몬 연습',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual'}}],cards=[];
 cards.push({id:'c1',deckId:'d1',type:'image',front:'',back:'피카츄',frontMedia:['k1'],backMedia:[],note:'도감 No.0025'});
 cards.push({id:'c2',deckId:'d1',type:'text',front:'피카츄의 진화형은?',back:'라이츄',frontMedia:[],backMedia:[]});
 cards.push({id:'c3',deckId:'d1',type:'mcq',front:'피카츄의 타입은?',options:['전기','물','불꽃'],correctIndex:0,correctIndices:[0],back:'',frontMedia:[],backMedia:[]});
 cards.push({id:'c4',deckId:'d1',type:'basic',front:'질문',back:'답',frontMedia:[],backMedia:[]});
 return {schema:2,folders:[{id:'f1',name:'피카츄 폴더',parentId:null,color:'none'}],decks,cards,ratings:{},events:[],trash:[],media:{k1:{data:png}},settings:{sort:'manual',layout:'list',theme:'system',shortcuts:{}}}}
test('search',async({page})=>{if(!process.env.MOB)await page.setViewportSize({width:W,height:H});await open(page);
 const nav=async n=>{if(await page.locator('#menu').isVisible()){await page.locator('#menu').click();await page.waitForTimeout(350)}await page.locator('[data-nav="'+n+'"]').click()};
 await nav('settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(lib()))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await nav('home');await page.waitForTimeout(400);
 const tag=process.env.MOB?'mob':W;
 await page.locator('#globalSearch').fill('피카츄');await page.locator('#globalSearch').press('Enter');await page.waitForTimeout(700);
 await page.screenshot({path:OUT+tag+'-1-results.png'});
 if(process.env.CLICK){await page.locator('.resultrow').filter({hasText:'라이츄'}).first().locator('button.link').click().catch(()=>page.locator('.resultrow').nth(2).click());await page.waitForTimeout(900);await page.screenshot({path:OUT+tag+'-2-after-click.png'})}
});
