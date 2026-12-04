import Link from 'next/link'
import { redirect } from 'next/navigation'
import BoardView from '@/components/BoardView'
import PublicHeader from '@/components/PublicHeader'
import { Banner, Flash, btnGhost, btnGold, btnPrimary } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { formatQuantity } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { simulatorQuery } from '@/lib/journey'
import { codeFlow, getSmsSettings } from '@/lib/phone-codes'
import { clientDoor } from '@/lib/sms'
import { getVisitorBoard, readBasket } from '@/lib/visitor-basket'
import { workLabel } from '@/lib/work-kinds'
import { pageSeo } from '@/lib/seo'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/projet', t), title: t.basket.title, robots: { index: false, follow: false } }
}

/**
 * «مشروعك» للزائر بلا حساب — الاختيار بلا حساب (صاحب المشروع، 23/11/2026):
 * «كيف يختار الواحد يتحوّل في الباني نتاعو، وكيف يمشي للمشروع يلقى الباني نتاعو فيه».
 *
 * ما اختاره محفوظ في متصفّحه (lib/basket.ts)، ويُحسب هنا كما تُحسب لوحة الحريف: الأساس + اختياراته،
 * بأثمان اليوم. لا شيء يُكتب في القاعدة قبل أن يعمل حسابه — «الحساب وقت ابعثلنا» — وحينها تدخل
 * اختياراته لوحته (adoptVisitorBasket). الحريف الداخل يُرسَل إلى لوحته هو.
 *
 * «الاختيار زادة يطلب الاسم والرقم قبل» (نفس اليوم، بعد كود SMS) — إن فتحته الإدارة: زائرٌ عنده قطع
 * تستنّى يُرسَل لباب الحريف (يعرضها له)، ومشروعه يُفتح في حسابه. بلا قطع: الصفحة تدعوه للكاتالوج.
 */
export default async function VisitorProjectPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const b = t.basket
  const session = await getSession()
  if (session?.citizenId) redirect(`/${locale}/citoyen/projet`)

  const sp = await searchParams
  const needAccount = !session && (await getSmsSettings()).gate_estimate
  if (needAccount && (await readBasket()).length > 0) redirect(clientDoor(locale, `/${locale}/citoyen/projet`, (await codeFlow()) !== null))
  const board = await getVisitorBoard()
  const house = board.carried
  const shop = board.house.work_kind === 'amenagement'
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)
  // بعد الحساب: دارٌ حسبها تُبعث من شاشة «ابعثلنا» بلوحته؛ وغيرها يكمّل في لوحته (يكتب معطيات داره أوّلاً)
  const next = house && !shop ? `/${locale}/citoyen/demandes/nouvelle?travaux=construction&projet=1` : `/${locale}/citoyen/projet`

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/projet" />

      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{b.title}</h1>
        <p className="mt-1 text-sm text-muted">{needAccount ? b.ledeAccount : b.lede}</p>
        <div className="mt-4">
          <Flash ok={sp.ok} err={sp.err} t={t} />
        </div>

        {session ? (
          // حساب إدارة أو شريك: لا باني له
          <Banner tone="info">{b.staffNote}</Banner>
        ) : board.lines.length === 0 ? (
          <section id="basket-empty" className="rounded-2xl border border-dashed border-line-strong bg-surface p-6 text-center">
            <p className="text-sm text-muted">{b.empty}</p>
            <Link href={`/${locale}/choix`} className={`${btnPrimary} mt-4`}>
              {b.emptyCta}
            </Link>
          </section>
        ) : (
          <>
            <section id="basket-house" className="mb-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <h2 className="display text-base font-bold text-brand">{b.house}</h2>
              {house ? (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-ink-soft">
                    {shop ? workLabel(house, t) : t.requests.types[board.house.housing_type]} · <span className="num">{formatQuantity(board.house.area_m2)}</span> {t.projects.squareMeters}
                    {!shop && (
                      <>
                        {' '}
                        · <span className="num">{floorLabel(board.house.floors)}</span>
                      </>
                    )}
                  </p>
                  <Link href={`/${locale}/simulateur?${simulatorQuery(house)}`} className="text-sm font-semibold text-brand underline underline-offset-4">
                    {b.edit}
                  </Link>
                </div>
              ) : (
                <div className="mt-1 grid gap-3">
                  <p id="basket-suggested" className="text-sm leading-7 text-ink-soft">
                    {b.suggested}
                  </p>
                  <div>
                    <Link href={`/${locale}/commencer`} className={btnGold}>
                      {b.startCta}
                    </Link>
                  </div>
                </div>
              )}
            </section>

            <BoardView lines={board.lines} totals={board.totals} categories={board.categories} taxMode={board.tax_mode} locale={locale} t={t} visitor amenagement={shop} />

            <section id="basket-send" className="mt-5 rounded-2xl border border-brand bg-surface p-4 sm:p-5">
              <h2 className="display text-base font-bold text-brand">{b.sendTitle}</h2>
              <p className="mt-1 text-sm leading-7 text-ink-soft">{b.sendBody}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link id="basket-signup" href={`/${locale}/citoyen/inscription?next=${encodeURIComponent(next)}`} className={btnPrimary}>
                  {b.signup}
                </Link>
                <Link href={`/${locale}/connexion?next=${encodeURIComponent(next)}`} className={btnGhost}>
                  {b.haveAccount}
                </Link>
                <Link href={`/${locale}/choix`} className={btnGhost}>
                  {b.more}
                </Link>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}
