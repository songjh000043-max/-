
import {grade,choiceOrder,id} from './model.mjs';
import {$,esc,ib,star,mediaImg,mediaUrl,typeNames,progressBar} from './library-ui.mjs';
import {bindings,keyLabel} from './shortcuts.mjs';
export async function startStudy(ctx,cards,mode){if(!cards.length)return ctx.toast('학습할 카드가 없습니다.');let ids=cards.map(x=>x.id);if(mode==='shuffle')for(let i=ids.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}ctx.session={ids,i:0,results:{},visited:new Set(),mode,returnRoute:ctx.route};prepare(ctx);ctx.go('study');await markSeen(ctx)}
function current(ctx){const s=ctx.session;return ctx.state.cards.find(c=>c.id===s?.ids[s.i])}
async function markSeen(ctx){const s=ctx.session,c=current(ctx);if(!c||!s)return;s.visited.add(c.id);if(!ctx.state.ratings[c.id])await ctx.mutate(state=>{if(state.cards.some(x=>x.id===c.id)&&!state.ratings[c.id])state.ratings[c.id]='seen'},{render:false})}
function prepare(ctx){const s=ctx.session,c=current(ctx);s.submitted=false;s.answer='';s.selected=-1;s.opened=[];s.rating='';s.attemptId=id();s.choices=c?.type==='mcq'?choiceOrder(c,ctx.state.settings.shuffleChoices):[];s.showAll=false}
const rich=(html,plain)=>{if(!html)return esc(plain);const t=document.createElement('template');t.innerHTML=html;const allowed=new Set(['B','STRONG','I','EM','U','S','STRIKE','SPAN','FONT','DIV','P','BR','UL','OL','LI','SUB','SUP','MARK']);for(const n of [...t.content.querySelectorAll('*')]){if(!allowed.has(n.tagName)){n.replaceWith(document.createTextNode(n.textContent||''));continue}const saved={color:n.style.color,backgroundColor:n.style.backgroundColor,fontWeight:n.style.fontWeight,fontStyle:n.style.fontStyle,textDecoration:n.style.textDecoration,fontSize:n.style.fontSize},fontColor=n.getAttribute('color');for(const a of [...n.attributes])n.removeAttribute(a.name);for(const [k,v] of Object.entries(saved))if(v)n.style[k]=v;if(fontColor)n.style.color=fontColor}return t.innerHTML};
export {rich};
function media(ctx,c,side='front',occlude=false){
 const refs=c[side+'Media']||[],s=ctx.session;
 return refs.map((ref,i)=>{const url=mediaUrl(ctx.state,ref);if(!url)return '';const marks=(c.annotations||[]).filter(a=>(a.side||'front')===side&&(a.imageIndex||0)===i),masks=occlude&&i===(c.maskImageIndex||0)?c.masks||[]:[];
 if(!marks.length&&!masks.length)return mediaImg(ctx.state,ref);
 return '<div class="imagewrap"><img src="'+esc(url)+'" alt="카드 이미지"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">'+marks.map(a=>{const col=/^#[0-9a-f]{6}$/i.test(a.color)?a.color:'#D34B4B',x=Number(a.x)*1000,y=Number(a.y)*1000,w=Number(a.w)*1000,h=Number(a.h)*1000;if(![x,y,w,h].every(Number.isFinite))return '';if(a.type==='rect')return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="none" stroke="'+col+'" stroke-width="4" vector-effect="non-scaling-stroke"/>';if(a.type==='ellipse')return '<ellipse cx="'+(x+w/2)+'" cy="'+(y+h/2)+'" rx="'+Math.abs(w/2)+'" ry="'+Math.abs(h/2)+'" fill="none" stroke="'+col+'" stroke-width="4" vector-effect="non-scaling-stroke"/>';if(a.type==='text')return '<text x="'+x+'" y="'+y+'" fill="'+col+'" font-size="35" font-weight="bold">'+esc(a.text)+'</text>';return '<path d="M'+x+' '+y+'L'+(x+w)+' '+(y+h)+'" stroke="'+col+'" stroke-width="4" vector-effect="non-scaling-stroke"/><circle cx="'+(x+w)+'" cy="'+(y+h)+'" r="9" fill="'+col+'"/>'}).join('')+'</svg>'+masks.map((m,k)=>{const x=Math.max(0,Math.min(1,Number(m.x)||0)),y=Math.max(0,Math.min(1,Number(m.y)||0)),w=Math.max(0,Math.min(1-x,Number(m.w)||0)),h=Math.max(0,Math.min(1-y,Number(m.h)||0)),target=k===c.targetMask,shown=s.submitted&&target;return '<div class="mask '+(target?'target ':'')+(shown?'show':'')+'" style="left:'+x*100+'%;top:'+y*100+'%;width:'+w*100+'%;height:'+h*100+'%;border-radius:'+(m.shape==='ellipse'?'50%':'2px')+'"></div>'}).join('')+'</div>'}).join('')
}
function cloze(ctx,c){let at=0,out='',i=0;const t=String(c.front||'');for(const m of t.matchAll(/\{\{([^{}]+)\}\}/g)){out+=esc(t.slice(at,m.index));const opened=ctx.session.opened.includes(i);out+='<button class="blank '+(opened?'revealed':'')+'" data-action="cloze-one" data-index="'+i+'">'+(opened?esc(m[1]):'[　　]')+'</button>';i++;at=m.index+m[0].length}return{html:out+esc(t.slice(at)),count:i}}
function answerDisplay(ctx,c){return '<div class="answer"><p class="small muted">정답'+(ctx.session.rating?' · '+(ctx.session.rating==='known'?'암기 완료':'오답'):'')+'</p><div>'+(c.type==='mcq'?esc(c.options?.[c.correctIndex])+(c.back?'<p>'+rich(c.backHtml,c.back)+'</p>':''):rich(c.backHtml,c.back))+'</div>'+media(ctx,c,'back')+(c.explanation?'<p style="margin-top:8px">'+esc(c.explanation)+'</p>':'')+'</div>'}
export function studyView(ctx){const s=ctx.session,c=current(ctx);if(!s)return '<div class="empty">학습 세션이 없습니다.</div>';if(!c){const r=Object.values(s.results),m=r.filter(v=>v==='missed').length;return '<div class="panel study empty"><h1>학습 완료!</h1><p>'+r.length+'장 · 암기 '+(r.length-m)+'장 · 오답 '+m+'장</p><div class="row" style="justify-content:center;margin-top:20px"><button class="primary" data-action="study-exit">돌아가기</button><button data-action="study-retry" '+(!m?'disabled':'')+'>이번 오답 다시 보기</button></div></div>'}
 const t=c.type,cl=t==='cloze'?cloze(ctx,c):null,complete=t==='cloze'?cl.count>0&&s.opened.length===cl.count:s.submitted;
 let question='<div class="question panel"><div class="row between"><span class="tag">'+typeNames[t]+'</span>'+star('card',c)+'</div>';
 if(t==='basic')question+=media(ctx,c,s.submitted?'back':'front')+'<div class="prompt">'+rich(s.submitted?c.backHtml:c.frontHtml,s.submitted?c.back:c.front)+'</div>';
 else{question+=media(ctx,c,'front',t==='occlusion')+'<div class="prompt">'+(t==='cloze'?cl.html:rich(c.frontHtml,c.front||(t==='occlusion'?'표시된 영역의 정답은?':'사진 속 구조물의 이름은?')))+'</div>';
 if(t==='mcq')question+=s.choices.map((o,i)=>'<button class="choice '+(s.submitted&&o.index===c.correctIndex?'right':s.submitted&&o.index===s.selected?'wrong':s.selected===o.index?'chosen':'')+'" data-action="study-choice" data-index="'+o.index+'" '+(s.submitted?'disabled':'')+'><b>'+(i+1)+'.</b>'+esc(o.label)+'</button>').join('');
 if(t==='text'||t==='image')question+='<input id="studyAnswer" value="'+esc(s.answer)+'" placeholder="정답 입력" '+(s.submitted?'disabled':'')+'>';
 if(complete&&t!=='occlusion'&&t!=='cloze'||t==='cloze'&&complete&&(c.back||c.explanation)||t==='occlusion'&&s.submitted&&c.back)question+=answerDisplay(ctx,c)
 }
 if(t==='basic'&&s.submitted&&c.explanation)question+='<div class="answer">'+esc(c.explanation)+'</div>';
 question+='</div>';
 const graded=['text','image','mcq'].includes(t),k=bindings(ctx.state.settings),known=s.ids.filter(x=>s.results[x]==='known').length,missed=s.ids.filter(x=>s.results[x]==='missed').length,seenOnly=s.ids.filter(x=>!s.results[x]&&(s.visited.has(x)||x===c.id)).length,progress=progressBar({total:s.ids.length,known,missed,seenOnly,fresh:s.ids.length-known-missed-seenOnly});
 return '<div class="study stack"><div class="row between"><button data-action="study-exit">← 돌아가기</button><span class="small muted">'+(s.i+1)+' / '+s.ids.length+'</span></div>'+progress+'<div class="small muted shortcut-hints">정답 <kbd>'+esc(keyLabel(k.reveal))+'</kbd> · 이전 <kbd>'+esc(keyLabel(k.previous))+'</kbd> · 다음 <kbd>'+esc(keyLabel(k.next))+'</kbd> · 암기 <kbd>'+esc(keyLabel(k.known))+'</kbd> · 오답 <kbd>'+esc(keyLabel(k.missed))+'</kbd></div>'+question+(graded?'<div class="row"><label class="check-label"><input type="checkbox" id="studyAuto" '+(ctx.state.settings.autoGrade?'checked':'')+' '+(s.submitted?'disabled':'')+'>자동 채점</label>'+(t==='mcq'?'<label class="check-label"><input type="checkbox" id="studyShuffle" '+(ctx.state.settings.shuffleChoices?'checked':'')+' '+(s.selected!==-1||s.submitted?'disabled':'')+'>선지 섞기</label>':'')+'</div>':'')+(t==='cloze'?'<button class="primary" data-action="cloze-all">'+(complete?'전체 다시 가리기':'전체 정답 보기')+'</button>':!s.submitted?'<button class="primary" data-action="study-submit" '+(t==='mcq'&&s.selected===-1?'disabled':'')+'>'+(graded?'정답 제출':'정답 보기')+'</button>':'')+(complete?'<div class="studybuttons" style="grid-template-columns:1fr 1fr"><button data-action="study-rate" data-rating="missed" class="'+(s.rating==='missed'?'primary':'')+' danger">× 다시 보기</button><button data-action="study-rate" data-rating="known" class="'+(s.rating==='known'?'primary':'')+'">✓ 암기 완료</button></div><button class="primary" data-action="study-next" '+(!s.rating?'disabled':'')+'>다음 문제</button>':'')+(c.source?'<p class="source">'+esc(typeof c.source==='string'?c.source:[c.source.file,c.source.page?'p.'+c.source.page:'',c.source.question?'문항 '+c.source.question:''].filter(Boolean).join(' · '))+'</p>':'')+'<div class="row between"><button data-action="study-prev" '+(!s.i?'disabled':'')+'>← 이전</button><button data-action="study-skip">건너뛰기 →</button></div></div>'
}
async function record(ctx,r){const s=ctx.session,c=current(ctx);if(!c)return;s.rating=r;s.results[c.id]=r;await ctx.mutate(state=>{state.ratings[c.id]=r;const e=state.events.find(x=>x.attemptId===s.attemptId);if(e)e.rating=r;else state.events.push({id:c.id,rating:r,time:Date.now(),attemptId:s.attemptId})})}
export async function studyAction(ctx,d,b,e){const s=ctx.session,c=current(ctx);if(!s||!d.action.startsWith('study-')&&!d.action.startsWith('cloze-'))return false;
 if(d.action==='study-exit'){ctx.session=null;ctx.go(s.returnRoute==='favorites'?'favorites':'home');return true}
 if(d.action==='study-retry'){await startStudy(ctx,ctx.state.cards.filter(x=>s.results[x.id]==='missed'),'all');return true}
 if(!c)return true;
 switch(d.action){
 case'study-choice':if(!s.submitted){s.selected=Number(d.index);ctx.draw()}break;
 case'study-submit':if(s.submitted)break;if(c.type==='mcq'&&s.selected===-1)break;s.answer=$('#studyAnswer')?.value??s.answer;s.submitted=true;if(ctx.state.settings.autoGrade&&['mcq','text','image'].includes(c.type)){await record(ctx,grade(c,c.type==='mcq'?s.selected:s.answer)?'known':'missed')}else ctx.draw();break;
 case'cloze-one':{const i=Number(d.index);s.opened=s.opened.includes(i)?s.opened.filter(x=>x!==i):[...s.opened,i];ctx.draw();break}
 case'cloze-all':{const count=cloze(ctx,c).count;s.opened=s.opened.length===count?[]:Array.from({length:count},(_,i)=>i);ctx.draw();break}
 case'study-rate':await record(ctx,d.rating);break;
 case'study-next':if(!s.rating)break;s.i++;prepare(ctx);ctx.draw();await markSeen(ctx);window.scrollTo(0,0);break;
 case'study-skip':s.i++;prepare(ctx);ctx.draw();await markSeen(ctx);break;
 case'study-prev':if(s.i){s.i--;prepare(ctx);ctx.draw();await markSeen(ctx)}break
 }return true
}
export async function studyChange(ctx,x){if(x.id==='studyAnswer'){ctx.session.answer=x.value;return true}if(x.id==='studyAuto'){await ctx.mutate(s=>s.settings.autoGrade=x.checked);return true}if(x.id==='studyShuffle'){await ctx.mutate(s=>s.settings.shuffleChoices=x.checked,{render:false});ctx.session.choices=choiceOrder(current(ctx),x.checked);ctx.draw();return true}return false}

let handlingKey=false;
export async function studyKey(ctx,e){
 if(ctx.route!=='study'||ctx.locked||!ctx.session||e.repeat||e.isComposing||e.keyCode===229||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||document.querySelector('dialog[open]'))return;
 const target=e.target,typing=target?.closest?.('input,textarea,select,[contenteditable=true]');
 const k=bindings(ctx.state.settings),c=current(ctx),s=ctx.session;
 if(typing&&!(target.id==='studyAnswer'&&e.key==='Enter'&&!s.submitted))return;
 let action=typing?'reveal':Object.keys(k).find(x=>k[x]===e.code);
 if(!action||!c)return;
 e.preventDefault();if(handlingKey)return;handlingKey=true;
 try{
 if(action==='star'){await ctx.mutate(state=>{const card=state.cards.find(x=>x.id===c.id);if(card)card.star=!card.star});return}
 const button=selector=>document.querySelector(selector);
 let b=action==='reveal'?button('[data-action="study-submit"]:not(:disabled)')||button('[data-action="cloze-all"]'):action==='next'?button('[data-action="study-next"]:not(:disabled)')||button('[data-action="study-skip"]'):action==='previous'?button('[data-action="study-prev"]:not(:disabled)'):button('[data-action="study-rate"][data-rating="'+action+'"]:not(:disabled)');
 if(b)await studyAction(ctx,b.dataset,b,e)
 }finally{handlingKey=false}
}
