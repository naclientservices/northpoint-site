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

// Who's signed in, from the Google sign-in. The rail, Rounds, visits and sign-offs record this name.
// Local (the stand-in session) keeps NP_CONFIG's default user.
if (NP_HOSTED) {
  try {
    const s = JSON.parse(localStorage.getItem(NP_AUTH.sbStorageKey) || 'null'), u = s && s.user;
    if (u && u.email) {
      const m = u.user_metadata || {}, full = String(m.full_name || m.name || u.email.split('@')[0]).trim();
      NP_CONFIG.user = { name: full.split(/\s+/)[0], fullName: full, role: '', initials: npInitials(full), email: String(u.email).toLowerCase() };
    }
  } catch {}
}
NP_CONFIG.user.role = (NP_ROLES[npRole()] || [, ''])[1];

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
  const known = npRole();
  if (known && !npPageOk()) return location.replace(npHome());
  if (!NP_HOSTED) return;
  npSb();   // start loading now; data calls wait on it
  npRefreshRole(known);
}
// Page access list (Settings > Page access) into this browser. -> { changed }
async function npLoadPages(sb) {
  try { const { data } = await sb.from('datasets').select('data').eq('name', 'page-access').maybeSingle();
    const v = JSON.stringify((data && data.data) || {}), was = localStorage.getItem('np-pages') || '{}';
    if (v !== was) localStorage.setItem('np-pages', v);
    return { changed: v !== was };
  } catch { return { changed: false }; }
}
// Hosted: read your role from the members list. A first visit, or a role change, redraws the page once.
async function npRefreshRole(known) {
  try {
    const sb = await npSb(), me = NP_CONFIG.user.email;
    if (!me) return;
    const [{ data, error }, locks] = await Promise.all([sb.from('members').select('role,metrics').eq('email', me).maybeSingle(), npLoadPages(sb)]);
    if (error) return;
    if (locks.changed && !npPageOk()) return location.replace(npHome());
    if (locks.changed) document.dispatchEvent(new Event('np-pages'));
    const role = data && NP_ROLES[data.role] ? data.role : '', mx = data && data.metrics ? '1' : '';
    if (role === known && mx === (localStorage.getItem('np-metrics') || '')) return;
    npSaveRole(data);
    if (!role) return location.replace('/');
    if (!npPageOk()) return location.replace(npHome());
    location.reload();
  } catch {}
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
  const { data: s } = await sb.auth.getSession(), me = String(s?.session?.user?.email || '').toLowerCase();
  const [{ data, error }] = await Promise.all([sb.from('members').select('role,metrics').eq('email', me).maybeSingle(), npLoadPages(sb)]);
  npSaveRole(error ? null : data);
  return !error && !!data;
}
function npSaveRole(m) {
  m && NP_ROLES[m.role] ? localStorage.setItem('np-role', m.role) : localStorage.removeItem('np-role');
  m && m.metrics ? localStorage.setItem('np-metrics', '1') : localStorage.removeItem('np-metrics');
}

async function npSignOut() {
  localStorage.removeItem(NP_AUTH.sessionKey); localStorage.removeItem('np-role'); localStorage.removeItem('np-metrics');
  if (NP_HOSTED) { try { await (await npSb()).auth.signOut(); } catch {} localStorage.removeItem(NP_AUTH.sbStorageKey); }
  location.href = '/';
}

// Week / Month on Network health: the same math the Lenovo server did (server.mjs uptimeHistory), from the relay's
// uptime-history (first-seen per monitor + every status change) and the live snapshot.
function npHistFrom(uh, live, daysQ) {
  const days = daysQ === '30' ? 30 : 7, now = Date.now(), evs = {};
  for (const e of uh.events || []) (evs[e.id] = evs[e.id] || []).push(e);
  for (const k in evs) evs[k].sort((a, b) => a.t - b.t);
  const spans = (id, ev, from, to) => {
    const p = (uh.mon || {})[id]; if (!p) return [];
    const lo = Math.max(from, p.first); if (lo >= to) return [];
    const before = (ev || []).filter(e => e.t <= lo), after = (ev || []).find(e => e.t > lo);
    let state = before.length ? before[before.length - 1].to : after ? after.from : p.status, t = lo; const out = [];
    for (const e of (ev || []).filter(e => e.t > lo && e.t < to)) { if (state === 'down') out.push([t, e.t]); state = e.to; t = e.t; }
    if (state === 'down') out.push([t, to]);
    return out;
  };
  const d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const starts = Array.from({ length: days }, (_, i) => { const d = new Date(d0); d.setDate(d.getDate() - (days - 1 - i)); return d.getTime(); });
  const ends = starts.map((x, i) => i < days - 1 ? starts[i + 1] : now), from = starts[0];
  const isGroup = m => m.type ? m.type === 'group' : String(m.name).trim() === String(m.group).trim();
  const sites = {}, devices = [], outages = [];
  for (const m of live.monitors || []) {
    if (isGroup(m)) continue;
    const p = (uh.mon || {})[m.id]; if (!p) continue;
    const key = m.facility || 'g:' + m.group, row = sites[key] = sites[key] || starts.map(() => ({ cov: 0, down: 0 }));
    let cov = 0, down = 0;
    starts.forEach((x, i) => {
      const lo = Math.max(x, p.first), hi = ends[i]; if (hi <= lo) return;
      const dn = spans(m.id, evs[m.id], lo, hi).reduce((a, [q, r]) => a + (r - q), 0);
      row[i].cov += hi - lo; row[i].down += dn; cov += hi - lo; down += dn;
    });
    const drops = (evs[m.id] || []).filter(e => e.t >= from && e.to === 'down').length;
    if (cov > 0 && (drops || down)) devices.push({ id: m.id, name: m.name, facility: m.facility, group: m.group, status: m.status, drops, down, up: 1 - down / cov });
    for (const [q, r] of spans(m.id, evs[m.id], from, now))
      outages.push({ id: m.id, name: m.name, facility: m.facility, group: m.group, start: q, end: r >= now - 1000 && m.status === 'down' ? null : r, ms: r - q });
  }
  const out = {};
  for (const k in sites) out[k] = sites[k].map(c => c.cov ? { up: 1 - c.down / c.cov, cov: c.cov } : null);
  devices.sort((a, b) => b.drops - a.drops || a.up - b.up); outages.sort((a, b) => b.start - a.start);
  return { mode: 'live', days, starts, historySince: uh.started, sites: out, devices: devices.slice(0, 80), outages: outages.slice(0, 200) };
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
    else if (p === '/api/uptime/history') {
      try { const [uh, snap] = await Promise.all([read('uptime-history'), read('uptime-snapshot')]);
        return json(uh && snap && snap.body ? npHistFrom(uh, snap.body, u.searchParams.get('days')) : { mode: 'off' }); }
      catch { return json({ mode: 'error', message: "Can't load network history right now." }); }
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
