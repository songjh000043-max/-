
// Defaults (user 2026-12-12, top to bottom): W 정답 보기 · T 다음 · Q 이전 · R 암기 완료 · E 다시 보기 · F 즐겨찾기 · D 빠른 수정 · Backspace 삭제 — saved custom keys stay as they are.
export const SHORTCUTS=[
 ['reveal','정답 보기 · 제출 (답을 본 뒤엔 다시 풀기)','KeyW'],
 ['next','다음 카드','KeyT'],
 ['previous','이전 카드','KeyQ'],
 ['known','암기 완료','KeyR'],
 ['missed','다시 보기 / 오답','KeyE'],
 ['star','즐겨찾기','KeyF'],
 ['edit','카드 빠른 수정','KeyD'],
 ['remove','카드 삭제','Backspace'],
 ['explain','해설 펼치기 / 접기','KeyS']
];
export function bindings(settings){
 const added=['edit','remove','explain'],legacy=SHORTCUTS.filter(([k])=>!added.includes(k)),defaults=Object.fromEntries(legacy.map(([k,_,v])=>[k,v]));
 let result={...defaults};for(const [k] of legacy){const v=settings?.shortcuts?.[k];if(validCode(v))result[k]=v}
 if(new Set(Object.values(result)).size!==legacy.length)result={...defaults};
 // Adding an edit shortcut must not reset any existing custom bindings.
 const used=new Set(Object.values(result)),preferred=settings?.shortcuts?.edit;
 result.edit=[preferred,'KeyD','KeyE','KeyQ','KeyW','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP'].find(v=>validCode(v)&&!used.has(v));used.add(result.edit);
 // Later-added actions pick the first free key so older custom bindings stay intact.
 result.remove=[settings?.shortcuts?.remove,'Backspace','Delete','KeyX','KeyD','KeyG','KeyH','KeyJ','KeyK','KeyL'].find(v=>validCode(v)&&!used.has(v));
 used.add(result.remove);
 // 2026-12-19 사용자 '사진 구조 맞히기 해설 접고 피는 것도 단축키'
 result.explain=[settings?.shortcuts?.explain,'KeyS','KeyA','KeyG','KeyZ','KeyX','KeyC','KeyV','KeyH'].find(v=>validCode(v)&&!used.has(v));
 return result
}
export function validCode(code){return typeof code==='string'&&/^(?:Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(?:Up|Down|Left|Right)|Space|Enter|NumpadEnter|Backspace|Delete|Home|End|PageUp|PageDown|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash|Minus|Equal|Backquote|Shift)$/.test(code)}
export function eventCode(e){if(e.metaKey||e.ctrlKey||e.altKey)return null;const code=/^Shift(?:Left|Right)$/.test(e.code)?'Shift':e.code;if(e.shiftKey&&code!=='Shift')return null;return validCode(code)?code:null}
export function keyLabel(code){return ({Space:'Space',ArrowRight:'→',ArrowLeft:'←',ArrowUp:'↑',ArrowDown:'↓',Enter:'Enter',NumpadEnter:'Num Enter',Backspace:'⌫',Delete:'Del',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',Minus:'-',Equal:'=',Backquote:'\u0060'})[code]||code.replace(/^Key|^Digit/,'').replace(/^Numpad/,'Num ')}
export function assignShortcut(settings,action,code){if(!SHORTCUTS.some(x=>x[0]===action)||!validCode(code))throw Error('지원하는 키를 눌러 주세요.');const b=bindings(settings),other=SHORTCUTS.find(([k])=>k!==action&&b[k]===code);if(other)throw Error(other[1]+'에 이미 지정된 키입니다.');settings.shortcuts={...b,[action]:code}}
