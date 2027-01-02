// Offboarding rules, one copy for the Offboarding page and the ticket drawer: who's in Google, who a ticket names,
// what each person's checklist starts as, and undoing a check or giving someone else the credit.
const NPO = (() => {
const gw = { people: new Map(), former: new Map(), sus: new Map(), alias: new Map() };
let gwAt = null;
const gwReady = () => gw.people.size > 0;
const day = iso => iso ? new Date(String(iso).length === 10 ? iso + 'T12:00' : iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
// d = the directory dataset (Google Workspace, from tools/pull_directory.py)
function set(d) { const m = (k, v) => { gw[k].clear(); (v || []).forEach(p => gw[k].set(p.e, p)); }; d = d || {};
  m('people', d.people); m('former', d.former); m('sus', d.suspended); m('alias', d.aliases); gwAt = d.at || null; }
const gwOf = e => { e = String(e || '').trim().toLowerCase(); return gw.people.has(e) ? ['active', gw.people.get(e)] : gw.former.has(e) ? ['former', gw.former.get(e)] : gw.sus.has(e) ? ['suspended', gw.sus.get(e)] : gw.alias.has(e) ? ['alias', gw.alias.get(e)] : ['none', null]; };
const GW_TIP = { active: 'Active in Google', former: 'Moved to ~Former employees, but still active in Google. Suspend it.', suspended: 'Already suspended in Google', alias: 'Now an alias on someone else\'s account', get none() { return `Not in the Google list${gwAt ? ' from ' + day(gwAt) : ''}. Check the spelling, or the account is newer than the list.`; } };
const gwUrl = e => { const [st, q] = gwOf(e), p = st === 'alias' ? (gw.people.get(q.to) || gw.former.get(q.to) || gw.sus.get(q.to)) : q; return p && p.i ? `https://admin.google.com/ac/users/${encodeURIComponent(p.i)}` : 'https://admin.google.com/ac/users'; };
const gwSay = e => { const [st, q] = gwOf(e); return st === 'alias' ? `Now an alias on ${q.n || q.to}'s account. Remove it if they shouldn't get this mail.` : GW_TIP[st]; };
// The ticket's spelling can be off (ammmurphy): match on first and last name instead
const gwByName = n => { const w = String(n || '').toLowerCase().split(/\s+/).filter(Boolean); if (w.length < 2) return null;
  const hit = [...gw.people.values(), ...gw.former.values(), ...gw.sus.values()].filter(p => { const x = String(p.n || '').toLowerCase().split(/\s+/); return x[0] === w[0] && x[x.length - 1] === w[w.length - 1]; });
  return hit.length === 1 ? hit[0] : null; };
// "Barton, ClaraTerrace View Care Center" -> "Clara Barton". The facility is glued on, so the first name ends where the casing breaks:
// "ClaraTerrace", "H. Fireside", "A.Linda", "BVilla". Middle initials and Sr./Jr. drop out.
function hrName(s) {
  const i = s.indexOf(','); if (i < 1) return '';
  const last = s.slice(0, i).replace(/\s+(Sr|Jr|II|III)\.?$/i, '').trim(), f = s.slice(i + 1).trim();
  let cut = f.length;
  for (let k = 1; k < f.length; k++) {
    const a = f[k - 1], b = f[k], c = f[k + 1] || '';
    if (/[a-z]/.test(a) && /[A-Z]/.test(b)) { cut = k; break; }                                   // ClaraTerrace
    if (a === '.' && /[A-Z]/.test(f[k - 2] || '') && /[\sA-Z]/.test(b)) { cut = k; break; }           // H. Fireside, A.Linda
    if (/[A-Z]/.test(a) && /[A-Z]/.test(b) && /[a-z]/.test(c) && (k === 1 || f[k - 2] === ' ')) { cut = k; break; }   // BVilla
  }
  const words = f.slice(0, cut).trim().split(/\s+/).filter(w => w.replace(/\./g, '').length > 1);
  const cap = w => w.toLowerCase().replace(/(^|[\s'’-])([a-z])/g, (m, p, c) => p + c.toUpperCase());
  return words.length ? cap(words.join(' ') + ' ' + last) : '';
}
// Same person in Google: first and last name; if more than one account, the one not suspended
const hrHit = n => { const w = n.toLowerCase().split(/\s+/), l = w[w.length - 1];
  const all = [['active', gw.people], ['former', gw.former], ['suspended', gw.sus]].flatMap(([st, m]) => [...m.values()].map(p => [st, p]))
    .filter(([, p]) => { const x = String(p.n || '').toLowerCase().split(/\s+/); return x[0] === w[0] && x[x.length - 1] === l; });
  if (all.length === 1) return all[0][1];
  const live = all.filter(([st]) => st !== 'suspended'); return live.length === 1 ? live[0][1] : null; };
// Who a ticket says is leaving: every email in their messages, names written out in full, or HR's weekly report (hr: true)
function find(t, facs) {
    const asked = t ? (t.threads || []).filter(h => h.type === 'customer' && h.by_type === 'customer' && h.body).sort((a, b) => new Date(a.at) - new Date(b.at)) : [];
    let hrReport = false;
    const out = new Map(), skip = new Set([String(t && t.customer_email || '').toLowerCase()]);
    for (const h of asked) {
      const body = String(h.body);
      // HR's weekly termination report: "054100001Barton, ClaraTerrace View Care Center12/22/2026", one person a line. Read those and nothing else (the footer email is HR's).
      const roster = body.split(/\n/).map(l => l.match(/^\s*\d{6,}\s*([^,\d]+,[^\d]+?)\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/)).filter(Boolean);
      const facOfLine = txt => { const w = String(txt).toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(x => x.length > 2).slice(0, 2); if (!w.length) return '';
        const f = facs.find(f => { const n = String(f.name).toLowerCase(); return w.every(x => n.includes(x)); }); return f ? String(f.id) : ''; };
      if (roster.length) { hrReport = true;
        for (const r of roster) { const nm = hrName(r[1]); if (!nm) continue;
          const p = hrHit(nm), key = p ? p.e : 'name:' + nm.toLowerCase(), day = `${r[4]}-${r[2].padStart(2, '0')}-${r[3].padStart(2, '0')}`;
          const fc = facOfLine(r[1].slice(r[1].indexOf(',') + 1));
          if (!out.has(key)) out.set(key, p ? { name: p.n, email: p.e, st: gwOf(p.e)[0], day, fac: fc } : { name: nm, email: '', st: 'none', day, fac: fc }); }
        continue;
      }
      for (const line of body.split(/\n/)) for (const m of line.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)) {
        const e = m[0].toLowerCase(); if (skip.has(e) || out.has(e) || /^(it|it_alerts|it_logs|security|support|no-?reply)@/.test(e)) continue;
        const before = line.slice(0, m.index).replace(/[<(:,|–—-]+\s*$/, '').trim();
        const guess = /^[A-Za-z][A-Za-z.'’-]*( [A-Za-z][A-Za-z.'’-]*){0,3}$/.test(before) ? before : '';
        let [st, p] = gwOf(e), said = '';
        // Not found as written: a renamed suspended account (rcamaing_sus2024@), or the same person by name
        if (st === 'none') { const [lp, dom] = e.split('@'), ren = [...gw.sus.values()].find(x => x.e.endsWith('@' + dom) && x.e.startsWith(lp + '_sus')) || gwByName(guess);
          if (ren && !out.has(ren.e)) { said = e; p = ren; st = gwOf(ren.e)[0]; } }
        out.set(p && said ? p.e : e, { name: (st !== 'alias' && p && p.n) || guess, email: p && said ? p.e : e, st, said });
      }
      // Names written out in full: active, moved to ~Former, or already suspended
      const low = ' ' + body.toLowerCase().replace(/[^a-z0-9@.'’ -]+/g, ' ').replace(/\s+/g, ' ') + ' ', me2 = String(t.customer_name || '').toLowerCase();
      for (const [st, m] of [['active', gw.people], ['former', gw.former], ['suspended', gw.sus]]) for (const d of m.values()) {
        const n = String(d.n || '').toLowerCase(); if (n.includes(' ') && n.length > 5 && !skip.has(d.e) && !out.has(d.e) && low.includes(' ' + n + ' ') && n !== me2) out.set(d.e, { name: d.n, email: d.e, st }); }
      // A list of names ("Mandy Robbins, Leanne Ostern, Richard Halaka"): once one is a known person, the others are people too, even with no Google account
      for (const m of body.matchAll(/(?:[A-Z][a-z'’-]+ [A-Z][A-Za-z'’-]+(?:,\s*(?:and\s+)?|\s+and\s+|\s*&\s*)){1,}[A-Z][a-z'’-]+ [A-Z][A-Za-z'’-]+/g)) {
        const names = m[0].split(/,\s*(?:and\s+)?|\s+and\s+|\s*&\s*/).map(x => x.trim()).filter(Boolean), known = new Set([...out.values()].map(x => String(x.name).toLowerCase()));
        if (!names.some(x => known.has(x.toLowerCase()))) continue;
        for (const x of names) if (!known.has(x.toLowerCase()) && x.toLowerCase() !== me2) out.set('name:' + x.toLowerCase(), { name: x, email: '', st: 'none' });
      }
    }
    return { found: [...out.values()].slice(0, 60), hr: hrReport };
}
// Outside business hours, "we're on it" waits for the start of the next workday
const inHours = (d = new Date()) => NP_HOURS.days.includes(d.getDay()) && d.getHours() >= NP_HOURS.start && d.getHours() < NP_HOURS.end;
const openAt = (from = new Date()) => { if (inHours(from)) return null; const d = new Date(from); d.setHours(NP_HOURS.start, 0, 0, 0); if (d <= from) d.setDate(d.getDate() + 1);
  while (!NP_HOURS.days.includes(d.getDay())) d.setDate(d.getDate() + 1); return d; };
const atTxt = d => !d ? 'now' : (d.toDateString() === new Date(Date.now() + 864e5).toDateString() ? 'tomorrow' : d.toDateString() === new Date().toDateString() ? 'today' : d.toLocaleDateString('en-US', { weekday: 'long' })) + ' at ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
// Nothing to do in Google (no account, or already suspended): that check comes ticked, so each person needs only what's left
function checksFor(p, checks, who) {
  const now = new Date().toISOString(), skip = !p.email ? (gwReady() ? 'not needed, no account' : '') : gwOf(p.email)[0] === 'suspended' ? 'not needed, already suspended' : '';
  return checks.map(c => ({ key: c.key, label: c.label, verb: c.key === 'gw' && skip ? skip : c.verb || 'removed', done_at: c.key === 'gw' && skip ? now : null, done_by: c.key === 'gw' && skip ? who.email : null, done_name: c.key === 'gw' && skip ? 'Northpoint' : null }));
}
// A check that's already done: keep it, undo it, or say who really did it (yours only; the owner can fix any). Changes c; false = leave it.
// Who clicked stays on record (done_by, marked_name) and the ticket gets a note, so credit can't be moved quietly.
async function change(sb, r, c, who) {
  const mine = String(c.done_by || '').toLowerCase() === String(who.email).toLowerCase() || npCan(NP_OWNER);
  const a = await npAsk({ title: c.label, text: `${c.marked_name ? `Done by ${c.done_name}, marked by ${c.marked_name}` : `Marked ${c.verb || 'removed'} by ${c.done_name || c.done_by}`}, ${day(c.done_at)}.`, buttons: [['', 'Keep it'], ...(mine ? [['who', 'Someone else did it']] : []), ['go', 'Undo', 1]] });
  if (a.pick === 'go') { Object.assign(c, { done_at: null, done_by: null, done_name: null, marked_by: null, marked_name: null }); return true; }
  if (a.pick !== 'who') return false;
  const w = await npAsk({ title: 'Who did it?', text: 'Their name goes on the step and the receipt. You stay on record as the one who marked it, and the ticket gets a note.', input: 'Name, like Francis Ferma', buttons: [['', 'Cancel'], ['go', 'Give them credit', 1]] });
  if (w.pick !== 'go' || !w.value) return false;
  Object.assign(c, { done_name: w.value.slice(0, 80), marked_by: who.email, marked_name: who.name });
  if (r.ticket_id) sb.from('ticket_actions').insert({ ticket_id: r.ticket_id, kind: 'note', body: `${r.kind === 'on' ? 'Onboarding' : 'Offboarding'} for ${r.name}: ${c.label} was done by ${w.value.slice(0, 80)} (marked by ${who.name}).` }).then(() => {});
  return true;
}
return { gw, gwReady, gwOf, GW_TIP, gwUrl, gwSay, gwByName, hrName, hrHit, set, find, checksFor, change, day, openAt, atTxt };
})();
