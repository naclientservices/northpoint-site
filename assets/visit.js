// Northpoint: the scheduled visit checklist.
// Capture first (location, speed tests), touch second (taps), type last (one notes box).
// Inline on Rounds via npVisitMount; read-only on /rounds/visit.html via npVisitSummary + npVisitRecap.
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

// ── Capture: where you are ──
function npvMiles(a, b) {
  const r = x => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
function npvWhere(v, f) {
  if (v.loc && f.lat != null) { const mi = npvMiles(v.loc, f); return mi < 0.3 ? ['ok', 'On site'] : ['far', `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi from the facility`]; }
  if (v.loc) return ['ok', 'Location saved'];
  return v.locOff ? ['', 'Location off'] : ['', 'Finding location…'];
}
function npVisitLocate(v, done) {
  if (!navigator.geolocation) { v.locOff = true; return done(); }
  navigator.geolocation.getCurrentPosition(
    p => { v.loc = { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5), acc: Math.round(p.coords.accuracy), at: new Date().toISOString() }; done(); },
    () => { v.locOff = true; done(); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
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
  let tix = [];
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
    where: v => { const [cls, txt] = npvWhere(v, ctx.f); return `Arrived ${npvTime(v.arrived)} · <span class="vs-loc ${cls}">${txt}</span>`; },
    met: v => {
      const known = people(ctx.f), names = known.map(x => x[1]);
      return `<div class="vs-chips">${known.map(([k, n, role]) => chip(k === 'admin' ? v.met.admin : v.met.people.includes(n), `data-meet="${npEsc(n)}" data-admin="${k === 'admin' ? 1 : ''}"`, n, role)).join('')}
        ${v.met.people.filter(n => !names.includes(n)).map(n => chip(true, `data-meet="${npEsc(n)}"`, n)).join('')}
        <button type="button" class="vs-chip add" data-addmeet>+ Someone else</button></div>`;
    },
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
    tix: () => `${tix.length ? `<ul class="vs-tix">${tix.map(t => `<li><a href="/helpdesk/?open=${t.ticket_id}" target="_blank" rel="noopener">${npEsc(t.id)}</a> ${npEsc(t.subject || '')}</li>`).join('')}</ul>` : '<p class="note" style="margin:0">None opened since you arrived.</p>'}
      <a class="vs-link-btn" href="/helpdesk/?f=${encodeURIComponent(ctx.f.id)}" target="_blank" rel="noopener">+ New ticket</a>`,
    sign: v => { const m = npvMissing(v, npvPoints(ctx.data(), v.facility));
      return (m.length ? `<p class="note vs-miss">Still needed: ${npEsc(m.join(', '))}</p>` : '')
        + `<div class="vs-chips">${chip(!!v.confirm, 'data-tog="confirm"', 'I confirm this is accurate')}</div>
        <div class="vs-sign-row"><button type="button" class="pol-btn primary" data-sign ${m.length || !v.confirm ? 'disabled' : ''}>Sign off</button>
        <button type="button" class="vs-quiet" data-vcancel>Cancel visit</button></div>`; },
  };

  const draw = () => { const v = ctx.get(); if (!v) return;
    el.innerHTML = `<p class="vs-where" data-part="where">${parts.where(v)}</p>`
      + step(1, 'Who you met', parts.met(v), 'The administrator is required. Tap everyone who joined.', 'met')
      + step(2, 'Wi-Fi', parts.wifi(v), 'Join the facility Wi-Fi, stand at each spot and tap Test. Same spots every visit. A weak spot is a ticket, not a known dead corner.', 'wifi')
      + step(3, 'Network closet', parts.closet(v), 'Locked is recorded only. Label whatever you touch; no overhaul.', 'closet')
      + step(4, 'Nursing stations', parts.stations(v), 'Service first: fix it with the person, then log it. One at a time.', 'stations')
      + step(5, 'Computers', parts.pcs(v), 'Quarterly. The monthly check is remote.', 'pcs')
      + step(6, 'Tickets', parts.tix(v), 'Tickets for this facility opened since you arrived show up here. One problem, one ticket.', 'tix')
      + step(7, 'Notes', `<textarea data-notes placeholder="Anything else? What they raised, what's still down." aria-label="Notes">${npEsc(v.notes || '')}</textarea>`, '', 'notes')
      + `<div class="vs-sign" data-part="sign">${parts.sign(v)}</div>`; };
  el._npvPart = part;
  draw(); loadTix();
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
      v.tickets = tix.map(x => String(x.id).replace('#', '')).join(', ');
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
  const where = v.loc ? (f.lat != null ? (npvMiles(v.loc, f) < 0.3 ? 'On site' : `${npvMiles(v.loc, f).toFixed(1)} mi away`) : 'Saved') : 'Not captured';
  const rows = [['Arrived', `${npvTime(v.arrived)} · ${where}`], ['Met', npEsc([v.met.admin ? f.administrator || 'Administrator' : '', ...(v.met.people || [])].filter(Boolean).join(', ') || '—')],
    ['Wi-Fi', wifi], ['Closet', `UPS working: ${yesno(v.closet.ups)} · Locked: ${yesno(v.closet.secured)}${v.closet.labeled ? ' · Labeled' : ''}`],
    ['Stations', `Screens lock: ${yesno(v.stations.locks)} · Sticky notes: ${v.stations.stickies === 'fixed' ? 'found, fixed' : v.stations.stickies || '—'} · Generic account: ${v.stations.generic === 'moved' ? 'found, moved' : v.stations.generic || '—'}`],
    ['Computers', v.pcs ? 'Spot-checked' : '—'], ['Tickets', npEsc(v.tickets || 'None')], ['Notes', npEsc(v.notes || '—')]];
  return `<dl class="vs-dl">${rows.map(([k, d]) => `<dt>${k}</dt><dd>${d}</dd>`).join('')}</dl>`;
}

// ── Recap for the administrator: editable text, opens in the tech's mail app ──
function npvRecapText(v, f) {
  const n = Object.values(v.wifi || {}).filter(w => npvDown(w) != null).length;
  const tix = String(v.tickets || '').split(/[\s,]+/).filter(Boolean);
  return [`Hi ${npvFirst(f.administrator) || 'there'},`, '',
    "Thanks for making time today. Here's what we covered on our IT visit:", '',
    `- Met with: ${[v.met.admin ? f.administrator : '', ...(v.met.people || [])].filter(Boolean).join(', ') || 'your team'}`,
    `- Wi-Fi: tested ${n} spot${n === 1 ? '' : 's'} around the building`,
    `- Network closet: ${v.closet.ups === 'yes' ? 'UPS working' : 'UPS needs attention'}${v.closet.secured === 'no' ? "; the closet isn't locked" : ''}`,
    tix.length ? `- ${tix.length} ticket${tix.length > 1 ? 's' : ''} opened for what we found. You can follow ${tix.length > 1 ? 'them' : 'it'} here: ${location.origin}/my-tickets/` : '- Nothing needed a ticket.',
    '', npvFirst(v.by), 'NACS IT'].join('\n');
}
function npVisitRecap(el, v, f, { save, done } = {}) {
  const adm = f.administrator_contact || {};
  el.innerHTML = `<div class="vs-recap"><p class="vs-where">Signed ${npvTime(v.signed)}. Logged as today's check-in.</p>
    <h3 class="vs-rh">Recap for ${npEsc(npvFirst(f.administrator) || 'the administrator')}</h3>
    <textarea data-recap aria-label="Recap">${npEsc(v.recapText || npvRecapText(v, f))}</textarea>
    <div class="vs-sign-row">${adm.email ? `<button type="button" class="pol-btn primary" data-mail>Email ${npEsc(npvFirst(f.administrator) || 'the administrator')}</button>` : ''}
      <button type="button" class="pol-btn" data-copy>Copy</button>${done ? '<button type="button" class="pol-btn" data-done>Done</button>' : ''}
      <span class="note" data-rnote>${v.recapSent ? 'Opened in mail ' + npvTime(v.recapSent) : 'Edit it if you like. It opens in your mail app.'}</span></div></div>`;
  const ta = el.querySelector('[data-recap]'), note = el.querySelector('[data-rnote]');
  ta.oninput = () => { v.recapText = ta.value; v.updated = new Date().toISOString(); save && save(); };
  el.onclick = async e => {
    if (e.target.closest('[data-mail]')) {
      location.href = `mailto:${encodeURIComponent(adm.email)}?subject=${encodeURIComponent('IT visit recap: ' + f.name)}&body=${encodeURIComponent(ta.value)}`;
      v.recapSent = v.updated = new Date().toISOString(); save && save(); note.textContent = 'Opened in mail ' + npvTime(v.recapSent);
    }
    if (e.target.closest('[data-copy]')) { try { await navigator.clipboard.writeText(ta.value); note.textContent = 'Copied'; } catch {} }
    if (e.target.closest('[data-done]')) done();
  };
}
