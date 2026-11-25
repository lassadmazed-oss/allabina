import Link from 'next/link'
import { ConversionItem, type ConversionRow } from '@/components/MaterialSections'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, inputCls, tdCls, thCls } from '@/components/ui'
import { saveConversionAction, saveUnitAction, toggleUnitAction } from '@/lib/actions/units'
import { requireStaff } from '@/lib/auth'
import { formatNumber, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getAllUnits } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { DIMENSIONS, canBeGeneral } from '@/lib/units'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).units.title }
}

type Row = ConversionRow & { materials: { ref: string; name_ar: string; name_fr: string } | null }

/**
 * الوحدات ومعاملات التحويل (§3.4).
 * التحويل العامّ بين وحدتين من نفس البُعد فقط؛ وما يتبع المادّة (كيس ← كغ)
 * يُعرَّف في بطاقتها. النموذج لا يعرض إلّا الأزواج التي تقبلها القاعدة.
 */
export default async function UnitsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'catalog.read')
  const canManage = session.permissions.has('catalog.structure')
  const here = `/${locale}/admin/unites`

  const [units, { data: conversionData }] = await Promise.all([
    getAllUnits(),
    sb()
      .from('unit_conversions')
      .select(
        'id, material_id, from_unit, to_unit, factor, note, validated_at, validator:users!unit_conversions_validated_by_fkey(full_name), materials(ref, name_ar, name_fr)'
      )
      .order('id'),
  ])
  const conversions = (conversionData ?? []) as unknown as Row[]
  const general = conversions.filter((c) => c.material_id === null)
  const specific = conversions.filter((c) => c.material_id !== null)

  // الأزواج الممكنة لتحويل عامّ جديد: نفس البُعد القابل للقيس، وغير مسجَّلة بعد
  const taken = new Set(general.flatMap((c) => [`${c.from_unit}>${c.to_unit}`, `${c.to_unit}>${c.from_unit}`]))
  const active = units.filter((u) => u.is_active)
  const pairs = active.flatMap((a) =>
    active
      .filter((b) => a.code !== b.code && canBeGeneral(a.dimension, b.dimension) && !taken.has(`${a.code}>${b.code}`))
      .map((b) => ({ from: a, to: b }))
  )

  const dimensionName = (d: string) => (t.units.dimensions as Record<string, string>)[d] ?? d
  // السهم في اتّجاه القراءة: «طنّ ← كيلوغرام» بالعربية، «Tonne → Kilogramme» بالفرنسية
  const arrow = locale === 'ar' ? '←' : '→'

  return (
    <>
      <PageHeader title={t.units.title} lede={t.units.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card title={t.units.listTitle}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className={thCls}>{t.units.code}</th>
                <th className={thCls}>{t.materials.unit}</th>
                <th className={thCls}>{t.units.symbol}</th>
                <th className={thCls}>{t.units.dimension}</th>
                <th className={thCls}>{t.common.status}</th>
              </tr>
            </thead>
            <tbody>
              {units.map((u) => (
                <tr key={u.code} className={u.is_active ? '' : 'text-muted'}>
                  <td className={`${tdCls} text-xs`}>{ltr(u.code)}</td>
                  <td className={`${tdCls} font-semibold`}>
                    {nameOf(locale, u)}
                    <span className="ms-2 text-xs font-normal text-faint">{locale === 'fr' ? u.name_ar : u.name_fr}</span>
                  </td>
                  <td className={tdCls}>{ltr(u.symbol)}</td>
                  <td className={`${tdCls} text-muted`}>{dimensionName(u.dimension)}</td>
                  <td className={tdCls}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone={u.is_active ? 'green' : 'gray'}>{u.is_active ? t.common.active : t.common.inactive}</Pill>
                      {canManage && (
                        <form action={toggleUnitAction}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="code" value={u.code} />
                          <button type="submit" className={`${u.is_active ? btnDanger : btnGhost} ${btnSmall}`}>
                            {u.is_active ? t.common.disable : t.common.enable}
                          </button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {canManage && (
          <details className="mt-4 border-t border-line pt-4">
            <summary className="cursor-pointer text-sm font-semibold text-brand">{t.units.newUnit}</summary>
            <form action={saveUnitAction} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
              <input type="hidden" name="locale" value={locale} />
              <Field label={t.units.code} hint={t.units.codeHint}>
                <input id="unit-code" name="code" dir="ltr" required maxLength={10} pattern="[A-Za-z][A-Za-z0-9]{0,9}" className={inputCls} />
              </Field>
              <Field label={t.categories.nameAr}>
                <input id="unit-name-ar" name="name_ar" dir="rtl" required className={inputCls} />
              </Field>
              <Field label={t.categories.nameFr}>
                <input id="unit-name-fr" name="name_fr" dir="ltr" required className={inputCls} />
              </Field>
              <Field label={t.units.symbol}>
                <input id="unit-symbol" name="symbol" dir="ltr" required maxLength={12} className={inputCls} />
              </Field>
              <Field label={t.units.dimension}>
                <select id="unit-dimension" name="dimension" required defaultValue="package" className={inputCls}>
                  {DIMENSIONS.map((d) => (
                    <option key={d} value={d}>
                      {dimensionName(d)}
                    </option>
                  ))}
                </select>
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

      <Card title={t.units.generalTitle} hint={t.units.generalHint} className="mt-5">
        {general.length === 0 ? (
          <Empty>{t.units.noGeneral}</Empty>
        ) : (
          <ul className="grid gap-2">
            {general.map((c) => (
              <ConversionItem key={c.id} c={c} locale={locale} t={t} units={units} canManage={canManage} back={here} />
            ))}
          </ul>
        )}

        {canManage && pairs.length > 0 && (
          <form action={saveConversionAction} className="mt-4 grid gap-3 border-t border-line pt-4 @xl:grid-cols-[auto_1fr_auto_8rem_auto] sm:items-end">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="back" value={here} />
            <span className="num pb-2 text-sm font-semibold">{formatNumber(1)}</span>
            <Field label={t.units.newConversion}>
              <PairSelect pairs={pairs.map((p) => ({ value: `${p.from.code}>${p.to.code}`, label: `${nameOf(locale, p.from)} ${arrow} ${nameOf(locale, p.to)}` }))} />
            </Field>
            <span className="pb-2 text-sm font-semibold">=</span>
            <Field label={t.units.factor}>
              <input id="gconv-factor" name="factor" inputMode="decimal" dir="ltr" required placeholder="1000" className={inputCls} />
            </Field>
            <button type="submit" className={btnPrimary}>
              {t.common.add}
            </button>
          </form>
        )}
      </Card>

      <Card title={t.units.materialTitle} hint={t.units.materialHint} className="mt-5">
        {specific.length === 0 ? (
          <Empty>{t.units.noMaterial}</Empty>
        ) : (
          <ul className="grid gap-2">
            {specific.map((c) => (
              <ConversionItem
                key={c.id}
                c={c}
                locale={locale}
                t={t}
                units={units}
                canManage={canManage}
                back={here}
                extra={
                  c.material_id && (
                    <Link href={`/${locale}/admin/materiaux/${c.material_id}`} className="me-2 text-brand underline-offset-4 hover:underline">
                      {nameOf(locale, c.materials)}
                    </Link>
                  )
                }
              />
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}

/** زوج الوحدتين في خانة واحدة: «طنّ ← كيلوغرام» = كم كيلوغراماً في الطنّ */
function PairSelect({ pairs }: { pairs: { value: string; label: string }[] }) {
  return (
    <select id="gconv-pair" name="pair" required defaultValue="" className={inputCls}>
      <option value="" disabled>
        —
      </option>
      {pairs.map((p) => (
        <option key={p.value} value={p.value}>
          {p.label}
        </option>
      ))}
    </select>
  )
}
