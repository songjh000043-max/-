// the site's files for the Safari checks, on this computer only. /blank is an empty page of the same address: made-up study data is put in place there before the app starts.
import http from 'node:http';import {createReadStream,statSync} from 'node:fs';import {extname,join,normalize} from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
const ROOT=fileURLToPath(new URL('../../public',import.meta.url)),TYPE={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json','.webmanifest':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wasm':'application/wasm'};
export const serve=(port=0)=>new Promise(ok=>{const s=http.createServer((q,r)=>{const p=decodeURIComponent(new URL(q.url,'http://x').pathname);
 if(p==='/blank'){r.writeHead(200,{'content-type':'text/html'});return r.end('<!doctype html><title>blank</title>')}
 let f=join(ROOT,normalize(p));if(!f.startsWith(ROOT)){r.writeHead(403);return r.end()}
 try{if(statSync(f).isDirectory())f=join(f,'index.html');const n=statSync(f).size;r.writeHead(200,{'content-type':TYPE[extname(f)]||'application/octet-stream','content-length':n,'cache-control':'no-cache'});createReadStream(f).pipe(r)}catch{r.writeHead(404);r.end()}});
 s.listen(port,'127.0.0.1',()=>ok(s))});
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await serve(Number(process.env.WK_PORT)||4180);
