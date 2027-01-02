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
  ['/hardware/', 3], ['/network/', 3], ['/phones/', 3], ['/team/', 3], ['/helpdesk/metrics', 'metrics'], ['/helpdesk/found', 'metrics'], ['/helpdesk/bots', 2], ['/legal/', 2], ['/software/', 2]];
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
// Page access (Settings > Page access): a page listed there opens only for owners and the people ticked, on top of the role rule.
// Saved in this browser at sign-in and on every page (npRefreshRole), from the page-access dataset.
const npPageLocks = () => { try { return JSON.parse(localStorage.getItem('np-pages') || '{}') || {}; } catch { return {}; } };
const npPageLock = (p = location.pathname) => { const L = npPageLocks(), k = Object.keys(L).filter(pre => p.startsWith(pre)).sort((a, b) => b.length - a.length)[0]; return k ? L[k] : null; };
const npHome = () => npPageOk('/dashboard/') ? '/dashboard/' : '/helpdesk/';   // where you land when a page is closed to you
const npPageOk = (p = location.pathname) => { if (!npCan(npPathMin(p))) return false; const who = npPageLock(p);
  return !who || npCan(NP_OWNER) || who.map(e => String(e).toLowerCase()).includes(String(NP_CONFIG.user.email || '').toLowerCase()); };
// Modules as this role sees them: IT Operations is the owner's; everyone else gets its Network health page.
const npModulesFor = () => NP_MODULES.filter(m => !m.hidden).map(m => m.id === 'ops' && !npCan(NP_OWNER)
  ? { ...m, href: '/ops/network/', label: 'Network health', desc: 'Uptime Kuma, by facility.' } : m).filter(m => npPageOk(m.href));

// The rail, in sections. Daily three on top (Facilities is reference: under More), workflows, things to watch, then one More fold. Only the page you're on is colored.
const NP_RAIL = [
  { items: ['@overview', 'helpdesk', 'rounds'] },
  { label: 'Workflows', items: ['offboarding', 'orders', 'legal', 'work'] },
  { label: 'Watch', items: ['@nethealth', 'security'] },
  { more: [{ label: 'Plan', items: ['plan', 'ops', 'basics'] }, { label: 'Reference', items: ['facilities', 'software', 'policies', 'roles', 'map'] }] },
];
const NP_RAIL_LABEL = { offboarding: 'People', orders: 'Equipment requests' };
function npRailItems(ids) {
  const rgb = t => (String(t || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/) || []).slice(1, 4).join(',');
  return ids.map(id => id === '@overview' ? { id: 'overview', href: '/dashboard/', label: 'Overview', icon: 'hub', rc: '59,130,246' }
    : id === '@nethealth' ? { id: 'nethealth', href: '/ops/network/', label: 'Network health', icon: 'network' }
    : (m => m && !m.hidden ? { id: m.id, href: m.href, label: NP_RAIL_LABEL[m.id] || m.label, icon: m.id, rc: rgb(m.tint) } : null)(NP_MODULES.find(m => m.id === id)))
    .filter(x => x && npPageOk(x.href));
}
const I = {
  book:       '<path d="M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5z"/><path d="M4 19.5A2.5 2.5 0 006.5 22H20v-5"/>',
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
  legal:      '<path d="M12 3v18M7 21h10M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/><path d="M2 16l3-8 3 8c-.9.6-1.9 1-3 1s-2.1-.4-3-1zM16 16l3-8 3 8c-.9.6-1.9 1-3 1s-2.1-.4-3-1z"/>',
  scale:      '<path d="M12 3v18M7 21h10M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/><path d="M2 16l3-8 3 8c-.9.6-1.9 1-3 1s-2.1-.4-3-1zM16 16l3-8 3 8c-.9.6-1.9 1-3 1s-2.1-.4-3-1z"/>',
  flow:       '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H15a3 3 0 013 3v0a3 3 0 01-3 3H9a3 3 0 00-3 3v0a3 3 0 003 3h6.5"/>',
  hub:        '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
};
const NP_COMPASS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 5l2.5 7L12 19l-2.5-7z" fill="currentColor" stroke="none"/></svg>';

// The whiteboard, in order. status: built | building | planned. hidden: off the rail and dashboard for now (page still works by URL)
const NP_MODULES = [
  { id: 'rounds',     label: 'Rounds',                   href: '/rounds/',     emoji: '🗓️', tint: 'rgba(14,165,233,0.15)', status: 'built',    desc: 'Your check-in rhythm: who to call today, what to cover, and how it went.' },
  { id: 'helpdesk',   label: 'Tickets',                  href: '/helpdesk/',   emoji: '🎫', tint: 'rgba(229,70,107,0.15)', status: 'built',    ctx: 'IT', desc: 'Helpdesk tickets from FreeScout, live: status, assignee, notes and replies.' },
  { id: 'orders',     label: 'Equipment requests',                   href: '/orders/',     emoji: '📦', tint: 'rgba(176,138,90,0.16)', status: 'built',    ctx: 'IT', desc: 'Equipment from request to delivered: approval, shipping, setup.' },
  { id: 'legal',      label: 'Legal holds',            href: '/legal/',      emoji: '⚖️', tint: 'rgba(79,124,172,0.14)', status: 'built', ctx: 'IT', desc: 'Discovery requests and litigation holds, step by step, with who did each step.' },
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
// Email text as people meant it: no invisible preview padding, no whitespace-only lines from layout tables, no stray "-->"
const npTidy = t => String(t || '').replace(/\r\n?/g, '\n').replace(/[\u200B-\u200D\u2060\uFEFF\u034F\u00AD]/g, '')
  .split('\n').map(l => l.replace(/[ \t\u00A0]+$/, '')).filter(l => !/^\s*(?:-->|<!--.*|<!\[endif\]-->)\s*$/.test(l))
  .map(l => /^\s+$/.test(l) ? '' : l.replace(/^[ \t\u00A0]{4,}/, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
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

// Active = the rail entry whose link is the longest match for this page (Network health beats IT Operations on /ops/network/)
function npRailHtml(activeId) {
  const all = NP_RAIL.flatMap(sec => sec.items ? npRailItems(sec.items) : sec.more.flatMap(g => npRailItems(g.items)));
  const path = location.pathname;
  const on = (!activeId && path.startsWith('/dashboard')) ? all.find(x => x.id === 'overview')
    : all.filter(x => x.href !== '/dashboard/' && path.startsWith(x.href)).sort((a, b) => b.href.length - a.href.length)[0];
  const theme = x => (NP_THEME_PAGES.find(([p]) => x.href === p) || [])[1];
  const item = (x, wf) => { const th = theme(x), act = on && on.href === x.href;
    return `<a href="${x.href}" class="rail-item${act ? ' active' : ''}${th ? ' th-' + th : ''}"${!th && x.rc ? ` style="--rc:${x.rc}"` : ''}${act ? ' aria-current="page"' : ''}>${wf && th ? `<span class="rail-mk" aria-hidden="true">${npSvg(x.icon)}</span>` : npSvg(x.icon)}<span class="rail-item-label">${npEsc(x.label)}</span></a>`; };
  let moreOpen = false; try { moreOpen = localStorage.getItem('np-rail-more') === '1'; } catch {}
  return NP_RAIL.map(sec => {
    if (sec.items) { const list = npRailItems(sec.items); if (!list.length) return '';
      return (sec.label ? `<div class="rail-sec"><span>${npEsc(sec.label)}</span></div>` : '') + list.map(x => item(x, sec.label === 'Workflows')).join(''); }
    const groups = sec.more.map(g => ({ label: g.label, list: npRailItems(g.items) })).filter(g => g.list.length); if (!groups.length) return '';
    const inside = groups.some(g => g.list.some(x => on && on.href === x.href)), open = moreOpen || inside;
    return `<div class="rail-gap"></div><button type="button" class="rail-item rail-btn rail-more${inside ? ' has-on' : ''}" id="np-rail-more" aria-expanded="${open}" aria-controls="np-rail-morelist">${npSvg('book')}<span class="rail-item-label">More</span><svg class="rail-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="9 6 15 12 9 18"/></svg></button>
      <div class="rail-morelist" id="np-rail-morelist"${open ? '' : ' hidden'}>${groups.map(g => `<div class="rail-sec sm"><span>${npEsc(g.label)}</span></div>${g.list.map(x => item(x)).join('')}`).join('')}</div>`;
  }).join('');
}
function npShell(activeId) {
  if (activeId) document.body.classList.add('mod-' + activeId);
  const u = NP_CONFIG.user;
  const mod = NP_MODULES.find(m => m.id === activeId);

  const mount = document.getElementById('rail-mount');
  mount.innerHTML = `
  <aside class="rail" id="np-rail">
    <button class="rail-toggle" id="rail-toggle-btn" aria-label="Keep the menu open"${npTipAttr('Keep the menu open')}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
    </button>
    <div class="rail-logo-row">
      <a href="/dashboard/" class="rail-logo" aria-label="Northpoint home">${NP_COMPASS}</a>
      <span class="rail-logo-label">Northpoint</span>
      <button type="button" class="np-team-m" id="np-team-m" hidden></button>
      <button type="button" class="rail-menu-btn" id="rail-menu-btn" aria-label="Menu" aria-expanded="false" aria-controls="np-rail-nav">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>
      </button>
    </div>
    <nav class="rail-nav" id="np-rail-nav" aria-label="Main">
      ${npRailHtml(activeId)}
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
      ${NP_HOSTED && npCan(1) && typeof npMakeItYours === 'function' ? '<button type="button" class="tb-item tb-miy" id="np-miy" role="menuitem" onclick="npMakeItYours()">Make it yours<small>Color and photo</small></button>' : ''}
      ${NP_HOSTED && npCan(1) ? `<button type="button" class="tb-item" id="np-survey-pref" role="menuitemcheckbox" aria-checked="true"${npTipAttr('When you close a ticket that won\'t send a satisfaction survey on its own, Northpoint asks whether to send one.')}>Survey question: <b>On</b></button>` : ''}
      <div class="tb-sep"></div>
      ${npCan(NP_OWNER) ? '<a class="tb-item" href="/settings/" role="menuitem">Settings</a><a class="tb-item" href="/lab/" role="menuitem">Lab</a>' : ''}
      <button type="button" class="tb-item tb-signout" role="menuitem" onclick="npSignOut()">Sign out</button>
    </div>`;
  document.querySelectorAll('[data-min]').forEach(el => { if (!npCan(isNaN(+el.dataset.min) ? el.dataset.min : +el.dataset.min)) el.remove(); });
  while (menuHost.firstElementChild) document.body.appendChild(menuHost.firstElementChild);
  // Survey question on close: on unless you turned it off (owners see who, in Settings)
  const sp = document.getElementById('np-survey-pref');
  if (sp) {
    const show = off => { sp.setAttribute('aria-checked', String(!off)); sp.querySelector('b').textContent = off ? 'Off' : 'On'; };
    npSurveyOff().then(show);
    sp.onclick = async e => { e.stopPropagation(); const off = !(await npSurveyOff()); show(off); if (!(await npSurveySet(off))) show(!off); };
  }

  const rail = document.getElementById('np-rail');
  const moreBtn = document.getElementById('np-rail-more');
  if (moreBtn) moreBtn.addEventListener('click', () => { const open = moreBtn.getAttribute('aria-expanded') !== 'true';
    moreBtn.setAttribute('aria-expanded', open); document.getElementById('np-rail-morelist').hidden = !open;
    try { localStorage.setItem('np-rail-more', open ? '1' : '0'); } catch {}
    if (open) rail.classList.add('is-open'); });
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
      <div class="np-team" id="np-team" role="group" aria-label="On Northpoint now"></div>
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

  if (window.parent !== window && /[?&]embed=1/.test(location.search)) return;   // a ticket framed in Overview: no presence, no alerts of its own
  npHereStart(mod ? mod.label : location.pathname.startsWith('/dashboard') ? 'Overview' : '');
  npLoadAlerts();
  npPeople().catch(() => {});   // refresh the people colors cache
  npFireBanner();
  npUptimeLive(async up => {
    const el = document.getElementById('np-sys'); if (!el) return;
    const known = await npKnownIds();   // already marked "Known, needs on-site visit": not news
    const down = (up.monitors || []).filter(m => m.status === 'down' && !known.has(m.id)).length;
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
// Workflow themes (see v2.css): each workflow's page wears its material, and its square mark sits by the title.
const NP_THEMES = { people: 'badge', kraft: 'orders', legal: 'legal', proj: 'plan', net: 'network' };
const NP_THEME_PAGES = [['/offboarding/', 'people'], ['/orders/', 'kraft'], ['/legal/', 'legal'], ['/work/', 'proj'], ['/ops/network/', 'net']];
const npThemeMark = (th, lg) => `<span class="th-mark th-${th}${lg ? ' lg' : ''}" aria-hidden="true">${npSvg(NP_THEMES[th] || 'flow')}</span>`;
function npHead({ title, desc, eyebrow, toggles } = {}) {
  const el = document.getElementById('np-pagehead'); if (!el) return '';
  const mod = NP_MODULES.find(m => document.body.classList.contains('mod-' + m.id));
  const ctx = eyebrow !== undefined ? eyebrow : (mod && mod.ctx) || 'All facilities';
  const date = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  document.getElementById('np-ph-text').innerHTML = `
    <div class="np-eyebrow">${ctx ? `<span>${npEsc(ctx)}</span><i>·</i>` : ''}${npEsc(date)}</div>
    <h1>${npEsc(title)}</h1>${desc ? `<p>${npEsc(desc)}</p>` : ''}`;
  const th = (NP_THEME_PAGES.find(([p]) => location.pathname.startsWith(p)) || [])[1];
  if (th) { document.body.classList.add('th-page', 'th-' + th); document.querySelector('#np-ph-text h1').insertAdjacentHTML('afterbegin', npThemeMark(th, true)); }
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
// One color per IT person, set in Settings › People. Cached so every page paints the same color on first draw.
let NP_PEOPLE_C = {}; try { NP_PEOPLE_C = JSON.parse(localStorage.getItem('np-people-c') || '{}'); } catch {}
function npColor(name) {
  const k = String(name || '').trim().toLowerCase();
  if (NP_PEOPLE_C[k]) return NP_PEOPLE_C[k];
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
// Company holidays: New Year's, Memorial Day, July 4, Labor Day, Thanksgiving, Christmas, moved off weekends. Same rule as server/emails.mjs.
// Streaks skip them. Ticket clocks and stars still count them (skipping would rescore past tickets).
function npHoliday(d) {
  const w = d.getDay(), m = d.getMonth() + 1, day = d.getDate(), on = n => { const x = new Date(d); x.setDate(day + n); return ['1/1', '7/4', '12/25'].includes(`${x.getMonth() + 1}/${x.getDate()}`); };
  return on(0) || (w === 5 && on(1)) || (w === 1 && on(-1)) || (w === 1 && ((m === 5 && day > 24) || (m === 9 && day < 8))) || (w === 4 && m === 11 && day > 21 && day < 29);
}
function npBizMin(a, b, skipHol) {
  const s = new Date(a), e = new Date(b); if (!(e > s)) return 0;
  let ms = 0; const d = new Date(s); d.setHours(0, 0, 0, 0);
  for (; d < e; d.setDate(d.getDate() + 1)) { const w = d.getDay();
    if (!NP_HOURS.days.includes(w) || (skipHol && npHoliday(d))) continue;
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
        // Marked urgent by the requester (My tickets): the whole team sees it until the ticket closes
        try {
          const { data: urg } = await sb.from('tickets').select('number,customer_name,urgent_why').not('urgent_at', 'is', null).in('status', ['active', 'pending']).order('urgent_at').limit(5);
          (urg || []).reverse().forEach(t => alerts.unshift({ tone: 'red', text: `Urgent #${t.number}: ${(t.customer_name || '').split(/\s+/)[0]}${t.urgent_why ? ', ' + t.urgent_why : ''}`.slice(0, 90), href: `/helpdesk/?n=${t.number}` }));
        } catch {}
        // Offboarding steps I own (Settings > Offboarding checklist): people still waiting on my step
        try {
          const meE = String(NP_CONFIG.user.email || '').toLowerCase(), mineK = await npOffChecks();   // who = handed to someone on this one
          if (mineK.length) {
            const { data: ob } = await sb.from('offboards').select('checks,facility,kind').eq('status', 'open').limit(500);
            const fac = await npData('facilities').catch(() => []);
            for (const c of mineK) {
              const wait = (ob || []).filter(r => (r.kind || 'off') !== 'on' && (r.checks || []).some(x => x.key === c.key && !x.done_at && String(x.who || c.owner || '').toLowerCase() === meE));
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
            const nr = await npNoReplyLoad(), { data: late } = await sb.from('tickets').select('id,number,subject,customer_email,req_type,ai_type,created_at,tech_opened').eq('status', 'active').is('first_response_at', null)
              .or(`req_type.in.${list},and(req_type.is.null,ai_type.in.${list})`).gte('created_at', new Date(Date.now() - 14 * 864e5).toISOString()).order('created_at').limit(20);
            const waiting = (late || []).filter(t => !t.tech_opened && !npNoReply(t, nr) && npBizMin(t.created_at, Date.now()) >= (+NP_HD.backup_minutes || 30));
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

const npPersonColor = p => (p && NP_PEOPLE_C[String(p.name || '').toLowerCase()]) || (p && p.color) || npColor(p ? p.name : "");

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
  if (m.kind) return m.kind;   // cameras from UniFi say what they are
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
const npUpFor = m => m.status === 'down' ? `Down ${npSinceTxt(m.since)}${m.source === 'unifi' && !m.sinceKnown ? '+' : ''}` : m.status === 'unknown' ? 'Unknown' : m.status === 'up' ? `Up ${npSinceTxt(m.since)}${m.sinceKnown ? '' : '+'}` : m.status === 'maintenance' ? 'Maintenance' : 'Retrying';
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
// Your "Send a satisfaction survey?" question on close: a row in survey_opt_out means off
let _npSurveyP = null;
function npSurveyOff() {
  return _npSurveyP || (_npSurveyP = (async () => { try { const sb = await npSb(); const me = String(NP_CONFIG.user.email || '').toLowerCase(); const { data } = await sb.from('survey_opt_out').select('email').eq('email', me).maybeSingle(); return !!data; } catch { return false; } })());
}
async function npSurveySet(off) {
  try { const sb = await npSb(), me = String(NP_CONFIG.user.email || '').toLowerCase();
    const { error } = off ? await sb.from('survey_opt_out').upsert({ email: me }, { onConflict: 'email', ignoreDuplicates: true }) : await sb.from('survey_opt_out').delete().eq('email', me);
    if (error) return false; _npSurveyP = Promise.resolve(off); return true; } catch { return false; }
}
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
// Vector basemap (OpenFreeMap, MapLibre through Leaflet): sharp at every zoom, no pixelated labels. Esri raster is the fallback.
const npVecStyle = () => 'https://tiles.openfreemap.org/styles/' + (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'positron');
function npTintVec(gl) {   // dark style's near-black ground, nudged to the site's navy
  if (document.documentElement.getAttribute('data-theme') !== 'dark') return;
  (gl.getStyle().layers || []).forEach(l => { if (l.type === 'background') gl.setPaintProperty(l.id, 'background-color', '#0c1522'); if (l.id === 'water') gl.setPaintProperty(l.id, 'fill-color', '#08101c'); });
}
// Devices with an open "Known, needs on-site visit" note (device_notes). Cached for the page; empty off the hosted site.
let npKnownP = null;
function npKnownIds() {
  if (!npKnownP) npKnownP = (async () => {
    if (typeof NP_HOSTED === 'undefined' || !NP_HOSTED) return new Set();
    try { const sb = await npSb(); const { data } = await sb.from('device_notes').select('device_ids').is('removed_at', null).is('fixed_at', null).limit(1000);
      return new Set((data || []).flatMap(n => n.device_ids || [])); } catch { return new Set(); }
  })();
  return npKnownP;
}
function npAddTiles(map) {
  // The vector layer needs the map's view first; pages call this before fitBounds, so wait for it
  if (!map._loaded) { map.whenReady(() => npAddTiles(map)); return; }
  if (L.maplibreGL && window.maplibregl) {
    const vec = L.maplibreGL({ style: npVecStyle(), attributionControl: false }).addTo(map);
    map.attributionControl && map.attributionControl.addAttribution('<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © OpenStreetMap contributors');
    const gl = vec.getMaplibreMap(); if (!gl) return;
    gl.on('style.load', () => npTintVec(gl));
    new MutationObserver(() => gl.setStyle(npVecStyle()))
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return;
  }
  const base = L.tileLayer(npTiles(), { maxZoom: 16, attribution: npTilesAttr, className: 'np-base' }).addTo(map);
  const labels = L.tileLayer(npTileLabels(), { maxZoom: 16, className: 'np-labels', pane: 'shadowPane' }).addTo(map);
  // Follow the theme toggle without a reload
  new MutationObserver(() => { base.setUrl(npTiles()); labels.setUrl(npTileLabels()); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// ── Team: who's on deck. Removed people own nothing (their areas read as unassigned).
let _npTeamP = null;
function npTeam() { return _npTeamP || (_npTeamP = npStoreGet('team')); }
// The IT team as it stands: the staff list, plus people added in Settings, minus people removed. Each with one color.
let _npPeopleP = null;
function npPeople() {
  return _npPeopleP || (_npPeopleP = (async () => {
    const [staff, team] = await Promise.all([npData('it_staff').catch(() => []), npTeam().catch(() => ({}))]);
    const t = team || {}, out = [];
    (staff || []).forEach(x => { const e = t[x.name] || t[x.name.split(' ')[0]] || {}; if (e.status !== 'removed') out.push({ ...x, title: e.title || x.title || '', kind: e.kind || 'employee', color: e.color || x.color }); });
    Object.entries(t).forEach(([n, e]) => { if (e.status === 'removed' || out.some(x => x.name === n || x.name.split(' ')[0] === n)) return;
      out.push({ name: n, title: e.title || '', kind: e.kind || 'employee', color: e.color || '', added: true }); });
    out.forEach(x => { if (!x.color) x.color = NP_PALETTE[out.indexOf(x) % NP_PALETTE.length]; });
    out.forEach(x => { const l = typeof npLookFor === 'function' && npLookFor(x.name); if (l) { x.defaultColor = x.color; x.color = l.color; x.picked = true; } });   // Make it yours
    const c = {}; out.forEach(x => { c[x.name.toLowerCase()] = x.color; c[x.name.split(' ')[0].toLowerCase()] = x.color; });
    // First names only count when nobody else on the team shares them
    out.forEach(x => { const f = x.name.split(' ')[0].toLowerCase(); if (out.filter(y => y.name.split(' ')[0].toLowerCase() === f).length > 1) delete c[f]; });
    NP_PEOPLE_C = c; try { localStorage.setItem('np-people-c', JSON.stringify(c)); } catch {}
    return out;
  })());
}
async function npRemovedSet() { const t = await npTeam(); return new Set(Object.entries(t).filter(([, v]) => v.status === 'removed').map(([k]) => k.toLowerCase())); }
const npIsRemoved = (removed, name) => { if (!name) return false; const n = String(name).toLowerCase(); return removed.has(n) || [...removed].some(r => r.split(' ')[0] === n || n.split(' ')[0] === r); };

// ── Software: one row per app. Same name = one row; apps you mark "same as" another fold into it too (store software-merge).
// merges = { 'acrobat reader': 'Adobe Acrobat Pro', 'x|y': false (not the same, stop suggesting) }
function npSoftwareMerge(all, edits = {}, merges = {}, removedSet = new Set()) {
  const to = k => { let n = k, seen = new Set(); while (typeof merges[n] === 'string' && !seen.has(n)) { seen.add(n); n = merges[n].trim().toLowerCase(); } return n; };
  const by = {};
  all.forEach(r => {
    const own = String(r.name || '').trim(), k = to(own.toLowerCase());
    const m = by[k] || (by[k] = { name: '', people: new Set(), used: new Set(), vendors: new Set(), cats: new Set(), statuses: [], monthly: 0, renewal: null, mine: false, notes: [], also: new Set() });
    if (own.toLowerCase() === k) m.name = m.name || own; else m.also.add(own);
    String(r.owner || '').split(',').map(x => x.trim()).filter(x => x && !/needs owner/i.test(x)).forEach(x => m.people.add(x));
    if (r.used_at && r.used_at !== 'TBD') m.used.add(r.used_at);
    if (r.vendor) m.vendors.add(r.vendor); if (r.category) m.cats.add(r.category);
    if (r.status) m.statuses.push(r.status); m.monthly += Number(r.monthly) || 0;
    if (r.renewal && (!m.renewal || r.renewal < m.renewal)) m.renewal = r.renewal;
    if (r.notes) m.notes.push(r.notes); if (r.mine) m.mine = true;
  });
  const pick = st => st.includes('In service') ? 'In service' : st.includes('Historical') ? 'Historical' : (st.filter(x => !/renewal/i.test(x))[0] || st[0] || '');
  const EDITABLE = ['category', 'owner', 'vendor', 'status', 'used_at', 'monthly', 'renewal', 'notes'];
  return Object.entries(by).map(([k, m]) => {
    if (!m.name) m.name = (Object.values(merges).find(v => typeof v === 'string' && v.trim().toLowerCase() === k) || [...m.also][0] || k).trim();
    m.also.delete(m.name);
    const people = [...m.people], e = edits[m.name.toLowerCase()] || {};
    let owner = e.owner !== undefined ? e.owner : (people.length === 1 ? people[0] : '');
    if (npIsRemoved(removedSet, owner)) owner = '';
    const r = { name: m.name, owner, users: people.filter(p => p !== owner).join(', '), used_at: [...m.used].join(', '), vendor: [...m.vendors].join(', '),
      category: [...m.cats].join(', '), status: pick(m.statuses), monthly: m.monthly, renewal: m.renewal, mine: m.mine, notes: m.notes.join(' · '), also: [...m.also].sort() };
    EDITABLE.forEach(f => { if (e[f] !== undefined && f !== 'owner') r[f] = f === 'monthly' ? Number(e[f]) || 0 : e[f]; });
    if (e.name) r.display = e.name;
    r.rn = npRenewalStatus(r);
    return r;
  }).sort((a, b) => a.name.localeCompare(b.name));
}
async function npSoftwareList(raw) {
  const [edits, merges, removed] = await Promise.all([npStoreGet('software-edits').catch(() => ({})), npStoreGet('software-merge').catch(() => ({})), npRemovedSet().catch(() => new Set())]);
  return npSoftwareMerge(raw || await npData('software'), edits || {}, merges || {}, removed);
}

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
function npAsk({ title, text, input, value, buttons }) {
  return new Promise(done => {
    const el = document.createElement('div'); el.className = 'np-ask';
    el.innerHTML = `<div class="np-ask-box" role="dialog" aria-modal="true" aria-labelledby="np-ask-t"><h3 id="np-ask-t">${npEsc(title)}</h3>${text ? `<p class="note">${npEsc(text)}</p>` : ''}
      ${input ? `<textarea class="pol-in" rows="3" placeholder="${npEsc(input)}">${npEsc(value || '')}</textarea>` : ''}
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

// Satisfaction survey: when a close won't send one on its own (the close email is off, or you opened the ticket), ask.
// On for everyone by default (Settings: ask_survey). Each tech can say "Don't ask me" (profile menu turns it back on).
async function npAskSurvey(t) {
  if (!t || !t.customer_email || !NP_HD || NP_HD.ask_survey === false) return;
  if (NP_HD.feedback_email && NP_HD.live && !t.tech_opened) return;   // it goes on its own
  if (await npSurveyOff()) return;
  const first = String(t.customer_name || '').split(/\s+/)[0] || 'them';
  const r = await npAsk({ title: `Send ${first} a satisfaction survey?`, text: 'One short email from the helpdesk: the ticket is closed, how did it go, three faces to tap. It goes out within about 10 minutes.', buttons: [['off', "Don't ask me"], ['', 'Not now'], ['go', 'Send survey', 1]] });
  if (r.pick === 'off') { await npSurveySet(true); return npAsk({ title: "Okay, it won't ask", text: 'Turn it back on from your profile menu: your initials, bottom left.', buttons: [['', 'OK', 1]] }); }
  if (r.pick !== 'go') return;
  const sb = await npSb(), { error } = await sb.from('feedback_requests').insert({ ticket_id: t.id, requested_by: String(NP_CONFIG.user.email || '').toLowerCase() });
  if (error && !/duplicate/i.test(error.message)) npAsk({ title: 'Survey not sent', text: error.message, buttons: [['', 'OK', 1]] });
}

// ── Who's here: the IT team, live, on every page. A green dot in the top bar for each person with Northpoint open. ──
// Only right now: nothing is stored, so there's no history of who was on when. 15 quiet minutes and your dot goes out until you're back.
// One shared channel. The Tickets page adds which ticket you have open (npHereSet), so two people don't answer the same one.
const npSameTech = (a, b) => { const w = s => String(s || '').trim().toLowerCase().split(/\s+/), x = w(a), y = w(b); return !!x[0] && x[x.length - 1] === y[y.length - 1] && x[0][0] === y[0][0]; };   // Rogi, Rogich
const npOnTeam = (name, staff) => (staff || []).find(p => npSameTech(p.name, name));
let npHereCh = null, npHereState = {}, npHereMine = { page: '', ticket: null }, npHereAway = false, npHereLast = Date.now(), npHereStaff = [];
const npHereFns = [];
// One entry per person: the tab they used last
const npHereList = () => Object.values(npHereState).map(l => [...l].sort((a, b) => (b.at || 0) - (a.at || 0))[0]).filter(p => p && p.email);
const npHereFind = name => npHereList().find(p => npSameTech(p.name, name));
const npHereWhere = p => p.ticket ? `on #${p.ticket}` : p.page ? `in ${p.page}` : 'here';
// Everyone with this ticket open, in any tab
const npHereOn = id => Object.values(npHereState).map(l => l.find(p => p.ticket === id)).filter(p => p && p.email !== NP_CONFIG.user.email);
function npHereTrack() {
  if (!npHereCh || npHereAway) return; const u = NP_CONFIG.user, name = u.fullName || String(u.email || '').split('@')[0];
  npHereCh.track({ email: u.email, name, color: npPersonColor(npOnTeam(name, npHereStaff) || { name }), ...npHereMine, at: Date.now() }).catch(() => {});
}
function npHereSet(x) { npHereMine = { ...npHereMine, ...x }; npHereTrack(); }
async function npHereStart(page) {
  if (typeof NP_HOSTED === 'undefined' || !NP_HOSTED || npHereCh || !npCan(1) || !NP_CONFIG.user.email) return;
  npHereMine.page = page || '';
  try {
    const [sb, staff] = await Promise.all([npSb(), npPeople().catch(() => [])]); npHereStaff = staff;
    npHereCh = sb.channel('np-here', { config: { presence: { key: NP_CONFIG.user.email } } });
    npHereCh.on('presence', { event: 'sync' }, () => { npHereState = npHereCh.presenceState(); npHereDraw(); npHereFns.forEach(f => f()); }).subscribe(s => { if (s === 'SUBSCRIBED') npHereTrack(); });
    const back = () => { const was = npHereLast; npHereLast = Date.now(); if (npHereAway || npHereLast - was > 60e3) { npHereAway = false; npHereTrack(); } };
    ['pointerdown', 'pointermove', 'keydown', 'scroll'].forEach(e => addEventListener(e, back, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') back(); });
    setInterval(() => { if (!npHereAway && Date.now() - npHereLast > 15 * 60e3) { npHereAway = true; npHereCh.untrack().catch(() => {}); } }, 30e3);
  } catch (e) { console.warn('who is here: ' + e.message); }
}
function npHereDraw() {
  const el = document.getElementById('np-team'), m = document.getElementById('np-team-m'); if (!el) return;
  const me = NP_CONFIG.user.email, list = npHereList().sort((a, b) => (a.email === me) - (b.email === me) || a.name.localeCompare(b.name));   // you're always last
  const sig = JSON.stringify(list.map(p => [p.email, p.page, p.ticket])); if (el.dataset.sig === sig) return; el.dataset.sig = sig;
  const say = p => `${p.email === me ? 'You' : p.name}, ${npHereWhere(p)}`, had = el.contains(document.activeElement) && document.activeElement.dataset.e;
  el.innerHTML = list.map(p => `<button type="button" class="np-tm" data-e="${npEsc(p.email)}" style="--c:${npEsc((typeof npLookByEmail === 'function' && (npLookByEmail(p.email) || {}).color) || p.color || '#64748b')}" aria-label="${npEsc(say(p))}. Open card"${npTipAttr(say(p))}>${npEsc(npInitials(p.name))}${typeof npPhotoImg === 'function' ? npPhotoImg(p.name, p.email) : ''}<i></i></button>`).join('');
  el.querySelectorAll('.np-tm').forEach((b, i) => b.onclick = () => npCard(list[i].name));
  if (had) [...el.children].find(b => b.dataset.e === had)?.focus();
  // Phone: the dot and a count by the logo; tap for the list
  m.hidden = !list.length; m.innerHTML = `<i></i>${list.length}`; m.setAttribute('aria-label', `${list.length} on Northpoint now`);
  m.onclick = e => { e.stopPropagation(); npHereSheet(list); };
}
function npHereSheet(list) {
  const el = document.createElement('div'); el.className = 'np-ask';
  el.innerHTML = `<div class="np-ask-box" role="dialog" aria-modal="true" aria-labelledby="np-hs-t"><h3 id="np-hs-t">On Northpoint now</h3><div class="np-hs">${list.map((p, i) => `<button type="button" data-i="${i}"><span class="np-tm" style="--c:${npEsc(p.color || '#64748b')}">${npEsc(npInitials(p.name))}<i></i></span><b>${npEsc(p.name)}</b><small>${npEsc(npHereWhere(p))}</small></button>`).join('')}</div><div class="np-ask-btns"><button type="button" class="pol-btn" data-x>Close</button></div></div>`;
  const end = () => el.remove(); el.onclick = e => { const b = e.target.closest('[data-i]'); if (b) { end(); npCard(list[+b.dataset.i].name); } else if (e.target === el || e.target.closest('[data-x]')) end(); };
  el.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') end(); };
  document.body.appendChild(el); el.querySelector('[data-x]').focus();
}

// ── Check-ins due: asked when you open Overview or Tickets, one ticket at a time. Nothing goes out without your OK. ──
// Send check-in: the relay emails it, then the usual auto-close. Still active: back to Active, nothing sent.
// Then (Settings: thanks_ask) tickets still open after a plain "thanks!": Close it, or Still working (a note on the ticket; asks again in 5 workdays).
// Not now: on to the next one; that ticket asks again tomorrow (per device). force: opened by hand from the Pending tab.
// Nudge: your own words, as a normal reply. The ticket stays Pending and nothing closes it on its own.
let npCheckinsOpen = false;
// Who stays copied on replies: the last CC on the ticket, minus the customer, you and our own mailboxes
const npCcList = (t, me) => {
  const skip = new Set([String(t.customer_email || '').toLowerCase(), String(me || '').toLowerCase()]);
  const last = [...(t.threads || [])].filter(h => (h.cc || []).length).sort((a, b) => new Date(b.at) - new Date(a.at))[0];
  return [...new Set(((last && last.cc) || []).map(e => String(e).trim().toLowerCase()).filter(e => e && !skip.has(e) && !/^(it|it_alerts|it_logs|it_invoices|security|support)@/.test(e)))];
};
// Emails Northpoint writes for a tech to send or edit. Shared by the page that sends each one and Settings > Emails.
const npMail = () => import('/assets/emails.js?v=' + (window.NP_MAIL_V || ''));   // the relay's own templates (server/emails.mjs)
const npAndList = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const npAckText = (first, labels, names) => `Hi ${first},\n\nWe're on it. We've started removing ${npAndList(labels)} access for ${npAndList(names)}.\n\nYou'll get a confirmation with the details once ${names.length > 1 ? "they're all" : "it's"} done.`;
const npAccessReceiptText = (first, list, on, day) => `Hi ${first},\n\n${on ? `All set. Here's what's ready:` : `All done. Here's what was removed:`}\n\n` + list.map(r => `${r.name}${r.email ? ` (${r.email})` : ''}\n` + r.checks.map(c => `- ${c.label}: ${c.verb || 'removed'} ${day(c.done_at)} by ${c.done_name || c.done_by}`).join('\n')).join('\n\n') + `\n\n${on ? 'Let us know if they need anything else.' : 'Let us know if they had access anywhere else.'}`;
const npOrderReceiptText = (first, what, forWho, at, by) => `Hi ${first},\n\n${what || 'Your equipment'}${forWho ? ` for ${forWho}` : ''} was delivered ${new Date(at).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}${by ? `, set up by ${by}` : ''}.\n\nReply here if you have any questions.\n\nThank you,`;
async function npCheckins({ force = false } = {}) {
  if (typeof NP_HOSTED === 'undefined' || !NP_HOSTED || npCheckinsOpen) return;
  const key = 'np-checkins-later', today = npISO(new Date()), me = String(NP_CONFIG.user.email || '').toLowerCase();
  let later = []; try { const v = JSON.parse(localStorage.getItem(key)); if (v && v.d === today) later = v.ids || []; } catch {}
  npCheckinsOpen = true;
  try {
    const sb = await npSb(), { data: f } = await sb.from('datasets').select('name,data').in('name', ['pending-followup', 'helpdesk-settings']);
    const get = n => ((f || []).find(x => x.name === n) || {}).data || {}, d = get('pending-followup'), cfg = get('helpdesk-settings');
    const mine = k => (k === 'ask' ? d.on : cfg.thanks_ask !== false) ? (d[k] || []).filter(x => me && x.tech_email === me && (force || !later.includes(x.id))) : [], due = mine('ask'), asked = force ? [] : npWrapGet().asked, done = mine('thanks').filter(x => !asked.includes(x.id));   // the wrap-up already asked today
    if (!due.length && !done.length) return;
    const { data } = await sb.from('tickets').select('id,number,subject,status,customer_name,customer_email,assignee_name,tech_opened,threads').in('id', [...due, ...done].map(x => x.id)).in('status', ['active', 'pending']);
    const got = (data || []).map(t => ({ t, last: (t.threads || []).filter(h => h.type !== 'note' && h.type !== 'lineitem').sort((a, b) => new Date(b.at) - new Date(a.at))[0] })).filter(x => x.last);
    const list = [...got.filter(x => x.t.status === 'pending' && due.some(y => y.id === x.t.id) && x.last.by_type === 'tech' && !(d.at && new Date(x.last.at) > new Date(d.at)) && !x.last.body.includes('Checking in on this ticket. Is it still an issue?')).map(x => ({ ...x, days: due.find(y => y.id === x.t.id).days })),
      // The thanks the relay saw is still the last word, and nobody has added a note since
      ...got.flatMap(x => { const th = done.find(y => y.id === x.t.id); return th && x.t.status === 'active' && x.last.at === th.at && !(x.t.threads || []).some(h => h.type === 'note' && h.by_type === 'tech' && h.at > d.at) ? [{ ...x, days: th.days, thanks: th }] : []; })];
    for (let i = 0; i < list.length; i++) {
      const { t, days, last, thanks } = list[i], name = t.customer_name || t.customer_email || 'them';
      const ours = thanks && (t.threads || []).filter(h => h.by_type === 'tech' && (h.type === 'message' || h.type === 'customer')).sort((a, b) => new Date(b.at) - new Date(a.at))[0];
      const cc = npCcList(t, me);
      const pick = await new Promise(done => {
        const el = document.createElement('div'); el.className = 'np-ask';
        el.innerHTML = `<div class="np-ask-box np-ci" role="dialog" aria-modal="true" aria-labelledby="np-ci-t">
          <div class="np-ci-n">${thanks ? 'They said thanks' : 'Check-in due'}${list.length > 1 ? ` · ${i + 1} of ${list.length}` : ''}</div>
          <h3 id="np-ci-t">${thanks ? 'All done?' : "Who's waiting on who?"}</h3>
          <a class="np-ci-s" href="/helpdesk/?open=${t.id}"><b>${npEsc(name)}</b> · #${t.number} ${npEsc(t.subject || '(no subject)')}</a>
          ${thanks ? `${ours ? `<div class="np-ci-l">We said:</div><blockquote>${npEsc(String(ours.body || '').slice(0, 1200))}</blockquote>` : ''}
          <div class="np-ci-l">They said, ${npEsc(npAgo(thanks.at))}:</div><blockquote>${npEsc(String(thanks.body || '').slice(0, 300))}</blockquote>`
          : `<div class="np-ci-l">The last message was ours, ${days} workdays in Pending:</div>
          <blockquote>${npEsc(String(last.body || '').slice(0, 1200))}</blockquote>
          <details class="np-ci-see"><summary>See the check-in email</summary><blockquote>Loading…</blockquote></details>
          <form class="np-ci-nudge" hidden><textarea class="pol-in" rows="5" maxlength="9000" aria-label="Your nudge to ${npEsc(name)}" placeholder="In your own words"></textarea>
            ${cc.length ? `<p class="np-ci-cc">CC ${npEsc(cc.join(', '))}</p>` : ''}
            <div class="np-ask-btns"><button type="button" class="pol-btn np-ci-back">Back</button><button type="submit" class="pol-btn primary">Send nudge</button></div></form>`}
          <p class="np-ci-e" role="alert" hidden></p>
          <div class="np-ask-btns np-ci-main"><button type="button" class="pol-btn np-ci-x" data-v="">Not now</button>
            ${thanks ? `<button type="button" class="pol-btn" data-v="keep" data-tip="Adds a note to the ticket. Asks again in 5 workdays if it goes quiet.">Still working</button>
            <button type="button" class="pol-btn primary" data-v="close">Close it</button>`
            : `<button type="button" class="pol-btn" data-v="owe" data-tip="Sends nothing. Moves the ticket back to Active.">Still active</button>
            <button type="button" class="pol-btn np-ci-go" data-tip="You know they still need it. Write your own words. It stays Pending and never closes on its own.">Nudge…</button>
            <button type="button" class="pol-btn primary" data-v="send" data-tip="Asks if it's still an issue. Closes if they don't answer by the date in the email.">Send check-in</button>`}</div></div>`;
        const end = v => { el.remove(); document.querySelectorAll('.np-tip.on').forEach(x => x.classList.remove('on')); done(v); };
        const save = async (v, row) => {
          el.querySelectorAll('button').forEach(x => x.disabled = true);
          const { error } = await sb.from('ticket_actions').insert(row);
          if (!error) return end(v);
          const e = el.querySelector('.np-ci-e'); e.hidden = false; e.textContent = `Not saved: ${error.message}`;
          el.querySelectorAll('button').forEach(x => x.disabled = false);
        };
        el.querySelectorAll('[data-v]').forEach(b => b.onclick = () => {
          const v = b.dataset.v; if (!v) return end('');
          return save(v, v === 'close' ? { ticket_id: t.id, kind: 'status', value: 'closed' } : v === 'keep' ? { ticket_id: t.id, kind: 'note', body: 'Still working on this.' } : v === 'send' ? { ticket_id: t.id, kind: 'reply', body: 'Check-in email', data: { checkin: true } } : { ticket_id: t.id, kind: 'status', value: 'active' });
        });
        const nf = el.querySelector('.np-ci-nudge'), nt = nf && nf.querySelector('textarea'), see = el.querySelector('.np-ci-see');
        const nudging = on => { nf.hidden = !on; el.querySelector('.np-ci-main').hidden = see.hidden = on; el.querySelector('.np-ci-e').hidden = true;
          document.querySelectorAll('.np-tip.on').forEach(x => x.classList.remove('on')); (on ? nt : el.querySelector('.np-ci-go')).focus(); };
        if (nf) {
          el.querySelector('.np-ci-go').onclick = () => nudging(true);
          nf.querySelector('.np-ci-back').onclick = () => nudging(false);   // what you wrote stays in the box
          nf.onsubmit = e => { e.preventDefault(); const body = nt.value.trim(); if (!body) return nt.focus(); if (!nf.querySelector('[type=submit]').disabled) save('nudge', { ticket_id: t.id, kind: 'reply', body, ...(cc.length ? { data: { cc } } : {}) }); };
          see.ontoggle = async () => { if (!see.open) return; const q = see.querySelector('blockquote');
            try { const m = await npMail(); q.textContent = m.checkin(String(t.customer_name || '').split(/\s+/)[0], +cfg.followup_close || 2); } catch { q.textContent = "Couldn't load it. It's in Settings, under Emails."; } };
        }
        el.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { if (nf && !nf.hidden) nudging(false); else end(''); }
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && nf && !nf.hidden) { e.preventDefault(); nf.requestSubmit(); } };
        document.body.appendChild(el); el.querySelector('.np-ci-x').focus();   // never land on Send
      });
      if (!pick || pick === 'nudge') { later.push(t.id); try { localStorage.setItem(key, JSON.stringify({ d: today, ids: later })); } catch {} }
      npWrapAsked([t.id]);
      if (pick === 'close') await npAskSurvey(t);
    }
  } catch (e) { console.warn('check-ins: ' + e.message); }
  finally { npCheckinsOpen = false; }
}

// ── End-of-day wrap-up (Settings: wrap_ask): in the last business hour, the open tickets you replied to today, in one list ──
// Close it, or Still working (saved on this device; asks again only after you reply again). Missed it or left some? Those show the next
// workday, once, before the last hour. Never a ticket another pop-up asked about today. Waits while you're typing or have a ticket open.
const npWrapGet = () => { let v = {}; try { v = JSON.parse(localStorage.getItem('np-wrap')) || {}; } catch {} const d = npISO(new Date()); return { d, seen: v.seen || [], ans: v.ans || {}, asked: v.d === d ? v.asked || [] : [] }; };
const npWrapPut = v => { try { v.ans = Object.fromEntries(Object.entries(v.ans).filter(([, at]) => Date.now() - new Date(at) < 14 * 864e5)); v.seen = v.seen.slice(-6); localStorage.setItem('np-wrap', JSON.stringify(v)); } catch {} };
const npWrapAsked = ids => { const v = npWrapGet(); v.asked = [...new Set([...v.asked, ...ids])]; npWrapPut(v); };
// -> { key, from, to, title } for right now, or null (day off)
function npWrapWhen(now = new Date()) {
  if (!NP_HOURS.days.includes(now.getDay())) return null;
  const day = new Date(now); day.setHours(0, 0, 0, 0);
  if (now.getHours() + now.getMinutes() / 60 >= NP_HOURS.end - 1) return { key: 'e' + npISO(day), from: day, to: now, title: 'Before you go: any of these done?' };
  const prev = new Date(day); let n = 0; do { prev.setDate(prev.getDate() - 1); n++; } while (!NP_HOURS.days.includes(prev.getDay()));
  return { key: 'm' + npISO(day), from: prev, to: day, title: `Any of these done ${n === 1 ? 'yesterday' : 'since ' + prev.toLocaleDateString('en-US', { weekday: 'long' })}?` };
}
const npWrapBusy = () => document.visibilityState !== 'visible' || npCheckinsOpen || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') || (document.activeElement || {}).isContentEditable
  || [...document.querySelectorAll('[aria-modal="true"]')].some(x => x.getClientRects().length);
async function npWrap() {
  if (typeof NP_HOSTED === 'undefined' || !NP_HOSTED || npWrapBusy()) return;
  await npHoursLoad();
  const w = npWrapWhen(); if (!w || npWrapGet().seen.includes(w.key) || npWrapBusy()) return;
  npCheckinsOpen = true;
  try {
    const sb = await npSb(), me = String(NP_CONFIG.user.email || '').toLowerCase();
    const { data: ds } = await sb.from('datasets').select('name,data').in('name', ['tickets-sync', 'helpdesk-settings']);
    const get = n => ((ds || []).find(x => x.name === n) || {}).data || {};
    const my = (get('tickets-sync').users || []).find(u => me && u.email === me);
    if (!my || get('helpdesk-settings').wrap_ask === false) return;
    const [{ data, error }, { data: acts }, { data: orders }] = await Promise.all([
      sb.from('tickets').select('id,number,subject,status,customer_name,customer_email,assignee_id,tech_opened,threads').eq('status', 'active').eq('assignee_id', my.id).gte('last_activity_at', w.from.toISOString()),
      sb.from('ticket_actions').select('ticket_id,value').eq('kind', 'status').is('done_at', null),   // closed a second ago: the relay hasn't caught up
      sb.from('orders').select('ticket_id').not('ticket_id', 'is', null).not('stage', 'in', '(delivered,cancelled)')]);   // waiting on a delivery
    if (error) throw error;
    const v = npWrapGet(), skip = new Set([...v.asked, ...(acts || []).map(a => a.ticket_id), ...(orders || []).map(o => o.ticket_id)]);
    const list = (data || []).filter(t => !skip.has(t.id)).map(t => ({ t, at: (t.threads || []).filter(h => h.type === 'message' && h.by_type === 'tech' && h.by === my.name && !String(h.body || '').includes('Checking in on this ticket. Is it still an issue?')).map(h => h.at).sort((a, b) => new Date(b) - new Date(a))[0] }))
      .filter(x => x.at && new Date(x.at) >= w.from && new Date(x.at) < w.to && v.ans[x.t.id] !== x.at).sort((a, b) => new Date(a.at) - new Date(b.at));
    if (!list.length) { if (w.key[0] === 'm') { v.seen.push(w.key); npWrapPut(v); } return; }
    npCheckinsOpen = false; if (npWrapBusy()) return; npCheckinsOpen = true;   // they started something while this loaded
    const closed = [], time = at => { const d = new Date(at), t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); return w.key[0] === 'e' ? t : d.toLocaleDateString('en-US', { weekday: 'short' }) + ' ' + t; };
    await new Promise(done => {
      const el = document.createElement('div'); el.className = 'np-ask'; let left = list.length;
      el.innerHTML = `<div class="np-ask-box np-ci" role="dialog" aria-modal="true" aria-labelledby="np-wr-t">
        <h3 id="np-wr-t">${npEsc(w.title)}</h3>
        <ul class="np-wr">${list.map(({ t, at }, i) => `<li><a href="/helpdesk/?open=${t.id}"><b>${npEsc(t.customer_name || t.customer_email || 'No name')}</b> · ${npEsc(t.subject || '(no subject)')}<small>#${t.number} · you replied ${npEsc(time(at))}</small></a>
          <span class="np-wr-b"><button type="button" class="pol-btn" data-i="${i}" data-w="keep">Still working</button><button type="button" class="pol-btn" data-i="${i}" data-w="close">Close it</button></span></li>`).join('')}</ul>
        <p class="np-ci-e" role="alert" hidden></p>
        <div class="np-ask-btns"><button type="button" class="pol-btn np-ci-x">Not now</button></div></div>`;
      let ended = false;
      const end = () => { if (ended) return; ended = true; el.remove(); const s = npWrapGet(); s.seen.push(w.key); npWrapPut(s); npWrapAsked(list.map(x => x.t.id)); done(); };
      el.querySelectorAll('[data-w]').forEach(b => b.onclick = async () => {
        const { t, at } = list[+b.dataset.i], row = b.parentElement, e = el.querySelector('.np-ci-e'), btns = [...row.children]; e.hidden = true;
        btns.forEach(x => x.disabled = true);
        if (b.dataset.w === 'close') {
          const { error } = await sb.from('ticket_actions').insert({ ticket_id: t.id, kind: 'status', value: 'closed' });
          if (error) { e.hidden = false; e.textContent = `#${t.number} not closed: ${error.message}`; btns.forEach(x => x.disabled = false); return; }
          closed.push(t);
        }
        const s = npWrapGet(); s.ans[t.id] = at; npWrapPut(s);
        row.textContent = b.dataset.w === 'close' ? 'Closed' : 'Still working';
        if (!--left) return setTimeout(end, 500);
        el.querySelector('.np-ci-x').focus();
      });
      el.querySelector('.np-ci-x').onclick = end;
      el.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') end(); };
      document.body.appendChild(el); el.querySelector('.np-ci-x').focus();   // never land on Close it
    });
    for (const t of closed) await npAskSurvey(t);
  } catch (e) { console.warn('wrap-up: ' + e.message); }
  finally { npCheckinsOpen = false; }
}
// Overview and Tickets, once loaded: check now, then every 5 minutes for a page left open
function npWrapStart() { npWrap(); setInterval(npWrap, 5 * 60e3); }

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
// No reply needed: work to do, but nobody waiting on an answer (HR's weekly report, vendor notices). The Response clock stops; Resolution still counts.
// One ticket, or every email like it: same sender, same subject with numbers and dates ignored.
const npSubjKey = s => String(s || '').toLowerCase().replace(/^\s*((re|fwd?|fw)\s*:\s*)+/, '').replace(/[\d#\/:.,-]+/g, ' ').replace(/\s+/g, ' ').trim();
async function npNoReplyLoad() { const [s, f] = await Promise.all([npStoreGet('noreply'), npStoreGet('fyi-act').catch(() => null)]); return { ids: (s && s.ids) || {}, rules: (s && s.rules) || [], act: (f && f.ids) || {} }; }
// FYI (relay sets tickets.fyi): IT wasn't addressed, it came through a list. Off the board and the clocks until someone says Act on this.
const npFyi = (t, nr) => !!(t && t.fyi && !((nr && nr.act) || {})[t.id]);
async function npFyiAct(t, by) { const s = (await npStoreGet('fyi-act')) || {}, ids = { ...(s.ids || {}), [t.id]: { by, at: new Date().toISOString() } }; if (!(await npStorePut('fyi-act', { ids }))) throw new Error('save'); return ids; }
const npNoReplyRule = (t, nr) => { const e = String(t.customer_email || '').toLowerCase(), k = npSubjKey(t.subject); return (nr.rules || []).find(r => r.from === e && r.subj === k) || null; };
const npNoReply = (t, nr) => !!(t && nr && ((nr.ids || {})[t.id] || npNoReplyRule(t, nr) || npFyi(t, nr)));
async function npNoReplySet(t, on, by, every) {
  const s = (await npStoreGet('noreply')) || {}, ids = { ...(s.ids || {}) }, at = new Date().toISOString();
  const e = String(t.customer_email || '').toLowerCase(), k = npSubjKey(t.subject);
  let rules = [...(s.rules || [])];
  if (on) { ids[t.id] = ids[t.id] || { by, at }; if (every && e && k && !rules.some(r => r.from === e && r.subj === k)) rules.push({ from: e, subj: k, by, at, example: t.number }); }
  else { delete ids[t.id]; rules = rules.filter(r => !(r.from === e && r.subj === k)); }
  if (!(await npStorePut('noreply', { ids, rules }))) throw new Error('save');
  return { ids, rules };
}
async function npFoundSet(id, on, by) {
  const s = await npStoreGet('found'), ids = { ...((s && s.ids) || {}) };
  if (on) ids[id] = ids[id] || { by, at: new Date().toISOString() }; else delete ids[id];
  await npStorePut('found', { ids }); return ids;
}

// ── Orders (equipment): stages, the tracking strip, carrier links ──
const NP_OFF_DEFAULT = [{ key: 'pcc', label: 'PCC', verb: 'removed', duty: 'pcc' }, { key: 'gw', label: 'Google Workspace', verb: 'suspended', duty: 'google' }];
// Who does what (Settings): an owner, a backup and a second backup for each duty. Blank is fine: the step goes to whoever has the ticket.
const NP_DUTIES = [['pcc', 'PCC accounts'], ['ad', 'Active Directory'], ['google', 'Google accounts and groups'], ['doclink', 'DocLink and GP'], ['orders', 'Equipment orders'], ['mobile', 'iPads and cellphones'], ['phones', 'Desk phones and efax'],
  ['cameras', 'Cameras'], ['printers', 'Printers'], ['network', 'Internet and network'], ['legal', 'Legal holds'], ['software', 'New software'], ['kb', 'Knowledge base']];
const npOffRaw = async () => { try { const d = await npStoreGet('offboard-checks'); return d && Array.isArray(d.items) && d.items.length ? d.items : NP_OFF_DEFAULT; } catch { return NP_OFF_DEFAULT; } };
const npOffDuty = c => c.duty ?? ({ pcc: 'pcc', gw: 'google' })[c.key] ?? '';
async function npDuties(raw) {
  const [d, items] = await Promise.all([npStoreGet('duties').catch(() => null), raw || npOffRaw()]), saved = (d && d.duties) || null;
  return NP_DUTIES.map(([key, name]) => { const x = (saved || []).find(y => y.key === key) || {};
    // Until Who does what is saved once, a name set on the old checklist still counts
    return { key, name, owner: x.owner || (!saved && (items.find(c => npOffDuty(c) === key) || {}).owner) || null, backup: x.backup || null, backup2: x.backup2 || null }; });
}
// The offboarding checklist, with each step's people filled in from its duty
async function npOffChecks() {
  const raw = await npOffRaw(), D = await npDuties(raw);
  return raw.map(c => { const d = D.find(x => x.key === npOffDuty(c)) || {}; return { ...c, duty: npOffDuty(c), dutyName: d.name || '', owner: d.owner || null, backup: d.backup || null, backup2: d.backup2 || null }; });
}
// ── Ticket workflows: a checklist that rides on a ticket. Each step records who ticked it and when, and posts a note to
// FreeScout as that person, so credit follows the work, not the assignee. Step lists live in store-flows (Settings, Workflows).
// type = the ticket type (batch key) picking the workflow sets. match = words that make Northpoint suggest it. days = workdays after start.
// Ticket types, one list for every page (the relay's TYPE_KEYS matches it). 'people' is the old combined type: still shown on tickets that have it.
const NP_TYPES = [['pw', 'Password resets', 'UKG, Relias, GP, email and other logins'], ['off', 'Offboarding', 'Someone is leaving: remove their access'], ['on', 'Onboarding', 'Someone is starting: accounts, access, equipment'], ['people', 'Onboarding & offboarding', 'Older tickets, before these were two types'],
  ['ws', 'Google Workspace', 'Email, groups, Drive, signatures, security alerts'], ['ad', 'Windows & AD', 'Domain logins, computer names, network drives'],
  ['pcc', 'PCC', 'PointClickCare'], ['apps', 'Other apps', 'GP, DocLink, UKG, Adobe and the rest'], ['dev', 'Devices & printers', 'Computers, printers, iPads, cameras'],
  ['net', 'Network', 'Internet, Wi-Fi, VPN, firewall rules'], ['ph', 'Phones & fax', 'Desk phones, cell lines, fax, TPx'], ['buy', 'Ordering', 'Purchases, renewals, invoices, vendors'],
  ['legal', 'Legal & records', 'Litigation holds, discovery requests, records requests'], ['it', 'Internal IT', 'Our own projects and upkeep'], ['unk', 'Unsorted', 'Not sure yet'], ['done', 'Likely done', 'The last message looks like a thank-you, auto-reply, test or spam. Check and close.']];
const NP_FLOW_TYPES = NP_TYPES.filter(([k]) => !['people', 'unk', 'done'].includes(k));
const NP_FLOWS_DEFAULT = [{ key: 'legal', name: 'Legal hold', type: 'legal', icon: 'scale', match: 'discovery, litigation, legal hold, subpoena, preservation, records request', steps: [
  { key: 'hold', label: 'Hold placed in Vault', days: 1 },
  { key: 'search', label: 'Search run, counts checked', days: 2 },
  { key: 'export', label: 'Export downloaded, checksum saved', days: 3 },
  { key: 'share', label: 'Shared with legal (Viewer, Restricted)', days: 3 },
  { key: 'pst', label: 'PST opened in their Outlook (a copy)', days: 5 },
  { key: 'confirm', label: 'Legal confirmed they have it', days: 7 },
  { key: 'revoke', label: "Legal's access to the export removed", days: 8 }] }];
async function npFlows() { try { const d = await npStoreGet('flows'); return d && Array.isArray(d.flows) && d.flows.length ? d.flows : NP_FLOWS_DEFAULT; } catch { return NP_FLOWS_DEFAULT; } }
// The workflow a ticket looks like, from its subject and first lines (null when nothing matches)
function npFlowSuggest(t, flows) {
  const txt = `${t.subject || ''} ${t.preview || ''}`.toLowerCase();
  return (flows || []).find(f => String(f.match || '').split(',').map(w => w.trim().toLowerCase()).filter(Boolean).some(w => txt.includes(w))) || null;
}
// n workdays after a moment (the days set in Settings > Business hours; Mon-Fri if not loaded)
function npAddWorkdays(from, n) {
  const days = (typeof NP_HOURS !== 'undefined' && NP_HOURS && NP_HOURS.days) || [1, 2, 3, 4, 5], d = new Date(from);
  let left = Math.max(0, Math.round(+n || 0)), guard = 0;
  while (left > 0 && guard++ < 400) { d.setDate(d.getDate() + 1); if (days.includes(d.getDay())) left--; }
  return d;
}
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
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < 8; i++) {   // the first frames can be all black: wait up to ~2.5s for a real one
      await new Promise(r => setTimeout(r, 300));
      c.width = v.videoWidth; c.height = v.videoHeight; if (!c.width) continue;
      g.drawImage(v, 0, 0);
      if (!npAllBlack(c)) break;
    }
    stream.getTracks().forEach(t => t.stop()); stream = null;   // stop sharing before they pick the part to keep
    const out = c.width ? await npCropShot(c) : null; if (!out) return null;
    const blob = await new Promise(r => out.toBlob(r, 'image/png'));
    return blob ? new File([blob], `screenshot-${Date.now()}.png`, { type: 'image/png' }) : null;
  } catch { return null; }   // they cancelled the picker
  finally { if (stream) stream.getTracks().forEach(t => t.stop()); }
}
function npAllBlack(c) {
  const s = document.createElement('canvas'); s.width = s.height = 32;
  const g = s.getContext('2d'); g.drawImage(c, 0, 0, 32, 32);
  const d = g.getImageData(0, 0, 32, 32).data;
  for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 24) return false;
  return true;
}
// Drag a box around the part that matters. Resolves to a canvas (the box, or everything), or null if cancelled.
// Styles ride along because it runs on both the staff pages and My tickets, which don't share a stylesheet.
function npCropShot(c) {
  return new Promise(done => {
    const el = document.createElement('div'); el.className = 'np-crop'; el.tabIndex = -1;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Choose what to send');
    el.innerHTML = `<style>
      .np-crop { position: fixed; inset: 0; z-index: 4100; display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 18px; background: rgba(11,19,36,.94); color: #fff; font-family: 'DM Sans', sans-serif; outline: none; }
      .np-crop p { margin: 0; font-size: 15px; }
      .np-crop-fit { flex: 1; min-height: 0; width: 100%; display: grid; place-items: center; }
      .np-crop-pic { position: relative; overflow: hidden; cursor: crosshair; touch-action: none; user-select: none; }
      .np-crop-pic canvas { display: block; width: 100%; height: 100%; }
      .np-crop-box { position: absolute; border: 2px solid #60a5fa; box-shadow: 0 0 0 9999px rgba(2,6,23,.6); pointer-events: none; }
      .np-crop-box[hidden] { display: none; }
      .np-crop-btns { display: flex; gap: 8px; }
      .np-crop-btns button { font: inherit; font-size: 14px; font-weight: 600; padding: 9px 16px; border-radius: 10px; border: 1px solid rgba(255,255,255,.25); background: transparent; color: #fff; cursor: pointer; }
      .np-crop-btns button[data-c=cut] { background: #2563eb; border-color: #2563eb; }
      .np-crop-btns button:disabled { opacity: .4; cursor: default; }
    </style><p>Drag a box around what you want to send.</p>
      <div class="np-crop-fit"><div class="np-crop-pic"><div class="np-crop-box" hidden></div></div></div>
      <div class="np-crop-btns"><button type="button" data-c="x">Cancel</button><button type="button" data-c="all">Send it all</button><button type="button" data-c="cut" disabled>Use selection</button></div>`;
    document.body.appendChild(el);
    const fit = el.querySelector('.np-crop-fit'), pic = el.querySelector('.np-crop-pic'), box = el.querySelector('.np-crop-box'), cut = el.querySelector('[data-c=cut]');
    pic.prepend(c);
    let from = null, sel = null;   // sel in 0..1 of the picture, so a window resize doesn't move it
    const size = () => { const k = Math.min(fit.clientWidth / c.width, fit.clientHeight / c.height, 1); pic.style.width = c.width * k + 'px'; pic.style.height = c.height * k + 'px'; };
    size(); addEventListener('resize', size);
    const at = e => { const r = pic.getBoundingClientRect(), n = v => Math.min(1, Math.max(0, v)); return [n((e.clientX - r.left) / r.width), n((e.clientY - r.top) / r.height)]; };
    const show = () => { box.hidden = !sel; cut.disabled = !sel; if (sel) Object.assign(box.style, { left: sel.x * 100 + '%', top: sel.y * 100 + '%', width: sel.w * 100 + '%', height: sel.h * 100 + '%' }); };
    pic.onpointerdown = e => { if (e.button) return; e.preventDefault(); pic.setPointerCapture(e.pointerId); from = at(e); sel = null; show(); };
    pic.onpointermove = e => { if (!from) return; const [x, y] = at(e);
      sel = { x: Math.min(x, from[0]), y: Math.min(y, from[1]), w: Math.abs(x - from[0]), h: Math.abs(y - from[1]) }; show(); };
    pic.onpointerup = pic.onpointercancel = () => { from = null; if (sel && (sel.w * c.width < 12 || sel.h * c.height < 12)) sel = null; show(); };   // a plain click isn't a selection
    const end = out => { removeEventListener('resize', size); el.remove(); done(out); };
    const crop = () => { if (!sel) return; const o = document.createElement('canvas'); o.width = Math.round(sel.w * c.width); o.height = Math.round(sel.h * c.height);
      o.getContext('2d').drawImage(c, Math.round(sel.x * c.width), Math.round(sel.y * c.height), o.width, o.height, 0, 0, o.width, o.height); end(o); };
    el.querySelector('[data-c=x]').onclick = () => end(null);
    el.querySelector('[data-c=all]').onclick = () => end(c);
    cut.onclick = crop;
    el.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') end(null); else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') crop(); };
    el.focus();
  });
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
