// The workflow drawer on a ticket: offboarding, one step at a time, without leaving the ticket.
// It is its own element, kept across the page's redraws, so what you're typing stays put.
// Each step belongs to a duty (Settings, Who does what); someone who only owns a step sees only that step.
const NPD = (() => {
const S = new Map();   // ticket id -> what this drawer remembers while the page is open
const st = id => { if (!S.has(id)) S.set(id, { view: null, open: true, all: false, v: {}, draft: null, msg: '', dir: '', just: '', busy: false }); return S.get(id); };
const low = x => String(x || '').toLowerCase(), first = n => String(n || '').trim().split(/\s+/)[0] || 'them';
const DO = { removed: 'Remove', suspended: 'Suspend', disabled: 'Disable', collected: 'Collect' };
const notNeeded = c => /^not needed/i.test(c.verb || '');
const TICK = '<i class="fd-dot" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i>';
const CHEV = '<svg class="fd-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
const key = s => 'fd-' + s;

// The checks on these people, in order, each with who it belongs to: handed over on this ticket, else the duty's owner
function steps(recs, cfg) {
  const keys = []; recs.forEach(r => (r.checks || []).forEach(c => { if (!keys.includes(c.key)) keys.push(c.key); }));
  return (recs.length ? keys : cfg.map(c => c.key)).map(k => {
    const c = cfg.find(x => x.key === k) || {}, mine = recs.map(r => (r.checks || []).find(x => x.key === k)).filter(Boolean), one = mine.find(x => !notNeeded(x)) || mine[0] || {};
    const verb = c.verb || (notNeeded(one) ? 'removed' : one.verb) || 'removed', label = one.label || c.label || k;
    return { k, label, verb, title: `${DO[verb] || 'Remove'} ${label}`, duty: c.dutyName || '', c, owner: low((mine.find(x => x.who) || {}).who || c.owner), done: recs.length > 0 && mine.every(x => x.done_at), left: recs.filter(r => (r.checks || []).some(x => x.key === k && !x.done_at)) };
  });
}
// Steps that are yours on someone else's ticket, for the list above the tickets
const mine = (recs, cfg, me) => steps(recs, cfg).filter(s => s.owner === low(me) && s.left.length).map(s => ({ title: s.title, who: s.left.length > 2 ? s.left.length + ' people' : s.left.map(r => r.name).join(', ') }));
const drafting = id => !!(S.get(id) || {}).draft;

let el = null, cur = null, ctx = null, sig = '';   // one drawer on screen at a time
function list() {
  const recs = ctx.recs, L = [{ k: 'who', title: "Who's leaving", done: recs.length > 0, owner: '' }, ...steps(recs, ctx.checks)];
  L.push({ k: 'rc', title: ctx.noReply ? 'Close the ticket' : 'Send the receipt', last: 1, owner: '', done: recs.length > 0 && recs.every(r => r.receipt_sent_at) });
  return L;
}
const isMine = s => s.owner ? s.owner === low(ctx.me.email) : !ctx.boss || low(ctx.boss) === low(ctx.me.email);
const held = (L, i) => i && !L[0].done ? L[0] : L[i].last ? L.slice(0, i).find(s => !s.done) || null : null;   // checks can go in any order; the receipt waits for all of them
const at = L => { const m = L.findIndex(s => !s.done && isMine(s)); return m >= 0 ? m : L.findIndex(s => !s.done); };
const name = e => e ? (low(e) === low(ctx.me.email) ? 'You' : (ctx.team.find(u => low(u.email) === low(e)) || {}).name || e.split('@')[0]) : '';
const esc = npEsc, btn = (cls, k, attr, txt) => `<button type="button" class="${cls}" data-k="${k}" ${attr}>${txt}</button>`;

// ── Step 1: who's leaving ──
async function begin(t, c) {
  const s = st(t.id); if (s.busy) return; s.busy = true;
  try {
    const dir = await npStoreGet('directory'); NPO.set(dir);
    const f = NPO.find(t, c.facs), m = String(t.location || '').match(/^\s*(\d+)/), all = f.found.map(p => ({ name: p.name || '', email: p.email || '', day: p.day || '', fac: p.fac || '', st: p.st, said: p.said || '' }));
    // HR's report: only people with Google still on need a look. The rest go in as they are.
    const quiet = f.hr ? all.filter(p => !p.email || p.st === 'suspended') : [], rows = f.hr ? all.filter(p => p.email && p.st !== 'suspended') : all;
    s.draft = { rows: rows.length || quiet.length ? rows : [{ name: '', email: '', day: '' }], quiet, hr: !!f.hr, filled: all.length > 0, fac: m ? String(+m[1]) : null, ack: !f.hr && !c.noReply && !!t.customer_email };
    s.open = true; s.view = 0; s.dir = 'f';
  } catch { s.msg = ''; npAsk({ title: "Couldn't start", text: 'The people list did not load. Try again.', buttons: [['', 'OK', 1]] }); }
  s.busy = false; c.redraw(); focusStep();
}
const gwLine = p => { const e = low(p.email); if (!e) return p.name ? 'No Google account found. PCC only.' : ''; const alt = NPO.gwOf(e)[0] === 'none' ? NPO.gwByName(p.name) : null;
  return (p.said ? `The ticket said ${p.said}. ` : '') + (alt ? '' : NPO.gwSay(e) + '.').replace('..', '.') + (alt ? `Not found. Did you mean ${alt.e}?` : ''); };
const ackBody = (t, d) => npAckText(first(t.customer_name), ctx.checks.map(c => c.label), d.rows.map(r => r.name.trim()).filter(Boolean));
function whoBody(t, s) {
  if (!s.draft) return `<div class="fd-rows">${ctx.recs.map(r => `<div class="fd-row"><div><b>${esc(r.name)}</b><small>${esc(r.email || 'No email')}</small></div><span class="fd-dim">${r.last_day ? 'Last day ' + NPO.day(r.last_day) : ''}</span></div>`).join('')}</div>`;
  const d = s.draft;
  return `${d.filled ? `<p class="fd-dim">Filled in from the ticket. Check it before you start.</p>` : ''}
    <div class="fd-rows">${d.rows.map((p, i) => `<div class="fd-new"><input class="pol-in" data-d="${i}:name" data-k="${key('n' + i)}" value="${esc(p.name)}" placeholder="Full name" aria-label="Full name" autocomplete="off"><input class="pol-in" type="email" list="tk-people" data-d="${i}:email" data-k="${key('e' + i)}" value="${esc(p.email)}" placeholder="Email" aria-label="Email, ${esc(p.name)}" autocomplete="off"><label class="fd-day"><span>Last day</span><input class="pol-in" type="date" data-d="${i}:day" data-k="${key('d' + i)}" value="${esc(p.day)}"></label>${d.rows.length + d.quiet.length > 1 ? btn('fd-x', key('x' + i), `data-rm="${i}" aria-label="Remove ${esc(p.name || 'this person')}"`, '×') : ''}<small data-gw="${i}">${esc(gwLine(p))}</small></div>`).join('')}</div>
    ${d.quiet.length ? `<p class="fd-dim"${npTipAttr(d.quiet.map(p => p.name).join(', '))}>Plus ${d.quiet.length} with nothing to suspend in Google. PCC only.</p>` : ''}
    ${btn('fd-q', key('add'), 'data-add', '+ Person')}
    ${d.hr || ctx.noReply || !t.customer_email ? '' : `<label class="fd-chk"><input type="checkbox" data-ack data-k="${key('ack')}"${d.ack ? ' checked' : ''}> Tell ${esc(first(t.customer_name))} we're on it <span class="fd-dim">${esc(NPO.atTxt(NPO.openAt()))}</span></label><details class="fd-see"${s.see ? ' open' : ''}><summary>See the message</summary><div data-ackp>${esc(ackBody(t, d))}</div></details>`}`;
}
async function start(t, s) {
  const d = s.draft, people = [...d.rows, ...d.quiet].map(p => ({ name: p.name.trim(), email: low(p.email).trim() || null, last_day: p.day || null, facility: p.fac || d.fac })).filter(p => p.name);
  if (!people.length) return say(s, 'Add at least one name.');
  if (d.rows.some(p => !p.name.trim() && p.email.trim())) return say(s, 'Add a name for each email.');
  const { data: dup } = await ctx.sb.from('offboards').select('id').eq('ticket_id', t.id).eq('kind', 'off').neq('status', 'cancelled').limit(1);
  if (dup && dup.length) { s.draft = null; s.view = null; return ctx.reload(); }   // a teammate started it first
  const { error } = await ctx.sb.from('offboards').insert(people.map(p => ({ ...p, ticket_id: t.id, checks: NPO.checksFor(p, ctx.checks, ctx.me) })));
  if (error) return say(s, "Couldn't save: " + error.message);
  const ack = d.ack && !d.hr && !ctx.noReply ? ackBody(t, d) : '', send = NPO.openAt(), q = ctx.queue, take = ctx.take, reload = ctx.reload;
  s.draft = null; s.view = null; s.dir = 'f';
  await q('note', { body: `Offboarding started in Northpoint for ${people.length > 8 ? people.length + ' people' : people.map(p => p.name).join(', ')}: ${ctx.checks.map(c => c.label).join(', ')}.` });
  if (ack) await q('reply', { body: ack, ...(send ? { send_at: send.toISOString() } : {}), data: { ack: true } });
  take(); s.busy = false; await reload(); focusStep();
}

// ── Checks ──
// Read each person fresh, change one check, save: two people working at once don't undo each other
async function edit(ids, k, fn) {
  const { data, error } = await ctx.sb.from('offboards').select('*').in('id', ids); if (error) return error.message;
  const res = await Promise.all((data || []).map(r => { const checks = r.checks.map(c => ({ ...c })), c = checks.find(x => x.key === k); if (!c || fn(c) === false) return {};
    return ctx.sb.from('offboards').update({ checks }).eq('id', r.id); }));
  const bad = res.find(x => x && x.error); return bad ? bad.error.message : '';
}
const mark = c => { if (c.done_at) return false; Object.assign(c, { done_at: new Date().toISOString(), done_by: ctx.me.email, done_name: ctx.me.name }); };
async function tick(t, s, k, id) {
  const r = ctx.recs.find(x => x.id === id), c = r && r.checks.find(x => x.key === k); if (!c) return;
  let fn = mark;
  if (c.done_at) { const n = { ...c }; if (!await NPO.change(ctx.sb, r, n, ctx.me)) return; fn = x => { Object.assign(x, n); }; } else s.just = k + id;
  await save(t, s, [id], k, fn);
}
async function save(t, s, ids, k, fn, then) { if (s.busy) return; s.busy = true; const c = ctx, err = await edit(ids, k, fn); s.busy = false; if (err) return say(s, "Couldn't save: " + err); s.msg = ''; if (then) then(); await c.reload(); if (then) focusStep(); }
async function doneAll(t, s, step) {
  if (step.left.length > 3) { const a = await npAsk({ title: `${step.label} done for all ${step.left.length}?`, text: step.left.map(r => r.name).join(', '), buttons: [['', 'Cancel'], ['go', `Mark ${step.label} ${step.verb}`, 1]] }); if (a.pick !== 'go') return; }
  await save(t, s, step.left.map(r => r.id), step.k, mark, () => { s.view = null; s.dir = 'f'; });
}
function checkBody(t, s, step) {
  return `<div class="fd-rows">${ctx.recs.map(r => { const c = (r.checks || []).find(x => x.key === step.k); if (!c) return '';
    const sub = c.done_at ? (notNeeded(c) ? c.verb[0].toUpperCase() + c.verb.slice(1) : `${step.verb[0].toUpperCase() + step.verb.slice(1)} by ${low(c.done_by) === low(ctx.me.email) && !c.marked_name ? 'you' : first(c.done_name || c.done_by)}, ${NPO.day(c.done_at)}`) : r.email || (r.last_day ? 'Last day ' + NPO.day(r.last_day) : 'No email');
    return `<div class="fd-row"><div><b>${esc(r.name)}</b><small>${esc(sub)}</small></div>${notNeeded(c) ? '' : btn(`fd-ck${c.done_at ? ' on' : ''}${s.just === step.k + r.id ? ' just' : ''}`, key(step.k + r.id), `data-tick="${r.id}" aria-pressed="${!!c.done_at}" aria-label="${esc(step.title + ', ' + r.name)}"`, TICK + `<span>${esc(step.verb[0].toUpperCase() + step.verb.slice(1))}</span>`)}</div>`; }).join('')}</div>`;
}
// Who does this step: the duty's owner and backups first, then anyone on the team
function ownerPick(step) {
  const c = step.c, opts = [[c.owner, ''], [c.backup, ' (backup)'], [c.backup2, ' (second backup)']].filter(x => x[0]), seen = opts.map(x => low(x[0]));
  ctx.team.forEach(u => { if (u.email && !seen.includes(low(u.email))) { seen.push(low(u.email)); opts.push([u.email, '']); } });
  if (step.owner && !seen.includes(step.owner)) opts.unshift([step.owner, '']);
  return `<label class="fd-own"><span>${esc(step.duty || 'Who does this')}:</span><select data-own="${esc(step.k)}" data-k="${key('own')}"${step.done ? ' disabled' : ''}>${step.owner ? '' : `<option value="" selected>${ctx.boss ? esc(name(ctx.boss)) + (low(ctx.boss) === low(ctx.me.email) ? ' have' : ' has') + ' the ticket' : 'Nobody yet'}</option>`}${opts.map(([e, l]) => `<option value="${esc(e)}"${low(e) === step.owner ? ' selected' : ''}>${esc(name(e))}${l}</option>`).join('')}</select></label>`;
}

// ── The receipt ──
const rcText = t => npAccessReceiptText(first(t.customer_name), ctx.recs, false, NPO.day);
async function finish(t, s) {
  if (s.busy) return; const body = (s.v.rc ?? rcText(t)).trim(), c = ctx, ids = c.recs.map(r => r.id), shut = s.v.close !== false || c.noReply;
  if (!c.noReply && !body) return say(s, 'The receipt is empty.');
  s.busy = true; paint(t);
  if (!c.noReply && !await c.queue('reply', { body })) { s.busy = false; return say(s, "Couldn't send it. Try again."); }
  const { error } = await c.sb.from('offboards').update({ receipt_sent_at: new Date().toISOString() }).in('id', ids);
  s.busy = false; if (error) s.msg = "Sent, but couldn't mark it sent: " + error.message;
  s.v = {}; s.anim = true; if (shut && t.status !== 'closed') await c.close(); await c.reload();
}
const rcBody = (t, s) => ctx.noReply ? '<p class="fd-dim">Nobody is waiting on a reply, so there is no receipt to send.</p>'
  : `<textarea class="pol-in" rows="9" data-rc data-k="${key('rc')}" aria-label="Receipt to ${esc(t.customer_name || t.customer_email)}">${esc(s.v.rc ?? rcText(t))}</textarea>${t.status === 'closed' ? '' : `<label class="fd-chk"><input type="checkbox" data-close data-k="${key('cl')}"${s.v.close === false ? '' : ' checked'}> Close the ticket</label>`}`;

// ── Drawing ──
const ring = (b, x) => `<div class="fd-fin"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M16 27l7 7 14-15"/></svg><div><b>${b}</b><span>${x}</span></div></div>`;
function primary(t, s, L, i, solo) {
  const step = L[i], h = held(L, i), next = L[i + 1], go = (a, x, dis) => btn('fd-go', key('go'), a + (dis || s.busy ? ' disabled' : ''), x);
  if (step.k === 'who' && s.draft) return go('data-start', 'Looks right, start');
  if (step.done) return next && !solo ? go(`data-view="${i + 1}"`, 'Next') : '';
  if (step.last) return go('data-finish', ctx.noReply ? 'Close ticket' : 'Send receipt', h);
  if (h) return go('', 'Done', 1);
  if (!isMine(step) && !solo) return go(`data-view="${i + 1}"`, 'Next');
  const n = step.left.length; return go('data-all', n > 2 ? `Done for all ${n}` : n === 2 ? 'Done for both' : `Done for ${esc(first(step.left[0].name))}`);
}
const waiting = (L, i) => { const h = held(L, i); return h && i ? `<span class="fd-dim">${h.k === 'who' || isMine(h) ? 'After' : 'Waiting on ' + esc(first(name(h.owner || ctx.boss)))}: ${esc(h.title)}</span>` : ''; };
const gLink = step => step.k === 'gw' ? `<a class="fd-q" href="${step.left.length === 1 ? NPO.gwUrl(step.left[0].email) : 'https://admin.google.com/ac/users'}" target="_blank" rel="noopener">Google Admin ↗</a>` : '';
const bodyOf = (t, s, step) => step.k === 'who' ? whoBody(t, s) : step.last ? rcBody(t, s) : ownerPick(step) + checkBody(t, s, step);
function html(t, s) {
  const L = list(), over = !s.draft && L.every(x => x.done), n = L.filter(x => x.done).length, now = over ? null : L[Math.max(0, at(L))];
  const solo = !s.draft && !over && !s.all && ctx.boss && low(ctx.boss) !== low(ctx.me.email) && L.some(x => x.owner === low(ctx.me.email));
  const h = now && held(L, L.indexOf(now)), line = over ? 'Done' : s.open ? `${n} of ${L.length}` : `${h && !isMine(h) ? 'Waiting on ' + first(name(h.owner || ctx.boss)) : now.title} · ${n} of ${L.length}`;
  let b;
  if (over) b = ring('Offboarding done', ctx.noReply ? 'No receipt needed.' : `Receipt sent to ${esc(t.customer_name || t.customer_email || 'the requester')}.`);
  else if (solo) {
    const own = L.filter(x => x.owner === low(ctx.me.email)), step = own.find(x => !x.done) || own[own.length - 1], i = L.indexOf(step), all = btn('fd-q', key('all'), 'data-seeall', 'See all the steps');
    b = step.done ? ring('Your part is done', `${esc(first(name(ctx.boss)))} has the rest.`) + `<div class="fd-ft">${all}</div>`
      : `<div class="fd-of"><span>Your step</span><span>${esc(first(name(ctx.boss)))} has the ticket</span></div><h3>${esc(step.title)}</h3>${bodyOf(t, s, step)}<p class="fd-msg" role="alert">${esc(s.msg)}</p><div class="fd-ft">${all}${gLink(step)}${primary(t, s, L, i, true)}</div>`;
  } else {
    const i = s.view == null ? Math.max(0, at(L)) : Math.min(s.view, L.length - 1), step = L[i], nx = L[i + 1];
    b = `<div class="fd-segs">${L.map((x, j) => btn(`fd-sg${x.done ? ' done' : ''}${j === i ? ' cur' : ''}`, key('g' + j), `data-view="${j}" aria-label="${esc(x.title)}${x.done ? ', done' : ''}"${j === i ? ' aria-current="step"' : ''}`, '<i></i>')).join('')}</div>
      <div class="fd-of"><span>Step ${i + 1} of ${L.length}</span>${nx ? `<span>Then: ${esc(nx.title)}</span>` : ''}</div>
      <div class="fd-stage ${s.dir}"><h3>${esc(step.title)}</h3>${bodyOf(t, s, step)}</div><p class="fd-msg" role="alert">${esc(s.msg)}</p>
      <div class="fd-ft">${i ? btn('fd-b', key('bk'), `data-view="${i - 1}"`, 'Back') : s.draft ? btn('fd-q', key('no'), 'data-drop', 'Not now') : ''}${gLink(step)}${waiting(L, i)}${primary(t, s, L, i)}</div>`;
  }
  return `<div class="fd-h"><button type="button" class="fd-fold" data-fold data-k="${key('fold')}" aria-expanded="${s.open}"><span class="fd-mk" aria-hidden="true">${npSvg('badge')}</span><b>Offboarding</b><span>${esc(line)}</span>${CHEV}</button><a class="fd-gow" href="/offboarding/">Go to workflow →</a></div><div class="fd-in${s.anim ? ' anim' : ''}"${s.open ? '' : ' hidden'}>${b}</div>`;
}
let run = null;
function paint(t) {
  if (!el || cur !== t.id) return; const s = st(t.id), a = document.activeElement, k = el.contains(a) && a.dataset ? a.dataset.k : '', pos = k && 'selectionStart' in a ? [a.selectionStart, a.selectionEnd] : null, h0 = el.isConnected ? el.offsetHeight : 0;
  el.innerHTML = html(t, s); wire(t, s);
  const f = k && el.querySelector(`[data-k="${k}"]`); if (f) { f.focus({ preventScroll: true }); if (pos && pos[0] != null) try { f.setSelectionRange(...pos); } catch {} }
  const h1 = el.offsetHeight; if (run) run.cancel();
  if (h0 && Math.abs(h1 - h0) > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) run = el.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
  s.just = ''; s.dir = ''; s.anim = false; }
function say(s, m) { s.msg = m; const p = el && el.querySelector('.fd-msg'); if (p) p.textContent = m; if (el) el.querySelectorAll('.fd-go[disabled]').forEach(b => { if (!s.busy && b.dataset.finish != null) b.disabled = false; }); }
function focusStep() { if (!el || !el.isConnected) return; const x = [...el.querySelectorAll('.fd-new input[data-d$=":name"]')].find(i => !i.value) || el.querySelector('.fd-go:not(:disabled)') || el.querySelector('.fd-fold'); if (x) x.focus({ preventScroll: true }); }
function wire(t, s) {
  const on = (q, fn) => el.querySelectorAll(q).forEach(b => b.onclick = e => fn(b, e));
  const L = list(), stepOf = () => { const own = L.filter(x => x.owner === low(ctx.me.email)); return el.querySelector('.fd-segs') ? L[s.view == null ? Math.max(0, at(L)) : s.view] : own.find(x => !x.done) || own[0]; };
  on('[data-fold]', () => { s.open = !s.open; paint(t); });
  on('[data-view]', b => { const n = +b.dataset.view, now = L.indexOf(stepOf()); s.dir = n < now ? 'b' : 'f'; s.view = n; s.msg = ''; paint(t); if (b.dataset.k === key('go') || b.dataset.k === key('bk')) focusStep(); });
  on('[data-seeall]', () => { s.all = true; paint(t); });
  on('[data-drop]', () => { s.draft = null; s.view = null; s.msg = ''; ctx.redraw(); });
  on('[data-add]', () => { s.draft.rows.push({ name: '', email: '', day: '' }); paint(t); focusStep(); });
  on('[data-rm]', b => { s.draft.rows.splice(+b.dataset.rm, 1); paint(t); });
  on('[data-start]', async b => { if (s.busy) return; s.busy = true; b.disabled = true; try { await start(t, s); } finally { s.busy = false; if (b.isConnected) b.disabled = false; } });
  on('[data-tick]', b => tick(t, s, stepOf().k, +b.dataset.tick));
  on('[data-all]', () => doneAll(t, s, stepOf()));
  on('[data-finish]', () => finish(t, s));
  const see = el.querySelector('.fd-see'); if (see) see.ontoggle = () => { s.see = see.open; };
  el.querySelectorAll('[data-d]').forEach(x => { const [i, f] = x.dataset.d.split(':'), p = s.draft.rows[+i], upd = () => { const g = el.querySelector(`[data-gw="${i}"]`); if (g) g.textContent = gwLine(p); const a = el.querySelector('[data-ackp]'); if (a) a.textContent = ackBody(t, s.draft); };
    if (f === 'email') x.onfocus = () => ctx.people();
    x.oninput = () => { p[f] = x.value; if (f === 'email') p.said = ''; const a = el.querySelector('[data-ackp]'); if (a) a.textContent = ackBody(t, s.draft); };
    x.onchange = () => { if (f === 'name' && !p.email) { const g = NPO.gwByName(p.name); if (g) { p.email = g.e; el.querySelector(`[data-d="${i}:email"]`).value = g.e; } }
      if (f === 'email' && !p.name.trim()) { const g = NPO.gwOf(p.email)[1]; if (g && g.n) { p.name = g.n; el.querySelector(`[data-d="${i}:name"]`).value = g.n; } } upd(); }; });
  const ak = el.querySelector('[data-ack]'); if (ak) ak.onchange = () => { s.draft.ack = ak.checked; };
  const rc = el.querySelector('[data-rc]'); if (rc) rc.oninput = () => { s.v.rc = rc.value; };
  const cl = el.querySelector('[data-close]'); if (cl) cl.onchange = () => { s.v.close = cl.checked; };
  const ow = el.querySelector('[data-own]'); if (ow) ow.onchange = () => { const k = ow.dataset.own, step = L.find(x => x.k === k); save(t, s, ctx.recs.map(r => r.id), k, c => { c.who = low(ow.value) === low(step.c.owner) ? null : low(ow.value); }); };
}
// The page redraws the whole ticket. hold() remembers where you were typing; mount() puts the same drawer back; the returned function puts the cursor back.
function hold() { const a = document.activeElement; if (!el || !el.contains(a) || !a.dataset) return () => {}; const k = a.dataset.k, pos = 'selectionStart' in a ? [a.selectionStart, a.selectionEnd] : null, id = cur;
  return () => { if (cur !== id || !el || !el.isConnected) return; const f = el.querySelector(`[data-k="${k}"]`); if (f && document.activeElement !== f) { f.focus({ preventScroll: true }); if (pos && pos[0] != null) try { f.setSelectionRange(...pos); } catch {} } }; }
function mount(slot, t, c) {
  if (!slot) return; const s = st(t.id);
  if (!c.recs.length && !s.draft) { if (cur === t.id) { el = null; cur = null; } return; }
  ctx = c; const g = JSON.stringify([t.id, t.status, t.customer_name, t.customer_email, c.recs, c.boss, c.noReply, c.team.length, !!s.draft, c.checks]);
  if (el && cur === t.id && g === sig) { slot.replaceWith(el); return; }
  const fresh = cur !== t.id || !el; if (fresh) { el = document.createElement('section'); el.className = 'fd th-people'; el.id = 'tk-drawer'; el.setAttribute('aria-label', 'Offboarding'); el.onkeydown = e => { if (e.key === 'Escape' && s.open) { e.stopPropagation(); s.open = false; paint(t); el.querySelector('.fd-fold').focus(); } else if (e.key === 'Enter' && (e.target.matches('input') || ((e.metaKey || e.ctrlKey) && e.target.matches('textarea')))) { const b = el.querySelector('.fd-go:not(:disabled)'); if (b && e.target.type !== 'checkbox') { e.preventDefault(); e.target.dispatchEvent(new Event('change')); b.click(); } } }; if (!s.draft) { s.view = null; s.open = t.status !== 'closed'; } }
  cur = t.id; sig = g; slot.replaceWith(el); paint(t);
}
return { begin, mount, hold, mine, drafting, steps };
})();
