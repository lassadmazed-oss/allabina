import Link from 'next/link'
import { ProjectLine } from '@/components/client/ProjectPicker'
import { SortBar, Tray } from '@/components/ds/choix/ChoixClient'
import { PickRemove, PickToast, PickToggle, type PickTexts } from '@/components/ds/choix/PickToggle'
import { pickTextsOf } from '@/components/ds/choix/pick-texts'
import { catIc } from '@/components/ds/choix/cat-icons'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { Dt, Words, fmt } from '@/components/ds/wizard/money'
import PublicHeader from '@/components/PublicHeader'
import { Flash } from '@/components/ui'
import { getSmsSettings } from '@/lib/phone-codes'
import { readBasket } from '@/lib/visitor-basket'
import { getSession } from '@/lib/auth'
import { chosenIds, getMyBoard } from '@/lib/board-queries'
import { getFinishRequests, type FinishRequest } from '@/lib/client-space'
import { CATALOGUE_SORTS, categoryCounts, filterCatalogue, listHref, sortCatalogue, toPage, toSort } from '@/lib/catalogue'
import { brandsOf, byFamily, type CatalogueArticle } from '@/lib/choice-queries'
import { articleSlug } from '@/lib/choices'
import { arCount, formatQuantity } from '@/lib/format'
import { getDict, nameOf, type Locale } from '@/lib/i18n'
import { journeySteps, sendQuery, simulatorQuery } from '@/lib/journey'
import { readCarried } from '@/lib/journey-carry'
import { maisonQuery, readMaisonEco } from '@/lib/maison-eco/carry'
import { maisonPicks } from '@/lib/maison-eco/picks'
import { partnerSlug, refFromSlug } from '@/lib/partners'
import { publicCatalogue, publicChoiceCategories, publicGovernorates, publicHouseRef, publicPartnerMeta } from '@/lib/public-cache'
import { articleIn } from '@/lib/french-text'
import { CATALOGUE_CARD_SIZES, fileImage } from '@/lib/file-image'
import { NEW_PROJECT_QUERY } from '@/lib/ds/journey-resume'
import '@/styles/ds/choix.css'

/** choix.js: 12 قطعة في المرّة، و«شوف أكثر» تزيد 12 */
const CH_PAGE = 12

/**
 * كاتالوج الاختيارات = choix.html متاع التصميم (07/12/2026، «use every design I made exactly»): الرأس الكريمي
 * («اختر ما يدخل دارك»، البحث والولاية، الأصناف بإيكوناتها وأعدادها)، ثمّ على الجنب مشروعك والشركات، وفي الوسط
 * كاتالوج الشركة، العدد والترشيح اللي يتنحّى والترتيب، البطاقات، و«شوف أكثر»؛ و«مشروعي» حبّة طايرة وورقة على الجنب.
 *
 * من الخادم كيف قبل (الترتيب والفروز في العنوان، والصفحات المخبّية ./page.tsx و./f/[key]): «زيد لمشروعي» نموذج
 * (pickArticleAction) — الحريف في لوحته والزائر في متصفّحه — والقطعة اللي في مشروعو تتنحّى بنفس الزرّ. لا يُعرض إلّا
 * قطعة صادق عليها الفريق، لشريكٍ له باك جارٍ؛ كلّ ثمن دون أداءات وتحتو حروفو. الاتّصال يتعدّى من اللَّبنة.
 *
 * زايد على التصميم (اللي كان الكاتالوج يعملو): مشروعه في المسار (لوحة الحريف ولّا ما حمله الزائر من التقدير) في بطاقة
 * المشروع، «ابعث مطلبك» ديما موجودة، «موثّق»، مجموعات كاتالوج الشركة، ورسائل الحفظ.
 */
export type ChoicesQuery = { categorie?: string; partenaire?: string; zone?: string; q?: string; tri?: string; p?: string; ok?: string; err?: string }

/**
 * السرعة (06/12/2026): الزائر بلا سلّة وبلا مشروع (أغلب الزوّار) ياخذ الكاتالوج مخبّي — ./page.tsx بلا فرز و
 * ./f/[key] بالفرز (lib/filter-key.ts) — `personal` false: بلا جلسة وبلا كعكات، الرأس يجيب الحساب في المتصفّح.
 * صاحب الحساب، ولّا اللي عندو سلّة ولّا مشروع محمول، ولّا بحث بالكلام ولّا «?ok=…»: الـmiddleware يبعثو لـ./filtre
 * (`personal` true) اللي يقرا جلستو وسلّتو ومشروعو في كلّ طلب، كيف قبل.
 */
export default async function ChoicesView({ locale, sp, personal }: { locale: Locale; sp: ChoicesQuery; personal: boolean }) {
  const t = getDict(locale)
  const L = pick(locale)
  const c = t.choices
  const k = t.cat
  /** الكلمة تتبع الرقم (11/12/2026): «16 قطعة عند 5 شركات»، «1 article chez 1 entreprise» — موش «عند 5 شركة» */
  const nWord = (n: number, ar: [string, string], fr: [string, string]): string => (locale === 'fr' ? (n > 1 ? fr[1] : fr[0]) : arCount(n, ar[0], ar[1]))
  const ARTICLES: [string, string] = ['قطعة', 'قطع']
  const ARTICLES_FR: [string, string] = ['article', 'articles']
  const FIRMS: [string, string] = ['شركة', 'شركات']
  const FIRMS_FR: [string, string] = ['entreprise', 'entreprises']
  // المخبّية: session undefined — زائر في الحساب هنا، والرأس يجيب الحساب في المتصفّح
  const [session, categories, catalogue, governorates, sms] = await Promise.all([personal ? getSession() : undefined, publicChoiceCategories(), publicCatalogue(undefined, undefined), publicGovernorates(), getSmsSettings()])
  // النصوص بالفرنسية (04/12/2026): الاسم والوصف والشركة بالفرنسية كي يكونو — والبحث يلقاهم زادة
  const everything = catalogue.map((a) => articleIn(locale, a))
  const [houseRef, meta, mine] = await Promise.all([
    publicHouseRef(),
    publicPartnerMeta(everything.map((a) => a.supplier_id)),
    // الحريف: لوحته. الزائر: بانيه في متصفّحه (23/11/2026). غيرهما لا يختار. المخبّية: زائر بلا سلّة
    !personal ? Promise.resolve(new Set<string>()) : session?.citizenId ? chosenIds(session.citizenId) : session ? Promise.resolve(new Set<string>()) : readBasket().then((ids) => new Set(ids)),
  ])
  const canPick = !session || !!session.citizenId
  // «الاختيار زادة يطلب الاسم والرقم قبل» (23/11/2026): ما ضغط عليه الزائر يستنّى اسمه ورقمه — لا يُسمّى «في مشروعك»
  const needAccount = !session && sms.gate_estimate
  // «المنزل الاقتصادي السريع» (Saif 16/12/2026: «ما يرجعوش للحاسبة الأولى إذا كانوا جا من هونية»): the visitor who
  // came from a fast house sees that house on top, his picks priced on its m², and goes back to it to send
  const fast = personal && !session ? await readMaisonEco() : null
  const fastPicks = fast ? await maisonPicks(fast.house.size) : null
  const fastBack = fast ? `/${locale}/maison-eco?${maisonQuery(fast)}&choix=1` : ''
  const myProject = fast ? fastBack : `/${locale}/${session?.citizenId ? 'client/projet' : 'projet'}`
  const category = categories.some((x) => x.code === sp.categorie) ? (sp.categorie as string) : ''
  const zone = governorates.some((g) => g.code === sp.zone) ? (sp.zone as string) : ''
  const q = (sp.q ?? '').trim().slice(0, 60)
  const sort = toSort(sp.tri)
  const page = toPage(sp.p)
  const partnerRef = refFromSlug(sp.partenaire ?? '')

  // الولاية والبحث أوّلاً: أعداد الأصناف تتبعهم (وتتبع الشركة المفتوحة، كيما choix.js)، والصنف يتبدّل بلا ما تضيع
  const base = filterCatalogue(everything, { zone, q }, meta)
  const inCategory = category ? base.filter((a) => a.category_code === category) : base
  const brands = brandsOf(inCategory)
  // الشركة المفتوحة: من شركات هذا الترشيح، وإلّا لا شيء
  const brand = partnerRef ? (brands.find((b) => b.partner_ref === partnerRef) ?? null) : null
  const counts = categoryCounts(brand ? base.filter((a) => a.supplier_id === brand.supplier_id) : base)
  const list = sortCatalogue(brand ? inCategory.filter((a) => a.supplier_id === brand.supplier_id) : inCategory, sort)
  const shown = list.slice(0, page * CH_PAGE)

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
  const catName = (code: string) => nameOf(locale, categories.find((x) => x.code === code))
  // الترشيح الجاري، كلّ واحد يتنحّى بنقرة (choix.js: الشركة، الصنف، الولاية، البحث)
  const active: { key: string; label: string }[] = [
    ...(brand ? [{ key: 'partenaire', label: brand.company_name }] : []),
    ...(category ? [{ key: 'categorie', label: catName(category) }] : []),
    ...(zone ? [{ key: 'zone', label: zoneName(zone) }] : []),
    ...(q ? [{ key: 'q', label: `«${q}»` }] : []),
  ]
  const allFirms = new Set(everything.map((a) => a.supplier_id)).size

  // مشروعه في المسار: لوحة الحريف قيد التحضير (بمعطيات داره هو)، أو ما حمله الزائر من التقدير
  // finishes per project (09/12/2026): his cart may be for one of his requests — the list says which, or asks him to choose
  const citizenId = session?.citizenId ?? null
  const [board, finishReqs] = await Promise.all([citizenId ? getMyBoard(citizenId) : null, citizenId ? getFinishRequests(citizenId) : ([] as FinishRequest[])])
  const tiedId = board?.project.status === 'draft' ? board.project.request_id : null
  const forReq = tiedId ? (finishReqs.find((r) => r.id === tiedId) ?? null) : null
  const draft = board && board.project.status === 'draft' && board.project.details_confirmed ? board : null
  // من حسب داره زائراً ثمّ دخل ولا لوحة له بعد: ما حمله يبقى ظاهراً، ولوحته تُفتح به عند أوّل اختيار
  const project = draft ? draft.project : personal && (!session || (isCitizen && !board)) ? await readCarried() : null
  const j = t.journey
  const simulator = project ? `/${locale}/simulateur?${simulatorQuery(project)}` : ''
  // «ابعث مطلبك» ديما موجودة (23/11/2026: «ما تخلّينيش ندور في سيركل فيسيو»): التشطيبات اختيارية.
  // الحريف بلوحته: «ابعثلنا» من «مشروعي» (المحلّ)، أو شاشة «ابعثلنا» مباشرة (الدار، ولو بلا اختيارات).
  // والزائر: يعمل حسابه ثمّ يصل لشاشة «ابعثلنا» بداره كما حسبها.
  const sendTarget = project ? `/${locale}/client/demandes/nouvelle?${sendQuery(project)}` : ''
  // البعث بلوحته: المحلّ من «مشروعي»، والدار من شاشة «ابعثلنا» بلوحتها
  const boardSend = project?.work_kind === 'amenagement' ? `/${locale}/client/projet` : `/${locale}/client/demandes/nouvelle?travaux=construction&projet=1`
  // a cart tied to a request is sent from its own page («ابعث اختياراتي»), never as a new request
  const sendHref = forReq
    ? `/${locale}/client/projet`
    : !project
      ? null
      : draft
        ? boardSend
        : isCitizen
          ? sendTarget
          : // الزائر: بلا اختيارات يصل بداره كما حسبها؛ وإن اختار قطعاً (بانيه في متصفّحه) يصل بلوحته —
            // اختياراته تدخلها عند التسجيل (adoptVisitorBasket)، وشاشة «ابعثلنا» من التقدير لا تمرّ باللوحة
            `/${locale}/client/entrer?next=${encodeURIComponent(mine.size > 0 ? boardSend : sendTarget)}`
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)
  const steps = project ? journeySteps(project.work_kind) : []
  const loginHere = `/${locale}/connexion?next=${encodeURIComponent(here)}`
  // بلا دار بعد: الخطوة الجاية اللي ما كمّلهاش هي نوع مشروعو ومساحتو (1-2). القطع تقعد في سلّتو ولّا لوحتو؛ والبداية ديما،
  // موش «كمّل مشروعك» اللي يرجّعو لهنا («المسار المسكّر»، 07/12/2026، lib/ds/journey-resume.ts)
  const startHouse = `/${locale}/commencer?${NEW_PROJECT_QUERY}`

  const verified = (
    <span className="ds-ch-ok" title={k.verifiedHint}>
      <Ico id="shield" className="i" />
      {k.verified}
    </span>
  )
  const logo = (id: string | null, name: string, size = 160) =>
    id ? (
      // eslint-disable-next-line @next/next/no-img-element -- الشعار يُقرأ من /api/files بعد فحص الظهور
      <img {...fileImage(`/api/files/partner/${id}`, 'thumb')} alt={name} width={size} height={size} loading="lazy" decoding="async" />
    ) : null

  // ── «زيد لمشروعي» / «في مشروعي» — نفس الزرّ، والثاني ينحّيها (choix.js: toggle). Without a page change (owner
  // 09/12/2026: «every time I add something I get a refresh and go back to the top»): components/ds/choix/PickToggle.tsx
  const pickTexts: PickTexts = pickTextsOf(t, locale)
  const addButton = (a: CatalogueArticle) => (
    <PickToggle locale={locale} articleId={a.article_id} back={here} initialOn={mine.has(a.article_id)} needAccount={needAccount} texts={pickTexts} />
  )

  const card = (a: CatalogueArticle, index: number) => {
    const info = meta.get(a.supplier_id)
    const href = `${path}/${articleSlug(a.ref)}`
    const where = zoneName(info?.governorate_code)
    return (
      <li key={a.article_id} id={page > 1 && index === (page - 1) * CH_PAGE ? 'suite' : undefined} className="ch-item is-new" style={v({ '--k': index % CH_PAGE })} data-a={a.ref}>
        <Link className="ch-ph" href={href} tabIndex={-1} aria-hidden="true">
          {a.cover && (
            // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
            <img {...fileImage(`/api/files/partner/${a.cover}`, 'card', CATALOGUE_CARD_SIZES)} alt={a.name} loading="lazy" />
          )}
          <span className="ch-tag">
            <span className="ch-tag-ic">
              <Ic3d name={catIc(a.category_code)} size={24} />
            </span>
            {catName(a.category_code)}
          </span>
          {!brand && (
            <span className="ch-by">
              {a.logo_media_id && <span className="ch-by-lg">{logo(a.logo_media_id, '')}</span>}
              {a.company_name}
            </span>
          )}
        </Link>
        <div className="ch-info">
          <h3 className="ch-name">
            <Link className="tap" href={href}>
              {a.name}
            </Link>
          </h3>
          {a.description && <p className="ch-desc">{a.description}</p>}
          {(where || info?.verified || a.family) && (
            <p className="ch-city">
              {where && (
                <>
                  <span className="ch-pin">
                    <Ic3d name="pin" size={20} />
                  </span>
                  {where}
                </>
              )}
              {/* زايد: «موثّق» والمجموعة في كاتالوج الشركة */}
              {info?.verified && verified}
              {a.family && <span className="ds-ch-fam">{a.family}</span>}
            </p>
          )}
          <div className="ch-price">
            <p className="ch-price-v">
              <bdi dir="ltr">{fmt(a.price)}</bdi> {L('د.ت', 'DT')} <span>{c.unit[a.quantity_mode]}</span>
            </p>
            {/* «أيّ رقم، تحت منه … بلسان القلم» (21/11/2026): 6,000 ستّة دنانير، لا ستّة آلاف */}
            <Words v={a.price} locale={locale} className="ch-price-w" />
            <p className="ch-price-k">{t.sim.taxHt}</p>
          </div>
          <div className="ch-acts">
            {canPick && addButton(a)}
            <Link className="ch-see tap" href={href}>
              {c.see} <Ico id="arrow" className="i" />
            </Link>
          </div>
        </div>
      </li>
    )
  }

  // «مشروعي»: القطع اللي اختارها، بأثمانها (الحريف: كلفة لوحته الكلّية؛ الزائر: مجموع أثمان الوحدة كيما التصميم)
  const picks = everything.filter((a) => mine.has(a.article_id))
  const picksSum = draft ? draft.totals.total : fastPicks ? fastPicks.total : picks.reduce((s, a) => s + a.price, 0)
  const picksFirms = new Set(picks.map((a) => a.supplier_id)).size

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path="/choix" overlay />
      <div className="ds ds-c-choix">
        <main id="main" className="ch">
          <section className="ch-hero" aria-labelledby="ch-title" data-animate="">
            <span className="pt-sun" aria-hidden="true"></span>
            <span className="pt-dotgrid" aria-hidden="true"></span>
            <span className="pt-hands ch-ghost" aria-hidden="true">
              <Ic3d name="sofa" size={330} eager className="" />
            </span>
            <div className="container ch-hero-in">
              <p className="pt-chip" data-up="">
                <Ic3d name="pricetag" size={36} eager />
                <span>
                  <bdi>{everything.length}</bdi> {nWord(everything.length, ARTICLES, ARTICLES_FR)} {k.at} <bdi>{allFirms}</bdi> {nWord(allFirms, FIRMS, FIRMS_FR)}
                </span>
              </p>
              <h1 id="ch-title" data-up="" style={v({ '--d': '.06s' })}>
                {L('اختار شنوّة تحبّ في', 'Choisissez ce que vous aimez chez')}{' '}
                <span className="pt-gold">
                  {L('دارك', 'vous')}
                  <svg className="pt-swoosh" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M2 31C70 14 170 7 298 15c-120 1-214 9-290 24Z" />
                  </svg>
                </span>
                <span className="pt-spark" aria-hidden="true">
                  <i></i>
                  <i></i>
                </span>
              </h1>
              <p className="pt-lead ch-lead" data-up="" style={v({ '--d': '.12s' })}>
                {c.lede}
              </p>
              <form className="ch-search" role="search" action={path} method="get" data-up="" style={v({ '--d': '.18s' })} id="catalogue-filters">
                {/* الصنف والشركة والترتيب يقعدو، والبحث والولاية يتبدّلو */}
                {(['categorie', 'partenaire', 'tri'] as const).map((key) => state[key] && <input key={key} type="hidden" name={key} value={state[key]} />)}
                <label className="ch-q">
                  <Ico id="search" className="i" />
                  <span className="ch-sr">{k.searchLabel}</span>
                  <input type="search" name="q" defaultValue={q} maxLength={60} placeholder={k.searchLabel} autoComplete="off" enterKeyHint="search" />
                </label>
                <label className="ch-w">
                  <span className="ch-w-ic">
                    <Ic3d name="pin" size={30} eager />
                  </span>
                  <span className="ch-sr">{k.zone}</span>
                  <select name="zone" defaultValue={zone}>
                    <option value="">{k.zone}</option>
                    {zones.map((z) => (
                      <option key={z.code} value={z.code}>
                        {z.label}
                      </option>
                    ))}
                  </select>
                  <Ico id="chev" className="i ch-chev" />
                </label>
                <button className="ch-go" type="submit">
                  {k.apply}
                  <Ico id="arrow" className="i" />
                </button>
              </form>
            </div>
            {/* الأصناف: إيكونات، والمختار يولّي فحمي */}
            <nav className="ch-rail-wrap" aria-labelledby="ch-cats-title" data-up="" style={v({ '--d': '.24s' })}>
              <h2 className="ch-sr" id="ch-cats-title">
                {k.categories}
              </h2>
              <div className="container">
                <ul className="ch-rail">
                  {[{ code: '', name: k.all, ic: 'house', n: [...counts.values()].reduce((s, x) => s + x.articles, 0) }, ...categories.map((x) => ({ code: x.code, name: nameOf(locale, x), ic: catIc(x.code), n: counts.get(x.code)?.articles ?? 0 }))].map((x) => {
                    const on = category === x.code
                    const off = !on && x.n === 0
                    return (
                      <li key={x.code || 'all'}>
                        <Link className={`ch-cat${x.code ? '' : ' ch-cat--all'}${off ? ' is-off' : ''}`} href={`${listHref(path, state, { categorie: x.code })}#contenu`} aria-current={on ? 'true' : undefined} aria-disabled={off ? 'true' : undefined} tabIndex={off ? -1 : undefined} scroll={false}>
                          <span className="ch-cat-ic">
                            <Ic3d name={x.ic} size={56} eager />
                          </span>
                          <span className="ch-cat-n">{x.name}</span>
                          <em>{x.n}</em>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </nav>
          </section>

          <section className="ch-body" aria-label={L('القطع', 'Les articles')} id="contenu">
            <div className="container ch-grid">
              <aside className="ch-side" aria-label={L('مشروعك والشركات', 'Votre projet et les entreprises')}>
                {/* بطاقة المشروع: مشروعه في المسار، ولّا الدعوة لـ«ابدأ مشروعك» */}
                {fast ? (
                  <section className="ch-proj ch-proj--maison" id="maison-eco-project" aria-label={L('دارك', 'Votre maison')}>
                    <span className="ch-proj-ic">
                      <Ic3d name="house" size={52} />
                    </span>
                    <p className="ch-proj-t">
                      <b>{L('دارك', 'Votre maison')}:</b> {fast.house.name[locale]} · <bdi dir="ltr">{fast.house.size}</bdi> {t.projects.squareMeters} ·{' '}
                      {fast.house.levels === 1 ? L('أرضي', 'Plain-pied') : fast.house.levels === 2 ? L('بطابق', 'À étage') : L('بطابقين', 'R+2')}
                    </p>
                    {fastPicks && fastPicks.lines.length > 0 ? (
                      <p className="ds-ch-total" id="maison-eco-picks">
                        {L('اختياراتك', 'Vos choix')} (<bdi dir="ltr">{fastPicks.lines.length}</bdi>):{' '}
                        <b>
                          <Dt v={fastPicks.total} locale={locale} />
                        </b>
                        <Words v={fastPicks.total} locale={locale} dark />
                      </p>
                    ) : (
                      <p className="ch-saved" id="maison-eco-picks">
                        {L('مازلت ما اخترت حتّى قطعة: اختار من الكاتالوج، وكلّ قطعة تتزاد لدارك.', 'Aucun article choisi pour l’instant : choisissez dans le catalogue, chacun s’ajoute à votre maison.')}
                      </p>
                    )}
                    <Link id="maison-eco-back" href={fastBack} className="btn btn-primary ch-proj-go magnetic">
                      {L('رجّع لداري وابعث الطلب', 'Revenir à ma maison et envoyer')} <Ico id="arrow" className="i" />
                    </Link>
                    <p className="ch-saved">
                      {L(`كلّ قطعة تختارها تتحسب على ${fast.house.size} م² متاع دارك، بسوم HT.`, `Chaque article choisi est calculé sur les ${fast.house.size} m² de votre maison, prix HT.`)}
                    </p>
                  </section>
                ) : project ? (
                  <section className="ch-proj" id="journey-project" aria-label={j.yourProject}>
                    <span className="ch-proj-ic">
                      <Ic3d name="calculator" size={52} />
                    </span>
                    <p className="ch-proj-t">
                      <span className="ds-ch-step">
                        {steps.indexOf('choices') + 1}/{steps.length} · {j.steps.choices}
                      </span>
                      <b>{j.yourProject}:</b>{' '}
                      {project.work_kind === 'amenagement'
                        ? `${t.works.kinds.amenagement} · ${(t.works.spaces as Record<string, string>)[project.space_kind ?? ''] ?? ''}`
                        : (t.requests.types as Record<string, string>)[project.housing_type]}{' '}
                      · <bdi>{formatQuantity(project.area_m2)}</bdi> {t.projects.squareMeters}
                      {project.work_kind !== 'amenagement' && <> · {floorLabel(project.floors)}</>}
                    </p>
                    {draft && (
                      <p className="ds-ch-total">
                        {j.totalSoFar}: <b><Dt v={draft.totals.total} locale={locale} /></b>
                        <Words v={draft.totals.total} locale={locale} dark />
                      </p>
                    )}
                    {sendHref && (
                      <Link id="journey-send" href={sendHref} className="btn btn-primary ch-proj-go magnetic">
                        {j.sendShort} <Ico id="arrow" className="i" />
                      </Link>
                    )}
                    <p className="ch-saved">
                      <Link className="tap" href={`${simulator}#sim-steps`}>{j.seeEstimate}</Link>
                      {draft && (
                        <>
                          {' · '}
                          <Link className="tap" href={`/${locale}/client/projet`}>{j.reviewSend}</Link>
                        </>
                      )}
                    </p>
                    <p className="ch-saved" id="journey-optional">
                      {j.choicesOptional}
                      {!session && <> {j.keepHint}</>}
                    </p>
                  </section>
                ) : !session || isCitizen ? (
                  <div className="ch-proj">
                    <span className="ch-proj-ic">
                      <Ic3d name="calculator" size={52} />
                    </span>
                    <p className="ch-proj-t" id="journey-start">
                      {j.noProject}
                    </p>
                    <Link className="btn btn-primary ch-proj-go magnetic" href={startHouse}>
                      {j.title} <Ico id="arrow" className="i" />
                    </Link>
                    {isCitizen ? (
                      <p className="ch-saved">{c.basketHint}</p>
                    ) : (
                      // الاختيار بلا حساب (23/11/2026): يختار توّا، والحساب وقت «ابعثلنا». من عنده حساب يدخل به
                      <p className="ch-saved" id="catalogue-visitor-hint">
                        {t.basket.lede}{' '}
                        <Link className="tap" href={loginHere}>{t.basket.haveAccount}</Link>
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="ch-proj">
                    <span className="ch-proj-ic">
                      <Ic3d name="calculator" size={52} />
                    </span>
                    <p className="ch-proj-t">{t.basket.staffNote}</p>
                  </div>
                )}

                {/* الشركات: الكلّ، ثمّ كلّ شركة بشعارها ومدينتها وعدد قطعها في هالترشيح */}
                <div className="ch-firms" id="brands">
                  <h2 className="ch-firms-h">
                    {c.brands} <em>{brands.length}</em>
                  </h2>
                  <ul className="ch-firm-list">
                    <li>
                      <Link className="ch-fi ch-fi--all" href={`${listHref(path, state, { partenaire: '' })}#contenu`} aria-current={brand ? undefined : 'true'} scroll={false}>
                        <span className="ch-fi-lg">
                          <Ico id="handshake" />
                        </span>
                        <span className="ch-fi-t">
                          <b>{c.allBrands}</b>
                        </span>
                        <em>{inCategory.length}</em>
                      </Link>
                    </li>
                    {brands.map((b) => (
                      <li key={b.supplier_id}>
                        <Link className="ch-fi" href={`${listHref(path, state, { partenaire: partnerSlug(b.partner_ref) })}#contenu`} aria-current={brand?.supplier_id === b.supplier_id ? 'true' : undefined} scroll={false}>
                          <span className="ch-fi-lg">{b.logo_media_id ? logo(b.logo_media_id, '') : <Ic3d name="handshake" size={36} />}</span>
                          <span className="ch-fi-t">
                            <b>{b.company_name}</b>
                            {zoneName(meta.get(b.supplier_id)?.governorate_code) && <small>{zoneName(meta.get(b.supplier_id)?.governorate_code)}</small>}
                          </span>
                          <em>{b.articles}</em>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </aside>

              <div className="ch-main">
                {/* finishes per project (09/12/2026): «لـ DEM-00002 · فيلا», or «اختار المشروع» while the cart is for none */}
                {(forReq || finishReqs.length > 0) && (
                  <Link className="ch-for tap" id="catalogue-for" href={`/${locale}/client/projet`}>
                    <span className="ch-for-ic">
                      <Ic3d name="house" size={26} />
                    </span>
                    <span className="ch-for-t">
                      {forReq ? (
                        <>
                          {t.v4espaces.cx.fin.forShort}{' '}
                          <b>
                            <ProjectLine r={forReq} place={null} t={t} />
                          </b>
                        </>
                      ) : (
                        <b>{t.v4espaces.cx.fin.choose}</b>
                      )}
                    </span>
                    <Ico id="arrow" className="i" />
                  </Link>
                )}
                <Flash ok={sp.ok} err={sp.err} t={t} />
                {/* شركة وحدة: لافتة كاتالوجها */}
                {brand && (
                  <div className="ch-firm is-new" id="catalogue-brand">
                    <span className="ch-firm-lg">{brand.logo_media_id ? logo(brand.logo_media_id, brand.company_name) : <Ic3d name="handshake" size={74} />}</span>
                    <div className="ch-firm-txt">
                      <small>{c.brandCatalogue}</small>
                      <h2>{brand.company_name}</h2>
                      {(zoneName(meta.get(brand.supplier_id)?.governorate_code) || meta.get(brand.supplier_id)?.verified) && (
                        <span className="ch-firm-city">
                          {zoneName(meta.get(brand.supplier_id)?.governorate_code) && (
                            <>
                              <span className="ch-pin">
                                <Ic3d name="pin" size={20} />
                              </span>
                              {zoneName(meta.get(brand.supplier_id)?.governorate_code)}
                            </>
                          )}
                          {meta.get(brand.supplier_id)?.verified && verified}
                        </span>
                      )}
                    </div>
                    <div className="ch-firm-acts">
                      {/* منتوجات الإدارة (22/12/2026): بلا صفحة شركة، والديفي من صفحة المنتوج */}
                      {brand.partner_ref !== houseRef && (
                        <>
                          <Link className="btn btn-dark ch-firm-ask" href={`/${locale}/partenaires/${partnerSlug(brand.partner_ref)}#contact`}>
                            {k.quote} <Ico id="arrow" className="i" />
                          </Link>
                          <Link className="ch-firm-link tap" href={`/${locale}/partenaires/${partnerSlug(brand.partner_ref)}`}>
                            {k.seeCompany}
                          </Link>
                        </>
                      )}
                      <Link className="ch-firm-link tap" href={`${listHref(path, state, { partenaire: '' })}#contenu`} scroll={false}>
                        {c.allBrands}
                      </Link>
                    </div>
                  </div>
                )}

                {/* فوق القائمة: كم لقينا، الترشيح اللي يتنحّى، والترتيب */}
                <div className="ch-head" id="catalogue-head">
                  <h2 className="ch-count" aria-live="polite">
                    <bdi>{list.length}</bdi> {nWord(list.length, ARTICLES, ARTICLES_FR)} {k.at} <bdi>{brand ? 1 : brands.length}</bdi> {nWord(brand ? 1 : brands.length, FIRMS, FIRMS_FR)}
                  </h2>
                  {active.length > 0 && (
                    <div className="ch-active" id="active-filters">
                      {active.map((f) => (
                        <Link key={f.key} className="ch-chip tap" href={`${listHref(path, state, { [f.key]: '' })}#contenu`} title={k.remove} scroll={false}>
                          {f.label}
                          <i>
                            <Ico id="close" className="i" />
                          </i>
                          <span className="ch-sr">{k.remove}</span>
                        </Link>
                      ))}
                      {active.length > 1 && (
                        <Link className="ch-chip ch-chip--clear tap" href={`${listHref(path, { tri: state.tri })}#contenu`} scroll={false}>
                          {k.clear}
                        </Link>
                      )}
                    </div>
                  )}
                  <div className="ch-sort" role="group" aria-label={k.sort}>
                    <span className="ch-sort-k">{k.sort}{L(':', '\u202F:')}</span>
                    <SortBar links={CATALOGUE_SORTS.map((x) => ({ key: x, href: `${listHref(path, state, { tri: x === 'recommande' ? '' : x })}#contenu`, text: k.sorts[x], on: x === sort }))} />
                  </div>
                </div>

                {list.length === 0 ? (
                  <div className="ch-empty">
                    <Ic3d name="magnifier" size={110} />
                    <h3>{L('ما لقينا حتى قطعة هنا', 'Aucun article ici')}</h3>
                    <p>{everything.length === 0 ? c.empty : k.none}</p>
                    {active.length > 0 && (
                      <Link className="btn btn-dark" href={`${listHref(path, { tri: state.tri })}#contenu`} scroll={false}>
                        {k.clear}
                      </Link>
                    )}
                  </div>
                ) : brand && sort === 'recommande' && page === 1 && list.length === shown.length && byFamily(shown).some(([family]) => family !== '') ? (
                  /* زايد: كاتالوج شركة بمجموعاتها (الألوان، دهن داخلي…) كي يكونو */
                  <div id="catalogue">
                    {byFamily(shown).map(([family, group]) => (
                      <div key={family || 'others'} className="ds-ch-group">
                        <h3 className="ds-ch-group-h">{family || c.others}</h3>
                        <ul className="ch-list">{group.map((a) => card(a, shown.indexOf(a)))}</ul>
                      </div>
                    ))}
                  </div>
                ) : (
                  <ul className="ch-list" id="catalogue">
                    {shown.map(card)}
                  </ul>
                )}

                {list.length > CH_PAGE && (
                  <div className="ch-pager" id="catalogue-more">
                    <p>
                      {k.shown} <b>{shown.length}</b> {k.of} <b>{list.length}</b>
                    </p>
                    <span className="ch-pager-bar" aria-hidden="true">
                      <i style={{ width: `${(shown.length / list.length) * 100}%` }}></i>
                    </span>
                    {list.length > shown.length && (
                      <Link className="btn-outline" href={`${listHref(path, state, { p: String(page + 1) })}#suite`} scroll={false}>
                        {k.more}
                        <Ico id="arrow" className="i ch-down" />
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* «مشروعي»: حبّة طايرة كي يكون فمّا اختيار، والقائمة في ورقة على الجنب */}
          {picks.length > 0 && (
            <Tray
              close={L('سكّر', 'Fermer')}
              pill={
                <>
                  <span className="ch-tray-ic">
                    <Ic3d name="house" size={44} eager />
                  </span>
                  <span className="ch-tray-t">{t.nav.myProject}</span>
                  <em className="ch-tray-n">{picks.length}</em>
                  <span className="ch-tray-sum">
                    <bdi dir="ltr">{fmt(picksSum)}</bdi> {L('د.ت', 'DT')}
                  </span>
                  <Ico id="arrow" className="i ch-tray-go" />
                </>
              }
              title={
                <>
                  <span className="ch-sheet-ic">
                    <Ic3d name="house" size={52} />
                  </span>
                  <div>
                    <h2 id="ch-sheet-title">{t.nav.myProject}</h2>
                    <p>
                      <bdi>{picks.length}</bdi> {nWord(picks.length, ['اختيار', 'اختيارات'], ['choix', 'choix'])} {L('من', 'chez')} <bdi>{picksFirms}</bdi> {nWord(picksFirms, FIRMS, FIRMS_FR)}
                    </p>
                  </div>
                </>
              }
            >
              <ul className="ch-sheet-list">
                {picks.map((a) => (
                  <li key={a.article_id} className="ch-pick">
                    <Link className="ch-pick-ph" href={`${path}/${articleSlug(a.ref)}`} tabIndex={-1} aria-hidden="true">
                      {a.cover && (
                        // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                        <img {...fileImage(`/api/files/partner/${a.cover}`, 'thumb')} alt="" loading="lazy" />
                      )}
                    </Link>
                    <div className="ch-pick-t">
                      <small>
                        {catName(a.category_code)} · {a.company_name}
                        {needAccount && ` · ${t.basket.pendingPick}`}
                      </small>
                      <Link className="tap" href={`${path}/${articleSlug(a.ref)}`}>
                        {a.name}
                      </Link>
                      <span>
                        <bdi dir="ltr">{fmt(a.price)}</bdi> {L('د.ت', 'DT')} <i>{c.unit[a.quantity_mode]}</i>
                      </span>
                      <Words v={a.price} locale={locale} />
                    </div>
                    <PickRemove locale={locale} articleId={a.article_id} back={here} label={`${k.remove} ${a.name}`} texts={pickTexts}>
                      <Ico id="close" className="i" />
                    </PickRemove>
                  </li>
                ))}
              </ul>
              <footer className="ch-sheet-foot">
                <p className="ch-sheet-sum">
                  <span>{draft ? j.totalSoFar : L('مجموع أثمان الوحدة', 'Total des prix unitaires')}</span>
                  <b>
                    <bdi dir="ltr">{fmt(picksSum)}</bdi> {L('د.ت', 'DT')}
                  </b>
                </p>
                <Words v={picksSum} locale={locale} />
                <p className="ch-sheet-note">
                  {t.sim.taxHt}. {L('الكمّيات تتحسب مع مساحة مشروعك.', 'Les quantités se calculent avec la surface de votre projet.')}
                </p>
                {fast ? (
                  <Link className="btn btn-primary ch-sheet-go" href={fastBack}>
                    {L('رجّع لداري وابعث الطلب', 'Revenir à ma maison et envoyer')} <Ico id="arrow" className="i" />
                  </Link>
                ) : sendHref ? (
                  <Link className="btn btn-primary ch-sheet-go" href={sendHref}>
                    {j.sendShort} <Ico id="arrow" className="i" />
                  </Link>
                ) : (
                  <Link className="btn btn-primary ch-sheet-go" href={startHouse}>
                    {j.title} <Ico id="arrow" className="i" />
                  </Link>
                )}
                <p className="ch-saved">
                  <Link className="tap" href={myProject}>{j.reviewSend}</Link>
                  {!session && (
                    <>
                      {' · '}
                      {t.basket.lede} <Link className="tap" href={loginHere}>{t.basket.haveAccount}</Link>
                    </>
                  )}
                </p>
              </footer>
            </Tray>
          )}
          {canPick && <PickToast seeCart={pickTexts.seeCart} />}
        </main>
      </div>
    </>
  )
}
