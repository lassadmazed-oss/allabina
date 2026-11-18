import Link from 'next/link'
import { Banner, Card, Field, Flash, PageHeader, btnDanger, btnGhost, btnGold, btnPrimary, inputCls, tdCls, thCls } from '@/components/ui'
import { publishSimulatorAction, saveSimulatorOptionsAction, saveSimulatorRatesAction } from '@/lib/actions/simulator'
import { requireStaff } from '@/lib/auth'
import { formatMoney } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { HOUSING_TYPES, canSimulate } from '@/lib/simulator'
import { getSimulatorConfig } from '@/lib/simulator-data'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).sim.adminTitle }
}

const decimal = (n: number): string => String(Number(n)).replace('.', ',')
const cellInput = `${inputCls} min-w-24`

/**
 * إعدادات المحاكي (§6). كلّ رقم يراه المواطن يخرج من هذه الصفحة، والنشر
 * قرارٌ ظاهر: قبله لا يرى المواطن أيّ رقم، ومن يدير الإعدادات يعاين.
 */
export default async function SimulatorSettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  await requireStaff(locale, 'rates.manage')
  const config = await getSimulatorConfig()
  const { published } = config.settings
  const rateOf = (code: string) => config.rates.find((r) => r.finishing_level_code === code)
  const complete = config.levels.every((l) => canSimulate(true, rateOf(l.code) ?? null))

  const buckets: Record<string, string> = {
    gros_oeuvre: t.sim.grosOeuvre,
    second_oeuvre: t.sim.secondOeuvre,
    finitions: t.sim.finitions,
    extras: t.sim.extras,
  }

  return (
    <>
      <PageHeader
        title={t.sim.adminTitle}
        lede={t.sim.adminLede}
        action={
          <Link href={`/${locale}/simulateur`} className={btnGhost}>
            {t.sim.openPublic}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
        <div className="min-w-0 flex-1">
          <Banner tone={published ? 'ok' : 'warn'}>{published ? t.sim.published : t.sim.unpublished}</Banner>
        </div>
        <form action={publishSimulatorAction}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="publish" value={published ? '0' : '1'} />
          <button type="submit" disabled={!published && !complete} className={published ? btnDanger : btnGold}>
            {published ? t.sim.unpublish : t.sim.publish}
          </button>
        </form>
      </div>

      <form action={saveSimulatorRatesAction} className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <input type="hidden" name="locale" value={locale} />

        <Card title={t.sim.ratesTitle} hint={t.sim.ratesHint}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.requests.level}</th>
                  <th className={thCls}>{t.sim.grosOeuvre}</th>
                  <th className={thCls}>{t.sim.secondOeuvre}</th>
                  <th className={thCls}>{t.sim.finitions}</th>
                  <th className={thCls}>{t.sim.labor}</th>
                  <th className={thCls}>{t.sim.extras}</th>
                  <th className={thCls}>{t.sim.perM2Total}</th>
                </tr>
              </thead>
              <tbody>
                {config.levels.map((l) => {
                  const r = rateOf(l.code)
                  return (
                    <tr key={l.code}>
                      <td className={`${tdCls} font-semibold`}>{nameOf(locale, l)}</td>
                      {(
                        [
                          ['go', r?.gros_oeuvre_m2, t.sim.grosOeuvre],
                          ['so', r?.second_oeuvre_m2, t.sim.secondOeuvre],
                          ['fi', r?.finitions_m2, t.sim.finitions],
                          ['mo', r?.labor_m2, t.sim.labor],
                          ['fc', r?.extras_m2, t.sim.extras],
                        ] as const
                      ).map(([prefix, value, label]) => (
                        <td key={prefix} className={tdCls}>
                          <input
                            id={`${prefix}-${l.code}`}
                            name={`${prefix}_${l.code}`}
                            inputMode="decimal"
                            dir="ltr"
                            aria-label={`${label} — ${nameOf(locale, l)}`}
                            defaultValue={decimal(value ?? 0)}
                            className={cellInput}
                          />
                        </td>
                      ))}
                      {/* مجموع السطر = سعر المتر المعلَن لهذا المستوى (المحفوظ، لا ما يُكتب الآن) */}
                      <td className={`${tdCls} num font-bold text-brand`}>
                        {formatMoney(r ? Math.round((r.gros_oeuvre_m2 + r.second_oeuvre_m2 + r.finitions_m2 + r.labor_m2 + r.extras_m2) * 1000) / 1000 : 0, locale)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <Card title={t.sim.paramsTitle}>
            <div className="grid gap-3">
              <Field label={t.sim.taxMode}>
                <select id="p-tax" name="tax_mode" defaultValue={config.settings.tax_mode} className={inputCls}>
                  <option value="ht">{t.sim.taxHt}</option>
                  <option value="ttc">{t.sim.taxTtc}</option>
                </select>
              </Field>
              <Field label={t.sim.floorExtraRate}>
                <input id="p-floor" name="floor_extra_rate" inputMode="decimal" dir="ltr" defaultValue={decimal(config.settings.floor_extra_rate)} className={inputCls} />
              </Field>
              <Field label={t.sim.marginRate} hint={t.sim.marginHint}>
                <input id="p-margin" name="margin_rate" inputMode="decimal" dir="ltr" defaultValue={decimal(config.settings.margin_rate)} className={inputCls} />
              </Field>
            </div>
          </Card>

          <Card title={t.sim.factorsTitle} hint={t.sim.factorsHint}>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {HOUSING_TYPES.map((type) => (
                <Field key={type} label={t.requests.types[type]}>
                  <input
                    id={`factor-${type}`}
                    name={`factor_${type}`}
                    inputMode="decimal"
                    dir="ltr"
                    defaultValue={decimal(config.factors.find((f) => f.housing_type === type)?.factor ?? 1)}
                    className={inputCls}
                  />
                </Field>
              ))}
            </div>
          </Card>
        </div>

        <div>
          <button type="submit" className={btnPrimary}>
            {t.common.save}
          </button>
        </div>
      </form>

      <Card title={t.sim.optionsTitle} hint={t.sim.optionsHint} className="mt-5">
        <form id="options" action={saveSimulatorOptionsAction} className="scroll-mt-4">
          <input type="hidden" name="locale" value={locale} />
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.sim.option}</th>
                  <th className={thCls}>{t.sim.mode}</th>
                  <th className={thCls}>{t.sim.goesTo}</th>
                  <th className={thCls}>{t.sim.amount}</th>
                  <th className={thCls}>{t.sim.includedUnits}</th>
                  <th className={thCls}>{t.sim.maxCount}</th>
                  <th className={thCls}>{t.common.active}</th>
                </tr>
              </thead>
              <tbody>
                {config.options.map((o) => (
                  <tr key={o.id}>
                    <td className={`${tdCls} font-semibold`}>{nameOf(locale, o)}</td>
                    <td className={`${tdCls} text-muted`}>{t.sim.modes[o.mode]}</td>
                    <td className={`${tdCls} text-muted`}>{buckets[o.bucket] ?? o.bucket}</td>
                    <td className={tdCls}>
                      <input id={`amount-${o.code}`} name={`amount_${o.id}`} inputMode="decimal" dir="ltr" aria-label={`${t.sim.amount} — ${nameOf(locale, o)}`} defaultValue={decimal(o.amount)} className={cellInput} />
                    </td>
                    <td className={tdCls}>
                      {o.input === 'count' ? (
                        <input id={`included-${o.code}`} name={`included_${o.id}`} type="number" min={0} max={50} dir="ltr" aria-label={`${t.sim.includedUnits} — ${nameOf(locale, o)}`} defaultValue={o.included} className={`${inputCls} w-20`} />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={tdCls}>
                      {o.input === 'count' ? (
                        <input id={`max-${o.code}`} name={`max_${o.id}`} type="number" min={1} max={50} dir="ltr" aria-label={`${t.sim.maxCount} — ${nameOf(locale, o)}`} defaultValue={o.max_count} className={`${inputCls} w-20`} />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={tdCls}>
                      <input id={`active-${o.code}`} name={`active_${o.id}`} type="checkbox" defaultChecked={o.is_active} aria-label={`${t.common.active} — ${nameOf(locale, o)}`} className="size-4 accent-brand" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4">
            <button type="submit" className={btnPrimary}>
              {t.common.save}
            </button>
          </div>
        </form>
      </Card>
    </>
  )
}
