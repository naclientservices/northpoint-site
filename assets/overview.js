// Northpoint: Overview, the team's run. Loaded by /dashboard/ (tools/build_pages.py), after app.js, auth.js, card.js and fire.js.
// The day is a run along the sun's path, 8 to 5. Checkpoints light when the real data says so. Nothing turns red at 5: what's left carries.
// Monday adds the week goal and the Monday check; Friday closes the week. Team feeling, not monitoring: no per-person counts, no ranking.
// Tables: crew_checkins, team_days, week_goals, ticket_flares (supabase/migrations/20270102120000_overview_run.sql).
// Reads: tickets, ticket_actions, tickets-sync, rounds, store-work / store-work-log, fire (assets/fire.js), presence (npHereList).

const OV_RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const OV_Q = new URLSearchParams(location.search);
const OV_RESP = 120;   // the Response clock, business minutes (same 2 hours as Tickets)
const OV_LOGGED = ['status', 'next', 'owner', 'due', 'ticket', 'stage'];   // Open Work's logged fields
const OV_STAGE = { scope: 'Scope', plan: 'Plan', build: 'Build', check: 'Check', close: 'Close' };
const OV_COLS = 'id,number,subject,status,customer_name,customer_email,assignee_id,assignee_name,location,created_at,first_response_at,last_activity_at,last_customer_at,tech_opened,paused,fyi,closed_at,closed_by,first_closed_at,rating,rating_note,rating_face';
const OV_ARC = 'M 30 176 C 330 -50, 870 -50, 1170 176';
const OV_MINI = 'M 2 18 C 12 -2, 32 -2, 42 18';
const OV_CHECK = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2l2.3 2.3 4.7-4.9"/></svg>';
const OV_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const ov = { sb: null, me: '', users: [], myUser: null, open: [], closed: [], extra: [], acts: [], nr: { ids: {}, rules: [], act: {} },
  people: [], facs: [], rounds: {}, work: {}, wlog: {}, checks: [], days: [], goal: null, flares: [], cleared: [], fire: {}, fireCfg: {},
  ready: false, noTables: false, lit: null, taking: new Set(), raising: false, picking: null, goalEdit: false, newDate: null, msg: {} };

// ── time ──
const ovNow = () => new Date();
const ovDay0 = (d = ovNow()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const ovAddD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const ovMon = (d = ovNow()) => ovAddD(ovDay0(d), -((d.getDay() + 6) % 7));
const ovWork = d => NP_HOURS.days.includes(d.getDay()) && !npHoliday(d);
const ovHour = (d = ovNow()) => d.getHours() + d.getMinutes() / 60;
const ovClock = h => { const hh = Math.floor(h), mm = Math.round((h - hh) * 60); return `${hh % 12 || 12}:${String(mm).padStart(2, '0')}`; };
const ovTime = iso => { const d = new Date(iso); return d >= ovDay0() ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/, '') : OV_DAYS[d.getDay()]; };
const ovAgo = iso => { const m = Math.max(0, Math.round((ovNow() - new Date(iso)) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
function ovPrevClose(d = ovNow()) {   // the end of the last workday before today
  let x = ovAddD(ovDay0(d), -1);
  for (let i = 0; i < 10 && !ovWork(x); i++) x = ovAddD(x, -1);
  x.setHours(NP_HOURS.end, 0, 0, 0); return x;
}
function ovNextWork(d = ovNow()) { let x = ovAddD(ovDay0(d), 1); for (let i = 0; i < 10 && !ovWork(x); i++) x = ovAddD(x, 1); return x; }
// The day on screen: 'day', 'mon', 'fri', or 'off' (weekend, holiday). ?day=mon / ?day=fri shows that band for testing.
function ovMode() {
  const p = OV_Q.get('day'); if (p === 'mon' || p === 'fri' || p === 'day') return p;
  const d = ovNow(); if (!ovWork(d)) return 'off';
  return d.getDay() === 1 ? 'mon' : d.getDay() === 5 ? 'fri' : 'day';
}

// ── people and tickets ──
const ovFirst = n => String(n || '').trim().split(/\s+/)[0] || '';
const ovLoc = l => { const p = String(l || '').split(' - '); return p.length > 1 ? p[1].trim() : String(l || '').trim(); };
const ovFacShort = n => String(n || '').replace(/\s+(Post[- ]Acute.*|Care Center|Health Care.*|Healthcare.*|Convalescent.*|Rehabilitation.*|Rehab.*|Health C.*|Nursing.*)$/i, '');
const ovPerson = name => ov.people.find(p => npSameTech(p.name, name));
const ovColor = name => { const p = ovPerson(name); return p ? npPersonColor(p) : npColor(name || '?'); };
const ovIsMe = name => npSameTech(name, NP_CONFIG.user.fullName);
const ovFireOf = name => Object.values(ov.fire).find(s => s.lit && npSameTech(s.name, name));
function ovAv(name, cls = '', extra = '') {
  return `<span class="ov2-av ${cls}" style="--c:${npEsc(ovColor(name))}">${npEsc((ovFirst(name)[0] || '?').toUpperCase())}${npPhotoImg(name)}${extra}</span>`;
}
const ovBizNet = (t, a, b) => Math.max(0, npBizMin(a, b) - (t.paused || []).reduce((n, [ps, pe]) => {
  const lo = Math.max(+new Date(ps), +new Date(a)), hi = Math.min(+new Date(pe || ovNow()), +new Date(b));
  return hi > lo ? n + npBizMin(lo, hi) : n; }, 0));
const ovNR = t => npNoReply(t, ov.nr);
const ovNeeds = t => t.status === 'active' && !t.first_response_at && !t.tech_opened && !ovNR(t);
const ovUsed = t => ovBizNet(t, t.created_at, ovNow());
const ovLeft = t => OV_RESP - ovUsed(t);
const ovMine = t => ov.myUser && t.assignee_id === ov.myUser.id;
const ovTix = n => `/helpdesk/?n=${encodeURIComponent(n)}`;
const ovInBiz = (d = ovNow()) => NP_HOURS.days.includes(d.getDay()) && d.getHours() >= NP_HOURS.start && d.getHours() < NP_HOURS.end;

// ── load ──
async function ovPaged(build) {
  const out = [];
  for (let from = 0; from < 10000; from += 1000) {
    const { data, error } = await build(ov.sb).order('id').range(from, from + 999);
    if (error) throw error; out.push(...data); if (data.length < 1000) break;
  }
  return out;
}
const ovGet = p => p.then(r => { if (r.error) throw r.error; return r.data; });
// The new tables: missing until the migration is applied. Say so once instead of breaking the page.
const ovSoft = p => ovGet(p).catch(e => { ov.noTables = true; console.warn('overview: ' + (e.message || e)); return null; });

async function ovLoad() {
  const sb = ov.sb, t0 = ovDay0(), mon = ovMon(), lastMon = ovAddD(mon, -7);
  const rounds = fetch('/api/rounds').then(r => r.ok ? r.json() : {}).catch(() => ({}));
  const [sync, open, closed, acts, nr, people, facs, rd, work, wlog, checks, days, goals, flares, cleared] = await Promise.all([
    ovGet(sb.from('datasets').select('data').eq('name', 'tickets-sync').maybeSingle()).catch(() => null),
    ovPaged(s => s.from('tickets').select(OV_COLS).in('status', ['active', 'pending'])),
    ovPaged(s => s.from('tickets').select(OV_COLS).eq('status', 'closed').gte('closed_at', lastMon.toISOString())),
    ovGet(sb.from('ticket_actions').select('ticket_id,kind,created_at,error').gte('created_at', t0.toISOString()).limit(3000)).catch(() => []),
    npNoReplyLoad().catch(() => ({ ids: {}, rules: [], act: {} })),
    npPeople().catch(() => []),
    npData('facilities').catch(() => []),
    rounds,
    npStoreGet('work'), npStoreGet('work-log'),
    ovSoft(sb.from('crew_checkins').select('*').eq('day', npISO(t0))),
    ovSoft(sb.from('team_days').select('*').gte('day', npISO(lastMon)).order('day')),
    ovSoft(sb.from('week_goals').select('*').eq('week', npISO(mon))),
    ovSoft(sb.from('ticket_flares').select('*').is('cleared_at', null).order('at')),
    ovSoft(sb.from('ticket_flares').select('*').gte('cleared_at', ovAddD(t0, -7).toISOString()).order('cleared_at', { ascending: false }).limit(30)),
  ]);
  ov.users = ((sync && sync.data && sync.data.users) || []);
  ov.myUser = ov.users.find(u => String(u.email || '').toLowerCase() === ov.me) || null;
  Object.assign(ov, { open, closed, acts: (acts || []).filter(a => !a.error), nr, people, facs: (facs || []).filter(f => !f.service_center), rounds: rd || {},
    work: work || {}, wlog: wlog || {}, checks: checks || [], days: days || [], goal: (goals || [])[0] || null, flares: flares || [], cleared: cleared || [] });
  // Tickets the flares point at that aren't open or closed this week
  const have = new Set([...open, ...closed].map(t => t.id)), need = [...new Set([...ov.flares, ...ov.cleared].map(f => f.ticket_id))].filter(id => !have.has(id));
  ov.extra = need.length ? await ovGet(sb.from('tickets').select(OV_COLS).in('id', need)).catch(() => []) : [];
  ov.ready = true;
  if (!ovFr) setTimeout(() => (window.requestIdleCallback || setTimeout)(ovWarm), 2500);
  ovUpkeep();
}
async function ovFire(force) {
  if (typeof npFireLoad !== 'function') return;
  try { const { techs, cfg } = await npFireLoad(force); ov.fire = techs || {}; ov.fireCfg = cfg || {};
    const mine = Object.values(ov.fire).find(s => ovIsMe(s.name)); if (mine && mine.lit) setTimeout(() => npFireBurst(mine, ov.fireCfg), 600);
  } catch {}
}
const ovTicket = id => ov.open.find(t => t.id === id) || ov.closed.find(t => t.id === id) || ov.extra.find(t => t.id === id);

// Whoever has the page open keeps the record straight: a flare clears when its ticket closes, and today's tally is saved when it changes.
function ovUpkeep() {
  if (ov.noTables) return;
  ov.flares.filter(f => { const t = ovTicket(f.ticket_id); return t && t.status === 'closed'; }).forEach(f => {
    const t = ovTicket(f.ticket_id), at = t.closed_at || ovNow().toISOString();
    ov.flares = ov.flares.filter(x => x.id !== f.id); ov.cleared.unshift({ ...f, cleared_at: at });
    ov.sb.from('ticket_flares').update({ cleared_at: at }).eq('id', f.id).is('cleared_at', null).then(() => {});
  });
}
function ovSaveDay(m) {
  if (ov.noTables || m.mode === 'off' || OV_Q.get('day') || !m.nodes.length) return;
  const day = npISO(ovNow()), lit = m.nodes.filter(n => n.lit).length, total = m.nodes.length, row = ov.days.find(d => d.day === day);
  if (row && row.lit === lit && row.total === total) return;
  const rec = { day, lit, total, at: ovNow().toISOString() };
  ov.days = [...ov.days.filter(d => d.day !== day), rec];
  ov.sb.from('team_days').upsert(rec, { onConflict: 'day' }).then(() => {});
}

// ── the model: everything the page draws, from the data ──
function ovModel() {
  const now = ovNow(), t0 = ovDay0(now), today = npISO(now), mon = ovMon(now), monISO = npISO(mon), mode = ovMode();
  const all = [...ov.open, ...ov.closed];
  // Crew: the team (contractors aside), plus anyone who checked in and isn't on the list
  const team = ov.people.filter(p => p.kind !== 'contractor').map(p => ({ name: p.name, id: p.id,
    email: String((ov.users.find(u => npSameTech(u.name, p.name)) || {}).email || '').toLowerCase() }));
  ov.checks.forEach(c => { if (!team.some(p => p.email === c.email || npSameTech(p.name, c.name))) team.push({ name: c.name || c.email.split('@')[0], email: c.email, extra: true }); });
  if (!team.some(p => ovIsMe(p.name) || p.email === ov.me)) team.push({ name: NP_CONFIG.user.fullName, email: ov.me });
  const visitsToday = ovVisitsOn(t0);
  const crew = team.map(p => {
    const c = ov.checks.find(x => x.email === p.email || (p.email === '' && npSameTech(x.name, p.name)) || npSameTech(x.name, p.name));
    const me = ovIsMe(p.name) || (!!p.email && p.email === ov.me);
    const v = visitsToday.find(x => npSameTech(x.who, p.name));
    return { ...p, me, in: !!c, line: c ? c.line : '', at: c ? c.at : null, here: !!npHereFind(p.name) || (me && !!ov.me && npHereList().some(h => h.email === ov.me)), fire: ovFireOf(p.name), visit: v || null };
  }).sort((a, b) => (a.me - b.me) || a.name.localeCompare(b.name));
  const meC = crew.find(c => c.me), inN = crew.filter(c => c.in).length;

  // The line: needs a first reply (least time left first), flares, oldest three
  const needs = ov.open.filter(ovNeeds).map(t => ({ t, left: ovLeft(t), used: ovUsed(t) })).sort((a, b) => a.left - b.left);
  const flares = ov.flares.map(f => ({ f, t: ovTicket(f.ticket_id) })).filter(x => x.t);
  const started = [...ov.open, ...ov.closed.filter(t => new Date(t.closed_at) >= t0)].filter(t => !npFyi(t, ov.nr)).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const oldest = started.slice(0, 3).map(t => ({ t, moved: ovMoved(t, t0), age: Math.floor((now - new Date(t.created_at)) / 864e5) }));

  // Morning line: everything that came in since the last workday's close, up to 10, gets a first reply
  const from = ovPrevClose(now), ten = new Date(t0); ten.setHours(10, 0, 0, 0);
  const morning = all.filter(t => { const c = new Date(t.created_at); return c >= from && c < ten && !t.tech_opened && !ovNR(t); });
  const answered = morning.filter(t => t.first_response_at || t.status === 'closed').length;

  // Open Work: next steps due today, and what happened to them today
  const W = ov.work, logToday = Object.values(ov.wlog || {}).filter(l => String(l.at || '').startsWith(today));
  const movedOff = new Set(logToday.filter(l => l.field === 'due' && l.from === today).map(l => l.item));
  const isOpenW = x => x.status !== 'Done' && x.status !== 'Dropped';
  const dueIds = Object.keys(W).filter(id => W[id] && (W[id].due === today || movedOff.has(id)) && (isOpenW(W[id]) || String(W[id].updated || '').startsWith(today)));
  const stepDone = id => { const x = W[id]; return !isOpenW(x) || x.confirmed === today || movedOff.has(id) || (x.steps || []).some(s => String(s.done || '').startsWith(today)) || logToday.some(l => l.item === id && (l.field === 'next' || l.field === 'stage')); };
  const due = dueIds.map(id => ({ id, x: W[id], done: stepDone(id) }));

  // Projects, for the Monday check (yours) and the team's tally
  const projs = Object.keys(W).filter(id => W[id] && (W[id].type === 'business' || W[id].type === 'internal') && isOpenW(W[id]));
  const meFirst = ovFirst(NP_CONFIG.user.fullName);
  const mine = projs.filter(id => W[id].owner === meFirst).sort((a, b) => (W[a].due || '9').localeCompare(W[b].due || '9'));
  const owned = projs.filter(id => W[id].owner), confirmed = owned.filter(id => (W[id].confirmed || '') >= monISO);

  // Week goal suggestions and the live number for the set goal
  const metrics = ovMetrics();

  // Checkpoints, in time order
  const nodes = [];
  if (mode !== 'off') {
    const H = NP_HOURS, clamp = h => Math.max(H.start + .15, Math.min(H.end, h));
    nodes.push({ id: 'huddle', h: clamp(H.start + 1), nm: mode === 'mon' ? 'Kickoff' : 'Huddle', c: 'var(--text-primary)', have: inN, need: crew.length, unit: 'in',
      tip: "Everyone says they're in, with one line for the day. Nobody is marked off: there's no time-off data yet.", go: '#ov-crew' });
    if (morning.length) nodes.push({ id: 'line', h: clamp(10), nm: mode === 'mon' ? 'Weekend line' : 'Morning line', c: '#e5466b', have: answered, need: morning.length, unit: 'answered',
      tip: `Everything that came in since ${from.toLocaleDateString('en-US', { weekday: 'long' })} at ${ovClock(H.end)} and before 10 gets a first reply. Closed counts as answered.`, go: '/helpdesk/' });
    if (mode === 'mon') nodes.push({ id: 'goal', h: clamp(11), nm: 'Week goal', c: 'var(--ov-gold)', have: ov.goal ? 1 : 0, need: 1, st: ov.goal ? 'Set' : 'Pick one below',
      tip: 'The team picks one goal for the week from three drawn from the numbers. It shows on every run until Friday.', go: '#ov-band' });
    const vs = visitsToday;
    if (vs.length && vs.length <= 2) vs.forEach((v, i) => nodes.push({ id: 'visit' + i, h: clamp(v.h), nm: `${ovFacShort(v.f.name)} visit`, c: '#0ea5e9', have: v.signed ? 1 : 0, need: 1, part: !!v.open,
      st: v.signed ? 'Signed' : v.open ? `${ovFirst(v.who)} on site` : ovFirst(v.who) || 'Not assigned', tip: `Rounds: ${v.f.name}. Lights when the visit is signed.`, go: `/facilities/facility.html?id=${encodeURIComponent(v.f.id)}` }));
    else if (vs.length) nodes.push({ id: 'visits', h: clamp(11.5), nm: 'Visits', c: '#0ea5e9', have: vs.filter(v => v.signed).length, need: vs.length, unit: 'signed',
      tip: 'Rounds visits today: ' + vs.map(v => ovFacShort(v.f.name)).join(', ') + '. Each lights when signed.', go: '/rounds/' });
    if (due.length === 1) { const d = due[0]; nodes.push({ id: 'work', h: clamp(14), nm: ovCut(d.x.title || 'Open Work step', 24), c: 'var(--moss)', have: d.done ? 1 : 0, need: 1,
      st: d.done ? 'Done' : ovCut([d.x.owner, d.x.next].filter(Boolean).join(' · ') || 'Next step due', 30), tip: `Open Work: ${d.x.title || 'Untitled'}. Next step ${d.x.next ? `"${d.x.next}" ` : ''}due today. Lights when it's ticked, confirmed, moved or done.`, go: `/work/?item=${encodeURIComponent(d.id)}` }); }
    else if (due.length) nodes.push({ id: 'work', h: clamp(14), nm: 'Open Work', c: 'var(--moss)', have: due.filter(d => d.done).length, need: due.length, unit: 'done',
      tip: 'Next steps due today: ' + due.map(d => d.x.title || 'Untitled').join(', ') + '. Each lights when ticked, confirmed, moved or done.', go: '/work/' });
    if (mode === 'mon' && owned.length) nodes.push({ id: 'check', h: clamp(15), nm: 'Monday check', c: 'var(--moss)', have: confirmed.length, need: owned.length, unit: 'confirmed',
      tip: 'Every open project gets Still on or New date. Writes to the same Open Work item.', go: '#ov-band' });
    if (oldest.length) nodes.push({ id: 'oldest', h: H.end, nm: 'Oldest three', c: '#e5466b', have: oldest.filter(o => o.moved).length, need: oldest.length, unit: 'moved',
      tip: 'The oldest open tickets each get something today: a reply, a note, a status change, or a close.', go: '#ov-oldest' });
    nodes.sort((a, b) => a.h - b.h);
    nodes.forEach(n => { n.lit = n.need > 0 && n.have >= n.need; if (!n.st) n.st = `${Math.min(n.have, n.need)} of ${n.need} ${n.unit}`; });
  }
  // Good things, newest first
  const good = ovGood(t0);
  const weekClosed = ov.closed.filter(t => new Date(t.closed_at) >= mon), lastClosed = ov.closed.filter(t => new Date(t.closed_at) < mon && new Date(t.closed_at) >= ovAddD(mon, -7));
  const thanks = l => l.filter(t => +t.rating >= 4).length;
  return { now, t0, today, mon, monISO, mode, crew, meC, inN, needs, flares, oldest, morning, answered, due, nodes, good, mine, owned, confirmed, metrics,
    weekClosed, lastClosed, thanks, visitsToday };
}
const ovCut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
// A ticket moved today: closed, anything queued from Northpoint, a first reply, or IT writing after the customer
function ovMoved(t, t0) {
  if (t.status === 'closed') return 'Closed today';
  if (ov.acts.some(a => a.ticket_id === t.id)) return 'Worked today';
  if (t.first_response_at && new Date(t.first_response_at) >= t0) return 'Replied today';
  if (t.last_activity_at && new Date(t.last_activity_at) >= t0 && (!t.last_customer_at || new Date(t.last_activity_at) > new Date(t.last_customer_at))) return 'Replied today';
  return '';
}
// Rounds visits on a day: each facility's own slot (e.g. 2nd Tuesday), plus any visit started that day
const ovNth = (y, m, n, wd) => { const d = new Date(y, m, 1); return new Date(y, m, 1 + (wd - d.getDay() + 7) % 7 + (n - 1) * 7); };
function ovSlotOn(slot, day) { if (!slot || !slot.n || slot.wd == null) return false; const d = ovNth(day.getFullYear(), day.getMonth(), slot.n, slot.wd); return npISO(d) === npISO(day); }
function ovVisitsOn(day) {
  const iso = npISO(day), visits = (ov.rounds.visits || []), slots = ov.rounds.slots || {}, out = [];
  ov.facs.forEach(f => {
    const vs = visits.filter(v => v.facility === f.id && String(v.arrived || '').length && npISO(new Date(v.arrived)) === iso);
    const slot = slots[f.id], planned = ovSlotOn(slot, day);
    if (!vs.length && !planned) return;
    const v = vs.find(x => x.status === 'signed') || vs.find(x => x.status === 'open') || null;
    const who = v ? v.by : ((ov.people.find(p => p.id && p.id === f.assigned_it) || {}).name || '');
    const h = v ? ovHour(new Date(v.arrived)) : slot && slot.time ? (([a, b]) => +a + (+b || 0) / 60)(slot.time.split(':')) : 11.5;
    out.push({ f, who, h, signed: !!(v && v.status === 'signed'), open: !!(v && v.status === 'open'), planned });
  });
  return out.sort((a, b) => a.h - b.h);
}
function ovGood(t0) {
  const out = [], week = ovAddD(t0, -6);
  ov.closed.filter(t => +t.rating >= 4 && new Date(t.closed_at) >= week).forEach(t => out.push({ at: t.closed_at,
    html: `<b>${npEsc(ovFirst(t.closed_by || t.assignee_name) || 'The team')}</b> closed <a href="${ovTix(t.number)}">#${t.number}</a>${t.location ? ` for ${npEsc(ovLoc(t.location))}` : ''}.${t.rating_note ? `<q>${npEsc(ovCut(t.rating_note, 90))}<cite>${npEsc(ovFirst(t.customer_name))}</cite></q>` : t.rating_face ? ` <span class="ov2-face">${npEsc(t.rating_face)}</span>` : ''}` }));
  Object.values(ov.fire).filter(s => s.lit && s.litAt).forEach(s => out.push({ at: new Date(s.litAt).toISOString(),
    html: `<b>${npEsc(ovFirst(s.name))}</b> is on fire. ${s.streak} fast closes in a row.` }));
  ov.cleared.forEach(f => { const t = ovTicket(f.ticket_id); if (!t || t.status !== 'closed' || !t.closed_at || new Date(t.closed_at) > new Date(f.cleared_at).getTime() + 10 * 60e3) return;
    const a = ovUserName(f.raised_by), b = f.helper ? ovUserName(f.helper) : '';
    out.push({ at: f.cleared_at, html: b && b !== a ? `<b>${npEsc(a)}</b> and <b>${npEsc(b)}</b> cleared the flare on <a href="${ovTix(t.number)}">#${t.number}</a>.` : `<b>${npEsc(a)}</b> cleared the flare on <a href="${ovTix(t.number)}">#${t.number}</a>.` }); });
  ov.days.filter(d => d.day < npISO(t0) && d.day >= npISO(ovMon()) && d.total && d.lit === d.total && !npHoliday(npParse(d.day))).slice(-1).forEach(d => out.push({ at: new Date(npParse(d.day).setHours(NP_HOURS.end)).toISOString(),
    html: `${npParse(d.day).toLocaleDateString('en-US', { weekday: 'long' })}'s run: all ${d.total} lit.` }));
  return out.sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 7);
}
const ovUserName = email => { const u = ov.users.find(x => String(x.email || '').toLowerCase() === String(email || '').toLowerCase()); return ovFirst(u ? u.name : String(email || '').split('@')[0]); };

// Week goal: three suggestions drawn from the numbers now. Each metric knows how to read itself.
const OV_METRIC = {
  oldest_days: { under: true, val: () => { const l = ov.open.filter(t => !npFyi(t, ov.nr)); return l.length ? Math.max(...l.map(t => Math.floor((ovNow() - new Date(t.created_at)) / 864e5))) : 0; },
    fmt: v => `${v} day${v === 1 ? '' : 's'}`, pick: v => v > 9 ? { target: Math.max(7, Math.round(v * .6 / 5) * 5) } : null, goal: g => `Oldest open ticket under ${g.target} days` },
  over_30: { val: () => ov.open.filter(t => t.status === 'active' && !npFyi(t, ov.nr) && (ovNow() - new Date(t.created_at)) / 864e5 > 30).length,
    fmt: v => `${v} open past 30 days`, pick: v => v > 0 ? { target: 0 } : null, goal: () => 'Nothing open past 30 days' },
  late_reply: { val: () => ov.open.filter(t => ovNeeds(t) && ovLeft(t) < 0).length,
    fmt: v => `${v} waiting past 2 hours`, pick: v => v > 0 ? { target: 0 } : null, goal: () => 'Nobody waits past 2 hours for a first reply' },
  no_facility: { val: () => ov.open.filter(t => !npFyi(t, ov.nr) && !String(t.location || '').trim()).length,
    fmt: v => `${v} with no facility`, pick: v => v > 0 ? { target: 0 } : null, goal: () => 'Every open ticket has a facility' },
  open_count: { under: true, val: () => ov.open.filter(t => !npFyi(t, ov.nr)).length,
    fmt: v => `${v} open`, pick: v => v > 10 ? { target: Math.max(5, Math.round(v * .8 / 5) * 5) } : null, goal: g => `Open tickets under ${g.target}` },
};
const ovMet = (k, v, target) => OV_METRIC[k] && (OV_METRIC[k].under ? v < target : v <= target);
function ovMetrics() {
  const out = [];
  for (const [k, m] of Object.entries(OV_METRIC)) { const v = m.val(), p = m.pick(v); if (p && out.length < 3) out.push({ metric: k, now: v, target: p.target, goal: m.goal(p), sub: `Now ${m.fmt(v)}.` }); }
  return out;
}
const ovGoalNow = g => g && OV_METRIC[g.metric] ? OV_METRIC[g.metric].val() : null;

// ── draw ──
const $ov = id => document.getElementById(id);
function ovDraw() {
  const m = ovModel(); ov.m = m;
  ovDrawHead(m); ovDrawRun(m); ovDrawBand(m); ovDrawLine(m); ovDrawCrew(m); ovDrawGood(m);
  ovSaveDay(m);
}
function ovDrawHead(m) {
  const d = m.now, dn = d.getDay();
  $ov('ov-hi').textContent = `${npGreeting()}, ${NP_CONFIG.user.name}`;
  const n = m.mode === 'off' ? (npHoliday(d) && NP_HOURS.days.includes(dn) ? 'Holiday' : 'Weekend') : `Day ${OV_Q.get('day') === 'mon' ? 1 : OV_Q.get('day') === 'fri' ? 5 : dn} of 5`;
  $ov('ov-date').innerHTML = `<b>${npEsc(d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }))}</b> · ${npEsc(n)}`;
  // First move: say you're in, then the ticket (yours or nobody's) with the least time left on its clock
  let h = '';
  const next = m.needs.find(x => !x.t.assignee_id || ovMine(x.t)), help = m.flares.find(x => !x.f.helper && x.f.raised_by !== ov.me);
  if (m.mode === 'off') h = '';
  else if (!ov.noTables && m.meC && !m.meC.in) h = `<i class="ov2-dot ink"></i><span>First, say you're in. The huddle is ${m.inN} of ${m.crew.length}.</span>`;
  else if (next) h = `<i class="ov2-dot"></i><span>First move: <a href="${ovTix(next.t.number)}"><b>#${next.t.number}</b></a>${next.t.location ? ` for ${npEsc(ovLoc(next.t.location))}` : ''}, ${next.left > 0 ? `${Math.round(next.left)} min left on its clock` : 'past its clock'}.</span>`;
  else if (help) h = `<i class="ov2-dot flare"></i><span>Line is clear. ${npEsc(ovUserName(help.f.raised_by))} has a flare up on <a href="${ovTix(help.t.number)}"><b>#${help.t.number}</b></a>.</span>`;
  else if (m.mode === 'mon' && !ov.goal && !ov.noTables) h = `<i class="ov2-dot gold"></i><span>Pick this week's goal with the team.</span>`;
  else if (m.mode === 'mon' && m.mine.some(id => (ov.work[id].confirmed || '') < m.monISO)) h = `<i class="ov2-dot moss"></i><span>Confirm your projects for the week.</span>`;
  else h = `<i class="ov2-dot ok"></i><span>You're clear. Nobody is waiting on a first reply.</span>`;
  const f = $ov('ov-first'); if (f._h !== h) { f._h = h; f.innerHTML = h; }
  // Crew stack and I'm in
  const st = $ov('ov-stack'), others = m.crew.filter(c => !c.me), me = m.meC;
  const off = m.mode === 'off';
  st.innerHTML = others.map(c => ovStackAv(c, off)).join('') + (me ? (me.in || off ? ovStackAv(me, off) : `<span class="ov2-av slot" id="ov-slot" style="--c:${npEsc(ovColor(me.name))}"${npTipAttr("You, once you're in")}>${npEsc((ovFirst(me.name)[0] || '').toUpperCase())}</span>`) : '');
  st.querySelectorAll('[data-card]').forEach(b => b.onclick = () => npCard(b.dataset.card));
  const inB = $ov('ov-in'); inB.hidden = m.mode === 'off' || ov.noTables || !me || me.in || !$ov('ov-focus').hidden;
}
function ovStackAv(c, off) {
  const tip = `${c.me ? 'You' : ovFirst(c.name)}${c.in ? (c.line ? `: ${c.line}` : ', in') : off ? '' : ', not in yet'}${c.here ? '. In Northpoint now, around to help.' : '. Not in Northpoint right now.'}`;
  return `<button type="button" class="ov2-av${c.in || off ? '' : ' out'}${c.here || c.me ? '' : ' away'}" data-card="${npEsc(c.name)}" style="--c:${npEsc(ovColor(c.name))}" aria-label="${npEsc(tip)}. Open card"${npTipAttr(tip)}>${npEsc((ovFirst(c.name)[0] || '?').toUpperCase())}${npPhotoImg(c.name)}${c.fire ? `<span class="fl">${NP_FLAME}</span>` : ''}</button>`;
}

// The run: an arc from start to end of the workday, a "now" dot, checkpoints at their times
let ovPath = null;
const ovXOf = h => 30 + 1140 * (h - NP_HOURS.start) / (NP_HOURS.end - NP_HOURS.start);
function ovLenAtX(x) { const P = ovPath, L = P.getTotalLength(); let lo = 0, hi = L; for (let i = 0; i < 28; i++) { const mid = (lo + hi) / 2; P.getPointAtLength(mid).x < x ? lo = mid : hi = mid; } return (lo + hi) / 2; }
const ovPtAt = h => ovPath.getPointAtLength(ovLenAtX(ovXOf(h)));
function ovDrawRun(m) {
  const run = $ov('ov-run'); ovPath = $ov('ov-pbase');
  $ov('ov-run-t').textContent = m.mode === 'off' ? (npHoliday(m.now) ? 'Holiday' : 'The weekend') : m.mode === 'mon' ? 'Kickoff run' : "Today's run";
  const litN = m.nodes.filter(n => n.lit).length;
  $ov('ov-run-n').textContent = m.nodes.length ? `${litN} of ${m.nodes.length}` : '';
  $ov('ov-week').innerHTML = ovWeekArcs(m.mon, m, true);
  run.classList.toggle('off', m.mode === 'off');
  const svgW = $ov('ov-arc').getBoundingClientRect().width || 1200, s = svgW / 1200, L = ovPath.getTotalLength();
  const hNow = Math.max(NP_HOURS.start, Math.min(NP_HOURS.end, ovHour(m.now))), off = m.mode === 'off';
  const nowLen = off ? 0 : ovLenAtX(ovXOf(hNow));
  $ov('ov-ppast').style.strokeDasharray = off ? '0 9999' : `${nowLen} ${L}`;
  const np = ovPath.getPointAtLength(nowLen), nowG = $ov('ov-now');
  nowG.setAttribute('transform', `translate(${np.x.toFixed(1)} ${np.y.toFixed(1)})`); nowG.style.display = off ? 'none' : '';
  nowG.classList.toggle('still', !ovInBiz(m.now));
  // Which checkpoints are newly lit since you last looked (today): those get the light
  const key = 'np-run-lit', seen = (() => { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v && v.day === m.today ? v.ids : null; } catch { return null; } })();
  if (ov.lit === null) ov.lit = new Set(seen || m.nodes.filter(n => n.lit).map(n => n.id));
  const fresh = m.nodes.filter(n => n.lit && !ov.lit.has(n.id)).map(n => n.id);
  // Labels: below their node; when two are close, the later one drops a row
  let lastX = -999, lastRow = 0;
  const pos = m.nodes.map((n, i) => { const p = ovPtAt(n.h), x = p.x, edge = n.h >= NP_HOURS.end - .05 ? 'right' : n.h <= NP_HOURS.start + .3 ? 'left' : '';
    const row = !edge && x - lastX < 170 ? (lastRow ? 0 : 1) : 0; lastX = x; lastRow = row; return { n, p, edge, row }; });
  $ov('ov-nodes').innerHTML = pos.map(({ n, p }) => {
    const on = n.lit && !fresh.includes(n.id);
    return `<g class="ov2-node${on ? ' lit' : ''}${!n.lit && (n.part || n.have > 0) ? ' part' : ''}" data-id="${n.id}" style="--c:${n.c}" transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})" tabindex="0" role="link" aria-label="${npEsc(`${n.nm}, ${n.st}${n.lit ? ', lit' : ''}`)}"${npTipAttr(`${n.nm}. ${n.tip}`)}><circle class="halo" r="12"/><circle class="o" r="9"/><circle class="f" r="5.5"/><circle class="hit" r="20"/></g>`; }).join('');
  $ov('ov-lbls').innerHTML = pos.map(({ n, p, edge, row }) => {
    const on = n.lit && !fresh.includes(n.id), x = (p.x + (edge === 'left' ? -14 : edge === 'right' ? -20 : 0)) * s, y = (p.y + (edge === 'right' ? -34 : 20 + row * 50)) * s;
    return `<div class="ov2-lbl ${edge}${on ? ' lit' : ''}" data-id="${n.id}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;--c:${n.c}"><div class="t">${ovClock(n.h)}</div><div class="nm">${npEsc(n.nm)}</div><div class="st">${npEsc(n.st)}</div></div>`; }).join('');
  $ov('ov-plist').innerHTML = pos.map(({ n }) => `<div class="ov2-pl${n.lit && !fresh.includes(n.id) ? ' lit' : ''}" data-id="${n.id}" style="--c:${n.c}"><i></i><span class="t">${ovClock(n.h)}</span><b>${npEsc(n.nm)}</b><span class="st">${npEsc(n.st)}</span></div>`).join('');
  $ov('ov-nodes').querySelectorAll('.ov2-node').forEach(g => { const n = m.nodes.find(x => x.id === g.dataset.id);
    const go = () => { if (n.go.startsWith('#')) { const el = document.querySelector(n.go); if (el) el.scrollIntoView({ behavior: OV_RM ? 'auto' : 'smooth', block: 'start' }); } else location.href = n.go; };
    g.onclick = go; g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }; });
  run.classList.toggle('done', !!m.nodes.length && litN === m.nodes.length && !fresh.length);
  // Foot: what carries, and the week goal
  const nextD = ovNextWork(m.now).toLocaleDateString('en-US', { weekday: 'long' });
  $ov('ov-foot-l').innerHTML = off ? `The next run is ${npEsc(nextD)}.` : m.nodes.length && litN === m.nodes.length ? 'Every checkpoint lit.' : `What's left at ${ovClock(NP_HOURS.end)} carries to ${npEsc(nextD)}.`;
  const g = ov.goal, gv = ovGoalNow(g);
  $ov('ov-foot-r').innerHTML = g ? `Week goal · <b>${npEsc(g.goal)}</b>${gv != null ? ` · ${npEsc(OV_METRIC[g.metric].fmt(gv))} now${ovMet(g.metric, gv, +g.target) ? ', made it' : ''}` : ''}`
    : m.mode === 'mon' && !ov.noTables ? '<a href="#ov-band">Week goal · pick one below</a>' : '';
  ov.lit = new Set([...ov.lit].filter(id => m.nodes.some(n => n.id === id && n.lit)));
  ov.lighting = ov.lighting || new Set();
  fresh.filter(id => !ov.lighting.has(id)).forEach((id, i) => { ov.lighting.add(id); setTimeout(() => { ov.lighting.delete(id); ovLight(id); }, 500 + i * 700); });
  try { localStorage.setItem(key, JSON.stringify({ day: m.today, ids: m.nodes.filter(n => n.lit).map(n => n.id) })); } catch {}
}
// A light leaves "now", rides the arc to the checkpoint, and the checkpoint springs on with a few sparks
function ovLight(id) {
  ov.lit.add(id);
  const g = document.querySelector(`.ov2-node[data-id="${id}"]`), l = document.querySelector(`.ov2-lbl[data-id="${id}"]`), n = ov.m && ov.m.nodes.find(x => x.id === id);
  const pl = document.querySelector(`.ov2-pl[data-id="${id}"]`);
  const on = () => { g && g.classList.add('lit'); l && l.classList.add('lit'); pl && pl.classList.add('lit'); const all = ov.m.nodes.every(x => ov.lit.has(x.id) || !x.lit); $ov('ov-run').classList.toggle('done', all && ov.m.nodes.every(x => x.lit)); };
  if (!g || !n || OV_RM) return on();
  const from = ovLenAtX(ovXOf(Math.max(NP_HOURS.start, Math.min(NP_HOURS.end, ovHour())))), to = ovLenAtX(ovXOf(n.h)), svg = $ov('ov-arc');
  const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', 4); c.setAttribute('class', 'ov2-travel'); c.style.setProperty('--c', n.c); svg.appendChild(c);
  let fin = false; const end = () => { if (fin) return; fin = true; c.remove(); on(); ovSparks(n); };
  const dur = 650 + Math.abs(to - from) * .9, t0 = performance.now(), ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  setTimeout(end, dur + 200);
  (function step(t) { const k = Math.min(1, (t - t0) / dur), p = ovPath.getPointAtLength(from + (to - from) * ease(k)); c.setAttribute('cx', p.x); c.setAttribute('cy', p.y);
    if (k < 1 && !fin) requestAnimationFrame(step); else end(); })(t0);
}
function ovSparks(n) {
  const p = ovPtAt(n.h), s = ($ov('ov-arc').getBoundingClientRect().width || 1200) / 1200, wrap = $ov('ov-arcwrap');
  for (let i = 0; i < 12; i++) {
    const e = document.createElement('i'); e.className = 'ov2-spark'; e.style.background = n.c; e.style.left = (p.x * s - 2.5) + 'px'; e.style.top = (p.y * s - 2.5) + 'px'; wrap.appendChild(e);
    const a = (i / 12) * Math.PI * 2 + Math.random() * .4, r = 22 + Math.random() * 20;
    const an = e.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r - 6}px) scale(.2)`, opacity: 0 }], { duration: 700 + Math.random() * 300, easing: 'cubic-bezier(.22,1,.36,1)' });
    an.onfinish = () => e.remove(); setTimeout(() => e.remove(), 1200);
  }
}
// Mon to Fri, small: past days from team_days, today with a pip where the sun is
function ovWeekArcs(mon, m, withToday) {
  const today = npISO(ovNow());
  return [0, 1, 2, 3, 4].map(i => {
    const d = ovAddD(mon, i), iso = npISO(d), row = ov.days.find(x => x.day === iso), hol = npHoliday(d), isT = withToday && iso === today;
    let svg, tip;
    if (hol) { svg = `<path class="hol" d="${OV_MINI}"/>`; tip = `${OV_DAYS[d.getDay()]}: holiday`; }
    else if (isT) { const t = Math.max(0, Math.min(1, (ovHour() - NP_HOURS.start) / (NP_HOURS.end - NP_HOURS.start))), u = 1 - t;
      const x = u * u * u * 2 + 3 * u * u * t * 12 + 3 * u * t * t * 32 + t * t * t * 42, y = u * u * u * 18 - 3 * u * u * t * 2 - 3 * u * t * t * 2 + t * t * t * 18;
      svg = `<path class="trk" d="${OV_MINI}"/>${row && row.total ? `<path class="${row.lit === row.total ? 'full' : 'part'}" d="${OV_MINI}" pathLength="1" stroke-dasharray="${(row.lit / row.total).toFixed(3)} 1"/>` : ''}<circle class="pip" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6"/>`;
      tip = row ? `Today: ${row.lit} of ${row.total} so far` : 'Today'; }
    else if (row && row.total) { svg = `<path class="trk" d="${OV_MINI}"/><path class="${row.lit === row.total ? 'full' : 'part'}" d="${OV_MINI}" pathLength="1" stroke-dasharray="${(row.lit / row.total).toFixed(3)} 1"/>`;
      tip = `${OV_DAYS[d.getDay()]}: ${row.lit} of ${row.total} checkpoints${row.lit === row.total ? '. All lit.' : ''}`; }
    else { svg = `<path class="trk" d="${OV_MINI}"/>`; tip = iso < today ? `${OV_DAYS[d.getDay()]}: no run recorded` : OV_DAYS[d.getDay()]; }
    return `<div class="ov2-wk${isT ? ' today' : ''}"${npTipAttr(tip)}><svg viewBox="0 0 44 20" aria-hidden="true">${svg}</svg><small>${hol ? 'Hol' : OV_DAYS[d.getDay()]}</small></div>`;
  }).join('');
}

// ── Monday and Friday bands ──
function ovDrawBand(m) {
  const el = $ov('ov-band');
  if (m.mode !== 'mon' && m.mode !== 'fri') { el.hidden = true; el.innerHTML = ''; return; }
  if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;   // typing a new date: leave it
  el.hidden = false;
  const num = (v, l, href, tip) => `<a class="ov2-big" href="${href}"${tip ? npTipAttr(tip) : ''}><b>${v}</b><span>${npEsc(l)}</span></a>`;
  const visits = ovWeekVisits(m.mon);
  const visitsHtml = visits.length ? visits.map(v => `<a class="ov2-brd" href="/facilities/facility.html?id=${encodeURIComponent(v.f.id)}" style="--c:#0ea5e9"><i class="k round${v.signed ? ' on' : ''}"></i><span>${OV_DAYS[v.d.getDay()]} · ${npEsc(ovFacShort(v.f.name))}</span><span class="x">${v.signed ? 'Signed ' : ''}${v.who ? ovAv(v.who, 'sm') : ''}</span></a>`).join('')
    : '<p class="ov2-none">No visit days set for this week. Each facility sets its own day in Rounds.</p>';
  if (m.mode === 'mon') {
    const lastMon = ovAddD(m.mon, -7);
    el.innerHTML = `<div class="ov2-card">
        <div class="ov2-kh">Last week</div>
        <div class="ov2-lw">${ovWeekArcs(lastMon, m, false)}</div>
        <div class="ov2-big3">${num(m.lastClosed.length, 'closed', '/helpdesk/?st=closed', 'Tickets the team closed last week.')}${num(m.thanks(m.lastClosed), m.thanks(m.lastClosed) === 1 ? 'thank-you' : 'thank-yous', '/helpdesk/?st=closed', 'Good reactions on tickets closed last week.')}</div>
      </div>
      <div class="ov2-card" id="ov-goalcard">${ovGoalCard(m)}
        <div class="ov2-kh sp">Visits this week</div>${visitsHtml}
      </div>
      <div class="ov2-card">
        <div class="ov2-kh">Monday check${npInfo('Your open projects in Open Work. Still on or New date writes to the same item. A new date counts as a move.')}</div>
        ${m.mine.length ? m.mine.map(id => ovCheckRow(id, m)).join('') : '<p class="ov2-none">No open projects with your name on them.</p>'}
        ${m.owned.length ? `<p class="ov2-small">Team: ${m.confirmed.length} of ${m.owned.length} confirmed this week.</p>` : ''}
        <a class="ov2-more" href="/work/">Open Work →</a>
      </div>`;
  } else {
    const shipped = ovShipped(m.monISO), open = ov.open.filter(t => !npFyi(t, ov.nr)), late = Object.keys(ov.work).filter(id => { const x = ov.work[id]; return x && x.status !== 'Done' && x.status !== 'Dropped' && x.due && x.due < m.today; });
    const nextVisits = ovWeekVisits(ovAddD(m.mon, 7)), g = ov.goal, gv = ovGoalNow(g);
    el.innerHTML = `<div class="ov2-card">
        <div class="ov2-kh">This week</div>
        <div class="ov2-lw">${ovWeekArcs(m.mon, m, true)}</div>
        <div class="ov2-big3">${num(m.weekClosed.length, 'closed', '/helpdesk/?st=closed', 'Tickets the team closed since Monday.')}${num(m.thanks(m.weekClosed), m.thanks(m.weekClosed) === 1 ? 'thank-you' : 'thank-yous', '/helpdesk/?st=closed', 'Good reactions on tickets closed this week.')}</div>
      </div>
      <div class="ov2-card">
        <div class="ov2-kh">Week goal</div>
        ${g ? `<b class="ov2-gname">${npEsc(g.goal)}</b>${ovGoalBar(g, gv)}` : '<p class="ov2-none">No goal was set this week.</p>'}
        <div class="ov2-kh sp">Shipped${npInfo('Projects that moved a stage or finished this week, from the Open Work log.')}</div>
        ${shipped.length ? shipped.map(s => `<a class="ov2-brd" href="/work/?item=${encodeURIComponent(s.id)}" style="--c:var(--moss)"><i class="k"></i><span>${npEsc(s.title)}</span><span class="x">${npEsc(s.stage)}${s.owner ? ' · ' + npEsc(s.owner) : ''}</span></a>`).join('') : '<p class="ov2-none">No project moved a stage this week.</p>'}
      </div>
      <div class="ov2-card">
        <div class="ov2-kh">Carries to next week</div>
        <a class="ov2-brd" href="/helpdesk/" style="--c:var(--text-tertiary)"><i class="k round"></i><span>Open tickets</span><span class="x"><em>${open.length}</em></span></a>
        ${m.needs.length ? `<a class="ov2-brd" href="/helpdesk/" style="--c:#e5466b"><i class="k round"></i><span>Waiting on a first reply</span><span class="x"><em>${m.needs.length}</em></span></a>` : ''}
        <a class="ov2-brd" href="/work/" style="--c:var(--moss)"><i class="k"></i><span>Projects past their date</span><span class="x"><em>${late.length}</em></span></a>
        <a class="ov2-brd" href="/rounds/" style="--c:#0ea5e9"><i class="k round"></i><span>Visits next week</span><span class="x"><em>${nextVisits.length}</em></span></a>
      </div>`;
  }
  ovWireBand(el, m);
}
function ovWeekVisits(mon) { const out = []; for (let i = 0; i < 5; i++) { const d = ovAddD(mon, i); ovVisitsOn(d).forEach(v => out.push({ ...v, d })); } return out; }
function ovShipped(monISO) {
  const by = new Map();
  Object.values(ov.wlog || {}).filter(l => String(l.at || '') >= monISO && ((l.field === 'stage' && l.from) || (l.field === 'status' && l.to === 'Done'))).sort((a, b) => String(a.at).localeCompare(String(b.at)))
    .forEach(l => { const x = ov.work[l.item]; if (!x || x.status === 'Dropped') return; by.set(l.item, { id: l.item, title: x.title || 'Untitled', owner: x.owner || '', stage: x.status === 'Done' ? 'Done' : OV_STAGE[x.stage] || 'Moved' }); });
  return [...by.values()].slice(-6).reverse();
}
function ovGoalBar(g, v) {
  if (v == null) return '';
  const start = g.start != null ? +g.start : v, target = +g.target, made = ovMet(g.metric, v, target);
  const span = start - target, p = made ? 1 : span > 0 ? Math.max(0, Math.min(1, (start - v) / span)) : 0, f = OV_METRIC[g.metric].fmt;
  return `<div class="ov2-gbar"><i style="width:${(p * 100).toFixed(0)}%"></i></div><div class="ov2-glbl"><span>${npEsc(f(start))} Monday</span><span class="${made ? 'made' : ''}">${npEsc(f(v))} now${made ? '. Made it.' : ''}</span></div>`;
}
function ovGoalCard(m) {
  if (ov.noTables) return '<div class="ov2-kh">This week\'s goal</div><p class="ov2-none">Week goals need the Overview tables in Supabase.</p>';
  const g = ov.goal;
  if (g && !ov.goalEdit) return `<div class="ov2-kh">This week's goal<button type="button" class="ov2-link" data-goal-edit>Change</button></div><b class="ov2-gname">${npEsc(g.goal)}</b>${ovGoalBar(g, ovGoalNow(g))}<p class="ov2-small">Set by ${npEsc(ovUserName(g.set_by))} ${npEsc(OV_DAYS[new Date(g.set_at).getDay()])}.</p>`;
  const list = m.metrics;
  if (!list.length) return '<div class="ov2-kh">This week\'s goal</div><p class="ov2-none">The numbers are all where they should be. Nothing to pick this week.</p>';
  return `<div class="ov2-kh">This week's goal</div><div class="ov2-goals" role="radiogroup" aria-label="Week goal">${list.map((x, i) => `<button type="button" class="ov2-goal${ov.picking === i ? ' sel' : ''}" role="radio" aria-checked="${ov.picking === i}" data-goal="${i}"><div><b>${npEsc(x.goal)}</b><small>${npEsc(x.sub)}</small></div><span class="r"></span></button>`).join('')}</div>
    <button type="button" class="ov2-btn" data-goal-set${ov.picking == null ? ' disabled' : ''}>Set for the week</button><span class="ov2-msg" role="status">${npEsc(ov.msg.goal || '')}</span>`;
}
function ovCheckRow(id, m) {
  const x = ov.work[id], ok = (x.confirmed || '') >= m.monISO, st = OV_STAGE[x.stage] || '';
  const when = x.due ? new Date(x.due + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : 'no date';
  const right = ov.newDate === id ? `<form class="ov2-nd" data-nd="${npEsc(id)}"><input type="date" value="${npEsc(x.due || m.today)}" aria-label="New date for ${npEsc(x.title || 'project')}" required><button class="ov2-btn sm" type="submit">Save</button><button class="ov2-link" type="button" data-nd-x>Cancel</button></form>`
    : ok ? `<span class="ov2-seg ok"${npTipAttr('Confirmed this week')}><span class="on">Still on</span></span>`
    : `<span class="ov2-seg"><button type="button" data-still="${npEsc(id)}">Still on</button><button type="button" data-newdate="${npEsc(id)}">New date</button></span>`;
  return `<div class="ov2-brd" style="--c:var(--moss)"><i class="k"></i><div><a href="/work/?item=${encodeURIComponent(id)}">${npEsc(x.title || 'Untitled')}</a> ${st ? `<span class="ov2-stage">${st}</span>` : ''}<div class="x">${npEsc(x.next || 'No next step')} · ${npEsc(when)}</div></div>${right}</div>`;
}
function ovWireBand(el, m) {
  el.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => { ov.picking = +b.dataset.goal; ovDrawBand(ov.m); });
  el.querySelectorAll('[data-goal-edit]').forEach(b => b.onclick = () => { ov.goalEdit = true; ov.picking = null; ovDrawBand(ov.m); });
  el.querySelectorAll('[data-goal-set]').forEach(b => b.onclick = () => ovSetGoal(m.metrics[ov.picking]));
  el.querySelectorAll('[data-still]').forEach(b => b.onclick = () => ovWorkChange(b.dataset.still, { confirmed: m.today }));
  el.querySelectorAll('[data-newdate]').forEach(b => b.onclick = () => { ov.newDate = b.dataset.newdate; ovDrawBand(ov.m); const i = el.querySelector('.ov2-nd input'); if (i) i.focus(); });
  el.querySelectorAll('[data-nd-x]').forEach(b => b.onclick = () => { ov.newDate = null; ovDrawBand(ov.m); });
  el.querySelectorAll('[data-nd]').forEach(f => f.onsubmit = e => { e.preventDefault(); const v = f.querySelector('input').value, id = f.dataset.nd, x = ov.work[id];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return; ov.newDate = null; if (document.activeElement) document.activeElement.blur();
    const ch = { due: v, confirmed: m.today }; if (x.due && v !== x.due) ch.moved = String((+x.moved || 0) + 1);
    f.querySelector('button').disabled = true; ovWorkChange(id, ch); });
  el.querySelectorAll('.ov2-nd input').forEach(i => i.onkeydown = e => { if (e.key === 'Escape') { ov.newDate = null; ovDrawBand(ov.m); } });
}
async function ovSetGoal(x) {
  if (!x) return;
  const row = { week: ov.m.monISO, goal: x.goal, metric: x.metric, target: x.target, start: x.now, set_by: ov.me, set_at: ovNow().toISOString() };
  ov.msg.goal = 'Saving…'; ovDrawBand(ov.m);
  const { error } = await ov.sb.from('week_goals').upsert(row, { onConflict: 'week' });
  if (error) { ov.msg.goal = "Couldn't save: " + error.message; return ovDrawBand(ov.m); }
  ov.goal = row; ov.goalEdit = false; ov.picking = null; ov.msg.goal = ''; ovDraw();
}
// Still on / New date: the same write Open Work makes (read the latest, lay this item on top, log the logged fields)
async function ovWorkChange(id, fields) {
  const [fw, fl] = await Promise.all([npStoreGet('work'), npStoreGet('work-log')]);
  const work = fw || {}, log = fl || {}, x = { ...(work[id] || ov.work[id] || {}) }, at = ovNow().toISOString();
  let changed = false;
  for (const [f, v] of Object.entries(fields)) { const from = x[f] || ''; if (from === v) continue; x[f] = v; changed = true;
    if (OV_LOGGED.includes(f)) log[Date.now().toString(36) + Math.random().toString(36).slice(2, 5)] = { item: id, field: f, from, to: v, at }; }
  if (!changed) return;
  x.updated = at; work[id] = x;
  const ok = (await npStorePut('work', work)) && (await npStorePut('work-log', log));
  if (ok) { ov.work = work; ov.wlog = log; }
  ovDraw();
}

// ── The line ──
function ovDrawLine(m) {
  const el = $ov('ov-line');
  if (el.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;   // raising a flare: leave the form alone
  const waiting = m.needs.length, fl = m.flares.length;
  const mineOpen = ov.myUser ? ov.open.filter(t => ovMine(t) && !ov.flares.some(f => f.ticket_id === t.id)) : [];
  const clock = x => { const p = Math.max(0, Math.min(100, x.used / OV_RESP * 100)), paused = !ovInBiz();
    return `<span class="ov2-clock${x.left <= 0 ? ' past' : ''}"${npTipAttr(`Response clock: ${Math.round(Math.min(x.used, 999))} of ${OV_RESP} business minutes used.${paused ? ' Paused until business hours.' : ''}`)}><u style="--p:${p.toFixed(0)}%"></u>${x.left > 0 ? `${Math.round(x.left)} min left` : 'past its clock'}</span>`; };
  const meta = (t, rest = '') => `<div class="m">${t.location ? `<em>${npEsc(ovLoc(t.location))}</em>` : '<em class="nofac">No facility</em>'}${t.customer_name ? ` · ${npEsc(ovFirst(t.customer_name))}` : ''}${rest}</div>`;
  const subj = t => `<a class="s" href="${ovTix(t.number)}"><span>#${t.number}</span>${npEsc(t.subject || '(no subject)')}</a>`;
  const who = t => t.assignee_name ? `<span class="ov2-owner"${npTipAttr(ovMine(t) ? 'Yours' : `${ovFirst(t.assignee_name)}'s`)}>${ovAv(t.assignee_name, 'sm')}</span>` : '';
  const take = t => ov.taking.has(t.id) ? `<span class="ov2-btn done">${ovAv(NP_CONFIG.user.fullName, 'sm')} Yours</span>`
    : !t.assignee_id && ov.myUser ? `<button type="button" class="ov2-btn" data-take="${t.id}">Take it</button>` : who(t);
  const needs = m.needs.slice(0, 6).map(x => `<div class="ov2-tk" style="--c:${x.left <= 30 ? '#e5466b' : 'var(--text-tertiary)'}"><i class="k"></i><div>${subj(x.t)}${meta(x.t, ` · ${clock(x)}`)}</div><div>${take(x.t)}</div></div>`).join('')
    + (m.needs.length > 6 ? `<a class="ov2-more" href="/helpdesk/">${m.needs.length - 6} more in Tickets →</a>` : '');
  const flares = m.flares.map(({ f, t }) => {
    const mine = f.raised_by === ov.me, helping = f.helper === ov.me;
    const right = f.helper ? `<span class="ov2-btn done"><span class="ov2-duo">${ovAv(ovUserName(f.raised_by), 'sm')}${ovAv(ovUserName(f.helper), 'sm')}</span> On it together</span>`
      : mine ? `<button type="button" class="ov2-link" data-lower="${f.id}"${npTipAttr("Take the flare down. It clears on its own when the ticket closes.")}>Lower it</button>`
      : `<button type="button" class="ov2-btn" data-hand="${f.id}">Lend a hand</button>`;
    return `<div class="ov2-tk flare"><i class="k"></i><div>${subj(t)}${meta(t, ` · ${mine ? 'You' : npEsc(ovUserName(f.raised_by))} raised it ${npEsc(ovAgo(f.at))}`)}${f.note ? `<p class="said">“${npEsc(f.note)}”</p>` : ''}</div><div>${right}${helping && !mine ? '' : ''}</div></div>`; }).join('');
  const raise = ov.raising ? `<form class="ov2-raise" id="ov-raise"><select aria-label="Which of your tickets" required>${mineOpen.map(t => `<option value="${t.id}">#${t.number} ${npEsc(ovCut(t.subject || '', 48))}</option>`).join('')}</select>
      <input maxlength="200" placeholder="What you tried, what would help" aria-label="A short note for the team"><button class="ov2-btn" type="submit">Raise</button><button class="ov2-link" type="button" data-raise-x>Cancel</button><span class="ov2-msg" role="status">${npEsc(ov.msg.flare || '')}</span></form>` : '';
  const showFlares = fl || (mineOpen.length && !ov.noTables);
  const oldest = m.oldest.map(o => `<div class="ov2-tk" style="--c:#e5466b"><i class="k${o.moved ? ' dim' : ''}"></i><div>${subj(o.t)}${meta(o.t, ` · ${o.age} day${o.age === 1 ? '' : 's'}${o.moved ? ` · ${npEsc(o.moved)}` : ''}`)}</div>
      <div class="ov2-owner">${!o.t.assignee_id && o.t.status !== 'closed' ? take(o.t) : who(o.t)}<span class="ov2-chk${o.moved ? ' on' : ''}"${npTipAttr(o.moved ? o.moved : 'Nothing yet today. A reply, a note, a status change or a close moves it.')} role="img" aria-label="${o.moved ? npEsc(o.moved) : 'Not moved yet today'}">${OV_CHECK}</span></div></div>`).join('');
  el.innerHTML = `<div class="ov2-h2"><h2>The line</h2><span class="n">${[waiting && `${waiting} waiting`, fl && `${fl} flare${fl === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</span><a class="ov2-go" href="/helpdesk/">Tickets →</a></div>
    <div class="ov2-grp"><div class="ov2-grp-h">Needs a first reply<i></i></div>${needs || '<p class="ov2-none">Nobody is waiting on a first reply.</p>'}</div>
    ${showFlares ? `<div class="ov2-grp"><div class="ov2-grp-h">${fl === 1 ? 'Flare' : 'Flares'}<i></i>${mineOpen.length && !ov.raising && !ov.noTables ? `<button type="button" class="ov2-link" data-raise${npTipAttr('Stuck on one of yours? Ask the crew. Whoever helps shares the credit when it closes.')}>Raise a flare</button>` : ''}</div>${raise}${flares || (ov.raising ? '' : '<p class="ov2-none">No flares up.</p>')}</div>` : ''}
    ${oldest ? `<div class="ov2-grp" id="ov-oldest"><div class="ov2-grp-h">Oldest three<i></i></div>${oldest}</div>` : ''}
    <p class="ov2-msg" role="status">${npEsc(ov.msg.line || '')}</p>`;
  el.querySelectorAll('[data-take]').forEach(b => b.onclick = () => ovTake(+b.dataset.take));
  el.querySelectorAll('[data-hand]').forEach(b => b.onclick = () => ovHand(+b.dataset.hand));
  el.querySelectorAll('[data-lower]').forEach(b => b.onclick = () => ovLower(+b.dataset.lower));
  const rb = el.querySelector('[data-raise]'); if (rb) rb.onclick = () => { ov.raising = true; ov.msg.flare = ''; ovDrawLine(ov.m); const i = el.querySelector('#ov-raise input'); if (i) i.focus(); };
  const rx = el.querySelector('[data-raise-x]'); if (rx) rx.onclick = () => { ov.raising = false; ovDrawLine(ov.m); };
  const rf = el.querySelector('#ov-raise'); if (rf) { rf.onsubmit = e => { e.preventDefault(); ovRaise(+rf.querySelector('select').value, rf.querySelector('input').value.trim()); };
    rf.onkeydown = e => { if (e.key === 'Escape') { ov.raising = false; ovDrawLine(ov.m); } }; }
}
// Take it: the same assign the Tickets page queues (ticket_actions kind assign; the relay applies it in FreeScout)
async function ovTake(id) {
  const t = ov.open.find(x => x.id === id); if (!t || !ov.myUser || t.assignee_id) return;
  ov.taking.add(id); ovDrawLine(ov.m);
  const { error } = await ov.sb.from('ticket_actions').insert({ ticket_id: id, kind: 'assign', value: String(ov.myUser.id) });
  if (error) { ov.taking.delete(id); ov.msg.line = "Couldn't take it: " + error.message; }
  else { t.assignee_id = ov.myUser.id; t.assignee_name = ov.myUser.name; ov.msg.line = ''; setTimeout(() => { ov.taking.delete(id); ovDraw(); }, 2500); }
  ovDraw();
}
async function ovRaise(ticketId, note) {
  if (!ticketId) return;
  ov.msg.flare = 'Raising…'; ovDrawLine(ov.m);
  const { data, error } = await ov.sb.from('ticket_flares').insert({ ticket_id: ticketId, raised_by: ov.me, note }).select().single();
  if (error) { ov.msg.flare = "Couldn't raise it: " + error.message; return ovDrawLine(ov.m); }
  ov.flares.push(data); ov.raising = false; ov.msg.flare = ''; document.activeElement && document.activeElement.blur && document.activeElement.blur(); ovDraw();
}
async function ovHand(id) {
  const f = ov.flares.find(x => x.id === id); if (!f || f.helper) return;
  f.helper = ov.me; ovDraw();
  const { error } = await ov.sb.from('ticket_flares').update({ helper: ov.me }).eq('id', id).is('helper', null);
  if (error) { f.helper = null; ov.msg.line = "Couldn't sign you up: " + error.message; ovDraw(); }
}
async function ovLower(id) {
  const f = ov.flares.find(x => x.id === id); if (!f) return;
  const at = ovNow().toISOString(); ov.flares = ov.flares.filter(x => x.id !== id); ov.cleared.unshift({ ...f, cleared_at: at }); ovDraw();
  const { error } = await ov.sb.from('ticket_flares').update({ cleared_at: at }).eq('id', id);
  if (error) { ov.flares.push(f); ov.cleared = ov.cleared.filter(x => x.id !== id); ov.msg.line = "Couldn't lower it: " + error.message; ovDraw(); }
}

// ── Crew and Good things ──
function ovDrawCrew(m) {
  const el = $ov('ov-crew');
  el.innerHTML = `<div class="ov2-h2"><h2>Crew</h2><span class="n">${m.mode === 'off' ? '' : `${m.inN} of ${m.crew.length} in`}</span></div>
    <div class="ov2-crew">${m.crew.map(c => {
      const v = c.visit, where = v ? (v.signed ? `Visited ${ovFacShort(v.f.name)}` : v.open ? `At ${ovFacShort(v.f.name)}` : `${ovFacShort(v.f.name)} today`) : '';
      const off = m.mode === 'off', line = c.in ? (c.line || 'In') : off ? (c.here ? 'On Northpoint now' : '') : 'Not in yet';
      return `<div class="ov2-cr${c.in || off ? '' : ' out'}">
        <button type="button" class="ov2-av${c.here || c.me ? '' : ' away'}" data-card="${npEsc(c.name)}" style="--c:${npEsc(ovColor(c.name))}" aria-label="Open ${npEsc(ovFirst(c.name))}'s card"${npTipAttr(c.here || c.me ? 'In Northpoint now, around to help' : 'Not in Northpoint right now')}>${npEsc((ovFirst(c.name)[0] || '?').toUpperCase())}${npPhotoImg(c.name)}${c.fire ? `<span class="fl">${NP_FLAME}</span>` : ''}</button>
        <div><div class="nm">${npEsc(ovFirst(c.name))}${c.me ? ' <span>(you)</span>' : ''}</div>${c.me && c.in && !ov.noTables ? `<button type="button" class="fo me" data-edit-line${npTipAttr('Change your line for today')}>${npEsc(line)}</button>` : `<div class="fo">${npEsc(line)}</div>`}</div>
        ${where ? `<a class="ov2-where${v.open ? ' on' : ''}" href="/facilities/facility.html?id=${encodeURIComponent(v.f.id)}"${npTipAttr(`Rounds: ${v.f.name}`)}>${npEsc(where)}</a>` : '<span></span>'}</div>`; }).join('')}</div>
    ${ov.noTables ? '<p class="ov2-none">Check-ins need the Overview tables in Supabase.</p>' : ''}`;
  el.querySelectorAll('[data-card]').forEach(b => b.onclick = () => npCard(b.dataset.card));
  const e = el.querySelector('[data-edit-line]'); if (e) e.onclick = () => ovFocusOpen(m.meC.line);
}
function ovDrawGood(m) {
  $ov('ov-good').innerHTML = `<div class="ov2-h2"><h2>Good things</h2></div>${m.good.map(g => `<div class="ov2-gd"><span>${g.html}</span><time>${npEsc(ovTime(g.at))}</time></div>`).join('') || '<p class="ov2-none">Thank-yous, fires and cleared flares show here.</p>'}`;
}

// ── I'm in ──
async function ovIn() {
  const me = ov.m && ov.m.meC; if (!me || me.in) return;
  const b = $ov('ov-in'), slot = $ov('ov-slot'), row = { day: npISO(ovNow()), email: ov.me, name: NP_CONFIG.user.fullName, line: '', at: ovNow().toISOString() };
  const br = b.getBoundingClientRect(), sr = slot ? slot.getBoundingClientRect() : null;
  ov.checks.push(row); b.hidden = true;
  const land = () => { ovDraw(); ovFocusOpen(''); };
  if (!OV_RM && sr) {
    const f = document.createElement('div'); f.className = 'ov2-fly'; f.innerHTML = ovAv(me.name); document.body.appendChild(f);
    const x0 = br.left + br.width / 2 - 19, y0 = br.top + br.height / 2 - 19, x1 = sr.left + sr.width / 2 - 19, y1 = sr.top + sr.height / 2 - 19, kf = [];
    for (let i = 0; i <= 20; i++) { const t = i / 20; kf.push({ transform: `translate(${x0 + (x1 - x0) * t}px,${y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * 70}px) scale(${1 + Math.sin(Math.PI * t) * .25})` }); }
    let done = false; const fin = () => { if (done) return; done = true; f.remove(); land(); };
    f.animate(kf, { duration: 750, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' }).onfinish = fin; setTimeout(fin, 900);
  } else land();
  const { error } = await ov.sb.from('crew_checkins').upsert(row, { onConflict: 'day,email' });
  if (error) { ov.checks = ov.checks.filter(c => c !== row); ovFocusClose(); ovDraw(); $ov('ov-first').innerHTML = `<i class="ov2-dot ink"></i><span>Couldn't check you in: ${npEsc(error.message)}</span>`; }
}
function ovFocusOpen(v) {
  const f = $ov('ov-focus'), i = $ov('ov-focus-in'); f.hidden = false; $ov('ov-in').hidden = true; i.value = v || ''; i.focus();
}
function ovFocusClose() { $ov('ov-focus').hidden = true; if (ov.m) ovDrawHead(ov.m); }
async function ovFocusSave() {
  const line = $ov('ov-focus-in').value.trim().slice(0, 120), day = npISO(ovNow()), c = ov.checks.find(x => x.email === ov.me && x.day === day);
  ovFocusClose();
  if (!c || c.line === line) return;
  const was = c.line; c.line = line; ovDraw();
  const { error } = await ov.sb.from('crew_checkins').update({ line }).eq('day', day).eq('email', ov.me);
  if (error) { c.line = was; ovDraw(); }
}

// ── start ──
let ovT = null, ovLast = 0;
const ovSoon = (ms = 1200) => { clearTimeout(ovT); ovT = setTimeout(async () => { ovLast = Date.now(); try { await ovLoad(); ovDraw(); } catch (e) { console.warn('overview: ' + e.message); } }, ms); };
// The relay touches many tickets each sync: reload at most every 30 seconds for those
const ovSoonTix = () => ovSoon(Math.max(3000, 30e3 - (Date.now() - ovLast)));
async function ovStart() {
  $ov('ov-hi').textContent = `${npGreeting()}, ${NP_CONFIG.user.name}`;
  $ov('ov-in').onclick = ovIn;
  $ov('ov-focus').onsubmit = e => { e.preventDefault(); ovFocusSave(); };
  $ov('ov-focus-in').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); ovFocusClose(); } };
  $ov('ov-focus-in').onblur = () => setTimeout(() => { if (!$ov('ov-focus').hidden && !$ov('ov-focus').contains(document.activeElement)) ovFocusSave(); }, 150);
  if (typeof NP_HOSTED === 'undefined' || !NP_HOSTED) {
    $ov('ov-date').innerHTML = `<b>${npEsc(ovNow().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }))}</b>`;
    $ov('ov-run').innerHTML = '<p class="ov2-none">The team\'s run shows on the hosted site (northpoint.nacsi.co).</p>';
    document.querySelector('.ov2-grid').hidden = true; return;
  }
  try {
    ov.sb = await npSb(); await npHoursLoad();
    const { data: s } = await ov.sb.auth.getSession(); ov.me = String((s && s.session && s.session.user && s.session.user.email) || NP_CONFIG.user.email || '').toLowerCase();
    await Promise.all([ovLoad(), ovFire()]); ovLast = Date.now();
    document.body.classList.add('ov2-ready');
    ovDraw();
  } catch (e) {
    console.warn('overview: ' + e.message);
    $ov('ov-first').innerHTML = `<i class="ov2-dot ink"></i><span>Couldn't load the day: ${npEsc(e.message || 'error')}</span>`; return;
  }
  npHereFns.push(() => { if (ov.ready) { ovDrawHead(ov.m = ovModel()); ovDrawCrew(ov.m); } });
  // Ticket links open the ticket here, over Overview, instead of leaving the page (cmd/ctrl-click still opens Tickets)
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href^="/helpdesk/?n="]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault(); ovPeek(new URL(a.href, location.href).searchParams.get('n'));
  });
  document.addEventListener('pointerover', e => { if (!ovFr && e.target.closest && e.target.closest('a[href^="/helpdesk/?n="]')) ovWarm(); });
  // Preview another kind of day (testing). Check-ins and flares made in a preview are real; the day tally isn't saved.
  npHeaderToggle({ id: 'ovday', label: 'Preview a day', note: 'Preview', value: OV_Q.get('day') || '',
    options: [{ value: '', label: 'Today' }, { value: 'day', label: 'Weekday' }, { value: 'mon', label: 'Monday' }, { value: 'fri', label: 'Friday' }],
    onChange: v => { const u = new URL(location.href); if (v) u.searchParams.set('day', v); else u.searchParams.delete('day'); location.href = u.toString(); } });
  ov.sb.channel('overview')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'crew_checkins' }, () => ovSoon(400))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'ticket_flares' }, () => ovSoon(400))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'week_goals' }, () => ovSoon(400))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, ovSoonTix)
    .subscribe();
  setInterval(() => { if (!document.hidden && ov.ready) ovDraw(); }, 60e3);          // clocks and the sun move
  setInterval(() => { if (!document.hidden) { ovFire(true); ovSoon(0); } }, 5 * 60e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ovSoon(200); });
  let rz = null; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => ov.ready && ovDrawRun(ov.m), 120); });
}

// ── A ticket over Overview ──
// The real Tickets sheet in a frame, loaded once in the background after Overview settles. A click only fetches that one ticket.
let ovFr = null, ovFrUp = false, ovFrWant = null, ovFrBack = null;
function ovWarm() {
  if (ovFr) return;
  const w = document.createElement('div'); w.className = 'ov2-peek idle'; w.setAttribute('aria-hidden', 'true');
  const f = document.createElement('iframe'); f.title = 'Ticket'; f.tabIndex = -1; f.src = '/helpdesk/?embed=1';
  w.appendChild(f); document.body.appendChild(w); ovFr = { w, f };
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== f.contentWindow || !e.data) return;
    const k = e.data.np;
    if (k === 'ticket-standby') { ovFrUp = true; if (ovFrWant) { f.contentWindow.postMessage(ovFrWant, location.origin); ovFrWant = null; } }
    else if (k === 'ticket-ready') { const p = w.querySelector('.ov2-peek-prep'); if (p) p.remove(); setTimeout(() => { try { f.contentWindow.focus(); } catch {} }, 60); }
    else if (k === 'ticket-closed') ovPeekClose();
    else if (k === 'ticket-missing') { const p = w.querySelector('.ov2-peek-prep span'); if (p) p.textContent = "Couldn't find it"; setTimeout(ovPeekClose, 1400); }
  });
}
function ovPeek(n) {
  if (!n) return; ovWarm();
  const { w, f } = ovFr; if (!w.classList.contains('idle')) return;
  const t = [...(ov.open || []), ...(ov.closed || []), ...(ov.extra || [])].find(x => String(x.number) === String(n));
  const ask = { np: 'open', id: t ? t.id : null, n };
  ovFrBack = document.activeElement;
  w.classList.remove('idle'); w.removeAttribute('aria-hidden'); document.body.classList.add('ov2-peeking');
  if (!OV_RM) w.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'cubic-bezier(.22,1,.36,1)' });
  if (ovFrUp) f.contentWindow.postMessage(ask, location.origin);
  else { ovFrWant = ask; w.insertAdjacentHTML('beforeend', `<div class="ov2-peek-prep"><b>#${npEsc(n)}</b><span>Opening</span></div>`); }
}
function ovPeekClose() {
  if (!ovFr || ovFr.w.classList.contains('idle')) return;
  const { w } = ovFr; ovFrWant = null;
  const done = () => { w.classList.add('idle'); w.setAttribute('aria-hidden', 'true'); w.querySelectorAll('.ov2-peek-prep').forEach(x => x.remove());
    document.body.classList.remove('ov2-peeking'); if (ovFrBack && ovFrBack.focus) ovFrBack.focus(); ovSoon(300); };
  if (OV_RM) done(); else w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'cubic-bezier(.45,0,.55,1)' }).finished.then(done, done);
}
addEventListener('keydown', e => { if (e.key === 'Escape' && ovFr && !ovFr.w.classList.contains('idle') && !ovFrUp) ovPeekClose(); });
