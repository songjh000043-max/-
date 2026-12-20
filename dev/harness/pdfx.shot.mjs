import {test,expect} from '@playwright/test';import {open} from './helpers.mjs';
test('pdfx',async({page})=>{await page.setViewportSize({width:1280,height:800});await open(page);
 const png='data:image/png;base64,'+Buffer.from(await (await import('node:fs/promises')).readFile('/home/claude/shots/fs-home-1280grid.png')).toString('base64');
 const cards=[{id:'c1',deckId:'d',type:'mcq',front:'65세 남성이 2주 전 건강검진을 받은 후 담낭에 이상 소견이 있다는 연락을 받고 병원에 내원하였다. 가장 적절한 다음 검사는?',options:['복부 초음파','CT','MRCP','ERCP','경과 관찰'],correctIndices:[1,2],optionNotes:['','조영 CT로 병기','','',''],explanation:'담낭 용종 크기 1cm 이상이면 수술 고려\n| 크기 | 처치 |\n|---|---|\n| <1cm | 추적 |\n| ≥1cm | 담낭절제 |',note:'2025 기본평가',frontMedia:[],backMedia:[]},
 {id:'c2',deckId:'d',type:'basic',front:'Charcot triad?',back:'발열, 우상복부 통증, 황달',explanation:'담관염의 고전적 3징후',frontMedia:[],backMedia:[]},
 {id:'c3',deckId:'d',type:'cloze',front:'{{Courvoisier}} 징후는 무통성 {{담낭 종대}}와 황달',back:'',frontMedia:[],backMedia:[]},
 {id:'c4',deckId:'d',type:'text',front:'담석의 가장 흔한 종류는?',back:'콜레스테롤 담석',accepted:['cholesterol stone'],frontMedia:['img1'],backMedia:[]}];
 const state={schema:2,folders:[],decks:[{id:'d',name:'16. 박정엽 — 담도계',folderId:null,color:'#57c84d',description:'소흡 2차 강화'}],cards,ratings:{},events:[],trash:[],media:{img1:{data:png}},settings:{sort:'manual',layout:'grid',theme:'system'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();
 await page.locator('[data-nav="home"]').click();await page.evaluate(()=>{window.__printed=0;window.print=()=>{window.__printed++}});
 await page.locator('.decktile [data-action="deck-export"]').click();await page.screenshot({path:'/home/claude/shots/pdf-chooser.png'});await page.locator('[data-export="pdf"]').click();
 await expect.poll(()=>page.evaluate(()=>window.__printed)).toBe(1);console.log('title',await page.title());
 await page.emulateMedia({media:'print'});await page.pdf({path:'/home/claude/shots/sheet.pdf',format:'A4',printBackground:true,preferCSSPageSize:true});
});
