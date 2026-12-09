
import {test,expect} from '@playwright/test';
const url='http://127.0.0.1:4173/v2/';
async function open(page){await page.goto(url);await expect(page.locator('#main h1')).toHaveText('나의 학습 덱');await expect(page.locator('#syncStatus')).toContainText('기기 내 저장')}
async function make(page,kind,name){await page.locator('#new').click();await page.locator('#newMenu [data-create-kind="'+kind+'"]').click();await page.locator('#itemName').fill(name);await page.locator('#modalOK').click();if(kind==='deck')await expect(page.locator('#main h1')).toHaveText(name);else await expect(page.getByRole('heading',{name,exact:true})).toBeVisible()}
async function startEditor(page){await page.locator('[data-action="add-card"]').click();await page.locator('[data-method="single"]').click();await expect(page.locator('#cardType')).toBeVisible()}
async function save(page){await page.locator('#continuous').uncheck();await page.locator('[data-action="save-card"]').click()}
test('create nested folders and colored deck, save card, study, favorite, trash and restore',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);await make(page,'folder','해부학');await page.getByRole('button',{name:/해부학/}).click();await make(page,'folder','상지');await page.getByRole('button',{name:/상지/}).click();await make(page,'deck','Nerves');await startEditor(page);await page.locator('#frontEditor').fill('Axillary nerve의 기능?');await page.locator('#backEditor').fill('Deltoid');await save(page);await expect(page.locator('.cardrow')).toHaveCount(1);await page.locator('[data-action="star"][data-kind="card"]').click();await expect(page.locator('.cardrow .star-on')).toBeVisible();await page.locator('[data-action="home"]').click();await expect(page.locator('.decktile')).toHaveCount(1);await page.locator('[data-action="study"][data-mode="all"]').click();await page.locator('[data-action="study-submit"]').click();await page.locator('[data-action="study-rate"][data-rating="known"]').click();await page.locator('[data-action="study-next"]').click();await expect(page.getByRole('heading',{name:'학습 완료!'})).toBeVisible();await page.locator('[data-action="study-exit"]').click();await page.locator('[data-action="open-deck"]').click();await page.locator('[data-action="delete"][data-kind="card"]').click();await page.locator('#modalOK').click();await expect(page.locator('.cardrow')).toHaveCount(0);await page.locator('[data-nav="trash"]').click();await expect(page.getByText(/Axillary nerve/)).toBeVisible();await page.locator('[data-action="restore"]').click();await expect(page.getByText('휴지통이 비어 있습니다.')).toBeVisible();await page.locator('[data-nav="favorites"]').click();await expect(page.getByText('Axillary nerve의 기능?')).toBeVisible();await page.reload();await expect(page.locator('#main h1')).toHaveText('나의 학습 덱');expect(errors).toEqual([])
});
test('manual submission, auto grading, shuffled options and persisted preference',async({page})=>{
 await open(page);await make(page,'deck','MCQ');await startEditor(page);await page.locator('#cardType').selectOption('mcq');await page.locator('#frontEditor').fill('Nerve?');await page.locator('#choices').fill('Wrong\nRight\nOther');await page.locator('#correctChoice').fill('2');await save(page);await expect(page.locator('.cardrow')).toHaveCount(1);await page.locator('[data-action="home"]').click();await page.locator('[data-action="study"][data-mode="all"]').click();await page.locator('[data-action="study-choice"][data-index="1"]').click();await expect(page.locator('.choice.right')).toHaveCount(0);await page.locator('[data-action="study-submit"]').click();await expect(page.locator('.choice.right')).toContainText('Right');await expect(page.locator('[data-action="study-rate"][data-rating="known"]')).toHaveClass(/primary/);await page.locator('[data-action="study-rate"][data-rating="missed"]').click();await page.locator('[data-action="study-next"]').click();await page.locator('[data-action="study-exit"]').click();await page.locator('[data-action="study"][data-mode="missed"]').click();await page.locator('#studyAuto').uncheck();await page.locator('[data-action="study-choice"][data-index="1"]').click();await page.locator('[data-action="study-submit"]').click();await expect(page.locator('[data-action="study-next"]')).toBeDisabled();await page.reload();await page.locator('[data-nav="settings"]').click();await expect(page.locator('#autoGrade')).not.toBeChecked()
});
test('multiple cloze blanks individually and all reveal; local draft retained',async({page})=>{
 await open(page);await make(page,'deck','Cloze');await startEditor(page);await page.locator('#cardType').selectOption('cloze');await page.locator('#frontEditor').fill('The {{Axillary nerve}} innervates {{Deltoid}}.');await save(page);await expect(page.locator('.cardrow')).toHaveCount(1);await page.locator('[data-action="home"]').click();await page.locator('[data-action="study"][data-mode="all"]').click();await expect(page.locator('.blank')).toHaveCount(2);await page.locator('.blank').first().click();await expect(page.locator('.blank.revealed')).toHaveCount(1);await page.locator('[data-action="cloze-all"]').click();await expect(page.locator('.blank.revealed')).toHaveCount(2);await page.locator('[data-action="study-exit"]').click();await page.locator('[data-action="open-deck"]').click();await startEditor(page);await page.locator('#frontEditor').fill('Draft preserved');await page.locator('[data-action="editor-back"]').click();await page.locator('[data-nav="drafts"]').click();await expect(page.getByText('Draft preserved')).toBeVisible();await page.reload();await page.locator('[data-nav="drafts"]').click();await expect(page.getByText('Draft preserved')).toBeVisible()
});
function makePDF(){
 const streams=['BT /F1 18 Tf 40 700 Td (Question page) Tj ET','BT /F1 18 Tf 40 700 Td (Answer page) Tj ET'];let obj=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',...streams.map(s=>'<< /Length '+s.length+' >>\nstream\n'+s+'\nendstream')];let out='%PDF-1.4\n',offs=[0];obj.forEach((v,i)=>{offs.push(out.length);out+=(i+1)+' 0 obj\n'+v+'\nendobj\n'});const start=out.length;out+='xref\n0 '+offs.length+'\n0000000000 65535 f \n'+offs.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offs.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';return Buffer.from(out)
}
test('real PDF.js imports lossless page pair to image cards',async({page})=>{
 await open(page);await make(page,'deck','PDF');await page.locator('[data-action="add-card"]').click();await page.locator('[data-method="pdf"]').click();await page.locator('#pdfFile').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:makePDF()});await expect(page.locator('#pdfEnd')).toHaveValue('2',{timeout:30000});await page.locator('[data-action="pdf-process"]').click();await expect(page.getByRole('heading',{name:'가져오기 결과 검토'})).toBeVisible({timeout:30000});await expect(page.locator('.importpreview img')).toHaveCount(2);await page.locator('[data-action="pdf-save"]').click();await page.locator('#modalOK').click();await expect(page.locator('.cardrow')).toHaveCount(1,{timeout:15000})
});

test('progress separates viewed-only, correct, incorrect and untouched; custom shortcut persists',async({page})=>{
 await open(page);await make(page,'deck','Keyboard');
 for(const [q,a] of [['First','One'],['Second','Two'],['Third','Three'],['Fourth','Four']]){
  await startEditor(page);await page.locator('#frontEditor').fill(q);await page.locator('#backEditor').fill(a);await save(page)
 }
 await expect(page.locator('.cardrow')).toHaveCount(4);
 await page.locator('[data-nav="settings"]').click();
 await page.locator('[data-action="bind-shortcut"][data-key-action="reveal"]').click();
 await page.keyboard.press('KeyR');
 await expect(page.locator('[data-key-action="reveal"] kbd')).toHaveText('R');
 await page.reload();await expect(page.locator('#main h1')).toHaveText('나의 학습 덱');
 await page.locator('[data-action="study"][data-mode="all"]').click();
 await expect(page.locator('.prompt')).toContainText('First');
 await page.keyboard.press('KeyR');await expect(page.locator('.prompt')).toContainText('One');
 await page.keyboard.press('Digit1');await expect(page.locator('[data-rating="known"]')).toHaveClass(/primary/);
 await page.keyboard.press('ArrowRight');await expect(page.locator('.prompt')).toContainText('Second');
 await page.keyboard.press('KeyR');await expect(page.locator('.prompt')).toContainText('Two');
 await page.keyboard.press('Digit2');await expect(page.locator('[data-rating="missed"]')).toHaveClass(/primary/);
 await page.keyboard.press('ArrowRight');await expect(page.locator('.prompt')).toContainText('Third');
 await page.locator('[data-action="study-exit"]').click();
 await expect(page.locator('.decktile .progress-track')).toHaveAttribute('aria-label','암기 완료 1장, 오답 1장, 확인만 함 1장, 미학습 1장');
 await page.locator('[data-nav="settings"]').click();
 await page.locator('[data-action="bind-shortcut"][data-key-action="next"]').click();
 await page.keyboard.press('KeyR');await expect(page.locator('#toast')).toContainText('이미 지정된 키');
 await page.locator('[data-action="reset-shortcuts"]').click();await expect(page.locator('[data-key-action="reveal"] kbd')).toHaveText('Space')
});

test('consolidated card chooser, inline creation menu, escape/outside and data import',async({page})=>{
 await open(page);await expect(page.locator('#new')).toHaveAttribute('aria-expanded','false');await page.locator('#new').click();await expect(page.locator('#new')).toHaveAttribute('aria-expanded','true');await expect(page.locator('#modal')).not.toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('#new')).toHaveAttribute('aria-expanded','false');
 await make(page,'deck','UI Test');await expect(page.locator('[data-action="pdf-import"],[data-action="data-import"]')).toHaveCount(0);await expect(page.locator('[data-action="bulk-editor"]')).toBeDisabled();await page.locator('[data-action="add-card"]').click();await expect(page.locator('[data-method]')).toHaveCount(4);await expect(page.locator('#modalFooter')).not.toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('#modal')).not.toBeVisible();await page.locator('[data-action="add-card"]').click();await page.locator('[data-method="bulk"]').click();await expect(page.locator('h1')).toHaveText('일괄 작성');await page.locator('[data-action="bulk-back"]').click();await page.locator('[data-action="add-card"]').click();await page.locator('[data-method="data"]').click();await expect(page.locator('#importText')).toBeVisible();await expect(page.locator('#modalFooter')).toBeVisible()
});
test('mobile create entry opens sidebar and inline menu',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page);await page.locator('[data-action="open-create-menu"]').click();await expect(page.locator('#new')).toHaveAttribute('aria-expanded','true');await page.locator('[data-create-kind="folder"]').click();await expect(page.locator('#itemName')).toBeVisible();await page.locator('#itemName').fill('모바일 폴더');await page.locator('#modalOK').click();await expect(page.getByRole('heading',{name:'모바일 폴더'})).toBeVisible()
});

test('retired version has no public page or assets and no settings link',async({page,request})=>{
 await open(page);await page.locator('[data-nav="settings"]').click();await expect(page.locator('a[href="/legacy.html"]')).toHaveCount(0);for(const path of ['/legacy.html','/core.js','/cloud.js','/boot.js','/deck-ui.js','/deck-editor.js','/library.js','/sample-cards.json']){const r=await request.get('http://127.0.0.1:4173'+path);expect(r.status()).toBe(404)}
});

test('list drag retains row dimensions, one-shot sort permits drag, and favorite icons stay small',async({page})=>{
 await open(page);for(const n of ['Zulu','Alpha','Bravo']){await make(page,'deck',n);await startEditor(page);await page.locator('#frontEditor').fill(n+' question');await page.locator('#backEditor').fill('answer');await save(page);await page.locator('[data-action="home"]').click()}
 await page.locator('[data-action="layout"][data-value="list"]').click();
 await page.locator('#sort').selectOption('name');await expect(page.locator('.decktile h3')).toHaveText(['Alpha','Bravo','Zulu']);await expect(page.locator('#sort')).toHaveValue('');
 const first=page.locator('.decktile').first(),last=page.locator('.decktile').last(),handle=first.locator('.grip');const r=await first.boundingBox(),h=await handle.boundingBox(),z=await last.boundingBox();
 await page.mouse.move(h.x+h.width/2,h.y+h.height/2);await page.mouse.down();await page.mouse.move(z.x+z.width/2,z.y+z.height*.75,{steps:15});const ghost=page.locator('.drag-ghost');await expect(ghost).toBeVisible();const box=await ghost.boundingBox();expect(box.height).toBeLessThan(r.height+8);await page.mouse.up();await expect(ghost).toHaveCount(0);await expect(page.locator('.decktile h3')).toHaveText(['Bravo','Zulu','Alpha']);
 await page.locator('.decktile').first().locator('[data-action="star"]').click();await page.locator('[data-nav="favorites"]').click();await expect(page.locator('.resultrow')).toHaveCount(1);await expect(page.locator('.resultrow')).toContainText('Bravo question');const icon=await page.locator('.result-icon svg').boundingBox();expect(icon.width).toBeLessThanOrEqual(35);await page.locator('[data-nav="home"]').click();
 await page.locator('.decktile').first().locator('[data-action="delete"]').click();await expect(page.locator('#modalOK')).toHaveText('삭제');await expect(page.locator('#modalOK')).toHaveCSS('color','rgb(255, 255, 255)');await page.locator('#modalFooter button[value="cancel"]').click();await page.locator('[data-nav="settings"]').click();await expect(page.locator('h1')).toHaveText('설정')
});
