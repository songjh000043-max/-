import {test,expect} from '@playwright/test';
import {open,newDeck,mcq,commitAndStudy,shot} from './helpers.mjs';
const expl='정답 근거 해설입니다. 좌측 폐하엽 경계가 소실되어 있고 실루엣 징후가 보인다.\n| 소견 | 의미 |\n|---|---|\n| 실루엣 | 인접 구조 |\n| 공기기관지 | 폐실질 |';
for(const [name,w,h] of [['desk',1440,850],['mobile',390,844]])test('photofold '+name,async({page})=>{
 await page.setViewportSize({width:w,height:h});await open(page);await newDeck(page,'Photo');
 await mcq(page,'다음 흉부 사진에서 가장 가능성 높은 진단은?','폐렴\n기흉\n흉수\n무기폐\n정상','1',{explanation:expl,image:true});
 await commitAndStudy(page);await shot(page,'pf-'+name+'-before');
 await page.locator('[data-action="study-choice"]').nth(1).click();await page.waitForTimeout(400);
 await expect(page.locator('.photo-fold')).toHaveCount(1);await expect(page.locator('.photo-fold')).not.toHaveAttribute('open','');await shot(page,'pf-'+name+'-after');
 await page.locator('.photo-fold>summary').click();await page.waitForTimeout(300);await expect(page.locator('.photo-fold')).toHaveAttribute('open','');await shot(page,'pf-'+name+'-open');
 await page.locator('[data-action="study-choice"]').nth(2).click();await page.waitForTimeout(300);await expect(page.locator('.photo-fold')).toHaveAttribute('open','');
});
