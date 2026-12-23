// @ts-nocheck — منقول من التصميم كيما هو (JavaScript)، الأنواع ما تزيد شيء هنا
/* eslint-disable */
/**
 * حركات التصميم الجديد (06/12/2026): main.js من مستودع التصميم allabina-desing@2818933، سطر بسطر.
 * التبديلات الوحيدة، باش يخدم في موقع يبدّل الصفحات بلا ما يعاود يحمّلها (Next):
 *   - كلّ مستمع، مؤقّت، إطار ومراقب يتسجّل في «الدورة» (L()، T.…)، والدورة تتسكّر كي تتبدّل الصفحة؛
 *   - «load» ما يرجعش بعد أوّل صفحة: onLoad يخدم توّا كي تكون الصفحة محمّلة؛
 *   - أسماء الحركات في الـCSS ولّات ds-… (scripts/ds-sync.mjs)؛
 *   - «الورقة»: مسارات الموقع (/ar/partenaires…) عوض *.html، والكلام بلغة الصفحة؛
 *   - القائمة والورقة يتسكّرو كي تتبدّل الصفحة.
 * ما تبدّلش الحركات هنا: بدّلها في التصميم وعاود انقلها.
 */

import { iconHref } from '@/components/ds/sprite-url'

const FR = () => typeof document !== 'undefined' && document.documentElement.lang === 'fr'
const words = () =>
  FR()
    ? { back: 'Retour', full: 'Ouvrir seule', close: 'Fermer', keep: 'Votre travail est gardé derrière : fermez et reprenez où vous étiez.', loading: 'Chargement…', peek: 'Un coup d’œil sans quitter', frame: 'Page dans le volet' }
    : { back: 'رجوع', full: 'افتحها وحدها', close: 'سكّر', keep: 'خدمتك محفوظة وراء الورقة: سكّرها وكمّل من وين وقفت.', loading: 'نحلّو الصفحة…', peek: 'تتفرّج بلا ما تخرج', frame: 'صفحة داخل الورقة' }

/** دورة واحدة: كلّ ما يتسجّل فيها يتنحّى مع بعضو */
function makeRun() {
  const ac = new AbortController()
  const signal = ac.signal
  const state = { alive: true }
  const L = (o) => ({ ...(o && typeof o === 'object' ? o : o === true ? { capture: true } : {}), signal })
  const timeouts = new Set()
  const intervals = new Set()
  const observers = []
  const T = {
    timeout: (fn, ms) => {
      const id = setTimeout(() => {
        timeouts.delete(id)
        if (state.alive) fn()
      }, ms)
      timeouts.add(id)
      return id
    },
    interval: (fn, ms) => {
      const id = setInterval(() => state.alive && fn(), ms)
      intervals.add(id)
      return id
    },
    raf: (fn) => (state.alive ? requestAnimationFrame((t) => state.alive && fn(t)) : 0),
    io: (cb, o) => {
      const x = new IntersectionObserver(cb, o)
      observers.push(x)
      return x
    },
    ro: (cb) => {
      const x = new ResizeObserver(cb)
      observers.push(x)
      return x
    },
  }
  const onLoad = (fn) => (document.readyState === 'complete' ? T.timeout(fn, 0) : window.addEventListener('load', fn, L()))
  const stop = () => {
    state.alive = false
    ac.abort()
    timeouts.forEach(clearTimeout)
    intervals.forEach(clearInterval)
    observers.forEach((o) => o.disconnect())
  }
  return { L, T, onLoad, state, stop }
}

/**
 * الصفحة الحالية: الرأس، القائمة، الأقسام، الأسفل. تخدم بعد كلّ تبديل صفحة، وترجع اللي يسكّرها.
 */
export function runDesign() {
  const { L, T, onLoad, state, stop } = makeRun()
  const closers = []
  const cleanup = () => {
    closers.forEach((fn) => {
      try { fn() } catch {}
    })
    stop()
  }
  Object.defineProperty(cleanup, 'alive', { get: () => state.alive })
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const motion = !reduce && finePointer;
    // V4: قسم ناقص (معطيات فارغة، غلطة رسم) ما يطيّحش الحركات الكلّ — قبل، $$(…, null) يرمي ويطفّي الصفحة
    const $ = (s, el = document) => (el ? el.querySelector(s) : null);
    const $$ = (s, el = document) => (el ? [...el.querySelectorAll(s)] : []);
    const pad = (n) => String(n).padStart(2, '0');
    /* restart a CSS animation (used for the number / caption swaps) */
    const swap = (el, text) => {
      if (!el) return;
      el.textContent = text;
      el.classList.remove('is-swap');
      void el.offsetWidth;
      el.classList.add('is-swap');
    };
    /* run fn(true/false) when el enters / leaves the screen */
    const watch = (el, fn, margin = '0px') => {
      if (!el || !('IntersectionObserver' in window)) { fn(true); return; }
      T.io(([en]) => fn(en.isIntersecting), { rootMargin: margin }).observe(el);
    };

    /* «always open at the top»: Next (and BackArrow) already do it on every page change */

    const header = $('.site-header');
    if (!header) return cleanup;
    const hero = $('.hero');
    const toTop = $('.to-top');

    /* ---------- scroll: header state, hero parallax, back-to-top, ribbon speed ---------- */
    let ticking = false;
    let lastY = window.scrollY;
    let ribbonBoost = 0; // extra ribbon speed from scrolling (px/s)
    let loopBoost = 0;   // same idea for the endless logo / tag rows
    const onScroll = () => {
      const y = window.scrollY;
      ribbonBoost = Math.max(-900, Math.min(900, ribbonBoost + (y - lastY) * 9));
      loopBoost = Math.min(1200, loopBoost + Math.abs(y - lastY) * 6);
      lastY = y;
      if (ticking) return;
      ticking = true;
      T.raf(() => {
        const sy = window.scrollY;
        header.classList.toggle('is-scrolled', sy > 24);
        if (toTop) toTop.classList.toggle('is-visible', sy > 700);
        if (!reduce && hero && sy < hero.offsetHeight + 200) hero.style.setProperty('--sy', String(Math.round(sy)));
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, L({ passive: true }));
    onScroll();
    if (toTop) toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }), L());

    /* ---------- header: pill that slides under the hovered link ---------- */
    const navLinks = $('.nav-links');
    const pill = $('.nav-pill', navLinks);
    const dd = $('.dd');
    const ddBtn = $('.dd-btn', dd);
    const pillTo = (el) => {
      const r = el.getBoundingClientRect();
      const p = navLinks.getBoundingClientRect();
      const first = !navLinks.classList.contains('has-pill');
      if (first) pill.style.transition = 'opacity .3s'; // appear in place, don't slide in from the side
      navLinks.style.setProperty('--nx', `${(r.left - p.left).toFixed(1)}px`);
      navLinks.style.setProperty('--pw', `${r.width.toFixed(1)}px`);
      if (first) { void pill.offsetWidth; pill.style.transition = ''; }
      navLinks.classList.add('has-pill');
    };
    const pillOff = () => { if (!dd.classList.contains('open') && !navLinks.matches(':hover')) navLinks.classList.remove('has-pill'); };
    $$(':scope > a, .dd-btn', navLinks).forEach((el) => {
      el.addEventListener('pointerenter', () => pillTo(el), L());
      el.addEventListener('focus', () => pillTo(el), L());
      el.addEventListener('blur', () => T.timeout(pillOff, 0), L());
    });
    navLinks.addEventListener('pointerleave', pillOff, L());

    /* ---------- "اكتشف" dropdown ---------- */
    const setDD = (open) => {
      dd.classList.toggle('open', open);
      ddBtn.setAttribute('aria-expanded', String(open));
      if (open) pillTo(ddBtn); else pillOff();
    };
    let hoverOpenedAt = 0;
    ddBtn.addEventListener('click', () => {
      if (Date.now() - hoverOpenedAt < 600) return; // the hover just opened it: keep it open
      setDD(!dd.classList.contains('open'));
    }, L());
    if (finePointer) {
      let t;
      dd.addEventListener('pointerenter', () => {
        clearTimeout(t);
        if (!dd.classList.contains('open')) hoverOpenedAt = Date.now();
        setDD(true);
      }, L());
      dd.addEventListener('pointerleave', () => { t = T.timeout(() => setDD(false), 180); }, L());
    }
    document.addEventListener('click', (e) => { if (!dd.contains(e.target)) setDD(false); }, L());

    /* ---------- mobile menu: opens as a circle growing from the menu button ---------- */
    const toggle = $('.nav-toggle');
    const menu = $('#mobile-menu');
    menu.inert = true;
    const setMenu = (open) => {
      const r = toggle.getBoundingClientRect();
      menu.style.setProperty('--ox', `${Math.round(r.left + r.width / 2)}px`);
      menu.style.setProperty('--oy', `${Math.round(r.top + r.height / 2)}px`);
      menu.classList.toggle('is-open', open);
      menu.inert = !open;
      header.classList.toggle('menu-open', open);
      document.body.classList.toggle('no-scroll', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? toggle.dataset.closeLabel : toggle.dataset.openLabel);
      $('use', toggle).setAttribute('href', iconHref(open ? 'close' : 'menu'));
    };
    toggle.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')), L());
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); }, L());
    closers.push(() => { if (menu.classList.contains('is-open')) setMenu(false); setDD(false); });
    // القائمة تتلمّ تحت 1100 (وفي الفرنسي تحت 1300، كلماتو أطول — styles/ds-extra.css)
    const wide = () => window.innerWidth > (document.documentElement.dir === 'ltr' ? 1300 : 1100);
    window.addEventListener('resize', () => { if (wide() && menu.classList.contains('is-open')) setMenu(false); }, L());

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (dd.classList.contains('open')) { setDD(false); ddBtn.focus(); }
      if (menu.classList.contains('is-open')) { setMenu(false); toggle.focus(); }
    }, L());

    /* ---------- hero: the photo drifts slightly with the cursor ---------- */
    if (motion && hero) {
      let raf;
      hero.addEventListener('pointermove', (e) => {
        const r = hero.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        cancelAnimationFrame(raf);
        raf = T.raf(() => {
          hero.style.setProperty('--px', ((x / r.width) * 2 - 1).toFixed(3));
          hero.style.setProperty('--py', ((y / r.height) * 2 - 1).toFixed(3));
        });
      }, L());
      hero.addEventListener('pointerleave', () => {
        hero.style.setProperty('--px', '0');
        hero.style.setProperty('--py', '0');
      }, L());
    }

    /* ---------- hero slideshow: the next photo is laid brick by brick ----------
       Photos (AVIF + WebP srcsets), captions and framing live on the .hs-bar buttons in index.html.
       Time per photo: --slide-ms in style.css. */
    const slides = $('.hero-slides');
    const bars = $$('.hs-bar');
    const heroImg = $('.hero-img');
    const canvas = $('.hero-bricks');
    if (slides && bars.length && heroImg && canvas) {
      const nowEl = $('.hs-now', slides);
      const capEl = $('.hs-cap span', slides);
      // use AVIF when the browser picked AVIF for the first photo, else WebP; the browser picks the size
      const setFor = (bar) => ((heroImg.currentSrc || '').includes('.avif') ? bar.dataset.avif : bar.dataset.webp);
      // pick one file from the srcset ourselves: an <img> loaded through srcset reports a "density-corrected"
      // size, which made the brick canvas frame the photo differently from the real image (the photo jumped)
      const urlFor = (bar) => {
        const list = setFor(bar).split(',').map((c) => c.trim().split(/\s+/))
          .map(([u, w]) => ({ u, w: parseInt(w, 10) })).sort((a, b) => a.w - b.w);
        // a phone shows only the middle of the photo: 1200 is enough, the 1920 file is for wide screens
        const need = canvas.clientWidth <= 640 ? Math.min(1200, canvas.clientHeight * 1.8 * (window.devicePixelRatio || 1)) : Math.max(canvas.clientWidth, canvas.clientHeight * 1.6) * Math.min(window.devicePixelRatio || 1, 2);
        return (list.find((c) => c.w >= need) || list[list.length - 1]).u;
      };
      const cache = new Map();
      const load = (url) => {
        if (!cache.has(url)) {
          cache.set(url, new Promise((res, rej) => {
            const im = new Image();
            im.decoding = 'async';
            im.onload = () => res(im);
            im.onerror = rej;
            im.src = url;
          }));
        }
        return cache.get(url);
      };
      const ctx = canvas.getContext('2d');
      const easeOut = (t) => 1 - Math.pow(1 - t, 3);

      const layBricks = (im, pos) => new Promise((resolve) => {
        const W = canvas.clientWidth;
        const H = canvas.clientHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        // same framing as object-fit: cover + object-position
        const [px, py] = (pos || '50% 50%').split(/\s+/).map((v) => parseFloat(v) / 100);
        const s = Math.max(W / im.naturalWidth, H / im.naturalHeight);
        const ox = (W - im.naturalWidth * s) * px;
        const oy = (H - im.naturalHeight * s) * py;
        const rows = W < 600 ? 6 : 7;
        const bh = H / rows;
        const bw = bh * 2.2;
        const bricks = [];
        for (let r = 0; r < rows; r++) {
          for (let x = r % 2 ? -bw / 2 : 0; x < W; x += bw) {
            const x0 = Math.max(0, x);
            const x1 = Math.min(W, x + bw);
            if (x1 - x0 < 1) continue;
            bricks.push({
              x: x0, y: r * bh, w: x1 - x0, h: bh,
              // bottom row first, right to left, with a little randomness
              d: (rows - 1 - r) * 0.075 + (1 - (x0 + x1) / 2 / W) * 0.22 + Math.random() * 0.06,
            });
          }
        }
        const DUR = 0.55;
        const total = Math.max(...bricks.map((b) => b.d)) + DUR;
        let t0 = 0;
        const frame = (now) => {
          if (!t0) t0 = now;
          const t = (now - t0) / 1000;
          ctx.clearRect(0, 0, W, H);
          for (const b of bricks) {
            const p = Math.min(1, Math.max(0, (t - b.d) / DUR));
            if (p <= 0) continue;
            const e = easeOut(p);
            const sc = 0.9 + 0.1 * e;
            const o = 0.6; // overlap so no seams show between finished bricks
            ctx.save();
            ctx.globalAlpha = Math.min(1, p * 2.5);
            ctx.translate(b.x + b.w / 2, b.y + b.h / 2 - (1 - e) * b.h * 0.5);
            ctx.scale(sc, sc);
            ctx.drawImage(im, (b.x - o - ox) / s, (b.y - o - oy) / s, (b.w + 2 * o) / s, (b.h + 2 * o) / s,
              -b.w / 2 - o, -b.h / 2 - o, b.w + 2 * o, b.h + 2 * o);
            if (p < 1) { // yellow glint on a freshly laid brick
              ctx.globalAlpha = (1 - p) * 0.9;
              ctx.strokeStyle = '#F6C324';
              ctx.lineWidth = 2 / sc;
              ctx.strokeRect(-b.w / 2 + 1, -b.h / 2 + 1, b.w - 2, b.h - 2);
            }
            ctx.restore();
          }
          if (t < total) T.raf(frame); else resolve();
        };
        T.raf(frame);
      });

      let cur = 0;
      let busy = false;
      const show = async (n, animate = true) => {
        if (busy || n === cur) return;
        busy = true;
        const bar = bars[n];
        const pos = bar.dataset.pos || '50% 50%';
        let im;
        try { im = await load(urlFor(bar)); } catch { busy = false; return; }
        bars.forEach((b, i) => {
          b.classList.remove('is-on');
          b.classList.toggle('is-done', i < n);
          b.removeAttribute('aria-current');
        });
        bar.setAttribute('aria-current', 'true');
        if (!reduce) bar.classList.add('is-on'); // the bar fills while this photo is up
        swap(nowEl, pad(n + 1));
        swap(capEl, bar.dataset.cap || '');
        if (animate && !reduce) await layBricks(im, pos);
        // show exactly the file the canvas used (already downloaded)
        $$('source', heroImg.parentElement).forEach((el) => el.remove());
        heroImg.removeAttribute('srcset');
        heroImg.removeAttribute('sizes');
        heroImg.src = im.src;
        heroImg.style.objectPosition = pos;
        try { await heroImg.decode(); } catch { /* shown anyway */ }
        heroImg.classList.remove('is-slide');
        void heroImg.offsetWidth;
        heroImg.classList.add('is-slide');
        T.raf(() => {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        });
        cur = n;
        busy = false;
        preloadNext();
      };
      // fetch only the photo that comes next, while this one is up (not all of them at once: phones pay for every byte)
      const preloadNext = () => load(urlFor(bars[(cur + 1) % bars.length])).catch(() => {});

      bars.forEach((b, i) => b.addEventListener('click', () => show(i), L()));
      bars[0].setAttribute('aria-current', 'true');

      if (!reduce) {
        // when a bar has filled, lay the next photo
        slides.addEventListener('animationend', (e) => {
          if (e.animationName === 'ds-fillBar' && e.target.closest('.hs-bar') === bars[cur]) show((cur + 1) % bars.length);
        }, L());
        // start the first timer once the entrance animation has played
        bars[0].classList.remove('is-on');
        T.timeout(() => bars[0].classList.add('is-on'), 1800);
        // pause while the hero is off screen or the tab is hidden
        let heroVisible = true;
        const sync = () => slides.classList.toggle('is-paused', !heroVisible || document.hidden);
        watch(hero, (v) => { heroVisible = v; sync(); });
        document.addEventListener('visibilitychange', sync, L());
      }
      // fetch the second photo once the page has loaded; each later one is fetched while the one before it shows
      onLoad(() => T.timeout(preloadNext, 600));
    }

    /* ---------- ribbons: two marquees that react to scroll speed ---------- */
    const ribbons = $('.ribbons');
    if (ribbons) {
      const tracks = $$('.rb-track', ribbons).map((el) => ({ el, html: el.innerHTML, dir: Number(el.dataset.dir) || 1, x: 0, period: 0 }));
      // السرعة (06/12/2026): قيسة وحدة لكلّ شريط والنسخ الكلّ في كتبة وحدة (قبل: قيسة بعد كلّ نسخة، كلّ وحدة تعاود
      // ترتيب الصفحة الكلّ). وكي الخطوط توصل وما تبدّل شيء، ما يتعاود شيء. نفس عدد النسخ كيف قبل.
      const build = (force) => {
        tracks.forEach((t) => {
          const fill = t.el.parentElement.clientWidth;
          if (!force && t.period && fill === t.fill && Math.abs(t.el.children[t.count].offsetLeft - t.el.children[0].offsetLeft - t.period) < 0.5) return;
          t.el.innerHTML = t.html;
          const set = [...t.el.children];
          t.count = set.length;
          t.fill = fill;
          t.period = 0;
          if (!set.length) return;
          const copy = () => { const f = document.createDocumentFragment(); set.forEach((n) => f.appendChild(n.cloneNode(true))); return f; };
          t.el.appendChild(copy());
          t.period = t.el.children[set.length].offsetLeft - set[0].offsetLeft;
          // copy the words until the band is covered twice over
          const copies = t.period > 0 ? Math.min(12, Math.ceil((fill + t.period) / t.period)) : 1;
          if (copies > 1) { const f = document.createDocumentFragment(); for (let i = 1; i < copies; i++) f.appendChild(copy()); t.el.appendChild(f); }
          t.x = -Math.random() * t.period;
          t.el.style.transform = `translate3d(${t.x}px,0,0)`;
        });
      };
      build(true);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => state.alive && build(false));
      let rw = window.innerWidth;
      window.addEventListener('resize', () => { if (window.innerWidth !== rw) { rw = window.innerWidth; build(true); } }, L());

      if (!reduce) {
        let raf = 0;
        let last = 0;
        const tick = (now) => {
          const dt = Math.min(0.05, (now - (last || now)) / 1000);
          last = now;
          ribbonBoost *= Math.pow(0.03, dt); // scroll boost fades out
          const speed = 70 + ribbonBoost;    // px per second
          tracks.forEach((t) => {
            if (!t.period) return;
            t.x -= t.dir * speed * dt;
            t.x = ((t.x % t.period) - t.period) % t.period; // keep it in (-period, 0]
            t.el.style.transform = `translate3d(${t.x.toFixed(2)}px,0,0)`;
          });
          raf = T.raf(tick);
        };
        watch(ribbons, (v) => {
          cancelAnimationFrame(raf);
          last = 0;
          if (v) raf = T.raf(tick);
        }, '100px');
      }
    }

    /* ---------- endless rows (partner logos, project tags). The HTML holds ONE set; it is copied here until the row is
       covered with a whole set to spare, then moved in px by the exact width of one set: the seam can never show.
       data-loop = speed in px/s, data-dir = 1 (runs left) or -1 (runs right). Scrolling speeds the rows up,
       a pointer on a row eases it almost to a stop so a logo can be clicked. ---------- */
    const loops = $$('[data-loop]').map((el) => ({
      el, box: el.parentElement, html: el.innerHTML, speed: Number(el.dataset.loop) || 40, dir: Number(el.dataset.dir) || 1,
      x: 0, period: 0, k: 1, slow: false, seen: false,
    }));
    if (loops.length) {
      // السرعة (06/12/2026): قيسة وحدة لكلّ صفّ والنسخ الكلّ في كتبة وحدة. قبل، قيسة بعد كلّ نسخة (حتّى 40)، وكلّ
      // قيسة تعاود ترتيب الصفحة الكلّ، وثلاث مرّات (البداية، الخطوط، التحميل): 250–500 ms الصفحة الأولى واقفة بعد
      // كلّ ضغطة. توّا كي الخطوط ولّا التحميل ما يبدّلو العرض، النسخ والصور يقعدو كيما هوما. نفس عدد النسخ كيف قبل.
      const fit = (t, force) => {
        const room = t.box.clientWidth;
        if (!force && t.period && room === t.room && Math.abs(t.el.children[t.count].offsetLeft - t.el.children[0].offsetLeft - t.period) < 0.5) return;
        const phase = t.period ? t.x / t.period : -Math.random(); // keep the place on refit, random start the first time
        t.el.innerHTML = t.html;
        const set = [...t.el.children];
        t.count = set.length;
        t.room = room;
        t.period = 0;
        if (!set.length) return;
        const copy = () => {
          const f = document.createDocumentFragment();
          set.forEach((n) => {
            const c = n.cloneNode(true);
            c.setAttribute('aria-hidden', 'true');
            if (c.matches('a, button')) c.tabIndex = -1;
            f.appendChild(c);
          });
          return f;
        };
        t.el.appendChild(copy());
        t.period = t.el.children[set.length].offsetLeft - set[0].offsetLeft;
        // as many sets as cover the row with a whole set to spare (period × copies ≥ room + 4), at most 39
        const copies = t.period > 0 ? Math.min(39, Math.ceil((room + 4) / t.period)) : 1;
        if (copies > 1) { const f = document.createDocumentFragment(); for (let i = 1; i < copies; i++) f.appendChild(copy()); t.el.appendChild(f); }
        t.x = Math.max(-t.period, Math.min(0, phase * t.period));
        t.el.style.transform = `translate3d(${t.x.toFixed(2)}px,0,0)`;
      };
      const fitAll = (force) => loops.forEach((t) => fit(t, force));
      fitAll(true);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => state.alive && fitAll(false));
      onLoad(() => fitAll(false));
      let lw = window.innerWidth;
      window.addEventListener('resize', () => { if (window.innerWidth !== lw) { lw = window.innerWidth; fitAll(true); } }, L());

      if (!reduce) {
        let raf = 0;
        let last = 0;
        const tick = (now) => {
          const dt = Math.min(0.05, (now - (last || now)) / 1000);
          last = now;
          loopBoost *= Math.pow(0.04, dt);                    // scroll boost fades out
          const lift = 1 + Math.min(3, loopBoost / 300);
          let any = false;
          loops.forEach((t) => {
            if (!t.seen || !t.period) return;
            any = true;
            t.k += ((t.slow ? 0.12 : 1) - t.k) * Math.min(1, dt * 5); // ease in / out of the hover slow-down
            t.x -= t.dir * t.speed * t.k * lift * dt;
            t.x = ((t.x % t.period) - t.period) % t.period;  // keep it in (-period, 0]
            t.el.style.transform = `translate3d(${t.x.toFixed(2)}px,0,0)`;
          });
          raf = any ? T.raf(tick) : 0;
        };
        const wake = () => { if (!raf) { last = 0; raf = T.raf(tick); } };
        loops.forEach((t) => {
          watch(t.box, (v) => { t.seen = v; if (v) wake(); }, '80px');
          if (finePointer) {
            t.box.addEventListener('pointerenter', () => { t.slow = true; }, L());
            t.box.addEventListener('pointerleave', () => { t.slow = false; }, L());
          }
        });
      }
    }

    /* ---------- «لبنة بلبنة»: the card's numbers count up while the finished stages fill ---------- */
    const lbCard = $('.lb-card');
    if (lbCard && !reduce && 'IntersectionObserver' in window) {
      const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
      const nums = $$('[data-count]', lbCard).map((el) => ({ el, to: Number(el.dataset.count) || 0, final: el.textContent }));
      nums.forEach((n) => { n.el.textContent = '0'; });
      let started = false;
      watch(lbCard, (v) => {
        if (!v || started) return;
        started = true;
        const t0 = performance.now() + 1100;
        const step = (now) => {
          const p = Math.min(1, Math.max(0, (now - t0) / 1500));
          nums.forEach((n) => { n.el.textContent = p < 1 ? fmt(n.to * p) : n.final; });
          if (p < 1) T.raf(step);
        };
        T.raf(step);
      }, '0px 0px -80px 0px');
    }

    /* ---------- «شركاؤنا» and «قصص النجاح» (10/12/2026): the numbers count up as their block comes in; the work strip drifts ---------- */
    // the partners' total and each family's number (#shuraka), the stories' real figures (#nijah); each keeps its width
    // (min-width in ch, tabular digits: home-families.css, home-stories.css), so nothing moves (CLS 0)
    if (!reduce && 'IntersectionObserver' in window) {
      $$('#shuraka .pn-head, #shuraka .pnf-fam, #nijah .nj-stats').forEach((block) => {
        const nums = $$('[data-count]', block).map((el) => ({ el, to: Number(el.dataset.count) || 0, final: el.textContent })).filter((n) => n.to >= 2);
        if (!nums.length) return;
        const r = block.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) return; // already on screen: no flash back to 0
        nums.forEach((n) => { n.el.textContent = '0'; });
        let started = false;
        watch(block, (v) => {
          if (!v || started) return;
          started = true;
          const t0 = performance.now() + 250;
          const step = (now) => {
            const p = Math.min(1, Math.max(0, (now - t0) / 1100));
            nums.forEach((n) => { n.el.textContent = p < 1 ? String(Math.round(n.to * (1 - Math.pow(1 - p, 3)))) : n.final; });
            if (p < 1) T.raf(step);
          };
          T.raf(step);
        }, '0px 0px -60px 0px');
      });
    }
    /* ---------- «قصص النجاح» (10/12/2026): a phone's row of stories comes in whole; the photo fade runs only on screen ---------- */
    const storyRow = $('#nijah-cards');
    if (storyRow && 'IntersectionObserver' in window) {
      const storyCards = [...storyRow.children];
      // phones: the cards sit in one row that slides sideways; they come in together with the row, so a card peeking or
      // slid into view is never blank (alone, each would wait for 15 % of itself). Computers: each card on its own, as before
      watch(storyRow, (v) => {
        if (v && storyRow.scrollWidth > storyRow.clientWidth + 4) storyCards.forEach((li) => li.classList.add('is-in'));
      }, '0px 0px -10% 0px');
      // the fade (styles/v4/home-stories.css) pauses while its card is off screen, the row's own scroll included
      if (!reduce) storyCards.forEach((li) => watch(li, (v) => li.classList.toggle('is-on', v)));
    }

    // the strip drifts on its own in a seamless loop: the copy of the shots after the real ones (.pnf-dup, aria-hidden,
    // same images) shows only while it drifts, and one full set later it starts over unseen. It stops under the finger,
    // the mouse or the keyboard and drifts again 4 s after (as components/LoopTrack.tsx); not off screen, not in a hidden
    // tab, not for «less motion»; not when the real shots already fit (nothing to drift)
    const workStrip = $('#shuraka-work');
    if (workStrip && !reduce) {
      const rtl = getComputedStyle(workStrip).direction === 'rtl';
      const firstShot = $('li', workStrip);
      const firstCopy = $('.pnf-dup', workStrip);
      let seen = false;
      let held = false;
      let x = 0;
      let span = 0; // one full set of shots, gap included
      let last = 0;
      let raf = 0;
      let resume = 0;
      const measure = () => {
        if (!firstShot || !firstCopy) return 0;
        const a = firstShot.getBoundingClientRect();
        const b = firstCopy.getBoundingClientRect();
        return Math.abs(rtl ? a.right - b.right : b.left - a.left);
      };
      const tick = (now) => {
        raf = 0;
        const dt = Math.min(0.05, (now - (last || now)) / 1000);
        last = now;
        x += 22 * dt;
        if (x >= span) x -= span;
        workStrip.scrollLeft = rtl ? -Math.round(x) : Math.round(x);
        if (seen && !held && !document.hidden) raf = T.raf(tick);
      };
      const run = () => {
        if (raf || !seen || held || document.hidden) return;
        workStrip.classList.add('is-drift');
        span = measure();
        if (span <= workStrip.clientWidth || workStrip.scrollWidth - workStrip.clientWidth < span) {
          workStrip.classList.remove('is-drift');
          return;
        }
        x = Math.abs(workStrip.scrollLeft) % span;
        last = 0;
        raf = T.raf(tick);
      };
      const hold = () => { held = true; clearTimeout(resume); };
      const letGo = () => { clearTimeout(resume); resume = T.timeout(() => { held = false; run(); }, 4000); };
      workStrip.addEventListener('pointerenter', hold, L());
      workStrip.addEventListener('pointerdown', hold, L());
      workStrip.addEventListener('focusin', hold, L());
      workStrip.addEventListener('wheel', () => { hold(); letGo(); }, L({ passive: true }));
      workStrip.addEventListener('pointerleave', letGo, L());
      workStrip.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') letGo(); }, L());
      workStrip.addEventListener('pointercancel', letGo, L());
      workStrip.addEventListener('focusout', letGo, L());
      document.addEventListener('visibilitychange', run, L());
      window.addEventListener('resize', () => { if (raf) span = measure() || span; }, L({ passive: true }));
      watch(workStrip, (v) => { seen = v; run(); });
    }

    /* ---------- projects: each card leans toward the cursor, with a soft light on it ---------- */
    if (motion) {
      $$('.pj-card').forEach((card) => {
        let raf;
        card.addEventListener('pointermove', (e) => {
          cancelAnimationFrame(raf);
          raf = T.raf(() => {
            const r = card.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width;
            const y = (e.clientY - r.top) / r.height;
            card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
            card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
            card.style.setProperty('--ry', `${((x - 0.5) * 5).toFixed(2)}deg`);
            card.style.setProperty('--rx', `${((0.5 - y) * 5).toFixed(2)}deg`);
          });
        }, L());
        card.addEventListener('pointerleave', () => {
          cancelAnimationFrame(raf);
          card.style.removeProperty('--rx');
          card.style.removeProperty('--ry');
        }, L());
      });
    }

    /* ---------- phases: expanding cards that play on their own ---------- */
    const phases = $('.phases');
    if (phases) {
      const cards = $$('.phx', phases);
      const nowEl = $('.ph-now b', phases);
      let active = Math.max(0, cards.findIndex((c) => c.classList.contains('is-active')));
      const setPhase = (n) => {
        n = (n + cards.length) % cards.length;
        if (n === active) return;
        active = n;
        cards.forEach((c, i) => {
          c.classList.toggle('is-active', i === n);
          $('.phx-hit', c).setAttribute('aria-pressed', String(i === n));
        });
        swap(nowEl, pad(n + 1));
      };
      cards.forEach((c, i) => $('.phx-hit', c).addEventListener('click', () => setPhase(i), L()));
      $('.ph-next', phases).addEventListener('click', () => setPhase(active + 1), L());
      $('.ph-prev', phases).addEventListener('click', () => setPhase(active - 1), L());

      if (!reduce) {
        $('.ph-cards', phases).addEventListener('animationend', (e) => {
          if (e.animationName === 'ds-fillBar' && e.target.closest('.phx') === cards[active]) setPhase(active + 1);
        }, L());
        let visible = false;
        const sync = () => phases.classList.toggle('is-paused', !visible || document.hidden);
        sync();
        watch(phases, (v) => { visible = v; sync(); }, '0px 0px -20% 0px');
        document.addEventListener('visibilitychange', sync, L());
      } else {
        phases.classList.add('is-paused');
      }
    }

    /* ---------- journey: one step opens at a time; its bar fills, then the next opens ----------
       Time per step: --jr-ms in style.css (default 3.4 s). */
    const journey = $('.journey');
    if (journey) {
      const items = $$('.jr-item', journey);
      const icons = $$('.jr-icons .ic3d', journey);
      const dots = $$('.jr-dots i', journey);
      const big = $('.jr-big b', journey);
      const cur = $('.jr-cur', journey);
      let at = 0;
      const open = (n) => {
        n = (n + items.length) % items.length;
        if (n === at) return;
        at = n;
        items.forEach((it, i) => {
          it.classList.toggle('is-on', i === n);
          $('.jr-btn', it).setAttribute('aria-expanded', String(i === n));
        });
        icons.forEach((im, i) => im.classList.toggle('is-on', i === n));
        dots.forEach((d, i) => { d.classList.toggle('is-done', i <= n); d.classList.toggle('is-cur', i === n); });
        swap(big, pad(n + 1));
        swap(cur, pad(n + 1));
      };
      dots[0] && dots[0].classList.add('is-cur');
      items.forEach((it, i) => $('.jr-btn', it).addEventListener('click', () => open(i), L()));
      if (!reduce) {
        journey.addEventListener('animationend', (e) => {
          if (e.animationName === 'ds-jrFill' && e.target.closest('.jr-item') === items[at]) open(at + 1);
        }, L());
        // pause while off screen or the tab is hidden (hover pauses it in CSS)
        let seen = false;
        const sync = () => journey.classList.toggle('is-paused', !seen || document.hidden);
        sync();
        watch(journey, (v) => { seen = v; sync(); });
        document.addEventListener('visibilitychange', sync, L());
      }
    }

    /* ---------- team: the project passes from role to role ----------
       The yellow line under the active role fills (it is the timer, --tm-ms in style.css); when it reaches the
       next dot, that role lights up. After the last one the keys light up, then it starts again. Hover pauses it. */
    const team = $('.team');
    if (team) {
      const steps = $$('.tm-step', team);
      const list = $('.tm-steps', team);
      let at = 0;
      let again = 0;
      const set = (n) => {
        clearTimeout(again);
        at = n;
        steps.forEach((s, i) => { s.classList.toggle('is-on', i === n); s.classList.toggle('is-done', i < n); });
        team.classList.toggle('is-end', n >= steps.length);
        list.style.setProperty('--at', Math.min(n, steps.length - 1));
      };
      if (reduce) {
        set(steps.length);               // no movement: every line full, keys lit
      } else {
        list.addEventListener('animationend', (e) => {
          if (!e.animationName.startsWith('ds-tmFill') || !steps[at] || !steps[at].contains(e.target)) return;
          if (at < steps.length - 1) { set(at + 1); return; }
          set(steps.length);
          again = T.timeout(() => set(0), 1800);
        }, L());
        if (motion) steps.forEach((s, i) => s.addEventListener('pointerenter', () => { if (i !== at) set(i); }, L()));
        let seen = false;
        const sync = () => team.classList.toggle('is-paused', !seen || document.hidden);
        sync();
        watch(team, (v) => { seen = v; sync(); });
        document.addEventListener('visibilitychange', sync, L());
      }
    }

    /* ---------- offers «واجهة الشركاء»: tabs by space; the active tab's line fills, then the next space shows by itself.
       A pointer or keyboard focus on the products pauses it; it only runs while the section is on screen. ---------- */
    const offers = $('.offers');
    if (offers && $('.of-tab', offers)) {
      const bar = $('.of-tabs', offers);
      const tabs = $$('.of-tab', offers);
      const grid = $('.of-grid', offers);
      const items = $$('.of-item', grid);
      const body = $('.of-body', offers);
      let at = 0;
      let seen = false;
      let hover = false;
      const show = (n, focus, first) => {
        at = (n + tabs.length) % tabs.length;
        const k = tabs[at].dataset.k;
        tabs.forEach((t) => t.classList.remove('is-on'));
        void bar.offsetWidth; // restart the timer line even when the same tab is picked again
        tabs.forEach((t, i) => {
          const on = i === at;
          t.classList.toggle('is-on', on);
          t.setAttribute('aria-selected', String(on));
          t.tabIndex = on ? 0 : -1;
        });
        let j = 0;
        items.forEach((li) => {
          const on = k === 'all' ? li.dataset.pick === '1' : li.dataset.k === k;
          li.hidden = !on;
          if (on) li.style.setProperty('--j', String(j++));
        });
        if (!first) { grid.classList.remove('is-swap'); void grid.offsetWidth; grid.classList.add('is-swap'); }
        // keep the active tab visible inside the scrolling tab bar (phones) without moving the page
        const r = tabs[at].getBoundingClientRect();
        const b = bar.getBoundingClientRect();
        if (r.left < b.left || r.right > b.right) {
          bar.scrollBy({ left: r.left < b.left ? r.left - b.left - 12 : r.right - b.right + 12, behavior: reduce ? 'auto' : 'smooth' });
        }
        if (focus) tabs[at].focus();
      };
      const sync = () => offers.classList.toggle('is-paused', reduce || !seen || hover || document.hidden);
      tabs.forEach((t, i) => {
        t.addEventListener('click', () => show(i), L());
        t.addEventListener('keydown', (e) => {
          const step = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0; // RTL: left = next
          if (step) { e.preventDefault(); show(at + step, true); }
        }, L());
      });
      bar.addEventListener('animationend', (e) => { if (e.animationName === 'ds-ofFill' && !reduce) show(at + 1); }, L());
      body.addEventListener('pointerenter', () => { hover = true; sync(); }, L());
      body.addEventListener('pointerleave', () => { hover = false; sync(); }, L());
      body.addEventListener('focusin', () => { hover = true; sync(); }, L());
      body.addEventListener('focusout', () => { hover = false; sync(); }, L());
      offers.classList.add('is-paused');
      show(0, false, true);
      watch(offers, (v) => { seen = v; sync(); }, '-20% 0px');
      document.addEventListener('visibilitychange', sync, L());
    }

    /* ---------- call band: the engineer rises onto his disc; he and the floating icons follow the cursor a little ---------- */
    const ctaBand = $('.cta-band');
    const ctaStage = $('.cta-stage');
    if (ctaBand && ctaStage) {
      watch(ctaStage, (v) => { if (v) ctaBand.classList.add('is-on'); }, '0px 0px -80px 0px');
      if (motion) {
        let raf = 0;
        ctaBand.addEventListener('pointermove', (e) => {
          cancelAnimationFrame(raf);
          raf = T.raf(() => {
            const r = ctaBand.getBoundingClientRect();
            ctaStage.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
            ctaStage.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
          });
        }, L());
        ctaBand.addEventListener('pointerleave', () => { ctaStage.style.setProperty('--px', '0'); ctaStage.style.setProperty('--py', '0'); }, L());
      }
    }

    /* ---------- start page (commencer.html): the 7 "how it goes" steps light up one after the other ---------- */
    const tl = $('.st-tl');
    if (tl) {
      const steps = $$('li', tl);
      const dotMid = (li) => { const d = $('.st-n', li); return d.offsetTop + d.offsetHeight / 2; };
      let at = 0;
      let timer = 0;
      let seen = false;
      let hover = false;
      const light = (n) => {
        at = (n + steps.length) % steps.length;
        steps.forEach((li, i) => { li.classList.toggle('is-on', i === at); li.classList.toggle('is-done', i < at); });
        tl.style.setProperty('--top', `${dotMid(steps[0])}px`);
        tl.style.setProperty('--end', `${dotMid(steps[steps.length - 1])}px`);
        tl.style.setProperty('--fill', `${dotMid(steps[at])}px`);
      };
      const sync = () => {
        clearInterval(timer);
        if (seen && !hover && !document.hidden && !reduce) timer = T.interval(() => light(at + 1), 2600);
      };
      light(0);
      if (finePointer) steps.forEach((li, i) => li.addEventListener('pointerenter', () => light(i), L()));
      tl.addEventListener('pointerenter', () => { hover = true; sync(); }, L());
      tl.addEventListener('pointerleave', () => { hover = false; sync(); }, L());
      window.addEventListener('resize', () => light(at), L());
      watch(tl, (v) => { seen = v; sync(); });
      document.addEventListener('visibilitychange', sync, L());
    }

    /* ---------- magnetic buttons ---------- */
    if (motion) {
      $$('.magnetic').forEach((el) => {
        el.addEventListener('pointermove', (e) => {
          const r = el.getBoundingClientRect();
          const dx = e.clientX - (r.left + r.width / 2);
          const dy = e.clientY - (r.top + r.height / 2);
          el.style.translate = `${(dx * 0.18).toFixed(1)}px ${(dy * 0.3).toFixed(1)}px`;
        }, L());
        el.addEventListener('pointerleave', () => { el.style.translate = ''; }, L());
      });
    }

    /* ---------- reveal on scroll (sections + single items) ---------- */
    const targets = $$('[data-animate], [data-reveal]');
    if ('IntersectionObserver' in window && !reduce) {
      root.classList.add('anim-ready');
      const io = T.io((entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
        });
      }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
      targets.forEach((el) => io.observe(el));
    }

    /* ---------- footer: yellow light follows the cursor over the big wordmark ---------- */
    // V4 (07/12/2026): the wordmark can sit outside `.site-footer` (the home page crashed on a null here)
    const word = $('.ft-word-in');
    const wordArea = word && (word.closest('.site-footer') || word.parentElement);
    if (motion && word && wordArea) {
      let raf;
      wordArea.addEventListener('pointermove', (e) => {
        cancelAnimationFrame(raf);
        raf = T.raf(() => {
          const r = word.getBoundingClientRect();
          word.style.setProperty('--fx', `${Math.round(e.clientX - r.left)}px`);
          word.style.setProperty('--fy', `${Math.round(e.clientY - r.top)}px`);
        });
      }, L());
    }

    /* ---------- footer: copy the phone number or the email ---------- */
    $$('.fc-copy').forEach((btn) => {
      const label = $('span', btn);
      const text = label.textContent;
      let back = 0;
      btn.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(btn.dataset.copy); } catch (err) { return; }
        btn.classList.add('is-done');
        label.textContent = btn.dataset.done || 'تنسخ';
        clearTimeout(back);
        back = T.timeout(() => { btn.classList.remove('is-done'); label.textContent = text; }, 1800);
      }, L());
    });

    /* ---------- footer year ---------- */
    $$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

  /* ---------- homepage «كيفاش يعمل البرنامج؟» (.hw): three steps drive one live example on a small screen.
     While the section is on screen the steps play on their own (a yellow ring times each one; hover or focus pauses it);
     once you pick a step yourself, it stays on that step. ---------- */
  {
      const hw = document.querySelector('[data-hw]');
      if (hw) {
      const tabs = [...hw.querySelectorAll('[data-hw-tab]')];
      const views = [...hw.querySelectorAll('[data-hw-view]')];
      const screen = hw.querySelector('[data-hw-screen]');
      const say = hw.querySelector('[data-hw-say]');
      const costEl = hw.querySelector('[data-hw-cost]');
      const leftEl = hw.querySelector('[data-hw-left]');
      const doneEl = hw.querySelector('[data-hw-done]');
      // أرقام المثال من الصفحة (إعداد «لبنة بلبنة» في الإدارة)؛ أرقام التصميم كي ما فمّاش
      const COST = Number(hw.dataset.cost) || 6900;
      const LEFT = Number(hw.dataset.left) || 6060;
      const DONE = Number(hw.dataset.done) || 4;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const tabsBox = hw.querySelector('.hw-tabs');

      // a sentence as word spans, so the CSS can bring them in one by one
      const words = (el, text) => {
        el.textContent = '';
        text.trim().split(/\s+/).forEach((w, i) => {
          if (i) el.append(' ');
          const s = document.createElement('span');
          s.className = 'hw-w';
          s.style.setProperty('--w', i);
          s.textContent = w;
          el.append(s);
        });
      };
      tabs.forEach((t) => { const p = t.querySelector('.hw-p > span'); if (p) words(p, p.textContent); });

      // the yellow line along the thread, and (tablets and phones) the white card that glides to the chosen step
      const thread = document.createElement('span');
      thread.className = 'hw-thread';
      thread.setAttribute('aria-hidden', 'true');
      thread.append(document.createElement('i'));
      const glide = document.createElement('span');
      glide.className = 'hw-glide';
      glide.setAttribute('aria-hidden', 'true');
      tabsBox.prepend(thread, glide);
      hw.classList.add('has-glide');
      const place = () => {
        const k = Math.max(cur, 0);
        const t = tabs[k];
        tabsBox.style.setProperty('--gx', `${t.offsetLeft}px`);
        tabsBox.style.setProperty('--gy', `${t.offsetTop}px`);
        tabsBox.style.setProperty('--gw', `${t.offsetWidth}px`);
        tabsBox.style.setProperty('--gh', `${t.offsetHeight}px`);
        tabsBox.style.setProperty('--p', k / (tabs.length - 1));
      };
      const nb = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
      let cur = -1;
      let timers = [];
      let auto = !reduce;
      let seen = false;
      let visible = false;
      let held = false;

      const count = (el, from, to, ms) => {
        if (!el) return;
        const run = {};
        el.hwRun = run;
        if (reduce) { el.textContent = nb(to); return; }
        const t0 = performance.now();
        const step = (t) => {
          if (el.hwRun !== run) return;
          const p = Math.min(1, (t - t0) / ms);
          el.textContent = nb(from + (to - from) * (1 - (1 - p) ** 3));
          if (p < 1) T.raf(step);
        };
        T.raf(step);
      };
      const setDone = (n, bump) => {
        doneEl.textContent = n;
        const box = doneEl.closest('.hw-done');
        box.classList.remove('is-bump');
        if (bump && !reduce) { void box.offsetWidth; box.classList.add('is-bump'); }
      };

      const show = (k, focus) => {
        if (k === cur) return;
        cur = k;
        timers.forEach(clearTimeout);
        timers = [];
        tabs.forEach((t, i) => {
          const on = i === k;
          t.classList.toggle('is-on', on);
          t.setAttribute('aria-selected', String(on));
          t.tabIndex = on ? 0 : -1;
        });
        views.forEach((v, i) => v.classList.toggle('is-on', i === k));
        screen.dataset.step = k;
        screen.setAttribute('aria-labelledby', tabs[k].id);
        screen.classList.remove('is-paid');
        leftEl.hwRun = null;
        leftEl.textContent = nb(LEFT);
        setDone(DONE);
        if (say) words(say, tabs[k].querySelector('.hw-p').textContent);
        place();
        if (k === 1) count(costEl, 0, COST, 1100);
        if (k === 2) {
          timers.push(T.timeout(() => {
            screen.classList.add('is-paid');
            count(leftEl, LEFT, COST, 600);
            setDone(DONE + 1, true);
          }, reduce ? 0 : 2400));
        }
        if (focus) tabs[k].focus();
      };

      place();
      if ('ResizeObserver' in window) T.ro(place).observe(tabsBox);
      document.fonts?.ready.then(() => state.alive && place());

      const sync = () => hw.classList.toggle('is-run', auto && visible && !held);
      const stopAuto = () => { auto = false; hw.classList.remove('is-auto', 'is-run'); };
      if (auto) hw.classList.add('is-auto');

      // the ring of the chosen step ran out: next step (and round again)
      hw.addEventListener('animationend', (e) => {
        if (e.animationName !== 'ds-hwRing' || !auto) return;
        show((cur + 1) % tabs.length);
      }, L());

      tabs.forEach((t, i) => t.addEventListener('click', () => { stopAuto(); show(i); }, L()));
      hw.querySelector('[role="tablist"]').addEventListener('keydown', (e) => {
        const rtl = getComputedStyle(hw).direction === 'rtl';
        const moves = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowDown: 1, ArrowUp: -1 };
        let k = null;
        if (e.key in moves) k = (cur + moves[e.key] + tabs.length) % tabs.length;
        else if (e.key === 'Home') k = 0;
        else if (e.key === 'End') k = tabs.length - 1;
        if (k === null) return;
        e.preventDefault();
        stopAuto();
        show(k, true);
      }, L());

      // pause while the pointer or focus is inside
      hw.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { held = true; sync(); } }, L());
      hw.addEventListener('pointerleave', () => { held = false; sync(); }, L());
      hw.addEventListener('focusin', () => { held = true; sync(); }, L());
      hw.addEventListener('focusout', (e) => { if (!hw.contains(e.relatedTarget)) { held = false; sync(); } }, L());

      if (!('IntersectionObserver' in window)) { show(0); } else {
      // start fresh the first time it comes on screen, so the first view plays in front of you
      views[0].classList.remove('is-on');
      T.io(([en]) => {
        visible = en.isIntersecting;
        if (visible && !seen) { seen = true; show(0); }
        sync();
      }, { threshold: 0.35 }).observe(hw);
      }
      }

  }
  return cleanup
}

/**
 * «الورقة» (the sheet): رحلة جانبية تتحلّ فوق الصفحة عوض ما تخرج منها — لوحة جانبية في الشاشات العريضة،
 * ورقة من تحت على التليفون، والصفحة اللي وراها تحفظ كلّ ما كتبو الحريف.
 *  - في صفحة مسار (simulateur، commencer، choix، brique-par-brique)، رابط في المحتوى لصفحة جانبية يتحلّ هنا؛
 *  - [data-peek] على رابط ولّا على اللي فيه يفرضها، و[data-no-peek] يخلّي التبديل العادي؛
 *  - الصفحات اللي تتحلّ داخلها تتحمّل بـ?embed=1: الرأس والأسفل يتخبّاو (html.is-embed)؛
 *  - سكريبتات الصفحات تنجّم تورّي محتواها: window.ALB_SHEET.open({ kicker, title, node }).
 * تتركّب مرّة وحدة للموقع.
 */
let sheetInstalled = false
export function installSheet() {
  if (sheetInstalled || typeof window === 'undefined') return
  sheetInstalled = true
  const { L, T } = makeRun()
  const W = words()
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const SIDE = /^\/(?:ar|fr)\/(?:partenaires(?:\/[^/]+)?|choix(?:\/[^/]+)?|realisations(?:\/[^/]+)?|publicite|brique-par-brique|presentation|etapes)\/?$/;
    const FLOW = /^\/(?:ar|fr)\/(?:simulateur|commencer|choix|brique-par-brique)(?:\/|$)/;
    const TOP = /^\/(?:ar|fr)(?:\/(?:commencer|simulateur)(?:\/.*)?)?\/?$/; // inside the sheet, these leave it
    const params = new URLSearchParams(location.search);
    const embedded = window.parent !== window && (params.get('embed') === '1' || root.classList.contains('is-embed'));
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const cleanTitle = (t) => (t || '').replace(/\s*—\s*[^—]+$/, '').trim();
    const sameOrigin = (u) => u.origin === location.origin;

    /* ----- inside the sheet: hide the site chrome, keep every move inside the sheet (or say clearly when it leaves) ----- */
    if (embedded) {
      root.classList.add('is-embed');
      document.addEventListener('click', (e) => {
        const a = e.target.closest('a[href]');
        if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const raw = a.getAttribute('href');
        if (raw.startsWith('#')) { // in-page jump: scroll, but add no history step
          const to = raw.length > 1 && document.getElementById(decodeURIComponent(raw.slice(1)));
          e.preventDefault();
          if (to) to.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
          return;
        }
        const url = new URL(a.href, location.href);
        if (!/^https?:$/.test(url.protocol)) return; // tel:, mailto:
        if (!sameOrigin(url)) { a.target = '_blank'; a.rel = 'noopener'; return; }
        // a link back to the page under the sheet (e.g. «ارجع لتقديرك») just closes the sheet
        let under = '';
        try { under = window.parent.location.pathname; } catch (err) { /* not ours */ }
        if (url.pathname === under) { e.preventDefault(); window.parent.postMessage({ alb: 'sheet-close' }, location.origin); return; }
        if (TOP.test(url.pathname)) { a.target = '_top'; return; }
        url.searchParams.set('embed', '1');
        a.href = url.href;
      }, L(true));
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') window.parent.postMessage({ alb: 'sheet-close' }, location.origin);
      }, L());
      window.ALB_SHEET = null; // no sheet inside a sheet
      return;
    }

    /* ----- the sheet itself ----- */
    let el = null;
    let views = [];       // [{ kind: 'inline', kicker, title, node } | { kind: 'frame', url, stack: [] }]
    let pushed = false;   // a history step was added on open (the phone's back button closes the sheet)
    let opener = null;
    let open = false;

    const build = () => {
      el = document.createElement('div');
      el.className = 'sheet';
      el.hidden = true;
      el.innerHTML = `
        <div class="sheet-scrim" data-sheet-x></div>
        <section class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="alb-sheet-title">
          <header class="sheet-bar">
            <span class="sheet-grab" aria-hidden="true"></span>
            <button class="sheet-btn sheet-back" type="button" aria-label="${W.back}" data-sheet-back hidden><svg class="i" aria-hidden="true"><use href="${iconHref('arrow')}"/></svg></button>
            <div class="sheet-ttl"><small data-sheet-kicker></small><b id="alb-sheet-title" data-sheet-title></b></div>
            <a class="sheet-full" href="#" target="_blank" rel="noopener" data-sheet-full hidden><span>${W.full}</span><svg class="i" aria-hidden="true"><use href="${iconHref('external')}"/></svg></a>
            <button class="sheet-btn sheet-x" type="button" aria-label="${W.close}" data-sheet-x><svg class="i" aria-hidden="true"><use href="${iconHref('close')}"/></svg></button>
          </header>
          <div class="sheet-body" data-sheet-body></div>
          <p class="sheet-keep" data-sheet-keep hidden><span class="sheet-keep-dot" aria-hidden="true"></span>${W.keep}</p>
        </section>`;
      (document.querySelector('.ds-sheet-host') || document.body).appendChild(el);
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-sheet-x]')) close();
        else if (e.target.closest('[data-sheet-back]')) back();
      }, L());
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        if (e.key !== 'Tab') return;
        const f = [...el.querySelectorAll('button:not([hidden]), a[href]:not([hidden]), input, select, textarea, iframe, [tabindex]:not([tabindex="-1"])')]
          .filter((n) => n.offsetParent !== null);
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }, L());
      /* phones: drag the bar down to close */
      const bar = el.querySelector('.sheet-bar');
      const panel = el.querySelector('.sheet-panel');
      let y0 = null;
      let dy = 0;
      bar.addEventListener('pointerdown', (e) => {
        if (!window.matchMedia('(max-width: 760px)').matches || e.target.closest('button, a')) return;
        y0 = e.clientY; dy = 0;
        bar.setPointerCapture(e.pointerId);
        panel.classList.add('is-drag');
      }, L());
      bar.addEventListener('pointermove', (e) => {
        if (y0 === null) return;
        dy = Math.max(0, e.clientY - y0);
        panel.style.transform = `translateY(${dy}px)`;
      }, L());
      const end = () => {
        if (y0 === null) return;
        y0 = null;
        panel.classList.remove('is-drag');
        panel.style.transform = '';
        if (dy > 110) close();
      };
      bar.addEventListener('pointerup', end, L());
      bar.addEventListener('pointercancel', end, L());
    };

    const $ = (s) => el.querySelector(s);
    const current = () => views[views.length - 1];

    const frameUrl = (href) => {
      const u = new URL(href, location.href);
      u.searchParams.set('embed', '1');
      return u.href;
    };
    const plainUrl = (href) => {
      const u = new URL(href, location.href);
      u.searchParams.delete('embed');
      return u.href;
    };

    const paintBar = () => {
      const v = current();
      const frame = v.kind === 'frame';
      $('[data-sheet-kicker]').textContent = v.kicker || (frame ? W.peek : '');
      $('[data-sheet-title]').textContent = v.title || '';
      const full = $('[data-sheet-full]');
      full.hidden = !frame;
      if (frame) full.href = plainUrl(v.stack[v.stack.length - 1] || v.url);
      $('[data-sheet-back]').hidden = !(views.length > 1 || (frame && v.stack.length > 1));
      $('[data-sheet-keep]').hidden = !frame || !FLOW.test(location.pathname);
      el.querySelector('.sheet-panel').classList.toggle('sheet-panel--wide', frame);
    };

    const render = () => {
      const v = current();
      const body = $('[data-sheet-body]');
      body.replaceChildren();
      body.scrollTop = 0;
      if (v.kind === 'inline') {
        body.classList.remove('is-frame');
        body.appendChild(v.node);
        paintBar();
        return;
      }
      body.classList.add('is-frame', 'is-loading');
      body.insertAdjacentHTML('beforeend', `<div class="sheet-load" aria-hidden="true"><span class="sheet-bricks"><i></i><i></i><i></i></span><small>${W.loading}</small></div>`);
      const f = document.createElement('iframe');
      f.className = 'sheet-frame';
      f.title = W.frame;
      v.stack = [];
      f.addEventListener('load', () => {
        let href = '';
        try { href = f.contentWindow.location.href; } catch (err) { href = v.url; }
        if (href === 'about:blank') return;
        const s = v.stack;
        if (s.length > 1 && s[s.length - 2] === href) s.pop(); else if (s[s.length - 1] !== href) s.push(href);
        try {
          v.title = cleanTitle(f.contentDocument.title);
          f.contentDocument.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
        } catch (err) { /* another site: nothing to read */ }
        body.classList.remove('is-loading');
        paintBar();
      }, L());
      f.src = frameUrl(v.url);
      body.appendChild(f);
      paintBar();
    };

    const show = () => {
      if (open) return;
      open = true;
      el.hidden = false;
      root.classList.add('sheet-on');
      T.raf(() => T.raf(() => el.classList.add('is-open')));
      if (!pushed) { history.pushState({ ...(history.state || {}), albSheet: 1 }, ''); pushed = true; }
      T.timeout(() => $('.sheet-x').focus({ preventScroll: true }), 60);
    };

    const teardown = () => {
      if (!open) return;
      open = false;
      el.classList.remove('is-open');
      root.classList.remove('sheet-on');
      const body = $('[data-sheet-body]');
      const done = () => { if (!open) { el.hidden = true; body.replaceChildren(); } };
      // drop the iframe at once: its history steps go with it
      const f = body.querySelector('iframe');
      if (f) f.remove();
      if (reduce) done(); else T.timeout(done, 420);
      views = [];
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
      opener = null;
    };

    function close() {
      if (!open) return;
      teardown();
      if (pushed) { pushed = false; history.back(); }
    }

    function back() {
      const v = current();
      if (v && v.kind === 'frame' && v.stack.length > 1) {
        const f = $('iframe');
        try { f.contentWindow.history.back(); return; } catch (err) { /* fall through */ }
      }
      if (views.length > 1) { views.pop(); render(); } else close();
    }

    window.addEventListener('popstate', () => {
      if (open && pushed) { pushed = false; teardown(); }
    }, L());
    window.addEventListener('message', (e) => {
      if (e.origin === location.origin && e.data && e.data.alb === 'sheet-close') close();
    }, L());

    const api = {
      /* open({ kicker, title, node }) or open({ url }) — replaces whatever the sheet shows */
      open(view, from) {
        if (!el) build();
        if (from) opener = from; else if (!open) opener = document.activeElement;
        views = [view.url ? { kind: 'frame', url: view.url, stack: [] } : { kind: 'inline', ...view }];
        render();
        show();
      },
      /* push a view on top (the back arrow returns to the one under it) */
      push(view) {
        if (!open) { api.open(view); return; }
        views.push(view.url ? { kind: 'frame', url: view.url, stack: [] } : { kind: 'inline', ...view });
        render();
      },
      /* swap the top inline view's content (e.g. next / previous stage) */
      replace(view) {
        if (!open) { api.open(view); return; }
        views[views.length - 1] = { kind: 'inline', ...view };
        render();
      },
      close,
      get isOpen() { return open; },
    };
    window.ALB_SHEET = api;
    // a reload while the sheet was open leaves our history step behind: drop it
    if (history.state && history.state.albSheet) { const { albSheet, ...rest } = history.state; history.replaceState(rest, ''); }

    /* ----- which links open in the sheet ----- */
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest('a[href]');
      if (!a || a.target === '_blank' || a.hasAttribute('download') || a.closest('[data-no-peek]')) return;
      const url = new URL(a.href, location.href);
      if (!sameOrigin(url) || !SIDE.test(url.pathname) || url.pathname === location.pathname) return;
      const forced = a.closest('[data-peek]');
      const inSheet = el && el.contains(a);
      if (!forced && !inSheet && (!FLOW.test(location.pathname) || a.closest('.site-header, .site-footer'))) return;
      e.preventDefault();
      e.stopPropagation();
      if (inSheet) api.push({ url: url.href }); else api.open({ url: url.href }, a);
    }, L(true));

}
