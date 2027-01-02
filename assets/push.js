// Browser notifications for My tickets: a reply from IT pops up even when the window is closed.
// Turns on by itself only where the browser already allows northpoint.nacsi.co (Google Admin > Chrome > Notifications,
// IT Team OU for now). Everyone else sees nothing yet. The line in #push-line shows the state and a test button.
(function () {
  const ok = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const bytes = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); const b = atob(s + '='.repeat((4 - s.length % 4) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };

  async function npPush() {
    if (!ok() || typeof NP_HOSTED !== 'undefined' && !NP_HOSTED) return 'unsupported';
    if (Notification.permission !== 'granted') return Notification.permission;   // 'default' or 'denied': don't ask yet
    const sb = await npSb();
    const { data: key } = await sb.rpc('push_public_key');
    if (!key) return 'nokey';
    // Scoped to /my-tickets/ so an installed IT Help app owns the notifications (Windows shows "IT Help", not Chrome).
    // Drop the first test's registration at / (and its saved browser) so nobody gets two of each.
    for (const r of await navigator.serviceWorker.getRegistrations()) {
      if (new URL(r.scope).pathname === '/my-tickets/') continue;
      const old = await r.pushManager.getSubscription();
      if (old) { await sb.rpc('push_unsubscribe', { p_endpoint: old.endpoint }); await old.unsubscribe(); }
      await r.unregister();
    }
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/my-tickets/' });
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    const app = bytes(key);
    if (sub) { const cur = sub.options && sub.options.applicationServerKey && new Uint8Array(sub.options.applicationServerKey);
      if (cur && (cur.length !== app.length || cur.some((v, i) => v !== app[i]))) { await sub.unsubscribe(); sub = null; } }   // key changed
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: app });
    const j = sub.toJSON(), pc = new URLSearchParams(location.search).get('pc');
    const { error } = await sb.rpc('push_subscribe', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_pc: pc });
    return error ? 'error' : 'on';
  }
  window.npPush = npPush;

  async function line() {
    const el = document.getElementById('push-line'); if (!el) return;
    let st; try { st = await npPush(); } catch (e) { st = 'error'; console.warn('push:', e); }
    if (st !== 'on') return;   // test phase: only show where it works
    el.innerHTML = 'Notifications are on for this computer. <button type="button" id="push-test" style="background:none;border:0;padding:0;font:inherit;color:inherit;text-decoration:underline;cursor:pointer">Send a test</button>';
    el.hidden = false;
    document.getElementById('push-test').onclick = async ev => {
      const b = ev.target; b.disabled = true; b.textContent = 'Sending…';
      const { error } = await (await npSb()).rpc('push_test');
      b.textContent = error ? error.message : 'Sent. It should pop up in a few seconds.';
      setTimeout(() => { b.disabled = false; b.textContent = 'Send a test'; }, 8000);
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', line); else line();
})();
