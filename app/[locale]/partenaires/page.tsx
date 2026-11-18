import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { Empty, Pill, btnGhost, btnGold, btnPrimary, inputCls } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getDirectory } from '@/lib/partner-queries'
import { TRADES, isTrade, partnerSlug } from '@/lib/partners'
import { getGovernorates } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.title }
}

const chip = 'rounded-full border px-3.5 py-1.5 text-sm font-semibold transition'

/**
 * دليل الشركاء — المرحلة 1 من وجهة صاحب المشروع (18/11/2026).
 *
 * «اللي ياخذ عندنا باك عندو اكسيسيبيليتي»: لا يظهر هنا إلّا من كان حسابه مفعَّلاً وله
 * باك جارٍ (النظرة partner_directory). المميَّز أوّلاً.
 */
export default async function PartnersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ metier?: string; zone?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const trade = sp.metier && isTrade(sp.metier) ? sp.metier : ''
  const [session, partners, governorates] = await Promise.all([getSession(), getDirectory({ trade, governorate: sp.zone }), getGovernorates()])
  const path = `/${locale}/partenaires`
  const zone = governorates.some((g) => g.code === sp.zone) ? (sp.zone as string) : ''
  const link = (m: string) => `${path}${m || zone ? '?' : ''}${m ? `metier=${m}` : ''}${m && zone ? '&' : ''}${zone ? `zone=${zone}` : ''}`

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/partenaires" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{p.title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{p.lede}</p>

        <nav className="mt-5 flex flex-wrap gap-2" aria-label={p.trade}>
          <Link href={link('')} className={`${chip} ${trade === '' ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}>
            {p.allTrades}
          </Link>
          {TRADES.map((x) => (
            <Link key={x} href={link(x)} className={`${chip} ${trade === x ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}>
              {p.trades[x]}
            </Link>
          ))}
        </nav>

        <form method="get" action={path} className="mt-3 flex flex-wrap items-center gap-2">
          {trade && <input type="hidden" name="metier" value={trade} />}
          <select name="zone" defaultValue={zone} aria-label={t.suppliers.governorate} className={`${inputCls} w-auto`}>
            <option value="">{p.anyZone}</option>
            {governorates.map((g) => (
              <option key={g.code} value={g.code}>
                {nameOf(locale, g)}
              </option>
            ))}
          </select>
          <button type="submit" className={btnGhost}>
            {t.common.filter}
          </button>
        </form>

        {partners.length === 0 ? (
          <div className="mt-6">
            <Empty>{p.empty}</Empty>
          </div>
        ) : (
          <ul id="partners" className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {partners.map((x) => (
              <li key={x.supplier_id} className={`flex flex-col overflow-hidden rounded-2xl border bg-surface ${x.featured ? 'border-gold' : 'border-line'}`}>
                <Link href={`${path}/${partnerSlug(x.ref)}`} className="block aspect-[16/10] bg-surface-2">
                  {x.cover && (
                    // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                    <img src={`/api/files/partner/${x.cover}`} alt={x.company_name} loading="lazy" className="h-full w-full object-cover" />
                  )}
                </Link>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill tone="blue">{p.trades[x.trade]}</Pill>
                    {x.featured && <Pill tone="gold">{p.featured}</Pill>}
                  </div>
                  <h2 className="display mt-2 text-lg font-bold text-brand">{x.company_name}</h2>
                  <p className="text-xs text-muted">{nameOf(locale, governorates.find((g) => g.code === x.governorate_code)) || ''}</p>
                  {x.presentation && <p className="mt-2 line-clamp-3 text-sm leading-6 text-ink-soft">{x.presentation}</p>}
                  <div className="mt-auto pt-4">
                    <Link href={`${path}/${partnerSlug(x.ref)}`} className={btnPrimary}>
                      {p.see}
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <section className="mt-10 rounded-2xl border border-gold-light bg-gold-soft p-5 sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div>
            <h2 className="display text-lg font-bold text-brand-deep">{p.becomeTitle}</h2>
            <p className="mt-1 text-sm text-ink-soft">{p.becomeBody}</p>
          </div>
          <Link href={`/${locale}/packs`} className={`${btnGold} mt-3 sm:mt-0`}>
            {p.becomeCta}
          </Link>
        </section>
      </main>
    </div>
  )
}
