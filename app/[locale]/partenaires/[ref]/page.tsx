import Link from 'next/link'
import { notFound } from 'next/navigation'
import PublicHeader from '@/components/PublicHeader'
import { Field, Flash, Pill, btnGhost, btnPrimary, inputCls } from '@/components/ui'
import { sendPartnerLeadAction } from '@/lib/actions/partners'
import { getSession } from '@/lib/auth'
import { getCatalogue } from '@/lib/choice-queries'
import { articleSlug } from '@/lib/choices'
import { displayPhone } from '@/lib/citizens'
import { formatMoney, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getVisiblePartner } from '@/lib/partner-queries'
import { partnerSlug, refFromSlug } from '@/lib/partners'
import { getGovernorates } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string; ref: string }> }) {
  const { locale, ref } = await params
  const partner = refFromSlug(ref) ? await getVisiblePartner(refFromSlug(ref) as string) : null
  return { title: partner?.company_name ?? getDict(toLocale(locale)).partners.title }
}

/**
 * صفحة شريك — ما يراه الحريف عنه: مهنته، تعريفه، صور من أعماله، وكيف يتّصل به.
 * شريكٌ بلا باك جارٍ = صفحة غير موجودة: لا نقول إنّه كان هنا.
 * الهاتف يظهر إن كان في باكه؛ وإلّا الحريف يترك رقمه والشريك يتّصل.
 */
export default async function PartnerPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ref: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, ref: slug } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const ref = refFromSlug(slug)
  if (!ref) notFound()

  const [session, partner, governorates] = await Promise.all([getSession(), getVisiblePartner(ref), getGovernorates()])
  if (!partner) notFound()
  const zone = nameOf(locale, governorates.find((g) => g.code === partner.governorate_code))
  const articles = (await getCatalogue({ supplierId: partner.supplier_id })).slice(0, partner.max_articles)

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path={`/partenaires/${partnerSlug(partner.ref)}`} />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <Link href={`/${locale}/partenaires`} className="text-sm font-semibold text-brand underline-offset-4 hover:underline">
          {locale === 'ar' ? '→' : '←'} {p.title}
        </Link>

        <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="blue">{p.trades[partner.trade]}</Pill>
              {partner.featured && <Pill tone="gold">{p.featured}</Pill>}
            </div>
            <h1 className="display mt-2 text-2xl font-extrabold text-brand sm:text-3xl">{partner.company_name}</h1>
            {zone && <p className="mt-1 text-sm text-muted">{zone}</p>}
            {partner.presentation && <p className="mt-4 text-sm leading-7 whitespace-pre-line text-ink-soft">{partner.presentation}</p>}

            <h2 className="display mt-8 text-lg font-bold text-brand">{p.works}</h2>
            {partner.media.length === 0 ? (
              <p className="mt-2 text-sm text-muted">{p.noWorks}</p>
            ) : (
              <ul id="partner-photos" className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {partner.media.map((m) => (
                  <li key={m.id} className="overflow-hidden rounded-xl border border-line bg-surface">
                    {/* eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور */}
                    <img src={`/api/files/partner/${m.id}`} alt={m.caption ?? partner.company_name} loading="lazy" className="aspect-square w-full object-cover" />
                    {m.caption && <p className="px-2 py-1.5 text-xs text-ink-soft">{m.caption}</p>}
                  </li>
                ))}
              </ul>
            )}

            {articles.length > 0 && (
              <>
                <h2 className="display mt-8 text-lg font-bold text-brand">{t.choices.partnerArticles}</h2>
                <ul id="partner-articles" className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {articles.map((a) => (
                    <li key={a.article_id} className="overflow-hidden rounded-xl border border-line bg-surface">
                      <Link href={`/${locale}/choix/${articleSlug(a.ref)}`} className="block">
                        <span className="block aspect-square bg-surface-2">
                          {a.cover && (
                            // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                            <img src={`/api/files/partner/${a.cover}`} alt={a.name} loading="lazy" className="h-full w-full object-cover" />
                          )}
                        </span>
                        <span className="block px-2 pt-1.5 text-sm font-semibold text-ink">{a.name}</span>
                        <span className="block px-2 pb-2 text-sm">
                          <span className="num font-bold text-gold">{formatMoney(a.price, locale)}</span> <span className="text-xs text-muted">{t.choices.unit[a.quantity_mode]}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <aside id="contact" className="scroll-mt-4 rounded-2xl border border-line bg-surface p-5">
            <h2 className="display text-lg font-bold text-brand">{p.contactTitle}</h2>
            <p className="mt-1 mb-4 text-xs leading-6 text-muted">{p.contactLede}</p>
            <Flash ok={sp.ok} err={sp.err} t={t} />
            {partner.phone && (
              <p className="mb-3 text-sm">
                {p.phone}:{' '}
                <a href={`tel:+216${partner.phone}`} className="num font-bold text-brand">
                  {ltr(displayPhone(partner.phone))}
                </a>
              </p>
            )}
            {partner.website && (
              <p className="mb-3 text-sm">
                {p.website}:{' '}
                <a href={partner.website} rel="noopener noreferrer nofollow" target="_blank" dir="ltr" className="font-semibold break-all text-brand underline underline-offset-4">
                  {partner.website.replace(/^https?:\/\//, '')}
                </a>
              </p>
            )}
            <form action={sendPartnerLeadAction} className="grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="partner" value={partnerSlug(partner.ref)} />
              {/* خانة لا يراها الإنسان: من ملأها روبوت */}
              <div aria-hidden="true" className="hidden">
                <label>
                  Company URL
                  <input name="company_url" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
              <Field label={t.citizens.fullName}>
                <input id="lead-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={session?.kind === 'citizen' ? session.fullName : ''} className={inputCls} />
              </Field>
              <Field label={t.citizens.phone} hint={t.citizens.phoneHint}>
                <input id="lead-phone" name="phone" type="tel" dir="ltr" required inputMode="numeric" autoComplete="tel" className={inputCls} />
              </Field>
              <Field label={p.message} optional={t.common.optional}>
                <textarea id="lead-message" name="message" rows={3} maxLength={600} className={inputCls} />
              </Field>
              <button type="submit" className={btnPrimary}>
                {p.send}
              </button>
            </form>
            <div className="mt-4 border-t border-line pt-3">
              <Link href={`/${locale}/simulateur`} className={btnGhost}>
                {t.site.heroCta}
              </Link>
            </div>
          </aside>
        </div>
      </main>
    </div>
  )
}
