// node dev/harness/mont.mjs 결과.png 열수 폭 그림… → 여러 화면을 한 장으로
import {createRequire} from 'node:module';import fs from 'node:fs';import path from 'node:path';
const require=createRequire(import.meta.url),{chromium}=require('playwright'),[,,out,cols,w,...files]=process.argv,b=await chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:cols*(+w+8),height:600}});
await p.setContent('<body style="margin:0;background:#777;display:grid;grid-template-columns:repeat('+cols+','+w+'px);gap:8px;font:12px sans-serif;color:#fff">'+files.map(f=>'<div>'+path.basename(f,'.png')+'<br><img style="width:100%" src="data:image/png;base64,'+fs.readFileSync(f).toString('base64')+'"></div>').join(''));await p.waitForTimeout(250);await p.screenshot({path:out,fullPage:true});await b.close();
