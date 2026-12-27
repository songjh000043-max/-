// node scripts/file-list.mjs (part of `npm run build`, so every deploy has it): which content each game file has in this release.
// public/v2/games-code.json {release, art, files:{path:hash}} — code, style and data; public/v2/games-art.json {path:hash} — pictures (`art` is that file's own hash: it changes seldom).
// sw.js keeps game files over releases and asks the server only for those whose hash changed. Not committed.
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export const hash=b=>createHash('sha256').update(b).digest().subarray(0,6).toString('base64url'); // sw.js `short` makes the same
export function gameLists(v2,read=f=>readFileSync(new URL(f,v2))){
 const code={},art={},root='games/pokemon/',walk=dir=>{for(const f of readdirSync(new URL(root+dir,v2),{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1)){if(f.name.startsWith('.'))continue;const p=dir+f.name;
  if(f.isDirectory())walk(p+'/');else if(/\.(?:mjs|css|json|png|jpe?g|gif|webp|svg|mp3|ogg|wav|woff2?)$/.test(p))(p.startsWith('assets/')?art:code)[p]=hash(read(root+p))}};walk('');
 const pictures=JSON.stringify(art);return{code:JSON.stringify({release:String(read('sw.js')).match(/dc2-release-(\d+)/)[1],art:hash(pictures),files:code}),art:pictures}}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const v2=new URL('../public/v2/',import.meta.url),l=gameLists(v2);writeFileSync(new URL('games-code.json',v2),l.code);writeFileSync(new URL('games-art.json',v2),l.art);console.log('game files listed',Object.keys(JSON.parse(l.code).files).length,Object.keys(JSON.parse(l.art)).length)}
