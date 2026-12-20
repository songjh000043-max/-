// 학습 포인트 지갑 (2026-12-20). 카드 사이트가 관리한다 — 학습으로만 쌓이고(study.mjs), 게임·테마 같은 곳에서 쓴다.
// 이 기기의 누적값은 계정별로 localStorage 'dc-points:<계정 키>'에 둔다({earned,spent,log,others}). 계정 전체 합(컴퓨터+폰)은
// 학습 기록의 settings.points = {earned:{<기기 id>:누적},spent:{<기기 id>:누적}}로 동기화된다(2026-12-20 '포인트 컴퓨터 폰 합쳐'):
// 각 기기는 자기 칸만 올리고(stamp — 평가 때 이미 일어나는 저장에 실림), 합칠 때는 칸마다 큰 값(model mergePoints). log는 기기별.
let key='v2:guest',cache=null;const subs=new Set(),LOG_MAX=60;
const K=()=>'dc-points:'+key,int=n=>Math.max(0,Math.floor(Number(n)||0));
const slots=o=>{const out={};if(o&&typeof o==='object'&&!Array.isArray(o))for(const [k,v] of Object.entries(o))if(k&&int(v))out[k]=int(v);return out};
const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
let dev=null;
export function deviceId(){if(dev)return dev;try{dev=localStorage.getItem('dc-device')}catch{}if(!dev||!/^[A-Za-z0-9_-]{6,40}$/.test(dev)){dev='d'+Math.random().toString(36).slice(2,10)+Date.now().toString(36);try{localStorage.setItem('dc-device',dev)}catch{}}return dev}
function load(){if(cache)return cache;let v=null;try{v=JSON.parse(localStorage.getItem(K())||'null')}catch{}
 const o=v&&typeof v==='object'?v.others:null;
 cache=v&&typeof v==='object'?{earned:int(v.earned),spent:int(v.spent),log:Array.isArray(v.log)?v.log.slice(-LOG_MAX):[],others:{earned:slots(o?.earned),spent:slots(o?.spent)}}:{earned:0,spent:0,log:[],others:{earned:{},spent:{}}};
 const me=deviceId();delete cache.others.earned[me];delete cache.others.spent[me];return cache}
const notify=()=>{for(const f of [...subs]){try{f(balance())}catch(e){console.warn(e)}}};
function save(){try{localStorage.setItem(K(),JSON.stringify(cache))}catch{}notify()}
export function setAccount(k){if(k===key)return;key=k||'v2:guest';cache=null;notify()}
export const totals=()=>{const w=load(),earned=w.earned+sum(w.others.earned),spent=Math.min(w.spent+sum(w.others.spent),earned);return{earned,spent,balance:earned-spent}};
export const balance=()=>totals().balance;
export const history=()=>load().log.slice();
export function earn(n,why='study'){n=int(n);if(!n)return balance();const w=load();w.earned+=n;w.log.push({t:Date.now(),n,why:String(why).slice(0,40)});if(w.log.length>LOG_MAX)w.log.splice(0,w.log.length-LOG_MAX);save();return balance()}
// 쓰기: 모자라면 아무것도 안 바꾸고 false
export function spend(n,why=''){n=int(n);if(!n)return true;const w=load();if(balance()<n)return false;w.spent+=n;w.log.push({t:Date.now(),n:-n,why:String(why).slice(0,40)});if(w.log.length>LOG_MAX)w.log.splice(0,w.log.length-LOG_MAX);save();return true}
export function onChange(f){subs.add(f);return()=>subs.delete(f)}
// 동기화된 상태에서 다른 기기 칸을 받아 둔다. 내 칸이 로컬보다 크면(이 기기 저장소가 지워졌던 경우) 그 값을 이어 받는다. 바뀐 게 있으면 onChange.
export function absorb(state){const p=state?.settings?.points;if(!p||typeof p!=='object')return false;const w=load(),me=deviceId(),e=slots(p.earned),s=slots(p.spent);let changed=false;
 if((e[me]||0)>w.earned){w.earned=e[me];changed=true}if((s[me]||0)>w.spent){w.spent=s[me];changed=true}delete e[me];delete s[me];
 for(const [side,src] of [['earned',e],['spent',s]])for(const [k,v] of Object.entries(src))if(v>(w.others[side][k]||0)){w.others[side][k]=v;changed=true}
 if(changed)save();return changed}
// 저장 직전(app mutate): 이 기기 칸을 상태에 싣는다. 값이 같으면 아무것도 안 바꿈(쓸데없는 저장 없음).
export function stamp(state){if(!state?.settings)return;const w=load(),me=deviceId();if(!w.earned&&!w.spent&&!state.settings.points)return;
 const p=state.settings.points&&typeof state.settings.points==='object'?state.settings.points:{};const e=slots(p.earned),s=slots(p.spent);
 if((e[me]||0)>=w.earned&&(s[me]||0)>=w.spent&&state.settings.points)return;
 e[me]=Math.max(e[me]||0,w.earned);if(w.spent||s[me])s[me]=Math.max(s[me]||0,w.spent);state.settings.points={earned:e,spent:s}}
if(typeof addEventListener==='function')addEventListener('storage',e=>{if(e.key===K()){cache=null;notify()}}); // 다른 탭에서 바뀜
