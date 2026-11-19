import Link from 'next/link'
import PackBenefits from '@/components/PackBenefits'
import PublicHeader from '@/components/PublicHeader'
import { btnGhost, btnGold, btnPrimary } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { formatMoney, formatPercent, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getLaunchOffer, getPackSettings, getPacks } from '@/lib/partner-queries'
import { PACK_AUDIENCES, isTrade, launchLeft, launchOpen, packAudience, packFitsAudience, type PackAudience, type Trade } from '@/lib/partners'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.packsTitle }
}

/** المهنة التي تمثّل كلّ جمهور في العنوان وفي نموذج التسجيل */
const TRADE_OF: Record<PackAudience, Trade | null> = { catalogue: null, architect: 'architecte', interior: 'architecteinterieur', bank: 'banque' }
const COLUMNS: Record<number, string> = { 1: '', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-2 xl:grid-cols-4' }

/**
 * باكات الشركاء — ما تبيعه المنصّة لمن عنده منتَج أو خدمة.
 *
 * «نزيدو نجتهدو أكثر في لي باك باش ما نضيّعو حدّ» (صاحب المشروع، 19/11/2026): الزائر يختار
 * مهنته فيقرأ الباك بلغته — المعماري تصاميمه واستشاراته، البنك طلبات التمويل، المزوّد قطعه.
 *
 * الأثمان والحدود من الإدارة (/admin/packs). عرض الانطلاق، المستوى المجّاني وتخفيض الاشتراك
 * السنوي لا يُعلَن أيٌّ منها إلّا إذا شُغّل أو كُتبت شروطه هناك: لا وعد تجاري مكتوب في البرنامج.
 * والاشتراك لا يُدفع هنا: يُطلب من فضاء الشريك، ويُفوتَر باليد.
 */
export default async function PacksPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ metier?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const [session, allPacks, offer, settings] = await Promise.all([getSession(), getPacks(), getLaunchOffer(), getPackSettings()])

  const audience = packAudience(sp.metier && isTrade(sp.metier) ? sp.metier : null)
  const packs = allPacks.filter((x) => packFitsAudience(x, audience))
  const trade = TRADE_OF[audience]
  const signup = `/${locale}/fournisseur/inscription${trade ? `?metier=${trade}` : ''}`
  const cta = session?.kind === 'supplier' ? { href: `/${locale}/fournisseur/abonnement`, label: p.mySubscription } : { href: signup, label: p.signup }

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/packs" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{p.packsTitle}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{p.packsLede}</p>

        <nav id="pack-audience" aria-label={p.audienceLabel} className="mt-5">
          <p className="text-xs font-semibold text-muted">{p.audienceLabel}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PACK_AUDIENCES.map((a) => {
              const href = `/${locale}/packs${TRADE_OF[a] ? `?metier=${TRADE_OF[a]}` : ''}`
              return (
                <Link key={a} href={href} aria-current={a === audience ? 'true' : undefined} className={`${a === audience ? btnPrimary : btnGhost} min-h-11 px-5`}>
                  {p.audiences[a]}
                </Link>
              )
            })}
          </div>
        </nav>

        {launchOpen(offer) && (
          <section id="launch-offer" className="mt-5 rounded-2xl border border-gold bg-gold-soft p-4">
            <h2 className="display text-base font-bold text-brand-deep">{p.launchTitle}</h2>
            <p className="mt-1 text-sm text-ink">
              {p.launchRate} <span className="num font-bold">{ltr(`${formatQuantity(offer.rate)} %`)}</span> {p.launchMonths} <span className="num font-bold">{formatQuantity(offer.months)}</span>.{' '}
              {p.launchLeft}: <span className="num font-bold">{formatQuantity(launchLeft(offer))}</span>
            </p>
          </section>
        )}
        {settings.annual_discount_rate > 0 && (
          <p id="annual-offer" className="mt-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink">
            {p.annualOffer} <span className="num font-bold text-gold">{formatPercent(settings.annual_discount_rate)}</span>
          </p>
        )}

        <ul id="packs" className={`mt-6 grid gap-4 ${COLUMNS[packs.length] ?? 'md:grid-cols-3'}`}>
          {packs.map((pack) => (
            <li key={pack.code} className={`flex flex-col rounded-2xl border bg-surface p-5 ${pack.featured ? 'border-gold' : 'border-line'}`}>
              <h2 className="display text-xl font-extrabold text-brand">{nameOf(locale, pack)}</h2>
              {pack.is_free ? (
                <>
                  <p className="mt-2">
                    <span className="display text-3xl font-extrabold text-ok">{p.freeTag}</span>
                  </p>
                  <p className="text-xs text-muted">{p.freeNote}</p>
                </>
              ) : (
                <>
                  <p className="mt-2">
                    <span className="num display text-3xl font-extrabold text-gold">{formatMoney(pack.monthly_price, locale)}</span>
                    <span className="ms-2 text-sm text-muted">{p.perMonth}</span>
                  </p>
                  <p className="text-xs text-muted">{t.sim.taxHt}</p>
                </>
              )}
              {pack.trades && (
                <p className="mt-2 text-xs font-semibold text-brand">
                  {p.onlyFor} {pack.trades.map((x) => (isTrade(x) ? p.trades[x] : x)).join(' · ')}
                </p>
              )}
              <div className="mt-4">
                <PackBenefits pack={pack} audience={audience} t={t} />
              </div>
              <div className="mt-auto pt-5">
                <Link href={cta.href} className={pack.featured ? btnGold : btnPrimary}>
                  {cta.label}
                </Link>
              </div>
            </li>
          ))}
        </ul>

        {/* «في ليزوفر ما فمّاش مهني»: من يبحث عن عمل لا يشري باكاً — يبعث طلبه للإدارة */}
        <p id="packs-pros" className="mt-6 rounded-xl border border-dashed border-line-strong bg-surface px-4 py-3 text-sm text-ink-soft">
          {t.pros.packsNote}{' '}
          <Link href={`/${locale}/professionnels`} className="font-semibold text-brand underline underline-offset-4">
            {t.pros.cta}
          </Link>
        </p>

        <section className="mt-8 rounded-2xl border border-line bg-surface p-5">
          <h2 className="display text-lg font-bold text-brand">{p.howTitle}</h2>
          <p className="mt-1 max-w-3xl text-sm leading-7 text-ink-soft">{p.howBody}</p>
          <div className="mt-3">
            <Link href={`/${locale}/partenaires`} className={btnGhost}>
              {p.title}
            </Link>
          </div>
        </section>
      </main>
    </div>
  )
}
