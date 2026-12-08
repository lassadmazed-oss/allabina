// @ts-nocheck — منقول من التصميم كيما هو (JavaScript)، الأنواع ما تزيد شيء هنا
/* eslint-disable */
/**
 * «الاختيار» متاع التصميم الجديد (07/12/2026): picker.js من مستودع التصميم allabina-desing، سطر بسطر — كلّ <select> في
 * الصفحة يولّي زرّ يحلّ قائمة: لوحة تحت الخانة في الحاسوب، وورقة تطلع من لوطة في التليفون، بالبحث كي تكون القائمة طويلة.
 * الـ<select> الأصلي يقعد في الصفحة مخبّي: النماذج والتثبّت وReact يخدمو بيه كيف قبل، و`select.value = …` يبدّل الزرّ زادة.
 *
 * التبديلات الوحيدة، باش يخدم في موقع يبدّل الصفحات بلا ما يعاود يحمّلها (Next):
 *   - `installPicker(root)` يخدم على الـ<select> اللي داخل `root` برك، ويرجع اللي يسكّرو (المراقب، القائمة المحلولة)؛
 *   - القائمة تتركّب داخل أقرب غلاف `.ds-c-picker` (الـCSS متاعها في styles/ds/picker.css تحت `:where(.ds-c-picker)`)؛
 *   - الكلام بلغة الصفحة (العربي كيما التصميم، والفرنسي).
 * ما تبدّلش الحركة هنا: بدّلها في التصميم وعاود انقلها.
 */

const FR = () => typeof document !== 'undefined' && document.documentElement.lang === 'fr'
const words = () =>
  FR()
    ? { pick: 'Choix', close: 'Fermer', search: 'Rechercher', searchPh: 'Rechercher…', none: 'Aucun résultat. Essayez un autre mot.' }
    : { pick: 'اختيار', close: 'سكّر', search: 'لوّج', searchPh: 'لوّج…', none: 'ما لقينا حتّى نتيجة. جرّب كلمة أخرى.' }

export function installPicker(scope) {
  const doc = document;
  const root = doc.documentElement;
  const SHEET = window.matchMedia('(max-width: 640px), (hover: none) and (pointer: coarse) and (max-width: 1024px)');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const VAL = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  const IDX = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
  const W = words();
  const icon = (d, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const P = {
    chev: 'm6 9 6 6 6-6',
    check: 'm5 12.5 4.5 4.5L19 7.5',
    close: 'M6 6l12 12M18 6 6 18',
    search: 'M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9.5 2.5-4.5-4.5',
  };
  /* search: lower case, no diacritics or tatweel, one alif, ة = ه, ى = ي */
  const norm = (t) => String(t).toLowerCase().normalize('NFKD')
    .replace(/[̀-ًͯ-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ').trim();
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let uid = 0;
  let cur = null; // the picker that is open right now
  const enhanced = [];

  const titleOf = (sel) => {
    if (sel.dataset.pkTitle) return sel.dataset.pkTitle;
    const l = sel.labels && sel.labels[0];
    if (l) {
      const sr = l.querySelector('.sr-only, .pk-sr');
      if (sr) return sr.textContent.trim();
      if (!l.contains(sel)) return l.textContent.trim();
    }
    const first = sel.options[0];
    return sel.getAttribute('aria-label') || (first && first.value === '' ? first.text.trim() : '');
  };

  /* ---------- one <select> → one button ---------- */
  const enhance = (sel) => {
    if (sel.pk || sel.multiple || sel.size > 1 || sel.hasAttribute('data-native')) return;
    const n = ++uid;
    const title = titleOf(sel);
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'pk-trigger';
    // keeps the field's own look (.sel …), never «pk-native» (1×1 px): a select set up a second time
    // (React's double mount in dev, a remount) must not hand its hidden state to the new button
    const own = [...sel.classList].filter((c) => c !== 'pk-native').join(' ');
    if (own) btn.className += ` ${own}`;
    else if (!sel.hasAttribute('data-pk-bare')) btn.classList.add('pk-plain');
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<span class="pk-val"></span>';
    const box = sel.parentElement;
    const ownChev = box && box.querySelector(':scope > .i-chev, :scope > .pp-chev, :scope > .chev');
    if (!ownChev) btn.insertAdjacentHTML('beforeend', icon(P.chev, 'pk-chev'));
    const val = btn.firstChild;

    const sync = () => {
      const o = sel.options[IDX.get.call(sel)];
      const empty = !o || o.value === '';
      const txt = o ? (o.label || o.text).trim() : (sel.dataset.pkPlaceholder || '');
      val.textContent = txt;
      btn.title = txt;
      btn.classList.toggle('is-ph', empty);
      btn.disabled = sel.disabled;
      btn.setAttribute('aria-label', title && title !== txt ? `${title}: ${txt}` : txt);
      if (sel.getAttribute('aria-invalid') === 'true') btn.setAttribute('aria-invalid', 'true');
      else btn.removeAttribute('aria-invalid');
    };

    /* code that sets select.value / selectedIndex also updates the button */
    Object.defineProperty(sel, 'value', { configurable: true, get() { return VAL.get.call(this); }, set(v) { VAL.set.call(this, v); sync(); } });
    Object.defineProperty(sel, 'selectedIndex', { configurable: true, get() { return IDX.get.call(this); }, set(v) { IDX.set.call(this, v); sync(); } });
    const mo = new MutationObserver(sync);
    mo.observe(sel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['selected', 'disabled', 'label', 'aria-invalid'] });
    sel.addEventListener('change', sync);
    const onFocus = () => btn.focus({ preventScroll: true }); // a script or a <label> focusing the select lands on the button
    sel.addEventListener('focus', onFocus);
    const onReset = () => setTimeout(sync);
    if (sel.form) sel.form.addEventListener('reset', onReset);

    btn.addEventListener('click', () => { if (cur && cur.sel === sel) close(true); else open(sel); });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(sel); }
    });

    const hadTab = sel.getAttribute('tabindex');
    const hadHidden = sel.getAttribute('aria-hidden');
    sel.classList.add('pk-native');
    sel.tabIndex = -1;
    sel.setAttribute('aria-hidden', 'true');
    sel.after(btn);
    sel.pk = { btn, sync, title, n };
    sync();
    // التسكير (تبديل الصفحة): الـ<select> يرجع كيما كان، والزرّ يتنحّى
    enhanced.push(() => {
      mo.disconnect();
      sel.removeEventListener('change', sync);
      sel.removeEventListener('focus', onFocus);
      if (sel.form) sel.form.removeEventListener('reset', onReset);
      delete sel.value;
      delete sel.selectedIndex;
      delete sel.pk;
      sel.classList.remove('pk-native');
      if (hadTab === null) sel.removeAttribute('tabindex');
      else sel.setAttribute('tabindex', hadTab);
      if (hadHidden === null) sel.removeAttribute('aria-hidden');
      else sel.setAttribute('aria-hidden', hadHidden);
      btn.remove();
    });
  };

  /* ---------- the panel ---------- */
  const open = (sel) => {
    if (cur) close(false);
    const { btn, title, n } = sel.pk;
    const sheet = SHEET.matches;
    const rtl = getComputedStyle(btn).direction === 'rtl';
    const lid = `pk-list-${n}`;

    /* the options to show */
    const items = [];
    let html = '';
    let group = null;
    [...sel.options].forEach((o, i) => {
      if (o.hidden) return;
      if (o.value === '' && !sel.dataset.pkAll) return; // the "choose…" placeholder is not a choice (data-pk-all makes it one: "all")
      const g = o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : null;
      if (g !== group) { group = g; if (g) html += `<div class="pk-group" role="presentation" data-g="${esc(g)}">${esc(g)}</div>`; }
      const label = (o.value === '' && sel.dataset.pkAll) ? sel.dataset.pkAll : (o.label || o.text).trim();
      const on = i === IDX.get.call(sel);
      html += `<div class="pk-opt" role="option" id="${lid}-${i}" data-i="${i}" aria-selected="${on}"${o.disabled ? ' aria-disabled="true"' : ''}${g ? ` data-g="${esc(g)}"` : ''} style="--k:${Math.min(items.length, 16)}"><span class="pk-t">${esc(label)}</span><i class="pk-ck">${icon(P.check)}</i></div>`;
      items.push({ i, label, n: norm(label), disabled: o.disabled });
    });
    const grid = items.length >= 9 && items.every((it) => it.label.length <= 16);
    const short = items.every((it) => it.label.length <= 11);
    const cols = grid ? (sheet ? (short ? 3 : 2) : (items.length >= 15 ? 3 : 2)) : 1;
    const search = items.length > 8;

    const layer = doc.createElement('div');
    layer.className = `pk-layer${sheet ? ' is-sheet' : ''}`;
    layer.innerHTML = `
      <div class="pk-scrim"></div>
      <div class="pk-panel" role="dialog"${sheet ? ' aria-modal="true"' : ''} aria-label="${esc(title || W.pick)}">
        <div class="pk-grip" aria-hidden="true"></div>
        <div class="pk-head"><b class="pk-title">${esc(title)}</b><button type="button" class="pk-x" aria-label="${W.close}">${icon(P.close)}</button></div>
        ${search ? `<label class="pk-search"><span class="pk-sr">${W.search}</span>${icon(P.search, 'pk-s-i')}<input type="search" placeholder="${W.searchPh}" autocomplete="off" spellcheck="false" enterkeyhint="done" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="${lid}"></label>` : ''}
        <div class="pk-list${grid ? ' is-grid' : ''}" id="${lid}" role="listbox" tabindex="-1" aria-label="${esc(title)}" style="--cols:${cols}">${html}</div>
        <p class="pk-empty" hidden>${W.none}</p>
      </div>`;
    const panel = layer.querySelector('.pk-panel');
    const list = layer.querySelector('.pk-list');
    const input = layer.querySelector('.pk-search input');
    const empty = layer.querySelector('.pk-empty');
    items.forEach((it) => { it.el = list.querySelector(`[data-i="${it.i}"]`); it.t = it.el.firstChild; });

    const c = cur = { sel, btn, layer, panel, list, input, items, sheet, grid, cols, rtl, vis: items, active: -1, natural: 0, off: [] };
    const on = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); c.off.push(() => el.removeEventListener(type, fn, opt)); };

    /* where the panel goes */
    const anchor = btn.closest('.fld, .pp-w') || btn;
    const place = () => {
      if (c.sheet || cur !== c) return;
      const r = anchor.getBoundingClientRect();
      const vw = window.innerWidth; const vh = window.innerHeight; const m = 10;
      if (r.bottom < 0 || r.top > vh) { close(false); return; }
      const want = grid ? (cols === 3 ? 470 : 380) : 280;
      const w = Math.min(vw - m * 2, Math.max(r.width, want));
      let left = rtl ? r.right - w : r.left;
      left = Math.max(m, Math.min(left, vw - w - m));
      const below = vh - r.bottom - m - 8; const above = r.top - m - 8;
      const up = below < Math.min(c.natural, 320) && above > below;
      panel.style.width = `${w}px`;
      panel.style.left = `${left}px`;
      panel.style.maxHeight = `${Math.max(160, Math.min(up ? above : below, 540))}px`;
      panel.style.top = up ? 'auto' : `${r.bottom + 8}px`;
      panel.style.bottom = up ? `${vh - r.top + 8}px` : 'auto';
      layer.classList.toggle('is-up', up);
    };

    const setActive = (k, scroll = true) => {
      const old = c.items.find((it) => it.i === c.active);
      if (old) old.el.classList.remove('is-active');
      c.active = k;
      const it = c.items.find((x) => x.i === k);
      if (!it) { list.removeAttribute('aria-activedescendant'); if (input) input.removeAttribute('aria-activedescendant'); return; }
      it.el.classList.add('is-active');
      list.setAttribute('aria-activedescendant', it.el.id);
      if (input) input.setAttribute('aria-activedescendant', it.el.id);
      if (scroll) {
        const top = it.el.offsetTop; const bot = top + it.el.offsetHeight;
        if (top < list.scrollTop + 6) list.scrollTop = top - 6;
        else if (bot > list.scrollTop + list.clientHeight - 6) list.scrollTop = bot - list.clientHeight + 6;
      }
    };
    const move = (d) => {
      const vis = c.vis.filter((it) => !it.disabled);
      if (!vis.length) return;
      let p = vis.findIndex((it) => it.i === c.active);
      p = p < 0 ? (d > 0 ? 0 : vis.length - 1) : Math.max(0, Math.min(vis.length - 1, p + d));
      setActive(vis[p].i);
    };
    const choose = (k) => {
      const o = sel.options[k];
      if (!o || o.disabled) return;
      const changed = IDX.get.call(sel) !== k;
      IDX.set.call(sel, k);
      sel.pk.sync();
      c.items.forEach((it) => it.el.setAttribute('aria-selected', String(it.i === k)));
      if (changed) {
        sel.dispatchEvent(new Event('input', { bubbles: true }));
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      setTimeout(() => { if (cur === c) close(true); }, reduce ? 0 : 150);
    };

    /* search */
    const mark = (label, q) => {
      const raw = q.trim().toLowerCase();
      const at = raw ? label.toLowerCase().indexOf(raw) : -1;
      return at < 0 ? esc(label) : `${esc(label.slice(0, at))}<mark>${esc(label.slice(at, at + raw.length))}</mark>${esc(label.slice(at + raw.length))}`;
    };
    const filter = () => {
      const q = norm(input.value);
      c.vis = c.items.filter((it) => {
        const ok = !q || it.n.includes(q);
        it.el.hidden = !ok;
        it.t.innerHTML = ok && q ? mark(it.label, input.value) : esc(it.label);
        return ok;
      });
      list.querySelectorAll('.pk-group').forEach((g) => { g.hidden = !c.vis.some((it) => it.el.dataset.g === g.dataset.g); });
      empty.hidden = c.vis.length > 0;
      list.scrollTop = 0;
      const first = c.vis.find((it) => !it.disabled);
      setActive(first ? first.i : -1);
    };
    if (input) on(input, 'input', filter);

    /* pointer */
    on(list, 'pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const o = e.target.closest('.pk-opt');
      if (o && !o.hasAttribute('aria-disabled')) { const k = Number(o.dataset.i); if (k !== c.active) setActive(k, false); }
    });
    on(list, 'click', (e) => { const o = e.target.closest('.pk-opt'); if (o) choose(Number(o.dataset.i)); });
    on(layer.querySelector('.pk-x'), 'click', () => close(true));
    on(layer.querySelector('.pk-scrim'), 'click', () => close(true));
    on(doc, 'pointerdown', (e) => {
      if (c.sheet || panel.contains(e.target) || btn.contains(e.target)) return;
      close(false);
    }, true);

    /* keyboard */
    on(panel, 'keydown', (e) => {
      const k = e.key;
      const inInput = e.target === input;
      if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (k === 'Tab') { e.preventDefault(); close(true); }
      else if (k === 'ArrowDown') { e.preventDefault(); move(c.grid ? c.cols : 1); }
      else if (k === 'ArrowUp') { e.preventDefault(); move(c.grid ? -c.cols : -1); }
      else if (c.grid && (k === 'ArrowLeft' || k === 'ArrowRight') && !(inInput && input.value)) { e.preventDefault(); move((k === 'ArrowLeft') === c.rtl ? 1 : -1); }
      else if ((k === 'Home' || k === 'End') && !inInput) { e.preventDefault(); move(k === 'Home' ? -1e4 : 1e4); }
      else if (k === 'Enter') { e.preventDefault(); if (c.active >= 0) choose(c.active); }
      else if (input && !inInput && k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) input.focus();
    });

    /* phones: drag the sheet down to close it */
    if (sheet) {
      let y0 = null; let dy = 0; let t0 = 0;
      const down = (e) => {
        if (e.target.closest('.pk-x')) return;
        y0 = e.clientY; dy = 0; t0 = performance.now();
        panel.style.transition = 'none';
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
      };
      const drag = (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); panel.style.transform = `translateY(${dy}px)`; };
      const up = () => {
        if (y0 === null) return;
        y0 = null;
        panel.style.transition = '';
        const fast = dy / Math.max(1, performance.now() - t0) > 0.55;
        if (dy > 110 || (fast && dy > 30)) { panel.style.transform = 'translateY(110%)'; close(true); } else panel.style.transform = '';
      };
      [layer.querySelector('.pk-grip'), layer.querySelector('.pk-head')].forEach((el) => {
        on(el, 'pointerdown', down); on(el, 'pointermove', drag); on(el, 'pointerup', up); on(el, 'pointercancel', up);
      });
      root.classList.add('pk-lock');
    }

    /* keep it in place */
    on(window, 'resize', () => { if (SHEET.matches !== c.sheet) close(false); else place(); });
    on(window, 'scroll', (e) => { if (!panel.contains(e.target)) place(); }, { capture: true, passive: true });

    // الغلاف `.ds-c-picker` (الـCSS متاع القائمة تحتو)
    (sel.closest('.ds-c-picker') || doc.body).appendChild(layer);
    btn.setAttribute('aria-expanded', 'true');
    if (!sheet) {
      panel.style.maxHeight = 'none';
      panel.style.width = `${Math.max(anchor.getBoundingClientRect().width, grid ? 380 : 280)}px`;
      c.natural = panel.scrollHeight;
      place();
    }
    const now = c.items.find((it) => it.i === IDX.get.call(sel) && !it.disabled); // nothing chosen yet: nothing lit up
    setActive(now ? now.i : -1, false);
    if (now) list.scrollTop = Math.max(0, now.el.offsetTop - list.clientHeight / 2 + now.el.offsetHeight / 2);
    requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('is-open')));
    if (input && !sheet) input.focus({ preventScroll: true });
    else list.focus({ preventScroll: true });
  };

  const close = (focusBack) => {
    const c = cur;
    if (!c) return;
    cur = null;
    c.off.forEach((f) => f());
    c.btn.setAttribute('aria-expanded', 'false');
    root.classList.remove('pk-lock');
    c.layer.classList.remove('is-open');
    c.layer.classList.add('is-closing');
    setTimeout(() => c.layer.remove(), reduce ? 0 : 340);
    if (focusBack) {
      /* the page may have redrawn the field while the panel was open */
      const again = c.sel.isConnected ? c.sel : (c.sel.id && doc.getElementById(c.sel.id));
      const b = again && again.pk ? again.pk.btn : null;
      if (b) b.focus({ preventScroll: true });
    }
  };

  /* ---------- every <select> in the scope, now and later ---------- */
  const scan = (node) => {
    if (node.nodeType !== 1) return;
    if (node.tagName === 'SELECT') enhance(node);
    else node.querySelectorAll('select').forEach(enhance);
  };
  scan(scope);
  const watch = new MutationObserver((ms) => {
    ms.forEach((m) => m.addedNodes.forEach(scan));
    if (cur && !cur.sel.isConnected) close(false);
  });
  watch.observe(scope, { childList: true, subtree: true });

  return () => {
    watch.disconnect();
    if (cur) {
      const c = cur;
      cur = null;
      c.off.forEach((f) => f());
      c.layer.remove();
      root.classList.remove('pk-lock');
    }
    enhanced.forEach((fn) => { try { fn() } catch {} });
  };
}
