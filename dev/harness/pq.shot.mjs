import {test} from '@playwright/test';import {open} from './helpers.mjs';
test('pq',async({page})=>{await page.setViewportSize({width:800,height:1100});await open(page);
 await page.evaluate(async()=>{const P=await import('./print-export.mjs');const s={media:{}};const cards=[{id:'a',type:'basic',front:'이마뼈의 영문명은?',back:'frontal bone',note:'2024 땡시 3번',explanation:'| 항목 | 내용 |\n|---|---|\n| 체크리스트 | frontal bone (이마뼈) |\n| 분류 | Skull (머리뼈) |\n| 설명 | 이마와 앞머리뼈우묵 바닥(눈확 지붕)을 이루는 홑뼈. 관상봉합으로 마루뼈와 경계. 눈확위모서리에 눈확위패임(구멍)이 있다. |\n| 체크 포인트 | 머리뼈를 이루는 22개 뼈의 이름과 경계 |'},{id:'b',type:'mcq',front:'다음 중 맞는 것은?',options:['가','나','다'],correctIndex:1,note:'2023 기출',explanation:'설명'}];
  const el=document.createElement('div');el.id='printArea';el.innerHTML=P.printSheetHTML(s,[{name:'해부 덱',description:'덱 설명입니다',cards}]);document.body.append(el);document.documentElement.classList.add('printing')});
 await page.emulateMedia({media:'print'});await page.locator('#printArea').screenshot({path:'/home/claude/shots/pq.png'});
});
