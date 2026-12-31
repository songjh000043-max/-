// 게임 모드 (2026-12-20): 카드 사이트와 게임 사이의 다리. 게임은 public/v2/games/<id>/ 에만 있고, 게임 모드를 켰을 때만 불러온다.
// 약속(게임이 받는 api, mount 규칙)은 public/v2/games/BRIDGE.md — 바꾸려면 그 파일부터 고칠 것.
import * as P from './points.mjs';
export const API_VERSION=2;
const MODE='dc-game-mode',PICK='dc-game-pick',base=new URL('./games/',import.meta.url);
let GAMES=[],account='v2:guest',live=null,paused=false,node=null,hooks={},userOverride=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function setGameHooks(h){hooks=h||{}}
export async function loadGames(){try{const m=await import(new URL('./index.mjs',base).href);GAMES=(Array.isArray(m.GAMES)?m.GAMES:[]).filter(g=>g&&/^[a-z0-9-]+$/.test(g.id||'')&&g.name&&g.entry)}catch(e){console.warn('games',e);GAMES=[]}return GAMES}
export const games=()=>GAMES;
export function _setGames(l){stopGame();GAMES=l||[]} // 테스트용 (운영 호스트에선 app이 내보내지 않음)
export function _setGameUser(u){stopGame();userOverride=u||null} // 테스트용 (위와 같음)
let cloudOverride=null;export function _setGameCloud(c){stopGame();cloudOverride=c||null} // 테스트용
function resolveUser(){return userOverride?{email:String(userOverride.email||''),isAdmin:Boolean(userOverride.isAdmin)}:hooks.user?.()||{email:'',isAdmin:false}}
export const gameMode=()=>{try{return GAMES.length>0&&localStorage.getItem(MODE)==='1'}catch{return false}};
export function setGameMode(on){try{localStorage.setItem(MODE,on?'1':'0')}catch{}if(!on)stopGame()}
export function setGameAccount(k){closing=0;if(k===account)return;account=k||'v2:guest';stopGame()}
const picked=()=>{let id='';try{id=localStorage.getItem(PICK)||''}catch{}return GAMES.find(g=>g.id===id)||GAMES[0]||null};
export function pickGame(id){try{localStorage.setItem(PICK,id)}catch{}if(live&&live.id!==id)stopGame()}
function store(id){const k='dc-game:'+id+':'+account;return{get(){try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}},set(v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}},key:k}}
function api(g){return{version:API_VERSION,game:g.id,user:resolveUser(),points:{balance:P.balance,spend:(n,why)=>P.spend(n,g.id+(why?': '+why:'')),onChange:P.onChange},store:store(g.id),cloud:cloudOverride||hooks.cloud?.(g.id)||null,toast:m=>hooks.toast?.(String(m)),theme:()=>document.documentElement.dataset.theme==='dark'?'dark':'light',isEmbedded:()=>Boolean(node?.closest?.('#studyGameSlot'))}}
export function stopGame(){const l=live;let sent;live=null;paused=false;try{sent=l?.handle?.unmount?.()}catch(e){console.warn(e)}node?.remove();node=null;return sent}
// 로그아웃 직전 (게임 방 요청 12-27): the game is closed while the account may still save; `unmount()` answers with a promise for its last save. Not waited for longer than `ms`,
// and nothing drawn meanwhile opens the game again (`closing`; over once the account has changed).
let closing=0;
export async function closeGame(ms=4000){if(!live)return;closing=Date.now()+ms+4000;const sent=stopGame();await Promise.race([Promise.resolve(sent).catch(e=>console.warn('game save',e)),new Promise(r=>setTimeout(r,ms))])}
// 뒤로 가기 on the game screen: `true` = the game took one step back itself (BRIDGE.md `back`)
export function backGame(){try{return !!live&&!paused&&live.handle?.back?.()===true}catch(e){console.warn(e);return false}}
// 게임이 안 보이는 화면으로 나갈 때. 이미 쉬고 있으면 아무것도 안 한다
export function hideGame(){if(!live||paused)return;paused=true;try{live?.handle?.pause?.()}catch(e){console.warn(e)}node?.remove()}
export function gameView(){const g=picked();return '<div class="game-page"><div class="row between game-head"><h1>게임</h1><div class="row game-head-right">'+(GAMES.length>1?'<select id="gamePick" aria-label="게임 고르기">'+GAMES.map(x=>'<option value="'+esc(x.id)+'"'+(x===g?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select>':'')+'<span class="points-pill" title="학습 포인트 — 카드를 학습하면 쌓여요">'+P.balance()+' P</span></div></div><div id="gameSlot" class="game-slot">'+(g?'':'<p class="muted">아직 게임이 없어요.</p>')+'</div></div>'}
// 학습 화면 옆 게임창 (2026-12-21): 폭·숨김은 이 기기에만 기억
const PANE_W='dc2-study-game-width',PANE_HIDDEN='dc2-study-game-hidden';
export const PANE={min:320,max:600,normal:420,bar:14,card:440}; // card = 카드 쪽에 남겨 두는 최소 폭
export const clampPane=n=>Math.round(Math.max(PANE.min,Math.min(PANE.max,n)));
export function paneWidth(){try{const n=parseFloat(localStorage.getItem(PANE_W));return Number.isFinite(n)?clampPane(n):PANE.normal}catch{return PANE.normal}}
export function setPaneWidth(n){try{localStorage.setItem(PANE_W,String(clampPane(n)))}catch{}}
export const paneHidden=()=>{try{return localStorage.getItem(PANE_HIDDEN)==='1'}catch{return false}};
export function setPaneHidden(on){try{localStorage.setItem(PANE_HIDDEN,on?'1':'0')}catch{}}
export const paneView=()=>'<div class="study-game-resizer" role="separator" aria-orientation="vertical" aria-label="게임창 크기 조절" aria-valuemin="'+PANE.min+'" aria-valuemax="'+PANE.max+'" aria-valuenow="'+paneWidth()+'" tabindex="0" title="끌어서 게임창 크기 조절"></div><section class="study-game-pane" aria-label="게임"><div id="studyGameSlot"></div></section>';
// draw 뒤: 게임 칸(게임 화면 #gameSlot 또는 학습 옆창 #studyGameSlot)에 같은 게임을 붙인다 — mount는 한 번만.
// 이미 그 칸에서 돌고 있으면 그대로 둔다(카드를 넘길 때마다 pause/resume·깜빡임이 없게)
export async function showGame(slot=document.getElementById('gameSlot')||document.getElementById('studyGameSlot')){const g=picked();if(!slot||!g||Date.now()<closing)return;
 if(live&&live.id===g.id&&node){if(node.parentNode===slot&&!paused)return;if(node.parentNode!==slot)slot.append(node);paused=false;try{live.handle?.resume?.()}catch(e){console.warn(e)}return}
 stopGame();node=document.createElement('div');node.className='game-host';node.dataset.game=g.id;slot.append(node);const mine=live={id:g.id,handle:null},host=node;
 try{const m=await import(new URL(g.entry,base).href);if(live!==mine)return;mine.handle=await m.mount(host,api(g))||null;if(live!==mine){try{mine.handle?.unmount?.()}catch{}}else if(paused)try{mine.handle?.pause?.()}catch(e){console.warn(e)}}
 catch(e){console.warn('game',g.id,e);if(live===mine){host.innerHTML='<p class="muted">게임을 불러오지 못했어요. 잠시 뒤 다시 열어 보세요.</p>';live=null;node=null}}}
