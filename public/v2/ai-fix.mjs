// AI로 고치기 (user 2026-12-22 '내보내기랑 AI에게 보낼 글이 동시에 복사된다던지'): the text sent to the AI (request + how to answer + the cards),
// the reader for its answer, and the before → after list shown before anything changes. Pure functions; app.mjs runs the windows.
import * as M from './model.mjs';
import {esc,icon,typeNames} from './library-ui.mjs';
import {hasTable,explanationHtml} from './table-text.mjs';
export const FIX_CHUNK=50; // more cards than this are offered in parts: long answers get cut off
export const FIX_IDEAS=[['해설 짧게','해설을 두세 줄로 짧게 줄여 줘'],['해설을 표로','해설을 표로 정리해 줘'],['선지별 해설','객관식 선지마다 왜 틀렸는지 해설을 달아 줘'],['오타 고치기','오타와 띄어쓰기만 고쳐 줘'],['영어·약어 인정','주관식 정답에 영어·약어도 같이 인정해 줘'],['겹치는 카드 지우기','묻는 내용이 같은 카드는 가장 잘 된 하나만 남기고 지워 줘']];
// moves: the names a card can be moved to (several decks sent together, 2026-12-25); null = one deck, nothing to move between.
const RULES=(many,moves)=>`[답하는 방법]
- 고친 카드만 담은 JSON 배열 하나를 코드 블록으로 줘. 바뀐 게 없는 카드는 빼.
- 카드마다 id를 그대로 쓰고, 바뀐 항목만 적어. 예: [{"id":"1a2b3c4d","explanation":"새 해설"}]
- 적은 항목은 통째로 바뀌어. 한 단어만 고쳐도 그 항목의 전체 글을 적어.
- 부탁하지 않은 항목과 카드는 건드리지 마. 확실하지 않은 의학 사실은 고치지 말고 말로 알려 줘.
- 카드를 말로 가리킬 때는 id 말고 문제의 앞부분으로 불러 줘. 나는 id를 볼 수 없어.
- 항목을 빈 값으로 지우는 건 안 돼. 필요하면 말로 알려 줘.
- 카드를 지워 달라고 했을 때만, 지울 카드를 {"id":"1a2b3c4d","delete":true}로 적어. 부탁하지 않았으면 지우지 말고, 지워도 될지 애매한 카드는 말로 알려 줘.
- 새 카드를 더해 달라고 하면 id 없이 type·front·back까지 다 적어.${many?' "deck"에 넣을 덱 이름도 그대로 적어.\n- 카드는 덱별로 묶여 있지만, 답은 덱으로 묶지 말고 배열 하나로 줘.'+(moves.length>1?'\n- 카드를 다른 덱으로 옮겨 달라고 했을 때만, 옮길 카드에 옮겨 갈 덱 이름을 "moveTo"로 적어. 예: {"id":"1a2b3c4d","moveTo":'+JSON.stringify(moves[1])+'}. 그 카드에 고칠 항목도 있으면 같이 적어. 옮기는 건 "moveTo"로만 돼. "deck"을 바꿔 적거나 다른 덱에 묶어 적어도 옮겨지지 않아.\n- 옮겨 갈 수 있는 덱은 '+moves.map(t=>JSON.stringify(t)).join(', ')+'뿐이야. 이름을 그대로 적어. 여기에 없는 덱이거나 어느 덱인지 애매하면 옮기지 말고 말로 알려 줘.':' 카드를 다른 덱으로 옮기는 건 안 돼.'):''}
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
export function fixCards(state,ids,scope=null){const list=M.exportCards(state,ids,{},{photos:false}),byId=new Map(state.cards.map(c=>[c.id,c])),short=M.shortIds(state,scope||byId.get(list[0]?.id)?.deckId);
 return list.map(o=>{const c=byId.get(o.id),n={front:(c.frontMedia||[]).length,back:(c.backMedia||[]).length,options:(c.optionMedia||[]).filter(l=>l?.length).length},out={...o,id:short.get(o.id)};
  for(const k of ['frontMedia','backMedia','optionMedia','originalMedia','masks','annotations','source'])delete out[k];
  const p=[n.front?'문제 '+n.front+'개':'',n.back?'정답 '+n.back+'개':'',n.options?'선지 '+n.options+'개':''].filter(Boolean).join(', ');if(p)out.photos=p;return out})}
// decks (several decks in one go, 2026-12-24): [{deck,cards}] — the cards stay grouped under their deck's name.
// moves: every deck of the round, also one whose cards go out in another part.
export function fixText({name,ask,cards,decks=null,moves=decks?.map(d=>d.deck)}){const want=String(ask||'').trim(),lines=l=>l.map(c=>JSON.stringify(c)).join(',\n');cards??=decks.flatMap(d=>d.cards);
 return '[부탁]\n아래는 학습 카드 앱(Flash)의 '+(decks?'덱 '+decks.length+'개 ('+decks.map(d=>'"'+d.deck+'"').join(', ')+')에 든':'"'+name+'" 덱')+' 카드 '+cards.length+'장이야. '+(want?'이렇게 고쳐 줘:\n'+want:'무엇을 고칠지는 내가 따로 말할게. 아직 말하지 않았으면 먼저 물어봐 줘.')+'\n\n'+RULES(!!decks,moves)+'\n\n[카드]\n[\n'+(decks?decks.map(d=>'{"deck":'+JSON.stringify(d.deck)+',"cards":[\n'+lines(d.cards)+'\n]}').join(',\n'):lines(cards))+'\n]'}
// Names the AI sees for the decks: two with the same name get their folder in front (홈 for one outside every folder, so that the bare name means neither).
export function deckLabels(state,ids){const decks=ids.map(id=>state.decks.find(d=>d.id===id)).filter(Boolean),n=new Map(),name=d=>String(d.name).trim();for(const d of decks)n.set(name(d),(n.get(name(d))||0)+1);
 const out=new Map(),used=new Set();for(const d of decks){let t=n.get(name(d))>1?[...(d.folderId==null?['홈']:M.folderPath(state,d.folderId).map(f=>f.name)),name(d)].join(' › '):name(d);for(let k=2,b=t;used.has(t);k++)t=b+' ('+k+')';used.add(t);out.set(d.id,t)}return out}
// Which deck each card of an answer about several decks belongs to: its id says it; a card without one goes by the deck name written on it,
// then by being the only card with that question, then next to the card before it. Ids become the full ones. {groups: deckId → cards, missing}
// Moving (2026-12-25): only "moveTo" on a card with an exact id moves it. The deck name written on a card, or the group it is listed under, never does
// (answers come back regrouped or in parts). moves: card id → {to} or {error}; unmoved: cards with "moveTo" that cannot be told for sure.
export function splitByDeck(state,deckIds,cards){const scope=new Set(deckIds),find=M.deckCardFinder(state,scope),key=t=>String(t??'').normalize('NFC').replace(/\s+/g,'').toLowerCase(),labels=[...deckLabels(state,deckIds)],deckOf=id=>state.decks.find(d=>d.id===id),byName=new Map([...deckIds.filter(id=>deckOf(id)?.folderId==null).map(id=>[key(deckOf(id)?.name),id]),...labels.map(([id,t])=>[key(t),id])]),groups=new Map(),moves=new Map();let missing=0,unmoved=0,last=deckIds[0];
 const target=(t,from)=>{const same=labels.filter(([,l])=>l===t),hits=same.length?same:labels.filter(([id,l])=>[l,deckOf(id).name].some(n=>key(n)===key(t)));if(hits.length!==1)return {error:'‘'+t+'’ '+(hits.length?'덱이 여러 개라 어느 덱인지 알 수 없어요':'덱은 같이 보낸 덱이 아니에요')};
  const to=hits[0][0];return to!==from&&(M.isSharedDeck(state,to)||M.isSharedDeck(state,from))?{error:'공유 드라이브 덱과는 카드를 주고받을 수 없어요'}:{to}};
 for(const x of cards){const {deck,moveTo,...c}=x,go=String(moveTo??'').trim(),hit=c.id!=null&&c.id!==''?find(c.id):null;if(!hit&&c.id!=null&&c.id!==''){missing++;continue}
  const front=M.importFront(c.front??c.question??''),same=hit||!front?[]:state.cards.filter(y=>scope.has(y.deckId)&&M.importFront(y.front)===front),to=hit?.deckId||byName.get(key(go&&!same.length?deck??go:deck))||(same.length===1?same[0].deckId:last);
  if(go&&hit){const m=target(go,hit.deckId),was=moves.get(hit.id);moves.set(hit.id,was&&(was.to!==m.to||was.error!==m.error)?{error:'옮겨 갈 덱이 두 곳으로 적혀 있어요'}:m)}
  else if(go&&(same.length||!front)){unmoved++;if(!front)continue}
  last=to;if(go&&hit&&Object.keys(c).length===1)continue; // only moved: nothing to edit
  if(!groups.has(to))groups.set(to,[]);groups.get(to).push(hit?{...c,id:hit.id}:c)}
 return {groups:new Map(deckIds.filter(id=>groups.has(id)).map(id=>[id,groups.get(id)])),missing,unmoved,moves:new Map([...moves].filter(([id,m])=>m.error||m.to!==find(id).deckId))}}
// Moving cards to the end of other decks: to = card id → deck id, was = the library before anything of the answer is saved. Id, record, star and photos stay.
// Study places follow like a move in the deck editor (workshop.mjs commitWorkshop): out of the old deck's run, onto the end of an unfinished one.
// undo puts the order and the study places back; it runs once the cards themselves are back (app.mjs fixInLibrary).
export function cardMoves(was,to){const at=new Map(was.cards.map((c,i)=>[c.id,i])),from=new Map(was.cards.filter(c=>to.has(c.id)).map(c=>[c.id,c.deckId])),decks=[...new Set([...from.values(),...to.values()])],runs=s=>new Map(decks.map(id=>[id,s.settings.sessions?.[id]??null])),before=structuredClone(runs(was));let after=null;
 return {apply(s){if(!to.size)return;if([...to].some(([id,d])=>!s.cards.some(c=>c.id===id)||!s.decks.some(x=>x.id===d)))throw Error('옮길 카드나 덱이 없어졌어요. 다시 해 주세요.');
   const moved=s.cards.filter(c=>to.has(c.id)).sort((a,b)=>decks.indexOf(a.deckId)-decks.indexOf(b.deckId)||at.get(a.id)-at.get(b.id)),sessions=s.settings.sessions||{};s.cards=s.cards.filter(c=>!to.has(c.id));
   for(const c of moved){const run=sessions[c.deckId];if(Array.isArray(run?.ids)&&run.ids.includes(c.id)){const k=run.ids.indexOf(c.id);run.ids=run.ids.filter(id=>id!==c.id);if(!run.ids.length)delete sessions[c.deckId];else{if(k<(run.i||0))run.i--;if(run.i>=run.ids.length){run.i=run.ids.length;run.complete=true}run.visited=(run.visited||[]).filter(id=>id!==c.id);for(const k of ['attempts','results'])if(run[k])delete run[k][c.id]}}
    c.deckId=to.get(c.id);let end=s.cards.findLastIndex(x=>x.deckId===c.deckId);s.cards.splice(end<0?s.cards.length:end+1,0,c);
    const next=sessions[c.deckId];if(next&&!next.complete&&Array.isArray(next.ids)&&!next.ids.includes(c.id))next.ids.push(c.id)}
   after=JSON.stringify([...runs(s)])},
  undo(s){if(!to.size)return;if([...from.values()].some(id=>!s.decks.some(d=>d.id===id)))throw Error('원래 있던 덱이 없어져서 되돌리지 않았어요.');
   const slots=s.cards.flatMap((c,i)=>decks.includes(c.deckId)&&at.has(c.id)?[i]:[]),old=slots.map(i=>s.cards[i]).sort((a,b)=>at.get(a.id)-at.get(b.id));slots.forEach((i,k)=>{s.cards[i]=old[k]});
   if(JSON.stringify([...runs(s)])===after)for(const [id,run] of before){if(run)(s.settings.sessions??={})[id]=structuredClone(run);else if(s.settings.sessions)delete s.settings.sessions[id]}}}}
// Parts of FIX_CHUNK cards. Once a part is done the others keep their cards, whatever was deleted or added since (a deletion used to shift
// the ranges, so some cards would never have been sent); cards nobody has sent yet go to the end. before/returned: [{ids,done}]
export function fixParts(ids,before=null){const cut=l=>Array.from({length:Math.ceil(l.length/FIX_CHUNK)},(_,i)=>({ids:l.slice(i*FIX_CHUNK,(i+1)*FIX_CHUNK),done:false}));if(!before?.some(p=>p.done))return cut(ids);
 const alive=new Set(ids),parts=before.map(p=>({...p,ids:p.ids.filter(id=>alive.has(id))})).filter(p=>p.ids.length),sent=new Set(parts.flatMap(p=>p.ids)),rest=ids.filter(id=>!sent.has(id)),end=parts.at(-1);
 if(end&&!end.done&&end.ids.length+rest.length<=FIX_CHUNK){end.ids.push(...rest);return parts}return [...parts,...cut(rest)]}
export const partNames=parts=>{let at=0;return parts.map(p=>{const a=at+1;at+=p.ids.length;return a+'–'+at+'번'})};
// Reads whatever the AI sent: text around the code, several code blocks, or an answer that was cut off half way (the complete cards are kept).
export function answerCards(text){
 const t=String(text||''),cards=[];let cut=false,broken=0;
 const scan=(from,to,inner)=>{let i=from;while(i<to){if(t[i]!=='{'){i++;continue}
  let depth=0,str=false,j=i;for(;j<to;j++){const ch=t[j];if(str){if(ch==='\\')j++;else if(ch==='"')str=false}else if(ch==='"')str=true;else if(ch==='{')depth++;else if(ch==='}'&&!--depth)break}
  const card=/^\{\s*"/.test(t.slice(i,i+40)),list=!inner&&/^\{[^[{]{0,400}"(?:cards|decks)"\s*:\s*\[/.exec(t.slice(i,i+500));
  if(j>=to){if(list){cut=true;scan(i+list[0].length,to,true);return}if(card){cut=true;return}i++;continue}
  if(card){let o=null;try{o=M.parseJSON(t.slice(i,j+1))}catch{broken++}
   const named=d=>{const n=d?.deck??d?.name;return (d?.cards||[]).map(c=>typeof n==='string'&&c&&typeof c==='object'&&c.deck==null?{...c,deck:n}:c)};
   if(o){if(Array.isArray(o.cards))cards.push(...named(o));else if(Array.isArray(o.decks))cards.push(...o.decks.flatMap(named));else cards.push(o)}}
  i=j+1}};
 scan(0,t.length,false);return {cards:cards.filter(c=>c&&typeof c==='object'&&!Array.isArray(c)),cut,broken}
}
// AI로 카드 만들기 (2026-12-24): the whole reply → one JSON text for the card reader. A reply that is one clean block goes through as it is; anything else
// (several blocks, words with brackets around it, cut off) is put together from its complete cards. note: what the user should know about the rest.
export function answerJSON(text){const body=M.stripCodeFence(text);if((String(text).match(/```/g)||[]).length<=2)try{const o=M.parseJSON(body);if(o&&typeof o==='object')return{json:JSON.stringify(o),note:''}}catch{}
 const {cards,cut,broken}=answerCards(text);if(!cards.length)return{json:null,note:'',cut:cut||broken>0};
 const by=new Map();for(const {deck,...c} of cards){const k=typeof deck==='string'?deck.trim():'';if(!by.has(k))by.set(k,[]);by.get(k).push(c)}
 return{json:JSON.stringify(by.size>1?{decks:[...by].map(([name,list])=>({...(name?{name}:{}),cards:list}))}:[...by.values()][0]),note:[cut?'답이 중간에 끊겨서 그 앞의 카드까지만 넣었어요. AI에게 “계속”이라고 하면 나머지를 받을 수 있어요.':'',broken?'글이 깨진 카드 '+broken+'장은 뺐어요.':''].filter(Boolean).join(' ')}}
// Card files dropped on the home (user 2026-12-25 '수정본은 수정으로, 새로 들어가는 것들은 새로'): which decks a list of cards belongs to, told only by the card
// ids an exported file carries — never by the deck's name or a question, so a file without ids is always new. Ids become the full ones.
// null = none of its cards is here. can(deckId): decks that may be edited. whole = every card could also stand in a new deck.
const wrote=(x,...k)=>k.some(n=>x[n]!=null&&x[n]!==''&&!(Array.isArray(x[n])&&!x[n].length)),dropped=x=>['delete','deleted','remove'].some(k=>x[k]===true||x[k]==='true'),
 wholeCard=x=>!dropped(x)&&('type' in x&&'front' in x&&('back' in x||'options' in x)||wrote(x,'front','question','prompt','problem','frontMedia','frontImage','image','images')&&(wrote(x,'back','answer','options','choices','optionMedia','optionImages')||x.type==='cloze'));
export function fileGroups(o){const name=d=>String(d?.deck??d?.name??'').trim();return Array.isArray(o)?[{name:'',cards:o}]:Array.isArray(o?.cards)?[{name:name(o),cards:o.cards}]:Array.isArray(o?.decks)&&o.decks.every(d=>Array.isArray(d?.cards))?o.decks.map(d=>({name:name(d),cards:d.cards})):o&&typeof o==='object'&&o.id!=null?[{name:'',cards:[o]}]:[]}
export function updateTarget(state,cards,can=()=>true){const full=new Map(),short=new Map(),has=x=>x&&typeof x==='object'&&x.id!=null&&x.id!=='',ok=new Set(state.decks.filter(d=>can(d.id)).map(d=>d.id));
 for(const c of state.cards){if(!ok.has(c.deckId))continue;full.set(c.id,c);if(/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(c.id)){const k=c.id.slice(0,8);short.set(k,[...(short.get(k)||[]),c])}}
 const found=cards.map(x=>{if(!has(x))return [];const k=String(x.id).trim();return full.has(k)?[full.get(k)]:short.get(k)||[]}),votes=new Map();for(const l of found)if(l.length===1)votes.set(l[0].deckId,(votes.get(l[0].deckId)||0)+1);
 // the same 8 letters in two decks: the deck most of the file belongs to; still two = not told
 const hits=found.map(l=>{if(l.length<2)return l[0]||null;const best=Math.max(...l.map(c=>votes.get(c.deckId)||0)),top=l.filter(c=>(votes.get(c.deckId)||0)===best);return best&&top.length===1?top[0]:null}),decks=[...new Set(hits.filter(Boolean).map(c=>c.deckId))].sort((a,b)=>(votes.get(b)||0)-(votes.get(a)||0));
 if(!decks.length)return null;let missing=0;const out=[];cards.forEach((x,i)=>{if(hits[i])out.push({...x,id:hits[i].id});else if(!has(x))out.push(x);else if(wholeCard(x)){const {id,...rest}=x;out.push(rest)}else missing++}); /* a whole card whose id is gone comes in as a new card; a lone change or deletion of it has nothing to act on */
 return {decks,cards:out,missing,whole:cards.every(x=>x&&typeof x==='object'&&wholeCard(x))}}
// changes or deletions of cards that are nowhere here: such a file must not become a deck of its own
export const onlyChanges=cards=>{const l=cards.filter(x=>x&&typeof x==='object');return l.some(dropped)||l.length>0&&l.every(x=>x.id!=null&&x.id!==''&&!wholeCard(x))};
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
// items: [{before,after,no,error,remove,deckId,move}] in the order they will be saved. The checkbox value is the index in that order.
// Deletions come first, under their own heading (2026-12-24): a card must never leave unnoticed. decks (Map id → name): several decks, one heading each.
// move (2026-12-25): {to: deck id} or {error}, only: nothing else changes. A move that cannot be done is said on the card; the card's edits can still be saved.
export const kindOf=x=>x.remove?'del':x.move&&(x.move.only||!x.move.error)?'move':x.before?'edit':'new',RANK={del:0,move:1,edit:2,new:3};
export function reviewHTML(items,o){const l=reviewList(items,o);return l.head+l.rows(items.length)+'</ul>'}
// The same in parts (2026-12-27 '덱 수정 json 가져올 때 렉': 1,821 changed cards at once froze the page for 2s): head = up to the open <ul>, rows(n) = the next n cards.
export function reviewList(items,{note='',decks=null}={}){
 const at=decks?[...decks.keys()]:[],order=items.map((_,i)=>i).sort((i,j)=>{const a=items[i],b=items[j],x=kindOf(a),y=kindOf(b);return (decks?at.indexOf(a.deckId)-at.indexOf(b.deckId):0)||RANK[x]-RANK[y]||(x==='new'?0:a.no-b.no)||i-j}),count=(k,l=items)=>l.filter(x=>kindOf(x)===k).length,gone=count('del'),fresh=count('new'),group=(t,cls='')=>'<li class="fix-group'+cls+'">'+t+'</li>';let last='';
 const heading=x=>{if(decks){if(last===x.deckId)return '';last=x.deckId;const l=items.filter(y=>y.deckId===x.deckId);return group('<b>'+esc(decks.get(x.deckId)||'덱')+'</b> <span>'+[['del','삭제'],['move','이동'],['edit','수정'],['new','추가']].filter(([k])=>count(k,l)).map(([k,t])=>t+' '+count(k,l)).join(' · ')+'</span>',' fix-deck')}
  const k=kindOf(x);if(last===k)return '';last=k;return k==='del'?gone<items.length?group('지우는 카드 '+gone+'장'):'':k==='edit'?gone?group('고치는 카드 '+count('edit')+'장'):'':fresh<items.length?group('새로 추가되는 카드 '+fresh+'장'):''};
 if(gone)note=[note,'지운 카드는 휴지통에서 되살릴 수 있어요.'].filter(Boolean).join(' ');
 if(items.some(x=>x.move&&!x.move.error))note=[note,'옮긴 카드는 덱 맨 끝으로 가요. 학습 기록은 그대로예요.'].filter(Boolean).join(' ');
 let next=0;const head=(note?'<p class="fix-note">'+esc(note)+'</p>':'')+'<div class="fix-head"><label class="fix-all"><input type="checkbox" id="fixAll" checked> <span id="fixCount"></span></label>'+(items.some(x=>x.before&&!x.remove&&!x.move?.only)?'<span class="fix-key" aria-hidden="true"><del>지워지는 글</del> <ins>새로 들어가는 글</ins></span>':'')+'</div><ul class="fix-list">';
 const row=i=>{const x=items[i],c=x.after,info=plainText(M.cardInfo(x.before||c)),ask=plainText((x.before||c).front),title=info||ask||'사진 카드',head=heading(x),kind=kindOf(x),fs=x.remove?[{label:'정답',to:M.answerIndices(c).length&&c.type==='mcq'?M.answerText(c):plainText(c.back)||joinList(c.accepted)||(c.type==='cloze'?'빈칸 카드':'—'),plain:true}]:x.move?.only?[]:x.before?changedFields(x.before,c):changedFields({type:c.type},c),going=x.move&&!x.move.error&&!x.remove?'<dt>덱</dt><dd class="fix-move">'+esc(decks?.get(x.deckId)||'덱')+' → <ins>'+esc(decks?.get(x.move.to)||'덱')+'</ins></dd>':'',lost=x.before&&!x.remove&&!x.move?.only&&['front','back'].filter(k=>styled(x.before,k)&&!styled(c,k));
  return head+'<li class="fix-item'+(x.error?' bad':'')+(kind==='new'?' fresh':kind==='del'?' gone':kind==='move'?' moved':'')+'"><label class="fix-title"><input type="checkbox" data-fix="'+i+'" data-kind="'+kind+'" '+(x.error?'disabled':'checked')+'><span class="fix-no">'+(kind==='del'?'삭제 #'+x.no:kind==='move'?(x.move.only?'이동 #':'이동·수정 #')+x.no:x.before?'#'+x.no:'새 카드')+'</span><b class="ellipsis">'+esc(title)+'</b></label>'
   +(x.before&&info&&ask&&info!==ask?'<p class="fix-q ellipsis">'+esc(ask)+'</p>':'')+(x.error&&!x.move?.only?'<p class="fix-error">넣을 수 없어요 · '+esc(x.error)+'</p>':'')+(x.move?.error&&!x.remove?'<p class="fix-error">옮길 수 없어요 · '+esc(x.move.error)+'</p>':'')+'<dl>'+going+(fs.filter(f=>x.before||f.label!=='제목'||plainText(f.to)!==title).map(f=>fieldHTML(f,!x.before)).join('')||(x.move?.only?'':'<dt>형식</dt><dd>보이는 내용은 같아요</dd>'))+'</dl>'+(lost?.length?'<p class="fix-lost">'+lost.map(k=>k==='front'?'문제':'정답').join('·')+'의 굵은 글씨·색 같은 서식은 빠져요</p>':'')+'</li>'};
 return{head,rows:n=>order.slice(next,next+=n).map(row).join(''),left:()=>Math.max(0,order.length-next)}}
/* ---------- the guide window ---------- */
const AI_SITES=[['ChatGPT','https://chatgpt.com/'],['Claude','https://claude.ai/new'],['Gemini','https://gemini.google.com/app']];
export const partRange=(i,count)=>(i*FIX_CHUNK+1)+'–'+Math.min(count,(i+1)*FIX_CHUNK)+'번';
export function fixGuideHTML({name,count,photos,ask='',copied=false,answer='',from=0,done=[],names=null,decks=null,note=''}){
 names??=Array.from({length:Math.ceil(count/FIX_CHUNK)},(_,i)=>partRange(i,count));const parts=names.length,n=(k,cls,body)=>'<li class="ai-step'+cls+'" data-step="'+k+'"><span class="ai-n">'+k+'</span><div class="ai-body">'+body+'</div></li>';
 return '<p class="ai-intro">'+(decks?'덱 '+decks.length+'개':'‘'+esc(name)+'’')+' · 카드 '+count+'장'+(decks?'<small>'+decks.map(esc).join(' · ')+'</small>':'')+'</p>'+(note?'<p class="fix-note">'+esc(note)+'</p>':'')+'<div class="ai-steps ai-steps-named fix-steps"><ol>'
 +n(1,'','<b>무엇을 고칠까요?</b>'+(decks?'<small>카드를 이 덱들 사이에서 옮겨 달라고 해도 돼요</small>':'')+'<textarea id="fixAsk" rows="2" placeholder="예: 해설을 두세 줄로 짧게 줄여 줘" aria-label="AI에게 할 부탁">'+esc(ask)+'</textarea><div class="fix-ideas">'+FIX_IDEAS.map(([l,t])=>'<button type="button" data-idea="'+esc(t)+'">'+esc(l)+'</button>').join('')+'</div>')
 +n(2,copied?' done':'','<b>AI에게 보낼 글 복사</b><small>부탁 · 카드 내용 · 답하는 방법이 한 번에 복사돼요</small>'+(parts>1?'<div class="fix-part"><span>보낼 카드</span><div class="fix-chips" role="group" aria-label="보낼 카드">'+Array.from({length:parts},(_,i)=>'<button type="button" data-part="'+i+'" class="'+(i===from?'on':'')+(done.includes(i)?' sent':'')+'" aria-pressed="'+(i===from)+'"'+(done.includes(i)?' title="이미 고친 묶음"':'')+'>'+names[i]+'</button>').join('')+'<button type="button" data-part="all" aria-pressed="false">전체 '+count+'장</button></div><small>'+FIX_CHUNK+'장씩 '+parts+'번에 나눠 보내요. 한꺼번에 보내면 AI 답이 중간에 끊길 수 있어요</small></div>':'')
  +'<div class="fix-row"><button type="button" class="primary with-icon" id="fixCopy">'+icon('copy')+'<span>복사</span></button><button type="button" class="fix-link" id="fixFile">복사 대신 파일로 저장</button></div>')
 +n(3,'','<b>AI 채팅에 붙여넣고 보내기</b><small>평소 쓰는 AI 아무거나 괜찮아요'+(photos?'. 사진은 AI에게 안 보내고, 카드에는 그대로 있어요':'')+'</small><div class="fix-open"><span>바로 열기</span>'+AI_SITES.map(([l,u])=>'<a href="'+u+'" target="_blank" rel="noopener" aria-label="'+l+' 열기 (새 창)">'+l+'</a>').join('')+'</div>')
 +n(4,'','<b>AI 답을 통째로 가져오기</b><small>바로 바뀌지 않아요. 무엇이 바뀌고 '+(decks?'옮겨지고 ':'')+'지워지는지 먼저 보여 드려요</small><textarea id="fixAnswer" rows="3" placeholder="AI 답을 여기에 붙여넣기" aria-label="AI 답">'+esc(answer)+'</textarea><div class="fix-row"><button type="button" class="with-icon" id="fixPaste">'+icon('paste')+'<span>붙여넣기</span></button><label class="fix-link" for="fixUpload">답 파일 올리기<input id="fixUpload" type="file" accept=".json,.txt,application/json" aria-label="AI가 준 파일"></label></div>')
 +'</ol></div>'}
