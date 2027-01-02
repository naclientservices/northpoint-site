// Northpoint: notes on a device that's down, and what fixed it (Supabase table device_notes).
// Open note = "Known, needs on-site visit". It shows on Network health and comes up at the next visit to that facility.
// Fixed = saved to the device's history; the relay opens an already-closed ticket for it, with no email to anyone.
const npnMe = () => NP_CONFIG.user.fullName || NP_CONFIG.user.name || '';
const npnDay = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const npnFirst = n => String(n || '').split(' ')[0];
const npnWhat = n => n.device_names.length === 1 ? n.device_names[0] : `${n.device_names.length} ${(n.kind || 'devices').toLowerCase()}`;

// facility: only that facility's open notes (the visit). Otherwise everything, for the Network health page.
async function npnLoad({ facility = null } = {}) {
  const sb = await npSb();
  let q = sb.from('device_notes').select('*').is('removed_at', null).order('created_at', { ascending: false }).limit(1000);
  if (facility) q = q.eq('facility', String(facility)).is('fixed_at', null);
  const { data, error } = await q; if (error) throw error;
  return data || [];
}
// Where the devices stand now: all back up, or how many are still down
function npnState(n, up) {
  const ms = ((up && up.monitors) || []).filter(m => n.device_ids.includes(m.id));
  if (!ms.length) return { up: false, txt: 'No longer watched' };
  const bad = ms.filter(m => m.status !== 'up').length;
  return bad ? { up: false, txt: ms.length === 1 ? npUpFor(ms[0]) : `${bad} of ${ms.length} still down` } : { up: true, txt: 'Back up now' };
}

// One small form in the usual prompt box. save(form) returns an error message, or nothing when it worked.
function npnForm({ title, text, body, go, save }) {
  return new Promise(done => {
    const el = document.createElement('div'); el.className = 'np-ask';
    el.innerHTML = `<form class="np-ask-box npn-box" role="dialog" aria-modal="true" aria-labelledby="npn-t" novalidate><h3 id="npn-t">${npEsc(title)}</h3>
      <p class="note">${npEsc(text)}</p>${body}<p class="np-ci-e" role="alert" hidden></p>
      <div class="np-ask-btns"><button type="button" class="pol-btn" data-x>Cancel</button><button type="submit" class="pol-btn primary">${npEsc(go)}</button></div></form>`;
    const f = el.querySelector('form'), btn = f.querySelector('[type=submit]'), err = f.querySelector('.np-ci-e');
    let busy = false;
    const end = v => { el.remove(); done(v); };
    f.querySelector('[data-x]').onclick = () => { if (!busy) end(false); };
    el.onclick = e => { if (e.target === el && !busy && ![...f.querySelectorAll('textarea')].some(t => t.value.trim())) end(false); };
    el.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape' && !busy) end(false); if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); f.requestSubmit(); } };
    f.onsubmit = async e => { e.preventDefault(); if (busy) return; busy = btn.disabled = true; err.hidden = true;
      let bad; try { bad = await save(f); } catch (x) { bad = `Not saved: ${x.message || x}`; }
      busy = btn.disabled = false; if (bad) { err.textContent = bad; err.hidden = false; } else end(true); };
    document.body.appendChild(el); const t = f.querySelector('textarea, input'); if (t) t.focus();
  });
}

// devices: [{ id, name }]
function npnMark({ facility, site, kind, devices }) {
  return npnForm({ title: 'Known, needs on-site visit', go: 'Save',
    text: `${devices.length === 1 ? devices[0].name : `${devices.length} ${(kind || 'devices').toLowerCase()}`} at ${site}.${facility ? ' It comes up at the next visit there.' : ''}`,
    body: '<textarea class="pol-in" name="note" rows="3" maxlength="2000" aria-label="Details" placeholder="What you know so far (optional)"></textarea>',
    save: async f => { const { error } = await (await npSb()).from('device_notes').insert({ facility: facility || null, site, kind, device_ids: devices.map(d => d.id), device_names: devices.map(d => d.name), note: f.note.value.trim() || null, created_name: npnMe() });
      return error && `Not saved: ${error.message}`; } });
}

// People who have sent tickets from this facility, for "who reported it"
async function npnPeople(sb, facility) {
  if (!facility) return [];
  const { data } = await sb.from('tickets').select('customer_name,customer_email').like('location', String(facility).padStart(2, '0') + ' %').order('created_at', { ascending: false }).limit(1000);
  const m = new Map(); (data || []).forEach(r => { const e = String(r.customer_email || '').toLowerCase(); if (e && !/no-?reply|mailer-daemon/.test(e) && !m.has(e)) m.set(e, r.customer_name || e); });
  return [...m].map(([email, name]) => ({ email, name })).sort((a, b) => a.name.localeCompare(b.name));
}
// note: the open note being fixed, or null to log a fix on its own. Resolves to the saved row, or null.
async function npnFix({ note = null, facility, site, kind, devices, visit = null }) {
  const sb = await npSb(); let ppl = [], row = null;
  const what = note ? npnWhat(note) : devices.length === 1 ? devices[0].name : `${devices.length} ${(kind || 'devices').toLowerCase()}`;
  // Open tickets at this facility, so a fix can go on the ticket someone already sent
  let tix = [];
  const pt = facility ? sb.from('tickets').select('id,number,subject,customer_name').in('status', ['active', 'pending']).like('location', String(facility).padStart(2, '0') + ' %').order('last_activity_at', { ascending: false }).limit(60)
    .then(({ data }) => { tix = data || []; const d = document.getElementById('npn-tix'); if (d) d.innerHTML = tix.map(t => `<option value="${t.number}">${npEsc((t.subject || '').slice(0, 70))}${t.customer_name ? ' · ' + npEsc(t.customer_name) : ''}</option>`).join(''); }).catch(() => {}) : Promise.resolve();
  const p = npnPeople(sb, facility).then(l => { ppl = l; const d = document.getElementById('npn-ppl'); if (d) d.innerHTML = l.map(x => `<option value="${npEsc(x.email)}">${npEsc(x.name)}</option>`).join(''); }).catch(() => {});
  const ok = await npnForm({ title: 'What fixed it?', text: `${what} at ${site}. Saves a closed ticket, or a note on the ticket you pick. Nobody gets an email.`, go: 'Save fix',
    body: `<textarea class="pol-in" name="fix" rows="3" maxlength="2000" aria-label="What fixed it" placeholder="e.g. Reseated the ethernet cable"></textarea>
      <label class="npn-who"><span>Who reported it</span><input class="pol-in" name="who" list="npn-ppl" maxlength="200" autocomplete="off" placeholder="Name or email. Blank puts it under you."></label><datalist id="npn-ppl"></datalist>
      <label class="npn-who"><span>Ticket it came in on <small>(optional)</small></span><input class="pol-in" name="tk" list="npn-tix" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="Ticket #. Blank opens a closed ticket for it."></label><datalist id="npn-tix"></datalist>`,
    save: async f => {
      const fix = f.fix.value.trim(), w = f.who.value.trim().toLowerCase(); if (!fix) { f.fix.focus(); return 'Say what fixed it.'; }
      await p; await pt;
      const tn = f.tk.value.replace(/[^\d]/g, ''); let tk = null;
      if (tn) { tk = tix.find(t => String(t.number) === tn) || ((await sb.from('tickets').select('id,number').eq('number', +tn).maybeSingle()).data);
        if (!tk) { f.tk.focus(); return `No ticket #${tn}. Check the number or leave it blank.`; } }
      let who = null;
      if (w) { const hit = ppl.filter(x => x.email === w || x.name.toLowerCase() === w);
        who = hit.length === 1 ? hit[0] : /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(w) ? { email: w, name: '' } : null;
        if (!who) { f.who.focus(); return 'Pick a person from the list, type an email, or leave it blank.'; } }
      const set = { fixed_at: new Date().toISOString(), fixed_name: npnMe(), fix, for_name: who ? who.name : null, for_email: who ? who.email : null, visit_id: visit, ...(tk ? { ticket_id: tk.id, ticket_number: tk.number } : {}) };
      const r = note ? await sb.from('device_notes').update(set).eq('id', note.id).is('fixed_at', null).is('removed_at', null).select().maybeSingle()
        : await sb.from('device_notes').insert({ facility: facility || null, site, kind, device_ids: devices.map(d => d.id), device_names: devices.map(d => d.name), created_name: npnMe(), ...set }).select().single();
      if (r.error) return `Not saved: ${r.error.message}`;
      if (!r.data) return 'Someone else already closed this one. Refresh to see it.';
      row = r.data;
    } });
  if (!ok || !row) return null;
  // The fix is saved. On a picked ticket it goes on as a note; otherwise the relay opens a closed ticket and writes its number back on the row.
  const { error } = row.ticket_id
    ? await sb.from('ticket_actions').insert({ ticket_id: row.ticket_id, kind: 'note', body: `Fixed: ${(row.device_names || []).join(', ')} at ${site}. What fixed it: ${row.fix}` })
    : await sb.from('ticket_actions').insert({ ticket_id: 0, kind: 'create', body: row.fix, data: { device_fix: row.id } });
  if (error) await npAsk({ title: 'Fix saved, no ticket', text: `The fix is in the device's history, but the ticket ${row.ticket_id ? "note didn't go on" : "didn't open"}: ${error.message}`, buttons: [['', 'OK', true]] });
  return row;
}
async function npnRemove(n) {
  const r = await npAsk({ title: 'Remove this note?', text: `${npnWhat(n)} at ${n.site} won't come up at the next visit.`, buttons: [['rm', 'Remove'], ['', 'Keep', true]] });
  if (r.pick !== 'rm') return false;
  const { error } = await (await npSb()).from('device_notes').update({ removed_at: new Date().toISOString(), removed_name: npnMe() }).eq('id', n.id);
  if (error) await npAsk({ title: 'Not removed', text: error.message, buttons: [['', 'OK', true]] });
  return !error;
}
