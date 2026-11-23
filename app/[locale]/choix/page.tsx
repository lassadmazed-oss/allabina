import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import JourneySteps from '@/components/JourneySteps'
import PartnerLogo from '@/components/PartnerLogo'
import PublicHeader from '@/components/PublicHeader'
import { Empty, Flash, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { chooseArticleAction } from '@/lib/actions/board'
import { getSession } from '@/lib/auth'
import { chosenIds, getMyBoard } from '@/lib/board-queries'
import { brandsOf, byFamily, getCatalogue, getChoiceCategories, type CatalogueArticle } from '@/lib/choice-queries'
import { articleSlug } from '@/lib/choices'
import { formatMoney, formatNumber, formatQuantity } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { journeySteps, sendQuery, simulatorQuery } from '@/lib/journey'
import { readCarried } from '@/lib/journey-carry'
import { partnerSlug, refFromSlug } from '@/lib/partners'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).choices.title }
}

const chip = 'rounded-full border px-3.5 py-1.5 text-sm font-semibold transition'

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
 */
export default async function ChoicesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ categorie?: string; partenaire?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const c = t.choices
  const [session, categories] = await Promise.all([getSession(), getChoiceCategories()])
  const category = categories.some((x) => x.code === sp.categorie) ? (sp.categorie as string) : ''
  const partnerRef = refFromSlug(sp.partenaire ?? '')
  const [all, mine] = await Promise.all([getCatalogue({ category }), session?.kind === 'citizen' && session.citizenId ? chosenIds(session.citizenId) : Promise.resolve(new Set<string>())])
  const brands = brandsOf(all)
  // الشركة المفتوحة: من شركات هذا الصنف، وإلّا لا شيء
  const brand = partnerRef ? (brands.find((b) => b.partner_ref === partnerRef) ?? null) : null
  const articles = brand ? all.filter((a) => a.supplier_id === brand.supplier_id) : all
  const path = `/${locale}/choix`
  const query = (cat: string, partner: string) => {
    const parts = [cat ? `categorie=${cat}` : '', partner ? `partenaire=${partner}` : ''].filter(Boolean)
    return parts.length ? `${path}?${parts.join('&')}` : path
  }
  const here = query(category, brand ? partnerSlug(brand.partner_ref) : '')
  const isCitizen = session?.kind === 'citizen'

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
  const sendHref = !project
    ? null
    : draft
      ? draft.project.work_kind === 'amenagement'
        ? `/${locale}/citoyen/projet`
        : `/${locale}/citoyen/demandes/nouvelle?travaux=construction&projet=1`
      : isCitizen
        ? sendTarget
        : `/${locale}/citoyen/inscription?next=${encodeURIComponent(sendTarget)}`
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)

  const card = (a: CatalogueArticle) => (
    <li key={a.article_id} className={`flex flex-col overflow-hidden rounded-2xl border bg-surface ${mine.has(a.article_id) ? 'border-gold' : 'border-line'}`}>
      <Link href={`${path}/${articleSlug(a.ref)}`} className="block aspect-square bg-surface-2">
        {a.cover && (
          // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
          <img src={`/api/files/partner/${a.cover}`} alt={a.name} loading="lazy" className="h-full w-full object-cover" />
        )}
      </Link>
      <div className="flex flex-1 flex-col p-3">
        <p className="text-xs text-muted">{nameOf(locale, categories.find((x) => x.code === a.category_code))}</p>
        <h3 className="mt-0.5 text-sm font-bold text-ink">
          <Link href={`${path}/${articleSlug(a.ref)}`} className="underline-offset-4 hover:underline">
            {a.name}
          </Link>
        </h3>
        {!brand && (
          <p className="text-xs text-muted">
            {c.by}{' '}
            <Link href={query(a.category_code, partnerSlug(a.partner_ref))} className="font-semibold text-brand underline-offset-4 hover:underline">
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
        <div className="mt-auto pt-3">
          {mine.has(a.article_id) ? (
            <Link href={`/${locale}/citoyen/projet`} className={`${btnGhost} ${btnSmall}`}>
              {c.inProject}
            </Link>
          ) : isCitizen ? (
            <form action={chooseArticleAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="article_id" value={a.article_id} />
              <input type="hidden" name="back" value={here} />
              <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                {c.addToProject}
              </button>
            </form>
          ) : (
            <Link href={`${path}/${articleSlug(a.ref)}`} className={`${btnGhost} ${btnSmall}`}>
              {c.see}
            </Link>
          )}
        </div>
      </div>
    </li>
  )
  const grid = 'mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/choix" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{c.title}</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted">{c.lede}</p>
          </div>
          {isCitizen && (
            <Link href={`/${locale}/citoyen/projet`} className={btnGold}>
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

        <nav className="chips" aria-label={c.category}>
          <Link href={path} className={`${chip} ${category === '' ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}>
            {c.allCategories}
          </Link>
          {categories.map((x) => (
            <Link key={x.code} href={query(x.code, '')} className={`${chip} ${category === x.code ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}>
              {nameOf(locale, x)}
            </Link>
          ))}
        </nav>

        {isCitizen ? (
          <p className="mt-4 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-soft">{c.basketHint}</p>
        ) : (
          !session && (
            <p className="mt-4 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-soft">
              {c.loginToChoose}{' '}
              <Link href={`/${locale}/citoyen/inscription?next=${encodeURIComponent(here)}`} className="font-semibold text-brand underline underline-offset-4">
                {t.auth.citizenSignup}
              </Link>{' '}
              ·{' '}
              <Link href={`/${locale}/connexion?next=${encodeURIComponent(here)}`} className="font-semibold text-brand underline underline-offset-4">
                {t.common.login}
              </Link>
            </p>
          )
        )}

        {all.length === 0 ? (
          <div className="mt-6">
            <Empty>{c.empty}</Empty>
          </div>
        ) : brand ? (
          /* ── كاتالوج شركة: مجموعاتها، ثمّ قطعها ── */
          <section id="catalogue" className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
              <div className="flex min-w-0 items-center gap-3">
                <PartnerLogo id={brand.logo_media_id} name={brand.company_name} />
                <div className="min-w-0">
                  <p className="text-xs text-muted">{c.brandCatalogue}</p>
                  <h2 className="display text-xl font-bold text-brand">{brand.company_name}</h2>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/${locale}/partenaires/${partnerSlug(brand.partner_ref)}`} className={btnGhost}>
                  {t.partners.see}
                </Link>
                <Link href={query(category, '')} className={btnGhost}>
                  {c.allBrands}
                </Link>
              </div>
            </div>
            {byFamily(articles).map(([family, list], _, groups) => (
              <div key={family || 'others'} className="mt-6">
                {(family || groups.length > 1) && <h3 className="display text-base font-bold text-brand">{family || c.others}</h3>}
                <ul className={grid}>{list.map(card)}</ul>
              </div>
            ))}
          </section>
        ) : (
          <>
            {/* ── الشركات أوّلاً ── */}
            <section id="brands" className="mt-6">
              <h2 className="display text-lg font-bold text-brand">{c.brands}</h2>
              <p className="mt-0.5 text-sm text-muted">{c.brandsLede}</p>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {brands.map((b) => (
                  <li key={b.supplier_id}>
                    <Link
                      href={query(category, partnerSlug(b.partner_ref))}
                      className={`flex items-center gap-3 rounded-2xl border bg-surface p-4 transition hover:border-brand ${b.featured ? 'border-gold' : 'border-line'}`}
                    >
                      <PartnerLogo id={b.logo_media_id} name={b.company_name} />
                      <span className="min-w-0">
                        <span className="display block truncate text-base font-bold text-brand">{b.company_name}</span>
                        <span className="block text-xs text-muted">
                          <span className="num font-semibold text-ink">{formatNumber(b.articles)}</span> {c.brandArticles} · {c.fromPrice} <span className="num font-semibold text-gold">{formatMoney(b.from, locale)}</span>
                          <AmountWords amount={b.from} locale={locale} />
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            <section id="catalogue" className="mt-8">
              <h2 className="display text-lg font-bold text-brand">{c.allArticles}</h2>
              <ul className={grid}>{articles.map(card)}</ul>
            </section>
          </>
        )}
      </main>
    </div>
  )
}
