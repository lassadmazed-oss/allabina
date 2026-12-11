'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import Icon from '@/components/Icon'
import { btnGhost, btnGold, btnPrimary } from '@/components/ui'
import type { Dict, Locale } from '@/lib/i18n'
import { whatsappNumber } from '@/lib/prospects'

export type DeckAudience = 'supplier' | 'architect' | 'client'
export type DeckOfferTarget = 'catalogue' | 'architect' | 'interior' | 'ads'

type SlideMeta = {
  image: string
  path: string
  urlLabel: string
}

const PDF_URL: Record<Locale, Record<DeckAudience, string>> = {
  ar: {
    supplier: '/pitch/allabina-fournisseurs-ar.pdf',
    architect: '/pitch/allabina-architectes-ar.pdf',
    client: '/pitch/allabina-client-ar.pdf',
  },
  fr: {
    supplier: '/pitch/allabina-fournisseurs-fr.pdf',
    architect: '/pitch/allabina-architectes-fr.pdf',
    client: '/pitch/allabina-client-fr.pdf',
  },
}

/** the page shot in the deck's language: the Arabic set is /pitch/<name>.webp, the French one /pitch/fr/<name>.webp */
const shotOf = (image: string, locale: Locale): string => (locale === 'fr' ? image.replace(/^\/pitch\//, '/pitch/fr/') : image)

const SLIDE_META: Record<DeckAudience, readonly SlideMeta[]> = {
  supplier: [
    { image: '/pitch/home.webp', path: '', urlLabel: 'allabina.site' },
    { image: '/pitch/choix.webp', path: '/choix', urlLabel: 'allabina.site/choix' },
    { image: '/pitch/partenaires.webp', path: '/partenaires', urlLabel: 'allabina.site/partenaires' },
    { image: '/pitch/inscription.webp', path: '/fournisseur/inscription', urlLabel: 'allabina.site/fournisseur/inscription' },
    { image: '/pitch/simulateur.webp', path: '/simulateur?kind=construction', urlLabel: 'allabina.site/simulateur' },
    { image: '/pitch/packs.webp', path: '/packs', urlLabel: 'allabina.site/packs' },
  ],
  architect: [
    { image: '/pitch/commencer.webp', path: '/commencer', urlLabel: 'allabina.site/commencer' },
    { image: '/pitch/architectes.webp', path: '/architectes', urlLabel: 'allabina.site/architectes' },
    { image: '/pitch/modeles.webp', path: '/modeles', urlLabel: 'allabina.site/modeles' },
    { image: '/pitch/inscription-architecte.webp', path: '/fournisseur/inscription?metier=architecte', urlLabel: 'allabina.site/fournisseur/inscription' },
    { image: '/pitch/packs-architecte.webp', path: '/packs?metier=architecte', urlLabel: 'allabina.site/packs' },
  ],
  client: [
    { image: '/pitch/commencer.webp', path: '/commencer', urlLabel: 'allabina.site/commencer' },
    { image: '/pitch/simulateur.webp', path: '/simulateur?kind=construction', urlLabel: 'allabina.site/simulateur' },
    { image: '/pitch/lbina.webp', path: '/brique-par-brique', urlLabel: 'allabina.site/brique-par-brique' },
    { image: '/pitch/choix.webp', path: '/choix', urlLabel: 'allabina.site/choix' },
    { image: '/pitch/chantier.webp', path: '/citoyen/chantier', urlLabel: 'allabina.site/citoyen/chantier' },
  ],
}

/**
 * speed (11/12/2026): the deck reads only the commercial texts — the page sends that slice, not the whole dictionary
 * (535 KB of JSON to the browser before)
 */
export type DeckDict = { admin3: { commercial: Dict['admin3']['commercial'] } }

/**
 * عرض تقديمي مرئي شاشة بشاشة (المزوّدون والشركات · المعماريون · الحريف)
 * بلقطات شاشة حقيقية من منصّة اللَّبنة، مع وضع ملء الشاشة لعرضها مباشرة قدّام الشريك أو الحريف.
 */
export default function CommercialDeck({
  locale,
  origin,
  initialAudience,
  prospectName,
  prospectPhone,
  onOpenOffers,
  t,
}: {
  locale: Locale
  origin: string
  initialAudience: DeckAudience
  prospectName?: string
  prospectPhone?: string | null
  onOpenOffers: (target: DeckOfferTarget) => void
  t: DeckDict
}) {
  const d = t.admin3.commercial.deck
  const [audience, setAudience] = useState<DeckAudience>(initialAudience)
  const [index, setIndex] = useState(0)
  const [fullscreen, setFullscreen] = useState(false)
  const [copiedClient, setCopiedClient] = useState(false)

  const group = d.audiences[audience]
  const slides = group.slides
  const metas = SLIDE_META[audience]
  const safeIndex = Math.min(index, slides.length - 1)
  const slide = slides[safeIndex]!
  const meta = metas[safeIndex] ?? metas[0]!
  const isFirst = safeIndex === 0
  const isLast = safeIndex === slides.length - 1
  const rtl = locale === 'ar'

  const goPrev = useCallback(() => {
    setIndex((cur) => Math.max(0, cur - 1))
  }, [])

  const goNext = useCallback(() => {
    setIndex((cur) => Math.min(slides.length - 1, cur + 1))
  }, [slides.length])

  const switchAudience = (next: DeckAudience) => {
    setAudience(next)
    setIndex(0)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'Escape' && fullscreen) {
        setFullscreen(false)
        return
      }
      if (e.key === 'ArrowRight') {
        if (rtl) goPrev()
        else goNext()
      } else if (e.key === 'ArrowLeft') {
        if (rtl) goNext()
        else goPrev()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fullscreen, rtl, goNext, goPrev])

  const liveHref = `/${locale}${meta.path}`
  const clientStartUrl = `${origin}/${locale}/commencer`
  const clientWaMsg = `${d.clientMsg}\n${clientStartUrl}`
  const waNum = whatsappNumber(prospectPhone ?? '')
  const clientWaHref = waNum
    ? `https://wa.me/${waNum}?text=${encodeURIComponent(clientWaMsg)}`
    : `https://wa.me/?text=${encodeURIComponent(clientWaMsg)}`

  const copyClientLink = async () => {
    try {
      await navigator.clipboard.writeText(clientStartUrl)
      setCopiedClient(true)
      window.setTimeout(() => setCopiedClient(false), 2000)
    } catch {
      setCopiedClient(false)
    }
  }

  const audienceTabs: readonly { key: DeckAudience; icon: 'store' | 'architect' | 'home'; label: string }[] = [
    { key: 'supplier', icon: 'store', label: d.audiences.supplier.label },
    { key: 'architect', icon: 'architect', label: d.audiences.architect.label },
    { key: 'client', icon: 'home', label: d.audiences.client.label },
  ]

  return (
    <div
      id="commercial-deck"
      className={
        fullscreen
          ? 'fixed inset-0 z-50 overflow-y-auto bg-canvas p-4 sm:p-6 lg:p-8'
          : 'grid gap-4'
      }
    >
      <div className={fullscreen ? 'mx-auto grid max-w-7xl gap-4' : 'grid gap-4'}>
        {/* ── شريط اختيار الجمهور (مزوّد · معماري · حريف) + وضع ملء الشاشة ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3 sm:p-4">
          <div id="deck-audiences" className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            {audienceTabs.map((item) => {
              const on = audience === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => switchAudience(item.key)}
                  aria-pressed={on}
                  className={`flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition ${
                    on
                      ? 'border-brand bg-brand text-white shadow-xs'
                      : 'border-line bg-canvas text-ink hover:border-brand hover:bg-surface'
                  }`}
                >
                  <span className={`grid size-7 shrink-0 place-items-center rounded-lg ${on ? 'bg-gold-light text-brand-deep' : 'bg-surface text-brand'}`}>
                    <Icon name={item.icon} className="size-4" />
                  </span>
                  <span>{item.label}</span>
                  <span className={`num rounded-full px-2 py-0.5 text-[11px] font-extrabold ${on ? 'bg-white/15 text-gold-light' : 'bg-surface text-muted'}`}>
                    {d.audiences[item.key].slides.length}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {prospectName && (
              <span className="rounded-xl border border-gold-light bg-gold-soft px-3 py-1.5 text-xs font-bold text-ink">
                {prospectName}
              </span>
            )}
            <a
              id="deck-pdf"
              href={PDF_URL[locale][audience]}
              download
              className={`${btnGold} min-h-11 gap-2 px-4 text-xs font-bold`}
            >
              <Icon name="file" className="size-4" />
              {d.downloadPdf}
            </a>
            <button
              id="deck-fullscreen"
              type="button"
              onClick={() => setFullscreen((v) => !v)}
              className={`${fullscreen ? btnPrimary : btnGhost} min-h-11 gap-2 px-4 text-xs font-bold`}
            >
              <Icon name={fullscreen ? 'close' : 'play'} className="size-4" />
              {fullscreen ? d.fullscreenOff : d.fullscreenOn}
            </button>
          </div>
        </div>

        {/* ── سطر التوجيه السريع للجمهور المختار ── */}
        <p className="px-1 text-sm font-semibold text-ink-soft">{group.tagline}</p>

        {/* ── بطاقة الشاشة الحالية (الصورة الحقيقية + القيمة والنقاط) ── */}
        <section className="overflow-hidden rounded-3xl border border-line bg-surface shadow-xs">
          <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-12 lg:items-start">
            {/* عمود الصورة الحقيقية من المنصّة */}
            <div className="grid gap-3 lg:col-span-7">
              <div className="overflow-hidden rounded-2xl border border-line bg-canvas shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-line bg-surface px-3.5 py-2">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="size-2.5 rounded-full bg-line" />
                    <span className="size-2.5 rounded-full bg-line" />
                    <span className="size-2.5 rounded-full bg-gold-light" />
                  </div>
                  <span dir="ltr" className="truncate rounded-lg bg-canvas px-2.5 py-0.5 font-mono text-[11px] font-semibold text-muted">
                    {meta.urlLabel}
                  </span>
                  <Link
                    href={liveHref}
                    target="_blank"
                    rel="opener"
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-brand hover:underline"
                  >
                    <span>{d.openLive}</span>
                    <Icon name="external" className="size-3.5" />
                  </Link>
                </div>

                <div className="relative bg-canvas">
                  <img
                    src={shotOf(meta.image, locale)}
                    width={1200}
                    height={750}
                    alt={slide.title}
                    className="block h-auto w-full"
                  />
                </div>
              </div>

              {/* شريط الانتقال السريع بين الشاشات */}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {slides.map((item, i) => {
                  const active = i === safeIndex
                  const thumb = metas[i] ?? metas[0]!
                  return (
                    <button
                      key={item.badge}
                      type="button"
                      onClick={() => setIndex(i)}
                      aria-current={active ? 'step' : undefined}
                      className={`group overflow-hidden rounded-xl border text-start transition ${
                        active
                          ? 'border-brand ring-2 ring-brand/25'
                          : 'border-line opacity-75 hover:border-brand/50 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={shotOf(thumb.image, locale)}
                        width={1200}
                        height={750}
                        alt=""
                        aria-hidden="true"
                        className="block aspect-16/10 w-full object-cover object-top"
                      />
                      <span className={`num block truncate px-2 py-1 text-[11px] font-bold ${active ? 'bg-brand text-gold-light' : 'bg-canvas text-ink-soft'}`}>
                        {i + 1}. {item.badge.replace(/^\d+\s*·\s*/, '')}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* عمود القيمة والرسالة التجارية */}
            <div className="flex flex-col gap-4 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-brand px-3 py-1 text-xs font-extrabold text-gold-light">
                  {slide.badge}
                </span>
                <span className="num text-xs font-bold text-muted">
                  {d.screenOf} {safeIndex + 1} / {slides.length}
                </span>
              </div>

              <div>
                <h2 className="display text-xl leading-snug font-extrabold text-ink sm:text-2xl">{slide.title}</h2>
                <p className="mt-2 text-sm leading-6 text-ink-soft">{slide.subtitle}</p>
              </div>

              {/* بطاقة القيمة المضافة البارزة */}
              <div className="rounded-2xl border border-gold-light bg-gold-soft p-4">
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-brand-deep">
                  <Icon name="star" className="size-4 shrink-0 text-gold" />
                  <span>{d.valueLabel}</span>
                </p>
                <p className="mt-1 text-sm leading-6 font-bold text-ink">{slide.value}</p>
              </div>

              {/* خطوات التعمير إن وُجدت (شاشة السهولة) */}
              {slide.steps.length > 0 && (
                <div className="rounded-2xl border border-line bg-canvas p-4">
                  <p className="text-xs font-extrabold text-brand">{d.howItWorksLabel}</p>
                  <ol className="mt-3 grid gap-2.5">
                    {slide.steps.map((st, idx) => (
                      <li key={st} className="flex items-start gap-2.5 text-sm leading-6 text-ink">
                        <span className="num mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg bg-brand text-xs font-extrabold text-gold-light">
                          {idx + 1}
                        </span>
                        <span className="font-semibold">{st}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* النقاط الأساسية */}
              <ul className="grid gap-2.5 text-sm leading-6 text-ink-soft">
                {slide.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-gold-soft text-gold">
                      <Icon name="check" className="size-3.5" />
                    </span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>

              {/* دعوة للانتقال المباشر في الشاشة الأخيرة (أو عرض الأسعار فوراً) */}
              {isLast && (
                <div className="mt-1 grid gap-2.5 border-t border-line pt-4">
                  {audience === 'supplier' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setFullscreen(false)
                          onOpenOffers('catalogue')
                        }}
                        className={`${btnGold} min-h-12 w-full gap-2 text-sm`}
                      >
                        <Icon name="chat" className="size-4" />
                        {d.jumpToPacks}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFullscreen(false)
                          onOpenOffers('ads')
                        }}
                        className={`${btnGhost} min-h-11 w-full gap-2 text-xs font-bold`}
                      >
                        <Icon name="megaphone" className="size-4" />
                        {d.jumpToAds}
                      </button>
                    </>
                  )}

                  {audience === 'architect' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setFullscreen(false)
                          onOpenOffers('architect')
                        }}
                        className={`${btnGold} min-h-12 w-full gap-2 text-sm`}
                      >
                        <Icon name="chat" className="size-4" />
                        {d.jumpToPacks}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFullscreen(false)
                          onOpenOffers('interior')
                        }}
                        className={`${btnGhost} min-h-11 w-full gap-2 text-xs font-bold`}
                      >
                        <Icon name="choices" className="size-4" />
                        {t.admin3.commercial.tabs.interior}
                      </button>
                    </>
                  )}

                  {audience === 'client' && (
                    <>
                      <Link
                        href={`/${locale}/commencer`}
                        target="_blank"
                        rel="opener"
                        className={`${btnGold} min-h-12 w-full gap-2 text-sm`}
                      >
                        <Icon name="external" className="size-4" />
                        {d.clientStartNow}
                      </Link>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <a
                          href={clientWaHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${btnPrimary} min-h-11 gap-2 text-xs`}
                        >
                          <Icon name="chat" className="size-4" />
                          {d.clientWhatsapp}
                        </a>
                        <button
                          type="button"
                          onClick={copyClientLink}
                          className={`${btnGhost} min-h-11 gap-2 text-xs font-bold`}
                        >
                          <Icon name="check" className="size-4" />
                          {copiedClient ? d.clientCopied : d.clientCopyLink}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* ── شريط التنقّل السفلي (السابق / النقاط / التالي) ── */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas px-4 py-3 sm:px-6">
            <button
              id="deck-prev"
              type="button"
              onClick={goPrev}
              disabled={isFirst}
              className={`${btnGhost} min-h-11 gap-2 px-4 text-sm font-bold disabled:opacity-40`}
            >
              <Icon name="chevron" className="size-4 ltr:rotate-180" />
              <span>{d.prev}</span>
            </button>

            <div className="flex items-center gap-2" role="tablist" aria-label={group.label}>
              {slides.map((item, i) => {
                const active = i === safeIndex
                return (
                  <button
                    key={item.badge}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`${d.screenOf} ${i + 1}`}
                    onClick={() => setIndex(i)}
                    className={`h-2.5 rounded-full transition-all ${active ? 'w-8 bg-brand' : 'w-2.5 bg-line hover:bg-brand/40'}`}
                  />
                )
              })}
            </div>

            <button
              id="deck-next"
              type="button"
              onClick={goNext}
              disabled={isLast}
              className={`${isLast ? btnGhost : btnPrimary} min-h-11 gap-2 px-5 text-sm font-bold disabled:opacity-40`}
            >
              <span>{d.next}</span>
              <Icon name="chevron" className="size-4 rtl:rotate-180" />
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
