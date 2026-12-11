'use client'

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { CitizenLink } from '@/components/HeaderAccount'
import { amountWords } from '@/lib/amount-words'
import { installPicker } from '@/lib/ds/picker'
import type { Locale } from '@/lib/i18n'
import { dsCover, type DsArch, type DsModel } from '@/components/ds/modeles/model-data'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * النماذج = modeles.html متاع التصميم (07/12/2026، allabina-desing): الشريط (المساحة، النوع، الترتيب)، الشبكة، «شكون رسم
 * النماذج هاذي؟»، «أفكار للداخل» والنافذة اللي تحلّ النموذج (التصاور، المعطيات، الكلفة). الحركة كلّها من modeles.js وpicker.js
 * كيما هي — الفرق الوحيد: المعطيات من القاعدة (النماذج المنشورة، الأحدث في الأوّل) والتقدير من المحاكي نفسو، موش أرقام مكتوبة.
 *
 * الصفحة مخبّية (الخادم يرسم الشبكة الكلّ): الفرز في المتصفّح، والعنوان يتبدّل كيما التصميم (?s ?t ?a ?m) بلا ما تتعاود
 * الصفحة. «/modeles?s=small» يجي من نسختو المخبّية (/modeles/s/small، الـmiddleware) والفرز يبدا منو.
 */

const TYPE_ORDER = ['villa', 'maison', 'duplex', 'appartement', 'autre']
/** روابط التصميم (?t=dar · ?t=appart) تتقرا زادة */
const TYPE_ALIAS: Record<string, string> = { dar: 'maison', appart: 'appartement' }
const SIZE_KEYS = ['', 'small', 'medium', 'large'] as const
const sizeOk = (k: string, m2: number) => (k === 'small' ? m2 < 100 : k === 'medium' ? m2 >= 100 && m2 <= 160 : k === 'large' ? m2 > 160 : true)
const file = (id: string, w: number) => `/api/files/model/${id}?w=${w}`
const partner = (id: string, w: number) => `/api/files/partner/${id}?w=${w}`
const mark = (name: string) => (/X$/.test(name) ? 'X' : name.replace(/^(مكتب|cabinet)\s+/i, '').replace(/^ال/, '').trim().charAt(0))

function Ic3d({ name, size }: { name: string; size: number }) {
  const b = `/ds/icons/ai/${name}`
  // eslint-disable-next-line @next/next/no-img-element -- أيقونات التصميم بنسخها الأربعة، كيما هي
  return <img className="ic3d" src={`${b}.webp`} srcSet={`${b}-64.webp 64w, ${b}-128.webp 128w, ${b}-192.webp 192w, ${b}.webp 256w`} sizes={`auto, ${size}px`} alt="" width={256} height={256} loading="lazy" decoding="async" />
}
const Glyph = ({ id, className = 'i' }: { id: string; className?: string }) => (
  <svg className={className} aria-hidden="true">
    <use href={iconHref(id)} />
  </svg>
)

type State = { size: string; type: string; arch: string; sort: string }

export default function ModelsDs({
  locale,
  models,
  archs,
  initialSize,
  ttc,
  regionNote,
  cta,
}: {
  locale: Locale
  models: DsModel[]
  archs: DsArch[]
  /** الفرز بالمساحة من العنوان (/modeles/s/<band>) */
  initialSize: string
  /** المحاكي بالأداءات (tax_mode ttc) */
  ttc: boolean
  /** «السوم يتبدّل حسب الجهة…» كي الحاسبة الذكية فيها أكثر من جهة */
  regionNote: string | null
  /** «عجبك نموذج؟» (من الخادم) — قبل النافذة كيما التصميم */
  cta: ReactNode
}) {
  const fr = locale === 'fr'
  const L = (ar: string, f: string) => (fr ? f : ar)
  const to = (p: string) => `/${locale}${p}`
  const TYPES: Record<string, string> = { villa: L('فيلا', 'Villa'), maison: L('دار', 'Maison'), duplex: L('دوبلكس', 'Duplex'), appartement: L('شقّة', 'Appartement'), autre: L('نوع آخر', 'Autre') }
  const SIZES: Record<string, string> = { '': L('الكلّ', 'Tous'), small: L('أقلّ من 100 م²', 'Moins de 100 m²'), medium: L('من 100 لـ160 م²', 'De 100 à 160 m²'), large: L('أكثر من 160 م²', 'Plus de 160 m²') }
  const VIEWS = [L('الواجهة', 'La façade'), L('البلان 3D', 'Le plan 3D'), L('البلان 2D', 'Le plan 2D'), L('من الداخل', 'L’intérieur')]
  const STAGES: Record<string, string> = { gros_oeuvre: L('الهيكل (الأشغال الكبرى)', 'Le gros œuvre (structure)'), semi_fini: L('نصف جاهز (من غير تشطيب)', 'Semi-fini (sans finitions)'), fini: L('مع التشطيب', 'Avec finitions') }
  const rooms = (n: number) => (fr ? `${n} chambre${n > 1 ? 's' : ''}` : n === 1 ? 'غرفة' : n === 2 ? 'زوز غرف' : `${n} غرف`)
  const levels = (m: DsModel) => (m.ty === 'appartement' ? L('مستوى واحد', 'Un niveau') : m.fl === 1 ? L('أرضي', 'Plain-pied') : m.fl === 2 ? L('بطابق', 'R+1') : L(`${m.fl} مستويات`, `R+${m.fl - 1}`))
  const k = (v: number) => Math.round(v / 1000).toLocaleString('fr-FR').replace(/ | /g, ' ')

  const [S, setS] = useState<State>({ size: initialSize, type: '', arch: '', sort: 'new' })
  // كلّ فرز يعاود يرسم الشبكة: البطاقات تدخل وحدة بعد وحدة (md-card.is-new)
  const [paint, setPaint] = useState(0)
  const typeSel = useRef<HTMLSelectElement>(null)
  const sortSel = useRef<HTMLSelectElement>(null)
  const listRef = useRef<HTMLElement>(null)

  const base = useMemo(() => models.filter((m) => (!S.type || m.ty === S.type) && (!S.arch || m.a === S.arch)), [models, S.type, S.arch])
  const shown = useMemo(() => {
    const r = base.filter((m) => sizeOk(S.size, m.m2))
    if (S.sort === 'small') r.sort((a, b) => a.m2 - b.m2)
    if (S.sort === 'big') r.sort((a, b) => b.m2 - a.m2)
    return r
  }, [base, S.size, S.sort])
  const types = TYPE_ORDER.filter((x) => models.some((m) => m.ty === x))
  const onArch = archs.find((a) => a.s === S.arch)

  /* ---------- العنوان: ?s ?t ?a ?m كيما التصميم ---------- */
  const writeUrl = useCallback((st: State, model: string) => {
    const u = new URL(window.location.href)
    ;([['s', st.size], ['t', st.type], ['a', st.arch], ['m', model]] as const).forEach(([n, v]) => (v ? u.searchParams.set(n, v) : u.searchParams.delete(n)))
    window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash)
  }, [])
  const update = (patch: Partial<State>) => {
    const next = { ...S, ...patch }
    setS(next)
    setPaint((n) => n + 1)
    writeUrl(next, '')
  }

  // «اختيار» التصميم (picker.js) على الزوز select
  useEffect(() => {
    const scope = listRef.current?.querySelector<HTMLElement>('.md-selects')
    if (!scope) return
    return installPicker(scope)
  }, [])
  // الـselect يتبع الحالة (كيما typeSel.value = S.type في التصميم: الزرّ يتبدّل معاه)
  useEffect(() => {
    if (typeSel.current && typeSel.current.value !== S.type) typeSel.current.value = S.type
    if (sortSel.current && sortSel.current.value !== S.sort) sortSel.current.value = S.sort
  }, [S.type, S.sort])

  /* =========================================================
     النافذة (md-pop)
     ========================================================= */
  const [cur, setCur] = useState<{ m: DsModel; img: string; n: number } | null>(null)
  const [hidden, setHidden] = useState(true)
  const [isOpen, setIsOpen] = useState(false)
  const [at, setAt] = useState(0)
  const popRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLUListElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const infoRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const fromRef = useRef<Element | null>(null)
  const closeT = useRef(0)
  const stateRef = useRef({ S, shown, cur, at, hidden })
  stateRef.current = { S, shown, cur, at, hidden }
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const slides = cur ? cur.m.g : []
  const dir = () => (trackRef.current && getComputedStyle(trackRef.current).direction === 'rtl' ? -1 : 1)
  const go = useCallback((n: number, smooth = true) => {
    const track = trackRef.current
    const count = stateRef.current.cur?.m.g.length ?? 0
    if (!track || count === 0) return
    n = Math.max(0, Math.min(count - 1, n))
    track.scrollTo({ left: dir() * n * track.clientWidth, behavior: smooth && !reduce() ? 'smooth' : 'auto' })
    setAt(n)
  }, [])

  const open = useCallback((slug: string, img = '', opener: Element | null = null) => {
    const m = models.find((x) => x.s === slug)
    if (!m) return
    window.clearTimeout(closeT.current)
    fromRef.current = opener ?? document.activeElement
    setCur((c) => ({ m, img, n: (c?.n ?? 0) + 1 }))
    setHidden(false)
    document.documentElement.classList.add('md-lock')
    requestAnimationFrame(() => requestAnimationFrame(() => setIsOpen(true)))
  }, [models])

  const close = useCallback(() => {
    if (stateRef.current.hidden) return
    setIsOpen(false)
    writeUrl(stateRef.current.S, '')
    window.clearTimeout(closeT.current)
    closeT.current = window.setTimeout(() => {
      setHidden(true)
      if (panelRef.current) panelRef.current.style.translate = ''
      document.documentElement.classList.remove('md-lock')
      const c = stateRef.current.cur
      const back = fromRef.current && document.contains(fromRef.current) ? fromRef.current : c ? document.querySelector(`.md-grid [data-m="${c.m.s}"]`) : null
      ;(back as HTMLElement | null)?.focus?.({ preventScroll: true })
    }, reduce() ? 0 : 380)
  }, [writeUrl])

  // النموذج تبدّل: نرجعو للفوق، ونمشيو للتصويرة المطلوبة بلا حركة (fill في التصميم)
  useLayoutEffect(() => {
    if (!cur) return
    if (infoRef.current) infoRef.current.scrollTop = 0
    if (bodyRef.current) bodyRef.current.scrollTop = 0
    let want = cur.img ? cur.m.g.findIndex((x) => x[0] === cur.img) : 0
    if (want < 0) want = Math.max(0, cur.m.g.findIndex((x) => x[1] === 3))
    go(want, false)
    panelRef.current?.focus({ preventScroll: true })
    writeUrl(stateRef.current.S, cur.m.s)
  }, [cur, go, writeUrl])

  // التصويرة المختارة تقعد ظاهرة في سطر التصاور الصغار
  useEffect(() => {
    const tabs = tabsRef.current
    const t = tabs?.children[at] as HTMLElement | undefined
    if (!tabs || !t) return
    const a = t.getBoundingClientRect()
    const b = tabs.getBoundingClientRect()
    if (a.left < b.left) tabs.scrollBy({ left: a.left - b.left - 12, behavior: reduce() ? 'auto' : 'smooth' })
    else if (a.right > b.right) tabs.scrollBy({ left: a.right - b.right + 12, behavior: reduce() ? 'auto' : 'smooth' })
  }, [at, cur])

  // السحب بالصبع في التصاور الكبار
  useEffect(() => {
    const track = trackRef.current
    if (!track || hidden) return
    let t = 0
    const onScroll = () => {
      window.clearTimeout(t)
      t = window.setTimeout(() => {
        const n = Math.round(Math.abs(track.scrollLeft) / Math.max(1, track.clientWidth))
        const count = stateRef.current.cur?.m.g.length ?? 0
        if (n !== stateRef.current.at && n < count) setAt(n)
      }, 80)
    }
    track.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.clearTimeout(t)
      track.removeEventListener('scroll', onScroll)
    }
  }, [hidden, cur])

  // الكلافيي: Escape يسكّر، الأسهم تبدّل التصويرة، Tab يقعد داخل النافذة
  useEffect(() => {
    if (hidden) return
    const onKey = (e: KeyboardEvent) => {
      const panel = panelRef.current
      if (!panel) return
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
        return
      }
      const target = e.target as Element | null
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !target?.closest('input, select, textarea')) {
        e.preventDefault()
        // العربي: اليسار = اللي بعدو؛ الفرنسي بالعكس
        const rtl = getComputedStyle(panel).direction === 'rtl'
        go(stateRef.current.at + ((e.key === 'ArrowLeft') === rtl ? 1 : -1))
        return
      }
      if (e.key === 'Tab') {
        const f = [...panel.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), [tabindex="0"]')].filter((x) => x.offsetParent !== null)
        if (!f.length) return
        const first = f[0]
        const last = f[f.length - 1]
        if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [hidden, close, go])

  /* الهاتف: تسحب الورقة لتحت من المقبض باش تسكّرها */
  const drag = useRef<{ y0: number | null; dy: number }>({ y0: null, dy: 0 })
  const gripDown = (e: React.PointerEvent<HTMLDivElement>) => {
    drag.current = { y0: e.clientY, dy: 0 }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* a pointer that is already gone */
    }
    popRef.current?.classList.add('is-drag')
  }
  const gripMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (d.y0 === null) return
    d.dy = Math.max(0, e.clientY - d.y0)
    if (panelRef.current) panelRef.current.style.translate = `0 ${d.dy}px`
  }
  const gripUp = () => {
    const d = drag.current
    if (d.y0 === null) return
    d.y0 = null
    popRef.current?.classList.remove('is-drag')
    if (panelRef.current) panelRef.current.style.translate = ''
    if (d.dy > 110) close()
  }

  // الضغطة على بطاقة (الشبكة، «آخر النماذج») ولّا تصاور الواجهة تحلّ النموذج في النافذة؛ Ctrl/⌘ يحلّ صفحتو كاملة.
  // على <main> (موش document): تجي قبل تبديل الصفحة (DsRuntime)، وبعد الشريط اللي يدور كي يبلع ضغطة السحب
  useEffect(() => {
    const main = listRef.current?.closest('main')
    if (!main) return
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('[data-m], [data-hero-m]') as HTMLElement | null
      if (!a) return
      e.preventDefault()
      open(a.dataset.m ?? a.dataset.heroM ?? '', '', a)
    }
    main.addEventListener('click', onClick)
    return () => main.removeEventListener('click', onClick)
  }, [open])

  // العنوان: الفرز (?s ?t ?a) والنموذج المطلوب (?m) يتحلّو أوّل ما تتحلّ الصفحة
  useEffect(() => {
    const p = new URL(window.location.href).searchParams
    const s = p.get('s') ?? ''
    const t0 = p.get('t') ?? ''
    const t = TYPE_ALIAS[t0] ?? t0
    const a = p.get('a') ?? ''
    const next: State = {
      size: (SIZE_KEYS as readonly string[]).includes(s) && s ? s : initialSize,
      type: models.some((m) => m.ty === t) ? t : '',
      arch: archs.some((x) => x.s === a) ? a : '',
      sort: 'new',
    }
    if (next.size !== initialSize || next.type || next.arch) setS(next)
    const want = p.get('m')
    if (want && models.some((m) => m.s === want)) open(want)
    return () => {
      window.clearTimeout(closeT.current)
      document.documentElement.classList.remove('md-lock')
    }
    // مرّة وحدة كي تتحلّ الصفحة
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const scrollToList = () => document.getElementById('md-list')?.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' })
  const strip = useRef<HTMLUListElement>(null)
  const stripGo = (d: number) => {
    const el = strip.current
    if (!el) return
    el.scrollBy({ left: Math.max(260, el.clientWidth * 0.8) * d * (fr ? -1 : 1), behavior: reduce() ? 'auto' : 'smooth' })
  }
  const inside = models.flatMap((m) => m.g.filter((x) => x[1] === 3).map((x) => ({ m, id: x[0] })))

  /* ---------- بطاقة نموذج (modeles.js: card) ---------- */
  const card = (m: DsModel, i: number) => {
    const plan = m.g.find((x) => x[1] === 1)?.[0]
    const cover = dsCover(m)
    return (
      <li key={m.s} className="md-card is-new" style={{ '--k': Math.min(i, 12) } as CSSProperties}>
        <a className="md-open" href={to(`/modeles/${m.s}`)} data-m={m.s}>
          <span className="md-ph">
            {cover && (
              // eslint-disable-next-line @next/next/no-img-element -- تصاور النماذج من /api/files بمقاساتها، كيما التصميم
              <img className="md-ph-a" src={file(cover, 640)} srcSet={`${file(cover, 320)} 320w, ${file(cover, 640)} 640w`} sizes="(max-width: 640px) 46vw, (max-width: 1100px) 31vw, 290px" alt={m.t} width={640} height={480} loading={i < 8 ? 'eager' : 'lazy'} decoding="async" />
            )}
            {plan && (
              // eslint-disable-next-line @next/next/no-img-element -- البلان 3D يبان كي تمرّ عليها الفأرة
              <img className="md-ph-b" src={file(plan, 640)} alt="" width={640} height={480} loading="lazy" decoding="async" />
            )}
            <span className="md-m2">
              <bdi>{m.m2}</bdi>
              <small>{L('م²', 'm²')}</small>
            </span>
            <span className="md-views" aria-hidden="true">
              {m.g.map((x) => (
                <i key={x[0]}></i>
              ))}
            </span>
          </span>
          <span className="md-body">
            <span className="md-by">
              <span className="md-av" aria-hidden="true">
                {mark(m.by)}
              </span>
              <span>{m.by}</span>
              {m.ex && <em className="md-tag">{L('مثال', 'Exemple')}</em>}
            </span>
            <b>{m.t}</b>
            <span className="md-specs">
              <span>{TYPES[m.ty] ?? m.ty}</span>
              {m.bd !== null && <span>{rooms(m.bd)}</span>}
              <span>{levels(m)}</span>
            </span>
          </span>
        </a>
      </li>
    )
  }

  /* ---------- النافذة: المعطيات (modeles.js: fill) ---------- */
  const info = (m: DsModel) => {
    const i = shown.indexOf(m)
    const sf = Math.max(1, ...m.c.map((c) => c[2]))
    const bar = (lo: number, hi: number) => ({ '--a': `${((lo / sf) * 100).toFixed(1)}%`, '--w': `${(((hi - lo) / sf) * 100).toFixed(1)}%` }) as CSSProperties
    const arch = archs.find((a) => a.s === m.a)
    const start = to(`/citoyen/projet?modele=${m.id}`)
    const words = (v: number) => amountWords(Math.round(v / 1000) * 1000, locale, { afterPreposition: true })
    return (
      <>
        <p className="md-pi-by">
          <span className="md-av" aria-hidden="true">
            {mark(m.by)}
          </span>
          <span>
            {L('تصميم', 'Conception')} <b>{m.by}</b>
          </span>
          {m.ex && <em className="md-tag">{L('مثال', 'Exemple')}</em>}
        </p>
        <h2 id="md-pop-title">{m.t}</h2>
        <ul className="md-pi-specs">
          <li>
            <Ic3d name="blueprint" size={34} />
            <b>
              <bdi>{m.m2}</bdi> {L('م²', 'm²')}
            </b>
            <small>{L('مغطّاة', 'couverts')}</small>
          </li>
          <li>
            <Ic3d name="house" size={34} />
            <b>{TYPES[m.ty] ?? m.ty}</b>
            <small>{L('النوع', 'Le type')}</small>
          </li>
          <li>
            <Ic3d name="extension" size={34} />
            <b>{levels(m)}</b>
            <small>{m.fl === 1 ? L('من غير دروج', 'Sans escalier') : L('لوطة والفوق', 'Bas et étage')}</small>
          </li>
          {m.bd !== null && (
            <li>
              <Ic3d name="door" size={34} />
              <b>{m.bd}</b>
              <small>{m.bd === 1 ? L('غرفة نوم', 'chambre') : L('غرف نوم', 'chambres')}</small>
            </li>
          )}
          {m.bt !== null && (
            <li>
              <Ic3d name="bathtub" size={34} />
              <b>{m.bt}</b>
              <small>{m.bt === 1 ? L('بيت بانو', 'salle de bain') : L('بيوت بانو', 'salles de bain')}</small>
            </li>
          )}
        </ul>
        {m.d && <p className="md-pi-desc">{m.d}</p>}
        {m.c.length > 0 && (
          <div className="md-pi-cost">
            <p className="md-pi-k">
              <Ic3d name="calculator" size={32} />
              {L('قدّاش تتكلّف تقريبا؟', 'Combien coûte-t-elle, à peu près ?')}
            </p>
            {m.c.map(([stage, lo, hi]) => (
              <div key={stage} className="md-pi-row">
                <div>
                  <span>{STAGES[stage] ?? stage}</span>
                  <b>
                    {L('من', 'de')} <bdi>{k(lo)}</bdi> {L('لـ', 'à ')}
                    <bdi>{k(hi)}</bdi> <small>{L('ألف د.ت', 'mille DT')}</small>
                  </b>
                </div>
                <span className="md-pi-bar" aria-hidden="true">
                  <i style={bar(lo, hi)}></i>
                </span>
                {/* المبلغ بالحروف تحت كلّ مبلغ (21/11/2026) */}
                <span className="ds-words ds-words--dark">
                  {L('من', 'De')} {words(lo)} {L('إلى', 'à')} {words(hi)}
                </span>
              </div>
            ))}
            <p className="md-pi-fine">
              {L(
                `حساب تقريبي من حاسبة اللّبنة: موادّ ويد عاملة، ${ttc ? 'بالأداءات' : 'من غير الأداءات'} ومن غير التشطيب. يتبدّل حسب الجهة، وموش ديفي.`,
                `Calcul approximatif du simulateur AL LABINA : matériaux et main-d’œuvre, ${ttc ? 'taxes comprises' : 'hors taxes'} et sans finitions. Il varie selon la région, et ce n’est pas un devis.`
              )}
              {regionNote && ` ${regionNote}`}
            </p>
          </div>
        )}
        <div className="md-pi-acts">
          <a className="md-btn md-btn--y" href={to(`/simulateur?type=${m.ty}&area=${m.m2}&floors=${m.fl}`)}>
            {L('احسب كلفتها بالتفصيل', 'Calculer son coût en détail')}
          </a>
          <CitizenLink citizenHref={start} visitorHref={to(`/citoyen/entrer?next=${encodeURIComponent(start)}`)} className="md-btn md-btn--ink">
            {L('ابدأ مشروعك بيها', 'Lancer votre projet avec')}
          </CitizenLink>
          {arch && (
            <a className="md-pi-arch" href={to(`/partenaires/${arch.s}#works`)}>
              {L('شوف خدمة', 'Voir le travail de')} {arch.n} <Glyph id="arrow" />
            </a>
          )}
          {/* صفحة النموذج كاملة: التصاور الكلّ، التقدير بكلّ طريقة بناء، «يهمّني هذا النموذج» */}
          <a className="md-pi-arch" href={to(`/modeles/${m.s}`)}>
            {L('شوف صفحة النموذج كاملة', 'Voir la fiche complète du modèle')} <Glyph id="arrow" />
          </a>
        </div>
        <div className="md-pi-more">
          <button type="button" disabled={i <= 0} onClick={() => i > 0 && open(shown[i - 1].s)}>
            <Glyph id="arrow" />
            {L('اللي قبلو', 'Précédent')}
          </button>
          <span>{i >= 0 && <bdi>{`${i + 1} / ${shown.length}`}</bdi>}</span>
          <button type="button" disabled={i < 0 || i >= shown.length - 1} onClick={() => i >= 0 && i < shown.length - 1 && open(shown[i + 1].s)}>
            {L('اللي بعدو', 'Suivant')}
            <Glyph id="arrow" />
          </button>
        </div>
      </>
    )
  }

  const anyModels = archs.some((a) => models.some((m) => m.a === a.s))
  const allExamples = archs.length > 0 && archs.every((a) => a.ex)

  return (
    <>
      <section className="md-list" id="md-list" aria-labelledby="md-list-t" ref={listRef}>
        <div className="container">
          <div className="md-bar">
            <h2 id="md-list-t">
              {L('النماذج', 'Les modèles')}{' '}
              <span className="md-count" aria-live="polite">
                {shown.length}
              </span>
            </h2>
            <div className="md-chips" role="group" aria-label={L('المساحة', 'La surface')}>
              {SIZE_KEYS.map((x) => {
                const n = base.filter((m) => sizeOk(x, m.m2)).length
                return (
                  <button key={x || 'all'} className="md-chip tap" type="button" aria-pressed={S.size === x} disabled={!n && !!x} onClick={() => update({ size: x })}>
                    {SIZES[x]}
                    <small>{n}</small>
                  </button>
                )
              })}
            </div>
            <div className="md-selects">
              <label>
                <span className="sr-only">{L('نوع السكن', 'Type de logement')}</span>
                <select ref={typeSel} className="md-select" defaultValue={S.type} data-pk-all={L('كل الأنواع', 'Tous les types')} data-pk-title={L('نوع السكن', 'Type de logement')} onChange={(e) => update({ type: e.target.value })}>
                  <option value="">{L('كل الأنواع', 'Tous les types')}</option>
                  {types.map((x) => (
                    <option key={x} value={x}>{`${TYPES[x] ?? x} (${models.filter((m) => m.ty === x).length})`}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="sr-only">{L('الترتيب', 'Le tri')}</span>
                <select ref={sortSel} className="md-select" defaultValue={S.sort} data-pk-title={L('رتّب النماذج', 'Trier les modèles')} onChange={(e) => update({ sort: e.target.value })}>
                  <option value="new">{L('الجداد الأوّلين', 'Les plus récents')}</option>
                  <option value="small">{L('من الصغيرة للكبيرة', 'Du plus petit au plus grand')}</option>
                  <option value="big">{L('من الكبيرة للصغيرة', 'Du plus grand au plus petit')}</option>
                </select>
              </label>
            </div>
          </div>

          <p className="md-on" hidden={!onArch}>
            {L('تتفرّج كان في نماذج', 'Vous ne voyez que les modèles de')} <b>{onArch?.n}</b>
            <button type="button" onClick={() => update({ arch: '' })}>
              {L('ورّيني الكلّ', 'Tout afficher')}
              <Glyph id="close" />
            </button>
          </p>

          <ul key={paint} id="models-list" className="md-grid">
            {shown.map(card)}
          </ul>

          <div className="md-empty" hidden={shown.length > 0}>
            <Ic3d name="magnifier" size={64} />
            <b>{models.length === 0 ? L('ما ثمّ نماذج منشورة حالياً', 'Aucun modèle publié pour le moment') : L('حتى نموذج ما يمشي مع الاختيار هذا', 'Aucun modèle ne correspond à ce choix')}</b>
            {models.length > 0 && <p>{L('بدّل المساحة ولا النوع، ولا ارجع للنماذج الكلّ.', 'Changez la surface ou le type, ou revenez à tous les modèles.')}</p>}
            {models.length > 0 && (
              <button className="md-btn md-btn--line" type="button" onClick={() => update({ size: '', type: '', arch: '' })}>
                {L('ورّيني الكلّ', 'Tout afficher')}
              </button>
            )}
          </div>

          <p className="md-note">
            <Ic3d name="bulb" size={34} />
            <span>
              {L(
                'تصاور النماذج معمولة بالذكاء الاصطناعي، باش تعطيك فكرة على الشكل والتقسيم برك. موش صور ديار مبنية، والمعماري ينجم يبدّل في أي نموذج على قدّ أرضك. الكلفة المكتوبة تقريبية، والحساب الصحيح يتعمل على مشروعك انت.',
                'Les images des modèles sont générées par intelligence artificielle, pour vous donner une idée de l’allure et de la distribution seulement. Ce ne sont pas des maisons construites, et l’architecte peut adapter n’importe quel modèle à votre terrain. Le coût indiqué est approximatif : le calcul exact se fait sur votre projet à vous.'
              )}
            </span>
          </p>
        </div>
      </section>

      {archs.length > 0 && (
        <section className="md-archs" id="archi-works" aria-labelledby="md-ar-t" data-animate>
          <div className="container">
            <div className="md-head" data-up>
              <p className="pt-chip">
                <Ic3d name="compass" size={36} />
                {L('المعماريون', 'Les architectes')}
              </p>
              <h2 id="md-ar-t">{anyModels ? L('شكون رسم النماذج هاذي؟', 'Qui a dessiné ces modèles ?') : L('من أعمال المعماريين', 'Réalisations des architectes')}</h2>
              <p>
                {L('مكاتب معمارية شركاء في اللّبنة', 'Des cabinets d’architecture partenaires d’AL LABINA')}
                {allExamples ? L(' (هوما أمثلة)', ' (ce sont des exemples)') : ''}
                {anyModels ? L('. شوف خدمتهم، ولا رشّح النماذج متاع كل مكتب.', '. Voyez leur travail, ou filtrez les modèles de chaque cabinet.') : L('. شوف خدمتهم.', '. Voyez leur travail.')}
              </p>
            </div>
            <ul className="md-archs-grid">
              {archs.map((a) => {
                const n = models.filter((m) => m.a === a.s).length
                return (
                  <li key={a.s} className="md-ar">
                    <span className="md-ar-ph">
                      {/* eslint-disable-next-line @next/next/no-img-element -- من أعمال المعماري (/api/files بعد فحص أنّو ظاهر) */}
                      <img src={partner(a.cover, 640)} srcSet={`${partner(a.cover, 320)} 320w, ${partner(a.cover, 640)} 640w`} sizes="(max-width: 900px) 78vw, 390px" alt={L(`من خدمة ${a.n}`, `Travail de ${a.n}`)} width={640} height={400} loading="lazy" decoding="async" />
                      {a.logo && (
                        <span className="md-ar-lg">
                          {/* eslint-disable-next-line @next/next/no-img-element -- شعار المعماري */}
                          <img src={partner(a.logo, 160)} alt="" width={160} height={160} loading="lazy" decoding="async" />
                        </span>
                      )}
                    </span>
                    <span className="md-ar-body">
                      <span className="md-ar-name">
                        {a.n}
                        {a.ex && <em className="md-tag">{L('مثال', 'Exemple')}</em>}
                      </span>
                      {a.does && <span className="md-ar-does">{a.does}</span>}
                      <span className="md-ar-acts">
                        <a href={to(`/partenaires/${a.s}#works`)}>
                          {L('شوف خدمتو', 'Voir son travail')} <Glyph id="arrow" />
                        </a>
                        {n > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              update({ arch: a.s, size: '', type: '' })
                              scrollToList()
                            }}
                          >
                            {L(`نماذجو هنا (${n})`, `Ses modèles ici (${n})`)}
                          </button>
                        )}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>
      )}

      {inside.length > 0 && (
        <section className="md-inside" aria-labelledby="md-in-t">
          <div className="container">
            <div className="md-head md-head--row">
              <div>
                <p className="pt-chip">
                  <Ic3d name="sofa" size={36} />
                  {L('من الداخل', 'L’intérieur')}
                </p>
                <h2 id="md-in-t">{L('أفكار للداخل', 'Des idées pour l’intérieur')}</h2>
                <p>{L('صالونات، كوجينات وغرف من النماذج. اضغط على تصويرة تحلّ النموذج متاعها.', 'Salons, cuisines et chambres des modèles. Touchez une photo pour ouvrir son modèle.')}</p>
              </div>
              <div className="md-arrows">
                <button type="button" aria-label={L('اللي قبل', 'Précédent')} onClick={() => stripGo(1)}>
                  <Glyph id="arrow" />
                </button>
                <button type="button" aria-label={L('اللي بعد', 'Suivant')} onClick={() => stripGo(-1)}>
                  <Glyph id="arrow" />
                </button>
              </div>
            </div>
          </div>
          <ul className="md-strip" ref={strip} tabIndex={0} aria-label={L('أفكار للداخل', 'Des idées pour l’intérieur')}>
            {inside.map(({ m, id }) => (
              <li key={id} className="md-in">
                <button type="button" aria-label={`${m.t}: ${L('من الداخل', 'l’intérieur')}`} onClick={(e) => open(m.s, id, e.currentTarget)}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- صورة من داخل النموذج */}
                  <img src={file(id, 640)} srcSet={`${file(id, 320)} 320w, ${file(id, 640)} 640w`} sizes="(max-width: 640px) 46vw, 300px" alt="" width={640} height={800} loading="lazy" decoding="async" />
                  <span>
                    <b>{m.t}</b>
                    <bdi>{`${m.m2} ${L('م²', 'm²')}`}</bdi>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* عنصر من الخادم وسط إخوتو: في غلاف بمفتاح (والا React يشكي من المفتاح) */}
      <Fragment key="cta">{cta}</Fragment>

      {/* النموذج في نافذة (modeles.js) */}
      <div className={`md-pop${isOpen ? ' is-open' : ''}`} ref={popRef} hidden={hidden}>
        <div className="md-pop-scrim" onClick={close}></div>
        <div className="md-pop-panel" ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="md-pop-title" tabIndex={-1}>
          <div className="md-pop-grip" aria-hidden="true" onPointerDown={gripDown} onPointerMove={gripMove} onPointerUp={gripUp} onPointerCancel={gripUp}></div>
          <button className="md-pop-x" type="button" aria-label={L('سكّر', 'Fermer')} onClick={close}>
            <Glyph id="close" />
          </button>
          <div className="md-pop-body" ref={bodyRef}>
            <div className="md-pop-gal">
              <ul className="md-pop-track" ref={trackRef} aria-label={L('تصاور النموذج', 'Photos du modèle')}>
                {cur &&
                  slides.map(([id, kind], n) => (
                    <li key={`${cur.n}-${id}`} className={kind === 1 || kind === 2 ? 'is-plan' : ''} role="group" aria-roledescription={L('تصويرة', 'photo')} aria-label={`${VIEWS[kind]} (${n + 1} ${L('من', 'sur')} ${slides.length})`}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- تتحمّل كي تتحلّ النافذة برك */}
                      <img src={file(id, 1280)} srcSet={`${file(id, 320)} 320w, ${file(id, 640)} 640w, ${file(id, 1280)} 1280w`} sizes="(max-width: 900px) 100vw, 680px" alt={`${cur.m.t} — ${VIEWS[kind]}`} width={1280} height={960} decoding="async" loading={n ? 'lazy' : undefined} />
                    </li>
                  ))}
              </ul>
              <button className="md-pop-nav md-pop-nav--prev" type="button" aria-label={L('التصويرة اللي قبل', 'Photo précédente')} disabled={at <= 0} onClick={() => go(at - 1)}>
                <Glyph id="arrow" />
              </button>
              <button className="md-pop-nav md-pop-nav--next" type="button" aria-label={L('التصويرة اللي بعد', 'Photo suivante')} disabled={at >= slides.length - 1} onClick={() => go(at + 1)}>
                <Glyph id="arrow" />
              </button>
              <div className="md-pop-tabs" ref={tabsRef} role="tablist" aria-label={L('شنوّة تحب تشوف', 'Que voulez-vous voir ?')}>
                {cur &&
                  slides.map(([id, kind], n) => (
                    <button key={`${cur.n}-${id}`} className="md-pop-tab" type="button" role="tab" aria-selected={n === at} onClick={() => go(n)}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- تصويرة صغيرة */}
                      <img src={file(id, 320)} alt="" width={320} height={240} loading="lazy" decoding="async" />
                      {VIEWS[kind]}
                    </button>
                  ))}
              </div>
            </div>
            <div className="md-pop-info" ref={infoRef}>
              {cur && info(cur.m)}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
