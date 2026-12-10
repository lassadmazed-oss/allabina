/* =========================================================
   AL LABINA — live mock demos (one per "écran")
   Each demo first resets its mock to the start state, then plays
   in a loop while its slide is on screen. The HTML itself holds
   the final state, which is what gets printed.
   ========================================================= */
(() => {
  const D = window.Deck;
  const fmt = (v, d = 0) => D.fmt(v, d);
  /* words the demos write themselves (the rest is in each deck's HTML) */
  const L = D.lang === 'ar' ? {
    dt: 'د.ت', m2: 'م²',
    safe: k => `محطّة توقّف آمنة رقم ${k}: ترتاح بلا خطر`,
    add: 'زيد', added: 'تزاد',
    cartEmpty: 'زيد قطع باش تتبّع مجموع مشروعك',
    addProject: 'زيد لمشروعي', addedProject: 'تزادت للمشروع',
    online: 'منشورة ✓', step: k => `الخطوة ${k} من 3`,
    perYear: 'د.ت في العام', perMonth: 'د.ت في الشهر',
    wasYear: full => `دون أداء · عوض <s>${full} د.ت</s><em dir="ltr">−20%</em>`,
    wasMonth: year => `دون أداء · ولّا ${year} د.ت في العام<em dir="ltr">−20%</em>`,
    interior: 'تصميم داخلي', villas: 'فيلات وديار',
  } : {
    dt: 'DT', m2: 'm²',
    safe: k => `Palier sûr n°${k} : pause sans risque`,
    add: 'Ajouter', added: 'Ajouté',
    cartEmpty: 'Ajoutez des articles pour suivre le total de votre projet',
    addProject: 'Ajouter à mon projet', addedProject: 'Ajouté au projet',
    online: 'En ligne ✓', step: k => `Étape ${k} / 3`,
    perYear: 'DT / an', perMonth: 'DT / mois',
    wasYear: full => `HT · au lieu de <s>${full} DT</s><em>−20 %</em>`,
    wasMonth: year => `HT · ou ${year} DT à l’année<em>−20 %</em>`,
    interior: 'Architecture d’intérieur', villas: 'Villas & maisons',
  };

  /* ---------- client · project picker ---------- */
  D.demo('start', async c => {
    const box = c.$('.win-body'), cur = c.$('.cursor');
    const cards = c.$$('.pcard[data-pick]'), steps = c.$$('.m-steps li');
    const toast = c.$('.toast'), t1 = c.$('[data-t1]'), t2 = c.$('[data-t2]');
    const reset = () => {
      cards.forEach(x => x.classList.remove('sel'));
      steps.forEach((s, i) => { s.className = i === 0 ? 'on' : ''; });
      toast.classList.remove('on');
    };
    c.snap(box, reset);
    await c.wait(1700);
    const picks = [0, 3, 5, 2];
    for (let k = 0; c.alive; k++) {
      const card = cards[picks[k % picks.length]];
      await c.point(cur, card, box, { ay: .45 });
      await c.tap(cur);
      reset();
      card.classList.add('sel');
      steps[0].className = 'done'; steps[1].className = 'on';
      t1.textContent = card.dataset.pick; t2.textContent = card.dataset.msg;
      toast.classList.add('on');
      await c.wait(2600);
      toast.classList.remove('on');
      await c.wait(400);
    }
  });

  /* ---------- client · cost simulator ---------- */
  D.demo('sim', async c => {
    const box = c.$('.win-body'), cur = c.$('.cursor');
    const mdls = c.$$('.mdl'), range = c.$('.sim-form .range'), surf = c.$('[data-surf]');
    const big = c.$('[data-big]'), ttc = c.$('[data-ttc]'), segs = c.$$('.stack i'), shows = c.$$('[data-show]');
    const reset = () => {
      mdls.forEach((m, i) => m.classList.toggle('sel', i === 0));
      range.style.setProperty('--p', '22%'); surf.textContent = `80 ${L.m2}`;
      big.textContent = '0'; ttc.textContent = `0 ${L.dt}`;
      segs.forEach(s => s.style.setProperty('--w', '0%'));
      shows.forEach(s => s.classList.add('off'));
    };
    while (c.alive) {
      c.snap(box, reset);
      await c.wait(1500);
      await c.point(cur, mdls[1], box);
      await c.tap(cur);
      mdls[0].classList.remove('sel'); mdls[1].classList.add('sel');
      range.style.setProperty('--p', '46%');
      c.count(surf, 120, { from: 80, dur: 1200, suf: ` ${L.m2}` });
      await c.point(cur, range.querySelector('.thumb'), box, { dur: 1200 });
      c.count(big, 179294, { dur: 1700 });
      await c.wait(500);
      shows[0].classList.remove('off');
      c.count(ttc, 213360, { dur: 1300, suf: ` ${L.dt}` });
      for (const s of segs) { s.style.setProperty('--w', s.dataset.w); await c.wait(200); }
      shows[1].classList.remove('off');
      cur.classList.remove('on');
      await c.wait(6500);
    }
  });

  /* ---------- client · brique par brique ---------- */
  D.demo('bpb', async c => {
    const box = c.$('.win-body'), bricks = c.$$('.brk');
    const budget = c.$('[data-budget]'), step = c.$('[data-step]'), safe = c.$('[data-safe]'), safeT = safe.querySelector('span');
    const range = c.$('.bpb-card .range');
    // as the app (lib/lbina-defaults.json): each step costs its share of the house, safe stops 2·5·8·10·14·15·20
    const TOTAL = 138000, STOPS = [2, 5, 8, 10, 14, 15, 20];
    const PCT = [1.5, 2.5, 3, 6, 5, 5, 6.5, 10, 2.5, 4, 4.5, 4, 5.5, 4.5, 8.5, 8.5, 4.5, 6.5, 4, 3.5];
    const CUM = PCT.reduce((a, p) => (a.push((a.length ? a[a.length - 1] : 0) + Math.round(TOTAL * p / 100)), a), []);
    let shown = 0;
    const reset = () => {
      bricks.forEach(b => b.classList.remove('done', 'hit'));
      budget.textContent = '0'; step.textContent = '0';
      range.style.setProperty('--p', '0%'); safe.style.opacity = 0; shown = 0;
    };
    while (c.alive) {
      c.snap(box, reset);
      await c.wait(1400);
      let prev = 0;
      for (const amount of [25000, 55000, 65000]) {
        const n = CUM.filter(x => x <= amount).length;
        safe.style.opacity = 0;
        range.style.setProperty('--p', `${(amount / TOTAL) * 100}%`);
        c.count(budget, amount, { from: prev, dur: 1100 });
        c.count(step, n, { from: shown, dur: 1100 });
        for (let i = shown; i < n; i++) { bricks[i].classList.add('done'); await c.wait(110); }
        shown = n; prev = amount;
        const k = STOPS.indexOf(n);
        if (k >= 0) {
          bricks[n - 1].classList.add('hit');
          safeT.textContent = L.safe(k + 1);
          safe.style.opacity = 1;
        }
        await c.wait(2400);
      }
      await c.wait(2500);
    }
  });

  /* ---------- client · finishes catalogue ---------- */
  D.demo('cat', async c => {
    const box = c.$('.win-body'), cur = c.$('.cursor');
    const prods = c.$$('.prod'), list = c.$('.cart-items'), total = c.$('[data-total]'), n = c.$('[data-n]');
    const cart = c.$('.cart');
    const picks = [0, 4, 1];
    const addHTML = `<svg><use href="#i-plus"/></svg>${L.add}`, doneHTML = `<svg><use href="#i-check"/></svg>${L.added}`;
    const meta = picks.map(i => prods[i].querySelector('.add').dataset);
    const reset = () => {
      prods.forEach(p => { p.classList.remove('hot'); const a = p.querySelector('.add'); a.classList.remove('done'); a.innerHTML = addHTML; });
      list.innerHTML = `<li class="ph">${L.cartEmpty}</li>`;
      total.textContent = '0'; n.textContent = '0';
    };
    while (c.alive) {
      c.snap(box, reset);
      await c.wait(1500);
      let sum = 0;
      for (let k = 0; k < picks.length; k++) {
        const p = prods[picks[k]], btn = p.querySelector('.add'), m = meta[k];
        p.classList.add('hot');
        await c.point(cur, btn, box);
        await c.tap(cur);
        btn.classList.add('done'); btn.innerHTML = doneHTML;
        // the photo flies into the cart
        const img = p.querySelector('img'), a = c.pos(img, box), b = c.pos(cart, box);
        const f = img.cloneNode();
        f.className = 'fly';
        Object.assign(f.style, { left: `${a.x}px`, top: `${a.y}px`, width: `${a.w}px`, height: `${a.h}px` });
        box.appendChild(f); void f.offsetWidth;
        f.style.transform = `translate(${b.x + b.w / 2 - a.x - a.w / 2}px, ${b.y + 90 - a.y - a.h / 2}px) scale(.2)`;
        f.style.opacity = '0';
        await c.wait(800);
        f.remove();
        if (k === 0) list.innerHTML = '';
        list.insertAdjacentHTML('beforeend', `<li><img src="${img.getAttribute('src')}" alt=""><p><b>${m.name}</b><span>${m.q} · ${fmt(+m.v)} ${L.dt}</span></p></li>`);
        n.textContent = k + 1; n.classList.add('bump'); setTimeout(() => n.classList.remove('bump'), 300);
        c.count(total, sum + +m.v, { from: sum, dur: 900 });
        sum += +m.v;
        p.classList.remove('hot');
        await c.wait(700);
      }
      cur.classList.remove('on');
      await c.wait(4500);
    }
  });

  /* ---------- client · site follow-up + guarantee ---------- */
  D.demo('site', async c => {
    const box = c.$('.win-body'), nodes = c.$$('.tl li'), fill = c.$('.tl-line i'), upds = c.$$('.upd'), seal = c.$('.seal');
    const reset = () => {
      nodes.forEach(x => x.classList.remove('on'));
      fill.style.setProperty('--p', '0%');
      upds.forEach(u => u.classList.add('off'));
      seal.classList.add('off');
    };
    while (c.alive) {
      c.snap(box, reset);
      await c.wait(1400);
      for (let k = 0; k < nodes.length; k++) {
        nodes[k].classList.add('on');
        fill.style.setProperty('--p', `${(k / (nodes.length - 1)) * 100}%`);
        if (k === 2) { for (const u of upds) { await c.wait(650); u.classList.remove('off'); } }
        if (k === 4) seal.classList.remove('off');
        await c.wait(850);
      }
      await c.wait(5500);
    }
  });

  /* shared: a photo flies from one place to another inside a mock */
  async function fly(c, img, box, target, dy = 40) {
    const a = c.pos(img, box), b = c.pos(target, box);
    const f = img.cloneNode();
    f.className = 'fly';
    Object.assign(f.style, { left: `${a.x}px`, top: `${a.y}px`, width: `${a.w}px`, height: `${a.h}px` });
    box.appendChild(f); void f.offsetWidth;
    f.style.transform = `translate(${b.x + b.w / 2 - a.x - a.w / 2}px, ${b.y + dy - a.y - a.h / 2}px) scale(.2)`;
    f.style.opacity = '0';
    await c.wait(800);
    f.remove();
  }

  /* ---------- suppliers · product goes into the client's quote ---------- */
  D.demo('quote', async c => {
    const box = c.$('.win-body'), cur = c.$('.cursor'), btn = c.$('[data-add]'), row = c.$('[data-new]');
    const total = c.$('[data-total]'), toast = c.$('[data-toast]'), img = c.$('.big-prod img'), tbody = c.$('.doc tbody');
    const addHTML = `<svg><use href="#i-plus"/></svg>${L.addProject}`, doneHTML = `<svg><use href="#i-check"/></svg>${L.addedProject}`;
    const reset = () => {
      btn.classList.remove('done'); btn.innerHTML = addHTML;
      row.style.display = 'none'; row.classList.remove('in');
      total.textContent = fmt(8720); toast.classList.remove('on');
    };
    while (c.alive) {
      c.snap(box, reset);
      await c.wait(1700);
      await c.point(cur, btn, box);
      await c.tap(cur);
      btn.classList.add('done'); btn.innerHTML = doneHTML;
      await fly(c, img, box, tbody, tbody.offsetHeight + 10);
      row.style.display = ''; row.classList.add('in');
      c.count(total, 14480, { from: 8720, dur: 1000 });
      toast.classList.add('on');
      cur.classList.remove('on');
      await c.wait(2800);
      toast.classList.remove('on');
      await c.wait(3200);
    }
  });

  /* ---------- suppliers · directory, premium goes to the top ---------- */
  D.demo('dir', async c => {
    const box = c.$('.win-body'), cur = c.$('.cursor');
    const you = c.$('[data-card="you"]'), ghosts = c.$$('.pcard2.ghost'), prem = c.$('[data-prem]');
    const share = c.$('[data-share]'), chips = c.$$('[data-f]'), toast = c.$('[data-toast]');
    const Y = [0, 124, 248, 372];
    const reset = () => {
      chips.forEach(ch => ch.classList.remove('on'));
      you.classList.remove('you'); prem.classList.add('hide');
      you.style.top = `${Y[3]}px`; ghosts.forEach((g, i) => { g.style.top = `${Y[i]}px`; });
      toast.classList.remove('on'); share.classList.remove('ping');
    };
    while (c.alive) {
      c.snap(box, reset);
      await c.wait(1600);
      for (const ch of chips) { await c.point(cur, ch, box, { dur: 750 }); await c.tap(cur); ch.classList.add('on'); await c.wait(300); }
      you.style.top = '0px'; ghosts.forEach((g, i) => { g.style.top = `${Y[i + 1]}px`; });
      await c.wait(700);
      you.classList.add('you'); prem.classList.remove('hide');
      await c.wait(900);
      await c.point(cur, share, box);
      await c.tap(cur);
      share.classList.add('ping'); toast.classList.add('on');
      await c.wait(2800);
      toast.classList.remove('on'); cur.classList.remove('on');
      await c.wait(2600);
    }
  });

  /* ---------- suppliers + architects · 3-step onboarding on a phone ---------- */
  D.demo('wizard', async c => {
    const scr = c.$('.screen'), panes = c.$$('[data-wz]'), bars = c.$$('.wz-prog i'), n = c.$('[data-wz-n]');
    const live = c.$('[data-live]'), dot = c.$('.tap-dot'), steps = c.$$('.steps-list li');
    const ins = c.$$('.wz .in[data-type]'), arts = c.$$('.wz .art'), ups = c.$$('.wz .ups div'), packs = c.$$('.packs-mini div');
    const logo = c.$('.logo-up i');
    const setStep = k => {
      steps.forEach((s, i) => { s.classList.toggle('on', i === k); s.classList.toggle('done', i < k); });
      bars.forEach((b, i) => b.classList.toggle('on', i <= k));
      n.textContent = k > 2 ? L.online : L.step(k + 1);
    };
    const show = k => panes.forEach((p, i) => { p.classList.toggle('off', i > k); p.classList.toggle('gone', i < k); });
    const reset = () => {
      show(0); setStep(0); live.classList.add('off');
      ins.forEach(i => { i.querySelector('[data-tx]').textContent = ''; i.classList.remove('focus'); });
      arts.forEach(a => a.classList.add('off')); ups.forEach(u => u.classList.add('off'));
      packs.forEach(p => p.classList.remove('sel'));
      dot.classList.remove('on');
      if (logo) logo.style.transform = 'scale(0)';
    };
    const tapOn = async el => {
      const p = c.pos(el, scr);
      dot.style.setProperty('--tx', `${p.x + p.w / 2}px`); dot.style.setProperty('--ty', `${p.y + p.h / 2}px`);
      dot.classList.add('on');
      await c.wait(650);
      dot.classList.remove('tap'); void dot.offsetWidth; dot.classList.add('tap');
      await c.wait(300);
    };
    const type = async (el, text) => {
      el.classList.add('focus');
      const tx = el.querySelector('[data-tx]');
      for (let i = 1; i <= text.length; i++) { tx.textContent = text.slice(0, i); await c.wait(50); }
      await c.wait(200);
      el.classList.remove('focus');
    };
    while (c.alive) {
      c.snap(scr, reset);
      await c.wait(1600);
      for (const el of ins) { await tapOn(el); await type(el, el.dataset.type); }
      if (logo) { logo.style.transform = ''; await c.wait(500); }
      await tapOn(panes[0].querySelector('[data-next]'));
      show(1); setStep(1);
      await c.wait(700);
      for (const a of [...arts, ...ups]) { a.classList.remove('off'); await c.wait(380); }
      await c.wait(400);
      await tapOn(panes[1].querySelector('[data-next]'));
      show(2); setStep(2);
      await c.wait(700);
      const pick = packs[packs.length - 1];
      await tapOn(pick); packs.forEach(p => p.classList.toggle('sel', p === pick));
      await c.wait(500);
      await tapOn(panes[2].querySelector('[data-next]'));
      dot.classList.remove('on');
      panes[2].classList.add('gone'); live.classList.remove('off'); setStep(3);
      await c.wait(4500);
    }
  });

  /* ---------- suppliers · finishes share of the budget ---------- */
  D.demo('share', async c => {
    const box = c.$('.win-body'), segs = c.$$('.donut circle[data-dash]'), pct = c.$('[data-pct]');
    const reqs = c.$$('[data-req]'), hotLi = c.$('.donut-card .legend li.hot, .donut-card .legend li[data-hot]'), hot = segs[2];
    hotLi.dataset.hot = '';
    const reset = () => {
      segs.forEach(s => { s.style.strokeDasharray = '0 816.8'; });
      hot.classList.remove('hot'); hotLi.classList.remove('hot');
      pct.textContent = '0'; reqs.forEach(r => r.classList.add('off'));
    };
    while (c.alive) {
      c.snap(box, reset);
      await c.wait(1500);
      for (const s of segs) { s.style.strokeDasharray = `${s.dataset.dash} 816.8`; await c.wait(380); }
      await c.wait(700);
      hot.classList.add('hot'); hotLi.classList.add('hot');
      await c.count(pct, 39, { dur: 1000 });
      await c.wait(400);
      for (const r of reqs) { r.classList.remove('off'); await c.wait(700); }
      await c.wait(5500);
    }
  });

  /* ---------- suppliers · monthly / yearly toggle ---------- */
  D.demo('packs', async c => {
    const knob = c.$('.toggle .knob'), opts = c.$$('[data-bill]'), amts = c.$$('.amt b'), pers = c.$$('[data-per]'), was = c.$$('[data-was]');
    const mode = y => {
      const o = opts[y ? 1 : 0];
      knob.style.setProperty('--l', `${o.offsetLeft}px`); knob.style.setProperty('--w', `${o.offsetWidth}px`);
      opts.forEach(x => x.classList.toggle('on', x === o));
      amts.forEach(a => { a.textContent = y ? a.dataset.y : a.dataset.m; a.classList.remove('flip'); void a.offsetWidth; a.classList.add('flip'); });
      pers.forEach(p => { p.textContent = y ? L.perYear : L.perMonth; });
      was.forEach(w => { w.innerHTML = y ? L.wasYear(w.dataset.full) : L.wasMonth(w.dataset.year); });
    };
    mode(false);
    while (c.alive) {
      await c.wait(3200);
      mode(true);
      await c.wait(4600);
      mode(false);
    }
  });

  /* ---------- architects · incoming project requests ---------- */
  D.demo('inbox', async c => {
    const box = c.$('.win-body'), cur = c.$('.cursor'), ibs = c.$$('[data-ib]'), n = c.$('[data-n]');
    const brief = c.$('[data-brief]'), kvs = c.$$('[data-kv]'), ready = c.$('[data-ready]');
    const reset = () => {
      ibs.forEach(i => { i.classList.add('off'); i.classList.remove('sel'); });
      n.textContent = '0'; brief.classList.add('off');
      kvs.forEach(k => k.classList.add('off')); ready.classList.add('off');
    };
    while (c.alive) {
      c.snap(box, reset);
      await c.wait(1500);
      for (let i = ibs.length - 1; i >= 0; i--) {
        ibs[i].classList.remove('off');
        n.textContent = ibs.length - i; n.classList.add('bump'); setTimeout(() => n.classList.remove('bump'), 300);
        await c.wait(480);
      }
      await c.point(cur, ibs[0], box);
      await c.tap(cur);
      ibs[0].classList.add('sel'); brief.classList.remove('off');
      await c.wait(450);
      for (const k of kvs) { k.classList.remove('off'); await c.wait(230); }
      await c.wait(300);
      ready.classList.remove('off');
      cur.classList.remove('on');
      await c.wait(5200);
    }
  });

  /* ---------- architects · directory with two sections ---------- */
  D.demo('adir', async c => {
    const box = c.$('.win-body'), cur = c.$('.cursor'), tabs = c.$$('[data-tab]'), pill = c.$('.tabs .pillbg');
    const chips = c.$$('[data-f]'), cards = c.$$('.pcard2'), roles = c.$$('[data-role]');
    const spec = c.$('.pcard2.you .meta span');
    const setTab = k => {
      const t = tabs[k];
      pill.style.setProperty('--l', `${t.offsetLeft}px`); pill.style.setProperty('--w', `${t.offsetWidth}px`);
      tabs.forEach((x, i) => x.classList.toggle('on', i === k));
    };
    const flash = () => cards.forEach((x, i) => { x.classList.remove('flash'); void x.offsetWidth; x.style.animationDelay = `${i * 90}ms`; x.classList.add('flash'); });
    const view = (k, chip, label) => { setTab(k); chips.forEach((ch, i) => ch.classList.toggle('on', i === chip)); spec.textContent = label; flash(); };
    c.snap(box, () => { setTab(0); roles.forEach(r => r.classList.remove('hot')); });
    while (c.alive) {
      await c.wait(1700);
      await c.point(cur, tabs[1], box); await c.tap(cur);
      view(1, 3, L.interior);
      await c.wait(2300);
      await c.point(cur, tabs[0], box); await c.tap(cur);
      view(0, 0, L.villas);
      await c.wait(1200);
      cur.classList.remove('on');
      for (const r of roles) { r.classList.add('hot'); await c.wait(650); }
      await c.wait(1800);
      roles.forEach(r => r.classList.remove('hot'));
    }
  });

  /* ---------- architects · model → simulator ---------- */
  D.demo('models', async c => {
    const box = c.$('.win-body'), cur = c.$('.cursor'), track = c.$('.car-track'), models = c.$$('.model');
    const pop = c.$('[data-pop]'), bar = c.$('.sim-pop .bar i'), pre = c.$$('.sim-pop .pre b');
    const info = models.map(m => {
      const parts = m.querySelector('.mi span').textContent.split(' · ');
      const count = (parts[1] || '').match(/\d+/);
      return [parts[0], m.querySelector('.m2').textContent, count ? count[0] : '—'];
    });
    const reset = () => {
      track.style.transform = 'translateX(0)';
      models.forEach(m => m.classList.remove('hot'));
      pop.classList.add('off'); bar.style.setProperty('--p', '0%');
    };
    const step = models[1].offsetLeft - models[0].offsetLeft;
    while (c.alive) {
      c.snap(box, reset);
      await c.wait(1500);
      for (const [i, shift] of [[0, 0], [2, 0], [3, 1]]) {
        if (shift) { track.style.transform = `translateX(${-step * shift}px)`; await c.wait(1000); }
        const m = models[i];
        await c.point(cur, m.querySelector('.est'), box);
        await c.tap(cur);
        models.forEach(x => x.classList.toggle('hot', x === m));
        info[i].forEach((v, j) => { pre[j].textContent = v; });
        c.snap(pop, () => bar.style.setProperty('--p', '0%'));
        pop.classList.add('off'); void pop.offsetWidth; pop.classList.toggle('off', false);
        await c.wait(300);
        bar.style.setProperty('--p', '100%');
        await c.wait(2600);
        pop.classList.add('off');
        await c.wait(500);
      }
      cur.classList.remove('on');
      await c.wait(800);
    }
  });
})();
