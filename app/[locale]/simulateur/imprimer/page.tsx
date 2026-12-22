import Link from 'next/link'
import { redirect } from 'next/navigation'
import AmountWords from '@/components/AmountWords'
import { BrandLogo } from '@/components/Brand'
import { hasibaChoiceRows, hasibaQuantityRows } from '@/components/HasibaResult'
import PrintButton from '@/components/PrintButton'
import PublicHeader from '@/components/PublicHeader'
import { btnGhost, btnGold } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { COMPANY, companyPhoneLabel } from '@/lib/company'
import { formatDate, formatMoney, formatPercent, formatQuantity, ltr, isolateNumbers } from '@/lib/format'
import { durationOf, regionOf, wilayaPlace } from '@/lib/hasiba'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { paymentPlan } from '@/lib/payment-plan'
import { publicGovernorates, publicHasiba } from '@/lib/public-cache'
import { NOINDEX } from '@/lib/seo'
import { STAGE_PARTS } from '@/lib/simulator'
import { choicesFrom, getSimulatorConfig, runQuery, runSimulation } from '@/lib/simulator-data'
import { POOL_PARAM, POOL_TAG, POOL_TEXT, describePool, poolAdd, poolEstimate, poolFromParam, poolPerM2Text, poolSizeText, poolToParam } from '@/lib/pool/estimate'

// ملخّص شخصي (مدخلات في العنوان): ما يتعدّش لـGoogle
export const metadata = NOINDEX

const one = (v: string | string[] | undefined): string => (typeof v === 'string' ? v : '')
const cell = 'border-b border-line px-2 py-2 align-top text-sm'
const head = 'border-b-2 border-brand/30 px-2 py-1.5 text-start text-xs font-semibold text-muted'

/**
 * «ملخّص التقدير» (05/12/2026، صاحب المشروع: «نسميوها ملخّص التقدير … بالأداء ولا فلاش، كيف ما عندنا»): نفس حساب
 * الحاسبة الذكية من العنوان، على ورقة — الثلاث ركائز بلا أداء وبالأداء، كلّ مبلغ بحروفه، المدّة، الكمّيات ونصيحة الجهة.
 * موش ديفي: مكتوب عليه. الطباعة من المتصفّح (PDF).
 */
export default async function EstimatePrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const h = t.hasiba
  const [session, config, hasiba, governorates] = await Promise.all([getSession(), getSimulatorConfig(), publicHasiba(), publicGovernorates()])
  const run = await runSimulation({ type: sp.type, stage: sp.stage, area: sp.area, floors: sp.floors, choices: choicesFrom(sp), method: one(sp.method), wayWalls: true })
  const snap = run.ok ? (run.result.hasiba ?? null) : null
  // بلا حساب صالح (ولّا الحاسبة مسكّرة): يرجع للمحاكي بنفس المدخلات
  if (!run.ok || !snap) redirect(`/${locale}/simulateur?kind=construction&edit=1`)

  const query = new URLSearchParams({ kind: 'construction', type: run.type, area: String(run.input.area), floors: String(run.input.floors), stage: run.stage })
  if (run.method) query.set('method', run.method.code)
  for (const [key, value] of runQuery(run)) query.set(key, value)
  // «مسبح (اختياري)»: داخل في المجموع، على سطر وحدو (owner 14/12, lib/pool/estimate.ts)
  const pool = poolFromParam(one(sp[POOL_PARAM]))
  if (pool) query.set(POOL_PARAM, poolToParam(pool))
  const poolHt = poolAdd(pool, 'ht', config.settings.vat_rate)
  const poolTtc = poolAdd(pool, 'ttc', config.settings.vat_rate)
  const poolIn = config.settings.tax_mode === 'ttc' ? poolTtc : poolHt
  const back = `/${locale}/simulateur?${query.toString()}#sim-steps`

  const parts = STAGE_PARTS[run.stage] as readonly string[]
  const rows = (
    [
      ['p1', 'gros_oeuvre'],
      ['p2', 'second_oeuvre'],
      ['p3', 'finitions'],
    ] as const
  ).filter(([, part]) => parts.includes(part))
  const sum = (amounts: { p1: number; p2: number; p3: number }) => rows.reduce((acc, [key]) => acc + Math.round(amounts[key] * 1000), 0) / 1000
  const totalHt = sum(snap.ht) + poolHt.mid
  const totalTtc = sum(snap.ttc) + poolTtc.mid
  const vat = Math.round((totalTtc - totalHt) * 1000) / 1000
  const wilaya = snap.wilaya ? wilayaPlace(governorates, snap.wilaya) : null
  const region = regionOf(hasiba.params, snap.wilaya)
  const advice = locale === 'fr' ? region.advice_fr : region.advice_ar
  const floorLabel = (n: number) => (n === 1 ? t.sim.floorGround : `${t.sim.floorPlus} ${n - 1}`)
  const plan = paymentPlan({ gros_oeuvre: run.result.gros_oeuvre, second_oeuvre: run.result.second_oeuvre, finitions: run.result.finitions, extras: run.result.extras + poolIn.mid }, config.settings.advance_percent)
  const taxLabel = config.settings.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/simulateur" />
      <main id="contenu" className="mx-auto max-w-4xl px-4 py-5 sm:py-8">
        <div className="no-print mb-4 flex flex-wrap items-center gap-3">
          <PrintButton label={h.printButton} className={btnGold} />
          <Link href={back} className={btnGhost}>
            {t.works.edit}
          </Link>
        </div>

        <article id="h-print-doc" className="print-doc mx-auto min-w-0 rounded-xl border border-line bg-white p-4 sm:p-10">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand pb-4">
            <div>
              <BrandLogo alt={t.brand} className="h-14 w-auto" />
              <p className="mt-1 text-xs text-muted">{COMPANY.legalName[locale]}</p>
              <p className="text-xs text-muted">
                <span dir="ltr" className="num">
                  {companyPhoneLabel()}
                </span>{' '}
                · {COMPANY.email} · {COMPANY.website}
              </p>
            </div>
            <div className="text-end">
              <h1 className="display text-xl font-bold text-brand">{h.printTitle}</h1>
              <p className="text-xs text-muted">
                {h.printDate}: {formatDate(new Date())}
              </p>
            </div>
          </header>

          <section className="avoid-break mt-5">
            <h2 className="mb-1 text-xs font-semibold text-muted">{t.sim.project}</h2>
            <p className="font-bold">
              {t.requests.types[run.type]} · <span className="num">{formatQuantity(run.input.area)}</span> {t.projects.squareMeters} · <span className="num">{floorLabel(run.input.floors)}</span> · {t.sim.stages[run.stage].name}
              {run.method && ` · ${nameOf(locale, run.method)}`}
            </p>
          </section>

          <section className="avoid-break mt-5">
            <h2 className="mb-2 text-xs font-semibold text-muted">{h.inputsTitle}</h2>
            <dl className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
              {hasibaChoiceRows(snap, t, locale, wilaya ? nameOf(locale, wilaya) : null).map(([label, value]) => (
                <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line/60 py-1">
                  <dt className="text-muted">{label}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <div className="table-wrap mt-6">
            <table id="h-print-amounts" className="w-full">
              <thead>
                <tr>
                  <th className={head}>{h.split}</th>
                  <th className={`${head} text-end`}>{t.sim.taxHt}</th>
                  <th className={`${head} text-end`}>{t.sim.taxTtc}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([key]) => (
                  <tr key={key}>
                    <td className={cell}>{h.pillars[key].title}</td>
                    <td className={`${cell} text-end`}>
                      <span className="num font-semibold">{formatMoney(snap.ht[key], locale)}</span>
                      <AmountWords amount={snap.ht[key]} locale={locale} />
                    </td>
                    <td className={`${cell} text-end`}>
                      <span className="num font-semibold">{formatMoney(snap.ttc[key], locale)}</span>
                      <AmountWords amount={snap.ttc[key]} locale={locale} />
                    </td>
                  </tr>
                ))}
                {pool && (
                  <tr id="h-print-pool-row">
                    <td className={cell}>
                      {POOL_TEXT.title[locale]} · {poolSizeText(pool, locale)}
                    </td>
                    <td className={`${cell} text-end`}>
                      <span className="num font-semibold">{formatMoney(poolHt.mid, locale)}</span>
                      <AmountWords amount={poolHt.mid} locale={locale} />
                    </td>
                    <td className={`${cell} text-end`}>
                      <span className="num font-semibold">{formatMoney(poolTtc.mid, locale)}</span>
                      <AmountWords amount={poolTtc.mid} locale={locale} />
                    </td>
                  </tr>
                )}
                <tr>
                  <td className={`${cell} font-bold text-brand`}>{t.sim.total}</td>
                  <td className={`${cell} text-end`}>
                    <span id="h-print-ht" className="num font-extrabold text-brand">
                      {formatMoney(totalHt, locale)}
                    </span>
                    <AmountWords amount={totalHt} locale={locale} label />
                  </td>
                  <td className={`${cell} text-end`}>
                    <span id="h-print-ttc" className="num font-extrabold text-brand">
                      {formatMoney(totalTtc, locale)}
                    </span>
                    <AmountWords amount={totalTtc} locale={locale} label />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">
            {t.sim.vatRate} <span className="num">{formatPercent(config.settings.vat_rate)}</span>: <span className="num">{formatMoney(vat, locale)}</span>
            <AmountWords amount={vat} locale={locale} />
          </p>

          {pool && (
            <section id="h-print-pool" className="avoid-break mt-5 rounded-lg border border-line px-3 py-2.5 text-sm">
              <h2 className="text-xs font-semibold text-muted">
                {POOL_TEXT.title[locale]} · {POOL_TEXT.inTotal[locale]}
              </h2>
              <p className="mt-1 font-bold">{describePool(pool, locale)}</p>
              <p className="text-xs text-muted">
                {poolPerM2Text(poolEstimate(pool), locale)} · {POOL_TAG[locale]}
              </p>
            </section>
          )}

          <section className="avoid-break mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg bg-surface-2 px-3 py-2.5 text-sm">
              <p className="text-xs font-semibold text-muted">
                {h.range} ({taxLabel})
              </p>
              <p className="mt-1">
                {h.between} <span className="num font-bold">{formatMoney(run.result.low + poolIn.low, locale)}</span>
                <AmountWords amount={run.result.low + poolIn.low} locale={locale} />
                {h.and} <span className="num font-bold">{formatMoney(run.result.high + poolIn.high, locale)}</span>
                <AmountWords amount={run.result.high + poolIn.high} locale={locale} />
              </p>
              <p className="mt-2 text-xs font-semibold text-muted">{h.duration}</p>
              <p className="font-bold">
                <span dir="ltr" className="num">
                  {durationOf(snap, h).min} – {durationOf(snap, h).max}
                </span>{' '}
                {durationOf(snap, h).unit}
              </p>
              <p className="text-xs text-muted">{durationOf(snap, h).note}</p>
              {plan.total > 0 && (
                <>
                  <p className="mt-2 text-xs font-semibold text-muted">
                    {t.pay.advanceLabel} <span className="num">{formatPercent(plan.percent)}</span> ({taxLabel})
                  </p>
                  <p className="num font-bold">{formatMoney(plan.advance, locale)}</p>
                  <AmountWords amount={plan.advance} locale={locale} />
                </>
              )}
            </div>
            <div className="rounded-lg bg-surface-2 px-3 py-2.5 text-sm">
              <p className="text-xs font-semibold text-muted">{h.quantities}</p>
              <dl className="mt-1 grid gap-1">
                {hasibaQuantityRows(snap, t).map(([label, value, unit]) => (
                  <div key={label} className="flex justify-between gap-3">
                    <dt className="text-ink-soft">{label}</dt>
                    <dd className="font-semibold">
                      <span className="num">{value}</span> {unit}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          {advice && (
            <p className="avoid-break mt-4 rounded-lg border border-gold-light bg-gold-soft px-3 py-2 text-sm leading-7">
              <strong>{h.advice}:</strong> {advice}
            </p>
          )}
          {parts.includes('finitions') && <p className="mt-3 text-xs leading-6 text-ink-soft">{h.levelNote}</p>}
          <p className="mt-3 rounded-lg bg-brand-soft px-3 py-2 text-xs leading-6 text-ink">
            {isolateNumbers(h.pricesUpdated.replace('{year}', String(hasiba.params.pricesYear)))}. {h.printNote}
          </p>

          <footer className="mt-6 border-t border-line pt-3 text-[11px] leading-5 text-muted">
            {COMPANY.legalName[locale]} · {COMPANY.form[locale]} · RNE {ltr(COMPANY.rne)}
            <br />
            {COMPANY.address[locale]}
          </footer>
        </article>
      </main>
    </div>
  )
}
