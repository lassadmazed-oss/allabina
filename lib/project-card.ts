import { convertTax, type TaxMode } from '@/lib/calc'

/**
 * بطاقة المشروع — صاحب المشروع، 24/11/2026: «عندنا مشاريع ناخذوهم إحنا بحكم تجربتنا … ماذا بينا حاجة في
 * الأدمين ندخلو مشروع نحنا بالديتاي».
 *
 * هنا الحساب وحده، بلا قاعدة ولا متصفّح (يُختبر وحده):
 * - مبلغ العقد يُكتب مرّة واحدة، دون أداء أو بالأداء؛ الرقمان الآخران يُحسبان منه بقاعدة الديفيات
 *   نفسها (`convertTax`)، فلا رقمان مختلفان لنفس العقد في صفحتين.
 * - الأقساط بالأداء: ما يدفعه الحريف فعلاً. مجموعها يُقارَن بمبلغ العقد بالملّيم.
 */

export const CONTRACT_MODES = ['HT', 'TTC'] as const
export const isContractMode = (v: string): v is TaxMode => (CONTRACT_MODES as readonly string[]).includes(v)

/**
 * نسبة الأداء الاحتياطية في خانة العقد. المقترَحة الحقيقية: نسبة الإدارة (getVatRate، «إعدادات الديفي») — 30/11/2026،
 * «خلّي الأداء الافتراضي متاع العقد يتبدّل من الإدارة». تُبدَّل في كلّ عقد.
 */
export const DEFAULT_CONTRACT_VAT = 19

/** أكبر مبلغ يقبله العمود numeric(16,3) هنا: مليار دينار — فوقه خطأ كتابة لا عقد */
export const MAX_CONTRACT = 1_000_000_000

const m = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 1000)
const d = (millimes: number): number => millimes / 1000

export type ContractInput = { amount: number | null | undefined; mode: string | null | undefined; vatRate: number | null | undefined }
export type ContractAmounts = { ht: number; vat: number; ttc: number }

/**
 * العقد بأرقامه الثلاثة. بلا مبلغ ← null (لا صفر: عقدٌ لم يُكتب ليس عقداً بصفر).
 * الأداء هو الفرق بين الرقمين، فمجموع «دون أداء» و«الأداء» هو «بالأداء» دائماً.
 */
export function contractAmounts(input: ContractInput): ContractAmounts | null {
  const amount = Number(input.amount)
  if (input.amount === null || input.amount === undefined || !Number.isFinite(amount) || amount <= 0) return null
  const mode: TaxMode = input.mode === 'TTC' ? 'TTC' : 'HT'
  const rate = Number.isFinite(Number(input.vatRate)) ? Number(input.vatRate) : 0
  const ht = convertTax(amount, mode, 'HT', rate)
  const ttc = convertTax(amount, mode, 'TTC', rate)
  return { ht: d(m(ht)), vat: d(m(ttc) - m(ht)), ttc: d(m(ttc)) }
}

export const INSTALLMENT_UNITS = ['amount', 'percent'] as const
export type InstallmentUnit = (typeof INSTALLMENT_UNITS)[number]
export const isInstallmentUnit = (v: string): v is InstallmentUnit => (INSTALLMENT_UNITS as readonly string[]).includes(v)

/**
 * مبلغ القسط كما يُحفظ. «amount»: المبلغ نفسه. «percent»: النسبة من مبلغ العقد بالأداء، مقرَّبة للملّيم.
 * قيمة غير صالحة (سالبة، صفر، نسبة فوق المئة، أو نسبة بلا عقد) ← null: لا تخمين.
 */
export function installmentAmount(value: number | null, unit: InstallmentUnit, contractTtc: number | null): number | null {
  if (value === null || !Number.isFinite(value) || value <= 0) return null
  if (unit === 'amount') return d(m(value))
  if (value > 100 || contractTtc === null || contractTtc <= 0) return null
  // النسبة بجزء من عشرة آلاف (33,33 % ← 3333) حتّى لا يدخل الحسابَ كسرٌ عائم
  const amount = Math.round((m(contractTtc) * Math.round(value * 100)) / 10000)
  return amount > 0 ? d(amount) : null
}

export type InstallmentsSummary = {
  /** مجموع الأقساط المكتوبة */
  total: number
  /** ما بقي من العقد بلا قسط (موجب)، أو صفر */
  rest: number
  /** ما فاتت به الأقساط مبلغ العقد (موجب)، أو صفر */
  over: number
  /** الأقساط تساوي العقد بالملّيم */
  complete: boolean
}

/** مجموع الأقساط مقابل العقد. بلا عقد: المجموع وحده، ولا «باقي» ولا «زائد». */
export function installmentsSummary(contractTtc: number | null, amounts: readonly number[]): InstallmentsSummary {
  const total = amounts.reduce((sum, a) => sum + m(a), 0)
  if (contractTtc === null || contractTtc <= 0) return { total: d(total), rest: 0, over: 0, complete: false }
  const contract = m(contractTtc)
  return { total: d(total), rest: d(Math.max(0, contract - total)), over: d(Math.max(0, total - contract)), complete: amounts.length > 0 && total === contract }
}

/** قسطٌ جديد يدخل إن لم يتجاوز به المجموعُ مبلغَ العقد */
export function fitsContract(contractTtc: number, existing: readonly number[], next: number): boolean {
  return existing.reduce((sum, a) => sum + m(a), 0) + m(next) <= m(contractTtc)
}

/**
 * وثائق البطاقة: ما يُعلَّق على المشروع نفسه. البلانات لها بطاقتها («من البلان إلى الديفي»)، والفواتير
 * وإثباتات الدفع تُعلَّق على طلبياتها ومصاريفها.
 */
export const PROJECT_CARD_DOCUMENTS = ['contrat', 'devis_client', 'autre'] as const

/** اسم المشروع إن تُرك فارغاً: «اسم الحريف — نوع الخدمة» */
export function defaultProjectName(client: string, typeName: string): string {
  return [client.trim(), typeName.trim()].filter(Boolean).join(' — ').slice(0, 160)
}
