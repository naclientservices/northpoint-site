// Every email Northpoint writes, in one place. The relay sends these; Settings > Emails shows them from this same file
// (tools/build_pages.py copies it to assets/emails.js), so what you see there is what goes out.
// Pure functions: plain values in, text or HTML out. No keys, no names, nothing from the server: this file is public.

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const html = s => esc(s).replace(/\r?\n/g, '<br>');
const laDay = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });   // YYYY-MM-DD
// Days off: New Year's, Memorial Day, July 4, Labor Day, Thanksgiving, Christmas. One that lands on a weekend is taken the
// Friday before or the Monday after. Check-ins, their closing dates and auto-close skip these; ticket clocks and stars don't.
const FIXED_OFF = ['01-01', '07-04', '12-25'];
function isWorkday(d) {   // d: a Date at noon UTC on the day asked about
  const w = d.getUTCDay(), m = d.getUTCMonth() + 1, day = d.getUTCDate();
  const md = shift => new Date(+d + shift * 864e5).toISOString().slice(5, 10);
  if (!w || w === 6) return false;
  if (FIXED_OFF.includes(md(0)) || (w === 5 && FIXED_OFF.includes(md(1))) || (w === 1 && FIXED_OFF.includes(md(-1)))) return false;
  return !((w === 1 && ((m === 5 && day > 24) || (m === 9 && day < 8))) || (w === 4 && m === 11 && day > 21 && day < 29));
}
const workToday = () => isWorkday(new Date(laDay(Date.now()) + 'T12:00:00Z'));
function workdaysAhead(n) {
  const d = new Date(laDay(Date.now()) + 'T12:00:00Z');
  while (n > 0) { d.setUTCDate(d.getUTCDate() + 1); if (isWorkday(d)) n--; }
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

const FEEDBACK_MARK = 'is closed.';
const MAIL_FACES = [[5, '🤩', 'Great'], [4, '🙂', 'Good'], [2, '😞', 'Not good']];
const MYTICKETS = 'https://northpoint.nacsi.co/my-tickets/';

// ── Check-in on a Pending ticket ──
const FOLLOW_MARK = 'Checking in on this ticket. Is it still an issue?';
const checkin = (first, closeDays = 2) => `Hi ${first || 'there'},\n\n${FOLLOW_MARK}\n\nReply to this email if you still need help and we'll keep working on it. If we don't hear back by ${workdaysAhead(closeDays)}, we'll close the ticket. You can reopen it anytime by replying.`;

// ── Ticket closed ──
// Hidden mode close email: the old FreeScout close email (workflow 33) wording, restyled to match the auto-reply.
// No faces, no Northpoint links; the button goes to the FreeScout portal like it always did.
const CLOSED_MARK = 'has been successfully resolved and closed';
const FS_PORTAL = 'http://freescout.nahc.com/help/1538584704/tickets';
function closedCard(t, first) {
  const F = 'font-family:Helvetica,Arial,sans-serif', P = `${F};font-size:15px;line-height:1.6;color:#374151`;
  return `<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e5e7eb">`
    + `<tr><td style="padding:28px 36px 0 36px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>`
    + `<td style="vertical-align:middle"><img src="https://naclientservices.github.io/brand-assets/email/nacsi-logo-192w.png" width="36" height="36" alt="NACS" style="display:block;border:0"></td>`
    + `<td style="vertical-align:middle;padding-left:12px;${F};font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#6b7280">NACS IT</td></tr></table></td></tr>`
    + `<tr><td style="padding:28px 36px 0 36px"><span style="display:inline-block;background:#ecfdf5;color:#047857;${F};font-size:12px;font-weight:bold;letter-spacing:.06em;text-transform:uppercase;padding:5px 10px;border-radius:999px">&#10003;&nbsp; Resolved and closed</span></td></tr>`
    + `<tr><td style="padding:16px 36px 0 36px;${P}">${html(first && first !== 'there' ? `Dear ${first},` : 'Hello,')}</td></tr>`
    + `<tr><td style="padding:10px 36px 0 36px;${P}">Your support ticket ${CLOSED_MARK}.</td></tr>`
    + `<tr><td style="padding:22px 36px 0 36px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f8fafc;border-left:3px solid #10b981;border-radius:6px"><tr><td style="padding:14px 18px;${F}">`
    + `<div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#6b7280">Ticket #${t.number}</div>`
    + (t.subject ? `<div style="font-size:15px;line-height:1.5;color:#111827;padding-top:4px">${html(String(t.subject).slice(0, 120))}</div>` : '')
    + `</td></tr></table></td></tr>`
    + `<tr><td style="padding:22px 36px 0 36px;${P}">If you have any further questions or need additional assistance, please feel free to reply to this email, or visit our IT Helpdesk Portal to view and manage this or any previous ticket.</td></tr>`
    + `<tr><td style="padding:24px 36px 0 36px"><a href="${FS_PORTAL}" style="display:inline-block;background:#1f4e8c;color:#ffffff;${F};font-size:14px;font-weight:bold;text-decoration:none;padding:12px 22px;border-radius:8px">IT Helpdesk Portal</a></td></tr>`
    + `<tr><td style="padding:26px 36px 30px 36px;${P};border-bottom:1px solid #f0f0f0">Thank you for reaching out to us!<br><br>Best regards,<br><span style="color:#111827">The NACSI IT Team</span></td></tr>`
    + `<tr><td style="padding:18px 36px 24px 36px;${F};font-size:12px;color:#9ca3af">NACSI IT Helpdesk &middot; Ticket #${t.number}</td></tr>`
    + `</table>`;
}

// Satisfaction survey (the reaction email).
// One self-contained card: header, question, faces, what to do if it isn't fixed. The NorthpointMail FreeScout module
// drops the signature and old messages for this email (it spots the ?rate= links). Tables + inline styles for mail clients.
function surveyCard(t, first, tech) {
  const F = 'font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif', SERIF = "font-family:'DM Serif Display',Georgia,'Times New Roman',serif";
  const faces = MAIL_FACES.map(([n, e, l]) => `<td style="padding:0 5px" width="33%"><a href="${MYTICKETS}?rate=${t.number}&amp;face=${n}" style="display:block;text-decoration:none;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:14px 0 12px;text-align:center"><span style="font-size:32px;line-height:38px">${e}</span><br><span style="${F};font-size:13px;color:#475569">${l}</span></a></td>`).join('');
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:480px;border:1px solid #e2e8f0;border-radius:16px;border-collapse:separate;overflow:hidden">`
    + `<tr><td style="background:#0b1324;padding:16px 24px;border-radius:16px 16px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>`
    + `<td style="padding-right:10px;vertical-align:middle"><img src="https://northpoint.nacsi.co/assets/nacs-mark-white.png" width="22" height="22" alt="" style="display:block;border:0"></td>`
    + `<td style="vertical-align:middle;${F};font-size:12px;font-weight:600;letter-spacing:3px;color:#ffffff">IT HELP</td></tr></table></td></tr>`
    + `<tr><td style="background:#ffffff;padding:26px 24px 8px">`
    + `<div style="${F};font-size:15px;line-height:22px;color:#475569">${html(`Hi ${first}, your ticket #${t.number} ${FEEDBACK_MARK}`)}</div>`
    + `<div style="${SERIF};font-size:28px;line-height:34px;color:#0f172a;margin:6px 0 4px">${html(`How did ${tech || 'it'} ${tech ? 'do' : 'go'}?`)}</div>`
    + (t.subject ? `<div style="${F};font-size:13px;line-height:20px;color:#94a3b8;margin-bottom:20px">${html(String(t.subject).slice(0, 90))}</div>` : '<div style="height:20px"></div>')
    + `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 -5px"><tr>${faces}</tr></table>`
    + `</td></tr>`
    + `<tr><td style="background:#ffffff;padding:18px 24px 24px"><div style="border-top:1px solid #eef2f7;padding-top:16px;${F};font-size:13px;line-height:20px;color:#64748b">`
    + `${html("Not fixed? Reply to this email and we'll pick it back up.")}<br>`
    + `<a href="${MYTICKETS}" style="color:#2563eb;text-decoration:none;font-weight:600">See your tickets &rarr;</a></div></td></tr>`
    + `<tr><td style="background:#f8fafc;padding:12px 24px;border-top:1px solid #eef2f7;border-radius:0 0 16px 16px;${F};font-size:12px;color:#94a3b8">NACSI IT Helpdesk &middot; Ticket #${t.number}</td></tr>`
    + `</table>`;
}

// ── Equipment approval ──
// Equipment approval: the order, the total, and one button. Built from the orders row, never from the browser.
function approvalCard(o, tech, link) {
  const F = 'font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif', SERIF = "font-family:'DM Serif Display',Georgia,'Times New Roman',serif";
  const t = (x, n = 200) => esc(String(x ?? '').slice(0, n));
  const items = (Array.isArray(o.items) ? o.items : []).slice(0, 40);
  const money = n => '$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const total = items.reduce((n, i) => n + (Number(i.qty) || 1) * (Number(i.cost) || 0), 0);
  const first = String(o.approver_name || '').trim().split(/\s+/)[0] || 'there';
  const rows = items.map(i => `<tr><td style="${F};font-size:14px;line-height:20px;color:#0f172a;padding:6px 12px 6px 0;vertical-align:top">${t(Number(i.qty) || 1, 6)} × ${t(i.name, 160)}</td>`
    + `<td style="${F};font-size:14px;line-height:20px;color:#0f172a;padding:6px 0;text-align:right;white-space:nowrap;vertical-align:top">${Number(i.cost) ? money((Number(i.qty) || 1) * Number(i.cost)) : ''}</td></tr>`).join('');
  const meta = [['For', [o.for_name, o.for_email].filter(Boolean).join(' · ')], ['Quote', [o.vendor, o.quote_no].filter(Boolean).join(' #')]].filter(([, v]) => v)
    .map(([k, v]) => `<tr><td style="${F};font-size:13px;line-height:20px;color:#64748b;padding:2px 12px 2px 0;width:70px">${k}</td><td style="${F};font-size:13px;line-height:20px;color:#0f172a;padding:2px 0">${t(v, 160)}</td></tr>`).join('');
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;border:1px solid #e2e8f0;border-radius:16px;border-collapse:separate;overflow:hidden;background:#ffffff">`
    + `<tr><td style="background:#0b1324;padding:16px 24px;border-radius:16px 16px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>`
    + `<td style="padding-right:10px;vertical-align:middle"><img src="https://northpoint.nacsi.co/assets/nacs-mark-white.png" width="22" height="22" alt="" style="display:block;border:0"></td>`
    + `<td style="vertical-align:middle;${F};font-size:12px;font-weight:600;letter-spacing:3px;color:#ffffff">EQUIPMENT REQUEST</td></tr></table></td></tr>`
    + `<tr><td style="padding:26px 24px 0"><div style="${F};font-size:15px;line-height:22px;color:#475569">${t(`Hi ${first}, ${tech} needs your approval for this equipment request.`, 200)}</div>`
    + `<div style="${SERIF};font-size:32px;line-height:38px;color:#0f172a;margin:8px 0 2px">${total ? money(total) : 'Request #' + o.id}</div>`
    + `<div style="${F};font-size:13px;line-height:20px;color:#94a3b8">Request #${t(o.id, 12)}${total ? ' · total before tax and shipping' : ''}</div></td></tr>`
    + `<tr><td style="padding:18px 24px 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-top:1px solid #eef2f7">${rows}</table></td></tr>`
    + (meta ? `<tr><td style="padding:12px 24px 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0">${meta}</table></td></tr>` : '')
    + (String(o.notes || '').trim() ? `<tr><td style="padding:14px 24px 0"><div style="border-left:3px solid #b08a5a;padding:4px 0 4px 12px;${F};font-size:14px;line-height:21px;color:#0f172a">${html(String(o.notes).slice(0, 1500))}</div></td></tr>` : '')
    + `<tr><td style="padding:24px 24px 0"><a href="${link}" style="display:inline-block;background:#0f172a;color:#ffffff;${F};font-size:15px;font-weight:600;line-height:20px;padding:13px 26px;border-radius:10px;text-decoration:none">Review and approve</a></td></tr>`
    + `<tr><td style="padding:20px 24px 24px"><div style="border-top:1px solid #eef2f7;padding-top:16px;${F};font-size:13px;line-height:20px;color:#64748b">The button records your approval with your name and the time. Questions, or want changes? Reply to this email.</div></td></tr>`
    + `</table>`;
}
function approvalSubject(o) {
  const what = (o.items || []).map(i => i.name).filter(Boolean).slice(0, 2).join(', ');
  return `Approval needed: ${what || 'equipment'}${o.for_name ? ' for ' + o.for_name : ''} (request #${o.id})`.slice(0, 200);
}

// Backlog reset (Jan 1 clean slate): one email per person listing the quiet tickets we closed, each with a
// "Still need this" link that opens it on My tickets, where a reply reopens it.
function resetCard(first, list) {
  const F = 'font-family:Helvetica,Arial,sans-serif', P = `${F};font-size:15px;line-height:1.6;color:#374151`;
  const day = iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Los_Angeles' });
  const rows = list.map(t => `<tr><td style="padding:12px 0;border-top:1px solid #eef2f7;${F}">`
    + `<div style="font-size:12px;letter-spacing:.04em;color:#6b7280">#${t.number} &middot; opened ${esc(day(t.created_at))}</div>`
    + `<div style="font-size:15px;line-height:1.45;color:#111827;padding-top:2px">${html(String(t.subject || '(no subject)').slice(0, 120))}</div></td>`
    + `<td style="padding:12px 0 12px 16px;border-top:1px solid #eef2f7;text-align:right;vertical-align:middle;white-space:nowrap"><a href="${MYTICKETS}?open=${t.number}" style="${F};font-size:13px;color:#2563eb;text-decoration:none">Still need this &rarr;</a></td></tr>`).join('');
  return `<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e5e7eb">`
    + `<tr><td style="padding:28px 36px 0 36px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>`
    + `<td style="vertical-align:middle"><img src="https://naclientservices.github.io/brand-assets/email/nacsi-logo-192w.png" width="36" height="36" alt="NACS" style="display:block;border:0"></td>`
    + `<td style="vertical-align:middle;padding-left:12px;${F};font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#6b7280">NACS IT</td></tr></table></td></tr>`
    + `<tr><td style="padding:24px 36px 0 36px;${P}">${html(first ? `Hi ${first},` : 'Hello,')}</td></tr>`
    + `<tr><td style="padding:10px 36px 0 36px;${P}">On January 1 we start fresh with a new way to track IT requests. ${list.length === 1 ? 'This ticket of yours has' : 'These tickets of yours have'} been quiet for a while, so we closed ${list.length === 1 ? 'it' : 'them'}.</td></tr>`
    + `<tr><td style="padding:16px 36px 0 36px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table></td></tr>`
    + `<tr><td style="padding:16px 36px 0 36px;${P}">If one still needs work, tap <b>Still need this</b> and tell us what's left. It reopens right away. Nothing else to do.</td></tr>`
    + `<tr><td style="padding:12px 36px 28px 36px;${F};font-size:13px;line-height:1.6;color:#6b7280">New request? Email it@naclientservices.com or use <a href="${MYTICKETS}" style="color:#2563eb;text-decoration:none">My tickets</a>, where you can see where your request stands.</td></tr>`
    + `</table>`;
}
const resetSubject = list => `Closing your old IT ${list.length === 1 ? 'ticket' : 'tickets'} for a fresh start`;

// ── Visit report: one card, same look as the survey ──
function exitCard(rep) {
  const F = 'font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif', SERIF = "font-family:'DM Serif Display',Georgia,'Times New Roman',serif";
  const t = (x, n = 200) => esc(String(x ?? '').slice(0, n));
  const secs = rep.sections.slice(0, 12).map(sec => `<tr><td style="padding:18px 24px 0">`
    + `<div style="${F};font-size:11px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;color:#94a3b8;margin-bottom:6px">${t(sec.h, 60)}</div>`
    + `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%">`
    + (Array.isArray(sec.items) ? sec.items.slice(0, 30) : []).map(i => i.k
      ? `<tr><td style="${F};font-size:14px;line-height:20px;color:#64748b;padding:4px 12px 4px 0;vertical-align:top;width:45%">${t(i.k, 80)}</td>`
        + `<td style="${F};font-size:14px;line-height:20px;color:${i.tone === 'warn' ? '#b45309;font-weight:600' : '#0f172a'};padding:4px 0;vertical-align:top">${t(i.v)}${i.sub ? `<br><span style="font-size:12px;color:#94a3b8;font-weight:normal">${t(i.sub, 80)}</span>` : ''}</td></tr>`
      : `<tr><td colspan="2" style="${F};font-size:14px;line-height:20px;color:#0f172a;padding:4px 0">${t(i.v, 400)}</td></tr>`).join('')
    + `</table></td></tr>`).join('');
  const note = String(rep.note || '').trim();
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;border:1px solid #e2e8f0;border-radius:16px;border-collapse:separate;overflow:hidden">`
    + `<tr><td style="background:#0b1324;padding:16px 24px;border-radius:16px 16px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>`
    + `<td style="padding-right:10px;vertical-align:middle"><img src="https://northpoint.nacsi.co/assets/nacs-mark-white.png" width="22" height="22" alt="" style="display:block;border:0"></td>`
    + `<td style="vertical-align:middle;${F};font-size:12px;font-weight:600;letter-spacing:3px;color:#ffffff">IT VISIT</td></tr></table></td></tr>`
    + `<tr><td style="background:#ffffff;padding:26px 24px 0">`
    + `<div style="${F};font-size:15px;line-height:22px;color:#475569">${t(`Hi ${rep.first || 'there'}, thanks for making time today. Here's what we went over.`, 200)}</div>`
    + `<div style="${SERIF};font-size:28px;line-height:34px;color:#0f172a;margin:8px 0 2px">${t(rep.facility, 120)}</div>`
    + `<div style="${F};font-size:13px;line-height:20px;color:#94a3b8">${t(rep.date, 30)}</div></td></tr>`
    + secs
    + (note ? `<tr><td style="padding:20px 24px 0"><div style="border-left:3px solid #2563eb;padding:4px 0 4px 12px;${F};font-size:14px;line-height:21px;color:#0f172a">${html(note.slice(0, 2000))}</div></td></tr>` : '')
    + `<tr><td style="padding:22px 24px 24px"><div style="border-top:1px solid #eef2f7;padding-top:16px;${F};font-size:13px;line-height:20px;color:#64748b">Questions about any of this? Reply to this email.</div></td></tr>`
    + `</table>`;
}
const exitSubject = rep => `IT visit report: ${String(rep.facility).slice(0, 120)}, ${String(rep.date || '').slice(0, 20)}`;

export { isWorkday, workToday, esc, html, laDay, FOLLOW_MARK, CLOSED_MARK, checkin, closedCard, surveyCard, approvalCard, approvalSubject, resetCard, resetSubject, exitCard, exitSubject };
