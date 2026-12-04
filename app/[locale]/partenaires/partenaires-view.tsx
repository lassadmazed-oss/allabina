import Link from 'next/link'
import CatalogueFilters, { type FilterItem } from '@/components/CatalogueFilters'
import Icon from '@/components/Icon'
import PartnerLogo from '@/components/PartnerLogo'
import PublicHeader from '@/components/PublicHeader'
import { Empty, Pill, btnGold, btnPrimary } from '@/components/ui'
import type { Session } from '@/lib/auth'
import { PAGE_SIZE, TRADE_ICONS, listHref, matchesSearch, toPage } from '@/lib/catalogue'
import { formatNumber } from '@/lib/format'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { taglineOf, visibleTags } from '@/lib/partner-profile'
import { TRADES, isTrade, partnerSlug, tradeHasBranches } from '@/lib/partners'
import { publicBranchZones, publicDirectory, publicGovernorates, publicPartnerMeta } from '@/lib/public-cache'
import { partnerIn, tagsIn } from '@/lib/french-text'
import { fileImage } from '@/lib/file-image'

const chip = 'tap inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold transition'

export type PartnersQuery = { metier?: string; zone?: string; q?: string; p?: string }

/**
 * دليل الشركاء — المرحلة 1 من وجهة صاحب المشروع (18/11/2026).
 *
 * «اللي ياخذ عندنا باك عندو اكسيسيبيليتي»: لا يظهر هنا إلّا من كان حسابه مفعَّلاً وله
 * باك جارٍ (النظرة partner_directory). المميَّز أوّلاً.
 *
 * العرض الجديد (المرحلة 5 من خطّة 21/11/2026 — أفكار elbatima.tn بألوان اللَّبنة): نفس عمود الكاتالوج (بحث،
 * ولاية، المهن بإيكوناتها وأعدادها)، فوق القائمة العدد والترشيح اللي يتنحّى بنقرة، وبطاقة فيها «موثّق»،
 * المهنة، الولاية، سطرين وصف، و«شوف». الشركات الحقيقية ما تبانش هنا قبل ما تمضي: الدليل من النظرة وحدها.
 *
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): «/partenaires» بلا فرز تتحضّر مرّة وتتخبّى
 * (./page.tsx، الحساب في المتصفّح)؛ بالفرز (metier · zone · q · p) الـmiddleware يبعثها لـ«/partenaires/filtre» اللي تترسم في
 * كلّ طلب كيف قبل (./filtre/page.tsx، بالجلسة).
 */
export default async function PartnersView({ locale, sp, session }: { locale: Locale; sp: PartnersQuery; session?: Session | null }) {
  const t = getDict(locale)
  const p = t.partners
  const k = t.cat
  const [directory, governorates] = await Promise.all([publicDirectory(undefined, undefined, undefined), publicGovernorates()])
  // النصوص بالفرنسية (04/12/2026): الاسم والسطر بالفرنسية كي يكونو — والبحث يلقاهم زادة
  const everyone = directory.map((x) => ({ ...partnerIn(locale, x), tags: tagsIn(locale, x.tags) }))
  const [meta, branchZones] = await Promise.all([
    publicPartnerMeta(everyone.map((x) => x.supplier_id)),
    // الفروع (04/12/2026): الشركة تبان في ولاية مقرّها وفي ولاية كلّ فرع من فروعها
    publicBranchZones(everyone.filter((x) => tradeHasBranches(x.trade)).map((x) => x.supplier_id)),
  ])
  const zonesOf = (x: { supplier_id: string; governorate_code: string | null }): string[] => [
    ...(x.governorate_code ? [x.governorate_code] : []),
    ...(branchZones.get(x.supplier_id) ?? []),
  ]
  const trade = sp.metier && isTrade(sp.metier) ? sp.metier : ''
  const zone = governorates.some((g) => g.code === sp.zone) ? (sp.zone as string) : ''
  const q = (sp.q ?? '').trim().slice(0, 60)
  const page = toPage(sp.p)

  // الولاية والبحث أوّلاً: أعداد المهن في العمود تتبعهم
  const base = everyone.filter((x) => (!zone || zonesOf(x).includes(zone)) && (!q || matchesSearch([x.company_name, x.tagline, x.presentation, p.trades[x.trade], ...x.tags], q)))
  const list = trade ? base.filter((x) => x.trade === trade) : base
  const shown = list.slice(0, page * PAGE_SIZE)

  const path = `/${locale}/partenaires`
  const state: Record<string, string> = { metier: trade, zone, q }
  const zoneName = (code: string | null | undefined): string => {
    const g = code ? governorates.find((x) => x.code === code) : undefined
    return g ? nameOf(locale, g) : ''
  }
  const present = new Set(everyone.flatMap(zonesOf))
  const zones = governorates.filter((g) => g.code === zone || present.has(g.code)).map((g) => ({ code: g.code, label: nameOf(locale, g) }))
  // كلّ الأصناف، حتّى اللي ما فيهاش شريك بعد (24/11/2026، «اللي ما عندناش نزيدوهم، كلّ واحد لوحدو»): الأكثر
  // شركاء فوق، ثمّ بالحروف؛ «مزوّد» بلا صنف و«صنف آخر» ديما في الآخر
  const collator = new Intl.Collator(locale)
  const last = (code: string) => (code === 'autre' ? 2 : code === 'fournisseur' ? 1 : 0)
  const items: FilterItem[] = TRADES.map((x) => ({ code: x, label: p.trades[x], icon: TRADE_ICONS[x] ?? 'box', count: base.filter((b) => b.trade === x).length })).sort(
    (a, b) => last(a.code) - last(b.code) || b.count - a.count || collator.compare(a.label, b.label),
  )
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
                  // لقيناها بفرع في الولاية المختارة: نقولو «فرع في …»
                  const where = zone && x.governorate_code !== zone ? `${p.branchIn} ${zoneName(zone)}` : zoneName(x.governorate_code)
                  const href = `${path}/${partnerSlug(x.ref)}`
                  return (
                    <li key={x.supplier_id} id={page > 1 && index === (page - 1) * PAGE_SIZE ? 'suite' : undefined} className={`flex scroll-mt-24 flex-col rounded-2xl border bg-surface p-4 transition hover:border-brand ${x.featured ? 'border-gold' : 'border-line'}`}>
                      {/* صفحة الشركة (23/11/2026، على الصور اللي بعثها): صورة مربّعة بشارة «موثّق»، المهنة، الاسم، سطرها، كلماتها، والولاية */}
                      <div className="flex items-start gap-3">
                        <Link href={href} className="relative block shrink-0" aria-hidden="true" tabIndex={-1}>
                          {x.cover ? (
                            // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                            <img {...fileImage(`/api/files/partner/${x.cover}`, 'thumb')} alt="" loading="lazy" className="size-16 rounded-xl border border-line object-cover" />
                          ) : (
                            <PartnerLogo id={x.logo_media_id} name={x.company_name} size="lg" />
                          )}
                          {meta.get(x.supplier_id)?.verified && (
                            <span title={k.verifiedHint} className="absolute -bottom-1 grid size-5 place-items-center rounded-full border-2 border-surface bg-ok text-white ltr:-right-1 rtl:-left-1">
                              <Icon name="check" className="size-3" />
                            </span>
                          )}
                        </Link>
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-gold-soft px-1.5 py-0.5 text-[11px] font-bold text-gold">{p.trades[x.trade]}</span>
                            {x.featured && <Pill tone="gold">{p.featured}</Pill>}
                          </p>
                          <h2 className="display mt-1 text-base leading-6 font-bold break-words text-brand">
                            <Link href={href} className="tap inline-block underline-offset-4 hover:underline">
                              {x.company_name}
                            </Link>
                          </h2>
                        </div>
                      </div>
                      {taglineOf(x) && <p className="mt-3 line-clamp-2 text-sm leading-6 text-ink-soft">{taglineOf(x)}</p>}
                      {x.tags.length > 0 && (
                        <p className="mt-3 flex flex-wrap items-center gap-1.5">
                          {visibleTags(x.tags).shown.map((tag) => (
                            <span key={tag} className="rounded-md border border-line px-2 py-0.5 text-[11px] font-semibold text-ink-soft">
                              {tag}
                            </span>
                          ))}
                          {visibleTags(x.tags).more > 0 && <span className="num text-[11px] font-semibold text-muted">+{formatNumber(visibleTags(x.tags).more)}</span>}
                        </p>
                      )}
                      <div className="min-h-4 flex-1" aria-hidden="true" />
                      <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
                        <span className="inline-flex min-w-0 items-center gap-1 text-sm text-muted">
                          {where && (
                            <>
                              <Icon name="pin" className="size-4 shrink-0" />
                              <span className="truncate">{where}</span>
                            </>
                          )}
                        </span>
                        <Link href={href} className="tap inline-flex shrink-0 items-center gap-1 text-sm font-bold text-brand underline-offset-4 hover:underline">
                          {t.fiche.more}
                          <Icon name="chevron" className="size-4 rtl:-scale-x-100" />
                        </Link>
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
