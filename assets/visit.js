// Northpoint: the scheduled visit checklist.
// Capture first (speed tests), touch second (taps), type last (one notes box). No location is collected.
// Inline on Rounds via npVisitMount; read-only on /rounds/visit.html via npVisitSummary + npVisitReport (the exit report).
// A visit lives in the Rounds record (data.visits); test spots per facility in data.points.

const NPV_POINTS = ["Nurses' station", 'Dining room', 'Therapy gym', 'Admin office'];
const NPV_SPEED = 'https://speed.cloudflare.com';
let npvRun = null;   // the speed test running now: { id, i, phase, mbps }

function npVisitNew(fid, by) {
  const now = new Date().toISOString();
  return { id: 'v' + Date.now().toString(36), facility: fid, by, arrived: now, updated: now, status: 'open',
    met: { admin: false, people: [] }, wifi: {}, closet: { ups: '', secured: '', labeled: false }, pcs: false,
    stations: { locks: '', stickies: '', generic: '' }, notes: '', confirm: false };
}
const npvPoints = (data, fid) => (data.points || {})[fid] || NPV_POINTS;
const npvDown = w => !w ? null : w.down != null ? w.down : w.mbps ? +w.mbps : null;
const npvTime = iso => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const npvDay = iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const npvFirst = n => String(n || '').trim().split(/\s+/)[0] || '';

function npvMissing(v, pts) {
  const m = [];
  if (!v.met.admin) m.push('meet the administrator');
  const left = pts.filter(p => npvDown(v.wifi[p]) == null).length;
  if (left) m.push(`Wi-Fi (${left} spot${left > 1 ? 's' : ''})`);
  if (!v.closet.ups || !v.closet.secured) m.push('closet');
  if (!v.stations.locks || !v.stations.stickies || !v.stations.generic) m.push('nursing stations');
  return m;
}

// ── Capture: speed test from this phone, against Cloudflare's public speed test ──
async function npSpeedTest(tick = () => {}) {
  const q = () => '&r=' + Math.random().toString(36).slice(2);
  // Ping: median of 5 tiny requests
  const pings = [];
  for (let i = 0; i < 5; i++) { const t = performance.now(); await fetch(`${NPV_SPEED}/__down?bytes=0${q()}`, { cache: 'no-store' }); pings.push(performance.now() - t); }
  const ping = Math.round(pings.sort((a, b) => a - b)[2]);
  // Download: 4 streams for 5 s; the first second is warm-up and doesn't count
  const down = await new Promise(resolve => {
    const ctl = new AbortController(), t0 = performance.now(), WARM = 1000, RUN = 5000;
    let bytes = 0, warmBytes = null;
    const rate = () => warmBytes == null ? bytes * 8 / ((performance.now() - t0) / 1000) / 1e6 : (bytes - warmBytes) * 8 / ((performance.now() - t0 - WARM) / 1000) / 1e6;
    const worker = async () => {
      while (performance.now() - t0 < RUN) {
        try {
          const r = await fetch(`${NPV_SPEED}/__down?bytes=25000000${q()}`, { cache: 'no-store', signal: ctl.signal }), rd = r.body.getReader();
          for (;;) { const { done, value } = await rd.read(); if (done) break; bytes += value.length; tick('down', rate()); }
        } catch { return; }
      }
    };
    setTimeout(() => { warmBytes = bytes; }, WARM);
    setTimeout(() => { const v = rate(); ctl.abort(); resolve(v); }, RUN);
    for (let i = 0; i < 4; i++) worker();
  });
  // Upload: 3 streams of 1 MB posts; stop starting new ones after 5 s, count what finished
  const blob = new Blob([new Uint8Array(1e6)], { type: 'text/plain' });
  const up = await (async () => {
    const t0 = performance.now(); let bytes = 0, end = t0;
    const worker = async () => {
      while (performance.now() - t0 < 5000) {
        try { await fetch(`${NPV_SPEED}/__up?${q().slice(1)}`, { method: 'POST', body: blob, cache: 'no-store' }); bytes += 1e6; end = performance.now();
          tick('up', bytes * 8 / ((end - t0) / 1000) / 1e6); } catch { return; }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    return bytes ? bytes * 8 / ((end - t0) / 1000) / 1e6 : 0;
  })();
  const r1 = n => n >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
  return { down: r1(down), up: r1(up), ping, at: new Date().toISOString() };
}

// ── The checklist, mounted into an element. ctx: { get, data, f, me, save, signed, cancelled } ──
function npVisitMount(el, ctx) {
  const v0 = ctx.get(); if (!v0) return;
  el.dataset.vmount = v0.id; el._npv = ctx;
  let tix = [], known = [], knownUp = null;
  // What's marked "Known, needs on-site visit" here. Nothing marked: the step stays hidden.
  const loadKnown = async () => {
    if (typeof npnLoad !== 'function' || typeof NP_HOSTED === 'undefined' || !NP_HOSTED) return;
    try { [known, knownUp] = await Promise.all([npnLoad({ facility: ctx.f.id }), npUptime()]); } catch { return; }
    const v = ctx.get(); if (!v || v.status !== 'open' || !(known.length || (v.fixes || []).length)) return;
    part('fix'); if (ctx.knownReady) ctx.knownReady(); else { const s = el.querySelector('[data-part="fix"]'); if (s) s.closest('.vs-step').hidden = false; }
  };
  const touch = v => { v.updated = new Date().toISOString(); ctx.save(); };
  const part = name => { const v = ctx.get(), host = el.querySelector(`[data-part="${name}"]`); if (v && host) host.innerHTML = parts[name](v); };
  const loadTix = async () => {
    const v = ctx.get(); if (!v) return;
    try { delete _npCache.tickets; } catch {}
    const all = await npData('tickets'), t0 = new Date(v.arrived);
    tix = all.filter(t => t.facility_id === ctx.f.id && t.opened && new Date(t.opened) >= t0);
    part('tix');
  };
  const chip = (on, attr, label, sub) => `<button type="button" class="vs-chip ${on ? 'on' : ''}" ${attr} aria-pressed="${on}">${npEsc(label)}${sub ? `<small>${npEsc(sub)}</small>` : ''}</button>`;
  const pick = (v, k, label, opts) => { const cur = k.split('.').reduce((a, p) => a && a[p], v);
    return `<div class="vs-yn"><span>${label}</span><div class="vs-chips">${opts.map(([o, l]) => chip(cur === o, `data-set="${k}" data-val="${o}"`, l)).join('')}</div></div>`; };
  const yn = (v, k, label) => pick(v, k, label, [['yes', 'Yes'], ['no', 'No']]);
  const tog = (v, k, label) => { const cur = k.split('.').reduce((a, p) => a && a[p], v); return `<div class="vs-chips">${chip(!!cur, `data-tog="${k}"`, label)}</div>`; };
  const step = (n, title, body, tip, name) => `<section class="vs-step"><h3><i>${n}</i>${title}${tip ? ' ' + npInfo(tip) : ''}</h3><div data-part="${name || 's' + n}">${body}</div></section>`;
  const people = f => [['admin', f.administrator, 'Administrator'], ['don', f.don, 'DON'], ['dor', f.dor, 'DOR'], ['maint', f.maintenance && f.maintenance.name, 'Maintenance']].filter(x => x[1]);

  const parts = {
    where: v => `Arrived ${npvTime(v.arrived)}`,
    met: v => {
      const known = people(ctx.f), names = known.map(x => x[1]);
      return `<div class="vs-chips">${known.map(([k, n, role]) => chip(k === 'admin' ? v.met.admin : v.met.people.includes(n), `data-meet="${npEsc(n)}" data-admin="${k === 'admin' ? 1 : ''}"`, n, role)).join('')}
        ${v.met.people.filter(n => !names.includes(n)).map(n => chip(true, `data-meet="${npEsc(n)}"`, n)).join('')}
        <button type="button" class="vs-chip add" data-addmeet>+ Someone else</button></div>`;
    },
    fix: v => `<ul class="npn-list">${known.map(n => { const st = npnState(n, knownUp);
        return `<li><div><b>${npEsc(npnWhat(n))}</b><small class="${st.up ? 'ok' : ''}">${npEsc(st.txt)} · ${npEsc(npnFirst(n.created_name))}, ${npEsc(npnDay(n.created_at))}</small>${n.note ? `<p>${npEsc(n.note)}</p>` : ''}</div><button type="button" class="pol-btn" data-nfix="${n.id}">Fixed</button></li>`; }).join('')}
      ${(v.fixes || []).map(x => `<li class="done"><div><b>${npEsc(x.what)}</b><small class="ok">Fixed</small><p>${npEsc(x.fix)}</p></div></li>`).join('')}</ul>`,
    wifi: v => {
      const prev = ctx.data().visits.filter(x => x.facility === v.facility && x.status === 'signed' && x.id !== v.id).sort((a, b) => b.signed.localeCompare(a.signed))[0];
      return `<div class="vs-pts">${npvPoints(ctx.data(), v.facility).map((p, i) => {
        const w = v.wifi[p], was = prev && npvDown(prev.wifi[p]), run = npvRun && npvRun.id === v.id && npvRun.i === i;
        const res = run ? `<span class="vs-live">${npvRun.phase === 'ping' ? 'Starting…' : `${npvRun.phase === 'down' ? 'Download' : 'Upload'} ${Math.round(npvRun.mbps || 0)} Mbps`}</span>`
          : w && w.err ? `<span class="vs-err">Couldn't reach the test.</span> <button type="button" class="vs-link-btn" data-manual="${i}">Enter it</button>`
          : npvDown(w) != null ? `<b>${npvDown(w)}</b> down${w.up != null ? ` · ${w.up} up · ${w.ping} ms` : ''}${w.manual ? ' <small>by hand</small>' : ''}`
          : was != null ? `<small>Last time: ${was} down</small>` : '';
        return `<div class="vs-pt-row"><span class="vs-pt">${npEsc(p)}</span><span class="vs-res">${res}</span>
          <button type="button" class="pol-btn ${npvDown(w) != null ? '' : 'primary'} vs-test" data-test="${i}" ${npvRun ? 'disabled' : ''}>${run ? 'Testing' : npvDown(w) != null ? 'Retest' : 'Test'}</button>
          <button type="button" class="vs-x" data-rmpt="${i}" aria-label="Remove ${npEsc(p)}" ${npvRun ? 'disabled' : ''}>×</button></div>`;
      }).join('')}</div><button type="button" class="vs-link-btn" data-addpt>+ Add a spot</button>`;
    },
    closet: v => yn(v, 'closet.ups', 'UPS present and working') + yn(v, 'closet.secured', 'Closet locked') + tog(v, 'closet.labeled', 'Labeled what I touched'),
    stations: v => yn(v, 'stations.locks', 'Screens lock when idle')
      + pick(v, 'stations.stickies', 'Passwords on sticky notes', [['none', 'None'], ['fixed', 'Found, fixed']])
      + pick(v, 'stations.generic', 'Someone on a generic account', [['none', 'None'], ['moved', 'Found, moved']]),
    pcs: v => tog(v, 'pcs', 'Spot-checked the flagged computers'),
    tix: v => { const seen = new Set(tix.map(t => String(t.id).replace('#', ''))), q = (v.quick || []).filter(x => x.n && !seen.has(String(x.n)));
      return `${tix.length || q.length ? `<ul class="vs-tix">${tix.map(t => `<li><a href="/helpdesk/?open=${t.ticket_id}" target="_blank" rel="noopener">${npEsc(t.id)}</a> ${npEsc(t.subject || '')}</li>`).join('')}${q.map(x => `<li><a href="/helpdesk/?n=${npEsc(x.n)}" target="_blank" rel="noopener">#${npEsc(x.n)}</a> ${npEsc(x.s || '')}</li>`).join('')}</ul>` : '<p class="note" style="margin:0">None opened since you arrived.</p>'}
      ${ctx.quickTicket ? '<button type="button" class="vs-link-btn" data-vqt>+ New ticket</button>' : `<a class="vs-link-btn" href="/helpdesk/?f=${encodeURIComponent(ctx.f.id)}" target="_blank" rel="noopener">+ New ticket</a>`}`; },
    sign: v => { const m = npvMissing(v, npvPoints(ctx.data(), v.facility));
      return (m.length ? `<p class="note vs-miss">Still needed: ${npEsc(m.join(', '))}</p>` : '')
        + `<div class="vs-chips">${chip(!!v.confirm, 'data-tog="confirm"', 'I confirm this is accurate')}</div>
        <div class="vs-sign-row"><button type="button" class="pol-btn primary" data-sign ${m.length || !v.confirm ? 'disabled' : ''}>Sign off</button>
        <button type="button" class="vs-quiet" data-vcancel>Cancel visit</button></div>`; },
  };

  const draw = () => { const v = ctx.get(); if (!v) return;
    el.innerHTML = `<p class="vs-where" data-part="where">${parts.where(v)}</p>`
      + step(1, 'Who you met', parts.met(v), 'The administrator is required. Tap everyone who joined.', 'met')
      + step(2, "Fix while you're here", parts.fix(v), 'Marked on Network health as needing a visit. Anything you leave comes up again next time.', 'fix').replace('<section', '<section hidden')
      + step(3, 'Wi-Fi', parts.wifi(v), 'Join the facility Wi-Fi, stand at each spot and tap Test. Same spots every visit. A weak spot is a ticket, not a known dead corner.', 'wifi')
      + step(4, 'Network closet', parts.closet(v), 'Locked is recorded only. Label whatever you touch; no overhaul.', 'closet')
      + step(5, 'Nursing stations', parts.stations(v), 'Service first: fix it with the person, then log it. One at a time.', 'stations')
      + step(6, 'Computers', parts.pcs(v), 'Quarterly. The monthly check is remote.', 'pcs')
      + step(7, 'Tickets', parts.tix(v), 'Tickets for this facility opened since you arrived show up here. One problem, one ticket.', 'tix')
      + step(8, 'Notes', `<textarea data-notes placeholder="Anything else? What they raised, what's still down." aria-label="Notes">${npEsc(v.notes || '')}</textarea>`, '', 'notes')
      + `<div class="vs-sign" data-part="sign">${parts.sign(v)}</div>`; };
  el._npvPart = part;
  draw(); loadTix(); loadKnown();
  window.__npvFocus = loadTix;
  if (!window.__npvFocusOn) { window.__npvFocusOn = true; addEventListener('focus', () => window.__npvFocus && window.__npvFocus()); }

  const runTest = async i => {
    const v = ctx.get(), p = npvPoints(ctx.data(), v.facility)[i];
    if (navigator.connection && navigator.connection.type === 'cellular') {
      await npAsk({ title: "You're on cellular", text: 'Join the facility Wi-Fi first, then test.', buttons: [['', 'OK', true]] }); return;
    }
    npvRun = { id: v.id, i, phase: 'ping', mbps: 0 }; part('wifi');
    let last = 0;
    try {
      const r = await npSpeedTest((phase, mbps) => { npvRun.phase = phase; npvRun.mbps = mbps;
        if (performance.now() - last > 250) { last = performance.now(); const m = document.querySelector(`[data-vmount="${v.id}"]`); m && m._npvPart && m._npvPart('wifi'); } });
      ctx.get().wifi[p] = r;
    } catch { ctx.get().wifi[p] = { err: true }; }
    npvRun = null; touch(ctx.get());
    const m = document.querySelector(`[data-vmount="${v.id}"]`); if (m && m._npvPart) { m._npvPart('wifi'); m._npvPart('sign'); }
  };

  el.addEventListener('click', async e => {
    const v = ctx.get(); if (!v || v.status !== 'open') return;
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    if (t.dataset.nfix) {
      const n = known.find(x => x.id === +t.dataset.nfix); if (!n) return;
      const r = await npnFix({ note: n, facility: v.facility, site: n.site, visit: v.id }); if (!r) return;
      const w = ctx.get(); known = known.filter(x => x.id !== n.id); w.fixes = [...(w.fixes || []), { id: n.id, what: npnWhat(n), fix: r.fix }]; touch(w); part('fix'); return;
    }
    if (t.hasAttribute('data-vqt')) return ctx.quickTicket && ctx.quickTicket();
    if (t.dataset.meet != null) {
      if (t.dataset.admin) v.met.admin = !v.met.admin;
      else { const n = t.dataset.meet; v.met.people = v.met.people.includes(n) ? v.met.people.filter(x => x !== n) : [...v.met.people, n]; }
      touch(v); part('met'); part('sign'); return;
    }
    if (t.hasAttribute('data-addmeet')) {
      const r = await npAsk({ title: 'Who else?', input: 'Name and role, e.g. Maria, Social Services', buttons: [['add', 'Add', true], ['', 'Cancel']] });
      if (r.pick === 'add' && r.value) { v.met.people.push(r.value); touch(v); part('met'); } return;
    }
    if (t.dataset.set) { const [a, b] = t.dataset.set.split('.'); v[a][b] = v[a][b] === t.dataset.val ? '' : t.dataset.val; touch(v); part(a === 'closet' ? 'closet' : 'stations'); part('sign'); return; }
    if (t.dataset.tog) { const k = t.dataset.tog.split('.'); if (k.length > 1) v[k[0]][k[1]] = !v[k[0]][k[1]]; else v[k[0]] = !v[k[0]];
      touch(v); part(k[0] === 'closet' ? 'closet' : k[0] === 'pcs' ? 'pcs' : 'sign'); part('sign'); return; }
    if (t.dataset.test != null) return runTest(+t.dataset.test);
    if (t.dataset.manual != null) {
      const p = npvPoints(ctx.data(), v.facility)[+t.dataset.manual];
      const r = await npAsk({ title: `${p}: download speed`, text: 'From a speed test app, in Mbps.', input: 'e.g. 84', buttons: [['ok', 'Save', true], ['', 'Cancel']] });
      const n = parseFloat(r.value); if (r.pick === 'ok' && n >= 0) { v.wifi[p] = { down: n, manual: true, at: new Date().toISOString() }; touch(v); part('wifi'); part('sign'); } return;
    }
    if (t.hasAttribute('data-addpt')) {
      const r = await npAsk({ title: 'Add a spot', text: 'It stays on the list for every visit here.', input: 'e.g. Station 2, Room 114, Activities', buttons: [['add', 'Add', true], ['', 'Cancel']] });
      if (r.pick !== 'add' || !r.value) return;
      const d = ctx.data(), pts = npvPoints(d, v.facility).slice(); if (!pts.includes(r.value)) pts.push(r.value);
      d.points = d.points || {}; d.points[v.facility] = pts; touch(v); part('wifi'); part('sign'); return;
    }
    if (t.dataset.rmpt != null) {
      const d = ctx.data(), p = npvPoints(d, v.facility)[+t.dataset.rmpt];
      const r = await npAsk({ title: `Remove ${p}?`, text: 'It comes off the list for every visit here.', buttons: [['rm', 'Remove'], ['', 'Keep', true]] });
      if (r.pick !== 'rm') return;
      d.points = d.points || {}; d.points[v.facility] = npvPoints(d, v.facility).filter(x => x !== p); delete v.wifi[p];
      touch(v); part('wifi'); part('sign'); return;
    }
    if (t.hasAttribute('data-vcancel')) {
      const r = await npAsk({ title: 'Cancel this visit?', text: 'It stays on record as cancelled. Nothing is logged in Rounds.', buttons: [['cancel', 'Cancel visit'], ['', 'Keep going', true]] });
      if (r.pick !== 'cancel') return;
      v.status = 'cancelled'; touch(v); ctx.cancelled(v); return;
    }
    if (t.hasAttribute('data-sign')) {
      if (npvMissing(v, npvPoints(ctx.data(), v.facility)).length || !v.confirm) return;
      t.disabled = true; await loadTix();
      v.tickets = [...new Set([...tix.map(x => String(x.id).replace('#', '')), ...(v.quick || []).map(x => String(x.n)).filter(Boolean)])].join(', ');
      v.status = 'signed'; v.signed = new Date().toISOString(); v.updated = v.signed;
      ctx.signed(v);
    }
  });
  el.addEventListener('input', e => { if (e.target.hasAttribute('data-notes')) { const v = ctx.get(); if (v) { v.notes = e.target.value; touch(v); } } });
}

// ── Read-only summary of a visit ──
function npVisitSummary(v, f, data) {
  const yesno = x => x === 'yes' ? 'Yes' : x === 'no' ? 'No' : '—';
  const wifi = npvPoints(data, v.facility).concat(Object.keys(v.wifi || {}).filter(p => !npvPoints(data, v.facility).includes(p)))
    .filter(p => v.wifi[p]).map(p => { const w = v.wifi[p]; return `${npEsc(p)}: ${npvDown(w) != null ? `<b>${npvDown(w)}</b> down${w.up != null ? ` · ${w.up} up · ${w.ping} ms` : ''}` : '—'}`; }).join('<br>') || '—';
  const rows = [['Arrived', npvTime(v.arrived)], ['Met', npEsc([v.met.admin ? f.administrator || 'Administrator' : '', ...(v.met.people || [])].filter(Boolean).join(', ') || '—')],
    ['Wi-Fi', wifi], ['Closet', `UPS working: ${yesno(v.closet.ups)} · Locked: ${yesno(v.closet.secured)}${v.closet.labeled ? ' · Labeled' : ''}`],
    ['Stations', `Screens lock: ${yesno(v.stations.locks)} · Sticky notes: ${v.stations.stickies === 'fixed' ? 'found, fixed' : v.stations.stickies || '—'} · Generic account: ${v.stations.generic === 'moved' ? 'found, moved' : v.stations.generic || '—'}`],
    ...((v.fixes || []).length ? [['Fixed', v.fixes.map(x => `${npEsc(x.what)}: ${npEsc(x.fix)}`).join('<br>')]] : []),
    ['Computers', v.pcs ? 'Spot-checked' : '—'], ['Tickets', npEsc(v.tickets || 'None')], ['Notes', npEsc(v.notes || '—')]];
  return `<dl class="vs-dl">${rows.map(([k, d]) => `<dt>${k}</dt><dd>${d}</dd>`).join('')}</dl>`;
}

// ── Exit report: go over it with the administrator on site, then email them a copy.
// Northpoint's relay sends it through FreeScout as the tech, so it comes from the helpdesk, signed by them.
// The same structure draws the screen here and the email on the relay.
function npvReport(v, f, data, subj = {}) {
  const yes = (x, ok, bad) => x === 'yes' ? [ok, ''] : x === 'no' ? [bad, 'warn'] : ['Not checked', ''];
  const all = npvPoints(data, v.facility).concat(Object.keys(v.wifi || {}).filter(p => !npvPoints(data, v.facility).includes(p)));
  const prev = (data.visits || []).filter(x => x.facility === v.facility && x.status === 'signed' && x.id !== v.id && x.signed < (v.signed || v.updated))
    .sort((a, b) => b.signed.localeCompare(a.signed))[0];
  const S = [];
  S.push({ h: 'Who we met', items: [{ k: '', v: [v.met.admin ? f.administrator : '', ...(v.met.people || [])].filter(Boolean).join(', ') || '—' }] });
  const wifi = all.filter(p => npvDown(v.wifi[p]) != null).map(p => { const w = v.wifi[p], was = prev && npvDown(prev.wifi[p]);
    return { k: p, v: `${npvDown(w)} Mbps down${w.up != null ? ` · ${w.up} up` : ''}`, sub: was != null ? `Last visit: ${was} down` : '' }; });
  if ((v.fixes || []).length) S.push({ h: 'Fixed today', items: v.fixes.map(x => ({ k: x.what, v: x.fix })) });
  if (wifi.length) S.push({ h: 'Wi-Fi speed', items: wifi });
  const [ups, upsT] = yes(v.closet.ups, 'Working', 'Needs attention'), [lock, lockT] = yes(v.closet.secured, 'Yes', 'No');
  S.push({ h: 'Network closet', items: [{ k: 'Battery backup (UPS)', v: ups, tone: upsT }, { k: 'Closet locked', v: lock, tone: lockT },
    ...(v.closet.labeled ? [{ k: 'Labeled what we worked on', v: 'Done' }] : [])] });
  const [scr, scrT] = yes(v.stations.locks, 'Yes', 'No');
  S.push({ h: 'Nursing stations', items: [{ k: 'Screens lock when idle', v: scr, tone: scrT },
    { k: 'Passwords on sticky notes', v: v.stations.stickies === 'fixed' ? 'Found and removed' : v.stations.stickies === 'none' ? 'None found' : 'Not checked' },
    { k: 'Shared logins', v: v.stations.generic === 'moved' ? 'Found, moved to personal logins' : v.stations.generic === 'none' ? 'None found' : 'Not checked' }] });
  if (v.pcs) S.push({ h: 'Computers', items: [{ k: 'Flagged computers', v: 'Spot-checked' }] });
  const tix = String(v.tickets || '').split(/[\s,]+/).filter(Boolean);
  S.push({ h: 'Tickets opened today', items: tix.length ? tix.map(n => ({ k: '#' + n, v: subj[n] || 'Ticket' })) : [{ k: '', v: 'Nothing needed a ticket.' }] });
  return { facility: f.name, date: npvDay(v.signed || v.arrived), first: npvFirst(f.administrator), sections: S, note: String(v.reportNote || '').trim() };
}
const npvReportHtml = r => r.sections.map(s => `<section class="vr-sec"><h4>${npEsc(s.h)}</h4><dl>${s.items.map(i => i.k
  ? `<dt>${npEsc(i.k)}</dt><dd class="${i.tone || ''}">${npEsc(i.v)}${i.sub ? `<small>${npEsc(i.sub)}</small>` : ''}</dd>`
  : `<dd class="vr-wide">${npEsc(i.v)}</dd>`).join('')}</dl></section>`).join('');

function npVisitReport(el, v, f, { data, save, done } = {}) {
  const adm = f.administrator_contact || {}, to = adm.email || '', first = npvFirst(f.administrator) || 'the administrator';
  let subj = {}, sending = false;
  const sent = () => v.report && v.report.sent ? `Emailed to ${npEsc(v.report.to)} ${npvDay(v.report.sent) === npvDay(new Date().toISOString()) ? 'at ' + npvTime(v.report.sent) : 'on ' + npvDay(v.report.sent)}${v.report.number ? ` · FreeScout #${v.report.number}` : ''}` : '';
  const draw = () => { const r = npvReport(v, f, data, subj);
    el.innerHTML = `<div class="vr"><div class="vr-head"><small>Exit report</small><b>${npEsc(f.name)}</b><span>${npEsc(r.date)} · ${npEsc(v.by)}</span></div>
      ${npvReportHtml(r)}
      <label class="vr-note"><span>Note for ${npEsc(first)}</span><textarea data-rnote placeholder="Optional. What you agreed on, or what happens next.">${npEsc(v.reportNote || '')}</textarea></label>
      <div class="vs-sign-row">${to ? `<button type="button" class="pol-btn primary" data-send ${sending ? 'disabled' : ''}>${sending ? 'Sending…' : v.report && v.report.sent ? 'Email again' : `Email ${npEsc(first)}`}</button>` : ''}
        ${done ? '<button type="button" class="pol-btn" data-done>Done</button>' : ''}
        <span class="note" data-rstat>${to ? sent() || `Goes to ${npEsc(to)} from the helpdesk, signed by you.` : 'No email on file for the administrator. Add it on the facility page.'}</span></div></div>`; };
  draw();
  // Subjects for the tickets opened today
  const nums = String(v.tickets || '').split(/[\s,]+/).filter(Boolean).map(Number).filter(Boolean);
  if (nums.length) npSb().then(sb => sb.from('tickets').select('number,subject').in('number', nums)).then(({ data: t }) => { (t || []).forEach(x => subj[x.number] = x.subject); if (!el.querySelector('[data-rnote]:focus')) draw(); }).catch(() => {});
  el.oninput = e => { if (e.target.hasAttribute('data-rnote')) { v.reportNote = e.target.value; v.updated = new Date().toISOString(); save && save(); } };
  el.onclick = async e => {
    if (e.target.closest('[data-done]')) return done();
    if (!e.target.closest('[data-send]') || sending) return;
    const again = v.report && v.report.sent;
    const ok = await npAsk({ title: `${again ? 'Send it again' : 'Email the report'} to ${first}?`, text: `${to}. It comes from the helpdesk, signed by you. Their reply comes back to you in FreeScout.`, buttons: [['send', 'Send', true], ['', 'Cancel']] });
    if (ok.pick !== 'send') return;
    sending = true; draw();
    const stat = msg => { sending = false; draw(); el.querySelector('[data-rstat]').innerHTML = msg; };
    try {
      const sb = await npSb();
      const { data: a, error } = await sb.from('ticket_actions').insert({ ticket_id: 0, kind: 'create', body: `Exit report: ${f.name}`,
        data: { exit_report: true, email: to, name: f.administrator || adm.name || '', visit: v.id, report: npvReport(v, f, data, subj) } }).select().single();
      if (error) throw error;
      for (let i = 0; i < 45; i++) {   // the relay picks it up within a few seconds
        await new Promise(r => setTimeout(r, 2000));
        const { data: q } = await sb.from('ticket_actions').select('done_at,error,result').eq('id', a.id).single();
        if (q && q.error) return stat(`<span class="vs-err">Not sent: ${npEsc(q.error)}</span>`);
        if (q && q.done_at) { v.report = { sent: q.done_at, to, number: q.result && q.result.number }; v.updated = new Date().toISOString(); save && save(); return stat(sent()); }
      }
      stat('<span class="vs-err">Still waiting on the relay. It sends when it catches up; check FreeScout.</span>');
    } catch (err) { stat(`<span class="vs-err">Not sent: ${npEsc(err.message || String(err))}</span>`); }
  };
}

// ── Signing a visit logs the Rounds check-in for that facility ──
function npVisitLogSigned(data, v, me) {
  data.log = data.log || [];
  if (data.log.some(e => e.visitId === v.id)) return;
  data.log.push({ id: Date.now().toString(36), facility: v.facility, date: npISO(new Date(v.arrived)), by: me, kind: 'visit', visit: 'scheduled', visitId: v.id,
    checks: { admin: !!v.met.admin, tickets: !!v.tickets, orders: false, followup: false },
    notes: ['Visit checklist signed.', v.notes].filter(Boolean).join(' '), backfilled: false, reason: '', entered: v.signed });
}

// ── Visit slot: each facility has its own day, e.g. the 2nd Tuesday of every month ──
const NPV_NTH = ['1st', '2nd', '3rd', '4th'];
const npvNthDay = (y, m, n, wd) => { const d = new Date(y, m, 1); return new Date(y, m, 1 + (wd - d.getDay() + 7) % 7 + (n - 1) * 7); };
function npVisitNextSlot(slot, from = new Date()) {
  if (!slot || !slot.n || slot.wd == null) return null;
  const t0 = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (let i = 0; i < 3; i++) { const d = npvNthDay(t0.getFullYear(), t0.getMonth() + i, slot.n, slot.wd); if (d >= t0) return d; }
  return null;
}
const npVisitSlotTxt = s => s && s.n ? `${NPV_NTH[s.n - 1]} ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][s.wd]}` : '';
const npvClock = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${(h % 12) || 12}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`; };
