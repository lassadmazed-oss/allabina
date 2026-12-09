import Link from 'next/link'
import { ConversionItem, type ConversionRow } from '@/components/MaterialSections'
import { Empty, Field, Pill, btnDanger, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { Btn, Notice, PageHead, Sheet, Table, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import { saveConversionAction, saveUnitAction, toggleUnitAction } from '@/lib/actions/units'
import { requireStaff } from '@/lib/auth'
import { formatNumber, ltr } from '@/lib/format'
import { POSITIVE_RULE } from '@/lib/input-rules'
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
  searchParams: Promise<{ ok?: string; err?: string; open?: string }>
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

  // compact (owner 08/12/2026, «admin compact»): no lede; the units and the two kinds of conversion in ONE box that scrolls,
  // a line of links under the title to each with its count; «new unit» and «new conversion» open in a sheet. A conversion's
  // forms come back to its own list (`back` with #general / #material: the box scrolls to it)
  const UNIT_SHEET = 'unit-new'
  const CONVERSION_SHEET = 'conversion-new'
  const unitCols: Col[] = [
    { key: 'name', label: t.materials.unit, phone: 'title' },
    { key: 'code', label: t.units.code, phone: 'meta', width: '8rem' },
    { key: 'symbol', label: t.units.symbol, phone: 'meta', width: '8rem' },
    { key: 'dimension', label: t.units.dimension, phone: 'sub' },
    { key: 'status', label: t.common.status, phone: 'meta', width: '8rem' },
  ]
  const unitRows = units.map((u) => ({
    key: u.code,
    tone: u.is_active ? undefined : ('dim' as const),
    cells: {
      name: (
        <>
          {nameOf(locale, u)}
          <span className="ms-2 text-xs font-normal text-faint">{locale === 'fr' ? u.name_ar : u.name_fr}</span>
        </>
      ),
      code: <span className="num text-xs">{ltr(u.code)}</span>,
      symbol: ltr(u.symbol),
      dimension: <span className="text-muted">{dimensionName(u.dimension)}</span>,
      status: <Pill tone={u.is_active ? 'green' : 'gray'}>{u.is_active ? t.common.active : t.common.inactive}</Pill>,
    },
    actions: canManage ? (
      <form action={toggleUnitAction}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="code" value={u.code} />
        <button type="submit" className={`${u.is_active ? btnDanger : btnGhost} ${btnSmall}`}>
          {u.is_active ? t.common.disable : t.common.enable}
        </button>
      </form>
    ) : undefined,
  }))
  const jumps = [
    { href: '#unit-list', label: t.units.listTitle, count: units.length },
    { href: '#general', label: t.units.generalTitle, count: general.length },
    { href: '#material', label: t.units.materialTitle, count: specific.length },
  ]

  return (
    <>
      <PageHead
        title={t.units.title}
        action={
          canManage ? (
            <>
              {pairs.length > 0 && (
                <Btn sheet={CONVERSION_SHEET} kind="line" size="sm">
                  {t.units.newConversion}
                </Btn>
              )}
              <Btn sheet={UNIT_SHEET} kind="gold" size="sm">
                {t.units.newUnit}
              </Btn>
            </>
          ) : undefined
        }
      >
        <nav className="ak-chips" aria-label={t.units.title}>
          <ul>
            {jumps.map((j) => (
              <li key={j.href}>
                <a href={j.href} className="ak-chip">
                  {j.label} <span className="num">({formatNumber(j.count)})</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />

      <Fit className="ak-fit--card aa-panes" label={t.units.title}>
        <section id="unit-list" aria-label={t.units.listTitle}>
          <h2 className="aa-pane-h">{t.units.listTitle}</h2>
          <Table cols={unitCols} rows={unitRows} caption={t.units.listTitle} actionsLabel={t.common.actions} />
        </section>

        <section id="general" aria-label={t.units.generalTitle}>
          <h2 className="aa-pane-h">{t.units.generalTitle}</h2>
          <p className="aa-pane-hint">{t.units.generalHint}</p>
          {general.length === 0 ? (
            <Empty>{t.units.noGeneral}</Empty>
          ) : (
            <ul className="grid gap-2">
              {general.map((c) => (
                <ConversionItem key={c.id} c={c} locale={locale} t={t} units={units} canManage={canManage} back={`${here}#general`} />
              ))}
            </ul>
          )}
        </section>

        <section id="material" aria-label={t.units.materialTitle}>
          <h2 className="aa-pane-h">{t.units.materialTitle}</h2>
          <p className="aa-pane-hint">{t.units.materialHint}</p>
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
                  back={`${here}#material`}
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
        </section>
      </Fit>

      {canManage && (
        <Sheet
          id={UNIT_SHEET}
          title={t.units.newUnit}
          closeLabel={t.v4admin.close}
          defaultOpen={sp.open === 'unit' && !!sp.err}
          closeHref={sp.open === 'unit' ? here : undefined}
          notice={sp.open === 'unit' ? <Notice err={sp.err} t={t} /> : null}
        >
          <form action={saveUnitAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} />
            <FieldMessages
              messages={{ code: t.err.unit_code_invalid, symbol: t.err.name_required, name_ar: t.err.name_required, name_fr: t.err.name_required }}
              fallback={t.err.generic}
            />
            <Field label={t.units.code} hint={t.units.codeHint}>
              <input id="unit-code" name="code" dir="ltr" required maxLength={10} pattern="[A-Za-z][A-Za-z0-9]{0,9}" className="ui-input" />
            </Field>
            <Field label={t.units.symbol}>
              <input id="unit-symbol" name="symbol" dir="ltr" required maxLength={12} className="ui-input" />
            </Field>
            <Field label={t.categories.nameAr}>
              <input id="unit-name-ar" name="name_ar" dir="rtl" required minLength={2} className="ui-input" />
            </Field>
            <Field label={t.categories.nameFr}>
              <input id="unit-name-fr" name="name_fr" dir="ltr" required minLength={2} className="ui-input" />
            </Field>
            <Field label={t.units.dimension}>
              <select id="unit-dimension" name="dimension" required defaultValue="package" className="ui-input">
                {DIMENSIONS.map((d) => (
                  <option key={d} value={d}>
                    {dimensionName(d)}
                  </option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <button type="submit" className={btnPrimary}>
                {t.common.add}
              </button>
            </div>
          </form>
        </Sheet>
      )}
      {canManage && pairs.length > 0 && (
        <Sheet
          id={CONVERSION_SHEET}
          title={t.units.newConversion}
          kicker={t.units.generalTitle}
          closeLabel={t.v4admin.close}
          defaultOpen={sp.open === 'conversion' && !!sp.err}
          closeHref={sp.open === 'conversion' ? here : undefined}
          notice={sp.open === 'conversion' ? <Notice err={sp.err} t={t} /> : null}
        >
          <p className="mb-3 text-xs leading-6 text-muted">{t.units.generalHint}</p>
          <form action={saveConversionAction} className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_8rem] sm:items-end">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="back" value={`${here}#general`} />
            <FieldMessages messages={{ factor: t.err.factor_invalid, pair: t.err.conversion_same }} fallback={t.err.generic} />
            <span className="num pb-2 text-sm font-semibold">{formatNumber(1)}</span>
            <Field label={t.units.newConversion}>
              <PairSelect pairs={pairs.map((p) => ({ value: `${p.from.code}>${p.to.code}`, label: `${nameOf(locale, p.from)} ${arrow} ${nameOf(locale, p.to)}` }))} />
            </Field>
            <span className="pb-2 text-sm font-semibold">=</span>
            <Field label={t.units.factor}>
              <input id="gconv-factor" name="factor" inputMode="decimal" dir="ltr" required pattern={POSITIVE_RULE} placeholder="1000" className="ui-input" />
            </Field>
            <div className="sm:col-span-4">
              <button type="submit" className={btnPrimary}>
                {t.common.add}
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </>
  )
}

/** زوج الوحدتين في خانة واحدة: «طنّ ← كيلوغرام» = كم كيلوغراماً في الطنّ */
function PairSelect({ pairs }: { pairs: { value: string; label: string }[] }) {
  return (
    <select id="gconv-pair" name="pair" required defaultValue="" className="ui-input">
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
