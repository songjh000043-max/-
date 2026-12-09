import { mkdir,cp,access } from 'node:fs/promises';
const root='node_modules/pdfjs-dist',out='public/v2/vendor';
await mkdir(out,{recursive:true});
for(const f of ['pdf.mjs','pdf.worker.mjs'])await cp(root+'/legacy/build/'+f,out+'/'+f);
for(const dir of ['cmaps','standard_fonts','wasm']){try{await access(root+'/'+dir);await cp(root+'/'+dir,out+'/'+dir,{recursive:true})}catch(e){if(e.code!=='ENOENT')throw e}}
await cp(root+'/LICENSE',out+'/LICENSE');
