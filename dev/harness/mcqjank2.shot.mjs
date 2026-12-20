import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
test('mcqjank2',async({page})=>{test.setTimeout(120000);await page.setViewportSize({width:1440,height:860});await H.open(page);await H.newDeck(page,'jank');
 const exp=Array.from({length:12},(_,i)=>'해설 '+(i+1)+'번째 줄: 문맥압 항진 → 내장 혈관 확장(NO) → 유효 순환 혈액량 감소 → RAAS 활성').join('\n');
 const cards=[{type:'mcq',front:'간경변 환자에서 복수가 생기는 기전으로 옳은 것을 고르시오. 문제 문장은 적당히 길게 씁니다.',options:['문맥압 항진으로 내장 혈관 확장이 일어나고 유효 순환 혈액량이 감소한다','알부민 합성 증가로 교질 삼투압이 올라간다','레닌-안지오텐신-알도스테론계가 억제되어 나트륨 배설이 늘어난다','림프액 생성이 줄어들어 복강 내 체액이 감소한다','항이뇨호르몬 분비가 억제된다'],correctIndex:0,explanation:exp},{front:'b',back:'c'}];
 await page.locator('[data-action="attach-file"]').click();await page.locator('#workFile').setInputFiles({name:'j.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(cards))});await page.waitForTimeout(400);
 await H.commitAndStudy(page);await page.waitForTimeout(600);
 await page.locator('[data-action="study-choice"]').nth(1).evaluate(e=>e.click());await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await page.evaluate(()=>{window.__a=document.getAnimations();window.__a.forEach(a=>a.pause())});
 for(const t of [0,100,200,300,420]){await page.evaluate(t=>window.__a.forEach(a=>{a.currentTime=t}),t);await page.screenshot({path:H.OUT+'mj-'+String(t).padStart(3,'0')+'.png',clip:{x:200,y:180,width:1240,height:560}})}
});
