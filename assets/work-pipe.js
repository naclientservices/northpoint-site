// Open Work: the project pipeline (View: Pipeline). Loaded by /work/ before the page script, and
// uses its shared state and helpers when called: work, facs, tix, team, show, today, change, save, draw, isOpen, fname, meFirst, tnums.
// Every project moves Scope > Plan > Build > Check > Close. Nothing leaves Scope without an owner, a next step and a date.
const WP_STAGES = [['scope', 'Scope', 'Owner, next step, date'], ['plan', 'Plan', 'Quote, order, schedule'], ['build', 'Build', 'The work itself'], ['check', 'Check', 'Tested, signed off'], ['close', 'Close', 'Outcome, docs, retire']];
const WP_ICONS = {
  hardware: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  camera: '<path d="M4 7h10l4-3v12l-4-3H4z"/><path d="M7 13v5"/>',
  carrier: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M4 9v6M20 9v6"/>',
  onboard: '<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/>',
  network: '<circle cx="12" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M12 7v5M12 12l-6 5M12 12l6 5"/>',
};
// Templates: steps pre-filled and mapped to stages. Edit the steps on any project after picking one.
const WP_TPL = {
  hardware: { name: 'Hardware refresh', steps: { scope: ['Count devices and users'], plan: ['Quote', 'Equipment request placed'], build: ['Image and label devices', 'Swap on a visit'], check: ['Old devices wiped, retired in Ninja'], close: ['Outcome noted'] } },
  camera: { name: 'Camera install', steps: { scope: ['Site walk'], plan: ['Admin approves placement', 'Quote'], build: ['Vendor install'], check: ['Added to UniFi and Kuma', 'Admin sign-off'], close: ['Outcome noted'] } },
  carrier: { name: 'Carrier move', steps: { scope: ['Line inventory'], plan: ['Port plan', 'Devices ordered'], build: ['Port by batch'], check: ['Old lines cancelled', 'First clean bill'], close: ['Outcome noted'] } },
  onboard: { name: 'Facility onboarding', steps: { scope: ['Kickoff with the facility'], plan: ['Network survey', 'Devices ordered'], build: ['Accounts and groups', 'PCC access', 'Go-live visit'], check: ['30-day check'], close: ['Outcome noted'] } },
  network: { name: 'Network work', steps: { scope: ['Survey'], plan: ['Design and quote', 'Window booked'], build: ['Cutover'], check: ['Kuma monitors on'], close: ['As-built notes'] } },
};
const WP_TYPES = { business: 'Business', internal: 'Internal IT' };
let wpSel = new URLSearchParams(location.search).get('item') || '', wpStage = '';

const wpIsProj = x => x && (x.type === 'business' || x.type === 'internal');
const wpStageOf = x => x.stage || (x.status === 'In progress' || x.status === 'Waiting' ? 'build' : 'scope');
const wpIdx = s => WP_STAGES.findIndex(t => t[0] === s);
const wpSteps = x => Array.isArray(x.steps) ? x.steps : [];
const wpMonday = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return npISO(d); };
const wpFmt = d => d ? new Date(d + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '';
// Workdays from a to b (both YYYY-MM-DD), weekends skipped
const wpWorkdays = (a, b) => { let n = 0; const d = new Date(a + 'T12:00'), e = new Date(b + 'T12:00'); while (d < e) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) n++; } return n; };
const wpHue = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 17);
const wpAv = n => n ? `<span class="wp-av" style="--h:${wpHue(n)}">${npEsc(n.slice(0, 2).toUpperCase())}</span>` : '<span class="wp-av none">?</span>';
const wpMark = (x, cls = '') => x.tpl && WP_ICONS[x.tpl] ? `<span class="wp-mark ${cls}"><svg viewBox="0 0 24 24" aria-hidden="true">${WP_ICONS[x.tpl]}</svg></span>` : `<span class="wp-mark blank ${cls}">–</span>`;
const wpLate = x => isOpen(x) && x.due && x.due < today;
const wpReady = x => x.owner && x.next && x.due;   // may leave Scope
// In-stage progress: steps done in the current stage, as a fraction
const wpFrac = x => { const s = wpStageOf(x), st = wpSteps(x).filter(t => t.st === s); return st.length ? st.filter(t => t.done).length / st.length : 0; };
const wpNextStep = (steps, from) => { const i = WP_STAGES.findIndex(t => t[0] === from); for (const [k] of WP_STAGES.slice(Math.max(i, 0))) { const t = steps.find(y => y.st === k && !y.done); if (t) return t.t; } return ''; };

function wpSetDue(id, v) {
  const x = work[id];
  if (x.due && v && v !== x.due) change(id, 'moved', String((+x.moved || 0) + 1));
  change(id, 'due', v);
}
function wpProjects() {
  return Object.keys(work).filter(id => wpIsProj(work[id]) && (show === 'all' || (isOpen(work[id]) && (show !== 'mine' || work[id].owner === meFirst()))));
}

function npWorkPipe() {
  const host = document.getElementById('groups'), ids = wpProjects(), open = ids.filter(id => isOpen(work[id]));
  const me = meFirst(), mon = wpMonday();
  const mine = open.filter(id => work[id].owner === me && (work[id].confirmed || '') < mon);
  const owners = [...new Set(open.map(id => work[id].owner).filter(Boolean))];
  const okOwners = owners.filter(o => open.every(id => work[id].owner !== o || (work[id].confirmed || '') >= mon));
  const late = open.filter(id => wpLate(work[id])).sort((a, b) => work[a].due.localeCompare(work[b].due));
  const noOwner = open.filter(id => !work[id].owner);
  // Sort the pile: projects missing an owner or a date go through the guided flow (/work/plan/)
  const pile = open.filter(id => !work[id].owner || !work[id].due).length, sp = document.getElementById('sortpile');
  if (sp) { sp.hidden = !pile; sp.textContent = `Sort the pile · ${pile}`; }
  const card = (cls, n, label, em, items, foot) => `<div class="wp-nd ${cls}"><h4><b>${n}</b>${label}${em ? `<em>${em}</em>` : ''}</h4>${items.join('') || '<p class="wp-nd-none">Nothing here.</p>'}${foot ? `<p class="wp-nd-foot">${foot}</p>` : ''}</div>`;
  const it = (id, txt, btns) => `<div class="wp-it"><span data-open="${id}" role="button" tabindex="0">${txt}</span>${btns}</div>`;
  const cards = `<div class="wp-week">
    ${card('mine', mine.length, 'Yours to confirm', 'Monday check', mine.slice(0, 3).map(id => it(id, `<b>${npEsc(work[id].title || 'Untitled')}</b> · ${npEsc(work[id].next || 'no next step')}${work[id].due ? ', ' + npEsc(wpFmt(work[id].due)) : ''}`,
      `<button type="button" class="pol-btn wp-sm" data-still="${id}">Still on</button><button type="button" class="pol-btn wp-sm" data-newdate="${id}">New date…</button>`)),
      owners.length ? `Team: ${okOwners.length} of ${owners.length} confirmed.${owners.length > okOwners.length ? ' Waiting on ' + owners.filter(o => !okOwners.includes(o)).map(npEsc).join(', ') + '.' : ''}` : '')}
    ${card('late' + (late.length ? ' on' : ''), late.length, 'Past its date', late.length ? `${wpWorkdays(work[late[0]].due, today)} workday${wpWorkdays(work[late[0]].due, today) === 1 ? '' : 's'}` : '', late.slice(0, 3).map(id => it(id, `<b>${npEsc(work[id].title || 'Untitled')}</b>${work[id].owner ? ' · ' + npEsc(work[id].owner) : ''}`,
      `<button type="button" class="pol-btn wp-sm" data-open="${id}">Open</button>`)), '')}
    ${card('who', noOwner.length, 'Need an owner', '', noOwner.slice(0, 3).map(id => it(id, `<b>${npEsc(work[id].title || 'Untitled')}</b>`, `<button type="button" class="pol-btn wp-sm" data-assign="${id}">Assign…</button>`)),
      noOwner.length > 3 ? `${noOwner.length - 3} more below.` : '')}
  </div>`;
  const counts = WP_STAGES.map(([k]) => open.filter(id => wpStageOf(work[id]) === k).length);
  const strip = `<div class="wp-pipe" role="group" aria-label="Stage">${WP_STAGES.map(([k, l, d], i) => `<button type="button" class="wp-st${!wpStage || wpStage === k ? ' on' : ''}" data-stage="${k}" aria-pressed="${wpStage === k}"><b>${counts[i]}</b><span>${l}</span><small>${d}</small></button>`).join('')}</div>`;
  const list = ids.filter(id => !wpStage || wpStageOf(work[id]) === wpStage)
    .sort((a, b) => wpIdx(wpStageOf(work[a])) - wpIdx(wpStageOf(work[b])) || (work[a].due || '9999').localeCompare(work[b].due || '9999') || (work[a].title || '').localeCompare(work[b].title || ''));
  const row = id => {
    const x = work[id], s = wpStageOf(x), si = wpIdx(s), st = wpSteps(x), late = wpLate(x);
    const sub = [x.tpl && WP_TPL[x.tpl] ? WP_TPL[x.tpl].name : 'No template', fname(x.facility), WP_TYPES[x.type]].filter(Boolean);
    const par = x.parent && work[x.parent] ? `Part of ${work[x.parent].title}` : '';
    const trk = WP_STAGES.map((_, i) => i < si ? '<i class="on"></i>' : i === si ? `<i class="cur" style="--p:${Math.round(wpFrac(x) * 100)}%"></i>` : '<i></i>').join('');
    const stepTxt = st.length ? ` · ${st.filter(t => t.done).length} of ${st.length} steps` : '';
    const nx = !isOpen(x) ? `<div class="wp-nx">${npEsc(x.status)}<small>${npEsc(x.next || '')}</small></div>`
      : x.next ? `<div class="wp-nx">${npEsc(x.next)}<small class="${late ? 'late' : ''}">${x.due ? npEsc(wpFmt(x.due)) + (late ? ` · ${wpWorkdays(x.due, today)} workday${wpWorkdays(x.due, today) === 1 ? '' : 's'} late` : '') : 'No date'}${x.status === 'Waiting' ? ' · <span class="wt">Waiting</span>' : ''}</small></div>`
      : `<div class="wp-nx missing">No next step yet<small>${s === 'scope' ? 'Needs owner and date to leave Scope' : 'Add the next step'}</small></div>`;
    return `<div class="wp-r${late ? ' late-edge' : ''}${id === wpSel ? ' sel' : ''}${isOpen(x) ? '' : ' closed'}" data-open="${id}" role="button" tabindex="0" id="i-${id}">
      <div class="wp-ti">${wpMark(x)}<div><b>${npEsc(x.title || 'Untitled')}</b><small>${npEsc([...sub, par].filter(Boolean).join(' · '))}</small></div></div>
      <div><div class="wp-trk">${trk}</div><em class="wp-stl">${WP_STAGES[si][1]}${stepTxt}</em></div>
      ${nx}
      <div class="wp-ow${x.owner ? '' : ' none'}">${wpAv(x.owner)}${npEsc(x.owner || 'Who')}</div></div>`;
  };
  const others = Object.values(work).filter(x => !wpIsProj(x) && isOpen(x)).length;
  const foot = `<div class="wp-foot"><span>${open.length} open · ${late.length} past its date · ${noOwner.length} need${noOwner.length === 1 ? 's' : ''} an owner</span>${others ? `<button type="button" class="wp-link" id="wp-others">Changes and unplanned work · ${others} →</button>` : ''}</div>`;
  host.innerHTML = cards + strip + `<div class="wp-main${wpSel && work[wpSel] ? ' has-sheet' : ''}"><div class="wp-list">
    <div class="wp-lh"><span>Project</span><span>Stage</span><span>Next step</span><span>Owner</span></div>
    ${list.map(row).join('') || `<p class="note wp-empty">${wpStage ? 'Nothing in this stage.' : 'No projects yet. Start one with + New project.'}</p>`}${foot}</div>
    <div class="wp-side" id="wp-side">${wpSel && work[wpSel] ? wpSheet(wpSel) : ''}</div></div>`;
  wpWire(host);
}

function wpSheet(id) {
  const x = work[id], s = wpStageOf(x), si = wpIdx(s), st = wpSteps(x);
  const segs = WP_STAGES.map((_, i) => i < si ? '<i class="on"></i>' : i === si ? `<i class="cur" style="--p:${Math.max(8, Math.round(wpFrac(x) * 100))}%"></i>` : '<i></i>').join('');
  const lbl = WP_STAGES.map(([, l], i) => `<span class="${i === si ? 'c' : ''}">${l}</span>`).join('');
  const nextT = isOpen(x) && (x.next || wpNextStep(st, s));
  const groups = WP_STAGES.map(([k, l]) => {
    const list = st.map((t, i) => [t, i]).filter(([t]) => t.st === k);
    if (!list.length && k !== s) return '';
    return `<div class="wp-grp"><h5>${l}</h5>${list.map(([t, i]) => `<div class="wp-ck${t.done ? ' done' : ''}${!t.done && t.t === nextT ? ' cur' : ''}">
        <button type="button" class="wp-dot" data-tick="${i}" aria-pressed="${!!t.done}" aria-label="${t.done ? 'Untick' : 'Tick'} ${npEsc(t.t)}"></button>
        <span>${npEsc(t.t)}</span><em>${t.done ? npEsc([t.by, wpFmt(t.done.slice(0, 10)).replace(/^\w+, /, '')].filter(Boolean).join(' · ')) : t.t === nextT && x.due ? 'Due ' + npEsc(wpFmt(x.due).replace(/^\w+, /, '')) : ''}</em>
        <button type="button" class="wp-x" data-unstep="${i}" aria-label="Remove step ${npEsc(t.t)}">×</button></div>`).join('')}
      ${k === s && isOpen(x) ? `<input class="pol-in wp-add" data-addstep="${k}" placeholder="+ Add a step">` : ''}</div>`;
  }).join('');
  const tplPick = !st.length && isOpen(x) ? `<div class="wp-tpl"><h5>Start from a template</h5><div>${Object.entries(WP_TPL).map(([k, t]) => `<button type="button" class="pol-btn wp-sm" data-tpl="${k}">${npEsc(t.name)}</button>`).join('')}</div></div>` : '';
  const sel = (f, v, opts, blank) => `<select class="pol-in" data-sf="${f}" aria-label="${f}">${blank !== undefined ? `<option value="">${blank}</option>` : ''}${opts.map(([k, l]) => `<option value="${npEsc(k)}"${k === v ? ' selected' : ''}>${npEsc(l)}</option>`).join('')}</select>`;
  const gate = s === 'scope' && !wpReady(x) ? `Needs ${[!x.owner && 'an owner', !x.next && 'a next step', !x.due && 'a date'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1')} to leave Scope` : '';
  const nxt = si < 4 ? `Next · ${WP_STAGES[si + 1][1]}` : 'Finish…';
  return `<aside class="wp-sh th-proj" aria-label="${npEsc(x.title || 'Project')}">
    <div class="wp-sh-head">${wpMark(x, 'big')}<div class="wp-sh-id"><small>${npEsc(x.tpl && WP_TPL[x.tpl] ? WP_TPL[x.tpl].name : 'Project')}</small>
      <input class="wp-title" data-sf="title" value="${npEsc(x.title || '')}" placeholder="Name the project" aria-label="Project name">
      <p>${npEsc([fname(x.facility), x.owner, x.created ? 'started ' + new Date(x.created).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''].filter(Boolean).join(' · '))}</p></div>
      <button type="button" class="wp-close" id="wp-close" aria-label="Close">×</button></div>
    <div class="wp-sh-rail"><div class="wp-segs">${segs}</div><div class="wp-segl">${lbl}</div></div>
    <div class="wp-sh-body">
      <div class="wp-basics">
        <label><span>Owner</span>${sel('owner', x.owner || '', [...new Set([...team, ...(x.owner ? [x.owner] : [])])].map(n => [n, n]), 'Who')}</label>
        <label><span>Next step date</span><input class="pol-in" type="date" data-sf="due" value="${npEsc(x.due || '')}"></label>
        <label class="wide"><span>Next step</span><input class="pol-in" data-sf="next" value="${npEsc(x.next || '')}" placeholder="${npEsc(wpNextStep(st, s) || 'What happens next')}"></label>
        <label><span>Type</span>${sel('type', x.type, Object.entries(WP_TYPES))}</label>
        <label><span>Facility</span>${sel('facility', x.facility || '', [['all', 'Company-wide'], ...facs.map(f => [f.id, f.name])], '—')}</label>
        <label class="wait"><input type="checkbox" data-sf="waiting"${x.status === 'Waiting' ? ' checked' : ''}> Waiting on someone else</label>
      </div>
      ${tplPick}${groups}
      <label class="wp-dm"><b>Done means</b><textarea class="pol-in" data-sf="done" rows="2" placeholder="What finished looks like, in one line">${npEsc(x.done || '')}</textarea></label>
      <div class="wp-meta">${tnums(x.ticket).map(n => `<a href="/helpdesk/?n=${n}">#${n}</a>`).join('')}${+x.moved ? `<span>Moved ${+x.moved === 1 ? 'once' : x.moved + ' times'}</span>` : ''}${(x.confirmed || '') >= wpMonday() ? `<span>Confirmed this week</span>` : ''}</div>
    </div>
    <div class="wp-sh-foot"><span class="wp-sp" id="wp-gate">${npEsc(gate)}</span>${isOpen(x) ? `${si > 0 ? '<button type="button" class="pol-btn" id="wp-back">Back</button>' : ''}<button type="button" class="pol-btn primary" id="wp-next"${gate ? ' aria-disabled="true"' : ''}>${nxt}</button>` : `<span class="wp-sp">${npEsc(x.status)}</span><button type="button" class="pol-btn" id="wp-reopen">Reopen</button>`}</div>
  </aside>`;
}

function wpOpen(id) {
  wpSel = wpSel === id ? '' : id;
  try { const u = new URL(location.href); if (wpSel) u.searchParams.set('item', wpSel); else u.searchParams.delete('item'); history.replaceState(null, '', u); } catch {}
  npWorkPipe();
  const sh = document.getElementById('wp-side'); if (wpSel && sh && window.innerWidth <= 1280) sh.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
async function wpNewDate(id) {
  const r = await npAsk({ title: 'New date', text: 'When will the next step happen? The move is noted on the project.', input: 'YYYY-MM-DD', value: work[id].due || today, buttons: [['', 'Cancel'], ['ok', 'Save', 1]] });
  if (r.pick !== 'ok') return;
  const v = String(r.value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(new Date(v + 'T12:00'))) { await npAsk({ title: 'That date didn\'t read', text: 'Type it like 2027-01-15.', buttons: [['', 'OK', 1]] }); return; }
  wpSetDue(id, v); change(id, 'confirmed', today); npWorkPipe();
}
async function wpAssign(id) {
  const r = await npAsk({ title: 'Who owns it?', text: work[id].title || '', buttons: [['', 'Cancel'], ...team.map(n => [n, n])] });
  if (r.pick) { change(id, 'owner', r.pick); npWorkPipe(); }
}
async function wpMove(id, dir) {
  const x = work[id], si = wpIdx(wpStageOf(x));
  if (dir > 0 && si === 0 && !wpReady(x)) { const g = document.getElementById('wp-gate'); if (g) { g.classList.remove('shake'); void g.offsetWidth; g.classList.add('shake'); } return; }
  if (dir > 0 && si === 4) {   // Finish: same question as marking Done in the table
    const r = await npAsk({ title: 'What happened?', input: 'How it went, what changed (optional)', buttons: [['', 'Cancel'], ['ok', 'Mark done', 1]] });
    if (r.pick !== 'ok') return;
    if (r.value) change(id, 'next', 'Outcome: ' + r.value);
    change(id, 'status', 'Done'); npWorkPipe(); return;
  }
  const to = WP_STAGES[Math.min(4, Math.max(0, si + dir))][0];
  if (!x.stage) change(id, 'stage', WP_STAGES[si][0]);   // pin the inferred stage first so the log reads right
  change(id, 'stage', to);
  if (x.status === 'Not started' || !x.status) change(id, 'status', 'In progress');
  if (dir > 0) { const n = wpNextStep(wpSteps(x), to); if (n && (!x.next || wpSteps(x).some(t => t.t === x.next && t.done))) change(id, 'next', n); }
  npWorkPipe();
}

function wpWire(host) {
  host.querySelectorAll('[data-open]').forEach(el => {
    el.onclick = e => { if (e.target.closest('button:not([data-open]), input, select, textarea')) return; wpOpen(el.dataset.open); };
    el.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); wpOpen(el.dataset.open); } };
  });
  host.querySelectorAll('[data-still]').forEach(b => b.onclick = () => { change(b.dataset.still, 'confirmed', today); npWorkPipe(); });
  host.querySelectorAll('[data-newdate]').forEach(b => b.onclick = () => wpNewDate(b.dataset.newdate));
  host.querySelectorAll('[data-assign]').forEach(b => b.onclick = () => wpAssign(b.dataset.assign));
  host.querySelectorAll('[data-stage]').forEach(b => b.onclick = () => { wpStage = wpStage === b.dataset.stage ? '' : b.dataset.stage; npWorkPipe(); });
  const oth = document.getElementById('wp-others');
  if (oth) oth.onclick = () => { if (window.wpToTable) window.wpToTable(); };
  const side = document.getElementById('wp-side'); if (!side || !wpSel || !work[wpSel]) return;
  const id = wpSel, x = work[id];
  document.getElementById('wp-close').onclick = () => wpOpen(id);
  side.querySelectorAll('[data-sf]').forEach(el => el.onchange = () => {
    const f = el.dataset.sf;
    if (f === 'waiting') change(id, 'status', el.checked ? 'Waiting' : 'In progress');
    else if (f === 'due') wpSetDue(id, el.value);
    else change(id, f, el.value.trim());
    npWorkPipe();
  });
  side.querySelectorAll('[data-tpl]').forEach(b => b.onclick = () => {
    const t = WP_TPL[b.dataset.tpl], steps = [];
    WP_STAGES.forEach(([k]) => (t.steps[k] || []).forEach(s => steps.push({ t: s, st: k, done: '' })));
    change(id, 'tpl', b.dataset.tpl); change(id, 'steps', steps);
    if (!x.next) change(id, 'next', wpNextStep(steps, wpStageOf(x)));
    npWorkPipe();
  });
  side.querySelectorAll('[data-tick]').forEach(b => b.onclick = () => {
    const steps = wpSteps(x).map(t => ({ ...t })), t = steps[+b.dataset.tick];
    t.done = t.done ? '' : new Date().toISOString(); t.by = t.done ? meFirst() : '';
    change(id, 'steps', steps);
    // Ticking the next step moves "next" on to the one after it
    if (t.done && (!x.next || x.next === t.t)) change(id, 'next', wpNextStep(steps, wpStageOf(x)));
    npWorkPipe();
  });
  side.querySelectorAll('[data-unstep]').forEach(b => b.onclick = () => { change(id, 'steps', wpSteps(x).filter((_, i) => i !== +b.dataset.unstep)); npWorkPipe(); });
  side.querySelectorAll('[data-addstep]').forEach(el => el.onkeydown = e => {
    if (e.key !== 'Enter' || !el.value.trim()) return;
    const k = el.dataset.addstep, steps = wpSteps(x).slice(), last = steps.map(t => t.st).lastIndexOf(k), at = last < 0 ? steps.filter(t => wpIdx(t.st) < wpIdx(k)).length : last + 1;
    steps.splice(at, 0, { t: el.value.trim(), st: k, done: '' });
    change(id, 'steps', steps); npWorkPipe();
    const again = document.querySelector(`[data-addstep="${k}"]`); if (again) again.focus();
  });
  const nb = document.getElementById('wp-next'); if (nb) nb.onclick = () => wpMove(id, 1);
  const bb = document.getElementById('wp-back'); if (bb) bb.onclick = () => wpMove(id, -1);
  const rb = document.getElementById('wp-reopen'); if (rb) rb.onclick = () => { change(id, 'status', 'In progress'); npWorkPipe(); };
}

// New project: starts in Scope, opens its sheet to pick a template
function npWorkNewProject() {
  const id = 'w' + Date.now().toString(36), now = new Date().toISOString();
  work[id] = { title: '', type: 'internal', status: 'Not started', stage: 'scope', created: now, updated: now }; dirty.add(id);
  log[Date.now().toString(36) + 'n'] = { item: id, field: 'created', from: '', to: '', at: now };
  save();
  wpSel = id; wpStage = ''; npWorkPipe();
  const t = document.querySelector('.wp-title'); if (t) t.focus();
}
