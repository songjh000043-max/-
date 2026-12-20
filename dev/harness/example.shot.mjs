import {test} from '@playwright/test';import * as H from './helpers.mjs';
for(const [v,[w,h]] of Object.entries(H.VIEWS))test('example '+v,async({page})=>{
 await page.setViewportSize({width:w,height:h});await H.open(page);await H.newDeck(page,'샘플');
 await H.mcq(page,'Dentate line 상방의 치핵은?','내치핵\n외치핵\n혼합치핵',1);await H.commitAndStudy(page);await H.shot(page,'example-'+v)});
