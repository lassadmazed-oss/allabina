import Link from 'next/link'
import { redirect } from 'next/navigation'
import PublicHeader from '@/components/PublicHeader'
import DsBoard from '@/components/ds/b6/DsBoard'
import { DsFlashLine } from '@/components/ds/b6/DsFlash'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { getSession } from '@/lib/auth'
import { formatQuantity } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { simulatorQuery } from '@/lib/journey'
import { codeFlow, getSmsSettings } from '@/lib/phone-codes'
import { clientDoor } from '@/lib/sms'
import { getVisitorBoard, readBasket } from '@/lib/visitor-basket'
import { workLabel } from '@/lib/work-kinds'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/start.css'
import '@/styles/ds/wizard.css'
import '@/styles/ds-b6.css'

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
 *
 * بلبنات التصميم الجديد (الدفعة 6، 07/12/2026)، كيما «ديفي على البلان» (devis.html): الواجهة الغامقة بالمراحل الثلاثة
 * (اختار ← مشروعك ← ابعثلنا)، البطاقة البيضاء فيها الدار والأصناف بأيقوناتها، والمجموع في البطاقة الغامقة على الجنب
 * و«ابعثلنا» تحتو (components/ds/b6/DsBoard.tsx). الصفحة تقرا كعكة السلّة، فتبقى تتحضّر عند كلّ طلب.
 */
export default async function VisitorProjectPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const b = t.basket
  const L = pick(locale)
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
  // نفس كلمات Flash (components/ui.tsx): t.err للغلط، t.msg لـ«تمّ»
  const errText = sp.err ? ((t.err as Record<string, string>)[sp.err] ?? t.err.generic) : null
  const okText = !errText && sp.ok ? (t.msg as Record<string, string>)[sp.ok] : null
  const flash = errText ? <DsFlashLine tone="bad">{errText}</DsFlashLine> : okText ? <DsFlashLine tone="ok">{okText}</DsFlashLine> : null
  const step = (n: number, label: string, state: 'done' | 'on' | 'next', href?: string) => {
    const inner = (
      <>
        <b>
          <em>{n}</em>
          <Ico id="check" className="i" />
        </b>
        <span>{label}</span>
      </>
    )
    return (
      <li className={state === 'done' ? 'is-done' : state === 'on' ? 'is-on' : undefined} aria-current={state === 'on' ? 'step' : undefined}>
        {href ? (
          <Link className="wz-step" href={href}>
            {inner}
          </Link>
        ) : (
          <span className="wz-step">{inner}</span>
        )}
      </li>
    )
  }

  return (
    <>
      <PublicHeader locale={locale} t={t} session={session} path="/projet" overlay />
      <div className="ds ds-c-start ds-c-wizard">
        <main id="main" className="b6-projet">
          <section className="st-hero wz-hero" aria-labelledby="wz-title" data-animate>
            <div className="container">
              <ol className="st-steps wz-steps" aria-label={L('مراحل مشروعك', 'Les étapes de votre projet')} data-up>
                {step(1, L('اختار', 'Choisir'), 'done', `/${locale}/choix`)}
                {step(2, b.title, 'on')}
                {step(3, L('ابعثلنا', 'Envoyer'), 'next')}
              </ol>
              <p className="wz-chip" data-up style={v({ '--d': '.05s' })}>
                <span className="wz-chip-ic">
                  <Ic3d name="house" size={28} eager />
                </span>
                {L('اختياراتك من الكاتالوج', 'Vos choix du catalogue')}
                <small>{needAccount ? b.needAccountNote : b.noAccountNote}</small>
              </p>
              <h1 id="wz-title" data-up style={v({ '--d': '.1s' })}>
                {b.title}
              </h1>
              <p className="b6-wz-lead" data-up style={v({ '--d': '.14s' })}>
                {needAccount ? b.ledeAccount : b.lede}
              </p>
            </div>
          </section>

          <section className="wz" aria-label={b.title}>
            <div className="container">
              {session ? (
                // حساب إدارة أو شريك: لا باني له
                <div className="wz-card b6-solo">
                  {flash}
                  <Ic3d name="shield" size={88} eager />
                  <p>{b.staffNote}</p>
                </div>
              ) : board.lines.length === 0 ? (
                <div id="basket-empty" className="wz-card b6-solo">
                  {flash}
                  <Ic3d name="sofa" size={88} eager />
                  <h2>{b.empty}</h2>
                  <p>{t.choices.basketHint}</p>
                  <Link href={`/${locale}/choix`} className="btn btn-primary btn-lg magnetic">
                    {b.emptyCta}
                    <Ico id="arrow" className="i i-move b6-flip" />
                  </Link>
                </div>
              ) : (
                <DsBoard
                  lines={board.lines}
                  totals={board.totals}
                  categories={board.categories}
                  taxMode={board.tax_mode}
                  locale={locale}
                  t={t}
                  visitor amenagement={shop}
                  top={
                    <>
                      {flash}
                      <section id="basket-house" className="recap b6-house">
                        <div className="recap-sec">
                          <div className="recap-head">
                            <b aria-hidden="true">
                              <Ico id="house" className="i" />
                            </b>
                            <h3>{b.house}</h3>
                            {house && (
                              <Link href={`/${locale}/simulateur?${simulatorQuery(house)}`} className="recap-edit">
                                {b.edit}
                              </Link>
                            )}
                          </div>
                          {house ? (
                            <dl>
                              <dt>{L('المشروع', 'Projet')}</dt>
                              <dd>{shop ? workLabel(house, t) : t.requests.types[board.house.housing_type]}</dd>
                              <dt>{t.sim.areaShort}</dt>
                              <dd>
                                <span className="num">{formatQuantity(board.house.area_m2)}</span> {t.projects.squareMeters}
                              </dd>
                              {!shop && (
                                <>
                                  <dt>{t.sim.floors}</dt>
                                  <dd className="num">{floorLabel(board.house.floors)}</dd>
                                </>
                              )}
                            </dl>
                          ) : (
                            <div className="b6-house-sug">
                              <p id="basket-suggested">{b.suggested}</p>
                              <Link href={`/${locale}/commencer`} className="btn btn-primary">
                                {b.startCta}
                                <Ico id="arrow" className="i i-move b6-flip" />
                              </Link>
                            </div>
                          )}
                        </div>
                      </section>
                    </>
                  }
                  actions={
                    <div id="basket-send" className="b6-send">
                      <h2>{b.sendTitle}</h2>
                      <p>{b.sendBody}</p>
                      <Link id="basket-signup" href={`/${locale}/citoyen/entrer?next=${encodeURIComponent(next)}`} className="est-cta">
                        {b.signup}
                        <span className="arrow-swap" aria-hidden="true">
                          <Ico id="arrow" className="i b6-flip" />
                          <Ico id="arrow" className="i b6-flip" />
                        </span>
                      </Link>
                      <p className="b6-send-more">
                        <Link href={`/${locale}/connexion?next=${encodeURIComponent(next)}`}>{b.haveAccount}</Link>
                        <Link href={`/${locale}/choix`}>{b.more}</Link>
                      </p>
                    </div>
                  }
                />
              )}
            </div>
          </section>
        </main>
      </div>
    </>
  )
}
