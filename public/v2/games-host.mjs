// 게임 모드 (2026-12-20): 카드 사이트와 게임 사이의 다리. 게임은 public/v2/games/<id>/ 에만 있고, 게임 모드를 켰을 때만 불러온다.
// 약속(게임이 받는 api, mount 규칙)은 public/v2/games/BRIDGE.md — 바꾸려면 그 파일부터 고칠 것.
import * as P from './points.mjs';
export const API_VERSION=2;
const MODE='dc-game-mode',PICK='dc-game-pick',base=new URL('./games/',import.meta.url);
let GAMES=[],account='v2:guest',live=null,node=null,hooks={},userOverride=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function setGameHooks(h){hooks=h||{}}
export async function loadGames(){try{const m=await import(new URL('./index.mjs',base).href);GAMES=(Array.isArray(m.GAMES)?m.GAMES:[]).filter(g=>g&&/^[a-z0-9-]+$/.test(g.id||'')&&g.name&&g.entry)}catch(e){console.warn('games',e);GAMES=[]}return GAMES}
export const games=()=>GAMES;
export function _setGames(l){stopGame();GAMES=l||[]} // 테스트용 (운영 호스트에선 app이 내보내지 않음)
export function _setGameUser(u){stopGame();userOverride=u||null} // 테스트용 (위와 같음)
function resolveUser(){return userOverride?{email:String(userOverride.email||''),isAdmin:Boolean(userOverride.isAdmin)}:hooks.user?.()||{email:'',isAdmin:false}}
export const gameMode=()=>{try{return GAMES.length>0&&localStorage.getItem(MODE)==='1'}catch{return false}};
export function setGameMode(on){try{localStorage.setItem(MODE,on?'1':'0')}catch{}if(!on)stopGame()}
export function setGameAccount(k){if(k===account)return;account=k||'v2:guest';stopGame()}
const picked=()=>{let id='';try{id=localStorage.getItem(PICK)||''}catch{}return GAMES.find(g=>g.id===id)||GAMES[0]||null};
export function pickGame(id){try{localStorage.setItem(PICK,id)}catch{}if(live&&live.id!==id)stopGame()}
function store(id){const k='dc-game:'+id+':'+account;return{get(){try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}},set(v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}},key:k}}
function api(g){return{version:API_VERSION,game:g.id,user:resolveUser(),points:{balance:P.balance,spend:(n,why)=>P.spend(n,g.id+(why?': '+why:'')),onChange:P.onChange},store:store(g.id),toast:m=>hooks.toast?.(String(m)),theme:()=>document.documentElement.dataset.theme==='dark'?'dark':'light'}}
export function stopGame(){const l=live;live=null;try{l?.handle?.unmount?.()}catch(e){console.warn(e)}node?.remove();node=null}
export function hideGame(){try{live?.handle?.pause?.()}catch(e){console.warn(e)}}
export function gameView(){const g=picked();return '<div class="game-page"><div class="row between game-head"><h1>게임</h1><div class="row game-head-right">'+(GAMES.length>1?'<select id="gamePick" aria-label="게임 고르기">'+GAMES.map(x=>'<option value="'+esc(x.id)+'"'+(x===g?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select>':'')+'<span class="points-pill" title="학습 포인트 — 카드를 학습하면 쌓여요">'+P.balance()+' P</span></div></div><div id="gameSlot" class="game-slot">'+(g?'':'<p class="muted">아직 게임이 없어요.</p>')+'</div></div>'}
// draw 뒤: 게임 칸을 다시 붙인다(게임은 한 번만 mount — 화면을 다시 그려도 그대로)
export async function showGame(){const slot=document.getElementById('gameSlot'),g=picked();if(!slot||!g)return;
 if(live&&live.id===g.id&&node){slot.append(node);try{live.handle?.resume?.()}catch(e){console.warn(e)}return}
 stopGame();node=document.createElement('div');node.className='game-host';node.dataset.game=g.id;slot.append(node);const mine=live={id:g.id,handle:null},host=node;
 try{const m=await import(new URL(g.entry,base).href);if(live!==mine)return;mine.handle=await m.mount(host,api(g))||null;if(live!==mine){try{mine.handle?.unmount?.()}catch{}}}
 catch(e){console.warn('game',g.id,e);if(live===mine){host.innerHTML='<p class="muted">게임을 불러오지 못했어요. 잠시 뒤 다시 열어 보세요.</p>';live=null;node=null}}}
