// Cloze (빈칸) editor shared by 빠른 수정, the deck card editor and 카드 직접 작성 (user 2026-12-12):
// no {{ }} typing — drag over words with the mouse and they become a blank at once (touch/keyboard selections get a "빈칸 만들기" button);
// a blank turns red and gets struck through on hover, and a click on it lifts the blank (user 2026-12-12: no 빈칸 지우기 button).
// The card text is still stored as "…{{answer}}…" in a (hidden) source textarea, which every form already reads.
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
export function parseCloze(s){s=String(s||'');const out=[];let at=0;for(const m of s.matchAll(/\{\{([^{}]*)\}\}/g)){if(m.index>at)out.push({t:s.slice(at,m.index),b:false});if(m[1])out.push({t:m[1],b:true});at=m.index+m[0].length}if(at<s.length)out.push({t:s.slice(at),b:false});return out}
const NEED_BLANK='빈칸을 하나 이상 만들어 주세요 · 글자를 드래그하면 빈칸이 돼요';
const chip=t=>'<span class="cz-blank" contenteditable="false" data-cz-blank>'+esc(t)+'</span>';
const segHTML=segs=>segs.map(g=>g.b?chip(g.t):esc(g.t)).join('');
const toStr=segs=>segs.map(g=>g.b?'{{'+g.t.replace(/[{}]/g,'')+'}}':g.t).join('');
const ICON={make:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="7" width="17" height="10" rx="3"/><path d="M8 12h8"/></svg>',drop:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'};
export function clozeFieldHTML({id='',value='',src='',on=true,label=''}={}){
 return '<div class="cz-field" data-cz-on="'+(on?1:0)+'">'+(label?'<span class="cz-label">'+label+'</span>':'')
  +'<textarea '+src+' data-cz-src>'+esc(value)+'</textarea>'
  +'<div class="cz-editor" contenteditable="plaintext-only" role="textbox" aria-multiline="true" spellcheck="false" '+(id?'id="'+esc(id)+'" ':'')+'data-placeholder="문제를 쓰고, 가릴 글자를 드래그해 보세요">'+(on?segHTML(parseCloze(value)):'')+'</div>'
  +'<div class="cz-foot"><span class="cz-count'+(parseCloze(value).some(g=>g.b)?'':' none')+'">빈칸 '+parseCloze(value).filter(g=>g.b).length+'개</span><span class="cz-hint">글자를 <b>드래그하면 빈칸</b> · 빈칸을 <b>누르면 해제</b></span></div>'
  +'<div class="cz-pop" hidden><button type="button" class="cz-pop-btn" data-cz-do></button></div></div>';
}
const fieldOf=el=>el?.closest?.('.cz-field');
const editorOf=f=>f?.querySelector('.cz-editor');
const srcOf=f=>f?.querySelector('[data-cz-src]');
// the editor's content as segments: text runs and blanks (a <br> or a new block counts as a line break)
function model(el){const segs=[],push=t=>{if(!t)return;const l=segs[segs.length-1];if(l&&!l.b)l.t+=t;else segs.push({t,b:false})};
 const walk=n=>{for(const c of n.childNodes){if(c.nodeType===3)push(c.data.replace(/​/g,''));else if(c.nodeType===1){if(c.hasAttribute('data-cz-blank')){const t=c.textContent.replace(/​/g,'');if(t)segs.push({t,b:true})}else if(c.tagName==='BR')push('\n');else{if(/^(DIV|P)$/.test(c.tagName)&&segs.length)push('\n');walk(c)}}}};walk(el);
 for(const g of segs)if(!g.b)g.t=g.t.replace(/ /g,' ');return segs}
// characters before a DOM boundary point, counted the same way as model()
function offsetOf(el,container,offset){let count=0,done=false;
 const len=n=>n.nodeType===3?n.data.replace(/​/g,'').length:n.nodeType!==1?0:n.hasAttribute('data-cz-blank')?n.textContent.length:n.tagName==='BR'?1:[...n.childNodes].reduce((a,c)=>a+len(c),0)+(/^(DIV|P)$/.test(n.tagName)?1:0);
 const walk=n=>{for(let i=0;i<n.childNodes.length&&!done;i++){if(n===container&&i===offset){done=true;return}const c=n.childNodes[i];if(c===container&&c.nodeType===3){count+=offset;done=true;return}
   if(c.nodeType===1&&c.hasAttribute('data-cz-blank')&&c.contains(container)){count+=container.nodeType===3?offset:0;done=true;return}
   if(c.nodeType===1&&!c.hasAttribute('data-cz-blank')&&c.tagName!=='BR'&&(c.contains(container))){if(/^(DIV|P)$/.test(c.tagName)&&count)count++;walk(c);if(done)return;continue}count+=len(c)}if(n===container&&!done)done=true};
 walk(el);return count}
function placeCaret(el,at){const sel=getSelection();if(!sel)return;let left=at;const r=document.createRange();
 for(const c of [...el.childNodes]){const l=c.nodeType===3?c.data.length:c.nodeType===1?(c.tagName==='BR'?1:c.textContent.length):0;
  if(left<=l){if(c.nodeType===3){r.setStart(c,left)}else{r.setStartAfter(c)}r.collapse(true);sel.removeAllRanges();sel.addRange(r);return}left-=l}
 r.selectNodeContents(el);r.collapse(false);sel.removeAllRanges();sel.addRange(r)}
function render(f,segs,caret){const el=editorOf(f);el.innerHTML=segHTML(segs);if(caret!=null&&document.activeElement===el)placeCaret(el,caret)}
function sync(f){const el=editorOf(f),src=srcOf(f),value=toStr(model(el)).replace(/\n+$/,'');if(src.value!==value){src.value=value;src.dispatchEvent(new Event('input',{bubbles:true}))}count(f)}
function count(f){const n=editorOf(f).querySelectorAll('[data-cz-blank]').length,c=f.querySelector('.cz-count');if(c){c.textContent='빈칸 '+n+'개';c.classList.toggle('none',!n)}if(n)f.querySelector('.cz-foot').classList.remove('need')}
// saving with no blank: say so right under the editor, where the hint was (the real field is hidden, so the browser had nowhere to show it — 2026-12-23)
export function needBlank(f){if(!f)return;const foot=f.querySelector('.cz-foot');if(!foot.querySelector('.cz-need'))foot.insertAdjacentHTML('beforeend','<span class="cz-need" role="alert">'+NEED_BLANK+'</span>');foot.classList.add('need');const el=editorOf(f);el.focus();el.scrollIntoView({block:'nearest'})}
export function setClozeMode(f,on){if(!f)return;f.dataset.czOn=on?'1':'0';if(on){render(f,parseCloze(srcOf(f).value));count(f)}hidePop(f)}
// turn a selection into a blank (whitespace at the ends is left out; blanks it touches are merged into it)
function makeBlank(f){const el=editorOf(f),sel=getSelection();if(!sel?.rangeCount)return;const r=sel.getRangeAt(0);if(!el.contains(r.startContainer)||!el.contains(r.endContainer))return;
 let a=offsetOf(el,r.startContainer,r.startOffset),b=offsetOf(el,r.endContainer,r.endOffset);const chars=[];let id=0;for(const g of model(el)){const bid=g.b?++id:0;for(const ch of g.t)chars.push({ch,bid})}
 if(b<a)[a,b]=[b,a];while(a<b&&/\s/.test(chars[a]?.ch||''))a++;while(b>a&&/\s/.test(chars[b-1]?.ch||''))b--;if(b<=a||chars.slice(a,b).some(c=>c.ch==='\n'&&!c.bid))return false;
 const hit=new Set(chars.slice(a,b).map(c=>c.bid).filter(Boolean));chars.forEach((c,i)=>{if(i>=a&&i<b||hit.has(c.bid))c.bid=-1});
 const segs=[];for(const c of chars){const b2=c.bid!==0,l=segs[segs.length-1];if(l&&l.b===b2&&(l.id===c.bid))l.t+=c.ch;else segs.push({t:c.ch,b:b2,id:c.bid})}
 const end=chars.reduce((m,c,i)=>c.bid===-1?i+1:m,b);el.focus();render(f,segs,end);sync(f);return true}
function dropBlank(f,chipEl){if(!chipEl?.isConnected)return;const el=editorOf(f),at=offsetOf(el,chipEl.parentNode,[...chipEl.parentNode.childNodes].indexOf(chipEl))+chipEl.textContent.length;chipEl.replaceWith(document.createTextNode(chipEl.textContent));el.normalize();el.focus();placeCaret(el,at);sync(f)}
// floating button
function showPop(f,rect,kind,target){const pop=f.querySelector('.cz-pop'),btn=pop.querySelector('[data-cz-do]'),box=f.getBoundingClientRect();btn.dataset.czDo=kind;btn.innerHTML=ICON[kind]+(kind==='make'?'빈칸 만들기':'빈칸 지우기');btn.classList.toggle('drop',kind==='drop');pop._target=target||null;pop.hidden=false;
 const w=pop.offsetWidth,x=Math.max(4,Math.min(box.width-w-4,rect.left+rect.width/2-box.left-w/2)),above=rect.top-box.top-pop.offsetHeight-8;pop.style.left=x+'px';pop.style.top=(above<-4?rect.bottom-box.top+8:above)+'px';pop.classList.toggle('below',above<-4)}
function hidePop(f){const pop=f?.querySelector('.cz-pop');if(pop){pop.hidden=true;pop._target=null}}
if(typeof document!=='undefined'){
 const on=f=>f&&f.dataset.czOn==='1';
 document.addEventListener('input',e=>{const el=e.target;if(!el.classList?.contains('cz-editor'))return;const f=fieldOf(el);if(!on(f))return;
  // typed or pasted {{ }} still works: it turns into a blank at once
  if(/\{\{[^{}]+\}\}/.test([...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.data).join(''))){const value=toStr(model(el));render(f,parseCloze(value),null);placeCaret(el,Infinity)}
  sync(f)},true);
 document.addEventListener('paste',e=>{const el=e.target.closest?.('.cz-editor');if(!el||!on(fieldOf(el)))return;const t=e.clipboardData?.getData('text/plain');if(t==null)return;e.preventDefault();document.execCommand('insertText',false,t)},true);
 document.addEventListener('keydown',e=>{const el=e.target.closest?.('.cz-editor');if(!el||!on(fieldOf(el)))return;
  if(e.key==='Enter'&&!e.ctrlKey&&!e.metaKey&&el.contentEditable!=='plaintext-only'){e.preventDefault();document.execCommand('insertText',false,'\n')}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='b'){e.preventDefault();if(makeBlank(fieldOf(el)))hidePop(fieldOf(el))}},true);
 document.addEventListener('selectionchange',()=>{const sel=getSelection(),n=sel?.anchorNode,el=(n?.nodeType===1?n:n?.parentElement)?.closest?.('.cz-editor'),f=fieldOf(el);
  document.querySelectorAll('.cz-field .cz-pop:not([hidden])').forEach(p=>{if(p.querySelector('[data-cz-do="make"]')&&fieldOf(p)!==f)hidePop(fieldOf(p))});
  if(!on(f)||dragField===f)return;if(!sel.isCollapsed&&el.contains(sel.focusNode)){const r=sel.getRangeAt(0).getBoundingClientRect();if(r.width||r.height)showPop(f,r,'make')}else if(f.querySelector('[data-cz-do="make"]'))hidePop(f)});
 // mouse: dragging over words makes the blank as soon as the button is released
 let dragField=null;
 document.addEventListener('pointerdown',e=>{const el=e.target.closest?.('.cz-editor'),f=fieldOf(el);dragField=e.pointerType==='mouse'&&e.button===0&&on(f)&&!e.target.closest('[data-cz-blank]')?f:null},true);
 document.addEventListener('pointerup',e=>{const f=dragField;dragField=null;if(!f||e.pointerType!=='mouse')return;const sel=getSelection(),el=editorOf(f);if(!sel||sel.isCollapsed||!el.contains(sel.anchorNode)||!el.contains(sel.focusNode))return;
  // wait a tick so a double-click's word selection is in place too
  setTimeout(()=>{const s2=getSelection();if(!s2||s2.isCollapsed||!el.contains(s2.anchorNode))return;if(makeBlank(f))hidePop(f)},0)},true);
 document.addEventListener('mousedown',e=>{if(e.target.closest?.('.cz-pop'))e.preventDefault()},true); // keep the text selection
 document.addEventListener('click',e=>{const btn=e.target.closest?.('[data-cz-do]');if(btn){e.preventDefault();e.stopPropagation();const f=fieldOf(btn);makeBlank(f);hidePop(f);return}
  const c=e.target.closest?.('[data-cz-blank]'),f=fieldOf(c);if(c&&on(f)){e.preventDefault();dropBlank(f,c)}},true); // a click (or tap) on a blank lifts it
 document.addEventListener('focusout',e=>{const f=fieldOf(e.target);if(f&&!f.contains(e.relatedTarget))setTimeout(()=>{if(!f.contains(document.activeElement))hidePop(f)},150)});
}
// first paint of the blank counter for fields already in the page
export function refreshClozeFields(root=document){root.querySelectorAll('.cz-field[data-cz-on="1"]').forEach(count)}
