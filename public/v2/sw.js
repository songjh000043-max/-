const CACHE='dc2-release-426-pokemon-hub-adventure-cycling-fishing',APP=['./','./index.html','./style.css','./app.mjs','./model.mjs','./storage.mjs','./remote.mjs','./account.mjs','./game-cloud.mjs','./back.mjs','./photos.mjs','./library-ui.mjs','./drag.mjs','./editor.mjs','./study.mjs','./silhouette.mjs','./points.mjs','./timer.mjs','./deck-pick.mjs','./games-host.mjs','./games/index.mjs','./tutorial.mjs','./pdf.mjs','./shortcuts.mjs','./workshop.mjs','./shelf.mjs','./table-text.mjs','./cloze-edit.mjs','./choice-rows.mjs','./print-export.mjs','./drag-select.mjs','./tooltips.mjs','./shared.mjs','./ai-format.mjs','./ai-fix.mjs'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(APP)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('dc2-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
 const app=u.origin===location.origin&&u.pathname.startsWith('/v2/'),firebase=u.origin==='https://www.gstatic.com'&&u.pathname.startsWith('/firebasejs/11.10.0/'),config=u.origin===location.origin&&u.pathname==='/__/firebase/init.json';if(!app&&!firebase&&!config)return;
 if(r.mode==='navigate'||config||(app&&/\.(?:mjs|css)$/.test(u.pathname)&&!u.pathname.includes('/vendor/'))){
  // The newest from the network; a phone on a stuck connection (no answer, no error) used to wait for ever — after 8 s the copy on the device is used (2026-12-24)
  const kept=()=>caches.match(r,{ignoreSearch:/\.(?:mjs|css)$/.test(u.pathname)}),net=fetch(r).then(x=>{if(x.ok){const cp=x.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return x});
  const slow=new Promise(ok=>setTimeout(()=>kept().then(x=>x&&ok(x)).catch(()=>{}),8000));
  e.respondWith(Promise.race([net.catch(()=>kept().then(x=>x||(app?caches.match('./index.html'):Response.error()))),slow]));return}
 e.respondWith(caches.match(r).then(x=>x||fetch(r).then(y=>{if(y.ok){const cp=y.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return y})))
});
