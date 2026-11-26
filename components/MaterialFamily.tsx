import Link from 'next/link'
import { PriceTag } from '@/components/price'
import { Card, Empty, Field, Pill, btnPrimary, tdCls } from '@/components/ui'
import { addReferenceAction } from '@/lib/actions/catalog'
import { ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { Unit } from '@/lib/queries'

/**
 * العائلات والمراجع (26/11/2026) — المراجعة: «نخلّيو الكود القديم عائلة، ونفتحو تحته مراجع مفصّلة. كل مرجع
 * عنده مواصفة ووحدة وسومه الخاص.» العائلة تورّي مراجعها وتزيد مرجع؛ المرجع يورّي عائلتو.
 */

export type ReferenceRow = {
  id: string
  ref: string
  name_ar: string
  name_fr: string
  unit_code: string
  status: string
  reference_amount: number | null
  reference_unit: string | null
  reference_tax: string | null
  indicative_amount: number | null
  indicative_unit: string | null
  indicative_tax: string | null
}

export function FamilyReferences({
  locale,
  t,
  familyId,
  familyRef,
  familyUnit,
  rows,
  units,
  canManage,
  canSeePrices,
}: {
  locale: Locale
  t: Dict
  familyId: string
  familyRef: string
  familyUnit: string
  rows: ReferenceRow[]
  units: Unit[]
  canManage: boolean
  canSeePrices: boolean
}) {
  const m = t.materials
  const base = `/${locale}/admin/materiaux`
  return (
    <div id="references" className="mt-5 scroll-mt-4">
      <Card title={m.referencesTitle} hint={m.referencesHint}>
        {rows.length === 0 ? (
          <Empty>{m.noReferences}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="ui-th">{m.ref}</th>
                  <th className="ui-th">{m.title}</th>
                  <th className="ui-th">{m.unit}</th>
                  {canSeePrices && <th className="ui-th">{m.priceColumn}</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className={`${tdCls} text-xs text-muted`}>{ltr(r.ref)}</td>
                    <td className="ui-td">
                      <Link href={`${base}/${r.id}`} className="font-semibold text-brand underline-offset-4 hover:underline">
                        {nameOf(locale, r)}
                      </Link>
                    </td>
                    <td className={`${tdCls} text-muted`}>{nameOf(locale, units.find((u) => u.code === r.unit_code)) || r.unit_code}</td>
                    {canSeePrices && (
                      <td className="ui-td">
                        {r.reference_amount !== null && r.reference_unit && r.reference_tax ? (
                          <PriceTag amount={r.reference_amount} unit={r.reference_unit} tax={r.reference_tax} locale={locale} units={units} strong />
                        ) : r.indicative_amount !== null && r.indicative_unit && r.indicative_tax ? (
                          <span className="flex flex-wrap items-center gap-2">
                            <PriceTag amount={r.indicative_amount} unit={r.indicative_unit} tax={r.indicative_tax} locale={locale} units={units} />
                            <Pill tone="gold">{m.indicativeShort}</Pill>
                          </span>
                        ) : (
                          // ما فمّاش صفر في بلاصة سوم ناقص (المراجعة)
                          <Pill tone="amber">{m.priceMissing}</Pill>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {canManage && (
          <form action={addReferenceAction} className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-[9rem_1fr_1fr_10rem_auto] lg:items-end">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="family_id" value={familyId} />
            <Field label={m.referenceSuffix} hint={`${familyRef}-…`}>
              <input id="ref-suffix" name="suffix" required pattern="[A-Za-z0-9]{1,10}" maxLength={10} dir="ltr" placeholder="STD" className="ui-input uppercase" />
            </Field>
            <Field label={m.nameAr}>
              <input id="ref-name-ar" name="name_ar" required minLength={2} maxLength={200} className="ui-input" />
            </Field>
            <Field label={m.nameFr}>
              <input id="ref-name-fr" name="name_fr" required minLength={2} maxLength={200} dir="ltr" className="ui-input" />
            </Field>
            <Field label={m.unit}>
              <select id="ref-unit" name="unit_code" defaultValue={familyUnit} className="ui-input">
                {units.map((u) => (
                  <option key={u.code} value={u.code}>
                    {nameOf(locale, u)}
                  </option>
                ))}
              </select>
            </Field>
            <button type="submit" className={btnPrimary}>
              {m.addReference}
            </button>
          </form>
        )}
      </Card>
    </div>
  )
}

export function ReferenceOf({ locale, t, parent }: { locale: Locale; t: Dict; parent: { id: string; ref: string; name_ar: string; name_fr: string } }) {
  return (
    <p id="reference-of" className="mb-4 text-sm text-muted">
      {t.materials.ofFamily}{' '}
      <Link href={`/${locale}/admin/materiaux/${parent.id}#references`} className="font-semibold text-brand underline-offset-4 hover:underline">
        {nameOf(locale, parent)} <span className="text-xs text-faint">{ltr(parent.ref)}</span>
      </Link>
    </p>
  )
}
