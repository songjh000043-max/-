// 오답 통계 (2026-12-28, 사용자 '각 덱에서 오답 통계를 볼 수 있는 기능. 그 덱에서 각 문제를 몇 번을 틀렸는지, 카드순 오답순으로 정렬도 할 수 있고 내보내기도 가능하게').
// Nothing new is stored: every answer has always been written down (state.events), so what was missed before this window existed is counted too.
// 학습 초기화 keeps the missed answers (model.mjs resetDeck); 횟수 지우기 here is what empties them.
import * as M from './model.mjs';
import {$,esc,icon,cardThumb,typeNames} from './library-ui.mjs';
const line=v=>String(v??'').replace(/\s+/g,' ').trim(),PAGE=120;
// [{c,no,n,last}] in the deck's own order · n: how many times it was answered wrong, last: when (0 = never)
export function missRows(s,deckId){const by=new Map();for(const e of s.events||[])if(e?.rating==='missed'){const x=by.get(e.id)||{n:0,last:0};x.n++;x.last=Math.max(x.last,+e.time||0);by.set(e.id,x)}
 return M.cardsOf(s,deckId).map((c,i)=>({c,no:i+1,n:by.get(c.id)?.n||0,last:by.get(c.id)?.last||0}))}
export const missSort=(rows,mode)=>mode==='most'?[...rows].sort((a,b)=>b.n-a.n||a.no-b.no):rows;
const question=c=>line(c.type==='cloze'?String(c.front||'').replace(/\{\{[^{}]+\}\}/g,'＿＿'):c.front);
export function answerLine(c){return line(c.type==='mcq'?M.answerIndices(c).map(i=>c.options?.[i]).filter(Boolean).join(', '):c.type==='cloze'?[...String(c.front||'').matchAll(/\{\{([^{}]+)\}\}/g)].map(m=>m[1]).join(', '):c.back)}
const day=t=>{if(!t)return '';const d=new Date(t),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())};
// for 엑셀: every card in the order shown. A cell that would start a formula gets a ' before it
export function missCSV(rows){const cell=v=>{let t=String(v??'').replace(/\r?\n/g,' ');if(/^[=+\-@\t]/.test(t))t="'"+t;return /[",]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t};
 return '\ufeff'+[['번호','카드 제목','문제','정답','틀린 횟수','마지막으로 틀린 날'],...rows.map(r=>[r.no,M.cardInfo(r.c),question(r.c)||(r.c.frontMedia?.length?'(사진)':''),answerLine(r.c),r.n,day(r.last)])].map(l=>l.map(cell).join(',')).join('\r\n')+'\r\n'}
function rowHTML(s,r){const {c}=r,title=line(M.cardInfo(c)),q=question(c),a=answerLine(c),head=q||title||a||typeNames[c.type];
 return '<li><details class="miss-row" data-id="'+esc(c.id)+'"><summary><span class="jump-num">'+r.no+'</span>'+(c.frontMedia?.length?cardThumb(s,c,0,'jump-thumb',{alt:''}):'<span class="jump-thumb jump-thumb-type">'+esc((typeNames[c.type]||'').slice(0,2))+'</span>')
  +'<span class="jump-text"><span class="jump-front">'+esc(head)+'</span><span class="jump-meta">'+esc([a&&a!==head?'정답 '+a:'',title&&title!==head?title:''].filter(Boolean).join(' · '))+'</span></span><b class="miss-n'+(r.n?'':' none')+'">'+r.n+'<i>번</i></b></summary></details></li>'}
// the opened row: the photos without their covers, the answer, the explanation (the question above is shown whole while it is open)
function bodyHTML(s,c){return '<div class="miss-body">'+(c.frontMedia||[]).map((_,i)=>cardThumb(s,c,i,'miss-photo',{open:true})).join('')+'<p class="miss-answer"><b>정답</b> '+esc(answerLine(c)||'–')+'</p>'+(line(c.explanation)?'<p class="miss-exp">'+esc(String(c.explanation).trim())+'</p>':'')+'</div>'}
let mode='most'; // the order chosen last stays for the next deck
// The window. → {act:'study'|'csv'|'pdf'|'file'|'clear', rows (as shown)} or null
export async function missWindow({ask,dialog,state:s,deck,zip}){const rows=missRows(s,deck.id),hit=rows.filter(r=>r.n);let act=null;
 const sorts=[['deck','카드순'],['most','오답순']].map(([k,t])=>'<button type="button" data-miss-sort="'+k+'" aria-pressed="'+(mode===k)+'">'+t+'</button>').join('');
 const opt=(k,ic,t,sub)=>'<button type="button" class="share-option" data-miss-act="'+k+'">'+icon(ic)+'<span><strong>'+t+'</strong><small>'+sub+'</small></span></button>';
 await ask('오답 통계 · '+deck.name,'<div class="miss-window"><p class="miss-sum">'+(hit.length?'틀린 카드 <b>'+hit.length.toLocaleString('ko-KR')+'</b> / '+rows.length.toLocaleString('ko-KR')+'장 · 모두 <b>'+hit.reduce((a,r)=>a+r.n,0).toLocaleString('ko-KR')+'</b>번 틀렸어요':'아직 틀린 카드가 없어요')+'</p>'
  +'<div class="miss-tools"><div class="fav-sort" role="group" aria-label="정렬">'+sorts+'</div><button type="button" class="with-icon" data-miss-out aria-expanded="false">'+icon('download')+'내보내기</button></div>'
  +'<div class="share-options miss-out" hidden>'+opt('csv','table','엑셀 파일 (CSV)','모든 카드의 문제 · 정답 · 틀린 횟수, 지금 순서대로')+(hit.length?opt('pdf','draft','PDF 문제지','틀린 카드만, 지금 순서대로 · 문제마다 틀린 횟수')+opt('file','json',zip?'ZIP 파일':'JSON 파일','틀린 카드만 · 새 덱으로 다시 가져오기용'):'')+'</div>'
  +'<ol class="miss-list"></ol>'
  +(hit.length?'<div class="miss-foot"><button type="button" class="primary with-icon" data-miss-act="study">'+icon('play')+'틀린 카드 '+hit.length.toLocaleString('ko-KR')+'장 학습</button><button type="button" data-miss-act="clear">횟수 지우기</button></div>':'')+'</div>',{info:true,onOpen(){
  const box=$('#modalBody .miss-window'),ol=box.querySelector('.miss-list');let shown=[],at=0,eye=null;
  const more=()=>{ol.querySelector('.miss-more')?.remove();ol.insertAdjacentHTML('beforeend',shown.slice(at,at+PAGE).map(r=>rowHTML(s,r)).join('')+(at+PAGE<shown.length?'<li class="miss-more" aria-hidden="true"></li>':''));at+=PAGE;const m=ol.querySelector('.miss-more');if(m){eye??=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting))more()},{root:ol,rootMargin:'600px'});eye.disconnect();eye.observe(m)}};
  const fill=()=>{shown=missSort(rows,mode);at=0;ol.replaceChildren();ol.scrollTop=0;more();box.querySelectorAll('[data-miss-sort]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.missSort===mode))};fill();
  ol.addEventListener('toggle',e=>{const d=e.target;if(d.open&&!d.querySelector('.miss-body')){const c=rows.find(r=>r.c.id===d.dataset.id)?.c;if(c)d.insertAdjacentHTML('beforeend',bodyHTML(s,c))}},true);
  box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.missSort){if(mode!==b.dataset.missSort){mode=b.dataset.missSort;fill()}}
   else if('missOut' in b.dataset){const o=box.querySelector('.miss-out');o.hidden=!o.hidden;box.classList.toggle('out',!o.hidden);b.setAttribute('aria-expanded',!o.hidden)}else if(b.dataset.missAct){act=b.dataset.missAct;dialog.close('ok')}})}});
 return act?{act,rows:missSort(rows,mode)}:null}
