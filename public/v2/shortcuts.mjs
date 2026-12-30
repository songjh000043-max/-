
// Defaults (user 2026-12-12, top to bottom): W 정답 보기 · T 다음 · Q 이전 · R 암기 완료 · E 다시 보기 · F 해설 (2026-12-19: no keys for 즐겨찾기 · 빠른 수정 · 삭제) — saved custom keys stay as they are.
export const SHORTCUTS=[
 ['reveal','정답 보기 / 다시 풀기','KeyW'],
 ['next','다음 카드','KeyT'],
 ['previous','이전 카드','KeyQ'],
 ['known','암기 완료','KeyR'],
 ['missed','다시 보기','KeyE'],
 ['explain','해설 펼치기 / 접기','KeyF'],
 ['resume','하던 카드로 돌아가기','KeyD'], // 2026-12-30 사용자 '기본 단축키는 d' — kept in shortcuts.resumeKey
 ['star','즐겨찾기','KeyS'] // back (user 2026-12-19 밤 '즐찾 단축키 부활'; D until 2026-12-30, now S) — kept in shortcuts.starKey so old saved keys never clash
];
export function bindings(settings){
 const added=['explain','resume','star'],legacy=SHORTCUTS.filter(([k])=>!added.includes(k)),defaults=Object.fromEntries(legacy.map(([k,_,v])=>[k,v]));
 let result={...defaults};for(const [k] of legacy){const v=settings?.shortcuts?.[k];if(validCode(v))result[k]=v}
 if(new Set(Object.values(result)).size!==legacy.length)result={...defaults};
 // 즐겨찾기·빠른 수정·삭제 단축키는 없앰 (2026-12-19 사용자 '다 없애라고, 설정도') — saved keys for them are simply ignored
 const used=new Set(Object.values(result));
 // 2026-12-19 사용자 '사진 구조 맞히기 해설 접고 피는 것도 단축키'
 result.explain=[settings?.shortcuts?.explainKey,'KeyF','KeyS','KeyA','KeyG','KeyZ','KeyX','KeyC','KeyV','KeyH'].find(v=>validCode(v)&&!used.has(v));if(result.explain)used.add(result.explain);
 // D is this one's, also where 즐겨찾기 had been saved on D (its default then); someone who gives D to 즐겨찾기 later has moved this one first
 result.resume=[settings?.shortcuts?.resumeKey,'KeyD','KeyG','KeyA','KeyS','KeyZ','KeyX','KeyC','KeyV','KeyH'].find((v,i)=>validCode(v)&&!used.has(v)&&(i<2||v!==settings?.shortcuts?.starKey));if(result.resume)used.add(result.resume);
 result.star=[settings?.shortcuts?.starKey,'KeyS','KeyG','KeyA','KeyZ','KeyX','KeyC','KeyV','KeyH'].find(v=>validCode(v)&&!used.has(v));
 return result
}
export function validCode(code){return typeof code==='string'&&/^(?:Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(?:Up|Down|Left|Right)|Space|Enter|NumpadEnter|Backspace|Delete|Home|End|PageUp|PageDown|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash|Minus|Equal|Backquote|Shift)$/.test(code)}
export function eventCode(e){if(e.metaKey||e.ctrlKey||e.altKey)return null;const code=/^Shift(?:Left|Right)$/.test(e.code)?'Shift':e.code;if(e.shiftKey&&code!=='Shift')return null;return validCode(code)?code:null}
export function keyLabel(code){return ({Space:'Space',ArrowRight:'→',ArrowLeft:'←',ArrowUp:'↑',ArrowDown:'↓',Enter:'Enter',NumpadEnter:'Num Enter',Backspace:'⌫',Delete:'Del',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',Minus:'-',Equal:'=',Backquote:'\u0060'})[code]||code.replace(/^Key|^Digit/,'').replace(/^Numpad/,'Num ')}
export function assignShortcut(settings,action,code){if(!SHORTCUTS.some(x=>x[0]===action)||!validCode(code))throw Error('지원하는 키를 눌러 주세요.');const b=bindings(settings),other=SHORTCUTS.find(([k])=>k!==action&&b[k]===code);if(other){const l=keyLabel(code);throw Error(l+(/(^|\s)[LMNR013678]$|^(Del|Home|PageDown)$/.test(l)?'은':'는')+' 이미 ‘'+other[1]+'’에 쓰고 있어요.')};const had=settings.shortcuts||{};settings.shortcuts={...b,[action]:code};for(const k of ['explain','resume','star']){delete settings.shortcuts[k];const v=action===k?code:had[k+'Key'];if(v)settings.shortcuts[k+'Key']=v}}
