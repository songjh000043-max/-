import {test} from '@playwright/test';import * as H from './helpers.mjs';
// sample the grading animation deterministically: pause every animation, step currentTime
async function sample(page,name,click,times){await click();await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
 await page.evaluate(()=>{window.__anims=document.getAnimations();window.__anims.forEach(a=>a.pause())});
 for(const t of times){await page.evaluate(t=>window.__anims.forEach(a=>{a.currentTime=t}),t);await page.screenshot({path:H.OUT+name+'-'+String(t).padStart(3,'0')+'.png',clip:{x:0,y:60,width:1280,height:660}})}
 if(name==='ms')console.log('DBG',await page.evaluate(()=>{const c=document.querySelectorAll('.choice')[1];return [...c.querySelectorAll('*')].filter(e=>e.parentElement===c).map(e=>e.className+' '+JSON.stringify(e.getBoundingClientRect())+' '+getComputedStyle(e).borderTopColor+' '+getComputedStyle(e).boxShadow).join('\n')+'\nEL '+getComputedStyle(c).outline+' '+getComputedStyle(c).boxShadow}));await page.evaluate(()=>window.__anims.forEach(a=>a.play()))}
test('dbg2',async({page})=>{test.setTimeout(90000);await page.setViewportSize({width:1280,height:800});await H.open(page);await H.newDeck(page,'s');
 await H.mcq(page,'간경변 환자에서 복수가 생기는 기전으로 옳은 것을 고르시오. 문제 문장은 적당히 길게 씁니다.','문맥압 항진으로 내장 혈관 확장이 일어나고 유효 순환 혈액량이 감소한다\n알부민 합성 증가로 교질 삼투압이 올라간다\n레닌-안지오텐신-알도스테론계가 억제되어 나트륨 배설이 늘어난다\n림프액 생성이 줄어들어 복강 내 체액이 감소한다\n항이뇨호르몬 분비가 억제된다','1',{explanation:'문맥압 항진 → 내장 혈관 확장(NO) → 유효 순환 혈액량 감소 → RAAS·ADH 활성 → 나트륨·수분 저류. 알부민은 감소한다.'});
 await H.basic(page,'두번째','답');await H.commitAndStudy(page);await page.waitForTimeout(600);
 await H.shot(page,'ms-before');
 await sample(page,'ms',()=>page.locator('[data-action="study-choice"]').nth(1).evaluate(e=>e.click()),[0,40,80,120]);
 await page.waitForTimeout(600);await H.shot(page,'ms-after');
});
