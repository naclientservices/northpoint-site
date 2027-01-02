// The drive: a one-button reward for a clear day on Rounds.
// npDriveGame({ stops: [{ name, logo }], me, scores, onScore, onClose }) opens it.
// Same road for everyone, so times compare. Today's check-ins are the stops along it; home is the finish.
// Score = time home + 5 s per crash (quick AND safe). A crash puts you back at your last stop; the clock keeps running.
(() => {
  const ROAD = 10000;            // px to home, the same every day
  const G = 2600, JUMP = 820;    // gravity, jump speed (px/s)
  const CARX = 90;
  const PENALTY = 5;             // seconds per crash
  const short = n => String(n || '').replace(/\s+(Post[- ]Acute.*|Care Center|Health Care.*|Convalescent.*|Rehabilitation|Rehab|Health C.*)$/i, '');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = s => s.toFixed(1) + 's';

  window.npDriveGame = function ({ stops = [], me = '', scores = [], onScore, onClose } = {}) {
    const css = getComputedStyle(document.body);
    const col = (v, d) => (css.getPropertyValue(v) || '').trim() || d;
    const C = { ink: col('--text-primary', '#0f172a'), soft: col('--text-tertiary', '#94a3b8'), line: col('--border', '#e2e8f0'),
      card: (c => /rgba|transparent/.test(c) ? col('--bg', '#080f1a') : c)(col('--card', '#ffffff')), accent: col('--accent', '#3b82f6'), cone: '#f59e0b' };
    const FONT = css.fontFamily || 'sans-serif';
    const touch = matchMedia('(pointer: coarse)').matches;

    const wrap = document.createElement('div');
    wrap.className = 'dv-wrap';
    wrap.innerHTML = `<div class="dv-card" role="dialog" aria-modal="true" aria-label="The drive">
      <button type="button" class="dv-x" aria-label="Close">×</button>
      <canvas class="dv-cv" aria-label="Drive home past today's stops. Jump cones and potholes, stay under birds, boost to go faster."></canvas>
      <p class="dv-hint">${touch ? 'Tap left to jump · hold right to boost' : 'Space to jump · hold Shift to boost · Esc to close'}</p>
      <form class="dv-save" hidden><span class="dv-save-t"></span><input class="dv-ini" maxlength="3" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Your initials"><button type="submit" class="pol-btn primary">Save</button></form>
      <div class="dv-board"></div></div>`;
    document.body.appendChild(wrap);
    const cv = wrap.querySelector('canvas'), ctx = cv.getContext('2d');
    const form = wrap.querySelector('.dv-save'), ini = wrap.querySelector('.dv-ini'), board = wrap.querySelector('.dv-board');
    const W = Math.min(760, window.innerWidth - 60), H = 240, gy = H - 46;
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.scale(dpr, dpr);

    // Leaderboard: each tech's best time
    let all = (scores || []).slice(), justSaved = null;
    const drawBoard = () => {
      const best = {};
      all.forEach(s => { if (!best[s.by] || s.score < best[s.by].score) best[s.by] = s; });
      const rows = Object.values(best).sort((a, b) => a.score - b.score).slice(0, 8);
      board.innerHTML = `<div class="dv-bh">Best times</div>` + (rows.length ? rows.map((s, i) =>
        `<div class="dv-row${s === justSaved ? ' on' : ''}"><span>${i + 1}</span><b>${esc(s.initials)}</b><span>${fmt(s.score)}</span><span>${s.crashes ? s.crashes + ' crash' + (s.crashes > 1 ? 'es' : '') : 'clean'}</span><span>${esc(String(s.by).split(' ')[0])}</span></div>`).join('')
        : `<div class="dv-row dv-none">No times yet. Be the first.</div>`);
    };
    drawBoard();

    const n = stops.length;
    const route = stops.map((s, i) => ({ label: short(s.name), x: Math.round((i + 1) * ROAD / (n + 1)), passed: false, img: null, logo: s.logo }));
    route.forEach(s => { if (s.logo) { const im = new Image(); im.onload = () => { s.img = im; }; im.src = s.logo; } });
    const HOME = ROAD;

    let st, boostHeld = false;
    const checkpoint = () => route.filter(s => s.passed).reduce((m, s) => Math.max(m, s.x), 0);
    const reset = (from = 0, keep = null) => {
      st = { x: from, h: 0, vy: 0, base: 330 + (from / ROAD) * 120, boost: 1, obs: [], next: from + 700, mode: 'ready', wheel: 0, flash: 0, t: 0,
        time: keep ? keep.time : 0, crashes: keep ? keep.crashes : 0 };
      route.forEach(s => { s.passed = s.x <= from; });
    };
    reset(0);

    const act = () => {
      if (st.mode === 'ready') st.mode = 'run';
      else if (st.mode === 'run') { if (st.h === 0) st.vy = JUMP; }
      else if (st.mode === 'crash') { reset(checkpoint(), st); st.mode = 'run'; }
      else if (st.mode === 'saved') { form.hidden = true; reset(0); }
    };
    const onKey = e => {
      if (e.key === 'Escape') { close(); return; }
      if (e.target === ini) return;
      if (e.key === 'Shift') { boostHeld = true; return; }
      if (e.code === 'Space' || e.key === 'ArrowUp') { e.preventDefault(); act(); }
    };
    const onKeyUp = e => { if (e.key === 'Shift') boostHeld = false; };
    const release = () => { boostHeld = false; };
    cv.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (e.pointerType !== 'mouse' && st.mode === 'run' && e.offsetX > W / 2) { boostHeld = true; return; }
      act();
    });
    cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release); cv.addEventListener('pointerleave', release);
    wrap.addEventListener('pointerdown', e => { if (e.target === wrap) close(); });
    wrap.querySelector('.dv-x').onclick = () => close();
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', release);

    // Initials: the last ones used on this device, else from your name
    const initials = () => { try { const s = localStorage.getItem('np-drive-initials'); if (s) return s; } catch {}
      return String(me).split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 3).toUpperCase(); };
    ini.addEventListener('input', () => { ini.value = ini.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3); });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const v = ini.value.trim(); if (!v) { ini.focus(); return; }
      try { localStorage.setItem('np-drive-initials', v); } catch {}
      const rec = { by: me || 'Guest', initials: v, score: +(st.time + st.crashes * PENALTY).toFixed(1), time: +st.time.toFixed(1), crashes: st.crashes, stops: n, at: new Date().toISOString() };
      all.push(rec); justSaved = rec; drawBoard();
      if (onScore) onScore(rec);
      form.hidden = true; st.mode = 'saved'; cv.focus();
    });
    const finish = () => {
      st.mode = 'home'; boostHeld = false;
      const total = st.time + st.crashes * PENALTY;
      wrap.querySelector('.dv-save-t').textContent = `${fmt(total)}${st.crashes ? ` (${fmt(st.time)} + ${st.crashes * PENALTY}s for ${st.crashes} crash${st.crashes > 1 ? 'es' : ''})` : ', clean'}. Initials`;
      ini.value = initials(); form.hidden = false; ini.focus(); ini.select();
    };

    // Obstacles: cones and potholes to jump, birds to stay under. Closer together the further you go.
    const spawn = () => {
      const speed = st.base * st.boost;
      while (st.next < st.x + W + 160) {
        const p = st.next / ROAD;
        const near = [...route.map(s => s.x), HOME].some(x => Math.abs(st.next - x) < 240);
        if (!near && st.next < HOME - 320) {
          const r = Math.random();
          st.obs.push(p > 0.15 && r < 0.24 ? { x: st.next, kind: 'bird', w: 20, lo: Math.random() < 0.6 ? 44 : 92, flap: Math.random() * 6 }
            : r < 0.65 ? { x: st.next, kind: 'cone', w: 16, h: 24 } : { x: st.next, kind: 'hole', w: 38 });
        }
        st.next += speed * Math.max(0.72, (1.05 - 0.4 * p) + Math.random() * (1.1 - 0.55 * p));
      }
      st.obs = st.obs.filter(o => o.x - st.x > -80);
    };

    const update = dt => {
      if (st.mode !== 'run') return;
      st.t += dt; st.time += dt;
      st.boost = boostHeld ? Math.min(3, st.boost + dt * 0.9) : Math.max(1, st.boost - dt * 2.2);
      st.base = Math.min(560, st.base + 7 * dt);
      const speed = st.base * st.boost;
      st.x += speed * dt;
      st.wheel += speed * dt / 6;
      if (st.h > 0 || st.vy > 0) { st.vy -= G * dt; st.h = Math.max(0, st.h + st.vy * dt); if (st.h === 0) st.vy = 0; }
      st.flash = Math.max(0, st.flash - dt);
      spawn();
      for (const o of st.obs) {
        if (o.kind === 'bird') { o.x -= 70 * dt; o.flap += dt * 12; }
        const sx = o.x - st.x;
        const hit = o.kind === 'cone' ? sx < CARX + 40 && sx + o.w > CARX + 8 && st.h < o.h - 2
          : o.kind === 'hole' ? sx < CARX + 30 && sx + o.w > CARX + 16 && st.h < 2
          : sx < CARX + 42 && sx + o.w > CARX + 4 && st.h + 27 > o.lo && st.h < o.lo + 12;
        if (hit) { st.mode = 'crash'; st.crashes++; boostHeld = false; return; }
      }
      for (const s of route) if (!s.passed && s.x - st.x < CARX + 20) { s.passed = true; st.flash = 0.6; }
      if (st.x + CARX + 30 >= HOME) finish();
    };

    const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); };
    const text = (t, x, y, size, color, align = 'center', weight = 500) => {
      ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(t, x, y);
    };

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = 0; x <= W; x += 8) {
        const p = x + st.x * 0.2, y = gy - 34 - 14 * Math.sin(p / 90) - 8 * Math.sin(p / 37);
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = C.soft; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
      ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.beginPath();
      for (let x = -(st.x % 40); x < W; x += 40) { ctx.moveTo(x, gy + 16); ctx.lineTo(x + 18, gy + 16); }
      ctx.stroke();
      for (const s of route) {
        const sx = s.x - st.x; if (sx < -80 || sx > W + 80) continue;
        ctx.strokeStyle = C.soft; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx, gy); ctx.lineTo(sx, gy - 66); ctx.stroke();
        ctx.beginPath(); ctx.arc(sx, gy - 84, 17, 0, Math.PI * 2); ctx.fillStyle = C.card; ctx.fill();
        ctx.strokeStyle = s.passed ? C.accent : C.line; ctx.lineWidth = s.passed ? 2.5 : 1.5; ctx.stroke();
        if (s.img) { ctx.save(); ctx.beginPath(); ctx.arc(sx, gy - 84, 13, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(s.img, sx - 12, gy - 96, 24, 24); ctx.restore(); }
        text(s.label, sx, gy - 110, 12, s.passed ? C.ink : C.soft);
      }
      const hx = HOME - st.x, home = st.mode === 'home' || st.mode === 'saved';
      if (hx < W + 80) {
        ctx.strokeStyle = home ? C.accent : C.soft; ctx.lineWidth = 1.5;
        ctx.strokeRect(hx - 16, gy - 28, 32, 28);
        ctx.beginPath(); ctx.moveTo(hx - 21, gy - 27); ctx.lineTo(hx, gy - 46); ctx.lineTo(hx + 21, gy - 27); ctx.stroke();
        ctx.strokeRect(hx - 5, gy - 14, 10, 14);
        text('Home', hx, gy - 56, 12, home ? C.ink : C.soft);
      }
      for (const o of st.obs) {
        const sx = o.x - st.x;
        if (o.kind === 'cone') {
          ctx.fillStyle = C.cone; ctx.beginPath(); ctx.moveTo(sx, gy); ctx.lineTo(sx + o.w / 2, gy - o.h); ctx.lineTo(sx + o.w, gy); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = C.card; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx + 4, gy - 9); ctx.lineTo(sx + o.w - 4, gy - 9); ctx.stroke();
        } else if (o.kind === 'hole') {
          ctx.fillStyle = C.ink; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.ellipse(sx + o.w / 2, gy + 1, o.w / 2, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
        } else {   // bird: a small flapping "v"
          const by = gy - o.lo - 6, wing = Math.sin(o.flap) * 5;
          ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath();
          ctx.moveTo(sx, by - wing); ctx.quadraticCurveTo(sx + 5, by - 2, sx + 10, by + 1); ctx.quadraticCurveTo(sx + 15, by - 2, sx + 20, by - wing); ctx.stroke(); ctx.lineCap = 'butt';
        }
      }
      const y = gy - st.h, tilt = st.mode === 'crash' ? -0.18 : 0;
      if (st.boost > 1.15 && st.mode === 'run') {   // speed lines while boosting
        ctx.strokeStyle = C.accent; ctx.globalAlpha = Math.min(0.8, (st.boost - 1) / 1.5); ctx.lineWidth = 1.5; ctx.beginPath();
        for (const [dy, len] of [[-22, 26], [-14, 38], [-6, 22]]) { const off = (st.t * 900 + dy * 7) % 14; ctx.moveTo(CARX - 8 - off, y + dy); ctx.lineTo(CARX - 8 - off - len * (st.boost - 1) / 2, y + dy); }
        ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.save(); ctx.translate(CARX + 23, y); ctx.rotate(tilt); ctx.translate(-(CARX + 23), -y);
      ctx.fillStyle = C.ink;
      rr(CARX, y - 20, 46, 13, 4); ctx.fill();
      rr(CARX + 11, y - 29, 22, 11, 4); ctx.fill();
      ctx.fillStyle = C.card; rr(CARX + 15, y - 26, 6, 6, 1.5); ctx.fill(); rr(CARX + 23, y - 26, 6, 6, 1.5); ctx.fill();
      for (const wx of [CARX + 11, CARX + 35]) {
        ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(wx, y - 6, 6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = C.card; ctx.lineWidth = 1.5; ctx.beginPath();
        ctx.moveTo(wx - 3 * Math.cos(st.wheel), y - 6 - 3 * Math.sin(st.wheel)); ctx.lineTo(wx + 3 * Math.cos(st.wheel), y - 6 + 3 * Math.sin(st.wheel)); ctx.stroke();
      }
      ctx.restore();
      if (st.flash > 0) { ctx.globalAlpha = st.flash / 0.6 * 0.5; ctx.strokeStyle = C.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(CARX + 23, y - 16, 30 + (0.6 - st.flash) * 40, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
      const made = route.filter(s => s.passed).length;
      text(n ? `${made} of ${n} stop${n === 1 ? '' : 's'}` : 'No stops today', 14, 22, 12, C.soft, 'left');
      text(`${fmt(st.time)}${st.crashes ? ` · ${st.crashes} crash${st.crashes > 1 ? 'es' : ''} (+${st.crashes * PENALTY}s)` : ''}`, W - 14, 22, 12, st.crashes ? C.ink : C.soft, 'right');
      if (st.mode === 'ready') text(st.time ? 'Space or tap to go.' : 'Get home fast, and clean. Each crash adds 5s.', W / 2, 70, 15, C.ink);
      if (st.mode === 'crash') text(made ? 'Crash. +5s. Tap to go again from your last stop.' : 'Crash. +5s. Tap to go again.', W / 2, 70, 15, C.ink);
      if (st.mode === 'home') text('Home.', W / 2, 70, 15, C.ink, 'center', 600);
      if (st.mode === 'saved') text('Saved. Space or tap to drive again.', W / 2, 70, 15, C.ink);
    };

    let raf = 0, last = performance.now();
    const loop = now => { update(Math.min(0.05, (now - last) / 1000)); last = now; draw(); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    cv.setAttribute('tabindex', '0'); cv.focus();

    function close() {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', release);
      wrap.remove();
      if (onClose) onClose();
    }
    return { close };
  };
})();
