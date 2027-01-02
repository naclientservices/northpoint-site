// Northpoint: the visit sheet. "I'm here" on a facility page opens it, grown out of the button.
// One step at a time, a progress rail on top, and a dock of quick tools along the bottom:
// a new ticket, people at this facility, vendors, what's open here, and history.
// The checklist itself is npVisitMount (visit.js); this is the frame around it.

const NPV_STEPS = [['met', 'Who you met'], ['fix', "Fix while you're here"], ['wifi', 'Wi-Fi'], ['closet', 'Network closet'], ['stations', 'Nursing stations'],
  ['pcs', 'Computers'], ['tix', 'Tickets'], ['notes', 'Notes'], ['sign', 'Sign off']];
const NPV_OPT = new Set(['fix', 'pcs', 'tix', 'notes']);
const NPV_REQ = NPV_STEPS.filter(([k]) => !NPV_OPT.has(k) && k !== 'sign').length;
const npvIco = p => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const NPV_ICO = {
  plus: npvIco('<path d="M12 5v14M5 12h14"/>'),
  people: npvIco('<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><path d="M16 4.6a3 3 0 0 1 0 6M18 14c1.7.6 2.8 2.2 3 5"/>'),
  open: npvIco('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="2.6"/>'),
  vendor: npvIco('<rect x="3" y="7" width="18" height="12" rx="2"/><path d="M9 7V5h6v2M3 12.5h18"/>'),
  hist: npvIco('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"/><path d="M3.5 3.5v5h5M12 7.5V12l3 2"/>'),
  x: npvIco('<path d="M6 6l12 12M18 6L6 18"/>'),
  phone: npvIco('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
  mail: npvIco('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'),
};
const npvReduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const NPV_EASE = 'cubic-bezier(.2,.8,.2,1)';

function npvStepDone(v, k, pts) {
  switch (k) {
    case 'met': return !!v.met.admin;
    case 'fix': return !!(v.fixes && v.fixes.length);
    case 'wifi': return pts.every(p => npvDown(v.wifi[p]) != null);
    case 'closet': return !!(v.closet.ups && v.closet.secured);
    case 'stations': return !!(v.stations.locks && v.stations.stickies && v.stations.generic);
    case 'pcs': return !!v.pcs;
    case 'tix': return !!(v.quick && v.quick.length);
    case 'notes': return !!String(v.notes || '').trim();
    case 'sign': return v.status === 'signed';
  }
  return false;
}
const npvRequiredDone = (v, pts) => NPV_STEPS.filter(([k]) => !NPV_OPT.has(k) && k !== 'sign' && npvStepDone(v, k, pts)).length;
// The FreeScout location for a facility ("08 - Fireside" for facility 8)
const npvLoc = (h, f) => ((h && h.locations) || []).find(l => { const m = String(l.name).match(/^\s*(\d+)/); return m && String(+m[1]) === String(f.id); }) || null;
async function npvWaitAction(sb, id) {
  for (let i = 0; i < 45; i++) {   // the relay picks it up within a few seconds
    await new Promise(r => setTimeout(r, 2000));
    const { data: q } = await sb.from('ticket_actions').select('done_at,error,result').eq('id', id).single();
    if (q && (q.error || q.done_at)) return q;
  }
  return { timeout: true };
}

// opts: { f, vid, data: () => rounds, me, save, from (the button it grows out of), onSigned(v), onClose({ signed }) }
function npVisitSheet({ f, vid, data, me, save, from, onSigned, onClose }) {
  const get = () => (data().visits || []).find(v => v.id === vid);
  if (!get() || document.querySelector('.vsh')) return;
  const reduce = npvReduce(), pts = () => npvPoints(data(), f.id);
  const root = document.createElement('div'); root.className = 'vsh';
  const DOCK = [['ticket', 'Ticket', NPV_ICO.plus], ['people', 'People', NPV_ICO.people], ['open', 'Open', NPV_ICO.open], ['vendors', 'Vendors', NPV_ICO.vendor], ['hist', 'History', NPV_ICO.hist]];
  const TITLE = { ticket: 'New ticket', people: 'People here', open: "What's open here", vendors: 'Vendors', hist: 'Before you walk in' };
  root.innerHTML = `<div class="vsh-scrim"></div>
    <div class="vsh-panel" role="dialog" aria-modal="true" aria-labelledby="vsh-t" tabindex="-1">
      <header class="vsh-head">
        ${f.logo ? `<img class="vsh-logo" src="${npEsc(f.logo)}" alt="">` : '<span class="vsh-logo"></span>'}
        <div class="vsh-id"><small>Scheduled visit</small><h2 id="vsh-t">${npEsc(f.name)}</h2><span class="vsh-meta" data-meta></span></div>
        <button type="button" class="vsh-cancel" data-vcx>Cancel visit</button>
        <button type="button" class="vsh-close" data-close aria-label="Close. The visit stays open."${npTipAttr('Close. The visit stays open; pick it up from this page.')}>${NPV_ICO.x}</button>
      </header>
      <div class="vsh-rail"><div class="vsh-segs" role="list">${NPV_STEPS.map(([k, l], i) => `<button type="button" class="vsh-seg" role="listitem" data-go="${i}" aria-label="${npEsc(l)}"${npTipAttr(l + (NPV_OPT.has(k) ? ' (optional)' : ''))}><i></i></button>`).join('')}</div>
        <div class="vsh-of"><span data-of></span><span data-req></span></div></div>
      <div class="vsh-stage"><div class="vsh-body"></div></div>
      <footer class="vsh-foot">
        <div class="vsh-drawer" hidden><div class="vsh-dr-head"><b data-drt></b><button type="button" class="vsh-close sm" data-drx aria-label="Close">${NPV_ICO.x}</button></div><div class="vsh-dr-body"></div></div>
        <div class="vsh-dock" role="toolbar" aria-label="Quick tools">${DOCK.map(([k, l, ico]) => `<button type="button" class="vsh-dk" data-dk="${k}" aria-expanded="false">${ico}<span>${l}</span>${k === 'open' ? '<em data-opn hidden></em>' : ''}</button>`).join('')}</div>
        <div class="vsh-nav"><button type="button" class="pol-btn vsh-prev" data-prev>Back</button><button type="button" class="pol-btn primary vsh-next" data-next></button></div>
      </footer>
    </div>`;
  document.body.appendChild(root); document.body.classList.add('vsh-on');
  // Fit the visible screen: a page that's a little too wide, or a phone keyboard, can't push the sheet off it
  const vv = window.visualViewport;
  const fit = () => { if (!vv) return; Object.assign(root.style, { left: vv.offsetLeft + 'px', top: vv.offsetTop + 'px', width: vv.width + 'px', height: vv.height + 'px', right: 'auto', bottom: 'auto' }); };
  fit(); if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
  const $ = s => root.querySelector(s);
  const panel = $('.vsh-panel'), body = $('.vsh-body'), stage = $('.vsh-stage'), drawer = $('.vsh-drawer'), drBody = $('.vsh-dr-body');
  const stepKey = 'np-vstep-' + vid;
  let cur = 0, openDr = null, closing = false, signedNow = get().status === 'signed', net = '';

  // Lazy data, loaded once per sheet
  const cache = {};
  const load = (k, fn) => cache[k] || (cache[k] = Promise.resolve().then(fn).catch(() => null));
  const heart = () => load('heart', async () => { const { data: d } = await (await npSb()).from('datasets').select('data').eq('name', 'tickets-sync').maybeSingle(); return d ? d.data : {}; });
  const people = () => load('people', async () => {
    const lead = [['Administrator', f.administrator_contact || (f.administrator ? { name: f.administrator } : null)], ['DON', f.don_contact || (f.don ? { name: f.don } : null)],
      ['DOR', f.dor_contact || (f.dor ? { name: f.dor } : null)], ['Maintenance', f.maintenance]].filter(([, c]) => c && c.name)
      .map(([role, c]) => ({ name: c.name, email: String(c.email || '').toLowerCase(), phone: c.phone || '', role, n: 0, last: null }));
    let rows = [];
    try { const pad = String(f.id).padStart(2, '0');
      const { data: d } = await (await npSb()).from('tickets').select('customer_name,customer_email,created_at').like('location', pad + ' %').order('created_at', { ascending: false }).limit(3000);
      rows = d || []; } catch {}
    const h = await heart(), ours = new Set(((h && h.users) || []).map(u => String(u.email || '').toLowerCase()));
    const map = new Map(); lead.forEach(p => map.set(p.email || 'lead:' + p.name, p));
    rows.forEach(r => { const e = String(r.customer_email || '').toLowerCase();
      if (!e || ours.has(e) || /^(it|support|helpdesk)@|no-?reply|mailer-daemon/.test(e)) return;
      const p = map.get(e) || { name: r.customer_name || e, email: e, n: 0, last: null };
      p.n++; if (!p.last || r.created_at > p.last) p.last = r.created_at; map.set(e, p); });
    return [...map.values()].sort((a, b) => (b.role ? 1 : 0) - (a.role ? 1 : 0) || b.n - a.n || a.name.localeCompare(b.name));
  });
  const openTix = () => load('tix', async () => { try { delete _npCache.tickets; } catch {} return (await npData('tickets')).filter(t => t.facility_id === f.id && t.status !== 'closed'); });

  // The checklist, one step at a time
  // "Fix while you're here" is left out unless something here is marked for a visit
  let noFix = !((get().fixes || []).length);
  const skip = i => noFix && NPV_STEPS[i][0] === 'fix';
  const beside = (i, d) => { let j = i + d; while (j > 0 && j < NPV_STEPS.length - 1 && skip(j)) j += d; return j; };
  const ctx = { get, data, f, me, knownReady: () => { noFix = false; refresh(); }, save: () => { save(); refresh(); }, quickTicket: () => openDrawer('ticket'),
    cancelled: () => close(), signed: v => { signedNow = true; onSigned && onSigned(v); showReport(v); } };
  npVisitMount(body, ctx);
  const secs = () => [...body.querySelectorAll(':scope > .vs-step'), body.querySelector(':scope > .vs-sign')];
  const part = n => body._npvPart && body._npvPart(n);

  const meta = () => { const v = get(); if (!v) return;
    const min = Math.max(0, Math.round((Date.now() - new Date(v.arrived)) / 60000)), dur = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
    $('[data-meta]').innerHTML = `Arrived ${npvTime(v.arrived)} · ${dur}${net}`; };
  const nav = () => {
    const v = get(), last = NPV_STEPS.length - 1, nx = $('[data-next]'), pv = $('[data-prev]');
    pv.hidden = !cur || signedNow;
    nx.hidden = cur === last || signedNow;
    nx.innerHTML = cur >= last - 1 ? 'Review and sign' : `Next<span>${npEsc(NPV_STEPS[beside(cur, 1)][1])}</span>`;
    const ready = !!v && npvStepDone(v, NPV_STEPS[cur][0], pts());
    if (ready && !nx.classList.contains('ready') && !reduce && !nx.hidden) nx.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(.3,1.5,.5,1)' });
    nx.classList.toggle('ready', ready);
    $('[data-of]').textContent = signedNow ? 'Signed' : `Step ${cur + 1 - (noFix && cur > 1 ? 1 : 0)} of ${NPV_STEPS.length - (noFix ? 1 : 0)}${NPV_OPT.has(NPV_STEPS[cur][0]) ? ' · optional' : ''}`;
    $('[data-req]').textContent = v && !signedNow ? `${npvRequiredDone(v, pts())} of ${NPV_REQ} required done` : '';
  };
  const refresh = () => {
    const v = get(); if (!v) return; const p = pts();
    root.querySelectorAll('.vsh-seg').forEach((b, i) => {
      const k = NPV_STEPS[i][0], done = signedNow || npvStepDone(v, k, p);
      b.hidden = skip(i); b.classList.toggle('done', done); b.classList.toggle('opt', NPV_OPT.has(k)); b.classList.toggle('cur', i === cur && !signedNow);
      b.setAttribute('aria-current', i === cur ? 'step' : 'false');
    });
    meta(); nav();
  };
  const show = i => { secs().forEach((s, j) => { if (s) s.hidden = j !== i; }); };
  const go = to => {
    to = Math.max(0, Math.min(NPV_STEPS.length - 1, to));
    if (to === cur || signedNow) return;
    const dir = to > cur ? 1 : -1, a = secs()[cur], b = secs()[to];
    cur = to; try { sessionStorage.setItem(stepKey, String(cur)); } catch {}
    refresh();
    if (reduce || !a || !b) { show(cur); stage.scrollTop = 0; return; }
    a.getAnimations().forEach(x => x.finish());
    a.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-28 * dir}px)` }], { duration: 130, easing: 'cubic-bezier(.4,0,1,1)' }).onfinish = () => {
      show(cur); stage.scrollTop = 0;
      b.animate([{ opacity: 0, transform: `translateX(${28 * dir}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: NPV_EASE });
    };
  };
  // Pick up where you left off, else the first required step not done
  const v0 = get(), saved = +(sessionStorage.getItem(stepKey) || NaN);
  cur = !isNaN(saved) ? saved : Math.max(0, NPV_STEPS.findIndex(([k]) => !NPV_OPT.has(k) && !npvStepDone(v0, k, pts())));
  if (skip(cur)) cur = beside(cur, 1);
  show(cur); refresh();
  const tick = setInterval(meta, 30000);
  npUptime().then(up => { const st = npFacilityStatus(up, f.id); if (!st) return;
    net = ` · <span class="vsh-net ${st.state}">${npStatusDot({ state: st.state })}${st.state === 'up' ? 'Network up' : st.state === 'pending' ? 'Checking network' : `${st.down.length} down`}</span>`; meta(); }).catch(() => {});
  openTix().then(t => { const e = $('[data-opn]'); if (t && t.length && e) { e.textContent = t.length; e.hidden = false; } });

  // Signed: the exit report takes the stage
  function showReport(v) {
    closeDrawer(true); refresh(); root.classList.add('signed');
    const paint = () => { npVisitReport(body, v, f, { data: data(), save, done: () => close() }); stage.scrollTop = 0; };
    if (reduce) return paint();
    body.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 140 }).onfinish = () => {
      paint(); body.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: NPV_EASE }); };
    const ok = document.createElement('span'); ok.className = 'vsh-ok';
    ok.innerHTML = '<svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-16"/></svg>Signed';
    $('.vsh-id small').replaceWith(ok);
  }
  if (signedNow) showReport(get());

  // ── Quick tools ──
  async function openDrawer(k, pre = {}) {
    if (openDr === k && !pre.again) return closeDrawer();
    openDr = k;
    root.querySelectorAll('.vsh-dk').forEach(b => { const on = b.dataset.dk === k; b.classList.toggle('on', on); b.setAttribute('aria-expanded', on); });
    $('[data-drt]').textContent = TITLE[k];
    drBody.innerHTML = '<p class="note vsh-wait">Loading…</p>';
    if (drawer.hidden) { drawer.hidden = false; if (!reduce) drawer.animate([{ transform: 'translateY(28px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: NPV_EASE }); }
    else if (!reduce) drBody.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
    await DRAW[k](drBody, pre);
  }
  function closeDrawer(now) {
    if (!openDr) return; openDr = null;
    root.querySelectorAll('.vsh-dk').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-expanded', 'false'); });
    if (now || reduce) { drawer.hidden = true; return; }
    drawer.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(28px)', opacity: 0 }], { duration: 180, easing: 'cubic-bezier(.4,0,1,1)' }).onfinish = () => { if (!openDr) drawer.hidden = true; };
  }
  const touch = v => { v.updated = new Date().toISOString(); save(); refresh(); };
  const toggleMet = p => { const v = get(); if (!v || v.status !== 'open') return;
    if (p.role === 'Administrator') v.met.admin = !v.met.admin;
    else v.met.people = v.met.people.includes(p.name) ? v.met.people.filter(x => x !== p.name) : [...v.met.people, p.name];
    touch(v); part('met'); part('sign'); };
  const isMet = p => { const v = get(); return p.role === 'Administrator' ? !!v.met.admin : (v.met.people || []).includes(p.name); };
  const short = n => String(n).replace(/\s+(Post[- ]Acute.*|Care Center|Health Care.*|Convalescent.*|Rehabilitation.*|Rehab.*|Health C.*)$/i, '');

  const DRAW = {
    // A ticket in four taps: who, what, open. It lands on this visit.
    ticket: async (db, pre) => {
      const v = get(), ppl = (await people()) || [];
      const sugg = ppl.filter(p => p.email && (p.role || isMet(p))).slice(0, 6);
      db.innerHTML = `<form class="vsh-form" novalidate>
        <label><span>For</span><input class="pol-in" type="email" name="email" list="vsh-ppl" placeholder="Their email, or tap a name" autocomplete="off" value="${npEsc(pre.email || '')}"></label>
        ${sugg.length ? `<div class="vs-chips vsh-sugg">${sugg.map(p => `<button type="button" class="vs-chip ${pre.email === p.email ? 'on' : ''}" data-fill="${npEsc(p.email)}" data-name="${npEsc(p.name)}">${npEsc(p.name)}${p.role ? `<small>${npEsc(p.role)}</small>` : ''}</button>`).join('')}</div>` : ''}
        <input type="hidden" name="name" value="${npEsc(pre.name || '')}">
        <label><span>What's wrong</span><input class="pol-in" name="subject" maxlength="200" placeholder="e.g. Station 2 printer won't print"></label>
        <label><span>Details</span><textarea class="pol-in" name="details" rows="3" maxlength="9000" placeholder="Optional"></textarea></label>
        <label class="vsh-chk"><input type="checkbox" name="talked" checked> I talked to them</label>
        <div class="vsh-go"><button type="submit" class="pol-btn primary">Open ticket</button><span class="note" role="status" data-msg></span></div>
      </form><datalist id="vsh-ppl">${ppl.filter(p => p.email).map(p => `<option value="${npEsc(p.email)}">${npEsc(p.name)}</option>`).join('')}</datalist>`;
      const fm = db.querySelector('form'), msg = db.querySelector('[data-msg]'), btn = fm.querySelector('[type=submit]');
      (pre.email ? fm.subject : fm.email).focus({ preventScroll: true });
      const say = (t, el) => { msg.textContent = t; msg.classList.add('vsh-bad'); el && el.focus(); };
      fm.onclick = e => { const b = e.target.closest('[data-fill]'); if (!b) return;
        fm.email.value = b.dataset.fill; fm.name.value = b.dataset.name; fm.querySelectorAll('[data-fill]').forEach(x => x.classList.toggle('on', x === b)); fm.subject.focus(); };
      fm.email.oninput = () => { const p = ppl.find(x => x.email && x.email === fm.email.value.trim().toLowerCase()); fm.name.value = p ? p.name : ''; };
      fm.onsubmit = async e => {
        e.preventDefault(); msg.classList.remove('vsh-bad');
        const email = fm.email.value.trim(), subject = fm.subject.value.trim(), details = fm.details.value.trim();
        if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return say("Add who it's for.", fm.email);
        if (!subject) return say("Add what's wrong.", fm.subject);
        btn.disabled = true; msg.textContent = 'Opening…';
        try {
          const sb = await npSb(), loc = npvLoc(await heart(), f);
          const { data: a, error } = await sb.from('ticket_actions').insert({ ticket_id: 0, kind: 'create', body: details || `${subject}\n\nLogged on site during a visit.`,
            data: { email, name: fm.name.value, subject, location: loc ? String(loc.id) : '', assign: true, talked: fm.talked.checked } }).select().single();
          if (error) throw error;
          const q = await npvWaitAction(sb, a.id);
          if (q.timeout) { btn.disabled = false; return say('Sent. The relay is slow right now; it opens when it catches up.'); }
          if (q.error) throw new Error(q.error);
          const n = q.result && q.result.number, w = get();
          if (w) { w.quick = [...(w.quick || []), { n: n ? String(n) : '', s: subject, at: new Date().toISOString() }]; touch(w); part('tix'); }
          delete cache.tix;
          if (openDr !== 'ticket') return;
          db.innerHTML = `<div class="vsh-done"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-16"/></svg>
            <b>${n ? `Opened #${npEsc(n)}` : 'Opened'}</b><span>${npEsc(subject)}</span>${loc ? '' : '<small>No FreeScout location for this facility, so it has none. Set it in FreeScout.</small>'}
            <div class="vsh-go"><button type="button" class="pol-btn" data-again>Another</button><button type="button" class="pol-btn primary" data-drx>Done</button></div></div>`;
        } catch (err) { btn.disabled = false; say("Couldn't open it: " + (err.message || err)); }
      };
    },
    // Everyone at this facility who has ever sent a ticket, leadership first. Tap Met, call, email, or start a ticket for them.
    people: async db => {
      const ppl = (await people()) || [];
      db.innerHTML = `<input class="pol-in vsh-search" type="search" placeholder="Search ${ppl.length} ${ppl.length === 1 ? 'person' : 'people'} at ${npEsc(short(f.name))}" aria-label="Search people"><ul class="vsh-ppl"></ul><p class="note vsh-more" hidden></p>`;
      const list = db.querySelector('ul'), s = db.querySelector('input'), more = db.querySelector('.vsh-more');
      const row = (p, i) => `<li><span class="vsh-av">${npEsc(npInitials(p.name))}</span>
        <div class="vsh-who"><b>${npEsc(p.name)}</b><small>${npEsc([p.role, p.email, p.n ? `${p.n} ticket${p.n > 1 ? 's' : ''}, last ${npAgo(p.last)}` : ''].filter(Boolean).join(' · '))}</small></div>
        <div class="vsh-acts">${p.phone ? `<a class="vsh-act" href="tel:${npEsc(p.phone)}" aria-label="Call ${npEsc(p.name)}">${NPV_ICO.phone}</a>` : ''}${p.email ? `<a class="vsh-act" href="mailto:${npEsc(p.email)}" aria-label="Email ${npEsc(p.name)}">${NPV_ICO.mail}</a>` : ''}${p.email ? `<button type="button" class="vsh-act" data-pt="${i}" aria-label="New ticket for ${npEsc(p.name)}"${npTipAttr('New ticket for them')}>${NPV_ICO.plus}</button>` : ''}
          <button type="button" class="vsh-met ${isMet(p) ? 'on' : ''}" data-pm="${i}" aria-pressed="${isMet(p)}">Met</button></div></li>`;
      let shown = [];
      const paint = () => { const q = s.value.trim().toLowerCase();
        const hit = ppl.map((p, i) => [p, i]).filter(([p]) => !q || [p.name, p.email, p.role].join(' ').toLowerCase().includes(q));
        shown = hit.slice(0, 40); list.innerHTML = shown.map(([p, i]) => row(p, i)).join('') || '<li class="note">Nobody by that name. Add them on the Who you met step.</li>';
        more.hidden = hit.length <= shown.length; more.textContent = `Showing ${shown.length} of ${hit.length}. Search to narrow it.`; };
      paint(); s.oninput = paint;
      list.onclick = e => {
        const m = e.target.closest('[data-pm]'); if (m) { const p = ppl[+m.dataset.pm]; toggleMet(p); const on = isMet(p); m.classList.toggle('on', on); m.setAttribute('aria-pressed', on);
          if (on && !reduce) m.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(.3,1.5,.5,1)' }); return; }
        const t = e.target.closest('[data-pt]'); if (t) { const p = ppl[+t.dataset.pt]; openDrawer('ticket', { email: p.email, name: p.name, again: true }); }
      };
    },
    // Open tickets and Open Work for this facility
    open: async db => {
      const [t, work] = await Promise.all([openTix(), npStoreGet('work')]);
      const tix = (t || []).slice().sort((a, b) => String(a.opened).localeCompare(String(b.opened)));
      const w = Object.entries(work || {}).filter(([, x]) => x.facility === f.id && x.status !== 'Done' && x.status !== 'Dropped');
      db.innerHTML = `<h4>Tickets · ${tix.length}</h4>${tix.length ? `<ul class="vsh-list">${tix.map(x => `<li><a href="/helpdesk/?open=${x.ticket_id}" target="_blank" rel="noopener"><b>${npEsc(x.id)}</b>${npEsc(x.subject || '(no subject)')}</a><small>${npEsc(x.requester || '')} · opened ${npAgo(x.opened)}${x.status === 'pending' ? ' · waiting' : ''}</small></li>`).join('')}</ul>` : '<p class="note">None open.</p>'}
        <h4>Open Work · ${w.length}</h4>${w.length ? `<ul class="vsh-list">${w.map(([id, x]) => `<li><a href="/work/?item=${encodeURIComponent(id)}" target="_blank" rel="noopener"><b>${npEsc(x.status || 'Not started')}</b>${npEsc(x.title || 'Untitled')}</a>${x.next ? `<small>Next: ${npEsc(x.next)}</small>` : ''}</li>`).join('')}</ul>` : '<p class="note">Nothing in Open Work for this facility.</p>'}`;
    },
    // Carriers and vendors: what's recorded for the facility, plus a list you keep here
    vendors: async (db, pre) => {
      const [store, sw, ph] = await Promise.all([npStoreGet('vendors'), load('sw', () => npData('software')), load('ph', () => npData('phones'))]);
      const p = (ph || []).find(x => x.facility_id === f.id) || {};
      const used = (sw || []).filter(x => x.vendor && x.used_at && (x.used_at === f.name || f.name.toLowerCase().includes(String(x.used_at).toLowerCase()) || /^all/i.test(x.used_at)));
      const miss = '<span class="fh-missing">Not recorded</span>';
      const row = (x, scope, i) => `<li><div class="vsh-who"><b>${npEsc(x.name)}</b><small>${npEsc([x.what, x.acct ? 'Acct ' + x.acct : ''].filter(Boolean).join(' · '))}</small></div>
        <div class="vsh-acts">${x.phone ? `<a class="vsh-act" href="tel:${npEsc(x.phone)}" aria-label="Call ${npEsc(x.name)}">${NPV_ICO.phone}</a>` : ''}<button type="button" class="vsh-act" data-vrm="${scope}|${i}" aria-label="Remove ${npEsc(x.name)}">${NPV_ICO.x}</button></div></li>`;
      const list = scope => (store[scope] || []).length ? `<ul class="vsh-ppl">${store[scope].map((x, i) => row(x, scope, i)).join('')}</ul>` : '<p class="note">None saved yet.</p>';
      db.innerHTML = `<dl class="vsh-kv"><dt>Internet</dt><dd>${f.isp ? npEsc(f.isp) : miss}${f.circuit ? ` · ${npEsc(f.circuit)}` : ''}</dd><dt>Phones</dt><dd>${p.carrier ? npEsc(p.carrier) : miss}</dd></dl>
        <h4>This facility</h4>${list(f.id)}<h4>Every facility</h4>${list('all')}
        <button type="button" class="vs-link-btn" data-vadd ${pre.add ? 'hidden' : ''}>+ Add a vendor</button>
        <form class="vsh-form vsh-vform" ${pre.add ? '' : 'hidden'} novalidate>
          <label><span>Name</span><input class="pol-in" name="name" maxlength="80" placeholder="e.g. TPx support"></label>
          <label><span>For</span><input class="pol-in" name="what" maxlength="120" placeholder="e.g. Internet and phones"></label>
          <label><span>Phone</span><input class="pol-in" name="phone" type="tel" maxlength="40"></label>
          <label><span>Account</span><input class="pol-in" name="acct" maxlength="60" placeholder="Optional"></label>
          <div class="vs-chips"><label class="vsh-chk"><input type="radio" name="scope" value="${npEsc(f.id)}" checked> This facility</label><label class="vsh-chk"><input type="radio" name="scope" value="all"> Every facility</label></div>
          <div class="vsh-go"><button type="submit" class="pol-btn primary">Save</button><button type="button" class="pol-btn" data-vcancel>Cancel</button></div>
        </form>
        ${used.length ? `<details class="vsh-det"><summary>Software vendors · ${used.length}</summary><ul class="vsh-list">${used.map(x => `<li><span><b>${npEsc(x.name)}</b>${npEsc(x.vendor)}</span></li>`).join('')}</ul></details>` : ''}`;
      const fm = db.querySelector('form');
      if (pre.add) fm.name.focus();
      db.onclick = async e => {
        if (e.target.closest('[data-vadd]')) { e.target.closest('[data-vadd]').hidden = true; fm.hidden = false; fm.name.focus(); return; }
        if (e.target.closest('[data-vcancel]')) { fm.hidden = true; db.querySelector('[data-vadd]').hidden = false; return; }
        const rm = e.target.closest('[data-vrm]'); if (!rm) return;
        const [scope, i] = rm.dataset.vrm.split('|'), s2 = await npStoreGet('vendors'), x = (s2[scope] || [])[+i];
        if (!x) return;
        const r = await npAsk({ title: `Remove ${x.name}?`, text: scope === 'all' ? 'It comes off the list for every facility.' : 'It comes off this facility.', buttons: [['rm', 'Remove'], ['', 'Keep', true]] });
        if (r.pick !== 'rm') return;
        s2[scope].splice(+i, 1); await npStorePut('vendors', s2); DRAW.vendors(db, {});
      };
      fm.onsubmit = async e => {
        e.preventDefault(); const name = fm.name.value.trim(); if (!name) return fm.name.focus();
        const s2 = await npStoreGet('vendors'), scope = fm.scope.value;
        (s2[scope] = s2[scope] || []).push({ name, what: fm.what.value.trim(), phone: fm.phone.value.trim(), acct: fm.acct.value.trim(), by: me, at: new Date().toISOString() });
        if (await npStorePut('vendors', s2)) DRAW.vendors(db, {}); else npAsk({ title: "Couldn't save", text: 'Try again in a moment.', buttons: [['', 'OK', true]] });
      };
    },
    // The latest check-in notes (what the administrator raised) and the last visit
    hist: async db => {
      const d = data(), prev = (d.visits || []).filter(x => x.facility === f.id && x.status === 'signed' && x.id !== vid).sort((a, b) => b.signed.localeCompare(a.signed))[0];
      const logs = (d.log || []).filter(e => e.facility === f.id && e.kind !== 'baseline' && e.notes && e.visitId !== vid).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
      db.innerHTML = `<h4>Latest check-ins</h4>${logs.length ? logs.map(e => `<div class="vsh-note"><small>${npEsc(npParse(e.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))} · ${npEsc(e.kind)} · ${npEsc(e.by || '')}</small><p>${npEsc(e.notes)}</p></div>`).join('') : '<p class="note">No check-in notes yet.</p>'}
        <h4>Last visit</h4>${prev ? `<small class="vsh-sub">${npEsc(npvDay(prev.signed))} · ${npEsc(prev.by)}</small>${npVisitSummary(prev, f, d)}` : '<p class="note">This is the first visit here.</p>'}`;
    },
  };

  // ── Open and close: it grows out of the button and folds back into it ──
  const radius = () => parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0;
  const insetTo = r => { const p = panel.getBoundingClientRect(), c = (n, max) => Math.max(0, Math.min(n, max - 2));
    return `inset(${c(r.top - p.top, p.height)}px ${c(p.right - r.right, p.width)}px ${c(p.bottom - r.bottom, p.height)}px ${c(r.left - p.left, p.width)}px round 14px)`; };
  const full = () => `inset(0px 0px 0px 0px round ${radius()}px)`;
  const btnRect = () => { const r = from && from.isConnected && from.getBoundingClientRect(); return r && r.width && r.bottom > 0 && r.top < innerHeight ? r : null; };
  if (!reduce) {
    const r = btnRect();
    $('.vsh-scrim').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
    if (r) panel.animate([{ clipPath: insetTo(r) }, { clipPath: full() }], { duration: 460, easing: NPV_EASE });
    else panel.animate([{ opacity: 0, transform: 'translateY(18px) scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 340, easing: NPV_EASE });
    [...panel.querySelectorAll('.vsh-head, .vsh-rail, .vsh-stage, .vsh-foot')].forEach((el, i) =>
      el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 360, delay: 140 + i * 50, easing: NPV_EASE, fill: 'backwards' }));
  }
  panel.focus({ preventScroll: true });

  async function close() {
    if (closing) return; closing = true; clearInterval(tick); closeDrawer(true);
    removeEventListener('keydown', onKey, true);
    if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); }
    if (!reduce) {
      const r = btnRect();
      $('.vsh-scrim').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
      panel.querySelectorAll('.vsh-head, .vsh-rail, .vsh-stage, .vsh-foot').forEach(el => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }));
      const a = r ? panel.animate([{ clipPath: full() }, { clipPath: insetTo(r) }], { duration: 320, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' })
        : panel.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(14px) scale(.985)' }], { duration: 220, fill: 'forwards' });
      await a.finished.catch(() => {});
    }
    root.remove(); document.body.classList.remove('vsh-on');
    if (from && from.isConnected) from.focus({ preventScroll: true });
    onClose && onClose({ signed: signedNow });
  }

  // Cancel from the header, same as the one on Sign off: kept on record as cancelled, nothing logged in Rounds
  async function cancelVisit() {
    const v = get(); if (!v || v.status !== 'open') return;
    const r = await npAsk({ title: 'Cancel this visit?', text: 'It stays on record as cancelled. Nothing is logged in Rounds.', buttons: [['cancel', 'Cancel visit'], ['', 'Keep going', true]] });
    if (r.pick !== 'cancel') return;
    v.status = 'cancelled'; v.updated = new Date().toISOString(); save(); close();
  }

  // ── Wiring ──
  function onKey(e) {
    if (document.querySelector('.np-ask')) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return openDr ? closeDrawer() : close(); }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
    if (!typing && !openDr && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); go(beside(cur, e.key === 'ArrowRight' ? 1 : -1)); }
  }
  addEventListener('keydown', onKey, true);
  root.addEventListener('click', e => {
    if (e.target.closest('[data-close]') || e.target.classList.contains('vsh-scrim')) return close();
    if (e.target.closest('[data-vcx]')) return cancelVisit();
    if (e.target.closest('[data-drx]')) return closeDrawer();
    if (e.target.closest('[data-again]')) return openDrawer('ticket', { again: true });
    const dk = e.target.closest('[data-dk]'); if (dk) return openDrawer(dk.dataset.dk);
    const sg = e.target.closest('[data-go]'); if (sg) return go(+sg.dataset.go);
    if (e.target.closest('[data-next]')) return go(beside(cur, 1));
    if (e.target.closest('[data-prev]')) return go(beside(cur, -1));
    if (openDr && stage.contains(e.target) && !e.target.closest('button, a, input, textarea, select, label')) closeDrawer();
  });
  // Swipe between steps on a phone (not inside the Wi-Fi rows or text)
  let sx = null, sy = null;
  stage.addEventListener('touchstart', e => { if (openDr || e.target.closest('input, textarea, select')) { sx = null; return; } sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) go(cur + (dx < 0 ? 1 : -1)); }, { passive: true });
  return { close };
}
