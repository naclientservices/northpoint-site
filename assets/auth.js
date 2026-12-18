// Northpoint v2 — auth layer.
//
// LOCAL (the Lenovo / Mac server): a stand-in session, no real security; the machine is the boundary.
// HOSTED (northpoint.nacsi.co): Supabase Auth with Google sign-in (Internal OAuth app, NACS Workspace only).
//   Access is enforced in the database (RLS + public.members allowlist), never by this file.
//   Data calls the pages already make (/data/local/*.json, /api/*) are answered from Supabase instead of the server.

const NP_AUTH = {
  allowedDomain: 'naclientservices.com',
  sessionKey: 'np-sample-session',
  supabaseUrl: 'https://oognsqbevylkixhxvwuu.supabase.co',
  supabaseKey: 'sb_publishable_W-w5TzPVFa-50CP-aMWrNg_pOsxNBPe',   // publishable: safe in the browser
  sbStorageKey: 'sb-oognsqbevylkixhxvwuu-auth-token',
};
// Hosted = served over https from a real domain, or forced for testing with localStorage np-hosted=1
const NP_HOSTED = (location.protocol === 'https:' && !/^(localhost|127\.|10\.|192\.168\.)/.test(location.hostname))
  || localStorage.getItem('np-hosted') === '1';

// ── Supabase client (hosted only, loaded on demand) ──
let _npSb = null;
function npSb() {
  return _npSb || (_npSb = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/assets/vendor/supabase-2.120.0.js';
    s.onload = () => resolve(window.supabase.createClient(NP_AUTH.supabaseUrl, NP_AUTH.supabaseKey,
      { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: NP_AUTH.sbStorageKey } }));
    s.onerror = () => reject(new Error("Couldn't load sign-in. Check your connection."));
    document.head.appendChild(s);
  }));
}
// Resolves once any sign-in redirect has been processed. Local: at once.
async function npAuthReady() {
  if (!NP_HOSTED) return npSession();
  const sb = await npSb();
  const { data } = await sb.auth.getSession();
  return data.session;
}

function npSession() {
  if (NP_HOSTED) { try { return JSON.parse(localStorage.getItem(NP_AUTH.sbStorageKey) || 'null'); } catch { return null; } }
  try { return JSON.parse(localStorage.getItem(NP_AUTH.sessionKey) || 'null'); } catch { return null; }
}

// Call at the top of every signed-in page.
function npRequireAuth() {
  if (!npSession()) {
    const next = encodeURIComponent(location.pathname + location.search);
    location.replace('/?next=' + next);
  }
  if (NP_HOSTED) npSb();   // start loading now; data calls wait on it
}

const npSafeNext = () => { const n = new URLSearchParams(location.search).get('next'); return n && n.startsWith('/') && !n.startsWith('//') ? n : '/dashboard/'; };

async function npSignIn() {
  if (!NP_HOSTED) {
    const u = NP_CONFIG.user;
    localStorage.setItem(NP_AUTH.sessionKey, JSON.stringify({ name: u.fullName, at: Date.now(), sample: true }));
    location.href = npSafeNext();
    return;
  }
  const sb = await npSb();
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: {
    redirectTo: location.origin + '/?next=' + encodeURIComponent(npSafeNext()),
    // No hd filter: facility staff sign in with their facility domain. The Google app is Internal, so only NACS Workspace accounts get through.
    queryParams: { prompt: 'select_account' } } });
  if (error) throw error;
}

// Hosted: after Google sends you back, check you're on Northpoint's list.
async function npCheckMember() {
  if (!NP_HOSTED) return true;
  const sb = await npSb();
  const { data, error } = await sb.from('members').select('email').limit(1);
  return !error && data && data.length > 0;
}

async function npSignOut() {
  localStorage.removeItem(NP_AUTH.sessionKey);
  if (NP_HOSTED) { try { await (await npSb()).auth.signOut(); } catch {} localStorage.removeItem(NP_AUTH.sbStorageKey); }
  location.href = '/';
}

// ── Hosted data: answer the pages' server calls from Supabase ──
if (NP_HOSTED) {
  const API = { '/api/rounds': 'rounds', '/api/policy-tracker': 'policy-tracker', '/api/daa': 'daa-verify', '/api/software-added': 'software-added' };
  const EMPTY = { rounds: { schedule: {}, log: [] }, 'policy-tracker': { entries: {}, added: [] }, 'daa-verify': { verified: {} }, 'software-added': { items: [] } };
  const json = (body, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const cache = {};
  const read = name => cache[name] || (cache[name] = (async () => {
    const sb = await npSb();
    const { data, error } = await sb.from('datasets').select('data').eq('name', name).maybeSingle();
    if (error) throw error;
    return data ? data.data : undefined;
  })().catch(e => { delete cache[name]; throw e; }));
  const write = async (name, body) => {
    const sb = await npSb();
    const { error } = await sb.from('datasets').upsert({ name, data: body }, { onConflict: 'name' });
    if (error) throw error;
    cache[name] = Promise.resolve(body);
  };
  const _fetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const u = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (u.origin !== location.origin) return _fetch(input, init);
    const p = u.pathname, method = (init.method || 'GET').toUpperCase();
    let name = null, fallback = {};
    const dl = p.match(/^\/data\/local\/([a-z0-9_-]+)\.json$/i);
    const st = p.match(/^\/api\/store\/([a-z0-9-]+)$/);
    if (dl) { name = dl[1].toLowerCase(); fallback = undefined; }
    else if (st) name = 'store-' + st[1];
    else if (API[p]) { name = API[p]; fallback = EMPTY[name]; }
    else if (p === '/api/uptime') {
      try { const s = await read('uptime-snapshot'); return json(s && s.body ? s.body : { mode: 'off', monitors: [] }); }
      catch { return json({ mode: 'error', message: "Can't load network status right now.", monitors: [] }); }
    }
    else if (p === '/api/status') return json({ mode: 'mock' });
    else if (p === '/api/hardware') return json({ mode: 'off', devices: [] });
    else if (p.startsWith('/api/')) return json({ message: 'Not available on the hosted site yet' }, 404);
    if (!name) return _fetch(input, init);
    try {
      if (method === 'PUT' || method === 'POST') {
        const body = JSON.parse(init.body || '{}');
        if (API[p]) body.savedAt = new Date().toISOString();
        await write(name, body); return json({ ok: true });
      }
      if (init.cache === 'no-store') delete cache[name];   // a fresh read (Rounds merges before saving)
      const data = await read(name);
      if (data === undefined && fallback === undefined) return json({ message: 'Not found' }, 404);
      return method === 'HEAD' ? json(null, 204) : json(data === undefined ? fallback : data);
    } catch (e) {
      return json({ message: e.message || 'Supabase error' }, 503);
    }
  };
}
