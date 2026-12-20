import {test,expect} from '@playwright/test';import * as H from './helpers.mjs';
for(const [W,HH] of [[1280,800],[1440,900],[390,844]])
test('flexp '+W,async({page})=>{test.setTimeout(60000);await page.setViewportSize({width:W,height:HH});await H.open(page);await H.newDeck(page,'fx');
 await H.basic(page,'PBC의 진단 기준 세 가지는?','AMA 양성 · ALP 상승 · 조직검사',{explanation:'ALP가 정상 상한의 1.5배 이상, AMA ≥ 1:40, 조직에서 소엽간 담관 파괴(florid duct lesion) 중 2개 이상이면 진단한다. AMA 음성 PBC도 5~10% 있으며 이때는 sp100, gp210 같은 ANA 특이 항체가 도움이 된다. 1차 치료는 UDCA 13~15 mg/kg/day이고, 반응이 불충분하면 obeticholic acid나 fibrate를 추가한다. PSC와 달리 중년 여성에게 많고 담관 조영술은 정상이다.'});
 await H.basic(page,'둘째','답');await H.commitAndStudy(page);await page.waitForTimeout(300);await page.locator('[data-action="study-submit"],[data-action="study-reveal"]').first().click();await page.waitForTimeout(900);
 console.log('S',W,await page.evaluate(()=>{const q=document.querySelector('.active-study>.study-stage>.question');const a=document.querySelector('.flash-a'),e=document.querySelector('.flash-exp');return JSON.stringify({over:q.scrollHeight-q.clientHeight,win:document.documentElement.scrollHeight-innerHeight,fit:q.style.getPropertyValue('--study-fit-font'),a:getComputedStyle(a).fontSize,e:getComputedStyle(e).fontSize})}));
 await page.screenshot({path:H.OUT+'flexp-'+W+'.png'});
});
