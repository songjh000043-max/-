// AI로 고치기 (user 2026-12-22 '내보내기랑 AI에게 보낼 글이 동시에 복사된다던지'): the text sent to the AI (request + how to answer + the cards),
// the reader for its answer, and the before → after list shown before anything changes. Pure functions; app.mjs runs the windows.
import * as M from './model.mjs';
import {esc,icon,typeNames} from './library-ui.mjs';
import {hasTable,explanationHtml} from './table-text.mjs';
export const FIX_CHUNK=50; // more cards than this are offered in parts: long answers get cut off
export const FIX_IDEAS=[['해설 짧게','해설을 두세 줄로 짧게 줄여 줘'],['해설을 표로','해설을 표로 정리해 줘'],['선지별 해설','객관식 선지마다 왜 틀렸는지 해설을 달아 줘'],['오타 고치기','오타와 띄어쓰기만 고쳐 줘'],['영어·약어 인정','주관식 정답에 영어·약어도 같이 인정해 줘']];
const RULES=`[답하는 방법]
- 고친 카드만 담은 JSON 배열 하나를 코드 블록으로 줘. 바뀐 게 없는 카드는 빼.
- 카드마다 id를 그대로 쓰고, 바뀐 항목만 적어. 예: [{"id":"1a2b3c4d","explanation":"새 해설"}]
- 적은 항목은 통째로 바뀌어. 한 단어만 고쳐도 그 항목의 전체 글을 적어.
- 부탁하지 않은 항목과 카드는 건드리지 마. 확실하지 않은 의학 사실은 고치지 말고 말로 알려 줘.
- 카드를 말로 가리킬 때는 id 말고 문제의 앞부분으로 불러 줘. 나는 id를 볼 수 없어.
- 항목을 빈 값으로 지우거나 카드를 삭제하는 건 안 돼. 필요하면 말로 알려 줘.
- 새 카드를 더해 달라고 하면 id 없이 type·front·back까지 다 적어.
- 답이 길어 다 못 쓰면 카드 단위로 끊어 배열을 닫고, 내가 "계속"이라고 하면 남은 카드를 새 배열로 줘.
- 문자열 안 줄바꿈은 \\n, 큰따옴표는 \\".

[항목]
- type: basic·text·image(주관식), mcq(객관식), cloze(빈칸). note: 카드 제목. front: 문제. back: 정답. accepted: 같이 정답으로 인정할 답 배열.
- explanation: 해설. 표는 마크다운 파이프 표(| 항목 | 내용 |, 둘째 줄 |---|---|). 위 칸과 합칠 칸에는 ^ 만.
- labs: 검사 수치. 한 줄에 하나.
- mcq: options 선지 배열, correctIndices 정답 번호 배열(0부터), optionNotes 선지별 해설 배열(options와 같은 순서·같은 개수, 없으면 "").
- cloze: front 안에서 가릴 말을 {{정답}}으로 감싼다.
- photos: 카드에 붙은 사진 안내일 뿐이야. 사진은 앱에 그대로 있으니 답에 쓰지 마.`;
// A card as the AI sees it: no photo data (too big to paste; a field that is not in the answer stays as it is) and a short id.
export function fixCards(state,ids){const list=M.exportCards(state,ids,{}),byId=new Map(state.cards.map(c=>[c.id,c])),short=M.shortIds(state,byId.get(list[0]?.id)?.deckId);
 return list.map(o=>{const c=byId.get(o.id),n={front:(c.frontMedia||[]).length,back:(c.backMedia||[]).length,options:(c.optionMedia||[]).filter(l=>l?.length).length},out={...o,id:short.get(o.id)};
  for(const k of ['frontMedia','backMedia','optionMedia','originalMedia','masks','annotations','source'])delete out[k];
  const p=[n.front?'문제 '+n.front+'개':'',n.back?'정답 '+n.back+'개':'',n.options?'선지 '+n.options+'개':''].filter(Boolean).join(', ');if(p)out.photos=p;return out})}
export function fixText({name,ask,cards}){const want=String(ask||'').trim();
 return '[부탁]\n아래는 학습 카드 앱(Daily Cards)의 "'+name+'" 덱 카드 '+cards.length+'장이야. '+(want?'이렇게 고쳐 줘:\n'+want:'무엇을 고칠지는 내가 따로 말할게. 아직 말하지 않았으면 먼저 물어봐 줘.')+'\n\n'+RULES+'\n\n[카드]\n[\n'+cards.map(c=>JSON.stringify(c)).join(',\n')+'\n]'}
// Reads whatever the AI sent: text around the code, several code blocks, or an answer that was cut off half way (the complete cards are kept).
export function answerCards(text){
 const t=String(text||''),cards=[];let cut=false,broken=0;
 const scan=(from,to,inner)=>{let i=from;while(i<to){if(t[i]!=='{'){i++;continue}
  let depth=0,str=false,j=i;for(;j<to;j++){const ch=t[j];if(str){if(ch==='\\')j++;else if(ch==='"')str=false}else if(ch==='"')str=true;else if(ch==='{')depth++;else if(ch==='}'&&!--depth)break}
  const card=/^\{\s*"/.test(t.slice(i,i+40)),list=!inner&&/^\{[^[{]{0,400}"(?:cards|decks)"\s*:\s*\[/.exec(t.slice(i,i+500));
  if(j>=to){if(list){cut=true;scan(i+list[0].length,to,true);return}if(card){cut=true;return}i++;continue}
  if(card){let o=null;try{o=JSON.parse(t.slice(i,j+1))}catch{broken++}
   if(o){if(Array.isArray(o.cards))cards.push(...o.cards);else if(Array.isArray(o.decks))cards.push(...o.decks.flatMap(d=>d?.cards||[]));else cards.push(o)}}
  i=j+1}};
 scan(0,t.length,false);return {cards:cards.filter(c=>c&&typeof c==='object'&&!Array.isArray(c)),cut,broken}
}
/* ---------- what changes ---------- */
const joinList=a=>(a||[]).map(x=>String(x).trim()).filter(Boolean).join(', ');
const optionLines=c=>{const ok=new Set(M.answerIndices(c)),notes=c.optionNotes||[];return (c.options||[]).map((o,i)=>(ok.has(i)?'✓ ':'')+(i+1)+'. '+o+(String(notes[i]||'').trim()?' — '+String(notes[i]).trim():'')).join('\n')};
const mediaKey=c=>JSON.stringify([c.frontMedia||[],c.backMedia||[],(c.optionMedia||[]).map(l=>l||[])]);
const shown=t=>typeNames[t]||t;
export function changedFields(a,b){const out=[],add=(label,x,y)=>{x=String(x||'').trim();y=String(y||'').trim();if(x!==y)out.push({label,from:x,to:y})};
 if(shown(a.type)!==shown(b.type))add('유형',shown(a.type),shown(b.type));
 add('제목',a.note,b.note);add('문제',a.front,b.front);
 if(b.type==='mcq'||a.type==='mcq')add('선지',a.type==='mcq'?optionLines(a):'',b.type==='mcq'?optionLines(b):'');
 add('정답',a.back,b.back);add('같이 인정',joinList(a.accepted),joinList(b.accepted));
 add('검사 수치',a.labs,b.labs);add('해설',a.explanation,b.explanation);add('출처',M.sourceText(a.source),M.sourceText(b.source));
 if(mediaKey(a)!==mediaKey(b))out.push({label:'사진',from:'',to:'사진·음원이 바뀌어요',plain:true});
 return out}
const words=t=>t.match(/\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu)||[];
// Word-by-word difference; null when the text is mostly rewritten (then old and new are shown one above the other).
export function wordDiff(a,b){const x=words(a),y=words(b);let s=0;while(s<x.length&&s<y.length&&x[s]===y[s])s++;let e=0;while(e<x.length-s&&e<y.length-s&&x[x.length-1-e]===y[y.length-1-e])e++;
 const p=x.slice(s,x.length-e),q=y.slice(s,y.length-e),out=[],push=(k,t)=>{if(!t)return;const l=out.at(-1);if(l&&l[0]===k)l[1]+=t;else out.push([k,t])};
 if(p.length*q.length>90000)return null;
 push('=',x.slice(0,s).join(''));
 const w=q.length+1,L=new Uint16Array((p.length+1)*w);for(let i=p.length-1;i>=0;i--)for(let j=q.length-1;j>=0;j--)L[i*w+j]=p[i]===q[j]?L[(i+1)*w+j+1]+1:Math.max(L[(i+1)*w+j],L[i*w+j+1]);
 const same=s+e+L[0],longest=Math.max(x.length,y.length),shortest=Math.min(x.length,y.length);if(longest>5&&same/longest<.55&&same/shortest<.85)return null; // mostly kept (or only added to / cut down): marked inside the text
 let i=0,j=0;while(i<p.length||j<q.length){if(i<p.length&&j<q.length&&p[i]===q[j]){push('=',p[i]);i++;j++}else if(i<p.length&&(j>=q.length||L[(i+1)*w+j]>=L[i*w+j+1])){push('-',p[i]);i++}else{push('+',q[j]);j++}}
 push('=',e?x.slice(-e).join(''):'');return out}
// A table is shown as a table (old above new), not as rows of | marks; a new card is plain text: all of it is new, so nothing is marked.
const shownText=t=>hasTable(t)?'<div class="fix-rich">'+explanationHtml(t)+'</div>':esc(t),blanks=t=>t.replace(/\{\{([^{}]+)\}\}/g,'[$1]');
function fieldHTML(f,fresh){const head='<dt>'+f.label+'</dt>';if(f.plain)return head+'<dd>'+esc(f.to)+'</dd>';
 if(f.label==='문제')f={...f,from:blanks(f.from),to:blanks(f.to)};if(fresh)return head+'<dd>'+shownText(f.to)+'</dd>';
 const table=hasTable(f.from)||hasTable(f.to);
 if(!f.from)return head+'<dd>'+(table?'<div class="fix-new">'+shownText(f.to)+'</div>':'<ins>'+esc(f.to)+'</ins>')+'</dd>';if(!f.to)return head+'<dd><del>'+esc(f.from)+'</del></dd>';
 const d=table?null:wordDiff(f.from,f.to);if(d)return head+'<dd>'+d.map(([k,t])=>k==='='?esc(t):k==='-'?'<del>'+esc(t)+'</del>':'<ins>'+esc(t)+'</ins>').join('')+'</dd>';
 return head+'<dd class="fix-two"><div class="fix-old">'+shownText(f.from)+'</div><div class="fix-new">'+shownText(f.to)+'</div></dd>'}
const plainText=t=>String(t||'').replace(/\{\{([^{}]+)\}\}/g,'[$1]').replace(/\s+/g,' ').trim();
const styled=(c,k)=>/<(?!br\s*\/?>)[a-z]/i.test(c[k+'Html']||'');
// items: [{before,after,no,error}] in the order they will be saved. The checkbox value is the index in that order.
export function reviewHTML(items,{note=''}={}){
 const order=items.map((_,i)=>i).sort((a,b)=>!items[a].before-!items[b].before||(items[a].before?items[a].no-items[b].no:0)||a-b),fresh=items.filter(x=>!x.before).length;let head=fresh<items.length;
 return (note?'<p class="fix-note">'+esc(note)+'</p>':'')+'<div class="fix-head"><label class="fix-all"><input type="checkbox" id="fixAll" checked> <span id="fixCount"></span></label><span class="fix-key" aria-hidden="true"><del>지워지는 글</del> <ins>새로 들어가는 글</ins></span></div><ul class="fix-list">'
 +order.map(i=>{const x=items[i],c=x.after,info=plainText(M.cardInfo(x.before||c)),ask=plainText((x.before||c).front),title=info||ask||'사진 카드',group=!x.before&&head?(head=false,'<li class="fix-group">새로 추가되는 카드 '+fresh+'장</li>'):'',fs=x.before?changedFields(x.before,c):changedFields({type:c.type},c),lost=x.before&&['front','back'].filter(k=>styled(x.before,k)&&!styled(c,k));
  return group+'<li class="fix-item'+(x.error?' bad':'')+(x.before?'':' fresh')+'"><label class="fix-title"><input type="checkbox" data-fix="'+i+'" data-kind="'+(x.before?'edit':'new')+'" '+(x.error?'disabled':'checked')+'><span class="fix-no">'+(x.before?'#'+x.no:'새 카드')+'</span><b class="ellipsis">'+esc(title)+'</b></label>'
   +(x.before&&info&&ask&&info!==ask?'<p class="fix-q ellipsis">'+esc(ask)+'</p>':'')+(x.error?'<p class="fix-error">넣을 수 없어요 · '+esc(x.error)+'</p>':'')+'<dl>'+(fs.filter(f=>x.before||f.label!=='제목'||plainText(f.to)!==title).map(f=>fieldHTML(f,!x.before)).join('')||'<dt>형식</dt><dd>보이는 내용은 같아요</dd>')+'</dl>'+(lost?.length?'<p class="fix-lost">'+lost.map(k=>k==='front'?'문제':'정답').join('·')+'의 굵은 글씨·색 같은 서식은 빠져요</p>':'')+'</li>'}).join('')+'</ul>'}
/* ---------- the guide window ---------- */
const AI_SITES=[['ChatGPT','https://chatgpt.com/'],['Claude','https://claude.ai/new'],['Gemini','https://gemini.google.com/app']];
export const partRange=(i,count)=>(i*FIX_CHUNK+1)+'–'+Math.min(count,(i+1)*FIX_CHUNK)+'번';
export function fixGuideHTML({name,count,photos,ask='',copied=false,answer='',from=0,done=[]}){
 const parts=Math.ceil(count/FIX_CHUNK),n=(k,cls,body)=>'<li class="ai-step'+cls+'" data-step="'+k+'"><span class="ai-n">'+k+'</span><div class="ai-body">'+body+'</div></li>';
 return '<p class="ai-intro">‘'+esc(name)+'’ · 카드 '+count+'장</p><div class="ai-steps ai-steps-named fix-steps"><ol>'
 +n(1,'','<b>무엇을 고칠까요?</b><textarea id="fixAsk" rows="2" placeholder="예: 해설을 두세 줄로 짧게 줄여 줘" aria-label="AI에게 할 부탁">'+esc(ask)+'</textarea><div class="fix-ideas">'+FIX_IDEAS.map(([l,t])=>'<button type="button" data-idea="'+esc(t)+'">'+esc(l)+'</button>').join('')+'</div>')
 +n(2,copied?' done':'','<b>AI에게 보낼 글 복사</b><small>부탁 · 카드 내용 · 답하는 방법이 한 번에 복사돼요</small>'+(parts>1?'<div class="fix-part"><span>보낼 카드</span><div class="fix-chips" role="group" aria-label="보낼 카드">'+Array.from({length:parts},(_,i)=>'<button type="button" data-part="'+i+'" class="'+(i===from?'on':'')+(done.includes(i)?' sent':'')+'" aria-pressed="'+(i===from)+'"'+(done.includes(i)?' title="이미 고친 묶음"':'')+'>'+partRange(i,count)+'</button>').join('')+'<button type="button" data-part="all" aria-pressed="false">전체 '+count+'장</button></div><small>'+FIX_CHUNK+'장씩 '+parts+'번에 나눠 보내요. 한꺼번에 보내면 AI 답이 중간에 끊길 수 있어요</small></div>':'')
  +'<div class="fix-row"><button type="button" class="primary with-icon" id="fixCopy">'+icon('copy')+'<span>복사</span></button><button type="button" class="fix-link" id="fixFile">복사 대신 파일로 저장</button></div>')
 +n(3,'','<b>AI 채팅에 붙여넣고 보내기</b><small>평소 쓰는 AI 아무거나 괜찮아요'+(photos?'. 사진은 AI에게 안 보내고, 카드에는 그대로 있어요':'')+'</small><div class="fix-open"><span>바로 열기</span>'+AI_SITES.map(([l,u])=>'<a href="'+u+'" target="_blank" rel="noopener" aria-label="'+l+' 열기 (새 창)">'+l+'</a>').join('')+'</div>')
 +n(4,'','<b>AI 답을 통째로 가져오기</b><small>바로 바뀌지 않아요. 무엇이 바뀌는지 먼저 보여 드려요</small><textarea id="fixAnswer" rows="3" placeholder="AI 답을 여기에 붙여넣기" aria-label="AI 답">'+esc(answer)+'</textarea><div class="fix-row"><button type="button" class="with-icon" id="fixPaste">'+icon('paste')+'<span>붙여넣기</span></button><label class="fix-link" for="fixUpload">답 파일 올리기<input id="fixUpload" type="file" accept=".json,.txt,application/json" aria-label="AI가 준 파일"></label></div>')
 +'</ol></div>'}
