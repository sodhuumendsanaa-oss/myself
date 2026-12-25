/* Page logic: languages, scroll position to route position, certificates, contact form, intro. */
(() => {
  'use strict';
  const S = window.PORTFOLIO_STRINGS, $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  const store = {
    get(s, k) { try { return window[s].getItem(k); } catch (e) { return null; } },
    set(s, k, v) { try { window[s].setItem(k, v); } catch (e) { /* private mode */ } }
  };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t);
  let world = null;

  /* ---------- contact addresses from js/contact.js ---------- */
  const C = window.PORTFOLIO_CONTACT || {};
  const mailRow = (address, key) => {
    const li = document.createElement('li'), s = document.createElement('span'), a = document.createElement('a'), b = document.createElement('button');
    s.dataset.i18n = key; a.href = 'mailto:' + address; a.textContent = address; b.type = 'button'; b.dataset.copy = address; b.dataset.i18n = 'contact_copy';
    li.append(s, a, b); $('#mailPage').before(li);
  };
  if (C.personalEmail) {
    mailRow(C.personalEmail, 'contact_personal');
    if (C.schoolEmail) mailRow(C.schoolEmail, 'contact_school');
    $('#mailPage').remove(); $('#contactForm').hidden = false;
  }
  $('#pfLinks').innerHTML = $('#links').innerHTML; // the full profile lists the same contacts
  { const g = [...$('#pfLinks').children].find((l) => l.textContent.includes('GitHub')), n = document.createElement('small'); n.dataset.i18n = 'pf_github'; g.querySelector('a').after(n); }

  /* ---------- language ---------- */
  let lang = store.get('localStorage', 'mendsanaa_lang'); if (!S[lang]) lang = 'ja';
  const t = (k) => S[lang][k] ?? S.ja[k] ?? k;
  const CERTS = ['aws-saa', 'aws-ccp', 'java-silver', 'github-foundations', 'python-ce', 'python-cda', 'python-cpe', 'gemini', 'ai-kentei', 'jlpt-n1', 'toeic'].map((img, i) => ({ img, key: 'cert_' + (i + 1) }));
  const PROJECTS = [
    { img: 'huvaaltsii', name: 'huvaaltsii.com', url: 'https://huvaaltsii.com/', key: 'p1_text' },
    { img: 'freshguard', name: 'FreshGuard', url: 'https://sodhuu-freshguard-app.hf.space/login', key: 'p2_text' },
    { img: 'mountain', name: 'AI Knowledge Mountain', url: 'https://g-mountain.web.app/', key: 'p3_text' }
  ];
  const card = (p, pic) => `<li>${pic ? `<img src="images/projects/${p.img}.jpg" width="960" height="600" alt="" loading="lazy">` : ''}<a href="${p.url}" target="_blank" rel="noopener noreferrer">${p.name}</a><p data-i18n="${p.key}"></p></li>`;
  $('#projectList').innerHTML = PROJECTS.map((p) => card(p)).join(''); $('#pfProjects').innerHTML = PROJECTS.map((p) => card(p, true)).join('');
  $('#pfTalks').innerHTML = $('#talkList').innerHTML; $('#pfActs').innerHTML = $('#actList').innerHTML; // the full profile lists the same talks and activities
  $('#certList').innerHTML = CERTS.map((c, i) => `<li><button type="button" aria-pressed="false" data-cert="${i}" data-i18n="${c.key}"></button></li>`).join('');

  $('#pfCerts').innerHTML = CERTS.map((c) => `<li><img src="images/certs/${c.img}.png" alt="" loading="lazy"><span data-i18n="${c.key}"></span></li>`).join('');

  function applyLang(next) {
    lang = next; store.set('localStorage', 'mendsanaa_lang', lang); root.lang = lang; document.title = t('page_title');
    $$('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
    $$('[data-i18n-placeholder]').forEach((e) => { e.placeholder = t(e.dataset.i18nPlaceholder); });
    $$('[data-i18n-alt]').forEach((e) => { e.alt = t(e.dataset.i18nAlt); });
    $$('[data-i18n-label]').forEach((e) => { e.setAttribute('aria-label', t(e.dataset.i18nLabel)); });
    $$('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    certHint(); if (world) world.setText(t); measure();
  }

  /* ---------- scroll position -> route position ---------- */
  const secs = $$('.stop'), links = $$('#route a'), rider = $('#rider');
  let stops = [], target = 0, pos = 0, current = -1, chosen = -1;
  /* Where the 3D subject sits at each stop: in the middle of the space the text panel leaves free.
     Returns [sideways shift, vertical shift, zoom-out], as shares of the window. */
  const NARROW_ZOOM = [1.3, 1, 1.25, 1, 0.9, 1.35, 1.35, 1, 1.75, 1.75];
  let frames = [];
  function measureFrames() {
    const W = innerWidth, H = innerHeight;
    frames = secs.map((s, i) => {
      const p = s.querySelector('.panel'), a = p.offsetLeft, w = p.offsetWidth;
      if (i === 0) return [0, clamp((p.offsetTop - s.offsetTop) / H * 0.545 - 0.5, -0.3, 0), W <= 760 ? NARROW_ZOOM[0] : 1.1];
      if (W <= 760) return [0, -0.21, NARROW_ZOOM[i]];
      const left = s.classList.contains('at-left'), used = left ? (a + w) / W : 1 - a / W;
      return [(left ? 1 : -1) * Math.min(0.3, used / 2), 0, clamp(0.58 / (1 - used), 1, 1.5)];
    });
  }
  function subject(p) {
    const i = clamp(Math.floor(p), 0, 9), f = p - i, a = 1 - ease(clamp(f / 0.45, 0, 1)), b = ease(clamp((f - 0.55) / 0.45, 0, 1)), A = frames[i], B = frames[i + 1] || A;
    return [A[0] * a + B[0] * b, A[1] * a + B[1] * b, 1 + (A[2] - 1) * a + (B[2] - 1) * b];
  }
  function measure() {
    const vh = innerHeight;
    stops = secs.map((s) => { const a = s.offsetTop; return { a, b: Math.max(a, a + s.offsetHeight - vh) }; });
    measureFrames(); readScroll();
  }
  function readScroll() {
    const y = scrollY; let i = 0; while (i < stops.length - 1 && y >= stops[i + 1].a - 1) i++;
    const s = stops[i], n = stops[i + 1];
    target = !n || y <= s.b ? i : i + ease(clamp((y - s.b) / (n.a - s.b), 0, 1));
    if (reduced) target = Math.round(target);
    const c = Math.round(target);
    if (c !== current) { current = c; links.forEach((l, j) => (j === c ? l.setAttribute('aria-current', 'location') : l.removeAttribute('aria-current'))); }
    if (Math.abs(target - 8) > 0.5 && chosen >= 0) choose(-1);
    rider.style.left = target / 9 * 100 + '%';
  }
  addEventListener('scroll', readScroll, { passive: true });
  addEventListener('resize', () => { if (world) world.resize(); measure(); });
  if (window.ResizeObserver) new ResizeObserver(measure).observe($('main'));
  $$('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    const at = current, resting = Math.abs(target - at) < 0.02; applyLang(b.dataset.lang);
    if (resting) { scrollTo(0, stops[at].a); readScroll(); }
  }));

  /* links between stops: ride there instead of jumping */
  let ride = 0;
  const stopRide = () => { cancelAnimationFrame(ride); ride = 0; };
  ['wheel', 'touchstart'].forEach((e) => addEventListener(e, stopRide, { passive: true }));
  function go(id, instant) {
    const i = secs.findIndex((s) => s.id === id); if (i < 0) return;
    measure(); stopRide();
    const from = scrollY, to = stops[i].a, ms = 900 + Math.abs(i - target) * 420;
    if (instant || reduced) { scrollTo(0, to); readScroll(); pos = target; return; }
    const t0 = performance.now();
    (function step(now) {
      const u = clamp((now - t0) / ms, 0, 1);
      scrollTo(0, from + (to - from) * (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2));
      if (u < 1) ride = requestAnimationFrame(step);
    })(t0);
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]'); if (!a || a.classList.contains('skip')) return;
    e.preventDefault(); const id = a.hash.slice(1);
    try { history.replaceState(null, '', a.hash); } catch (err) { /* opened as a file */ }
    go(id);
  });
  addEventListener('hashchange', () => go(location.hash.slice(1)));

  /* ---------- certificates ---------- */
  function certHint() { $('#certHint').textContent = t(chosen < 0 ? 'certs_hint' : 'certs_open'); }
  function choose(i) {
    chosen = i; $$('[data-cert]').forEach((b, j) => b.setAttribute('aria-pressed', String(j === i))); certHint();
    if (world) { world.selectCert(i); if (i >= 0) world.turnTo(i); }
  }
  $$('[data-cert]').forEach((b, i) => {
    b.addEventListener('click', () => { choose(chosen === i ? -1 : i); if (innerWidth <= 760 && chosen >= 0) go('certs'); });
    b.addEventListener('pointerenter', () => world && world.hover(i)); b.addEventListener('pointerleave', () => world && world.hover(-1));
  });
  [...$('#projectList').children].forEach((li, i) => { li.addEventListener('pointerenter', () => world && world.hoverProject(i)); li.addEventListener('pointerleave', () => world && world.hoverProject(-1)); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && chosen >= 0) choose(-1); });

  /* ---------- copy buttons, form ---------- */
  let toastTimer;
  const toast = (m) => { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('on'), 2000); };
  function oldCopy(v) { const a = document.createElement('textarea'); a.value = v; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
  $$('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); } catch (e) { oldCopy(b.dataset.copy); }
    toast(t('toast_copied'));
  }));
  $('#contactForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f)), b = f.querySelector('button'); if (b.disabled) return; b.disabled = true;
    if (world) await Promise.race([world.sendLetter(), new Promise((r) => setTimeout(r, 1800))]);
    location.href = 'mailto:' + C.personalEmail + '?subject=' + encodeURIComponent(d.subject) + '&body=' + encodeURIComponent(`From: ${d.name} (${d.email})\n\n${d.message}`);
    b.textContent = t('btn_sent'); setTimeout(() => { b.textContent = t('btn_submit'); b.disabled = false; }, 4000);
  });

  /* ---------- full profile ---------- */
  const sheet = $('#profile');
  $('#openProfile').addEventListener('click', () => { sheet.showModal(); root.classList.add('reading'); sheet.scrollTop = 0; });
  $('#closeProfile').addEventListener('click', () => sheet.close());
  sheet.addEventListener('close', () => root.classList.remove('reading'));

  /* ---------- sound: a slow generated organ and a clock, off until asked ---------- */
  let audio = null;
  $('#sound').addEventListener('click', (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', String(on));
    if (!audio) {
      const c = new (window.AudioContext || window.webkitAudioContext)(), out = c.createGain(), wet = c.createConvolver(), L = c.sampleRate * 4, ir = c.createBuffer(2, L, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 2.6); }
      wet.buffer = ir; out.gain.value = 0; out.connect(c.destination); wet.connect(out);
      const CH = [[50, 57, 64, 69], [46, 58, 62, 69], [53, 57, 60, 67], [48, 55, 64, 67], [55, 58, 62, 70], [45, 57, 61, 64]]; let bar = 0, tick = 0, next = c.currentTime + 0.1;
      const note = (m, t, len, v) => [[1, 1], [2, 0.42], [3, 0.16], [4, 0.1]].forEach(([h, k]) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 440 * Math.pow(2, (m - 69) / 12) * h; o.detune.value = Math.random() * 6 - 3; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * k, t + len * 0.4); g.gain.linearRampToValueAtTime(0, t + len * 1.25); o.connect(g).connect(wet); o.start(t); o.stop(t + len * 1.3); });
      const clock = (t) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = tick++ % 2 ? 1900 : 2500; g.gain.setValueAtTime(0.035, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); o.connect(g).connect(out); o.start(t); o.stop(t + 0.06); };
      const plan = () => { if (audio.on) while (next < c.currentTime + 2) { if (tick % 6 === 0) CH[bar++ % CH.length].forEach((m, i) => note(m, next, 6, i ? 0.045 : 0.08)); clock(next); next += 1; } else next = c.currentTime + 0.1; };
      audio = { c, out, on: true }; setInterval(plan, 500); plan();
    }
    audio.on = on; audio.c.resume(); audio.out.gain.setTargetAtTime(on ? 0.75 : 0, audio.c.currentTime, on ? 1.2 : 0.3);
  });

  /* ---------- intro (always in English, first visit only) ---------- */
  const JOKES = ['Getting your face picture...', 'Getting your location...', 'Hacking NASA...', 'Going to Mars to fetch data...', 'Hacking NVIDIA to get a new GPU...', 'Borrowing Wi-Fi from Area 51...', 'Just kidding 😄 Opening portfolio...'];
  let timers = [];
  function intro() {
    const box = $('#boot'), line = $('#bootLine'), bar = $('.boot-track i'), T = 6400;
    timers.forEach(clearTimeout); timers = [];
    root.classList.add('booting'); box.classList.remove('out'); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
    JOKES.forEach((j, i) => timers.push(setTimeout(() => { line.textContent = j; }, i * T / JOKES.length)));
    const end = () => { timers.forEach(clearTimeout); store.set('sessionStorage', 'mendsanaa_boot_done', '1'); box.classList.add('out'); timers = [setTimeout(() => root.classList.remove('booting'), 600)]; };
    timers.push(setTimeout(end, T)); $('#bootSkip').onclick = end;
  }
  $('#replay').addEventListener('click', () => { go('home', true); intro(); });

  /* ---------- 3D ---------- */
  function loop() {
    let last = performance.now(), slow = 0, n = 0;
    (function tick(now) {
      requestAnimationFrame(tick); if (window.PORTFOLIO_PAUSED || root.classList.contains('reading')) { last = now; return; }
      const raw = (now - last) / 1000, dt = clamp(raw, 0, 0.05); last = now;
      pos = reduced ? target : pos + (target - pos) * (1 - Math.exp(-dt * 3.6)); if (Math.abs(target - pos) < 0.0004) pos = target;
      world.frame(dt, pos, ...subject(pos));
      if (raw < 0.5) { n++; if (raw > 0.024) slow++; if (n >= 50) { if (slow > 24) world.lower(); n = slow = 0; } } // slow device: draw less
    })(last);
  }
  function start() {
    try { world = window.createWorld($('#world'), { phone, reduced, certs: CERTS, projects: PROJECTS, t, onCert: choose }); }
    catch (e) { console.warn('3D is not available, showing the plain version.', e); root.classList.add('no3d'); return; }
    window.portfolioWorld = world; world.subject = subject;
    let i = 0; // draw every stop once now, so the first trip is smooth
    (function warm() {
      if (i <= 9 && !window.PORTFOLIO_PAUSED) { world.frame(0, i, ...subject(i)); i++; requestAnimationFrame(warm); return; }
      root.classList.add('ready'); measure(); pos = target; loop();
    })();
    if (document.fonts) document.fonts.load('600 40px Montserrat, "M PLUS 1p"', 'AI機械学習Ө').then(() => world.setText(t)).catch(() => {});
  }

  applyLang(lang); addEventListener('load', measure);
  if (root.classList.contains('booting')) intro();
  if (location.hash) { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; go(location.hash.slice(1), true); }
  requestAnimationFrame(() => setTimeout(start, 60));
})();
