
import {createHash} from 'node:crypto';
import http from 'node:http';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {gameLists} from '../../scripts/file-list.mjs';
import {test,expect} from '@playwright/test';
const url=process.env.PW_URL||'http://127.0.0.1:4173/v2/';
// the rows of the home list itself: 최근 학습 above it shows the last studied deck or folder a second time (data-recent, 2026-12-23)
const DECK='.decktile:not([data-recent])',FOLDER='.foldertile:not([data-recent])';
async function open(page){await page.goto(url);await expect(page.locator('#main h1')).toHaveText('홈');await expect(page.locator('#syncStatus')).toContainText('기기 내 저장')}
// New decks now start with 즉시 채점 off (일괄). Most tests exercise instant grading, so they opt in here; pass {grading:null} to keep the default.
async function make(page,kind,name,{grading='individual'}={}){if(!await page.locator('.home-heading h1').isVisible())await navTo(page,'home');await expect(page.locator('.home-heading h1')).toBeVisible();if(kind==='deck')await page.locator('#newDeck').click();await page.locator('#main [data-action="direct-create"][data-kind="'+kind+'"]').click();if(kind==='deck'){await expect(page.locator('#main h1')).toHaveText('새 덱 만들기');await page.locator('#workName').fill(name);if(grading)await page.locator('[data-pref="gradingMode"][value="'+grading+'"]').check()}else{await page.locator('#itemName').fill(name);await page.locator('#modalOK').click();await expect(page.getByRole('heading',{name,exact:true})).toBeVisible()}}
async function startEditor(page){await page.locator('[data-action="write-cards"]').click();await page.locator('[data-action="bulk-detail"]').first().click();await expect(page.locator('#cardType')).toBeVisible()}
async function save(page){await page.locator('[data-action="save-card"]').click();await expect(page.locator('[data-action="bulk-save"]')).toBeVisible();await page.locator('[data-action="bulk-save"]').click();await expect(page.locator('#workName')).toBeVisible()}
// Starting a study takes two presses since 2026-12-23: the what button (continue / restart / missed), then — when the deck can be studied in more than one way —
// the way beside it. btn = the what button's locator ('[data-action="study"][data-mode="continue"]' etc.); as: '' = the cards as made, 'text', 'silhouette', 'mcq' (opens the choice-count box).
async function go(btn,as=''){const two=await btn.getAttribute('aria-expanded')!==null,how=btn.locator('xpath=..').locator('.study-how');await btn.click();if(two)await how.locator(as==='mcq'?'[data-action="study-mcq-pick"]':'[data-as="'+as+'"]').click()}
async function act(page,a){await page.locator('.active-study').first().waitFor();const l=page.locator('[data-action="'+a+'"]').first();if(!await l.isVisible())await openOpts(page);await l.click()} // 컴퓨터: 공유·수정·삭제 live in the 三 bar (2026-12-19)
async function openOpts(page){await page.locator('.active-study').first().waitFor();const t=page.locator('.study-opts-toggle');if(await t.isVisible()&&await t.getAttribute('aria-expanded')!=='true')await t.click()}
async function navTo(page,route){if(await page.locator('#menu').isVisible()&&!await page.locator('#sidebar').evaluate(el=>el.classList.contains('open')))await page.locator('#menu').click();await page.locator('[data-nav="'+route+'"]').click();await page.waitForFunction(()=>!document.getAnimations().some(a=>a.id==='menu-enter'&&a.playState==='running'))} // the menu page glides in; clicking a button mid-glide can miss it on slow CI
async function setAutoMove(page,value){const chain=await page.locator('.crumb button[data-id]:not(.path-back)').evaluateAll(els=>els.map(el=>el.dataset.id));await navTo(page,'settings');await expect(page.locator('#main h1')).toHaveText('설정');await page.locator('[data-pref="autoCorrectQuiz"]').setChecked(value);await navTo(page,'home');/* 홈 comes back to the folder it was left at */await expect.poll(()=>page.locator('.crumb button[data-id]:not(.path-back)').evaluateAll(els=>els.map(el=>el.dataset.id))).toEqual(chain)}
const openInfo=page=>page.locator('.work-info[aria-expanded="false"]').click(); // an existing deck keeps 설명·위치·색·학습 설정 folded
// nothing changed since the last save: the button reads 저장됨 (off) and leaving asks nothing
async function finishDeck(page,{manual=false}={}){const b=page.locator('[data-action="work-commit"]');await page.waitForTimeout(150);await (await b.textContent()==='저장됨'?page.locator('.workshop-head [data-action="home"]'):b).click();await expect(page.locator('.home-heading h1')).toBeVisible();if(manual)await setAutoMove(page,false)}
// a tool of a deck or folder: pressed where it stands, or from the 三 window when the box keeps it there (2027-01-02 박스형: 이름 · ☆ · 三)
async function press(b){b=b.first();await b.waitFor({state:'attached'});if(await b.isVisible())return b.click();
 const a=await b.getAttribute('data-action');if(!await b.page().locator('.tile-pop').count())await b.locator('xpath=ancestor::article[1]').locator('.tile-more').click();await b.page().locator('.tile-pop [data-action="'+a+'"]').click()}
test('create nested folders and colored deck, save card, study, favorite, trash and restore',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);await make(page,'folder','해부학');await page.getByRole('button',{name:/해부학/}).click();await make(page,'folder','상지');await page.getByRole('button',{name:/상지/}).click();await make(page,'deck','Nerves');await startEditor(page);await page.locator('#frontEditor').fill('Axillary nerve의 기능?');await page.locator('#backEditor').fill('Deltoid');await save(page);await expect(page.locator('.cardrow')).toHaveCount(1);await page.locator('[data-action="star"][data-kind="card"]').click();await expect(page.locator('.cardrow .star-on')).toBeVisible();await finishDeck(page,{manual:true});await expect(page.locator('.decktile')).toHaveCount(1);await go(page.locator('[data-action="study"][data-mode="continue"]'));await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click(); /* 암기 완료 always moves on */await expect(page.getByRole('heading',{name:'학습 완료!'})).toBeVisible();await page.locator('[data-action="study-exit"]').click();await press(page.locator('[data-action="open-deck"]'));await page.locator('[data-action="delete"][data-kind="card"]').click();await page.locator('#modalOK').click();await expect(page.locator('.cardrow')).toHaveCount(0);await finishDeck(page);await page.locator('[data-nav="trash"]').click();await expect(page.getByText(/Axillary nerve/)).toBeVisible();await page.locator('[data-action="restore"]').click();await expect(page.getByText('휴지통이 비어 있어요.')).toBeVisible();await page.locator('[data-nav="favorites"]').click();await expect(page.getByText('Axillary nerve의 기능?')).toBeVisible();await page.reload();await expect(page.locator('#main h1')).toHaveText('홈');expect(errors).toEqual([])
});
test('always auto grading, shuffled options and persisted grading mode',async({page})=>{
 await open(page);await make(page,'deck','MCQ');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('Nerve?');await page.locator('#choices').fill('Wrong\nRight\nOther');await page.locator('#correctChoice').fill('2');await save(page);await expect(page.locator('.cardrow')).toHaveCount(1);await finishDeck(page,{manual:true});await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await page.locator('[data-action="study-choice"][data-index="1"]').click();await expect(page.locator('.choice.right')).toContainText('Right');await expect(page.locator('[data-action="study-submit"]')).toHaveCount(0);await expect(page.locator('[data-action="study-rate"]')).toHaveCount(2);for(const r of ['known','missed'])await expect(page.locator('[data-action="study-rate"][data-rating="'+r+'"]')).not.toHaveClass(/primary/) /* grading doesn't pre-select 암기 완료/다시 보기 */;await page.locator('[data-action="study-rate"][data-rating="missed"]').click();/* 다시 보기 records and moves on by itself */await page.locator('[data-action="study-exit"]').click();await press(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]'));await openInfo(page);await page.locator('[data-pref="gradingMode"][value="individual"]').check();await finishDeck(page);await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="missed"]'));await expect(page.locator('#studyAuto,#studyShuffle')).toHaveCount(0);await page.locator('[data-action="study-choice"][data-index="1"]').click();await expect(page.locator('[data-action="study-next"]')).toBeEnabled();await page.reload();await page.locator('[data-action="study-exit"]').click()/* a reload comes back to the study */;await press(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]'));await openInfo(page);await expect(page.locator('#workLearningTitle')).toBeVisible();await expect(page.locator('[data-pref="gradingMode"][value="individual"]')).toBeChecked()
});
test('multiple cloze blanks individually and all reveal; local draft retained',async({page})=>{
 await open(page);await make(page,'deck','Cloze');await startEditor(page);await page.locator('#cardType').selectOption('cloze');await page.locator('#frontEditor').fill('The {{Axillary nerve}} innervates {{Deltoid}}.');await save(page);await expect(page.locator('.cardrow')).toHaveCount(1);await finishDeck(page);await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await expect(page.locator('.blank')).toHaveCount(2);await page.locator('.blank').first().click();await expect(page.locator('.blank.revealed')).toHaveCount(1);await page.locator('[data-action="cloze-all"]').click();await expect(page.locator('.blank.revealed')).toHaveCount(2);await page.locator('[data-action="study-exit"]').click();await press(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]'));await startEditor(page);await page.locator('#frontEditor').fill('Draft preserved');await page.locator('[data-action="editor-back"]').click();await page.waitForTimeout(500);await page.reload();await press(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]'));await expect(page.locator('#inlineComposer')).toBeVisible();await expect(page.locator('[data-field="front"]').first()).toHaveValue('Draft preserved')
});
function makePDF(){
 const streams=['BT /F1 18 Tf 40 700 Td (Question page) Tj ET','BT /F1 18 Tf 40 700 Td (Answer page) Tj ET'];let obj=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',...streams.map(s=>'<< /Length '+s.length+' >>\nstream\n'+s+'\nendstream')];let out='%PDF-1.4\n',offs=[0];obj.forEach((v,i)=>{offs.push(out.length);out+=(i+1)+' 0 obj\n'+v+'\nendobj\n'});const start=out.length;out+='xref\n0 '+offs.length+'\n0000000000 65535 f \n'+offs.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offs.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';return Buffer.from(out)
}
test('real PDF.js imports a page pair to image cards, as WebP',async({page})=>{
 await open(page);await make(page,'deck','PDF');await page.locator('[data-action="attach-file"]').click();await page.locator('#workFile').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:makePDF()});await expect(page.locator('#pdfEnd')).toHaveValue('2',{timeout:30000});await page.locator('[data-action="pdf-process"]').click();await expect(page.getByRole('heading',{name:'가져오기 결과 검토'})).toBeVisible({timeout:30000});await expect(page.locator('.importpreview img')).toHaveCount(2);for(const i of [0,1])await expect(page.locator('.importpreview img').nth(i)).toHaveAttribute('src',/^data:image\/webp/);await page.locator('[data-action="pdf-save"]').click();await page.locator('#modalOK').click();await expect(page.locator('.cardrow')).toHaveCount(1,{timeout:15000});await finishDeck(page);await expect(page.locator('.decktile')).toHaveCount(1)
});

test('progress merges viewed-only into unlearned; custom shortcut persists',async({page})=>{
 await open(page);await make(page,'deck','Keyboard');
 for(const [q,a] of [['First','One'],['Second','Two'],['Third','Three'],['Fourth','Four']]){
  await startEditor(page);await page.locator('#frontEditor').fill(q);await page.locator('#backEditor').fill(a);await save(page)
 }
 await expect(page.locator('.cardrow')).toHaveCount(4);
 await finishDeck(page,{manual:true});await page.locator('[data-nav="settings"]').click();
 await page.locator('[data-action="bind-shortcut"][data-key-action="reveal"]').click();
 await page.keyboard.press('KeyY');
 await expect(page.locator('[data-key-action="reveal"] kbd')).toHaveText('Y');
 await page.reload();await expect(page.locator('#main h1')).toHaveText('홈');
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));
 await expect(page.locator('.prompt')).toContainText('First');
 await page.keyboard.press('KeyY');await expect(page.locator('.prompt')).toContainText('One');
 await page.keyboard.press('KeyR');await expect(page.locator('.prompt')).toContainText('Second'); // 암기 완료 always moves on

 await page.keyboard.press('KeyY');await expect(page.locator('.prompt')).toContainText('Two');
 await page.keyboard.press('KeyE');await expect(page.locator('.prompt')).toContainText('Third'); // 다시 보기 (2) records and moves on
 
 await page.locator('[data-action="study-exit"]').click();
 await expect(page.locator('.decktile:not([data-recent]) .progress-track')).toHaveAttribute('aria-label','암기 완료 1장, 오답 1장, 미학습 2장');await expect(page.locator('.decktile:not([data-recent]) .progress-percent')).toHaveText(['25%','25%']);await expect(page.locator('.decktile:not([data-recent]) .deck-title-group .deck-total')).toHaveText('2 / 4');await expect(page.locator('.decktile:not([data-recent]) .progress-legend')).toHaveCount(0);await expect(page.locator('.decktile:not([data-recent])')).not.toContainText('평가한 카드');await expect(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]')).toHaveAttribute('aria-label','덱 편집');await expect(page.locator('.decktile:not([data-recent]) .studybuttons button').first()).toHaveCSS('flex-direction','row');await expect(page.locator('.decktile:not([data-recent])')).not.toContainText('확인만 함');
 await page.locator('[data-nav="settings"]').click();
 await page.locator('[data-action="bind-shortcut"][data-key-action="next"]').click();
 await page.keyboard.press('KeyY');await expect(page.locator('#toast')).toContainText('Y는 이미 ‘정답 보기 / 다시 풀기’에 쓰고 있어요.');
 await page.locator('[data-action="reset-shortcuts"]').click();await expect(page.locator('[data-key-action="reveal"] kbd')).toHaveText('W');
 await page.locator('#toast button').click();await expect(page.locator('[data-key-action="reveal"] kbd')).toHaveText('Y') // the keys the user had chosen come back
});

test('consolidated card chooser, direct creation buttons and data import',async({page})=>{
 await open(page);await expect(page.locator('#main #newFolder')).toBeVisible();await expect(page.locator('#main #newDeck')).toBeVisible();await expect(page.locator('#sidebar [data-create-kind],#sidebar [data-action="direct-create"]')).toHaveCount(0);await expect(page.locator('#newMenu')).toHaveCount(0);await expect(page.locator('#modal')).not.toBeVisible();
 await make(page,'deck','UI Test');await expect(page.locator('[data-action="add-card"]')).toHaveCount(0);await expect(page.locator('[data-action="bulk-editor"]')).toHaveCount(0);await page.locator('[data-action="write-cards"]').click();await expect(page.locator('#inlineComposer')).toBeVisible();await expect(page.locator('#workName')).toBeVisible();await expect(page.locator('.bulk-card')).toHaveCount(1);await page.locator('[data-action="bulk-add"]').click();await expect(page.locator('.bulk-card')).toHaveCount(2);await page.locator('[data-action="bulk-back"]').click();await expect(page.locator('[data-action="work-bulk-discard"]')).toHaveCount(0);await page.locator('[data-action="attach-file"]').click();await expect(page.locator('#workFile')).toHaveAttribute('accept',/pdf.*json.*csv.*tsv/);await expect(page.locator('[data-action="attach-paste"],[data-action="attach-template"]')).toHaveCount(0);await page.locator('[data-action="attach-guide"]').click();await expect(page.locator('#modalTitle')).toHaveText('첨부 가이드');await expect(page.locator('#modalBody')).toContainText('UTF-8');await expect(page.locator('#modal .modal-close')).toBeVisible()
});
test('새 덱 opens a menu: 파일 첨부 opens the AI steps right there and a pasted AI answer becomes a deck (2026-12-20)',async({page})=>{
 await open(page);await page.locator('#newDeck').click();await expect(page.locator('.deck-menu [role="menuitem"]')).toHaveCount(2);await expect(page.locator('#newDeck')).toHaveAttribute('aria-expanded','true');
 await page.keyboard.press('Escape');await expect(page.locator('.deck-menu')).toHaveCount(0);
 await page.locator('#newDeck').click();await page.locator('.deck-menu [data-action="deck-attach"]').click();await expect(page.locator('#modal')).toBeVisible();await expect(page.locator('#main h1')).toHaveText('홈');
 await expect(page.locator('#modal .ai-step')).toHaveCount(4);await page.locator('#modal [data-action="copy-ai-format"]').click();await expect(page.locator('#toast')).toContainText('AI에게 보낼 글');await expect(page.locator('#modal .ai-step[data-step="1"]')).toHaveClass(/done/);
 const reply='네, 카드로 만들었어요.\n```json\n[{"type":"basic","front":"Charcot triad?","back":"RUQ pain, fever, jaundice"},{"type":"mcq","front":"옳은 것은?","options":["가","나","다"],"correctIndices":[1]}]\n```\n필요하면 더 만들어 드릴게요.';
 await page.locator('#aiDeckName').fill('간담췌 AI');await page.locator('#aiPaste').fill(reply);await page.locator('#modal [data-action="ai-paste-go"]').click();
 await expect(page.locator('#modal')).not.toBeVisible();await expect(page.locator('#toast')).toContainText('간담췌 AI');await expect(page.locator('#toast')).toContainText('2장');await expect(page.getByRole('heading',{name:'간담췌 AI'})).toBeVisible();
 await make(page,'deck','Attach here');await page.locator('[data-action="attach-file"]').first().click();await expect(page.locator('#attachPanel .ai-step')).toHaveCount(4);await page.locator('#attachPanel #aiPaste').fill(reply);await page.locator('#attachPanel [data-action="ai-paste-go"]').click();await expect(page.locator('.cardrow')).toHaveCount(2);
});
test('folder name is changed in place and colours are picked right from the tray (2026-12-20)',async({page})=>{
 await open(page);await make(page,'folder','Rename me');await page.locator('[data-action="layout"][data-value="list"]').click();const ft=page.locator('.foldertile').first();
 await ft.locator('.tile-more').click();await ft.locator('.row-actions [data-action="edit-item"]').click();await expect(page.locator('.folder-rename')).toBeFocused();await expect(page.locator('#modal')).not.toBeVisible();
 await page.locator('.folder-rename').fill('Renamed');await page.keyboard.press('Enter');await expect(page.locator('.folder-rename')).toHaveCount(0);await expect(page.locator('.foldertile h3').first()).toHaveText('Renamed');
 await ft.locator('.tile-more').click();await ft.locator('.row-actions [data-action="pick-color"]').click();await expect(page.locator('.color-pop .cp-swatch')).toHaveCount(13);
 await page.locator('.color-pop .cp-swatch[data-c="#53A7F5"]').click();await expect(page.locator('.color-pop')).toHaveCount(0);
 expect(await page.evaluate(()=>window.__dcState?.().folders?.[0]?.color??null)??'#53A7F5').toBe('#53A7F5');await expect(ft.locator('[data-action="pick-color"] circle')).toHaveAttribute('fill','#53A7F5');
 await ft.locator('.folder-open').click();await page.locator('.heading-path [aria-current="page"]').click();await expect(page.locator('.folder-rename')).toBeFocused();await page.keyboard.press('Escape');await expect(page.locator('.heading-path [aria-current="page"]')).toHaveText('Renamed');
});
test('mobile direct creation opens folder dialog without sidebar',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);await expect(page.locator('.mobile-create [data-kind="folder"]')).toBeVisible();await expect(page.locator('.mobile-create [data-kind="deck"]')).toBeVisible();await page.locator('#menu').click();await expect(page.locator('#sidebar [data-create-kind],#sidebar [data-action="direct-create"]')).toHaveCount(0);await page.locator('#menu').click();await page.locator('.mobile-create [data-kind="folder"]').click();await expect(page.locator('#itemName')).toBeVisible();await page.locator('#itemName').fill('모바일 폴더');await page.locator('#modalOK').click();await expect(page.getByRole('heading',{name:'모바일 폴더'})).toBeVisible()
});

test('retired version has no public page or assets and no settings link',async({page,request})=>{
 await open(page);await page.locator('[data-nav="settings"]').click();await expect(page.locator('a[href="/legacy.html"]')).toHaveCount(0);for(const path of ['/legacy.html','/core.js','/cloud.js','/boot.js','/deck-ui.js','/deck-editor.js','/library.js','/sample-cards.json']){const r=await request.get('http://127.0.0.1:4173'+path);expect(r.status()).toBe(404)}
});

test('list drag retains row dimensions, one-shot sort permits drag, and favorite icons stay small',async({page})=>{
 await open(page);for(const n of ['Zulu','Alpha','Bravo']){await make(page,'deck',n);await startEditor(page);await page.locator('#frontEditor').fill(n+' question');await page.locator('#backEditor').fill('answer');await save(page);await finishDeck(page)}
 await page.locator('[data-action="layout"][data-value="list"]').click();
 await page.locator('[data-action="sort-library"][data-value="name"]').click();await expect(page.locator('.decktile h3')).toHaveText(['Alpha','Bravo','Zulu']);await expect(page.locator('[data-action="sort-library"][data-value="latest"]')).toBeVisible();
 await expect.poll(()=>page.locator('.decktile').evaluateAll(els=>els.flatMap(el=>el.getAnimations()).filter(a=>a.id==='library-sort').length)).toBe(0);
 const first=page.locator('.decktile').first(),last=page.locator('.decktile').last(),handle=first.locator('.progress-track'); // the row itself drags (no ⋮⋮ handle, 2026-12-19)
const r=await first.boundingBox(),h=await handle.boundingBox(),z=await last.boundingBox();
 await page.mouse.move(h.x+h.width/2,h.y+h.height/2);await page.mouse.down();await page.mouse.move(z.x+z.width/2,z.y+z.height*.75,{steps:15});const ghost=page.locator('.drag-ghost');await expect(ghost).toBeVisible();const box=await ghost.boundingBox();expect(box.height).toBeLessThan(r.height+8);await page.mouse.up();await expect(ghost).toHaveCount(0);await expect(page.locator('.decktile h3')).toHaveText(['Bravo','Zulu','Alpha']);
 await page.locator('.decktile').first().locator('.tile-more').click();await page.locator('.decktile').first().locator('.row-side [data-action="star"]').click();await page.locator('[data-nav="favorites"]').click();await expect(page.locator('.resultrow')).toHaveCount(1);await expect(page.locator('.resultrow')).toContainText('Bravo question');const icon=await page.locator('.resultrow :is(.result-icon,.result-thumb)').first().boundingBox();expect(icon.width).toBeLessThanOrEqual(56); /* a card row's picture / type box stays small (2026-12-20) */await page.locator('[data-nav="home"]').click();
 await page.locator('.decktile').first().locator('.tile-more').click();await page.locator('.decktile').first().locator('[data-action="delete"]').evaluate(e=>e.click()); /* CI only: the tray sometimes folds again right after the 즐겨찾기 → 홈 move, so the press goes straight to the button */await expect(page.locator('#modalTitle')).toHaveText('‘Bravo’을(를) 지울까요?');await expect(page.locator('#modalOK')).toHaveText('휴지통으로');await expect(page.locator('#modalOK')).not.toHaveClass(/danger/);await page.locator('#modal .modal-cancel').click();await page.locator('[data-nav="settings"]').click();await expect(page.locator('h1')).toHaveText('설정')
});

test('workshop stays local until final commit, resumes and copies cards without changing source',async({page})=>{
 await open(page);await make(page,'deck','Source');await expect(page.locator('[data-action="work-commit"]')).toBeDisabled();await startEditor(page);await page.locator('#frontEditor').fill('Source question');await page.locator('#backEditor').fill('Source answer');await save(page);
 await page.waitForTimeout(500);await page.reload();await expect(page.locator('.decktile')).toHaveCount(0);
 await expect(page.locator('[data-nav="drafts"]')).toHaveCount(0);await make(page,'deck','Source');await startEditor(page);await page.locator('#frontEditor').fill('Source question');await page.locator('#backEditor').fill('Source answer');await save(page);await finishDeck(page);await expect(page.locator('.decktile')).toHaveCount(1);
 await make(page,'deck','Copy');await page.locator('#workDescription').fill('A copied deck');await page.locator('[data-action="work-copy"]').first().click();await page.locator('[data-action="shelf-deck"]').click();await page.locator('[data-copy-id]').check();await page.locator('[data-action="shelf-add"]').click();await expect(page.locator('.cardrow')).toHaveCount(1);await expect(page.locator('#workLearningTitle')).toBeVisible();await page.locator('[data-pref="shuffleChoices"]').check();await finishDeck(page);await expect(page.locator('.decktile')).toHaveCount(2);
 await press(page.locator('.decktile').filter({hasText:'Copy'}).locator('[data-action="open-deck"]'));await openInfo(page);await expect(page.locator('#workDescription')).toHaveValue('A copied deck');await expect(page.locator('#workLearningTitle')).toBeVisible();await expect(page.locator('[data-pref="shuffleChoices"]')).toBeChecked()
});
test('correct auto-advance, wrong pause, persisted resume and completion summary',async({page})=>{
 await open(page);await make(page,'deck','Session');for(const q of ['First','Second','Third']){await startEditor(page);await page.locator('#frontEditor').fill(q);await page.locator('#backEditor').fill(q+' answer');await save(page)}await finishDeck(page);
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toContainText('First');await page.locator('[data-action="study-submit"]').click();await page.locator('[data-rating="known"]').click();await expect(page.locator('.prompt')).toContainText('Second',{timeout:4000});
 await page.locator('[data-action="study-submit"]').click();await page.locator('[data-rating="missed"]').click();await expect(page.locator('.prompt')).toContainText('Third'); // 다시 보기 moves on tooawait page.locator('[data-action="study-exit"]').click();
 // '학습' again: checked cards (First known, Second missed) are in front, study goes straight to the first unchecked one
 await page.waitForTimeout(900); // the rating is saved right after the next card is drawn — let that write finish before reloading (slow CI lost it, 2026-12-16)
 await page.reload(); /* back to the card by itself (2026-12-24) */await expect(page.locator('.prompt')).toContainText('Third');await expect(page.locator('.study-position')).toHaveText('3 / 3');await expect(page.locator('.card-strip .cs-known')).toHaveCount(1);await expect(page.locator('.card-strip .cs-missed')).toHaveCount(1);await page.locator('[data-action="study-submit"]').click();await page.locator('[data-rating="known"]').click();await expect(page.getByRole('heading',{name:'학습 완료!'})).toBeVisible();await expect(page.locator('.summary-ring')).toContainText('67%');await expect(page.locator('[data-action="study-restart"]')).toHaveCount(0);await expect(page.locator('[data-action="study-deck-missed"]')).toContainText('오답 복습 · 1장');await page.locator('[data-action="study-deck-missed"]').click();await expect(page.locator('.prompt')).toContainText('Second');await expect(page.locator('.study-position')).toHaveText('1 / 1')
 // finished again: '학습 기록 초기화하고 처음부터' clears the deck's checks and starts from the first card
 ;await page.locator('[data-action="study-submit"]').click();await page.locator('[data-rating="known"]').click();await expect(page.getByRole('heading',{name:'학습 완료!'})).toBeVisible();await expect(page.locator('[data-action="study-deck-missed"]')).toHaveCount(0);await expect(page.locator('.summary-view button.primary')).toHaveText('홈으로 돌아가기');
 await page.locator('[data-action="study-reset-restart"]').click();await page.locator('#modalOK').click();await expect(page.locator('.prompt')).toContainText('First');await expect(page.locator('.study-position')).toHaveText('1 / 3');await expect(page.locator('.card-strip .cs-known,.card-strip .cs-missed')).toHaveCount(0)
});

test.describe('mobile touch layout',()=>{
 test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 test('drawer, deck workshop, touch switch, sticky study controls and no horizontal overflow',async({page})=>{
  await open(page);
  const fits=async()=>expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
  await fits();await page.locator('#menu').tap();await expect(page.locator('#sidebarShade')).toBeVisible();await page.touchscreen.tap(380,200);await expect(page.locator('#sidebarShade')).not.toBeVisible();await page.locator('.mobile-create [data-kind="deck"]').tap();await page.locator('.deck-menu [data-action="direct-create"]').tap();
  await page.locator('#workName').fill('Mobile long text deck');await startEditor(page);await page.locator('#frontEditor').fill('Long question. '+('Anatomical structures and function. '.repeat(150)));await page.locator('#backEditor').fill('Answer');await save(page);await fits();
  await expect(page.locator('#workLearningTitle')).toBeVisible();await expect(page.locator('[data-pref="autoCorrect"],[data-pref="autoCorrectQuiz"],[data-pref="autoCorrectCard"]')).toHaveCount(0);await finishDeck(page,{manual:true});await fits();
  await page.locator('[data-action="study"][data-mode="continue"]').tap();await expect(page.locator('.study-dock')).toBeVisible();await fits();
  await page.evaluate(()=>scrollTo(0,0));const button=page.locator('[data-action="study-submit"]');const box=await button.boundingBox();expect(box.y+box.height).toBeLessThanOrEqual(844);expect(box.height).toBeGreaterThanOrEqual(44);await button.tap();await expect(page.locator('.prompt')).toHaveText('Answer');await page.locator('[data-rating="missed"]').tap();await expect(page.locator('.summary-view')).toBeVisible();await fits()
 });
 test('320px narrow screen and 768px tablet keep controls in viewport',async({page})=>{
  await page.setViewportSize({width:320,height:568});await open(page);await page.locator('.mobile-create [data-kind="folder"]').tap();await page.locator('#itemName').fill('Mobile folder');await page.locator('#modalOK').tap();await expect(page.getByRole('heading',{name:'Mobile folder'})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
  await page.setViewportSize({width:768,height:1024});await expect(page.locator('#menu')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy()
 })
});

test('shelf multi-drag, adjustable split, undo/redo and staged move',async({page})=>{
 await open(page);await make(page,'deck','Source');for(const q of ['A','B','C']){await startEditor(page);await page.locator('#frontEditor').fill(q);await page.locator('#backEditor').fill(q+' answer');await save(page)}await finishDeck(page);
 await make(page,'deck','Target');await page.locator('[data-action="work-copy"]').first().click();await page.locator('[data-action="shelf-deck"]').click();await page.locator('[data-copy-id]').nth(0).check();await page.locator('[data-copy-id]').nth(1).check();
 const separator=page.locator('.shelf-divider');await separator.scrollIntoViewIfNeeded();const r=await separator.boundingBox();const midY=r.y+Math.min(r.height/2,300);await page.mouse.move(r.x+r.width/2,midY);await page.mouse.down();await page.mouse.move(r.x+80,midY,{steps:8});await page.mouse.up();expect(Number(await separator.getAttribute('aria-valuenow'))).toBeGreaterThan(40);
 const handle=page.locator('[data-transfer-kind="source"]').first(),drop=page.locator('.transfer-drop-hint');await handle.scrollIntoViewIfNeeded();const a=await handle.boundingBox(),b=await drop.boundingBox();await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:15});await expect(page.locator('.transfer-ghost')).toContainText('2장');await page.mouse.up();await expect(page.locator('.cardrow')).toHaveCount(2);
 await page.locator('[data-action="work-undo"]').click();await expect(page.locator('.cardrow')).toHaveCount(0);await page.locator('[data-action="work-redo"]').click();await expect(page.locator('.cardrow')).toHaveCount(2);
 await page.locator('[data-action="shelf-mode"][data-value="move"]').click();await page.locator('[data-copy-id]').nth(2).check();await page.locator('[data-action="shelf-add"]').click();await expect(page.locator('.cardrow')).toHaveCount(3);await expect(page.locator('.cardrow').last()).toContainText('이동 예정');
 await expect(page.locator('.cardrow')).toHaveCount(3);await finishDeck(page);await expect(page.locator('.decktile')).toHaveCount(2);await press(page.locator('.decktile').filter({hasText:'Source'}).locator('[data-action="open-deck"]'));await expect(page.locator('.cardrow')).toHaveCount(2)
});

test('shelf duplicate review, filters and hiding',async({page})=>{
 await open(page);await make(page,'deck','Source');await startEditor(page);await page.locator('#frontEditor').fill('First');await page.locator('#backEditor').fill('One');await save(page);await finishDeck(page);
 await make(page,'deck','Target');await page.locator('[data-action="work-copy"]').first().click();await page.locator('[data-action="shelf-deck"]').click();await expect(page.locator('[data-copy-id]')).toHaveCount(1);await page.locator('#shelfSearch').fill('missing');await expect(page.locator('[data-copy-id]')).toHaveCount(0);await page.locator('#shelfSearch').fill('First');await expect(page.locator('[data-copy-id]')).toHaveCount(1);await page.locator('[data-copy-id]').check();await page.locator('[data-action="shelf-add"]').click();await expect(page.locator('.cardrow')).toHaveCount(1);
 await page.locator('[data-copy-id]').check();await page.locator('[data-action="shelf-add"]').click();await expect(page.locator('#modalTitle')).toHaveText('중복 카드 확인');await expect(page.locator('[data-dup-id]')).not.toBeChecked();await page.locator('#dupAll').click();await page.locator('#modalOK').click();await expect(page.locator('.cardrow')).toHaveCount(2);
 await page.locator('[data-action="work-copy"]').first().click();await expect(page.locator('.shelf-panel')).toHaveCount(0);await finishDeck(page)
});
test.describe('mobile shelf',()=>{
 test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 test('mobile sheet supports touch selection and add',async({page})=>{
  await open(page);await page.locator('.mobile-create [data-kind="deck"]').tap();await page.locator('.deck-menu [data-action="direct-create"]').tap();await page.locator('#workName').fill('Source');await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page);
  await page.locator('.mobile-create [data-kind="deck"]').tap();await page.locator('.deck-menu [data-action="direct-create"]').tap();await page.locator('#workName').fill('Target');await page.locator('[data-action="work-copy"]').tap();await expect(page.locator('.shelf-panel')).toBeVisible();await page.locator('[data-action="shelf-deck"]').tap();await page.locator('[data-copy-id]').tap();await expect(page.locator('#shelfCount')).toHaveText('1장 선택');await page.locator('[data-action="shelf-add"]').tap();await expect(page.locator('.cardrow')).toHaveCount(1);await page.locator('.shelf-panel [data-action="work-copy"]').tap();await finishDeck(page);await expect(page.locator('.decktile')).toHaveCount(2)
 })
});

test('compact writer and file attachment preserve note through study and import',async({page})=>{
 await open(page);await make(page,'deck','Notes');await page.locator('[data-action="write-cards"]').click();await page.locator('[data-field="front"]').fill('Question');await page.locator('[data-field="back"]').fill('Answer');await page.locator('[data-field="note"]').fill('Short note');await page.locator('[data-action="bulk-save"]').click();await expect(page.locator('.cardrow')).toContainText('Short note');
 await page.locator('[data-action="attach-file"]').click();await page.locator('#workFile').setInputFiles({name:'cards.csv',mimeType:'text/csv',buffer:Buffer.from('front,back,note\nSecond,Reply,Imported note')});await expect(page.locator('.cardrow')).toHaveCount(2);await expect(page.locator('.cardrow').nth(1)).toContainText('Imported note');await finishDeck(page);
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.question .card-note')).toHaveText('Short note');await page.locator('[data-action="study-submit"]').click();await expect(page.locator('.question .card-note')).toHaveText('Short note')
});

test('polished toolbar, stable shelf toggle, rounded palette and switches retain DOM',async({page})=>{
 await open(page);await make(page,'deck','Polished');
 const toolbar=page.locator('.unified-tools'),toggle=toolbar.locator('[data-action="work-copy"]');
 await expect(toolbar.locator('button')).toHaveCount(7);await expect(toolbar.locator('.tools-more')).toBeHidden(); // 7th = phone 三 (hidden on desktop); 선택 and 내보내기 come with the first card
 await expect(toolbar.locator('button').first()).toHaveAttribute('data-action','attach-file');await expect(toolbar.locator('[data-action="attach-file"]')).toHaveClass(/primary/);await expect(toolbar.locator('[data-action="copy-ai-format"]')).toBeVisible(); // 파일 첨부 leads, AI 형식 복사 stays in the row (2026-12-16)
 await expect(toolbar.locator('[data-action="work-export"]')).toHaveCount(0);await expect(toolbar.locator('[data-action="bulk-editor"]')).toHaveCount(0);await expect(toolbar).toContainText('카드 직접 작성');await expect(toolbar).toContainText('다른 덱에서 가져오기');
 await expect(page.locator('#workStatus')).toHaveCount(0);await expect(page.locator('#pickColor')).toHaveCSS('border-radius','50%');
 await toggle.click();await expect(toggle).toHaveAttribute('aria-expanded','true');await expect(toggle.locator('.t-long')).toHaveText('다른 덱에서 가져오기');await expect(page.locator('#cardShelf')).toBeVisible();
 await toggle.click();await expect(toggle).toHaveAttribute('aria-expanded','false');await expect(page.locator('#cardShelf')).toHaveCount(0);
 await toolbar.locator('[data-action="attach-file"]').click();await expect(page.locator('.attach-drop')).toContainText('파일을 선택');await page.locator('[data-action="attach-guide"]').click();await expect(page.locator('#modalTitle')).toBeFocused();await expect(page.locator('.modal-close svg')).toBeVisible();await expect(page.locator('.modal-close')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');await page.locator('.modal-close').click();await expect(page.locator('#modal')).not.toBeVisible();
 await expect(page.locator('#workLearningTitle')).toBeVisible();await expect(page.locator('.learn-row [data-pref="random"]')).toHaveCount(0); // 랜덤 lives in the 덱 메뉴 now (2026-12-19)
 const input=page.locator('[data-pref="shuffleChoices"]');await input.evaluate(el=>el.dataset.probe='same-node');await input.check();await expect(input).toHaveAttribute('data-probe','same-node');await expect(input).toBeChecked();await expect(page.locator('[data-pref="shuffleChoices"] + .switch-track')).toHaveCSS('transition-duration','0.24s');await input.uncheck();await expect(input).not.toBeChecked()
});

test('exit confirmation, bulk draft delete and mixed file queue',async({page})=>{
 await open(page);await make(page,'deck','Draft one');await page.locator('[data-action="home"]').click();await expect(page.locator('#modalTitle')).toHaveText('변경사항을 저장할까요?');await expect(page.locator('#modalOK')).toHaveText('저장');await page.locator('#modal .modal-cancel').click();await expect(page.locator('#modal')).not.toBeVisible();await expect(page.locator('#workName')).toHaveValue('Draft one');await page.locator('[data-action="home"]').click();await page.locator('#modalDiscard').click();await expect(page.locator('#main h1')).toHaveText('홈');
 await make(page,'deck','Draft two');await page.locator('[data-nav="trash"]').click();await expect(page.locator('#modal[open]')).toBeVisible();await page.locator('#modalDiscard').click();await expect(page.locator('#main h1')).toHaveText('휴지통');
 await make(page,'deck','Multi');await page.locator('[data-action="attach-file"]').click();await page.locator('#workFile').setInputFiles([{name:'a.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{front:'A',back:'Answer A'}]))},{name:'b.csv',mimeType:'text/csv',buffer:Buffer.from('front,back\nB,Answer B')},{name:'c.pdf',mimeType:'application/pdf',buffer:makePDF()}]);await expect(page.locator('#pdfEnd')).toHaveValue('2',{timeout:30000});await page.locator('[data-action="pdf-process"]').click();await expect(page.locator('.importpreview')).toHaveCount(1,{timeout:30000});await page.locator('[data-action="pdf-save"]').click();await page.locator('#modalOK').click();await expect(page.locator('.cardrow')).toHaveCount(3);await finishDeck(page)
});
test('Shift is captured and works from both physical keys',async({page})=>{
 await open(page);await page.locator('[data-nav="settings"]').click();await page.locator('[data-key-action="reveal"]').click();await page.keyboard.press('ShiftLeft');await expect(page.locator('[data-key-action="reveal"] kbd')).toHaveText('Shift');await make(page,'deck','Shift');await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page);await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('Question');await expect(page.locator('[data-key-action="reveal"] kbd')).toHaveText('Shift');await page.keyboard.press('ShiftRight');await expect(page.locator('.prompt')).toHaveText('Answer')
});

test('fast MCQ input, auto grading toggle and favorite badge',async({page})=>{
 await open(page);await make(page,'deck','Auto');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('Question');await page.locator('#choices').fill('Wrong\nRight\nOther');await page.locator('#correctChoice').fill('2');await save(page);await finishDeck(page,{manual:true});await page.locator('.decktile [data-action="star"]:visible').click();await expect(page.locator('[data-nav="favorites"] small')).toHaveText('1');
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('#studyAuto,#studyShuffle')).toHaveCount(0);await expect(page.locator('[data-action="study-submit"]')).toHaveCount(0);await page.locator('[data-action="study-choice"][data-index="1"]').click();await expect(page.locator('.study-feedback')).toContainText('정답입니다');await expect(page.locator('.choice.right')).toContainText('Right');await expect(page.locator('[data-action="study-next"]')).toBeEnabled();
 await page.locator('#main').evaluate(el=>el.focus());await expect(page.locator('#main')).toHaveCSS('outline-style','none')
});

test('discard workshop removes only its draft and never commits changes',async({page})=>{
 await open(page);
 await make(page,'deck','Discard me');await startEditor(page);await page.locator('#frontEditor').fill('Discarded question');await page.locator('#backEditor').fill('Discarded answer');await save(page);
 await page.locator('[data-action="home"]').click();await expect(page.locator('#modalDiscard')).toHaveText('저장 안 함');await page.locator('#modalDiscard').click();await expect(page.locator('.decktile')).toHaveCount(0);
 await make(page,'deck','Existing');await startEditor(page);await page.locator('#frontEditor').fill('Original question');await page.locator('#backEditor').fill('Original answer');await save(page);await finishDeck(page);
 await press(page.locator('.decktile [data-action="open-deck"]'));await page.locator('#workName').fill('Changed name');await page.locator('[data-action="edit-card"]').click();await page.locator('#quick-front').fill('Unsaved edit');await page.locator('#modalOK').click();await expect(page.locator('.cardrow')).toContainText('Unsaved edit');
 await page.locator('[data-nav="home"]').click();await page.locator('#modalDiscard').click();await expect(page.locator('.decktile h3')).toHaveText('Existing');
 await page.reload();await press(page.locator('.decktile [data-action="open-deck"]'));await expect(page.locator('#workName')).toHaveValue('Existing');await expect(page.locator('.cardrow')).toContainText('Original question');
});

test('folder Enter saves, Escape cancels, and custom palette remains rainbow',async({page})=>{
 await open(page);await page.locator('#newFolder').click();const name=page.locator('#itemName'),picker=page.locator('#modalBody #pickColor');
 await name.fill('   ');await name.press('Enter');await expect(page.locator('#modal')).toBeVisible();await name.fill('Enter folder');
 const bg=await picker.evaluate(el=>getComputedStyle(el).backgroundImage);expect(bg).toContain('conic-gradient');
 await page.locator('#modalBody [data-color]').first().click();await expect(picker).toHaveCSS('background-image',bg);await picker.fill('#123456');await expect(picker).toHaveClass(/on/);await expect(picker).toHaveCSS('background-image',bg);
 await name.press('Enter');await expect(page.getByRole('heading',{name:'Enter folder',exact:true})).toBeVisible();await expect(page.locator('#modal')).not.toBeVisible();
 await page.locator('#newFolder').click();await name.fill('Cancelled folder');await name.press('Escape');await expect(page.locator('#modal')).not.toBeVisible();await expect(page.getByRole('heading',{name:'Cancelled folder',exact:true})).toHaveCount(0);
 await page.reload();await expect(page.getByRole('heading',{name:'Enter folder',exact:true})).toBeVisible();
 await make(page,'deck','Palette deck');const deckPicker=page.locator('#main #pickColor');await expect(deckPicker).toHaveCSS('background-image',bg);await deckPicker.fill('#654321');await expect(deckPicker).toHaveClass(/on/);await expect(deckPicker).toHaveCSS('background-image',bg)
});

test('shelf accepts drops in the wide empty destination and between card rows',async({page})=>{
 await open(page);await make(page,'deck','Drop source');for(const q of ['A','B','C']){await startEditor(page);await page.locator('#frontEditor').fill(q);await page.locator('#backEditor').fill(q+' answer');await save(page)}await finishDeck(page);
 await make(page,'deck','Drop target');await page.locator('[data-action="work-copy"]').first().click();await page.locator('[data-action="shelf-deck"]').click();const zone=page.locator('.work-target'),handles=page.locator('[data-transfer-kind="source"]');
 const drag=async(i,point)=>{const handle=handles.nth(i);await handle.scrollIntoViewIfNeeded();const a=await handle.boundingBox(),b=await point();await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:15});await expect(zone).toHaveClass(/transfer-over/);await page.mouse.up()};
 const blank=async()=>{const b=await zone.boundingBox();const height=await page.evaluate(()=>innerHeight);return{x:b.x+b.width-14,y:Math.min(height-20,b.y+b.height-18)}};
 await drag(0,blank);await expect(page.locator('.cardrow h3')).toHaveText(['A']);
 await drag(1,blank);await expect(page.locator('.cardrow h3')).toHaveText(['A','B']);
 await drag(2,async()=>{const b=await page.locator('.cardrow').nth(1).boundingBox();return{x:b.x+b.width/2,y:b.y+Math.min(8,b.height/4)}});await expect(page.locator('.cardrow h3')).toHaveText(['A','C','B']);
 await finishDeck(page);await expect(page.locator('.decktile')).toHaveCount(2)
});

test('clean workshops leave immediately; real changes still prompt',async({page})=>{
 await open(page);await make(page,'deck','',{grading:null});await page.locator('[data-action="work-copy"]').first().click();await expect(page.locator('#workLearningTitle')).toBeVisible();await page.locator('[data-action="home"]').click();await expect(page.locator('#main h1')).toHaveText('홈');await expect(page.locator('#modal')).not.toBeVisible();
 await make(page,'deck','',{grading:null});await startEditor(page);await page.locator('[data-nav="home"]').click();await expect(page.locator('#main h1')).toHaveText('홈');await expect(page.locator('#modal')).not.toBeVisible();
 await make(page,'deck','Existing');await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page);
 await press(page.locator('[data-action="open-deck"]'));await page.locator('[data-action="edit-card"]').click();await expect(page.locator('#quick-front')).toBeVisible();await page.locator('#modal .modal-close').click();await page.locator('[data-nav="home"]').click();await expect(page.locator('#main h1')).toHaveText('홈');await expect(page.locator('#modal')).not.toBeVisible();
 await press(page.locator('[data-action="open-deck"]'));await page.locator('#workName').fill('Changed');await page.locator('#workName').fill('Existing');await page.locator('[data-action="home"]').click();await expect(page.locator('#main h1')).toHaveText('홈');
 await press(page.locator('[data-action="open-deck"]'));await openInfo(page);await page.locator('#workDescription').fill('New description');await page.locator('[data-action="home"]').click();await expect(page.locator('#modalTitle')).toHaveText('변경사항을 저장할까요?');await page.locator('#modalOK').click();await expect(page.locator('.deck-description')).toContainText('New description')
});

test('header theme switch animates without replacing the editor and persists across reload',async({page})=>{
 await open(page);await make(page,'deck','Theme draft');const toggle=page.locator('#theme'),name=page.locator('#workName');
 await toggle.evaluate(el=>el.dataset.probe='stable');await name.evaluate(el=>el.dataset.probe='stable');const wasDark=(await toggle.getAttribute('aria-checked'))==='true';
 await toggle.click();await expect(toggle).toHaveAttribute('aria-checked',String(!wasDark));await expect(page.locator('html')).toHaveAttribute('data-theme',wasDark?'light':'dark');await expect(toggle).toHaveAttribute('data-probe','stable');await expect(name).toHaveAttribute('data-probe','stable');await expect(name).toHaveValue('Theme draft');expect(await toggle.locator('.theme-thumb').evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration))).toBeGreaterThan(.2);await expect(toggle.locator('.theme-sun svg')).toBeVisible();await expect(toggle.locator('.theme-moon svg')).toBeVisible();
 await page.locator('[data-action="home"]').click();await page.locator('#modalOK').click();await page.reload();await expect(toggle).toHaveAttribute('aria-checked',String(!wasDark));await page.locator('[data-nav="settings"]').click();await expect(page.locator('#themeSetting')).toHaveCount(0);await expect(page.getByRole('heading',{name:'화면',exact:true})).toHaveCount(0);await toggle.click();await expect(toggle).toHaveAttribute('aria-checked',String(wasDark));await expect(page.getByRole('heading',{name:'설정',exact:true})).toBeVisible();
});
test.describe('mobile theme switch',()=>{
 test.use({viewport:{width:320,height:568},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 test('fits small header and honors reduced motion',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce',colorScheme:'light'});await open(page);const toggle=page.locator('#theme');await expect(toggle).toBeVisible();const box=await toggle.boundingBox();expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);await toggle.tap();await expect(toggle).toHaveAttribute('aria-checked','true');await expect(toggle.locator('.theme-thumb')).toHaveCSS('transition-duration','0s');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 })
});

test('favorites create a new deck from all or selected cards without modifying the source',async({page})=>{
 await open(page);await make(page,'deck','Favorite source');
 for(const q of ['One','Two','Three']){await startEditor(page);await page.locator('#frontEditor').fill(q);await page.locator('#backEditor').fill(q+' answer');await save(page)}
 await finishDeck(page);await page.locator('.decktile [data-action="star"]:visible').click();
 await page.locator('[data-nav="favorites"]').click();
 await expect(page.locator('[data-action="star-study"][data-mode="all"]')).toHaveText('순서대로 학습하기');await expect(page.locator('[data-action="star-study"][data-mode="shuffle"]')).toHaveText('랜덤으로 학습하기');
 await page.locator('[data-action="favorite-deck"][data-mode="all"]').click();await expect(page.locator('#workName')).toHaveValue('즐겨찾기 복습');await expect(page.locator('.cardrow')).toHaveCount(3);await expect(page.locator('.cardrow .star-on')).toHaveCount(0);await page.locator('#workName').fill('All favorites');await finishDeck(page);
 await page.locator('[data-nav="favorites"]').click();await expect(page.locator('.resultrow')).toHaveCount(3);await page.locator('[data-action="select-mode"]').click();const selected=page.locator('[data-action="favorite-deck"][data-mode="selected"]');await expect(selected).toBeDisabled();await page.locator('input[data-select="card"]').nth(0).check();await page.locator('input[data-select="card"]').nth(2).check();await expect(selected).toBeEnabled();await selected.click();await expect(page.locator('.cardrow h3')).toHaveText(['One','Three']);await page.locator('#workName').fill('Selected favorites');await finishDeck(page);
 await expect(page.locator('.decktile')).toHaveCount(3);await page.locator('[data-nav="favorites"]').click();await expect(page.locator('.resultrow')).toHaveCount(3);
});

test('saved descriptions appear in grid and list; empty descriptions are omitted',async({page})=>{
 await open(page);await make(page,'deck','Described');await page.locator('#workDescription').fill('A short description\n<example>');await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page);
 const tile=page.locator('.decktile').filter({hasText:'Described'}),description=tile.locator('.deck-description');await expect(description).toHaveText('A short description\n<example>');await page.locator('[data-action="layout"][data-value="list"]').click();await expect(description).toBeVisible();await page.reload();await expect(description).toHaveText('A short description\n<example>');
 if(await tile.locator('.tile-more').isVisible())await tile.locator('.tile-more').click(); /* box tiles have it too, unseen · list rows keep it in the tray (the layout may not have been saved before the reload) */await press(tile.locator('[data-action="open-deck"]'));await openInfo(page);await page.locator('#workDescription').fill('');await finishDeck(page);await expect(description).toHaveCount(0);
});

test('multiple answers: 일괄 grades at the end; otherwise graded with the explanation the moment enough choices are picked (no per-pick marks, no switch)',async({page})=>{
 await open(page);await make(page,'deck','Multi answers');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('Choose two');await page.locator('#choices').fill('A\nB\nC\nD\nE\nF\nG');await page.locator('#correctChoice').fill('2, 6');await save(page);await page.locator('.grading-segment-option:has(input[value="batch"])').click();await finishDeck(page,{manual:true});
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await expect(page.locator('.choice')).toHaveCount(7);await expect(page.locator('.mcq-count')).toContainText('0/2');
 const choice=i=>page.locator('[data-action="study-choice"][data-index="'+i+'"]');
 // 일괄: choices are only remembered; nothing is graded until the end, then a review lists every question with its answer and explanation
 await choice(5).click();await expect(page.locator('.mcq-count')).toContainText('1/2');await expect(page.locator('.choice.right,.choice.wrong')).toHaveCount(0);await choice(5).click();await expect(page.locator('.mcq-count')).toContainText('0/2');await choice(0).click();await choice(5).click();await expect(page.locator('.choice.right,.choice.wrong')).toHaveCount(0);await expect(page.locator('.study-feedback')).toHaveCount(0);await expect(page.locator('.mcq-batch-hint')).toBeVisible();
 await page.locator('.study-batch-next').click();await expect(page.locator('.batch-review')).toBeVisible();await expect(page.locator('.batch-table tbody tr')).toHaveCount(1);await expect(page.locator('.batch-table tbody tr')).toContainText('X');await expect(page.locator('.batch-item .bi-choices li.right')).toHaveCount(2);await expect(page.locator('.batch-item .bi-choices li.wrong')).toHaveCount(1);
 await page.locator('.batch-head [data-action="study-batch-done"]').click();await expect(page.locator('.summary-view')).toBeVisible();await expect(page.locator('.summary-view')).toContainText('오답');
 await page.locator('[data-action="study-exit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();
 await press(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]'));await openInfo(page);await page.locator('[data-pref="gradingMode"][value="individual"]').check();await finishDeck(page);
 // every card is checked now: ▶ 이어서 학습 waits disabled beside ↺ 처음부터 학습 and a ✓ stands by the count; 학습 초기화 brings ▶ 이어서 학습 back
 await expect(page.locator(DECK+' .study-main')).toHaveAttribute('data-mode','continue');await expect(page.locator(DECK+' .study-main')).toBeDisabled();await expect(page.locator(DECK+' .study-what[data-mode="restart"]')).toBeEnabled();await expect(page.locator(DECK+' .study-what[data-mode="restart"]')).toContainText('↺ 처음부터 학습');await expect(page.locator('.decktile:not([data-recent]) .deck-total')).toHaveClass(/is-done/);await press(page.locator('.decktile:not([data-recent]) [data-action="reset"]'));await page.locator('#modalOK').click();await expect(page.locator(DECK+' .study-main')).toBeEnabled();await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await expect(page.locator('#studyAuto,#studyShuffle')).toHaveCount(0);// 개별: no per-pick grading — nothing is marked until as many choices as answers are picked, then it is graded with the explanation
 await choice(1).click();await expect(choice(1)).not.toHaveClass(/right|wrong/);await expect(choice(1)).toBeEnabled();await expect(page.locator('.choice.right,.choice.wrong')).toHaveCount(0);await expect(page.locator('.answer')).toHaveCount(0);await expect(page.locator('.study-options [data-pref="gradingMode"]')).toHaveCount(0);await choice(5).click();await expect(page.locator('.choice.right')).toHaveCount(2);await expect(page.locator('.study-feedback')).toContainText('정답입니다');await expect(page.locator('[data-action="study-next"]')).toBeEnabled();await page.locator('[data-action="study-next"]').click();await page.locator('[data-action="study-exit"]').click();await press(page.locator('.decktile:not([data-recent]) [data-action="reset"]'));await page.locator('#modalOK').click();await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await choice(0).click();await expect(choice(0)).not.toHaveClass(/wrong/);await expect(choice(0)).toBeEnabled();await choice(5).click();await expect(choice(0)).toHaveClass(/wrong/);await expect(page.locator('.study-feedback')).toContainText('오답입니다');await choice(0).click();await expect(page.locator('.mcq-edit-hint')).toContainText('답 고치는 중');await expect(page.locator('.answer')).toHaveCount(0);await expect(page.locator('.study-arrow [data-action="study-skip"]')).toBeVisible();await expect(page.locator('[data-action="study-next"]')).toHaveCount(0);await choice(1).click();await expect(page.locator('.study-feedback')).toContainText('정답입니다');await expect(choice(0)).toHaveAttribute('aria-pressed','false');await expect(choice(1)).toHaveAttribute('aria-pressed','true');
 await page.reload();await page.locator('.active-study [data-action="study-exit"]').first().click(); /* the study came back by itself (2026-12-24) */await press(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]'));await page.locator('[data-action="edit-card"]').click();expect(await page.locator('.qc-text').evaluateAll(e=>e.map(x=>x.value))).toEqual(['A','B','C','D','E','F','G']);expect(await page.locator('.qc-correct').evaluateAll(e=>e.map(x=>x.getAttribute('aria-pressed')))).toEqual(['false','true','false','false','false','true','false'])
});

test('inline learning settings precede card creation and wrong MCQ never advances automatically',async({page})=>{
 await open(page);await page.locator('[data-nav="settings"]').click();await expect(page.locator('[data-pref="autoWrong"]')).toHaveCount(0);await expect(page.locator('[data-pref="autoCorrectQuiz"]')).toBeVisible();await expect(page.locator('[data-pref="autoCorrectCard"]')).toHaveCount(0);await expect(page.getByRole('heading',{name:'새 덱의 기본 학습 설정'})).toHaveCount(0);
 await make(page,'deck','Inline settings');await expect(page.locator('.switch-row [data-pref-scope="deck"]:not([type="radio"]),.grading-segment[role="radiogroup"]')).toHaveCount(2); // 선지 섞기 + 모드 (랜덤 is in the 덱 메뉴)await expect(page.locator('[data-pref="autoCorrect"],[data-pref="autoCorrectQuiz"],[data-pref="autoCorrectCard"],[data-pref="autoGrade"]')).toHaveCount(0);await expect(page.locator('[data-pref="autoWrong"]')).toHaveCount(0);await expect(page.locator('.work-tabs')).toHaveCount(0);await expect(page.locator('[data-action="write-cards"]')).toBeVisible();
 expect(await page.evaluate(()=>!!(document.querySelector('.work-learning').compareDocumentPosition(document.querySelector('.unified-tools'))&Node.DOCUMENT_POSITION_FOLLOWING))).toBeTruthy();
 await page.locator('[data-pref="shuffleChoices"]').uncheck();
 for(const q of ['First MCQ','Second MCQ']){await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill(q);await page.locator('#choices').fill('Wrong\nRight');await page.locator('#correctChoice').fill('2');await save(page)}
 await finishDeck(page);await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('#studyAuto,#studyShuffle')).toHaveCount(0);await expect(page.locator('[data-action="study-submit"]')).toHaveCount(0);await expect(page.locator('.choice')).toHaveText(['1Wrong','2Right']);await page.locator('[data-action="study-choice"][data-index="0"]').click();await expect(page.locator('.study-feedback')).toContainText('오답입니다');await expect(page.locator('[data-action="study-next"]')).toBeEnabled();await page.waitForTimeout(1000);await expect(page.locator('.prompt')).toHaveText('First MCQ');
 await page.locator('[data-action="study-next"]').click();await page.locator('[data-action="study-choice"][data-index="1"]').click();await expect(page.getByRole('heading',{name:'학습 완료!'})).toBeVisible()
});

test('cloze editing keeps manual selection but removes keyword dictionary and automatic generator',async({page})=>{
 await open(page);await page.locator('[data-nav="settings"]').click();await expect(page.locator('#keywords,[data-action="save-keywords"]')).toHaveCount(0);
 await make(page,'deck','Manual cloze');await startEditor(page);await page.locator('#cardType').selectOption('cloze');await expect(page.locator('#clozeDensity,[data-action="auto-cloze"]')).toHaveCount(0);await expect(page.locator('#frontEditor.cz-editor')).toBeVisible();await page.locator('#frontEditor').fill('{{Axillary nerve}} runs here');await save(page);await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('[data-action="cloze-all"]')).toBeVisible();await page.locator('[data-action="cloze-all"]').click();await expect(page.locator('.prompt')).toContainText('Axillary nerve')
});

test('MCQ composer hides the back, keeps explanation and shows small note before grading; long prompts stay within viewport',async({page})=>{
 await open(page);await make(page,'deck','Long MCQ');await page.locator('[data-action="write-cards"]').click();
 const row=page.locator('.bulk-card');await row.locator('[data-field="type"]').selectOption('mcq');await expect(row.locator('[data-field="back"]')).toBeHidden();await expect(row.locator('[data-field="explanation"]')).toBeVisible();
 const long='VeryLongQuestionWithoutSpaces'.repeat(80);await row.locator('[data-field="front"]').fill(long);await row.locator('[data-field="options"]').fill('A\nB\nC\nD\nE\nF');await row.locator('[data-field="correctNumbers"]').fill('2, 6');await row.locator('[data-field="explanation"]').fill('Full explanation');await row.locator('[data-field="note"]').fill('Small context');
 await row.locator('[data-action="bulk-detail"]').click();await expect(page.locator('#backEditor,[data-media-file="back"]')).toHaveCount(0);await expect(page.locator('#explanation')).toHaveValue('Full explanation');await save(page);
 const title=page.locator('.card-prompt-preview');await expect(title).toHaveText(long);await expect(title).toHaveCSS('text-overflow','ellipsis');await expect(title).toHaveCSS('white-space','nowrap');expect(await title.evaluate(el=>el.scrollWidth>el.clientWidth)).toBeTruthy();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await page.setViewportSize({width:390,height:844});await expect(title).toHaveCSS('white-space','nowrap');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));
 const note=page.locator('.question .study-card-note');await expect(note).toHaveText('Small context');await expect(note).toHaveCSS('font-size','12px');expect(await page.evaluate(()=>!!(document.querySelector('.study-card-note').compareDocumentPosition(document.querySelector('.prompt'))&Node.DOCUMENT_POSITION_FOLLOWING))).toBeTruthy();await expect(page.locator('.answer')).toHaveCount(0);
 await page.locator('[data-action="study-choice"][data-index="1"]').click();await page.locator('[data-action="study-choice"][data-index="5"]').click();await expect(page.locator('.answer')).toContainText('Full explanation');await expect(note).toHaveText('Small context')
});


test('tab blur and visibility resume preserve unsaved workshop and restore usable controls',async({page})=>{
 await open(page);await make(page,'deck','Unsaved resume');
 await page.locator('#workDescription').fill('Keep this draft');
 await page.locator('[data-action="work-copy"]').first().click();
 await expect(page.locator('.shelf-panel')).toBeVisible();
 await page.evaluate(()=>{window.dispatchEvent(new Event('blur'));Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
 await expect(page.locator('#workName')).toHaveValue('Unsaved resume');
 await expect(page.locator('#workDescription')).toHaveValue('Keep this draft');
 await page.locator('[data-action="work-copy"]').first().click();
 await expect(page.locator('.shelf-panel')).toHaveCount(0);
 await page.locator('[data-action="work-copy"]').first().click();
 await expect(page.locator('.shelf-panel')).toBeVisible();
 await page.locator('[data-action="write-cards"]').click();
 await expect(page.locator('[data-action="bulk-detail"]').first()).toBeVisible();
});


// Deck editor: a card's choices keep their own notes and photos, and what is being written is never lost or misplaced (2026-12-23).
test('deck editor: choice notes and photos stay with their choice through delete, insert and reorder',async({page})=>{
 await page.setViewportSize({width:1280,height:900});await open(page);await make(page,'deck','Choice pairs');await page.locator('[data-action="attach-file"]').click();
 const pic='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
 await page.locator('#workFile').setInputFiles({name:'a.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{type:'mcq',front:'Q',options:['A','B','C','D'],correctIndices:[1],optionNotes:['nA','nB','nC','nD'],optionMedia:[[],[],[pic],[]]}]))});
 await expect(page.locator('.cardrow')).toHaveCount(1);await page.locator('[data-action="attach-file"]').click();
 const look=async want=>{await page.locator('.cardrow [data-action="edit-card"]').click();await expect(page.locator('#modal .qchoice').first()).toBeVisible();expect(await page.locator('#modal .qchoice').evaluateAll(l=>l.map(r=>r.querySelector('.qc-text').value+':'+r.querySelector('.qc-note').value+(r.querySelector('img')?'+pic':'')+(r.classList.contains('is-correct')?'✓':'')))).toEqual(want);await page.locator('#modal .modal-close').click();await expect(page.locator('#modal')).not.toBeVisible()};
 await look(['A:nA','B:nB✓','C:nC+pic','D:nD']);
 for(const detail of [false,true]){
  const put=async change=>{await page.locator('[data-action="write-cards"]').click();await page.locator('[data-action="compose-mode"][data-value="edit"]').click();if(detail)await page.locator('[data-action="bulk-detail"]').click();await expect(page.locator('.cr-row')).toHaveCount(4);await change(page.locator('.cr-row'));if(detail)await page.locator('[data-action="save-card"]').click();await page.locator('[data-action="bulk-save"]').click();await expect(page.locator('#toast')).toContainText('카드를 고쳤어요 · ‘덱 만들기’를 눌러야');await expect(page.locator('#inlineComposer')).toHaveCount(0)};
  const undo=async()=>{await page.locator('[data-action="work-undo"]').click();await look(['A:nA','B:nB✓','C:nC+pic','D:nD'])};
  await put(async r=>{await r.nth(0).locator('[data-cr-remove]').click();await expect(r).toHaveCount(3)});await look(['B:nB✓','C:nC+pic','D:nD']);await undo();
  await put(async r=>{await r.nth(1).locator('[data-cr-insert]').click();await page.keyboard.type('new')});await look(['A:nA','B:nB✓','new:','C:nC+pic','D:nD']);await undo();
  await put(async r=>{await page.waitForTimeout(900); /* the page is still gliding to the opened panel */await r.nth(1).evaluate(e=>e.scrollIntoView({block:'center'}));await page.waitForTimeout(200);const g=await r.nth(0).locator('[data-cr-grip]').boundingBox(),t=await r.nth(2).boundingBox();await page.mouse.move(g.x+g.width/2,g.y+g.height/2);await page.mouse.down();await page.mouse.move(g.x+5,t.y+t.height-4,{steps:8});await page.mouse.up()});await look(['B:nB✓','C:nC+pic','A:nA','D:nD']);await undo();
 }
});
test('deck editor: an untouched draft is dropped, a changed one asks when the deck changed elsewhere',async({page})=>{
 await open(page);await make(page,'deck','Waiting draft');await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page,{manual:true});
 const openDeck=()=>press(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]')),away=async()=>{await page.waitForTimeout(300);await page.reload();await expect(page.locator('.home-heading')).toBeVisible()};
 const elsewhere=async note=>{await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await act(page,'study-edit');await page.locator('#quick-note').fill(note);await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await page.locator('[data-nav="home"]').click();await expect(page.locator('.home-heading')).toBeVisible()};
 await openDeck();await expect(page.locator('#workName')).toBeVisible();await away();await elsewhere('T1');await openDeck();await expect(page.locator('.cardrow')).toContainText('T1');
 await openInfo(page);await page.locator('#workDescription').fill('mine');await away();await elsewhere('T2');await openDeck();await expect(page.locator('#modalTitle')).toHaveText('이 덱이 다른 곳에서 바뀌었어요');
 await page.locator('#modalDiscard').click();await openInfo(page);await expect(page.locator('#workDescription')).toHaveValue('mine');await page.locator('[data-action="work-commit"]').click();await expect(page.locator('#modalTitle')).toHaveText('이 덱이 다른 곳에서 바뀌었어요');await page.locator('#modal .modal-cancel').click();await expect(page.locator('#workDescription')).toHaveValue('mine');
 await page.locator('[data-action="work-commit"]').click();await page.locator('#modalOK').click();await openInfo(page);await expect(page.locator('#workDescription')).toHaveValue('');await expect(page.locator('.cardrow')).toContainText('T2');
});
test('a new deck cut off by a reload: told once, first in the 새 덱 menu with the text of the one-card editor, never overwritten, ✕ asks (2026-12-23)',async({page})=>{
 const toast=page.locator('#toast'),line=page.locator('.deck-menu .draft-line'),again=async()=>{await page.waitForTimeout(600);await page.reload();await expect(page.locator('.home-heading')).toBeVisible()},menu=async()=>{await page.waitForTimeout(400);await page.locator('#newDeck').click();await expect(page.locator('.deck-menu')).toBeVisible()};
 await open(page);await menu();await expect(line).toHaveCount(0);await page.locator('.deck-menu [data-action="direct-create"]').click();await expect(page.locator('#workName')).toBeVisible();await again();await expect(toast).toBeHidden();await menu();await expect(line).toHaveCount(0);await page.keyboard.press('Escape');await expect(page.locator('.deck-menu')).toHaveCount(0);
 await make(page,'deck','Cut off');await startEditor(page);await page.locator('#frontEditor').fill('Half written');await again();
 await expect(toast).toContainText('쓰던 새 덱이 남아 있어요');await toast.locator('button').click();await expect(page.locator('#workName')).toHaveValue('Cut off');await expect(page.locator('.bulk-card [data-field="front"]')).toHaveValue('Half written');
 await again();await expect(toast).toBeHidden();await make(page,'deck','Second');await again();
 await menu();await expect(line.first()).toContainText('‘Second’ 이어서 · 카드 0장');await expect(line.nth(1)).toBeHidden();await page.locator('.draft-others').click();await expect(line.nth(1)).toContainText('‘Cut off’ 이어서 · 카드 1장');
 await line.first().locator('[data-action="draft-drop"]').click();await expect(page.locator('#modalTitle')).toHaveText('‘Second’ 버리기');await page.locator('#modal .modal-cancel').click();await expect(page.locator('#modal')).not.toBeVisible();
 await menu();await expect(line).toHaveCount(2);await line.first().locator('[data-action="draft-drop"]').click();await page.locator('#modalOK').click();await expect(toast).toContainText('버렸어요');
 await again();await menu();await expect(line).toHaveCount(1);await line.locator('[data-action="draft-resume"]').click();await page.locator('.bulk-card [data-field="back"]').fill('Done');await page.locator('[data-action="bulk-save"]').click();await expect(page.locator('.cardrow')).toHaveCount(1);await finishDeck(page);await expect(page.locator('.decktile')).toHaveCount(1);await menu();await expect(line).toHaveCount(0)
});
test('a saved deck with an unsaved edit says 저장 안 됨 on 홈 and tells when it is opened again (2026-12-23)',async({page})=>{
 const info=async()=>{const b=page.locator('.work-info[aria-expanded="false"]');if(await b.count())await b.click()}; // 설명 sits in the folded deck info
 await open(page);await make(page,'deck','Marked');await startEditor(page);await page.locator('#frontEditor').fill('Q');await page.locator('#backEditor').fill('A');await save(page);await finishDeck(page);
 const mark=page.locator('.decktile .deck-unsaved'),toast=page.locator('#toast'),openDeck=async()=>{await page.waitForTimeout(400);await press(page.locator('.decktile [data-action="open-deck"]'));await expect(page.locator('#workName')).toBeVisible()},again=async()=>{await page.waitForTimeout(500);await page.reload();await expect(page.locator('.home-heading')).toBeVisible()};
 await openDeck();await again();await expect(mark).toHaveCount(0);await openDeck();await info();await page.locator('#workDescription').fill('mine');await again();await expect(mark).toContainText('저장 안 됨');await expect(toast).toBeHidden();
 await openDeck();await expect(toast).toContainText('저장 안 한 내용을 이어서 열었어요');await info();await expect(page.locator('#workDescription')).toHaveValue('mine');await finishDeck(page);await expect(mark).toHaveCount(0);
 await openDeck();await info();await page.locator('#workDescription').fill('other');await page.locator('.workshop-head [data-action="home"]').click();await page.locator('#modalDiscard').click();await expect(page.locator('.home-heading')).toBeVisible();await expect(mark).toHaveCount(0)
});
test('deck editor: saving takes the cards being written along, or says which one is not ready; deletes can be undone',async({page})=>{
 await open(page);await make(page,'deck','Written');await page.locator('[data-action="write-cards"]').click();const f=(r,k)=>page.locator('[data-row="'+r+'"][data-field="'+k+'"]'),toast=page.locator('#toast');
 await f(0,'back').fill('A1');await page.locator('[data-action="bulk-save"]').click();await expect(toast).toContainText('1번 카드: 문제를 입력하거나 사진을 넣어 주세요.');await expect(f(0,'front')).toBeFocused();await f(0,'front').fill('Q1');
 await page.locator('[data-action="bulk-add"]').click();await f(1,'front').fill('Q2');await page.locator('.workshop-head [data-action="home"]').click();await page.locator('#modalOK').click();await expect(toast).toContainText('2번 카드에 정답이 없어요.');await expect(f(1,'back')).toBeFocused();
 // a script click leaves the caret in the first row: its late change must not land in the row that moves up
 await f(1,'back').fill('A2');await f(0,'back').fill('A1 again');await page.locator('[data-action="bulk-remove"]').first().evaluate(e=>e.click());await expect(page.locator('.bulk-card')).toHaveCount(1);await expect(f(0,'back')).toHaveValue('A2');await toast.locator('button').click();await expect(page.locator('.bulk-card')).toHaveCount(2);await expect(f(0,'back')).toHaveValue('A1 again');
 await page.locator('.workshop-head [data-action="home"]').click();await page.locator('#modalOK').click();await expect(page.locator('.decktile')).toHaveCount(1);await press(page.locator('.decktile [data-action="open-deck"]'));await expect(page.locator('.cardrow')).toHaveCount(2);await expect(page.locator('.cardrow').first()).toContainText('A1 again');await expect(page.locator('.cardrow').nth(1)).toContainText('A2');
 await page.locator('.cardrow [data-action="delete"]').first().click();await expect(page.locator('#modalTitle')).toHaveText('카드 1장을 삭제할까요?');await page.locator('#modalOK').click();await expect(page.locator('.cardrow')).toHaveCount(1);await expect(toast).toContainText('카드 1장을 지웠어요');await toast.locator('button').click();await expect(page.locator('.cardrow')).toHaveCount(2);
});
test('card window: each error sits on its own box, a cloze without blanks says so, and it opens at the top',async({page})=>{
 await open(page);await make(page,'deck','Errors');await page.locator('[data-action="attach-file"]').click();await page.locator('#workFile').setInputFiles({name:'a.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{type:'cloze',front:'the {{liver}} cell',explanation:'long '.repeat(400)},{type:'text',front:'Q',back:'A'}]))});await expect(page.locator('.cardrow')).toHaveCount(2);
 const edit=i=>page.locator('.cardrow').nth(i).locator('[data-action="edit-card"]').click(),ok=page.locator('#modalOK');
 await edit(0);await page.locator('#modal .cz-blank').click();await ok.click();await expect(page.locator('#modal .cz-need')).toBeVisible();await expect(page.locator('#modal .cz-need')).toContainText('빈칸을 하나 이상 만들어 주세요');await expect(page.locator('#quick-front-editor')).toBeFocused();
 await page.locator('#modal').evaluate(e=>e.scrollTop=9999);await page.locator('#modal .modal-close').click();await page.locator('#modal .leave-go').click();await expect(page.locator('#modal')).not.toBeVisible();
 await edit(1);expect(await page.locator('#modal').evaluate(e=>e.scrollTop)).toBe(0);await page.locator('#quick-back').fill('');await ok.click();await expect(page.locator('#quick-back')).toBeFocused();
 await page.locator('#quick-back').fill('A');await page.locator('#quick-front').fill('');await ok.click();await expect(page.locator('#quick-front')).toBeFocused();expect(await page.locator('#quick-front').evaluate(e=>e.validationMessage)).toBe('문제를 입력하거나 사진을 넣어 주세요.');
});

test('opening an unchanged bulk editor does not block saving a deck',async({page})=>{
 await open(page);await make(page,'deck','Bulk draft check');await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page);
 await press(page.locator('[data-action="open-deck"]'));await page.locator('[data-action="write-cards"]').click();await page.locator('[data-action="compose-mode"][data-value="edit"]').click();await page.locator('[data-action="bulk-back"]').click();
 await expect(page.locator('#inlineComposer')).toHaveCount(0);await expect(page.locator('[data-action="work-bulk-resume"]')).toHaveCount(0);
 await page.locator('[data-action="write-cards"]').click();await page.locator('[data-action="bulk-back"]').click();await expect(page.locator('#inlineComposer')).toHaveCount(0);await expect(page.locator('[data-action="work-bulk-resume"]')).toHaveCount(0);
 await page.locator('[data-action="write-cards"]').click();await page.locator('[data-action="compose-mode"][data-value="edit"]').click();await page.locator('[data-field="note"]').first().fill('Real edit');await page.locator('[data-action="bulk-back"]').click();await page.locator('#modalOK').click();await expect(page.locator('#inlineComposer')).toHaveCount(0);await expect(page.locator('[data-action="work-bulk-resume"]')).toHaveCount(0);
 await finishDeck(page);
});

test('phone list layout is shorter than grid, with thin progress and accessible hidden counts',async({page})=>{
 await open(page);await make(page,'deck','Compact phone deck');await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page);
 await page.setViewportSize({width:390,height:844});
 const tile=page.locator('.decktile').first(),bar=tile.locator('.compact-progress'),count=tile.locator('.study-main small').first();
 await page.locator('[data-action="layout"][data-value="grid"]').click();await expect(page.locator('[data-action="layout"][data-value="grid"]')).toHaveClass(/selected/);await expect(count).toBeVisible();
 let gridHeight=0;await expect.poll(async()=>{const box=await tile.boundingBox();gridHeight=box?.height||0;return gridHeight}).toBeGreaterThan(0);
 await page.locator('[data-action="layout"][data-value="list"]').click();await expect(page.locator('.deckgrid')).toHaveClass(/library-list/);await expect(count).toBeHidden();await page.waitForTimeout(450);let listHeight=0;await expect.poll(async()=>{listHeight=(await tile.boundingBox())?.height||0;return listHeight}).toBeGreaterThan(0);await tile.locator('.compact-progress').click();await expect(tile).toHaveClass(/study-open/);await expect(count).toBeVisible(); // list rows keep ▶ 학습 · 오답 복습 in a drawer under the row (tap the row, 2026-12-19); the not-yet-studied count stays beside ▶ 학습
await expect(bar).toHaveCSS('height','16px');await expect(tile.locator('.deck-title-group .deck-total')).toBeVisible();await expect(tile.locator('.deck-total')).toHaveText('0 / 1');await expect(tile.locator('.study-main')).toHaveAttribute('aria-label',/1장/);
 expect(listHeight).toBeLessThan(gridHeight-5);
 await page.setViewportSize({width:320,height:568});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await go(tile.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toContainText('Question')
});

test('monochrome design (2026-12-20) uses quiet rounded controls and keeps mobile list and dark mode intact',async({page})=>{
 await open(page);await page.locator('#theme').evaluate(el=>{if(el.getAttribute('aria-checked')==='true')el.click()});
 await expect(page.locator('html')).toHaveAttribute('data-theme','light');
 await expect(page.locator('header')).toHaveCSS('background-color','rgb(255, 255, 255)');
 await expect(page.locator('#newDeck')).toHaveCSS('background-color','rgb(255, 255, 255)');await expect(page.locator('#newDeck')).toHaveClass(/create-folder/);
 await expect(page.locator('#newDeck')).toHaveCSS('border-radius','12px');
 await make(page,'deck','Playful deck');await expect(page.locator('.work-meta')).toHaveCSS('border-radius','16px');await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page);
 await expect(page.locator('.decktile')).toHaveCSS('border-radius','20px');
 await page.setViewportSize({width:390,height:844});await page.locator('[data-action="layout"][data-value="list"]').click();await expect(page.locator('.decktile .compact-progress')).toHaveCSS('height','16px');await page.locator('.decktile .compact-progress').first().click();await expect(page.locator('.decktile.study-open .study-drawer .study-main small').first()).toBeVisible(); /* list rows: the study buttons sit in a drawer under the tapped row (2026-12-19) */
 await page.locator('#theme').click();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');await expect(page.locator('header')).toHaveCSS('background-color','rgb(26, 26, 28)');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toContainText('Question')
});

test('startup displays loading instead of an empty library until the app is ready',async({page})=>{
 let release;const gate=new Promise(resolve=>{release=resolve});
 await page.route('**/v2/app.mjs*',async route=>{await gate;await route.continue()});
 try{await page.goto(url,{waitUntil:'commit'});await expect(page.locator('#main')).toHaveAttribute('aria-busy','true');await expect(page.locator('.boot-state')).toContainText('학습 자료를 불러오는 중');await expect(page.locator('.home-stats,.decktile,.deckgrid')).toHaveCount(0);await expect(page.locator('#globalSearch')).toBeDisabled()}finally{release()}
 await expect(page.locator('#main h1')).toHaveText('홈');await expect(page.locator('#main')).not.toHaveAttribute('aria-busy','true');await expect(page.locator('#globalSearch')).toBeEnabled()
});
test('changing an already graded single answer updates the same attempt',async({page})=>{
 await open(page);await make(page,'deck','Editable answers');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('Pick B');await page.locator('#choices').fill('A\nB\nC');await page.locator('#correctChoice').fill('2');await save(page);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));const choice=i=>page.locator('[data-action="study-choice"][data-index="'+i+'"]');
 await expect(page.locator('.study-nav button:not(.study-key)')).toHaveCount(1);await expect(page.locator('.study-middle [data-action="study-reveal"]')).toBeVisible();await expect(page.locator('[data-action="study-prev"]')).toHaveAttribute('aria-label',/^이전 카드/);await expect(page.locator('[data-action="study-skip"]')).toHaveAttribute('aria-label',/건너뛰기/);await expect(page.locator('[data-action="study-skip"]')).not.toHaveClass(/primary/);await expect(page.locator('[data-action="study-next"]')).toHaveCount(0);await choice(0).click();await expect(page.locator('.study-feedback')).toContainText('오답입니다');await expect(page.locator('.study-arrow [data-action="study-next"]')).toHaveAttribute('aria-label',/다음 카드/);await expect(page.locator('.study-middle [data-action="study-rate"]')).toHaveCount(2);await expect(page.locator('[data-action="study-skip"]')).toHaveCount(0);await expect(page.locator('.study-dock > [data-action="study-next"]')).toHaveCount(0);await expect(choice(1)).toBeEnabled();await choice(1).click();await expect(page.locator('.study-feedback')).toContainText('정답입니다');await expect(choice(1)).toHaveAttribute('aria-pressed','true');await choice(2).click();await expect(page.locator('.study-feedback')).toContainText('오답입니다');await page.locator('[data-action="study-next"]').click();await expect(page.locator('.summary-ring')).toContainText('0%');await page.locator('[data-action="study-exit"]').click();await expect(page.locator('.home-heading h1')).toHaveText('홈');await expect(page.locator('.home-stats')).toHaveCount(0); // no stats line on 홈 (2026-12-20)
});

test('phone list drag preserves title spacing, compact children and row geometry',async({page})=>{
 await open(page);for(const name of ['First mobile deck','Second mobile deck','Third mobile deck']){await make(page,'deck',name);await page.locator('#workDescription').fill('A longer description to check the compact mobile list');await startEditor(page);await page.locator('#frontEditor').fill(name);await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page)}
 await page.setViewportSize({width:390,height:844});await page.locator('[data-action="layout"][data-value="list"]').click();await expect(page.locator('.deckgrid')).toHaveClass(/library-list/);
 const first=page.locator('.deckgrid .decktile').first(),last=page.locator('.deckgrid .decktile').last();await first.scrollIntoViewIfNeeded();
 const handle=first.locator('.progress-track');
 const r=await first.boundingBox(),h=await handle.boundingBox();const sourceAreas=await first.evaluate(el=>getComputedStyle(el).gridTemplateAreas);
 await page.mouse.move(h.x+h.width/2,h.y+h.height/2);await page.mouse.down();await page.mouse.move(h.x+h.width/2+12,h.y+h.height/2+24,{steps:5});
 const ghost=page.locator('.drag-ghost');await expect(ghost).toBeVisible();await expect(ghost.locator('.deck-title-group h3')).toHaveText('First mobile deck');await expect(ghost.locator('.deck-total')).toHaveText('0 / 1');await expect(ghost.locator('.studybuttons small').first()).toBeHidden();await expect(ghost.locator('.compact-progress')).toHaveCSS('height','16px');await expect(ghost).toHaveCSS('grid-template-areas',sourceAreas);
 const g=await ghost.boundingBox();expect(Math.abs(g.width-r.width)).toBeLessThan(2);expect(Math.abs(g.height-r.height)).toBeLessThan(2);expect(g.x).toBeGreaterThanOrEqual(-1);expect(g.x+g.width).toBeLessThanOrEqual(391);
 const z=await last.boundingBox();await page.mouse.move(z.x+z.width/2,Math.min(z.y+z.height*.75,820),{steps:15});await page.mouse.up();await expect(page.locator('.drag-layout,.drag-ghost')).toHaveCount(0);
});

test('mobile drawer follows visual viewport and exposes both sync directions directly',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);await page.locator('#menu').click();await expect(page.locator('#sidebar')).toBeVisible();await expect(page.locator('#syncPush')).toBeVisible();await expect(page.locator('#syncPull')).toBeVisible();await expect(page.locator('#syncPush')).toBeDisabled();await expect(page.locator('#syncPull')).toBeDisabled();await expect(page.locator('#sync')).toHaveCount(0);
 for(const height of [720,540,844]){await page.setViewportSize({width:390,height});await expect.poll(()=>page.locator('#sidebar').evaluate(el=>Math.abs(el.getBoundingClientRect().bottom-(visualViewport.offsetTop+visualViewport.height)))).toBeLessThan(2);await expect(page.locator('#sidebarShade')).toBeVisible()}
 await page.locator('#syncPull').scrollIntoViewIfNeeded();const b=await page.locator('#syncPull').boundingBox();expect(b.y+b.height).toBeLessThanOrEqual(845);await page.locator('#menu').click();await expect(page.locator('#sidebarShade')).not.toBeVisible()
});

test('library sort gives a quick staggered entrance without delaying ordering or reduced motion',async({page})=>{
 await page.addInitScript(()=>{window.sortMotion=[];const original=Element.prototype.animate;Element.prototype.animate=function(frames,options){if(options?.id==='library-sort')window.sortMotion.push({kind:this.dataset.itemKind,delay:options.delay,duration:options.duration,frames});return original.call(this,frames,options)}});
 await page.emulateMedia({reducedMotion:'no-preference'});await open(page);for(const n of ['Zulu','Alpha','Bravo']){await make(page,'deck',n);await startEditor(page);await page.locator('#frontEditor').fill(n);await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page)}
 await page.locator('[data-action="sort-library"][data-value="name"]').click();await expect(page.locator('.decktile h3')).toHaveText(['Alpha','Bravo','Zulu']);await expect.poll(()=>page.evaluate(()=>window.sortMotion.length)).toBeGreaterThanOrEqual(2);
 const motion=await page.evaluate(()=>window.sortMotion);expect(motion[0].delay).toBe(0);expect(motion[1].delay).toBe(8);expect(motion.every(x=>x.duration+x.delay<=274&&x.frames[0].opacity===1&&x.frames[0].transform!==x.frames[1].transform)).toBeTruthy();
 await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>window.sortMotion=[]);await page.locator('[data-action="sort-library"][data-value="latest"]').click();await expect(page.locator('.decktile h3')).toHaveText(['Bravo','Alpha','Zulu']);expect(await page.evaluate(()=>window.sortMotion.length)).toBe(0);
});

test('selected decks move into one new folder without copying cards',async({page})=>{
 await open(page);for(const name of ['Group A','Group B','Keep C']){await make(page,'deck',name);await startEditor(page);await page.locator('#frontEditor').fill(name);await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page)}
 const group=page.locator('[data-action="home-group-folder"]');await expect(group).toHaveCount(0);await page.locator('[data-action="select-mode"]').click();await expect(page.locator('.selectionbar [data-action="bulk-move"] + [data-action="home-group-folder"]')).toBeVisible();await expect(group).toBeDisabled();
 await page.locator('.decktile').filter({hasText:'Group A'}).locator('input[data-select="deck"]').check();await page.locator('.decktile').filter({hasText:'Group B'}).locator('input[data-select="deck"]').check();await expect(group).toBeEnabled();await group.click();await page.locator('#groupFolderName').fill('Grouped decks');await page.locator('#modalOK').click();
 await expect(page.locator('.foldertile h3')).toHaveText('Grouped decks');await expect(page.locator('.decktile h3')).toHaveText('Keep C');await expect(page.locator('.home-stats')).toHaveCount(0);await page.locator('.foldertile .folder-open').click();await expect(page.locator('.home-stats')).toHaveText('덱 2개 · 카드 2장 · 0장 학습');await expect(page.locator('.decktile h3')).toHaveText(['Group A','Group B']);await expect(page.locator('.deck-total')).toHaveText(['0 / 1','0 / 1']);await page.reload();await expect(page.locator('.foldertile h3')).toHaveText('Grouped decks');
});

test('grading mode is a direct two-option switch and persists per deck on mobile',async({page})=>{
 await open(page);await make(page,'deck','Grading switch',{grading:null});await page.setViewportSize({width:390,height:844});
 const batch=page.locator('[data-pref="gradingMode"][value="batch"]'),individual=page.locator('[data-pref="gradingMode"][value="individual"]');
 await expect(page.locator('.grading-segment')).toHaveCSS('border-radius','999px');await expect(page.locator('.grading-segment-option span').first()).toHaveCSS('border-radius','999px');await expect(individual).toBeChecked();await expect(batch).not.toBeChecked();await batch.check();await expect(batch).toBeChecked();await expect(individual).not.toBeChecked();await individual.check();await expect(individual).toBeChecked();await expect(batch).not.toBeChecked();await batch.check();await expect(batch).toBeChecked();await individual.check();await expect(individual).toBeChecked();await batch.check();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page);await page.reload();await page.locator('.decktile .tile-more').click();await page.locator('.tile-pop [data-action="open-deck"]').click();await expect(page.locator('.work-info')).toContainText('시험 모드');await openInfo(page);await expect(batch).toBeChecked();
});

test('unrated decks keep start label and title and description edit inline',async({page})=>{await open(page);await make(page,'deck','Inline original');await page.locator('#workDescription').fill('Old description');await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page);const tile=page.locator('.decktile:not([data-recent])'),start=tile.locator('[data-mode="continue"]');await expect(start).toContainText('학습');await expect(start).toContainText('1장');await start.click();await page.locator('[data-action="study-exit"]').click();await expect(start).toContainText('학습');await expect(start).toContainText('1장');await tile.locator('[data-deck-field="name"]').dblclick();await page.locator('.deck-inline-input').fill('Renamed');await page.locator('.deck-inline-input').press('Enter');await expect(tile.locator('h3')).toHaveText('Renamed');await tile.locator('[data-deck-field="description"]').dblclick();await expect(page.locator('.deck-inline-input')).toHaveJSProperty('innerText','Old description');await page.locator('.deck-inline-input').fill('New description');await page.locator('.deck-inline-input').press('Enter');await page.locator('.deck-inline-input').press('Enter');await page.locator('.deck-inline-input').press('End');await page.locator('.deck-inline-input').pressSequentially('Second line');await expect(page.locator('.deck-inline-input')).toHaveJSProperty('innerText','New description\n\nSecond line');await page.locator('.deck-inline-input').press('Control+Enter');await expect(tile.locator('.deck-description')).toHaveJSProperty('textContent','New description\n\nSecond line');await tile.locator('[data-deck-field="description"]').dblclick();await expect(page.locator('.deck-inline-input')).toHaveJSProperty('innerText','New description\n\nSecond line');await page.locator('.deck-inline-input').press('Escape');await page.reload();await expect(tile.locator('h3')).toHaveText('Renamed');await expect(tile.locator('.deck-description')).toHaveJSProperty('textContent','New description\n\nSecond line')});

test('editing one deck title, then another: the first is saved and closed (2026-12-20)',async({page})=>{
 await open(page);const state={schema:2,folders:[],decks:[{id:'a',name:'Alpha',folderId:null,color:'none',description:''},{id:'b',name:'Beta',folderId:null,color:'none',description:''}],cards:[{id:'c1',deckId:'a',type:'basic',front:'Q',back:'A'},{id:'c2',deckId:'b',type:'basic',front:'Q',back:'A'}],ratings:{},events:[],trash:[],media:{},settings:{layout:'grid'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await navTo(page,'home');
 const title=n=>page.locator('.decktile').filter({hasText:n}).locator('[data-deck-field="name"]');
 await title('Alpha').click();await expect(page.locator('.deck-inline-input')).toHaveCount(1);await page.keyboard.press('ArrowRight'); /* (End does not move the caret on a Mac) */await page.keyboard.type(' one');
 await title('Beta').click();await expect(page.locator('.deck-inline-input')).toHaveCount(1);await expect(page.locator('.deck-inline-input')).toHaveText('Beta');
 await expect(page.locator('.decktile h3').filter({hasText:'Alpha one'})).toHaveCount(1);await page.keyboard.press('Escape');await expect(page.locator('.deck-inline-input')).toHaveCount(0);
});
test('study pencil edits the current card without leaving or duplicating it',async({page})=>{
 await open(page);await make(page,'deck','Quick edit');await startEditor(page);await page.locator('#frontEditor').fill('Old question');await page.locator('#backEditor').fill('Old answer');await save(page);await finishDeck(page);
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await act(page,'study-edit');await page.locator('#quick-front').fill('New question');await page.locator('#quick-back').fill('New answer');await page.locator('#modalOK').click();await expect(page.locator('.prompt')).toHaveText('New question');await expect(page.locator('.study-position')).toHaveText('1 / 1');await page.locator('[data-action="study-submit"]').click();await expect(page.locator('.prompt')).toHaveText('New answer');await page.locator('[data-action="study-exit"]').click();await expect(page.locator('.decktile:not([data-recent]) .deck-total')).toHaveText('0 / 1');await page.reload();await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('New question'); // answer seen but not rated: coming back shows the question again (2026-12-13)
});

test('study progress, inline shortcuts, manual reveal, split controls and restart',async({page})=>{
 await page.setViewportSize({width:1440,height:850});await open(page);await make(page,'deck','Split study');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('Choose B');await page.locator('#choices').fill('A\nB\nC');await page.locator('#correctChoice').fill('2');await save(page);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));const nav=page.locator('.study-nav'),middle=nav.locator('.study-middle'),stage=page.locator('.study-stage');await expect(nav.locator('button:not(.study-key)')).toHaveCount(1);await expect(page.locator('.active-study .study-arrow .nav-arrow')).toHaveCount(2);await expect(page.locator('.active-study .compact-progress')).toHaveText('');await expect(page.locator('.active-study .progress-legend,.shortcut-hints')).toHaveCount(0);await expect(page.locator('.study-arrow [data-key-action="previous"] kbd')).toBeVisible();await expect(middle.locator('[data-key-action="reveal"] kbd')).toBeVisible();await middle.locator('[data-action="study-reveal"]').click();
 await expect(page.locator('.choice.right')).toContainText('B');await expect(middle.locator('[data-action="study-rate"]')).toHaveCount(2);await expect(nav.locator('button:not(.study-key)')).toHaveCount(3);expect(await middle.locator('.dock-item').evaluateAll(e=>e.map(x=>x.dataset.dock).join())).toBe('retry,missed,known');await expect(page.locator('.study-feedback')).toHaveText('학습 결과를 선택하세요.');await expect(page.locator('.study-arrow [data-action="study-skip"]')).toBeVisible();await expect(page.locator('.active-study .compact-progress')).toHaveText('');
 await page.waitForTimeout(600); // let the grading glide finish before measuring the final layout
 const q=await page.locator('.study-question-body').boundingBox(),a=await page.locator('.question>.answer').boundingBox(),dock=await nav.boundingBox();expect(a.x).toBeGreaterThanOrEqual(q.x+q.width-1);expect(dock.y+dock.height).toBeLessThanOrEqual(851);
 await page.setViewportSize({width:390,height:844});await expect.poll(()=>page.locator('.question').evaluate(el=>{const q=el.querySelector('.study-question-body').getBoundingClientRect(),a=el.querySelector(':scope > .answer').getBoundingClientRect();return a.height?a.top-q.bottom:0})).toBeGreaterThanOrEqual(0); /* phone: a graded MCQ without an explanation shows no answer box (the coloured choices show the answer) */expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await middle.locator('[data-rating="missed"]').click();await expect(page.locator('.summary-view')).toBeVisible();await page.locator('[data-action="study-reset-restart"]').click();await page.locator('#modalOK').click();await expect(page.locator('.prompt')).toHaveText('Choose B');await expect(page.locator('.study-position')).toHaveText('1 / 1');await expect(page.locator('.answer')).toHaveCount(0);await expect(page.locator('.card-strip .cs-missed')).toHaveCount(0); // '초기화 후 재학습' clears the deck's checks
 await page.locator('[data-action="study-exit"]').click();await expect(page.locator('.decktile .progress-missed')).toHaveCount(0);await expect(page.locator(DECK+' .study-what[data-mode="continue"]')).toBeEnabled() // reset: nothing checked, 학습 available again
});

test('study shortcut chips are independently editable and persist without performing their action',async({page})=>{
 await page.setViewportSize({width:1440,height:850});await open(page);await make(page,'deck','Editable shortcuts');await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));
 const chip=action=>page.locator('.study-key[data-key-action="'+action+'"]');
 for(const action of ['previous','next','reveal']){
  const control=chip(action).locator('..');await expect(control).toHaveCSS('border-top-style','solid');expect(parseFloat(await control.evaluate(el=>getComputedStyle(el).borderTopWidth))).toBeGreaterThan(0);
  const bounds=await control.boundingBox(),keyBounds=await chip(action).boundingBox();expect(keyBounds.x).toBeGreaterThan(bounds.x);expect(keyBounds.x+keyBounds.width).toBeLessThan(bounds.x+bounds.width);expect(keyBounds.y).toBeGreaterThan(bounds.y);expect(keyBounds.y+keyBounds.height).toBeLessThan(bounds.y+bounds.height);
 }
 await expect(chip('previous')).toBeEnabled();await chip('previous').click();await page.keyboard.press('ShiftLeft');await expect(chip('previous').locator('kbd')).toHaveText('Shift');await expect(page.locator('.prompt')).toHaveText('Question');
 await page.keyboard.press('KeyS');await expect(page.locator('.study-star-control .star-on')).toHaveCount(1);await page.keyboard.press('KeyS');await expect(page.locator('.study-star-control .star-on')).toHaveCount(0); /* 즐겨찾기 is back on D (2026-12-19 밤) */
 await chip('reveal').click();await page.keyboard.press('KeyG');await expect(chip('reveal').locator('kbd')).toHaveText('G');await expect(page.locator('.prompt')).toHaveText('Question');
 await chip('reveal').click();await page.keyboard.press('KeyY');await expect(chip('reveal').locator('kbd')).toHaveText('Y');await expect(page.locator('.prompt')).toHaveText('Question');await page.keyboard.press('KeyY');await expect(page.locator('.prompt')).toHaveText('Answer');
 await page.locator('[data-action="study-exit"]').click();await navTo(page,'settings');await expect(page.locator('[data-key-action="previous"] kbd')).toHaveText('Shift');await expect(page.locator('[data-key-action="star"] kbd')).toHaveText('S');
});
test('library heading is the full clickable breadcrumb without a duplicate path',async({page})=>{
 await open(page);const title=page.locator('.home-heading h1'),crumb=title.locator('button:not(.path-back)');await expect(title).toHaveText('홈');await expect(crumb).toHaveCount(1);
 await make(page,'folder','Parent');await page.locator('.foldertile .folder-open').click();await expect(title).toHaveText('홈 › Parent');await make(page,'folder','Child');await page.locator('.foldertile .folder-open').click();await expect(title).toHaveText('홈 › Parent › Child');await expect(crumb).toHaveText(['홈','Parent','Child']);await expect(page.locator('.crumb')).toHaveCount(1);await expect(page.locator('.toolbar .crumb')).toHaveCount(0);await expect(crumb.last()).toHaveAttribute('aria-current','page');
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();await crumb.nth(1).click();await expect(title).toHaveText('홈 › Parent');await crumb.first().click();await expect(title).toHaveText('홈')

});

test('image MCQ keeps the photo left before grading; after grading the photo folds and the explanation sits beside the choices',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:1440,height:850});await open(page);await make(page,'deck','Photo study');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('Choose the correct structure');await page.locator('#choices').fill('A\nB\nC\nD\nE');await page.locator('#correctChoice').fill('2');await page.locator('#explanation').fill('Explanation for the correct choice');
 const photo=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=800;canvas.height=1200;const c=canvas.getContext('2d');c.fillStyle='#b4d5de';c.fillRect(0,0,800,1200);return canvas.toDataURL('image/png').split(',')[1]});
 await page.locator('[data-media-file="front"]').setInputFiles({name:'tall.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')});await expect(page.locator('.mediaarea img')).toHaveCount(1);await save(page);await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));
 const left=page.locator('.photo-mcq-media'),right=page.locator('.photo-mcq-options'),image=left.locator('img'),answer=right.locator('.answer');
 await expect(image).toBeVisible();await expect.poll(()=>image.evaluate(el=>el.complete&&el.naturalWidth>0)).toBeTruthy();await expect(right.locator('.choice')).toHaveCount(5);await expect(answer).toHaveCount(0);
 const l=await left.boundingBox(),r=await right.boundingBox(),img=await image.boundingBox(),last=await right.locator('.choice').last().boundingBox();expect(r.x).toBeGreaterThan(l.x+l.width-1);expect(img.height).toBeLessThanOrEqual(l.height+1);expect(last.y+last.height).toBeLessThanOrEqual(r.y+r.height+1);
 await page.locator('[data-action="study-reveal"]').click();const q=page.locator('.active-study>.study-stage>.question'),fold=q.locator('.photo-fold'),side=q.locator('>.answer'),choices=q.locator('.study-question-body .choice');
 await expect(side).toContainText('Explanation for the correct choice');await expect(fold).toHaveCount(1);await expect(fold).not.toHaveAttribute('open','');await expect(fold.locator('img')).toBeHidden();
 const c0=await choices.first().boundingBox(),sb=await side.boundingBox();expect(sb.x).toBeGreaterThan(c0.x+c0.width-1);expect(Math.abs(sb.y-c0.y)).toBeLessThan(200);const dock=await page.locator('.study-dock').boundingBox();expect(dock.y+dock.height).toBeLessThanOrEqual(851);
 const readSize=()=>q.locator('.prompt').evaluate(el=>getComputedStyle(el).fontSize);await expect.poll(async()=>{const a=await readSize();await page.waitForTimeout(250);return a===await readSize()}).toBe(true); /* the grading glide settles first (slow CI) */const size=await readSize();await fold.locator('summary').click();await expect(fold).toHaveAttribute('open','');await expect(fold.locator('img')).toBeVisible();await expect(q.locator('.prompt')).toHaveCSS('font-size',size);
 await page.locator('[data-action="study-choice"]').nth(0).click();await expect(q.locator('.photo-fold')).toHaveAttribute('open','');
 await page.setViewportSize({width:390,height:844});await expect(side).toBeVisible();await expect(choices.last()).toBeVisible();await page.waitForTimeout(200);const mc=await choices.last().boundingBox(),ms=await side.boundingBox();expect(ms.y).toBeGreaterThanOrEqual(mc.y+mc.height-1);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});

test('theme switch has centered icons and equal thumb insets in light and dark at all header sizes',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce',colorScheme:'light'});await open(page);
 const toggle=page.locator('#theme');
 const measure=()=>toggle.evaluate(el=>{
  const track=el.querySelector('.theme-track'),thumb=el.querySelector('.theme-thumb'),sun=el.querySelector('.theme-sun svg'),moon=el.querySelector('.theme-moon svg');
  const r=track.getBoundingClientRect(),t=thumb.getBoundingClientRect(),s=sun.getBoundingClientRect(),m=moon.getBoundingClientRect(),dark=document.documentElement.dataset.theme==='dark',active=dark?m:s;const sb=sun.getBBox(),mb=moon.getBBox();
  return {dark,sunCenter:[sb.x+sb.width/2,sb.y+sb.height/2],moonCenter:[mb.x+mb.width/2,mb.y+mb.height/2],left:t.left-r.left,right:r.right-t.right,top:t.top-r.top,bottom:r.bottom-t.bottom,dx:Math.abs((t.left+t.right-active.left-active.right)/2),dy:Math.abs((t.top+t.bottom-active.top-active.bottom)/2),sunWidth:s.width,moonWidth:m.width,trackWidth:r.width,trackColor:getComputedStyle(track).backgroundColor,thumbColor:getComputedStyle(thumb).backgroundColor}
 });
 for(const width of [1440,390,320]){
  await page.setViewportSize({width,height:850});
  if(await toggle.getAttribute('aria-checked')==='true')await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked','false');const light=await measure();
  await toggle.click();await expect(toggle).toHaveAttribute('aria-checked','true');const dark=await measure();
  for(const v of [light,dark]){expect(v.dx).toBeLessThan(.1);expect(v.dy).toBeLessThan(.1);for(const center of [v.sunCenter,v.moonCenter]){expect(center[0]).toBeCloseTo(12,1);expect(center[1]).toBeCloseTo(12,1)}expect(v.top).toBeCloseTo(4,0);expect(v.bottom).toBeCloseTo(4,0);expect(v.sunWidth).toBe(17);expect(v.moonWidth).toBe(17);expect(v.trackWidth).toBe(width===320?58:62)}
  expect(light.left).toBeCloseTo(width===320?2:3,0);expect(dark.right).toBeCloseTo(width===320?2:3,0);expect(light.right).toBeCloseTo(dark.left,0);expect(light.trackColor).toBe('rgb(241, 241, 239)');expect(dark.trackColor).toBe('rgb(36, 36, 39)');expect(light.thumbColor).toBe('rgb(255, 255, 255)');expect(dark.thumbColor).toBe('rgb(58, 58, 62)'); // monochrome 2026-12-20
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 }
});

test('study → 설정/휴지통 → 홈 brings the same card back; 홈 straight from study goes home',async({page})=>{
 await open(page);await make(page,'deck','Pause for settings');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('Pick two');await page.locator('#choices').fill('A\nB\nC');await page.locator('#correctChoice').fill('1, 2');await save(page);await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));
 const choice=page.locator('[data-action="study-choice"][data-index="0"]');await choice.click();await expect(choice).toHaveAttribute('aria-pressed','true');await expect(page.locator('.answer')).toHaveCount(0);
 await navTo(page,'settings');await expect(page.locator('#main h1')).toHaveText('설정');await navTo(page,'home');await expect(page.locator('.prompt')).toHaveText('Pick two');await expect(choice).toHaveAttribute('aria-pressed','true');await expect(page.locator('.answer')).toHaveCount(0);
 await navTo(page,'trash');await navTo(page,'settings');await page.locator('#brand').click();await expect(page.locator('.prompt')).toHaveText('Pick two');await expect(choice).toHaveAttribute('aria-pressed','true');
 await page.locator('[data-action="study-choice"][data-index="1"]').click();await expect(page.locator('.study-feedback')).toContainText('정답입니다');
 await page.locator('#brand').click();await expect(page.locator('.home-heading h1')).toHaveText('홈');await navTo(page,'settings');await navTo(page,'home');await expect(page.locator('.home-heading h1')).toHaveText('홈');
});

test('card edit has no shortcut (2026-12-19): the pencil still opens quick edit, D does nothing',async({page})=>{
 await page.setViewportSize({width:1440,height:850});await open(page);await make(page,'deck','Edit key');await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));
 await expect(page.locator('.study-edit-control [data-key-action="edit"]')).toHaveCount(0);await page.keyboard.press('d');await page.waitForTimeout(300);await expect(page.locator('#modal')).not.toBeVisible();
 await act(page,'study-edit');await expect(page.locator('#quick-front')).toHaveValue('Question');await page.locator('#modal .modal-close').click();
 await page.locator('[data-action="study-exit"]').click();await navTo(page,'settings');await expect(page.locator('[data-key-action="edit"]')).toHaveCount(0);await expect(page.locator('[data-key-action="remove"]')).toHaveCount(0)
});

test('quiz automatic advance follows its switch; 암기 완료 always moves on (no switch)',async({page})=>{
 await open(page);await make(page,'deck','Quiz auto');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('Pick B');await page.locator('#choices').fill('A\nB');await page.locator('#correctChoice').fill('2');await save(page);await finishDeck(page);
 await make(page,'deck','Card always');await startEditor(page);await page.locator('#frontEditor').fill('Front');await page.locator('#backEditor').fill('Back');await save(page);await finishDeck(page);
 await navTo(page,'settings');await expect(page.locator('[data-pref="autoCorrectCard"]')).toHaveCount(0);await page.locator('[data-pref="autoCorrectQuiz"]').setChecked(true);await navTo(page,'home');
 const study=name=>page.locator('.decktile').filter({has:page.getByRole('heading',{name,exact:true})}).locator('[data-action="study"][data-mode="continue"]');
 await go(study('Quiz auto'));await openOpts(page);await expect(page.locator('.study-options [data-pref="autoCorrectCard"]')).toHaveCount(0);await page.locator('[data-action="study-choice"][data-index="1"]').click();await expect(page.locator('.summary-view')).toBeVisible();await page.locator('[data-action="study-exit"]').click();
 await go(study('Card always'));await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await expect(page.locator('.summary-view')).toBeVisible();await page.locator('[data-action="study-exit"]').click();
 await navTo(page,'settings');await expect(page.locator('[data-pref="autoCorrectQuiz"]')).toBeChecked();
});

test('moving between 홈 · 즐겨찾기 · 휴지통 glides sideways in the menu direction',async({page})=>{
 await page.addInitScript(()=>{window.viewMotion=[];const original=Element.prototype.animate;Element.prototype.animate=function(frames,options){if((options?.id||'')==='menu-enter')window.viewMotion.push({frames,delay:options.delay,duration:options.duration});return original.call(this,frames,options)}});
 await page.emulateMedia({reducedMotion:'no-preference'});await open(page);
 const clear=()=>page.evaluate(()=>window.viewMotion=[]),motions=()=>page.evaluate(()=>window.viewMotion);
 await clear();await navTo(page,'favorites');await expect.poll(async()=>(await motions()).length).toBeGreaterThan(0);let m=await motions();expect(m[0].frames[0].transform).toBe('translateX(28px)');expect(m[0].frames[0].opacity).toBe(0);
 await clear();await navTo(page,'home');await expect.poll(async()=>(await motions()).length).toBeGreaterThan(0);m=await motions();expect(m[0].frames[0].transform).toBe('translateX(-28px)');
 await page.emulateMedia({reducedMotion:'reduce'});await clear();await navTo(page,'trash');await page.waitForTimeout(200);expect(await motions()).toEqual([]);
});
test('card navigation and deck entry and return animate briefly without replaying on reveal',async({page})=>{
 await page.addInitScript(()=>{window.viewMotion=[];const original=Element.prototype.animate;Element.prototype.animate=function(frames,options){if(/^(study-|library-enter|deck-enter)/.test(options?.id||''))window.viewMotion.push({id:options.id,frames,duration:options.duration,target:this.className});return original.call(this,frames,options)}});
 await page.emulateMedia({reducedMotion:'no-preference'});await open(page);await make(page,'deck','Animated deck');await page.locator('[data-action="write-cards"]').click();await page.locator('[data-row="0"][data-field="front"]').fill('First question');await page.locator('[data-row="0"][data-field="back"]').fill('First answer');await page.locator('[data-action="bulk-add"]').click();await page.locator('[data-row="1"][data-field="front"]').fill('Second question');await page.locator('[data-row="1"][data-field="back"]').fill('Second answer');await page.locator('[data-action="bulk-save"]').click();await finishDeck(page,{manual:true});
 const clear=()=>page.evaluate(()=>window.viewMotion=[]),motions=()=>page.evaluate(()=>window.viewMotion);
 await clear();await press(page.locator('[data-action="open-deck"]'));await expect(page.locator('#workName')).toHaveValue('Animated deck');expect((await motions()).some(m=>m.id==='deck-enter'&&m.duration<=220)).toBeTruthy();
 await clear();await page.locator('[data-action="home"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();expect((await motions()).some(m=>m.id==='library-enter')).toBeTruthy();
 await clear();await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('First question');expect((await motions()).some(m=>m.id==='study-enter'&&m.duration===260&&m.frames[0].transform.includes('scale(.965)'))).toBeTruthy();
 await clear();await page.locator('[data-action="study-skip"]').click();await expect(page.locator('.prompt')).toHaveText('Second question');const next=(await motions()).find(m=>m.id==='study-card-next');expect(next.frames[0].transform).toBe('perspective(1100px) translateX(26px) rotateY(-7deg)');expect(next.duration).toBeLessThanOrEqual(280);expect(next.target).toContain('question');
 await clear();await page.locator('[data-action="study-prev"]').click();await expect(page.locator('.prompt')).toHaveText('First question');expect((await motions()).find(m=>m.id==='study-card-previous').frames[0].transform).toBe('perspective(1100px) translateX(-26px) rotateY(7deg)');
 await clear();await page.locator('[data-action="study-submit"]').click();await expect(page.locator('.prompt')).toHaveText('First answer');expect((await motions()).some(m=>m.id.startsWith('study-card-'))).toBeFalsy();
 await page.emulateMedia({reducedMotion:'reduce'});await clear();await page.locator('[data-action="study-skip"]').click();await expect(page.locator('.prompt')).toHaveText('Second question');expect(await motions()).toEqual([]);await page.locator('[data-action="study-exit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();expect(await motions()).toEqual([])
});

test('folder entry and parent return slide the actual library contents in opposite directions',async({page})=>{
 await page.addInitScript(()=>{window.folderMotion=[];const original=Element.prototype.animate;Element.prototype.animate=function(frames,options){if(/^folder-/.test(options?.id||''))window.folderMotion.push({id:options.id,frames,duration:options.duration,target:this.className});return original.call(this,frames,options)}});
 await page.emulateMedia({reducedMotion:'no-preference'});await open(page);await make(page,'folder','Parent');await page.locator('.foldertile .folder-open').click();await make(page,'folder','Child');
 const clear=()=>page.evaluate(()=>window.folderMotion=[]),motions=()=>page.evaluate(()=>window.folderMotion);
 await clear();await page.locator('.foldertile .folder-open').click();await expect(page.locator('.heading-path button').last()).toHaveText('Child');
 let m=await motions();expect(m.some(x=>x.id==='folder-enter'&&x.target.includes('deckgrid')&&x.frames[0].transform==='translateX(min(16px, 2vw))'&&x.duration===200)).toBeTruthy();
 await clear();await page.locator('.heading-path button:not(.path-back)').nth(1).click();await expect(page.locator('.heading-path button').last()).toHaveText('Parent');m=await motions();expect(m.some(x=>x.id==='folder-exit'&&x.target.includes('foldergrid')&&x.frames[0].transform==='translateX(max(-16px, -2vw))')).toBeTruthy();
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();await clear();await page.locator('.heading-path button').first().click();await expect(page.locator('.heading-path')).toHaveText('홈');expect((await motions()).some(x=>x.id==='folder-exit'&&x.target.includes('deckgrid'))).toBeTruthy();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await page.locator('.foldertile .folder-open').click();await expect(page.locator('.heading-path button').last()).toHaveText('Parent');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();await page.locator('.heading-path button').first().click();await expect(page.locator('.heading-path')).toHaveText('홈');
 await page.emulateMedia({reducedMotion:'reduce'});await clear();await page.locator('.foldertile .folder-open').click();await expect(page.locator('.heading-path button').last()).toHaveText('Parent');expect(await motions()).toEqual([])
});

test('imported card changes prompt for linked decks with all selected and allow excluding another deck',async({page})=>{
 await open(page);await make(page,'deck','Original linked');await startEditor(page);await page.locator('#frontEditor').fill('Original question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page);
 await make(page,'deck','Imported linked');await page.locator('[data-action="work-copy"]').first().click();await page.locator('[data-action="shelf-deck"]').click();await page.locator('[data-copy-id]').check();await page.locator('[data-action="shelf-add"]').click();await finishDeck(page);
 const deck=name=>page.locator('.decktile').filter({has:page.getByRole('heading',{name,exact:true})});
 await press(deck('Imported linked').locator('[data-action="open-deck"]'));await page.locator('.cardrow [data-action="edit-card"]').click();await expect(page.locator('#cardShuffle')).toHaveCount(0);await page.locator('#quick-front').fill('Updated question');await page.locator('#modalOK').click();await expect(page.locator('#workName')).toBeVisible();await page.locator('[data-action="work-commit"]').click();await expect(page.locator('#modalTitle')).toHaveText('수정사항을 반영할 덱');await expect(page.locator('[data-linked-deck]')).toBeChecked();await page.locator('#modalOK').click();await expect(page.locator('.home-heading h1')).toBeVisible();
 await press(deck('Original linked').locator('[data-action="open-deck"]'));await expect(page.locator('.cardrow h3')).toHaveText('Updated question');await page.locator('.cardrow [data-action="edit-card"]').click();await page.locator('#quick-front').fill('Only original');await page.locator('#modalOK').click();await expect(page.locator('#workName')).toBeVisible();await page.locator('[data-action="work-commit"]').click();await expect(page.locator('[data-linked-deck]')).toBeChecked();await page.locator('[data-linked-deck]').uncheck();await page.locator('#modalOK').click();await expect(page.locator('.home-heading h1')).toBeVisible();
 await press(deck('Imported linked').locator('[data-action="open-deck"]'));await expect(page.locator('.cardrow h3')).toHaveText('Updated question');await page.locator('[data-action="home"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();
 await go(deck('Imported linked').locator('[data-action="study"][data-mode="continue"]'));await act(page,'study-edit');await page.locator('#quick-back').fill('Shared answer');await page.locator('#modalOK').click();await expect(page.locator('#modalTitle')).toHaveText('수정사항을 반영할 덱');await expect(page.locator('[data-linked-deck]')).toBeChecked();await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await page.locator('[data-action="study-exit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();
 await go(deck('Original linked').locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('Only original');await page.locator('[data-action="study-submit"]').click();await expect(page.locator('.prompt')).toHaveText('Shared answer')
});

test('MCQ editor has no per-card shuffle option',async({page})=>{await open(page);await make(page,'deck','Deck shuffle');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await expect(page.locator('#choices')).toBeVisible();await expect(page.locator('#cardShuffle')).toHaveCount(0);await expect(page.getByText('이 카드의 선지 섞기 허용')).toHaveCount(0)});

test('list descriptions keep line breaks, take an even slot (two lines when any deck needs two) and end in … past it; a cut-off one drops down on hover (desktop)',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:1440,height:850});await open(page);
 for(const [name,description] of [['No desc',''],['One line','One'],['Two lines','One\nTwo'],['Three lines','One\nTwo\nThree']]){
  await make(page,'deck',name);await page.locator('#workDescription').fill(description);await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await finishDeck(page);
 }
 await page.locator('[data-action="layout"][data-value="list"]').click();
 await expect(page.locator('.deckgrid')).toHaveClass(/library-list/);const rows=page.locator('.library-list .decktile');await expect(rows).toHaveCount(4);await expect(rows.locator('h3')).toHaveText(['No desc','One line','Two lines','Three lines']);
 for(const width of [1440,390]){await page.setViewportSize({width,height:850});await expect(rows).toHaveCount(4);const measure=()=>rows.evaluateAll(els=>Object.fromEntries(els.map(el=>[el.querySelector('h3').textContent,el.getBoundingClientRect().height])));await expect.poll(async()=>{const h=Object.values(await measure());return Math.max(...h)-Math.min(...h)}).toBeLessThan(1); /* rows settle after the resize */const heights=await measure();expect(Math.abs(heights['No desc']-heights['One line'])).toBeLessThan(1);expect(Math.abs(heights['One line']-heights['Two lines'])).toBeLessThan(1);expect(Math.abs(heights['Three lines']-heights['One line'])).toBeLessThan(1);expect(heights['No desc']).toBeLessThan(width>850?80:110);await expect(page.locator('.deckgrid.library-list')).toHaveClass(/desc-two/);const lines=await rows.filter({hasText:'Two lines'}).locator('.deck-description').evaluate(e=>e.getBoundingClientRect().height/parseFloat(getComputedStyle(e).lineHeight));if(width>850)expect(lines).toBeGreaterThan(1.8);else{expect(lines).toBeLessThan(1.3);const tt=await rows.filter({hasText:'Two lines'}).evaluate(r=>Math.abs(r.querySelector('h3').getBoundingClientRect().top+r.querySelector('h3').getBoundingClientRect().height/2-r.querySelector('.deck-description').getBoundingClientRect().top-r.querySelector('.deck-description').getBoundingClientRect().height/2));expect(tt).toBeLessThan(4)} /* phone: the description sits beside the title on one line (2026-12-12) */
  if(width>850){const d=rows.filter({hasText:'Three lines'}).locator('.deck-description');await expect(d).toHaveClass(/is-clamped/);await expect(rows.filter({hasText:'One line'}).locator('.deck-description')).not.toHaveClass(/is-clamped/);const pop=rows.filter({hasText:'Three lines'}).locator('.deck-desc-pop');await expect(pop).toBeHidden();await d.hover();await expect(pop).toBeVisible();await expect(pop).toContainText('Three')}} // one even, slim line for every row
});
test('menu cursor slides and selection mode animates only on entering and leaving',async({page})=>{
 await page.setViewportSize({width:1440,height:850});await page.addInitScript(()=>{window.uiMotion=[];const old=Element.prototype.animate;Element.prototype.animate=function(frames,options){if(/^(nav-cursor|selection-)/.test(options?.id||''))window.uiMotion.push(options.id);return old.call(this,frames,options)}});
 await page.emulateMedia({reducedMotion:'no-preference'});await open(page);await make(page,'folder','Selectable');
 const clear=()=>page.evaluate(()=>window.uiMotion=[]),motions=()=>page.evaluate(()=>window.uiMotion);
 await clear();await page.locator('[data-action="select-mode"]').click();await expect(page.locator('.selectionbar')).toBeVisible();expect(await motions()).toContain('selection-enter');expect(await motions()).toContain('selection-check');
 await clear();await page.locator('[data-select="folder"]').check();expect(await motions()).not.toContain('selection-enter');
 await clear();await page.locator('.selectionbar [data-action="select-mode"]').click();await expect(page.locator('.selectionbar')).toHaveCount(0);expect(await motions()).toContain('selection-list-exit');
 await clear();await navTo(page,'favorites');await expect(page.locator('#nav [aria-current="page"]')).toHaveAttribute('data-nav','favorites');expect(await motions()).toContain('nav-cursor-slide');
 await clear();await navTo(page,'settings');await expect(page.locator('#nav [aria-current="page"]')).toHaveAttribute('data-nav','settings');expect(await motions()).toContain('nav-cursor-slide');
 await page.emulateMedia({reducedMotion:'reduce'});await clear();await navTo(page,'home');await expect(page.locator('#nav [aria-current="page"]')).toHaveAttribute('data-nav','home');expect(await motions()).toEqual([])
});

test('a button pressed while its page still glides in is not lost, and 선택 slides the titles over instead of jumping (2026-12-23)',async({page})=>{
 await page.setViewportSize({width:1440,height:850});await page.emulateMedia({reducedMotion:'no-preference'});await open(page);await make(page,'folder','Glide folder');const row=page.locator('.foldertile h3').first();
 // held in the middle of the glide: the motion waits under the pointer, the button stays there, the click lands
 await navTo(page,'settings');await page.locator('[data-nav="home"]').evaluate(el=>el.click());
 const held=await page.evaluate(async()=>{while(!document.getAnimations().some(q=>q.id==='menu-enter'))await new Promise(requestAnimationFrame);await new Promise(r=>setTimeout(r,40));const b=document.querySelector('.toolbar [data-action="select-mode"]'),x=()=>b.getBoundingClientRect().left,a=x();b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,button:0}));const c=x();await new Promise(r=>setTimeout(r,80));const d=x();dispatchEvent(new PointerEvent('pointerup',{pointerId:1}));await new Promise(r=>setTimeout(r,450));return{jump:Math.abs(c-a),drift:Math.abs(d-c),left:document.getAnimations().filter(q=>q.id==='menu-enter').length}});
 expect(held.jump).toBeLessThan(3);expect(held.drift).toBeLessThan(3);expect(held.left).toBe(0);
 await page.locator('[data-action="layout"][data-value="list"]').click();await page.waitForTimeout(450);
 for(const _ of [1,2]){const x0=(await row.boundingBox()).x;
  const step=await page.evaluate(async()=>{const x=()=>document.querySelector('.foldertile h3').getBoundingClientRect().left,from=x();document.querySelector('.selectionbar [data-action="select-mode"],[data-action="select-mode"]').click();await new Promise(r=>setTimeout(r,0));const a=document.getAnimations().filter(q=>q.id==='selection-shift');a.forEach(q=>{q.pause();q.currentTime=0});const first=x();a.forEach(q=>q.play());return{n:a.length,first:Math.abs(first-from)}});
  expect(step.n).toBeGreaterThan(0);expect(step.first).toBeLessThan(2);await page.waitForTimeout(350);expect(Math.abs((await row.boundingBox()).x-x0)).toBeGreaterThan(10)}
 await expect(page.locator('.bar-leaving,.selectionbar')).toHaveCount(0);
});
test('sidebar indicator stays mounted and moves continuously even when interrupted',async({page})=>{
 await page.setViewportSize({width:1440,height:850});await page.emulateMedia({reducedMotion:'no-preference'});await open(page);
 const cursor=page.locator('#nav .nav-cursor'),home=page.locator('#nav [data-nav="home"]');
 const top=el=>el.evaluate(e=>e.getBoundingClientRect().top-e.closest('#nav').getBoundingClientRect().top);
 const start=await top(home);await cursor.evaluate(el=>{window.originalCursor=el;window.originalHome=document.querySelector('#nav [data-nav="home"]')});
 await page.locator('#nav [data-nav="favorites"]').click();await expect(page.locator('#nav [aria-current="page"]')).toHaveAttribute('data-nav','favorites'); // a direct click: this test reads the cursor mid-slide
 const dest=await top(page.locator('#nav [data-nav="favorites"]'));
 const samples=await cursor.evaluate(el=>{const a=el.getAnimations().find(a=>a.id==='nav-cursor-slide');a.pause();return [0,52.5,105,157.5,209.9].map(t=>{a.currentTime=t;return el.getBoundingClientRect().top-el.parentElement.getBoundingClientRect().top})});
 expect(samples[0]).toBeCloseTo(start,0);expect(samples[4]).toBeCloseTo(dest,0);for(let i=1;i<samples.length;i++)expect(samples[i]).toBeGreaterThan(samples[i-1]);
 const mid=await cursor.evaluate(el=>{const a=el.getAnimations().find(a=>a.id==='nav-cursor-slide');a.currentTime=105;return el.getBoundingClientRect().top-el.parentElement.getBoundingClientRect().top});
 await page.locator('#nav [data-nav="settings"]').click();await expect(page.locator('#nav [aria-current="page"]')).toHaveAttribute('data-nav','settings'); // a direct click: this test reads the cursor mid-slide
 const result=await cursor.evaluate(el=>{const a=el.getAnimations().find(a=>a.id==='nav-cursor-slide');a.pause();a.currentTime=0;const start=el.getBoundingClientRect().top-el.parentElement.getBoundingClientRect().top;a.finish();return {start,end:el.getBoundingClientRect().top-el.parentElement.getBoundingClientRect().top,same:el===window.originalCursor&&document.querySelector('#nav [data-nav="home"]')===window.originalHome}});
 expect(result.same).toBeTruthy();expect(result.start).toBeCloseTo(mid,0);expect(result.end).toBeCloseTo(await top(page.locator('#nav [data-nav="settings"]')),0);
 await page.emulateMedia({reducedMotion:'reduce'});await navTo(page,'home');await expect(home).toHaveAttribute('aria-current','page');expect(await top(cursor)).toBeCloseTo(start,0);expect(await cursor.evaluate(el=>el.getAnimations().length)).toBe(0)
});

test('study controls change both global advance actions and resume position appears beside deck name',async({page})=>{
 await open(page);await make(page,'deck','Advance controls');
 for(const title of ['First question','Second question','Third question']){
  await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill(title);await page.locator('#choices').fill('Wrong\nRight');await page.locator('#correctChoice').fill('2');await save(page)
 }
 await finishDeck(page,{manual:true});await expect(page.locator('.deck-total')).toHaveText('0 / 3');await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));
 await openOpts(page);const q=page.locator('.study-options [data-pref="autoCorrectQuiz"]');
 await expect(q).not.toBeChecked();await expect(page.locator('.study-options [data-pref="autoCorrectCard"]')).toHaveCount(0);await page.locator('[data-action="study-choice"][data-index="1"]').click();await expect(page.locator('.study-feedback')).not.toContainText('다음 카드로 이동');await page.waitForTimeout(850);await expect(page.locator('.prompt')).toHaveText('First question');
 await page.locator('[data-action="study-rate"][data-rating="known"]').click();await expect(page.locator('.prompt')).toHaveText('Second question');await expect(page.locator('.study-position')).toHaveText('2 / 3');
 await page.locator('[data-action="study-exit"]').click();await expect(page.locator('.decktile:not([data-recent]) .deck-title-group .deck-total')).toHaveText('1 / 3');await expect(page.locator('.decktile:not([data-recent]) .studybuttons .study-main small')).toHaveText('2장');await page.reload();await expect(page.locator('.decktile:not([data-recent]) .deck-total')).toHaveText('1 / 3');await expect(page.locator('.decktile:not([data-recent]) .studybuttons .study-main small')).toHaveText('2장');
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('Second question');await openOpts(page);await expect(q).not.toBeChecked();await q.setChecked(true);
 await page.locator('[data-action="study-choice"][data-index="1"]').click();await expect(page.locator('.prompt')).toHaveText('Third question');
 await page.locator('[data-action="study-reveal"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await expect(page.locator('.summary-view')).toBeVisible(); // 암기 완료 always moves on
 await page.locator('[data-action="study-exit"]').click();await navTo(page,'settings');await expect(page.locator('[data-pref="autoCorrectQuiz"]')).toBeChecked();await expect(page.locator('[data-pref="autoCorrectCard"]')).toHaveCount(0);await expect(page.getByText('일반 카드 암기 완료 시 자동 이동')).toHaveCount(0);
});

test('multi-answer count pill stays in view when the choices column of a photo question scrolls by itself',async({page})=>{
 await open(page);const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC';const long=i=>'선지 '+(i+1)+' — 간경변 환자에서 복수와 함께 나타나는 검사 소견으로 알부민 감소, 프로트롬빈 시간 연장, 혈소판 감소가 동반되는 경우';
 const state={schema:2,folders:[],decks:[{id:'a',name:'Pill',folderId:null,color:'none',description:''}],cards:[{id:'m',deckId:'a',type:'mcq',front:'사진 보고 옳은 것 두 개',back:'',frontMedia:['img'],options:[...Array(9)].map((_,i)=>long(i)),correctIndices:[1,3]}],ratings:{},events:[],trash:[],media:{img:{data:png}},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.setViewportSize({width:1280,height:720});await navTo(page,'home');await go(page.locator('.decktile [data-action="study"][data-mode="continue"]'));await expect(page.locator('.mcq-count')).toBeVisible();
 await page.locator('[data-action="study-choice"]').first().evaluate(e=>e.click());await expect(page.locator('.mcq-count')).toContainText('1/2');await page.waitForTimeout(1100);
 const col=page.locator('.photo-mcq-options');expect(await col.evaluate(e=>e.scrollHeight>e.clientHeight+40)).toBeTruthy();
 const box=await col.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,300);
 await expect.poll(()=>col.evaluate(e=>e.scrollTop)).toBeGreaterThan(100);
 await expect.poll(()=>page.evaluate(()=>{const c=document.querySelector('.mcq-count').getBoundingClientRect(),o=document.querySelector('.photo-mcq-options').getBoundingClientRect();return c.top>=o.top-1&&c.bottom<=o.bottom})).toBeTruthy();
});
test('folder study shows 선지 섞기 too: it switches every deck in the session and re-orders the choices on screen',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);
 const mc=(d,i)=>({id:d+i,deckId:d,type:'mcq',front:d+' Q'+i,back:'',options:['A','B','C','D','E'],correctIndex:i%5});
 const state={schema:2,folders:[{id:'f',name:'Folder S',parentId:null,color:'none'}],decks:[{id:'a',name:'Deck A',folderId:'f',color:'none',description:'',studySettings:{random:false,gradingMode:'individual',shuffleChoices:false}},{id:'b',name:'Deck B',folderId:'f',color:'none',description:'',studySettings:{random:false,gradingMode:'individual',shuffleChoices:false}}],cards:[mc('a',0),mc('a',1),mc('b',0)],ratings:{},events:[],trash:[],media:{},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');await page.locator('.foldertile:not([data-recent])').filter({hasText:'Folder S'}).locator('[data-action="study-folder"][data-mode="continue"]').click();
 const sw=page.locator('[data-pref="shuffleChoices"][data-pref-scope="study-deck"]');await expect(sw).not.toBeChecked();await expect(page.locator('[data-pref="random"][data-pref-scope="study-deck"]')).toHaveCount(0);
 await expect.poll(()=>page.locator('.choice[data-index]').evaluateAll(els=>els.map(e=>e.dataset.index).join(''))).toBe('01234');
 await sw.evaluate(e=>e.click());await expect(sw).toBeChecked();
 await page.locator('[data-action="study-skip"]').evaluate(e=>e.click());await expect(page.locator('.question')).toContainText('a Q1');await page.locator('[data-action="study-skip"]').evaluate(e=>e.click());await expect(page.locator('.question')).toContainText('b Q0');await expect(sw).toBeChecked(); // Deck B was switched too
 await page.waitForTimeout(500);await page.reload();await expect(page.locator('.active-study')).toBeVisible();/* a reload comes back to the study */await navTo(page,'home');await expect(page.locator('.home-heading h1')).toBeVisible();if(!await page.locator('.decktile:not([data-recent])').filter({hasText:'Deck B'}).count())await page.locator('.foldertile:not([data-recent]) .folder-open').filter({hasText:'Folder S'}).click();await go(page.locator('.decktile:not([data-recent])').filter({hasText:'Deck B'}).locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('[data-pref="shuffleChoices"][data-pref-scope="study-deck"]')).toBeChecked();
});
test('holding ‹ › (or the 이전/다음 key) runs through the cards; a tap is still one card; it stops at the ends',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);
 const cards=[...Array(12)].map((_,i)=>({id:'h'+i,deckId:'d',type:'basic',front:'Hold Q'+i,back:'A'}));
 const state={schema:2,folders:[],decks:[{id:'d',name:'Hold deck',folderId:null,color:'none',description:''}],cards,ratings:{},events:[],trash:[],media:{},settings:{shortcuts:{previous:'Shift'}}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');await go(page.locator('.decktile [data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt').first()).toHaveText('Hold Q0');
 const pos=()=>page.locator('.study-jump-open').innerText().then(t=>parseInt(t.replace(/\D+/g,' ').trim().split(' ')[0]));
 await page.locator('.study-arrow [data-action="study-skip"]').click();await expect.poll(pos).toBe(2); // tap = one card
 const box=await page.locator('.study-arrow [data-action="study-skip"]').boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/3);await page.mouse.down();await page.waitForTimeout(1100);await page.mouse.up();
 await page.waitForTimeout(300);const after=await pos();expect(after).toBeGreaterThan(4);expect(after).toBeLessThan(12);
 await page.waitForTimeout(400);expect(await pos()).toBe(after); // releasing does not add one more step
 await page.mouse.down();await page.waitForTimeout(3000);await page.mouse.up();await page.waitForTimeout(300);expect(await pos()).toBe(12);await expect(page.getByRole('heading',{name:'학습 완료!'})).toHaveCount(0); // stops on the last card
 // Shift held as the 이전 key: a Mac sends no repeats for Shift — one keydown, then keyup much later still runs back (2026-12-13)
 await page.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'Shift',code:'ShiftLeft',shiftKey:true,bubbles:true})));await page.waitForTimeout(1300);
 await page.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keyup',{key:'Shift',code:'ShiftLeft',bubbles:true})));await page.waitForTimeout(300);
 const shifted=await pos();expect(shifted).toBeLessThan(10);expect(shifted).toBeGreaterThan(1);await page.waitForTimeout(500);expect(await pos()).toBe(shifted); // key up stops it
 await page.mouse.down();await page.waitForTimeout(3000);await page.mouse.up();await page.waitForTimeout(300);expect(await pos()).toBe(12);
 // key held: repeated keydown events step back
 await page.evaluate(async()=>{const fire=r=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'Shift',code:'ShiftLeft',shiftKey:true,repeat:r,bubbles:true}));fire(false);for(let i=0;i<14;i++){await new Promise(z=>setTimeout(z,60));fire(true)}});
 await page.waitForTimeout(300);const back=await pos();expect(back).toBeLessThan(10);expect(back).toBeGreaterThan(1);
 // a letter key whose key-up never arrives (Korean IME, focus change) and that sends no repeats stops by itself (2026-12-18 '멈추지 않고 넘어가')
 const pb=await page.locator('.study-arrow [data-action="study-prev"]').boundingBox();await page.mouse.move(pb.x+pb.width/2,pb.y+pb.height/3);await page.mouse.down();await page.waitForTimeout(3000);await page.mouse.up();await page.waitForTimeout(300);expect(await pos()).toBe(1);
 await page.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'t',code:'KeyT',bubbles:true})));await page.waitForTimeout(2600);
 const lost=await pos();expect(lost).toBeGreaterThan(2);expect(lost).toBeLessThan(9);await page.waitForTimeout(800);expect(await pos()).toBe(lost);
});
test('list rows: icons wait in a tray — swipe left or press 三 to slide the row over (2026-12-19); folders count every deck and card inside',async({page})=>{
 await open(page);const state={schema:2,folders:[{id:'f',name:'Slim F',parentId:null,color:'none'}],decks:[{id:'d',name:'Slim D',folderId:null,color:'none',description:''}],cards:[{id:'c',deckId:'d',type:'basic',front:'q',back:'a'}],ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.setViewportSize({width:390,height:844});await navTo(page,'home');
 const ft=page.locator('.foldertile').filter({hasText:'Slim F'}),dt=page.locator('.decktile').filter({hasText:'Slim D'});
 await expect(ft.locator('[data-action="delete"]')).toBeHidden();await expect(dt.locator('[data-action="delete"]')).toBeHidden();await expect(page.locator('.library-list .grip')).toHaveCount(0);
 await expect(ft.locator('.folder-open p')).toHaveText('덱 0 · 카드 0장');
 const h=await ft.evaluate(e=>e.getBoundingClientRect().height),hd=await dt.evaluate(e=>e.getBoundingClientRect().height);expect(Math.abs(h-hd)).toBeLessThan(8); // a folder row is as slim as a deck row (2026-12-19)
 await expect(ft.locator('.no-cards')).toHaveText('카드 없음');await expect(ft.locator('.compact-progress')).toHaveCount(0); // the bar of every card inside comes with the first card
 await ft.locator('.tile-more').click();await expect(ft).toHaveClass(/more-open/);await expect(ft.locator('.row-actions [data-action="delete"]')).toBeVisible();await expect(ft.locator('.tile-more')).toHaveAttribute('aria-expanded','true');
 await expect.poll(async()=>{const rr=await ft.locator('.row-actions').boundingBox(),fr=await ft.boundingBox();return Math.round(Math.abs(rr.x+rr.width-(fr.x+fr.width)))}).toBeLessThan(2); // the tray sits at the row's right end
 await page.keyboard.press('Escape');await expect(ft).not.toHaveClass(/more-open/);
 // a finger swipe to the left opens it, one row at a time
 const swipe=async(loc,dx)=>{const b=await loc.locator('.folder-open,.deck-title-group h3').first().boundingBox();await loc.evaluate((el,[x,y,dx])=>{const t=(cx)=>new Touch({identifier:7,target:el,clientX:cx,clientY:y});const fire=(type,cx)=>{const o={pointerId:7,pointerType:'touch',isPrimary:true,clientX:cx,clientY:y,bubbles:true,cancelable:true,buttons:type==='pointerup'?0:1};el.dispatchEvent(new PointerEvent(type,o))};fire('pointerdown',x);for(let i=1;i<=6;i++)fire('pointermove',x+dx*i/6);fire('pointerup',x+dx)},[b.x+b.width/2,b.y+b.height/2,dx])};
 await swipe(dt,-150);await expect(dt).toHaveClass(/more-open/);await expect(dt.locator('.row-actions [data-action="open-deck"]')).toBeVisible();await expect(dt.locator('.row-actions [data-action="deck-ai-fix"]')).toBeVisible();await expect(dt.locator('h3')).toBeVisible();await expect.poll(()=>dt.evaluate(e=>{const r=q=>e.querySelector(q).getBoundingClientRect(),h=r('h3'),t=r('.row-actions'),b=e.getBoundingClientRect();return h.x>=b.x&&t.y>=h.bottom&&t.bottom<=b.bottom})).toBe(true); // every item in two lines, under the name that stays (2026-12-23)
 await swipe(ft,-150);await expect(ft).toHaveClass(/more-open/);await expect(dt).not.toHaveClass(/more-open/);
 // a finger swipe to the right on the open tray (it covers the whole row on a phone) folds it back (2026-12-19)
 await ft.locator('.row-actions').evaluate(el=>{const r=el.getBoundingClientRect(),y=r.top+r.height/2,x=r.left+40;const fire=(type,cx)=>el.dispatchEvent(new PointerEvent(type,{pointerId:8,pointerType:'touch',isPrimary:true,clientX:cx,clientY:y,bubbles:true,cancelable:true,buttons:type==='pointerup'?0:1}));fire('pointerdown',x);for(let i=1;i<=6;i++)fire('pointermove',x+150*i/6);fire('pointerup',x+150)});await expect(ft).not.toHaveClass(/more-open/);
 await swipe(ft,-150);await expect(ft).toHaveClass(/more-open/);
 await expect(ft.locator('.row-side [data-action="star"]')).toBeHidden();await ft.locator('.row-actions [data-action="star"]').click();await page.keyboard.press('Escape');await expect(ft).not.toHaveClass(/more-open/);await expect(ft.locator('.row-side .star-on')).toBeVisible(); // a phone's row is bare (2026-12-28): ☆ is in the menu, and ★ shows on a row that has it
 await swipe(ft,-150);await expect(ft).toHaveClass(/more-open/);
 await page.mouse.click(5,300);await expect(ft).not.toHaveClass(/more-open/); // a tap elsewhere closes it
 await page.setViewportSize({width:1280,height:800});await expect(page.locator('.tile-more').first()).toBeVisible();await expect(ft.locator('[data-action="delete"]')).toBeHidden();
 // 2026-12-19: the tray also holds 복사 · 복제 (decks and folders); 복제 makes a copy right away, 복사 waits for 붙여넣기
 await expect(dt.locator('.row-actions [data-action="item-copy"]')).toHaveCount(1);await expect(ft.locator('.row-actions [data-action="duplicate"]')).toHaveCount(1);
 await dt.locator('.tile-more').click();await expect(dt.locator('.row-actions')).toHaveAttribute('style','--n:10');for(const a of ['deck-random','deck-exam','reset']){await expect(dt.locator('.row-actions [data-action="'+a+'"]')).toHaveCount(0);await expect(dt.locator('.study-drawer>.study-opts [data-action="'+a+'"]')).toHaveCount(1)}await expect(dt.locator('.row-actions [data-action="deck-timer"]')).toBeVisible();await expect.poll(async()=>{const a=await dt.locator('.row-actions').boundingBox(),m=await dt.locator('.tile-more').boundingBox();return a.width>=10*40&&m.x+m.width<=a.x+1}).toBe(true); /* 10 buttons since 랜덤 · 시험 모드 · 초기화 moved to the study drawer (2026-12-23) and 잠그기 came (2026-12-27), 오답 통계 (2026-12-28): the tray is as wide as they are and the row's own buttons stand left of it, not under it */await expect(dt.locator('.row-actions [data-action="deck-ai-fix"]')).toBeVisible();await dt.locator('.row-actions [data-action="duplicate"]').click();await expect(page.locator('.decktile').filter({hasText:'Slim D'})).toHaveCount(2);
 await page.locator('.decktile').filter({hasText:'Slim D'}).first().locator('.tile-more').click();await press(page.locator('.decktile.more-open .row-actions [data-action="item-copy"]'));await expect(page.locator('[data-action="clip-paste"]')).toBeVisible();
 // the study drawer: [▶ 이어서 학습][↺ 처음부터 학습][오답 복습] and 시험 모드 · 랜덤 · 초기화 at its right end; a closed row's title opens it, an open row's title renames
 const d1=page.locator('.decktile').filter({hasText:'Slim D'}).first();await d1.locator('h3').click();await expect(d1).toHaveClass(/study-open/);await expect(d1.locator('.study-drawer [data-mode="restart"]')).toHaveText('↺ 처음부터 학습');await expect(d1.locator('.study-drawer>.study-go>.study-main')).toBeVisible();await expect(d1.locator('.study-how')).toHaveCount(0);await expect(d1.locator('.study-what[aria-expanded]')).toHaveCount(0); /* one card, no other way to study: the buttons start at once */for(const a of ['deck-exam','deck-random','reset'])await expect(d1.locator('.study-opts [data-action="'+a+'"]')).toBeVisible();await expect(d1.locator('h3')).not.toHaveAttribute('contenteditable',/./);
 await d1.locator('h3').click();await expect(d1.locator('h3')).toHaveAttribute('contenteditable',/./);await d1.locator('h3').click();await d1.locator('.deck-total').click();await expect(d1).toHaveClass(/study-open/); /* taps on the title being edited keep the buttons out */await d1.locator('.compact-progress').click();await expect(d1.locator('h3')).not.toHaveAttribute('contenteditable',/./);await expect(d1).not.toHaveClass(/study-open/); /* a tap elsewhere on the row ends the edit and folds the drawer */await d1.locator('h3').click();
 await expect(d1).toHaveClass(/study-open/);await d1.locator('.deck-intro').click({position:{x:(await d1.locator('.deck-intro').boundingBox()).width-8,y:8}});await expect(d1).not.toHaveClass(/study-open/); // a tap on the empty part of the title line folds them back
 // 선택 모드: an open ▶ 학습 drawer folds away; a tap on the row selects it — no need to hit the checkbox
 await d1.locator('h3').click();await expect(d1).toHaveClass(/study-open/);await page.locator('[data-action="select-mode"]').first().click();await expect(d1).not.toHaveClass(/study-open/);await expect(d1.locator('.study-drawer')).toBeHidden();await d1.locator('.compact-progress').click();await expect(d1.locator('input[data-select]')).toBeChecked();await d1.locator('.compact-progress').click();await expect(d1.locator('input[data-select]')).not.toBeChecked();
});
test('phone rows are for thick fingers: the whole row opens it, a finger that rolls sideways still counts, ▶ and 三 take their whole side, 오답 복습 is in the menu (2026-12-28)',async({browser})=>{
 const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),page=await c.newPage();try{await open(page);
 await seedState(page,{folders:[{id:'f',name:'해부학',parentId:null,color:'none'}],decks:[plainDeck('d','안쪽 덱',{folderId:'f'}),plainDeck('e','바깥 덱')],cards:[plainCard('c1','d','가'),plainCard('c2','d','나'),plainCard('c3','e','다')],ratings:{c1:'missed'}});await navTo(page,'home');
 const F=page.locator('.foldertile'),D=page.locator('.deckgrid .decktile').first(),at=(l,fx,fy)=>l.evaluate((e,[fx,fy])=>{const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.left+r.width*fx,r.top+r.height*fy);return h?.closest('[data-action]')?.dataset.action||(e.contains(h)?'row':'')},[fx,fy]);
 for(const [x,y] of [[.02,.1],[.3,.3],[.3,.72],[.6,.95],[.72,.5]])expect(await at(F,x,y)).toBe('open-folder'); // the name, the bar and the air around them
 for(const y of [.12,.5,.88]){expect(await at(F,.8,y)).toBe('study-folder');expect(await at(F,.94,y)).toBe('tile-more');expect(await at(D,.94,y)).toBe('tile-more');expect(await at(D,.5,y)).toBe('row')}
 const b=await F.locator('.folder-study').boundingBox();expect(b.width).toBeGreaterThanOrEqual(40);expect(b.height).toBeGreaterThanOrEqual(40);await expect(F.getByRole('button',{name:/학습/})).toBeVisible();await expect(F.locator('.folder-missed')).toBeHidden();
 const cdp=await c.newCDPSession(page),roll=async(l,dx)=>{const r=await l.boundingBox(),x=r.x+r.width*.35,y=r.y+r.height*.3,t=(type,k)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+dx*k,y:y+3*k,radiusX:14,radiusY:18}]});await t('touchStart',0);for(const k of [.3,.6,1]){await page.waitForTimeout(25);await t('touchMove',k)}await t('touchEnd',1)};
 // the row under the finger stays laid out after the press (row-held): going back to content-visibility:auto at that moment, Safari found no button in it and the folder did not open
 const cv=l=>l.evaluate(e=>getComputedStyle(e).contentVisibility);expect(await cv(F)).toBe('auto');await F.evaluate(e=>{const o={bubbles:true,pointerId:5,pointerType:'touch',isPrimary:true,button:0};e.querySelector('.folder-open').dispatchEvent(new PointerEvent('pointerdown',o));e.querySelector('.folder-open').dispatchEvent(new PointerEvent('pointerup',o))});await expect(F).not.toHaveClass(/hold-press/);expect(await cv(F)).toBe('visible');
 await roll(D,-13);await expect(D).toHaveClass(/study-open/);await expect(D).not.toHaveClass(/more-open/);await page.waitForTimeout(500);await D.locator('h3').tap();await expect(D).not.toHaveClass(/study-open/);await expect(D.locator('h3')).not.toHaveAttribute('contenteditable',/./); // the name folds it too: nothing is renamed by accident
 await F.locator('.tile-more').tap();await expect(F.locator('.row-actions .is-missed')).toBeVisible();await expect(F.locator('.tile-more')).toBeVisible();await F.locator('.tile-more').tap();await expect(F).not.toHaveClass(/more-open/);await page.waitForTimeout(350);
 await F.locator('.compact-progress').click({force:true});await expect(page.locator('.decktile').filter({hasText:'안쪽 덱'})).toHaveCount(1);await expect(F).toHaveCount(0);
 // boxes: the tools wait behind 三, in a window with their names
 await navTo(page,'home');await page.locator('[data-action="layout"][data-value="grid"]').tap();const box=page.locator('.deckgrid:not(.library-list) .decktile').first();await expect(box.locator('.tilehead>.icon:not(.grip)').first()).toBeHidden();await page.waitForTimeout(400);await box.locator('.tile-more').tap();await expect(page.locator('.tile-pop .pop-item')).toHaveCount(14);await expect(page.locator('.tile-pop')).toContainText('오답 통계');
 }finally{await c.close()}
});
test('phone: the menu drawer keeps the 홈 scroll, and 즐겨찾기/임시 저장/설정 → 홈 lands on the same folder and spot',async({page})=>{
 await open(page);const decks=[],cards=[];for(let i=0;i<14;i++){decks.push({id:'d'+i,name:'D'+i,folderId:'big',color:'none',description:''});cards.push({id:'c'+i,deckId:'d'+i,type:'basic',front:'Q'+i,back:'A'+i})}
 const state={schema:2,folders:[{id:'big',name:'Big',parentId:null,color:'none'}],decks,cards,ratings:{},events:[],trash:[],media:{},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.setViewportSize({width:390,height:760});await navTo(page,'home');await page.locator('.foldertile .folder-open').click();await expect(page.locator('.decktile')).toHaveCount(14);
 const menu=async r=>{await page.locator('#menu').evaluate(e=>e.click());await expect(page.locator('#sidebar')).toHaveClass(/open/);await page.locator('#sidebar [data-nav="'+r+'"]').evaluate(e=>e.click())};
 await page.evaluate(()=>scrollTo(0,600));await page.waitForTimeout(200);const y=await page.evaluate(()=>scrollY);expect(y).toBeGreaterThan(400);
 await page.locator('#menu').evaluate(e=>e.click());await page.waitForTimeout(150);expect(await page.evaluate(()=>scrollY)).toBe(y);await page.locator('#sidebarShade').evaluate(e=>e.click());await page.waitForTimeout(150);expect(await page.evaluate(()=>scrollY)).toBe(y);
 for(const r of ['favorites','trash','settings']){await menu(r);await expect(page.locator('.heading-path')).toHaveCount(0);await menu('home');await expect(page.locator('.heading-path')).toHaveText('홈 › Big');await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(y)}
});
test('back on 홈 from any page keeps the folder and scroll it was left at; 홈/logo on 홈 itself goes to the top; parent button follows the breadcrumb',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await open(page);await expect(page.locator('.folder-back')).toHaveCount(0);
 await make(page,'folder','Parent');await page.locator('.foldertile .folder-open').click();await expect(page.locator('.folder-back')).toHaveText('홈으로');await make(page,'folder','Child');await page.locator('.foldertile .folder-open').click();await expect(page.locator('.folder-back')).toHaveText('Parent 폴더로');
 await navTo(page,'settings');await expect(page.locator('#main h1')).toHaveText('설정');await navTo(page,'home');await expect(page.locator('.heading-path')).toHaveText('홈 › Parent › Child');
 await page.locator('.heading-path [data-id=""]').click();await expect(page.locator('.heading-path')).toHaveText('홈');
 const into=async()=>{await page.locator('.foldertile .folder-open').filter({hasText:'Parent'}).click();await page.locator('.foldertile .folder-open').filter({hasText:'Child'}).click();await expect(page.locator('.heading-path')).toHaveText('홈 › Parent › Child')};
 await into();await page.locator('#brand').click();await expect(page.locator('.heading-path')).toHaveText('홈');await into();await navTo(page,'home');await expect(page.locator('.heading-path')).toHaveText('홈'); // 홈 while already on home (inside a folder) also goes to the top
 await into();await navTo(page,'favorites');await page.locator('#brand').click();await expect(page.locator('.heading-path')).toHaveText('홈 › Parent › Child');await navTo(page,'trash');await navTo(page,'home');await expect(page.locator('.heading-path')).toHaveText('홈 › Parent › Child');
 await page.locator('#brand').click();await expect(page.locator('.heading-path')).toHaveText('홈');
 await page.setViewportSize({width:390,height:844});await navTo(page,'settings');await navTo(page,'home');await expect(page.locator('.heading-path')).toHaveText('홈');await into();await expect(page.locator('.folder-back')).toBeHidden();await expect(page.locator('.path-back')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy(); // phone: ← sits in the path instead of a row of its own
 await page.locator('.path-back').click();await expect(page.locator('.heading-path')).toHaveText('홈 › Parent');await page.locator('.path-back').click();await expect(page.locator('.heading-path')).toHaveText('홈');await expect(page.locator('.folder-back')).toHaveCount(0);
});

 test('inline composer edits existing cards and toggles without leaving deck',async({page})=>{
 await open(page);await make(page,'deck','Inline composer');await startEditor(page);await page.locator('#frontEditor').fill('Old question');await page.locator('#backEditor').fill('Answer');await save(page);
 await page.locator('[data-action="write-cards"]').click();await expect(page.locator('#workName')).toBeVisible();await page.locator('[data-action="compose-mode"][data-value="edit"]').click();await page.locator('[data-field="front"]').fill('New question');await page.locator('[data-action="bulk-save"]').click();await expect(page.locator('.card-prompt-preview')).toHaveText('New question');await expect(page.locator('#inlineComposer')).toHaveCount(0);
 await page.locator('[data-action="attach-file"]').click();await expect(page.locator('#attachPanel')).toBeVisible();await page.locator('[data-action="attach-file"]').click();await expect(page.locator('#attachPanel')).toHaveCount(0);
 await page.locator('[data-action="edit-card"]').click();await page.locator('#modal .modal-close').click();await expect(page.locator('.card-prompt-preview')).toHaveCSS('white-space','nowrap');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 });

 test('deck rows do not activate selection until explicitly requested',async({page})=>{
 await open(page);await make(page,'deck','No auto selection');await startEditor(page);await page.locator('#frontEditor').fill('Question');await page.locator('#backEditor').fill('Answer');await save(page);await page.locator('.cardrow h3').click();await expect(page.locator('.selectionbar')).toHaveCount(0);await page.locator('[data-action="select-mode"]').click();await expect(page.locator('.cardrow input[data-select]')).toBeVisible();await page.locator('.cardrow h3').click();await expect(page.locator('.cardrow input[data-select]')).toBeChecked();
 });
 test('cloze uses measured typography and reveals individual blanks',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await open(page);await make(page,'deck','Adaptive typography');await startEditor(page);await page.locator('#cardType').selectOption('cloze');await page.locator('#frontEditor').fill('간의 {{Kupffer cell}}은 대식세포이다.');await save(page);await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.cloze-count')).toHaveText('빈칸 0 / 1');await expect.poll(()=>page.locator('.prompt').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(20);await page.locator('.blank').click();await expect(page.locator('.blank.revealed')).toHaveText('Kupffer cell');await expect(page.locator('.cloze-count')).toHaveText('빈칸 1 / 1');await page.locator('.study-middle .rate-retry').click();await expect(page.locator('.blank.revealed')).toHaveCount(0);await page.setViewportSize({width:390,height:844});await expect.poll(()=>page.locator('.prompt').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(17);
 });

 test('long text MCQ fits available card area at readable font size',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await open(page);await make(page,'deck','Fit long question');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('환자는 반복되는 복통으로 내원하였다. 검사에서 다음과 같은 소견이 관찰되었다. '.repeat(7)+'가장 적절한 검사는?');await page.locator('#choices').fill('첫 번째 검사\n두 번째 검사\n세 번째 검사\n네 번째 검사\n다섯 번째 검사');await page.locator('#correctChoice').fill('2');await save(page);await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect.poll(()=>page.locator('.question').getAttribute('data-fit-size')).toMatch(/px/);await expect.poll(()=>page.locator('.prompt').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(13);await expect(page.locator('.choice')).toHaveCount(5);expect(await page.locator('.study-question-body').evaluate(el=>el.scrollHeight<=el.clientHeight+2)).toBeTruthy();await page.setViewportSize({width:390,height:844});await expect.poll(()=>page.locator('.prompt').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(13);await expect(page.locator('.choice')).toHaveCount(5);
 for(const size of [{width:1440,height:900},{width:390,height:844}]){await page.setViewportSize(size);await page.waitForTimeout(150);const m=await page.evaluate(()=>{const cs=[...document.querySelectorAll('.choice')].map(el=>getComputedStyle(el));return{sizes:[...new Set(cs.map(c=>c.fontSize))],choice:parseFloat(cs[0].fontSize),prompt:parseFloat(getComputedStyle(document.querySelector('.prompt')).fontSize)}});expect(m.sizes).toHaveLength(1);expect(m.choice).toBeGreaterThanOrEqual(13);expect(m.choice).toBeLessThanOrEqual(m.prompt)}
 for(const size of [{width:1280,height:720},{width:390,height:844}]){await page.setViewportSize(size);await page.waitForTimeout(200);const bad=await page.locator('.choice').evaluateAll(els=>els.filter(el=>{const r=el.getBoundingClientRect(),b=el.querySelector('.choice-no').getBoundingClientRect(),t=el.querySelector('.choice-text').getBoundingClientRect();return b.top<r.top||b.bottom>r.bottom||t.top<r.top||t.bottom>r.bottom}).length);expect(bad).toBe(0)}
 });
 test('MCQ choices share one compact font size even when one choice wraps',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);await make(page,'deck','Choice sizing');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('발열로 내원하였다.\n혈압 90/60 mmHg, 맥박 112회/분\nAST 182 U/L, ALT 205 U/L\n가장 적절한 초기 검사는?');await page.locator('#choices').fill('MRCP\n복부 CT (조영증강) 및 내시경 역행 담췌관 조영술을 함께 시행하여 담관 결석 여부를 확인한다\n복부 초음파');await page.locator('#correctChoice').fill('3');await save(page);await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.choice')).toHaveCount(3);await page.waitForTimeout(200);
 const m=await page.locator('.choice').evaluateAll(els=>els.map(el=>{const c=getComputedStyle(el),lh=parseFloat(c.lineHeight),pad=parseFloat(c.paddingTop)+parseFloat(c.paddingBottom)+parseFloat(c.borderTopWidth)+parseFloat(c.borderBottomWidth);return{size:c.fontSize,lines:Math.round((el.getBoundingClientRect().height-pad)/lh),h:el.getBoundingClientRect().height,lh,pad}}));
 expect(new Set(m.map(x=>x.size)).size).toBe(1);const tall=m.reduce((a,b)=>b.h>a.h?b:a);expect(tall.lines).toBeGreaterThan(1);expect(tall.h).toBeLessThanOrEqual(tall.lines*tall.lh+tall.pad+2);expect(await page.locator('.choice .choice-no').first().textContent()).toBe('1');await expect(page.locator('.lab-panel')).toHaveCount(0);
 });

 test('composer can immediately reopen after a close transition',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});await open(page);await make(page,'deck','Composer transition');const toggle=page.locator('[data-action="write-cards"]');await toggle.click();await expect(page.locator('#inlineComposer')).toBeVisible();await page.locator('[data-action="bulk-back"]').click();await toggle.click();await expect(page.locator('#inlineComposer')).toBeVisible();await expect(toggle).toHaveAttribute('aria-expanded','true');await page.locator('[data-action="bulk-back"]').click();await expect(page.locator('#inlineComposer')).toHaveCount(0);await expect(toggle).toBeEnabled();
 });
test('JSON attachment keeps the stated MCQ answer, accepts code fences and explains unusable photos',async({page})=>{
 await open(page);await make(page,'deck','JSON');await page.locator('[data-action="attach-file"]').click();
 await page.locator('#workFile').setInputFiles({name:'a.json',mimeType:'application/json',buffer:Buffer.from('```json\n'+JSON.stringify([{type:'mcq',question:'Deltoid?',options:['Median','Axillary','Radial'],answer:2}])+'\n```')});
 await expect(page.locator('.cardrow')).toHaveCount(1);await expect(page.locator('.cardrow')).toContainText('Deltoid?'); // no review step: attached cards go straight in
 await expect(page.locator('.cardrow')).toHaveCount(1);
 if(!await page.locator('#workFile').count())await page.locator('[data-action="attach-file"]').click(); /* the panel stays open after a file went in: pressing 첨부 again would close it (the old close animation left the field there for a moment, which this test used to lean on) */await page.locator('#workFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{front:'Q',back:'A',image:'q1.png'}]))});
 await expect(page.locator('#toast')).toContainText('파일 이름은 쓸 수 없고');await expect(page.locator('.cardrow')).toHaveCount(1);await page.locator('[data-action="attachment-remove"]').click();if(await page.locator('#modalOK').isVisible())await page.locator('#modalOK').click();await expect(page.locator('.attachment-queue')).toHaveCount(0);await finishDeck(page)
});

async function addBasic(page,front,back){await page.waitForTimeout(400);if(!await page.locator('#inlineComposer').count())await page.locator('[data-action="write-cards"]').click();await expect(page.locator('[data-action="bulk-detail"]').first()).toBeVisible();await page.locator('[data-action="bulk-detail"]').first().click();await expect(page.locator('#cardType')).toBeVisible();await page.locator('#frontEditor').fill(front);await page.locator('#backEditor').fill(back);await save(page)}
test('클라우드에 저장 / 이전 기록 불러오기 work while studying (2026-12-19 \'저장도 안 돼\')',async({page})=>{
 await open(page);await make(page,'deck','Sync in study');await addBasic(page,'QA','AnsA');await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('QA');await page.waitForTimeout(300);
 expect(await page.evaluate(()=>window.__dcCanSync({manual:true}))).toBe(true); // the sidebar buttons may run now
 expect(await page.evaluate(()=>window.__dcCanSync())).toBe(false); // but no automatic replace of the library mid-study
});
test('current card can be deleted during study after confirmation and restored from the toast',async({page})=>{
 await open(page);await make(page,'deck','Delete in study');for(const n of ['A','B','C'])await addBasic(page,'Q'+n,'Ans'+n);await finishDeck(page,{manual:true});
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await expect(page.locator('.study-position')).toHaveText('1 / 3');await expect(page.locator('.prompt')).toHaveText('QA');
 await act(page,'study-delete');await expect(page.locator('#modal')).toBeVisible();await expect(page.locator('#modalTitle')).toHaveText('카드를 삭제할까요?');await expect(page.locator('#modalOK')).toHaveText('휴지통으로');await page.locator('#modal .modal-cancel').click();await expect(page.locator('.study-position')).toHaveText('1 / 3');await expect(page.locator('.prompt')).toHaveText('QA');
 await act(page,'study-delete');await page.locator('#modalOK').click();await expect(page.locator('.study-position')).toHaveText('1 / 2');await expect(page.locator('.prompt')).toHaveText('QB');await expect(page.locator('#toast')).toContainText('휴지통');
 await page.locator('#toast button').click();await expect(page.locator('.study-position')).toHaveText('1 / 3');await expect(page.locator('.prompt')).toHaveText('QA');
 await act(page,'study-delete');await expect(page.locator('#modal')).toBeVisible();await page.locator('#modalOK').click();await expect(page.locator('.prompt')).toHaveText('QB');await expect(page.locator('.study-position')).toHaveText('1 / 2');
 await page.locator('[data-action="study-exit"]').click();await navTo(page,'trash');await expect(page.getByText('QA')).toBeVisible();
 // restoring from the trash puts it back in its deck and in the paused study session, at the same spot
 await page.locator('[data-action="restore"]').first().click();await navTo(page,'home');await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await expect(page.locator('.study-position')).toHaveText('1 / 3');await expect(page.locator('.prompt')).toHaveText('QA');
});
test('memorized advances almost immediately',async({page})=>{
 await open(page);await make(page,'deck','Fast memorized');await addBasic(page,'Q1','A1');await addBasic(page,'Q2','A2');await finishDeck(page);
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('Q1');await page.locator('[data-action="study-submit"]').click();
 const t=Date.now();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await expect(page.locator('.prompt')).toHaveText('Q2',{timeout:2000});expect(Date.now()-t).toBeLessThan(600);
});
test('phone: a number in a progress bar has air around it — a narrow part goes without it and the grey part never has one (2026-12-31)',async({browser})=>{
 const context=await browser.newContext({viewport:{width:1200,height:900},hasTouch:true}),page=await context.newPage();await open(page);
 const folders=[],decks=[],cards=[],ratings={};for(const [id,known,missed] of [['p12',12,4],['p0',0,0],['p60',60,30],['p5',5,90]]){folders.push({id:'f'+id,name:id,parentId:null,color:'none'});decks.push({...plainDeck(id,'덱 '+id),folderId:'f'+id});for(let i=0;i<100;i++){const c=id+'-'+i;cards.push(plainCard(c,id,'Q'+i));if(i<known)ratings[c]='known';else if(i<known+missed)ratings[c]='missed'}}
 await seedState(page,{folders,decks,cards,ratings});await page.setViewportSize({width:390,height:844});
 const shown=id=>page.locator(FOLDER+'[data-item-id="f'+id+'"] .compact-progress').evaluate(bar=>[...bar.querySelectorAll('b,i')].filter(e=>getComputedStyle(e).visibility==='visible'&&e.getBoundingClientRect().width>1).map(e=>{const r=document.createRange();r.selectNodeContents(e);const t=r.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect();return [e.textContent,e.parentElement.className.replace('progress-',''),Math.min(t.left-p.left,p.right-t.right)>=6]}));
 await expect.poll(()=>shown('p60')).toEqual([['60%','known',true],['30%','missed',true]]);expect(await shown('p12')).toEqual([]);expect(await shown('p0')).toEqual([]);expect(await shown('p5')).toEqual([['90%','missed',true]]);
 await context.close();
});
test('phone: a second tap on the card that is sliding out changes nothing — the next card comes in (2026-12-24)',async({browser})=>{
 const context=await browser.newContext({viewport:{width:1200,height:900},hasTouch:true}),page=await context.newPage();await open(page);
 const mc=i=>({...plainCard('m'+i,'m','문제'+i),type:'mcq',options:['가','나','다','라','마'],correctIndices:[0,1,2],correctIndex:0});
 await seedState(page,{decks:[plainDeck('m','복수 정답',{studySettings:{random:false,shuffleChoices:false,gradingMode:'individual'}})],cards:[mc(1),mc(2),mc(3)]});
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(300);await page.locator(DECK+'[data-item-id="m"] .compact-progress').click();await go(page.locator(DECK+'[data-item-id="m"] .study-what[data-mode="continue"]'));
 const Q='.active-study>.study-stage:not(.swipe-peek-stage)>.question';
 for(const [i,wait] of [[1,0],[2,150]]){await expect(page.locator(Q+' .prompt')).toHaveText('문제'+i);await page.waitForTimeout(500);
  await page.evaluate(async([q,wait])=>{const tap=k=>document.querySelector(q+' [data-action="study-choice"][data-index="'+k+'"]')?.click(),rest=ms=>new Promise(r=>setTimeout(r,ms));tap(0);await rest(120);tap(1);await rest(120);tap(2);if(wait)await rest(wait);tap(0)},[Q,wait]);
  await expect(page.locator(Q+' .prompt')).toHaveText('문제'+(i+1));await page.waitForTimeout(500);const b=await page.locator(Q).boundingBox();expect(b.x).toBeGreaterThanOrEqual(0);expect(b.x+b.width).toBeLessThanOrEqual(391)}
 await context.close();
});
test('phone: the 해설 box opens below the head row, so its first line shows (2026-12-24)',async({browser})=>{
 const context=await browser.newContext({viewport:{width:1200,height:900},hasTouch:true}),page=await context.newPage();await open(page);
 const png='data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500"><rect width="400" height="500" fill="#999"/></svg>').toString('base64');
 await seedState(page,{decks:[plainDeck('x','해설 덱',{studySettings:{random:false}})],cards:[{...plainCard('x1','x',''),type:'image',back:'Middle collateral artery',note:'P1 40쪽 Q20',frontMedia:['ph'],explanation:'| 항목 | 내용 |\n|---|---|\n'+Array.from({length:12},(_,i)=>'| 줄'+i+' | 조금 길게 적은 설명이 두 줄로 넘어가도록 써 둔 글이에요 |').join('\n')}],media:{ph:{data:png}}});
 await page.setViewportSize({width:360,height:640});await page.waitForTimeout(300);await page.locator(DECK+'[data-item-id="x"] .compact-progress').click();await go(page.locator(DECK+'[data-item-id="x"] .study-what[data-mode="continue"]'));
 const q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question');await page.locator('.study-dock [data-action="study-submit"]').click();await page.waitForTimeout(500);await q.locator('.exp-drop>summary').click();await page.waitForTimeout(400);
 const box=await q.locator('.exp-drop-body').boundingBox(),head=await q.locator('.study-card-head').boundingBox();expect(box.y).toBeGreaterThanOrEqual(head.y+head.height);expect(await q.locator('.exp-drop-body').evaluate(e=>e.scrollTop)).toBe(0);await expect(q.locator('.exp-drop-body th').first()).toBeInViewport();
 await context.close();
});
test('phone: 해설의 넓은 표는 옆으로 밀어 끝까지 보이고, 그동안 카드는 넘어가지 않는다 (2026-12-24)',async({browser})=>{
 const context=await browser.newContext({viewport:{width:1200,height:900},hasTouch:true}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);
 const wide='| 항목 | 내용 |\n|---|---|\n| 영어 이름 | Hisuian Voltorb |\n| 발음 | hih-SOO-ee-un VOLT-orb (히수이언 볼토브) |\n| 어원 | Hisuian(히스이 지방의 — 옛 홋카이도가 모델, 일본어) + volt(볼트, 전압 단위) + orb(구슬) |\n| 특성 | 방음 | 소리 기술을 받지 않는다 |\n| ^ | 정전기 | 접촉 공격을 받으면 30% 확률로 상대를 마비시킨다 |\n| ^ | 유폭* | 접촉 공격으로 기절하면 상대에게 최대 HP의 1/4 피해 |\n| 종족값 | HP | 공격 | 방어 | 특수공격 | 특수방어 | 스피드 |\n| ^ | 40 | 30 | 50 | 55 | 55 | 100 |';
 const many='| 구분 | '+Array.from({length:14},(_,i)=>'항목'+(i+1)).join(' | ')+' |\n|'+'---|'.repeat(15)+'\n| 값 | '+Array.from({length:14},(_,i)=>'수치'+(i+1)).join(' | ')+' |';
 await seedState(page,{decks:[plainDeck('w','표 덱',{studySettings:{random:false}})],cards:[{...plainCard('w1','w','이 포켓몬은?'),back:'Hisuian Voltorb',type:'image',explanation:wide},{...plainCard('w2','w','둘째'),back:'Electrode',type:'image',explanation:many},{...plainCard('w3','w','셋째'),back:'끝',type:'image'}]});
 await page.locator(DECK+'[data-item-id="w"] .deck-total').click();await go(page.locator('[data-action="study"][data-mode="continue"]').first());await page.setViewportSize({width:390,height:844});await page.waitForTimeout(500);
 const q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question'),pos=()=>page.evaluate(()=>document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage) .img-answer')?.textContent||''),cdp=await context.newCDPSession(page);
 const swipe=async(loc,dx)=>{const b=await loc.boundingBox(),y=b.y+Math.min(b.height/2,60),x=195-dx/2;await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/12,y}]});await page.waitForTimeout(16)}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(700)};
 const reveal=async()=>{await page.locator('.active-study [data-action="study-submit"],.active-study [data-action="study-reveal"]').first().click();await q.locator('.exp-drop>summary').click();await expect(q.locator('.text-table-wrap')).toBeVisible();await page.waitForTimeout(400)};
 // an ordinary wide table (six stat columns) fits the phone: nothing is cut off
 await reveal();const wrap=q.locator('.text-table-wrap');expect(await wrap.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
 // on a table that fits, a sideways swipe still turns the card
 await swipe(wrap,-200);await expect.poll(pos).not.toBe('Hisuian Voltorb');
 // a table that cannot fit: the finger moves the table to its end, the card stays
 await reveal();expect(await wrap.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeGreaterThan(100);
 await swipe(wrap,-260);expect(await wrap.evaluate(e=>e.scrollLeft)).toBeGreaterThan(100);expect(await pos()).toBe('Electrode');
 for(let i=0;i<5;i++)await swipe(wrap,-260);expect(await wrap.evaluate(e=>e.scrollWidth-e.clientWidth-e.scrollLeft)).toBeLessThanOrEqual(1);expect(await pos()).toBe('Electrode');
 // beside the table the card still turns
 await swipe(q.locator('.img-answer'),-220);await expect(q.locator('.img-answer')).toHaveCount(0);
 expect(errors).toEqual([]);await context.close();
});
test('explanation tables render in study, convert pasted spreadsheet cells and insert from the button',async({page})=>{
 await open(page);await make(page,'deck','Tables');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('치핵 위치?');await page.locator('#choices').fill('내치핵\n외치핵');await page.locator('#correctChoice').fill('1');
 const ex=page.locator('#explanation');await ex.click();
 await ex.evaluate(el=>{const dt=new DataTransfer();dt.setData('text/plain','구분\t내치핵\t외치핵\n위치\t상방\t하방\n');el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))});
 await expect(ex).toHaveValue('| 구분 | 내치핵 | 외치핵 |\n|---|---|---|\n| 위치 | 상방 | 하방 |');
 await page.locator('.table-field [data-insert-table]').click();await expect(ex).toHaveValue(/\| 구분 \| 내용 \|\n\|---\|---\|/);
 await ex.fill('비교표\n| 구분 | 내치핵 | 외치핵 |\n|---|---|---|\n| 위치 | Dentate line 상방 | 하방 |\n| 통증 | 없음 | 있음 |');await save(page);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await page.locator('.choice').first().click();
 const table=page.locator('.answer .text-table');await expect(table).toBeVisible();await expect(table.locator('th')).toHaveText(['구분','내치핵','외치핵']);await expect(table.locator('tbody tr')).toHaveCount(2);await expect(page.locator('.answer .text-block')).toHaveText('비교표');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});

test('labs field renders a compact panel; quick edit moves selected stem text into labs and edits photos',async({page})=>{
 await open(page);await make(page,'deck','Labs');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('발열로 내원하였다.\n혈압 90/60 mmHg, 맥박 112회/분\n가장 적절한 치료는?');await page.locator('#cardLabs').fill('AST 182 U/L, ALT 205 U/L\n백혈구 18,500/㎕; CRP 18.2 mg/dL');await page.locator('#choices').fill('ERCP\n항생제');await page.locator('#correctChoice').fill('1');await save(page);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));expect(await page.locator('.lab-panel').evaluate(el=>el.textContent)).toBe('AST 182 U/L, ALT 205 U/L\n백혈구 18,500/㎕; CRP 18.2 mg/dL');expect(await page.locator('.lab-panel').evaluate(el=>getComputedStyle(el).whiteSpace)).toBe('pre-wrap');
 await act(page,'study-edit');const front=page.locator('#quick-front');await expect(front).toBeVisible();
 await front.evaluate(el=>{const t='혈압 90/60 mmHg, 맥박 112회/분';const a=el.value.indexOf(t);el.focus();el.setSelectionRange(a,a+t.length)});await page.locator('[data-quick-move-labs]').click();
 await expect(front).toHaveValue('발열로 내원하였다.\n가장 적절한 치료는?');await expect(page.locator('#quick-labs')).toHaveValue('AST 182 U/L, ALT 205 U/L\n백혈구 18,500/㎕; CRP 18.2 mg/dL\n혈압 90/60 mmHg, 맥박 112회/분');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC','base64');
 await page.locator('[data-quick-file="front"]').setInputFiles({name:'a.png',mimeType:'image/png',buffer:png});await expect(page.locator('[data-quick-media="front"] img')).toHaveCount(1);
 await page.locator('#modalOK').click();await expect(page.locator('.photo-mcq-media img, .question img')).toHaveCount(1);await expect(page.locator('.lab-panel')).toContainText('맥박 112회/분');await expect(page.locator('.prompt').first()).not.toContainText('mmHg');
 await act(page,'study-edit');await expect(page.locator('[data-quick-media="front"] img')).toHaveCount(1);await page.locator('[data-quick-remove="front"]').click();await expect(page.locator('[data-quick-media="front"] img')).toHaveCount(0);await page.locator('#modalOK').click();await expect(page.locator('.question img')).toHaveCount(0);
});
test('JSON labs, problem and description keys import',async({page})=>{
 await open(page);await make(page,'deck','JSON labs');await page.locator('[data-action="attach-file"]').click();
 await page.locator('#workFile').setInputFiles({name:'cards.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{type:'mcq',problem:'Q labs',options:['a','b'],correctIndices:[0],labs:['Na 135 mEq/L','K 4.1 mEq/L'],description:'2025 기출'}]))});
 await expect(page.locator('.cardrow')).toContainText('Q labs');await expect(page.locator('.cardrow')).toContainText('2025 기출'); // went straight in
 await expect(page.locator('.cardrow')).toHaveCount(1);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));expect(await page.locator('.lab-panel').evaluate(el=>el.textContent)).toBe('Na 135 mEq/L\nK 4.1 mEq/L');
});

test('이어서 학습 goes to the first unchecked card, 처음부터 학습 starts over, and the card navigator jumps and searches',async({page})=>{
 await open(page);await make(page,'deck','Navigator');for(const [f,b] of [['Alpha 질환','Lactulose'],['Beta 질환','PPH'],['Gamma 질환','LIS'],['Delta 질환','ERCP']])await addBasic(page,f,b);await finishDeck(page,{manual:true});
 const tile=page.locator('.decktile:not([data-recent])');const what=mode=>tile.locator('.study-what[data-mode="'+mode+'"]');expect(await tile.locator('.studybuttons .study-what').evaluateAll(e=>e.map(x=>x.dataset.mode))).toEqual(['continue','restart','missed']);await expect(what('missed')).toBeDisabled();await expect(tile.locator('.study-how')).toBeHidden();
 // the first press only picks what to study: the other two fold away and the ways slide out beside it; the same button folds them back
 await what('continue').click();await expect(what('continue')).toHaveAttribute('aria-expanded','true');await expect(what('restart')).toBeHidden();await expect(what('missed')).toBeHidden();await expect(tile.locator('.study-how .study-mode')).toHaveText(['원본 모드','객관식 모드▾']);await expect(tile.locator('.study-mode[data-as=""]')).toBeVisible();await expect(page.locator('.active-study')).toHaveCount(0);
 await what('continue').click();await expect(what('continue')).toHaveAttribute('aria-expanded','false');await expect(what('restart')).toBeVisible();await expect(tile.locator('.study-how')).toBeHidden();
 await go(what('continue'));await expect(page.locator('.prompt')).toHaveText('Alpha 질환');
 await page.locator('[data-action="study-jump-open"]').click();await expect(page.locator('.jump-panel')).toBeVisible();await expect(page.locator('.jump-item')).toHaveCount(4);await expect(page.locator('.jump-item.current')).toContainText('Alpha');
 await page.locator('#jumpSearch').fill('pph');await expect(page.locator('.jump-list li:not([hidden])')).toHaveCount(1);await expect(page.locator('.jump-count')).toContainText('1장 찾음');await page.locator('#jumpSearch').press('Enter');
 await expect(page.locator('.jump-panel')).toHaveCount(0);await expect(page.locator('.prompt')).toHaveText('Beta 질환');await expect(page.locator('.study-position')).toHaveText('2 / 4');
 await page.locator('[data-action="study-jump-open"]').click();await page.locator('.jump-item').nth(3).click();await expect(page.locator('.prompt')).toHaveText('Delta 질환');
 await page.locator('[data-action="study-jump-open"]').click();await page.keyboard.press('Escape');await expect(page.locator('.jump-panel')).toHaveCount(0);await expect(page.locator('.prompt')).toHaveText('Delta 질환');
 await page.locator('[data-action="study-exit"]').click();await expect(what('continue')).toContainText('4장');
 // ▶ 학습 always goes to the first card not yet checked, even after jumping ahead
 await go(what('continue'));await expect(page.locator('.prompt')).toHaveText('Alpha 질환');await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await expect(page.locator('.prompt')).toHaveText('Beta 질환');await page.locator('[data-action="study-exit"]').click();
 await expect(what('continue')).toContainText('3장');await go(what('continue'));await expect(page.locator('.prompt')).toHaveText('Beta 질환');await page.locator('[data-action="study-exit"]').click();
 await go(what('restart'));await expect(page.locator('.prompt')).toHaveText('Alpha 질환');await expect(page.locator('.study-position')).toHaveText('1 / 4');await page.locator('[data-action="study-exit"]').click();
});

test('deck editing selection: row click adds, drag across checkboxes selects, numbers show',async({page})=>{
 await page.setViewportSize({width:1280,height:720});await open(page);await make(page,'deck','Select drag');for(let i=1;i<=10;i++)await addBasic(page,'Card '+i,'A'+i);
 await page.locator('[data-action="select-mode"]').first().click();
 const rows=page.locator('.work-target [data-item-kind=card]');await expect(rows.first().locator('input[data-select]')).toBeVisible();
 await rows.nth(0).locator('input[data-select]').check();await rows.nth(2).locator('h3').click();await expect(page.locator('.work-target input[data-select]:checked')).toHaveCount(2);
 await rows.nth(3).scrollIntoViewIfNeeded();const a=await rows.nth(3).locator('input[data-select]').boundingBox(),b=await rows.nth(5).locator('input[data-select]').boundingBox();
 await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:8});await page.mouse.up();
 await expect(page.locator('.work-target input[data-select]:checked')).toHaveCount(5);await expect(page.locator('.selectionbar strong')).toHaveText('5개 선택');
 await expect(rows.first().locator('.card-no')).toHaveText('#1');
});
test('cards added to a learned deck are the next study; earlier ratings stay',async({page})=>{
 await open(page);await make(page,'deck','Add later');for(const n of ['1','2'])await addBasic(page,'Old '+n,'A');await finishDeck(page);
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));for(let i=0;i<2;i++){await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click()}
 await expect(page.getByRole('heading',{name:'학습 완료!'})).toBeVisible();await page.locator('[data-action="study-exit"]').click();
 await press(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]'));await addBasic(page,'New card','A');await finishDeck(page);
 await expect(page.locator('.decktile:not([data-recent]) .deck-total')).toHaveText('2 / 3');const start=page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]');await expect(start).toContainText('1장');await expect(start).not.toContainText('0장');
 await go(start);await expect(page.locator('.prompt')).toHaveText('New card');await expect(page.locator('.study-position')).toHaveText('3 / 3');
 // the cards already checked sit in front (blue squares), the new one is current
 await expect(page.locator('.card-strip .cs-cell')).toHaveCount(3);await expect(page.locator('.card-strip .cs-known')).toHaveCount(2);await expect(page.locator('.card-strip .cs-cell').nth(2)).toHaveClass(/current/);await page.locator('.card-strip .cs-cell').nth(0).evaluate(e=>e.click());await expect(page.locator('.prompt')).toHaveText('Old 1');await expect(page.locator('.card-strip .cs-cell').nth(0)).toHaveClass(/current/);
});
test('card shelf shows card numbers and drag across its checkboxes selects them',async({page})=>{
 await open(page);await make(page,'deck','Shelf source');for(const n of ['1','2','3','4'])await addBasic(page,'Src '+n,'A');await finishDeck(page);
 await make(page,'deck','Shelf target');await page.locator('[data-action="work-copy"]').first().click();await page.locator('[data-action="shelf-deck"]').click();
 const rows=page.locator('.shelf-tree [data-source-row]');await expect(rows).toHaveCount(4);await expect(rows.nth(2).locator('.card-no')).toHaveText('#3');
 await page.waitForTimeout(700); // opening the shelf glides the page to it; measure after it settles
 await rows.nth(0).scrollIntoViewIfNeeded();await rows.nth(2).scrollIntoViewIfNeeded();await page.waitForTimeout(100);
 const a=await rows.nth(0).locator('input[data-copy-id]').boundingBox(),b=await rows.nth(2).locator('input[data-copy-id]').boundingBox();
 await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:6});await page.mouse.up();
 await expect(page.locator('#shelfCount')).toHaveText('3장 선택');await expect(page.locator('.decktile')).toHaveCount(0);
});
test('press-and-drag selects across home library tiles and the trash list',async({page})=>{
 await open(page);for(const n of ['D1','D2','D3'])await (async()=>{await make(page,'deck',n);await addBasic(page,n+' q','a');await finishDeck(page)})();
 await page.locator('[data-action="layout"][data-value="list"]').click();await page.locator('#main [data-action="select-mode"]').click();
 const boxes=page.locator('.decktile input[data-select]');await expect(boxes).toHaveCount(3);await page.waitForTimeout(400);
 const a=await boxes.nth(0).boundingBox(),b=await boxes.nth(2).boundingBox();
 await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:8});await page.mouse.up();
 await expect(page.locator('.decktile input[data-select]:checked')).toHaveCount(3);await expect(page.locator('.selectionbar strong')).toHaveText('3개 선택');
 await page.locator('[data-action="bulk-delete"]').click();await page.locator('#modalOK').click();await page.locator('[data-nav="trash"]').click();
});
test('선택: a pick changes only its row; sliding scrolls by itself both ways, takes folders and decks together and gives back what it passed too far (2026-12-27)',async({page})=>{
 await page.setViewportSize({width:1280,height:720});await open(page);
 const lib={schema:2,folders:[0,1].map(i=>({id:'f'+i,name:'묶음 '+i,parentId:null,color:'none'})),decks:Array.from({length:40},(_,i)=>({id:'k'+i,name:'덱 '+i,folderId:null,color:'none',description:''})),cards:[],ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(lib))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await navTo(page,'home');
 await expect(page.locator('.decktile')).toHaveCount(40);await page.locator('#main .select-toggle').click();const box=page.locator('#main input[data-select]'),count=page.locator('.selectionbar strong'),on=page.locator('#main input[data-select]:checked');await expect(box).toHaveCount(42);await page.waitForTimeout(400);
 // the page is not drawn again: the rows are the same nodes, nothing changes size, and the colour glides
 const same=await page.evaluate(async()=>{const row=document.querySelector('.foldertile'),w=row.getBoundingClientRect().width;row.querySelector('input').click();await new Promise(r=>requestAnimationFrame(r));const moving=row.getAnimations().map(a=>a.transitionProperty);let small=0;for(let i=0;i<12;i++){await new Promise(r=>requestAnimationFrame(r));if(Math.abs(row.getBoundingClientRect().width-w)>.2)small++}return{kept:row.isConnected,small,moving}});
 expect(same.kept).toBe(true);expect(same.small).toBe(0);expect(same.moving).toContain('background-color');await expect(count).toHaveText('1개 선택');
 await box.nth(0).click();await expect(count).toHaveText('0개 선택');await expect(page.locator('.selectionbar [data-action="bulk-delete"]')).toBeDisabled();
 // down past the end of the screen, from a folder on into the decks
 const mid=async i=>{const b=await box.nth(i).boundingBox();return[b.x+b.width/2,b.y+b.height/2]},[x,y]=await mid(1);await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,400,{steps:4});await page.mouse.move(x,712,{steps:4});
 await expect.poll(()=>page.evaluate(()=>scrollY+innerHeight>=document.documentElement.scrollHeight-2),{timeout:8000}).toBe(true);await expect(count).toHaveText('41개 선택'); // counted while still sliding
 // back up: the rows passed too far are given back, and it scrolls up although the title and the bar cover the top
 await page.mouse.move(x,300,{steps:4});await page.mouse.move(x,90,{steps:4});await expect.poll(()=>page.evaluate(()=>scrollY),{timeout:8000}).toBeLessThan(3);await expect.poll(()=>on.count()).toBeLessThan(4);await page.mouse.up();
 // letting go is not a press; a row pressed with the mouse slides as well
 const n=await on.count();await page.waitForTimeout(450);await expect(on).toHaveCount(n);await page.locator('[data-action="select-all"]').click();await expect(count).toHaveText('42개 선택');await page.locator('[data-action="select-all"]').click();await expect(count).toHaveText('0개 선택');
 const a=await page.locator('.decktile h3').nth(0).boundingBox(),b=await page.locator('.decktile h3').nth(2).boundingBox();await page.mouse.move(a.x+8,a.y+8);await page.mouse.down();await page.mouse.move(b.x+8,b.y+8,{steps:6});await page.mouse.up();await expect(count).toHaveText('3개 선택');expect(await page.evaluate(()=>getSelection().toString())).toBe('');
 await page.locator('.selectionbar [data-action="select-mode"]').click();await expect(box).toHaveCount(0);await expect(page.locator('.tick-leaving,.edge-leaving,.bar-leaving')).toHaveCount(0);
});
test('drag from a checked card unchecks the cards passed over, also when starting on the row',async({page})=>{
 await page.setViewportSize({width:1280,height:900});await open(page);await make(page,'deck','Unselect drag');for(let i=1;i<=5;i++)await addBasic(page,'U'+i,'A');
 await page.locator('[data-action="select-mode"]').first().click();await page.waitForTimeout(400);await page.locator('[data-action="select-all"]').first().click();
 const rows=page.locator('.work-target [data-item-kind=card]');await rows.nth(1).scrollIntoViewIfNeeded();await expect(page.locator('.work-target input[data-select]:checked')).toHaveCount(5);
 const a=await rows.nth(1).locator('h3').boundingBox(),b=await rows.nth(3).locator('h3').boundingBox();
 await page.mouse.move(a.x+20,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+20,b.y+b.height/2,{steps:8});await page.mouse.up();
 await expect(page.locator('.work-target input[data-select]:checked')).toHaveCount(2);await expect(page.locator('.selectionbar strong')).toHaveText('2개 선택');
});

test('shortcuts keep working after clicking a study switch, and Space does not toggle it',async({page})=>{
 await page.setViewportSize({width:1440,height:850});await open(page);await make(page,'deck','Switch then keys');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('Choose B');await page.locator('#choices').fill('A\nB\nC');await page.locator('#correctChoice').fill('2');await save(page);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await openOpts(page);const sw=page.locator('.study-options [data-pref="autoCorrectQuiz"]');const before=await sw.isChecked();
 await page.locator('.study-options .inline-switch:has([data-pref="autoCorrectQuiz"])').click();await expect(sw).toBeChecked({checked:!before});
 await page.keyboard.press('Space');await expect(sw).toBeChecked({checked:!before});await page.keyboard.press('KeyW');await expect(page.locator('.choice.right')).toContainText('B');await expect(sw).toBeChecked({checked:!before});
});

test('each study choice has a copy button that copies its text without answering',async({page,context})=>{
 await context.grantPermissions(['clipboard-read','clipboard-write']);await page.setViewportSize({width:1440,height:850});await open(page);await make(page,'deck','Copy choices');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('Pick one');await page.locator('#choices').fill('Alpha text\nBeta text');await page.locator('#correctChoice').fill('2');await save(page);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));const choice=page.locator('.choice').filter({hasText:'Alpha text'});await expect(choice.locator('.choice-copy')).toHaveCount(1);await expect(page.locator('.choice-copy')).toHaveCount(2);
 await choice.locator('.choice-copy').click();await expect(page.locator('#toast')).toContainText('복사');expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe('Alpha text');
 await expect(choice).toHaveAttribute('aria-pressed','false');await expect(page.locator('.choice.right,.choice.wrong,.choice.chosen')).toHaveCount(0);await expect(page.locator('[data-action="study-rate"]')).toHaveCount(0);
});

test('quick edit switches a flashcard to MCQ and back without leaving study',async({page})=>{
 await open(page);await make(page,'deck','Type switch');await startEditor(page);await page.locator('#frontEditor').fill('Capital of France?');await page.locator('#backEditor').fill('Paris');await save(page);await finishDeck(page);
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await act(page,'study-edit');
 await page.locator('#quick-type').selectOption('mcq');await expect(page.locator('#quick-back')).toHaveCount(0);await expect(page.locator('.qc-text').first()).toHaveValue('Paris');await expect(page.locator('.qc-correct').first()).toHaveAttribute('aria-pressed','true');await expect(page.locator('#quick-front')).toHaveValue('Capital of France?');
 await page.locator('.qc-text').nth(1).fill('Lyon');await page.locator('.qc-text').nth(1).press('Enter');await page.locator('.qc-text').nth(2).fill('Nice');await page.locator('#modalOK').click();await expect(page.locator('.choice')).toHaveCount(3);await expect(page.locator('.study-question-body .tag')).toHaveText('객관식');
 await act(page,'study-edit');await page.locator('#quick-type').selectOption('text');await expect(page.locator('#quick-back')).toHaveValue('Paris');await page.locator('#modalOK').click();
 await expect(page.locator('.choice')).toHaveCount(0);await expect(page.locator('.prompt')).toHaveText('Capital of France?');await page.locator('[data-action="study-submit"]').click();await expect(page.locator('.img-answer')).toHaveText('Paris');
});

test('new decks start with 개별: picking a choice grades it with the explanation right away (no study switch); no shuffling, no random order',async({page})=>{
 await open(page);await make(page,'deck','Defaults',{grading:null});await expect(page.locator('.grading-segment input[value="individual"]')).toBeChecked();await expect(page.locator('[data-pref="shuffleChoices"]')).not.toBeChecked();await expect(page.locator('[data-pref="random"]')).toHaveCount(0);
 await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('Pick');await page.locator('#choices').fill('A\nB');await page.locator('#correctChoice').fill('2');await page.locator('#explanation').fill('Because B');await save(page);await finishDeck(page,{manual:true});await page.reload();
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await openOpts(page);await expect(page.locator('.study-options [data-pref="gradingMode"]')).toHaveCount(0);
 await page.locator('[data-action="study-choice"][data-index="0"]').click();await expect(page.locator('.study-feedback')).toContainText('오답입니다');await expect(page.locator('.answer')).toContainText('Because B');
});

test('quick edit attaches a photo to one choice and study shows it inside that choice',async({page})=>{
 await page.setViewportSize({width:1280,height:850});await open(page);await make(page,'deck','Choice photos');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('Which picture?');await page.locator('#choices').fill('Left\nRight');await page.locator('#correctChoice').fill('2');await save(page);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await act(page,'study-edit');
 await expect(page.locator('.quick-opt-row')).toHaveCount(2);await expect(page.locator('.qc-text').nth(1)).toHaveValue('Right');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC','base64');
 await page.locator('[data-quick-file="opt-1"]').setInputFiles({name:'r.png',mimeType:'image/png',buffer:png});await expect(page.locator('[data-quick-media="opt-1"] img')).toHaveCount(1);
 await page.locator('.quick-opt-row').first().locator('[data-qc-insert]').click();await page.locator('.qc-text').nth(1).fill('Middle');await expect(page.locator('.quick-opt-row')).toHaveCount(3);await expect(page.locator('.qc-text').nth(2)).toHaveValue('Right');await expect(page.locator('[data-quick-media="opt-2"] img')).toHaveCount(1);await expect(page.locator('[data-quick-media="opt-1"] img')).toHaveCount(0); // inserting a choice above keeps the photo with its own choice
 await page.locator('#modalOK').click();const right=page.locator('.choice').filter({hasText:'Right'});await expect(right.locator('.choice-media img')).toHaveCount(1);await expect(page.locator('.choice .choice-media img')).toHaveCount(1);
 await expect.poll(()=>right.locator('.choice-media img').evaluate(el=>el.complete&&el.naturalWidth>0)).toBeTruthy();
 await page.reload(); /* comes back to the card by itself (2026-12-24) */await expect(page.locator('.choice').filter({hasText:'Right'}).locator('.choice-media img')).toHaveCount(1);
});

test('JSON choices given as {text,image} objects import with a photo in each choice',async({page})=>{
 await page.setViewportSize({width:1280,height:850});await open(page);await make(page,'deck','JSON choice photos');await page.locator('[data-action="attach-file"]').click();
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC';
 await page.locator('#workFile').setInputFiles({name:'photo-choices.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{type:'mcq',front:'Which?',options:[{text:'①',image:png},{text:'②',image:png},{image:png}],correctIndex:1}]))});
 await expect(page.locator('.cardrow')).toHaveCount(1);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.choice .choice-media img')).toHaveCount(3);await expect(page.locator('.choice').nth(2)).not.toContainText('사진 3');await expect(page.locator('.choice').nth(0)).not.toContainText('①');// marker-only labels next to a photo are hidden (the choice number is already shown)
 await page.locator('[data-action="study-choice"][data-index="1"]').click();await expect(page.locator('.choice').nth(1)).toHaveClass(/right/);
});

test('shared drive tab: read-only mirror, study with private records, copy to my drive',async({page})=>{
 await page.setViewportSize({width:1280,height:850});await open(page);
 const state={schema:2,folders:[{id:'sf',name:'공유 폴더',parentId:null,color:'#4f8ff7',shared:true,star:false}],decks:[{id:'sd',name:'공유 덱',folderId:'sf',color:'#57c84d',description:'',shared:true,studySettings:{gradingMode:'individual',shuffleChoices:false,random:false}},{id:'md',name:'내 덱',folderId:null,color:'#57c84d',description:''}],
  cards:[{id:'c1',deckId:'sd',type:'basic',front:'Shared Q1',back:'A1',frontMedia:[],backMedia:[]},{id:'c2',deckId:'sd',type:'basic',front:'Shared Q2',back:'A2',frontMedia:[],backMedia:[]},{id:'m1',deckId:'md',type:'basic',front:'Mine',back:'M',frontMedia:[],backMedia:[]}],
  ratings:{},events:[],trash:[],media:{},settings:{sort:'manual',layout:'grid',theme:'system'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();
 await expect(page.locator('.shared-section')).toHaveCount(0);await expect(page.locator('.mine-head')).toBeVisible(); // 공유 드라이브 is its own menu item now (2026-12-19)
 await expect(page.locator('.deckgrid[data-group="deck"] .decktile')).toHaveCount(1);await expect(page.locator('.deckgrid[data-group="deck"] .decktile h3')).toHaveText('내 덱');await expect(page.locator('.foldergrid[data-group="folder"] .foldertile')).toHaveCount(0);
 await navTo(page,'shared');await expect(page.locator('[data-nav="shared"]')).toHaveClass(/active/);const sharedSec=page.locator('.shared-section');await expect(sharedSec.locator('.foldertile')).toHaveCount(1);await expect(page.locator('.mine-head')).toHaveCount(0);
 await sharedSec.locator('.foldertile [data-action="open-folder"]').click();await expect(page.locator('#main h1')).toContainText('공유 드라이브');await expect(page.locator('[data-action="direct-create"],[data-action="select-mode"]')).toHaveCount(0);const tile=page.locator('.decktile');await expect(tile).toHaveCount(1);
 await expect(tile.locator('[data-action="open-deck"],[data-action="delete"],.deck-inline-edit,[data-action="grip"]')).toHaveCount(0);await expect(tile.locator('[data-action="share-copy"]')).toBeVisible();
 await go(tile.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('Shared Q1');await expect(page.locator('[data-action="study-edit"],[data-action="study-delete"]')).toHaveCount(0);
 await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await expect(page.locator('.prompt')).toHaveText('Shared Q2');await page.locator('[data-action="study-exit"]').click();
 await expect(page.locator('.decktile .deck-total')).toHaveText('1 / 2');
 await page.locator('.decktile button.share-copy').click();await expect(page.locator('#toast')).toContainText('내 드라이브에 복사');await expect(page.locator('.mine-head')).toBeVisible();
 const copy=page.locator('.deckgrid[data-group="deck"] .decktile').filter({hasText:'공유 덱'});await expect(copy).toHaveCount(1);await expect(copy.locator('.deck-total')).toHaveText('0 / 2');await expect(copy.locator('[data-action="open-deck"]')).toHaveCount(1);
 /* the list counts the answer before it is on the disk (~0.4s after leaving the study): reload once it is written */
 await expect.poll(()=>page.evaluate(async()=>{const db=await new Promise(ok=>{const r=indexedDB.open('dailycards');r.onsuccess=()=>ok(r.result)});let n=0;for(const x of db.objectStoreNames){const all=await new Promise(ok=>{const r=db.transaction(x).objectStore(x).getAll();r.onsuccess=()=>ok(r.result)});for(const v of all)if(v?.ratings?.c1==='known')n++}db.close();return n})).toBeGreaterThan(0);
 await page.reload();await navTo(page,'shared');await page.locator('.shared-section .foldertile [data-action="open-folder"]').click();await expect(page.locator('.decktile .deck-total')).toHaveText('1 / 2');
});

test('study screen lines up: photo choices share one top, the graded dock buttons one width, the top row starts where the card text does',async({page})=>{
 await page.setViewportSize({width:1280,height:850});await open(page);await make(page,'deck','Lines');await page.locator('[data-action="attach-file"]').click();
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC';
 await page.locator('#workFile').setInputFiles({name:'r.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{type:'mcq',front:'Pick B',options:[{text:'A',image:png},{text:'B',image:png}],correctIndex:1}]))});
 await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));
 const box=q=>page.locator(q).evaluateAll(a=>a.map(e=>{const r=e.getBoundingClientRect();return{x:r.left,y:r.top,w:r.width}}));
 await expect(page.locator('.choice-photo-grid .choice')).toHaveCount(2);
 await expect.poll(async()=>{const [a,b]=await box('.choice-photo-grid .choice');return Math.abs(a.y-b.y)}).toBeLessThan(.6);
 await expect.poll(async()=>Math.abs((await box('.study-heading [data-action="study-exit"]'))[0].x-(await box('.study-card-head .tag'))[0].x)).toBeLessThan(.6);
 await page.locator('.study-reveal').click();await expect(page.locator('.study-middle .dock-item')).toHaveCount(3);
 await expect.poll(async()=>{const w=(await box('.study-middle .dock-item>button[data-action^="study-r"]')).map(r=>r.w);return w.length===3?Math.max(...w)-Math.min(...w):99}).toBeLessThan(.6);
});
test('MCQ retry button clears the answer for an immediate retry; choice photo zoom opens a viewer',async({page})=>{
 await page.setViewportSize({width:1280,height:850});await open(page);await make(page,'deck','Retry');await page.locator('[data-action="attach-file"]').click();
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC';
 await page.locator('#workFile').setInputFiles({name:'r.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{type:'mcq',front:'Pick B',options:[{text:'A',image:png},{text:'B',image:png}],correctIndex:1}]))});
 await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await page.locator('[data-action="study-choice"][data-index="0"]').click();await expect(page.locator('.study-feedback')).toContainText('오답');
 await page.locator('[data-action="study-retry-card"]').click();await expect(page.locator('.choice.wrong,.choice.right')).toHaveCount(0);await expect(page.locator('.study-feedback')).toHaveCount(0);
 await page.locator('[data-action="study-choice"][data-index="1"]').click();await expect(page.locator('.study-feedback')).toContainText('정답');
 await page.locator('.choice-zoom').first().click();await expect(page.locator('.image-viewer')).toBeVisible();await expect(page.locator('.image-viewer .iv-caption')).toContainText('(1/2)');await page.keyboard.press('ArrowRight');await expect(page.locator('.image-viewer .iv-caption')).toContainText('(2/2)');
 // on a computer: zoom with the wheel, then clicking the photo glides back out instead of closing the viewer; clicking again glides in
 const ivImg=page.locator('.image-viewer img'),box=await ivImg.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,-400);await expect(page.locator('.image-viewer')).toHaveClass(/zoomed/);
 await page.mouse.click(box.x+box.width/2,box.y+box.height/2);await expect(page.locator('.image-viewer')).toBeVisible();await expect(page.locator('.image-viewer')).not.toHaveClass(/zoomed/);
 await page.mouse.click(box.x+box.width/2,box.y+box.height/2);await expect(page.locator('.image-viewer')).toHaveClass(/zoomed/);await expect(page.locator('.image-viewer .iv-caption')).toContainText('250%');
 await page.keyboard.press('Escape');await expect(page.locator('.image-viewer')).toHaveCount(0);await expect(page.locator('.study-position')).toHaveText('1 / 1');
});

test('deleting a copied card asks about its linked copy in the original deck',async({page})=>{
 await page.setViewportSize({width:1280,height:850});await open(page);await make(page,'deck','Origin');await startEditor(page);await page.locator('#frontEditor').fill('Linked Q');await page.locator('#backEditor').fill('A');await save(page);await finishDeck(page);
 await make(page,'deck','Copy');await page.locator('[data-action="work-copy"]').click();await page.locator('[data-action="shelf-deck"]').first().click();await page.locator('[data-source-row]').filter({hasText:'Linked Q'}).locator('input[data-copy-id]').check();await page.locator('[data-action="shelf-add"]').click();await expect(page.locator('.work-target [data-item-kind=card]')).toHaveCount(1);await finishDeck(page,{manual:true});
 const copy=page.locator('.decktile').filter({hasText:'Copy'});await go(copy.locator('[data-action="study"][data-mode="continue"]'));await act(page,'study-delete');await page.locator('#modalOK').click();
 await expect(page.locator('#modalTitle')).toHaveText('함께 삭제할 덱');await expect(page.locator('#modalBody [data-linked-deck]')).toHaveCount(1);await page.locator('#modalOK').click();
 await page.locator('[data-nav="home"]').click();await expect(page.locator('.decktile').filter({hasText:'Origin'}).locator('.deck-total')).toHaveText('0 / 0');
});

test('leaving study returns the home list to where it was scrolled',async({page})=>{
 await page.setViewportSize({width:900,height:500});await open(page);for(const n of ['D1','D2','D3','D4','D5','D6']){await make(page,'deck',n);await startEditor(page);await page.locator('#frontEditor').fill(n+' Q');await page.locator('#backEditor').fill('A');await save(page);await finishDeck(page)}
 const last=page.locator('.decktile').last();await last.scrollIntoViewIfNeeded();const y=await page.evaluate(()=>scrollY);expect(y).toBeGreaterThan(100);
 await go(last.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.active-study')).toBeVisible();await page.locator('[data-action="study-exit"]').click();
 await expect(page.locator('.decktile').last()).toBeVisible();await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(y-40);
});

test('saving on the way out of deck editing continues to the chosen sidebar page',async({page})=>{
 await open(page);await make(page,'deck','Leave to trash');await startEditor(page);await page.locator('#frontEditor').fill('Q');await page.locator('#backEditor').fill('A');await save(page);
 await page.locator('[data-nav="trash"]').click();await expect(page.locator('#modalTitle')).toHaveText('변경사항을 저장할까요?');await page.locator('#modalOK').click();
 await expect(page.locator('#main h1')).toHaveText('휴지통');await page.locator('[data-nav="home"]').click();await expect(page.locator('.decktile h3')).toHaveText('Leave to trash');
});

test('leaving deck editing from the sidebar saves and then goes where it was asked',async({page})=>{
 await open(page);await make(page,'deck','Nav save');await startEditor(page);await page.locator('#frontEditor').fill('Q');await page.locator('#backEditor').fill('A');await save(page);
 await page.locator('#sidebar [data-nav="trash"]').click();await expect(page.locator('#modalTitle')).toHaveText('변경사항을 저장할까요?');await page.locator('#modalOK').click();
 await expect(page.locator('#main h1')).toHaveText('휴지통');await page.locator('#sidebar [data-nav="home"]').click();await expect(page.locator('.decktile').filter({hasText:'Nav save'})).toHaveCount(1);
});

test('card navigator offers a way back to where studying had got to',async({page})=>{
 await open(page);await make(page,'deck','Resume');for(const n of ['R1','R2','R3','R4']){await startEditor(page);await page.locator('#frontEditor').fill(n);await page.locator('#backEditor').fill('A');await save(page)}await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));for(let i=0;i<2;i++){await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await expect(page.locator('.study-position')).toHaveText((i+2)+' / 4')}
 await expect(page.locator('.study-position')).toHaveText('3 / 4');await page.locator('[data-action="study-jump-open"]').click();await expect(page.locator('.jump-resume')).toHaveCount(0);
 await page.locator('.jump-item[data-index="0"]').click();await expect(page.locator('.study-position')).toHaveText('1 / 4');
 await page.locator('[data-action="study-jump-open"]').click();await expect(page.locator('.jump-resume')).toContainText('3번');await expect(page.locator('.jump-item.resume-here')).toHaveAttribute('data-index','2');
 await page.locator('.jump-resume').click();await expect(page.locator('.study-position')).toHaveText('3 / 4');await expect(page.locator('.prompt')).toHaveText('R3');
});
test('앞 카드를 보는 중에 다음은 한 장씩 가고, 하던 카드 버튼(D)이 풀던 카드로 돌아간다 (2026-12-30)',async({page})=>{
 await page.setViewportSize({width:1280,height:820});await open(page);const cards=Array.from({length:7},(_,i)=>plainCard('c'+(i+1),'a','문제 '+(i+1)));await seedState(page,{decks:[plainDeck('a','덱')],cards,ratings:Object.fromEntries(['c1','c2','c3','c4'].map(k=>[k,'known']))});
 const pos=page.locator('.study-position'),back=page.locator('[data-action="study-resume"]'),cell=i=>page.evaluate(i=>document.querySelectorAll('.cs-cell')[i].click(),i)/* found and pressed in one go: a redraw in between left the old square in hand (GitHub, Release 538) */,at=n=>expect(pos).toHaveText(n+' / 7');await page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]').evaluate(e=>{e.click();setTimeout(()=>e.parentElement.querySelector('.study-how [data-as=""]')?.click(),300)});await at(5);await expect(back).toHaveCount(0);
 const next=page.locator('.nav-arrow:is([data-action="study-next"],[data-action="study-skip"])'),left=async()=>Math.round((await next.boundingBox()).x);await page.waitForTimeout(700);const x=await left();for(const n of [4,3,2]){await page.keyboard.press('q');await at(n)}await expect(back).toHaveText('하던 카드');expect(await left()).toBe(x);
 // the learned cards are no longer jumped over; a card answered again on the way does not end the looking back
 await page.keyboard.press('t');await at(3);await page.keyboard.press('w');await expect(page.locator('.study-middle.is-rated')).toBeVisible();await page.waitForTimeout(400);await page.keyboard.press('r');await at(4);await expect(back).toBeVisible();
 await page.keyboard.press('d');await at(5);await expect(back).toHaveCount(0);await expect(page.locator('.study-star-control .star-on')).toHaveCount(0);await page.keyboard.press('s');await expect(page.locator('.study-star-control .star-on')).toHaveCount(1);
 // looking further on moves nothing either, until a card there is answered; ‹ › up to the card itself takes the button away
 await page.keyboard.press('t');await at(6);await expect(back).toHaveCount(0);await cell(0);await at(1);await cell(6);await at(7);await page.keyboard.press('q');await at(6);await expect(back).toHaveCount(0);
 await cell(4);await at(5);await back.click();await at(6);
 // a card taken out while looking back: the card being studied is still the same one
 await cell(1);await at(2);await openOpts(page);await page.locator('.study-options [data-action="study-delete"]').evaluate(e=>e.click());await page.locator('#modalOK').click();await expect(pos).toHaveText('2 / 6');await expect(back).toBeVisible();await back.click();await expect(page.locator('.prompt')).toHaveText('문제 6')});
test('selection bar: 복사 → 붙여넣기 in another folder, and holding a dragged deck on 홈으로 moves it out of the folder',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await open(page);await make(page,'folder','Box');await make(page,'deck','Copy me');await addBasic(page,'Q','A');await finishDeck(page,{manual:true});
 await page.locator('#main [data-action="select-mode"]').click();await expect(page.locator('.selectionbar [data-action="bulk-color"]')).toHaveCount(0);await expect(page.locator('.selectionbar [data-action="bulk-star"]')).toHaveCount(0);
 await page.locator('.decktile input[data-select]').first().check();await page.locator('.selectionbar [data-action="clip-copy"]').click();await expect(page.locator('.selectionbar')).toHaveCount(0);
 await page.locator('.foldertile .folder-open').click();await expect(page.locator('.folder-back')).toBeVisible();await page.locator('[data-action="clip-paste"]').click();await expect(page.locator('.decktile')).toHaveCount(1);await expect(page.locator('.decktile h3').first()).toContainText('Copy me');
 const grip=page.locator('.decktile h3').first(),back=page.locator('.folder-back');const g=await grip.boundingBox(),b=await back.boundingBox();
 await page.mouse.move(g.x+g.width/2,g.y+g.height/2);await page.mouse.down();await page.mouse.move(g.x+20,g.y+20,{steps:4});await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:8});await expect(back).toHaveClass(/spring-wait/);
 await page.waitForTimeout(1300);await page.mouse.up();await expect(page.locator('.heading-path')).toHaveText('홈');await expect(page.locator('#main .decktile')).toHaveCount(2)});
test('JSON import with an empty choice keeps the answer, choice notes and choice photos together (number and text answers)',async({page})=>{
 await open(page);const px='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
 const cards=[{type:'mcq',front:'number',options:['','A','B','C'],correctIndices:[1],optionNotes:['','noteA','noteB',''],optionMedia:[[],[px],[],[]]},{type:'mcq',front:'text',options:['A','','B'],answer:'B',optionNotes:['','','noteB'],optionMedia:[[],[],[px]]}];
 await page.evaluate(text=>{const d=new DataTransfer();d.items.add(new File([text],'blank.json'));document.dispatchEvent(new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true}))},JSON.stringify(cards));
 await expect(page.locator('#toast')).toContainText('카드 2장');
 const saved=()=>page.evaluate(()=>new Promise(r=>{const q=indexedDB.open('dailycards',1);q.onsuccess=()=>{const g=q.result.transaction('data').objectStore('data').get('v2:guest');g.onsuccess=()=>{q.result.close();r((g.result?.cards||[]).map(c=>[c.front,c.options,c.correctIndex,c.optionNotes,c.optionMedia.map(l=>l.length)]))}}}));
 await expect.poll(saved).toEqual([['number',['A','B','C'],0,['noteA','noteB',''],[1,0,0]],['text',['A','B'],1,['','noteB'],[0,1]]]);
});
test('JSON export from home selection, deck editing selection and the study share button',async({page})=>{
 await open(page);await make(page,'deck','Export me');for(const n of ['A','B'])await addBasic(page,'Q'+n,'Ans'+n);await finishDeck(page,{manual:true});
 await page.locator('#main [data-action="select-mode"]').click();await page.locator('.decktile input[data-select]').first().check();
 const [dl]=await Promise.all([page.waitForEvent('download'),(async()=>{await page.locator('.selectionbar [data-action="share-selected"]').click();await expect(page.locator('[data-export="text"]')).toBeVisible();await page.locator('[data-export="json"]').click()})()]);expect(dl.suggestedFilename()).toBe('Export me.json');
 const data=JSON.parse((await import('node:fs')).readFileSync(await dl.path(),'utf8'));expect(data.format).toBe('daily-cards');expect(data.cards.map(c=>c.front)).toEqual(['QA','QB']);expect(data.cards[0].back).toBe('AnsA');
 await page.locator('#main [data-action="select-mode"]').last().click();await expect(page.locator('.decktile input[data-select]')).toHaveCount(0);await page.waitForTimeout(300);
 const [dl3]=await Promise.all([page.waitForEvent('download'),(async()=>{await press(page.locator('.decktile [data-action="deck-export"]'));await page.locator('[data-export="json"]').click()})()]);expect(JSON.parse((await import('node:fs')).readFileSync(await dl3.path(),'utf8')).cards).toHaveLength(2);
 await expect(page.locator('#modal')).not.toBeVisible();await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.active-study')).toBeVisible();await act(page,'study-share');await expect(page.locator('#modal [data-share]')).toHaveCount(5);
 // the card as a picture in the PDF sheet layout (2026-12-19)
 const [png]=await Promise.all([page.waitForEvent('download'),page.locator('#modal [data-share="img-file"]').click()]);const bytes=(await import('node:fs')).readFileSync(await png.path());expect(bytes.subarray(1,4).toString()).toBe('PNG');expect(bytes.length).toBeGreaterThan(3000);await expect(page.locator('#cardShot')).toHaveCount(0);
 await act(page,'study-share');await expect(page.locator('#modal [data-share]')).toHaveCount(5);
 const [dl2]=await Promise.all([page.waitForEvent('download'),page.locator('#modal [data-share="json-file"]').click()]);const one=JSON.parse((await import('node:fs')).readFileSync(await dl2.path(),'utf8'));expect(one.cards).toHaveLength(1);expect(one.cards[0].front).toBe('QA');
});
test.describe('touch screens',()=>{test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
 test('swiping the study card moves to the next and previous card',async({page})=>{
  await open(page);await make(page,'deck','Swipe');for(const n of ['1','2'])await addBasic(page,'Q'+n,'A'+n);await finishDeck(page,{manual:true});
  await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.study-position')).toHaveText('1 / 2');
  const swipe=dx=>page.evaluate(dx=>{const q=document.querySelector('.active-study>.study-stage>.question'),t=(x,y)=>new Touch({identifier:1,target:q,clientX:x,clientY:y});q.dispatchEvent(new TouchEvent('touchstart',{touches:[t(200,400)],changedTouches:[t(200,400)],bubbles:true}));let follow='';for(let i=1;i<=6;i++){q.dispatchEvent(new TouchEvent('touchmove',{touches:[t(200+dx*i/6,402)],changedTouches:[t(200+dx*i/6,402)],bubbles:true,cancelable:true}));if(i===3)follow=q.style.transform+(document.querySelector('.swipe-peek-stage>.question')?' peek':'')}q.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[t(200+dx,404)],bubbles:true}));return follow},dx);
  expect(await swipe(-160)).toMatch(/translateX\(-.*peek/); /* the card follows the finger, the real next card rides beside it */await expect(page.locator('.study-position')).toHaveText('2 / 2');await swipe(160);await expect(page.locator('.study-position')).toHaveText('1 / 2');
 });
});
test('clicking a trash entry shows everything inside it and folds back',async({page})=>{
 await open(page);await make(page,'deck','Peek');await addBasic(page,'Peek question','Peek answer');await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await act(page,'study-delete');await page.locator('#modalOK').click();await page.locator('[data-action="study-exit"]').click();await navTo(page,'trash');
 await expect(page.locator('.trash-detail')).toHaveCount(0);await page.locator('.trash-body').first().click();
 await expect(page.locator('.trash-detail')).toBeVisible();await expect(page.locator('.td-line')).toContainText('Peek question');await page.locator('.td-line').click();await expect(page.locator('.trash-detail .td-front')).toHaveText('Peek question');await expect(page.locator('.trash-detail .td-back')).toContainText('Peek answer');await expect(page.locator('.td-line')).toContainText('1번째');
 await page.locator('.trash-body').first().click();await expect(page.locator('.trash-detail')).toHaveCount(0);
});

test('picking choices in a scrolled multi-answer question never moves the picked choice, also when it gets graded',async({page})=>{
 await page.setViewportSize({width:1280,height:600});await open(page);await make(page,'deck','Scroll keep');await startEditor(page);await page.locator('#cardType').selectOption('mcq');
 await page.locator('#frontEditor').fill('Choose all. '+'long stem '.repeat(60));await page.locator('#choices').fill(Array.from({length:8},(_,i)=>'Choice '+(i+1)+' '+'wordy '.repeat(14)).join('\n'));await page.locator('#correctChoice').fill('2, 5, 7');await page.locator('#explanation').fill('why '.repeat(60));await save(page);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));const body=page.locator('.study-question-body');await body.evaluate(e=>e.scrollTop=e.scrollHeight);await page.waitForTimeout(200);
 const top=i=>page.locator('[data-action="study-choice"][data-index="'+i+'"]').evaluate(e=>Math.round(e.getBoundingClientRect().top));
 for(const i of [6,4,0]){const before=await top(i);await page.locator('[data-action="study-choice"][data-index="'+i+'"]').evaluate(e=>e.click());await page.waitForTimeout(1000);expect(Math.abs(await top(i)-before)).toBeLessThan(3)}
 await expect(page.locator('.study-feedback')).toContainText('오답입니다');
});

test('every study session shows what was already checked in the card squares (also 오답 복습)',async({page})=>{
 await open(page);await make(page,'deck','Strip memory');await addBasic(page,'Q1','A1');await addBasic(page,'Q2','A2');await finishDeck(page,{manual:true});
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));for(const r of ['missed','known']){await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="'+r+'"]').click();}
 await page.locator('[data-action="study-exit"]').click().catch(()=>{});await navTo(page,'home');
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="missed"]'));await expect(page.locator('.prompt')).toHaveText('Q1');await expect(page.locator('.card-strip .cs-missed')).toHaveCount(1);
 await page.locator('[data-action="study-exit"]').click();await page.reload();await expect(page.locator(DECK+' .study-main')).toBeDisabled();await expect(page.locator(DECK+' .study-what[data-mode="restart"]')).toBeEnabled(); // all checked: nothing to resume, 처음부터 학습 starts over
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="missed"]'));await expect(page.locator('.card-strip .cs-missed')).toHaveCount(1);await expect(page.locator('.card-strip .cs-fresh')).toHaveCount(0);
});

test('다른 덱에서 가져오기 keeps 내 드라이브 and 공유 드라이브 in separate boxes',async({page})=>{
 await page.setViewportSize({width:1280,height:850});await open(page);
 const state={schema:2,folders:[{id:'sf',name:'공유 폴더',parentId:null,color:'#4f8ff7',shared:true,star:false}],decks:[{id:'sd',name:'공유 덱',folderId:'sf',color:'#57c84d',description:'',shared:true},{id:'md',name:'내 덱',folderId:null,color:'#57c84d',description:''},{id:'od',name:'다른 내 덱',folderId:null,color:'#57c84d',description:''}],
  cards:[{id:'c1',deckId:'sd',type:'basic',front:'Shared Q1',back:'A1',frontMedia:[],backMedia:[]},{id:'m1',deckId:'md',type:'basic',front:'Mine',back:'M',frontMedia:[],backMedia:[]},{id:'o1',deckId:'od',type:'basic',front:'Other mine',back:'O',frontMedia:[],backMedia:[]}],
  ratings:{},events:[],trash:[],media:{},settings:{sort:'manual',layout:'grid',theme:'system'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();
 await navTo(page,'home');await press(page.locator('.decktile').filter({has:page.getByRole('heading',{name:'내 덱',exact:true})}).locator('[data-action="open-deck"]'));await page.locator('[data-action="work-copy"]').first().click();
 const mine=page.locator('.shelf-zone-mine'),shared=page.locator('.shelf-zone-shared');await expect(mine).toContainText('내 드라이브');await expect(mine).toContainText('다른 내 덱');await expect(mine).not.toContainText('공유 폴더');
 await expect(shared).toContainText('공유 드라이브');await expect(shared).toContainText('공유 폴더');await expect(shared).not.toContainText('다른 내 덱');
 expect(await page.evaluate(()=>getComputedStyle(document.querySelector('.shelf-zone-shared')).backgroundColor!==getComputedStyle(document.querySelector('.shelf-zone-mine')).backgroundColor)).toBeTruthy();
});

test('the admin edits shared-drive cards in place and the change is written to the shared drive',async({page})=>{
 await page.setViewportSize({width:1280,height:850});await open(page);
 await page.evaluate(async()=>{const st={schema:2,folders:[],decks:[{id:'sd',name:'공유 덱',folderId:null,color:'#57c84d',description:'',sourceId:'orig'}],cards:[{id:'c1',deckId:'sd',type:'basic',front:'Old front',back:'Back',frontMedia:[],backMedia:[]},{id:'c2',deckId:'sd',type:'basic',front:'Second',back:'B2',frontMedia:[],backMedia:[]}],ratings:{},events:[],trash:[],media:{},settings:{}};
  window.__shared={revision:1,state:st,writes:0};
  await window.__dcUseSharedDrive({isAdmin:true,email:'admin@test',read:async()=>({revision:window.__shared.revision,manifest:null,state:structuredClone(window.__shared.state)}),head:async()=>window.__shared.revision,
   write:async(state,base)=>{if(base.revision!==window.__shared.revision)throw Error('stale');window.__shared={revision:base.revision+1,state:structuredClone(state),writes:window.__shared.writes+1};return{revision:window.__shared.revision,manifest:null,state}}})});
 await navTo(page,'shared');const sec=page.locator('.shared-section');await expect(sec.locator('.decktile')).toHaveCount(1);await expect(sec.locator('[data-action="open-deck"]')).toHaveCount(1);
 await go(sec.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('Old front');await expect(page.locator('[data-action="study-edit"]')).toHaveCount(1);
 await act(page,'study-edit');await page.locator('#quick-front').fill('New front');await page.locator('#modalOK').click();await expect(page.locator('.prompt')).toHaveText('New front');
 await expect.poll(()=>page.evaluate(()=>window.__shared.state.cards.find(c=>c.id==='c1')?.front)).toBe('New front');
 const sh=await page.evaluate(()=>window.__shared);expect(sh.writes).toBe(1);expect(sh.state.decks[0].sourceId).toBe('orig');expect(sh.state.decks[0].shared).toBeUndefined();expect(sh.state.decks[0].studySettings).toBeUndefined();expect(sh.state.cards).toHaveLength(2);
 // deck edit works on the shared deck too
 await page.locator('[data-action="study-exit"]').click();await navTo(page,'shared');await press(page.locator('.shared-section [data-action="open-deck"]'));await addBasic(page,'Added by admin','A3');await finishDeck(page);
 await expect.poll(()=>page.evaluate(()=>window.__shared.state.cards.length)).toBe(3);expect(await page.evaluate(()=>window.__shared.state.cards.some(c=>c.front==='Added by admin'&&c.deckId==='sd'))).toBeTruthy();
 await expect(page.locator('.shared-section .decktile')).toHaveCount(1);await expect(page.locator('.deckgrid[data-group="deck"] .decktile')).toHaveCount(1);await navTo(page,'home');await expect(page.locator('.deckgrid[data-group="deck"] .decktile')).toHaveCount(0);
});
test('오류 신고: written with a picture and sent; the admin alone has 신고함, settles, copies and deletes (2026-12-28)',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.context().grantPermissions(['clipboard-read','clipboard-write']);await open(page);
 const drive=admin=>page.evaluate(async admin=>{window.__rep??=[];const R=await import('/v2/reports.mjs'),empty={schema:2,folders:[],decks:[],cards:[],ratings:{},events:[],trash:[],media:{},settings:{}},rows=window.__rep;
  await window.__dcUseSharedDrive({isAdmin:admin,email:'x@test',read:async()=>({revision:1,manifest:null,state:structuredClone(empty)}),head:async()=>1,write:async()=>{},reports:{send:async r=>{rows.unshift({...r,shotData:r.shot,shot:!!r.shot,id:'r'+rows.length,uid:'u1',at:Date.now(),status:'new'})},fresh:async()=>rows.filter(r=>r.status==='new').length,list:async()=>rows.map(r=>({...r})),shot:async id=>rows.find(r=>r.id===id).shotData,settle:async(id,d)=>{rows.find(r=>r.id===id).status=d?'done':'new'},remove:async row=>{rows.splice(rows.findIndex(r=>r.id===row.id),1)}}})},admin);
 await drive(false);await navTo(page,'settings');await expect(page.locator('[data-nav="reports"]')).toHaveCount(0);await page.locator('[data-action="report-open"]').click();const form=page.locator('.report-form');await expect(form).toBeVisible();
 await form.locator('.report-send').click();await expect(form.locator('.report-bad')).toContainText('적어 주세요');await form.locator('textarea').fill('덱을 눌러도 안 열려요');await page.locator('#reportFile').setInputFiles({name:'s.png',mimeType:'image/png',buffer:bluePng(200,100)});await expect(form.locator('.report-shot img')).toBeVisible();await form.locator('summary').click();await expect(form.locator('details')).toContainText('보던 화면: 설정');
 expect(await form.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);await form.locator('.report-send').click();await expect(page.locator('#toast')).toContainText('신고를 보냈어요');await expect(form).toHaveCount(0).catch(()=>expect(page.locator('dialog[open]')).toHaveCount(0));
 const sent=await page.evaluate(()=>window.__rep[0]);expect(sent.text).toBe('덱을 눌러도 안 열려요');expect(sent.shotData).toMatch(/^data:image\/jpeg/);expect(sent.where).toBe('설정');expect(JSON.stringify({...sent,shotData:''})).not.toContain('@');
 // the admin
 await drive(true);await navTo(page,'home');await navTo(page,'reports');const row=page.locator('.report');await expect(row).toHaveCount(1);await expect(row).toContainText('덱을 눌러도 안 열려요');await expect(page.locator('[data-nav="reports"] small')).toHaveText('1');await row.locator('[data-action="reports-shot"]').click();await expect(row.locator('.report-pic')).toBeVisible();
 await page.locator('.report-tools [data-action="reports-copy"]').click();await expect(page.locator('#toast')).toContainText('1건을 복사');expect(await page.evaluate(()=>navigator.clipboard.readText())).toContain('덱을 눌러도 안 열려요');expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);
 await row.locator('[data-action="reports-settle"]').click();await expect(row).toHaveCount(0);await page.locator('[data-action="reports-view"][data-value="done"]').click();await expect(row).toHaveCount(1);await row.locator('[data-action="reports-remove"]').click();await page.locator('#modalOK').click();await expect(row).toHaveCount(0);expect(await page.evaluate(()=>window.__rep.length)).toBe(0)});
test('공유 드라이브: the admin edits it like their own drive — names, folders, new decks, order, selection; everyone else only reads (2026-12-28)',async({page})=>{test.setTimeout(30000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:1280,height:850});await open(page);await seedState(page,{decks:[plainDeck('mine','내 덱')],cards:[plainCard('m1','mine','내 문제')]});
 const use=admin=>page.evaluate(async admin=>{const card=(id,deckId)=>({id,deckId,type:'basic',front:id,back:'답',frontMedia:[],backMedia:[]}),st={schema:2,folders:[{id:'sf',name:'공유 폴더',parentId:null,color:'none'}],decks:[{id:'s1',name:'나 덱',folderId:null,color:'none',description:'설명'},{id:'s2',name:'가 덱',folderId:null,color:'none',description:''}],cards:[card('c1','s1'),card('c2','s2')],ratings:{},events:[],trash:[],media:{},settings:{}};window.__sh={revision:(window.__sh?.revision||0)+1,state:st};
  await window.__dcUseSharedDrive({isAdmin:admin,email:'x@test',read:async()=>({revision:window.__sh.revision,manifest:null,state:structuredClone(window.__sh.state)}),head:async()=>window.__sh.revision,write:async(state,base)=>{window.__sh={revision:base.revision+1,state:structuredClone(state)};return{revision:base.revision+1,manifest:null,state}}})},admin),server=()=>page.evaluate(()=>({f:window.__sh.state.folders.map(x=>x.name+(x.parentId?'<':'')),d:window.__sh.state.decks.map(x=>x.name+':'+(window.__sh.state.folders.find(f=>f.id===x.folderId)?.name||'')),shared:window.__sh.state.decks.some(x=>'shared' in x)}));
 // not the admin: nothing to press
 await use(false);await navTo(page,'shared');const sec=page.locator('#main');await expect(sec.locator('.decktile')).toHaveCount(2);await expect(page.locator('#newFolder,#newDeck,.select-toggle')).toHaveCount(0);await expect(sec.locator('.deck-inline-edit')).toHaveCount(0);await expect(sec.locator('[data-action="edit-item"],[data-action="pick-color"],[data-action="duplicate"]')).toHaveCount(0);
 await use(true);await navTo(page,'home');await navTo(page,'shared');await expect(page.locator('#newDeck')).toBeVisible();
 // the name, pressed and typed
 const name=sec.locator('[data-item-id="s1"] h3');await name.dblclick();await expect(page.locator('.deck-inline-input')).toHaveCount(1);await page.keyboard.press('ControlOrMeta+a');await page.keyboard.type('다 덱');await page.keyboard.press('Enter');await expect.poll(async()=>(await server()).d).toEqual(['다 덱:','가 덱:']);
 // order alone
 await page.locator('[data-action="sort-library"][data-value="name"]').click();await expect.poll(async()=>(await server()).d).toEqual(['가 덱:','다 덱:']);
 // a new folder, a deck moved into it by 선택
 await page.locator('#newFolder').click();await page.locator('#itemName').fill('새 공유 폴더');await page.locator('#modalOK').click();await expect.poll(async()=>(await server()).f).toEqual(['공유 폴더','새 공유 폴더']);
 await page.locator('.select-toggle').click();await sec.locator('[data-item-id="s1"] input[type=checkbox]').evaluate(e=>e.click());await page.locator('[data-action="bulk-move"]').click();await expect(page.locator('#target option')).toHaveText(['폴더를 고르세요','공유 폴더','새 공유 폴더']);await page.locator('#target').selectOption({label:'새 공유 폴더'});await page.locator('#modalOK').click();await expect.poll(async()=>(await server()).d).toEqual(['가 덱:','다 덱:새 공유 폴더']);
 if(await page.locator('.selectionbar').isVisible())await page.locator('.selectionbar [data-action="select-mode"]').click();
 // a new deck written inside the folder
 await sec.locator('.foldertile').filter({hasText:'새 공유 폴더'}).locator('.folder-open').click();await page.locator('#newDeck').click();await page.locator('.deck-menu [data-action="direct-create"]').click();await page.locator('#workName').fill('안에서 만든 덱');await addBasic(page,'새 문제','새 답');await finishDeck(page);await expect.poll(async()=>(await server()).d.length).toBe(3);expect((await server()).d[2]).toBe('안에서 만든 덱:새 공유 폴더');
 // taken down together; mine was never touched, and the server's copy holds no private mark
 await navTo(page,'home');await expect(sec.locator('.deckgrid[data-group="deck"] .decktile')).toHaveCount(1);await navTo(page,'shared');await page.locator('.crumb [data-action="open-folder"][data-id=""]').last().click();await page.locator('.select-toggle').click();await sec.locator('.foldertile').filter({hasText:'새 공유 폴더'}).locator('input[type=checkbox]').evaluate(e=>e.click());await page.locator('.selectionbar [data-action="bulk-delete"]').click();await page.locator('#modalOK').click();await expect.poll(async()=>(await server()).d).toEqual(['가 덱:']);expect((await server()).shared).toBe(false);
 await navTo(page,'home');await expect(sec.locator('.deckgrid[data-group="deck"] .decktile')).toHaveCount(1);await expect(sec.locator('.deckgrid[data-group="deck"] .decktile')).toContainText('내 덱');expect(errors).toEqual([])});
test('평생 로딩: a page put away while it writes lets go of the storage; the app opened next in the tab starts and has the answers, and a page that comes back goes on writing (2026-12-28)',async({page,context})=>{test.setTimeout(40000);page.setDefaultTimeout(6000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:1280,height:850});await open(page);await seedState(page,{decks:[plainDeck('d','덱')],cards:[1,2,3,4].map(i=>plainCard('k'+i,'d','문제'+i))});
 const saved=()=>page.evaluate(()=>new Promise((ok,no)=>{const t=setTimeout(()=>ok('막힘'),3000);const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const x=r.result.transaction('data','readwrite'),g=x.objectStore('data').get('v2:guest');x.oncomplete=()=>{clearTimeout(t);r.result.close();ok(g.result?.ratings||g.result?.state?.ratings||{})}}}));
 // what the browser tells a page it keeps frozen (the real thing: tests/webkit/simulator.mjs)
 const leave=()=>page.evaluate(()=>{dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}),back=()=>page.evaluate(()=>{delete document.hidden;dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));document.dispatchEvent(new Event('visibilitychange'))});
 const study=async()=>{await page.locator('#main .decktile:not([data-recent])[data-item-id="d"] [data-action="study"][data-mode="continue"]').evaluate(e=>{e.click();setTimeout(()=>e.parentElement.querySelector('.study-how [data-as=""]')?.click(),300)});await expect(page.locator('.active-study')).toBeVisible()},answer=async()=>{await page.locator('.active-study [data-action="study-submit"]').click();await page.locator('.active-study [data-rating="known"]').click()};
 await study();await answer();await leave();await page.waitForTimeout(700);
 expect(await saved()).not.toBe('막힘');expect((await saved()).k1).toBeUndefined();const note=await page.evaluate(()=>JSON.parse(localStorage.getItem('dc-left-note')));expect(note.key).toBe('v2:guest');expect(note.note.delta.ratings.k1[1]).toBe('known'); // nothing more is written by the page that is away
 await back();await expect.poll(async()=>(await saved()).k1).toBe('known');expect(await page.evaluate(()=>localStorage.getItem('dc-left-note'))).toBeNull();
 // away again, and this time the app is opened anew
 await answer();await leave();await page.reload();await expect(page.locator('#syncStatus')).toContainText('저장');await expect.poll(async()=>(await saved()).k2).toBe('known');expect(await page.evaluate(()=>localStorage.getItem('dc-left-note'))).toBeNull();
 // back to a page that was left before the app was opened anew in this tab: it reads afresh instead of writing its old copy
 await leave();await page.evaluate(()=>sessionStorage.setItem('dc-tab-start','another'));await Promise.all([page.waitForEvent('load'),back().catch(()=>{})]);await expect(page.locator('#syncStatus')).toContainText('저장');expect((await saved()).k2).toBe('known');expect(errors).toEqual([])});
test('올린 덱과 내 원본: an edit on either side asks once whether the other gets it too — 반영, 한쪽만, and never twice after the linked-card window (2026-12-28)',async({page})=>{test.setTimeout(40000);
 page.setDefaultTimeout(6000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:1280,height:850});await open(page);await seedState(page,{decks:[plainDeck('mine','팔 근육'),plainDeck('solo','안 올린 덱')],cards:[plainCard('m1','mine','첫 문제'),plainCard('m2','mine','둘째 문제'),plainCard('q1','solo','따로')]});
 await page.evaluate(async()=>{const card=(id,src,front)=>({id,sourceId:src,deckId:'up',type:'text',front,back:'답',frontMedia:[],backMedia:[]});window.__sh={revision:1,state:{schema:2,folders:[],decks:[{id:'up',sourceId:'mine',name:'팔 근육',folderId:null,color:'none',description:''}],cards:[card('u1','m1','첫 문제'),card('u2','m2','둘째 문제')],ratings:{},events:[],trash:[],media:{},settings:{}}};
  await window.__dcUseSharedDrive({isAdmin:true,email:'x@test',read:async()=>({revision:window.__sh.revision,manifest:null,state:structuredClone(window.__sh.state)}),head:async()=>window.__sh.revision,write:async(state,base)=>{window.__sh={revision:base.revision+1,state:structuredClone(state)};return{revision:base.revision+1,manifest:null,state}}})});
 const there=()=>page.evaluate(()=>window.__sh.state.decks.map(d=>d.name)+' | '+window.__sh.state.cards.map(c=>c.front)),title=page.locator('#modalTitle'),yes=page.locator('#modalOK'),no=page.locator('.modal-cancel'),main=page.locator('#main'),rename=async(id,name)=>{await main.locator('.decktile:not([data-recent])[data-item-id="'+id+'"] h3').dblclick();await expect(page.locator('.deck-inline-input')).toHaveCount(1);await page.keyboard.press('ControlOrMeta+a');await page.keyboard.type(name);await page.keyboard.press('Enter')};
 await navTo(page,'shared');await expect(main.locator('.decktile')).toHaveCount(1);await navTo(page,'home');
 // a deck that is not up there: no question
 await rename('solo','혼자 덱');await page.waitForTimeout(1300);await expect(page.locator('#modal')).not.toBeVisible();
 // mine → 공유
 await rename('mine','팔 근육 정리');await expect(title).toHaveText('공유 드라이브에도 반영할까요?');await expect(page.locator('#modalBody')).toContainText('이름');await expect(page.locator('#modalBody')).toContainText('모두에게 바로 보여요');await page.screenshot({path:'/tmp/occ/pair-up.png'});await yes.click();await expect.poll(there).toBe('팔 근육 정리 | 첫 문제,둘째 문제');
 await page.waitForTimeout(1200);await expect(page.locator('#modal')).not.toBeVisible();
 // 내 드라이브만
 await rename('mine','내 이름');await expect(title).toHaveText('공유 드라이브에도 반영할까요?');await no.click();await page.waitForTimeout(1200);await expect(page.locator('#modal')).not.toBeVisible();expect(await there()).toBe('팔 근육 정리 | 첫 문제,둘째 문제');
 // a new card written in the deck
 const card=async(q,a)=>{await main.locator('.decktile:not([data-recent])[data-item-id="mine"] [data-action="open-deck"]').first().evaluate(e=>e.click());await expect(page.locator('.workshop')).toBeVisible();await addBasic(page,q,a);await page.locator('[data-action="work-commit"]').click()};
 await card('셋째 문제','답 3');await expect(title).toHaveText('공유 드라이브에도 반영할까요?');await expect(page.locator('#modalBody')).toContainText('카드 1장 추가');await yes.click();await expect.poll(there).toBe('팔 근육 정리 | 첫 문제,둘째 문제,셋째 문제');
 // 공유 → mine
 await navTo(page,'shared');await rename('up','공유에서 고친 이름');await expect(title).toHaveText('내 드라이브에도 반영할까요?');await page.setViewportSize({width:390,height:844});await page.waitForTimeout(300);await page.screenshot({path:'/tmp/occ/pair-down.png'});await yes.click();await page.setViewportSize({width:1280,height:850});await expect.poll(there).toBe('공유에서 고친 이름 | 첫 문제,둘째 문제,셋째 문제');
 await navTo(page,'home');await expect(main.locator('.decktile:not([data-recent])[data-item-id="mine"] h3')).toHaveText('공유에서 고친 이름');
 // a card changed while studying: the window about linked cards asks, and nothing asks again afterwards
 await main.locator('.decktile:not([data-recent])[data-item-id="mine"] [data-action="study"][data-mode="continue"]').evaluate(e=>{e.click();setTimeout(()=>e.parentElement.querySelector('.study-how [data-as=""]')?.click(),300)});await expect(page.locator('.active-study')).toBeVisible();await act(page,'study-edit');await page.locator('#quick-front').fill('고친 첫 문제');await yes.click();await expect(title).toHaveText('수정사항을 반영할 덱');await expect(page.locator('#modalBody')).toContainText('새 카드·순서·이름·설명까지');await yes.click();await expect.poll(there).toBe('공유에서 고친 이름 | 고친 첫 문제,둘째 문제,셋째 문제');
 await page.locator('[data-action="study-exit"]').click();await page.waitForTimeout(1300);await expect(page.locator('#modal')).not.toBeVisible();expect(errors).toEqual([])});
test('공유 드라이브에 올리는 동안 얼마나 올라갔는지 창이 떠 있고, 끝나면 사라지고, 실패하면 이유가 남는다 (2026-12-28)',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);await seedState(page,{decks:[plainDeck('a','올릴 덱')],cards:[plainCard('c1','a','문제')]});
 await page.evaluate(async()=>{const empty={schema:2,folders:[],decks:[],cards:[],ratings:{},events:[],trash:[],media:{},settings:{}};window.__sh={revision:1,state:empty};window.__step={};
  await window.__dcUseSharedDrive({isAdmin:true,email:'admin@test',read:async()=>({revision:window.__sh.revision,manifest:null,state:structuredClone(window.__sh.state)}),head:async()=>window.__sh.revision,
   write:(state,base,{onProgress})=>new Promise((ok,no)=>{window.__step={pics(){onProgress({photos:true,done:1,total:2,key:'x'})},half(){onProgress({bytes:true,done:3*1048576,total:6*1048576})},done(){onProgress({finish:true});window.__sh={revision:base.revision+1,state:structuredClone(state)};ok({revision:base.revision+1,manifest:null,state})},fail(){no(Error('인터넷이 끊겼어요.'))}}})})});
 const card=page.locator('#uploadCard'),publish=async()=>{await page.evaluate(()=>{window.__step={}});await page.locator('.select-toggle').first().click();await page.locator('.decktile:not([data-recent]) input[type=checkbox]').first().evaluate(e=>e.click());await page.locator('[data-action="share-publish"]').first().evaluate(e=>e.click());await page.waitForFunction(()=>window.__step.half)};
 await publish();await expect(card).toBeVisible();await expect(card.locator('b')).toHaveText('공유 드라이브에 올리는 중');await expect(card.locator('.up-what li')).toHaveText(['올릴 덱카드 1장']);await page.evaluate(()=>window.__step.pics());await expect(card.locator('.up-step')).toHaveText('사진 올리는 중 · 1 / 2장');await expect(card.locator('.up-pct')).toHaveText('40%');await page.evaluate(()=>window.__step.half());await expect(card.locator('.up-step')).toHaveText('카드 내용 올리는 중 · 3.0MB / 6.0MB');await expect(card.locator('.up-pct')).toHaveText('85%');
 const box=await card.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(390);expect(await card.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
 await page.evaluate(()=>{window.__said=[];new MutationObserver(()=>{const t=document.querySelector('#uploadCard .up-step')?.textContent;if(t&&window.__said.at(-1)!==t)window.__said.push(t)}).observe(document.body,{subtree:true,childList:true,characterData:true});window.__step.done()});await expect(page.locator('#toast')).toContainText('공유 드라이브에 올렸어요');await expect(card).toHaveCount(0);expect(await page.evaluate(()=>window.__said.at(-1))).toBe('다 올렸어요');
 // taking it down again never says that something was put up
 await page.evaluate(()=>{window.__step={};window.__said=[];const n=document.querySelector('[data-nav="shared"]');n.click()});const tile=page.locator('.decktile:not([data-recent])');await expect(tile).toHaveCount(1);await tile.locator('[data-action="share-remove"]').first().evaluate(e=>e.click());await page.locator('#modalOK').click();await page.waitForFunction(()=>window.__step.half);await expect(card.locator('b')).toHaveText('공유 드라이브에서 내리는 중');await expect(card.locator('.up-what li')).toHaveText(['올릴 덱카드 1장']);await page.evaluate(()=>window.__step.half());if(process.env.SHOT)await page.screenshot({path:process.env.SHOT+'-down.png'});await page.evaluate(()=>window.__step.done());await expect(page.locator('#toast')).toContainText('공유 드라이브에서 내렸어요');await expect(card).toHaveCount(0);const said=await page.evaluate(()=>window.__said);expect(said.at(-1)).toBe('다 내렸어요');expect(said.join()).not.toContain('올');await page.evaluate(()=>document.querySelector('[data-nav="home"]').click());
 await publish();await page.evaluate(()=>window.__step.fail());await expect(card).toContainText('공유 드라이브에 올리지 못했어요');await expect(card.locator('.up-step')).toHaveText('인터넷이 끊겼어요.');await card.locator('.up-close').click();await expect(card).toHaveCount(0)});
test('per-choice explanations: imported from JSON, shown under each choice once answered, edited in quick edit',async({page})=>{
 await page.setViewportSize({width:1280,height:850});await open(page);await make(page,'deck','Notes');await page.locator('[data-action="attach-file"]').click();
 await page.locator('#workFile').setInputFiles({name:'n.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{type:'mcq',front:'Pick B',options:[{text:'A',explanation:'A is wrong because'},'B'],correctIndex:1,explanation:'overall'},{front:'second',back:'x'}]))});
 await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.choice-note')).toHaveCount(0);
 await page.locator('[data-action="study-choice"][data-index="0"]').evaluate(e=>e.click());await expect(page.locator('.choice[data-index="0"] .choice-note')).toHaveText('A is wrong because');await expect(page.locator('.question .answer')).toContainText('overall');
 await act(page,'study-edit');await page.locator('.quick-onote').nth(1).fill('B is right');await page.locator('#modalOK').click();
 await expect(page.locator('.choice[data-index="1"] .choice-note')).toHaveText('B is right');
});
test('folder reset clears the study records of every deck inside it (sub-folders too), with undo',async({page})=>{
 await open(page);await make(page,'folder','Block');await page.locator('.foldertile .folder-open').click();await make(page,'folder','Sub');await page.locator('.foldertile .folder-open').click();
 await make(page,'deck','Inner');await startEditor(page);await page.locator('#frontEditor').fill('Q');await page.locator('#backEditor').fill('A');await save(page);await finishDeck(page);
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await page.locator('[data-action="study-submit"]').click();await page.locator('[data-rating="known"]').click();await expect(page.getByRole('heading',{name:'학습 완료!'})).toBeVisible();await page.locator('[data-action="study-exit"]').click();
 await expect(page.locator('.decktile .deck-total')).toHaveText('1 / 1');await page.locator('#brand').click();await expect(page.locator('.heading-path')).toHaveText('홈');
 await page.locator('.foldertile .folder-open').click();await expect(page.locator('.heading-path')).toHaveText('홈 › Block');await page.locator('.library-toolbar [data-action="reset-folder"]').click();await expect(page.locator('#modalBody')).toContainText('덱 1개');await page.locator('#modalOK').click();await expect(page.locator('#toast')).toContainText('초기화');
 await page.locator('.foldertile .folder-open').click();await expect(page.locator('.decktile .deck-total')).toHaveText('0 / 1');
});
test('mid-study 랜덤 / 선지 섞기: choices re-order at once; random keeps this card, and an unanswered card is not shown first again on return',async({page})=>{
 await page.addInitScript(()=>{let x=12345;Math.random=()=>{x=(x*1103515245+12345)%2147483648;return x/2147483648}});
 await page.setViewportSize({width:1280,height:850});await open(page);await make(page,'deck','Mid switch');await page.locator('[data-action="attach-file"]').click();
 const cards=[1,2,3,4,5].map(n=>({type:'mcq',front:'Q'+n,options:['A'+n,'B'+n,'C'+n,'D'+n,'E'+n,'F'+n],correctIndex:0}));
 await page.locator('#workFile').setInputFiles({name:'m.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(cards))});await finishDeck(page,{manual:true});
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('Q1');
 const texts=()=>page.locator('.choice .choice-text').allTextContents();expect(await texts()).toEqual(['A1','B1','C1','D1','E1','F1']);
 await openOpts(page);await page.locator('.study-options [data-pref="shuffleChoices"]').evaluate(e=>e.click());await expect.poll(async()=>(await texts()).join()).not.toBe('A1,B1,C1,D1,E1,F1');expect([...await texts()].sort()).toEqual(['A1','B1','C1','D1','E1','F1']);
 await page.locator('.study-options [data-pref="shuffleChoices"]').evaluate(e=>e.click());await expect.poll(async()=>(await texts()).join()).toBe('A1,B1,C1,D1,E1,F1');
 // 랜덤 on: Q1 stays on screen; leave without answering and come back: a different card comes first
 await page.locator('.study-options [data-pref="random"]').evaluate(e=>e.click());await expect(page.locator('.prompt')).toHaveText('Q1');await expect(page.locator('.study-options [data-pref="random"]')).toBeChecked();
 await page.locator('[data-action="study-exit"]').click();await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).not.toHaveText('Q1');await expect(page.locator('.study-options [data-pref="random"]')).toBeChecked();
 // answered before leaving: the next visit starts at the next unanswered card, and the answered one stays checked
 const first=await page.locator('.prompt').textContent();await page.locator('[data-action="study-choice"][data-index="0"]').evaluate(e=>e.click());await expect(page.locator('.study-feedback')).toContainText('정답');
 await page.locator('[data-action="study-exit"]').click();await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).not.toHaveText(first);await expect(page.locator('.card-strip')).toHaveCount(0); // 랜덤: no strip — the position button sits up top
await expect(page.locator('.study-heading .study-jump-open')).toBeVisible();
});
test('▶ 학습 keeps the deck numbers, starts at the first unchecked card and 다음 skips checked ones; the finish screen offers the cards left',async({page})=>{
 await open(page);await make(page,'deck','Order');for(const q of ['A','B','C','D'])await addBasic(page,q,q+'!');await finishDeck(page,{manual:true});
 const rate=async r=>{await page.locator('[data-action="study-submit"]').click();await page.locator('[data-rating="'+r+'"]').click()};
 await go(page.locator(DECK+' [data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('A');await rate('known');await expect(page.locator('.prompt')).toHaveText('B');
 await page.locator('[data-action="study-skip"]').click();await expect(page.locator('.prompt')).toHaveText('C');await rate('known');await expect(page.locator('.prompt')).toHaveText('D');await page.locator('[data-action="study-exit"]').click();
 await go(page.locator(DECK+' [data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('B');await expect(page.locator('.study-position')).toHaveText('2 / 4');await expect(page.locator('.card-strip .cs-cell span')).toHaveText(['1','2','3','4']);await expect(page.locator('.card-strip .cs-cell').nth(0)).toHaveClass(/cs-known/);
 await rate('missed');await expect(page.locator('.prompt')).toHaveText('D');await expect(page.locator('.study-position')).toHaveText('4 / 4'); // C was already checked
 await page.locator('[data-action="study-skip"]').click();await expect(page.getByRole('heading',{name:'여기까지 학습했어요'})).toBeVisible();await expect(page.locator('.summary-view button.primary')).toHaveText('▶ 이어서 학습 · 1장');await expect(page.locator('[data-action="study-deck-missed"]')).toContainText('1장');
 await page.locator('[data-action="study-deck-continue"]').click();await expect(page.locator('.prompt')).toHaveText('D');await expect(page.locator('.study-position')).toHaveText('4 / 4');
});
test('turning on 정답 시 자동 이동 on a quiz already answered right moves on at once; a wrong one stays',async({page})=>{
 await open(page);await make(page,'deck','Late auto');await page.locator('[data-action="attach-file"]').click();
 await page.locator('#workFile').setInputFiles({name:'a.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{type:'mcq',front:'Q1',options:['A','B'],correctIndex:0},{type:'mcq',front:'Q2',options:['A','B'],correctIndex:0},{front:'Q3',back:'x'}]))});
 await expect(page.locator('.cardrow')).toHaveCount(3);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await openOpts(page);const sw=page.locator('.study-options [data-pref="autoCorrectQuiz"]');await expect(sw).not.toBeChecked();
 await page.locator('[data-action="study-choice"][data-index="1"]').evaluate(e=>e.click());await expect(page.locator('.study-feedback')).toContainText('오답');
 await sw.evaluate(e=>e.click());await expect(sw).toBeChecked();await page.waitForTimeout(300);await expect(page.locator('.prompt')).toHaveText('Q1'); // wrong: stays
 await sw.evaluate(e=>e.click());await expect(sw).not.toBeChecked();await page.waitForTimeout(300);await page.locator('[data-action="study-skip"],[data-action="study-next"]').first().click();await expect(page.locator('.prompt')).toHaveText('Q2');await page.waitForTimeout(300);
 await page.locator('[data-action="study-choice"][data-index="0"]').evaluate(e=>e.click());await expect(page.locator('.study-feedback')).toContainText('정답');await expect(page.locator('.prompt')).toHaveText('Q2');
 await sw.evaluate(e=>e.click());await expect(page.locator('.prompt')).toHaveText('Q3');
});
test('rated dock buttons can be dragged into a new order that is remembered',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);await make(page,'deck','Dock order');await page.locator('[data-action="attach-file"]').click();
 await page.locator('#workFile').setInputFiles({name:'a.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{front:'Q1',back:'a'},{front:'Q2',back:'b'}]))});await expect(page.locator('.cardrow')).toHaveCount(2);await finishDeck(page,{manual:true});
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await page.locator('[data-action="study-submit"],[data-action="study-reveal"]').first().click();
 const order=()=>page.locator('.study-middle .dock-item').evaluateAll(e=>e.map(x=>x.dataset.dock).join());await expect.poll(order).toBe('retry,missed,known');
 const a=await page.locator('.dock-item[data-dock="known"]').boundingBox(),b=await page.locator('.dock-item[data-dock="retry"]').boundingBox();
 await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();for(let i=1;i<=10;i++)await page.mouse.move(a.x+a.width/2-(a.x-b.x)*i/10,a.y+a.height/2);await page.mouse.up();
 await expect.poll(order).toBe('known,retry,missed');await expect(page.locator('.flash-q')).toContainText('Q1'); // dragging is not a click
 await page.locator('[data-rating="missed"]').click();await expect(page.locator('.flash-q,.prompt').first()).toContainText('Q2');await page.locator('[data-action="study-submit"],[data-action="study-reveal"]').first().click();await expect.poll(order).toBe('known,retry,missed');
 await page.reload();await expect(page.locator('.active-study')).toBeVisible(); /* by itself (2026-12-24) */if(!await page.locator('.study-middle.is-rated').count())await page.locator('[data-action="study-submit"],[data-action="study-reveal"]').first().click();await expect.poll(order).toBe('known,retry,missed');
});
test('a shared folder page shows its whole summary line (the sticky bar does not paint over it)',async({page})=>{
 await page.setViewportSize({width:1280,height:850});await open(page);
 await page.evaluate(async()=>{const st={schema:2,folders:[{id:'sf',name:'소흡 2차 강화',parentId:null,color:'none'}],decks:[{id:'sd',name:'공유 덱',folderId:'sf',color:'#57c84d',description:''}],cards:[{id:'c1',deckId:'sd',type:'basic',front:'Q',back:'A',frontMedia:[],backMedia:[]}],ratings:{},events:[],trash:[],media:{},settings:{}};
  await window.__dcUseSharedDrive({isAdmin:false,email:'u@test',read:async()=>({revision:1,manifest:null,state:structuredClone(st)}),head:async()=>1,write:async()=>{throw Error('no')}})});
 await navTo(page,'shared');await page.locator('.shared-section [data-action="open-folder"]').first().click();const stats=page.locator('.home-stats');await expect(stats).toContainText('학습 기록은 나만');
 const covered=await stats.evaluate(p=>{const r=p.getBoundingClientRect(),x=r.left+8,y=r.bottom-3,el=document.elementFromPoint(x,y);return el&&!p.contains(el)&&el!==p.parentElement&&getComputedStyle(el.closest('.sticky-tools')||document.body).backgroundColor!=='rgba(0, 0, 0, 0)'?el.className:''});expect(covered).toBe('');
 await page.screenshot({path:'test-results/shared-folder-head.png',clip:{x:200,y:60,width:1080,height:200}});
});
test('no AI asking: no ✦ on the card, no AI choice in settings; wrong answers are only copied',async({page,context})=>{
 await context.grantPermissions(['clipboard-read','clipboard-write']).catch(()=>{});await page.setViewportSize({width:1280,height:850});await open(page);
 await page.evaluate(()=>{window.__opened=[];window.open=(u)=>{window.__opened.push(u);return {}}});
 await make(page,'deck','No AI');await page.locator('[data-action="attach-file"]').click();
 await page.locator('#workFile').setInputFiles({name:'a.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{type:'mcq',front:'PBC 설명',options:['AMA 양성','남성에 많다'],correctIndex:0,explanation:'AMA'}]))});await expect(page.locator('.cardrow')).toHaveCount(1);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.study-card-head')).toBeVisible();await expect(page.locator('[data-action="study-ask-ai"]')).toHaveCount(0);
 await act(page,'study-share');await expect(page.locator('#modal [data-share="ai"]')).toBeVisible();await expect(page.locator('#modal [data-share="ask"]')).toHaveCount(0);await page.locator('#modal .modal-close').click();
 await page.locator('[data-action="study-choice"][data-index="1"]').evaluate(e=>e.click());await page.locator('[data-rating="missed"]').click();await expect(page.locator('.summary-view')).toBeVisible();
 const copy=page.locator('[data-action="study-copy-missed"]');await expect(copy).toContainText('오답 1장 복사');await copy.click();await expect(page.locator('#toast')).toContainText('복사');expect(await page.evaluate(()=>window.__opened)).toEqual([]);
 await page.locator('[data-action="study-exit"],[data-action="study-home"]').first().click().catch(()=>{});await navTo(page,'settings');await expect(page.locator('.ai-target')).toHaveCount(0);await expect(page.getByText('AI 도우미')).toHaveCount(0);
});
const savedState=page=>page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const g=r.result.transaction('data').objectStore('data').get('v2:guest');g.onsuccess=()=>ok(g.result)}}));
const attachJSON=(page,name,cards)=>page.locator('#workFile').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(cards))});
test('re-attaching a JSON updates the cards the deck already has: one-line summary, 반영, one undo, 암기 완료 kept (2026-12-20)',async({page})=>{
 await open(page);await make(page,'deck','Re-import');await page.locator('[data-action="attach-file"]').click();await attachJSON(page,'a.json',[{front:'Q1',back:'a',explanation:'old1'},{front:'Q2',back:'b'}]);await expect(page.locator('.cardrow')).toHaveCount(2);await expect(page.locator('.import-summary')).toHaveCount(0); /* new cards only: straight in, as before */
 await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt').first()).toHaveText('Q1');await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await page.locator('[data-action="study-exit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();
 let st=await savedState(page);const q1=st.cards.find(c=>c.front==='Q1').id;await expect.poll(async()=>(await savedState(page)).ratings[q1]).toBe('known');
 await press(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]').first());await expect(page.locator('#workName')).toBeVisible();await page.locator('[data-action="attach-file"]').click();
 await attachJSON(page,'b.json',[{front:'Q1',back:'a',explanation:'new1'},{front:'Q2',back:'b'},{front:'Q3',back:'c'}]);
 // the before → after window opens by itself; 나중에 keeps the file waiting in the list (2026-12-22)
 await expect(page.locator('#modalTitle')).toHaveText('바뀌는 내용');await expect(page.locator('.fix-item')).toHaveCount(2);await expect(page.locator('.fix-item').first().locator('del')).toHaveText('old1');await expect(page.locator('.fix-item').first().locator('ins')).toHaveText('new1');await expect(page.locator('#modalOK')).toHaveText('1장 고치고 1장 추가');await expect(page.locator('#fixCount')).toHaveText('고칠 카드 1장 · 새 카드 1장');await expect(page.locator('.fix-note')).toContainText('‘변경사항 저장’을 눌러야 덱에 저장돼요');await expect(page.locator('.modal-cancel')).toHaveText('나중에');await page.locator('.modal-cancel').click();await expect(page.locator('[data-action="import-apply"]')).toHaveClass(/primary/);await expect(page.locator('.attachment-queue')).toContainText('첨부파일 · 1개 남음');await expect(page.locator('.attachment-queue')).toContainText('아직 덱에 넣지 않았어요');
 await expect(page.locator('.import-summary')).toHaveText(/수정 1장 · 새 카드 1장 · 그대로 1장/);await expect(page.locator('.cardrow')).toHaveCount(2);
 await page.locator('[data-action="import-apply"]').click();await page.locator('#modalOK').click();await expect(page.locator('.cardrow')).toHaveCount(3);await expect(page.locator('.import-summary')).toHaveCount(0);await expect(page.locator('.attachment-queue')).toHaveCount(0);
 await page.locator('[data-action="work-undo"]').click();await expect(page.locator('.cardrow')).toHaveCount(2);await page.locator('[data-action="work-redo"]').click();await expect(page.locator('.cardrow')).toHaveCount(3);
 await page.locator('[data-action="work-commit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();
 await expect.poll(async()=>(await savedState(page)).cards.find(x=>x.id===q1)?.explanation).toBe('new1');st=await savedState(page);const c=st.cards.find(x=>x.id===q1);expect(c.explanation).toBe('new1');expect(c.back).toBe('a');expect(st.cards.filter(x=>x.front==='Q1').length).toBe(1);expect(st.cards.length).toBe(3);expect(st.ratings[q1]).toBe('known');
 // the exported deck file carries ids: a changed question text still finds its card
 await press(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]').first());await expect(page.locator('#workName')).toBeVisible();await page.locator('[data-action="attach-file"]').click();await attachJSON(page,'c.json',[{id:q1,type:'basic',front:'Q1 renamed',back:'a'}]);
 await expect(page.locator('.fix-item')).toHaveCount(1);await expect(page.locator('.import-summary')).toHaveText('수정 1장');await page.locator('#modalOK').click();await expect(page.locator('.cardrow h3').first()).toHaveText('Q1 renamed');await expect(page.locator('.cardrow')).toHaveCount(3);
});
test('re-attached JSON that edits a copied card asks about the linked deck once at 변경사항 저장 (2026-12-20)',async({page})=>{
 await open(page);await make(page,'deck','Origin RI');await page.locator('[data-action="attach-file"]').click();await attachJSON(page,'o.json',[{front:'LQ',back:'x',explanation:'e0'},{front:'LQ2',back:'y'}]);await expect(page.locator('.cardrow')).toHaveCount(2);await finishDeck(page);
 await make(page,'deck','Copy RI');await page.locator('[data-action="work-copy"]').first().click();await page.locator('[data-action="shelf-deck"]').click();await page.locator('[data-copy-id]').first().check();await page.locator('[data-copy-id]').nth(1).check();await page.locator('[data-action="shelf-add"]').click();await expect(page.locator('.cardrow')).toHaveCount(2);await finishDeck(page);
 const deck=name=>page.locator('.decktile').filter({has:page.getByRole('heading',{name,exact:true})});
 await press(deck('Copy RI').locator('[data-action="open-deck"]'));await expect(page.locator('#workName')).toBeVisible();await page.locator('[data-action="attach-file"]').click();await attachJSON(page,'n.json',[{front:'LQ',explanation:'e1'},{front:'LQ2',explanation:'e2'}]);
 await expect(page.locator('#modalOK')).toHaveText('2장 고치기');await page.locator('#modalOK').click();await expect(page.locator('.import-summary')).toHaveCount(0);
 await page.locator('[data-action="work-commit"]').click();await expect(page.locator('#modalTitle')).toHaveText('수정사항을 반영할 덱');await expect(page.locator('#modalBody [data-linked-deck]')).toHaveCount(1);await expect(page.locator('#modalBody [data-linked-deck]')).toBeChecked();await page.locator('#modalOK').click();await expect(page.locator('.home-heading h1')).toBeVisible();await expect(page.locator('#modal')).not.toBeVisible();
 await expect.poll(async()=>(await savedState(page)).cards.filter(c=>c.front==='LQ').map(c=>c.explanation).join()).toBe('e1,e1');const st=await savedState(page);expect(st.cards.filter(c=>c.front==='LQ').map(c=>c.explanation)).toEqual(['e1','e1']);expect(st.cards.filter(c=>c.front==='LQ2').map(c=>c.explanation)).toEqual(['e2','e2']);expect(st.cards.length).toBe(4);
});
test('AI로 고치기: request and cards copied together, the answer is shown before → after, only checked cards change, one 실행 취소 (2026-12-22)',async({page,context})=>{
 await context.grantPermissions(['clipboard-read','clipboard-write']);await open(page);await make(page,'deck','Fix me');await page.locator('[data-action="attach-file"]').click();await attachJSON(page,'a.json',[{type:'mcq',front:'M1',options:['a','b','c'],correctIndex:1},{front:'Q2',back:'b',explanation:'long text'},{front:'Q3',back:'c'}]);await expect(page.locator('.cardrow')).toHaveCount(3);await finishDeck(page);
 const guide=async()=>{await page.locator('.decktile [data-action="deck-export"]').first().evaluate(e=>e.click());await page.locator('[data-export="fix"]').click();await expect(page.locator('#modalTitle')).toHaveText('AI로 카드 고치기')};
 await guide();await page.locator('#fixAsk').fill('해설을 짧게');await page.locator('#fixCopy').click();await expect(page.locator('.ai-step.now')).toHaveCount(1);await expect(page.locator('.ai-step[data-step="3"]')).toHaveClass(/now/);await expect(page.locator('.fix-chips')).toHaveCount(0);await expect(page.locator('.fix-open a[target="_blank"]')).toHaveText(['ChatGPT','Claude','Gemini']);
 const sent=await page.evaluate(()=>navigator.clipboard.readText()),cards=JSON.parse(sent.slice(sent.indexOf('[카드]')+4));expect(sent).toContain('해설을 짧게');expect(cards.map(c=>c.front)).toEqual(['M1','Q2','Q3']);expect(cards[0].id).toMatch(/^[0-9a-f]{8}$/);
 await page.locator('#fixPaste').click();await expect(page.locator('#toast')).toContainText('AI에게 보낼 글이 그대로');await expect(page.locator('.fix-list')).toHaveCount(0); // our own text is not an answer
 await page.locator('#fixAnswer').fill('어떤 말투로 고칠까요?');await expect(page.locator('.ai-step[data-step="4"]')).toHaveClass(/now/);await expect(page.locator('.ai-step[data-step="3"]')).not.toHaveClass(/now/);await page.locator('#fixPaste').click();await expect(page.locator('#toast')).toContainText('고친 카드가 든 답이 아니에요');await expect(page.locator('.fix-list')).toHaveCount(0);
 await page.locator('#fixAnswer').fill('고쳤어요!\n```json\n'+JSON.stringify([{id:cards[0].id,optionNotes:['no','','nope']},{id:cards[1].id,explanation:'short'},{id:cards[2].id,explanation:'extra'},{id:'ffffffff',explanation:'x'}])+'\n```');await page.locator('#fixPaste').click();
 await expect(page.locator('.fix-item')).toHaveCount(3);await expect(page.locator('.fix-note')).toContainText('이 덱에 없는 카드 1장');await page.locator('.fix-item input').nth(2).uncheck();await expect(page.locator('#modalOK')).toHaveText('2장 고치기');
 await page.locator('.modal-cancel').click();await expect(page.locator('#fixAnswer')).not.toHaveValue('');expect((await savedState(page)).cards.some(c=>c.explanation==='short')).toBe(false); // back: nothing changed, the answer is kept
 await page.locator('#fixPaste').click();await page.locator('.fix-item input').nth(2).uncheck();await page.locator('#modalOK').click();await expect(page.locator('#toast')).toContainText('카드 2장을 고쳤어요');
 let st=await savedState(page);const by=f=>st.cards.find(c=>c.front===f);expect(by('M1').optionNotes).toEqual(['no','','nope']);expect(by('M1').options).toEqual(['a','b','c']);expect(by('M1').correctIndex).toBe(1);expect(by('Q2').explanation).toBe('short');expect(by('Q2').back).toBe('b');expect(by('Q3').explanation).toBe('');expect(st.cards.length).toBe(3);
 await page.locator('#toast button').click();await expect.poll(async()=>{st=await savedState(page);return by('Q2').explanation}).toBe('long text');expect(by('M1').optionNotes).toBeUndefined();
 // edits and a new card, in any order: listed by card number, new cards last; the counts and the button say both
 await guide();await page.locator('#fixAnswer').fill(JSON.stringify([{type:'basic',front:'N4',back:'d'},{id:cards[2].id,explanation:'e3'},{id:cards[0].id,explanation:'e1'},{id:cards[1].id,explanation:'e2'}]));await page.locator('#fixPaste').click();await expect(page.locator('.fix-item .fix-no')).toHaveText(['#1','#2','#3','새 카드']);await expect(page.locator('.fix-item .fix-title b')).toHaveText(['M1','Q2','Q3','N4']);
 expect(await page.locator('.fix-list').evaluate(e=>[...e.children].map(x=>x.classList.contains('fix-group')?x.textContent:x.querySelector('input').dataset.kind))).toEqual(['edit','edit','edit','새로 추가되는 카드 1장','new']);await expect(page.locator('.fix-item.fresh')).toHaveCount(1);await expect(page.locator('.fix-item.fresh ins')).toHaveCount(0);
 const count=page.locator('#fixCount'),ok=page.locator('#modalOK'),tick=n=>page.locator('.fix-item input').nth(n);await expect(count).toHaveText('고칠 카드 3장 · 새 카드 1장');await expect(ok).toHaveText('3장 고치고 1장 추가');await tick(3).uncheck();await expect(count).toHaveText('4장 중 3장 고름');await expect(ok).toHaveText('3장 고치기');await page.locator('#fixAll').check();await expect(ok).toHaveText('3장 고치고 1장 추가');for(const n of [0,1,2])await tick(n).uncheck();await expect(count).toHaveText('4장 중 1장 고름');await expect(ok).toHaveText('1장 추가');
 await page.locator('#fixAll').check();await ok.click();await expect(page.locator('#toast')).toContainText('카드 3장을 고치고 1장을 추가했어요.');await expect.poll(async()=>{st=await savedState(page);return ['M1','Q2','Q3'].map(f=>by(f).explanation).join()+st.cards.length}).toBe('e1,e2,e34');expect(by('N4').back).toBe('d');
 await page.locator('#toast button').click();await expect.poll(async()=>{st=await savedState(page);return st.cards.length+by('Q2').explanation}).toBe('3long text');
 // in the deck editor, for picked cards only: into the draft, saved with 변경사항 저장
 await press(page.locator('.decktile [data-action="open-deck"]').first());await page.locator('.unified-tools [data-action="select-mode"]').first().click();await page.locator('.cardrow input[data-select]').nth(1).check();await page.locator('[data-action="ai-fix-selected"]').click();await expect(page.locator('.ai-intro')).toContainText('카드 1장');
 await page.locator('#fixAnswer').fill(JSON.stringify([{id:cards[1].id,back:'bb'}]));await page.locator('#fixPaste').click();await page.locator('#modalOK').click();await expect(page.locator('#toast')).toContainText('변경사항 저장');expect((await savedState(page)).cards.find(c=>c.front==='Q2').back).toBe('b');
 await page.locator('[data-action="work-commit"]').click();await expect.poll(async()=>(await savedState(page)).cards.find(c=>c.front==='Q2').back).toBe('bb');
 // more than 50 cards: sent in parts from the ✦ icon on the deck; the part just done is ticked and the next one is chosen
 await expect(page.locator('.home-heading h1')).toBeVisible();await make(page,'deck','Long fix');await page.locator('[data-action="attach-file"]').click();await attachJSON(page,'l.json',Array.from({length:52},(_,i)=>({front:'L'+(i+1),back:'x',...(i?{}:{note:'Title one'})})));await expect(page.locator('.work-card-heading')).toContainText('52장');await finishDeck(page);
 const entry=async()=>{await page.locator('[data-action="layout"][data-value="grid"]').click();await press(page.locator('.decktile').filter({has:page.getByRole('heading',{name:'Long fix',exact:true})}).locator('[data-action="deck-ai-fix"]'));await expect(page.locator('#fixAsk')).toBeVisible();await expect(page.locator('.ai-intro')).toContainText('‘Long fix’ · 카드 52장')},chip=k=>page.locator('.fix-chips [data-part="'+k+'"]'),copied=async()=>{await page.locator('#fixCopy').click();await expect(page.locator('.ai-step[data-step="3"]')).toHaveClass(/now/);const t=await page.evaluate(()=>navigator.clipboard.readText());return JSON.parse(t.slice(t.indexOf('[카드]')+4))};
 await entry();await expect(page.locator('.fix-chips button')).toHaveText(['1–50번','51–52번','전체 52장']);await expect(chip(0)).toHaveClass(/\bon\b/);await expect(page.locator('.fix-chips .on')).toHaveCount(1);await expect(page.locator('.fix-chips .sent')).toHaveCount(0);const part=await copied();expect(part.length).toBe(50);
 await page.locator('#fixAnswer').fill(JSON.stringify([{id:part[0].id,explanation:'| a | b |\n|---|---|\n| 1 | 2 |'}]));await page.locator('#fixPaste').click();await expect(page.locator('.fix-item .fix-title b')).toHaveText('Title one');await expect(page.locator('.fix-item p.fix-q')).toHaveText('L1');await expect(page.locator('.fix-item .fix-new table')).toHaveCount(1);await expect(ok).toHaveText('1장 고치기');await ok.click();await expect(page.locator('#toast')).toContainText('카드 1장을 고쳤어요. 다음은 51–52번 차례예요.');
 await entry();await expect(chip(0)).toHaveClass(/\bsent\b/);await expect(chip(0)).not.toHaveClass(/\bon\b/);await expect(chip(1)).toHaveClass(/\bon\b/);await expect(page.locator('.fix-chips .sent')).toHaveCount(1);expect((await copied()).map(c=>c.front)).toEqual(['L51','L52']);
});
test('AI로 고치기: 지우기 and several decks at once — deletions shown first, one answer for all decks, one 실행 취소 brings everything back (2026-12-24)',async({page,context})=>{
 await context.grantPermissions(['clipboard-read','clipboard-write']);const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);
 const C=(id,d,front,x={})=>({...plainCard(id,d,front),back:front+' 답',...x});
 await seedState(page,{folders:[{id:'f',name:'내과',parentId:null,color:'none'}],decks:[plainDeck('a','심장'),plainDeck('b','폐'),plainDeck('c','신장',{folderId:'f'}),plainDeck('z','복사본')],cards:[C('a1','a','A1'),C('a2','a','A2'),C('a3','a','A3'),C('b1','b','B1'),C('b2','b','B2'),C('c1','c','C1'),C('z1','z','B1',{linkedRoot:'b1'}),C('z2','z','A2',{linkedRoot:'a2'})],ratings:{a2:'known',b1:'missed'}});
 const saved=()=>savedState(page),ids=async d=>(await saved()).cards.filter(c=>c.deckId===d).map(c=>c.id).join(),toast=page.locator('#toast'),ok=page.locator('#modalOK'),heads=page.locator('.fix-group'),answer=async list=>{await page.locator('#fixAnswer').fill(JSON.stringify(list));await page.locator('#fixPaste').click()};
 // several decks: picked on the home, a folder counts with everything in it
 await page.locator('[data-action="select-mode"]').first().click();for(const id of ['a','b'])await page.locator(DECK+'[data-item-id="'+id+'"] input[data-select]').check();await page.locator('.foldertile[data-item-id="f"] input[data-select]').check();await page.locator('.selectionbar [data-action="ai-fix-selected"]').click();
 await expect(page.locator('.ai-intro')).toContainText('덱 3개 · 카드 6장');await expect(page.locator('.ai-intro small')).toHaveText('심장 · 폐 · 신장');await page.locator('#fixAsk').fill('겹치는 카드를 지워 줘');await page.locator('#fixCopy').click();await expect(page.locator('.ai-step[data-step="3"]')).toHaveClass(/now/);
 const sent=await page.evaluate(()=>navigator.clipboard.readText());expect(JSON.parse(sent.slice(sent.indexOf('[카드]')+4)).map(d=>d.deck+':'+d.cards.map(c=>c.id))).toEqual(['심장:a1,a2,a3','폐:b1,b2','신장:c1']);
 await answer([{id:'c1',explanation:'신장 해설'},{id:'a2',delete:true},{id:'b1',back:'새 답'},{deck:'폐',type:'basic',front:'B3',back:'새 카드'},{id:'a1',explanation:'심장 해설'},{id:'없는카드',delete:true}]);
 await expect(heads).toHaveText(['심장 삭제 1 · 수정 1','폐 수정 1 · 추가 1','신장 수정 1']);await expect(page.locator('.fix-item .fix-no')).toHaveText(['삭제 #2','#1','#1','새 카드','#1']);await expect(page.locator('#fixCount')).toHaveText('고칠 카드 3장 · 새 카드 1장 · 지울 카드 1장');await expect(ok).toHaveText('수정 3 · 추가 1 · 삭제 1 적용');await expect(page.locator('.fix-note')).toContainText('없는 카드 1장');await expect(page.locator('.fix-note')).toContainText('휴지통에서 되살릴');
 await ok.click();await expect(page.locator('#modalTitle')).toHaveText('수정사항을 반영할 덱');await expect(page.locator('.linked-decks strong')).toHaveText(['고른 덱 3개','복사본']);await ok.click(); // the copy of B1 gets the new answer too
 await expect(page.locator('#modalTitle')).toHaveText('함께 삭제할 덱');await page.locator('[data-linked-deck="z"]').uncheck();await ok.click(); // the copy of A2 stays
 await expect(toast).toContainText('카드 3장을 고치고 1장을 추가하고 1장을 지웠어요.');await expect.poll(()=>ids('a')).toBe('a1,a3');let st=await saved();const by=id=>st.cards.find(c=>c.id===id);
 expect(by('a1').explanation).toBe('심장 해설');expect(by('c1').explanation).toBe('신장 해설');expect(by('b1').back).toBe('새 답');expect(by('z1').back).toBe('새 답');expect(by('z2')).toBeTruthy();expect(st.cards.find(c=>c.front==='B3').deckId).toBe('b');expect(st.ratings.b1).toBe('missed');expect(st.ratings.a2).toBeUndefined();expect(st.trash.length).toBe(1);await expect(page.locator('.selectionbar')).toHaveCount(0);
 await toast.locator('button').click();await expect.poll(()=>ids('a')).toBe('a1,a2,a3');st=await saved();expect(st.ratings.a2).toBe('known');expect(by('b1').back).toBe('B1 답');expect(by('z1').back).toBe('B1 답');expect(by('c1').explanation||'').toBe('');expect(await ids('b')).toBe('b1,b2');expect(st.trash.length).toBe(0);
 // one deck, deletions only; unticking one keeps it
 await page.locator(DECK+'[data-item-id="a"] [data-action="deck-export"]').evaluate(e=>e.click());await page.locator('[data-export="fix"]').click();await answer([{id:'a1',delete:true},{id:'a3',delete:true}]);await expect(page.locator('#fixCount')).toHaveText('지울 카드 2장');await expect(heads).toHaveCount(0);await expect(page.locator('.fix-key')).toHaveCount(0);await expect(page.locator('.fix-item.gone dd')).toHaveText(['A1 답','A3 답']);await expect(ok).toHaveText('2장 삭제');await page.locator('.fix-item input').nth(1).uncheck();await expect(ok).toHaveText('1장 삭제');await ok.click();await expect(toast).toContainText('카드 1장을 지웠어요.');await expect.poll(()=>ids('a')).toBe('a2,a3');
 // in the deck editor: into the draft first (one 실행 취소), gone once saved; an attached JSON file can delete too
 await page.locator(DECK+'[data-item-id="a"] [data-action="open-deck"]').evaluate(e=>e.click());await expect(page.locator('.cardrow')).toHaveCount(2);await page.locator('.unified-tools [data-action="ai-fix"]').click();await answer([{id:'a3',delete:true}]);await ok.click();await expect(page.locator('.cardrow')).toHaveCount(1);await expect(toast).toContainText('변경사항 저장');expect(await ids('a')).toBe('a2,a3');
 await page.locator('[data-action="work-undo"]').first().click();await expect(page.locator('.cardrow')).toHaveCount(2);
 await page.locator('[data-action="attach-file"]').click();await attachJSON(page,'d.json',[{id:'a3',delete:true},{id:'a2',explanation:'파일'},{id:'nope',delete:true}]);await expect(heads).toHaveText(['지우는 카드 1장','고치는 카드 1장']);await expect(ok).toHaveText('1장 고치고 1장 삭제');await ok.click();await expect(page.locator('.cardrow')).toHaveCount(1);await expect(toast).toContainText('수정 1장 · 삭제 1장 반영했어요');
 await page.locator('[data-action="work-commit"]').click();await expect.poll(async()=>page.locator('#modalTitle').isVisible().then(async v=>{if(v)await ok.click().catch(()=>{});return ids('a')})).toBe('a2');expect((await saved()).trash.length).toBe(2);
 expect(errors).toEqual([]);
});
test('flashcard explanation: its own field in the composer, shown small under the answer in the same box',async({page})=>{
 await page.setViewportSize({width:1000,height:850});await open(page);await make(page,'deck','Flash exp'); /* narrower than 1100: the 해설 ▾ dropdown (wider screens put it in a side panel) */
 await page.locator('[data-action="write-cards"]').click();const row=page.locator('.bulk-card').first();await expect(row.locator('[data-field="type"]')).toHaveValue('text'); /* 플래시카드 shows as 주관식 (2026-12-19) */await expect(row.locator('[data-field="back"]')).toBeVisible();await expect(row.locator('[data-field="explanation"]')).toBeVisible();await page.locator('[data-action="bulk-back"],[data-action="bulk-cancel"]').first().click().catch(()=>{});
 await page.locator('[data-action="attach-file"]').click();await page.locator('#workFile').setInputFiles({name:'a.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{front:'TSH 정상?',back:'0.4–4.0',explanation:'갑상선 저하증이면 오른다'}]))});await expect(page.locator('.cardrow')).toHaveCount(1);
 await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));await page.locator('[data-action="study-submit"],[data-action="study-reveal"]').first().click();
 /* 주관식 screen (2026-12-19): the answer big under the question, the explanation behind the 해설 ▾ switch */await expect(page.locator('.img-answer')).toHaveText('0.4–4.0');await expect(page.locator('.exp-drop-body')).not.toBeVisible();await page.locator('.exp-drop summary').click({position:{x:8,y:8}});await expect(page.locator('.exp-drop-body')).toContainText('갑상선 저하증이면 오른다');
});
for(const [W,HH,exp] of [[1512,860,1],[1512,860,0],[1280,700,1],[1000,700,0],[390,844,1]])
test('card head row follows the scroll after grading ('+W+'x'+HH+(exp?'':', no explanation')+')',async({page})=>{
 await page.setViewportSize({width:W,height:HH});await open(page);await make(page,'deck','Pin head');await page.locator('[data-action="attach-file"]').click();
 const opts=Array.from({length:6},(_,i)=>'선지 '+(i+1)+' '+'설명이 길게 이어지는 문장 '.repeat(6));
 await page.locator('#workFile').setInputFiles({name:'a.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{type:'mcq',front:'모두 고르시오 '+'배경 '.repeat(30),options:opts,correctIndices:[0,1,3],optionNotes:opts.map(()=>'O. '+'근거 '.repeat(15)),...(exp?{explanation:'해설 '.repeat(150)}:{})}]))});
 await expect(page.locator('.cardrow')).toHaveCount(1);await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));
 for(const i of [0,2,4]){await page.locator('.choice').nth(i).evaluate(e=>e.click());await page.waitForTimeout(250)}await expect(page.locator('.study-feedback')).toContainText('오답');await page.waitForTimeout(900);
 const gap=await page.evaluate(async()=>{const head=document.querySelector('.study-card-head');let sc=null;for(let e=head.parentElement;e&&e!==document.documentElement;e=e.parentElement){const cs=getComputedStyle(e);if(e.scrollHeight>e.clientHeight+2&&/(auto|scroll)/.test(cs.overflowY)){sc=e;break}}
  if(!sc&&document.documentElement.scrollHeight<=innerHeight+2)return 0; /* the graded card fits the screen (text is sized to fit since 2026-12-23): nothing scrolls, nothing to follow */
  if(sc)sc.scrollTop=300;else scrollTo(0,300);await new Promise(r=>setTimeout(r,250));const vis=Math.max(document.querySelector('header').getBoundingClientRect().bottom,sc?sc.getBoundingClientRect().top:0);return Math.abs(head.getBoundingClientRect().top-vis)});
 expect(gap).toBeLessThan(4);
});
test('새 폴더 / 새 덱 stay in the toolbar while scrolling; no dashed add tiles',async({page})=>{
 await page.setViewportSize({width:1280,height:520});await open(page);
 await expect(page.locator('.add-tile')).toHaveCount(0);await expect(page.locator('.library-start')).toBeVisible();
 for(let i=0;i<14;i++){await page.locator('#newFolder').click();await page.locator('#itemName').fill('F'+i);await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible()}
 await expect(page.locator('.add-tile')).toHaveCount(0);await expect(page.locator('.foldergrid > :last-child')).toHaveClass(/foldertile/);
 const btn=page.locator('.library-toolbar #newFolder');await page.evaluate(()=>scrollTo(0,0));await expect(btn).toBeVisible();await page.waitForTimeout(300);const y0=(await btn.boundingBox()).y;await page.mouse.wheel(0,600);await expect.poll(async()=>(await btn.boundingBox())?.y??9999).toBeLessThan(y0);await expect(btn).toBeVisible();
 await btn.click();await page.locator('#itemName').fill('From toolbar');await page.locator('#modalOK').click();await expect(page.getByRole('heading',{name:'From toolbar',exact:true})).toBeVisible();
 await page.locator('[data-action="layout"][data-value="list"]').click();await expect(page.locator('.add-tile')).toHaveCount(0);await expect(page.locator('.deckgrid.library-list')).toBeHidden();
});
test('the study drawer has 랜덤 (not the 三 menu): crossed out by default, one click turns 카드 랜덤 순서 on and keeps the drawer open',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);await make(page,'deck','Rand deck');await addBasic(page,'Q1','A');await finishDeck(page);await navTo(page,'home');
 await page.locator('[data-action="layout"][data-value="list"]').click();const row=page.locator('.decktile').filter({hasText:'Rand deck'});await row.locator('.tile-more').click();await expect(row).toHaveClass(/more-open/);await expect(row.locator('.row-actions [data-action="deck-timer"]')).toBeVisible();await expect(row.locator('.row-actions [data-action="deck-random"]')).toHaveCount(0);await page.keyboard.press('Escape');await expect(row).not.toHaveClass(/more-open/);
 await row.locator('h3').click();await expect(row).toHaveClass(/study-open/);const btn=row.locator('.study-opts [data-action="deck-random"]');await expect(btn).toHaveAttribute('aria-pressed','false');await expect.poll(()=>row.evaluate(e=>!e.classList.contains('tray-closing')&&!e.getAnimations({subtree:true}).some(a=>a.playState==='running'))).toBe(true); /* hovering a row that is still sliding open scrolls it, and a scroll hides the tip */await btn.hover();await expect(page.locator('.float-tip')).toContainText('랜덤 순서 꺼짐');
 await btn.click();await expect(row.locator('[data-action="deck-random"]')).toHaveAttribute('aria-pressed','true');await expect(btn).toBeVisible();await expect(row).toHaveClass(/study-open/);await expect(row).not.toHaveClass(/more-open/);
 await expect(page.locator('#toast')).toContainText('카드 랜덤 순서를 켰어요'); /* wait for IndexedDB write before reload (L-154) */
 await page.reload();await expect(page.locator('.decktile').filter({hasText:'Rand deck'}).locator('[data-action="deck-random"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('.decktile').filter({hasText:'Rand deck'}).locator('[data-action="open-deck"]').evaluate(e=>e.click());await openInfo(page);await expect(page.locator('#workLearningTitle')).toBeVisible();await expect(page.locator('.learn-row [data-pref="random"]')).toHaveCount(0);
});
test('a finished deck: an exam left in the middle is resumed where it was, starting over asks once; 시험 모드 switches in the study drawer; the last folder leads 최근 학습 (2026-12-23)',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);const c=(id,deckId)=>({id,deckId,type:'text',front:'Q '+id,back:'A',frontMedia:[],backMedia:[]}),ids=['r1','r2','r3','r4'];
 const state={schema:2,trash:[],folders:[{id:'f',name:'Run F',parentId:null,color:'none'}],decks:[{id:'r',name:'Run deck',folderId:null,color:'none',description:''},{id:'g',name:'In folder',folderId:'f',color:'none',description:''}],cards:[...ids.map(x=>c(x,'r')),c('g1','g'),c('g2','g')],ratings:Object.fromEntries(ids.map(x=>[x,'known'])),events:[],media:{},settings:{layout:'list'}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await navTo(page,'home');
 const row=page.locator(DECK+'[data-item-id="r"]'),rec=page.locator('.recent-study'),leave=async()=>{await page.locator('[data-action="study-exit"]').first().click();await expect(row).toBeVisible()},drawer=async()=>{await row.locator('.compact-progress').click();await expect(row).toHaveClass(/study-open/)},restart=row.locator('.study-what[data-mode="restart"]');
 await drawer();await row.locator('.study-opts [data-action="deck-exam"]').click();await expect(row.locator('.study-opts [data-action="deck-exam"]')).toHaveAttribute('aria-pressed','true');await expect(row).toHaveClass(/study-open/);await expect(row).not.toHaveClass(/more-open/);
 await expect(row.locator('.study-main')).toBeDisabled();await expect(restart).toBeEnabled();await go(restart); // every card is checked and nothing was left in the middle
 await page.locator('#studyAnswer').fill('one');await page.locator('.study-batch-next').click();await expect(page.locator('.active-study')).toContainText('Q r2');await leave();
 await expect(rec.locator('.study-main')).toContainText('이어서 학습');await expect(rec.locator('.study-main')).toContainText('2/4');await drawer();await expect(row.locator('.study-main')).toContainText('2/4');await expect(row.locator('.study-main')).toBeEnabled();
 await go(row.locator('.study-main'));await expect(page.locator('.active-study')).toContainText('Q r2');await leave();await drawer();
 await go(restart);await expect(page.locator('#modal')).toContainText('풀던 시험이 있어요');await page.locator('#modalOK').click();await expect(page.locator('.active-study')).toContainText('Q r2');await page.locator('[data-action="study-prev"]').first().click();await expect(page.locator('#studyAnswer')).toHaveValue('one');await leave();
 await drawer();await go(restart);await page.locator('#modalDiscard').click();await expect(page.locator('.active-study')).toContainText('Q r1');await expect(page.locator('#studyAnswer')).toHaveValue('');await leave();
 await expect(rec.locator('.study-main')).toBeDisabled();await expect(rec.locator('.study-what[data-mode="restart"]')).toContainText('↺ 처음부터 학습');await expect(rec.locator('.study-what[data-mode="restart"]')).toBeEnabled();
 await page.locator(FOLDER+' .folder-study').click();await expect(page.locator('.active-study')).toContainText('Q g1');await leave();await expect(rec.locator('.foldertile[data-recent] h3')).toHaveText('Run F');await rec.locator('.folder-study').click();await expect(page.locator('.active-study')).toContainText('Q g1');await leave();
 await page.locator(FOLDER+' .tile-more').click();await page.locator(FOLDER+' [data-action="share-selected"]').click();await expect(page.locator('#modal')).toContainText('카드 2장');
});
test('phone selection bar takes the tool row\'s place: names under the icons, 전체 선택 and ✕ on the first line (2026-12-23)',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);await make(page,'deck','Phone sel');await addBasic(page,'Q','A');await finishDeck(page);await navTo(page,'home');
 await page.locator('#main .select-toggle').click();const bar=page.locator('.selectionbar');await expect(bar).toBeVisible();await expect(page.locator('.sticky-tools>.library-toolbar')).toBeHidden();
 await expect.poll(()=>bar.evaluate(e=>{const b=e.getBoundingClientRect(),r=[...e.querySelectorAll('.sel-ib')].map(x=>x.getBoundingClientRect()),head=r.filter(x=>x.height<40),rest=r.filter(x=>x.height>=48);return head.length===2&&rest.length===9&&new Set(rest.map(x=>Math.round(x.y))).size===1&&r.every(x=>x.width>=36&&x.left>=b.left&&x.right<=b.right)})).toBe(true);
 await bar.locator('[data-action="select-all"]').click();await expect(bar.locator('strong')).toHaveText('1개 선택');await bar.locator('[data-action="select-mode"]').click();await expect(bar).toHaveCount(0);await expect(page.locator('.library-toolbar')).toBeVisible();
});
test('홈 shows the deck studied last, and ▶ 이어서 학습 picks it up',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);await expect(page.locator('.recent-study')).toHaveCount(0);
 await make(page,'deck','Older deck');await addBasic(page,'Old Q','A');await finishDeck(page);await navTo(page,'home');
 await make(page,'deck','Recent deck');await addBasic(page,'R1','A');await addBasic(page,'R2','B');await finishDeck(page);await navTo(page,'home');
 await go(page.locator('.decktile').filter({hasText:'Recent deck'}).locator('[data-action="study"][data-mode="continue"]'));
 await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await expect(page.locator('.prompt')).toHaveText('R2');
 await page.locator('[data-action="study-exit"]').click();const rec=page.locator('.recent-study');await expect(rec.locator('.decktile[data-recent] h3')).toHaveText('Recent deck');await expect(rec.locator('.deck-total')).toContainText('1 / 2');await expect(rec).toContainText('방금');
 await navTo(page,'shared');await expect(page.locator('.recent-study')).toHaveCount(0);await navTo(page,'home');
 await rec.locator('.deck-total').click();await expect(rec.locator('.decktile')).toHaveClass(/study-open/);await go(rec.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('R2');
});
test('deck edit motion: opening and closing 카드 직접 작성 moves the cards one way only; ☆ changes just its button; on a phone the selection bar replaces the tools',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);await make(page,'deck','Motion deck');for(let i=0;i<3;i++)await addBasic(page,'Motion question '+i,'answer');await page.waitForTimeout(400);if(await page.locator('#inlineComposer').count()){await page.locator('[data-action="write-cards"]').click();await expect(page.locator('.inline-composer')).toHaveCount(0)}
 const run=()=>page.evaluate(()=>new Promise(done=>{const ys=[],t0=performance.now(),f=()=>{ys.push(document.querySelector('.work-target .cardrow').getBoundingClientRect().top);performance.now()-t0<700?requestAnimationFrame(f):done(ys)};document.querySelector('.unified-tools [data-action="write-cards"]').click();requestAnimationFrame(f)}));
 const turns=ys=>ys.slice(1).map((y,i)=>Math.sign(Math.round(y-ys[i]))).filter((d,i,a)=>d&&a.slice(0,i).some(x=>x&&x!==d)).length;
 const down=await run();expect(down.at(-1)).toBeGreaterThan(down[0]);expect(turns(down)).toBe(0);
 const up=await run();expect(up.at(-1)).toBeLessThan(up[0]);expect(turns(up)).toBe(0);await expect(page.locator('.inline-composer')).toHaveCount(0);expect(await page.locator('#main').evaluate(e=>e.style.overflow)).toBe('');
 const star=page.locator('.cardrow [data-action="star"]').first(),kept=await star.elementHandle();await star.evaluate(b=>b.click());await expect(star).toHaveClass(/star-on/);expect(await kept.evaluate(b=>b.isConnected)).toBe(true);await expect(page.locator('.unified-tools [data-action="work-undo"]')).toBeEnabled();
 await page.locator('.unified-tools [data-action="select-mode"]').evaluate(b=>b.click());await expect(page.locator('.selectionbar')).toBeVisible();await expect(page.locator('.unified-tools')).toHaveCount(1);await expect(page.locator('.unified-tools')).toBeHidden();
 await page.locator('.selectionbar [data-action="select-mode"]').click();await expect(page.locator('.unified-tools')).toBeVisible();await expect(page.locator('.selectionbar')).toHaveCount(0)
});
test('opening 카드 직접 작성 / 다른 덱에서 가져오기 / 파일 첨부 scrolls the page to that panel',async({page})=>{
 await page.setViewportSize({width:1280,height:700});await open(page);await make(page,'deck','Scroll to panel');await page.locator('[data-action="attach-file"]').click();
 await page.locator('#workFile').setInputFiles({name:'a.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(Array.from({length:30},(_,i)=>({front:'Q'+i,back:'A'+i}))))});await expect(page.locator('.cardrow')).toHaveCount(30);
 const inView=sel=>page.locator(sel).first().evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.top<innerHeight*0.6});
 for(const [action,sel] of [['write-cards','#inlineComposer'],['work-copy','.shelf-panel'],['attach-file','#attachPanel']]){
  await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await page.waitForTimeout(200);await page.locator('[data-action="'+action+'"]').first().click();
  await expect.poll(()=>inView(sel),{timeout:4000}).toBe(true);await page.locator('[data-action="'+action+'"]').first().click();await page.waitForTimeout(500);
 }
});
test('the study gauge shows the whole deck even in 오답 복습',async({page})=>{
 await page.setViewportSize({width:1280,height:850});await open(page);await make(page,'deck','Gauge');await page.locator('[data-action="attach-file"]').click();
 await page.locator('#workFile').setInputFiles({name:'a.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(Array.from({length:4},(_,i)=>({front:'Q'+i,back:'A'+i}))))});await expect(page.locator('.cardrow')).toHaveCount(4);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));
 for(const r of ['known','known','known','missed']){await page.locator('[data-action="study-submit"],[data-action="study-reveal"]').first().click();await page.locator('[data-action="study-rate"][data-rating="'+r+'"]').click()}
 await expect(page.locator('.summary-view')).toBeVisible();await page.locator('[data-action="study-deck-missed"]').click();await expect(page.locator('.study-position')).toHaveText('1 / 1');
 await expect(page.locator('.active-study .progress-percent').first()).toHaveText('75%');
});
test('quick edit choices are rows: the answer stays with its choice through insert, delete, paste and drag',async({page})=>{
 await page.setViewportSize({width:1280,height:900});await open(page);await make(page,'deck','Rows');await page.locator('[data-action="attach-file"]').click();
 await page.locator('#workFile').setInputFiles({name:'a.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{type:'mcq',front:'Pick C',options:['A','B','C'],correctIndex:2,optionNotes:['','','C note']}]))});await expect(page.locator('.cardrow')).toHaveCount(1);await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await act(page,'study-edit');
 const texts=()=>page.locator('.qc-text').evaluateAll(e=>e.map(x=>x.value)),marks=()=>page.locator('.qc-correct').evaluateAll(e=>e.map(x=>x.getAttribute('aria-pressed')==='true'));
 expect(await marks()).toEqual([false,false,true]);
 await page.locator('.qchoice').first().locator('[data-qc-insert]').click();await page.keyboard.type('A2');expect(await texts()).toEqual(['A','A2','B','C']);expect(await marks()).toEqual([false,false,false,true]); // insert keeps ✓ on C
 await page.locator('.qchoice').nth(2).locator('[data-qc-remove]').click();expect(await texts()).toEqual(['A','A2','C']);expect(await marks()).toEqual([false,false,true]);await expect(page.locator('.qc-note').nth(2)).toHaveValue('C note');
 await page.locator('.qc-text').nth(2).press('End');await page.locator('.qc-text').nth(2).press('Enter');await expect(page.locator('.qc-text')).toHaveCount(4);
 await page.locator('.qc-text').nth(3).evaluate(el=>{const dt=new DataTransfer();dt.setData('text/plain','① D\n② E');el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))});expect(await texts()).toEqual(['A','A2','C','D','E']);
 await page.locator('.qc-text').nth(4).fill('');await page.locator('.qc-text').nth(4).press('Backspace');expect(await texts()).toEqual(['A','A2','C','D']);
 await page.waitForTimeout(500); // the window is still scrolling to the row the caret went to: measure the grip once it rests
 const g=await page.locator('.qchoice').nth(2).locator('[data-qc-grip]').boundingBox(),top=await page.locator('.qchoice').first().boundingBox();
 await page.mouse.move(g.x+g.width/2,g.y+g.height/2);await page.mouse.down();await page.mouse.move(g.x+g.width/2,top.y+4,{steps:8});await page.mouse.up();
 expect(await texts()).toEqual(['C','A','A2','D']);expect(await marks()).toEqual([true,false,false,false]); // dragged C keeps its ✓
 await page.locator('.qchoice').nth(3).locator('[data-qc-correct]').click();expect(await marks()).toEqual([true,false,false,true]);
 await page.locator('#modalOK').click();await expect(page.locator('.choice')).toHaveCount(4);await expect(page.locator('#modal')).not.toBeVisible();await page.waitForTimeout(400);
 await expect(async()=>{if(!/1\s*\//.test(await page.locator('.mcq-count').first().textContent({timeout:300}).catch(()=>'')))await page.locator('[data-action="study-choice"]').filter({hasText:'C'}).first().evaluate(e=>e.click());await expect(page.locator('.mcq-count')).toContainText('1',{timeout:600})}).toPass({timeout:8000}); /* the save after quick edit can still be running on a slow CI machine: a tap during it is not taken */await expect(async()=>{if(!(await page.locator('.study-feedback').count())&&/1\s*\//.test(await page.locator('.mcq-count').first().textContent({timeout:300}).catch(()=>'')))await page.locator('[data-action="study-choice"]').filter({hasText:'D'}).first().evaluate(e=>e.click());await expect(page.locator('.study-feedback')).toContainText('정답',{timeout:800})}).toPass({timeout:8000}); /* same: a tap while the save is still running is not taken */
});
test('the study screen shows the deck name big and its description small',async({page})=>{
 await open(page);await make(page,'deck','간담췌 3강');await page.locator('#workDescription').fill('PBC · PSC · AIH 비교');await addBasic(page,'Q','A');await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.study-heading .study-deck-name')).toHaveText('간담췌 3강');await expect(page.locator('.study-heading .study-deck-desc')).toHaveText('PBC · PSC · AIH 비교');
 const [n,d]=await Promise.all([page.locator('.study-deck-name').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)),page.locator('.study-deck-desc').evaluate(e=>parseFloat(getComputedStyle(e).fontSize))]);expect(n).toBeGreaterThan(d*1.3);
});
test('빈칸 editing: mouse drag makes a blank at once, touch/keyboard selection gets 빈칸 만들기, click a blank lifts it (quick edit, deck editor and composer alike)',async({page})=>{
 await page.setViewportSize({width:1280,height:900});await open(page);await make(page,'deck','Cloze edit');
 // composer: a cloze row uses the same editor
 await page.locator('[data-action="write-cards"]').click();const row=page.locator('.bulk-card').first();await row.locator('[data-field="type"]').selectOption('cloze');
 const ed=row.locator('.cz-editor');await expect(ed).toBeVisible();await ed.click();await page.keyboard.type('간의 대식세포는 Kupffer cell 이다');
 const select=async(loc,word)=>loc.evaluate((el,w)=>{const t=[...el.childNodes].find(n=>n.nodeType===3&&n.data.includes(w));const i=t.data.indexOf(w),r=document.createRange();r.setStart(t,i);r.setEnd(t,i+w.length);const s=getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'))},word);
 await select(ed,'Kupffer cell');const pop=row.locator('.cz-pop [data-cz-do]');await expect(pop).toHaveText('빈칸 만들기');await pop.click();
 await expect(ed.locator('.cz-blank')).toHaveText('Kupffer cell');await expect(row.locator('[data-field="front"]')).toHaveValue('간의 대식세포는 {{Kupffer cell}} 이다');await expect(row.locator('.cz-count')).toHaveText('빈칸 1개');
 await page.locator('[data-action="bulk-save"]').click();await expect(page.locator('.cardrow')).toHaveCount(1);await finishDeck(page,{manual:true});
 // quick edit in study: add a second blank, then remove the first
 await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.blank')).toHaveCount(1);await act(page,'study-edit');
 const q=page.locator('#quick-front-editor');await expect(q.locator('.cz-blank')).toHaveCount(1);const box=await q.evaluate(el=>{const t=[...el.childNodes].find(n=>n.nodeType===3&&n.data.includes('대식세포')),i=t.data.indexOf('대식세포'),r=document.createRange();r.setStart(t,i);r.setEnd(t,i+4);const b=r.getBoundingClientRect();return {x:b.left,y:b.top+b.height/2,w:b.width}});
 await page.mouse.move(box.x+1,box.y);await page.mouse.down();await page.mouse.move(box.x+box.w-1,box.y,{steps:6});await expect(page.locator('#modal .cz-pop:not([hidden])')).toHaveCount(0);await page.mouse.up();await expect(q.locator('.cz-blank')).toHaveCount(2);await expect(q.locator('.cz-blank').first()).toHaveText('대식세포');
 const kc=q.locator('.cz-blank').filter({hasText:'Kupffer cell'});await kc.hover();await expect(page.locator('#modal .cz-pop:not([hidden])')).toHaveCount(0);await expect.poll(()=>kc.evaluate(el=>getComputedStyle(el).backgroundSize)).not.toMatch(/^0px/);await kc.click();
 await expect(page.locator('#quick-front')).toHaveValue('간의 {{대식세포}}는 Kupffer cell 이다');await page.locator('#modalOK').click();
 await expect(page.locator('.blank')).toHaveCount(1);await page.locator('.blank').click();await expect(page.locator('.blank.revealed')).toHaveText('대식세포');
});

test('deck editor and composer use the same choice rows as quick edit: the answer stays with its choice',async({page})=>{
 await open(page);await make(page,'deck','Rows');await page.locator('[data-action="write-cards"]').click();
 const row=page.locator('.bulk-card').first();await row.locator('[data-field="type"]').selectOption('mcq');await row.locator('[data-field="front"]').fill('Pick B');
 const rows=row.locator('.cr-row');await expect(rows).toHaveCount(2);
 await rows.nth(0).locator('[data-cr-text]').pressSequentially('A');await rows.nth(0).locator('[data-cr-text]').press('Enter');await expect(row.locator('.cr-row')).toHaveCount(3);
 await expect(row.locator('.cr-row').nth(1).locator('[data-cr-text]')).toBeFocused();await page.keyboard.type('B');
 await row.locator('.cr-row').nth(1).locator('[data-cr-correct]').click();await expect(row.locator('[data-field="correctNumbers"]')).toHaveValue('2');
 await row.locator('.cr-row').nth(0).locator('[data-cr-insert]').click();await page.keyboard.type('A2'); // new row above the answer: ✓ follows B
 await expect(row.locator('[data-field="options"]')).toHaveValue('A\nA2\nB');await expect(row.locator('[data-field="correctNumbers"]')).toHaveValue('3');
 await row.locator('[data-action="bulk-detail"]').click();await expect(page.locator('.cr-field .cr-row')).toHaveCount(3);await expect(page.locator('#correctChoice')).toHaveValue('3');
 await page.locator('.cr-row').nth(0).locator('[data-cr-remove]').click();await expect(page.locator('#choices')).toHaveValue('A2\nB');await expect(page.locator('#correctChoice')).toHaveValue('2');
 await page.locator('.cr-row').nth(1).locator('[data-cr-note]').fill('B is right');await expect(page.locator('#choiceNotes')).toHaveValue('\nB is right');
 await save(page);await finishDeck(page,{manual:true});await go(page.locator('[data-action="study"][data-mode="continue"]'));
 await page.locator('[data-action="study-choice"]').filter({hasText:'B'}).first().evaluate(e=>e.click());await expect(page.locator('.study-feedback')).toContainText('정답');await expect(page.locator('.choice-note')).toContainText('B is right');
});

test('writing cards by keyboard: the question box is ready, Cmd/Ctrl+Enter goes on with the same type, 표시·자르기 is one press from quick edit (2026-12-23)',async({page})=>{
 await open(page);await make(page,'deck','Keyboard');await page.locator('[data-action="write-cards"]').click();const f=(r,k)=>page.locator('[data-row="'+r+'"][data-field="'+k+'"]');
 await expect(f(0,'front')).toBeFocused();await expect(page.locator('[data-action="work-export"]:not([disabled])')).toHaveCount(0); /* nothing to export while writing (an empty deck has no button at all) */await f(0,'type').selectOption('mcq');await f(0,'front').fill('Q1');const c=page.locator('.bulk-card').first();
 await c.locator('[data-cr-text]').first().fill('one\nline');await expect(f(0,'options')).toHaveValue('one line');await c.locator('[data-cr-text]').nth(1).fill('B');await c.locator('[data-cr-correct]').nth(1).click();
 await c.locator('[data-cr-text]').nth(1).press('Control+Enter');await expect(page.locator('.bulk-card')).toHaveCount(2);await expect(c.locator('.cr-row')).toHaveCount(2);await expect(f(1,'front')).toBeFocused();await expect(f(1,'type')).toHaveValue('mcq');
 await page.keyboard.press('Control+Enter');await expect(page.locator('.bulk-card')).toHaveCount(2); // an empty card is not left behind by another one
 await page.locator('[data-action="bulk-save"]').click();await expect(page.locator('.cardrow')).toHaveCount(1);await expect(page.locator('#toast')).toContainText('카드 1장을 넣었어요');
 await page.locator('.cardrow [data-action="edit-card"]').click();await expect(page.locator('[data-quick-annotate="front"]')).toBeHidden();
 await page.locator('[data-quick-file="front"]').setInputFiles({name:'p.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')});
 await page.locator('#quick-front').fill('Q1 changed');await page.locator('[data-quick-annotate="front"]').click();await expect(page.locator('#annotateCanvas')).toBeVisible();await expect(page.locator('#frontEditor')).toHaveText('Q1 changed');
 await page.locator('[data-action="editor-back"]').click();await expect(page.locator('.cardrow')).toContainText('Q1 changed');
});

test('editing a deck description keeps the page still (row grows, other rows take a 2nd line on save)',async({page})=>{
 await page.setViewportSize({width:1280,height:720});await open(page);
 const decks=[...Array(14)].map((_,i)=>({id:'d'+i,name:'Deck '+i,folderId:null,color:'#57c84d',description:'짧은 설명 '+i})),cards=decks.map(d=>({id:'c'+d.id,deckId:d.id,type:'basic',front:'Q',back:'A',frontMedia:[],backMedia:[]}));
 const state={schema:2,folders:[],decks,cards,ratings:{},events:[],trash:[],media:{},settings:{sort:'manual',layout:'list',theme:'system'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();
 await expect(page.locator('.deckgrid.library-list .decktile')).toHaveCount(14);
 for(const [w,h,n] of [[1280,720,8],[390,844,12]]){await page.setViewportSize({width:w,height:h});await page.waitForTimeout(300);
  const d=page.locator('.deck-description').nth(n),top=()=>d.evaluate(el=>Math.round(el.closest('.decktile').getBoundingClientRect().top));
  await d.evaluate(el=>scrollBy(0,el.getBoundingClientRect().top-400));await page.waitForTimeout(300);const t0=await top();
  await d.click();await page.waitForTimeout(400);await expect(d.locator('xpath=ancestor::article')).toHaveClass(/study-open/); /* a closed row: the first tap opens its buttons (2026-12-20) */
  const t1=await top();await d.click();await page.waitForTimeout(250);
  if(w<=850){await expect(page.locator('.deck-inline-input')).toHaveCount(0);await expect(d.locator('xpath=ancestor::article')).not.toHaveClass(/study-open/);continue} /* a phone row is one big button: the second tap folds it (2026-12-28) */
  await expect(page.locator('.deck-inline-input')).toHaveCount(1);expect(Math.abs(await top()-t1)).toBeLessThan(3);
  await page.keyboard.type(' 아주 긴 설명을 덧붙여서 두 줄이 넘어가게 만들어 봅니다'.repeat(3));await page.waitForTimeout(200);expect(Math.abs(await top()-t1)).toBeLessThan(3);
  await page.keyboard.press('Control+Enter');await page.waitForTimeout(900);expect(Math.abs(await top()-t1)).toBeLessThan(3)}
});

test('folder study: ▶ on the folder tile and at the top inside, all decks (sub-folders too) from the first unchecked card; 오답 복습 for the folder',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);
 const mk=(d,n)=>[...Array(n)].map((_,i)=>({id:d+i,deckId:d,type:'basic',front:d+' Q'+i,back:'A',frontMedia:[],backMedia:[]}));
 const state={schema:2,folders:[{id:'f',name:'Folder F',parentId:null,color:'#4f8ff7'},{id:'g',name:'Sub G',parentId:'f',color:'none'}],decks:[{id:'a',name:'Deck A',folderId:'f',color:'#57c84d',description:''},{id:'b',name:'Deck B',folderId:'g',color:'#57c84d',description:''},{id:'r',name:'Root deck',folderId:null,color:'#57c84d',description:''}],cards:[...mk('a',3),...mk('b',2),...mk('r',2)],ratings:{a0:'known',a2:'missed',b1:'missed'},events:[],trash:[],media:{},settings:{sort:'manual',layout:'grid',theme:'system'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();
 const tileBtn=page.locator('.foldertile:not([data-recent])').filter({hasText:'Folder F'}).locator('[data-action="study-folder"][data-mode="continue"]');await expect(tileBtn).toContainText('2장');
 await expect(page.locator('.foldertile:not([data-recent])').filter({hasText:'Folder F'}).locator('[data-action="study-folder"][data-mode="missed"]')).toContainText('2장'); // folder tiles have 오답 복습 too
 await tileBtn.click();await expect(page.locator('.study-deck-name')).toHaveText('Folder F');await expect(page.locator('.cs-cell')).toHaveCount(5);await expect(page.locator('.question')).toContainText('a Q1');
 await openOpts(page);await expect(page.locator('.study-options [data-pref="random"][data-pref-scope="study-session"]')).toHaveCount(1);await page.locator('.study-opts-toggle').click(); // folder sessions have 카드 랜덤 too (2026-12-19)
 await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await expect(page.locator('.question')).toContainText('b Q0'); // a2 (already checked) is passed over
 await page.locator('[data-action="study-exit"]').click();await page.locator('.foldertile:not([data-recent])').filter({hasText:'Folder F'}).locator('.folder-open').click();
 const top=page.locator('.folder-study-row');await expect(top.locator('[data-mode="continue"]')).toContainText('1장');await expect(top.locator('[data-mode="missed"]')).toContainText('2장');
 await top.locator('[data-mode="missed"]').click();await expect(page.locator('.cs-cell')).toHaveCount(2);await expect(page.locator('.question')).toContainText('a Q2');
 for(let k=0;k<2;k++){await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="missed"]').click()}
 await expect(page.locator('.summary-title')).toContainText('Folder F · 폴더 전체 학습');await expect(page.locator('.summary-view button.primary')).toHaveText('▶ 폴더 학습 계속 · 1장');await expect(page.locator('[data-action="study-folder-missed"]')).toContainText('2장');await page.locator('[data-action="study-folder-missed"]').click();await expect(page.locator('.cs-cell')).toHaveCount(2); // finished screen: 폴더 오답 복습
});

test('랜덤: cards of one answer or topic do not come close together — a deck, a run mixed the old way, 폴더 오답 and its 처음부터 (2026-12-27)',async({page})=>{page.setDefaultTimeout(8000);
 await page.setViewportSize({width:1280,height:800});await open(page);
 const cards=[...Array(48)].map((_,i)=>({id:'k'+i,deckId:i<24?'a':'b',type:'text',front:'문항 '+i,back:'정답 '+'가나다라마바사아자차카타'[i%12],star:i<4,source:'단원 '+Math.floor(i%24/6),frontMedia:[],backMedia:[]})),old=[...Array(24)].map((_,i)=>'k'+(i%2?12+(i-1)/2:i/2)); // old: every answer twice in a row
 await seedState(page,{folders:[{id:'f',name:'섞기 폴더',parentId:null,color:'none'}],decks:[{...plainDeck('a','섞는 덱'),folderId:'f',studySettings:{random:true,gradingMode:'individual',shuffleChoices:false}},{...plainDeck('b','섞는 덱 둘'),folderId:'f'}],cards,ratings:Object.fromEntries(cards.slice(24).map(c=>[c.id,'missed'])),
  settings:{sort:'manual',layout:'grid',theme:'system',sessionRandom:true,sessions:{a:{ids:old,i:0,furthest:0,results:{},visited:[],attempts:{},mode:'continue',deckId:'a',random:true,spread:1,complete:false}}}});
 const near=(ids,w=3)=>{let k=0;for(let i=1;i<ids.length;i++)for(let d=1;d<=w&&d<=i;d++)if(Number(ids[i].slice(1))%12===Number(ids[i-d].slice(1))%12)k++;return k};
 const seen=async n=>{const out=[];for(let k=0;k<n;k++){const q=page.locator('.active-study .prompt, .active-study .question').first();out.push('k'+(await q.textContent()).match(/문항 (\d+)/)[1]);if(k<n-1){const was='문항 '+out.at(-1).slice(1);await page.locator('[data-action="study-skip"]').first().click();await expect(q).not.toHaveText(was)}}return out};
 expect(near(old)).toBeGreaterThan(10);
 const row=page.locator('.foldertile:not([data-recent])').filter({hasText:'섞기 폴더'});
 await row.locator('[data-action="study-folder"][data-mode="missed"]').click();await expect(page.locator('.active-study')).toBeVisible();
 const run=await seen(24);expect(new Set(run).size).toBe(24);expect(run.every(x=>Number(x.slice(1))>=24)).toBe(true);expect(near(run)).toBeLessThan(2);
 // the deck was left in the middle of a run mixed the old way: the card it stopped at stays, the rest is mixed anew
 await page.locator('[data-action="study-exit"]').click();await row.locator('.folder-open').click();await go(page.locator('.decktile[data-item-id="a"] [data-action="study"][data-mode="continue"]'));
 const ids=await seen(24);expect([...ids].sort()).toEqual([...old].sort());expect(ids[0]).toBe('k0');expect(near(ids)).toBeLessThan(2);
 // ↺ 처음부터 학습 on the finished screen of a 랜덤 run mixes again and stays 랜덤; the card seen last does not come first
 await page.locator('[data-action="study-exit"]').click();await navTo(page,'favorites');await page.locator('[data-action="star-study"][data-mode="shuffle"]').click();let last='';
 const q=page.locator('.active-study .prompt, .active-study .question').first();for(let k=0;k<4;k++){await expect(q).toBeVisible();if(last)await expect(q).not.toHaveText(last);last=(await q.textContent()).trim();await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="missed"]').click()}
 await page.locator('[data-action="study-restart"]').click();await expect(page.locator('.active-study')).toBeVisible();expect((await q.textContent()).trim()).not.toBe(last);expect(new Set(await seen(4))).toEqual(new Set(['k0','k1','k2','k3']));
});

test('favorites sort: 덱 이름순 · 최신순 · 카드 이름순, and 순서대로 학습하기 follows it',async({page})=>{
 await page.setViewportSize({width:1280,height:760});await open(page);
 const state={schema:2,folders:[],decks:[{id:'b',name:'B deck',folderId:null,color:'#57c84d',description:''},{id:'a',name:'A deck',folderId:null,color:'#57c84d',description:''}],
  cards:[{id:'c1',deckId:'b',type:'basic',front:'Charlie',back:'x',star:true,frontMedia:[],backMedia:[]},{id:'c2',deckId:'a',type:'basic',front:'Bravo',back:'x',star:true,frontMedia:[],backMedia:[]},{id:'c3',deckId:'b',type:'basic',front:'Alpha',back:'x',star:true,frontMedia:[],backMedia:[]},{id:'c4',deckId:'a',type:'basic',front:'Delta',back:'x',star:false,frontMedia:[],backMedia:[]}],ratings:{},events:[],trash:[],media:{},settings:{sort:'manual',layout:'grid',theme:'system'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();
 await navTo(page,'favorites');const rows=page.locator('.resultrow strong'); // navTo waits for the page to finish gliding in: a click in its first frames can miss the sort button
 await expect(page.locator('[data-action="sort-favorites"][aria-pressed="true"]')).toHaveText('덱 이름순');await expect(rows).toHaveText(['Bravo','Charlie','Alpha']);
 await page.locator('[data-action="sort-favorites"][data-value="latest"]').click();await expect(rows).toHaveText(['Alpha','Bravo','Charlie']);
 await page.locator('[data-action="sort-favorites"][data-value="card"]').click();await expect(rows).toHaveText(['Alpha','Bravo','Charlie']);
 await page.locator('[data-action="sort-favorites"][data-value="deck"]').click();await expect(rows).toHaveText(['Bravo','Charlie','Alpha']);
 await page.locator('[data-action="star-study"][data-mode="all"]').click();await expect(page.locator('.question')).toContainText('Bravo');
});

test('linked-deck chooser labels a shared-drive copy and leaves it unticked when deleting (admin)',async({page})=>{
 await page.setViewportSize({width:1280,height:850});await open(page);
 const mine={schema:2,folders:[],decks:[{id:'md',name:'16. Mine',folderId:null,color:'#57c84d',description:''}],cards:[{id:'m1',deckId:'md',type:'basic',front:'Linked Q',back:'A',frontMedia:[],backMedia:[]}],ratings:{},events:[],trash:[],media:{},settings:{sort:'manual',layout:'grid',theme:'system'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(mine))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await navTo(page,'home');await expect(page.locator('.decktile').filter({hasText:'16. Mine'})).toHaveCount(1);
 await page.evaluate(async()=>{const st={schema:2,folders:[],decks:[{id:'sd',name:'13. Old name',folderId:null,color:'#57c84d',description:'',sourceId:'md'}],cards:[{id:'c1',deckId:'sd',type:'basic',front:'Linked Q',back:'A',sourceId:'m1',frontMedia:[],backMedia:[]}],ratings:{},events:[],trash:[],media:{},settings:{}};
  await window.__dcUseSharedDrive({isAdmin:true,email:'admin@test',read:async()=>({revision:1,manifest:null,state:structuredClone(st)}),head:async()=>1,write:async()=>{throw Error('no write expected')}})});
 await navTo(page,'shared');await expect(page.locator('.shared-section .decktile')).toHaveCount(1);await navTo(page,'home');
 await go(page.locator('.decktile').filter({hasText:'16. Mine'}).locator('[data-action="study"][data-mode="continue"]'));await act(page,'study-delete');await page.locator('#modalOK').click();
 await expect(page.locator('#modalTitle')).toHaveText('함께 삭제할 덱');const opt=page.locator('#modalBody .linked-deck-option.shared-option');await expect(opt).toHaveCount(1);
 await expect(opt).toContainText('13. Old name');await expect(opt).toContainText('공유 드라이브');await expect(opt.locator('[data-linked-deck]')).not.toBeChecked();
});

test('PDF 문제지: deck export lays every question beside its answer and opens the print dialog',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);
 const state={schema:2,folders:[],decks:[{id:'d',name:'Print deck',folderId:null,color:'#57c84d',description:'desc'}],cards:[
  {id:'c1',deckId:'d',type:'mcq',front:'Pick two',options:['Alpha','Bravo','Charlie'],correctIndices:[0,2],explanation:'because',frontMedia:[],backMedia:[]},
  {id:'c2',deckId:'d',type:'basic',front:'Front Q',back:'Back A',frontMedia:[],backMedia:[]},
  {id:'c3',deckId:'d',type:'cloze',front:'{{Courvoisier}} sign',back:'',frontMedia:[],backMedia:[]}],ratings:{},events:[],trash:[],media:{},settings:{sort:'manual',layout:'grid',theme:'system'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();
 await navTo(page,'home');await page.evaluate(()=>{window.__printed=0;window.print=()=>{window.__printed++}});
 await press(page.locator('.decktile [data-action="deck-export"]'));await page.locator('[data-export="pdf"]').click();await expect.poll(()=>page.evaluate(()=>window.__printed)).toBe(1);
 const rows=page.locator('#printArea .pq');await expect(rows).toHaveCount(3);await expect(page.locator('#printArea .pq-head h1')).toHaveText('Print deck');
 await expect(rows.nth(0).locator('.pq-q')).toContainText('Pick two');await expect(rows.nth(0).locator('.pq-opts li')).toHaveCount(3);await expect(rows.nth(0).locator('.pq-key')).toHaveText('① ③');await expect(rows.nth(0).locator('.pq-a')).toContainText('because');
 await expect(rows.nth(1).locator('.pq-a')).toContainText('Back A');await expect(rows.nth(2).locator('.pq-q .pq-blank')).toHaveCount(1);await expect(rows.nth(2).locator('.pq-q')).not.toContainText('Courvoisier');await expect(rows.nth(2).locator('.pq-a')).toContainText('Courvoisier');
 expect(await page.title()).toBe('Print deck 문제지');await page.evaluate(()=>dispatchEvent(new Event('afterprint')));await expect(rows).toHaveCount(0);expect(await page.title()).not.toContain('문제지');
});

test('home scroll stays where it was after visiting 설정 / 즐겨찾기',async({page})=>{
 await page.setViewportSize({width:1280,height:600});await open(page);
 const decks=[...Array(14)].map((_,i)=>({id:'d'+i,name:'Deck '+i,folderId:'f',color:'#57c84d',description:''})),cards=decks.map(d=>({id:'c'+d.id,deckId:d.id,type:'basic',front:'Q',back:'A',frontMedia:[],backMedia:[]}));
 const state={schema:2,folders:[{id:'f',name:'Big',parentId:null,color:'#4f8ff7'}],decks,cards,ratings:{},events:[],trash:[],media:{},settings:{sort:'manual',layout:'grid',theme:'system'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');await page.locator('.foldertile .folder-open').click();await expect(page.locator('.heading-path')).toHaveText('홈 › Big');
 await page.evaluate(()=>scrollTo(0,700));await page.waitForTimeout(200);const y=await page.evaluate(()=>scrollY);expect(y).toBeGreaterThan(300);
 await navTo(page,'favorites');await navTo(page,'settings');await navTo(page,'home');await expect(page.locator('.heading-path')).toHaveText('홈 › Big');await expect.poll(()=>page.evaluate(()=>Math.round(scrollY))).toBe(Math.round(y));
});
test('flashcard: tapping the card shows the answer and tapping again the question; a toast goes away when tapped; an unrated answered card comes back as a question',async({page})=>{
 await open(page);const state={schema:2,folders:[],decks:[{id:'d',name:'Tap D',folderId:null,color:'none',description:''}],cards:[{id:'a',deckId:'d',type:'basic',front:'Front A',back:'Back A'},{id:'b',deckId:'d',type:'mcq',front:'Pick B',back:'',options:['x','B','z'],correctIndex:1},{id:'c',deckId:'d',type:'basic',front:'Front C',back:'Back C'}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');await go(page.locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.prompt')).toHaveText('Front A');
 await page.locator('#toast').click({position:{x:8,y:8}});await expect(page.locator('#toast')).toBeHidden(); // 백업 복원's own message
 const q=page.locator('.active-study>.study-stage>.question');const tap=async()=>{const b=await q.boundingBox();await page.mouse.click(b.x+b.width/2,b.y+b.height-30)};
 await tap();await expect(page.locator('.prompt')).toHaveText('Back A');await tap();await expect(page.locator('.prompt')).toHaveText('Front A');
 await page.evaluate(()=>{const t=document.querySelector('#toast');t.textContent='작업에 실패했습니다.';t.hidden=false});await page.locator('#toast').click();await expect(page.locator('#toast')).toBeHidden();
 await page.locator('[data-action="study-skip"]').first().click();await expect(page.locator('.prompt')).toHaveText('Pick B');await page.locator('.choice[data-index]').filter({hasText:'x'}).evaluate(e=>e.click());await expect(page.locator('.choice.wrong')).toHaveCount(1); // a wrong pick stays on the card
 await page.locator('[data-action="study-next"],[data-action="study-skip"]').first().click();await expect(page.locator('.prompt')).toHaveText('Front C');await page.locator('[data-action="study-prev"]').first().click();
 await expect(page.locator('.prompt')).toHaveText('Pick B');await expect(page.locator('.choice.right,.choice.wrong')).toHaveCount(0); // graded but not rated with 다시 보기/암기 완료 → the question again
});
test('PDF 문제지: a question with many photos and a long explanation fits on one page — photos in an even grid, the first page is not left empty (2026-12-21)',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);
 const ph=await page.evaluate(()=>[[900,600],[600,900],[1200,500],[700,700],[1000,800],[800,1100]].map(([w,h])=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle='#ccc';g.fillRect(0,0,w,h);return c.toDataURL('image/png')}));
 const media={};ph.forEach((d,i)=>media['p'+i]={data:d});const exp='| 항목 | 내용 |\n|---|---|\n'+Array.from({length:14},(_,i)=>'| 줄 '+i+' | '+'긴 해설 문장입니다 '.repeat(6)+' |').join('\n');
 const state={schema:2,folders:[],decks:[{id:'d',name:'Bones',folderId:null,color:'none',description:''}],cards:[
  {id:'c1',deckId:'d',type:'image',front:'',back:'foramen',frontMedia:['p0','p1','p2','p3','p4','p5'],backMedia:[],explanation:exp},{id:'c2',deckId:'d',type:'image',front:'',back:'one',frontMedia:['p0'],backMedia:[]}],ratings:{},events:[],trash:[],media,settings:{sort:'manual',layout:'grid'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();
 await navTo(page,'home');await page.evaluate(()=>{window.__printed=0;window.print=()=>{window.__printed++}});
 await press(page.locator('.decktile [data-action="deck-export"]'));await page.locator('[data-export="pdf"]').click();await expect.poll(()=>page.evaluate(()=>window.__printed)).toBe(1);
 const rows=page.locator('#printArea .pq');await expect(rows.nth(0).locator('.pq-imgs.multi .pq-img')).toHaveCount(6);await expect(rows.nth(1).locator('.pq-imgs:not(.multi) .pq-img')).toHaveCount(1);
 // laid out at the printed width (A4 less the margins), the title and the first question together fit on the first page
 const fit=await page.evaluate(()=>{const el=document.getElementById('printArea'),mm=96/25.4;el.classList.add('pq-measure');el.style.width=186*mm+'px';const d=el.querySelector('.pq-deck'),top=d.querySelector('.pq-head').getBoundingClientRect().height+d.querySelector('.pq-cols').getBoundingClientRect().height,h=[...el.querySelectorAll('.pq')].map(x=>x.getBoundingClientRect().height);el.classList.remove('pq-measure');el.style.width='';return {ok:top+h[0]<=270*mm,each:h.every(v=>v<=270*mm),cells:new Set([...el.querySelectorAll('.pq-imgs.multi .pq-img')].map(i=>Math.round(i.getBoundingClientRect().height))).size}});
 expect(fit).toEqual({ok:true,each:true,cells:1});
 await page.evaluate(()=>dispatchEvent(new Event('afterprint')));
});
test('press and hold a deck starts selection with it picked; shared decks also get the PDF/JSON export choice',async({page})=>{
 await open(page);const state={schema:2,folders:[],decks:[{id:'d1',name:'Hold A',folderId:null,color:'none',description:''},{id:'d2',name:'Hold B',folderId:null,color:'none',description:''},{id:'s1',name:'Shared S',folderId:null,color:'none',description:'',shared:true}],cards:[{id:'c1',deckId:'d1',type:'basic',front:'Q',back:'A'},{id:'c2',deckId:'s1',type:'basic',front:'SQ',back:'SA'}],ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');const tile=page.locator('.decktile').filter({hasText:'Hold B'});const b=await tile.locator('.no-cards').boundingBox();
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.waitForTimeout(700);await page.mouse.up();
 await expect(page.locator('.selectionbar')).toContainText('1개 선택');await expect(tile.locator('input[data-select]')).toBeChecked();await expect(page.locator('.decktile').filter({hasText:'Hold A'}).locator('input[data-select]')).not.toBeChecked();
 await page.locator('[data-action="select-mode"]').first().click();
 await navTo(page,'shared');const st=page.locator('.decktile').filter({hasText:'Shared S'});await st.locator('.tile-more').click();await expect(st.locator('[data-action="deck-export"]')).toHaveAttribute('aria-label',/^내보내기/);
 await st.locator('[data-action="deck-export"]').click();await expect(page.locator('[data-export="json"]')).toBeVisible();await expect(page.locator('[data-export="pdf"]')).toBeVisible();
});

test('학습 모드: the deck is studied as 객관식 (4 · 5 · 15 · typed choices from the other answers), 주관식 or 실루엣 chosen after ▶ 이어서 학습 — cards stay as made, and the form is changed only by starting again (2026-12-20)',async({page})=>{
 await open(page);await page.setViewportSize({width:1280,height:800});
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mP8z8DwnwEJMAIAPDwB/SNGRT8AAAAASUVORK5CYII=';
 const cards=[{id:'t1',deckId:'a',type:'text',front:'혈액을 내보내는 기관?',back:'심장'},{id:'m1',deckId:'a',type:'mcq',front:'해독 기관?',options:['폐','간','신장'],correctIndex:1,explanation:'간이 해독'},{id:'t2',deckId:'a',type:'text',front:'호흡 기관?',back:'폐'},{id:'t3',deckId:'a',type:'text',front:'소변을 만드는 기관?',back:'신장'},{id:'p1',deckId:'a',type:'image',front:'',back:'뇌',frontMedia:['img']}];
 const state={schema:2,folders:[],decks:[{id:'a',name:'장기',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}],cards,ratings:{},events:[],trash:[],media:{img:{data:png}},settings:{autoCorrectQuiz:false}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');const tile=page.locator(DECK+'[data-item-id="a"]'),tag=page.locator('.study-mode-tag'),q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question');
 // open the row, press ▶ 이어서 학습, then the way; mcq(n) = 객관식 모드 with a choice count from the box or typed in
 const start=async as=>{await tile.locator('.deck-total').click();await expect(tile).toHaveClass(/study-open/);await go(tile.locator('.study-what[data-mode="continue"]'),as)};
 const mcq=async n=>{await start('mcq');await expect(page.locator('.mcq-pick [data-count]')).toHaveCount(3);if([4,5,15].includes(n))await page.locator('.mcq-pick [data-count="'+n+'"]').click();else{await page.locator('.mcq-pick input').fill(String(n));await page.locator('.mcq-pick [data-action="study-mcq-custom"]').click()}await expect(page.locator('.mcq-pick')).toHaveCount(0);await expect(tag).toContainText('객관식 모드 '+n+'지')};
 const leave=async()=>{await page.locator('.active-study [data-action="study-exit"]').first().click();await expect(page.locator('.home-heading h1')).toBeVisible()};
 // three what buttons, the ways folded behind them, the same in the list drawer and in box view (2026-12-23)
 const sg=tile.locator('.study-go');for(const v of ['list','grid']){await page.locator('[data-action="layout"][data-value="'+v+'"]').click();await expect(page.locator('.deckgrid.library-list')).toHaveCount(v==='list'?1:0);await expect(sg).toHaveCount(1);await expect(sg).toHaveAttribute('data-step','');
  expect(await sg.locator('.study-what').evaluateAll(l=>l.map(b=>b.dataset.mode+':'+b.dataset.action+':'+b.dataset.as+':'+b.disabled+':'+b.getAttribute('aria-expanded')))).toEqual(['continue:study::false:false','restart:study::false:false','missed:study::true:false']);
  expect(await sg.locator('.study-mode').evaluateAll(l=>l.map(b=>b.dataset.action+':'+(b.dataset.as??'')))).toEqual(['study-as:','study-mcq-pick:','study-as:text','study-as:silhouette']);await expect(sg.locator('.study-mode')).toHaveText(['원본 모드','객관식 모드▾','주관식 모드','실루엣 모드']);await expect(sg.locator('.study-how')).toBeHidden();
  await expect(page.locator((v==='grid'?'.studybuttons':'.study-drawer')+'>.study-go')).toHaveCount(1);
  if(v==='grid')await expect.poll(()=>sg.locator('.study-what').evaluateAll(l=>new Set(l.map(b=>Math.round(b.getBoundingClientRect().y))).size)).toBe(1)} /* box view: the three share one line */
 await page.locator('[data-action="layout"][data-value="list"]').click();await expect(page.locator('.deckgrid.library-list')).toHaveCount(1);
 await expect(page.locator('[data-action="study-answer-mode"]')).toHaveCount(0); // no switches any more
 await mcq(5);
 const ch=q.locator('.choice');await expect(ch).toHaveCount(5);const labels=await q.locator('.choice .choice-text').allInnerTexts();expect(labels.map(t=>t.split('\n')[0].trim()).sort()).toEqual(['간','뇌','신장','심장','폐'].sort());
 await openOpts(page);await expect(page.locator('[data-action="study-answer-mode"],.study-options [data-pref="silhouette"]')).toHaveCount(0);await page.locator('.study-opts-toggle').click();
 const right=ch.filter({hasText:'심장'});await right.evaluate(e=>e.click());await expect(right).toHaveClass(/right/);
 await page.locator('[data-action="study-next"],[data-action="study-skip"]').first().evaluate(e=>e.click());await expect(ch).toHaveCount(5); /* the 객관식 card has the picked count too (2026-12-22) */await expect(ch.filter({hasText:'간'})).toHaveCount(1);
 // 주관식 모드: the 객관식 card is answered from memory
 await leave();await start('text');await expect(tag).toHaveText(/^주관식 모드/);await expect(ch).toHaveCount(0);await expect(q).toHaveClass(/study-type-image/);
 await page.locator('[data-action="study-submit"]').click();await expect(q.locator('.img-answer')).toHaveText('간');
 expect(await page.evaluate(()=>window.__dcState?.().cards.map(c=>c.type).join(',')??'')).toMatch(/^(|text,mcq,text,text,image)$/); /* the stored cards never changed */
 // the tag only says the form: pressing it changes nothing. 원본 모드 from the list = as made
 expect(await tag.evaluate(e=>e.tagName+e.querySelectorAll('button,[data-action]').length)).toBe('SPAN0');await tag.click();await expect(tag).toHaveText(/^주관식 모드/);await expect(ch).toHaveCount(0);
 await leave();await start('');await expect(q).toContainText('해독 기관?');await expect(tag).toHaveCount(0);await expect(ch).toHaveCount(3);
 // another choice count, picked or typed, is another start — on the same card
 for(const n of [3,4,2]){await leave();await mcq(n);await page.locator('.cs-cell').nth(1).evaluate(e=>e.click());await expect(q).toContainText('해독 기관?');await expect(ch).toHaveCount(n);await tag.click();await expect(page.locator('.mcq-pick')).toHaveCount(0)}
 await ch.filter({hasText:'간'}).evaluate(e=>e.click());await expect(q.locator('.choice.right')).toHaveCount(1);
 await leave();await mcq(3);await page.locator('.cs-cell').nth(2).evaluate(e=>e.click());await expect(ch).toHaveCount(3);
 await leave();await start('');await expect(page.locator('.active-study')).toBeVisible();await expect(tag).toHaveCount(0);
 // 실루엣 모드: the photo card becomes a shadow
 await leave();await start('silhouette');await expect(tag).toHaveText(/^실루엣 모드/);
 await page.locator('.cs-cell').nth(4).evaluate(e=>e.click());await expect(q).toHaveClass(/sil-shadow/);
 await page.locator('[data-action="study-submit"]').click();await expect(q).not.toHaveClass(/sil-shadow/);await expect(q.locator('.img-answer')).toHaveText('뇌');
});
test('실루엣으로 맞히기: the question photo is a shadow until the answer — transparent photos as they are, a white background is cut away; old 실루엣 cards are plain 주관식 (2026-12-21)',async({page})=>{
 await open(page);await page.setViewportSize({width:1280,height:800});
 const [clearPng,whitePng]=await page.evaluate(()=>{const mk=bg=>{const c=document.createElement('canvas');c.width=120;c.height=80;const g=c.getContext('2d');if(bg){g.fillStyle=bg;g.fillRect(0,0,120,80)}g.fillStyle='#c33';g.beginPath();g.arc(60,40,25,0,7);g.fill();return c.toDataURL('image/png')};return [mk(null),mk('#fff')]});
 const state={schema:2,folders:[],decks:[{id:'a',name:'Shadow',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}},{id:'b',name:'Old',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}],cards:[
  {id:'s1',deckId:'a',type:'image',front:'',back:'원',frontMedia:['m1']},{id:'s2',deckId:'a',type:'image',front:'',back:'흰 원',frontMedia:['m2']},{id:'o1',deckId:'b',type:'image',silhouette:true,front:'',back:'옛 실루엣',frontMedia:['m1']}],ratings:{},events:[],trash:[],media:{m1:{data:clearPng},m2:{data:whitePng}},settings:{}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 const start=async(id,as)=>{const sg=page.locator(DECK+'[data-item-id="'+id+'"] .study-go');await sg.locator('.study-what[data-mode="continue"]').evaluate(b=>b.click());await expect(sg).toHaveAttribute('data-step','continue');await sg.locator('.study-how [data-as="'+as+'"]').evaluate(b=>b.click())};
 await navTo(page,'home');await start('a','silhouette'); /* 원본 모드 studies the cards as made */
 const q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question'),img=q.locator('.zoom-frame img').first();
 await expect(q).toHaveClass(/silhouette/);await expect(q).toHaveClass(/sil-shadow/);await expect(q.locator('.study-card-head .tag')).toHaveText('실루엣');
 await expect(img).toHaveAttribute('data-sil','alpha');expect(await img.evaluate(i=>getComputedStyle(i).filter)).toBe('brightness(0)');
 await img.evaluate(i=>i.__mark=1);await page.locator('[data-action="study-submit"]').click();await expect(q).not.toHaveClass(/sil-shadow/);expect(await img.evaluate(i=>i.__mark)).toBe(1); /* the same decoded photo element is kept — a new one flashed once on the first reveal */await expect.poll(()=>img.evaluate(i=>getComputedStyle(i).filter)).toBe('none');
 await page.locator('[data-action="study-rate"][data-rating="known"]').click();
 await expect(q.locator('.img-answer-row')).toHaveCount(0);await expect(img).toHaveAttribute('data-sil','cut');await expect(img).toHaveAttribute('src',/^blob:/);
 // the white was taken away from the edges in, the red disc stays
 const px=await img.evaluate(async i=>{const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const g=c.getContext('2d');g.drawImage(i,0,0);return [g.getImageData(2,2,1,1).data[3],g.getImageData(c.width/2,c.height/2,1,1).data[3]]});expect(px).toEqual([0,255]);
 // 실루엣 is no card type: the card editor doesn't offer it, and a card once made as 실루엣 studies as a plain 주관식 photo card
 await page.locator('[data-action="study-edit"]').evaluate(b=>b.click());await expect(page.locator('#quick-type option[value="silhouette"]')).toHaveCount(0);await page.locator('#modal .modal-close').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');
 await start('b','');await expect(q.locator('.img-answer-row')).toHaveCount(0);await expect(q).not.toHaveClass(/silhouette/);await expect(q.locator('.study-card-head .tag')).toHaveText('주관식');
});
test('학습 모드: photo-structure and 주관식 cards have no answer box; the photo fills the card, then shrinks for a big centred answer with a 해설 dropdown',async({page})=>{
 await open(page);await page.setViewportSize({width:1280,height:800});
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mP8z8DwnwEJMAIAPDwB/SNGRT8AAAAASUVORK5CYII=';
 const state={schema:2,folders:[],decks:[{id:'a',name:'Photo',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}],cards:[
  {id:'p',deckId:'a',type:'image',front:'',back:'좌심실',frontMedia:['img'],note:'2024 땡시 3번',explanation:'심첨부를 이루는 두꺼운 벽'},
  {id:'t',deckId:'a',type:'text',front:'간성뇌증 치료제?',back:'락툴로스'}],ratings:{},events:[],trash:[],media:{img:{data:png}},settings:{autoCorrectQuiz:true}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');await go(page.locator('[data-action="study"][data-mode="continue"]').first());
 const q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question');
 await expect(q).toHaveClass(/study-type-image/);await expect(q.locator('#studyAnswer')).toHaveCount(0);await expect(q.locator('.prompt')).toHaveCount(0);
 await expect(q.locator('.study-card-head .head-note')).toHaveText('2024 땡시 3번');
 // computer: the study top row (back, deck name, gauge, ‹ n/m ›) is the top of the card frame (the same on every card type)
 await expect(page.locator('.active-study.framed.photo-top')).toHaveCount(1);await expect(page.locator('.active-study>.study-top [data-action="study-exit"]')).toBeVisible();await expect(page.locator('.active-study>.study-top .study-position')).toHaveText('1 / 2');await expect(page.locator('.active-study>.study-top .study-title-note')).toHaveText('2024 땡시 3번');
 await expect.poll(()=>page.evaluate(()=>{const t=document.querySelector('.active-study>.study-top').getBoundingClientRect(),c=document.querySelector('.active-study>.study-stage>.question').getBoundingClientRect();return Math.abs(t.bottom-c.top)<=8&&Math.abs(t.left-c.left)<=1&&Math.abs(t.right-c.right)<=1})).toBe(true); // 2026-12-20: one framed card on every card type — the top row is the card's own top
 const size=()=>q.locator('.study-question-body img').first().evaluate(i=>Math.round(i.getBoundingClientRect().width)+'x'+Math.round(i.getBoundingClientRect().height));
 await page.waitForTimeout(300);await expect(q.locator('.img-answer-row')).toHaveCount(0);const before=await size();
 // zoom right in the card: a plain two-finger scroll does not zoom; pinch (ctrl+wheel) / double-click zooms (the frame keeps its size),
 // a two-finger scroll then pans without changing the zoom, double-click resets; no full-screen viewer; the badge is just the ratio
 const fr=q.locator('.zoom-frame').first(),fb=await fr.boundingBox();expect(await fr.getAttribute('title')).toBeNull();await page.mouse.move(fb.x+fb.width*.6,fb.y+fb.height*.4);await page.mouse.wheel(0,-120);await page.waitForTimeout(100);await expect(fr).not.toHaveClass(/is-zoomed/);
 await page.keyboard.down('Control');for(let i=0;i<4;i++)await page.mouse.wheel(0,-60);await page.keyboard.up('Control');
 await expect(fr).toHaveClass(/is-zoomed/);expect(JSON.stringify(await fr.boundingBox())).toBe(JSON.stringify(fb));
 const zk=await fr.getAttribute('data-zoom');expect(zk).toMatch(/^[\d.]+×$/);const tf=()=>fr.evaluate(f=>f.firstElementChild.style.transform);const t0=await tf();
 await page.mouse.wheel(30,40);await page.waitForTimeout(100);expect(await tf()).not.toBe(t0);expect(await fr.getAttribute('data-zoom')).toBe(zk);
 // panning far stops at the photo's own edges (a letterboxed photo stays caught at the frame side, never slides off into the empty band)
 const edges=()=>fr.evaluate(f=>{const i=f.querySelector('img'),r=i.getBoundingClientRect(),F=f.getBoundingClientRect(),nr=i.naturalWidth/i.naturalHeight;let L=r.left,R=r.right,T=r.top,B=r.bottom;if(r.width/r.height>nr){const w=r.height*nr;L+=(r.width-w)/2;R=L+w}else{const h=r.width/nr;T+=(r.height-h)/2;B=T+h}return{l:L-F.left,r:F.right-R,t:T-F.top,b:F.bottom-B,cw:R-L,fw:F.width}});
 for(const [dx,dy] of [[4000,0],[-4000,0],[0,4000],[0,-4000]]){await page.mouse.wheel(dx,dy);await page.waitForTimeout(60);const e=await edges();
  if(e.cw>=e.fw)expect(Math.min(-e.l,-e.r)).toBeGreaterThan(-1.5);else expect(Math.min(e.l,e.r)).toBeGreaterThan(-1.5);
  const v=await fr.evaluate(f=>{const i=f.querySelector('img').getBoundingClientRect(),F=f.getBoundingClientRect();return i.right>F.left+5&&i.left<F.right-5});expect(v).toBe(true)}await page.mouse.dblclick(fb.x+fb.width/2,fb.y+fb.height/2);await expect(fr).not.toHaveClass(/is-zoomed/);await expect(page.locator('.image-viewer')).toHaveCount(0);
 await page.locator('[data-action="study-submit"]').first().click();await page.waitForTimeout(500);
 await expect(q.locator('.img-answer')).toHaveText('좌심실');const w=s=>Number(s.split('x')[0]);expect(w(await size())).toBeLessThanOrEqual(w(before));
 const mid=await q.locator('.img-answer').evaluate(e=>{const a=e.closest('.img-answer-main').getBoundingClientRect(),r=e.closest('.img-answer-row').getBoundingClientRect();return Math.abs((a.left+a.right)/2-(r.left+r.right)/2)});expect(mid).toBeLessThan(3);
 // not graded by itself: the rating is the user's (다시 보기 / 암기 완료), no auto move
 await page.waitForTimeout(400);await expect(q).toHaveClass(/study-type-image/);await expect(page.locator('.cs-cell.cs-missed,.cs-cell.cs-known')).toHaveCount(0);
 /* wide screen (2026-12-20): the explanation sits in a panel on the right; the bar between resizes it and the share is kept */
 await expect(q).toHaveClass(/side-exp/);await expect(q.locator('.exp-drop')).toHaveCount(0);await expect(q.locator('.sx-panel')).toContainText('심첨부');
 /* F (or the chevron on the bar) folds the explanation away and back — remembered on this device */ await page.keyboard.press('KeyF');await expect(page.locator('html')).toHaveClass(/sx-folded/);await expect(q.locator('.sx-panel')).toHaveCSS('opacity','0');await q.locator('.sx-fold').evaluate(e=>e.click());await expect(page.locator('html')).not.toHaveClass(/sx-folded/);await expect(q.locator('.sx-panel')).toHaveCSS('opacity','1');
 await expect.poll(()=>q.evaluate(e=>e.getAnimations({subtree:true}).filter(a=>a.playState!=='finished').length)).toBe(0); /* the bar slides to its place (2026-12-27) */
 for(let i=0;i<3;i++){await page.keyboard.press('KeyF');await page.waitForTimeout(90)}await expect(page.locator('html')).toHaveClass(/sx-folded/);await expect.poll(()=>q.locator('.sx-panel').evaluate(e=>e.style.position+e.style.width+e.style.opacity)).toBe('');await page.keyboard.press('KeyF');await expect(page.locator('html')).not.toHaveClass(/sx-folded/);await expect.poll(()=>q.evaluate(e=>e.getAnimations({subtree:true}).filter(a=>a.playState!=='finished').length)).toBe(0);await expect(q.locator('.sx-panel')).toBeVisible();
 {const bar=q.locator('.sx-split'),bb=await bar.boundingBox(),pw=(await q.locator('.sx-panel').boundingBox()).width;await page.mouse.move(bb.x+bb.width/2,bb.y+bb.height/2);await page.mouse.down();await page.mouse.move(bb.x-120,bb.y+bb.height/2,{steps:6});await page.mouse.up();await expect.poll(async()=>(await q.locator('.sx-panel').boundingBox()).width).toBeGreaterThan(pw+80);expect(Number(await page.evaluate(()=>localStorage.getItem('dc-side-split')))).toBeGreaterThan(.42)}
 await page.setViewportSize({width:1000,height:800});await page.locator('[data-action="study-retry-card"]').click();await page.locator('[data-action="study-submit"]').click();await expect(q).not.toHaveClass(/side-exp/);
 await expect(q.locator('.exp-drop-body')).not.toBeVisible();await q.locator('.exp-drop summary').click({position:{x:8,y:8}});await expect(q.locator('.exp-drop-body')).toContainText('심첨부');await q.locator('.img-answer').click();await expect(q.locator('.exp-drop-body')).not.toBeVisible();await page.keyboard.press('KeyF');await expect(q.locator('.exp-drop-body')).toBeVisible();await page.keyboard.press('KeyF');await expect(q.locator('.exp-drop-body')).not.toBeVisible(); /* S = 해설 펼치기/접기 (2026-12-19) */await q.locator('.exp-drop summary').click({position:{x:8,y:8}});await expect(q.locator('.exp-drop-body')).toBeVisible();await page.keyboard.press('KeyF');await expect(q.locator('.exp-drop-body')).not.toBeVisible();await q.locator('.exp-key').click();await expect(q.locator('.exp-drop-body')).not.toBeVisible();await page.keyboard.press('KeyG');await expect(page.locator('.exp-key kbd')).toHaveText('G'); /* the chip changes the key, it doesn't open 해설 */await page.keyboard.press('KeyG');await expect(q.locator('.exp-drop-body')).toBeVisible();
 await page.locator('[data-action="study-rate"][data-rating="known"]').first().click();
 await expect(q).toHaveClass(/study-type-image no-photo/);await expect(q.locator('#studyAnswer')).toHaveCount(0); /* 주관식 shares the photo screen (2026-12-19) */
 await page.locator('[data-action="study-submit"]').first().click();await expect(q.locator('.img-answer')).toHaveText('락툴로스');await expect(q.locator('.prompt')).toHaveText('간성뇌증 치료제?');
 await page.locator('[data-action="study-retry-card"]').first().click();await expect(q.locator('.img-answer')).toHaveCount(0);
 // 주관식 answer box: the ✎ 입력 switch beside 정답 보기 turns it on (kept on this device) — typing + Enter grades it (user 2026-12-19)
 await page.locator('.type-toggle').click();await expect(q.locator('#studyAnswer')).toBeVisible();await expect(page.locator('.type-toggle')).toHaveAttribute('aria-pressed','true');await q.locator('#studyAnswer').fill('락툴로즈');await q.locator('#studyAnswer').press('Enter');await expect(q.locator('.img-mine .mm-ok')).toHaveText('락툴로');await expect(q.locator('.img-mine .mm-bad')).toHaveText('즈'); /* only the wrong letter is struck */
 await page.locator('[data-action="study-retry-card"]').first().click();await expect(q.locator('#studyAnswer')).toBeVisible();await q.locator('#studyAnswer').fill('락툴로스');await q.locator('#studyAnswer').press('Enter');await page.waitForTimeout(900);await navTo(page,'home');await expect(page.locator('.decktile:not([data-recent]) .deck-total').first()).toContainText('2 / 2'); // graded right → 암기 완료 (auto move ends the deck)
 expect(await page.evaluate(()=>localStorage.getItem('dc-type-answer'))).toBe('1');await page.evaluate(()=>localStorage.removeItem('dc-type-answer'));
});
test('주관식 정답 reveal: no scrollbar comes and goes while it plays, and the answer moves together with the question and the photo (2026-12-22)',async({page})=>{
 await open(page);await page.setViewportSize({width:1440,height:900});
 const photo=(w,h)=>page.evaluate(([w,h])=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#48c';x.fillRect(0,0,w,h);return c.toDataURL('image/jpeg',.7)},[w,h]);
 const ex='방광삼각은 두 요관구멍과 속요도구멍 사이의 매끈한 부분이다. '.repeat(3),wide=await photo(1600,900),tall=await photo(800,1500);
 const cards=[{type:'text',front:'골반 저 구조의 이름은?',back:'항문올림근',explanation:ex},{type:'image',front:'이 구조는?',back:'방광',frontMedia:['w'],explanation:ex},{type:'image',front:'',back:'요관',frontMedia:['t']}].map((c,i)=>({id:'c'+i,deckId:'a',note:'골반',...c}));
 const state={schema:2,folders:[],decks:[{id:'a',name:'골반',folderId:null,color:'none',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}],cards,ratings:{},events:[],trash:[],media:{w:{data:wide},t:{data:tall}},settings:{layout:'grid'}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await navTo(page,'home');
 await go(page.locator('[data-action="study"][data-mode="continue"]').first());const q=page.locator('.active-study>.study-stage>.question');await expect(q).toBeVisible();
 for(let i=0;i<cards.length;i++){await page.waitForTimeout(500);for(const act of ['study-submit','study-retry-card']){
  const r=await page.evaluate(act=>new Promise(done=>{const bars=new Set(),gaps=[],t0=performance.now();document.querySelector('.active-study [data-action="'+act+'"]').click();
   const tick=()=>{const q=document.querySelector('.active-study>.study-stage>.question'),b=q.querySelector('.study-question-body');for(const e of [q,b]){const cs=getComputedStyle(e);if(/auto|scroll/.test(cs.overflowY)&&e.scrollHeight>e.clientHeight+1)bars.add('y');if(/auto|scroll/.test(cs.overflowX)&&e.scrollWidth>e.clientWidth+1)bars.add('x')}
    const an=q.querySelector('.img-answer')?.getBoundingClientRect(),up=(q.querySelector('.study-question-body>:is(.prompt,.sq-q)')||q.querySelector('.zoom-frame img'))?.getBoundingClientRect();if(an&&up)gaps.push(an.left+an.width/2-up.left-up.width/2);
    if(performance.now()-t0<750)requestAnimationFrame(tick);else done({bars:[...bars],drift:gaps.length?Math.max(...gaps)-Math.min(...gaps):0,still:!!document.querySelector('.reveal-still')})};requestAnimationFrame(tick)}),act);
  expect(r.bars,i+' '+act).toEqual([]);expect(r.drift,i+' '+act).toBeLessThan(6);expect(r.still).toBe(false)}
  if(i<cards.length-1)await page.locator('[data-action="study-skip"],[data-action="study-next"]').first().evaluate(b=>b.click())}
});
test('study motion: a graded MCQ, a photo MCQ, the 입력 box and a question+answer photo card never jump a frame, and the two photos never overlap (2026-12-23)',async({page})=>{
 await open(page);await page.setViewportSize({width:1440,height:900});
 const photo=c=>page.evaluate(c=>{const v=document.createElement('canvas');v.width=1200;v.height=900;const x=v.getContext('2d');x.fillStyle=c;x.fillRect(0,0,1200,900);return v.toDataURL('image/jpeg',.7)},c);
 const mcq={type:'mcq',options:['방광','요도','요관','전립샘','정낭'],correctIndex:3,explanation:'방광 아래에 있는 샘',optionNotes:['가','나','다','라','마']};
 const cards=[{...mcq,front:'옳은 것은?'},{...mcq,front:'사진의 구조는?',frontMedia:['w']},{type:'image',front:'상피의 종류는?',back:'이행상피',frontMedia:['w'],backMedia:['t'],explanation:'우산세포'}].map((c,i)=>({id:'c'+i,deckId:'a',...c}));
 const state={schema:2,folders:[],decks:[{id:'a',name:'골반',folderId:null,color:'none',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}],cards,ratings:{},events:[],trash:[],media:{w:{data:await photo('#48c')},t:{data:await photo('#4a8')}},settings:{layout:'grid'}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await navTo(page,'home');
 await go(page.locator('[data-action="study"][data-mode="continue"]').first());await expect(page.locator('.active-study>.study-stage>.question')).toBeVisible();
 // right after the click (before anything has moved) every piece must still be where it was
 const press=act=>page.evaluate(act=>new Promise(done=>{const Q='.active-study>.study-stage>.question',box=e=>{const r=e?.getBoundingClientRect();return r?.width?[r.left,r.top,r.right,r.bottom]:null},pic=e=>{const r=box(e);if(!r)return null;const k=Math.min((r[2]-r[0])/e.naturalWidth,(r[3]-r[1])/e.naturalHeight),x=(r[0]+r[2])/2,y=(r[1]+r[3])/2,w=e.naturalWidth*k/2,h=e.naturalHeight*k/2;return[x-w,y-h,x+w,y+h]} /* the picture as drawn (object-fit: contain) */,look=()=>{const q=document.querySelector(Q);return{c:[...q.querySelectorAll('.choice[data-index]')].map(e=>box(e.querySelector('.choice-morph-box')||e)),q:box(q.querySelector('.study-question-body>:is(.prompt,.sq-q)')),p:pic(q.querySelector('.study-question-body .zoom-frame img')),w:q.querySelector('.study-question-body').clientWidth-parseFloat(getComputedStyle(q.querySelector('.study-question-body')).paddingRight)}};
  const before=look();document.querySelector('.active-study [data-action="'+act+'"]').click();let first=null,over=0,ghosts=0;const widths=new Set(),t0=performance.now();
  const tick=()=>{const now=look();first??=now;ghosts=Math.max(ghosts,document.querySelectorAll('.reveal-ghost').length);widths.add(Math.round(now.w));
   const bk=document.querySelector(Q+' .qa-back'),m=bk&&getComputedStyle(bk).clipPath.match(/inset\(([^)]*)\)/),b=pic(bk?.querySelector('img'));if(b&&now.p){const cut=m?m[1].split(' ').map(parseFloat):[0];over=Math.max(over,now.p[2]-Math.max(b[0],box(bk)[0]+(cut.length>3?cut[3]:0)))}
   if(performance.now()-t0<800)requestAnimationFrame(tick);else{const d=(a,b)=>a&&b?Math.max(...a.map((v,i)=>Math.abs(v-b[i]))):0;done({c:Math.max(0,...before.c.map((x,i)=>d(x,first.c[i]))),q:d(before.q,first.q),p:d(before.p,first.p),over,ghosts,widths:widths.size})}};requestAnimationFrame(tick)}),act);
 const next=async()=>{await page.locator('[data-action="study-skip"],[data-action="study-next"]').first().evaluate(b=>b.click());await page.waitForTimeout(600)};await page.waitForTimeout(500);
 for(const act of ['study-reveal','study-retry-card']){const r=await press(act);expect(r.c,act).toBeLessThan(8);expect(r.widths,act).toBeLessThanOrEqual(2)}
 await next();for(const act of ['study-reveal','study-retry-card'])expect((await press(act)).ghosts,act).toBeGreaterThanOrEqual(6); // the old question and choices fade out instead of being gone at once
 await next();for(const act of ['study-type-toggle','study-type-toggle','study-submit','study-retry-card']){const r=await press(act);expect(r.q,act).toBeLessThan(8);expect(r.p,act).toBeLessThan(8);expect(r.over,act).toBeLessThan(2)}
});
test('시험 모드: flash, blank and 주관식 cards take typed answers, nothing is shown until the end, then all are graded together with my answers',async({page})=>{
 await open(page);await page.setViewportSize({width:1280,height:850});
 const state={schema:2,folders:[],decks:[{id:'a',name:'Exam',folderId:null,color:'none',description:'',studySettings:{gradingMode:'batch',random:false,shuffleChoices:false}}],cards:[
  {id:'b',deckId:'a',type:'basic',front:'Charcot triad 중 열은?',back:'발열'},
  {id:'z',deckId:'a',type:'cloze',front:'담관염의 3징후는 {{발열}}, {{황달}}이다.'},
  {id:'t',deckId:'a',type:'text',front:'간성뇌증 치료제?',back:'락툴로스'},
  {id:'m',deckId:'a',type:'mcq',front:'Gilbert?',options:['직접','간접'],correctIndex:1}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]').first());
 const q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question');
 // flash card: a box to type in, and tapping the card or the reveal key does not show the answer
 await expect(q.locator('#studyAnswer')).toBeVisible();await q.locator('.prompt').click();await expect(q.locator('.flash-answer')).toHaveCount(0);
 await expect(page.locator('.study-batch-next')).toContainText('건너뛰기');await q.locator('#studyAnswer').fill(' 발열 ');await expect(page.locator('.study-batch-next')).toContainText('다음 카드');
 await q.locator('#studyAnswer').press('Enter');
 // blanks: one box each, Enter goes to the next blank and from the last to the next card
 await expect(q.locator('.cloze-input')).toHaveCount(2);await expect(q.locator('.blank')).toHaveCount(0);
 await q.locator('.cloze-input').nth(0).fill('발열');await q.locator('.cloze-input').nth(0).press('Enter');await expect(q.locator('.cloze-input').nth(1)).toBeFocused();
 await q.locator('.cloze-input').nth(1).fill('복통');await q.locator('.cloze-input').nth(1).press('Enter');
 // 주관식 left empty (skipped), MCQ answered
 await expect(q.locator('#studyAnswer')).toBeVisible();await page.locator('.study-batch-next').click();
 await q.locator('[data-action="study-choice"][data-index="1"]').evaluate(e=>e.click());await page.locator('.study-batch-next').click();
 await expect(page.locator('#modalBody')).toHaveText('안 푼 문제 1개 (3번)');await page.locator('#modalDiscard').click();
 await expect(page.locator('.batch-review h1')).toHaveText('시험 결과');
 await expect(page.locator('.batch-score strong').nth(0)).toHaveText('2');await expect(page.locator('.batch-score strong').nth(1)).toHaveText('1');await expect(page.locator('.batch-score strong').nth(2)).toHaveText('1');
 await expect(page.locator('#batch-item-1 .bi-typed')).toContainText('복통');await expect(page.locator('#batch-item-1 .bi-answer')).toContainText('발열 / 황달');
 // the deck setting reads 학습 / 시험
 await page.locator('.batch-head [data-action="study-batch-done"]').click();await navTo(page,'home');await press(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]'));
 await openInfo(page);await expect(page.locator('.grading-segment')).toContainText('학습');await expect(page.locator('.grading-segment')).toContainText('시험');
});
const examState=(cards,extra={})=>({schema:2,folders:[{id:'f',name:'Folder',parentId:null,color:'none'}],decks:[{id:'a',name:'Exam',folderId:extra.folder?'f':null,color:'none',description:'',studySettings:{gradingMode:'batch',random:false,shuffleChoices:false}}],cards:cards.map(c=>({deckId:'a',...c})),ratings:extra.ratings||{},events:[],trash:[],media:{},settings:{}});
const loadExam=async(page,state)=>{await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await navTo(page,'home')};
const textCards=n=>Array.from({length:n},(_,i)=>({id:'c'+(i+1),type:'text',front:'Q'+(i+1),back:'정답'+(i+1)+' (ans'+(i+1)+')'}));
test('시험 모드: an answer sent with Enter does not leak into the next question; 채점하기 asks only when something is empty',async({page})=>{
 await open(page);await page.setViewportSize({width:1280,height:850});await loadExam(page,examState(textCards(3)));await go(page.locator('[data-action="study"][data-mode="continue"]').first());
 const box=page.locator('.active-study>.study-stage:not(.swipe-peek-stage) #studyAnswer'),next=page.locator('.study-batch-next'),pos=page.locator('.study-position');
 await expect(box).toBeFocused();await page.keyboard.type('첫답');await page.keyboard.press('Enter');await expect(pos).toHaveText('2 / 3');await expect(box).toHaveValue('');await expect(box).toBeFocused();await expect(next).toContainText('건너뛰기');await next.click();
 await expect(pos).toHaveText('3 / 3');await expect(next).toContainText('채점하기');await box.fill('ANS3');await expect(next).toContainText('채점하기');await next.click();
 await expect(page.locator('#modalBody')).toHaveText('안 푼 문제 1개 (2번)');await page.locator('#modalOK').click();await expect(pos).toHaveText('2 / 3');await expect(box).toHaveValue('');
 await next.click();await expect(pos).toHaveText('3 / 3');await expect(box).toHaveValue('ANS3');await page.waitForTimeout(600);await next.click();await page.locator('#modalDiscard').click();
 const row=n=>page.locator('.batch-table tbody tr').nth(n);await expect(row(0)).toContainText('첫답');await expect(row(1)).toContainText('미응답');await expect(row(1)).not.toContainText('첫답');await expect(row(2).locator('.bt-mark')).toHaveText('O');
});
test('시험 모드 화면: the hint is on the first question only, the card list marks unanswered questions, a tapped result row clears the title row, an answer kept from 시험 모드 shows in 학습 모드',async({page})=>{
 await open(page);await page.setViewportSize({width:1280,height:850});await loadExam(page,examState([{id:'z',type:'cloze',front:'{{가}}와 {{나}}'},{id:'m',type:'mcq',front:'둘 고르기',options:['A','B','C'],correctIndices:[0,1]},...textCards(6)]));await go(page.locator('[data-action="study"][data-mode="continue"]').first());
 const q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question'),next=page.locator('.study-batch-next'),pos=page.locator('.study-position');
 await expect(q.locator('.mcq-batch-hint')).toHaveCount(1);await q.locator('.cloze-input').nth(0).fill('가');await next.click();
 await expect(pos).toHaveText('2 / 8');await expect(q.locator('.mcq-batch-hint')).toHaveCount(0);await q.locator('.choice').nth(0).click();await expect(next).toHaveClass(/primary/);await next.click();await expect(pos).toHaveText('3 / 8');
 await page.locator('.study-jump-open').click();await expect(page.locator('.jump-count')).toHaveText('전체 8장 · 답한 문제 2 · 안 푼 문제 6');await expect(page.locator('.jump-dot.given')).toHaveCount(2);await expect(page.locator('.jump-dot.open')).toHaveCount(6);
 await page.locator('.jump-item').nth(7).click();await expect(pos).toHaveText('8 / 8');await page.waitForTimeout(600);await next.click();await page.locator('#modalDiscard').click();
 const blanks=page.locator('#batch-item-0 .exam-blank');await expect(blanks).toHaveClass([/ok/,/none/]);await expect(page.locator('#batch-item-1 li.right:not(.picked)')).toHaveCSS('border-top-style','dashed');await expect(page.locator('#batch-item-1 li.right.picked')).toHaveCSS('border-top-style','solid');
 await page.locator('.batch-table tbody tr').nth(2).click();await expect.poll(()=>page.evaluate(()=>Math.round(document.querySelector('#batch-item-2').getBoundingClientRect().top-document.querySelector('.batch-head').getBoundingClientRect().bottom))).toBe(12);
 // the deck goes to 학습 모드 with answers not graded yet: they are still on the card
 const state=examState(textCards(2));state.decks[0].studySettings.gradingMode='individual';state.settings.sessions={a:{ids:['c1','c2'],i:0,results:{},visited:['c1'],attempts:{c1:{submitted:false,answer:'쓴 답',blanks:[],selected:-1,selectedIndices:[],opened:[],rating:'',ratingTrigger:'',attemptId:'x',choices:[]}},mode:'continue',deckId:'a',random:false,elapsedMs:0,complete:false}};
 await loadExam(page,state);await go(page.locator('[data-action="study"][data-mode="continue"]').first());await expect(q.locator('.exam-mine')).toContainText('쓴 답');
});
test('시험 결과: 오답 box filters, 맞은 걸로 changes the same record and undoes it, the finished screen counts the same and leads back',async({page})=>{
 await open(page);await page.setViewportSize({width:1280,height:850});await loadExam(page,examState(textCards(4),{ratings:{c1:'known'}}));await go(page.locator('[data-action="study"][data-mode="continue"]').first());
 const box=page.locator('.active-study>.study-stage:not(.swipe-peek-stage) #studyAnswer'),next=page.locator('.study-batch-next'),pos=page.locator('.study-position'),score=page.locator('.batch-score strong');
 await expect(pos).toHaveText('2 / 4');await box.fill('정답 2');await box.press('Enter');await expect(pos).toHaveText('3 / 4');await box.fill('비슷한 답');
 // leaving and coming back: the first question without an answer
 await page.locator('.active-study [data-action="study-exit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();await page.waitForTimeout(500);await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]').first());await expect(pos).toHaveText('4 / 4');
 await next.click();await page.locator('#modalDiscard').click();await expect(score).toHaveText(['1','1','1','33%']);await expect(page.locator('.batch-table .bt-no')).toHaveText(['2','3','4']); /* the numbers seen while solving */
 const wrong=page.locator('.batch-pick[data-only="wrong"]');await wrong.click();await expect(wrong).toHaveAttribute('aria-pressed','true');await expect(page.locator('.batch-item:visible')).toHaveCount(1);await expect(page.locator('.batch-table tbody tr:visible')).toHaveCount(1);
 const fix=page.locator('#batch-item-1 .bi-fix');await expect(fix).toHaveText('맞은 걸로');await fix.click();await expect(fix).toHaveText('되돌리기');await expect(score).toHaveText(['2','0','1','67%']);await expect(page.locator('#batch-item-1 .bi-result')).toHaveText('정답');
 await fix.click();await expect(score).toHaveText(['1','1','1','33%']);await fix.click();await wrong.click();await expect(page.locator('.batch-item:visible')).toHaveCount(3);
 await page.locator('.batch-head [data-action="study-batch-done"]').click();await expect(page.locator('.summary-ring strong')).toHaveText('67%');await expect(page.locator('.summary-stats')).toHaveText('문제3개정답2개오답0개미응답1개');
 await page.locator('.batch-again').click();await expect(page.locator('.batch-review h1')).toHaveText('시험 결과');await expect(fix).toHaveText('되돌리기');
 await navTo(page,'settings');const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('[data-action="export"]').click()]);const saved=JSON.parse((await import('node:fs')).readFileSync(await dl.path(),'utf8')),st=saved.state||saved;
 expect(st.ratings.c3).toBe('known');expect(st.events.filter(e=>e.id==='c3').map(e=>e.rating)).toEqual(['known']);
});
test('시험 모드: leaving a folder session asks about ungraded answers; 1–9 pick a choice, the user\'s own key first',async({page})=>{
 await open(page);await page.setViewportSize({width:1280,height:850});const state=examState([{id:'m',type:'mcq',front:'M',options:['A','B','C'],correctIndex:1},...textCards(2)],{folder:true});state.settings.shortcuts={reveal:'KeyW',next:'Digit3',previous:'KeyQ',known:'KeyR',missed:'KeyE'};await loadExam(page,state);
 const go=()=>page.locator('[data-action="study-folder"][data-mode="continue"]').first().click(),exit=page.locator('.active-study [data-action="study-exit"]'),pos=page.locator('.study-position');
 await go();await expect(pos).toHaveText('1 / 3');await page.waitForTimeout(500);await exit.click();await expect(page.locator('.home-heading')).toBeVisible(); /* nothing answered: no question */
 await go();await expect(pos).toHaveText('1 / 3');await page.keyboard.press('1');await expect(page.locator('.choice').nth(0)).toHaveClass(/chosen/);await page.keyboard.press('2');await expect(page.locator('.choice').nth(1)).toHaveClass(/chosen/);await expect(page.locator('.choice.chosen')).toHaveCount(1);
 await page.keyboard.press('3');await expect(pos).toHaveText('2 / 3');
 await exit.click();await expect(page.locator('#modalTitle')).toHaveText('푼 문제를 채점할까요?');await expect(page.locator('#modalBody')).toContainText('답한 1문제가');await page.locator('.modal-cancel').click();await expect(pos).toHaveText('2 / 3');
 await exit.click();await page.locator('#modalOK').click();await expect(page.locator('.home-heading')).toBeVisible();await go();await expect(pos).toHaveText('2 / 3'); /* the graded one is done */
});
test('시험 모드: a folder exam waiting behind 즐겨찾기 is not replaced by another study without asking',async({page})=>{
 await open(page);await page.setViewportSize({width:1280,height:850});const state=examState([{id:'m',type:'mcq',front:'M',options:['A','B','C'],correctIndex:1},...textCards(2)],{folder:true});state.cards[2].star=true;await loadExam(page,state);
 const modal=page.locator('#modal'),title=page.locator('#modalTitle'),pos=page.locator('.study-position'),asked=async()=>{await expect(modal).toBeVisible();await expect(title).toHaveText('푼 문제를 채점할까요?')},stay=async()=>{await page.locator('.modal-cancel').click();await expect(modal).toBeHidden()};
 await page.locator('[data-action="study-folder"][data-mode="continue"]').first().click();await expect(pos).toHaveText('1 / 3');await page.locator('.choice').nth(0).click();await expect(page.locator('.choice').nth(0)).toHaveClass(/chosen/);await page.waitForTimeout(500);
 await navTo(page,'favorites');await expect(page.locator('.active-study')).toHaveCount(0);await expect(modal).toBeHidden(); /* 즐겨찾기 only pauses the exam */
 const star=page.locator('[data-action="star-study"]:visible').first();await star.click();await asked();await stay();await expect(page.locator('.active-study')).toHaveCount(0);
 await page.locator('#globalSearch').fill('M');await asked();await stay();await expect(page.locator('#globalSearch')).toHaveValue('');
 await navTo(page,'home');await expect(pos).toHaveText('1 / 3');await expect(page.locator('.choice').nth(0)).toHaveClass(/chosen/); /* 내 자료 brings the paused exam back, answer and all */
 await navTo(page,'favorites');await star.click();await asked();await page.locator('#modalDiscard').click();await expect(pos).toHaveText('1 / 1');
});
test('a question can hold a table: drawn as a table in study, and quick edit has the 표 button and spreadsheet paste for the question',async({page})=>{
 await open(page);await page.setViewportSize({width:1280,height:850});
 const front='다음 검사 결과로 가장 가능성 높은 진단은?\n| 검사 | 결과 |\n|---|---|\n| AST | 820 |\n| ALT | 1040 |';
 const state={schema:2,folders:[],decks:[{id:'a',name:'Table Q',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual'}}],cards:[{id:'m',deckId:'a',type:'mcq',front,options:['A형 간염','알코올 간염','담석'],correctIndex:0},{id:'b',deckId:'a',type:'basic',front:'표 플래시\n구분\t값\nNa\t135',back:'저나트륨혈증'}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');await go(page.locator('[data-action="study"][data-mode="continue"]').first());
 const q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question');
 await expect(q.locator('.prompt .stem-rich table th').first()).toHaveText('검사');await expect(q.locator('.prompt .stem-rich tbody tr')).toHaveCount(2);await expect(q.locator('.prompt')).not.toContainText('|---|');
 await act(page,'study-edit');await expect(page.locator('#quick-front')).toHaveValue(front);
 await page.locator('#quick-front').evaluate(el=>{el.value='새 문제';el.setSelectionRange(el.value.length,el.value.length);const dt=new DataTransfer();dt.setData('text/plain','이름\t값\nK\t5.9\n');el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))});
 await expect(page.locator('#quick-front')).toHaveValue(/\| 이름 \| 값 \|/);
 await page.locator('.table-field:has(#quick-front) [data-insert-table]').click();await expect(page.locator('#quick-front')).toHaveValue(/\| 구분 \| 내용 \|/);
});
test('phone: coming back to a graded MCQ shows the same text and explanation size as right after grading',async({page})=>{
 await open(page);const exp=[...Array(4)].map((_,i)=>'해설 문장 '+(i+1)+' — 앞세로칸에는 가슴샘이 있는데 사춘기 이후 퇴화하여 지방조직으로 바뀐다.').join(' ');
 const notes=['오답. 가는 위세로칸이다.','오답.','정답. 성인에서는 퇴화한 가슴샘이 지방조직으로 바뀌어 있다.','오답. 부위는 맞지만 림프조직은 어린이의 가슴샘에 해당한다.','오답. 다는 심장 부위다.'];
 const state={schema:2,folders:[],decks:[{id:'a',name:'Back',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual'}}],cards:[{id:'m',deckId:'a',type:'mcq',front:'가슴 옆면 방사선 사진에서 성인의 앞세로칸에 해당하는 부위와 주된 조직은?',back:exp,options:['가 – 지방조직','가 – 림프조직','나 – 지방조직','나 – 림프조직','다 – 림프조직'],optionNotes:notes,correctIndex:2},{id:'n',deckId:'a',type:'basic',front:'Next',back:'B'}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.setViewportSize({width:390,height:760});await navTo(page,'home');await go(page.locator('.decktile [data-action="study"][data-mode="continue"]'));
 const q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question');await expect(q).toBeVisible();await page.waitForTimeout(300);
 const sizes=()=>q.evaluate(el=>{const f=e=>e?getComputedStyle(e).fontSize:'';return [f(el.querySelector('.prompt')),f(el.querySelector('.explanation-text')),f(el.querySelector('.choice-note')),el.classList.contains('exp-folded')].join('|')});
 await page.locator('[data-action="study-choice"][data-index="1"]').first().evaluate(e=>e.click());await expect(q).toHaveClass(/has-side-answer/);await page.waitForTimeout(500);const graded=await sizes();
 await page.locator('[data-dock="missed"] button,[data-dock="missed"]').first().click();await expect(q.locator('.prompt')).toContainText('Next');
 await page.locator('[data-action="study-prev"]').first().evaluate(e=>e.click());await expect(q).toHaveClass(/has-side-answer/);await page.waitForTimeout(500);
 expect(await sizes()).toBe(graded);
});
test('phone: grading an MCQ keeps the text size; a long explanation folds behind a 전체 해설 보기 bar under the choices',async({page})=>{
 await open(page);const exp=[...Array(14)].map((_,i)=>'해설 줄 '+(i+1)+' — 간외 담즙 정체와 간세포 손상의 감별에 대한 긴 설명').join('\n');
 const state={schema:2,folders:[],decks:[{id:'a',name:'Lock',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual'}}],cards:[{id:'m',deckId:'a',type:'mcq',front:'45세 남자가 건강검진에서 간접빌리루빈 상승 소견을 보였다. 가장 가능성 높은 진단은?',back:exp,options:['Dubin-Johnson','Crigler-Najjar','Gilbert','Rotor','Acute hepatitis'],correctIndex:2}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.setViewportSize({width:390,height:700});await navTo(page,'home');await go(page.locator('.decktile [data-action="study"][data-mode="continue"]'));
 const q=page.locator('.active-study>.study-stage>.question'),size=()=>q.locator('.prompt').evaluate(el=>getComputedStyle(el).fontSize);await expect(q).toBeVisible();await page.waitForTimeout(300);const before=await size();
 const dock=await page.locator('.study-dock').boundingBox();
 await page.locator('[data-action="study-choice"][data-index="0"]').evaluate(e=>e.click());await expect(q).toHaveClass(/has-side-answer/);await page.waitForTimeout(500);
 expect(await size()).toBe(before);await expect(q).toHaveClass(/exp-folded/);const bar=q.locator('.exp-bar');await expect(bar).toBeVisible();await expect(bar).toContainText('전체 해설 보기');expect((await bar.boundingBox()).y).toBeGreaterThan((await q.locator('.choice').last().boundingBox()).y); // under the choices, not in the card head
 const dock2=await page.locator('.study-dock').boundingBox();expect(Math.abs(dock2.y-dock.y)).toBeLessThan(1);
 await bar.click();await expect(q).toHaveClass(/exp-open/);await expect(bar).toContainText('전체 해설 접기');await expect(q.locator('.explanation-text')).toBeVisible();expect(await size()).toBe(before);
});

test('quick edit: closing with changes asks first (stay / leave without saving); no changes closes right away',async({page})=>{
 await open(page);await make(page,'deck','Leave guard');await addBasic(page,'Q1','A1');await finishDeck(page,{manual:true});
 await go(page.locator('[data-action="study"][data-mode="continue"]'));const edit={click:()=>act(page,'study-edit')};
 await edit.click();await expect(page.locator('#quick-front')).toBeVisible();await page.waitForTimeout(100);await page.locator('#modal .modal-close').click();await expect(page.locator('#modal')).not.toBeVisible();
 await edit.click();await page.waitForTimeout(100);await page.locator('#quick-front').fill('Q1 changed');await page.locator('#modal .modal-close').click();
 await expect(page.locator('#modal .leave-bar')).toBeVisible();await expect(page.locator('#modal')).toBeVisible();await page.locator('#modal .leave-stay').click();await expect(page.locator('#modal .leave-bar')).toHaveCount(0);await expect(page.locator('#quick-front')).toHaveValue('Q1 changed');
 await page.keyboard.press('Escape');await expect(page.locator('#modal .leave-bar')).toBeVisible();await page.locator('#modal .leave-go').click();await expect(page.locator('#modal')).not.toBeVisible();await expect(page.locator('.prompt')).toHaveText('Q1');
});
test('dragging my decks on 홈 reorders them even with 공유 드라이브 decks at the top level',async({page})=>{
 await open(page);const errors=[];page.on('pageerror',e=>errors.push(e.message));const state={schema:2,folders:[],decks:[{id:'s1',name:'Shared S',folderId:null,color:'none',description:'',shared:true},{id:'d1',name:'Order A',folderId:null,color:'none',description:''},{id:'d2',name:'Order B',folderId:null,color:'none',description:''},{id:'d3',name:'Order C',folderId:null,color:'none',description:''}],cards:[{id:'c1',deckId:'d1',type:'basic',front:'Q',back:'A'},{id:'c3',deckId:'d2',type:'basic',front:'Q',back:'A'},{id:'c4',deckId:'d3',type:'basic',front:'Q',back:'A'},{id:'c2',deckId:'s1',type:'basic',front:'SQ',back:'SA'}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');const mine=page.locator('.deckgrid:not(.shared-section .deckgrid) .decktile h3');await expect(mine).toHaveText(['Order A','Order B','Order C']);
 const handles=page.locator('.deckgrid:not(.shared-section .deckgrid) .decktile .progress-track'),h=await handles.nth(2).boundingBox(),z=await handles.nth(0).boundingBox();
 await page.mouse.move(h.x+h.width/2,h.y+h.height/2);await page.mouse.down();await page.mouse.move(z.x+z.width/2,z.y+2,{steps:15});await page.mouse.up();
 await expect(mine).toHaveText(['Order C','Order A','Order B']);await expect(page.locator('#toast')).not.toContainText('잘못된 순서');await navTo(page,'shared');await expect(page.locator('.shared-section .decktile h3')).toHaveText(['Shared S']);expect(errors).toEqual([]);
});
test('덱 끌기: letting go keeps the rows on the page (nothing is drawn again), the order is saved, and a drop outside the list puts them back (2026-12-27 렉)',async({page})=>{
 await page.setViewportSize({width:1280,height:900});await open(page);await seedState(page,{decks:['A','B','C','D'].map(x=>plainDeck('d'+x,'순서 '+x)),cards:['A','B','C','D'].map(x=>plainCard('c'+x,'d'+x,'Q'+x))});
 const mine=page.locator('.decktile:not([data-recent]) h3'),bars=page.locator('.decktile:not([data-recent]) .progress-track'),at=async i=>{const b=await bars.nth(i).boundingBox();return[b.x+b.width/2,b.y+b.height/2]};await expect(mine).toHaveText(['순서 A','순서 B','순서 C','순서 D']);
 await page.evaluate(()=>{for(const t of document.querySelectorAll('.decktile'))t.dataset.kept='1'});const kept=page.locator('.decktile[data-kept]');
 let [x,y]=await at(3),[X,Y]=await at(0);await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(X,Y-6,{steps:12});await expect(page.locator('.drag-ghost')).toHaveCount(1);await page.mouse.up();
 await expect(mine).toHaveText(['순서 D','순서 A','순서 B','순서 C']);await expect(page.locator('.drag-ghost,.drag-placeholder')).toHaveCount(0);await page.waitForTimeout(500);await expect(kept).toHaveCount(4);
 [x,y]=await at(0);[X,Y]=await at(2);await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(X,Y+6,{steps:12});await page.waitForTimeout(250);await page.mouse.move(X,880,{steps:4});await page.mouse.up();
 await expect(mine).toHaveText(['순서 D','순서 A','순서 B','순서 C']);await expect(page.locator('.drag-ghost,.drag-placeholder')).toHaveCount(0);
 await page.reload();await expect(mine).toHaveText(['순서 D','순서 A','순서 B','순서 C'],{timeout:15000});
});
test('검사 수치 folds and unfolds with a height glide, and the choice is remembered',async({page})=>{
 await open(page);const state={schema:2,folders:[],decks:[{id:'d1',name:'Labs',folderId:null,color:'none',description:''}],cards:[{id:'c1',deckId:'d1',type:'mcq',front:'Q labs',back:'',options:['a','b'],correctIndices:[0],labs:'Na 135 mEq/L\nK 4.1 mEq/L'}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));const fold=page.locator('.lab-fold');await expect(fold).toHaveAttribute('open','');
 const glide=()=>page.evaluate(()=>{const a=document.querySelector('.lab-panel').getAnimations()[0];if(!a)return null;const k=a.effect.getKeyframes();return [k[0].height,k[k.length-1].height]});
 const size=()=>page.locator('.prompt').first().evaluate(e=>getComputedStyle(e).fontSize);const before=await size();
 await page.locator('.lab-fold>summary').click();const closing=await glide();expect(closing?.[1]).toBe('0px');await expect(fold).not.toHaveAttribute('open','');
 await page.locator('.lab-fold>summary').click();const opening=await glide();expect(opening?.[0]).toBe('0px');await expect(fold).toHaveAttribute('open','');await expect(page.locator('.lab-panel')).toBeVisible();await page.waitForTimeout(350);expect(await size()).toBe(before);
 await page.locator('.lab-fold>summary').click();await expect(fold).not.toHaveAttribute('open','');await page.waitForTimeout(300);expect(await size()).toBe(before);await page.reload(); /* back to the card by itself (2026-12-24) */await expect(page.locator('.lab-fold')).not.toHaveAttribute('open','');
});
test('covered blanks are all the same width (the length must not give the answer away) and the answer is not in the covered button',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);const state={schema:2,folders:[],decks:[{id:'d1',name:'Cloze width',folderId:null,color:'none',description:''}],cards:[{id:'c1',deckId:'d1',type:'cloze',front:'TIPS는 간을 우회시켜 {{간성뇌증}}을 유발하므로, {{간성뇌증 병력이 있거나 간기능이 매우 나쁜(Child-Pugh C)}} 환자에서는 시행하지 않는다.',back:''}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');await go(page.locator('[data-action="study"][data-mode="continue"]'));const b=page.locator('.blank[data-index="0"]');await expect(b).toBeVisible();await page.waitForTimeout(300);
 const geo=()=>b.evaluate(e=>{const r=e.getBoundingClientRect(),n=e.parentElement.closest('.prompt').querySelector('.blank[data-index="1"]').getBoundingClientRect();return{w:Math.round(r.width),line:Math.round(n.top-r.top),font:getComputedStyle(e).fontSize}});
 const widths=await page.locator('.blank:not(.revealed)').evaluateAll(l=>l.map(e=>Math.round(e.getBoundingClientRect().width)));expect(widths.length).toBe(2);expect(Math.abs(widths[0]-widths[1])).toBeLessThanOrEqual(1);
 expect(await page.locator('.blank[data-index="0"]').evaluate(e=>e.outerHTML)).not.toContain('간성뇌증');expect(await page.locator('.blank[data-index="1"]').evaluate(e=>e.outerHTML)).not.toContain('Child');
 await b.evaluate(e=>e.click());await expect(page.locator('.blank[data-index="0"].revealed')).toHaveText('간성뇌증');await page.waitForTimeout(700);const after=await geo();expect(after.w).not.toBe(widths[0])});
test('blanks open with one motion (one line or two): the opened box grows in place, an already open blank keeps its answer visible and glides',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);const state={schema:2,folders:[],decks:[{id:'d1',name:'Cloze wrap',folderId:null,color:'none',description:''}],cards:[{id:'c1',deckId:'d1',type:'cloze',front:'치핵의 치료는 {{PPH(Stapled hemorrhoidopexy)}}: {{Dentate line}} 위쪽 직장 점막을 원형 절제한다.',back:''}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');await go(page.locator('[data-action="study"][data-mode="continue"]'));const long=page.locator('.blank[data-index="0"]'),short=page.locator('.blank[data-index="1"]');await expect(long).toBeVisible();
 const press=el=>el.evaluate(async e=>{e.click();for(let i=0;i<40;i++){await new Promise(requestAnimationFrame);const n=[...document.querySelectorAll('.blank-morph-box')];if(n.length)return n.map(n=>n.textContent.replace(/\s+/g,' '))}return[]}); // read in the page: the motion is short
 expect(await press(short)).toEqual(['Dentate line']);await expect(short).toHaveClass(/revealed/);await expect(page.locator('.blank-morph-box')).toHaveCount(0);
 expect(await press(long)).toEqual(['PPH(Stapled hemorrhoidopexy)']);await expect(long).toHaveClass(/revealed/);
 expect(await short.evaluate(el=>el.getAnimations().every(a=>!a.effect.getKeyframes().some(k=>k.opacity!=null&&Number(k.opacity)<1)))).toBe(true);
 await expect(page.locator('.blank-morph-box')).toHaveCount(0);await expect(long).toHaveText('PPH(Stapled hemorrhoidopexy)');await expect(short).toHaveText('Dentate line');
});

test('a deck\'s wrong answers become a new deck or JSON on the clipboard (deck export chooser and study summary)',async({page,context})=>{
 await context.grantPermissions(['clipboard-read','clipboard-write']).catch(()=>{});await page.setViewportSize({width:1280,height:850});await open(page);
 const card=(id,front)=>({id,deckId:'d1',type:'basic',front,back:'A '+id});
 const state={schema:2,folders:[],decks:[{id:'d1',name:'Renal',folderId:null,color:'none',description:''}],cards:[card('c1','First'),card('c2','Second'),card('c3','Third')],ratings:{c1:'missed',c2:'known',c3:'missed'},events:[],trash:[],media:{},settings:{}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');
 await press(page.locator('[data-action="deck-export"][data-id="d1"]'));await expect(page.locator('.share-section-label')).toContainText('2장');
 await page.locator('[data-export="missed-json"]').click();await expect(page.locator('#toast')).toContainText('2장을 JSON');
 const json=JSON.parse(await page.evaluate(()=>navigator.clipboard.readText()));const cards=json.decks?json.decks[0].cards:json.cards;
 expect(cards.map(c=>c.front)).toEqual(['First','Third']);
 await press(page.locator('[data-action="deck-export"][data-id="d1"]'));await page.locator('[data-export="missed-deck"]').click();
 await expect(page.locator('.workshop')).toBeVisible();await expect(page.locator('.cardrow')).toHaveCount(2);
 await page.locator('[data-action="work-commit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();
 await expect(page.getByRole('heading',{name:'Renal 오답',exact:true})).toHaveCount(1);
});
test('a sound file on the question plays right away, keeps playing when the answer is revealed, and stops on the next card; JSON import takes audio/video',async({page})=>{
 await open(page);
 const wav=(()=>{const sr=8000,n=sr*3,b=Buffer.alloc(44+n*2);b.write('RIFF',0);b.writeUInt32LE(36+n*2,4);b.write('WAVE',8);b.write('fmt ',12);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);for(let k=0;k<n;k++)b.writeInt16LE(Math.round(Math.sin(k/6)*800),44+k*2);return 'data:audio/wav;base64,'+b.toString('base64')})();
 const key=createHash('sha256').update(wav).digest('hex');
 const state={schema:2,folders:[],decks:[{id:'d1',name:'Sounds',folderId:null,color:'none',description:''}],cards:[{id:'c1',deckId:'d1',type:'basic',front:'Which murmur?',back:'Mitral regurgitation',frontMedia:[key]},{id:'c2',deckId:'d1',type:'basic',front:'Plain card',back:'A'}],ratings:{},events:[],trash:[],media:{[key]:{data:wav}},settings:{}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');await go(page.locator('[data-action="study"][data-mode="continue"]'));
 const real='.active-study>.study-stage:not(.swipe-peek-stage)>.question';
 await expect(page.locator(real+' .av-slot.av-audio audio')).toHaveCount(1);
 await expect.poll(()=>page.evaluate(sel=>{const a=document.querySelector(sel+' audio'),slot=a.closest('.av-slot');return !a.paused||slot.classList.contains('av-blocked')},real)).toBe(true);
 await page.evaluate(sel=>{document.querySelector(sel+' audio').__mark=1},real);
 await page.locator('[data-action="study-submit"]').first().click();await expect(page.locator(real+' .flash-a')).toHaveText('Mitral regurgitation');
 expect(await page.evaluate(sel=>document.querySelector(sel+' audio').__mark,real)).toBe(1); // the same element moved over, not restarted
 await page.locator('[data-action="study-next"],[data-action="study-skip"]').first().click();await expect(page.locator(real+' .prompt')).toContainText('Plain card');await expect(page.locator(real+' audio')).toHaveCount(0);
 const parsed=await page.evaluate(async w=>{const M=await import('./model.mjs');const r=M.parseImportJSON(JSON.stringify([{front:'Q',back:'A',audio:w,video:'https://example.com/clip.mp4'}]));return r.cards[0].frontMedia.map(x=>x.slice(0,16))},wav);
 expect(parsed).toEqual(['data:audio/wav;b','https://example.']);
});
test('card title (note) leads in the deck card list and the study card list; the AI JSON format copies and its example imports',async({page,context})=>{
 await context.grantPermissions(['clipboard-read','clipboard-write']).catch(()=>{});await page.setViewportSize({width:1280,height:850});await open(page);
 const state={schema:2,folders:[],decks:[{id:'d1',name:'Titles',folderId:null,color:'none',description:''}],cards:[{id:'c1',deckId:'d1',type:'basic',front:'Charcot triad?',back:'Fever, RUQ pain, jaundice',note:'2024 기본평가 3번'},{id:'c2',deckId:'d1',type:'basic',front:'No title card',back:'A'}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');await go(page.locator('[data-action="study"][data-mode="continue"]'));await page.locator('.study-jump-open').first().click();
 await expect(page.locator('.jump-item').first().locator('.jump-title')).toHaveText('2024 기본평가 3번');await expect(page.locator('.jump-item').first().locator('.jump-meta')).toContainText('Charcot triad?');await expect(page.locator('.jump-item').nth(1).locator('.jump-front')).toHaveText('No title card');
 await page.keyboard.press('Escape');await navTo(page,'home');await press(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]').first());
 const row=page.locator('.cardrow').first();await expect(row.locator('.card-title-preview')).toHaveText('2024 기본평가 3번');await expect(row.locator('.card-prompt-preview')).toHaveText('Charcot triad?');
 const sizes=await row.evaluate(r=>[parseFloat(getComputedStyle(r.querySelector('.card-title-preview')).fontSize),parseFloat(getComputedStyle(r.querySelector('.card-prompt-preview')).fontSize)]);expect(sizes[0]).toBeGreaterThan(sizes[1]);
 await page.locator('[data-action="copy-ai-format"]').first().click();await expect(page.locator('#toast')).toContainText('형식을 복사');
 const text=await page.evaluate(()=>navigator.clipboard.readText()).catch(()=>'');if(text){expect(text).toContain('correctIndices');expect(text).toContain('카드 제목')}
 const example=await page.evaluate(async()=>{const m=await import('./ai-format.mjs');const t=m.AI_FORMAT_PROMPT;return t.slice(t.lastIndexOf('예시')+3).trim()});
 const parsed=await page.evaluate(async ex=>{const M=await import('./model.mjs');const r=M.parseImportJSON(ex);return {n:r.cards.length,warn:r.warnings.length,types:r.cards.map(c=>c.type).join(',')}},example);expect(parsed).toEqual({n:6,warn:0,types:'basic,mcq,cloze,text,image,mcq'});
});
test('photos are kept apart on this device: a save does not rewrite them, an old whole copy moves over (backup kept) and reloads with every photo',async({page})=>{
 await open(page);const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC',k='a'.repeat(64),k2='b'.repeat(64);
 const old={schema:2,folders:[],decks:[{id:'d',name:'Split deck',folderId:null,color:'none',description:''}],cards:[{id:'c1',deckId:'d',type:'image',front:'',back:'좌심실',frontMedia:[k]},{id:'c2',deckId:'d',type:'basic',front:'Q2',back:'A2',backMedia:[k2]}],ratings:{},events:[],trash:[],media:{[k]:{data:png},[k2]:{data:png}},settings:{}};
 const idb=(fn,arg)=>page.evaluate(([src,a])=>new Promise((ok,no)=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const db=r.result;Promise.resolve(new Function('db','a','return ('+src+')(db,a)')(db,a)).then(v=>{db.close();ok(v)},no)};r.onerror=()=>no(r.error)}),[fn.toString(),arg]);
 const put=(db,a)=>new Promise(ok=>{const t=db.transaction('data','readwrite');t.objectStore('data').put(a.v,a.k);t.oncomplete=ok});
 const get=(db,a)=>new Promise(ok=>{const r=db.transaction('data').objectStore('data').get(a);r.onsuccess=()=>ok(r.result)});
 await idb(put,{k:'v2:guest',v:old});await page.reload();await expect(page.locator('#main h1')).toHaveText('홈');
 await expect(page.locator('.decktile')).toContainText('Split deck');
 await page.locator('.decktile [data-action="deck-star"],.decktile [data-action="star"]').first().click(); // any change saves
 await expect.poll(async()=>((await idb(get,'v2:guest'))?.__mediaKeys||[]).sort().join()).toBe([k,k2].join()); // the saved library lists its photos instead of holding them
 const saved=await idb(get,'v2:guest');expect(saved.cards.length).toBe(2);expect(Object.keys(saved.media)).toEqual([]);
 expect((await idb(get,'m:'+k))?.data).toBe(png);expect((await idb(get,'m:'+k2))?.data).toBe(png);
 expect(Object.keys((await idb(get,'v2:guest:before-photo-split'))?.media||{}).sort()).toEqual([k,k2]); // the old whole copy is kept
 await page.reload();await expect(page.locator('#main h1')).toHaveText('홈');await go(page.locator('[data-action="study"][data-mode="continue"]').first());
 await expect(page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question .study-question-body img').first()).toHaveAttribute('src',png);
});
test('card files dropped on the home screen become decks named after the files (no colour); a folder gets them inside',async({page})=>{
 await open(page);
 const drop=(files)=>page.evaluate(files=>{const dt=new DataTransfer();for(const f of files)dt.items.add(new File([f.text],f.name,{type:'application/json'}));const t=document.querySelector('#main');for(const type of ['dragenter','dragover','drop'])t.dispatchEvent(new DragEvent(type,{dataTransfer:dt,bubbles:true,cancelable:true}))},files);
 await drop([{name:'순환기 문족.json',text:JSON.stringify([{front:'Q1',back:'A1'},{type:'mcq',front:'Q2',options:['가','나'],correctIndex:1}])},{name:'소화기.csv',text:'문제,정답\nQ3,A3'}]);
 const tile=page.locator('.decktile').filter({hasText:'순환기 문족'});await expect(tile).toHaveCount(1);await expect(page.locator('.decktile').filter({hasText:'소화기'})).toHaveCount(1);
 await expect(page.locator('#toast')).toContainText('덱 2개');
 const st=await page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const g=r.result.transaction('data').objectStore('data').get('v2:guest');g.onsuccess=()=>ok(g.result)}}));
 const deck=st.decks.find(d=>d.name==='순환기 문족');expect(deck.color).toBe('none');expect(st.cards.filter(c=>c.deckId===deck.id).map(c=>c.type)).toEqual(['basic','mcq']);
 // inside a folder: the new deck goes into that folder
 await page.locator('#newFolder').click();await page.locator('#modal input').first().fill('Drop F');await page.locator('#modalOK').click();
 await page.locator('.foldertile').filter({hasText:'Drop F'}).locator('[data-action="open-folder"]').first().click();await expect(page.locator('.folder-back')).toBeVisible();
 await drop([{name:'안쪽.json',text:JSON.stringify({cards:[{front:'Q',back:'A'}]})}]);await expect(page.locator('.decktile').filter({hasText:'안쪽'})).toHaveCount(1);
});
const dropFiles=(page,files)=>page.evaluate(files=>{const dt=new DataTransfer();for(const f of files)dt.items.add(new File([typeof f.cards==='string'?f.cards:JSON.stringify(f.cards)],f.name,{type:'application/json'}));const t=document.querySelector('#main');for(const type of ['dragenter','dragover','drop'])t.dispatchEvent(new DragEvent(type,{dataTransfer:dt,bubbles:true,cancelable:true}))},files);
test('a revised file dropped anywhere on the home changes its own deck after the before/after window, new files next to it become decks, one undo (2026-12-25)',async({page})=>{
 await open(page);await dropFiles(page,[{name:'상지 v10.json',cards:[1,2,3,4].map(n=>({front:'Q'+n,back:'A'+n}))}]);await expect(page.locator('.decktile').filter({hasText:'상지 v10'})).toHaveCount(1);
 const up=(await savedState(page)).cards,id=n=>up.find(c=>c.front==='Q'+n).id;
 await page.locator('#newFolder').click();await page.locator('#modal input').first().fill('다른 폴더');await page.locator('#modalOK').click();await page.locator('.foldertile [data-action="open-folder"]').first().click();await expect(page.locator('.folder-back')).toBeVisible();
 // the deck is outside this folder and the file has another name: the ids find it
 const fixed={name:'상지 수정용 v13.json',cards:[{id:id(1).slice(0,8),delete:true},{id:id(2),type:'basic',front:'Q2',back:'고친 답'},{front:'Q5',back:'A5'}]};
 await dropFiles(page,[{name:'하지 v13.json',cards:[{front:'L1',back:'x'},{front:'L2',back:'y'}]},fixed]);
 await expect(page.locator('#modalTitle')).toHaveText('바뀌는 내용');await expect(page.locator('.fix-deck')).toHaveText(/상지 v10\s*삭제 1 · 수정 1 · 추가 1/);await expect(page.locator('.fix-note')).toContainText('"하지 v13" 덱을 만들었어요');await expect(page.locator('#modalDiscard')).toBeHidden();
 await page.locator('#modalOK').click();await expect(page.locator('#toast')).toContainText('1장을 고치고');await expect(page.locator('.decktile').filter({hasText:'하지 v13'})).toHaveCount(1);
 const deck=async()=>{const s=await savedState(page);return [s.decks.length,s.cards.filter(c=>c.deckId===up[0].deckId).map(c=>c.front+c.back).join()]};
 await expect.poll(deck).toEqual([2,'Q2고친 답,Q3A3,Q4A4,Q5A5']);await page.locator('#toast button').click();await expect.poll(deck).toEqual([2,'Q1A1,Q2A2,Q3A3,Q4A4']);
 // cancelled: nothing changes. A file with only changes for cards that are not here makes no deck
 await dropFiles(page,[fixed]);await page.locator('.modal-close').click();await expect(page.locator('#toast')).toContainText('수정은 적용하지 않았어요');expect(await deck()).toEqual([2,'Q1A1,Q2A2,Q3A3,Q4A4']);
 await dropFiles(page,[{name:'남의 것.json',cards:[{id:'nope',delete:true},{id:'nope2',type:'basic',front:'a',back:'b'}]}]);await expect(page.locator('#toast')).toContainText('서재에 없어요');expect((await deck())[0]).toBe(2);
 // the deck's own export, unchanged: nothing to do, and a copy is one press away; changed: the window offers the same
 const own=[1,2,3,4].map(n=>({id:id(n),type:'basic',front:'Q'+n,back:'A'+n}));await dropFiles(page,[{name:'사본.json',cards:own}]);await expect(page.locator('#toast')).toContainText('‘상지 v10’에서 바뀐 카드가 없어요');await page.locator('#toast button').click();await expect.poll(async()=>(await deck())[0]).toBe(3);await expect(page.locator('.decktile').filter({hasText:'사본'})).toHaveCount(1);
 own[0].back='다름';await dropFiles(page,[{name:'사본 2.json',cards:own}]);await expect(page.locator('.fix-item')).toHaveCount(1);await page.locator('#modalDiscard').click();await expect.poll(async()=>(await deck())[0]).toBe(4);expect((await deck())[1]).toBe('Q1A1,Q2A2,Q3A3,Q4A4');
});
test('a revised file chosen in 새 덱 → AI로 만들기 goes to its deck too; with an unsaved edit the file joins that edit (2026-12-25)',async({page})=>{
 await open(page);await dropFiles(page,[{name:'Base.json',cards:[{front:'Q1',back:'A1'},{front:'Q2',back:'A2'}]}]);await expect(page.locator('.decktile').filter({hasText:'Base'})).toHaveCount(1);await expect.poll(async()=>(await savedState(page))?.cards?.length).toBe(2); /* the row shows before it is saved */const cards=(await savedState(page)).cards,fix=[{id:cards[0].id,type:'basic',front:'Q1',back:'새 답'}];
 await page.locator('#newDeck').click();await page.locator('[data-action="deck-attach"]').click();await page.locator('#deckFile').setInputFiles({name:'fix.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fix))});
 await expect(page.locator('#modalTitle')).toHaveText('바뀌는 내용');await expect(page.locator('.fix-deck')).toContainText('Base');await page.locator('#modalOK').click();await expect.poll(async()=>(await savedState(page)).cards.map(c=>c.back).join()).toBe('새 답,A2');
 await press(page.locator('.decktile:not([data-recent]) [data-action="open-deck"]').first());await page.locator('#workName').fill('Base 2');await page.waitForTimeout(500);await page.reload();await page.locator('[data-nav="home"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();await expect(page.locator('.decktile:not([data-recent])')).toHaveCount(1);
 await dropFiles(page,[{name:'fix2.json',cards:[{...fix[0],back:'또 새 답'}]}]);await expect(page.locator('#modalTitle')).toHaveText('바뀌는 내용');await expect(page.locator('.fix-note')).toContainText('‘변경사항 저장’을 눌러야');await page.locator('#modalOK').click();await expect(page.locator('#workName')).toHaveValue('Base 2');await expect(page.locator('#toast')).toContainText('수정 1장');
 expect((await savedState(page)).cards.map(c=>c.back).join()).toBe('새 답,A2');await page.locator('[data-action="work-commit"]').click();await expect.poll(async()=>{const s=await savedState(page);return [s.decks.map(d=>d.name).join(),s.cards.map(c=>c.back).join()]}).toEqual(['Base 2','또 새 답,A2']);
});
test('둘러보기 (? button): a practice library in memory — keys it does not teach are held back, the real library and its record are untouched, 건너뛰기 ends it',async({page})=>{
 await open(page);
 await page.evaluate(()=>{const dt=new DataTransfer();dt.items.add(new File([JSON.stringify([{front:'Real Q',back:'Real A'}])],'내 진짜 덱.json',{type:'application/json'}));const t=document.querySelector('#main');for(const type of ['dragenter','dragover','drop'])t.dispatchEvent(new DragEvent(type,{dataTransfer:dt,bubbles:true,cancelable:true}))});
 await expect(page.locator('.decktile').filter({hasText:'내 진짜 덱'})).toHaveCount(1);await page.waitForTimeout(300);
 const saved=()=>page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const g=r.result.transaction('data').objectStore('data').get('v2:guest');g.onsuccess=()=>{const s=g.result;ok(JSON.stringify({d:s.decks.map(d=>d.name),c:s.cards.map(c=>c.id),r:s.ratings,e:s.events.length,k:s.settings.shortcuts||null,se:Object.keys(s.settings.sessions||{})}))}}}));
 const before=await saved();
 await expect(page.locator('#tour')).toHaveCount(0); // never starts by itself under automated tests
 await page.locator('#guide').click();await expect(page.locator('#tour .tour-glass')).toBeVisible();await expect(page.locator('#tour .tour-card h2')).toBeVisible();
 await expect(page.locator('#tour .tour-card h2').locator('.flash-word')).toHaveAttribute('aria-label','Flash');await page.locator('#tour [data-tour="start"]').click(); // first what the app is, then the keys
 await expect(page.locator('#tour .tour-card.keys')).toBeVisible();await page.keyboard.press('Backspace');await expect(page.locator('#tour .tour-card.intro')).toBeVisible();await page.locator('#tour [data-tour="start"]').click();
 await expect(page.locator('#tour .tour-card.keys')).toBeVisible();await page.keyboard.press('KeyR');await expect(page.locator('#tour .tour-card.keys')).toBeVisible();await page.keyboard.press('KeyW'); // the key it asks for starts the tour, no other does
 await expect(page.locator('.active-study')).toBeVisible();await expect(page.locator('.study-deck-name')).toHaveText('포켓몬 첫걸음');
 const tip=page.locator('#tour .tour-tip h3');await expect(tip).toHaveText('첫 카드예요');
 await page.keyboard.press('KeyR');await expect(page.locator('#tour .tour-hint')).toBeVisible();await expect(tip).toHaveText('첫 카드예요'); // not this step's key: held back with a hint
 await page.keyboard.press('KeyW');await expect(tip).toHaveText('정답이 나왔어요!');
 await page.keyboard.press('Backspace');await expect(tip).toHaveText('첫 카드예요');await expect(page.locator('.study-dock [data-action="study-submit"]')).toBeVisible(); // ‹ 이전 puts the card back as it was: the answer is hidden again
 await page.keyboard.press('KeyW');await expect(tip).toHaveText('정답이 나왔어요!');
 await page.keyboard.press('KeyW');await expect(tip).toHaveText('다시 정답 보기');
 await page.keyboard.press('KeyW');await expect(tip).toHaveText('알았다면 → 암기 완료');
 await page.keyboard.press('KeyW');await page.waitForTimeout(300);await expect(page.locator('.dock-item[data-dock="known"]')).toBeVisible(); // only 암기 완료 here: W (다시 풀기) is held back
 await page.keyboard.press('KeyR');await expect(tip).toHaveText('객관식');
 expect(await saved()).toBe(before); // rating a practice card wrote nothing
 await expect(page.locator('#tour .tour-skip')).toHaveText('튜토리얼 건너뛰기');await page.locator('#tour .tour-skip').click();await page.locator('#tour [data-tour="skip-yes"]').click();
 await expect(page.locator('#tour')).toHaveCount(0);await expect(page.locator('.home-heading h1')).toBeVisible();
 await expect(page.locator('.decktile').filter({hasText:'내 진짜 덱'})).toHaveCount(1);await expect(page.locator('.decktile').filter({hasText:'포켓몬 첫걸음'})).toHaveCount(0);
 expect(await page.evaluate(()=>localStorage.getItem('dc-tour-done'))).toBe('1');
 await page.waitForTimeout(500);expect(await saved()).toBe(before);
});

test('search (2026-12-20): pill filters, a photo card shows its photo, and pressing a card opens that card in study (no edit window)',async({page})=>{
 await open(page);const dot='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
 const state={schema:2,folders:[],decks:[{id:'d1',name:'검색 덱',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual'}}],cards:[
  {id:'c1',deckId:'d1',type:'image',front:'',back:'수색 사진',frontMedia:['k1'],backMedia:[],note:'사진 문제'},{id:'c2',deckId:'d1',type:'text',front:'수색 질문 둘',back:'답 둘',frontMedia:[],backMedia:[]},{id:'c3',deckId:'d1',type:'text',front:'수색 질문 셋',back:'답 셋',frontMedia:[],backMedia:[]}],
  ratings:{},events:[],trash:[],media:{k1:{data:dot}},settings:{sort:'manual',layout:'list',theme:'system',shortcuts:{}}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await navTo(page,'home');await expect(page.locator('.decktile').filter({hasText:'검색 덱'})).toHaveCount(1);
 await page.locator('#globalSearch').fill('수색');await expect(page.locator('.search-results .resultrow')).toHaveCount(3);
 await expect(page.locator('.search-count')).toHaveText('3개');await expect(page.locator('.search-filters select.filter-pill')).toHaveCount(3); // no colours in use → no colour filter
 await expect(page.locator('.resultrow img.result-thumb')).toHaveCount(1);
 await page.locator('.resultrow').filter({hasText:'수색 질문 셋'}).locator('[data-action="study-card"]').click();
 await expect(page.locator('.active-study')).toBeVisible();await expect(page.locator('#modal')).not.toBeVisible();
 await expect(page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question')).toContainText('수색 질문 셋');
});
test('a message shown while a window is open appears above the window, not behind it (2026-12-20)',async({page})=>{
 await open(page);await page.locator('#newDeck').click();await page.locator('[role=menuitem][data-action="deck-attach"]').click();await expect(page.locator('#modal')).toBeVisible();
 await page.evaluate(()=>window.__dcToast?window.__dcToast('창 위 알림'):null);
 const t=page.locator('#toast');if(!await t.isVisible()){await page.locator('#modal [data-action="copy-ai-format"]').first().click()}
 await expect(t).toBeVisible();await page.waitForTimeout(400);const top=await t.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !!hit&&el.contains(hit)||JSON.stringify({pop:el.matches(':popover-open'),attr:el.getAttribute('popover'),r:[r.x,r.y,r.width,r.height],hit:hit?.outerHTML?.slice(0,80)})});expect(top).toBe(true);
});
test('튜토리얼: light and dark can be changed at any step, going back keeps it, and it stays after the tour (2026-12-28)',async({page})=>{
 await page.emulateMedia({colorScheme:'dark'});await open(page);const html=page.locator('html'),is=t=>expect(html).toHaveAttribute('data-theme',t),b=page.locator('.tour-theme:visible'),tip=page.locator('#tour .tour-tip h3');
 await is('dark');await page.locator('#guide').click();await expect(page.locator('#tour .tour-card.intro')).toBeVisible();await is('dark'); // nothing chosen: the tour looks like the system
 await b.click();await is('light');expect(await page.evaluate(()=>window.__dcTourGo('새 덱'))).toBe(true);await expect(tip).toHaveText('새 덱');await page.waitForTimeout(300);await page.locator('#newDeck').click();await expect(tip).toHaveText('AI로 만들기');await page.waitForTimeout(300);await page.locator('.deck-menu [data-action="deck-attach"]').click();
 const inside=page.locator('#modal .tour-inline');await expect(inside.locator('h3')).toHaveText('① 형식을 복사해요');await inside.locator('.tour-theme').click();await is('dark');await inside.locator('.tour-theme').click();await is('light'); // in a window as well
 await inside.locator('.tour-skip').click();await inside.locator('[data-tour="skip-yes"]').click();await expect(page.locator('#tour')).toHaveCount(0);await is('light');await expect(page.locator('#modal')).toBeHidden();
 await expect.poll(async()=>(await savedState(page))?.settings?.theme).toBe('light');
 // the study steps: Enter still goes on, ‹ 이전 puts the card back but not the colours
 await page.locator('#guide').click();await expect(page.locator('#tour .tour-card.intro')).toBeVisible();await is('light');await page.keyboard.press('Enter');await expect(page.locator('#tour .tour-card.keys')).toBeVisible();await page.keyboard.press('KeyW');await expect(tip).toHaveText('첫 카드예요');await page.keyboard.press('KeyW');await expect(tip).toHaveText('정답이 나왔어요!');
 await b.click();await is('dark');await page.keyboard.press('Backspace');await expect(tip).toHaveText('첫 카드예요');await page.waitForTimeout(300);await is('dark');
 await page.locator('#tour .tour-skip').click();await page.locator('#tour [data-tour="skip-yes"]').click();await expect(page.locator('#tour')).toHaveCount(0);
 await expect.poll(async()=>(await savedState(page))?.settings?.theme).toBe('dark');await page.reload();await expect(page.locator('.home-heading h1')).toBeVisible();await is('dark');
});
test('튜토리얼 모의고사: copied from the practice 공유 드라이브, it stays in a brand-new library (and only there)',async({page})=>{
 await open(page);
 const saved=()=>page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const g=r.result.transaction('data').objectStore('data').get('v2:guest');g.onsuccess=()=>{const s=g.result||{decks:[],cards:[]};ok({decks:s.decks.filter(d=>!d.shared).map(d=>d.name),cards:s.cards.length})}}}));
 const run=async()=>{await page.locator('#guide').click();await page.locator('#tour .intro [data-tour="start"]').click();await page.locator('#tour .keys [data-tour="start"]').click();await expect(page.locator('#tour .tour-tip h3')).toHaveText('첫 카드예요');
  expect(await page.evaluate(()=>window.__dcTourGo('모의고사 가져오기'))).toBe(true);await expect(page.locator('#tour .tour-tip h3')).toHaveText('모의고사 가져오기');await expect(page.locator('.shared-section .decktile').filter({hasText:'전설의 포켓몬 모의고사'})).toHaveCount(1);
  await page.locator('.shared-section .share-copy').first().click();await expect(page.locator('#tour .tour-card h2')).toHaveText('전설의 포켓몬 모의고사');
  await page.locator('#tour [data-tour="practice-skip"]').click();await page.locator('#tour [data-tour="finish"]').click();await expect(page.locator('#tour')).toHaveCount(0);await page.waitForTimeout(600)};
 await run();
 await expect(page.locator('.decktile').filter({hasText:'전설의 포켓몬 모의고사'})).toHaveCount(1);
 expect(await saved()).toEqual({decks:['전설의 포켓몬 모의고사'],cards:10});
 await run(); // a library already in use: nothing more is added
 expect(await saved()).toEqual({decks:['전설의 포켓몬 모의고사'],cards:10});
});
test('불러오는 동안 학습: the deck picked in 설정 is studied from this device while the newest save loads, then merged into it (2026-12-20)',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);
 const deck=(id,name)=>({id,name,folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false}}),card=(id,deckId,q)=>({id,deckId,type:'text',front:q,back:'답 '+q,frontMedia:[],backMedia:[]});
 const local={schema:2,folders:[],decks:[deck('bd','기다림 덱'),deck('other','다른 덱')],cards:[card('b1','bd','하나'),card('b2','bd','둘'),card('b3','bd','셋'),card('o1','other','기타')],ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await navTo(page,'settings');await expect(page.locator('#bootDeckPick')).toBeVisible();
 expect(await page.evaluate(()=>{localStorage.setItem('dc-boot-deck','bd');return localStorage.getItem('dc-boot-deck')})).toBe('bd');
 await page.evaluate(s=>window.__dcBootSim.start(s),local);
 const go=page.locator('.boot-state [data-boot-study="bd"]');await expect(go).toContainText('기다림 덱');await go.click();
 await expect(page.locator('.active-study')).toBeVisible();await expect(page.locator('.study-deck-name')).toHaveText('기다림 덱');
 await page.evaluate(()=>window.__dcBootSim.progress(63));await expect(page.locator('#bootLine span')).toHaveText('최신 기록 불러오는 중 · 63%');
 await page.keyboard.press('KeyW');await page.keyboard.press('KeyR');await expect(page.locator('.active-study')).toContainText('둘');
 // the newest save from the cloud has one more deck (another device added it)
 const server=structuredClone(local);server.decks.push(deck('nd','새 기기 덱'));server.cards.push(card('n1','nd','새것'));
 await page.evaluate(s=>window.__dcBootSim.finish(s),server);
 await expect(page.locator('.active-study')).toContainText('둘'); // still on the same card
 await expect(page.locator('#bootLine span')).toHaveText('최신 기록을 다 불러왔어요');
 await expect.poll(()=>page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const g=r.result.transaction('data').objectStore('data').get('v2:sim');g.onsuccess=()=>{const s=g.result;ok(s?JSON.stringify({decks:s.decks.map(d=>d.name).sort(),b1:s.ratings?.b1}):'none')}}}))).toBe(JSON.stringify({decks:['기다림 덱','다른 덱','새 기기 덱'].sort(),b1:'known'}));
});
test('기다리며 학습 — 동기화 중에도: a cloud save / pull lock offers the chosen deck; what was studied is merged into the pulled copy (2026-12-21)',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);
 const deck=(id,name)=>({id,name,folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}),card=(id,d,f)=>({id,deckId:d,type:'text',front:f,back:f+' 답',frontMedia:[],backMedia:[]});
 const local={schema:2,folders:[],decks:[deck('bd','기다림 덱'),deck('other','다른 덱')],cards:[card('b1','bd','하나'),card('b2','bd','둘'),card('b3','bd','셋'),card('o1','other','기타')],ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(local))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.evaluate(()=>localStorage.setItem('dc-boot-deck','bd'));await navTo(page,'home');
 // a quick lock shows nothing; a longer one offers the deck
 await page.evaluate(()=>{window.__dcWaitSim.sync(true);window.__dcWaitSim.lock(true);window.__dcWaitSim.lock(false)});await page.waitForTimeout(900);await expect(page.locator('#waitStudy')).toHaveCount(0);
 await page.evaluate(()=>window.__dcWaitSim.lock(true));await expect(page.locator('#main')).toHaveJSProperty('inert',true);
 const go=page.locator('#waitStudy [data-wait-study="bd"]');await expect(go).toContainText('기다림 덱');await go.click();
 await expect(page.locator('.active-study')).toBeVisible();await expect(page.locator('#main')).toHaveJSProperty('inert',false);await expect(page.locator('#sidebar')).toHaveJSProperty('inert',true);
 await page.keyboard.press('KeyW');await page.keyboard.press('KeyR');await expect(page.locator('.active-study')).toContainText('둘');
 // leaving the study while it still saves: the screen waits again, with 이어서 학습
 await page.locator('.active-study [data-action="study-exit"]').first().click();await expect(page.locator('#waitStudy [data-wait-study="bd"]')).toContainText('이어서 학습');await expect(page.locator('#main')).toHaveJSProperty('inert',true);
 await page.locator('#waitStudy [data-wait-study="bd"]').click();await expect(page.locator('.active-study')).toContainText('둘');
 // the pulled copy has one more deck (another device added it); the lock ends
 const server=structuredClone(local);server.decks.push(deck('nd','새 기기 덱'));server.cards.push(card('n1','nd','새것'));
 await page.evaluate(s=>{window.__dcWaitSim.replace(s);window.__dcWaitSim.lock(false)},server);
 await expect(page.locator('#bootLine span')).toHaveText('저장이 끝났어요 — 푼 기록도 합쳤어요');await expect(page.locator('.active-study')).toContainText('둘'); // same card
 await expect(page.locator('#sidebar')).toHaveJSProperty('inert',false);
 await navTo(page,'home');await expect(page.locator('.decktile:not([data-recent])[data-item-id="nd"]')).toBeVisible();await expect(page.locator('.decktile:not([data-recent])[data-item-id="bd"]')).toContainText('1 / 3');
});
test('불러오는 동안 학습: leaving the study before the save is in shows the loading screen again, with 이어서 학습',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);
 const local={schema:2,folders:[],decks:[{id:'bd',name:'기다림 덱',folderId:null,color:'none',description:''}],cards:[{id:'b1',deckId:'bd',type:'text',front:'하나',back:'1',frontMedia:[],backMedia:[]}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await page.evaluate(s=>{localStorage.removeItem('dc-boot-deck');window.__dcBootSim.start(s)},local);
 await page.locator('.boot-state [data-boot-pick]').selectOption('bd');await expect(page.locator('.active-study')).toBeVisible();
 await page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{})))); // the study glides in: a click mid-glide missed the button
 await page.locator('.active-study [data-action="study-exit"]').first().click();await expect(page.locator('.boot-state')).toBeVisible();await expect(page.locator('.boot-state [data-boot-study="bd"]')).toContainText('이어서 학습');
 await page.locator('.boot-state [data-boot-study="bd"]').click();await expect(page.locator('.active-study')).toBeVisible();
});

test('불러오는 동안 학습: answers survive a reload in the middle of the load — put back into the next study, or into the newest save (2026-12-22)',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);const K='v2:account:sim';
 const deck=(id,name)=>({id,name,folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false}}),card=(id,deckId,q)=>({id,deckId,type:'text',front:q,back:'답 '+q,frontMedia:[],backMedia:[]});
 const local={schema:2,folders:[],decks:[deck('bd','기다림 덱')],cards:[card('b1','bd','하나'),card('b2','bd','둘'),card('b3','bd','셋')],ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 const server=structuredClone(local);server.ratings.b3='missed'; // the other device answered b3
 const idb=k=>page.evaluate(k=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const g=r.result.transaction('data').objectStore('data').get(k);g.onsuccess=()=>ok(g.result??null)}}),k);
 const studyOne=async()=>{await page.evaluate(()=>localStorage.setItem('dc-boot-deck','bd'));await page.evaluate(([s,k])=>window.__dcBootSim.start(s,k),[local,K]);
  await page.locator('.boot-state [data-boot-study="bd"]').click();await expect(page.locator('.active-study')).toContainText('하나');
  await page.keyboard.press('KeyW');await page.keyboard.press('KeyR');await expect(page.locator('.active-study')).toContainText('둘');
  await expect.poll(async()=>JSON.stringify((await idb(K+':boot-pending'))?.delta?.ratings||null)).toBe(JSON.stringify({b1:[null,'known']}));
  await page.reload();await expect(page.locator('#main h1')).toHaveText('홈')};
 // 1) studied again while it loads: the answer and the place come back
 await studyOne();
 await page.evaluate(([s,k])=>window.__dcBootSim.start(s,k),[local,K]);await page.locator('.boot-state [data-boot-study="bd"]').click();
 await expect(page.locator('.active-study')).toContainText('둘');await expect(page.locator('#toast, .toast').filter({hasText:'지난번에 기다리며 푼 기록을 이어서 불러왔어요'}).first()).toBeVisible();
 await page.evaluate(([s,k])=>window.__dcBootSim.finish(s,k),[server,K]);await expect(page.locator('.active-study')).toContainText('둘');
 await expect.poll(async()=>{const r=await idb(K);return JSON.stringify([r?.ratings?.b1,r?.ratings?.b3])}).toBe(JSON.stringify(['known','missed']));
 await expect.poll(()=>idb(K+':boot-pending')).toBe(null);
 // 2) not studied again: the answer goes into the newest save when it is in
 await page.reload();await expect(page.locator('#main h1')).toHaveText('홈');await page.evaluate(k=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const t=r.result.transaction('data','readwrite');t.objectStore('data').delete(k);t.oncomplete=ok}}),K);
 await studyOne();
 await page.evaluate(([s,k])=>window.__dcBootSim.start(s,k),[local,K]);await expect(page.locator('.boot-state [data-boot-study="bd"]')).toBeVisible();
 await page.evaluate(([s,k])=>window.__dcBootSim.finish(s,k),[server,K]);
 await expect.poll(async()=>{const r=await idb(K);return JSON.stringify([r?.ratings?.b1,r?.ratings?.b3])}).toBe(JSON.stringify(['known','missed']));
 await expect.poll(()=>idb(K+':boot-pending')).toBe(null);
});
test('불러오는 동안 학습: the offer comes from the text of this device\'s copy alone; the picked deck\'s photos follow, and a photo not read yet never reaches the saved library (2026-12-24)',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);const K='v2:account:sim',px='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',hex=n=>String(n).padStart(64,'0');
 const deck=(id,name)=>({id,name,folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false}}),card=(id,deckId,q,p)=>({id,deckId,type:'text',front:q,back:'답 '+q,frontMedia:[hex(p)],backMedia:[]});
 const local={schema:2,folders:[],decks:[deck('bd','기다림 덱'),deck('other','다른 덱')],cards:[card('b1','bd','하나',1),card('b2','bd','둘',2),card('o1','other','기타',3)],ratings:{},events:[],trash:[],media:{},settings:{layout:'list'},__mediaKeys:[hex(1),hex(2),hex(3)]};
 // the device's copy as it is stored: the text in one entry, each photo in its own; the sign-in never answers on this page (the preview host has none)
 await page.evaluate(([s,k,px,keys])=>new Promise((ok,no)=>{localStorage.setItem('dc-last-account',k);localStorage.setItem('dc-boot-deck','bd');const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const t=r.result.transaction('data','readwrite'),os=t.objectStore('data');os.put({state:s,base:{kind:'v2',revision:1,manifest:null},dirty:false,version:1},k);for(const m of keys)os.put({data:px},'m:'+m);t.oncomplete=ok;t.onabort=no}}),[local,K,px,local.__mediaKeys]);
 await page.evaluate(k=>window.__dcBootSim.early(k),K);
 await page.locator('.boot-state [data-boot-study="bd"]').click();await expect(page.locator('.active-study')).toContainText('하나');
 await expect.poll(()=>page.locator('.active-study img[src^="data:image/png"]').count()).toBeGreaterThan(0);
 await page.keyboard.press('KeyW');await page.keyboard.press('KeyR');await expect(page.locator('.active-study')).toContainText('둘');
 const full=structuredClone(local);delete full.__mediaKeys;for(const m of [1,2,3])full.media[hex(m)]={data:px};
 await page.evaluate(([s,k])=>window.__dcBootSim.finish(s,k),[full,K]);await expect(page.locator('.active-study')).toContainText('둘');
 const saved=()=>page.evaluate(k=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const os=r.result.transaction('data').objectStore('data'),g=os.get(k),all=os.getAll(IDBKeyRange.bound('m:','m;'));all.onsuccess=()=>ok({b1:g.result?.ratings?.b1,photos:g.result?.__mediaKeys?.length,whole:all.result.length===3&&all.result.every(x=>typeof x.data==='string'&&!x.cold)})}}),K);
 await expect.poll(saved).toEqual({b1:'known',photos:3,whole:true});
});
test('접속: a loading screen where nothing moves says so after 12 s, with 다시 연결하기 (2026-12-24)',async({page})=>{
 await page.clock.install();await open(page);
 await page.evaluate(()=>window.__dcBootSim.start({decks:null}));await expect(page.locator('.boot-state')).toBeVisible();await expect(page.locator('.boot-help')).toHaveCount(0);
 await page.evaluate(()=>window.__dcBootSim.watch());await page.clock.runFor(9000);await expect(page.locator('.boot-help')).toHaveCount(0);
 await page.clock.runFor(6000);await expect(page.locator('.boot-help button')).toHaveText('다시 연결하기');
 await page.evaluate(()=>window.__dcBootSim.progress(12));await page.clock.runFor(1500);await expect(page.locator('.boot-help')).toHaveCount(0); // it moved again
});
test('불러오는 동안 학습: a download that hits a wall while studying asks on top of the card — the study is not thrown back to the loading screen (2026-12-21)',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);
 const local={schema:2,folders:[],decks:[{id:'bd',name:'기다림 덱',folderId:null,color:'none',description:''}],cards:[{id:'b1',deckId:'bd',type:'text',front:'하나',back:'1',frontMedia:[],backMedia:[]}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await page.evaluate(s=>{localStorage.setItem('dc-boot-deck','bd');window.__dcBootSim.start(s)},local);
 await page.locator('.boot-state [data-boot-study="bd"]').click();await expect(page.locator('.active-study')).toBeVisible();
 // what account.mjs puts on the (hidden) loading screen after its own retries
 await page.evaluate(()=>{const box=document.querySelector('#main .boot-state');window.__picked='';box.insertAdjacentHTML('beforeend','<div class="boot-choice"><p class="boot-err">최신 기록을 받지 못했어요 · 연결이 너무 느려 응답이 끊겼어요.</p><div class="boot-actions"><button type="button" class="primary" data-boot="retry">다시 시도</button><button type="button" data-boot="local">이 기기 기록으로 열기</button></div></div>');for(const b of box.querySelectorAll('[data-boot]'))b.onclick=()=>{window.__picked=b.dataset.boot;box.querySelector('.boot-choice').remove()}});
 await expect(page.locator('#bootAsk')).toContainText('연결이 너무 느려');await expect(page.locator('.active-study')).toBeVisible();await expect(page.locator('.boot-state')).toBeHidden();
 await page.locator('#bootAsk [data-ask="local"]').click();expect(await page.evaluate(()=>window.__picked)).toBe('local');await expect(page.locator('#bootAsk')).toHaveCount(0);await expect(page.locator('.active-study')).toBeVisible();
});
test('학습 포인트: 1 per studied card, 시험 모드 2 for a right card · 1 for a wrong one; 게임 모드 mounts a game that spends them',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);const pts=page.locator('#pointsChip b');await expect(pts).toHaveText('0 P');
 const state={schema:2,folders:[],decks:[{id:'a',name:'Study',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}},{id:'e',name:'Exam',folderId:null,color:'none',description:'',studySettings:{gradingMode:'batch',random:false,shuffleChoices:false}}],cards:[
  {id:'s1',deckId:'a',type:'basic',front:'Q1',back:'A1'},{id:'s2',deckId:'a',type:'basic',front:'Q2',back:'A2'},
  {id:'e1',deckId:'e',type:'text',front:'E1?',back:'right'},{id:'e2',deckId:'e',type:'text',front:'E2?',back:'right'}],ratings:{},events:[],trash:[],media:{},settings:{}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 await page.evaluate(()=>window.__dcSetGames([]));
 await navTo(page,'settings'); await expect(page.locator('.points-panel')).toContainText('학습 포인트');await expect(page.locator('#gameModeSwitch')).toHaveCount(0);await expect(page.locator('[data-nav="game"]')).toHaveCount(0); // no game yet: no switch
 await navTo(page,'home');await go(page.locator('.decktile').filter({hasText:'Study'}).locator('[data-action="study"][data-mode="continue"]'));
 await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-retry-card"]').click();await page.locator('[data-action="study-submit"]').click();await expect(pts).toHaveText('0 P'); // looking is not studying
 await page.locator('[data-action="study-rate"][data-rating="known"]').click();await expect(pts).toHaveText('1 P');
 await expect(page.locator('.prompt')).toHaveText('Q2');await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="missed"]').click();await expect(pts).toHaveText('2 P');
 await navTo(page,'home');await go(page.locator('.decktile').filter({hasText:'Exam'}).locator('[data-action="study"][data-mode="continue"]'));
 const q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question');await q.locator('#studyAnswer').fill('right');await q.locator('#studyAnswer').press('Enter');await expect(q.locator('.prompt')).toHaveText('E2?');await q.locator('#studyAnswer').fill('wrong');await q.locator('#studyAnswer').press('Enter');
 await expect(pts).toHaveText('5 P'); // 2 (right) + 1 (wrong)
 expect(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('dc-points:')).length)).toBe(1);
 // a game: only with 게임 모드 on; it gets the points api and its own store
 const game="data:text/javascript,"+encodeURIComponent("export function mount(host,api){host.innerHTML='<button id=\"gSpend\">spend</button><span id=\"gBal\"></span>';const show=()=>host.querySelector('#gBal').textContent=api.points.balance()+'/'+api.version+'/'+JSON.stringify(api.store.get());show();const off=api.points.onChange(show);host.querySelector('#gSpend').onclick=()=>{const ok=api.points.spend(3,'test');api.store.set({ok});show()};window.__gMounts=(window.__gMounts||0)+1;window.__gUser=api.user;window.__gCloud=api.cloud;return{unmount(){off();window.__gUn=1}}}");
 await page.evaluate(g=>window.__dcSetGames([{id:'t',name:'Test game',entry:g}]),game);
 await navTo(page,'settings');await expect(page.locator('[data-nav="game"]')).toHaveCount(0);await page.locator('#gameModeSwitch').check();await expect(page.locator('[data-nav="game"]')).toBeVisible();
 await navTo(page,'game');await expect(page.locator('.game-host #gBal')).toHaveText('5/2/null');await page.locator('#gSpend').click();await expect(page.locator('#gBal')).toHaveText('2/2/{"ok":true}');await expect(pts).toHaveText('2 P');await expect(page.locator('.game-page .points-pill')).toHaveText('2 P');
 await page.locator('#gSpend').click();await expect(page.locator('#gBal')).toHaveText('2/2/{"ok":false}'); // not enough: nothing spent
 await navTo(page,'home');await navTo(page,'game');await expect(page.locator('#gBal')).toHaveText('2/2/{"ok":false}');expect(await page.evaluate(()=>window.__gMounts)).toBe(1); // coming back does not mount again
 expect(await page.evaluate(()=>window.__gUser.isAdmin)).toBe(false);await page.evaluate(()=>window.__dcSetGameUser({email:'admin@example.com',isAdmin:true}));await expect.poll(()=>page.evaluate(()=>window.__gUser)).toEqual({email:'admin@example.com',isAdmin:true});
 // 진행 공유 (2026-12-25): nothing to share while signed out; with an account the game gets load and save
 expect(await page.evaluate(()=>window.__gCloud)).toBe(null);await page.evaluate(()=>window.__dcSetGameCloud({load:async()=>({rev:4,data:'x'}),save:async()=>({ok:true,rev:5})}));await expect.poll(()=>page.evaluate(async()=>(await window.__gCloud?.load())?.rev)).toBe(4);await page.evaluate(()=>window.__dcSetGameCloud(null));await expect.poll(()=>page.evaluate(()=>window.__gCloud)).toBe(null);
 await navTo(page,'settings');await page.locator('#gameModeSwitch').uncheck();await expect(page.locator('[data-nav="game"]')).toHaveCount(0);expect(await page.evaluate(()=>window.__gUn)).toBe(1);
});

test('스플릿: 게임 모드 puts the game beside the study card — resize, hide/show, and the same running game while cards turn',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await open(page);
 const state={schema:2,folders:[],decks:[{id:'a',name:'Split',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}],cards:[1,2,3].map(n=>({id:'s'+n,deckId:'a',type:'basic',front:'Question number '+n+' with a few more words so that the line has to wrap',back:'A'+n})),ratings:{},events:[],trash:[],media:{},settings:{}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();
 const game="data:text/javascript,"+encodeURIComponent("export function mount(host,api){const g=window.__g={mount:(window.__g?.mount||0)+1,pause:0,resume:0,api};host.innerHTML='<input id=\"gIn\"><p id=\"gBox\" style=\"height:1500px\">game</p><i id=\"gFix\" style=\"position:fixed;inset:0;pointer-events:none\"></i>';return{pause(){g.pause++},resume(){g.resume++}}}");
 await page.evaluate(g=>window.__dcSetGames([{id:'t',name:'Test game',entry:g}]),game);
 const study=()=>go(page.locator(DECK).filter({hasText:'Split'}).locator('[data-action="study"][data-mode="continue"]')),pane=page.locator('.study-game-pane'),toggle=page.locator('.study-game-toggle'),every=page.locator('[data-action="toggle-study-game"]'),card=page.locator('.active-study');
 const g=()=>page.evaluate(()=>({mount:window.__g.mount,pause:window.__g.pause,resume:window.__g.resume,embedded:window.__g.api.isEmbedded()}));
 const still=()=>page.evaluate(()=>({x:document.documentElement.scrollWidth<=innerWidth,y:scrollY}));
 // 게임 모드 off: nothing of it is in the page
 await navTo(page,'home');await study();await expect(card).toBeVisible();await expect(pane).toHaveCount(0);await expect(toggle).toHaveCount(0);await expect(page.locator('.study-game-resizer')).toHaveCount(0);expect(await page.evaluate(()=>document.body.className)).not.toMatch(/split/);const full=(await card.boundingBox()).width;
 await navTo(page,'settings');await page.locator('#gameModeSwitch').check();await navTo(page,'game');await expect(page.locator('#gameSlot #gBox')).toBeVisible();expect((await g()).embedded).toBe(false);
 await page.evaluate(()=>{window.__node=document.querySelector('.game-host')});
 // 게임 화면 → 학습 화면: the same game, moved
 await navTo(page,'home');await study();await expect(page.locator('#studyGameSlot #gBox')).toBeVisible();expect(await g()).toMatchObject({mount:1,embedded:true});
 const a=await card.boundingBox(),b=await pane.boundingBox();expect(Math.round(b.width)).toBe(420);expect(b.x).toBeGreaterThanOrEqual(a.x+a.width);expect(Math.abs(b.height-a.height)).toBeLessThan(3);expect(await still()).toEqual({x:true,y:0});
 // turning cards and opening answers never touches the running game (not even taken out of the page)
 const before=await g();await page.evaluate(()=>{document.querySelector('#studyGameSlot').scrollTop=120;document.querySelector('#gIn').value='typed';window.__moved=0;new MutationObserver(l=>{for(const m of l)for(const n of m.removedNodes)if(n.contains?.(window.__node))window.__moved++}).observe(document.body,{childList:true,subtree:true})});
 await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await expect(page.locator('.prompt')).toContainText('number 2');await page.keyboard.press('t');await expect(page.locator('.prompt')).toContainText('number 3');await page.keyboard.press('q');await expect(page.locator('.prompt')).toContainText('number 2');
 expect(await g()).toEqual(before);expect(await page.evaluate(()=>[window.__moved,document.querySelector('#studyGameSlot').firstChild===window.__node,document.querySelector('#studyGameSlot').scrollTop,document.querySelector('#gIn').value])).toEqual([0,true,120,'typed']);
 // typing in the game is not a study shortcut
 await page.evaluate(()=>{document.querySelector('#studyGameSlot').scrollTop=0});await page.locator('#gIn').click();await page.keyboard.type('wt');await expect(page.locator('.prompt')).toContainText('number 2');await expect(page.locator('[data-action="study-submit"]')).toBeVisible();
 // a wheel over either side never moves the page
 for(const box of [a,b]){await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,4000)}await page.waitForTimeout(100);expect(await still()).toEqual({x:true,y:0});
 // the bar: drag, limits, remembered; the text is fitted to the new width
 const drag=async dx=>{const r=await page.locator('.study-game-resizer').boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y,{steps:12});await page.mouse.up();await page.waitForTimeout(80);const q=await page.evaluate(()=>{const b=document.querySelector('.active-study .study-question-body');return b.scrollHeight<=b.clientHeight+2&&b.scrollWidth<=b.clientWidth+2});expect(q).toBe(true);expect(await still()).toEqual({x:true,y:0});return [Math.round((await pane.boundingBox()).width),await page.evaluate(()=>localStorage.getItem('dc2-study-game-width'))]};
 expect(await drag(-60)).toEqual([480,'480']);expect(await drag(700)).toEqual([320,'320']);const wide=await drag(-900);expect(wide[0]).toBeGreaterThan(480);expect(wide[0]).toBeLessThanOrEqual(600);expect(wide[1]).toBe(String(wide[0]));expect(await drag(wide[0]-380)).toEqual([380,'380']);
 await page.locator('.study-game-resizer').focus();await page.keyboard.press('ArrowLeft');expect(await page.evaluate(()=>localStorage.getItem('dc2-study-game-width'))).toBe('400');await expect(page.locator('.prompt')).toContainText('number 2');
 expect(await g()).toEqual(before);
 // hide / show
 await toggle.click();await expect(pane).toHaveCount(0);await expect(page.locator('.study-game-resizer')).toHaveCount(0);expect(Math.abs((await card.boundingBox()).width-full)).toBeLessThan(2);expect(await g()).toMatchObject({mount:1,pause:before.pause+1,embedded:false});expect(await page.evaluate(()=>localStorage.getItem('dc2-study-game-hidden'))).toBe('1');
 await page.keyboard.press('t');await expect(page.locator('.prompt')).toContainText('number 3');await expect(pane).toHaveCount(0);expect((await g()).pause).toBe(before.pause+1);
 await toggle.click();await expect(page.locator('#studyGameSlot #gBox')).toBeVisible();expect(Math.round((await pane.boundingBox()).width)).toBe(400);expect(await g()).toMatchObject({mount:1,pause:before.pause+1,resume:before.resume+1,embedded:true});expect(await page.evaluate(()=>document.querySelector('#studyGameSlot').firstChild===window.__node)).toBe(true);
 // one button for both ways, in the same row, and nothing of the game left on the screen while it is folded (2026-12-26)
 await expect(every).toHaveCount(1);await expect(toggle).toHaveText('게임');await expect(toggle).toHaveAttribute('aria-label','게임창 숨기기');const tb=await toggle.boundingBox();
 await toggle.click();await expect(pane).toHaveCount(0);await expect(every).toHaveCount(1);await expect(toggle).toHaveAttribute('aria-label','게임창 보이기');const tc=await toggle.boundingBox();expect([tc.y,tc.width,tc.height]).toEqual([tb.y,tb.width,tb.height]);expect(await still()).toEqual({x:true,y:0});
 await toggle.click();await expect(page.locator('#studyGameSlot #gBox')).toBeVisible();expect(Math.round((await pane.boundingBox()).width)).toBe(400);expect(await g()).toMatchObject({mount:1,pause:before.pause+2,resume:before.resume+2,embedded:true});expect(await page.evaluate(()=>document.querySelector('#studyGameSlot').firstChild===window.__node)).toBe(true);
 // straight to the game page and out
 await navTo(page,'game');await expect(page.locator('#gameSlot #gBox')).toBeVisible();expect(await g()).toMatchObject({mount:1,pause:before.pause+2,embedded:false});await navTo(page,'home');expect((await g()).pause).toBe(before.pause+3);
 // phone width: the study screen has no game
 await study();await expect(pane).toBeVisible();await page.setViewportSize({width:390,height:844});await expect(pane).toHaveCount(0);await expect(toggle).toHaveCount(0);expect((await g()).pause).toBe(before.pause+4);expect(await still()).toEqual({x:true,y:0});
});

test('스플릿: the finished screen and 정오표 have the same one 게임 button (2026-12-26)',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await open(page);await seedState(page,{decks:[plainDeck('a','접기 덱'),{...plainDeck('b','시험 덱'),studySettings:{gradingMode:'batch'}}],cards:[plainCard('a1','a','가'),{...plainCard('b1','b','시험 문제'),type:'mcq',options:['하나','둘','셋'],correctIndices:[1],correctIndex:1}]});
 await page.evaluate(g=>window.__dcSetGames([{id:'t',name:'Test game',entry:g}]),"data:text/javascript,"+encodeURIComponent("export function mount(host){host.innerHTML='<p>game</p>';return{pause(){},resume(){}}}"));
 await navTo(page,'settings');await page.locator('#gameModeSwitch').check();await navTo(page,'home');const deck=n=>page.locator('.decktile:not([data-recent])',{hasText:n});await deck('접기 덱').locator('.deck-total').click();await deck('접기 덱').locator('.study-main').click();
 const pane=page.locator('.study-game-pane'),every=page.locator('[data-action="toggle-study-game"]'),both=async where=>{const b=page.locator(where+' .study-game-toggle');await expect(every).toHaveCount(1);await expect(b).toBeVisible();await expect(pane).toBeVisible();await b.click();await expect(pane).toHaveCount(0);await expect(every).toHaveCount(1);await b.click();await expect(pane).toBeVisible()};
 await both('.active-study');await page.keyboard.press('t');await both('.summary-view');
 if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/end.png'});
 await navTo(page,'home');await deck('시험 덱').locator('.deck-total').click();await go(deck('시험 덱').locator('.study-main'));
 await page.locator('.choice').first().click();await page.locator('.study-batch-next').click();await both('.batch-actions');
 if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/batch.png'});
});

test('주관식: the answer keeps its size when its own photo is only just read — read ahead on a computer too (2026-12-26)',async({page})=>{
 await page.setViewportSize({width:1440,height:760});await open(page);
 // every card has a photo of its own beside the answer: a repeated photo would be ready by itself
 const pics=await page.evaluate(async()=>{const {hash}=await import('/v2/model.mjs'),out=[];for(let n=0;n<6;n++){const c=document.createElement('canvas');c.width=1000;c.height=600;const g=c.getContext('2d'),d=g.createImageData(1000,600);let x=n+5;for(let i=0;i<d.data.length;i++)d.data[i]=i%4===3?255:(x=(x*1103515245+12345)&0x7fffffff)>>16&255;g.putImageData(d,0,0);const u=c.toDataURL('image/jpeg',.8);out.push([await hash(u),u])}return out});
 const L='이 구조물은 앞쪽에서 뒤쪽으로 지나가며 신경과 혈관이 함께 지나간다. ';
 await seedState(page,{decks:[plainDeck('a','사진 답')],media:Object.fromEntries(pics.map(([k,data])=>[k,{data}])),cards:pics.map(([k],i)=>({...plainCard('a'+i,'a',L.repeat(9+i)),back:'위팔근',backMedia:[k],explanation:L.repeat(20)}))});
 await navTo(page,'home');await page.locator(DECK+' .deck-total').click();await go(page.locator(DECK+' .study-main'));await expect(page.locator('.active-study')).toBeVisible();
 for(let n=0;n<6;n++){
  if(n)await page.waitForTimeout(700); // a moment to read the card: the photo is read ahead meanwhile
  const r=await page.evaluate(async()=>{const Q='.active-study>.study-stage>.question',sizes=new Set(),ask=()=>getComputedStyle(document.querySelector(Q+' .prompt:not(.img-answer)')).fontSize,q0=ask();
   document.querySelector('[data-action="study-submit"]').click();const im=document.querySelector(Q+' .study-question-body>img'),ready=!!im?.complete&&im.naturalWidth>0;
   const end=performance.now()+1100;while(performance.now()<end){await new Promise(requestAnimationFrame);const a=document.querySelector(Q+' .img-answer-row:not(.is-pending) .img-answer');if(a)sizes.add(getComputedStyle(a).fontSize)}
   return{ready,sizes:[...sizes],same:ask()===q0,q0,q1:ask()}});
  if(n)expect(r.ready,'card '+(n+1)+' photo read ahead').toBe(true);expect(r.sizes,'card '+(n+1)).toHaveLength(1);expect(r.same,r.q0+' → '+r.q1).toBe(true);
  await page.locator('[data-action="study-rate"][data-rating="known"]').click()}
});

for(const [w,h] of [[1440,820],[390,844]])test('답 공개 '+w+': the answer, the explanation and the buttons start to show in the first moving frame — nothing waits for the photo or the question (2026-12-26)',async({page})=>{
 await page.addInitScript(()=>{window.__in=[];const o=Element.prototype.animate;Element.prototype.animate=function(k,t){const a=o.call(this,k,t);if(window.__on&&Array.isArray(k)&&+k[0]?.opacity===0&&k.length===2&&+k[1].opacity===1&&this.closest?.('.active-study'))window.__in.push({el:this.className||this.tagName,half:(t.delay||0)+t.duration/2});return a}});
 const L='이 구조물은 앞쪽에서 뒤쪽으로 지나가며 신경과 혈관이 함께 지나간다. ';
 await page.setViewportSize({width:1440,height:820});await open(page);
  const [k,data]=await page.evaluate(async()=>{const {hash}=await import('/v2/model.mjs'),c=document.createElement('canvas');c.width=900;c.height=820;const g=c.getContext('2d');g.fillStyle='#cde';g.fillRect(0,0,900,820);const u=c.toDataURL('image/png');return[await hash(u),u]});
  const base=(i,o)=>({...plainCard('a'+i,'a','이 구조물의 이름은?'),back:'위팔근',explanation:L.repeat(6),...o});
  await seedState(page,{decks:[plainDeck('a','바로 공개')],media:{[k]:{data}},cards:[base(0,{type:'image',front:'',frontMedia:[k]}),base(1,{type:'image',frontMedia:[k]}),base(2,{type:'text'}),base(3,{type:'text',backMedia:[k]}),base(4,{type:'cloze',front:'팔꿈관절은 {{위팔뼈}}와 {{자뼈}}가 만든다.',back:''}),base(5,{type:'mcq',front:'사진 속 구조물은?',options:['가','나','다','라'],correctIndex:1,correctIndices:[1],frontMedia:[k]}),base(6,{type:'mcq',options:['가','나','다','라'],correctIndex:1,correctIndices:[1]})]});
  await navTo(page,'home');await page.locator(DECK+' .deck-total').click();await go(page.locator(DECK+' .study-main'));await expect(page.locator('.active-study')).toBeVisible();await page.setViewportSize({width:w,height:h});await page.waitForTimeout(500);
  for(let n=0;n<7;n++){await page.evaluate(()=>{window.__in=[];window.__on=true;(document.querySelector('.active-study [data-action="study-submit"]')||document.querySelector('.active-study [data-action="cloze-all"]')||document.querySelector('.active-study [data-action="study-reveal"]')).click()});
   const got=await page.evaluate(()=>{window.__on=false;return window.__in});expect(got.length,w+' card '+(n+1)).toBeGreaterThan(0);expect(got.filter(x=>x.half>185),w+' card '+(n+1)).toEqual([]);
   if(n===1&&w>1000)for(let f=0;f<14;f++){const over=await page.evaluate(async()=>{await new Promise(requestAnimationFrame);const Q='.active-study>.study-stage>.question',a=document.querySelector(Q+' .img-answer'),q=document.querySelector(Q+' .study-question-body>:is(.prompt,.sq-q)');let o=1;for(let x=a;x;x=x.parentElement)o*=+getComputedStyle(x).opacity;return o>.1?q.getBoundingClientRect().bottom-a.getBoundingClientRect().top:-1});expect(over,'the answer never lies over the question').toBeLessThan(6)}
   await page.waitForTimeout(450);if(n<6){await page.evaluate(()=>(document.querySelector('.active-study [data-rating="known"]')||document.querySelector('.active-study [data-action="study-next"]')).click());await page.waitForTimeout(500)}}
});

test('저장보다 화면 먼저: a slow save never holds back 랜덤 · 복제 · 카드 ☆ · 실행 취소, and a failed one puts the old screen back (2026-12-26)',async({page})=>{
 await page.addInitScript(()=>{window.__slow=0;window.__fail=false;const T=IDBDatabase.prototype.transaction;IDBDatabase.prototype.transaction=function(...a){const t=T.apply(this,a);if(a[1]==='readwrite'&&window.__fail)setTimeout(()=>{try{t.abort()}catch{}},0);return t};
  const d=Object.getOwnPropertyDescriptor(IDBTransaction.prototype,'oncomplete');Object.defineProperty(IDBTransaction.prototype,'oncomplete',{configurable:true,get:d.get,set(f){d.set.call(this,f&&(e=>window.__slow&&this.mode==='readwrite'?setTimeout(()=>f.call(this,e),window.__slow):f.call(this,e)))}})});
 await open(page);await seedState(page,{decks:[plainDeck('a','느린 저장')],cards:[1,2,3].map(n=>({...plainCard('c'+n,'a','Q'+n),back:'A'+n}))});await navTo(page,'home');
 const soon=async(sel,test,arg)=>page.evaluate(async([sel,test,arg])=>{const f=new Function('return ('+test+')')(),t=performance.now();document.querySelector(sel).click();while(performance.now()-t<5000){if(f(arg))return performance.now()-t;await new Promise(requestAnimationFrame)}return 9999},[sel,test.toString(),arg]);
 await page.locator(DECK+' .deck-total').click();const R=DECK+' [data-action="deck-random"]',on=([s,v])=>document.querySelector(s)?.getAttribute('aria-pressed')===v;
 await page.evaluate(()=>{window.__slow=1500});
 expect(await soon(R,on,[R,'true'])).toBeLessThan(1200);await page.waitForTimeout(1700);
 expect(await soon(DECK+' [data-action="duplicate"]',n=>document.querySelectorAll('.decktile:not([data-recent])').length===n,2)).toBeLessThan(1200);await expect(page.locator('#toast')).toContainText('복제했어요');
 await page.evaluate(()=>{window.__slow=0;window.__fail=true});await page.locator(R).first().evaluate(e=>e.click());await expect(page.locator('#toast')).toContainText('실패');await expect(page.locator(R).first()).toHaveAttribute('aria-pressed','true');await page.evaluate(()=>{window.__fail=false});
 await page.reload();await expect(page.locator('.decktile:not([data-recent])')).toHaveCount(2);await expect(page.locator(R).first()).toHaveAttribute('aria-pressed','true');
 await page.locator(DECK+' [data-action="open-deck"]').first().evaluate(e=>e.click());await expect(page.locator('#workName')).toBeVisible();await page.waitForTimeout(400);await page.evaluate(()=>{window.__slow=1500});
 const rows=n=>document.querySelectorAll('.work-target .cardrow').length===n;expect(await soon('.work-target .cardrow [data-action="star"]',()=>!!document.querySelector('.work-target .star-on'))).toBeLessThan(1200);await page.waitForTimeout(1700);
 expect(await soon('.work-target .cardrow [data-action="duplicate"]',rows,4)).toBeLessThan(1200);await page.waitForTimeout(1700);expect(await soon('[data-action="work-undo"]',rows,3)).toBeLessThan(1200)
});

test('저장보다 화면 먼저: 시험 모드 pressed and the study started before the save is done — it starts as 시험 모드, and stays on with 주관식 모드 too (2026-12-26)',async({page})=>{
 await page.addInitScript(()=>{window.__slow=0;const d=Object.getOwnPropertyDescriptor(IDBTransaction.prototype,'oncomplete');Object.defineProperty(IDBTransaction.prototype,'oncomplete',{configurable:true,get:d.get,set(f){d.set.call(this,f&&(e=>window.__slow&&this.mode==='readwrite'?setTimeout(()=>f.call(this,e),window.__slow):f.call(this,e)))}})});
 await open(page);await seedState(page,{decks:[plainDeck('a','바로 시작')],cards:[1,2,3].map(n=>({...plainCard('c'+n,'a','Q'+n),back:'A'+n})).concat([{id:'m',deckId:'a',type:'mcq',front:'M',options:['x','y'],correctIndex:0}])});await navTo(page,'home');await page.locator(DECK+' .deck-total').click();
 const E=DECK+' [data-action="deck-exam"]';await expect(page.locator(E).first()).toHaveAttribute('aria-pressed','false');await page.evaluate(()=>{window.__slow=800});
 await page.locator(E).first().evaluate(e=>e.click());await expect(page.locator(E).first()).toHaveAttribute('aria-pressed','true',{timeout:700});
 await page.locator(DECK+' .study-go').first().evaluate(g=>{g.querySelector('.study-what[data-mode="continue"]').click();g.querySelector('.study-how [data-as="text"]').click()});
 await expect(page.locator('.active-study')).toBeVisible();await page.evaluate(()=>{window.__slow=0});
 await page.waitForTimeout(1000);expect(await page.evaluate(async()=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open('dailycards');r.onsuccess=()=>ok(r.result);r.onerror=no});const out=[];for(const n of db.objectStoreNames){const all=await new Promise(ok=>{const r=db.transaction(n).objectStore(n).getAll();r.onsuccess=()=>ok(r.result)});for(const v of all)for(const d of v?.decks||[])out.push([d.studySettings?.gradingMode,d.studySettings?.answerMode].join())}return [...new Set(out)]})).toContain('batch,text');
});

test('학습 → 홈: the list already counts the answer just given and is drawn once — a button there is never swapped away a moment later (2026-12-26)',async({page})=>{
 await open(page);await seedState(page,{decks:[plainDeck('a','한 번만')],cards:[1,2,3].map(n=>({...plainCard('c'+n,'a','Q'+n),back:'A'+n}))});await navTo(page,'home');await page.locator(DECK+' .deck-total').click();
 const B=DECK+' .study-what[data-mode="continue"]';await expect(page.locator(B)).toContainText('3장');await page.locator(DECK+' .study-go').evaluate(g=>{g.querySelector('.study-what[data-mode="continue"]').click();g.querySelector('.study-how [data-as=""]')?.click()});
 await expect(page.locator('.active-study')).toBeVisible();await page.locator('[data-action="study-submit"]').first().click();await expect(page.locator('.active-study .answer,.active-study .img-answer,.active-study .flash-answer').first()).toBeVisible();await page.keyboard.press('KeyR');await expect(page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question')).toContainText('Q2');await page.waitForTimeout(400); /* the card has slid in: 홈 waits for no half-moved card */
 const first=await page.evaluate(async b=>{document.querySelector('[data-nav="home"]').click();for(let i=0;i<120&&!document.querySelector(b);i++)await new Promise(requestAnimationFrame);const e=window.__b=document.querySelector(b);return e.textContent},B);
 await page.waitForTimeout(1200);expect(await page.evaluate(()=>window.__b.isConnected)).toBe(true);await page.reload();await expect(page.locator(B)).toHaveText(first);expect(first).toMatch(/[12]장/);
 /* 돌아가기 on the study screen the same way */ await page.locator(DECK+' .study-go').evaluate(g=>{g.querySelector('.study-what[data-mode="continue"]').click();g.querySelector('.study-how [data-as=""]')?.click()});await expect(page.locator('.active-study')).toBeVisible();await page.keyboard.press('KeyW');await page.keyboard.press('KeyR');await page.waitForTimeout(400);
 const out=await page.evaluate(async b=>{document.querySelector('[data-action="study-exit"]').click();for(let i=0;i<120&&!document.querySelector(b);i++)await new Promise(requestAnimationFrame);const e=window.__b=document.querySelector(b);return e.textContent},B);
 await page.waitForTimeout(1200);expect(await page.evaluate(()=>window.__b.isConnected)).toBe(true);await page.reload();await expect(page.locator(B)).toHaveText(out)
});

test('선택 looks the same on the deck list and in deck editing; the 주관식 모드 tag is a plain label, readable under the mouse; 학습/시험 모드 say how they grade',async({page})=>{
 const cards=[1,2,3].map(n=>({id:'c'+n,deckId:'a',type:'text',front:'Q'+n,back:'A'+n})).concat([{id:'m',deckId:'a',type:'mcq',front:'M',options:['x','y'],correctIndex:0}]);
 const state={schema:2,folders:[],decks:[{id:'a',name:'Same select',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}],cards,ratings:{},events:[],trash:[],media:{},settings:{layout:'list'}};
 await open(page);await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'s.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await navTo(page,'home');
 const toggle=page.locator('#main .select-toggle'),look=()=>page.locator('.selectionbar .sel-ib').first().evaluate(e=>{const c=getComputedStyle(e);return [c.width,c.height,c.borderRadius].join()});
 await expect(toggle).toHaveText('선택');await toggle.click();await expect(toggle).toHaveAttribute('aria-expanded','true');await expect(toggle).toHaveText('선택');const homeLook=await look();
 await toggle.click();await expect(page.locator('.selectionbar')).toHaveCount(0);
 await page.locator('.decktile [data-action="open-deck"]').evaluate(e=>e.click());await expect(page.locator('#workName')).toBeVisible();
 await openInfo(page);await expect(page.locator('.grading-segment')).toContainText('개별 채점');await expect(page.locator('.grading-segment')).toContainText('일괄 채점');
 await toggle.click();const bar=a=>page.locator('.selectionbar [data-action="'+a+'"]'),first=page.locator('.work-target .card-prompt-preview').first();
 expect(await look()).toBe(homeLook);await expect(bar('bulk-delete')).toBeDisabled();
 await bar('select-all').click();await expect(page.locator('.selectionbar strong')).toHaveText('4개 선택');await bar('select-all').click();await expect(page.locator('.selectionbar strong')).toHaveText('0개 선택');
 await page.locator('.work-target input[data-select]').nth(2).click();await bar('work-top').click();await expect(first).toContainText('Q3');await bar('work-bottom').click();await expect(first).toContainText('Q1');
 await bar('share-selected').click();await expect(page.locator('[data-export="pdf"]')).toBeVisible();const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('[data-export="json"]').click()]);expect(dl.suggestedFilename()).toContain('카드 1장');
 await bar('select-mode').click();await expect(page.locator('.selectionbar')).toHaveCount(0);
 await open(page);await page.locator(DECK+' .deck-total').click();await go(page.locator(DECK+' .study-what[data-mode="continue"]'),'text');
 const tag=page.locator('.study-mode-tag');await expect(tag).toContainText('주관식 모드');await tag.hover();await page.waitForTimeout(250);
 const lum=await tag.evaluate(e=>{const l=v=>{const [r,g,b]=v.match(/[\d.]+/g).map(Number);return .3*r+.59*g+.11*b},c=getComputedStyle(e);return Math.abs(l(c.color)-l(c.backgroundColor))});expect(lum).toBeGreaterThan(120);
 expect(await tag.evaluate(e=>e.tagName+e.querySelectorAll('button,[data-action]').length)).toBe('SPAN0');await tag.click();await expect(tag).toHaveText(/^주관식 모드/);await expect(page.locator('.active-study .choice')).toHaveCount(0); // no ✕ any more: the form stays for the whole run
});

test('home rows: folder and deck columns line up; Enter opens a closed deck row, an empty deck offers 카드 추가, a finished one starts over (2026-12-23)',async({page})=>{
 await open(page);const c=(id,deckId)=>({id,deckId,type:'basic',front:'Q '+id,back:'A'});
 const state={schema:2,trash:[],folders:[{id:'f',name:'Row F',parentId:null,color:'#7894D8'}],decks:[{id:'in',name:'Inside',folderId:'f',color:'none'},{id:'a',name:'Row A',folderId:null,color:'none'},{id:'b',name:'Row B',folderId:null,color:'#FFCA47',description:'desc'},{id:'e',name:'Row E',folderId:null,color:'none'}],cards:[c('i1','in'),c('a1','a'),c('b1','b')],ratings:{b1:'known'},events:[],media:{},settings:{layout:'list'}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await navTo(page,'home');
 for(const width of [1440,1280,1000]){await page.setViewportSize({width,height:800});await expect.poll(()=>page.evaluate(()=>new Set([...document.querySelectorAll('.foldertile,.decktile')].filter(t=>t.dataset.itemId!=='e').map(t=>['.compact-progress','.row-side [data-action="star"]','.tile-more'].map(q=>{const r=t.querySelector(q).getBoundingClientRect();return Math.round(r.x)+':'+Math.round(r.width)}).join())).size)).toBe(1)}
 const row=id=>page.locator('.decktile[data-item-id="'+id+'"]');
 await row('a').locator('h3').focus();await page.keyboard.press('Enter');await expect(row('a')).toHaveClass(/study-open/);await expect(row('a').locator('h3')).not.toHaveAttribute('contenteditable',/./);await page.keyboard.press('Enter');await expect(row('a').locator('h3')).toHaveAttribute('contenteditable',/./);await page.keyboard.press('Escape');
 await row('b').locator('.compact-progress').click();await expect(row('b').locator('.deck-total')).toHaveClass(/is-done/);await expect(row('b').locator('.study-main')).toBeDisabled();await expect(row('b').locator('.study-drawer .study-what[data-mode="restart"]')).toBeEnabled();
 await row('e').locator('h3').click();await expect(row('e').locator('.no-cards')).toHaveText('카드 없음');await expect(row('e').locator('.study-drawer button:not(.study-opts button)')).toHaveText(['+ 카드 추가']);await row('e').locator('[data-action="add-cards"]').click();await expect(page.locator('#workName')).toHaveValue('Row E');
});
const seedState=async(page,extra)=>{const state={schema:2,folders:[],decks:[],cards:[],ratings:{},events:[],trash:[],media:{},settings:{sort:'manual',layout:'list',theme:'system'},...extra};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await navTo(page,'home')};
const plainDeck=(id,name,o={})=>({id,name,folderId:null,color:'none',description:'',...o}),plainCard=(id,deckId,front)=>({id,deckId,type:'text',front,back:'답',frontMedia:[],backMedia:[]});
test('search: a filter drops hidden rows from the selection, so 삭제 only takes what is on screen',async({page})=>{
 await open(page);await seedState(page,{folders:[{id:'f',name:'수색 폴더',parentId:null,color:'none'}],decks:[plainDeck('d','수색 덱',{color:'#FFCA47'})],cards:[plainCard('c1','d','수색 하나'),plainCard('c2','d','수색 둘')]});
 await page.locator('#globalSearch').fill('수색');await expect(page.locator('.resultrow')).toHaveCount(4);await expect(page.locator('#colorFilter option')).toHaveText(['모든 색상','색상 없음','노랑']);
 await page.locator('#main .select-toggle').click();await page.locator('[data-action="select-all"]').click();await expect(page.locator('.selectionbar strong')).toHaveText('4개 선택');
 await page.locator('#kindFilter').selectOption('folder');await expect(page.locator('.resultrow')).toHaveCount(1);await expect(page.locator('.selectionbar strong')).toHaveText('1개 선택');
 await page.locator('[data-action="bulk-delete"]').click();await page.locator('#modalOK').click();await expect(page.locator('.resultrow')).toHaveCount(0);await page.locator('#kindFilter').selectOption('all');await expect(page.locator('.resultrow')).toHaveCount(3);
});
test('이름순 and ☆ on a deck can be undone; the empty library offers both ways to make a deck',async({page})=>{
 await open(page);await expect(page.locator('.library-start button')).toHaveText(['AI로 만들기','직접 만들기']);await expect(page.locator('.sort-tools,.layout-switch,.library-toolbar .select-toggle')).toHaveCount(0);
 await seedState(page,{decks:[plainDeck('z','Zulu'),plainDeck('a','Alpha')],cards:[plainCard('c1','z','Q1'),plainCard('c2','z','Q2')]});const names=page.locator('.decktile h3');
 await page.locator('[data-action="sort-library"][data-value="name"]').click();await expect(names).toHaveText(['Alpha','Zulu']);await expect(page.locator('#toast')).toContainText('이름순으로 정렬했어요');await page.locator('#toast button').click();await expect(names).toHaveText(['Zulu','Alpha']);
 await page.locator('.decktile').filter({hasText:'Zulu'}).locator('.row-side [data-action="star"]').click();await expect(page.locator('#toast')).toContainText('카드 2장을 즐겨찾기에 넣었어요');await expect(page.locator('[data-nav="favorites"] small')).toHaveText('2');
 await page.locator('#toast button').click();await expect(page.locator('.decktile .row-side .star-on')).toHaveCount(0);
});
test('keyboard focus: Esc gives it back to the 三, the card list and the tutorial window keep Tab inside, Enter works the focused button (2026-12-23)',async({page})=>{
 await open(page);await seedState(page,{decks:[plainDeck('d','포커스 덱')],cards:[plainCard('c1','d','하나'),plainCard('c2','d','둘')]});await navTo(page,'home');
 const more=page.locator('.decktile .tile-more');await more.focus();await page.keyboard.press('Enter');await expect(page.locator('.decktile.more-open')).toHaveCount(1);
 await page.locator('.decktile [data-action="delete"]').focus();await page.keyboard.press('Enter');await expect(page.locator('#modal[open]')).toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('#modal[open]')).toHaveCount(0);await expect(more).toBeFocused();
 await page.locator('#guide').focus();await page.keyboard.press('Enter');await expect(page.locator('#tour [data-tour="start"]')).toBeFocused();await expect(page.locator('header')).toHaveJSProperty('inert',true);
 await page.keyboard.press('Escape');await expect(page.locator('#tour')).toHaveCount(0);await expect(page.locator('#guide')).toBeFocused();await expect(page.locator('body>[inert]')).toHaveCount(0);
 await page.keyboard.press('Enter');await expect(page.locator('#tour [data-tour="start"]')).toBeFocused();await page.locator('#tour [data-tour="guide"]').focus();await page.keyboard.press('Enter');await expect(page.locator('#modalTitle')).toContainText('사용설명서');await page.keyboard.press('Escape');await expect(page.locator('#guide')).toBeFocused();
 await page.locator('.decktile').click();await go(page.locator('.decktile [data-action="study"][data-mode="continue"]'));await page.locator('[data-action="study-jump-open"]').click();await expect(page.locator('#jumpSearch')).toBeFocused();
 await page.keyboard.press('Shift+Tab');await expect(page.locator('.jump-item').last()).toBeFocused();await page.keyboard.press('Tab');await expect(page.locator('#jumpSearch')).toBeFocused();
});
test('trash: restoring in any ticking order puts a card back in its deck, purged rows leave the selection, a lost folder is said',async({page})=>{
 await open(page);const c1=plainCard('c1','d','카드 하나'),d=plainDeck('d','덱 하나',{folderId:'gone'}),entry=(id,o)=>({id,deletedAt:Date.now(),selection:[],folders:[],decks:[],cards:[],ratings:{},events:[],...o});
 const trash=[entry('t2',{decks:[{item:d,index:0}]}),entry('t1',{cards:[{item:c1,index:0,after:'',pos:1}]}),entry('t0',{decks:[{item:plainDeck('x','버릴 덱'),index:0}]}),entry('t3',{decks:[{item:plainDeck('y','떠돌이',{folderId:'gone'}),index:0}]})];
 await seedState(page,{decks:[plainDeck('k','남은 덱')],trash});await navTo(page,'trash');const box=id=>page.locator('[data-trash-check="'+id+'"]');await page.locator('#main .select-toggle').click();await expect(page.locator('.trash-bar button:disabled')).toHaveCount(2);
 await page.locator('[data-action="restore"][data-id="t3"]').click();await expect(page.locator('#toast')).toContainText('원래 폴더가 없어 홈에 복구했어요');
 await box('t0').check();await box('t1').check();await box('t2').check();await page.locator('[data-action="purge"][data-id="t0"]').click();await page.locator('#modalOK').click();await expect(page.locator('.trash-bar strong')).toHaveText('2개 선택');
 await page.locator('[data-action="trash-restore-selected"]').click();await expect(page.locator('#main .empty')).toBeVisible();await navTo(page,'home');await expect(page.locator('.decktile h3').filter({hasText:'복구된 카드'})).toHaveCount(0);await expect(page.locator('.decktile').filter({hasText:'덱 하나'})).toContainText('0 / 1');
});
test('백업 복원: a broken file is refused in Korean, the window says what changes to what, and 실행 취소 brings the library back (2026-12-23)',async({page})=>{
 await open(page);await make(page,'deck','Keep me');await startEditor(page);await page.locator('#frontEditor').fill('QK');await page.locator('#backEditor').fill('AK');await save(page);await finishDeck(page);
 await navTo(page,'settings');const pick=(text)=>page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(text)}),toast=page.locator('#toast');
 for(const bad of ['{"a":','{}','[]']){await pick(bad);await expect(toast).toContainText('백업 파일을 읽을 수 없어요');await expect(page.locator('#modal')).not.toBeVisible();await toast.click();await expect(toast).toBeHidden()}
 await pick('{"cards":[]}');await expect(page.locator('#modalBody')).toContainText('덱 1개 · 카드 1장');await expect(page.locator('#modalBody')).toContainText('덱 0개 · 카드 0장');await expect(page.locator('#modalBody strong')).toContainText('백업 파일에 카드가 없어요');
 const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#modalDiscard').click()]);expect(file.suggestedFilename()).toContain('backup');await expect(page.locator('#modal')).toBeVisible();
 await page.locator('#modalOK').click();await expect(page.locator('.decktile')).toHaveCount(0);await toast.getByRole('button',{name:'실행 취소'}).click();await expect(page.locator('.decktile')).toContainText('Keep me');
 await page.reload();await expect(page.locator('.decktile')).toContainText('Keep me');
});
test('a message never covers the study buttons; an icon button names itself at once (2026-12-23)',async({page})=>{
 await open(page);await make(page,'deck','Toast');for(const n of [1,2]){await startEditor(page);await page.locator('#frontEditor').fill('Q'+n);await page.locator('#backEditor').fill('A'+n);await save(page)}await finishDeck(page);
 await page.locator('#guide').hover();await expect(page.locator('.float-tip')).toContainText('튜토리얼');
 for(const size of [{width:1280,height:800},{width:390,height:844}]){await page.setViewportSize(size);const sg=page.locator('.decktile .study-go').first();await sg.locator('.study-what[data-mode="continue"]').evaluate(e=>e.click());await sg.locator('.study-how [data-as=""]').evaluate(e=>e.click());await expect(page.locator('.study-dock')).toBeVisible();
  await page.locator('[data-pref="random"]').first().evaluate(e=>e.click());await expect(page.locator('#toast')).toBeVisible();await page.waitForTimeout(400);
  expect(await page.evaluate(()=>document.querySelector('.study-dock').getBoundingClientRect().top-document.querySelector('#toast').getBoundingClientRect().bottom)).toBeGreaterThan(0);
  await navTo(page,'home')}
});
test('search: a card or deck opened from the results comes back to them (words, filter, scroll); the menu goes home; select mode picks by the row',async({page})=>{
 await open(page);await seedState(page,{decks:[plainDeck('d','수색 덱')],cards:Array.from({length:30},(_,i)=>plainCard('c'+i,'d','수색 문제 '+i))});const q=page.locator('#globalSearch'),rows=page.locator('.resultrow');
 await q.fill('문제 수색');await expect(rows).toHaveCount(30);await page.locator('#ratingFilter').selectOption('fresh');await page.evaluate(()=>scrollTo(0,500));const y=await page.evaluate(()=>scrollY);expect(y).toBeGreaterThan(300);
 await rows.nth(9).locator('.result-open').click();await expect(page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question')).toContainText('수색 문제 9');await page.locator('[data-action="study-submit"]').click();await page.locator('.active-study [data-action="study-exit"]').click();
 await expect(page.locator('.search-head h1')).toBeVisible();await expect(q).toHaveValue('문제 수색');await expect(page.locator('#ratingFilter')).toHaveValue('fresh');expect(Math.abs(await page.evaluate(()=>scrollY)-y)).toBeLessThan(120);
 await page.locator('#ratingFilter').selectOption('');await q.fill('수색');await page.locator('.result-deck .result-open').click();await expect(page.locator('#workName')).toBeVisible();await page.locator('[data-action="home"]').first().click();await expect(page.locator('.search-head h1')).toBeVisible();await expect(q).toHaveValue('수색');
 await page.locator('.result-deck .result-open').click();await expect(page.locator('#workName')).toBeVisible();await navTo(page,'home');await expect(page.locator('.decktile:not([data-recent])')).toHaveCount(1);await expect(q).toHaveValue('');
 await q.fill('수색');await page.locator('#main .select-toggle').click();await rows.nth(2).locator('.result-open').click();await expect(page.locator('.selectionbar strong')).toHaveText('1개 선택');await expect(page.locator('.search-head h1')).toBeVisible();
 await rows.nth(2).locator('[data-action="star"]').click();await expect(rows.nth(2).locator('.star-on')).toHaveCount(1);await expect(page.locator('.selectionbar strong')).toHaveText('1개 선택');await rows.nth(2).locator('.result-open').click();await expect(page.locator('.selectionbar strong')).toHaveText('0개 선택');
});
test('이동 leaves out the deck the cards are in and can be undone; a double press copies once; undoing a reset brings back the 이어서 학습 place',async({page})=>{
 const session={ids:['c1','c2','c3'],i:1,furthest:1,results:{},visited:['c1'],attempts:{},mode:'continue',deckId:'a',random:false,elapsedMs:0,complete:false};
 await open(page);await seedState(page,{decks:[plainDeck('a','Alpha'),plainDeck('b','Beta'),plainDeck('g','Gamma')],cards:[plainCard('c1','a','수색 하나'),plainCard('c2','a','둘'),plainCard('c3','a','셋')],ratings:{c1:'known'},settings:{sort:'manual',layout:'list',theme:'system',sessions:{a:session}}});
 const saved=()=>page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const g=r.result.transaction('data').objectStore('data').get('v2:guest');g.onsuccess=()=>{r.result.close();ok(g.result)}}}));
 await page.locator('#globalSearch').fill('수색');await page.locator('#main .select-toggle').click();await page.locator('.resultrow .result-open').click();await page.locator('[data-action="bulk-move"]').click();
 await expect(page.locator('#target option')).toHaveText(['덱을 고르세요','Beta','Gamma']);await expect(page.locator('#modalOK')).toBeDisabled();await page.locator('#target').selectOption({label:'Beta'});await page.locator('#modalOK').click();
 await expect(page.locator('#toast')).toContainText('카드 1장을 ‘Beta’ 덱으로 옮겼어요.');expect((await saved()).cards.find(c=>c.id==='c1').deckId).toBe('b');await page.locator('#toast button').click();await expect.poll(async()=>(await saved()).cards.find(c=>c.id==='c1').deckId).toBe('a');
 await navTo(page,'home');const alpha=page.locator('.decktile[data-item-id="a"]');await alpha.locator('[data-action="reset"]').evaluate(e=>e.click());await page.locator('#modalOK').click();await expect(page.locator('#toast')).toContainText('초기화');expect((await saved()).settings.sessions?.a).toBeUndefined();
 await page.locator('#toast button').click();await expect.poll(async()=>(await saved()).settings.sessions?.a?.i).toBe(1);expect((await saved()).ratings.c1).toBe('known');
 await alpha.locator('[data-action="duplicate"]').evaluate(e=>{e.click();setTimeout(()=>document.querySelector('.decktile[data-item-id="a"] [data-action="duplicate"]').click(),120)});await expect(page.locator('.decktile')).toHaveCount(4);await page.waitForTimeout(500);await expect(page.locator('.decktile')).toHaveCount(4);
});
test('a full device: the message is in Korean and studying still opens; a folder name being edited stays open while the page scrolls',async({page})=>{
 await page.setViewportSize({width:1000,height:420});await open(page);await seedState(page,{folders:[{id:'f',name:'Folder',parentId:null,color:'none'}],decks:Array.from({length:12},(_,i)=>plainDeck('d'+i,'Deck '+i)),cards:[plainCard('c1','d0','Q1')]});
 await page.locator('.foldertile [data-action="edit-item"]').evaluate(e=>e.click());const field=page.locator('.folder-rename');await expect(field).toBeFocused();const top=(await field.boundingBox()).y;await page.evaluate(()=>scrollBy(0,40));await page.waitForTimeout(200);await expect(field).toBeFocused();expect(Math.abs(top-40-(await field.boundingBox()).y)).toBeLessThan(2);await field.fill('Renamed');await page.keyboard.press('Enter');await expect(page.locator('.foldertile h3')).toHaveText('Renamed');
 await page.evaluate(()=>{IDBObjectStore.prototype.put=function(){throw new DOMException('The current transaction exceeded its quota limitations.','QuotaExceededError')}});
 await page.locator('.decktile[data-item-id="d0"] [data-action="study"]').first().evaluate(e=>e.click());await expect(page.locator('.active-study')).toBeVisible();await expect(page.locator('#toast')).toContainText('기기 저장 공간이 꽉 차서');
});
test('study fit: the question keeps its place and text size when an MCQ is graded or a 주관식 answer is shown; labs are counted, a long answer card can be read to the end, no page scroll (2026-12-23)',async({page})=>{
 test.setTimeout(120000);await open(page);
 const labs='Na 138 mmol/L\nK 5.9 mmol/L\nBUN 42 mg/dL\nCr 3.1 mg/dL\nCa 7.8 mg/dL\nP 6.2 mg/dL',opts=['속엉덩정맥','전립샘정맥얼기','위곧창자정맥','음부정맥','바깥엉덩정맥'];
 const cards=[{type:'mcq',front:'55세 남자가 배뇨 곤란으로 왔다. 척추로 전이를 일으키는 경로로 가장 알맞은 것은?',options:opts,correctIndex:1,labs,optionNotes:opts.map(()=>'짧은 해설이다.'),explanation:'전립샘암의 척추 전이는 정맥얼기를 통한다.'},{type:'text',front:'골반 저 구조의 이름은?',back:'항문올림근'},{type:'text',front:'긴 문제이다. '.repeat(40),back:'긴 정답이다. '.repeat(70)}].map((c,i)=>({id:'c'+i,deckId:'a',note:'',...c}));
 const state={schema:2,folders:[],decks:[{id:'a',name:'골반',folderId:null,color:'none',studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}],cards,ratings:{},events:[],trash:[],media:{},settings:{layout:'grid'}};
 await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await navTo(page,'home');
 await page.setViewportSize({width:1440,height:900});await go(page.locator('[data-action="study"][data-mode="continue"]').first());const q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question');await expect(q).toBeVisible();
 const at=()=>page.evaluate(()=>{const q=document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question'),p=q.querySelector('.prompt:not(.img-answer),.sq-q'),c=q.querySelector('.choice');return{y:p.getBoundingClientRect().y,fs:parseFloat(getComputedStyle(p).fontSize),c:c?c.getBoundingClientRect().y:0,over:q.scrollHeight-q.clientHeight,page:document.documentElement.scrollHeight-innerHeight}});
 const click=a=>page.locator('.active-study '+a).first().evaluate(b=>b.click());
 for(const [w,h] of [[1440,900],[390,844]]){await page.setViewportSize({width:w,height:h});await page.waitForTimeout(700);const a=await at();expect(a.over,w+' before').toBeLessThan(3);await click('.choice');await page.waitForTimeout(900);const b=await at();
  expect(Math.abs(a.y-b.y),w+' question').toBeLessThan(2);expect(Math.abs(a.c-b.c),w+' first choice').toBeLessThan(2);expect(Math.abs(a.fs-b.fs),w+' size').toBeLessThan(.6);expect(b.page).toBeLessThan(2);await click('[data-action="study-retry-card"]');await page.waitForTimeout(700)}
 await page.setViewportSize({width:1280,height:650});await page.waitForTimeout(700) /* the phone's arrow is taken away by the redraw: a click right at that moment went nowhere (flaky until 2026-12-25) */;await click('[data-action="study-skip"],.active-study [data-action="study-next"]');await page.waitForTimeout(800);
 const s0=await at();await click('[data-action="study-submit"]');await page.waitForTimeout(900);expect(Math.abs((await at()).fs-s0.fs)).toBeLessThan(.6);
 await click('[data-action="study-skip"],.active-study [data-action="study-next"]');await page.waitForTimeout(800);await click('[data-action="study-submit"]');await page.waitForTimeout(900);
 await q.hover();await page.mouse.wheel(0,3000);await page.waitForTimeout(300);
 const end=await page.evaluate(()=>{const q=document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question');return q.querySelector('.img-answer').getBoundingClientRect().bottom-q.getBoundingClientRect().bottom});expect(end).toBeLessThan(1);
});

test('deck editor head and search: 저장됨 until something changed, 덱 정보 folds, the top search only filters this deck, the save button stays on screen on phones (2026-12-23)',async({page})=>{
 await open(page);await make(page,'deck','Head');await expect(page.locator('.work-empty h2')).toHaveText('카드를 넣어 볼까요?');await expect(page.locator('.unified-tools [data-action="select-mode"],.unified-tools [data-action="work-export"]')).toHaveCount(0);
 await page.locator('.work-empty [data-value="attach-file"]').click();await expect(page.locator('#attachPanel')).toBeVisible();await attachJSON(page,'a.json',Array.from({length:30},(_,i)=>({front:(i%10?'Q':'Nerve ')+i,back:'A'+i})));await expect(page.locator('.cardrow')).toHaveCount(30);
 await expect(page.locator('[data-action="work-commit"]')).toHaveText('덱 만들기');await finishDeck(page);await press(page.locator('.decktile [data-action="open-deck"]'));
 const save=page.locator('[data-action="work-commit"]'),search=page.locator('#globalSearch'),shown=page.locator('.cardrow:visible');await expect(save).toHaveText('저장됨');await expect(save).toBeDisabled();await expect(page.locator('#workDescription')).toHaveCount(0);await expect(page.locator('.work-info')).toContainText('홈');
 for(const h of await page.locator('.cardrow').evaluateAll(l=>l.map(r=>r.offsetHeight)))expect(h).toBeLessThanOrEqual(46);
 await openInfo(page);await page.locator('#workDescription').fill('d');await expect(save).toHaveText('변경사항 저장');await expect(save).toBeEnabled();await page.locator('#workDescription').fill('');await expect(save).toHaveText('저장됨');
 await expect(search).toHaveAttribute('placeholder','이 덱에서 카드 찾기');await page.locator('#workName').fill('Head 2');await search.fill('nerve');await expect(page.locator('dialog[open]')).toHaveCount(0);await expect(shown).toHaveCount(3);await expect(page.locator('.work-card-heading')).toContainText('30장 중 3장');await expect(shown.first().locator('.grip')).toHaveCSS('pointer-events','none');
 await page.locator('.unified-tools [data-action="select-mode"]').click();await page.locator('.selectionbar [data-action="select-all"]').click();await expect(page.locator('.selectionbar strong')).toHaveText('3개 선택');await search.fill('nerve 1');await expect(page.locator('.selectionbar strong')).toHaveText('1개 선택');await search.fill('zzz');await expect(page.locator('.work-nomatch')).toBeVisible();await page.locator('#clearSearch').click();await expect(shown).toHaveCount(30);await page.locator('.selectionbar [data-action="select-mode"]').click();
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await expect(save).toBeInViewport();expect(await page.locator('.unified-tools').evaluate(e=>e.getBoundingClientRect().bottom)).toBeLessThanOrEqual(844*.2);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await search.fill('nerve');await page.locator('.workshop-head [data-action="home"]').click();await page.locator('#modalDiscard').click();await expect(page.locator('.home-heading h1')).toBeVisible();await expect(search).toHaveValue('');await expect(search).toHaveAttribute('placeholder','폴더, 덱, 카드 검색')
});
test('search: ▶ 학습 studies only the cards found, or only the ticked ones, and comes back to the results from the card and from the last screen (2026-12-23)',async({page})=>{
 await open(page);await seedState(page,{decks:[plainDeck('d','수색 덱'),plainDeck('e','다른 덱')],cards:[plainCard('c1','d','수색 하나'),plainCard('x','d','딴 문제'),plainCard('c2','e','수색 둘'),plainCard('c3','e','수색 셋')]});
 const q=page.locator('#globalSearch'),go=page.locator('.search-study'),card=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question'),rows=page.locator('.resultrow');
 await q.fill('다른');await expect(rows).toHaveCount(1);await expect(go).toHaveCount(0);await q.fill('수색');await expect(rows).toHaveCount(4);await expect(go).toHaveText('▶ 학습 3장');await go.click();
 await expect(card).toContainText('수색 하나');await expect(page.locator('.active-study .study-deck-name')).toHaveText('검색 결과');await page.locator('.active-study [data-action="study-exit"]').click();await expect(q).toHaveValue('수색');await expect(rows).toHaveCount(4);
 await page.locator('.search-head .select-toggle').click();await rows.filter({hasText:'수색 셋'}).locator('.result-open').click();await expect(go).toHaveText('▶ 학습 1장');await go.click();await expect(card).toContainText('수색 셋');
 await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').first().click();await expect(page.locator('.summary-view')).toContainText('검색 결과 학습');
 await page.locator('.summary-view [data-action="study-exit"]').click();await expect(page.locator('.search-head h1')).toBeVisible();await expect(q).toHaveValue('수색');await expect(go).toHaveText('▶ 학습 3장');
});
test('every list page has its title in the same place and the same buttons beside it (2026-12-23)',async({page})=>{
 await open(page);await seedState(page,{decks:[plainDeck('d','덱 하나')],cards:[{...plainCard('c1','d','가'),star:true},plainCard('c2','d','나')]});
 const look=()=>page.evaluate(()=>{const h=document.querySelector('#main h1').getBoundingClientRect(),b=document.querySelector('#main .select-toggle'),c=b&&getComputedStyle(b),r=document.querySelector('.resultrow');return{h:[h.left,Math.round(h.top*10)/10,Math.round(h.height*10)/10],b:b&&[Math.round(b.getBoundingClientRect().height),c.fontSize,c.borderRadius],star:r&&Math.round(r.querySelector('[data-action="star"]').getBoundingClientRect().left),header:Math.round(document.querySelector('header').getBoundingClientRect().height)}});
 for(const [width,height] of [[1280,800],[390,844]]){
  await page.setViewportSize({width,height});await navTo(page,'home');await expect(page.locator('.home-heading')).toBeVisible();await page.waitForTimeout(300);const home=await look();
  const at=async()=>{await page.waitForTimeout(400);const v=await look();expect(v.h).toEqual(home.h);expect(v.header).toBe(home.header);if(v.b)expect(v.b).toEqual(home.b);return v};
  for(const r of ['shared','trash','settings']){await navTo(page,r);await at()}
  await navTo(page,'favorites');const fav=await at();await page.locator('#globalSearch').fill('가');await expect(page.locator('.search-results .resultrow')).toHaveCount(1);expect((await at()).star).toBe(fav.star);await page.locator('#clearSearch').click();
 }
});
test('home keeps the same parts in the same place: folder 학습 buttons in list rows, and icons · bar · first button of the boxes in one row (2026-12-23)',async({page})=>{
 await open(page);await page.setViewportSize({width:1440,height:900});
 await seedState(page,{folders:[{id:'fa',name:'많은 폴더',parentId:null,color:'none'},{id:'fb',name:'적은 폴더',parentId:null,color:'none'}],
  decks:[plainDeck('da','A',{folderId:'fa'}),plainDeck('db','B',{folderId:'fb'}),plainDeck('d1','설명 있는 덱',{description:'설명 한 줄'}),plainDeck('d2','설명 없는 덱'),plainDeck('d3','빈 덱')],
  cards:[...Array.from({length:12},(_,i)=>plainCard('a'+i,'da','문제 '+i)),plainCard('b0','db','하나'),plainCard('x1','d1','가'),plainCard('x2','d2','나')]});
 await navTo(page,'home');await expect(page.locator('.foldergrid.library-list .foldertile')).toHaveCount(2);
 /* list rows: ▶ 폴더 전체 학습 12장 and … 1장 begin and end at the same x (the count's digits no longer move the button) */
 const edges=sel=>page.locator(sel).evaluateAll(a=>a.map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.right)]}));
 const study=await edges('.foldergrid.library-list .foldertile .folder-study'),missed=await edges('.foldergrid.library-list .foldertile .folder-missed');
 expect(study).toHaveLength(2);expect(study[0]).toEqual(study[1]);expect(missed[0]).toEqual(missed[1]);
 /* boxes: a description in one box must not push its icons and bar below its neighbours'; an empty deck keeps the AI slot, so ☆ stays in its column */
 await page.locator('[data-action="layout"][data-value="grid"]').click();await expect(page.locator('.deckgrid:not(.library-list) .decktile')).toHaveCount(3);
 await page.waitForFunction(()=>!document.getAnimations().some(a=>a.playState==='running'&&a.effect?.target?.closest?.('#main')));await page.waitForTimeout(150); /* boxes glide in from the list */
 const box=await page.locator('.deckgrid .decktile').evaluateAll(a=>a.map(t=>{const r=t.getBoundingClientRect(),y=s=>Math.round(t.querySelector(s).getBoundingClientRect().top-r.top);return{top:Math.round(r.top),height:Math.round(r.height),star:y('[data-action="star"]'),starX:Math.round(t.querySelector('[data-action="star"]').getBoundingClientRect().left-r.left),bar:y('.progress-track,.no-cards'),button:y('.studybuttons>*')}}));
 for(const k of ['top','height','star','starX','bar','button'])expect([k,...new Set(box.map(b=>b[k]))]).toHaveLength(2);
 /* and the counts on the box buttons take the widest count's room, so the centred labels (▶ 폴더 전체 학습 …) begin at the same x in every box */
 const counts=await page.locator('.foldergrid:not(.library-list) .folder-study small').evaluateAll(a=>a.map(e=>Math.round(e.getBoundingClientRect().width)));expect(counts).toHaveLength(2);expect(counts[0]).toBe(counts[1]);
});
test('search: Enter in the empty field opens the filters alone; nothing is listed until one is picked (2026-12-23)',async({page})=>{
 await open(page);await seedState(page,{decks:[plainDeck('d','덱 하나'),plainDeck('e','덱 둘')],cards:[plainCard('c1','d','가'),plainCard('c2','d','나'),plainCard('c3','e','다')],ratings:{c1:'missed',c3:'missed'}});
 const q=page.locator('#globalSearch'),rows=page.locator('.resultrow');await q.click();await q.press('Enter');await expect(page.locator('.search-results')).toHaveText('필터를 고르면 모아 볼 수 있어요');await expect(rows).toHaveCount(0);await expect(page.locator('.search-study')).toHaveCount(0);
 await page.locator('#ratingFilter').selectOption('missed');await expect(rows).toHaveCount(2);await page.locator('.search-study').click();await expect(page.locator('.active-study')).toBeVisible();await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').first().click();
 await expect(page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question')).toContainText('다');await page.locator('.active-study [data-action="study-exit"]').click();await expect(rows).toHaveCount(1);await expect(q).toHaveValue('');
 await page.locator('#clearSearch').click();await expect(page.locator('.decktile:not([data-recent])')).toHaveCount(2);
});
test('search: long results are drawn 60 at a time while scrolling; the count, 전체 선택 and ▶ 학습 go by all of them (2026-12-23)',async({page})=>{
 await open(page);await seedState(page,{decks:[plainDeck('d','덱')],cards:Array.from({length:200},(_,i)=>plainCard('c'+i,'d','수색 '+i))});const rows=page.locator('.resultrow');
 await page.locator('#globalSearch').fill('수색');await expect(page.locator('.search-count')).toHaveText('200개');await expect(rows).toHaveCount(60);await expect(page.locator('.search-study')).toHaveText('▶ 학습 200장');
 await page.locator('.search-head .select-toggle').click();await page.locator('[data-action="select-all"]').click();await expect(page.locator('.selectionbar strong')).toHaveText('200개 선택');
 await expect(async()=>{await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));expect(await rows.count()).toBe(200)}).toPass();await expect(page.locator('.resultrow input:checked')).toHaveCount(200);
 expect(new Set(await page.locator('.result-text strong').allTextContents()).size).toBe(200);await page.locator('.search-head .select-toggle').evaluate(e=>e.click());await expect(rows.first().locator('input')).toHaveCount(0);await expect(rows).toHaveCount(200);
 await page.locator('.result-open').nth(150).click();await expect(page.locator('.active-study')).toBeVisible();await page.locator('.active-study [data-action="study-exit"]').click();await expect(rows).toHaveCount(200);expect(await page.evaluate(()=>scrollY)).toBeGreaterThan(3000);
});
test('최근 학습 is the home row itself: the same parts and columns, its own drawer and 三, out of 선택, and a folder there takes no drops (2026-12-23)',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:1280,height:900});await open(page);
 await seedState(page,{folders:[{id:'f',name:'최근 폴더',parentId:null,color:'none'}],decks:[plainDeck('r','루트 덱'),plainDeck('o','다른 덱'),plainDeck('g','폴더 안 덱',{folderId:'f'})],cards:[plainCard('r1','r','가'),plainCard('r2','r','나'),plainCard('o1','o','다'),plainCard('g1','g','라'),plainCard('g2','g','마')],ratings:{r1:'known'},events:[{id:'r1',rating:'known',time:Date.now()-60000,attemptId:'x'}]});
 const box=page.locator('.recent-study'),rec=box.locator('.decktile[data-recent]'),row=page.locator(DECK+'[data-item-id="r"]'),other=page.locator(DECK+'[data-item-id="o"]');
 const cols=(t,q)=>t.evaluate((e,q)=>q.map(s=>{const r=e.querySelector(s).getBoundingClientRect();return [Math.round(r.x),Math.round(r.width)]}),q),shut=async(...l)=>{for(const x of l){await expect(x).not.toHaveClass(/study-open/);await expect(x).not.toHaveClass(/more-open/)}};
 // the same row twice, name to 三, in the same columns
 await expect(rec).toHaveCount(1);await expect(rec).toHaveAttribute('data-row-key','recent:r');await expect(row).toHaveCount(1);await expect(page.locator('.recent-name,.recent-buttons,[data-action="study-recent"]')).toHaveCount(0);
 for(const t of [rec,row]){await expect(t.locator('h3')).toHaveText('루트 덱');await expect(t.locator('.deck-total')).toContainText('1 / 2');for(const q of ['.deck-total','.compact-progress','.row-side [data-action="star"]','.tile-more'])await expect(t.locator(q)).toBeVisible()}
 const parts=['h3','.compact-progress','.row-side [data-action="star"]','.tile-more'];expect(await cols(rec,parts)).toEqual(await cols(row,parts));
 // a press opens its own drawer with the ways to study; the row with the same id in the list stays shut, also when the page is drawn again
 await rec.locator('.deck-total').click();await expect(rec).toHaveClass(/study-open/);await shut(row,other);const drawer=rec.locator('.study-drawer');await expect(drawer).toBeVisible();for(const t of ['이어서 학습','처음부터 학습','오답 복습','객관식 모드'])await expect(drawer).toContainText(t);for(const a of ['deck-exam','deck-random','reset'])await expect(drawer.locator('.study-opts [data-action="'+a+'"]')).toBeVisible();await expect(drawer.locator('button')).toHaveText(await row.locator('.study-drawer button').allTextContents());
 const redraw=async()=>{await page.evaluate(()=>{for(const e of document.querySelectorAll('#main .decktile'))e.dataset.old='1'});await page.locator('[data-action="sort-library"][data-value="name"]').evaluate(e=>e.click());await expect(page.locator('#main .decktile[data-old]')).toHaveCount(0)};
 await rec.locator('.row-side [data-action="star"]').click();for(const t of [rec,row])await expect(t.locator('.row-side [data-action="star"]')).toHaveClass(/star-on/);await expect(rec).toHaveClass(/study-open/);await shut(row,other);
 await redraw();await expect(rec).toHaveClass(/study-open/);await shut(row,other);
 // the second step (기본 · 객관식 · 주관식) is this row's own too
 const step=t=>t.locator('.study-go');await rec.locator('.study-what[data-mode="restart"]').click();for(let i=0;i<2;i++){await expect(step(rec)).toHaveAttribute('data-step','restart');await expect(rec.locator('.study-how')).toBeVisible();await expect(step(row)).toHaveAttribute('data-step','');await shut(row,other);if(!i)await redraw()}
 await row.locator('.deck-total').click();await expect(row).toHaveClass(/study-open/);await shut(rec);await row.locator('.row-side [data-action="star"]').click();for(const t of [rec,row])await expect(t.locator('.row-side [data-action="star"]')).not.toHaveClass(/star-on/);await expect(row).toHaveClass(/study-open/);await shut(rec);
 await redraw();await expect(row).toHaveClass(/study-open/);await shut(rec);
 // 三 the same way
 await rec.locator('.tile-more').click();await expect(rec).toHaveClass(/more-open/);await expect(row).not.toHaveClass(/more-open/);await expect(rec.locator('.row-actions [data-action="deck-export"]')).toBeVisible();await rec.locator('.tile-more').click();await shut(rec);await row.locator('.tile-more').click();await expect(row).toHaveClass(/more-open/);await shut(rec);await row.locator('.tile-more').click();await shut(rec,row);
 // 선택: no checkbox, not counted, and it still opens
 await page.locator('#main .select-toggle').click();await expect(row.locator('input[data-select]')).toHaveCount(1);await expect(rec.locator('input[data-select]')).toHaveCount(0);await page.locator('.selectionbar [data-action="select-all"]').click();await expect(page.locator('.selectionbar strong')).toHaveText('3개 선택');
 await rec.locator('.deck-total').click();await expect(rec).toHaveClass(/study-open/);await expect(page.locator('.selectionbar strong')).toHaveText('3개 선택');await page.locator('#main .select-toggle').click();await expect(page.locator('.selectionbar')).toHaveCount(0);
 // the box layout: still a list row
 await page.locator('.layout-switch [data-value="grid"]').click();await expect(page.locator('.deckgrid:not(.library-list) .decktile')).toHaveCount(2);await expect(box.locator('.library-list > .decktile[data-recent] .compact-progress')).toBeVisible();await page.locator('.layout-switch [data-value="list"]').click();await expect(row.locator('.compact-progress')).toBeVisible();
 // a whole folder: its row, not a place to drop into, in the columns of the folder list
 await page.locator(FOLDER+' .folder-study').click();await expect(page.locator('.active-study')).toBeVisible();await page.locator('.study-heading [data-action="study-exit"]').click();
 const frec=box.locator('.foldertile[data-recent]'),frow=page.locator(FOLDER+'[data-item-id="f"]');await expect(frec.locator('h3')).toHaveText('최근 폴더');await expect(rec).toHaveCount(0);await expect(frow).toHaveAttribute('data-drop-folder','f');expect(await frec.getAttribute('data-drop-folder')).toBe(null);
 const fparts=['.folder-study','.compact-progress','.row-side [data-action="star"]','.tile-more'];await expect.poll(async()=>JSON.stringify(await cols(frec,fparts))===JSON.stringify(await cols(frow,fparts))).toBe(true);
 await frec.locator('.tile-more').click();await expect(frec).toHaveClass(/more-open/);await expect(frow).not.toHaveClass(/more-open/);expect(errors).toEqual([]);
});
test('최근 학습 says how many cards were studied today, only when there are any (2026-12-23)',async({page})=>{
 await open(page);const now=Date.now(),ev=(id,time)=>({id,rating:'known',time,attemptId:id+time}),lib=events=>({decks:[plainDeck('d','덱')],cards:[plainCard('c1','d','가'),plainCard('c2','d','나')],ratings:{c1:'known'},events}),label=page.locator('.recent-label');
 await seedState(page,lib([ev('c1',now-3*864e5)]));await expect(label).toHaveText('최근 학습 · 3일 전');
 await navTo(page,'home');await page.locator('.recent-study .deck-total').click();await go(page.locator('.recent-study .study-main'));await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').first().click();await expect(page.locator('.summary-view')).toBeVisible();await navTo(page,'home');
 await expect(label).toHaveText('최근 학습 · 방금 · 오늘 1장');await page.setViewportSize({width:390,height:844});await expect(page.locator('.recent-ago')).toBeHidden();
});
test('the screen is kept on while studying: taken on entering, let go on leaving, when the tab is hidden and after 5 idle minutes (2026-12-23)',async({page})=>{
 await page.addInitScript(()=>{const w=window.__wake={asked:0,freed:0,idle:null};const st=window.setTimeout;window.setTimeout=(f,ms,...a)=>{if(ms===300000)w.idle=f;return st(f,ms,...a)};
  Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request:async()=>{w.asked++;if(w.refuse)throw new DOMException('no','NotAllowedError');return{release:async()=>{w.freed++},addEventListener(){}}}}});
  w.hide=v=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>v});document.dispatchEvent(new Event('visibilitychange'))}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);await seedState(page,{decks:[plainDeck('d','덱')],cards:[plainCard('c1','d','가'),plainCard('c2','d','나')]});
 const n=()=>page.evaluate(()=>[__wake.asked,__wake.freed]),start=async()=>{const sg=page.locator('.decktile .study-go').first();await sg.locator('.study-main').evaluate(e=>e.click());await sg.locator('.study-how [data-as=""]').evaluate(e=>e.click())};expect(await n()).toEqual([0,0]);
 await start();await expect(page.locator('.active-study')).toBeVisible();await expect.poll(n).toEqual([1,0]);await page.keyboard.press('Shift');expect(await n()).toEqual([1,0]);
 await page.evaluate(()=>__wake.hide(true));await expect.poll(n).toEqual([1,1]);await page.evaluate(()=>__wake.hide(false));await expect.poll(n).toEqual([2,1]);
 await page.evaluate(()=>__wake.idle());await expect.poll(n).toEqual([2,2]);await page.locator('.active-study .question').first().click({position:{x:5,y:5}});await expect.poll(n).toEqual([3,2]);
 await page.locator('.active-study [data-action="study-exit"]').click();await expect.poll(n).toEqual([3,3]);await page.locator('h1').first().click();expect(await n()).toEqual([3,3]);
 await page.evaluate(()=>{__wake.refuse=true});await start();await expect(page.locator('.active-study')).toBeVisible();await expect.poll(async()=>(await n())[0]).toBeGreaterThan(3);expect((await n())[1]).toBe(3);expect(errors).toEqual([]);
});
test('PDF 문제지: 정답 맨 뒤에 prints the questions alone and every answer at the end; the window always opens on 정답 옆에 (2026-12-23)',async({page})=>{
 await open(page);await seedState(page,{decks:[plainDeck('d','Print deck')],cards:[{...plainCard('c1','d','Front one'),back:'Back one',explanation:'why one'},{...plainCard('c2','d','Front two'),back:'Back two'}]});await page.evaluate(()=>{window.__printed=0;window.print=()=>{window.__printed++}});
 const openExport=async()=>{await page.locator('.decktile [data-action="deck-export"]').first().evaluate(e=>e.click());await expect(page.locator('#modal')).toBeVisible()},seg=page.locator('[data-pdf-back]');
 await openExport();await expect(seg.nth(0)).toHaveAttribute('aria-pressed','true');await seg.nth(1).click();await expect(seg.nth(1)).toHaveAttribute('aria-pressed','true');await page.locator('[data-export="pdf"]').click();await expect.poll(()=>page.evaluate(()=>window.__printed)).toBe(1);
 const pages=page.locator('#printArea .pq-deck');await expect(pages).toHaveCount(2);await expect(pages.nth(0)).toContainText('Front two');await expect(pages.nth(0)).not.toContainText('Back');await expect(pages.nth(0)).not.toContainText('why');await expect(pages.nth(1)).toContainText('Back one');await expect(pages.nth(1).locator('.pq-no')).toHaveText(['1.','2.']);
 await page.evaluate(()=>dispatchEvent(new Event('afterprint')));await openExport();await expect(seg.nth(0)).toHaveAttribute('aria-pressed','true');await page.locator('[data-export="pdf"]').click();await expect.poll(()=>page.evaluate(()=>window.__printed)).toBe(2);
 await expect(pages).toHaveCount(1);await expect(page.locator('#printArea .pq').first().locator('.pq-a')).toContainText('Back one');
});
// 타이머 (2026-12-23 사용자 '학습하고 싶은 덱을 리스트에 올리고 덱마다 몇 분 걸렸는지, 목표 시간이면 한 덱당 평균 몇 분'): timer.mjs, 덱 고르기 창: deck-pick.mjs
const timerLib={folders:[{id:'f1',name:'생리학',parentId:null,color:'none'}],decks:[plainDeck('t1','심장',{folderId:'f1'}),plainDeck('t2','호흡',{folderId:'f1'}),plainDeck('t3','미생물')],
 cards:[plainCard('a1','t1','가'),plainCard('a2','t1','나'),plainCard('b1','t2','다'),plainCard('c1','t3','라')]};
const TIMER_KEY='dc-timer2:v2:guest';
// this device's copy as saved now; ms(id) = the row's time
const timerSaved=async page=>{const v=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),TIMER_KEY);return{...v,ms:id=>Object.values(v?.items[id]?.ms||{}).reduce((a,n)=>a+n,0)}};
// 2026-12-28 (사용자 '한참 공부 중인데 다시 로딩'): the answers waiting to be saved kept every card passed on the page's memory, about 1MB each with photos, until a phone threw the page away
test('study: a card that was answered is let go of, however long the run is',async({page})=>{
 await open(page);await seedState(page,{decks:[plainDeck('d','긴 덱')],cards:Array.from({length:60},(_,i)=>plainCard('c'+i,'d','문제 '+i))});await page.locator(DECK+'[data-item-id="d"] [data-action="study-as"]').first().evaluate(e=>e.click());await expect(page.locator('.active-study')).toBeVisible();
 const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');const nodes=async()=>{for(let i=0;i<2;i++)await cdp.send('HeapProfiler.collectGarbage');return(await cdp.send('Performance.getMetrics')).metrics.find(m=>m.name==='Nodes').value};
 const go=async n=>{for(let i=0;i<n;i++){const at=await page.locator('.active-study .question').first().textContent();await page.locator('.active-study [data-action="study-submit"]').first().evaluate(e=>e.click());const ok=page.locator('.active-study [data-action="study-rate"][data-rating="known"]').first();await expect(ok).toBeVisible();await ok.evaluate(e=>e.click());await expect(page.locator('.active-study .question').first()).not.toHaveText(at)}await page.waitForTimeout(500);return nodes()};
 const a=await go(8);await go(24);await expect.poll(async()=>await nodes()-a,{timeout:15000,intervals:[500]}).toBeLessThan(3000); // it was about 330 a card, for as long as the study was open; a busy computer lets go of the last few a little later
});
test('타이머 목표 시각: the time left goes down with nothing studied, on 일시정지 too, beside a deck that is not on the list, and after a reload',async({page})=>{
 await open(page);await page.setViewportSize({width:1440,height:900});await seedState(page,{...timerLib,folders:[],decks:timerLib.decks.map(d=>({...d,folderId:null}))});await seedTimer(page,['t1','t2'],{goal:1800000});await navTo(page,'timer');
 const mode=page.locator('.tg-mode'),cell=n=>page.locator('.timer-figures [role=cell]').nth(n),chip=page.locator('.study-timer');
 await mode.getByRole('button',{name:'목표 시각'}).click();const time=page.locator('#timerUntil');await expect(time).toBeFocused();await expect(page.locator('.tc-face')).toContainText('–');await expect(page.locator('#timerGoalH')).toHaveCount(0);
 const at=await page.evaluate(()=>{const d=new Date(Date.now()+90*60000),p=n=>String(n).padStart(2,'0');return p(d.getHours())+':'+p(d.getMinutes())});await time.fill(at);
 const left=page.locator('.tc-face strong'),secs=async l=>(await l.textContent()).split(':').reduce((a,n)=>a*60+Number(n),0);await expect(left).toHaveText(/^1:(29|30):\d\d$/);await expect(page.locator('.tc-face')).toContainText('까지 남은 시간');await expect(cell(6)).toHaveText('2개');await expect(cell(10)).toContainText('분');
 const a=await secs(left);await expect.poll(async()=>a-await secs(left)).toBeGreaterThanOrEqual(2);
 await page.reload();await navTo(page,'timer');await expect(time).toHaveValue(at);await expect(left).toHaveText(/^1:(28|29|30):/);
 await page.locator('.timer-start').click();await expect(chip).toHaveClass(/is-clock/);await chip.locator('.st-pause').click();
 await navTo(page,'home');await page.locator(DECK+'[data-item-id="t1"] [data-action="study-as"]').first().evaluate(e=>e.click());await expect(chip).toHaveClass(/is-clock/);await expect(chip).toHaveClass(/is-paused/);await expect(chip.locator('.st-deck')).toContainText('이 덱');
 const all=chip.locator('.st-all b'),b=await secs(all);await expect.poll(async()=>b-await secs(all)).toBeGreaterThanOrEqual(2);
 await navTo(page,'home');await page.locator(DECK+'[data-item-id="t3"] [data-action="study"]').first().evaluate(e=>e.click());await expect(chip.locator('.st-time > span')).toHaveCount(1);await expect(chip.locator('.st-all b')).toHaveText(/^1:\d\d:\d\d$/);await expect(chip.locator('.st-pause')).toHaveCount(0);
 await navTo(page,'timer');await mode.getByRole('button',{name:'목표 시간'}).click();await expect(page.locator('#timerGoalM')).toHaveValue('30');
});
// the list as another visit left it: rows (with their times), the goal, the day's book
const seedTimer=async(page,ids,{goal=0,ms={},log={},run=0}={})=>{await page.evaluate(([k,ids,goal,ms,log,run])=>{const t=Date.now()-60000,p=n=>String(n).padStart(2,'0'),day=ago=>{const d=new Date();d.setDate(d.getDate()-ago);return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())};
  localStorage.setItem(k,JSON.stringify({v:1,...(run?{run:[Date.now()-run,t,{}]}:{}),goal:[goal,t],order:[t,ids],items:Object.fromEntries(ids.map(id=>[id,{on:true,t,done:false,dt:t,r:t,ms:ms[id]?{other:ms[id]}:{}}])),log:{e:0,d:Object.fromEntries(Object.entries(log).map(([ago,o])=>[day(Number(ago)),Object.fromEntries(Object.entries(o).map(([id,n])=>[id,{other:n}]))]))}}))},[TIMER_KEY,ids,goal,ms,log,run]);
 await page.reload();await expect(page.locator('#main h1')).toHaveText('홈')};
const timerRow=(page,id)=>page.locator('.timer-row[data-timer-id="'+id+'"]');
// press the row → its drawer → one of the ways to study
const timerRun=async(page,id,mode='continue')=>{const row=timerRow(page,id);await row.locator('.deck-total').click();await expect(row).toHaveClass(/study-open/);await go(row.locator('.study-drawer [data-action="study"][data-mode="'+mode+'"]'));await expect(page.locator('.active-study')).toBeVisible()};
const timerRate=async page=>{await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').first().click()};
test('타이머: decks go on the list from the folder tree, a goal gives the average per deck, and ✓ · 빼기 · 초기화 each have a way back',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);await page.setViewportSize({width:1440,height:900});await seedState(page,timerLib);
 await navTo(page,'favorites');const fav=await page.locator('#main h1').boundingBox();await navTo(page,'timer');const h1=page.locator('#main h1');await expect(h1).toHaveText('타이머');
 const at=await h1.boundingBox();expect([at.x,at.y,at.height]).toEqual([fav.x,fav.y,fav.height]); // the page title sits where every other page has it
 await expect(page.locator('.timer-row')).toHaveCount(0);await page.locator('.timer-empty [data-action="timer-pick"]').click();
 const pick=page.locator('#modalBody'),ok=page.locator('#modalOK');await expect(ok).toBeDisabled();
 await pick.locator('[data-pick-folder="f1"]').check();await expect(pick.locator('[data-pick-deck]:checked')).toHaveCount(2);await pick.locator('[data-pick-deck="t3"]').check();await expect(pick.locator('.tp-count')).toHaveText('덱 3개를 담아요');
 await ok.click();const rows=page.locator('.timer-row'),cell=n=>page.locator('.timer-figures [role=cell]').nth(n);await expect(rows.locator('h3')).toHaveText(['심장','호흡','미생물']);await expect(cell(10)).toHaveText('–'); // no goal yet
 await expect(rows.nth(0).locator('.tr-time')).toHaveText('0:00');
 // 90 typed into 분 is 1시간 30분: 90분 ÷ 3 = 30분 a deck
 await page.locator('#timerGoalM').fill('90');await expect(cell(10)).toHaveText('30분 안에');await expect(cell(11)).toHaveText('22분 30초 안에');await expect(rows.locator('.tr-time small')).toHaveText(['/ 30:00','/ 30:00','/ 30:00']);await expect(cell(7)).toHaveText('4장');
 await page.locator('#timerGoalM').blur();await expect(page.locator('#timerGoalH')).toHaveValue('1');await expect(page.locator('#timerGoalM')).toHaveValue('30');
 // the times stand in one column
 {const x=await rows.locator('.tr-time b').evaluateAll(bs=>bs.map(b=>Math.round(b.getBoundingClientRect().right)));expect(new Set(x).size).toBe(1)}
 // ✓: a finished deck leaves the pace of the rest
 await rows.nth(0).locator('[data-action="timer-done"]').click();await expect(page.locator('.timer-row.is-done')).toHaveCount(1);await expect(cell(0)).toHaveText('1개');await expect(cell(6)).toHaveText('2개');await expect(cell(10)).toHaveText('45분 안에');
 // 빼기 in the row's menu and its 실행 취소: the row returns to its place
 await rows.nth(1).locator('[data-action="tile-more"]').click();await rows.nth(1).locator('.row-actions [data-action="timer-remove"]').click();await expect(rows.locator('h3')).toHaveText(['심장','미생물']);await expect(cell(10)).toHaveText('1시간 30분 안에');
 await page.locator('#toast button').click();await expect(rows.locator('h3')).toHaveText(['심장','호흡','미생물']);
 // 초기화 keeps the list and the goal; 실행 취소 puts the ✓ back
 await page.locator('[data-action="timer-reset"]').click();await ok.click();await expect(page.locator('.timer-row.is-done')).toHaveCount(0);await expect(rows).toHaveCount(3);await expect(cell(10)).toHaveText('30분 안에');
 await page.locator('#toast button').click();await expect(page.locator('.timer-row.is-done')).toHaveCount(1);
 // already on the list: ticked and fixed in the window, nothing new to add
 await page.locator('.timer-acts [data-action="timer-pick"]').click();await expect(pick.locator('[data-pick-deck]:disabled:checked')).toHaveCount(3);await expect(ok).toBeDisabled();await page.locator('.modal-close').click();
 await page.reload();await expect(page.locator('#main h1')).toHaveText('홈');await navTo(page,'timer');await expect(rows.locator('h3')).toHaveText(['심장','호흡','미생물']);await expect(page.locator('#timerGoalH')).toHaveValue('1');await expect(page.locator('.timer-row.is-done')).toHaveCount(1);
 // a phone: the time goes on a line under the name, nothing wider than the screen
 await page.setViewportSize({width:390,height:844});await expect(rows.first()).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);
 const name=await rows.nth(0).locator('h3').boundingBox(),time=await rows.nth(0).locator('.tr-time').boundingBox();expect(time.y).toBeGreaterThan(name.y+name.height-1);expect(time.x+time.width).toBeLessThan(390);
 expect(errors).toEqual([]);
});
test('타이머: a listed deck\'s time runs on the study screen, a run from the list comes back to it and offers the next deck, and the time shown beside the deck name opens the list without ending the card',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);await page.setViewportSize({width:1440,height:900});await seedState(page,timerLib);await seedTimer(page,['t1','t2','t3'],{goal:1800000});
 await navTo(page,'timer');const rows=page.locator('.timer-row'),chip=page.locator('.study-timer'),mine=chip.locator('.st-deck b'),all=chip.locator('.st-all b');await expect(page.locator('.timer-plan,#main').first()).toContainText('30:00');await timerRun(page,'t1');
 // with a goal: what is left of this deck's share (30분 ÷ 3) and of the whole goal, both going down by themselves
 await expect(chip).toHaveClass(/has-goal/);await expect(chip.locator('.st-time > span')).toHaveCount(2);await expect(chip.locator('.st-deck')).toContainText('이 덱');await expect(chip.locator('.st-all')).toContainText('전체');await expect(chip).toHaveAttribute('data-timer-id','t1');
 await expect(mine).toHaveText(/^(10:00|9:5\d)$/);await expect(all).toHaveText(/^(30:00|29:5\d)$/);await expect(mine).toHaveText(/^9:5\d$/,{timeout:6000});await expect(all).toHaveText(/^29:5\d$/);
 const secs=async()=>(await chip.locator('b').allTextContents()).map(v=>v.split(':').reduce((a,n)=>a*60+Number(n),0)),t0=await secs();expect(t0[1]-t0[0]).toBe(1200);await expect.poll(async()=>(await secs())[0],{timeout:6000}).toBeLessThan(t0[0]-1);const t1=await secs();expect(t1[1]).toBeLessThan(t0[1]-1);expect(t0[0]-t1[0]).toBeLessThan(15);
 const back=await page.locator('.study-heading [data-action="study-exit"]').boundingBox(),cb=await chip.boundingBox();expect(cb.height).toBe(34);expect(Math.abs((cb.y+cb.height/2)-(back.y+back.height/2))).toBeLessThan(2); // on the top row's centre line, like the 모드 tag
 await timerRate(page);await timerRate(page);const end=page.locator('.summary-view');await expect(end).toContainText('타이머 · 이 덱');await expect(end).toContainText('한 덱당 10분');
 const next=end.locator('[data-action="timer-next"]');await expect(next).toContainText('다음 덱');await expect(next).toContainText('호흡');await expect(next).toHaveClass(/primary/);await expect(end.locator('[data-action="study-exit"]')).toHaveText('타이머로 돌아가기');
 // 다음 덱: straight into the next one, whose own time now runs; 돌아가기 leads back to the list
 await next.click();await expect(page.locator('.study-deck-name')).toHaveText('호흡');await expect(chip).toHaveAttribute('data-timer-id','t2');await expect(mine).toHaveText(/^14:[45]\d$/,{timeout:6000}); // what the first one left, ÷ the two others
 {const v=await mine.textContent();await expect(mine).not.toHaveText(v,{timeout:6000});await page.waitForTimeout(1100)}
 await page.locator('.study-heading [data-action="study-exit"]').click();await expect(page.locator('#main h1')).toHaveText('타이머');
 await expect(rows.nth(0)).toHaveClass(/is-done/);await expect(rows.nth(1)).not.toHaveClass(/is-done/);await expect(rows.nth(1).locator('.tr-time b')).toHaveText(/^0:0[1-9]$/);
 const saved=await timerSaved(page);expect(saved.ms('t1')).toBeGreaterThan(900);expect(saved.items.t1.done).toBe(true);expect(saved.ms('t2')).toBeGreaterThan(900);expect(saved.ms('t3')).toBe(0); // saved the moment the study screen is left, the last part of a second included
 // nothing runs on the list page itself
 await page.waitForTimeout(1300);expect((await timerSaved(page)).ms('t2')).toBe(saved.ms('t2'));
 // studied from 홈: the time still runs (the deck is on the list); pressing it opens the list, 홈 brings the card back
 await navTo(page,'home');const study3=page.locator(DECK+'[data-item-id="t3"] [data-action="study"]').first();await study3.evaluate(e=>e.click());await expect(page.locator('.active-study')).toBeVisible();await expect(chip).toHaveAttribute('data-timer-id','t3');
 await chip.locator('.st-open').click();await expect(page.locator('#main h1')).toHaveText('타이머');await navTo(page,'home');await expect(page.locator('.active-study')).toBeVisible();await expect(page.locator('.study-deck-name')).toHaveText('미생물');
 await timerRate(page);await expect(page.locator('.summary-view [data-action="study-exit"]')).toHaveText('홈으로 돌아가기');await expect(page.locator('.summary-view [data-action="timer-next"]')).toHaveCount(0); // a run from 홈 ends at 홈, as before
 await expect(page.locator('.summary-view')).toContainText('타이머 · 이 덱');await page.locator('.summary-view [data-action="study-exit"]').click();
 // a deck that is not on the list shows no time
 await navTo(page,'timer');await timerRow(page,'t3').locator('[data-action="tile-more"]').click();await timerRow(page,'t3').locator('[data-action="timer-remove"]').click();await expect(rows).toHaveCount(2);
 await navTo(page,'home');await expect(study3).toBeDisabled();await page.locator(DECK+'[data-item-id="t3"] [data-action="study"][data-mode="restart"]').evaluate(e=>e.click());await expect(page.locator('.active-study')).toBeVisible();await expect(chip).toHaveCount(0); // every card known: 이어서 is off, 처음부터 starts it
 // a phone's top row: ⏸ and the two times, one under the other, and the deck name keeps room
 await page.locator('.study-heading [data-action="study-exit"]').click();await page.setViewportSize({width:390,height:844});await navTo(page,'timer');await timerRun(page,'t2');
 await expect(chip.locator('.st-pause')).toBeVisible();await expect(mine).toBeVisible();await expect(all).toBeVisible();await expect(chip.locator('.st-deck i')).toBeHidden();expect((await chip.boundingBox()).width).toBeLessThan(120);expect((await page.locator('.study-title').boundingBox()).width).toBeGreaterThan(100);
 expect(errors).toEqual([]);
});
test('타이머 시작: one press opens the first deck, its time runs from there, the bar tells what is done from what should be, and the numbers say what a card took and may take (2026-12-28)',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);await page.setViewportSize({width:1440,height:900});await seedState(page,{...timerLib,ratings:{a1:'known'}});await seedTimer(page,['t1','t2','t3'],{goal:1800000,ms:{t1:60000}});await navTo(page,'timer');
 const start=page.locator('.timer-start'),bar=page.locator('.timer-pace'),cell=n=>page.locator('.timer-figures [role=cell]').nth(n),chip=page.locator('.study-timer');
 await expect(start).toContainText('시작');await expect(start).toContainText('심장');await expect(page.locator('.timer-acts [data-action="timer-pause"]')).toHaveCount(0);await expect(bar).toContainText('학습 완료 1 / 4장');await expect(bar.locator('.tp-aim')).toHaveCount(0);await expect(cell(5)).toHaveText('1분');await expect(page.locator('.tf-head span')).toHaveText(['','덱 수','카드 수','총 학습 시간','쉬는 시간','덱당 평균 시간','카드당 평균 시간']);
 await start.click();await expect(page.locator('.active-study')).toBeVisible();await expect(page.locator('.study-deck-name')).toHaveText('심장');await expect(page.locator('.active-study .study-question-body')).toContainText('나');await expect(page.locator('.study-pace .tp-aim')).toHaveCount(1);await expect(page.locator('.study-pace')).toContainText('전체 1 / 4장');await expect(page.locator('.timer-fly')).toHaveCount(0);await expect(chip).not.toHaveClass(/kick/);
 const run=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).run,TIMER_KEY);expect(run[0]).toBeGreaterThan(0);expect(run[2].t1.slice(1)).toEqual([60000,1]);expect(run[2].t2.slice(1)).toEqual([0,0]); // what was there before the start is not this run's
 await expect(chip.locator('.st-deck b')).toHaveText(/^8:5\d$/,{timeout:6000});await timerRate(page);await page.locator('.summary-view [data-action="study-exit"]').click();
 // one card of the three left is done within seconds of a 30 minute goal: ahead, and the row of what may be taken stands beside what it took
 await expect(start).toContainText('이어서 하기');await expect(start).toContainText('호흡');await expect(bar).toContainText('학습 완료 2 / 4장');await expect(bar.locator('.tp-aim')).toHaveCount(1);await expect(bar).toContainText('지금 맞춰야 할 진도 1장');await expect(cell(5)).toHaveText(/^3\d초$/);await expect(cell(1)).toHaveText('2장');await expect(cell(7)).toHaveText('2장');await expect(page.locator('.timer-figures small')).toHaveCount(0);await expect(cell(11)).toContainText('14분');await expect(page.locator('.tc-side')).toContainText(/끝나는 시각\s*(내일 )?(오전|오후)/);
 // 초기화 is a new start, 실행 취소 brings the old one back
 await page.locator('[data-action="timer-reset"]').click();await page.locator('#modalOK').click();await expect(start).toContainText('시작');await expect(bar.locator('.tp-aim')).toHaveCount(0);await page.locator('#toast button').click();await expect(start).toContainText('이어서 하기');await expect(cell(1)).toHaveText('2장');
 await page.setViewportSize({width:390,height:844});await expect(start).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);const so=await cell(1).boundingBox(),on=await cell(7).boundingBox();expect(Math.abs(so.y-on.y)).toBeLessThan(2);expect(on.x).toBeGreaterThan(so.x+100); // phone: 지금까지 and 앞으로 side by side
 expect(errors).toEqual([]);
});
test('타이머: 일시정지 holds the time wherever the deck is studied from, a run started from the row (처음부터) takes it off, and ⏸ on the study screen stops and starts it',async({page})=>{
 await open(page);await seedState(page,{...timerLib,ratings:{a1:'known'}});await seedTimer(page,['t1','t2','t3'],{run:60000});await navTo(page,'timer');
 const pause=page.locator('.timer-acts [data-action="timer-pause"]'),chip=page.locator('.study-timer'),time=chip.locator('b'),exit=page.locator('.study-heading [data-action="study-exit"]');
 await expect(pause).toHaveAttribute('aria-pressed','false');await pause.click();await expect(pause).toHaveAttribute('aria-pressed','true');await expect(pause).toHaveText('다시 재기');
 // … also after the page is loaded again, and from 홈
 await page.reload();await expect(page.locator('#main h1')).toHaveText('홈');await navTo(page,'timer');await expect(pause).toHaveAttribute('aria-pressed','true');await expect(pause).toHaveText('다시 재기');
 await navTo(page,'home');await page.locator(DECK+'[data-item-id="t3"] [data-action="study"]').first().evaluate(e=>e.click());await expect(chip).toHaveClass(/is-paused/);await expect(chip).not.toHaveClass(/has-goal/);await expect(chip.locator('.st-time > span')).toHaveCount(1);await expect(chip.locator('.st-deck b')).toHaveCount(1);await page.waitForTimeout(1500);await expect(time).toHaveText('0:00');expect((await timerSaved(page)).ms('t3')).toBe(0);
 await exit.click();await navTo(page,'timer');await expect(pause).toHaveAttribute('aria-pressed','true');
 // 처음부터 in the row's drawer: from the first card although it is known already, and the time runs
 await timerRun(page,'t1','restart');await expect(page.locator('.active-study .study-question-body')).toContainText('가');await expect(chip).not.toHaveClass(/is-paused/);await expect(time).toHaveText(/^0:0[1-9]$/,{timeout:6000});
 const btn=chip.locator('.st-pause');await btn.click();await expect(chip).toHaveClass(/is-paused/);await expect(btn).toHaveAttribute('aria-pressed','true');const stood=await time.textContent(),ms=(await timerSaved(page)).ms('t1');
 await timerRate(page);await expect(page.locator('.active-study .study-question-body')).toContainText('나');await page.waitForTimeout(1500);await expect(time).toHaveText(stood);await expect(chip).toHaveClass(/is-paused/);expect((await timerSaved(page)).ms('t1')).toBe(ms); // studying goes on, the time stands
 await btn.click();await expect(chip).not.toHaveClass(/is-paused/);await expect(time).not.toHaveText(stood,{timeout:6000});
 await exit.click();await expect(page.locator('#main h1')).toHaveText('타이머');await expect(pause).toHaveAttribute('aria-pressed','false');await expect(timerRow(page,'t1').locator('.tr-time b')).toHaveText(/^0:0[1-9]$/);expect((await timerSaved(page)).ms('t1')).toBeGreaterThan(ms);
 await page.reload();await expect(page.locator('#main h1')).toHaveText('홈');await navTo(page,'timer');await expect(pause).toHaveAttribute('aria-pressed','false'); // taken off by the run: it stays off
});
test('타이머: 기록 shows every deck\'s time by deck and by day, 초기화 leaves it, and 기록 지우기 has a way back',async({page})=>{
 await open(page);await seedState(page,timerLib);await seedTimer(page,['t1','t3'],{ms:{t3:60000},log:{1:{t3:60000}}});await navTo(page,'timer');
 await timerRun(page,'t1');await expect(page.locator('.study-timer b')).toHaveText(/^0:0[1-9]$/,{timeout:6000});await page.locator('.study-heading [data-action="study-exit"]').click();
 const view=v=>page.locator('.timer-tabs [data-value="'+v+'"]'),log=page.locator('.tl-row:not(.is-rest)'),group=v=>page.locator('[data-action="timer-log"][data-value="'+v+'"]');
 await view('log').click();await expect(view('log')).toHaveAttribute('aria-pressed','true');await expect(log.locator('h3')).toHaveText(['미생물','심장']);await expect(log.locator('> b')).toHaveText(['1분',/^[1-9]초$/]);await expect(log.nth(1)).toContainText('생리학');
 await group('day').click();const days=page.locator('.tl-day');await expect(days).toHaveCount(2);await expect(days.nth(0).locator('h2')).toContainText('오늘');await expect(days.nth(0).locator('h3')).toHaveText(['심장']);await expect(days.nth(1).locator('h2')).toContainText('어제');await expect(days.nth(1).locator('h3')).toHaveText(['미생물']);
 const kept=await log.allInnerTexts();await view('list').click();await page.locator('[data-action="timer-reset"]').click();await page.locator('#modalOK').click();await expect(page.locator('.timer-row .tr-time b')).toHaveText(['0:00','0:00']);
 await view('log').click();expect(await log.allInnerTexts()).toEqual(kept);
 await page.locator('[data-action="timer-log-clear"]').click();await page.locator('#modalOK').click();await expect(log).toHaveCount(0);await expect(page.locator('.timer-log')).toContainText('아직 기록이 없어요');
 await page.locator('#toast button').click();await expect(log).toHaveCount(2);expect(await log.allInnerTexts()).toEqual(kept);
});
test('타이머 기록: 쉰 시간 has its own row by deck and by day, whatever the goal, and how long the last card has been left goes up by itself (2026-12-28)',async({page})=>{
 await open(page);await seedState(page,timerLib);await seedTimer(page,['t1','t3'],{log:{0:{t1:30000},1:{t3:120000}}});
 await page.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k)),d=new Date(),p=n=>String(n).padStart(2,'0'),day=x=>x.getFullYear()+'-'+p(x.getMonth()+1)+'-'+p(x.getDate()),y=new Date(d);y.setDate(d.getDate()-1);const at=new Date(d-300000),s=at.getHours()*3600+at.getMinutes()*60+at.getSeconds();
  v.log.s={[day(y)]:[3600,3660,4260,4320]};v.log.s[day(at)]=[...(v.log.s[day(at)]||[]),Math.max(0,s-30),Math.max(1,s)];localStorage.setItem(k,JSON.stringify(v))},TIMER_KEY);
 await page.reload();await navTo(page,'timer');await page.locator('.timer-tabs [data-value="log"]').click();const row=page.locator('.tl-row.is-rest'),away=page.locator('.tl-away b');
 await expect(row).toHaveCount(1);await expect(row).toContainText('쉰 시간');await expect(row.locator('> b')).toHaveText(/^1[45]분|시간/); // yesterday's 10 minutes and the 5 going on nowawait expect(page.locator('.tl-total')).toContainText('쉰 시간');
 await expect(away).toHaveText(/^5:\d\d$/);const was=await away.textContent();await expect(away).not.toHaveText(was);
 await page.locator('[data-action="timer-log"][data-value="day"]').click();await expect(page.locator('.tl-day').last().locator('.is-rest')).toHaveCount(1);
});
test('타이머 첫 화면: 오늘 쉰 시간 is there from the start and goes up by itself after one run, and 이름순 · 최신순 put the rows in order with a way back (2026-12-28)',async({page})=>{
 await open(page);await seedState(page,{...timerLib,decks:timerLib.decks.map((d,i)=>({...d,createdAt:1000+i}))});await seedTimer(page,['t2','t1','t3']);await navTo(page,'timer');const rest=page.locator('.timer-figures [role=cell]').nth(3),names=page.locator('.timer-row h3'),sort=v=>page.locator('[data-action="timer-sort"][data-value="'+v+'"]').click();
 await expect(page.locator('.tf-head span').nth(4)).toHaveText('쉬는 시간');await expect(rest).toHaveText('0초');
 await sort('name');await expect(names).toHaveText(['미생물','심장','호흡']);await sort('latest');await expect(names).toHaveText(await page.evaluate(()=>[...document.querySelectorAll('.timer-row h3')].map(e=>e.textContent)));
 const latest=await names.allTextContents();expect(latest).toEqual(timerLib.decks.filter(d=>['t1','t2','t3'].includes(d.id)).map(d=>d.name).reverse());await page.locator('#toast button').click();await expect(names).toHaveText(['미생물','심장','호흡']);
 // one run, left 20 seconds ago
 await page.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k)),p=n=>String(n).padStart(2,'0'),at=new Date(Date.now()-20000),s=at.getHours()*3600+at.getMinutes()*60+at.getSeconds(),day=at.getFullYear()+'-'+p(at.getMonth()+1)+'-'+p(at.getDate());v.log={e:0,d:{[day]:{t1:{o:60000}}},s:{[day]:[Math.max(0,s-60),s]}};localStorage.setItem(k,JSON.stringify(v))},TIMER_KEY);
 await page.reload();await navTo(page,'timer');const v=await rest.textContent();await expect(rest).not.toHaveText(v);
 await page.locator('.timer-tabs [data-value="log"]').click();await expect(page.locator('.tl-row').first()).toHaveClass(/is-rest/);await expect(page.locator('[data-action="timer-log-sort"][data-value="time"]')).toHaveAttribute('aria-pressed','true');
});
test('덱 담기: sliding down the boxes or the rows picks every deck passed, back up lets go of them, and a folder line starts it too (2026-12-28)',async({page})=>{
 await open(page);const more=['간','뇌','신장','위','폐'].map((n,i)=>plainDeck('m'+i,n));await seedState(page,{...timerLib,decks:[...timerLib.decks,...more],cards:[...timerLib.cards,...more.map(d=>plainCard('c-'+d.id,d.id,d.name))]});await navTo(page,'timer');await page.locator('[data-action="timer-pick"]').first().click();
 await page.locator('[data-fold-all]').click(); // every folder is folded at first
 const row=i=>page.locator('.tp-deck').nth(i),mid=async l=>{const b=await l.boundingBox();return [b.x+b.width*.4,b.y+b.height/2]},picked=()=>page.locator('.tp-deck input').evaluateAll(l=>l.map(x=>x.checked?1:0).join('')),n=await page.locator('.tp-deck').count(),want=(a,b)=>Array.from({length:n},(_,i)=>i>=a&&i<=b?1:0).join('');
 await page.mouse.move(...await mid(row(1)));await page.mouse.down();await page.mouse.move(...await mid(row(4)),{steps:6});await expect.poll(picked).toBe(want(1,4));await expect(page.locator('.tp-count')).toHaveText('덱 4개를 담아요');
 await page.mouse.move(...await mid(row(2)),{steps:4});await expect.poll(picked).toBe(want(1,2));await page.mouse.up();expect(await picked()).toBe(want(1,2));
 await row(1).click();await row(2).click();expect(await picked()).toBe(want(1,0)); // a plain press is still one deck
 const head=page.locator('.tp-folder').first();await page.mouse.move(...await mid(head));await page.mouse.down();await page.mouse.move(...await mid(row(2)),{steps:6});await page.mouse.up();expect(await picked()).toBe(want(0,2));
 const box=row(3).locator('input'),b=await box.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(...await mid(row(5)),{steps:5});await page.mouse.up();expect(await picked()).toBe(want(0,5));
 await page.locator('#modalOK').click();await expect(page.locator('.timer-row')).toHaveCount(6);
});
test('덱 담기: folded folders are rows of the slide as well, and one passed too far keeps the decks that were ticked in it (2026-12-28)',async({page})=>{
 await open(page);const folder=(id,name)=>({id,name,parentId:null,color:'none'}),deck=(id,name,folderId=null)=>plainDeck(id,name,{folderId}),decks=[deck('a1','가1','A'),deck('a2','가2','A'),deck('b1','나1','B'),deck('b2','나2','B'),deck('c1','다1','C'),deck('z1','라1'),deck('z2','라2')];
 await seedState(page,{folders:[folder('A','가'),folder('B','나'),folder('C','다')],decks,cards:decks.map(d=>plainCard('k-'+d.id,d.id,d.name))});await navTo(page,'timer');await page.locator('[data-action="timer-pick"]').first().click();
 const mid=async l=>{const b=await l.boundingBox();return [b.x+b.width*.5,b.y+b.height/2]},f=i=>page.locator('.tp-folder').nth(i),z=n=>page.locator('.tp-deck').filter({hasText:n}),picked=()=>page.locator('.tp-deck input:checked').evaluateAll(l=>l.map(x=>x.dataset.pickDeck).join());
 await expect(page.locator('.tp-deck:visible')).toHaveCount(2);await page.locator('[data-fold="B"]').click();await z('나2').click();await page.locator('[data-fold="B"]').click();expect(await picked()).toBe('b2');
 await page.mouse.move(...await mid(f(0)));await page.mouse.down();await page.mouse.move(...await mid(z('라1')),{steps:8});await expect.poll(picked).toBe('a1,a2,b1,b2,c1,z1');
 await page.mouse.move(...await mid(f(0)),{steps:8});await page.mouse.move((await mid(f(0)))[0]+20,(await mid(f(0)))[1]);await expect.poll(picked).toBe('a1,a2,b2');expect(await page.locator('[data-pick-folder="B"]').evaluate(e=>e.indeterminate)).toBe(true); // back up: 나 is as it was
 await page.mouse.move(...await mid(f(2)),{steps:8});await page.mouse.up();expect(await picked()).toBe('a1,a2,b1,b2,c1');await expect(page.locator('.tp-count')).toHaveText('덱 5개를 담아요');
 await f(2).locator('strong').click();expect(await picked()).toBe('a1,a2,b1,b2'); // a plain press is still one folder
 await page.locator('#modalOK').click();await expect(page.locator('.timer-row')).toHaveCount(4);
});
test('타이머: rows are put in order by dragging, 홈 덱 메뉴 puts a deck on and takes it off, and the saved library brings the list back when this device has none',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);await page.setViewportSize({width:1440,height:900});await seedState(page,{...timerLib,decks:[...timerLib.decks,plainDeck('t4','약리')],cards:[...timerLib.cards,plainCard('d1','t4','마')]});
 await seedTimer(page,['t1','t2','t3'],{goal:2400000,ms:{t2:65000}});await navTo(page,'timer');const names=page.locator('.timer-row h3'),rows=page.locator('.timer-row');
 const a=await rows.nth(0).boundingBox(),z=await rows.nth(2).boundingBox();await page.mouse.move(a.x+300,a.y+a.height/2);await page.mouse.down();await page.mouse.move(a.x+300,a.y+a.height/2+12,{steps:3});await page.mouse.move(z.x+300,z.y+z.height*.8,{steps:12});await expect(page.locator('.drag-ghost')).toBeVisible();await page.mouse.up();
 await expect(page.locator('.drag-ghost')).toHaveCount(0);await expect(names).toHaveText(['호흡','미생물','심장']);await expect(page.locator('.timer-row.study-open')).toHaveCount(0); // the end of a drag is not a press
 await page.reload();await expect(page.locator('#main h1')).toHaveText('홈');await navTo(page,'timer');await expect(names).toHaveText(['호흡','미생물','심장']);
 // 홈: the 타이머 button in every deck's 三 menu
 await navTo(page,'home');const menu=async id=>{const tile=page.locator(DECK+'[data-item-id="'+id+'"]'),b=tile.locator('.row-actions [data-action="deck-timer"]');if(!await tile.evaluate(e=>e.classList.contains('more-open')))await tile.locator('[data-action="tile-more"]').click();return b};
 let b=await menu('t3');await expect(b).toHaveAttribute('aria-pressed','true');await b.click();await expect(page.locator('#toast')).toContainText('타이머에서 뺐어요');await expect(b).toHaveAttribute('aria-pressed','false');await page.locator('#toast button').click();await expect(b).toHaveAttribute('aria-pressed','true');
 b=await menu('t4');await expect(b).toHaveAttribute('aria-pressed','false');await b.click();await expect(page.locator('#toast')).toContainText('타이머에 담았어요');await expect(b).toHaveAttribute('aria-pressed','true');
 await navTo(page,'timer');await expect(names).toHaveText(['호흡','미생물','심장','약리']);
 // the same list is in the saved library (what goes between devices): with this device's own copy gone it all comes back
 await expect.poll(()=>page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const g=r.result.transaction('data').objectStore('data').get('v2:guest');g.onsuccess=()=>{r.result.close();ok(Object.keys(g.result?.settings?.timer?.items||{}).sort())}}}))).toEqual(['t1','t2','t3','t4']);
 await page.evaluate(()=>{for(const k of Object.keys(localStorage))if(k.startsWith('dc-timer'))localStorage.removeItem(k)});await page.reload();await expect(page.locator('#main h1')).toHaveText('홈');await navTo(page,'timer');
 await expect(names).toHaveText(['호흡','미생물','심장','약리']);await expect(page.locator('#timerGoalM')).toHaveValue('40');await expect(timerRow(page,'t2').locator('.tr-time b')).toHaveText('1:05');
 expect(errors).toEqual([]);
});
test('타이머: the 덱 고르기 window opens with every folder folded each time, finds decks in folded ones, and chooses the one deck of 설정 as well',async({page})=>{
 await open(page);const more=['간','뇌','신장','위','폐','혈액'].map((n,i)=>plainDeck('m'+i,n));await seedState(page,{folders:[...timerLib.folders,{id:'f2',name:'심화',parentId:'f1',color:'none'}],decks:[...timerLib.decks,plainDeck('t5','부정맥',{folderId:'f2'}),...more],cards:[...timerLib.cards,plainCard('e1','t5','바'),...more.map(d=>plainCard('c-'+d.id,d.id,d.name))]});
 await navTo(page,'timer');const body=page.locator('#modalBody'),ok=page.locator('#modalOK'),fold=id=>body.locator('[data-fold="'+id+'"]'),deck=id=>body.locator('[data-pick-deck="'+id+'"]'),row=name=>body.locator('.tp-deck').filter({has:page.getByText(name,{exact:true})}),all=body.locator('[data-fold-all]'),find=body.locator('#deckPickFind'),pickBtn=page.locator('[data-action="timer-pick"]').first();
 await pickBtn.click();await expect(all).toHaveText('모두 펴기');await expect(body.locator('.tp-group:not([data-folded])')).toHaveCount(0);await expect(row('심장')).toBeHidden();await all.click();await expect(row('심장')).toBeVisible();await expect(row('부정맥')).toBeVisible();await fold('f1').click();await expect(fold('f1')).toHaveAttribute('aria-expanded','false');await expect(row('심장')).toBeHidden();await expect(row('부정맥')).toBeHidden();await expect(row('미생물')).toBeVisible();
 // a folded folder's box ticks what is inside it, the folders in it too
 const box=body.locator('[data-pick-folder="f1"]');await box.check();await expect(body.locator('.tp-count')).toHaveText('덱 3개를 담아요');await box.uncheck();await expect(ok).toBeDisabled();
 await fold('f1').click();await expect(row('부정맥')).toBeVisible();await deck('t1').check();expect(await box.evaluate(e=>e.indeterminate)).toBe(true);
 await expect(all).toHaveText('모두 접기');await all.click();await expect(all).toHaveText('모두 펴기');await expect(body.locator('.tp-group:not([data-folded])')).toHaveCount(0);await expect(row('심장')).toBeHidden();
 await find.fill('부정');await expect(body.locator('.tp-deck:visible')).toHaveCount(1);await expect(row('부정맥')).toBeVisible();await deck('t5').check();await find.fill('');await expect(row('부정맥')).toBeHidden();await expect(body.locator('.tp-count')).toHaveText('덱 2개를 담아요');
 await ok.click();await expect(page.locator('.timer-row h3')).toHaveText(['부정맥','심장']);
 await page.reload();await expect(page.locator('#main h1')).toHaveText('홈');await navTo(page,'timer');await pickBtn.click();await fold('f1').click();await expect(row('호흡')).toBeVisible();await page.locator('.modal-close').click();await pickBtn.click();await expect(fold('f1')).toHaveAttribute('aria-expanded','false');await expect(row('호흡')).toBeHidden();await page.locator('.modal-close').click(); // opened once, folded again the next time
 // 설정: the same window, one deck (the 덱 담기 windows opened and closed before it leave nothing behind: 확인 can be pressed)
 await navTo(page,'settings');const now=page.locator('.boot-deck-now'),boot=()=>page.evaluate(()=>localStorage.getItem('dc-boot-deck'));await expect(now).toHaveText('정하지 않음');await page.locator('#bootDeckPick').click();
 await expect(body.locator('input[type="checkbox"]')).toHaveCount(0);await expect(body.locator('input[type="radio"]').first()).toBeChecked();await expect(row('호흡')).toBeHidden();await fold('f1').click();await deck('t2').check();await ok.click();await expect(now).toHaveText('생리학 › 호흡');expect(await boot()).toBe('t2');
 // folded as well with a deck chosen, but its folder says that it is in there; 정하지 않음 takes it off
 await page.locator('#bootDeckPick').click();await expect(row('호흡')).toBeHidden();await expect(fold('f1')).toContainText('고른 덱 있음');await fold('f1').click();await expect(deck('t2')).toBeChecked();await expect(fold('f2')).not.toContainText('고른 덱');await expect(row('부정맥')).toBeHidden();
 await body.locator('.tp-none input').check();await ok.click();await expect(now).toHaveText('정하지 않음');expect(await boot()).toBe(null);
});
test('학습 시작은 두 단계: 이어서 · 처음부터 · 오답 중 하나를 누르면 그 옆으로 기본 · 객관식 · 주관식 모드가 나온다 (2026-12-23)',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:1280,height:900});await open(page);
 const mcq=(id,front,options,correctIndex)=>({id,deckId:'m',type:'mcq',front,options,correctIndex}),text=(id,front,back)=>({...plainCard(id,'m',front),back});
 const lib={decks:[plainDeck('m','두 단계 덱',{studySettings:{gradingMode:'individual',random:false,shuffleChoices:false}}),plainDeck('z','빈칸 덱'),plainDeck('k','다 푼 덱',{studySettings:{random:false}})],
  cards:[mcq('m1','첫째 문제',['폐','간','신장'],1),text('m2','둘째 문제','심장'),mcq('m3','셋째 문제',['뇌','위','눈'],0),text('m4','넷째 문제','폐'),text('m5','다섯째 문제','신장'),{id:'z1',deckId:'z',type:'cloze',front:'심장은 {{혈액}}을 내보낸다.'},{...plainCard('k1','k','끝낸 하나'),back:'가'},{...plainCard('k2','k','끝낸 둘'),back:'나'}],ratings:{m1:'known',m3:'missed',m4:'missed',k1:'known',k2:'known'}};
 await seedState(page,lib);const row=id=>page.locator(DECK+'[data-item-id="'+id+'"]'),m=row('m'),sg=m.locator('.study-go'),what=mode=>m.locator('.study-what[data-mode="'+mode+'"]'),how=m.locator('.study-how'),tag=page.locator('.study-mode-tag'),q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question'),mode=a=>m.locator('.study-how [data-as="'+a+'"]'),pickMcq=m.locator('[data-action="study-mcq-pick"]');
 const openRow=async t=>{await t.locator('.deck-total').click();await expect(t).toHaveClass(/study-open/)},leave=async()=>{await page.locator('.active-study [data-action="study-exit"]').first().click();await expect(page.locator('.home-heading h1')).toBeVisible()};
 const settled=()=>expect.poll(()=>page.evaluate(()=>[...document.querySelectorAll('.study-go')].flatMap(g=>g.getAnimations({subtree:true})).length)).toBe(0),folded=async()=>{await expect(sg).toHaveAttribute('data-step','');await expect(sg).not.toHaveClass(/is-stepped/);await settled();await expect(how).toBeHidden();for(const w of ['continue','restart','missed']){await expect(what(w)).toBeVisible();await expect(what(w)).toHaveAttribute('aria-expanded','false')}};
 // the first step: what to study, with 시험 모드 · 랜덤 · 초기화 beside it instead of in the 三 tray
 await openRow(m);await folded();await expect(m.locator('.study-what')).toHaveCount(3);await expect(what('continue')).toContainText('2장');await expect(what('missed')).toContainText('2장');
 for(const [a,t] of [['deck-exam','시험 모드'],['deck-random','랜덤'],['reset','초기화']]){const b=m.locator('.study-drawer>.study-opts [data-action="'+a+'"]');await expect(b).toBeVisible();await expect(b).toHaveAttribute('data-tray',t);await expect(m.locator('.row-actions [data-action="'+a+'"]')).toHaveCount(0)}
 // the second step slides out of the pressed button
 const stepped=async w=>{await expect(sg).toHaveClass(/is-stepped/);await expect(sg).toHaveAttribute('data-step',w);await settled();await expect(what(w)).toHaveClass(/is-picked/);await expect(what(w)).toHaveAttribute('aria-expanded','true');for(const o of ['continue','restart','missed'])if(o!==w)await expect(what(o)).toBeHidden();await expect(how).toBeVisible();
  expect(await what(w).evaluate(e=>e.nextElementSibling.className)).toBe('study-how');expect(await m.locator('.study-mode').evaluateAll(l=>l.map(b=>b.dataset.mode))).toEqual([w,w,w])};
 await what('restart').click();await stepped('restart');await expect(m.locator('.study-mode')).toHaveText(['원본 모드','객관식 모드▾','주관식 모드']);await expect(mode('')).toHaveAttribute('aria-current','true');await expect(m.locator('.study-mode[aria-current]')).toHaveCount(1);await expect(page.locator('.active-study')).toHaveCount(0);
 // three ways back: the button again, Esc, a press outside the deck
 await what('restart').click();await folded();
 await what('missed').click();await stepped('missed');await what('missed').focus();await page.keyboard.press('Escape');await folded();await expect(what('missed')).toBeFocused();await expect(m).toHaveClass(/study-open/);
 await what('continue').click();await stepped('continue');await page.locator('.home-heading h1').click();await folded();
 // 랜덤 in the drawer draws the list again: the open step stays
 await what('restart').click();await stepped('restart');const random=m.locator('.study-opts [data-action="deck-random"]');for(const on of [true,false]){await random.click();await (on?expect(random):expect(random).not).toHaveClass(/is-on/);await stepped('restart');await expect(m).toHaveClass(/study-open/);await expect(m).not.toHaveClass(/more-open/)}
 // 처음부터 in 객관식: the count box carries the step on; the tag of the study screen is only a label
 await pickMcq.click();const box=page.locator('.mcq-pick');await expect(box.locator('[data-count]')).toHaveCount(3);expect(await box.locator('button').evaluateAll(l=>l.map(b=>b.dataset.mode))).toEqual(['restart','restart','restart','restart']);
 await box.locator('[data-count="4"]').click();await expect(q).toContainText('첫째 문제');await expect(tag).toContainText('4지');await expect(q.locator('.choice')).toHaveCount(4);expect(await tag.evaluate(e=>e.tagName+e.querySelectorAll('button').length)).toBe('SPAN0');await expect(page.locator('[data-action="study-answer-mode"]')).toHaveCount(0);
 // the deck remembers its way; 오답 복습 in 주관식 = the missed cards alone, without choices
 await leave();await openRow(m);await folded();await what('missed').click();await stepped('missed');await expect(pickMcq).toHaveAttribute('aria-current','true');await expect(m.locator('.study-mode[aria-current]')).toHaveCount(1);
 await mode('text').click();await expect(tag).toHaveText(/^주관식 모드/);await expect(page.locator('.cs-cell')).toHaveCount(2);await expect(q).toContainText('셋째 문제');await expect(q.locator('.choice')).toHaveCount(0);await page.locator('.cs-cell').nth(1).evaluate(e=>e.click());await expect(q).toContainText('넷째 문제');
 // one way only: no second step
 await leave();const z=row('z');await openRow(z);await expect(z.locator('.study-what')).toHaveCount(3);await expect(z.locator('.study-what[aria-expanded],.study-how')).toHaveCount(0);await z.locator('.study-what[data-mode="continue"]').click();await expect(q).toContainText('심장은');await expect(tag).toHaveCount(0);
 // every card checked: 이어서 is off, 처음부터 goes from card 1
 await leave();const k=row('k');await openRow(k);await expect(k.locator('.study-what[data-mode="continue"]')).toBeDisabled();await expect(k.locator('.study-what[data-mode="missed"]')).toBeDisabled();await go(k.locator('.study-what[data-mode="restart"]'));await expect(q).toContainText('끝낸 하나');await leave();
 // box view: the same buttons in the tile, inside its edges
 const inside=async outer=>{const o=await outer.boundingBox();for(const e of [sg,how,...await m.locator('.study-what.is-picked,.study-mode').all()]){const r=await e.boundingBox();expect(r.x).toBeGreaterThanOrEqual(o.x-.5);expect(r.x+r.width).toBeLessThanOrEqual(o.x+o.width+.5);expect(r.y).toBeGreaterThanOrEqual(o.y-.5);expect(r.y+r.height).toBeLessThanOrEqual(o.y+o.height+.5)}};
 await page.locator('.layout-switch [data-value="grid"]').click();await expect(page.locator('.deckgrid.library-list:not(.recent-study *)')).toHaveCount(0);await expect(m.locator('.studybuttons>.study-go')).toHaveCount(1);await folded();await what('continue').click();await stepped('continue');await inside(m);await what('continue').click();await folded();
 expect(errors).toEqual([]);
});
test('학습 시작 두 단계 on a phone: the ways fit the row, no word is cut (2026-12-23)',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),page=await context.newPage();await page.goto(url);await expect(page.locator('#main h1')).toHaveText('홈');
 await page.locator('#menu').tap();await seedState(page,{decks:[plainDeck('p','폰 덱')],cards:[{id:'p1',deckId:'p',type:'mcq',front:'하나',options:['가','나'],correctIndex:0},{...plainCard('p2','p','둘'),back:'다',frontMedia:['img']},plainCard('p3','p','셋')],ratings:{p1:'missed'},media:{img:{data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR42mP8z8DwnwEJMAIAPDwB/SNGRT8AAAAASUVORK5CYII='}}});
 const t=page.locator(DECK+'[data-item-id="p"]'),sg=t.locator('.study-go');await t.locator('.compact-progress').tap();await expect(t).toHaveClass(/study-open/);
 for(const w of ['continue','restart','missed']){const b=t.locator('.study-what[data-mode="'+w+'"]');await b.tap();await expect(sg).toHaveAttribute('data-step',w);await expect.poll(()=>sg.evaluate(g=>g.getAnimations({subtree:true}).length)).toBe(0);await expect(t.locator('.study-mode')).toHaveCount(4);
  // all four ways (the most a deck has) in full, each inside the drawer
  expect(await sg.evaluate(g=>{const d=g.closest('.study-drawer').getBoundingClientRect(),out=[];for(const e of [g,...g.querySelectorAll('.study-how,.study-mode,.study-what.is-picked')]){const r=e.getBoundingClientRect();if(r.right>d.right+.5||r.width<1)out.push('outside '+e.className);if(e!==g&&e.scrollWidth>e.clientWidth)out.push('cut '+e.className+' '+e.textContent+' '+e.scrollWidth+'>'+e.clientWidth)}return out})).toEqual([]);
  await b.tap();await expect(sg).toHaveAttribute('data-step','')}
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);await context.close();
});

test('새로고침·튕김 뒤에는 학습하던 카드로 돌아온다: 이어서·오답 복습·시험, and 홈 stays 홈 (2026-12-24)',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);
 const mcq=(id,deckId,front)=>({id,deckId,type:'mcq',front,options:['가','나','다'],correctIndex:0});
 await seedState(page,{decks:[plainDeck('p','보통 덱'),{...plainDeck('x','시험 덱'),studySettings:{gradingMode:'batch'}}],cards:[1,2,3,4].map(i=>({...plainCard('p'+i,'p','문제 '+i),back:'답 '+i})).concat([1,2,3].map(i=>mcq('x'+i,'x','시험 '+i))),ratings:{p2:'missed',p4:'missed'},settings:{sort:'manual',layout:'list',theme:'system',gradingIndividual:true}}); // (without the mark the one-time move to 학습 모드 runs on reload)
 const row=id=>page.locator(DECK+'[data-item-id="'+id+'"]'),begin=async(id,mode)=>{const r=row(id);await r.locator('.deck-total').click();await expect(r).toHaveClass(/study-open/);await go(r.locator('.study-what[data-mode="'+mode+'"]'))},q=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question'),pos=page.locator('.study-position'),reload=async()=>{await page.waitForTimeout(500);await page.reload()},leave=async()=>{await page.locator('.active-study [data-action="study-exit"]').first().click();await expect(page.locator('.home-heading h1')).toBeVisible()};
 // 이어서: cards that were passed without an answer do not matter — the card on screen comes back
 await begin('p','restart');await page.locator('.cs-cell').nth(2).evaluate(e=>e.click());await expect(q).toContainText('문제 3');await reload();await expect(q).toContainText('문제 3');await expect(pos).toHaveText('3 / 4');
 // left on purpose: 홈 stays 홈
 await leave();await reload();await expect(page.locator('#main h1')).toHaveText('홈');await page.waitForTimeout(400);await expect(page.locator('.active-study')).toHaveCount(0);
 // the menu's 홈 leaves at once and saves the place behind (2026-12-26): a reload while it is still saving does not bring the study back either
 await begin('p','restart');await expect(q).toContainText('문제 1');await page.waitForTimeout(500);
 expect(await page.evaluate(async()=>{const was=!!sessionStorage.getItem('dc-in-study');document.querySelector('[data-nav="home"]').click();for(let i=0;i<20;i++)await null;const r={was,still:!!document.querySelector('.active-study'),noted:!!sessionStorage.getItem('dc-in-study')};location.reload();return r})).toEqual({was:true,still:false,noted:false});
 await expect(page.locator('#main h1')).toHaveText('홈');await page.waitForTimeout(400);await expect(page.locator('.active-study')).toHaveCount(0);
 // 오답 복습 stays the missed cards alone
 await begin('p','missed');await page.locator('.cs-cell').nth(1).evaluate(e=>e.click());await expect(q).toContainText('문제 4');await reload();await expect(q).toContainText('문제 4');await expect(pos).toHaveText('2 / 2');await leave();
 // 시험: the place and the answer already given
 await begin('x','continue');await q.locator('.choice').nth(1).click();await expect(q.locator('.choice').nth(1)).toHaveAttribute('aria-pressed','true');await page.locator('.cs-cell').nth(1).evaluate(e=>e.click());await expect(q).toContainText('시험 2');await page.waitForTimeout(600);await q.locator('.choice').nth(2).click();await expect(q.locator('.choice').nth(2)).toHaveAttribute('aria-pressed','true');await page.waitForTimeout(2000);
 await page.reload();await expect(q).toContainText('시험 2');await expect(q.locator('.choice[aria-pressed="true"]')).toHaveCount(1);await page.locator('.cs-cell').nth(0).evaluate(e=>e.click());await expect(q).toContainText('시험 1');await expect(q.locator('.choice[aria-pressed="true"]')).toHaveCount(1);
 expect(errors).toEqual([]);
});
test('a phone on its side: a photo alone stays inside its card (2026-12-24)',async({browser})=>{
 const context=await browser.newContext({viewport:{width:1200,height:900},hasTouch:true}),page=await context.newPage();await open(page);
 const img=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=900;c.height=1100;const x=c.getContext('2d');x.fillStyle='#678';x.fillRect(0,0,900,1100);return c.toDataURL('image/png')});
 await seedState(page,{decks:[plainDeck('p','사진 덱')],cards:[{id:'p1',deckId:'p',type:'image',front:'',back:'답',frontMedia:['ph']},plainCard('p2','p','둘')],media:{ph:{data:img}}});
 await page.locator(DECK+' .deck-total').click();await go(page.locator(DECK+' .study-what[data-mode="continue"]'));await page.setViewportSize({width:844,height:390});const q='.active-study>.study-stage:not(.swipe-peek-stage)>.question';await expect(page.locator(q+' .zoom-frame img')).toBeVisible();
 await expect.poll(()=>page.evaluate(q=>{const c=document.querySelector(q),i=c.querySelector('.zoom-frame').getBoundingClientRect();return i.height>120&&i.bottom<=c.getBoundingClientRect().bottom+.5},q)).toBe(true);await context.close();
});
test('전체 점검: 끌어서 폴더에 넣기 names the folder and is taken back in the old order; a search filter does not outlive the search (2026-12-24)',async({page})=>{
 await open(page);await seedState(page,{folders:[{id:'a',name:'가 폴더',parentId:null},{id:'b',name:'나 폴더',parentId:null},{id:'c',name:'다 폴더',parentId:null}],decks:[{...plainDeck('d','덱 하나'),folderId:null}],cards:[{...plainCard('d1','d','triad 하나'),star:true},plainCard('d2','d','triad 둘')]});
 const tile=id=>page.locator('.foldertile[data-item-id="'+id+'"]'),names=()=>page.locator('.foldertile h3').allTextContents(),was=await names(),toast=page.locator('#toast');
 const p=await tile('b').boundingBox(),q=await tile('a').boundingBox(),x=q.x+q.width*.3;await page.mouse.move(x,p.y+p.height/2);await page.mouse.down();await page.mouse.move(x,p.y+p.height/2-8,{steps:2});
 for(let i=0;i<8&&!await page.locator('.foldertile.drop-target').count();i++){const t=await tile('a').boundingBox();await page.mouse.move(x,t.y+t.height/2);await page.waitForTimeout(220)}
 await expect(tile('a')).toHaveClass(/drop-target/);await expect(page.locator('.drag-ghost')).toHaveClass(/drag-into/);await page.mouse.up();
 await expect(toast).toContainText('‘가 폴더’ 폴더로 옮겼어요.');await expect(page.locator('.foldertile')).toHaveCount(2);await toast.locator('button').click();await expect.poll(names).toEqual(was);
 // the ☆ filter goes with the search it was set in
 const find=page.locator('#globalSearch');await find.fill('triad');await expect(page.locator('.resultrow')).toHaveCount(2);await page.locator('#starFilter').check();await expect(page.locator('.resultrow')).toHaveCount(1);
 await page.locator('#clearSearch').click();await expect(page.locator('#main h1')).toHaveText('홈');await find.fill('triad');await expect(page.locator('.resultrow')).toHaveCount(2);await expect(page.locator('#starFilter')).not.toBeChecked();
});
test('전체 점검: 덱 편집 — 엑셀 칸의 줄바꿈, 사진 붙여넣기, 이름 없는 저장, a bad AI answer never blocks the next one (2026-12-24)',async({page})=>{
 await open(page);await make(page,'deck','편집 덱');const card=i=>page.locator('.bulk-card').nth(i),field=(i,f)=>card(i).locator('[data-field="'+f+'"]').first(),toast=page.locator('#toast');
 await page.locator('[data-action="write-cards"]').click();await field(0,'front').click();
 const paste=(text,photo)=>page.evaluate(async([text,photo])=>{const d=new DataTransfer();if(text)d.setData('text/plain',text);if(photo){const c=document.createElement('canvas');c.width=60;c.height=40;c.getContext('2d').fillRect(0,0,60,40);d.items.add(new File([await new Promise(r=>c.toBlob(r,'image/png'))],'x.png',{type:'image/png'}))}document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))},[text,photo]);
 await paste('문제1\t답1\n"여러\n줄"\t답2',false);await expect(page.locator('.bulk-card')).toHaveCount(2);await expect(field(1,'front')).toHaveValue('여러\n줄');await expect(field(1,'back')).toHaveValue('답2');
 await field(0,'back').click();await paste('',true);await expect(toast).toContainText('정답에 사진 1장');await expect(card(0)).toContainText('사진 1장');
 await page.locator('[data-action="bulk-save"]').click();await expect(page.locator('.cardrow')).toHaveCount(2);
 // no name: the button says so and goes to the box
 await page.locator('#workName').fill('');const commit=page.locator('[data-action="work-commit"]');await expect(commit).toBeEnabled();await commit.click();await expect(toast).toContainText('덱 이름을 입력');await expect(page.locator('#workName')).toBeFocused();await page.locator('#workName').fill('편집 덱');
 // a broken answer stays in the box; the next one goes in
 await page.locator('[data-action="attach-file"]').click();const box=page.locator('#aiPaste'),put=page.locator('[data-action="ai-paste-go"]:visible');await box.fill('[{"type":"text" "front":"깨짐","back":"x"}]');await put.click();await expect(toast).toContainText('깨져 있어요');await expect(box).toHaveValue(/깨짐/);await expect(page.locator('.attachment-queue')).toHaveCount(0);
 await box.fill('```json\n[{"type":"text","front":"셋째","back":"c"}]\n```\n```json\n[{"type":"text","front":"넷째","back":"d",}]\n```');await put.click();await expect(page.locator('.cardrow')).toHaveCount(4);
});
test('전체 점검: 표시·자르기 draws with the tool that is picked, and 자르기 cuts the photo (2026-12-24)',async({page})=>{
 await open(page);const img=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=600;c.height=600;const x=c.getContext('2d');x.fillStyle='#678';x.fillRect(0,0,600,600);return c.toDataURL('image/png')});
 await seedState(page,{decks:[plainDeck('p','사진 덱')],cards:[{id:'p1',deckId:'p',type:'image',front:'',back:'답',frontMedia:['ph']}],media:{ph:{data:img}}});
 const t=page.locator(DECK+'[data-item-id="p"]');await t.locator('.tile-more').click();await t.locator('[data-action="open-deck"]').click();await page.locator('.cardrow [data-action="edit-card"]').first().click();await page.locator('dialog .photo-mark').first().click();
 const tool=page.locator('#annotateTool'),cv=page.locator('#annotateCanvas'),drag=async()=>{await cv.scrollIntoViewIfNeeded();const b=await cv.boundingBox();await page.mouse.move(b.x+20,b.y+20);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:5});await page.mouse.up()},size=()=>cv.locator('img').evaluate(i=>i.naturalWidth);
 expect(await size()).toBe(600);await tool.selectOption('crop');await drag();await expect.poll(size).toBeLessThan(400);
 await tool.selectOption('ellipse');await drag();await expect(cv.locator('svg ellipse')).toHaveCount(1);await expect(tool).toHaveValue('ellipse');await tool.selectOption('arrow');await drag();await expect(cv.locator('svg line')).toHaveCount(1);
});
test('전체 점검: AI로 만들기 — one card without an answer opens the editor at that card, with the deck name kept (2026-12-24)',async({page})=>{
 await open(page);await page.locator('[data-action="deck-attach"]:visible').last().click();await page.locator('#aiDeckName').fill('소흡 3/4주차');
 await page.locator('#aiPaste').fill(JSON.stringify([{type:'text',front:'하나',back:'가'},{type:'text',front:'둘',back:'나'},{type:'mcq',front:'정답 없는 문제',options:['가','나']}]));await page.locator('[data-action="ai-paste-go"]').click();
 await expect(page.locator('.bulk-card')).toHaveCount(3);await expect(page.locator('#toast')).toContainText('3번 카드');const last=page.locator('.bulk-card').nth(2);await expect(last.locator('[data-field="front"]').first()).toBeFocused();await expect(last).toBeInViewport();
 await last.locator('[data-cr-correct]').first().click();await page.locator('[data-action="bulk-save"]').click();await expect(page.locator('.cardrow')).toHaveCount(3);await expect(page.locator('#workName')).toHaveValue('소흡 3/4주차');
});

test('게임 화면: a page the phone opened again goes back to the game, 뒤로 가기 asks the game first, 로그아웃 waits for its last save (2026-12-31)',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/games/index.mjs*',r=>r.fulfill({contentType:'text/javascript',body:"export const GAMES=[{id:'t',name:'Test game',entry:'./t.mjs'}]"}));
 await page.route('**/games/t.mjs*',r=>r.fulfill({contentType:'text/javascript',body:"export function mount(host){const g=window.__g={mounts:(window.__g?.mounts||0)+1,steps:2,saved:false};host.innerHTML='<p id=\"gBox\">game</p>';return{back(){if(!g.steps)return false;g.steps--;return true},unmount(){return new Promise(r=>setTimeout(()=>{g.saved=true;r()},window.__slow||300))}}}"}));
 await open(page);await page.evaluate(()=>localStorage.setItem('dc-game-mode','1'));await page.reload();const box=page.locator('.game-host #gBox'),h1=page.locator('#main h1').first(),reload=async()=>{await page.waitForTimeout(400);await page.reload()};
 await expect(h1).toHaveText('홈');await navTo(page,'game');await expect(box).toBeVisible();await reload();await expect(box).toBeVisible();await expect(h1).toHaveText('게임');
 // one step back is the game's as long as it has one; then the site's. Pressed quickly one after the other they stay inside too (2027-01-02)
 const back=()=>page.evaluate(()=>history.back());await page.waitForTimeout(300);await page.evaluate(()=>{window.__g.steps=5});for(let i=4;i>=0;i--){await back();await expect.poll(()=>page.evaluate(()=>window.__g?.steps)).toBe(i);await page.waitForTimeout(60)}await expect(box).toBeVisible();await page.evaluate(()=>{window.__g.steps=2});await page.waitForTimeout(700);await back();await expect.poll(()=>page.evaluate(()=>window.__g.steps)).toBe(1);await expect(box).toBeVisible();await page.waitForTimeout(700);await back();await expect.poll(()=>page.evaluate(()=>window.__g.steps)).toBe(0);await expect(box).toBeVisible();await page.waitForTimeout(700);await back();await expect(h1).toHaveText('홈');
 // left on purpose: 홈 stays 홈
 await reload();await expect(h1).toHaveText('홈');await page.waitForTimeout(500);await expect(box).toHaveCount(0);
 // a page that keeps going down right after the game opens is not sent there for ever
 await navTo(page,'game');await expect(box).toBeVisible();for(let i=0;i<2;i++){await reload();await expect(box).toBeVisible()}await page.evaluate(()=>{const o=JSON.parse(sessionStorage.getItem('dc-in-game'));sessionStorage.setItem('dc-in-game',JSON.stringify({...o,n:3}))});await reload();await expect(h1).toHaveText('홈');await page.waitForTimeout(500);await expect(box).toHaveCount(0);
 // 로그아웃: the game is closed first and its last save waited for, but never for long; nothing opens it again meanwhile
 await navTo(page,'game');await expect(box).toBeVisible();
 expect(await page.evaluate(async()=>{const h=await import(new URL('./games-host.mjs',location.href).href),g=window.__g;const done=h.closeGame();await h.showGame();const again=!!document.querySelector('.game-host');await done;return{saved:g.saved,again}})).toEqual({saved:true,again:false});
 expect(await page.evaluate(async()=>{const h=await import(new URL('./games-host.mjs',location.href).href);h.setGameAccount('v2:guest');await h.showGame();window.__slow=60000;const t=Date.now();await h.closeGame(200);return{ms:Date.now()-t<1500,mounts:window.__g.mounts}})).toEqual({ms:true,mounts:2});
 expect(errors).toEqual([]);
});
test('뒤로 가기: the browser\'s back is one step inside the site — window, selection, study, folder, 홈 — and only 홈 leaves it (2026-12-25)',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(url.replace(/v2\/.*$/,'v2/manifest.webmanifest'));await open(page);
 await seedState(page,{folders:[{id:'f',name:'해부',parentId:null},{id:'g',name:'상지',parentId:'f'}],decks:[{...plainDeck('d','팔'),folderId:'g'}],cards:[1,2,3].map(i=>({...plainCard('c'+i,'d','문제 '+i),back:'답 '+i})),settings:{sort:'manual',layout:'list',theme:'system',gradingIndividual:true}});
 const begin=async()=>{const r=page.locator(DECK);await r.locator('.deck-total').click();await expect(r).toHaveClass(/study-open/);await go(r.locator('.study-what[data-mode="continue"]'))};const back=()=>page.evaluate(()=>history.back()),depth=()=>page.evaluate(()=>history.state?.dcBack||0),h1=page.locator('#main h1').first(),study=page.locator('.active-study'),openF=async n=>{await page.locator('.foldertile:not([data-recent]) .folder-open').filter({hasText:n}).click()};
 await expect.poll(depth).toBe(0);
 await openF('해부');await openF('상지');await expect(page.locator(DECK)).toHaveCount(1);await begin();await expect(study).toBeVisible();
 // a window first, then the card, then folder by folder
 await page.locator('.active-study [data-action="study-help"], .active-study [data-action="study-share"]').first().evaluate(e=>e.click());await page.waitForTimeout(300);const win=await page.locator('#modal').isVisible();if(win){await back();await expect(page.locator('#modal')).not.toBeVisible();await expect(study).toBeVisible()}
 await back();await expect(study).toHaveCount(0);await expect(page.locator(DECK)).toHaveCount(1);await page.waitForTimeout(700);
 await page.locator('[data-action="select-mode"]').first().click();await expect(page.locator('.selectionbar')).toBeVisible();await back();await expect(page.locator('.selectionbar')).toHaveCount(0);await expect(page.locator(DECK)).toHaveCount(1);await page.waitForTimeout(700);
 await back();await expect(page.locator('.foldertile').filter({hasText:'상지'})).toBeVisible();await back();await expect(h1).toHaveText('홈');await expect.poll(depth).toBe(0);
 // 설정 opened from a card: back to that card
 await openF('해부');await openF('상지');await begin();await expect(study).toBeVisible();await navTo(page,'settings');await expect(h1).toHaveText('설정');await back();await expect(study).toBeVisible();
 // the site's own way home leaves nothing to press back through: the next back leaves the site
 await page.locator('.active-study [data-action="study-exit"]').first().click();await page.locator('#brand').click();await expect(h1).toHaveText('홈');await expect.poll(depth).toBe(0);
 // unsaved work asks as usual, and staying keeps the page
 await openF('해부');await openF('상지');await page.locator(DECK+' [data-action="open-deck"]').evaluate(e=>e.click());await expect(page.locator('#workName')).toBeVisible();await page.locator('#workName').fill('팔 2');await back();await expect(page.locator('#modal')).toBeVisible();await back();await expect(page.locator('#modal')).not.toBeVisible();await expect(page.locator('#workName')).toHaveValue('팔 2');
 expect(errors).toEqual([]);
 await page.reload();await expect(h1).toHaveText('홈');await expect.poll(depth).toBe(0);await back();await expect.poll(()=>page.url()).toContain('manifest.webmanifest');
});
test('AI로 고치기: a card moves between the decks sent together — shown from → to, an unknown deck is reported, the record stays, one 실행 취소 brings it all back (2026-12-25)',async({page,context})=>{
 await context.grantPermissions(['clipboard-read','clipboard-write']);const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);
 const C=(id,d,front,x={})=>({...plainCard(id,d,front),back:front+' 답',...x}),run=(ids,i)=>({ids,i,mode:'continue',complete:false,visited:ids.slice(0,i+1),results:{},attempts:{},savedAt:1});
 await seedState(page,{decks:[plainDeck('a','심장'),plainDeck('b','폐'),plainDeck('c','신장')],cards:[C('a1','a','A1'),C('a2','a','A2',{star:true}),C('a3','a','A3'),C('a4','a','A4'),C('b1','b','B1'),C('b2','b','B2'),C('c1','c','C1')],ratings:{a2:'known',a4:'missed'},settings:{sort:'manual',layout:'list',theme:'system',sessions:{a:run(['a1','a2','a3','a4'],2),b:run(['b1','b2'],0)}}});
 const saved=()=>savedState(page),ids=(st,d)=>st.cards.filter(c=>c.deckId===d).map(c=>c.id).join(),toast=page.locator('#toast'),ok=page.locator('#modalOK'),was=await saved();
 await page.locator('[data-action="select-mode"]').first().click();for(const id of ['a','b'])await page.locator(DECK+'[data-item-id="'+id+'"] input[data-select]').check();await page.locator('.selectionbar [data-action="ai-fix-selected"]').click();
 await expect(page.locator('.ai-step[data-step="1"] small')).toContainText('옮겨');await page.locator('#fixAsk').fill('폐 카드는 폐 덱으로 옮겨 줘');await page.locator('#fixCopy').click();await expect(page.locator('.ai-step[data-step="3"]')).toHaveClass(/now/);expect(await page.evaluate(()=>navigator.clipboard.readText())).toContain('"moveTo"');
 // b2 is only listed with another deck's name: that is not a move
 await page.locator('#fixAnswer').fill(JSON.stringify([{id:'a2',moveTo:'폐',back:'새 답'},{id:'a1',moveTo:'신장'},{id:'a3',explanation:'해설',moveTo:'없는 덱'},{id:'a4',moveTo:'폐'},{id:'b1',moveTo:'심장'},{id:'b2',deck:'심장',explanation:'폐 해설'}]));await page.locator('#fixPaste').click();
 await expect(page.locator('.fix-group')).toHaveText(['심장 이동 3 · 수정 1','폐 이동 1 · 수정 1']);await expect(page.locator('.fix-item .fix-no')).toHaveText(['이동 #1','이동·수정 #2','이동 #4','#3','이동 #1','#2']);await expect(page.locator('.fix-move')).toHaveText(['심장 → 폐','심장 → 폐','폐 → 심장']);
 await expect(page.locator('.fix-error')).toHaveText([/신장.*같이 보낸 덱이 아니에요/,/없는 덱.*같이 보낸 덱이 아니에요/]);await expect(page.locator('.fix-item input').nth(0)).toBeDisabled();await expect(page.locator('.fix-item input').nth(3)).toBeChecked();
 await expect(page.locator('#fixCount')).toHaveText('고칠 카드 2장 · 옮길 카드 3장');await expect(ok).toHaveText('2장 고치고 3장 이동');await page.locator('.fix-item input').nth(4).uncheck();await expect(ok).toHaveText('2장 고치고 2장 이동');
 await ok.click();await expect(toast).toContainText('카드 2장을 고치고 2장을 옮겼어요.');await expect.poll(async()=>ids(await saved(),'b')).toBe('b1,b2,a2,a4');let st=await saved();const by=id=>st.cards.find(c=>c.id===id);
 expect(ids(st,'a')).toBe('a1,a3');expect(ids(st,'c')).toBe('c1');expect(by('a2').back).toBe('새 답');expect(by('a2').star).toBe(true);expect(by('a3').explanation).toBe('해설');expect(by('b2').explanation).toBe('폐 해설');expect(st.ratings).toEqual(was.ratings);expect(st.trash.length).toBe(0);
 expect([st.settings.sessions.a.ids,st.settings.sessions.a.i,st.settings.sessions.b.ids]).toEqual([['a1','a3'],1,['b1','b2','a2','a4']]);
 await toast.locator('button').click();await expect.poll(async()=>ids(await saved(),'a')).toBe('a1,a2,a3,a4');st=await saved();expect(ids(st,'b')).toBe('b1,b2');expect(st.cards.map(c=>[c.id,c.deckId,c.back,c.explanation||'',!!c.star])).toEqual(was.cards.map(c=>[c.id,c.deckId,c.back,c.explanation||'',!!c.star]));expect(st.ratings).toEqual(was.ratings);expect(st.settings.sessions).toEqual(was.settings.sessions);
 expect(errors).toEqual([]);
});
test('휴지통: only the list until 선택, then the same selecting as 홈 — the row ticks, the bar works, × or another page ends it (2026-12-25)',async({page})=>{
 await open(page);const day=864e5,entry=(id,name,ago=0)=>({id,deletedAt:Date.now()-ago*day,selection:[],folders:[],decks:[{item:plainDeck('d'+id,name),index:0}],cards:[{item:plainCard('c'+id,'d'+id,name+' 문제'),index:0,after:'',pos:1}],ratings:{},events:[]});
 await seedState(page,{decks:[plainDeck('k','남은 덱')],trash:[entry('a','가 덱'),entry('b','나 덱'),entry('c','다 덱',1)]});await navTo(page,'trash');
 const toggle=page.locator('.page-head .select-toggle'),rows=page.locator('.trash-row'),boxes=page.locator('input[data-trash-check]'),bar=page.locator('.trash-bar'),n=bar.locator('strong');
 await expect(rows).toHaveCount(3);await expect(boxes).toHaveCount(0);await expect(bar).toHaveCount(0);await expect(toggle).toHaveText('선택');await expect(toggle).toHaveAttribute('aria-expanded','false');
 await page.locator('.trash-body').first().click();await expect(page.locator('.trash-detail')).toContainText('가 덱 문제');
 // selecting folds the opened contents; a press on a row ticks it and opens nothing
 await toggle.click();await expect(toggle).toHaveAttribute('aria-expanded','true');await expect(boxes).toHaveCount(3);await expect(page.locator('.trash-detail')).toHaveCount(0);await expect(n).toHaveText('0개 선택');
 await page.locator('.trash-body').first().click();await expect(boxes.first()).toBeChecked();await expect(n).toHaveText('1개 선택');await expect(page.locator('.trash-detail')).toHaveCount(0);await boxes.first().click();await expect(n).toHaveText('0개 선택');
 await bar.locator('[data-action="select-mode"]').click();await expect(bar).toHaveCount(0);await expect(boxes).toHaveCount(0);await expect(toggle).toHaveAttribute('aria-expanded','false');
 // another page ends it
 await toggle.click();await rows.first().locator('.trash-kind').click();await expect(n).toHaveText('1개 선택');await navTo(page,'favorites');await navTo(page,'trash');await expect(boxes).toHaveCount(0);await expect(bar).toHaveCount(0);
 // as on 홈: after the bar's work the mode stays with nothing picked; an empty 휴지통 has no 선택
 await toggle.click();await rows.first().locator('.trash-body').click();await page.locator('[data-action="trash-restore-selected"]').click();await expect(rows).toHaveCount(2);await expect(n).toHaveText('0개 선택');
 await page.setViewportSize({width:390,height:844});const head=await page.locator('.page-head').evaluate(h=>({tops:[...h.children].map(c=>{const r=c.getBoundingClientRect();return Math.round(r.top+r.height/2)}),right:Math.max(...[...h.children].map(c=>c.getBoundingClientRect().right)),wide:document.documentElement.scrollWidth}));
 expect(Math.max(...head.tops)-Math.min(...head.tops)).toBeLessThan(6);expect(head.right).toBeLessThanOrEqual(390);expect(head.wide).toBeLessThanOrEqual(390);
 await page.locator('[data-action="trash-select-all"]').click();await expect(n).toHaveText('2개 선택');await page.locator('[data-action="trash-purge-selected"]').click();await page.locator('#modalOK').click();
 await expect(page.locator('#main .empty')).toBeVisible();await expect(toggle).toHaveCount(0);await expect(bar).toHaveCount(0);await expect(page.locator('[data-action="empty-trash"]')).toBeDisabled();
});
test('휴지통: decks and cards are picked one by one out of a deletion and only those come back; one press brings a single one (2026-12-28)',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:390,height:844});await open(page);const card=(id,d,i)=>({item:plainCard(id,d,id+' 문제'),index:i,after:'',pos:i%4+1}),entry={id:'e',deletedAt:Date.now(),selection:[],folders:[{item:{id:'f',name:'해부 폴더',parentId:null,color:'none'},index:0}],decks:['x','y','z'].map((d,i)=>({item:{...plainDeck(d,d+' 덱'),folderId:'f'},index:i})),cards:['x','y','z'].flatMap((d,k)=>[1,2,3,4].map((n,i)=>card(d+n,d,k*4+i))),ratings:{},events:[]};
 await seedState(page,{decks:[],cards:[],trash:[entry]});await navTo(page,'trash');await page.locator('.trash-body').click();const heads=page.locator('.td-deck-head'),bar=page.locator('.td-bar');await expect(heads).toHaveCount(3);await expect(page.locator('.td-item')).toHaveCount(0);
 // a deck's name opens its cards; two of them are picked, with a whole other deck
 await heads.nth(0).locator('[data-action="td-deck"]').click();await expect(page.locator('.td-item')).toHaveCount(4);for(const i of [1,3])await page.locator('.td-item input').nth(i).click();await expect(bar).toContainText('카드 2장');await expect(heads.nth(0).locator('input')).toHaveAttribute('data-part','');
 await heads.nth(1).locator('input').click();await expect(bar).toContainText('덱 1개 · 카드 6장');const fit=await page.evaluate(()=>document.documentElement.scrollWidth);expect(fit).toBeLessThanOrEqual(390);
 await bar.locator('[data-action="td-restore"]').click();await expect(page.locator('#toast')).toContainText('‘y 덱’ 덱을 복구했어요 · 카드 2장을 ‘x 덱’ 덱으로 복구했어요. 폴더는 아직 휴지통에');
 // what is left stays open: z whole and two cards of x, each with its own 복구
 await expect(page.locator('.trash-row')).toHaveCount(1);await expect(page.locator('.trash-detail')).toBeVisible();await expect(page.locator('.td-item')).toHaveCount(6);await page.locator('.td-item').filter({hasText:'x1 문제'}).locator('[data-action="td-restore-one"]').click();await expect(page.locator('#toast')).toContainText('카드 1장을 ‘x 덱’ 덱으로');await expect(page.locator('.td-item')).toHaveCount(5);
 await navTo(page,'home');await expect(page.locator('.deckgrid[data-group="deck"] .decktile')).toHaveCount(2);await expect(page.locator('.decktile[data-item-id="x"] .deck-total')).toContainText('/ 3');await expect(page.locator('.decktile[data-item-id="y"] .deck-total')).toContainText('/ 4');
 // everything left, by the box at the top: the entry is gone
 await navTo(page,'trash');if(!await page.locator('.trash-detail').count())await page.locator('.trash-body').click();await page.locator('.td-all input').click();await page.locator('[data-action="td-restore"]').click();await expect(page.locator('#main .empty')).toBeVisible();await navTo(page,'home');await expect(page.locator('.foldertile')).toHaveCount(1);expect(errors).toEqual([])});
test('카드 편집: text pasted from a page or document keeps only its bold, italic, lines, lists and tables; text copied in the editor keeps its colours (2026-12-25)',async({page})=>{
 await open(page);await make(page,'deck','붙여넣기 덱');await startEditor(page);const front=page.locator('#frontEditor'),back=page.locator('#backEditor');
 const paste=(html,text='')=>page.evaluate(([html,text])=>{const d=new DataTransfer();d.setData('text/html',html);d.setData('text/plain',text);document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))},[html,text]);
 const put=async(html,text)=>{await front.evaluate(e=>{e.innerHTML=''});await front.focus();await paste(html,text);return (await front.innerHTML()).replace(/&nbsp;/g,' ')};
 // Google Docs: a <b> that is not bold around everything, the weight in CSS
 expect(await put('<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><p style="line-height:1.38"><span style="font-size:18pt;font-family:Arial;color:#ff0000;background-color:#ffff00;font-weight:700">굵게</span><span style="font-size:11pt;font-weight:400;color:#000"> 보통 </span><span style="font-style:italic;font-weight:400">기울임</span></p><br><p><span style="font-weight:400;text-decoration:underline">밑줄</span><span style="font-size:0.6em;vertical-align:super">2</span></p></b>'))
  .toBe('<div><b>굵게</b> 보통 <i>기울임</i></div><div><br></div><div><u>밑줄</u><sup>2</sup></div>');
 // a web page: headings, links, marks, scripts; the line ends of the source are only spaces
 expect(await put('<html><body>\n<!--StartFragment--><style>p{color:red}</style><p style="color:red">H<sub>2</sub>O 는\n <mark>물</mark>이고 <a href="https://x.test" style="text-decoration:underline">링크</a></p>\n<ul><li>하나<ul><li>안쪽</li></ul></li><li><p>둘</p></li></ul><img src="x" onerror="window.__bad=1"><!--EndFragment-->\n</body></html>'))
  .toBe('<div>H<sub>2</sub>O 는 물이고 링크</div><ul><li>하나<ul><li>안쪽</li></ul></li><li>둘</li></ul>');expect(await page.evaluate(()=>window.__bad)).toBeUndefined();
 // Word: a list written as paragraphs
 expect(await put("<p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>1.<span>&nbsp;&nbsp; </span></span><b>첫째<o:p></o:p></b></p><p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>2.</span>둘째</p>")).toBe('<ol><li><b>첫째</b></li><li>둘째</li></ol>');
 // inside a line it stays in the line, braces untouched; a table becomes the site's own table
 expect(await put('<span style="color:#00f;font-size:30px">답은 {{크론병}}</span>')).toBe('답은 {{크론병}}');
 await put('<table style="color:red"><tr><th>구분</th><th>값</th></tr><tr><td><p>K</p></td><td>5.9</td></tr></table>');expect((await front.innerText()).trim().split('\n').filter(Boolean)).toEqual(['| 구분 | 값 |','|---|---|','| K | 5.9 |']);
 expect(await put('','그냥 글')).toBe('그냥 글');
 // the editor's own text, copied and cut: colours and sizes come along
 await front.evaluate(e=>{e.innerHTML=''});await front.focus();await page.evaluate(()=>{document.execCommand('insertHTML',false,'앞 <span style="color: rgb(200, 0, 0); font-size: 20px;">빨강 글</span> 뒤')});
 const take=type=>page.evaluate(type=>{const span=document.querySelector('#frontEditor span'),d=new DataTransfer(),r=document.createRange();r.selectNodeContents(span);getSelection().removeAllRanges();getSelection().addRange(r);span.dispatchEvent(new ClipboardEvent(type,{clipboardData:d,bubbles:true,cancelable:true}));window.__clip=d;return d.getData('text/plain')},type),drop=()=>page.evaluate(()=>document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:window.__clip,bubbles:true,cancelable:true})));
 for(const type of ['copy','cut']){expect(await take(type)).toBe('빨강 글');await expect(front).toHaveText(type==='copy'?'앞 빨강 글 뒤':/^앞\s+뒤$/);await back.fill('');await back.focus();await drop();await expect(back).toHaveText('빨강 글');expect(await back.locator('[style]').first().evaluate(e=>[getComputedStyle(e).color,getComputedStyle(e).fontSize])).toEqual(['rgb(200, 0, 0)','20px'])}
 await save(page);await expect(page.locator('.cardrow')).toHaveCount(1);
});
// ── 사진은 필요할 때만 (2026-12-25): a library as another device saved it — the text is here, the photos are only on the server (window.__dcPhotos.source plays it)
async function farLibrary(page,{n=4,delay=0,av=false}={}){return page.evaluate(async({n,delay,av})=>{
 const shot=i=>{const c=document.createElement('canvas');c.width=300;c.height=200;const g=c.getContext('2d');g.fillStyle='hsl('+i*70+' 60% 60%)';g.fillRect(0,0,300,200);return c.toDataURL('image/png')},hash=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].map(b=>b.toString(16).padStart(2,'0')).join('');
 const data=[];for(let i=0;i<n;i++)data.push(av&&i===1?'data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4':shot(i+1));const keys=await Promise.all(data.map(hash));window.__asked=[];window.__net=true;window.__keys=keys;
 const by=Object.fromEntries(keys.map((k,i)=>[k,data[i]]));window.__dcPhotos.source('mine',Object.fromEntries(keys.map(k=>[k,[k]])),async k=>{window.__asked.push(keys.indexOf(k));await new Promise(r=>setTimeout(r,delay));if(!window.__net)throw Error('offline');return{data:by[k]}});
 const deck=(id,name)=>({id,name,folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false}}),card=(i,d)=>({id:'c'+i,deckId:d,type:'text',front:'문제 '+i,back:'답 '+i,frontMedia:[keys[i]],backMedia:[]});
 const st={schema:2,folders:[],decks:[deck('d1','먼 덱'),deck('d2','다른 덱')],cards:keys.map((_,i)=>card(i,i<n-1?'d1':'d2')),ratings:{},events:[],trash:[],media:Object.fromEntries(keys.map(k=>[k,{cold:true}])),settings:{layout:'grid',autoCorrectQuiz:false}};
 window.__dcBootSim.start({decks:null},'v2:sim');await window.__dcBootSim.finish(st,'v2:sim');return keys},{n,delay,av})}
const onDevice=page=>page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const q=r.result.transaction('data').objectStore('data').getAllKeys(IDBKeyRange.bound('m:','m;'));q.onsuccess=()=>ok(q.result.map(k=>window.__keys?window.__keys.indexOf(k.slice(2)):k).sort())}}));
test('사진은 필요할 때만: the study opens at once with the text, its photos follow; only the opened deck is received (2026-12-25)',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);await farLibrary(page,{n:5,delay:900});await expect(page.locator('#main h1')).toHaveText('홈');expect(await page.evaluate(()=>window.__asked)).toEqual([]);
 const t0=Date.now();await go(page.locator('.decktile').filter({hasText:'먼 덱'}).locator('[data-action="study"][data-mode="continue"]'));await expect(page.locator('.active-study')).toContainText('문제 0');
 const img=page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question .study-question-body img');await expect(img).toHaveAttribute('src',/^data:image\/svg.*#cold-/);expect(Date.now()-t0).toBeLessThan(3000);
 await expect(img).toHaveAttribute('src',/^data:image\/png/);await expect.poll(()=>img.evaluate(i=>i.complete&&i.naturalWidth)).toBe(300);
 // the photo has its size and the card fits the screen again
 await expect.poll(()=>page.evaluate(()=>{const q=document.querySelector('.active-study .question');return q.scrollHeight-q.clientHeight})).toBeLessThanOrEqual(2);
 await expect.poll(()=>onDevice(page)).toEqual([0,1,2,3]);expect(await page.evaluate(()=>window.__asked.includes(4))).toBe(false);
 // the next cards are ready: their photo is there with the card
 await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await expect(page.locator('.active-study')).toContainText('문제 1');await expect(img).toHaveAttribute('src',/^data:image\/png/);
 // the study record is kept, the library names every photo
 const saved=()=>page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const g=r.result.transaction('data').objectStore('data').get('v2:sim');g.onsuccess=()=>ok(g.result&&[g.result.ratings.c0,g.result.__mediaKeys.length,Object.keys(g.result.media).length])}}));await page.locator('.active-study [data-action="study-exit"]').first().evaluate(e=>e.click());await expect.poll(saved).toEqual(['known',5,0]);
});
test('사진은 필요할 때만: without internet the received deck shows its photos, another says it waits for the internet and gets them when it is back (2026-12-25)',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);await farLibrary(page,{n:4});const study=t=>go(page.locator('.decktile').filter({hasText:t}).locator('[data-action="study"][data-mode="continue"]')),img=page.locator('.active-study .question .study-question-body img').first();
 await study('먼 덱');await expect.poll(()=>onDevice(page)).toEqual([0,1,2]);await page.evaluate(()=>{window.__net=false});
 await navTo(page,'home');await study('다른 덱');await expect(page.locator('.active-study')).toContainText('문제 3');await expect(img).toHaveAttribute('src',/%EC%9D%B8%ED%84%B0%EB%84%B7.*#cold-/);
 await page.evaluate(()=>{window.__net=true;window.dispatchEvent(new Event('online'))});await expect(img).toHaveAttribute('src',/^data:image\/png/);
 // what needs the real photo fails with words, never leaves one out
 await navTo(page,'settings');await expect(page.locator('[data-photo-count]')).toContainText('4장을 모두');
});
test('사진은 필요할 때만: 설정 › 모두 받기, the backup and JSON hold every photo (2026-12-25)',async({page})=>{
 await open(page);const keys=await farLibrary(page,{n:4,delay:30});await navTo(page,'settings');const count=page.locator('[data-photo-count]');await expect(count).toHaveText('사진 4장 중 0장을 이 기기에 받았어요. 나머지는 그 덱을 열 때 받아요.');
 let[dl]=await Promise.all([page.waitForEvent('download'),page.locator('[data-action="export"]').click()]);const b=JSON.parse((await import('node:fs')).readFileSync(await dl.path(),'utf8'));expect(Object.keys(b.media).sort()).toEqual([...keys].sort());expect(Object.values(b.media).every(v=>/^data:image\/png/.test(v.data)&&!v.cold)).toBe(true);
 await page.evaluate(()=>{window.__net=false;for(const k of window.__keys)window.__dcPhotos.onDisk.delete(k)});
 await page.reload();await open(page);await farLibrary(page,{n:4,delay:30});await navTo(page,'settings');await expect(count).toContainText('4장을 모두');
});
test('사진은 필요할 때만: 모두 받기 and a sound that arrives late (2026-12-25)',async({page})=>{
 await open(page);await farLibrary(page,{n:4,delay:500,av:true});await navTo(page,'settings');await page.locator('[data-action="photos-all"]').click();await expect(page.locator('[data-action="photos-all"]')).toHaveText('받는 중…');await expect(page.locator('[data-photo-count]')).toContainText('4장을 모두');await expect(page.locator('[data-action="photos-all"]')).toHaveCount(0);
 await navTo(page,'home');await go(page.locator('.decktile').filter({hasText:'먼 덱'}).locator('[data-action="study"][data-mode="continue"]'));await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();
 await expect(page.locator('.active-study')).toContainText('문제 1');await expect(page.locator('.active-study audio')).toHaveCount(1);await expect(page.locator('.active-study img[src*="#cold-"]')).toHaveCount(0);
});
test('사진은 필요할 때만: 덱 편집 — cropping a photo that is still on the server works on the real photo (2026-12-25)',async({page})=>{
 await open(page);const keys=await farLibrary(page,{n:3,delay:200});await press(page.locator('.decktile').filter({hasText:'먼 덱'}).locator('[data-action="open-deck"]').first());
 await expect(page.locator('.cardrow .thumb').first()).toHaveAttribute('src',/^data:image\/png/);
 // as if memory had let it go meanwhile: 표시·자르기 › 회전 turns the real 300×200 photo, not the box that stands in for it
 await page.locator('.cardrow').nth(1).locator('[data-action="edit-card"]').click();await page.locator('[data-quick-annotate="front"]').click();const img=page.locator('.annotation-panel img');await expect(img).toHaveAttribute('src',/^data:image\/png/);
 await page.locator('[data-action="rotate-image"]').click();await expect.poll(()=>img.evaluate(i=>[i.naturalWidth,i.naturalHeight])).toEqual([200,300]);
});
test('사진은 필요할 때만: a picture given by its internet address shows after the page is opened again and is not listed as a photo (2026-12-25)',async({page})=>{
 const url='https://example.com/a.png';await page.route(url,r=>r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')}));await open(page);
 const put=()=>page.evaluate(async url=>{const st={schema:2,folders:[],decks:[{id:'d1',name:'주소 덱',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false}}],cards:[{id:'c0',deckId:'d1',type:'text',front:'문제 0',back:'답',frontMedia:[url],backMedia:[]}],ratings:{},events:[],trash:[],media:{},settings:{layout:'grid'}};
  const db=await new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>ok(r.result)});await new Promise(ok=>{const t=db.transaction('data','readwrite');t.objectStore('data').put({...st,__mediaKeys:[url]},'v2:guest');t.oncomplete=ok});db.close()},url);
 await put();await page.reload();await expect(page.locator('.decktile')).toHaveCount(1);await go(page.locator('.decktile [data-action="study"][data-mode="continue"]'));await expect(page.locator('.active-study .question .study-question-body img').first()).toHaveAttribute('src',url);
 await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();
 await expect.poll(()=>page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const g=r.result.transaction('data').objectStore('data').get('v2:guest');g.onsuccess=()=>ok([g.result.ratings.c0,g.result.__mediaKeys||[]])}}))).toEqual(['known',[]])
});
test('nothing lies over the photo while the question is read: the hidden explanation table shows no scroll bar, and a wide table fits its column',async({page})=>{
 await page.setViewportSize({width:1710,height:890});await open(page);const head=['이름','타입','특성','숨겨진 특성','진화','분류','키','몸무게','도감 번호','경험치 유형'],table='| '+head.join(' | ')+' |\n|'+'---|'.repeat(head.length)+'\n| '+head.map(()=>'벌레 비행').join(' | ')+' |';
 const px='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',k=await page.evaluate(async d=>(await import('./model.mjs')).hash(d),px);
 await seedState(page,{media:{[k]:{data:px}},settings:{sort:'manual',layout:'grid',theme:'system'},decks:[{id:'d1',name:'사진 덱',folderId:null,color:'none'}],cards:[{id:'c0',deckId:'d1',type:'image',front:'',back:'버터플',frontMedia:[k],backMedia:[],explanation:table}]});
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));
 const warm=page.locator('.sx-warm .text-table-wrap');await expect(warm).toBeAttached();expect(await warm.evaluate(e=>({x:getComputedStyle(e).overflowX,wide:e.scrollWidth>e.clientWidth}))).toEqual({x:'hidden',wide:true});
 await page.locator('[data-action="study-submit"]').click();const shown=page.locator('.sx-panel .text-table-wrap');await expect(shown).toHaveClass(/is-tight/);expect(await shown.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1)
});
test('box tiles keep every tool on one line, and pages keep one width whether they scroll or not',async({page})=>{
 await page.setViewportSize({width:1280,height:800});await open(page);await seedState(page,{settings:{sort:'manual',layout:'grid',theme:'system'},decks:[{id:'d1',name:'덱',folderId:null,color:'none',description:'설명이 있는 덱'},{id:'d2',name:'둘째',folderId:null,color:'none'}],cards:['d1','d2'].map((d,i)=>({id:'c'+i,deckId:d,type:'text',front:'q',back:'a',frontMedia:[],backMedia:[]}))});
 for(const t of await page.locator('.decktile:not([data-recent])').all())expect(await t.evaluate(e=>new Set([...e.querySelectorAll('.deck-intro .icon:not(.grip)')].filter(b=>b.offsetWidth).map(b=>Math.round(b.getBoundingClientRect().top))).size)).toBe(1);
 const strip=()=>page.evaluate(()=>getComputedStyle(document.documentElement).scrollbarGutter);expect(await strip()).toBe('stable');await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"][data-id="d2"]'));await expect(page.locator('.active-study')).toBeVisible();expect(await strip()).toBe('auto') // a study (and a game) fills the window
});
test('the finished screen does not call a card studied before 미학습',async({page})=>{
 await open(page);await seedState(page,{settings:{sort:'manual',layout:'grid',theme:'system'},decks:[{id:'d1',name:'덱',folderId:null,color:'none'}],cards:[0,1,2].map(i=>({id:'c'+i,deckId:'d1',type:'text',front:'q'+i,back:'a',frontMedia:[],backMedia:[]})),ratings:{c0:'known'}});
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));for(const r of ['known','missed']){await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="'+r+'"]').click()}
 await expect(page.locator('.summary-stats')).toHaveText('전체3장암기 완료2장오답1장미학습0장')
});
const quizState=(ratings={},grading='batch',n=6)=>({settings:{sort:'manual',layout:'grid',theme:'system',gradingIndividual:1},decks:[{id:'d1',name:'덱',folderId:null,color:'none',studySettings:{gradingMode:grading,random:false}}],cards:Array.from({length:n},(_,i)=>({id:'c'+i,deckId:'d1',type:'text',front:'문제 '+i,back:'답 '+i,frontMedia:[],backMedia:[]})),ratings});
const runDeck=(page,mode)=>go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="'+mode+'"]'));
test('시험 모드: answers written at a steady pace are still there after a reload, and deleting the last question does not hand the exam in',async({page})=>{
 await open(page);await seedState(page,quizState());await runDeck(page,'continue');
 for(let i=0;i<4;i++){await expect(page.locator('.active-study .question')).toContainText('문제 '+i);await page.locator('#studyAnswer').fill('내 답 '+i);await page.waitForTimeout(1200);if(i<3)await page.locator('.study-batch-next').click()}
 await page.waitForTimeout(1600);await page.reload();await expect(page.locator('.active-study .question')).toContainText('문제 3');await expect(page.locator('#studyAnswer')).toHaveValue('내 답 3');
 for(let i=2;i>=0;i--){await page.locator('[data-action="study-prev"]').first().click();await expect(page.locator('#studyAnswer')).toHaveValue('내 답 '+i)}
 await page.locator('.study-jump-open').click();await page.locator('[data-action="study-jump"][data-index="5"]').click();await expect(page.locator('.active-study .question')).toContainText('문제 5');await page.locator('#studyAnswer').fill('끝');
 await act(page,'study-delete');await page.locator('#modalOK').click();await expect(page.locator('.active-study .question')).toContainText('문제 4');await expect(page.locator('.batch-head')).toHaveCount(0);
 await page.locator('#toast button').click();await expect(page.locator('.active-study .question')).toContainText('문제 5');await expect(page.locator('#studyAnswer')).toHaveValue('끝')
});
test('오답 복습 goes on as it was after a reload, and ▶ after it keeps the deck\'s order',async({page})=>{
 await open(page);await seedState(page,quizState({c1:'missed',c2:'missed',c4:'missed'},'individual'));await runDeck(page,'missed');
 await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await expect(page.locator('.study-jump-open')).toContainText('2 / 3');await page.waitForTimeout(1200);
 await page.reload();await expect(page.locator('.study-jump-open')).toContainText('2 / 3');await expect(page.locator('.active-study .question')).toContainText('문제 2');
 await page.locator('[data-action="study-exit"]').click();await runDeck(page,'continue');await expect(page.locator('.active-study .question')).toContainText('문제 0');await expect(page.locator('.study-jump-open')).toContainText('1 / 6')
});
test('뒤로 가기 closes the card list before it leaves the study',async({page})=>{
 await open(page);await seedState(page,quizState({},'individual'));await runDeck(page,'continue');await page.locator('.study-jump-open').click();await expect(page.locator('#jumpSearch')).toBeVisible();await page.waitForTimeout(700);
 await page.goBack();await expect(page.locator('#jumpSearch')).toHaveCount(0);await expect(page.locator('.active-study')).toBeVisible();await page.waitForTimeout(800);await page.goBack();await expect(page.locator('.active-study')).toHaveCount(0)
});
/* 정답·해설 글씨 크기 통일 (user 2026-12-26 '답 글씨 크기가 작아졌다 커졌다 왔다갔다') */
for(const [w,h] of [[1710,890],[390,760]])test('주관식 정답: one text size whatever the photo or the explanation, as long as it fits one line ('+w+')',async({page})=>{
 await page.setViewportSize({width:1200,height:890});await open(page);
 const px='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',k=await page.evaluate(async d=>(await import('./model.mjs')).hash(d),px),L='이 구조물은 앞쪽에서 뒤쪽으로 지나간다. ';
 const cards=[{back:'간'},{back:'Flexor carpi radialis'},{back:'위팔두갈래근의 긴갈래'},{front:L.repeat(8),back:'위팔근',explanation:'짧은 해설'},{type:'image',front:'',back:'버터플',frontMedia:[k],explanation:L.repeat(60)},{type:'image',front:'이름은?',back:'Flexor carpi radialis',frontMedia:[k]}].map((c,i)=>({id:'c'+i,deckId:'d1',type:'text',front:'문제?',frontMedia:[],backMedia:[],...c}));
 await seedState(page,{media:{[k]:{data:px}},settings:{sort:'manual',layout:'grid',theme:'system'},decks:[{id:'d1',name:'답 덱',folderId:null,color:'none'}],cards});await page.setViewportSize({width:w,height:h});
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));const R='.active-study>.study-stage:not(.swipe-peek-stage)>.question ',ans=[],exp=[];
 for(const c of cards){await page.locator('[data-action="study-submit"]').first().click();await expect(page.locator(R+'.img-answer')).toHaveText(c.back);ans.push(await page.locator(R+'.img-answer').evaluate(e=>getComputedStyle(e).fontSize));if(c.explanation&&w>850)exp.push(await page.locator(R+'.sx-panel .explanation-text').evaluate(e=>getComputedStyle(e).fontSize));await page.locator('[data-action="study-rate"][data-rating="known"]').first().click();if(c!==cards.at(-1))await expect(page.locator(R+'.img-answer')).toHaveCount(0)}
 expect(new Set(ans).size,ans.join()).toBe(1);expect(new Set(exp).size,exp.join()).toBeLessThanOrEqual(1)
});
/* 보인 답은 커지지 않는다 (user 2026-12-26 '공개될 때 작았다가 커지기도 하네'): 카드가 넓어져도(게임 칸·메뉴), 다시 그려도, 해설을 접고 펴도 같은 크기. 접은 채로도 문제·답 글씨가 편 것과 같다. */
test('주관식 정답: an answer on screen never gets bigger — wider card, redraw, explanation folded or open (2026-12-26)',async({page})=>{
 await page.setViewportSize({width:1710,height:890});await open(page);const LONG='Descending branch of the lateral circumflex femoral artery and vein',Q='.active-study>.study-stage:not(.swipe-peek-stage)>.question';
 await seedState(page,{media:{},settings:{sort:'manual',layout:'grid',theme:'system'},decks:[{id:'d1',name:'답 덱',folderId:null,color:'none'}],cards:[LONG,'위팔근','Flexor carpi radialis','Tongue'].map((back,i)=>({id:'c'+i,deckId:'d1',type:'text',front:'이 구조물의 이름은?',back,frontMedia:[],backMedia:[],explanation:'| 항목 | 내용 |\n|---|---|\n| 설명 | '+'해설이 있는 카드. '.repeat(12)+' |'}))});
 await page.evaluate(()=>{document.querySelector('#main').style.maxWidth='900px'});await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await page.waitForTimeout(500);
 const px=()=>page.locator(Q+' .img-answer').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)),ask=()=>page.locator(Q+' :is(.prompt:not(.img-answer),.sq-q)').first().evaluate(e=>getComputedStyle(e).fontSize);
 await page.locator('[data-action="study-submit"]').first().click();await page.waitForTimeout(80);const a=await px();
 await page.evaluate(()=>{document.querySelector('#main').style.maxWidth=''});await page.waitForTimeout(900);expect(await px(),'wider card').toBe(a);
 await page.keyboard.press('KeyS');await page.waitForTimeout(500);expect(await px(),'drawn again').toBe(a);
 const next=async()=>{await page.locator('[data-action="study-rate"][data-rating="known"]').first().click();await expect(page.locator(Q+' .img-answer')).toHaveCount(0);await page.waitForTimeout(400);const q=await ask();await page.locator('[data-action="study-submit"]').first().click();await page.waitForTimeout(700);return[q,await ask(),await px()].join()};
 const open1=await next();await page.locator(Q+' .sx-fold').click();await page.waitForTimeout(900);expect([await ask(),await ask(),await px()].join(),'folded').toBe(open1);
 expect(await next(),'next card, folded').toBe(open1);await page.locator(Q+' .sx-fold').click();await page.waitForTimeout(900);expect([await ask(),await ask(),await px()].join(),'open again').toBe(open1);
 expect(await next(),'next card, open').toBe(open1)
});
/* 두 줄이 되는 답은 한 줄에 들어갈 만큼만 줄이고, 아주 긴 답은 26px(폰 19px)에서 멈춘다 (user 2026-12-26). 공개 전에 정해지고, 나오는 동안 카드 끝에 잘리지 않는다. */
for(const [w,h,floor] of [[1710,890,26],[390,760,19]])test('주관식 정답: shrinks to one line, stops at a floor, and is whole from the first frame it shows ('+w+')',async({page})=>{
 await page.setViewportSize({width:1200,height:890});await open(page);
 const px='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',k=await page.evaluate(async d=>(await import('./model.mjs')).hash(d),px),wide=w>850;
 const cards=[{back:'방광',lines:1},{back:wide?'Cochlear branch of vestibulocochlear nerve':'Extensor carpi radialis br',lines:1,small:1},{back:'Lateral cutaneous branch of the anterior ramus of the intercostal nerve that supplies the skin of the axilla',floor:1}].map((c,i)=>({c,card:{id:'c'+i,deckId:'d1',type:'image',front:'이 구조물의 이름은?',back:c.back,frontMedia:[k],backMedia:[],explanation:'해설이 있는 카드. '.repeat(20)}}));
 await seedState(page,{media:{[k]:{data:px}},settings:{sort:'manual',layout:'grid',theme:'system'},decks:[{id:'d1',name:'답 덱',folderId:null,color:'none'}],cards:cards.map(x=>x.card)});await page.setViewportSize({width:w,height:h});
 await go(page.locator('.decktile:not([data-recent]) [data-action="study"][data-mode="continue"]'));await page.waitForTimeout(400);
 for(const {c} of cards){const o=await page.evaluate(async()=>{const Q='.active-study>.study-stage:not(.swipe-peek-stage)>.question',sizes=new Set();let cut=0;document.querySelector('[data-action="study-submit"]').click();const t0=performance.now();
   await new Promise(ok=>{const f=()=>{const q=document.querySelector(Q),e=q?.querySelector('.img-answer');if(e){sizes.add(getComputedStyle(e).fontSize);if(+getComputedStyle(e.closest('.img-answer-main')).opacity>.02){const b=e.getBoundingClientRect().bottom;for(const x of [q,q.querySelector('.study-question-body')])if(getComputedStyle(x).overflowY!=='visible')cut=Math.max(cut,b-x.getBoundingClientRect().bottom)}}performance.now()-t0<900?requestAnimationFrame(f):ok()};f()});
   const e=document.querySelector(Q+' .img-answer'),g=document.createRange();g.selectNodeContents(e);return{sizes:[...sizes],cut:Math.round(cut),lines:new Set([...g.getClientRects()].map(r=>Math.round(r.top/6))).size}});
  expect(o.sizes,c.back).toHaveLength(1);expect(o.cut,c.back).toBeLessThanOrEqual(1);const n=parseFloat(o.sizes[0]);if(c.lines)expect(o.lines,c.back+' '+n).toBe(1);if(c.small){expect(n).toBeLessThan(wide?32:24);expect(n).toBeGreaterThanOrEqual(floor)}if(c.floor)expect(n).toBeLessThanOrEqual(floor);
  await page.locator('[data-action="study-rate"][data-rating="known"]').first().click();if(c!==cards.at(-1).c)await expect(page.locator('.active-study>.study-stage:not(.swipe-peek-stage)>.question .img-answer')).toHaveCount(0)}
});

// ── 사진 한 장을 여러 카드가 쓰는 묶음 · 가림 칸 (2026-12-27) ──────────────────────────────────────────
const {deflateSync,crc32}=await import('node:zlib');
function bluePng(w=400,h=300,rgb=[20,60,200],name=()=>false){const raw=Buffer.alloc((w*3+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)raw.set(name(x/w,y/h)?[250,250,250]:rgb,y*(w*3+1)+1+x*3);const ch=(t,d)=>{const b=Buffer.alloc(12+d.length);b.writeUInt32BE(d.length,0);b.write(t,4,'latin1');d.copy(b,8);b.writeUInt32BE(crc32(b.subarray(4,8+d.length)),8+d.length);return b},hd=Buffer.alloc(13);hd.writeUInt32BE(w,0);hd.writeUInt32BE(h,4);hd[8]=8;hd[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),ch('IHDR',hd),ch('IDAT',deflateSync(raw)),ch('IEND',Buffer.alloc(0))])}
function zipBytes(files){const parts=[],dir=[];let at=0;for(const [name,b] of files){const n=Buffer.from(name),c=crc32(b),h=Buffer.alloc(30),d=Buffer.alloc(46);h.writeUInt32LE(0x04034b50,0);h.writeUInt32LE(c,14);h.writeUInt32LE(b.length,18);h.writeUInt32LE(b.length,22);h.writeUInt16LE(n.length,26);d.writeUInt32LE(0x02014b50,0);d.writeUInt32LE(c,16);d.writeUInt32LE(b.length,20);d.writeUInt32LE(b.length,24);d.writeUInt16LE(n.length,28);d.writeUInt32LE(at,42);parts.push(h,n,b);dir.push(d,n);at+=30+n.length+b.length}
 const size=dir.reduce((a,x)=>a+x.length,0),e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50,0);e.writeUInt16LE(files.length,8);e.writeUInt16LE(files.length,10);e.writeUInt32LE(size,12);e.writeUInt32LE(at,16);return Buffer.concat([...parts,...dir,e])}
const SPOTS=[.1,.42,.74],packCards=Array.from({length:6},(_,i)=>({type:'mcq',note:'사진 '+(i<3?1:2)+' 구조 '+(i%3+1),source:i<3?'상지':'하지',front:'',frontMedia:[{ref:i<3?'one':'two',masks:SPOTS.map((y,k)=>({x:.6,y,w:.3,h:.16,kind:k===i%3?'ask':'hide'}))}],options:['가가','나나','다다'],correctIndices:[i%3]})),nameAt=(x,y)=>x>.7&&x<.88&&SPOTS.some(t=>y>t+.04&&y<t+.12),packLib={one:bluePng(400,300,[20,60,200],nameAt),two:bluePng(400,300,[20,150,60],nameAt)};
const packZip=()=>zipBytes([['cards.json',Buffer.from(JSON.stringify({mediaLibrary:{one:'media/one.png',two:'media/two.png'},cards:packCards}))],['media/one.png',packLib.one],['media/two.png',packLib.two]]),packJson=()=>Buffer.from(JSON.stringify({mediaLibrary:Object.fromEntries(Object.entries(packLib).map(([k,b])=>[k,'data:image/png;base64,'+b.toString('base64')])),cards:packCards}));
const dropBytes=(page,name,buf)=>page.evaluate(async({name,b64})=>{const b=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),dt=new DataTransfer();dt.items.add(new File([b],name));const t=document.querySelector('#main');for(const type of ['dragenter','dragover','drop'])t.dispatchEvent(new DragEvent(type,{dataTransfer:dt,bubbles:true,cancelable:true}))},{name,b64:buf.toString('base64')});
const devicePhotos=page=>page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const g=r.result.transaction('data').objectStore('data').getAllKeys();g.onsuccess=()=>{r.result.close();ok(g.result.filter(k=>String(k).startsWith('m:')).length)}}}));
// the colour of the shown photo in each box: the small square where the name (a light bar, .7 to .88) begins, clear of the ?, and further on, where the name was
const boxColors=page=>page.evaluate(async spots=>{const im=document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question img.covered-photo')||document.querySelector('.active-study .question img.covered-photo');await im.decode();const c=document.createElement('canvas');c.width=400;c.height=300;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,400,300);const at=(x,y)=>{const [r,gr,b]=g.getImageData(400*x,300*(y+.08),1,1).data;return r>240&&gr>240&&b>240?'white':r>240&&gr>200?'pink':'photo'};return spots.map(y=>{const a=at(.704,y);return at(.8,y)==='white'?a==='white'?'photo':'name':a==='photo'?'gone':a})},SPOTS);
test('묶음: a ZIP on the home screen shows what is inside, becomes decks by source with two photos, and JSON after it adds no photo',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);await dropBytes(page,'해부.zip',packZip());const look=page.locator('dialog[open] .pack-look');await expect(look).toContainText('카드 6장 · 사진 2장');await expect(look.locator('.pack-shot img')).toHaveCount(2);
 await expect.poll(()=>look.locator('.pack-shot img').evaluateAll(l=>l.every(i=>i.naturalWidth>0))).toBe(true);await expect(look.locator('#packName')).toHaveValue('해부');
 if(!await look.locator('#packSplit').isChecked())await look.locator('.switch-row').first().click();await expect(look.locator('.pack-decks li')).toHaveText([/상지.*3장/,/하지.*3장/]);
 // stopped: nothing is made and no photo stays
 await page.locator('.modal-close').click();await expect(page.locator('#toast')).toContainText('가져오지 않았어요');await expect(page.locator(FOLDER)).toHaveCount(0);expect(await devicePhotos(page)).toBe(0);
 await dropBytes(page,'해부.zip',packZip());if(!await look.locator('#packSplit').isChecked())await look.locator('.switch-row').first().click();await page.locator('#modalOK').click();await expect(page.locator('#toast')).toContainText('카드 6장');await expect(page.locator(FOLDER)).toHaveCount(1);await expect(page.locator(FOLDER)).toContainText('해부');expect(await devicePhotos(page)).toBe(2);
 await dropBytes(page,'다시.json',packJson());await expect(look).toContainText('카드 6장 · 사진 2장');if(await look.locator('#packSplit').isChecked())await look.locator('.switch-row').first().click();await page.locator('#modalOK').click();await expect(page.locator(DECK)).toHaveCount(1);expect(await devicePhotos(page)).toBe(2);
 // a fault is told with its card, nothing changes
 const bad=structuredClone(packCards);bad[1].frontMedia[0].masks[0].x=.9;await dropBytes(page,'틀림.zip',zipBytes([['cards.json',Buffer.from(JSON.stringify({mediaLibrary:{one:'media/one.png',two:'media/two.png'},cards:bad}))],['media/one.png',packLib.one],['media/two.png',packLib.two]]));await expect(page.locator('#toast')).toContainText('2번 카드 (사진 1 구조 2)');await expect(page.locator(DECK)).toHaveCount(1);
 // still there after a reload; the decks go to the trash for good → the photos leave the device
 await page.waitForTimeout(300);await page.reload();await expect(page.locator('#main h1')).toHaveText('홈');expect(await devicePhotos(page)).toBe(2);
 await page.locator('.select-toggle').first().click();for(const x of [DECK,FOLDER])await page.locator(x+' input[type=checkbox]').first().evaluate(e=>e.click());await page.locator('.selectionbar [data-action="bulk-delete"]').click();const ok=page.locator('#modalOK');if(await ok.isVisible().catch(()=>false))await ok.click();await expect(page.locator(DECK)).toHaveCount(0);
 await navTo(page,'trash');await page.locator('[data-action="empty-trash"]').click();await page.locator('#modalOK').click();await expect.poll(()=>devicePhotos(page),{timeout:12000}).toBe(0);expect(errors).toEqual([])});
test('가림 칸: covered with one ?, the photo after the answer, covered again on the way back; no name in alt; text mode the same',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);await dropBytes(page,'해부.json',packJson());const look=page.locator('dialog[open] .pack-look');await expect(look).toBeVisible();if(await look.locator('#packSplit').isChecked())await look.locator('.switch-row').first().click();await page.locator('#modalOK').click();const tile=page.locator(DECK).first();await expect(tile).toBeVisible();
 const start=async as=>{const btn=tile.locator('[data-action="study"][data-mode="continue"]').first();if(!await btn.isVisible())await tile.locator('[data-action="study-toggle"],.tile-main,.deck-open').first().click();expect(await tile.locator('[data-as="silhouette"]').count()).toBe(0);await go(btn,as);await expect(page.locator('.active-study')).toBeVisible()};
 await start('text');const img=page.locator('.active-study .question img.covered-photo').first();await expect(img).toBeVisible();const seen=await boxColors(page);expect(seen.filter(x=>x==='pink')).toHaveLength(1);expect(seen.filter(x=>x==='white')).toHaveLength(2);expect(await img.getAttribute('alt')).not.toMatch(/구조|one|two|가가|나나|다다/);expect(await img.getAttribute('src')).toMatch(/^blob:/);
 await page.locator('[data-action="study-submit"]').first().click();await expect.poll(()=>boxColors(page)).toEqual(['photo','photo','photo']);
 await page.locator('[data-action="study-rate"][data-rating="known"]').first().click();await expect.poll(async()=>(await boxColors(page)).filter(x=>x==='pink'||x==='white').length).toBe(3);
 // 객관식 on a computer: the choices stay where they are, the photo without its covers is beside the answer (a click enlarges it); 다시 풀기 covers it again
 await page.locator('[data-action="study-exit"]').first().click();await expect(tile).toBeVisible();await start('');await page.locator('.active-study [data-action="study-choice"]').first().click();const shown=page.locator('.answer-photo img');await expect(shown).toBeVisible();expect(await shown.evaluate(async im=>{await im.decode();const c=document.createElement('canvas');c.width=400;c.height=300;const g=c.getContext('2d');g.drawImage(im,0,0,400,300);return [.1,.42,.74].map(y=>[...g.getImageData(320,300*(y+.08),1,1).data].slice(0,3).every(v=>v>190))})).toEqual([true,true,true]);
 await shown.click();await expect(page.locator('.image-viewer')).toBeVisible();await page.keyboard.press('Escape');await page.locator('[data-action="study-retry-card"]').first().click();await expect.poll(async()=>(await boxColors(page)).filter(x=>x==='pink'||x==='white').length).toBe(3);expect(errors).toEqual([])});
// every frame of a press: the covered photo has to be drawn in all of them, and go from its old size and place to the new one without a detour or a jump (user 2026-12-27 '전체 사진이 확 작아졌다가 커져', '순간이동')
const photoFilm=(page,sel)=>page.evaluate(sel=>new Promise(done=>{const rows=[],look=()=>{const q=document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question'),seen=[...(q?.querySelectorAll('img.covered-photo,.cover-over')||[]),...document.querySelectorAll('.reveal-ghost.photo-fly img')].map(im=>{let o=1;for(let e=im;e&&e!==document.body;e=e.parentElement){const cs=getComputedStyle(e);o*=cs.visibility==='hidden'?0:+cs.opacity}const r=im.getBoundingClientRect(),k=im.naturalWidth?Math.min(r.width/im.naturalWidth,r.height/im.naturalHeight):0;return{o,w:im.naturalWidth*k,x:r.left+r.width/2,y:r.top+r.height/2}}).filter(x=>x.o>.02&&x.w>1).sort((a,b)=>b.o-a.o);rows.push({t:performance.now(),p:seen[0]||null})};
 const post=new MessageChannel(),end=performance.now()+800;post.port1.onmessage=()=>{look();performance.now()<end?requestAnimationFrame(()=>post.port2.postMessage(0)):done(rows)};look();[...document.querySelectorAll(sel)].find(e=>e.getClientRects().length&&!e.closest('.swipe-peek-stage')).click();requestAnimationFrame(()=>post.port2.postMessage(0))}),sel);
const smooth=rows=>{const bad=[],a=rows[0].p,b=rows.at(-1).p;if(!a||!b)return ['no photo at '+(a?'the end':'the start')];const lo=Math.min(a.w,b.w)-4,hi=Math.max(a.w,b.w)+4,far=(x,y)=>Math.hypot(x.x-y.x,x.y-y.y),way=far(a,b);
 rows.forEach((r,i)=>{if(!r.p){bad.push('no photo in frame '+i);return}if(r.p.w<lo||r.p.w>hi)bad.push('frame '+i+': '+Math.round(a.w)+' → '+Math.round(r.p.w)+' → '+Math.round(b.w));const l=rows[i-1];if(l?.p&&way>60&&r.t-l.t<26&&far(l.p,r.p)>way*.5)bad.push('frame '+i+' jumps '+Math.round(far(l.p,r.p))+' of '+Math.round(way)+'px')});return bad.slice(0,4)};
test('가림 칸: the photo moves in one piece when the answer shows and on 다시 풀기 — never gone, never smaller and bigger again, no jump (주관식, 객관식, phone)',async({page})=>{
 await open(page);await dropBytes(page,'해부.json',packJson());const look=page.locator('dialog[open] .pack-look');await expect(look).toBeVisible();if(await look.locator('#packSplit').isChecked())await look.locator('.switch-row').first().click();await page.locator('#modalOK').click();const tile=page.locator(DECK).first();await expect(tile).toBeVisible();
 for(const size of [{width:1500,height:900},{width:390,height:844}]){await page.setViewportSize(size);for(const [as,press] of [['text','[data-action="study-submit"]'],['','[data-action="study-reveal"]']]){ /* 정답 보기: a right choice can go straight on to the next card */
  const btn=tile.locator('[data-action="study"][data-mode="continue"]').first();if(!await btn.isVisible())await tile.locator('[data-action="study-toggle"],.tile-main,.deck-open').first().click();await go(btn,as);const img=page.locator('.active-study>.study-stage:not(.swipe-peek-stage) img.covered-photo').first();await expect(img).toBeVisible();await img.evaluate(im=>im.decode());await page.waitForTimeout(500);
  expect(smooth(await photoFilm(page,press)),size.width+' '+(as||'mcq')+' 공개').toEqual([]);await expect(page.locator('.cover-over,.photo-fly')).toHaveCount(0);
  expect(smooth(await photoFilm(page,'[data-action="study-retry-card"]')),size.width+' '+(as||'mcq')+' 다시').toEqual([]);await expect(page.locator('.cover-over,.photo-fly')).toHaveCount(0);
  await page.locator('[data-action="study-exit"]').first().evaluate(e=>e.click());await expect(tile).toBeVisible();await page.waitForTimeout(400)}}});
// ink on white: a name with its line, and a white box with a number in a black dot that was already drawn on the photo
const inked=(x,y)=>{const X=x*400,Y=y*300,box=(l,t,r,b,k)=>X>=l&&X<r&&Y>=t&&Y<b&&!(X>=l+k&&X<r-k&&Y>=t+k&&Y<b-k);if(X>=262&&X<330&&Y>=52&&Y<66)return Math.floor(X/4)%2===0;if(Y>=58&&Y<60&&X>=120&&X<258)return true;if(box(40,200,200,226,2))return true;const d=Math.hypot(X-54,Y-213);return d<8&&!(Math.abs(X-54)<1&&Math.abs(Y-213)<4)};
test('가림 칸: the small square touches the line of its name, a numbered box already drawn on the photo becomes as small, only the letters are covered (2026-12-28)',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);await dropBytes(page,'선.json',Buffer.from(JSON.stringify({mediaLibrary:{a:'data:image/png;base64,'+bluePng(400,300,[30,30,30],(x,y)=>!inked(x,y)).toString('base64')},cards:[{type:'text',front:'',back:'가가',frontMedia:[{ref:'a',masks:[{x:.62,y:.13,w:.3,h:.13,kind:'ask'}]}]}]})));
 await expect(page.locator('dialog[open] .pack-look')).toBeVisible();await page.locator('#modalOK').click();const tile=page.locator(DECK).first(),btn=tile.locator('[data-action="study"][data-mode="continue"]').first();await expect(tile).toBeVisible();if(!await btn.isVisible())await tile.locator('[data-action="study-toggle"],.tile-main,.deck-open').first().click();await go(btn,'');
 const img=page.locator('.active-study .question img.covered-photo').first();await expect(img).toHaveAttribute('src',/^blob:/);const see=()=>page.evaluate(async()=>{const im=document.querySelector('.active-study>.study-stage:not(.swipe-peek-stage)>.question img.covered-photo');await im.decode();const c=document.createElement('canvas');c.width=400;c.height=300;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,400,300);const d=g.getImageData(0,0,400,300).data,at=(x,y)=>{const i=(y*400+x)*4;return[d[i],d[i+1],d[i+2]]},red=[];for(let x=0;x<400;x++)for(let y=0;y<300;y++){const [r,gg,b]=at(x,y);if(r>170&&gg<90&&b<90)red.push([x,y])}const dark=(l,t,r,b)=>{let n=0;for(let y=t;y<b;y++)for(let x=l;x<r;x++)if(at(x,y)[0]<110)n++;return n};
   return{left:Math.min(...red.map(p=>p[0])),right:Math.max(...red.map(p=>p[0])),line:dark(120,57,250,61),name:dark(285,45,335,72),box:dark(80,196,204,230)}});
 const shut=await see();expect(Math.abs(shut.left-258)).toBeLessThanOrEqual(3);expect(shut.right).toBeLessThan(285);expect(shut.line).toBeGreaterThan(200);expect(shut.name).toBe(0);expect(shut.box).toBeLessThan(120);
 await page.locator('[data-action="study-submit"]').first().click();await expect.poll(async()=>(await see()).name).toBeGreaterThan(100);expect((await see()).box).toBeLessThan(120);expect(errors).toEqual([])});
test('phone: a photo question without question text uses the whole width of the card; with text the photo stays beside it (2026-12-28)',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);const cards=structuredClone(packCards);cards[1].front='화살표가 가리키는 것은?';await dropBytes(page,'해부.json',Buffer.from(JSON.stringify({mediaLibrary:Object.fromEntries(Object.entries(packLib).map(([k,b])=>[k,'data:image/png;base64,'+b.toString('base64')])),cards})));const look=page.locator('dialog[open] .pack-look');await expect(look).toBeVisible();if(await look.locator('#packSplit').isChecked())await look.locator('.switch-row').first().click();await page.locator('#modalOK').click();const tile=page.locator(DECK).first();await expect(tile).toBeVisible();
 const btn=tile.locator('[data-action="study"][data-mode="continue"]').first();if(!await btn.isVisible())await tile.locator('[data-action="study-toggle"],.tile-main,.deck-open').first().click();await go(btn);const Q='.active-study>.study-stage:not(.swipe-peek-stage)>.question',share=()=>page.evaluate(Q=>{const q=document.querySelector(Q),i=q.querySelector('img.covered-photo');return i.getBoundingClientRect().width/q.querySelector('.study-question-body').getBoundingClientRect().width},Q);
 await expect(page.locator(Q+' img.covered-photo')).toBeVisible();await expect.poll(share).toBeGreaterThan(.85);const fits=()=>page.evaluate(Q=>{const q=document.querySelector(Q);return q.scrollHeight<=q.clientHeight+2},Q);expect(await fits()).toBe(true);
 await page.keyboard.press('t');await expect(page.locator(Q+' .prompt')).toContainText('화살표');await expect.poll(share).toBeLessThan(.55);expect(await fits()).toBe(true)});
test('가림 칸: a covered deck goes out as a ZIP and comes back unchanged',async({page})=>{
 await open(page);await dropBytes(page,'해부.json',packJson());const look=page.locator('dialog[open] .pack-look');await expect(look).toBeVisible();if(await look.locator('#packSplit').isChecked())await look.locator('.switch-row').first().click();await page.locator('#modalOK').click();const tile=page.locator(DECK).first();await expect(tile).toBeVisible();
 await tile.locator('[data-action="deck-export"]').first().evaluate(e=>e.click());await expect(page.locator('[data-export="json"]')).toContainText('ZIP');const [file]=await Promise.all([page.waitForEvent('download'),page.locator('[data-export="json"]').click()]);expect(file.suggestedFilename()).toBe('해부.zip');const {readFileSync}=await import('node:fs'),bytes=readFileSync(await file.path());
 await expect(page.locator('#toast')).toContainText('사진 2장');await dropBytes(page,'해부.zip',bytes);await expect(look).toContainText('카드 6장 · 사진 2장');await page.locator('#modalOK').click();await expect(page.locator('#toast')).toContainText('바뀐 카드가 없어요');expect(await devicePhotos(page)).toBe(2)});
// ── 잠금 덱 (2026-12-27)
const PASS='해부 비밀번호 2026',onThisDevice=(page,words)=>page.evaluate(words=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const os=r.result.transaction('data').objectStore('data'),k=os.getAllKeys(),v=os.getAll();v.onsuccess=()=>{r.result.close();const hit=new Set();v.result.forEach((x,i)=>{const s=JSON.stringify(x)||'';for(const w of words)if(s.includes(w))hit.add(k.result[i].slice(0,24)+' '+w.slice(0,20))});ok([...hit])}}}),words);
const lockWords=['나나','사진 1 구조','하지',packLib.one.toString('base64').slice(60,120)];
const LOCK=DECK+' h3.is-locked',deckLock=async page=>page.locator(DECK).first().locator('[data-action="deck-lock"]').evaluate(e=>e.click());
test('잠금 덱: a ZIP put in locked leaves nothing readable on the device, is studied, asks after 지금 잠그기 and opens with the password only',async({page})=>{test.setTimeout(90000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);await dropBytes(page,'비밀.zip',packZip());const look=page.locator('dialog[open] .pack-look');await expect(look).toBeVisible();await look.locator('#packSplit').evaluate(e=>{if(e.checked)e.click()});await look.locator('#packLock').evaluate(e=>e.click());await page.locator('#modalOK').click();
 await page.locator('#vaultNew').fill('짧음');await page.locator('#modalOK').click();await expect(page.locator('.vault-error')).toContainText('8자 이상');await page.locator('#vaultNew').fill(PASS);await page.locator('#vaultAgain').fill(PASS);await page.locator('#modalOK').click();
 await expect(page.locator(LOCK)).toHaveText('비밀');await expect(page.locator('#toast')).toContainText('카드 6장');expect(await devicePhotos(page)).toBe(2);expect(await onThisDevice(page,lockWords)).toEqual([]);
 const study=page.locator(DECK).first().locator('[data-action="study"][data-mode="continue"]').first(),img=page.locator('.active-study .question img.covered-photo').first(),begin=async()=>{if(!await study.isVisible())await page.locator(DECK).first().locator('[data-action="study-toggle"],.tile-main,.deck-open').first().click();await go(study,'')};
 await begin();await expect(img).toBeVisible();expect((await boxColors(page)).filter(x=>x==='pink')).toHaveLength(1);await page.locator('.active-study [data-action="study-choice"]').first().click();await page.locator('[data-action="study-exit"]').first().click();await expect(page.locator(LOCK)).toBeVisible();
 // this device stays open after a reload; the study record is kept beside the encrypted card
 await page.waitForTimeout(400);await page.reload();await expect(page.locator(LOCK)).toBeVisible();await expect(page.locator(DECK).first()).toContainText('1 / 6');expect(await onThisDevice(page,lockWords)).toEqual([]);
 await navTo(page,'settings');await expect(page.locator('.vault-panel')).toContainText('이 기기에서 열려 있어요');await page.locator('[data-action="vault-now"]').click();await Promise.all([page.waitForEvent('load'),page.locator('#modalOK').click()]);await expect(page.locator('#main h1')).toBeVisible();await navTo(page,'home');await expect(page.locator(LOCK)).not.toHaveClass(/is-open/);
 await begin();await page.locator('#vaultPass').fill('아닌 비밀번호');await page.keyboard.press('Enter');await expect(page.locator('.vault-error')).toContainText('맞지 않아요');await expect(page.locator('.active-study')).toHaveCount(0);await page.locator('#vaultPass').fill(PASS);await page.keyboard.press('Enter');await expect(img).toBeVisible();expect((await boxColors(page)).filter(x=>x==='pink')).toHaveLength(1);expect(errors).toEqual([])});
test('잠금 덱: a deck locked later loses its readable copy, the deck editor works on it, 되돌리기 gives everything back',async({page})=>{test.setTimeout(90000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);await dropBytes(page,'해부.json',packJson());const look=page.locator('dialog[open] .pack-look');await expect(look).toBeVisible();await look.locator('#packSplit').evaluate(e=>{if(e.checked)e.click()});await page.locator('#modalOK').click();await expect(page.locator(DECK)).toHaveCount(1);expect((await onThisDevice(page,lockWords)).length).toBeGreaterThan(0);
 await deckLock(page);await page.locator('#modalOK').click();await page.locator('#vaultNew').fill(PASS);await page.locator('#vaultAgain').fill(PASS);await page.locator('#modalOK').click();await expect(page.locator(LOCK)).toBeVisible();await expect.poll(()=>onThisDevice(page,lockWords),{timeout:12000}).toEqual([]);expect(await devicePhotos(page)).toBe(2);
 // the deck editor works on it as on any deck
 await page.locator(DECK).first().locator('[data-action="open-deck"]').first().evaluate(e=>e.click());await expect(page.locator('.work-card-heading')).toContainText('6장');await expect(page.locator('.cardrow').first()).toContainText('사진 1 구조 1');await page.locator('.cardrow').first().locator('[data-action="duplicate"]').evaluate(e=>e.click());await expect(page.locator('.cardrow')).toHaveCount(7);await page.locator('[data-action="work-commit"]').click();await expect(page.locator(LOCK)).toBeVisible();await expect(page.locator(DECK).first()).toContainText('7');await expect.poll(async()=>(await onThisDevice(page,lockWords)).filter(x=>!x.includes(':drafts')),{timeout:12000}).toEqual([]);
 await deckLock(page);await page.locator('[data-vault="free"]').click();await expect(page.locator('#modalTitle')).toContainText('되돌릴까요');await page.locator('#modalOK').click();await expect(page.locator(LOCK)).toHaveCount(0);await expect(page.locator(DECK)).toHaveCount(1);await expect.poll(async()=>(await onThisDevice(page,lockWords)).length).toBeGreaterThan(0);await expect.poll(()=>devicePhotos(page),{timeout:12000}).toBe(2);expect(errors).toEqual([])});
test('학습 중 답은 작은 메모로 먼저, 자료 전체는 나갈 때 한 번만 저장한다; 갑자기 꺼져도 답과 자리가 남는다 (2026-12-27 렉)',async({page})=>{
 await page.addInitScript(()=>{window.__puts=[];const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(v,k){window.__puts.push([k,v===null]);return put.call(this,v,k)};
  for(const t of ['pagehide','visibilitychange'])addEventListener(t,e=>{if(window.__dead)e.stopImmediatePropagation()},true)});
 const saved=()=>page.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const os=r.result.transaction('data').objectStore('data'),a=os.get('v2:guest'),b=os.get('v2:guest:boot-pending');b.onsuccess=()=>ok({st:a.result,note:b.result})}})),full=()=>page.evaluate(()=>window.__puts.filter(p=>p[0]==='v2:guest').length);
 await open(page);await seedState(page,{decks:[plainDeck('a','땡시')],cards:Array.from({length:8},(_,i)=>plainCard('c'+(i+1),'a','문제 '+(i+1)))});
 const q=page.locator('.active-study .question'),answer=async(k,next)=>{await page.keyboard.press('w');await expect(page.locator('.study-dock [data-rating="known"]')).toBeVisible();await page.keyboard.press(k);await expect(q).toContainText(next)};
 const row=page.locator('.decktile:not([data-recent])[data-item-id="a"]');await row.locator('.deck-total').click();await row.locator('[data-action="study"][data-mode="continue"]').click();await row.locator('.study-how [data-as=""]').click();await expect(q).toContainText('문제 1');await page.waitForTimeout(700);const before=await full();
 await answer('r','문제 2');await answer('e','문제 3');await answer('r','문제 4');await page.waitForTimeout(2600);
 expect(await full()).toBe(before);let d=await saved();expect(Object.keys(d.st.ratings)).toHaveLength(0);expect(d.note.delta.ratings).toMatchObject({c1:[null,'known'],c2:[null,'missed'],c3:[null,'known']});expect(d.note.delta.events).toHaveLength(3);
 // the page dies without a word
 await page.evaluate(()=>{window.__dead=true});await page.reload();await expect(q).toContainText('문제 4');d=await saved();expect(d.st.ratings).toMatchObject({c1:'known',c2:'missed',c3:'known'});expect(d.st.events).toHaveLength(3);expect(d.note).toBe(null);
 // the next ones and leaving: written together, once
 await page.waitForTimeout(700);const b2=await full();await answer('r','문제 5');await answer('r','문제 6');expect(await full()).toBe(b2);await page.locator('.active-study [data-action="study-exit"]').first().click();
 await expect(page.locator('.decktile:not([data-recent]) .deck-total')).toContainText('5 / 8');await expect.poll(async()=>Object.keys((await saved()).st.ratings).length).toBeGreaterThanOrEqual(5);await page.waitForTimeout(700);
 expect(await full()).toBe(b2+1);d=await saved();expect(d.note).toBe(null);expect(d.st.events.map(e=>e.id+e.rating)).toEqual(['c1known','c2missed','c3known','c4known','c5known']);expect(new Set(d.st.events.map(e=>e.attemptId)).size).toBe(5);expect(d.st.settings.sessions.a.i).toBe(5);
});
test('게임 파일: a new release brings only the game files that changed; a page keeps to its own release, and a wrong or missing list does no harm (2026-12-27)',async({page})=>{
 const v2=new URL('../../public/v2/',import.meta.url),asked=[],changed=new Map();let release=900,lists=null,noList=false;const G='games/pokemon/',code=G+'engine/safari.mjs',data=G+'data/sprite_metrics.json',art=G+'assets/ui/resort/pond.png',still=G+'engine/region.mjs';
 const read=f=>f==='sw.js'?String(readFileSync(new URL(f,v2))).replace(/dc2-release-\d+-[\w-]+/,'dc2-release-'+release+'-t'):changed.get(f)??readFileSync(new URL(f,v2)),turn=(n,...files)=>{release=n;for(const [f,t] of files)changed.set(f,Buffer.from(t));lists=gameLists(v2,read);asked.length=0};turn(900);
 const server=http.createServer((q,a)=>{const f=decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/^\/v2\//,'');asked.push(f);const send=(b,t)=>{a.writeHead(200,{'content-type':t,'cache-control':'no-cache'});a.end(b)};
  if(f==='')return send('<!doctype html><title>t</title><!-- app.mjs?v='+release+' -->','text/html');if(f==='games-code.json'&&!noList)return send(lists.code,'application/json');if(f==='games-art.json'&&!noList)return send(lists.art,'application/json');
  if(/^games-(code|art)\.json$/.test(f)||!changed.has(f)&&!(existsSync(new URL(f,v2))&&statSync(new URL(f,v2)).isFile())){a.writeHead(404);return a.end()}send(read(f),/js$/.test(f)?'text/javascript':/json$/.test(f)?'application/json':/css$/.test(f)?'text/css':'image/png')});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const at='http://flash.localhost:'+server.address().port+'/v2/'; // not a bare localhost: there the worker keeps nothing
 const get=(...fs)=>page.evaluate(fs=>Promise.all(fs.map(f=>fetch('./'+f).then(x=>x.text()))),fs),games=()=>asked.filter(f=>f.startsWith(G)).sort(),kept=n=>expect.poll(()=>page.evaluate(async()=>(await(await caches.open('dckeep-games-1')).keys()).filter(r=>r.url.includes('/games/pokemon/')).length)).toBe(n);
 const worker=n=>expect.poll(()=>page.evaluate(async()=>(await caches.keys()).filter(k=>k.startsWith('dc2-')).join()),{timeout:15000}).toBe('dc2-release-'+n+'-t'),update=()=>page.evaluate(()=>navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>{}));
 try{
  await page.goto(at);await page.evaluate(()=>new Promise(ok=>{navigator.serviceWorker.addEventListener('controllerchange',ok,{once:true});navigator.serviceWorker.register('./sw.js')}));
  asked.length=0;await get(code,data,art,still);expect(games()).toEqual([art,code,data,still].sort());await kept(4);await page.reload();asked.length=0;await get(code,data,art,still);expect(games()).toEqual([]);
  // 901: one file is new. Asked for by the old worker's page load and again after the new worker took over: only that one, once
  turn(901,[data,'{"n":901}']);await page.goto(at);expect((await get(code,data,art,still))[1]).toBe('{"n":901}');expect(games()).toEqual([data]);await update();await worker(901);await page.reload();asked.length=0;expect((await get(code,data,art,still))[1]).toBe('{"n":901}');expect(games()).toEqual([]);
  expect(await page.evaluate(async f=>{const x=await fetch(f);return[x.headers.get('content-type'),typeof(await import(f)).then]},'./'+still)).toEqual(['text/javascript','undefined']);
  // 902 goes out while a page of 901 is open: that page keeps its own files, also under the new worker; the next page has the new ones
  turn(902,[code,'export const n=902'],[data,'{"n":902}']);expect((await get(data))[0]).toBe('{"n":901}');await update();await worker(902);const old=await get(code,data);expect(old[0]).not.toContain('902');expect(old[1]).toBe('{"n":901}');expect(games()).toEqual([]);
  await page.reload();expect(await get(code,data)).toEqual(['export const n=902','{"n":902}']);expect(games()).toEqual([code,data].sort());
  // the server is a release ahead of the list: what it sends is shown but not kept under the old name
  turn(903,[art,'new']);await page.goto(at);changed.set(art,Buffer.from('newer'));expect((await get(art))[0]).toBe('newer');await page.waitForTimeout(300);changed.set(art,Buffer.from('new'));expect((await get(art))[0]).toBe('new');expect(games()).toEqual([art,art]);await page.waitForTimeout(300);await get(art);expect(games()).toEqual([art,art]);
  // a file the game no longer has goes, the others stay
  await page.evaluate(async()=>(await caches.open('dckeep-games-1')).put('/v2/games/pokemon/engine/gone.mjs',new Response('x')));const has=f=>page.evaluate(async f=>!!await(await caches.open('dckeep-games-1')).match('/v2/'+f),f);expect(await has(G+'engine/gone.mjs')).toBe(true);turn(904);await page.goto(at);await expect.poll(()=>has(G+'engine/gone.mjs')).toBe(false);for(const f of [code,data,art,still])expect(await has(f)).toBe(true);
  // no list at all: every file as before
  turn(905,[data,'{"n":905}']);noList=true;await page.goto(at);expect((await get(data))[0]).toBe('{"n":905}');
 }finally{server.closeAllConnections?.();server.close()}
});
test('게임 그림 창고: a picture asked for at the outer store shows in <img> and canvas, is kept, and comes from this site when the store is down (2026-12-31)',async({page})=>{
 const v2=new URL('../../public/v2/',import.meta.url),G='games/pokemon/',A='assets/ui/resort/pond.png',B='assets/pokemon/front/1.png',C='assets/pokemon/front/4.png',lists=gameLists(v2,f=>readFileSync(new URL(f,v2))),asked=[],serve=on=>new Promise(ok=>{const x=http.createServer(on);x.listen(0,'127.0.0.1',()=>ok(x))}),send=(a,b,t,h={})=>{a.writeHead(200,{'content-type':t,...h});a.end(b)};let down=false;
 const store=await serve((q,a)=>{asked.push('store '+q.url.slice(1));if(down){a.writeHead(500);return a.end()}send(a,readFileSync(new URL(G+q.url.slice(1),v2)),'image/png',{'access-control-allow-origin':'*','cache-control':'public, max-age=86400'})}),cdn='http://store.localhost:'+store.address().port;
 const site=await serve((q,a)=>{const f=new URL(q.url,'http://x').pathname.replace(/^\/v2\//,'');if(f==='')return send(a,'<!doctype html><title>t</title><!-- app.mjs?v='+JSON.parse(lists.code).release+' -->','text/html');if(f==='games-code.json')return send(a,lists.code,'application/json');if(f==='games-art.json')return send(a,lists.art,'application/json');if(f==='sw.js')return send(a,String(readFileSync(new URL(f,v2))).replace('https://flash-game-assets.pages.dev',cdn),'text/javascript');
  if(!existsSync(new URL(f,v2))||!statSync(new URL(f,v2)).isFile()){a.writeHead(404);return a.end()}if(f.startsWith(G))asked.push('site '+f.slice(G.length));send(a,readFileSync(new URL(f,v2)),/js$/.test(f)?'text/javascript':/css$/.test(f)?'text/css':'image/png')});
 const show=(f,cors)=>page.evaluate(([src,cors])=>new Promise(ok=>{const i=new Image;if(cors)i.crossOrigin='anonymous';i.onerror=()=>ok('error');i.onload=()=>{const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const x=c.getContext('2d');x.drawImage(i,0,0);try{ok(x.getImageData(0,0,c.width,c.height).data.some(n=>n)?'read':'blank')}catch{ok('tainted')}};i.src=src}),[cdn+'/'+f,cors]);
 try{
  await page.goto('http://flash.localhost:'+site.address().port+'/v2/');await page.evaluate(()=>new Promise(ok=>{navigator.serviceWorker.addEventListener('controllerchange',ok,{once:true});navigator.serviceWorker.register('./sw.js')}));await page.reload();asked.length=0;
  expect(await show(A,true)).toBe('read');expect(await show(B,false)).not.toBe('error');expect(asked).toEqual(['store '+A,'store '+B]);
  await page.reload();asked.length=0;expect(await show(A,true)).toBe('read');expect(await show(B,true)).toBe('read');expect(await page.evaluate(f=>fetch(f).then(r=>r.status),'./'+G+A)).toBe(200);expect(asked).toEqual([]); // kept once for both addresses
  down=true;expect(await show(C,true)).toBe('read');expect(asked).toEqual(['store '+C,'site '+C]);await page.reload();asked.length=0;expect(await show(C,true)).toBe('read');expect(asked).toEqual([]);
 }finally{for(const x of [store,site]){x.closeAllConnections?.();x.close()}}
});

// 문제당 시간 제한 (2026-12-27 사용자): limit.mjs
const limitLib=mode=>({decks:[plainDeck('L','제한 덱',{studySettings:{gradingMode:mode,random:false,shuffleChoices:false}})],cards:[{...plainCard('l1','L','첫 문제'),type:'mcq',back:'',options:['맞는 답','틀린 답'],correctIndex:0},plainCard('l2','L','둘째 문제'),plainCard('l3','L','셋째 문제')]});
const limitRow=page=>page.locator('.decktile:not([data-recent])[data-item-id="L"]');
const limitSet=async(page,n)=>{const row=limitRow(page),b=row.locator('.study-opts [data-action="limit-pick"]');await row.locator('.deck-total').click();await expect(row).toHaveClass(/study-open/);await b.click();const box=page.locator('.limit-pick');await box.locator('input').fill(String(n));await box.locator('.primary').click();await expect(box).toHaveCount(0);await expect(b).toHaveAttribute('data-tray',n+'초');
 await row.locator('.study-what[data-mode="continue"]').click();await row.locator('.study-mode').first().click();await expect(page.locator('.limit-tag')).toBeVisible()};
const limitPos=(page,n)=>expect(page.locator('.study-position')).toHaveText(n+' / 3');
test('문제당 시간 제한, 학습 모드: the answer opens by itself and nothing is recorded; the card list holds the clock; a new limit gives the question its whole time',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);await page.setViewportSize({width:1280,height:850});await seedState(page,limitLib('individual'));await limitSet(page,3);
 // the list over the card: time stands still
 await page.locator('.study-jump-open').click();await expect(page.locator('.jump-panel')).toBeVisible();await page.waitForTimeout(3600);await expect(page.locator('.choice.right')).toHaveCount(0);await page.locator('.jump-close').click();
 await expect(page.locator('.choice.right')).toHaveCount(1,{timeout:6000});await expect(page.locator('.study-feedback')).toContainText('시간이 다 됐어요');await limitPos(page,1);
 await page.locator('[data-action="study-rate"][data-rating="known"]').click();await limitPos(page,2);await expect(page.locator('.limit-tag')).not.toHaveClass(/is-still/);
 // changed from the time itself
 await page.locator('.limit-tag').click();await page.locator('.limit-pick [data-value="30"]').click();await expect(page.locator('.limit-tag b')).toHaveText(/0:(30|29)/);
 await expect(page.locator('.limit-pick')).toHaveCount(0); /* the first menu fades out for a moment */await page.locator('.limit-tag').click();await page.locator('.limit-pick [data-value="0"]').click();await expect(page.locator('.limit-tag')).toHaveCount(0);expect(errors).toEqual([])
});
test('문제당 시간 제한, 시험 모드: the next question comes by itself, what was written stays and is shut, and the last one hands the exam in',async({page})=>{
 await open(page);await page.setViewportSize({width:1280,height:850});await seedState(page,limitLib('batch'));await limitSet(page,3);
 await page.locator('.choice').first().click();await limitPos(page,1);await expect(page.locator('.study-position')).toHaveText('2 / 3',{timeout:6000});
 await page.locator('.study-top [data-action="study-prev"]').click();await limitPos(page,1);await expect(page.locator('.limit-tag b')).toHaveText('시간 끝');
 await page.locator('.choice').nth(1).click();await expect(page.locator('#toast')).toContainText('답을 바꿀 수 없어요');await expect(page.locator('.choice').first()).toHaveClass(/chosen/);
 await page.keyboard.press('Escape');await page.locator('.study-batch-next').click();await limitPos(page,2);await page.locator('#studyAnswer').fill('답');await expect(page.locator('.study-position')).toHaveText('3 / 3',{timeout:6000});
 await expect(page.locator('.batch-review')).toBeVisible({timeout:7000});await expect(page.locator('#modal')).not.toBeVisible();await expect(page.locator('.batch-table tbody .bt-mark')).toHaveText(['O','O','미응답']);await expect(page.locator('.bi-late')).toHaveCount(1)
});

// ── 두 기기 (2026-12-27): signed-in devices on a make-believe server (dev/harness/fake-cloud.mjs) ──
const twoDevices=async(browser,o={})=>{const {fake,library}=await import('../../dev/harness/fake-cloud.mjs');const F=await fake({browser,rtt:30,...o});await F.put(()=>library({cards:80,decks:4,events:120,long:8,...o.lib}));
 F.bar=(d,k)=>d.p.waitForFunction(k=>(document.querySelector('#seatBar')?.dataset.kind||'')===k,k);F.pick=(d,w)=>d.p.click('#seatAsk[open] [data-seat='+w+']');F.card=d=>d.p.evaluate(()=>document.querySelector('.active-study .question').textContent.match(/문제 \d+/)[0]);
 F.leave=async d=>{await d.hide(true);await d.p.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide')));await expect.poll(()=>Object.keys(F.docs.get('users/u1/live/seat').gone||{}).length).toBeGreaterThan(0);await d.p.waitForTimeout(500);d.on=false};return F};
test('한 번에 한 기기: both screens ask, the first answer counts; offline study is not kept, and when the online device leaves the other goes on at its place (2026-12-27)',async({browser})=>{
 const {start,answer}=await import('../../dev/harness/fake-cloud.mjs'),F=await twoDevices(browser);try{const pc=await F.dev('pc');await pc.open();await pc.synced();expect(await pc.p.locator('#seatAsk').count()).toBe(0);
  const ph=await F.dev('ph',{phone:true});await ph.open();await ph.p.waitForSelector('#seatAsk[open]');await F.pick(pc,'here');await F.bar(ph,'out');expect(await pc.p.locator('#seatAsk').count()+await ph.p.locator('#seatAsk').count()).toBe(0);
  const n=(await F.server()).events.length;await start(ph.p,'덱 0');await answer(ph.p);await answer(ph.p);expect((await ph.rec()).n).toBe(n);
  await start(pc.p,'덱 0');for(let i=0;i<3;i++)await answer(pc.p);const at=await F.card(pc);await F.leave(pc);await expect.poll(async()=>(await F.server()).events.length).toBe(n+3);
  await F.bar(ph,'on');await expect.poll(()=>F.card(ph)).toBe(at);await answer(ph.p);await ph.hide(true);await expect.poll(async()=>(await F.server()).events.length,{timeout:12000}).toBe(n+4)}finally{await F.close()}});
test('한 번에 한 기기: the device that gives the seat up saves what it has first; offline, decks cannot be edited (2026-12-27)',async({browser})=>{
 const {start,answer}=await import('../../dev/harness/fake-cloud.mjs'),F=await twoDevices(browser);try{const pc=await F.dev('pc');await pc.open();await pc.synced();const n=(await F.server()).events.length;await start(pc.p,'덱 1');for(let i=0;i<3;i++)await answer(pc.p);const at=await F.card(pc);
  const ph=await F.dev('ph',{phone:true});await ph.open();await F.pick(ph,'here');await ph.p.waitForSelector('.decktile');await F.bar(pc,'out');expect((await F.server()).events.length).toBe(n+3);expect((await ph.rec()).n).toBe(n+3);await start(ph.p,'덱 1');expect(await F.card(ph)).toBe(at);
  await pc.p.locator('[data-action="study-exit"]').first().click();await pc.p.waitForSelector('.decktile');await pc.p.evaluate(()=>document.querySelector('.decktile [data-action="open-deck"]')?.click());await expect(pc.p.locator('#toast')).toContainText('오프라인이라');expect(await pc.p.locator('.workshop').count()).toBe(0);
  await pc.p.click('#seatBar button');await F.bar(ph,'out');await expect.poll(()=>pc.p.evaluate(()=>document.querySelector('#seatBar')?.dataset.kind||'')).not.toBe('out')}finally{await F.close()}});
test('받다가 새로고침: the download goes on where it was, the % never goes back, and a study comes back to its card (2026-12-27)',async({browser})=>{
 const {start,answer}=await import('../../dev/harness/fake-cloud.mjs'),F=await twoDevices(browser,{rtt:120,bps:5e5,lib:{cards:2400,events:8000,long:50}});try{const ph=await F.dev('ph',{phone:true});await ph.open();await ph.p.waitForFunction(()=>parseInt(document.querySelector('.boot-pct')?.textContent)>=60);const n=ph.bytes,was=await ph.p.evaluate(()=>parseInt(document.querySelector('.boot-pct').textContent));await ph.p.reload();await ph.p.waitForSelector('.decktile',{timeout:40000});
  const p=(await ph.trail()).map(x=>parseInt(x[1])).filter(x=>x>=0);expect(ph.bytes-n).toBeLessThan(n);expect(p[0]).toBeGreaterThanOrEqual(Math.min(was-8,80));expect(p.every((x,i)=>!i||x>=p[i-1])).toBe(true);await ph.synced();
  await start(ph.p,'덱 0');await answer(ph.p);await answer(ph.p);const at=await F.card(ph);await ph.p.reload();await ph.p.waitForSelector('.active-study');expect(await F.card(ph)).toBe(at);await ph.synced();await ph.p.waitForTimeout(400);expect(await F.card(ph)).toBe(at);expect((await ph.rec()).n).toBeGreaterThanOrEqual(8002)}finally{await F.close()}});

test('phone 홈: a deck row at rest has no colour of its own, so the line above it is never covered; a picked row keeps its colour (2026-12-28)',async({browser})=>{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true});await open(page);
 for(const name of ['가','나','다']){await make(page,'deck',name);await startEditor(page);await page.locator('#frontEditor').fill('문제');await page.locator('#backEditor').fill('답');await save(page);await finishDeck(page)}
 await page.locator('[data-action="layout"][data-value="list"]').click();const bg=()=>page.locator('.deckgrid.library-list>.decktile').evaluateAll(a=>a.map(t=>getComputedStyle(t).backgroundColor));
 await expect.poll(async()=>(await bg()).every(c=>c==='rgba(0, 0, 0, 0)')).toBe(true);
 await page.locator('#main [data-action="select-mode"]').click();await page.locator('.deckgrid.library-list>.decktile input[data-select]').first().click();await expect.poll(async()=>(await bg()).filter(c=>c!=='rgba(0, 0, 0, 0)').length).toBe(1);await page.close();
});
// ── 이사 (2026-12-28): the old address sends people to the new one, never away from something only that device has (public/v2/moved.mjs) ──
const NEWHOME='https://f-flash.web.app/v2/',atNew=p=>p.waitForURL(u=>u.href.startsWith(NEWHOME),{timeout:20000}),noNew=async d=>{let dead=true;await d.p.route(u=>u.href.startsWith(NEWHOME+'deployed.json'),r=>dead?r.abort():r.fulfill({json:{}}));return()=>{dead=false}},allSent=async d=>{await d.synced();await d.p.waitForTimeout(5500);await expect.poll(async()=>(await d.rec())?.dirty,{timeout:15000}).toBe(false)}; // a library just made is tidied and sent once more a few seconds after it opens
test('old address: nothing left on the device, so it goes to the new one, with the look of the screen kept and the address clean',async({browser})=>{
 test.setTimeout(45000);const F=await twoDevices(browser);try{const d=await F.dev('pc');const back=await noNew(d);await d.open({old:true});await allSent(d);expect(new URL(d.p.url()).hostname).toBe('daily-cards-8fe0b.web.app');expect(await d.p.locator('#moveBar').count()).toBe(0); // the new address does not answer: the old one works as ever
  await d.p.evaluate(()=>{localStorage.setItem('dc2-shelf-height','333');localStorage.setItem('dc-points:x','secret')});await d.p.goto('about:blank');back();const said=d.p.waitForFunction(()=>document.querySelector('.move-page h2')?.textContent);await d.open({old:true}).catch(()=>{});expect(await(await said).jsonValue()).toBe('Flash 주소가 바뀌었어요');await atNew(d.p);await d.synced();
  expect(await d.p.evaluate(()=>[location.hash,localStorage.getItem('dc2-shelf-height'),localStorage.getItem('dc-points:x')])).toEqual(['','333',null]);await expect(d.p.locator('.decktile').first()).toBeVisible();expect(d.errs.filter(e=>!/ERR_FAILED|Service Worker|seat taken/.test(e))).toEqual([])}finally{await F.close()}});
test('old address: answers that never reached the server are sent first, then it moves by itself',async({browser})=>{
 const {start,answer}=await import('../../dev/harness/fake-cloud.mjs'),F=await twoDevices(browser);test.setTimeout(45000);try{const d=await F.dev('pc');const back=await noNew(d);await d.open({old:true});await allSent(d);const n=(await F.server()).events.length;d.on=false;await start(d.p,'덱 1');for(let i=0;i<3;i++)await answer(d.p);await d.p.waitForTimeout(800);
  expect((await F.server()).events.length).toBe(n);await d.p.goto('about:blank');back();d.on=true;await d.open({old:true});await d.p.waitForSelector('.active-study');await d.p.waitForTimeout(4000);expect(new URL(d.p.url()).hostname).toBe('daily-cards-8fe0b.web.app'); /* a study under way is not cut off */await d.p.locator('#brand').click();await atNew(d.p);expect((await F.server()).events.length).toBe(n+3);await d.synced();expect((await d.rec()).n).toBe(n+3)}finally{await F.close()}});
test('phone, old address: a draft and a deck made without signing in keep it open; the line says what, and going anyway asks first',async({browser})=>{
 test.setTimeout(45000);const F=await twoDevices(browser);try{const d=await F.dev('ph',{phone:true});const back=await noNew(d);await d.open({old:true});await allSent(d);
  const put=(k,v)=>d.p.evaluate(([k,v])=>new Promise(ok=>{const r=indexedDB.open('dailycards',1);r.onsuccess=()=>{const t=r.result.transaction('data','readwrite');t.objectStore('data').put(v,k);t.oncomplete=()=>{r.result.close();ok()}}}),[k,v]);
  await put('v2:account:u1:drafts',[{id:'x',type:'text',front:'초안',back:'답'}]);await d.p.goto('about:blank');back();await d.open({old:true});await d.synced();const bar=d.p.locator('#moveBar');await expect(bar).toContainText('초안을 저장하거나 지우면',{timeout:15000});
  await bar.getByRole('button').click();const box=d.p.locator('dialog[open]');await expect(box).toContainText('저장하지 않은 카드 초안');await box.getByRole('button',{name:'취소'}).click();expect(new URL(d.p.url()).hostname).toBe('daily-cards-8fe0b.web.app');
  await put('v2:account:u1:drafts',[]);await atNew(d.p);await d.synced()}finally{await F.close()}});

// 오답 통계 (2026-12-28): counts per card from the answers already written down, 카드순/오답순, export, and 초기화 keeps them
const missSeed=()=>{const t=Date.now()-3600000,ev=(id,rating,k)=>({id,rating,time:t+k*1000,attemptId:id+'-'+k});return{decks:[plainDeck('d1','뼈'),plainDeck('d2','근육')],cards:[...['위팔뼈','노뼈','자뼈','=손배뼈'].map((b,i)=>({...plainCard('c'+(i+1),'d1','이름은? '+(i+1)),back:b,explanation:i===1?'가쪽에 있다':''})),plainCard('x1','d2','다른 덱')],ratings:{c1:'known',c2:'missed',c3:'known',c4:'missed'},
 events:[ev('c1','known',1),ev('c2','missed',2),ev('c2','missed',3),ev('c2','missed',4),ev('c3','missed',5),ev('c3','known',6),ev('c4','missed',7),ev('x1','missed',8)]}};
const openMiss=async(page,id='d1')=>{await page.locator(DECK+'[data-item-id="'+id+'"] [data-action="deck-misses"]').evaluate(e=>e.click());await expect(page.locator('#modal .miss-window')).toBeVisible()};
test('오답 통계: every card with how often it was missed, 카드순 · 오답순, a row opens to its answer',async({page})=>{await open(page);await seedState(page,missSeed());await openMiss(page);
 await expect(page.locator('.miss-sum')).toHaveText('틀린 카드 3 / 4장 · 모두 5번 틀렸어요');const nums=()=>page.locator('.miss-list .jump-num').allTextContents(),ns=()=>page.locator('.miss-list .miss-n').allTextContents();
 expect(await nums()).toEqual(['2','3','4','1']);expect(await ns()).toEqual(['3번','1번','1번','0번']);
 await page.locator('[data-miss-sort="deck"]').click();expect(await nums()).toEqual(['1','2','3','4']);await expect(page.locator('[data-miss-sort="deck"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('.miss-row').nth(1).locator('summary').click();await expect(page.locator('.miss-body')).toContainText('노뼈');await expect(page.locator('.miss-body')).toContainText('가쪽에 있다');
 await page.locator('[data-miss-sort="most"]').click();await page.locator('[data-miss-act="study"]').click();await expect(page.locator('.active-study')).toBeVisible();await expect(page.locator('#main')).toContainText('이름은? 2');await expect(page.locator('#main')).toContainText('1 / 3')});
test('오답 통계: exports what is shown — CSV of every card, JSON of the missed ones',async({page})=>{await open(page);await seedState(page,missSeed());await openMiss(page);const fs=await import('node:fs');
 await page.locator('[data-miss-sort="most"]').click();await page.locator('[data-miss-out]').click();const [csv]=await Promise.all([page.waitForEvent('download'),page.locator('[data-miss-act="csv"]').click()]);expect(csv.suggestedFilename()).toMatch(/뼈 오답 통계.*\.csv$/);
 const lines=fs.readFileSync(await csv.path(),'utf8').split('\r\n');expect(lines[0]).toBe('\ufeff번호,카드 제목,문제,정답,틀린 횟수,마지막으로 틀린 날');expect(lines).toHaveLength(6);expect(lines[1]).toMatch(/^2,.*이름은\? 2,노뼈,3,\d{4}-\d\d-\d\d$/);expect(lines[3]).toContain("'=손배뼈");expect(lines[4]).toMatch(/위팔뼈,0,$/);
 await openMiss(page);await page.locator('[data-miss-out]').click();const [js]=await Promise.all([page.waitForEvent('download'),page.locator('[data-miss-act="file"]').click()]);expect(JSON.parse(fs.readFileSync(await js.path(),'utf8')).cards.map(c=>c.back)).toEqual(['노뼈','자뼈','=손배뼈'])});
test('오답 통계: the PDF 문제지 holds the missed cards in the order shown, each with its count',async({page})=>{await page.addInitScript(()=>{window.__printed=0;window.print=()=>{window.__printed++}});await open(page);await seedState(page,missSeed());await openMiss(page);
 await page.locator('[data-miss-sort="most"]').click();await page.locator('[data-miss-out]').click();await page.locator('[data-miss-act="pdf"]').click();await expect.poll(()=>page.evaluate(()=>window.__printed)).toBe(1);
 const t=await page.evaluate(()=>[document.body,...[...document.querySelectorAll('iframe')].map(f=>f.contentDocument?.body)].map(b=>b?.textContent||'').join(' '));expect(t).toContain('3번 틀림');expect(t.indexOf('3번 틀림')).toBeLessThan(t.indexOf('1번 틀림'))});
test('오답 통계: 초기화 keeps the counts, 횟수 지우기 empties them and 실행 취소 brings them back',async({page})=>{await open(page);await seedState(page,missSeed());
 await page.locator(DECK+'[data-item-id="d1"] [data-action="reset"]').first().evaluate(e=>e.click());await expect(page.locator('#modalBody')).toContainText('틀린 횟수는 그대로');await page.locator('#modalOK').click();await expect(page.locator('#toast')).toContainText('초기화');await page.locator('#toast button').first().click();
 const miss=async()=>(await savedState(page)).events.filter(e=>e.rating==='missed').length;await expect.poll(async()=>(await savedState(page)).events.length).toBe(8);expect(await miss()).toBe(6);
 await openMiss(page);await expect(page.locator('.miss-sum')).toContainText('모두 5번');await page.locator('[data-miss-act="clear"]').click();await page.locator('#modalOK').click();await expect(page.locator('#toast')).toContainText('지웠어요');await expect.poll(miss).toBe(1);expect((await savedState(page)).ratings.c2).toBe('missed');
 await page.locator('#toast button').first().click();await expect.poll(miss).toBe(6)});
test('사진은 WebP로: a screenshot is put in small, small ones and GIFs as they are, see-through stays; 회전 and 자르기 always happen, and the covers find the same names on it (2026-12-28)',async({page})=>{
 await open(page);await make(page,'deck','사진 덱');await startEditor(page);
 const pics=await page.evaluate(()=>{const mk=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'));return c.toDataURL('image/png').split(',')[1]};let x=7;const R=()=>(x=(x*1103515245+12345)&0x7fffffff)/0x7fffffff;
  const dots=(g,n,W,H)=>{for(let i=0;i<n;i++){g.fillStyle=`rgb(${R()*255},${R()*255},${R()*255})`;g.fillRect(R()*W,R()*H,24,24)}};
  return{shot:mk(1100,700,g=>{g.fillStyle='#fff';g.fillRect(0,0,1100,700);const gr=g.createLinearGradient(0,0,700,700);gr.addColorStop(0,'#a33');gr.addColorStop(1,'#35c');g.fillStyle=gr;g.fillRect(0,0,700,700);dots(g,1500,680,700)}),clear:mk(900,500,g=>dots(g,2500,500,500)),small:mk(80,60,g=>dots(g,4,80,60))}});
 const put=(n,b,t='image/png')=>page.locator('[data-media-file="front"]').setInputFiles({name:n,mimeType:t,buffer:Buffer.from(b,'base64')}),img=page.locator('.mediaarea img'),src=i=>img.nth(i).getAttribute('src'),bytes=b=>Buffer.from(b,'base64').length;
 expect(bytes(pics.shot)).toBeGreaterThan(61440);expect(bytes(pics.clear)).toBeGreaterThan(61440);
 await put('shot.png',pics.shot);await expect(img).toHaveCount(1);expect(await src(0)).toMatch(/^data:image\/webp/);expect((await src(0)).length).toBeLessThan(pics.shot.length);
 await put('clear.png',pics.clear);await expect(img).toHaveCount(2);expect(await src(1)).toMatch(/^data:image\/webp/);
 expect(await img.nth(1).evaluate(async i=>{await i.decode();const c=document.createElement('canvas');c.width=900;c.height=500;const g=c.getContext('2d');g.drawImage(i,0,0);return g.getImageData(800,250,1,1).data[3]})).toBe(0);
 await put('small.png',pics.small);await expect(img).toHaveCount(3);expect(await src(2)).toBe('data:image/png;base64,'+pics.small);
 const gif='R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';await put('a.gif',gif,'image/gif');await expect(img).toHaveCount(4);expect(await src(3)).toBe('data:image/gif;base64,'+gif);
 // turned again and again: every turn is done, also when the turned photo is no smaller than the one before
 await page.locator('[data-quick-annotate="front"],[data-action="annotate"]').first().click();const big=page.locator('.annotation-panel img').first(),dims=()=>big.evaluate(i=>[i.naturalWidth,i.naturalHeight]);
 for(const d of [[700,1100],[1100,700],[700,1100],[1100,700]]){const was=await big.getAttribute('src');await page.locator('[data-action="rotate-image"]').click();await expect.poll(()=>big.getAttribute('src')).not.toBe(was);await expect.poll(dims).toEqual(d);expect(await big.getAttribute('src')).toMatch(/^data:image\/webp/)}
 const same=await page.evaluate(async()=>{const {pixelsOf,planOf}=await import('/v2/label-look.mjs'),{isName}=await import('/v2/masks.mjs'),{encodePhoto}=await import('/v2/editor.mjs'),W=900,H=640,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);const gr=g.createRadialGradient(300,320,10,300,320,260);gr.addColorStop(0,'#d98');gr.addColorStop(1,'#734');g.fillStyle=gr;g.beginPath();g.ellipse(300,320,250,280,0,0,7);g.fill();
  const masks=[];['Deltoid','Median nerve','A. radialis','Rectus femoris'].forEach((t,i)=>{const y=70+i*120;g.font='20px sans-serif';g.textBaseline='top';g.fillStyle='#111';g.fillText(t,660,y);const w=g.measureText(t).width;masks.push({x:650/W,y:(y-8)/H,w:(w+24)/W,h:38/H,kind:'hide'});g.strokeStyle=i%2?'#c22':'#111';g.lineWidth=2;g.beginPath();g.moveTo(655,y+11);g.lineTo(440,y+30);g.stroke()});
  g.fillStyle='#fff';g.fillRect(660,560,150,32);g.strokeStyle='#000';g.lineWidth=2;g.strokeRect(660,560,150,32);g.fillStyle='#000';g.beginPath();g.arc(678,576,11,0,7);g.fill();
  const P=[];for(const u of [c.toDataURL('image/png'),encodePhoto(c,null)])P.push(planOf(await pixelsOf(u,W,H),masks,isName));const [a,b]=P;return{more:[a.more.length,b.more.length],sides:[a,b].map(p=>p.at.map(q=>q.lines.map(l=>l.side).join()).join('|')),off:Math.max(...a.at.flatMap((q,i)=>['x','y','w','h'].map(k=>Math.abs(q[k]-b.at[i][k])*1000)))}});
 expect(same.more).toEqual([1,1]);expect(same.sides[1]).toBe(same.sides[0]);expect(same.sides[0]).toContain('l');expect(same.off).toBeLessThan(4);
});
test('사진 한도(S-032): a new photo over the limit stays on this phone, said once and in 설정; the cards and answers are saved, and it goes up when there is room (2026-12-28)',async({browser})=>{
 test.setTimeout(60000);const {fake}=await import('../../dev/harness/fake-cloud.mjs'),{cloudflare}=await import('../r2-bed.mjs'),{createHash}=await import('node:crypto'),sha=s=>createHash('sha256').update(s).digest('hex'),F=await fake({browser,rtt:3}),R=cloudflare(),png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
 try{await F.rem.write({schema:2,folders:[],decks:[],cards:[],ratings:{},events:[],trash:[],media:{},settings:{sort:'manual'}},{kind:'legacy',revision:0,manifest:null});
  for(let i=0;i<2000;i++)R.files.set('users/u1/'+sha('d'+i),{b:{length:1},uploaded:new Date()});const d=await F.dev('phone',{phone:true}),p=d.p;await d.c.route('**/v2/r2-config.mjs*',r=>r.fulfill({contentType:'text/javascript',body:"export const R2_URL='https://media.example'"}));
  let asks=0;await d.c.route('https://media.example/**',async r=>{asks++;const q=r.request(),h=q.headers(),x=await R.call(new URL(q.url()).pathname,{method:q.method(),body:q.postDataBuffer(),as:h.authorization?R.token():undefined,headers:Object.fromEntries(Object.entries(h).filter(([k])=>/^(x-|content-type)/.test(k)))});await r.fulfill({status:x.status,headers:Object.fromEntries(x.headers),body:Buffer.from(await x.arrayBuffer())}).catch(()=>{})});
  const saved=()=>{const m=F.docs.get('users/u1/v2/manifest').manifest;return m.media||{}},held=p.locator('[data-photos-held]');
  await d.open();await d.synced();await make(p,'deck','한도 덱');await startEditor(p);await p.locator('[data-media-file="front"]').setInputFiles({name:'a.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await expect(p.locator('.mediaarea img')).toHaveCount(1);await p.locator('#backEditor').fill('답');await save(p);await finishDeck(p);
  await expect(p.locator('#toast')).toContainText('이 기기에만 보관됐어요',{timeout:20000});await expect.poll(()=>Object.values(saved()).map(a=>a.length)).toEqual([0]);expect([...F.docs.values()].some(v=>String(v.payload).includes(png.slice(0,40)))).toBe(false);
  await navTo(p,'settings');await expect(held).toContainText('사진 1장은 한도');expect(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);if(process.env.SHOT)await held.scrollIntoViewIfNeeded().then(()=>p.screenshot({path:process.env.SHOT}));
  // opened again: the photo is there, still told in 설정; with room again it goes up with the next save
  await p.reload();await expect(p.locator('#syncStatus')).toContainText('공부 기록은 정상 저장',{timeout:20000});await navTo(p,'settings');await expect(held).toContainText('사진 1장은 한도');R.files.clear();R.restart();await navTo(p,'home');await make(p,'folder','새 폴더');await expect.poll(()=>Object.values(saved()).map(a=>a[0]?.r2),{timeout:20000}).toEqual([1]);await navTo(p,'settings');await expect(held).toHaveCount(0);expect(asks).toBeLessThan(12)
 }finally{await F.close()}});
test('기존 사진 자동 이관: moves by itself in the background, 설정 shows it with a bar and can stop it or go on at once, a day without free use says so only to who pressed; new photos go there by themselves (2026-12-29)',async({browser})=>{
 test.setTimeout(60000);const {fake}=await import('../../dev/harness/fake-cloud.mjs'),{cloudflare}=await import('../r2-bed.mjs'),{createHash}=await import('node:crypto');const sha=s=>createHash('sha256').update(s).digest('hex'),F=await fake({browser,rtt:3}),R=cloudflare();
 try{const media={},cards=[];for(let i=0;i<200;i++){const data='data:image/png;base64,'+Buffer.from('photo '+String(i).padStart(6,'0')).toString('base64')+'A'.repeat(400),k=sha(data);media[k]={data};cards.push({id:'c'+i,deckId:'d1',type:'text',front:'문제 '+i,back:'답',explanation:'',accepted:[],options:[],correctIndices:[],frontMedia:[k],backMedia:[]})}
  await F.rem.write({schema:2,folders:[],decks:[{id:'d1',name:'사진 덱',folderId:null,color:'none',description:'',studySettings:{gradingMode:'individual',random:false}}],cards,ratings:{},events:[],trash:[],media,settings:{sort:'manual'}},{kind:'legacy',revision:0,manifest:null});
  const kinds=()=>{const m=F.docs.get('users/u1/v2/manifest').manifest,all=m.mediaIndex?JSON.parse(m.mediaIndex.map(r=>F.docs.get('users/u1/v2/manifest/chunks/'+r.key).payload).join('')):m.media,n=Object.values(all).filter(a=>a[0]?.r2===1).length;return[n,Object.keys(all).length-n]};
  // the address is not set: nothing about it anywhere, and nothing is asked
  const a=await F.dev('off');await a.open();await a.synced();await navTo(a.p,'settings');await expect(a.p.locator('[data-photo-count]')).toContainText('200장');await expect(a.p.locator('.move-photos')).toHaveCount(0);await a.p.close();expect(R.count.head+R.count.put+R.count.keys).toBe(0);
  let hold=null,quota=false,seen=0,go2,wait2=new Promise(r=>go2=r);const d=await F.dev('on',{phone:true});await d.c.route('**/v2/r2-config.mjs*',r=>r.fulfill({contentType:'text/javascript',body:"export const R2_URL='https://media.example/'"}));
  await d.c.route('https://media.example/**',async r=>{const q=r.request();if(q.method()==='PUT'){if(++seen>50&&wait2)await wait2;if(hold)await hold;if(quota)return r.fulfill({status:429,headers:{'access-control-allow-origin':'*'}})}const h=q.headers(),x=await R.call(new URL(q.url()).pathname,{method:q.method(),body:q.postDataBuffer(),as:h.authorization?R.token():undefined,headers:Object.fromEntries(Object.entries(h).filter(([k])=>/^(x-|content-type)/.test(k)))});await r.fulfill({status:x.status,headers:Object.fromEntries(x.headers),body:Buffer.from(await x.arrayBuffer())}).catch(()=>{})});
  let free;hold=new Promise(r=>free=r);const shot=n=>process.env.SHOT?box.scrollIntoViewIfNeeded().then(()=>d.p.screenshot({path:process.env.SHOT+n+'.png'})):null,said=()=>d.p.evaluate(()=>window.__said),box=d.p.locator('.move-photos'),go=box.locator('[data-action="photos-move"]');
  await d.p.addInitScript(()=>{window.__said=[];addEventListener('DOMContentLoaded',()=>new MutationObserver(()=>{const t=document.querySelector('#toast')?.textContent;if(t)window.__said.push(t)}).observe(document.querySelector('#toast'),{childList:true,subtree:true,characterData:true}))});
  await d.open();await d.synced();await navTo(d.p,'settings');await expect(box).toContainText('내 사진 200장');await expect(box).toContainText('자동으로 옮겨져요');await expect(go).toHaveText('지금 이어서 옮기기');
  // nothing pressed: a few seconds later it goes, 40 at a time on a phone
  await expect(box.locator('.boot-bar')).toBeVisible({timeout:15000});await expect(box).toContainText('자동으로 옮기는 중… 옮긴 사진 0 / 200장');hold=null;free();await expect.poll(()=>kinds()[0],{timeout:20000}).toBe(40);await expect(box).toContainText(/옮긴 사진 (4\d|50) \/ 200장/);await shot(1);
  // stopped in the second lot: the first stays moved, the button to go on is there; nothing was said
  await box.locator('[data-action="photos-move-stop"]').click();await expect(box).toContainText('멈추는 중');wait2=null;go2();await expect(go).toBeVisible();await expect(box).toContainText('사진 160장');await expect(box).toContainText('잠시 멈췄어요');expect(kinds()).toEqual([40,160]);expect(await d.p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);await shot(2);expect((await said()).filter(t=>/사진|옮/.test(t))).toEqual([]);
  // the day's free use is spent: said to the one who pressed, and nothing half done
  quota=true;await go.click();await expect(d.p.locator('#toast')).toContainText('무료 사용량');await expect(go).toBeVisible();expect(kinds()).toEqual([40,160]);quota=false;
  // opened again: it goes on where it was, 설정 never opened; no photo goes a second time
  await d.p.reload();await d.synced();await expect.poll(()=>kinds(),{timeout:35000}).toEqual([200,0]);expect((await said()).filter(t=>/사진|옮/.test(t))).toEqual([]);await navTo(d.p,'settings');await expect(box).toContainText('사진을 모두 옮겼어요');expect(R.stored().length).toBe(200);expect(R.count.put).toBe(200);await shot(3);
  // another device shows a moved photo; a new one goes there with its card
  const s=await F.dev('second');await s.c.route('**/v2/r2-config.mjs*',r=>r.fulfill({contentType:'text/javascript',body:"export const R2_URL='https://media.example'"}));await s.c.route('https://media.example/**',async r=>{const q=r.request(),h=q.headers(),x=await R.call(new URL(q.url()).pathname,{method:q.method(),body:q.postDataBuffer(),as:h.authorization?R.token():undefined,headers:Object.fromEntries(Object.entries(h).filter(([k])=>/^(x-|content-type)/.test(k)))});await r.fulfill({status:x.status,headers:Object.fromEntries(x.headers),body:Buffer.from(await x.arrayBuffer())}).catch(()=>{})});
  await d.p.close();await s.open();const gets=R.count.get;await s.p.locator('#seatAsk button').first().or(s.p.locator(DECK).first()).first().waitFor();if(await s.p.locator('#seatAsk').count())await s.p.locator('#seatAsk button').first().click();await expect(s.p.locator(DECK)).toHaveCount(1,{timeout:15000});await s.p.locator(DECK).first().locator('[data-action="open-deck"]').first().evaluate(e=>e.click());await expect.poll(()=>R.count.get).toBeGreaterThan(gets);await expect(s.p.locator('.cardrow .thumb').first()).toHaveAttribute('src',/^data:image\/png/);
  expect(d.errs.filter(e=>!/move photos|429|Service Worker registration|seat taken/.test(e))).toEqual([])
 }finally{await F.close()}});

test('박스형: a box shows the name, the count, the bar, the start buttons, ☆ and 三 — the tools wait in the 三 window (2027-01-02)',async({page})=>{
 await page.setViewportSize({width:1400,height:850});await open(page);
 const cards=[];for(const [d,n] of [['a',3],['b',2],['s',1]])for(let i=0;i<n;i++)cards.push({id:d+i,deckId:d,type:'basic',front:'Q'+d+i,back:'A'});
 const state={schema:2,folders:[{id:'f',name:'폴더',parentId:null,color:'none'},{id:'sf',name:'공유 폴더',parentId:null,color:'none',shared:true}],decks:[{id:'a',name:'Short',folderId:null,color:'none',description:''},{id:'b',name:'Check list 1 Axial skeleton, vertebral column, sternum and the ribs with a long name',folderId:null,color:'none',description:''},{id:'s',name:'공유 덱',folderId:'sf',color:'none',description:'',shared:true}],cards,ratings:{b0:'known',b1:'known'},events:[],trash:[],media:{},settings:{sort:'manual',layout:'grid'}};
 await page.locator('[data-nav="settings"]').click();await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await navTo(page,'home');
 const a=page.locator('.decktile[data-item-id="a"]'),b=page.locator('.decktile[data-item-id="b"]'),f=page.locator('.foldertile[data-item-id="f"]'),seen=t=>t.evaluate(e=>[...e.querySelectorAll('button')].filter(x=>x.offsetParent&&!x.disabled&&getComputedStyle(x).visibility!=='hidden').map(x=>x.dataset.action));
 expect((await seen(a)).sort()).toEqual(['star','study','study','tile-more'].sort());expect((await seen(f)).sort()).toEqual(['open-folder','star','tile-more']);
 // one height for the counts, the bars and the buttons of a row, and nothing over the name
 const y=t=>t.evaluate(e=>['.deck-total','.progress-track','.study-what'].map(q=>Math.round(e.querySelector(q).getBoundingClientRect().top)));expect(await y(a)).toEqual(await y(b));
 expect(await b.evaluate(e=>{const r=q=>e.querySelector(q).getBoundingClientRect();return r('h3').right<=r('[data-action="star"]').left&&r('[data-action="star"]').right<=r('.tile-more').left&&r('.deck-total').top>=r('h3').bottom})).toBe(true);
 await a.locator('.tile-more').click();const pop=page.locator('.tile-pop');await expect(pop.locator('[data-action="open-deck"]')).toHaveText('편집');await expect(pop.locator('[data-action="star"]')).toHaveCount(0);await expect(pop.locator('[data-action="delete"],[data-action="reset"],[data-action="deck-exam"],[data-action="deck-random"],[data-action="deck-timer"],[data-action="duplicate"],[data-action="deck-export"],[data-action="deck-misses"]')).toHaveCount(8);
 await pop.locator('[data-action="deck-exam"]').click();await expect(a.locator('[data-action="deck-exam"]')).toHaveAttribute('aria-pressed','true');
 await page.keyboard.press('Escape');await expect(pop).toHaveCount(0);await a.locator('[data-action="star"]').click();await expect(a.locator('[data-action="star"]')).toHaveClass(/on/);
 // picking: the tick and the name on one line, no tools
 await page.locator('[data-action="select-mode"]').first().click();await expect.poll(()=>b.evaluate(e=>{const t=e.querySelector('input[data-select]').getBoundingClientRect(),h=e.querySelector('h3').getBoundingClientRect();return [t.right<=h.left,t.top<h.top+24,[...e.querySelectorAll('.icon')].filter(x=>x.offsetParent).map(x=>x.dataset.action)]})).toEqual([true,true,[]]);
 // a shared box: 복사 beside ☆
 await navTo(page,'shared');const sf=page.locator('.foldertile[data-item-id="sf"]');await expect(sf.locator('[data-action="share-copy"]')).toBeVisible();await sf.locator('[data-action="open-folder"]').click();const sd=page.locator('.decktile[data-item-id="s"]');await expect(sd.locator('[data-action="share-copy"]')).toBeVisible();
 // the phone keeps 三 alone in the corner; its window holds ☆ and 복사 too
 await page.setViewportSize({width:390,height:844});await expect(sd.locator('[data-action="share-copy"]')).toBeHidden();await sd.locator('.tile-more').click();await expect(pop.locator('[data-action="star"],[data-action="share-copy"]')).toHaveCount(2);
});
test('오늘 복습: one line on the home page for the cards about to be forgotten — it goes when they are done, 100 at a time',async({page})=>{
 const ago=d=>Date.now()-d*86400000,lib=(n,record)=>{const cards=[...Array(n)].map((_,i)=>({id:'c'+i,deckId:'a',type:'basic',front:'Q'+i,back:'A'+i})),ratings={},events=[];for(const [i,rating,days] of record){ratings['c'+i]=rating;events.push({id:'c'+i,rating,time:ago(days),attemptId:'t'+i})}
  return{schema:2,folders:[],decks:[{id:'a',name:'Due',folderId:null,color:'none',description:''}],cards,ratings,events,trash:[],media:{},settings:{}}};
 const restore=async state=>{await navTo(page,'settings');await page.locator('#backupFile').setInputFiles({name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(state))});await page.locator('#modalOK').click();await expect(page.locator('#modal')).not.toBeVisible();await navTo(page,'home')};
 const row=page.locator('.due-review'),start=page.locator('.due-review [data-action="study-due"]'),known=async()=>{await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click()};
 await open(page);await expect(row).toHaveCount(0);
 await restore(lib(2,[[0,'missed',2],[1,'known',0]]));await expect(row).toContainText('1장 · 잊을 때 된 카드');await expect(start).toHaveText('▶ 오늘 복습 · 1장');
 await start.click();await expect(page.locator('.study-deck-name')).toHaveText('오늘 복습');await known();
 await expect(page.locator('.summary-view')).toContainText('오늘 복습');await expect(page.locator('.summary-view [data-action="study-due"]')).toHaveCount(0);
 await page.locator('.summary-view [data-action="study-exit"]').click();await expect(page.locator('.home-heading h1')).toBeVisible();await expect(row).toHaveCount(0);
 await restore(lib(105,[...Array(105)].map((_,i)=>[i,'missed',2])));await expect(row).toContainText('전체 105장 중 100장');await expect(start).toHaveText('▶ 오늘 복습 · 100장');
 await start.click();await known();await page.locator('.study-jump-open').click();await page.locator('[data-action="study-jump"][data-index="99"]').click();await page.locator('.study-arrow [data-action="study-skip"]').click();
 const more=page.locator('.summary-view [data-action="study-due"]');await expect(more).toHaveText('▶ 오늘 복습 계속 · 100장');await expect(more).toHaveAttribute('title','남은 오늘 복습 104장');
 await more.click();await expect(page.locator('.study-deck-name')).toHaveText('오늘 복습');await expect(page.locator('[data-action="study-strip"]')).toHaveCount(100);
 await page.locator('.study-top [data-action="study-exit"]').click();await expect(start).toHaveText('▶ 오늘 복습 · 100장');await expect(row).toContainText('전체 104장 중 100장');
});
