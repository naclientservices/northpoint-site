// Northpoint: On fire.
// 5 fast closes in a row lights a tech up. Fast = closed within 2 workdays and never reopened (both tunable in the lab).
// Logging a ticket and closing it within 5 minutes neither feeds nor breaks it.
// It stays lit while it's fed: each fast close keeps it going until the end of the next workday (holidays don't count).
// A slow close (an older or reopened ticket) counts for nothing either way, so clearing the backlog never costs a streak.
// Once lit, what puts it out is a ticket of theirs missing its Response clock (2 business hours, no reply).
// A year of real tickets at these settings: about one fire a month across the team.
const NP_FIRE = { need: 5, fastDays: 2, quickMin: 5, respMin: 120, sinceDays: 400 };
const npFireRules = (cfg = {}) => ({ need: +cfg.need || NP_FIRE.need, fastDays: +cfg.fastDays || NP_FIRE.fastDays });
const npRulesLine = cfg => { const R = npFireRules(cfg); return `A streak is fast closes in a row: within ${R.fastDays} workday${R.fastDays > 1 ? 's' : ''}, never reopened. ${R.need} in a row is on fire. Closing older tickets doesn't count for or against it. Once lit, a missed Response clock puts it out. It keeps going while it's fed, until the end of the next workday.`; };

// End of the next business day after a moment, in Settings hours
function npNextBizEnd(at) {
  const d = new Date(at); d.setHours(0, 0, 0, 0);
  for (let i = 0; i < 14; i++) { d.setDate(d.getDate() + 1); if (NP_HOURS.days.includes(d.getDay()) && !npHoliday(d)) return +new Date(d).setHours(NP_HOURS.end); }
  return +at + 2 * 864e5;
}
// The moment a span of business minutes is used up, starting from a time (15-minute steps; good enough for a clock)
function npBizAdd(from, min) {
  let t = +new Date(from), left = min;
  for (let i = 0; i < 2000 && left > 0; i++) { const n = npBizMin(t, t + 15 * 60e3, true); left -= n; t += 15 * 60e3; }
  return t;
}
const npFireNet = (t, a, b) => Math.max(0, npBizMin(a, b, true) - (t.paused || []).reduce((n, [ps, pe]) => {
  const lo = Math.max(+new Date(ps), +new Date(a)), hi = Math.min(+new Date(pe || Date.now()), +new Date(b));
  return hi > lo ? n + npBizMin(lo, hi, true) : n; }, 0));
const npFireBot = n => !n || /^(workflow|nacs support|unassigned)$/i.test(n);

// Every close and miss, in order, per tech. Pure: the lab feeds it made-up tickets.
function npFireCompute(tickets, now = Date.now(), cfg = {}) {
  const R = npFireRules(cfg), fastMin = (NP_HOURS.end - NP_HOURS.start) * 60 * R.fastDays, ev = [];
  for (const t of tickets) {
    const closer = t.closed_by || t.assignee_name;
    if (t.first_closed_at && !npFireBot(closer)) {
      const quick = t.tech_opened && +new Date(t.first_closed_at) - +new Date(t.created_at) < NP_FIRE.quickMin * 60e3;
      if (!quick) ev.push({ at: +new Date(t.first_closed_at), tech: closer, kind: !t.reopened && npFireNet(t, t.created_at, t.first_closed_at) <= fastMin ? 'fast' : 'slow', t });
    }
    // A missed Response clock on a ticket that's theirs (emailed in, not logged by a tech)
    const owner = t.assignee_name;
    if (!t.tech_opened && !t.no_reply && !npFireBot(owner) && t.status !== 'spam') {
      const answered = t.first_response_at ? +new Date(t.first_response_at) : null;
      if (npBizMin(t.created_at, answered || now, true) > NP_FIRE.respMin) ev.push({ at: npBizAdd(t.created_at, NP_FIRE.respMin), tech: owner, kind: 'miss', t });
    }
  }
  ev.sort((a, b) => a.at - b.at);
  const S = {}, mo = new Date(now); mo.setDate(1); mo.setHours(0, 0, 0, 0);
  const st = k => S[k] || (S[k] = { name: k, streak: 0, best: 0, bestAt: null, monthBest: 0, fires: 0, monthFires: 0, lit: false, litAt: null, fedAt: null, expires: null, out: null, run: [], answer: null });
  const douse = (s, at, why) => { if (s.lit) s.out = { at, why }; s.streak = 0; s.lit = false; s.litAt = null; s.run = []; };
  for (const e of ev) {
    const s = st(e.tech);
    if (s.streak && s.expires && e.at > s.expires) douse(s, s.expires, 'cooled');
    if (e.kind === 'fast') {
      s.streak++; s.run.push({ number: e.t.number, subject: e.t.subject || '' }); s.fedAt = e.at; s.expires = npNextBizEnd(e.at);
      if (s.streak > s.best) { s.best = s.streak; s.bestAt = e.at; }
      if (e.at >= +mo && s.streak > s.monthBest) s.monthBest = s.streak;
      if (s.streak === R.need) { s.lit = true; s.litAt = e.at; s.fires++; if (e.at >= +mo) s.monthFires++; }
    } else if (e.kind === 'miss' && s.lit) douse(s, e.at, `#${e.t.number} missed its Response clock`);   // the defense: only puts out a fire
  }
  for (const s of Object.values(S)) if (s.streak && s.expires && now > s.expires) douse(s, s.expires, 'cooled');
  // The next Response clock that could put a fire out: their oldest ticket nobody has answered yet
  for (const t of tickets) {
    const s = S[t.assignee_name];
    if (!s || !s.lit || t.status !== 'active' || t.first_response_at || t.tech_opened || t.no_reply) continue;
    const by = npBizAdd(t.created_at, NP_FIRE.respMin);
    if (by > now && (!s.answer || by < s.answer.by)) s.answer = { number: t.number, by };
  }
  return S;
}

let _npFireP = null;
async function npFireLoad(force) {
  if (_npFireP && !force) return _npFireP;
  return (_npFireP = (async () => {
    if (!NP_HOSTED) return { techs: {}, cfg: {} };
    await npHoursLoad();
    const sb = await npSb(), since = new Date(Date.now() - NP_FIRE.sinceDays * 864e5).toISOString();
    const cols = 'id,number,subject,customer_email,status,assignee_name,closed_by,created_at,first_response_at,first_closed_at,reopened,tech_opened,paused';
    const rows = [];
    for (let i = 0; i < 10; i++) {
      const { data, error } = await sb.from('tickets').select(cols).eq('mailbox_id', 1).gte('created_at', since).neq('status', 'spam').order('id').range(i * 1000, i * 1000 + 999);
      if (error || !data) break; rows.push(...data); if (data.length < 1000) break;
    }
    const nr = await npNoReplyLoad(); rows.forEach(t => { if (npNoReply(t, nr)) t.no_reply = true; });
    const cfg = (await npStoreGet('fire')) || {};
    return { techs: npFireCompute(rows, Date.now(), cfg), cfg, rows };
  })());
}

// "He's on FIRE!!!" (loud, for the big moment) or "He's on fire." (the hover). Pronouns are set per tech in the lab; until then it's their first name.
function npFireLine(name, cfg = {}, quiet) {
  const p = ((cfg.pronouns || {})[name] || '').toLowerCase();
  return (p === 'he' ? "He's" : p === 'she' ? "She's" : p === 'they' ? "They're" : `${String(name).split(' ')[0]} is`) + (quiet ? ' on fire.' : ' on FIRE!!!');
}
const NP_FLAME = '<svg class="np-flame" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 3.2-1.6 4.6-1.6 7.4 0 1.3.8 2.3 2 2.3 1.6 0 2.3-1.4 2-3.4 2.7 1.8 4.2 4.6 4.2 7.4A6.6 6.6 0 0 1 12 22a6.6 6.6 0 0 1-6.6-6.3c0-2.6 1.2-4.3 2.4-5.6.2 1.5.9 2.4 1.8 2.6C9 9.2 9.6 4.6 12 2z"/></svg>';
// Hover on the meter: the announcer line (hidden at a glance), what got closed, then what keeps it going
function npFireTip(s, cfg) {
  const R = npFireRules(cfg), run = (s.run || []).slice().reverse(), top = run.slice(0, 5);
  const head = s.lit ? [npFireLine(s.name, cfg, true), `${s.streak} fast closes in a row`, ''] : ['Heating up', `${s.streak} of ${R.need} fast closes in a row`, ''];
  const when = ms => { const d = new Date(ms), day = d.toDateString() === new Date().toDateString() ? 'today' : d.toLocaleDateString('en-US', { weekday: 'short' }); return `${day} ${d.toLocaleTimeString('en-US', { hour: 'numeric', ...(d.getMinutes() ? { minute: '2-digit' } : {}) })}`; };
  const cut = x => x.length > 34 ? x.slice(0, 33).trim() + '…' : x;
  if (!s.lit) return [...head, ...(top.length ? ['Closed in this streak', ...top.map(t => `#${t.number} ${cut(t.subject)}`), ''] : []),
    'Keep it going', `${R.need - s.streak} more${s.expires ? ` by ${when(s.expires)}` : ''}, each under ${R.fastDays} workday${R.fastDays > 1 ? 's' : ''} old, lights it.`, "Older tickets don't count for or against."].join('\n');
  return [...head, ...(top.length ? ['Closed in this streak', ...top.map(t => `#${t.number} ${cut(t.subject)}`), ...(run.length > 5 ? [`+ ${run.length - 5} more`] : []), ''] : []),
    'Keep it lit', `Close another${s.expires ? ` by ${when(s.expires)}` : ''}, one under ${R.fastDays} workday${R.fastDays > 1 ? 's' : ''} old.`,
    ...(s.answer ? [`Reply to #${s.answer.number} by ${when(s.answer.by)}.`] : []), "Older tickets don't count for or against."].join('\n');
}
// The meter: pips that fill toward the goal, then a flame once lit. No words at a glance; the hover says it.
// track: your own meter. It remembers the last streak you saw, so a new pip pops and lighting up ignites, once each.
function npFireMeter(s, cfg = {}, opts = {}) {
  if (!s || !s.streak) return '';
  const R = npFireRules(cfg), key = `np-heat-${s.name}`;
  let prev = null; if (opts.track) { try { prev = JSON.parse(localStorage.getItem(key) || 'null'); localStorage.setItem(key, JSON.stringify({ n: s.streak, lit: s.litAt || null })); } catch {} }
  const cls = `np-heat${s.lit ? ' lit' : ''}${opts.big ? ' big' : ''}`, tip = npTipAttr(npFireTip(s, cfg));
  if (s.lit) {
    const ignite = opts.track && prev && prev.lit !== (s.litAt || null) && (prev.n || 0) < s.streak;
    const sparks = ignite ? `<span class="np-heat-sparks" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i style="--a:${(i * 360 / 14 + Math.random() * 14).toFixed(0)}deg;--r:${(26 + Math.random() * 26).toFixed(0)}px;--d:${(Math.random() * 120).toFixed(0)}ms"></i>`).join('')}</span>` : '';
    return `<span class="${cls}${ignite ? ' ignite' : ''}" tabindex="0" role="img" aria-label="${npEsc(npFireLine(s.name, cfg, true))} ${s.streak} in a row" ${tip}>${sparks}<span class="np-heat-f">${NP_FLAME}</span><small>${s.streak}</small></span>`;
  }
  const fresh = opts.track && prev && !prev.lit && prev.n < s.streak ? s.streak : 0;
  const pips = Array.from({ length: R.need }, (_, i) => `<i class="${i < s.streak ? 'on' : ''}${i + 1 === fresh ? ' pop' : ''}" style="--i:${i}"></i>`).join('');
  return `<span class="${cls}" tabindex="0" role="img" aria-label="Heating up, ${s.streak} of ${R.need}" style="--n:${R.need}" ${tip}><span class="np-heat-p">${pips}</span></span>`;
}
// Badge for others (Overview cards, high scores): only once lit
function npFireBadge(s, cfg, opts = {}) {
  if (!s || !s.lit) return '';
  return npFireMeter(s, cfg, opts);
}
// The big moment: full screen, once per lighting per viewer (the lab can force it)
function npFireBurst(s, cfg = {}, force) {
  if (!s || (!s.lit && !force)) return;
  const name = s.name, streak = s.streak || npFireRules(cfg).need, key = `np-fire-seen-${name}`;
  if (!force) { try { if (localStorage.getItem(key) === String(s.litAt)) return; } catch {} }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches && !force) return;
  const el = document.createElement('div'); el.className = 'np-fireburst'; el.setAttribute('role', 'status');
  const embers = Array.from({ length: 34 }, (_, i) => `<i style="--x:${(Math.random() * 100).toFixed(1)}%;--s:${(6 + Math.random() * 14).toFixed(0)}px;--d:${(Math.random() * 900).toFixed(0)}ms;--t:${(1300 + Math.random() * 1200).toFixed(0)}ms;--h:${Math.round(10 + Math.random() * 35)}"></i>`).join('');
  el.innerHTML = `<div class="np-fb-embers">${embers}</div><div class="np-fb-line"><span>${npEsc(npFireLine(name, cfg))}</span><small>${streak} fast closes in a row</small></div>`;
  document.body.appendChild(el);
  el.onclick = () => el.remove();
  setTimeout(() => el.classList.add('out'), 3000); setTimeout(() => el.remove(), 3600);
  if (!force) try { localStorage.setItem(key, String(s.litAt)); } catch {}
}
