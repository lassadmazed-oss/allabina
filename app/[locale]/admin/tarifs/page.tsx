import AmountWords from '@/components/AmountWords'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall, inputCls, tdCls, thCls } from '@/components/ui'
import { saveLaborCategoryAction, setEquipmentRateAction, setLaborRateAction, toggleLaborCategoryAction } from '@/lib/actions/rates'
import { requireStaff } from '@/lib/auth'
import { EQUIPMENT_UNITS, LABOR_UNITS } from '@/lib/estimate-rules'
import { formatDate, formatMoney } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getCurrentEquipment, getLaborCategories } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).rates.title }
}

type Rate = {
  id: string
  labor_category_id: string
  unit: string
  governorate_code: string | null
  amount: number
  is_current: boolean
  valid_from: string
  valid_to: string | null
  note: string | null
}

type OldEquipment = { id: string; name_ar: string; name_fr: string; unit: string; amount: number; valid_from: string; valid_to: string | null }

/**
 * تعريفات اليد العاملة والمعدّات — «Gestion des tarifs de main-d'œuvre» (§15).
 * التعريفة الجارية واحدة لكلّ (اختصاص، وحدة شغل، منطقة)؛ السابقات تُعرض تحتها.
 */
export default async function RatesPage({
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
  const canManage = session.permissions.has('rates.manage')

  const [categories, equipment, governorates, { data: rateData }, { data: oldEquipmentData }] = await Promise.all([
    getLaborCategories(),
    getCurrentEquipment(),
    getGovernorates(),
    sb()
      .from('labor_rates')
      .select('id, labor_category_id, unit, governorate_code, amount, is_current, valid_from, valid_to, note')
      .order('created_at', { ascending: false })
      .limit(500),
    sb()
      .from('equipment_rates')
      .select('id, name_ar, name_fr, unit, amount, valid_from, valid_to')
      .eq('is_current', false)
      .order('created_at', { ascending: false })
      .limit(50),
  ])
  const rates = (rateData ?? []) as Rate[]
  const current = rates.filter((r) => r.is_current)
  const past = rates.filter((r) => !r.is_current).slice(0, 50)
  const oldEquipment = (oldEquipmentData ?? []) as OldEquipment[]

  const unitName = (u: string) => (t.rates.units as Record<string, string>)[u] ?? u
  const govName = (code: string | null) => (code ? nameOf(locale, governorates.find((g) => g.code === code)) : t.common.national)
  const categoryName = (id: string) => nameOf(locale, categories.find((c) => c.id === id))

  return (
    <>
      <PageHeader title={t.rates.title} lede={t.rates.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card title={t.rates.laborTitle} hint={t.rates.laborHint}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className={thCls}>{t.rates.specialty}</th>
                <th className={thCls}>{t.rates.rate}</th>
                {canManage && <th className={thCls}>{t.common.actions}</th>}
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => {
                const mine = current.filter((r) => r.labor_category_id === c.id)
                return (
                  <tr key={c.id} className={c.is_active ? '' : 'opacity-55'}>
                    <td className={tdCls}>
                      <span className="font-bold text-brand">{nameOf(locale, c)}</span>
                      <span className="block text-xs text-faint">{locale === 'fr' ? c.name_ar : c.name_fr}</span>
                    </td>
                    <td className={tdCls}>
                      {mine.length === 0 ? (
                        <Pill tone="amber">{t.rates.noRate}</Pill>
                      ) : (
                        <ul className="grid gap-1">
                          {mine.map((r) => (
                            <li key={r.id} className="flex flex-wrap items-baseline gap-x-2">
                              <span className="num font-semibold">{formatMoney(Number(r.amount), locale)}</span>
                              <span className="text-muted">/ {unitName(r.unit)}</span>
                              <span className="text-xs text-muted">
                                {govName(r.governorate_code)} · {t.rates.since} {formatDate(r.valid_from)}
                              </span>
                              {/* الملاحظة تحمل المدى الذي أُخذ منه الرقم: «بين 80 و100» */}
                              <span className="basis-full">
                                <AmountWords amount={Number(r.amount)} locale={locale} />
                              </span>
                              {r.note && <span className="basis-full text-xs text-faint">{r.note}</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    {canManage && (
                      <td className={tdCls}>
                        <form action={toggleLaborCategoryAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="id" value={c.id} />
                          <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                            {c.is_active ? t.common.disable : t.common.enable}
                          </button>
                        </form>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {canManage && (
          <>
            <form action={setLaborRateAction} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
              <input type="hidden" name="locale" value={locale} />
              <Field label={t.rates.specialty}>
                <select id="lr-category" name="labor_category_id" required defaultValue="" className={inputCls}>
                  <option value="" disabled>
                    —
                  </option>
                  {categories
                    .filter((c) => c.is_active)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {nameOf(locale, c)}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label={t.rates.unit}>
                <select id="lr-unit" name="unit" defaultValue="jour" className={inputCls}>
                  {LABOR_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {unitName(u)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.rates.rate}>
                <input id="lr-amount" name="amount" inputMode="decimal" dir="ltr" required placeholder="0,000" className={inputCls} />
              </Field>
              <Field label={t.rates.zone}>
                <select id="lr-gov" name="governorate" defaultValue="" className={inputCls}>
                  <option value="">{t.common.national}</option>
                  {governorates.map((g) => (
                    <option key={g.code} value={g.code}>
                      {nameOf(locale, g)}
                    </option>
                  ))}
                </select>
              </Field>
              <div>
                <button type="submit" className={btnPrimary}>
                  {t.rates.setRate}
                </button>
              </div>
            </form>

            <details className="mt-4 border-t border-line pt-4">
              <summary className="cursor-pointer text-sm font-semibold text-brand">{t.rates.newSpecialty}</summary>
              <form action={saveLaborCategoryAction} className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <input type="hidden" name="locale" value={locale} />
                <Field label={t.categories.nameAr}>
                  <input id="lc-name-ar" name="name_ar" dir="rtl" required className={inputCls} />
                </Field>
                <Field label={t.categories.nameFr}>
                  <input id="lc-name-fr" name="name_fr" dir="ltr" required className={inputCls} />
                </Field>
                <button type="submit" className={btnGhost}>
                  {t.common.add}
                </button>
              </form>
            </details>
          </>
        )}
      </Card>

      <Card title={t.rates.equipmentTitle} hint={t.rates.equipmentHint} className="mt-5">
        {equipment.length === 0 ? (
          <Empty>{t.rates.noEquipment}</Empty>
        ) : (
          <ul className="grid gap-2">
            {equipment.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
                <span className="min-w-0">
                  <span className="font-bold text-brand">{nameOf(locale, e)}</span>
                  <span className="ms-2 num font-semibold">{formatMoney(e.amount, locale)}</span>
                  <span className="text-muted"> / {unitName(e.unit)}</span>
                  <AmountWords amount={e.amount} locale={locale} />
                </span>
                {canManage && (
                  <form action={setEquipmentRateAction} className="flex items-center gap-1.5">
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="code" value={e.code} />
                    <input type="hidden" name="name_ar" value={e.name_ar} />
                    <input type="hidden" name="name_fr" value={e.name_fr} />
                    <input type="hidden" name="unit" value={e.unit} />
                    <input
                      id={`eq-${e.id}-amount`}
                      name="amount"
                      inputMode="decimal"
                      dir="ltr"
                      required
                      aria-label={t.rates.newRate}
                      placeholder={t.rates.newRate}
                      className={`${inputCls} w-36`}
                    />
                    <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                      {t.common.update}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}

        {canManage && (
          <details className="mt-4 border-t border-line pt-4" open={equipment.length === 0}>
            <summary className="cursor-pointer text-sm font-semibold text-brand">{t.rates.newEquipment}</summary>
            <form action={setEquipmentRateAction} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
              <input type="hidden" name="locale" value={locale} />
              <Field label={t.categories.nameAr}>
                <input id="eq-name-ar" name="name_ar" dir="rtl" required className={inputCls} />
              </Field>
              <Field label={t.categories.nameFr}>
                <input id="eq-name-fr" name="name_fr" dir="ltr" required className={inputCls} />
              </Field>
              <Field label={t.estimates.unit}>
                <select id="eq-unit" name="unit" defaultValue="jour" className={inputCls}>
                  {EQUIPMENT_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {unitName(u)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.rates.rate}>
                <input id="eq-amount" name="amount" inputMode="decimal" dir="ltr" required placeholder="0,000" className={inputCls} />
              </Field>
              <div>
                <button type="submit" className={btnPrimary}>
                  {t.common.add}
                </button>
              </div>
            </form>
          </details>
        )}
      </Card>

      <Card title={t.rates.historyTitle} className="mt-5">
        {past.length === 0 && oldEquipment.length === 0 ? (
          <Empty>{t.rates.historyEmpty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{t.rates.specialty}</th>
                  <th className={thCls}>{t.rates.rate}</th>
                  <th className={thCls}>{t.rates.zone}</th>
                  <th className={thCls}>{t.rates.since}</th>
                  <th className={thCls}>{t.rates.until}</th>
                </tr>
              </thead>
              <tbody>
                {past.map((r) => (
                  <tr key={r.id} className="text-muted">
                    <td className={tdCls}>{categoryName(r.labor_category_id)}</td>
                    <td className={`${tdCls} num`}>
                      {formatMoney(Number(r.amount), locale)} / {unitName(r.unit)}
                      <AmountWords amount={Number(r.amount)} locale={locale} />
                    </td>
                    <td className={tdCls}>{govName(r.governorate_code)}</td>
                    <td className={`${tdCls} text-xs`}>{formatDate(r.valid_from)}</td>
                    <td className={`${tdCls} text-xs`}>{formatDate(r.valid_to)}</td>
                  </tr>
                ))}
                {oldEquipment.map((e) => (
                  <tr key={e.id} className="text-muted">
                    <td className={tdCls}>{nameOf(locale, e)}</td>
                    <td className={`${tdCls} num`}>
                      {formatMoney(Number(e.amount), locale)} / {unitName(e.unit)}
                      <AmountWords amount={Number(e.amount)} locale={locale} />
                    </td>
                    <td className={tdCls}>—</td>
                    <td className={`${tdCls} text-xs`}>{formatDate(e.valid_from)}</td>
                    <td className={`${tdCls} text-xs`}>{formatDate(e.valid_to)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
