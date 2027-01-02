// Tech cards: click a teammate (top bar or On deck) and their comic card flips up. Good things only: no rankings, times or open counts.
// Counts are what Northpoint holds. A stat at zero is left off.
const NP_MOVE = { pw: 'Password resets', off: 'Offboarding', on: 'Onboarding', people: 'Onboarding & offboarding', ws: 'Google Workspace', ad: 'Windows & AD', pcc: 'PCC', apps: 'Business apps', dev: 'Devices & printers', net: 'Network', ph: 'Phones & fax', buy: 'Ordering', legal: 'Legal & records', it: 'Internal IT' };
const NP_CARD_MIN = 5;   // sorted closes before a signature move counts
const NP_NOT_PRAISE = /^(florence nightingale|charl(ie|es) babbage|clara barton|mary seacole)$/i;   // our test accounts
const npCardLib = () => typeof npFireLoad === 'function' ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/assets/fire.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
// Pure: closed tickets, their fire record and the facility list in, card facts out
function npCardFacts(p, closed, fire, facs, staff, opt = {}) {
  const n = {}; closed.forEach(t => { if (NP_MOVE[t.work_in]) n[t.work_in] = (n[t.work_in] || 0) + 1; });
  const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0], day = (NP_HOURS.end - NP_HOURS.start) * 60;
  const real = t => t.rating && !NP_NOT_PRAISE.test(t.customer_name || '') && !npOnTeam(t.customer_name, staff);   // a customer, not one of us testing
  // Same rule as the Tickets page: 3 stars on Response and Resolution, never reopened, and the customer reacted
  const trophies = closed.filter(t => real(t) && !t.reopened && t.first_closed_at
    && (t.tech_opened || (opt.noReply && opt.noReply(t)) || (t.first_response_at && npFireNet(t, t.created_at, t.first_response_at) <= 30))
    && npFireNet(t, t.created_at, t.first_closed_at) <= (opt.found && opt.found[t.id] ? 5 : 1) * day).length;
  const covers = p.id ? facs.filter(f => f.assigned_it === p.id).length : 0;
  const words = t => (t.rating_tags || []).length ? 1 : 0;   // newest one with words first
  const said = closed.filter(t => real(t) && t.rating >= 4).sort((a, b) => words(b) - words(a) || new Date(b.closed_at) - new Date(a.closed_at))[0];
  return { move: top && top[1] >= NP_CARD_MIN ? NP_MOVE[top[0]] : '', lit: !!(fire && fire.lit),
    stats: [[closed.length, 'closed'], [fire ? fire.best : 0, 'streak'], [trophies, trophies === 1 ? 'trophy' : 'trophies'], [covers, covers === 1 ? 'facility' : 'facilities']].filter(x => x[0] > 0),
    said: said ? { face: said.rating_face || '', tags: said.rating_tags || [], by: String(said.customer_name || '').split(' ')[0] } : null };
}
async function npCardLoad(name) {
  await npCardLib(); await npHoursLoad();
  const [staff, facs, fire, found, nr] = await Promise.all([npPeople(), npData('facilities').catch(() => []), npFireLoad(), npFoundLoad().catch(() => ({})), npNoReplyLoad()]);
  const p = npOnTeam(name, staff) || { name, title: '' }, sb = await npSb();
  // The helpdesk may spell a first name differently (Rogi, Rogich): match on last name, then check
  const closed = [];
  for (let i = 0; i < 5; i++) { const { data, error } = await sb.from('tickets').select('id,number,subject,customer_name,customer_email,assignee_name,work_in,rating,rating_face,rating_tags,reopened,tech_opened,paused,created_at,first_response_at,first_closed_at,closed_at')
    .eq('status', 'closed').ilike('assignee_name', '%' + p.name.split(' ').pop()).order('id').range(i * 1000, i * 1000 + 999);
    if (error) throw error; closed.push(...data); if (data.length < 1000) break; }
  const mineT = closed.filter(t => npSameTech(t.assignee_name, p.name)), f = Object.values(fire.techs).find(s => npSameTech(s.name, p.name));
  return { p, ...npCardFacts(p, mineT, f, facs, staff, { found, noReply: t => npNoReply(t, nr) }) };
}
let npCardOpen = false;
async function npCard(name) {
  if (npCardOpen) return; npCardOpen = true;
  const back = document.activeElement, el = document.createElement('div'); el.className = 'np-ask tc-bg';
  const close = () => { npCardOpen = false; el.remove(); if (back && back.focus) back.focus(); };
  el.innerHTML = '<div class="tc-wait" role="dialog" aria-modal="true" aria-label="Loading card" tabindex="-1"></div>';
  el.onclick = e => { if (e.target === el || e.target.closest('.tc-x')) close(); };
  el.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') close(); };
  document.body.appendChild(el); el.firstChild.focus();
  try { const d = await npCardLoad(name); if (npCardOpen && el.isConnected) npCardDraw(el, d); }
  catch (e) { console.warn('card: ' + e.message); if (el.isConnected) el.innerHTML = '<div class="np-ask-box" role="dialog" aria-modal="true"><p class="note" style="margin:0 0 14px">Couldn\'t load that card.</p><button type="button" class="pol-btn tc-x">Close</button></div>'; }
}
function npCardDraw(el, d) {
  const { p } = d, [first, ...rest] = p.name.split(' '), on = npHereFind(p.name), ph = d.photo !== undefined ? d.photo : (typeof npPhotoOf === 'function' ? npPhotoOf(p.name) : ''), cid = 'tc-clip' + (npCardDraw.n = (npCardDraw.n || 0) + 1), rays = Array.from({ length: 12 }, (_, i) => `<path d="M100 92 L${(100 + 220 * Math.cos((i * 30 - 6) * Math.PI / 180)).toFixed(1)} ${(92 + 220 * Math.sin((i * 30 - 6) * Math.PI / 180)).toFixed(1)} L${(100 + 220 * Math.cos((i * 30 + 6) * Math.PI / 180)).toFixed(1)} ${(92 + 220 * Math.sin((i * 30 + 6) * Math.PI / 180)).toFixed(1)}Z"/>`).join('');
  el.innerHTML = `<article class="tc${d.lit ? ' lit' : ''}" style="--c:${npPersonColor(p)}" role="dialog" aria-modal="true" aria-labelledby="tc-n" tabindex="-1">
    <button type="button" class="tc-x" aria-label="Close">×</button>
    <div class="tc-art" aria-hidden="true">
      <svg viewBox="0 0 200 184" preserveAspectRatio="xMidYMid slice"><g class="tc-rays">${rays}</g></svg><i class="tc-dots"></i>
      <svg class="tc-em" viewBox="0 0 120 128"><path class="tc-em-s" d="M66 10 L116 24 V66 C116 96 94 114 66 126 C38 114 16 96 16 66 V24Z"/><path class="tc-em-o" d="M60 4 L110 18 V60 C110 90 88 108 60 120 C32 108 10 90 10 60 V18Z"/><path class="tc-em-i" d="M60 15 L100 26 V60 C100 84 83 99 60 109 C37 99 20 84 20 60 V26Z"/>${ph ? `<defs><clipPath id="${cid}"><path d="M60 15 L100 26 V60 C100 84 83 99 60 109 C37 99 20 84 20 60 V26Z"/></clipPath></defs><image href="${ph}" x="13" y="15" width="94" height="94" preserveAspectRatio="xMidYMid slice" clip-path="url(#${cid})"/><path class="tc-em-l" d="M60 15 L100 26 V60 C100 84 83 99 60 109 C37 99 20 84 20 60 V26Z"/>` : `<text x="60" y="81" text-anchor="middle">${npEsc(first[0] || '')}</text>`}</svg>
      <span class="tc-tag">IT</span>${d.lit ? `<span class="tc-fire">${NP_FLAME}</span>` : ''}
    </div>
    <div class="tc-b">
      <h2 id="tc-n">${npEsc(first)} <span>${npEsc(rest.join(' '))}</span></h2>
      <p class="tc-t">${npEsc(p.title || '')}${on ? `<span class="tc-on"><i></i>${npEsc(npHereWhere(on))}</span>` : ''}</p>
      ${d.move ? `<div class="tc-m"><small>Signature move</small><b>${npEsc(d.move)}</b></div>` : ''}
      ${d.stats.length ? `<dl class="tc-s">${d.stats.map(([v, l]) => `<div><dd>${v}</dd><dt>${npEsc(l)}</dt></div>`).join('')}</dl>` : ''}
      ${d.said ? `<blockquote class="tc-q"><span>${npEsc(d.said.face)}</span><p>${npEsc(d.said.tags.length ? d.said.tags.slice(0, 3).join('. ') + '.' : 'Happy with the help.')}<cite>${npEsc(d.said.by)}</cite></p></blockquote>` : ''}
    </div></article>`;
  const c = el.querySelector('.tc'); c.focus({ preventScroll: true });
  if (matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) {
    c.onpointermove = e => { const r = c.getBoundingClientRect(); c.style.setProperty('--rx', ((.5 - (e.clientY - r.top) / r.height) * 7).toFixed(1) + 'deg'); c.style.setProperty('--ry', (((e.clientX - r.left) / r.width - .5) * 9).toFixed(1) + 'deg'); };
    c.onpointerleave = () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); };
  }
}
