// Northpoint v2 — shared shell: rail (nav, theme, alerts, profile), page header, data, tables.
// Data source is swappable: 'sample' reads /data/sample/*.json.
// Real data (company Supabase) gets wired on the Lenovo. Never commit real data.

const NP_CONFIG = {
  source: 'sample',           // 'sample' | 'supabase'
  supabaseUrl: '',            // company project, set on the Lenovo
  supabaseKey: '',            // publishable key only
  ticketEndpoint: '',         // server-side FreeScout proxy, set on the Lenovo
  user: { name: 'Anthony', fullName: 'Anthony Trujillo', role: 'Owner', initials: 'AT' },
};

// ── Roles: owner > admin > member, plus a per-person metrics switch ──
// The database holds the same lines on the data (private.dataset_rules); this file only decides what's shown.
const NP_ROLES = { owner: [3, 'Owner'], admin: [2, 'Admin'], member: [1, 'Member'] };
const NP_OWNER = 3, NP_ADMIN = 2;
// Pages by path: the lowest rank that opens them ('metrics' = anyone who sees metrics). Not listed = every role.
const NP_ACCESS = [['/settings/', 3], ['/lab/', 3], ['/plan/', 3], ['/ops/network/', 1], ['/ops/security/', 2], ['/ops/', 3], ['/policies/workbench/', 3],
  ['/hardware/', 3], ['/network/', 3], ['/phones/', 3], ['/team/', 3], ['/helpdesk/metrics', 'metrics'], ['/helpdesk/found', 'metrics'], ['/helpdesk/bots', 2], ['/software/', 2]];
// Hosted: saved at sign-in, refreshed on every page. Local: owner, or np-role-test / np-metrics-test to preview.
const npHostedNow = () => typeof NP_HOSTED !== 'undefined' && NP_HOSTED;
function npRole() {
  const h = npHostedNow(), r = localStorage.getItem(h ? 'np-role' : 'np-role-test') || (h ? '' : 'owner');
  return NP_ROLES[r] ? r : '';
}
const npRank = () => (NP_ROLES[npRole()] || [0])[0];
const npCan = min => min === 'metrics' ? npMetrics() : npRank() >= min;
const npMetrics = () => npRank() >= NP_ADMIN || localStorage.getItem(npHostedNow() ? 'np-metrics' : 'np-metrics-test') === '1';
const npPathMin = (p = location.pathname) => { const r = NP_ACCESS.find(([pre]) => p.startsWith(pre)); return r ? r[1] : 1; };
// Modules as this role sees them: IT Operations is the owner's; everyone else gets its Network health page.
const npModulesFor = () => NP_MODULES.filter(m => !m.hidden).map(m => m.id === 'ops' && !npCan(NP_OWNER)
  ? { ...m, href: '/ops/network/', label: 'Network health', desc: 'Uptime Kuma, by facility.' } : m).filter(m => npCan(npPathMin(m.href)));

const I = {
  facilities: '<path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  tickets:    '<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>',
  software:   '<rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>',
  hardware:   '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/>',
  network:    '<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/>',
  phones:     '<path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0122 16.92z"/>',
  policies:   '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  roles:      '<path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/>',
  map:        '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/>',
  rounds:     '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><polyline points="9 16 11 18 15 14"/>',
  ops:        '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  helpdesk:   '<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/><line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="13" x2="13" y2="13"/>',
  work:       '<line x1="9" y1="6" x2="20" y2="6"/><line x1="9" y1="12" x2="20" y2="12"/><line x1="9" y1="18" x2="20" y2="18"/><polyline points="3 6 4.5 7.5 7 5"/><polyline points="3 12 4.5 13.5 7 11"/><circle cx="5" cy="18" r="1.5"/>',
  plan:       '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
  basics:     '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  team:       '<path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/>',
  badge:      '<rect x="4" y="6" width="16" height="15" rx="2"/><path d="M9 6V3h6v3"/><circle cx="12" cy="12" r="2.5"/><path d="M8 18c.8-1.6 2.3-2.5 4-2.5s3.2.9 4 2.5"/>',
  offboarding: '<rect x="4" y="6" width="16" height="15" rx="2"/><path d="M9 6V3h6v3"/><circle cx="12" cy="12" r="2.5"/><path d="M8 18c.8-1.6 2.3-2.5 4-2.5s3.2.9 4 2.5"/>',
  orders:     '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5"/><line x1="12" y1="13" x2="12" y2="21"/><path d="M7.5 5.5l9 5"/>',
  security:   '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/><line x1="12" y1="15" x2="12" y2="17"/>',
  hub:        '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
};
const NP_COMPASS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 5l2.5 7L12 19l-2.5-7z" fill="currentColor" stroke="none"/></svg>';

// The whiteboard, in order. status: built | building | planned. hidden: off the rail and dashboard for now (page still works by URL)
const NP_MODULES = [
  { id: 'rounds',     label: 'Rounds',                   href: '/rounds/',     emoji: '🗓️', tint: 'rgba(14,165,233,0.15)', status: 'built',    desc: 'Your check-in rhythm: who to call today, what to cover, and how it went.' },
  { id: 'helpdesk',   label: 'Tickets',                  href: '/helpdesk/',   emoji: '🎫', tint: 'rgba(229,70,107,0.15)', status: 'built',    ctx: 'IT', desc: 'Helpdesk tickets from FreeScout, live: status, assignee, notes and replies.' },
  { id: 'orders',     label: 'Orders',                   href: '/orders/',     emoji: '📦', tint: 'rgba(176,138,90,0.16)', status: 'built',    ctx: 'IT', desc: 'Equipment from request to delivered: approval, shipping, setup.' },
  { id: 'offboarding', label: 'Offboarding',            href: '/offboarding/', emoji: '🪪', tint: 'rgba(190,24,93,0.12)', status: 'built', ctx: 'IT', desc: 'When someone leaves: their access removed, checked off, and a receipt back to whoever asked.' },
  { id: 'work',       label: 'Open Work',                href: '/work/',       emoji: '📋', tint: 'rgba(139,92,246,0.15)', status: 'built',    ctx: 'IT', desc: 'Every open project, change and ticket: status, next step, owner, due date.' },
  { id: 'plan',       label: '2027 Plan',                href: '/plan/',       emoji: '🧭', tint: 'rgba(99,102,241,0.15)', status: 'built',    ctx: 'IT', desc: 'Three projects and eight areas: status, value, OKRs and KPIs at a glance.' },
  { id: 'ops',        label: 'IT Operations',            href: '/ops/',        emoji: '📈', tint: 'rgba(235,104,52,0.15)', status: 'built',    desc: 'Where IT\'s time goes, the four types of work, and the technical debt we carry.' },
  { id: 'security',   label: 'Security',                 href: '/ops/security/', emoji: '🔐', tint: 'rgba(220,38,38,0.12)', status: 'built',   ctx: 'IT', desc: 'Security alerts from TPx and Google.' },
  { id: 'basics',     label: 'IT Basics',                href: '/basics/',     emoji: '🎯', tint: 'rgba(37,99,235,0.15)',  status: 'built',    desc: 'Eight fundamentals, scored out of 5, each tied to the work that moves it.' },
  { id: 'facilities', label: 'Facilities',               href: '/facilities/', emoji: '🏥', tint: 'rgba(45,95,180,0.15)', status: 'built',    desc: 'Every facility on one page: last visit, nearest IT, open tickets, leadership, assets.' },
  { id: 'software',   label: 'Software Assets',          href: '/software/',   emoji: '🧩', tint: 'rgba(20,184,166,0.15)', status: 'built',    ctx: 'Company-wide', desc: 'What we run, who owns it, what it costs, where the data lives.' },
  { id: 'hardware', hidden: true,   label: 'Hardware',                 href: '/hardware/',   emoji: '🖥️', tint: 'rgba(59,130,246,0.15)', status: 'building', desc: 'Devices by facility, synced from NinjaOne and Apple Business Manager.' },
  { id: 'network', hidden: true,    label: 'VMs & IP Index',           href: '/network/',    emoji: '🛰️', tint: 'rgba(6,182,212,0.15)',  status: 'built',    ctx: 'Company-wide', desc: 'Virtual machines, hosts, and address space.' },
  { id: 'phones', hidden: true,     label: 'Phones',                   href: '/phones/',     emoji: '📞', tint: 'rgba(236,72,153,0.15)', status: 'built',    desc: 'Main lines, fax, carriers, and extensions by facility.' },
  { id: 'policies',   label: 'Policies',                 href: '/policies/',   emoji: '🛡️', tint: 'rgba(234,179,8,0.15)',  status: 'built',    ctx: 'Company-wide', desc: 'IT policies in plain language.' },
  { id: 'team', hidden: true,       label: 'IT Team',                  href: '/team/',       emoji: '🧑‍💻', tint: 'rgba(20,184,166,0.15)', status: 'built',    ctx: 'IT team', desc: 'Who is on deck.' },
  { id: 'roles',      label: 'Roles & Responsibilities', href: '/roles/',      emoji: '👥', tint: 'rgba(245,158,11,0.15)', status: 'built',    ctx: 'IT team', desc: 'Who owns each area of IT, and who backs them up.' },
  { id: 'map',        label: 'Facility Map',             href: '/map/',        emoji: '🗺️', tint: 'rgba(16,185,129,0.15)', status: 'built',    desc: 'Every facility, and the service center.' },
];

// ── Data ──
// Uses data/local/ (git-ignored, this machine only) when present, else sample data.
let _npSourceP = null;
function npSource() {
  return _npSourceP || (_npSourceP = fetch('/data/local/facilities.json', { method: 'HEAD', cache: 'no-store' })
    .then(r => (r.ok ? 'local' : 'sample')).catch(() => 'sample'));
}
const _npCache = {};
async function npData(name) {
  if (_npCache[name]) return _npCache[name];
  if (name === 'hardware') {   // live from NinjaOne when connected
    try { const j = await (await fetch('/api/hardware', { cache: 'no-store' })).json();
      if (j.mode === 'live') return (_npCache[name] = j.devices); } catch {}
  }
  if (name === 'tickets' && typeof NP_HOSTED !== 'undefined' && NP_HOSTED) {   // live FreeScout mirror (relay on dc-mon-01)
    try {
      const { data, error } = await (await npSb()).from('tickets').select('id,number,subject,customer_name,customer_email,status,location,created_at')
        .in('status', ['active', 'pending']).order('created_at', { ascending: false }).limit(2000);
      if (error) throw error;
      // Location "08 - Fireside ... - AT" -> facility id "8"; tickets with no location have no facility
      return (_npCache[name] = data.map(t => { const m = String(t.location || '').match(/^\s*(\d+)/);
        return { id: '#' + t.number, ticket_id: t.id, facility_id: m ? String(+m[1]) : null, subject: t.subject, requester: t.customer_name || t.customer_email,
          status: t.status === 'pending' ? 'pending' : 'open', opened: t.created_at }; }));
    } catch { return (_npCache[name] = []); }
  }
  const src = await npSource();
  const res = await fetch(`/data/${src}/${name}.json`, { cache: 'no-store' });
  if (!res.ok) return (_npCache[name] = []);   // dataset not provided yet
  return (_npCache[name] = await res.json());
}

// ── Helpers ──
const npEsc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const npSvg = (k, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ${extra}>${I[k]}</svg>`;
function npDaysAgo(iso) {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso.length === 10 ? iso + 'T00:00:00' : iso)) / 86400000);
}
function npAgo(iso) {
  if (!iso) return '—';
  const d = npDaysAgo(iso);
  return d === 0 ? 'today' : d === 1 ? 'yesterday' : d < 0 ? `in ${-d}d` : `${d}d ago`;
}
// The signed-in person as the IT team list names them (Google may say "Rogich" where the team list says "Rogi")
const npMeName = (staff = []) => { const u = NP_CONFIG.user, w = s => String(s || '').trim().toLowerCase().split(/\s+/);
  const me = w(u.fullName), hit = (staff || []).find(p => { const n = w(p.name); return n[n.length - 1] === me[me.length - 1] && (n[0] || '')[0] === (me[0] || '')[0]; });
  return hit ? hit.name : u.fullName; };
const npInitials = n => String(n || '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
function npGreeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

// ── Theme (apply before paint) ──
(function () {
  const t = localStorage.getItem('np-theme') ||
    (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  if (t === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
}());

// ── Shell: one navigation. The rail holds nav, theme, alerts and profile.
// The top of the page is a slim strip (fire banner, breadcrumbs, status) and a per-page header.
const NP_ICON_MOON = '<path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>';
const NP_ICON_SUN = '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>';
const NP_ICON_BELL = '<path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/>';

function npShell(activeId) {
  if (activeId) document.body.classList.add('mod-' + activeId);
  const u = NP_CONFIG.user;
  const mod = NP_MODULES.find(m => m.id === activeId);

  const mount = document.getElementById('rail-mount');
  mount.innerHTML = `
  <aside class="rail" id="np-rail">
    <button class="rail-toggle" id="rail-toggle-btn" title="Pin open" aria-label="Pin the menu open">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
    </button>
    <div class="rail-logo-row">
      <a href="/dashboard/" class="rail-logo" aria-label="Northpoint home">${NP_COMPASS}</a>
      <span class="rail-logo-label">Northpoint</span>
      <button type="button" class="rail-menu-btn" id="rail-menu-btn" aria-label="Menu" aria-expanded="false" aria-controls="np-rail-nav">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>
      </button>
    </div>
    <nav class="rail-nav" id="np-rail-nav" aria-label="Main">
      <a href="/dashboard/" class="rail-item ${!activeId ? 'active' : ''}"${!activeId ? ' aria-current="page"' : ''}>${npSvg('hub')}<span class="rail-item-label">Overview</span></a>
      ${npModulesFor().map(m => `
      <a href="${m.href}" class="rail-item ${m.id === activeId ? 'active' : ''}"${m.id === activeId ? ' aria-current="page"' : ''}>${npSvg(m.id)}<span class="rail-item-label">${m.label}</span></a>`).join('')}
    </nav>
    <div class="rail-foot">
      <button type="button" class="rail-item rail-btn" id="np-theme" aria-label="Toggle theme">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" id="np-theme-icon"></svg><span class="rail-item-label" id="np-theme-label">Theme</span>
      </button>
      <button type="button" class="rail-item rail-btn" id="np-bell" aria-label="Alerts" aria-haspopup="true" aria-expanded="false">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${NP_ICON_BELL}</svg><span class="rail-badge" id="np-bell-count" hidden></span><span class="rail-item-label">Alerts</span>
      </button>
      <button type="button" class="rail-item rail-btn rail-me" id="np-me" aria-label="Profile" aria-haspopup="true" aria-expanded="false">
        <span class="rail-me-av">${npEsc(u.initials)}</span>
        <span class="rail-item-label rail-me-txt"><b>${npEsc(u.fullName)}</b><small>${npEsc(u.role)}</small></span>
      </button>
    </div>
  </aside>`;

  // Menus live outside the rail (it clips), positioned next to their button
  const menuHost = document.createElement('div');
  menuHost.innerHTML = `
    <div class="tb-menu rail-menu" id="np-alerts" role="dialog" aria-label="Alerts">
      <div class="tb-menu-hd">Alerts</div>
      <div id="np-alert-list"><div class="tb-empty">Loading…</div></div>
    </div>
    <div class="tb-menu rail-menu" id="np-profile" role="menu" aria-label="Profile">
      <div class="tb-me">
        <div class="tb-me-avatar">${npEsc(u.initials)}</div>
        <div><div class="tb-me-name">${npEsc(u.fullName)}</div><div class="tb-me-role">${npEsc(u.role)}</div></div>
      </div>
      <a class="tb-item" href="/roles/" role="menuitem">My responsibilities</a>
      <div class="tb-sep"></div>
      ${npCan(NP_OWNER) ? '<a class="tb-item" href="/settings/" role="menuitem">Settings</a><a class="tb-item" href="/lab/" role="menuitem">Lab</a>' : ''}
      <button type="button" class="tb-item tb-signout" role="menuitem" onclick="npSignOut()">Sign out</button>
    </div>`;
  document.querySelectorAll('[data-min]').forEach(el => { if (!npCan(isNaN(+el.dataset.min) ? el.dataset.min : +el.dataset.min)) el.remove(); });
  while (menuHost.firstElementChild) document.body.appendChild(menuHost.firstElementChild);

  const rail = document.getElementById('np-rail');
  const toggleBtn = document.getElementById('rail-toggle-btn');
  const mobile = () => matchMedia('(max-width: 640px)').matches;
  let pinned = localStorage.getItem('np-rail-pinned') === 'true';
  let hoverTimer;
  const anyMenu = () => !!document.querySelector('.rail-menu.open');
  const openRail = () => { if (!mobile()) rail.classList.add('is-open'); };
  const closeRail = () => { if (!pinned && !anyMenu() && !rail.matches(':hover')) rail.classList.remove('is-open'); };
  if (pinned) openRail();
  rail.addEventListener('mouseenter', () => { clearTimeout(hoverTimer); openRail(); });
  rail.addEventListener('mouseleave', () => { hoverTimer = setTimeout(closeRail, 120); });
  rail.addEventListener('focusin', openRail);
  rail.addEventListener('focusout', e => { if (!rail.contains(e.relatedTarget)) hoverTimer = setTimeout(closeRail, 120); });
  toggleBtn.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation();
    pinned = !pinned;
    localStorage.setItem('np-rail-pinned', pinned);
    pinned ? openRail() : rail.classList.remove('is-open');
  });
  // Phone: the rail is a top bar; the menu button opens the nav
  const menuBtn = document.getElementById('rail-menu-btn');
  menuBtn.addEventListener('click', e => {
    e.stopPropagation();
    const open = rail.classList.toggle('m-open');
    menuBtn.setAttribute('aria-expanded', open);
  });

  // Strip + page header
  const top = document.querySelector('.topbar');
  top.innerHTML = `
    <div class="np-strip">
      <nav class="np-crumbs" aria-label="Breadcrumb"><a href="/dashboard/" class="np-home">Northpoint</a><span id="np-crumbs"></span></nav>
      <div class="topbar-status" id="np-sys"><span class="status-dot"></span><span>Status</span></div>
    </div>
    <div class="np-pagehead" id="np-pagehead" hidden>
      <div class="np-ph-text" id="np-ph-text"></div>
      <div class="np-ph-tools" id="np-ph-tools"></div>
    </div>`;
  if (mod) npCrumbs([{ label: mod.label }]);

  // Menus
  const menus = [['np-bell', 'np-alerts'], ['np-me', 'np-profile']];
  const place = (btn, menu) => {
    const b = btn.getBoundingClientRect();
    if (mobile()) {
      Object.assign(menu.style, { top: (rail.getBoundingClientRect().bottom + 8) + 'px', right: '8px', left: 'auto', bottom: 'auto' });
    } else {
      // The rail may still be widening; place against its open width
      const w = rail.classList.contains('is-open') ? parseFloat(getComputedStyle(rail).getPropertyValue('--rail-expanded')) || 220 : rail.offsetWidth;
      Object.assign(menu.style, { left: (w + 10) + 'px', bottom: Math.max(8, innerHeight - b.bottom) + 'px', top: 'auto', right: 'auto' });
    }
  };
  const closeMenus = () => {
    menus.forEach(([b, m]) => { document.getElementById(m).classList.remove('open'); document.getElementById(b).setAttribute('aria-expanded', 'false'); });
    setTimeout(closeRail, 120);
  };
  menus.forEach(([btn, menu]) => {
    const b = document.getElementById(btn), m = document.getElementById(menu);
    b.addEventListener('click', e => {
      e.stopPropagation();
      const was = m.classList.contains('open');
      menus.forEach(([ob, om]) => { document.getElementById(om).classList.remove('open'); document.getElementById(ob).setAttribute('aria-expanded', 'false'); });
      if (!was) { openRail(); place(b, m); m.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
      else closeRail();
    });
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('.tb-menu') && anyMenu()) closeMenus();
    if (!e.target.closest('.rail') && rail.classList.contains('m-open')) { rail.classList.remove('m-open'); menuBtn.setAttribute('aria-expanded', 'false'); }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const open = menus.find(([, m]) => document.getElementById(m).classList.contains('open'));
    if (open) { closeMenus(); document.getElementById(open[0]).focus(); }
    rail.classList.remove('m-open'); menuBtn.setAttribute('aria-expanded', 'false');
  });
  addEventListener('resize', () => menus.forEach(([b, m]) => { const mm = document.getElementById(m); if (mm.classList.contains('open')) place(document.getElementById(b), mm); }));

  npLoadAlerts();
  npFireBanner();
  npUptimeLive(up => {
    const el = document.getElementById('np-sys'); if (!el) return;
    const down = (up.monitors || []).filter(m => m.status === 'down').length;
    el.classList.toggle('bad', down > 0);
    el.classList.toggle('off', up.mode !== 'live');
    el.querySelector('span:last-child').textContent = up.mode !== 'live' ? 'Monitoring not connected'
      : down ? `${down} monitor${down === 1 ? '' : 's'} down` : 'All systems operational';
  });

  // Theme
  const sync = () => {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.getElementById('np-theme-icon').innerHTML = dark ? NP_ICON_MOON : NP_ICON_SUN;
    document.getElementById('np-theme-label').textContent = dark ? 'Dark theme' : 'Light theme';
  };
  document.getElementById('np-theme').onclick = () => {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (dark) document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', 'dark');
    localStorage.setItem('np-theme', dark ? 'light' : 'dark');
    sync();
  };
  sync();

  npSource().then(src => {
    if (src !== 'sample') return;
    const b = document.createElement('div');
    b.className = 'sample-banner animate-1';
    b.textContent = 'Sample data. Live data connects on the company side.';
    document.querySelector('.content').prepend(b);
  });
}

// Page header: eyebrow (context · date), serif title, short line, and a slot for page toggles.
// Renders into the shell's header and returns '' (pages still assign it to #head).
function npHead({ title, desc, eyebrow, toggles } = {}) {
  const el = document.getElementById('np-pagehead'); if (!el) return '';
  const mod = NP_MODULES.find(m => document.body.classList.contains('mod-' + m.id));
  const ctx = eyebrow !== undefined ? eyebrow : (mod && mod.ctx) || 'All facilities';
  const date = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  document.getElementById('np-ph-text').innerHTML = `
    <div class="np-eyebrow">${ctx ? `<span>${npEsc(ctx)}</span><i>·</i>` : ''}${npEsc(date)}</div>
    <h1>${npEsc(title)}</h1>${desc ? `<p>${npEsc(desc)}</p>` : ''}`;
  el.hidden = false;
  (toggles || []).forEach(npHeaderToggle);
  return '';
}

// Segmented toggle in the page header. Call again with the same id to redraw; { id, remove: true } removes it.
// npHeaderToggle({ id, label, options: ['A', 'B'] | [{ value, label }], value, store: 'localStorage-key', note, onChange })
function npHeaderToggle(t) {
  const host = document.getElementById('np-ph-tools'); if (!host || !t || !t.id) return null;
  let el = host.querySelector(`[data-tg="${t.id}"]`);
  if (t.remove) { if (el) el.remove(); return null; }
  const opts = (t.options || []).map(o => typeof o === 'string' ? { value: o, label: o } : o);
  if (!opts.length) return null;
  let value = t.value;
  if (t.store) { try { const s = localStorage.getItem(t.store); if (s != null) value = s; } catch {} }
  if (!opts.some(o => o.value === value)) value = opts[0].value;
  if (!el) {
    el = document.createElement('div');
    el.className = 'np-tg'; el.dataset.tg = t.id;
    host.appendChild(el);
    document.getElementById('np-pagehead').hidden = false;
  }
  const draw = () => {
    el.innerHTML = (t.note ? `<span class="np-tg-note">${npEsc(t.note)}</span>` : '') +
      `<div class="np-seg" role="group" aria-label="${npEsc(t.label || t.id)}">${opts.map(o =>
        `<button type="button" data-v="${npEsc(o.value)}" class="${o.value === value ? 'on' : ''}" aria-pressed="${o.value === value}">${npEsc(o.label)}</button>`).join('')}</div>`;
    el.querySelectorAll('button[data-v]').forEach(b => b.onclick = () => {
      if (b.dataset.v === value) return;
      value = b.dataset.v;
      if (t.store) { try { localStorage.setItem(t.store, value); } catch {} }
      draw();
      if (t.onChange) t.onChange(value);
      const nb = el.querySelector(`button[data-v="${CSS.escape(value)}"]`); if (nb) nb.focus();
    });
  };
  draw();
  return { get value() { return value; } };
}
const npSection = t => `<div class="v2-section animate-3"><span>${npEsc(t)}</span><i></i></div>`;

// Sortable, searchable table. columns: [{key, label, render?}]
function npTable(el, rows, columns, { search = true } = {}) {
  let sortKey = null, asc = true, q = '';
  el.classList.add('animate-2');
  el.innerHTML = (search ? `<div class="toolbar"><input type="search" placeholder="Search…"></div>` : '') +
    `<div class="table-wrap"><table><thead><tr>${columns.map(c =>
      `<th data-k="${c.key}">${npEsc(c.label)}</th>`).join('')}</tr></thead><tbody></tbody></table></div>`;
  const tbody = el.querySelector('tbody');
  const draw = () => {
    let r = rows.filter(row => !q || JSON.stringify(row).toLowerCase().includes(q));
    if (sortKey) r = [...r].sort((a, b) =>
      String(a[sortKey] ?? '').localeCompare(String(b[sortKey] ?? ''), undefined, { numeric: true }) * (asc ? 1 : -1));
    tbody.innerHTML = r.length ? r.map(row => `<tr>${columns.map((c, i) =>
      `<td class="${i === 0 ? 'first' : ''}">${c.render ? c.render(row) : npEsc(row[c.key])}</td>`).join('')}</tr>`).join('')
      : `<tr><td class="empty" colspan="${columns.length}">Nothing here.</td></tr>`;
  };
  el.querySelectorAll('th').forEach(th => th.onclick = () => {
    asc = sortKey === th.dataset.k ? !asc : true; sortKey = th.dataset.k; draw();
  });
  const input = el.querySelector('input');
  if (input) input.oninput = e => { q = e.target.value.toLowerCase(); draw(); };
  draw();
}

async function npFacilityName() {
  const f = await npData('facilities');
  const map = Object.fromEntries(f.map(x => [x.id, x.name]));
  return id => map[id] || id || '—';
}
async function npStaffName() {
  const s = await npData('it_staff');
  const map = Object.fromEntries(s.map(x => [x.id, x.name]));
  return id => map[id] || id || '—';
}

// Stable color per name, for avatars
const NP_PALETTE = ['#3b82f6', '#8b5cf6', '#14b8a6', '#f97316', '#ec4899', '#10b981', '#eab308', '#06b6d4'];
function npColor(name) {
  let h = 0;
  for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return NP_PALETTE[h % NP_PALETTE.length];
}

// ── Ticket types by owner: the Roles page says which FreeScout Request Types each area covers.
// The area's owner gets bell alerts for new unassigned tickets of those types. Change the owner there and the alerts follow.
const NP_TYPE_DEFAULTS = {
  'IT Service Desk': ['Password Reset', 'Account Management', 'Other'], 'User Onboarding & Offboarding': ['Add/Remove User'],
  'PointClickCare (PCC)': ['PCC Database Management'], 'GP / Dynamics 365': ['GP Account Inquiry'], 'End-User Hardware': ['Computer', 'Repair Request'],
  'Jamf / MaaS360 (MDM)': ['iPad'], 'Printers & Copiers': ['Printer Issues'], 'Fireside UCx': ['Phone Issues', 'Fax Issues'],
  'Network (SD-WAN, LAN, Wi-Fi)': ['Internet Issue'], 'VPN & Remote Access': ['Remote Access'], 'Hardware Procurement': ['Equipment Request'],
  'Software License Management': ['Software'], 'HIPAA Compliance Documentation': ['Record Request'],
};
// Business minutes between two times: Mon-Fri, 8:00-17:00 local (same rule as the ticket clocks)
// Business hours, set in Settings (helpdesk-settings.hours). Clocks, stars and alerts only count these.
let NP_HOURS = { start: 8, end: 17, days: [1, 2, 3, 4, 5] }, NP_HD = {};   // NP_HD: the whole helpdesk-settings row
const NP_RENEW_DAYS = 60;   // renewals this close count as "soon" everywhere
let _npHoursP;
function npHoursLoad() {
  return _npHoursP || (_npHoursP = (async () => {
    try { if (!NP_HOSTED) return NP_HOURS; const sb = await npSb();
      const { data } = await sb.from('datasets').select('data').eq('name', 'helpdesk-settings').maybeSingle();
      NP_HD = (data && data.data) || {}; const h = NP_HD.hours; if (h && h.end > h.start && Array.isArray(h.days) && h.days.length) NP_HOURS = h; } catch {}
    return NP_HOURS; })());
}
const npHoursText = (h = NP_HOURS) => { const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], t = x => (x % 12 || 12) + (x < 12 || x === 24 ? ' AM' : ' PM');
  const ds = [...h.days].sort(), run = ds.every((d, i) => !i || d === ds[i - 1] + 1);
  return `${run && ds.length > 2 ? D[ds[0]] + '–' + D[ds[ds.length - 1]] : ds.map(d => D[d]).join(', ')}, ${t(h.start)}–${t(h.end)}`; };
function npBizMin(a, b) {
  const s = new Date(a), e = new Date(b); if (!(e > s)) return 0;
  let ms = 0; const d = new Date(s); d.setHours(0, 0, 0, 0);
  for (; d < e; d.setDate(d.getDate() + 1)) { const w = d.getDay();
    if (!NP_HOURS.days.includes(w)) continue;
    const lo = Math.max(+new Date(d).setHours(NP_HOURS.start), +s), hi = Math.min(+new Date(d).setHours(NP_HOURS.end), +e); if (hi > lo) ms += hi - lo; }
  return ms / 60000;
}
function npRoleTypes(groups, edits, removed = new Set()) {
  return groups.flatMap(g => g.items.map(it => {
    const e = edits[g.group + '|' + it.name] || {}, v = f => { const x = e[f] !== undefined ? e[f] : it[f]; return npIsRemoved(removed, x) ? '—' : x; };
    return { key: g.group + '|' + it.name, name: it.name, owner: v('owner'), backup: v('backup'), types: e.types || it.types || NP_TYPE_DEFAULTS[it.name] || [] };
  }));
}

// ── Security alerts: open IT Alerts tickets from these senders (FreeScout workflow 42 leaves them open).
// They show on /ops/security/ and not on Bots. Same list in both places: add a sender here and in workflow 42.
const NP_SEC_SENDERS = ['msxsecurityreports@tpx.com', 'tpxcommunications@service-now.com', 'no-reply@accounts.google.com', 'google-workspace-alerts-noreply@google.com'];
const npIsSec = r => NP_SEC_SENDERS.includes(String(r.from_email || '').toLowerCase());
// -> { level: 'critical' | 'look' | 'routine', title, where, src }. Anything it doesn't recognize is 'look', never 'routine'.
function npSecRead(r) {
  const s = String(r.subject || '').replace(/\s+/g, ' ').trim(), from = String(r.from_email || '').toLowerCase();
  if (from === 'msxsecurityreports@tpx.com') {   // "critical ips alert attack:Name DEVICE(SERIAL)"
    const m = s.match(/^(critical|high|medium|low|info\w*)\s+(.*?alert)\s+(?:attack|msg|logdesc):(.*?)(?:\s+(\S+)\([^()]*\))?$/i);
    if (!m) return { level: /critical/i.test(s) ? 'critical' : 'look', title: s || '(no subject)', where: '', src: 'TPx' };
    const sev = m[1].toLowerCase();
    return { level: sev === 'critical' ? 'critical' : sev === 'high' ? 'look' : 'routine', title: /^ips/i.test(m[2]) ? m[3].replace(/\./g, ' ') : m[3], where: m[4] || '', src: 'TPx' };
  }
  if (from === 'tpxcommunications@service-now.com') {
    const level = /security|incident|malware|botnet|command.and.control|compromis|\bP[12]\b/i.test(s) ? 'critical'
      : /SD-WAN|link (down|up)|courtesy notification|maintenance/i.test(s) ? 'routine' : 'look';
    return { level, title: s.replace(/(\s*\|)+\s*/g, ' · ') || '(no subject)', where: '', src: 'TPx case' };
  }
  return { level: 'look', title: s || '(no subject)', where: '', src: 'Google' };
}

// Alerts: derived from the same data the pages use
async function npLoadAlerts() {
  try {
    await npHoursLoad();
    const [tix, sw, hw] = await Promise.all(['tickets', 'software', 'hardware'].map(npData));
    const alerts = [];
    const open = tix.filter(t => t.status === 'open').length;
    if (open) alerts.push({ tone: 'amber', text: `${open} open tickets waiting`, href: '/facilities/' });
    sw.filter(s => { if (!s.renewal) return false; const d = -npDaysAgo(s.renewal); return d >= 0 && d <= NP_RENEW_DAYS; })
      .forEach(s => alerts.push({ tone: 'teal', text: `${s.name} renews in ${-npDaysAgo(s.renewal)} days`, href: '/software/' }));
    const quiet = hw.filter(h => h.online === false || (h.last_seen && npDaysAgo(h.last_seen) >= 7)).length;
    // Poor customer reactions in the last 7 days go to the top: a chance to follow up
    try {
      if (typeof NP_HOSTED !== 'undefined' && NP_HOSTED) {
        const sb = await npSb();
        const { data } = await sb.from('ticket_ratings').select('number,face,score,phone,customer_email').lte('score', 2).gte('updated_at', new Date(Date.now() - 7 * 864e5).toISOString()).order('updated_at', { ascending: false }).limit(5);
        (data || []).reverse().forEach(r => alerts.unshift({ tone: 'red', text: `${r.face || ''} Follow-up opportunity on #${r.number}${r.phone ? ', left a number' : ''}`.trim(), href: `/helpdesk/?n=${r.number}` }));
        // Critical security alerts still open (admins and owner)
        if (npCan(NP_ADMIN)) {
          const { data: sec } = await sb.from('bot_tickets').select('from_email,subject').in('from_email', NP_SEC_SENDERS).limit(500);
          const crit = (sec || []).filter(r => npSecRead(r).level === 'critical').length;
          if (crit) alerts.unshift({ tone: 'red', text: `${crit} critical security alert${crit === 1 ? '' : 's'}`, href: '/ops/security/' });
        }
        // Offboarding steps I own (Settings > Offboarding checklist): people still waiting on my step
        try {
          const mineK = (await npOffChecks()).filter(c => c.owner && c.owner === String(NP_CONFIG.user.email || '').toLowerCase());
          if (mineK.length) {
            const { data: ob } = await sb.from('offboards').select('checks,facility,kind').eq('status', 'open').limit(500);
            const fac = await npData('facilities').catch(() => []);
            for (const c of mineK) {
              const wait = (ob || []).filter(r => (r.kind || 'off') !== 'on' && (r.checks || []).some(x => x.key === c.key && !x.done_at));
              if (!wait.length) continue;
              const where = [...new Set(wait.map(r => ((fac || []).find(f => String(f.id) === String(r.facility)) || {}).name).filter(Boolean))];
              alerts.push({ tone: 'amber', text: `${c.label}: ${wait.length} ${wait.length === 1 ? 'person' : 'people'} to ${c.verb === 'suspended' ? 'suspend' : c.verb === 'disabled' ? 'disable' : c.verb === 'collected' ? 'collect from' : 'remove'}${where.length ? ' · ' + where.slice(0, 2).join(', ') + (where.length > 2 ? ' +' + (where.length - 2) : '') : ''}`, href: '/offboarding/' });
            }
          }
        } catch {}
        // New unassigned tickets in my areas (by Request Type), from the Roles page owners
        const { data: ses } = await sb.auth.getSession();
        const meta = ses?.session?.user?.user_metadata || {}, first = String(meta.full_name || meta.name || '').split(/\s+/)[0];
        if (first) {
          const [groups, edits, removed] = await Promise.all([npData('roles'), npStoreGet('roles-edits'), npRemovedSet()]);
          const mine = [...new Set(npRoleTypes(groups, edits, removed).filter(r => r.owner === first).flatMap(r => r.types))];
          if (mine.length) {
            const list = `(${mine.map(x => '"' + x.replace(/"/g, '') + '"').join(',')})`;
            const { data: tk } = await sb.from('tickets').select('number,subject,req_type,ai_type').eq('status', 'active').is('assignee_id', null)
              .or(`req_type.in.${list},and(req_type.is.null,ai_type.in.${list})`).order('created_at', { ascending: false }).limit(20);
            (tk || []).slice(0, 3).forEach(t => alerts.push({ tone: 'amber', text: `${t.req_type || t.ai_type}: #${t.number} ${t.subject || ''}`.slice(0, 80), href: `/helpdesk/?n=${t.number}` }));
            if ((tk || []).length > 3) alerts.push({ tone: 'amber', text: `${tk.length - 3} more unassigned in your areas`, href: '/helpdesk/' });
          }
          // Backups step in when a ticket in their area has had no tech response for N business minutes (Settings, default 30)
          const backing = [...new Set(npRoleTypes(groups, edits, removed).filter(r => r.backup === first).flatMap(r => r.types))];
          if (backing.length) {
            const list = `(${backing.map(x => '"' + x.replace(/"/g, '') + '"').join(',')})`;
            const { data: late } = await sb.from('tickets').select('number,subject,req_type,ai_type,created_at,tech_opened').eq('status', 'active').is('first_response_at', null)
              .or(`req_type.in.${list},and(req_type.is.null,ai_type.in.${list})`).gte('created_at', new Date(Date.now() - 14 * 864e5).toISOString()).order('created_at').limit(20);
            const waiting = (late || []).filter(t => !t.tech_opened && npBizMin(t.created_at, Date.now()) >= (+NP_HD.backup_minutes || 30));
            waiting.slice(0, 3).forEach(t => alerts.push({ tone: 'amber', text: `No response yet (${npBizMin(t.created_at, Date.now()) >= 60 ? Math.floor(npBizMin(t.created_at, Date.now()) / 60) + 'h' : '30m'}+): #${t.number} ${t.subject || ''}`.slice(0, 80), href: `/helpdesk/?n=${t.number}` }));
            if (waiting.length > 3) alerts.push({ tone: 'amber', text: `${waiting.length - 3} more waiting on a first response`, href: '/helpdesk/' });
          }
        }
      }
    } catch {}
    const base = alerts.slice();
    await npUptimeLive(up => { alerts.length = 0; alerts.push(...base); npDrawAlerts(alerts, up, quiet); });
  } catch {
    document.getElementById('np-alert-list').innerHTML = '<div class="tb-empty">Couldn\'t load alerts.</div>';
  }
}
function npDrawAlerts(alerts, up, quiet) {
  {
    const probs = (up.monitors || []).map(m => ({ m, p: npMonitorProblem(m) })).filter(x => x.p).sort((a, b) => a.p.rank - b.p.rank);
    const href = m => '/ops/network/?f=' + encodeURIComponent(m.facility || 'g:' + m.group);
    const loud = probs.filter(x => x.p.rank === 0 || x.p.rank === 2), rest = probs.filter(x => x.p.rank === 1 || x.p.rank === 3);
    loud.reverse().forEach(({ m, p }) => alerts.unshift({ tone: p.tone, text: `${m.name}: ${p.text.toLowerCase()}`, href: href(m) }));
    if (rest.length) alerts.splice(loud.length, 0, { tone: 'amber', text: `${rest.length} other device${rest.length === 1 ? '' : 's'} need a look`, href: '/ops/network/' });
    if (quiet) alerts.push({ tone: 'red', text: `${quiet} devices haven't checked in for 7+ days`, href: '/hardware/' });
    const count = document.getElementById('np-bell-count');
    count.hidden = !alerts.length; count.textContent = alerts.length;
    document.getElementById('np-alert-list').innerHTML = alerts.length
      ? alerts.map(a => `<a class="tb-alert" href="${a.href}"><span class="tb-dot ${a.tone}"></span>${npEsc(a.text)}</a>`).join('')
      : '<div class="tb-empty">All clear.</div>';
  }
}

// Document viewer modal (PDFs open in place, download is a choice)
function npViewDoc(url, title) {
  let m = document.getElementById('np-doc');
  if (!m) {
    m = document.createElement('div');
    m.id = 'np-doc';
    m.className = 'np-doc';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.innerHTML = `<div class="np-doc-box">
      <div class="np-doc-bar">
        <div class="np-doc-title" id="np-doc-title"></div>
        <div class="np-doc-actions">
          <a class="pol-btn" id="np-doc-tab" target="_blank" rel="noopener">Open in new tab</a>
          <a class="pol-btn primary" id="np-doc-dl" download>Download</a>
          <button type="button" class="np-doc-x" id="np-doc-close" aria-label="Close">×</button>
        </div>
      </div>
      <iframe id="np-doc-frame" title="Document"></iframe>
    </div>`;
    document.body.appendChild(m);
    const close = () => { m.classList.remove('open'); document.getElementById('np-doc-frame').src = 'about:blank'; document.body.style.overflow = ''; };
    m.addEventListener('click', e => { if (e.target === m) close(); });
    document.getElementById('np-doc-close').onclick = close;
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && m.classList.contains('open')) close(); });
  }
  document.getElementById('np-doc-title').textContent = title || '';
  document.getElementById('np-doc-tab').href = url;
  const dl = document.getElementById('np-doc-dl');
  dl.href = url; dl.setAttribute('download', url.split('/').pop());
  document.getElementById('np-doc-frame').src = url + '#view=FitH';
  document.body.style.overflow = 'hidden';
  m.classList.add('open');
  document.getElementById('np-doc-close').focus();
}

// ── Coverage: who covers a facility, current vs proposed ──
// Drive legs in minutes. Priority: "typical" (someone's real experience), then TomTom historical traffic
// (weekday 9am out, 5pm back), then a rush-hour estimate from no-traffic routing.
function npDrive(drive, personId, facId) {
  const t = drive && drive.typical && drive.typical[personId] && drive.typical[personId][facId];
  if (t) return { out: t.out, back: t.back ?? t.out, source: 'typical', note: t.note };
  const tt = drive && drive.traffic && drive.traffic[facId] && drive.traffic[facId][personId];
  if (tt) return { out: tt.out, back: tt.back, miles: tt.mi, source: 'traffic' };
  const r = drive && drive.routes && drive.routes[facId] && drive.routes[facId][personId];
  if (r) {
    // Rush-hour estimate, calibrated from Anthony's real commutes (~50 mi: x1.85 out at 9am, x2.3 back at 5pm).
    // Shorter trips get proportionally less of the penalty.
    const k = Math.min(1, (r.mi || 0) / 50);
    return { out: r.min * (1 + 0.85 * k), back: r.min * (1 + 1.3 * k), miles: r.mi, freeFlow: r.min, source: 'estimated' };
  }
  return null;
}
const npDur = m => m == null ? '—' : m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)}h${m % 60 ? ' ' + Math.round(m % 60) + 'm' : ''}`;
function npMiles(a, b) {
  const R = 3958.8, r = x => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// Proposed: the nearest field tech by drive time (falls back to straight-line)
function npNearestIT(f, staff, drive) {
  const field = staff.filter(s => s.field !== false);
  const ranked = field.map(s => {
    const d = npDrive(drive, s.id, f.id);
    return { person: s, drive: d, score: d ? d.out : (f.lat != null && s.lat != null ? npMiles(f, s) * 2 : Infinity) };
  }).sort((a, b) => a.score - b.score);
  return ranked[0] && ranked[0].score < Infinity ? ranked[0] : null;
}
// Current: the assigned person
function npAssigned(f, staff, drive) {
  const s = staff.find(x => x.id === f.assigned_it);
  return s ? { person: s, drive: npDrive(drive, s.id, f.id) } : null;
}
function npCoverMode() { return localStorage.getItem('np-cover') === 'proposed' ? 'proposed' : 'current'; }
// Current / Proposed coverage lives in the page header. el is cleared if given (older callers).
function npCoverToggle(el, onChange) {
  if (el) el.innerHTML = '';
  return npHeaderToggle({ id: 'cover', label: 'Coverage view', store: 'np-cover', value: 'current',
    options: [{ value: 'current', label: 'Current' }, { value: 'proposed', label: 'Proposed' }], onChange });
}
const npCover = (f, staff, drive, mode) => (mode || npCoverMode()) === 'proposed' ? npNearestIT(f, staff, drive) : npAssigned(f, staff, drive);
// Rough on purpose: round to 5 min under an hour, 15 min above.
const npRough = m => m == null ? null : m < 60 ? Math.max(5, Math.round(m / 5) * 5) : Math.round(m / 15) * 15;
// One rough figure: the average of the trip there and back.
const npLegs = d => !d ? '' : `~${npDur(npRough((d.out + d.back) / 2))} each way`;

const npPersonColor = p => (p && p.color) || npColor(p ? p.name : "");

// ── Rounds: fixed schedule, overdue floats up ──
const NP_DAY = 86400000;
const npISO = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const npParse = iso => new Date(iso + 'T00:00:00');
const NP_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function npRoundsPlan(facs, data, today = new Date()) {
  const t0 = npParse(npISO(today));
  const list = facs.filter(f => !f.service_center).slice().sort((a, b) => a.name.localeCompare(b.name));
  return list.map((f, i) => {
    const sched = (data.schedule && data.schedule[f.id]) || { every: 14, weekday: [2, 3, 4][i % 3] };
    const entries = (data.log || []).filter(e => e.facility === f.id && e.outcome !== 'no-answer').sort((a, b) => b.date.localeCompare(a.date));
    const last = entries[0] || null;
    // Calls with no answer don't count as a check-in; the latest one since the last check-in is shown
    const tried = (data.log || []).filter(e => e.facility === f.id && e.outcome === 'no-answer' && (!last || e.date >= last.date)).sort((a, b) => b.date.localeCompare(a.date) || String(b.entered).localeCompare(String(a.entered)))[0] || null;
    // Next due: the scheduled weekday on/after (last check-in + cadence). Never checked: its next scheduled weekday.
    let next = last ? new Date(npParse(last.date).getTime() + sched.every * NP_DAY) : t0;
    while (next.getDay() !== sched.weekday) next = new Date(next.getTime() + NP_DAY);
    // A reschedule made since the last check-in moves the due date
    const rs = (data.reschedules || []).filter(x => x.facility === f.id && (!last || x.at.slice(0, 10) >= last.date)).sort((a, b) => b.at.localeCompare(a.at))[0];
    if (rs && npParse(rs.to) > next) next = npParse(rs.to);
    const overdue = Math.round((t0 - next) / NP_DAY);          // 0 = today, > 0 = days late
    const since = last ? Math.round((t0 - npParse(last.date)) / NP_DAY) : null;
    const due = overdue >= 0;
    const reason = overdue > 0 ? `${overdue} day${overdue === 1 ? '' : 's'} overdue` : !last ? 'First check-in' : 'Scheduled today';
    // most overdue first, then first-ever check-ins, then scheduled today
    const score = Math.max(overdue, 0) * 10 + (!last ? 5 : 0);
    return { f, sched, last, entries, next: npISO(next), overdue, since, due, reason: rs && npParse(rs.to) >= t0 && overdue === 0 ? 'Rescheduled to today' : reason, score, rescheduled: rs || null, tried };
  }).sort((a, b) => b.score - a.score || a.next.localeCompare(b.next));
}

// ── Uptime (Uptime Kuma via the server) ──
let _npUptimeP = null;
const npIsGroup = m => m.type ? m.type === 'group' : String(m.name).trim() === String(m.group).trim();
// Kuma group monitors (named after their group) are a facility's rollup, not a device: keep them apart
const _npUpShape = d => ({ ...d, groups: (d.monitors || []).filter(npIsGroup), monitors: (d.monitors || []).filter(m => !npIsGroup(m)) });
const NP_UP_KEY = 'np-uptime-v1';
// One fetch per page, shared by the strip, the bell and the page. The last good answer is kept
// in this browser so the next page can draw at once; its `checked` time always travels with it.
function npUptime() {
  return _npUptimeP || (_npUptimeP = fetch('/api/uptime', { cache: 'no-store' }).then(r => r.json())
    .then(d => { if (d.mode === 'live') { try { localStorage.setItem(NP_UP_KEY, JSON.stringify(d)); } catch {} } return _npUpShape(d); })
    .catch(() => ({ mode: 'off', monitors: [], groups: [] })));
}
function npUptimeCached() {
  try { const d = JSON.parse(localStorage.getItem(NP_UP_KEY) || 'null'); return d && d.mode === 'live' ? { ..._npUpShape(d), fromCache: true } : null; } catch { return null; }
}
// Draw now from the saved copy (if any), then again when fresh data differs
function npUptimeLive(cb) {
  const c = npUptimeCached(); if (c) cb(c);
  return npUptime().then(d => { if (!c || d.mode !== c.mode || d.checked !== c.checked || d.refreshError) cb(d); return d; });
}
// Facility status from its monitors: down > pending > up; null when nothing is monitored
function npFacilityStatus(up, facId) {
  const ms = (up.monitors || []).filter(m => m.facility === String(facId));
  if (!ms.length) return null;
  const down = ms.filter(m => m.status === 'down'), pend = ms.filter(m => m.status === 'pending');
  // Red only when something mission critical is down; a camera or printer alone is yellow
  return { state: down.some(npIsCritical) ? 'down' : down.length ? 'warn' : pend.length ? 'pending' : 'up', monitors: ms, down };
}
// Group a facility's monitors by device kind, from the monitor name
const NP_KINDS = ['Internet', 'Gateways', 'Switches', 'Access points', 'Cameras', 'Printers', 'Other'];
const NP_CRITICAL = ['Internet', 'Gateways', 'Switches', 'Access points'];   // mission critical: these turn a facility red
const npIsCritical = m => NP_CRITICAL.includes(npMonitorKind(m));
function npMonitorKind(m) {
  const n = m.name;
  return /camera/i.test(n) ? 'Cameras' : /\bAP\b|^AP|AP-|UniFi AP/i.test(n) ? 'Access points' : /switch|SW[-_]|_SW|USW/i.test(n) ? 'Switches'
    : /\bGW\b|gateway|router|RTR|UniFi OS/i.test(n) ? 'Gateways' : /printer|PRN/i.test(n) ? 'Printers'
    : /internet|\bISP\b|\bWAN\b|circuit/i.test(n) ? 'Internet' : 'Other';
}
function npMonitorKinds(ms) {
  const out = {};
  ms.forEach(m => { const k = npMonitorKind(m); (out[k] = out[k] || []).push(m); });
  return NP_KINDS.filter(k => out[k]).map(k => ({ kind: k, monitors: out[k], bad: out[k].filter(m => m.status !== 'up') }));
}
// Why a device needs a look, or null. Down now beats dropping a lot beats a weak week.
function npMonitorProblem(m) {
  if (m.status === 'down') return { rank: NP_CRITICAL.includes(npMonitorKind(m)) ? 0 : 1, tone: 'red', text: `Down ${npSinceTxt(m.since)}` };
  if (m.drops7 >= 3) return { rank: 2, tone: 'amber', text: `Dropped ${m.drops7} times this week` };
  if (m.up7 != null && m.up7 < 0.99) return { rank: 3, tone: 'amber', text: `Up ${npPct(m.up7)} this week` };
  if (m.status === 'pending') return { rank: 4, tone: 'amber', text: 'Not answering, retrying' };
  return null;
}
const npPct = x => (x * 100 >= 99.95 ? '100' : (Math.floor(x * 1000) / 10).toFixed(1)) + '%';
const npUpFor = m => m.status === 'down' ? `Down ${npSinceTxt(m.since)}` : m.status === 'up' ? `Up ${npSinceTxt(m.since)}${m.sinceKnown ? '' : '+'}` : m.status === 'maintenance' ? 'Maintenance' : 'Retrying';
// ── Drawn in whole screen pixels ──
// CSS lays small boxes out on 1/64-px steps, so at 125% or 150% scaling a row of 7px dots
// drifts and some gaps come out a pixel wider. These are SVGs whose shapes sit on exact
// device pixels instead, so every gap is identical at any scaling or zoom.
const npDPR = () => window.devicePixelRatio || 1;
// Recent checks, oldest first: 1 up, 0 down, 2 pending, 3 maintenance, gray = no data yet
function npBeats(b, { w = 3, gap = 1, h = 14 } = {}) {
  const r = npDPR(), bw = Math.max(1, Math.round(w * r)), g = Math.max(1, Math.round(gap * r)), bh = Math.round(h * r), s = String(b || '').padStart(40, ' ');
  const W = 40 * (bw + g) - g, rx = bw > 3 ? 1 : 0.5;
  return `<svg class="nw-beats" aria-hidden="true" width="${W / r}" height="${bh / r}" viewBox="0 0 ${W} ${bh}">${[...s].map((c, i) =>
    `<rect class="b${c === ' ' ? 'x' : c}" x="${i * (bw + g)}" width="${bw}" height="${bh}" rx="${rx}"/>`).join('')}</svg>`;
}
// Host map: one square per device, grouped by kind. Returns a placeholder that is drawn to the
// width it lands in, and redrawn when that width or the scaling changes.
const _npHosts = new Map(); let _npHostSeq = 0;
function npHostMap(ms, { size = 7, gap = 2, kgap = 7, hit = null, ids = false } = {}) {
  const k = 'h' + (++_npHostSeq);
  _npHosts.set(k, { groups: npMonitorKinds(ms), size, gap, kgap, hit, ids });
  return `<span class="np-hosts" data-h="${k}"></span>`;
}
const npDotGrid = ms => npHostMap(ms);
function npPaintHost(el) {
  const h = _npHosts.get(el.dataset.h); if (!h) return;
  const r = npDPR(), W = Math.floor(el.clientWidth * r); if (W <= 0) return;
  if (el._w === W && el._r === r && el.firstChild) return;
  el._w = W; el._r = r;
  const d = Math.max(2, Math.round(h.size * r)), g = Math.max(1, Math.round(h.gap * r)), kg = Math.max(g, Math.round(h.kgap * r)), p = d + g, rx = Math.round(d / 5);
  let x = 0, y = 0, out = '';
  h.groups.forEach(grp => {
    if (x > 0 && x + grp.monitors.length * p - g > W) { x = 0; y += p; }   // a group starts a new line if it can't fit
    grp.monitors.forEach(m => {
      if (x > 0 && x + d > W) { x = 0; y += p; }
      out += `<rect class="np-c ${m.status}${h.hit && h.hit(m) ? ' hit' : ''}"${h.ids ? ` id="d${m.id}"` : ''} data-id="${m.id}" data-k="${grp.kind}" x="${x}" y="${y}" width="${d}" height="${d}" rx="${rx}"><title>${npEsc(m.name + ' · ' + npUpFor(m))}</title></rect>`;
      x += p;
    });
    x += kg - g;
  });
  const H = y + d;
  el.innerHTML = `<svg width="${W / r}" height="${H / r}" viewBox="0 0 ${W} ${H}">${out}</svg>`;
}
function npPaintHosts(root = document) { root.querySelectorAll('.np-hosts').forEach(npPaintHost); }
(function () {
  let q = 0; const later = () => { if (!q) q = requestAnimationFrame(() => { q = 0; npPaintHosts(); }); };
  new MutationObserver(ms => { if (ms.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.matches('.np-hosts') || n.querySelector('.np-hosts'))))) later(); })
    .observe(document.documentElement, { childList: true, subtree: true });
  if (window.ResizeObserver) new ResizeObserver(later).observe(document.documentElement);
  addEventListener('resize', later);
})();
const npSinceTxt = iso => { if (!iso) return ''; const m = Math.max(1, Math.round((Date.now() - (typeof iso === 'number' ? iso : new Date(iso.replace(' ', 'T') + (/[zZ+]/.test(iso) ? '' : 'Z')))) / 60000)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };
const npStatusDot = st => !st ? '<span class="st-dot none" title="Not monitored"></span>'
  : `<span class="st-dot ${st.state}" title="${st.state === 'down' || st.state === 'warn' ? npEsc((st.down || []).map(m => m.name).join(', ')) : st.state}"></span>`;

// (310) 828-5596 from any 10-digit US number; leaves anything else as-is
const npPhone = v => { const d = String(v || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : String(v || ''); };

// ── Tooltips: <span ... data-tip="text"> shows on hover/focus. npInfo() adds a small ⓘ.
const npTipAttr = t => ` data-tip="${npEsc(t)}" tabindex="0"`;
const npInfo = t => `<span class="np-info"${npTipAttr(t)} aria-label="${npEsc(t)}">i</span>`;

// ── Small edit stores (owner/backup overrides) ──
async function npStoreGet(name) { try { const r = await fetch(`/api/store/${name}`); return r.ok ? await r.json() : {}; } catch { return {}; } }
async function npStorePut(name, obj) { try { const r = await fetch(`/api/store/${name}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(obj) }); return r.ok; } catch { return false; } }

// Renewal status from the date, not a typed label
function npRenewalStatus(r) {
  if (!r.renewal) return null;
  const d = -npDaysAgo(r.renewal);
  return d < 0 ? { k: 'past', t: 'Renewal date passed, confirm' } : d <= NP_RENEW_DAYS ? { k: 'soon', t: `Renews in ${d}d` } : { k: 'ok', t: 'Active' };
}

// ── Floating tooltips (escape tables and scroll boxes) ──
(function () {
  let tip;
  const show = el => {
    const text = el.getAttribute('data-tip'); if (!text) return;
    tip = tip || Object.assign(document.createElement('div'), { className: 'np-tip', role: 'tooltip' });
    tip.textContent = text; document.body.appendChild(tip);
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    let left = r.left + r.width / 2 - t.width / 2, top = r.top - t.height - 8;
    left = Math.max(8, Math.min(left, innerWidth - t.width - 8));
    if (top < 8) top = r.bottom + 8;
    tip.style.left = left + 'px'; tip.style.top = top + 'px'; tip.classList.add('on');
  };
  let cur = null;   // the element showing a tip; moving between its children shouldn't hide and re-show it (that flickered)
  const hide = () => { cur = null; tip && tip.classList.remove('on'); };
  document.addEventListener('mouseover', e => { const el = e.target.closest('[data-tip]'); if (el && el !== cur) { cur = el; show(el); } });
  document.addEventListener('mouseout', e => { const from = e.target.closest('[data-tip]'); if (from && !(e.relatedTarget && from.contains(e.relatedTarget))) hide(); });
  document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el) show(el); });
  document.addEventListener('focusout', hide);
  addEventListener('scroll', hide, true);
})();

// ── Loading bar: shows while any data request is in flight ──
(function () {
  const orig = window.fetch; let n = 0, bar, t;
  const set = () => {
    bar = bar || Object.assign(document.createElement('div'), { className: 'np-load' });
    if (!bar.isConnected && document.body) document.body.appendChild(bar);
    clearTimeout(t);
    if (n > 0) bar.classList.add('on'); else t = setTimeout(() => bar.classList.remove('on'), 150);
  };
  window.fetch = (...a) => { n++; set(); return orig(...a).finally(() => { n--; set(); }); };
})();

// Quiet basemap: Esri's gray canvas, light or dark to match the theme
const npTilesAttr = 'Esri, HERE, Garmin, © OpenStreetMap contributors';
const npTiles = () => document.documentElement.getAttribute('data-theme') === 'dark'
  ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
  : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}';
// City and road labels on top of the base, so the map has places in it
const npTileLabels = () => document.documentElement.getAttribute('data-theme') === 'dark'
  ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'
  : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}';
function npAddTiles(map) {
  const base = L.tileLayer(npTiles(), { maxZoom: 16, attribution: npTilesAttr, className: 'np-base' }).addTo(map);
  const labels = L.tileLayer(npTileLabels(), { maxZoom: 16, className: 'np-labels', pane: 'shadowPane' }).addTo(map);
  // Follow the theme toggle without a reload
  new MutationObserver(() => { base.setUrl(npTiles()); labels.setUrl(npTileLabels()); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// ── Team: who's on deck. Removed people own nothing (their areas read as unassigned).
let _npTeamP = null;
function npTeam() { return _npTeamP || (_npTeamP = npStoreGet('team')); }
async function npRemovedSet() { const t = await npTeam(); return new Set(Object.entries(t).filter(([, v]) => v.status === 'removed').map(([k]) => k.toLowerCase())); }
const npIsRemoved = (removed, name) => { if (!name) return false; const n = String(name).toLowerCase(); return removed.has(n) || [...removed].some(r => r.split(' ')[0] === n || n.split(' ')[0] === r); };

// ── Breadcrumbs: npCrumbs([{ label, href }, { label }]) ──
function npCrumbs(items) {
  const el = document.getElementById('np-crumbs'); if (!el) return;
  el.innerHTML = items.map((c, i) => `<span class="np-crumb-sep">/</span>${c.href && i < items.length - 1 ? `<a href="${c.href}">${npEsc(c.label)}</a>` : `<span aria-current="page">${npEsc(c.label)}</span>`}`).join('');
}

// ── Fire mode: persists across pages until you end it ──
const npFireGet = () => { try { return JSON.parse(localStorage.getItem('np-fire') || 'null'); } catch { return null; } };
const npFireSet = f => f ? localStorage.setItem('np-fire', JSON.stringify(f)) : localStorage.removeItem('np-fire');
function npFireBanner() {
  const f = npFireGet(); const old = document.getElementById('np-fire'); if (old) old.remove();
  if (!f) { document.body.classList.remove('fire-on'); return; }
  document.body.classList.add('fire-on');
  const here = location.pathname.startsWith('/facilities/facility') && new URLSearchParams(location.search).get('id') === f.id;
  const b = document.createElement('div');
  b.id = 'np-fire'; b.className = 'np-fire';
  b.setAttribute('role', 'status');
  b.innerHTML = `<span>🔥 Fire at <b>${npEsc(f.name)}</b>${f.since ? ` · since ${npEsc(new Date(f.since).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }))}` : ''}</span>
    <span class="np-fire-act">${here ? '' : `<a href="/facilities/facility.html?id=${encodeURIComponent(f.id)}&fire=1">Open fire kit</a>`}<button type="button" id="np-fire-end">End fire</button></span>`;
  (document.querySelector('.topbar') || document.querySelector('.content')).prepend(b);
  b.querySelector('#np-fire-end').onclick = () => { npFireSet(null); location.href = here ? location.pathname + '?id=' + encodeURIComponent(f.id) : location.href; };
}

// Leaflet maps inside animated layouts: re-measure once the page settles
function npMapSettle(map) {
  [0, 150, 450, 900].forEach(ms => setTimeout(() => map.invalidateSize(), ms));
  addEventListener('resize', () => map.invalidateSize());
}

// Rounds record: Rounds and Visit both write it. Save = read the latest, merge, write,
// so one page never wipes what another saved. Lists merge by id (newer 'updated' wins for visits).
function npRoundsMerge(srv, mine, { schedule = true } = {}) {
  const u = (a, b, key) => { const m = new Map();
    [...(a || []), ...(b || [])].forEach(x => { const k = key(x), o = m.get(k); if (!o || String(x.updated || '') >= String(o.updated || '')) m.set(k, x); });
    return [...m.values()]; };
  return { ...srv, ...mine,
    schedule: schedule ? { ...(srv.schedule || {}), ...(mine.schedule || {}) } : (srv.schedule || mine.schedule || {}),
    log: u(srv.log, mine.log, x => x.id), reschedules: u(srv.reschedules, mine.reschedules, x => x.facility + '|' + x.at),
    drive: u(srv.drive, mine.drive, x => x.by + '|' + x.at), visits: u(srv.visits, mine.visits, x => x.id),
    points: { ...(srv.points || {}), ...(mine.points || {}) }, slots: { ...(srv.slots || {}), ...(mine.slots || {}) } };
}
async function npRoundsSync(mine, opts) {
  let srv = {};
  try { const r = await fetch('/api/rounds', { cache: 'no-store' }); if (r.ok) srv = await r.json(); } catch {}
  const merged = npRoundsMerge(srv, mine, opts);
  const r = await fetch('/api/rounds', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(merged) });
  if (!r.ok) throw new Error('save failed');
  return merged;
}

// Reschedules allowed per calendar month
const NP_RESCHED_LIMIT = 3;
const npReschedThisMonth = (data, by) => { const m = npISO(new Date()).slice(0, 7); return (data.reschedules || []).filter(r => (r.at || '').slice(0, 7) === m && (!by || r.by === by)).length; };

// ── Plain-language day: Today, Tomorrow, Thursday, next Tuesday, Dec 22 ──
function npWhen(iso) {
  const d = npParse(iso), t0 = npParse(npISO(new Date())), n = Math.round((d - t0) / NP_DAY);
  const wd = d.toLocaleDateString('en-US', { weekday: 'long' });
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return wd;
  if (n >= 7 && n < 14) return 'Next ' + wd;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
const npWhenTip = iso => npTipAttr(npParse(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }));

// ── Verified contact: check mark, hover says source + date ──
function npVerified(c) {
  if (!c || !c.verified) return '';
  const d = npParse(c.verified).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return ` <span class="np-ok"${npTipAttr(`Verified from ${c.source || 'UKG'} · updated ${d}`)} aria-label="Verified from ${c.source || 'UKG'}"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="7.5" fill="currentColor"/><path d="M4.6 8.3l2.2 2.2 4.6-4.8" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
}
// ── Directions by street address (coordinates can be approximate) ──
const npDirections = f => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent([f.address, f.city, f.state || 'CA'].filter(Boolean).join(', '));

// ── Prompts: a small question at the moment it matters ("What fixed it?", "Waiting on them now?").
// npAsk({ title, text?, input?, buttons: [[value, label, primary?, tooltip?]] }) -> Promise<{ pick, value }>; pick is null if dismissed.
function npAsk({ title, text, input, buttons }) {
  return new Promise(done => {
    const el = document.createElement('div'); el.className = 'np-ask';
    el.innerHTML = `<div class="np-ask-box" role="dialog" aria-modal="true" aria-labelledby="np-ask-t"><h3 id="np-ask-t">${npEsc(title)}</h3>${text ? `<p class="note">${npEsc(text)}</p>` : ''}
      ${input ? `<textarea class="pol-in" rows="3" placeholder="${npEsc(input)}"></textarea>` : ''}
      <div class="np-ask-btns">${buttons.map(([v, l, p, tip]) => `<button type="button" class="pol-btn ${p ? 'primary' : ''}" data-v="${npEsc(v)}"${tip ? ` data-tip="${npEsc(tip)}"` : ''}>${npEsc(l)}</button>`).join('')}</div></div>`;
    const end = pick => { const value = (el.querySelector('textarea') || {}).value || ''; el.remove();
      document.querySelectorAll('.np-tip.on').forEach(t => t.classList.remove('on')); done({ pick, value: value.trim() }); };
    el.querySelectorAll('[data-v]').forEach(b => b.onclick = () => end(b.dataset.v));
    el.onclick = e => { if (e.target === el) end(null); };
    el.onkeydown = e => {
      if (e.key === 'Escape') { e.stopPropagation(); end(null); }
      // Cmd/Ctrl+Enter picks the main button
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { const p = el.querySelector('.pol-btn.primary'); if (p) { e.preventDefault(); end(p.dataset.v); } }
    };
    document.body.appendChild(el);
    const f = el.querySelector('textarea'); if (f) f.focus();
  });
}

// Pull down at the top of the page to refresh (the home-screen app has no browser pull-to-refresh).
// fn returns a promise; when() says whether pulling is allowed right now (e.g. no sheet open).
function npPullRefresh(fn, when = () => true) {
  let y0 = null, dy = 0, busy = false;
  const el = document.createElement('div'); el.className = 'np-ptr'; el.innerHTML = '<i></i>'; document.body.appendChild(el);
  const set = d => { el.style.transform = `translate(-50%, ${Math.min(d, 90) - 50}px)`; el.style.opacity = Math.min(d / 70, 1); el.querySelector('i').style.transform = `rotate(${d * 4}deg)`; };
  addEventListener('touchstart', e => { y0 = !busy && scrollY <= 0 && when() ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  addEventListener('touchmove', e => { if (y0 === null) return; dy = Math.max(0, (e.touches[0].clientY - y0) * .5); set(dy); }, { passive: true });
  addEventListener('touchend', async () => {
    if (y0 === null) return; y0 = null;
    if (dy < 70) { el.style.transition = 'transform .2s, opacity .2s'; set(0); setTimeout(() => el.style.transition = '', 200); return; }
    busy = true; el.classList.add('spin'); set(70);
    try { await fn(); } catch {}
    el.classList.remove('spin'); el.style.transition = 'transform .2s, opacity .2s'; set(0); setTimeout(() => { el.style.transition = ''; busy = false; }, 200);
  });
}

// ── Found by IT: tickets IT spotted before anyone reported them ──
// Resolution target 15 workdays (not 5). Kept out of Helpdesk metrics; they have their own page (/helpdesk/found.html).
// Store: dataset store-found { ids: { [ticket id]: { by, at } } }. Everyone on the team can mark one.
const NP_FOUND_DAYS = 15;
async function npFoundLoad() { const s = await npStoreGet('found'); return (s && s.ids) || {}; }
async function npFoundSet(id, on, by) {
  const s = await npStoreGet('found'), ids = { ...((s && s.ids) || {}) };
  if (on) ids[id] = ids[id] || { by, at: new Date().toISOString() }; else delete ids[id];
  await npStorePut('found', { ids }); return ids;
}

// ── Orders (equipment): stages, the tracking strip, carrier links ──
const NP_OFF_DEFAULT = [{ key: 'pcc', label: 'PCC', verb: 'removed' }, { key: 'gw', label: 'Google Workspace', verb: 'suspended' }];
async function npOffChecks() { try { const d = await npStoreGet('offboard-checks'); return d && Array.isArray(d.items) && d.items.length ? d.items : NP_OFF_DEFAULT; } catch { return NP_OFF_DEFAULT; } }
const NP_ORDER_STAGES = [['requested', 'Requested'], ['approval', 'Approval'], ['approved', 'Approved'], ['ordered', 'Ordered'], ['shipped', 'Shipped'], ['received', 'Received'], ['setup', 'Setup'], ['delivered', 'Delivered']];
const NP_ORDER_LONG = { requested: 'Requested', approval: 'Waiting on approval', approved: 'Approved', ordered: 'Ordered', shipped: 'Shipped', received: 'Received', setup: 'Being set up', delivered: 'Delivered', cancelled: 'Cancelled' };
function npOrderStrip(stage, { labels = true } = {}) {
  const i = NP_ORDER_STAGES.findIndex(s => s[0] === stage);
  return `<ol class="np-track${stage === 'cancelled' ? ' off' : ''}${labels ? '' : ' bare'}" aria-label="Stage: ${npEsc(NP_ORDER_LONG[stage] || stage)}">${NP_ORDER_STAGES.map(([k, l], j) =>
    `<li class="${j < i ? 'done' : j === i ? 'now' : ''}"><i></i>${labels ? `<span>${l}</span>` : ''}</li>`).join('')}</ol>`;
}
function npTrackUrl(carrier, n) {
  n = String(n || '').trim(); if (!n) return '';
  const c = String(carrier || '').toLowerCase(), q = encodeURIComponent(n);
  if (c.includes('ups') || /^1Z/i.test(n)) return 'https://www.ups.com/track?tracknum=' + q;
  if (c.includes('fedex')) return 'https://www.fedex.com/fedextrack/?trknbr=' + q;
  if (c.includes('usps')) return 'https://tools.usps.com/go/TrackConfirmAction?tLabels=' + q;
  return 'https://www.google.com/search?q=' + q;
}
const npOrderWhat = o => (o.items || []).map(i => `${(+i.qty || 1) > 1 ? (+i.qty) + ' × ' : ''}${i.name || ''}`).filter(x => x.trim()).join(', ') || 'Order ' + o.id;
const npOrderTotal = o => (o.items || []).reduce((n, i) => n + (+i.qty || 1) * (+i.cost || 0), 0);
const npMoney = n => '$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ── Screenshots for tickets ──
// Computers only: the browser asks which screen or window to share, we keep one frame of it.
const NP_CAN_SNAP = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const NP_ICON_SNAP = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>';
async function npSnapScreen() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    const v = document.createElement('video'); v.srcObject = stream; v.muted = true; await v.play();
    await new Promise(r => setTimeout(r, 300));   // let the first real frame arrive
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    return blob ? new File([blob], `screenshot-${Date.now()}.png`, { type: 'image/png' }) : null;
  } catch { return null; }   // they cancelled the picker
  finally { if (stream) stream.getTracks().forEach(t => t.stop()); }
}
// Pasted (Cmd/Ctrl+V after Win+Shift+S or Cmd+Shift+Ctrl+4) or dropped images go to add(files). Text paste is untouched.
function npImagePaste(target, add) {
  const imgs = list => [...(list || [])].filter(f => f && /^image\//.test(f.type))
    .map((f, i) => f.name && f.name !== 'image.png' ? f : new File([f], `screenshot-${Date.now()}${i ? '-' + i : ''}.png`, { type: f.type }));
  target.addEventListener('paste', e => { const f = imgs([...(e.clipboardData?.items || [])].filter(x => x.kind === 'file').map(x => x.getAsFile()));
    if (f.length) { e.preventDefault(); add(f); } });
  target.addEventListener('dragover', e => { if ([...(e.dataTransfer?.items || [])].some(x => x.kind === 'file')) e.preventDefault(); });
  target.addEventListener('drop', e => { const f = imgs(e.dataTransfer?.files); if (f.length) { e.preventDefault(); add(f); } });
}

// Photos from a phone: shrink to 1600 px JPEG, park in the private ticket-photos bucket; the relay attaches them in FreeScout.
async function npShrinkPhoto(f) {
  try {
    const bmp = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .82)); if (b) return b;
  } catch {}
  return /^image\/(jpeg|png|webp|gif|heic)$/.test(f.type) && f.size < 10e6 ? f : null;
}
async function npUploadPhotos(sb, files) {
  if (!files.length) return [];
  const dir = crypto.randomUUID(), out = [];
  for (const [i, f] of files.entries()) {
    const b = await npShrinkPhoto(f); if (!b) continue;
    const type = b.type || 'image/jpeg', ext = { 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic' }[type] || 'jpg', path = `${dir}/${i + 1}.${ext}`;
    const { error } = await sb.storage.from('ticket-photos').upload(path, b, { contentType: type, upsert: false });
    if (error) throw error;
    out.push({ path, name: `photo-${i + 1}.${ext}`, type });
  }
  return out;
}
