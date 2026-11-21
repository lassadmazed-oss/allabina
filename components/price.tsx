import AmountWords from '@/components/AmountWords'
import { Field, Pill, inputCls, type Tone } from '@/components/ui'
import { formatMoney } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import type { Governorate, PriceSource, Unit } from '@/lib/queries'

/** «29,500 د.ت / كيس · TTC» — السعر لا يُقرأ بلا وحدته ولا بلا أدائه */
export function PriceTag({
  amount,
  unit,
  tax,
  locale,
  units,
  strong = false,
}: {
  amount: number
  unit: string
  tax: string
  locale: Locale
  units: Unit[]
  strong?: boolean
}) {
  const u = units.find((x) => x.code === unit)
  return (
    <span className="num">
      <span className={strong ? 'font-bold text-brand' : 'font-semibold'}>{formatMoney(Number(amount), locale)}</span>
      <span className="text-muted">
        {' / '}
        {u ? nameOf(locale, u) : unit}
        {' · '}
        <span dir="ltr">{tax}</span>
      </span>
      {/* «أيّ رقم، تحت منه … بلسان القلم» (21/11/2026) */}
      <AmountWords amount={Number(amount)} locale={locale} />
    </span>
  )
}

const STATUS_TONE: Record<string, Tone> = {
  pending: 'amber',
  validated: 'green',
  refused: 'red',
  superseded: 'gray',
}

export function PriceStatusPill({ status, t }: { status: string; t: Dict }) {
  const label = (t.prices.status as Record<string, string>)[status] ?? status
  return <Pill tone={STATUS_TONE[status] ?? 'gray'}>{label}</Pill>
}

const TYPE_TONE: Record<string, Tone> = { indicatif: 'gray', fournisseur: 'blue', verifie: 'gold' }

export function PriceTypePill({ type, t }: { type: string; t: Dict }) {
  const label = (t.prices.type as Record<string, string>)[type] ?? type
  return <Pill tone={TYPE_TONE[type] ?? 'gray'}>{label}</Pill>
}

/**
 * حقول السعر — نفسها للاسترشادي والمرجعي وعرض المزوّد، فيُكتب السعر بنفس
 * الطريقة في كلّ مكان. الوحدة المقترحة وحدة المادّة؛ وحدة أخرى تُقبل فقط
 * إن كان لها تحويل مصادَق عليه (الخادم يفحص).
 */
export function PriceFields({
  locale,
  t,
  units,
  governorates,
  sources,
  defaultUnit,
  idPrefix,
  withRange = false,
  withTransport = false,
  withValidTo = false,
}: {
  locale: Locale
  t: Dict
  units: Unit[]
  governorates: Governorate[]
  sources?: PriceSource[]
  defaultUnit: string
  idPrefix: string
  withRange?: boolean
  withTransport?: boolean
  withValidTo?: boolean
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Field label={t.prices.amount}>
        <input
          id={`${idPrefix}-amount`}
          name="amount"
          inputMode="decimal"
          dir="ltr"
          required
          placeholder="0,000"
          className={inputCls}
        />
      </Field>
      <Field label={t.prices.unit}>
        <select id={`${idPrefix}-unit`} name="unit" defaultValue={defaultUnit} className={inputCls}>
          {units.map((u) => (
            <option key={u.code} value={u.code}>
              {nameOf(locale, u)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t.prices.tax}>
        <select id={`${idPrefix}-tax`} name="tax" defaultValue="TTC" className={inputCls}>
          <option value="TTC">{t.prices.taxTTC}</option>
          <option value="HT">{t.prices.taxHT}</option>
        </select>
      </Field>

      {withRange && (
        <>
          <Field label={t.prices.amountMin} optional={t.common.optional}>
            <input id={`${idPrefix}-min`} name="amount_min" inputMode="decimal" dir="ltr" className={inputCls} />
          </Field>
          <Field label={t.prices.amountMax} optional={t.common.optional}>
            <input id={`${idPrefix}-max`} name="amount_max" inputMode="decimal" dir="ltr" className={inputCls} />
          </Field>
        </>
      )}

      <Field label={t.prices.zone}>
        <select id={`${idPrefix}-gov`} name="governorate" defaultValue="" className={inputCls}>
          <option value="">{t.common.national}</option>
          {governorates.map((g) => (
            <option key={g.code} value={g.code}>
              {nameOf(locale, g)}
            </option>
          ))}
        </select>
      </Field>

      {sources && (
        <Field label={t.prices.source}>
          <select id={`${idPrefix}-source`} name="source_id" defaultValue={sources[0]?.id ?? ''} className={inputCls}>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {nameOf(locale, s)}
              </option>
            ))}
          </select>
        </Field>
      )}

      {withTransport && (
        <>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input
              id={`${idPrefix}-transport-included`}
              type="checkbox"
              name="transport_included"
              className="size-4 accent-[#0e3a5b]"
            />
            {t.prices.transportIncluded}
          </label>
          <Field label={t.prices.transportCost} optional={t.common.optional}>
            <input
              id={`${idPrefix}-transport-cost`}
              name="transport_cost"
              inputMode="decimal"
              dir="ltr"
              className={inputCls}
            />
          </Field>
        </>
      )}

      {withValidTo && (
        <Field label={t.prices.validTo} optional={t.common.optional}>
          <input id={`${idPrefix}-valid-to`} name="valid_to" type="date" dir="ltr" className={inputCls} />
        </Field>
      )}

      <div className="sm:col-span-2 lg:col-span-3">
        <Field label={t.common.note} optional={t.common.optional}>
          <input id={`${idPrefix}-note`} name="note" className={inputCls} />
        </Field>
      </div>
    </div>
  )
}
