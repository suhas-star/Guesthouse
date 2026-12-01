/* Installable app + push notifications: dashboard, admin console and sign-in page (build.py inlines this file).
   - registers the service worker (/sw.js)
   - "Install app": any element with data-pwa-install is shown only when the app can be installed: the browser offered its
     install prompt (Chrome/Edge on Android and desktop), or iPhone/iPad (no prompt there: a sheet shows the two steps).
     Hidden once the app is installed or running from the home screen.
   - phones, signed in: a one-time banner "Install the Zuna app for quick access" (dismissal remembered on the device)
   - "Notifications": any element with data-pwa-notify opens the notification settings sheet (turn on/off for this device,
     which kinds, send a test). Pages set window.ZPWA_USER to the signed-in email. */
(() => {
  const W = window, D = document, N = navigator;
  const standalone = () => !!((W.matchMedia && W.matchMedia('(display-mode: standalone)').matches) || N.standalone === true);
  const IOS = /iP(hone|ad|od)/.test(N.userAgent) || (/Macintosh/.test(N.userAgent) && N.maxTouchPoints > 1);
  const store = {get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }};
  const swOk = 'serviceWorker' in N && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname));
  if (swOk) W.addEventListener('load', () => { N.serviceWorker.register('/sw.js', {scope: '/'}).catch(() => {}); });
  let deferred = null;
  const canInstall = () => !standalone() && (!!deferred || IOS);
  const sync = () => { const on = canInstall(); D.querySelectorAll('[data-pwa-install]').forEach((el) => el.classList.toggle('hidden', !on)); if (!on) hideBanner(); W.dispatchEvent(new Event('zpwa:change')); };
  W.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; sync(); setTimeout(banner, 1500); });
  W.addEventListener('appinstalled', () => { deferred = null; store.set('zp.pwa.banner', '1'); sync(); });
  try { W.matchMedia('(display-mode: standalone)').addEventListener('change', sync); } catch (e) {}

  // ---- small sheet (bottom sheet on phones, dialog on larger screens) ----
  const SVG = (d, cls) => '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const I = {x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', share: '<path d="M12 3v12"/><path d="m8 7 4-4 4 4"/><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/>', add: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8"/><path d="M8 12h8"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>', dl: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>', phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>'};
  const el = (tag, cls, html) => { const x = D.createElement(tag); if (cls) x.className = cls; if (html != null) x.innerHTML = html; return x; };
  const txt = (tag, cls, t) => { const x = el(tag, cls); x.textContent = t; return x; };
  let openSheet = null;
  function sheet(title, icon) {
    if (openSheet) openSheet.close();
    const back = D.activeElement, scrim = el('div', 'zpwa-scrim'), box = el('div', 'zpwa-sheet'), id = 'zpwa-t' + Date.now();
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', id);
    const head = el('div', 'zpwa-head', '<span class="zpwa-hi">' + SVG(I[icon]) + '</span>'), h = txt('h2', 'zpwa-title', title); h.id = id; head.appendChild(h);
    const x = el('button', 'zpwa-x', SVG(I.x)); x.type = 'button'; x.setAttribute('aria-label', 'Close'); head.appendChild(x);
    const body = el('div', 'zpwa-body'); box.append(el('div', 'zpwa-grab'), head, body); scrim.appendChild(box); D.body.appendChild(scrim);
    const key = (e) => { if (e.key === 'Escape') close(); if (e.key === 'Tab') { const f = [...box.querySelectorAll('button:not([disabled]),input:not([disabled]),a[href]')]; if (!f.length) return;
      const a = f[0], z = f[f.length - 1]; if (e.shiftKey && D.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && D.activeElement === z) { e.preventDefault(); a.focus(); } } };
    const close = () => { D.removeEventListener('keydown', key, true); scrim.classList.remove('on'); setTimeout(() => scrim.remove(), 220); openSheet = null; if (back && back.focus) try { back.focus(); } catch (e) {} };
    x.onclick = close; scrim.addEventListener('mousedown', (e) => { if (e.target === scrim) close(); }); D.addEventListener('keydown', key, true);
    requestAnimationFrame(() => { scrim.classList.add('on'); x.focus(); });
    return (openSheet = {box, body, close});
  }
  const btn = (label, cls, icon) => { const b = el('button', 'zpwa-btn' + (cls ? ' ' + cls : ''), (icon ? SVG(I[icon]) : '')); b.type = 'button'; b.appendChild(D.createTextNode(label)); return b; };

  // ---- install ----
  function iosSheet() {
    const s = sheet('Install the Zuna app', 'phone'), dev = /iPad/.test(N.userAgent) || !/iPhone|iPod/.test(N.userAgent) ? 'iPad' : 'iPhone';
    s.body.appendChild(txt('p', 'zpwa-p', 'Add Zuna Guest House to your ' + dev + "'s Home Screen to open it like an app, full screen."));
    const ol = el('ol', 'zpwa-steps');
    [[I.share, 'Tap the Share button', dev === 'iPad' ? 'at the top of Safari' : 'in Safari’s toolbar'], [I.add, 'Choose “Add to Home Screen”', 'scroll down the list if you don’t see it, then tap Add']].forEach(([ic, a, b], i) => {
      const li = el('li', 'zpwa-step', '<span class="zpwa-n">' + (i + 1) + '</span><span class="zpwa-si">' + SVG(ic) + '</span>'), t = el('span', 'zpwa-st'); t.append(txt('b', '', a), txt('span', '', b)); li.appendChild(t); ol.appendChild(li); });
    s.body.appendChild(ol);
    const ok = btn('Got it', 'zpwa-primary'); ok.onclick = s.close; s.body.appendChild(ok);
  }
  async function install() {
    if (deferred) { const p = deferred; deferred = null; try { p.prompt(); const r = await p.userChoice; if (r && r.outcome === 'accepted') store.set('zp.pwa.banner', '1'); } catch (e) {} sync(); return; }
    if (IOS && !standalone()) iosSheet();
  }

  // ---- one-time banner on phones (signed-in pages only) ----
  let bannerEl = null;
  function hideBanner() { if (bannerEl) { const b = bannerEl; bannerEl = null; b.classList.remove('on'); setTimeout(() => b.remove(), 250); } }
  function banner() {
    if (bannerEl || !D.querySelector('[data-pwa-install]') || !canInstall() || store.get('zp.pwa.banner') || !W.matchMedia('(max-width: 640px)').matches) return;
    const b = el('div', 'zpwa-banner'); b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Install the app');
    b.appendChild(el('img', 'zpwa-bi')).src = '/icons/icon-192.png';
    const t = el('div', 'zpwa-bt'); t.append(txt('b', '', 'Install the Zuna app'), txt('span', '', 'for quick access from your home screen')); b.appendChild(t);
    const go = btn('Install', 'zpwa-primary zpwa-sm'), x = el('button', 'zpwa-x', SVG(I.x)); x.type = 'button'; x.setAttribute('aria-label', 'Not now');
    go.onclick = () => { store.set('zp.pwa.banner', '1'); hideBanner(); install(); }; x.onclick = () => { store.set('zp.pwa.banner', '1'); hideBanner(); };
    b.append(go, x); D.body.appendChild(b); bannerEl = b; requestAnimationFrame(() => b.classList.add('on'));
  }

  // ---- notifications ----
  const pushOk = swOk && 'PushManager' in W && 'Notification' in W;
  const api = async (p, body) => { const r = await fetch(p, {method: 'POST', credentials: 'same-origin', headers: {'content-type': 'application/json'}, body: JSON.stringify(body || {})});
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || (r.status === 403 ? 'You are signed out. Please sign in again.' : 'Something went wrong. Please try again.')); return j; };
  const swReady = () => Promise.race([N.serviceWorker.ready, new Promise((res) => setTimeout(() => res(null), 6000))]);
  const currentSub = async () => { if (!pushOk) return null; const reg = await swReady(); return reg ? reg.pushManager.getSubscription().catch(() => null) : null; };
  const keyBytes = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '==='.slice((s.length + 3) % 4); return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); };
  async function subscribe(st) {
    const reg = await swReady(); if (!reg) throw new Error('The app is still starting. Please try again in a moment.');
    let sub = await reg.pushManager.getSubscription();
    const opts = {userVisibleOnly: true, applicationServerKey: keyBytes(st.public_key)};
    // the browser's push service can be slow or unreachable (network, firewall): give up after 20 s instead of waiting for ever
    const slow = (p) => Promise.race([p, new Promise((res, rej) => setTimeout(() => rej(new Error("Couldn't reach this browser's notification service. Check the connection and try again.")), 20000))]);
    try { if (!sub) sub = await slow(reg.pushManager.subscribe(opts)); }
    catch (e) { if (/notification service/.test(e.message)) throw e; if (sub) await sub.unsubscribe().catch(() => {}); sub = await slow(reg.pushManager.subscribe(opts)); }
    const r = await api('/api/push/subscribe', {subscription: sub.toJSON()}); if (W.ZPWA_USER) store.set('zp.push.user', W.ZPWA_USER); return r;
  }
  async function notifySheet() {
    const s = sheet('Notifications', 'bell'), b = s.body, say = el('p', 'zpwa-msg'); say.setAttribute('role', 'status'); say.setAttribute('aria-live', 'polite');
    const msg = (t, bad) => { say.textContent = t || ''; say.classList.toggle('bad', !!bad); };
    const para = (t) => b.appendChild(txt('p', 'zpwa-p', t));
    if (IOS && !standalone() && !pushOk) {
      para('On iPhone and iPad, notifications work once Zuna Guest House is on your Home Screen (iOS 16.4 or later).');
      para('Add it to the Home Screen, open it from there, then turn notifications on here.');
      const h = btn('Show me how', 'zpwa-primary', 'phone'); h.onclick = iosSheet; b.appendChild(h); return;
    }
    if (!pushOk) { para("This browser can't show notifications from the portal. Try Chrome, Edge, Firefox or Safari."); return; }
    b.appendChild(txt('p', 'zpwa-p zpwa-load', 'Loading…'));
    let sub = await currentSub(), st;
    try { st = await api('/api/notifications/state', {endpoint: sub ? sub.endpoint : ''}); } catch (e) { b.replaceChildren(); para(e.message); return; }
    const paint = () => {
      b.replaceChildren();
      if (!st.ready) { para("Notifications aren't available yet. Please check again later."); return; }
      const denied = Notification.permission === 'denied', on = !!(sub && st.device && Notification.permission === 'granted');
      const pill = el('div', 'zpwa-pill' + (on ? ' on' : ''), '<i></i>'); pill.appendChild(D.createTextNode(on ? 'On for this device' : denied ? 'Blocked in this browser' : 'Off for this device')); b.appendChild(pill);
      if (denied) para("Notifications are blocked for this site. Allow them in your browser's site settings, then open this again.");
      else if (!on) para('Get a notification on this device when something needs you, even when the portal is closed.');
      if (st.kinds.length) {
        b.appendChild(txt('p', 'zpwa-h3', 'Notify me about'));
        const ul = el('div', 'zpwa-kinds');
        st.kinds.forEach((k) => { const row = el('label', 'zpwa-kind'), t = el('span', 'zpwa-kt'); t.append(txt('b', '', k.label), txt('span', '', k.hint));
          const cb = el('input'); cb.type = 'checkbox'; cb.checked = k.on; cb.setAttribute('role', 'switch');
          cb.onchange = async () => { cb.disabled = true; try { st = await api('/api/notifications/prefs', {kinds: {[k.kind]: cb.checked}, endpoint: sub ? sub.endpoint : ''}); msg(cb.checked ? 'Turned on: ' + k.label : 'Turned off: ' + k.label); } catch (e) { cb.checked = !cb.checked; msg(e.message, true); } cb.disabled = false; };
          row.append(t, cb, el('span', 'zpwa-sw')); ul.appendChild(row); });
        b.appendChild(ul);
      }
      const acts = el('div', 'zpwa-acts');
      if (on) {
        const t = btn('Send a test notification', 'zpwa-primary', 'bell');
        t.onclick = async () => { t.disabled = true; msg('Sending…'); try { const r = await api('/api/notifications/test', {admin: location.pathname === '/admin'}); msg(r.sent ? 'Sent. It should appear in a few seconds.' : 'The notification service did not accept it. Turn notifications off and on again.', !r.sent); } catch (e) { msg(e.message, true); } t.disabled = false; };
        const off = btn('Turn off on this device', 'zpwa-ghost');
        off.onclick = async () => { off.disabled = true; try { const ep = sub.endpoint; await sub.unsubscribe().catch(() => {}); st = await api('/api/push/unsubscribe', {endpoint: ep}); sub = null; store.set('zp.push.user', null); paint(); msg('Notifications are off for this device.'); } catch (e) { msg(e.message, true); off.disabled = false; } };
        acts.append(t, off);
      } else if (!denied) {
        const go = btn('Turn on notifications', 'zpwa-primary', 'bell');
        go.onclick = async () => { go.disabled = true; msg('');
          try { const p = await Notification.requestPermission(); if (p !== 'granted') { paint(); msg(p === 'denied' ? 'Notifications were blocked.' : 'Notifications were not allowed.', true); return; }
            st = await subscribe(st); sub = await currentSub(); paint(); msg('Notifications are on for this device.'); }
          catch (e) { msg(e.message || 'Could not turn notifications on.', true); go.disabled = false; } };
        acts.appendChild(go);
      }
      b.append(acts, say);
    };
    paint();
  }
  // signed in again on a device that had notifications on (signing out stops them): sign the device up again quietly
  async function relink() {
    if (!pushOk || !W.ZPWA_USER || Notification.permission !== 'granted' || store.get('zp.push.user') !== W.ZPWA_USER) return;
    const sub = await currentSub(); if (!sub) return;
    const st = await api('/api/notifications/state', {endpoint: sub.endpoint}).catch(() => null);
    if (st && st.ready && !st.device) await api('/api/push/subscribe', {subscription: sub.toJSON()}).catch(() => {});
  }

  D.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-pwa-install],[data-pwa-notify]'); if (!t) return;
    e.preventDefault(); t.hasAttribute('data-pwa-install') ? install() : notifySheet();
  });
  const start = () => { sync(); if (D.querySelector('[data-pwa-install]')) { setTimeout(banner, 2500); setTimeout(relink, 3000); } };
  D.readyState === 'loading' ? D.addEventListener('DOMContentLoaded', start) : start();
  W.ZPWA = {install, notifications: notifySheet, canInstall, standalone};
})();
