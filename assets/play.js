// The Play row on Overview: traceroute (trace the words), ping (5-second quiz), whois (guess who).
// One line until you pick a game; then the game fills the row and opens downward. Rules show until "don't show this again".
// Everyone gets the same puzzles each workday (Pacific), from assets/play-bank.js; weekends keep Friday's.
// Finishing a game writes one row to game_plays: who, which game, which day. Never a score or a time.
// The team line shows ticks and a team streak, no ranks. Your own results and time stay in this browser.
(function () {
'use strict';
const B = window.NP_PLAY_BANK, R = 5, C = 6, N = R * C;

// ── days ──
const pacific = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const dnum = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
const dstr = n => new Date(n * 864e5).toISOString().slice(0, 10);
const wd = n => new Date(n * 864e5).getUTCDay();
const work = n => wd(n) !== 0 && wd(n) !== 6;
const lastWork = n => { while (!work(n)) n--; return n; };
const nextWork = n => { n++; while (!work(n)) n++; return n; };
// Which puzzles a day gets: k = workdays since the start, f = Fridays before it, w = other workdays before it
function slot(n) {
  const s = dnum(B.start); n = lastWork(n);
  if (n < s) return { n, k: 0, f: 0, w: 0, fri: false };
  let k = 0, f = 0, w = 0;
  for (let d = s; d < n; d++) { if (!work(d)) continue; k++; if (wd(d) === 5) f++; else w++; }
  return { n, k, f, w, fri: wd(n) === 5 };
}
const trOf = sl => sl.fri ? B.traceroute.fun[sl.f % B.traceroute.fun.length] : B.traceroute.work[sl.w % B.traceroute.work.length];
const pingOf = sl => [0, 1, 2].map(i => B.ping[(sl.k * 3 + i) % B.ping.length]);
const whoisOf = sl => B.whois[sl.k % B.whois.length];

// ── seeded randomness, so everyone's grid comes out the same ──
function hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ── the traceroute grid: lay the words on 5 x 6 so every cell is used once, moving up/down/left/right ──
// Words of 4+ letters get at least one bend. Step budgets (not clocks) keep the result the same on every machine.
function tile(words, seed) {
  for (let a = 0; a < 40; a++) { const p = tryTile(words, rng(seed + a * 7919), a < 30); if (p) return p; }
  return null;
}
function tryTile(words, rnd, bendy) {
  const g = new Int8Array(N).fill(-1), paths = [], left = words.map((_, i) => i);
  let budget = 60000;
  const sh = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const nb = i => { const r = Math.floor(i / C), c = i % C, o = []; if (r > 0) o.push(i - C); if (r < R - 1) o.push(i + C); if (c > 0) o.push(i - 1); if (c < C - 1) o.push(i + 1); return o; };
  const bends = p => { let t = 0; for (let k = 2; k < p.length; k++) if (p[k] - p[k - 1] !== p[k - 1] - p[k - 2]) t++; return t; };
  function regionsOk() {
    if (!left.length) return true;
    const lens = left.map(i => words[i].length), min = Math.min(...lens), can = new Uint8Array(N + 1); can[0] = 1;
    lens.forEach(L => { for (let s = N; s >= L; s--) if (can[s - L]) can[s] = 1; });
    const seen = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      if (g[i] >= 0 || seen[i]) continue;
      let size = 0; const st = [i]; seen[i] = 1;
      while (st.length) { const x = st.pop(); size++; for (const y of nb(x)) if (g[y] < 0 && !seen[y]) { seen[y] = 1; st.push(y); } }
      if (size < min || !can[size]) return false;
    }
    return true;
  }
  function solve() {
    let i = -1; for (let x = 0; x < N; x++) if (g[x] < 0) { i = x; break; }
    if (i < 0) return true;
    for (const wi of sh(left.slice())) for (const rev of sh([false, true])) { if (grow([i], words[wi].length, wi, rev)) return true; if (budget < 0) return false; }
    return false;
  }
  function grow(path, L, wi, rev) {
    if (--budget < 0) return false;
    if (path.length === L) {
      if (bendy && L >= 4 && bends(path) < 1) return false;
      const p = rev ? path.slice().reverse() : path.slice();
      p.forEach(x => { g[x] = wi; }); left.splice(left.indexOf(wi), 1); paths[wi] = p;
      if (regionsOk() && solve()) return true;
      p.forEach(x => { g[x] = -1; }); left.push(wi); paths[wi] = undefined;
      return false;
    }
    for (const y of sh(nb(path[path.length - 1]))) {
      if (g[y] >= 0 || path.includes(y)) continue;
      path.push(y); if (grow(path, L, wi, rev)) return true; path.pop();
      if (budget < 0) return false;
    }
    return false;
  }
  return solve() ? paths : null;
}
window.npPlayTile = tile;   // tools/check: every theme must tile
if (typeof document === 'undefined') return;

// ── helpers ──
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mmss = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const tip = t => (typeof npTipAttr === 'function' ? npTipAttr(t) : ` title="${esc(t)}"`);
const typing = e => !!(e.target && e.target.closest && e.target.closest('input,textarea,select,[contenteditable="true"]'));
const hosted = () => typeof NP_HOSTED !== 'undefined' && NP_HOSTED;
const npUser = () => (typeof NP_CONFIG !== 'undefined' && NP_CONFIG.user) || {};   // NP_CONFIG is a global const, not on window
const myEmail = () => String(npUser().email || '').toLowerCase();
const myFirst = () => String(npUser().name || '').split(/\s+/)[0];

// ── today, and your own results (this browser only) ──
let D = null;
function day() {
  const iso = pacific(new Date());
  if (D && D.iso === iso) return D;
  const n = dnum(iso), sl = slot(n), nx = slot(nextWork(n));
  let mine = {}; try { const s = JSON.parse(localStorage.getItem('np-play-today') || 'null'); if (s && s.day === dstr(sl.n)) mine = s.g || {}; } catch {}
  D = { iso, key: dstr(sl.n), sl, nx, mine };
  return D;
}
function saveMine(game, rec) { const d = day(); d.mine[game] = rec; try { localStorage.setItem('np-play-today', JSON.stringify({ day: d.key, g: d.mine })); } catch {} }

// ── the team line: who played today (ticks only) and the team streak ──
const T = { people: [], plays: [], loaded: false, loading: null };
function loadTeam() {
  if (T.loading) return T.loading;
  return (T.loading = (async () => {
    try { if (typeof npPeople === 'function') T.people = (await npPeople()).filter(p => p.kind !== 'contractor').map(p => p.name); } catch {}
    if (hosted()) {
      try {
        const sb = await npSb(), since = dstr(dnum(day().key) - 45);
        const { data } = await sb.from('game_plays').select('day,email,name,game').gte('day', since).limit(2000);
        T.plays = data || [];
      } catch {}
    }
    T.loaded = true; paintTeam();
  })());
}
const firstOf = n => String(n || '').trim().split(/\s+/)[0].toLowerCase();
function streak() {
  const by = {}; T.plays.forEach(p => { (by[p.day] = by[p.day] || new Set()).add(p.email); });
  const ok = n => (by[dstr(n)] || new Set()).size >= 2;
  let n = dnum(day().key), s = 0;
  if (!ok(n)) n = lastWork(n - 1);
  while (ok(n) && s < 400) { s++; n = lastWork(n - 1); }
  return s;
}
function teamLine(game) {
  const d = day(), me = myEmail(), mine = !!d.mine[game];
  const today = T.plays.filter(p => p.day === d.key && p.game === game && p.email !== me);
  const names = [...new Set([...T.people.map(firstOf), ...today.map(p => firstOf(p.name || p.email.split('@')[0]))])].filter(n => n && n !== firstOf(myFirst()));
  const who = names.map(n => today.some(p => firstOf(p.name || p.email.split('@')[0]) === n) ? `<span class="pp-ok">✓</span> <b>${esc(n)}</b>` : `<b>${esc(n)}</b> …`);
  if (mine) who.unshift('<span class="pp-ok">✓</span> <b>you</b>');
  const s = streak();
  return `team today: ${who.join(' · ') || (mine ? '' : 'nobody yet')}${s ? `<span class="pp-streak"${tip('Workdays in a row with at least two of us playing. Weekends don\'t count or break it.')}>team streak ${s} day${s === 1 ? '' : 's'}</span>` : ''}`;
}
function paintTeam() { document.querySelectorAll('.pp [data-team]').forEach(el => { el.innerHTML = teamLine(el.dataset.team); }); }
async function record(game) {
  const d = day(), me = myEmail();
  if (!T.plays.some(p => p.day === d.key && p.email === me && p.game === game)) T.plays.push({ day: d.key, email: me, name: myFirst(), game });
  paintTeam();
  if (!hosted() || !me) return;
  try { const sb = await npSb(); await sb.from('game_plays').upsert({ day: d.key, email: me, name: myFirst(), game }, { onConflict: 'day,email,game', ignoreDuplicates: true }); } catch {}
}

// ═════════════ traceroute ═════════════
const GREENS = ['#39ff88', '#2ee6c3', '#a6ff4d', '#5cffd1', '#7dff6a', '#c8ff7a'];
const GL = '01アイウエオカキクケコサシスセソタチツテト#$%&*+<>';
const TR = {
  name: 'traceroute', blurb: 'word puzzle', prompt: '$', rulesTitle: '# how to play traceroute', startLabel: '[ start ]', backLabel: '[ back ]',
  rules: ['Today\'s words share a theme. Each line on the right is a clue for one word.',
    'Drag through the letters to spell a word. Words bend: they turn corners, but never skip a letter or go diagonally.',
    'On a touchscreen, tap letters one by one, then tap the last letter again to send it.',
    'Every letter belongs to exactly one word. When all the letters are used, the trace is complete.',
    'Stuck? [ hint ] outlines the letter where a word starts. Hints are free.',
    'Each word you find tells you why it matters at work.'],
  next: () => `next: ${trOf(day().nx).theme}`,
  mount(el, finish, recap) {
    const th = trOf(day().sl), WORDS = th.words.map(o => ({ ...o })), paths = tile(WORDS.map(o => o.w), hash(day().key + ':' + th.key));
    if (!paths) { el.innerHTML = '<p class="pp-dim">No route today: this theme didn\'t fit the grid. Tell Anthony.</p>'; return () => {}; }
    WORDS.forEach((o, i) => { o.p = paths[i]; }); el._pp = WORDS;   // _pp: lets a test drive the board
    const G = Array(N).fill(''); WORDS.forEach(o => o.p.forEach((x, k) => { G[x] = o.w[k]; }));
    const U = 56, CELLU = 48;   // svg units: one step, one cell (the grid scales; the viewBox scales with it)
    el.innerHTML = `<div class="pp-trg${recap ? ' pp-recap' : ''}"><div><div class="pp-board"><svg viewBox="0 0 ${C * U - 8} ${R * U - 8}" preserveAspectRatio="none"></svg><div class="pp-letters">${G.map(ch => `<div class="pp-lt">${ch}</div>`).join('')}</div></div><div class="pp-now" aria-live="polite"></div></div>
      <div><div class="pp-thd"><span class="pp-dim">#</span><span class="pp-theme">${th.fun ? 'friday, just for fun' : 'today'}: ${esc(th.theme)}</span>${recap ? '' : '<span class="pp-clock">00:00</span>'}</div><div class="pp-done" hidden></div><ol class="pp-hops"></ol>
      <div class="pp-tfoot">${recap ? '' : '<button type="button" class="pp-btn pp-hintb">[ hint ]</button>'}<span class="pp-team" data-team="traceroute"></span></div></div></div>`;
    const letters = el.querySelector('.pp-letters'), svg = el.querySelector('svg'), nowEl = el.querySelector('.pp-now'), board = el.querySelector('.pp-board'), clock = el.querySelector('.pp-clock');
    const cellEl = i => letters.children[i], ctr = i => [(i % C) * U + CELLU / 2, Math.floor(i / C) * U + CELLU / 2];
    const mix = (h, a) => { const n = parseInt(h.slice(1), 16), k = [3, 11, 6]; return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map((v, j) => Math.round(k[j] + (v - k[j]) * a)).join(',')})`; };
    const used = new Set(); let path = [], t0 = null, tick = null, solved = false, ci = 0, msgT = 0, live = null, timers = [];
    const secs = () => t0 ? (Date.now() - t0) / 1000 : 0;
    const startClock = () => { if (t0 || recap) return; t0 = Date.now(); tick = setInterval(() => { clock.textContent = mmss(secs()); }, 250); };
    function line(ids, col, w) {
      const pl = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      pl.setAttribute('points', ids.map(i => ctr(i).join(',')).join(' ')); pl.setAttribute('fill', 'none'); pl.setAttribute('stroke', col);
      pl.setAttribute('stroke-width', w); pl.setAttribute('stroke-linejoin', 'miter'); pl.setAttribute('vector-effect', 'non-scaling-stroke'); svg.appendChild(pl); return pl;
    }
    function paint() {
      letters.querySelectorAll('.pp-lt.on').forEach(e => e.classList.remove('on')); path.forEach(i => cellEl(i).classList.add('on'));
      if (live) live.remove(); live = path.length > 1 ? line(path, '#39ff88', 6) : null;
      if (path.length) { clearTimeout(msgT); nowEl.className = 'pp-now big'; nowEl.textContent = path.map(i => G[i]).join(''); }
    }
    function say(html, cls, ms) { clearTimeout(msgT); nowEl.className = 'pp-now ' + cls; nowEl.innerHTML = html; if (ms) msgT = setTimeout(() => { nowEl.className = 'pp-now'; nowEl.textContent = ''; }, ms); }
    const adj = (a, b) => Math.abs(Math.floor(a / C) - Math.floor(b / C)) + Math.abs(a % C - b % C) === 1;
    function hit(e) {
      const b = letters.getBoundingClientRect(), s = b.width / (C * U - 8), x = (e.clientX - b.left) / s, y = (e.clientY - b.top) / s, c = Math.floor(x / U), r = Math.floor(y / U);
      if (r < 0 || r >= R || c < 0 || c >= C) return null;
      const i = r * C + c, [cx, cy] = ctr(i); return Math.hypot(x - cx, y - cy) < CELLU * .45 ? i : null;
    }
    function extend(i) {
      if (i == null || used.has(i)) return; const k = path.indexOf(i);
      if (k === -1) { if (!path.length || adj(path[path.length - 1], i)) { path.push(i); paint(); } } else if (k === path.length - 2) { path.pop(); paint(); }
    }
    let down = false, moved = false, tapSubmit = false;
    const pdown = e => {
      if (solved || recap) return; const i = hit(e); if (i == null || used.has(i)) return;
      e.preventDefault(); try { board.setPointerCapture(e.pointerId); } catch {} startClock(); down = true; moved = false; tapSubmit = false;
      if (path.length > 1 && path[path.length - 1] === i) { tapSubmit = true; return; }
      if (path.length && adj(path[path.length - 1], i) && !path.includes(i)) { path.push(i); paint(); }
      else if (path.includes(i)) { path = path.slice(0, path.indexOf(i) + 1); paint(); } else { path = [i]; paint(); }
    };
    const pmove = e => { if (!down) return; const i = hit(e); if (i != null && i !== path[path.length - 1]) { moved = true; extend(i); } };
    const pup = () => { if (!down) return; down = false; if (moved || tapSubmit) submit(); };
    board.addEventListener('pointerdown', pdown); board.addEventListener('pointermove', pmove); board.addEventListener('pointerup', pup); board.addEventListener('pointercancel', pup);
    function submit() {
      if (path.length < 2) return; const word = path.map(i => G[i]).join('');
      const w = WORDS.find(o => !o.found && o.p.length === path.length && o.p.every((x, k) => x === path[k]));
      if (w) { path = []; paint(); found(w); return; }
      const same = WORDS.find(o => !o.found && o.w === word);
      if (word.length >= 3) say(same ? `&gt; ${word}: right word, wrong route. Try other letters.` : `&gt; ${word}: no route to host`, 'bad', 2600); else nowEl.textContent = '';
      board.classList.remove('pp-shake'); void board.offsetWidth; board.classList.add('pp-shake'); path = []; paint();
    }
    function decode(e, f, d) { let n = 0; timers.push(setTimeout(() => { const t = setInterval(() => { e.textContent = n++ > 5 ? f : GL[Math.floor(Math.random() * GL.length)]; if (n > 6) clearInterval(t); }, 45); timers.push(t); }, d)); }
    function found(o, quiet) {
      o.found = true; o.col = GREENS[ci++ % GREENS.length];
      o.p.forEach((i, k) => { used.add(i); const e = cellEl(i); e.classList.remove('hint'); e.style.background = mix(o.col, .2); e.style.borderColor = o.col; e.style.color = '#fff'; if (!quiet) decode(e, G[i], k * 60); });
      line(o.p, o.col, 5); hops();
      if (!quiet) say(`&gt; <b>${o.w}.</b> ${o.y}`, '', WORDS.every(q => q.found) ? 0 : 7000);
      if (WORDS.every(q => q.found) && !solved) {
        solved = true; clearInterval(tick); const hb = el.querySelector('.pp-hintb'); if (hb) hb.hidden = true;
        const mine = day().mine.traceroute, t = quiet ? (mine && mine.t) : secs(), dn = el.querySelector('.pp-done');
        dn.hidden = false; dn.textContent = `trace complete · ${WORDS.length} hops${t ? ` · your time ${mmss(t)}` : ''}`;
        if (!quiet) { saveMine('traceroute', { s: '✓', t: Math.round(t) }); finish('✓'); record('traceroute'); }
      }
    }
    function hops() {
      el.querySelector('.pp-hops').innerHTML = WORDS.map((o, i) => {
        const sh = o.found ? o.w : o.h ? o.w.slice(0, o.h) + ' _'.repeat(o.w.length - o.h) : '* * *';
        return `<li class="pp-hop${o.found ? ' got' : o.h ? ' hinted' : ''}"><span class="n">${i + 1}</span><span class="c">${esc(o.q)}</span><span class="w">${sh}</span>${recap ? `<span class="y">${o.y}</span>` : ''}</li>`;
      }).join('');
    }
    const hb = el.querySelector('.pp-hintb');
    if (hb) hb.onclick = () => {
      if (solved) return; startClock(); const o = WORDS.find(o => !o.found && !o.h); if (!o) return;
      o.h = 1; cellEl(o.p[0]).classList.add('hint'); say(`&gt; hint: hop ${WORDS.indexOf(o) + 1} starts at the outlined letter.`, '', 4000); hops();
    };
    hops();
    if (recap) WORDS.forEach(o => found(o, true));
    return () => { clearInterval(tick); clearTimeout(msgT); timers.forEach(t => { clearTimeout(t); clearInterval(t); }); };
  },
};

// ═════════════ ping: 3 questions, 5 seconds each ═════════════
const PING = {
  name: 'ping', blurb: '5-second quiz', prompt: '<i aria-hidden="true"></i>', rulesTitle: 'how to play ping', startLabel: 'Start', backLabel: 'Back',
  rules: ['Three questions. The sweep is the clock: one turn, five seconds. No time to look it up, so go with your gut.',
    'Press 1 to 4, or click an answer.',
    'If you switch tabs mid-question, that one times out.',
    'Every answer comes with a one-line why.'],
  next: () => 'next: three new questions',
  mount(el, finish, recap) {
    const QS = pingOf(day().sl);
    let qi = 0, ok = 0, st = 'q', t0 = 0, raf = 0; const log = [];
    // A contact shows up where the sweep was when you answered
    const blip = (r, j) => { const a = (r.a ?? (40 + 120 * j)) * Math.PI / 180, d = (.5 + .14 * j) * 50;   // rings out from the middle, clear of the readout
      return `<span class="pp-blip${r.ok ? '' : ' miss'}" style="left:${(50 + Math.sin(a) * d).toFixed(1)}%;top:${(50 - Math.cos(a) * d).toFixed(1)}%"></span>`; };
    const sonar = (lg, rd, sw) => `<div class="pp-sonar"><i class="sw ${sw}"></i>${lg.map(blip).join('')}<div class="rd">${rd}</div></div>`;
    const optsHtml = Q => Q.o.map((o, i) => `<button type="button" class="pp-opt" data-i="${i}"><span class="k">${i + 1}</span>${esc(o)}</button>`).join('');
    function ask() {
      st = 'q'; const Q = QS[qi];
      el.innerHTML = `<div class="pp-pg">${sonar(log, '5.0<small>sec</small>', 'go')}<div><div class="top"><span>ping -c 3</span><span>${qi + 1} of 3</span></div><div class="pp-q">${esc(Q.q)}</div>
        <div class="pp-opts">${optsHtml(Q)}</div><div class="pp-log" aria-live="polite"></div></div></div>`;
      el.querySelectorAll('.pp-opt').forEach(b => { b.onclick = () => answer(+b.dataset.i); });
      t0 = performance.now(); raf = requestAnimationFrame(tk);
    }
    function tk(now) {
      if (st !== 'q') return; const left = Math.max(0, 5 - (now - t0) / 1000), rd = el.querySelector('.rd');
      rd.innerHTML = `${left.toFixed(1)}<small>sec</small>`; rd.classList.toggle('low', left < 2);
      if (left <= 0) return answer(-1); raf = requestAnimationFrame(tk);
    }
    function answer(i, away) {
      if (st !== 'q') return; st = 'why'; cancelAnimationFrame(raf);
      const Q = QS[qi], good = i === Q.a, secs = (performance.now() - t0) / 1000, t = secs.toFixed(1); if (good) ok++;
      const r = { i, ok: good, away: !!away, a: Math.round(Math.min(1, secs / 5) * 360) }; log.push(r);
      const son = el.querySelector('.pp-sonar'), rd = el.querySelector('.rd');
      son.querySelector('.sw').classList.add('stop'); son.insertAdjacentHTML('beforeend', blip(r, log.length - 1));
      rd.classList.toggle('low', !good); rd.innerHTML = good ? `${t}<small>reply</small>` : i < 0 ? `&mdash;<small>timeout</small>` : `&times;<small>wrong</small>`;
      el.querySelectorAll('.pp-opt').forEach((b, j) => { b.onclick = null; b.disabled = true; b.classList.add(j === Q.a ? 'right' : j === i ? 'wrong' : 'faded'); });
      const line = away ? '<span class="pp-bad">request timed out (you left the page)</span>' : i < 0 ? '<span class="pp-bad">request timed out</span>'
        : good ? `<span class="pp-ok">reply from ${esc(Q.o[Q.a])}: time=${t}s</span>` : `<span class="pp-bad">wrong host: ${esc(Q.o[i])}</span>`;
      el.querySelector('.pp-log').innerHTML = `${line}<div class="pp-why">${Q.y}</div><div class="pp-nx"><button type="button" class="pp-btn pp-nxb">${qi < 2 ? 'Next ↵' : 'Results ↵'}</button></div>`;
      const nb = el.querySelector('.pp-nxb'); nb.onclick = next; nb.focus({ preventScroll: true });
    }
    function next() { if (st !== 'why') return; qi++; if (qi < 3) ask(); else end(); }
    function stats(n, past) {
      const lines = past ? `<ol class="pp-past">${QS.map((Q, j) => { const r = past[j] || {}; return `<li><span class="${r.ok ? 'pp-ok' : 'pp-bad'}">${r.ok ? '✓' : '×'}</span> <span class="qq">${esc(Q.q)}</span><div class="pp-why">${Q.y}</div></li>`; }).join('')}</ol>` : '';
      return `<div class="pp-pg">${sonar(past || log, `${n}/3<small>received</small>`, 'idle')}<div><div class="pp-stats"><span class="pp-dim">--- ping statistics ---</span><br>3 packets transmitted, ${n} received, ${Math.round((3 - n) / 3 * 100)}% packet loss</div>${lines}<div class="pp-team" data-team="ping"></div></div></div>`;
    }
    function end() { st = 'end'; saveMine('ping', { s: ok + '/3', n: ok, log }); el.innerHTML = stats(ok); finish(ok + '/3'); record('ping'); }
    const key = e => {
      if (typing(e) || !el.isConnected) return;
      if (st === 'q' && /^[1-4]$/.test(e.key)) { e.preventDefault(); answer(+e.key - 1); }
      else if (st === 'why' && e.key === 'Enter' && !(e.target && e.target.closest && e.target.closest('.pp-nxb'))) { e.preventDefault(); next(); }
    };
    const away = () => { if (st === 'q') answer(-1, true); };
    const vis = () => { if (document.hidden) away(); };
    if (recap) { const m = day().mine.ping || {}; el.innerHTML = stats(m.n || 0, m.log || []); paintTeam(); return () => {}; }
    addEventListener('keydown', key); addEventListener('blur', away); document.addEventListener('visibilitychange', vis); ask();
    return () => { st = 'gone'; cancelAnimationFrame(raf); removeEventListener('keydown', key); removeEventListener('blur', away); document.removeEventListener('visibilitychange', vis); };
  },
};

// ═════════════ whois: guess the famous IT person (or movie), from a case file ═════════════
const WHOIS = {
  name: 'whois', blurb: 'who is it?', prompt: 'case file', rulesTitle: 'briefing', startLabel: 'Open the file', backLabel: 'Back to the file',
  rules: ['Guess the famous person in computing. Some days it\'s a movie instead.',
    'You start with one clue. Declassify another if you need it, but each one lowers the score: 3 points, then 2, then 1.',
    'Press 1 to 4, or click a name.'],
  next: () => `next: ${whoisOf(day().nx).kind === 'movie' ? 'a movie' : 'a person'}`,
  mount(el, finish, recap) {
    const P = whoisOf(day().sl), prev = day().mine.whois, fileNo = String(101 + day().sl.k).padStart(4, '0');
    let shown = 1, st = 'q', picked = -1;
    if (recap && prev) { shown = prev.shown || 3; st = 'done'; picked = prev.pick; }
    // Redaction bars are blank blocks sized roughly to the text, so the page never holds a hidden clue
    const red = n => `<span class="pp-redact" aria-label="redacted">${'x'.repeat(n)}</span>`;
    function draw(fresh) {
      const open = st !== 'q';
      el.innerHTML = `<div class="pp-wh"><div class="pp-file"><span>file no. ${fileNo}</span><span>${P.kind === 'movie' ? 'a movie' : 'a person'}</span><span>eyes only: IT team</span></div>
        <div class="pp-rec"><div><span class="k">${P.kind === 'movie' ? 'title' : 'subject'}</span><span class="sub">${open ? esc(P.o[P.a]) : red(12)}</span></div>
        ${P.c.map(([k, v], i) => `<div><span class="k">${esc(k)}</span><span>${i < shown || open ? (i === fresh ? `<span class="pp-dx">${esc(v)}<i></i></span>` : esc(v)) : red(Math.min(34, Math.max(10, v.length)))}</span></div>`).join('')}</div>
        <div class="pp-act">${st === 'q' ? (shown < 3 ? `<button type="button" class="pp-btn pp-more">Declassify the next clue</button><span class="pp-dim">worth ${4 - shown} point${4 - shown > 1 ? 's' : ''} if you get it now</span>` : '<span class="pp-dim">every clue is out · worth 1 point</span>') : ''}</div>
        <div class="pp-opts">${P.o.map((o, i) => `<button type="button" class="pp-opt${open ? (i === P.a ? ' right' : i === picked ? ' wrong' : ' faded') : ''}" data-i="${i}"${open ? ' disabled' : ''}><span class="k">${i + 1}.</span>${esc(o)}</button>`).join('')}</div>
        <div class="pp-res">${open ? result() : ''}</div>${open ? `<div class="pp-stamp${picked === P.a ? '' : ' closed'}">${picked === P.a ? 'IDENTIFIED' : 'CASE CLOSED'}</div>` : ''}</div>`;
      if (!open) { el.querySelectorAll('.pp-opt').forEach(b => { b.onclick = () => pick(+b.dataset.i); }); const m = el.querySelector('.pp-more'); if (m) m.onclick = () => { shown++; draw(shown - 1); }; }
      paintTeam();
    }
    function result() {
      const good = picked === P.a, pts = good ? 4 - shown : 0;
      return `<div class="pp-why">${good ? `<span class="pp-ok">${pts} point${pts > 1 ? 's' : ''}.</span> ` : '<span class="pp-bad">Not this time.</span> '}${P.y}</div><div class="pp-team" data-team="whois"></div>`;
    }
    function pick(i) {
      if (st !== 'q') return; st = 'done'; picked = i; const good = i === P.a, pts = good ? 4 - shown : 0, s = good ? pts + ' pts' : '✓';
      saveMine('whois', { s, pick: i, shown }); draw(); finish(s); record('whois');
    }
    const key = e => { if (typing(e) || !el.isConnected) return; if (st === 'q' && /^[1-4]$/.test(e.key)) { e.preventDefault(); pick(+e.key - 1); } };
    draw(recap ? undefined : 0);
    if (recap) return () => {};
    addEventListener('keydown', key);
    return () => { st = 'gone'; removeEventListener('keydown', key); };
  },
};

// ═════════════ the row ═════════════
const GAMES = [TR, PING, WHOIS];
function npPlayStart(mountId) {
  const host = document.getElementById(mountId || 'np-play'); if (!host || !B) return;
  host.innerHTML = `<div class="pp" id="pp"><canvas class="pp-rain" aria-hidden="true"></canvas>
    <div class="pp-bar"><span class="pp-pl">Play</span><span class="pp-items"></span><span class="pp-cur" aria-hidden="true"></span>
      <span class="pp-tools"><button type="button" class="pp-tb" data-help aria-label="How to play"${tip('How to play')}>?</button><button type="button" class="pp-tb" data-close aria-label="Close"${tip('Close (Esc)')}>×</button></span></div>
    <div class="pp-body"><div class="pp-inner"></div></div></div>`;
  const root = host.firstElementChild, items = root.querySelector('.pp-items'), body = root.querySelector('.pp-body'), inner = root.querySelector('.pp-inner'), pl = root.querySelector('.pp-pl');
  let cur = null, unmount = null, busy = false;
  const rulesHidden = n => { try { return localStorage.getItem('np-play-rules-' + n) === 'hide'; } catch { return false; } };
  function drawItems() {
    const mine = day().mine;
    items.innerHTML = GAMES.map((g, i) => `${i ? '<span class="pp-sep" aria-hidden="true">|</span>' : ''}<button type="button" class="pp-g${cur === g ? ' sel' : ''}" data-i="${i}" data-k="${g.name}"${cur === g ? ' aria-current="true"' : ''}>${g.name}<span class="pp-st${mine[g.name] ? ' ok' : ''}">${esc(mine[g.name] ? mine[g.name].s : g.blurb)}</span></button>`).join('');
    items.querySelectorAll('.pp-g').forEach(b => { b.onclick = () => open(GAMES[+b.dataset.i]); });
  }
  function setHeight(fn) {
    const from = body.offsetHeight; fn(); body.style.height = from + 'px'; const to = inner.offsetHeight;
    let t = 0; const end = () => { clearTimeout(t); body.removeEventListener('transitionend', end); if (root.classList.contains('open')) body.style.height = 'auto'; };
    if (Math.abs(to - from) < 2) { end(); return; }
    requestAnimationFrame(() => { body.style.height = to + 'px'; }); body.addEventListener('transitionend', end); t = setTimeout(end, 650);
  }
  // Opening a game: the card takes on that game's look (data-g), then the game opens below
  function open(g) {
    if (cur || busy) return; cur = g; busy = true; root.dataset.g = g.name; root.classList.add('open'); pl.innerHTML = g.prompt; drawItems(); loadTeam();
    if (root._rain) root._rain();
    setTimeout(() => { busy = false; if (cur !== g) return; setHeight(() => (day().mine[g.name] ? play(true) : rulesHidden(g.name) ? play() : rules())); }, 320);
  }
  function rules(back) {
    const g = cur; if (unmount) { unmount(); unmount = null; }
    inner.innerHTML = `<div class="pp-rules"><div class="pp-rh">${esc(g.rulesTitle)}</div><ol>${g.rules.map(r => `<li>${r}</li>`).join('')}</ol>
      <div class="pp-ra"><button type="button" class="pp-btn pri" data-go>${esc(back ? g.backLabel : g.startLabel)}</button>${back || rulesHidden(g.name) ? '' : '<button type="button" class="pp-lnk" data-hide>don\'t show this again</button>'}</div>
      <div class="pp-next">${esc(g.next())}</div></div>`;
    inner.querySelector('[data-go]').onclick = () => setHeight(() => play(!!day().mine[g.name]));
    const h = inner.querySelector('[data-hide]'); if (h) h.onclick = () => { try { localStorage.setItem('np-play-rules-' + g.name, 'hide'); } catch {} setHeight(() => play()); };
    inner.querySelector('[data-go]').focus({ preventScroll: true });
  }
  function play(recap) {
    if (unmount) unmount(); const g = cur; inner.innerHTML = '<div class="pp-gm"></div>';
    unmount = g.mount(inner.firstChild, () => { drawItems(); requestAnimationFrame(() => setHeight(() => {})); }, !!recap);
    paintTeam();
    if (recap) inner.insertAdjacentHTML('beforeend', `<div class="pp-next">done for today · ${esc(g.next())}</div>`);
  }
  function close() {
    if (!cur || busy) return; busy = true; body.style.height = body.offsetHeight + 'px';
    requestAnimationFrame(() => { body.style.height = '0px'; });
    setTimeout(() => { if (unmount) unmount(); unmount = null; inner.innerHTML = ''; cur = null; busy = false; root.classList.remove('open'); delete root.dataset.g; pl.textContent = 'Play'; drawItems(); }, 470);
  }
  root.querySelector('[data-close]').onclick = close;
  root.querySelector('[data-help]').onclick = () => { if (cur && !busy) setHeight(() => rules(true)); };
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !cur || typing(e)) return;
    const a = document.activeElement; if (a && a !== document.body && !root.contains(a)) return;
    close();
  });
  drawItems();
  rain(root);
}

// faint digital rain behind traceroute: only while traceroute is open and on screen, about 16 frames a second
function rain(root) {
  const cv = root.querySelector('.pp-rain'); if (!cv || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const x = cv.getContext('2d'), FS = 14; let cols = [], W = 0, H = 0, last = 0, on = false, raf = 0;
  const live = () => on && root.dataset.g === 'traceroute';
  function fit() {
    const w = root.clientWidth, h = root.clientHeight; if (w === W && h === H) return;
    W = cv.width = w; H = cv.height = h; cols = Array.from({ length: Math.ceil(W / FS) }, () => ({ y: Math.random() * -H, v: .6 + Math.random() * 1.1 }));
    x.fillStyle = '#030b06'; x.fillRect(0, 0, W, H);
  }
  function f(now) {
    if (!live()) { raf = 0; return; }
    if (now - last > 60) {
      last = now; fit(); x.fillStyle = 'rgba(3,11,6,.18)'; x.fillRect(0, 0, W, H); x.font = `${FS}px "JetBrains Mono",monospace`; x.fillStyle = '#39ff88';
      cols.forEach((c, i) => { x.fillText(GL[Math.floor(Math.random() * GL.length)], i * FS, c.y); c.y += FS * c.v; if (c.y > H + FS * 3) c.y = Math.random() * -80; });
    }
    raf = requestAnimationFrame(f);
  }
  root._rain = () => { if (live() && !raf) raf = requestAnimationFrame(f); };
  new IntersectionObserver(es => { on = es[0].isIntersecting; root._rain(); }).observe(root);
}

window.npPlayStart = npPlayStart;
})();
if (typeof document !== 'undefined' && document.getElementById('np-play')) window.npPlayStart();
