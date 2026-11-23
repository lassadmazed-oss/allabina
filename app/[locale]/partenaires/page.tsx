import Link from 'next/link'
import CatalogueFilters, { type FilterItem } from '@/components/CatalogueFilters'
import Icon from '@/components/Icon'
import PartnerLogo from '@/components/PartnerLogo'
import PublicHeader from '@/components/PublicHeader'
import { Empty, Pill, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { PAGE_SIZE, TRADE_ICONS, listHref, matchesSearch, toPage } from '@/lib/catalogue'
import { getPartnerMeta } from '@/lib/choice-queries'
import { formatNumber } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getDirectory } from '@/lib/partner-queries'
import { TRADES, isTrade, leadKindOf, partnerSlug } from '@/lib/partners'
import { getGovernorates } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.title }
}

const chip = 'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold transition'

/**
 * دليل الشركاء — المرحلة 1 من وجهة صاحب المشروع (18/11/2026).
 *
 * «اللي ياخذ عندنا باك عندو اكسيسيبيليتي»: لا يظهر هنا إلّا من كان حسابه مفعَّلاً وله
 * باك جارٍ (النظرة partner_directory). المميَّز أوّلاً.
 *
 * العرض الجديد (المرحلة 5 من خطّة 21/11/2026 — أفكار elbatima.tn بألوان اللَّبنة): نفس عمود الكاتالوج (بحث،
 * ولاية، المهن بإيكوناتها وأعدادها)، فوق القائمة العدد والترشيح اللي يتنحّى بنقرة، وبطاقة فيها «موثّق»،
 * المهنة، الولاية، سطرين وصف، و«شوف». الشركات الحقيقية ما تبانش هنا قبل ما تمضي: الدليل من النظرة وحدها.
 */
export default async function PartnersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ metier?: string; zone?: string; q?: string; p?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const k = t.cat
  const [session, everyone, governorates] = await Promise.all([getSession(), getDirectory({}), getGovernorates()])
  const meta = await getPartnerMeta(everyone.map((x) => x.supplier_id))
  const trade = sp.metier && isTrade(sp.metier) ? sp.metier : ''
  const zone = governorates.some((g) => g.code === sp.zone) ? (sp.zone as string) : ''
  const q = (sp.q ?? '').trim().slice(0, 60)
  const page = toPage(sp.p)

  // الولاية والبحث أوّلاً: أعداد المهن في العمود تتبعهم
  const base = everyone.filter((x) => (!zone || x.governorate_code === zone) && (!q || matchesSearch([x.company_name, x.presentation, p.trades[x.trade]], q)))
  const list = trade ? base.filter((x) => x.trade === trade) : base
  const shown = list.slice(0, page * PAGE_SIZE)

  const path = `/${locale}/partenaires`
  const state: Record<string, string> = { metier: trade, zone, q }
  const zoneName = (code: string | null | undefined): string => {
    const g = code ? governorates.find((x) => x.code === code) : undefined
    return g ? nameOf(locale, g) : ''
  }
  const present = new Set(everyone.map((x) => x.governorate_code))
  const zones = governorates.filter((g) => g.code === zone || present.has(g.code)).map((g) => ({ code: g.code, label: nameOf(locale, g) }))
  // المهن اللي فيها شريك (والمختارة ولو فرغت): قائمة بلا أصفار
  const items: FilterItem[] = TRADES.map((x) => ({ code: x, label: p.trades[x], icon: TRADE_ICONS[x] ?? 'box', count: base.filter((b) => b.trade === x).length })).filter((x) => x.count > 0 || x.code === trade)
  const filterWords = { searchLabel: k.searchLabel, searchPlaceholder: k.searchPartners, zone: k.zone, anyZone: k.anyZone, apply: k.apply, itemsTitle: k.trades, all: k.all }
  const active: { key: string; label: string }[] = [...(trade ? [{ key: 'metier', label: p.trades[trade] }] : []), ...(zone ? [{ key: 'zone', label: zoneName(zone) }] : []), ...(q ? [{ key: 'q', label: `«${q}»` }] : [])]
  const filters = (idPrefix: string) => <CatalogueFilters path={path} state={state} itemParam="metier" items={items} total={base.length} zones={zones} idPrefix={idPrefix} w={filterWords} />

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/partenaires" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{p.title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">{p.lede}</p>

        <div className="mt-5 grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start">
          <aside id="directory-filters" className="hidden rounded-2xl border border-line bg-surface p-3.5 lg:sticky lg:top-20 lg:block">
            {filters('f')}
          </aside>
          <details id="directory-filters-mobile" className="rounded-2xl border border-line bg-surface lg:hidden">
            <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-bold text-brand">
              <Icon name="grid" className="size-5" />
              {k.filters}
              {active.length > 0 && <span className="num ms-auto rounded-full bg-brand px-2 text-xs font-bold text-white">{formatNumber(active.length)}</span>}
            </summary>
            <div className="border-t border-line p-3.5">{filters('m')}</div>
          </details>

          <div className="min-w-0">
            <div id="directory-head" className="grid gap-2.5">
              <p className="text-sm text-ink">
                <span className="num display text-lg font-extrabold text-brand">{formatNumber(list.length)}</span> {k.partners}
              </p>
              {active.length > 0 && (
                <ul id="active-filters" className="flex flex-wrap items-center gap-1.5">
                  {active.map((f) => (
                    <li key={f.key}>
                      <Link href={listHref(path, state, { [f.key]: '' })} title={k.remove} className={`${chip} border-brand bg-brand text-white hover:bg-brand-deep`}>
                        <span className="min-w-0 break-words">{f.label}</span>
                        <Icon name="close" className="size-3.5" />
                      </Link>
                    </li>
                  ))}
                  {active.length > 1 && (
                    <li>
                      <Link href={path} className="text-xs font-semibold text-brand underline underline-offset-4">
                        {k.clear}
                      </Link>
                    </li>
                  )}
                </ul>
              )}
            </div>

            {list.length === 0 ? (
              <div className="mt-6">
                <Empty>{everyone.length === 0 ? p.empty : k.none}</Empty>
              </div>
            ) : (
              <ul id="partners" className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {shown.map((x, index) => {
                  const where = zoneName(x.governorate_code)
                  const href = `${path}/${partnerSlug(x.ref)}`
                  return (
                    <li key={x.supplier_id} id={page > 1 && index === (page - 1) * PAGE_SIZE ? 'suite' : undefined} className={`flex scroll-mt-24 flex-col overflow-hidden rounded-2xl border bg-surface ${x.featured ? 'border-gold' : 'border-line'}`}>
                      {/* بلا صورة أعمال: البطاقة تبدا بالشعار والاسم، لا بمربّع فارغ */}
                      {x.cover && (
                        <Link href={href} className="relative block aspect-[16/10] bg-surface-2">
                          {/* eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور */}
                          <img src={`/api/files/partner/${x.cover}`} alt={x.company_name} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                        </Link>
                      )}
                      <div className="flex flex-1 flex-col p-4">
                        <div className="flex items-start gap-3">
                          <PartnerLogo id={x.logo_media_id} name={x.company_name} />
                          <div className="min-w-0">
                            <h2 className="display text-base leading-6 font-bold break-words text-brand">
                              <Link href={href} className="underline-offset-4 hover:underline">
                                {x.company_name}
                              </Link>
                            </h2>
                            <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
                              <Pill tone="blue">{p.trades[x.trade]}</Pill>
                              {x.featured && <Pill tone="gold">{p.featured}</Pill>}
                              {meta.get(x.supplier_id)?.verified && (
                                <span title={k.verifiedHint} className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-2 py-0.5 font-bold text-ok">
                                  <Icon name="shield" className="size-3.5" />
                                  {k.verified}
                                </span>
                              )}
                              {where && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 font-semibold text-ink-soft">
                                  <Icon name="pin" className="size-3" />
                                  {where}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                        {x.presentation && <p className="mt-3 line-clamp-2 text-sm leading-6 text-ink-soft">{x.presentation}</p>}
                        <div className="mt-auto flex flex-wrap gap-2 pt-4">
                          <Link href={href} className={`${btnPrimary} ${btnSmall}`}>
                            {p.see}
                          </Link>
                          {leadKindOf(x.trade) === 'contact' && (
                            <Link href={`${href}#contact`} className={`${btnGhost} ${btnSmall}`}>
                              {k.quote}
                            </Link>
                          )}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}

            {list.length > shown.length && (
              <p id="directory-more" className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm text-muted">
                <span>
                  {k.shown} <span className="num font-semibold text-ink">{formatNumber(shown.length)}</span> {k.of} <span className="num font-semibold text-ink">{formatNumber(list.length)}</span>
                </span>
                <Link href={`${listHref(path, state, { p: String(page + 1) })}#suite`} className={btnPrimary}>
                  {k.more}
                </Link>
              </p>
            )}
          </div>
        </div>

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
