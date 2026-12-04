import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import CatalogueFilters, { type FilterItem } from '@/components/CatalogueFilters'
import Icon, { ICON_NAMES, type IconName } from '@/components/Icon'
import JourneySteps from '@/components/JourneySteps'
import PartnerLogo from '@/components/PartnerLogo'
import PublicHeader from '@/components/PublicHeader'
import { Empty, Flash, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { pickArticleAction } from '@/lib/actions/basket'
import { getSmsSettings } from '@/lib/phone-codes'
import { readBasket } from '@/lib/visitor-basket'
import { getSession } from '@/lib/auth'
import { chosenIds, getMyBoard } from '@/lib/board-queries'
import { CATALOGUE_SORTS, CATEGORY_ICONS, PAGE_SIZE, categoryCounts, filterCatalogue, listHref, sortCatalogue, toPage, toSort } from '@/lib/catalogue'
import { brandsOf, byFamily, type CatalogueArticle } from '@/lib/choice-queries'
import { articleSlug } from '@/lib/choices'
import { formatMoney, formatNumber, formatQuantity } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { journeySteps, sendQuery, simulatorQuery } from '@/lib/journey'
import { readCarried } from '@/lib/journey-carry'
import { partnerSlug, refFromSlug } from '@/lib/partners'
import { publicCatalogue, publicChoiceCategories, publicGovernorates, publicPartnerMeta } from '@/lib/public-cache'
import { articleIn } from '@/lib/french-text'
import { fileImage } from '@/lib/file-image'
import { pageSeo } from '@/lib/seo'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/choix', t), title: t.choices.title }
}

const chip = 'tap inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold transition'
const iconOf = (code: string): IconName => {
  const name = CATEGORY_ICONS[code] ?? 'tag'
  return (ICON_NAMES as readonly string[]).includes(name) ? (name as IconName) : 'tag'
}

/**
 * كاتالوج الاختيارات (المرحلة 2 من وجهة 18/11/2026، وترتيبه من طلب 19/11/2026).
 *
 * «كي ننزل على الدهن يخرجولي الشركات الكلّ اللي عندنا … وأنا ندخل نلقى الكتالوج: لي تانت،
 * الدهن، لي برودوي نتاعها، ولي بري»: الصنف يفتح على شركاته أوّلاً، والشركة تفتح على
 * كاتالوجها بمجموعاته. لا يُعرض إلّا قطعة صادق عليها الفريق، لشريكٍ له باك جارٍ. كلّ ثمن دون
 * احتساب الأداءات. وكلّ ما يختاره الحريف يمشي لسلّته — من هنا، بلا سؤال قبله.
 *
 * مسار واحد (21/11/2026): هذه الخطوة الرابعة من «ابدأ مشروعك». مشروعه (لوحته إن دخل، أو ما حمله من
 * التقدير إن لم يدخل) يظهر فوق، بشريط الخطوات؛ ومن وصل بلا مشروع يُدعى إلى «ابدأ مشروعك».
 *
 * العرض الجديد (المرحلة 5 من خطّة 21/11/2026 — أفكار elbatima.tn بألوان اللَّبنة): عمود على الجنب (بحث،
 * ولاية، الأصناف بإيكوناتها وأعدادها)، فوق القائمة العدد والترشيح اللي يتنحّى بنقرة والترتيب، وبطاقة
 * فيها «موثّق»، الوصف في سطرين، المجموعة والولاية. الاتّصال يتعدّى ديما من اللَّبنة: «زيد لمشروعي»
 * و«اطلب ديفي من اللَّبنة» — لا تليفون الشريك هنا.
 */
export default async function ChoicesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ categorie?: string; partenaire?: string; zone?: string; q?: string; tri?: string; p?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.choices
  const k = t.cat
  const [session, categories, catalogue, governorates] = await Promise.all([getSession(), publicChoiceCategories(), publicCatalogue(undefined, undefined), publicGovernorates()])
  // النصوص بالفرنسية (04/12/2026): الاسم والوصف والشركة بالفرنسية كي يكونو — والبحث يلقاهم زادة
  const everything = catalogue.map((a) => articleIn(locale, a))
  const [meta, mine] = await Promise.all([
    publicPartnerMeta(everything.map((a) => a.supplier_id)),
    // الحريف: لوحته. الزائر: بانيه في متصفّحه (23/11/2026). غيرهما لا يختار
    session?.citizenId ? chosenIds(session.citizenId) : session ? Promise.resolve(new Set<string>()) : readBasket().then((ids) => new Set(ids)),
  ])
  const canPick = !session || !!session.citizenId
  // «الاختيار زادة يطلب الاسم والرقم قبل» (23/11/2026): ما ضغط عليه الزائر يستنّى اسمه ورقمه — لا يُسمّى «في مشروعك»
  const needAccount = !session && (await getSmsSettings()).gate_estimate
  const myProject = `/${locale}/${session?.citizenId ? 'citoyen/projet' : 'projet'}`
  const category = categories.some((x) => x.code === sp.categorie) ? (sp.categorie as string) : ''
  const zone = governorates.some((g) => g.code === sp.zone) ? (sp.zone as string) : ''
  const q = (sp.q ?? '').trim().slice(0, 60)
  const sort = toSort(sp.tri)
  const page = toPage(sp.p)
  const partnerRef = refFromSlug(sp.partenaire ?? '')

  // الولاية والبحث أوّلاً: أعداد الأصناف في العمود تتبعهم، والصنف يتبدّل بلا ما تضيع
  const base = filterCatalogue(everything, { zone, q }, meta)
  const counts = categoryCounts(base)
  const inCategory = category ? base.filter((a) => a.category_code === category) : base
  const brands = brandsOf(inCategory)
  // الشركة المفتوحة: من شركات هذا الترشيح، وإلّا لا شيء
  const brand = partnerRef ? (brands.find((b) => b.partner_ref === partnerRef) ?? null) : null
  const list = sortCatalogue(brand ? inCategory.filter((a) => a.supplier_id === brand.supplier_id) : inCategory, sort)
  const shown = list.slice(0, page * PAGE_SIZE)

  const path = `/${locale}/choix`
  const state: Record<string, string> = { categorie: category, partenaire: brand ? partnerSlug(brand.partner_ref) : '', zone, q, tri: sort === 'recommande' ? '' : sort }
  const here = listHref(path, state, page > 1 ? { p: String(page) } : {})
  const isCitizen = !!session?.citizenId
  /** اسم الولاية، أو فارغ إذا الشريك بلا ولاية */
  const zoneName = (code: string | null | undefined): string => {
    const g = code ? governorates.find((x) => x.code === code) : undefined
    return g ? nameOf(locale, g) : ''
  }
  // الولايات اللي فيها شركة في الكاتالوج وحدها: ترشيح ما يعطيش صفحة فارغة
  const present = new Set([...meta.values()].map((m) => m.governorate_code))
  const zones = governorates.filter((g) => g.code === zone || present.has(g.code)).map((g) => ({ code: g.code, label: nameOf(locale, g) }))
  const items: FilterItem[] = categories.map((x) => ({ code: x.code, label: nameOf(locale, x), icon: CATEGORY_ICONS[x.code] ?? 'tag', count: counts.get(x.code)?.articles ?? 0 }))
  const filterWords = { searchLabel: k.searchLabel, searchPlaceholder: k.searchChoices, zone: k.zone, anyZone: k.anyZone, apply: k.apply, itemsTitle: k.categories, all: k.all }
  // الترشيح الجاري، كلّ واحد يتنحّى بنقرة
  const active: { key: string; label: string }[] = [
    ...(category ? [{ key: 'categorie', label: nameOf(locale, categories.find((x) => x.code === category)) }] : []),
    ...(brand ? [{ key: 'partenaire', label: brand.company_name }] : []),
    ...(zone ? [{ key: 'zone', label: zoneName(zone) }] : []),
    ...(q ? [{ key: 'q', label: `«${q}»` }] : []),
  ]

  // مشروعه في المسار: لوحة الحريف قيد التحضير (بمعطيات داره هو)، أو ما حمله الزائر من التقدير
  const board = isCitizen && session.citizenId ? await getMyBoard(session.citizenId) : null
  const draft = board && board.project.status === 'draft' && board.project.details_confirmed ? board : null
  // من حسب داره زائراً ثمّ دخل ولا لوحة له بعد: ما حمله يبقى ظاهراً، ولوحته تُفتح به عند أوّل اختيار
  const project = draft ? draft.project : !session || (isCitizen && !board) ? await readCarried() : null
  const j = t.journey
  const simulator = project ? `/${locale}/simulateur?${simulatorQuery(project)}` : ''
  // «ابعث مطلبك» ديما موجودة (23/11/2026: «ما تخلّينيش ندور في سيركل فيسيو»): التشطيبات اختيارية.
  // الحريف بلوحته: «ابعثلنا» من «مشروعي» (المحلّ)، أو شاشة «ابعثلنا» مباشرة (الدار، ولو بلا اختيارات).
  // والزائر: يعمل حسابه ثمّ يصل لشاشة «ابعثلنا» بداره كما حسبها.
  const sendTarget = project ? `/${locale}/citoyen/demandes/nouvelle?${sendQuery(project)}` : ''
  // البعث بلوحته: المحلّ من «مشروعي»، والدار من شاشة «ابعثلنا» بلوحتها
  const boardSend = project?.work_kind === 'amenagement' ? `/${locale}/citoyen/projet` : `/${locale}/citoyen/demandes/nouvelle?travaux=construction&projet=1`
  const sendHref = !project
    ? null
    : draft
      ? boardSend
      : isCitizen
        ? sendTarget
        : // الزائر: بلا اختيارات يصل بداره كما حسبها؛ وإن اختار قطعاً (بانيه في متصفّحه) يصل بلوحته —
          // اختياراته تدخلها عند التسجيل (adoptVisitorBasket)، وشاشة «ابعثلنا» من التقدير لا تمرّ باللوحة
          `/${locale}/citoyen/inscription?next=${encodeURIComponent(mine.size > 0 ? boardSend : sendTarget)}`
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)

  const verifiedBadge = (
    <span title={k.verifiedHint} className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-2 py-0.5 text-[0.7rem] leading-5 font-bold text-ok">
      <Icon name="shield" className="size-3.5" />
      {k.verified}
    </span>
  )

  const card = (a: CatalogueArticle, index: number) => {
    const info = meta.get(a.supplier_id)
    const href = `${path}/${articleSlug(a.ref)}`
    const where = zoneName(info?.governorate_code)
    return (
      <li key={a.article_id} id={page > 1 && index === (page - 1) * PAGE_SIZE ? 'suite' : undefined} className={`flex scroll-mt-24 flex-col overflow-hidden rounded-2xl border bg-surface ${mine.has(a.article_id) ? 'border-gold' : 'border-line'}`}>
        <Link href={href} className="relative block aspect-[4/3] bg-surface-2">
          {a.cover && (
            // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
            <img {...fileImage(`/api/files/partner/${a.cover}`, 'card')} alt={a.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          )}
          {info?.verified && <span className="absolute start-2 top-2">{verifiedBadge}</span>}
        </Link>
        <div className="flex flex-1 flex-col p-3.5">
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <Icon name={iconOf(a.category_code)} className="size-3.5" />
            {nameOf(locale, categories.find((x) => x.code === a.category_code))}
          </p>
          <h3 className="mt-1 text-base leading-6 font-bold break-words text-ink">
            <Link href={href} className="tap inline-block underline-offset-4 hover:underline">
              {a.name}
            </Link>
          </h3>
          {a.description && <p className="mt-1 line-clamp-2 text-sm leading-6 text-ink-soft">{a.description}</p>}
          {(a.family || where) && (
            <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
              {a.family && <span className="rounded-full bg-surface-2 px-2 py-0.5 font-semibold text-ink-soft">{a.family}</span>}
              {where && (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 font-semibold text-ink-soft">
                  <Icon name="pin" className="size-3" />
                  {where}
                </span>
              )}
            </p>
          )}
          {!brand && (
            <p className="mt-2 text-xs text-muted">
              {c.by}{' '}
              <Link href={listHref(path, state, { partenaire: partnerSlug(a.partner_ref) })} className="font-semibold text-brand underline-offset-4 hover:underline">
                {a.company_name}
              </Link>
            </p>
          )}
          <p className="mt-2">
            <span className="num display text-lg font-extrabold text-gold">{formatMoney(a.price, locale)}</span> <span className="text-xs text-muted">{c.unit[a.quantity_mode]}</span>
            {/* «أيّ رقم، تحت منه … بلسان القلم» (21/11/2026): 6,000 ستّة دنانير، لا ستّة آلاف */}
            <AmountWords amount={a.price} locale={locale} />
          </p>
          <p className="text-[11px] text-faint">{t.sim.taxHt}</p>
          <div className="mt-auto flex flex-wrap gap-2 pt-3">
            {mine.has(a.article_id) ? (
              <Link href={myProject} className={`${btnGhost} ${btnSmall}`}>
                {needAccount ? t.basket.pendingPick : k.inProject}
              </Link>
            ) : canPick ? (
              <form action={pickArticleAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="article_id" value={a.article_id} />
                <input type="hidden" name="back" value={here} />
                <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                  {k.add}
                </button>
              </form>
            ) : null}
            <Link href={href} className={`${btnGhost} ${btnSmall}`}>
              {c.see}
            </Link>
          </div>
        </div>
      </li>
    )
  }
  const grid = 'mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3'
  const filters = (idPrefix: string) => <CatalogueFilters path={path} state={state} itemParam="categorie" items={items} total={base.length} zones={zones} idPrefix={idPrefix} w={filterWords} />
  const brandWhere = brand ? zoneName(meta.get(brand.supplier_id)?.governorate_code) : ''

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/choix" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{c.title}</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted">{c.lede}</p>
          </div>
          {(isCitizen || (!session && mine.size > 0)) && (
            <Link id="catalogue-basket" href={myProject} className={btnGold}>
              {t.nav.basket} <span className="num">{formatNumber(mine.size)}</span>
            </Link>
          )}
        </div>
        <div className="mt-4">
          <Flash ok={sp.ok} err={sp.err} t={t} />
        </div>

        {/* ── أين هو في «ابدأ مشروعك»: مشروعه، كلفته لحدّ توّا، والخطوات ── */}
        {project ? (
          <section id="journey-project" className="mb-4">
            {/* الشريط بعرض الصفحة (الخمس في سطر واحد على الهاتف)، ومشروعه في بطاقة تحته */}
            <JourneySteps
              t={t}
              className="mb-2.5"
              steps={journeySteps(project.work_kind)}
              current="choices"
              hrefs={{ project: `/${locale}/commencer`, data: `${simulator}&edit=1#sim-steps`, estimate: `${simulator}#sim-steps`, send: sendHref }}
            />
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-2xl border border-gold-light bg-surface px-4 py-3">
              <p className="text-sm text-ink">
                <span className="font-bold text-brand">{j.yourProject}:</span>{' '}
                {project.work_kind === 'amenagement'
                  ? `${t.works.kinds.amenagement} · ${(t.works.spaces as Record<string, string>)[project.space_kind ?? ''] ?? ''}`
                  : (t.requests.types as Record<string, string>)[project.housing_type]}{' '}
                · <span className="num">{formatQuantity(project.area_m2)}</span> {t.projects.squareMeters}
                {project.work_kind !== 'amenagement' && (
                  <>
                    {' '}
                    · <span className="num">{floorLabel(project.floors)}</span>
                  </>
                )}
              </p>
              {draft && (
                <p className="text-sm text-ink-soft">
                  {j.totalSoFar}: <span className="num display text-base font-extrabold text-brand">{formatMoney(draft.totals.total, locale)}</span>
                  <AmountWords amount={draft.totals.total} locale={locale} />
                </p>
              )}
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <Link href={`${simulator}#sim-steps`} className="font-semibold text-brand underline underline-offset-4">
                  {j.seeEstimate}
                </Link>
                {draft && (
                  <Link href={`/${locale}/citoyen/projet`} className="font-semibold text-brand underline underline-offset-4">
                    {j.reviewSend}
                  </Link>
                )}
              </p>
              {sendHref && (
                <Link id="journey-send" href={sendHref} className={`${btnGold} ${btnSmall}`}>
                  {j.sendShort}
                </Link>
              )}
            </div>
            <p id="journey-optional" className="mt-1.5 px-1 text-xs text-muted">
              {j.choicesOptional}
            </p>
            {!session && <p className="mt-1.5 px-1 text-xs text-muted">{j.keepHint}</p>}
          </section>
        ) : (
          (!session || isCitizen) && (
            <p id="journey-start" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-light bg-gold-soft px-4 py-3 text-sm text-ink">
              {j.noProject}
              <Link href={`/${locale}/commencer`} className={btnGold}>
                {j.title}
              </Link>
            </p>
          )
        )}

        {isCitizen ? (
          <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-soft">{c.basketHint}</p>
        ) : (
          !session && (
            // الاختيار بلا حساب (23/11/2026): يختار توّا، والحساب وقت «ابعثلنا». من عنده حساب يدخل به
            <p id="catalogue-visitor-hint" className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-soft">
              {t.basket.lede}{' '}
              <Link href={`/${locale}/connexion?next=${encodeURIComponent(here)}`} className="font-semibold text-brand underline underline-offset-4">
                {t.basket.haveAccount}
              </Link>
            </p>
          )
        )}

        <div className="mt-5 grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start">
          {/* ── العمود: بحث، ولاية، الأصناف بأعدادها. في الهاتف تحت زرّ ── */}
          <aside id="catalogue-filters" className="hidden rounded-2xl border border-line bg-surface p-3.5 lg:sticky lg:top-20 lg:block">
            {filters('f')}
          </aside>
          <details id="catalogue-filters-mobile" className="rounded-2xl border border-line bg-surface lg:hidden">
            <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-bold text-brand">
              <Icon name="grid" className="size-5" />
              {k.filters}
              {active.length > 0 && <span className="num ms-auto rounded-full bg-brand px-2 text-xs font-bold text-white">{formatNumber(active.length)}</span>}
            </summary>
            <div className="border-t border-line p-3.5">{filters('m')}</div>
          </details>

          <div className="min-w-0">
            {/* ── فوق القائمة: كم لقينا، الترشيح اللي يتنحّى، والترتيب ── */}
            <div id="catalogue-head" className="grid gap-2.5">
              <p className="text-sm text-ink">
                <span className="num display text-lg font-extrabold text-brand">{formatNumber(list.length)}</span> {k.articles} {k.at} <span className="num font-bold">{formatNumber(brand ? 1 : brands.length)}</span> {k.companies}
              </p>
              {active.length > 0 && (
                <ul id="active-filters" className="flex flex-wrap items-center gap-1.5">
                  {active.map((f) => (
                    <li key={f.key}>
                      <Link href={listHref(path, state, f.key === 'categorie' ? { categorie: '', partenaire: '' } : { [f.key]: '' })} title={k.remove} className={`${chip} border-brand bg-brand text-white hover:bg-brand-deep`}>
                        <span className="min-w-0 break-words">{f.label}</span>
                        <Icon name="close" className="size-3.5" />
                      </Link>
                    </li>
                  ))}
                  {active.length > 1 && (
                    <li>
                      <Link href={listHref(path, { tri: state.tri })} className="text-xs font-semibold text-brand underline underline-offset-4">
                        {k.clear}
                      </Link>
                    </li>
                  )}
                </ul>
              )}
              <p id="catalogue-sort" className="flex flex-wrap items-center gap-1.5 text-sm">
                <span className="text-xs font-semibold text-muted">{k.sort}:</span>
                {CATALOGUE_SORTS.map((x) => (
                  <Link key={x} href={listHref(path, state, { tri: x === 'recommande' ? '' : x })} aria-current={x === sort ? 'true' : undefined} className={`${chip} ${x === sort ? 'border-gold bg-gold-soft text-brand-deep' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}>
                    {k.sorts[x]}
                  </Link>
                ))}
              </p>
            </div>

            {list.length === 0 ? (
              <div className="mt-6">
                <Empty>{everything.length === 0 ? c.empty : k.none}</Empty>
              </div>
            ) : brand ? (
              /* ── كاتالوج شركة: مجموعاتها، ثمّ قطعها ── */
              <section id="catalogue" className="mt-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <PartnerLogo id={brand.logo_media_id} name={brand.company_name} />
                    <div className="min-w-0">
                      <p className="text-xs text-muted">{c.brandCatalogue}</p>
                      <h2 className="display text-xl font-bold break-words text-brand">{brand.company_name}</h2>
                      {(meta.get(brand.supplier_id)?.verified || brandWhere) && (
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
                          {meta.get(brand.supplier_id)?.verified && verifiedBadge}
                          {brandWhere}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/${locale}/partenaires/${partnerSlug(brand.partner_ref)}#contact`} className={btnPrimary}>
                      {k.quote}
                    </Link>
                    <Link href={`/${locale}/partenaires/${partnerSlug(brand.partner_ref)}`} className={btnGhost}>
                      {k.seeCompany}
                    </Link>
                    <Link href={listHref(path, state, { partenaire: '' })} className={btnGhost}>
                      {c.allBrands}
                    </Link>
                  </div>
                </div>
                {sort === 'recommande' && page === 1 && list.length === shown.length ? (
                  byFamily(shown).map(([family, group], _, groups) => (
                    <div key={family || 'others'} className="mt-6">
                      {(family || groups.length > 1) && <h3 className="display text-base font-bold text-brand">{family || c.others}</h3>}
                      <ul className={grid}>{group.map((a) => card(a, -1))}</ul>
                    </div>
                  ))
                ) : (
                  <ul className={grid}>{shown.map(card)}</ul>
                )}
              </section>
            ) : (
              <>
                {/* ── الشركات أوّلاً: شريط يتسحب ── */}
                {brands.length > 1 && (
                  <section id="brands" className="mt-5">
                    <h2 className="display text-base font-bold text-brand">{c.brands}</h2>
                    <p className="text-xs text-muted">{c.brandsLede}</p>
                    <ul className="mt-2.5 flex snap-x gap-3 overflow-x-auto pb-2">
                      {brands.map((b) => {
                        const where = zoneName(meta.get(b.supplier_id)?.governorate_code)
                        return (
                          <li key={b.supplier_id} className="w-60 shrink-0 snap-start">
                            <Link href={listHref(path, state, { partenaire: partnerSlug(b.partner_ref) })} className={`flex h-full items-start gap-3 rounded-2xl border bg-surface p-3 transition hover:border-brand ${b.featured ? 'border-gold' : 'border-line'}`}>
                              <PartnerLogo id={b.logo_media_id} name={b.company_name} />
                              <span className="min-w-0">
                                <span className="display block text-sm leading-5 font-bold break-words text-brand">{b.company_name}</span>
                                <span className="mt-0.5 block text-xs text-muted">
                                  <span className="num font-semibold text-ink">{formatNumber(b.articles)}</span> {c.brandArticles}
                                  {where ? ` · ${where}` : ''}
                                </span>
                                {meta.get(b.supplier_id)?.verified && <span className="mt-1 block">{verifiedBadge}</span>}
                              </span>
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                )}

                <section id="catalogue" className="mt-5">
                  <h2 className="display text-base font-bold text-brand">{c.allArticles}</h2>
                  <ul className={grid}>{shown.map(card)}</ul>
                </section>
              </>
            )}

            {list.length > shown.length && (
              <p id="catalogue-more" className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm text-muted">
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
      </main>
    </div>
  )
}
