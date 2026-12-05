import Link from 'next/link'
import AmountWords from '@/components/AmountWords'
import PublicHeader from '@/components/PublicHeader'
import { Empty, Pill, btnGhost, btnGold, tdCls } from '@/components/ui'
import { DEFAULT_METHOD, isFaster, isHighlighted, isSameCost, type ConstructionMethod } from '@/lib/construction'
import { formatMoney, formatNumber, formatPercent, formatPercentDrop } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { runSimulation } from '@/lib/simulator-data'
import { publicMethods } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح.
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/methodes', t), title: t.build.title }
}

/** الدار التي يُضرب بها المثل في جدول المقارنة: منزل فردي بطابق أرضي */
const EXAMPLE_AREA = 120

/**
 * «طريقتان للبناء» — طلب صاحب المشروع (19/11/2026): «نحبّو نورّيو باش ياخذ هذه بسوم وهذه بسوم،
 * ينجّم يلقى الفرق: كي يبدا بالبلوك يلقى 15% أقلّ من البناء العادي … والبناء بالبلوك أسرع:
 * تربّحنا وقت وتربّحنا فلوس. وهذوما يظهرو للمواطن باش يختار الطريقة هذه ولّا الطريقة هذه».
 *
 * ثمّ (05/12/2026): «خليه لي فرد تكلفه اما اسرع وبرا» — النسبة صفر في القاعدة، فالبلوك «نفس الكلفة · أسرع»،
 * والأشغال الكبرى «كيف كيف في الطريقتين» في الجدول. كي ترجع نسبة في اللوحة، يرجع «أقلّ بنسبة».
 *
 * لا رقم مكتوب هنا: النسبة من القاعدة، والمثال يُحسب بالمحاكي نفسه. والفرق في الأشغال الكبرى
 * وحدها؛ الثانوية «كيف كيف»، والتشطيبات «حسب اختياراتك».
 */
export default async function MethodsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const b = t.build
  const [methods] = await Promise.all([publicMethods()])

  // نفس الدار بكلّ طريقة، بحساب المحاكي — إن كان منشوراً
  const runs = await Promise.all(methods.map((m) => runSimulation({ type: 'maison', stage: 'semi_fini', area: EXAMPLE_AREA, floors: 1, choices: {}, method: m.code })))
  const example = methods.map((m, i) => ({ method: m, run: runs[i] })).filter((x): x is { method: ConstructionMethod; run: Extract<(typeof runs)[number], { ok: true }> } => x.run.ok)
  const timeNote = (m: ConstructionMethod) => (locale === 'fr' ? m.time_note_fr : m.time_note_ar)
  const discounted = methods.some((m) => m.discount_rate > 0)

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/methodes" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{b.title}</h1>
        <p className="mt-1 max-w-2xl text-sm leading-7 text-muted">{b.lede}</p>

        {methods.length === 0 ? (
          <div className="mt-6">
            <Empty>—</Empty>
          </div>
        ) : (
          <ul id="methods" className="mt-6 grid gap-5 lg:grid-cols-2">
            {methods.map((x) => (
              <li key={x.code} className={`flex flex-col rounded-2xl border bg-surface p-5 sm:p-6 ${isHighlighted(x) ? 'border-gold' : 'border-line'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="display text-xl font-bold text-brand">{nameOf(locale, x)}</h2>
                  <span className="flex flex-wrap gap-1.5">
                    {x.discount_rate > 0 && (
                      <Pill tone="gold">
                        {b.cheaper} {formatPercent(x.discount_rate)}
                      </Pill>
                    )}
                    {isSameCost(x) && <Pill tone="gold">{b.sameCost}</Pill>}
                    {isFaster(x) && <Pill tone="green">{x.duration_gain_rate !== null ? `${b.fasterBy} ${formatPercent(x.duration_gain_rate)}` : b.faster}</Pill>}
                  </span>
                </div>
                <p className="mt-2 text-base leading-8 text-ink">{locale === 'fr' ? x.summary_fr : x.summary_ar}</p>
                {timeNote(x) && <p className="mt-1 text-sm leading-7 text-ok">{timeNote(x)}</p>}
                {x.code === DEFAULT_METHOD && <p className="mt-3 text-xs leading-6 text-faint">{b.reference}</p>}
                <div className="mt-auto flex flex-wrap gap-2 pt-5">
                  <Link href={`/${locale}/simulateur?method=${x.code}`} className={isHighlighted(x) ? `${btnGold} min-h-12 px-6 text-base` : `${btnGhost} min-h-12 px-6 text-base`}>
                    {b.simulate}
                  </Link>
                  <Link href={`/${locale}/methodes/${x.code}`} className={`${btnGhost} min-h-12 px-6 text-base`}>
                    {b.details}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* ── الفرق بالأرقام: نفس الدار بالطريقتين ── */}
        {example.length > 1 && (
          <section id="compare" className="mt-8 rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <h2 className="display text-lg font-bold text-brand">{b.compareTitle}</h2>
            <p className="mt-1 text-sm text-muted">
              {b.exampleLede} <span className="num font-semibold text-ink">{formatNumber(EXAMPLE_AREA)}</span> {t.projects.squareMeters}. {t.sim.laborIncluded} {t.sim.taxHt}.
            </p>
            <div className="table-wrap mt-4">
              {/* على الهاتف: هوامش أضيق حتّى يظهر الجدول كاملاً بلا تمرير */}
              <table className="max-sm:[&_td]:px-1.5 max-sm:[&_th]:whitespace-normal max-sm:[&_th]:px-1.5">
                <thead>
                  <tr>
                    <th className="ui-th"></th>
                    {example.map(({ method }) => (
                      <th key={method.code} className="ui-th">
                        {nameOf(locale, method)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row" className={`${tdCls} text-start font-semibold`}>
                      {t.sim.grosOeuvre}
                    </th>
                    {example.map(({ method, run }, i) => (
                      <td key={method.code} className={`${tdCls} num ${method.discount_rate > 0 ? 'font-extrabold text-gold' : 'font-bold'}`}>
                        {formatMoney(run.result.gros_oeuvre, locale)}
                        <AmountWords amount={run.result.gros_oeuvre} locale={locale} className="mt-0.5 whitespace-normal" />
                        {method.discount_rate > 0 ? (
                          <span className="mt-0.5 block text-xs font-bold">{formatPercentDrop(method.discount_rate)}</span>
                        ) : (
                          i > 0 && <span className="mt-0.5 block whitespace-normal text-xs font-normal text-muted">{b.same}</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className={`${tdCls} text-start font-semibold`}>
                      {t.sim.secondOeuvre}
                    </th>
                    {example.map(({ method, run }, i) => (
                      <td key={method.code} className={`${tdCls} num`}>
                        {formatMoney(run.result.second_oeuvre, locale)}
                        <AmountWords amount={run.result.second_oeuvre} locale={locale} className="mt-0.5 whitespace-normal" />
                        {i > 0 && <span className="mt-0.5 block whitespace-normal text-xs font-normal text-muted">{b.same}</span>}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className={`${tdCls} text-start font-semibold`}>
                      {t.sim.finitions}
                    </th>
                    {example.map(({ method }) => (
                      <td key={method.code} className={`${tdCls} text-sm text-muted`}>
                        {b.byChoices}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className={`${tdCls} text-start font-semibold`}>
                      {b.time}
                    </th>
                    {example.map(({ method }) => (
                      <td key={method.code} className={`${tdCls} text-sm ${isFaster(method) ? 'font-bold text-ok' : 'text-muted'}`}>
                        {method.duration_gain_rate !== null ? `${b.fasterBy} ${formatPercent(method.duration_gain_rate)}` : isFaster(method) ? b.faster : b.referenceShort}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs leading-6 text-ink-soft">
              {b.finishNote}{' '}
              <Link href={`/${locale}/choix`} className="font-semibold text-brand underline underline-offset-4">
                {b.chooseFinishes}
              </Link>
            </p>
          </section>
        )}

        {/* «النسبة على الأشغال الكبرى وحدها»: تبان كان فمّا نسبة */}
        {discounted && <p className="mt-6 rounded-lg bg-surface-2 px-4 py-3 text-xs leading-6 text-ink-soft">{b.applies}</p>}
      </main>
    </div>
  )
}
