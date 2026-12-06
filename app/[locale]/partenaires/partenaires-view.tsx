import Link from 'next/link'
import CatalogueFilters, { FilterSummary, type FilterItem } from '@/components/CatalogueFilters'
import FilterColumn from '@/components/FilterColumn'
import Icon from '@/components/Icon'
import PartnerLogo from '@/components/PartnerLogo'
import PartnersMap from '@/components/PartnersMap'
import PublicHeader from '@/components/PublicHeader'
import { Empty, btnGold, btnPrimary } from '@/components/ui'
import type { Session } from '@/lib/auth'
import { PAGE_SIZE, TRADE_ICONS, listHref, matchesSearch, toPage } from '@/lib/catalogue'
import { displayPhone } from '@/lib/citizens'
import { formatNumber } from '@/lib/format'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { taglineOf } from '@/lib/partner-profile'
import { TRADES, isTrade, partnerSlug, tradeHasBranches } from '@/lib/partners'
import { publicBranchZones, publicCatalogueCounts, publicDesignCounts, publicDirectory, publicGovernorates, publicPartnerMeta } from '@/lib/public-cache'
import { partnerIn, tagsIn } from '@/lib/french-text'
import { fileImage } from '@/lib/file-image'
import { PARTNER_GROUPS, groupOf, isPartnerGroup, perkIn, type MapPin } from '@/lib/shuraka'

const chip = 'tap inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold transition'

export type PartnersQuery = { metier?: string; zone?: string; q?: string; p?: string; groupe?: string; avantage?: string; vedette?: string }

/**
 * دليل الشركاء — «شركاء اللّبنة».
 *
 * «اللي ياخذ عندنا باك عندو اكسيسيبيليتي» (18/11/2026): لا يظهر هنا إلّا من كان حسابه مفعَّلاً وله باك جارٍ (النظرة
 * partner_directory). المميَّز أوّلاً.
 *
 * الواجهة من 05/12/2026 هي ملفّ صاحب المشروع (code_artifact.html) على معطياتنا: فوق العنوان أزرار المجموعات
 * الكبار؛ على الجنب البحث، الولاية، «امتياز» و«المميّزون»، والأصناف بأعدادها؛ فوق البطاقات العدد وطريقة العرض
 * (بطاقات + خريطة، بطاقات فقط، خريطة كبيرة — بلا جافاسكريبت، CSS برك)؛ الخريطة التفاعلية (components/PartnersMap.tsx)؛
 * والبطاقة: الشعار، الصنف، «مميّز»، الاسم، سطرين، عدد قطع الكاتالوج، الامتياز، العنوان، الولاية و«شوف الكتالوج».
 * الشركات العشرين المكتوبة في ملفّو ما تتنقلش: الشركات الحقيقية ما تبانش هنا قبل ما تمضي.
 *
 * صفحة عمومية مخبّية (04/12/2026): «/partenaires» بلا فرز تتحضّر مرّة وتتخبّى (./page.tsx)؛ بالفرز الـmiddleware
 * يبعثها لـ«/partenaires/filtre» اللي تترسم في كلّ طلب (./filtre/page.tsx، بالجلسة).
 */
export default async function PartnersView({ locale, sp, session }: { locale: Locale; sp: PartnersQuery; session?: Session | null }) {
  const t = getDict(locale)
  const p = t.partners
  const k = t.cat
  const s = t.shuraka
  const [directory, governorates] = await Promise.all([publicDirectory(undefined, undefined, undefined), publicGovernorates()])
  // النصوص بالفرنسية (04/12/2026): الاسم والسطر بالفرنسية كي يكونو — والبحث يلقاهم زادة
  const everyone = directory.map((x) => ({ ...partnerIn(locale, x), tags: tagsIn(locale, x.tags), perk: perkIn(locale, x) }))
  const ids = everyone.map((x) => x.supplier_id)
  const [meta, branchZones, articleCounts, designCounts] = await Promise.all([
    publicPartnerMeta(ids),
    // الفروع (04/12/2026): الشركة تبان في ولاية مقرّها وفي ولاية كلّ فرع من فروعها
    publicBranchZones(everyone.filter((x) => tradeHasBranches(x.trade)).map((x) => x.supplier_id)),
    publicCatalogueCounts(ids),
    publicDesignCounts(everyone.filter((x) => x.trade === 'architecte').map((x) => x.supplier_id)),
  ])
  const zonesOf = (x: { supplier_id: string; governorate_code: string | null }): string[] => [
    ...(x.governorate_code ? [x.governorate_code] : []),
    ...(branchZones.get(x.supplier_id) ?? []),
  ]

  const group = isPartnerGroup(sp.groupe) ? sp.groupe : ''
  // صنف من برّا المجموعة المختارة ما يتقراش (رابط قديم): المجموعة تغلب
  const trade = sp.metier && isTrade(sp.metier) && (!group || groupOf(sp.metier) === group) ? sp.metier : ''
  const zone = governorates.some((g) => g.code === sp.zone) ? (sp.zone as string) : ''
  const q = (sp.q ?? '').trim().slice(0, 60)
  const perkOnly = sp.avantage === '1'
  const featuredOnly = sp.vedette === '1'
  const page = toPage(sp.p)

  const zoneName = (code: string | null | undefined): string => {
    const g = code ? governorates.find((x) => x.code === code) : undefined
    return g ? nameOf(locale, g) : ''
  }

  // المجموعة، الولاية، البحث، الامتياز والمميّز أوّلاً: أعداد الأصناف في العمود تتبعهم
  const base = everyone.filter(
    (x) =>
      (!group || groupOf(x.trade) === group) &&
      (!zone || zonesOf(x).includes(zone)) &&
      (!perkOnly || !!x.perk.label) &&
      (!featuredOnly || x.featured) &&
      (!q || matchesSearch([x.company_name, x.tagline, x.presentation, p.trades[x.trade], x.address, x.perk.label, ...x.tags], q)),
  )
  const list = trade ? base.filter((x) => x.trade === trade) : base
  const shown = list.slice(0, page * PAGE_SIZE)

  const path = `/${locale}/partenaires`
  const state: Record<string, string> = { groupe: group, metier: trade, zone, q, avantage: perkOnly ? '1' : '', vedette: featuredOnly ? '1' : '' }
  const present = new Set(everyone.flatMap(zonesOf))
  const zones = governorates.filter((g) => g.code === zone || present.has(g.code)).map((g) => ({ code: g.code, label: nameOf(locale, g) }))
  // كلّ الأصناف (24/11/2026)، والمجموعة كي تكون مختارة تقصّ القائمة: الأكثر شركاء فوق، ثمّ بالحروف؛ «مزوّد» و«صنف آخر» في الآخر
  const collator = new Intl.Collator(locale)
  const last = (code: string) => (code === 'autre' ? 2 : code === 'fournisseur' ? 1 : 0)
  const items: FilterItem[] = TRADES.filter((x) => !group || groupOf(x) === group)
    .map((x) => ({ code: x, label: p.trades[x], icon: TRADE_ICONS[x] ?? 'box', count: base.filter((b) => b.trade === x).length }))
    .sort((a, b) => last(a.code) - last(b.code) || b.count - a.count || collator.compare(a.label, b.label))
  const filterWords = { searchLabel: k.searchLabel, searchPlaceholder: k.searchPartners, zone: k.zone, anyZone: k.anyZone, apply: k.apply, itemsTitle: k.trades, all: k.all }
  const active: { key: string; label: string }[] = [
    ...(group ? [{ key: 'groupe', label: s.groups[group] }] : []),
    ...(trade ? [{ key: 'metier', label: p.trades[trade] }] : []),
    ...(zone ? [{ key: 'zone', label: zoneName(zone) }] : []),
    ...(perkOnly ? [{ key: 'avantage', label: s.perkOnly }] : []),
    ...(featuredOnly ? [{ key: 'vedette', label: s.featuredOnly }] : []),
    ...(q ? [{ key: 'q', label: `«${q}»` }] : []),
  ]

  // الدبابيس: كلّ اللي في الترشيح وعندو بلاصة (موش الصفحة المعروضة برك)
  const pins: MapPin[] = list
    .filter((x) => x.lat !== null && x.lng !== null)
    .map((x) => ({
      slug: partnerSlug(x.ref),
      name: x.company_name,
      trade: p.trades[x.trade],
      icon: TRADE_ICONS[x.trade] ?? 'store',
      lat: x.lat as number,
      lng: x.lng as number,
      place: zoneName(x.governorate_code),
      address: x.address,
      phone: x.phone ? displayPhone(x.phone) : null,
      href: `${path}/${partnerSlug(x.ref)}`,
    }))

  const groupPill = (on: boolean) => `shuraka-pill ${on ? 'is-on' : ''}`

  /**
   * ما نوعدوش بحاجة ما فمّاش (أوديت 06/12/2026): زرّ «البنوك» وحتّى بنك ما فمّا كان يعطي صفحة فارغة، و«بلايصهم على
   * الخريطة» وحتّى شريك ما حطّ بلاصتو كانت تعطي خريطة فارغة. المجموعة والخريطة يبانو وحدهم كي يجي أوّل واحد.
   */
  const anyPin = everyone.some((x) => x.lat !== null && x.lng !== null)
  const hasBanks = everyone.some((x) => x.trade === 'banque')
  const groupsShown = PARTNER_GROUPS.filter((g) => g === group || everyone.some((x) => groupOf(x.trade) === g))
  const lede = hasBanks ? (anyPin ? s.lede : s.ledeNoMap) : anyPin ? s.ledeNoBanks : s.ledeNoBanksNoMap
  // فرز ما لقى شيء ← «حتّى شريك يوافق الفرز»؛ مجموعة فارغة (رابط قديم) ولّا دليل فارغ ← «مازال ما فمّاش شركاء»
  const filtered = !!(trade || zone || q || perkOnly || featuredOnly)

  return (
    <div className="shuraka-bg min-h-dvh">
      <PublicHeader locale={locale} t={t} session={session} path="/partenaires" />

      <main className="mx-auto max-w-[86rem] px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-7 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <span className="mb-2.5 block h-1 w-9 rounded-full bg-gold-light" aria-hidden="true" />
            <h1 className="display text-3xl font-extrabold tracking-tight text-brand sm:text-4xl">{p.title}</h1>
            <p className="mt-1.5 max-w-2xl text-sm text-muted sm:text-base">{lede}</p>
          </div>
          {/* المجموعات الكبار (ملفّو): «هندسة مدنية وقيس أراضي» ما عندهاش صنف عندنا بعد */}
          <nav aria-label={s.groupsLabel} id="partner-groups" className="flex flex-wrap items-center gap-2">
            <Link href={listHref(path, state, { groupe: '', metier: '' })} aria-current={group === '' ? 'true' : undefined} className={groupPill(group === '')}>
              {s.groups.all}
            </Link>
            {groupsShown.map((g) => (
              <Link key={g} href={listHref(path, state, { groupe: g, metier: '' })} aria-current={group === g ? 'true' : undefined} className={groupPill(group === g)}>
                {s.groups[g]}
              </Link>
            ))}
          </nav>
        </div>

        <div className="shuraka-dir grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
          {/* العمود مرّة وحدة: في الحاسوب على الجنب، في الهاتف تحت الزرّ (components/FilterColumn.tsx، السرعة 11) */}
          <FilterColumn id="directory-filters" summary={<FilterSummary label={k.filters} active={active.length} />}>
            <CatalogueFilters
              path={path}
              state={state}
              itemParam="metier"
              items={items}
              total={base.length}
              zones={zones}
              idPrefix="f"
              w={filterWords}
              own={['avantage', 'vedette']}
              reset={active.length > 0 ? { href: path, label: s.reset } : undefined}
              extra={
                <div className="grid gap-2 pt-1">
                  <label className="flex cursor-pointer items-center gap-2.5 text-xs font-bold text-ink select-none">
                    <input id="f-avantage" type="checkbox" name="avantage" value="1" defaultChecked={perkOnly} className="size-4 rounded" />
                    {s.perkOnly}
                  </label>
                  <label className="flex cursor-pointer items-center gap-2.5 text-xs font-bold text-ink select-none">
                    <input id="f-vedette" type="checkbox" name="vedette" value="1" defaultChecked={featuredOnly} className="size-4 rounded" />
                    {s.featuredOnly}
                  </label>
                </div>
              }
            />
          </FilterColumn>

          <div className="grid min-w-0 gap-5">
            {/* العدد وطريقة العرض: ثلاثة أزرار راديو، والـCSS يخبّي (app/globals.css «.shuraka-dir:has(…)») */}
            <div id="directory-head" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface/80 px-4 py-3">
              <p className="text-sm text-ink">
                <span className="num display text-lg font-extrabold text-brand">{formatNumber(list.length)}</span> {k.partners} <span className="hidden text-xs text-muted sm:inline">{anyPin ? s.summary : s.summaryNoMap}</span>
              </p>
              {anyPin && (
              <fieldset className="shuraka-layout">
                <legend className="sr-only">{s.layout.label}</legend>
                {(['split', 'grid', 'map'] as const).map((mode) => (
                  <label key={mode}>
                    <input type="radio" name="shuraka-layout" value={mode} defaultChecked={mode === 'split'} className="sr-only" />
                    <Icon name={mode === 'split' ? 'pin' : mode === 'grid' ? 'grid' : 'route'} className="size-4" />
                    <span>{s.layout[mode]}</span>
                  </label>
                ))}
              </fieldset>
              )}
            </div>

            {active.length > 0 && (
              <ul id="active-filters" className="-mt-2 flex flex-wrap items-center gap-1.5">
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

            {anyPin && (
            <section id="partners-map" aria-label={s.map.title} className="shuraka-map-panel rounded-3xl border border-line-strong bg-surface p-2.5">
              <p className="flex flex-wrap items-center gap-2 px-2 pt-1 pb-2 text-xs font-bold text-ink">
                <Icon name="pin" className="size-4 text-gold" />
                {s.map.title}
                <span className="font-semibold text-muted">({s.map.hint})</span>
              </p>
              <PartnersMap
                pins={pins}
                mode="directory"
                className="shuraka-map-main"
                labels={{ open: s.map.open, loading: s.map.loading, empty: s.map.empty, regions: s.map.regions, all: s.map.all }}
              />
            </section>
            )}

            {list.length === 0 ? (
              <div className="shuraka-cards">
                <Empty>{filtered ? k.none : p.empty}</Empty>
              </div>
            ) : (
              <ul id="partners" className="shuraka-cards grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {shown.map((x, index) => {
                  // لقيناها بفرع في الولاية المختارة: نقولو «فرع في …»
                  const where = zone && x.governorate_code !== zone ? `${p.branchIn} ${zoneName(zone)}` : zoneName(x.governorate_code)
                  const slug = partnerSlug(x.ref)
                  const href = `${path}/${slug}`
                  const isArchitect = x.trade === 'architecte'
                  const count = isArchitect ? (designCounts.get(x.supplier_id)?.count ?? 0) : (articleCounts.get(x.supplier_id) ?? 0)
                  return (
                    <li
                      key={x.supplier_id}
                      id={page > 1 && index === (page - 1) * PAGE_SIZE ? 'suite' : undefined}
                      data-pin={x.lat !== null ? slug : undefined}
                      className={`shuraka-card relative flex scroll-mt-24 flex-col rounded-2xl border bg-surface p-5 ${x.featured ? 'border-gold-light' : 'border-line-strong'}`}
                    >
                      <div className="flex items-start gap-3.5">
                        <span className="relative block shrink-0">
                          {x.cover ? (
                            // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                            <img {...fileImage(`/api/files/partner/${x.cover}`, 'thumb')} alt="" loading="lazy" className="size-16 rounded-2xl border border-line object-cover" />
                          ) : (
                            <PartnerLogo id={x.logo_media_id} name={x.company_name} size="lg" />
                          )}
                          {meta.get(x.supplier_id)?.verified && (
                            <span title={k.verifiedHint} className="absolute -bottom-1 grid size-5 place-items-center rounded-full border-2 border-surface bg-ok text-white ltr:-right-1 rtl:-left-1">
                              <Icon name="check" className="size-3" />
                            </span>
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="mb-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-surface-2 px-2.5 py-0.5 text-[11px] font-bold text-ink-soft">{p.trades[x.trade]}</span>
                            {x.featured && <span className="rounded-md bg-gold-soft px-2 py-0.5 text-[11px] font-extrabold text-gold">{p.featured}</span>}
                          </p>
                          <h2 className="display text-base leading-snug font-extrabold break-words text-brand sm:text-lg">
                            {/* الرابط يغطّي البطاقة الكلّ (::after): نقرة وين ما كان */}
                            <Link href={href} className="shuraka-card-link underline-offset-4">
                              {x.company_name}
                            </Link>
                          </h2>
                        </div>
                      </div>
                      {taglineOf(x) && <p className="mt-3.5 line-clamp-2 text-xs leading-relaxed text-ink-soft">{taglineOf(x)}</p>}
                      {(count > 0 || x.perk.label) && (
                        <p className="mt-3 flex flex-wrap items-center gap-1.5">
                          {count > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-[11px] font-bold text-ink">
                              <Icon name={isArchitect ? 'plan' : 'choices'} className="size-3.5 text-gold" />
                              <span className="num">{formatNumber(count)}</span> {isArchitect ? s.card.designs : s.card.items}
                            </span>
                          )}
                          {x.perk.label && <span dir="auto" className="rounded-lg border border-ok/30 bg-ok-soft px-2.5 py-1 text-[11px] font-extrabold text-ok">{x.perk.label}</span>}
                        </p>
                      )}
                      {x.address && (
                        <p className="mt-3 truncate text-[11px] text-muted" title={x.address}>
                          {s.card.address} {x.address}
                        </p>
                      )}
                      <div className="min-h-3 flex-1" aria-hidden="true" />
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 text-xs">
                        <span className="inline-flex min-w-0 items-center gap-1 font-bold text-muted">
                          {where && (
                            <>
                              <Icon name="pin" className="size-4 shrink-0" />
                              <span className="truncate">{where}</span>
                            </>
                          )}
                        </span>
                        <span aria-hidden="true" className="shuraka-card-more display inline-flex shrink-0 items-center gap-1 font-extrabold text-brand">
                          {count > 0 && !isArchitect ? s.card.see : s.card.seePage}
                          <Icon name="chevron" className="size-3.5 rtl:-scale-x-100" />
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}

            {list.length > shown.length && (
              <p id="directory-more" className="shuraka-cards flex flex-wrap items-center justify-center gap-3 text-sm text-muted">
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
