import AmountWords from '@/components/AmountWords'
import Link from 'next/link'
import { Banner, Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, inputCls, tdCls, thCls } from '@/components/ui'
import { saveWorkItemAction, saveWorkItemPricesAction } from '@/lib/actions/work-items'
import { requireStaff } from '@/lib/auth'
import { getLots } from '@/lib/estimates'
import { formatMoney, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'
import { WORK_ITEM_UNITS, midRange, supplyAsPrice } from '@/lib/work-items'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).postes.title }
}

type Row = {
  id: string
  code: string
  work_category_id: string
  name_ar: string
  name_fr: string
  unit: string
  labor_min: number | null
  labor_max: number | null
  labor_rate: number | null
  supply_min: number | null
  supply_max: number | null
  supply_rate: number | null
  is_active: boolean
  sort: number
  source: string | null
  /** سوم السلعة «مؤقّت» (من الإنترنت، 26/11/2026) حتّى يتبدّل، ومن وين جا */
  supply_provisional: boolean
  supply_note: string | null
}

const decimal = (n: number | null): string => (n === null ? '' : String(Number(n)).replace('.', ','))
const cell = `${inputCls} w-24`

/**
 * مكتبة البنود (§5.3): قائمة صاحب المشروع لأسعار اليد العاملة، بيده.
 * كلّ الأسعار في نموذج واحد وزرّ واحد — المدى، السعر المعتمَد، ومفعَّل أم لا.
 */
export default async function WorkItemsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'estimates.read')
  const canManage = session.permissions.has('rates.workitems')

  const [lots, { data }] = await Promise.all([
    getLots(),
    sb().from('work_items').select('id, code, work_category_id, name_ar, name_fr, unit, labor_min, labor_max, labor_rate, supply_min, supply_max, supply_rate, supply_provisional, supply_note, is_active, sort, source').order('sort'),
  ])
  const rows = ((data ?? []) as Row[]).map((r) => ({
    ...r,
    labor_min: r.labor_min === null ? null : Number(r.labor_min),
    labor_max: r.labor_max === null ? null : Number(r.labor_max),
    labor_rate: r.labor_rate === null ? null : Number(r.labor_rate),
    supply_min: r.supply_min === null ? null : Number(r.supply_min),
    supply_max: r.supply_max === null ? null : Number(r.supply_max),
    supply_rate: r.supply_rate === null ? null : Number(r.supply_rate),
  }))
  const units = t.rates.units as Record<string, string>
  const groups = lots.map((lot) => ({ lot, items: rows.filter((r) => r.work_category_id === lot.id) })).filter((g) => g.items.length > 0)

  return (
    <>
      <PageHeader
        title={t.postes.title}
        lede={t.postes.lede}
        // نسب الديفي التقديري (29/11/2026)
        action={
          <Link id="postes-ratios" href={`/${locale}/admin/postes/nisab`} className={btnGhost}>
            {t.metres.estimative.ratiosTitle}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <div className="mb-5">
        <Banner tone="info">{t.postes.sourceNote}</Banner>
      </div>

      {rows.length === 0 ? (
        <Empty>{t.postes.empty}</Empty>
      ) : (
        <form action={saveWorkItemPricesAction} className="grid grid-cols-[minmax(0,1fr)] gap-5">
          <input type="hidden" name="locale" value={locale} />
          {groups.map(({ lot, items }) => (
            <Card key={lot.id} title={nameOf(locale, lot)}>
              <div className="table-wrap">
                <table>
                  <thead>
                    {/* «كل فصل فيه سلعة ويد عاملة» (20/11/2026): مجموعتا خانات */}
                    <tr>
                      <th className="ui-th" colSpan={3} />
                      <th className={`${thCls} border-s border-line text-center`} colSpan={3}>
                        {t.postes.laborHead}
                      </th>
                      <th className={`${thCls} border-s border-line text-center`} colSpan={3}>
                        {t.postes.supplyHead}
                      </th>
                      <th className="ui-th" />
                    </tr>
                    <tr>
                      <th className="ui-th">{t.postes.code}</th>
                      <th className={`${thCls} w-full`}>{t.postes.item}</th>
                      <th className="ui-th">{t.postes.unit}</th>
                      <th className="ui-th">{t.postes.min}</th>
                      <th className="ui-th">{t.postes.max}</th>
                      <th className="ui-th">{t.postes.retained}</th>
                      <th className={`${thCls} border-s border-line`}>{t.postes.min}</th>
                      <th className="ui-th">{t.postes.max}</th>
                      <th className="ui-th">{t.postes.retained}</th>
                      <th className="ui-th">{t.common.active}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((r) => {
                      const mid = midRange(r)
                      const supplyMid = midRange(supplyAsPrice(r))
                      const name = nameOf(locale, r)
                      return (
                        <tr key={r.id} className={r.is_active ? '' : 'opacity-60'}>
                          <td className={`${tdCls} num text-xs text-muted`}>
                            {ltr(r.code)}
                            <input type="hidden" name={`seen_${r.id}`} value="1" />
                          </td>
                          <td className={`${tdCls} min-w-56`}>
                            {name}
                            {/* مصدر غير بوردرو 15/11 (مثلاً أسوام من الويب غير مؤكَّدة): يُقرأ تحت البند */}
                            {r.source && !r.source.startsWith('Bordereau') && (
                              <span dir="auto" className="mt-1 block text-xs text-muted">
                                {r.source}
                              </span>
                            )}
                            {/* سيف (26/11/2026): «جيب أسوام من الإنترنت ونكتب عليها مؤقّت» */}
                            {r.supply_provisional && (
                              <span id={`provisional-${r.code}`} className="mt-1 flex flex-wrap items-start gap-2 text-xs text-muted">
                                <Pill tone="gold">{t.postes.provisional}</Pill>
                                {r.supply_note && <span dir="ltr">{r.supply_note}</span>}
                              </span>
                            )}
                          </td>
                          <td className={`${tdCls} whitespace-nowrap text-muted`}>{units[r.unit] ?? r.unit}</td>
                          {canManage ? (
                            <>
                              <td className="ui-td">
                                <input id={`min-${r.code}`} name={`min_${r.id}`} inputMode="decimal" dir="ltr" aria-label={`${t.postes.min} — ${name}`} defaultValue={decimal(r.labor_min)} className={cell} />
                              </td>
                              <td className="ui-td">
                                <input id={`max-${r.code}`} name={`max_${r.id}`} inputMode="decimal" dir="ltr" aria-label={`${t.postes.max} — ${name}`} defaultValue={decimal(r.labor_max)} className={cell} />
                              </td>
                              <td className="ui-td">
                                <input
                                  id={`rate-${r.code}`}
                                  name={`rate_${r.id}`}
                                  inputMode="decimal"
                                  dir="ltr"
                                  aria-label={`${t.postes.retained} — ${name}`}
                                  defaultValue={decimal(r.labor_rate)}
                                  placeholder={mid === null ? '' : decimal(mid)}
                                  className={`${cell} ${r.labor_rate !== null ? 'border-gold-light font-semibold' : ''}`}
                                />
                              </td>
                              <td className={`${tdCls} border-s border-line`}>
                                <input id={`smin-${r.code}`} name={`smin_${r.id}`} inputMode="decimal" dir="ltr" aria-label={`${t.postes.supplyHead} — ${t.postes.min} — ${name}`} defaultValue={decimal(r.supply_min)} className={cell} />
                              </td>
                              <td className="ui-td">
                                <input id={`smax-${r.code}`} name={`smax_${r.id}`} inputMode="decimal" dir="ltr" aria-label={`${t.postes.supplyHead} — ${t.postes.max} — ${name}`} defaultValue={decimal(r.supply_max)} className={cell} />
                              </td>
                              <td className="ui-td">
                                <input
                                  id={`srate-${r.code}`}
                                  name={`srate_${r.id}`}
                                  inputMode="decimal"
                                  dir="ltr"
                                  aria-label={`${t.postes.supplyHead} — ${t.postes.retained} — ${name}`}
                                  defaultValue={decimal(r.supply_rate)}
                                  placeholder={supplyMid === null ? '' : decimal(supplyMid)}
                                  className={`${cell} ${r.supply_rate !== null ? 'border-gold-light font-semibold' : ''}`}
                                />
                              </td>
                              <td className="ui-td">
                                <input id={`active-${r.code}`} name={`active_${r.id}`} type="checkbox" defaultChecked={r.is_active} aria-label={`${t.common.active} — ${name}`} className="size-4 accent-brand" />
                              </td>
                            </>
                          ) : (
                            <>
                              <td className={`${tdCls} num`}>{r.labor_min === null ? '—' : formatMoney(r.labor_min, locale)}
                                <AmountWords amount={r.labor_min} locale={locale} />
                              </td>
                              <td className={`${tdCls} num`}>{r.labor_max === null ? '—' : formatMoney(r.labor_max, locale)}
                                <AmountWords amount={r.labor_max} locale={locale} />
                              </td>
                              <td className={`${tdCls} num font-semibold`}>
                                {r.labor_rate !== null ? formatMoney(r.labor_rate, locale) : mid !== null ? <span className="font-normal text-muted">{formatMoney(mid, locale)}
                                <AmountWords amount={mid} locale={locale} /></span> : '—'}
                                <AmountWords amount={r.labor_rate} locale={locale} />
                              </td>
                              <td className={`${tdCls} num border-s border-line`}>{r.supply_min === null ? '—' : formatMoney(r.supply_min, locale)}
                                <AmountWords amount={r.supply_min} locale={locale} />
                              </td>
                              <td className={`${tdCls} num`}>{r.supply_max === null ? '—' : formatMoney(r.supply_max, locale)}
                                <AmountWords amount={r.supply_max} locale={locale} />
                              </td>
                              <td className={`${tdCls} num font-semibold`}>
                                {r.supply_rate !== null ? formatMoney(r.supply_rate, locale) : supplyMid !== null ? <span className="font-normal text-muted">{formatMoney(supplyMid, locale)}
                                <AmountWords amount={supplyMid} locale={locale} /></span> : '—'}
                                <AmountWords amount={r.supply_rate} locale={locale} />
                              </td>
                              <td className={`${tdCls} text-muted`}>{r.is_active ? t.common.yes : t.common.no}</td>
                            </>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
          {canManage && (
            <div className="sticky bottom-3 z-10">
              <button type="submit" className={`${btnPrimary} shadow-lg`}>
                {t.common.save}
              </button>
            </div>
          )}
        </form>
      )}

      {canManage && (
        <Card title={t.postes.newTitle} className="mt-6">
          <form action={saveWorkItemAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="hidden" name="locale" value={locale} />
            <Field label={t.postes.code}>
              <input id="wi-code" name="code" dir="ltr" required maxLength={20} placeholder="7.1" className="ui-input" />
            </Field>
            <Field label={t.estimates.lot}>
              <select id="wi-lot" name="work_category_id" required defaultValue="" className="ui-input">
                <option value="" disabled>
                  —
                </option>
                {lots
                  .filter((l) => l.is_active)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {nameOf(locale, l)}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label={t.postes.unit}>
              <select id="wi-unit" name="unit" required defaultValue="m2" className="ui-input">
                {WORK_ITEM_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {units[u] ?? u}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t.postes.retained} optional={t.common.optional}>
              <input id="wi-rate" name="labor_rate" inputMode="decimal" dir="ltr" className="ui-input" />
            </Field>
            <div className="sm:col-span-2">
              <Field label={t.categories.nameAr}>
                <input id="wi-name-ar" name="name_ar" required minLength={2} maxLength={200} dir="rtl" className="ui-input" />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label={t.categories.nameFr}>
                <input id="wi-name-fr" name="name_fr" required minLength={2} maxLength={200} dir="ltr" className="ui-input" />
              </Field>
            </div>
            <Field label={t.postes.min} optional={t.common.optional}>
              <input id="wi-min" name="labor_min" inputMode="decimal" dir="ltr" className="ui-input" />
            </Field>
            <Field label={t.postes.max} optional={t.common.optional}>
              <input id="wi-max" name="labor_max" inputMode="decimal" dir="ltr" className="ui-input" />
            </Field>
            <div className="sm:col-span-2 lg:col-span-4">
              <button type="submit" className={btnPrimary}>
                {t.common.add}
              </button>
            </div>
          </form>
        </Card>
      )}
    </>
  )
}
