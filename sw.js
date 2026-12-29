// Release-keyed requests prevent a restored/cached HTML shell from pairing with
// stale JavaScript modules. Only static shell caches are cleaned; never user data.
const release='080',cache='triathlon-shell-v080';
const versioned=['app.js','planner.mjs','coaching.mjs','planner-ui.mjs','training-tools.mjs','storage.mjs','history.mjs','metrics.mjs','restore.mjs','calendar.mjs','calendar-ui.mjs','logistics.mjs','logistics-ui.mjs','recovery.mjs','recovery-ui.mjs','apple-health.mjs','nutrition.mjs','nutrition-ui.mjs','google-calendar.mjs','google-calendar-ui.mjs','worker.js','style.css'];
const assets=['./','./index.html','./manifest.webmanifest','./sample-wahoo.fit','./sample-form.zip',...versioned.map(p=>'./'+p+'?v='+release)];
const urls=new Set(assets.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(assets.map(a=>new Request(new URL(a,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('triathlon-shell-')&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 const requested=new URL(e.request.url),root=new URL(self.registration.scope),page=new URL('index.html',root);
 // A home-screen launch with a query string still uses the current shell offline.
 const navigation=e.request.mode==='navigate'&&requested.origin===root.origin&&(requested.pathname===root.pathname||requested.pathname===page.pathname);
 if(!navigation&&!urls.has(e.request.url))return;
 e.respondWith(caches.open(cache).then(async c=>(await c.match(navigation?root.href:e.request))||fetch(e.request)));
});
