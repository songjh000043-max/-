const CACHE='dc2-release-474-shared-ball-and-ui-polish',APP=['./','./index.html','./style.css','./app.mjs','./model.mjs','./storage.mjs','./remote.mjs','./account.mjs','./game-cloud.mjs','./back.mjs','./photos.mjs','./fast-read.mjs','./library-ui.mjs','./drag.mjs','./editor.mjs','./study.mjs','./silhouette.mjs','./masks.mjs','./pack.mjs','./pack-ui.mjs','./vault.mjs','./vault-ui.mjs','./points.mjs','./timer.mjs','./deck-pick.mjs','./games-host.mjs','./games/index.mjs','./tutorial.mjs','./pdf.mjs','./shortcuts.mjs','./workshop.mjs','./shelf.mjs','./table-text.mjs','./cloze-edit.mjs','./choice-rows.mjs','./print-export.mjs','./drag-select.mjs','./tooltips.mjs','./shared.mjs','./ai-format.mjs','./ai-fix.mjs'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(APP)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('dc2-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// 접속 속도 (2026-12-25): the page itself is asked for first. When it is the release this worker holds, its ~35 files are taken from the device instead of
// asking the server about each one. Another release (or a preview on this computer): everything from the network as before, and nothing of it is kept here.
const N=CACHE.match(/release-(\d+)/)[1],LOCAL=/^(localhost|127\.|\[::1\])/.test(location.hostname);let same=Promise.resolve(false),other=false;
const mine=x=>x.clone().text().then(t=>{const v=t.match(/app\.mjs\?v=(\d+)/)?.[1];other=!!v&&v!==N;return v===N&&!LOCAL},()=>false);
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
 const app=u.origin===location.origin&&u.pathname.startsWith('/v2/'),firebase=u.origin==='https://www.gstatic.com'&&u.pathname.startsWith('/firebasejs/11.10.0/'),config=u.origin===location.origin&&u.pathname==='/__/firebase/init.json';if(!app&&!firebase&&!config)return;
 if(r.mode==='navigate'||config||(app&&/\.(?:mjs|css)$/.test(u.pathname)&&!u.pathname.includes('/vendor/'))){
  // The newest from the network; a phone on a stuck connection (no answer, no error) used to wait for ever — after 8 s the copy on the device is used (2026-12-24)
  const kept=()=>caches.match(r,{ignoreSearch:/\.(?:mjs|css)$/.test(u.pathname)}),net=()=>fetch(r).then(x=>{if(x.ok&&!(app&&other&&r.mode!=='navigate')){const cp=x.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return x});
  const race=(wait,start=net())=>Promise.race([start.catch(()=>kept().then(x=>x||(app?caches.match('./index.html'):Response.error()))),new Promise(ok=>setTimeout(()=>kept().then(x=>x&&ok(x)).catch(()=>{}),wait))]);
  if(r.mode==='navigate'&&/\/v2\/(index\.html)?$/.test(u.pathname)){let copy=null;const x=race(3000,fetch(r));same=x.then(y=>{if(y.ok)copy=y.clone();return mine(y)}).catch(()=>false);e.respondWith(same.then(()=>x));e.waitUntil(same.then(()=>copy&&!other&&caches.open(CACHE).then(c=>c.put(r,copy))).catch(()=>{}));return}
  e.respondWith(app&&r.mode!=='navigate'?same.then(async ok=>ok&&await (await caches.open(CACHE)).match(r,{ignoreSearch:true})||race(8000)):race(8000));return}
 e.respondWith(caches.match(r).then(x=>x||fetch(r).then(y=>{if(y.ok){const cp=y.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return y})))
});
