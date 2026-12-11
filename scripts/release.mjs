// node scripts/release.mjs <short-name>  — bumps the release stamp everywhere it must match:
// sw.js CACHE (dc2-release-N-name), index.html (style.css?v=N, app.mjs?v=N), style.css (--dc-css-release:N), app.mjs (RELEASE=N).
import fs from 'node:fs';
const dir=new URL('../public/v2/',import.meta.url),rd=f=>fs.readFileSync(new URL(f,dir),'utf8'),wr=(f,s)=>fs.writeFileSync(new URL(f,dir),s);
const name=(process.argv[2]||'release').replace(/[^\w-]/g,'-'),n=+rd('sw.js').match(/dc2-release-(\d+)/)[1]+1;
wr('sw.js',rd('sw.js').replace(/dc2-release-\d+-[\w-]+/,'dc2-release-'+n+'-'+name));
wr('index.html',rd('index.html').replace(/style\.css\?v=\d+/,'style.css?v='+n).replace(/app\.mjs\?v=\d+/,'app.mjs?v='+n));
wr('style.css',rd('style.css').replace(/--dc-css-release:\d+/,'--dc-css-release:'+n));
wr('app.mjs',rd('app.mjs').replace(/RELEASE=\d+;/,'RELEASE='+n+';'));
console.log('release',n,name);
