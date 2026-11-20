/**
 * تحويل الوحدات — كرّاس الشروط §3.4.
 *
 * «Il ne faut jamais convertir automatiquement des unités incompatibles.»
 * فلا تحويل إلّا بمعامل **معرَّف ومصادَق عليه**: عامّ (طنّ ← كغ) أو خاصّ
 * بمادّة بعينها (كيس إسمنت ← 50 كغ). وما لا معامل له يُرفض بسببه، ولا
 * يُخمَّن: كيس الجبس ليس كيس الإسمنت.
 */

export type Conversion = {
  materialId: string | null
  fromUnit: string
  toUnit: string
  factor: number
  /** غير المصادَق عليه لا يُستعمل في أيّ حساب */
  validated: boolean
}

export type ConvertResult =
  | { ok: true; value: number; via: 'same' | 'material' | 'general' }
  | { ok: false; reason: 'no_conversion' | 'invalid_quantity' }

const round6 = (n: number) => Math.round(n * 1e6) / 1e6

export function convertQuantity(
  quantity: number,
  fromUnit: string,
  toUnit: string,
  conversions: readonly Conversion[],
  materialId: string | null
): ConvertResult {
  if (!Number.isFinite(quantity) || quantity < 0) return { ok: false, reason: 'invalid_quantity' }
  if (fromUnit === toUnit) return { ok: true, value: quantity, via: 'same' }

  const usable = conversions.filter((c) => c.validated && c.factor > 0)

  // الخاصّ بالمادّة يسبق العامّ: هو الأدقّ
  const scopes: { via: 'material' | 'general'; match: (c: Conversion) => boolean }[] = [
    { via: 'material', match: (c) => materialId !== null && c.materialId === materialId },
    { via: 'general', match: (c) => c.materialId === null },
  ]

  for (const scope of scopes) {
    const pool = usable.filter(scope.match)
    const direct = pool.find((c) => c.fromUnit === fromUnit && c.toUnit === toUnit)
    if (direct) return { ok: true, value: round6(quantity * direct.factor), via: scope.via }
    const inverse = pool.find((c) => c.fromUnit === toUnit && c.toUnit === fromUnit)
    if (inverse) return { ok: true, value: round6(quantity / inverse.factor), via: scope.via }
  }

  return { ok: false, reason: 'no_conversion' }
}

// time: كراء المعدّات بالساعة أو اليوم (المرجع الشامل للموادّ، 20/11/2026) — لا تحويل عامّ بينهما
export const DIMENSIONS = ['count', 'mass', 'length', 'area', 'volume', 'package', 'lump', 'time'] as const
export type Dimension = (typeof DIMENSIONS)[number]

export const isDimension = (v: string): v is Dimension => (DIMENSIONS as readonly string[]).includes(v)

/** الأبعاد التي تُقاس: بينها وحدها يصحّ تحويل ثابت لكلّ الموادّ */
const MEASURABLE: readonly string[] = ['mass', 'length', 'area', 'volume']

/**
 * هل يصحّ تحويل **عامّ** (لكلّ الموادّ) بين هاتين الوحدتين؟
 * نعم بين وحدتين من نفس البُعد القابل للقيس: طنّ ↔ كغ، م³ ↔ لتر.
 * لا بين كيس وكغ، ولا بين م³ وطنّ: المعامل يتبع المادّة (كثافتها، تعبئتها)،
 * فيُعرَّف لمادّة بعينها. نفس القاعدة في القاعدة (unit_conversions_guard).
 */
export const canBeGeneral = (fromDimension: string, toDimension: string): boolean =>
  fromDimension === toDimension && MEASURABLE.includes(fromDimension)

/** أعلى معامل معقول — يمسك غلطة لوحة المفاتيح */
export const MAX_FACTOR = 1_000_000

/** هل يجوز تسعير هذه المادّة بهذه الوحدة؟ نفس قاعدة price_unit_ok في القاعدة */
export function unitAllowedFor(
  materialUnit: string,
  priceUnit: string,
  conversions: readonly Conversion[],
  materialId: string
): boolean {
  return convertQuantity(1, priceUnit, materialUnit, conversions, materialId).ok
}
