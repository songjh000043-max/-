import {test} from '@playwright/test';import * as H from './helpers.mjs';
test('dbgov',async({page})=>{page.on('console',m=>m.text().startsWith('OVF')&&console.log(m.text()));test.setTimeout(90000);await page.setViewportSize({width:1280,height:800});await H.open(page);await H.newDeck(page,'s');
 await H.mcq(page,'간경변 환자에서 복수가 생기는 기전으로 옳은 것을 고르시오. 문제 문장은 적당히 길게 씁니다.','문맥압 항진으로 내장 혈관 확장이 일어나고 유효 순환 혈액량이 감소한다\n알부민 합성 증가로 교질 삼투압이 올라간다\n레닌-안지오텐신-알도스테론계가 억제되어 나트륨 배설이 늘어난다\n림프액 생성이 줄어들어 복강 내 체액이 감소한다\n항이뇨호르몬 분비가 억제된다','1',{explanation:'해설'});
 await H.basic(page,'두번째','답');await H.commitAndStudy(page);await page.waitForTimeout(600);
 const f=()=>page.evaluate(()=>{const q=document.querySelector('.active-study>.question');return [q,...q.querySelectorAll('.study-question-body,.photo-mcq-options,.photo-mcq-media,.photo-mcq-layout,.answer')].map(e=>[e.className,e.scrollTop,e.scrollHeight,e.clientHeight,getComputedStyle(e).overflowY])});
 console.log("OV",JSON.stringify(await f()));
 await page.locator('[data-action="study-choice"]').nth(1).evaluate(e=>e.click());await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));console.log('AN',await page.evaluate(()=>JSON.stringify(document.getAnimations().map(a=>[a.effect?.target?.className,a.effect?.getKeyframes().map(k=>Object.keys(k).filter(x=>!['offset','easing','composite','computedOffset'].includes(x)).map(x=>x+':'+k[x]).join(';')),a.currentTime,a.effect.getTiming().duration]))));await page.waitForTimeout(800);console.log("OV",JSON.stringify(await f()));
 console.log(await page.evaluate(()=>{const c=document.querySelector('.choice');const cs=getComputedStyle(c);return [c.outerHTML.slice(0,600),cs.position,cs.overflow,cs.display].join(' | ')}));
});
