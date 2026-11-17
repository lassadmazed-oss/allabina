import { parseDecimal } from '@/lib/format'

/**
 * قواعد الأسعار — كرّاس الشروط §3.5 و§4.2.
 *
 * ثلاثة أنواع: استرشادي (تقدير)، مزوّد (عرض تجاري)، متثبَّت منه (راقبته
 * الإدارة). والمرجعي الجاري دائماً من النوع الثالث. التحوّلات الذرّية
 * (استبدال، مصادقة، تثبيت مرجعي) في دوالّ القاعدة؛ وهنا قراءة ما يكتبه
 * الإنسان وفحصه قبل أن يصلها.
 */

export const PRICE_TYPES = ['indicatif', 'fournisseur', 'verifie'] as const
export type PriceType = (typeof PRICE_TYPES)[number]

export const PRICE_STATUSES = ['pending', 'validated', 'refused', 'superseded'] as const
export type PriceStatus = (typeof PRICE_STATUSES)[number]

export const TAX_MODES = ['HT', 'TTC'] as const
export type TaxMode = (typeof TAX_MODES)[number]

export const isTaxMode = (v: unknown): v is TaxMode =>
  typeof v === 'string' && (TAX_MODES as readonly string[]).includes(v)

export type PriceInput = {
  amount: number
  amountMin: number | null
  amountMax: number | null
  unit: string
  tax: TaxMode
  governorate: string | null
  transportIncluded: boolean
  transportCost: number | null
  validTo: string | null
  note: string | null
}

export type PriceError =
  | 'amount_required'
  | 'amount_invalid'
  | 'range_invalid'
  | 'unit_required'
  | 'tax_required'
  | 'date_invalid'
  | 'transport_invalid'

const text = (v: FormDataEntryValue | null): string => (typeof v === 'string' ? v.trim() : '')

/** أعلى مبلغ معقول لوحدة مادّة — يمسك غلطة لوحة المفاتيح (أصفار زائدة) */
const MAX_AMOUNT = 100_000_000

export function readPriceForm(
  form: FormData,
  today: string
): { ok: true; value: PriceInput } | { ok: false; error: PriceError } {
  const rawAmount = text(form.get('amount'))
  if (!rawAmount) return { ok: false, error: 'amount_required' }
  const amount = parseDecimal(rawAmount)
  if (amount === null || amount <= 0 || amount > MAX_AMOUNT) return { ok: false, error: 'amount_invalid' }

  const rawMin = text(form.get('amount_min'))
  const rawMax = text(form.get('amount_max'))
  const amountMin = rawMin ? parseDecimal(rawMin) : null
  const amountMax = rawMax ? parseDecimal(rawMax) : null
  if ((rawMin && amountMin === null) || (rawMax && amountMax === null)) {
    return { ok: false, error: 'range_invalid' }
  }
  if (amountMin !== null && amountMax !== null && amountMin > amountMax) {
    return { ok: false, error: 'range_invalid' }
  }
  // المدى يحيط بالسعر: «من 27 إلى 32» وسعر 40 تناقض يُسأل عنه لا يُخزَّن
  if ((amountMin !== null && amount < amountMin) || (amountMax !== null && amount > amountMax)) {
    return { ok: false, error: 'range_invalid' }
  }

  const unit = text(form.get('unit'))
  if (!unit) return { ok: false, error: 'unit_required' }

  const tax = text(form.get('tax'))
  if (!isTaxMode(tax)) return { ok: false, error: 'tax_required' }

  const validTo = text(form.get('valid_to')) || null
  if (validTo !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(validTo) || validTo < today)) {
    return { ok: false, error: 'date_invalid' }
  }

  const rawTransport = text(form.get('transport_cost'))
  const transportCost = rawTransport ? parseDecimal(rawTransport) : null
  if (rawTransport && transportCost === null) return { ok: false, error: 'transport_invalid' }

  return {
    ok: true,
    value: {
      amount,
      amountMin,
      amountMax,
      unit,
      tax,
      governorate: text(form.get('governorate')) || null,
      transportIncluded: form.get('transport_included') === 'on',
      transportCost,
      validTo,
      note: text(form.get('note')) || null,
    },
  }
}

/** هل ما زال هذا العرض ينتظر قراراً؟ وحده المعلَّق يُصادَق عليه أو يُرفض */
export const isDecidable = (p: { price_type: string; status: string }): boolean =>
  p.price_type === 'fournisseur' && p.status === 'pending'

/** فرق عرضٍ عن المرجعي بالنسبة المئوية — null إذا لم يُقارَنا (وحدة أو ضريبة مختلفة) */
export function gapToReference(
  offer: { amount: number; unit_code: string; tax_mode: string },
  reference: { amount: number; unit_code: string; tax_mode: string } | null
): number | null {
  if (!reference || reference.amount <= 0) return null
  if (offer.unit_code !== reference.unit_code || offer.tax_mode !== reference.tax_mode) return null
  return Math.round(((offer.amount - reference.amount) / reference.amount) * 1000) / 10
}
