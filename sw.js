// Service worker of the guest house portal (served at /sw.js; build.py fills in the version).
// - Pages: always from the network (they are personal and change all the time); only when the device is offline is the
//   small offline page shown instead. Pages are never stored.
// - /api/*, /files/*, /logout, sign-in, downloads and anything not listed below are left alone: the browser handles them as if
//   there were no service worker.
// - Cached, and only these: the offline page, the app manifest and the app icons (nothing personal). The cache is named after
//   the version, so a new deploy installs a new worker, which takes over at once and deletes the old cache.
// - Push: an empty push means "there is something new"; the worker asks the portal for this device's new notices and shows them.
const VERSION = '__PWA_VER__';
const CACHE = 'zgh-' + VERSION;
const OFFLINE = '/offline';
const STATIC = [OFFLINE, '/manifest.webmanifest', '/icons/icon-192.png?v=' + VERSION, '/icons/icon-512.png?v=' + VERSION, '/icons/icon-maskable-512.png?v=' + VERSION, '/icons/apple-touch-icon.png?v=' + VERSION];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(STATIC.map((u) => new Request(u, {cache: 'reload', credentials: 'omit'})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('zgh-') && k !== CACHE) await caches.delete(k);
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
    await self.clients.claim();
  })());
});

const passThrough = (p) => p.startsWith('/api/') || p.startsWith('/files/') || p === '/logout' || p === '/sw.js';
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || passThrough(url.pathname)) return;
  if (req.mode === 'navigate') {   // network first; the offline page only when the network can't be reached
    e.respondWith((async () => {
      try { const pre = await e.preloadResponse; if (pre) return pre; return await fetch(req); }
      catch (err) { return (await caches.match(OFFLINE)) || new Response('You are offline.', {status: 503, headers: {'content-type': 'text/plain; charset=utf-8'}}); }
    })());
    return;
  }
  if (url.pathname === '/manifest.webmanifest' || url.pathname.startsWith('/icons/')) {   // cache first: static, nothing personal
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
  }
});

// ---- push notifications ----
const ICON = '/icons/icon-192.png?v=' + VERSION;
async function showPending() {
  const sub = await self.registration.pushManager.getSubscription().catch(() => null);
  let r = null;
  try { r = await fetch('/api/notifications/pending' + (sub ? '?endpoint=' + encodeURIComponent(sub.endpoint) : ''), {credentials: 'same-origin', cache: 'no-store'}); } catch (e) { r = null; }
  if (!r || !r.ok) {
    const signedOut = r && (r.status === 401 || r.status === 403);
    return self.registration.showNotification('Zuna Guest House', {body: signedOut ? 'Sign in to see your latest updates.' : 'You have new updates. Open the app to see them.', icon: ICON, tag: 'zgh-update', data: {url: '/'}});
  }
  const items = ((await r.json().catch(() => ({}))).items) || [];
  const shown = items.slice(-3), more = items.length - shown.length;
  for (const n of shown) await self.registration.showNotification(n.title || 'Zuna Guest House', {body: n.body || '', icon: ICON, tag: n.tag || 'zgh-' + n.id, data: {url: n.url || '/', id: n.id}});
  if (more > 0) await self.registration.showNotification('Zuna Guest House', {body: more + (more === 1 ? ' more update' : ' more updates') + '. Open the app to see everything.', icon: ICON, tag: 'zgh-more', data: {url: '/'}});
}
self.addEventListener('push', (e) => { e.waitUntil(showPending()); });

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {}, target = new URL(d.url || '/', self.location.origin).href;
  e.waitUntil((async () => {
    if (d.id) fetch('/api/notifications/read', {method: 'POST', credentials: 'same-origin', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: d.id})}).catch(() => {});
    const open = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    const same = open.find((c) => c.url === target) || open.find((c) => new URL(c.url).pathname === new URL(target).pathname);
    if (same) { await same.focus(); if (same.url !== target && 'navigate' in same) await same.navigate(target).catch(() => {}); return; }
    await self.clients.openWindow(target);
  })());
});

// the browser replaced this device's subscription: sign the new one up (keeps notifications working without a visit)
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil((async () => {
    const old = e.oldSubscription, key = old && old.options && old.options.applicationServerKey;
    const sub = e.newSubscription || (key ? await self.registration.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: key}) : null);
    if (!sub) return;
    await fetch('/api/push/subscribe', {method: 'POST', credentials: 'same-origin', headers: {'content-type': 'application/json'}, body: JSON.stringify({subscription: sub.toJSON()})});
    if (old) await fetch('/api/push/unsubscribe', {method: 'POST', credentials: 'same-origin', headers: {'content-type': 'application/json'}, body: JSON.stringify({endpoint: old.endpoint})});
  })().catch(() => {}));
});
