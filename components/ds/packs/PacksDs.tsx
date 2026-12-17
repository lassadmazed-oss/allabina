'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import AmountWords from '@/components/AmountWords'
import { SupplierLink } from '@/components/HeaderAccount'
import { ArrowSwap, Ic3d, Ico, fmt, money } from '@/components/ds/packs/bits'
import { perkRows, specRows, type PerkPack } from '@/components/ds/packs/perks'
import type { Locale } from '@/lib/i18n'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { formatNumber } from '@/lib/format'
import { packFitsAudience, quoteSubscription, type PackAudience, type PackAudienceGroup } from '@/lib/partners'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * «باكات الشركاء» = packs.html + packs.js متاع التصميم كيما هوما (07/12/2026، «use every design I made exactly»): المهنة
 * والشهر/العام فوق، مروحة تصاور المهنة، الباكات (الثمن يعدّ، التصويرة تتعبّى على قدّ الصور اللي يعطيها الباك، عدّاد
 * الكاتالوج للمزوّد، والقائمة)، و«كيفاش تشترك» بفاتورة تتعاود تتطبع مع كلّ اختيار. في التليفون الأثمان صفّ مربّعات
 * والباك المختار يتحلّ تحتهم. الاختيارات الثلاثة تقعد في العنوان (?metier=… &pack=… &bill=year) كيما packs.js.
 *
 * المعطيات من القاعدة عوض packs-data.js: الباكات وأثمانها وحدودها (الإدارة)، ثمن العام (المكتوب ولّا 12 شهر ناقص
 * التخفيض)، عرض الانطلاق، والتصاور من الكاتالوج والنماذج. زدنا بنفس الشكل: المستوى المجّاني، عرض الانطلاق، المبلغ بالحروف،
 * وسوم الفرع الزايد — كلّ واحد يبان كان موجود في الإدارة.
 */

export type DsPack = {
  code: string
  name: string
  monthly: number
  /** ثمن العام دون أداء (المكتوب، ولّا 12 شهر ناقص التخفيض)؛ null = ما يتباعش بالعام */
  year: number | null
  annualPrice: number | null
  sellsMonthly: boolean
  sellsAnnual: boolean
  isFree: boolean
  featured: boolean
  photos: number
  articles: number
  showsPhone: boolean
  hasBanner: boolean
  trades: string[] | null
  /** Packs v2: جمهور الباك (مزوّد / معماري / الكلّ) — packFitsAudience يفرز بيه */
  audience?: PackAudienceGroup
  catalogs: number
  articlePhotos: number
  refProjects: number
  collections: number
  projects: number
  projectPhotos: number
  /** الخدمة المضافة بلغة الصفحة (service_ar / service_fr) */
  service: string | null
  /** «سعر يُثبّت بعد التجربة»: بلا ثمن، بلا فاتورة */
  priceOnRequest: boolean
  /** owner 10/12/2026: months offered on the first subscription; the branches in the pack and each one more a month */
  welcomeMonths?: number
  branchesIncluded?: number
  branchPrice?: number | null
  /** «بطاقات اللّبنة» مجّانية مع الباك (صاحب المشروع 12/12/2026) */
  freeCards?: number
}
export type FanPic = { src: string; cap: string }
export type PacksDsProps = {
  locale: Locale
  audience: PackAudience
  packs: DsPack[]
  pics: Record<PackAudience, FanPic[]>
  annualRate: number
  /** أكبر تخفيض للعام بين الباكات (0 لـ1): صفر = ما يتعلنش */
  yearOff: number
  launch: { rate: number; months: number; left: number } | null
  /** «التجربة 3 شهور ببلاش» (14/12/2026): للمزوّدين برك (جمهور الكاتالوج)؛ null = مسكّرة */
  trial?: { months: number; photos: number; articles: number } | null
  branch: { included: number; price: number } | null
  /** ملاحظة تحت الباكات لجمهور (Packs v2: `t.partners.bArchOptionalSub` للمعماري والمعماري الداخلي) — نفس شكل `.pa-foot`، id="packs-arch-note" */
  notes?: Partial<Record<PackAudience, string>>
  /** Saif 17/12/2026: «بطاقة اللّبنة» مخبّية على الزوّار حتّى يكثرو الشركاء — السطر يقعد، الرابط لصفحتها لا */
  cardLink?: boolean
}

/** المهن الأربعة كيما التصميم (data-trade) ← جمهور الباكات */
const TRADES: { a: PackAudience; k: string; ic: string; ar: string; fr: string }[] = [
  { a: 'catalogue', k: 'fournisseur', ic: 'bricks', ar: 'مزوّد', fr: 'Fournisseur' },
  { a: 'architect', k: 'architecte', ic: 'blueprint', ar: 'معماري', fr: 'Architecte' },
  { a: 'interior', k: 'architecteinterieur', ic: 'palette', ar: 'معماري داخلي', fr: 'Architecte d’intérieur' },
  { a: 'bank', k: 'banque', ic: 'wallet', ar: 'بنك', fr: 'Banque' },
]
const tradeOf = (a: PackAudience) => TRADES.find((x) => x.a === a) ?? TRADES[0]

/** الثمن اللي يبان على البطاقة: العام كي «عام كامل» والباك يتباع بالعام، وإلّا الشهر (ولّا العام كي ما يتباعش بالشهر) */
function shownPrice(p: DsPack, year: boolean): { v: number; per: 'month' | 'year' } {
  if (p.isFree) return { v: 0, per: 'month' }
  if (year && p.sellsAnnual && p.year !== null) return { v: p.year, per: 'year' }
  if (p.sellsMonthly || p.year === null) return { v: p.monthly, per: 'month' }
  return { v: p.year, per: 'year' }
}

/** الرقم يعدّ للقيمة الجديدة (packs.js countTo): 650 ms، والسعر يقفز شويّة */
function CountNum({ value }: { value: number }) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  const el = useRef<HTMLElement>(null)
  useEffect(() => {
    const start = from.current
    from.current = value
    if (start === value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(value)
      return
    }
    const price = el.current?.closest('.pa-price')
    if (price) {
      price.classList.remove('is-count')
      void (price as HTMLElement).offsetWidth
      price.classList.add('is-count')
    }
    const t0 = performance.now()
    let raf = 0
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / 650)
      const e = 1 - Math.pow(1 - t, 3)
      setShown(Math.round(start + (value - start) * e))
      if (t < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return (
    <b ref={el} data-d>
      {money(shown).d}
    </b>
  )
}

/** a DsPack as the perk rules read it (components/ds/packs/perks.ts) */
const perkPack = (p: DsPack): PerkPack => ({
  max_photos: p.photos,
  max_articles: p.articles,
  shows_phone: p.showsPhone,
  has_banner: p.hasBanner,
  featured: p.featured,
  max_catalogs: p.catalogs,
  max_article_photos: p.articlePhotos,
  max_ref_projects: p.refProjects,
  max_collections: p.collections,
  max_projects: p.projects,
  max_project_photos: p.projectPhotos,
  service_ar: p.service,
  welcome_free_months: p.welcomeMonths,
  branches_included: p.branchesIncluded,
  branch_monthly_price: p.branchPrice,
  free_cards: p.freeCards ?? 0,
})

export default function PacksDs({ locale, audience: first, packs: all, pics, annualRate, yearOff, launch, trial = null, branch, notes, cardLink = false }: PacksDsProps) {
  const L = (ar: string, fr: string) => (locale === 'fr' ? fr : ar)
  const to = (p: string) => `/${locale}${p}`
  const cur = L('د.ت', 'DT')
  const [aud, setAud] = useState<PackAudience>(first)
  const [year, setYear] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  // بعد أوّل تبديل برك: القائمة تدخل بحركتها، المروحة تتبدّل، والفاتورة تتطبع من جديد
  const [moved, setMoved] = useState(0)
  const [tradeMoved, setTradeMoved] = useState(false)

  const packs = useMemo(() => all.filter((p) => packFitsAudience(p, aud)), [all, aud])
  // the card's figures: a row shows on every card of the trade when one of its packs has it (the same rows side by side)
  const specKeys = useMemo(() => new Set(packs.flatMap((p) => specRows(perkPack(p), aud, locale).filter((r) => r.v !== 0).map((r) => r.k))), [packs, aud, locale])
  // الباك المختار من الأوّل: اللي في الوسط (التصميم: «المهني»)
  const fallback = packs[Math.floor((packs.length - 1) / 2)]?.code ?? ''
  const sel = packs.some((p) => p.code === picked) ? (picked as string) : fallback
  const pack = packs.find((p) => p.code === sel) ?? null
  const anyYear = packs.some((p) => p.sellsAnnual && p.year !== null && !p.isFree && !p.priceOnRequest)
  const yearOn = year && anyYear
  const trade = tradeOf(aud)
  // the pack and the period chosen here go to the sign-up (Saif 10/12/2026: «الباك والمدّة يتعدّاو للتسجيل»)
  const signup = (code: string | null): string => {
    const q = new URLSearchParams()
    if (aud !== 'catalogue') q.set('metier', trade.k)
    if (code) q.set('pack', code)
    if (yearOn) q.set('bill', 'year')
    const query = q.toString()
    return to(`/fournisseur/inscription${query ? `?${query}` : ''}`)
  }
  const list = pics[aud].length > 0 ? pics[aud] : pics.bank

  // الاختيارات من العنوان (الصفحة مخبّية: تتقرا في المتصفّح)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('bill') === 'year') setYear(true)
    if (q.get('pack')) setPicked(q.get('pack'))
  }, [])
  // packs.js keepUrl: ?metier=… &pack=… &bill=year، بلا تاريخ جديد
  const keep = (a: PackAudience, code: string, y: boolean) => {
    const u = new URL(window.location.href)
    u.searchParams.set('metier', tradeOf(a).k)
    if (code) u.searchParams.set('pack', code)
    if (y) u.searchParams.set('bill', 'year')
    else u.searchParams.delete('bill')
    window.history.replaceState(window.history.state, '', u)
  }
  const setTrade = (a: PackAudience) => {
    if (a === aud) return
    const next = all.filter((p) => packFitsAudience(p, a))
    const code = next.some((p) => p.code === sel) ? sel : (next[Math.floor((next.length - 1) / 2)]?.code ?? '')
    setAud(a)
    setPicked(code)
    setMoved((n) => n + 1)
    setTradeMoved(true)
    keep(a, code, yearOn)
  }
  const setBill = (y: boolean) => {
    if (y === yearOn) return
    setYear(y)
    setMoved((n) => n + 1)
    keep(aud, sel, y)
  }
  const pick = (code: string) => {
    if (code === sel) return
    setPicked(code)
    setMoved((n) => n + 1)
    keep(aud, code, yearOn)
  }
  // أسهم اللوحة في مجموعة الراديو (العربي: اليمين = اللي قبل)
  const arrows = (e: KeyboardEvent<HTMLDivElement>, keys: string[], set: (k: string) => void) => {
    const btns = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
    const i = btns.indexOf(document.activeElement as HTMLButtonElement)
    const rtl = locale !== 'fr'
    const d = ({ ArrowLeft: rtl ? 1 : -1, ArrowDown: 1, ArrowRight: rtl ? -1 : 1, ArrowUp: -1 } as Record<string, number>)[e.key]
    if (i < 0 || !d) return
    e.preventDefault()
    const n = (i + d + btns.length) % btns.length
    btns[n].focus()
    set(keys[n])
  }

  // «من … في الشهر» في المروحة: أرخص باك بالفلوس
  const paid = packs.filter((p) => !p.isFree && !p.priceOnRequest && p.monthly > 0)
  const fromPrice = paid.length > 0 ? Math.min(...paid.map((p) => (yearOn && p.sellsAnnual && p.year !== null ? p.year / 12 : p.monthly))) : null
  const offPct = Math.round(yearOff * 100)

  // الفاتورة: نفس حساب القاعدة (quoteSubscription) — شهر ولّا عام، عرض الانطلاق ولّا تخفيض العام (الأكبر)
  const months = yearOn && pack?.sellsAnnual ? 12 : 1
  const quote = pack && !pack.isFree && !pack.priceOnRequest ? quoteSubscription(pack.monthly, months, 0, launch ? { rate: launch.rate, months: launch.months } : null, annualRate, pack.sellsAnnual ? pack.annualPrice : null, null, pack.welcomeMonths ?? 0) : null

  // في التليفون: كلّ مربّع في سطرو، والباك المحلول تحت سطر المربّع المختار (ds-b2/packs.css)
  const n = packs.length
  const cols = n <= 4 ? Math.max(1, n) : 3
  const selIndex = Math.max(0, packs.findIndex((p) => p.code === sel))

  return (
    <>
      <section className="pa-hero" aria-labelledby="pa-title" data-animate>
        <span className="pa-sun" aria-hidden="true"></span>
        <div className="container pa-hero-in">
          <div className="pa-txt">
            <a className="pa-back" href={to('/pro')} data-up>
              <Ico id="arrow" />
              {L('اللّبنة للشركاء', 'Al Labina pour les partenaires')}
            </a>
            <h1 id="pa-title" data-up style={{ '--d': '.05s' } as CSSProperties}>
              {L('باكات الشركاء: ', 'Les packs partenaires : ')}
              <span className="pa-gold">{L('اختار على قدّك.', 'choisissez à votre mesure.')}</span>
            </h1>
            <p className="pa-lead" data-up style={{ '--d': '.1s' } as CSSProperties}>
              {/* the yearly plan has its own words (Saif 10/12/2026: «the context should change in the yearly plan») */}
              {yearOn ? (
                <>
                  {L('اختار مهنتك وشوف شنوّة يعطيك كلّ باك. الأسوام للعام الكامل ومن غير الأداءات', 'Choisissez votre métier et voyez ce que vous donne chaque pack. Prix pour l’année complète, hors taxes')}
                  {offPct > 0 ? L('، والتخفيض محسوب فيها.', ', remise comprise.') : '.'}
                </>
              ) : (
                <>
                  {L('اختار مهنتك وشوف شنوّة يعطيك كلّ باك. الأسوام للشهر ومن غير الأداءات', 'Choisissez votre métier et voyez ce que vous donne chaque pack. Prix par mois, hors taxes')}
                  {offPct > 0 ? L('، والعام الكامل فيه تخفيض.', ', et l’année complète est remisée.') : '.'}
                </>
              )}
            </p>
            <div className="pa-ctl" data-up style={{ '--d': '.15s' } as CSSProperties}>
              <div className="pa-trades" role="radiogroup" aria-label={L('شنوّة مهنتك؟', 'Quel est votre métier ?')} data-trades onKeyDown={(e) => arrows(e, TRADES.map((x) => x.a), (k) => setTrade(k as PackAudience))}>
                {TRADES.map((x) => (
                  <button key={x.k} type="button" role="radio" aria-checked={x.a === aud} tabIndex={x.a === aud ? 0 : -1} data-trade={x.k} onClick={() => setTrade(x.a)}>
                    <span className="pa-tr-ic">
                      <Ic3d name={x.ic} size={30} eager />
                    </span>
                    {L(x.ar, x.fr)}
                  </button>
                ))}
              </div>
              {anyYear && (
                <div className="pa-bill" role="radiogroup" aria-label={L('كيفاش تخلّص؟', 'Comment payer ?')} data-bill data-v={yearOn ? 'year' : 'month'} onKeyDown={(e) => arrows(e, ['month', 'year'], (k) => setBill(k === 'year'))}>
                  <span className="pa-bill-thumb" aria-hidden="true"></span>
                  <button type="button" role="radio" aria-checked={!yearOn} tabIndex={yearOn ? -1 : 0} data-bill-v="month" onClick={() => setBill(false)}>
                    {L('كلّ شهر', 'Chaque mois')}
                  </button>
                  <button type="button" role="radio" aria-checked={yearOn} tabIndex={yearOn ? 0 : -1} data-bill-v="year" onClick={() => setBill(true)}>
                    {L('عام كامل', 'Année complète')} {offPct > 0 && <b dir="ltr">−{offPct}%</b>}
                  </button>
                </div>
              )}
              {/* عرض الانطلاق (موش في التصميم): يبان كان مفتوح، بشروطو من الإدارة */}
              {launch && (
                <p className="ds-pa-launch" id="launch-offer">
                  <span className="ds-pa-launch-ic">
                    <Ic3d name="trophy" size={28} eager />
                  </span>
                  <span>
                    <b>{L('عرض الانطلاق', 'Offre de lancement')}</b>
                    <small>
                      <bdi dir="ltr">−{launch.rate}%</bdi> {L(`على أوّل ${launch.months} ${launch.months > 2 && launch.months <= 10 ? 'أشهر' : 'شهر'}`, `sur les ${launch.months} premiers mois`)} · {L('بقات', 'encore')} <bdi>{launch.left}</bdi> {L('بلاصة', launch.left > 1 ? 'places' : 'place')}
                    </small>
                  </span>
                </p>
              )}
              {/* «جرّب 3 شهور ببلاش» (Saif 14/12/2026): تعوّض شهور الترحيب — للمزوّدين برك */}
              {trial && aud === 'catalogue' && (
                <p className="ds-pa-launch" id="trial-offer">
                  <span className="ds-pa-launch-ic">
                    <Ic3d name="medal" size={28} eager />
                  </span>
                  <span>
                    <b>{packOfferText(locale).trialTitle(trial.months)}</b>
                    <small>
                      {packOfferText(locale).trialLimits(trial.photos, trial.articles)} · {packOfferText(locale).trialShort}
                    </small>
                  </span>
                </p>
              )}
            </div>
          </div>
          <div className="pa-fan" aria-hidden="true" data-fan>
            {[0, 1, 2].map((i) => {
              const p = list[(i + 3) % list.length]
              return (
                <figure key={i} className={`pa-fan-c pa-fan-c--${i + 1}${moved ? ' is-swap' : ''}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- صورة من /api/files بمقاسها، ولّا صورة التصميم */}
                  <img key={p?.src} src={p?.src} alt="" width={640} height={480} loading="eager" decoding="async" />
                  {i === 2 && (
                    <figcaption>
                      <b>{p?.cap}</b>
                      <small>{L('مثال', 'Exemple')}</small>
                    </figcaption>
                  )}
                </figure>
              )
            })}
            {fromPrice !== null && (
              <span className="pa-fan-tag">
                <span className="pa-fan-ic">
                  <Ic3d name="coins" size={34} eager />
                </span>
                <span>
                  <small>{L('من', 'À partir de')}</small>
                  <b>
                    <bdi>{fmt(fromPrice).replace(/,000$/, '')}</bdi> {cur}
                  </b>
                  <small>{yearOn ? L('في الشهر، كي تخلّص العام', 'par mois, payé à l’année') : L('في الشهر', 'par mois')}</small>
                  <AmountWords amount={fromPrice} locale={locale} className="ds-words" />
                </span>
              </span>
            )}
          </div>
        </div>
      </section>

      <section className="pa-plans" aria-label={L('الباكات', 'Les packs')} data-animate>
        <div className="container">
          {n === 0 && <p className="pa-nojs">{L('مازال ما فمّاش باك لهذي المهنة. كلّمنا ونحكيو.', 'Pas encore de pack pour ce métier. Appelez-nous.')}</p>}
          <div id="packs" className={`pa-grid${yearOn ? ' is-year' : ''}`} data-grid role="list" data-n={n} style={{ '--cols': cols } as CSSProperties}>
            {packs.map((p, k) => {
              const price = shownPrice(p, yearOn)
              const m = money(price.v)
              const isSel = p.code === sel
              // «كروت أبسط» (صاحب المشروع 12/12/2026): الهدية، جدول الأرقام (نفس السطور في الكروت الكلّ)، وسطور قصار
              const rows = perkRows(perkPack(p), aud, locale, price.per === 'year', true)
              const spec = specRows(perkPack(p), aud, locale).filter((r) => specKeys.has(r.k))
              const welcome = p.isFree ? 0 : (p.welcomeMonths ?? 0)
              const gift = welcome > 0 ? (price.per === 'year' ? packOfferText(locale).welcomeYear(welcome) : packOfferText(locale).welcome(welcome)) : null
              const twelve = Math.round(p.monthly * 12 * 1000) / 1000
              const words = <AmountWords amount={price.v} locale={locale} className="ds-words" />
              const yearWords = price.per === 'month' && p.sellsAnnual && p.year !== null ? <AmountWords amount={p.year} locale={locale} className="ds-words" /> : null
              return (
                <article
                  key={p.code}
                  className={`pa-card${p.featured ? ' is-top' : ''}${isSel ? ' is-sel' : ''}`}
                  data-pack={p.code}
                  role="listitem"
                  style={{ '--k': k, '--hr': Math.floor(k / cols) * 2 + 1, '--hc': (k % cols) + 1, '--br': Math.floor(selIndex / cols) * 2 + 2 } as CSSProperties}
                >
                  <button className="pa-head" type="button" aria-pressed={isSel} onClick={() => pick(p.code)}>
                    <span className="pa-name">
                      {p.name}
                      {p.featured && <span className="pa-badge">{L('في أوّل القائمة', 'En tête de liste')}</span>}
                    </span>
                    {p.isFree ? (
                      <>
                        <span className="pa-price">
                          <b>{L('مجّاني', 'Gratuit')}</b>
                        </span>
                        <span className="pa-per">{L('بلا اشتراك ولا فاتورة', 'Sans abonnement ni facture')}</span>
                      </>
                    ) : p.priceOnRequest ? (
                      // Packs v2: الثمن يتثبّت بعد التجربة — لا رقم، لا حروف
                      <>
                        <span className="pa-price ds-pa-pilot">
                          <b>{L('سعر يُثبّت بعد التجربة', 'Tarif pilote / sur demande')}</b>
                        </span>
                        <span className="pa-per">{L('نثبّتوا السعر بعد ما نجرّبوا الخدمة مع الشركاء.', 'Le tarif définitif sera fixé après le pilote avec les partenaires.')}</span>
                      </>
                    ) : (
                      <>
                        <span className="pa-price">
                          <bdi className="pa-num" dir="ltr">
                            <CountNum value={Math.floor(price.v)} />
                            <i data-m>,{m.m}</i>
                          </bdi>
                          <span>{cur}</span>
                        </span>
                        <span className="pa-per" data-per>
                          {price.per === 'year' ? L('للعام الكامل', 'pour l’année complète') : L('في الشهر', 'par mois')}
                        </span>
                        <span className="pa-alt" data-alt>
                          {price.per === 'year' ? (
                            <>
                              {price.v < twelve && p.sellsMonthly && (
                                <s>
                                  {L('عوض', 'au lieu de')} <bdi>{fmt(twelve)}</bdi>
                                </s>
                              )}
                              <em>
                                {L('يعني', 'soit')} <bdi>{fmt(price.v / 12)}</bdi> {L('د.ت في الشهر', 'DT par mois')}
                              </em>
                            </>
                          ) : (
                            p.sellsAnnual &&
                            p.year !== null && (
                              <span>
                                {L('ولا', 'ou')} <bdi>{fmt(p.year)}</bdi> {L('د.ت للعام', 'DT l’année')}
                              </span>
                            )
                          )}
                        </span>
                        {/* المبلغ بالحروف تحت الثمن وتحت ثمن العام (في التليفون: في أوّل الباك المحلول) */}
                        <span className="ds-pa-words">
                          {words}
                          {yearWords}
                        </span>
                      </>
                    )}
                  </button>
                  <div className="pa-body">
                    {p.isFree ? (
                      <p className="ds-pa-free">{L('كلّ شركة مفعّلة تبان بيه، بلا اشتراك ولا فاتورة.', 'Toute entreprise activée y figure, sans abonnement ni facture.')}</p>
                    ) : p.priceOnRequest ? null : (
                      <span className="ds-pa-words-sm">
                        {words}
                        {yearWords}
                      </span>
                    )}
                    {gift && (
                      <p className="ds-pa-gift">
                        <Ic3d name="medal" size={48} />
                        <span>{gift}</span>
                      </p>
                    )}
                    {spec.length > 0 && (
                      <dl className="ds-pa-spec" data-spec>
                        {spec.map((r) => (
                          <div key={r.k}>
                            <dt>{r.k === 'cards' && cardLink ? <a href={to('/carte-labina')}>{r.label}</a> : r.label}</dt>
                            {r.v === 0 ? (
                              <dd className="is-none">—</dd>
                            ) : Number.isFinite(r.v) ? (
                              <dd>
                                <bdi dir="ltr">{formatNumber(r.v, 0)}</bdi>
                              </dd>
                            ) : (
                              <dd className="is-inf">{L('بلا حدّ', 'Illimité')}</dd>
                            )}
                          </div>
                        ))}
                      </dl>
                    )}
                    <ul key={aud} className="pa-perks" data-perks>
                      {rows.map((r, i) => (
                        <li key={r.t} className={`${r.top ? 'is-top' : ''}${tradeMoved ? ' is-new' : ''}`} style={{ '--k': i } as CSSProperties}>
                          <span className="pa-perk-ic">
                            <Ic3d name={r.ic} size={48} />
                          </span>
                          <span>
                            {r.lead && <b className="ds-pa-lead">{r.lead} </b>}
                            {r.href !== undefined ? <a href={to(r.href)}>{r.t}</a> : r.t}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {/* الشريك يمشي لاشتراكو، والزائر يتسجّل — يتختار في المتصفّح (الحساب) */}
                    <SupplierLink
                      supplierHref={to('/fournisseur/abonnement')}
                      visitorHref={signup(p.code)}
                      supplierLabel={
                        <>
                          {L('اشتراكي', 'Mon abonnement')} <Ico id="arrow" />
                        </>
                      }
                      visitorLabel={
                        <>
                          {L(`سجّل شركتك بالباك ${p.name}`, `Inscrire mon entreprise au pack ${p.name}`)} <Ico id="arrow" />
                        </>
                      }
                      className="pa-cta"
                    />
                  </div>
                </article>
              )
            })}
          </div>
          <p className="pa-foot">
            {L('الأسوام بالدينار التونسي، من غير الأداءات. كلّ الباكات فيها صفحتك وطلبات الحرفاء', 'Prix en dinars tunisiens, hors taxes. Chaque pack comprend votre page et les demandes des clients')}
            {packs.filter((p) => !p.isFree).every((p) => p.showsPhone) ? L('، ونمرة تليفونك.', ', et votre numéro de téléphone.') : '.'}
          </p>
          {notes?.[aud] && (
            <p className="pa-foot ds-pa-note" id="packs-arch-note">
              {notes[aud]}
            </p>
          )}
          {/* سوم الفرع الزايد (موش في التصميم): للمزوّد والبنك، كي يكون مكتوب في الإدارة برك */}
          {branch && (aud === 'catalogue' || aud === 'bank') && (
            <p className="pa-foot ds-pa-branch" id="branch-price">
              {branch.included > 0 ? L(`الباك فيه المقرّ و${branch.included} ${branch.included > 2 && branch.included <= 10 ? 'فروع' : 'فرع'}. `, `Le pack comprend le siège et ${branch.included} succursale${branch.included > 1 ? 's' : ''}. `) : ''}
              {/* on the yearly plan the branch is billed for the 12 months (Saif 10/12/2026: the year's words, not the month's) */}
              {L('كلّ فرع زايد', 'Chaque succursale en plus :')} <bdi>{fmt(yearOn ? Math.round(branch.price * 12 * 1000) / 1000 : branch.price)}</bdi> {cur} {yearOn ? L('في العام', 'par an') : L('في الشهر', 'par mois')}
              <AmountWords amount={yearOn ? Math.round(branch.price * 12 * 1000) / 1000 : branch.price} locale={locale} className="ds-words" />
            </p>
          )}
        </div>
      </section>

      <section className="pa-how" id="ishtirak" aria-labelledby="pa-how-t" data-animate>
        <div className="container pa-how-in">
          <div className="pa-how-txt">
            <p className="pa-k" data-up>
              {L('كيفاش تشترك', 'Comment s’abonner')}
            </p>
            <h2 id="pa-how-t" data-up style={{ '--d': '.05s' } as CSSProperties}>
              {L('ثلاثة خطوات، ', 'Trois étapes, ')}
              <span className="pa-gold">{L('والخلاص برّا المنصّة.', 'et le paiement hors plateforme.')}</span>
            </h2>
            <ol className="pa-how-l">
              {[
                { ic: 'shop', b: L('سجّل شركتك', 'Inscrivez votre entreprise'), s: L('حساب بنمرة تليفونك، وتعرّف بشركتك.', 'Un compte avec votre numéro de téléphone, et la présentation de votre entreprise.') },
                { ic: 'laptop', b: L('اطلب الباك من فضاءك', 'Demandez le pack depuis votre espace'), s: L('الباك اللي اخترتو هوني، شهري ولا عام كامل.', 'Le pack choisi ici, au mois ou pour l’année.') },
                { ic: 'headset', b: L('فريق اللّبنة يكلّمك', 'L’équipe Al Labina vous appelle'), s: L('الفاتورة توصلك، وتخلّص برّا المنصّة.', 'Vous recevez la facture, et vous payez hors plateforme.') },
              ].map((x, i) => (
                <li key={x.ic} data-up style={{ '--d': `.${10 + i * 6}s` } as CSSProperties}>
                  <span className="pa-how-ic">
                    <Ic3d name={x.ic} size={40} />
                  </span>
                  <span>
                    <b>{x.b}</b>
                    <small>{x.s}</small>
                  </span>
                </li>
              ))}
            </ol>
            <SupplierLink
              supplierHref={to('/fournisseur/abonnement')}
              visitorHref={signup(sel)}
              supplierLabel={
                <>
                  <span>{L('اشتراكي', 'Mon abonnement')}</span>
                  <ArrowSwap />
                </>
              }
              visitorLabel={
                <>
                  <span>{L('سجّل شركتك', 'Inscrivez votre entreprise')}</span>
                  <ArrowSwap />
                </>
              }
              className="btn-hero magnetic"
            />
          </div>
          <div className="pa-bill-card" data-up style={{ '--d': '.12s' } as CSSProperties} aria-live="polite">
            {pack && (
              <div key={moved} className={`pa-inv${moved ? ' is-print' : ''}`} data-inv>
                <div className="pa-inv-h">
                  <span className="pa-inv-logo">
                    <svg aria-hidden="true">
                      <use href={iconHref('logo')} />
                    </svg>
                  </span>
                  <span>
                    <b>{L('فاتورة', 'Facture')}</b>
                    <small>{L('مثال: على حسب اختيارك', 'Exemple : selon votre choix')}</small>
                  </span>
                </div>
                <dl className="pa-inv-rows">
                  <div>
                    <dt>{L('الباك', 'Pack')}</dt>
                    <dd data-inv-pack>{pack.name}</dd>
                  </div>
                  <div>
                    <dt>{L('المهنة', 'Métier')}</dt>
                    <dd data-inv-trade>{L(trade.ar, trade.fr)}</dd>
                  </div>
                  <div>
                    <dt>{L('المدّة', 'Durée')}</dt>
                    <dd data-inv-bill>{months === 12 ? L('عام كامل (12 شهر)', 'Année complète (12 mois)') : L('شهر', 'Un mois')}</dd>
                  </div>
                  {/* owner 10/12/2026: the welcome months of a first subscription, at 0 */}
                  {quote && quote.freeMonths > 0 && (
                    <div className="pa-inv-off" data-inv-free>
                      <dt>{packOfferText(locale).freeMonths(quote.freeMonths)}</dt>
                      <dd>
                        <bdi>{fmt(0)}</bdi> {cur}
                      </dd>
                    </div>
                  )}
                  {quote && quote.discount > 0 && (
                    <div className="pa-inv-off" data-inv-off>
                      <dt>{quote.kind === 'launch' ? L('عرض الانطلاق', 'Offre de lancement') : L('تخفيض العام', 'Remise annuelle')}</dt>
                      <dd>
                        <bdi>{fmt(quote.discount)}</bdi> {cur}−
                        <AmountWords amount={quote.discount} locale={locale} className="ds-words" />
                      </dd>
                    </div>
                  )}
                </dl>
                <div className="pa-inv-tot">
                  <span>{L('المجموع، من غير الأداءات', 'Total, hors taxes')}</span>
                  <b>{quote ? <><bdi data-inv-tot>{fmt(quote.ht)}</bdi> {cur}</> : pack.priceOnRequest ? L('سعر يُثبّت بعد التجربة', 'Tarif pilote / sur demande') : L('مجّاني', 'Gratuit')}</b>
                </div>
                {quote && <AmountWords amount={quote.ht} locale={locale} className="ds-words ds-pa-inv-words" />}
                <p className="pa-inv-stamp">
                  <span>{L('الخلاص', 'Paiement')}</span>
                  {L('برّا المنصّة', 'hors plateforme')}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  )
}
