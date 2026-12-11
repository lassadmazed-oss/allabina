'use client'

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import AmountWords from '@/components/AmountWords'
import { SupplierLink } from '@/components/HeaderAccount'
import { Ic3d, Ico, pick, v } from '@/components/ds/light'
import { arCount, currencyLabel, formatNumber } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { PRO_TRADES, type ProPack, type ProPic, type ProTrade } from '@/components/ds/pro/pro-data'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * قلب «اللّبنة للشركاء» = pro.html + pro.js متاع التصميم كيما هوما (07/12/2026، إعادة التصميم الكاملة): الواجهة
 * بالتليفون اللي يتبنى بإسم شركتك، «وين يلقاك اللي يبني؟»، الخطوات الثلاثة، والباكات في سطر.
 *
 * «صنف وحد للصفحة الكلّ» كيف pro.js: الزوز أزرار الصنف، التليفون، «وين يلقاك» والباكات يتبعوه، وروابط الباكات
 * تهزّو لـ/packs؟metier=… (و?metier= في العنوان يتقرا كي تتحلّ الصفحة، ويتكتب كي تبدّل). المعطيات حقيقية عوض
 * packs-data.js: الباكات وأسوامها من «الباكات والأثمان»، والتصاور اللي في التليفون قطع الكاتالوج والنماذج المنشورة
 * («مثال» مكتوبة فوقها، كيما التصميم). زدنا: المبلغ بالحروف تحت كلّ سوم، «فضاء شركتي» عوض «افتح شركتك» للّي عندو
 * شركة (في المتصفّح، الصفحة مخبّية)، والصنف يمشي مع «افتح شركتك» للتسجيل.
 */

const TRADE_IC: Record<ProTrade, string> = { fournisseur: 'bricks', architecte: 'blueprint', architecteinterieur: 'palette', banque: 'wallet' }

const restart = (el: Element | null | undefined, cls: string) => {
  if (!el) return
  el.classList.remove(cls)
  void (el as HTMLElement).offsetWidth
  el.classList.add(cls)
}

export default function ProLive({
  locale,
  pics,
  packs,
  where,
  facts,
  launch,
  wall,
  phone: tel,
}: {
  locale: Locale
  pics: Record<ProTrade, ProPic[]>
  packs: Record<ProTrade, ProPack[]>
  /** «وين يلقاك اللي يبني؟»: الكروت الكلّ (data-for)، والصنف يخبّي اللي موش متاعو بالـCSS */
  where: ReactNode
  /** الأربعة تحت الواجهة (من سوم أرخص باك) */
  facts: ReactNode
  /** عرض الانطلاق كي يكون محلول (من «الباكات والأثمان») */
  launch: ReactNode
  /** حيط الأصناف اللي يدور (po-mq) */
  wall: ReactNode
  /** تليفون الشركة (lib/company.ts) */
  phone: { href: string; label: string }
}) {
  const L = pick(locale)
  const to = (p: string) => `/${locale}${p}`
  const [trade, setTradeState] = useState<ProTrade>('fournisseur')
  const [name, setName] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const phone = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLUListElement>(null)
  const wgrid = useRef<HTMLDivElement>(null)
  const steps = useRef<HTMLElement>(null)
  const playing = useRef(false)
  const step = useRef(0)
  const timer = useRef<number>(0)
  const tradeRef = useRef<ProTrade>('fournisseur')
  const scene = useRef<() => void>(() => {})

  const T: Record<ProTrade, { n: string; long: string }> = {
    fournisseur: { n: L('مزوّد', 'Fournisseur'), long: L('مزوّد موادّ ولا قطع', 'Fournisseur de matériaux ou d’articles') },
    architecte: { n: L('معماري', 'Architecte'), long: L('مكتب معماري', 'Cabinet d’architecture') },
    architecteinterieur: { n: L('معماري داخلي', 'Architecte d’intérieur'), long: L('معماري داخلي', 'Architecte d’intérieur') },
    banque: { n: L('بنك', 'Banque'), long: L('بنك ولا مؤسّسة تمويل', 'Banque ou établissement de financement') },
  }
  // شنوّة تورّي صفحة كلّ صنف في التليفون (MOCK في pro.js)
  const MOCK: Record<ProTrade, { h: string; add?: (p: ProPic) => [string, string]; req: (n: number, p: ProPic) => [string, string] }> = {
    fournisseur: {
      h: L('قطعهم وأسوامهم', 'Articles et prix'),
      add: (p) => [L('تزادت لـ«مشروعي»', 'Ajouté à « Mon projet »'), L(`${p.title}، تدخل في الديفي متاع الحريف`, `${p.title}, dans le devis du client`)],
      req: (n) => [L('طلب جديد', 'Nouvelle demande'), L(`حريف يحبّ عرض سوم على ${n > 2 ? `${n} ${arCount(n, 'قطعة', 'قطع')}` : 'قطعك'}`, `Un client veut un prix pour ${n > 2 ? `${n} articles` : 'vos articles'}`)],
    },
    architecte: {
      h: L('تصاميمهم', 'Leurs plans'),
      req: (n, p) => [L('طلب استشارة', 'Demande de consultation'), L(`حريف يسأل على «${p.title}»`, `Un client demande « ${p.title} »`)],
    },
    architecteinterieur: {
      h: L('مشاريعهم', 'Leurs projets'),
      req: (n, p) => [L('طلب استشارة', 'Demande de consultation'), L(`حريف يحبّ كيف «${p.title}»`, `Un client veut un projet comme « ${p.title} »`)],
    },
    banque: {
      h: L('تمويلاتهم', 'Leurs financements'),
      req: (n, p) => [L('طلب تمويل جديد', 'Nouvelle demande de financement'), L(`${p.title}، بالمبلغ والمدّة`, `${p.title}, avec montant et durée`)],
    },
  }
  const shown = pics[trade]
  const cover = shown[shown.length - 1]
  const company = name.trim().replace(/\s+/g, ' ') || L('شركتك', 'Votre entreprise')
  const initial = [...company][0].toLocaleUpperCase('fr')
  const packsHref = to(`/packs${trade === 'fournisseur' ? '' : `?metier=${trade}`}`)
  const signupHref = to(`/fournisseur/inscription${trade === 'fournisseur' ? '' : `?metier=${trade}`}`)
  const cur = currencyLabel(locale)
  const money = (n: number) => (Number.isInteger(n) ? formatNumber(n) : formatNumber(n, 3))

  /* ---------- the scene: a tap on a piece, then a request (pro.js، بالحرف) ---------- */
  scene.current = () => {
    window.clearTimeout(timer.current)
    const box = phone.current
    const list = grid.current
    if (!playing.current || !box || !list) return
    const k = tradeRef.current
    const items = [...list.querySelectorAll<HTMLElement>('.po-ph-it')]
    if (!items.length) return
    const tap = box.querySelector<HTMLElement>('[data-ph-tap]')
    const stage = box.parentElement
    const noteReq = stage?.querySelector<HTMLElement>('[data-note-req]')
    const noteAdd = stage?.querySelector<HTMLElement>('[data-note-add]')
    if (!tap || !noteReq || !noteAdd) return
    const i = step.current % items.length
    if (i === 0) items.forEach((it) => it.classList.remove('is-added'))
    const it = items[i]
    const target = k === 'fournisseur' ? (it.querySelector<HTMLElement>('.po-ph-add') ?? it) : it
    let x = 0
    let y = 0
    let n: HTMLElement | null = target
    while (n && n !== box) {
      x += n.offsetLeft
      y += n.offsetTop
      n = n.offsetParent as HTMLElement | null
    }
    tap.classList.add('is-on')
    tap.style.transform = `translate(${x + target.offsetWidth / 2}px, ${y + target.offsetHeight / 2}px)`
    timer.current = window.setTimeout(() => {
      if (!playing.current) return
      restart(tap, 'is-press')
      it.classList.add('is-added')
      const p = pics[k][i]
      const M = MOCK[k]
      const done = items.filter((x2) => x2.classList.contains('is-added')).length
      if (M.add) {
        const [b, t] = M.add(p)
        const bEl = noteAdd.querySelector('[data-note-add-b]')
        const tEl = noteAdd.querySelector('[data-note-add-t]')
        if (bEl) bEl.textContent = b
        if (tEl) tEl.textContent = t
        restart(noteAdd, 'is-on')
      }
      // a request comes in: after each pick for consultations / financing, every other pick for suppliers
      if (!M.add || i % 2 === 1) {
        window.setTimeout(
          () => {
            if (!playing.current) return
            const [b, t] = M.req(done, p)
            const bEl = noteReq.querySelector('b')
            const tEl = noteReq.querySelector('[data-note-req-t]')
            if (bEl) bEl.textContent = b
            if (tEl) tEl.textContent = t
            restart(noteReq, 'is-on')
          },
          M.add ? 900 : 500,
        )
      }
      step.current++
      timer.current = window.setTimeout(() => {
        noteAdd.classList.remove('is-on')
        if (M.add && i % 2 === 0) noteReq.classList.remove('is-on')
        scene.current()
      }, 2300)
    }, 950)
  }

  // التليفون يلعب كي يبان في الشاشة برك، ويوقف كي الصفحة تتخبّى (pro.js)
  useEffect(() => {
    const box = phone.current
    if (!box || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return
    const play = (on: boolean) => {
      playing.current = on
      if (on) scene.current()
      else {
        window.clearTimeout(timer.current)
        box.querySelector('[data-ph-tap]')?.classList.remove('is-on')
      }
    }
    const io = new IntersectionObserver(([en]) => play(en.isIntersecting && !document.hidden), { threshold: 0.35 })
    io.observe(box)
    const onHide = () => {
      if (document.hidden) play(false)
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', onHide)
      play(false)
    }
  }, [])

  // الصنف من العنوان (?metier=) كي تتحلّ الصفحة — الصفحة مخبّية، فيتقرا في المتصفّح
  const setTrade = useCallback((k: ProTrade, fromUser: boolean) => {
    if (k === tradeRef.current) return
    tradeRef.current = k
    setTradeState(k)
    step.current = 0
    if (fromUser) {
      restart(wgrid.current, 'is-swap')
      const u = new URL(window.location.href)
      u.searchParams.set('metier', k)
      window.history.replaceState(window.history.state, '', u)
    }
  }, [])
  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get('metier')
    if ((PRO_TRADES as readonly string[]).includes(m ?? '')) setTrade(m as ProTrade, false)
  }, [setTrade])

  // صنف جديد: التليفون يتعبّى من جديد ويرجع يلعب من الأوّل
  useEffect(() => {
    restart(grid.current, 'is-swap')
    const stage = phone.current?.parentElement
    stage?.querySelector('[data-note-req]')?.classList.remove('is-on')
    stage?.querySelector('[data-note-add]')?.classList.remove('is-on')
    if (playing.current) scene.current()
  }, [trade])

  // الحرف الأوّل يقفز كي يتبدّل
  const lastInitial = useRef('')
  useEffect(() => {
    if (initial === lastInitial.current) return
    if (lastInitial.current) root.current?.querySelectorAll('[data-ph-initial]').forEach((el) => restart(el, 'is-pop'))
    lastInitial.current = initial
  }, [initial])

  /* ---------- the three steps: one after the other while on screen; a click picks one ---------- */
  useEffect(() => {
    const box = steps.current
    if (!box) return
    const items = [...box.querySelectorAll<HTMLElement>('[data-step]')]
    let cur = -1
    const auto = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const show = (k: number) => {
      cur = k
      items.forEach((li, i) => {
        if (i !== k) li.classList.remove('is-on')
      })
      restart(items[k], 'is-on')
    }
    const clicks = items.map((li, i) => {
      const fn = () => show(i)
      li.addEventListener('click', fn)
      return () => li.removeEventListener('click', fn)
    })
    const onEnd = (e: AnimationEvent) => {
      if (!/poTimer$/.test(e.animationName) || !auto) return
      show((cur + 1) % items.length)
    }
    const onEnter = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') box.classList.add('is-paused')
    }
    const onLeave = () => box.classList.remove('is-paused')
    box.addEventListener('animationend', onEnd)
    box.addEventListener('pointerenter', onEnter)
    box.addEventListener('pointerleave', onLeave)
    let io: IntersectionObserver | null = null
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(
        ([en]) => {
          if (en.isIntersecting && cur < 0) {
            show(0)
            io?.disconnect()
          }
        },
        { threshold: 0.3 },
      )
      io.observe(box)
    } else show(0)
    return () => {
      clicks.forEach((off) => off())
      box.removeEventListener('animationend', onEnd)
      box.removeEventListener('pointerenter', onEnter)
      box.removeEventListener('pointerleave', onLeave)
      io?.disconnect()
    }
  }, [])

  // radio group: arrows move (RTL: right = previous; الفرنسي بالعكس)
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const btns = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[data-trade]')]
    const i = btns.indexOf(document.activeElement as HTMLButtonElement)
    if (i < 0) return
    const rtl = locale === 'ar'
    const d = ({ ArrowLeft: rtl ? 1 : -1, ArrowDown: 1, ArrowRight: rtl ? -1 : 1, ArrowUp: -1 } as Record<string, number>)[e.key]
    if (!d) return
    e.preventDefault()
    const n = btns[(i + d + btns.length) % btns.length]
    n.focus()
    setTrade(n.dataset.trade as ProTrade, true)
  }
  const trades = (where: 'hero' | 'where') => (
    <div className="po-trades" role="radiogroup" aria-label={L('شنوّة تخدم؟', 'Votre activité ?')} data-trades={where} onKeyDown={onKey}>
      {PRO_TRADES.map((k) => (
        <button key={k} type="button" role="radio" aria-checked={trade === k} tabIndex={trade === k ? 0 : -1} data-trade={k} onClick={() => setTrade(k, true)}>
          <span className="po-tr-ic">
            <Ic3d name={TRADE_IC[k]} size={34} eager />
          </span>
          {T[k].n}
        </button>
      ))}
    </div>
  )

  // «شوف الباكات» (Saif 10/12/2026: «not that visible, make it more visible»): زرّ بحذا «افتح شركتك»، موش كلمة تحتو
  const packsBtn = (id: string, dark = false) => (
    <a id={id} className={`po-packs-btn${dark ? ' po-packs-btn--dark' : ''}`} href={packsHref} data-packs-link>
      <Ic3d name="coins" size={30} eager={!dark} />
      <span>{L('شوف الباكات', 'Voir les packs')}</span>
    </a>
  )

  // «افتح شركتك» (ولّا «فضاء شركتي» للّي عندو شركة — يتختار في المتصفّح)
  const heroCta = (id?: string) => (
    <SupplierLink
      id={id}
      supplierHref={to('/fournisseur')}
      visitorHref={signupHref}
      supplierLabel={
        <>
          <span>{L('فضاء شركتي', 'Mon espace entreprise')}</span>
          <ArrowSwap />
        </>
      }
      visitorLabel={
        <>
          <span>{L('افتح شركتك', 'Ouvrir mon entreprise')}</span>
          <ArrowSwap />
        </>
      }
      className="btn-hero magnetic"
    />
  )

  const line = (p: ProPic) =>
    trade === 'fournisseur' ? (
      p.price !== null ? (
        <>
          <bdi>{money(p.price)}</bdi> {cur}
          {p.unit && ` · ${p.unit}`}
        </>
      ) : (
        L('قطعة', 'Article')
      )
    ) : trade === 'architecte' ? (
      p.area !== null ? (
        <bdi>{`${formatNumber(p.area)} ${L('م²', 'm²')}`}</bdi>
      ) : (
        L('مشروع', 'Projet')
      )
    ) : trade === 'architecteinterieur' ? (
      L('تهيئة داخلية', 'Aménagement intérieur')
    ) : (
      L('اطلب تمويل', 'Demander un financement')
    )

  const shownPacks = packs[trade]
  const packLines = (p: ProPack): string[] => {
    // the short version: what changes from one pack to the next (the full lists are on /packs)
    const out = [p.photos < 0 ? L('تصاور بلا حدّ', 'Photos illimitées') : L(`${p.photos} ${arCount(p.photos, 'تصويرة', 'تصاور')}`, `${p.photos} photos`)]
    if (trade === 'fournisseur') out.push(p.pieces < 0 ? L('قطع بلا حدّ', 'Articles illimités') : L(`${p.pieces} ${arCount(p.pieces, 'قطعة', 'قطع')} في الكتالوج`, `${p.pieces} articles au catalogue`))
    // owner 10/12/2026: the welcome months and the branches, in words from the server
    return [...out, ...(p.extras ?? [])]
  }

  return (
    <div ref={root} style={{ display: 'contents' }}>
      <section className="po-hero" aria-labelledby="po-title" data-animate>
        <span className="po-sun" aria-hidden="true"></span>
        <div className="container po-hero-in">
          <div className="po-txt">
            <p className="po-chip" data-up>
              <span className="po-chip-ic">
                <Ic3d name="shop" size={26} eager />
              </span>
              {L('اللّبنة للشركاء', 'Al Labina Partenaires')}
            </p>
            <h1 id="po-title" data-up style={v({ '--d': '.06s' })}>
              {L('فترينة لشركتك،', 'Une vitrine pour votre entreprise,')}
              <br />
              <span className="po-gold">{L('قدّام اللي يبني.', 'devant ceux qui construisent.')}</span>
            </h1>
            <p className="po-lead" data-up style={v({ '--d': '.12s' })}>
              {L(
                'صفحة بإسم شركتك تلمّ قطعك، خدمتك وتصاورك في بلاصة وحدة. اللي يحضّر لدارو يلقاك، يختار منك ويبعثلك طلبو عبر اللّبنة.',
                'Une page à votre nom qui réunit vos articles, vos réalisations et vos photos. Celui qui prépare sa maison vous trouve, choisit chez vous et vous envoie sa demande via Al Labina.',
              )}
            </p>

            <div className="po-try" data-up style={v({ '--d': '.18s' })}>
              <label className="po-try-l" htmlFor="po-name">
                <span className="po-try-k">{L('جرّب', 'Essayez')}</span>
                {L('اكتب إسم شركتك وشوف صفحتك تتبنى', 'Tapez le nom de votre entreprise et voyez votre page se construire')}
              </label>
              <div className="po-in-box">
                <input
                  className="po-in"
                  id="po-name"
                  type="text"
                  maxLength={26}
                  placeholder={L('إسم شركتك', 'Nom de votre entreprise')}
                  autoComplete="organization"
                  spellCheck={false}
                  data-name-in
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <span className="po-in-ic" aria-hidden="true">
                  <Ic3d name="shop" size={30} eager />
                </span>
              </div>
              {trades('hero')}
            </div>

            {launch}

            <div className="po-acts" data-up style={v({ '--d': '.24s' })}>
              {heroCta('pro-cta')}
              {packsBtn('pro-packs')}
            </div>
            <p className="po-ask" data-up style={v({ '--d': '.3s' })}>
              <span className="po-ask-ic">
                <Ic3d name="phone" size={30} eager />
              </span>
              {L('عندك سؤال؟ كلّمنا على', 'Une question ? Appelez-nous au')}{' '}
              <a href={tel.href} dir="ltr">
                {tel.label}
              </a>
            </p>
          </div>

          <div className="po-stage" data-up style={v({ '--d': '.1s' })}>
            <div className="po-phone" aria-hidden="true" data-phone data-k={trade} ref={phone}>
              <div className="po-ph-top">
                <i></i>
                <span dir="ltr">allabina.site</span>
              </div>
              <div className="po-ph-page">
                <div className="po-ph-cover">
                  {/* eslint-disable-next-line @next/next/no-img-element -- صورة المثال: قطعة ولّا نموذج من /api/files ولّا صورة التصميم */}
                  <img src={cover.src2x} alt="" width={640} height={480} decoding="async" data-ph-cover loading="eager" />
                </div>
                <div className="po-ph-id">
                  <span className="po-ph-logo" data-ph-initial>
                    {initial}
                  </span>
                  <span className="po-ph-who">
                    <b data-ph-name>{company}</b>
                    <small data-ph-trade>{T[trade].long}</small>
                  </span>
                  <span className="po-ph-ok">
                    <Ico id="check" className="i" />
                    {L('موثّق', 'Vérifiée')}
                  </span>
                </div>
                <div className="po-ph-acts">
                  <span className="po-ph-ask">{L('ابعثلهم طلب', 'Envoyer une demande')}</span>
                  <span className="po-ph-tel">
                    <Ic3d name="phone" size={25} eager />
                  </span>
                </div>
                <p className="po-ph-h" data-ph-h>
                  {MOCK[trade].h}
                </p>
                <ul className="po-ph-grid" data-ph-grid ref={grid}>
                  {shown.slice(0, 4).map((p, i) => (
                    <li key={`${trade}-${i}`} className="po-ph-it">
                      {/* eslint-disable-next-line @next/next/no-img-element -- صورة المثال */}
                      <img src={p.src} alt="" width={320} height={250} loading="lazy" decoding="async" />
                      <span>
                        <b>{p.title}</b>
                        <small>{line(p)}</small>
                        {trade === 'fournisseur' && p.price !== null && <AmountWords amount={p.price} locale={locale} className="ds-words" />}
                      </span>
                      <span className="po-ph-add">
                        <Ico id="plus" className="i" />
                        <Ico id="check" className="i" />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <span className="po-ph-tap" data-ph-tap></span>
            </div>
            <div className="po-note po-note--req" aria-hidden="true" data-note-req>
              <span className="po-note-ic">
                <Ic3d name="mail" size={30} eager />
              </span>
              <span>
                <b>{L('طلب جديد', 'Nouvelle demande')}</b>
                <small data-note-req-t>{L('حريف يحبّ عرض سوم على 3 قطع', 'Un client veut un prix pour 3 articles')}</small>
              </span>
            </div>
            <div className="po-note po-note--add" aria-hidden="true" data-note-add>
              <span className="po-note-ic">
                <Ic3d name="house" size={30} eager />
              </span>
              <span>
                <b data-note-add-b>{L('تزادت لـ«مشروعي»', 'Ajouté à « Mon projet »')}</b>
                <small data-note-add-t>{L('تدخل في الديفي متاع الحريف', 'Il entre dans le devis du client')}</small>
              </span>
            </div>
            <p className="po-sample">
              <b>{L('مثال', 'Exemple')}</b>
              {L('هكّا تبان صفحتك', 'Voici votre page')}
            </p>
          </div>
        </div>

        <div className="container">{facts}</div>
      </section>

      <section className="po-where" id="win" aria-labelledby="po-where-t" data-animate data-t={trade}>
        <div className="container">
          <header className="po-head">
            <div>
              <p className="po-k" data-up>
                {L('وين تبان شركتك', 'Où votre entreprise apparaît')}
              </p>
              <h2 id="po-where-t" data-up style={v({ '--d': '.05s' })}>
                {L('وين يلقاك ', 'Où vous trouve ')}
                <span className="po-gold">{L('اللي يبني؟', 'celui qui construit ?')}</span>
              </h2>
              <p className="po-sub" data-up style={v({ '--d': '.1s' })}>
                {L('صفحتك تبان في البلايص اللي يدوّر فيها الحريف كي يحضّر لدارو. بدّل الصنف وشوف.', 'Votre page apparaît là où le client cherche quand il prépare sa maison. Changez d’activité pour voir.')}
              </p>
            </div>
            <div data-up style={v({ '--d': '.12s' })}>
              {trades('where')}
            </div>
          </header>
          <div className="po-wgrid" data-wgrid ref={wgrid}>
            {where}
          </div>
        </div>
      </section>

      <section className="po-steps" id="steps" aria-labelledby="po-steps-t" data-animate data-steps ref={steps}>
        <div className="container">
          <header className="po-head po-head--dark">
            <div>
              <p className="po-k" data-up>
                {L('3 خطوات', '3 étapes')}
              </p>
              <h2 id="po-steps-t" data-up style={v({ '--d': '.05s' })}>
                {L('كيفاش تحلّ ', 'Comment ouvrir ')}
                <span className="po-gold">{L('شركتك؟', 'votre entreprise ?')}</span>
              </h2>
            </div>
            <a className="po-link po-link--dark" href={signupHref} data-up style={v({ '--d': '.1s' })}>
              {L('ابدأ توّا', 'Commencer')} <Ico id="arrow" className="i" />
            </a>
          </header>
          <ol className="po-st">
            <li className="po-st-i" data-step="0">
              <div className="po-mini po-mini--tel" aria-hidden="true">
                <span className="po-m-lab">{L('نمرة التليفون', 'Numéro de téléphone')}</span>
                <span className="po-m-field" dir="ltr">
                  <span className="po-m-cc">+216</span>
                  <span className="po-m-type">20 123 456</span>
                </span>
                <span className="po-m-otp" dir="ltr">
                  {[0, 1, 2, 3, 4, 5].map((k) => (
                    <i key={k} style={v({ '--k': k })}></i>
                  ))}
                </span>
                <span className="po-m-ok">
                  <Ico id="check" className="i" />
                  {L('حسابك تحلّ', 'Compte créé')}
                </span>
              </div>
              <div className="po-st-t">
                <span className="po-st-n">1</span>
                <h3>{L('حلّ حسابك', 'Créez votre compte')}</h3>
                <p>{L('بنمرة تليفونك.', 'Avec votre numéro de téléphone.')}</p>
              </div>
            </li>
            <li className="po-st-i" data-step="1">
              <div className="po-mini po-mini--form" aria-hidden="true">
                <span className="po-m-row">
                  <span className="po-m-logo" data-ph-initial>
                    {initial}
                  </span>
                  <b data-ph-name>{company}</b>
                </span>
                <span className="po-m-tag" data-ph-trade-short>
                  {T[trade].n}
                </span>
                <span className="po-m-packs">
                  {shownPacks.slice(0, 3).map((p) => (
                    <i key={p.code}>{p.name}</i>
                  ))}
                  <b className="po-m-pick"></b>
                </span>
              </div>
              <div className="po-st-t">
                <span className="po-st-n">2</span>
                <h3>{L('عرّف بشركتك', 'Présentez votre entreprise')}</h3>
                <p>{L('شنوّة تخدم، واختار الباك اللي يناسبك.', 'Votre activité, et le pack qui vous convient.')}</p>
              </div>
            </li>
            <li className="po-st-i" data-step="2">
              <div className="po-mini po-mini--live" aria-hidden="true">
                <span className="po-m-page">
                  {[0, 1, 2, 3].map((k) => (
                    <i key={k} style={v({ '--k': k })}></i>
                  ))}
                </span>
                <span className="po-m-stamp">
                  <Ico id="check" className="i" />
                  {L('موثّق', 'Vérifiée')}
                </span>
                <span className="po-m-call">
                  <span className="po-m-call-ic">
                    <Ic3d name="phone" size={21} />
                  </span>
                  {L('اللّبنة تكلّمك…', 'Al Labina vous appelle…')}
                </span>
              </div>
              <div className="po-st-t">
                <span className="po-st-n">3</span>
                <h3>{L('نثبّتو ونحلّو صفحتك', 'Nous vérifions et ouvrons votre page')}</h3>
                <p>{L('فريق اللّبنة يتأكّد من شركتك، يحلّ صفحتك ويكلّمك.', 'L’équipe Al Labina vérifie votre entreprise, ouvre votre page et vous appelle.')}</p>
              </div>
            </li>
          </ol>
        </div>
      </section>

      <section className="po-packs" id="packs" aria-labelledby="po-packs-t" data-animate>
        <div className="container">
          <div className="po-packs-in">
            <div className="po-packs-txt">
              <p className="po-k" data-up>
                {L('الباكات', 'Les packs')}
              </p>
              <h2 id="po-packs-t" data-up style={v({ '--d': '.05s' })}>
                {L('باك على قدّ ', 'Un pack à la mesure ')}
                <span className="po-gold">{L('خدمتك.', 'de votre activité.')}</span>
              </h2>
              <p className="po-sub" data-up style={v({ '--d': '.1s' })}>
                {shownPacks.length === 3
                  ? L(
                      'ثلاثة باكات، نفس الخدمات الأساسية، والفرق في عدد التصاور والقطع وفي البلاصة. الأسوام من غير الأداءات.',
                      'Trois packs, les mêmes services de base ; la différence est dans le nombre de photos et d’articles, et dans la place. Prix hors taxes.',
                    )
                  : L('نفس الخدمات الأساسية في كلّ باك، والفرق في عدد التصاور والقطع وفي البلاصة. الأسوام من غير الأداءات.', 'Les mêmes services de base dans chaque pack ; la différence est dans le nombre de photos et d’articles, et dans la place. Prix hors taxes.')}
              </p>
              <a className="btn btn-dark po-packs-go" href={packsHref} data-packs-link data-up style={v({ '--d': '.15s' })}>
                {L('قارن الباكات بالتفصيل', 'Comparer les packs en détail')} <Ico id="arrow" className="i i-move" />
              </a>
            </div>
            {shownPacks.length > 0 ? (
              <ul className="po-pk" data-pk>
                {shownPacks.map((p) => (
                  <li key={p.code}>
                    <a className={p.featured ? 'is-top' : undefined} href={packsHref}>
                      {p.featured && <span className="po-pk-badge">{L('في أوّل القائمة', 'En tête de liste')}</span>}
                      <span className="po-pk-n">{p.name}</span>
                      {p.monthly !== null ? (
                        <>
                          <span className="po-pk-p">
                            <b>
                              <bdi>{money(p.monthly)}</bdi>
                            </b>
                            <small>{L('د.ت في الشهر', 'DT par mois')}</small>
                          </span>
                          <AmountWords amount={p.monthly} locale={locale} className="ds-words po-pk-w" />
                          {p.year !== null && (
                            <span className="po-pk-m">
                              {L('ولا ', 'ou ')}
                              <bdi>{formatNumber(p.year, 3)}</bdi> {L('د.ت للعام', 'DT par an')}
                              <AmountWords amount={p.year} locale={locale} className="ds-words" />
                            </span>
                          )}
                        </>
                      ) : (
                        p.year !== null && (
                          <>
                            <span className="po-pk-p">
                              <b>
                                <bdi>{money(p.year)}</bdi>
                              </b>
                              <small>{L('د.ت للعام', 'DT par an')}</small>
                            </span>
                            <AmountWords amount={p.year} locale={locale} className="ds-words po-pk-w" />
                          </>
                        )
                      )}
                      <span className="po-pk-l">
                        {packLines(p).map((t) => (
                          <span key={t}>
                            <Ico id="check" className="i" />
                            {t}
                          </span>
                        ))}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              // ما فمّا حتّى باك لهالصنف (من «الباكات والأثمان»): نفس جملة التسجيل، والفريق يكلّمو
              <p className="po-pk-none">{L('مازال ما فمّاش باك لهالنشاط: ابعث مطلبك والفريق يكلّمك.', 'Pas encore de pack pour cette activité : envoyez votre demande, l’équipe vous appelle.')}</p>
            )}
          </div>
        </div>
      </section>

      <section className="po-end" aria-labelledby="po-end-t" data-animate>
        {wall}
        <div className="container">
          <div className="po-end-grid">
            <div className="po-end-card">
              <picture className="po-end-ph">
                <source type="image/avif" srcSet="/ds/images/chantier-hero-960.avif 960w, /ds/images/chantier-hero-1440.avif 1440w" sizes="(max-width: 900px) 100vw, 60vw" />
                {/* eslint-disable-next-line @next/next/no-img-element -- صورة التصميم بنسخها، كيما هي */}
                <img
                  src="/ds/images/chantier-hero-960.webp"
                  srcSet="/ds/images/chantier-hero-640.webp 640w, /ds/images/chantier-hero-960.webp 960w, /ds/images/chantier-hero-1440.webp 1440w"
                  sizes="(max-width: 900px) 100vw, 60vw"
                  alt=""
                  width={1440}
                  height={810}
                  loading="lazy"
                  decoding="async"
                />
              </picture>
              <div className="po-end-txt">
                <h2 id="po-end-t" data-up>
                  {L('فترينتك ', 'Votre vitrine ')}
                  <span className="po-gold">{L('تستنّى فيك.', 'vous attend.')}</span>
                </h2>
                <p data-up style={v({ '--d': '.06s' })}>
                  {L('مزوّد، معماري، معماري داخلي ولا بنك: حلّ شركتك وفريق اللّبنة يكمّل معاك.', 'Fournisseur, architecte, architecte d’intérieur ou banque : ouvrez votre entreprise, l’équipe Al Labina fait le reste avec vous.')}
                </p>
                {/* «افتح شركتك» الثاني يتبع الصنف زادة */}
                <div className="po-end-acts" data-up style={v({ '--d': '.12s' })}>
                  {heroCta()}
                  {packsBtn('pro-packs-end', true)}
                  <a className="po-end-tel" href={tel.href}>
                    <span className="po-ask-ic">
                      <Ic3d name="phone" size={30} />
                    </span>
                    <span dir="ltr">{tel.label}</span>
                  </a>
                </div>
              </div>
            </div>
            <a className="po-craft" href={to('/professionnels')} data-up style={v({ '--d': '.1s' })}>
              {/* eslint-disable-next-line @next/next/no-img-element -- صورة التصميم */}
              <img className="po-craft-ph" src="/ds/images/px/chantier-2-480.webp" alt="" width={480} height={640} loading="lazy" decoding="async" />
              <span className="po-craft-ic">
                <Ic3d name="hardhat" size={46} />
              </span>
              <span className="po-craft-t">
                <b>{L('تخدم بيديك؟', 'Vous travaillez de vos mains ?')}</b>
                <small>{L('بنّاء، كهربائي، ناقل… الباكات موش ليك. ابعثلنا شنوّة تتقن.', 'Maçon, électricien, transporteur… les packs ne sont pas pour vous. Dites-nous ce que vous savez faire.')}</small>
              </span>
              <span className="po-craft-go">
                {L('ابعثلنا', 'Écrivez-nous')} <Ico id="arrow" className="i" />
              </span>
            </a>
          </div>
        </div>
      </section>
    </div>
  )
}

/** السهمين اللي يتبادلو في «افتح شركتك» (btn-hero متاع التصميم) */
function ArrowSwap() {
  return (
    <span className="arrow-swap" aria-hidden="true">
      <svg className="i">
        <use href={iconHref('arrow')} />
      </svg>
      <svg className="i">
        <use href={iconHref('arrow')} />
      </svg>
    </span>
  )
}
