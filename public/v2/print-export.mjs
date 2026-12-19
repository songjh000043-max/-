// PDF 내보내기 (user 2026-12-12): every question of a deck on paper like a 족보 문제지 — 문제 on the left, 정답·해설 right beside it.
// No PDF library: the sheet is laid out in a hidden #printArea and the browser's print dialog saves it as PDF ("PDF로 저장").
// Works the same on desktop and iPhone (no pop-up window needed). Shared-drive decks are fine to print (it is only reading).
import {answerIndices,optionNotesFor,cardInfo} from './model.mjs';
import {explanationHtml,hasTable} from './table-text.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const circled=i=>i<20?String.fromCharCode(0x2460+i):'('+(i+1)+')';
const mediaUrl=(s,ref)=>{const v=s.media?.[ref]?.data||ref;return typeof v==='string'&&/^(?:data:image\/(?:png|jpeg|gif|webp);base64,|https?:\/\/)/i.test(v)?v:''};
const imgs=(s,refs,cls='pq-img')=>(Array.isArray(refs)?refs:[]).map(r=>mediaUrl(s,r)).filter(Boolean).map(u=>'<img class="'+cls+'" src="'+esc(u)+'" alt="">').join('');
const text=t=>hasTable(t)?explanationHtml(String(t).trim()):esc(String(t??'').trim()).replace(/\n/g,'<br>');
const clozeParts=front=>{const blanks=[];let n=0;const q=esc(String(front||'')).replace(/\{\{([^{}]*)\}\}/g,(_,a)=>{blanks.push(a);n++;return '<span class="pq-blank"><i>'+n+'</i></span>'}).replace(/\n/g,'<br>');return {q,blanks}};
function item(s,c,no){
 let q='',a='';const exp=String(c.explanation||'').trim(),note=String(cardInfo(c)||'').trim(),labs=String(c.labs||'').trim();
 if(c.type==='mcq'){
  const opts=Array.isArray(c.options)?c.options:[],right=new Set(answerIndices(c)),notes=optionNotesFor(c,opts.length)||[],om=Array.isArray(c.optionMedia)?c.optionMedia:[];
  q='<div class="pq-stem">'+text(c.front)+'</div>'+imgs(s,c.frontMedia)+'<ol class="pq-opts">'+opts.map((o,i)=>'<li><span class="pq-mark">'+circled(i)+'</span><span>'+text(o)+imgs(s,om[i],'pq-opt-img')+'</span></li>').join('')+'</ol>';
  a='<div class="pq-key">'+[...right].sort((x,y)=>x-y).map(i=>circled(i)).join(' ')+'</div><div class="pq-key-text">'+[...right].sort((x,y)=>x-y).map(i=>text(opts[i])).join(' · ')+'</div>'
   +(notes.some(Boolean)?'<ul class="pq-onotes">'+notes.map((n,i)=>n?'<li><b>'+circled(i)+'</b> '+text(n)+'</li>':'').join('')+'</ul>':'')
   +(String(c.back||'').trim()&&String(c.back).trim()!==exp?'<div class="pq-exp">'+explanationHtml(c.back)+'</div>':'');
 }else if(c.type==='cloze'){
  const {q:stem,blanks}=clozeParts(c.front);q='<div class="pq-stem">'+stem+'</div>'+imgs(s,c.frontMedia);
  a='<ol class="pq-blanks">'+blanks.map((b,i)=>'<li><i>'+(i+1)+'</i>'+text(b)+'</li>').join('')+'</ol>'+(String(c.back||'').trim()?'<div class="pq-key-text">'+text(c.back)+'</div>':'');
 }else if(c.type==='occlusion'){
  q='<div class="pq-stem">'+(text(c.front)||'사진 가리기 카드')+'</div>'+imgs(s,c.originalMedia?.length?c.originalMedia:c.frontMedia);
  a='<div class="pq-key-text">'+(text(c.back)||'<span class="pq-muted">사진에서 가린 부분이 정답</span>')+'</div>';
 }else{
  q='<div class="pq-stem">'+text(c.front)+'</div>'+imgs(s,c.frontMedia);
  const acc=(Array.isArray(c.accepted)?c.accepted:[]).filter(x=>String(x).trim());
  a='<div class="pq-key-text strong">'+text(c.back)+'</div>'+imgs(s,c.backMedia,'pq-img small')+(acc.length?'<div class="pq-accepted">인정: '+acc.map(text).join(', ')+'</div>':'');
 }
 if(labs)q+='<div class="pq-labs">'+text(labs)+'</div>';
 if(note)q='<div class="pq-title">'+text(note)+'</div>'+q; // 카드 제목·출처 first, above the question (user 2026-12-18)
 if(exp)a+='<div class="pq-exp">'+explanationHtml(exp)+'</div>';
 return '<section class="pq"><div class="pq-q"><b class="pq-no">'+no+'.</b><div class="pq-body">'+q+'</div></div><div class="pq-a"><span class="pq-a-label">정답</span>'+a+'</div></section>'}
export function printSheetHTML(s,groups){
 const today=new Date(),date=today.getFullYear()+'.'+String(today.getMonth()+1).padStart(2,'0')+'.'+String(today.getDate()).padStart(2,'0');
 return groups.filter(g=>g.cards.length).map((g,gi)=>'<article class="pq-deck'+(gi?' pq-break':'')+'"><header class="pq-head"><div><h1>'+esc(g.name)+'</h1>'+(String(g.description||'').trim()?'<p>'+text(g.description)+'</p>':'')+'</div><div class="pq-meta">문제 '+g.cards.length+'개 · '+date+'</div></header>'
  +'<div class="pq-cols"><span>문제</span><span>정답 · 해설</span></div>'+g.cards.map((c,i)=>item(s,c,i+1)).join('')+'</article>').join('')}
// Lay the sheet out and open the print dialog; the page title becomes the PDF's default file name.
export async function printDecks(s,groups){
 const live=groups.filter(g=>g.cards.length);if(!live.length)return false;
 let el=document.getElementById('printArea');if(!el){el=document.createElement('div');el.id='printArea';document.body.append(el)}
 el.innerHTML=printSheetHTML(s,live);const root=document.documentElement,title=document.title;
 document.title=(live.length===1?live[0].name:live[0].name+' 외 '+(live.length-1)+'개 덱')+' 문제지';root.classList.add('printing');
 const done=()=>{root.classList.remove('printing');document.title=title;el.innerHTML='';removeEventListener('afterprint',done)};
 addEventListener('afterprint',done);
 await Promise.all([...el.querySelectorAll('img')].map(i=>i.complete?0:new Promise(r=>{i.onload=i.onerror=r;setTimeout(r,4000)})));
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
 window.print();return true}
// One card as a picture in the same 문제 | 정답·해설 layout as the PDF sheet (2026-12-19 사용자 '공유에서 PDF 양식대로 사진으로, 복사·다운').
// No library: the card row is laid out off screen with the sheet's own #printArea rules (renamed), then drawn into a canvas through an
// SVG <foreignObject>. Photos are data: URLs, so the canvas stays readable; a web-linked photo would block it (the caller reports that).
let shotCSS=null;
function sheetCSS(){if(shotCSS!==null)return shotCSS;const out=[];
 for(const sh of document.styleSheets){let rules;try{rules=sh.cssRules}catch{continue}for(const r of rules)if(r.selectorText&&r.selectorText.includes('#printArea')&&!/html\.printing/.test(r.selectorText))out.push(r.cssText.replaceAll('#printArea','#cardShot'))}
 return shotCSS=out.join('\n')+'\n#cardShot{display:block!important;background:#fff;color:#111}\n#cardShot .pq{border-bottom:0}'}
export async function cardImageBlob(s,c,{title=''}={}){
 const W=720,css=sheetCSS(),style=document.createElement('style'),host=document.createElement('div');style.textContent=css;host.id='cardShot';
 host.innerHTML=(title?'<header class="pq-head"><div><h1>'+esc(title)+'</h1></div></header>':'')+'<div class="pq-cols"><span>문제</span><span>정답 · 해설</span></div>'+item(s,c,1);
 const look='width:'+W+'px;padding:16px 18px;box-sizing:border-box;background:#fff';host.style.cssText=look+';position:fixed;left:-30000px;top:0;pointer-events:none';
 document.body.append(style,host);
 try{
  await Promise.all([...host.querySelectorAll('img')].map(i=>i.complete?0:new Promise(r=>{i.onload=i.onerror=r;setTimeout(r,4000)})));
  const H=Math.ceil(host.getBoundingClientRect().height);host.style.cssText=look;
  const xml=new XMLSerializer().serializeToString(host),k=Math.min(2,Math.max(1,devicePixelRatio||1)),fix=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W*k+'" height="'+H*k+'" viewBox="0 0 '+W+' '+H+'"><foreignObject x="0" y="0" width="'+W+'" height="'+H+'"><div xmlns="http://www.w3.org/1999/xhtml"><style>'+fix(css)+'</style>'+xml+'</div></foreignObject></svg>';
  const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await img.decode().catch(()=>new Promise((ok,no)=>{img.onload=ok;img.onerror=()=>no(Error('이미지를 만들지 못했어요'))}));
  const cv=document.createElement('canvas');cv.width=W*k;cv.height=H*k;const g=cv.getContext('2d');
  const paint=()=>{g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);g.drawImage(img,0,0,cv.width,cv.height)};
  paint();await new Promise(r=>setTimeout(r,120));paint(); // Safari paints the photos inside a foreignObject only on the second draw
  return await new Promise((ok,no)=>{try{cv.toBlob(b=>b?ok(b):no(Error('이미지를 만들지 못했어요')),'image/png')}catch(e){no(e)}})
 }finally{host.remove();style.remove()}}
