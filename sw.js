const cache='triathlon-shell-v060-rc1';const assets=['./','./index.html','./app.js','./planner.mjs','./coaching.mjs','./planner-ui.mjs','./training-tools.mjs','./storage.mjs','./history.mjs','./metrics.mjs','./restore.mjs','./calendar.mjs','./calendar-ui.mjs','./recovery.mjs','./recovery-ui.mjs','./apple-health.mjs','./worker.js','./style.css','./manifest.webmanifest','./sample-wahoo.fit','./sample-form.zip'];
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(assets.map(a=>new Request(new URL(a,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('triathlon-shell-')&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!assets.some(a=>new URL(a,self.registration.scope).href===e.request.url))return;e.respondWith(caches.open(cache).then(async c=>(await c.match(e.request))||fetch(e.request)));});


