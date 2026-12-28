// PDF 내보내기 (user 2026-12-12): every question of a deck on paper like a 족보 문제지 — 문제 on the left, 정답·해설 right beside it.
// No PDF library: the sheet is laid out in a hidden #printArea and the browser's print dialog saves it as PDF ("PDF로 저장").
// Works the same on desktop and iPhone (no pop-up window needed). Shared-drive decks are fine to print (it is only reading).
import {answerIndices,optionNotesFor,cardInfo,photoMasks} from './model.mjs';
import {coverData,coverName,cardsLearnt} from './masks.mjs';
import {explanationHtml,hasTable} from './table-text.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const circled=i=>i<20?String.fromCharCode(0x2460+i):'('+(i+1)+')';
// What was drawn on a photo (표시·자르기): the same picture while studying and on paper; the arrow has the head it has in the editor (2026-12-25)
export const marksSvg=marks=>!marks?.length?'':'<svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">'+marks.map(a=>{const col=/^#[0-9a-f]{6}$/i.test(a.color)?a.color:'#D34B4B',x=Number(a.x)*1000,y=Number(a.y)*1000,w=Number(a.w)*1000,h=Number(a.h)*1000;if(![x,y,w,h].every(Number.isFinite))return '';if(a.type==='rect')return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="none" stroke="'+col+'" stroke-width="4" vector-effect="non-scaling-stroke"/>';if(a.type==='ellipse')return '<ellipse cx="'+(x+w/2)+'" cy="'+(y+h/2)+'" rx="'+Math.abs(w/2)+'" ry="'+Math.abs(h/2)+'" fill="none" stroke="'+col+'" stroke-width="4" vector-effect="non-scaling-stroke"/>';if(a.type==='text')return '<text x="'+x+'" y="'+y+'" fill="'+col+'" font-size="35" font-weight="bold">'+esc(a.text)+'</text>';const id='mark-tip-'+col.slice(1);return '<defs><marker id="'+id+'" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="'+col+'"/></marker></defs><path d="M'+x+' '+y+'L'+(x+w)+' '+(y+h)+'" stroke="'+col+'" stroke-width="4" vector-effect="non-scaling-stroke" marker-end="url(#'+id+')"/>'}).join('')+'</svg>';
const marksOn=(c,side,i)=>(c?.annotations||[]).filter(a=>(a.side||'front')===side&&(a.imageIndex||0)===i);
const mediaUrl=(s,ref)=>{if(s.media?.[ref]&&typeof s.media[ref].data!=='string')throw Error('사진을 아직 받지 않았어요. 잠시 뒤 다시 해 주세요.');const v=s.media?.[ref]?.data||ref;return typeof v==='string'&&/^(?:data:image\/(?:png|jpeg|gif|webp);base64,|https?:\/\/)/i.test(v)?v:''};
const imgs=(s,refs,cls='pq-img',c=null,side='front')=>(Array.isArray(refs)?refs:[]).map((r,i)=>{const u=mediaUrl(s,r),marks=marksOn(c,side,i),masks=side==='front'&&/^data:/.test(u)?photoMasks(c,i):[];return masks.length?[coverData(u,coverName({masks,marks})),[]]:[u,marks]}).filter(x=>x[0]).map(([u,marks])=>{const im='<img class="'+cls+'" src="'+esc(u)+'" alt="">';return marks.length?'<div class="pq-occ pq-marked">'+im+marksSvg(marks)+'</div>':im}).join('');
// the question's photos in an even grid (user 2026-12-21 '사진들이 정렬이 안 되고'): one photo stands alone, several sit in equal cells, centred
const gallery=(s,refs,c=null)=>{const n=(Array.isArray(refs)?refs:[]).map(r=>mediaUrl(s,r)).filter(Boolean).length;return n?'<div class="pq-imgs'+(n>1?' multi':'')+'" style="--pq-cols:'+(n>1?2:1)+'">'+imgs(s,refs,'pq-img',c)+'</div>':''};
const text=t=>hasTable(t)?explanationHtml(String(t).trim()):esc(String(t??'').trim()).replace(/\n/g,'<br>');
const clozeParts=front=>{const blanks=[];let n=0;const q=esc(String(front||'')).replace(/\{\{([^{}]*)\}\}/g,(_,a)=>{blanks.push(a);n++;return '<span class="pq-blank"><i>'+n+'</i></span>'}).replace(/\n/g,'<br>');return {q,blanks}};
// 사진 가리기 on a sheet without the answer beside it: the covers are drawn over the photo ('?' = the one asked)
const covered=(s,c)=>'<div class="pq-imgs">'+(c.frontMedia||[]).map((r,i)=>{const u=mediaUrl(s,r);if(!u)return'';const im='<img class="pq-img" src="'+esc(u)+'" alt="">',own=i===(c.maskImageIndex||0)?c.masks||[]:[],on=own,pc=v=>Math.max(0,Math.min(1,Number(v)||0))*100+'%';
 if(own.length&&/^data:/.test(u))return '<img class="pq-img" src="'+esc(coverData(u,coverName({masks:own.map((m,k)=>({...m,x:+m.x||0,y:+m.y||0,w:+m.w||0,h:+m.h||0,kind:k===(c.targetMask??0)?'ask':'hide'}))})))+'" alt="">'; // the same picture as on the study screen
 return '<div class="pq-occ">'+im+on.map((m,k)=>'<i style="left:'+pc(m.x)+';top:'+pc(m.y)+';width:'+pc(m.w)+';height:'+pc(m.h)+(m.shape==='ellipse'?';border-radius:50%':'')+'">'+(k===(c.targetMask??0)?'?':'')+'</i>').join('')+'</div>'}).join('')+'</div>';
// part: '' = the row with the answer beside the question · 'q' = the question alone · 'a' = the answer alone (정답 맨 뒤에)
function item(s,c,no,part=''){
 let q='',a='',put=false;const exp=String(c.explanation||'').trim(),note=String(cardInfo(c)||'').trim(),labs=String(c.labs||'').trim();
 if(c.type==='mcq'){
  const opts=Array.isArray(c.options)?c.options:[],right=new Set(answerIndices(c)),notes=optionNotesFor(c,opts.length)||[],om=Array.isArray(c.optionMedia)?c.optionMedia:[];
  put=true;q='<div class="pq-stem">'+text(c.front)+'</div>'+gallery(s,c.frontMedia,c)+(labs?'<div class="pq-labs">'+text(labs)+'</div>':'')+'<ol class="pq-opts">'+opts.map((o,i)=>'<li><span class="pq-mark">'+circled(i)+'</span><span>'+text(o)+imgs(s,om[i],'pq-opt-img')+'</span></li>').join('')+'</ol>';
  a='<div class="pq-key">'+[...right].sort((x,y)=>x-y).map(i=>circled(i)).join(' ')+'</div><div class="pq-key-text">'+[...right].sort((x,y)=>x-y).map(i=>text(opts[i])).join(' · ')+'</div>'
   +(notes.some(Boolean)?'<ul class="pq-onotes">'+notes.map((n,i)=>n?'<li><b>'+circled(i)+'</b> '+text(n)+'</li>':'').join('')+'</ul>':'')
   +(String(c.back||'').trim()&&String(c.back).trim()!==exp?'<div class="pq-exp">'+explanationHtml(c.back)+'</div>':'');
 }else if(c.type==='cloze'){
  const {q:stem,blanks}=clozeParts(c.front);q='<div class="pq-stem">'+stem+'</div>'+gallery(s,c.frontMedia,c);
  a='<ol class="pq-blanks">'+blanks.map((b,i)=>'<li><i>'+(i+1)+'</i>'+text(b)+'</li>').join('')+'</ol>'+(String(c.back||'').trim()?'<div class="pq-key-text">'+text(c.back)+'</div>':'');
 }else if(c.type==='occlusion'){
  q='<div class="pq-stem">'+(text(c.front)||'사진 가리기 카드')+'</div>'+(part==='q'&&c.frontMedia?.length&&c.masks?.length?covered(s,c):gallery(s,c.originalMedia?.length?c.originalMedia:c.frontMedia));
  a='<div class="pq-key-text">'+(text(c.back)||'<span class="pq-muted">사진에서 가린 부분이 정답</span>')+'</div>'+(part==='a'?imgs(s,c.originalMedia?.length?c.originalMedia:c.frontMedia,'pq-img small'):'');
 }else{
  q='<div class="pq-stem">'+text(c.front)+'</div>'+gallery(s,c.frontMedia,c);
  const acc=(Array.isArray(c.accepted)?c.accepted:[]).filter(x=>String(x).trim());
  a='<div class="pq-key-text strong">'+text(c.back)+'</div>'+imgs(s,c.backMedia,'pq-img small',c,'back')+(acc.length?'<div class="pq-accepted">인정: '+acc.map(text).join(', ')+'</div>':'');
 }
 if(labs&&!put)q+='<div class="pq-labs">'+text(labs)+'</div>';
 if(note)q='<div class="pq-title">'+text(note)+'</div>'+q; // 카드 제목·출처 first, above the question (user 2026-12-18)
 if(exp)a+='<div class="pq-exp">'+explanationHtml(exp)+'</div>';
 if(part==='a')return '<section class="pq pq-solo pq-ans"><b class="pq-no">'+no+'.</b><div class="pq-a">'+a+'</div></section>';
 return '<section class="pq'+(part?' pq-solo':'')+'"><div class="pq-q"><b class="pq-no">'+no+'.</b><div class="pq-body">'+q+'</div></div>'+(part?'':'<div class="pq-a"><span class="pq-a-label">정답</span>'+a+'</div>')+'</section>'}
// back (2026-12-23): the questions alone first, every deck's answers by number at the very end, so the sheet can be solved on paper
export function printSheetHTML(s,groups,{back=false}={}){
 const today=new Date(),date=today.getFullYear()+'.'+String(today.getMonth()+1).padStart(2,'0')+'.'+String(today.getDate()).padStart(2,'0');
 const live=groups.filter(g=>g.cards.length);
 if(back){const head=(t,sub,meta)=>'<header class="pq-head"><div><h1>'+esc(t)+'</h1>'+sub+'</div><div class="pq-meta">'+meta+'</div></header>',page=(g,first,h,part)=>'<article class="pq-deck'+(first?'':' pq-break')+'">'+h+g.cards.map((c,i)=>item(s,c,i+1,part)).join('')+'</article>';
  return live.map((g,i)=>page(g,!i,head(g.name,String(g.description||'').trim()?'<p>'+text(g.description)+'</p>':'','문제 '+g.cards.length+'개 · '+date),'q')).join('')+live.map(g=>page(g,false,head('정답 · 해설',live.length>1?'<p>'+esc(g.name)+'</p>':'',g.cards.length+'개'),'a')).join('')}
 return live.map((g,gi)=>'<article class="pq-deck'+(gi?' pq-break':'')+'"><header class="pq-head"><div><h1>'+esc(g.name)+'</h1>'+(String(g.description||'').trim()?'<p>'+text(g.description)+'</p>':'')+'</div><div class="pq-meta">문제 '+g.cards.length+'개 · '+date+'</div></header>'
  +'<div class="pq-cols"><span>문제</span><span>정답 · 해설</span></div>'+g.cards.map((c,i)=>item(s,c,i+1)).join('')+'</article>').join('')}
// Every question fits on one page (user 2026-12-21 '적어도 한 문제가 한 페이지 안에', '첫 페이지가 그냥 비어'): a question taller than a page used
// to jump whole to the next page (leaving page 1 empty under the title) and still run over. The sheet is laid out at the printed width first; a row
// taller than the page (less the deck title, so the first one fits under it) gets smaller explanation type, then smaller photos, then more photo columns.
const MM=96/25.4,PAGE_W=186*MM,PAGE_H=270*MM; // A4 less the @page margins (style.css)
function fitRow(pq,B){const h=el=>el?el.getBoundingClientRect().height:0,q=pq.querySelector('.pq-q'),a=pq.querySelector('.pq-a'),exp=a?.querySelector('.pq-exp');
 if(h(pq)<=B)return;
 for(let z=.95;exp&&h(a)>B&&z>=.7;z-=.05)pq.style.setProperty('--pq-az',z.toFixed(2));
 const g=pq.querySelector('.pq-imgs');if(!g||h(q)<=B)return;const n=g.children.length;let cols=n>1?2:1;
 for(;;){g.style.setProperty('--pq-cols',cols);let lo=14*MM,hi=(n>1?70:120)*MM;g.style.setProperty('--pq-ih',lo+'px');
  if(h(q)<=B){for(let k=0;k<8;k++){const mid=(lo+hi)/2;g.style.setProperty('--pq-ih',mid+'px');if(h(q)<=B)lo=mid;else hi=mid}g.style.setProperty('--pq-ih',Math.floor(lo)+'px');return}
  if(cols>=Math.min(4,n))return;cols++}}
function fitSheet(el){el.classList.add('pq-measure');el.style.width=PAGE_W+'px';
 try{for(const d of el.querySelectorAll('.pq-deck')){const top=[d.querySelector('.pq-head'),d.querySelector('.pq-cols')].reduce((t,x)=>t+(x?x.getBoundingClientRect().height:0),0),B=PAGE_H-top-14;for(const pq of d.querySelectorAll('.pq'))fitRow(pq,B)}}
 finally{el.classList.remove('pq-measure');el.style.width=''}}
// Lay the sheet out and open the print dialog; the page title becomes the PDF's default file name.
export async function printDecks(s,groups,{back=false}={}){
 const live=groups.filter(g=>g.cards.length);if(!live.length)return false;await cardsLearnt(live.flatMap(g=>g.cards),r=>s.media?.[r]?.data);
 let el=document.getElementById('printArea');if(!el){el=document.createElement('div');el.id='printArea';document.body.append(el)}
 el.innerHTML=printSheetHTML(s,live,{back});const root=document.documentElement,title=document.title;
 document.title=(live.length===1?live[0].name:live[0].name+' 외 '+(live.length-1)+'개 덱')+' 문제지';root.classList.add('printing');
 const done=()=>{root.classList.remove('printing');document.title=title;el.innerHTML='';removeEventListener('afterprint',done)};
 addEventListener('afterprint',done);
 await Promise.all([...el.querySelectorAll('img')].map(i=>i.complete?0:new Promise(r=>{i.onload=i.onerror=r;setTimeout(r,4000)})));
 fitSheet(el);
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
 await cardsLearnt([c],r=>s.media?.[r]?.data);const W=720,css=sheetCSS(),style=document.createElement('style'),host=document.createElement('div');style.textContent=css;host.id='cardShot';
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
