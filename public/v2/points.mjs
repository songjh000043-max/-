// 학습 포인트 지갑 (2026-12-20). 카드 사이트가 관리한다 — 학습으로만 쌓이고(study.mjs), 게임·테마 같은 곳에서 쓴다.
// 학습 기록(state)과 따로, 계정별로 이 기기에 보관한다(localStorage 'dc-points:<계정 키>').
let key='v2:guest',cache=null;const subs=new Set(),LOG_MAX=60;
const K=()=>'dc-points:'+key,int=n=>Math.max(0,Math.floor(Number(n)||0));
function load(){if(cache)return cache;let v=null;try{v=JSON.parse(localStorage.getItem(K())||'null')}catch{}
 cache=v&&typeof v==='object'?{earned:int(v.earned),spent:Math.min(int(v.spent),int(v.earned)),log:Array.isArray(v.log)?v.log.slice(-LOG_MAX):[]}:{earned:0,spent:0,log:[]};return cache}
function save(){try{localStorage.setItem(K(),JSON.stringify(cache))}catch{}for(const f of [...subs]){try{f(balance())}catch(e){console.warn(e)}}}
export function setAccount(k){if(k===key)return;key=k||'v2:guest';cache=null;for(const f of [...subs]){try{f(balance())}catch{}}}
export const balance=()=>{const w=load();return w.earned-w.spent};
export const totals=()=>{const w=load();return{earned:w.earned,spent:w.spent,balance:w.earned-w.spent}};
export const history=()=>load().log.slice();
export function earn(n,why='study'){n=int(n);if(!n)return balance();const w=load();w.earned+=n;w.log.push({t:Date.now(),n,why:String(why).slice(0,40)});if(w.log.length>LOG_MAX)w.log.splice(0,w.log.length-LOG_MAX);save();return balance()}
// 쓰기: 모자라면 아무것도 안 바꾸고 false
export function spend(n,why=''){n=int(n);if(!n)return true;const w=load();if(w.earned-w.spent<n)return false;w.spent+=n;w.log.push({t:Date.now(),n:-n,why:String(why).slice(0,40)});if(w.log.length>LOG_MAX)w.log.splice(0,w.log.length-LOG_MAX);save();return true}
export function onChange(f){subs.add(f);return()=>subs.delete(f)}
if(typeof addEventListener==='function')addEventListener('storage',e=>{if(e.key===K()){cache=null;for(const f of [...subs]){try{f(balance())}catch{}}}}); // 다른 탭에서 바뀜
