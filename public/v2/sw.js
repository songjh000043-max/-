const CACHE='dc2-release-198-noai',APP=['./','./index.html','./style.css','./app.mjs','./model.mjs','./storage.mjs','./remote.mjs','./account.mjs','./library-ui.mjs','./drag.mjs','./editor.mjs','./study.mjs','./pdf.mjs','./shortcuts.mjs','./workshop.mjs','./shelf.mjs','./table-text.mjs','./cloze-edit.mjs','./choice-rows.mjs','./print-export.mjs','./drag-select.mjs','./tooltips.mjs','./shared.mjs'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(APP)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('dc2-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
 const app=u.origin===location.origin&&u.pathname.startsWith('/v2/'),firebase=u.origin==='https://www.gstatic.com'&&u.pathname.startsWith('/firebasejs/11.10.0/'),config=u.origin===location.origin&&u.pathname==='/__/firebase/init.json';if(!app&&!firebase&&!config)return;
 if(r.mode==='navigate'||config||(app&&/\.(?:mjs|css)$/.test(u.pathname)&&!u.pathname.includes('/vendor/'))){e.respondWith(fetch(r).then(x=>{if(x.ok){const cp=x.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return x}).catch(()=>caches.match(r,{ignoreSearch:/\.(?:mjs|css)$/.test(u.pathname)}).then(x=>x||(app?caches.match('./index.html'):Response.error()))));return}
 e.respondWith(caches.match(r).then(x=>x||fetch(r).then(y=>{if(y.ok){const cp=y.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return y})))
});
