// Plan the work: the guided project flow at /work/plan/ (ported from the plan-flow mockup).
// Sort the pile = every open project missing an owner or a date, one card at a time. New project = same questions, blank card.
// Answers save to the Open Work items (store "work") when a card is sealed or triaged. Data + saving: npPlanData / npPlanSave / npPlanTriage below.
(async () => {
const D = await npPlanData();
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const wait = ms => new Promise(r => setTimeout(r, INSTANT ? 0 : ms));
const params = new URLSearchParams(location.search);
const SHOT = null;
let RM = matchMedia('(prefers-reduced-motion: reduce)').matches || params.get('rm') === '1';
let INSTANT = false;

/* ---------- motion vocabulary ---------- */
// Damped spring sampled into a CSS linear() easing. Same params port 1:1 to Framer Motion
// { type: 'spring', stiffness, damping, mass }.
function spring(stiffness, damping, mass = 1) {
  let x = 0, v = 0, t = 0; const dt = 1 / 1000, xs = [];
  while (t < 2) {
    const a = (-stiffness * (x - 1) - damping * v) / mass;
    v += a * dt; x += v * dt; t += dt; xs.push(x);
    if (Math.abs(x - 1) < 0.002 && Math.abs(v) < 0.02) break;
  }
  const n = 40, pts = [0];
  for (let i = 1; i < n; i++) pts.push(+xs[Math.floor(i / n * (xs.length - 1))].toFixed(4));
  pts.push(1);
  return { duration: Math.round(t * 1000), easing: `linear(${pts.join(',')})` };
}
const SP = {
  land: spring(520, 28),    // chips and values landing on the card
  drop: spring(380, 18),    // avatar drop, date pin
  stamp: spring(420, 20),   // template icon stamp, seal
  fill: spring(300, 22),    // stage track segments
  settle: spring(260, 30)   // card deal-in, layout moves
};
const EASE = {
  out: 'cubic-bezier(.16,1,.3,1)',      // entrances
  in: 'cubic-bezier(.4,0,1,1)',         // exits
  arc: 'cubic-bezier(.3,0,.2,1)',       // flights along a curve
  card: 'cubic-bezier(.55,0,.15,1)'     // whole card into its lane
};
const anim = (el, kf, o) => (INSTANT || !el) ? null : el.animate(kf, o);
// Resolve on finish OR a timer, whichever first. Never let a stalled animation trap the flow.
const after = (a, ms) => new Promise(r => { let d = false; const f = () => { if (!d) { d = true; r(); } }; if (a) a.finished.then(f, f); setTimeout(f, ms + 60); });

function land(el, how = 'pop', delay = 0) {
  if (INSTANT || !el) return;
  if (RM) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay, easing: 'ease-out', fill: 'backwards' }); return; }
  const from = { pop: 'scale(.7)', drop: 'translateY(-22px) scale(.92)', up: 'translateY(10px)', stamp: 'scale(1.75) rotate(-12deg)' }[how];
  const sp = how === 'drop' ? SP.drop : how === 'stamp' ? SP.stamp : SP.land;
  el.animate([{ transform: from }, { transform: 'none' }], { ...sp, delay, fill: 'backwards' });
  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 110, delay, easing: 'ease-out', fill: 'backwards' });
}

// Quadratic bezier flight; control point lifted perpendicular to the path, always upward.
function arcPoints(a, b, n = 26, liftK = .3) {
  const sx = a.x, sy = a.y, ex = b.x, ey = b.y, dx = ex - sx, dy = ey - sy, dist = Math.hypot(dx, dy) || 1;
  let nx = -dy / dist, ny = dx / dist; if (ny > 0) { nx = -nx; ny = -ny; }
  const lift = Math.min(200, Math.max(50, dist * liftK));
  const cx = sx + dx / 2 + nx * lift, cy = sy + dy / 2 + ny * lift, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; pts.push({ t, x: u * u * sx + 2 * u * t * cx + t * t * ex, y: u * u * sy + 2 * u * t * cy + t * t * ey }); }
  return pts;
}
function fly(fromEl, toEl, o = {}) {
  if (INSTANT || RM || !fromEl || !toEl) return Promise.resolve();
  const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
  const c = fromEl.cloneNode(true); c.classList.add('flyer'); c.classList.remove('guess');
  const cs = getComputedStyle(fromEl);
  Object.assign(c.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', margin: 0, color: cs.color, font: cs.font });
  $('#fx').appendChild(c);
  const s0 = { x: a.left + a.width / 2, y: a.top + a.height / 2 }, s1 = { x: b.left + Math.min(b.width, a.width) / 2, y: b.top + b.height / 2 };
  const end = o.scale ?? Math.max(.4, Math.min(1, b.height / a.height));
  const kf = arcPoints(s0, s1).map(p => ({ offset: p.t, transform: `translate(${p.x - s0.x}px,${p.y - s0.y}px) scale(${1 + (end - 1) * p.t})`, opacity: p.t < .8 ? 1 : 1 - (p.t - .8) * 5 }));
  const dur = o.duration || 430;
  after(c.animate(kf, { duration: dur, easing: EASE.arc, fill: 'forwards' }), dur).then(() => { if (!window.__freeze) c.remove(); });
  return new Promise(r => setTimeout(r, dur * .78)); // land slightly before the flyer fades
}

/* ---------- dates ---------- */
const TODAY = new Date(); TODAY.setHours(0, 0, 0, 0);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const nextDow = dow => { for (let n = 1; n < 14; n++) { const x = addDays(TODAY, n); if (x.getDay() === dow) return x; } };
const fmt = d => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const fmtShort = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const QUICK = () => [
  { label: 'Today', d: TODAY }, { label: 'Tomorrow', d: addDays(TODAY, 1) }, { label: TODAY.getDay() === 5 ? 'Next Friday' : 'Friday', d: nextDow(5) },
  { label: 'Next Monday', d: nextDow(1) }, { label: 'In 2 weeks', d: addDays(TODAY, 14) }
];
const sameDay = (a, b) => a instanceof Date && b instanceof Date && a.getTime() === b.getTime();

/* ---------- state ---------- */
const tpl = id => D.templates.find(t => t.id === id);
const person = id => D.team.find(p => p.id === id);
const deck = D.projects.map((p, i) => ({ i, ...p, outcome: null, rec: null }));
const facName = id => id === 'all' ? 'Company-wide' : ((D.facs.find(f => f.id === id) || {}).name || '');
let pass = deck.map(d => d.i), passPos = 0;
let mode = null, P = null, steps = [], stepIdx = 0, cur = null, busy = false, lastNew = null;
const lanes = [[], [], [], [], []];
const blank = src => ({ src, title: src ? src.title : '', type: src ? src.g.type : null, tpl: null, fac: null, owner: null, stage: src ? src.g.stage : 0, stageSet: false, next: null, date: null, done: null });

// Type and stage aren't asked: type follows the template, stage stays where it is. Both adjust by clicking the card.
const STEPS_DECK = ['triage', 'template', 'facility', 'owner', 'next', 'date', 'done'];
const STEPS_NEW = ['title', 'template', 'facility', 'owner', 'next', 'date', 'done'];
const TYPE_OF = { hardware: 'biz', camera: 'biz', onboard: 'biz', carrier: 'it', network: 'it' };
const SLOT = { triage: null, title: 'title', type: 'type', template: 'template', facility: 'facility', owner: 'owner', stage: 'stage', next: 'next', date: 'date', done: 'done' };
const EYEBROW = { triage: 'Sort', title: 'Name', type: 'Type', template: 'Template', facility: 'Facility', owner: 'Owner', stage: 'Stage', next: 'Next step', date: 'Next date', done: 'Done means' };

/* ---------- card ---------- */
const pcard = $('#pcard');
const slotEl = n => $(`.slot[data-slot="${n}"]`, pcard);
function setActive(n) { $$('.slot', pcard).forEach(s => s.classList.toggle('active', s.dataset.slot === n)); }

function paint(n, animate = false) {
  const el = slotEl(n); if (!el) return;
  const A = animate && !INSTANT;
  if (n === 'title') {
    el.textContent = P.title || 'Untitled'; el.classList.toggle('filled', !!P.title);
    if (A) land(el, 'up');
  } else if (n === 'type') {
    el.textContent = P.type ? (P.type === 'biz' ? 'Business' : 'Internal IT') : 'Type'; el.classList.toggle('filled', !!P.type);
    if (A) land(el, 'pop');
  } else if (n === 'facility') {
    el.textContent = P.fac ? facName(P.fac) : 'Where'; el.classList.toggle('filled', !!P.fac);
    if (A) land(el, 'pop');
  } else if (n === 'template') {
    const t = P.tpl && tpl(P.tpl);
    $('use', el).setAttribute('href', '#' + (t ? t.icon : 'i-no'));
    el.classList.toggle('filled', !!t);
    const tn = slotEl('tplname');
    tn.textContent = t ? (t.steps ? `${t.name} · ${t.steps.flat().length} steps` : 'No template') : '';
    if (A) { land(el, 'stamp'); land(tn, 'up', 90); }
  } else if (n === 'stage') {
    const s = P.stage;
    $$('.trk i', el).forEach((seg, i) => { seg.classList.toggle('past', s != null && i < s); seg.classList.toggle('cur', s != null && i === s); });
    $$('.lbls span', el).forEach((l, i) => l.classList.toggle('cur', i === s));
    if (A && s != null) $$('.trk i b', el).slice(0, s + 1).forEach((b, i) => {
      if (RM) b.animate([{ opacity: 0 }, { opacity: i === s ? 1 : .45 }], { duration: 160 });
      else b.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { ...SP.fill, delay: i * 55, fill: 'backwards' });
    });
  } else if (n === 'owner') {
    const v = $('.v', el), p = P.owner && P.owner !== 'none' ? person(P.owner) : null;
    el.classList.toggle('filled', !!P.owner); v.classList.toggle('none', P.owner === 'none');
    v.innerHTML = p ? `<span class="av">${p.ini}</span><span>${p.name}</span>` : P.owner === 'none' ? '<span>Not sure yet</span>' : '';
    if (A) { if (p) { land($('.av', v), 'drop'); land(v.lastElementChild, 'up', 70); } else land(v.firstElementChild, 'up'); }
  } else if (n === 'date') {
    const v = $('.v', el);
    el.classList.toggle('filled', !!P.date); v.classList.toggle('none', P.date === 'none');
    v.innerHTML = P.date instanceof Date ? `<svg class="ic pin"><use href="#i-pin"/></svg><span>${fmt(P.date)}</span>` : P.date === 'none' ? '<span>Not yet</span>' : '';
    if (A) {
      const pin = $('.pin', v);
      if (pin && !RM) pin.animate([{ transform: 'translateY(-20px) rotate(-24deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { ...SP.drop, fill: 'backwards' });
      land(v.lastElementChild, 'up', 60);
    }
  } else if (n === 'next' || n === 'done') {
    const v = $('.v', el), val = P[n];
    const ghost = n === 'next' && val == null && P.src && P.src.note;
    el.classList.toggle('filled', val != null || !!ghost); el.classList.toggle('ghostv', !!ghost);
    v.classList.toggle('none', val === '');
    v.innerHTML = val ? `<span>${esc(val)}</span>` : val === '' ? '<span>Not set</span>' : ghost ? `<span>${esc(P.src.note)}</span>` : '';
    if (A && v.firstElementChild) land(v.firstElementChild, 'up');
  }
}
const ALL = ['title', 'type', 'facility', 'template', 'stage', 'owner', 'date', 'next', 'done'];
function paintAll() { ALL.forEach(n => paint(n)); }
function liveText(n, val) { // typing mirrors straight onto the card, no animation
  const el = slotEl(n);
  if (n === 'title') { el.textContent = val || 'Untitled'; el.classList.toggle('filled', !!val); return; }
  const v = $('.v', el); el.classList.toggle('filled', !!val); el.classList.remove('ghostv'); v.classList.remove('none');
  v.innerHTML = val ? `<span>${esc(val)}</span>` : '';
}
function pulse(el) { if (!INSTANT && !RM && el) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.025)' }, { transform: 'scale(1)' }], { duration: 260, easing: EASE.out }); }
function resetCard() {
  pcard.classList.remove('sealed'); pcard.style.opacity = ''; pcard.style.visibility = '';
  $('#stamp').style.opacity = 0; paintAll(); setActive(null);
}

/* ---------- pile, tiles, counter, lanes ---------- */
function renderGhosts() {
  const left = mode === 'deck' ? pass.length - passPos - 1 : 0;
  $('#g1').classList.toggle('gone', left < 1); $('#g2').classList.toggle('gone', left < 2);
}
function renderTiles() {
  const box = $('#tiles');
  if (!box.children.length) deck.forEach(() => box.appendChild(h('<span class="tile"><span class="ring"></span></span>')));
  deck.forEach((d, i) => {
    const t = box.children[i];
    t.className = 'tile' + (d.outcome ? ' ' + d.outcome : '') + (mode === 'deck' && pass[passPos] === i && !d.outcome ? ' cur' : '');
  });
}
function popTile(i) {
  const t = $('#tiles').children[i]; if (!t || INSTANT) return;
  if (RM) { t.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 200 }); return; }
  t.animate([{ transform: 'scale(1.5)' }, { transform: 'none' }], SP.drop);
  $('.ring', t).animate([{ opacity: .9, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(2.2)' }], { duration: 520, easing: EASE.out });
}
function setCount(n, total) {
  $('#cof').textContent = `of ${total}`;
  const roll = $('#cnum'), old = roll.firstElementChild;
  if (old && old.textContent === String(n)) return;
  const nu = h(`<span>${n}</span>`);
  if (INSTANT || RM || !old) { roll.innerHTML = ''; roll.appendChild(nu); return; }
  Object.assign(old.style, { position: 'absolute', right: 0, top: 0 });
  roll.appendChild(nu);
  after(old.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-100%)', opacity: 0 }], { duration: 220, easing: EASE.in, fill: 'forwards' }), 220).then(() => old.remove());
  nu.animate([{ transform: 'translateY(100%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { ...SP.land, fill: 'backwards' });
}
function renderPipe() {
  const pipe = $('#pipe'); pipe.innerHTML = '';
  D.stages.forEach((s, i) => {
    const L = lanes[i], lane = h(`<div class="lane" data-i="${i}"><h5><b>${L.length}</b>${s}</h5></div>`);
    L.slice(-4).forEach(r => lane.appendChild(h(`<div class="mini" title="${esc(r.title)}">${esc(r.title)}</div>`)));
    if (L.length > 4) lane.appendChild(h(`<div class="more">+${L.length - 4} more</div>`));
    pipe.appendChild(lane);
  });
}

/* ---------- questions ---------- */
const qwrap = $('#qwrap');
function shell(step, title, hint = '', warn = false) {
  const list = steps.filter(s => s !== 'triage'), idx = list.indexOf(step);
  const dots = idx < 0 ? '' : `<span class="dots">${list.map((_, i) => `<i class="${i < idx ? 'done' : i === idx ? 'on' : ''}"></i>`).join('')}</span>`;
  return h(`<div class="q"><div class="eyebrow st">${EYEBROW[step]} ${dots}</div><h2 class="st">${title}</h2><p class="hint st${warn ? ' warn' : ''}">${hint}</p></div>`);
}
function chip({ key, html, cls = '', disabled = false }) {
  return h(`<button class="chip st ${cls}"${disabled ? ' disabled' : ''}>${key != null ? `<kbd>${key}</kbd>` : ''}${html}</button>`);
}
function shake(el) { if (!INSTANT && !RM && el) el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' }); }

// Generic single-choice question. items: [{ key, value, html, cls, disabled, from }]
function choiceQ(step, { title, hint, warn, optsCls, items, selected, guess, commit, extra }) {
  const el = shell(step, title, hint, warn), box = h(`<div class="opts ${optsCls || ''}"></div>`);
  items.forEach(it => {
    it.el = chip(it);
    if (selected !== undefined && selected !== null && it.value === selected) it.el.classList.add('sel');
    else if ((selected === undefined || selected === null) && guess != null && it.value === guess) it.el.classList.add('guess');
    it.el.addEventListener('click', () => pickItem(it));
    box.appendChild(it.el);
  });
  el.appendChild(box); if (extra) el.appendChild(extra);
  async function pickItem(it) {
    if (busy || it.disabled) return; busy = true;
    items.forEach(x => x.el.classList.remove('sel', 'guess')); it.el.classList.add('sel');
    if (!RM && !INSTANT) it.el.animate([{ transform: 'scale(.95)' }, { transform: 'none' }], SP.land);
    try { await commit(it); } finally { busy = false; }
  }
  return {
    el, items,
    pick: n => { const it = items.find(x => String(x.key) === String(n)); if (it) pickItem(it); },
    enter: () => { const it = items.find(x => x.el.classList.contains('sel') || x.el.classList.contains('guess')); if (it) pickItem(it); else shake(box); }
  };
}
async function advance() { await wait(170); go(1); }

// Text question with optional tap chips. Typing mirrors onto the card.
function textQ(step, { title, hint, placeholder, value, fromNote, chips = [], chipLabel, big, onCommit, validate }) {
  const el = shell(step, title, hint);
  const line = h(`<div class="tline st${big ? ' big' : ''}">${fromNote ? '<span class="from">From the note</span>' : ''}<input type="text" spellcheck="false" autocomplete="off" placeholder="${esc(placeholder)}"></div>`);
  const input = $('input', line); input.value = value || '';
  input.addEventListener('input', () => { const f = $('.from', line); if (f) f.remove(); liveText(SLOT[step], input.value.trim()); });
  el.appendChild(line);
  const items = [];
  if (chips.length) {
    el.appendChild(h(`<div class="sublabel st">${chipLabel}</div>`));
    const box = h('<div class="opts"></div>');
    chips.forEach((c, i) => {
      const it = { key: i + 1, text: c }; it.el = chip({ key: i + 1, html: esc(c) });
      it.el.addEventListener('click', () => tapChip(it)); items.push(it); box.appendChild(it.el);
    });
    el.appendChild(box);
  }
  async function finish(val, fromEl) {
    if (busy) return;
    const bad = validate && validate(val);
    if (bad) { const hEl = $('.hint', el); hEl.textContent = bad; hEl.classList.add('warn'); shake(line); return; }
    busy = true; input.blur();
    try { await onCommit(val, fromEl); } finally { busy = false; }
  }
  async function tapChip(it) {
    if (busy) return;
    items.forEach(x => x.el.classList.remove('sel')); it.el.classList.add('sel');
    input.value = it.text; const f = $('.from', line); if (f) f.remove();
    await finish(it.text, it.el);
  }
  return { el, input, autofocus: !chips.length || big, pick: n => { const it = items[n - 1]; if (it) tapChip(it); }, enter: () => finish(input.value.trim(), null) };
}

const BUILD = {
  triage() {
    const d = P.src;
    return choiceQ('triage', {
      title: 'Still a project?', hint: d.quiet ? `Quiet since ${d.quiet}. Still on?` : 'No owner or date yet.', warn: false, optsCls: 'big',
      items: [
        { key: 1, value: 'plan', html: `<span class="bi"><svg class="ic"><use href="#i-plan"/></svg></span><span class="bt">Plan it</span><small>Owner, next step, date</small>` },
        { key: 2, value: 'ticket', html: `<span class="bi"><svg class="ic"><use href="#i-ticket"/></svg></span><span class="bt">Not a project</span><small>Moves to unplanned work</small>` },
        { key: 3, value: 'drop', html: `<span class="bi"><svg class="ic"><use href="#i-drop"/></svg></span><span class="bt">Drop it</span><small>Not doing it</small>` },
        { key: 4, value: 'later', html: `<span class="bi"><svg class="ic"><use href="#i-later"/></svg></span><span class="bt">Later</span><small>Skip for now</small>` }
      ],
      guess: d.outcome === null ? 'plan' : null,
      commit: async it => { if (it.value === 'plan') { await wait(120); go(1); } else await resolveTriage(it.value); }
    });
  },
  title() {
    return textQ('title', {
      title: 'What is it called?', hint: 'A few words is enough.', placeholder: 'Project name', value: P.title, big: true,
      validate: v => v ? '' : 'Give it a name first.',
      onCommit: async v => { P.title = v; paint('title'); pulse(slotEl('title')); await advance(); }
    });
  },
  type() {
    return choiceQ('type', {
      title: 'What kind?', optsCls: 'big two',
      items: [
        { key: 1, value: 'biz', html: `<span class="bi"><svg class="ic"><use href="#i-biz"/></svg></span><span class="bt">Business</span><small>For a facility or the company</small>` },
        { key: 2, value: 'it', html: `<span class="bi"><svg class="ic"><use href="#i-it"/></svg></span><span class="bt">Internal IT</span><small>Our own systems</small>` }
      ],
      selected: P.type, guess: P.src && P.src.g.type,
      commit: async it => { P.type = it.value; await fly($('.bt', it.el), slotEl('type')); paint('type', true); await advance(); }
    });
  },
  template() {
    return choiceQ('template', {
      title: 'Start from a template?', hint: 'Steps come filled in for each stage.', optsCls: 'big three',
      items: D.templates.map((t, i) => ({ key: i + 1, value: t.id, html: `<span class="bi"><svg class="ic"><use href="#${t.icon}"/></svg></span><span class="bt">${t.name}</span><small>${t.steps ? t.steps.flat().length + ' steps' : 'Blank'}</small>` })),
      selected: P.tpl, guess: P.src && P.src.g.tpl,
      commit: async it => { P.tpl = it.value; if (TYPE_OF[it.value]) P.type = TYPE_OF[it.value]; else if (!P.type) P.type = 'it';
        await fly($('.bi', it.el), slotEl('template'), { scale: 1 }); paint('template', true); paint('type', true); await advance(); }
    });
  },
  facility() {
    const g = P.src && P.src.g.fac, ids = [...new Set(['all', ...(g ? [g] : []), ...(P.fac ? [P.fac] : []), ...D.recentFacs])].slice(0, 8);
    const find = h(`<div class="tline st findfac"><input type="text" list="np-facs" spellcheck="false" autocomplete="off" placeholder="Or type a facility"></div>`);
    const q = choiceQ('facility', {
      title: 'Where?', hint: 'Company-wide, or one facility.',
      items: ids.map((f, i) => ({ key: i + 1, value: f, html: esc(facName(f)) })),
      selected: P.fac, guess: g || 'all', extra: find,
      commit: async it => { P.fac = it.value; await fly(it.el, slotEl('facility'), { scale: .62 }); paint('facility', true); await advance(); }
    });
    const inp = $('input', find);
    inp.addEventListener('change', async () => { const f = D.facs.find(x => x.name.toLowerCase() === inp.value.trim().toLowerCase()); if (!f || busy) return;
      busy = true; P.fac = f.id; await fly(inp, slotEl('facility'), { scale: .62 }); paint('facility', true); busy = false; await advance(); });
    q.input = inp; q.autofocus = false;
    return q;
  },
  owner() {
    const items = D.team.map((p, i) => ({ key: i + 1, value: p.id, html: `<span class="av">${p.ini}</span><span>${p.name}</span>` }));
    items.push({ key: 0, value: 'none', cls: 'quiet', html: 'Not sure yet' });
    return choiceQ('owner', {
      title: 'Who owns it?', hint: 'One name. They keep the next step moving.', optsCls: 'people', items, selected: P.owner || (P.src && P.src.owner) || null,
      commit: async it => {
        P.owner = it.value;
        if (it.value === 'none' && P.stage > 0) P.stage = 0;
        await fly($('.av', it.el) || it.el, $('.v', slotEl('owner')), { scale: it.value === 'none' ? .8 : .55 });
        paint('owner', true); paint('stage'); await advance();
      }
    });
  },
  stage() {
    const locked = P.owner === 'none';
    let guess = P.src ? P.src.g.stage : 0; if (locked) guess = 0;
    const descs = ['Still working out what it is', 'Quotes, orders, scheduling', 'Doing the work', 'Tested, signed off', 'Outcome, docs, old gear retired'];
    const q = choiceQ('stage', {
      title: 'Where is it now?', hint: locked ? 'Needs an owner to leave Scope.' : '', warn: locked,
      items: D.stages.map((s, i) => ({ key: i + 1, value: i, disabled: locked && i > 0, cls: locked && i > 0 ? 'locked' : '', html: `<span class="bar"><b></b></span><span class="sl"><kbd>${i + 1}</kbd>${s}</span><span class="sd">${descs[i]}</span>` })),
      selected: P.stage, guess,
      commit: async it => {
        P.stage = it.value;
        q.items.forEach((x, i) => {
          x.el.classList.toggle('lit', i < it.value);
          const b = $('.bar b', x.el);
          if (i <= it.value && !INSTANT && !RM) b.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { ...SP.fill, delay: i * 55, fill: 'backwards' });
        });
        paint('stage', true); await wait(260); await advance();
      }
    });
    q.el.querySelector('.opts').className = 'stagepick';
    q.items.forEach((x, i) => { x.el.querySelector(':scope > kbd').remove(); if (P.stage != null && i < P.stage) x.el.classList.add('lit'); });
    return q;
  },
  next() {
    const t = P.tpl && tpl(P.tpl), st = P.stage || 0;
    let chips = [];
    if (t && t.steps) chips = [...t.steps[st], ...(t.steps[st + 1] || [])].slice(0, 4);
    const pre = P.next != null ? P.next : (P.src && P.src.note) || '';
    return textQ('next', {
      title: 'What is the next step?', hint: chips.length ? 'Tap a template step or write your own.' : 'One line. Something you can do.',
      placeholder: 'Next step', value: pre, fromNote: P.next == null && !!(P.src && P.src.note),
      chips, chipLabel: t ? `${t.name} · <b>${D.stages[st]}</b>` : '',
      validate: v => (!v && st > 0) ? 'Plan and later need a next step.' : '',
      onCommit: async (v, fromEl) => {
        P.next = v;
        if (fromEl) { await fly(fromEl, $('.v', slotEl('next')), { scale: .8 }); paint('next', true); }
        else { paint('next'); pulse(slotEl('next')); }
        await advance();
      }
    });
  },
  date() {
    const canSkip = !P.stage;
    const items = QUICK().map((q, i) => ({ key: i + 1, value: q.d, html: `${q.label} <small>${fmtShort(q.d)}</small>` }));
    const pickIt = { key: 6, value: 'pick', html: 'Pick' };
    items.push(pickIt);
    items.push({ key: 0, value: 'none', cls: 'quiet', disabled: !canSkip, html: 'Not yet' });
    const days = h('<div class="days st" hidden></div>');
    for (let i = 0; i < 21; i++) {
      const d = addDays(TODAY, i), b = h(`<button class="${[0, 6].includes(d.getDay()) ? 'we' : ''}">${d.toLocaleDateString('en-US', { weekday: 'short' })}<b>${d.getDate()}</b></button>`);
      b.addEventListener('click', async () => { if (busy) return; busy = true; P.date = d; await fly(b, $('.v', slotEl('date')), { scale: .7 }); paint('date', true); busy = false; await advance(); });
      days.appendChild(b);
    }
    const sel = P.date instanceof Date ? items.find(x => sameDay(x.value, P.date)) : P.date === 'none' ? items[items.length - 1] : null;
    const q = choiceQ('date', {
      title: 'When is the next step?', hint: canSkip ? '' : 'Plan and later need a date.', items, selected: sel ? sel.value : null, extra: days,
      commit: async it => {
        if (it.value === 'pick') {
          days.hidden = false; it.el.classList.add('sel');
          if (!RM && !INSTANT) $$('button', days).forEach((b, i) => b.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: i * 12, easing: EASE.out, fill: 'backwards' }));
          return;
        }
        P.date = it.value; await fly(it.el, $('.v', slotEl('date')), { scale: .7 }); paint('date', true); await advance();
      }
    });
    return q;
  },
  done() {
    const t = tpl(P.tpl || 'none');
    return textQ('done', {
      title: 'What does done look like?', hint: 'One line. Optional: Enter skips it for now.', placeholder: 'Done means',
      value: P.done || '', chips: t.done, chipLabel: 'Suggestions',
      onCommit: async (v, fromEl) => {
        P.done = v;
        if (fromEl) { await fly(fromEl, $('.v', slotEl('done')), { scale: .8 }); paint('done', true); }
        else { paint('done'); pulse(slotEl('done')); }
        await wait(220); await seal();
      }
    });
  }
};

function renderQ(dir = 1) {
  const step = steps[stepIdx];
  cur = BUILD[step]();
  const old = $$('.q', qwrap).filter(q => !q.classList.contains('leaving'));
  old.forEach(o => {
    o.classList.add('leaving');
    if (INSTANT) { o.remove(); return; }
    o.animate(RM ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${-14 * dir}px)` }], { duration: 170, easing: EASE.in, fill: 'forwards' }); setTimeout(() => o.remove(), 230);
  });
  qwrap.appendChild(cur.el);
  if (!INSTANT) $$('.st', cur.el).forEach((p, i) => p.animate(
    RM ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: `translateY(${18 * dir}px)` }, { opacity: 1, transform: 'none' }],
    { duration: RM ? 200 : 420, delay: 110 + i * 30, easing: EASE.out, fill: 'backwards' }));
  setActive(SLOT[step]);
  if (cur.input && cur.autofocus) setTimeout(() => cur.input.focus({ preventScroll: true }), INSTANT ? 0 : 200);
}
function go(d) {
  const n = stepIdx + d;
  if (n < 0 || n >= steps.length) return;
  stepIdx = n; renderQ(d);
}

/* ---------- triage outcomes ---------- */
async function resolveTriage(kind) {
  const d = P.src; setActive(null);
  const tile = $('#tiles').children[d.i];
  if (kind === 'ticket') {
    const st = $('#stamp'); st.style.opacity = 1; land(st, 'stamp');
    await wait(360);
    await flyCardTo(tile, { radius: 4 });
  } else if (kind === 'drop') {
    if (!INSTANT) { const a = pcard.animate(RM ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'none', opacity: 1 }, { transform: 'translateY(70px) rotate(4deg)', opacity: 0 }], { duration: RM ? 200 : 340, easing: EASE.in, fill: 'forwards' }); await after(a, RM ? 200 : 340); pcard.style.visibility = 'hidden'; a.cancel(); }
  } else if (kind === 'later') {
    if (!INSTANT) { const a = pcard.animate(RM ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'none', opacity: 1 }, { transform: 'translate(36px,28px) scale(.93)', opacity: 0 }], { duration: RM ? 200 : 420, easing: EASE.card, fill: 'forwards' }); await after(a, RM ? 200 : 420); pcard.style.visibility = 'hidden'; a.cancel(); }
  }
  d.outcome = kind; npPlanTriage(d.id, kind); renderTiles(); popTile(d.i);
  await wait(140);
  nextProject();
}

// Whole card travels along an arc into a target (lane mini card or tile). Animates box, not scale, so text never squashes.
async function flyCardTo(target, o = {}) {
  if (INSTANT) return;
  const a = pcard.getBoundingClientRect(), b = target.getBoundingClientRect();
  const c = pcard.cloneNode(true); c.removeAttribute('id'); c.classList.add('flyer');
  Object.assign(c.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', right: 'auto', margin: 0 });
  $('#fx').appendChild(c); pcard.style.visibility = 'hidden';
  if (RM) { await after(c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }), 200); c.remove(); return; }
  $$(':scope > *', c).forEach(ch => ch.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' }));
  const pts = arcPoints({ x: a.left, y: a.top }, { x: b.left, y: b.top }, 26, .22);
  const kf = pts.map(p => {
    const e = p.t; // size shrinks a touch faster than position travels
    const k = 1 - Math.pow(1 - e, 1.6);
    return { offset: p.t, left: p.x + 'px', top: p.y + 'px', width: a.width + (b.width - a.width) * k + 'px', height: a.height + (b.height - a.height) * k + 'px', borderRadius: 24 + ((o.radius || 7) - 24) * k + 'px', opacity: p.t < .85 ? 1 : 1 - (p.t - .85) / .15 };
  });
  await after(c.animate(kf, { duration: o.duration || 560, easing: EASE.card, fill: 'forwards' }), o.duration || 560);
  c.remove();
}

/* ---------- seal ---------- */
async function seal() {
  busy = true; setActive(null);
  const ready = P.owner && P.owner !== 'none' && P.next && P.date instanceof Date;
  if (!P.stageSet && !(P.stage > 0) && ready) { P.stage = 1; paint('stage', true); }   // owner + next step + date: out of Scope
  if (P.stage > 0 && P.owner === 'none') P.stage = 0;
  const lockedStage = P.stage || 0;
  const savedId = await npPlanSave(P, lockedStage);
  // Left column: quiet recap
  const p = P.owner && P.owner !== 'none' ? person(P.owner).name : 'No owner';
  const recap = h(`<div class="q locked"><div class="eyebrow st">Locked in</div><h2 class="st">${esc(P.title)}</h2><div class="meta st"><span class="m">${D.stages[lockedStage]}</span><span>${p}</span><span>${P.date instanceof Date ? fmt(P.date) : 'No date'}</span></div></div>`);
  $$('.q', qwrap).forEach(o => { o.classList.add('leaving'); if (INSTANT) o.remove(); else { o.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }); setTimeout(() => o.remove(), 220); } });
  qwrap.appendChild(recap);
  if (!INSTANT) $$('.st', recap).forEach((e, i) => e.animate(RM ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 120 + i * 40, easing: EASE.out, fill: 'backwards' }));

  pcard.classList.add('sealed');
  const destLane = $(`.lane[data-i="${lockedStage}"]`); if (destLane) destLane.classList.add('hot');
  const sealEl = $('#seal');
  if (!INSTANT && !RM) {
    land(sealEl, 'stamp');
    $('.rip', sealEl).animate([{ opacity: .9, transform: 'scale(.9)' }, { opacity: 0, transform: 'scale(2.6)' }], { duration: 700, delay: 120, easing: EASE.out });
    pcard.animate([{ transform: 'none' }, { transform: 'translateY(-4px) scale(1.012)' }, { transform: 'none' }], { duration: 520, delay: 60, easing: EASE.out });
    $('#sheen').animate([{ transform: 'translateX(-100%)' }, { transform: 'translateX(100%)' }], { duration: 760, delay: 140, easing: 'cubic-bezier(.4,0,.2,1)' });
  } else if (RM && !INSTANT) sealEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
  if (SHOT === 'seal') { await wait(1200); return; }
  await wait(RM ? 500 : 1050);

  // Into the lane
  const rec = { ...P, stage: lockedStage };
  lanes[lockedStage].push(rec);
  renderPipe();
  const lane = $(`.lane[data-i="${lockedStage}"]`), minis = $$('.mini', lane), mini = minis[minis.length - 1];
  mini.style.visibility = 'hidden';
  await flyCardTo(mini);
  mini.style.visibility = ''; mini.classList.add('fresh');
  land(mini, 'pop'); lane.classList.add('hot'); land($('h5 b', lane), 'pop');
  setTimeout(() => { lane.classList.remove('hot'); mini.classList.remove('fresh'); }, INSTANT ? 0 : 1400);
  if (mode === 'deck') { P.src.outcome = 'plan'; P.src.rec = rec; renderTiles(); popTile(P.src.i); }
  else { lastNew = rec; lastNew.id = savedId; }
  await wait(260);
  busy = false;
  if (mode === 'deck') nextProject(); else showEnd('new');
}

/* ---------- deck flow ---------- */
function loadProject(deal = true) {
  const d = deck[pass[passPos]];
  P = blank(d); steps = STEPS_DECK; stepIdx = 0;
  resetCard(); renderGhosts(); renderTiles(); setCount(passPos + 1, pass.length);
  if (deal && !INSTANT) {
    pcard.animate(RM ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateY(14px) scale(.965)', opacity: .5 }, { transform: 'none', opacity: 1 }], { ...(RM ? { duration: 200 } : SP.settle), fill: 'backwards' });
  }
  renderQ(1);
}
function nextProject() {
  passPos++;
  while (passPos < pass.length && deck[pass[passPos]].outcome) passPos++;
  if (passPos >= pass.length) { showEnd('deck'); return; }
  loadProject(true);
}
function show(screen) { document.body.dataset.screen = screen; }
function startDeck(laterOnly = false) {
  mode = 'deck'; document.body.dataset.mode = 'deck'; $('#crumb').textContent = 'Sort the pile';
  if (laterOnly) { pass = deck.filter(d => d.outcome === 'later').map(d => d.i); pass.forEach(i => { deck[i].outcome = null; }); passPos = 0; P = null; }
  show('flow'); renderPipe();
  if (P && P.src && !P.src.outcome && pass[passPos] === P.src.i) { renderGhosts(); renderTiles(); setCount(passPos + 1, pass.length); paintAll(); renderQ(1); }
  else loadProject(true);
}
function startNew() {
  mode = 'new'; document.body.dataset.mode = 'new'; $('#crumb').textContent = 'New project';
  show('flow'); renderPipe();
  P = blank(null); steps = STEPS_NEW; stepIdx = 0; resetCard(); renderGhosts();
  if (!INSTANT) pcard.animate(RM ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateY(14px) scale(.965)', opacity: .5 }, { transform: 'none', opacity: 1 }], { ...(RM ? { duration: 200 } : SP.settle), fill: 'backwards' });
  renderQ(1);
}
let savedDeck = null;
function exitFlow() {
  if (mode === 'deck') savedDeck = { P, stepIdx };
  show('home'); document.body.dataset.mode = ''; $('#crumb').textContent = 'Projects';
  renderHome();
}
function renderHome() {
  const sorted = deck.filter(d => d.outcome && d.outcome !== 'later').length;
  const left = deck.length - sorted;
  $('#homeSub').textContent = left ? `${left} project${left === 1 ? ' has' : 's have'} no owner or date yet. About ${Math.max(1, Math.round(left / 2))} minute${left > 2 ? 's' : ''}.` : 'Every project has an owner and a date.';
  $('#goDeck').disabled = !left;
  const r = $('#resume');
  r.hidden = !(sorted || savedDeck); r.textContent = `Resume · ${sorted} of ${deck.length} sorted`;
  if (!INSTANT) $$('#home .in > *, .entry').forEach((e, i) => e.animate(RM ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: i * 45, easing: EASE.out, fill: 'backwards' }));
}

/* ---------- end ---------- */
function showEnd(kind) {
  show('end'); document.body.dataset.mode = kind === 'new' ? 'new' : 'deck';
  renderTiles(); setCount(deck.filter(d => d.outcome).length, deck.length);
  const cnt = k => deck.filter(d => d.outcome === k).length;
  const planned = cnt('plan'), tix = deck.filter(d => d.outcome === 'ticket'), drop = cnt('drop'), later = cnt('later');
  const all = lanes.flat();
  const soon = all.filter(r => r.date instanceof Date && r.date <= addDays(TODAY, 7)).sort((a, b) => a.date - b.date);
  const top = kind === 'new'
    ? `<div><div class="eyebrow">New project</div><h1>Added</h1><p class="tix">${esc(lastNew.title)} is in ${D.stages[lastNew.stage]}.</p>
       <div class="acts"><button class="btn pri" data-act="new">Another project <kbd>Enter</kbd></button><button class="btn" data-act="home">Back to projects</button></div></div>`
    : `<div><div class="eyebrow">The pile</div><h1>Sorted</h1>
       <div class="stats"><div class="stat m"><b data-n="${planned}">${planned}</b><span>Planned</span></div><div class="stat"><b data-n="${tix.length}">${tix.length}</b><span>Not projects</span></div><div class="stat"><b data-n="${drop}">${drop}</b><span>Dropped</span></div><div class="stat"><b data-n="${later}">${later}</b><span>Later</span></div></div>
       ${tix.length ? `<p class="tix"><em>Now unplanned work:</em> ${tix.map(t => esc(t.title)).join(', ')}</p>` : ''}
       <div class="acts">${later ? `<button class="btn pri" data-act="later">Go through Later (${later}) <kbd>Enter</kbd></button>` : ''}<button class="btn${later ? '' : ' pri'}" data-act="new">New project${later ? '' : ' <kbd>Enter</kbd>'}</button><button class="btn" data-act="home">Done</button></div></div>`;
  const week = `<div class="week"><h4>Next steps, next 7 days</h4>${soon.length ? soon.slice(0, 5).map(r => {
    const p = r.owner && r.owner !== 'none' ? person(r.owner) : null;
    return `<div class="wi"><span class="av">${p ? p.ini : '?'}</span><div><b>${esc(r.next || 'Next step not set')}</b><small>${esc(r.title)}</small></div><time class="${sameDay(r.date, TODAY) ? 'today' : ''}">${sameDay(r.date, TODAY) ? 'Today' : fmt(r.date)}</time></div>`;
  }).join('') : '<p class="tix">Nothing due in the next 7 days.</p>'}${soon.length > 5 ? `<p class="tix"><em>+${soon.length - 5} more</em></p>` : ''}</div>`;
  const pipe = `<div class="bigpipe"><h4>Pipeline</h4><div class="lanes">${D.stages.map((s, i) => `<div class="bl${lanes[i].length ? ' has' : ''}"><h5><b>${lanes[i].length}</b>${s}</h5>${lanes[i].slice(0, 4).map(r => {
    const p = r.owner && r.owner !== 'none' ? person(r.owner) : null;
    return `<div class="bc${r === lastNew && kind === 'new' ? ' fresh' : ''}"><b title="${esc(r.title)}">${esc(r.title)}</b><span class="av">${p ? p.ini : '?'}</span><small>${r.date instanceof Date ? fmt(r.date) : 'No date'}</small></div>`;
  }).join('')}${lanes[i].length > 4 ? `<div class="more">+${lanes[i].length - 4} more</div>` : ''}</div>`).join('')}</div></div>`;
  const box = $('#endIn');
  box.innerHTML = `<div class="endtop">${top}${week}</div>${pipe}`;
  $$('[data-act]', box).forEach(b => b.addEventListener('click', () => endAct(b.dataset.act)));
  if (INSTANT) return;
  const parts = [...$$('.endtop > div > *', box), ...$$('.wi', box), ...$$('.bl', box)];
  parts.forEach((e, i) => e.animate(RM ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 80 + i * 35, easing: EASE.out, fill: 'backwards' }));
  $$('.bc', box).forEach((e, i) => !RM && e.animate([{ opacity: 0, transform: 'translateY(8px) scale(.98)' }, { opacity: 1, transform: 'none' }], { ...SP.settle, delay: 380 + i * 22, fill: 'backwards' }));
  $$('.stat b', box).forEach((b, i) => land(b, 'drop', 260 + i * 70));
}
function endAct(a) {
  if (a === 'later') startDeck(true);
  else if (a === 'new') startNew();
  else location.href = '/work/';
}

/* ---------- keyboard ---------- */
document.addEventListener('keydown', e => {
  const scr = document.body.dataset.screen, inInput = document.activeElement && document.activeElement.tagName === 'INPUT';
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (scr === 'home') { if (e.key === '1' && deck.length) startDeck(); if (e.key === '2') startNew(); if (e.key === 'Escape') location.href = '/work/'; return; }
  if (scr === 'end') { if (e.key === 'Enter') { const b = $('#endIn .btn.pri'); if (b) b.click(); } if (e.key === 'Escape') endAct('home'); return; }
  if (e.key === 'Escape') { if (inInput && steps[stepIdx] !== 'title') { document.activeElement.blur(); return; } if (!busy) exitFlow(); return; }
  if (!cur) return;
  if (e.key === 'Enter') { e.preventDefault(); cur.enter(); return; }
  if (inInput) return;
  if (busy) return;
  if (e.key === 'Backspace' || e.key === 'ArrowLeft') { e.preventDefault(); go(-1); return; }
  if (/^[0-9]$/.test(e.key)) { cur.pick(+e.key); return; }
  if (e.key.length === 1 && cur.input) cur.input.focus(); // type second: any letter goes into the line
});
$('#goDeck').addEventListener('click', () => startDeck());
$('#goNew').addEventListener('click', () => startNew());
$('#exitBtn').addEventListener('click', () => { if (!busy) exitFlow(); });

/* ---------- adjust on the card: type pill flips, stage track picks a stage ---------- */
slotEl('type').addEventListener('click', () => { if (!P || busy) return; P.type = P.type === 'biz' ? 'it' : 'biz'; paint('type', true); });
slotEl('type').title = 'Click to switch Business / Internal IT';
$$('.trk i', slotEl('stage')).forEach((seg, i) => { seg.title = `Set stage: ${D.stages[i]}`; seg.addEventListener('click', () => {
  if (!P || busy) return;
  if (i > 0 && P.owner === 'none') { shake(slotEl('stage')); return; }
  P.stage = i; P.stageSet = true; paint('stage', true); }); });
const dl = document.createElement('datalist'); dl.id = 'np-facs'; dl.innerHTML = D.facs.map(f => `<option value="${esc(f.name)}">`).join(''); document.body.appendChild(dl);
$('#crumb').addEventListener('click', () => { if (document.body.dataset.screen === 'home') location.href = '/work/'; });
renderTiles(); renderPipe(); renderHome();
const want = params.get('go');
if (want === 'new') startNew(); else if (want === 'sort' && deck.length) startDeck();
})();

/* ---------- real data (hoisted; the flow above awaits npPlanData) ---------- */
const NP_PLAN_TPL = [
  { id: 'hardware', icon: 'i-hw', done: ['Every device swapped, old ones retired in Ninja', 'Staff on new machines, no open tickets'] },
  { id: 'camera', icon: 'i-cam', done: ['Cameras live in UniFi, admin signed off', 'Recording, monitored in Kuma'] },
  { id: 'carrier', icon: 'i-car', done: ['All lines moved, old accounts closed', 'First clean bill on file'] },
  { id: 'onboard', icon: 'i-fac', done: ['Facility live, 30-day check passed', 'Staff working, no open onboarding tickets'] },
  { id: 'network', icon: 'i-net', done: ['Cut over, monitored in Kuma, as-built saved', 'Old gear removed and labeled'] },
];
// Template guess from the title: wrong guesses cost one tap
const npPlanGuessTpl = t => /camera/i.test(t) ? 'camera' : /verizon|carrier|at&t|t-mobile|lines?\b/i.test(t) ? 'carrier' : /onboard|integration/i.test(t) ? 'onboard'
  : /network|backbone|vpn|\bip\b|fiber|switch|nahci/i.test(t) ? 'network' : /refresh|computers|laptop|workstation|windows 11|hardware/i.test(t) ? 'hardware' : 'none';
async function npPlanData() {
  const [work, facs, people] = await Promise.all([npStoreGet('work'), npData('facilities').catch(() => []), npPeople().catch(() => [])]);
  const W = work || {}, F = (facs || []).map(f => ({ id: f.id, name: f.name })).sort((a, b) => a.name.localeCompare(b.name));
  const team = [...new Set((people || []).map(x => String(x.name || '').split(' ')[0]).filter(Boolean))].sort().map(n => ({ id: n, name: n, ini: n[0].toUpperCase() }));
  const stageIx = x => Math.max(0, WP_STAGES.findIndex(t => t[0] === (x.stage || (x.status === 'In progress' || x.status === 'Waiting' ? 'build' : 'scope'))));
  const guessFac = t => (F.find(f => { const w = f.name.split(' ')[0]; return w.length >= 4 && new RegExp('\\b' + w.replace(/[^\w]/g, '') + '\\b', 'i').test(t); }) || {}).id || '';
  const old = Date.now() - 21 * 864e5;
  const projects = Object.entries(W).filter(([, x]) => (x.type === 'business' || x.type === 'internal') && x.status !== 'Done' && x.status !== 'Dropped' && (!x.owner || !x.due))
    .map(([id, x]) => ({ id, title: x.title || 'Untitled', note: x.next || '', owner: x.owner || '', later: x.later || '',
      quiet: x.updated && new Date(x.updated).getTime() < old ? new Date(x.updated).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '',
      g: { type: x.type === 'business' ? 'biz' : 'it', tpl: x.tpl || npPlanGuessTpl(x.title || ''), fac: x.facility || guessFac(x.title || ''), stage: stageIx(x) } }))
    // Later ones go last; ones with a note first (they're quicker)
    .sort((a, b) => (a.later ? 1 : 0) - (b.later ? 1 : 0) || (b.note ? 1 : 0) - (a.note ? 1 : 0) || a.title.localeCompare(b.title));
  const use = {}; Object.values(W).forEach(x => { if (x.facility && x.facility !== 'all') use[x.facility] = (use[x.facility] || 0) + 1; });
  const recentFacs = Object.keys(use).filter(id => F.some(f => f.id === id)).sort((a, b) => use[b] - use[a]).slice(0, 5);
  const templates = [...NP_PLAN_TPL.map(t => ({ ...t, name: WP_TPL[t.id].name, steps: WP_STAGES.map(([k]) => WP_TPL[t.id].steps[k] || []) })),
    { id: 'none', name: 'No template', icon: 'i-no', steps: null, done: ['Working, documented, old setup retired', 'Outcome noted on the project'] }];
  return { team, facs: F, recentFacs, stages: WP_STAGES.map(t => t[1]), templates, projects };
}
// Save one card into the Open Work item, same fields the pipeline sheet uses. Logged like Open Work.
async function npPlanSave(P, stage) {
  const now = new Date().toISOString(), id = P.src ? P.src.id : 'w' + Date.now().toString(36);
  const [cur, log] = await Promise.all([npStoreGet('work'), npStoreGet('work-log')]);
  const W = cur || {}, L = log || {}, had = !!W[id];
  const x = { ...(W[id] || { created: now, status: 'Not started' }) }, before = { ...x };
  x.title = P.title || x.title || 'Untitled';
  x.type = P.type === 'biz' ? 'business' : 'internal';
  if (P.tpl && P.tpl !== 'none') { x.tpl = P.tpl; if (!Array.isArray(x.steps) || !x.steps.length) { x.steps = []; WP_STAGES.forEach(([k]) => (WP_TPL[P.tpl].steps[k] || []).forEach(t => x.steps.push({ t, st: k, done: '' }))); } }
  if (P.fac) x.facility = P.fac;
  x.owner = P.owner && P.owner !== 'none' ? P.owner : '';
  if (P.next != null) x.next = P.next;
  if (P.date instanceof Date) { const d = npISO(P.date); if (x.due && x.due !== d) x.moved = String((+x.moved || 0) + 1); x.due = d; }
  if (P.done) x.done = P.done;
  x.stage = WP_STAGES[stage][0];
  if (stage > 0 && (!x.status || x.status === 'Not started')) x.status = 'In progress';
  x.confirmed = npISO(new Date()); delete x.later; x.updated = now;
  const k = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  if (!had) L[k()] = { item: id, field: 'created', from: '', to: '', at: now };
  ['status', 'next', 'owner', 'due', 'stage'].forEach(f => { if ((before[f] || '') !== (x[f] || '')) L[k()] = { item: id, field: f, from: before[f] || '', to: x[f] || '', at: now }; });
  W[id] = x;
  const ok = (await npStorePut('work', W)) && (await npStorePut('work-log', L));
  if (!ok) npPlanWarn();
  return id;
}
// Triage: Not a project -> unplanned work (stays on Open Work's table). Drop -> Dropped. Later -> back of the pile.
async function npPlanTriage(id, kind) {
  const now = new Date().toISOString(), [cur, log] = await Promise.all([npStoreGet('work'), npStoreGet('work-log')]);
  const W = cur || {}, L = log || {}; if (!W[id]) return;
  const x = { ...W[id] }, k = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  if (kind === 'ticket') { x.type = 'unplanned'; L[k] = { item: id, field: 'type', from: W[id].type || '', to: 'unplanned', at: now }; }
  else if (kind === 'drop') { x.status = 'Dropped'; L[k] = { item: id, field: 'status', from: W[id].status || '', to: 'Dropped', at: now }; }
  else if (kind === 'later') x.later = npISO(new Date());
  x.updated = now; W[id] = x;
  const ok = (await npStorePut('work', W)) && (await npStorePut('work-log', L));
  if (!ok) npPlanWarn();
}
function npPlanWarn() {
  let el = document.getElementById('np-plan-warn');
  if (!el) { el = document.createElement('div'); el.id = 'np-plan-warn'; el.className = 'planwarn'; document.body.appendChild(el); }
  el.textContent = "Couldn't save that one. Check your connection; Open Work still has the old values.";
}
