import AmountWords from '@/components/AmountWords'
import { Field, Pill, type Tone } from '@/components/ui'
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

/**
 * حالة السوم (26/11/2026): ناقص ← استرشادي ← عرض مزوّد ← معتمد للديفي ← منتهي — للمادّة (من القاعدة)
 * ولكلّ سطر سوم (priceRowState). «يستنّى» و«مرفوض» و«تعوّض» لسطر برك.
 */
const STATE_TONE: Record<string, Tone> = {
  manquant: 'amber',
  indicatif: 'gold',
  offre: 'blue',
  approuve: 'green',
  expire: 'red',
  pending: 'amber',
  refused: 'red',
  superseded: 'gray',
}

/** سطر «بطاقة السوم» تحت كلّ سوم: العبوة، الكمّية الدنيا، التوصيل، التركيب، وصالح حتّى */
export function PriceCardLine({
  p,
  units,
  locale,
  t,
}: {
  p: {
    pack_quantity: number | null
    pack_unit: string | null
    min_quantity: number | null
    installation_included: boolean
    transport_included: boolean
    transport_cost: number | null
    valid_to: string | null
    unit_code: string
  }
  units: Unit[]
  locale: Locale
  t: Dict
}) {
  const unit = (code: string | null) => {
    const u = units.find((x) => x.code === code)
    return u ? nameOf(locale, u) : (code ?? '')
  }
  const parts: string[] = []
  if (p.pack_quantity !== null && p.pack_unit) parts.push(`${t.prices.packQuantity}: ${quantity(p.pack_quantity)} ${unit(p.pack_unit)}`)
  if (p.min_quantity !== null) parts.push(`${t.prices.minQuantity}: ${quantity(p.min_quantity)} ${unit(p.unit_code)}`)
  if (p.transport_included || p.transport_cost === null) parts.push(p.transport_included ? t.prices.transportIncluded : t.prices.transportApart)
  parts.push(p.installation_included ? t.prices.installationIncluded : t.prices.installationApart)
  parts.push(`${t.prices.validTo}: ${p.valid_to ? p.valid_to.split('-').reverse().join('/') : t.prices.noLimit}`)
  return (
    <span className="mt-1 block text-xs leading-5 text-muted">
      {parts.join(' · ')}
      {/* كلفة التوصيل مبلغ: تحتو حروفو كيف كلّ مبلغ */}
      {!p.transport_included && p.transport_cost !== null && (
        <span className="block">
          {t.prices.transportCost}: <span className="num">{formatMoney(Number(p.transport_cost), locale)}</span>
          <AmountWords amount={Number(p.transport_cost)} locale={locale} />
        </span>
      )}
    </span>
  )
}

/** كمّية بلا عملة: «25»، «2,5» */
const quantity = (n: number): string => String(Number(n)).replace('.', ',')

export function PriceStatePill({ state, t }: { state: string; t: Dict }) {
  const label = (t.prices.state as Record<string, string>)[state] ?? (t.prices.status as Record<string, string>)[state] ?? state
  return <Pill tone={STATE_TONE[state] ?? 'gray'}>{label}</Pill>
}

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
  allUnits,
  withCard = false,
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
  /** كلّ الوحدات (للعبوة: «كيس 25 كغ»)؛ وإلّا وحدات السوم */
  allUnits?: Unit[]
  /** بطاقة السوم (26/11/2026): العبوة، الكمّية الدنيا، والتركيب داخل */
  withCard?: boolean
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
          className="ui-input"
        />
      </Field>
      <Field label={t.prices.unit}>
        <select id={`${idPrefix}-unit`} name="unit" defaultValue={defaultUnit} className="ui-input">
          {units.map((u) => (
            <option key={u.code} value={u.code}>
              {nameOf(locale, u)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t.prices.tax}>
        <select id={`${idPrefix}-tax`} name="tax" defaultValue="TTC" className="ui-input">
          <option value="TTC">{t.prices.taxTTC}</option>
          <option value="HT">{t.prices.taxHT}</option>
        </select>
      </Field>

      {withRange && (
        <>
          <Field label={t.prices.amountMin} optional={t.common.optional}>
            <input id={`${idPrefix}-min`} name="amount_min" inputMode="decimal" dir="ltr" className="ui-input" />
          </Field>
          <Field label={t.prices.amountMax} optional={t.common.optional}>
            <input id={`${idPrefix}-max`} name="amount_max" inputMode="decimal" dir="ltr" className="ui-input" />
          </Field>
        </>
      )}

      <Field label={t.prices.zone}>
        <select id={`${idPrefix}-gov`} name="governorate" defaultValue="" className="ui-input">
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
          <select id={`${idPrefix}-source`} name="source_id" defaultValue={sources[0]?.id ?? ''} className="ui-input">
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
              className="ui-input"
            />
          </Field>
        </>
      )}

      {withValidTo && (
        <Field label={t.prices.validTo} optional={t.common.optional}>
          <input id={`${idPrefix}-valid-to`} name="valid_to" type="date" dir="ltr" className="ui-input" />
        </Field>
      )}

      {withCard && (
        <>
          <Field label={t.prices.packQuantity} optional={t.common.optional} hint={t.prices.packHint}>
            <span className="flex gap-2">
              <input id={`${idPrefix}-pack-qty`} name="pack_quantity" inputMode="decimal" dir="ltr" placeholder="25" className="ui-input w-24" />
              <select id={`${idPrefix}-pack-unit`} name="pack_unit" defaultValue="" aria-label={t.prices.packUnit} className="ui-input">
                <option value="">—</option>
                {(allUnits ?? units).map((u) => (
                  <option key={u.code} value={u.code}>
                    {nameOf(locale, u)}
                  </option>
                ))}
              </select>
            </span>
          </Field>
          <Field label={t.prices.minQuantity} optional={t.common.optional} hint={t.prices.minQuantityHint}>
            <input id={`${idPrefix}-min-qty`} name="min_quantity" inputMode="decimal" dir="ltr" className="ui-input" />
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input id={`${idPrefix}-installation`} type="checkbox" name="installation_included" className="size-4 accent-[#0e3a5b]" />
            {t.prices.installationIncluded}
          </label>
        </>
      )}

      <div className="sm:col-span-2 lg:col-span-3">
        <Field label={t.common.note} optional={t.common.optional}>
          <input id={`${idPrefix}-note`} name="note" className="ui-input" />
        </Field>
      </div>
    </div>
  )
}
