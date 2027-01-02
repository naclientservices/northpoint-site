// Make it yours: each IT person picks their own color and, if they like, a photo. Table: looks (migration 20270102180000_looks.sql).
// Colors are first come, first served. The owner can take a photo down (Settings › People) but never picks for anyone.
// Cached in localStorage so every page paints the right color and photo on first draw; refreshed quietly after load.
const NP_LOOK_PAL = [['Cobalt', '#2f6fdb'], ['Lagoon', '#0b7fa5'], ['Teal', '#0e8176'], ['Pine', '#2e7d4f'], ['Ochre', '#a16207'], ['Ember', '#c2410c'],
  ['Brick', '#c23b3b'], ['Rose', '#db2777'], ['Plum', '#a13fb5'], ['Iris', '#7c5cdb'], ['Slate', '#64748b']];
let NP_LOOKS = {}; try { NP_LOOKS = JSON.parse(localStorage.getItem('np-looks') || '{}'); } catch {}
const npLookKey = n => String(n || '').trim().toLowerCase();
const npLookByEmail = e => NP_LOOKS[npLookKey(e)] || null;
function npLookFor(name) {   // by full name, or by first name when only one person has it
  const k = npLookKey(name); if (!k) return null;
  const all = Object.values(NP_LOOKS), full = all.find(l => npLookKey(l.name) === k); if (full) return full;
  const f = all.filter(l => npLookKey(l.name).split(' ')[0] === k.split(' ')[0]); return f.length === 1 ? f[0] : null;
}
const npPhotoOf = name => (npLookFor(name) || {}).photo || '';
const npPhotoImg = (name, email) => { const p = (email && (npLookByEmail(email) || {}).photo) || npPhotoOf(name); return p ? `<img class="np-ph" src="${p}" alt="">` : ''; };
function npLooksColors() {   // name (full and first) -> color, for NP_PEOPLE_C
  const c = {}; Object.values(NP_LOOKS).forEach(l => { if (!l.name || !l.color) return; const n = npLookKey(l.name); c[n] = l.color; c[n.split(' ')[0]] = l.color; }); return c;
}
function npLooksApply() {
  Object.assign(NP_PEOPLE_C, npLooksColors());
  const me = npLookByEmail(NP_CONFIG.user.email);
  document.querySelectorAll('.rail-me-av, .tb-me-avatar').forEach(el => {
    if (me) el.style.background = me.color;
    const had = el.querySelector('.np-ph'); if (had) had.remove();
    if (me && me.photo) el.insertAdjacentHTML('beforeend', `<img class="np-ph" src="${me.photo}" alt="">`);
  });
  const mi = document.getElementById('np-miy'); if (mi) mi.classList.toggle('hl', !me);
  const t = document.getElementById('np-team'); if (t) { t.dataset.sig = ''; if (typeof npHereDraw === 'function') npHereDraw(); }
}
async function npLooksLoad() {
  if (!NP_HOSTED) return;
  try {
    const sb = await npSb();
    const { data, error } = await sb.from('looks').select('email,name,color,updated_at');
    if (error || !data) return;
    const stale = data.filter(r => !NP_LOOKS[r.email] || NP_LOOKS[r.email].at !== r.updated_at).map(r => r.email);
    const next = {}; data.forEach(r => { const o = NP_LOOKS[r.email]; next[r.email] = { email: r.email, name: r.name, color: r.color, at: r.updated_at, photo: o && o.at === r.updated_at ? o.photo : '' }; });
    if (stale.length) { const { data: ph } = await sb.from('looks').select('email,photo').in('email', stale); (ph || []).forEach(r => { next[r.email].photo = r.photo || ''; }); }
    const changed = JSON.stringify(next) !== JSON.stringify(NP_LOOKS);
    NP_LOOKS = next; try { localStorage.setItem('np-looks', JSON.stringify(next)); } catch {}
    if (changed || !npLooksLoad.done) npLooksApply(); npLooksLoad.done = true;
  } catch (e) { console.warn('looks: ' + e.message); }
}
document.addEventListener('DOMContentLoaded', () => { npLooksApply(); setTimeout(npLooksLoad, 1200); });

// ── Color math: every pick sits in a narrow brightness band, so white initials read (4.5:1+) and the ring shows on dark and light ──
const npLkLin = c => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); };
const npLkRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const npLkLum = h => { const [r, g, b] = npLkRgb(h); return .2126 * npLkLin(r) + .7152 * npLkLin(g) + .0722 * npLkLin(b); };
const npLkHsl = (h, s, l) => { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); };
const npLkToHsl = hex => { const [r, g, b] = npLkRgb(hex).map(x => x / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
  if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  return [h, s * 100, l * 100]; };
function npLkFit(h, s, target) { let lo = 5, hi = 95; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; npLkLum(npLkHsl(h, s, m)) < target ? lo = m : hi = m; } return npLkHsl(h, s, (lo + hi) / 2); }
const npLkHue = h => npLkFit(h, 64, .165);
function npLkClamp(hex) { const L = npLkLum(hex); if (L >= .145 && L <= .185) return { hex, moved: 0 }; const [h, s] = npLkToHsl(hex); return { hex: npLkFit(h, s, L < .145 ? .149 : .181), moved: L < .145 ? -1 : 1 }; }

// ── The sheet ──
async function npMakeItYours() {
  if (document.querySelector('.miy-dim')) return;
  const me = NP_CONFIG.user, mine = npLookByEmail(me.email), ppl = await npPeople().catch(() => []);
  const person = npOnTeam(me.fullName, ppl) || {};
  const taken = () => Object.values(NP_LOOKS).filter(l => l.email !== npLookKey(me.email));
  const d = { c: (mine && mine.color) || npPersonColor(person.name ? person : { name: me.fullName }), photo: (mine && mine.photo) || '', own: false, hue: 210, fix: '' };
  if (!NP_LOOK_PAL.some(([, c]) => c === d.c)) { d.own = true; d.hue = Math.round(npLkToHsl(d.c)[0]); }
  let step = 'color', raw = '', crop = null;
  const back = document.activeElement, rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const w = document.createElement('div'); w.className = 'miy-dim';
  w.innerHTML = '<div class="miy" role="dialog" aria-modal="true" aria-labelledby="miy-h"><div class="miy-stage" id="miy-stage"></div><div class="miy-pane" id="miy-pane"></div></div><input type="file" accept="image/*" id="miy-file" hidden>';
  document.body.appendChild(w); document.body.classList.add('tk-noscroll');
  const box = w.querySelector('.miy'), $ = id => w.querySelector('#' + id);
  const who = { name: me.fullName, title: person.title || me.role || '', color: d.c };
  const av = (cls = '') => `<span class="miy-av ${cls}" style="--c:${d.c}">${npEsc(npInitials(me.fullName))}${d.photo ? `<img class="np-ph" src="${d.photo}" alt="">` : ''}</span>`;
  const close = (saved) => { w.classList.add('out'); setTimeout(() => { w.remove(); document.body.classList.remove('tk-noscroll'); if (!saved && back && back.focus) back.focus(); }, rm ? 0 : 420); };
  w.onclick = e => { if (e.target === w) close(); };
  w.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') close(); };

  function stage() {
    box.style.setProperty('--c', d.c);
    const st = $('miy-stage'); st.innerHTML = `<div class="miy-lbl">Preview</div><div class="miy-card" id="miy-card"></div>
      <div class="miy-strips">${['d', 'l'].map(t => `<div class="miy-strip ${t}"><small>${t === 'd' ? 'Dark' : 'Light'}</small>${av()}${av('ring')}<b>${npEsc(me.fullName.split(' ')[0])} <span>(you)</span></b></div>`).join('')}</div>`;
    const cw = $('miy-card');
    npCardDraw(cw, { p: { ...who, color: d.c }, stats: [], move: '', said: null, lit: false, photo: d.photo });
    const tc = cw.querySelector('.tc'); if (tc) { tc.style.setProperty('--c', d.c); tc.removeAttribute('role'); tc.removeAttribute('aria-modal'); tc.removeAttribute('tabindex'); tc.onpointermove = null; const x = tc.querySelector('.tc-x'); if (x) x.remove(); }
  }
  function paintColor() {   // in place, so --c glides
    box.style.setProperty('--c', d.c); w.querySelectorAll('.miy-av, #miy-card .tc').forEach(e => e.style.setProperty('--c', d.c));
    const tc = w.querySelector('#miy-card .tc'); if (tc && !rm) tc.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-1.2deg) translateY(-5px)' }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.34,1.56,.64,1)' });
    w.querySelectorAll('.miy-s').forEach(s => { const on = s.hasAttribute('data-own') ? d.own : !d.own && s.dataset.c === d.c; s.classList.toggle('on', on); s.setAttribute('aria-checked', on); });
    const o = w.querySelector('[data-own]'); if (o) o.style.setProperty('--sc', d.c);
  }
  const steps = n => `<div class="miy-steps">${['Color', 'Photo', 'Card'].map((t, i) => `<b class="${i + 1 === n ? 'on' : i + 1 < n ? 'done' : ''}"><i>${i + 1 < n ? '&#10003;' : i + 1}</i>${t}</b>${i < 2 ? '<em></em>' : ''}`).join('')}</div><button type="button" class="miy-x" data-close aria-label="Close">&times;</button>`;
  function pane(dir) {
    const p = $('miy-pane');
    if (step === 'color') {
      const tk = taken();
      p.innerHTML = `${steps(1)}<div class="miy-view ${dir || ''}"><h2 id="miy-h">Pick your color.</h2><p class="miy-sub">It's you on every avatar, your card and the crew list. Change it any time from your profile menu.</p>
        <div class="miy-sw" role="radiogroup" aria-label="Your color">${NP_LOOK_PAL.map(([n, c]) => { const t = tk.find(l => l.color === c);
          return `<button type="button" class="miy-s${t ? ' taken' : ''}" role="radio" aria-checked="false" data-c="${c}" style="--sc:${c}"${t ? ` disabled aria-label="${n}, ${npEsc(t.name.split(' ')[0])}'s"${npTipAttr(`${t.name.split(' ')[0]}'s color`)}` : ` aria-label="${n}"`}><span class="b"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>${t ? `<span class="miy-tk" style="--c:${t.color}">${npEsc(npInitials(t.name)[0])}${t.photo ? `<img class="np-ph" src="${t.photo}" alt="">` : ''}</span>` : ''}</span>${n}</button>`; }).join('')}
          <button type="button" class="miy-s own" role="radio" aria-checked="false" data-own style="--sc:${d.c}" aria-label="Your own color"><span class="b"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>Your own</button></div>
        <div class="miy-own" id="miy-own"${d.own ? '' : ' hidden'}><div><label for="miy-hue">Slide to pick a hue</label><input class="miy-hue" id="miy-hue" type="range" min="0" max="359" value="${Math.round(d.hue)}"></div>
          <div><label for="miy-hx">Or type a hex</label><div class="miy-hex">#<input id="miy-hx" maxlength="7" value="${d.c.slice(1)}" spellcheck="false" aria-label="Hex color"></div></div><div class="miy-fix" id="miy-fix">${npEsc(d.fix || 'Every hue here already reads well on dark and light.')}</div></div>
        <div class="miy-note" id="miy-note">${mine ? '' : 'This is the color Northpoint gave you. Keep it, or pick one.'}</div>
        <div class="miy-ft"><button type="button" class="miy-lnk" data-close>Not now</button><span></span><button type="button" class="pol-btn primary" data-go="photo">Next</button></div></div>`;
      w.querySelector('#miy-hue').style.background = `linear-gradient(90deg, ${Array.from({ length: 13 }, (_, i) => npLkHue(i * 30)).join(',')})`;
      w.querySelectorAll('.miy-s[data-c]').forEach(b => b.onclick = () => { d.own = false; $('miy-own').hidden = true; d.c = b.dataset.c; $('miy-note').textContent = ''; paintColor(); });
      w.querySelector('[data-own]').onclick = () => { d.own = true; $('miy-own').hidden = false; d.c = npLkHue(d.hue); $('miy-hx').value = d.c.slice(1); paintColor(); };
      $('miy-hue').oninput = e => { d.hue = +e.target.value; d.c = npLkHue(d.hue); $('miy-hx').value = d.c.slice(1); $('miy-fix').textContent = 'Every hue here already reads well on dark and light.'; paintColor(); };
      $('miy-hx').oninput = e => { const v = e.target.value.replace('#', ''); if (!/^[0-9a-f]{6}$/i.test(v)) return; const r = npLkClamp('#' + v.toLowerCase());
        d.fix = r.moved ? `Made it a little ${r.moved < 0 ? 'lighter' : 'deeper'} (#${r.hex.slice(1).toUpperCase()}) so initials stay readable.` : 'Reads well on dark and light.';
        $('miy-fix').textContent = d.fix; d.hue = npLkToHsl(r.hex)[0]; $('miy-hue').value = Math.round(d.hue); d.c = r.hex; paintColor(); };
      paintColor();
    } else if (step === 'photo') {
      p.innerHTML = `${steps(2)}<div class="miy-view ${dir || ''}"><h2 id="miy-h">Add a photo?</h2><p class="miy-sub">Optional. Your initials show if you skip. Teammates and the people you help may see it.</p>
        <div class="miy-ph">${raw ? `<div><div class="miy-crop" id="miy-crop" aria-label="Drag to move the photo"><img id="miy-cimg" src="${raw}" alt=""><div class="mask"></div></div>
            <div class="miy-zoom"><span>Zoom</span><input type="range" id="miy-zoom" min="1" max="3" step=".01" value="${crop ? crop.z : 1}" aria-label="Zoom"></div></div>`
          : `<div class="miy-drop" id="miy-drop">${d.photo ? `<span class="miy-av big" style="--c:${d.c}"><img class="np-ph" src="${d.photo}" alt=""></span>` : '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>Drop a photo here'}<button type="button" class="pol-btn" data-pick>${d.photo ? 'Choose another' : 'Choose a photo'}</button></div>`}
          <div class="miy-side"><h4>How it shows</h4><div class="miy-sizes" id="miy-sizes"></div><p class="miy-hint">${raw ? 'Drag to move. Scroll or slide to zoom.' : 'A face, a pet, a favorite thing. Square crops best.'}</p></div></div>
        <div class="miy-ft"><button type="button" class="miy-lnk" data-go="color" data-back>Back</button><span></span>${d.photo ? '<button type="button" class="miy-lnk" data-clear>Use initials</button>' : ''}<button type="button" class="pol-btn primary" data-save>${d.photo ? 'Save' : 'Skip and save'}</button></div></div>`;
      const sizes = () => { $('miy-sizes').innerHTML = `<div>${av('s24')}Top bar</div><div>${av('ring')}Crew</div><div>${av('s44')}Menu</div>`; };
      sizes();
      const pk = w.querySelector('[data-pick]'); if (pk) pk.onclick = () => $('miy-file').click();
      const dr = $('miy-drop'); if (dr) { dr.ondragover = e => { e.preventDefault(); dr.classList.add('over'); }; dr.ondragleave = () => dr.classList.remove('over'); dr.ondrop = e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) read(f); }; }
      const cl = w.querySelector('[data-clear]'); if (cl) cl.onclick = () => { d.photo = ''; raw = ''; crop = null; stage(); pane(); };
      if (raw) wireCrop(sizes);
    }
    p.querySelectorAll('[data-close]').forEach(b => b.onclick = () => close());
    p.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { step = b.dataset.go; pane(b.hasAttribute('data-back') ? 'back' : ''); });
    const sv = p.querySelector('[data-save]'); if (sv) sv.onclick = save;
    const h = $('miy-h'); if (h) h.focus({ preventScroll: true });
  }
  $('miy-file').onchange = e => { const f = e.target.files[0]; if (f) read(f); e.target.value = ''; };
  function read(f) { if (!/^image\//.test(f.type)) return; const r = new FileReader(); r.onload = () => { raw = r.result; crop = { x: 0, y: 0, z: 1 }; pane(); }; r.readAsDataURL(f); }
  // Crop: a 224 px circle in a 280 px frame. What's saved is the circle's square at 320 px; the original never leaves the browser.
  function wireCrop(sizes) {
    const el = $('miy-crop'), img = $('miy-cimg'), z = $('miy-zoom'), D = 224, F = 280;
    const lay = () => { if (!img.naturalWidth) return; const iw = img.naturalWidth, ih = img.naturalHeight, s = F / Math.min(iw, ih) * crop.z, W = iw * s, H = ih * s;
      crop.x = Math.max(-(W - D) / 2, Math.min((W - D) / 2, crop.x)); crop.y = Math.max(-(H - D) / 2, Math.min((H - D) / 2, crop.y));
      Object.assign(img.style, { width: W + 'px', height: H + 'px', left: (F - W) / 2 + crop.x + 'px', top: (F - H) / 2 + crop.y + 'px' }); return { W, H }; };
    const out = () => { const g = lay(); if (!g) return; const c = document.createElement('canvas'); c.width = c.height = 320; const x = c.getContext('2d'), k = 320 / D;
      x.fillStyle = '#fff'; x.fillRect(0, 0, 320, 320); x.drawImage(img, ((D - g.W) / 2 + crop.x) * k, ((D - g.H) / 2 + crop.y) * k, g.W * k, g.H * k);
      d.photo = c.toDataURL('image/jpeg', .84); sizes(); const sv = w.querySelector('[data-save]'); if (sv) sv.textContent = 'Save';
      clearTimeout(out.t); out.t = setTimeout(stage, 180); };
    let raf = 0; const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => lay()); clearTimeout(soon.t); soon.t = setTimeout(out, 120); };
    img.onload = () => { lay(); out(); }; if (img.complete && img.naturalWidth) img.onload();
    let st = null;
    el.onpointerdown = e => { el.setPointerCapture(e.pointerId); st = { x: e.clientX - crop.x, y: e.clientY - crop.y }; };
    el.onpointermove = e => { if (!st) return; crop.x = e.clientX - st.x; crop.y = e.clientY - st.y; soon(); };
    el.onpointerup = () => { st = null; out(); };
    el.onwheel = e => { e.preventDefault(); crop.z = Math.max(1, Math.min(3, crop.z - e.deltaY * .002)); z.value = crop.z; soon(); };
    z.oninput = () => { crop.z = +z.value; soon(); };
  }
  async function save() {
    const sv = w.querySelector('[data-save]'); sv.disabled = true; sv.textContent = 'Saving\u2026';
    const row = { email: npLookKey(me.email), name: me.fullName, color: d.c.toLowerCase(), photo: d.photo || null, updated_at: new Date().toISOString() };
    let error = null;
    try { const sb = await npSb(); ({ error } = await sb.from('looks').upsert(row, { onConflict: 'email' })); } catch (e) { error = e; }
    if (error) {
      sv.disabled = false; sv.textContent = 'Save';
      const taken = String(error.code) === '23505' || /looks_one_color/.test(error.message || '');
      npAsk({ title: taken ? 'That color was just taken' : 'Not saved', text: taken ? 'Someone picked it a moment ago. Pick another, or make your own.' : (error.message || 'Try again in a moment.'), buttons: [['', 'OK', 1]] });
      if (taken) { await npLooksLoad(); step = 'color'; pane('back'); }
      return;
    }
    NP_LOOKS[row.email] = { email: row.email, name: row.name, color: row.color, photo: d.photo || '', at: row.updated_at };
    try { localStorage.setItem('np-looks', JSON.stringify(NP_LOOKS)); } catch {}
    npLooksApply(); npLooksLoad();   // pick up the server's timestamp
    close(true);
    setTimeout(() => { npCard(me.fullName); npLkToast(d.photo ? 'Saved. That\u2019s you.' : 'Saved. Your color is yours now.'); }, rm ? 0 : 380);
  }
  stage(); pane();
}
function npLkToast(t) {
  const el = document.createElement('div'); el.className = 'miy-toast'; el.setAttribute('role', 'status'); el.textContent = t; document.body.appendChild(el);
  setTimeout(() => el.classList.add('out'), 3800); setTimeout(() => el.remove(), 4400);
}
// Owner: take a photo down. Initials come back, the color stays theirs.
async function npLookResetPhoto(email) {
  const sb = await npSb(), { error } = await sb.rpc('looks_reset_photo', { p_email: email });
  if (error) { npAsk({ title: 'Not reset', text: error.message, buttons: [['', 'OK', 1]] }); return false; }
  const l = NP_LOOKS[npLookKey(email)]; if (l) l.photo = '';
  try { localStorage.setItem('np-looks', JSON.stringify(NP_LOOKS)); } catch {}
  npLooksApply(); npLooksLoad(); return true;
}
