// MCQ choices as rows for the deck card editor and 카드 직접 작성 — the same look and handling as 빠른 수정 (user 2026-12-12 '통일성').
// Each row holds its own text, ✓ and note, so inserting / deleting / dragging never shifts the answer.
// The values still live in the original fields (choices text, answer numbers, notes) — kept as tiny hidden sources that
// every form already reads; typing into those (e.g. tests filling #choices) rebuilds the rows.
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const parseNums=t=>new Set(String(t||'').split(/[^0-9]+/).filter(Boolean).map(n=>Number(n)-1));
const CHECK='<svg class="qc-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
function rowHTML(r,i,notes){return '<div class="qchoice cr-row'+(r.correct?' is-correct':'')+'" data-cr-from="'+(r.from??'-')+'">'
 +'<span class="qc-grip" data-cr-grip title="끌어서 순서 바꾸기" aria-hidden="true"></span>'
 +'<button type="button" class="qc-correct" data-cr-correct aria-pressed="'+!!r.correct+'" title="'+(r.correct?'정답 (누르면 해제)':'정답으로 표시')+'" aria-label="선지 '+(i+1)+' 정답 표시"><span class="qc-no">'+(i+1)+'</span>'+CHECK+'</button>'
 +'<div class="qc-main"><textarea class="qc-text" rows="1" data-cr-text placeholder="선지 '+(i+1)+'" aria-label="선지 '+(i+1)+'">'+esc(r.text)+'</textarea>'
 +(notes?'<textarea class="qc-note" rows="1" data-cr-note placeholder="해설 (선택 · 답을 보면 선지 밑에 작게)" aria-label="선지 '+(i+1)+' 해설">'+esc(r.note)+'</textarea>':'')+'</div>'
 +'<div class="qc-tools"><button type="button" class="qc-tool" data-cr-insert title="아래에 선지 추가" aria-label="선지 '+(i+1)+' 아래에 추가">+</button><button type="button" class="qc-tool qc-remove" data-cr-remove title="선지 삭제" aria-label="선지 '+(i+1)+' 삭제">×</button></div></div>'}
// from: where the choice stood when the field was drawn ('-' = new) — the order goes out through data-cr-order, so the owner can move what is kept
// beside the choices (notes, photos) along with them (2026-12-23: they stayed behind and landed on the next choice).
const rowsFrom=(options,numbers,notes,froms)=>{const nums=parseNums(numbers),lines=(options||[]).map(x=>String(x??'').trim()).filter(Boolean),rows=lines.map((t,i)=>({text:t,correct:nums.has(i),note:String(notes?.[i]??'').replace(/\s*\n\s*/g,' '),from:froms?froms[i]??'-':i}));while(rows.length<2)rows.push({text:'',correct:false,note:''});return rows};
export function choiceRowsHTML({options=[],numbers='',notes=null,src={}}={}){const rows=rowsFrom(options,numbers,notes),withNotes=Array.isArray(notes);
 return '<div class="qchoices cr-field" data-cr-notes="'+(withNotes?1:0)+'">'
  +'<span class="quick-section-label">선지 <span class="small muted">번호 누르면 정답 ✓ · ⋮⋮ 끌어서 순서 · Enter 다음 선지</span></span>'
  +'<textarea class="cr-src" tabindex="-1" aria-hidden="true" '+(src.options||'')+' data-cr-options>'+esc(rows.filter(r=>r.text).map(r=>r.text).join('\n'))+'</textarea>'
  +'<input class="cr-src" tabindex="-1" aria-hidden="true" '+(src.numbers||'')+' data-cr-numbers value="'+esc(rows.filter(r=>r.text).map((r,i)=>r.correct?i+1:0).filter(Boolean).join(', '))+'">'
  +(withNotes?'<textarea class="cr-src" tabindex="-1" aria-hidden="true" '+(src.notes||'')+' data-cr-notes-src>'+esc(rows.filter(r=>r.text).map(r=>r.note).join('\n'))+'</textarea>':'')
  +(src.order?'<input class="cr-src" tabindex="-1" aria-hidden="true" '+src.order+' data-cr-order value="'+orderOf(rows)+'">':'')
  +'<div class="qchoice-list">'+rows.map((r,i)=>rowHTML(r,i,withNotes)).join('')+'</div>'
  +'<div class="qchoice-add"><button type="button" class="with-icon" data-cr-add>+ 선지 추가</button></div></div>'}
const orderOf=rows=>rows.filter(r=>r.text.trim()).map(r=>r.from??'-').join(',');
const fieldOf=el=>el?.closest?.('.cr-field');
const rowsOf=f=>[...f.querySelectorAll('.qchoice-list>.cr-row')];
const readRows=f=>rowsOf(f).map(r=>({text:r.querySelector('[data-cr-text]').value,correct:r.querySelector('[data-cr-correct]').getAttribute('aria-pressed')==='true',note:r.querySelector('[data-cr-note]')?.value||'',from:r.dataset.crFrom}));
function paint(f,rows,focus){const notes=f.dataset.crNotes==='1',list=f.querySelector('.qchoice-list');list.innerHTML=rows.map((r,i)=>rowHTML(r,i,notes)).join('');growChoices(list);
 if(focus){const el=list.children[focus.i]?.querySelector('[data-cr-'+(focus.field||'text')+']');if(el){el.focus();if(focus.end)try{el.setSelectionRange(el.value.length,el.value.length)}catch{}}}}
function fire(el){const ev=new Event('input',{bubbles:true});ev.crSync=true;el.dispatchEvent(ev)}
function sync(f){const kept=readRows(f).filter(r=>r.text.trim()),o=f.querySelector('[data-cr-options]'),n=f.querySelector('[data-cr-numbers]'),t=f.querySelector('[data-cr-notes-src]');
 const ov=kept.map(r=>r.text.trim()).join('\n'),nv=kept.map((r,i)=>r.correct?i+1:0).filter(Boolean).join(', ');
 if(o.value!==ov){o.value=ov;fire(o)}if(n.value!==nv){n.value=nv;fire(n)}if(t){const tv=kept.map(r=>r.note).join('\n');if(t.value!==tv){t.value=tv;fire(t)}}syncOrder(f)}
function syncOrder(f){const o=f.querySelector('[data-cr-order]'),v=orderOf(readRows(f));if(o&&o.value!==v){o.value=v;fire(o)}}
const blank=()=>({text:'',correct:false,note:''});
// Choice boxes (here and in 빠른 수정) are textareas so a long choice wraps instead of being cut off (2026-12-23), but a choice stays one line of text.
// CSS field-sizing makes them grow; browsers without it get the height set here.
const GROW=typeof CSS!=='undefined'&&!CSS.supports?.('field-sizing','content');
export function growChoices(root){if(GROW)for(const t of root.querySelectorAll('.qc-text,.qc-note')){t.style.height='auto';if(t.scrollHeight)t.style.height=t.scrollHeight+t.offsetHeight-t.clientHeight+'px'}}
// ↑/↓ go to the next choice, unless the text has more lines to move through in that direction
export const leavesRow=(t,key)=>t.clientHeight<48||(key==='ArrowDown'?t.selectionEnd>=t.value.length:t.selectionStart<=0);
if(typeof document!=='undefined'){
 document.addEventListener('input',e=>{const t=e.target;if(!t.matches?.('.qc-text,.qc-note'))return;if(/[\r\n]/.test(t.value)){const at=t.selectionStart;t.value=t.value.replace(/\r?\n|\r/g,' ');t.setSelectionRange(at,at)}if(GROW)growChoices(t.parentElement)},true);
 document.addEventListener('keydown',e=>{const t=e.target;if(e.key!=='Enter'||e.isComposing||e.ctrlKey||e.metaKey||!t.matches?.('.qc-note'))return;e.preventDefault();t.closest('.qchoice').nextElementSibling?.querySelector('.qc-text')?.focus()});
 if(GROW)document.addEventListener('focusin',e=>{const f=e.target.closest?.('.qchoice-list');if(f)growChoices(f)});
 document.addEventListener('input',e=>{const t=e.target,f=fieldOf(t);if(!f)return;
  if(t.matches('[data-cr-text],[data-cr-note]')){sync(f);return}
  if(!e.crSync&&t.matches('[data-cr-options],[data-cr-numbers],[data-cr-notes-src]')){const o=f.querySelector('[data-cr-options]').value.split(/\r?\n/),notes=f.querySelector('[data-cr-notes-src]')?.value.split(/\r?\n/);const froms=readRows(f).filter(r=>r.text.trim()).map(r=>r.from);paint(f,rowsFrom(o,f.querySelector('[data-cr-numbers]').value,notes,froms));syncOrder(f)}});
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-cr-correct],[data-cr-insert],[data-cr-remove],[data-cr-add]'),f=fieldOf(b);if(!b||!f)return;e.preventDefault();const rows=readRows(f),i=rowsOf(f).indexOf(b.closest('.cr-row'));
  if(b.matches('[data-cr-correct]')){rows[i].correct=!rows[i].correct;paint(f,rows)}
  else if(b.matches('[data-cr-insert]')){rows.splice(i+1,0,blank());paint(f,rows,{i:i+1})}
  else if(b.matches('[data-cr-remove]')){rows.splice(i,1);while(rows.length<2)rows.push(blank());paint(f,rows)}
  else{rows.push(blank());paint(f,rows,{i:rows.length-1})}
  sync(f)});
 document.addEventListener('keydown',e=>{const t=e.target;if(!t.matches?.('[data-cr-text]')||e.isComposing)return;const f=fieldOf(t),i=rowsOf(f).indexOf(t.closest('.cr-row')),rows=readRows(f);
  if(e.key==='Enter'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();rows.splice(i+1,0,blank());paint(f,rows,{i:i+1});sync(f)}
  else if(e.key==='Backspace'&&!t.value&&!rows[i].note&&rows.length>2){e.preventDefault();rows.splice(i,1);paint(f,rows,{i:Math.max(0,i-1),end:true});sync(f)}
  else if((e.key==='ArrowDown'||e.key==='ArrowUp')&&!e.shiftKey&&leavesRow(t,e.key)){const j=i+(e.key==='ArrowDown'?1:-1),el=rowsOf(f)[j]?.querySelector('[data-cr-text]');if(el){e.preventDefault();el.focus()}}});
 document.addEventListener('paste',e=>{const t=e.target;if(!t.matches?.('[data-cr-text]'))return;const txt=e.clipboardData?.getData('text/plain')||'';if(!/\r?\n/.test(txt.trim()))return;e.preventDefault();
  const f=fieldOf(t),i=rowsOf(f).indexOf(t.closest('.cr-row')),rows=readRows(f),lines=txt.split(/\r?\n/).map(x=>x.replace(/^\s*(?:[①-⑳]|\(?\d{1,2}[.)]|[A-Ea-e][.)])\s*/,'').trim()).filter(Boolean);
  rows[i].text=(t.value.slice(0,t.selectionStart)+lines[0]+t.value.slice(t.selectionEnd)).trim();rows.splice(i+1,0,...lines.slice(1).map(x=>({...blank(),text:x})));paint(f,rows,{i:i+lines.length-1,end:true});sync(f)},true);
 document.addEventListener('pointerdown',e=>{const g=e.target.closest?.('[data-cr-grip]'),f=fieldOf(g);if(!g||!f||e.button!==0)return;e.preventDefault();const list=f.querySelector('.qchoice-list'),row=g.closest('.cr-row');row.classList.add('qc-dragging');
  const move=ev=>{const items=[...list.children].filter(x=>x!==row);const after=items.find(x=>{const r=x.getBoundingClientRect();return ev.clientY<r.top+r.height/2});if(after!==row.nextElementSibling)list.insertBefore(row,after||null)};
  const up=()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);row.classList.remove('qc-dragging');paint(f,readRows(f));sync(f)};
  addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',up)});
}
