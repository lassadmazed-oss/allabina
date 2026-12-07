// @ts-nocheck — منقول من التصميم كيما هو (gallery.js، JavaScript)، الأنواع ما تزيد شيء هنا
/* eslint-disable */
/**
 * «العارض» (07/12/2026): gallery.js متاع التصميم (allabina-desing) سطر بسطر — العارض المشترك للتصاور، شاشة كاملة،
 * الشريط تحت، السحب والتكبير. window.ALB_GALLERY = { open, close, set, isOpen } كيما في التصميم.
 * التبديلات الوحيدة: يتركّب مرّة كي تناديه صفحة (installGallery)، يتحطّ داخل جذر `.ds ds-c-gallery` (الـCSS متاعو
 * styles/ds/gallery.css مربوط بيه)، والكلام بلغة الصفحة — وفي الفرنسي (من اليسار) الأسهم والسحب يتقلبو.
 * ما تبدّلش الحركة هنا: بدّلها في التصميم وعاود انقلها.
 */
export function installGallery() {
  if (typeof window === 'undefined' || window.ALB_GALLERY) return
  const FRL = document.documentElement.lang === 'fr'
  const RTL = document.documentElement.dir !== 'ltr'
  const W = FRL
    ? { photos: 'Photos', close: 'Fermer', days: 'Les jours', prev: 'Photo précédente', next: 'Photo suivante', hint: 'Glissez pour passer · touchez deux fois pour agrandir', all: 'Toutes les photos', photo: (n) => `Photo ${n}`, of: (a, b) => `${a} sur ${b}`, day: (a, b) => `jour ${a} sur ${b}`, plural: (k) => (k === 1 ? 'photo' : 'photos') }
    : { photos: 'الصور', close: 'سكّر', days: 'الأيّام', prev: 'الصورة اللي قبل', next: 'الصورة اللي بعد', hint: 'اسحب باش تتنقّل · دقّتين باش تكبّر', all: 'كلّ الصور', photo: (n) => `الصورة ${n}`, of: (a, b) => `${a} من ${b}`, day: (a, b) => `النهار ${a} من ${b}`, plural: (k) => (k === 1 ? 'صورة' : k <= 10 ? 'صور' : 'صورة') }
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const EASE = 'cubic-bezier(.2, .8, .2, 1)';
  const ZOOM = 2.2;
  const svg = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC_X = svg('<path d="M6 6l12 12M18 6 6 18"/>');
  const IC_R = svg('<path d="m9 5 7 7-7 7"/>');
  const IC_L = svg('<path d="m15 5-7 7 7 7"/>');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const sets = Object.create(null);
  let dlg = null;
  let E = {};
  let S = null;
  let at = -1;
  let want = 0;
  let ticket = 0;
  let closing = false;
  let zoomed = false;
  let ambK = 0;
  let lastG = -1;
  let flagT = 0;

  /* ---------- markup, made once on the first open ---------- */
  const build = () => {
    dlg = document.createElement('dialog');
    dlg.className = 'gv';
    dlg.setAttribute('aria-label', W.photos);
    dlg.tabIndex = -1;
    dlg.autofocus = true; // the dialog itself takes focus, not the ✕ (no ring on open)
    dlg.innerHTML = `
      <div class="gv-amb" aria-hidden="true"><img alt=""><img alt=""></div>
      <header class="gv-top">
        <div class="gv-ttl"><b data-gv-title></b><span data-gv-cap></span></div>
        <p class="gv-count"><bdi dir="ltr"><b data-gv-n>1</b> / <span data-gv-total>1</span></bdi></p>
        <button class="gv-x" type="button" data-gv-close aria-label="${W.close}">${IC_X}</button>
        <i class="gv-prog" aria-hidden="true"><i></i></i>
      </header>
      <nav class="gv-days" aria-label="${W.days}"><div class="gv-days-in" data-gv-days></div></nav>
      <div class="gv-stage" data-gv-stage>
        <p class="gv-flag" aria-hidden="true" data-gv-flag></p>
        <figure class="gv-fig"><img class="gv-img" alt="" draggable="false"></figure>
        <span class="gv-spin" aria-hidden="true"></span>
        <button class="gv-nav gv-nav--prev" type="button" data-gv-step="-1" aria-label="${W.prev}">${RTL ? IC_R : IC_L}</button>
        <button class="gv-nav gv-nav--next" type="button" data-gv-step="1" aria-label="${W.next}">${RTL ? IC_L : IC_R}</button>
        <p class="gv-hint" aria-hidden="true">${W.hint}</p>
      </div>
      <nav class="gv-strip" aria-label="${W.all}"><ol data-gv-strip></ol></nav>
      <p class="gv-sr" aria-live="polite" data-gv-live></p>`;
    let host = document.querySelector('.ds-gallery-host');
    if (!host) { host = document.createElement('div'); host.className = 'ds ds-c-gallery ds-gallery-host'; document.body.appendChild(host); }
    host.appendChild(dlg);
    const q = (s) => dlg.querySelector(s);
    E = {
      amb: [...dlg.querySelectorAll('.gv-amb img')], title: q('[data-gv-title]'), cap: q('[data-gv-cap]'), n: q('[data-gv-n]'),
      total: q('[data-gv-total]'), prog: q('.gv-prog'), stage: q('[data-gv-stage]'), fig: q('.gv-fig'), img: q('.gv-img'),
      strip: q('[data-gv-strip]'), live: q('[data-gv-live]'), hint: q('.gv-hint'), days: q('[data-gv-days]'), flag: q('[data-gv-flag]'),
    };
    E.amb.forEach((im) => im.addEventListener('load', () => {
      if (im !== E.amb[ambK]) return;
      im.classList.add('is-on');
      E.amb[ambK ^ 1].classList.remove('is-on');
    }));
    /* learn each photo's shape as soon as any copy of it loads, so the frame has the right size at once */
    E.img.addEventListener('load', () => learn(at, E.img));
    E.strip.addEventListener('load', (e) => {
      const b = e.target.closest && e.target.closest('[data-i]');
      if (b) learn(Number(b.dataset.i), e.target);
    }, true);
    wire();
  };

  const learn = (i, im) => {
    if (!S || !S.items[i] || !im.naturalWidth) return;
    const a = im.naturalWidth / im.naturalHeight;
    if (Math.abs((S.items[i]._ar || 0) - a) < 0.01) return;
    S.items[i]._ar = a;
    if (i === at) fit();
  };

  /* the frame: as big as the stage allows, with the photo's own shape */
  const fit = () => {
    if (!S || at < 0) return;
    const cs = getComputedStyle(E.stage);
    const w = E.stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const h = E.stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const a = S.items[at]._ar || 4 / 3;
    let fw = w;
    let fh = fw / a;
    if (fh > h) { fh = h; fw = fh * a; }
    E.img.style.width = `${Math.max(40, Math.round(fw))}px`;
    E.img.style.height = `${Math.max(40, Math.round(fh))}px`;
  };

  const thumbHTML = (it, i) => `<li><button class="gv-th" type="button" data-i="${i}" aria-label="${W.photo(i + 1)}${it.cap ? `، ${esc(it.cap)}` : ''}"><img src="${esc(it.thumb || it.src)}" alt="" width="160" height="160" loading="lazy" decoding="async"></button></li>`;
  const stripHTML = () => {
    if (S.days) {
      return S.groups.map((G, k) => `<li class="gv-grp" data-gk="${k}"><span class="gv-grp-h" aria-hidden="true">${esc(G.name)}</span><ol>${
        S.items.slice(G.first, G.first + G.n).map((it, j) => thumbHTML(it, G.first + j)).join('')}</ol></li>`).join('');
    }
    let g = null;
    return S.items.map((it, i) => {
      let sep = '';
      if (it.group && it.group !== g) { g = it.group; sep = `<li class="gv-sep" aria-hidden="true"><span>${esc(g)}</span></li>`; }
      return `${sep}${thumbHTML(it, i)}`;
    }).join('');
  };

  /* ---------- show one photo: small copy at once (soft), big one when it is ready ---------- */
  const paint = (n) => {
    at = n;
    want = n;
    const it = S.items[n];
    const N = S.items.length;
    const G = S.days ? S.groups[it._g] : null;
    const pos = G ? n - G.first + 1 : n + 1;
    E.n.textContent = String(pos);
    E.total.textContent = String(G ? G.n : N);
    E.cap.textContent = it.cap || '';
    E.prog.style.setProperty('--p', String((n + 1) / N));
    E.img.alt = it.alt || it.cap || W.photo(n + 1);
    E.live.textContent = G
      ? `${W.photo(W.of(pos, G.n))}، ${G.name}${lastG !== it._g ? `، ${W.day(it._g + 1, S.groups.length)}` : ''}`
      : `${W.photo(W.of(n + 1, N))}${it.cap ? `، ${it.cap}` : ''}`;
    if (G) days(it._g, pos);
    const t = ++ticket;
    /* soft copy first: the one already on the page if it has loaded, else the thumb */
    const ti = imgOf(S.tile ? S.tile(n) : (n === start ? opener : null));
    const have = ti && ti.complete && ti.naturalWidth ? ti.currentSrc || ti.src : '';
    const lowSrc = have || it.thumb || '';
    const low = Boolean(lowSrc && lowSrc !== it.src);
    E.img.src = low ? lowSrc : it.src;
    E.img.classList.toggle('is-low', low);
    E.stage.classList.add('is-loading');
    fit();
    const big = new Image();
    big.decoding = 'async';
    big.src = it.src;
    const done = () => {
      if (t !== ticket) return;
      E.img.src = it.src;
      E.img.classList.remove('is-low');
      E.stage.classList.remove('is-loading');
      learn(n, big);
    };
    (big.decode ? big.decode() : new Promise((r) => { big.onload = r; })).then(done, done);
    /* the glow behind is the same photo, blurred */
    ambK ^= 1;
    E.amb[ambK].src = it.thumb || it.src;
    /* filmstrip */
    E.strip.querySelectorAll('.gv-th').forEach((b) => {
      const on = Number(b.dataset.i) === n;
      b.classList.toggle('is-on', on);
      if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    const th = E.strip.querySelector(`[data-i="${n}"]`);
    if (th) th.scrollIntoView({ block: 'nearest', inline: 'center', behavior: RM.matches || !dlg.classList.contains('is-in') ? 'auto' : 'smooth' });
    [n + 1, n - 1].forEach((k) => { const im = new Image(); im.decoding = 'async'; im.src = S.items[(k + N) % N].src; });
    if (S.onshow) { try { S.onshow(n); } catch (_) { /* the page's own problem */ } }
  };

  /* ---------- groups (days): the tab row, the boxes in the filmstrip, the banner on a new day ---------- */
  const plural = W.plural;
  const days = (gi, pos) => {
    const G = S.groups[gi];
    const smooth = RM.matches || !dlg.classList.contains('is-in') ? 'auto' : 'smooth';
    E.days.querySelectorAll('.gv-day').forEach((b, k) => {
      const on = k === gi;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', String(on));
      if (on) {
        b.style.setProperty('--p', String(pos / G.n));
        const box = E.days;
        const x = b.offsetLeft + b.offsetWidth / 2 - box.clientWidth / 2;
        if (box.scrollWidth > box.clientWidth) box.scrollTo({ left: x, behavior: smooth });
      }
    });
    E.strip.querySelectorAll('.gv-grp').forEach((g, k) => g.classList.toggle('is-on', k === gi));
    if (lastG !== -1 && gi !== lastG && dlg.classList.contains('is-in')) {
      E.flag.innerHTML = `<b>${esc(G.name)}</b><span>${W.day(gi + 1, S.groups.length)}</span><em>${G.n} ${plural(G.n)}</em>`;
      E.flag.classList.remove('is-on');
      void E.flag.offsetWidth;
      E.flag.classList.add('is-on');
      clearTimeout(flagT);
      flagT = setTimeout(() => E.flag.classList.remove('is-on'), 1600);
    }
    lastG = gi;
  };
  const jumpDay = (d) => {
    if (!S.days) return;
    const gi = Math.max(0, Math.min(S.groups.length - 1, S.items[want]._g + d));
    const f = S.groups[gi].first;
    if (f !== want) go(f, f > want ? 1 : -1);
  };

  /* RTL: the next photo comes in from the left, the one you leave goes out to the right.
     The photo changes at once; the slide is only a picture of the old one (a ghost) flying away. */
  const go = (n, step, fromX = 0) => {
    const dir = RTL ? step : -step;
    const N = S.items.length;
    if (N < 2) return;
    n = (n + N) % N;
    if (n === want && !fromX) return;
    unzoom();
    const f = E.fig;
    f.style.transform = ''; // measure the frame where it rests; the ghost starts from the drag offset itself
    if (!RM.matches && f.offsetWidth) {
      const r = f.getBoundingClientRect();
      const sr = E.stage.getBoundingClientRect();
      const ghost = f.cloneNode(true);
      ghost.classList.add('gv-ghost');
      ghost.removeAttribute('style');
      Object.assign(ghost.style, { left: `${r.left - sr.left}px`, top: `${r.top - sr.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      E.stage.appendChild(ghost);
      const far = Math.max(E.stage.clientWidth * 0.45, Math.abs(fromX) + 60);
      const a = ghost.animate([
        { transform: `translateX(${fromX}px) rotate(${fromX / 90}deg)`, opacity: fromX ? 0.85 : 1 },
        { transform: `translateX(${dir * far}px) rotate(${dir * 5}deg)`, opacity: 0 },
      ], { duration: 300, easing: 'cubic-bezier(.4, 0, .7, 1)', fill: 'forwards' });
      const drop = () => ghost.remove();
      a.finished.then(drop, drop);
      setTimeout(drop, 700);
    }
    f.getAnimations().forEach((x) => x.cancel());
    f.style.transform = '';
    f.style.opacity = '';
    paint(n);
    if (!RM.matches) f.animate([{ transform: `translateX(${-dir * 90}px) scale(.96)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: EASE });
  };
  const step = (d) => go(want + d, d);

  /* ---------- zoom (double-click / double-tap), the photo follows the pointer ---------- */
  let org = [0, 0];
  const origin = (x, y) => {
    const w = E.img.offsetWidth;
    const h = E.img.offsetHeight;
    org = [Math.max(0, Math.min(w, x)), Math.max(0, Math.min(h, y))];
    E.img.style.transformOrigin = `${org[0]}px ${org[1]}px`;
  };
  const toZoom = (cx, cy) => {
    const r = E.fig.getBoundingClientRect();
    zoomed = !zoomed;
    if (zoomed) origin(cx - r.left, cy - r.top);
    E.fig.classList.toggle('is-zoom', zoomed);
  };
  const unzoom = () => { if (!zoomed) return; zoomed = false; E.fig.classList.remove('is-zoom'); };

  /* ---------- open / close, with the photo flying out of (and back into) its tile ---------- */
  const imgOf = (el) => (el ? (el.tagName === 'IMG' ? el : el.querySelector && el.querySelector('img')) : null);
  const fly = (el, back) => {
    if (!el) return null;
    const r0 = el.getBoundingClientRect();
    if (!r0.width || r0.bottom < 0 || r0.top > innerHeight) return null;
    const r1 = E.fig.getBoundingClientRect();
    if (!r1.width) return null;
    const s = Math.max(r0.width / r1.width, r0.height / r1.height);
    const dx = r0.left + r0.width / 2 - (r1.left + r1.width / 2);
    const dy = r0.top + r0.height / 2 - (r1.top + r1.height / 2);
    const ix = Math.max(0, (r1.width - r0.width / s) / 2);
    const iy = Math.max(0, (r1.height - r0.height / s) / 2);
    let rad = 0;
    for (let p = el, k = 0; p && k < 3 && !rad; p = p.parentElement, k++) rad = parseFloat(getComputedStyle(p).borderTopLeftRadius) || 0;
    const from = { transform: `translate(${dx}px, ${dy}px) scale(${s})`, clipPath: `inset(${iy}px ${ix}px round ${(rad || 12) / s}px)` };
    const to = { transform: 'none', clipPath: 'inset(0px 0px round 16px)' };
    return E.fig.animate(back ? [to, from] : [from, to], { duration: back ? 320 : 460, easing: EASE, fill: back ? 'forwards' : 'none' });
  };

  let opener = null;
  let start = 0;
  const open = (o) => {
    if (!o || !o.items || !o.items.length) return;
    if (!dlg) build();
    if (dlg.open) return;
    S = { title: o.title || '', tile: o.tile || null, onshow: o.onshow || null, items: o.items.map((x) => (typeof x === 'string' ? { src: x } : { ...x })) };
    const N = S.items.length;
    S.groups = [];
    S.items.forEach((it, i) => {
      const last = S.groups[S.groups.length - 1];
      if (it.group && last && last.name === it.group) last.n++;
      else if (it.group) S.groups.push({ name: it.group, first: i, n: 1 });
      it._g = it.group ? S.groups.length - 1 : -1;
    });
    S.days = N > 1 && S.groups.length > 1 && S.items.every((it) => it._g >= 0);
    dlg.classList.toggle('has-days', S.days);
    E.days.innerHTML = S.days ? S.groups.map((G, k) => `<button class="gv-day" type="button" data-g="${k}" aria-pressed="false" aria-label="${esc(G.name)}: ${G.n} ${plural(G.n)}"><b>${esc(G.name)}</b><em>${G.n}</em><i aria-hidden="true"></i></button>`).join('') : '';
    E.flag.classList.remove('is-on');
    lastG = -1;
    start = Math.max(0, Math.min(N - 1, Number(o.index) || 0));
    opener = o.opener || document.activeElement;
    const oi = imgOf(opener);
    if (oi && oi.naturalWidth && !S.items[start]._ar) S.items[start]._ar = oi.naturalWidth / oi.naturalHeight;
    E.title.textContent = S.title;
    E.total.textContent = String(N);
    dlg.classList.toggle('is-single', N < 2);
    E.strip.innerHTML = N < 2 ? '' : stripHTML();
    unzoom();
    closing = false;
    document.documentElement.classList.add('gv-lock');
    dlg.classList.remove('is-in');
    dlg.showModal();
    dlg.focus({ preventScroll: true });
    at = -1;
    paint(start);
    void dlg.offsetWidth;
    dlg.classList.add('is-in');
    if (!RM.matches) fly(oi);
    if (matchMedia('(hover: none)').matches && !sessionStorage.getItem('gv-hint')) {
      sessionStorage.setItem('gv-hint', '1');
      E.hint.classList.add('is-on');
      setTimeout(() => E.hint.classList.remove('is-on'), 2600);
    }
  };

  const tileFor = (i) => {
    const el = S.tile ? S.tile(i) : null;
    return el || (i === start ? opener : null);
  };
  const close = (how) => {
    if (!dlg || !dlg.open || closing) return;
    closing = true;
    unzoom();
    const tile = tileFor(at);
    const pic = imgOf(tile);
    if (pic && !RM.matches) {
      const r = pic.getBoundingClientRect();
      if (r.bottom < 60 || r.top > innerHeight - 40) pic.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    dlg.classList.remove('is-in');
    E.fig.getAnimations().forEach((a) => a.cancel());
    const a = (!RM.matches && fly(pic, true))
      || E.fig.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }], { duration: RM.matches ? 120 : 220, easing: 'ease-in', fill: 'forwards' });
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      dlg.close();
      E.fig.getAnimations().forEach((x) => x.cancel());
      document.documentElement.classList.remove('gv-lock');
      closing = false;
      /* focus goes back where the visitor was, without the yellow ring unless they use the keyboard */
      const back = (tile && tile.closest && tile.closest('button, a, [tabindex]')) || opener;
      if (back && back.focus && document.contains(back)) {
        if (how !== 'key') {
          back.classList.add('gv-quiet');
          back.addEventListener('blur', () => back.classList.remove('gv-quiet'), { once: true });
        }
        back.focus({ preventScroll: true });
      }
    };
    a.finished.then(end, end);
    setTimeout(end, 520);
  };

  /* ---------- events ---------- */
  let px = null;
  let py = 0;
  let dx = 0;
  let dragged = false;
  let o0 = [0, 0];
  let lastTap = 0;
  let tapZoom = -1e4;
  let tapAt = [0, 0];
  const wire = () => {
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close('key'); });
    dlg.addEventListener('click', (e) => {
      if (dragged) { dragged = false; return; }
      const s = e.target.closest('[data-gv-step]');
      if (s) { step(Number(s.dataset.gvStep)); return; }
      const day = e.target.closest('.gv-day');
      if (day) { const f = S.groups[Number(day.dataset.g)].first; if (f !== want) go(f, f > want ? 1 : -1); return; }
      const th = e.target.closest('[data-i]');
      if (th) { const n = Number(th.dataset.i); go(n, n > want ? 1 : -1); return; }
      if (e.target.closest('[data-gv-close]')) { close(e.detail ? 'pointer' : 'key'); return; }
      if (e.target === E.stage || e.target === dlg || e.target.closest('.gv-amb')) close('pointer');
    });
    dlg.addEventListener('keydown', (e) => {
      const k = (RTL ? { ArrowLeft: 1, ArrowRight: -1 } : { ArrowLeft: -1, ArrowRight: 1 })[e.key];
      if (k) { e.preventDefault(); step(k); return; }
      if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); jumpDay(e.key === 'PageDown' ? 1 : -1); return; }
      if (e.key === 'Home') { e.preventDefault(); go(0, -1); }
      if (e.key === 'End') { e.preventDefault(); go(S.items.length - 1, 1); }
    });
    E.img.addEventListener('dblclick', (e) => { if (performance.now() - tapZoom > 600) toZoom(e.clientX, e.clientY); });
    E.stage.addEventListener('pointerdown', (e) => {
      if (e.button || e.target.closest('button')) return;
      px = e.clientX; py = e.clientY; dx = 0; dragged = false; o0 = org.slice();
    });
    E.stage.addEventListener('pointermove', (e) => {
      if (zoomed && e.pointerType === 'mouse' && px === null) {
        const r = E.fig.getBoundingClientRect();
        origin(e.clientX - r.left, e.clientY - r.top);
        return;
      }
      if (px === null) return;
      const mx = e.clientX - px;
      const my = e.clientY - py;
      if (!dragged && Math.hypot(mx, my) < 8) return;
      if (!dragged) { dragged = true; try { E.stage.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ } }
      if (zoomed) { origin(o0[0] - mx / (ZOOM - 1), o0[1] - my / (ZOOM - 1)); return; }
      if (S.items.length < 2) return;
      dx = mx;
      E.fig.style.transform = `translateX(${dx}px) rotate(${dx / 90}deg)`;
      E.fig.style.opacity = String(1 - Math.min(0.4, Math.abs(dx) / 700));
    });
    const up = (e) => {
      if (px === null) return;
      const wasDrag = dragged;
      px = null;
      if (wasDrag && !zoomed && S.items.length > 1) {
        E.fig.style.opacity = '';
        if (Math.abs(dx) > 60) { const k = (dx > 0) === RTL ? 1 : -1; go(want + k, k, dx); return; }
        const from = E.fig.style.transform;
        E.fig.style.transform = '';
        if (!RM.matches) E.fig.animate([{ transform: from }, { transform: 'none' }], { duration: 260, easing: EASE });
        return;
      }
      if (wasDrag || e.type === 'pointercancel' || e.pointerType === 'mouse') return;
      /* touch: two taps on the photo zoom in or out */
      const now = performance.now();
      if (now - lastTap < 320 && Math.hypot(e.clientX - tapAt[0], e.clientY - tapAt[1]) < 30 && e.target.closest('.gv-fig')) {
        lastTap = 0;
        tapZoom = now;
        toZoom(e.clientX, e.clientY);
        dragged = true; // swallow the click that follows
      } else {
        lastTap = now;
        tapAt = [e.clientX, e.clientY];
      }
    };
    E.stage.addEventListener('pointerup', up);
    E.stage.addEventListener('pointercancel', up);
    addEventListener('resize', () => { if (dlg.open) fit(); });
  };

  /* ---------- named sets: [data-gallery="name"][data-index="n"] ---------- */
  const set = (name, o) => { sets[name] = o; };
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-gallery]');
    if (!t || !sets[t.dataset.gallery]) return;
    e.preventDefault();
    const name = t.dataset.gallery;
    const g = sets[name];
    open({
      ...g,
      index: Number(t.dataset.index) || 0,
      opener: t,
      tile: g.tile || ((i) => {
        const all = [...document.querySelectorAll(`[data-gallery="${name}"][data-index="${i}"]`)].filter((el) => el.querySelector('img'));
        return all.find((el) => { const r = el.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight; }) || all[all.length - 1] || null;
      }),
    });
  });

  window.ALB_GALLERY = { open, close: () => close('api'), set, get isOpen() { return Boolean(dlg && dlg.open); } };
}
