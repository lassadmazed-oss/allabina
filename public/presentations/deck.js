/* =========================================================
   AL LABINA — slide engine
   → / PageDown / Space / click : next      ← / PageUp : previous
   F : full screen     1–9 : go to slide     Home / End
   Ctrl+P prints every slide in its final state (Save as PDF).
   ========================================================= */
(() => {
  /* French by default; the Arabic decks say <html lang="ar" dir="rtl"> */
  const AR = document.documentElement.lang === 'ar';
  const RTL = document.documentElement.dir === 'rtl';
  const T = AR ? {
    deck: 'عرض', slide: 'الشاشة', index: 'index-ar.html', nav: 'التنقّل', all: 'كلّ العروض',
    prev: 'السابقة (←)', next: 'التالية (→)', fs: 'ملء الشاشة (F)', brand: 'اللّبنة',
    hint: 'السهم <kbd>→</kbd> أو نقرة للتقدّم · <kbd>F</kbd> ملء الشاشة',
  } : {
    deck: 'Présentation', slide: 'Diapositive', index: 'index.html', nav: 'Navigation', all: 'Toutes les présentations',
    prev: 'Précédente (←)', next: 'Suivante (→)', fs: 'Plein écran (F)', brand: 'AL LABINA',
    hint: 'Flèches <kbd>← →</kbd> ou clic pour avancer · <kbd>F</kbd> plein écran',
  };
  /* "forward" arrows point the way the reading goes */
  const FWD = 'M5 12h14M13 6l6 6-6 6', BACK = 'M19 12H5M11 6l-6 6 6 6';
  const SPRITE = `<svg class="sprite" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <defs><linearGradient id="lg-gold" x1="8" y1="44" x2="42" y2="4" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#F7CD5C"/><stop offset=".55" stop-color="#E8B347"/><stop offset="1" stop-color="#C98F2E"/></linearGradient></defs>
  <symbol id="i-logo" viewBox="0 0 48 48"><path d="M44.86 17A22 22 0 1 0 44.86 31H36.7A14.5 14.5 0 1 1 36.7 17Z" fill="url(#lg-gold)"/><circle cx="24" cy="24" r="6.3" fill="url(#lg-gold)"/></symbol>
  <symbol id="i-star" viewBox="0 0 24 24"><path d="M12 1.5c.7 5.6 4.9 9.8 10.5 10.5-5.6.7-9.8 4.9-10.5 10.5C11.3 16.9 7.1 12.7 1.5 12 7.1 11.3 11.3 7.1 12 1.5z" fill="currentColor"/></symbol>
  <symbol id="i-check" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="i-arrow" viewBox="0 0 24 24"><path d="${RTL ? BACK : FWD}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="i-left" viewBox="0 0 24 24"><path d="${RTL ? FWD : BACK}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="i-chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="i-lock" viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2"/></symbol>
  <symbol id="i-phone" viewBox="0 0 24 24"><path d="M6.6 3.5h2.6l1.4 4.2-2 1.4a12 12 0 0 0 6.3 6.3l1.4-2 4.2 1.4v2.6a2.2 2.2 0 0 1-2.4 2.2A16.8 16.8 0 0 1 4.4 5.9a2.2 2.2 0 0 1 2.2-2.4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></symbol>
  <symbol id="i-mail" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 7l8 6 8-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></symbol>
  <symbol id="i-globe" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 12h18M12 3c2.6 2.8 3.8 5.8 3.8 9s-1.2 6.2-3.8 9c-2.6-2.8-3.8-5.8-3.8-9S9.4 5.8 12 3z" fill="none" stroke="currentColor" stroke-width="2"/></symbol>
  <symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="9.5" r="2.6" fill="currentColor"/></symbol>
  <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></symbol>
  <symbol id="i-chat" viewBox="0 0 24 24"><path d="M12 3.5a8.5 8.5 0 0 0-7.4 12.7L3.5 20.5l4.4-1.1A8.5 8.5 0 1 0 12 3.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 9.3c.3 2.6 2.4 4.9 5.6 5.6l1-1.4-2-1-1 .9c-.9-.4-1.7-1.2-2.1-2.1l.9-1-1-2z" fill="currentColor"/></symbol>
  <symbol id="i-share" viewBox="0 0 24 24"><circle cx="6" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="6" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="18" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.3 10.8l7.4-3.6M8.3 13.2l7.4 3.6" stroke="currentColor" stroke-width="2"/></symbol>
  <symbol id="i-camera" viewBox="0 0 24 24"><path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/></symbol>
  <symbol id="i-doc" viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 12h6M9 16h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>
  <symbol id="i-crown" viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" fill="currentColor"/></symbol>
  <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></symbol>
  <symbol id="i-expand" viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></symbol>
  <symbol id="i-grid" viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="4" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4" y="13" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="13" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/></symbol>
  <symbol id="i-cursor" viewBox="0 0 34 40"><path d="M2 2l28 15.5-12.2 2.6L24 35l-5.6 2.4-6.2-15L2 30z" fill="#fff" stroke="#14171A" stroke-width="2.4" stroke-linejoin="round"/></symbol>
</svg>`;
  document.body.insertAdjacentHTML('afterbegin', SPRITE);

  const deck = document.querySelector('.deck');
  const stage = deck.querySelector('.stage');
  const slides = [...stage.querySelectorAll(':scope > .slide')];
  const N = slides.length;
  const audience = deck.dataset.audience || '';
  const pad = n => String(n).padStart(2, '0');

  /* ---------- chrome on every slide (also printed) ---------- */
  slides.forEach((s, i) => {
    if (!s.hasAttribute('data-no-top')) {
      s.insertAdjacentHTML('afterbegin', `<header class="chrome-top">
        <span class="brand"><svg class="brand-mark"><use href="#i-logo"/></svg><span class="brand-text"><span class="brand-ar">اللّبنة</span><span class="brand-en">AL LABINA</span></span></span>
        <span class="aud-pill"><i></i>${T.deck} · ${audience}</span></header>`);
    }
    const bricks = slides.map((t, j) => `<button type="button" data-go="${j}" class="${j < i ? 'on' : j === i ? 'cur' : ''}" title="${pad(j + 1)} · ${t.dataset.title || ''}" aria-label="${T.slide} ${j + 1}"></button>`).join('');
    s.insertAdjacentHTML('beforeend', `<footer class="chrome-bot">
      <span class="site">www.allabina.site<i></i><span dir="ltr">98 124 111</span></span>
      <span class="prog"><span class="bricks">${bricks}</span><span class="pg">${pad(i + 1)} <small>/ ${pad(N)}</small></span></span></footer>`);
  });
  stage.insertAdjacentHTML('beforeend', '<i class="wipe" aria-hidden="true"></i>');
  const wipe = stage.querySelector('.wipe');
  const pristine = stage.innerHTML; // final state of every slide, used for printing

  /* ---------- presenter controls ---------- */
  document.body.insertAdjacentHTML('beforeend', `<nav class="ctrl" aria-label="${T.nav}">
    <a href="${T.index}" title="${T.all}"><svg class="ico" style="width:18px;height:18px"><use href="#i-grid"/></svg></a>
    <button type="button" data-prev title="${T.prev}"><svg><use href="#i-left"/></svg></button>
    <span class="ctrl-n"></span>
    <button type="button" data-next title="${T.next}"><svg><use href="#i-arrow"/></svg></button>
    <button type="button" data-fs title="${T.fs}"><svg><use href="#i-expand"/></svg></button></nav>
    <div class="hint">${T.hint}</div>`);
  const ctrlN = document.querySelector('.ctrl-n');
  setTimeout(() => document.querySelector('.hint').classList.add('gone'), 4200);

  /* ---------- fit the 1920×1080 stage to the window ---------- */
  /* ?still : no animation, every slide shows its final state (slow PCs, screenshots) */
  const still = new URLSearchParams(location.search).has('still');
  if (still) document.documentElement.classList.add('still');
  const Deck = window.Deck = window.Deck || { demos: {} };
  Deck.lang = AR ? 'ar' : 'fr';
  Deck.rtl = RTL;
  Deck.demo = (name, fn) => { Deck.demos[name] = fn; };
  Deck.scale = 1;
  const fit = () => {
    Deck.scale = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.setProperty('--s', Deck.scale);
  };
  addEventListener('resize', fit);
  fit();

  /* ---------- demo runner: each slide may name a demo in data-demo ---------- */
  const fmt = new Map();
  const nf = dec => fmt.get(dec) || fmt.set(dec, new Intl.NumberFormat('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec })).get(dec);
  /* thousands: a thin space in French; in Arabic a narrow no-break space, because a plain or thin
     space splits "179 294" into two numbers that show in reverse order right to left */
  const GROUP = AR ? '\u202F' : '\u2009';
  Deck.fmt = (v, dec = 0) => nf(dec).format(v).replace(/[\u202F\u00A0]/g, GROUP);
  function makeCtx(slide) {
    const timers = new Set();
    const c = {
      slide, alive: true,
      $: sel => slide.querySelector(sel),
      $$: sel => [...slide.querySelectorAll(sel)],
      wait(ms) {
        return new Promise(res => {
          if (!c.alive) return; // a stopped demo just never resumes
          const t = setTimeout(() => { timers.delete(t); if (c.alive) res(); }, ms);
          timers.add(t);
        });
      },
      count(el, to, { from = 0, dur = 1400, dec = 0, pre = '', suf = '' } = {}) {
        const t0 = performance.now();
        const step = now => {
          if (!c.alive) return;
          const p = Math.min(1, (now - t0) / dur);
          const e = 1 - Math.pow(1 - p, 4);
          el.textContent = pre + Deck.fmt(from + (to - from) * e, dec) + suf;
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
        return c.wait(dur);
      },
      pos(el, box) {
        let x = 0, y = 0, n = el;
        while (n && n !== box) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
        return { x, y, w: el.offsetWidth, h: el.offsetHeight };
      },
      async point(cur, el, box, { ax = .5, ay = .55, dur = 900 } = {}) {
        const p = c.pos(el, box);
        cur.style.transitionDuration = `${dur}ms, .35s`;
        cur.style.transform = `translate(${Math.round(p.x + p.w * ax)}px, ${Math.round(p.y + p.h * ay)}px)`;
        cur.classList.add('on');
        await c.wait(dur);
      },
      async tap(cur) {
        cur.classList.remove('tap'); void cur.offsetWidth; cur.classList.add('tap');
        await c.wait(240);
      },
      snap(box, fn) { box.classList.add('snap'); fn(); void box.offsetWidth; box.classList.remove('snap'); },
      stop() { c.alive = false; timers.forEach(clearTimeout); timers.clear(); },
    };
    return c;
  }
  let ctx = null;
  function startDemo(slide) {
    const name = slide.dataset.demo;
    if (!name || !Deck.demos[name] || still || matchMedia('print').matches) return;
    ctx = makeCtx(slide);
    Promise.resolve().then(() => Deck.demos[name](ctx)).catch(e => console.error(e));
  }
  function stopDemo() { if (ctx) { ctx.stop(); ctx = null; } }

  /* ---------- navigation ---------- */
  let cur = -1;
  const leaving = new Map();
  function go(i, dir) {
    i = Math.max(0, Math.min(N - 1, i));
    if (i === cur) return;
    dir = dir || (i > cur ? 1 : -1);
    const prev = slides[cur], next = slides[i];
    const first = cur < 0;
    stopDemo();
    if (prev) {
      prev.classList.remove('is-active', 'is-in', 'enter-fwd', 'enter-back', 'enter-first');
      prev.classList.add('is-leaving');
      clearTimeout(leaving.get(prev));
      leaving.set(prev, setTimeout(() => prev.classList.remove('is-leaving'), 1000));
    }
    clearTimeout(leaving.get(next));
    next.classList.remove('is-leaving', 'is-in', 'enter-fwd', 'enter-back', 'enter-first');
    void next.offsetWidth;
    next.classList.add('is-active', 'is-in', first ? 'enter-first' : dir > 0 ? 'enter-fwd' : 'enter-back');
    if (!first) {
      wipe.classList.remove('go-fwd', 'go-back'); void wipe.offsetWidth;
      wipe.classList.add(dir > 0 ? 'go-fwd' : 'go-back');
    }
    cur = i;
    ctrlN.textContent = `${pad(i + 1)} / ${pad(N)}`;
    history.replaceState(null, '', `#${i + 1}`);
    document.title = `${next.dataset.title || ''} — ${T.brand} · ${audience}`;
    startDemo(next);
  }
  Deck.go = go;
  const nextS = () => go(cur + 1, 1);
  const prevS = () => go(cur - 1, -1);

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n', 'N'].includes(k)) { e.preventDefault(); nextS(); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p', 'P'].includes(k)) { e.preventDefault(); prevS(); }
    else if (k === 'Home') go(0);
    else if (k === 'End') go(N - 1);
    else if (k === 'f' || k === 'F') toggleFS();
    else if (/^[1-9]$/.test(k)) go(+k - 1);
  });
  document.addEventListener('click', e => {
    const t = e.target;
    const g = t.closest('[data-go]');
    if (g) { go(+g.dataset.go); return; }
    if (t.closest('[data-prev]')) return prevS();
    if (t.closest('[data-next]')) return nextS();
    if (t.closest('[data-fs]')) return toggleFS();
    if (t.closest('a, .ctrl')) return;
    if (t.closest('.stage')) nextS();
  });
  document.addEventListener('contextmenu', e => { if (e.target.closest('.stage')) { e.preventDefault(); prevS(); } });
  let sx = null, sy = null;
  addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchend', e => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { e.preventDefault(); (RTL ? dx > 0 : dx < 0) ? nextS() : prevS(); }
    sx = null;
  });

  function toggleFS() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }

  /* hide the controls and the mouse pointer when idle */
  let idleT;
  const wake = () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 2600); };
  addEventListener('mousemove', wake);
  wake();

  /* print every slide in its final, static state */
  addEventListener('beforeprint', () => { stopDemo(); stage.innerHTML = pristine; });
  addEventListener('afterprint', () => location.reload());

  /* start where the URL says (#3), once the fonts are ready */
  const start = Math.max(1, Math.min(N, parseInt(location.hash.slice(1), 10) || 1)) - 1;
  const boot = () => go(start, 1);
  (document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]) : Promise.resolve()).then(boot);
})();
