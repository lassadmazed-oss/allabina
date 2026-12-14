'use client'

import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import AdPlacement from '@/components/AdPlacement'
import AmountWords from '@/components/AmountWords'
import CommercialDeck, { type DeckAudience, type DeckDict, type DeckOfferTarget } from '@/components/CommercialDeck'
import Icon from '@/components/Icon'
import { btnGhost, btnGold, btnPrimary, inputCls } from '@/components/ui'
import type { AdSpace } from '@/lib/ads'
import { currencyLabel, formatMoney, formatNumber, formatPercent, formatQuantity } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'
import { isUnlimited, launchLeft, launchOpen, packFitsAudience, periodPrice, type LaunchOffer, type Pack, type PackAudience } from '@/lib/partners'
import { whatsappNumber } from '@/lib/prospects'

export type PitchTab = 'catalogue' | 'architect' | 'interior' | 'ads'

export type PitchProspect = {
  ref: string
  companyName: string
  phone: string | null
  inviteLink: string | null
}

type SelectedOffer =
  | { kind: 'pack'; code: string; name: string; priceText: string; benefits: string[]; link: string }
  | { kind: 'ad'; code: string; name: string; priceText: string; summary: string; link: string }

/**
 * speed (11/12/2026): the pitch reads only these three parts of the dictionary — the page sends them, not the whole
 * dictionary (535 KB of JSON to the browser before). The deck inside gets its own slice of the same object.
 */
export type PitchDict = DeckDict & { partners: Dict['partners']; subs: Dict['subs'] }

function packBenefitsList(pack: Pack, audience: PackAudience, t: PitchDict, locale: Locale): string[] {
  const p = t.partners
  const isArch = audience === 'architect' || audience === 'interior'
  const out: string[] = []
  // owner 10/12/2026: the welcome months first; an unlimited limit (Infinity, lib/pack-limits.ts) as a word; the branches
  const o = packOfferText(locale)
  // a limit, or its own words when there is none («إلى حدّ بلا حدود» read badly)
  const upTo = (label: string, n: number, none: string) => (Number.isFinite(n) ? `${label} ${formatQuantity(n)}` : none)
  if ((pack.welcome_free_months ?? 0) > 0) out.push(o.welcome(pack.welcome_free_months ?? 0))
  if (audience === 'architect') out.push(p.bArchPage)
  if (audience === 'interior') out.push(p.bIntPage)
  if (isArch && (pack.max_projects ?? 0) > 0) {
    out.push(`${p.bArchProjects} ${formatQuantity(pack.max_projects ?? 0)}`)
    if ((pack.max_project_photos ?? 0) > 0) out.push(`${p.bArchProjectPhotos} ${formatQuantity(pack.max_project_photos ?? 0)}`)
    if ((pack.max_collections ?? 0) > 0) out.push(`${p.bArchCollections} ${formatQuantity(pack.max_collections ?? 0)}`)
  } else if (pack.max_photos > 0) {
    out.push(upTo(p.bPhotos[audience], pack.max_photos, o.photosUnlimited))
  }
  if (audience === 'catalogue') {
    if ((pack.max_catalogs ?? 0) > 0) out.push(upTo(p.bCatalogs, pack.max_catalogs ?? 0, o.catalogsUnlimited))
    if (pack.max_articles > 0) {
      out.push(isUnlimited(pack.max_articles) ? p.articlesUnlimited : `${p.articlesUpTo} ${formatQuantity(pack.max_articles)}`)
      if ((pack.max_article_photos ?? 0) > 0) out.push(upTo(p.bArticlePhotos, pack.max_article_photos ?? 4, o.articlePhotosUnlimited))
      out.push(p.bCatBasket)
    }
    if ((pack.max_ref_projects ?? 0) > 0) out.push(`${p.bRefProjects} ${formatQuantity(pack.max_ref_projects ?? 0)}`)
    out.push(p.bRfqAllPacks)
  }
  if (audience === 'catalogue' || audience === 'bank') {
    const price = pack.branch_monthly_price ?? null
    const line = o.branches(pack.branches_included ?? 0, price !== null && price > 0 ? `${formatNumber(price, Number.isInteger(price) ? 0 : 3)} ${currencyLabel(locale)}` : null)
    if (line) out.push(line)
  }
  if (audience === 'architect') out.push(p.bArchDesigns)
  out.push(isArch ? p.bArchLeads : p.bCatLeads)
  out.push(pack.shows_phone ? p.showsPhone : p.leadsOnly)
  const service = locale === 'fr' ? (pack.service_fr || pack.service_ar) : (pack.service_ar || pack.service_fr)
  if (service) out.push(`${p.bServicePlus} ${service}`)
  if (pack.has_banner) out.push(p.bBanner)
  if (pack.featured) out.push(p.bFeatured[audience])
  return out
}

/**
 * واجهة العرض التجاري للكوميرسيال: الباكات (مزوّد · معماري · معماري داخلي) + مساحات الإشهار والبانيير
 * في شاشة واحدة بسيطة وعصرية، خطوة تعدّي لخطوة (اختيار الجمهور ← اختيار العرض ← إرسال مباشر بالواتساب أو النسخ).
 */
export default function CommercialPitch({
  locale,
  origin,
  packs,
  adSpaces,
  annualRate,
  offer,
  trial = null,
  initialTab,
  initialAudience,
  initialMode = 'deck',
  prospect,
  t,
}: {
  locale: Locale
  origin: string
  packs: readonly Pack[]
  adSpaces: readonly AdSpace[]
  annualRate: number
  offer: LaunchOffer
  /** «التجربة 3 شهور ببلاش» (14/12/2026): للمزوّدين برك؛ null = مسكّرة */
  trial?: { months: number; photos: number; articles: number } | null
  initialTab: PitchTab
  initialAudience?: DeckAudience
  initialMode?: 'deck' | 'offers'
  prospect: PitchProspect | null
  t: PitchDict
}) {
  const c = t.admin3.commercial
  const p = t.partners
  const s = t.subs
  const [mode, setMode] = useState<'deck' | 'offers'>(initialMode)
  const [tab, setTab] = useState<PitchTab>(initialTab)
  const [billing, setBilling] = useState<'month' | 'year'>('month')
  const [pickedKey, setPickedKey] = useState<string>('')
  const [company, setCompany] = useState<string>(prospect?.companyName ?? '')
  const [phone, setPhone] = useState<string>(prospect?.phone ?? '')
  const [copied, setCopied] = useState(false)
  const sendRef = useRef<HTMLDivElement>(null)
  const offersTopRef = useRef<HTMLDivElement>(null)

  const resolvedAudience: DeckAudience =
    initialAudience ?? (initialTab === 'architect' || initialTab === 'interior' ? 'architect' : 'supplier')

  const openOffersFromDeck = (target: DeckOfferTarget) => {
    setTab(target)
    setPickedKey('')
    setMode('offers')
    window.setTimeout(() => {
      offersTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 40)
  }

  const audiencePacks = useMemo(() => {
    if (tab === 'ads') return []
    return packs.filter((x) => packFitsAudience(x, tab))
  }, [packs, tab])

  const publicLinkFor = (targetTab: PitchTab): string => {
    if (prospect?.inviteLink && targetTab !== 'ads') return prospect.inviteLink
    if (targetTab === 'ads') return `${origin}/${locale}/publicite`
    if (targetTab === 'architect') return `${origin}/${locale}/packs?metier=architecte`
    if (targetTab === 'interior') return `${origin}/${locale}/packs?metier=architecteinterieur`
    return `${origin}/${locale}/packs`
  }

  const priceOfPack = (pack: Pack): { main: number; label: string; struck: number | null; free: boolean; onRequest?: boolean } => {
    if (pack.is_free) return { main: 0, label: c.free, struck: null, free: true }
    if (pack.price_on_request) return { main: 0, label: p.priceOnRequestTag, struck: null, free: false, onRequest: true }
    const yearPrice = pack.sells_annual ? periodPrice(pack, 'year', annualRate) : null
    if (billing === 'year' && yearPrice !== null) {
      const twelve = Math.round(pack.monthly_price * 12 * 1000) / 1000
      return { main: yearPrice, label: c.perYear, struck: yearPrice < twelve ? twelve : null, free: false }
    }
    if (pack.sells_monthly) return { main: pack.monthly_price, label: c.perMonth, struck: null, free: false }
    return { main: yearPrice ?? pack.monthly_price, label: yearPrice !== null ? c.perYear : c.perMonth, struck: null, free: false }
  }

  const selectedOffer: SelectedOffer | null = useMemo(() => {
    if (tab === 'ads') {
      const ad = adSpaces.find((a) => `ad:${a.code}` === pickedKey) ?? adSpaces[0] ?? null
      if (!ad) return null
      const name = locale === 'fr' ? ad.name_fr : ad.name_ar
      const summary = locale === 'fr' ? ad.summary_fr : ad.summary_ar
      const priceText = ad.monthly_price > 0 ? `${formatMoney(ad.monthly_price, locale)} ${c.perMonth} (${c.htNote})` : c.askPrice
      return { kind: 'ad', code: ad.code, name, priceText, summary, link: publicLinkFor('ads') }
    }
    const pk = audiencePacks.find((x) => `pack:${x.code}` === pickedKey) ?? audiencePacks.find((x) => x.featured) ?? audiencePacks[0] ?? null
    if (!pk) return null
    const name = locale === 'fr' ? pk.name_fr : pk.name_ar
    const pr = priceOfPack(pk)
    const priceText = pr.free ? c.free : pr.onRequest ? p.priceOnRequestTag : `${formatMoney(pr.main, locale)} ${pr.label} (${c.htNote})`
    return { kind: 'pack', code: pk.code, name, priceText, benefits: packBenefitsList(pk, tab, t, locale), link: publicLinkFor(tab) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, billing, pickedKey, audiencePacks, adSpaces, locale, annualRate])

  const pitchMessage = useMemo(() => {
    if (!selectedOffer) return ''
    const who = company.trim() ? `${c.msgGreeting} ${company.trim()}،` : `${c.msgGreeting}،`
    const lines = [who, `${c.msgIntro} ${selectedOffer.name} — ${selectedOffer.priceText}`]
    if (selectedOffer.kind === 'pack') {
      for (const b of selectedOffer.benefits.slice(0, 5)) lines.push(`• ${b}`)
    } else if (selectedOffer.summary) {
      lines.push(selectedOffer.summary)
    }
    lines.push(`${c.msgLink} ${selectedOffer.link}`)
    lines.push(c.msgClosing)
    return lines.join('\n')
  }, [selectedOffer, company, c])

  const wa = whatsappNumber(phone)
  const waHref = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(pitchMessage)}` : `https://wa.me/?text=${encodeURIComponent(pitchMessage)}`

  const choose = (key: string) => {
    setPickedKey(key)
    sendRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  const copyNow = async () => {
    try {
      await navigator.clipboard.writeText(pitchMessage)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const tabs: readonly { key: PitchTab; icon: 'store' | 'architect' | 'choices' | 'megaphone'; label: string }[] = [
    { key: 'catalogue', icon: 'store', label: c.tabs.catalogue },
    { key: 'architect', icon: 'architect', label: c.tabs.architect },
    { key: 'interior', icon: 'choices', label: c.tabs.interior },
    { key: 'ads', icon: 'megaphone', label: c.tabs.ads },
  ]

  const hasAnnual = audiencePacks.some((x) => !x.is_free && x.sells_annual)
  const hasMonthly = audiencePacks.some((x) => !x.is_free && x.sells_monthly)

  return (
    <div ref={offersTopRef} className="grid gap-6">
      {/* ── تبديل سريع: العرض التقديمي شاشة بشاشة ↔ الباكات والإشهار والواتساب ── */}
      <div id="pitch-mode" className="grid grid-cols-1 gap-2 rounded-2xl border border-line bg-surface p-2 sm:inline-grid sm:grid-cols-2 sm:self-start">
        <button
          type="button"
          onClick={() => setMode('deck')}
          aria-pressed={mode === 'deck'}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-extrabold transition ${
            mode === 'deck' ? 'bg-brand text-white shadow-xs' : 'text-ink-soft hover:bg-canvas hover:text-ink'
          }`}
        >
          <Icon name="layers" className={`size-4 ${mode === 'deck' ? 'text-gold-light' : 'text-brand'}`} />
          <span>{c.deck.modeDeck}</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('offers')}
          aria-pressed={mode === 'offers'}
          className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-extrabold transition ${
            mode === 'offers' ? 'bg-brand text-white shadow-xs' : 'text-ink-soft hover:bg-canvas hover:text-ink'
          }`}
        >
          <Icon name="tag" className={`size-4 ${mode === 'offers' ? 'text-gold-light' : 'text-brand'}`} />
          <span>{c.deck.modeOffers}</span>
        </button>
      </div>

      {mode === 'deck' ? (
        <CommercialDeck
          locale={locale}
          origin={origin}
          initialAudience={resolvedAudience}
          prospectName={prospect?.companyName}
          prospectPhone={prospect?.phone}
          onOpenOffers={openOffersFromDeck}
          t={t}
        />
      ) : (
        <>
          {/* ── الخطوة 1: لمن تعرض توّا؟ ── */}
      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="num grid size-8 place-items-center rounded-xl bg-brand text-sm font-extrabold text-gold-light">1</span>
            <h2 className="display text-base font-extrabold text-ink sm:text-lg">{c.step1}</h2>
          </div>
          {tab !== 'ads' && hasMonthly && hasAnnual && (
            <div className="inline-flex rounded-xl border border-line bg-canvas p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setBilling('month')}
                aria-pressed={billing === 'month'}
                className={`min-h-9 rounded-lg px-3.5 transition ${billing === 'month' ? 'bg-brand text-white' : 'text-ink-soft hover:text-ink'}`}
              >
                {c.billingMonthly}
              </button>
              <button
                type="button"
                onClick={() => setBilling('year')}
                aria-pressed={billing === 'year'}
                className={`min-h-9 rounded-lg px-3.5 transition ${billing === 'year' ? 'bg-brand text-white' : 'text-ink-soft hover:text-ink'}`}
              >
                {c.billingAnnual}
                {annualRate > 0 && <span className="num ms-1.5 rounded-full bg-gold-light px-1.5 py-0.5 text-[10px] font-extrabold text-brand-deep">-{formatPercent(annualRate)}</span>}
              </button>
            </div>
          )}
        </div>

        <div id="pitch-tabs" className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {tabs.map((x) => {
            const on = tab === x.key
            return (
              <button
                key={x.key}
                type="button"
                onClick={() => {
                  setTab(x.key)
                  setPickedKey('')
                }}
                aria-pressed={on}
                className={`flex min-h-14 items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-start text-sm font-bold transition ${
                  on ? 'border-brand bg-brand text-white shadow-sm' : 'border-line bg-canvas text-ink hover:border-brand hover:bg-surface'
                }`}
              >
                <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${on ? 'bg-gold-light text-brand-deep' : 'bg-surface text-brand'}`}>
                  <Icon name={x.icon} className="size-5" />
                </span>
                <span className="min-w-0 leading-5">{x.label}</span>
              </button>
            )
          })}
        </div>

        {tab !== 'ads' && launchOpen(offer) && (
          <p className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-gold-light bg-gold-soft px-3.5 py-2 text-xs font-semibold text-ink">
            <Icon name="star" className="size-4 shrink-0 text-gold" />
            <span>
              <strong>{p.launchTitle}:</strong> {p.launchRate} <span className="num font-extrabold">{formatQuantity(offer.rate)} %</span> ({formatQuantity(offer.months)} {p.launchMonths}) · {p.launchLeft}:{' '}
              <span className="num font-extrabold">{formatQuantity(launchLeft(offer))}</span>
            </span>
          </p>
        )}
        {/* «جرّب 3 شهور ببلاش» (Saif 14/12/2026): تعوّض شهور الترحيب — العون يقولها للمزوّد قبل السوم */}
        {tab === 'catalogue' && trial && (
          <p id="pitch-trial" className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-ok/30 bg-ok-soft px-3.5 py-2 text-xs font-semibold text-ink">
            <Icon name="check" className="size-4 shrink-0 text-ok" />
            <span>
              <strong>{packOfferText(locale).trialTitle(trial.months)}:</strong> {packOfferText(locale).trialLimits(trial.photos, trial.articles)} · {packOfferText(locale).trialShort}
            </span>
          </p>
        )}
      </section>

      {/* ── الخطوة 2: بطاقات الباكات أو مساحات الإشهار والبانيير ── */}
      <section className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="num grid size-8 place-items-center rounded-xl bg-brand text-sm font-extrabold text-gold-light">2</span>
            <h2 className="display text-base font-extrabold text-ink sm:text-lg">{c.step2}</h2>
          </div>
          <Link href={tab === 'ads' ? `/${locale}/publicite` : publicLinkFor(tab)} target="_blank" rel="opener" className="inline-flex items-center gap-1.5 text-xs font-bold text-brand underline underline-offset-4">
            {c.toPublicPacks}
            <Icon name="external" className="size-3.5" />
          </Link>
        </div>

        {tab === 'ads' ? (
          adSpaces.length === 0 ? (
            <p className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted">{c.adsEmpty}</p>
          ) : (
            <>
              <p className="text-sm text-ink-soft">{c.adsIntro}</p>
              <ul id="pitch-ads" className={`grid gap-4 ${adSpaces.length > 1 ? 'lg:grid-cols-2' : 'max-w-3xl'}`}>
                {adSpaces.map((space) => {
                  const key = `ad:${space.code}`
                  const active = selectedOffer?.kind === 'ad' && selectedOffer.code === space.code
                  const name = locale === 'fr' ? space.name_fr : space.name_ar
                  const summary = locale === 'fr' ? space.summary_fr : space.summary_ar
                  return (
                    <li
                      key={space.code}
                      className={`grid gap-4 rounded-2xl border bg-surface p-5 transition sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center ${
                        active ? 'border-brand ring-2 ring-brand/20' : 'border-line hover:border-brand/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <h3 className="display text-lg font-extrabold text-ink">{name}</h3>
                        <p className="mt-1 text-sm leading-6 text-ink-soft">{summary}</p>
                        <div className="mt-4 border-t border-line pt-3">
                          {space.monthly_price > 0 ? (
                            <>
                              <p className="flex flex-wrap items-baseline gap-1.5">
                                <span className="num display text-2xl font-extrabold text-brand">{formatMoney(space.monthly_price, locale)}</span>
                                <span className="text-xs font-semibold text-muted">
                                  {c.perMonth} · {c.htNote}
                                </span>
                              </p>
                              <AmountWords amount={space.monthly_price} locale={locale} />
                            </>
                          ) : (
                            <p className="font-bold text-ink">{c.askPrice}</p>
                          )}
                        </div>
                        <button type="button" onClick={() => choose(key)} className={`${active ? btnGold : btnPrimary} mt-4 min-h-11 w-full sm:w-auto`}>
                          {active ? c.pickedOffer : c.pickOffer}
                        </button>
                      </div>
                      <AdPlacement code={space.code} />
                    </li>
                  )
                })}
              </ul>
              <p className="rounded-xl border border-line bg-surface px-4 py-3 text-xs font-semibold text-ink-soft">{c.adsPackHint}</p>
            </>
          )
        ) : audiencePacks.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted">{c.packsEmpty}</p>
        ) : (
          <ul id="pitch-packs" className={`grid gap-4 ${audiencePacks.length === 2 ? 'md:grid-cols-2' : audiencePacks.length >= 4 ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-3'}`}>
            {audiencePacks.map((pack) => {
              const key = `pack:${pack.code}`
              const active = selectedOffer?.kind === 'pack' && selectedOffer.code === pack.code
              const pr = priceOfPack(pack)
              const name = locale === 'fr' ? pack.name_fr : pack.name_ar
              const benefits = packBenefitsList(pack, tab, t, locale)
              const dark = pack.featured
              return (
                <li
                  key={pack.code}
                  className={`flex flex-col rounded-3xl border p-5 transition ${
                    dark
                      ? `bg-brand text-white ${active ? 'border-gold-light ring-2 ring-gold-light/60' : 'border-brand'}`
                      : `bg-surface text-ink ${active ? 'border-brand ring-2 ring-brand/20' : 'border-line hover:border-brand/50'}`
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className={`display text-xl font-extrabold ${dark ? 'text-white' : 'text-ink'}`}>{name}</h3>
                    {pack.featured && <span className="rounded-full bg-gold-light px-2.5 py-0.5 text-[11px] font-extrabold text-brand-deep">{c.featuredTag}</span>}
                  </div>

                  <div className="mt-3 border-b pb-4" style={{ borderColor: dark ? 'rgba(255,255,255,0.14)' : 'var(--color-line)' }}>
                    {pr.free ? (
                      <p className={`display text-3xl font-extrabold ${dark ? 'text-gold-light' : 'text-ok'}`}>{c.free}</p>
                    ) : pr.onRequest ? (
                      <>
                        <p className={`display text-xl font-extrabold ${dark ? 'text-gold-light' : 'text-gold'}`}>{p.priceOnRequestTag}</p>
                        <p className={`mt-1 text-xs ${dark ? 'text-white/75' : 'text-muted'}`}>{p.priceOnRequestNote}</p>
                      </>
                    ) : (
                      <>
                        <p className="flex flex-wrap items-baseline gap-1.5">
                          <span className={`num display text-3xl font-extrabold ${dark ? 'text-gold-light' : 'text-ink'}`}>{formatMoney(pr.main, locale)}</span>
                          <span className={`text-xs font-semibold ${dark ? 'text-white/75' : 'text-muted'}`}>
                            {pr.label} · {c.htNote}
                          </span>
                        </p>
                        {pr.struck !== null && (
                          <p className={`mt-0.5 text-xs ${dark ? 'text-white/70' : 'text-muted'}`}>
                            {s.insteadOf} <span className="num line-through">{formatMoney(pr.struck, locale)}</span>
                          </p>
                        )}
                        <AmountWords amount={pr.main} locale={locale} className={dark ? 'text-white/75' : undefined} />
                      </>
                    )}
                  </div>

                  <ul className="mt-4 grid gap-2 text-sm">
                    {benefits.map((b) => (
                      <li key={b} className="flex items-start gap-2">
                        <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${dark ? 'bg-gold-light/20 text-gold-light' : 'bg-gold-soft text-gold'}`}>
                          <Icon name="check" className="size-3.5" />
                        </span>
                        <span className={dark ? 'text-white/90' : 'text-ink-soft'}>{b}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto pt-5">
                    <button type="button" onClick={() => choose(key)} className={`${dark || active ? btnGold : btnPrimary} min-h-12 w-full text-sm`}>
                      {active ? c.pickedOffer : c.pickOffer}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* ── الخطوة 3: ابعث العرض وكمّل المتابعة («حاجة تعدّي لحاجة») ── */}
      {selectedOffer && (
        <section ref={sendRef} id="pitch-send" className="rounded-3xl border border-line bg-surface p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="num grid size-8 place-items-center rounded-xl bg-gold-light text-sm font-extrabold text-brand-deep">3</span>
              <div>
                <h2 className="display text-base font-extrabold text-ink sm:text-lg">{c.step3}</h2>
                <p className="text-xs font-semibold text-muted">
                  {selectedOffer.name} · <span className="num text-ink">{selectedOffer.priceText}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-12">
            <div className="grid gap-3 lg:col-span-5">
              <label className="grid gap-1 text-xs font-bold text-ink-soft">
                {c.recipientName}
                <input value={company} onChange={(e) => setCompany(e.target.value)} className="ui-input" />
              </label>
              <label className="grid gap-1 text-xs font-bold text-ink-soft">
                {c.recipientPhone}
                <input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" dir="ltr" inputMode="tel" className={`${inputCls} num`} />
              </label>
            </div>

            <div className="grid gap-2 lg:col-span-7">
              <span className="text-xs font-bold text-ink-soft">{c.messageLabel}</span>
              <pre className="max-h-48 overflow-y-auto rounded-2xl border border-line bg-canvas p-3.5 font-sans text-xs leading-6 whitespace-pre-wrap text-ink">{pitchMessage}</pre>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-line pt-4">
            <a id="pitch-wa" href={waHref} target="_blank" rel="noopener noreferrer" className={`${btnGold} min-h-12 gap-2 px-6 text-sm`}>
              <Icon name="chat" className="size-4" />
              {c.sendWhatsapp}
            </a>
            <button id="pitch-copy" type="button" onClick={copyNow} className={`${btnPrimary} min-h-12 gap-2 px-5 text-sm`}>
              <Icon name="check" className="size-4" />
              {copied ? c.copiedOffer : c.copyOffer}
            </button>
            {prospect ? (
              <Link href={`/${locale}/admin/prospection/${encodeURIComponent(prospect.ref)}`} className={`${btnGhost} min-h-12 text-sm`}>
                {c.backToCard}
              </Link>
            ) : (
              <>
                <Link href={`/${locale}/admin/prospection`} className={`${btnGhost} min-h-12 text-sm`}>
                  {c.toProspects}
                </Link>
                <Link href={`/${locale}/admin/abonnements`} className={`${btnGhost} min-h-12 text-sm`}>
                  {c.toSubs}
                </Link>
              </>
            )}
          </div>
        </section>
      )}
        </>
      )}
    </div>
  )
}
