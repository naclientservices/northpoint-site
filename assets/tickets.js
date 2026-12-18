// Northpoint v2 — ticket submission. Talks only to our own server (/api/tickets),
// which holds the FreeScout key. The browser never sees it.

async function npSubmitTicket(data) {
  const fac = (await npData('facilities')).find(f => f.id === data.facility);
  try {
    const res = await fetch('/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, facilityName: fac ? fac.name : data.facility }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, message: json.message || 'Something went wrong. Please call IT.' };
    return { ok: true, number: json.number, mode: json.mode };
  } catch {
    return { ok: false, message: "Can't reach Northpoint's server. Is it running? (node server/server.mjs)" };
  }
}

async function npTicketMode() {
  try { return (await (await fetch('/api/status')).json()).mode; } catch { return 'offline'; }
}
