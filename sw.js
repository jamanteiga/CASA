const V='casa-v2',IMG='casa-img';
const FILES=['./','index.html','app.js','ticket.js','html5-qrcode.min.js','manifest.webmanifest','icon-180.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('casa-')&&x!==V&&x!==IMG&&x!=='casa-vendor').map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
  if(u.hostname==='images.openfoodfacts.org'){e.respondWith(caches.open(IMG).then(async c=>await c.match(r)||fetch(r).then(x=>{c.put(r,x.clone());return x})));return}
  if(u.origin===location.origin&&u.pathname.includes('/vendor/')){e.respondWith(caches.open('casa-vendor').then(async c=>await c.match(r)||fetch(r).then(x=>{if(x.ok)c.put(r,x.clone());return x})));return}
  if(u.origin===location.origin)e.respondWith(fetch(r).then(x=>{if(x.ok){const y=x.clone();caches.open(V).then(c=>c.put(r,y))}return x}).catch(()=>caches.match(r,{ignoreSearch:true})));
});
