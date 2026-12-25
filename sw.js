const cache='triathlon-shell-v04';const assets=['./','./index.html','./app.js','./planner.mjs','./planner-ui.mjs','./history.mjs','./metrics.mjs','./restore.mjs','./worker.js','./style.css','./manifest.webmanifest','./sample-wahoo.fit','./sample-form.zip'];
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(assets))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('triathlon-shell-')&&k!==cache).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!assets.some(a=>new URL(a,self.registration.scope).href===e.request.url))return;e.respondWith(fetch(e.request).catch(()=>caches.open(cache).then(c=>c.match(e.request))));});
