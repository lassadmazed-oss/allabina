/**
 * عارض الصور المشترك متاع التصميم (gallery.js + gallery.css، كلاسات gv-) منقول كيما هو (07/12/2026). أيّ صفحة تنجّم
 * تستعملو من مكوّن متصفّح: `openGallery({ items, index, title, opener, tile, onshow })`.
 *
 * - items: [{ src, thumb, cap, group, alt }] — src الصورة الكبيرة (≈1280)، thumb الصغيرة (≈320) تبان في الحين، cap
 *   تحت العنوان، group نهار (ولّا بيت…). كي كلّ صورة عندها group وفمّا زوز ولّا أكثر: فرز بالأيّام فوق، العدّ داخل
 *   النهار، والشريط مقسوم، وPageDown / PageUp يقفزو نهار كامل.
 * - opener: اللي حلّو (الصورة تطير منّو ويرجعلو التركيز بلا حلقة)؛ tile(i): العنصر اللي يورّي الصورة i في الصفحة،
 *   باش السكّان يطير للبلاصة الصحيحة؛ onshow(i): الصفحة تتبع من تحت.
 *
 * الاتّجاه: في العربي ← = اللي بعد، وفي الفرنسي → = اللي بعد (والسحب والطيران بالمقلوب). الكلام بلغة الصفحة.
 * الـdialog يتحطّ داخل `<div class="ds ds-c-gallery">` في آخر body، على خاطر الـCSS متاعو مربوط بيه.
 */
import '@/styles/ds/gallery.css'

export type GalleryItem = { src: string; thumb?: string; cap?: string; group?: string; alt?: string; _ar?: number; _g?: number }
export type GalleryOpen = {
  items: GalleryItem[]
  index?: number
  title?: string
  opener?: Element | null
  tile?: ((i: number) => Element | null) | null
  onshow?: ((i: number) => void) | null
}

type Group = { name: string; first: number; n: number }
type State = { title: string; tile: ((i: number) => Element | null) | null; onshow: ((i: number) => void) | null; items: GalleryItem[]; groups: Group[]; days: boolean }

const EASE = 'cubic-bezier(.2, .8, .2, 1)'
const ZOOM = 2.2
const svg = (d: string) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
const IC_X = svg('<path d="M6 6l12 12M18 6 6 18"/>')
const IC_R = svg('<path d="m9 5 7 7-7 7"/>')
const IC_L = svg('<path d="m15 5-7 7 7 7"/>')
const esc = (s: unknown) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

/** الكلام: العربية كيما في التصميم، والفرنسية كي الصفحة بالفرنسي */
const words = (fr: boolean) => ({
  dialog: fr ? 'Photos' : 'الصور',
  close: fr ? 'Fermer' : 'سكّر',
  days: fr ? 'Jours' : 'الأيّام',
  prev: fr ? 'Photo précédente' : 'الصورة اللي قبل',
  next: fr ? 'Photo suivante' : 'الصورة اللي بعد',
  hint: fr ? 'Glissez pour naviguer · deux touches pour zoomer' : 'اسحب باش تتنقّل · دقّتين باش تكبّر',
  all: fr ? 'Toutes les photos' : 'كلّ الصور',
  photo: (i: number) => (fr ? `Photo ${i}` : `الصورة ${i}`),
  of: (i: number, n: number) => (fr ? `Photo ${i} sur ${n}` : `الصورة ${i} من ${n}`),
  day: (k: number, n: number) => (fr ? `jour ${k} sur ${n}` : `النهار ${k} من ${n}`),
  dayFlag: (k: number, n: number) => (fr ? `Jour ${k} sur ${n}` : `النهار ${k} من ${n}`),
  plural: (k: number) => (fr ? (k > 1 ? 'photos' : 'photo') : k === 1 ? 'صورة' : k <= 10 ? 'صور' : 'صورة'),
  comma: fr ? ', ' : '، ',
})

let api: { open: (o: GalleryOpen) => void; close: () => void; isOpen: () => boolean } | null = null

/** يحلّ العارض (يتبنى مرّة وحدة في أوّل حلّة) */
export function openGallery(o: GalleryOpen): void {
  if (!api) api = make()
  api.open(o)
}

export function galleryIsOpen(): boolean {
  return Boolean(api && api.isOpen())
}

/** الصفحة تتبدّل والعارض محلول (زرّ الرجوع): يتسكّر، وإلّا الصفحة الجاية تبقى ما تتحرّكش (gv-lock) */
export function closeGallery(): void {
  if (api && api.isOpen()) api.close()
}

function make() {
  const RM = matchMedia('(prefers-reduced-motion: reduce)')
  let W = words(false)
  let rtl = true
  let dlg: HTMLDialogElement | null = null
  let E = {} as {
    amb: HTMLImageElement[]
    title: HTMLElement
    cap: HTMLElement
    n: HTMLElement
    total: HTMLElement
    prog: HTMLElement
    stage: HTMLElement
    fig: HTMLElement
    img: HTMLImageElement
    strip: HTMLElement
    live: HTMLElement
    hint: HTMLElement
    days: HTMLElement
    flag: HTMLElement
    prev: HTMLElement
    next: HTMLElement
  }
  let S: State | null = null
  let at = -1
  let want = 0
  let ticket = 0
  let closing = false
  let zoomed = false
  let ambK = 0
  let lastG = -1
  let flagT = 0

  /* ---------- الوسوم، مرّة وحدة في أوّل حلّة ---------- */
  const build = () => {
    const box = document.createElement('div')
    box.className = 'ds ds-c-gallery'
    dlg = document.createElement('dialog')
    dlg.className = 'gv'
    dlg.tabIndex = -1
    dlg.autofocus = true // الـdialog هو اللي ياخذ التركيز، موش ✕ (بلا حلقة كي يتحلّ)
    dlg.innerHTML = `
      <div class="gv-amb" aria-hidden="true"><img alt=""><img alt=""></div>
      <header class="gv-top">
        <div class="gv-ttl"><b data-gv-title></b><span data-gv-cap></span></div>
        <p class="gv-count"><bdi dir="ltr"><b data-gv-n>1</b> / <span data-gv-total>1</span></bdi></p>
        <button class="gv-x" type="button" data-gv-close>${IC_X}</button>
        <i class="gv-prog" aria-hidden="true"><i></i></i>
      </header>
      <nav class="gv-days"><div class="gv-days-in" data-gv-days></div></nav>
      <div class="gv-stage" data-gv-stage>
        <p class="gv-flag" aria-hidden="true" data-gv-flag></p>
        <figure class="gv-fig"><img class="gv-img" alt="" draggable="false"></figure>
        <span class="gv-spin" aria-hidden="true"></span>
        <button class="gv-nav gv-nav--prev" type="button" data-gv-step="-1"></button>
        <button class="gv-nav gv-nav--next" type="button" data-gv-step="1"></button>
        <p class="gv-hint" aria-hidden="true"></p>
      </div>
      <nav class="gv-strip"><ol data-gv-strip></ol></nav>
      <p class="gv-sr" aria-live="polite" data-gv-live></p>`
    box.appendChild(dlg)
    document.body.appendChild(box)
    const q = <T extends HTMLElement = HTMLElement>(s: string) => dlg!.querySelector(s) as T
    E = {
      amb: [...dlg.querySelectorAll<HTMLImageElement>('.gv-amb img')],
      title: q('[data-gv-title]'),
      cap: q('[data-gv-cap]'),
      n: q('[data-gv-n]'),
      total: q('[data-gv-total]'),
      prog: q('.gv-prog'),
      stage: q('[data-gv-stage]'),
      fig: q('.gv-fig'),
      img: q<HTMLImageElement>('.gv-img'),
      strip: q('[data-gv-strip]'),
      live: q('[data-gv-live]'),
      hint: q('.gv-hint'),
      days: q('[data-gv-days]'),
      flag: q('[data-gv-flag]'),
      prev: q('.gv-nav--prev'),
      next: q('.gv-nav--next'),
    }
    E.amb.forEach((im) =>
      im.addEventListener('load', () => {
        if (im !== E.amb[ambK]) return
        im.classList.add('is-on')
        E.amb[ambK ^ 1].classList.remove('is-on')
      }),
    )
    /* شكل كلّ صورة يتعرف من أوّل نسخة تتحمّل، باش الإطار ياخذ قياسو في الحين */
    E.img.addEventListener('load', () => learn(at, E.img))
    E.strip.addEventListener(
      'load',
      (e) => {
        const t = e.target as HTMLElement
        const b = t.closest ? t.closest<HTMLElement>('[data-i]') : null
        if (b) learn(Number(b.dataset.i), t as HTMLImageElement)
      },
      true,
    )
    wire()
  }

  /* الكلام والأسهم بلغة الصفحة وقت الحلّة */
  const speak = () => {
    const fr = (document.documentElement.lang || 'ar').startsWith('fr')
    rtl = (document.documentElement.getAttribute('dir') ?? 'rtl') === 'rtl'
    W = words(fr)
    if (!dlg) return
    dlg.setAttribute('aria-label', W.dialog)
    dlg.querySelector('[data-gv-close]')!.setAttribute('aria-label', W.close)
    dlg.querySelector('.gv-days')!.setAttribute('aria-label', W.days)
    dlg.querySelector('.gv-strip')!.setAttribute('aria-label', W.all)
    E.prev.setAttribute('aria-label', W.prev)
    E.next.setAttribute('aria-label', W.next)
    E.prev.innerHTML = rtl ? IC_R : IC_L
    E.next.innerHTML = rtl ? IC_L : IC_R
    E.hint.textContent = W.hint
  }

  const learn = (i: number, im: HTMLImageElement) => {
    if (!S || !S.items[i] || !im.naturalWidth) return
    const a = im.naturalWidth / im.naturalHeight
    if (Math.abs((S.items[i]._ar || 0) - a) < 0.01) return
    S.items[i]._ar = a
    if (i === at) fit()
  }

  /* الإطار: أكبر ما تسمح المساحة، بشكل الصورة متاعها */
  const fit = () => {
    if (!S || at < 0) return
    const cs = getComputedStyle(E.stage)
    const w = E.stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
    const h = E.stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
    const a = S.items[at]._ar || 4 / 3
    let fw = w
    let fh = fw / a
    if (fh > h) {
      fh = h
      fw = fh * a
    }
    E.img.style.width = `${Math.max(40, Math.round(fw))}px`
    E.img.style.height = `${Math.max(40, Math.round(fh))}px`
  }

  const thumbHTML = (it: GalleryItem, i: number) =>
    `<li><button class="gv-th" type="button" data-i="${i}" aria-label="${esc(W.photo(i + 1))}${it.cap ? `${W.comma}${esc(it.cap)}` : ''}"><img src="${esc(it.thumb || it.src)}" alt="" width="160" height="160" loading="lazy" decoding="async"></button></li>`
  const stripHTML = () => {
    const s = S!
    if (s.days) {
      return s.groups
        .map(
          (G, k) =>
            `<li class="gv-grp" data-gk="${k}"><span class="gv-grp-h" aria-hidden="true">${esc(G.name)}</span><ol>${s.items
              .slice(G.first, G.first + G.n)
              .map((it, j) => thumbHTML(it, G.first + j))
              .join('')}</ol></li>`,
        )
        .join('')
    }
    let g: string | null = null
    return s.items
      .map((it, i) => {
        let sep = ''
        if (it.group && it.group !== g) {
          g = it.group
          sep = `<li class="gv-sep" aria-hidden="true"><span>${esc(g)}</span></li>`
        }
        return `${sep}${thumbHTML(it, i)}`
      })
      .join('')
  }

  /* ---------- صورة وحدة: النسخة الصغيرة في الحين (مضبّبة)، والكبيرة كي تحضر ---------- */
  const paint = (n: number) => {
    const s = S!
    at = n
    want = n
    const it = s.items[n]
    const N = s.items.length
    const G = s.days ? s.groups[it._g ?? 0] : null
    const pos = G ? n - G.first + 1 : n + 1
    E.n.textContent = String(pos)
    E.total.textContent = String(G ? G.n : N)
    E.cap.textContent = it.cap || ''
    E.prog.style.setProperty('--p', String((n + 1) / N))
    E.img.alt = it.alt || it.cap || W.photo(n + 1)
    E.live.textContent = G
      ? `${W.of(pos, G.n)}${W.comma}${G.name}${lastG !== it._g ? `${W.comma}${W.day((it._g ?? 0) + 1, s.groups.length)}` : ''}`
      : `${W.of(n + 1, N)}${it.cap ? `${W.comma}${it.cap}` : ''}`
    if (G) days(it._g ?? 0, pos)
    const t = ++ticket
    /* النسخة الصغيرة الأولى: اللي في الصفحة كان تحمّلت، وإلّا الـthumb */
    const ti = imgOf(s.tile ? s.tile(n) : n === start ? opener : null)
    const have = ti && ti.complete && ti.naturalWidth ? ti.currentSrc || ti.src : ''
    const lowSrc = have || it.thumb || ''
    const low = Boolean(lowSrc && lowSrc !== it.src)
    E.img.src = low ? lowSrc : it.src
    E.img.classList.toggle('is-low', low)
    E.stage.classList.add('is-loading')
    fit()
    const big = new Image()
    big.decoding = 'async'
    big.src = it.src
    const done = () => {
      if (t !== ticket) return
      E.img.src = it.src
      E.img.classList.remove('is-low')
      E.stage.classList.remove('is-loading')
      learn(n, big)
    }
    ;(big.decode ? big.decode() : new Promise((r) => (big.onload = r))).then(done, done)
    /* الضوء اللي وراها: نفس الصورة مضبّبة */
    ambK ^= 1
    E.amb[ambK].src = it.thumb || it.src
    /* الشريط */
    E.strip.querySelectorAll<HTMLElement>('.gv-th').forEach((b) => {
      const on = Number(b.dataset.i) === n
      b.classList.toggle('is-on', on)
      if (on) b.setAttribute('aria-current', 'true')
      else b.removeAttribute('aria-current')
    })
    const th = E.strip.querySelector(`[data-i="${n}"]`)
    if (th) th.scrollIntoView({ block: 'nearest', inline: 'center', behavior: RM.matches || !dlg!.classList.contains('is-in') ? 'auto' : 'smooth' })
    ;[n + 1, n - 1].forEach((k) => {
      const im = new Image()
      im.decoding = 'async'
      im.src = s.items[(k + N) % N].src
    })
    if (s.onshow) {
      try {
        s.onshow(n)
      } catch {
        /* مشكلة الصفحة */
      }
    }
  }

  /* ---------- الأيّام: الفرز فوق، الصناديق في الشريط، واللافتة كي تدخل نهار جديد ---------- */
  const days = (gi: number, pos: number) => {
    const s = S!
    const G = s.groups[gi]
    const smooth: ScrollBehavior = RM.matches || !dlg!.classList.contains('is-in') ? 'auto' : 'smooth'
    E.days.querySelectorAll<HTMLElement>('.gv-day').forEach((b, k) => {
      const on = k === gi
      b.classList.toggle('is-on', on)
      b.setAttribute('aria-pressed', String(on))
      if (on) {
        b.style.setProperty('--p', String(pos / G.n))
        const box = E.days
        const x = b.offsetLeft + b.offsetWidth / 2 - box.clientWidth / 2
        if (box.scrollWidth > box.clientWidth) box.scrollTo({ left: x, behavior: smooth })
      }
    })
    E.strip.querySelectorAll('.gv-grp').forEach((g, k) => g.classList.toggle('is-on', k === gi))
    if (lastG !== -1 && gi !== lastG && dlg!.classList.contains('is-in')) {
      E.flag.innerHTML = `<b>${esc(G.name)}</b><span>${esc(W.dayFlag(gi + 1, s.groups.length))}</span><em>${G.n} ${W.plural(G.n)}</em>`
      E.flag.classList.remove('is-on')
      void E.flag.offsetWidth
      E.flag.classList.add('is-on')
      clearTimeout(flagT)
      flagT = window.setTimeout(() => E.flag.classList.remove('is-on'), 1600)
    }
    lastG = gi
  }
  const jumpDay = (d: number) => {
    const s = S!
    if (!s.days) return
    const gi = Math.max(0, Math.min(s.groups.length - 1, (s.items[want]._g ?? 0) + d))
    const f = s.groups[gi].first
    if (f !== want) go(f, f > want ? 1 : -1)
  }

  /* في العربي الصورة اللي بعد تدخل من اليسار واللي تخلّيها تخرج على اليمين (في الفرنسي بالعكس). الصورة تتبدّل في
     الحين؛ الزلقة تصويرة للقديمة (شبح) تطير */
  const go = (n: number, dir: number, fromX = 0) => {
    const s = S!
    const N = s.items.length
    if (N < 2) return
    n = (n + N) % N
    if (n === want && !fromX) return
    unzoom()
    const sx = rtl ? 1 : -1
    const f = E.fig
    f.style.transform = ''
    if (!RM.matches && f.offsetWidth) {
      const r = f.getBoundingClientRect()
      const sr = E.stage.getBoundingClientRect()
      const ghost = f.cloneNode(true) as HTMLElement
      ghost.classList.add('gv-ghost')
      ghost.removeAttribute('style')
      Object.assign(ghost.style, { left: `${r.left - sr.left}px`, top: `${r.top - sr.top}px`, width: `${r.width}px`, height: `${r.height}px` })
      E.stage.appendChild(ghost)
      const far = Math.max(E.stage.clientWidth * 0.45, Math.abs(fromX) + 60)
      const a = ghost.animate(
        [
          { transform: `translateX(${fromX}px) rotate(${fromX / 90}deg)`, opacity: fromX ? 0.85 : 1 },
          { transform: `translateX(${dir * sx * far}px) rotate(${dir * sx * 5}deg)`, opacity: 0 },
        ],
        { duration: 300, easing: 'cubic-bezier(.4, 0, .7, 1)', fill: 'forwards' },
      )
      const drop = () => ghost.remove()
      a.finished.then(drop, drop)
      setTimeout(drop, 700)
    }
    f.getAnimations().forEach((x) => x.cancel())
    f.style.transform = ''
    f.style.opacity = ''
    paint(n)
    if (!RM.matches)
      f.animate(
        [
          { transform: `translateX(${-dir * sx * 90}px) scale(.96)`, opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 380, easing: EASE },
      )
  }
  const step = (d: number) => go(want + d, d)

  /* ---------- التكبير (ضغطتين)، والصورة تتبع الفارة ولّا الصبع ---------- */
  let org = [0, 0]
  const origin = (x: number, y: number) => {
    const w = E.img.offsetWidth
    const h = E.img.offsetHeight
    org = [Math.max(0, Math.min(w, x)), Math.max(0, Math.min(h, y))]
    E.img.style.transformOrigin = `${org[0]}px ${org[1]}px`
  }
  const toZoom = (cx: number, cy: number) => {
    const r = E.fig.getBoundingClientRect()
    zoomed = !zoomed
    if (zoomed) origin(cx - r.left, cy - r.top)
    E.fig.classList.toggle('is-zoom', zoomed)
  }
  const unzoom = () => {
    if (!zoomed) return
    zoomed = false
    E.fig.classList.remove('is-zoom')
  }

  /* ---------- الحلّان والسكّان: الصورة تطير من بلاصتها وترجعلها ---------- */
  const imgOf = (el: Element | null | undefined): HTMLImageElement | null =>
    el ? (el.tagName === 'IMG' ? (el as HTMLImageElement) : el.querySelector ? el.querySelector('img') : null) : null
  const fly = (el: Element | null, back = false) => {
    if (!el) return null
    const r0 = el.getBoundingClientRect()
    if (!r0.width || r0.bottom < 0 || r0.top > innerHeight) return null
    const r1 = E.fig.getBoundingClientRect()
    if (!r1.width) return null
    const s = Math.max(r0.width / r1.width, r0.height / r1.height)
    const dx = r0.left + r0.width / 2 - (r1.left + r1.width / 2)
    const dy = r0.top + r0.height / 2 - (r1.top + r1.height / 2)
    const ix = Math.max(0, (r1.width - r0.width / s) / 2)
    const iy = Math.max(0, (r1.height - r0.height / s) / 2)
    let rad = 0
    for (let p: Element | null = el, k = 0; p && k < 3 && !rad; p = p.parentElement, k++) rad = parseFloat(getComputedStyle(p).borderTopLeftRadius) || 0
    const from = { transform: `translate(${dx}px, ${dy}px) scale(${s})`, clipPath: `inset(${iy}px ${ix}px round ${(rad || 12) / s}px)` }
    const to = { transform: 'none', clipPath: 'inset(0px 0px round 16px)' }
    return E.fig.animate(back ? [to, from] : [from, to], { duration: back ? 320 : 460, easing: EASE, fill: back ? 'forwards' : 'none' })
  }

  let opener: Element | null = null
  let start = 0
  const open = (o: GalleryOpen) => {
    if (!o || !o.items || !o.items.length) return
    if (!dlg) build()
    if (dlg!.open) return
    speak()
    const items = o.items.map((x) => ({ ...x }))
    const groups: Group[] = []
    items.forEach((it, i) => {
      const last = groups[groups.length - 1]
      if (it.group && last && last.name === it.group) last.n++
      else if (it.group) groups.push({ name: it.group, first: i, n: 1 })
      it._g = it.group ? groups.length - 1 : -1
    })
    const N = items.length
    S = { title: o.title || '', tile: o.tile || null, onshow: o.onshow || null, items, groups, days: N > 1 && groups.length > 1 && items.every((it) => (it._g ?? -1) >= 0) }
    const s = S
    dlg!.classList.toggle('has-days', s.days)
    E.days.innerHTML = s.days
      ? s.groups
          .map((G, k) => `<button class="gv-day" type="button" data-g="${k}" aria-pressed="false" aria-label="${esc(G.name)}: ${G.n} ${W.plural(G.n)}"><b>${esc(G.name)}</b><em>${G.n}</em><i aria-hidden="true"></i></button>`)
          .join('')
      : ''
    E.flag.classList.remove('is-on')
    lastG = -1
    start = Math.max(0, Math.min(N - 1, Number(o.index) || 0))
    opener = o.opener || document.activeElement
    const oi = imgOf(opener)
    if (oi && oi.naturalWidth && !s.items[start]._ar) s.items[start]._ar = oi.naturalWidth / oi.naturalHeight
    E.title.textContent = s.title
    E.total.textContent = String(N)
    dlg!.classList.toggle('is-single', N < 2)
    E.strip.innerHTML = N < 2 ? '' : stripHTML()
    unzoom()
    closing = false
    document.documentElement.classList.add('gv-lock')
    dlg!.classList.remove('is-in')
    dlg!.showModal()
    dlg!.focus({ preventScroll: true })
    at = -1
    paint(start)
    void dlg!.offsetWidth
    dlg!.classList.add('is-in')
    if (!RM.matches) fly(oi)
    if (matchMedia('(hover: none)').matches && !sessionStorage.getItem('gv-hint')) {
      sessionStorage.setItem('gv-hint', '1')
      E.hint.classList.add('is-on')
      setTimeout(() => E.hint.classList.remove('is-on'), 2600)
    }
  }

  const tileFor = (i: number) => {
    const el = S && S.tile ? S.tile(i) : null
    return el || (i === start ? opener : null)
  }
  const close = (how: 'key' | 'pointer' | 'api') => {
    if (!dlg || !dlg.open || closing) return
    closing = true
    unzoom()
    const tile = tileFor(at)
    const pic = imgOf(tile)
    if (pic && !RM.matches) {
      const r = pic.getBoundingClientRect()
      if (r.bottom < 60 || r.top > innerHeight - 40) pic.scrollIntoView({ block: 'center', behavior: 'instant' })
    }
    dlg.classList.remove('is-in')
    E.fig.getAnimations().forEach((a) => a.cancel())
    const a =
      (!RM.matches && fly(pic, true)) ||
      E.fig.animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'scale(.94)' },
        ],
        { duration: RM.matches ? 120 : 220, easing: 'ease-in', fill: 'forwards' },
      )
    let ended = false
    const end = () => {
      if (ended) return
      ended = true
      dlg!.close()
      E.fig.getAnimations().forEach((x) => x.cancel())
      document.documentElement.classList.remove('gv-lock')
      closing = false
      /* التركيز يرجع وين كان الزائر، بلا الحلقة الصفراء كان موش بالكلافيي */
      const back = ((tile && tile.closest && tile.closest('button, a, [tabindex]')) || opener) as HTMLElement | null
      if (back && back.focus && document.contains(back)) {
        if (how !== 'key') {
          back.classList.add('gv-quiet')
          back.addEventListener('blur', () => back.classList.remove('gv-quiet'), { once: true })
        }
        back.focus({ preventScroll: true })
      }
    }
    a.finished.then(end, end)
    setTimeout(end, 520)
  }

  /* ---------- الأحداث ---------- */
  let px: number | null = null
  let py = 0
  let dx = 0
  let dragged = false
  let o0 = [0, 0]
  let lastTap = 0
  let tapZoom = -1e4
  let tapAt = [0, 0]
  const wire = () => {
    const d = dlg!
    d.addEventListener('cancel', (e) => {
      e.preventDefault()
      close('key')
    })
    d.addEventListener('click', (e) => {
      if (dragged) {
        dragged = false
        return
      }
      const target = e.target as HTMLElement
      const s = target.closest<HTMLElement>('[data-gv-step]')
      if (s) {
        step(Number(s.dataset.gvStep))
        return
      }
      const day = target.closest<HTMLElement>('.gv-day')
      if (day) {
        const f = S!.groups[Number(day.dataset.g)].first
        if (f !== want) go(f, f > want ? 1 : -1)
        return
      }
      const th = target.closest<HTMLElement>('[data-i]')
      if (th) {
        const n = Number(th.dataset.i)
        go(n, n > want ? 1 : -1)
        return
      }
      if (target.closest('[data-gv-close]')) {
        close(e.detail ? 'pointer' : 'key')
        return
      }
      if (target === E.stage || target === d || target.closest('.gv-amb')) close('pointer')
    })
    d.addEventListener('keydown', (e) => {
      const k = ({ ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 } as Record<string, number>)[e.key]
      if (k) {
        e.preventDefault()
        step(k)
        return
      }
      if (e.key === 'PageDown' || e.key === 'PageUp') {
        e.preventDefault()
        jumpDay(e.key === 'PageDown' ? 1 : -1)
        return
      }
      if (e.key === 'Home') {
        e.preventDefault()
        go(0, -1)
      }
      if (e.key === 'End') {
        e.preventDefault()
        go(S!.items.length - 1, 1)
      }
    })
    E.img.addEventListener('dblclick', (e) => {
      if (performance.now() - tapZoom > 600) toZoom(e.clientX, e.clientY)
    })
    E.stage.addEventListener('pointerdown', (e) => {
      if (e.button || (e.target as HTMLElement).closest('button')) return
      px = e.clientX
      py = e.clientY
      dx = 0
      dragged = false
      o0 = org.slice()
    })
    E.stage.addEventListener('pointermove', (e) => {
      if (zoomed && e.pointerType === 'mouse' && px === null) {
        const r = E.fig.getBoundingClientRect()
        origin(e.clientX - r.left, e.clientY - r.top)
        return
      }
      if (px === null) return
      const mx = e.clientX - px
      const my = e.clientY - py
      if (!dragged && Math.hypot(mx, my) < 8) return
      if (!dragged) {
        dragged = true
        try {
          E.stage.setPointerCapture(e.pointerId)
        } catch {
          /* الصبع تنحّى */
        }
      }
      if (zoomed) {
        origin(o0[0] - mx / (ZOOM - 1), o0[1] - my / (ZOOM - 1))
        return
      }
      if (S!.items.length < 2) return
      dx = mx
      E.fig.style.transform = `translateX(${dx}px) rotate(${dx / 90}deg)`
      E.fig.style.opacity = String(1 - Math.min(0.4, Math.abs(dx) / 700))
    })
    const up = (e: PointerEvent) => {
      if (px === null) return
      const wasDrag = dragged
      px = null
      if (wasDrag && !zoomed && S!.items.length > 1) {
        E.fig.style.opacity = ''
        if (Math.abs(dx) > 60) {
          const k = dx > 0 === rtl ? 1 : -1
          go(want + k, k, dx)
          return
        }
        const from = E.fig.style.transform
        E.fig.style.transform = ''
        if (!RM.matches) E.fig.animate([{ transform: from }, { transform: 'none' }], { duration: 260, easing: EASE })
        return
      }
      if (wasDrag || e.type === 'pointercancel' || e.pointerType === 'mouse') return
      /* باللمس: دقّتين على الصورة يكبّرو ولّا يصغّرو */
      const now = performance.now()
      if (now - lastTap < 320 && Math.hypot(e.clientX - tapAt[0], e.clientY - tapAt[1]) < 30 && (e.target as HTMLElement).closest('.gv-fig')) {
        lastTap = 0
        tapZoom = now
        toZoom(e.clientX, e.clientY)
        dragged = true // الضغطة اللي تجي بعدها ما تتحسبش
      } else {
        lastTap = now
        tapAt = [e.clientX, e.clientY]
      }
    }
    E.stage.addEventListener('pointerup', up)
    E.stage.addEventListener('pointercancel', up)
    addEventListener('resize', () => {
      if (d.open) fit()
    })
  }

  return { open, close: () => close('api'), isOpen: () => Boolean(dlg && dlg.open) }
}
