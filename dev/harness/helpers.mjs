// Shared helpers for visual checks. Data goes through the real UI (dev preview = isolated local store).
import {expect} from '@playwright/test';import fs from 'node:fs';
export const URL='http://127.0.0.1:4174/v2/',OUT='/home/claude/shots/';
export const VIEWS={desk:[1440,900],laptop:[1280,720],mobile:[390,844]};
export async function open(page){await page.goto(URL);await expect(page.locator('#main h1')).toHaveText('홈')}
export async function newDeck(page,name){await page.locator('#newDeck').click();await page.locator('#main [data-action="direct-create"][data-kind="deck"]').click();await page.locator('#workName').fill(name)}
async function composer(page){await page.waitForTimeout(400);if(!await page.locator('#inlineComposer').count())await page.locator('[data-action="write-cards"]').click();await page.locator('[data-action="bulk-detail"]').first().click();await expect(page.locator('#cardType')).toBeVisible()}
async function saveCard(page){await page.locator('[data-action="save-card"]').click();await page.locator('[data-action="bulk-save"]').click();await page.locator('#modalOK').click();await expect(page.locator('#workName')).toBeVisible()}
export async function basic(page,front,back,{explanation=''}={}){await composer(page);await page.locator('#frontEditor').fill(front);await page.locator('#backEditor').fill(back);if(explanation)await page.locator('#explanation').fill(explanation);await saveCard(page)}
export async function mcq(page,front,choices,answer,{explanation='',image=false,labs=''}={}){await composer(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill(front);if(image)await page.locator('[data-media-file="front"]').setInputFiles({name:'x.png',mimeType:'image/png',buffer:fs.readFileSync('/home/claude/-/public/icons/icon-512.png')});await page.locator('#choices').fill(choices);await page.locator('#correctChoice').fill(String(answer));if(explanation)await page.locator('#explanation').fill(explanation);if(labs)await page.locator('#cardLabs').fill(labs);await saveCard(page)}
export async function cloze(page,front){await composer(page);await page.locator('#cardType').selectOption('cloze');await page.locator('#frontEditor').fill(front);await saveCard(page)}
export async function commitAndStudy(page){await page.locator('[data-action="work-commit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();await page.locator('#toast').evaluate(el=>el.hidden=true);await page.locator('[data-action="study"][data-mode="continue"]').click();await page.waitForTimeout(600)}
export const shot=(page,name)=>page.screenshot({path:OUT+name+'.png'});
export const dark=(page,on=true)=>page.evaluate(v=>document.documentElement.dataset.theme=v?'dark':'light',on);
